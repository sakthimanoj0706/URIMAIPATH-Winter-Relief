import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/households';
import { UNEXPECTED_SAVE_ERROR_MESSAGE, toSaveFailure } from './saveFailure';
import { VALIDATION_MESSAGES } from './householdValidation';

describe('toSaveFailure', () => {
  it('maps a non-API error to the generic unexpected message', () => {
    const failure = toSaveFailure(new Error('boom'));
    expect(failure).toEqual({
      code: 'unknown_error',
      message: UNEXPECTED_SAVE_ERROR_MESSAGE,
      details: [],
      fieldErrors: {},
    });
  });

  it('maps validation details onto known intake fields and ignores unknown ones', () => {
    const error = new ApiError(
      'validation_error',
      'Request validation failed.',
      422,
      [
        { field: 'district', message: 'Too long', type: 'string_too_long' },
        { field: 'district', message: 'Duplicate detail', type: 'string_too_long' },
        { field: 'confirmed', message: 'Must be true', type: 'literal_error' },
        { field: 'unknown_field', message: 'Unexpected', type: 'extra_forbidden' },
      ],
    );

    const failure = toSaveFailure(error);

    expect(failure.code).toBe('validation_error');
    expect(failure.message).toBe('Request validation failed.');
    expect(failure.details).toHaveLength(4);
    // First detail per field wins; confirmed is surfaced on the checkbox.
    expect(failure.fieldErrors).toEqual({ district: 'Too long' });
    expect(failure.confirmedError).toBe(VALIDATION_MESSAGES.confirmationRequired);
  });

  it('maps unconfirmed_profile to the confirmation control', () => {
    const error = new ApiError(
      'unconfirmed_profile',
      'Profile must be confirmed before saving.',
      422,
    );

    const failure = toSaveFailure(error);

    expect(failure.fieldErrors).toEqual({});
    expect(failure.confirmedError).toBe(VALIDATION_MESSAGES.confirmationRequired);
    expect(failure.message).toBe('Profile must be confirmed before saving.');
  });

  it('falls back to the generic message when the API error has an empty message', () => {
    const error = new ApiError('http_error', '', 500);
    expect(toSaveFailure(error).message).toBe(UNEXPECTED_SAVE_ERROR_MESSAGE);
  });
});
