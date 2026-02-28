"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiRequest } from "@/lib/api-client";
import { AuthFrame } from "@/components/AuthFrame";
import { Alert, Field, errorMessage, inputCls, primaryBtn } from "@/components/ui";

function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiRequest("/api/v1/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password }) });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthFrame title="Choose a new password" subtitle="You will be signed out everywhere and asked to log in again.">
      {done ? (
        <div className="space-y-4">
          <Alert kind="success">Password updated. Log in with the new password.</Alert>
          <Link href="/login" className={`${primaryBtn} w-full`}>Go to log in</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          {!token && <Alert>This link is missing its token. Request a new reset link.</Alert>}
          {error && <Alert>{error} <Link href="/forgot-password" className="underline font-medium">Request a new link</Link></Alert>}
          <Field label="New password" hint="Minimum 8 characters with at least one letter and one number.">
            <input type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
          </Field>
          <button type="submit" disabled={loading || !token} className={`${primaryBtn} w-full`}>Update password</button>
        </form>
      )}
    </AuthFrame>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={null}><ResetForm /></Suspense>;
}
