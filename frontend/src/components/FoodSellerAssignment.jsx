import { useState } from "react";
import api from "../utils/axiosInstance";

export default function FoodSellerAssignment({ food, users, onAssigned }) {
  const [sellerId, setSellerId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const owner = users.find(user => user._id === food.seller);
  if (food.seller) return <p className="mt-2 text-xs text-gray-500">Seller: {owner?.name || "Former admin"}</p>;

  async function assign() {
    setBusy(true);
    setError("");
    try {
      await api.patch(`/admin/products/${food._id}/seller`, { sellerId });
      await onAssigned();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to assign seller");
    } finally { setBusy(false); }
  }

  return <div className="mt-3 space-y-2">
    <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">Seller missing: assign the admin who added this food to route its orders.</p>
    <select aria-label={`Seller for ${food.name}`} className="max-w-full rounded-lg border bg-white p-2 text-xs dark:bg-gray-800" value={sellerId} disabled={busy} onChange={event => setSellerId(event.target.value)}>
      <option value="">Choose food owner</option>
      {users.filter(user => (user.isAdmin || user.isSuperAdmin) && user.status !== "Blocked").map(user => <option key={user._id} value={user._id}>{user.name} ({user.email})</option>)}
    </select>
    <button className="block rounded-lg bg-orange-600 px-3 py-2 text-xs text-white disabled:opacity-50" disabled={!sellerId || busy} onClick={assign}>{busy ? "Assigning..." : "Assign seller"}</button>
    {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
  </div>;
}
