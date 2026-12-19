import { defineConfig } from '@playwright/test';
import base from '../../playwright.config';

/** Scene audit (V2_PLAN 0.1): one renderer is enough — it measures geometry, not pixels. */
export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: 'audit.spec.ts',
  reporter: [['list']],
  projects: (base.projects ?? []).filter((p) => p.name === 'webgpu'),
});
