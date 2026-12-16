export function isAdminConfigValid(password?: string, sessionSecret?: string) {
  return Boolean(password?.trim() && sessionSecret?.trim());
}
