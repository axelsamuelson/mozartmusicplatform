"use client";

import { useSyncExternalStore } from "react";

/** Long-press pinned tags, shared by every TagPicker in the tab. */
export type PinnedTags = { genre: number[]; moment: number[] };
export type PinKind = keyof PinnedTags;

const EMPTY: PinnedTags = { genre: [], moment: [] };

let state: PinnedTags = EMPTY;
let loaded = false;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit(next: PinnedTags) {
  state = next;
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function loadPinnedTags(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (inflight) return inflight;
  inflight = fetch("/api/tags/pins", { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) return;
      const body = (await res.json().catch(() => ({}))) as Partial<PinnedTags>;
      loaded = true;
      emit({
        genre: (body.genre ?? []).filter(Number.isInteger),
        moment: (body.moment ?? []).filter(Number.isInteger),
      });
    })
    .catch(() => {})
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function isPinned(pins: PinnedTags, kind: PinKind, id: number): boolean {
  return pins[kind].includes(id);
}

/** Optimistic toggle; reverts if the server rejects it. Resolves to the new pinned state. */
export async function togglePinnedTag(kind: PinKind, id: number): Promise<boolean> {
  const before = state;
  const pinned = !before[kind].includes(id);
  emit({
    ...before,
    [kind]: pinned ? [...before[kind], id] : before[kind].filter((x) => x !== id),
  });
  try {
    const res = await fetch("/api/tags/pins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, tag_id: id, pinned }),
    });
    if (!res.ok) throw new Error("pin failed");
    return pinned;
  } catch (e) {
    emit(before);
    throw e;
  }
}

export function usePinnedTags(): PinnedTags {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => EMPTY,
  );
}
