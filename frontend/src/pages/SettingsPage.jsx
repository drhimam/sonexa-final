import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Cpu, HardDrive, Cloud, User, CreditCard, SlidersHorizontal, Wand2 } from "lucide-react";
import { PageHeader } from "@/components/common/Bits";
import { TemplatesSettings } from "@/components/settings/TemplatesSettings";
import { ProvidersSettings } from "@/components/settings/ProvidersSettings";
import { StorageSettings } from "@/components/settings/StorageSettings";
import { CloudSettings } from "@/components/settings/CloudSettings";
import { ProfileSettings } from "@/components/settings/ProfileSettings";
import { BillingSettings } from "@/components/settings/BillingSettings";
import { PreferencesSettings } from "@/components/settings/PreferencesSettings";

const TABS = [
  { id: "providers", label: "AI & transcription", icon: Cpu, C: ProvidersSettings },
  { id: "templates", label: "Templates", icon: Wand2, C: TemplatesSettings },
  { id: "storage", label: "Local storage", icon: HardDrive, C: StorageSettings },
  { id: "cloud", label: "Cloud sync", icon: Cloud, C: CloudSettings },
  { id: "preferences", label: "Preferences", icon: SlidersHorizontal, C: PreferencesSettings },
  { id: "profile", label: "Profile", icon: User, C: ProfileSettings },
  { id: "billing", label: "Plan & billing", icon: CreditCard, C: BillingSettings },
];

export function SettingsPopupContent({ initialTab = "providers" }) {
  const [tab, setTab] = useState(initialTab);
  const active = TABS.find((t) => t.id === tab) || TABS[0];
  const C = active.C;

  return (
    <div className="grid min-w-0 gap-4 sm:gap-6 md:grid-cols-[200px_minmax(0,1fr)]" data-testid="settings-popup-content">
      <nav className="flex min-w-0 gap-1 overflow-x-auto md:flex-col" aria-label="Settings sections" data-testid="settings-popup-nav">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            data-testid={`settings-popup-tab-${id}`}
            aria-current={active.id === id ? "page" : undefined}
            className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors ${active.id === id ? "bg-[#1A1E2B] text-white" : "text-slate-400 hover:bg-[#12151E] hover:text-slate-200"}`}
          >
            <Icon className="h-4 w-4" />{label}
          </button>
        ))}
      </nav>
      <div className="min-w-0 space-y-6" key={active.id}><C /></div>
    </div>
  );
}

export default function SettingsPage() {
  const { tab = "providers" } = useParams();
  const navigate = useNavigate();
  const active = TABS.find((t) => t.id === tab) || TABS[0];
  const C = active.C;
  return (
    <div className="mx-auto min-w-0 max-w-6xl px-4 py-6 sm:px-6 sm:py-10 lg:px-10" data-testid="settings-page">
      <PageHeader eyebrow="Settings" title="Control room" subtitle="Bring your own AI, decide where data lives, and tune Sonexa to how you work." />
      <div className="mt-6 grid min-w-0 gap-4 sm:mt-8 sm:gap-8 md:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="flex min-w-0 gap-1 overflow-x-auto md:flex-col" data-testid="settings-nav">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => navigate(`/app/settings/${id}`)} data-testid={`settings-tab-${id}`} className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors ${active.id === id ? "bg-[#1A1E2B] text-white" : "text-slate-400 hover:bg-[#12151E] hover:text-slate-200"}`}>
              <Icon className="h-4 w-4" />{label}
            </button>
          ))}
        </nav>
        <div className="fade-up min-w-0 space-y-6" key={active.id}><C /></div>
      </div>
    </div>
  );
}
