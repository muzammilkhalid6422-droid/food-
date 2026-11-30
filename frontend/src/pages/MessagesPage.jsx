import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { MessageCircle, Send } from "lucide-react";
import axios from "../utils/axiosInstance";
import { useAuth } from "../context/AuthContext";

export default function MessagesPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const seller = user?.isAdmin;
  const base = seller ? "/seller/messages" : "/messages";
  const [threads, setThreads] = useState([]);
  const [messages, setMessages] = useState([]);
  const [older, setOlder] = useState([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [paging, setPaging] = useState(false);
  const end = useRef(null);
  const activeId = useRef(id);
  activeId.current = id;
  useEffect(() => {
    let alive = true, busy = false, first = true;
    setMessages([]); setOlder([]); setText(""); setError(""); setLoading(true); setHasOlder(false);
    async function refresh() {
      if (busy) return;
      busy = true;
      try {
        const [list, history] = await Promise.all([axios.get("/chats"), id ? axios.get(`/chats/${id}/messages`) : Promise.resolve(null)]);
        if (alive) { setThreads(list.data); if (history) { setMessages(history.data); if (first) setHasOlder(history.data.length === 50); } setError(""); first = false; }
      } catch (e) { if (alive) setError(e.response?.data?.message || "Could not refresh messages. Retrying automatically…"); }
      finally { busy = false; if (alive) setLoading(false); }
    }
    refresh();
    const timer = setInterval(refresh, 4000);
    return () => { alive = false; clearInterval(timer); };
  }, [id, user?._id]);
  const latestMessageId = messages.at(-1)?._id;
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [latestMessageId]);
  const thread = threads.find(t => t._id === id);
  const peer = t => (seller ? t.customer : t.seller)?.name || "Unavailable account";
  const combined = [...new Map([...older, ...messages].map(m => [m._id, m])).values()].sort((a, b) => a._id.localeCompare(b._id));
  async function loadOlder() {
    const selected = id;
    setPaging(true);
    try { const { data } = await axios.get(`/chats/${id}/messages`, { params: { before: combined[0]._id } }); if (activeId.current === selected) { setOlder(previous => [...data, ...previous]); setHasOlder(data.length === 50); } }
    catch { if (activeId.current === selected) setError("Could not load older messages"); }
    finally { setPaging(false); }
  }
  async function send(e) {
    e.preventDefault();
    if (!text.trim() || sending) return;
    const selected = id;
    setSending(true);
    try { const { data } = await axios.post(`/chats/${id}/messages`, { text }); if (activeId.current === selected) { setMessages(previous => [...previous.filter(m => m._id !== data._id), data]); setText(""); setError(""); } }
    catch (e) { if (activeId.current === selected) setError(e.response?.data?.message || "Message was not sent. Please try again."); }
    finally { setSending(false); }
  }
  return <section className="mx-auto max-w-6xl py-7"><h1 className="text-3xl font-bold">Messages</h1><p className="mt-2 text-sm text-neutral-500">{seller ? "Answer questions from your customers." : "Talk directly with restaurant sellers."} Messages refresh every few seconds.</p>
    {error && <p role="alert" className="my-3 rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}
    <div className="mt-6 grid overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900 md:grid-cols-[260px_1fr]">
      <nav aria-label="Conversations" className="max-h-64 overflow-y-auto border-b p-3 md:max-h-[600px] md:border-b-0 md:border-r dark:border-neutral-700">{loading && !threads.length ? <p role="status" className="p-3">Loading conversations…</p> : !threads.length ? <div className="p-4 text-sm"><p>No conversations yet.</p>{!seller && <Link to="/restaurants" className="mt-3 block text-orange-600">Find a restaurant</Link>}</div> : threads.map(t => <button key={t._id} onClick={() => navigate(`${base}/${t._id}`)} className={`mb-2 flex w-full items-center gap-3 rounded-xl p-4 text-left ${t._id === id ? "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200" : "hover:bg-neutral-100 dark:hover:bg-neutral-800"}`}><MessageCircle size={18} /><span className="break-words">{peer(t)}</span></button>)}</nav>
      <div className="flex h-[540px] min-w-0 flex-col">{id ? <><header className="border-b p-4 font-semibold dark:border-neutral-700">{thread ? peer(thread) : "Conversation"}</header><div role="log" aria-label="Chat messages" aria-live="polite" className="flex-1 space-y-3 overflow-y-auto p-4">{hasOlder && combined.length > 0 && <button disabled={paging} onClick={loadOlder} className="w-full text-sm text-orange-600">{paging ? "Loading…" : "Load older messages"}</button>}{loading ? <p role="status">Loading messages…</p> : !combined.length ? <p className="text-center text-neutral-500">Start the conversation with a question.</p> : combined.map(m => <div key={m._id} className={`flex ${String(m.sender) === String(user?._id) ? "justify-end" : "justify-start"}`}><div className={`max-w-[85%] rounded-2xl px-4 py-3 ${String(m.sender) === String(user?._id) ? "bg-orange-600 text-white" : "bg-neutral-100 dark:bg-neutral-800"}`}><p className="whitespace-pre-wrap break-words">{m.text}</p><time className="mt-1 block text-[10px] opacity-70">{new Date(m.createdAt).toLocaleString()}</time></div></div>)}<div ref={end} /></div><form onSubmit={send} className="flex gap-2 border-t p-3 dark:border-neutral-700"><input aria-label="Message" maxLength={2000} value={text} onChange={e => setText(e.target.value)} placeholder="Write a message…" disabled={!thread} className="min-w-0 flex-1 rounded-xl border bg-transparent px-3 py-3 dark:border-neutral-700" /><button aria-label="Send message" disabled={sending || !text.trim() || !thread} className="rounded-xl bg-orange-600 px-4 text-white disabled:opacity-50"><Send size={19} /></button></form></> : <div className="m-auto p-6 text-center text-neutral-500"><MessageCircle size={38} className="mx-auto mb-3" />Choose a conversation to read and reply.</div>}</div>
    </div></section>;
}
