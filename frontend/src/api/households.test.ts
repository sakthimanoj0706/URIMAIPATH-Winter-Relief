import { describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  NETWORK_ERROR_MESSAGE,
  createHouseholdApi,
  type FetchLike,
} from './households';
import type {
  ExtractionData,
  HouseholdCreateInput,
  HouseholdRecord,
} from '../types/household';
import { jsonResponse } from '../test/householdTestUtils';

const VALID_INPUT: HouseholdCreateInput = {
  district: 'மதுரை',
  household_size: 4,
  preferred_language: 'தமிழ்',
  winter_support_needs: 'கம்பளிகள்',
  confirmed: true,
};

const RECORD: HouseholdRecord = {
  id: 'hh-123',
  ...VALID_INPUT,
  created_at: '2026-12-18T09:30:00Z',
};

function mockFetch(response: Response): ReturnType<typeof vi.fn<FetchLike>> {
  return vi.fn<FetchLike>(async () => response);
}

describe('createHouseholdApi', () => {
  it('POSTs the household payload to /api/v1/households and returns the record', async () => {
    const fetchImpl = mockFetch(jsonResponse(201, { data: RECORD }));
    const api = createHouseholdApi({ fetchImpl });

    await expect(api.createHousehold(VALID_INPUT)).resolves.toEqual(RECORD);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('/api/v1/households');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      Accept: 'application/json',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(String(init?.body))).toEqual(VALID_INPUT);
  });

  it('honors a configured base URL and trims trailing slashes', async () => {
    const fetchImpl = mockFetch(jsonResponse(200, { data: RECORD }));
    const api = createHouseholdApi({
      baseUrl: 'https://relief.example.test/',
      fetchImpl,
    });

    await api.getHousehold('hh-123');
    expect(fetchImpl.mock.calls[0][0]).toBe(
      'https://relief.example.test/api/v1/households/hh-123',
    );
  });

  it('GETs and URL-encodes the household id', async () => {
    const fetchImpl = mockFetch(jsonResponse(200, { data: RECORD }));
    const api = createHouseholdApi({ fetchImpl });

    await expect(api.getHousehold('hh 123/அ')).resolves.toEqual(RECORD);

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`/api/v1/households/${encodeURIComponent('hh 123/அ')}`);
    expect(init?.method).toBe('GET');
    expect(init?.body).toBeUndefined();
  });

  it('maps a 422 validation envelope to ApiError with details', async () => {
    const errorBody = {
      error: {
        code: 'validation_error',
        message: 'Request validation failed.',
        details: [
          {
            field: 'winter_support_needs',
            message: 'String should have at most 1000 characters',
            type: 'string_too_long',
          },
        ],
      },
    };
    const fetchImpl = mockFetch(jsonResponse(422, errorBody));
    const api = createHouseholdApi({ fetchImpl });

    const error = await api.createHousehold(VALID_INPUT).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.status).toBe(422);
    expect(apiError.code).toBe('validation_error');
    expect(apiError.message).toBe('Request validation failed.');
    expect(apiError.details).toEqual(errorBody.error.details);
  });

  it('maps a 404 not-found envelope to ApiError', async () => {
    const fetchImpl = mockFetch(
      jsonResponse(404, {
        error: { code: 'household_not_found', message: 'Household not found.' },
      }),
    );
    const api = createHouseholdApi({ fetchImpl });

    await expect(api.getHousehold('missing')).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      code: 'household_not_found',
      message: 'Household not found.',
      details: [],
    });
  });

  it('turns a rejected fetch into a network ApiError', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => {
      throw new TypeError('Failed to fetch');
    });
    const api = createHouseholdApi({ fetchImpl });

    await expect(api.createHousehold(VALID_INPUT)).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'network_error',
      message: NETWORK_ERROR_MESSAGE,
    });
  });

  it('rejects a non-JSON error response with a generic HTTP error, not a crash', async () => {
    const response = {
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError('Unexpected token <');
      },
    } as unknown as Response;
    const api = createHouseholdApi({ fetchImpl: mockFetch(response) });

    await expect(api.getHousehold('hh-123')).rejects.toMatchObject({
      name: 'ApiError',
      status: 502,
      code: 'http_error',
      message: 'Request failed with status 502.',
    });
  });

  it('rejects a malformed success envelope instead of returning bad data', async () => {
    const fetchImpl = mockFetch(jsonResponse(200, { data: { id: 42 } }));
    const api = createHouseholdApi({ fetchImpl });

    await expect(api.getHousehold('hh-123')).rejects.toMatchObject({
      name: 'ApiError',
      code: 'invalid_response',
      status: 200,
    });
  });

  it('POSTs the description to /api/v1/households/extract and returns the verified draft', async () => {
    const extraction: ExtractionData = {
      district: 'மதுரை',
      household_size: 4,
      preferred_language: 'தமிழ்',
      winter_support_needs: 'கம்பளிகள்',
      field_evidence: {
        district: 'மதுரையில்',
        household_size: '4 பேர்',
        preferred_language: 'தமிழ் மொழியில்',
        winter_support_needs: 'கம்பளிகள் தேவை',
      },
      missing_fields: [],
      requires_confirmation: true,
    };
    const fetchImpl = mockFetch(jsonResponse(200, { data: extraction }));
    const api = createHouseholdApi({
      baseUrl: 'https://relief.example.test/',
      fetchImpl,
    });

    await expect(
      api.extractHousehold('மதுரையில் 4 பேர் குடும்பத்திற்கு கம்பளிகள் தேவை.'),
    ).resolves.toEqual(extraction);

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://relief.example.test/api/v1/households/extract');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      Accept: 'application/json',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      description: 'மதுரையில் 4 பேர் குடும்பத்திற்கு கம்பளிகள் தேவை.',
    });
  });

  it('maps a 503 extraction failure envelope to ApiError with its code and message', async () => {
    const fetchImpl = mockFetch(
      jsonResponse(503, {
        error: {
          code: 'extraction_unavailable',
          message:
            'The extraction assistant is currently unavailable. Please enter the household details manually.',
        },
      }),
    );
    const api = createHouseholdApi({ fetchImpl });

    await expect(api.extractHousehold('Madurai family of 4')).rejects.toMatchObject({
      name: 'ApiError',
      status: 503,
      code: 'extraction_unavailable',
      message:
        'The extraction assistant is currently unavailable. Please enter the household details manually.',
    });
  });

  it('turns a rejected extraction fetch into a network ApiError', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => {
      throw new TypeError('Failed to fetch');
    });
    const api = createHouseholdApi({ fetchImpl });

    await expect(api.extractHousehold('Madurai family of 4')).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'network_error',
      message: NETWORK_ERROR_MESSAGE,
    });
  });

  it.each([
    [{ data: null }],
    [{ data: { district: 'Madurai' } }],
    [
      {
        data: {
          district: 'Madurai',
          household_size: 4.5,
          preferred_language: null,
          winter_support_needs: null,
          field_evidence: {},
          missing_fields: [],
          requires_confirmation: true,
        },
      },
    ],
    [
      {
        data: {
          district: 'Madurai',
          household_size: 4,
          preferred_language: null,
          winter_support_needs: null,
          field_evidence: { district: 42 },
          missing_fields: [],
          requires_confirmation: true,
        },
      },
    ],
    [
      {
        data: {
          district: 'Madurai',
          household_size: 4,
          preferred_language: null,
          winter_support_needs: null,
          field_evidence: {},
          missing_fields: ['eligible'],
          requires_confirmation: true,
        },
      },
    ],
    [
      {
        data: {
          district: 'Madurai',
          household_size: 4,
          preferred_language: null,
          winter_support_needs: null,
          field_evidence: {},
          missing_fields: [],
          requires_confirmation: false,
        },
      },
    ],
  ])('rejects malformed extraction payload %#', async (payload) => {
    const fetchImpl = mockFetch(jsonResponse(200, payload));
    const api = createHouseholdApi({ fetchImpl });

    await expect(api.extractHousehold('Madurai family of 4')).rejects.toMatchObject({
      name: 'ApiError',
      code: 'invalid_response',
      status: 200,
    });
  });
});
