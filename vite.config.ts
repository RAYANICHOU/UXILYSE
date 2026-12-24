import { copyFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
// @ts-expect-error JS plugin alongside the TS vite config
import { grokPwaPlugin } from "./scripts/grok-pwa-plugin.mjs";
// @ts-expect-error JS plugin alongside the TS vite config
import { appEnvPlugin } from "./scripts/app-env-plugin.mjs";
import { isMigrationFile } from "./scripts/migration-plan.mjs";

/** The files `src/lib/db.ts` globs — same directory, same non-recursive scope. */
function hasGlobbedMigrations(root: string): boolean {
  try {
    return readdirSync(join(root, "migrations")).some(isMigrationFile);
  } catch {
    return false;
  }
}

/** PGlite loads its PostgreSQL runtime assets next to its emitted module. */
function pgliteRuntimeAssetsPlugin(): Plugin {
  return {
    name: "app-builder:pglite-runtime-assets",
    apply: "build",
    buildApp: {
      order: "post",
      handler() {
        const root = process.cwd();
        const functionsDir = join(root, ".vercel/output/functions");
        if (!existsSync(functionsDir)) {
          throw new Error(
            "[app-builder] Vercel functions output is missing; PGlite runtime assets cannot be packaged.",
          );
        }

        let pgliteFunctionCount = 0;
        for (const entry of readdirSync(functionsDir, { withFileTypes: true })) {
          if (!entry.isDirectory()) continue;
          const libsDir = join(functionsDir, entry.name, "_libs");
          if (!existsSync(join(libsDir, "electric-sql__pglite.mjs"))) continue;
          pgliteFunctionCount += 1;
          for (const asset of ["pglite.data", "pglite.wasm", "initdb.wasm"]) {
            const source = join(root, "node_modules/@electric-sql/pglite/dist", asset);
            const destination = join(libsDir, asset);
            copyFileSync(source, destination);
            if (!existsSync(destination)) {
              throw new Error(`[app-builder] Failed to package PGlite runtime asset: ${asset}`);
            }
          }
          console.info(`[app-builder] Packaged PGlite runtime assets in ${entry.name}/_libs.`);
        }

        if (pgliteFunctionCount === 0) {
          throw new Error(
            "[app-builder] PGlite server bundle was not found in Vercel output; runtime assets were not packaged.",
          );
        }
      },
    },
  };
}

/**
 * Finish PGLite bootstrap during dev-server setup (before traffic). Vite awaits
 * async `configureServer` hooks. Production: `src/lib/db` kicks `ensureDbReady`
 * on import.
 *
 * Vite awaiting the hook puts this on time-to-first-render, so an app with no
 * migrations — no schema to apply — skips it entirely rather than paying for a
 * PGLite instance it never queries.
 */
function pgliteBootstrapPlugin(): Plugin {
  return {
    name: "app-builder:pglite-bootstrap",
    apply: "serve",
    async configureServer(server) {
      if (!hasGlobbedMigrations(server.config.root)) return;
      try {
        const mod = (await server.ssrLoadModule("/src/lib/db.ts")) as {
          ensureDbReady?: () => Promise<void>;
        };
        if (typeof mod.ensureDbReady === "function") {
          await mod.ensureDbReady();
        }
      } catch (err) {
        console.error("[app-builder] DB bootstrap failed:", err);
        throw err;
      }
    },
  };
}

// `0.0.0.0:8080` is the live-preview contract — don't change host/port.
// The dev server starts once `src/router.tsx` and `src/routes/` exist — see
// AGENTS.md § "First scaffold".
export default defineConfig(({ command, isPreview }) => ({
  server: {
    host: "0.0.0.0",
    port: 8080,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port: 8081,
    strictPort: true,
  },
  resolve: { tsconfigPaths: true },
  plugins: [
    pgliteBootstrapPlugin(),
    // Dev-only /__app-env, read by scripts/check-auth-invariant.mjs.
    appEnvPlugin(),
    // PWA head + ?install=1 tutorial page; runs before Start/Nitro.
    grokPwaPlugin(),
    tailwindcss(),
    tanstackStart(),
    ...(command === "build" || isPreview
      ? [
          nitro({
            preset: "vercel",
            // Auto-registers server/middleware/* (the PWA install page +
            // manifest + head-tag middleware). Nitro v3 defaults serverDir to
            // false, so removing this silently unwires /?install=1 on deploys.
            serverDir: "./server",
            // Un audit enchaîne chargement des pages + appels IA (jusqu'à ~95 s chacun) :
            // sans durée explicite, la fonction peut être coupée en cours de route.
            vercel: {
              functions: { maxDuration: 120 },
            },
          }),
        ]
      : []),
    viteReact(),
    pgliteRuntimeAssetsPlugin(),
  ],
}));
