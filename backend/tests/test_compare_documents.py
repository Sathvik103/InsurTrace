"""The mismatch finder: what it flags, the lines it quotes, and when it refuses to guess."""

import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from main import app
from services.document_processing import compare as cmp
from services.document_processing.extractor import DocumentExtractor
from services.document_processing.ocr import ocr_available

client = TestClient(app, raise_server_exceptions=False)
PH = {"Authorization": "Bearer dev-policyholder"}
SAMPLES = Path(__file__).resolve().parents[2] / "frontend" / "public" / "samples"
FILES = {"policy": "sample-policy-schedule.pdf", "quote": "sample-workshop-estimate.pdf", "settlement": "sample-settlement-letter.pdf"}


def document(kind, text, confidence=None):
    """A document from plain text; with `confidence`, a scan whose words all have that score (or a per-word dict)."""
    page = {"page_number": 1, "raw_text": text, "extracted_tables": []}
    if confidence is not None:
        score = lambda w: float(confidence.get(w, 96) if isinstance(confidence, dict) else confidence)
        page["line_words"] = [[(w, score(w)) for w in line.split()] for line in text.splitlines()]
    return cmp.load(kind, {"status": "SUCCESS", "ocr": confidence is not None, "full_text": text, "pages": [page]})


def run(policy=None, quote=None, letter=None, scan=None):
    given = {"policy": policy, "quote": quote, "settlement": letter}
    docs = {k: document(k, t, scan if k == "settlement" else None) for k, t in given.items() if t}
    return {c["id"]: c for c in cmp.compare(docs)}


def quoted(check, kind):
    return [l["text"] for s in check["sides"] if s["document"] == kind for l in s["lines"]]


# --- Figures ------------------------------------------------------------------

@pytest.mark.parametrize("policy, letter, status", [
    ("Compulsory Deductible: 1000", "Less: Compulsory Excess Rs. 1,000/-", "agrees"),
    ("Compulsory Deductible: 1000", "Less: Compulsory Excess   -1,000.00", "agrees"),
    ("Compulsory Deductible: 1000", "Less: Policy Excess (-) 2,000", "differs"),
    ("Compulsory Deductible: 1000\nVoluntary Deductible: 2500", "Policy Excess: 3,500", "agrees"),
    ("Compulsory Deductible: 1000\nVoluntary Deductible: 0", "Policy Excess: 1,000", "agrees"),
    ("Compulsory Deductible: 1000", "Thank you for your claim", "missing"),
    ("Compulsory Deductible: 1000", "Policy Excess: 1,000\nExcess: 2,000", "unsure"),
    ("Compulsory Deductible: 1000", "Policy Excess: 1,000\nExcess: 1,000", "agrees"),
])
def test_deductible(policy, letter, status):
    assert run(policy, letter=letter)["excess"]["status"] == status


def test_disagreement_quotes_the_exact_line_from_both():
    c = run("Schedule\nCompulsory Deductible: 1000", letter="Dear Customer\nLess: Compulsory Excess   Rs. 2,000.00")["excess"]
    assert quoted(c, "policy") == ["Compulsory Deductible: 1000"]
    assert quoted(c, "settlement") == ["Less: Compulsory Excess   Rs. 2,000.00"]
    assert "₹1,000 apart" in c["summary"]


def test_a_figure_on_the_next_line_is_quoted_with_its_label():
    c = run("Insured Declared Value (IDV)\n6,85,000.00", letter="IDV: 6,58,000")["idv"]
    assert c["status"] == "differs"
    assert quoted(c, "policy") == ["Insured Declared Value (IDV)", "6,85,000.00"]


def test_a_row_of_figures_under_several_headings_is_not_guessed():
    c = run("Vehicle IDV   Accessories   Total IDV\n6,85,000   15,000   7,00,000", letter="IDV: 7,00,000")["idv"]
    assert c["status"] == "missing"


def test_nothing_to_compare_gives_no_check():
    assert run("Hello there", letter="Dear Customer") == {}


@pytest.mark.parametrize("policy, letter, status", [
    ("Add-on: Zero Depreciation: Yes", "Less: Depreciation 4,500", "differs"),
    ("Add-on: Zero Depreciation: Yes", "Less: Depreciation 0.00", "agrees"),
    ("Zero Dep: Not opted", "Less: Depreciation 4,500", "agrees"),
    ("Zero depreciation cover is available at extra premium", "Less: Depreciation 4,500", "unsure"),
    ("Add-on: Zero Depreciation: Yes", "Thank you", "missing"),
])
def test_zero_dep_and_depreciation(policy, letter, status):
    assert run(policy, letter=letter)["zero_dep"]["status"] == status


@pytest.mark.parametrize("policy, letter, status", [
    ("Period of Insurance: 12-03-2026 to 11-03-2027", "Date of Loss: 14/10/2026", "agrees"),
    ("Period of Insurance: 12-03-2026 to 11-03-2027", "Date of Accident: 2 March 2026", "differs"),
    ("OD cover from 12-03-2026 to 11-03-2027\nTP cover from 12-03-2026 to 11-03-2029", "Date of Loss: 14-10-2027", "unsure"),
])
def test_accident_date_against_cover(policy, letter, status):
    assert run(policy, letter=letter)["cover_dates"]["status"] == status


def test_plates_and_policy_numbers():
    checks = run("Policy No: 3001/AB/123456\nRegistration No: KA05MN4821", letter="Policy Number 3001/AB/123465\nVehicle No KA 05 MN 4821")
    assert checks["plate_0"]["status"] == "agrees"
    assert checks["policy_number"]["status"] == "differs"
    assert checks["policy_number"]["sides"][0]["value"] == "3001/AB/123456"
    longer = run("Policy No: 3001/AB/123456", letter="Policy No: 3001/AB/123456/00/000")
    assert longer["policy_number"]["status"] == "unsure"


def test_another_partys_plate_is_ignored():
    checks = run("Registration No: KA05MN4821", letter="Vehicle No KA05MN4821\nThird party vehicle MH12AB1234")
    assert checks["plate_0"]["status"] == "agrees"


def test_a_gap_that_is_exactly_gst_is_not_called_a_mismatch():
    quote = "Bumper 10,000\nGST 18% 1,800\nGrand Total 11,800"
    assert run(quote=quote, letter="Estimate Amount: 10,000")["repair_total"]["status"] == "unsure"
    assert run(quote=quote, letter="Estimate Amount: 9,000")["repair_total"]["status"] == "differs"
    assert run(quote=quote, letter="Estimate Amount: 11,800")["repair_total"]["status"] == "agrees"


# --- Repair items -------------------------------------------------------------

QUOTE = "Front Bumper (replace) 14,800.00\nHeadlamp Assembly LH 9,600.00\nWindshield Glass 11,200.00\nLabour charges 7,400.00"


def items(letter, scan=None):
    return {c["title"]: c for k, c in run(quote=QUOTE, letter=letter, scan=scan).items() if k.startswith("item_")}


def test_items_are_matched_by_name_and_quoted():
    got = items("Bumper front 14,800\nHead light LHS 8,600\nWind screen not allowed\nLabour 7,400")
    assert {t: c["status"] for t, c in got.items()} == {
        "Front Bumper (replace)": "agrees", "Headlamp Assembly LH": "differs", "Windshield Glass": "differs", "Labour charges": "agrees"}
    assert quoted(got["Headlamp Assembly LH"], "settlement") == ["Head light LHS 8,600"]
    assert "isn’t allowed" in got["Windshield Glass"]["summary"]


def test_missing_items_are_flagged_only_when_the_letter_lists_items():
    assert items("Front Bumper 14,800\nLabour 7,400")["Windshield Glass"]["status"] == "differs"
    assert items("We have settled your claim for 30,000") == {}


def test_opposite_sides_never_match():
    got = items("Front Bumper 14,800\nLabour 7,400\nHeadlamp RH 9,600")
    assert "didn’t find it" in got["Headlamp Assembly LH"]["summary"]


def test_two_candidate_lines_are_not_guessed():
    assert items("Front Bumper 14,800\nFront Bumper bracket 900\nLabour 7,400")["Front Bumper (replace)"]["status"] == "unsure"


# --- Unclear scans ------------------------------------------------------------

def test_an_unclear_figure_is_unsure_and_still_quoted():
    c = run("Compulsory Deductible: 1000", letter="Compulsory Excess 2,000", scan={"2,000": 41})["excess"]
    assert c["status"] == "unsure"
    assert quoted(c, "settlement") == ["Compulsory Excess 2,000"]
    assert c["sides"][1]["value"] is None  # a possible misreading is not shown as the figure


def test_unclear_words_elsewhere_do_not_matter():
    assert run("Compulsory Deductible: 1000", letter="Smudged Compulsory Excess 2,000", scan={"Smudged": 10})["excess"]["status"] == "differs"


@pytest.mark.parametrize("letter, id, policy", [
    ("Compulsory Excess 1,00", "excess", "Compulsory Deductible: 1000"),  # a lost digit
    ("Compulsory Excess 1,0O0", "excess", "Compulsory Deductible: 1000"),  # the letter O
    ("IDV 68500000", "idv", "IDV: 6,85,000.00"),  # a lost decimal point
    ("Vehicle No KAO5MN4821", "plate_0", "Registration No: KA05MN4821"),
])
def test_typical_scan_mistakes_are_never_called_mismatches(letter, id, policy):
    check = run(policy, letter=letter, scan=96).get(id)
    assert check is None or check["status"] in ("unsure", "missing")


def test_an_item_missing_from_a_scan_is_unsure():
    assert items("Front Bumper 14,800\nLabour 7,400", scan=96)["Windshield Glass"]["status"] == "unsure"


# --- The endpoint, with real files --------------------------------------------

def send(files):
    return client.post("/api/v1/documents/compare", headers=PH, files=files)


def sample(kind):
    return (FILES[kind], (SAMPLES / FILES[kind]).read_bytes())


PLANTED = {"Deductible (excess)", "Headlamp Assembly LH", "Windshield Glass"}


def test_sample_documents_show_the_planted_mismatches_and_no_others():
    r = send({k: sample(k) for k in FILES})
    assert r.status_code == 200, r.text
    checks = r.json()["checks"]
    assert {c["title"] for c in checks if c["status"] == "differs"} == PLANTED
    assert not [c for c in checks if c["status"] == "unsure"]
    # Every quoted line is really in the document it is attributed to.
    for kind in FILES:
        text = DocumentExtractor().read_document(sample(kind)[1], "pdf")["full_text"]
        for c in checks:
            assert all(line in text for line in quoted(c, kind))


def test_needs_two_documents_and_a_sign_in():
    assert send({"policy": sample("policy")}).status_code == 422
    assert client.post("/api/v1/documents/compare", headers={"Authorization": "Bearer not-a-token"}, files={k: sample(k) for k in FILES}).status_code == 401


def test_a_wrong_file_type_is_named():
    r = send({"policy": sample("policy"), "quote": ("quote.pdf", b"not a pdf")})
    assert r.status_code == 415 and r.json()["detail"].startswith("Quote:")


def test_an_unreadable_file_is_named():
    import pymupdf

    blank = pymupdf.open()
    blank.new_page()
    r = send({"policy": sample("policy"), "settlement": ("blank.pdf", blank.tobytes())})
    assert r.status_code == 422 and "settlement letter" in r.json()["detail"]


# --- Real OCR (skipped where Tesseract isn't installed) -------------------------

def scan_of(kind, dpi=200, blur=0.0, contrast=1.0, angle=0.0):
    import pymupdf
    from PIL import Image, ImageEnhance, ImageFilter

    pix = pymupdf.open(SAMPLES / FILES[kind])[0].get_pixmap(dpi=dpi)
    image = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    if angle:
        image = image.rotate(angle, fillcolor="white", resample=Image.Resampling.BICUBIC)
    if blur:
        image = image.filter(ImageFilter.GaussianBlur(blur))
    image = ImageEnhance.Contrast(image).enhance(contrast)
    out = io.BytesIO()
    image.save(out, "PNG")
    return (f"{kind}.png", out.getvalue())


@pytest.mark.skipif(not ocr_available(), reason="Tesseract is not installed")
def test_a_page_that_takes_too_long_counts_as_unreadable(monkeypatch):
    from services.document_processing import ocr

    monkeypatch.setattr(ocr, "PAGE_TIMEOUT_SECONDS", 0.01)
    r = send({"policy": sample("policy"), "settlement": scan_of("settlement")})
    assert r.status_code == 422 and "settlement letter" in r.json()["detail"]


@pytest.mark.skipif(not ocr_available(), reason="Tesseract is not installed")
@pytest.mark.parametrize("damage", [{}, {"angle": 1.0}, {"dpi": 110}, {"blur": 2.0}, {"blur": 3.5}, {"dpi": 80, "blur": 1.0}, {"contrast": 0.25, "blur": 1.5}])
def test_a_worse_scan_never_invents_a_mismatch(damage):
    r = send({"policy": sample("policy"), "quote": sample("quote"), "settlement": scan_of("settlement", **damage)})
    if r.status_code == 422:
        return  # refused outright, which is fine
    checks = r.json()["checks"]
    assert r.json()["documents"]["settlement"]["ocr_used"] is True
    assert {c["title"] for c in checks if c["status"] == "differs"} <= PLANTED
    if not damage:  # a clean scan is still useful
        assert "Deductible (excess)" in {c["title"] for c in checks if c["status"] == "differs"}
