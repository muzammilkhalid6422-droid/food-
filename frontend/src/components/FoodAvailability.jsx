import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function FoodAvailability({ item, onSave }) {
  const [stockDraft, setStockDraft] = useState(null);
  const stock = stockDraft ?? String(item.stock ?? 10);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function save(changes) {
    setBusy(true);
    setMessage("");
    try {
      await onSave(item._id, changes);
      if (changes.stock !== undefined) setStockDraft(null);
      setMessage("Saved");
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1 text-xs">
      <form className="flex flex-wrap items-center gap-1.5" onSubmit={event => { event.preventDefault(); save({ stock: Number(stock) }); }}>
        <input aria-label={`Stock for ${item.name}`} type="number" min="0" step="1" required value={stock}
          onChange={event => { setStockDraft(event.target.value); setMessage(""); }}
          className="w-16 rounded-lg border border-neutral-300 bg-transparent px-2 py-1.5 dark:border-neutral-700" />
        <button type="submit" disabled={busy || Number(stock) === (item.stock ?? 10)}
          className="rounded-lg bg-orange-600 px-2 py-1.5 font-semibold text-white disabled:opacity-50">Save stock</button>
        <button type="button" disabled={busy} onClick={() => save({ isHidden: !item.isHidden })}
          aria-label={`${item.isHidden ? "Show" : "Hide"} ${item.name} on the menu`}
          className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 px-2 py-1.5 font-semibold hover:bg-orange-500/10 disabled:opacity-50 dark:border-neutral-700">
          {item.isHidden ? <Eye size={14} /> : <EyeOff size={14} />}
          {item.isHidden ? "Show dish" : "Hide dish"}
        </button>
      </form>
      <p className={item.isHidden ? "font-semibold text-amber-700 dark:text-amber-400" : "text-neutral-500 dark:text-neutral-400"}>
        {item.isHidden ? "Hidden from menu" : "Visible on menu"}
        {message && <span role="status" className="ml-2">{message}</span>}
      </p>
    </div>
  );
}
