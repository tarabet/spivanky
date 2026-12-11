import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Sql = ReturnType<typeof postgres>;

// One postgres.js client per process. In dev, Next.js hot reload re-evaluates
// modules, so the client is kept on globalThis to avoid leaking connections.
const globalForDb = globalThis as unknown as { spivankySql?: Sql };

function createClient(): Sql {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (see .env.example)");
  // Neon's pooler runs PgBouncer in transaction mode: no prepared statements.
  return postgres(url, { prepare: false, max: 5 });
}

export const sql: Sql = globalForDb.spivankySql ?? createClient();
if (process.env.NODE_ENV !== "production") globalForDb.spivankySql = sql;

export const db = drizzle(sql, { schema });
