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

const UNUSED_FONT_FACE_RE =
  /@font-face\s*\{[^}]*font-family:\s*["']Material Symbols (?:Rounded|Sharp)["'][^}]*\}/g;
const OUTLINED_CDN_FALLBACK_RE =
  /,\s*url\(["']?https:\/\/cdn\.jsdelivr\.net\/[^)"']+material-symbols-outlined\.woff2["']?\)\s*format\(["']woff2["']\)/g;

/** BeerCSS の未使用アイコンフォントと外部 CDN フォールバック URL を除去するプラグイン */
function beerCssFontSanitizerPlugin() {
  return {
    name: "ankred:beercss-font-sanitizer",
    enforce: "pre",
    transform(code, id) {
      const cleanId = (id.split("?")[0] ?? "").replaceAll("\\", "/");
      if (
        !cleanId.includes("/node_modules/beercss/") ||
        !cleanId.endsWith(".css")
      ) {
        return null;
      }
      const next = code
        .replace(UNUSED_FONT_FACE_RE, "")
        .replace(OUTLINED_CDN_FALLBACK_RE, "");
      return next === code ? null : { code: next, map: null };
    },
  };
}

export default defineConfig({
  output: "static",
  integrations: [svelte()],
  vite: {
    plugins: [beerCssFontSanitizerPlugin()],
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
