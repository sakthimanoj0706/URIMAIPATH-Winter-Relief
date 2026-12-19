import { render } from '@testing-library/react';
import { Theme } from '@astryxdesign/core/theme';
import { defaultThemeSlug, themes } from '../../astryx-themes.js';
import { App } from '../App';

/** Render the app under its production theme provider, as main.tsx does. */
export function renderApp() {
  const themeSlug = defaultThemeSlug as keyof typeof themes;
  return render(
    <Theme theme={themes[themeSlug] ?? themes['winter-relief']}>
      <App />
    </Theme>,
  );
}
