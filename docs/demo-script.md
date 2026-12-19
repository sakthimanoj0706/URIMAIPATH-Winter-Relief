# URIMAIPATH — Winter Relief Demo Video Script

**Target length:** 2 minutes 50 seconds (hard limit 3:00).
**Format:** screen recording of the actual running software with voice-over.
Use synthetic notes only; never show real household data, secrets, or `.env`.

> **Recorded-video status:** the full voiced screen recording is still to be
> recorded. A silent, visual-only 2:37 MP4 built from fresh real screenshots and
> the real local architecture is already exported at
> `docs/assets/urimaipath-silent-pitch.mp4`; its storyboard, exact on-screen
> text, voice-over cue sheet, and transitions are in
> [pitch-package.md](pitch-package.md).

**Before recording (not in the 3-minute timer):**

1. Start Ollama and confirm the model exists:
   `ollama list` shows `qwen3:4b`; open `http://127.0.0.1:11434` health check or
   simply rely on the app.
2. From `D:\URIMAIPATH-WINTER-HACKS`, run
   `.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000`.
3. In a second terminal, run `cd frontend` then `npm run dev`, and open
   `http://127.0.0.1:5173`.
4. Have the synthetic notes in this script ready to paste. Close unrelated tabs
   and notifications. Do a practice extraction so the model is warm.

---

## 0:00–0:20 — Problem and user (20s)

**On screen:** the app open on Step 1 (வீட்டு விவரங்கள்), blank form.

**Voice-over:**
"Volunteers collecting winter-relief requests get free-form notes in Tamil,
Tanglish, or English. Retyping those notes is slow and easy to get wrong.
URIMAIPATH is a Tamil-first intake assistant that proposes structured fields,
shows exact evidence from the note, and lets the volunteer review, edit, and
explicitly confirm before anything is saved."

## 0:20–0:45 — Show the technical stack briefly (25s)

**On screen:** switch to the terminal and run:

```powershell
ollama list
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

If the backend is already running, show its terminal window and the browser
Network tab or health check at `http://127.0.0.1:8000/health`.

**Voice-over:**
"FastAPI and SQLite own validation and persistence. The extraction assistant is
built on the AWS open-source Strands Agents SDK, using its Ollama provider to
call a local Qwen3 4-billion model. This is a local integration only — no AWS
cloud service is called. The model only extracts candidate fields; Python
verifies every value against verbatim evidence."

## 0:45–1:30 — Tamil note extraction and evidence (45s)

**On screen:** back in the browser on Step 1. Paste into the description box:

```text
மதுரையில் வசிக்கும் 4 பேர் கொண்ட குடும்பத்திற்கு கம்பளிகள் தேவை. தமிழ் மொழியில் தொடர்பு கொள்ளவும்.
```

Click **விவரங்களைப் பிரிக்கவும்**. Show the loading state, then the prefilled
fields and the success banner. Click the evidence expander
**AI ஆதாரச் சான்றுகளைக் காட்டு** to show the exact excerpts.

**Voice-over:**
"Here is a synthetic Tamil note. The assistant sends it through Strands to local
Qwen, returning one strict structured output per field. The backend checks that
every value is backed by an exact substring of the note. The form is prefilled
with Madurai, household size four, Tamil as the preferred language, and
blankets as the need. Opening the evidence shows the exact source words. The
volunteer can edit any field, and the draft is not saved yet."

## 1:30–2:05 — Tanglish note, manual correction, and missing-field discipline (35s)

**On screen:** replace the note with:

```text
Salem la irukku 5 peru family. Blanket and warm clothes venum. Tamil la pesunga.
```

Click **விவரங்களைப் பிரிக்கவும்** again and show the updated fields. Edit one
field by hand (for example change the needs to "Blanket, warm clothes") to
demonstrate human correction. If the model marks a field missing, type the
missing value to show the indicator clearing.

**Voice-over:**
"Tanglish works too. Extracted values replace matching fields, but anything the
assistant cannot verify stays missing and is flagged for manual entry. If Ollama
is unavailable or returns bad output, the app shows a safe error and falls back
to manual entry. Here I am correcting the volunteer-controlled draft by hand —
the model never decides eligibility, benefits, or priority."

## 2:05–2:35 — Explicit confirmation, save, and retrieval (30s)

**On screen:** click **சரிபார்த்து தொடரவும்**, show the Review step, click
**உறுதிப்படுத்தச் செல்லவும்**. On Step 3, try clicking **வீட்டுப் பதிவைச் சேமி**
before checking the box to show the validation message, then check the
confirmation checkbox and click save. Show the saved record screen with its ID
and creation time. Click **புதிய பதிவைத் தொடங்கு** to show the blank form.

**Voice-over:**
"Moving to review, the volunteer sees the final summary. Saving is impossible
without the explicit confirmation checkbox. Once confirmed, FastAPI returns
201 with a record ID, and the app retrieves the saved record from SQLite by ID.
Starting a new record clears the form."

## 2:35–2:55 — Verification and evaluation proof (20s)

**On screen:** show the terminal output of the test and evaluation commands, or
switch to the evaluation report:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
npm --prefix frontend run test
```

Show `docs/evaluation/extraction-eval-report.md` (19/20 passed, 79/80 fields,
100% returned evidence validity).

**Voice-over:**
"Verification passed locally: 116 backend tests with 95.59% coverage, 76
frontend tests, typecheck, build, and Ruff. The live 20-case synthetic
evaluation passed 19 cases with 98.75% field accuracy and 100% evidence
validity. The one failure is a documented Coimbatore Tamil locative-form
mismatch between the expected value and the exact-evidence rule; it is reported
as a missing field for manual entry, not hidden."

## 2:55–3:00 — Close (5s)

**On screen:** app title or repo URL.

**Voice-over:**
"It is a working local hackathon prototype, not production-ready. Thank you."

---

**Recording checks:** total runtime ≤ 3:00; actual software visible while
speaking; no screenshots-only slides; no real personal data; any AI assistance
and the local-only AWS Strands integration are described honestly.
