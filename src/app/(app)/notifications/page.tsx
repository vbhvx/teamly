"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/api-client";
import { Alert, Card, PageHeader, Spinner, secondaryBtn, useApi } from "@/components/ui";

interface Item { id: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string }

export default function NotificationsPage() {
  const router = useRouter();
  const { data, error, loading, reload } = useApi<{ items: Item[]; unread: number }>("/api/v1/notifications");

  async function markAll() {
    await apiRequest("/api/v1/notifications", { method: "PATCH" });
    await reload();
    router.refresh();
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
      <PageHeader title="Notifications" subtitle="Alerts about your account and workspaces."
        actions={<button onClick={markAll} disabled={!data?.unread} className={secondaryBtn}>Mark all read</button>} />
      {error && <Alert>{error}</Alert>}
      {loading && <Spinner />}
      {data && (
        <Card>
          {data.items.length === 0 ? <p className="text-sm text-slate-500">You are all caught up.</p> : (
            <ul className="divide-y divide-slate-100">
              {data.items.map((n) => (
                <li key={n.id} className="py-3 flex items-start gap-3">
                  <span className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${n.readAt ? "bg-slate-200" : "bg-blue-600"}`} aria-label={n.readAt ? "Read" : "Unread"} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-slate-900">{n.link ? <Link href={n.link} className="hover:underline">{n.title}</Link> : n.title}</div>
                    {n.body && <div className="text-sm text-slate-600">{n.body}</div>}
                    <div className="text-xs text-slate-400 mt-0.5">{new Date(n.createdAt).toLocaleString()}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
