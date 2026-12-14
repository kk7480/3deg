// Scheduler endpoint for serverless hosting: sends every due sequence email.
// Call it every minute (Supabase pg_cron + pg_net, Vercel Cron, or any scheduler) with
//   Authorization: Bearer <CRON_SECRET>
import { Router, type IRouter } from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import { tick } from "../threedeg/crm";

const router: IRouter = Router();
const digest = (s: string) => createHash("sha256").update(s).digest();

router.all("/cron/outreach", async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    res.status(503).json({ error: "CRON_SECRET is not configured" });
    return;
  }
  const given = String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  if (!timingSafeEqual(digest(given), digest(secret))) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  try {
    const r = await tick();
    res.json({ ok: true, ...r });
  } catch (err) {
    req.log.error({ err }, "cron tick failed");
    res.status(500).json({ error: (err as Error).message });
  }
});

export default router;
