export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getConfig } = await import("@/server/env/config");
    try {
      getConfig();
    } catch {
      console.warn(
        JSON.stringify({
          level: "warn",
          event: "database.configuration_unavailable",
          timestamp: new Date().toISOString(),
        }),
      );
    }
  }
}
