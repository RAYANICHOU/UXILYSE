# Project guidelines

## Build and test

- Install dependencies with `npm install`.
- Start the local app with `npm run dev`.
- Run `npm run typecheck`, `npm run lint`, and `npm test` before handing off changes.
- Keep server secrets in `.env.local`; never put them in browser-visible `VITE_` variables.

## Application structure

- `src/routes/` defines pages; `src/components/` contains UI; `src/lib/` contains shared logic.
- `src/routeTree.gen.ts` is generated. Change routes in `src/routes/` instead.
- See `docs/code-map.md` for the audit flow and environment setup.

## Execution loop

1. Read the relevant source, tests, and documentation before editing.
2. Make a focused change and update directly related documentation.
3. Run the narrowest relevant test, then typecheck and lint when applicable.
4. Do not expose server-only modules or secrets to client code.
5. Keep generated build output out of source changes unless the task explicitly needs a deployment artifact.
6. **Brand-asset pass:** For a custom Open Graph card or game banner, follow `.grok/skills/og/SKILL.md`. The pass may take up to 10 minutes and marks in-progress work at `/workspace/.grok/og-pending`; that marker expires after 10 minutes. Never `wait_tasks` and never `get_task_output` for this pass; continue the application work and finish without polling.
7. Verify the final behavior and summarize what changed, what was tested, and anything still blocked.
