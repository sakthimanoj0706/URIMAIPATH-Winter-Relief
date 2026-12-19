import type {
  ApiErrorBody,
  ApiErrorDetail,
  ExtractionData,
  ExtractionField,
  HouseholdCreateInput,
  HouseholdRecord,
} from '../types/household';
import { EXTRACTION_FIELD_ORDER } from '../lib/householdValidation';

export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export const NETWORK_ERROR_MESSAGE =
  'சேவையகத்துடன் இணைய முடியவில்லை. இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும். (Could not reach the server. Check your connection and try again.)';

const HOUSEHOLDS_PATH = '/api/v1/households';

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: ApiErrorDetail[];

  constructor(
    code: string,
    message: string,
    status: number,
    details: ApiErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export interface HouseholdApiOptions {
  baseUrl?: string;
  fetchImpl?: FetchLike;
}

export interface HouseholdApi {
  createHousehold(input: HouseholdCreateInput): Promise<HouseholdRecord>;
  getHousehold(householdId: string): Promise<HouseholdRecord>;
  extractHousehold(description: string): Promise<ExtractionData>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isApiErrorDetail(value: unknown): value is ApiErrorDetail {
  return (
    isRecord(value) &&
    typeof value.field === 'string' &&
    typeof value.message === 'string' &&
    typeof value.type === 'string'
  );
}

function isHouseholdRecord(value: unknown): value is HouseholdRecord {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.district === 'string' &&
    typeof value.household_size === 'number' &&
    typeof value.preferred_language === 'string' &&
    typeof value.winter_support_needs === 'string' &&
    typeof value.confirmed === 'boolean' &&
    typeof value.created_at === 'string'
  );
}

function resolveFetch(fetchImpl?: FetchLike): FetchLike {
  if (fetchImpl) return fetchImpl;
  return (input, init) => globalThis.fetch(input, init);
}

function buildUrl(baseUrl: string, path: string): string {
  const normalizedBase = baseUrl.trim().replace(/\/+$/, '');
  return `${normalizedBase}${path}`;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

function parseErrorPayload(
  payload: unknown,
  status: number,
): { code: string; message: string; details: ApiErrorDetail[] } {
  if (isRecord(payload) && isRecord(payload.error)) {
    const errorBody = payload.error as Partial<ApiErrorBody['error']>;
    const code =
      typeof errorBody.code === 'string' ? errorBody.code : 'http_error';
    const message =
      typeof errorBody.message === 'string'
        ? errorBody.message
        : `Request failed with status ${status}.`;
    const details = Array.isArray(errorBody.details)
      ? errorBody.details.filter(isApiErrorDetail)
      : [];
    return { code, message, details };
  }

  return {
    code: 'http_error',
    message: `Request failed with status ${status}.`,
    details: [],
  };
}

function parseHouseholdEnvelope(payload: unknown, status: number): HouseholdRecord {
  if (!isRecord(payload) || !isHouseholdRecord(payload.data)) {
    throw new ApiError(
      'invalid_response',
      'The server returned an unexpected response.',
      status,
    );
  }
  return payload.data;
}

function isExtractionField(value: unknown): value is ExtractionField {
  return (
    typeof value === 'string' &&
    (EXTRACTION_FIELD_ORDER as readonly string[]).includes(value)
  );
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isExtractionData(value: unknown): value is ExtractionData {
  if (!isRecord(value)) return false;
  if (
    !isNullableString(value.district) ||
    !(
      value.household_size === null ||
      (typeof value.household_size === 'number' &&
        Number.isInteger(value.household_size))
    ) ||
    !isNullableString(value.preferred_language) ||
    !isNullableString(value.winter_support_needs) ||
    value.requires_confirmation !== true
  ) {
    return false;
  }
  if (!isRecord(value.field_evidence) || !Array.isArray(value.missing_fields)) {
    return false;
  }
  const evidenceValid = Object.entries(value.field_evidence).every(
    ([field, excerpt]) => isExtractionField(field) && typeof excerpt === 'string',
  );
  const missingValid = value.missing_fields.every(isExtractionField);
  return evidenceValid && missingValid;
}

function parseExtractionEnvelope(payload: unknown, status: number): ExtractionData {
  if (!isRecord(payload) || !isExtractionData(payload.data)) {
    throw new ApiError(
      'invalid_response',
      'The server returned an unexpected response.',
      status,
    );
  }
  return payload.data;
}

async function requestHousehold(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
): Promise<HouseholdRecord> {
  let response: Response;
  try {
    response = await fetchImpl(url, init);
  } catch {
    throw new ApiError('network_error', NETWORK_ERROR_MESSAGE, 0);
  }

  const payload = await readJson(response);

  if (!response.ok) {
    const parsed = parseErrorPayload(payload, response.status);
    throw new ApiError(
      parsed.code,
      parsed.message,
      response.status,
      parsed.details,
    );
  }

  return parseHouseholdEnvelope(payload, response.status);
}

async function requestExtraction(
  fetchImpl: FetchLike,
  url: string,
  description: string,
): Promise<ExtractionData> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ description }),
    });
  } catch {
    throw new ApiError('network_error', NETWORK_ERROR_MESSAGE, 0);
  }

  const payload = await readJson(response);

  if (!response.ok) {
    const parsed = parseErrorPayload(payload, response.status);
    throw new ApiError(
      parsed.code,
      parsed.message,
      response.status,
      parsed.details,
    );
  }

  return parseExtractionEnvelope(payload, response.status);
}

export function createHouseholdApi(
  options: HouseholdApiOptions = {},
): HouseholdApi {
  const baseUrl = options.baseUrl ?? import.meta.env.VITE_API_BASE_URL ?? '';
  const fetchImpl = resolveFetch(options.fetchImpl);

  return {
    async createHousehold(input: HouseholdCreateInput): Promise<HouseholdRecord> {
      return requestHousehold(
        fetchImpl,
        buildUrl(baseUrl, HOUSEHOLDS_PATH),
        {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(input),
        },
      );
    },

    async getHousehold(householdId: string): Promise<HouseholdRecord> {
      return requestHousehold(
        fetchImpl,
        buildUrl(baseUrl, `${HOUSEHOLDS_PATH}/${encodeURIComponent(householdId)}`),
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
          },
        },
      );
    },

    async extractHousehold(description: string): Promise<ExtractionData> {
      return requestExtraction(
        fetchImpl,
        buildUrl(baseUrl, `${HOUSEHOLDS_PATH}/extract`),
        description,
      );
    },
  };
}

export const householdApi = createHouseholdApi();
