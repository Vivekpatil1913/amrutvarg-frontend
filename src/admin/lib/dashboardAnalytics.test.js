import test from "node:test";
import assert from "node:assert/strict";
import {
  presetRange, filtersFromParams, paramsFromFilters, apiQuery, hasFilters, yearlyOf, niceTicks, monthLabel, pct,
} from "./dashboardAnalytics.js";

const TODAY = new Date(2026, 11, 16); // 16 Dec 2026, local time

test("date presets count back from today, inclusive", () => {
  assert.deepEqual(presetRange("30d", TODAY), { from: "2026-11-17", to: "2026-12-16" });
  assert.deepEqual(presetRange("90d", TODAY), { from: "2026-09-18", to: "2026-12-16" });
  assert.deepEqual(presetRange("12m", TODAY), { from: "2026-01-01", to: "2026-12-16" });
  assert.deepEqual(presetRange("year", TODAY), { from: "2026-01-01", to: "2026-12-16" });
  assert.deepEqual(presetRange("", TODAY), { from: "", to: "" });
});

test("filters survive the address bar", () => {
  const f = { vibhag_id: "2", district_id: "7", varg_id: "", range: "custom", from: "2026-04-01", to: "2026-04-30", status: "approved" };
  const back = filtersFromParams(paramsFromFilters(f));
  assert.deepEqual(back, f);
});

test("unknown or stray values in the address bar are dropped", () => {
  const f = filtersFromParams(new URLSearchParams("range=forever&status=actioned&from=2026-01-01"));
  assert.equal(f.range, "");
  assert.equal(f.status, "");
  // Dates only count with the custom range.
  assert.equal(f.from, "");
  assert.equal(hasFilters(f), false);
});

test("the CMS query turns a preset into dates", () => {
  const base = filtersFromParams(new URLSearchParams(""));
  assert.equal(apiQuery(base, TODAY), "");
  assert.equal(
    apiQuery({ ...base, vibhag_id: "1", range: "30d", status: "pending" }, TODAY),
    "?vibhag_id=1&from=2026-11-17&to=2026-12-16&status=pending"
  );
  assert.equal(apiQuery({ ...base, range: "custom", from: "2026-04-01", to: "" }, TODAY), "?from=2026-04-01");
});

test("months roll up into years", () => {
  const rows = [
    { month: "2025-12", participant: 1, leader: 0, organizer: 2, total: 3, pending: 3, approved: 0, rejected: 0 },
    { month: "2026-01", participant: 4, leader: 1, organizer: 0, total: 5, pending: 1, approved: 3, rejected: 1 },
    { month: "2026-02", participant: 2, leader: 0, organizer: 0, total: 2, pending: 2, approved: 0, rejected: 0 },
  ];
  assert.deepEqual(yearlyOf(rows), [
    { month: "2025", participant: 1, leader: 0, organizer: 2, total: 3, pending: 3, approved: 0, rejected: 0 },
    { month: "2026", participant: 6, leader: 1, organizer: 0, total: 7, pending: 3, approved: 3, rejected: 1 },
  ]);
});

test("axis ticks are round numbers from zero", () => {
  assert.deepEqual(niceTicks(0), [0, 1, 2, 3, 4]);
  assert.deepEqual(niceTicks(3), [0, 1, 2, 3]);
  assert.deepEqual(niceTicks(23), [0, 10, 20, 30]);
  assert.deepEqual(niceTicks(1840), [0, 500, 1000, 1500, 2000]);
  assert.ok(niceTicks(7).at(-1) >= 7);
});

test("labels and shares", () => {
  assert.equal(monthLabel("2026"), "2026");
  assert.equal(pct(1, 3), 33);
  assert.equal(pct(5, 0), 0);
});
