import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Panel } from "./Panel";

const PAYPAL_EMAIL = "rifa.numis@gmail.com";
const FEATURES = [
  "All recording and media import options",
  "All built-in and custom templates",
  "Bring your own AI provider",
  "Local export/import and cloud sync",
];

export function BillingSettings() {
  const copyDonationEmail = async () => {
    try {
      await navigator.clipboard.writeText(PAYPAL_EMAIL);
      toast.success("PayPal email copied");
    } catch (error) {
      toast.error(`Could not copy PayPal email: ${error.message}`);
    }
  };

  return (
    <>
      <Panel
        title="Plan & billing"
        description="Sonexa is free for everyone. All current features are included; no paid tiers, subscriptions, or feature locks."
        testId="billing-panel"
        right={<span className="rounded-full bg-emerald-500/15 px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-emerald-300" data-testid="current-plan-badge">Free forever</span>}
      >
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 sm:p-5" data-testid="plan-card-free">
          <div className="font-display text-base font-semibold text-white">Free for everyone</div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="font-display text-3xl font-extrabold text-white">$0</span>
            <span className="text-xs text-slate-500">forever</span>
          </div>
          <ul className="mt-4 space-y-2">
            {FEATURES.map((feature) => (
              <li key={feature} className="flex items-start gap-2 text-xs text-slate-300">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                {feature}
              </li>
            ))}
          </ul>
        </div>
      </Panel>

      <Panel title="Support Sonexa" description="Donations are completely optional and help support the project." testId="donations-panel">
        <div className="flex flex-col gap-4 rounded-lg border border-[#2E3548] bg-[#0B0D12] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 break-words text-sm text-slate-300">
            To donate, send any amount through PayPal to{" "}
            <span className="break-all font-mono text-indigo-300" data-testid="paypal-donation-email">{PAYPAL_EMAIL}</span>
          </div>
          <Button variant="outline" onClick={copyDonationEmail} data-testid="copy-donation-email">
            <Copy />
            Copy PayPal email
          </Button>
        </div>
      </Panel>
    </>
  );
}
