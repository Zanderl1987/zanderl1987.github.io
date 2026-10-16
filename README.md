# zanderl1987.github.io

Interactive resume of Zander Luke, Data Scientist & AI Engineer: **https://zanderl1987.github.io**

Plain HTML/CSS/JS with no build step. All content lives in `data/resume.json`; `js/app.js` renders it and
`js/logic.js` holds the pure logic (skill filter, timeline geometry, count-up).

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

- `tests/test_content.py`: every skill chip matches something, every number traces to a resume
  bullet, project links point to GitHub, and no private details (street address, phone number,
  written-out email) appear in any published file. Needs `.private/redact.txt` (git-ignored).
- `tests/test_redact.py`: the resume redaction tool.
- `tests/*.test.mjs`: filter, timeline and count-up logic, including against the real content.

## Resume PDF

```
C:/ProgramData/anaconda3/python.exe tools/redact_resume.py <resume.docx> build/resume-redacted.docx
"C:/Program Files/LibreOffice/program/soffice.exe" --headless --convert-to pdf --outdir build build/resume-redacted.docx
cp build/resume-redacted.pdf assets/Zander-Luke-Resume.pdf
```
