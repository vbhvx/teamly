"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { apiRequest, ClientApiError } from "@/lib/api-client";
import { AuthFrame } from "@/components/AuthFrame";
import { Alert, Field, inputCls, primaryBtn } from "@/components/ui";
import { PLANS, formatPrice, isPlanKey } from "@/server/plans";

function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const planParam = params.get("plan");
  const plan = isPlanKey(planParam) ? PLANS[planParam] : null;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    if (!name.trim()) return setFieldErrors({ name: "Name is required" });
    if (!email.trim() || !email.includes("@")) return setFieldErrors({ email: "Valid email is required" });
    if (password.length < 8) return setFieldErrors({ password: "Password must be at least 8 characters" });

    try {
      setLoading(true);
      await apiRequest("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password, ...(plan ? { plan: plan.key } : {}) }),
      });
      router.push("/onboarding");
      router.refresh();
    } catch (err) {
      if (err instanceof ClientApiError) {
        const map: Record<string, string> = {};
        err.details?.forEach((d) => { if (d.field) map[d.field] = d.message || "Invalid value"; });
        setFieldErrors(map);
        setError(err.message);
      } else {
        setError("An unexpected error occurred. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame
      title="Create your account"
      subtitle={<>Already have an account? <Link href="/login" className="font-semibold text-blue-600 hover:text-blue-500">Sign in</Link></>}
    >
      {plan && (
        <div className="mb-6">
          <Alert kind="info">
            You chose the <strong>{plan.name}</strong> plan ({formatPrice(plan.priceCents)} a month).
            {plan.priceCents > 0 && " Billing is simulated: nothing is charged."}
          </Alert>
        </div>
      )}
      {error && <div className="mb-6"><Alert>{error}</Alert></div>}
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <Field label="Full Name">
          <input type="text" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Jane Smith" className={inputCls} />
          {fieldErrors.name && <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>}
        </Field>
        <Field label="Work email">
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jane@example.com" className={inputCls} />
          {fieldErrors.email && <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>}
        </Field>
        <Field label="Password" hint="Minimum 8 characters with at least one letter and one number.">
          <input type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
          {fieldErrors.password && <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>}
        </Field>
        <button type="submit" disabled={loading} className={`${primaryBtn} w-full`}>
          {loading ? <><Loader2 className="h-4 w-4 animate-spin" />Creating account...</> : <>Create Account<ArrowRight className="h-4 w-4" /></>}
        </button>
      </form>
    </AuthFrame>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  );
}
