"use client";

import { useState } from "react";
import { apiRequest } from "@/lib/api-client";
import { Alert, Card, Field, PageHeader, Spinner, dangerBtn, errorMessage, inputCls, primaryBtn, secondaryBtn, useApi } from "@/components/ui";

interface Account { emailVerified: boolean; totpEnabled: boolean; emailOtpEnabled: boolean; recoveryCodesLeft: number }
interface SessionRow { id: string; userAgent: string | null; ip: string | null; lastActiveAt: string; current: boolean }
interface KeyRow { id: string; name: string; prefix: string; lastUsedAt: string | null; revokedAt: string | null; createdAt: string }

type Msg = { kind: "success" | "error"; text: string } | null;

export default function SecurityPage() {
  const acct = useApi<Account>("/api/v1/account");
  const sessions = useApi<SessionRow[]>("/api/v1/account/sessions");
  const keys = useApi<KeyRow[]>("/api/v1/account/api-keys");
  const [msg, setMsg] = useState<Msg>(null);
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [pw, setPw] = useState("");
  const [pwForm, setPwForm] = useState({ currentPassword: "", newPassword: "" });
  const [keyName, setKeyName] = useState("");
  const [newKey, setNewKey] = useState<string | null>(null);

  async function run(fn: () => Promise<void>, success?: string) {
    setMsg(null);
    try { await fn(); if (success) setMsg({ kind: "success", text: success }); }
    catch (e) { setMsg({ kind: "error", text: errorMessage(e) }); }
  }
  const post = (path: string, body?: unknown) => apiRequest<any>(path, { method: "POST", ...(body ? { body: JSON.stringify(body) } : {}) });

  if (!acct.data) return <div className="p-8"><Spinner /></div>;
  const a = acct.data;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <PageHeader title="Security" subtitle="Two-factor authentication, password, sessions and API keys." />
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}

      <Card title="Two-factor authentication">
        <p className="text-sm text-slate-600 mb-4">Add a second step at login. Use an authenticator app, emailed codes, or both. Recovery codes work if you lose your device.</p>
        <div className="space-y-5">
          <div>
            <div className="flex items-center justify-between gap-3">
              <div><div className="font-medium text-sm">Authenticator app</div><div className="text-xs text-slate-500">{a.totpEnabled ? `On. ${a.recoveryCodesLeft} recovery codes left.` : "Off"}</div></div>
              {!a.totpEnabled && !setup && <button className={primaryBtn} onClick={() => run(async () => setSetup(await post("/api/v1/account/mfa/setup")))}>Set up</button>}
            </div>
            {setup && (
              <div className="mt-3 space-y-3 bg-slate-50 rounded-xl p-4">
                <p className="text-sm">Add this key to your authenticator app (time-based, 6 digits), then enter the code it shows.</p>
                <code className="block break-all text-sm bg-white border border-slate-200 rounded-lg p-2">{setup.secret}</code>
                <a className="text-xs text-blue-600 underline break-all" href={setup.uri}>{setup.uri}</a>
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await post("/api/v1/account/mfa/enable", { code }); setRecovery(r.recoveryCodes); setSetup(null); setCode(""); await acct.reload(); }, "Authenticator app is on."); }}>
                  <input required inputMode="numeric" aria-label="Authenticator code" className={inputCls} value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" />
                  <button className={primaryBtn}>Turn on</button>
                </form>
              </div>
            )}
            {recovery && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm font-semibold text-amber-900">Save these recovery codes now. They are shown once; each works one time.</p>
                <ul className="mt-2 grid grid-cols-2 gap-1 font-mono text-sm">{recovery.map((c) => <li key={c}>{c}</li>)}</ul>
                <button className={`${secondaryBtn} mt-3`} onClick={() => setRecovery(null)}>I saved them</button>
              </div>
            )}
            {a.totpEnabled && (
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <Field label="Password to confirm"><input type="password" autoComplete="current-password" className={inputCls} value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
                <button className={secondaryBtn} onClick={() => run(async () => { const r = await post("/api/v1/account/mfa/recovery-codes", { password: pw }); setRecovery(r.recoveryCodes); setPw(""); await acct.reload(); })}>New recovery codes</button>
                <button className={dangerBtn} onClick={() => run(async () => { await post("/api/v1/account/mfa/disable", { password: pw }); setPw(""); await acct.reload(); }, "Authenticator app is off.")}>Turn off</button>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div><div className="font-medium text-sm">Emailed codes</div><div className="text-xs text-slate-500">{a.emailOtpEnabled ? "On" : a.emailVerified ? "Off" : "Verify your email to turn this on"}</div></div>
            <button className={a.emailOtpEnabled ? secondaryBtn : primaryBtn} disabled={!a.emailVerified && !a.emailOtpEnabled}
              onClick={() => run(async () => { await post("/api/v1/account/mfa/email", { enabled: !a.emailOtpEnabled }); await acct.reload(); })}>
              {a.emailOtpEnabled ? "Turn off" : "Turn on"}
            </button>
          </div>
        </div>
      </Card>

      <Card title="Change password">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(async () => { await post("/api/v1/account/password", pwForm); setPwForm({ currentPassword: "", newPassword: "" }); await sessions.reload(); }, "Password changed. Other devices were signed out."); }}>
          <Field label="Current password"><input required type="password" autoComplete="current-password" className={inputCls} value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} /></Field>
          <Field label="New password" hint="At least 8 characters with a letter and a number."><input required type="password" autoComplete="new-password" className={inputCls} value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} /></Field>
          <button className={primaryBtn}>Change password</button>
        </form>
      </Card>

      <Card title="Active sessions">
        <ul className="divide-y divide-slate-100 text-sm">
          {sessions.data?.map((s) => (
            <li key={s.id} className="py-2 flex items-center justify-between gap-3">
              <span className="min-w-0"><span className="block truncate">{s.userAgent ?? "Unknown device"}{s.current && <span className="ml-2 text-xs font-bold text-blue-700">This device</span>}</span><span className="text-xs text-slate-500">{s.ip ?? "unknown IP"} · active {new Date(s.lastActiveAt).toLocaleString()}</span></span>
              {!s.current && <button className="text-red-600 hover:underline min-h-[44px]" onClick={() => run(async () => { await apiRequest(`/api/v1/account/sessions/${s.id}`, { method: "DELETE" }); await sessions.reload(); }, "Session revoked.")}>Revoke</button>}
            </li>
          ))}
        </ul>
        {(sessions.data?.length ?? 0) > 1 && <button className={`${secondaryBtn} mt-3`} onClick={() => run(async () => { await apiRequest("/api/v1/account/sessions", { method: "DELETE" }); await sessions.reload(); }, "Other sessions revoked.")}>Revoke all other sessions</button>}
      </Card>

      <Card title="API keys">
        <p className="text-sm text-slate-600 mb-3">Call the API with <code className="bg-slate-100 px-1 rounded">Authorization: Bearer &lt;key&gt;</code>. Keys need a verified email and stop working when revoked or when the account is deactivated.</p>
        {!a.emailVerified && <div className="mb-3"><Alert kind="info">Verify your email to create API keys.</Alert></div>}
        {newKey && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-sm font-semibold text-emerald-900">Copy your key now. It is shown once.</p>
            <code className="block break-all text-sm mt-2 bg-white border border-emerald-200 rounded-lg p-2">{newKey}</code>
            <button className={`${secondaryBtn} mt-3`} onClick={() => setNewKey(null)}>Done</button>
          </div>
        )}
        <form className="flex gap-2 mb-4" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await post("/api/v1/account/api-keys", { name: keyName }); setNewKey(r.key); setKeyName(""); await keys.reload(); }); }}>
          <input required aria-label="Key name" placeholder="Key name, e.g. CI" className={inputCls} value={keyName} onChange={(e) => setKeyName(e.target.value)} />
          <button className={primaryBtn} disabled={!a.emailVerified}>Create key</button>
        </form>
        <ul className="divide-y divide-slate-100 text-sm">
          {keys.data?.map((k) => (
            <li key={k.id} className="py-2 flex items-center justify-between gap-3">
              <span><span className="font-medium">{k.name}</span> <code className="text-xs text-slate-500">{k.prefix}…</code><span className="block text-xs text-slate-500">{k.revokedAt ? "Revoked" : k.lastUsedAt ? `Last used ${new Date(k.lastUsedAt).toLocaleString()}` : "Never used"}</span></span>
              {!k.revokedAt && <button className="text-red-600 hover:underline min-h-[44px]" onClick={() => run(async () => { await apiRequest(`/api/v1/account/api-keys/${k.id}`, { method: "DELETE" }); await keys.reload(); }, "Key revoked.")}>Revoke</button>}
            </li>
          ))}
          {keys.data?.length === 0 && <li className="py-2 text-slate-500">No keys yet.</li>}
        </ul>
      </Card>
    </div>
  );
}
