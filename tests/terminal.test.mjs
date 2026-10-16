import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assembleEmail } from "../js/logic.js";
import { COMMANDS, complete, runCommand } from "../js/terminal.js";

const data = JSON.parse(readFileSync(new URL("../data/resume.json", import.meta.url), "utf8"));
const run = (input) => runCommand(input, data);

test("terminal: help lists every command", () => {
  const text = run("help").lines.join("\n");
  for (const name of COMMANDS) assert.ok(text.includes(name), name);
});

test("terminal: commands are case-insensitive and blank input prints nothing", () => {
  assert.deepEqual(run("WhoAmI"), run("whoami"));
  assert.deepEqual(run("   "), { lines: [] });
});

test("terminal: whoami, about, skills, experience and projects read resume.json", () => {
  assert.equal(run("whoami").lines[0], data.profile.name);
  assert.deepEqual(run("about").lines, data.about);
  assert.equal(run("skills").lines.length, data.skill_groups.length);
  const experience = run("experience").lines;
  assert.equal(experience.length, data.roles.length);
  assert.ok(experience[0].includes(data.roles[0].org));
  const projects = run("projects").lines.join("\n");
  for (const project of data.projects) assert.ok(projects.includes(project.name), project.id);
  assert.ok(projects.includes("(in progress)"));
});

test("terminal: contact shows the email assembled from its parts", () => {
  assert.ok(run("contact").lines[0].endsWith(assembleEmail(data.profile.email_parts)));
});

test("terminal: match finds skills and asks the page to highlight them", () => {
  const result = run("match Python and SQL on AWS");
  assert.equal(result.action, "match");
  assert.deepEqual(result.skills, ["Python", "SQL", "AWS Glue"]);
  assert.deepEqual(run("match underwater basket weaving").skills, []);
  assert.equal(run("match").action, undefined);
});

test("terminal: resume, clear and exit return their actions", () => {
  assert.equal(run("resume").action, "download");
  assert.equal(run("clear").action, "clear");
  assert.equal(run("exit").action, "exit");
});

test("terminal: unknown commands and the joke", () => {
  assert.deepEqual(run("rm -rf /").lines, ["command not found: rm — type `help`"]);
  assert.match(run("SUDO  hire   Zander").lines[0], /^Permission granted/);
});

test("terminal: tab completion fills unique prefixes only", () => {
  assert.equal(complete("exp"), "experience");
  assert.equal(complete("ex"), null);
  assert.equal(complete("HE"), "help");
  assert.equal(complete(""), null);
  assert.equal(complete("match py"), null);
  assert.equal(complete("zz"), null);
});

test("terminal: input past MAX_INPUT characters is ignored, like the job-ad box", async () => {
  const { MAX_INPUT } = await import("../js/terminal.js");
  assert.equal(MAX_INPUT, 20000);
  const filler = "lorem ".repeat(Math.ceil(MAX_INPUT / 6));
  assert.deepEqual(runCommand(`match ${filler} Python`, data).skills, []);
  assert.deepEqual(runCommand(`match Python ${filler}`, data).skills, ["Python"]);
});
