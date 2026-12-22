import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, AudioLines, LoaderCircle } from "lucide-react";
import { FORGOT_PASSWORD, LOGIN, REGISTER, RESET_PASSWORD, VERIFY_EMAIL } from "@/constants/testIds";
import { authRequest } from "@/lib/auth";
import { useAuth } from "@/lib/AuthContext";
import { SiteFooter } from "@/components/layout/SiteFooter";

function AuthFrame({ eyebrow, title, description, children }) {
  return (
    <div className="min-h-screen bg-[#0B0D12] text-slate-200">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Link to="/" className="flex items-center gap-2 font-display text-lg font-extrabold tracking-tight text-white" aria-label="Sonexa home">
          <AudioLines className="h-5 w-5 text-indigo-400" /> sonexa<span className="text-indigo-400">.app</span>
        </Link>
        <Link to="/" className="text-sm text-slate-400 hover:text-white">Back to home</Link>
      </header>
      <main className="mx-auto flex min-h-[calc(100vh-150px)] max-w-lg items-center px-6 py-12">
        <section className="w-full rounded-2xl border border-[#2E3548] bg-[#12151E] p-6 shadow-2xl shadow-black/20 sm:p-8">
          <Link to="/" className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300"><ArrowLeft className="h-3.5 w-3.5" /> Sonexa home</Link>
          <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.22em] text-indigo-300">{eyebrow}</p>
          <h1 className="mt-2 font-display text-2xl font-bold text-white">{title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">{description}</p>
          <div className="mt-6">{children}</div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function Field({ label, ...props }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-slate-300">{label}</span>
      <input {...props} className="h-10 w-full rounded-lg border border-[#2E3548] bg-[#0B0D12] px-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-indigo-500" />
    </label>
  );
}

function FormMessage({ error, message }) {
  if (!error && !message) return null;
  return (
    <p className={`rounded-lg border px-3 py-2 text-sm ${error ? "border-rose-500/30 bg-rose-500/10 text-rose-300" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"}`} role={error ? "alert" : "status"}>
      {error || message}
    </p>
  );
}

function SubmitButton({ busy, children, testId }) {
  return (
    <button type="submit" disabled={busy} data-testid={testId} className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60">
      {busy && <LoaderCircle className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { rememberPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await authRequest("signin", { email, password });
      await rememberPassword(password, email, result.user.id);
      const destination = typeof location.state?.from === "string" && location.state.from.startsWith("/app")
        ? location.state.from
        : "/app";
      navigate(destination, { replace: true });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError("");
    setMessage("");
    try {
      const result = await authRequest("resend-verification", { email });
      setMessage(result.message);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <AuthFrame eyebrow="Welcome back" title="Sign in to Sonexa" description="Your recordings and documents stay in this browser. Sign in to continue to your workspace.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid={LOGIN.emailInput} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} data-testid={LOGIN.passwordInput} />
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs text-indigo-300 hover:text-indigo-200" data-testid={LOGIN.forgotPasswordLink}>Forgot password?</Link>
        </div>
        <FormMessage error={error} message={message} />
        {error && error.includes("Verify your email") && (
          <button type="button" onClick={resend} className="text-left text-xs text-indigo-300 hover:text-indigo-200">Resend verification email</button>
        )}
        <SubmitButton busy={busy} testId={LOGIN.submitButton}>Sign in</SubmitButton>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500">
        New to Sonexa? <Link to="/sign-up" className="font-medium text-indigo-300 hover:text-indigo-200" data-testid={LOGIN.registerLink}>Create an account</Link>
      </p>
    </AuthFrame>
  );
}

export function SignUpPage() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (password !== passwordConfirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const result = await authRequest("signup", { name, email, password });
      setMessage(result.message);
      navigate("/verify-email", { replace: true, state: { email } });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame eyebrow="Free for everyone" title="Create your account" description="Verify your email to securely access Sonexa. Sign-in accounts do not upload or sync your local media, transcripts, or documents.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name" type="text" autoComplete="name" maxLength={100} required value={name} onChange={(e) => setName(e.target.value)} data-testid={REGISTER.nameInput} />
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid={REGISTER.emailInput} />
        <Field label="Password (12 characters minimum)" type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={(e) => setPassword(e.target.value)} data-testid={REGISTER.passwordInput} />
        <Field label="Confirm password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={passwordConfirm} onChange={(e) => setPasswordConfirm(e.target.value)} data-testid={REGISTER.passwordConfirmInput} />
        <FormMessage error={error} message={message} />
        <SubmitButton busy={busy} testId={REGISTER.submitButton}>Create account</SubmitButton>
        <p className="text-center text-[11px] leading-relaxed text-slate-500">
          By creating an account, you agree to the <Link to="/terms" className="text-indigo-300 hover:text-indigo-200">Terms of Service</Link> and acknowledge the <Link to="/privacy" className="text-indigo-300 hover:text-indigo-200">Privacy Policy</Link>.
        </p>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500">
        Already have an account? <Link to="/sign-in" className="font-medium text-indigo-300 hover:text-indigo-200" data-testid={REGISTER.loginLink}>Sign in</Link>
      </p>
    </AuthFrame>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const location = useLocation();
  const token = params.get("token");
  const emailFromState = location.state?.email || "";
  const started = useRef("");
  const [email, setEmail] = useState(emailFromState);
  const [error, setError] = useState("");
  const [message, setMessage] = useState(token ? "Verifying your email…" : "Check your inbox for the verification link.");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token || started.current === token) return;
    started.current = token;
    authRequest("verify-email", { token })
      .then((result) => setMessage(result.message))
      .catch((e) => setError(e.message))
      .finally(() => window.history.replaceState({}, "", "/verify-email"));
  }, [token]);

  const resend = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await authRequest("resend-verification", { email });
      setMessage(result.message);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame eyebrow="Email verification" title="Verify your email" description="Open the verification link we sent to your inbox. It expires after 24 hours.">
      <p className="mb-4 rounded-lg border border-[#2E3548] bg-[#0B0D12] px-3 py-3 text-sm text-slate-300" role={error ? "alert" : "status"} data-testid={VERIFY_EMAIL.status}>{error || message}</p>
      <form onSubmit={resend} className="space-y-4">
        <Field label="Email address" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid={VERIFY_EMAIL.resendEmailInput} />
        <SubmitButton busy={busy} testId={VERIFY_EMAIL.resendButton}>Resend verification email</SubmitButton>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500"><Link to="/sign-in" className="text-indigo-300 hover:text-indigo-200">Return to sign in</Link></p>
    </AuthFrame>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await authRequest("forgot-password", { email });
      setMessage(result.message);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame eyebrow="Account recovery" title="Reset your password" description="Enter your account email. If it belongs to a verified account, we’ll send a secure reset link.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid={FORGOT_PASSWORD.emailInput} />
        <FormMessage error={error} message={message} />
        <SubmitButton busy={busy} testId={FORGOT_PASSWORD.submitButton}>Send reset link</SubmitButton>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500"><Link to="/sign-in" className="text-indigo-300 hover:text-indigo-200">Return to sign in</Link></p>
    </AuthFrame>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!token) return setError("This reset link is invalid or expired.");
    if (password !== confirm) return setError("Passwords do not match.");
    setBusy(true);
    try {
      const result = await authRequest("reset-password", { token, password });
      setMessage(result.message);
      window.history.replaceState({}, "", "/reset-password");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame eyebrow="Account recovery" title="Choose a new password" description="Use at least 12 characters. Reset links expire after one hour and can only be used once.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="New password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={(e) => setPassword(e.target.value)} data-testid={RESET_PASSWORD.passwordInput} />
        <Field label="Confirm new password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={confirm} onChange={(e) => setConfirm(e.target.value)} data-testid={RESET_PASSWORD.passwordConfirmInput} />
        <FormMessage error={error} message={message} />
        <SubmitButton busy={busy} testId={RESET_PASSWORD.submitButton}>Update password</SubmitButton>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500"><Link to="/sign-in" className="text-indigo-300 hover:text-indigo-200">Return to sign in</Link></p>
    </AuthFrame>
  );
}
