# PaperMind

Ask questions about your own documents and get answers with the passages they came from.

PaperMind is a multi-tenant RAG service: upload a PDF, DOCX, TXT, MD or CSV, and it is parsed,
chunked, embedded into PostgreSQL/pgvector and made answerable in chat. Every answer is labelled
with where it came from, cites the file and page it used, and streams token by token. Each user's
vectors are isolated from every other user's — at the filter level, not by convention.

**Stack:** Spring Boot 4.1 · Spring AI 2.0 · PostgreSQL 16 + pgvector · OpenAI (`gpt-4o-mini`,
`text-embedding-3-small`) · React 19 · TypeScript · Tailwind v4 · Zustand

---

## Screenshots

<!--
  Drop the current UI screenshots into docs/screenshots/ and uncomment:
  ![Chat with citations](docs/screenshots/chat.png)
  ![Chunk inspector](docs/screenshots/chunks.png)
  ![Semantic search](docs/screenshots/search.png)
-->

---

## What it does

- **Grounded chat** — answers are generated from passages retrieved out of *your* documents, with
  the file name and page number of every passage used.
- **Honest labelling** — each answer is tagged *From your documents*, *Weak match* or
  *General knowledge*, so a confident answer never masquerades as a sourced one.
- **Token streaming** — answers stream over SSE, with the citations arriving in the first frame so
  sources are on screen before the text finishes.
- **Follow-up questions that work** — "and what about the notice period?" is condensed against the
  conversation into a standalone query before it is embedded, which is what makes multi-turn RAG
  behave.
- **Conversational memory in Postgres** — a custom `ChatMemory` implementation persists every turn,
  so history survives logout and follows you to another browser, with the citations of each answer.
- **Per-user isolation** — every vector search carries a `userId` filter; documents, chunks,
  conversations and files are all scoped to their owner.
- **Async ingestion** — uploads return immediately and indexing runs on a background pool, with
  `UPLOADING → PROCESSING → INDEXED / FAILED` visible live in the UI.
- **Originals are kept** — preview or download the source file, jump to the cited page, and
  re-index a document after changing the chunking.
- **Guards before spend** — file-type allowlist, a per-document chunk cap and SHA-256 duplicate
  detection, all applied before a single embedding is paid for.

---

## Architecture

```mermaid
graph TD
    UI["React 19 SPA<br/>chat · search · chunk inspector"] -->|JWT| API["Spring Boot API"]

    subgraph Ingestion
        API --> Store["FileStorageService<br/>original bytes on disk"]
        Store --> Async["@Async pipeline"]
        Async --> Parse["PagePdfDocumentReader / Tika<br/>+ whitespace normalisation"]
        Parse --> Chunk["TokenTextSplitter<br/>+ character overlap"]
        Chunk --> Embed["OpenAI embeddings"]
        Embed --> PG[("pgvector<br/>HNSW · cosine<br/>metadata: userId, documentId, page")]
    end

    subgraph Query
        API --> Rewrite["History-aware query rewrite"]
        Rewrite --> Search["Similarity search<br/>filtered by userId"]
        Search --> PG
        Search --> Prompt["Prompt assembly<br/>context + chat memory"]
        Prompt --> LLM["gpt-4o-mini"]
        LLM --> SSE["SSE frames<br/>meta · token · done"]
        SSE --> UI
    end

    API --> DB[("PostgreSQL<br/>users · documents<br/>conversations · messages")]
```

### Query path, step by step

1. The question arrives with a conversation id; ownership of that conversation is verified.
2. If it looks context-dependent (short, or leaning on the previous turn), it is condensed against
   the last few messages into a standalone retrieval query — one cheap model call, skipped for
   questions that already stand alone.
3. pgvector is searched with a filter expression that always pins `userId`, plus `documentId` when
   the user has scoped the chat to one document.
4. The retrieved passages are assembled into the system prompt, the chat memory advisor adds the
   recent turns, and the model answers.
5. The answer streams back as JSON frames; the citations travel in the first frame and are
   persisted alongside the assistant message so reopening the conversation still shows its sources.

---

## Retrieval tuning

These numbers come from `scripts/measure-retrieval.py`, which asks a fixed list of questions
(`scripts/questions.txt`) against the same corpus under different chunking settings and records what
the model actually received. Each question runs in a **fresh conversation**, so chat memory cannot
leak between measurements.

<!-- MEASUREMENTS:START -->
| Config (chunk / overlap) | Chunks | Context reached model | Strong match | Avg top similarity | Avg latency | Measured |
| --- | --- | --- | --- | --- | --- | --- |
| 700 / 350 | 3 | 8/8 | 7/8 | 0.302 | 2080 ms | 2026-09-13 |
| 700 / 0 | 3 | 8/8 | 7/8 | 0.307 | 2118 ms | 2026-09-13 |
| 400 / 200 | 4 | 8/8 | 8/8 | 0.315 | 2552 ms | 2026-09-13 |
<!-- MEASUREMENTS:END -->

- **Context reached model** — how often retrieval put document passages in front of the model.
- **Strong match** — of those, how often the best passage scored at or above the grounding
  threshold (0.25) rather than being flagged as a weak match.
- **Avg top similarity** — mean best-passage cosine similarity across the question set.

**Answer quality: 7/8 correct, 1 excluded as subjective** — graded against the source documents,
identically across all three configurations. Real names, dates and scores were reported correctly,
and the "is there anything about payment?" question was correctly refused rather than invented.

**Read the table honestly: the chunking comparison is inconclusive, by design of the corpus.** These
runs used 2 documents totalling 3–4 chunks against `top-k: 5` — so every question retrieved *every
chunk in the database*. Retrieval never had to choose, which means chunk size and overlap could not
influence what the model saw; the differences in average similarity are chunk-boundary noise. A
meaningful comparison needs a corpus where `top-k` is well below the total chunk count (roughly 10+
documents / 50+ chunks). The harness is built for that; the corpus wasn't there yet.

What the run *does* establish is worth as much: the pipeline is correct end to end, latency is
~2.0–2.5 s per answer including retrieval, and — the useful one — **question 5 scored 0.240, below
the 0.25 grounding threshold, and produced the most detailed correct answer of the set.** That is
the empirical case for keeping the similarity score as a label and never as a filter.

Full answers for each run, with a correctness checkbox per question, are appended to
[`docs/retrieval-measurements.md`](docs/retrieval-measurements.md).

### Reproducing it

Chunking is applied at index time, so it is one backend run per configuration. Two terminals:
**A** runs the backend, **B** runs the harness. Spring Boot's relaxed binding picks the environment
variables up, so nothing in `application-dev.yml` needs editing between runs.

```bash
# ── ONCE, BEFORE STARTING ────────────────────────────────────────────────────
cd /path/to/PaperMind

# Questions you already know the answers to, one per line.
# The corpus needs to be big enough that top-k (5) is well below the total chunk
# count - otherwise every question retrieves every chunk and the comparison is
# meaningless. Roughly 10+ documents / 50+ chunks.
$EDITOR scripts/questions.txt

docker compose ps                      # database up, with documents already INDEXED


# ── CONFIG 1: 700-token chunks, no overlap ───────────────────────────────────
# Terminal A
APP_RAG_CHUNK_SIZE=700 APP_RAG_CHUNK_OVERLAP_CHARS=0 ./mvnw spring-boot:run

# Terminal B — --reindex re-chunks every document with the settings A is running,
# and waits for indexing to finish before asking anything.
python3 scripts/measure-retrieval.py \
  --label "700 / 0" --reindex --user <your-username> --password <your-password>

# Terminal A: Ctrl-C


# ── CONFIG 2: same chunks, 350 characters of overlap (current default) ───────
APP_RAG_CHUNK_SIZE=700 APP_RAG_CHUNK_OVERLAP_CHARS=350 ./mvnw spring-boot:run

python3 scripts/measure-retrieval.py \
  --label "700 / 350" --reindex --user <your-username> --password <your-password>

# Terminal A: Ctrl-C


# ── CONFIG 3: smaller chunks, proportional overlap ───────────────────────────
APP_RAG_CHUNK_SIZE=400 APP_RAG_CHUNK_OVERLAP_CHARS=200 ./mvnw spring-boot:run

python3 scripts/measure-retrieval.py \
  --label "400 / 200" --reindex --user <your-username> --password <your-password>

# Terminal A: Ctrl-C


# ── RESULTS ──────────────────────────────────────────────────────────────────
grep -A 8 "MEASUREMENTS:START" README.md    # the table above, one row per config
$EDITOR docs/retrieval-measurements.md      # every answer with its retrieved passages
```

Useful flags: `--document-id <uuid>` scopes every question to one document, `--base`
points at a deployed instance, and omitting `--reindex` measures the index as it stands.

Each run rewrites its own row in the table above, so a configuration can be re-measured without
creating duplicates. Every question runs in a fresh conversation id — chat memory must never leak
between measurements. Cost is roughly one embedding plus one `gpt-4o-mini` completion per question.

Correctness stays a human judgement: `docs/retrieval-measurements.md` records each answer together
with the passages the model was given, so it can be graded against its own evidence.

---

## Running it locally

**Prerequisites:** Java 21, Docker, Node 18+, an OpenAI API key.

```bash
# 1. Database (pgvector)
docker compose up -d

# 2. Backend on :8081

# Linux / macOS (Bash)
export OPENAI_API_KEY=sk-...
./mvnw spring-boot:run

# Windows PowerShell
$env:OPENAI_API_KEY="sk-..."
.\mvnw.cmd spring-boot:run

# Windows CMD
set OPENAI_API_KEY=sk-...
mvnw.cmd spring-boot:run

# 3. Frontend on :3000
cd frontend/papermind-frontend
npm install
npm run dev
```

Open http://localhost:3000, register, upload a document, and ask it something.
API docs: http://localhost:8081/swagger-ui.html

---

## API

All endpoints below require `Authorization: Bearer <token>` from `/api/v1/auth/login`, and every one
of them is scoped to the calling user.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/auth/register` | create an account |
| `POST` | `/api/v1/auth/login` | obtain a JWT |
| `POST` | `/api/v1/documents/upload` | upload one file; returns `202`, indexing continues in the background |
| `POST` | `/api/v1/documents/upload-multiple` | upload several; one bad file does not fail the batch |
| `GET` | `/api/v1/documents/user` | the caller's documents and their indexing status |
| `GET` | `/api/v1/documents/{id}/chunks` | the indexed chunks of a document, paginated, in document order |
| `GET` | `/api/v1/documents/{id}/download` | the stored original, inline so a PDF previews |
| `POST` | `/api/v1/documents/{id}/reindex` | re-run parse → chunk → embed from the stored original |
| `DELETE` | `/api/v1/documents/{id}` | delete the row, its vectors and its file |
| `POST` | `/api/v1/chat/query` | ask a question, get the answer with citations |
| `POST` | `/api/v1/chat/stream` | the same, streamed as SSE frames |
| `POST` | `/api/v1/chat/search/similarity` | raw semantic search over your chunks |
| `GET` | `/api/v1/conversations` | your conversations, most recent first |
| `GET` | `/api/v1/conversations/{id}/messages` | full transcript with per-answer citations |
| `PATCH` | `/api/v1/conversations/{id}` | rename |
| `DELETE` | `/api/v1/conversations/{id}` | delete, messages cascade |

### The streaming protocol

`/api/v1/chat/stream` emits newline-free JSON frames, so citations and the answer arrive over one
connection and one retrieval:

```
data: {"type":"meta","conversationId":"…","groundedInDocuments":true,"topSimilarity":0.41,"citations":[…]}
data: {"type":"token","text":"The "}
data: {"type":"done","responseTimeMs":2317}
```

---

## Configuration

Everything lives under `app.*` in `src/main/resources/application-dev.yml` and can be overridden with
environment variables (`APP_RAG_CHUNK_SIZE`, `APP_RAG_TOP_K`, …).

| Key | Default | What it does |
| --- | --- | --- |
| `app.rag.chunk-size` | `700` | chunk size in tokens |
| `app.rag.chunk-overlap-chars` | `350` | characters of the previous chunk prepended to each chunk |
| `app.rag.top-k` | `5` | passages retrieved per question |
| `app.rag.similarity-threshold` | `0.0` | hard floor passed to pgvector — keep at 0, see below |
| `app.rag.grounding-threshold` | `0.25` | labelling only: strong match vs weak match |
| `app.rag.query-rewrite-enabled` | `true` | condense context-dependent follow-ups before retrieval |
| `app.rag.max-chunks-per-document` | `2000` | refuse documents that would explode into embedding calls |
| `app.upload.dir` | `./uploads` | where original files are kept |
| `app.upload.allowed-extensions` | `pdf,docx,doc,txt,md,csv` | everything else is rejected with `415` |

---

## Design decisions

**A similarity filter must never decide what the model reads.** The grounding guard originally
passed its threshold straight to pgvector as a hard floor at `0.35`. Cosine similarity with
`text-embedding-3-small` sits around 0.2–0.5 even for clearly relevant passages, so the only
relevant chunk was filtered out before the model ever saw it — and the app answered from general
knowledge while looking like the retrieval was broken. Retrieval and labelling are now separate:
pgvector filters nothing, `topK` limits, and the score only decides which badge the answer wears.

**Isolation is a filter expression, so it gets a test.** Every chunk is written with a `userId` in
its metadata and every search pins it. That is a single line that, if it ever silently disappears,
would have one user answering out of another's documents with nothing visible in the UI —
so `RagServiceIsolationTest` asserts it directly.

**Chat memory is a database table, not browser state.** `JpaChatMemory` implements Spring AI's
`ChatMemory` against Postgres, so history survives logout and moves between devices. `SYSTEM`
messages are deliberately never persisted: the system prompt carries the entire retrieved context,
and replaying that into later turns would poison them.

**Citations travel with the answer.** They were originally fetched by a second similarity search
from the browser — two embeddings per question, and sources that might not be the chunks the model
actually read. They now ride in the first SSE frame of the same request.

**Extraction quality beats prompt engineering.** PDFs of certificates, forms and tables extract as
mostly whitespace. Normalising that text before chunking is the cheapest retrieval win in the
pipeline; without it the model is handed thousands of spaces and reasonably reports that it found
nothing.

**Indexing belongs off the request thread.** Uploads store the original, return `202`, and index on
a background pool — which is also why the original bytes are kept: the background thread re-parses
from disk, and the same stored file powers preview, download and re-index.

---

## Tests

```bash
./mvnw test
```

Four unit test classes, no Postgres and no API key required:

- `RagServiceIsolationTest` — the `userId` filter is on every search, document scoping keeps it, the
  configured threshold reaches the store, and a vector store outage degrades to zero results rather
  than a 500.
- `JwtServiceTest` — round trip, wrong user, tampered token, and an expired token refused at parse
  time.
- `DocumentUploadGuardsTest` — unsupported type and duplicate bytes refused before anything is
  stored or embedded; an accepted upload is queued rather than indexed inline.
- `FileStorageServiceTest` — store/read/delete, per-user namespacing, and that neither a hostile
  filename nor a hostile stored path escapes the upload root.

`PaperMindApplicationTests` is the full-context smoke test and is `@Disabled` by default — it needs
a running database and a real API key.

---

## Project layout

```
src/main/java/com/papermind/
  config/       security, JWT filter, CORS, chat client + OpenAPI, app properties
  controller/   auth, documents, chat, conversations
  service/      RAG, ingestion, parsing, storage, JPA chat memory, JWT, users
  repository/   Spring Data repositories
  entity/       users, documents, conversations, messages
frontend/papermind-frontend/
  src/components/   chat, search, chunk inspector, sidebar, context panel
  src/store/        Zustand stores (auth, documents, conversations)
  src/services/     API clients
docs/           architecture notes, test plan, review roadmap, measurements
scripts/        retrieval measurement harness
```

---

## What's next

- Re-ranking retrieved passages before they reach the prompt
- A public demo deployment with a seeded read-only account
- Responsive layout for narrow screens
