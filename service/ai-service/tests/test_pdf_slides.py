import pymupdf

from app.parsing.pdf_slides import parse_pdf_slides


def _pdf(pages: list[str]) -> bytes:
    doc = pymupdf.open()
    for text in pages:
        page = doc.new_page()
        if text:
            page.insert_text((72, 72), text, fontsize=12)
    return doc.tobytes()


def test_one_chunk_per_slide_with_numbers_and_titles():
    chunks = parse_pdf_slides(_pdf(["Intro\nWhat is SE", "", "Processes\nWaterfall and agile"]))
    assert [c.slide_no for c in chunks] == [1, 3]
    assert [c.heading_path for c in chunks] == ["Intro", "Processes"]
    assert all(c.source_type == "slides" and c.page_no == c.slide_no for c in chunks)


def test_strips_nul_bytes_from_extracted_text(monkeypatch):
    class FakePage:
        def get_text(self, mode: str) -> str:
            return "Linear\x00 Algebra\nEigen\x00value"

    class FakeDoc:
        def __enter__(self):
            return [FakePage()]

        def __exit__(self, *args):
            return False

    monkeypatch.setattr(pymupdf, "open", lambda **kwargs: FakeDoc())
    chunks = parse_pdf_slides(b"%PDF-fake")
    assert len(chunks) == 1
    assert "\x00" not in chunks[0].content
    assert chunks[0].heading_path == "Linear Algebra"
    assert "Eigenvalue" in chunks[0].content
