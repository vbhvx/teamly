"use client";

import { useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/lib/api-client";
import { AuthFrame } from "@/components/AuthFrame";
import { Alert, Field, errorMessage, inputCls, primaryBtn } from "@/components/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiRequest("/api/v1/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthFrame title="Reset your password" subtitle="Enter your email and we will send a reset link.">
      {sent ? (
        <Alert kind="success">If that email has an account, a reset link is on its way. The link works once and expires in an hour.</Alert>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          {error && <Alert>{error}</Alert>}
          <Field label="Email Address">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          </Field>
          <button type="submit" disabled={loading} className={`${primaryBtn} w-full`}>Send reset link</button>
        </form>
      )}
      <p className="mt-6 text-center text-sm"><Link href="/login" className="font-medium text-blue-600 hover:text-blue-500">Back to log in</Link></p>
    </AuthFrame>
  );
}
