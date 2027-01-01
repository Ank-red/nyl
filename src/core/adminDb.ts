/** 管理台帳のローカル永続化（IndexedDB／フォールバック）と厳格スキーマ検証・JSON バックアップ */

import {
  assertSafeObjectKey,
  hasForbiddenObjectKey,
  isPlainRecord,
} from "./securityGuard.ts";
import { BOX_ID_PATTERN, CURRENT_NEW_YEAR } from "./types.ts";
import type {
  AdminRecipientEntry,
  AdminVaultPayload,
  YearGreetingPayload,
} from "./types.ts";

/** 管理画面 IndexedDB のデータベース名 */
const ADMIN_DB_NAME = "ankred-nyl-admin";

/** 管理画面 IndexedDB のオブジェクトストア名 */
const ADMIN_STORE_NAME = "vault_store";

/** 管理画面 IndexedDB の台帳レコードキー */
const ADMIN_VAULT_KEY = "local_vault";

/** JSON バックアップの最大許容サイズ（5MB） */
export const MAX_ADMIN_BACKUP_BYTES = 5 * 1024 * 1024;

const ADMIN_DB_VERSION = 1;
const FALLBACK_STORAGE_KEY = "ankred-nyl-admin:local_vault";
const KEY_BASE64URL_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const PUBLISHED_DIGEST_PATTERN = /^[0-9a-f]{64}$/;
const YEAR_KEY_PATTERN = /^\d{4}$/;

let memoryFallbackVault: AdminVaultPayload | null = null;

function validateYearGreeting(
  yearKey: string,
  value: unknown,
  recipientId: string,
): YearGreetingPayload {
  if (!isPlainRecord(value) || hasForbiddenObjectKey(value)) {
    throw new Error(
      `宛先 ${recipientId} の ${yearKey} 年データが不正な形式です。`,
    );
  }
  const { year, cardYear, message, lotteryNumber } = value;
  if (
    typeof year !== "number" ||
    !Number.isInteger(year) ||
    year < 2000 ||
    year > 2100
  ) {
    throw new Error(
      `宛先 ${recipientId} の ${yearKey} 年データの year が不正です。`,
    );
  }
  if (String(year) !== yearKey) {
    throw new Error(
      `宛先 ${recipientId} の年キー (${yearKey}) と year (${year}) が一致しません。`,
    );
  }
  if (
    typeof cardYear !== "number" ||
    !Number.isInteger(cardYear) ||
    cardYear < 2000 ||
    cardYear > 2100
  ) {
    throw new Error(
      `宛先 ${recipientId} の ${yearKey} 年データの cardYear が不正です。`,
    );
  }
  if (typeof message !== "string") {
    throw new Error(
      `宛先 ${recipientId} の ${yearKey} 年データの message が文字列ではありません。`,
    );
  }
  if (typeof lotteryNumber !== "string") {
    throw new Error(
      `宛先 ${recipientId} の ${yearKey} 年データの lotteryNumber が文字列ではありません。`,
    );
  }

  return {
    year,
    cardYear,
    message,
    lotteryNumber,
  };
}

function validateSentYearsMap(
  sentYears: unknown,
  id: string,
): Record<string, boolean> {
  if (!isPlainRecord(sentYears)) {
    throw new Error(`宛先 "${id}" の sentYears がオブジェクトではありません。`);
  }
  const cleanSentYears: Record<string, boolean> = {};
  for (const [yearKey, flag] of Object.entries(sentYears)) {
    assertSafeObjectKey(yearKey, "sentYears");
    if (!YEAR_KEY_PATTERN.test(yearKey) || typeof flag !== "boolean") {
      throw new Error(`宛先 "${id}" の sentYears["${yearKey}"] が不正です。`);
    }
    cleanSentYears[yearKey] = flag;
  }
  return cleanSentYears;
}

function validateYearsGreetingMap(
  years: unknown,
  id: string,
): Record<string, YearGreetingPayload> {
  if (!isPlainRecord(years)) {
    throw new Error(`宛先 "${id}" の years がオブジェクトではありません。`);
  }
  const cleanYears: Record<string, YearGreetingPayload> = {};
  for (const [yearKey, yearEntry] of Object.entries(years)) {
    assertSafeObjectKey(yearKey, "years");
    if (!YEAR_KEY_PATTERN.test(yearKey)) {
      throw new Error(
        `宛先 "${id}" の年キー "${yearKey}" が 4 桁年ではありません。`,
      );
    }
    cleanYears[yearKey] = validateYearGreeting(yearKey, yearEntry, id);
  }
  return cleanYears;
}

const REQUIRED_RECIPIENT_STRING_FIELDS = [
  "recipientName",
  "honorific",
  "postalCode",
  "addressVertical",
] as const;

function readRecipientStrings(
  record: Record<string, unknown>,
  id: string,
): Record<(typeof REQUIRED_RECIPIENT_STRING_FIELDS)[number], string> {
  const out = {} as Record<
    (typeof REQUIRED_RECIPIENT_STRING_FIELDS)[number],
    string
  >;
  for (const field of REQUIRED_RECIPIENT_STRING_FIELDS) {
    const val = record[field];
    if (typeof val !== "string") {
      throw new Error(`宛先 "${id}" の ${field} が文字列ではありません。`);
    }
    out[field] = val;
  }
  return out;
}

function validateRecipientEntry(
  value: unknown,
  index: number,
  seenIds: Set<string>,
): AdminRecipientEntry {
  if (!isPlainRecord(value) || hasForbiddenObjectKey(value)) {
    throw new Error(
      `宛先レコード #${index + 1} がオブジェクトではありません。`,
    );
  }

  const {
    id,
    keyBase64Url,
    showAddress,
    sentYears,
    years,
    note,
    publishedDigest,
    updatedAt,
  } = value;

  if (typeof id !== "string" || !BOX_ID_PATTERN.test(id)) {
    throw new Error(`宛先レコード #${index + 1} の id が規約違反です。`);
  }
  if (seenIds.has(id)) {
    throw new Error(`宛先 ID "${id}" が重複しています。`);
  }
  seenIds.add(id);

  if (
    typeof keyBase64Url !== "string" ||
    !KEY_BASE64URL_PATTERN.test(keyBase64Url)
  ) {
    throw new Error(
      `宛先 "${id}" の共有鍵 keyBase64Url（256-bit base64url 43 文字）が不正です。`,
    );
  }
  const strings = readRecipientStrings(value, id);
  if (typeof showAddress !== "boolean") {
    throw new Error(`宛先 "${id}" の showAddress が真偽値ではありません。`);
  }
  if (note !== undefined && typeof note !== "string") {
    throw new Error(`宛先 "${id}" の note が文字列ではありません。`);
  }
  if (
    publishedDigest !== undefined &&
    (typeof publishedDigest !== "string" ||
      !PUBLISHED_DIGEST_PATTERN.test(publishedDigest))
  ) {
    throw new Error(
      `宛先 "${id}" の publishedDigest が 64 桁 16 進 SHA-256 ではありません。`,
    );
  }
  if (typeof updatedAt !== "string" || updatedAt.length === 0) {
    throw new Error(`宛先 "${id}" の updatedAt が不正です。`);
  }

  return {
    id,
    keyBase64Url,
    ...strings,
    showAddress,
    sentYears: validateSentYearsMap(sentYears, id),
    years: validateYearsGreetingMap(years, id),
    ...(note !== undefined ? { note } : {}),
    ...(publishedDigest !== undefined ? { publishedDigest } : {}),
    updatedAt,
  };
}

/** 空の初期管理台帳ペイロードを生成する。 */
export function createEmptyAdminVault(
  defaultYear: number = CURRENT_NEW_YEAR,
): AdminVaultPayload {
  return {
    schemaVersion: 1,
    defaultYear,
    recipients: [],
    updatedAt: new Date().toISOString(),
  };
}

/** 任意の未知データを `AdminVaultPayload` スキーマとして厳格検証し、安全なクローンを返す。 */
export function validateAdminVaultPayload(value: unknown): AdminVaultPayload {
  if (!isPlainRecord(value) || hasForbiddenObjectKey(value)) {
    throw new Error(
      "台帳データのルートは JSON オブジェクトである必要があります。",
    );
  }

  const { schemaVersion, defaultYear, recipients, updatedAt } = value;
  if (schemaVersion !== 1) {
    throw new Error("未対応の schemaVersion です（1 のみ対応）。");
  }
  if (
    typeof defaultYear !== "number" ||
    !Number.isInteger(defaultYear) ||
    defaultYear < 2000 ||
    defaultYear > 2100
  ) {
    throw new Error("defaultYear は 2000〜2100 の整数である必要があります。");
  }
  if (typeof updatedAt !== "string" || updatedAt.length === 0) {
    throw new Error("updatedAt が不正です。");
  }
  if (!Array.isArray(recipients)) {
    throw new Error("recipients は配列である必要があります。");
  }

  const seenIds = new Set<string>();
  const cleanRecipients = recipients.map((item, idx) =>
    validateRecipientEntry(item, idx, seenIds),
  );

  return {
    schemaVersion: 1,
    defaultYear,
    recipients: cleanRecipients,
    updatedAt,
  };
}

/** 管理台帳を整形済み JSON バックアップ文字列へシリアライズする。 */
export function serializeAdminBackupJson(payload: AdminVaultPayload): string {
  const validated = validateAdminVaultPayload(payload);
  return JSON.stringify(validated, null, 2);
}

/** JSON バックアップ文字列を 5MB 上限・厳格スキーマ検証付きで復元する。 */
export function parseAdminBackupJson(rawJson: string): AdminVaultPayload {
  if (typeof rawJson !== "string") {
    throw new Error("バックアップデータは文字列である必要があります。");
  }
  const byteLength = new TextEncoder().encode(rawJson).byteLength;
  if (byteLength === 0) {
    throw new Error("バックアップ JSON が空です。");
  }
  if (byteLength > MAX_ADMIN_BACKUP_BYTES) {
    throw new Error("バックアップ JSON が上限サイズ（5MB）を超えています。");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("バックアップ JSON の構文が破損しています。");
  }

  return validateAdminVaultPayload(parsed);
}

function hasIndexedDb(): boolean {
  return (
    typeof globalThis.indexedDB !== "undefined" && globalThis.indexedDB !== null
  );
}

function openAdminDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(ADMIN_DB_NAME, ADMIN_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(ADMIN_STORE_NAME)) {
        db.createObjectStore(ADMIN_STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(
        request.error ?? new Error("IndexedDB のオープンに失敗しました。"),
      );
  });
}

function loadFromFallbackStorage(): AdminVaultPayload | null {
  try {
    if (typeof globalThis.localStorage !== "undefined") {
      const raw = globalThis.localStorage.getItem(FALLBACK_STORAGE_KEY);
      if (raw) {
        return parseAdminBackupJson(raw);
      }
    }
  } catch {
    // localStorage 不可または破損時はメモリフォールバックへ移行
  }
  return memoryFallbackVault ? structuredClone(memoryFallbackVault) : null;
}

function saveToFallbackStorage(cleanPayload: AdminVaultPayload): void {
  memoryFallbackVault = structuredClone(cleanPayload);
  try {
    if (typeof globalThis.localStorage !== "undefined") {
      globalThis.localStorage.setItem(
        FALLBACK_STORAGE_KEY,
        JSON.stringify(cleanPayload),
      );
    }
  } catch {
    // QuotaExceeded / プライベートブラウジング制限時はメモリ保持のみ継続
  }
}

/** ブラウザの IndexedDB（不在時は localStorage / メモリ）からローカル管理台帳を読み込む。 */
export async function loadLocalAdminVault(): Promise<AdminVaultPayload | null> {
  if (!hasIndexedDb()) {
    return loadFromFallbackStorage();
  }

  try {
    const db = await openAdminDb();
    try {
      const stored = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(ADMIN_STORE_NAME, "readonly");
        const store = tx.objectStore(ADMIN_STORE_NAME);
        const req = store.get(ADMIN_VAULT_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () =>
          reject(
            req.error ?? new Error("IndexedDB からの読み込みに失敗しました。"),
          );
      });

      if (stored === undefined || stored === null) {
        return null;
      }
      return validateAdminVaultPayload(stored);
    } finally {
      db.close();
    }
  } catch {
    return loadFromFallbackStorage();
  }
}

/**
 * ローカル管理台帳をプレーンオブジェクトへ検証・クローンした上で IndexedDB へ保存する。 IndexedDB 不在または利用不可環境では
 * localStorage / メモリへ安全フォールバックする。
 */
export async function saveLocalAdminVault(
  payload: AdminVaultPayload,
): Promise<void> {
  const cleanPayload = structuredClone(validateAdminVaultPayload(payload));

  if (!hasIndexedDb()) {
    saveToFallbackStorage(cleanPayload);
    return;
  }

  try {
    const db = await openAdminDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(ADMIN_STORE_NAME, "readwrite");
        const store = tx.objectStore(ADMIN_STORE_NAME);
        store.put(cleanPayload, ADMIN_VAULT_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(tx.error ?? new Error("IndexedDB への保存に失敗しました。"));
        tx.onabort = () =>
          reject(
            tx.error ??
              new Error("IndexedDB のトランザクションが中断されました。"),
          );
      });
    } finally {
      db.close();
    }
    memoryFallbackVault = structuredClone(cleanPayload);
  } catch {
    saveToFallbackStorage(cleanPayload);
  }
}
