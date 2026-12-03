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
  requireTempoIntensity: false,
  requireGenre: false,
  ...patch,
});

describe("shouldAutoSkipTrack", () => {
  it("never skips when disabled or unrated", () => {
    assert.equal(shouldAutoSkipTrack({ ti: true, g: true }, { ...on(), enabled: false }), false);
    assert.equal(shouldAutoSkipTrack(undefined, on()), false);
  });

  it("skips any rated track when no requirement is set", () => {
    assert.equal(shouldAutoSkipTrack({ ti: false, g: false }, on()), true);
  });

  it("respects tempo/intensity requirement", () => {
    const s = on({ requireTempoIntensity: true });
    assert.equal(shouldAutoSkipTrack({ ti: false, g: true }, s), false);
    assert.equal(shouldAutoSkipTrack({ ti: true, g: false }, s), true);
  });

  it("respects genre requirement", () => {
    const s = on({ requireGenre: true });
    assert.equal(shouldAutoSkipTrack({ ti: true, g: false }, s), false);
    assert.equal(shouldAutoSkipTrack({ ti: false, g: true }, s), true);
  });

  it("requires both when both are set", () => {
    const s = on({ requireTempoIntensity: true, requireGenre: true });
    assert.equal(shouldAutoSkipTrack({ ti: true, g: false }, s), false);
    assert.equal(shouldAutoSkipTrack({ ti: false, g: true }, s), false);
    assert.equal(shouldAutoSkipTrack({ ti: true, g: true }, s), true);
  });
});

describe("ratedTrackFactsFromRow", () => {
  it("needs both tempo and intensity in range", () => {
    assert.deepEqual(ratedTrackFactsFromRow({ tempo: 5, intensity: 7, rating_genres: [] }), {
      ti: true,
      g: false,
    });
    assert.equal(ratedTrackFactsFromRow({ tempo: 5, intensity: null }).ti, false);
    assert.equal(ratedTrackFactsFromRow({ tempo: 0, intensity: 5 }).ti, false);
  });

  it("detects genres", () => {
    assert.equal(ratedTrackFactsFromRow({ rating_genres: [{ genre_tag_id: 1 }] }).g, true);
    assert.equal(ratedTrackFactsFromRow({ rating_genres: null }).g, false);
  });
});

describe("parseAutoSkipSettings", () => {
  it("defaults garbage to off", () => {
    assert.deepEqual(parseAutoSkipSettings("x"), {
      enabled: false,
      requireTempoIntensity: false,
      requireGenre: false,
    });
    assert.equal(parseAutoSkipSettings({ enabled: "yes" }).enabled, false);
    assert.equal(parseAutoSkipSettings({ enabled: true, requireGenre: true }).requireGenre, true);
  });
});
