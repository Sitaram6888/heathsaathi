# Test Credentials

Auth: Emergent-managed Clerk (email+password, Google). Preview (development) instance.
Clerk bot protection blocks automated sign-up/password sign-in. Use backend scripts:

- Get API token: `cd /app/backend && python tests_token.py <user_id>` (prints a 1h session JWT)
- UI sign-in: create a sign-in ticket via Clerk API `/sign_in_tokens` and open `/sign-in?__clerk_ticket=<ticket>`
- Re-create users/roles: `python /app/backend/tests_create_users.py`

| role   | email                              | password           | clerk user_id                     |
|--------|------------------------------------|--------------------|-----------------------------------|
| admin  | hs.admin+clerk_test@example.com    | Saathi-test-2026!  | user_3Mmpc7Mji05gC6Usxxmsabfa5Ww  |
| member | hs.member+clerk_test@example.com   | Saathi-test-2026!  | user_3Mmpc7oPXPxpcTL6gNRVbLuPQRE  |

`+clerk_test` emails accept verification code 424242.
Real first admin is chosen via ADMIN_EMAIL in backend env (verified email on first sign-in).
