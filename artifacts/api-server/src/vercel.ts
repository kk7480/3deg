// Vercel entry: the same Express app as src/index.ts, exported as a request handler (no listen, no timers).
// Due sequence emails are sent by the cron endpoint (/api/cron/outreach) and opportunistically while the app is in use.
import app from "./app";

export default app;
