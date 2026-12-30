import Link from "next/link";
import { site } from "@/lib/content";
import { NavLinks } from "./NavLinks";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  return (
    <header className="site-header">
      <nav aria-label="Primary" className="header-inner">
        <Link href="/" className="brand">
          <span aria-hidden="true" className="brand-badge">ct</span>
          <span className="brand-copy">
            <span className="brand-name">{site.name}</span>
            <span className="brand-sub">{site.jobTitle}</span>
          </span>
        </Link>
        <NavLinks />
        <div className="nav-end">
          <ThemeToggle />
          <Link href="/#contact" className="nav-contact-pill">Contact →</Link>
        </div>
      </nav>
    </header>
  );
}
