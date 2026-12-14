// Public tracking endpoints reached from recipients' mail clients (no auth: the random tracking id is the key).
//   GET  /api/t/o/:id.gif   open pixel
//   GET  /api/t/c/:id?u=…   tracked link — only redirects to links that were actually in that email
//   GET  /api/u/:id         unsubscribe confirmation page (POST does it; avoids link scanners unsubscribing people)
import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, outreachMessagesTable } from "@workspace/db";
import { recordSignal } from "../threedeg/crm";

const router: IRouter = Router();
const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
const ID_RE = /^[a-z0-9]{16,64}$/;

const page = (inner: string) => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unsubscribe</title><body style="font-family:Inter,system-ui,sans-serif;background:#0B0E16;color:#fff;max-width:420px;margin:15vh auto;padding:0 20px">${inner}<style>button{font:inherit;padding:10px 16px;border-radius:4px;border:0;background:#fff;color:#000;cursor:pointer;font-weight:600}</style></body>`;

router.get("/t/o/:file", async (req, res) => {
  const id = String(req.params.file).replace(/\.gif$/, "");
  if (ID_RE.test(id)) await recordSignal("opened", { trackingId: id }).catch((err) => req.log.warn({ err }, "open tracking failed"));
  res.set({ "Content-Type": "image/gif", "Cache-Control": "no-store, max-age=0" }).send(PIXEL);
});

router.get("/t/c/:id", async (req, res) => {
  const id = String(req.params.id);
  const url = String(req.query.u ?? "");
  const [m] = ID_RE.test(id) ? await db.select().from(outreachMessagesTable).where(eq(outreachMessagesTable.trackingId, id)).limit(1) : [];
  if (!m || !/^https?:\/\//i.test(url) || !m.text.includes(url)) {
    res.status(404).type("text/plain").send("Link not found");
    return;
  }
  await recordSignal("clicked", { trackingId: id }, { url }).catch((err) => req.log.warn({ err }, "click tracking failed"));
  res.redirect(302, url);
});

router.get("/u/:id", async (req, res) => {
  const id = String(req.params.id);
  const [m] = ID_RE.test(id) ? await db.select({ id: outreachMessagesTable.id }).from(outreachMessagesTable).where(eq(outreachMessagesTable.trackingId, id)).limit(1) : [];
  res.status(m ? 200 : 404).type("html").send(page(m
    ? `<h1>Unsubscribe</h1><p>Stop receiving these emails?</p><form method="post"><button>Unsubscribe me</button></form>`
    : "<h1>Link not found</h1>"));
});

router.post("/u/:id", async (req, res) => {
  const id = String(req.params.id);
  const m = ID_RE.test(id) ? await recordSignal("unsubscribed", { trackingId: id }) : null;
  res.status(m ? 200 : 404).type("html").send(page(m ? "<h1>You’re unsubscribed</h1><p>You won’t hear from us again.</p>" : "<h1>Link not found</h1>"));
});

export default router;
