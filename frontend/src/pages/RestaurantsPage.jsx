import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Store, MessageCircle, Sparkles, Search, ArrowRight } from "lucide-react";
import axios from "../utils/axiosInstance";
import { useAuth } from "../context/AuthContext";
import { foodDisplayPrice } from "../utils/cartLine";

const week = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function RestaurantsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, openAuthModal } = useAuth();
  const [result, setData] = useState(null);
  const matchesRoute = id ? String(result?.restaurant?._id) === id : Array.isArray(result);
  const data = matchesRoute ? result : null;
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [chatting, setChatting] = useState(false);
  const [chatError, setChatError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError(""); setQuery(""); setChatError("");
    axios.get(`/restaurants${id ? `/${id}` : ""}`, { signal: controller.signal }).then(r => {
      if (!controller.signal.aborted) setData(r.data);
    }).catch(e => { if (!controller.signal.aborted) setError(e.response?.data?.message || "Restaurants could not be loaded. Please try again."); });
    return () => controller.abort();
  }, [id, retry]);
  async function chat() {
    if (!user) return openAuthModal();
    setChatting(true); setChatError("");
    try { const { data: conversation } = await axios.post("/chats", { sellerId: id }); navigate(`/messages/${conversation._id}`); }
    catch (e) { setChatError(e.response?.data?.message || "Could not start chat"); }
    finally { setChatting(false); }
  }
  const items = data ? (id ? data.menu : data).filter(item => `${item.name} ${item.category || item.categories?.join(" ") || ""}`.toLowerCase().includes(query.toLowerCase())) : [];
  return <section className="mx-auto max-w-7xl px-2 py-10 sm:px-6">
    {id && <Link to="/restaurants" className="text-sm text-orange-600">← All restaurants</Link>}
    <div className="mt-4 flex flex-wrap items-end justify-between gap-5">
      <div><span className="text-xs font-bold uppercase tracking-widest text-orange-600">Explore local kitchens</span><h1 className="mt-2 text-3xl font-black sm:text-5xl">{id ? data?.restaurant?.name || "Restaurant shop" : "Find your next favourite restaurant"}</h1><p className="mt-3 text-neutral-500">{id ? "Browse this store’s menu and talk directly with the seller." : "Visit restaurant shops, discover their menus and chat before you order."}</p></div>
      <div className="flex flex-wrap gap-3">{id && <button disabled={!data || chatting} onClick={chat} className="flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 font-semibold text-white disabled:opacity-50"><MessageCircle size={18} />{chatting ? "Opening…" : "Chat with seller"}</button>}<Link to="/assistant" className="flex items-center gap-2 rounded-xl border border-orange-300 px-5 py-3 font-semibold text-orange-600"><Sparkles size={18} />Ask AI for ideas</Link><Link to="/messages" className="rounded-xl border px-5 py-3">My messages</Link></div>
    </div>
    {id && data?.restaurant && <div className="mt-5 flex flex-wrap items-start gap-4 text-sm">
      <span className={`rounded-full px-3 py-1 font-semibold ${data.restaurant.acceptingOrders ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>
        {data.restaurant.statusLabel}
      </span>
      {data.restaurant.storeHours && <details className="rounded-lg border px-3 py-1">
        <summary className="cursor-pointer font-medium">Opening hours (Pakistan time)</summary>
        <ul className="mt-2 space-y-1 pb-1">{data.restaurant.storeHours.map((day, index) => (
          <li key={week[index]} className="flex min-w-48 justify-between gap-4">
            <span>{week[index]}</span><span>{day ? `${day.open}–${day.close}` : "Closed"}</span>
          </li>
        ))}</ul>
      </details>}
    </div>}
    {chatError && <p role="alert" className="mt-4 text-red-500">{chatError}</p>}
    <label className="my-8 flex max-w-xl items-center gap-3 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-700 dark:bg-neutral-900"><Search size={20} className="text-orange-500" /><input aria-label={id ? "Search restaurant menu" : "Search restaurants"} value={query} onChange={e => setQuery(e.target.value)} placeholder={id ? "Search dishes or cuisines…" : "Search restaurants or cuisines…"} className="w-full bg-transparent outline-none" /></label>
    {error ? <div role="alert"><p>{error}</p><button className="mt-3 text-orange-600 underline" onClick={() => setRetry(n => n + 1)}>Try again</button></div> : !data ? <p role="status">Loading restaurants…</p> : !items.length ? <div className="rounded-2xl border border-dashed p-12 text-center"><Store className="mx-auto mb-4 text-orange-500" size={35} /><p className="font-semibold">{query ? "No matching results" : id ? "This restaurant has not added any dishes yet." : "Restaurants will appear here when sellers open their stores."}</p>{query && <button onClick={() => setQuery("")} className="mt-3 text-orange-600">Clear search</button>}</div> : <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{items.map(item => <Link key={item._id} to={id ? `/food/${item._id}` : `/restaurants/${item._id}`} className="group overflow-hidden rounded-3xl border border-neutral-200 bg-white transition hover:-translate-y-1 hover:shadow-lg dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex h-48 items-center justify-center overflow-hidden bg-orange-50 dark:bg-neutral-800">{item.image ? <img src={item.image} alt={item.name} className="h-full w-full object-cover transition group-hover:scale-105" /> : <Store size={55} className="text-orange-400" />}</div>
      <div className="p-6"><p className="text-xs font-bold uppercase tracking-wide text-orange-600">{id ? item.category : item.categories.join(" · ") || "Restaurant shop"}</p><h2 className="mt-2 text-xl font-bold">{item.name}</h2>
        <p className="mt-2 text-sm text-neutral-500">{id
          ? `${item.variants?.length ? "From " : ""}PKR ${Number(foodDisplayPrice(item)).toLocaleString("en-PK")} · ${data.restaurant.acceptingOrders ? (item.stock ?? 10) > 0 ? "In stock" : "Sold out" : data.restaurant.statusLabel}`
          : `${item.menuCount} dishes · ${item.acceptingOrders ? `${item.availableCount} available` : item.statusLabel}`}</p>
        <span className="mt-5 flex items-center gap-2 font-semibold text-orange-600">{id ? "View dish" : "Visit shop"}<ArrowRight size={17} /></span></div>
    </Link>)}</div>}
  </section>;
}
