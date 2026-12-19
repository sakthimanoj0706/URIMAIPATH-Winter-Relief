import {
  EXTRACTION_FIELD_ORDER,
  type HouseholdDraft,
  type IntakeField,
} from './householdValidation';
import type { ExtractionData, ExtractionField } from '../types/household';

function isEmptyDraftField(draft: HouseholdDraft, field: IntakeField): boolean {
  if (field === 'household_size') return draft.household_size === null;
  return draft[field].trim().length === 0;
}

/**
 * Apply a verified extraction draft to the editable intake draft.
 *
 * Extracted values replace the matching fields; fields the agent could not
 * extract (null) keep whatever the volunteer already typed, so an extraction
 * run never erases manual input.
 */
export function applyExtractionToDraft(
  draft: HouseholdDraft,
  extraction: ExtractionData,
): HouseholdDraft {
  return {
    district: extraction.district ?? draft.district,
    household_size: extraction.household_size ?? draft.household_size,
    preferred_language: extraction.preferred_language ?? draft.preferred_language,
    winter_support_needs: extraction.winter_support_needs ?? draft.winter_support_needs,
  };
}

/**
 * Fields that the extraction run reported as missing and that are still blank
 * in the editable draft. Typing a value clears the indicator for that field.
 */
export function missingFieldsForDraft(
  extraction: ExtractionData | null,
  draft: HouseholdDraft,
): ExtractionField[] {
  if (!extraction) return [];
  return extraction.missing_fields.filter((field) => isEmptyDraftField(draft, field));
}

export function extractionFieldOrder(): readonly ExtractionField[] {
  return EXTRACTION_FIELD_ORDER;
}

export function evidenceEntries(
  extraction: ExtractionData | null,
): Array<{ field: ExtractionField; evidence: string }> {
  if (!extraction) return [];
  const entries: Array<{ field: ExtractionField; evidence: string }> = [];
  for (const field of EXTRACTION_FIELD_ORDER) {
    const evidence = extraction.field_evidence[field];
    if (evidence) entries.push({ field, evidence });
  }
  return entries;
}
