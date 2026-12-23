import { Link } from "react-router-dom";

export function BrandLogo({ ariaLabel, className = "" }) {
  return (
    <Link to="/" aria-label={ariaLabel} className={`flex items-center gap-2.5 rounded-lg transition-opacity hover:opacity-80 ${className}`}>
      <img
        src={`${process.env.PUBLIC_URL}/sonexa-logo.png`}
        alt={ariaLabel ? "" : "Sonexa.app"}
        className="h-14 w-auto"
      />
    </Link>
  );
}
