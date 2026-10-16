import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOXES, MARGIN, buildGraph, layoutGraph, relax } from "../js/network.js";

const data = JSON.parse(readFileSync(new URL("../data/resume.json", import.meta.url), "utf8"));
const graph = buildGraph(data);

test("network: one node per skill, role and project; one edge per skill reference", () => {
  const skillCount = data.skill_groups.reduce((n, group) => n + group.skills.length, 0);
  assert.equal(graph.nodes.length, skillCount + data.roles.length + data.projects.length);
  const references = [...data.roles, ...data.projects].reduce((n, item) => n + item.skills.length, 0);
  assert.equal(graph.edges.length, references);
  for (const { source, target } of graph.edges) {
    assert.equal(graph.nodes[source].kind, "skill");
    assert.notEqual(graph.nodes[target].kind, "skill");
    assert.ok(graph.nodes[target].skills.includes(graph.nodes[source].label));
  }
});

test("network: layout is deterministic", () => {
  for (const box of Object.values(BOXES)) assert.deepEqual(layoutGraph(graph, box), layoutGraph(graph, box));
});

test("network: every dot lands inside the box margin, with no NaN", () => {
  for (const box of Object.values(BOXES)) {
    for (const p of layoutGraph(graph, box)) {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
      assert.ok(p.x >= MARGIN && p.x <= box.width - MARGIN && p.y >= MARGIN && p.y <= box.height - MARGIN, `${p.x},${p.y}`);
    }
  }
});

test("network: dots end up spread apart", () => {
  for (const box of Object.values(BOXES)) {
    const pos = layoutGraph(graph, box);
    let closest = Infinity;
    for (let i = 0; i < pos.length; i++) {
      for (let j = i + 1; j < pos.length; j++) closest = Math.min(closest, Math.hypot(pos[i].x - pos[j].x, pos[i].y - pos[j].y));
    }
    assert.ok(closest >= box.gap * 0.75, `closest pair ${closest.toFixed(1)} in ${box.width}x${box.height}`);
  }
});

test("network: relax moves only free neighbours and never the pinned dot", () => {
  const box = BOXES.wide;
  const pinned = graph.nodes.findIndex((node) => node.id === "role:fisher");
  const neighbours = new Set(graph.edges.filter((edge) => edge.target === pinned).map((edge) => edge.source));
  const dragged = layoutGraph(graph, box).map((p, i) => (i === pinned ? { x: 100, y: 100 } : p));
  const out = relax(dragged, graph, box, { pinned, movable: new Set([...neighbours, pinned]), steps: 10 });
  assert.deepEqual(out[pinned], { x: 100, y: 100 });
  out.forEach((p, i) => {
    if (!neighbours.has(i)) assert.deepEqual(p, dragged[i], graph.nodes[i].id);
  });
  assert.ok([...neighbours].some((i) => out[i].x !== dragged[i].x || out[i].y !== dragged[i].y));
});
