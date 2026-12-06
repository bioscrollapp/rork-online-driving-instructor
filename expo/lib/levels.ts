export type LevelInfo = {
  level: number;
  title: string;
  /** XP earned since the start of this level */
  into: number;
  /** XP needed to go from this level to the next */
  span: number;
  /** Total XP at which the next level starts */
  nextAt: number;
};

export const LEVEL_TIERS = [
  { at: 0, title: "Rookie" },
  { at: 250, title: "Cadet" },
  { at: 750, title: "Learner Driver" },
  { at: 1500, title: "Confident Driver" },
  { at: 2500, title: "Theory Pro" },
  { at: 4000, title: "Test Ready" },
] as const;

/** After the last named tier, each further level needs this much XP. */
const BEYOND_TIER_SPAN = 1500;

export function calcLevel(xp: number): LevelInfo {
  const last = LEVEL_TIERS[LEVEL_TIERS.length - 1];
  if (xp >= last.at) {
    const extra = Math.floor((xp - last.at) / BEYOND_TIER_SPAN);
    const lower = last.at + extra * BEYOND_TIER_SPAN;
    return {
      level: LEVEL_TIERS.length + extra,
      title: last.title,
      into: xp - lower,
      span: BEYOND_TIER_SPAN,
      nextAt: lower + BEYOND_TIER_SPAN,
    };
  }
  let i = 0;
  while (i + 1 < LEVEL_TIERS.length && xp >= LEVEL_TIERS[i + 1].at) i++;
  const lower = LEVEL_TIERS[i].at;
  const upper = LEVEL_TIERS[i + 1].at;
  return {
    level: i + 1,
    title: LEVEL_TIERS[i].title,
    into: xp - lower,
    span: upper - lower,
    nextAt: upper,
  };
}
