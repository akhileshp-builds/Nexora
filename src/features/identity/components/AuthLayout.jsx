import Link from "next/link";
import PublicShell from "@/components/layout/PublicShell";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Feedback } from "@/components/feedback/Feedback";
export default function AuthLayout({ signup = false }) {
  return (
    <PublicShell>
      <div className="grid flex-1 place-items-center px-5 py-12">
        <Card className="w-full max-w-md">
          <CardHeader>
            <h1 className="text-2xl font-semibold tracking-tight">
              {signup ? "Create your account" : "Welcome back"}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {signup
                ? "Workspace access requires an invitation."
                : "Sign in to your Nexora account."}
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            <Feedback>Account access will be enabled in Phase 03.</Feedback>
            <fieldset disabled aria-label="Account details" className="space-y-4">
              {signup && (
                <label className="block space-y-2 text-sm font-medium">
                  Full name
                  <Input autoComplete="name" placeholder="Your name" />
                </label>
              )}
              <label className="block space-y-2 text-sm font-medium">
                Email
                <Input type="email" autoComplete="email" placeholder="you@example.com" />
              </label>
              <label className="block space-y-2 text-sm font-medium">
                Password
                <Input
                  type="password"
                  autoComplete={signup ? "new-password" : "current-password"}
                />
              </label>
              <Button disabled className="w-full">
                {signup ? "Create account" : "Log in"}
              </Button>
            </fieldset>
            <p className="text-center text-sm text-muted-foreground">
              {signup ? "Already have an account? " : "New to Nexora? "}
              <Link
                href={signup ? "/login" : "/signup"}
                className="font-medium text-primary underline underline-offset-4"
              >
                {signup ? "Login" : "Signup"}
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </PublicShell>
  );
}
