# Deploy Seismo (with 3 Degrees) — Supabase + Vercel

One Vercel project serves everything: the static web app, and one Vercel Function that runs the Express API for every `/api/*` request (`vercel.json`, `api/index.mjs`). Postgres is Supabase. Access is a shared **access code** — no accounts, no auth provider.

## 1. Supabase — database

1. Open your Supabase project → **Connect** (top bar) → copy two connection strings:
   - **Transaction pooler** (port **6543**) — the app uses this from Vercel.
   - **Session pooler** (port **5432**) — used once to create the tables.
2. Append `?uselibpqcompat=true&sslmode=require` to both (encrypted connection; Supabase's certificate is signed by its own CA, which plain `sslmode=require` in `pg` would reject).
   *Optional, stricter:* download the CA from **Settings → Database → SSL Configuration** and put its PEM in `DATABASE_CA_CERT` — the connection is then fully verified.
3. Create the tables, from a checkout of this repo on your machine:
   ```bash
   pnpm install
   ```
   ```bash
   DATABASE_URL='postgresql://…:5432/postgres?uselibpqcompat=true&sslmode=require' pnpm --filter @workspace/db run push
   ```
4. In the Supabase **SQL editor**, run `lib/db/supabase/lockdown.sql` — Seismo doesn't use Supabase's Data API, so this closes it (RLS on, no policies). Re-run it after future `push`es. (Alternatively remove `public` from **Settings → API → Exposed schemas**.)

## 2. Vercel — app

1. In your Vercel project: **Settings → Git** → connect `kk7480/3deg`. Every push to a branch gets a preview URL; the production branch deploys to your domain.
2. **Settings → Build & Deployment**: Framework preset **Other**, Root directory `./` (the commands come from `vercel.json`). **Node.js version 22.x**.
3. **Settings → Environment Variables** (Production and Preview):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | Supabase **transaction pooler** URL (port 6543) + `?uselibpqcompat=true&sslmode=require` |
   | `ACCESS_CODE` | the code your team will type to get in |
   | `SESSION_SECRET` | a long random string |
   | `CRON_SECRET` | another long random string |
   | `WORKSPACE_NAME` | e.g. `Helios Industries` |
   | `HUNTER_API_KEY` | your Hunter.io key (or `HUNTER_MOCK` = `1` to demo with fake data) |
   | `DATABASE_CA_CERT` | *optional* — Supabase CA PEM for verified TLS |
   | `PUBLIC_URL` | *optional* — defaults to your production domain; used in email tracking links |

   Generate secrets with `openssl rand -base64 32`.
4. Deploy (push a commit, or **Deployments → Redeploy**). Check `https://<your-app>/api/healthz` returns `{"status":"ok"}`, then open the app and enter the access code.

> Vercel puts preview deployments behind Vercel Authentication by default — you'll sign in to Vercel first, then enter the access code. Production deployments are public (access code only).

## 3. Scheduler — sequence emails

Serverless functions have no background timer. Two things send due emails:
- **A cron every minute** (recommended): in Supabase enable the **pg_cron** and **pg_net** extensions (Database → Extensions), edit the URL and secret in `lib/db/supabase/outreach-cron.sql`, and run it in the SQL editor. (On Vercel Pro you can use Vercel Cron instead, pointing at `/api/cron/outreach` — Vercel sends `Authorization: Bearer $CRON_SECRET` automatically.)
- **Opportunistically**: opening Signals or a sequence sends anything already due.

## Notes
- **Sending is simulated** (`MAILER=outbox`): sequences, scheduling and tracking run, but nothing is delivered until a mailbox transport is added.
- Each search may run up to 60 s (`maxDuration` in `vercel.json`) and spend at most `MAX_CREDITS_PER_SEARCH` Hunter credits (default 30).
- Rotate access by changing `ACCESS_CODE` and redeploying — everyone is signed out.
