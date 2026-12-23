import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { SettingsProvider } from "@/lib/settings";
import { AuthProvider } from "@/lib/AuthContext";
import { AccountDatabaseProvider } from "@/lib/AccountDatabaseContext";
import AppShell from "@/components/layout/AppShell";
import RequireAuth from "@/components/layout/RequireAuth";
import Dashboard from "@/pages/Dashboard";
import SessionPage from "@/pages/SessionPage";
import SettingsPage from "@/pages/SettingsPage";
import { ForgotPasswordPage, ResetPasswordPage, SignInPage, SignUpPage, VerifyEmailPage } from "@/pages/AuthPages";
import { LandingPage, PrivacyPolicyPage, TermsOfServicePage } from "@/pages/MarketingPages";

const AuthRedirect = () => <div className="p-8 text-sm text-slate-400">Completing sign-in…</div>;

function LegacySessionRedirect() {
  const { id } = useParams();
  const location = useLocation();
  return <Navigate to={`/app/session/${id}${location.search}${location.hash}`} replace />;
}

function LegacySettingsRedirect() {
  const { tab } = useParams();
  return <Navigate to={`/app/settings/${tab || ""}`} replace />;
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AccountDatabaseProvider>
          <SettingsProvider>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/privacy" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsOfServicePage />} />
              <Route path="/sign-in" element={<SignInPage />} />
              <Route path="/sign-up" element={<SignUpPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/auth/redirect" element={<AuthRedirect />} />
              <Route path="/session/:id" element={<LegacySessionRedirect />} />
              <Route path="/settings/:tab?" element={<LegacySettingsRedirect />} />
              <Route path="/templates" element={<Navigate to="/app/settings/templates" replace />} />
              <Route element={<RequireAuth />}>
                <Route path="/app" element={<AppShell />}>
                  <Route index element={<Dashboard />} />
                  <Route path="session/:id" element={<SessionPage />} />
                  <Route path="templates" element={<Navigate to="/app/settings/templates" replace />} />
                  <Route path="settings/:tab?" element={<SettingsPage />} />
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            <Toaster theme="dark" position="bottom-right" richColors />
          </SettingsProvider>
        </AccountDatabaseProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
