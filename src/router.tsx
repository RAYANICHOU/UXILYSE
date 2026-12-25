import { createRouter } from "@tanstack/react-router";
import { AppErrorComponent } from "@/lib/error-component";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({
    routeTree,
    defaultErrorComponent: AppErrorComponent,
    // Navigation fluide : fondu entre les pages, préchargement au survol/toucher, retour à la même position.
    defaultViewTransition: true,
    defaultPreload: "intent",
    scrollRestoration: true,
  });
}
