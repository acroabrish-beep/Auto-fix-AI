# AutoFix Campus LMS

A self-contained training LMS for automotive classes, built inside `web-app`:
bilingual (English / አማርኛ) lessons, a class-grounded RAG tutor, instructor
authoring and grading, and a 3D practical workshop.

All vehicle readings, OBD-II codes and tool results are **simulated training
data** — never real vehicle data. AI answers come only from uploaded class
material; when the material does not contain an answer the tutor refuses
honestly instead of inventing one.

## Routes

| Route | Purpose |
|-------|---------|
| `/campus` | Student hub: join a class, read materials, take quizzes, launch tasks, see feedback. Instructor/Admin role switch shows the staff panels. |
| `/campus/workshop` | 3D campus workshop, default task. |
| `/campus/workshop/:taskId` | A specific guided task (`oil_filter_change`, `battery_service`, `spark_plug_replace`, `brake_pad_replace`, `electrical_multimeter`, `obd2_diagnosis`). |
| `/campus/tutor` | Full-page class-grounded RAG tutor. |

Routes are public demos and do not require Appwrite login. A role switcher
(Student / Instructor / Admin) and language switcher live in the campus header.

## Data and isolation

- Campus state is persisted locally with Zustand under `autofix.campus.v1`.
- Students only see classes they joined (invite code), plus those classes'
  materials, published quizzes and their own attempts.
- Instructors/Admins see every class. RAG retrieval still filters by a single
  class id; materials from other classes are never searched even when present in
  the browser.
- Seeded demo classes (`AUTO-201`, `AUTO-202`), materials, quizzes and one
  submitted attempt are clearly demo data, not real student records.

### Security scope

The campus routes are a public training demo: roles are switched locally and all
campus records live in this browser's `localStorage`. Client-side store guards
(staff-only authoring, attempt ownership, enrollment checks) are defense in
depth, not a multi-user authorization boundary. The deployed API endpoints are
stateless: they process only materials supplied in the request, enforce
single-class retrieval, and persist nothing. Do not upload confidential student
records or other sensitive personal data. A production multi-tenant LMS would
need authenticated sessions and server-side membership checks.

## Practical task engine

Each task is data-driven: steps declare `preconditions`, `requiredTool`,
`targetPart`, `isSafetyStep`, points/penalty, and bilingual hints/errors. A step
advances only for the correct tool on the correct part. Wrong actions deduct
points and are logged without advancing. Matching a future step while an
intervening safety step is incomplete records a safety violation and blocks
progress. Attempts keep a timestamped log for instructor replay.

## API (`web-app/server.ts`)

The campus UI calls an Express-compatible API. In development Vite proxies
`/api` to `http://localhost:8787`; in production the same server can host the
built SPA.

| Endpoint | Behavior |
|----------|----------|
| `POST /api/campus/extract-pdf` | Multipart `file`: extracts real page text from PDF (`pdf-parse`), DOCX (`mammoth`, explicit page breaks), TXT/MD/CSV. Returns `{ pages: [{ page, text }] }`. Scanned/image PDFs return an honest 422; no text is invented. |
| `POST /api/campus/suggest-quiz` | Body `{ material: { title, unit, language, pages } }`. Uses Gemini only from the supplied pages. Without `GEMINI_API_KEY` it returns 503 and generates nothing. Drafts require instructor approval before students see them. |
| `POST /api/campus/rag-answer` | Body `{ query, classId, language, materials }`. Runs the deterministic, class-isolated RAG core and returns `{ answer, citations, grounded, refusedReason }`. Works offline with no API key. |
| `GET /api/campus/health` | Reports whether quiz suggestion is configured (never returns the key). |

Run it:

```powershell
cd web-app
npm run api        # API on http://localhost:8787 (api-server.ts)
npm run dev        # Vite on http://localhost:5173 (proxies /api)
```

`GEMINI_API_KEY` and `GEMINI_MODEL` are server-only environment variables. Never
place them in `VITE_*` variables.

On Vercel the same Express app is exposed as Node functions through
`web-app/api/campus/*.ts`; `web-app/vercel.json` includes the pdf.js worker,
fonts, cmaps and wasm assets needed for serverless PDF text extraction. Set
`GEMINI_API_KEY` in the Vercel project environment to enable quiz suggestions.

## Offline behavior

Materials, lessons, quizzes, attempts and the 3D workshop run from local
storage. The header shows an offline banner when the browser is offline. Tutor
answers use the local deterministic retrieval engine, so they still work
without a network; quiz suggestion and PDF extraction require the server and
fail honestly when it is unavailable.
