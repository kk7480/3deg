// Access-code sign-in. POST /auth/login {code} sets the session cookie; /auth/me tells the app whether it's in.
import { Router, type IRouter } from "express";
import { accessCode, authDisabled, checkCode, clearSession, hasValidSession, setSession, WORKSPACE } from "../lib/session";

const router: IRouter = Router();

// Slow down guessing: a short per-IP lockout after repeated wrong codes (best effort; per instance).
const failures = new Map<string, { n: number; until: number }>();
const ipOf = (h: string | string[] | undefined, fallback?: string) => (Array.isArray(h) ? h[0] : h)?.split(",")[0]?.trim() || fallback || "?";

router.get("/auth/me", (req, res) => {
  res.json({
    authenticated: hasValidSession(req),
    open: authDisabled(),
    configured: Boolean(accessCode()) || authDisabled(),
    workspace: WORKSPACE.name(),
  });
});

router.post("/auth/login", async (req, res) => {
  const ip = ipOf(req.headers["x-forwarded-for"], req.socket.remoteAddress);
  const f = failures.get(ip);
  if (f && f.until > Date.now()) {
    res.status(429).json({ error: "Too many attempts. Try again in a minute." });
    return;
  }
  if (!accessCode()) {
    res.status(503).json({ error: authDisabled() ? "No access code is set (open local mode)." : "ACCESS_CODE is not configured on the server." });
    return;
  }
  if (!checkCode(req.body?.code)) {
    const n = (f?.n ?? 0) + 1;
    failures.set(ip, { n, until: n >= 5 ? Date.now() + 60_000 : 0 });
    await new Promise((r) => setTimeout(r, 400));
    res.status(401).json({ error: "That code isn’t right." });
    return;
  }
  failures.delete(ip);
  setSession(res);
  res.json({ authenticated: true, workspace: WORKSPACE.name() });
});

router.post("/auth/logout", (_req, res) => {
  clearSession(res);
  res.status(204).end();
});

export default router;
