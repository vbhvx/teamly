"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiRequest } from "@/lib/api-client";
import { AuthFrame } from "@/components/AuthFrame";
import { Alert, Spinner, errorMessage, primaryBtn } from "@/components/ui";

function Verify() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<"working" | "ok" | "failed">("working");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) { setState("failed"); setMessage("This link is missing its token."); return; }
    apiRequest("/api/v1/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) })
      .then(() => setState("ok"))
      .catch((e) => { setState("failed"); setMessage(errorMessage(e)); });
  }, [token]);

  return (
    <AuthFrame title="Email verification">
      {state === "working" && <Spinner label="Verifying your email..." />}
      {state === "ok" && (
        <div className="space-y-4">
          <Alert kind="success">Your email is verified. You can now create API keys and use emailed codes.</Alert>
          <Link href="/dashboard" className={`${primaryBtn} w-full`}>Continue to Teamly</Link>
        </div>
      )}
      {state === "failed" && (
        <div className="space-y-4">
          <Alert>{message} Log in and use &quot;Resend verification email&quot; at the top of the app.</Alert>
          <Link href="/login" className={`${primaryBtn} w-full`}>Log in</Link>
        </div>
      )}
    </AuthFrame>
  );
}

export default function VerifyEmailPage() {
  return <Suspense fallback={null}><Verify /></Suspense>;
}
