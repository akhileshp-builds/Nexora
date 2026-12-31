import "server-only";
// Only process-generated identifiers and controlled HTTP outcomes enter logs.
export function logRequest(requestId, status, elapsedMs) {
  const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";
  console[level](
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      event: "http.request",
      requestId,
      status,
      elapsedMs,
    }),
  );
}
