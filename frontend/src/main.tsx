import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  defaultThemeSlug,
  themes,
} from '../astryx-themes.js';
import { Theme } from '@astryxdesign/core/theme';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import { App } from './App';

const themeSlug = defaultThemeSlug as keyof typeof themes;
const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element #root was not found in index.html.');
}

createRoot(rootElement).render(
  <StrictMode>
    <Theme theme={themes[themeSlug] ?? themes['winter-relief']}>
      <App />
    </Theme>
  </StrictMode>,
);
