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
import { getKnownPollLeader } from "@/lib/playback/pollLeader";
import { getLastExplicitPlay } from "@/lib/spotify/player";
import { WAM_RATINGS_MUTATED } from "@/lib/wamRatingEvents";

/** A track the user explicitly started is protected this long. */
const EXPLICIT_PLAY_GRACE_MS = 30_000;
/** After pressing "previous", don't bounce forward again. */
const PREVIOUS_GRACE_MS = 6_000;
const INDEX_REFRESH_DEBOUNCE_MS = 1_500;

type Options = {
  /** Player is signed in, has a token and no Live Session controls playback. */
  enabled: boolean;
  trackId: string | null;
  isPlaying: boolean;
  isRateableTrack: boolean;
  onSkip: (trackId: string) => void;
  onSuspended: () => void;
};

export function useAutoSkipRated({
  enabled,
  trackId,
  isPlaying,
  isRateableTrack,
  onSkip,
  onSuspended,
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
  const onSkipRef = useRef(onSkip);
  const onSuspendedRef = useRef(onSuspended);
  const trackIdRef = useRef(trackId);
  useEffect(() => {
    onSkipRef.current = onSkip;
    onSuspendedRef.current = onSuspended;
    trackIdRef.current = trackId;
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
    onSkipRef.current(trackId);
  }, [active, index, isPlaying, isRateableTrack, settings, suspended, trackId]);

  const markManualPrevious = useCallback(() => {
    lastPreviousAtRef.current = Date.now();
  }, []);

  const updateSettings = useCallback((patch: Partial<AutoSkipSettings>) => {
    const next = { ...loadAutoSkipSettings(), ...patch };
    saveAutoSkipSettings(next);
  }, []);

  return { settings, updateSettings, suspended, markManualPrevious };
}
