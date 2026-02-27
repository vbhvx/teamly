"use client";

import { useState } from "react";
import { apiRequest } from "@/lib/api-client";
import { Alert, Card, Field, PageHeader, Spinner, errorMessage, inputCls, primaryBtn, secondaryBtn, useApi } from "@/components/ui";

interface Thread { id: string; subject: string; status: string; updatedAt: string }
interface Detail { thread: Thread; messages: Array<{ id: string; author: string; body: string; createdAt: string }> }

export default function MessagesPage() {
  const threads = useApi<Thread[]>("/api/v1/support/threads");
  const [selected, setSelected] = useState<string | null>(null);
  const detail = useApi<Detail>(selected ? `/api/v1/support/threads/${selected}` : null);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      const t = await apiRequest<{ id: string }>("/api/v1/support/threads", { method: "POST", body: JSON.stringify({ subject, message }) });
      setSubject(""); setMessage("");
      await threads.reload();
      setSelected(t.id);
    } catch (x) { setErr(errorMessage(x)); }
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      await apiRequest(`/api/v1/support/threads/${selected}`, { method: "POST", body: JSON.stringify({ message: reply }) });
      setReply("");
      await Promise.all([detail.reload(), threads.reload()]);
    } catch (x) { setErr(errorMessage(x)); }
  }
  async function setStatus(status: "open" | "closed") {
    await apiRequest(`/api/v1/support/threads/${selected}`, { method: "PATCH", body: JSON.stringify({ status }) });
    await Promise.all([detail.reload(), threads.reload()]);
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <PageHeader title="Messages" subtitle="Conversations with Teamly support." />
      {err && <div className="mb-4"><Alert>{err}</Alert></div>}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-4">
          <Card title="Conversations">
            {threads.loading && <Spinner />}
            {threads.data?.length === 0 && <p className="text-sm text-slate-500">No conversations yet.</p>}
            <ul className="space-y-1">
              {threads.data?.map((t) => (
                <li key={t.id}>
                  <button onClick={() => setSelected(t.id)} aria-current={selected === t.id} className={`w-full text-left px-3 py-2 min-h-[44px] rounded-lg text-sm ${selected === t.id ? "bg-blue-50 text-blue-700" : "hover:bg-slate-50"}`}>
                    <span className="font-medium block truncate">{t.subject}</span>
                    <span className="text-xs text-slate-500">{t.status === "open" ? "Open" : "Closed"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="New conversation">
            <form onSubmit={create} className="space-y-3">
              <Field label="Subject"><input required minLength={3} className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
              <Field label="Message"><textarea required minLength={3} rows={4} className={inputCls} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
              <button className={`${primaryBtn} w-full`}>Send</button>
            </form>
          </Card>
        </div>
        <div className="md:col-span-2">
          {!selected && <Card><p className="text-sm text-slate-500">Select a conversation or start a new one.</p></Card>}
          {selected && detail.data && (
            <Card title={detail.data.thread.subject}>
              <div className="space-y-3 mb-4">
                {detail.data.messages.map((m) => (
                  <div key={m.id} className={`rounded-xl p-3 text-sm ${m.author === "user" ? "bg-blue-50 ml-8" : "bg-slate-50 mr-8"}`}>
                    <div className="text-xs font-semibold text-slate-500 mb-1">{m.author === "user" ? "You" : "Teamly support"} · {new Date(m.createdAt).toLocaleString()}</div>
                    <div className="whitespace-pre-wrap">{m.body}</div>
                  </div>
                ))}
              </div>
              <form onSubmit={send} className="space-y-3">
                <textarea required rows={3} aria-label="Reply" className={inputCls} value={reply} onChange={(e) => setReply(e.target.value)} />
                <div className="flex gap-3">
                  <button className={primaryBtn}>Reply</button>
                  {detail.data.thread.status === "open"
                    ? <button type="button" onClick={() => setStatus("closed")} className={secondaryBtn}>Close conversation</button>
                    : <button type="button" onClick={() => setStatus("open")} className={secondaryBtn}>Reopen</button>}
                </div>
              </form>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
