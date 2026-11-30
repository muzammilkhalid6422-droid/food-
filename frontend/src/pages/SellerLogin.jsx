import { useState } from "react";
import { Navigate } from "react-router-dom";
import { LockKeyhole, ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function SellerLogin() {
  const { user, loading, login, logout } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  if (user?.isSuperAdmin) return <Navigate to="/admin" replace />;
  if (user?.isAdmin) return <Navigate to="/seller" replace />;

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try { await login(email.trim(), password, false, true); }
    catch (err) { setError(err.message); }
    finally { setSubmitting(false); }
  }

  return <main className="grid min-h-screen bg-slate-950 text-white lg:grid-cols-2">
    <section className="hidden flex-col justify-between border-r border-white/10 bg-slate-900 p-12 lg:flex"><div className="flex items-center gap-3 text-xl font-bold"><img src="/smart-bite-logo.svg" alt="Smart Bite logo" className="h-11 w-11 shrink-0" />Smart Bite Seller</div><div><p className="text-sm font-semibold uppercase tracking-widest text-orange-400">Your kitchen. Your workspace.</p><h1 className="mt-5 max-w-lg text-5xl font-bold leading-tight">Everything your food store needs.</h1><p className="mt-6 max-w-md leading-relaxed text-slate-400">Manage your dishes, keep stock up to date and fulfill your customer orders from one dedicated seller portal.</p></div><p className="text-sm text-slate-500">Built for your daily kitchen operations.</p></section>
    <section className="flex items-center justify-center px-5 py-12"><div className="w-full max-w-md"><div className="mb-8 flex items-center gap-3 text-xl font-bold lg:hidden"><img src="/smart-bite-logo.svg" alt="Smart Bite logo" className="h-10 w-10 shrink-0" />Smart Bite Seller</div><LockKeyhole className="mb-5 text-orange-400" size={32} /><h2 className="text-3xl font-bold">Sign in to your store</h2><p className="mt-3 text-sm leading-relaxed text-slate-400">Use the seller account approved by your administrator.</p>
      {loading && !submitting ? <p role="status" className="mt-6">Checking your session...</p> : user ? <div className="mt-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-5"><p className="text-sm text-amber-200">This account does not have seller access. Sign out to use your seller account.</p><button onClick={() => logout({ redirectTo: "/seller/login" })} className="mt-4 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold">Sign out</button></div> : <form onSubmit={submit} className="mt-8 space-y-5"><div><label htmlFor="seller-email" className="mb-2 block text-sm font-medium">Seller email</label><input id="seller-email" type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 outline-none focus:border-orange-500" /></div><div><label htmlFor="seller-password" className="mb-2 block text-sm font-medium">Password</label><input id="seller-password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 outline-none focus:border-orange-500" /></div>{error && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}<button disabled={submitting} className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 font-semibold hover:bg-orange-500 disabled:opacity-50">{submitting ? "Signing in..." : "Open my store"}<ArrowRight size={18} /></button></form>}
    </div></section>
  </main>;
}
