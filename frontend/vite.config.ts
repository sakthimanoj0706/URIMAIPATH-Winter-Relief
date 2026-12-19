import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import stylex from '@stylexjs/unplugin';
import { defineConfig } from 'vitest/config';

const DEFAULT_API_PROXY_TARGET = 'http://127.0.0.1:8000';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxyTarget = env.VITE_API_PROXY_TARGET || DEFAULT_API_PROXY_TARGET;

  return {
    plugins: [stylex.vite(), react()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
        },
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: './src/test/setup.ts',
      css: true,
      clearMocks: true,
      restoreMocks: true,
      include: ['src/**/*.test.{ts,tsx}'],
      // userEvent typing Tamil text through Astryx inputs takes seconds on
      // slower CI machines, especially under coverage instrumentation.
      testTimeout: 20000,
      hookTimeout: 20000,
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        exclude: [
          'src/test/**',
          'src/**/*.test.{ts,tsx}',
          'src/vite-env.d.ts',
          // Built by `astryx theme build`; the generated module imports the
          // compiled theme artifact rather than this source descriptor.
          'src/themes/**',
        ],
        reporter: ['text', 'html'],
        thresholds: {
          statements: 80,
          branches: 80,
          functions: 80,
          lines: 80,
        },
      },
    },
  };
});
