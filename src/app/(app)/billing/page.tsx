"use client";

import { useState } from "react";
import { apiRequest } from "@/lib/api-client";
import { PLANS, PLAN_ORDER, formatPrice, type PlanKey } from "@/server/plans";
import { Alert, Card, Field, Meter, PageHeader, Spinner, errorMessage, inputCls, primaryBtn, secondaryBtn, useApi } from "@/components/ui";

interface Billing {
  plan: PlanKey; cancelAtPeriodEnd: boolean; currentPeriodEnd: string | null;
  cards: Array<{ id: string; brand: string; last4: string; expMonth: number; expYear: number; isDefault: boolean }>;
  invoices: Array<{ id: string; number: string; description: string; amountCents: number; status: string; createdAt: string }>;
  usage: { workspaces: number; members: number; tasks: number; apiKeys: number };
  limits: { workspaces: number | null; members: number | null; tasks: number | null; apiKeys: number | null };
}

export default function BillingPage() {
  const { data, loading, setData, reload } = useApi<Billing>("/api/v1/billing");
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [card, setCard] = useState({ number: "", exp: "", cvc: "" });

  async function act(path: string, body?: unknown, success?: string) {
    setMsg(null);
    try {
      setData(await apiRequest<Billing>(path, { method: path.includes("/cards/") && body === "delete" ? "DELETE" : "POST", ...(body && body !== "delete" ? { body: JSON.stringify(body) } : {}) }));
      if (success) setMsg({ kind: "success", text: success });
    } catch (e) { setMsg({ kind: "error", text: errorMessage(e) }); }
  }

  async function addCard(e: React.FormEvent) {
    e.preventDefault();
    const [m, y] = card.exp.split("/").map((x) => parseInt(x.trim(), 10));
    const year = y < 100 ? 2000 + y : y;
    await act("/api/v1/billing/cards", { number: card.number, expMonth: m, expYear: year, cvc: card.cvc }, "Card added (simulated).");
    setCard({ number: "", exp: "", cvc: "" });
  }

  if (loading || !data) return <div className="p-8"><Spinner /></div>;
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <PageHeader title="Billing and subscription" subtitle="Billing is simulated: no card is charged and no money moves." />
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {PLAN_ORDER.map((k) => {
          const p = PLANS[k];
          const current = data.plan === k;
          return (
            <Card key={k} className={current ? "ring-2 ring-blue-600" : ""}>
              <div className="flex items-baseline justify-between"><h2 className="font-bold text-slate-900">{p.name}</h2>{current && <span className="text-xs font-bold text-blue-700 bg-blue-50 rounded-full px-2 py-0.5">Current</span>}</div>
              <div className="text-2xl font-extrabold mt-1">{formatPrice(p.priceCents)}<span className="text-sm font-normal text-slate-500"> / month</span></div>
              <ul className="mt-3 text-sm text-slate-600 space-y-1 list-disc pl-5">{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
              {!current && <button onClick={() => act("/api/v1/billing/plan", { plan: k }, `Switched to ${p.name} (simulated).`)} className={`${PLAN_ORDER.indexOf(k) > PLAN_ORDER.indexOf(data.plan) ? primaryBtn : secondaryBtn} w-full mt-4`}>{PLAN_ORDER.indexOf(k) > PLAN_ORDER.indexOf(data.plan) ? "Upgrade" : "Downgrade"} to {p.name}</button>}
            </Card>
          );
        })}
      </div>

      {data.plan !== "free" && (
        <Card title="Subscription">
          <p className="text-sm text-slate-600">
            {data.cancelAtPeriodEnd
              ? <>Ends on {data.currentPeriodEnd ? new Date(data.currentPeriodEnd).toLocaleDateString() : "the period end"}, then moves to Free.</>
              : <>Renews on {data.currentPeriodEnd ? new Date(data.currentPeriodEnd).toLocaleDateString() : "the period end"}.</>}
          </p>
          <div className="mt-3">
            {data.cancelAtPeriodEnd
              ? <button className={primaryBtn} onClick={() => act("/api/v1/billing/resume", {}, "Plan resumed.")}>Resume plan</button>
              : <button className={secondaryBtn} onClick={() => act("/api/v1/billing/cancel", {}, "Plan will end at the period end.")}>Cancel at period end</button>}
          </div>
        </Card>
      )}

      <Card title="Usage">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Meter label="Workspaces" used={data.usage.workspaces} max={data.limits.workspaces} />
          <Meter label="Members (largest workspace)" used={data.usage.members} max={data.limits.members} />
          <Meter label="Tasks (largest workspace)" used={data.usage.tasks} max={data.limits.tasks} />
          <Meter label="API keys" used={data.usage.apiKeys} max={data.limits.apiKeys} />
        </div>
      </Card>

      <Card title="Payment cards (simulated)">
        <ul className="divide-y divide-slate-100 text-sm mb-4">
          {data.cards.length === 0 && <li className="py-2 text-slate-500">No card on file.</li>}
          {data.cards.map((c) => (
            <li key={c.id} className="py-2 flex items-center justify-between">
              <span>{c.brand} ending {c.last4} · expires {String(c.expMonth).padStart(2, "0")}/{c.expYear}{c.isDefault && <span className="ml-2 text-xs text-slate-500">default</span>}</span>
              <button className="text-sm text-red-600 hover:underline min-h-[44px]" onClick={() => act(`/api/v1/billing/cards/${c.id}`, "delete", "Card removed.")}>Remove</button>
            </li>
          ))}
        </ul>
        <form onSubmit={addCard} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div className="sm:col-span-2"><Field label="Card number" hint="Use 4242 4242 4242 4242. Nothing is charged."><input required inputMode="numeric" autoComplete="off" className={inputCls} value={card.number} onChange={(e) => setCard({ ...card, number: e.target.value })} /></Field></div>
          <Field label="Expiry (MM/YY)"><input required placeholder="12/30" className={inputCls} value={card.exp} onChange={(e) => setCard({ ...card, exp: e.target.value })} /></Field>
          <Field label="CVC"><input required inputMode="numeric" autoComplete="off" className={inputCls} value={card.cvc} onChange={(e) => setCard({ ...card, cvc: e.target.value })} /></Field>
          <button className={primaryBtn}>Add card</button>
        </form>
      </Card>

      <Card title="Invoices (simulated)">
        {data.invoices.length === 0 ? <p className="text-sm text-slate-500">No invoices yet.</p> : (
          <table className="w-full text-sm"><tbody>
            {data.invoices.map((i) => <tr key={i.id} className="border-t border-slate-100 first:border-0"><td className="py-2">{i.number}</td><td>{i.description}</td><td>{formatPrice(i.amountCents)}</td><td className="text-slate-500">{new Date(i.createdAt).toLocaleDateString()}</td><td className="capitalize">{i.status}</td></tr>)}
          </tbody></table>
        )}
      </Card>
      <button onClick={reload} className="sr-only">Refresh</button>
    </div>
  );
}
