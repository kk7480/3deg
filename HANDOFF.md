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

This creates the tables `tenants`, `users`, `owners`, `deals`, `shocks`, `action_items`, `friction_signals`, and the 3 Degrees tables (`prospect_*`, `outreach_*`, `deal_fault_lines`, `hunter_cache`). No seed data is required.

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

## 8b. Design screens

All 14 design screens are included in two forms:

**1. Images:** `design/screens/` contains a rendered snapshot of every screen. `design/reference/` contains the original Seismo brief (PDF) and the reference images used to design it.

| # | Screen | Live app equivalent |
|---|---|---|
| 01 | Tenant Overview (YTD rollup, roster, live shock feed) | Dashboard |
| 02 | Deal Detail (hero seismograph, action log, tools) | Deal detail |
| 03 | Friction Radar (Saboteur / Silent Ghost / Bureaucratic Wall) | Friction Radar |
| 04 | Sales Owner View (book of business) | Owner book |
| 05 | Mutual Action Plan | design only |
| 06 | Fault-Line Map (exec org matching) | Deal → Fault-Line Map (live, filled by 3 Degrees) |
| 07 | Knowledge Graph | design only |
| 08 | Quarterly Analysis (Richter distribution) | design only |
| 09 | Seismic Tool Kit | design only |
| 10 | Brand & Design System (colors, type, components) | design reference |
| 11 | Login | Sign-in (Clerk) |
| 12–14 | Mobile: Deal Detail, Friction Radar, Sales Owner | design only |

**2. Code:** every screen is a React component in `artifacts/mockup-sandbox/src/components/mockups/seismo/`. The shared pieces (`Seismograph`, `MagnitudeBadge`, `PhaseChip`, and the color tokens in `tokens.css`) live in `_shared/`. To view the screens live in a browser:

```bash
PORT=5174 BASE_PATH=/ pnpm --filter @workspace/mockup-sandbox run dev
# then open e.g. http://localhost:5174/preview/seismo/DealDetail
#            or  http://localhost:5174/preview/seismo/FrictionRadarMobile
```

The URL is `/preview/seismo/<FileName without .tsx>`. These screens use sample data and are not connected to the backend. Screens marked "design only" above are the next candidates to build into the live app.

---

## 8c. 3 Degrees — prospecting & outreach

3 Degrees is the part of Seismo that finds the people before there is a deal. Type who you want to reach in plain English; it returns real people with name, title, company, email and a **confidence reading with its evidence**; save them to lists, run drip sequences, and watch signals (opens, clicks, replies, bounces) come back.

| Screen | Route | What it does |
|---|---|---|
| Prospect | `/3deg`, `/3deg/search/:id` | Search box → streamed results. "+10/+25/+50" or typing "give me 25 more" resumes the same search, never repeats a person, and serves already-paid-for people first. Verify, save to list, save & start sequence. |
| Lists | `/3deg/lists`, `/3deg/lists/:id` | Saved people with a saved → contacted → opened → replied funnel; stage filter; contact side panel; start a sequence for a list or a selection; CSV export. |
| Sequences | `/3deg/sequences`, `/3deg/sequences/:id` | Step editor (delays, `{{first_name\|there}}` variables, live preview), people in the sequence with send-now / pause / stop, open / click / reply rates. Default template: intro, nudge, value, break-up ("this is my last email"). |
| Signals | `/3deg/signals` | Feed of signals, upcoming sends, outbox. |
| Settings | `/3deg/settings` | Sender name / address, daily limit, sending + Hunter status. |
| **Fault-Line Map** | `/deals/:dealId/fault-lines` | Design screen 06, now live. Our executives (owners) matched to their decision-makers; empty seats are **TBD → "Find with 3 Degrees"** (a targeted search at the deal's account, with an Assign button per result). Line strength comes from real outreach signals; "Trigger executive match" starts a sequence for matched people not yet contacted. Linked from the deal page header. |

**How a search works** (`artifacts/api-server/src/threedeg/`)
- `intent.ts` reads the request: *who* (seniority, teams, title keywords, count) vs *which organisations* (one company by name/domain, a kind of organisation + place, or one person). Rule-based; its output is the contract a model-based parser could fill later.
- One company → Hunter Domain Search with seniority/department filters. A kind of organisation → **Hunter Discover** (free) finds companies → Domain Search at each (≈2–3 people per company). One person → Email Finder (+ verifier).
- If nobody at a company is in the requested teams, people of the right seniority are shown, tagged "Broader match" and ranked lower.
- Searches persist in `prospect_searches` (intent, results, cursor) so "more" works across restarts and instances.
- Confidence (0–100): Hunter's score + verification (valid ≥ 85, catch-all ≤ 75, unknown ×0.7, invalid 0) − identity doubts (title/company mismatch, title-only match).

**Outreach** (`crm.ts`, `mailer.ts`, `routes/tracking.ts`)
- Contacts are deduped by email per tenant. Enrolment refuses unsubscribed / bounced / invalid people and anyone already in an active sequence.
- The scheduler (started in `src/index.ts`) sends due steps, respects the daily limit, staggers first sends, and claims each enrolment atomically so several API instances are safe.
- Public tracking endpoints (no auth, random 48-char ids): `GET /api/t/o/:id.gif` (open), `GET /api/t/c/:id?u=` (click; only redirects to links that were in that email), `GET|POST /api/u/:id` (unsubscribe — confirmation page, POST does it).
- **Sending is simulated** (`MAILER=outbox`): emails are recorded, not delivered; the outbox can fake opens/clicks/bounces for testing. A real transport (Gmail/Microsoft OAuth, SMTP, or Hunter's connected mailboxes) implements `send()` in `mailer.ts`.

**Hunter.io credits:** Discover is free; ~1 credit per company searched (up to 10 people); 0.5 per verification. Every Hunter response is cached in `hunter_cache` (`HUNTER_CACHE_TTL_DAYS`), and each search is capped at `MAX_CREDITS_PER_SEARCH`. `HUNTER_MOCK=1` fakes Hunter entirely.

**Environment:** see the 3 Degrees block in `artifacts/api-server/.env.example`. New tables come with `pnpm --filter @workspace/db run push`.

**Tests:** `pnpm --filter @workspace/api-server run test` (parser, scoring, Hunter client, person resolver, templates — no network or database).

`prototype/` holds the original standalone 3 Degrees (plain Node, JSON file store). It is superseded by the code above and kept only as a reference.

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
