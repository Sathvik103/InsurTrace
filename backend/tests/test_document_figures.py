"""Figures that used to be misread, each of which could change the advice."""

import pytest

from services.document_processing.extractor import DocumentExtractor
from services.document_processing.figures import zero_dep_cover


def policy(text):
    page = {"page_number": 1, "raw_text": text}
    fields = DocumentExtractor().parse_policy_document({"status": "SUCCESS", "full_text": text, "pages": [page]})["fields"]
    return {k: f["value"] for k, f in fields.items()}


def estimate(text="", table=None):
    page = {"page_number": 1, "raw_text": text, "extracted_tables": [table] if table else []}
    return DocumentExtractor().parse_estimate_document({"status": "SUCCESS", "full_text": text, "pages": [page]})["normalized_estimate"]


@pytest.mark.parametrize("text, expected", [
    ("Zero Dep Cover: Not Opted", False),
    ("Zero Depreciation Cover: No", False),
    ("Nil Depreciation   N/A", False),
    ("Without zero depreciation cover", False),
    ("Zero Dep:\nNot covered", False),
    ("Zero Depreciation Cover: Yes", True),
    ("Nil Dep", True),
    ("Zero Depreciation 2,450.00", True),
    ("Bumper to bumper cover: Opted", True),
    ("Zero Dep: Yes | Engine Protect: No", True),
    ("Zero Depreciation, Engine Protect: Not opted", True),
    ("Engine Protect: Yes | Zero Dep: No", False),
    # Unclear: the user is asked instead.
    ("IDV 5,00,000", None),
    ("Zero depreciation cover is available at extra premium", None),
    ("Zero Dep: Yes\nZero Depreciation: Not opted", None),
    ("Zero Dep cover: -", None),
    ("Zero Depreciation 0.00", None),
])
def test_zero_dep_cover(text, expected):
    assert zero_dep_cover(text) is expected


@pytest.mark.parametrize("text, field, expected", [
    ("IDV: 640000", "idv_amount", 640000),
    ("IDV (Year 1) Rs. 6,40,000/-", "idv_amount", 640000),
    ("Insured Declared Value\n₹ 6,40,000.00", "idv_amount", 640000),
    ("Total IDV as per schedule", "idv_amount", None),
    ("Compulsory Deductible Rs. 1,000", "compulsory_deductible", 1000),
    ("Compulsory Deductible (IMT 22): 2000", "compulsory_deductible", 2000),
    ("Any amount in excess of 5,000", "compulsory_deductible", None),
    ("Own Damage Premium 15200", "od_premium", 15200),
])
def test_policy_amounts(text, field, expected):
    assert policy(text)[field] == expected


ITEMS = "Front Bumper 14,800\nWindshield glass 11,200\nLabour charges 7,400\n"


@pytest.mark.parametrize("tax, gst", [
    ("GST 18% 6,012", 6012),
    ("GST @ 18% : Rs. 6,012.00", 6012),
    ("CGST 9% 3,006\nSGST 9% 3,006", 6012),
    ("CGST 9% 3,006 SGST 9% 3,006", 6012),
    ("CGST 9% 3,006\nSGST 9% 3,006\nTotal GST 6,012", 6012),
    ("GSTIN 29ABCDE1234F1Z5\nTax Invoice No 4471\nIGST 18% 6,012", 6012),
])
def test_gst_is_the_amount_not_the_rate(tax, gst):
    est = estimate(f"{ITEMS}Sub Total 33,400\n{tax}\nGrand Total 39,412\n")
    assert est["gst"] == gst
    assert est["document_total"] == 39412  # not the subtotal
    assert est["items_include_gst"] is False
    assert est["grand_total"] == 39412
    assert len(est["line_items"]) == 3


def test_gst_rate_without_an_amount_is_unknown():
    assert estimate(ITEMS + "GST 18% extra")["gst"] is None
    assert estimate(ITEMS + "GST 18")["gst"] is None


def test_prices_that_already_include_gst_are_not_taxed_twice():
    est = estimate(ITEMS + "GST 18% 5,095\nTotal (incl. GST) 33,400")
    assert est["items_include_gst"] is True
    assert est["grand_total"] == 33400


def test_unreconciled_gst_is_left_for_the_user():
    assert estimate(ITEMS + "GST 6,012\nGrand Total 50,000")["items_include_gst"] is None


def test_subtotal_alone_is_not_a_total():
    assert estimate("Sub Total 33,400")["document_total"] is None


def test_plain_total_without_commas():
    assert estimate("Total 39052")["document_total"] == 39052


def test_table_totals_are_not_counted_as_parts():
    est = estimate(table=[
        ["Sr", "Part No", "Description", "Qty", "Amount"],
        ["1", "BMP52119", "Front bumper", "1", "14,800"],
        ["2", "D-771", "Sliding door", "1", "Rs. 20,000/-"],
        ["", "", "GST 18%", "", "6,264"],
        ["", "", "Grand Total", "", "41,064"],
    ])
    assert [(i["part_name"], i["category"], i["estimated_cost"]) for i in est["line_items"]] == [
        ("Front bumper", "plastic", 14800), ("Sliding door", "metal", 20000)]
    assert (est["gst"], est["document_total"], est["grand_total"]) == (6264, 41064, 41064)
