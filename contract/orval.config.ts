import { defineConfig } from "orval";

export default defineConfig({
  health: {
    input: "./openapi.json",
    output: {
      target: "../src/PMIntelligent.WebApp/src/shared/api/generated/client.ts",
      client: "fetch",
      clean: true,
      formatter: "oxfmt",
    },
  },
});
