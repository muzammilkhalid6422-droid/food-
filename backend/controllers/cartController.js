import mongoose from "mongoose";
import User from "../models/User.js";
import FoodItem from "../models/FoodItem.js";
import { cartLineKey, foodError, foodSelection, foodStoreStatuses, verifyFoodAvailability } from "../utils/foodSelection.js";

const lineKey = item => cartLineKey(item.foodId?._id || item.foodId, item.variantId, item.addOnIds);

function cartFailure(res, error) {
  if (!error.status) console.error("Cart error:", error);
  return res.status(error.status || 500).json({ message: error.status ? error.message : "Unable to update your cart" });
}

export const getCart = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("cart").populate({
      path: "cart.foodId",
      transform: (food, id) => food || { _id: id, name: "Removed dish", price: 0, isHidden: true },
    }).lean();
    if (!user) throw foodError("User not found", 404);
    const statuses = await foodStoreStatuses(user.cart.map(item => item.foodId).filter(Boolean));
    const quantities = new Map();
    for (const item of user.cart) {
      const id = String(item.foodId?._id);
      quantities.set(id, (quantities.get(id) || 0) + item.quantity);
    }
    const cart = user.cart.map(item => {
      const food = item.foodId;
      const row = { ...item, lineKey: lineKey(item), foodId: food, price: food.price, options: [] };
      try {
        Object.assign(row, foodSelection(food, item));
        verifyFoodAvailability(food, statuses, quantities.get(String(food._id)));
      } catch (error) {
        row.unavailable = error.message;
      }
      return row;
    });
    res.json({ cart });
  } catch (error) {
    cartFailure(res, error);
  }
};

// A version check prevents two concurrent changes from overwriting each other.
async function mutateCart(userId, change) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const user = await User.findById(userId).select("cart __v").lean();
    if (!user) throw foodError("User not found", 404);
    const cart = await change(user.cart);
    const version = user.__v ?? { $exists: false };
    const result = await User.updateOne({ _id: userId, __v: version }, { $set: { cart }, $inc: { __v: 1 } });
    if (result.matchedCount) return;
  }
  throw foodError("Your cart changed. Please try again.");
}

async function verifyQuantity(lines, line, quantity) {
  const food = await FoodItem.findById(line.foodId).lean();
  const otherQuantity = lines.reduce((sum, item) => String(item.foodId) === String(line.foodId).toLowerCase() && lineKey(item) !== lineKey(line)
    ? sum + item.quantity : sum, 0);
  const statuses = await foodStoreStatuses(food ? [food] : []);
  verifyFoodAvailability(food, statuses, otherQuantity + quantity);
  foodSelection(food, line);
}

export const addToCart = async (req, res) => {
  try {
    const { foodId, variantId, addOnIds = [], quantity = 1 } = req.body;
    if (!mongoose.isObjectIdOrHexString(foodId) || !Number.isSafeInteger(quantity) || quantity < 1 ||
        !Array.isArray(addOnIds)) throw foodError("Invalid food or quantity", 400);
    const line = { foodId, variantId, addOnIds };
    await mutateCart(req.user._id, async cart => {
      const existing = cart.find(item => lineKey(item) === lineKey(line));
      const total = (existing?.quantity || 0) + quantity;
      await verifyQuantity(cart, line, total);
      if (existing) existing.quantity = total;
      else cart.push({ ...line, quantity });
      return cart;
    });
    res.json({ message: "Item added to cart" });
  } catch (error) {
    cartFailure(res, error);
  }
};

export const updateCartItemQuantity = async (req, res) => {
  try {
    const { quantity } = req.body;
    if (!Number.isSafeInteger(quantity) || quantity < 1) throw foodError("Invalid quantity", 400);
    await mutateCart(req.user._id, async cart => {
      const line = cart.find(item => lineKey(item) === req.params.foodId);
      if (!line) throw foodError("Cart item not found", 404);
      if (quantity > line.quantity) await verifyQuantity(cart, line, quantity);
      line.quantity = quantity;
      return cart;
    });
    res.json({ message: "Quantity updated" });
  } catch (error) {
    cartFailure(res, error);
  }
};

export const removeFromCart = async (req, res) => {
  try {
    await mutateCart(req.user._id, cart => cart.filter(item => lineKey(item) !== req.params.foodId));
    res.json({ message: "Item removed" });
  } catch (error) {
    cartFailure(res, error);
  }
};

export const clearCart = async (req, res) => {
  try {
    await mutateCart(req.user._id, () => []);
    res.json({ message: "Cart cleared", cart: [] });
  } catch (error) {
    cartFailure(res, error);
  }
};
