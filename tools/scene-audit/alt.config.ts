import { defineConfig } from '@playwright/test';
import audit from './playwright.config';

const { webServer: _server, ...rest } = audit;

/** The same audit against another preview (AUDIT_URL, e.g. a second build on 4180) — no web server started. */
export default defineConfig({
  ...rest,
  use: { ...audit.use, baseURL: process.env.AUDIT_URL ?? 'http://localhost:4180' },
});
