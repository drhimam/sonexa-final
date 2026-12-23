import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useAccountDatabase } from "@/lib/AccountDatabaseContext";

export default function RequireAuth() {
  const { status, error, refresh, user } = useAuth();
  const database = useAccountDatabase();
  const location = useLocation();
  if (status === "loading") {
    return <div className="grid min-h-screen place-items-center bg-[#0B0D12] text-sm text-slate-400">Checking your account…</div>;
  }
  if (status === "error") {
    return (
      <div className="grid min-h-screen place-items-center bg-[#0B0D12] px-6 text-center">
        <div className="max-w-md">
          <h1 className="font-display text-2xl font-bold text-white">Account service unavailable</h1>
          <p className="mt-3 text-sm text-slate-400">{error}</p>
          <button onClick={refresh} className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500">Try again</button>
        </div>
      </div>
    );
  }
  if (status !== "signed-in") {
    return <Navigate to="/sign-in" replace state={{ from: `${location.pathname}${location.search}${location.hash}` }} />;
  }
  if (database.status === "error") {
    return (
      <div className="grid min-h-screen place-items-center bg-[#0B0D12] px-6 text-center">
        <div className="max-w-md">
          <h1 className="font-display text-2xl font-bold text-white">Workspace storage unavailable</h1>
          <p className="mt-3 text-sm text-slate-400">{database.error}</p>
          <button onClick={() => window.location.reload()} className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500">Try again</button>
        </div>
      </div>
    );
  }
  if (database.status !== "ready" || database.accountId !== user.id) {
    return <div className="grid min-h-screen place-items-center bg-[#0B0D12] text-sm text-slate-400">Preparing your private workspace…</div>;
  }
  return <div key={database.accountId}><Outlet /></div>;
}
