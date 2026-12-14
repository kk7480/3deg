import type { Request } from "express";

export interface TenantAuth {
  userId: string;
  tenantId: string;
}

export function getTenantAuth(req: Request): TenantAuth {
  const auth = (req as Request & { auth?: TenantAuth }).auth;
  if (!auth) {
    throw new Error("Tenant auth not present on request. Did you forget requireTenant middleware?");
  }
  return auth;
}
