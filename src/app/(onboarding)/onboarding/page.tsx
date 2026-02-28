"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { AuthFrame } from "@/components/AuthFrame";
import { Alert, Field, errorMessage, inputCls, primaryBtn, secondaryBtn, Spinner } from "@/components/ui";

interface Account {
  name: string; organization: string | null; jobRole: string | null; primaryUse: string | null; theme: string;
  notificationPrefs: { assigned: boolean; invitations: boolean; digest: boolean }; onboardingStep: number;
}
interface Template { key: string; name: string; description: string }
interface Checklist { key: string; label: string; done: boolean; href: string }

const STEPS = ["Profile", "Preferences", "Workspace", "Launch checklist"];

export default function OnboardingPage() {
  const router = useRouter();
  const [acct, setAcct] = useState<Account | null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checklist, setChecklist] = useState<Checklist[]>([]);
  const [form, setForm] = useState({
    name: "", organization: "", jobRole: "", primaryUse: "engineering", theme: "light",
    assigned: true, invitations: true, digest: false, workspaceName: "", template: "",
  });

  useEffect(() => {
    apiRequest<Account>("/api/v1/account").then((a) => {
      setAcct(a);
      setStep(Math.min(a.onboardingStep, 4));
      setForm((f) => ({
        ...f, name: a.name, organization: a.organization ?? "", jobRole: a.jobRole ?? "",
        primaryUse: a.primaryUse ?? "engineering", theme: a.theme,
        assigned: a.notificationPrefs.assigned, invitations: a.notificationPrefs.invitations, digest: a.notificationPrefs.digest,
      }));
    }).catch(() => router.push("/login"));
    apiRequest<Template[]>("/api/v1/templates").then(setTemplates).catch(() => undefined);
  }, [router]);

  useEffect(() => {
    if (step === 4) apiRequest<{ checklist: Checklist[] }>("/api/v1/account/onboarding").then((r) => setChecklist(r.checklist)).catch(() => undefined);
  }, [step]);

  async function save(body: Record<string, unknown>) {
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ onboardingStep: number }>("/api/v1/account/onboarding", { method: "PATCH", body: JSON.stringify(body) });
      setStep(Math.min(res.onboardingStep, 4));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setError(null);
    setBusy(true);
    try {
      await apiRequest("/api/v1/account/onboarding", { method: "POST" });
      router.push("/dashboard");
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  if (!acct) return <AuthFrame title="Setting up"><Spinner /></AuthFrame>;
  const set = (k: string, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <AuthFrame title="Set up your account" subtitle={`Step ${step} of 4: ${STEPS[step - 1]}`}>
      <ol className="flex gap-1.5 mb-6" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className={`h-1.5 flex-1 rounded-full ${i + 1 <= step ? "bg-blue-600" : "bg-slate-200"}`} aria-label={`${s}${i + 1 <= step ? " (open)" : ""}`} />
        ))}
      </ol>
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}

      {step === 1 && (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save({ step: 1, name: form.name, organization: form.organization || undefined, jobRole: form.jobRole || undefined }); }}>
          <Field label="Your name"><input required className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} /></Field>
          <Field label="Organization"><input className={inputCls} value={form.organization} onChange={(e) => set("organization", e.target.value)} placeholder="Acme Inc." /></Field>
          <Field label="Your role"><input className={inputCls} value={form.jobRole} onChange={(e) => set("jobRole", e.target.value)} placeholder="Engineering manager" /></Field>
          <button disabled={busy} className={`${primaryBtn} w-full`}>Continue</button>
        </form>
      )}

      {step === 2 && (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save({ step: 2, primaryUse: form.primaryUse, theme: form.theme, notificationPrefs: { assigned: form.assigned, invitations: form.invitations, digest: form.digest } }); }}>
          <Field label="What will your team mostly work on?">
            <select className={inputCls} value={form.primaryUse} onChange={(e) => set("primaryUse", e.target.value)}>
              {["engineering", "product", "marketing", "operations", "other"].map((o) => <option key={o} value={o}>{o[0].toUpperCase() + o.slice(1)}</option>)}
            </select>
          </Field>
          <Field label="Theme">
            <select className={inputCls} value={form.theme} onChange={(e) => set("theme", e.target.value)}>
              <option value="light">Light</option><option value="dark">Dark</option><option value="system">Match system</option>
            </select>
          </Field>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700 mb-1">Email notifications</legend>
            {([["assigned", "A task is assigned to me"], ["invitations", "I am invited to a workspace"], ["digest", "Weekly digest"]] as const).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2 text-sm min-h-[32px]">
                <input type="checkbox" checked={form[k]} onChange={(e) => set(k, e.target.checked)} /> {label}
              </label>
            ))}
          </fieldset>
          <div className="flex gap-3"><button type="button" onClick={() => setStep(1)} className={secondaryBtn}>Back</button><button disabled={busy} className={`${primaryBtn} flex-1`}>Continue</button></div>
        </form>
      )}

      {step === 3 && (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save({ step: 3, workspaceName: form.workspaceName, template: form.template || null }); }}>
          <Field label="Workspace name" hint="Your first workspace holds your team's tasks and members."><input required minLength={2} className={inputCls} value={form.workspaceName} onChange={(e) => set("workspaceName", e.target.value)} placeholder="Core Engineering" /></Field>
          <Field label="Start from">
            <select className={inputCls} value={form.template} onChange={(e) => set("template", e.target.value)}>
              <option value="">Blank workspace</option>
              {templates.map((t) => <option key={t.key} value={t.key}>{t.name}: {t.description}</option>)}
            </select>
          </Field>
          <div className="flex gap-3"><button type="button" onClick={() => setStep(2)} className={secondaryBtn}>Back</button><button disabled={busy} className={`${primaryBtn} flex-1`}>Create workspace</button></div>
        </form>
      )}

      {step === 4 && (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Your launch checklist. You can finish the rest from the dashboard any time.</p>
          <ul className="space-y-2">
            {checklist.map((c) => (
              <li key={c.key} className="flex items-center gap-2 text-sm">
                {c.done ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Circle className="h-4 w-4 text-slate-300" />}
                <span className={c.done ? "text-slate-400 line-through" : "text-slate-800"}>{c.label}</span>
              </li>
            ))}
          </ul>
          <button onClick={finish} disabled={busy} className={`${primaryBtn} w-full`}>Finish onboarding</button>
        </div>
      )}
    </AuthFrame>
  );
}
