#!/usr/bin/env python3
"""
Measures how one retrieval configuration behaves, and writes the result straight
into README.md so the numbers are never lost.

Usage
-----
  # 1. start the backend with the configuration you want to measure
  APP_RAG_CHUNK_SIZE=700 APP_RAG_CHUNK_OVERLAP_CHARS=350 ./mvnw spring-boot:run

  # 2. measure it (re-index first, since the chunking changed)
  python3 scripts/measure-retrieval.py --label "700 / 350" --reindex

  # 3. repeat for the next configuration

Records per question: whether the model received document context, the best
similarity score, how many chunks were retrieved and how long the call took.
Correctness stays a human judgement - the full answers are written to
docs/retrieval-measurements.md for you to read and mark.

No third-party packages: standard library only.
"""

import argparse
import json
import re
import statistics
import sys
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
README = ROOT / "README.md"
DETAIL = ROOT / "docs" / "retrieval-measurements.md"
START = "<!-- MEASUREMENTS:START -->"
END = "<!-- MEASUREMENTS:END -->"


def call(base, path, token=None, payload=None, method=None):
    url = f"{base}{path}"
    data = json.dumps(payload).encode() if payload is not None else None
    request = urllib.request.Request(url, data=data, method=method or ("POST" if data else "GET"))
    request.add_header("Content-Type", "application/json")
    if token:
        request.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(request, timeout=180) as response:
            body = response.read().decode()
            return json.loads(body) if body else {}
    except urllib.error.HTTPError as e:
        detail = e.read().decode()[:300]
        raise SystemExit(f"\n{method or 'GET'} {path} failed: HTTP {e.code}\n{detail}\n")
    except urllib.error.URLError as e:
        raise SystemExit(f"\nCould not reach {url}: {e.reason}\nIs the backend running?\n")


def login(base, username, password):
    response = call(base, "/api/v1/auth/login", payload={"username": username, "password": password})
    token = response.get("accessToken")
    if not token:
        raise SystemExit("Login succeeded but no accessToken came back.")
    return token


def documents(base, token):
    return call(base, "/api/v1/documents/user", token=token).get("data", [])


def reindex_all(base, token):
    docs = documents(base, token)
    if not docs:
        raise SystemExit("No documents indexed for this user - upload one first.")

    print(f"Re-indexing {len(docs)} document(s)…")
    for doc in docs:
        call(base, f"/api/v1/documents/{doc['id']}/reindex", token=token, method="POST")

    for attempt in range(150):
        time.sleep(2)
        current = documents(base, token)
        pending = [d for d in current if d["status"] in ("UPLOADING", "PROCESSING")]
        if not pending:
            failed = [d["filename"] for d in current if d["status"] == "FAILED"]
            if failed:
                print(f"  ! failed: {', '.join(failed)}")
            print("  done.")
            return current
        print(f"  {len(pending)} still indexing… ({attempt * 2}s)")
    raise SystemExit("Timed out waiting for indexing to finish.")


def read_questions(path):
    lines = Path(path).read_text(encoding="utf-8").splitlines()
    return [l.strip() for l in lines if l.strip() and not l.strip().startswith("#")]


def ask(base, token, question, document_id):
    payload = {
        "question": question,
        # a fresh conversation every time: chat memory must not leak between measurements
        "conversationId": str(uuid.uuid4()),
    }
    if document_id:
        payload["documentId"] = document_id

    started = time.time()
    response = call(base, "/api/v1/chat/query", token=token, payload=payload)
    elapsed_ms = int((time.time() - started) * 1000)
    data = response.get("data", {})

    citations = data.get("citations") or []

    return {
        "question": question,
        "answer": (data.get("answer") or "").strip(),
        "grounded": bool(data.get("groundedInDocuments")),
        "weak": bool(data.get("weakMatch")),
        "top": data.get("topSimilarity"),
        "citations": len(citations),
        "ms": data.get("responseTimeMs") or elapsed_ms,
        # the evidence the model actually had, so the answer can be graded against it
        "sources": [
            {
                "file": c.get("fileName"),
                "page": c.get("pageNumber"),
                "score": c.get("similarityScore"),
                "snippet": (c.get("snippet") or "").strip()[:600],
            }
            for c in citations[:3]
        ],
    }


def upsert_readme_row(row):
    if not README.exists():
        print("README.md not found - skipping the table update.")
        return

    text = README.read_text(encoding="utf-8")
    if START not in text or END not in text:
        print("README has no MEASUREMENTS markers - skipping the table update.")
        return

    head, rest = text.split(START, 1)
    block, tail = rest.split(END, 1)

    header = (
        "\n| Config (chunk / overlap) | Chunks | Context reached model | Strong match | "
        "Avg top similarity | Avg latency | Measured |\n"
        "| --- | --- | --- | --- | --- | --- | --- |\n"
    )
    existing = [l for l in block.splitlines() if l.startswith("| ") and "---" not in l and "Config (" not in l]

    label = row.split("|")[1].strip()
    existing = [l for l in existing if l.split("|")[1].strip() != label]
    existing.append(row)

    README.write_text(head + START + header + "\n".join(existing) + "\n" + END + tail, encoding="utf-8")
    print(f"README.md table updated ({len(existing)} configuration(s) recorded).")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--label", required=True, help='e.g. "700 / 350"')
    parser.add_argument("--base", default="http://localhost:8081")
    parser.add_argument("--user", default="alice")
    parser.add_argument("--password", default="secret123")
    parser.add_argument("--questions", default=str(ROOT / "scripts" / "questions.txt"))
    parser.add_argument("--document-id", default=None, help="scope every question to one document")
    parser.add_argument("--reindex", action="store_true", help="re-index before measuring (needed after a chunking change)")
    args = parser.parse_args()

    token = login(args.base, args.user, args.password)
    docs = reindex_all(args.base, token) if args.reindex else documents(args.base, token)
    total_chunks = sum(d.get("totalChunks") or 0 for d in docs)

    questions = read_questions(args.questions)
    if not questions:
        raise SystemExit(f"No questions in {args.questions}")

    print(f"\nAsking {len(questions)} question(s) against {len(docs)} document(s), {total_chunks} chunks\n")

    results = []
    for index, question in enumerate(questions, 1):
        result = ask(args.base, token, question, args.document_id)
        results.append(result)
        mark = "grounded" if result["grounded"] and not result["weak"] else ("weak" if result["grounded"] else "NO CONTEXT")
        top = f"{result['top']:.3f}" if result["top"] is not None else "n/a"
        print(f"  {index:2}. [{mark:>10}] top={top} chunks={result['citations']} {result['ms']}ms  {question[:60]}")

    grounded = [r for r in results if r["grounded"]]
    strong = [r for r in grounded if not r["weak"]]
    tops = [r["top"] for r in results if r["top"] is not None]

    avg_top = f"{statistics.mean(tops):.3f}" if tops else "n/a"
    avg_ms = int(statistics.mean([r["ms"] for r in results]))
    stamp = datetime.now().strftime("%Y-%m-%d")

    row = (
        f"| {args.label} | {total_chunks} | {len(grounded)}/{len(results)} | "
        f"{len(strong)}/{len(results)} | {avg_top} | {avg_ms} ms | {stamp} |"
    )

    print("\n" + row)
    upsert_readme_row(row)

    DETAIL.parent.mkdir(parents=True, exist_ok=True)
    with DETAIL.open("a", encoding="utf-8") as handle:
        handle.write(f"\n\n## {args.label} — {stamp}\n\n")
        handle.write(f"{len(docs)} document(s), {total_chunks} chunks. Mark each answer yourself.\n\n")
        for index, r in enumerate(results, 1):
            top = f"{r['top']:.3f}" if r["top"] is not None else "n/a"
            state = "grounded" if r["grounded"] and not r["weak"] else ("weak" if r["grounded"] else "no context")
            handle.write(f"### {index}. {r['question']}\n\n")
            handle.write(f"- state: **{state}**, top similarity {top}, {r['citations']} chunk(s), {r['ms']} ms\n")
            handle.write(f"- correct? ( ) yes  ( ) partly  ( ) no\n\n")
            handle.write(f"**Answer**\n\n> {r['answer'][:900]}\n\n")

            if r["sources"]:
                handle.write("**Passages the model was given**\n\n")
                for source in r["sources"]:
                    score = f"{source['score']:.3f}" if source["score"] is not None else "n/a"
                    page = source["page"] if source["page"] is not None else "?"
                    handle.write(f"- `{source['file']}` p.{page} (score {score})\n")
                    handle.write(f"  > {source['snippet']}\n")
                handle.write("\n")
            else:
                handle.write("**Passages the model was given:** none — it answered without context.\n\n")
    print(f"Full answers appended to {DETAIL.relative_to(ROOT)} — read them and tick the correctness boxes.")


if __name__ == "__main__":
    main()
