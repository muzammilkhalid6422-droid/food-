import test from "node:test";
import assert from "node:assert/strict";
import { buildSellerOverview, itemDiscounts } from "../utils/sellerOverview.js";
import { sellerOverview } from "../controllers/sellerController.js";
import FoodItem from "../models/FoodItem.js";
import Order from "../models/Order.js";

const now = new Date("2026-11-06T09:00:00Z");
const item = (seller = "seller-a", price = 100, quantity = 1, foodId = "food-a") => ({ seller, foodId, name: foodId, price, quantity });
const order = (overrides = {}) => ({ _id: "order-1", user: "customer-1", createdAt: "2026-11-06T08:00:00Z", orderStatus: "Confirmed", paymentMethod: "card", paymentStatus: "Paid", items: [item()], discount: 0, deliveryFee: 40, deliveryAddress: { fullName: "Guest" }, ...overrides });
const overview = (orders, options = {}) => buildSellerOverview({ products: [], orders, sellerId: "seller-a", now, ...options });

test("sales split mixed orders and discounts without attributing another store's revenue", () => {
  const result = overview([order({ items: [item("seller-a", 500, 2), item("seller-b", 300)], discount: 130, totalAmount: 1210 })]);
  assert.equal(result.summary.grossSales, 1000);
  assert.equal(result.summary.discounts, 100);
  assert.equal(result.summary.netSales, 900);
  assert.equal(result.summary.paidSales, 900);
  assert.equal(result.summary.unitsSold, 2);
  assert.equal(result.summary.averageOrderValue, 900);
  assert.equal(result.topProducts.length, 1);
  assert.equal(result.topProducts[0].grossSales, 1000);
  assert.equal(result.dailySales.at(-1).netSales, 900);
  assert.equal(result.recentOrders[0].netAmount, 900);
});

test("coupon shares conserve paisa and never exceed item value", () => {
  const record = order({ items: [item("seller-a", 1), item("seller-b", 1), item("seller-c", 1)], discount: 0.01 });
  assert.deepEqual(itemDiscounts(record), [1, 0, 0]);
  const totals = ["seller-a", "seller-b", "seller-c"].map(sellerId => overview([record], { sellerId }).summary.netSales);
  assert.equal(Math.round(totals.reduce((sum, value) => sum + value, 0) * 100), 299);
  record.discount = 50;
  assert.deepEqual(itemDiscounts(record), [100, 100, 100]);
  assert.equal(overview([record]).summary.netSales, 0);
});

test("cancelled and failed orders are visible in counts but excluded from sales", () => {
  const result = overview([
    order({ _id: "paid", items: [item("seller-a", 100)] }),
    order({ _id: "cod", items: [item("seller-a", 200)], paymentMethod: "cod", paymentStatus: "Pending" }),
    order({ _id: "pending-card", items: [item("seller-a", 50)], paymentStatus: "Pending" }),
    order({ _id: "cancelled", items: [item("seller-a", 500)], orderStatus: "Cancelled" }),
    order({ _id: "failed", items: [item("seller-a", 400)], paymentStatus: "Failed" }),
    order({ _id: "unrelated", items: [item("seller-b", 99999)] }),
  ]);
  assert.equal(result.summary.totalOrders, 5);
  assert.equal(result.summary.cancelledOrders, 1);
  assert.equal(result.summary.failedPaymentOrders, 1);
  assert.equal(result.summary.netSales, 350);
  assert.equal(result.summary.paidSales, 100);
  assert.equal(result.summary.pendingCod, 200);
  assert.equal(result.summary.pendingCard, 50);
  assert.equal(result.summary.unitsSold, 3);
  assert.equal(result.summary.customers, 1);
  assert.equal(result.summary.netSales, result.summary.paidSales + result.summary.pendingCod + result.summary.pendingCard);
});

test("today uses Pakistan midnight and all-time active queue survives sales filters", () => {
  const result = overview([
    order({ _id: "today-pkt", createdAt: "2026-11-05T19:00:00Z", items: [item("seller-a", 100)] }),
    order({ _id: "yesterday-pkt", createdAt: "2026-11-05T18:59:59Z", items: [item("seller-a", 200)] }),
    order({ _id: "older", createdAt: "2026-09-01T08:00:00Z", items: [item("seller-a", 300)] }),
  ], { period: "1" });
  assert.equal(result.fromDay, "2026-11-06");
  assert.equal(result.summary.totalOrders, 1);
  assert.equal(result.summary.netSales, 100);
  assert.equal(result.today.orders, 1);
  assert.equal(result.operations.activeOrders, 3);
  assert.equal(result.dailySales.length, 1);
  assert.equal(result.dailySales[0].netSales, 100);
  assert.equal(result.recentOrders.length, 3);
});

test("inventory alerts and retail value include only the seller's current menu", () => {
  const products = [
    { _id: "a", seller: "seller-a", name: "Pizza", category: "Pizza", stock: 7, price: 500 },
    { _id: "b", seller: "seller-a", name: "Burger", category: "Burger", stock: 2, price: 200 },
    { _id: "c", seller: "seller-a", name: "Biryani", category: "Biryani", stock: 0, price: 300 },
    { _id: "other", seller: "seller-b", name: "Other", stock: 100, price: 10000 },
  ];
  const result = overview([], { products });
  assert.deepEqual(result.inventory, { dishes: 3, availableDishes: 2, availableUnits: 9, lowStock: 1, outOfStock: 1, retailValue: 3900, categories: 3 });
  assert.deepEqual(result.stockAlerts.map(product => product._id), ["c", "b"]);
});

test("deleted foods retain historic sales and seller fulfillment drives order counts", () => {
  const result = overview([order({ items: [
    { ...item("seller-a", 120, 2, "deleted-food"), fulfillmentStatus: "Delivered" },
    { ...item("seller-b", 500), fulfillmentStatus: "Preparing" },
  ], orderStatus: "Preparing" })]);
  assert.equal(result.summary.netSales, 240);
  assert.equal(result.summary.deliveredOrders, 1);
  assert.equal(result.operations.activeOrders, 0);
  assert.equal(result.inventory.dishes, 0);
  assert.equal(result.topProducts[0].name, "deleted-food");
});

test("new stores return a complete zero state and all-time chart has 14 dates", () => {
  const result = overview([], { period: "all" });
  assert.equal(result.summary.netSales, 0);
  assert.equal(result.summary.averageOrderValue, 0);
  assert.equal(result.inventory.availableUnits, 0);
  assert.equal(result.dailySales.length, 14);
  assert.ok(result.dailySales.every(day => day.netSales === 0));
  assert.deepEqual(result.recentOrders, []);
});

test("overview endpoint scopes both data queries to the authenticated seller", async t => {
  const sellerId = "seller-a";
  const find = t.mock.method(FoodItem, "find", query => {
    assert.deepEqual(query, { seller: sellerId });
    return { select: () => ({ lean: async () => [] }), lean: async () => [] };
  });
  t.mock.method(Order, "find", query => {
    assert.equal(query["items.seller"], sellerId);
    assert.deepEqual(query.$or, [{ paymentIntentId: { $exists: false } }, { paymentStatus: "Paid" }]);
    return { lean: async () => [order()] };
  });
  const res = { code: 200, status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
  await sellerOverview({ user: { _id: sellerId }, query: { period: "7", sellerId: "seller-b" } }, res);
  assert.equal(res.code, 200);
  assert.equal(res.data.period, "7");
  assert.equal(find.mock.callCount(), 2);
  await sellerOverview({ user: { _id: sellerId }, query: { period: "1000" } }, res);
  assert.equal(res.code, 400);
});
