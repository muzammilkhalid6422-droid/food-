import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import FoodItem from "../models/FoodItem.js";
import Order from "../models/Order.js";
import User from "../models/User.js";
import { sellerOrders, sellerProducts, updateSellerOrderStatus } from "../controllers/sellerController.js";
import { loginUser } from "../controllers/authController.js";
import { placeOrder, getUserOrders, getOrderById } from "../controllers/orderController.js";
import { assignFoodSeller, updateFoodItem, deleteFoodItem } from "../controllers/foodController.js";
import { updateOrderStatus } from "../controllers/overviewController.js";
import { aggregateStatus, sellerOrderView } from "../utils/orderFulfillment.js";

const id = () => new mongoose.Types.ObjectId();
const sellerA = id(), sellerB = id(), customer = id(), foodA = id(), foodB = id();
const address = { fullName: "Customer", mobileNumber: "03001234567", roomNumber: "1", street: "Main", city: "Lahore", state: "Punjab", pincode: "54000" };
function response() {
  return { code: 200, status(code) { this.code = code; return this; }, json(data) { this.data = data; return this; } };
}
function request(seller = sellerA, body = {}) {
  return { user: { _id: seller, id: String(seller), isAdmin: true }, params: { id: String(id()) }, body };
}
function order() {
  return new Order({ user: customer, items: [
    { foodId: foodA, seller: sellerA, name: "Pizza", quantity: 2, price: 500 },
    { foodId: foodB, seller: sellerB, name: "Burger", quantity: 1, price: 300 },
  ], cartTotal: 1300, totalAmount: 1340, orderStatus: "Confirmed", deliveryAddress: address });
}
function noRecovery(t) {
  t.mock.method(FoodItem, "find", () => ({ select: () => ({ lean: async () => [] }) }));
}

test("seller response exposes only owned items and their subtotal", () => {
  const record = order().toObject();
  const view = sellerOrderView(record, sellerA);
  assert.equal(view.items.length, 1);
  assert.equal(view.items[0].name, "Pizza");
  assert.equal(view.itemsSubtotal, 1000);
  assert.equal(view.totalAmount, undefined);
});

test("seller menu endpoint requests only the authenticated seller's food", async t => {
  t.mock.method(FoodItem, "find", query => {
    assert.deepEqual(query, { seller: sellerA });
    return { sort: () => ({ lean: async () => [{ _id: foodA, seller: sellerA }] }) };
  });
  const res = response();
  await sellerProducts(request(), res);
  assert.equal(res.code, 200);
  assert.equal(String(res.data[0].seller), String(sellerA));
});

test("seller portal login rejects customer and super-admin accounts without starting a session", async t => {
  for (const role of [{ isAdmin: false, isSuperAdmin: false }, { isAdmin: true, isSuperAdmin: true }]) {
    const user = { ...role, matchPassword: async () => true, save: () => { throw new Error("Unauthorized login must not save a session"); } };
    const find = t.mock.method(User, "findOne", () => ({ select: async () => user }));
    const res = response();
    await loginUser({ body: { email: "person@example.test", password: "password123", sellerOnly: true } }, res);
    assert.equal(res.code, 403);
    assert.equal(res.data.token, undefined);
    find.mock.restore();
  }
});

test("legacy ownership repair targets only missing snapshots for the seller's dishes", async t => {
  t.mock.method(FoodItem, "find", query => {
    assert.equal(String(query.seller), String(sellerA));
    return { select: () => ({ lean: async () => [{ _id: foodA }] }) };
  });
  t.mock.method(Order, "updateMany", async (query, update, options) => {
    assert.equal(query.items.$elemMatch.seller, null);
    assert.deepEqual(query.items.$elemMatch.foodId.$in, [foodA]);
    assert.equal(String(update.$set["items.$[item].seller"]), String(sellerA));
    assert.equal(options.arrayFilters[0]["item.seller"], null);
  });
  t.mock.method(Order, "find", query => {
    assert.equal(String(query["items.seller"]), String(sellerA));
    return { sort: () => ({ lean: async () => [order().toObject()] }) };
  });
  const res = response();
  await sellerOrders(request(), res);
  assert.equal(res.code, 200);
  assert.equal(res.data.orders[0].items.length, 1);
  assert.equal(Order.updateMany.mock.callCount(), 1);
});

test("seller status changes leave the other kitchen unchanged and overall status waits", async t => {
  noRecovery(t);
  const record = order();
  t.mock.method(Order, "findOne", async query => {
    assert.equal(String(query["items.seller"]), String(sellerA));
    return record;
  });
  t.mock.method(record, "save", async () => record);
  const res = response();
  await updateSellerOrderStatus(request(sellerA, { orderStatus: "Delivered" }), res);
  assert.equal(res.code, 200);
  assert.equal(record.items[0].fulfillmentStatus, "Delivered");
  assert.equal(record.items[1].fulfillmentStatus, "Confirmed");
  assert.equal(record.orderStatus, "Confirmed");
  assert.equal(res.data.order.orderStatus, "Delivered");
  assert.equal(res.data.order.items.length, 1);
});

test("shared order completes only when all kitchens deliver", () => {
  assert.equal(aggregateStatus([{ fulfillmentStatus: "Delivered" }, { fulfillmentStatus: "Out for Delivery" }]), "Out for Delivery");
  assert.equal(aggregateStatus([{ fulfillmentStatus: "Delivered" }, { fulfillmentStatus: "Delivered" }]), "Delivered");
});

test("seller cannot access or update an unrelated order", async t => {
  noRecovery(t);
  t.mock.method(Order, "findOne", async () => null);
  const res = response();
  await updateSellerOrderStatus(request(sellerB, { orderStatus: "Preparing" }), res);
  assert.equal(res.code, 404);
});

test("cancelled and backwards fulfillment changes are rejected", async t => {
  noRecovery(t);
  const record = order();
  t.mock.method(Order, "findOne", async () => record);
  const save = t.mock.method(record, "save", async () => record);
  record.orderStatus = "Cancelled";
  let res = response();
  await updateSellerOrderStatus(request(sellerA, { orderStatus: "Preparing" }), res);
  assert.equal(res.code, 409);
  record.orderStatus = "Delivered";
  res = response();
  await updateSellerOrderStatus(request(sellerA, { orderStatus: "Preparing" }), res);
  assert.equal(res.code, 409);
  assert.equal(save.mock.callCount(), 0);
});

test("simultaneous fulfillment conflicts ask for a refresh", async t => {
  noRecovery(t);
  const record = order();
  t.mock.method(Order, "findOne", async () => record);
  t.mock.method(record, "save", async () => { throw Object.assign(new Error("stale"), { name: "VersionError" }); });
  const res = response();
  await updateSellerOrderStatus(request(sellerA, { orderStatus: "Preparing" }), res);
  assert.equal(res.code, 409);
});

test("new order snapshots actual food owners and prices, ignoring spoofed seller", async t => {
  t.mock.method(FoodItem, "findById", async foodId => ({ _id: foodId, seller: String(foodId) === String(foodA) ? sellerA : sellerB, name: "Dish", price: 500 }));
  t.mock.method(User, "find", () => ({ select: () => ({ lean: async () => [{ _id: sellerA }, { _id: sellerB }] }) }));
  let created;
  t.mock.method(Order, "create", async payload => { created = payload; return { ...payload, _id: id() }; });
  t.mock.method(User, "findByIdAndUpdate", async () => ({}));
  const res = response();
  await placeOrder(request(customer, { items: [{ foodId: String(foodA), quantity: 2, seller: sellerB, price: 1 }, { foodId: String(foodB), quantity: 1 }], deliveryAddress: address, paymentMethod: "cod", deliveryFee: -1000 }), res);
  assert.equal(res.code, 201);
  assert.equal(String(created.items[0].seller), String(sellerA));
  assert.equal(String(created.items[1].seller), String(sellerB));
  assert.equal(created.totalAmount, 1540);
  assert.equal(created.paymentStatus, "Pending");
  assert.equal(created.orderStatus, "Confirmed");
});

test("ownerless food and invalid quantities cannot create unroutable orders", async t => {
  t.mock.method(FoodItem, "findById", async () => ({ _id: foodA, name: "Legacy dish", price: 500 }));
  const create = t.mock.method(Order, "create", async () => { throw new Error("must not create"); });
  for (const [quantity, expected] of [[1, 409], [0, 400], [-1, 400], [1.5, 400], ["2", 400]]) {
    const res = response();
    await placeOrder(request(customer, { items: [{ foodId: String(foodA), quantity }], deliveryAddress: address, paymentMethod: "cod" }), res);
    assert.equal(res.code, expected);
  }
  assert.equal(create.mock.callCount(), 0);
});

test("customer order list ignores a forged userId query", async t => {
  t.mock.method(Order, "find", query => {
    assert.equal(query.user, String(customer));
    return { populate: () => ({ sort: async () => [] }) };
  });
  const res = response();
  await getUserOrders({ ...request(customer), query: { userId: String(sellerA) } }, res);
  assert.equal(res.code, 200);
});

test("ordinary admin cannot read another customer's complete mixed order", async t => {
  const record = order();
  t.mock.method(Order, "findById", () => ({ populate: async () => record }));
  const res = response();
  await getOrderById({ ...request(), params: { orderId: String(record._id) } }, res);
  assert.equal(res.code, 403);
});

test("admins cannot edit or delete another seller's food", async t => {
  t.mock.method(FoodItem, "findById", async () => ({ seller: sellerB }));
  for (const handler of [updateFoodItem, deleteFoodItem]) {
    const res = response();
    await handler(request(), res);
    assert.equal(res.code, 403);
  }
});

test("legacy food assignment only fills missing ownership with an active admin", async t => {
  t.mock.method(User, "findOne", async query => {
    assert.deepEqual(query.status, { $ne: "Blocked" });
    return { _id: sellerA };
  });
  t.mock.method(FoodItem, "findOneAndUpdate", async (query, update) => {
    assert.equal(query.seller, null);
    assert.equal(String(update.$set.seller), String(sellerA));
    return { _id: foodA, seller: sellerA };
  });
  const res = response();
  await assignFoodSeller(request(customer, { sellerId: String(sellerA) }), res);
  assert.equal(res.code, 200);
});

test("super admin status overrides stay consistent with item fulfillment", async t => {
  const record = order();
  t.mock.method(Order, "findById", async () => record);
  t.mock.method(record, "save", async () => record);
  const res = response();
  await updateOrderStatus(request(sellerA, { orderStatus: "Cancelled" }), res);
  assert.equal(res.code, 200);
  assert.ok(record.items.every(item => item.fulfillmentStatus === "Cancelled"));
  assert.equal(sellerOrderView(record.toObject(), sellerA).orderStatus, "Cancelled");
});
