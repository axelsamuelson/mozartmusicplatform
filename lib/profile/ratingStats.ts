/** Pure helpers for the profile stat cards (local-time days). */

export function localDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Ratings per local day for the last `days` days, oldest first (today last). */
export function dailyCounts(
  ratedAt: string[],
  days: number,
  now = new Date(),
): { key: string; date: Date; count: number }[] {
  const out: { key: string; date: Date; count: number }[] = [];
  const index = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = localDayKey(d);
    index.set(key, out.length);
    out.push({ key, date: d, count: 0 });
  }
  for (const iso of ratedAt) {
    const t = new Date(iso);
    if (Number.isNaN(t.getTime())) continue;
    const at = index.get(localDayKey(t));
    if (at != null) out[at]!.count += 1;
  }
  return out;
}

/** Ratings in the last 7 days vs the 7 days before (rolling, local days). */
export function weekOverWeek(
  ratedAt: string[],
  now = new Date(),
): { thisWeek: number; lastWeek: number } {
  const days = dailyCounts(ratedAt, 14, now);
  const sum = (xs: typeof days) => xs.reduce((n, d) => n + d.count, 0);
  return { thisWeek: sum(days.slice(7)), lastWeek: sum(days.slice(0, 7)) };
}

/**
 * Consecutive local days with at least one rating, ending today
 * (or yesterday, so the streak doesn't read 0 before you've rated today).
 */
export function currentStreak(ratedAt: string[], now = new Date()): number {
  const days = new Set<string>();
  for (const iso of ratedAt) {
    const t = new Date(iso);
    if (!Number.isNaN(t.getTime())) days.add(localDayKey(t));
  }
  let cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days.has(localDayKey(cursor))) {
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
  }
  let streak = 0;
  while (days.has(localDayKey(cursor))) {
    streak += 1;
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
  }
  return streak;
}

export function percent(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return (part / whole) * 100;
}
