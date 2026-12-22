import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSettings } from "@/lib/settings";
import { Panel } from "./Panel";

const PLANS = [
  { id: "free", name: "Free", price: "$0", per: "forever", features: ["Unlimited local sessions", "Mic, system audio, upload & URL", "Bring your own AI provider", "5 built-in templates", "Manual backup & cloud sync"] },
  { id: "pro", name: "Pro", price: "$12", per: "per month", features: ["Everything in Free", "Unlimited custom templates", "Scheduled cloud backups", "Priority relay bandwidth", "Desktop app (coming soon)"], highlight: true },
  { id: "business", name: "Business", price: "$29", per: "per user / month", features: ["Everything in Pro", "Shared team folders", "Central provider policies", "Admin & invoicing", "Priority support"] },
];

export function BillingSettings() {
  const { settings } = useSettings();
  const current = settings.billing.plan;
  return (
    <>
      <Panel title="Plan & billing" description="Your current plan and payment method." testId="billing-panel"
        right={<span className="rounded-full bg-indigo-500/15 px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-indigo-300" data-testid="current-plan-badge">{current} plan</span>}
      >
        <div className="grid gap-4 lg:grid-cols-3">
          {PLANS.map((p) => (
            <div key={p.id} className={`flex flex-col rounded-xl border p-5 ${p.highlight ? "border-indigo-500/60 bg-indigo-500/5" : "border-[#2E3548] bg-[#0B0D12]"}`} data-testid={`plan-card-${p.id}`}>
              <div className="font-display text-base font-semibold text-white">{p.name}</div>
              <div className="mt-2 flex items-baseline gap-1"><span className="font-display text-3xl font-extrabold text-white">{p.price}</span><span className="text-xs text-slate-500">{p.per}</span></div>
              <ul className="mt-4 flex-1 space-y-2">
                {p.features.map((f) => <li key={f} className="flex items-start gap-2 text-xs text-slate-300"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />{f}</li>)}
              </ul>
              {p.id === current ? (
                <Button disabled variant="secondary" className="mt-5" data-testid={`plan-current-${p.id}`}>Current plan</Button>
              ) : (
                <Button disabled className="mt-5 bg-[#FFC439] font-semibold text-slate-900 hover:bg-[#f2b72f]" data-testid={`plan-upgrade-${p.id}`}>Upgrade with PayPal · soon</Button>
              )}
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Payment method" description="PayPal checkout will be enabled together with account sign-in." testId="payment-method-panel">
        <div className="rounded-lg border border-dashed border-[#2E3548] px-4 py-6 text-center text-sm text-slate-500">No payment method on file</div>
      </Panel>
      <Panel title="Invoices" testId="invoices-panel">
        <div className="text-sm text-slate-500" data-testid="invoices-empty">No invoices yet.</div>
      </Panel>
    </>
  );
}
