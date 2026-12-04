import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { currentStreak, dailyCounts, percent, weekOverWeek } from "../ratingStats";

const now = new Date(2026, 11, 4, 16, 0); // 4 Dec 2026, local time
/** Local noon on the given date (month is 0-based). */
const at = (month: number, day: number, hour = 12) =>
  new Date(2026, month, day, hour).toISOString();
const DEC = 11;
const NOV = 10;

describe("dailyCounts", () => {
  it("buckets by local day, oldest first, today last", () => {
    const d = dailyCounts([at(DEC, 4), at(DEC, 4, 9), at(DEC, 2), at(NOV, 1)], 3, now);
    assert.deepEqual(
      d.map((x) => x.count),
      [1, 0, 2],
    );
  });
});

describe("weekOverWeek", () => {
  it("splits the last 14 days into this week and the week before", () => {
    // This week: 28 Nov – 4 Dec. Last week: 21–27 Nov.
    const w = weekOverWeek([at(DEC, 4), at(NOV, 28), at(NOV, 27), at(NOV, 21), at(NOV, 20)], now);
    assert.equal(w.thisWeek, 2);
    assert.equal(w.lastWeek, 2);
  });
});

describe("currentStreak", () => {
  it("counts consecutive days ending today", () => {
    assert.equal(currentStreak([at(DEC, 4), at(DEC, 3), at(DEC, 2), at(NOV, 30)], now), 3);
  });
  it("still counts when today has no rating yet", () => {
    assert.equal(currentStreak([at(DEC, 3), at(DEC, 2)], now), 2);
  });
  it("is 0 when the last rating is older than yesterday", () => {
    assert.equal(currentStreak([at(DEC, 1)], now), 0);
  });
});

describe("percent", () => {
  it("guards divide by zero", () => {
    assert.equal(percent(1, 0), 0);
    assert.equal(Math.round(percent(427, 4539) * 10) / 10, 9.4);
  });
});
