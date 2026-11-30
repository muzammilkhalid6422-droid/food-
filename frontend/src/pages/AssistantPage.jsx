import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Send, Sparkles } from "lucide-react";
import axios from "../utils/axiosInstance";

const suggestions = [
  "PKR 1000 mein kya kha sakta hoon?",
  "Help me choose a pizza",
  "Which restaurants have biryani?",
];

function DishMatches({ dishes }) {
  return (
    <ul className="mt-3 space-y-2">
      {dishes.map(dish => (
        <li key={dish.id} className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-700">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <Link to={`/food/${dish.id}`} className="font-semibold text-orange-700 underline dark:text-orange-400">
              {dish.name}
            </Link>
            <span className="font-semibold">PKR {dish.price.toLocaleString("en-PK")}</span>
          </div>
          <Link to={`/restaurants/${dish.sellerId}`} className="text-sm text-neutral-600 underline dark:text-neutral-300">
            {dish.restaurant}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function AssistantPage() {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const conversation = useRef(null);

  useEffect(() => {
    const log = conversation.current;
    log.scrollTop = log.scrollHeight;
  }, [messages, busy]);

  async function ask(question) {
    const content = question.trim();
    if (!content || busy) return;

    const next = [...messages, { role: "user", content }];
    setMessages(next);
    setText("");
    setBusy(true);
    setError("");

    try {
      const history = next.slice(-11).map(({ role, content, dishes }) => {
        if (!dishes?.length) return { role, content };
        const options = dishes.map(dish => `${dish.name} (PKR ${dish.price}, ${dish.restaurant})`);
        return { role, content: [content, ...options].join("\n").slice(0, 8000) };
      });
      const { data } = await axios.post("/assistant", { messages: history }, { timeout: 40000 });
      setMessages([...next, { role: "assistant", content: data.reply, source: data.source, dishes: data.dishes }]);
    } catch (requestError) {
      setMessages(messages);
      setText(content);
      setError(requestError.response?.data?.message || "Could not reach the assistant. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl py-10">
      <div className="mb-6 flex items-center gap-3">
        <span className="rounded-2xl bg-orange-100 p-3 text-orange-600 dark:bg-orange-950"><Sparkles size={28} /></span>
        <div>
          <h1 className="text-3xl font-bold">Your food assistant</h1>
          <p className="mt-1 text-sm text-neutral-500">Find available meals and compare menu prices.</p>
        </div>
      </div>
      <div className="rounded-3xl border border-neutral-200 bg-white p-4 dark:border-neutral-700 dark:bg-neutral-900 sm:p-6">
        {!messages.length && (
          <div className="py-8">
            <h2 className="text-xl font-bold">What are you craving?</h2>
            <p className="mt-2 text-neutral-500">Tell me your budget or favourite cuisine. Roman Urdu mein bhi pooch sakte hain.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {suggestions.map(suggestion => (
                <button key={suggestion} type="button" disabled={busy} onClick={() => ask(suggestion)} className="rounded-full border px-4 py-2 text-sm hover:border-orange-500">
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}
        <div ref={conversation} role="log" aria-live="polite" aria-label="Food assistant conversation" className="max-h-[500px] space-y-4 overflow-y-auto">
          {messages.map((message, index) => (
            <div key={index} className={`rounded-2xl p-4 ${message.role === "user" ? "ml-8 bg-orange-600 text-white" : "mr-8 bg-neutral-100 dark:bg-neutral-800"}`}>
              <p className="mb-1 text-xs font-bold opacity-70">
                {message.role === "user" ? "You" : message.source === "menu" ? "Menu search" : "Smart Bite AI"}
              </p>
              <p className="whitespace-pre-wrap break-words">{message.content}</p>
              {message.dishes?.length > 0 && <DishMatches dishes={message.dishes} />}
            </div>
          ))}
          {busy && <p role="status" className="p-4 text-orange-600">Checking the menu…</p>}
        </div>
        {error && <p role="alert" className="my-4 text-sm text-red-500">{error}</p>}
        <form onSubmit={event => { event.preventDefault(); ask(text); }} className="mt-6 flex gap-2">
          <input aria-label="Ask the food assistant" value={text} maxLength={2000} readOnly={busy} onChange={event => setText(event.target.value)} placeholder="Ask about food, restaurants or your budget…" className="min-w-0 flex-1 rounded-xl border bg-transparent px-4 py-3 dark:border-neutral-700" />
          <button aria-label="Send question" disabled={busy || !text.trim()} className="rounded-xl bg-orange-600 px-4 text-white disabled:opacity-50"><Send size={20} /></button>
        </form>
        <p className="mt-3 text-xs text-neutral-500">
          Confirm ingredients and allergies with the seller. <Link to="/restaurants" className="text-orange-600 underline">Browse restaurants</Link>
        </p>
      </div>
    </section>
  );
}
