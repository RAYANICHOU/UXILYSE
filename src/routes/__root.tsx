/**
 * Coquille HTML commune à toutes les routes : metadata, CSS, toaster et
 * outlet TanStack. Si toutes les pages sont touchées en même temps, commencer
 * par ce fichier puis vérifier styles.css.
 */
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { Toaster } from "sonner";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import appCss from "../styles.css?url";

const APP_NAME = "Uxilyse";

function AppShell() {
  return (
    <html lang="fr" className="antialiased" data-theme="light">
      <head>
        <HeadContent />
      </head>
      <body>
        <PreviewHostBridge />
        <Outlet />
        <Toaster
          position="top-center"
          toastOptions={{
            className:
              "!bg-ink !text-bg !border-0 !rounded-full !px-4 !py-3 !shadow-[var(--shadow-soft)] !text-sm",
          }}
        />
        <Scripts />
      </body>
    </html>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: APP_NAME },
      {
        name: "description",
        content:
          "Uxilyse audite l'UX et l'UI de n'importe quel site ou application, à partir d'un lien ou de captures d'écran.",
      },
      { name: "theme-color", content: "#f5f5f7" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
    ],
  }),
  component: AppShell,
});
