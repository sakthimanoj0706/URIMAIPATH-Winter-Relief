import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral';

/**
 * URIMAIPATH Winter Relief theme.
 *
 * Extends the Astryx neutral theme and pairs Figtree with the self-hosted
 * Noto Sans Tamil family so Tamil-first intake copy renders with proper
 * Tamil glyphs while Latin text keeps the neutral theme's typography.
 *
 * Font files are loaded by the application entry (`@fontsource/noto-sans-tamil`
 * and the neutral theme's `fonts.css`).
 */
export const winterReliefTheme = defineTheme({
  name: 'winter-relief',
  extends: neutralTheme,
  typography: {
    scale: { base: 14, ratio: 1.2 },
    body: {
      family: 'Figtree',
      fallbacks:
        '"Noto Sans Tamil", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    },
    heading: {
      family: 'Figtree',
      fallbacks:
        '"Noto Sans Tamil", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      weights: { 3: 'bold', 4: 'bold' },
    },
  },
});
