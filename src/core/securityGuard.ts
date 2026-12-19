/**
 * 未知データ検証・プロトタイプ汚染防御・Base64URL 変換の共通セキュリティ補助
 */

/** プロトタイプ汚染に悪用されうる禁止オブジェクトキー集合 */
export const FORBIDDEN_OBJECT_KEYS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

/** パディング無し RFC 4648 base64url 許可文字パターン */
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]*$/;

/**
 * 値が配列でない非 null オブジェクト（プレーンレコード候補）か判定する。
 */
export function isPlainRecord(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * `isPlainRecord` の互換エイリアス。
 */
export const isRecord = isPlainRecord;

/**
 * オブジェクト自身がプロトタイプ汚染の危険キー（`__proto__` / `constructor` / `prototype`）を持つか検査する。
 */
export function hasForbiddenObjectKey(
  record: Record<string, unknown>,
): boolean {
  for (const key of Object.keys(record)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key)) {
      return true;
    }
  }
  return false;
}

/**
 * オブジェクトキーがプロトタイプ汚染に悪用される禁止キーでないことを検証し、該当時は例外を送出する。
 */
export function assertSafeObjectKey(key: string, label: string): void {
  if (FORBIDDEN_OBJECT_KEYS.has(key)) {
    throw new Error(`${label} に不正なキーが含まれています。`);
  }
}

/**
 * バイト配列をパディング無し RFC 4648 base64url 文字列へ変換する。
 */
export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  // 引数上限によるスタックオーバーフローを避けるためチャンク単位で変換する
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

/**
 * パディング無し RFC 4648 base64url 文字列をバイト配列へデコードする。
 * 不正文字または不正長の場合は例外を送出する。
 */
export function base64UrlToBytes(encoded: string): Uint8Array<ArrayBuffer> {
  if (typeof encoded !== "string" || !BASE64URL_PATTERN.test(encoded)) {
    throw new Error("Invalid base64url characters");
  }
  if (encoded.length % 4 === 1) {
    throw new Error("Invalid base64url length");
  }
  if (encoded.length === 0) {
    return new Uint8Array(0);
  }
  const padLength = (4 - (encoded.length % 4)) % 4;
  const base64 =
    encoded.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLength);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
