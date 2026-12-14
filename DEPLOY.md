# Deploying PaperMind for free

| Part | Where (free plan) | You get |
|---|---|---|
| Postgres + pgvector | [Neon](https://neon.com) | managed DB, 0.5–1 GB |
| Spring Boot API | [Render](https://render.com) web service (Docker) | `https://papermind-api.onrender.com` |
| React frontend | [Vercel](https://vercel.com) | `https://papermind-<something>.vercel.app` |
| LLM + embeddings | [Google Gemini API](https://aistudio.google.com) free tier (or OpenAI, paid) | API key |

No credit card is needed for any of these. Free-tier catches:
- Render sleeps after 15 min with no traffic; the first request after that takes ~1 minute.
- Render's disk is temporary: uploaded *original files* (download/preview) vanish on restart/redeploy.
  Chunks, embeddings, users and chats are in Neon and stay.
- Gemini free tier has per-minute/day limits (see AI Studio → Rate limits) and Google may use free-tier
  prompts to improve its products. Don't upload private documents to the demo.

Do the steps in this order: the frontend URL is needed for CORS, the backend URL for the frontend.

## 0. Push the code
All deploy files (`Dockerfile`, `render.yaml`, `application-prod.yml`, `frontend/.../vercel.json`) must be on
the `main` branch on GitHub.

## 1. AI key (Gemini, free)
1. Open https://aistudio.google.com/apikey, sign in with Google, **Create API key**. Copy it (starts with `AIza`).

Using OpenAI instead (paid)? On Render set `AI_BASE_URL=https://api.openai.com/v1`,
`AI_CHAT_MODEL=gpt-4o-mini`, `AI_EMBEDDING_MODEL=text-embedding-3-small`, `AI_API_KEY=sk-...`,
`EMBEDDING_PROVIDER=openai`, `VECTOR_DIMENSIONS=1536`, `VECTOR_INDEX_TYPE=HNSW`.
Don't switch providers after uploading documents: old embeddings won't match (Gemini = 3072 dims, OpenAI = 1536).
If you switch, run `DROP TABLE vector_store;` in Neon, redeploy, and re-upload.

## 2. Database (Neon)
1. Sign up at https://neon.com with GitHub. Create project `papermind`, Postgres 16/17, region Singapore
   (or the same region you pick on Render).
2. **SQL Editor** → run:
   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
   ```
3. **Connect** button → choose *Java* / or copy the parts of the connection string
   `postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require` and turn it into:
   - `DB_URL` = `jdbc:postgresql://HOST/DBNAME?sslmode=require`
   - `DB_USER` = `USER`
   - `DB_PASSWORD` = `PASSWORD`

## 3. Backend (Render)
1. Sign up at https://render.com with GitHub and allow access to the `Papermind` repo.
2. **New → Blueprint** → select the repo → it reads `render.yaml` and shows service `papermind-api` (Free).
3. Fill the values it asks for:
   - `DB_URL`, `DB_USER`, `DB_PASSWORD` from step 2
   - `AI_API_KEY` = Gemini key from step 1
   - `CORS_ALLOWED_ORIGINS` = `https://*.vercel.app` for now (tighten it in step 5)
   - `JWT_SECRET` is generated for you.
4. **Apply**. The first build takes ~5–10 min. When the service says **Live**, open
   `https://papermind-api.onrender.com/swagger-ui.html` (your exact URL is at the top of the service page).

## 4. Frontend (Vercel)
1. Sign up at https://vercel.com with GitHub → **Add New → Project** → import `Papermind`.
2. **Root Directory**: `frontend/papermind-frontend` (Framework preset: Vite, detected automatically).
3. **Environment Variables**: `VITE_API_BASE_URL` = your Render URL, e.g. `https://papermind-api.onrender.com`
   (no trailing slash, no `/api/v1`).
4. **Deploy**. You get `https://papermind-xxxx.vercel.app`. You can rename it in
   Settings → Domains (e.g. `papermind-karan.vercel.app`) if the name is free.

## 5. Lock CORS and test
1. Render → papermind-api → Environment → set `CORS_ALLOWED_ORIGINS` to your exact Vercel URL
   (e.g. `https://papermind-karan.vercel.app`). Save; it redeploys.
2. Open the Vercel URL → Register → Login → upload a small PDF → wait for *Ready* → ask a question.
   If the first request hangs ~1 min, that's Render waking up.

## After that
- Push to `main` → Render and Vercel both redeploy automatically.
- Problems? Render → Logs for the backend, browser DevTools → Network for the frontend.
  `CORS error` = step 5 value doesn't match the URL exactly. `401/500 on upload` = check `AI_API_KEY`.

## Alternative: one VPS
`cp .env.example .env`, fill it, then `docker compose -f docker-compose.prod.yml up -d --build`.
Runs DB + API + Nginx-served frontend together.
