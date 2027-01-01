export const personas = ["admin", "manager", "member", "viewer"];
export const workspaceName = "Nexora UAT 20";
export const emailFor = (role) => "uat20-" + role + "@example.test";
export function passwords(env) {
  const values = personas.map((role) => env["UAT_" + role.toUpperCase() + "_PASSWORD"]);
  if (
    values.some((p) => !p || p.length < 24 || p.length > 128) ||
    new Set(values).size !== values.length
  )
    throw Error("Supply four distinct UAT credentials");
  return Object.fromEntries(personas.map((r, i) => [r, values[i]]));
}
