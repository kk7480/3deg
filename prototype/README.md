> **Superseded.** 3 Degrees now lives inside Seismo (see `HANDOFF.md` §8c and `artifacts/api-server/src/threedeg/`). This standalone prototype is kept for reference only.

# 3 Degrees (3°)

The prospecting app in **Seismo**.

Type who you want to reach in plain English. 3 Degrees returns real people with their name, title, company, email address and a **confidence score that explains where it came from**. Save them to lists and run drip sequences ("first email… follow-up… this is my last email, I won't bother you again"). Opens, clicks, replies and bounces are tracked like in a CRM.

```
"Senior leadership in technology, infra and ops at Monzo"
"15 product design agencies in London"
"Heads of programs at aid and development agencies working with youth in Kenya"
"Jane Doe, VP Sales at stripe.com"
"give me 25 more"
```

## Quick start

Node 22+ is required. There are no dependencies to install.

```bash
npm run dev        # http://127.0.0.1:3000 with mock Hunter data and simulated sending: spends nothing
```

```bash
npm start          # real Hunter.io (set HUNTER_API_KEY, see .env.example)
```

```bash
npm test           # 29 tests, no network
```

## How a search works

```
plain English ──► intent parser (src/intent.js)
                    who:   seniority · teams · title keywords · how many
                    which: one company (name/domain)  │  a kind of organisation + place  │  one person
                                 │                                   │                              │
                          Domain Search                      Hunter Discover (free)           Email Finder
                          (filtered)                         → companies → Domain Search
                                                               at each (filtered)
                                 └──────────────► people with emails, ranked by relevance ◄──────────┘
```

* **One company** ("…at Stripe", "…at shopify.com"): search that company, filtered by seniority and department.
* **A kind of organisation** ("fintech startups in Berlin", "15 product agencies"): Hunter **Discover** reads the description and location (it's free). Then 3° searches people company by company, taking about 2–3 per company so the list is spread out. "15 agencies" means 15 companies × 2 people.
* **A person** ("Jane Doe, VP Sales at Acme", a LinkedIn URL): this uses the Email Finder.
* **More:** click +10/+25/+50, or type "give me 25 more". The search resumes where it stopped, never repeats a person, and serves people already paid for (but not yet shown) before buying new ones.
* **Broader match:** if no one at a company is listed in the requested team, 3° shows people of the right seniority instead. They're tagged "Broader match" and ranked lower.
* **Cost:** about 1 credit per company searched (up to 10 people per credit). Discover is free, cached repeats are free, and each search is capped at `MAX_CREDITS_PER_SEARCH`.

### Confidence (0–100) and "why"
Hover over a score to see the reasons. For example: *Found on 15 public sources (e.g. drsc.de, seen 2026-12-01) · Hunter confidence 97 · Mailbox verified on 2026-12-04.*

* A verified mailbox scores at least 85.
* A catch-all domain is capped at 75 (deliverability can't be confirmed).
* `unknown` is scaled ×0.7, and `invalid` scores 0.
* A mismatch with what you asked for subtracts points.

**Verify** re-checks the selected people for 0.5 credit each.

## The outreach loop

1. **Save** search results to a list. People are deduped by email, so one person is one contact across all lists.
2. **Start a sequence** for a list or a selection. You can verify unverified emails first, and invalid ones are skipped.
3. **Sequence editor:** steps with delays, `{{first_name|there}}`-style variables with fallbacks, and a live preview. The default template has four emails: intro, nudge, value and break-up.
4. **Scheduler:**
   * sends due steps, respecting a daily limit
   * staggers first sends
   * stops for anyone who replies, bounces or unsubscribes
   * refuses to re-enroll unsubscribed or invalid contacts
5. **Signals:**
   * opens come from a tracking pixel (`/t/o/:id.gif`)
   * clicks come from tracked links (`/t/c/:id`, which only redirects to links that were actually in that email)
   * unsubscribes come from the footer link (`/u/:id`)
   * replies are marked from Activity or the contact drawer

   Each person's **stage** moves through new → contacted → opened → clicked → replied. You can also set it by hand to interested, meeting booked or not interested.
6. **Activity:** a feed of signals, upcoming sends, and the outbox with each email's signals. Lists show a funnel (saved → contacted → opened → replied) and sequences show open, click and reply rates.

### Sending is simulated today
`MAILER=outbox` records emails as sent but delivers nothing. This lets the whole loop be tested safely; in the outbox you can simulate an open, click, bounce or reply. Real delivery needs a mailbox transport (Gmail/Microsoft OAuth, SMTP, or the connected email accounts on a Hunter plan) implementing `send()` in `src/mailer.js`. For opens and clicks to register from real inboxes, set `PUBLIC_URL` to a publicly reachable address.

## Other pages
* **Import:** paste or drop a partial list (any mix of name, title, company, domain, LinkedIn or email) to resolve each row and save it to a list (from v0.1).
* **Settings:** sender name and address (fills `{{sender_name}}`), daily limit, sending status and Hunter credits.

## CLI

```bash
node bin/3deg.js resolve people.csv --dry-run
```

```bash
node bin/3deg.js resolve people.csv --out leads.csv
```

```bash
node bin/3deg.js company stripe.com --title engineering --limit 10
```

```bash
node bin/3deg.js account
```

## Layout

```
src/intent.js     plain English → search intent (rule-based; same output shape a model-based parser could produce)
src/prospect.js   resumable searches: Discover → Domain Search, ranking, "why", paid-but-unshown reserve
src/crm.js        contacts, lists, sequences, scheduler, templates, tracking signals, stats
src/mailer.js     mail transport (outbox today)
src/store.js      JSON-file store (data/3deg.json), atomic writes; swap for SQLite/Postgres later
src/hunter.js     Hunter v2 client: retries, backoff, disk cache, credit tally (GET + POST /discover)
src/resolve.js    per-person resolution pipeline (finder → verify → enrich → identity checks)
src/normalize.js  messy rows → structured inputs        src/score.js  confidence, bands, title matching
src/server.js     HTTP API + tracking endpoints + static UI (binds 127.0.0.1 by default)
public/           UI: vanilla JS modules, no build step (js/pages/*: prospect, lists, sequences, activity, importer, settings)
```

## Known limits / next steps
* **Real sending and reply detection:** connect mailboxes (Gmail/Microsoft) or Hunter's campaign accounts.
* **Intent parsing is rule-based:** it handles the common shapes and shows its reading as chips. A Claude-based parser would handle anything, and `parseIntent()`'s output is the contract to keep.
* **Company quality:** Discover ranks companies by how many emails Hunter knows, so large organizations come first. Filters such as headcount and industry, or "exclude this company", would sharpen it.
* **Single user:** there's no auth yet, and the JSON store is fine for thousands of contacts. Move to a database before multi-user use.
