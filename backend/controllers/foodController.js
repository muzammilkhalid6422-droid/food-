import FoodItem from "../models/FoodItem.js";
import cloudinary from "../config/cloudinary.js";
import User from "../models/User.js";
import mongoose from "mongoose";
import { foodError, foodStoreStatuses, normalizeFoodOptions, visibleFood } from "../utils/foodSelection.js";
import { storeStatus } from "../utils/storeHours.js";

const imageUrl = file => file.path.startsWith("http") ? file.path : `${process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 5000}`}/uploads/food/${file.filename}`;
const publicId = file => file.path.startsWith("http") ? file.filename : undefined;

/* ===================================================
   GET ALL FOOD ITEMS
=================================================== */
export const getAllFoodItems = async (req, res) => {
  try {
    const foodItems = await FoodItem.find(visibleFood).lean();
    const statuses = await foodStoreStatuses(foodItems);
    res.json(foodItems.map(food => ({ ...food, ...(statuses.get(String(food.seller)) || storeStatus(null)) })));
  } catch (error) {
    console.error("Error fetching food items:", error);
    res.status(500).json({ message: "Server error" });
  }
};

export const getAdminFoodItems = async (_req, res) => {
  try {
    res.json(await FoodItem.find().lean());
  } catch {
    res.status(500).json({ message: "Unable to load food items" });
  }
};

/* ===================================================
   GET SINGLE FOOD ITEM BY ID
=================================================== */
export const getFoodItemById = async (req, res) => {
  try {
    const { id } = req.params;
    const food = await FoodItem.findById(id).lean();

    if (!food || food.isHidden) {
      return res.status(404).json({
        success: false,
        message: "Food item not found",
      });
    }

    const statuses = await foodStoreStatuses([food]);
    res.status(200).json({
      success: true,
      foodItem: { ...food, ...(statuses.get(String(food.seller)) || storeStatus(null)) },
    });
  } catch (error) {
    console.error("Error fetching food item by ID:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

/* ===================================================
   ADD FOOD ITEM
=================================================== */
export const addFoodItem = async (req, res) => {
  try {
    const { name, price, rating, category, stock } = req.body;

    // ✅ image required
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Food image is required",
      });
    }

    const newFood = await FoodItem.create({
      seller: req.user._id,
      name,
      price,
      rating,
      category,
      variants: normalizeFoodOptions(req.body.variants),
      addOns: normalizeFoodOptions(req.body.addOns),
      stock: stock !== undefined && stock !== "" ? Number(stock) : 10,
      image: imageUrl(req.file), // ✅ Cloudinary URL
      imagePublicId: publicId(req.file), // needed for delete/update
    });

    res.status(201).json({
      success: true,
      message: "Food item added successfully",
      foodItem: newFood,
    });
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ message: error.message });
    console.error("ADD FOOD ERROR:", error);
    res.status(500).json({
      success: false,
      message: "Failed to add food item",
    });
  }
};

/* ===================================================
   UPDATE FOOD ITEM
=================================================== */
export const updateFoodItem = async (req, res) => {
  try {
    const { id } = req.params;

    const food = await FoodItem.findById(id);

    if (!food) {
      return res.status(404).json({
        success: false,
        message: "Food item not found",
      });
    }

    const { name, price, rating, category, stock } = req.body;

    if (!req.user.isSuperAdmin && String(food.seller) !== String(req.user._id)) {
      return res.status(403).json({ message: "You can only update your own food items" });
    }
    const variants = normalizeFoodOptions(req.body.variants);
    const addOns = normalizeFoodOptions(req.body.addOns);

    /* ===== IF NEW IMAGE UPLOADED ===== */
    if (req.file) {
      // delete old cloudinary image
      if (food.imagePublicId) {
        await cloudinary.uploader.destroy(food.imagePublicId);
      }

      food.image = imageUrl(req.file);
      food.imagePublicId = publicId(req.file);
    }

    // update fields
    food.name = name || food.name;
    food.price = price !== undefined ? price : food.price;
    food.rating = rating !== undefined ? rating : food.rating;
    food.category = category || food.category;
    if (variants !== undefined) food.variants = variants;
    if (addOns !== undefined) food.addOns = addOns;
    if (stock !== undefined && stock !== "") {
      food.stock = Number(stock);
    }

    await food.save();

    res.status(200).json({
      success: true,
      message: "Food item updated successfully",
      foodItem: food,
    });
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ message: error.message });
    console.error("UPDATE FOOD ERROR:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update food item",
    });
  }
};

export const updateFoodAvailability = async (req, res) => {
  try {
    const { id } = req.params;
    const { stock, isHidden } = req.body;
    if (!mongoose.isObjectIdOrHexString(id)) throw foodError("Invalid food ID", 400);
    if (stock === undefined && isHidden === undefined) throw foodError("Provide stock or menu visibility", 400);
    if (stock !== undefined && (!Number.isSafeInteger(stock) || stock < 0)) throw foodError("Stock must be a non-negative whole number", 400);
    if (isHidden !== undefined && typeof isHidden !== "boolean") throw foodError("Invalid menu visibility", 400);
    const filter = req.user.isSuperAdmin ? { _id: id } : { _id: id, seller: req.user._id };
    const changes = {};
    if (stock !== undefined) changes.stock = stock;
    if (isHidden !== undefined) changes.isHidden = isHidden;
    const foodItem = await FoodItem.findOneAndUpdate(filter, { $set: changes }, { new: true, runValidators: true });
    if (!foodItem) throw foodError("Food item not found", 404);
    res.json({ foodItem });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.status ? error.message : "Unable to update availability" });
  }
};

/* ===================================================
   DELETE FOOD ITEM
=================================================== */
export const deleteFoodItem = async (req, res) => {
  try {
    const { id } = req.params;

    const food = await FoodItem.findById(id);

    if (!food) {
      return res.status(404).json({
        success: false,
        message: "Food item not found",
      });
    }

    if (!req.user.isSuperAdmin && String(food.seller) !== String(req.user._id)) {
      return res.status(403).json({ message: "You can only delete your own food items" });
    }

    // ✅ delete image from cloudinary
    if (food.imagePublicId) {
      await cloudinary.uploader.destroy(food.imagePublicId);
    }

    await FoodItem.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: "Food item deleted successfully",
    });
  } catch (error) {
    console.error("DELETE FOOD ERROR:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete food item",
    });
  }
};

// Existing dishes without an owner must be assigned explicitly; ownership cannot be inferred.
export const assignFoodSeller = async (req, res) => {
  const { sellerId } = req.body;
  if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(sellerId)) {
    return res.status(400).json({ message: "Valid food and seller IDs are required" });
  }
  try {
    const seller = await User.findOne({ _id: sellerId, status: { $ne: "Blocked" }, $or: [{ isAdmin: true }, { isSuperAdmin: true }] });
    if (!seller) return res.status(400).json({ message: "Choose an active admin as seller" });
    const food = await FoodItem.findOneAndUpdate(
      { _id: req.params.id, seller: null },
      { $set: { seller: seller._id } },
      { new: true, runValidators: true },
    );
    if (!food) return res.status(409).json({ message: "Food not found or already has a seller. Refresh records." });
    res.json({ foodItem: food, message: "Seller assigned. Related legacy orders will appear on their dashboard." });
  } catch {
    res.status(500).json({ message: "Unable to assign seller" });
  }
};
