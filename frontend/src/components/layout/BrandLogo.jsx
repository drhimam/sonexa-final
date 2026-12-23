import { Link } from "react-router-dom";

const BARS = [6, 12, 8, 14];

export function BrandMark({ className = "h-8 w-8" }) {
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-end justify-center gap-[3px] rounded-lg bg-indigo-600 pb-2 ${className}`}>
      {BARS.map((height, index) => <span key={index} className="w-[3px] rounded-full bg-white" style={{ height }} />)}
    </span>
  );
}

export function BrandLogo({ ariaLabel, className = "" }) {
  return (
    <Link to="/" aria-label={ariaLabel} className={`flex items-center gap-2.5 rounded-lg transition-opacity hover:opacity-80 ${className}`}>
      <BrandMark />
      <span className="font-display text-lg font-extrabold tracking-tight text-white">
        sonexa<span className="text-indigo-400">.app</span>
      </span>
    </Link>
  );
}
