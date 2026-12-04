import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_AUTO_SKIP_SETTINGS,
  parseAutoSkipSettings,
  ratedTrackFactsFromRow,
  shouldAutoSkipTrack,
  type AutoSkipSettings,
} from "../autoSkipRated";

const on = (patch: Partial<AutoSkipSettings> = {}): AutoSkipSettings => ({
  ...DEFAULT_AUTO_SKIP_SETTINGS,
  enabled: true,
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
    const f = ratedTrackFactsFromRow({ tempo: 5, intensity: null, rating_genres: [] });
    assert.equal(f.t, true);
    assert.equal(f.i, false);
    assert.equal(f.g, false);
    assert.equal(f.tv, 5);
    assert.equal(ratedTrackFactsFromRow({ tempo: 0, intensity: 5 }).t, false);
    assert.equal(ratedTrackFactsFromRow({ rating_genres: [{ genre_tag_id: 1 }] }).g, true);
  });
});

describe("parseAutoSkipSettings", () => {
  it("defaults garbage to off", () => {
    assert.deepEqual(parseAutoSkipSettings("x"), DEFAULT_AUTO_SKIP_SETTINGS);
  });

  it("migrates the combined tempo/intensity setting", () => {
    const s = parseAutoSkipSettings({ enabled: true, requireTempoIntensity: true });
    assert.equal(s.requireTempo, true);
    assert.equal(s.requireIntensity, true);
  });
});

describe("auto-skip filters", () => {
  const facts = { t: true, i: true, g: true, s: 62, tv: 4, iv: 8, nf: [7] };
  const filtersOnly = (patch: Partial<AutoSkipSettings>) => on({ skipRated: false, ...patch });

  it("does nothing with skipRated off and no filters", () => {
    assert.equal(shouldAutoSkipTrack(facts, filtersOnly({})), false);
  });

  it("skips scores outside the range", () => {
    assert.equal(shouldAutoSkipTrack(facts, filtersOnly({ score: { min: 70, max: null } })), true);
    assert.equal(shouldAutoSkipTrack(facts, filtersOnly({ score: { min: 60, max: 80 } })), false);
  });

  it("skips intensity/tempo outside the range, ignores missing values", () => {
    assert.equal(shouldAutoSkipTrack(facts, filtersOnly({ intensity: { min: null, max: 6 } })), true);
    assert.equal(shouldAutoSkipTrack(facts, filtersOnly({ tempo: { min: 3, max: 6 } })), false);
    assert.equal(
      shouldAutoSkipTrack({ ...facts, iv: null }, filtersOnly({ intensity: { min: null, max: 6 } })),
      false,
    );
  });

  it("skips tracks marked not-for a chosen moment", () => {
    assert.equal(shouldAutoSkipTrack(facts, filtersOnly({ notForMomentIds: [7] })), true);
    assert.equal(shouldAutoSkipTrack(facts, filtersOnly({ notForMomentIds: [3] })), false);
  });

  it("never skips unrated tracks via filters", () => {
    assert.equal(shouldAutoSkipTrack(undefined, filtersOnly({ score: { min: 90, max: null } })), false);
  });

  it("keeps old saves skipping rated tracks", () => {
    assert.equal(parseAutoSkipSettings({ enabled: true }).skipRated, true);
  });
});
