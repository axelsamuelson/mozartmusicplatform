/**
 * Auto-skip already-rated tracks in the global Player.
 *
 * Spotify's Web API cannot remove items from the queue, so "removing" is done
 * by skipping a track as soon as it starts playing.
 */

export type AutoSkipSettings = {
  enabled: boolean;
  /** Only skip when the rating has tempo set. */
  requireTempo: boolean;
  /** Only skip when the rating has intensity set. */
  requireIntensity: boolean;
  /** Only skip when the rating has at least one genre tag. */
  requireGenre: boolean;
};

/** Compact per-track rating facts used to decide a skip. */
export type RatedTrackFacts = {
  /** Tempo is set. */
  t: boolean;
  /** Intensity is set. */
  i: boolean;
  /** At least one genre tag. */
  g: boolean;
};

export type RatedTrackIndex = Record<string, RatedTrackFacts>;

export const DEFAULT_AUTO_SKIP_SETTINGS: AutoSkipSettings = {
  enabled: false,
  requireTempo: false,
  requireIntensity: false,
  requireGenre: false,
};

export const AUTO_SKIP_STORAGE_KEY = "wam-auto-skip-rated";
export const AUTO_SKIP_SETTINGS_CHANGED = "wam-auto-skip-settings-changed";

/** Stop auto-skipping after this many skips in a row (e.g. a fully rated playlist). */
export const AUTO_SKIP_MAX_CONSECUTIVE = 25;

export function shouldAutoSkipTrack(
  facts: RatedTrackFacts | undefined,
  settings: AutoSkipSettings,
): boolean {
  if (!settings.enabled || !facts) return false;
  if (settings.requireTempo && !facts.t) return false;
  if (settings.requireIntensity && !facts.i) return false;
  if (settings.requireGenre && !facts.g) return false;
  return true;
}

export function parseAutoSkipSettings(raw: unknown): AutoSkipSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_AUTO_SKIP_SETTINGS };
  const o = raw as Record<string, unknown>;
  // Migrate the earlier combined setting.
  const legacyTi = o.requireTempoIntensity === true;
  return {
    enabled: o.enabled === true,
    requireTempo: o.requireTempo === true || legacyTi,
    requireIntensity: o.requireIntensity === true || legacyTi,
    requireGenre: o.requireGenre === true,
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

/** Build facts from a ratings row (`tempo`, `intensity`, `rating_genres`). */
export function ratedTrackFactsFromRow(row: {
  tempo?: unknown;
  intensity?: unknown;
  rating_genres?: unknown;
}): RatedTrackFacts {
  const isScale = (v: unknown) => typeof v === "number" && v >= 1 && v <= 10;
  return {
    t: isScale(row.tempo),
    i: isScale(row.intensity),
    g: Array.isArray(row.rating_genres) && row.rating_genres.length > 0,
  };
}

/** Short human summary of the active rule, for tooltips and toasts. */
export function describeAutoSkip(settings: AutoSkipSettings): string {
  if (!settings.enabled) return "Auto-skip off";
  const parts: string[] = [];
  if (settings.requireTempo) parts.push("tempo");
  if (settings.requireIntensity) parts.push("intensity");
  if (settings.requireGenre) parts.push("genre");
  if (parts.length === 0) return "Skipping all rated tracks";
  return `Skipping rated tracks with ${parts.join(" + ")}`;
}
