import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import Stripe from "stripe";
import FoodItem from "../models/FoodItem.js";
import Order from "../models/Order.js";
import User from "../models/User.js";
import { updateFoodAvailability } from "../controllers/foodController.js";
import { addToCart, removeFromCart, updateCartItemQuantity } from "../controllers/cartController.js";
import { calculateOrder, placeOrder, quoteOrder } from "../controllers/orderController.js";
import { readSellerOrderAlerts, sellerOrderAlerts, updateSellerSettings } from "../controllers/sellerController.js";
import { cartLineKey, foodSelection, normalizeFoodOptions } from "../utils/foodSelection.js";
import { storeStatus, validStoreHours } from "../utils/storeHours.js";
import { quoteSignature } from "../utils/cardPayment.js";

const id = () => new mongoose.Types.ObjectId();
const response = () => ({
  code: 200,
  status(code) { this.code = code; return this; },
  json(data) { this.data = data; return this; },
});

test("weekly availability uses Pakistan time and carries an overnight shift into the next day", () => {
  const storeHours = [null, { open: "22:00", close: "02:00" }, null, null, null, null, null];
  assert.ok(validStoreHours(storeHours));
  assert.ok(!validStoreHours([{ open: "25:00", close: "05:00" }]));
  assert.equal(storeStatus({ storeHours }, new Date("2026-11-16T20:30:00Z")).acceptingOrders, true);
  assert.equal(storeStatus({ storeHours }, new Date("2026-11-16T21:00:00Z")).acceptingOrders, false);
  assert.equal(storeStatus({ storeHours, ordersPaused: true }, new Date("2026-11-16T17:30:00Z")).statusLabel, "Orders paused");
  assert.equal(storeStatus({}).acceptingOrders, true);
  const user = new User({ name: "Kitchen", email: "seller@example.test", password: "placeholder", storeHours });
  assert.equal(user.validateSync(), undefined);
  assert.equal(user.storeHours[0], null);
});

test("quick stock and visibility updates affect only the seller's own dish", async t => {
  const seller = id();
  const dish = id();
  const update = t.mock.method(FoodItem, "findOneAndUpdate", async (query, change) => {
    assert.deepEqual(query, { _id: String(dish), seller });
    assert.deepEqual(change, { $set: { stock: 0, isHidden: true } });
    return { _id: dish, ...change.$set };
  });
  const request = { user: { _id: seller }, params: { id: String(dish) } };
  const saved = response();
  await updateFoodAvailability({ ...request, body: { stock: 0, isHidden: true, seller: id() } }, saved);
  assert.equal(saved.data.foodItem.stock, 0);
  const invalid = response();
  await updateFoodAvailability({ ...request, body: { stock: -1 } }, invalid);
  assert.equal(invalid.code, 400);
  assert.equal(update.mock.callCount(), 1);
});

test("cart configurations have stable identities and quotes price only current seller-defined selections", async t => {
  const seller = id();
  const foodId = id();
  const variants = normalizeFoodOptions([{ name: "Large", price: 700 }]);
  const addOns = normalizeFoodOptions([{ name: "Extra cheese", price: 50 }, { name: "Olives", price: 25 }]);
  assert.throws(() => normalizeFoodOptions([{ name: "Large", price: 10 }, { name: "large", price: 20 }]), /unique/);
  const food = { _id: foodId, seller, name: "Pizza", price: 100, stock: 3, variants, addOns };
  const selection = { variantId: variants[0]._id, addOnIds: addOns.map(option => option._id) };
  assert.equal(cartLineKey(foodId, selection.variantId, selection.addOnIds), cartLineKey(foodId, selection.variantId, [...selection.addOnIds].reverse()));
  assert.notEqual(cartLineKey(foodId, selection.variantId, selection.addOnIds), cartLineKey(foodId));
  assert.throws(() => foodSelection(food, { variantId: id() }), /current options/);
  let ordersPaused = false;
  t.mock.method(User, "find", () => ({ select: () => ({ lean: async () => [{ _id: seller, ordersPaused }] }) }));
  t.mock.method(FoodItem, "findById", async () => food);
  const quote = async items => {
    const res = response();
    await quoteOrder({ body: { items } }, res);
    return res;
  };
  const line = { foodId, quantity: 2, price: 1, ...selection };
  const priced = await quote([line]);
  assert.equal(priced.data.totalAmount, 1590);
  assert.deepEqual(priced.data.items[0].options, ["Large", "Extra cheese", "Olives"]);
  assert.equal((await quote([line, { ...line, addOnIds: [] }])).code, 409);
  ordersPaused = true;
  assert.match((await quote([line])).data.message, /orders paused/);
  ordersPaused = false;
  food.isHidden = true;
  assert.equal((await quote([line])).code, 409);
});

test("restaurant settings and alert read state are scoped to the authenticated seller", async t => {
  const seller = id();
  const latest = new Date(Date.now() - 60_000);
  t.mock.method(User, "findByIdAndUpdate", async (userId, { $set }) => {
    assert.equal(userId, seller);
    return $set;
  });
  t.mock.method(Order, "aggregate", async pipeline => {
    assert.equal(pipeline[0].$match["items.seller"], seller);
    return [{ count: 2, latest }];
  });
  t.mock.method(User, "updateOne", async (query, update) => {
    assert.deepEqual(query, { _id: seller });
    assert.deepEqual(update, { $max: { sellerOrdersReadAt: latest } });
  });
  const user = { _id: seller };
  const settings = response();
  await updateSellerSettings({ user, body: { sellerId: id(), ordersPaused: true, storeHours: null } }, settings);
  assert.equal(settings.data.acceptingOrders, false);
  const alerts = response();
  await sellerOrderAlerts({ user }, alerts);
  assert.deepEqual(alerts.data, { count: 2, latest });
  const marked = response();
  await readSellerOrderAlerts({ user, body: { latest: latest.toISOString() } }, marked);
  assert.equal(marked.data.success, true);
});

test("cart updates and removes only the chosen variant while retaining a legacy cart line", async t => {
  const seller = id();
  const user = { _id: id() };
  const foodId = id();
  const addOns = normalizeFoodOptions([{ name: "Olives", price: 30 }]);
  const food = { _id: foodId, seller, name: "Pizza", price: 400, stock: 3, addOns };
  let cart = [{ foodId, quantity: 1 }];
  let version = 0;
  t.mock.method(FoodItem, "findById", () => ({ lean: async () => food }));
  t.mock.method(User, "find", () => ({ select: () => ({ lean: async () => [{ _id: seller }] }) }));
  t.mock.method(User, "findById", () => ({
    select: () => ({ lean: async () => ({ cart: cart.map(item => ({ ...item })), __v: version }) }),
  }));
  t.mock.method(User, "updateOne", async (query, { $set }) => {
    assert.deepEqual(query, { _id: user._id, __v: version });
    cart = $set.cart;
    version += 1;
    return { matchedCount: 1 };
  });
  const addOnIds = addOns.map(option => option._id);
  const lineKey = cartLineKey(foodId, undefined, addOnIds);
  const added = response();
  await addToCart({ user, body: { foodId, addOnIds } }, added);
  assert.equal(added.code, 200);
  assert.equal(cart.length, 2);
  const update = quantity => {
    const res = response();
    return updateCartItemQuantity({ user, body: { quantity }, params: { foodId: lineKey } }, res).then(() => res);
  };
  assert.equal((await update(3)).code, 409);
  assert.equal((await update(2)).code, 200);
  assert.deepEqual(cart.map(item => item.quantity), [1, 2]);
  await removeFromCart({ user, params: { foodId: lineKey } }, response());
  assert.deepEqual(cart, [{ foodId, quantity: 1 }]);
});

test("card checkout validates availability before capture and reuses an already paid order", async t => {
  const previousKey = process.env.STRIPE_SECRET_KEY;
  process.env.STRIPE_SECRET_KEY = "sk_test_placeholder";
  t.after(() => {
    if (previousKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = previousKey;
  });
  const user = { id: String(id()) };
  const seller = id();
  const foodId = id();
  const food = { _id: foodId, seller, name: "Pizza", price: 400, stock: 3 };
  const deliveryAddress = { fullName: "Customer", mobileNumber: "03000000000", roomNumber: "1", street: "Main St", city: "Lahore", state: "Punjab", pincode: "54000" };
  const payload = { items: [{ foodId, quantity: 1 }], paymentMethod: "card", paymentIntentId: "pi_test123", deliveryAddress };
  let paused = false;
  t.mock.method(FoodItem, "findById", async () => food);
  t.mock.method(User, "find", () => ({ select: () => ({ lean: async () => [{ _id: seller, ordersPaused: paused }] }) }));
  const quote = await calculateOrder(payload);
  const stripe = Stripe.resources.PaymentIntents.prototype;
  t.mock.method(stripe, "retrieve", async () => ({
    metadata: { customer: user.id, quote: quoteSignature(quote) },
    currency: "pkr", status: "requires_capture", amount: 44000,
  }));
  const capture = t.mock.method(stripe, "capture", async () => ({ status: "succeeded" }));
  let order;
  t.mock.method(Order, "findOne", async () => order);
  const insert = t.mock.method(Order, "findOneAndUpdate", async (_identity, { $setOnInsert }) => {
    order = { _id: id(), ...$setOnInsert };
    return order;
  });
  t.mock.method(Order, "updateOne", async (_identity, { $set }) => Object.assign(order, $set));
  t.mock.method(User, "findByIdAndUpdate", async () => ({}));
  const submit = async () => {
    const res = response();
    await placeOrder({ user, body: payload }, res);
    return res;
  };
  paused = true;
  assert.equal((await submit()).code, 409);
  assert.equal(capture.mock.callCount(), 0);
  paused = false;
  const paid = await submit();
  assert.equal(paid.code, 201);
  assert.equal(paid.data.order.paymentStatus, "Paid");
  assert.equal((await submit()).data.order._id, paid.data.order._id);
  assert.equal(insert.mock.callCount(), 1);
  assert.equal(capture.mock.callCount(), 1);
});
