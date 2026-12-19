import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { householdApi } from './api/households';
import {
  EXTRACTION_COPY,
  FIELD_LABELS,
} from './lib/labels';
import { VALIDATION_MESSAGES } from './lib/householdValidation';
import {
  SAVED_RECORD,
  checkboxControl,
  clickSave,
  deferred,
  fieldControl,
  fillIntakeForm,
  installFetchMock,
  jsonResponse,
} from './test/householdTestUtils';
import { renderApp } from './test/renderApp';
import type { ExtractionData, HouseholdRecord } from './types/household';

const TAMIL_DESCRIPTION =
  'மதுரையில் வசிக்கும் 4 பேர் கொண்ட குடும்பத்திற்கு கம்பளிகள் தேவை. தமிழ் மொழியில் தொடர்பு கொள்ளவும்.';
const TANGLISH_DESCRIPTION =
  'Salem la irukku 5 peru family. Blanket and warm clothes venum.';

const FULL_EXTRACTION: ExtractionData = {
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

const PARTIAL_EXTRACTION: ExtractionData = {
  district: 'Salem',
  household_size: 5,
  preferred_language: null,
  winter_support_needs: 'Blanket and warm clothes',
  field_evidence: {
    district: 'Salem la irukku',
    household_size: '5 peru',
    winter_support_needs: 'Blanket and warm clothes venum.',
  },
  missing_fields: ['preferred_language'],
  requires_confirmation: true,
};

function descriptionInput(): HTMLElement {
  return screen.getByRole('textbox', {
    name: EXTRACTION_COPY.descriptionLabel,
  });
}

function extractButton(): HTMLButtonElement {
  return screen.getByRole('button', {
    name: EXTRACTION_COPY.extractButton,
  }) as HTMLButtonElement;
}

function visibleTextMatches(message: string | RegExp): HTMLElement[] {
  return screen
    .queryAllByText(message)
    .filter((element) => element.closest('[data-astryx-live-region]') === null);
}

function expectTextShown(message: string | RegExp) {
  expect(visibleTextMatches(message).length).toBeGreaterThan(0);
}

function expectTextNotShown(message: string | RegExp) {
  expect(visibleTextMatches(message)).toHaveLength(0);
}

function metadataValue(label: string): string {
  const term = screen.getByText(label, { selector: 'dt' });
  const definition = term.nextElementSibling;
  if (!definition) throw new Error(`No value element found for metadata label "${label}"`);
  return definition.textContent?.trim() ?? '';
}

function editedRecord(): HouseholdRecord {
  return {
    ...SAVED_RECORD,
    id: 'hh-extract-1',
    district: 'சேலம்',
    winter_support_needs: 'கம்பளிகள்',
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AI-assisted extraction flow', () => {
  it('starts with the extract button disabled until a description is entered', async () => {
    const user = userEvent.setup();
    installFetchMock();
    renderApp();

    expect(extractButton()).toHaveAttribute('aria-disabled', 'true');
    expectTextShown(EXTRACTION_COPY.descriptionEmptyHint);

    await user.type(descriptionInput(), '  Salem family needs blankets.  ');

    expect(extractButton()).not.toHaveAttribute('aria-disabled', 'true');
    expectTextNotShown(EXTRACTION_COPY.descriptionEmptyHint);
  });

  it('extracts a Tanglish note into editable fields with evidence and missing-info indicators', async () => {
    const user = userEvent.setup();
    const fetchMock = installFetchMock();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { data: PARTIAL_EXTRACTION }));
    renderApp();

    await user.type(descriptionInput(), TANGLISH_DESCRIPTION);
    await user.click(extractButton());

    expect(await screen.findByText(EXTRACTION_COPY.successTitle)).toBeInTheDocument();
    expect(fieldControl('district')).toHaveValue('Salem');
    expect(fieldControl('household_size')).toHaveValue('5');
    expect(fieldControl('preferred_language')).toHaveValue('');
    expect(fieldControl('winter_support_needs')).toHaveValue('Blanket and warm clothes');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/v1/households/extract');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      description: TANGLISH_DESCRIPTION,
    });

    // Missing fields are flagged without pretending the model returned a value.
    expectTextShown(EXTRACTION_COPY.missingTitle);
    expectTextShown(new RegExp(FIELD_LABELS.preferred_language));
    expectTextShown(new RegExp(EXTRACTION_COPY.missingFieldNote));
    // Nothing is persisted automatically by extraction.
    expect(
      fetchMock.mock.calls.filter(([callUrl]) => callUrl === '/api/v1/households'),
    ).toHaveLength(0);

    await user.click(screen.getByText(EXTRACTION_COPY.evidenceTrigger));
    expect(await screen.findByText('Salem la irukku')).toBeInTheDocument();
    expect(screen.getByText('5 peru')).toBeInTheDocument();
    expect(screen.getByText('Blanket and warm clothes venum.')).toBeInTheDocument();
    expect(screen.queryByText(/4 பேர்/)).not.toBeInTheDocument();

    // Editing the missing field clears its missing-info indicator.
    await user.type(fieldControl('preferred_language'), 'Tamil');
    expectTextNotShown(EXTRACTION_COPY.missingTitle);
    expectTextNotShown(new RegExp(EXTRACTION_COPY.missingFieldNote));
  });

  it('lets the volunteer edit extracted fields and requires explicit confirmation before saving and retrieving', async () => {
    const user = userEvent.setup();
    const record = editedRecord();
    const fetchMock = installFetchMock();
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === '/api/v1/households/extract' && init?.method === 'POST') {
        return jsonResponse(200, { data: FULL_EXTRACTION });
      }
      if (url === '/api/v1/households' && init?.method === 'POST') {
        return jsonResponse(201, { data: record });
      }
      if (url === `/api/v1/households/${record.id}` && init?.method === 'GET') {
        return jsonResponse(200, { data: record });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    renderApp();

    await user.type(descriptionInput(), TAMIL_DESCRIPTION);
    await user.click(extractButton());
    expect(await screen.findByText(EXTRACTION_COPY.successTitle)).toBeInTheDocument();

    expect(fieldControl('district')).toHaveValue('மதுரை');
    expect(fieldControl('household_size')).toHaveValue('4');
    expect(fieldControl('preferred_language')).toHaveValue('தமிழ்');
    expect(fieldControl('winter_support_needs')).toHaveValue('கம்பளிகள்');

    // The extracted draft is editable before anything is saved.
    await user.clear(fieldControl('district'));
    await user.type(fieldControl('district'), 'சேலம்');
    await user.clear(fieldControl('winter_support_needs'));
    await user.type(fieldControl('winter_support_needs'), 'கம்பளிகள்');

    await user.click(screen.getByRole('button', { name: 'சரிபார்த்து தொடரவும்' }));
    expect(metadataValue(FIELD_LABELS.district)).toBe('சேலம்');
    expect(metadataValue(FIELD_LABELS.winter_support_needs)).toBe('கம்பளிகள்');

    await user.click(screen.getByRole('button', { name: 'உறுதிப்படுத்தச் செல்லவும்' }));
    await clickSave(user);
    expectTextShown(VALIDATION_MESSAGES.confirmationRequired);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.click(checkboxControl());
    await clickSave(user);

    expect(
      await screen.findByRole('heading', { level: 2, name: 'சேமிக்கப்பட்ட வீட்டுப் பதிவு' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(metadataValue('பதிவு அடையாள எண்')).toBe(record.id));
    expect(metadataValue('மாவட்டம்')).toBe('சேலம்');
    expect(metadataValue('விருப்பமான மொழி')).toBe('தமிழ்');

    const saveCalls = fetchMock.mock.calls.filter(
      ([url, init]) => url === '/api/v1/households' && init?.method === 'POST',
    );
    expect(saveCalls).toHaveLength(1);
    expect(JSON.parse(String(saveCalls[0][1]?.body))).toEqual({
      district: 'சேலம்',
      household_size: 4,
      preferred_language: 'தமிழ்',
      winter_support_needs: 'கம்பளிகள்',
      confirmed: true,
    });
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/v1/households/extract')).toHaveLength(1);
    expect(
      fetchMock.mock.calls.filter(([url]) => url === `/api/v1/households/${record.id}`),
    ).toHaveLength(1);
  });

  it('shows an extraction error and lets the volunteer finish by manual entry', async () => {
    const user = userEvent.setup();
    const fetchMock = installFetchMock();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(503, {
        error: {
          code: 'extraction_unavailable',
          message:
            'The extraction assistant is currently unavailable. Please enter the household details manually.',
        },
      }),
    );
    renderApp();

    await user.type(descriptionInput(), TAMIL_DESCRIPTION);
    await user.click(extractButton());

    const errorTitle = await screen.findByText(EXTRACTION_COPY.errorTitle);
    const alert = errorTitle.closest('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert).toHaveTextContent(
      'The extraction assistant is currently unavailable. Please enter the household details manually.',
    );
    expect(alert).toHaveTextContent(EXTRACTION_COPY.errorManualHint);
    expect(fieldControl('district')).toHaveValue('');
    expect(fieldControl('household_size')).toHaveValue('');
    expect(fieldControl('preferred_language')).toHaveValue('');
    expect(fieldControl('winter_support_needs')).toHaveValue('');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Manual entry remains fully usable after the assistant fails.
    fetchMock
      .mockResolvedValueOnce(jsonResponse(201, { data: SAVED_RECORD }))
      .mockResolvedValueOnce(jsonResponse(200, { data: SAVED_RECORD }));
    await fillIntakeForm(user);
    expect(
      screen.getByRole('heading', { level: 2, name: 'விவரங்களைச் சரிபார்க்கவும்' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'உறுதிப்படுத்தச் செல்லவும்' }));
    await user.click(checkboxControl());
    await clickSave(user);

    await waitFor(() => expect(metadataValue('பதிவு அடையாள எண்')).toBe(SAVED_RECORD.id));
    expect(metadataValue('மாவட்டம்')).toBe(SAVED_RECORD.district);
  });

  it('prevents duplicate extraction submissions while a request is in flight', async () => {
    const user = userEvent.setup();
    const fetchMock = installFetchMock();
    const pending = deferred<Response>();
    fetchMock.mockReturnValueOnce(pending.promise);
    renderApp();

    await user.type(descriptionInput(), TAMIL_DESCRIPTION);
    const button = extractButton();
    fireEvent.click(button);
    fireEvent.click(button);

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: EXTRACTION_COPY.extractingLabel }),
      ).toHaveAttribute('aria-busy', 'true'),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await user.click(
      screen.getByRole('button', { name: EXTRACTION_COPY.extractingLabel }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    pending.resolve(jsonResponse(200, { data: FULL_EXTRACTION }));
    expect(await screen.findByText(EXTRACTION_COPY.successTitle)).toBeInTheDocument();
    expect(fieldControl('district')).toHaveValue('மதுரை');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows a generic manual-entry fallback for an unexpected extraction failure', async () => {
    const user = userEvent.setup();
    const fetchMock = installFetchMock();
    vi.spyOn(householdApi, 'extractHousehold').mockRejectedValueOnce(
      new Error('unexpected internal failure'),
    );
    renderApp();

    await user.type(descriptionInput(), TAMIL_DESCRIPTION);
    await user.click(extractButton());

    const errorTitle = await screen.findByText(EXTRACTION_COPY.errorTitle);
    const alert = errorTitle.closest('[role="alert"]');
    expect(alert).toHaveTextContent(EXTRACTION_COPY.unexpectedErrorMessage);
    expect(alert).toHaveTextContent(EXTRACTION_COPY.errorManualHint);
    expect(alert).not.toHaveTextContent('unexpected internal failure');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
