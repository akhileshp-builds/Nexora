"use client";
export default function GlobalError({ reset }) {
  return (
    <html lang="en">
      <body>
        <main>
          <h1>Nexora couldn’t load</h1>
          <button type="button" onClick={reset}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
