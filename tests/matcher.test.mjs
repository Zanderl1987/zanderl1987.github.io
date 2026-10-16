import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findMatches, phraseRegExp } from "../js/matcher.js";

const data = JSON.parse(readFileSync(new URL("../data/resume.json", import.meta.url), "utf8"));
const skills = data.skill_groups.flatMap((group) => group.skills);
const toySkills = ["SQL", "Machine Learning", "AWS Glue"];
const toyAliases = { SQL: ["PostgreSQL"], "Machine Learning": ["ML"], "AWS Glue": ["Glue"] };
const found = (text) => findMatches(text, toySkills, toyAliases).map((match) => match.skill);

test("matcher: case-insensitive, and the skill name itself counts", () => {
  assert.deepEqual(found("we use sql and MACHINE LEARNING daily"), ["SQL", "Machine Learning"]);
});

test("matcher: short phrases match whole words only", () => {
  assert.deepEqual(found("HTML, XML and Gluent"), []);
  assert.deepEqual(found("AI/ML (Glue-based)"), ["Machine Learning", "AWS Glue"]);
});

test("matcher: a phrase broken across lines still matches", () => {
  assert.deepEqual(found("strong machine\n   learning skills"), ["Machine Learning"]);
});

test("matcher: one result per skill, from its earliest phrase, in skill order", () => {
  const matches = findMatches("Glue jobs; PostgreSQL first, then SQL", toySkills, toyAliases);
  assert.deepEqual(matches.map((match) => [match.skill, match.hit]), [["SQL", "PostgreSQL"], ["AWS Glue", "Glue"]]);
});

test("matcher: empty or blank text finds nothing", () => {
  assert.deepEqual(findMatches("", toySkills, toyAliases), []);
  assert.deepEqual(findMatches("  \n\t ", toySkills, toyAliases), []);
});

test("matcher: excerpt is cut at word edges and marks the hit", () => {
  const text = "We are hiring. The ideal candidate has deep experience with AWS Glue pipelines and enjoys mentoring junior engineers.";
  const [match] = findMatches(text, ["AWS Glue"], {});
  assert.equal(match.hit, "AWS Glue");
  assert.ok(match.before.startsWith("…") && match.after.endsWith("…"));
  const before = match.before.slice(1);
  const after = match.after.slice(0, -1);
  const start = text.indexOf(before + match.hit + after);
  assert.ok(start > 0, "excerpt is a contiguous slice of the text");
  assert.equal(text[start - 1], " ", "starts at a word edge");
  assert.equal(text[start + before.length + match.hit.length + after.length], " ", "ends at a word edge");
});

test("matcher: phrases with symbols match literally", () => {
  assert.ok(phraseRegExp("CI/CD").test("our CI/CD stack"));
  assert.ok(phraseRegExp("C++").test("C++ and Rust"));
  assert.ok(!phraseRegExp("C++").test("C and Rust"));
  assert.ok(phraseRegExp("A/B testing").test("run A/B  testing"));
});

test("matcher: odd and long input neither throws nor hangs", () => {
  const odd = "(.*)[]+?^$|\\ 🚀 émigré — ML?";
  assert.deepEqual(findMatches(odd, skills, data.skill_aliases).map((match) => match.skill), ["Machine Learning"]);
  const long = "lorem ipsum dolor ".repeat(1200) + " Python";
  const started = Date.now();
  assert.deepEqual(findMatches(long, skills, data.skill_aliases).map((match) => match.skill), ["Python"]);
  assert.ok(Date.now() - started < 1000, "20,000 characters match in under a second");
});

test("matcher: every phrase in resume.json finds its own skill", () => {
  for (const skill of skills) {
    for (const phrase of [skill, ...data.skill_aliases[skill]]) {
      const matched = findMatches(phrase, skills, data.skill_aliases).map((match) => match.skill);
      assert.ok(matched.includes(skill), `${skill} ← ${phrase}`);
    }
  }
});

test("matcher: a realistic job ad on the real content", () => {
  const ad = `Senior Data Scientist – Federal Health Programs
We are seeking a Data Scientist to build predictive models and LLM-powered tools for a
government client. Requirements: 5+ years of Python (pandas, scikit-learn) and SQL
(PostgreSQL); experience with AWS (Glue, S3, SageMaker); building ETL/ELT data
pipelines; statistics and A/B testing; dashboards in Tableau or Power BI. Familiarity
with HTML, Kubernetes and Spark is a plus. Active Public Trust clearance preferred.
Benefits: medical, dental, vision; trade-offs welcome.`;
  assert.deepEqual(findMatches(ad, skills, data.skill_aliases).map((match) => match.skill), [
    "Python", "SQL", "Machine Learning", "Generative AI / LLMs", "Statistical Testing", "Data Visualization",
    "ETL Pipelines", "Databricks", "AWS Glue", "Amazon S3 Tables", "SageMaker Studio", "Federal / Trade",
  ]);
});

test("matcher: equal-opportunity, benefits and admin wording doesn't count", () => {
  const boilerplate = `We offer health care, dental and vision coverage and a 401(k) match. We are an equal opportunity
employer; all qualified applicants receive consideration regardless of race, as required by applicable federal,
state or local law. A government-issued ID is required. Perks include free shipping on company products.
Job Classification: Exempt. Link your GitHub profile.`;
  assert.deepEqual(findMatches(boilerplate, skills, data.skill_aliases).map((match) => match.skill), []);
});

test("matcher: a skill in a benefits sentence still counts where the job itself names it", () => {
  const [match] = findMatches("We offer healthcare benefits. You will build healthcare analytics.", ["Healthcare"], {});
  assert.equal(match.hit, "healthcare");
  assert.ok(match.after.startsWith(" analytics"), match.after);
});
