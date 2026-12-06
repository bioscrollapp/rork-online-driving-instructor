import createContextHook from "@nkzw/create-context-hook";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { calcLevel } from "@/lib/levels";

/**
 * Learner progress: XP, daily streak, activity calendar and lifetime stats.
 * Stored on-device with AsyncStorage so it survives app restarts.
 */
export type ProgressState = {
  xp: number;
  currentStreak: number;
  bestStreak: number;
  /** Local date (YYYY-MM-DD) of the last day the learner did any practice */
  lastActiveDay: string | null;
  /** Local dates with practice, newest last; trimmed to the last 60 */
  activeDays: string[];
  totalAnswered: number;
  totalCorrect: number;
  secondsLearning: number;
  mocksTaken: number;
  mocksPassed: number;
  /** Answers per question category, e.g. "Road Signs" */
  categoryStats: Record<string, CategoryTally>;
};

export type CategoryTally = { correct: number; total: number };

function addTally(
  stats: Record<string, CategoryTally>,
  category: string | undefined,
  correct: number,
  total: number,
): Record<string, CategoryTally> {
  if (!category) return stats;
  const prev = stats[category] ?? { correct: 0, total: 0 };
  return {
    ...stats,
    [category]: { correct: prev.correct + correct, total: prev.total + total },
  };
}

const STORAGE_KEY = "todi.progress.v1";
const MAX_ACTIVE_DAYS = 60;

export const XP_PER_CORRECT = 10;
export const XP_PER_MOCK_CORRECT = 5;
export const XP_MOCK_PASS_BONUS = 150;

const DEFAULTS: ProgressState = {
  xp: 0,
  currentStreak: 0,
  bestStreak: 0,
  lastActiveDay: null,
  activeDays: [],
  totalAnswered: 0,
  totalCorrect: 0,
  secondsLearning: 0,
  mocksTaken: 0,
  mocksPassed: 0,
  categoryStats: {},
};

export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Whole calendar days from a to b (both YYYY-MM-DD). */
function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  const ua = Date.UTC(ay, am - 1, ad);
  const ub = Date.UTC(by, bm - 1, bd);
  return Math.round((ub - ua) / 86_400_000);
}

/** Mark today as active and move the streak on if needed. */
function touchToday(s: ProgressState): ProgressState {
  const today = dayKey();
  if (s.lastActiveDay === today) return s;
  const gap = s.lastActiveDay ? daysBetween(s.lastActiveDay, today) : Infinity;
  const currentStreak = gap === 1 ? s.currentStreak + 1 : 1;
  const activeDays = [...s.activeDays.filter((d) => d !== today), today].slice(
    -MAX_ACTIVE_DAYS,
  );
  return {
    ...s,
    currentStreak,
    bestStreak: Math.max(s.bestStreak, currentStreak),
    lastActiveDay: today,
    activeDays,
  };
}

export type LevelUpEvent = { level: number; title: string };

export const [ProgressProvider, useProgress] = createContextHook(() => {
  const [state, setState] = useState<ProgressState>(DEFAULTS);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  /** Streak length that was lost since the last visit (shown once). */
  const [brokenStreak, setBrokenStreak] = useState<number>(0);
  const [pendingLevelUp, setPendingLevelUp] = useState<LevelUpEvent | null>(null);
  const stateRef = useRef<ProgressState>(DEFAULTS);

  const persist = useCallback((next: ProgressState) => {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch((e) =>
      console.log("[Progress] save failed", e),
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let loaded = DEFAULTS;
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) loaded = { ...DEFAULTS, ...(JSON.parse(raw) as Partial<ProgressState>) };
      } catch (e) {
        console.log("[Progress] load failed", e);
      }
      // A gap of 2+ days since the last practice breaks the streak.
      if (
        loaded.lastActiveDay &&
        loaded.currentStreak > 0 &&
        daysBetween(loaded.lastActiveDay, dayKey()) >= 2
      ) {
        if (!cancelled) setBrokenStreak(loaded.currentStreak);
        loaded = { ...loaded, currentStreak: 0 };
        persist(loaded);
      }
      if (cancelled) return;
      stateRef.current = loaded;
      setState(loaded);
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [persist]);

  const apply = useCallback(
    (fn: (s: ProgressState) => ProgressState) => {
      const prev = stateRef.current;
      const next = fn(prev);
      if (next === prev) return;
      const before = calcLevel(prev.xp);
      const after = calcLevel(next.xp);
      if (after.level > before.level) {
        console.log("[Progress] level up", after.level);
        setPendingLevelUp({ level: after.level, title: after.title });
      }
      stateRef.current = next;
      setState(next);
      persist(next);
    },
    [persist],
  );

  const recordAnswer = useCallback(
    (correct: boolean, category?: string) => {
      apply((s) => {
        const t = touchToday(s);
        return {
          ...t,
          categoryStats: addTally(t.categoryStats, category, correct ? 1 : 0, 1),
          xp: t.xp + (correct ? XP_PER_CORRECT : 0),
          totalAnswered: t.totalAnswered + 1,
          totalCorrect: t.totalCorrect + (correct ? 1 : 0),
        };
      });
    },
    [apply],
  );

  const recordStudyTime = useCallback(
    (seconds: number) => {
      if (!(seconds > 0)) return;
      // Cap a single session so a phone left open doesn't inflate the stat.
      const capped = Math.min(Math.round(seconds), 60 * 60);
      apply((s) => ({ ...s, secondsLearning: s.secondsLearning + capped }));
    },
    [apply],
  );

  /** Returns the XP awarded so the results screen can show it. */
  const recordMock = useCallback(
    (r: {
      score: number;
      total: number;
      passed: boolean;
      seconds: number;
      byCategory?: { category: string; correct: number; total: number }[];
    }) => {
      const earned =
        r.score * XP_PER_MOCK_CORRECT + (r.passed ? XP_MOCK_PASS_BONUS : 0);
      apply((s) => {
        const t = touchToday(s);
        let categoryStats = t.categoryStats;
        for (const c of r.byCategory ?? []) {
          categoryStats = addTally(categoryStats, c.category, c.correct, c.total);
        }
        return {
          ...t,
          categoryStats,
          xp: t.xp + earned,
          totalAnswered: t.totalAnswered + r.total,
          totalCorrect: t.totalCorrect + r.score,
          secondsLearning: t.secondsLearning + Math.max(0, Math.round(r.seconds)),
          mocksTaken: t.mocksTaken + 1,
          mocksPassed: t.mocksPassed + (r.passed ? 1 : 0),
        };
      });
      return earned;
    },
    [apply],
  );

  const clearBrokenStreak = useCallback(() => setBrokenStreak(0), []);
  const clearPendingLevelUp = useCallback(() => setPendingLevelUp(null), []);

  const level = useMemo(() => calcLevel(state.xp), [state.xp]);
  const practisedToday = state.lastActiveDay === dayKey();

  return {
    ...state,
    level,
    practisedToday,
    isLoading,
    brokenStreak,
    pendingLevelUp,
    recordAnswer,
    recordStudyTime,
    recordMock,
    clearBrokenStreak,
    clearPendingLevelUp,
  };
});
