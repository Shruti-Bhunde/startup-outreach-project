"""CV text extraction service using PyMuPDF (PDF) and python-docx (DOCX)."""

from pathlib import Path
from docx import Document
import fitz

from app.utils.text_processing import clean_text


class CVExtractionError(Exception):
    """Raised when text cannot be extracted from an uploaded CV."""


def extract_text_from_pdf(file_path: Path) -> str:
    """Extract text from all readable pages of a PDF using PyMuPDF (no OCR)."""
    try:
        doc = fitz.open(str(file_path))
    except Exception as exc:
        raise CVExtractionError("Unable to open PDF file. The file may be corrupted.") from exc

    try:
        if doc.is_encrypted:
            raise CVExtractionError("PDF is password-protected and cannot be read.")
        if doc.page_count == 0:
            raise CVExtractionError("PDF contains no pages.")

        pages_text: list[str] = []
        for page in doc:
            page_text = page.get_text("text") or ""
            if page_text.strip():
                pages_text.append(page_text)
    finally:
        doc.close()

    combined = clean_text("\n".join(pages_text))
    if not combined:
        raise CVExtractionError(
            "PDF contains no extractable text (it may be scanned or image-based; OCR is not enabled)."
        )
    return combined


def extract_text_from_docx(file_path: Path) -> str:
    """Extract text from paragraphs and tables of a DOCX document."""
    try:
        doc = Document(str(file_path))
    except Exception as exc:
        raise CVExtractionError("Unable to open DOCX file. The file may be corrupted.") from exc

    chunks: list[str] = []
    for para in doc.paragraphs:
        text = para.text.strip()
        if text:
            chunks.append(text)

    for table in doc.tables:
        for row in table.rows:
            row_cells: list[str] = []
            seen_in_row: set[str] = set()
            for cell in row.cells:
                cell_text = " ".join(p.text.strip() for p in cell.paragraphs if p.text.strip())
                if cell_text and cell_text not in seen_in_row:
                    seen_in_row.add(cell_text)
                    row_cells.append(cell_text)
            if row_cells:
                chunks.append(" | ".join(row_cells))

    combined = clean_text("\n".join(chunks))
    if not combined:
        raise CVExtractionError("DOCX file contains no extractable text.")
    return combined


def extract_cv_text(file_path: Path, ext: str) -> str:
    """Dispatch text extraction based on validated file extension."""
    normalized_ext = ext.lower()
    if normalized_ext == ".pdf":
        return extract_text_from_pdf(file_path)
    if normalized_ext == ".docx":
        return extract_text_from_docx(file_path)
    raise CVExtractionError(f"Unsupported CV extension '{ext}'.")
