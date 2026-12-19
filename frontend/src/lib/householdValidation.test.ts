import { describe, expect, it } from 'vitest';
import {
  EMPTY_DRAFT,
  HOUSEHOLD_LIMITS,
  VALIDATION_MESSAGES,
  buildCreateInput,
  trimDraft,
  validateHouseholdSize,
  validateIntake,
  type HouseholdDraft,
} from './householdValidation';

const VALID_DRAFT: HouseholdDraft = {
  district: 'மதுரை',
  household_size: 4,
  preferred_language: 'தமிழ்',
  winter_support_needs: 'கம்பளிகள் மற்றும் சூடான ஆடைகள்',
};

describe('validateHouseholdSize', () => {
  it.each([1, 4, 50])('accepts boundary and typical integers: %s', (size) => {
    expect(validateHouseholdSize(size)).toBeUndefined();
  });

  it.each([0, -1, 51, 2.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects out-of-range, fractional, or non-finite values: %s',
    (size) => {
      expect(validateHouseholdSize(size)).toBe(VALIDATION_MESSAGES.householdSizeInvalid);
    },
  );

  it('rejects a missing value with the required message', () => {
    expect(validateHouseholdSize(null)).toBe(VALIDATION_MESSAGES.householdSizeRequired);
  });
});

describe('validateIntake', () => {
  it('returns no errors for a fully valid draft', () => {
    expect(validateIntake(VALID_DRAFT)).toEqual({});
  });

  it('flags all four fields when the draft is empty', () => {
    expect(validateIntake(EMPTY_DRAFT)).toEqual({
      district: VALIDATION_MESSAGES.districtRequired,
      household_size: VALIDATION_MESSAGES.householdSizeRequired,
      preferred_language: VALIDATION_MESSAGES.preferredLanguageRequired,
      winter_support_needs: VALIDATION_MESSAGES.winterNeedsRequired,
    });
  });

  it('treats whitespace-only text as missing', () => {
    const errors = validateIntake({
      ...VALID_DRAFT,
      district: '   ',
      preferred_language: '\t\n',
      winter_support_needs: ' ',
    });
    expect(errors.district).toBe(VALIDATION_MESSAGES.districtRequired);
    expect(errors.preferred_language).toBe(
      VALIDATION_MESSAGES.preferredLanguageRequired,
    );
    expect(errors.winter_support_needs).toBe(VALIDATION_MESSAGES.winterNeedsRequired);
  });

  it('accepts trimmed text exactly at each maximum length', () => {
    const errors = validateIntake({
      district: ` ${'அ'.repeat(HOUSEHOLD_LIMITS.district.maxLength)} `,
      household_size: 1,
      preferred_language: 'த'.repeat(HOUSEHOLD_LIMITS.preferred_language.maxLength),
      winter_support_needs: 'ு'.repeat(
        HOUSEHOLD_LIMITS.winter_support_needs.maxLength,
      ),
    });
    expect(errors).toEqual({});
  });

  it('rejects trimmed text one code point over each maximum length', () => {
    const errors = validateIntake({
      ...VALID_DRAFT,
      district: 'அ'.repeat(HOUSEHOLD_LIMITS.district.maxLength + 1),
      preferred_language: 'த'.repeat(
        HOUSEHOLD_LIMITS.preferred_language.maxLength + 1,
      ),
      winter_support_needs: 'ு'.repeat(
        HOUSEHOLD_LIMITS.winter_support_needs.maxLength + 1,
      ),
    });
    expect(errors.district).toBe(VALIDATION_MESSAGES.districtTooLong);
    expect(errors.preferred_language).toBe(
      VALIDATION_MESSAGES.preferredLanguageTooLong,
    );
    expect(errors.winter_support_needs).toBe(VALIDATION_MESSAGES.winterNeedsTooLong);
  });

  it('rejects an out-of-range household size alongside valid text', () => {
    expect(validateIntake({ ...VALID_DRAFT, household_size: 51 })).toEqual({
      household_size: VALIDATION_MESSAGES.householdSizeInvalid,
    });
  });
});

describe('buildCreateInput / trimDraft', () => {
  it('trims text fields and preserves confirmation', () => {
    const draft: HouseholdDraft = {
      district: '  மதுரை  ',
      household_size: 4,
      preferred_language: ' தமிழ் ',
      winter_support_needs: '  கம்பளிகள்  ',
    };
    expect(trimDraft(draft)).toEqual({
      district: 'மதுரை',
      household_size: 4,
      preferred_language: 'தமிழ்',
      winter_support_needs: 'கம்பளிகள்',
    });
    expect(buildCreateInput(draft, true)).toEqual({
      district: 'மதுரை',
      household_size: 4,
      preferred_language: 'தமிழ்',
      winter_support_needs: 'கம்பளிகள்',
      confirmed: true,
    });
  });

  it('throws when household size is missing', () => {
    expect(() => buildCreateInput({ ...VALID_DRAFT, household_size: null }, true)).toThrow(
      /household size/i,
    );
  });
});
