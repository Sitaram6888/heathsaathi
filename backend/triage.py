"""Triage engine: deterministic red-flag rules first, then LLM orchestration with strict schema validation."""
import json
import os
import re
import uuid
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, ValidationError
from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone

RULESET_VERSION = "redflag-rules-1.0.0"
PROMPT_VERSION = "triage-prompt-1.0.0"
MODEL = ("gemini", "gemini-3-flash-preview")


class StateData(BaseModel):
    is_emergency: bool
    triage_level: Literal["emergency", "urgent", "routine", "guidance", "pending"]
    symptom_summary: str = ""
    home_guidance_text: str = ""
    doctor_consultation: bool = False
    dosage_schedule_reminder: List[str] = Field(default_factory=list)
    government_aid_matches: List[str] = Field(default_factory=list)
    emergency_actions: List[str] = Field(default_factory=list)
    follow_up_question: Optional[str] = None
    red_flags: List[str] = Field(default_factory=list)


class VoiceResponse(BaseModel):
    language: str
    text: str


class UiState(BaseModel):
    screen: Literal["symptom_assessment", "triage_result", "emergency", "general"]
    priority: Literal["normal", "high", "critical"]
    card_type: Literal["health_guidance", "triage_result", "emergency_alert", "question"]


class TriageResponse(BaseModel):
    state_data: StateData
    voice_response: VoiceResponse
    ui_state: UiState


# (category, patterns) — romanised Hindi, Devanagari and English. Over-triage is intentional.
RED_FLAGS = [
    ("chest_pain", r"chest\s*(pain|pressure|tight)|(seene|sine|chaati|chhati|chati|chaati)\s*(me|mein|main)?\s*(dard|dabav|dabaav|bharipan|bhaari)|सीने\s*में\s*दर्द|छाती\s*में\s*दर्द|सीने\s*में\s*दबाव"),
    ("breathing", r"can'?t\s*breathe|cannot\s*breathe|difficulty\s*breathing|short(ness)?\s*of\s*breath|not\s*breathing|saa?ns\s*(nahi|nahin|nhi)|saa?ns\s*lene\s*(me|mein|main)\s*(bahut\s*)?(dikkat|takleef|pareshani)|saa?ns\s*phool|दम\s*घुट|सांस\s*(नहीं|लेने\s*में)"),
    ("unconscious", r"unconscious|not\s*responding|passed\s*out|faint(ed)?|behosh|hosh\s*(nahi|nahin|me nahi)|बेहोश"),
    ("stroke", r"stroke|face\s*droop|slurred\s*speech|paraly|lakwa|laqwa|muh\s*(tedha|terha)|ek\s*(taraf|side)\s*(kamzori|sunn)|bolne\s*(me|mein)\s*(dikkat|takleef)|लकवा|मुंह\s*टेढ़ा"),
    ("bleeding", r"(heavy|severe|uncontrolled|lot\s*of)\s*bleeding|bleeding\s*(won'?t|not)\s*stop|bahut\s*khoon|khoon\s*(nahi|nahin)\s*ruk|khoon\s*beh|खून\s*नहीं\s*रुक|बहुत\s*खून"),
    ("seizure", r"seizure|convulsion|\bfits?\b|mirgi|daura\s*(pad|aa)|jhatke|दौरा|मिर्गी"),
    ("anaphylaxis", r"anaphyla|severe\s*allerg|throat\s*(swell|closing)|gala\s*(sooj|band)|hoth\s*(sooj|par\s*sujan)|chehra\s*sooj|face\s*swell|गला\s*सूज"),
    ("self_harm", r"suicid|kill\s*myself|khud\s*ko\s*(maar|khatam)|khudkushi|marna\s*chaht|आत्महत्या"),
]

EMERGENCY_TEXT = {
    "hinglish": "Yeh emergency ho sakti hai. Kripya abhi emergency medical help lein. India mein 112 par call karein. AI response ka intezar na karein.",
    "hindi": "यह इमरजेंसी हो सकती है। कृपया अभी इमरजेंसी मेडिकल मदद लें। भारत में 112 पर कॉल करें। AI जवाब का इंतज़ार न करें।",
    "english": "This may be an emergency. Please get emergency medical help now. In India, call 112. Do not wait for an AI response.",
}

FIRST_STEPS = {
    "chest_pain": "Mareez ko baitha dein, aaram karayein, tight kapde dheele karein. Khud gaadi chala kar na jaayein.",
    "breathing": "Mareez ko seedha baithayein, khuli hawa aane dein. Inhaler ho to doctor ke bataye anusaar use karein.",
    "unconscious": "Saans check karein. Saans chal rahi ho to karwat (recovery position) mein litayein. Muh mein kuch na daalein.",
    "stroke": "Samay note karein jab lakshan shuru hue. Kuch khilayein-pilayein nahi. Turant hospital le jaayein.",
    "bleeding": "Saaf kapde se ghaav par zor se dabaav dein aur dabaye rakhein. Ghaav ko dil se upar rakhein.",
    "seizure": "Aas-paas ki cheezein hata dein, sir ke neeche kuch naram rakhein. Muh mein kuch na daalein, pakad kar na rokein.",
    "anaphylaxis": "Agar doctor ne adrenaline pen diya hai to use karein. Mareez ko baitha ya lita kar rakhein.",
    "self_harm": "Aap akele nahi hain. Kisi bharosemand vyakti ke saath rahein. Tele-MANAS helpline 14416 par bhi baat kar sakte hain.",
}


def detect_red_flags(text: str) -> List[str]:
    t = text.lower()
    return [name for name, pat in RED_FLAGS if re.search(pat, t)]


def emergency_response(flags: List[str], language: str) -> TriageResponse:
    lang = language if language in EMERGENCY_TEXT else "hinglish"
    actions = ["Call 112 now", "Call 108 for ambulance"] + [FIRST_STEPS[f] for f in flags if f in FIRST_STEPS]
    if "self_harm" in flags:
        actions.insert(2, "Call Tele-MANAS 14416")
    return TriageResponse(
        state_data=StateData(
            is_emergency=True, triage_level="emergency",
            symptom_summary="Possible emergency warning sign detected: " + ", ".join(flags),
            home_guidance_text="Do not wait. Get emergency medical help immediately.",
            doctor_consultation=True, emergency_actions=actions, red_flags=flags,
        ),
        voice_response=VoiceResponse(language=lang, text=EMERGENCY_TEXT[lang]),
        ui_state=UiState(screen="emergency", priority="critical", card_type="emergency_alert"),
    )


SYSTEM_PROMPT = """You are HealthSaathi, a warm, careful preliminary health-triage assistant for people in India's small towns and villages. You are NOT a doctor and never give a confirmed diagnosis.

Language: reply in the user's language ({language}). For Hinglish use simple Roman-script Hindi with common English words. For Hindi use Devanagari. Understand colloquial phrases and dialects (Bhojpuri, Haryanvi, Rajasthani), e.g. "sar ghum raha hai" = dizziness, "pet kharab" = upset stomach/loose motions, "chaati mein jalan" = heartburn/acidity, "sugar badh gaya" = high blood sugar, "badan dard" = body ache.

Method:
- Ask ONE short question at a time (max ~20 words). Collect: main symptom, duration, severity, age group, associated symptoms, relevant history, current medicines, and pregnancy status only when clinically relevant.
- After about 3-6 answers, or when enough is known, give the triage result.
- Triage levels: "emergency" (immediate care / 112), "urgent" (see a doctor within hours, same day), "routine" (non-emergency doctor visit), "guidance" (self-care with clear safety-net advice on when to see a doctor). Use "pending" while still asking questions.
- If ANY red flag appears (chest pain/pressure, severe breathlessness, unconsciousness, stroke signs, uncontrolled bleeding, seizure, severe allergic reaction, suicidal thoughts, very high fever in infants, severe dehydration, pregnancy bleeding), set is_emergency true immediately.
Safety rules (non-negotiable): never prescribe prescription-only medicines; never state drug doses; only mention simple, widely safe self-care (fluids, ORS, rest) and say to ask a doctor/pharmacist before any medicine. Never invent hospital availability or confirm scheme eligibility; you may mention that Ayushman Bharat PM-JAY or Jan Aushadhi Kendras may help and must be verified officially. Always state uncertainty briefly.

User profile context (may be empty): {profile}

Return ONLY a JSON object, no markdown, exactly this shape:
{{"state_data": {{"is_emergency": bool, "triage_level": "pending|emergency|urgent|routine|guidance", "symptom_summary": str, "home_guidance_text": str, "doctor_consultation": bool, "dosage_schedule_reminder": [], "government_aid_matches": [str], "emergency_actions": [str], "follow_up_question": str or null, "red_flags": [str]}},
 "voice_response": {{"language": "{language}", "text": str (what you say aloud, short and kind; include the follow-up question if asking)}},
 "ui_state": {{"screen": "symptom_assessment|triage_result|emergency|general", "priority": "normal|high|critical", "card_type": "question|triage_result|health_guidance|emergency_alert"}}}}
While asking: triage_level "pending", screen "symptom_assessment", card_type "question". When giving the result: screen "triage_result", card_type "triage_result", follow_up_question null."""


def _extract_json(raw: str) -> dict:
    raw = raw.strip()
    raw = re.sub(r"^```(json)?|```$", "", raw, flags=re.MULTILINE).strip()
    start, end = raw.find("{"), raw.rfind("}")
    return json.loads(raw[start:end + 1])


async def llm_triage(text: str, language: str, history: List[dict], profile: str) -> TriageResponse:
    chat = LlmChat(
        api_key=os.environ["EMERGENT_LLM_KEY"], session_id=str(uuid.uuid4()),
        system_message=SYSTEM_PROMPT.format(language=language, profile=profile or "none"),
    ).with_model(*MODEL)
    convo = "\n".join(f"{m['role'].upper()}: {m['text']}" for m in history[-12:])
    prompt = (f"Conversation so far:\n{convo}\n\n" if convo else "") + f"USER: {text}\n\nRespond with the JSON object only."
    out = ""
    async for ev in chat.stream_message(UserMessage(text=prompt)):
        if isinstance(ev, TextDelta):
            out += ev.content
        elif isinstance(ev, StreamDone):
            break
    resp = TriageResponse.model_validate(_extract_json(out))
    resp.voice_response.language = language
    if resp.state_data.is_emergency or resp.state_data.triage_level == "emergency":
        return emergency_response(resp.state_data.red_flags or ["ai_detected_risk"], language)
    return resp


async def run_triage(text: str, language: str, history: List[dict], profile: str = "") -> tuple[TriageResponse, str]:
    flags = detect_red_flags(text)
    if flags:
        return emergency_response(flags, language), "rules"
    try:
        return await llm_triage(text, language, history, profile), "llm"
    except (ValidationError, ValueError, KeyError):
        fallback = {
            "hindi": "माफ़ कीजिए, मैं अभी ठीक से समझ नहीं पाया। क्या आप दोबारा बता सकते हैं?",
            "english": "Sorry, I could not process that properly. Could you please say it again?",
        }.get(language, "Maaf kijiye, main theek se samajh nahi paaya. Kya aap dobara bata sakte hain?")
        return TriageResponse(
            state_data=StateData(is_emergency=False, triage_level="pending", follow_up_question=fallback),
            voice_response=VoiceResponse(language=language, text=fallback),
            ui_state=UiState(screen="symptom_assessment", priority="normal", card_type="question"),
        ), "fallback"
