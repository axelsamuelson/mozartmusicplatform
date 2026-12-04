import {
  hasCustomTempoIntensityRange,
  ratingMatchesAnyVibePreset,
  valueInRange,
} from "@/lib/playlist/tempoIntensityPresets";
import type { RatingDetail } from "@/lib/types/ratings";

export interface WamPlaylistFilters {
  filter_genres: string[] | null;
  /** @deprecated Legacy mood levels — used only when no tempo/intensity filters are set. */
  filter_mood_levels: number[] | null;
  filter_moments: string[] | null;
  /** Drop tracks marked "not for" any of these moments. */
  filter_excluded_moments?: string[] | null;
  filter_min_score: number;
  /** Null/undefined = no upper limit. */
  filter_max_score?: number | null;
  filter_vibes: string[] | null;
  filter_tempo_min: number | null;
  filter_tempo_max: number | null;
  filter_intensity_min: number | null;
  filter_intensity_max: number | null;
  filter_release_year_min: number | null;
  filter_release_year_max: number | null;
}

export function ratingMatchesPlaylistFilters(
  r: RatingDetail,
  f: WamPlaylistFilters,
): boolean {
  if (!r.item || r.item.type !== "track") return false;
  if (r.score < f.filter_min_score) return false;
  if (f.filter_max_score != null && r.score > f.filter_max_score) return false;

  const genreNames = r.genres.map((g) => g.name);
  if (f.filter_genres?.length) {
    if (!genreNames.some((n) => f.filter_genres!.includes(n))) return false;
  }

  const momentNames = r.moments.map((m) => m.name);
  if (f.filter_moments?.length) {
    if (!momentNames.some((n) => f.filter_moments!.includes(n))) return false;
  }
  if (f.filter_excluded_moments?.length) {
    const notFor = (r.excluded_moments ?? []).map((m) => m.name);
    if (notFor.some((n) => f.filter_excluded_moments!.includes(n))) return false;
  }

  const hasVibes = Boolean(f.filter_vibes?.length);
  const hasCustom = hasCustomTempoIntensityRange(f);

  // Vibes and custom tempo/intensity ranges combine (AND).
  if (hasVibes && !ratingMatchesAnyVibePreset(r, f.filter_vibes!)) return false;
  if (
    hasCustom &&
    (!valueInRange(r.tempo, f.filter_tempo_min, f.filter_tempo_max) ||
      !valueInRange(r.intensity, f.filter_intensity_min, f.filter_intensity_max))
  ) {
    return false;
  }
  if (!hasVibes && !hasCustom && f.filter_mood_levels?.length) {
    if (!r.mood || !f.filter_mood_levels.includes(r.mood.level)) return false;
  }

  const year = r.item?.release_year ?? null;
  if (f.filter_release_year_min != null) {
    if (year == null || year < f.filter_release_year_min) return false;
  }
  if (f.filter_release_year_max != null) {
    if (year == null || year > f.filter_release_year_max) return false;
  }

  return true;
}

/** Re-sync when the rating newly matches, or used to match (e.g. score/tags lowered). */
export function playlistNeedsResyncForRating(
  rating: RatingDetail,
  filters: WamPlaylistFilters,
  previous?: RatingDetail | null,
): boolean {
  if (ratingMatchesPlaylistFilters(rating, filters)) return true;
  if (!previous) return false;
  return ratingMatchesPlaylistFilters(previous, filters);
}

export function trackUrisFromRatings(ratings: RatingDetail[]): string[] {
  return ratings
    .filter((r) => r.item?.type === "track")
    .map((r) => `spotify:track:${r.spotify_id}`);
}
