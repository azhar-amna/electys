"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { LogOut, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import ThemeToggle from "@/components/ThemeToggle";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const isAdmin = user?.app_metadata?.role === "admin";
  const inAdminArea = pathname.startsWith("/admin");
  const inVoterArea =
    pathname.startsWith("/dashboard") || pathname.startsWith("/ballot");

  useEffect(() => {
    let isMounted = true;
    const supabase = createClient();

    async function loadUser() {
      try {
        const {
          data: { user: currentUser },
        } = await supabase.auth.getUser();
        if (isMounted) setUser(currentUser ?? null);
      } catch {
        if (isMounted) setUser(null);
      } finally {
        if (isMounted) setIsAuthLoading(false);
      }
    }

    loadUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (isMounted) {
        setUser(session?.user ?? null);
        setIsAuthLoading(false);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleLogout() {
    setIsSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      setUser(null);
      router.push("/");
      router.refresh();
    } finally {
      setIsSigningOut(false);
    }
  }

  const isOnLoginPage = pathname === "/login";

  return (
    <div className="pointer-events-none sticky top-0 z-50 flex w-full justify-center px-3 pt-2.5 pb-3 sm:px-4 sm:pt-3 sm:pb-3">
      <header className="pointer-events-auto flex min-h-11 w-full max-w-5xl items-center justify-between gap-2 rounded-full border border-[var(--border)] bg-[var(--background-alt)]/95 px-2.5 py-1.5 shadow-sm shadow-black/20 backdrop-blur-md sm:w-auto sm:max-w-full sm:justify-center sm:gap-2.5 sm:px-3">
        <Link
          href="/"
          className="inline-flex shrink-0 items-center gap-2 rounded-full px-2 py-1 text-sm font-semibold tracking-tight whitespace-nowrap text-[var(--foreground)] transition-colors hover:text-[var(--primary)]"
        >
          <ShieldCheck
            className="h-4 w-4 shrink-0 text-[var(--primary)]"
            aria-hidden="true"
          />
          <span>Electys</span>
        </Link>

        <span
          className="hidden h-4 w-px shrink-0 bg-[var(--border)] sm:block"
          aria-hidden="true"
        />

        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <ThemeToggle />

          {isAuthLoading ? (
            <div
              aria-label="Loading session"
              className="h-8 w-16 shrink-0 animate-pulse rounded-full bg-[var(--surface-elevated)]"
            />
          ) : user ? (
            <div className="flex min-w-0 items-center gap-1.5">
              {isAdmin ? (
                <Link
                  href={inAdminArea ? "/" : "/admin"}
                  className="inline-flex h-8 shrink-0 items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap text-[var(--muted)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)] sm:px-3"
                >
                  {inAdminArea ? "Results" : "Console"}
                </Link>
              ) : (
                <Link
                  href={inVoterArea ? "/" : "/dashboard"}
                  className="inline-flex h-8 shrink-0 items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap text-[var(--muted)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--foreground)] sm:px-3"
                >
                  {inVoterArea ? "Results" : "Portal"}
                </Link>
              )}

              <span
                className="hidden max-w-[140px] truncate rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] text-[var(--muted)] md:inline-block lg:max-w-[180px]"
                title={user.email ?? undefined}
              >
                {user.email}
              </span>

              <button
                type="button"
                onClick={handleLogout}
                disabled={isSigningOut}
                title="Logout"
                aria-label="Logout"
                className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium whitespace-nowrap text-[var(--muted)] transition-colors hover:border-[var(--danger)]/50 hover:text-[var(--danger)] disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : isOnLoginPage ? (
            <Link
              href="/register"
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] px-3.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[var(--primary-hover)] hover:text-white"
            >
              Register
            </Link>
          ) : (
            <Link
              href="/login"
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] px-3.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[var(--primary-hover)] hover:text-white"
            >
              Login
            </Link>
          )}
        </div>
      </header>
    </div>
  );
}
