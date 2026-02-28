"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { apiRequest, ClientApiError } from "@/lib/api-client";
import { safeNext } from "@/lib/paths";
import { AuthFrame } from "@/components/AuthFrame";
import { Alert, Field, inputCls, primaryBtn, secondaryBtn } from "@/components/ui";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deactivated, setDeactivated] = useState(false);

  async function submit(reactivate = false) {
    setError(null);
    if (!email || !password) {
      setError("Please provide both email and password.");
      return;
    }
    try {
      setLoading(true);
      const res = await apiRequest<{ mfaRequired?: boolean; challenge?: string; methods?: string[]; user?: { onboarded: boolean } }>(
        "/api/v1/auth/login",
        { method: "POST", body: JSON.stringify({ email, password, ...(reactivate ? { reactivate: true } : {}) }) }
      );
      if (res.mfaRequired && res.challenge) {
        try {
          sessionStorage.setItem("teamly_mfa", JSON.stringify({ challenge: res.challenge, methods: res.methods, next }));
        } catch {
          /* storage blocked: the OTP page will ask the user to log in again */
        }
        router.push("/verify-otp");
        return;
      }
      router.push(res.user && !res.user.onboarded ? "/onboarding" : next);
      router.refresh();
    } catch (err) {
      if (err instanceof ClientApiError && err.details?.some((d) => d.code === "ACCOUNT_DEACTIVATED")) {
        setDeactivated(true);
        setError("This account is deactivated. Your data is kept; you can reactivate it and log in.");
      } else {
        setError(err instanceof ClientApiError ? err.message : "Invalid email or password.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthFrame
      title="Sign in to your account"
      subtitle={<>Don&apos;t have an account yet? <Link href="/register" className="font-semibold text-blue-600 hover:text-blue-500">Create account</Link></>}
    >
      {error && <div className="mb-6"><Alert>{error}</Alert></div>}
      <form onSubmit={(e) => { e.preventDefault(); submit(false); }} className="space-y-5">
        <Field label="Email Address">
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" className={inputCls} />
        </Field>
        <Field label="Password">
          <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className={inputCls} />
        </Field>
        <div className="flex justify-end -mt-2">
          <Link href="/forgot-password" className="text-sm font-medium text-blue-600 hover:text-blue-500">Forgot password?</Link>
        </div>
        <button type="submit" disabled={loading} className={`${primaryBtn} w-full`}>
          {loading ? <><Loader2 className="h-4 w-4 animate-spin" />Signing in...</> : <>Sign In<ArrowRight className="h-4 w-4" /></>}
        </button>
        {deactivated && (
          <button type="button" disabled={loading} onClick={() => submit(true)} className={`${secondaryBtn} w-full`}>
            Reactivate and log in
          </button>
        )}
      </form>
    </AuthFrame>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
