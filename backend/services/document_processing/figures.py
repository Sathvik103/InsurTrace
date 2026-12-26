"""
Finds labelled figures in the text of a policy or a repair quote.

Every function returns None when the document is unclear. A missing value is
typed in by the user; a wrong one could change the advice.
"""

import re
from typing import Iterable, List, Optional

_CURRENCY = re.compile(r"₹|\bRS\b\.?|\bINR\b", re.I)
# "18%", "@ 18", "IMT 22" and "Section 64" are not amounts of money.
_NOT_MONEY = re.compile(r"@?\s*\d+(?:\.\d+)?\s*%|@\s*\d+(?:\.\d+)?|\b(?:IMT|SECTION|SEC|CLAUSE)\b[\s.\-]*\d+", re.I)
_AMOUNT = re.compile(r"(?<![\w/.,\-])(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?![\w,]|\.\d|[/\-]\d)")

GST_RATES = {5, 9, 12, 14, 18, 28, 40}


def amounts(text: str) -> List[float]:
    """Money amounts in a piece of text, left to right."""
    text = _NOT_MONEY.sub(" ", _CURRENCY.sub(" ", text))
    return [float(a.replace(",", "")) for a in _AMOUNT.findall(text)]


def labelled_amount(text: str, label: str, minimum: float, maximum: float = 1e9) -> Optional[float]:
    """First plausible amount after `label`: on its line, or on the next line if that holds only figures."""
    lines = text.splitlines()
    for i, line in enumerate(lines):
        m = re.search(label, line, re.I)
        if not m:
            continue
        candidates = amounts(line[m.end():])
        following = lines[i + 1] if i + 1 < len(lines) else ""
        if not candidates and not re.search(r"[A-Z]", _CURRENCY.sub("", following), re.I):
            candidates = amounts(following)
        for value in candidates:
            if minimum <= value <= maximum:
                return value
    return None


# --- Zero-depreciation cover -------------------------------------------------

_ZERO_DEP = re.compile(
    r"(?:ZERO|NIL)\s*[- ]?DEP(?:RECIATION)?\b|DEPRECIATION\s*(?:REIMBURSEMENT|COVER|WAIVER)|BUMPER\s*TO\s*BUMPER", re.I)
_OTHER_ADD_ON = re.compile(
    r"[|;,]|\b(?:ENGINE|ROAD\s*SIDE|RSA|CONSUMABLES?|RETURN\s*TO\s*INVOICE|TYRE|KEY|NCB|PERSONAL\s*ACCIDENT)\b", re.I)
_NO = re.compile(
    r"\bNOT\s+(?:OPTED|COVERED|APPLICABLE|INCLUDED|AVAILED|TAKEN|SELECTED|PURCHASED)\b|\bNO\b|\bN\.?/?A\b|\bNIL\b|\bEXCLUDED\b", re.I)
_YES = re.compile(r"\b(?:YES|OPTED|COVERED|INCLUDED|AVAILED|SELECTED|APPLICABLE)\b", re.I)
_CONDITIONAL = re.compile(r"\b(?:IF|AVAILABLE|OPTIONAL|MAY|CAN|UNLESS|WHETHER|SUBJECT\s+TO)\b", re.I)


def zero_dep_cover(text: str) -> Optional[bool]:
    """True or False only when the document says so; None if it is absent, conditional or contradictory."""
    answers = set()
    lines = text.splitlines()
    for i, line in enumerate(lines):
        for m in _ZERO_DEP.finditer(line):
            after = _OTHER_ADD_ON.split(line[m.end():])[0]
            if re.fullmatch(r"\s*(?:COVER|ADD[- ]?ON)?\s*:\s*", after, re.I) and i + 1 < len(lines):
                after = lines[i + 1]
            before = line[:m.start()]
            if _CONDITIONAL.search(line):
                continue
            if _NO.search(after):
                answers.add(False)
            elif _YES.search(after):
                answers.add(True)
            elif re.search(r"\b(?:WITHOUT|EXCLUDING|NO|NOT\s+\w+)\s*:?\s*$", before, re.I):
                answers.add(False)
            elif re.search(r":\s*[-–—]*\s*$", after) or amounts(after) == [0]:
                continue  # an empty or zero entry does not say either way
            else:
                answers.add(True)
    return answers.pop() if len(answers) == 1 else None


# --- Quote totals and GST ----------------------------------------------------

_TOTALS = [
    r"\bGRAND\s*TOTAL\b",
    r"\b(?:TOTAL\s*(?:AMOUNT\s*)?PAYABLE|NET\s*PAYABLE|AMOUNT\s*PAYABLE|NET\s*TOTAL|NET\s*AMOUNT|TOTAL\s*ESTIMATE|BILL\s*AMOUNT)\b",
    r"\bTOTAL\b",
]
_PARTIAL_TOTAL = re.compile(r"\bSUB\b|\b(?:PARTS?|SPARES?|LABOUR|LABOR|QTY|QUANTITY|DISCOUNT|TAXABLE)\b|\b(?:BEFORE|EXCL\w*)\b", re.I)
_TAX_INCLUDED = re.compile(r"\bINC(?:L\w*)?\b", re.I)


def document_total(lines: Iterable[str]) -> Optional[float]:
    """The final total printed on the quote, never a subtotal."""
    lines = list(lines)
    for pattern in _TOTALS:
        found = None
        for i, line in enumerate(lines):
            m = re.search(pattern, line, re.I)
            if not m or _PARTIAL_TOTAL.search(line):
                continue
            if re.search(r"GST|\bTAX", line, re.I) and not _TAX_INCLUDED.search(line):
                continue
            values = amounts(line[m.end():])
            following = lines[i + 1] if i + 1 < len(lines) else ""
            if not values and not re.search(r"[A-Z]", _CURRENCY.sub("", following), re.I):
                values = amounts(following)
            if values and values[-1] > 0:
                found = values[-1]
        if found is not None:
            return found
    return None


_TAX_LINE = re.compile(r"^\W*(?:\d+[.)]?\s+)?(?:ADD\s*:?\s*)?(TOTAL\s+)?(?:OUTPUT\s+)?(CGST|SGST|UTGST|IGST|GST|TAX)\b", re.I)
_TAX_LABEL = re.compile(r"\b(?:CGST|SGST|UTGST|IGST|GST|TAX)\b", re.I)


def gst_total(lines: Iterable[str]) -> Optional[float]:
    """GST in rupees. A rate such as 18% is never taken for the amount."""
    total, combined, split = None, [], []
    for line in lines:
        m = _TAX_LINE.search(line)
        if not m or re.search(r"\bINVOICE\b", line, re.I):
            continue
        # "CGST 9% 1,332  SGST 9% 1,332" holds one amount per label.
        line_sum = 0.0
        for part in _TAX_LABEL.split(line)[1:]:
            values = [v for v in amounts(part) if v not in GST_RATES]
            line_sum += values[-1] if values else 0.0
        if line_sum <= 0:
            continue
        if m.group(1):
            total = line_sum
        elif m.group(2).upper() in ("GST", "TAX"):
            combined.append(line_sum)
        else:
            split.append(line_sum)
    if total is not None:
        return round(total, 2)
    return round(sum(combined or split), 2) or None


def items_include_gst(items_total: float, gst: Optional[float], printed_total: Optional[float]) -> Optional[bool]:
    """Whether item prices already contain GST, judged by which sum matches the printed total."""
    if not items_total or not gst or not printed_total:
        return None
    tolerance = max(5.0, printed_total * 0.005)
    if abs(items_total + gst - printed_total) <= tolerance:
        return False
    if abs(items_total - printed_total) <= tolerance:
        return True
    return None
