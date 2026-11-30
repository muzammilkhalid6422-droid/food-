import mongoose from "mongoose";
import User from "../models/User.js";
import FoodItem from "../models/FoodItem.js";
import { visibleFood } from "../utils/foodSelection.js";
import { storeStatus } from "../utils/storeHours.js";

export const sellerFilter = { isAdmin: true, isSuperAdmin: { $ne: true }, isLocalAdmin: { $ne: true }, status: "Active" };
export async function restaurants(req, res) {
  try {
    const sellers = await User.find(sellerFilter).select("name status ordersPaused storeHours").sort({ name: 1 }).lean();
    const dishes = await FoodItem.find({ ...visibleFood, seller: { $in: sellers.map(s => s._id) } }).select("seller category image price stock").lean();
    res.json(sellers.map(seller => {
      const menu = dishes.filter(d => String(d.seller) === String(seller._id));
      const status = storeStatus(seller);
      return { _id: seller._id, name: seller.name, ...status, categories: [...new Set(menu.map(d => d.category))], image: menu[0]?.image, menuCount: menu.length, availableCount: status.acceptingOrders ? menu.filter(d => (d.stock ?? 10) > 0).length : 0 };
    }));
  } catch { res.status(500).json({ message: "Could not load restaurants" }); }
}
export async function restaurant(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "Invalid restaurant" });
  try {
    const seller = await User.findOne({ ...sellerFilter, _id: req.params.id }).select("name status ordersPaused storeHours").lean();
    if (!seller) return res.status(404).json({ message: "Restaurant not found" });
    const menu = await FoodItem.find({ ...visibleFood, seller: seller._id }).sort({ name: 1 }).lean();
    res.json({ restaurant: { _id: seller._id, name: seller.name, storeHours: seller.storeHours, ...storeStatus(seller) }, menu });
  } catch { res.status(500).json({ message: "Could not load restaurant" }); }
}
