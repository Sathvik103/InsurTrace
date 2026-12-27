"""
Compares a policy, a workshop quote and an insurer's settlement letter.

Every figure is returned with the exact line it was read from. When a scan is
hard to read, or a document gives two answers, the check says "unsure" instead
of guessing: a false alarm sends someone to argue with their insurer.

Statuses: "differs", "agrees", "unsure" (seen, but not clearly), "missing"
(one of the documents does not mention it).
"""

import datetime
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

from services.document_processing.extractor import SKIP_LINE_WORDS, DocumentExtractor
from services.document_processing.figures import _TOTALS, _ZERO_DEP, amounts, document_total, gst_total, zero_dep_cover

NAMES = {"policy": "policy", "quote": "quote", "settlement": "settlement letter"}
MIN_WORD_CONFIDENCE = 80  # Tesseract's 0 to 100 score; clean print usually scores above 90
ROUNDING = 1.0  # letters often round to the nearest rupee

SCAN = "The scan is unclear here."
TWO_ANSWERS = "The {doc} shows more than one figure for this."


@dataclass(eq=False)  # two identical lines are still two lines
class Line:
    text: str
    page: int
    words: Optional[List[Tuple[str, float]]] = None  # only for scans

    def quote(self) -> Dict[str, Any]:
        return {"page": self.page, "text": self.text.strip()[:300]}

    def clear(self, wanted: str = "") -> bool:
        """Whether the scan was sure of the words holding `wanted` (letters and digits only), or of every word."""
        if self.words is None:
            return True
        key = _plain(wanted)
        holding = [c for w, c in self.words if key and _plain(w) and (_plain(w) in key or key in _plain(w))]
        return min(holding or [c for _, c in self.words], default=0) >= MIN_WORD_CONFIDENCE


@dataclass
class Reading:
    """What one document says about one thing."""
    state: str = "missing"  # ok | unclear | missing
    value: Any = None
    lines: List[Line] = field(default_factory=list)
    why: str = ""
    shown: str = ""  # as printed, when `value` was tidied for comparing


@dataclass
class Document:
    kind: str
    lines: List[Line]
    result: Dict[str, Any]

    @property
    def scanned(self) -> bool:
        return bool(self.result.get("ocr"))


def _plain(text: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", text.upper())


def load(kind: str, result: Dict[str, Any]) -> Document:
    lines = []
    for page in result.get("pages", []):
        words = page.get("line_words")
        for i, text in enumerate(page.get("raw_text", "").splitlines()):
            if text.strip():
                lines.append(Line(text, page.get("page_number", 1), words[i] if words and i < len(words) else None))
    return Document(kind, lines, result)


# --- Reading one document -----------------------------------------------------

def _figures(text: str) -> List[float]:
    # Letters print deductions as "-1,000" or "(-) 1,000".
    return amounts(re.sub(r"(?<![\w/.])\(?[-–]\)?\s*(?=₹|RS|INR|\d)", " ", text, flags=re.I))


def _has_letters(text: str) -> bool:
    return bool(re.search(r"[A-Z]", re.sub(r"₹|\bRS\b\.?|\bINR\b", "", text, flags=re.I), re.I))


def _badly_grouped(text: str, value: float) -> bool:
    """True for "1,00" or "14,8000": digits were lost or added."""
    for token in re.findall(r"\d[\d,]*\d(?:\.\d+)?", text):
        if "," in token and float(token.replace(",", "")) == value:
            return not re.fullmatch(r"\d{1,3}(?:,\d{2,3})*,\d{3}(?:\.\d+)?", token)
    return False


def _settle(doc: Document, hits: List[Tuple[Any, List[Line], bool]]) -> Reading:
    """One reading from every place the document mentions something."""
    if not hits:
        return Reading()
    distinct = {h[0] for h in hits}
    if len(distinct) > 1:
        shown = {h[0]: h[1] for h in reversed(hits)}
        return Reading("unclear", None, [line for lines in list(shown.values())[:3] for line in lines], TWO_ANSWERS.format(doc=NAMES[doc.kind]))
    # The same figure printed twice needs only one clear reading.
    best = next((h for h in hits if h[2] and h[0] is not None), hits[0])
    if best[0] is None or not best[2]:
        return Reading("unclear", best[0], best[1], SCAN)
    return Reading("ok", best[0], best[1])


def read_amount(doc: Document, label: str, minimum: float, maximum: float = 1e9, skip: str = r"(?!)") -> Reading:
    hits = []
    for i, line in enumerate(doc.lines):
        m = re.search(label, line.text, re.I)
        if not m or re.search(skip, line.text, re.I):
            continue
        used, text = [line], line.text[m.end():]
        found = _figures(text)
        following = doc.lines[i + 1] if i + 1 < len(doc.lines) else None
        if not found and following and not _has_letters(following.text):
            used, text = [line, following], following.text
            found = _figures(text)
            if len({v for v in found if minimum <= v <= maximum}) > 1:
                continue  # a row of figures under several headings: no way to tell which is ours
        in_range = [v for v in found if minimum <= v <= maximum]
        if in_range:
            value = in_range[0]
            hits.append((value, used, used[-1].clear(f"{value:.0f}") and not _badly_grouped(text, value)))
        elif doc.scanned and not found and re.search(r"\d", text):
            hits.append((None, used, False))  # there is a figure, but it could not be read
    readable = [h for h in hits if h[0] is not None]
    return _settle(doc, readable or hits)


_STATES = "AN|AP|AR|AS|BR|CG|CH|DD|DL|DN|GA|GJ|HP|HR|JH|JK|KA|KL|LA|LD|MH|ML|MN|MP|MZ|NL|OD|OR|PB|PY|RJ|SK|TN|TR|TS|TG|UK|UA|UP|WB"
_PLATE = re.compile(rf"\b((?:{_STATES})[-\s]?\d{{1,2}}[-\s]?[A-Z]{{0,3}}[-\s]?\d{{4}}|\d{{2}}[-\s]?BH[-\s]?\d{{4}}[-\s]?[A-Z]{{1,2}})\b")


def read_plate(doc: Document) -> Reading:
    labelled, others = [], []
    for line in doc.lines:
        for m in _PLATE.finditer(line.text.upper()):
            value = _plain(m.group(1))
            own = re.search(r"\b(?:VEHICLE|REGN?|REGISTRATION|REG)\b", line.text, re.I) and not re.search(r"THIRD\s*PARTY|\bTP\b", line.text, re.I)
            (labelled if own else others).append((value, [line], line.clear(value)))
    return _settle(doc, labelled or others)


def read_policy_number(doc: Document) -> Reading:
    hits, printed = [], {}
    for line in doc.lines:
        for m in re.finditer(r"\bPOLICY\s*(?:NO|NUMBER)\b[.:\s#]*([A-Z0-9][A-Z0-9/\-]{5,30})", line.text, re.I):
            if re.search(r"\d", m.group(1)):
                hits.append((_plain(m.group(1)), [line], line.clear(m.group(1))))
                printed.setdefault(hits[-1][0], m.group(1))
    reading = _settle(doc, hits)
    reading.shown = printed.get(reading.value, "")
    return reading


_MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]
_DATE = re.compile(r"\b(\d{1,2})(?:ST|ND|RD|TH)?[-/.\s]+(\d{1,2}|(?:" + "|".join(_MONTHS) + r")[A-Z]*)[-/.,\s]+(\d{4}|\d{2})\b", re.I)


def dates(text: str) -> List[datetime.date]:
    found = []
    for day, month, year in _DATE.findall(text):
        try:
            number = int(month) if month.isdigit() else _MONTHS.index(month[:3].upper()) + 1
            found.append(datetime.date(int(year) + (2000 if len(year) == 2 else 0), number, int(day)))
        except ValueError:
            continue
    return found


def read_loss_date(doc: Document) -> Reading:
    hits = []
    for line in doc.lines:
        m = re.search(r"\b(?:DATE\s*(?:&|AND)?\s*(?:TIME\s*)?OF\s*(?:LOSS|ACCIDENT|INCIDENT)|(?:LOSS|ACCIDENT)\s*DATE)\b", line.text, re.I)
        found = dates(line.text[m.end():]) if m else []
        if found:
            hits.append((found[0], [line], line.clear()))
    return _settle(doc, hits)


def read_periods(doc: Document) -> Tuple[List[Tuple[datetime.date, datetime.date]], List[Line]]:
    """Cover periods. Own-damage and third-party cover can have different ones."""
    periods, used = [], []
    for i, line in enumerate(doc.lines):
        if not re.search(r"\b(?:PERIOD|FROM|VALID|COVER)\b", line.text, re.I):
            continue
        span, found = [line], dates(line.text)
        if len(found) == 1 and i + 1 < len(doc.lines) and re.search(r"\b(?:TO|UPTO|EXPIR\w+|END\w*)\b", doc.lines[i + 1].text, re.I):
            span, found = [line, doc.lines[i + 1]], found + dates(doc.lines[i + 1].text)
        if len(found) == 2 and found[0] < found[1]:
            periods.append((found[0], found[1]))
            used += span
    return periods, used


# --- Comparing ----------------------------------------------------------------

def rupees(value: float) -> str:
    whole = f"{abs(value):.0f}"
    head, tail = whole[:-3], whole[-3:]
    groups = []
    while head:
        groups.insert(0, head[-2:])
        head = head[:-2]
    return "₹" + ",".join(groups + [tail])


def _show(value: Any) -> Optional[str]:
    if value is None:
        return None
    if isinstance(value, datetime.date):
        return f"{value.day} {_MONTHS[value.month - 1].title()} {value.year}"
    return rupees(value) if isinstance(value, float) else str(value)


def _side(doc: Document, reading: Reading) -> Dict[str, Any]:
    # An unclear figure is left to the quoted line, so a misread one is never shown as fact.
    value = (reading.shown or _show(reading.value)) if reading.state == "ok" else None
    return {"document": doc.kind, "value": value, "lines": [line.quote() for line in reading.lines]}


def _check(id: str, title: str, status: str, summary: str, *sides) -> Dict[str, Any]:
    return {"id": id, "title": title, "status": status, "summary": summary, "sides": [_side(d, r) for d, r in sides]}


def _gap(id: str, title: str, *sides) -> Optional[Dict[str, Any]]:
    """The answer when at least one document has nothing clear to compare."""
    missing = [NAMES[d.kind] for d, r in sides if r.state == "missing"]
    in_scan = [NAMES[d.kind] for d, r in sides if r.state == "missing" and d.scanned]
    if len(missing) == len(sides):
        return None
    unclear = next((r for _, r in sides if r.state == "unclear"), None)
    if in_scan:
        return _check(id, title, "unsure", f"We couldn’t find this in the scanned {' or '.join(in_scan)}. It may be there but hard to read.", *sides)
    if missing:
        return _check(id, title, "missing", f"We didn’t find this in the {' or the '.join(missing)}.", *sides)
    if unclear:
        return _check(id, title, "unsure", f"{unclear.why} Compare the lines yourself.", *sides)
    return None


_LOOKALIKE = str.maketrans("OQDILZSBG", "000112586")


def _compare_text(id: str, title: str, a: Tuple[Document, Reading], b: Tuple[Document, Reading], differs: str) -> Optional[Dict[str, Any]]:
    gap = _gap(id, title, a, b)
    if gap or a[1].state == "missing":
        return gap
    x, y = a[1].value, b[1].value
    if x == y:
        return _check(id, title, "agrees", "Both show the same.", a, b)
    if (a[0].scanned or b[0].scanned) and x.translate(_LOOKALIKE) == y.translate(_LOOKALIKE):
        return _check(id, title, "unsure", "They differ only by characters a scan often confuses, like O and 0.", a, b)
    if x.startswith(y) or y.startswith(x):
        return _check(id, title, "unsure", "One is a longer version of the other. It may be the same number with a suffix.", a, b)
    return _check(id, title, "differs", differs, a, b)


def _compare_money(id: str, title: str, a: Tuple[Document, Reading], b: Tuple[Document, Reading], advice: str) -> Optional[Dict[str, Any]]:
    gap = _gap(id, title, a, b)
    if gap or a[1].state == "missing":
        return gap
    x, y = a[1].value, b[1].value
    if abs(x - y) <= ROUNDING:
        return _check(id, title, "agrees", "Both show the same amount.", a, b)
    if (a[0].scanned or b[0].scanned) and any(abs(max(x, y) - min(x, y) * n) <= ROUNDING for n in (10, 100)):
        return _check(id, title, "unsure", "The digits match but the size doesn’t. The scan may have lost a dot or a zero.", a, b)
    return _check(id, title, "differs", f"{rupees(abs(x - y))} apart. {advice}", a, b)


def _excess(doc: Document) -> Reading:
    """Everything the owner has to bear: compulsory plus voluntary, or a single unnamed figure."""
    limits = (0, 99_999)
    compulsory = read_amount(doc, r"\bCOMPULSORY\s*(?:DEDUCTIBLE|EXCESS)", *limits)
    voluntary = read_amount(doc, r"\bVOLUNTARY\s*(?:DEDUCTIBLE|EXCESS)", *limits)
    if compulsory.state == "missing" and voluntary.state == "missing":
        return read_amount(doc, r"\b(?:POLICY\s*EXCESS|EXCESS|DEDUCTIBLES?)\b(?!\s+OF)", *limits)
    parts = [r for r in (compulsory, voluntary) if r.state != "missing"]
    lines = [line for r in parts for line in r.lines]
    unclear = next((r for r in parts if r.state == "unclear"), None)
    if unclear:
        return Reading("unclear", None, lines, unclear.why)
    return Reading("ok", float(sum(r.value for r in parts)), lines)


def _quote_total(doc: Document) -> Reading:
    value = document_total([line.text for line in doc.lines])
    if value is None:
        return Reading()
    for i, line in enumerate(doc.lines):
        if not any(re.search(p, line.text, re.I) for p in _TOTALS):
            continue
        if value in _figures(line.text):
            used = [line]
        elif i + 1 < len(doc.lines) and value in _figures(doc.lines[i + 1].text):
            used = [line, doc.lines[i + 1]]
        else:
            continue
        ok = used[-1].clear(f"{value:.0f}") and not _badly_grouped(used[-1].text, value)
        return Reading("ok" if ok else "unclear", value, used, "" if ok else SCAN)
    return Reading()


def _repair_total(quote: Document, letter: Document) -> Optional[Dict[str, Any]]:
    a = (quote, _quote_total(quote))
    b = (letter, read_amount(
        letter,
        r"\b(?:(?:REPAIRER\W?S?|WORKSHOP|GARAGE|DEALER)\s*)?ESTIMATED?\s*(?:REPAIR\s*)?(?:AMOUNT|LOSS|COST|TOTAL|VALUE)?\b|\bAMOUNT\s*CLAIMED\b|\bCLAIMED\s*AMOUNT\b|\b(?:BILL|INVOICE)\s*(?:AMOUNT|TOTAL)\b",
        500))
    check = _compare_money("repair_total", "Repair total", a, b, "Ask the insurer which quote or bill they used.")
    if check and check["status"] == "differs":
        gst = gst_total([line.text for line in quote.lines])
        if gst and abs(abs(a[1].value - b[1].value) - gst) <= ROUNDING:
            check.update(status="unsure", summary="The gap is exactly the GST on the quote, so one figure may be before GST.")
    return check


def _zero_dep(policy: Document, letter: Document) -> Optional[Dict[str, Any]]:
    title = "Zero-dep cover and depreciation"
    mentions = [i for i, line in enumerate(policy.lines) if _ZERO_DEP.search(line.text)]
    if not mentions:
        return None
    used = [policy.lines[i] for i in mentions[:3]]
    covered = zero_dep_cover("\n".join(line.text for line in policy.lines))
    if covered is None:
        cover = Reading("unclear", None, used, "The policy mentions zero-dep but doesn’t clearly say if you have it.")
    elif not all(line.clear() for line in used):
        cover = Reading("unclear", None, used, SCAN)
    else:
        cover = Reading("ok", "Yes" if covered else "No", used)

    lines = [line for line in letter.lines if re.search(r"\bDEP(?:RECIATION|RN|N)?\b", line.text, re.I) and not _ZERO_DEP.search(line.text)]
    cut = [(line, _figures(line.text[re.search(r"\bDEP(?:RECIATION|RN|N)?\b", line.text, re.I).end():])) for line in lines]
    cut = [(line, values[-1]) for line, values in cut if values]
    if not cut:
        deducted = Reading()
    else:
        line, value = next((c for c in cut if re.search(r"\bTOTAL\b", c[0].text, re.I)), max(cut, key=lambda c: c[1]))
        clear = line.clear(f"{value:.0f}") and not _badly_grouped(line.text, value)
        deducted = Reading("ok" if clear else "unclear", value, [line], "" if clear else SCAN)

    a, b = (policy, cover), (letter, deducted)
    gap = _gap("zero_dep", title, a, b)
    if gap:
        return gap
    if covered and deducted.value > 0:
        return _check("zero_dep", title, "differs",
                      f"Your policy lists zero-dep cover, but the letter takes off {rupees(deducted.value)} for depreciation. Ask why; the cover can have limits, such as the number of claims.", a, b)
    return _check("zero_dep", title, "agrees", "The letter’s depreciation fits your policy.", a, b)


def _cover_dates(policy: Document, letter: Document) -> Optional[Dict[str, Any]]:
    title = "Accident date and cover"
    loss = read_loss_date(letter)
    periods, lines = read_periods(policy)
    if not periods:
        cover = Reading()
    else:
        text = ", ".join(sorted({f"{_show(a)} to {_show(b)}" for a, b in periods}))
        clear = all(line.clear() for line in lines)
        cover = Reading("ok" if clear else "unclear", text, lines[:3], "" if clear else SCAN)
    a, b = (policy, cover), (letter, loss)
    if loss.state == "missing":
        return None  # many letters leave it out, and most readers already know it
    gap = _gap("cover_dates", title, a, b)
    if gap:
        return gap
    inside = [start <= loss.value <= end for start, end in periods]
    if all(inside):
        return _check("cover_dates", title, "agrees", "The accident date is inside the policy period.", a, b)
    if any(inside):
        return _check("cover_dates", title, "unsure", "The policy has more than one cover period, and the date is inside only some of them.", a, b)
    return _check("cover_dates", title, "differs", "The letter’s accident date is outside the policy period. Check that the letter names the right date and policy.", a, b)


# --- Repair items -------------------------------------------------------------

_SAME_WORD = [
    (r"\bHEAD\s*(?:LAMP|LIGHT)S?\b", "HEADLAMP"), (r"\bTAIL\s*(?:LAMP|LIGHT)S?\b", "TAILLAMP"), (r"\bFOG\s*(?:LAMP|LIGHT)S?\b", "FOGLAMP"),
    (r"\bWIND\s*(?:SCREEN|SHIELD)\b", "WINDSHIELD"), (r"\bHOOD\b", "BONNET"), (r"\b(?:LHS|LEFT)\b", "LH"), (r"\b(?:RHS|RIGHT)\b", "RH"),
    (r"\b(?:FR|FRT)\b", "FRONT"), (r"\b(?:RR|BACK)\b", "REAR"), (r"\bLABOR\b", "LABOUR"), (r"\bPAINTING\b", "PAINT"), (r"\bBUMPERS\b", "BUMPER"),
]
_FILLER = {"ASSEMBLY", "ASSY", "REPLACE", "REPLACED", "REPLACEMENT", "NEW", "THE", "AND", "CHARGES", "CHARGE", "COST", "PANEL", "PART", "WITH", "FOR",
           "NOT", "ALLOWED", "DISALLOWED", "PAYABLE", "REJECTED", "NIL", "GLASS", "INR", "QTY", "NOS"}
_OPPOSITES = [("LH", "RH"), ("FRONT", "REAR"), ("UPPER", "LOWER")]
_REFUSED = re.compile(r"\b(?:NOT\s+(?:ALLOWED|PAYABLE|ADMISSIBLE|APPROVED|COVERED)|DISALLOWED|INADMISSIBLE|REJECTED)\b", re.I)


def _name(text: str) -> frozenset:
    text = text.upper()
    for pattern, word in _SAME_WORD:
        text = re.sub(pattern, word, text)
    return frozenset(w for w in re.findall(r"[A-Z]{2,}", text) if w not in _FILLER and (len(w) > 2 or w in ("LH", "RH")))


def _same_item(a: frozenset, b: frozenset) -> bool:
    if not a or not b or any((x in a and y in b) or (y in a and x in b) for x, y in _OPPOSITES):
        return False
    return a <= b or b <= a


def _items(quote: Document, letter: Document) -> List[Dict[str, Any]]:
    parsed = DocumentExtractor().parse_estimate_document(quote.result).get("normalized_estimate", {})
    rows = []
    for item in parsed.get("line_items", []):
        name, cost = _name(item["part_name"]), item["estimated_cost"]
        line = next((l for l in quote.lines if l.page == item["source_page"] and cost in _figures(l.text) and name and name <= _name(l.text)), None)
        if line:
            rows.append((item["part_name"], name, cost, line))

    listed = [(l, _name(l.text)) for l in letter.lines
              if not any(re.search(rf"\b{w}\b", l.text, re.I) for w in SKIP_LINE_WORDS)
              and (_REFUSED.search(l.text) or any(v > 50 for v in _figures(l.text)))]
    matches = {i: [l for l, n in listed if _same_item(row[1], n)] for i, row in enumerate(rows)}
    itemised = sum(1 for m in matches.values() if m) >= 2  # one match could be chance; two make a list

    checks = []
    for i, (label, _, cost, line) in enumerate(rows):
        id, found = f"item_{i}", matches[i]
        a = (quote, Reading("ok", cost, [line]))
        if not found:
            if itemised:
                none = (letter, Reading())
                if letter.scanned:
                    checks.append(_check(id, label, "unsure", "We couldn’t find this item in the scanned letter. It may be there but unreadable.", a, none))
                else:
                    checks.append(_check(id, label, "differs", "This is on the quote, but we didn’t find it in the letter. Ask if it was left out.", a, none))
            continue
        shared = any(j != i and set(found) & set(m) for j, m in matches.items())
        if len(found) > 1 or shared:
            checks.append(_check(id, label, "unsure", "More than one line could be this item.", a, (letter, Reading("unclear", None, found[:3]))))
            continue
        there = found[0]
        values = [v for v in _figures(there.text) if v > 50]
        same = next((v for v in values if abs(v - cost) <= ROUNDING), None)
        b = (letter, Reading("ok", same if same is not None else (values[0] if values else None), [there]))
        if not (line.clear(f"{cost:.0f}") and all(there.clear(f"{v:.0f}") for v in values)):
            checks.append(_check(id, label, "unsure", f"{SCAN} Compare the lines yourself.", a, b))
        elif _REFUSED.search(there.text):
            checks.append(_check(id, label, "differs", "The letter says this item isn’t allowed. Ask for the reason in writing.", a, b))
        elif same is not None:
            checks.append(_check(id, label, "agrees", "The letter uses the quoted price.", a, b))
        elif values:
            checks.append(_check(id, label, "differs",
                                 f"The letter’s line doesn’t show the quoted {rupees(cost)}. Depreciation or GST can explain a gap, so ask how they got their figure.", a, b))
    return checks


_ORDER = {"differs": 0, "unsure": 1, "missing": 2, "agrees": 3}


def compare(documents: Dict[str, Document]) -> List[Dict[str, Any]]:
    """Every check the given documents allow, disagreements first."""
    policy, quote, letter = (documents.get(k) for k in ("policy", "quote", "settlement"))
    checks: List[Optional[Dict[str, Any]]] = []
    given = [d for d in (policy, quote, letter) if d]

    plates = [(d, read_plate(d)) for d in given]
    for n, other in enumerate(plates[1:]):
        checks.append(_compare_text(f"plate_{n}", f"Number plate: {NAMES[plates[0][0].kind]} and {NAMES[other[0].kind]}", plates[0], other, "These are different cars. Check that each document is yours."))
    if policy and letter:
        checks += [
            _compare_text("policy_number", "Policy number", (policy, read_policy_number(policy)), (letter, read_policy_number(letter)),
                          "The letter names another policy. Ask the insurer to correct it."),
            _cover_dates(policy, letter),
            _compare_money("idv", "IDV", *[(d, read_amount(d, r"\bIDV\b|\bINSURED\W*S?\s*DECLARED\s*VALUE\b\s*(?:\(IDV\))?", 10_000)) for d in (policy, letter)],
                           "The IDV caps what you can be paid."),
            _compare_money("excess", "Deductible (excess)", (policy, _excess(policy)), (letter, _excess(letter)),
                           "Ask the insurer why they used a different deductible from your policy."),
            _zero_dep(policy, letter),
        ]
    if quote and letter:
        checks.append(_repair_total(quote, letter))
        checks += _items(quote, letter)
    return sorted((c for c in checks if c), key=lambda c: _ORDER[c["status"]])
