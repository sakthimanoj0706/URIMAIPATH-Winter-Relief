# URIMAIPATH — Winter Relief Submission Write-up

**Project:** URIMAIPATH — Winter Relief
**Participant:** Solo developer
**Event:** Winter Hacks 2026
**Repository:** <https://github.com/sakthimanoj0706/URIMAIPATH-Winter-Relief>
**Status:** Working local hackathon prototype; no production or cloud deployment.

## 1. Problem and intended user

Community volunteers collect winter-relief requests as free-form Tamil,
Tanglish, or English notes. Retyping those notes into structured fields is slow
and error-prone, especially for volunteers who work across Tamil and English.
At the same time, an assistant that silently invents facts or auto-saves
unreviewed data would be worse than manual entry.

**Intended user:** a community volunteer doing household winter-support intake.
**Intended beneficiary:** a household seeking winter support, represented only by
synthetic data in this prototype.

The project deliberately does **not** decide eligibility, benefit amounts,
approval, priority, allocation, or scheme rules. No government rules or
assistance amounts are invented or encoded.

## 2. Solution and user workflow

The app guides a volunteer through four Tamil-first steps:

1. **Household details (வீட்டு விவரங்கள்):** the volunteer pastes a free-text
   note in Tamil, Tanglish, or English and chooses **விவரங்களைப் பிரிக்கவும்**.
   The assistant proposes fields and exact evidence excerpts. Every proposed
   field remains editable, missing or rejected fields are flagged for manual
   entry, and the evidence panel shows the exact source text for each verified
   field. If the model is unavailable or fails, a safe error banner tells the
   volunteer to enter the details manually and the form stays usable.
2. **Review (சரிபார்ப்பு):** the volunteer reviews a read-only summary and can go
   back to edit.
3. **Confirm and save (உறுதிப்படுத்திச் சேமி):** the volunteer must check an
   explicit confirmation checkbox before the profile is sent to
   `POST /api/v1/households`. The draft is never auto-saved.
4. **Saved record (சேமிக்கப்பட்ட பதிவு):** the app fetches the saved profile by
   ID and shows the server-stored values, record ID, and created time.

Server-side, Python owns validation, evidence verification, and SQLite
persistence. The model only extracts candidate fields from the note.

## 3. Technical architecture

```text
React 19 + TypeScript + Vite + Astryx (frontend/)
        |  POST /api/v1/households/extract { description }
        v
FastAPI (app/api/routes/households.py)
        v
ExtractionService (timeout + deterministic evidence verification)
        v
StrandsOllamaExtractionAgent
  strands.models.ollama.OllamaModel.structured_output per field
        v
Local Ollama 127.0.0.1:11434 — qwen3:4b
        |
        | raw value + evidence (strict Pydantic models)
        v
ExtractionService verifies evidence -> verified draft + missing_fields (no DB write)
        |
        v
Editable intake form -> review -> explicit confirmation
        |  POST /api/v1/households { ..., confirmed: true }
        v
SQLite households table <--- GET /api/v1/households/{id}
```

Key implementation points:

- **Backend:** Python 3.10, FastAPI `0.141.1`, Pydantic `2.14.4`, Uvicorn
  `0.52.4`. SQLite uses parameterized queries only.
- **Extraction agent:** `strands-agents[ollama]==1.70.0` calls local Ollama
  through `strands.models.ollama.OllamaModel` with one strict Pydantic output
  model per field (`district`, `household_size`, `preferred_language`,
  `winter_support_needs`). Config: `temperature=0`, `max_tokens=300`,
  `additional_args={"think": False}`.
- **Verification:** the note is untrusted data in the prompt. For every returned
  value, the evidence must be an exact substring of the original note and each
  string value must appear verbatim inside its evidence. Household size must
  be a standalone integer from 1 to 50. Unsupported or missing evidence clears
  the field and lists it in `missing_fields`. `requires_confirmation` is always
  `true`. Rejection/error responses never echo the raw note, and raw notes are
  not logged.
- **Error handling:** model failures map to generic `503 extraction_unavailable`,
  `504 extraction_timeout`, or `502 extraction_failed` responses; the frontend
  keeps the manual-entry form usable.
- **Frontend:** React 19, TypeScript 7.1.2, Vite 8.4.4, Vitest 5.1.2, and Astryx
  `0.7.28` with a local `winter-relief` theme and bundled Noto Sans Tamil font.
  Tabs/focus order, validation focus, alert semantics, and axe-core checks are
  covered by tests.
- **Evaluation:** `evaluation/extraction_cases.json` has 20 synthetic cases and
  `evaluation/run_extraction_eval.py` runs the real agent and verification
  service while preserving failures and raw-output inspection.

## 4. Where AWS is used

**Used:** the open-source AWS Strands Agents Python SDK
(`strands-agents[ollama]==1.70.0`) from the AWS Strands Agents project
(<https://github.com/strands-agents/sdk-python>), specifically its
`strands.models.ollama.OllamaModel` provider.

This is a local integration: Strands runs on the participant's computer and
calls local Ollama (`qwen3:4b`). **Not used:** Amazon Bedrock, AgentCore, AWS
Lambda, API Gateway, ECS, EC2, or any other AWS cloud service. No AWS
credentials are required or read, and no cloud deployment is claimed. Detailed
proof (package version, provider configuration, live responses, evaluation
metrics) is in [aws-oss-proof.md](aws-oss-proof.md).

## 5. Verification and evaluation results

All checks below were actually executed locally on 2026-12-19. Full details are
in the root `README.md`, [aws-oss-proof.md](aws-oss-proof.md), and
`docs/evaluation/`.

| Check | Result |
| --- | --- |
| Backend tests (`pytest -q`) | **116 passed**; **95.59%** statement coverage (gate 80%) |
| Backend lint (`ruff check app tests evaluation`) | **All checks passed** |
| Frontend tests (`vitest run`) | **75 passed** in 9 test files |
| Frontend coverage | **90.67% statements**, 85.65% branches, 97.53% functions, 93.37% lines |
| Frontend typecheck (`tsc --noEmit`) | **Passed** |
| Frontend production build (`vite build`) | **Passed** with a non-blocking large-chunk warning (main JS 883.07 kB / gzip 274.14 kB; CSS 434.52 kB / gzip 59.97 kB) |
| Astryx doctor (`astryx doctor --built dist`) | **25 pass, 0 fail, 1 warn** (`cli-on-path` environment warning only) |
| Live local integration | Real Uvicorn + FastAPI + Strands + Ollama: Tamil 4/4 verified fields in 6.704s; Tanglish 4/4 in 4.096s; zero DB rows written by extraction; unconfirmed save rejected `422`; confirmed save `201` with `Location`; GET round-trip equal; no raw note in SQLite dump or server log (760-byte log) |

### Fresh live extraction evaluation (2026-12-19, `qwen3:4b`)

| Metric | Result |
| --- | --- |
| Fully passed cases | **19 / 20** |
| Failed mismatch cases / model errors | **1 / 0** |
| Field-level accuracy | **79 / 80 = 98.75%** |
| District / household size / language / needs accuracy | 95% / 100% / 100% / 100% |
| Missing-field exact match | 19 / 20 (95%) |
| Returned-field evidence validity | 53 / 53 (100%) |
| Raw model values cleared by server verification | 1 / 54 (raw evidence acceptance 98.2%) |
| Unsupported facts extracted | 0 |
| Prompt-injection forbidden-output violations | 0 |
| Invalid structured output rate / model failure rate | 0% / 0% |
| Latency mean / median / max | 4.395s / 3.963s / 8.53s |

**Failed case:** `tamil_missing_size` only. The district prompt now contains
the exact Coimbatore example and the live model returns
`district="கோயம்புத்தூர்"` with evidence `"கோயம்புத்தூரில்"`. The unchanged
exact-substring verifier clears it because `"கோயம்புத்தூர்"` is not a
character-for-character substring of `"கோயம்புத்தூரில்"` (Tamil locative
inflection changes the ending). The expected value and evaluation case were not
altered, no district lookup or suffix stripping was added, and the case is
reported honestly as a failure. The draft lists `district` in `missing_fields`
so the volunteer can enter it manually. The prompt fix itself is verified by
the raw model output; the end-to-end contradiction between that expected pair
and the exact-evidence rule remains a documented open decision.

Earlier 19/20 benchmark artifacts are preserved under dated filenames in
`docs/evaluation/`; older 12/20 figures from earlier drafts are superseded.

## 6. Limitations

- **Prototype security:** there is no authentication, authorization, rate
  limiting, audit trail, CSRF protection, or production deployment hardening.
  CORS/security headers/TLS termination/reverse proxy configuration are not
  implemented. Run locally only.
- **Data storage:** SQLite is local and unencrypted; real household personal
  data must not be entered. Tests, evaluation, and demos use synthetic data.
- **Model accuracy:** extraction depends on a small local model (`qwen3:4b`)
  and can be slow or inaccurate. Every draft requires human review and editing.
- **Exact-evidence limitation:** Tamil inflected forms can fail the
  verbatim-substring rule (the Coimbatore case above). This is intentionally
  surfaced as a missing field rather than guessed.
- **Scope:** eligibility assessment, benefit amounts, resource matching,
  prioritization, and household reports are intentionally not implemented.
- **Frontend:** the saved record ID lives in memory only; there is no offline
  queue or idempotency key; the production bundle is a single large chunk
  (non-blocking warning, not optimized in the interest of submission safety).
- **Cloud:** no AWS cloud service is used or claimed; Strands is used locally.

## 7. AI coding tools disclosure

- **OpenCode** (AI coding harness) running the **DeepSeek V4.1 Flash 1214 Free**
  model was used under human direction for implementation, tests, evaluation
  runs, documentation, and repository verification.
- **ChatGPT** was used for general planning and review assistance where
  relevant.
- **Ollama / Qwen (`qwen3:4b`)** is the local language model used at runtime by
  the product's extraction assistant; it only proposes candidate fields and
  evidence and never decides eligibility or assistance.
- The participant directed the work, chose the scope, and remains responsible
  for reviewing, demoing, and submitting it. AI assistance is not presented as
  manually authored work.
