"""File upload and input validation utilities."""

from pathlib import Path
import re
import uuid

ALLOWED_EXTENSIONS = {".pdf", ".docx"}
ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "application/x-pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/octet-stream",
    "",
}

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")


class FileValidationError(ValueError):
    """Raised when an uploaded CV fails format, extension, or size validation."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.status_code = status_code


def validate_upload_metadata(filename: str | None, content_type: str | None) -> str:
    """Validate original filename extension and MIME type; return normalized extension."""
    if not filename or not filename.strip():
        raise FileValidationError("Uploaded file must have a valid filename.", status_code=400)

    ext = Path(filename.strip()).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise FileValidationError(
            f"Unsupported file type '{ext or 'unknown'}'. Only PDF and DOCX files are supported.",
            status_code=415,
        )

    norm_ct = (content_type or "").split(";")[0].strip().lower()
    if norm_ct not in ALLOWED_CONTENT_TYPES:
        raise FileValidationError(
            f"Unsupported content type '{norm_ct}'. Only PDF and DOCX files are supported.",
            status_code=415,
        )

    if ext == ".pdf" and norm_ct == "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        raise FileValidationError("File extension '.pdf' does not match DOCX content type.", status_code=400)
    if ext == ".docx" and norm_ct in ("application/pdf", "application/x-pdf"):
        raise FileValidationError("File extension '.docx' does not match PDF content type.", status_code=400)

    return ext


def validate_file_bytes(content: bytes, ext: str, max_size_mb: int) -> None:
    """Validate non-empty file size and magic bytes for PDF/DOCX."""
    if not content or len(content) == 0:
        raise FileValidationError("Uploaded CV file is empty.", status_code=400)

    max_bytes = max_size_mb * 1024 * 1024
    if len(content) > max_bytes:
        raise FileValidationError(
            f"Uploaded file exceeds maximum allowed size of {max_size_mb} MB.",
            status_code=413,
        )

    if ext == ".pdf":
        if not content.lstrip()[:5].startswith(b"%PDF-"):
            raise FileValidationError("Invalid PDF file signature.", status_code=400)
    elif ext == ".docx":
        if not content[:4] == b"PK\x03\x04":
            raise FileValidationError("Invalid DOCX archive signature.", status_code=400)


def build_safe_upload_path(upload_dir: Path, ext: str) -> tuple[str, Path]:
    """Generate a safe UUID filename inside upload_dir without trusting user filenames."""
    resolved_dir = upload_dir.resolve()
    resolved_dir.mkdir(parents=True, exist_ok=True)
    safe_name = f"{uuid.uuid4().hex}{ext}"
    target_path = (resolved_dir / safe_name).resolve()
    if target_path.parent != resolved_dir:
        raise FileValidationError("Invalid upload destination path.", status_code=400)
    return safe_name, target_path


def is_valid_email(email: str | None) -> bool:
    """Check basic email syntax."""
    if not email:
        return False
    return bool(EMAIL_REGEX.match(email.strip()))
