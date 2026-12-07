import {
  BOX_AAD_PREFIX,
  BOX_ID_PATTERN,
  VAULT_AAD,
  VAULT_PBKDF2_ITERATIONS,
} from "./types.ts";
import type {
  AdminRecipientEntry,
  AdminVaultPayload,
  DecryptedBoxPayload,
  EncryptedBoxEnvelope,
  EncryptedVaultEnvelope,
  YearGreetingPayload,
} from "./types.ts";

/** AES-256 鍵長（バイト） */
const AES_256_KEY_BYTES = 32;

/** AES-GCM 初期化ベクトル長（バイト） */
const AES_GCM_IV_BYTES = 12;

/** AES-GCM 認証タグ長（バイト） */
const AES_GCM_TAG_BYTES = 16;

/** 管理台帳 PBKDF2 ソルト長（バイト） */
const VAULT_SALT_BYTES = 16;

/** PBKDF2 反復回数の安全上限（DoS 防止） */
export const MAX_VAULT_PBKDF2_ITERATIONS = 2_000_000;

/** パディング無し RFC 4648 base64url 許可文字パターン */
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]*$/;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: true });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toArrayBufferBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

function encodeUtf8(value: string): Uint8Array<ArrayBuffer> {
  return toArrayBufferBytes(textEncoder.encode(value));
}

function isYearGreetingPayload(value: unknown): value is YearGreetingPayload {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.year === "number" &&
    Number.isFinite(value.year) &&
    typeof value.cardYear === "number" &&
    Number.isFinite(value.cardYear) &&
    typeof value.message === "string" &&
    typeof value.lotteryNumber === "string"
  );
}

function isYearsRecord(
  value: unknown,
): value is Record<string, YearGreetingPayload> {
  if (!isRecord(value)) {
    return false;
  }
  for (const entry of Object.values(value)) {
    if (!isYearGreetingPayload(entry)) {
      return false;
    }
  }
  return true;
}

function isDecryptedBoxPayload(value: unknown): value is DecryptedBoxPayload {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.recipientName === "string" &&
    typeof value.honorific === "string" &&
    typeof value.postalCode === "string" &&
    typeof value.addressVertical === "string" &&
    typeof value.showAddress === "boolean" &&
    isYearsRecord(value.years)
  );
}

function isSentYearsRecord(value: unknown): value is Record<string, boolean> {
  if (!isRecord(value)) {
    return false;
  }
  for (const flag of Object.values(value)) {
    if (typeof flag !== "boolean") {
      return false;
    }
  }
  return true;
}

function isAdminRecipientEntry(value: unknown): value is AdminRecipientEntry {
  if (!isRecord(value)) {
    return false;
  }
  if (value.note !== undefined && typeof value.note !== "string") {
    return false;
  }
  return (
    typeof value.id === "string" &&
    typeof value.keyBase64Url === "string" &&
    typeof value.recipientName === "string" &&
    typeof value.honorific === "string" &&
    typeof value.postalCode === "string" &&
    typeof value.addressVertical === "string" &&
    typeof value.showAddress === "boolean" &&
    isSentYearsRecord(value.sentYears) &&
    isYearsRecord(value.years) &&
    typeof value.updatedAt === "string"
  );
}

function isAdminVaultPayload(value: unknown): value is AdminVaultPayload {
  if (!isRecord(value)) {
    return false;
  }
  if (
    value.schemaVersion !== 1 ||
    typeof value.defaultYear !== "number" ||
    !Number.isFinite(value.defaultYear) ||
    !Array.isArray(value.recipients) ||
    typeof value.updatedAt !== "string"
  ) {
    return false;
  }
  return value.recipients.every((entry) => isAdminRecipientEntry(entry));
}

function assertValidBoxId(boxId: string): void {
  if (typeof boxId !== "string" || !BOX_ID_PATTERN.test(boxId)) {
    throw new Error("Invalid boxId format");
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

/**
 * 256-bit（32 バイト）の暗号学的乱数鍵を生成し、43 文字の base64url 文字列として返す。
 */
export function generateBoxKeyBase64Url(): string {
  const keyBytes = crypto.getRandomValues(new Uint8Array(AES_256_KEY_BYTES));
  return bytesToBase64Url(keyBytes);
}

/**
 * 私書箱ペイロードを AES-256-GCM で暗号化する。
 * 呼び出しごとに必ず新規 12 バイト CSPRNG IV を生成し、AAD に `BOX_AAD_PREFIX + boxId` を束縛する。
 */
export async function encryptBoxPayload(
  boxId: string,
  keyBase64Url: string,
  payload: DecryptedBoxPayload,
): Promise<EncryptedBoxEnvelope> {
  assertValidBoxId(boxId);
  if (!isDecryptedBoxPayload(payload)) {
    throw new Error("Invalid box payload structure");
  }

  const keyBytes = base64UrlToBytes(keyBase64Url);
  if (keyBytes.byteLength !== AES_256_KEY_BYTES) {
    throw new Error("Box encryption key must be exactly 32 bytes");
  }

  const iv = crypto.getRandomValues(new Uint8Array(AES_GCM_IV_BYTES));
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );
  const additionalData = encodeUtf8(`${BOX_AAD_PREFIX}${boxId}`);
  const plaintext = encodeUtf8(JSON.stringify(payload));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData },
    cryptoKey,
    plaintext,
  );

  return {
    v: 1,
    alg: "AES-256-GCM",
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(new Uint8Array(ciphertext)),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * 暗号化私書箱エンベロープを AES-256-GCM で検証・復号し、ペイロード構造を検査して返す。
 */
export async function decryptBoxPayload(
  boxId: string,
  keyBase64Url: string,
  envelope: EncryptedBoxEnvelope,
): Promise<DecryptedBoxPayload> {
  assertValidBoxId(boxId);
  if (
    !isRecord(envelope) ||
    envelope.v !== 1 ||
    envelope.alg !== "AES-256-GCM" ||
    typeof envelope.iv !== "string" ||
    typeof envelope.ct !== "string"
  ) {
    throw new Error("Invalid encrypted box envelope");
  }

  const keyBytes = base64UrlToBytes(keyBase64Url);
  if (keyBytes.byteLength !== AES_256_KEY_BYTES) {
    throw new Error("Box decryption key must be exactly 32 bytes");
  }

  const iv = base64UrlToBytes(envelope.iv);
  if (iv.byteLength !== AES_GCM_IV_BYTES) {
    throw new Error("Box IV must be exactly 12 bytes");
  }

  const ciphertext = base64UrlToBytes(envelope.ct);
  if (ciphertext.byteLength < AES_GCM_TAG_BYTES) {
    throw new Error("Box ciphertext is too short");
  }

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "AES-GCM" },
    false,
    ["decrypt"],
  );
  const additionalData = encodeUtf8(`${BOX_AAD_PREFIX}${boxId}`);
  const plaintextBuffer = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData },
    cryptoKey,
    ciphertext,
  );

  const parsed: unknown = JSON.parse(textDecoder.decode(plaintextBuffer));
  if (!isDecryptedBoxPayload(parsed)) {
    throw new Error("Decrypted box payload failed schema validation");
  }
  return parsed;
}

async function deriveVaultAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  usage: "encrypt" | "decrypt",
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    "raw",
    encodeUtf8(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    [usage],
  );
}

/**
 * 管理台帳ペイロードを PBKDF2-HMAC-SHA256 + AES-256-GCM で暗号化する。
 * 呼び出しごとに必ず新規 16 バイト salt・新規 12 バイト IV を生成し、反復回数は最低 210,000 回を強制する。
 */
export async function encryptAdminVault(
  passphrase: string,
  payload: AdminVaultPayload,
  iterations?: number,
): Promise<Omit<EncryptedVaultEnvelope, "revision">> {
  if (typeof passphrase !== "string" || passphrase.length === 0) {
    throw new Error("Vault passphrase must not be empty");
  }
  if (!isAdminVaultPayload(payload)) {
    throw new Error("Invalid admin vault payload structure");
  }

  const requestedIterations = iterations ?? VAULT_PBKDF2_ITERATIONS;
  if (!Number.isSafeInteger(requestedIterations)) {
    throw new Error("PBKDF2 iterations must be a safe integer");
  }
  const effectiveIterations = Math.max(
    VAULT_PBKDF2_ITERATIONS,
    requestedIterations,
  );
  if (effectiveIterations > MAX_VAULT_PBKDF2_ITERATIONS) {
    throw new Error("PBKDF2 iterations exceed safety limit");
  }

  const salt = crypto.getRandomValues(new Uint8Array(VAULT_SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(AES_GCM_IV_BYTES));
  const aesKey = await deriveVaultAesKey(
    passphrase,
    salt,
    effectiveIterations,
    "encrypt",
  );
  const additionalData = encodeUtf8(VAULT_AAD);
  const plaintext = encodeUtf8(JSON.stringify(payload));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData },
    aesKey,
    plaintext,
  );

  return {
    v: 1,
    kdf: "PBKDF2-SHA256",
    iter: effectiveIterations,
    salt: bytesToBase64Url(salt),
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(new Uint8Array(ciphertext)),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * 暗号化管理台帳エンベロープを PBKDF2-HMAC-SHA256 + AES-256-GCM で検証・復号する。
 */
export async function decryptAdminVault(
  passphrase: string,
  envelope: EncryptedVaultEnvelope,
): Promise<AdminVaultPayload> {
  if (typeof passphrase !== "string" || passphrase.length === 0) {
    throw new Error("Vault passphrase must not be empty");
  }
  if (
    !isRecord(envelope) ||
    envelope.v !== 1 ||
    envelope.kdf !== "PBKDF2-SHA256" ||
    typeof envelope.iter !== "number" ||
    !Number.isSafeInteger(envelope.iter) ||
    typeof envelope.salt !== "string" ||
    typeof envelope.iv !== "string" ||
    typeof envelope.ct !== "string"
  ) {
    throw new Error("Invalid encrypted vault envelope");
  }
  if (
    envelope.iter < VAULT_PBKDF2_ITERATIONS ||
    envelope.iter > MAX_VAULT_PBKDF2_ITERATIONS
  ) {
    throw new Error("Vault PBKDF2 iterations out of allowed range");
  }

  const salt = base64UrlToBytes(envelope.salt);
  if (salt.byteLength !== VAULT_SALT_BYTES) {
    throw new Error("Vault salt must be exactly 16 bytes");
  }

  const iv = base64UrlToBytes(envelope.iv);
  if (iv.byteLength !== AES_GCM_IV_BYTES) {
    throw new Error("Vault IV must be exactly 12 bytes");
  }

  const ciphertext = base64UrlToBytes(envelope.ct);
  if (ciphertext.byteLength < AES_GCM_TAG_BYTES) {
    throw new Error("Vault ciphertext is too short");
  }

  const aesKey = await deriveVaultAesKey(
    passphrase,
    salt,
    envelope.iter,
    "decrypt",
  );
  const additionalData = encodeUtf8(VAULT_AAD);
  const plaintextBuffer = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData },
    aesKey,
    ciphertext,
  );

  const parsed: unknown = JSON.parse(textDecoder.decode(plaintextBuffer));
  if (!isAdminVaultPayload(parsed)) {
    throw new Error("Decrypted admin vault payload failed schema validation");
  }
  return parsed;
}

/**
 * `Authorization: Bearer <token>` と期待するシークレットを、
 * 双方 SHA-256 で固定 32 バイト化した上で定数時間（全バイト XOR 累積）比較する。
 */
export async function verifyBearerTokenConstantTime(
  authHeader: string | null,
  expectedSecret: string,
): Promise<boolean> {
  if (
    typeof authHeader !== "string" ||
    typeof expectedSecret !== "string" ||
    expectedSecret.length === 0
  ) {
    return false;
  }

  const match = /^Bearer ([^\s]+)$/.exec(authHeader);
  if (!match) {
    return false;
  }
  const presentedToken = match[1];
  if (!presentedToken) {
    return false;
  }

  const [presentedDigest, expectedDigest] = await Promise.all([
    crypto.subtle.digest("SHA-256", encodeUtf8(presentedToken)),
    crypto.subtle.digest("SHA-256", encodeUtf8(expectedSecret)),
  ]);
  const a = new Uint8Array(presentedDigest);
  const b = new Uint8Array(expectedDigest);
  if (a.byteLength !== 32 || b.byteLength !== 32) {
    return false;
  }

  let diff = 0;
  for (let i = 0; i < 32; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}
