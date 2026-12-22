import { Link } from "react-router-dom";
import {
  ArrowRight,
  AudioLines,
  Cloud,
  Download,
  FileAudio2,
  FileText,
  FolderTree,
  HardDrive,
  Headphones,
  KeyRound,
  Search,
  ShieldCheck,
  Sparkles,
  Youtube,
} from "lucide-react";
import { SiteFooter } from "@/components/layout/SiteFooter";

const features = [
  {
    icon: Headphones,
    title: "Capture or import audio",
    text: "Record from your microphone or system audio, upload local audio and video, import from Google Drive or OneDrive, or use a direct media link.",
  },
  {
    icon: Youtube,
    title: "Transcribe your way",
    text: "Use your own OpenAI, Groq, Deepgram, YouTube transcript, or compatible local provider. Review timestamps, edit transcript segments, and play audio alongside the text.",
  },
  {
    icon: FileText,
    title: "Turn recordings into documents",
    text: "Generate notes with built-in or custom templates, ask questions in the session chat, and save useful answers and documents for later.",
  },
  {
    icon: FolderTree,
    title: "Keep work organized",
    text: "Group sessions into folders, search titles and transcript text, sort sessions, and jump from search results to a matching transcript time or saved document.",
  },
  {
    icon: Download,
    title: "Keep a portable backup",
    text: "Export or restore a local backup containing your folders, sessions, documents, templates, settings, and optional media. Cloud sync to Google Drive, OneDrive, or WebDAV is available if you choose it.",
  },
  {
    icon: ShieldCheck,
    title: "Local-first by design",
    text: "Session media, transcripts, and documents are stored in your browser. Sonexa does not upload them to its account database; only the external providers you choose receive data you send to them.",
  },
];

const steps = [
  ["Create and verify an account", "Sign up with your name and email, then follow the verification link. Your account is required to enter the workspace; your actual recordings remain local to your browser."],
  ["Choose an AI provider", "Open Settings → AI & transcription. Add your own provider key or local endpoint and test it. You can also configure a separate provider for chat and summaries."],
  ["Create a session", "Choose microphone, system audio, upload, Google Drive, OneDrive, media URL, or YouTube. Give the session a title and choose a folder."],
  ["Transcribe and review", "Start or import the recording, then transcribe it. Edit speaker labels and text, use the audio timeline to review a moment, and retry transcription when needed."],
  ["Generate and save", "Choose a built-in or custom template for notes, use session chat to ask questions, and save or download outputs. Saved docs can be renamed and revisited."],
  ["Search, export, and sync", "Search across folders, transcripts, and documents. In Settings → Local storage export a complete backup; cloud sync is optional and can exclude audio and saved provider keys."],
];

function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-[#1f2433] bg-[#0B0D12]/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
        <Link to="/" className="flex items-center gap-2 font-display text-lg font-extrabold tracking-tight text-white">
          <AudioLines className="h-5 w-5 text-indigo-400" /> sonexa<span className="text-indigo-400">.app</span>
        </Link>
        <nav className="hidden items-center gap-6 text-sm text-slate-400 md:flex" aria-label="Main navigation">
          <a href="#features" className="hover:text-white">Features</a>
          <a href="#how-it-works" className="hover:text-white">How it works</a>
          <a href="#privacy" className="hover:text-white">Privacy</a>
        </nav>
        <div className="flex items-center gap-3">
          <Link to="/sign-in" className="text-sm text-slate-300 hover:text-white">Sign in</Link>
          <Link to="/sign-up" className="rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-500">Sign up free</Link>
        </div>
      </div>
    </header>
  );
}

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#0B0D12] text-slate-200">
      <SiteHeader />
      <main>
        <section className="relative overflow-hidden border-b border-[#1f2433]">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(79,70,229,0.18),transparent_55%)]" />
          <div className="relative mx-auto grid max-w-6xl gap-12 px-6 py-20 md:grid-cols-[1.15fr_0.85fr] md:items-center md:py-28">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/25 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-200">
                <Sparkles className="h-3.5 w-3.5" /> Free for everyone · local-first workspace
              </div>
              <h1 className="mt-6 max-w-2xl font-display text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl lg:text-6xl">
                Turn conversations into work you can use.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
                Record or bring audio from anywhere. Create searchable transcripts, useful notes, and saved documents in one private workspace.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/sign-up" className="inline-flex h-11 items-center gap-2 rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/40 hover:bg-indigo-500">
                  Create your free account <ArrowRight className="h-4 w-4" />
                </Link>
                <a href="#features" className="inline-flex h-11 items-center rounded-full border border-[#2E3548] px-5 text-sm font-medium text-slate-300 hover:border-slate-500 hover:text-white">Explore features</a>
              </div>
              <p className="mt-4 text-xs text-slate-600">Sign-in is required. Your recordings and transcripts stay in your browser unless you choose to send them to a provider or cloud storage.</p>
            </div>
            <div className="rounded-2xl border border-[#2E3548] bg-[#12151E]/90 p-5 shadow-2xl shadow-black/30 sm:p-7" aria-label="Sonexa workflow preview">
              <div className="flex items-center justify-between border-b border-[#1f2433] pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300"><AudioLines className="h-5 w-5" /></div>
                  <div><p className="text-sm font-semibold text-white">Client kickoff</p><p className="mt-0.5 text-xs text-slate-500">Transcribed · 24 min</p></div>
                </div>
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wide text-emerald-300">Ready</span>
              </div>
              <div className="space-y-4 py-5">
                <div className="flex gap-3"><span className="font-mono text-[10px] text-indigo-300">02:14</span><p className="text-xs leading-relaxed text-slate-300"><b className="text-white">Maya:</b> Let’s agree on the launch milestones and owners before we wrap up.</p></div>
                <div className="flex gap-3"><span className="font-mono text-[10px] text-indigo-300">02:27</span><p className="text-xs leading-relaxed text-slate-400"><b className="text-slate-200">You:</b> I’ll draft the timeline today and share the first version with the team.</p></div>
              </div>
              <div className="grid grid-cols-3 gap-2 border-t border-[#1f2433] pt-4">
                <div className="rounded-lg bg-[#0B0D12] p-3"><FileAudio2 className="h-4 w-4 text-indigo-300" /><p className="mt-2 text-[10px] text-slate-400">Audio sources</p></div>
                <div className="rounded-lg bg-[#0B0D12] p-3"><FileText className="h-4 w-4 text-emerald-300" /><p className="mt-2 text-[10px] text-slate-400">Transcript & notes</p></div>
                <div className="rounded-lg bg-[#0B0D12] p-3"><Search className="h-4 w-4 text-amber-300" /><p className="mt-2 text-[10px] text-slate-400">Searchable work</p></div>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-6 py-20">
          <div className="max-w-2xl">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-indigo-300">One focused workspace</p>
            <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">From first recording to finished notes.</h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-400">Sonexa brings capture, transcription, organization, and follow-up together without putting your content on a Sonexa server.</p>
          </div>
          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, text }) => (
              <article key={title} className="rounded-xl border border-[#2E3548] bg-[#12151E] p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-300"><Icon className="h-5 w-5" /></div>
                <h3 className="mt-4 font-display text-base font-semibold text-white">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-24 border-y border-[#1f2433] bg-[#0E1118]">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <div className="max-w-2xl">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-indigo-300">Getting started</p>
              <h2 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">A practical guide to Sonexa.</h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-400">Sign in, configure the services you want, then keep your workflow in one place.</p>
            </div>
            <ol className="mt-9 grid gap-4 md:grid-cols-2">
              {steps.map(([title, text], index) => (
                <li key={title} className="flex gap-4 rounded-xl border border-[#2E3548] bg-[#12151E] p-5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600/20 font-mono text-xs font-semibold text-indigo-200">{String(index + 1).padStart(2, "0")}</span>
                  <div><h3 className="font-display text-sm font-semibold text-white">{title}</h3><p className="mt-2 text-sm leading-relaxed text-slate-400">{text}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="privacy" className="mx-auto grid max-w-6xl gap-8 px-6 py-20 md:grid-cols-2 md:items-center">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-indigo-300">Your data, your choices</p>
            <h2 className="mt-3 font-display text-3xl font-bold text-white">Built to keep your work close.</h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-400">Your account stores sign-in and security records. Your content stays in browser storage until you explicitly send it to a transcription provider or a cloud destination you select.</p>
            <Link to="/privacy" className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-indigo-300 hover:text-indigo-200">Read the Privacy Policy <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#2E3548] bg-[#12151E] p-4"><HardDrive className="h-5 w-5 text-indigo-300" /><h3 className="mt-3 text-sm font-semibold text-white">Local content</h3><p className="mt-1 text-xs leading-relaxed text-slate-400">Recordings, transcripts, and documents stay in this browser.</p></div>
            <div className="rounded-xl border border-[#2E3548] bg-[#12151E] p-4"><KeyRound className="h-5 w-5 text-amber-300" /><h3 className="mt-3 text-sm font-semibold text-white">Provider choice</h3><p className="mt-1 text-xs leading-relaxed text-slate-400">You choose which external services receive your selected audio or text.</p></div>
            <div className="rounded-xl border border-[#2E3548] bg-[#12151E] p-4"><Cloud className="h-5 w-5 text-sky-300" /><h3 className="mt-3 text-sm font-semibold text-white">Optional cloud sync</h3><p className="mt-1 text-xs leading-relaxed text-slate-400">Backups go directly to storage you connect, with privacy options.</p></div>
            <div className="rounded-xl border border-[#2E3548] bg-[#12151E] p-4"><Download className="h-5 w-5 text-emerald-300" /><h3 className="mt-3 text-sm font-semibold text-white">Portable backups</h3><p className="mt-1 text-xs leading-relaxed text-slate-400">Export your work and keep a copy you control.</p></div>
          </div>
        </section>

        <section className="border-t border-[#1f2433] bg-[#12151E]">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-6 py-12 sm:flex-row sm:items-center">
            <div><h2 className="font-display text-2xl font-bold text-white">Start with your next conversation.</h2><p className="mt-2 text-sm text-slate-400">Create an account, verify your email, and open your workspace.</p></div>
            <Link to="/sign-up" className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-500">Sign up free <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function LegalLayout({ title, description, children }) {
  return (
    <div className="min-h-screen bg-[#0B0D12] text-slate-200">
      <header className="border-b border-[#1f2433]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-5">
          <Link to="/" className="flex items-center gap-2 font-display text-lg font-extrabold tracking-tight text-white"><AudioLines className="h-5 w-5 text-indigo-400" /> sonexa<span className="text-indigo-400">.app</span></Link>
          <Link to="/" className="text-sm text-slate-400 hover:text-white">Home</Link>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-6 py-12 sm:py-16">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-indigo-300">https://sonexa.app</p>
        <h1 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">{title}</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-400">{description}</p>
        <p className="mt-3 text-xs text-slate-600">Last updated: December 22, 2026</p>
        <div className="legal-content mt-10 space-y-8 text-sm leading-7 text-slate-300">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}

function LegalSection({ title, children }) {
  return <section><h2 className="font-display text-lg font-semibold text-white">{title}</h2><div className="mt-2 space-y-3">{children}</div></section>;
}

export function PrivacyPolicyPage() {
  return (
    <LegalLayout title="Privacy Policy" description="This policy explains how Sonexa at https://sonexa.app handles account information, locally stored content, Google API data, provider credentials, and optional cloud backups.">
      <LegalSection title="1. What Sonexa stores">
        <p>Sonexa is a local-first transcription workspace. When you create an account, Sonexa stores your name, email address, password hash and salt, email-verification status, and account timestamps in a Cloudflare D1 database. Passwords are never stored in plain text.</p>
        <p>To operate sign-in and protect accounts, Sonexa stores a hash of each session token, short-lived verification and password-reset token hashes, hashed email identifiers for sign-in and email rate limits, and account/security events such as sign-up, email verification, successful sign-in, sign-out, and password-reset completion. These records do not include audio, transcripts, document text, or search queries. Sonexa does not record your IP address in its activity log.</p>
      </LegalSection>
      <LegalSection title="2. Recordings and workspace content">
        <p>Recordings, imported media, transcripts, folders, chats, and documents are saved in browser storage on the device where you use Sonexa. Creating an account does not upload or synchronize that content to Sonexa's D1 database. Provider settings are a separate feature: their encrypted vault is synchronized to your account as described below. Clearing browser data or changing devices can remove local workspace content, so export backups you want to keep.</p>
        <p>If you choose a transcription, AI, YouTube, or media service, Sonexa sends the information needed for that action to the provider you selected. That provider's privacy terms apply to its processing. Review your provider and settings before sending sensitive material.</p>
      </LegalSection>
      <LegalSection title="3. Google API Services and Limited Use">
        <p>When you connect Google Drive, Sonexa requests the non-sensitive <code className="rounded bg-[#1A1E2B] px-1.5 py-0.5 text-indigo-200">drive.file</code> scope. This lets Sonexa create and access the Drive files that you use with the app; it does not grant broad access to all of your Drive files. Google Drive backup files are stored in your Google account, under Google's terms and privacy practices.</p>
        <p>Sonexa uses Google Identity Services in your browser. Google access tokens are held in memory only, are not written to local storage or Sonexa's servers, and are cleared when you disconnect or Google rejects a request. You can revoke access in your Google Account at any time.</p>
        <p>Google Drive data is used only for the backup or file import you request in Sonexa. It is not sold, used for advertising, or made available for human review as part of normal operation.</p>
        <p><strong className="text-white">Google API Services User Data Policy disclosure:</strong> Sonexa's use and transfer to any other app of information received from Google APIs will adhere to Google API Services User Data Policy, including the Limited Use requirements.</p>
      </LegalSection>
      <LegalSection title="4. Provider keys and backups">
        <p>New provider settings, including API keys, are encrypted in your browser with AES-256-GCM. The encryption key is derived with PBKDF2 from your account password and a 4–6 digit PIN. Sonexa stores only the encrypted vault in your account database and cannot decrypt it. The password-derived key is held in browser memory only and cleared when you sign out; the vault locks after 15 minutes of inactivity. If you forget the PIN or change/reset your account password, the vault cannot be recovered. You can delete it and create a new one, which permanently removes the saved settings.</p>
        <p>When you first use the encrypted vault, older provider settings already saved by a previous version of Sonexa may remain in this browser until you choose to import them into your account vault or discard them. They are never imported automatically. Newly entered settings are not written to local storage.</p>
        <p>Cloud backups exclude saved provider API keys by default. If you turn on “Include saved provider API keys” in Cloud Integration Manager, keys are included in the backup sent directly to the cloud storage destination you selected; Sonexa does not receive that backup. Local export files can include settings and decrypted provider API keys after you unlock the vault. Keep exported files private. Audio can be included in local or cloud backups only when you choose to include it.</p>
      </LegalSection>
      <LegalSection title="5. Account email and cookies">
        <p>Sonexa uses Zoho ZeptoMail to send account verification and password-reset emails to the address you provide. Those messages contain time-limited links. Email open and click tracking are disabled in the requests Sonexa sends to ZeptoMail.</p>
        <p>After sign-in, Sonexa uses a Secure, HttpOnly, SameSite cookie containing a random session credential. The database stores only its hash. The cookie is necessary to maintain your signed-in session.</p>
      </LegalSection>
      <LegalSection title="6. Retention, choices, and contact">
        <p>Account and security records are retained while needed to operate and protect your account. You can request account-data access or deletion by contacting <a className="text-indigo-300 underline underline-offset-2" href="mailto:support@sonexa.app">support@sonexa.app</a>. Account deletion removes the account and its linked session and verification records; security records may be retained where required to protect the service or comply with law.</p>
        <p>You can disconnect cloud providers, revoke Google access, clear local browser data, and export your local content. Sonexa does not sell personal information.</p>
      </LegalSection>
      <LegalSection title="7. Changes to this policy">
        <p>Material changes will be reflected on this page with an updated date. Questions about this policy or your account information can be sent to <a className="text-indigo-300 underline underline-offset-2" href="mailto:support@sonexa.app">support@sonexa.app</a>.</p>
      </LegalSection>
    </LegalLayout>
  );
}

export function TermsOfServicePage() {
  return (
    <LegalLayout title="Terms of Service" description="These terms govern your use of the Sonexa website and local-first transcription workspace at https://sonexa.app.">
      <LegalSection title="1. Using Sonexa">
        <p>Sonexa is a free service for recording or importing media, creating transcripts and documents, and organizing your work. You must create an account and verify your email address to enter the workspace. Keep your sign-in credentials private and provide accurate account information.</p>
        <p>All current Sonexa features are available without a subscription or paid tier. Optional donations are not required to use Sonexa and do not purchase additional features.</p>
      </LegalSection>
      <LegalSection title="2. Your content and local data">
        <p>You retain your rights to content you record, import, or create. You are responsible for having permission to record, transcribe, upload, or share that content, and for complying with applicable consent, privacy, copyright, and other laws.</p>
        <p>Workspace content is stored in your browser, not in Sonexa's account database. Provider settings are an exception: an encrypted vault is stored with your account, but Sonexa cannot decrypt it. You are responsible for maintaining backups and protecting access to your device. Sonexa cannot restore content removed from your browser or files stored with a third-party provider.</p>
      </LegalSection>
      <LegalSection title="3. Third-party services">
        <p>You may connect services such as Google Drive, OneDrive, WebDAV, AI or transcription providers, and YouTube transcript services. Those services are governed by their own terms. You choose what information to send to them and are responsible for their charges, limits, availability, and data practices.</p>
        <p>Google Drive features use the <code className="rounded bg-[#1A1E2B] px-1.5 py-0.5 text-indigo-200">drive.file</code> permission. Google API data is handled in accordance with the Google API Services User Data Policy, including its Limited Use requirements. Details are in the <Link to="/privacy" className="text-indigo-300 underline underline-offset-2">Privacy Policy</Link>.</p>
      </LegalSection>
      <LegalSection title="4. Acceptable use and account security">
        <p>Do not use Sonexa unlawfully, interfere with its operation, attempt to access another person's account, or use the service to infringe others' rights. We may suspend access when reasonably necessary to protect the service, users, or legal compliance.</p>
      </LegalSection>
      <LegalSection title="5. Availability and changes">
        <p>Sonexa is provided without a fee and without a service-level guarantee. Features may change, be interrupted, or be discontinued. We will make reasonable efforts to communicate material changes through the service or updated terms.</p>
      </LegalSection>
      <LegalSection title="6. Disclaimers and limitation of liability">
        <p>To the maximum extent permitted by law, Sonexa is provided “as is” and “as available,” without warranties of any kind. Transcripts and AI-generated documents can be incomplete or inaccurate; review them before relying on or sharing them.</p>
        <p>To the maximum extent permitted by law, Sonexa is not liable for indirect, incidental, special, consequential, or punitive damages, or for loss of data, profits, or business. Nothing in these terms limits rights or remedies that cannot legally be excluded.</p>
      </LegalSection>
      <LegalSection title="7. Contact and updates">
        <p>Questions about these terms or your account can be sent to <a className="text-indigo-300 underline underline-offset-2" href="mailto:support@sonexa.app">support@sonexa.app</a>. These terms apply to Sonexa at https://sonexa.app and may be updated from time to time; the date above identifies the current version.</p>
      </LegalSection>
    </LegalLayout>
  );
}
