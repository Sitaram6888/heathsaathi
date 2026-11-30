# HealthSaathi: DELETE /api/profile/data wipes member's sessions/prescriptions/reminders/profile (runs on member TEST account, restores name)
import os
import subprocess
import requests

BASE_URL = None
for line in open("/app/frontend/.env"):
    if line.startswith("REACT_APP_BACKEND_URL="):
        BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
API = f"{BASE_URL}/api"
MEMBER_ID = "user_3Mmpc7oPXPxpcTL6gNRVbLuPQRE"


def test_delete_all_data():
    tok = subprocess.check_output(["python", "/app/backend/tests_token.py", MEMBER_ID]).decode().strip()
    s = requests.Session(); s.headers["Authorization"] = f"Bearer {tok}"
    s.put(f"{API}/profile", json={"name": "TEST_Member", "allergies": ["TEST_x"]})
    s.post(f"{API}/reminders", json={"medicine": "TEST_del", "times": ["08:00"]})
    s.post(f"{API}/chat/message", json={"text": "seene mein dard"})
    r = s.delete(f"{API}/profile/data"); assert r.status_code == 200 and r.json()["deleted"] is True
    assert s.get(f"{API}/reminders").json() == []
    assert s.get(f"{API}/chat/sessions").json() == []
    assert s.get(f"{API}/prescriptions").json() == []
    p = s.get(f"{API}/profile").json(); assert p["exists"] is False and p["allergies"] == []
    s.put(f"{API}/profile", json={"name": "TEST_Member"})  # restore display name
