// Pure helpers for the resume page. No DOM access, so `node --test` can run them.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MIN_BAR_WIDTH = 6;

export function matchesAny(skills, selected) {
  if (selected.size === 0) return true;
  return skills.some((skill) => selected.has(skill));
}

export function matchSummary(roles, projects, selected) {
  const count = (items) => items.filter((item) => matchesAny(item.skills, selected)).length;
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  return `${plural(count(roles), "role")} · ${plural(count(projects), "project")}`;
}

export function monthIndex(yearMonth) {
  const [year, month] = yearMonth.split("-").map(Number);
  return year * 12 + (month - 1);
}

function formatMonth(yearMonth) {
  const [year, month] = yearMonth.split("-").map(Number);
  return `${MONTHS[month - 1]} ${year}`;
}

export function formatRange(start, end) {
  return `${formatMonth(start)} – ${formatMonth(end)}`;
}

export function timelineSpan(roles) {
  return {
    min: Math.min(...roles.map((role) => monthIndex(role.start))),
    max: Math.max(...roles.map((role) => monthIndex(role.end))),
  };
}

export function barGeometry(role, span, width) {
  const scale = width / (span.max - span.min);
  const x = (monthIndex(role.start) - span.min) * scale;
  const w = Math.max((monthIndex(role.end) - monthIndex(role.start)) * scale, MIN_BAR_WIDTH);
  return { x, w };
}

export function yearTicks(span) {
  const ticks = [];
  for (let year = Math.ceil(span.min / 12); year * 12 <= span.max; year++) {
    ticks.push({ year, month: year * 12 });
  }
  return ticks;
}

export function assembleEmail(parts) {
  return parts.join("@");
}

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

export function countUpText(stat, progress) {
  const p = Math.min(Math.max(progress, 0), 1);
  const n = Math.round(stat.count_to * easeOutCubic(p));
  return `${stat.prefix ?? ""}${n}${stat.suffix ?? ""}`;
}
