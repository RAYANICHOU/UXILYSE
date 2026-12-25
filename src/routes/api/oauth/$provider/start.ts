/** Démarre la connexion Google ou Facebook : pose l'état de sécurité puis redirige vers le fournisseur. */
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/oauth/$provider/start")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { authorizeUrl, isOAuthProvider, newOAuthState, publicOrigin } =
          await import("@/lib/oauth.server");
        const origin = publicOrigin(request);
        if (!isOAuthProvider(params.provider)) return Response.redirect(`${origin}/compte`, 302);

        const requested = new URL(request.url).searchParams.get("returnTo") ?? "/";
        // Seuls les chemins internes sont acceptés, pour éviter une redirection vers un autre site.
        const returnTo = requested.startsWith("/") && !requested.startsWith("//") ? requested : "/";

        const { state, verifier, challenge } = newOAuthState();
        const target = authorizeUrl(
          params.provider,
          `${origin}/api/oauth/${params.provider}/callback`,
          state,
          challenge,
        );
        if (!target)
          return Response.redirect(`${origin}${returnTo}?auth_error=not_configured`, 302);

        const payload = Buffer.from(
          JSON.stringify({ p: params.provider, s: state, v: verifier, r: returnTo }),
        ).toString("base64url");
        const headers = new Headers({ Location: target });
        headers.append(
          "Set-Cookie",
          `__Host-uxilyse-oauth=${payload}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
        );
        return new Response(null, { status: 302, headers });
      },
    },
  },
});
