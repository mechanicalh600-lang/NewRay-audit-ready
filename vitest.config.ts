import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, '.'),
      '@inspection': resolve(__dirname, 'features/inspection'),
    },
  },
  test: {
    environment: 'node',
    include: ['**/__tests__/**/*.test.ts', '**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: [
        'services/reportTemplates.ts',
        'services/reportDefinitions.ts',
        'services/notifications.ts',
        'services/accessControl.ts',
        'utils/fieldConditions.ts',
        'utils/validateDynamicForm.ts',
        'utils/feedback.ts',
        'utils/excelExport.ts',
      ],
      exclude: ['node_modules/**', 'dist/**', 'dev-dist/**'],
      thresholds: {
        statements: 30,
        branches: 20,
        functions: 25,
        lines: 30,
      },
    },
  },
});
