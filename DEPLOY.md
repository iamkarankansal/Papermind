# Deploying PaperMind

Setup used here (all free except the domain):

| Part | Where | URL |
|---|---|---|
| React frontend | Hostinger shared hosting | `https://YOURDOMAIN` |
| Spring Boot API | Render (free web service, Docker) | `https://api.YOURDOMAIN` (or `papermind-api.onrender.com`) |
| Postgres + pgvector | Neon (free) | — |

Free-tier catches: the Render API sleeps after 15 min idle and takes ~1 min to wake up on the first request.
Render's disk is temporary, so uploaded *original files* (download/preview) disappear on restart; chunks,
embeddings, users and chats live in Neon and are kept.

## 1. Database: Neon
1. Sign up at https://neon.com, create a project `papermind` (region: closest to Render's, e.g. Singapore / Frankfurt).
2. SQL Editor → run:
   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
   ```
3. Dashboard → **Connect** → copy host, database, user, password. Build the JDBC URL:
   `jdbc:postgresql://<host>/<database>?sslmode=require`

## 2. Backend: Render
1. Sign up at https://render.com with GitHub.
2. **New → Blueprint** → select the `Papermind` repo (it reads `render.yaml`).
3. Fill the secrets:
   - `DB_URL` = the JDBC URL above, `DB_USER`, `DB_PASSWORD` from Neon
   - `OPENAI_API_KEY` = your OpenAI key
   - `CORS_ALLOWED_ORIGINS` = `https://YOURDOMAIN,https://www.YOURDOMAIN`
   - `JWT_SECRET` is generated automatically.
4. Deploy. When it says *Live*, open `https://papermind-api.onrender.com/swagger-ui.html` to check.
5. (Optional, nicer) Settings → Custom Domains → add `api.YOURDOMAIN`. Render shows a CNAME target.

## 3. Domain: Hostinger
1. Buy the domain in hPanel → Domains.
2. Websites → **Add website** → use the new domain (your Unlimited plan allows many sites).
3. If you added `api.YOURDOMAIN` on Render: hPanel → Domains → DNS → add
   `CNAME  api  →  papermind-api.onrender.com`. Then click *Verify* in Render.
4. hPanel → Security → SSL → install the free SSL for the domain.

## 4. Frontend: Hostinger
On your PC, in `frontend/papermind-frontend`:
```powershell
$env:VITE_API_BASE_URL="https://api.YOURDOMAIN"   # or https://papermind-api.onrender.com
npm ci
npm run build
```
Upload **everything inside `dist/`** (including the hidden `.htaccess`) to the site's `public_html`
with hPanel → File Manager (zip it, upload, extract). Open `https://YOURDOMAIN`, register, upload a PDF, ask a question.

Redo step 4 whenever the frontend changes. The backend redeploys itself on every push to `main`.

## Alternative: one VPS
If you ever get a VPS: `cp .env.example .env`, fill it, then
`docker compose -f docker-compose.prod.yml up -d --build`. That runs DB + API + Nginx-served frontend together.
