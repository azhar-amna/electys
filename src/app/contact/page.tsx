
export default function ContactPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-4 py-12">
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-bold text-[var(--foreground)] sm:text-4xl">
          Contact Us
        </h1>

        <p className="mt-3 text-sm text-[var(--muted)] sm:text-base">
          Have a question or need assistance? Send us a message.
          We are here to help.
        </p>
      </div>

      <div className="mx-auto max-w-2xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-lg sm:p-8">
        <h2 className="mb-6 text-xl font-semibold text-[var(--foreground)]">
          Send Us a Message
        </h2>

        <form className="space-y-5">
          <div>
            <label className="mb-2 block text-sm font-medium text-[var(--foreground)]">
              Full Name
            </label>
            <input
              type="text"
              placeholder="Enter your full name"
              required
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-4 py-3 text-[var(--foreground)] placeholder:text-[var(--dim)] outline-none focus:border-[var(--primary)]"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-[var(--foreground)]">
              Email Address
            </label>
            <input
              type="email"
              placeholder="Enter your email"
              required
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-4 py-3 text-[var(--foreground)] placeholder:text-[var(--dim)] outline-none focus:border-[var(--primary)]"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-[var(--foreground)]">
              Subject
            </label>
            <input
              type="text"
              placeholder="Enter message subject"
              required
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-4 py-3 text-[var(--foreground)] placeholder:text-[var(--dim)] outline-none focus:border-[var(--primary)]"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-[var(--foreground)]">
              Message
            </label>
            <textarea
              rows={5}
              placeholder="Write your message here..."
              required
              className="w-full resize-y rounded-lg border border-[var(--border)] bg-[var(--background)] px-4 py-3 text-[var(--foreground)] placeholder:text-[var(--dim)] outline-none focus:border-[var(--primary)]"
            />
          </div>

          <button
            type="button"
            disabled
            className="w-full rounded-lg bg-[var(--primary)] px-5 py-3 font-semibold text-white opacity-70"
          >
            Send Message (Coming Soon)
          </button>
        </form>
      </div>
    </main>
  );
}
