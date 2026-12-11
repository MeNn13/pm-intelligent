import { defineConfig } from "@playwright/test";

const aspire = process.env.TEST_ASPIRE === "1";
const url = aspire ? "http://localhost:5174" : "http://127.0.0.1:4173";
const trackerFixture = "http://127.0.0.1:4174";

export default defineConfig({
  testDir: "./tests",
  testMatch: aspire ? "**/aspire.spec.ts" : "**/accessibility.spec.ts",
  use: { baseURL: url },
  webServer: aspire
    ? [
        {
          command: "node tests/tracker-fixture.mjs",
          url: trackerFixture,
        },
        {
          command: "dotnet run --no-build -c Release --project ../PMIntelligent.Aspire",
          env: { TEST_GITHUB_ORIGIN: trackerFixture, TEST_GITLAB_ORIGIN: trackerFixture },
          url,
          timeout: 300_000,
        },
      ]
    : {
        command: "npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",
        url,
      },
});
