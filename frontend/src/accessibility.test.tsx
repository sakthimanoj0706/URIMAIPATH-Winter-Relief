import axe from 'axe-core';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  checkboxControl,
  clickSave,
  fillIntakeForm,
  goToReview,
  goToSave,
  goToSaveAndConfirm,
  installFetchMock,
  jsonResponse,
  successfulSaveFetch,
} from './test/householdTestUtils';
import { renderApp } from './test/renderApp';

async function runAxe() {
  const results = await axe.run(document.body, {
    rules: {
      // jsdom has no layout or paint, so axe cannot compute rendered contrast.
      'color-contrast': { enabled: false },
    },
  });
  return results.violations.map(
    (violation) => `${violation.id}: ${violation.help} (${violation.nodes.length})`,
  );
}

describe('Accessibility checks (axe-core)', () => {
  const originalLang = document.documentElement.lang;

  beforeEach(() => {
    document.documentElement.lang = 'ta';
  });

  afterEach(() => {
    document.documentElement.lang = originalLang;
  });

  it('makes the scrollable main content keyboard-focusable', async () => {
    renderApp();
    const heading = screen.getByRole('heading', {
      level: 2,
      name: 'வீட்டு விவரங்களைப் பதிவு செய்யவும்',
    });
    const scrollContent = heading.closest('[tabindex="0"]');
    expect(scrollContent).not.toBeNull();
  });

  it('has no detectable violations on the intake screen', async () => {
    renderApp();
    expect(await runAxe()).toEqual([]);
  });

  it('has no detectable violations on the review screen', async () => {
    const user = userEvent.setup();
    renderApp();
    await fillIntakeForm(user);
    expect(await runAxe()).toEqual([]);
  });

  it('has no detectable violations on the save screen including validation errors', async () => {
    const user = userEvent.setup();
    installFetchMock();
    renderApp();
    await goToSave(user);
    await clickSave(user);
    expect(await runAxe()).toEqual([]);
  });

  it('has no detectable violations on the saved record screen', async () => {
    const user = userEvent.setup();
    successfulSaveFetch(installFetchMock());
    renderApp();
    await goToSaveAndConfirm(user);
    await clickSave(user);
    await waitFor(() =>
      expect(document.querySelector('time')).toBeInTheDocument(),
    );
    expect(await runAxe()).toEqual([]);
  });

  it('announces the save error banner to assistive technology', async () => {
    const user = userEvent.setup();
    installFetchMock().mockResolvedValueOnce(
      jsonResponse(500, {
        error: { code: 'internal_error', message: 'Internal server error' },
      }),
    );
    renderApp();
    await goToReview(user);
    await user.click(screen.getByRole('button', { name: 'உறுதிப்படுத்தச் செல்லவும்' }));
    await user.click(checkboxControl());
    await clickSave(user);

    const bannerTitle = await screen.findByText('பதிவைச் சேமிக்க முடியவில்லை');
    const bannerMessage = bannerTitle.closest('[role="alert"]');
    expect(bannerMessage).toHaveTextContent('Internal server error');
  });
});
