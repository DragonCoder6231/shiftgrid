import { DAILY_PUZZLES } from './puzzles';

const EPOCH_ISO = '2026-12-03';

interface TemporalPlainDateLike {
  year: number;
  month: number;
  day: number;
  toString(): string;
  since(other: TemporalPlainDateLike, options?: { largestUnit?: string }): { days: number };
}

interface TemporalNamespaceLike {
  Now: {
    plainDateISO(): TemporalPlainDateLike;
  };
  PlainDate: {
    from(item: string): TemporalPlainDateLike;
  };
}

function getGlobalTemporal(): TemporalNamespaceLike | undefined {
  return (globalThis as { Temporal?: TemporalNamespaceLike }).Temporal;
}

export async function ensureTemporalSupport(): Promise<void> {
  if (typeof getGlobalTemporal() === 'undefined') {
    const mod = await import('temporal-polyfill');
    (globalThis as { Temporal?: unknown }).Temporal = mod.Temporal;
  }
}

export function getTodayLocalISO(): string {
  const temporal = getGlobalTemporal();
  if (temporal) {
    return temporal.Now.plainDateISO().toString();
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDayNumberForDate(dateISO: string): number {
  const temporal = getGlobalTemporal();
  if (temporal) {
    const today = temporal.PlainDate.from(dateISO);
    const epoch = temporal.PlainDate.from(EPOCH_ISO);
    const diff = today.since(epoch, { largestUnit: 'days' }).days;
    return Math.max(1, diff + 1);
  }
  const [ty, tm, td] = dateISO.split('-').map(Number);
  const [ey, em, ed] = EPOCH_ISO.split('-').map(Number);
  const todayUTC = Date.UTC(ty, tm - 1, td);
  const epochUTC = Date.UTC(ey, em - 1, ed);
  const diff = Math.round((todayUTC - epochUTC) / 86400000);
  return Math.max(1, diff + 1);
}

export function getDailyPuzzleForDate(dateISO: string) {
  const dayNum = getDayNumberForDate(dateISO);
  const datedMatch = DAILY_PUZZLES.find((p) => p.date === dateISO);
  if (datedMatch) {
    return {
      dayNumber: dayNum,
      puzzle: datedMatch,
    };
  }
  const idx = (dayNum - 1) % DAILY_PUZZLES.length;
  return {
    dayNumber: dayNum,
    puzzle: DAILY_PUZZLES[idx],
  };
}

export function formatReadableDate(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return `${months[(m - 1) % 12]} ${d}, ${y}`;
}
