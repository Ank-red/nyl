import { validateAdminVaultPayload } from "./adminDb.ts";
import {
  type AdminRecipientEntry,
  type AdminVaultPayload,
  BOX_AAD_PREFIX,
  BOX_ID_PATTERN,
  type DecryptedBoxPayload,
  type EncryptedBoxEnvelope,
  type EncryptedVaultEnvelope,
  type GetVaultResponse,
  type PublishBoxesRequest,
  type PutVaultRequest,
  VAULT_AAD,
  VAULT_PBKDF2_ITERATIONS,
  type YearGreetingPayload,
} from "./types.ts";

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const MAX_PBKDF2_ITERATIONS = 2_000_000;
const AES_GCM_IV_BYTES = 12;
const PBKDF2_SALT_BYTES = 16;
const AES_256_KEY_BYTES = 32;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/** 管理 API 呼び出し時の HTTP / 業務エラー */
export class AdminApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string = "API_ERROR") {
    super(message);
    this.name = "AdminApiError";
    this.status = status;
    this.code = code;
  }
}

/**
 * バイト列をパディング無し base64url 文字列へ変換する。
 */
export function bytesToBase64Url(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    for (let j = 0; j < slice.length; j++) {
      binary += String.fromCharCode(slice[j] as number);
    }
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

/**
 * パディング無し base64url 文字列を厳格検証付きで `Uint8Array<ArrayBuffer>` へ復号する。
 */
export function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  if (
    typeof input !== "string" ||
    input.length === 0 ||
    !BASE64URL_PATTERN.test(input)
  ) {
    throw new Error("不正な base64url 文字列です。");
  }
  const mod = input.length % 4;
  if (mod === 1) {
    throw new Error("base64url 文字列の長さが不正です。");
  }
  const padded =
    input.replace(/-/g, "+").replace(/_/g, "/") +
    (mod === 0 ? "" : "=".repeat(4 - mod));
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(length);
  const bytes = new Uint8Array(buffer);
  crypto.getRandomValues(bytes);
  return bytes;
}

function encodeUtf8Buffer(text: string): Uint8Array<ArrayBuffer> {
  const encoded = textEncoder.encode(text);
  const buffer = new ArrayBuffer(encoded.byteLength);
  const copy = new Uint8Array(buffer);
  copy.set(encoded);
  return copy;
}

async function deriveVaultAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  usage: "encrypt" | "decrypt",
): Promise<CryptoKey> {
  if (typeof passphrase !== "string" || passphrase.length === 0) {
    throw new Error("管理台帳の E2EE パスフレーズを入力してください。");
  }
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encodeUtf8Buffer(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt,
      iterations,
    },
    keyMaterial,
    {
      name: "AES-GCM",
      length: 256,
    },
    false,
    [usage],
  );
}

/**
 * 管理台帳を PBKDF2-HMAC-SHA-256（210,000 回）＋ AES-256-GCM でゼロ知識暗号化する。
 * 呼び出しごとに必ず新規 16B salt と新規 12B IV を CSPRNG で生成する。
 */
export async function encryptVaultForRemote(
  passphrase: string,
  payload: AdminVaultPayload,
): Promise<Omit<EncryptedVaultEnvelope, "revision">> {
  const cleanPayload = validateAdminVaultPayload(payload);
  const salt = randomBytes(PBKDF2_SALT_BYTES);
  const iv = randomBytes(AES_GCM_IV_BYTES);
  const aesKey = await deriveVaultAesKey(
    passphrase,
    salt,
    VAULT_PBKDF2_ITERATIONS,
    "encrypt",
  );

  const plaintext = encodeUtf8Buffer(JSON.stringify(cleanPayload));
  const aad = encodeUtf8Buffer(VAULT_AAD);
  const cipherBuffer = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: aad,
    },
    aesKey,
    plaintext,
  );

  return {
    v: 1,
    kdf: "PBKDF2-SHA256",
    iter: VAULT_PBKDF2_ITERATIONS,
    salt: bytesToBase64Url(salt),
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(new Uint8Array(cipherBuffer)),
    updatedAt: cleanPayload.updatedAt,
  };
}

/**
 * 暗号化済み管理台帳エンベロープをパスフレーズで復号し、厳格スキーマ検証済み台帳を返す。
 */
export async function decryptVaultFromRemote(
  passphrase: string,
  envelope: EncryptedVaultEnvelope | Omit<EncryptedVaultEnvelope, "revision">,
): Promise<AdminVaultPayload> {
  if (envelope.v !== 1 || envelope.kdf !== "PBKDF2-SHA256") {
    throw new Error("未対応の Vault エンベロープ形式です。");
  }
  if (
    !Number.isInteger(envelope.iter) ||
    envelope.iter < VAULT_PBKDF2_ITERATIONS ||
    envelope.iter > MAX_PBKDF2_ITERATIONS
  ) {
    throw new Error("Vault の PBKDF2 反復回数が許容範囲外です。");
  }

  const salt = base64UrlToBytes(envelope.salt);
  const iv = base64UrlToBytes(envelope.iv);
  const ct = base64UrlToBytes(envelope.ct);
  if (salt.byteLength !== PBKDF2_SALT_BYTES) {
    throw new Error("Vault の salt 長が不正です。");
  }
  if (iv.byteLength !== AES_GCM_IV_BYTES) {
    throw new Error("Vault の IV 長が不正です。");
  }

  const aesKey = await deriveVaultAesKey(
    passphrase,
    salt,
    envelope.iter,
    "decrypt",
  );
  const aad = encodeUtf8Buffer(VAULT_AAD);

  let plainBuffer: ArrayBuffer;
  try {
    plainBuffer = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv,
        additionalData: aad,
      },
      aesKey,
      ct,
    );
  } catch {
    throw new Error(
      "管理台帳の復号に失敗しました。パスフレーズを確認してください。",
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(textDecoder.decode(plainBuffer));
  } catch {
    throw new Error("復号した管理台帳 JSON の解析に失敗しました。");
  }
  return validateAdminVaultPayload(parsed);
}

/**
 * 管理者レコードから公開私書箱用の最小ペイロードのみを抽出する。
 * `note`・`sentYears`・`keyBase64Url` 等の管理情報は絶対に含めない。
 */
export function toPublicBoxPayload(
  entry: AdminRecipientEntry,
): DecryptedBoxPayload {
  const years: Record<string, YearGreetingPayload> = {};
  for (const [yearKey, item] of Object.entries(entry.years)) {
    years[yearKey] = {
      year: item.year,
      cardYear: item.cardYear,
      message: item.message,
      lotteryNumber: item.lotteryNumber,
    };
  }

  return {
    recipientName: entry.recipientName,
    honorific: entry.honorific,
    postalCode: entry.postalCode,
    addressVertical: entry.addressVertical,
    showAddress: entry.showAddress,
    years,
  };
}

/**
 * 1 宛先分の公開私書箱ペイロードを AES-256-GCM で暗号化する。
 * 毎回必ず 12 バイト CSPRNG IV を新規生成し、AAD に `nyl-box:v1:${entry.id}` を付与する。
 */
export async function encryptBoxForRecipient(
  entry: AdminRecipientEntry,
): Promise<EncryptedBoxEnvelope> {
  if (!BOX_ID_PATTERN.test(entry.id)) {
    throw new Error(`不正な私書箱 ID です: ${entry.id}`);
  }
  const keyBytes = base64UrlToBytes(entry.keyBase64Url);
  if (keyBytes.byteLength !== AES_256_KEY_BYTES) {
    throw new Error(`宛先 "${entry.id}" の共有鍵が 256-bit ではありません。`);
  }

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );

  // 重要: IV 再利用厳禁のため暗号化ごとに毎回新規 12B CSPRNG IV を生成
  const iv = randomBytes(AES_GCM_IV_BYTES);
  const aad = encodeUtf8Buffer(`${BOX_AAD_PREFIX}${entry.id}`);
  const publicPayload = toPublicBoxPayload(entry);
  const plaintext = encodeUtf8Buffer(JSON.stringify(publicPayload));

  const cipherBuffer = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: aad,
    },
    cryptoKey,
    plaintext,
  );

  return {
    v: 1,
    alg: "AES-256-GCM",
    iv: bytesToBase64Url(iv),
    ct: bytesToBase64Url(new Uint8Array(cipherBuffer)),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * 全宛先を一括公開 API (`POST /api/admin/publish`) 用リクエストへ変換する。
 * すべての宛先を毎回新規 12B IV で AES-256-GCM 暗号化する。
 */
export async function buildPublishBoxesRequest(
  recipients: readonly AdminRecipientEntry[],
): Promise<PublishBoxesRequest> {
  const seenIds = new Set<string>();
  const boxes: PublishBoxesRequest["boxes"] = [];

  for (const entry of recipients) {
    if (seenIds.has(entry.id)) {
      throw new Error(`公開対象の宛先 ID "${entry.id}" が重複しています。`);
    }
    seenIds.add(entry.id);
    const envelope = await encryptBoxForRecipient(entry);
    boxes.push({
      id: entry.id,
      envelope,
    });
  }

  return { boxes };
}

function normalizeBaseUrl(baseUrl?: string): string {
  if (!baseUrl) {
    return "";
  }
  return baseUrl.replace(/\/+$/g, "");
}

function assertAdminToken(adminToken: string): string {
  const trimmed = adminToken.trim();
  if (trimmed.length === 0) {
    throw new Error("管理者 API トークンを入力してください。");
  }
  return trimmed;
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as Record<string, unknown>;
    if (typeof data.error === "string" && data.error.length > 0) {
      return data.error;
    }
    if (typeof data.message === "string" && data.message.length > 0) {
      return data.message;
    }
  } catch {
    // 非 JSON エラー応答はステータス表示へフォールバック
  }
  return `HTTP ${response.status} ${response.statusText}`.trim();
}

/** `fetch` 互換の最小関数型（テスト時のモック注入用） */
export type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export interface PullRemoteVaultOptions {
  baseUrl?: string;
  adminToken: string;
  passphrase: string;
  fetchFn?: FetchLike;
}

export type PullRemoteVaultResult =
  | { exists: false; revision: 0; payload: null }
  | {
      exists: true;
      revision: number;
      updatedAt: string;
      payload: AdminVaultPayload;
    };

/**
 * リモート E2EE 管理台帳を取得して復号する (`GET /api/admin/vault`)。
 */
export async function pullRemoteVault(
  options: PullRemoteVaultOptions,
): Promise<PullRemoteVaultResult> {
  const token = assertAdminToken(options.adminToken);
  const fetcher = options.fetchFn ?? globalThis.fetch;
  const url = `${normalizeBaseUrl(options.baseUrl)}/api/admin/vault`;

  const response = await fetcher(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    const detail = await readErrorMessage(response);
    throw new AdminApiError(
      `リモート台帳の取得に失敗しました (${response.status}): ${detail}`,
      response.status,
      response.status === 401 || response.status === 403
        ? "UNAUTHORIZED"
        : "PULL_FAILED",
    );
  }

  const body = (await response.json()) as GetVaultResponse;
  if (!body.exists) {
    return { exists: false, revision: 0, payload: null };
  }

  const payload = await decryptVaultFromRemote(options.passphrase, body.vault);
  return {
    exists: true,
    revision: body.vault.revision,
    updatedAt: body.vault.updatedAt,
    payload,
  };
}

export interface PushRemoteVaultOptions {
  baseUrl?: string;
  adminToken: string;
  passphrase: string;
  expectedRevision: number;
  payload: AdminVaultPayload;
  fetchFn?: FetchLike;
}

export interface PushRemoteVaultResult {
  revision: number;
  updatedAt: string;
}

/**
 * 管理台帳をゼロ知識暗号化してリモート保存する (`PUT /api/admin/vault`)。
 * 楽観ロック競合（`409 Conflict`）時は `AdminApiError(status=409, code="CONFLICT")` を送出する。
 */
export async function pushRemoteVault(
  options: PushRemoteVaultOptions,
): Promise<PushRemoteVaultResult> {
  const token = assertAdminToken(options.adminToken);
  const fetcher = options.fetchFn ?? globalThis.fetch;
  const url = `${normalizeBaseUrl(options.baseUrl)}/api/admin/vault`;

  const encryptedVault = await encryptVaultForRemote(
    options.passphrase,
    options.payload,
  );
  const requestBody: PutVaultRequest = {
    expectedRevision: options.expectedRevision,
    vault: encryptedVault,
  };

  const response = await fetcher(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Nyl-Request": "1",
      Accept: "application/json",
    },
    body: JSON.stringify(requestBody),
  });

  if (response.status === 409) {
    const detail = await readErrorMessage(response);
    throw new AdminApiError(
      `リモート台帳が他の操作で更新されています（409 Conflict）: ${detail}`,
      409,
      "CONFLICT",
    );
  }

  if (!response.ok) {
    const detail = await readErrorMessage(response);
    throw new AdminApiError(
      `リモート台帳の保存に失敗しました (${response.status}): ${detail}`,
      response.status,
      response.status === 401 || response.status === 403
        ? "UNAUTHORIZED"
        : "PUSH_FAILED",
    );
  }

  let revision = options.expectedRevision + 1;
  let updatedAt = encryptedVault.updatedAt;
  try {
    const data = (await response.json()) as Record<string, unknown>;
    if (typeof data.revision === "number" && Number.isInteger(data.revision)) {
      revision = data.revision;
    }
    if (typeof data.updatedAt === "string" && data.updatedAt.length > 0) {
      updatedAt = data.updatedAt;
    }
  } catch {
    // 204 等で空ボディの場合も期待リビジョンで補完
  }

  return { revision, updatedAt };
}

export interface PublishAllBoxesOptions {
  baseUrl?: string;
  adminToken: string;
  recipients: readonly AdminRecipientEntry[];
  fetchFn?: FetchLike;
}

export interface PublishAllBoxesResult {
  publishedCount: number;
  updatedAt: string;
}

/**
 * 全宛先の個別私書箱を新規 IV で AES-256-GCM 暗号化し、一括公開する (`POST /api/admin/publish`)。
 */
export async function publishAllBoxes(
  options: PublishAllBoxesOptions,
): Promise<PublishAllBoxesResult> {
  const token = assertAdminToken(options.adminToken);
  const fetcher = options.fetchFn ?? globalThis.fetch;
  const url = `${normalizeBaseUrl(options.baseUrl)}/api/admin/publish`;

  const requestBody = await buildPublishBoxesRequest(options.recipients);

  const response = await fetcher(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "X-Nyl-Request": "1",
      Accept: "application/json",
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const detail = await readErrorMessage(response);
    throw new AdminApiError(
      `私書箱の一括公開に失敗しました (${response.status}): ${detail}`,
      response.status,
      response.status === 401 || response.status === 403
        ? "UNAUTHORIZED"
        : "PUBLISH_FAILED",
    );
  }

  let publishedCount = requestBody.boxes.length;
  let updatedAt = new Date().toISOString();
  try {
    const data = (await response.json()) as Record<string, unknown>;
    if (
      typeof data.publishedCount === "number" &&
      Number.isInteger(data.publishedCount)
    ) {
      publishedCount = data.publishedCount;
    } else if (typeof data.count === "number" && Number.isInteger(data.count)) {
      publishedCount = data.count;
    }
    if (typeof data.updatedAt === "string" && data.updatedAt.length > 0) {
      updatedAt = data.updatedAt;
    }
  } catch {
    // JSON ボディが無い場合は送信件数を使用
  }

  return { publishedCount, updatedAt };
}

/**
 * 宛先専用のゼロ知識共有 URL（`${origin}/u/${entry.id}#${entry.keyBase64Url}`）を組み立てる。
 */
export function buildRecipientShareUrl(
  origin: string,
  entry: Pick<AdminRecipientEntry, "id" | "keyBase64Url">,
): string {
  const cleanOrigin = origin.replace(/\/+$/g, "");
  return `${cleanOrigin}/u/${entry.id}#${entry.keyBase64Url}`;
}

/**
 * 宛先へ送る挨拶文付き共有テキストを生成する。
 */
export function buildShareGreetingText(
  origin: string,
  entry: AdminRecipientEntry,
  year: number,
): string {
  const shareUrl = buildRecipientShareUrl(origin, entry);
  const displayName = entry.recipientName.trim();
  const honorific = entry.honorific.trim();
  const addressee =
    displayName.length > 0 ? `${displayName}${honorific}` : "皆さま";

  return [
    `${addressee}`,
    "",
    `あけましておめでとうございます！`,
    `${year} 年のデジタル年賀状をご用意しました。よろしければ下記リンクよりご覧ください。`,
    shareUrl,
  ].join("\n");
}
