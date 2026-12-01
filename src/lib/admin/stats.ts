import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { getDb } from "@/lib/db";

/** Days in the dashboard are Cairo days. */
const TZ = "Africa/Cairo";

export type Range = 7 | 30 | 90;
export const RANGES: Range[] = [7, 30, 90];
export const toRange = (v: unknown): Range =>
  v === "30" ? 30 : v === "90" ? 90 : 7;

const day = sql.raw(`(ts AT TIME ZONE '${TZ}')::date`);
/** start of the window: `days` Cairo days back from today, `offset` windows earlier */
const since = (days: number, offset = 0) =>
  sql.raw(
    `((now() AT TIME ZONE '${TZ}')::date - ${days * (offset + 1) - 1}) AT TIME ZONE '${TZ}'`,
  );
const until = (days: number, offset = 0) =>
  offset
    ? sql.raw(
        `((now() AT TIME ZONE '${TZ}')::date - ${days * offset - 1}) AT TIME ZONE '${TZ}'`,
      )
    : sql.raw("now() + interval '1 minute'");

const toolFilter = (tool?: string): SQL =>
  tool ? sql`and tool_id = ${tool}` : sql``;

async function rows<T>(q: SQL) {
  const r = await getDb().db.execute(q);
  return r as unknown as T[];
}

export type Totals = { views: number; visitors: number; uses: number };

/**
 * Views, visitors and uses in the window. Visitors are counted per day (the
 * anonymous id changes daily), then added up: "visitor-days".
 */
export async function totals(
  days: Range,
  tool?: string,
  offset = 0,
): Promise<Totals> {
  const [r] = await rows<{ views: number; visitors: number; uses: number }>(sql`
    select
      count(*) filter (where type = 'view')::int as views,
      count(*) filter (where type = 'use')::int as uses,
      (select count(*)::int from (
        select distinct ${day}, visitor from events
        where ts >= ${since(days, offset)} and ts < ${until(days, offset)} ${toolFilter(tool)}
      ) v) as visitors
    from events
    where ts >= ${since(days, offset)} and ts < ${until(days, offset)} ${toolFilter(tool)}
  `);
  return r ?? { views: 0, visitors: 0, uses: 0 };
}

export type DayPoint = {
  day: string;
  views: number;
  visitors: number;
  uses: number;
};

/** One point per day, days without events included as zeros. */
export async function daily(days: Range, tool?: string): Promise<DayPoint[]> {
  return rows<DayPoint>(sql`
    with d as (
      select generate_series(
        (now() AT TIME ZONE ${TZ})::date - ${days - 1}::int,
        (now() AT TIME ZONE ${TZ})::date,
        interval '1 day'
      )::date as day
    )
    select to_char(d.day, 'YYYY-MM-DD') as day,
      coalesce(count(e.*) filter (where e.type = 'view'), 0)::int as views,
      coalesce(count(e.*) filter (where e.type = 'use'), 0)::int as uses,
      count(distinct e.visitor)::int as visitors
    from d
    left join events e on (e.ts AT TIME ZONE ${TZ})::date = d.day ${tool ? sql`and e.tool_id = ${tool}` : sql``}
    group by d.day
    order by d.day
  `);
}

export type ToolRow = {
  toolId: string;
  views: number;
  visitors: number;
  uses: number;
};

export async function byTool(days: Range): Promise<ToolRow[]> {
  return rows<ToolRow>(sql`
    select tool_id as "toolId",
      count(*) filter (where type = 'view')::int as views,
      count(distinct (${day}, visitor))::int as visitors,
      count(*) filter (where type = 'use')::int as uses
    from events
    where ts >= ${since(days)} and tool_id is not null
    group by tool_id
    order by views desc, uses desc
  `);
}

export type CountRow = { key: string | null; n: number };

async function countBy(column: string, days: Range, tool?: string, limit = 12) {
  return rows<CountRow>(sql`
    select ${sql.raw(column)} as key, count(distinct (${day}, visitor))::int as n
    from events
    where ts >= ${since(days)} and type = 'view' ${toolFilter(tool)}
    group by 1 order by n desc limit ${limit}
  `);
}

export const countries = (d: Range, tool?: string) =>
  countBy("country", d, tool);
export const devices = (d: Range, tool?: string) =>
  countBy("device", d, tool, 3);
export const referrers = (d: Range, tool?: string) =>
  countBy("referrer", d, tool);
export const locales = (d: Range, tool?: string) =>
  countBy("locale", d, tool, 5);

/** Pages that aren't tools (home, categories…) by views. */
export async function otherPages(days: Range) {
  return rows<CountRow>(sql`
    select path as key, count(*)::int as n from events
    where ts >= ${since(days)} and type = 'view' and tool_id is null
    group by path order by n desc limit 10
  `);
}

/** Visitors with a view in the last 5 minutes: "right now". */
export async function liveVisitors() {
  const [r] = await rows<{ n: number }>(sql`
    select count(distinct visitor)::int as n from events
    where ts > now() - interval '5 minutes'
  `);
  return r?.n ?? 0;
}

/** Percent change from `prev` to `cur`; null when there's nothing to compare. */
export const change = (cur: number, prev: number) =>
  prev > 0 ? ((cur - prev) / prev) * 100 : cur > 0 ? null : 0;
