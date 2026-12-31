import "server-only";
const errors = {
  CONFLICT: [409, "Already exists or changed. Refresh and try again."],
  NOT_FOUND: [404, "Workspace unavailable."],
  DELIVERY_FAILED: [503, "Invitation saved. Delivery failed. Use Resend to try again."],
  INVALID_LINK: [400, "Invalid or expired link."],
  FORBIDDEN: [403, "Access denied."],
  UNAUTHENTICATED: [401, "Sign in required."],
  RATE_LIMITED: [429, "Try again later."],
  INVALID_REQUEST: [400, "Invalid request."],
  VALIDATION_FAILED: [422, "Check the submitted fields."],
  TOO_LARGE: [413, "Request is too large."],
  UNAVAILABLE: [503, "Service unavailable."],
  INTERNAL: [500, "Something went wrong."],
};
export class ApiError extends Error {
  constructor(code, fields) {
    const [status, message] = Object.hasOwn(errors, code) ? errors[code] : errors.INTERNAL;
    super(message);
    this.status = status;
    this.code = Object.hasOwn(errors, code) ? code : "INTERNAL";
    this.fields = fields;
  }
}
