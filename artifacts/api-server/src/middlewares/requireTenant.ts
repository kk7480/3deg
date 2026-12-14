import type { Request, Response, NextFunction } from "express";
import { db, tenantsTable, usersTable } from "@workspace/db";
import { hasValidSession, WORKSPACE } from "../lib/session";

// Access is a shared code (see lib/session.ts): everyone who has it works in one workspace (tenant).
// The tenant model stays in place, so per-team workspaces or real accounts can be added later.
const ensured = new Set<string>();

async function ensureTenant(tenantId: string) {
  if (ensured.has(tenantId)) return;
  await db.insert(tenantsTable).values({ id: tenantId, name: WORKSPACE.name(), ownerUserId: "access-code" }).onConflictDoNothing();
  await db.insert(usersTable).values({ tenantId, userId: "access-code", email: null, name: WORKSPACE.name() }).onConflictDoNothing();
  ensured.add(tenantId);
}

export async function requireTenant(req: Request, res: Response, next: NextFunction) {
  if (!hasValidSession(req)) {
    res.status(401).json({ error: "Enter the access code" });
    return;
  }
  try {
    const tenantId = WORKSPACE.tenantId();
    await ensureTenant(tenantId);
    (req as Request & { auth?: { userId: string; tenantId: string } }).auth = { userId: "access-code", tenantId };
    next();
  } catch (err) {
    req.log.error({ err }, "Failed to resolve workspace");
    res.status(500).json({ error: "Failed to resolve workspace" });
  }
}
