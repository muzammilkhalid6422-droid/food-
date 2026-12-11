import mongoose from "mongoose";
import FoodItem from "../models/FoodItem.js";
import Order from "../models/Order.js";
import User from "../models/User.js";
import { sellerFilter } from "./restaurantController.js";
import { visibleFood } from "../utils/foodSelection.js";
import { storeStatus } from "../utils/storeHours.js";

const ALLOWED_ROUTES = new Map([
  ["/orders", "My Orders"],
  ["/track-order", "Track Order"],
  ["/cart", "Open Cart"],
  ["/checkout", "Checkout"],
  ["/menu", "Browse Menu"],
  ["/restaurants", "Browse Restaurants"],
  ["/messages", "Messages"],
  ["/assistant", "Food Assistant"],
  ["/wishlist", "Wishlist"],
  ["/profile", "Profile"],
]);

const TOPIC_MATCHERS = [
  { intent: "tracking", pattern: /\b(?:track(?:ing)?|(?:order|delivery) status|where(?:'s| is) my (?:food|order)|order.*(?:kab|kahan|kidhar|poh[au]nch|nahi a[ay]+a|late)|delivery.*(?:kab|kahan|kidhar|late))\b/i },
  { intent: "payments", pattern: /\b(?:pay(?:s|ing|ment|ments)?|charges?|deduct(?:ed)?|refunds?|stripe|cash|cod|card|proof|receipt|otp|bank transfer|paise|paisay|raqam)\b/i },
  { intent: "seller", pattern: /\b(?:messages?|contact|cancel(?:lation)?|wrong order|missing items?|arrived without|seller se|restaurant se|rabta)\b/i },
  { intent: "checkout", pattern: /\b(?:check\s*out|(?:place|submit|confirm) (?:an |my |the )?order|order.*(?:kaise|kes[ae]y?|kese|karna|karun|karein|krna)|(?:kaise|kes[ae]y?|kese).*order)\b/i },
  { intent: "menu", pattern: /\b(?:menu|restaurants?|dishes|food recommendations?|budget|khana)\b/i },
];

export function normalizeHelpDeskMessages(body) {
  if (Array.isArray(body?.messages)) {
    const { messages } = body;
    if (
      !messages.length ||
      messages.length > 12 ||
      messages.some(
        (m) =>
          !m ||
          !["user", "assistant"].includes(m.role) ||
          typeof m.content !== "string" ||
          !m.content.trim() ||
          m.content.length > (m.role === "assistant" ? 8000 : 1000)
      ) ||
      messages.at(-1).role !== "user"
    ) {
      return null;
    }
    return messages.map(({ role, content }) => ({ role, content: content.trim() }));
  }

  const question = body?.question;
  if (typeof question !== "string" || question.length > 1000 || !question.trim()) {
    return null;
  }
  return [{ role: "user", content: question.trim() }];
}

function fallbackIntent(question) {
  return TOPIC_MATCHERS.find(({ pattern }) => pattern.test(question))?.intent || "other";
}

async function loadSmartBiteContext(userId) {
  if (mongoose.connection?.readyState !== 1) return "";

  const sections = [];

  try {
    if (userId) {
      const orders = await Order.find({ user: userId })
        .sort({ createdAt: -1 })
        .limit(3)
        .select("orderStatus paymentStatus paymentMethod totalAmount items.name items.quantity createdAt")
        .lean();

      if (orders.length) {
        const orderLines = orders.map((order) => {
          const ref = String(order._id).slice(-6).toUpperCase();
          const items = (order.items || [])
            .slice(0, 4)
            .map((item) => `${item.name} x${item.quantity}`)
            .join(", ");
          return `- #${ref}: status=${order.orderStatus}, payment=${order.paymentMethod}/${order.paymentStatus}, total=PKR ${order.totalAmount}, items=[${items}]`;
        });
        sections.push("Signed-in user's recent orders:\n" + orderLines.join("\n"));
      } else {
        sections.push("Signed-in user's recent orders: None yet.");
      }
    }

    const sellers = (await User.find(sellerFilter).select("name status ordersPaused storeHours").lean())
      .filter((seller) => storeStatus(seller).acceptingOrders);

    if (sellers.length) {
      const sellerNames = new Map(sellers.map((s) => [String(s._id), s.name]));
      const dishes = await FoodItem.find({
        ...visibleFood,
        seller: { $in: sellers.map((s) => s._id) },
        stock: { $gt: 0 },
      })
        .select("name category price seller variants.price")
        .limit(25)
        .lean();

      sections.push(`Open restaurants: ${sellers.map((s) => s.name).join(", ")}`);
      if (dishes.length) {
        const menuLines = dishes.map((dish) => {
          const price = dish.variants?.length
            ? Math.min(...dish.variants.map((v) => v.price))
            : dish.price;
          return `${dish.name} (${dish.category}, PKR ${price}, ${sellerNames.get(String(dish.seller))})`;
        });
        sections.push("Sample in-stock menu items:\n- " + menuLines.join("\n- "));
      }
    }
  } catch {
    // Grounded context is optional; continue answering even if a lookup fails.
  }

  return sections.join("\n\n");
}

function buildSystemPrompt(liveContext) {
  const routesList = [...ALLOWED_ROUTES.entries()]
    .map(([route, label]) => `${route} (${label})`)
    .join(", ");

  return [
    "You are Smart Bite AI Help Desk, a helpful, intelligent conversational AI agent.",
    "Answer EVERY user question properly, accurately, and thoroughly — whether it is about Smart Bite food ordering or any general topic (food, recipes, nutrition, tech, daily questions, etc.), just like a capable AI assistant.",
    "Match the user's language naturally (English, Roman Urdu, or Urdu).",
    "Smart Bite platform details:",
    "- Customers browse dishes at /menu or restaurants at /restaurants, add items to /cart, and place orders at /checkout.",
    "- Payment methods: Cash on Delivery (COD) and Stripe card payment when enabled.",
    "- Order tracking and status history are on /orders and /track-order.",
    "- Customers can message restaurants directly on /messages or from a restaurant's page for missing items, order changes, or delays.",
    "- Personalized meal/budget search is also available on /assistant.",
    `Allowed navigation routes: ${routesList}.`,
    "Formatting & safety rules:",
    "- Never invent fake order statuses, prices, or policies; only state order/menu facts present in the live context below.",
    "- Write clean, concise plain text (avoid heavy markdown headings or tables).",
    "- Keep passwords, OTPs, and card numbers out of responses.",
    'Return valid JSON: {"reply":"your full helpful answer","route":"/orders" or null,"routeLabel":"My Orders" or null}. Only include a route from the allowed list when opening that page directly helps the user.',
    liveContext ? `\nLive Smart Bite context:\n${liveContext}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function parseHelpDeskReply(rawContent) {
  if (typeof rawContent !== "string" || !rawContent.trim()) return null;
  const cleaned = rawContent.trim().replace(/^```(?:json)?\s*|\s*```$/gi, "");

  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed.reply === "string" && parsed.reply.trim()) {
      const route = typeof parsed.route === "string" ? parsed.route.trim() : "";
      const defaultLabel = ALLOWED_ROUTES.get(route);
      const customLabel =
        typeof parsed.routeLabel === "string" && parsed.routeLabel.trim()
          ? parsed.routeLabel.trim().slice(0, 40)
          : "";
      const link = defaultLabel ? [route, customLabel || defaultLabel] : null;
      return { reply: parsed.reply.trim(), link };
    }
  } catch {
    // If the model returned plain text instead of JSON, deliver the answer directly.
  }

  return { reply: cleaned, link: null };
}

async function postJson(url, headers, body) {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const errText = typeof response.text === "function" ? await response.text().catch(() => "") : "";
      console.error(`Help Desk AI HTTP ${response.status}:`, errText.slice(0, 300));
      return null;
    }
    return await response.json();
  } catch (error) {
    console.error("Help Desk AI request failed:", error?.message || error);
    return null;
  }
}

async function callGemini(apiKey, systemPrompt, messages) {
  const baseUrl = (
    process.env.GEMINI_BASE_URL?.trim() || "https://generativelanguage.googleapis.com/v1beta"
  ).replace(/\/+$/, "");
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

  const data = await postJson(
    `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
    { "x-goog-api-key": apiKey },
    {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: messages.map(({ role, content }) => ({
        role: role === "assistant" ? "model" : "user",
        parts: [{ text: content }],
      })),
      generationConfig: { temperature: 0.4, maxOutputTokens: 700 },
    }
  );

  const text = data?.candidates?.[0]?.content?.parts
    ?.filter((part) => !part?.thought)
    .map((part) => part?.text || "")
    .join("");
  return parseHelpDeskReply(text);
}

async function callGrok(apiKey, systemPrompt, messages) {
  const baseUrl = (
    process.env.GROK_BASE_URL?.trim() ||
    process.env.XAI_BASE_URL?.trim() ||
    "https://api.x.ai/v1"
  ).replace(/\/+$/, "");
  const model = process.env.GROK_MODEL?.trim() || process.env.XAI_MODEL?.trim() || "grok-3-mini";

  const data = await postJson(
    `${baseUrl}/chat/completions`,
    { Authorization: `Bearer ${apiKey}` },
    {
      model,
      messages: [{ role: "system", content: systemPrompt }, ...messages],
      temperature: 0.4,
      max_tokens: 700,
    }
  );

  return parseHelpDeskReply(data?.choices?.[0]?.message?.content);
}

function resolveHelpDeskProvider() {
  const explicit = process.env.HELP_DESK_PROVIDER?.trim().toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim() || "";
  const grokKey = process.env.GROK_API_KEY?.trim() || process.env.XAI_API_KEY?.trim() || "";

  if (explicit === "gemini") return { provider: "gemini", apiKey: geminiKey };
  if (explicit === "grok") return { provider: "grok", apiKey: grokKey };
  if (geminiKey) return { provider: "gemini", apiKey: geminiKey };
  if (grokKey) return { provider: "grok", apiKey: grokKey };
  return { provider: "gemini", apiKey: "" };
}

export async function askHelpDesk(req, res) {
  const messages = normalizeHelpDeskMessages(req.body);
  if (!messages) {
    return res.status(400).json({ message: "Send a question of up to 1000 characters." });
  }

  const latestQuestion = messages.at(-1).content;
  const { provider, apiKey } = resolveHelpDeskProvider();
  if (!apiKey) {
    return res.json({
      reply: null,
      link: null,
      intent: fallbackIntent(latestQuestion),
      source: "fallback",
      configured: false,
      provider,
    });
  }

  const liveContext = await loadSmartBiteContext(req.user?._id);
  const systemPrompt = buildSystemPrompt(liveContext);
  const result = provider === "grok"
    ? await callGrok(apiKey, systemPrompt, messages)
    : await callGemini(apiKey, systemPrompt, messages);

  if (result) {
    return res.json({
      reply: result.reply,
      link: result.link,
      source: provider,
      configured: true,
    });
  }

  return res.json({
    reply: null,
    link: null,
    intent: fallbackIntent(latestQuestion),
    source: "fallback",
    configured: true,
    provider,
  });
}

export const classifyHelpDeskQuestion = askHelpDesk;
