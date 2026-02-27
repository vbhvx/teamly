"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api-client";
import { Alert, Card, Field, PageHeader, Spinner, errorMessage, inputCls, primaryBtn, useApi } from "@/components/ui";

interface Account { name: string; email: string; organization: string | null; jobRole: string | null; plan: { name: string }; createdAt: string; emailVerified: boolean }
interface Event { id: string; action: string; detail: string | null; createdAt: string }

export default function ProfilePage() {
  const acct = useApi<Account>("/api/v1/account");
  const events = useApi<Event[]>("/api/v1/account/events");
  const [form, setForm] = useState({ name: "", organization: "", jobRole: "" });
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (acct.data) setForm({ name: acct.data.name, organization: acct.data.organization ?? "", jobRole: acct.data.jobRole ?? "" });
  }, [acct.data]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      await apiRequest("/api/v1/account", { method: "PATCH", body: JSON.stringify({ name: form.name, organization: form.organization || null, jobRole: form.jobRole || null }) });
      setMsg({ kind: "success", text: "Profile saved." });
      events.reload();
    } catch (x) { setMsg({ kind: "error", text: errorMessage(x) }); }
  }

  if (!acct.data) return <div className="p-8"><Spinner /></div>;
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <PageHeader title="Profile" subtitle="Your personal details and account history." />
      <Card title="Personal information">
        <form onSubmit={save} className="space-y-4">
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          <Field label="Name"><input required minLength={2} className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Email" hint={acct.data.emailVerified ? "Verified" : "Not verified yet"}><input disabled className={`${inputCls} bg-slate-50`} value={acct.data.email} /></Field>
          <Field label="Organization"><input className={inputCls} value={form.organization} onChange={(e) => setForm({ ...form, organization: e.target.value })} /></Field>
          <Field label="Role"><input className={inputCls} value={form.jobRole} onChange={(e) => setForm({ ...form, jobRole: e.target.value })} /></Field>
          <button className={primaryBtn}>Save profile</button>
        </form>
      </Card>
      <Card title="Connected accounts">
        <p className="text-sm text-slate-600">Google and GitHub sign-in are not configured for this deployment, so no accounts are connected. You sign in with email and password.</p>
      </Card>
      <Card title="Activity history">
        {events.data?.length === 0 && <p className="text-sm text-slate-500">Nothing yet.</p>}
        <ul className="divide-y divide-slate-100 text-sm">
          {events.data?.map((ev) => (
            <li key={ev.id} className="py-2 flex justify-between gap-3">
              <span><span className="font-medium">{ev.action.replace(/_/g, " ").toLowerCase()}</span>{ev.detail ? <span className="text-slate-500"> · {ev.detail}</span> : null}</span>
              <span className="text-xs text-slate-400 shrink-0">{new Date(ev.createdAt).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
