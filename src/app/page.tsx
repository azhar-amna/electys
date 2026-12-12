import Link from "next/link";
import { createClient } from "@/utils/supabase/server"; // adjust path to your Supabase server helper

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <section className="hero">
      <h1>Make Your Vote Count—Securely & Transparently</h1>
      <p>
        Register with your CNIC and email in minutes to verify your eligibility,
        or sign in to cast your ballot and monitor live election tallies.
      </p>

      <div className="flex flex-wrap items-center gap-3">
        {/* Only show registration & sign-in CTAs when NOT logged in */}
        {!user && (
          <>
            <Link href="/register" className="btn-primary">
              Register to Vote
            </Link>
            <Link href="/login" className="btn-secondary">
              Sign in to Dashboard
            </Link>
          </>
        )}

        {/* Keep FAQ visible for everyone */}
        <Link href="/faq" className="btn-outline">
          FAQ
        </Link>
      </div>
    </section>
  );
}
