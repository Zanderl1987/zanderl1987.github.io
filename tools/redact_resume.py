"""Write a copy of the resume .docx with private lines replaced, for the public PDF.

Usage:
    C:/ProgramData/anaconda3/python.exe tools/redact_resume.py <resume.docx> <output.docx>

Every paragraph whose text contains a line from .private/redact.txt (git-ignored) has its
text replaced with REPLACEMENT. Fails loudly if any of those strings survive anywhere. The
document's author fields are set to AUTHOR, so the PDF's metadata names no one else.
"""
import re
import sys
import zipfile
from pathlib import Path
from xml.dom import minidom

ROOT = Path(__file__).resolve().parent.parent
REPLACEMENT = "Location: Charlottesville, VA"
AUTHOR = "Zander Luke"
# A paragraph with no paragraph nested inside it (text boxes nest them).
PARAGRAPH = re.compile(r"<w:p[ >](?:(?!<w:p[ >]).)*?</w:p>", re.S)
RUN_TEXT = re.compile(r"<w:t(?: [^>]*)?>[^<]*</w:t>|<w:t(?: [^>]*)?/>")
TAG = re.compile(r"<[^>]+>")


def visible_text(xml: str) -> str:
    return TAG.sub("", xml)


def _replace_paragraph_text(paragraph: str, replacement: str) -> str:
    first = True

    def swap(_match):
        nonlocal first
        if first:
            first = False
            return f'<w:t xml:space="preserve">{replacement}</w:t>'
        return "<w:t/>"

    return RUN_TEXT.sub(swap, paragraph)


def redact_xml(xml: str, needles: list[str], replacement: str = REPLACEMENT) -> str:
    def maybe_replace(match):
        paragraph = match.group(0)
        if any(needle in visible_text(paragraph) for needle in needles):
            return _replace_paragraph_text(paragraph, replacement)
        return paragraph

    out = PARAGRAPH.sub(maybe_replace, xml)
    if any(needle in visible_text(out) for needle in needles):
        raise ValueError("a private string survived redaction; refusing to write output")
    minidom.parseString(out.encode("utf-8"))  # still well-formed
    return out


def set_author(core_xml: str, author: str = AUTHOR) -> str:
    """Name the public author in docProps/core.xml; LibreOffice copies it into the PDF's Author field."""
    for tag in ("dc:creator", "cp:lastModifiedBy"):
        core_xml = re.sub(rf"<{tag}(?: [^>]*)?/>|<{tag}(?: [^>]*)?>[^<]*</{tag}>", f"<{tag}>{author}</{tag}>", core_xml)
    minidom.parseString(core_xml.encode("utf-8"))  # still well-formed
    return core_xml


def redact_docx(src: Path, dst: Path, needles: list[str]) -> None:
    with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            payload = zin.read(item.filename)
            if item.filename.startswith("word/") and item.filename.endswith(".xml"):
                payload = redact_xml(payload.decode("utf-8"), needles).encode("utf-8")
            elif item.filename == "docProps/core.xml":
                payload = set_author(payload.decode("utf-8")).encode("utf-8")
            zout.writestr(item, payload)


def load_needles() -> list[str]:
    path = ROOT / ".private" / "redact.txt"
    needles = [line.strip() for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
    if not needles:
        raise SystemExit(f"{path} is empty")
    return needles


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    redact_docx(Path(sys.argv[1]), Path(sys.argv[2]), load_needles())
    print(f"wrote {sys.argv[2]}")
