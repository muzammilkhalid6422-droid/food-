const topics = {
  tracking: "Checking where an existing order is or when it will arrive",
  checkout: "Placing a new food order, using the cart, or choosing a delivery address during checkout",
  payments: "Payment options, payment problems, payment proof, or refunds",
  seller: "Contacting a restaurant, reporting a wrong or missing item, or requesting an order change or cancellation",
  menu: "Browsing restaurants or looking for meal recommendations",
  other: "Anything unrelated or too unclear to classify",
};

const instructions = [
  "Classify the Smart Bite customer question in English or Roman Urdu.",
  "Return a JSON object with a single intent field. Choose exactly one of these values.",
  ...Object.entries(topics).map(([intent, description]) => `${intent}: ${description}`),
  "If the meal has already arrived and something is wrong with it, choose seller. Choose tracking only for delivery progress.",
  "Examples: 'Abhi tak nahi aaya' means tracking. 'The fries weren't in the bag' means seller. 'Mujhse do dafa paise kat gaye' means payments.",
].join("\n");

export async function classifyHelpDeskQuestion(req, res) {
  const question = req.body?.question;
  if (typeof question !== "string" || question.length > 500 || !question.trim()) {
    return res.status(400).json({ message: "Send a question of up to 500 characters." });
  }

  const baseUrl = (process.env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434").replace(/\/+$/, "");
  let intent = "other";

  try {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify({
        model: process.env.OLLAMA_MODEL?.trim() || "qwen3:1.7b",
        messages: [
          { role: "system", content: instructions },
          { role: "user", content: question.trim() },
        ],
        stream: false,
        think: false,
        format: "json",
        options: { num_ctx: 2048, num_predict: 40, temperature: 0 },
      }),
    });

    if (response.ok) {
      const data = await response.json();
      const match = JSON.parse(data.message.content)?.intent;
      if (typeof match === "string" && Object.hasOwn(topics, match)) intent = match;
    }
  } catch {
    // The widget still offers its built-in support topics when Ollama is unavailable.
  }

  return res.json({ intent });
}
