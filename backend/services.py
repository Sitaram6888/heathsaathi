"""Prescription OCR via Gemini vision, government scheme catalogue, and OpenStreetMap facility lookup."""
import base64
import io
import math
import os
import uuid
from typing import List, Optional

import httpx
from PIL import Image
from pydantic import BaseModel, Field
from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent, TextDelta, StreamDone

try:
    from backend.triage import _extract_json, MODEL
except ModuleNotFoundError:
    from triage import _extract_json, MODEL


class Medicine(BaseModel):
    name: Optional[str] = None
    name_as_written: Optional[str] = None
    legible: bool = False
    confidence: float = Field(0, ge=0, le=1)
    dosage: Optional[str] = None
    frequency: Optional[str] = None
    timing: Optional[str] = None
    duration: Optional[str] = None
    notes: Optional[str] = None


class PrescriptionResult(BaseModel):
    is_prescription: bool = True
    overall_confidence: float = Field(0, ge=0, le=1)
    medicines: List[Medicine] = Field(default_factory=list)
    doctor_name: Optional[str] = None
    date: Optional[str] = None
    other_instructions: Optional[str] = None
    summary_hinglish: str = ""
    unclear_items: List[str] = Field(default_factory=list)


RX_PROMPT = """You are a careful prescription reader. Read this prescription image (it may be handwritten).
Strict rules:
- NEVER guess an illegible medicine name. If unsure, set name null, legible false, and copy what you can see into name_as_written (e.g. "Tab. Par...?").
- NEVER invent a dosage, frequency, timing or duration. Only report what is written; otherwise null.
- confidence = your honest 0-1 confidence that the name AND instructions were read correctly.
- Decode common abbreviations only when clearly written: OD=once daily, BD=twice daily, TDS=three times daily, HS=at bedtime, SOS=when needed, AC=before food, PC=after food, 1-0-1 = morning and night.
- summary_hinglish: 1-3 short simple Hinglish sentences describing only what is written, e.g. "Is prescription mein subah aur shaam ki medicine likhi hui hai." End with: "Koi bhi baat saaf na ho to apne pharmacist ya doctor se zaroor poochein."
- If the image is not a prescription, set is_prescription false and leave medicines empty.
Return ONLY JSON: {"is_prescription": bool, "overall_confidence": number, "medicines": [{"name": str|null, "name_as_written": str|null, "legible": bool, "confidence": number, "dosage": str|null, "frequency": str|null, "timing": str|null, "duration": str|null, "notes": str|null}], "doctor_name": str|null, "date": str|null, "other_instructions": str|null, "summary_hinglish": str, "unclear_items": [str]}"""


def prepare_image(data: bytes) -> str:
    img = Image.open(io.BytesIO(data))
    img = img.convert("RGB")
    img.thumbnail((1600, 1600))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return base64.b64encode(buf.getvalue()).decode()


async def scan_prescription(data: bytes) -> PrescriptionResult:
    chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=str(uuid.uuid4()),
                   system_message="You extract prescription details faithfully and never guess.").with_model(*MODEL)
    out = ""
    async for ev in chat.stream_message(UserMessage(text=RX_PROMPT, file_contents=[ImageContent(image_base64=prepare_image(data))])):
        if isinstance(ev, TextDelta):
            out += ev.content
        elif isinstance(ev, StreamDone):
            break
    result = PrescriptionResult.model_validate(_extract_json(out))
    for m in result.medicines:  # enforce: low confidence names are treated as unclear
        if m.confidence < 0.6 and m.name:
            m.name_as_written = m.name_as_written or m.name
            m.name, m.legible = None, False
    return result


SCHEMES = [
    {
        "id": "pmjay", "name": "Ayushman Bharat PM-JAY", "name_hi": "आयुष्मान भारत प्रधानमंत्री जन आरोग्य योजना",
        "benefit": "Health cover up to ₹5 lakh per family per year for secondary and tertiary hospitalisation at empanelled public and private hospitals.",
        "who": "Families identified from SECC 2011 deprivation criteria and state-expanded lists; all citizens aged 70+ under Ayushman Vay Vandana (announced 2024).",
        "documents": ["Aadhaar card", "Ration card / family ID", "Mobile number linked to Aadhaar"],
        "links": [
            {"label": "Check eligibility (official)", "url": "https://beneficiary.nha.gov.in/"},
            {"label": "Find empanelled hospitals", "url": "https://hospitals.pmjay.gov.in/"},
            {"label": "Official website", "url": "https://pmjay.gov.in/"},
        ],
        "helpline": "14555",
        "voice_hi": "Ayushman Bharat yojana mein paatra parivaar ko har saal paanch lakh rupaye tak ka muft ilaaj empanelled hospital mein milta hai. Apni paatrata official website ya 14555 helpline par zaroor jaanch karein.",
    },
    {
        "id": "janaushadhi", "name": "Pradhan Mantri Bhartiya Janaushadhi Pariyojana", "name_hi": "प्रधानमंत्री भारतीय जनऔषधि परियोजना",
        "benefit": "Quality generic medicines at Jan Aushadhi Kendras, typically much cheaper than branded equivalents.",
        "who": "Open to everyone. No eligibility check needed; a valid prescription is required for prescription medicines.",
        "documents": ["Doctor's prescription (for prescription medicines)"],
        "links": [
            {"label": "Locate a Kendra (official)", "url": "https://janaushadhi.gov.in/KendraDetails.aspx"},
            {"label": "Official website", "url": "https://janaushadhi.gov.in/"},
        ],
        "helpline": "1800-180-8080",
        "voice_hi": "Jan Aushadhi Kendra par sasti generic dawaiyan milti hain. Yeh sabke liye khula hai. Dawai badalne se pehle apne doctor ya pharmacist se poochein.",
    },
    {
        "id": "abha", "name": "ABHA – Ayushman Bharat Health Account", "name_hi": "आभा हेल्थ अकाउंट",
        "benefit": "A free 14-digit digital health ID to store and share your health records with consent under ABDM.",
        "who": "Any Indian resident can create one.",
        "documents": ["Aadhaar or driving licence", "Mobile number"],
        "links": [{"label": "Create ABHA (official)", "url": "https://abha.abdm.gov.in/"}],
        "helpline": "1800-11-4477",
        "voice_hi": "ABHA ek muft digital health ID hai jisse aap apne health records surakshit rakh sakte hain.",
    },
    {
        "id": "jsy", "name": "Janani Suraksha Yojana", "name_hi": "जननी सुरक्षा योजना",
        "benefit": "Cash assistance to promote institutional delivery for pregnant women.",
        "who": "Pregnant women, with focus on BPL / SC / ST families; criteria vary by state.",
        "documents": ["MCP / pregnancy card", "Aadhaar", "Bank account", "BPL / caste certificate where applicable"],
        "links": [{"label": "Official information (NHM)", "url": "https://nhm.gov.in/index1.php?lang=1&level=3&sublinkid=841&lid=309"}],
        "helpline": "104",
        "voice_hi": "Janani Suraksha Yojana garbhvati mahilaon ko hospital mein delivery ke liye aarthik madad deti hai. Apne ASHA karyakarta se sampark karein.",
    },
    {
        "id": "dialysis", "name": "PM National Dialysis Programme", "name_hi": "प्रधानमंत्री राष्ट्रीय डायलिसिस कार्यक्रम",
        "benefit": "Free dialysis services for BPL patients at district hospitals.",
        "who": "Patients needing dialysis; free for BPL card holders.",
        "documents": ["BPL card", "Doctor's referral", "Aadhaar"],
        "links": [{"label": "Official information (NHM)", "url": "https://nhm.gov.in/"}],
        "helpline": "104",
        "voice_hi": "Zila hospital mein BPL mareezon ke liye dialysis muft hai.",
    },
]


def preliminary_eligibility(age: int, ration_card: str, pregnant: bool, needs_dialysis: bool, has_pmjay_card: bool) -> list:
    out = []
    pm = "possible" if (ration_card in ("bpl", "aay") or age >= 70 or has_pmjay_card) else "unknown"
    reason = ("You already hold a PM-JAY card." if has_pmjay_card else
              "Citizens aged 70+ are covered under the 2024 expansion." if age >= 70 else
              "BPL/AAY families are often included in SECC-based lists." if pm == "possible" else
              "Eligibility depends on official SECC/state lists.")
    out.append({"scheme_id": "pmjay", "status": pm, "reason": reason})
    out.append({"scheme_id": "janaushadhi", "status": "open_to_all", "reason": "Open to everyone."})
    out.append({"scheme_id": "abha", "status": "open_to_all", "reason": "Any resident can create an ABHA."})
    if pregnant:
        out.append({"scheme_id": "jsy", "status": "possible", "reason": "You indicated a current pregnancy; criteria vary by state."})
    if needs_dialysis:
        out.append({"scheme_id": "dialysis", "status": "possible" if ration_card in ("bpl", "aay") else "unknown",
                    "reason": "Free for BPL patients at district hospitals."})
    return out


_facility_cache: dict = {}
NOMINATIM = "https://nominatim.openstreetmap.org/search"
QUERIES = {"hospital": ["hospital", "clinic"], "pharmacy": ["pharmacy"], "janaushadhi": ["jan aushadhi", "janaushadhi kendra"]}


def _dist(lat, lon, la, lo):
    return 6371 * 2 * math.asin(math.sqrt(math.sin(math.radians(la - lat) / 2) ** 2 + math.cos(math.radians(lat)) * math.cos(math.radians(la)) * math.sin(math.radians(lo - lon) / 2) ** 2))


async def nearby_facilities(lat: float, lon: float, kind: str, radius: int) -> list:
    key = (round(lat, 2), round(lon, 2), kind, radius)
    if key in _facility_cache:
        return _facility_cache[key]
    d = radius / 111000
    box = f"{lon - d},{lat + d},{lon + d},{lat - d}"
    seen, items = set(), []
    async with httpx.AsyncClient(timeout=20, headers={"User-Agent": "HealthSaathi/1.0 (preliminary health assistant)"}) as c:
        for q in QUERIES[kind]:
            r = await c.get(NOMINATIM, params={"q": q, "format": "jsonv2", "viewbox": box, "bounded": 1, "limit": 40, "extratags": 1, "addressdetails": 1})
            r.raise_for_status()
            for e in r.json():
                oid = f"{e['osm_type']}/{e['osm_id']}"
                if oid in seen:
                    continue
                seen.add(oid)
                la, lo = float(e["lat"]), float(e["lon"])
                tags, addr = e.get("extratags") or {}, e.get("address") or {}
                items.append({
                    "id": oid, "name": e.get("name") or e.get("display_name", "").split(",")[0] or "Unnamed facility",
                    "type": e.get("type"), "operator": tags.get("operator:type") or tags.get("operator"),
                    "emergency": tags.get("emergency"), "phone": tags.get("phone") or tags.get("contact:phone"),
                    "address": ", ".join(filter(None, [addr.get("road"), addr.get("suburb") or addr.get("neighbourhood"), addr.get("city") or addr.get("town") or addr.get("village")])),
                    "lat": la, "lon": lo, "distance_km": round(_dist(lat, lon, la, lo), 2),
                    "directions_url": f"https://www.google.com/maps/dir/?api=1&destination={la},{lo}",
                })
    items = sorted([i for i in items if i["distance_km"] * 1000 <= radius * 1.45], key=lambda x: x["distance_km"])[:30]
    _facility_cache[key] = items
    return items
