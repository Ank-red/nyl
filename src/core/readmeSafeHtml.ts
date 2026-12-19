/**
 * `@ankred/toolkit-dev/readme` へ委譲する案内用 Markdown 安全 HTML 変換・URL サニタイズ
 */

import {
  renderSafeReadmeMarkdown,
  sanitizeReadmeUrl,
} from "@ankred/toolkit-dev/readme";

/**
 * 危険スキーム（javascript / vbscript / data / file / blob / プロトコル相対 //）を遮断する。
 * 実装本体は `@ankred/toolkit-dev/readme` へ共通化している。
 */
export function sanitizeGuideUrl(rawUrl: string): string | null {
  return sanitizeReadmeUrl(rawUrl);
}

/**
 * Markdown 本文を XSS 無害化済み HTML へ変換する。
 * 実装本体は `@ankred/toolkit-dev/readme` へ共通化している。
 */
export function renderSafeReadmeHtml(markdown: string): string {
  return renderSafeReadmeMarkdown(markdown.replace(/\u0000/g, "")).html;
}
