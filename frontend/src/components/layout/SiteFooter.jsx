import { Link } from "react-router-dom";

export function SiteFooter() {
  return (
    <footer className="border-t border-[#1f2433] bg-[#0B0D12]">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 text-xs text-slate-500 sm:px-6 sm:flex-row sm:items-center sm:justify-between">
        <span>© {new Date().getFullYear()} Sonexa. Free for everyone.</span>
        <nav aria-label="Legal and account links" className="flex flex-wrap gap-x-4 gap-y-2 sm:gap-x-5">
          <Link to="/privacy" className="hover:text-slate-200">Privacy Policy</Link>
          <Link to="/terms" className="hover:text-slate-200">Terms of Service</Link>
          <a href="mailto:support@sonexa.app" className="hover:text-slate-200">Contact</a>
          <Link to="/sign-in" className="hover:text-slate-200">Sign in</Link>
        </nav>
      </div>
    </footer>
  );
}
