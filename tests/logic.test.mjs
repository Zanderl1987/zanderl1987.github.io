import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assembleEmail, barGeometry, countUpText, formatRange, matchSummary,
  matchesAny, monthIndex, timelineSpan, yearTicks,
} from "../js/logic.js";

test("matchesAny: empty selection matches everything", () => {
  assert.equal(matchesAny(["Python"], new Set()), true);
});

test("matchesAny: matches when any selected skill is present", () => {
  assert.equal(matchesAny(["Python", "SQL"], new Set(["SQL", "Groovy"])), true);
  assert.equal(matchesAny(["Python"], new Set(["SQL"])), false);
});

test("matchSummary counts and pluralises", () => {
  const roles = [{ skills: ["A"] }, { skills: ["B"] }];
  const projects = [{ skills: ["A"] }];
  assert.equal(matchSummary(roles, projects, new Set(["A"])), "1 role · 1 project");
  assert.equal(matchSummary(roles, projects, new Set(["A", "B"])), "2 roles · 1 project");
  assert.equal(matchSummary(roles, projects, new Set(["Z"])), "0 roles · 0 projects");
});

test("monthIndex is continuous across years", () => {
  assert.equal(monthIndex("2015-01") - monthIndex("2014-12"), 1);
  assert.equal(monthIndex("2014-08"), 2014 * 12 + 7);
});

test("formatRange", () => {
  assert.equal(formatRange("2026-03", "2026-07"), "Mar 2026 – Jul 2026");
});

test("timelineSpan covers earliest start to latest end", () => {
  const span = timelineSpan([{ start: "2017-07", end: "2019-03" }, { start: "2014-08", end: "2017-07" }]);
  assert.deepEqual(span, { min: monthIndex("2014-08"), max: monthIndex("2019-03") });
});

test("barGeometry scales months into width and keeps tiny bars visible", () => {
  const roles = [
    { start: "2014-08", end: "2017-07" },
    { start: "2017-07", end: "2017-08" },
  ];
  const span = timelineSpan(roles); // 36 months
  assert.deepEqual(barGeometry(roles[0], span, 360), { x: 0, w: 350 });
  assert.deepEqual(barGeometry(roles[1], span, 360), { x: 350, w: 10 });
  assert.equal(barGeometry({ start: "2016-01", end: "2016-01" }, span, 360).w, 6);
});

test("yearTicks lists each January inside the span", () => {
  const span = { min: monthIndex("2014-08"), max: monthIndex("2017-08") };
  assert.deepEqual(yearTicks(span).map((t) => t.year), [2015, 2016, 2017]);
  assert.equal(yearTicks(span)[0].month, monthIndex("2015-01"));
});

test("assembleEmail joins user and domain", () => {
  assert.equal(assembleEmail(["a.b", "example.com"]), "a.b@example.com");
});

test("countUpText clamps progress and adds prefix/suffix", () => {
  const stat = { value: "$5M+", prefix: "$", count_to: 5, suffix: "M+" };
  assert.equal(countUpText(stat, 0), "$0M+");
  assert.equal(countUpText(stat, 1), "$5M+");
  assert.equal(countUpText(stat, 2), "$5M+");
  assert.equal(countUpText(stat, -1), "$0M+");
  assert.equal(countUpText({ value: "19", count_to: 19 }, 1), "19");
});
