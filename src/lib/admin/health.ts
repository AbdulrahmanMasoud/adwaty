import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { getRedis } from "@/lib/redis";

export type Check = {
  name: string;
  ok: boolean | null; // null = not configured
  ms?: number;
  detail?: string;
};

async function timed<T>(fn: () => Promise<T>, ms = 3000) {
  const t = performance.now();
  const v = await Promise.race([
    fn(),
    new Promise<never>((_, rej) =>
      setTimeout(() => rej(new Error("مهلة")), ms),
    ),
  ]);
  return { v, ms: Math.round(performance.now() - t) };
}

export async function checkDb(): Promise<
  Check & { stats?: Record<string, string> }
> {
  try {
    const { v, ms } = await timed(async () => {
      const r = (await getDb().db.execute(sql`
        select pg_size_pretty(pg_database_size(current_database())) as size,
          (select count(*) from events)::text as events,
          (select count(*) from calc_reports)::text as reports,
          (select count(*) from rule_overrides)::text as overrides,
          current_setting('server_version') as version
      `)) as unknown as Record<string, string>[];
      return r[0];
    });
    return {
      name: "قاعدة البيانات (Postgres)",
      ok: true,
      ms,
      detail: `نسخة ${v.version}`,
      stats: v,
    };
  } catch (e) {
    return {
      name: "قاعدة البيانات (Postgres)",
      ok: false,
      detail: (e as Error).message,
    };
  }
}

export async function checkRedis(): Promise<Check> {
  const r = getRedis();
  if (!r)
    return {
      name: "Redis",
      ok: null,
      detail: "REDIS_URL مش متظبط (الحدود بتتحسب في الذاكرة)",
    };
  try {
    const { v, ms } = await timed(() => r.ping());
    return { name: "Redis", ok: v === "PONG", ms };
  } catch (e) {
    return { name: "Redis", ok: false, detail: (e as Error).message };
  }
}

/** The Go worker's /health: queue state and which engines are up. */
export async function checkWorker(): Promise<{
  worker: Check;
  office: Check;
  bg: Check;
  queue?: { running: number; waiting: number };
}> {
  const url = process.env.WORKER_URL;
  const off = (n: string): Check => ({ name: n, ok: null, detail: "مش متظبط" });
  if (!url)
    return {
      worker: {
        name: "خدمة الأدوات التقيلة (Go)",
        ok: null,
        detail: "WORKER_URL مش متظبط",
      },
      office: off("تحويل أوفيس (Gotenberg)"),
      bg: off("إزالة الخلفية"),
    };
  try {
    const { v, ms } = await timed(async () => {
      const res = await fetch(`${url}/health`, { cache: "no-store" });
      return (await res.json()) as {
        running: number;
        waiting: number;
        removeBg?: boolean;
        office?: boolean;
      };
    });
    return {
      worker: {
        name: "خدمة الأدوات التقيلة (Go)",
        ok: true,
        ms,
        detail: "OCR شغال",
      },
      bg: {
        name: "إزالة الخلفية",
        ok: v.removeBg ? true : false,
        detail: v.removeBg ? undefined : "الموديل مش محمّل",
      },
      office: {
        name: "تحويل أوفيس (Gotenberg)",
        ok: v.office ? true : null,
        detail: v.office ? "متوصل" : "GOTENBERG_URL مش متظبط على الخدمة",
      },
      queue: { running: v.running, waiting: v.waiting },
    };
  } catch (e) {
    const err = { ok: false, detail: (e as Error).message };
    return {
      worker: { name: "خدمة الأدوات التقيلة (Go)", ...err },
      office: {
        name: "تحويل أوفيس (Gotenberg)",
        ok: null,
        detail: "مستني خدمة الأدوات",
      },
      bg: { name: "إزالة الخلفية", ok: null, detail: "مستني خدمة الأدوات" },
    };
  }
}
