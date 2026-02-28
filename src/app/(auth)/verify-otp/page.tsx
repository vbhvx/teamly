"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/api-client";
import { AuthFrame } from "@/components/AuthFrame";
import { Alert, Field, errorMessage, inputCls, primaryBtn, secondaryBtn } from "@/components/ui";

type Method = "totp" | "email" | "recovery";
const LABEL: Record<Method, string> = { totp: "Authenticator app", email: "Emailed code", recovery: "Recovery code" };

export default function VerifyOtpPage() {
  const router = useRouter();
  const [state, setState] = useState<{ challenge: string; methods: Method[]; next: string } | null>(null);
  const [method, setMethod] = useState<Method>("totp");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("teamly_mfa");
      if (raw) {
        const parsed = JSON.parse(raw);
        setState(parsed);
        setMethod(parsed.methods?.[0] ?? "totp");
        return;
      }
    } catch { /* ignore */ }
    router.replace("/login");
  }, [router]);

  if (!state) return null;
  const methods = Array.from(new Set(state.methods));

  async function sendEmail() {
    setError(null);
    try {
      await apiRequest("/api/v1/auth/mfa/email", { method: "POST", body: JSON.stringify({ challenge: state!.challenge }) });
      setInfo("A six-digit code was sent to your email.");
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiRequest("/api/v1/auth/mfa/verify", {
        method: "POST",
        body: JSON.stringify({ challenge: state!.challenge, method, code }),
      });
      try { sessionStorage.removeItem("teamly_mfa"); } catch { /* ignore */ }
      router.push(state!.next);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthFrame title="Two-factor verification" subtitle="Enter a code to finish logging in.">
      <form onSubmit={submit} className="space-y-5">
        {error && <Alert>{error}</Alert>}
        {info && <Alert kind="info">{info}</Alert>}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Verification method">
          {methods.map((m) => (
            <button key={m} type="button" role="tab" aria-selected={method === m} onClick={() => { setMethod(m); setCode(""); setError(null); }}
              className={`px-3 py-2 min-h-[44px] rounded-lg text-sm font-medium border ${method === m ? "bg-blue-50 border-blue-300 text-blue-700" : "bg-white border-slate-200 text-slate-600"}`}>
              {LABEL[m]}
            </button>
          ))}
        </div>
        <Field label={method === "recovery" ? "Recovery code" : "6-digit code"}>
          <input value={code} onChange={(e) => setCode(e.target.value)} required autoComplete="one-time-code" inputMode={method === "recovery" ? "text" : "numeric"} className={inputCls} />
        </Field>
        {method === "email" && <button type="button" onClick={sendEmail} className={`${secondaryBtn} w-full`}>Email me a code</button>}
        <button type="submit" disabled={loading} className={`${primaryBtn} w-full`}>Verify and log in</button>
      </form>
      <p className="mt-6 text-center text-sm"><Link href="/login" className="font-medium text-blue-600 hover:text-blue-500">Start over</Link></p>
    </AuthFrame>
  );
}
