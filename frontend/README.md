# URIMAIPATH — Winter Relief Frontend

Tamil-first household intake and save flow for the URIMAIPATH Winter Relief
service. Built with React 19, TypeScript, Vite 8, and Astryx (`@astryxdesign/core`).

## Screens and flow

1. **Household Intake** (`src/screens/IntakeStep.tsx`) — collects district,
   household size (whole number, 1–50), preferred language, and winter-support
   needs. All fields are required and validated before leaving the step; the
   first invalid field receives focus. A free-text description panel above the
   form calls `POST /api/v1/households/extract` (Tamil/Tanglish/English),
   prefills verified fields, flags missing fields, shows expandable evidence
   excerpts, and leaves every field editable. If extraction fails, an error
   banner explains the manual-entry fallback and the form stays usable. The
   draft is never saved by extraction.
2. **Profile Review** (`src/screens/ReviewStep.tsx`) — read-only summary of the
   draft via `MetadataList`. “Edit details” returns to intake with values kept.
3. **Save** (`src/screens/SaveStep.tsx`) — requires the explicit confirmation
   checkbox before `POST /api/v1/households`. Shows in-flight loading, blocks
   duplicate submits, and surfaces API/network errors in an alert banner with
   server field details mapped back to the form and confirmation controls.
4. **Household Record** (`src/screens/RecordStep.tsx`) — fetches the saved
   record with `GET /api/v1/households/{id}` and displays the server-stored data
   (including the record ID and created time). Load errors show an alert banner
   with a retry action; “Start new record” resets to a blank intake.

## Requirements

- Node.js 22.13 or newer (verified on Node 24.22.1)
- FastAPI backend running at `http://127.0.0.1:8000` for live use:
  `python -m uvicorn app.main:app --host 127.0.0.1 --port 8000` from the
  repository root

## Run locally

```bash
cd frontend
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. Vite proxies `/api` requests to the FastAPI
backend. Configuration lives in `.env` (see `.env.example`):

| Variable | Default | Purpose |
|----------|---------|---------|
| `VITE_API_PROXY_TARGET` | `http://127.0.0.1:8000` | Dev-server proxy target for `/api` |
| `VITE_API_BASE_URL` | empty | API origin used by the built app; empty means same origin |

## Scripts

| Command | What it does |
|---------|--------------|
| `npm run dev` | Start the Vite dev server with `/api` proxy |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Run all Vitest suites once |
| `npm run test:coverage` | Run tests with V8 coverage (80% thresholds on statements, branches, functions, lines) |
| `npm run test:watch` | Watch mode |
| `npm run build` | Type-check then build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npx astryx doctor --built dist` | Astryx project and build-purity checks after `npm run build` |

## Structure

```
src/
  api/households.ts           Typed fetch client, ApiError mapping, env base URL
  types/household.ts          Request/response contracts mirrored from the backend
  lib/householdValidation.ts  Pure draft validation and request payload builder
  lib/extraction.ts          Apply verified extraction to draft, missing/evidence helpers
  lib/saveFailure.ts          Maps API errors onto field and confirmation errors
  lib/labels.ts, format.ts    Tamil labels and date formatting
  components/ProfileSummary   Shared MetadataList profile summary
  screens/                    IntakeStep, ReviewStep, SaveStep, RecordStep
  App.tsx                     Wizard shell: Stepper, Layout, step state, save flow
  main.tsx                    Entry: reset.css, astryx.css, generated theme module
  themes/winter-relief/       Local theme source and built artifacts
  test/                       Shared RTL/Vitest setup and helpers
  *.test.ts(x)                Unit, integration, and axe accessibility tests
```

## API contract

- `POST /api/v1/households/extract` with `{ description }` (1–2000 chars)
  returns `200` with `{ data: ExtractionData }`, where verified fields have an
  exact `field_evidence` excerpt and unverified fields are `null` and listed in
  `missing_fields`; `requires_confirmation` is always `true`. Errors map to
  `422 validation_error`, `503 extraction_unavailable`, `504 extraction_timeout`,
  or `502 extraction_failed` and never include raw notes or server internals.
  This endpoint never persists data.
- `POST /api/v1/households` with
  `{ district, household_size, preferred_language, winter_support_needs, confirmed }`
  returns `201` with `{ data: HouseholdRecord }`.
- `GET /api/v1/households/{id}` returns `200` with `{ data: HouseholdRecord }`.
- Errors use `{ error: { code, message, details? } }`. Client-side validation
  mirrors the backend limits (trimmed non-empty strings; district 1–100,
  preferred language 1–50, winter support needs 1–1000; household size a strict
  integer 1–50; `confirmed` a strict boolean).

## Astryx theme

`src/themes/winter-relief/winterReliefTheme.ts` extends `neutralTheme` as
`winter-relief` with Figtree as the body face and Noto Sans Tamil as the
fallback (base size 14, type ratio 1.2). Font faces are loaded from
`src/themes/winter-relief/winter-relief.fonts.css`. Built theme artifacts are
generated and registered with:

```bash
npx astryx theme build src/themes/winter-relief/winterReliefTheme.ts
npx astryx theme add winter-relief
```

`astryx-themes.js` is generated by the second command; `src/main.tsx` imports
it together with `@astryxdesign/core/reset.css` and `astryx.css` and wraps the
app in `<Theme theme={themes[defaultThemeSlug]}>`.

## Accessibility

- Page language is `ta` (`index.html`); all interface copy is Tamil-first.
- Labels and descriptions come from Astryx form components; validation and
  server errors are linked to their controls, and the first invalid field is
  focused.
- Save/retry controls expose busy/loading state; errors and the save
  confirmation banner use alert/status semantics with text content.
- `src/accessibility.test.tsx` runs axe-core over intake, review, save-with-
  errors, and saved-record states. jsdom has no layout/paint, so axe's
  `color-contrast` rule is disabled in that suite; contrast relies on the
  Astryx neutral theme palette (verified visually in the screenshots).

## Screenshots

`screenshots/` holds real-browser captures of the four steps at desktop
(1440×1000) and mobile (390×844) widths against the running FastAPI backend.
These captures do not show the free-text extraction panel now present at the
top of the intake step; they document the layout, responsive behaviour, and
Tamil font rendering and should be refreshed if the UI changes again.

## Known limitations

- The saved record ID is held in app memory only; reloading the page or
  navigating back to the record by URL is not supported.
- There is no offline queue or idempotency key for `POST`: if a request reaches
  the server but the response is lost, a retry can create a second record.
- The record screen fetches only the ID returned by the current save; there is
  no manual lookup-by-ID screen.
- The Vite `/api` proxy is for local development; deployments must serve the
  API on the same origin or set `VITE_API_BASE_URL`.
- Extraction uses a local Ollama `qwen3:4b` model via AWS Strands Agents and can
  be slow or inaccurate on short Tanglish notes; it is a draft assistant and
  never decides eligibility or benefits. See `../docs/aws-oss-proof.md`.
