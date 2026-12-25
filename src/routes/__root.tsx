/**
 * Coquille HTML commune à toutes les routes : metadata, CSS, toaster et
 * outlet TanStack. Si toutes les pages sont touchées en même temps, commencer
 * par ce fichier puis vérifier styles.css.
 */
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { Toaster } from "sonner";
import { ScrollRuler } from "@/components/lumen/scroll-ruler";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import appCss from "../styles.css?url";

const APP_NAME = "Uxilyse";

function AppShell() {
  return (
    <html lang="fr" className="antialiased" data-theme="dark" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <PreviewHostBridge />
        <Outlet />
        <ScrollRuler />
        <Toaster
          position="top-center"
          offset={{ top: "max(1rem, env(safe-area-inset-top))" }}
          mobileOffset={{ top: "max(0.75rem, env(safe-area-inset-top))", left: 16, right: 16 }}
          toastOptions={{
            duration: 4500,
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
      { title: `${APP_NAME} · Audit UX et UI` },
      {
        name: "description",
        content:
          "Uxilyse audite l'UX et l'UI de n'importe quel site ou application, à partir d'un lien ou de captures d'écran.",
      },
      { property: "og:site_name", content: APP_NAME },
      { property: "og:locale", content: "fr_FR" },
      { name: "theme-color", content: "#080d18" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: APP_NAME },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "format-detection", content: "telephone=no" },
    ],
    // Mode sombre par défaut : on applique le choix enregistré avant le premier affichage
    // pour éviter tout flash quand quelqu'un a explicitement choisi le mode clair.
    scripts: [
      {
        children: `try{if(localStorage.getItem("uxilyse.theme")==="light"){var d=document.documentElement;d.dataset.theme="light";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content","#f5f5f7")}}catch(e){}`,
      },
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
