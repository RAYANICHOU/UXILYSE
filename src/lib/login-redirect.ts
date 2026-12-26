const LOGIN_PATH =
  /\/(?:log-?in|sign-?in|connexion|se-connecter|auth|account\/login|wp-login\.php)(?:\/|$|\.)/i;

/** Vrai si l'adresse demandée n'est pas une page de connexion mais que le site nous y a envoyés. */
export function redirectedToLogin(requested: URL, landed: string): boolean {
  try {
    const final = new URL(landed);
    return LOGIN_PATH.test(final.pathname) && !LOGIN_PATH.test(requested.pathname);
  } catch {
    return false;
  }
}
