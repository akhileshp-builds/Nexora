import Link from "next/link";
import Brand from "./Brand";
import ThemeSelector from "./ThemeSelector";
export default function PublicShell({ children }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-card focus:p-3"
      >
        Skip to content
      </a>
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Brand />
          <nav aria-label="Public navigation" className="flex items-center gap-3 sm:gap-6">
            <Link href="/login" className="text-sm font-medium hover:underline">
              Login
            </Link>
            <Link href="/signup" className="text-sm font-medium hover:underline">
              Signup
            </Link>
            <ThemeSelector />
          </nav>
        </div>
      </header>
      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-5 py-5 text-sm text-muted-foreground sm:px-8">
          <span>© Nexora</span>
          <span>Project management · Team collaboration</span>
        </div>
      </footer>
    </div>
  );
}
