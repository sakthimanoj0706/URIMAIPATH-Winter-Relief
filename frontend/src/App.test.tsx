import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { NETWORK_ERROR_MESSAGE } from './api/households';
import { CONFIRMATION_LABEL, FIELD_LABELS } from './lib/labels';
import { VALIDATION_MESSAGES } from './lib/householdValidation';
import {
  INTAKE_VALUES,
  SAVED_RECORD,
  checkboxControl,
  clickSave,
  deferred,
  fieldControl,
  fillIntakeForm,
  goToReview,
  goToSave,
  goToSaveAndConfirm,
  installFetchMock,
  jsonResponse,
  successfulSaveFetch,
} from './test/householdTestUtils';
import { renderApp } from './test/renderApp';

const INTAKE_HEADING = 'வீட்டு விவரங்களைப் பதிவு செய்யவும்';
const REVIEW_HEADING = 'விவரங்களைச் சரிபார்க்கவும்';
const SAVE_HEADING = 'விவரங்களை உறுதிப்படுத்திச் சேமிக்கவும்';
const RECORD_HEADING = 'சேமிக்கப்பட்ட வீட்டுப் பதிவு';
const INTAKE_CONTINUE = 'சரிபார்த்து தொடரவும்';
const EDIT_DETAILS = 'விவரங்களைத் திருத்து';

function intakeHeading() {
  return screen.queryByRole('heading', { level: 2, name: INTAKE_HEADING });
}

function reviewHeading() {
  return screen.queryByRole('heading', { level: 2, name: REVIEW_HEADING });
}

function saveHeading() {
  return screen.queryByRole('heading', { level: 2, name: SAVE_HEADING });
}

/**
 * Astryx status messages render both visible text and a screen-reader live
 * region with the same text, so presence checks must accept duplicates.
 */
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

/** Read the value rendered beside a MetadataList term. */
function metadataValue(label: string): string {
  const term = screen.getByText(label, { selector: 'dt' });
  const definition = term.nextElementSibling;
  if (!definition) throw new Error(`No value element found for metadata label "${label}"`);
  return definition.textContent?.trim() ?? '';
}

describe('Household intake flow', () => {
  it('renders the initial Tamil-first intake screen without pre-flagging errors', () => {
    renderApp();

    expect(
      screen.getByRole('heading', { level: 1, name: 'குளிர்கால வீட்டு உதவி பதிவு' }),
    ).toBeInTheDocument();
    expect(intakeHeading()).toBeInTheDocument();
    expect(screen.getByText('URIMAIPATH · Winter Relief')).toBeInTheDocument();

    expect(fieldControl('district')).toBeInTheDocument();
    expect(fieldControl('household_size')).toBeInTheDocument();
    expect(fieldControl('preferred_language')).toBeInTheDocument();
    expect(fieldControl('winter_support_needs')).toBeInTheDocument();

    for (const label of Object.values(FIELD_LABELS)) {
      expectTextShown(label);
    }

    expect(screen.getByRole('button', { name: INTAKE_CONTINUE })).toBeEnabled();
    // Errors stay quiet until the user attempts to continue.
    expectTextNotShown(VALIDATION_MESSAGES.districtRequired);
    expectTextNotShown(VALIDATION_MESSAGES.householdSizeRequired);
  });

  it('validates all required fields and focuses the first invalid field on continue', async () => {
    const user = userEvent.setup();
    const fetchMock = installFetchMock();
    renderApp();

    await user.click(screen.getByRole('button', { name: INTAKE_CONTINUE }));

    expectTextShown(VALIDATION_MESSAGES.districtRequired);
    expectTextShown(VALIDATION_MESSAGES.householdSizeRequired);
    expectTextShown(VALIDATION_MESSAGES.preferredLanguageRequired);
    expectTextShown(VALIDATION_MESSAGES.winterNeedsRequired);
    expect(fieldControl('district')).toHaveFocus();
    expect(reviewHeading()).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects out-of-range and non-integer household sizes with a validation message', async () => {
    const user = userEvent.setup();
    const fetchMock = installFetchMock();
    renderApp();

    await user.type(fieldControl('district'), INTAKE_VALUES.district);
    await user.type(fieldControl('preferred_language'), INTAKE_VALUES.preferred_language);
    await user.type(
      fieldControl('winter_support_needs'),
      INTAKE_VALUES.winter_support_needs,
    );

    const sizeInput = fieldControl('household_size');

    await user.type(sizeInput, '0');
    await user.tab();
    await user.click(screen.getByRole('button', { name: INTAKE_CONTINUE }));

    expectTextShown(VALIDATION_MESSAGES.householdSizeInvalid);
    expect(sizeInput).toHaveFocus();
    expect(reviewHeading()).not.toBeInTheDocument();

    await user.clear(sizeInput);
    await user.type(sizeInput, '51');
    await user.tab();
    await user.click(screen.getByRole('button', { name: INTAKE_CONTINUE }));

    expectTextShown(VALIDATION_MESSAGES.householdSizeInvalid);
    expect(reviewHeading()).not.toBeInTheDocument();

    // Fractional input is rejected by the integer-only control and reverts to
    // the last committed value (51), which our validation still blocks.
    await user.clear(sizeInput);
    await user.type(sizeInput, '4.5');
    await user.tab();
    await user.click(screen.getByRole('button', { name: INTAKE_CONTINUE }));

    // The rejected draft is not committed, so the previous out-of-range draft
    // value (51) remains in state and the validation error stays visible.
    expectTextShown(VALIDATION_MESSAGES.householdSizeInvalid);
    expect(reviewHeading()).not.toBeInTheDocument();

    await user.clear(sizeInput);
    await user.type(sizeInput, '4');
    await user.tab();
    await user.click(screen.getByRole('button', { name: INTAKE_CONTINUE }));

    expect(reviewHeading()).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the derived profile on review and lets the user edit details before saving', async () => {
    const user = userEvent.setup();
    renderApp();

    await fillIntakeForm(user);
    expect(reviewHeading()).toBeInTheDocument();
    expect(intakeHeading()).not.toBeInTheDocument();

    expect(metadataValue(FIELD_LABELS.district)).toBe(INTAKE_VALUES.district);
    expect(metadataValue(FIELD_LABELS.household_size)).toBe(
      String(INTAKE_VALUES.household_size),
    );
    expect(metadataValue(FIELD_LABELS.preferred_language)).toBe(
      INTAKE_VALUES.preferred_language,
    );
    expect(metadataValue(FIELD_LABELS.winter_support_needs)).toBe(
      INTAKE_VALUES.winter_support_needs,
    );
    expect(
      screen.getByText(
        'இன்னும் எதுவும் சேமிக்கப்படவில்லை. அடுத்த படியில் விவரங்களை உறுதிப்படுத்தி சேமிக்கலாம்.',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: EDIT_DETAILS }));

    expect(intakeHeading()).toBeInTheDocument();
    const districtInput = fieldControl('district');
    expect(districtInput).toHaveValue(INTAKE_VALUES.district);
    expect(fieldControl('household_size')).toHaveValue(String(INTAKE_VALUES.household_size));
    expect(fieldControl('preferred_language')).toHaveValue(INTAKE_VALUES.preferred_language);
    expect(fieldControl('winter_support_needs')).toHaveValue(
      INTAKE_VALUES.winter_support_needs,
    );

    await user.clear(districtInput);
    await user.type(districtInput, 'சேலம்');
    await user.click(screen.getByRole('button', { name: INTAKE_CONTINUE }));

    expect(reviewHeading()).toBeInTheDocument();
    expect(metadataValue(FIELD_LABELS.district)).toBe('சேலம்');
    expectTextNotShown(INTAKE_VALUES.district);
  });

  it('requires explicit confirmation before saving', async () => {
    const user = userEvent.setup();
    const fetchMock = successfulSaveFetch(installFetchMock());
    renderApp();

    await goToSave(user);
    expect(saveHeading()).toBeInTheDocument();

    await clickSave(user);

    expectTextShown(VALIDATION_MESSAGES.confirmationRequired);
    expect(checkboxControl()).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(saveHeading()).toBeInTheDocument();

    await user.click(checkboxControl());
    expectTextNotShown(VALIDATION_MESSAGES.confirmationRequired);
    await clickSave(user);

    expect(
      await screen.findByRole('heading', { level: 2, name: RECORD_HEADING }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('POSTs the trimmed household profile, shows loading, and displays the saved record fetched by id', async () => {
    const user = userEvent.setup();
    const fetchMock = installFetchMock();
    const postResponse = deferred<Response>();
    const getResponse = deferred<Response>();
    fetchMock.mockReturnValueOnce(postResponse.promise).mockReturnValueOnce(getResponse.promise);
    renderApp();

    await goToReview(user);
    await user.click(screen.getByRole('button', { name: 'உறுதிப்படுத்தச் செல்லவும்' }));
    await user.click(checkboxControl());
    await clickSave(user);

    // POST is in flight: button is busy, save step stays mounted.
    const saveButton = screen.getByRole('button', { name: 'வீட்டுப் பதிவைச் சேமி' });
    await waitFor(() => expect(saveButton).toHaveAttribute('aria-busy', 'true'));
    expect(saveHeading()).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [postUrl, postInit] = fetchMock.mock.calls[0];
    expect(postUrl).toBe('/api/v1/households');
    expect(postInit?.method).toBe('POST');
    expect(JSON.parse(String(postInit?.body))).toEqual({
      ...INTAKE_VALUES,
      confirmed: true,
    });

    await act(async () => {
      postResponse.resolve(jsonResponse(201, { data: SAVED_RECORD }));
    });

    // Record screen appears and shows a loading indicator while GET is pending.
    expect(
      await screen.findByRole('heading', { level: 2, name: RECORD_HEADING }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: 'பதிவு ஏற்றப்படுகிறது…' }),
    ).toBeInTheDocument();
    expectTextNotShown(SAVED_RECORD.id);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const [getUrl, getInit] = fetchMock.mock.calls[1];
    expect(getUrl).toBe(`/api/v1/households/${SAVED_RECORD.id}`);
    expect(getInit?.method).toBe('GET');

    await act(async () => {
      getResponse.resolve(jsonResponse(200, { data: SAVED_RECORD }));
    });

    await waitFor(() => {
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });
    expect(metadataValue('பதிவு அடையாள எண்')).toBe(SAVED_RECORD.id);
    expect(metadataValue('மாவட்டம்')).toBe(SAVED_RECORD.district);
    expect(metadataValue('குடும்ப உறுப்பினர்கள் எண்ணிக்கை')).toBe(
      String(SAVED_RECORD.household_size),
    );
    expect(metadataValue('விருப்பமான மொழி')).toBe(SAVED_RECORD.preferred_language);
    expect(metadataValue('குளிர்கால உதவி தேவைகள்')).toBe(
      SAVED_RECORD.winter_support_needs,
    );
    expect(metadataValue('உறுதிப்படுத்தப்பட்டது')).toBe('ஆம்');
    const time = document.querySelector('time');
    expect(time).toHaveAttribute('dateTime', SAVED_RECORD.created_at);
    expect(screen.getByRole('button', { name: 'புதிய பதிவைத் தொடங்கு' })).toBeEnabled();
  });

  it('surfaces API validation errors and maps field details back onto the intake form', async () => {
    const user = userEvent.setup();
    const fetchMock = installFetchMock();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(422, {
        error: {
          code: 'validation_error',
          message: 'Request validation failed.',
          details: [
            {
              field: 'district',
              message: 'String should have at most 100 characters',
              type: 'string_too_long',
            },
            {
              field: 'winter_support_needs',
              message: 'Field required',
              type: 'missing',
            },
          ],
        },
      }),
    );
    renderApp();

    await goToSaveAndConfirm(user);
    await clickSave(user);

    const bannerTitle = await screen.findByText('பதிவைச் சேமிக்க முடியவில்லை');
    const bannerMessage = bannerTitle.closest('[role="alert"]');
    expect(bannerMessage).not.toBeNull();
    expect(bannerMessage).toHaveTextContent('Request validation failed.');
    // Detail rows render in the banner's content area under the message.
    expectTextShown(/String should have at most 100 characters/);
    expectTextShown(/Field required/);
    expect(saveHeading()).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Navigate back to intake; server field errors are shown on the mapped fields.
    await user.click(screen.getByRole('button', { name: 'பின்செல்' }));
    expect(reviewHeading()).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: EDIT_DETAILS }));
    expect(intakeHeading()).toBeInTheDocument();
    expectTextShown('String should have at most 100 characters');
    expectTextShown('Field required');
  });

  it('maps an unconfirmed_profile server error to the confirmation control', async () => {
    const user = userEvent.setup();
    const fetchMock = installFetchMock();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(422, {
        error: {
          code: 'unconfirmed_profile',
          message: 'Profile must be confirmed before saving.',
        },
      }),
    );
    renderApp();

    await goToSaveAndConfirm(user);
    await clickSave(user);

    await screen.findByText('Profile must be confirmed before saving.');
    expectTextShown(VALIDATION_MESSAGES.confirmationRequired);
    expect(checkboxControl()).toHaveFocus();
    expect(saveHeading()).toBeInTheDocument();
  });

  it('shows a network failure message and allows a successful retry', async () => {
    const user = userEvent.setup();
    const fetchMock = installFetchMock();
    fetchMock
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(jsonResponse(201, { data: SAVED_RECORD }))
      .mockResolvedValueOnce(jsonResponse(200, { data: SAVED_RECORD }));
    renderApp();

    await goToSaveAndConfirm(user);
    await clickSave(user);

    await screen.findByText('பதிவைச் சேமிக்க முடியவில்லை');
    expectTextShown(NETWORK_ERROR_MESSAGE);
    expect(saveHeading()).toBeInTheDocument();

    const saveButton = screen.getByRole('button', { name: 'வீட்டுப் பதிவைச் சேமி' });
    await waitFor(() => expect(saveButton).not.toHaveAttribute('aria-busy', 'true'));

    await clickSave(user);

    expect(
      await screen.findByRole('heading', { level: 2, name: RECORD_HEADING }),
    ).toBeInTheDocument();
    await waitFor(() => expect(metadataValue('பதிவு அடையாள எண்')).toBe(SAVED_RECORD.id));
    // Two save attempts + one successful record fetch.
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('shows a record retrieval error and reloads from the API on retry', async () => {
    const user = userEvent.setup();
    const fetchMock = installFetchMock();
    fetchMock
      .mockResolvedValueOnce(jsonResponse(201, { data: SAVED_RECORD }))
      .mockResolvedValueOnce(
        jsonResponse(404, {
          error: { code: 'household_not_found', message: 'Household not found.' },
        }),
      )
      .mockResolvedValueOnce(jsonResponse(200, { data: SAVED_RECORD }));
    renderApp();

    await goToSaveAndConfirm(user);
    await clickSave(user);

    await screen.findByText('பதிவைப் பார்க்க முடியவில்லை');
    expectTextShown('Household not found.');

    await user.click(screen.getByRole('button', { name: 'மீண்டும் முயற்சி' }));

    expect(
      await screen.findByRole('heading', { level: 2, name: RECORD_HEADING }),
    ).toBeInTheDocument();
    await waitFor(() => expect(metadataValue('பதிவு அடையாள எண்')).toBe(SAVED_RECORD.id));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][0]).toBe(
      `/api/v1/households/${SAVED_RECORD.id}`,
    );
  });

  it('prevents duplicate submissions while a save request is in flight', async () => {
    const user = userEvent.setup();
    const fetchMock = installFetchMock();
    const postResponse = deferred<Response>();
    const getResponse = deferred<Response>();
    fetchMock.mockReturnValueOnce(postResponse.promise).mockReturnValueOnce(getResponse.promise);
    renderApp();

    await goToSaveAndConfirm(user);
    const saveButton = screen.getByRole('button', { name: 'வீட்டுப் பதிவைச் சேமி' });

    // Two clicks in the same tick: the ref guard must block the second POST
    // even before React re-renders the button into its loading state.
    fireEvent.click(saveButton);
    fireEvent.click(saveButton);

    await waitFor(() => expect(saveButton).toHaveAttribute('aria-busy', 'true'));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Additional interaction attempts while loading stay blocked too.
    await user.click(saveButton);
    await user.keyboard('{Enter}');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      postResponse.resolve(jsonResponse(201, { data: SAVED_RECORD }));
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await act(async () => {
      getResponse.resolve(jsonResponse(200, { data: SAVED_RECORD }));
    });

    await waitFor(() => expect(metadataValue('பதிவு அடையாள எண்')).toBe(SAVED_RECORD.id));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(
      fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST'),
    ).toHaveLength(1);
  });

  it('starts a new blank intake from the saved record screen', async () => {
    const user = userEvent.setup();
    successfulSaveFetch(installFetchMock());
    renderApp();

    await goToSaveAndConfirm(user);
    await clickSave(user);
    await waitFor(() => expect(metadataValue('பதிவு அடையாள எண்')).toBe(SAVED_RECORD.id));

    await user.click(screen.getByRole('button', { name: 'புதிய பதிவைத் தொடங்கு' }));

    expect(intakeHeading()).toBeInTheDocument();
    expect(fieldControl('district')).toHaveValue('');
    expect(fieldControl('household_size')).toHaveValue('');
    expect(fieldControl('preferred_language')).toHaveValue('');
    expect(fieldControl('winter_support_needs')).toHaveValue('');
    expectTextNotShown(VALIDATION_MESSAGES.districtRequired);
  });

  it('keeps the confirmation label discoverable to assistive tech', async () => {
    const user = userEvent.setup();
    renderApp();
    await goToSave(user);

    const checkbox = screen.getByRole('checkbox', { name: CONFIRMATION_LABEL });
    expect(checkbox).not.toBeChecked();
    expect(checkbox).toBeEnabled();
  });
});
