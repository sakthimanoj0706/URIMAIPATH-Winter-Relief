# Team Progress File

Owner: Solo developer (participant)
Last updated: 2026-12-19
Challenge Mode: on

## The event
- Name: Winter Hacks 2026 (source: prior project records / `README.md`)
- Length: UNKNOWN — no event schedule in the repository
- Theme or track: UNKNOWN — project targets winter-relief intake
- Submission deadline: UNKNOWN — no deadline document found in the repository
- Judging time: UNKNOWN — no judging schedule found in the repository
- Requirement noted in the final-build brief: repository must be public
- OpenCode setup: OpenCode CLI with shell access verified in the final-build session; coding model DeepSeek V4.1 Flash 1214 Free
- Hackathon OS: Skill loaded from the OpenCode skills path; this file is updated at the repository root
- Team size: 1 (solo developer)

## Verified project context
- Project: URIMAIPATH — Winter Relief
- Purpose: Tamil-first household winter-support intake. Volunteers enter Tamil,
  Tanglish, or English household descriptions; an AWS Strands Agents assistant
  with local Ollama/Qwen proposes structured fields and exact evidence; FastAPI
  verifies evidence; the volunteer edits and explicitly confirms before SQLite
  persistence.
- Confirmed AWS integration: open-source Python package `strands-agents`
  (`1.70.0`) using `strands.models.ollama.OllamaModel` against local Ollama
  (`qwen3:4b` at `http://127.0.0.1:11434`). No AWS cloud service, credentials,
  or deployment are used.
- Scope boundary: the model never decides eligibility, benefit amounts,
  approval, priority, allocation, or scheme rules; none of those are
  implemented.
- Data: tests, evaluation, screenshots, and live demos use synthetic data only.

## Current stack actually present and verified
- Backend: Python `3.10.0`, FastAPI `0.141.1`, Pydantic `2.14.4`,
  pydantic-settings `2.13.0`, Uvicorn `0.52.4`, SQLite via stdlib `sqlite3`.
- Extraction: `strands-agents[ollama]==1.70.0`, `ollama==0.6.5` Python client,
  local Ollama `0.40.24`, model `qwen3:4b` digest `359d7dd...74fae7`.
- Frontend: React `19`, TypeScript `7.1.2`, Vite `8.4.4`, Vitest `5.1.2`,
  Testing Library, axe-core, Astryx `0.7.28` with local `winter-relief` theme
  and Noto Sans Tamil font.
- Evaluation: `evaluation/extraction_cases.json` (20 synthetic cases, schema
  version 1.0) and `evaluation/run_extraction_eval.py`.

## Current stage
- Stage: final submission polish and evidence refresh, awaiting participant
  approval to commit/push and to record the voiced demo or submit.
- Branch: `main`; remote `origin` at
  `https://github.com/sakthimanoj0706/URIMAIPATH-Winter-Relief.git`.
- Local and remote `main` are aligned at `08ff3fe`
  (`feat: complete URIMAIPATH Winter Relief submission`), repo verified public
  on GitHub on 2026-12-19.
- Final-milestone changes are **uncommitted** in the working tree pending
  explicit participant approval: accessibility fixes in 5 frontend files, new
  demo screenshots, docs (Tamil design proposal, AWS deployment plan, pitch
  package), and the silent pitch MP4/slides. No commit or push was made.

## Verification audit (latest, 2026-12-19)

| Check | Command | Result | Verdict |
|---|---|---|---|
| Backend tests | `.\.venv\Scripts\python.exe -m pytest -q` | `116 passed`; `95.59%` coverage | PASS |
| Backend lint | `.\.venv\Scripts\python.exe -m ruff check app tests evaluation` | `All checks passed!` | PASS |
| Backend compile | `.\.venv\Scripts\python.exe -m compileall -q app tests evaluation` | exit 0 | PASS |
| Frontend tests | `npm --prefix frontend run test` | 9 files, `76 passed` | PASS |
| Frontend coverage | `npm --prefix frontend run test:coverage` | 90.77% stmts, 85.38% branches, 97.56% funcs, 93.44% lines | PASS |
| Frontend typecheck | `npm --prefix frontend run typecheck` | exit 0 | PASS |
| Frontend build | `npm --prefix frontend run build` | built; non-blocking large-chunk warning (JS 883.24 kB, CSS 434.52 kB) | PASS |
| Astryx doctor | `npm run astryx -- doctor --built dist` (in `frontend/`) | 25 pass, 0 fail, 1 warn (`cli-on-path`) | PASS |
| Ollama health | `GET http://127.0.0.1:11434/api/tags` | reachable; `qwen3:4b` present | PASS |
| Live extraction eval | `evaluation/run_extraction_eval.py` | `19 / 20` cases; `79 / 80` fields (98.75%); 0 errors; fresh temp rerun `05:13:06Z` identical | 1 known failure |
| Live integration (fresh) | real Uvicorn + Strands/Ollama + temp SQLite, `05:15:36Z` | 7 extraction scenarios (Tamil/Tanglish/English 4/4 fields, missing-field, 2 prompt-injection, Coimbatore partial); 0 rows from extraction; unconfirmed 422; confirmed 201; GET round-trip equal; no raw note in DB dump or 1251-byte log | PASS |
| Unavailable-model smoke | Uvicorn with `URIMAIPATH_OLLAMA_HOST=http://127.0.0.1:9` | `503 extraction_unavailable`; note absent from response and 474-byte log; 0 rows | PASS |
| Live browser QA | Playwright + system Chrome + axe-core against real app | 16 fresh screenshots (`05:29:15Z`); 0 axe violations over 12 states; 0 horizontal overflow; 0 console errors | PASS after fix |
| Silent pitch export | `imageio_ffmpeg` bundled ffmpeg | 1920×1080, 30 fps, `00:02:37.00`, H.264 video, no audio stream, 1,908,719 bytes | PASS |

### Remaining evaluation failure
- Case: `tamil_missing_size`.
- Input (synthetic): `கோயம்புத்தூரில் வசிக்கும் குடும்பத்திற்கு கம்பளிகள் மற்றும் சூடான ஆடைகள் தேவை. தமிழ் மொழியில் தொடர்பு கொள்ளவும்.`
- The district prompt now contains this exact example. The live model returns
  raw `district="கோயம்புத்தூர்"` with evidence `"கோயம்புத்தூரில்"`.
- The unchanged exact-substring verifier clears the district because
  `"கோயம்புத்தூர்"` is not a character-for-character substring of
  `"கோயம்புத்தூரில்"` (Tamil locative inflection). The case expectation and
  the exact-evidence rule conflict for this pair.
- The verifier, schema security settings, and evaluation case expected output
  were preserved. No hardcoded district lookup or suffix stripping was added.
  Resolution requires an explicit product decision.
- Proposed (not implemented) design: `docs/tamil-district-evidence-design.md`
  separates the verbatim evidence excerpt from a base value, marks any
  locative-derived value for explicit volunteer confirmation, requires a
  reviewed closed suffix table instead of a district allowlist, and lists unit,
  API, evaluation, and UI test cases. Awaiting Tamil-speaker review and
  participant approval before any code change.

## Security and hygiene status
- `.gitignore` covers Python caches, `.venv`, `node_modules`, build/coverage
  output, `.coverage`, local databases, and `.env` files.
- No `.env` file is present; `frontend/.env.example` documents frontend
  variables only.
- No credentials, API keys, or real household records are present in project
  files. Tests and evaluation use synthetic notes.
- SQLite persistence stores only the four confirmed profile fields, `confirmed`,
  and metadata; the raw free-text description is never stored.
- Raw descriptions are not logged; extraction errors return generic envelopes.
- No authentication, authorization, rate limiting, audit logging, or production
  deployment hardening exists. Repository visibility was verified `public` via
  the GitHub API on 2026-12-19.

## Where we are
| Ch | Chapter | Output | Status |
|---|---|---|---|
| 1 | Set up the hackathon workspace | Team Progress File / workspace | done with caveat: event schedule and deadline UNKNOWN |
| 2 | Understand the rules and how you're judged | Event brief | in progress — public-repo requirement noted; official rules/judging criteria not in repo |
| 3 | Pick the right problem | Decision note | done — problem and intended user documented in README/write-up |
| 4 | Check the problem is real | Proof list | partial — problem rationale documented; no user interviews or external proof recorded |
| 5 | Split the roles in your team | Team roles sheet | done — solo developer |
| 6 | Decide what to build first | Product brief | done — intake → extraction → edit → confirm → SQLite → retrieve |
| 7 | Plan the tech | Tech plan | done — FastAPI/SQLite/Strands/Ollama/React/Astryx |
| 8 | Build it step by step | Build plan and first version | done — working local application |
| 9 | Add AI only where it helps | AI feature plan | done — extraction draft only; no eligibility decisions |
| 10 | Fix bugs and test | Test list | done — 116 backend + 76 frontend tests passing; 19/20 live eval with documented Coimbatore limitation; live browser axe pass found and fixed a mobile focusability issue |
| 11 | Make the demo and pitch land | Demo plan and pitch scripts | done for package — 16 fresh screenshots, 2:37 silent pitch MP4 + storyboard/cue sheet (`docs/pitch-package.md`); voiced screen recording still to record by participant |
| 12 | Answer the judges, then learn | Judge Q&A bank and retro | not started — final submission actions remain with participant |

## The clock
- Event length, start/end, deadline, judging time: UNKNOWN in repository records.
- No hour-based plan is claimed as verified.

## Decisions recorded in the final-build session
- Apply only the instructed minimal Tamil district prompt fix; preserve the
  schema security settings and exact evidence verification.
- Do not alter the evaluation case expected output.
- Keep the `tamil_missing_size` failure visible and explain the raw-model versus
  verifier conflict honestly rather than weakening verification or hardcoding
  a lookup.
- Preserve historical evaluation artifacts under dated filenames and refresh
  the published reports/README metrics to the latest run.
- Investigate the frontend bundle warning but avoid risky broad refactoring
  before submission.
- Commit and push to existing `origin/main` only after checks pass; never force
  push.
- Final milestone: keep the exact-evidence verifier unchanged and present the
  Tamil locative design as a proposal with test cases.
- Final milestone: AWS deployment is a costed plan only; no billable resources,
  IAM changes, credentials, or deployment without explicit approval.
- Final milestone: silent pitch is visual-only (max 2:40, actual 2:37), uses
  real screenshots and real local architecture, and contains no generated
  audio.
- Final milestone: commit/push requires explicit participant approval; changes
  remain unstaged/uncommitted.

## AI-use log
| Date | Tool/model | What it was used for | What a person checked/changed |
|---|---|---|---|
| 2026-12-17 | OpenCode / DeepSeek V4.1 Flash 1214 Free | Repository inspection and initial audit | Audit findings reviewed; superseded by later builds |
| 2026-12-18 | OpenCode / DeepSeek V4.1 Flash 1214 Free | Backend, frontend, extraction integration, tests, evaluation runner and initial docs under participant direction | Participant directed scope; results reproduced locally |
| 2026-12-18 | Local Ollama `qwen3:4b` via Strands | Runtime extraction evaluation and synthetic extraction checks | Synthetic cases only; human review required for drafts |
| 2026-12-19 | OpenCode / DeepSeek V4.1 Flash 1214 Free | Tamil district prompt fix, regression tests, live re-verification, integration check, docs refresh, release preparation | Live model output inspected; Coimbatore verifier conflict documented; checks re-run |
| 2026-12-19 | Local Ollama `qwen3:4b` via Strands | Fresh 20-case evaluation and live FastAPI integration | 19/20 pass; one documented failure surfaced, not hidden |
| 2026-12-19 | OpenCode / DeepSeek V4.1 Flash 1214 Free | Final milestone: Tamil locative design proposal, AWS deployment feasibility plan, live browser QA, accessibility fixes, fresh screenshots, silent pitch MP4/storyboard, docs refresh | Verifier behavior unchanged; no AWS resources created; screenshots use synthetic data; silent video verified no audio stream; participant to review before commit/push |
| 2026-12-19 | Local Ollama `qwen3:4b` via Strands | Fresh 7-scenario live integration + unavailable-model smoke + browser-driven UI captures | All results recorded from local runs; Coimbatore case shown as blank field with volunteer fallback |
| General | ChatGPT | General planning and review assistance where relevant | Participant responsible for final review and submission |

## Skills practised
- [x] Check before you trust
- [x] Design the workflow
- [x] Use AI responsibly
- [x] Fix bad answers fast
- [ ] Ask well
- [ ] Pick the right AI tool
- [ ] Set the AI workspace up once

## Unknown or unverified information
- Event length, deadline, judging time, official judging criteria, and required
  submission form: UNKNOWN in repository records.
- GitHub repository visibility: verified `public`, `default_branch=main`, last
  release commit `08ff3fe5c18e83e3248c72b1de501376253801b7` on 2026-12-19.
- Demo video: the 2:37 silent visual-only MP4 is exported; the voiced screen
  recording described in `docs/demo-script.md` is not yet recorded.
- Production deployment, authentication, authorization, and rate limiting: not
  implemented and not claimed.
- AWS account, credit balance, Bedrock model access, and any public URL: not
  available or verified in this workspace; no cloud resource was created.
- Manual screen-reader and Tamil-language usability testing: not performed;
  automated axe checks passed only on the tested states.
- Git: final-milestone changes are uncommitted; commit/push not authorized yet.

## Sources inspected
- `README.md`, `docs/aws-oss-proof.md`, `docs/aws-deployment-plan.md`,
  `docs/tamil-district-evidence-design.md`, `docs/pitch-package.md`,
  `docs/evaluation/*`, `frontend/README.md`
- `app/` backend source and tests, `frontend/src/` and frontend tests
- `evaluation/extraction_cases.json`, `evaluation/run_extraction_eval.py`
- `frontend/screenshots/final-demo/` (16 fresh captures), `docs/assets/`
- Live command outputs from the 2026-12-19 verification sessions (pytest, ruff,
  compileall, vitest, coverage, tsc, vite build, astryx doctor, Ollama API,
  fresh 7-scenario Uvicorn integration, unavailable-model smoke, Playwright +
  axe browser QA, ffmpeg stream inspection)
