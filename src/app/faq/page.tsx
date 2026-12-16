const FAQS = [
  {
    q: "How do I register as a voter?",
    a: "Click Register, enter your CNIC and email, and submit. An admin will review your request and approve it.",
  },
  {
    q: "Why is my account still pending?",
    a: "Admins approve voters manually. You can vote only after your account is approved.",
  },
  {
    q: "How do I cast my vote?",
    a: "Log in, open your dashboard, choose an active election, select your candidate, and confirm.",
  },
  {
    q: "Can I change my vote after submitting?",
    a: "No. Each vote is final once confirmed, so check your choice before submitting.",
  },
  {
    q: "Can I vote in more than one election?",
    a: "Yes, but only once in each election.",
  },
  {
    q: "Is my vote secret?",
    a: "Yes. Your choice is not shown to other voters or candidates.",
  },
  {
    q: "When can I see the results?",
    a: "Live tallies are shown on the Results page while an election is active.",
  },
  
];

export default function FaqPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10">
      
<p className="mt-3 text-sm font-medium text-[var(--muted)]">
  <span className="inline-block rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5">
    Quick answers about voting on Electys.
  </span>
</p>

<h1 className="text-3xl font-bold text-[var(--foreground)]">
  <span className="inline-block rounded-md bg-[var(--primary)] px-3 py-1 text-white">
    Frequently Asked Questions
  </span>
</h1>


      <div className="mt-8 flex flex-col gap-3">
        {FAQS.map((item) => (
          <details
            key={item.q}
            className="group rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-[var(--foreground)]">
              {item.q}
              <span className="ml-4 text-lg text-[var(--primary)] transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
           <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
              {item.a}
            </p>
          </details>
        ))}
      </div>
    </div>
  );
}
