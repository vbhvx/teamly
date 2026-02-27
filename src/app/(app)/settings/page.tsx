"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { Alert, Card, Field, PageHeader, Spinner, dangerBtn, errorMessage, inputCls, primaryBtn, secondaryBtn, useApi } from "@/components/ui";

interface Account {
  theme: string; locale: string; timezone: string;
  notificationPrefs: { assigned: boolean; invitations: boolean; digest: boolean };
}
interface Me { workspaces: Array<{ workspaceId: string; workspaceName: string; role: string }> }

const LANGS = [["en", "English"], ["es", "Spanish"], ["fr", "French"], ["de", "German"]];
const ZONES = ["UTC", "America/New_York", "America/Los_Angeles", "Europe/London", "Europe/Berlin", "Asia/Kolkata", "Asia/Tokyo", "Australia/Sydney"];

export default function AccountSettingsPage() {
  const router = useRouter();
  const acct = useApi<Account>("/api/v1/account");
  const me = useApi<Me>("/api/v1/me");
  const [form, setForm] = useState<Account | null>(null);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [confirm, setConfirm] = useState<"deactivate" | "delete" | null>(null);
  const [pw, setPw] = useState("");

  useEffect(() => { if (acct.data) setForm(acct.data); }, [acct.data]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setMsg(null);
    try {
      await apiRequest("/api/v1/account", { method: "PATCH", body: JSON.stringify({ theme: form.theme, locale: form.locale, timezone: form.timezone, notificationPrefs: form.notificationPrefs }) });
      setMsg({ kind: "success", text: "Settings saved." });
    } catch (x) { setMsg({ kind: "error", text: errorMessage(x) }); }
  }

  async function lifecycle() {
    setMsg(null);
    try {
      if (confirm === "deactivate") await apiRequest("/api/v1/account/deactivate", { method: "POST", body: JSON.stringify({ password: pw }) });
      else await apiRequest("/api/v1/account", { method: "DELETE", body: JSON.stringify({ password: pw }) });
      router.push("/login");
      router.refresh();
    } catch (x) { setMsg({ kind: "error", text: errorMessage(x) }); }
  }

  async function logout() {
    await apiRequest("/api/v1/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push("/login");
    router.refresh();
  }

  if (!form) return <div className="p-8"><Spinner /></div>;
  const prefs = form.notificationPrefs;
  const setPref = (k: keyof Account["notificationPrefs"], v: boolean) => setForm({ ...form, notificationPrefs: { ...prefs, [k]: v } });

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <PageHeader title="Account settings" subtitle="Language, time zone, theme, notifications and your account lifecycle." />
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Card title="Preferences">
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Language"><select className={inputCls} value={form.locale} onChange={(e) => setForm({ ...form, locale: e.target.value })}>{LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Time zone"><select className={inputCls} value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })}>{(ZONES.includes(form.timezone) ? ZONES : [form.timezone, ...ZONES]).map((z) => <option key={z}>{z}</option>)}</select></Field>
            <Field label="Theme"><select className={inputCls} value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value })}><option value="light">Light</option><option value="dark">Dark</option><option value="system">Match system</option></select></Field>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700 mb-1">Email notifications</legend>
            {([["assigned", "A task is assigned to me"], ["invitations", "I am invited to a workspace"], ["digest", "Weekly digest"]] as const).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2 text-sm min-h-[32px]"><input type="checkbox" checked={prefs[k]} onChange={(e) => setPref(k, e.target.checked)} /> {label}</label>
            ))}
          </fieldset>
          <button className={primaryBtn}>Save settings</button>
        </form>
      </Card>

      <Card title="Your workspaces">
        {me.data?.workspaces.length === 0 && <p className="text-sm text-slate-500">You are not in any workspace yet.</p>}
        <ul className="divide-y divide-slate-100 text-sm">
          {me.data?.workspaces.map((w) => (
            <li key={w.workspaceId} className="flex items-center justify-between py-2 gap-4">
              <span>{w.workspaceName}</span>
              <span className="flex items-center gap-4"><span className="text-slate-500 capitalize">{w.role}</span><Link href={`/workspaces/${w.workspaceId}/settings`} className="text-blue-600 hover:underline">Workspace settings</Link></span>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Session">
        <button onClick={logout} className={secondaryBtn}><LogOut className="h-4 w-4" /> Log out</button>
      </Card>

      <Card title="Deactivate or delete account" className="border-red-200">
        <p className="text-sm text-slate-600">Deactivating signs you out everywhere and pauses API keys; your data is kept and logging in offers reactivation. Deleting permanently removes your account, keys and unshared workspaces and cannot be undone. Both need your password.</p>
        {confirm ? (
          <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); lifecycle(); }}>
            <Field label={`Password to ${confirm}`}><input required type="password" autoComplete="current-password" className={inputCls} value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
            <div className="flex gap-3"><button className={dangerBtn}>{confirm === "delete" ? "Delete my account permanently" : "Deactivate my account"}</button><button type="button" className={secondaryBtn} onClick={() => { setConfirm(null); setPw(""); }}>Cancel</button></div>
          </form>
        ) : (
          <div className="mt-4 flex gap-3"><button className={secondaryBtn} onClick={() => setConfirm("deactivate")}>Deactivate account</button><button className={dangerBtn} onClick={() => setConfirm("delete")}>Delete account</button></div>
        )}
      </Card>
    </div>
  );
}
