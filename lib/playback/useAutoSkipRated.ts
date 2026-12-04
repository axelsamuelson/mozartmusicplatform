"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  AUTO_SKIP_MAX_CONSECUTIVE,
  AUTO_SKIP_SETTINGS_CHANGED,
  AUTO_SKIP_STORAGE_KEY,
  loadAutoSkipSettings,
  saveAutoSkipSettings,
  shouldAutoSkipTrack,
  type AutoSkipSettings,
  type RatedTrackIndex,
} from "@/lib/playback/autoSkipRated";
import { buildHandoffTrackIds, shuffled } from "@/lib/playback/handoffPlan";
import { getKnownPollLeader } from "@/lib/playback/pollLeader";
import { getLastExplicitPlay, playUrisOnActiveDevice } from "@/lib/spotify/player";
import { WAM_RATINGS_MUTATED } from "@/lib/wamRatingEvents";

/** A track the user explicitly started is protected this long. */
const EXPLICIT_PLAY_GRACE_MS = 30_000;
/** After pressing "previous", don't bounce forward again. */
const PREVIOUS_GRACE_MS = 6_000;
const INDEX_REFRESH_DEBOUNCE_MS = 1_500;
/** Hand the filtered queue to Spotify this long before the current track ends. */
const HANDOFF_LEAD_MS = 700;
/** Fetch the context track list this long before the handoff. */
const CONTEXT_PREFETCH_MS = 20_000;
const CONTEXT_CACHE_MS = 10 * 60_000;
/** A track change with more than this left on the previous track was a manual pick. */
const NATURAL_END_WINDOW_MS = 8_000;

/** One handoff per context per this window; protects against any replay loop. */
const SAME_CONTEXT_HANDOFF_COOLDOWN_MS = 30 * 60_000;
const LAST_HANDOFF_KEY = "wam-auto-skip-last-handoff";

function recentlyHandedOff(contextUri: string): boolean {
  try {
    const raw = window.sessionStorage.getItem(LAST_HANDOFF_KEY);
    if (!raw) return false;
    const last = JSON.parse(raw) as { contextUri?: string; at?: number };
    return (
      last.contextUri === contextUri &&
      typeof last.at === "number" &&
      Date.now() - last.at < SAME_CONTEXT_HANDOFF_COOLDOWN_MS
    );
  } catch {
    return false;
  }
}

function rememberHandoff(contextUri: string) {
  try {
    window.sessionStorage.setItem(
      LAST_HANDOFF_KEY,
      JSON.stringify({ contextUri, at: Date.now() }),
    );
  } catch {
    /* storage unavailable */
  }
}

type ContextTracks = { trackIds: string[]; shuffle: boolean };
const contextCache = new Map<string, { at: number; data: ContextTracks }>();

async function loadContextTracks(contextUri: string): Promise<ContextTracks | null> {
  const hit = contextCache.get(contextUri);
  if (hit && Date.now() - hit.at < CONTEXT_CACHE_MS) return hit.data;
  try {
    const res = await fetch(
      `/api/playback/context-tracks?context=${encodeURIComponent(contextUri)}`,
      { cache: "no-store" },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as ContextTracks;
    if (!Array.isArray(data.trackIds)) return null;
    contextCache.set(contextUri, { at: Date.now(), data });
    return data;
  } catch {
    return null;
  }
}

function isHandoffContext(contextUri: string | null | undefined): contextUri is string {
  return typeof contextUri === "string" && /^spotify:(playlist|album):/.test(contextUri);
}

export type AutoSkipPlayback = {
  contextUri: string | null;
  durationMs: number;
  progressMsAtSync: number;
  syncedAt: number;
};

type Options = {
  /** Player is signed in, has a token and no Live Session controls playback. */
  enabled: boolean;
  trackId: string | null;
  isPlaying: boolean;
  isRateableTrack: boolean;
  playback: AutoSkipPlayback | null;
  /** Fallback when no filtered queue can be built (radio, autoplay, manual queue). */
  onSkip: (trackId: string) => void;
  onSuspended: () => void;
  /** Called after Spotify got a filtered queue; `removed` = rated tracks left out. */
  onHandoff?: (removed: number) => void;
};

export function useAutoSkipRated({
  enabled,
  trackId,
  isPlaying,
  isRateableTrack,
  playback,
  onSkip,
  onSuspended,
  onHandoff,
}: Options) {
  // Player renders nothing until auth resolves client-side, so reading storage here is hydration-safe.
  const [settings, setSettings] = useState<AutoSkipSettings>(loadAutoSkipSettings);
  const [index, setIndex] = useState<RatedTrackIndex | null>(null);
  /** Suspension is tied to the settings object; any settings change resumes. */
  const [suspendedFor, setSuspendedFor] = useState<AutoSkipSettings | null>(null);
  const suspended = suspendedFor !== null && suspendedFor === settings;

  const handledTrackIdRef = useRef<string | null>(null);
  const seenFirstTrackRef = useRef(false);
  const consecutiveRef = useRef(0);
  const lastPreviousAtRef = useRef(0);
  const lastWamNextAtRef = useRef(0);
  const handedOffAtRef = useRef(0);
  const handoffBusyRef = useRef(false);
  /** Estimated wall-clock end of the track that is playing (for natural-end detection). */
  const endAtRef = useRef<{ trackId: string; at: number } | null>(null);
  const onSkipRef = useRef(onSkip);
  const onSuspendedRef = useRef(onSuspended);
  const onHandoffRef = useRef(onHandoff);
  const trackIdRef = useRef(trackId);
  const contextUriRef = useRef(playback?.contextUri ?? null);
  const indexRef = useRef<RatedTrackIndex | null>(null);
  const settingsRef = useRef(settings);
  useEffect(() => {
    onSkipRef.current = onSkip;
    onSuspendedRef.current = onSuspended;
    onHandoffRef.current = onHandoff;
    trackIdRef.current = trackId;
    contextUriRef.current = playback?.contextUri ?? null;
    indexRef.current = index;
    settingsRef.current = settings;
  });

  // Settings: localStorage, same-tab event and cross-tab storage event.
  useEffect(() => {
    const onLocal = (e: Event) => {
      const detail = (e as CustomEvent<AutoSkipSettings>).detail;
      setSettings(detail ?? loadAutoSkipSettings());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === AUTO_SKIP_STORAGE_KEY) setSettings(loadAutoSkipSettings());
    };
    window.addEventListener(AUTO_SKIP_SETTINGS_CHANGED, onLocal);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(AUTO_SKIP_SETTINGS_CHANGED, onLocal);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  // A settings change never skips the track that is already playing.
  useEffect(() => {
    handledTrackIdRef.current = trackIdRef.current;
    consecutiveRef.current = 0;
  }, [settings]);

  const active = enabled && settings.enabled;

  // Rated-track index: loaded while active, refreshed after rating changes.
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let timer: number | undefined;

    const load = async () => {
      try {
        const res = await fetch("/api/ratings?skip_index=1", { cache: "no-store" });
        if (!res.ok) return;
        const body = (await res.json()) as { index?: RatedTrackIndex };
        if (!cancelled && body.index) setIndex(body.index);
      } catch {
        /* keep previous index */
      }
    };

    void load();
    const onMutated = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void load(), INDEX_REFRESH_DEBOUNCE_MS);
    };
    window.addEventListener(WAM_RATINGS_MUTATED, onMutated);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener(WAM_RATINGS_MUTATED, onMutated);
    };
  }, [active]);

  /**
   * Replace the playing context with its remaining unrated tracks. Spotify then
   * plays only those, even with WAM closed. `afterTrackId` = the track whose
   * successors we keep (current track, or a rated track we are jumping past).
   */
  const handoff = useCallback(async (contextUri: string, afterTrackId: string) => {
    const idx = indexRef.current;
    if (!idx || handoffBusyRef.current) return false;
    if (recentlyHandedOff(contextUri)) return false;
    handoffBusyRef.current = true;
    try {
      // Shuffle state can change between handoffs, so don't trust a cached copy.
      contextCache.delete(contextUri);
      const ctx = await loadContextTracks(contextUri);
      if (!ctx) return false;
      const plan = buildHandoffTrackIds({
        contextTrackIds: ctx.trackIds,
        currentTrackId: afterTrackId,
        shuffle: ctx.shuffle,
        index: idx,
        settings: settingsRef.current,
      });
      if (plan.removed === 0 || plan.ids.length === 0) return false;
      // Bail if the user moved on while we were loading.
      if (contextUriRef.current !== contextUri || trackIdRef.current !== afterTrackId) {
        return false;
      }
      const ids = ctx.shuffle ? shuffled(plan.ids) : plan.ids;
      rememberHandoff(contextUri);
      await playUrisOnActiveDevice(ids.map((id) => `spotify:track:${id}`));
      handedOffAtRef.current = Date.now();
      onHandoffRef.current?.(plan.removed);
      return true;
    } catch {
      return false;
    } finally {
      handoffBusyRef.current = false;
    }
  }, []);

  const contextUri = playback?.contextUri ?? null;
  const durationMs = playback?.durationMs ?? 0;
  const progressMsAtSync = playback?.progressMsAtSync ?? 0;
  const syncedAt = playback?.syncedAt ?? 0;

  // Track the expected end of the current track.
  useEffect(() => {
    if (!trackId || !isPlaying || durationMs <= 0 || syncedAt <= 0) return;
    endAtRef.current = {
      trackId,
      at: syncedAt + Math.max(0, durationMs - progressMsAtSync),
    };
  }, [trackId, isPlaying, durationMs, progressMsAtSync, syncedAt]);

  // Seamless path: just before the current track ends, swap the rest of the
  // playlist/album for a version without rated tracks.
  useEffect(() => {
    if (!active || suspended || !index || !isPlaying || !trackId) return;
    if (!isHandoffContext(contextUri)) return;
    if (getKnownPollLeader() === false) return;
    if (durationMs <= 0 || syncedAt <= 0) return;
    // Just handed off: Spotify is switching to our list.
    if (Date.now() - handedOffAtRef.current < 15_000) return;

    const remaining = syncedAt + (durationMs - progressMsAtSync) - Date.now();
    if (remaining < -2_000) return;

    const prefetch = window.setTimeout(
      () => void loadContextTracks(contextUri),
      Math.max(0, remaining - HANDOFF_LEAD_MS - CONTEXT_PREFETCH_MS),
    );
    const fire = window.setTimeout(
      () => void handoff(contextUri, trackId),
      Math.max(0, remaining - HANDOFF_LEAD_MS),
    );
    return () => {
      window.clearTimeout(prefetch);
      window.clearTimeout(fire);
    };
  }, [
    active,
    suspended,
    index,
    isPlaying,
    trackId,
    contextUri,
    durationMs,
    progressMsAtSync,
    syncedAt,
    handoff,
  ]);

  // Decide once per track change.
  useEffect(() => {
    if (!trackId) return;
    if (!seenFirstTrackRef.current) {
      // Whatever is playing when the app loads is left alone.
      seenFirstTrackRef.current = true;
      handledTrackIdRef.current = trackId;
      return;
    }
    if (handledTrackIdRef.current === trackId) return;
    if (!active || suspended || !index || !isPlaying || !isRateableTrack) return;
    // Only one tab acts on a track change.
    if (getKnownPollLeader() === false) return;

    handledTrackIdRef.current = trackId;

    const now = Date.now();
    const explicit = getLastExplicitPlay();
    if (
      explicit &&
      explicit.uri === `spotify:track:${trackId}` &&
      now - explicit.at < EXPLICIT_PLAY_GRACE_MS
    ) {
      consecutiveRef.current = 0;
      return;
    }
    if (now - lastPreviousAtRef.current < PREVIOUS_GRACE_MS) {
      consecutiveRef.current = 0;
      return;
    }
    // A track picked by hand in Spotify (previous one still had time left) is respected.
    const prevEnd = endAtRef.current;
    const natural =
      !prevEnd || prevEnd.trackId === trackId || now >= prevEnd.at - NATURAL_END_WINDOW_MS;
    const viaWamNext = now - lastWamNextAtRef.current < PREVIOUS_GRACE_MS;
    if (!natural && !viaWamNext) {
      consecutiveRef.current = 0;
      return;
    }

    if (!shouldAutoSkipTrack(index[trackId], settings)) {
      consecutiveRef.current = 0;
      return;
    }

    consecutiveRef.current += 1;
    if (consecutiveRef.current > AUTO_SKIP_MAX_CONSECUTIVE) {
      setSuspendedFor(settings);
      onSuspendedRef.current();
      return;
    }
    // Prefer one jump to a filtered queue over skipping track by track.
    const ctx = contextUriRef.current;
    if (isHandoffContext(ctx)) {
      void handoff(ctx, trackId).then((ok) => {
        if (!ok && trackIdRef.current === trackId) onSkipRef.current(trackId);
      });
      return;
    }
    onSkipRef.current(trackId);
  }, [active, index, isPlaying, isRateableTrack, settings, suspended, trackId, handoff]);

  const markManualPrevious = useCallback(() => {
    lastPreviousAtRef.current = Date.now();
  }, []);

  /** WAM's own Next button: landing on a rated track should still skip it. */
  const markWamNext = useCallback(() => {
    lastWamNextAtRef.current = Date.now();
  }, []);

  const updateSettings = useCallback((patch: Partial<AutoSkipSettings>) => {
    const next = { ...loadAutoSkipSettings(), ...patch };
    saveAutoSkipSettings(next);
  }, []);

  return { settings, updateSettings, suspended, markManualPrevious, markWamNext };
}
