import Link from "next/link";
import PublicShell from "@/components/layout/PublicShell";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import AuthForm from "./AuthForm";
export default function AuthLayout({ signup = false, mode = signup ? "signup" : "login" }) {
  const titles = {
    signup: "Create your account",
    login: "Welcome back",
    forgot: "Forgot password",
    reset: "Reset password",
    verify: "Verify email",
    resend: "Resend verification",
  };
  return (
    <PublicShell>
      <div className="grid flex-1 place-items-center px-5 py-12">
        <Card className="w-full max-w-md">
          <CardHeader>
            <h1 className="text-2xl font-semibold tracking-tight">{titles[mode]}</h1>
            {signup && <p>Open your invitation email to create an account.</p>}
          </CardHeader>
          <CardContent className="space-y-5">
            <AuthForm mode={mode} />
            <p className="text-center text-sm text-muted-foreground">
              {mode !== "login" ? "Already have an account? " : "New to Nexora? "}
              <Link
                href={mode !== "login" ? "/login" : "/signup"}
                className="font-medium text-primary underline underline-offset-4"
              >
                {mode !== "login" ? "Login" : "Signup"}
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </PublicShell>
  );
}
