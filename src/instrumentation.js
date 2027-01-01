export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getConfig } = await import("@/server/env/config");
    try {
      getConfig();
      const { hosted, checkRelease } = await import("@/server/env/release");
      if (hosted()) checkRelease();
    } catch {
      const { monitor } = await import("@/server/logging/monitor");
      await monitor("configuration.failure");
      console.warn(
        JSON.stringify({
          level: "warn",
          event: "release.configuration_unavailable",
          timestamp: new Date().toISOString(),
        }),
      );
    }
  }
}
export async function onRequestError() {
  console.error(JSON.stringify({ event: "render.failure" }));
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { monitor } = await import("@/server/logging/monitor");
    await monitor("render.failure");
  }
}
