import mongoose from "mongoose";

const cartItemSchema = new mongoose.Schema(
  {
    foodId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FoodItem",
      required: true,
    },
    quantity: {
      type: Number,
      default: 1,
    },
    variantId: mongoose.Schema.Types.ObjectId,
    addOnIds: { type: [mongoose.Schema.Types.ObjectId], default: undefined },
  },
  { _id: false }
);

export default cartItemSchema;
