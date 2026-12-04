import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  parseAutoSkipSettings,
  ratedTrackFactsFromRow,
  shouldAutoSkipTrack,
  type AutoSkipSettings,
} from "../autoSkipRated";

const on = (patch: Partial<AutoSkipSettings> = {}): AutoSkipSettings => ({
  enabled: true,
  requireTempo: false,
  requireIntensity: false,
  requireGenre: false,
  ...patch,
});

const all = { t: true, i: true, g: true };

describe("shouldAutoSkipTrack", () => {
  it("never skips when disabled or unrated", () => {
    assert.equal(shouldAutoSkipTrack(all, { ...on(), enabled: false }), false);
    assert.equal(shouldAutoSkipTrack(undefined, on()), false);
  });

  it("skips any rated track when no requirement is set", () => {
    assert.equal(shouldAutoSkipTrack({ t: false, i: false, g: false }, on()), true);
  });

  it("checks tempo and intensity separately", () => {
    const tempo = on({ requireTempo: true });
    assert.equal(shouldAutoSkipTrack({ t: true, i: false, g: false }, tempo), true);
    assert.equal(shouldAutoSkipTrack({ t: false, i: true, g: false }, tempo), false);
    const intensity = on({ requireIntensity: true });
    assert.equal(shouldAutoSkipTrack({ t: false, i: true, g: false }, intensity), true);
    assert.equal(shouldAutoSkipTrack({ t: true, i: false, g: false }, intensity), false);
  });

  it("requires every checked field", () => {
    const s = on({ requireTempo: true, requireIntensity: true, requireGenre: true });
    assert.equal(shouldAutoSkipTrack({ t: true, i: true, g: false }, s), false);
    assert.equal(shouldAutoSkipTrack(all, s), true);
  });
});

describe("ratedTrackFactsFromRow", () => {
  it("reads tempo, intensity and genres independently", () => {
    assert.deepEqual(ratedTrackFactsFromRow({ tempo: 5, intensity: null, rating_genres: [] }), {
      t: true,
      i: false,
      g: false,
    });
    assert.equal(ratedTrackFactsFromRow({ tempo: 0, intensity: 5 }).t, false);
    assert.equal(ratedTrackFactsFromRow({ rating_genres: [{ genre_tag_id: 1 }] }).g, true);
  });
});

describe("parseAutoSkipSettings", () => {
  it("defaults garbage to off", () => {
    assert.deepEqual(parseAutoSkipSettings("x"), {
      enabled: false,
      requireTempo: false,
      requireIntensity: false,
      requireGenre: false,
    });
  });

  it("migrates the combined tempo/intensity setting", () => {
    const s = parseAutoSkipSettings({ enabled: true, requireTempoIntensity: true });
    assert.equal(s.requireTempo, true);
    assert.equal(s.requireIntensity, true);
  });
});
