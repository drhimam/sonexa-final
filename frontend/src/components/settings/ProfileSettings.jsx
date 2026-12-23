import { Info } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useSettings } from "@/lib/settings";
import { Panel, Field } from "./Panel";
import { AccountSyncNotice } from "./AccountSyncNotice";

export function ProfileSettings() {
  const { settings, update, accountSync } = useSettings();
  const p = settings.profile;
  const set = (k) => (e) => update("profile", { [k]: e.target.value });
  const initials = (p.name || "You").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  if (accountSync.status !== "ready") return <AccountSyncNotice accountSync={accountSync} blocking />;
  return (
    <>
      <AccountSyncNotice accountSync={accountSync} />
      <Panel title="Profile" description="Used to personalise documents (e.g. as the default author/owner)." testId="profile-panel">
        <div className="mb-6 flex min-w-0 items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-600 font-display text-lg font-bold text-white" data-testid="profile-avatar">{initials}</div>
          <div className="min-w-0 break-words">
            <div className="text-base font-semibold text-white" data-testid="profile-display-name">{p.name || "Your name"}</div>
            <div className="text-xs text-slate-500">{p.email || "you@company.com"}</div>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Full name"><Input value={p.name} onChange={set("name")} data-testid="profile-name-input" /></Field>
          <Field label="Email" hint="Your account email address.">
            <Input type="email" value={p.email} readOnly data-testid="profile-email-input" />
          </Field>
          <Field label="Company"><Input value={p.company} onChange={set("company")} data-testid="profile-company-input" /></Field>
          <Field label="Role"><Input value={p.role} onChange={set("role")} data-testid="profile-role-input" /></Field>
          <Field label="Time zone"><Input value={p.timezone} onChange={set("timezone")} data-testid="profile-timezone-input" /></Field>
        </div>
        <p className="mt-5 flex items-start gap-2 text-xs text-slate-500"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />Profile details sync securely with your account.</p>
      </Panel>
    </>
  );
}
