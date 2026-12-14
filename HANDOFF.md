# Seismo — Local Setup Handoff

Seismo is a multi-tenant deal-intelligence app. Each sales deal is a "seismic event": it has a magnitude, a phase, shocks, action items, and friction signals. Owners ("seismologists") manage a book of deals.

This archive contains the full source code: the frontend, the backend API, the database schema, and the shared API contract.

---

## 1. What's in the box

```
.
├── artifacts/
│   ├── web/              React + Vite frontend (the Seismo app)
│   ├── api-server/       Express 5 backend (REST API under /api)
│   └── mockup-sandbox/   Optional design-preview playground (not needed to run the app)
├── lib/
│   ├── api-spec/         openapi.yaml — the source of truth for every API endpoint
│   ├── api-client-react/ Generated React Query hooks (used by the frontend)
│   ├── api-zod/          Generated Zod validators (used by the backend)
│   └── db/               Drizzle ORM schema + Postgres connection
├── scripts/              Utility scripts workspace
├── pnpm-workspace.yaml   Workspace + dependency catalog
└── package.json          Root scripts (typecheck, build)
```

### Stack
- Node.js 24, pnpm 10 (monorepo with pnpm workspaces), TypeScript 5.9
- Frontend: React, Vite, Tailwind CSS v4, shadcn/ui, TanStack Query, wouter (routing)
- Backend: Express 5, pino logging, esbuild bundle
- Database: PostgreSQL + Drizzle ORM
- Auth: Clerk (`@clerk/react` on the frontend, `@clerk/express` on the backend)
- API contract: OpenAPI 3 + Orval codegen

---

## 2. Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 24.x | `node -v` |
| pnpm | 10.16 or newer | `corepack enable && corepack prepare pnpm@10 --activate` or `npm i -g pnpm@10` |
| PostgreSQL | 14+ | Local install, Docker, or a hosted DB (Neon, Supabase, RDS, …) |
| Clerk account | — | Free at https://clerk.com — you need your own application keys (see step 4) |

---

## 3. Install dependencies

```bash
pnpm install
```

Use pnpm only; the root `preinstall` script blocks npm and yarn.
`pnpm-workspace.yaml` sets `minimumReleaseAge: 1440`, which blocks package versions published less than 24 hours ago. This protects against supply-chain attacks, so leave it in place.

---

## 4. Set up authentication (Clerk)

On Replit, this app used a Replit-managed Clerk instance. Those keys are tied to the Replit environment, so **create your own Clerk application** for local work:

1. Sign up at https://dashboard.clerk.com and create an application.
2. Turn on the sign-in methods you want (email, Google, and so on).
3. Copy the **Publishable key** (`pk_test_...`) and **Secret key** (`sk_test_...`) from *API Keys*.

Existing users do not need to be migrated. The backend automatically creates a workspace (tenant) for each user the first time they sign in.

---

## 5. Environment variables

Copy the example files and fill them in:

```bash
cp artifacts/api-server/.env.example artifacts/api-server/.env
cp artifacts/web/.env.example        artifacts/web/.env
```

**Backend (`artifacts/api-server/.env`)**

| Variable | Example | Purpose |
|---|---|---|
| `PORT` | `8080` | Port the API listens on |
| `DATABASE_URL` | `postgres://user:pass@localhost:5432/seismo` | Postgres connection string |
| `CLERK_SECRET_KEY` | `sk_test_...` | Verifies signed-in users |
| `CLERK_PUBLISHABLE_KEY` | `pk_test_...` | Used by the Clerk middleware |
| `SESSION_SECRET` | any long random string | Reserved for session signing |
| `NODE_ENV` | `development` | Keep as `development` locally (disables the production-only Clerk proxy) |

**Frontend (`artifacts/web/.env`)**

| Variable | Example | Purpose |
|---|---|---|
| `PORT` | `5173` | Vite dev server port |
| `BASE_PATH` | `/` | URL prefix the app is served under |
| `VITE_CLERK_PUBLISHABLE_KEY` | `pk_test_...` | Clerk key for the browser |

The scripts don't load `.env` files automatically. Either export the variables in your shell, or use a loader:

```bash
# simplest: export into your shell, then run
set -a; source artifacts/api-server/.env; set +a
```

---

## 6. Create the database schema

Create an empty database (for example `createdb seismo`), then push the Drizzle schema:

```bash
export DATABASE_URL=postgres://user:pass@localhost:5432/seismo
pnpm --filter @workspace/db run push
```

This creates the tables `tenants`, `users`, `owners`, `deals`, `shocks`, `action_items`, and `friction_signals`. No seed data is required.

---

## 7. Connect the frontend to the backend (one-time local change)

On Replit, a shared reverse proxy sends `/api/*` to the backend and everything else to the frontend, on a single domain. The frontend therefore calls `/api/...` with relative URLs.

Locally, add a Vite dev proxy so the same thing happens. In `artifacts/web/vite.config.ts`, add a `proxy` entry to the existing `server` block:

```ts
server: {
  port,
  strictPort: true,
  host: "0.0.0.0",
  allowedHosts: true,
  proxy: {
    "/api": { target: "http://localhost:8080", changeOrigin: true },
  },
  fs: { strict: true },
},
```

(Use whatever `PORT` you gave the API server.)

For production, either serve both behind one domain with a reverse proxy (nginx, Caddy, a load balancer) that routes `/api` to the API, or host them separately and call `setBaseUrl("https://your-api-host")` from `@workspace/api-client-react` at frontend startup. If you host them separately, also add the frontend's domain to Clerk's allowed origins.

---

## 8. Run it

Use two terminals:

```bash
# Terminal 1 — API (builds with esbuild, then starts)
set -a; source artifacts/api-server/.env; set +a
pnpm --filter @workspace/api-server run dev
# → check: curl http://localhost:8080/api/healthz
```

```bash
# Terminal 2 — Frontend
set -a; source artifacts/web/.env; set +a
pnpm --filter @workspace/web run dev
# → open http://localhost:5173
```

Sign up or sign in through Clerk. A tenant is created automatically and you land on the dashboard.

Optional design playground:
```bash
PORT=5174 BASE_PATH=/ pnpm --filter @workspace/mockup-sandbox run dev
```

---

## 9. Everyday commands

| Command | What it does |
|---|---|
| `pnpm run typecheck` | Full typecheck across all packages |
| `pnpm --filter @workspace/api-spec run codegen` | Regenerate API hooks and Zod schemas after editing `lib/api-spec/openapi.yaml` |
| `pnpm --filter @workspace/db run push` | Apply schema changes in `lib/db/src/schema/` to the database |
| `pnpm --filter @workspace/api-server run build` | Production bundle → `artifacts/api-server/dist/index.mjs` |
| `PORT=5173 BASE_PATH=/ pnpm --filter @workspace/web run build` | Production static build → `artifacts/web/dist/public` |
| `pnpm --filter @workspace/api-server run start` | Run the built API |

### Workflow for adding a feature
1. Add or modify the endpoint in `lib/api-spec/openapi.yaml`.
2. Run codegen.
3. If needed, add or modify tables in `lib/db/src/schema/` and run `push`.
4. Implement the route in `artifacts/api-server/src/routes/` (validate with the generated Zod schemas from `@workspace/api-zod`).
5. Use the generated hook (`use…`) from `@workspace/api-client-react` in the frontend.

---

## 10. Architecture notes

- **Multi-tenancy:** Every data table has a `tenant_id`. The `requireTenant` middleware resolves the signed-in Clerk user to a tenant (creating one on first sign-in). Every query filters by that tenant, and owner joins and owner IDs are also checked against the tenant so no data leaks between tenants.
- **Auth helper:** Route handlers read the tenant through `getTenantAuth(req)` (`artifacts/api-server/src/lib/getTenantAuth.ts`).
- **IDs:** Prefixed string IDs (`deal_…`, `act_…`) generated in `artifacts/api-server/src/lib/ids.ts`.
- **Clerk proxy:** `clerkProxyMiddleware` runs only when `NODE_ENV=production`. It was built for Replit's hosting. In your own production setup you can remove it and use Clerk's standard domain configuration.
- **`workspace` TS condition:** `tsconfig.base.json` uses `customConditions: ["workspace"]` so packages resolve each other's TypeScript source directly. Keep it in place.

---

## 11. Replit-specific bits you can ignore or remove

- `@replit/vite-plugin-cartographer`, `@replit/vite-plugin-dev-banner`: only load when `REPL_ID` is set, so they do nothing locally.
- `@replit/vite-plugin-runtime-error-modal`: a harmless dev error overlay. Keep it or remove it.
- `replit.md`: project notes from the Replit workspace.

---

## 12. Troubleshooting

| Symptom | Fix |
|---|---|
| `PORT environment variable is required` | Export `PORT` (and `BASE_PATH` for the web app) before running |
| `DATABASE_URL must be set` | Export `DATABASE_URL` in the shell running the API or `db push` |
| `Missing VITE_CLERK_PUBLISHABLE_KEY` | Set it in the web app's environment, then restart Vite |
| API calls return HTML / 404 | The Vite `/api` proxy from step 7 is missing, or the API isn't running |
| 401 on every API call | The frontend and backend Clerk keys come from different Clerk applications |
| `ERR_PNPM_...minimumReleaseAge` | A dependency version is under 24 hours old. Wait, or pin an older version |
