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

The live smoke test on 2026-12-19 launched the real FastAPI app with Uvicorn on
a local loopback port and a temporary SQLite database, then called the real HTTP
endpoints against the running local Ollama server. The notes and saved record
below are synthetic.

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

## Evaluation results

The committed evaluation dataset is `evaluation/extraction_cases.json`
(20 synthetic cases, schema version `1.0`) with categories covering complete
notes, missing fields, irrelevant text, ambiguous household size, multiple
needs, contradictory district/size, Tamil and Tanglish notes, and two
prompt-injection attempts that ask for eligibility/benefit decisions. The runner
is `evaluation/run_extraction_eval.py`; it wraps the real
`StrandsOllamaExtractionAgent` in `RecordingAgent`, calls the same
`ExtractionService` as the API, and preserves failed cases and errors.

Run on 2026-12-19 with `qwen3:4b`:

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
