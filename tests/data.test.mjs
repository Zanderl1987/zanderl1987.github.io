import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { barGeometry, countUpText, matchSummary, timelineSpan } from "../js/logic.js";

const data = JSON.parse(readFileSync(new URL("../data/resume.json", import.meta.url), "utf8"));
const summary = (...skills) => matchSummary(data.roles, data.projects, new Set(skills));

test("skill filter counts on the real content", () => {
  assert.equal(summary("Apache Iceberg"), "1 role · 0 projects");
  assert.equal(summary("Gradient Boosting"), "0 roles · 3 projects");
  assert.equal(summary("Finance"), "2 roles · 2 projects");
  assert.equal(summary("Healthcare"), "1 role · 2 projects");
  assert.equal(summary("Apache Iceberg", "Elasticsearch"), "2 roles · 0 projects");
});

test("reduced motion / end of count-up shows exactly the stated value", () => {
  for (const stat of data.stats) assert.equal(countUpText(stat, 1), stat.value);
});

test("every role gets a visible bar inside the timeline axis", () => {
  const span = timelineSpan(data.roles);
  for (const role of data.roles) {
    const { x, w } = barGeometry(role, span, 952);
    assert.ok(x >= 0 && w > 0 && x + w <= 952 + 1e-9, role.id);
  }
});
