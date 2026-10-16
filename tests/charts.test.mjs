import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHART, chartGeometry, chartLabel, parseShown } from "../js/charts.js";

const data = JSON.parse(readFileSync(new URL("../data/resume.json", import.meta.url), "utf8"));
const close = (a, b) => Math.abs(a - b) < 1e-9;

test("charts: parseShown reads single values and en-dash ranges", () => {
  assert.deepEqual(parseShown("0.30"), { lo: 0.3, hi: null });
  assert.deepEqual(parseShown("0.078–0.085"), { lo: 0.078, hi: 0.085 });
  assert.throws(() => parseShown("n/a"));
  assert.throws(() => parseShown("0.1–oops"));
});

test("charts: scale leaves 10% headroom over the largest value, ranges included", () => {
  const { max, rows } = chartGeometry([{ shown: "0.078–0.085" }, { shown: "0.031" }], 100);
  assert.ok(close(max, 0.085 * 1.1));
  assert.ok(close(rows[0].w, (0.078 / max) * 100));
  assert.ok(close(rows[0].hiX, (0.085 / max) * 100));
  assert.equal(rows[1].hiX, null);
});

test("charts: bar widths are proportional to values", () => {
  const { rows } = chartGeometry([{ shown: "0.40" }, { shown: "0.20" }], 200);
  assert.ok(close(rows[0].w, 2 * rows[1].w));
});

test("charts: every chart in resume.json parses and fits its bar area", () => {
  const area = CHART.width - CHART.labelW - CHART.valueW;
  const charted = data.projects.filter((project) => project.chart);
  assert.equal(charted.length, 3);
  for (const project of charted) {
    for (const row of chartGeometry(project.chart.bars, area).rows) {
      assert.ok(row.w > 0 && (row.hiX ?? row.w) <= area, project.id);
    }
  }
});

test("charts: the accessible label reads the whole chart", () => {
  const chart = { measure: "Average precision", bars: [{ label: "Model", shown: "0.30" }, { label: "Random", shown: "0.17" }] };
  assert.equal(chartLabel(chart), "Average precision: Model 0.30, Random 0.17");
});
