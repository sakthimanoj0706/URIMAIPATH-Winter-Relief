import { describe, expect, it } from 'vitest';
import { formatDateTime } from './format';

describe('formatDateTime', () => {
  it('formats an ISO timestamp for Tamil (India) readers', () => {
    const formatted = formatDateTime('2026-12-18T09:30:00Z');
    expect(formatted).not.toBe('2026-12-18T09:30:00Z');
    expect(formatted).toMatch(/2026/);
    expect(formatted.length).toBeGreaterThan(6);
  });

  it('returns the raw value when the timestamp is invalid', () => {
    expect(formatDateTime('not-a-timestamp')).toBe('not-a-timestamp');
  });
});
