// Builds the interactive sections from data/resume.json. index.html already holds a
// static hero (name, links, PDF), so the page still works if this script fails.
import {
  assembleEmail, barGeometry, countUpText, formatRange, matchSummary,
  matchesAny, timelineSpan, yearTicks,
} from "./logic.js";
import { el, svgEl } from "./dom.js";
import { renderMatcher } from "./matcher.js";
import { renderChart } from "./charts.js";
import { renderNetwork } from "./network.js";
import { initTerminal } from "./terminal.js";

const COUNT_UP_MS = 1200;
const PROJECT_GROUPS = [["ml", "Machine learning"], ["pipeline", "Data pipelines"], ["research", "Research"]];
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const selected = new Set();
const filterables = []; // { node, skills } for every role card, timeline bar and project card
let data;

function tagList(skills) {
  return el("div", { class: "tags" }, skills.map((skill) => el("span", { class: "tag", text: skill })));
}

function renderEmail(profile) {
  const link = document.getElementById("email-link");
  link.href = `mailto:${assembleEmail(profile.email_parts)}`;
  link.hidden = false;
}

function renderStats(stats, roles) {
  const orgById = new Map(roles.map((role) => [role.id, role.org]));
  const grid = document.getElementById("stats");
  const valueNodes = stats.map((stat, i) => {
    const value = el("span", { class: "tile-value", text: reduceMotion ? stat.value : countUpText(stat, 0) });
    const sourceId = `stat-source-${i}`;
    const tile = el("button", { class: "tile", type: "button", "aria-expanded": "false", "aria-describedby": sourceId }, [
      value,
      el("span", { class: "tile-label", text: stat.label }),
      el("span", { class: "tile-source", id: sourceId }, [
        el("q", { text: stat.source_text }),
        el("span", { class: "tile-role", text: orgById.get(stat.source_role) }),
      ]),
    ]);
    tile.addEventListener("click", () => {
      tile.setAttribute("aria-expanded", String(tile.getAttribute("aria-expanded") !== "true"));
    });
    grid.append(tile);
    return value;
  });
  if (!reduceMotion) countUp(stats, valueNodes);
}

function countUp(stats, nodes) {
  const start = performance.now();
  function frame(now) {
    const progress = Math.min((now - start) / COUNT_UP_MS, 1);
    stats.forEach((stat, i) => {
      nodes[i].textContent = progress === 1 ? stat.value : countUpText(stat, progress);
    });
    if (progress < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function renderSkills(groups) {
  const root = document.getElementById("skill-groups");
  for (const group of groups) {
    const chips = group.skills.map((skill) => {
      const chip = el("button", { class: "chip", type: "button", "aria-pressed": "false", text: skill });
      chip.addEventListener("click", () => {
        if (selected.has(skill)) selected.delete(skill);
        else selected.add(skill);
        chip.setAttribute("aria-pressed", String(selected.has(skill)));
        applyFilter();
      });
      return chip;
    });
    root.append(el("div", { class: "skill-group" }, [el("h3", { text: group.name }), el("div", { class: "chips" }, chips)]));
  }
  document.getElementById("clear-skills").addEventListener("click", () => {
    selected.clear();
    root.querySelectorAll(".chip").forEach((chip) => chip.setAttribute("aria-pressed", "false"));
    applyFilter();
  });
}

function applyFilter() {
  const active = selected.size > 0;
  for (const { node, skills } of filterables) {
    const hit = matchesAny(skills, selected);
    node.classList.toggle("hit", active && hit);
    node.classList.toggle("dim", active && !hit);
  }
  document.getElementById("match-count").textContent = active
    ? matchSummary(data.roles, data.projects, selected)
    : "Pick skills to light up the work that used them";
  const jobAd = document.getElementById("jd-text");
  document.getElementById("clear-skills").disabled = !active && !(jobAd && jobAd.value.trim());
}

function setSelectedSkills(skills) {
  selected.clear();
  for (const skill of skills) selected.add(skill);
  document.querySelectorAll("#skill-groups .chip").forEach((chip) => {
    chip.setAttribute("aria-pressed", String(selected.has(chip.textContent)));
  });
  applyFilter();
}

function toggleSkill(skill) {
  const next = new Set(selected);
  if (next.has(skill)) next.delete(skill);
  else next.add(skill);
  setSelectedSkills([...next]);
}

// Each extra feature starts on its own: if one throws, its element is hidden and the rest of
// the page still works.
function startFeatures(features) {
  for (const [id, start] of features) {
    try {
      start();
    } catch (err) {
      console.error(`${id} failed to start:`, err);
      const node = document.getElementById(id);
      if (node) node.hidden = true;
    }
  }
}

const BULLETS_SHOWN = 3;
const TL = { width: 1000, pad: 24, axisY: 40, barY: 28, barH: 24, labelY: [78, 100], height: 112 };

function renderTimeline(roles) {
  const span = timelineSpan(roles);
  const inner = TL.width - 2 * TL.pad;
  const toX = (month) => TL.pad + ((month - span.min) / (span.max - span.min)) * inner;
  const svg = svgEl("svg", { viewBox: `0 0 ${TL.width} ${TL.height}`, role: "group", "aria-label": "Career timeline" });

  for (const tick of yearTicks(span)) {
    const x = toX(tick.month);
    svg.append(
      svgEl("line", { class: "tl-tickline", x1: x, x2: x, y1: 20, y2: TL.axisY }),
      svgEl("text", { class: "tl-tick", x, y: 14, "text-anchor": "middle" }, `'${String(tick.year).slice(2)}`),
    );
  }
  svg.append(svgEl("line", { class: "tl-axis", x1: TL.pad, x2: TL.width - TL.pad, y1: TL.axisY, y2: TL.axisY }));

  const chronological = [...roles].sort((a, b) => a.start.localeCompare(b.start));
  chronological.forEach((role, i) => {
    const { x, w } = barGeometry(role, span, inner);
    const bar = svgEl("g", {
      class: "tl-bar", tabindex: "0", role: "button",
      "aria-label": `${role.org}, ${formatRange(role.start, role.end)}`,
    });
    bar.append(
      svgEl("rect", { x: TL.pad + x, y: TL.barY, width: w, height: TL.barH, rx: 6 }),
      // Alternate label rows so short neighbouring roles don't overlap.
      svgEl("text", { class: "tl-label", x: TL.pad + x + w / 2, y: TL.labelY[i % 2], "text-anchor": "middle" }, role.short),
    );
    bar.addEventListener("click", () => openRole(role.id, true));
    bar.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openRole(role.id, true);
      }
    });
    filterables.push({ node: bar, skills: role.skills });
    svg.append(bar);
  });
  document.getElementById("timeline").append(svg);
}

function renderRoles(roles) {
  const root = document.getElementById("roles");
  roles.forEach((role, i) => {
    const bodyId = `role-${role.id}-body`;
    const head = el("button", { class: "role-head", type: "button", "aria-expanded": "false", "aria-controls": bodyId }, [
      el("span", { class: "role-org", text: role.org }),
      el("span", { class: "role-dates", text: formatRange(role.start, role.end) }),
      el("span", { class: "role-title", text: role.title }),
    ]);

    const extra = role.bullets.slice(BULLETS_SHOWN);
    const extraList = el("ul", { class: "bullets extra", hidden: "" }, extra.map((bullet) => el("li", { text: bullet })));
    let more = null;
    if (extra.length) {
      more = el("button", { class: "more", type: "button", "aria-expanded": "false", text: `Show ${extra.length} more` });
      more.addEventListener("click", () => {
        extraList.hidden = !extraList.hidden;
        more.setAttribute("aria-expanded", String(!extraList.hidden));
        more.textContent = extraList.hidden ? `Show ${extra.length} more` : "Show less";
      });
    }

    const body = el("div", { class: "role-body", id: bodyId, hidden: "" }, [
      role.client ? el("p", { class: "role-client", text: role.client }) : null,
      el("ul", { class: "bullets" }, role.bullets.slice(0, BULLETS_SHOWN).map((bullet) => el("li", { text: bullet }))),
      extra.length ? extraList : null,
      more,
      tagList(role.skills),
    ]);
    const card = el("article", { class: "role", id: `role-${role.id}` }, [el("h3", {}, [head]), body]);
    head.addEventListener("click", () => setRoleOpen(card, head.getAttribute("aria-expanded") !== "true"));
    filterables.push({ node: card, skills: role.skills });
    root.append(card);
    if (i === 0) setRoleOpen(card, true); // most recent role starts open
  });
}

function setRoleOpen(card, open) {
  card.querySelector(".role-head").setAttribute("aria-expanded", String(open));
  card.querySelector(".role-body").hidden = !open;
}

function openRole(id, scroll) {
  const card = document.getElementById(`role-${id}`);
  setRoleOpen(card, true);
  if (scroll) card.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
}

function renderProjects(projects) {
  const root = document.getElementById("project-groups");
  for (const [key, title] of PROJECT_GROUPS) {
    const cards = projects.filter((project) => project.group === key).map(projectCard);
    if (cards.length) {
      root.append(el("div", { class: "project-group" }, [el("h3", { text: title }), el("div", { class: "projects-grid" }, cards)]));
    }
  }
}

function projectCard(project) {
  const heading = el("h4", {}, [project.name]);
  if (project.status === "in_progress") heading.append(el("span", { class: "status", text: "In progress" }));
  const links = [];
  if (project.url) links.push(el("a", { href: project.url, text: "Code →" }));
  if (project.live_url) links.push(el("a", { href: project.live_url, text: "Live page →" }));
  let chart = null;
  if (project.chart) {
    try {
      chart = renderChart(project.chart);
    } catch (err) {
      console.error(`chart for ${project.id} failed:`, err); // the card still shows its metrics
    }
  }
  const card = el("article", { class: "project" }, [
    heading,
    el("p", { text: project.summary }),
    chart,
    el("ul", { class: "metrics" }, project.metrics.map((metric) => el("li", { text: metric }))),
    tagList(project.skills),
    links.length ? el("div", { class: "project-links" }, links) : null,
  ]);
  filterables.push({ node: card, skills: project.skills });
  return card;
}

function renderEducation(education, clearance) {
  document.getElementById("edu").append(...education.map((entry) => el("div", { class: "edu" }, [
    el("h3", { text: entry.school }),
    el("p", { text: entry.degree }),
    entry.detail ? el("p", { text: entry.detail }) : null,
    el("p", { class: "dates", text: `${entry.start}–${entry.end}` }),
  ])));
  document.getElementById("clearance").append(
    el("span", { class: "badge-dot", "aria-hidden": "true" }),
    el("span", { text: clearance }),
  );
}

function renderAbout(items) {
  document.getElementById("about-list").append(...items.map((item) => el("li", { text: item })));
}

async function main() {
  try {
    const response = await fetch("data/resume.json");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = await response.json();
  } catch (err) {
    console.error("resume.json failed to load:", err);
    document.body.classList.add("failed");
    return;
  }
  renderEmail(data.profile);
  renderStats(data.stats, data.roles);
  renderSkills(data.skill_groups);
  renderTimeline(data.roles);
  renderRoles(data.roles);
  renderProjects(data.projects);
  renderEducation(data.education, data.clearance);
  renderAbout(data.about);
  const ctx = { data, filterables, reduceMotion, applyFilter, setSelectedSkills, toggleSkill };
  startFeatures([
    ["jd", () => renderMatcher(ctx)],
    ["network", () => renderNetwork(document.getElementById("network-map"), ctx)],
    ["term-wrap", () => initTerminal(ctx)],
  ]);
  applyFilter();
  document.body.classList.add("ready");
}

main();
