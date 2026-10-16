from xml.dom import minidom

import pytest

from tools.redact_resume import REPLACEMENT, redact_xml, visible_text

W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'


def doc(*paragraphs):
    return f'<w:document {W_NS}><w:body>{"".join(paragraphs)}</w:body></w:document>'


def para(*runs):
    return "<w:p>" + "".join(f"<w:r><w:t>{text}</w:t></w:r>" for text in runs) + "</w:p>"


def test_replaces_a_paragraph_whose_address_is_split_across_runs():
    xml = doc(para("Zander Luke"), para("Address: 42 Example", " Ln, Springfield 99999"), para("Primary Email"))
    text = visible_text(redact_xml(xml, ["Example Ln", "99999"]))
    assert "Example" not in text and "99999" not in text
    assert REPLACEMENT in text
    assert "Zander Luke" in text and "Primary Email" in text


def test_handles_paragraph_properties_and_attributes():
    xml = doc(
        '<w:p w:rsidR="00AB"><w:pPr><w:pStyle w:val="Contact"/></w:pPr>'
        '<w:r><w:t xml:space="preserve">Address: 42 Example Ln</w:t></w:r></w:p>'
    )
    out = redact_xml(xml, ["Example Ln"])
    assert "Example Ln" not in visible_text(out)
    minidom.parseString(out)


def test_returns_the_document_unchanged_when_nothing_matches():
    xml = doc(para("Hello"))
    assert redact_xml(xml, ["Example Ln"]) == xml


def test_refuses_when_a_private_string_survives():
    # Field instructions aren't text runs, so they aren't blanked; that must fail loudly.
    xml = doc('<w:p><w:r><w:instrText>HYPERLINK "maps?q=42 Example Ln"</w:instrText></w:r></w:p>')
    with pytest.raises(ValueError):
        redact_xml(xml, ["Example Ln"])
