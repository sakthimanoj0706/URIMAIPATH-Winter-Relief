import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProfileSummary } from './ProfileSummary';
import { EMPTY_DRAFT, type HouseholdDraft } from '../lib/householdValidation';
import { EMPTY_VALUE, FIELD_LABELS } from '../lib/labels';

function metadataValue(label: string): string {
  const term = screen.getByText(label, { selector: 'dt' });
  return term.nextElementSibling?.textContent?.trim() ?? '';
}

describe('ProfileSummary', () => {
  it('shows em dashes for every empty draft field', () => {
    render(<ProfileSummary draft={EMPTY_DRAFT} />);
    for (const label of Object.values(FIELD_LABELS)) {
      expect(metadataValue(label)).toBe(EMPTY_VALUE);
    }
  });

  it('trims text values and renders zero as a real household size', () => {
    const draft: HouseholdDraft = {
      district: '  மதுரை  ',
      household_size: 0,
      preferred_language: '  தமிழ் ',
      winter_support_needs: '   ',
    };
    render(<ProfileSummary draft={draft} />);

    expect(metadataValue(FIELD_LABELS.district)).toBe('மதுரை');
    expect(metadataValue(FIELD_LABELS.household_size)).toBe('0');
    expect(metadataValue(FIELD_LABELS.preferred_language)).toBe('தமிழ்');
    expect(metadataValue(FIELD_LABELS.winter_support_needs)).toBe(EMPTY_VALUE);
  });
});
