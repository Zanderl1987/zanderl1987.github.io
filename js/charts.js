// Small horizontal bar charts for the ML project cards: model vs simple rule vs random.
// Values are parsed from the text shown on the card, so the chart can't disagree with it.
import { el, svgEl } from "./dom.js";

// viewBox units; the SVG scales to the card width.
export const CHART = { width: 320, labelW: 108, valueW: 80, rowH: 24, barH: 14 };
const HEADROOM = 1.1;

export function parseShown(shown) {
  const [lo, hi, ...rest] = shown.split("–").map((part) => Number(part.trim()));
  if (rest.length || !Number.isFinite(lo) || (hi !== undefined && !Number.isFinite(hi))) {
    throw new Error(`unreadable chart value: ${shown}`);
  }
  return { lo, hi: hi ?? null };
}

export function chartGeometry(bars, width) {
  const parsed = bars.map((bar) => ({ ...bar, ...parseShown(bar.shown) }));
  const max = Math.max(...parsed.map((bar) => bar.hi ?? bar.lo)) * HEADROOM;
  return {
    max,
    rows: parsed.map((bar) => ({
      ...bar,
      w: (bar.lo / max) * width,
      hiX: bar.hi === null ? null : (bar.hi / max) * width,
    })),
  };
}

export function chartLabel(chart) {
  return `${chart.measure}: ${chart.bars.map((bar) => `${bar.label} ${bar.shown}`).join(", ")}`;
}

export function renderChart(chart) {
  const area = CHART.width - CHART.labelW - CHART.valueW;
  const { rows } = chartGeometry(chart.bars, area);
  const svg = svgEl("svg", {
    viewBox: `0 0 ${CHART.width} ${rows.length * CHART.rowH}`,
    role: "img",
    "aria-label": chartLabel(chart),
  });
  rows.forEach((row, i) => {
    const mid = i * CHART.rowH + CHART.rowH / 2;
    const group = svgEl("g", { class: "chart-row" });
    group.append(
      svgEl("title", {}, `${row.label}: ${row.shown}`),
      svgEl("text", { class: "chart-label", x: 0, y: mid, "dominant-baseline": "middle" }, row.label),
      svgEl("rect", {
        class: `chart-bar ${row.kind}`, x: CHART.labelW, y: mid - CHART.barH / 2,
        width: Math.max(row.w, 2), height: CHART.barH, rx: 3,
      }),
    );
    let end = CHART.labelW + row.w;
    if (row.hiX !== null) {
      const x2 = CHART.labelW + row.hiX;
      group.append(
        svgEl("line", { class: "chart-range", x1: end, x2, y1: mid, y2: mid }),
        svgEl("line", { class: "chart-range", x1: x2, x2, y1: mid - 5, y2: mid + 5 }),
      );
      end = x2;
    }
    group.append(svgEl("text", { class: "chart-value", x: end + 6, y: mid, "dominant-baseline": "middle" }, row.shown));
    svg.append(group);
  });
  return el("figure", { class: "chart" }, [svg, el("figcaption", { class: "chart-caption", text: chart.caption })]);
}
