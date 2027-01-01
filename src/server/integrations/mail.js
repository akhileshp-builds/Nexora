import "server-only";
import { Resend } from "resend";
const messages = {
  change: ["Confirm your Nexora email"],
  workspace: [
    "Join a Nexora workspace. Sign up here or log in and accept under Workspaces.",
    "signup",
  ],
  invite: ["Join Nexora", "signup"],
  verify: ["Verify your email", "verify"],
  reset: ["Reset your password", "reset-password"],
};
export async function sendLink(to, purpose, token) {
  const [subject, path] = messages[purpose];
  const { RESEND_API_KEY, MAIL_FROM, APP_ORIGIN } = process.env;
  if (!RESEND_API_KEY || !MAIL_FROM || !APP_ORIGIN) throw new Error("Email configuration missing");
  const { error } = await new Resend(RESEND_API_KEY).emails.send({
    from: MAIL_FROM,
    to,
    subject,
    text:
      purpose === "change"
        ? "Your Nexora email confirmation code is " +
          token +
          ". It expires in ten minutes. Ignore unexpected requests."
        : subject +
          "\n" +
          APP_ORIGIN +
          "/" +
          path +
          "#" +
          token +
          "\nUse this link once. Ignore this email if unexpected.",
  });
  if (error) throw new Error("Email unavailable");
}
