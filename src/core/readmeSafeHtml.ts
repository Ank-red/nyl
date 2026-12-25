/**
 * `@ankred/toolkit-dev/readme` へ委譲する案内用 Markdown 安全 HTML 変換・URL サニタイズ
 */

import {
  renderSafeReadmeMarkdown,
  sanitizeReadmeUrl,
} from "@ankred/toolkit-dev/readme";

/** `img[src]` で許可する厳格な base64 エンコード済み SVG データ URI パターン */
const SAFE_BASE64_SVG_DATA_URI_RE =
  /^data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+$/;

/** リポジトリ内相対リンクの解決先ベース URL（`prime` ブランチ固定） */
const REPO_BLOB_BASE_URL = "https://github.com/Ank-red/nyl/blob/prime";

/** 公開画面での 404 を防ぐためのリポジトリ内相対リンク変換マップ */
const REPO_RELATIVE_LINK_MAP: Readonly<Record<string, string>> = {
  "./README/DEVELOPMENT.md": `${REPO_BLOB_BASE_URL}/README/DEVELOPMENT.md`,
  "./README/CODING_STANDARDS.md": `${REPO_BLOB_BASE_URL}/README/CODING_STANDARDS.md`,
  "./LICENSE": `${REPO_BLOB_BASE_URL}/LICENSE`,
};

/** プレースホルダ退避用ホスト名基底 */
const INLINE_IMAGE_HOST_BASE = "nyl-inline-svg.invalid";

/**
 * 危険スキーム（javascript / vbscript / data / file / blob / プロトコル相対 //）を遮断する。
 * 実装本体は `@ankred/toolkit-dev/readme` へ共通化している。
 */
export function sanitizeGuideUrl(rawUrl: string): string | null {
  return sanitizeReadmeUrl(rawUrl);
}

/**
 * 画像埋め込み（`img[src]`）専用 URL サニタイズ。
 * 厳格な `data:image/svg+xml;base64,[A-Za-z0-9+/=]+` のみ追加許可し、
 * それ以外の `data:` URI（`data:text/html` や非 base64 SVG 等）は引き続き拒否する。
 */
export function sanitizeGuideImageUrl(rawUrl: string): string | null {
  if (/[\u0000-\u001f\u007f]/.test(rawUrl)) {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (SAFE_BASE64_SVG_DATA_URI_RE.test(trimmed)) {
    return trimmed;
  }
  return sanitizeReadmeUrl(rawUrl);
}

/**
 * Markdown 本文を XSS 無害化済み HTML へ変換する。
 * 厳格な base64 SVG 画像埋め込みを安全に維持し、公開画面で 404 となるリポジトリ相対リンクを GitHub `prime` URL へ解決する。
 */
export function renderSafeReadmeHtml(markdown: string): string {
  const cleaned = markdown.replace(/\u0000/g, "");
  const placeholderHost = allocatePlaceholderHost(cleaned);
  const { markdown: preprocessed, assets } = extractSafeBase64SvgImages(
    cleaned,
    placeholderHost,
  );

  let html = renderSafeReadmeMarkdown(preprocessed).html;

  if (assets.length > 0) {
    const escapedHost = escapeRegExp(placeholderHost);
    const placeholderSrcRe = new RegExp(
      `(<img\\s+[^>]*?src=")https://${escapedHost}/(\\d+)(")`,
      "g",
    );
    html = html.replace(
      placeholderSrcRe,
      (match, prefix: string, rawIdx: string, suffix: string) => {
        const asset = assets[Number.parseInt(rawIdx, 10)];
        return asset ? `${prefix}${asset}${suffix}` : match;
      },
    );
  }

  for (const [relativeHref, absoluteHref] of Object.entries(
    REPO_RELATIVE_LINK_MAP,
  )) {
    const targetTag = `<a href="${relativeHref}">`;
    const replacementTag = `<a href="${absoluteHref}" target="_blank" rel="noopener noreferrer">`;
    html = html.replaceAll(targetTag, replacementTag);
  }

  return html;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function allocatePlaceholderHost(source: string): string {
  let candidate = INLINE_IMAGE_HOST_BASE;
  let seq = 1;
  while (source.includes(candidate)) {
    candidate = `nyl-inline-svg-${seq}.invalid`;
    seq += 1;
  }
  return candidate;
}

function replaceInlineSafeSvgImages(
  line: string,
  placeholderHost: string,
  assets: string[],
): string {
  let out = "";
  let i = 0;

  while (i < line.length) {
    const ch = line[i] ?? "";

    // インラインコード（可変長バッククォート）内は置換しない
    if (ch === "`") {
      let tickEnd = i;
      while (tickEnd < line.length && line[tickEnd] === "`") {
        tickEnd += 1;
      }
      const ticks = line.slice(i, tickEnd);
      const closeIdx = line.indexOf(ticks, tickEnd);
      if (closeIdx !== -1) {
        out += line.slice(i, closeIdx + ticks.length);
        i = closeIdx + ticks.length;
        continue;
      }
      out += ticks;
      i = tickEnd;
      continue;
    }

    if (ch === "!" && line[i + 1] === "[") {
      const extracted = tryReplaceSvgDataUriImage(
        line,
        i,
        placeholderHost,
        assets,
      );
      if (extracted) {
        out += extracted.replacement;
        i = extracted.nextIndex;
        continue;
      }
    }

    out += ch;
    i += 1;
  }

  return out;
}

function tryReplaceSvgDataUriImage(
  line: string,
  startIdx: number,
  placeholderHost: string,
  assets: string[],
): { replacement: string; nextIndex: number } | null {
  const closeBracket = findClosingBracket(line, startIdx + 1);
  if (closeBracket === -1 || line[closeBracket + 1] !== "(") return null;
  const destEnd = line.indexOf(")", closeBracket + 2);
  if (destEnd === -1) return null;
  const inner = line.slice(closeBracket + 2, destEnd);
  const urlMatch = /^\s*([^\s)]+)((?:\s+(?:"[^"]*"|'[^']*'))?\s*)$/.exec(inner);
  const rawUrl = urlMatch?.[1] ?? "";
  if (!SAFE_BASE64_SVG_DATA_URI_RE.test(rawUrl)) return null;
  const titleTail = urlMatch?.[2] ?? "";
  const idx = assets.length;
  assets.push(rawUrl);
  return {
    replacement: `${line.slice(startIdx, closeBracket + 2)}https://${placeholderHost}/${idx}${titleTail})`,
    nextIndex: destEnd + 1,
  };
}

function findClosingBracket(line: string, openIdx: number): number {
  let depth = 0;
  for (let i = openIdx; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === "[") {
      depth += 1;
    } else if (ch === "]") {
      depth -= 1;
      if (depth === 0) {
        return i;
      }
    }
  }
  return -1;
}

function extractSafeBase64SvgImages(
  markdown: string,
  placeholderHost: string,
): { markdown: string; assets: string[] } {
  const normalized = markdown.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  const assets: string[] = [];
  const outLines: string[] = [];
  let inFenceLen = 0;

  for (const line of lines) {
    if (inFenceLen > 0) {
      outLines.push(line);
      const closeMatch = /^ {0,3}(`{3,})\s*$/.exec(line);
      if (closeMatch?.[1] && closeMatch[1].length >= inFenceLen) {
        inFenceLen = 0;
      }
      continue;
    }

    const openMatch = /^ {0,3}(`{3,})[^`]*$/.exec(line);
    if (openMatch?.[1]) {
      inFenceLen = openMatch[1].length;
      outLines.push(line);
      continue;
    }

    outLines.push(replaceInlineSafeSvgImages(line, placeholderHost, assets));
  }

  return { markdown: outLines.join("\n"), assets };
}
