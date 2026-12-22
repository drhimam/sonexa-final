import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { SettingsProvider } from "@/lib/settings";
import AppShell from "@/components/layout/AppShell";
import Dashboard from "@/pages/Dashboard";
import SessionPage from "@/pages/SessionPage";
import SettingsPage from "@/pages/SettingsPage";

const AuthRedirect = () => <div className="p-8 text-sm text-slate-400">Completing sign-in…</div>;

function App() {
  return (
    <SettingsProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/auth/redirect" element={<AuthRedirect />} />
          <Route element={<AppShell />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/session/:id" element={<SessionPage />} />
            <Route path="/templates" element={<Navigate to="/settings/templates" replace />} />
            <Route path="/settings/:tab?" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster theme="dark" position="bottom-right" richColors />
    </SettingsProvider>
  );
}

export default App;
