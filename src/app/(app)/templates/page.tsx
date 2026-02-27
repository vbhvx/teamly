"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutTemplate } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { Alert, Card, PageHeader, Spinner, errorMessage, inputCls, primaryBtn, useApi } from "@/components/ui";

interface Template { key: string; name: string; description: string; tasks: string[] }

export default function TemplatesPage() {
  const router = useRouter();
  const { data, error, loading } = useApi<Template[]>("/api/v1/templates");
  const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function use(key: string) {
    setErr(null);
    setBusy(true);
    try {
      const ws = await apiRequest<{ id: string }>("/api/v1/workspaces", { method: "POST", body: JSON.stringify({ name, template: key }) });
      router.push(`/workspaces/${ws.id}`);
    } catch (e) {
      setErr(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <PageHeader title="Templates" subtitle="Start a workspace from a ready-made set of tasks. You can change everything afterwards." />
      {loading && <Spinner />}
      {error && <Alert>{error}</Alert>}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {data?.map((t) => (
          <Card key={t.key} title={t.name} icon={<LayoutTemplate className="h-5 w-5 text-blue-600" />}>
            <p className="text-sm text-slate-600">{t.description}</p>
            <ul className="mt-3 text-sm text-slate-500 list-disc pl-5 space-y-1">{t.tasks.map((x) => <li key={x}>{x}</li>)}</ul>
            {open === t.key ? (
              <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); use(t.key); }}>
                {err && <Alert>{err}</Alert>}
                <input required minLength={2} autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Workspace name" className={inputCls} aria-label="Workspace name" />
                <button disabled={busy} className={`${primaryBtn} w-full`}>Create workspace</button>
              </form>
            ) : (
              <button onClick={() => { setOpen(t.key); setErr(null); }} className={`${primaryBtn} w-full mt-4`}>Use template</button>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
