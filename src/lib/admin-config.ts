export const ADMIN_PASSWORD_MIN_LENGTH = 15;
export const ADMIN_SESSION_SECRET_MIN_LENGTH = 32;

export function isAdminConfigValid(password?: string, sessionSecret?: string) {
  return (
    (password?.trim().length ?? 0) >= ADMIN_PASSWORD_MIN_LENGTH &&
    (sessionSecret?.trim().length ?? 0) >= ADMIN_SESSION_SECRET_MIN_LENGTH
  );
}
