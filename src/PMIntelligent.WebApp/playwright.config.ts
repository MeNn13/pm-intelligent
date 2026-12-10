import { defineConfig } from "@playwright/test";

const aspire = process.env.TEST_ASPIRE === "1";
const url = aspire ? "http://localhost:5174" : "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "./tests",
  testMatch: aspire ? "**/aspire.spec.ts" : "**/accessibility.spec.ts",
  use: { baseURL: url },
  webServer: {
    command: aspire
      ? "dotnet run --no-build -c Release --project ../PMIntelligent.Aspire"
      : "npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",
    url,
    timeout: aspire ? 300_000 : 60_000,
  },
});
