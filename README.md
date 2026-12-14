# 3 Degrees (3°)

Lead resolution and management, part of **Seismo**.

Give 3 Degrees a partial list of people (any mix of name, title, company, domain, LinkedIn URL, profile page or email), or just a company. It uses Hunter.io to return **names, titles, companies and verified emails, each with a confidence score**.

```
Jane Doe, VP Sales, Acme              ─┐
https://linkedin.com/in/john-smith     │   3°  ──►  name · title · company · email · confidence 0–100 · status
Priya Patel - Head of Marketing at …   │
jane@initech.com                       │
Hooli, CTO                            ─┘
```

## Quick start

Node 20+ is required. There are no dependencies to install.

```bash
cp .env.example .env          # add HUNTER_API_KEY (or run behind a proxy that injects it)
npm run dev                   # http://127.0.0.1:3000 with mock Hunter data: spends no credits
```

```bash
HUNTER_API_KEY=... npm start  # real Hunter.io
```

```bash
npm test                      # unit tests: no network, no credits
```

## Two ways in

### 1. Resolve a list
Paste lines or drop a CSV. Headers are optional and recognized loosely (`Full Name`, `Job Title`, `Organization`, `Website`, `LinkedIn URL`, …). Values are routed by content, so a LinkedIn URL in a "website" column still counts as LinkedIn.

**Preview** is free. It shows how each row was read, which lookup will run, and an estimated credit cost. **Find & verify** then streams the results in as each lookup finishes.

| What the row has | What 3° does | ~Credits |
|---|---|---|
| email | verify it (enrich for name/title) | 0.5 |
| full name + company/domain | Hunter **Email Finder**, then a LinkedIn fallback if one was given | 1 |
| LinkedIn URL only | Email Finder by `linkedin_handle` | 1 |
| title + company, no name | **Domain Search**, then the best title match (flagged "confirm person") | 1 |
| not enough to go on | skipped, with what's missing | 0 |

Add-ons: **Verify** (+0.5; skipped when Hunter verified the email in the last 90 days) and **Enrich** (+~1; fills in name, title, location and company profile).

### 2. Leads at a company
Enter a domain or company name, and optionally a title keyword, department or seniority. This returns everyone Hunter knows there, with the company's email pattern, catch-all status and an optional company profile. Results load in pages of up to 10 on the Free plan.

## Confidence score (0–100)

One number for *"is this the right, deliverable email for the right person?"*

* **Email evidence:** Hunter's finder score or domain-search confidence.
* **Verification:** `valid` raises it to at least 85. `accept_all` (catch-all domain) caps it at 75. `unknown` scales it by ×0.7. `invalid` sets it to 0.
* **Identity doubts** subtract points:
  * the title differs from your list: −10 (the person may have changed roles; the note shows both)
  * the company differs: −15
  * the person was matched by title only: −10 to −20

Bands: **high** ≥ 80 · **medium** 50–79 · **low** < 50. Statuses: `verified`, `risky`, `unverified`, `invalid`, `not_found`, `needs_input`, `error`.

## Saving credits

* Every Hunter response is cached on disk in `.cache/` for 30 days (set with `HUNTER_CACHE_TTL_DAYS`). Re-running a list is free.
* The finder's own recent verification is reused instead of paying for the verifier again.
* `HUNTER_MOCK=1` (`npm run dev`) fakes all of Hunter, for UI work and demos.
* The credit balance is shown in the header (from the free `/account` endpoint).

## CLI

```bash
node bin/3deg.js resolve people.csv --dry-run            # show the plan and cost, spend nothing
```

```bash
node bin/3deg.js resolve people.csv --out leads.csv      # add --no-verify / --enrich / --json
```

```bash
node bin/3deg.js company stripe.com --title "engineering" --limit 10 --verify
```

```bash
node bin/3deg.js account
```

## Layout

```
src/hunter.js     Hunter v2 client: retries, 429/202 backoff, disk cache, credit tally
src/normalize.js  messy rows → structured input; per-row plan + cost estimate
src/resolve.js    the pipeline (finder → verify → enrich → identity checks) + company search
src/score.js      confidence, bands, title/company matching
src/mock.js       fake Hunter for development
src/server.js     HTTP API + static UI (binds 127.0.0.1 by default)
public/           UI (vanilla JS, no build step)
bin/3deg.js       CLI
```

API endpoints:

* `GET /api/account`
* `POST /api/preview {text}`
* `POST /api/resolve {text|records, verify, enrich}`: streams NDJSON
* `POST /api/company {query, title, department, seniority, limit, offset, verify, enrich}`
* `POST /api/export {leads}`: returns CSV

## Notes

* If `HTTPS_PROXY` is set, the server and CLI restart themselves with `NODE_USE_ENV_PROXY=1`, because Node's `fetch` ignores proxies otherwise.
* Hunter's Free plan limits Domain Search to 10 results per call. Use "Load more" to page through.
