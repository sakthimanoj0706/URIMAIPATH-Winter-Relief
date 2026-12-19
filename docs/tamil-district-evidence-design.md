# Tamil District Evidence Design (Proposal)

**Status:** proposal only. No verifier, schema, prompt, evaluation case, or UI
behavior was changed for this document. The current code still uses exact
character-for-character substring matching, and the synthetic evaluation still
reports `19 / 20` with `tamil_missing_size` failing. This document exists so the
team can make an explicit, reviewable product decision instead of silently
loosening verification or hardcoding a district list.

## 1. Problem statement

The current verifier in `app/services/extraction_service.py` accepts a string
field only when all three conditions hold:

1. `evidence.strip()` is an exact substring of the original note.
2. `value.strip()` is an exact substring of that evidence.
3. The value is within its field length limit.

For most fields this is correct and easy to defend. It fails for Tamil place
names that appear in a grammatical case form. The synthetic case
`tamil_missing_size` contains:

```text
கோயம்புத்தூரில் வசிக்கும் குடும்பத்திற்கு ...
```

The model now returns the base district and the verbatim locative evidence:

```json
{
  "district": "கோயம்புத்தூர்",
  "evidence": "கோயம்புத்தூரில்"
}
```

`"கோயம்புத்தூர்"` is **not** a substring of `"கோயம்புத்தூரில்"`: the locative
suffix replaces the final `ர்` with `ரி` before adding `ல்`. The verifier
therefore clears the district, the field appears in `missing_fields`, and the
evaluation marks the case as failed. This is a verifier/model contract mismatch,
not a model hallucination: the evidence really does name Coimbatore.

The same pattern appears for many Tamil districts and cities, for example
`மதுரையில்` (Madurai), `சென்னையில்` (Chennai), `திருச்சியில்` (Trichy),
`சேலத்தில்` (Salem), and `நெல்லையில்` (Nellai/Tirunelveli). Any solution must
generalize beyond Coimbatore and must not introduce a lookup table of approved
district names.

## 2. Goals and non-goals

**Goals**

- Accept a district value when the note contains a verbatim mention of that
  district in a documented Tamil locative form.
- Keep the "no invented facts" guarantee: the accepted value must be derivable
  from the evidence by a deterministic, reviewable rule.
- Preserve the original verbatim excerpt for audit and display.
- Make the inference visible to the volunteer and require explicit human
  confirmation before the normalized value is saved.
- Cover the change with unit, API, evaluation, and UI tests.

**Non-goals**

- No gazetteer, district allowlist, fuzzy matching, edit distance, transliteration,
  or LLM-based judging of evidence.
- No change to eligibility, benefits, prioritization, or allocation.
- No automatic acceptance of paraphrases, synonyms, or translated names.
- No change to the 20-case evaluation expectations as part of the verifier
  change. The case should pass because the rule is principled, not because the
  expected value was rewritten to match the output.

## 3. Proposed data model

Keep the existing raw draft shape. Add match metadata to the verified output
rather than overloading `field_evidence` with non-verbatim text.

```python
EvidenceMatchType = Literal["exact", "locative_suffix"]

class ExtractionData(BaseModel):
    district: DistrictValue | None
    household_size: SizeValue | None
    preferred_language: LanguageValue | None
    winter_support_needs: NeedsValue | None

    # Unchanged: verbatim excerpt only.
    field_evidence: dict[ExtractionField, EvidenceValue]

    # New: how each present field matched its evidence.
    # Absent key means "exact"; only non-exact matches are listed to keep
    # responses small and backward compatible.
    field_match_types: dict[ExtractionField, EvidenceMatchType] = {}

    # New: fields whose value was derived rather than copied verbatim.
    derived_fields: list[ExtractionField] = []

    missing_fields: list[ExtractionField] = []
    requires_confirmation: Literal[True] = True
```

Invariants:

- `field_evidence` still contains only exact substrings of the original note.
- `set(field_evidence) == set(present fields)` as today.
- `derived_fields` is a subset of present fields.
- `field_match_types[field] == "locative_suffix"` if and only if
  `field in derived_fields`.
- `missing_fields` is still exactly the absent fields, in fixed order.
- `requires_confirmation` stays `true`; a derived field adds a stronger UI hint
  but does not change the save contract.

Frontend type additions in `frontend/src/api/households.ts`:

```ts
export type EvidenceMatchType = 'exact' | 'locative_suffix';

export interface ExtractionData {
  // ...existing fields
  field_match_types?: Partial<Record<ExtractionField, EvidenceMatchType>>;
  derived_fields?: ExtractionField[];
}
```

The evidence panel continues to show the verbatim excerpt. For a derived field
it adds one line, for example:

```text
கோயம்புத்தூரில் → கோயம்புத்தூர் (இடவேற்றுமை வடிவம்; சரிபார்க்கவும்)
```

The intake form remains editable and the review/save screens remain unchanged.
The volunteer can overwrite the value before confirming, so no derived value is
ever saved without a human decision.

## 4. Proposed matching rule

Only the `district` field is eligible for this rule. Other string fields keep
exact matching because language names and needs are usually written in base
form and a suffix rule there would be harder to justify.

Given `value` and `excerpt`:

1. Run the existing checks first. If `value in excerpt`, return
   `("exact", value, excerpt)`.
2. Otherwise, if the field is not `district`, reject.
3. Otherwise, attempt exactly one reverse-sandhi transformation from a short,
   documented, closed set of Tamil locative endings. The transformation must
   produce `value` from the tail of `excerpt`; no other edit is allowed.

Illustrative rule table (to be finalized with a Tamil speaker before coding):

| Evidence ending | Base ending | Example |
| --- | --- | --- |
| `யில்` | `ை` | `மதுரையில்` → `மதுரை` |
| `ரில்` | `ர்` | `கோயம்புத்தூரில்` → `கோயம்புத்தூர்` |
| `லில்` | `ல்` | `சேலத்தில்`? (needs review) |
| `னில்` | `ன்` | `நெல்லையில்`? (needs review) |
| `டில்` | `ட்` | `திருச்சியில்`? (needs review) |
| `இல்` | `` (empty) | vowel-final bases, if any |

The table above is a design sketch, not an approved rule set. Tamil locative
formation interacts with the final consonant and with sandhi, so the exact
mapping must be reviewed by a Tamil speaker and then encoded as explicit
`(suffix, replacement)` pairs with tests for every pair. The rule must never
scan for a district name in a dictionary and must never accept a value that
requires more than one transformation.

Acceptance requires all of:

- `excerpt in description` (unchanged).
- `value` is a non-empty prefix of `excerpt`.
- `excerpt == value_with_base_ending + locative_suffix` for exactly one pair in
  the approved table.
- The resulting normalized value passes the existing length and type checks.
- The district value contains no whitespace-only or control characters.

Rejection examples:

- Evidence names a different district than the value.
- The value is not a prefix of the evidence.
- The evidence ends in a suffix that is not in the approved table.
- The transformation would require deleting or inserting characters in the
  middle of the value.
- The value is already an exact substring (handled by the exact path).

## 5. Why not the alternatives

| Alternative | Why not |
| --- | --- |
| Add Coimbatore to a district allowlist | Does not generalize, hides the rule, and turns verification into a lookup table. |
| Strip a fixed suffix from every string field | Would weaken language/needs verification and accept unrelated text. |
| Change the evaluation expectation to `கோயம்புத்தூரில்` | Makes the metric pass without fixing the product behavior; the saved district would carry a grammatical suffix. |
| Ask the model to return the base form and the full sentence | The model already does this; the verifier is the blocker. Prompt changes alone cannot guarantee a deterministic contract. |
| Fuzzy or edit-distance matching | Cannot distinguish a real district from a similar-looking word and is hard to audit. |
| LLM-as-judge for evidence | Reintroduces the non-determinism the server-side verifier exists to remove. |

## 6. Test plan

### 6.1 Unit tests (`tests/unit/test_extraction_service.py`)

Add a table-driven test for the district matcher:

| # | Value | Evidence | Expected |
| --- | --- | --- | --- |
| 1 | `மதுரை` | `மதுரையில் வசிக்கும்` | accepted, `locative_suffix` |
| 2 | `கோயம்புத்தூர்` | `கோயம்புத்தூரில் வசிக்கும்` | accepted, `locative_suffix` |
| 3 | `சென்னை` | `சென்னையில்` | accepted, `locative_suffix` |
| 4 | `திருச்சி` | `திருச்சியில்` | accepted, `locative_suffix` |
| 5 | `சேலம்` | `சேலத்தில்` | accepted only if the `த்தில்` pair is approved |
| 6 | `மதுரை` | `சென்னையில்` | rejected |
| 7 | `மதுரை` | `மதுரை` | accepted, `exact` |
| 8 | `மதுரை` | `மதுரையில்` but value has a typo | rejected |
| 9 | `மதுரை` | evidence not a substring of the note | rejected |
| 10 | `தமிழ்` | `தமிழில்` | rejected (non-district field) |
| 11 | `கம்பளிகள்` | `கம்பளிகள் தேவை` | accepted, `exact` (unchanged) |
| 12 | `மதுரை` | `மதுரையிலிருந்து` | rejected unless the ablative form is explicitly approved |

Also assert:

- `field_evidence` never contains the normalized value when it is not verbatim.
- `derived_fields == ["district"]` only for locative matches.
- `missing_fields` ordering and contents are unchanged.
- A rejected locative match still clears the field and adds it to
  `missing_fields`.

### 6.2 API/integration tests

- `POST /api/v1/households/extract` with the Coimbatore note returns
  `district="கோயம்புத்தூர்"`, evidence `"கோயம்புத்தூரில்"`,
  `derived_fields=["district"]`, and `missing_fields=["household_size"]`.
- The same note still returns `household_size=null`.
- The response still never persists a row.
- `POST /api/v1/households` with the normalized district saves and round-trips
  exactly.
- A note with an unapproved suffix still returns `district=null` and
  `missing_fields` includes `district`.

### 6.3 Evaluation

- `tamil_missing_size` moves from fail to pass only because the verifier now
  accepts the locative form.
- The other 19 cases keep their current outcomes.
- Record the run in `docs/evaluation/` with a new timestamp; do not overwrite
  earlier artifacts.

### 6.4 Frontend tests

- `ExtractionData` with `derived_fields=["district"]` renders the
  "சரிபார்க்கவும்" hint in the evidence panel.
- The district input remains editable and prefilled with the normalized value.
- Save still requires the confirmation checkbox.
- Axe checks stay at zero violations on intake, evidence, review, save, and
  record screens.

## 7. Rollout and decision gate

1. Tamil-speaker review of the suffix table and the UI wording.
2. Implement the matcher behind a settings flag, for example
   `URIMAIPATH_DISTRICT_LOCATIVE_MATCH=false` by default.
3. Run unit, API, frontend, and evaluation suites with the flag off and on.
4. Enable by default only after the Tamil review and a clean 20/20 run.
5. Update `README.md`, `docs/aws-oss-proof.md`, and
   `docs/submission-writeup.md` with the new result and the rule description.

Until step 4 is explicitly approved, the honest claim remains: **19/20, with
`tamil_missing_size` blocked by the exact-substring contract, and the volunteer
can enter the district manually.**
