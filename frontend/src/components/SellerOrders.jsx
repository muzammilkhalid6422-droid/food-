import { useEffect, useRef, useState } from "react";
import api from "../utils/axiosInstance";

const statuses = ["Confirmed", "Preparing", "Out for Delivery", "Delivered"];
const money = value => `PKR ${Number(value || 0).toLocaleString("en-PK")}`;
const button = "rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";

export default function SellerOrders() {
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState("");
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);
  const revision = useRef(0);

  useEffect(() => {
    let active = true;
    let fetching = false;
    async function load() {
      if (fetching) return;
      fetching = true;
      const version = revision.current;
      try {
        const { data } = await api.get("/admin/seller-orders");
        if (active && version === revision.current) {
          setOrders(data.orders || []);
          setUpdatedAt(new Date());
          setError("");
        }
      } catch (err) {
        if (active) setError(err.response?.data?.message || "Unable to load orders. Please retry.");
      } finally {
        fetching = false;
        if (active) setLoading(false);
      }
    }
    load();
    const timer = setInterval(load, 15000);
    return () => { active = false; clearInterval(timer); };
  }, [refresh]);

  async function updateStatus(order, orderStatus) {
    setBusy(order._id);
    setError("");
    revision.current += 1;
    try {
      const { data } = await api.patch(`/admin/seller-orders/${order._id}`, { orderStatus });
      setOrders(current => current.map(record => record._id === order._id ? data.order : record));
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update order. Refresh and retry.");
    } finally {
      revision.current += 1;
      setBusy("");
    }
  }

  const visible = orders.filter(order => (filter === "All" || order.orderStatus === filter)
    && [order._id, order.deliveryAddress?.fullName, ...order.items.map(item => item.name)].join(" ").toLowerCase().includes(query.toLowerCase()));
  const activeCount = orders.filter(order => !["Delivered", "Cancelled"].includes(order.orderStatus)).length;

  return <section className="mt-6 space-y-5 rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 dark:border-gray-700 dark:bg-gray-900" aria-label="Your food orders">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h2 className="text-2xl font-bold">My food orders</h2><p className="mt-1 text-sm text-gray-500">{activeCount} active / {orders.length} total. Updates every 15 seconds.</p>
        {updatedAt && <p className="mt-1 text-xs text-gray-500">Last synced: {updatedAt.toLocaleTimeString()}</p>}</div>
      <button className={button} disabled={loading || !!busy} onClick={() => { setLoading(true); setRefresh(n => n + 1); }}>Refresh orders</button>
    </div>
    <p className="text-sm text-gray-500">Manage your kitchen's items below. Shared orders reach Delivered after every seller completes their items.</p>
    <div className="flex flex-wrap gap-3">
      <input aria-label="Search your orders" placeholder="Search order, customer or dish" className="min-w-0 flex-1 rounded-lg border bg-transparent px-3 py-2" value={query} onChange={event => setQuery(event.target.value)} />
      <select aria-label="Filter order status" className="rounded-lg border bg-white px-3 py-2 dark:bg-gray-800" value={filter} onChange={event => setFilter(event.target.value)}>{["All", ...statuses, "Cancelled"].map(status => <option key={status}>{status}</option>)}</select>
    </div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
    {loading && <p role="status">Loading orders...</p>}
    {!loading && !error && !visible.length && <p className="py-8 text-center text-gray-500">{orders.length ? "No orders match your filters." : "No orders for your food yet."}</p>}
    <div className="space-y-4">{visible.map(order => <article key={order._id} className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
      <div className="flex flex-wrap justify-between gap-3">
        <div><h3 className="font-bold">Order #{order._id.slice(-8).toUpperCase()}</h3><p className="mt-1 text-xs text-gray-500">{new Date(order.createdAt).toLocaleString()}</p></div>
        <span className="self-start rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-800 dark:bg-orange-950 dark:text-orange-200">{order.orderStatus}</span>
      </div>
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <div className="space-y-2">{order.items.map(item => <div key={item._id}>
          <p>{item.name} x {item.quantity} <span className="float-right font-medium">{money(item.price * item.quantity)}</span></p>
          {item.options?.length > 0 && <p className="text-sm text-gray-500 dark:text-neutral-400">{item.options.join(" · ")}</p>}
        </div>)}
          <p className="border-t pt-2 font-semibold">Your items subtotal: {money(order.itemsSubtotal)}</p><p className="text-xs text-gray-500">Before shared order discounts and delivery fee.</p>
          <p className="text-sm">{order.paymentMethod === "cod" ? "Cash on Delivery" : "Card"} / Order payment: {order.paymentStatus}</p>
        </div>
        <div className="text-sm"><p className="font-semibold">{order.deliveryAddress?.fullName}</p><p>{order.deliveryAddress?.mobileNumber}</p>
          <p className="mt-1 text-gray-500">{[order.deliveryAddress?.roomNumber, order.deliveryAddress?.street, order.deliveryAddress?.city, order.deliveryAddress?.state, order.deliveryAddress?.pincode].filter(Boolean).join(", ")}</p>
          <p className="mt-2 font-medium">{[order.deliveryPreferences?.leaveAtDoor && "Leave at door", order.deliveryPreferences?.noDoorbell && "Do not ring bell", order.deliveryPreferences?.noCutlery && "No plastic cutlery"].filter(Boolean).join(" / ")}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3 dark:border-gray-700">
        <p className="text-xs text-gray-500">Overall customer order: {order.overallOrderStatus}</p>
        <label className="flex items-center gap-2 text-sm font-medium">Your fulfillment
          <select aria-label={`Your fulfillment for order ${order._id}`} className="rounded-lg border bg-white p-2 dark:bg-gray-800" disabled={!!busy || ["Delivered", "Cancelled"].includes(order.orderStatus)} value={order.orderStatus} onChange={event => updateStatus(order, event.target.value)}>
            {(order.orderStatus === "Cancelled" ? ["Cancelled"] : statuses).map((status, index) => <option key={status} disabled={index < statuses.indexOf(order.orderStatus)}>{status}</option>)}
          </select>
        </label>
      </div>
    </article>)}</div>
  </section>;
}
