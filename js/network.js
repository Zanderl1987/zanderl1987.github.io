// Skills network map: skills linked to the jobs and projects that used them. The layout is a
// small deterministic force layout (no randomness), so the map lands the same way every load.
import { svgEl } from "./dom.js";

export const BOXES = { wide: { width: 1000, height: 560, gap: 40 }, tall: { width: 360, height: 560, gap: 34 } };
export const MARGIN = 28;
const SPACING = 0.55; // ideal edge length, as a share of sqrt(area / nodes)
const GRAVITY = 0.02;
const ITERATIONS = 300;
const WIDE = "(min-width: 720px)";
const DRAG_THRESHOLD = 4; // px of pointer travel before a press counts as a drag
const SETTLE_FRAMES = 24;
const HIT_RADIUS = 16; // below half of the smallest gap (34), so neighbours' tap areas don't overlap
const LABEL = "Map linking each skill to the jobs and projects that used it. The skill filter above shows the same links.";

export function buildGraph(data) {
  const nodes = [];
  const index = new Map();
  for (const group of data.skill_groups) {
    for (const skill of group.skills) {
      index.set(skill, nodes.length);
      nodes.push({ id: `skill:${skill}`, kind: "skill", label: skill, skills: [skill] });
    }
  }
  const edges = [];
  for (const [kind, items] of [["role", data.roles], ["project", data.projects]]) {
    for (const item of items) {
      const at = nodes.length;
      nodes.push({ id: `${kind}:${item.id}`, kind, label: item.short, skills: item.skills });
      for (const skill of item.skills) edges.push({ source: index.get(skill), target: at });
    }
  }
  return { nodes, edges };
}

function clamp(point, box) {
  return {
    x: Math.min(Math.max(point.x, MARGIN), box.width - MARGIN),
    y: Math.min(Math.max(point.y, MARGIN), box.height - MARGIN),
  };
}

function idealLength(count, box) {
  return SPACING * Math.sqrt((box.width * box.height) / count);
}

// One Fruchterman-Reingold step. `movable` (a Set of node indexes) limits who may move; null = all.
function step(pos, graph, box, k, temperature, movable) {
  const disp = pos.map(() => ({ x: 0, y: 0 }));
  for (let i = 0; i < pos.length; i++) {
    for (let j = i + 1; j < pos.length; j++) {
      const dx = pos[i].x - pos[j].x;
      const dy = pos[i].y - pos[j].y;
      const dist = Math.max(Math.hypot(dx, dy), 0.01);
      const force = (k * k) / dist;
      disp[i].x += (dx / dist) * force; disp[i].y += (dy / dist) * force;
      disp[j].x -= (dx / dist) * force; disp[j].y -= (dy / dist) * force;
    }
  }
  for (const { source, target } of graph.edges) {
    const dx = pos[source].x - pos[target].x;
    const dy = pos[source].y - pos[target].y;
    const dist = Math.max(Math.hypot(dx, dy), 0.01);
    const force = (dist * dist) / k;
    disp[source].x -= (dx / dist) * force; disp[source].y -= (dy / dist) * force;
    disp[target].x += (dx / dist) * force; disp[target].y += (dy / dist) * force;
  }
  const cx = box.width / 2;
  const cy = box.height / 2;
  const moved = pos.map((p, i) => {
    if (movable && !movable.has(i)) return p;
    // Pull toward the center in proportion to the share of the half-box travelled, so a wide
    // box spreads wide and a tall box spreads tall.
    const d = {
      x: disp[i].x - ((p.x - cx) / cx) * GRAVITY * k * k,
      y: disp[i].y - ((p.y - cy) / cy) * GRAVITY * k * k,
    };
    const len = Math.max(Math.hypot(d.x, d.y), 0.01);
    const move = Math.min(len, temperature);
    return clamp({ x: p.x + (d.x / len) * move, y: p.y + (d.y / len) * move }, box);
  });
  return separate(moved, box, movable);
}

// Push apart any two dots closer than the box's gap, each giving way by half (or all of it, if
// the other one may not move). Keeps labels from piling up where the forces balance.
function separate(pos, box, movable) {
  const out = pos.map((p) => ({ ...p }));
  const free = (i) => !movable || movable.has(i);
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      if (!free(i) && !free(j)) continue;
      const dx = out[i].x - out[j].x;
      const dy = out[i].y - out[j].y;
      const dist = Math.hypot(dx, dy);
      if (dist >= box.gap) continue;
      // Coincident dots get a fixed direction so the result stays deterministic.
      const ux = dist > 0.01 ? dx / dist : 1;
      const uy = dist > 0.01 ? dy / dist : 0;
      const share = free(i) && free(j) ? 0.5 : 1;
      const push = box.gap - dist;
      if (free(i)) out[i] = clamp({ x: out[i].x + ux * push * share, y: out[i].y + uy * push * share }, box);
      if (free(j)) out[j] = clamp({ x: out[j].x - ux * push * share, y: out[j].y - uy * push * share }, box);
    }
  }
  return out;
}

function initialPositions(count, box) {
  const cx = box.width / 2;
  const cy = box.height / 2;
  return Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * i) / count;
    return { x: cx + box.width * 0.35 * Math.cos(angle), y: cy + box.height * 0.35 * Math.sin(angle) };
  });
}

export function layoutGraph(graph, box) {
  const k = idealLength(graph.nodes.length, box);
  const start = box.width / 10;
  let pos = initialPositions(graph.nodes.length, box);
  for (let i = 0; i < ITERATIONS; i++) pos = step(pos, graph, box, k, start * (1 - i / ITERATIONS) + 0.5, null);
  return pos;
}

export function relax(pos, graph, box, { pinned, movable, steps = 1, temperature = 6 }) {
  const k = idealLength(graph.nodes.length, box);
  const free = new Set([...movable].filter((i) => i !== pinned));
  let out = pos;
  for (let i = 0; i < steps; i++) out = step(out, graph, box, k, temperature, free);
  return out;
}

export function renderNetwork(root, ctx) {
  const graph = buildGraph(ctx.data);
  const wide = window.matchMedia(WIDE);
  let teardown = () => {};
  const draw = () => {
    teardown();
    teardown = drawNetwork(root, graph, wide.matches ? BOXES.wide : BOXES.tall, ctx);
    ctx.applyFilter();
  };
  draw();
  wide.addEventListener("change", draw);
}

function neighboursOf(graph) {
  const sets = graph.nodes.map(() => new Set());
  for (const { source, target } of graph.edges) {
    sets[source].add(target);
    sets[target].add(source);
  }
  return sets;
}

function drawNetwork(root, graph, box, ctx) {
  let pos = layoutGraph(graph, box);
  const neighbours = neighboursOf(graph);
  const svg = svgEl("svg", { class: "net", viewBox: `0 0 ${box.width} ${box.height}`, role: "img", "aria-label": LABEL });
  const background = svgEl("rect", { class: "net-bg", width: box.width, height: box.height });
  const edgeLayer = svgEl("g", { class: "net-edges" });
  const lines = graph.edges.map(() => svgEl("line"));
  edgeLayer.append(...lines);
  const groups = graph.nodes.map((node) => {
    const g = svgEl("g", { class: `net-node is-${node.kind}` });
    g.append(
      svgEl("circle", { class: "net-hit", r: HIT_RADIUS }), // invisible, finger-sized tap area
      svgEl("circle", { class: "net-dot", r: node.kind === "skill" ? 7 : 9 }),
      svgEl("text", { class: "net-label", y: -14 }, node.label),
    );
    return g;
  });
  svg.append(background, edgeLayer, ...groups);

  function place() {
    graph.edges.forEach(({ source, target }, e) => {
      lines[e].setAttribute("x1", pos[source].x);
      lines[e].setAttribute("y1", pos[source].y);
      lines[e].setAttribute("x2", pos[target].x);
      lines[e].setAttribute("y2", pos[target].y);
    });
    groups.forEach((g, i) => {
      g.setAttribute("transform", `translate(${pos[i].x} ${pos[i].y})`);
      // Labels near the sides grow inward so they stay inside the map.
      const side = pos[i].x < box.width * 0.2 ? "start" : pos[i].x > box.width * 0.8 ? "end" : "middle";
      g.lastChild.setAttribute("text-anchor", side);
      g.lastChild.setAttribute("x", side === "start" ? -8 : side === "end" ? 8 : 0);
    });
  }

  let lit = null;
  function highlight(i) {
    lit = i;
    svg.classList.toggle("focus", i !== null);
    groups.forEach((g, j) => g.classList.toggle("lit", i !== null && (i === j || neighbours[i].has(j))));
    graph.edges.forEach(({ source, target }, e) => lines[e].classList.toggle("lit", i !== null && (source === i || target === i)));
  }

  function tap(i, pointerType) {
    const node = graph.nodes[i];
    if (pointerType === "mouse") {
      if (node.kind === "skill") ctx.toggleSkill(node.label);
    } else if (lit === i && node.kind === "skill") {
      ctx.toggleSkill(node.label); // second tap on a lit skill filters by it
    } else {
      highlight(i); // first tap shows its links
    }
  }

  function settle(i) {
    const options = { pinned: i, movable: neighbours[i] };
    if (ctx.reduceMotion) {
      pos = relax(pos, graph, box, { ...options, steps: SETTLE_FRAMES });
      place();
      return;
    }
    let frame = 0;
    const tick = () => {
      pos = relax(pos, graph, box, options);
      place();
      if (++frame < SETTLE_FRAMES) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  const toSvg = (event) => {
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    return point.matrixTransform(svg.getScreenCTM().inverse());
  };

  let drag = null;
  groups.forEach((g, i) => {
    g.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      g.setPointerCapture(event.pointerId);
      drag = { i, x: event.clientX, y: event.clientY, moved: false, type: event.pointerType };
    });
    g.addEventListener("pointermove", (event) => {
      if (!drag || drag.i !== i) return;
      if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < DRAG_THRESHOLD) return;
      drag.moved = true;
      const point = clamp(toSvg(event), box);
      pos = pos.map((p, j) => (j === i ? point : p));
      place();
    });
    g.addEventListener("pointerup", () => {
      if (!drag || drag.i !== i) return;
      const { moved, type } = drag;
      drag = null;
      if (moved) settle(i);
      else tap(i, type);
    });
    g.addEventListener("pointercancel", () => { drag = null; });
    g.addEventListener("pointerenter", (event) => { if (event.pointerType === "mouse" && !drag) highlight(i); });
    g.addEventListener("pointerleave", (event) => { if (event.pointerType === "mouse" && !drag) highlight(null); });
    // A touch that starts on a dot drags the dot instead of scrolling the page.
    g.addEventListener("touchstart", (event) => event.preventDefault(), { passive: false });
  });
  background.addEventListener("click", () => highlight(null));

  const entries = graph.nodes.map((node, i) => ({ node: groups[i], skills: node.skills }));
  ctx.filterables.push(...entries);
  root.replaceChildren(svg);
  place();
  return () => {
    for (const entry of entries) ctx.filterables.splice(ctx.filterables.indexOf(entry), 1);
  };
}
