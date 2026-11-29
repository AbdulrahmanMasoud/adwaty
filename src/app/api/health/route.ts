import { connection } from "next/server";
import { getDb } from "@/lib/db";
import { getRedis } from "@/lib/redis";

/** Liveness + dependency check for Dokploy / uptime monitors. */
export async function GET() {
  await connection(); // always run at request time

  const check = async (fn: () => Promise<unknown>) => {
    try {
      await Promise.race([
        fn(),
        new Promise((_, r) => setTimeout(() => r(new Error("timeout")), 2000)),
      ]);
      return "ok";
    } catch {
      return "down";
    }
  };

  const redis = getRedis();
  const [db, cache] = await Promise.all([
    check(() => getDb().sql`select 1`),
    redis ? check(() => redis.ping()) : Promise.resolve("disabled"),
  ]);
  const healthy = db === "ok" && cache !== "down";
  return Response.json(
    { status: healthy ? "ok" : "degraded", db, redis: cache },
    { status: healthy ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
