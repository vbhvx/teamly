"use client";

import { useState } from "react";
import { Alert, Card, PageHeader, Spinner, useApi } from "@/components/ui";

interface Analytics {
  days: number;
  created: Array<{ day: string; n: number }>;
  completed: Array<{ day: string; n: number }>;
  overdue: number;
  workspaces: Array<{ id: string; name: string; total: number; done: number; blocked: number }>;
}

export default function AnalyticsPage() {
  const [days, setDays] = useState(14);
  const { data, error, loading } = useApi<Analytics>(`/api/v1/analytics?days=${days}`);
  const sum = (rows: Array<{ n: number }> = []) => rows.reduce((a, b) => a + b.n, 0);
  const max = Math.max(1, ...(data?.created ?? []).map((r) => r.n), ...(data?.completed ?? []).map((r) => r.n));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <PageHeader
        title="Analytics"
        subtitle="Task throughput across your workspaces."
        actions={
          <div role="group" aria-label="Time range" className="flex gap-1 bg-white border border-slate-200 rounded-xl p-1">
            {[7, 14, 30, 90].map((d) => (
              <button key={d} onClick={() => setDays(d)} aria-pressed={days === d}
                className={`px-3 py-2 min-h-[40px] rounded-lg text-sm font-medium ${days === d ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}>{d}d</button>
            ))}
          </div>
        }
      />
      {error && <Alert>{error}</Alert>}
      {loading && !data && <Spinner />}
      {data && (
        <>
          <div className="grid grid-cols-3 gap-4">
            <Card><div className="text-xs font-semibold text-slate-500">Created</div><div className="text-2xl font-extrabold">{sum(data.created)}</div></Card>
            <Card><div className="text-xs font-semibold text-emerald-600">Completed</div><div className="text-2xl font-extrabold">{sum(data.completed)}</div></Card>
            <Card><div className="text-xs font-semibold text-red-600">Overdue now</div><div className="text-2xl font-extrabold">{data.overdue}</div></Card>
          </div>
          <Card title={`Per day, last ${data.days} days`}>
            {data.created.length + data.completed.length === 0 ? (
              <p className="text-sm text-slate-500">No tasks created or completed in this period.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {Array.from(new Set([...data.created, ...data.completed].map((r) => r.day))).sort().map((day) => {
                  const c = data.created.find((r) => r.day === day)?.n ?? 0;
                  const d = data.completed.find((r) => r.day === day)?.n ?? 0;
                  return (
                    <li key={day} className="flex items-center gap-3">
                      <span className="w-20 text-slate-500 shrink-0">{day}</span>
                      <span className="flex-1 space-y-1">
                        <span className="block h-2 rounded bg-blue-500" style={{ width: `${(c / max) * 100}%` }} title={`${c} created`} />
                        <span className="block h-2 rounded bg-emerald-500" style={{ width: `${(d / max) * 100}%` }} title={`${d} completed`} />
                      </span>
                      <span className="w-16 text-right text-slate-600 shrink-0">{c} / {d}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-3 text-xs text-slate-500"><span className="inline-block h-2 w-2 rounded bg-blue-500 mr-1" />Created <span className="inline-block h-2 w-2 rounded bg-emerald-500 ml-3 mr-1" />Completed (done tasks by last update)</p>
          </Card>
          <Card title="By workspace">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-500"><th className="py-1 font-medium">Workspace</th><th className="font-medium">Tasks</th><th className="font-medium">Done</th><th className="font-medium">Blocked</th></tr></thead>
              <tbody>{data.workspaces.map((w) => <tr key={w.id} className="border-t border-slate-100"><td className="py-2">{w.name}</td><td>{w.total}</td><td>{w.done}</td><td>{w.blocked}</td></tr>)}</tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
