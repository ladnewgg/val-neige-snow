import { defineConfig } from "@playwright/test";

// API tests run against their own dev server on 3101 (never 3000 by default).
// To reuse an already running `npm run dev`, set API_TEST_PORT=3000.
const PORT = Number(process.env.API_TEST_PORT ?? 3101);

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  timeout: 60_000, // Raspberry Pi: first route compile is slow
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
  },
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/api/station`,
    reuseExistingServer: true,
    timeout: 240_000,
  },
});
