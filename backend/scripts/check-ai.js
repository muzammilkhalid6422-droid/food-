import dotenv from "dotenv";
import mongoose from "mongoose";
import { fileURLToPath } from "node:url";
import { askAssistant } from "../controllers/assistantController.js";

dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });

// Read the real menu and exercise the same handler used by /api/assistant.
// No user records, orders, or indexes are created by this check.
try {
  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false,
  });
  console.log(`Checking AI provider: ${process.env.AI_PROVIDER || "openai"}`);
  const started = Date.now();
  const response = {
    code: 200,
    status(code) { this.code = code; return this; },
    json(data) {
      console.log(`Status: ${this.code}; elapsed: ${((Date.now() - started) / 1000).toFixed(1)}s`);
      console.log(data.reply || data.message);
      if (data.source) console.log(`Answer source: ${data.source}`);
      for (const dish of data.dishes || []) {
        console.log(`${dish.name} - PKR ${dish.price} - /food/${dish.id} - /restaurants/${dish.sellerId}`);
      }
      if (this.code !== 200 || !data.reply) process.exitCode = 1;
      return this;
    },
  };
  await askAssistant({ body: { messages: [{ role: "user", content: "PKR 1000 mein menu se koi ek meal suggest karo aur uska link do. Short jawab do." }] } }, response);
} catch (error) {
  console.error(`AI check failed (${error.name}). Check database and local AI service availability.`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
