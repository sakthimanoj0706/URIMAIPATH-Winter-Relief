/**
 * Format an API ISO timestamp for display, keeping the raw value as a fallback
 * so an unexpected timestamp never renders "Invalid Date".
 */
export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  try {
    return new Intl.DateTimeFormat('ta-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return value;
  }
}
