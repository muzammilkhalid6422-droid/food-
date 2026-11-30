import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import AdminDashboard from "./AdminDashboard";

export default function AdminLogin() {
  const { user, login, logout, loading } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try { await login(username.trim(), password, true); }
    catch (err) { setError(err.message); }
    finally { setSubmitting(false); }
  }

  if (loading && !submitting) return <p className="p-10 text-center" role="status">Checking session…</p>;
  if (user?.isSuperAdmin) return <><div className="flex justify-end gap-4 px-6 pt-5"><Link to="/">View website</Link><button onClick={logout}>Log out</button></div><AdminDashboard /></>;
  if (user?.isAdmin) return <Navigate to="/seller" replace />;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-white/10 bg-slate-900 p-8 text-white shadow-2xl">
        <ShieldCheck className="mb-5 text-orange-500" size={40} />
        <p className="text-sm font-semibold uppercase tracking-widest text-orange-400">Smart Bite Administration</p>
        <h1 className="mt-2 text-3xl font-bold">Super Admin Login</h1>
        <p className="mb-7 mt-3 text-sm text-slate-400">Sign in to manage your team, menu and website records.</p>
        <form onSubmit={submit} className="space-y-5">
          <div><label htmlFor="admin-username" className="mb-2 block text-sm">Username</label><input id="admin-username" autoComplete="username" required value={username} onChange={e => setUsername(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3" /></div>
          <div><label htmlFor="admin-password" className="mb-2 block text-sm">Password</label><input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3" /></div>
          {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
          <button disabled={submitting} className="w-full rounded-xl bg-orange-600 py-3 font-semibold hover:bg-orange-500 disabled:opacity-50">{submitting ? "Signing in…" : "Unlock dashboard"}</button>
        </form>
        <Link to="/" className="mt-6 block text-center text-sm text-slate-400">Back to website</Link>
      </section>
    </main>
  );
}
