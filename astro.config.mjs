import { readFileSync } from "node:fs";
import path from "node:path";
import svelte from "@astrojs/svelte";
import { defineConfig } from "astro/config";
import { renderSafeReadmeHtml } from "./src/core/readmeSafeHtml.ts";

const rootDir = import.meta.dirname;
const pkg = JSON.parse(
  readFileSync(path.resolve(rootDir, "package.json"), "utf8"),
);

let readmeHtml = "";
try {
  const rawReadme = readFileSync(path.resolve(rootDir, "README.md"), "utf8");
  readmeHtml = renderSafeReadmeHtml(rawReadme);
} catch {
  readmeHtml = "";
}

export default defineConfig({
  output: "static",
  integrations: [svelte()],
  vite: {
    define: {
      __APP_TITLE__: JSON.stringify(pkg.appTitle ?? "ANKRED Nyl"),
      __APP_VERSION__: JSON.stringify(pkg.version ?? "0.1.0-pre.1"),
      __APP_README_HTML__: JSON.stringify(readmeHtml),
    },
  },
});
