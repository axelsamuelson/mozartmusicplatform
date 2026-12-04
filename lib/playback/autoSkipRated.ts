/**
 * Auto-skip already-rated tracks in the global Player.
 *
 * Spotify's Web API cannot remove items from the queue, so "removing" is done
 * by skipping a track as soon as it starts playing.
 */

/** Closed range on a scale; null ends are open. */
export type ScaleRange = { min: number | null; max: number | null };

export type AutoSkipSettings = {
  enabled: boolean;
  /** Skip every track I've already rated (subject to the require* flags). */
  skipRated: boolean;
  /** Only skip when the rating has tempo set. */
  requireTempo: boolean;
  /** Only skip when the rating has intensity set. */
  requireIntensity: boolean;
  /** Only skip when the rating has at least one genre tag. */
  requireGenre: boolean;
  /** Filters (rated tracks only): skip when the value falls outside the range. */
  score: ScaleRange;
  tempo: ScaleRange;
  intensity: ScaleRange;
  /** Skip tracks marked "not for" any of these moments. */
  notForMomentIds: number[];
};

/** Compact per-track rating facts used to decide a skip. */
export type RatedTrackFacts = {
  /** Tempo is set. */
  t: boolean;
  /** Intensity is set. */
  i: boolean;
  /** At least one genre tag. */
  g: boolean;
  /** Score 0–100. */
  s?: number;
  /** Tempo value 1–10. */
  tv?: number | null;
  /** Intensity value 1–10. */
  iv?: number | null;
  /** Moment ids marked "not for". */
  nf?: number[];
};

export type RatedTrackIndex = Record<string, RatedTrackFacts>;

const OPEN: ScaleRange = { min: null, max: null };

export const DEFAULT_AUTO_SKIP_SETTINGS: AutoSkipSettings = {
  enabled: false,
  skipRated: true,
  requireTempo: false,
  requireIntensity: false,
  requireGenre: false,
  score: OPEN,
  tempo: OPEN,
  intensity: OPEN,
  notForMomentIds: [],
};

export function rangeActive(r: ScaleRange): boolean {
  return r.min != null || r.max != null;
}

function outside(v: number | null | undefined, r: ScaleRange): boolean {
  if (!rangeActive(r) || typeof v !== "number") return false;
  if (r.min != null && v < r.min) return true;
  if (r.max != null && v > r.max) return true;
  return false;
}

export function filtersActive(s: AutoSkipSettings): boolean {
  return (
    rangeActive(s.score) ||
    rangeActive(s.tempo) ||
    rangeActive(s.intensity) ||
    s.notForMomentIds.length > 0
  );
}

export const AUTO_SKIP_STORAGE_KEY = "wam-auto-skip-rated";
export const AUTO_SKIP_SETTINGS_CHANGED = "wam-auto-skip-settings-changed";

/** Stop auto-skipping after this many skips in a row (e.g. a fully rated playlist). */
export const AUTO_SKIP_MAX_CONSECUTIVE = 25;

export function shouldAutoSkipTrack(
  facts: RatedTrackFacts | undefined,
  settings: AutoSkipSettings,
): boolean {
  // Unrated tracks are never skipped: there is nothing to judge them on.
  if (!settings.enabled || !facts) return false;

  if (settings.skipRated) {
    const meetsRequirements =
      (!settings.requireTempo || facts.t) &&
      (!settings.requireIntensity || facts.i) &&
      (!settings.requireGenre || facts.g);
    if (meetsRequirements) return true;
  }

  if (outside(facts.s, settings.score)) return true;
  if (outside(facts.tv, settings.tempo)) return true;
  if (outside(facts.iv, settings.intensity)) return true;
  if (settings.notForMomentIds.length && facts.nf?.some((id) => settings.notForMomentIds.includes(id))) {
    return true;
  }
  return false;
}

function parseRange(raw: unknown, lo: number, hi: number): ScaleRange {
  if (!raw || typeof raw !== "object") return OPEN;
  const o = raw as Record<string, unknown>;
  const clamp = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : null;
  const min = clamp(o.min);
  const max = clamp(o.max);
  return { min: min === lo ? null : min, max: max === hi ? null : max };
}

export function parseAutoSkipSettings(raw: unknown): AutoSkipSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_AUTO_SKIP_SETTINGS };
  const o = raw as Record<string, unknown>;
  // Migrate the earlier combined setting.
  const legacyTi = o.requireTempoIntensity === true;
  return {
    enabled: o.enabled === true,
    // Older saves had no skipRated: auto-skip meant "skip rated tracks".
    skipRated: o.skipRated !== false,
    requireTempo: o.requireTempo === true || legacyTi,
    requireIntensity: o.requireIntensity === true || legacyTi,
    requireGenre: o.requireGenre === true,
    score: parseRange(o.score, 0, 100),
    tempo: parseRange(o.tempo, 1, 10),
    intensity: parseRange(o.intensity, 1, 10),
    notForMomentIds: Array.isArray(o.notForMomentIds)
      ? o.notForMomentIds.filter((x): x is number => Number.isInteger(x))
      : [],
  };
}

export function loadAutoSkipSettings(): AutoSkipSettings {
  if (typeof window === "undefined") return { ...DEFAULT_AUTO_SKIP_SETTINGS };
  try {
    const raw = window.localStorage.getItem(AUTO_SKIP_STORAGE_KEY);
    return parseAutoSkipSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return { ...DEFAULT_AUTO_SKIP_SETTINGS };
  }
}

export function saveAutoSkipSettings(settings: AutoSkipSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AUTO_SKIP_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable — settings stay in memory for this tab */
  }
  window.dispatchEvent(
    new CustomEvent<AutoSkipSettings>(AUTO_SKIP_SETTINGS_CHANGED, { detail: settings }),
  );
}

/** Build facts from a ratings row (`score`, `tempo`, `intensity`, `rating_genres`, `rating_moments`). */
export function ratedTrackFactsFromRow(row: {
  score?: unknown;
  tempo?: unknown;
  intensity?: unknown;
  rating_genres?: unknown;
  rating_moments?: unknown;
}): RatedTrackFacts {
  const isScale = (v: unknown): v is number => typeof v === "number" && v >= 1 && v <= 10;
  const nf = Array.isArray(row.rating_moments)
    ? (row.rating_moments as Array<{ moment_tag_id?: unknown; excluded?: unknown }>)
        .filter((m) => m.excluded === true && typeof m.moment_tag_id === "number")
        .map((m) => m.moment_tag_id as number)
    : [];
  return {
    t: isScale(row.tempo),
    i: isScale(row.intensity),
    g: Array.isArray(row.rating_genres) && row.rating_genres.length > 0,
    ...(typeof row.score === "number" ? { s: row.score } : {}),
    tv: isScale(row.tempo) ? row.tempo : null,
    iv: isScale(row.intensity) ? row.intensity : null,
    ...(nf.length ? { nf } : {}),
  };
}

function describeRange(label: string, r: ScaleRange): string | null {
  if (!rangeActive(r)) return null;
  if (r.min != null && r.max != null) return `${label} ${r.min}–${r.max}`;
  if (r.min != null) return `${label} ≥${r.min}`;
  return `${label} ≤${r.max}`;
}

/** Short human summary of the active rules, for tooltips. */
export function describeAutoSkip(settings: AutoSkipSettings): string {
  if (!settings.enabled) return "Auto-skip off";
  const parts: string[] = [];
  if (settings.skipRated) {
    const req: string[] = [];
    if (settings.requireTempo) req.push("tempo");
    if (settings.requireIntensity) req.push("intensity");
    if (settings.requireGenre) req.push("genre");
    parts.push(req.length ? `rated tracks with ${req.join(" + ")}` : "all rated tracks");
  }
  const keep = [
    describeRange("score", settings.score),
    describeRange("tempo", settings.tempo),
    describeRange("intensity", settings.intensity),
  ].filter(Boolean);
  if (keep.length) parts.push(`tracks outside ${keep.join(", ")}`);
  if (settings.notForMomentIds.length) {
    parts.push(`${settings.notForMomentIds.length} not-for moment${settings.notForMomentIds.length === 1 ? "" : "s"}`);
  }
  return parts.length ? `Skipping ${parts.join("; ")}` : "Auto-skip on, no rules set";
}
