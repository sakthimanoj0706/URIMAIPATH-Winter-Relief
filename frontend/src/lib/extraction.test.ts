import { describe, expect, it } from 'vitest';
import {
  applyExtractionToDraft,
  evidenceEntries,
  missingFieldsForDraft,
} from './extraction';
import { EMPTY_DRAFT, type HouseholdDraft } from './householdValidation';
import type { ExtractionData } from '../types/household';

const EXTRACTION: ExtractionData = {
  district: 'மதுரை',
  household_size: 4,
  preferred_language: null,
  winter_support_needs: 'கம்பளிகள்',
  field_evidence: {
    district: 'மதுரையில்',
    household_size: '4 பேர்',
    winter_support_needs: 'கம்பளிகள் தேவை',
  },
  missing_fields: ['preferred_language'],
  requires_confirmation: true,
};

describe('applyExtractionToDraft', () => {
  it('prefills extracted values and leaves missing fields untouched', () => {
    const draft: HouseholdDraft = {
      ...EMPTY_DRAFT,
      preferred_language: 'மொழி தேவை',
    };

    expect(applyExtractionToDraft(draft, EXTRACTION)).toEqual({
      district: 'மதுரை',
      household_size: 4,
      preferred_language: 'மொழி தேவை',
      winter_support_needs: 'கம்பளிகள்',
    });
  });

  it('keeps the draft unchanged for an extraction with all fields missing', () => {
    const draft = { ...EMPTY_DRAFT, district: 'சேலம்' };
    const empty: ExtractionData = {
      district: null,
      household_size: null,
      preferred_language: null,
      winter_support_needs: null,
      field_evidence: {},
      missing_fields: [
        'district',
        'household_size',
        'preferred_language',
        'winter_support_needs',
      ],
      requires_confirmation: true,
    };

    expect(applyExtractionToDraft(draft, empty)).toEqual(draft);
  });
});

describe('missingFieldsForDraft', () => {
  it('returns nothing without an extraction result', () => {
    expect(missingFieldsForDraft(null, EMPTY_DRAFT)).toEqual([]);
  });

  it('reports missing fields that are still blank', () => {
    expect(missingFieldsForDraft(EXTRACTION, { ...EMPTY_DRAFT })).toEqual([
      'preferred_language',
    ]);
  });

  it('clears the indicator once the volunteer fills the field manually', () => {
    const draft = { ...EMPTY_DRAFT, preferred_language: 'தமிழ்' };
    expect(missingFieldsForDraft(EXTRACTION, draft)).toEqual([]);
  });

  it('treats blank manual input as still missing', () => {
    const draft = { ...EMPTY_DRAFT, preferred_language: '   ' };
    expect(missingFieldsForDraft(EXTRACTION, draft)).toEqual(['preferred_language']);
  });
});

describe('evidenceEntries', () => {
  it('returns evidence in canonical field order and skips blank entries', () => {
    const extraction: ExtractionData = {
      ...EXTRACTION,
      field_evidence: {
        winter_support_needs: 'கம்பளிகள் தேவை',
        district: 'மதுரையில்',
        household_size: '',
      },
    };

    expect(evidenceEntries(extraction)).toEqual([
      { field: 'district', evidence: 'மதுரையில்' },
      { field: 'winter_support_needs', evidence: 'கம்பளிகள் தேவை' },
    ]);
  });

  it('returns no entries when there is no extraction', () => {
    expect(evidenceEntries(null)).toEqual([]);
  });
});
