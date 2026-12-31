"use client";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
export default function ErrorPage({ reset }) {
  return (
    <main className="grid min-h-dvh place-content-center gap-5 p-5 text-center">
      <h1 className="text-xl font-semibold">Unable to load this workspace</h1>
      <Button onClick={reset}>Try again</Button>
      <Link href="/workspace" className="underline">
        Choose another workspace
      </Link>
    </main>
  );
}
