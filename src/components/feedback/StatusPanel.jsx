export default function StatusPanel({ title, children }) {
  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <section className="w-full max-w-md rounded-lg border bg-card p-8 shadow-xs">
        <div className="mb-10 flex items-center gap-2 text-xl font-bold tracking-tight">
          <svg aria-hidden="true" className="size-7 text-primary" viewBox="0 0 32 32" fill="none">
            <path
              d="M4 26L11 6L21 26L28 6"
              stroke="currentColor"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Nexora
        </div>
        <h1 className="mb-3 text-2xl font-semibold tracking-tight">{title}</h1>
        {children}
      </section>
    </main>
  );
}
