/** Retour du fournisseur : vérifie l'état, crée la session puis renvoie vers la page d'origine. */
import { createFileRoute } from "@tanstack/react-router";

const CLEAR_STATE = "__Host-uxilyse-oauth=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0";

function readState(cookieHeader: string) {
  const raw = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("__Host-uxilyse-oauth="))
    ?.slice("__Host-uxilyse-oauth=".length);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString()) as {
      p?: string;
      s?: string;
      v?: string;
      r?: string;
    };
    return parsed.p && parsed.s && parsed.v && parsed.r
      ? { provider: parsed.p, state: parsed.s, verifier: parsed.v, returnTo: parsed.r }
      : null;
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/api/oauth/$provider/callback")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { fetchProfile, findOrCreateUser, isOAuthProvider, publicOrigin } =
          await import("@/lib/oauth.server");
        const { createSessionToken, sessionCookieHeader } =
          await import("@/lib/account-session.server");
        const origin = publicOrigin(request);
        const url = new URL(request.url);
        const saved = readState(request.headers.get("cookie") ?? "");
        const returnTo = saved?.returnTo ?? "/";

        function back(code: string | null, token?: string) {
          const target = new URL(returnTo, origin);
          if (code) target.searchParams.set("auth_error", code);
          else target.searchParams.set("auth", "ok");
          const headers = new Headers({ Location: target.toString() });
          headers.append("Set-Cookie", CLEAR_STATE);
          if (token) headers.append("Set-Cookie", sessionCookieHeader(token));
          return new Response(null, { status: 302, headers });
        }

        if (!isOAuthProvider(params.provider)) return back("failed");
        if (url.searchParams.get("error")) return back("cancelled");
        const code = url.searchParams.get("code");
        if (
          !saved ||
          saved.provider !== params.provider ||
          saved.state !== url.searchParams.get("state") ||
          !code
        ) {
          return back("failed");
        }

        const profile = await fetchProfile(
          params.provider,
          code,
          `${origin}/api/oauth/${params.provider}/callback`,
          saved.verifier,
        );
        if (!profile) return back("failed");
        const user = await findOrCreateUser(params.provider, profile);
        if ("error" in user) return back(user.error);
        return back(null, await createSessionToken(user.id));
      },
    },
  },
});
