import type { HouseholdCreateInput } from '../types/household';

/**
 * Raw intake form values. Strings are kept as typed so the user can see and
 * correct their own input; they are trimmed only when validated and submitted.
 */
export interface HouseholdDraft {
  district: string;
  household_size: number | null;
  preferred_language: string;
  winter_support_needs: string;
}

export type IntakeField = keyof HouseholdDraft;

export type FieldErrors = Partial<Record<IntakeField, string>>;

export const HOUSEHOLD_LIMITS = {
  district: { minLength: 1, maxLength: 100 },
  household_size: { min: 1, max: 50 },
  preferred_language: { minLength: 1, maxLength: 50 },
  winter_support_needs: { minLength: 1, maxLength: 1000 },
} as const;

export const INTAKE_FIELD_ORDER: readonly IntakeField[] = [
  'district',
  'household_size',
  'preferred_language',
  'winter_support_needs',
];

export const EXTRACTION_FIELD_ORDER = INTAKE_FIELD_ORDER;

export const EMPTY_DRAFT: HouseholdDraft = {
  district: '',
  household_size: null,
  preferred_language: '',
  winter_support_needs: '',
};

export const VALIDATION_MESSAGES = {
  districtRequired: 'மாவட்டத்தை உள்ளிடவும்.',
  districtTooLong: 'மாவட்டப் பெயர் 100 எழுத்துகளுக்கு மிகாமல் இருக்க வேண்டும்.',
  householdSizeRequired: 'குடும்ப உறுப்பினர்களின் எண்ணிக்கையை உள்ளிடவும்.',
  householdSizeInvalid:
    'குடும்ப உறுப்பினர்களின் எண்ணிக்கை 1 முதல் 50 வரையிலான முழு எண்ணாக இருக்க வேண்டும்.',
  preferredLanguageRequired: 'விருப்பமான மொழியை உள்ளிடவும்.',
  preferredLanguageTooLong: 'மொழிப் பெயர் 50 எழுத்துகளுக்கு மிகாமல் இருக்க வேண்டும்.',
  winterNeedsRequired: 'குளிர்கால உதவி தேவைகளை விவரிக்கவும்.',
  winterNeedsTooLong: 'தேவைகளின் விவரம் 1000 எழுத்துகளுக்கு மிகாமல் இருக்க வேண்டும்.',
  confirmationRequired: 'சேமிக்கும் முன் விவரங்களை உறுதிப்படுத்த வேண்டும்.',
} as const;

/** Count Unicode code points, matching Python's len() used by the backend. */
function characterLength(value: string): number {
  return Array.from(value).length;
}

function validateRequiredText(
  value: string,
  maxLength: number,
  requiredMessage: string,
  tooLongMessage: string,
): string | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0) return requiredMessage;
  if (characterLength(trimmed) > maxLength) return tooLongMessage;
  return undefined;
}

export function validateHouseholdSize(value: number | null): string | undefined {
  if (value === null) return VALIDATION_MESSAGES.householdSizeRequired;
  const { min, max } = HOUSEHOLD_LIMITS.household_size;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    return VALIDATION_MESSAGES.householdSizeInvalid;
  }
  return undefined;
}

/**
 * Mirrors the backend Pydantic contract: trimmed required text fields with
 * length caps, and a strict integer household size between 1 and 50.
 */
export function validateIntake(draft: HouseholdDraft): FieldErrors {
  const errors: FieldErrors = {};

  const district = validateRequiredText(
    draft.district,
    HOUSEHOLD_LIMITS.district.maxLength,
    VALIDATION_MESSAGES.districtRequired,
    VALIDATION_MESSAGES.districtTooLong,
  );
  if (district) errors.district = district;

  const householdSize = validateHouseholdSize(draft.household_size);
  if (householdSize) errors.household_size = householdSize;

  const preferredLanguage = validateRequiredText(
    draft.preferred_language,
    HOUSEHOLD_LIMITS.preferred_language.maxLength,
    VALIDATION_MESSAGES.preferredLanguageRequired,
    VALIDATION_MESSAGES.preferredLanguageTooLong,
  );
  if (preferredLanguage) errors.preferred_language = preferredLanguage;

  const winterNeeds = validateRequiredText(
    draft.winter_support_needs,
    HOUSEHOLD_LIMITS.winter_support_needs.maxLength,
    VALIDATION_MESSAGES.winterNeedsRequired,
    VALIDATION_MESSAGES.winterNeedsTooLong,
  );
  if (winterNeeds) errors.winter_support_needs = winterNeeds;

  return errors;
}

export function hasFieldErrors(errors: FieldErrors): boolean {
  return INTAKE_FIELD_ORDER.some((field) => errors[field] !== undefined);
}

export function trimDraft(draft: HouseholdDraft): HouseholdDraft {
  return {
    ...draft,
    district: draft.district.trim(),
    preferred_language: draft.preferred_language.trim(),
    winter_support_needs: draft.winter_support_needs.trim(),
  };
}

export function buildCreateInput(
  draft: HouseholdDraft,
  confirmed: boolean,
): HouseholdCreateInput {
  if (draft.household_size === null) {
    throw new Error('Cannot build a household payload without a household size.');
  }
  return {
    district: draft.district.trim(),
    household_size: draft.household_size,
    preferred_language: draft.preferred_language.trim(),
    winter_support_needs: draft.winter_support_needs.trim(),
    confirmed,
  };
}
