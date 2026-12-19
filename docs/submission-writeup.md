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

A separate planning document, [aws-deployment-plan.md](aws-deployment-plan.md),
compares the realistic AWS options (recommended: a single `$7/mo` Lightsail
instance plus Amazon Bedrock Nova Lite), lists the required provider switch and
evaluation re-run, and records explicit non-actions. **No AWS resource was
created, no credit balance is verified, and no deployment exists.**

## 5. Verification and evaluation results

All checks below were actually executed locally on 2026-12-19. Full details are
in the root `README.md`, [aws-oss-proof.md](aws-oss-proof.md), and
`docs/evaluation/`.

| Check | Result |
| --- | --- |
| Backend tests (`pytest -q`) | **116 passed**; **95.59%** statement coverage (gate 80%) |
| Backend lint (`ruff check app tests evaluation`) | **All checks passed** |
| Frontend tests (`vitest run`) | **76 passed** in 9 test files |
| Frontend coverage | **90.77% statements**, 85.38% branches, 97.56% functions, 93.44% lines |
| Frontend typecheck (`tsc --noEmit`) | **Passed** |
| Frontend production build (`vite build`) | **Passed** with a non-blocking large-chunk warning (main JS 883.24 kB / gzip 274.16 kB; CSS 434.52 kB / gzip 59.97 kB) |
| Astryx doctor (`astryx doctor --built dist`) | **25 pass, 0 fail, 1 warn** (`cli-on-path` environment warning only) |
| Live local integration (fresh run `2026-12-19T05:15:36Z`) | Real Uvicorn + FastAPI + Strands + Ollama, 7 extraction scenarios, 0 rows written by extraction: Tamil 4/4 in 4.772s; Tanglish 4/4 in 3.310s; English 4/4 in 3.134s; missing-field note left `district=null`; two prompt-injection notes produced no extra/decision keys; Coimbatore note left district + size blank in 6.398s; unconfirmed save rejected `422`; confirmed save `201` with `Location`; GET round-trip equal; no raw note in SQLite dump or 1251-byte server log |
| Unavailable-model smoke | Unreachable Ollama host → `503 extraction_unavailable`; note absent from response and 474-byte server log; 0 rows written |
| Live browser QA (Playwright + Chrome + axe-core) | 16 fresh screenshots in `frontend/screenshots/final-demo/`; 0 axe violations across 12 desktop/mobile states; 0 horizontal overflow; 0 console errors; one serious mobile focusability violation found and fixed |
| Silent pitch video | `docs/assets/urimaipath-silent-pitch.mp4`: 1920×1080, 30 fps, 2:37, H.264 video, **no audio stream**; 12 rendered storyboard frames; package in `docs/pitch-package.md` |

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

A fresh evaluation rerun on 2026-12-19 (`2026-12-19T05:13:06Z`) to temporary
output reproduced the same 19 / 20 result, 79 / 80 field accuracy, 53 / 53
evidence validity, and 0 unsupported facts.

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
  surfaced as a missing field rather than guessed. A proposed data model and
  test plan for a principled locative rule is documented in
  [tamil-district-evidence-design.md](tamil-district-evidence-design.md); it
  was not implemented, and no district allowlist or suffix stripping exists in
  the code.
- **Scope:** eligibility assessment, benefit amounts, resource matching,
  prioritization, and household reports are intentionally not implemented.
- **Frontend:** the saved record ID lives in memory only; there is no offline
  queue or idempotency key; the production bundle is a single large chunk
  (non-blocking warning, not optimized in the interest of submission safety).
- **Accessibility:** live axe-core checks pass with zero violations on the
  tested desktop and mobile states, but manual screen-reader and Tamil-language
  usability testing were not performed. The live QA pass found and fixed one
  serious mobile focusability issue (scrollable main content is now
  keyboard-focusable).
- **Cloud:** no AWS cloud service is used or claimed; Strands is used locally.
  The costed deployment plan is a proposal, not a deployment.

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

## 8. Ready-to-paste final submission answers

**Project name:** URIMAIPATH — Winter Relief

**One-line description:** Tamil-first winter-relief intake that turns a
volunteer's free-text note into an editable draft with exact evidence, then
requires explicit human confirmation before saving to SQLite.

**Problem:** Volunteers receive winter-support requests as Tamil, Tanglish, or
English notes and retype them into structured fields. Retyping is slow and
error-prone, and an assistant that invents facts or auto-saves unreviewed data
is worse than manual entry.

**Solution:** A four-step Tamil-first React/Astryx UI backed by FastAPI and
SQLite. An AWS Strands Agents assistant running a local Ollama `qwen3:4b` model
proposes four fields (`district`, `household_size`, `preferred_language`,
`winter_support_needs`) plus verbatim evidence. Python verifies every value
against exact evidence, clears unsupported fields into `missing_fields`, keeps
the draft editable, and writes only confirmed profiles.

**How AWS is used:** The project uses the open-source AWS Strands Agents Python
SDK (`strands-agents[ollama]==1.70.0`) locally through its Ollama provider. No
AWS cloud service, credentials, or deployment is used or claimed. A separate
costed plan for Lightsail + Amazon Bedrock is documented in
[docs/aws-deployment-plan.md](aws-deployment-plan.md); no resources were
created.

**What is working and verified:** Four-step UI, extraction with loading/error
states, editable prefilled draft, missing-field indicators, expandable evidence
panel, explicit confirmation checkbox, SQLite save and retrieval by ID, and a
20-case synthetic evaluation. Local verification: 116 backend tests, 76
frontend tests, Ruff, typecheck, production build, Astryx doctor, live
7-scenario integration, unavailable-model smoke, 16 fresh real-browser
screenshots, and a 2:37 silent pitch video.

**Results:** 19/20 synthetic extraction cases fully passed; 79/80 fields
correct (98.75%); 53/53 returned evidence valid; 0 unsupported facts and 0
prompt-injection violations. The single failure (`tamil_missing_size`) is a
Tamil locative-form conflict between the expected district and the
exact-substring rule; the field is surfaced as missing for manual entry. The
rule was not weakened or hardcoded, and a principled design proposal is in
[docs/tamil-district-evidence-design.md](tamil-district-evidence-design.md).

**Known limitations:** Local unencrypted SQLite prototype; no authentication,
authorization, rate limiting, audit trail, or cloud deployment; model accuracy
limited by `qwen3:4b`; no eligibility, benefit, prioritization, or matching
logic (intentionally out of scope); saved record ID kept in memory only; one
large frontend JS chunk; automated axe checks passed, but manual
screen-reader/Tamil usability testing was not performed.

**Links:** Repository
<https://github.com/sakthimanoj0706/URIMAIPATH-Winter-Relief> · Write-up
`docs/submission-writeup.md` · Proof
`docs/aws-oss-proof.md` · Silent pitch
`docs/assets/urimaipath-silent-pitch.mp4` · Screenshots
`frontend/screenshots/final-demo/`

**Demo video:** A silent, visual-only 2:37 MP4 is exported (no audio stream);
the voiced screen recording is not yet recorded.

**AI tools used:** OpenCode (DeepSeek V4.1 Flash 1214 Free) for implementation,
tests, evaluation runs, documentation, and verification under human direction;
ChatGPT for prior general planning/review assistance; local Ollama `qwen3:4b`
at runtime through Strands. See section 7 for the full disclosure.
