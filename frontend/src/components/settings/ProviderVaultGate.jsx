import { useState } from "react";
import { AlertTriangle, KeyRound, Loader2, LockKeyhole, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { useSettings } from "@/lib/settings";
import { Panel } from "./Panel";

export default function ProviderVaultGate() {
  const { providerVault } = useSettings();
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [password, setPassword] = useState("");
  const [importLegacy, setImportLegacy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const creating = providerVault.status === "setup";

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (creating && pin !== confirmPin) {
      setError("The PIN entries do not match.");
      return;
    }
    setBusy(true);
    try {
      if (creating) await providerVault.create({ pin, password, importLegacy });
      else await providerVault.unlock({ pin, password });
      setPin("");
      setConfirmPin("");
      setPassword("");
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    setError("");
    try {
      await providerVault.reset();
      setConfirmReset(false);
      setPin("");
      setConfirmPin("");
      setPassword("");
    } catch (cause) {
      setError(cause.message);
    } finally {
      setBusy(false);
    }
  };

  if (providerVault.status === "loading") {
    return <Panel title="Provider settings vault" testId="provider-vault-loading">
      <div className="flex items-center gap-2 text-sm text-slate-400"><Loader2 className="h-4 w-4 animate-spin" /> Loading your encrypted settings…</div>
    </Panel>;
  }

  if (providerVault.status === "error") {
    return <Panel title="Provider settings vault" testId="provider-vault-error">
      <p className="text-sm text-rose-300" role="alert">{providerVault.error || "The encrypted settings could not be loaded."}</p>
      <Button className="mt-4" variant="secondary" onClick={providerVault.reload}>Try again</Button>
    </Panel>;
  }

  if (providerVault.status !== "setup" && providerVault.status !== "locked") return null;

  return (
    <>
      <Panel
        title={creating ? "Protect your provider settings" : "Unlock provider settings"}
        description={creating
          ? "Set a PIN to encrypt your AI, transcription, and YouTube provider settings for this account."
          : "Enter your PIN to decrypt your saved AI, transcription, and YouTube provider settings."}
        testId="provider-vault-gate"
      >
        <div className="mb-5 flex min-w-0 gap-3 rounded-lg border border-indigo-500/20 bg-indigo-500/5 p-3 text-xs leading-relaxed text-slate-300 sm:p-4">
          <ShieldCheck className="h-5 w-5 shrink-0 text-indigo-300" />
          <div className="min-w-0 break-words">
            <strong className="text-white">Encrypted on this device before sync.</strong> Sonexa stores only AES-256-GCM ciphertext. Unlocking uses your account password and PIN; the password-derived key stays in memory and is cleared when you sign out. The vault locks after 15 minutes of inactivity.
            <p className="mt-2 text-amber-200">There is no recovery. If you forget your PIN or change/reset your account password, these saved settings cannot be recovered; you can delete the vault and set it up again.</p>
          </div>
        </div>

        {providerVault.error && <p className="mb-4 text-sm text-rose-300" role="alert">{providerVault.error}</p>}
        {providerVault.saveError && <p className="mb-4 text-sm text-rose-300" role="alert">{providerVault.saveError}</p>}
        {!creating && providerVault.hasLegacySettings && (
          <p className="mb-4 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-100">
            Older provider settings from this browser were found. They are not merged automatically; after unlocking, you can choose to import or discard them.
          </p>
        )}

        <form onSubmit={submit} className="w-full max-w-md space-y-4">
          {providerVault.needsAccountPassword && (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Account password</span>
              <Input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                data-testid="provider-vault-account-password"
              />
              <span className="block text-[11px] text-slate-500">Re-enter it after a page reload to unlock your vault.</span>
            </label>
          )}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">4 to 6 digit PIN</span>
            <Input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9]{4,6}"
              minLength={4}
              maxLength={6}
              value={pin}
              onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
              required
              data-testid="provider-vault-pin"
            />
          </label>
          {creating && (
            <>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Confirm PIN</span>
                <Input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  pattern="[0-9]{4,6}"
                  minLength={4}
                  maxLength={6}
                  value={confirmPin}
                  onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  required
                  data-testid="provider-vault-confirm-pin"
                />
              </label>
              {providerVault.hasLegacySettings && (
                <label className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-100">
                  <input type="checkbox" checked={importLegacy} onChange={(event) => setImportLegacy(event.target.checked)} className="mt-0.5 accent-indigo-500" data-testid="provider-vault-import-legacy" />
                  <span>Import and encrypt existing provider settings from this browser into your account vault. If unchecked, they will be discarded when the vault is created.</span>
                </label>
              )}
            </>
          )}
          {error && <p className="text-sm text-rose-300" role="alert">{error}</p>}
          <Button type="submit" disabled={busy} data-testid="provider-vault-submit">
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : creating ? <KeyRound className="mr-2 h-4 w-4" /> : <LockKeyhole className="mr-2 h-4 w-4" />}
            {busy ? "Please wait…" : creating ? "Encrypt and save settings" : "Unlock settings"}
          </Button>
        </form>

        {!creating && (
          <div className="mt-6 border-t border-[#2E3548] pt-4">
            <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-400">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              Forgot the PIN? Resetting deletes the encrypted settings permanently. You can then create a new vault.
            </p>
            <Button variant="ghost" className="mt-2 text-rose-300 hover:text-rose-200" onClick={() => setConfirmReset(true)} disabled={busy} data-testid="provider-vault-reset">
              Reset and delete encrypted settings
            </Button>
          </div>
        )}

        {providerVault.saveStatus === "saving" && <p className="mt-3 text-xs text-slate-500" role="status">Saving encrypted settings…</p>}
      </Panel>
      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Delete encrypted provider settings?"
        description="This permanently deletes the saved provider settings for this account. This cannot be undone."
        confirmLabel="Delete vault"
        onConfirm={reset}
      />
    </>
  );
}
