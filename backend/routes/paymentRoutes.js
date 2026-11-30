import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { calculateOrder } from "../controllers/orderController.js";
import { quoteSignature, stripeClient } from "../utils/cardPayment.js";
const router = express.Router();

// Route to create a payment intent
router.post("/create-payment-intent", protect, async (req, res) => {
  const stripe = stripeClient();
  if (!stripe) {
    return res.status(503).json({ error: "Payments are not configured. Set STRIPE_SECRET_KEY to enable payments." });
  }
  try {
    const quote = await calculateOrder(req.body);
    const amount = Math.round(quote.totalAmount * 100);
    if (!amount) return res.status(400).json({ message: "Choose cash on delivery for a zero total." });
    const paymentIntent = await stripe.paymentIntents.create({
      amount,
      currency: "pkr",
      payment_method_types: ["card"],
      capture_method: "manual",
      metadata: { customer: String(req.user._id), quote: quoteSignature(quote) },
    });

    res.json({
      clientSecret: paymentIntent.client_secret,
      amount,
    });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.status ? error.message : "Unable to initialize card payment" });
  }
});

export default router;
