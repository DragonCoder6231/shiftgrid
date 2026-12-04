import type { DailyStats } from './types';

const STATS_KEY = 'shiftgrid_stats_v1';

const DEFAULT_STATS: DailyStats = {
  played: 0,
  parWins: 0,
  currentStreak: 0,
  bestStreak: 0,
  lastPlayedDate: null,
  completedDays: {},
  completedPracticeIds: [],
};

export function loadStats(): DailyStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw) as Partial<DailyStats>;
    return {
      ...DEFAULT_STATS,
      ...parsed,
      completedDays: parsed.completedDays ?? {},
      completedPracticeIds: parsed.completedPracticeIds ?? [],
    };
  } catch {
    return DEFAULT_STATS;
  }
}

export function saveStats(stats: DailyStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

function isConsecutiveDay(prevISO: string | null, currentISO: string): boolean {
  if (!prevISO) return false;
  const [py, pm, pd] = prevISO.split('-').map(Number);
  const [cy, cm, cd] = currentISO.split('-').map(Number);
  const diffDays = Math.round(
    (Date.UTC(cy, cm - 1, cd) - Date.UTC(py, pm - 1, pd)) / 86400000,
  );
  return diffDays === 1;
}

export function recordDailyCompletion(
  stats: DailyStats,
  dateISO: string,
  moves: number,
  par: number,
): DailyStats {
  const alreadyRecorded = Boolean(stats.completedDays[dateISO]);
  const prevBest = stats.completedDays[dateISO];
  const updatedDays = {
    ...stats.completedDays,
    [dateISO]: {
      moves: prevBest ? Math.min(prevBest.moves, moves) : moves,
      par,
    },
  };

  if (alreadyRecorded) {
    const improvedToPar = prevBest && prevBest.moves > par && moves <= par;
    const next: DailyStats = {
      ...stats,
      parWins: improvedToPar ? stats.parWins + 1 : stats.parWins,
      completedDays: updatedDays,
    };
    saveStats(next);
    return next;
  }

  const nextStreak =
    stats.lastPlayedDate === dateISO
      ? stats.currentStreak
      : isConsecutiveDay(stats.lastPlayedDate, dateISO)
        ? stats.currentStreak + 1
        : 1;

  const next: DailyStats = {
    ...stats,
    played: stats.played + 1,
    parWins: moves <= par ? stats.parWins + 1 : stats.parWins,
    currentStreak: nextStreak,
    bestStreak: Math.max(stats.bestStreak, nextStreak),
    lastPlayedDate: dateISO,
    completedDays: updatedDays,
  };
  saveStats(next);
  return next;
}

export function recordPracticeCompletion(stats: DailyStats, puzzleId: number): DailyStats {
  if (stats.completedPracticeIds.includes(puzzleId)) return stats;
  const next: DailyStats = {
    ...stats,
    completedPracticeIds: [...stats.completedPracticeIds, puzzleId],
  };
  saveStats(next);
  return next;
}
