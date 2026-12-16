import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-[var(--border)] bg-[var(--background-alt)]">
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-4 px-4 py-5 text-xs text-[var(--muted)] sm:flex-row sm:px-6">
        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-semibold tracking-tight text-[var(--foreground)] transition-colors hover:text-[var(--primary)]"
          >
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-[var(--primary)]"
              aria-hidden="true"
            />
            <span>Electys</span>
          </Link>
          <span className="text-[var(--dim)]" aria-hidden="true">
            ·
          </span>
          <span>Verified Digital Election Portal</span>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center justify-center gap-5"
        >
          <Link
            href="/"
            className="font-medium text-[var(--muted)] transition-colors hover:text-[var(--primary)]"
          >
            Live Results
          </Link>
          <Link
            href="/faq"
            className="font-medium text-[var(--muted)] transition-colors hover:text-[var(--primary)]"
          >
            FAQ
          </Link>
          <Link
            href="/contact"
            className="font-medium text-[var(--muted)] transition-colors hover:text-[var(--primary)]"
          >
            Contact Us
          </Link>
        </nav>
      </div>
    </footer>
  );
}
