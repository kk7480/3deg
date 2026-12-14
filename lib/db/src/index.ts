import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// TLS: Supabase (and most hosted Postgres) needs SSL.
// - Simplest: add `?uselibpqcompat=true&sslmode=require` to DATABASE_URL (encrypted, certificate not pinned).
// - Verified: set DATABASE_CA_CERT to the provider's CA certificate (PEM), e.g. Supabase's "SSL certificate"
//   download; then any sslmode in the URL is ignored in favour of full verification against that CA.
function connectionConfig(): pg.PoolConfig {
  const url = process.env.DATABASE_URL!;
  const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n");
  if (!ca) return { connectionString: url };
  const u = new URL(url);
  for (const k of ["sslmode", "uselibpqcompat", "sslrootcert", "sslcert", "sslkey"]) u.searchParams.delete(k);
  return { connectionString: u.toString(), ssl: { ca, rejectUnauthorized: true } };
}

// Serverless (Vercel) runs many small instances: keep each one's pool small and use the provider's
// transaction pooler (Supabase: port 6543) in DATABASE_URL.
const max = Number(process.env.DB_POOL_MAX ?? (process.env.VERCEL ? 3 : 10));

export const pool = new Pool({ ...connectionConfig(), max, idleTimeoutMillis: 10_000 });
export const db = drizzle(pool, { schema });

export * from "./schema";
