# zanderl1987.github.io

Interactive resume of Zander Luke, Data Scientist & AI Engineer: **https://zanderl1987.github.io**

Plain HTML/CSS/JS with no build step. All content lives in `data/resume.json`; `js/app.js` renders it.

## What's on the page

- **Dashboard:** count-up stat tiles (click one to see the resume line behind it), a skill filter,
  a career timeline, role cards and project cards.
- **Job-description matcher** (`js/matcher.js`): paste a job ad and see which skills from this resume
  it asks for, with the phrase that matched. Runs in the browser; the text goes nowhere. Phrases it
  recognises for each skill are in `skill_aliases` in `data/resume.json`.
- **Project charts** (`js/charts.js`): small bar charts in the ML project cards, from each project's
  `chart` entry.
- **Skills map** (`js/network.js`): skills, jobs and projects as a draggable network. Tap or hover a
  dot to see its links; tap a skill twice to filter the page by it.
- **Terminal** (`js/terminal.js`): press <kbd>`</kbd> or the `>_` button in the footer. Type `help`.

Each feature starts separately, so if one fails the rest of the page still works.

## Update the content

1. Edit `data/resume.json`.
2. Run the checks:
   ```
   C:/ProgramData/anaconda3/python.exe -m pytest -q
   node --test
   ```
3. Commit and push to `main`. GitHub Pages republishes in about a minute.

## Preview locally

```
C:/ProgramData/anaconda3/python.exe -m http.server 8000 --bind 127.0.0.1
```

Then open http://127.0.0.1:8000. Opening `index.html` directly from disk shows only the static
hero, because browsers block module scripts on `file://`.

## Checks

- `tests/test_content.py`: every skill chip matches something and has matcher phrases, every number
  traces to a resume bullet, chart numbers match the project metrics, project links point to GitHub,
  and no private details (street address, phone number, written-out email) appear in any published
  file or in git history. Needs `.private/redact.txt` (git-ignored).
- `tests/test_redact.py`: the resume redaction tool.
- `tests/*.test.mjs`: the filter, timeline, count-up, matcher, chart, map layout and terminal
  commands, including against the real content.

## Resume PDF

```
C:/ProgramData/anaconda3/python.exe tools/redact_resume.py <resume.docx> build/resume-redacted.docx
"C:/Program Files/LibreOffice/program/soffice.exe" --headless --convert-to pdf --outdir build build/resume-redacted.docx
cp build/resume-redacted.pdf assets/Zander-Luke-Resume.pdf
```

The redaction step replaces the home address with "Charlottesville, VA" and sets the document's
author to "Zander Luke". Open the PDF and check it before committing: the content checks don't read
inside PDFs.
