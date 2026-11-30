# HealthSaathi backend regression tests (auth, triage, profile, reminders, rx, voice, schemes, facilities, whatsapp, admin)
import os
import subprocess
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL")
if not BASE_URL:
    for line in open("/app/frontend/.env"):
        if line.startswith("REACT_APP_BACKEND_URL="):
            BASE_URL = line.split("=", 1)[1].strip()
BASE_URL = BASE_URL.rstrip("/")
API = f"{BASE_URL}/api"
ADMIN_ID = "user_3Mmpc7Mji05gC6Usxxmsabfa5Ww"
MEMBER_ID = "user_3Mmpc7oPXPxpcTL6gNRVbLuPQRE"
HERE = os.path.dirname(__file__)


def _token(uid):
    return subprocess.check_output(["python", "/app/backend/tests_token.py", uid], cwd="/app/backend").decode().strip()


@pytest.fixture(scope="session")
def admin():
    s = requests.Session(); s.headers["Authorization"] = f"Bearer {_token(ADMIN_ID)}"; return s


@pytest.fixture(scope="session")
def member():
    s = requests.Session(); s.headers["Authorization"] = f"Bearer {_token(MEMBER_ID)}"; return s


# ---- Public & auth gate ----
def test_health_public():
    r = requests.get(f"{API}/health"); assert r.status_code == 200 and r.json()["status"] == "ok"


def test_public_routes():
    assert requests.get(f"{API}/clerk/config").json()["enabled"] is True
    assert len(requests.get(f"{API}/schemes").json()["schemes"]) > 0


@pytest.mark.parametrize("method,path", [("get", "/me"), ("get", "/profile"), ("post", "/chat/message"), ("get", "/chat/sessions"),
                                         ("get", "/reminders"), ("get", "/prescriptions"), ("post", "/voice/tts"),
                                         ("post", "/whatsapp/demo/message"), ("get", "/admin/analytics"), ("get", "/users"),
                                         ("get", "/profile/summary"), ("delete", "/profile/data")])
def test_protected_require_auth(method, path):
    r = getattr(requests, method)(f"{API}{path}", json={})
    assert r.status_code == 401, f"{path} -> {r.status_code}"


def test_me_roles(admin, member):
    assert admin.get(f"{API}/me").json()["role"] == "admin"
    assert member.get(f"{API}/me").json()["role"] == "member"


# ---- Emergency rules ----
@pytest.mark.parametrize("text,flag", [("Mere seene mein dard ho raha hai", "chest_pain"), ("saans lene mein dikkat hai", "breathing"),
                                       ("मेरे पिता बेहोश हो गए", "unconscious"), ("mirgi ka daura pad gaya", "seizure")])
def test_red_flags(member, text, flag):
    r = member.post(f"{API}/chat/message", json={"text": text, "language": "hinglish"})
    assert r.status_code == 200
    d = r.json(); sd = d["response"]["state_data"]
    assert d["source"] == "rules" and sd["is_emergency"] is True and sd["triage_level"] == "emergency"
    assert flag in sd["red_flags"]
    assert d["response"]["ui_state"]["screen"] == "emergency" and "112" in d["response"]["voice_response"]["text"]
    member.delete(f"{API}/chat/sessions/{d['session_id']}")


# ---- LLM triage multi-turn + session isolation ----
def test_triage_multiturn_and_isolation(member, admin):
    r = member.post(f"{API}/chat/message", json={"text": "Mere pet mein dard ho raha hai", "language": "hinglish"}, timeout=60)
    assert r.status_code == 200
    d = r.json(); sid = d["session_id"]
    assert d["source"] == "llm", d
    assert d["response"]["state_data"]["triage_level"] == "pending"
    assert d["response"]["state_data"]["follow_up_question"]
    answers = ["2 din se", "halka dard hai, 4/10, khana khane ke baad", "umar 30 saal, koi ulti ya bukhar nahi", "koi dawai nahi li, koi bimari nahi",
               "aur kuch nahi, bas yahi", "please result bata do"]
    level = "pending"
    for a in answers:
        r = member.post(f"{API}/chat/message", json={"text": a, "language": "hinglish", "session_id": sid}, timeout=60)
        assert r.status_code == 200
        resp = r.json()["response"]; level = resp["state_data"]["triage_level"]
        if level != "pending":
            assert resp["ui_state"]["screen"] == "triage_result"
            break
    assert level in ("urgent", "routine", "guidance"), level
    sessions = member.get(f"{API}/chat/sessions").json()
    assert any(s["id"] == sid for s in sessions)
    full = member.get(f"{API}/chat/sessions/{sid}").json(); assert len(full["messages"]) >= 4
    assert admin.get(f"{API}/chat/sessions/{sid}").status_code == 404
    assert all(s["id"] != sid for s in admin.get(f"{API}/chat/sessions").json())
    assert admin.post(f"{API}/chat/message", json={"text": "hello", "session_id": sid}).status_code == 404
    assert member.delete(f"{API}/chat/sessions/{sid}").status_code == 200
    assert member.get(f"{API}/chat/sessions/{sid}").status_code == 404


# ---- Profile / encryption ----
def test_profile_roundtrip_and_encryption(member):
    payload = {"name": "TEST_Member", "age": 34, "gender": "female", "preferred_language": "hinglish", "blood_group": "B+",
               "emergency_contact_name": "TEST_Contact", "emergency_contact_phone": "9000000000",
               "allergies": ["TEST_penicillin_allergy"], "medical_history": ["asthma"], "current_medications": ["none"],
               "consent": {"store_history": True, "voice_processing": True, "whatsapp": False, "analytics": True}}
    r = member.put(f"{API}/profile", json=payload); assert r.status_code == 200
    g = member.get(f"{API}/profile").json()
    assert g["allergies"] == ["TEST_penicillin_allergy"] and g["age"] == 34 and g["blood_group"] == "B+"
    from pymongo import MongoClient
    from dotenv import dotenv_values
    env = dotenv_values("/app/backend/.env")
    doc = MongoClient(env["MONGO_URL"])[env["DB_NAME"]].profiles.find_one({"user_id": MEMBER_ID})
    assert "enc_allergies" in doc and "allergies" not in doc
    assert "TEST_penicillin_allergy" not in str(doc)
    s = member.get(f"{API}/profile/summary"); assert s.status_code == 200
    assert "text/plain" in s.headers["content-type"] and "TEST_penicillin_allergy" in s.text


def test_profile_validation(member):
    assert member.put(f"{API}/profile", json={"age": 500}).status_code == 422


def test_consent_store_history_false(member):
    p = member.get(f"{API}/profile").json(); p.pop("exists", None)
    p["consent"]["store_history"] = False
    member.put(f"{API}/profile", json=p)
    try:
        r = member.post(f"{API}/chat/message", json={"text": "seene mein dard"}).json()
        assert r["stored"] is False
        assert member.get(f"{API}/chat/sessions/{r['session_id']}").status_code == 404
        # follow-up turn with the returned session_id must not break the conversation
        r2 = member.post(f"{API}/chat/message", json={"text": "aur kya karun", "session_id": r["session_id"]}, timeout=60)
        assert r2.status_code == 200, f"non-stored follow-up turn returned {r2.status_code}"
    finally:
        p["consent"]["store_history"] = True
        member.put(f"{API}/profile", json=p)


# ---- Reminders CRUD ----
def test_reminders_crud(member, admin):
    r = member.post(f"{API}/reminders", json={"medicine": "TEST_Paracetamol", "times": ["08:00", "20:00"], "note": "after food"})
    assert r.status_code == 200; rid = r.json()["id"]
    assert any(x["id"] == rid for x in member.get(f"{API}/reminders").json())
    u = member.put(f"{API}/reminders/{rid}", json={"medicine": "TEST_Paracetamol2", "times": ["09:00"], "active": False})
    assert u.status_code == 200 and u.json()["medicine"] == "TEST_Paracetamol2"
    assert admin.delete(f"{API}/reminders/{rid}").status_code == 404
    assert member.delete(f"{API}/reminders/{rid}").status_code == 200
    assert member.delete(f"{API}/reminders/{rid}").status_code == 404
    assert member.post(f"{API}/reminders", json={"medicine": "x", "times": []}).status_code == 422


# ---- Prescriptions ----
def test_prescription_scan(member):
    with open(os.path.join(HERE, "sample_rx.png"), "rb") as f:
        r = member.post(f"{API}/prescriptions/scan", files={"image": ("rx.png", f, "image/png")}, timeout=90)
    assert r.status_code == 200, r.text
    d = r.json(); res = d["result"]
    names = " ".join((m.get("name") or m.get("name_as_written") or "") for m in res["medicines"]).lower()
    assert "paracetamol" in names and "amoxicillin" in names
    assert all(0 <= m["confidence"] <= 1 for m in res["medicines"]) and res["summary_hinglish"]
    assert any(x["id"] == d["id"] for x in member.get(f"{API}/prescriptions").json())
    assert member.delete(f"{API}/prescriptions/{d['id']}").status_code == 200
    assert member.delete(f"{API}/prescriptions/{d['id']}").status_code == 404


def test_prescription_non_image(member):
    r = member.post(f"{API}/prescriptions/scan", files={"image": ("a.txt", b"hello", "text/plain")})
    assert r.status_code == 400


# ---- Voice ----
def test_tts_and_transcribe(member):
    r = member.post(f"{API}/voice/tts", json={"text": "Mujhe do din se bukhar hai aur sar dard ho raha hai."}, timeout=60)
    assert r.status_code == 200 and r.headers["content-type"].startswith("audio/mpeg") and len(r.content) > 2000
    t = member.post(f"{API}/voice/transcribe", files={"audio": ("rec.webm", r.content, "audio/webm")},
                    data={"language": "hinglish"}, timeout=90)
    assert t.status_code == 200, t.text
    assert len(t.json()["text"]) > 3
    assert member.post(f"{API}/voice/transcribe", files={"audio": ("r.webm", b"x" * 100, "audio/webm")}).status_code == 400


# ---- Schemes / facilities ----
def test_eligibility_preliminary():
    r = requests.post(f"{API}/schemes/eligibility", json={"age": 72, "ration_card": "bpl"})
    assert r.status_code == 200 and r.json()["verified"] is False and "PRELIMINARY" in r.json()["notice"]
    assert len(r.json()["results"]) > 0
    assert requests.post(f"{API}/schemes/eligibility", json={"age": -1}).status_code == 422


def test_facilities_nearby():
    r = requests.get(f"{API}/facilities/nearby", params={"lat": 26.85, "lon": 80.95, "kind": "hospital"}, timeout=60)
    assert r.status_code == 200, r.text
    assert len(r.json()["items"]) > 0 and "OpenStreetMap" in r.json()["source"]
    assert requests.get(f"{API}/facilities/nearby", params={"lat": 26.85, "lon": 80.95, "kind": "bar"}).status_code == 422


# ---- WhatsApp demo ----
def test_whatsapp_demo(member):
    r = member.post(f"{API}/whatsapp/demo/message", json={"text": "seene mein dard hai"})
    assert r.status_code == 200 and r.json()["demo"] is True and "112" in r.json()["whatsapp_text"]
    member.delete(f"{API}/chat/sessions/{r.json()['session_id']}")


# ---- Admin ----
def test_admin_rbac_and_analytics(admin, member):
    assert member.get(f"{API}/admin/analytics").status_code == 403
    assert member.get(f"{API}/users").status_code == 403
    assert member.patch(f"{API}/users/{MEMBER_ID}/role", json={"role": "admin"}).status_code == 403
    a = admin.get(f"{API}/admin/analytics"); assert a.status_code == 200
    body = a.text.lower()
    assert "clerk_test@example.com" not in body and "test_member" not in body and MEMBER_ID.lower() not in body
    assert len(a.json()["safety_events"]) > 0
    u = admin.get(f"{API}/users").json()
    assert "email" not in str(u).lower()
    assert admin.patch(f"{API}/users/{MEMBER_ID}/role", json={"role": "member"}).status_code == 200
    assert admin.patch(f"{API}/users/does_not_exist/role", json={"role": "member"}).status_code == 404
    assert admin.patch(f"{API}/users/{MEMBER_ID}/role", json={"role": "superuser"}).status_code == 403


def test_demote_only_admin_409(admin):
    users = admin.get(f"{API}/users").json()["users"]
    if sum(1 for x in users if x["role"] == "admin") > 1:
        pytest.skip("more than one admin present")
    assert admin.patch(f"{API}/users/{ADMIN_ID}/role", json={"role": "member"}).status_code == 409
