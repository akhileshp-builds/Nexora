import "server-only";
export const SENTRY_DSN_PATTERN =
  /^https:\/\/[a-zA-Z0-9]+@o\d+\.ingest(?:\.[a-z0-9-]+)?\.sentry\.io\/\d+$/;
export const hosted = (env = process.env) => ["staging", "production"].includes(env.NEXORA_ENV);

export function assertTarget(env = process.env) {
  const { NEXORA_ENV: stage, MONGODB_URI: uri, APP_ORIGIN: origin } = env;
  const reject = () => {
    throw new Error("Invalid deployment target");
  };
  if (!hosted(env)) {
    if (env.VERCEL === "1" || (stage && stage !== "development")) reject();
    return;
  }
  const url = URL.parse(origin);
  if (!url || url.origin !== origin || url.protocol !== "https:" || env.NEXTAUTH_URL !== origin)
    reject();
  const db = URL.parse(uri);
  if (
    !db ||
    db.protocol !== "mongodb+srv:" ||
    db.pathname !== "/nexora_" + stage ||
    !db.hostname.endsWith(".mongodb.net") ||
    !db.username ||
    !db.password ||
    db.hash
  )
    reject();
  for (const key of db.searchParams.keys())
    if (!["retryWrites", "w", "appName", "authSource"].includes(key)) reject();
}

export function checkRelease(env = process.env) {
  assertTarget(env);
  if (!hosted(env)) throw Error("Set NEXORA_ENV to staging or production");
  const required = {
    NEXTAUTH_SECRET: /^\S{32,}$/,
    CRON_SECRET: /^[A-Za-z0-9_-]{32,}$/,
    ABLY_API_KEY: /^[^\s:]+:[^\s:]+$/,
    RESEND_API_KEY: /^re_\S+$/,
    MAIL_FROM: /^[^\r\n]+@[^\r\n]+$/,
    R2_ACCOUNT_ID: /^[0-9a-f]{32}$/,
    R2_BUCKET: /^[a-z0-9-]{3,63}$/,
    R2_ACCESS_KEY_ID: /^\S+$/,
    R2_SECRET_ACCESS_KEY: /^\S+$/,
    SENTRY_DSN: SENTRY_DSN_PATTERN,
  };
  if (env.VAPID_PUBLIC_KEY || env.VAPID_PRIVATE_KEY || env.VAPID_SUBJECT)
    Object.assign(required, {
      VAPID_PUBLIC_KEY: /^\S+$/,
      VAPID_PRIVATE_KEY: /^\S+$/,
      VAPID_SUBJECT: /^(mailto:|https:\/\/)\S+$/,
    });
  const invalid = Object.keys(required).filter((key) => !required[key].test(env[key] || ""));
  if (env.NEXTAUTH_SECRET === env.CRON_SECRET) invalid.push("CRON_SECRET");
  if (invalid.length) throw Error("Check deployment keys: " + invalid.join(", "));
}
