import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle, RotateCcw, Send, Sparkles, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import axios from "../utils/axiosInstance";
import { helpDeskAnswer, helpDeskPrompts } from "../utils/helpDesk";

const greeting = "Hi! I'm your Smart Bite AI Help Desk. Ask me anything about your orders, menu, payments, or any general question.";

export default function HelpDesk() {
  const { user, authModalOpen } = useAuth();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const launcher = useRef(null);
  const input = useRef(null);
  const log = useRef(null);
  const request = useRef(null);
  const visible = open && !authModalOpen;

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (visible && window.matchMedia("(pointer: fine)").matches) {
      input.current?.focus();
    }
  }, [visible]);

  useEffect(() => {
    if (visible && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [visible, messages, busy]);

  function close(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) launcher.current?.focus();
  }

  function clearChat() {
    if (request.current) return;
    setMessages([]);
    input.current?.focus();
  }

  async function ask(value) {
    const question = value.trim();
    if (!question || request.current) return;

    const nextMessages = [...messages, { role: "user", content: question }];
    setDraft("");
    setMessages(nextMessages);

    if (!user) {
      const answer = helpDeskAnswer(question, undefined, { guest: true });
      setMessages(previous => [...previous, { role: "assistant", ...answer }]);
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    let replyMessage = null;

    try {
      const history = nextMessages.slice(-12).map(({ role, content }) => ({ role, content }));
      const { data } = await axios.post("/assistant/help-desk", { messages: history }, {
        signal: controller.signal,
        timeout: 35000,
      });

      if (typeof data?.reply === "string" && data.reply.trim()) {
        replyMessage = {
          content: data.reply.trim(),
          link: Array.isArray(data.link) ? data.link : null,
        };
      } else {
        replyMessage = helpDeskAnswer(question, data?.intent || "other", {
          configured: data?.configured ?? true,
        });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      const serverMessage = error?.response?.data?.message;
      replyMessage = serverMessage
        ? { content: serverMessage }
        : (helpDeskAnswer(question) || helpDeskAnswer(question, "other"));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }

    setMessages(previous => [...previous, { role: "assistant", ...replyMessage }]);
  }

  return (
    <div
      className="pointer-events-none fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-3 z-[60] flex w-[min(24.5rem,calc(100%-1.5rem))] flex-col items-end gap-2.5 sm:right-5"
      onKeyDown={event => {
        if (event.key === "Escape" && visible) {
          event.stopPropagation();
          close();
        }
      }}
    >
      {visible && (
        <section id="help-desk-panel" aria-labelledby="help-desk-title" className="pointer-events-auto flex h-[min(33.75rem,calc(100dvh-5rem))] w-full flex-col overflow-hidden rounded-[1.25rem] border border-[#294963] bg-[#101a2a] text-[#edf5ff] shadow-2xl shadow-black/40">
          <header className="flex shrink-0 items-center gap-3 border-b border-[#294963] bg-[#152746] px-3.5 py-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#1a4363] text-[#a0e9f4]"><Sparkles size={21} aria-hidden="true" /></span>
            <div className="flex-1">
              <h2 id="help-desk-title" className="text-base font-extrabold">AI Help Desk</h2>
              <p className="text-xs text-[#c3d5e9]">Smart Bite AI Agent</p>
            </div>
            {messages.length > 0 && (
              <button type="button" disabled={busy} aria-label="Clear chat" title="Clear chat" onClick={clearChat} className="grid size-9 place-items-center rounded-lg text-[#c3d5e9] hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:opacity-50">
                <RotateCcw size={16} aria-hidden="true" />
              </button>
            )}
            <button type="button" aria-label="Close help desk" onClick={() => close()} className="grid size-10 place-items-center rounded-lg text-[#c3d5e9] hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">
              <X size={19} aria-hidden="true" />
            </button>
          </header>

          <div ref={log} role="log" aria-label="Help desk conversation" aria-relevant="additions text" className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain p-3.5 text-sm leading-relaxed">
            {[{ role: "assistant", content: greeting }, ...messages].map(({ role, content, link }, index) => (
              <div key={index} className={`max-w-[94%] shrink-0 break-words rounded-2xl border px-3 py-2.5 ${role === "user" ? "self-end rounded-tr bg-[#173d72] border-[#285a91]" : "self-start rounded-tl bg-[#19283f] border-[#2b415f]"}`}>
                <span className="sr-only">{role === "user" ? "You: " : "Help desk: "}</span>
                <p className="whitespace-pre-wrap">{content}</p>
                {link && <Link to={link[0]} onClick={() => close(false)} className="mt-1.5 inline-block rounded text-sm font-semibold text-[#9eeafa] underline focus-visible:outline focus-visible:outline-2">{link[1]}</Link>}
              </div>
            ))}
            {busy && <p className="text-sm text-[#b5c9df]">Thinking…</p>}
          </div>

          <div className="flex shrink-0 flex-wrap gap-1.5 px-3.5 pb-3 pt-1">
            {helpDeskPrompts.map(prompt => (
              <button key={prompt} type="button" disabled={busy} onClick={() => ask(prompt)} className="rounded-full border border-[#305d80] bg-[#122840] px-2.5 py-1.5 text-left text-xs font-semibold leading-tight text-[#c6ecfb] hover:bg-[#1b3d5e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:opacity-60">
                {prompt}
              </button>
            ))}
          </div>

          <form onSubmit={event => { event.preventDefault(); ask(draft); }} className="shrink-0 border-t border-[#2a3b51] p-3">
            <div className="flex gap-2">
              <input ref={input} value={draft} onChange={event => setDraft(event.target.value)} maxLength={1000} aria-label="Ask anything in English or Roman Urdu" aria-describedby="help-desk-privacy" placeholder="Ask anything in English or Roman Urdu" className="min-w-0 flex-1 rounded-xl border border-[#3b4a60] bg-[#0c1626] px-3 text-base text-white placeholder:text-[#aabbd0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 sm:text-sm" />
              <button type="submit" disabled={busy || !draft.trim()} aria-label="Send question" className="grid size-11 shrink-0 place-items-center rounded-xl border border-[#3d82be] bg-[#184c95] hover:bg-[#205db0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:opacity-55">
                <Send size={17} aria-hidden="true" />
              </button>
            </div>
            <p id="help-desk-privacy" className="mt-1.5 text-xs text-[#b5c9df]">Keep passwords, OTPs and card details out of chat.</p>
          </form>
        </section>
      )}
      <button ref={launcher} type="button" onClick={() => (open ? close() : setOpen(true))} aria-expanded={visible} aria-controls={visible ? "help-desk-panel" : undefined} className="pointer-events-auto flex min-h-11 items-center gap-2 rounded-full border border-[#4e9df6] bg-gradient-to-r from-[#075d84] to-[#1649cb] px-4 py-2 text-sm font-bold text-white shadow-lg hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">
        <MessageCircle size={19} aria-hidden="true" /> AI Help Desk
      </button>
    </div>
  );
}
