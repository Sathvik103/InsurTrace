import hashlib
import re
import uuid
from typing import Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool

from config import get_settings
from dependencies import get_current_profile, supabase
from services.access import require_claim_access, require_vehicle_access
from services.document_processing.compare import NAMES, compare, load
from services.document_processing.extractor import DocumentExtractor
from services.rate_limit import limiter, sensitive_limit

router = APIRouter(prefix="/documents", tags=["Documents"])

PDF_MAGIC = b"%PDF-"
# Photos of documents are accepted for reading (OCR); recognised by their first bytes, not the filename.
IMAGE_MAGIC = {b"\xff\xd8\xff": "jpeg", b"\x89PNG\r\n\x1a\n": "png"}
DocumentType = Literal["POLICY", "ESTIMATE", "INVOICE", "SURVEY_REPORT", "OTHER"]
EntityTable = Literal["vehicles", "claims"]


def sanitize_filename(filename: str) -> str:
    clean = re.sub(r"[^a-zA-Z0-9_.-]", "_", filename or "document.pdf")
    return clean[-100:]


async def _read_capped(file: UploadFile) -> bytes:
    limit = get_settings().max_upload_bytes
    contents = await file.read(limit + 1)
    if len(contents) > limit:
        raise HTTPException(status_code=413, detail=f"File exceeds the {limit // (1024 * 1024)} MB limit.")
    if not contents:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    return contents


async def read_pdf_upload(file: UploadFile) -> bytes:
    """Reads an upload with a hard size cap and verifies it really is a PDF."""
    contents = await _read_capped(file)
    if not contents.startswith(PDF_MAGIC):
        raise HTTPException(status_code=415, detail="Only PDF documents are supported.")
    return contents


async def read_document_upload(file: UploadFile) -> tuple[bytes, str]:
    """A PDF, or a JPEG/PNG photo of a document. Returns the bytes and 'pdf' or 'image'."""
    contents = await _read_capped(file)
    if contents.startswith(PDF_MAGIC):
        return contents, "pdf"
    if any(contents.startswith(m) for m in IMAGE_MAGIC):
        return contents, "image"
    raise HTTPException(status_code=415, detail="Please upload a PDF, or a JPEG or PNG photo.")


def _require_entity_access(profile: dict, entity_table: str, entity_id: str) -> None:
    if entity_table == "vehicles":
        require_vehicle_access(profile, entity_id)
        return
    rows = supabase.table("claims").select("*").eq("id", entity_id).execute().data
    if not rows:
        raise HTTPException(status_code=404, detail="Claim not found.")
    require_claim_access(profile, rows[0])


@router.post("/extract")
@limiter.limit(sensitive_limit)
async def extract_document_sync(
    request: Request,
    file: UploadFile = File(...),
    document_type: DocumentType = Form(...),
    profile: dict = Depends(get_current_profile),
):
    """
    Extracts structured fields from a PDF or a photo for the review screen.
    Scanned pages and photos are read with OCR. Nothing is stored; the user
    reviews and corrects the fields first.
    """
    contents, kind = await read_document_upload(file)
    extractor = DocumentExtractor()
    extraction_result = extractor.read_document(contents, kind)

    if extraction_result["status"] == "PASSWORD_PROTECTED":
        raise HTTPException(
            status_code=422,
            detail="This PDF is password-protected. Please remove the password and upload it again.",
        )
    if extraction_result["status"] not in ["SUCCESS", "SCANNED_PDF_NO_TEXT"]:
        raise HTTPException(status_code=422, detail=extraction_result.get("message", "We could not read this document."))
    used_ocr = bool(extraction_result.get("ocr"))

    parsed_fields = {}
    if document_type == "POLICY":
        parsed_fields = extractor.parse_policy_document(extraction_result).get("fields", {})
    elif document_type == "ESTIMATE":
        parsed_fields = extractor.parse_estimate_document(extraction_result).get("normalized_estimate", {})

    return {
        "status": "COMPLETED",
        "document_type": document_type,
        "filename": sanitize_filename(file.filename),
        "is_scanned": extraction_result.get("status") == "SCANNED_PDF_NO_TEXT",
        "total_pages": extraction_result.get("total_pages", 1),
        "ocr_used": used_ocr,
        "source_kind": kind,
        "extraction_method": extraction_result.get("extraction_method", "pdfplumber (deterministic rules)"),
        "extracted_fields": parsed_fields,
        "raw_text": extraction_result.get("full_text", ""),
    }


@router.post("/compare")
@limiter.limit(sensitive_limit)
async def compare_documents(
    request: Request,
    policy: Optional[UploadFile] = File(None),
    quote: Optional[UploadFile] = File(None),
    settlement: Optional[UploadFile] = File(None),
    profile: dict = Depends(get_current_profile),
):
    """
    Finds where a policy, a workshop quote and a settlement letter disagree, and
    quotes the line each figure came from. Nothing is stored.
    """
    uploads = {k: f for k, f in (("policy", policy), ("quote", quote), ("settlement", settlement)) if f is not None}
    if len(uploads) < 2:
        raise HTTPException(status_code=422, detail="Add at least two documents to compare.")

    documents, about = {}, {}
    for kind, file in uploads.items():
        try:
            contents, source = await read_document_upload(file)
        except HTTPException as e:
            raise HTTPException(status_code=e.status_code, detail=f"{NAMES[kind].capitalize()}: {e.detail}") from e
        # Reading a scan takes seconds; off the event loop, other requests keep moving.
        result = await run_in_threadpool(DocumentExtractor().read_document, contents, source)
        if result["status"] == "PASSWORD_PROTECTED":
            raise HTTPException(status_code=422, detail=f"The {NAMES[kind]} is password-protected. Please remove the password and upload it again.")
        if result["status"] != "SUCCESS":
            raise HTTPException(status_code=422, detail=f"We couldn’t read any text in the {NAMES[kind]}. Try the original PDF, or a sharper, well-lit photo.")
        documents[kind] = load(kind, result)
        about[kind] = {
            "filename": sanitize_filename(file.filename),
            "ocr_used": bool(result.get("ocr")),
            "total_pages": result["total_pages"],
            "pages_read": len(result["pages"]),
        }
    return {"documents": about, "checks": await run_in_threadpool(compare, documents)}


@router.post("/upload")
@limiter.limit(sensitive_limit)
async def upload_document(
    request: Request,
    file: UploadFile = File(...),
    entity_id: str = Form(..., max_length=100),
    entity_table: EntityTable = Form(...),
    document_type: DocumentType = Form(...),
    profile: dict = Depends(get_current_profile),
):
    _require_entity_access(profile, entity_table, entity_id)
    contents = await read_pdf_upload(file)
    file_hash = hashlib.sha256(contents).hexdigest()

    existing = (
        supabase.table("documents").select("id").eq("file_hash", file_hash)
        .eq("entity_id", entity_id).execute().data
    )
    if existing:
        return {"status": "DUPLICATE", "document_id": existing[0]["id"]}

    safe_name = sanitize_filename(file.filename)
    storage_path = f"{profile.get('organization_id') or 'personal'}/{entity_table}/{entity_id}/{uuid.uuid4().hex[:12]}_{safe_name}"

    extractor = DocumentExtractor()
    extraction_result = extractor.extract_text(contents, "application/pdf")
    parsed_fields = {}
    extraction_status = "FAILED"
    if extraction_result["status"] == "SUCCESS":
        if document_type == "POLICY":
            parsed_fields = extractor.parse_policy_document(extraction_result).get("fields", {})
            extraction_status = "COMPLETED"
        else:
            extraction_status = "EXTRACTED_UNPARSED"

    doc_data = {
        "entity_id": entity_id,
        "entity_table": entity_table,
        "document_type": document_type,
        "file_path": storage_path,
        "original_filename": safe_name,
        "mime_type": "application/pdf",
        "file_size": len(contents),
        "file_hash": file_hash,
        "uploaded_by_profile_id": profile["id"],
        "extraction_status": extraction_status,
        # File bytes are not persisted yet; only metadata and the SHA-256 fingerprint.
        "storage_status": "METADATA_ONLY",
    }
    result = supabase.table("documents").insert(doc_data).execute().data[0]
    result["parsed_metadata"] = parsed_fields
    return result


@router.get("/{entity_table}/{entity_id}")
async def get_documents(entity_table: EntityTable, entity_id: str, profile: dict = Depends(get_current_profile)):
    _require_entity_access(profile, entity_table, entity_id)
    return (
        supabase.table("documents").select("*").eq("entity_table", entity_table)
        .eq("entity_id", entity_id).execute().data or []
    )
