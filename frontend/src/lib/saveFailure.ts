import { ApiError } from '../api/households';
import type { ApiErrorDetail } from '../types/household';
import {
  INTAKE_FIELD_ORDER,
  VALIDATION_MESSAGES,
  type FieldErrors,
  type IntakeField,
} from './householdValidation';

export interface SaveFailure {
  code: string;
  message: string;
  details: ApiErrorDetail[];
  fieldErrors: FieldErrors;
  confirmedError?: string;
}

export const UNEXPECTED_SAVE_ERROR_MESSAGE =
  'எதிர்பாராத பிழை ஏற்பட்டது. மீண்டும் முயற்சிக்கவும்.';

function isIntakeField(field: string): field is IntakeField {
  return (INTAKE_FIELD_ORDER as readonly string[]).includes(field);
}

/**
 * Convert a failed save into UI state. API validation details are mapped back
 * to the intake fields they belong to, while the banner keeps the server's
 * original message and detail list for transparency.
 */
export function toSaveFailure(error: unknown): SaveFailure {
  if (!(error instanceof ApiError)) {
    return {
      code: 'unknown_error',
      message: UNEXPECTED_SAVE_ERROR_MESSAGE,
      details: [],
      fieldErrors: {},
    };
  }

  const fieldErrors: FieldErrors = {};
  let confirmedError: string | undefined;

  for (const detail of error.details) {
    if (isIntakeField(detail.field)) {
      if (!fieldErrors[detail.field]) {
        fieldErrors[detail.field] = detail.message;
      }
    } else if (detail.field === 'confirmed') {
      confirmedError = VALIDATION_MESSAGES.confirmationRequired;
    }
  }

  if (error.code === 'unconfirmed_profile') {
    confirmedError = VALIDATION_MESSAGES.confirmationRequired;
  }

  return {
    code: error.code,
    message: error.message || UNEXPECTED_SAVE_ERROR_MESSAGE,
    details: error.details,
    fieldErrors,
    confirmedError,
  };
}
