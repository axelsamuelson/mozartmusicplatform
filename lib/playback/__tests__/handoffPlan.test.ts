import { describe, it } from "node:test";
import assert from "node:assert/strict";

import type { AutoSkipSettings } from "../autoSkipRated";
import { buildHandoffTrackIds, shuffled } from "../handoffPlan";

const settings: AutoSkipSettings = {
  enabled: true,
  requireTempo: false,
  requireIntensity: false,
  requireGenre: false,
};
const rated = { t: true, i: true, g: true };

describe("buildHandoffTrackIds", () => {
  it("keeps the rest of the context after the current track, minus rated ones", () => {
    const r = buildHandoffTrackIds({
      contextTrackIds: ["a", "b", "c", "d", "e"],
      currentTrackId: "b",
      shuffle: false,
      index: { c: rated, e: rated, a: rated },
      settings,
    });
    assert.deepEqual(r, { ids: ["d"], removed: 2 });
  });

  it("uses the whole context except the current track when shuffling", () => {
    const r = buildHandoffTrackIds({
      contextTrackIds: ["a", "b", "c", "b"],
      currentTrackId: "c",
      shuffle: true,
      index: { a: rated },
      settings,
    });
    assert.deepEqual(r, { ids: ["b"], removed: 1 });
  });

  it("does not hand off when the current track isn't in the context", () => {
    const r = buildHandoffTrackIds({
      contextTrackIds: ["a", "b", "c"],
      currentTrackId: "x",
      shuffle: false,
      index: { a: rated },
      settings,
    });
    assert.deepEqual(r, { ids: [], removed: 0 });
  });

  it("shuffled keeps all items", () => {
    let seed = 0.3;
    const rnd = () => (seed = (seed * 9301 + 0.49297) % 1);
    const out = shuffled(["a", "b", "c", "d"], rnd);
    assert.deepEqual([...out].sort(), ["a", "b", "c", "d"]);
  });

  it("respects requirement settings", () => {
    const r = buildHandoffTrackIds({
      contextTrackIds: ["a", "b"],
      currentTrackId: null,
      shuffle: false,
      index: { a: { t: false, i: false, g: true }, b: rated },
      settings: { ...settings, requireTempo: true },
      max: 10,
    });
    assert.deepEqual(r, { ids: ["a"], removed: 1 });
  });
});
