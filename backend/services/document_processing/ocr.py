"""
Optical character recognition for scanned PDFs and photos of documents.

Uses the Tesseract engine through pytesseract. Tesseract is installed in the
Docker image; on machines without it, `ocr_available()` is False and callers
fall back to asking the user to type the values.
"""

import io
import shutil
from typing import Any, Dict, List

MAX_OCR_PAGES = 3  # policy schedules put the key figures on the first pages
# Resolution used to render PDF pages before reading them; small digits stay legible at this size.
OCR_DPI = 220
# A very noisy photo can keep Tesseract busy for minutes; after this it counts as unreadable.
PAGE_TIMEOUT_SECONDS = 40


def ocr_available() -> bool:
    if shutil.which("tesseract") is None:
        return False
    try:
        import pytesseract  # noqa: F401

        return True
    except ImportError:
        return False


def _ocr_image(image) -> Dict[str, Any]:
    """The text of an image, with each line's words and how sure Tesseract is of each (0 to 100)."""
    import pytesseract

    # Greyscale improves accuracy on phone photos with uneven light.
    try:
        data = pytesseract.image_to_data(image.convert("L"), lang="eng", config="--psm 6",
                                         output_type=pytesseract.Output.DICT, timeout=PAGE_TIMEOUT_SECONDS)
    except pytesseract.TesseractError:
        raise
    except RuntimeError:  # pytesseract's timeout
        data = {"text": []}
    lines: Dict[tuple, list] = {}
    for i, word in enumerate(data["text"]):
        if word.strip():
            key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
            lines.setdefault(key, []).append((word, float(data["conf"][i])))
    words = list(lines.values())
    return {"raw_text": "\n".join(" ".join(w for w, _ in line) for line in words), "line_words": words,
            "tables_found": 0, "extracted_tables": []}


def ocr_pdf(file_bytes: bytes) -> List[Dict[str, Any]]:
    """Renders the first pages of a PDF and reads them. Returns page dicts like the text extractor."""
    import pdfplumber

    pages = []
    with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
        for idx, page in enumerate(pdf.pages[:MAX_OCR_PAGES]):
            image = page.to_image(resolution=OCR_DPI).original
            pages.append({"page_number": idx + 1, **_ocr_image(image)})
    return pages


def ocr_photo(file_bytes: bytes) -> List[Dict[str, Any]]:
    from PIL import Image, ImageOps

    image = ImageOps.exif_transpose(Image.open(io.BytesIO(file_bytes)))  # respect phone rotation
    return [{"page_number": 1, **_ocr_image(image)}]
