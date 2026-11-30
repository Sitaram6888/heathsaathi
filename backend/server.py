import asyncio
import hashlib
import json
import os
import logging
import tempfile
import time
import uuid
from contextlib import suppress
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

import requests
from cryptography.fernet import Fernet
from dotenv import load_dotenv
from fastapi import FastAPI, APIRouter, Depends, HTTPException, UploadFile, File, Form, Query
from fastapi.responses import Response, PlainTextResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from pymongo import ASCENDING, DESCENDING, IndexModel, ReturnDocument
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

try:
    from backend.clerk_auth import clerk_router, require_user
    from backend.triage import run_triage, RULESET_VERSION, PROMPT_VERSION, MODEL
    from backend.services import scan_prescription, SCHEMES, preliminary_eligibility, nearby_facilities
except ModuleNotFoundError:
    from clerk_auth import clerk_router, require_user
    from triage import run_triage, RULESET_VERSION, PROMPT_VERSION, MODEL
    from services import scan_prescription, SCHEMES, preliminary_eligibility, nearby_facilities

from emergentintegrations.llm.openai import OpenAISpeechToText, OpenAITextToSpeech

client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]
fernet = Fernet(os.environ['HEALTH_DATA_KEY'].encode())
logger = logging.getLogger("healthsaathi")
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')

INDEXES: dict[str, list[IndexModel]] = {
    "users": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True)],
    "profiles": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True)],
    "sessions": [IndexModel([("user_id", ASCENDING), ("updated_at", DESCENDING)], name="user_updated"),
                 IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "messages": [IndexModel([("session_id", ASCENDING), ("created_at", ASCENDING)], name="session_created")],
    "prescriptions": [IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created")],
    "reminders": [IndexModel([("user_id", ASCENDING)], name="user_id")],
    "metrics": [IndexModel([("ts", DESCENDING)], name="ts_desc"), IndexModel([("kind", ASCENDING)], name="kind")],
    "safety_events": [IndexModel([("ts", DESCENDING)], name="ts_desc")],
    "feedback": [IndexModel([("ts", DESCENDING)], name="ts_desc")],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


app = FastAPI(title="HealthSaathi API")
api = APIRouter(prefix="/api")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def anon(uid: str) -> str:
    return hashlib.sha256(uid.encode()).hexdigest()[:10]


def enc(value) -> str:
    return fernet.encrypt(json.dumps(value).encode()).decode()


def dec(token: Optional[str], default):
    if not token:
        return default
    return json.loads(fernet.decrypt(token.encode()).decode())


async def metric(kind: str, ms: float, ok: bool, **extra):
    await db.metrics.insert_one({"kind": kind, "ms": round(ms), "ok": ok, "ts": now_iso(), **extra})


# ---------- Roles (Clerk identity, roles in our DB) ----------
ROLES = ["admin", "member"]
DEFAULT_ROLE = "member"
RETIRED_ROLES: dict = {}
RANK = {r: len(ROLES) - i for i, r in enumerate(ROLES)}
ENV = "live" if os.environ.get("CLERK_PUBLISHABLE_KEY", "").startswith("pk_live_") else "preview"
IN_ENV = {"env": {"$in": [ENV, None]}}


def effective_role(role) -> str:
    role = RETIRED_ROLES.get(role, role)
    return role if role in ROLES else DEFAULT_ROLE


def _is_admin_email(user_id: str) -> bool:
    admins = {e.strip().lower() for e in os.environ.get("ADMIN_EMAIL", "").split(",") if e.strip()}
    if not admins:
        return False
    r = requests.get(f"https://api.clerk.com/v1/users/{user_id}", timeout=10,
                     headers={"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "emergent-app"})
    r.raise_for_status()
    return any(e["email_address"].lower() in admins and (e.get("verification") or {}).get("status") == "verified"
               for e in r.json()["email_addresses"])


async def current_member(user: dict = Depends(require_user)) -> dict:
    uid = user["user_id"]
    member = await db.users.find_one({"user_id": uid}, {"_id": 0})
    if member is None or not member.get("role"):
        role = "admin" if _is_admin_email(uid) else DEFAULT_ROLE
        await db.users.update_one({"user_id": uid, "role": {"$in": [None, ""]}}, {"$set": {"role": role}})
        member = await db.users.find_one_and_update(
            {"user_id": uid}, {"$setOnInsert": {"user_id": uid, "role": role, "created_at": now_iso()}},
            upsert=True, projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    if member.get("env") != ENV:
        await db.users.update_one({"user_id": uid}, {"$set": {"env": ENV}})
    return {**member, "env": ENV, "role": effective_role(member["role"])}


def require_role(*roles: str):
    async def check(member: dict = Depends(current_member)) -> dict:
        if member["role"] not in roles:
            raise HTTPException(status_code=403, detail="Not allowed")
        return member
    return check


@app.on_event("startup")
async def startup():
    app.state.index_task = asyncio.create_task(ensure_indexes())
    for old, new in RETIRED_ROLES.items():
        await db.users.update_many({"role": old}, {"$set": {"role": new}})
    if await db.content_versions.count_documents({}) == 0:
        await db.content_versions.insert_many([
            {"id": str(uuid.uuid4()), "title": "Red-flag emergency rule set", "version": RULESET_VERSION, "status": "pending_clinical_review",
             "source": "Common emergency warning signs (WHO / MoHFW first-aid guidance)", "notes": "Deterministic patterns in Hindi, Hinglish & English. Over-triage by design.", "created_at": now_iso()},
            {"id": str(uuid.uuid4()), "title": "Triage conversation prompt", "version": PROMPT_VERSION, "status": "pending_clinical_review",
             "source": "Internal", "notes": f"Model: {MODEL[1]}. One question at a time, 4-level triage.", "created_at": now_iso()},
            {"id": str(uuid.uuid4()), "title": "Government scheme catalogue", "version": "schemes-1.0.0", "status": "active",
             "source": "pmjay.gov.in, janaushadhi.gov.in, abha.abdm.gov.in, nhm.gov.in", "notes": "Static catalogue linking to official portals.", "created_at": now_iso()},
        ])


@app.on_event("shutdown")
async def shutdown():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()


# ---------- Health & me ----------
@api.get("/health")
async def health():
    t0 = time.perf_counter()
    await db.command("ping")
    return {"status": "ok", "db_ms": round((time.perf_counter() - t0) * 1000), "ruleset": RULESET_VERSION}


@api.get("/me")
async def me(member: dict = Depends(current_member)):
    return {"user_id": member["user_id"], "role": member["role"]}


# ---------- Profile ----------
class Consent(BaseModel):
    store_history: bool = True
    voice_processing: bool = True
    whatsapp: bool = False
    analytics: bool = True


class ProfileIn(BaseModel):
    name: str = ""
    age: Optional[int] = Field(None, ge=0, le=120)
    gender: str = ""
    preferred_language: str = "hinglish"
    blood_group: str = ""
    emergency_contact_name: str = ""
    emergency_contact_phone: str = ""
    allergies: List[str] = Field(default_factory=list)
    medical_history: List[str] = Field(default_factory=list)
    current_medications: List[str] = Field(default_factory=list)
    consent: Consent = Field(default_factory=Consent)


SENSITIVE = ["emergency_contact_name", "emergency_contact_phone", "allergies", "medical_history", "current_medications", "blood_group"]


async def load_profile(uid: str) -> dict:
    doc = await db.profiles.find_one({"user_id": uid}, {"_id": 0}) or {}
    out = ProfileIn().model_dump()
    for k in ["name", "age", "gender", "preferred_language", "consent"]:
        if k in doc:
            out[k] = doc[k]
    for k in SENSITIVE:
        out[k] = dec(doc.get(f"enc_{k}"), out[k])
    out["exists"] = bool(doc)
    return out


@api.get("/profile")
async def get_profile(member: dict = Depends(current_member)):
    return await load_profile(member["user_id"])


@api.put("/profile")
async def put_profile(body: ProfileIn, member: dict = Depends(current_member)):
    data = body.model_dump()
    doc = {"user_id": member["user_id"], "updated_at": now_iso(),
           **{k: data[k] for k in ["name", "age", "gender", "preferred_language", "consent"]},
           **{f"enc_{k}": enc(data[k]) for k in SENSITIVE}}
    await db.profiles.update_one({"user_id": member["user_id"]}, {"$set": doc}, upsert=True)
    return await load_profile(member["user_id"])


@api.delete("/profile/data")
async def delete_data(member: dict = Depends(current_member)):
    uid = member["user_id"]
    sids = [s["id"] async for s in db.sessions.find({"user_id": uid}, {"id": 1})]
    await db.messages.delete_many({"session_id": {"$in": sids}})
    for col in ["sessions", "prescriptions", "reminders", "profiles"]:
        await db[col].delete_many({"user_id": uid})
    return {"deleted": True}


@api.get("/profile/summary", response_class=PlainTextResponse)
async def summary(member: dict = Depends(current_member)):
    uid = member["user_id"]
    p = await load_profile(uid)
    sessions = await db.sessions.find({"user_id": uid}, {"_id": 0}).sort("updated_at", -1).to_list(20)
    rx = await db.prescriptions.find({"user_id": uid}, {"_id": 0}).sort("created_at", -1).to_list(10)
    rem = await db.reminders.find({"user_id": uid}, {"_id": 0}).to_list(50)
    lines = ["HEALTHSAATHI — PERSONAL HEALTH SUMMARY", f"Generated: {now_iso()}",
             "This is a personal record, not a medical diagnosis.", "",
             f"Name: {p['name']}", f"Age: {p['age'] or '-'}", f"Gender: {p['gender'] or '-'}", f"Blood group: {p['blood_group'] or '-'}",
             f"Emergency contact: {p['emergency_contact_name']} {p['emergency_contact_phone']}",
             f"Allergies: {', '.join(p['allergies']) or 'None recorded'}",
             f"Medical history: {', '.join(p['medical_history']) or 'None recorded'}",
             f"Current medications: {', '.join(p['current_medications']) or 'None recorded'}", "", "RECENT CONSULTATIONS (AI triage, preliminary)"]
    lines += [f"- {s['updated_at'][:10]} | {s.get('last_triage') or 'in progress'} | {s.get('summary') or s.get('title')}" for s in sessions] or ["- None"]
    lines += ["", "SCANNED PRESCRIPTIONS"]
    for r in rx:
        meds = ", ".join((m.get("name") or f"[unclear: {m.get('name_as_written') or '?'}]") for m in r["result"]["medicines"])
        lines.append(f"- {r['created_at'][:10]}: {meds or 'no medicines read'}")
    lines += ["", "REMINDERS"] + ([f"- {r['medicine']} at {', '.join(r['times'])}" for r in rem] or ["- None"])
    return PlainTextResponse("\n".join(lines), headers={"Content-Disposition": "attachment; filename=healthsaathi-summary.txt"})


# ---------- Triage chat ----------
class ChatIn(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    language: str = "hinglish"
    session_id: Optional[str] = None
    channel: str = "app"


def profile_context(p: dict) -> str:
    bits = []
    if p.get("age"):
        bits.append(f"age {p['age']}")
    if p.get("gender"):
        bits.append(p["gender"])
    for k in ["allergies", "medical_history", "current_medications"]:
        if p.get(k):
            bits.append(f"{k}: {', '.join(p[k])}")
    return "; ".join(bits)


@api.post("/chat/message")
async def chat_message(body: ChatIn, member: dict = Depends(current_member)):
    uid = member["user_id"]
    profile = await load_profile(uid)
    store = profile["consent"]["store_history"]
    session = None
    if body.session_id:
        session = await db.sessions.find_one({"id": body.session_id, "user_id": uid}, {"_id": 0})
        if not session:
            raise HTTPException(404, "Session not found")
    history = []
    if session:
        history = await db.messages.find({"session_id": session["id"]}, {"_id": 0, "role": 1, "text": 1}).sort("created_at", 1).to_list(50)
    t0 = time.perf_counter()
    result, source = await run_triage(body.text, body.language, history, profile_context(profile))
    ms = (time.perf_counter() - t0) * 1000
    await metric("triage", ms, source != "fallback", source=source, language=body.language, channel=body.channel,
                 level=result.state_data.triage_level)
    sd = result.state_data
    if sd.is_emergency:
        await db.safety_events.insert_one({"id": str(uuid.uuid4()), "ts": now_iso(), "user": anon(uid), "source": source,
                                           "flags": sd.red_flags, "ruleset": RULESET_VERSION, "channel": body.channel,
                                           "review_status": "pending"})
    sid = session["id"] if session else str(uuid.uuid4())
    if store:
        if not session:
            await db.sessions.insert_one({"id": sid, "user_id": uid, "title": body.text[:60], "language": body.language,
                                          "channel": body.channel, "created_at": now_iso(), "updated_at": now_iso()})
        await db.messages.insert_many([
            {"session_id": sid, "role": "user", "text": body.text, "created_at": now_iso()},
            {"session_id": sid, "role": "assistant", "text": result.voice_response.text, "structured": result.model_dump(),
             "created_at": now_iso()},
        ])
        upd = {"updated_at": now_iso()}
        if sd.triage_level != "pending":
            upd.update(last_triage=sd.triage_level, summary=sd.symptom_summary)
        await db.sessions.update_one({"id": sid}, {"$set": upd})
    return {"session_id": sid, "response": result.model_dump(), "source": source, "latency_ms": round(ms), "stored": store}


@api.get("/chat/sessions")
async def list_sessions(member: dict = Depends(current_member), limit: int = Query(20, le=100)):
    return await db.sessions.find({"user_id": member["user_id"]}, {"_id": 0}).sort("updated_at", -1).to_list(limit)


@api.get("/chat/sessions/{sid}")
async def get_session(sid: str, member: dict = Depends(current_member)):
    s = await db.sessions.find_one({"id": sid, "user_id": member["user_id"]}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Not found")
    s["messages"] = await db.messages.find({"session_id": sid}, {"_id": 0}).sort("created_at", 1).to_list(200)
    return s


@api.delete("/chat/sessions/{sid}")
async def delete_session(sid: str, member: dict = Depends(current_member)):
    if (await db.sessions.delete_one({"id": sid, "user_id": member["user_id"]})).deleted_count == 0:
        raise HTTPException(404, "Not found")
    await db.messages.delete_many({"session_id": sid})
    return {"deleted": True}


class FeedbackIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field("", max_length=1000)
    context: str = "assistant"


@api.post("/feedback")
async def feedback(body: FeedbackIn, member: dict = Depends(current_member)):
    await db.feedback.insert_one({"id": str(uuid.uuid4()), "ts": now_iso(), "user": anon(member["user_id"]), **body.model_dump(), "status": "new"})
    return {"ok": True}


# ---------- Voice ----------
LANG_CODES = {"hindi": "hi", "hinglish": "hi", "bhojpuri": "hi", "haryanvi": "hi", "rajasthani": "hi", "english": "en"}
STT_HINT = ("Hindi aur Hinglish medical baatcheet. Sar ghum raha hai. Pet kharab hai. Chaati mein jalan hai. "
            "Saans lene mein dikkat hai. Sugar badh gaya hai. Bukhar aur badan dard hai. BP, ulti, dast, khansi.")


def detect_mix(text: str) -> str:
    dev = sum(1 for ch in text if '\u0900' <= ch <= '\u097f')
    lat = sum(1 for ch in text if ch.isascii() and ch.isalpha())
    if dev and lat:
        return "code_switched"
    return "devanagari" if dev else "latin"


@api.post("/voice/transcribe")
async def transcribe(audio: UploadFile = File(...), language: str = Form("hinglish"), member: dict = Depends(current_member)):
    data = await audio.read()
    if len(data) > 24 * 1024 * 1024:
        raise HTTPException(413, "Audio too large")
    if len(data) < 1200:
        raise HTTPException(400, "Recording too short")
    suffix = ".mp4" if "mp4" in (audio.content_type or "") else ".webm"
    t0 = time.perf_counter()
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix) as tmp:
            tmp.write(data)
            tmp.flush()
            with open(tmp.name, "rb") as f:
                stt = OpenAISpeechToText(api_key=os.environ["EMERGENT_LLM_KEY"])
                res = await stt.transcribe(file=f, model="whisper-1", response_format="json",
                                           language=LANG_CODES.get(language, "hi"), prompt=STT_HINT)
        text = (res.text or "").strip()
        await metric("stt", (time.perf_counter() - t0) * 1000, True, language=language)
        return {"text": text, "script": detect_mix(text)}
    except Exception as e:
        await metric("stt", (time.perf_counter() - t0) * 1000, False, error=str(e)[:200])
        raise HTTPException(502, "Transcription failed. Please try again or type your message.")


class TTSIn(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    speed: float = Field(1.0, ge=0.5, le=1.5)


@api.post("/voice/tts")
async def tts(body: TTSIn, member: dict = Depends(current_member)):
    t0 = time.perf_counter()
    try:
        audio = await OpenAITextToSpeech(api_key=os.environ["EMERGENT_LLM_KEY"]).generate_speech(
            text=body.text, model="tts-1", voice="coral", speed=body.speed)
        await metric("tts", (time.perf_counter() - t0) * 1000, True)
        return Response(content=audio, media_type="audio/mpeg")
    except Exception as e:
        await metric("tts", (time.perf_counter() - t0) * 1000, False, error=str(e)[:200])
        raise HTTPException(502, "Voice generation failed")


# ---------- Prescriptions ----------
@api.post("/prescriptions/scan")
async def scan(image: UploadFile = File(...), member: dict = Depends(current_member)):
    if image.content_type not in ("image/jpeg", "image/png", "image/webp"):
        raise HTTPException(400, "Please upload a JPG, PNG or WEBP photo")
    data = await image.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(413, "Image too large (max 10 MB)")
    t0 = time.perf_counter()
    try:
        result = await scan_prescription(data)
    except Exception as e:
        await metric("ocr", (time.perf_counter() - t0) * 1000, False, error=str(e)[:200])
        raise HTTPException(502, "Could not read this image. Try a clearer, well-lit photo.")
    await metric("ocr", (time.perf_counter() - t0) * 1000, True)
    doc = {"id": str(uuid.uuid4()), "user_id": member["user_id"], "created_at": now_iso(), "result": result.model_dump()}
    await db.prescriptions.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/prescriptions")
async def list_rx(member: dict = Depends(current_member)):
    return await db.prescriptions.find({"user_id": member["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(50)


@api.delete("/prescriptions/{rid}")
async def delete_rx(rid: str, member: dict = Depends(current_member)):
    if (await db.prescriptions.delete_one({"id": rid, "user_id": member["user_id"]})).deleted_count == 0:
        raise HTTPException(404, "Not found")
    return {"deleted": True}


# ---------- Reminders ----------
class ReminderIn(BaseModel):
    medicine: str = Field(min_length=1, max_length=120)
    times: List[str] = Field(min_length=1)
    note: str = ""
    active: bool = True


@api.get("/reminders")
async def list_reminders(member: dict = Depends(current_member)):
    return await db.reminders.find({"user_id": member["user_id"]}, {"_id": 0}).to_list(100)


@api.post("/reminders")
async def add_reminder(body: ReminderIn, member: dict = Depends(current_member)):
    doc = {"id": str(uuid.uuid4()), "user_id": member["user_id"], "created_at": now_iso(), **body.model_dump()}
    await db.reminders.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.put("/reminders/{rid}")
async def update_reminder(rid: str, body: ReminderIn, member: dict = Depends(current_member)):
    r = await db.reminders.find_one_and_update({"id": rid, "user_id": member["user_id"]}, {"$set": body.model_dump()},
                                               projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    if not r:
        raise HTTPException(404, "Not found")
    return r


@api.delete("/reminders/{rid}")
async def delete_reminder(rid: str, member: dict = Depends(current_member)):
    if (await db.reminders.delete_one({"id": rid, "user_id": member["user_id"]})).deleted_count == 0:
        raise HTTPException(404, "Not found")
    return {"deleted": True}


# ---------- Schemes & facilities ----------
@api.get("/schemes")
async def schemes():
    return {"schemes": SCHEMES, "disclaimer": "Information summarised from official government portals. Eligibility shown here is preliminary only — verify on the official portal or helpline."}


class EligibilityIn(BaseModel):
    age: int = Field(ge=0, le=120)
    ration_card: str = "none"
    pregnant: bool = False
    needs_dialysis: bool = False
    has_pmjay_card: bool = False


@api.post("/schemes/eligibility")
async def eligibility(body: EligibilityIn):
    return {"results": preliminary_eligibility(**body.model_dump()), "verified": False,
            "notice": "PRELIMINARY ONLY. HealthSaathi cannot verify eligibility. Confirm at beneficiary.nha.gov.in or call 14555."}


@api.get("/facilities/nearby")
async def facilities(lat: float, lon: float, kind: str = Query("hospital", pattern="^(hospital|pharmacy|janaushadhi)$"),
                     radius: int = Query(5000, ge=500, le=25000)):
    t0 = time.perf_counter()
    try:
        items = await nearby_facilities(lat, lon, kind, radius)
        await metric("facilities", (time.perf_counter() - t0) * 1000, True)
        return {"items": items, "source": "OpenStreetMap contributors (Nominatim)",
                "notice": "Listings come from OpenStreetMap. Bed availability, timings and PM-JAY empanelment are NOT verified — call before visiting."}
    except Exception as e:
        await metric("facilities", (time.perf_counter() - t0) * 1000, False, error=str(e)[:200])
        raise HTTPException(502, "Map service is busy. Please try again in a moment.")


# ---------- WhatsApp (DEMO simulator — no real WhatsApp messages) ----------
@api.post("/whatsapp/demo/message")
async def whatsapp_demo(body: ChatIn, member: dict = Depends(current_member)):
    body.channel = "whatsapp_demo"
    out = await chat_message(body, member)
    r = out["response"]
    sd = r["state_data"]
    lines = [r["voice_response"]["text"]]
    if sd["is_emergency"]:
        lines = ["🚨 *EMERGENCY*", r["voice_response"]["text"], "📞 Call *112* now."]
    elif sd["triage_level"] != "pending":
        lines += [f"*Triage:* {sd['triage_level'].upper()}", f"*Summary:* {sd['symptom_summary']}", f"*Guidance:* {sd['home_guidance_text']}"]
    return {**out, "whatsapp_text": "\n".join(lines), "demo": True}


# ---------- Admin (aggregated, de-identified) ----------
@api.get("/admin/analytics")
async def analytics(admin: dict = Depends(require_role("admin"))):
    async def group(coll, field, match=None):
        pipe = ([{"$match": match}] if match else []) + [{"$group": {"_id": f"${field}", "n": {"$sum": 1}}}]
        return {str(d["_id"]): d["n"] async for d in db[coll].aggregate(pipe)}

    lat = {d["_id"]: {"avg": round(d["avg"] or 0), "n": d["n"], "errors": d["errors"]} async for d in db.metrics.aggregate([
        {"$group": {"_id": "$kind", "avg": {"$avg": "$ms"}, "n": {"$sum": 1}, "errors": {"$sum": {"$cond": ["$ok", 0, 1]}}}}])}
    errors = await db.metrics.find({"ok": False}, {"_id": 0, "kind": 1, "ts": 1, "error": 1}).sort("ts", -1).to_list(15)
    return {
        "users": await db.users.count_documents(IN_ENV),
        "sessions": await db.sessions.count_documents({}),
        "messages": await db.messages.count_documents({}),
        "voice": {"transcriptions": lat.get("stt", {}).get("n", 0), "tts": lat.get("tts", {}).get("n", 0)},
        "languages": await group("metrics", "language", {"kind": "triage"}),
        "triage_levels": await group("metrics", "level", {"kind": "triage"}),
        "channels": await group("metrics", "channel", {"kind": "triage"}),
        "latency": lat,
        "errors": errors,
        "safety_events": await db.safety_events.find({}, {"_id": 0}).sort("ts", -1).to_list(20),
        "feedback": await db.feedback.find({}, {"_id": 0}).sort("ts", -1).to_list(30),
        "content_versions": await db.content_versions.find({}, {"_id": 0}).sort("created_at", -1).to_list(50),
    }


class ReviewIn(BaseModel):
    status: str = Field(pattern="^(pending|reviewed|escalated|new|resolved)$")


@api.patch("/admin/safety/{eid}")
async def review_safety(eid: str, body: ReviewIn, admin: dict = Depends(require_role("admin"))):
    if (await db.safety_events.update_one({"id": eid}, {"$set": {"review_status": body.status, "reviewed_at": now_iso()}})).matched_count == 0:
        raise HTTPException(404, "Not found")
    return {"ok": True}


@api.patch("/admin/feedback/{fid}")
async def review_feedback(fid: str, body: ReviewIn, admin: dict = Depends(require_role("admin"))):
    if (await db.feedback.update_one({"id": fid}, {"$set": {"status": body.status}})).matched_count == 0:
        raise HTTPException(404, "Not found")
    return {"ok": True}


class ContentIn(BaseModel):
    title: str = Field(min_length=1)
    version: str = Field(min_length=1)
    source: str = ""
    notes: str = ""
    status: str = Field("draft", pattern="^(draft|pending_clinical_review|active|retired)$")


@api.post("/admin/content-versions")
async def add_content(body: ContentIn, admin: dict = Depends(require_role("admin"))):
    doc = {"id": str(uuid.uuid4()), "created_at": now_iso(), **body.model_dump()}
    await db.content_versions.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/users")
async def list_users(admin: dict = Depends(require_role("admin"))):
    people = await db.users.find(IN_ENV, {"_id": 0}).to_list(1000)
    return {"roles": [r for r in ROLES if RANK[r] <= RANK[admin["role"]]],
            "users": [{"user_id": p["user_id"], "anon_id": anon(p["user_id"]), "created_at": p.get("created_at"),
                       "role": effective_role(p.get("role"))} for p in people]}


class RoleIn(BaseModel):
    role: str


@api.patch("/users/{user_id}/role")
async def set_role(user_id: str, body: RoleIn, admin: dict = Depends(require_role("admin"))):
    if body.role not in ROLES or RANK[body.role] > RANK[admin["role"]]:
        raise HTTPException(status_code=403, detail="Not allowed")
    target = await db.users.find_one({"user_id": user_id, **IN_ENV}, {"_id": 0})
    if target is None:
        raise HTTPException(status_code=404, detail="Not found")
    if (effective_role(target.get("role")) == "admin" and body.role != "admin"
            and await db.users.count_documents({"role": "admin", **IN_ENV}) <= 1):
        raise HTTPException(status_code=409, detail="Keep at least one admin")
    await db.users.update_one({"user_id": user_id}, {"$set": {"role": body.role}})
    return {"user_id": user_id, "role": body.role}


app.include_router(api)
app.include_router(clerk_router)
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
                   allow_methods=["*"], allow_headers=["*"])
