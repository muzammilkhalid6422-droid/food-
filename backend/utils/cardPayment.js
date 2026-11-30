import { createHash } from "node:crypto";
import Stripe from "stripe";

export function stripeClient() {
  return process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;
}

export function quoteSignature(quote) {
  const items = quote.items.map(item => [String(item.foodId), String(item.seller), item.quantity, item.price, item.options]);
  return createHash("sha256").update(JSON.stringify([quote.totalAmount, quote.appliedCoupon?.code, items])).digest("hex");
}
