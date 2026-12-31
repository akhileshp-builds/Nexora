import { z } from "zod";
export const email = z.string().trim().toLowerCase().max(254).email();
const password = z.string().min(15).max(128);
const token = z.string().regex(/^[\w-]{43}$/);
export const schemas = {
  signup: z.strictObject({
    email,
    password,
    token,
    displayName: z.string().trim().min(1).max(120),
  }),
  verify: z.strictObject({ token }),
  reset: z.strictObject({ token, password }),
  forgot: z.strictObject({ email }),
  resend: z.strictObject({ email }),
  invite: z.strictObject({ email }),
  activate: z.strictObject({ email }),
  deactivate: z.strictObject({ email }),
  "logout-all": z.strictObject({}),
};
