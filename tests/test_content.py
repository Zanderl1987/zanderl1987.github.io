"""Content checks for data/resume.json and every file that gets published.

Run: C:/ProgramData/anaconda3/python.exe -m pytest -q
"""
import html
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "data" / "resume.json").read_text(encoding="utf-8"))

REQUIRED_KEYS = {"profile", "stats", "skill_groups", "roles", "projects", "education", "clearance", "about"}
PROJECT_GROUPS = {"ml", "pipeline", "research"}
PROJECT_STATUSES = {"live", "in_progress"}
SKIP_DIRS = {".git", ".superpowers", ".private", "build", "node_modules", "__pycache__", ".pytest_cache"}
TEXT_SUFFIXES = {".html", ".css", ".js", ".mjs", ".json", ".md", ".py", ".svg", ".txt", ".ini", ""}
PHONE = re.compile(r"\(?\b\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b|\b\d{10}\b")
YEAR_MONTH = re.compile(r"\d{4}-\d{2}")


def all_chips():
    return [skill for group in DATA["skill_groups"] for skill in group["skills"]]


def used_skills():
    return {skill for item in DATA["roles"] + DATA["projects"] for skill in item["skills"]}


def publish_files():
    """Every text file that would be committed (and so served by GitHub Pages)."""
    for path in ROOT.rglob("*"):
        rel = path.relative_to(ROOT)
        if path.is_file() and not SKIP_DIRS.intersection(rel.parts) and path.suffix in TEXT_SUFFIXES:
            yield path


def test_required_keys():
    assert REQUIRED_KEYS <= DATA.keys()


def test_every_referenced_skill_has_a_chip():
    assert used_skills() - set(all_chips()) == set()


def test_every_chip_matches_something():
    assert set(all_chips()) - used_skills() == set()


def test_chip_names_are_unique():
    assert len(all_chips()) == len(set(all_chips()))


def test_every_stat_traces_to_a_bullet_of_its_role():
    roles = {role["id"]: role for role in DATA["roles"]}
    for stat in DATA["stats"]:
        bullets = roles[stat["source_role"]]["bullets"]
        assert any(stat["source_text"] in bullet for bullet in bullets), stat["value"]


def test_stat_value_equals_its_count_up_parts():
    for stat in DATA["stats"]:
        assert f'{stat.get("prefix", "")}{stat["count_to"]}{stat.get("suffix", "")}' == stat["value"]


def test_project_links_point_to_github_unless_in_progress():
    for project in DATA["projects"]:
        if project["url"] is None:
            assert project["status"] == "in_progress", project["id"]
        else:
            assert project["url"].startswith("https://github.com/Zanderl1987/"), project["id"]


def test_project_group_and_status_are_known():
    for project in DATA["projects"]:
        assert project["group"] in PROJECT_GROUPS, project["id"]
        assert project["status"] in PROJECT_STATUSES, project["id"]


def test_ids_are_unique():
    for key in ("roles", "projects"):
        ids = [item["id"] for item in DATA[key]]
        assert len(ids) == len(set(ids)), key


def test_role_dates_are_year_month_and_ordered():
    for role in DATA["roles"]:
        assert YEAR_MONTH.fullmatch(role["start"]) and YEAR_MONTH.fullmatch(role["end"]), role["id"]
        assert role["start"] <= role["end"], role["id"]


def private_needles():
    needles_file = ROOT / ".private" / "redact.txt"
    assert needles_file.exists(), "create .private/redact.txt: street address and ZIP, one per line"
    needles = [line.strip() for line in needles_file.read_text(encoding="utf-8").splitlines() if line.strip()]
    assert needles, ".private/redact.txt is empty"
    return needles


def test_private_strings_are_not_published():
    needles = private_needles()
    for path in publish_files():
        text = path.read_text(encoding="utf-8")
        for needle in needles:
            assert needle not in text, f"private string found in {path.relative_to(ROOT)}"


def test_private_strings_are_not_in_git_history():
    # Pushing publishes every commit, not just the latest files.
    history = subprocess.run(
        ["git", "log", "-p", "--all"], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", check=True
    ).stdout
    for i, needle in enumerate(private_needles()):
        assert needle not in history, f"private string #{i} is in git history"


def test_no_phone_numbers_are_published():
    for path in publish_files():
        assert not PHONE.search(path.read_text(encoding="utf-8")), path.relative_to(ROOT)


def test_static_hero_matches_profile():
    page = (ROOT / "index.html").read_text(encoding="utf-8")
    profile = DATA["profile"]
    h1 = re.search(r'<h1 id="hero-name">(.*?)</h1>', page, re.S).group(1)
    assert " ".join(re.sub(r"<[^>]+>", " ", h1).split()) == profile["name"]
    for href in (profile["links"]["github"], profile["links"]["linkedin"], profile["resume_pdf"]):
        assert f'href="{href}"' in page, href
    assert profile["tagline"] in page
    assert profile["availability"] in html.unescape(page)
    assert profile["location"] in page


def test_email_is_never_written_out_in_full():
    email = "@".join(DATA["profile"]["email_parts"])
    for path in publish_files():
        assert email not in path.read_text(encoding="utf-8"), path.relative_to(ROOT)


def test_resume_pdf_is_present():
    pdf = ROOT / DATA["profile"]["resume_pdf"]
    assert pdf.exists() and pdf.read_bytes()[:5] == b"%PDF-"


def phrase_key(phrase):
    return " ".join(phrase.lower().split())


def test_every_skill_has_aliases():
    aliases = DATA["skill_aliases"]
    assert set(aliases) == set(all_chips())
    for skill, phrases in aliases.items():
        assert phrases and all(isinstance(p, str) and p.strip() for p in phrases), skill


def test_no_phrase_belongs_to_two_skills():
    owner = {}
    for skill in all_chips():
        for phrase in [skill, *DATA["skill_aliases"][skill]]:
            assert owner.setdefault(phrase_key(phrase), skill) == skill, f"{phrase!r}: {owner[phrase_key(phrase)]} and {skill}"


def test_chart_numbers_appear_in_metrics():
    charts = [p for p in DATA["projects"] if "chart" in p]
    assert charts, "no project has a chart"
    for project in charts:
        for bar in project["chart"]["bars"]:
            assert any(bar["shown"] in metric for metric in project["metrics"]), (project["id"], bar["shown"])


def test_every_project_has_a_short_label():
    for project in DATA["projects"]:
        assert 0 < len(project.get("short", "")) <= 14, project["id"]


def test_phone_pattern_catches_unseparated_digits():
    # Built from parts so this file doesn't trip the published-files scan.
    area, prefix, line = "434", "555", "1234"
    for number in (area + prefix + line, f"({area}) {prefix}-{line}", f"{area}.{prefix}.{line}", f"+1 {area} {prefix} {line}"):
        assert PHONE.search(f"call {number} today"), number
