/** Operations that can create work or spend resources. Unknown roles fail closed. */
export function canOperateOrganization(role: unknown): boolean {
  return typeof role === "string" && ["owner", "admin", "manager", "member"].includes(role);
}
