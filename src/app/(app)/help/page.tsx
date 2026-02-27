"use client";

import { useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/lib/api-client";
import { Alert, Card, Field, PageHeader, errorMessage, inputCls, primaryBtn, useApi } from "@/components/ui";

interface Article { id: string; title: string; category: string; body: string }

export default function HelpPage() {
  const [q, setQ] = useState("");
  const { data } = useApi<Article[]>(`/api/v1/help?q=${encodeURIComponent(q)}`);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      await apiRequest("/api/v1/support/threads", { method: "POST", body: JSON.stringify({ subject, message }) });
      setDone(true); setSubject(""); setMessage("");
    } catch (x) { setErr(errorMessage(x)); }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <PageHeader title="Help and support" subtitle="Search the help articles, or send a support request." />
      <input type="search" aria-label="Search help articles" placeholder="Search articles" value={q} onChange={(e) => setQ(e.target.value)} className={inputCls} />
      <div className="space-y-3">
        {data?.length === 0 && <p className="text-sm text-slate-500">No article matches. Send a support request below.</p>}
        {data?.map((a) => (
          <details key={a.id} className="bg-white rounded-xl border border-slate-200 px-4 py-3">
            <summary className="cursor-pointer font-medium text-slate-900 min-h-[32px]">{a.title} <span className="text-xs font-normal text-slate-400 ml-2">{a.category}</span></summary>
            <p className="mt-2 text-sm text-slate-600">{a.body}</p>
          </details>
        ))}
      </div>
      <Card title="Contact support">
        {done ? <Alert kind="success">Request sent. Follow it up in <Link href="/messages" className="underline font-medium">Messages</Link>.</Alert> : (
          <form onSubmit={submit} className="space-y-3">
            {err && <Alert>{err}</Alert>}
            <Field label="Subject"><input required minLength={3} className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
            <Field label="How can we help?"><textarea required minLength={3} rows={4} className={inputCls} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
            <button className={primaryBtn}>Send request</button>
          </form>
        )}
      </Card>
      {/* /guide is a static page served by a rewrite, so it needs a full page load. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <p className="text-sm text-slate-500">Full guides: <a className="text-blue-600 underline" href="/guide">documentation</a> and the <Link className="text-blue-600 underline" href="/docs">API reference</Link>.</p>
    </div>
  );
}
