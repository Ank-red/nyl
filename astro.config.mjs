import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import svelte from "@astrojs/svelte";
import { defineConfig } from "astro/config";
import { renderSafeReadmeHtml } from "./src/core/readmeSafeHtml.ts";

const rootDir = import.meta.dirname;
const pkg = JSON.parse(
  readFileSync(path.resolve(rootDir, "package.json"), "utf8"),
);

/** README 内の `./README/img/*.svg` をビルド時に base64 データ URI へインライン展開する。 */
function resolveReadmeLocalSvgAssets(markdown, baseDir) {
  const imgDir = path.resolve(baseDir, "README", "img");
  const pattern =
    /(!\[[^\]]*\]\()\.\/README\/img\/([A-Za-z0-9._-]+\.svg)((?:\s+(?:"[^"]*"|'[^']*'))?\))/g;

  return markdown.replace(pattern, (match, prefix, fileName, suffix) => {
    if (fileName.includes("..")) {
      return match;
    }
    const targetPath = path.resolve(imgDir, fileName);
    const rel = path.relative(imgDir, targetPath);
    if (rel.startsWith("..") || path.isAbsolute(rel)) {
      return match;
    }
    if (!existsSync(targetPath)) {
      return match;
    }
    const base64 = readFileSync(targetPath).toString("base64");
    return `${prefix}data:image/svg+xml;base64,${base64}${suffix}`;
  });
}

let readmeHtml = "";
try {
  const rawReadme = readFileSync(path.resolve(rootDir, "README.md"), "utf8");
  const inlinedReadme = resolveReadmeLocalSvgAssets(rawReadme, rootDir);
  readmeHtml = renderSafeReadmeHtml(inlinedReadme);
} catch {
  readmeHtml = "";
}

export default defineConfig({
  output: "static",
  integrations: [svelte()],
  vite: {
    css: {
      transformer: "lightningcss",
    },
    define: {
      __APP_TITLE__: JSON.stringify(pkg.appTitle ?? "ANKRED Nyl"),
      __APP_VERSION__: JSON.stringify(pkg.version ?? "1.0.0-pre.1"),
      __APP_README_HTML__: JSON.stringify(readmeHtml),
    },
  },
});
