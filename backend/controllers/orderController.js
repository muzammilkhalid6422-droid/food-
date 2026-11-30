// import Order from "../models/Order.js";
// import User from "../models/User.js";
// import FoodItem from "../models/FoodItem.js";

//  Place a new order with delivery address
import Order from "../models/Order.js";
import User from "../models/User.js";
import FoodItem from "../models/FoodItem.js";
import Coupon from "../models/Coupon.js";
import { staticCoupons } from "../utils/staticCoupons.js";
import mongoose from "mongoose";
import { foodError, foodSelection, foodStoreStatuses, verifyFoodAvailability } from "../utils/foodSelection.js";
import { quoteSignature, stripeClient } from "../utils/cardPayment.js";
import { placedOrders } from "../utils/orderFulfillment.js";

export async function calculateOrder({ items, couponCode }) {
    const deliveryFee = 40;
    if (!Array.isArray(items) || items.length === 0) {
      throw foodError("Cart is empty", 400);
    }
    if (items.some(item => !item || !mongoose.isObjectIdOrHexString(item.foodId) || !Number.isSafeInteger(item.quantity) || item.quantity <= 0)) {
      throw foodError("Each item needs a valid food ID and a positive whole quantity", 400);
    }
    if (couponCode != null && typeof couponCode !== "string") {
      throw foodError("Invalid coupon code", 400);
    }

    const quantities = new Map();
    for (const item of items) {
      const id = String(item.foodId).toLowerCase();
      quantities.set(id, (quantities.get(id) || 0) + item.quantity);
    }
    const foods = new Map(await Promise.all([...quantities.keys()].map(async id => [id, await FoodItem.findById(id)])));
    const statuses = await foodStoreStatuses([...foods.values()].filter(Boolean));
    for (const [id, quantity] of quantities) verifyFoodAvailability(foods.get(id), statuses, quantity);
    const orderItems = items.map(item => {
        const food = foods.get(String(item.foodId).toLowerCase());
        return {
          foodId: food._id,
          seller: food.seller,
          fulfillmentStatus: "Confirmed",
          name: food.name,
          quantity: item.quantity,
          ...foodSelection(food, item),
        };
    });

    /* ---------------- CALCULATE CART TOTAL ---------------- */
    const cartTotal = orderItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    /* ---------------- APPLY COUPON (IF ANY) ---------------- */
    let discount = 0;
    let appliedCoupon = null;

    if (couponCode) {
      const upperCode = couponCode.toUpperCase();

      let coupon =
        staticCoupons.find(c => c.code === upperCode && c.isActive) ||
        await Coupon.findOne({ code: upperCode, isActive: true });

      if (!coupon) {
        throw foodError("Invalid coupon", 400);
      }

      if (coupon.expiryDate && new Date() > coupon.expiryDate) {
        throw foodError("Coupon expired", 400);
      }

      if (coupon.minOrderValue && cartTotal < coupon.minOrderValue) {
        throw foodError(`Minimum order PKR ${coupon.minOrderValue} required`, 400);
      }

      if (coupon.discountType === "percentage") {
        discount = (cartTotal * coupon.discountValue) / 100;
        if (coupon.maxDiscount && discount > coupon.maxDiscount) {
          discount = coupon.maxDiscount;
        }
      } else {
        discount = coupon.discountValue;
      }

      appliedCoupon = {
        code: coupon.code,
        discount,
        discountType: coupon.discountType,
      };
    }

    /* ---------------- FINAL TOTAL ---------------- */
    const totalAmount = Math.round(Math.max(cartTotal - discount + deliveryFee, 0) * 100) / 100;
    return { items: orderItems, cartTotal, discount, deliveryFee, totalAmount, appliedCoupon };
}

export async function quoteOrder(req, res) {
  try {
    res.json(await calculateOrder(req.body));
  } catch (error) {
    res.status(error.status || 500).json({ message: error.status ? error.message : "Unable to check your order" });
  }
}

async function saveCardOrder(userId, payload, addressFields) {
  const { paymentIntentId } = payload;
  if (typeof paymentIntentId !== "string" || !/^pi_[a-zA-Z0-9]+$/.test(paymentIntentId)) {
    throw foodError("Card authorization required", 400);
  }
  const identity = { user: userId, paymentIntentId };
  let order = await Order.findOne(identity);
  if (order?.paymentStatus === "Paid") return order;
  const stripe = stripeClient();
  if (!stripe) throw foodError("Card payments are not configured", 503);
  const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
  if (intent.metadata.customer !== String(userId) || intent.currency !== "pkr" ||
      !["requires_capture", "succeeded"].includes(intent.status)) {
    throw foodError("Card authorization is no longer valid", 409);
  }
  if (!order) {
    const quote = await calculateOrder(payload);
    if (intent.metadata.quote !== quoteSignature(quote) || intent.amount !== Math.round(quote.totalAmount * 100)) {
      throw foodError("Your order has changed. Review your cart before trying again.", 409);
    }
    try {
      order = await Order.findOneAndUpdate(identity, {
        $setOnInsert: { ...quote, ...addressFields, user: userId, paymentMethod: "card", paymentStatus: "Pending" },
      }, { upsert: true, new: true, runValidators: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
      order = await Order.findOne(identity);
      if (!order) throw error;
    }
  }
  if (intent.status === "requires_capture") {
    const capture = await stripe.paymentIntents.capture(paymentIntentId, {}, { idempotencyKey: `order-${paymentIntentId}` });
    if (capture.status !== "succeeded") throw foodError("Card payment is still processing. Try submitting again.", 503);
  }
  await Order.updateOne({ ...identity, paymentStatus: "Pending" }, { $set: { paymentStatus: "Paid", paidAt: new Date() } });
  return Order.findOne(identity);
}

export const placeOrder = async (req, res) => {
  try {
    const { deliveryAddress, paymentMethod = "card", deliveryPreferences = {} } = req.body;
    if (!["card", "cod"].includes(paymentMethod)) {
      return res.status(400).json({ message: "Invalid payment method" });
    }
    if (!deliveryAddress || !["fullName", "mobileNumber", "roomNumber", "street", "city", "state", "pincode"].every(key => deliveryAddress[key])) {
      return res.status(400).json({ message: "All delivery address fields are required" });
    }
    const userId = req.user.id;
    const addressFields = { deliveryAddress, deliveryPreferences };
    const order = paymentMethod === "card" ? await saveCardOrder(userId, req.body, addressFields) : await Order.create({
      user: userId, ...await calculateOrder(req.body), ...addressFields,
      paymentMethod: "cod", paymentStatus: "Pending", orderStatus: "Confirmed",
    });

    /* ---------------- SAVE ORDER TO USER ---------------- */
    await User.findByIdAndUpdate(userId, {
      $addToSet: { orders: order._id },
      $unset: { appliedCoupon: "" }, // clear applied coupon
    });

    res.status(201).json({
      success: true,
      message: "Order placed successfully",
      order,
    });

  } catch (error) {
    console.error("Order Error:", error.message);
    res.status(error.status || 500).json({ message: error.status ? error.message : "Server error" });
  }
};


//  Get orders for a user using query param
export const getUserOrders = async (req, res) => {
  try {
    const userId = req.user.id;
    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    const orders = await Order.find({ user: userId, ...placedOrders })
      .populate({
        path: "items.foodId",
        select: "name price image",
      })
      .sort({ createdAt: -1 }); // Optional: latest orders first

    res.status(200).json({ orders });
  } catch (error) {
    console.error("Get Orders Error:", error.message);
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

//  Get single order by ID for live tracking
export const getOrderById = async (req, res) => {
  try {
    const { orderId } = req.params;
    const order = await Order.findById(orderId).populate({
      path: "items.foodId",
      select: "name price image category",
    });

    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    // Verify ownership or admin
    if (order.user.toString() !== req.user.id && !req.user.isSuperAdmin) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    res.status(200).json({ success: true, order });
  } catch (error) {
    console.error("Get Order By ID Error:", error.message);
    res.status(500).json({ success: false, message: "Server error", error: error.message });
  }
};
