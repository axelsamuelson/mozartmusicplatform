import {
  shouldAutoSkipTrack,
  type AutoSkipSettings,
  type RatedTrackIndex,
} from "@/lib/playback/autoSkipRated";

/** Spotify accepts a uris list on /me/player/play; keep it well within limits. */
export const HANDOFF_MAX_URIS = 300;

/**
 * Track ids to hand to Spotify instead of the original context: the rest of the
 * context (or everything but the current track when shuffling), minus tracks
 * auto-skip would skip. Pure so it can be tested.
 */
export function buildHandoffTrackIds(params: {
  contextTrackIds: string[];
  currentTrackId: string | null;
  shuffle: boolean;
  index: RatedTrackIndex;
  settings: AutoSkipSettings;
  max?: number;
}): { ids: string[]; removed: number } {
  const { contextTrackIds, currentTrackId, shuffle, index, settings } = params;
  const max = params.max ?? HANDOFF_MAX_URIS;

  let candidates = contextTrackIds;
  if (!shuffle && currentTrackId) {
    const at = contextTrackIds.indexOf(currentTrackId);
    // Unknown position (relinked id, track not in this context): starting from the
    // top would replay the playlist from its first unrated track, so don't hand off.
    if (at < 0) return { ids: [], removed: 0 };
    candidates = contextTrackIds.slice(at + 1);
  }

  const seen = new Set<string>();
  const ids: string[] = [];
  let removed = 0;
  for (const id of candidates) {
    if (id === currentTrackId || seen.has(id)) continue;
    seen.add(id);
    if (shouldAutoSkipTrack(index[id], settings)) {
      removed += 1;
      continue;
    }
    if (ids.length < max) ids.push(id);
  }
  return { ids, removed };
}

/** Fisher–Yates; with shuffle on, a filtered list must not always start at the same track. */
export function shuffled<T>(xs: T[], random: () => number = Math.random): T[] {
  const out = xs.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
