import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Db = ReturnType<typeof drizzle<typeof schema>>;

// One pool per process; survives dev hot reloads.
const g = globalThis as unknown as { __db?: { db: Db; sql: postgres.Sql } };

function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const sql = postgres(url, {
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
    prepare: true,
  });
  return { db: drizzle(sql, { schema }), sql };
}

/** Lazily connected, so builds and pages that never touch the DB don't need it. */
export function getDb() {
  g.__db ??= connect();
  return g.__db;
}

export { schema };
