# URIMAIPATH - Winter Relief

Tamil-first household winter-support intake with an AWS Strands Agents + local
Ollama extraction assistant, a React/Astryx volunteer UI, and a FastAPI +
SQLite backend.

> **Status:** local hackathon prototype for Winter Hacks 2026. The extraction
> assistant returns an editable draft only; eligibility, benefit amounts,
> approval, priority, allocation, and resource-matching rules are not
> implemented. Nothing is deployed to AWS or any other cloud in this repository.

## Overview

Community volunteers often collect winter-relief requests as free-form Tamil,
Tanglish, or English notes. Retyping those notes into structured fields is slow
and error-prone, especially for volunteers working across Tamil and English.

This repository implements the first two steps of that workflow:

1. A volunteer can paste a household description in Tamil, Tanglish, or English.
2. An AWS Strands Agents assistant calls a local Ollama `qwen3:4b` model to
   propose structured fields and exact evidence excerpts.
3. The backend deterministically verifies the draft and marks fields that are
   missing or unsupported.
4. The volunteer reviews, corrects, and explicitly confirms the profile before
   it is saved to SQLite and retrieved by ID.

The UI is Tamil-first and built with Astryx components and a local
`winter-relief` theme. The backend owns validation, evidence verification, and
persistence; the language model never decides eligibility or benefits.

## Problem

Community volunteers need a simple, trustworthy way to understand household
winter-support needs, prioritize assistance, and match available resources.
Free-text intake is natural for households and volunteers, but unstructured
notes are hard to validate, search, or act on. A useful assistant must speed up
data entry **without inventing facts** or silently saving unconfirmed data.

## What works today

- Tamil-first four-step intake UI: household details, review, explicit
  confirmation/save, and saved record retrieval.
- AI-assisted extraction from a free-text note (Tamil, Tanglish, or English)
  with loading state and duplicate-request guard.
- Editable prefilled draft: extracted values populate the form, but every field
  remains editable before review and save.
- Missing-field indicators when the assistant cannot verify a field, plus a
  manual-entry fallback if Ollama is unavailable or returns bad output.
- Expandable evidence panel showing the exact source excerpt for each verified
  field.
- Server-side verification of every extracted value against verbatim evidence
  from the original note.
- Explicit confirmation checkbox requirement before `POST /api/v1/households`.
- SQLite persistence and `GET /api/v1/households/{id}` retrieval.
- Synthetic 20-case extraction evaluation with per-case failure reporting.
- 116 backend tests, 76 frontend tests, and a fresh live local verification of
  the real Strands + Ollama path (7 extraction scenarios, save/retrieve,
  error-envelope, unavailable-model, and raw-note/log checks).
- Fresh final demo screenshots from the running app in
  [`frontend/screenshots/final-demo/`](frontend/screenshots/final-demo/)
  (16 PNGs: desktop 1440×1000 and mobile 390×844 @2×) and a silent visual-only
  2:37 pitch video at
  [`docs/assets/urimaipath-silent-pitch.mp4`](docs/assets/urimaipath-silent-pitch.mp4).
- An accessibility QA pass fixed one serious axe finding on mobile (the
  scrollable main content is now keyboard-focusable) and reset scroll position
  on step changes.

## Architecture

```text
Volunteer (Tamil / Tanglish / English note)
        |
        v
React 19 + TypeScript + Vite + Astryx UI (frontend/)
        |
        | POST /api/v1/households/extract { description }
        v
FastAPI route (app/api/routes/households.py)
        |
        v
ExtractionService (timeout + server-side evidence verification)
        |
        v
StrandsOllamaExtractionAgent
  strands.models.ollama.OllamaModel.structured_output per field
        |
        v
Local Ollama at http://127.0.0.1:11434 using qwen3:4b
        |
        | raw values + evidence (strict Pydantic output models)
        v
ExtractionService verifies evidence -> verified draft + missing_fields
        |
        | never writes to SQLite
        v
Editable intake form -> review -> explicit confirmation
        |
        | POST /api/v1/households { ..., confirmed: true }
        v
SQLite households table <--- GET /api/v1/households/{id} --- saved record UI
```

See [docs/aws-oss-proof.md](docs/aws-oss-proof.md) for the exact Strands
package, provider configuration, live extraction output, architecture diagram,
evaluation metrics, and demo-video instructions.

## Technology stack

| Layer | Choices |
| --- | --- |
| Backend | Python 3.10, FastAPI `0.141.1`, Pydantic `2.14.4`, pydantic-settings `2.13.0`, Uvicorn `0.52.4` |
| Persistence | SQLite (standard library `sqlite3`, parameterized queries) |
| AI extraction | `strands-agents[ollama]==1.70.0` (`strands.models.ollama.OllamaModel`), `ollama==0.6.5` Python client, local Ollama `0.40.23` with `qwen3:4b` (Q4_K_M) |
| Frontend | React `19`, TypeScript `7.1.2`, Vite `8.4.4`, Vitest `5.1.2`, Testing Library, axe-core |
| UI system | `@astryxdesign/core` `0.7.28`, `@astryxdesign/theme-neutral` `0.7.28`, local `winter-relief` theme, Figtree + Noto Sans Tamil |
| Tests and quality | pytest `9.0.2`, pytest-cov `7.1.0`, Ruff `0.15.20`, Vitest/V8 coverage, `tsc --noEmit`, Astryx doctor |
| AWS open source | AWS Strands Agents SDK, used locally through its Ollama provider |

## API

Base URL in local development: `http://127.0.0.1:8000`.

### `POST /api/v1/households/extract`

Request body:

```json
{
  "description": "மதுரையில் வசிக்கும் 4 பேர் கொண்ட குடும்பத்திற்கு கம்பளிகள் தேவை. தமிழ் மொழியில் தொடர்பு கொள்ளவும்."
}
```

Successful response (`200`):

```json
{
  "data": {
    "district": "மதுரை",
    "household_size": 4,
    "preferred_language": "தமிழ்",
    "winter_support_needs": "கம்பளிகள்",
    "field_evidence": {
      "district": "மதுரையில்",
      "household_size": "4 பேர்",
      "preferred_language": "தமிழ் மொழியில்",
      "winter_support_needs": "கம்பளிகள் தேவை"
    },
    "missing_fields": [],
    "requires_confirmation": true
  }
}
```

Behavior and guarantees:

- Never persists the draft or creates a household row.
- `field_evidence` is present only for verified fields. Each excerpt is an
  exact verbatim substring of the original description, and each string value
  must appear in its excerpt. `household_size` must be a whole number from 1 to
  50 appearing as a standalone number in its excerpt.
- Invalid or absent evidence clears that field and adds it to `missing_fields`
  (ordered `district`, `household_size`, `preferred_language`,
  `winter_support_needs`). `requires_confirmation` is always `true`.
- The note is treated as untrusted data in prompts. The model is never asked to
  decide eligibility, benefits, approval, priority, allocation, or amounts, and
  the Pydantic output models reject extra keys.
- Errors use the common envelope `{ "error": { "code", "message", "details?" } }`:
  `422 validation_error` for invalid input, `503 extraction_unavailable` when
  Ollama cannot be reached, `504 extraction_timeout` when the extraction times
  out, and `502 extraction_failed` for malformed or unparsable model output.
  Error bodies never include raw descriptions, model internals, or server
  details.
- Raw descriptions are not logged. Default timeout is 30 seconds.

### `POST /api/v1/households`

Request body:

```json
{
  "district": "மதுரை",
  "household_size": 4,
  "preferred_language": "தமிழ்",
  "winter_support_needs": "கம்பளிகள், சூடான ஆடைகள்",
  "confirmed": true
}
```

Returns `201 Created` with a `Location: /api/v1/households/{id}` header and:

```json
{
  "data": {
    "id": "f06dae45-87a2-47f9-97d0-e87e3007aa28",
    "district": "மதுரை",
    "household_size": 4,
    "preferred_language": "தமிழ்",
    "winter_support_needs": "கம்பளிகள், சூடான ஆடைகள்",
    "confirmed": true,
    "created_at": "2026-12-19T04:42:01.722785Z"
  }
}
```

Validation mirrors the UI limits: non-empty trimmed strings, district ≤ 100
characters, preferred language ≤ 50, winter support needs ≤ 1000, household
size a strict integer 1–50, and `confirmed` must be `true`. Extra fields are
rejected.

### `GET /api/v1/households/{id}`

Returns the saved record in `{ "data": HouseholdRecord }`, or `404
household_not_found` for an unknown ID. Storage failures return a generic `500`
without internal details.

### `GET /health`

Returns `200` with service status, name, and version. The root route `/`
preserves the original scaffold response `Hello, World!`.

## Local setup

### Prerequisites

- Python 3.10 or newer
- Node.js 22.13 or newer (verified on Node 24.22.1) and npm
- [Ollama](https://ollama.com/) installed and able to run a local model

### 1. Pull the local model and start Ollama

```powershell
ollama pull qwen3:4b
ollama serve
```

If Ollama is already installed as a background service, `ollama serve` may not
be needed. Confirm `http://127.0.0.1:11434` is reachable.

### 2. Backend

From the repository root (`D:\URIMAIPATH-WINTER-HACKS` in the verified setup):

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

For a locked environment, `requirements.lock` records the fully resolved
dependency set used for verification. The main dependencies are pinned in
`pyproject.toml`, including `strands-agents[ollama]==1.70.0`.

Optional backend environment variables (prefix `URIMAIPATH_`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `URIMAIPATH_DATABASE_PATH` | `data/urimaipath.db` | SQLite database file |
| `URIMAIPATH_OLLAMA_HOST` | `http://127.0.0.1:11434` | Local Ollama server |
| `URIMAIPATH_EXTRACTION_MODEL_ID` | `qwen3:4b` | Local Ollama model |
| `URIMAIPATH_EXTRACTION_TIMEOUT_SECONDS` | `30` | Extraction timeout (`>0`, `≤120`) |
| `URIMAIPATH_EXTRACTION_MAX_TOKENS` | `300` | Maximum output tokens per field (`32–2048`) |

### 3. Frontend

In a second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. Vite proxies `/api` to `http://127.0.0.1:8000`.
For a built deployment, set `VITE_API_BASE_URL` to the API origin if it is not
same-origin; see `frontend/.env.example` and `frontend/README.md`.

## Commands

Backend (from repository root):

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ruff check app tests evaluation
.\.venv\Scripts\python.exe -m compileall -q app tests evaluation
```

Frontend (from `frontend/`):

```powershell
npm run typecheck
npm test
npm run test:coverage
npm run build
npx astryx doctor --built dist
```

Evaluation (from repository root, with Ollama running and `qwen3:4b` pulled):

```powershell
.\.venv\Scripts\python.exe evaluation\run_extraction_eval.py
```

The evaluation writes `docs/evaluation/extraction-eval-results.json` and
`docs/evaluation/extraction-eval-report.md`. Use `--json-out` and
`--markdown-out` to save a new run separately without replacing earlier
benchmarks. On Windows PowerShell, prefix with `$env:PYTHONIOENCODING='utf-8';`
if Tamil output appears garbled in the console.

## Tests and verification status

Verified on 2026-12-19 in this workspace:

| Check | Result |
| --- | --- |
| Backend `pytest -q` | `116 passed`; `95.59%` statement coverage (gate `80%`) |
| Backend Ruff (`ruff check app tests evaluation`) | `All checks passed!` |
| Backend `compileall` | exit `0` |
| Frontend `tsc --noEmit` | pass |
| Frontend `vitest run` | `9` test files, `76 passed` |
| Frontend coverage | `90.77%` statements, `85.38%` branches, `97.56%` functions, `93.44%` lines |
| Frontend `vite build` | pass (non-blocking chunk-size warning: main JS `883.24 kB` / gzip `274.16 kB`; CSS `434.52 kB` / gzip `59.97 kB`) |
| `astryx doctor --built dist` | `25` pass, `0` fail, `1` warn (`cli-on-path` environment warning only) |
| Live local stack | Fresh real Uvicorn + Strands/Ollama run on 2026-12-19: Tamil, Tanglish, and English notes each verified 4/4 fields; missing-field note left district blank; two prompt-injection notes produced no extra/decision fields; Coimbatore note left district + size blank with valid evidence; all extraction calls wrote `0` rows; unconfirmed save `422`; confirmed save `201` + `Location`; GET round-trip equal; no raw note in SQLite dump or `1251`-byte server log; details in [docs/aws-oss-proof.md](docs/aws-oss-proof.md) |
| Unavailable-model smoke | Ollama pointed at unreachable `http://127.0.0.1:9`: extract returned `503 extraction_unavailable`, response and `474`-byte server log contained no note text, `0` rows written |
| Live browser QA (Playwright + system Chrome, axe-core) | 16 fresh screenshots captured from the running app; `0` axe violations across 12 desktop/mobile states; `0` horizontal overflow and `0` console errors; `1` mobile issue found and fixed (scrollable main content focusability) |

Fresh final-demo screenshots are in
[`frontend/screenshots/final-demo/`](frontend/screenshots/final-demo/), and the
capture harness observed Tamil extraction (`மதுரை`, `4`, `தமிழ்`,
`கம்பளிகள்`), the missing-field warning on the Coimbatore note, saving with
explicit confirmation, retrieval, and a mobile session at 390×844.

Backend tests cover request/response schemas, evidence verification, Tamil and
Tanglish extraction paths, missing fields, invalid-evidence rejection, mocked
agent behavior, Ollama unavailability, timeouts, malformed output,
prompt-injection resistance, the never-persist guarantee for `/extract`, and
the existing household create/retrieve contracts. Frontend tests cover the
description/extract controls, loading and duplicate guards, prefilled editable
fields, missing-field indicators, evidence expansion, extraction errors with
manual fallback, explicit confirmation, duplicate-save prevention, persistence,
retrieval, and axe accessibility checks.

## Extraction evaluation

The dataset `evaluation/extraction_cases.json` contains 20 synthetic cases:
complete Tamil/Tanglish/English notes, missing district/size/language/needs,
irrelevant input, ambiguous and contradictory size/location, multiple needs,
Tamil/Tanglish missing fields, and prompt-injection attempts that demand
eligibility or benefit decisions.

Latest local run on 2026-12-19 with `qwen3:4b` (see
`docs/evaluation/extraction-eval-report.md` and
`docs/evaluation/extraction-eval-results.json`; a fresh rerun at
`2026-12-19T05:13:06Z` to a temporary output reproduced the same headline
metrics):

- `19 / 20` cases fully passed; `1` failed (`tamil_missing_size`); `0` model or
  structured-output errors.
- Field-level correctness: `79 / 80` (`98.75%`) — district `95%`, household
  size `100%`, preferred language `100%`, needs `100%`.
- Missing-field exact match: `19 / 20` (`95%`); precision / recall / F1
  `0.963 / 1.0 / 0.9812`.
- Returned-field evidence validity: `53 / 53` (`100%`); `1 / 54` raw values was
  cleared by server verification (raw evidence acceptance `98.2%`).
- Unsupported facts extracted: `0`; prompt-injection forbidden-output
  violations: `0`; extra/decision output fields: `0`.
- Latency mean/median/max: `4.395s / 3.963s / 8.53s`.

The remaining `tamil_missing_size` failure is a documented conflict between
the expected output and the unchanged exact-substring evidence rule, not a
model miss on this run:

- The district prompt now includes the exact Coimbatore example, and the live
  model returns raw `district="கோயம்புத்தூர்"` with evidence
  `"கோயம்புத்தூரில்"`.
- `"கோயம்புத்தூர்"` is not a character-for-character substring of
  `"கோயம்புத்தூரில்"` because the Tamil locative suffix changes the ending
  (`ர்` → `ரி`). The backend therefore clears `district`, lists it in
  `missing_fields`, and the volunteer can enter it manually.
- The evaluation case's expected value, the evaluation case's expected
  output, and the exact-evidence verifier were all left unchanged as
  instructed; no hardcoded district lookup or suffix stripping was added.
- A proposed data model and test plan for a principled locative-evidence rule
  is documented, without implementation, in
  [docs/tamil-district-evidence-design.md](docs/tamil-district-evidence-design.md).
  It separates the verbatim excerpt from the base value, flags derived values
  for explicit volunteer confirmation, and requires Tamil-speaker review before
  any verifier change.

Earlier benchmark artifacts are preserved separately in `docs/evaluation/`:
the 2026-12-18 initial run (`-initial`), the 2026-12-18 rerun (`-rerun`), and
the dated 2026-12-19 Coimbatore run. Older `12/20` figures in prior drafts are
superseded and have been removed from this document.

## AWS open source explanation

[AWS Strands Agents](https://github.com/strands-agents/sdk-python) is an
open-source agent framework. This project consumes the real PyPI package
`strands-agents[ollama]==1.70.0` and uses the framework's built-in
`strands.models.ollama.OllamaModel` provider to make structured model calls
against a **local** Ollama server. The backend pin, import, provider
construction, live outputs, and evaluation are documented in
[docs/aws-oss-proof.md](docs/aws-oss-proof.md).

This is an AWS open-source SDK integration, not an AWS cloud deployment. No
Amazon Bedrock, AgentCore, Lambda, or other AWS service is called, and no AWS
credentials are needed. A costed, gated deployment plan (Lightsail + Bedrock,
prerequisites, security controls, and explicit non-actions) is in
[docs/aws-deployment-plan.md](docs/aws-deployment-plan.md); no AWS resource was
created.

## Project structure

```text
app/
  api/routes/           FastAPI routes: health, households, extraction
  core/                 Settings and application errors
  db/                   SQLite gateway
  schemas/              Pydantic household and extraction schemas
  services/             Household persistence, extraction agent/service
tests/
  unit/                 Schema, service, agent tests
  integration/          API and SQLite tests, including extraction endpoint
evaluation/
  extraction_cases.json Synthetic 20-case dataset
  run_extraction_eval.py Real-agent evaluation runner
docs/
  aws-oss-proof.md      Strands/Ollama proof, live results, demo steps
  aws-deployment-plan.md Costed Lightsail + Bedrock plan; no resources created
  tamil-district-evidence-design.md  Proposed locative-evidence model + tests
  pitch-package.md      Storyboard, exact text, cue sheet, silent MP4 export
  assets/               Silent 2:37 pitch MP4 and rendered slides
  submission-writeup.md Problem, architecture, AWS usage, results, limits, AI disclosure
  demo-script.md        Timed three-minute demo script using the running app
  evaluation/           Latest report and JSON plus dated historical artifacts
  releases/0.1.0/       Historical backend foundation TDD evidence
team-progress.md        Hackathon OS progress, verification audit, AI-use log
frontend/
  screenshots/final-demo/  16 fresh desktop + mobile captures (2026-12-19)
  src/api/              Typed fetch client and ApiError mapping
  src/lib/              Validation, extraction helpers, labels, save failures
  src/screens/          Intake, Review, Save, Record Astryx screens
  src/themes/           Local winter-relief Astryx theme
  src/                  App, tests, axe accessibility tests
pyproject.toml          Pinned Python dependencies and pytest/ruff config
requirements.lock       Resolved Python environment
```

## Known limitations

- Eligibility assessment, benefit amounts, resource matching, prioritization,
  and household reports are not implemented. The assistant must not and does
  not make those decisions.
- Extraction accuracy is limited by the local `qwen3:4b` model. The latest
  synthetic run passes 19/20 cases; the remaining `tamil_missing_size` case
  exposes a conflict between the expected base district `கோயம்புத்தூர்` and
  the locative evidence `கோயம்புத்தூரில்` under exact-substring verification
  (the raw model now returns both). Resolving that case requires an explicit
  product decision to change the expected pair or add a narrowly specified
  Tamil morphology rule; neither was done here. A human must review and edit
  every draft.
- The app has no authentication, authorization, rate limiting, or production
  hardening. It is intended for local hackathon demonstration only.
- SQLite is local and unencrypted; do not enter real household personal data
  into this prototype.
- The frontend keeps the saved record ID in memory only, supports no lookup by
  arbitrary ID, and has no offline queue or idempotency key for duplicate save
  protection across lost responses.
- The Vite `/api` proxy is for local development; production serving requires
  same-origin or `VITE_API_BASE_URL` configuration.
- No AWS or other cloud deployment was performed. A real deployment would
  require the approval and provider-switch steps in
  [docs/aws-deployment-plan.md](docs/aws-deployment-plan.md).
- Live browser QA found and fixed one serious accessibility issue (scrollable
  main content was not keyboard-focusable on mobile). No automated axe rule can
  replace manual screen-reader or Tamil-language usability testing, which was
  not performed.

## AI-tool disclosure

This project was developed with AI coding assistance (OpenCode using the
DeepSeek V4.1 Flash 1214 Free model) under human direction for implementation,
tests, evaluation, and documentation. ChatGPT was used for general planning
and review assistance where relevant. The extraction assistant uses a local
Ollama `qwen3:4b` model through AWS Strands Agents. All test runs, evaluation
metrics, and live results reported here were executed locally; AI assistance
is not a substitute for human review, security auditing, or verification of
the code, and no production deployment is claimed. See
[docs/submission-writeup.md](docs/submission-writeup.md) for the full
disclosure and `team-progress.md` for the AI-use log.
