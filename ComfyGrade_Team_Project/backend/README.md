# ComfyGrade backend

Express + Postgres auth API for the ComfyGrade pages: signup, login, logout, session check and password reset by email.

## Run locally
```bash
npm install
cp .env.example .env     # set JWT_SECRET and DATABASE_URL
npm run dev              # tables are created automatically on startup
```
Quick local Postgres: `docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=comfygrade postgres:16`

Without SMTP settings in development, reset links are printed to the server console.

## Endpoints
| Method | Path | Body | Notes |
|---|---|---|---|
| POST | /api/auth/signup | `{ email, password, name? }` | creates user, starts session |
| POST | /api/auth/login | `{ email, password }` | starts session |
| POST | /api/auth/logout | – | clears cookie |
| GET | /api/auth/me | – | cookie or `Authorization: Bearer <token>` |
| POST | /api/auth/forgot-password | `{ email }` | always returns the same message; emails a 1-hour link |
| POST | /api/auth/reset-password | `{ token, password }` | sets new password, signs out old sessions |
| GET | /api/health | – | checks the database connection |

## Frontend files (`frontend/`)
- `api.js` – shared helper; set `API` to your backend URL and include it on every page.
- `login-snippet.js`, `signup-snippet.js` – paste into `login.html` / `signup.html`.
- `forgot-password.html`, `reset-password.html` – new pages; add your stylesheet so they match the site.
- Add `<a href="forgot-password.html">Forgot your password?</a>` to `login.html`.

## Deploy
GitHub Pages can't run server code, so host the API on Render, Railway, Fly.io, etc., with a managed Postgres (Render, Neon, Supabase...).

Environment variables for production:
`NODE_ENV=production`, `JWT_SECRET`, `DATABASE_URL`, `DATABASE_SSL=true` (if the host needs SSL), `ALLOWED_ORIGINS=https://2djamz.github.io`, `FRONTEND_URL=https://2djamz.github.io/comfygrade`, plus the `SMTP_*` and `MAIL_FROM` values. Providers such as Brevo, Resend (SMTP), Mailgun or SendGrid work. The API must be served over HTTPS because the production cookie is `SameSite=None; Secure`.

## Security notes
- Passwords: bcrypt (cost 12). Reset tokens are random, stored only as SHA-256 hashes, single-use and expire after 1 hour.
- Resetting a password invalidates all sessions issued before it.
- Forgot-password never reveals whether an email is registered.
- Auth and reset routes are rate limited.
