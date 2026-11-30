import Order from "../models/Order.js";
import FoodItem from "../models/FoodItem.js";
import User from "../models/User.js";
import mongoose from "mongoose";
import { aggregateStatus, fulfillmentStatuses, itemStatus, placedOrders, sellerOrderView } from "../utils/orderFulfillment.js";
import { buildSellerOverview } from "../utils/sellerOverview.js";
import { storeStatus, storeTimeZone, validStoreHours } from "../utils/storeHours.js";

function storeSettings(store) {
  return { ordersPaused: Boolean(store.ordersPaused), storeHours: store.storeHours ?? null, timeZone: storeTimeZone, ...storeStatus(store) };
}

export function getSellerSettings(req, res) {
  res.json(storeSettings(req.user));
}

export async function updateSellerSettings(req, res) {
  const { ordersPaused, storeHours } = req.body;
  if (typeof ordersPaused !== "boolean" || !validStoreHours(storeHours)) {
    return res.status(400).json({ message: "Provide valid opening and closing times for each day." });
  }
  try {
    const store = await User.findByIdAndUpdate(req.user._id, { $set: { ordersPaused, storeHours } }, { new: true, runValidators: true });
    res.json(storeSettings(store));
  } catch {
    res.status(500).json({ message: "Unable to save restaurant settings" });
  }
}

export async function sellerOrderAlerts(req, res) {
  try {
    const [unread] = await Order.aggregate([
      { $match: { "items.seller": req.user._id, ...placedOrders } },
      { $project: { receivedAt: { $ifNull: ["$paidAt", "$createdAt"] } } },
      { $match: { receivedAt: { $gt: req.user.sellerOrdersReadAt || new Date(0) } } },
      { $group: { _id: null, count: { $sum: 1 }, latest: { $max: "$receivedAt" } } },
    ]);
    res.json({ count: unread?.count || 0, latest: unread?.latest || null });
  } catch {
    res.status(500).json({ message: "Unable to check new orders" });
  }
}

export async function readSellerOrderAlerts(req, res) {
  const latest = new Date(req.body.latest);
  if (!req.body.latest || !Number.isFinite(latest.getTime()) || latest > new Date()) {
    return res.status(400).json({ message: "Invalid order alert date" });
  }
  try {
    await User.updateOne({ _id: req.user._id }, { $max: { sellerOrdersReadAt: latest } });
    res.json({ success: true });
  } catch {
    res.status(500).json({ message: "Unable to mark orders as read" });
  }
}

export async function sellerOverview(req, res) {
  const period = req.query.period || "30";
  if (!["1", "7", "30", "all"].includes(period)) return res.status(400).json({ message: "Choose today, 7 days, 30 days or all time" });
  try {
    await recoverOwnership(req.user._id);
    const [products, orders] = await Promise.all([
      FoodItem.find({ seller: req.user._id }).lean(),
      Order.find({ "items.seller": req.user._id, ...placedOrders }).lean(),
    ]);
    res.json(buildSellerOverview({ products, orders, sellerId: req.user._id, period }));
  } catch {
    res.status(500).json({ message: "Unable to load your store overview" });
  }
}

export async function sellerProducts(req, res) {
  try {
    const products = await FoodItem.find({ seller: req.user._id }).sort({ createdAt: -1 }).lean();
    res.json(products);
  } catch {
    res.status(500).json({ message: "Unable to load your store menu" });
  }
}

// Recover old orders only when the dish has a known owner. Never replace a snapshot.
async function recoverOwnership(sellerId) {
  const foods = await FoodItem.find({ seller: sellerId }).select("_id").lean();
  const foodIds = foods.map(food => food._id);
  if (!foodIds.length) return;
  await Order.updateMany(
    { items: { $elemMatch: { seller: null, foodId: { $in: foodIds } } } },
    { $set: { "items.$[item].seller": sellerId }, $inc: { __v: 1 } },
    { arrayFilters: [{ "item.seller": null, "item.foodId": { $in: foodIds } }] },
  );
}

// Ownership is captured at purchase time, so deleting a dish does not hide its orders.
export async function sellerOrders(req, res) {
  try {
    const sellerId = String(req.user._id);
    await recoverOwnership(req.user._id);
    const records = await Order.find({ "items.seller": req.user._id, ...placedOrders })
      .sort({ createdAt: -1 }).lean();
    const orders = records.map(order => sellerOrderView(order, sellerId));
    res.json({ orders });
  } catch {
    res.status(500).json({ message: "Unable to load your orders" });
  }
}

export async function updateSellerOrderStatus(req, res) {
  const { orderStatus } = req.body;
  if (!mongoose.isValidObjectId(req.params.id) || !fulfillmentStatuses.includes(orderStatus)) {
    return res.status(400).json({ message: "Invalid order or fulfillment status" });
  }
  try {
    await recoverOwnership(req.user._id);
    const order = await Order.findOne({ _id: req.params.id, "items.seller": req.user._id, ...placedOrders });
    if (!order) return res.status(404).json({ message: "Order not found" });
    const ownItems = order.items.filter(item => String(item.seller) === String(req.user._id));
    if (order.orderStatus === "Cancelled" || ownItems.some(item => itemStatus(item, order) === "Cancelled")) {
      return res.status(409).json({ message: "Cancelled orders cannot be updated" });
    }
    if (ownItems.some(item => fulfillmentStatuses.indexOf(orderStatus) < fulfillmentStatuses.indexOf(itemStatus(item, order)))) {
      return res.status(409).json({ message: "Order status cannot move backwards. Refresh the order." });
    }
    // Freeze legacy statuses before changing the shared overall status.
    for (const item of order.items) {
      item.fulfillmentStatus = itemStatus(item, order);
      if (String(item.seller) === String(req.user._id)) item.fulfillmentStatus = orderStatus;
    }
    order.orderStatus = aggregateStatus(order.items, order.orderStatus);
    await order.save();
    res.json({ order: sellerOrderView(order.toObject(), req.user._id) });
  } catch (error) {
    res.status(error.name === "VersionError" ? 409 : 500).json({ message: "Unable to update order. Refresh and retry." });
  }
}
