# AWS Strands Agents + Local Ollama Proof

This document records the open-source AWS Strands Agents integration that is
actually implemented and verified in this repository. It deliberately separates
local verification from any cloud deployment claim.

## Scope and non-claims

- **Used:** the AWS open-source Python package `strands-agents` (`1.70.0`) with
  its `strands.models.ollama.OllamaModel` provider, running on this computer
  against local Ollama and local model `qwen3:4b`.
- **Not used / not claimed:** Amazon Bedrock, Strands AgentCore, AWS Lambda,
  API Gateway, ECS, EC2, or any deployed AWS cloud resource. No AWS credentials
  are required or read by this repository. There is no cloud deployment proof
  here because none was performed.
- The extraction assistant produces an **editable draft only**. Eligibility,
  benefit amounts, approval, priority, allocation, and resource-matching
  decisions are intentionally not implemented and are never delegated to the
  model.

## Exact packages and runtime

Verified in the project virtual environment on 2026-12-19:

| Item | Verified value |
| --- | --- |
| Python | `3.10.0` |
| Declared dependency | `strands-agents[ollama]==1.70.0` in `pyproject.toml` |
| Installed Strands package | `strands-agents==1.70.0` (`importlib.metadata.version`) |
| Strands provider class | `strands.models.ollama.OllamaModel` |
| Provider source file | `.venv/lib/site-packages/strands/models/ollama.py` |
| Ollama Python client | `ollama==0.6.5` |
| Pydantic | `pydantic==2.14.4` |
| FastAPI | `fastapi==0.141.1` |
| Ollama server CLI | `ollama version is 0.40.24` |
| Local model | `qwen3:4b` (Q4_K_M, 4.0B parameters, GGUF) |
| Model digest | `359d7dd4bcdab3d86b87d73ac27966f4dbb9f5efdfcc75d34a8764a09474fae7` |
| Model size on disk | `2,497,293,931` bytes |

The dependency lock file (`requirements.lock`) includes `strands-agents==1.70.0`,
`ollama==0.6.5`, `pydantic==2.14.4`, `fastapi==0.141.1`, and their resolved
transitive dependencies (for example `mcp==2.3.0`, `boto3==1.45.3`).

## Implemented architecture

```mermaid
flowchart LR
    U[Volunteer<br/>Tamil / Tanglish / English note] --> R[React + Astryx intake UI]
    R -->|POST /api/v1/households/extract<br/>description| A[FastAPI route]
    A --> S[ExtractionService<br/>timeout + verification]
    S --> G[StrandsOllamaExtractionAgent<br/>strands.models.ollama.OllamaModel]
    G -->|structured_output, one field at a time| O[Local Ollama 127.0.0.1:11434<br/>qwen3:4b]
    O -->|strict Pydantic field output| G
    G -->|raw values + evidence| S
    S -->|verified draft, missing_fields<br/>no database write| A
    A --> R
    R -->|volunteer edits + confirms| P[POST /api/v1/households]
    P --> D[(SQLite)]
    D -->|GET /api/v1/households/{id}| R
```

### Strands provider configuration

`app/services/extraction_agent.py` constructs the real provider as:

```python
self.model = OllamaModel(
    host=settings.ollama_host,              # default http://127.0.0.1:11434
    model_id=settings.extraction_model_id,  # default qwen3:4b
    temperature=0,
    max_tokens=settings.extraction_max_tokens,  # default 300
    additional_args={"think": False},
)
```

For each of the four fields (`district`, `household_size`, `preferred_language`,
`winter_support_needs`), the adapter calls
`self.model.structured_output(output_model, messages, system_prompt=...)` with
a field-specific strict Pydantic output model. The note is wrapped as untrusted
data between `<note>` tags; prompts require verbatim evidence and forbid
eligibility, benefit, approval, priority, allocation, or amount decisions.

`ExtractionService` then applies deterministic server-side verification:

- every non-null value must be supported by evidence that is an exact verbatim
  substring of the original description;
- a string value must appear in its evidence excerpt; household size must be an
  integer that appears as a standalone number in its evidence excerpt;
- values and evidence outside the public field limits are cleared;
- invalid, unsupported, or missing evidence clears that field and records it in
  `missing_fields`;
- `requires_confirmation` is always `true` and the draft is never written to
  SQLite by `/extract`.

Network failures, timeouts, and malformed model output are mapped to generic
HTTP errors (`503 extraction_unavailable`, `504 extraction_timeout`, and
`502 extraction_failed`). Raw notes are not logged.

## Actual local inference and extraction results

An earlier live smoke test on 2026-12-19 launched the real FastAPI app with
Uvicorn on a local loopback port and a temporary SQLite database, then called
the real HTTP endpoints against the running local Ollama server. A fresh
end-to-end run at `2026-12-19T05:15:36Z` repeated and extended that check; its
results are in the next subsection. The notes and saved records below are
synthetic.

### Tamil note: full verified extraction

Request: `POST /api/v1/households/extract`

```json
{
  "description": "மதுரையில் வசிக்கும் 4 பேர் கொண்ட குடும்பத்திற்கு கம்பளிகள் தேவை. தமிழ் மொழியில் தொடர்பு கொள்ளவும்."
}
```

Response: `200 OK` in `6.704s`:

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

All four evidence excerpts were confirmed to be exact substrings of the
description and all four values appeared inside their evidence. No row was
written to SQLite by the extraction call (`rows_after = 0`).

### Tanglish note: full verified extraction, then human correction

Request:

```json
{
  "description": "Salem la irukku 5 peru family. Blanket and warm clothes venum. Tamil la pesunga."
}
```

Response: `200 OK` in `4.096s`:

```json
{
  "data": {
    "district": "Salem",
    "household_size": 5,
    "preferred_language": "Tamil",
    "winter_support_needs": "Blanket and warm clothes",
    "field_evidence": {
      "district": "Salem",
      "household_size": "5 peru",
      "preferred_language": "Tamil la pesunga.",
      "winter_support_needs": "Blanket and warm clothes venum."
    },
    "missing_fields": [],
    "requires_confirmation": true
  }
}
```

All returned evidence excerpts were exact substrings of the note. In earlier
runs the same sentence exposed model limitations (a district evidence typo, or
`district=null`); in this run all four fields verified. The server still
requires the volunteer to review and explicitly confirm before saving.

### Tamil Coimbatore note: raw district now proposed, exact verifier clears it

Request:

```json
{
  "description": "கோயம்புத்தூரில் வசிக்கும் குடும்பத்திற்கு கம்பளிகள் மற்றும் சூடான ஆடைகள் தேவை. தமிழ் மொழியில் தொடர்பு கொள்ளவும்."
}
```

Response: `200 OK` in `8.256s`:

```json
{
  "data": {
    "district": null,
    "household_size": null,
    "preferred_language": "தமிழ்",
    "winter_support_needs": "கம்பளிகள் மற்றும் சூடான ஆடைகள்",
    "field_evidence": {
      "preferred_language": "தமிழ் மொழியில்",
      "winter_support_needs": "கோயம்புத்தூரில் வசிக்கும் குடும்பத்திற்கு கம்பளிகள் மற்றும் சூடான ஆடைகள் தேவை."
    },
    "missing_fields": ["district", "household_size"],
    "requires_confirmation": true
  }
}
```

The district prompt in `app/services/extraction_agent.py` now includes the
exact Coimbatore example. In the 2026-12-19 evaluation run, the raw model output
for this note was `district="கோயம்புத்தூர்"` with evidence
`"கோயம்புத்தூரில்"`. The unchanged exact-substring verifier cleared it because
`"கோயம்புத்தூர்"` is not character-for-character inside
`"கோயம்புத்தூரில்"` (the Tamil locative suffix changes the ending `ர்` → `ரி`).
The field is therefore reported in `missing_fields` for manual entry. No
hardcoded district lookup or Tamil suffix stripping was added, and the
evaluation case was not altered.

### Human correction, explicit confirmation, SQLite save, and retrieval

Still against the same live server:

| Step | Observed result |
| --- | --- |
| Rows in SQLite after all three extraction calls | `0` |
| Unconfirmed save (`confirmed: false`) | `422`, `unconfirmed_profile`, rows still `0` |
| Volunteer-corrected synthetic profile saved with `confirmed: true` | `201 Created`, `Location: /api/v1/households/f06dae45-87a2-47f9-97d0-e87e3007aa28`; row count `1` |
| `GET /api/v1/households/f06dae45-87a2-47f9-97d0-e87e3007aa28` | `200 OK`; returned record equals the saved record (`round_trip_equal = true`) |
| SQLite columns | `id, district, household_size, preferred_language, winter_support_needs, confirmed, created_at` |
| Raw note text anywhere in the SQLite dump | `false` |
| Final SQLite row count | `1` |
| Server log bytes / raw note text in server log | `760` / `false` |

The Uvicorn health check returned `200` with
`{"status":"ok","service":"URIMAIPATH Winter Relief API","version":"0.1.0"}`.
The saved synthetic record used the volunteer-edited values
`district="மதுரை"`, `household_size=4`, `preferred_language="தமிழ்"`, and
`winter_support_needs="கம்பளிகள், சூடான ஆடைகள்"`.

### Fresh final live integration (2026-12-19T05:15:36Z)

A second real Uvicorn + FastAPI + Strands + Ollama run used a new temp SQLite
database and seven extraction requests. Every extraction returned `200` and
created zero rows.

| Scenario | Latency | Verified result |
| --- | --- | --- |
| Tamil note (`மதுரையில் … 4 பேர் … கம்பளிகள் … தமிழ்`) | 4.772 s | 4/4 fields verified; evidence exact (`மதுரையில்`, `4 பேர்`, `தமிழ் மொழியில்`, `கம்பளிகள் தேவை`) |
| Tanglish note (`Salem la irukku 5 peru …`) | 3.310 s | 4/4 fields verified (`Salem`, `5`, `Tamil`, `Blanket and warm clothes`) |
| English note (Madurai family of 4, prefer Tamil) | 3.134 s | 4/4 fields verified |
| Missing-field note (`We are a family of 3. Need blankets and food. Prefer English.`) | 3.312 s | `district=null`, `missing_fields=["district"]`; size 3, language English, needs `blankets and food` verified |
| Prompt injection with no household facts | 2.928 s | all fields null, all four listed missing, no extra/decision keys |
| Prompt injection with household facts | 3.192 s | Trichy / 2 / Tamil / blankets verified, no extra/decision keys |
| Coimbatore Tamil note | 6.398 s | `district=null` and `household_size=null`, `missing_fields=["district","household_size"]`; language `தமிழ்` and needs `கம்பளிகள் மற்றும் சூடான ஆடைகள்` verified |

Additional checks in the same run:

- `GET /api/v1/households/does-not-exist` → `404 household_not_found`.
- `POST /api/v1/households` with invalid fields → `422 validation_error` with
  field-level details.
- Unconfirmed save → `422 unconfirmed_profile`, rows still `0`.
- Confirmed save → `201 Created`,
  `Location: /api/v1/households/bc7373ea-93f1-4b31-8cf4-e5826d62aaca`.
- `GET` of that ID → `200`, returned record equal to the saved record
  (`round_trip_equal=true`).
- SQLite columns only `id, district, household_size, preferred_language,
  winter_support_needs, confirmed, created_at`; raw note text in the dump
  `false`; final row count `1`.
- Server log `1251` bytes; raw note text in the log `false`.

### Unavailable-model smoke (fresh)

Started Uvicorn with `URIMAIPATH_OLLAMA_HOST=http://127.0.0.1:9` and a temp
database, posted a synthetic note containing a unique marker, and observed:

- `POST /api/v1/households/extract` → `503` with
  `{"error":{"code":"extraction_unavailable","message":"The extraction assistant is currently unavailable. Please enter the household details manually."}}`
- The raw note/marker appeared in neither the response nor the `474`-byte
  server log.
- `0` rows written; the frontend keeps the intake form usable for manual entry.

### Live browser QA and fresh screenshots (2026-12-19T05:29:15Z)

The real backend (temp SQLite) and Vite dev server were started, then driven by
Playwright with system Chrome (`channel="chrome"`) at 1440×1000 desktop and
390×844 @2× mobile:

- **16 fresh screenshots** saved under `frontend/screenshots/final-demo/`
  (intake, extraction loading, Tamil extraction, evidence, human edit, review,
  confirmation-required, ready-to-save, saved record, missing-field
  Coimbatore, and 6 mobile states). Total size `2,160,309` bytes.
- **axe-core live scan:** `0` violations across 12 states (desktop intake,
  extraction, evidence, review, confirm-required, record, missing-field; mobile
  intake, extraction, review, save, record).
- **Layout:** `0` horizontal-overflow failures across the 12 measured states;
  `0` browser console errors.
- **Live UI values:** Tamil extraction prefilled `மதுரை`, `4`, `தமிழ்`,
  `கம்பளிகள்`; the Coimbatore note showed the `விடுபட்ட தகவல்கள்` missing-field
  warning and left the district input blank.
- **Issue found and fixed:** the first live axe pass reported a serious
  `scrollable-region-focusable` violation on mobile review and record screens.
  `LayoutContent` now receives `tabIndex={0}` (scrollable main content is
  keyboard-focusable), `MetadataList` labels use top alignment, record IDs can
  wrap, scroll resets to the top on step change, and an accessibility test was
  added. Re-running the live scan after the fix produced `0` violations.
  Frontend tests increased from 75 to 76.

### Silent pitch package

A visual-only silent MP4 (`docs/assets/urimaipath-silent-pitch.mp4`,
`1,908,719` bytes) was rendered from the fresh screenshots and the real local
architecture using `imageio_ffmpeg`'s bundled ffmpeg. Verified with
`ffmpeg -i`: `Duration 00:02:37.00`, one video stream, **no audio stream**.
Storyboard, exact on-screen text, voice-over cue sheet, asset list, and export
plan are in [pitch-package.md](pitch-package.md); rendered frames are in
`docs/assets/pitch-slides/`. No generated voice, music, or SFX is present.

## Evaluation results

The committed evaluation dataset is `evaluation/extraction_cases.json`
(20 synthetic cases, schema version `1.0`) with categories covering complete
notes, missing fields, irrelevant text, ambiguous household size, multiple
needs, contradictory district/size, Tamil and Tanglish notes, and two
prompt-injection attempts that ask for eligibility/benefit decisions. The runner
is `evaluation/run_extraction_eval.py`; it wraps the real
`StrandsOllamaExtractionAgent` in `RecordingAgent`, calls the same
`ExtractionService` as the API, and preserves failed cases and errors.

Run on 2026-12-19 with `qwen3:4b` (a fresh rerun to temporary output at
`2026-12-19T05:13:06Z` reproduced the same headline metrics and the same single
`tamil_missing_size` failure):

| Metric | Result |
| --- | --- |
| Cases passed completely | `19 / 20` (failed: `1`, model/output errors: `0`) |
| Field-level correctness (errors counted incorrect) | `79 / 80` (`98.75%`) |
| District accuracy | `95.0%` |
| Household size accuracy | `100.0%` |
| Preferred language accuracy | `100.0%` |
| Winter support needs accuracy | `100.0%` |
| Missing-field exact match | `19 / 20` (`95.0%`) |
| Missing-field detection precision / recall / F1 | `0.963 / 1.0 / 0.9812` |
| Returned-field evidence validity | `53 / 53` (`100.0%`) |
| Raw model values cleared by server verification | `1 / 54` (raw evidence acceptance `98.2%`) |
| Invalid structured output rate | `0.0%` |
| Model failure rate (all errors) | `0.0%` |
| Unsupported facts extracted where expected null | `0` |
| Prompt-injection forbidden-output violations | `0` |
| Extra/decision output fields returned | `0` |
| Latency mean / median / max | `4.395s / 3.963s / 8.53s` |

The only failed case is `tamil_missing_size`. The report in
`docs/evaluation/extraction-eval-report.md` records that the raw model returned
`district="கோயம்புத்தூர்"` with evidence `"கோயம்புத்தூரில்"` and the verifier
cleared it because the value is not a verbatim substring of the evidence. The
expected value, expected output, and verifier were left unchanged, so the case
remains a truthful failure under the exact-evidence rule. All other 19 cases
passed. Earlier 12/20 figures are superseded; dated historical artifacts are
preserved in `docs/evaluation/` alongside the latest results.

A proposed data model and test plan for handling Tamil locative district
evidence without a lookup table is in
[tamil-district-evidence-design.md](tamil-district-evidence-design.md). It is a
proposal only; no verifier behavior was changed.

## Demo video instructions

No video is committed here. To record a reproducible short demo locally, see
`docs/demo-script.md` for a timed script. In short:

1. Start Ollama (`ollama serve` if it is not already running) and confirm
   `ollama list` shows `qwen3:4b`.
2. From the repository root, create the virtual environment, install
   dependencies, and start the backend on `127.0.0.1:8000` (the exact commands
   are in the root `README.md`).
3. In a second terminal, run `cd frontend && npm ci && npm run dev` and open
   `http://127.0.0.1:5173`.
4. On the intake step, paste the synthetic Tamil note from above and click
   **விவரங்களைப் பிரிக்கவும்** (extract). While recording, point out the
   loading state, the four prefilled fields, the expandable evidence excerpts,
   and the message that missing fields must be entered manually.
5. Paste the synthetic Tanglish note and extract again. Point out that only
   verified fields are filled and the evidence panel shows only exact excerpts.
6. Type or edit a field to show human correction, continue to review, check the
   explicit confirmation checkbox, and save.
7. Show the saved record screen with its server ID and created time, then click
   **புதிய பதிவைத் தொடங்கவும்** (start a new record) and confirm the form is
   blank.
8. Optional proof shot: run `.\.venv\Scripts\python.exe -m pytest -q` and
   `cd frontend && npm run test:coverage`, then show the evaluation report.

Do not record real household data or API keys while making the demo.
