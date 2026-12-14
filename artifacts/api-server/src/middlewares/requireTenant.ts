import type { Request, Response, NextFunction } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import { db, tenantsTable, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const tenantCache = new Map<string, string>();

async function ensureTenant(userId: string, req: Request): Promise<string> {
  const cached = tenantCache.get(userId);
  if (cached) return cached;

  const existingUser = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.userId, userId))
    .limit(1);

  if (existingUser.length > 0) {
    tenantCache.set(userId, existingUser[0]!.tenantId);
    return existingUser[0]!.tenantId;
  }

  let displayName = "My Workspace";
  let email: string | null = null;
  try {
    const user = await clerkClient.users.getUser(userId);
    email = user.primaryEmailAddress?.emailAddress ?? null;
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
    if (fullName) displayName = `${fullName}'s Workspace`;
    else if (email) displayName = `${email.split("@")[0]}'s Workspace`;
  } catch (err) {
    req.log.warn({ err, userId }, "Failed to load Clerk user; using defaults");
  }

  const tenantId = `t_${userId}`;
  await db
    .insert(tenantsTable)
    .values({ id: tenantId, name: displayName, ownerUserId: userId })
    .onConflictDoNothing();
  await db
    .insert(usersTable)
    .values({ tenantId, userId, email, name: displayName })
    .onConflictDoNothing();

  tenantCache.set(userId, tenantId);
  return tenantId;
}

export async function requireTenant(req: Request, res: Response, next: NextFunction) {
  const auth = getAuth(req);
  const userId = auth?.userId;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  try {
    const tenantId = await ensureTenant(userId, req);
    (req as Request & { auth?: { userId: string; tenantId: string } }).auth = { userId, tenantId };
    next();
  } catch (err) {
    req.log.error({ err, userId }, "Failed to resolve tenant");
    res.status(500).json({ error: "Failed to resolve tenant" });
  }
}
