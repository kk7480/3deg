// Access-code sessions: one shared code (ACCESS_CODE) unlocks the workspace.
// The session is a signed, HttpOnly cookie "<expiresAt>.<hmac>". Changing ACCESS_CODE (or SESSION_SECRET)
// invalidates every existing session, because both feed the signing key.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";

export const SESSION_COOKIE = "seismo_session";
const MAX_AGE_S = 30 * 24 * 60 * 60;

const isProduction = () => process.env.NODE_ENV === "production";
export const accessCode = () => process.env.ACCESS_CODE?.trim() || null;

/** Open access (no code) is only allowed outside production, for local development. */
export const authDisabled = () => !accessCode() && !isProduction();

const signingKey = () => createHash("sha256").update(`${process.env.SESSION_SECRET ?? ""}\u0000${accessCode() ?? ""}`).digest();
const sign = (payload: string) => createHmac("sha256", signingKey()).update(payload).digest("base64url");

function safeEqual(a: string, b: string): boolean {
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
}

export function checkCode(code: unknown): boolean {
  const expected = accessCode();
  return Boolean(expected && typeof code === "string" && safeEqual(code.trim(), expected));
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export function hasValidSession(req: Request): boolean {
  if (authDisabled()) return true;
  if (!accessCode()) return false;
  const raw = readCookie(req, SESSION_COOKIE);
  if (!raw) return false;
  const dot = raw.indexOf(".");
  if (dot < 0) return false;
  const exp = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(sig, sign(exp));
}

export function setSession(res: Response) {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE_S);
  res.cookie(SESSION_COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_S * 1000,
  });
}

export function clearSession(res: Response) {
  res.clearCookie(SESSION_COOKIE, { path: "/" });
}

/** The single workspace everyone with the code shares. */
export const WORKSPACE = {
  tenantId: () => process.env.WORKSPACE_ID?.trim() || "t_workspace",
  name: () => process.env.WORKSPACE_NAME?.trim() || "Seismo",
};
