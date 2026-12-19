import { screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { vi } from 'vitest';
import { FIELD_LABELS } from '../lib/labels';
import type { HouseholdDraft, IntakeField } from '../lib/householdValidation';
import type { HouseholdRecord } from '../types/household';

export const INTAKE_VALUES = {
  district: 'மதுரை',
  household_size: 4,
  preferred_language: 'தமிழ்',
  winter_support_needs: 'கம்பளிகள் மற்றும் சூடான ஆடைகள்',
} as const;

export const SAVED_RECORD: HouseholdRecord = {
  id: 'hh-123',
  district: 'மதுரை',
  household_size: 4,
  preferred_language: 'தமிழ்',
  winter_support_needs: 'கம்பளிகள் மற்றும் சூடான ஆடைகள்',
  confirmed: true,
  created_at: '2026-12-18T09:30:00Z',
};

export function fieldControl(field: IntakeField): HTMLElement {
  const label = new RegExp(FIELD_LABELS[field]);
  return field === 'household_size'
    ? screen.getByRole('spinbutton', { name: label })
    : screen.getByRole('textbox', { name: label });
}

export function checkboxControl(): HTMLElement {
  return screen.getByRole('checkbox', { name: /உறுதிப்படுத்துகிறேன்/ });
}

export async function fillIntakeForm(
  user: UserEvent,
  values: Partial<HouseholdDraft> = {},
): Promise<void> {
  const district = values.district ?? INTAKE_VALUES.district;
  const preferredLanguage = values.preferred_language ?? INTAKE_VALUES.preferred_language;
  const winterNeeds = values.winter_support_needs ?? INTAKE_VALUES.winter_support_needs;
  const householdSize = values.household_size ?? INTAKE_VALUES.household_size;

  await user.type(fieldControl('district'), district);
  await user.type(fieldControl('preferred_language'), preferredLanguage);
  await user.type(fieldControl('winter_support_needs'), winterNeeds);
  if (householdSize !== null) {
    await user.type(fieldControl('household_size'), String(householdSize));
    await user.tab();
  }
  await user.click(screen.getByRole('button', { name: 'சரிபார்த்து தொடரவும்' }));
}

export async function goToReview(user: UserEvent): Promise<void> {
  await fillIntakeForm(user);
  await screen.findByRole('heading', {
    level: 2,
    name: 'விவரங்களைச் சரிபார்க்கவும்',
  });
}

export async function goToSave(user: UserEvent): Promise<void> {
  await goToReview(user);
  await user.click(
    screen.getByRole('button', { name: 'உறுதிப்படுத்தச் செல்லவும்' }),
  );
  await screen.findByRole('heading', {
    level: 2,
    name: 'விவரங்களை உறுதிப்படுத்திச் சேமிக்கவும்',
  });
}

export async function goToSaveAndConfirm(user: UserEvent): Promise<void> {
  await goToSave(user);
  await user.click(checkboxControl());
}

export async function clickSave(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'வீட்டுப் பதிவைச் சேமி' }));
}

export function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

export function installFetchMock() {
  const fetchMock = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit): Promise<Response> => {
      throw new Error('Unexpected fetch call in test');
    },
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export function successfulSaveFetch(fetchMock: ReturnType<typeof installFetchMock>) {
  fetchMock
    .mockResolvedValueOnce(jsonResponse(201, { data: SAVED_RECORD }))
    .mockResolvedValueOnce(jsonResponse(200, { data: SAVED_RECORD }));
  return fetchMock;
}
