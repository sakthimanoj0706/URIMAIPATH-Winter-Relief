# Silent Pitch Package (Visual Only, ≤ 2:40)

**Status:** silent, visual-only pitch package built from the real running app and
the real local architecture. No generated voice, music, or sound effects. No
fake AWS console, deployment, user count, or partner claim appears anywhere.

- **Target length:** 2:40
- **Actual length:** 2:37 (157 s)
- **Hard ceiling:** 3:00
- **Format:** 1920×1080, 30 fps, H.264, **no audio stream**
- **Source assets:** fresh screenshots in `frontend/screenshots/final-demo/`
  captured from the running FastAPI + Vite app on 2026-12-19
- **Rendered file:** `docs/assets/urimaipath-silent-pitch.mp4`
  (`1,908,719` bytes; verified with `ffmpeg -i`: `Duration 00:02:37.00`,
  `Video:` present, `Audio:` absent)
- **Rendered storyboard frames:** `docs/assets/pitch-slides/slide-01.png` …
  `slide-12.png` (1920×1080)

## 1. Storyboard and exact on-screen text

All text below is the complete on-screen copy. There is no spoken narration in
the file; the voice-over cue sheet in section 4 is for a later recording.

| # | Time | Duration | Visual | Exact on-screen text |
| --- | --- | --- | --- | --- |
| 1 | 0:00–0:07 | 7 s | Title card, dark background, warm accent bar | **URIMAIPATH — Winter Relief** / Winter Hacks 2026 / Tamil-first intake. Verified drafts. Human confirmation. |
| 2 | 0:07–0:19 | 12 s | Intake screenshot `01-intake-desktop.png` | **The problem** / Volunteers collect winter-relief requests in Tamil, Tanglish, or English. / Retyping is slow. Invented facts are worse. |
| 3 | 0:19–0:39 | 20 s | Extraction screenshot `03-extraction-tamil-desktop.png` | **Paste a note. Get an editable draft.** / Tamil to district, household size, language, and needs. / Every field stays editable. |
| 4 | 0:39–0:57 | 18 s | Evidence screenshot `04-evidence-tamil-desktop.png` | **Every value points to an exact excerpt.** / No excerpt, no value. / The server checks the model, not the other way around. |
| 5 | 0:57–1:12 | 15 s | Missing-field screenshot `10-missing-field-desktop.png` | **Uncertain? The field stays blank.** / The volunteer fills it. Nothing is guessed. |
| 6 | 1:12–1:22 | 10 s | Review screenshot `06-review-desktop.png` | **Review the draft.** / Check each field. Edit anything. / The model only proposed. The volunteer decides. |
| 7 | 1:22–1:32 | 10 s | Confirmation-required screenshot `07-confirm-required-desktop.png` | **Confirm. Then save.** / Saving requires an explicit checkbox. / No silent writes. |
| 8 | 1:32–1:45 | 13 s | Saved-record screenshot `09-saved-record-desktop.png` | **Saved to SQLite. Retrieved by ID.** / The free-text note itself is never stored. |
| 9 | 1:45–1:59 | 14 s | Mobile evidence screenshot `13-evidence-mobile.png` | **Works on a volunteer's phone.** / Tamil-first. 390 px viewport. |
| 10 | 1:59–2:16 | 17 s | Architecture diagram rendered from the real stack | **Real local architecture** / No AWS cloud resource. No Bedrock call. Local demo only. / Boxes: React + Astryx (Tamil-first intake UI) → FastAPI (POST /api/v1/households/extract) → ExtractionService (timeout + exact-evidence verifier) → Strands Agents (strands.models.ollama.OllamaModel) → Ollama qwen3:4b (127.0.0.1:11434); side box: SQLite (confirmed records only). |
| 11 | 2:16–2:29 | 13 s | Results card | **Measured locally** / 20 synthetic cases, real Strands + Ollama run, 2026-12-19. / 19 / 20 cases fully passed · 79 / 80 fields correct · 0 unsupported facts / **Known limitation:** One Tamil locative district form is rejected by the exact-evidence rule. The field stays blank and the volunteer can enter it manually. |
| 12 | 2:29–2:37 | 8 s | End card | **Local prototype. Synthetic data.** / **Human review required.** / github.com/sakthimanoj0706/URIMAIPATH-Winter-Relief |

**Total:** 157 seconds (2:37), 23 seconds under the 2:40 target and 3:00 ceiling.

## 2. Transitions

- Hard cuts between all cards; no zoom, pan, parallax, or motion graphics.
- Screenshots are shown whole. The UI is never cropped to hide a state.
- No cursor animation or simulated typing. The video is a visual walkthrough of
  captured states, not a fake live recording.

## 3. Asset list

| Asset | Path | Use |
| --- | --- | --- |
| Intake | `frontend/screenshots/final-demo/01-intake-desktop.png` | Slide 2 |
| Extraction | `frontend/screenshots/final-demo/03-extraction-tamil-desktop.png` | Slide 3 |
| Evidence | `frontend/screenshots/final-demo/04-evidence-tamil-desktop.png` | Slide 4 |
| Missing field | `frontend/screenshots/final-demo/10-missing-field-desktop.png` | Slide 5 |
| Review | `frontend/screenshots/final-demo/06-review-desktop.png` | Slide 6 |
| Confirmation required | `frontend/screenshots/final-demo/07-confirm-required-desktop.png` | Slide 7 |
| Saved record | `frontend/screenshots/final-demo/09-saved-record-desktop.png` | Slide 8 |
| Mobile evidence | `frontend/screenshots/final-demo/13-evidence-mobile.png` | Slide 9 |
| Rendered frames | `docs/assets/pitch-slides/slide-01.png` … `slide-12.png` | All slides (1920×1080) |
| Fonts | Segoe UI (Latin) | Cards |
| Encoder | `imageio_ffmpeg` bundled `ffmpeg` 7.1 (libx264) | MP4 export |

Screenshots are 1440×1000 desktop and 780×1688 mobile (390×844 at 2×). They
contain synthetic data only.

## 4. Voice-over cue sheet (not recorded)

If a narrator is added later, record these lines. Do not add music or sound
effects to the silent master; create a separate audio track and keep this file
silent.

| Time | Cue |
| --- | --- |
| 0:00 | "Winter relief starts with a note. Usually in Tamil." |
| 0:07 | "Volunteers retype those notes into forms. It is slow, and a wrong guess can misdirect aid." |
| 0:19 | "URIMAIPATH turns the note into an editable draft: district, household size, language, and needs." |
| 0:39 | "The server only keeps a value if it can point to the exact words in the note." |
| 0:57 | "When the note is ambiguous, the field stays empty. The volunteer decides." |
| 1:12 | "A human reviews every field and can edit anything." |
| 1:22 | "Nothing is saved until the volunteer ticks the confirmation box." |
| 1:32 | "The confirmed record is stored in SQLite and retrieved by ID. The original note is not stored." |
| 1:45 | "The same flow works on a phone, in Tamil." |
| 1:59 | "This is a real local stack: React, FastAPI, AWS Strands Agents, and Ollama running qwen3:4b. No cloud deployment is claimed." |
| 2:16 | "On 20 synthetic cases it passes 19. One Tamil locative form is a known limitation, and it is documented." |
| 2:29 | "A local prototype, synthetic data, and a human in the loop." |

## 5. Silent MP4 export plan

1. Render each card to a 1920×1080 PNG with the exact text above (the 12
   frames are already in `docs/assets/pitch-slides/`).
2. Build a concat list with the durations in section 1.
3. Encode with:

   ```powershell
   ffmpeg -f concat -safe 0 -i slides.txt `
     -vf "fps=30,format=yuv420p" `
     -c:v libx264 -preset medium -crf 20 `
     -movflags +faststart -t 157 -an `
     docs/assets/urimaipath-silent-pitch.mp4
   ```

4. Verify there is exactly one video stream and **no audio stream**:

   ```powershell
   ffmpeg -hide_banner -i docs/assets/urimaipath-silent-pitch.mp4
   ```

5. Verify duration is ≤ 180 seconds (actual: 157 s).

## 6. Honesty constraints

- The architecture card names the local stack and explicitly says no AWS cloud
  resource or Bedrock call is involved.
- The results card shows the real 19/20 and the known limitation; it does not
  round up to 20/20.
- No invented users, districts served, partners, funding, or impact numbers.
- No real household data. Screenshots use synthetic notes.
- The video is silent by design; no TTS, music, or SFX.
