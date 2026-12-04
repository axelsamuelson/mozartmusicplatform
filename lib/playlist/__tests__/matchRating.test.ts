import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  playlistNeedsResyncForRating,
  ratingMatchesPlaylistFilters,
  type WamPlaylistFilters,
} from "../matchRating";
import type { RatingDetail } from "../../types/ratings";

const baseFilters: WamPlaylistFilters = {
  filter_genres: ["Rock"],
  filter_mood_levels: null,
  filter_moments: null,
  filter_min_score: 50,
  filter_vibes: null,
  filter_tempo_min: null,
  filter_tempo_max: null,
  filter_intensity_min: null,
  filter_intensity_max: null,
  filter_release_year_min: null,
  filter_release_year_max: null,
};

function rating(partial: Partial<RatingDetail> & Pick<RatingDetail, "score">): RatingDetail {
  return {
    id: "r1",
    spotify_id: "t1",
    comment: null,
    created_at: "",
    updated_at: "",
    tempo: null,
    intensity: null,
    genres: [{ id: 1, name: "Rock" }],
    mood: null,
    moments: [],
    item: {
      spotify_id: "t1",
      type: "track",
      name: "Song",
      artist_name: "A",
      image_url: null,
    },
    ...partial,
  };
}

describe("playlistNeedsResyncForRating", () => {
  it("resyncs when new rating matches", () => {
    assert.equal(
      playlistNeedsResyncForRating(rating({ score: 80 }), baseFilters),
      true,
    );
  });

  it("resyncs when only the previous rating matched (tag exit)", () => {
    const previous = rating({
      score: 80,
      genres: [{ id: 1, name: "Rock" }],
    });
    const next = rating({
      score: 80,
      genres: [{ id: 2, name: "Jazz" }],
    });
    assert.equal(ratingMatchesPlaylistFilters(next, baseFilters), false);
    assert.equal(
      playlistNeedsResyncForRating(next, baseFilters, previous),
      true,
    );
  });

  it("does not resync when neither side matches", () => {
    const previous = rating({
      score: 80,
      genres: [{ id: 2, name: "Jazz" }],
    });
    const next = rating({
      score: 80,
      genres: [{ id: 3, name: "Pop" }],
    });
    assert.equal(
      playlistNeedsResyncForRating(next, baseFilters, previous),
      false,
    );
  });

  it("resyncs when score drops below playlist minimum (previous matched)", () => {
    const previous = rating({ score: 80 });
    const next = rating({ score: 30 });
    const minScoreFilters: WamPlaylistFilters = {
      ...baseFilters,
      filter_genres: null,
    };
    assert.equal(ratingMatchesPlaylistFilters(next, minScoreFilters), false);
    assert.equal(
      playlistNeedsResyncForRating(next, minScoreFilters, previous),
      true,
    );
  });

  it("resyncs when tempo exits custom filter range", () => {
    const tempoFilters: WamPlaylistFilters = {
      ...baseFilters,
      filter_genres: null,
      filter_tempo_min: 7,
      filter_tempo_max: 10,
    };
    const previous = rating({ score: 80, tempo: 8, intensity: 5 });
    const next = rating({ score: 80, tempo: 3, intensity: 5 });
    assert.equal(ratingMatchesPlaylistFilters(next, tempoFilters), false);
    assert.equal(
      playlistNeedsResyncForRating(next, tempoFilters, previous),
      true,
    );
  });

  it("resyncs for delete when only previous rating matched", () => {
    const deleted = rating({ score: 80 });
    assert.equal(
      playlistNeedsResyncForRating(deleted, baseFilters, deleted),
      true,
    );
  });
});

describe("ratingMatchesPlaylistFilters tempo/intensity", () => {
  const f: WamPlaylistFilters = {
    ...baseFilters,
    filter_genres: null,
    filter_tempo_min: 6,
    filter_tempo_max: 10,
    filter_intensity_min: null,
    filter_intensity_max: 4,
  };

  it("matches custom tempo and intensity ranges", () => {
    assert.equal(ratingMatchesPlaylistFilters(rating({ score: 80, tempo: 7, intensity: 3 }), f), true);
    assert.equal(ratingMatchesPlaylistFilters(rating({ score: 80, tempo: 5, intensity: 3 }), f), false);
    assert.equal(ratingMatchesPlaylistFilters(rating({ score: 80, tempo: 7, intensity: 5 }), f), false);
    assert.equal(ratingMatchesPlaylistFilters(rating({ score: 80, tempo: null, intensity: 3 }), f), false);
  });

  it("combines vibes and ranges with AND", () => {
    const withVibe: WamPlaylistFilters = { ...f, filter_vibes: ["light_upbeat"] };
    // light_upbeat = tempo 5–10, intensity 1–4; range narrows tempo to 6+.
    assert.equal(ratingMatchesPlaylistFilters(rating({ score: 80, tempo: 6, intensity: 2 }), withVibe), true);
    assert.equal(ratingMatchesPlaylistFilters(rating({ score: 80, tempo: 5, intensity: 2 }), withVibe), false);
  });
});

describe("ratingMatchesPlaylistFilters score range", () => {
  it("respects max score when set", () => {
    const f: WamPlaylistFilters = { ...baseFilters, filter_min_score: 60, filter_max_score: 74 };
    assert.equal(ratingMatchesPlaylistFilters(rating({ score: 74 }), f), true);
    assert.equal(ratingMatchesPlaylistFilters(rating({ score: 75 }), f), false);
    assert.equal(ratingMatchesPlaylistFilters(rating({ score: 59 }), f), false);
    assert.equal(ratingMatchesPlaylistFilters(rating({ score: 99 }), { ...f, filter_max_score: null }), true);
  });
});

describe("ratingMatchesPlaylistFilters not-for moments", () => {
  it("drops tracks marked not-for an excluded moment, keeps the rest", () => {
    const f: WamPlaylistFilters = {
      ...baseFilters,
      filter_genres: null,
      filter_excluded_moments: ["Party"],
    };
    const party = { id: 1, name: "Party", subcategory: "occasion" as const };
    const gym = { id: 2, name: "Gym", subcategory: "activity" as const };
    assert.equal(ratingMatchesPlaylistFilters(rating({ score: 80 }), f), true);
    assert.equal(
      ratingMatchesPlaylistFilters({ ...rating({ score: 80 }), excluded_moments: [party] }, f),
      false,
    );
    assert.equal(
      ratingMatchesPlaylistFilters({ ...rating({ score: 80 }), excluded_moments: [gym] }, f),
      true,
    );
  });
});
