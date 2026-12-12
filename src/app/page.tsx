import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import LiveResultsView from "@/components/results/LiveResultsView";
import { createClient } from "@/lib/supabase/server";

async function HeroActions() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
      {!user && (
        <>
          <Link
            href="/register"
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#10B981] px-5 py-2.5 text-sm font-semibold text-[#090D0B] transition-colors hover:bg-[#22C55E] sm:w-auto"
          >
            <span>Register to Vote</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>

          <Link
            href="/login"
            className="inline-flex w-full items-center justify-center rounded-lg border border-[#1F2E26] bg-[#090D0B] px-5 py-2.5 text-sm font-medium text-[#F3F4F6] transition-colors hover:border-[#10B981]/60 hover:text-[#22C55E] sm:w-auto"
          >
            Sign in to Dashboard
          </Link>
        </>
      )}

      <Link
        href="/faq"
        className="inline-flex w-full items-center justify-center rounded-lg border border-[#1F2E26] bg-[#090D0B] px-5 py-2.5 text-sm font-medium text-[#F3F4F6] transition-colors hover:border-[#10B981]/60 hover:text-[#22C55E] sm:w-auto"
      >
        FAQ
      </Link>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8">
      {/* CTA Hero Banner */}
      <section
        aria-labelledby="hero-heading"
        className="ems-card relative mb-8 overflow-hidden p-8 text-center sm:p-12"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-48 w-96 rounded-full bg-[#10B981]/15 blur-3xl"
        />

        <div className="relative mx-auto max-w-2xl">
         <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/50 bg-emerald-400/15 px-4 py-2 text-sm font-bold tracking-wide text-emerald-300 shadow-lg shadow-emerald-500/10">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Verified Digital Election Portal
          </span>

          <h1
            id="hero-heading"
            className="mt-4 text-3xl font-bold tracking-tight text-[#F3F4F6] sm:text-4xl"
          >
            Make Your Vote Count—Securely &amp; Transparently
          </h1>

          <p className="mt-3 text-sm text-[#9CA3AF] sm:text-base">
            Register with your CNIC and email in minutes to verify your
            eligibility, or sign in to cast your ballot and monitor live
            election tallies.
          </p>

          <Suspense
            fallback={
              <div className="mt-6 flex justify-center">
                <Link
                  href="/faq"
                  className="inline-flex w-full items-center justify-center rounded-lg border border-[#1F2E26] bg-[#090D0B] px-5 py-2.5 text-sm font-medium text-[#F3F4F6] transition-colors hover:border-[#10B981]/60 hover:text-[#22C55E] sm:w-auto"
                >
                  FAQ
                </Link>
              </div>
            }
          >
            <HeroActions />
          </Suspense>
        </div>
      </section>

      {/* Live Election Results */}
      <LiveResultsView />
    </div>
  );
}
