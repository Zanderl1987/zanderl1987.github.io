// Job-description matcher: finds the résumé's skills in pasted text. Everything runs in the
// browser; the text is never sent anywhere.
import { el } from "./dom.js";

const CONTEXT = 30; // characters of the ad kept on each side of a match
export const NO_MATCH = "No skills from this résumé were found in that text.";

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const squash = (text) => text.replace(/\s+/g, " ");

// Whole-phrase match: no letter or digit may touch either end, so "ML" skips "HTML".
export function phraseRegExp(phrase) {
  return new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(squash(phrase.trim())).replace(/ /g, "\\s+")}(?![A-Za-z0-9])`, "i");
}

function excerpt(text, index, length) {
  let start = Math.max(0, index - CONTEXT);
  let end = Math.min(text.length, index + length + CONTEXT);
  if (start > 0) {
    const space = text.indexOf(" ", start - 1);
    start = space !== -1 && space < index ? space + 1 : index;
  }
  if (end < text.length) {
    const space = text.lastIndexOf(" ", end);
    end = space >= index + length ? space : index + length;
  }
  return {
    before: (start > 0 ? "…" : "") + text.slice(start, index),
    hit: text.slice(index, index + length),
    after: text.slice(index + length, end) + (end < text.length ? "…" : ""),
  };
}

// Most US job ads end with equal-opportunity and benefits wording ("applicable federal law",
// "health care, dental…"). Matches inside those sentences say nothing about the job, so skip them.
const BOILERPLATE = /equal (?:employment )?opportunit|affirmative action|regardless of|applicable (?:federal|state|local|law)|state or local law|401\(?k\)?|\bbenefits?\b|\bdental\b|paid time off|\bperks?\b/i;

function boilerplateRanges(text) {
  const ranges = [];
  for (const sentence of text.matchAll(/[^.!?;]+[.!?;]*/g)) {
    if (BOILERPLATE.test(sentence[0])) ranges.push([sentence.index, sentence.index + sentence[0].length]);
  }
  return ranges;
}

export function findMatches(text, skills, aliases) {
  const clean = squash(text).trim();
  if (!clean) return [];
  const skip = boilerplateRanges(clean);
  const counts = (index) => !skip.some(([start, end]) => index >= start && index < end);
  const matches = [];
  for (const skill of skills) {
    let best = null;
    for (const phrase of [skill, ...(aliases[skill] ?? [])]) {
      const pattern = new RegExp(phraseRegExp(phrase).source, "gi");
      const found = [...clean.matchAll(pattern)].find((match) => counts(match.index));
      if (found && (!best || found.index < best.index)) best = { index: found.index, length: found[0].length, phrase };
    }
    if (best) matches.push({ skill, phrase: best.phrase, ...excerpt(clean, best.index, best.length) });
  }
  return matches;
}

export function renderMatcher(ctx) {
  const text = document.getElementById("jd-text");
  const list = document.getElementById("jd-results");
  const skills = ctx.data.skill_groups.flatMap((group) => group.skills);
  document.getElementById("jd-match").addEventListener("click", () => {
    if (!text.value.trim()) {
      // Nothing pasted: leave any skills the visitor picked by hand alone.
      list.replaceChildren(el("li", { class: "jd-empty", text: "Paste a job description first." }));
      return;
    }
    const matches = findMatches(text.value, skills, ctx.data.skill_aliases);
    showMatches(list, matches);
    ctx.setSelectedSkills(matches.map((match) => match.skill));
  });
  text.addEventListener("input", ctx.applyFilter); // keeps Clear enabled while there is text
  document.getElementById("clear-skills").addEventListener("click", () => {
    text.value = "";
    list.replaceChildren();
    ctx.applyFilter();
  });
}

function showMatches(list, matches) {
  if (!matches.length) {
    list.replaceChildren(el("li", { class: "jd-empty", text: NO_MATCH }));
    return;
  }
  list.replaceChildren(...matches.map((match) => el("li", {}, [
    el("span", { class: "jd-skill", text: match.skill }),
    el("span", { class: "jd-excerpt" }, [match.before, el("mark", { text: match.hit }), match.after]),
  ])));
}
