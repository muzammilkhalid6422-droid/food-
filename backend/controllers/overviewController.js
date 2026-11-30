import User from "../models/User.js";
import FoodItem from "../models/FoodItem.js";
import Order from "../models/Order.js";
import Reservation from "../models/Reservation.js";
import { placedOrders } from "../utils/orderFulfillment.js";

export async function overview(req, res) {
  try {
    const [users, products, orders, reservations] = await Promise.all([
      User.find().select("name email isAdmin isSuperAdmin status createdAt lastLogin").sort({ createdAt: -1 }).lean(),
      FoodItem.find().sort({ createdAt: -1 }).lean(),
      Order.find(placedOrders).populate("user", "name email").sort({ createdAt: -1 }).lean(),
      Reservation.find().sort({ createdAt: -1 }).lean(),
    ]);
    res.json({ users, products, orders, reservations, revenue: orders.filter(o => o.paymentStatus === "Paid" && o.orderStatus !== "Cancelled").reduce((sum, o) => sum + o.totalAmount, 0) });
  } catch {
    res.status(500).json({ message: "Unable to load website records" });
  }
}

export async function updateOrderStatus(req, res) {
  const allowed = ["Confirmed", "Preparing", "Out for Delivery", "Delivered", "Cancelled"];
  const { orderStatus, paymentStatus } = req.body;
  if (orderStatus !== undefined && !allowed.includes(orderStatus)) return res.status(400).json({ message: "Invalid order status" });
  if (paymentStatus !== undefined && paymentStatus !== "Paid") return res.status(400).json({ message: "Invalid payment status" });
  if (orderStatus === undefined && paymentStatus === undefined) return res.status(400).json({ message: "No changes supplied" });
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (paymentStatus && (order.paymentMethod !== "cod" || order.orderStatus === "Cancelled" || orderStatus === "Cancelled")) return res.status(400).json({ message: "Cash can only be collected for an active cash on delivery order" });
    if (orderStatus) {
      order.orderStatus = orderStatus;
      for (const item of order.items) item.fulfillmentStatus = orderStatus;
    }
    if (paymentStatus) order.paymentStatus = paymentStatus;
    await order.save();
    res.json({ order });
  } catch {
    res.status(400).json({ message: "Unable to update order" });
  }
}
