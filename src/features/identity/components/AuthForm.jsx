"use client";
import { useState, useEffect, useRef } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Feedback } from "@/components/feedback/Feedback";
import { submitAction } from "./submitAction";
const labels = {
  login: "Log in",
  signup: "Create account",
  verify: "Verify email",
  forgot: "Send reset link",
  reset: "Reset password",
  resend: "Resend verification",
};
export default function AuthForm({ mode }) {
  const router = useRouter();
  const token = useRef("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    if (location.hash) {
      token.current = location.hash.slice(1);
      history.replaceState(null, "", location.pathname);
    }
  }, []);
  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "login") {
        const result = await signIn("credentials", {
          ...data,
          redirect: false,
          callbackUrl: "/workspace",
        });
        if (!result?.ok || result.error) throw new Error();
        router.replace("/workspace");
        router.refresh();
        return;
      }
      if (["signup", "verify", "reset"].includes(mode)) data.token = token.current;
      await submitAction(mode, data);
      setNotice({
        text:
          mode === "verify"
            ? "Email verified. You can log in."
            : mode === "reset"
              ? "Password updated. Log in again."
              : "If eligible, check your email for a link.",
      });
    } catch (error) {
      setNotice({
        error: true,
        text:
          mode === "login"
            ? "Login failed. Check your credentials, verification and account access, or try again later."
            : error.message === "Invalid or expired link."
              ? "Invalid or expired link. Reopen your latest email or request a new link."
              : "Request failed. Check the details or try again later.",
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="grid gap-4" onSubmit={submit}>
      {mode === "signup" && (
        <label>
          Full name
          <Input name="displayName" autoComplete="name" maxLength={120} required />
        </label>
      )}
      {!["verify", "reset"].includes(mode) && (
        <label>
          Email
          <Input type="email" name="email" autoComplete="email" required />
        </label>
      )}
      {["login", "signup", "reset"].includes(mode) && (
        <label>
          Password
          <Input
            type="password"
            name="password"
            minLength={mode === "login" ? 1 : 15}
            maxLength={128}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
          />
          {mode !== "login" && <span className="text-sm">Use 15–128 characters.</span>}
        </label>
      )}
      {mode === "login" && (
        <label>
          <input type="checkbox" name="remember" value="true" /> Remember me for 30 days
        </label>
      )}
      {notice && <Feedback error={notice.error}>{notice.text}</Feedback>}
      <Button type="submit" disabled={busy}>
        {busy ? "Please wait…" : labels[mode]}
      </Button>
      {mode === "login" && (
        <div className="flex flex-wrap justify-between gap-2 text-sm text-primary underline">
          <Link href="/forgot-password">Forgot password?</Link>
          <Link href="/resend">Resend verification</Link>
        </div>
      )}
    </form>
  );
}
