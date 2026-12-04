export function isAdminConfigValid(password?: string, sessionSecret?: string) {
  return (
    password !== undefined &&
    password.length >= 16 &&
    sessionSecret !== undefined &&
    sessionSecret.length >= 32
  );
}
