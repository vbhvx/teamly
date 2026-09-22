"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BookOpen, Code2, LogOut, UserCircle } from "lucide-react";
import { apiRequest, ClientApiError } from "@/lib/api-client";

interface MeResponse {
  data: {
    user: { id: string; name: string; email: string };
    workspaces: Array<{ workspaceId: string; workspaceName: string; role: string; joinedAt: string }>;
  };
}

const readableRole = (r: string) => r.charAt(0).toUpperCase() + r.slice(1);

export default function AccountSettingsPage() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse["data"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    apiRequest<MeResponse>("/api/v1/me")
      .then((res) => setMe(res.data))
      .catch((err) => {
        if (err instanceof ClientApiError && err.status === 401) router.push("/login");
        else setError("Your account could not load. Refresh the page to try again.");
      });
  }, [router]);

  async function handleLogout() {
    setSigningOut(true);
    await apiRequest("/api/v1/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push("/login");
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Account settings</h1>
            <p className="text-sm text-slate-500 mt-1">Your account and workspaces. Workspace members and roles are set in each workspace&apos;s settings.</p>
          </div>
          <Link href="/dashboard" className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900 border border-slate-200 bg-white rounded-lg px-3 py-2 min-h-[44px] shrink-0">
            <ArrowLeft className="w-4 h-4" /> Dashboard
          </Link>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        {!me && !error && <p className="text-sm text-slate-500">Loading your account…</p>}

        {me && (
          <>
            <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="font-semibold text-slate-900 flex items-center gap-2"><UserCircle className="w-5 h-5 text-slate-500" />Account</h2>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-sm">
                <div><dt className="text-slate-500">Name</dt><dd className="font-medium text-slate-900">{me.user.name}</dd></div>
                <div><dt className="text-slate-500">Email</dt><dd className="font-medium text-slate-900">{me.user.email}</dd></div>
              </dl>
            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="font-semibold text-slate-900">Your workspaces</h2>
              {me.workspaces.length === 0 ? (
                <p className="text-sm text-slate-500">You are not in any workspace yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {me.workspaces.map((w) => (
                    <li key={w.workspaceId} className="flex items-center justify-between py-2 gap-4">
                      <span className="text-slate-900">{w.workspaceName}</span>
                      <span className="flex items-center gap-4">
                        <span className="text-slate-500">{readableRole(w.role)}</span>
                        <Link href={`/workspaces/${w.workspaceId}/settings`} className="text-blue-600 hover:underline">Workspace settings</Link>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <a href="/guide" className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-blue-300 transition">
            <BookOpen className="w-5 h-5 text-slate-500" />
            <h3 className="font-semibold text-slate-900 mt-3">Help and support</h3>
            <p className="text-sm text-slate-500 mt-1">Read the docs, report a bug or contact the team.</p>
          </a>
          <Link href="/docs" className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-blue-300 transition">
            <Code2 className="w-5 h-5 text-slate-500" />
            <h3 className="font-semibold text-slate-900 mt-3">API reference</h3>
            <p className="text-sm text-slate-500 mt-1">Every endpoint, from the OpenAPI file.</p>
          </Link>
          <button type="button" onClick={handleLogout} disabled={signingOut} className="text-left bg-white rounded-2xl border border-slate-200 p-5 hover:border-red-300 transition disabled:opacity-60">
            <LogOut className="w-5 h-5 text-red-500" />
            <h3 className="font-semibold text-slate-900 mt-3">{signingOut ? "Signing out…" : "Sign out"}</h3>
            <p className="text-sm text-slate-500 mt-1">End this session on this device.</p>
          </button>
        </section>
      </div>
    </div>
  );
}
