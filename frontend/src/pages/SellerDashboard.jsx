import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, RefreshCw, Package, ShoppingBag, AlertTriangle, Layers, Banknote, Wallet, Clock, TrendingUp, CheckCircle2, Users, BarChart3 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import api from "../utils/axiosInstance";

const money = value => `PKR ${Number(value || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
const count = value => Number(value || 0).toLocaleString("en-PK");
const panel = "rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6";
const periods = [{ value: "1", label: "Today" }, { value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }, { value: "all", label: "All time" }];
const statusColor = status => status === "Delivered" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : status === "Cancelled" ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-orange-50 text-orange-700 dark:bg-orange-950 dark:text-orange-300";

function Metric(props) {
  const { label, value, hint, icon: Icon, accent = false } = props;
  return <div className={`${panel} ${accent ? "border-orange-200 dark:border-orange-900" : ""}`}>
    <div className="flex items-center justify-between gap-3"><p className="text-sm text-slate-500 dark:text-slate-400">{label}</p><Icon size={19} className="shrink-0 text-orange-500" /></div>
    <p className="mt-3 break-words text-2xl font-bold tracking-tight sm:text-3xl">{value}</p>
    <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{hint}</p>
  </div>;
}

export function SellerDashboardView({ user, data, error = "", refreshing = false, period = "30", onRefresh, onPeriodChange }) {
  const selected = periods.find(option => option.value === period)?.label || "Last 30 days";
  const summary = data?.summary;
  const inventory = data?.inventory;
  const maxSales = Math.max(1, ...(data?.dailySales || []).map(day => day.netSales));
  const operationRows = [
    { label: "Awaiting preparation", key: "Confirmed", color: "bg-sky-500" },
    { label: "Preparing", key: "Preparing", color: "bg-orange-500" },
    { label: "Out for delivery", key: "Out for Delivery", color: "bg-indigo-500" },
    { label: "Delivered", key: "Delivered", color: "bg-emerald-500" },
    { label: "Cancelled", key: "Cancelled", color: "bg-red-400" },
  ];
  const allOrders = data ? operationRows.reduce((sum, row) => sum + data.operations[row.key], 0) : 0;

  return <div className="space-y-6">
    <section className="rounded-2xl bg-slate-900 p-6 text-white sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-5"><div><p className="text-xs font-semibold uppercase tracking-widest text-orange-300">My store dashboard</p><h1 className="mt-3 text-2xl font-bold sm:text-3xl">{user.name}'s store at a glance</h1><p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-300">Track sales, payments, orders and stock across your own kitchen.</p></div><Link to="/seller/menu" className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold hover:bg-orange-600">Manage my menu<ArrowRight size={17} /></Link></div>
      {data && <div className="mt-6 flex flex-wrap gap-x-8 gap-y-2 border-t border-white/10 pt-4 text-sm"><span>Today: <strong>{count(data.today.orders)} orders</strong></span><span>Today's net sales: <strong>{money(data.today.netSales)}</strong></span><span className="text-slate-400">Store time: Pakistan (PKT)</span></div>}
    </section>

    <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-xl font-bold">Business overview</h2><p className="mt-1 text-xs text-slate-500">{data ? `Last synced ${new Date(data.generatedAt).toLocaleTimeString("en-PK", { timeZone: data.timeZone })} PKT. Auto-refresh every 30 seconds.` : "Loading your store records..."}</p></div><div className="flex flex-wrap items-center gap-3"><select aria-label="Sales period" value={period} onChange={event => onPeriodChange(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900">{periods.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select><button onClick={onRefresh} disabled={refreshing} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium disabled:opacity-50 dark:border-slate-700"><RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />Refresh</button></div></div>
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">{error}{data && " Showing the last successful update."}<button onClick={onRefresh} className="ml-3 font-semibold underline">Retry</button></div>}
    {!data && !error && <div role="status" className={`${panel} py-12 text-center text-slate-500`}>Loading sales, orders and inventory...</div>}

    {data && <>
      <section aria-label="Sales and payment summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Net sales" value={money(summary.netSales)} hint={`${selected} / after your share of discounts`} icon={TrendingUp} accent />
        <Metric label="Paid sales" value={money(summary.paidSales)} hint="Your share of orders recorded as Paid" icon={Wallet} />
        <Metric label="Pending COD" value={money(summary.pendingCod)} hint="Your share of cash orders awaiting payment" icon={Banknote} />
        <Metric label="Average order value" value={money(summary.averageOrderValue)} hint="Net sales per non-cancelled, non-failed order" icon={BarChart3} />
      </section>
      <section aria-label="Orders in selected period" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Total orders" value={count(summary.totalOrders)} hint={`${selected} / includes cancelled orders`} icon={ShoppingBag} />
        <Metric label="Active orders" value={count(summary.activeOrders)} hint="From this period, awaiting completion" icon={Clock} />
        <Metric label="Delivered orders" value={count(summary.deliveredOrders)} hint="Your kitchen's completed orders in this period" icon={CheckCircle2} />
        <Metric label="Items sold" value={count(summary.unitsSold)} hint={`${count(summary.customers)} customers / excludes cancelled and failed payments`} icon={Users} />
      </section>
      <div className="grid gap-6 xl:grid-cols-3">
        <section className={`${panel} xl:col-span-2`} aria-label="Daily sales trend"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold">Sales trend</h2><p className="mt-1 text-xs text-slate-500">Net item sales by order date {period === "all" ? "/ latest 14 days" : `/ ${selected.toLowerCase()}`}</p></div><span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-medium text-orange-700 dark:bg-orange-950 dark:text-orange-300">PKR</span></div>
          <div className="mt-6 overflow-x-auto pb-2"><div className="flex h-56 items-end gap-2" style={{ minWidth: data.dailySales.length > 14 ? 600 : undefined }}>{data.dailySales.map(day => <div key={day.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"><div className="flex h-44 w-full items-end justify-center"><div tabIndex={0} role="img" aria-label={`${day.date}: ${money(day.netSales)}, ${day.orders} orders`} title={`${day.date}: ${money(day.netSales)} net sales / ${day.orders} orders`} className={`w-full max-w-12 rounded-t-md outline-offset-2 focus:outline-orange-500 ${day.netSales ? "bg-orange-500 hover:bg-orange-400" : "bg-slate-200 dark:bg-slate-700"}`} style={{ height: day.netSales ? `${Math.max(3, day.netSales / maxSales * 100)}%` : 3 }} /></div><span className="text-[10px] text-slate-500">{day.date.slice(5).replace("-", "/")}</span></div>)}</div></div>
          {!data.dailySales.some(day => day.netSales > 0) && <p className="mt-3 text-center text-sm text-slate-500">No sales in the displayed dates yet.</p>}
          <p className="mt-4 text-xs text-slate-500">Hover or focus a bar to read its date, sales and order count.</p>
        </section>
        <section className={panel} aria-label="Order fulfillment breakdown"><div className="flex items-center justify-between gap-2"><h2 className="text-lg font-bold">Order activity</h2><span className="text-xs text-slate-500">All time</span></div><p className="mt-3 text-3xl font-bold">{count(data.operations.activeOrders)} <span className="text-sm font-normal text-slate-500">active now</span></p><div className="mt-5 space-y-4">{operationRows.map(row => <div key={row.key}><div className="mb-1.5 flex justify-between text-sm"><span className="text-slate-500">{row.label}</span><span className="font-semibold">{count(data.operations[row.key])}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className={`h-full rounded-full ${row.color}`} style={{ width: `${allOrders ? data.operations[row.key] / allOrders * 100 : 0}%` }} /></div></div>)}</div><Link to="/seller/orders" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-orange-600">Manage orders<ArrowRight size={16} /></Link></section>
      </div>

      <section className={panel} aria-label="Sales amount breakdown"><h2 className="text-lg font-bold">Amount breakdown <span className="text-xs font-normal text-slate-500">/ {selected}</span></h2><dl className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{[["Gross item sales", money(summary.grossSales)], ["Allocated discounts", money(summary.discounts)], ["Pending card payments", money(summary.pendingCard)], ["Cancelled / failed orders", `${count(summary.cancelledOrders)} / ${count(summary.failedPaymentOrders)}`]].map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 font-semibold">{value}</dd></div>)}</dl><p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500 dark:border-slate-800">Net sales exclude delivery fees, cancelled items and failed-payment orders. Shared coupons are split proportionally between items. Paid sales follow the order's recorded payment status; these figures show sales, not profit or seller payouts.</p></section>

      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-bold">Inventory health</h2><p className="mt-1 text-xs text-slate-500">Current recorded menu and stock / independent of the sales period</p></div><Link to="/seller/menu" className="text-sm font-semibold text-orange-600">Update stock</Link></div>
      <section aria-label="Store inventory summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="My dishes" value={count(inventory.dishes)} hint={`${count(inventory.availableDishes)} available dishes / ${count(inventory.categories)} categories`} icon={Package} />
        <Metric label="Available units" value={count(inventory.availableUnits)} hint="Total units currently recorded in stock" icon={Layers} />
        <Metric label="Stock alerts" value={count(inventory.lowStock + inventory.outOfStock)} hint={`${count(inventory.lowStock)} low stock / ${count(inventory.outOfStock)} out of stock`} icon={AlertTriangle} />
        <Metric label="Stock retail value" value={money(inventory.retailValue)} hint="Current units x menu prices / before discounts" icon={Banknote} />
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className={panel} aria-label="Stock requiring attention"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">Restock attention</h2><Link to="/seller/menu" className="text-xs font-semibold text-orange-600">Manage inventory</Link></div>{!data.stockAlerts.length ? <p className="py-8 text-sm text-slate-500">{inventory.dishes ? "Your dishes have healthy stock levels." : "Add your first dish to start tracking stock."}</p> : <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">{data.stockAlerts.map(item => <li key={item._id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-semibold">{item.name}</p><p className="mt-1 text-xs text-slate-500">{item.category}</p></div><span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${item.stock === 0 ? statusColor("Cancelled") : statusColor("Confirmed")}`}>{item.stock === 0 ? "Out of stock" : `${item.stock} left`}</span></li>)}</ul>}{inventory.lowStock + inventory.outOfStock > data.stockAlerts.length && <p className="mt-3 text-xs text-slate-500">Showing {data.stockAlerts.length} items needing attention. Open inventory to see all alerts.</p>}</section>
        <section className={panel} aria-label="Top selling dishes"><h2 className="text-lg font-bold">Top-selling dishes</h2><p className="mt-1 text-xs text-slate-500">{selected} / ranked by units sold</p>{!data.topProducts.length ? <p className="py-8 text-sm text-slate-500">Your best sellers will appear after your first order.</p> : <ol className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">{data.topProducts.map((item, index) => <li key={String(item.foodId)} className="flex items-center gap-3 py-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-sm font-bold text-orange-600 dark:bg-orange-950">{index + 1}</span><div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{item.name}</p><p className="mt-1 text-xs text-slate-500">{count(item.quantity)} units sold</p></div><div className="text-right"><p className="text-sm font-semibold">{money(item.grossSales)}</p><p className="text-[10px] text-slate-500">Gross sales</p></div></li>)}</ol>}</section>
      </div>
      <section className={panel} aria-label="Recent store orders"><div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Recent orders</h2><p className="mt-1 text-xs text-slate-500">Latest orders for your store / all time</p></div><Link to="/seller/orders" className="text-sm font-semibold text-orange-600">View all</Link></div><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead><tr className="border-b border-slate-100 text-xs text-slate-500 dark:border-slate-800">{["Order / Customer", "Date (PKT)", "Units", "Your net amount", "Payment", "Fulfillment"].map(label => <th key={label} className="px-3 py-3 font-medium">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100 dark:divide-slate-800">{data.recentOrders.map(order => <tr key={order._id}><td className="px-3 py-4"><Link to="/seller/orders" className="font-semibold hover:text-orange-600">#{String(order._id).slice(-8).toUpperCase()}</Link><p className="mt-1 text-xs text-slate-500">{order.customerName}</p></td><td className="px-3 py-4 text-xs text-slate-500">{new Date(order.createdAt).toLocaleString("en-PK", { timeZone: data.timeZone, month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td><td className="px-3 py-4">{count(order.itemsCount)}</td><td className="px-3 py-4 font-semibold">{money(order.netAmount)}</td><td className="px-3 py-4"><p>{order.paymentMethod === "cod" ? "COD" : "Card"}</p><p className="mt-1 text-xs text-slate-500">{order.paymentStatus}</p></td><td className="px-3 py-4"><span className={`inline-block rounded-full px-3 py-1 text-xs font-medium ${statusColor(order.orderStatus)}`}>{order.orderStatus}</span></td></tr>)}</tbody></table></div>{!data.recentOrders.length && <p className="py-8 text-center text-sm text-slate-500">No orders yet. Your incoming orders will appear here.</p>}</section>
    </>}
  </div>;
}

export default function SellerDashboard() {
  const { user } = useAuth();
  const [period, setPeriod] = useState("30");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    let fetching = false;
    const controller = new AbortController();
    async function load() {
      if (fetching) return;
      fetching = true;
      setRefreshing(true);
      try {
        const response = await api.get("/admin/seller-overview", { params: { period }, signal: controller.signal });
        if (active) { setData(response.data); setError(""); }
      } catch (err) {
        if (active) setError(err.response?.data?.message || "Unable to load your dashboard. Please retry.");
      } finally {
        fetching = false;
        if (active) setRefreshing(false);
      }
    }
    load();
    const timer = setInterval(load, 30000);
    return () => { active = false; controller.abort(); clearInterval(timer); };
  }, [period, refresh, user._id]);

  function changePeriod(value) {
    setData(null);
    setError("");
    setPeriod(value);
  }
  return <SellerDashboardView user={user} data={data} error={error} refreshing={refreshing} period={period} onRefresh={() => setRefresh(value => value + 1)} onPeriodChange={changePeriod} />;
}
