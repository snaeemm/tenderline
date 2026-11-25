import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  use: { baseURL: process.env.WEB_URL ?? "http://localhost:3000", viewport: { width: 1600, height: 1000 }, acceptDownloads: true },
  reporter: [["list"]],
});
