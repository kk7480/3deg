/// <reference types="express-serve-static-core" />

declare module "express-serve-static-core" {
  interface Request {
    auth?: { userId: string; tenantId: string };
  }
}

export {};
