# HealthSaathi

Voice-first, multilingual AI health companion for Bharat.

## Run with Docker

Requirements: Docker + Docker Compose.

```bash
cp .env.example .env        # then fill in the keys
docker compose up --build -d
```

Open http://localhost:3000

- `mongo` – MongoDB 7 (data kept in the `mongo_data` volume)
- `backend` – FastAPI on port 8001 (internal only)
- `frontend` – React build served by nginx; `/api/*` is proxied to the backend

Stop: `docker compose down` (add `-v` to also delete the database).
Logs: `docker compose logs -f backend`

## Required keys (.env)

| Key | Purpose |
|-----|---------|
| `EMERGENT_LLM_KEY` | AI chat, prescription reading, speech-to-text, text-to-speech |
| `HEALTH_DATA_KEY` | Encrypts sensitive profile fields (keep it safe; losing it makes saved data unreadable) |
| `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Sign-in. Use a Clerk development instance for localhost |
| `ADMIN_EMAIL` | Email(s) that get the admin dashboard |

Notes: voice recording and location need HTTPS or `localhost`. The WhatsApp page is a demo simulator.
