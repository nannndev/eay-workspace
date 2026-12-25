import type { GatewayAnalytics } from '../../types/gateway';

/** Days back from today, or null for all history. */
export type UsageRange = 7 | 14 | 30 | 60 | null;
export const USAGE_RANGES: UsageRange[] = [7, 14, 30, 60, null];

type UsageDay = NonNullable<GatewayAnalytics['days']>[number];

/** One point of the usage chart: a day, or a week in long ranges. */
export interface UsageBucket {
  from: string;
  to: string;
  requests: number;
  input: number;
  output: number;
  cached: number;
  cost: number;
}

const DAY_MS = 86_400_000;
/** Past this many days a point covers a week, so the line stays readable. */
const MAX_DAILY_POINTS = 92;

const dayNumber = (date: string) => Math.round(Date.parse(date) / DAY_MS);
const dateOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** Today's local date as `YYYY-MM-DD`. */
function localToday(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function sumUsageDays(days: UsageDay[]) {
  const total = { requests: 0, input: 0, output: 0, cached: 0, cost: 0 };
  for (const d of days) {
    total.requests += d.requests;
    total.input += d.input;
    total.output += d.output;
    total.cached += d.cached ?? 0;
    total.cost += d.cost;
  }
  return total;
}

/** Points from the start of the range to today. The gateway leaves out days without traffic; here they are zero. */
export function bucketUsageDays(days: UsageDay[], range: UsageRange, today = localToday()): UsageBucket[] {
  const last = dayNumber(today);
  const first = range === null ? Math.min(last, ...days.map((d) => dayNumber(d.date))) : last - range + 1;
  const span = last - first + 1;
  const size = span > MAX_DAILY_POINTS ? 7 : 1;
  const count = Math.ceil(span / size);
  return Array.from({ length: count }, (_, i) => {
    const to = last - (count - 1 - i) * size;
    const from = Math.max(first, to - size + 1);
    const inBucket = days.filter((d) => dayNumber(d.date) >= from && dayNumber(d.date) <= to);
    return { from: dateOf(from), to: dateOf(to), ...sumUsageDays(inBucket) };
  });
}
