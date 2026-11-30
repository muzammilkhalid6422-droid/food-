import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Navigate, Outlet } from "react-router-dom";
import { Bell, LayoutDashboard, LogOut, Package, ShoppingBag, MessageCircle, Settings } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../utils/axiosInstance";

const links = [
  { to: "/seller", label: "Store overview", icon: LayoutDashboard, end: true },
  { to: "/seller/menu", label: "My menu & stock", icon: Package },
  { to: "/seller/orders", label: "Incoming orders", icon: ShoppingBag },
  { to: "/seller/messages", label: "Customer messages", icon: MessageCircle },
  { to: "/seller/settings", label: "Restaurant settings", icon: Settings },
];

export default function SellerLayout() {
  const { user, loading, logout } = useAuth();
  const sellerId = user?.isAdmin && !user.isSuperAdmin ? user._id : null;
  const [alerts, setAlerts] = useState({ count: 0, latest: null });
  const [marking, setMarking] = useState(false);
  const [alertError, setAlertError] = useState("");
  const readThrough = useRef(null);

  useEffect(() => {
    setAlerts({ count: 0, latest: null });
    readThrough.current = null;
    if (!sellerId) return;
    const controller = new AbortController();
    let fetching = false;
    async function checkOrders() {
      if (fetching) return;
      fetching = true;
      try {
        const { data } = await api.get("/admin/seller-order-alerts", { signal: controller.signal });
        if (controller.signal.aborted || (data.latest && readThrough.current && data.latest <= readThrough.current)) return;
        setAlerts(data);
      } catch {
        // A temporary polling error can recover on the next check.
      } finally {
        fetching = false;
      }
    }
    checkOrders();
    const timer = setInterval(checkOrders, 15000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [sellerId]);

  async function markRead() {
    const latest = alerts.latest;
    setMarking(true);
    setAlertError("");
    try {
      await api.patch("/admin/seller-order-alerts", { latest });
      readThrough.current = latest;
      setAlerts(current => current.latest > latest ? current : { count: 0, latest: null });
    } catch (error) {
      setAlertError(error.response?.data?.message || "Unable to mark orders as read.");
    } finally {
      setMarking(false);
    }
  }
  if (loading) return <p role="status" className="min-h-screen bg-slate-50 p-10 text-center text-slate-600">Loading your store...</p>;
  if (!user) return <Navigate to="/seller/login" replace />;
  if (user.isSuperAdmin) return <Navigate to="/admin" replace />;
  if (!user.isAdmin) return <Navigate to="/" replace />;

  return <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 lg:flex">
    <aside className="border-b border-slate-800 bg-slate-900 p-5 text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-b-0 lg:p-6">
      <div className="flex items-center gap-3"><img src="/smart-bite-logo.svg" alt="Smart Bite logo" className="h-11 w-11 shrink-0" /><div><p className="text-lg font-bold">Smart Bite Seller</p><p className="text-xs text-slate-400">Your store workspace</p></div></div>
      <div className="my-6 rounded-xl border border-slate-700 bg-slate-800/70 p-4"><p className="text-xs uppercase tracking-wider text-orange-300">My store</p><p className="mt-1 break-words font-semibold">{user.name}</p><p className="mt-1 break-all text-xs text-slate-400">{user.email}</p></div>
      <nav aria-label="Seller navigation" className="flex flex-wrap gap-2 lg:flex-col">{links.map(link => <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${isActive ? "bg-orange-500 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white"}`}><link.icon size={18} />{link.label}</NavLink>)}</nav>
      <div className="mt-6 lg:mt-auto"><p className="mb-4 hidden text-xs leading-relaxed text-slate-400 lg:block">Your menu, stock and customer orders in one place.</p><button onClick={() => logout({ redirectTo: "/seller/login" })} className="flex items-center gap-3 rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800 hover:text-white"><LogOut size={17} />Sign out</button></div>
    </aside>
    <div className="min-w-0 flex-1">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900 sm:px-8">
        <div><p className="text-xs font-semibold uppercase tracking-widest text-orange-600">Seller portal</p><p className="mt-1 font-semibold">{user.name}'s store</p></div>
        <Link to="/seller/orders" className="flex items-center gap-2 rounded-full border border-orange-200 px-3 py-2 text-sm font-semibold text-orange-700 dark:border-orange-900 dark:text-orange-300">
          <Bell size={17} aria-hidden="true" /><span aria-live="polite">{alerts.count ? `${alerts.count} new ${alerts.count === 1 ? "order" : "orders"}` : "Order alerts"}</span>
        </Link>
      </header>
      <main id="seller-content" className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
        {alerts.count > 0 && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900 dark:border-orange-900 dark:bg-orange-950 dark:text-orange-100">
          <Link to="/seller/orders" className="font-semibold underline">View incoming orders</Link>
          <button type="button" disabled={marking} onClick={markRead} className="rounded-lg border border-orange-400 px-3 py-1.5 font-medium disabled:opacity-50">Mark as read</button>
        </div>}
        {alertError && <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">{alertError}</p>}
        <Outlet />
      </main>
    </div>
  </div>;
}
