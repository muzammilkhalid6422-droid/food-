import mongoose from "mongoose";
import User from "../models/User.js";
import { storeStatus } from "./storeHours.js";

export const visibleFood = { isHidden: { $ne: true } };

export function foodError(message, status = 409) {
  return Object.assign(new Error(message), { status });
}

export function normalizeFoodOptions(value) {
  if (value === undefined) return undefined;
  let options;
  try {
    options = typeof value === "string" ? JSON.parse(value) : value;
  } catch {
    throw foodError("Invalid dish options", 400);
  }
  if (!Array.isArray(options) || options.length > 12) throw foodError("A dish can have up to 12 options of each type", 400);
  const names = new Set();
  const ids = new Set();
  return options.map(option => {
    const name = typeof option?.name === "string" ? option.name.trim() : "";
    const price = option?.price;
    if (!name || name.length > 60 || !Number.isFinite(price) || price < 0 ||
        price > 1000000 || Math.abs(price * 100 - Math.round(price * 100)) > 0.000001 ||
        (option._id && !mongoose.isObjectIdOrHexString(option._id))) {
      throw foodError("Each option needs a name and a valid PKR price", 400);
    }
    const id = option._id || new mongoose.Types.ObjectId();
    if (names.has(name.toLowerCase()) || ids.has(String(id))) throw foodError("Dish options must be unique", 400);
    names.add(name.toLowerCase());
    ids.add(String(id));
    return { _id: id, name, price };
  });
}

export function cartLineKey(foodId, variantId, addOnIds = []) {
  const extras = addOnIds.map(id => String(id).toLowerCase()).sort();
  const food = String(foodId).toLowerCase();
  return variantId || extras.length ? [food, String(variantId || "").toLowerCase(), extras.join(".")].join("~") : food;
}

export function foodSelection(food, { variantId, addOnIds = [] }) {
  if (!Array.isArray(addOnIds) || addOnIds.length > 12 ||
      addOnIds.some(id => !mongoose.isObjectIdOrHexString(id)) ||
      new Set(addOnIds.map(id => String(id).toLowerCase())).size !== addOnIds.length ||
      (variantId && !mongoose.isObjectIdOrHexString(variantId))) {
    throw foodError("Invalid dish selection", 400);
  }
  const variant = variantId && food.variants?.find(option => String(option._id) === String(variantId).toLowerCase());
  const addOns = addOnIds.map(id => food.addOns?.find(option => String(option._id) === String(id).toLowerCase()));
  if ((variantId && !variant) || (!variantId && food.variants?.length) || addOns.some(option => !option)) {
    throw foodError(`Choose current options for ${food.name}.`);
  }
  const price = Math.round(((variant ? variant.price : food.price) + addOns.reduce((sum, option) => sum + option.price, 0)) * 100) / 100;
  const options = [variant?.name, ...addOns.map(option => option.name)].filter(Boolean);
  return { price, options };
}

export async function foodStoreStatuses(foods) {
  const sellerIds = [...new Set(foods.map(food => food.seller && String(food.seller)).filter(Boolean))];
  if (!sellerIds.length) return new Map();
  const stores = await User.find({ _id: { $in: sellerIds } }).select("status ordersPaused storeHours").lean();
  return new Map(stores.map(store => [String(store._id), storeStatus(store)]));
}

export function verifyFoodAvailability(food, statuses, quantity) {
  if (!food || food.isHidden || !food.seller) throw foodError(food ? `${food.name} is temporarily unavailable.` : "A food item is no longer available.");
  const status = statuses.get(String(food.seller)) || storeStatus(null);
  if (!status.acceptingOrders) throw foodError(`${food.name}: ${status.statusLabel.toLowerCase()}.`);
  if (quantity > (food.stock ?? 10)) throw foodError(`Only ${food.stock ?? 10} of ${food.name} available.`);
}
