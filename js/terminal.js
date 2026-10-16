// Terminal mode: a command-line view of the résumé. runCommand and complete are pure, so
// `node --test` covers every command; initTerminal wires the overlay to the page.
import { el } from "./dom.js";
import { assembleEmail, formatRange } from "./logic.js";
import { NO_MATCH, findMatches } from "./matcher.js";

export const PROMPT = "visitor@zander:~$";
export const MAX_INPUT = 20000; // same limit as the job-ad box
const HELP = [
  ["help", "list commands"],
  ["whoami", "name, role and location"],
  ["about", "off the clock"],
  ["skills", "skills by group"],
  ["experience", "jobs, newest first"],
  ["projects", "projects and their links"],
  ["match <text>", "find my skills in a job description"],
  ["resume", "download the résumé PDF"],
  ["contact", "email, GitHub, LinkedIn"],
  ["clear", "clear the screen"],
  ["exit", "close the terminal (or press Esc)"],
];
export const COMMANDS = HELP.map(([usage]) => usage.split(" ")[0]);
const WELCOME = ["Zander Luke · résumé terminal", "Type `help` to list commands. Esc leaves."];
const JOKE = "Permission granted. Sending offer letter… just kidding. Try `contact`.";

export function runCommand(input, data) {
  const line = input.slice(0, MAX_INPUT).trim();
  if (!line) return { lines: [] };
  if (line.toLowerCase().split(/\s+/).join(" ") === "sudo hire zander") return { lines: [JOKE] };
  const word = line.split(/\s+/)[0];
  const args = line.slice(word.length).trim();
  const profile = data.profile;
  switch (word.toLowerCase()) {
    case "help":
      return { lines: HELP.map(([usage, text]) => `  ${usage.padEnd(14)} ${text}`) };
    case "whoami":
      return { lines: [profile.name, profile.tagline, `${profile.location} · ${profile.availability}`] };
    case "about":
      return { lines: [...data.about] };
    case "skills":
      return { lines: data.skill_groups.map((group) => `${group.name.padEnd(16)} ${group.skills.join(", ")}`) };
    case "experience":
      return { lines: data.roles.map((role) => `${formatRange(role.start, role.end).padEnd(21)} ${role.org} · ${role.title}`) };
    case "projects":
      return {
        lines: data.projects.flatMap((project) => [
          `${project.name}${project.status === "in_progress" ? " (in progress)" : ""}`,
          `  ${project.url ?? "code not public yet"}`,
        ]),
      };
    case "match":
      return match(args, data);
    case "resume":
      return { lines: ["Downloading résumé…"], action: "download" };
    case "contact":
      return {
        lines: [
          `email     ${assembleEmail(profile.email_parts)}`,
          `github    ${profile.links.github}`,
          `linkedin  ${profile.links.linkedin}`,
        ],
      };
    case "clear":
      return { lines: [], action: "clear" };
    case "exit":
      return { lines: [], action: "exit" };
    default:
      return { lines: [`command not found: ${word} — type \`help\``] };
  }
}

function match(text, data) {
  if (!text) return { lines: ["usage: match <paste job description text>"] };
  const skills = data.skill_groups.flatMap((group) => group.skills);
  const matches = findMatches(text, skills, data.skill_aliases);
  if (!matches.length) return { lines: [NO_MATCH], action: "match", skills: [] };
  return {
    lines: [
      `${matches.length} skill${matches.length === 1 ? "" : "s"} matched, now highlighted on the page:`,
      ...matches.map((m) => `  ${m.skill.padEnd(24)} ← ${m.before}${m.hit}${m.after}`),
    ],
    action: "match",
    skills: matches.map((m) => m.skill),
  };
}

export function complete(prefix) {
  const word = prefix.trim().toLowerCase();
  if (!word || /\s/.test(word)) return null;
  const hits = COMMANDS.filter((name) => name.startsWith(word));
  return hits.length === 1 ? hits[0] : null;
}

export function initTerminal(ctx) {
  const history = [];
  let overlay = null;
  let returnFocus = null;

  function open() {
    if (overlay) return;
    returnFocus = document.activeElement;
    const output = el("div", { class: "term-out", "aria-live": "polite" });
    const input = el("input", {
      class: "term-in", type: "text", maxlength: String(MAX_INPUT), autocomplete: "off", autocapitalize: "off", spellcheck: "false",
      "aria-label": "Terminal command",
    });
    const form = el("form", { class: "term-line" }, [el("span", { class: "term-prompt", "aria-hidden": "true", text: PROMPT }), input]);
    const closeButton = el("button", { class: "term-close", type: "button", "aria-label": "Close terminal", text: "×" });
    overlay = el("div", { class: "term", role: "dialog", "aria-modal": "true", "aria-label": "Terminal" }, [
      el("div", { class: "term-bar" }, [el("span", { text: "résumé terminal" }), closeButton]),
      output,
      form,
    ]);
    let cursor = history.length;
    const print = (lines, cls) => {
      for (const line of lines) output.append(el("div", cls ? { class: cls, text: line } : { text: line }));
      output.scrollTop = output.scrollHeight;
    };
    print(WELCOME);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const command = input.value;
      input.value = "";
      print([`${PROMPT} ${command}`], "echo");
      if (command.trim()) history.push(command);
      cursor = history.length;
      const result = runCommand(command, ctx.data);
      if (result.action === "exit") return close();
      if (result.action === "clear") output.replaceChildren();
      if (result.action === "download") download(ctx.data.profile.resume_pdf);
      if (result.action === "match") ctx.setSelectedSkills(result.skills);
      print(result.lines);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Tab") {
        event.preventDefault();
        const name = complete(input.value);
        if (name) input.value = name === "match" ? "match " : name;
      } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        cursor = Math.min(Math.max(cursor + (event.key === "ArrowUp" ? -1 : 1), 0), history.length);
        input.value = history[cursor] ?? "";
      }
    });
    overlay.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      } else if (event.key === "Tab" && event.target !== input) {
        event.preventDefault(); // focus stays in the terminal
        input.focus();
      }
    });
    output.addEventListener("click", () => {
      if (!window.getSelection()?.toString()) input.focus();
    });
    closeButton.addEventListener("click", close);

    for (const node of document.body.children) node.inert = true; // the page behind can't take focus
    document.body.append(overlay);
    document.body.classList.add("term-open");
    input.focus();
  }

  function close() {
    if (!overlay) return;
    overlay.remove();
    overlay = null;
    for (const node of document.body.children) node.inert = false;
    document.body.classList.remove("term-open");
    if (returnFocus instanceof HTMLElement) returnFocus.focus();
  }

  document.getElementById("term-open").addEventListener("click", open);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "`" || overlay || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
    event.preventDefault();
    open();
  });
}

function isTyping(target) {
  return target instanceof HTMLElement
    && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}

function download(href) {
  const link = el("a", { href, download: "" });
  document.body.append(link);
  link.click();
  link.remove();
}
