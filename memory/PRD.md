# HealthSaathi — PRD

## Original problem
AI-powered, voice-first, multilingual healthcare companion for India's Tier-2/3 and rural users: premium dark UI, voice assistant, symptom triage (RED/ORANGE/GREEN/BLUE), emergency escalation, prescription scanner, government scheme finder, health profile, WhatsApp companion, admin analytics.

## Architecture
- Backend: FastAPI + MongoDB. triage.py (red-flag rules + Gemini 3 Flash with strict pydantic schema), services.py (prescription OCR via Gemini vision, scheme catalogue, OpenStreetMap Nominatim facility search), server.py (routes, roles, Fernet encryption of sensitive profile fields).
- Auth: Emergent-managed Clerk (email + Google), roles admin/member in DB, ADMIN_EMAIL env.
- Voice: OpenAI Whisper STT + OpenAI TTS (Emergent key); browser noise suppression/echo cancellation + adaptive VAD.
- Frontend: React (JS), Tailwind, Framer Motion, PWA service worker (prod only).

## Implemented (2026-11-29)
- Landing, dashboard, voice assistant, triage cards, full-screen emergency overlay, offline first-aid page
- Prescription scanner, scheme finder + preliminary eligibility, nearby care (real OSM data)
- Profile (encrypted), consent, download summary, delete data; reminders
- WhatsApp DEMO simulator (no real messages); admin analytics, safety review queue, content versions, user roles
- Code exported to /app/frontend/public/HealthSaathi_code.pdf

## Not yet done / backlog
- P0: Full testing-agent run (paused by user); set ADMIN_EMAIL
- P1: Real WhatsApp Business API; push notifications when app is closed; streaming responses
- P2: TypeScript migration, Redis/WebSocket, native-accent Hindi voice (ElevenLabs)
