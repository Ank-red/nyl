/** 管理画面と Cloudflare Workers API 間の E2EE 台帳同期・一括公開・共有 URL 生成クライアント */

import { validateAdminVaultPayload } from "./adminDb.ts";
import {
  base64UrlToBytes,
  decryptAdminVault,
  encryptAdminVault,
  encryptBoxPayload,
} from "./boxCrypto.ts";
import type {
  AdminRecipientEntry,
  AdminVaultPayload,
  DecryptedBoxPayload,
  EncryptedBoxEnvelope,
  EncryptedVaultEnvelope,
  GetVaultResponse,
  PublishBoxesRequest,
  PutVaultRequest,
  YearGreetingPayload,
} from "./types.ts";

export { base64UrlToBytes };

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
 * 管理台帳を PBKDF2-HMAC-SHA-256（210,000 回）＋ AES-256-GCM でゼロ知識暗号化する。 暗号処理本体は
 * `boxCrypto.ts` へ一本化している。
 */
export async function encryptVaultForRemote(
  passphrase: string,
  payload: AdminVaultPayload,
): Promise<Omit<EncryptedVaultEnvelope, "revision">> {
  if (typeof passphrase !== "string" || passphrase.length === 0) {
    throw new Error("管理台帳の E2EE パスフレーズを入力してください。");
  }
  const cleanPayload = validateAdminVaultPayload(payload);
  const encrypted = await encryptAdminVault(passphrase, cleanPayload);
  return {
    ...encrypted,
    updatedAt: cleanPayload.updatedAt,
  };
}

/** 暗号化済み管理台帳エンベロープをパスフレーズで復号し、厳格スキーマ検証済み台帳を返す。 暗号処理本体は `boxCrypto.ts` へ一本化している。 */
export async function decryptVaultFromRemote(
  passphrase: string,
  envelope: EncryptedVaultEnvelope | Omit<EncryptedVaultEnvelope, "revision">,
): Promise<AdminVaultPayload> {
  if (typeof passphrase !== "string" || passphrase.length === 0) {
    throw new Error("管理台帳の E2EE パスフレーズを入力してください。");
  }
  const normalizedEnvelope: EncryptedVaultEnvelope = {
    ...envelope,
    revision: "revision" in envelope ? envelope.revision : 1,
  };
  let decrypted: AdminVaultPayload;
  try {
    decrypted = await decryptAdminVault(passphrase, normalizedEnvelope);
  } catch (error) {
    if (error instanceof DOMException) {
      throw new Error(
        "管理台帳の復号に失敗しました。パスフレーズを確認してください。",
      );
    }
    throw error;
  }
  return validateAdminVaultPayload(decrypted);
}

/**
 * 管理者レコードから公開私書箱用の最小ペイロードのみを抽出する。
 * `note`・`sentYears`・`keyBase64Url`・`publishedDigest` 等の管理情報は絶対に含めない。
 */
function toPublicBoxPayload(entry: AdminRecipientEntry): DecryptedBoxPayload {
  const years: Record<string, YearGreetingPayload> = {};
  for (const yearKey of Object.keys(entry.years).sort((a, b) =>
    a.localeCompare(b),
  )) {
    const item = entry.years[yearKey];
    if (!item) continue;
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

/** 宛先の公開対象コンテンツと共有鍵から、差分公開判定用の決定論的 SHA-256 ダイジェスト（64 桁 hex）を算出する。 */
export async function computeRecipientPublishDigest(
  entry: AdminRecipientEntry,
): Promise<string> {
  const canonical = JSON.stringify({
    id: entry.id,
    keyBase64Url: entry.keyBase64Url,
    payload: toPublicBoxPayload(entry),
  });
  const digestBuffer = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonical),
  );
  return Array.from(new Uint8Array(digestBuffer), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/** 差分公開用の抽出結果 */
export interface DiffPublishPlan {
  /** 未公開または前回公開時から公開内容が変化した宛先一覧 */
  changedRecipients: AdminRecipientEntry[];
  /** `changedRecipients` の宛先 ID → 最新 SHA-256 ダイジェスト */
  digestsById: Record<string, string>;
  /** 未変更のため KV 書込をスキップした件数 */
  skippedCount: number;
}

/** 全宛先から未公開または公開対象フィールドが変化した宛先のみを抽出する（KV Write 枠保護）。 */
export async function planChangedRecipientsForPublish(
  recipients: readonly AdminRecipientEntry[],
): Promise<DiffPublishPlan> {
  const changedRecipients: AdminRecipientEntry[] = [];
  const digestsById: Record<string, string> = {};
  let skippedCount = 0;

  for (const entry of recipients) {
    const digest = await computeRecipientPublishDigest(entry);
    if (entry.publishedDigest === digest) {
      skippedCount += 1;
      continue;
    }
    changedRecipients.push(entry);
    digestsById[entry.id] = digest;
  }

  return { changedRecipients, digestsById, skippedCount };
}

/** 1 宛先分の公開私書箱ペイロードを AES-256-GCM で暗号化する。 暗号処理本体は `boxCrypto.ts` へ一本化している。 */
async function encryptBoxForRecipient(
  entry: AdminRecipientEntry,
): Promise<EncryptedBoxEnvelope> {
  return encryptBoxPayload(
    entry.id,
    entry.keyBase64Url,
    toPublicBoxPayload(entry),
  );
}

/**
 * 全宛先を一括公開 API (`POST /api/admin/publish`) 用リクエストへ変換する。 すべての宛先を毎回新規 12B IV で
 * AES-256-GCM 暗号化する。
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
    const rawError = data["error"];
    if (typeof rawError === "string" && rawError.length > 0) {
      return rawError;
    }
    const rawMsg = data["message"];
    if (typeof rawMsg === "string" && rawMsg.length > 0) {
      return rawMsg;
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

/** リモート E2EE 台帳取得（`GET /api/admin/vault`）のオプション */
export interface PullRemoteVaultOptions {
  /** API ベース URL（空欄・未指定時は同一オリジン） */
  baseUrl?: string;
  /** 管理者 API トークン（Bearer 認証用） */
  adminToken: string;
  /** 台帳復号用パスフレーズ */
  passphrase: string;
  /** テスト用 fetch 互換モック */
  fetchFn?: FetchLike;
}

/** リモート E2EE 台帳取得の結果（未作成または復号済み台帳） */
export type PullRemoteVaultResult =
  | {
      /** リモート台帳が存在しない */
      exists: false;
      /** 現在のリビジョン番号（常に 0） */
      revision: 0;
      /** 台帳ペイロード（未作成時は null） */
      payload: null;
    }
  | {
      /** リモート台帳が存在し復号に成功した */
      exists: true;
      /** 取得したリモートリビジョン番号 */
      revision: number;
      /** リモート保存日時（ISO-8601） */
      updatedAt: string;
      /** 検証・復号済みの管理台帳ペイロード */
      payload: AdminVaultPayload;
    };

/** リモート E2EE 管理台帳を取得して復号する (`GET /api/admin/vault`)。 */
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

/** リモート E2EE 台帳保存（`PUT /api/admin/vault`）のオプション */
export interface PushRemoteVaultOptions {
  /** API ベース URL（空欄・未指定時は同一オリジン） */
  baseUrl?: string;
  /** 管理者 API トークン（Bearer 認証用） */
  adminToken: string;
  /** 台帳暗号化用パスフレーズ */
  passphrase: string;
  /** 楽観ロック用の期待リビジョン番号（0 以上） */
  expectedRevision: number;
  /** 暗号化保存する管理台帳ペイロード */
  payload: AdminVaultPayload;
  /** テスト用 fetch 互換モック */
  fetchFn?: FetchLike;
}

/** リモート E2EE 台帳保存の結果 */
export interface PushRemoteVaultResult {
  /** 更新後のリビジョン番号 */
  revision: number;
  /** 更新日時（ISO-8601） */
  updatedAt: string;
}

/**
 * 管理台帳をゼロ知識暗号化してリモート保存する (`PUT /api/admin/vault`)。 楽観ロック競合（`409 Conflict`）時は
 * `AdminApiError(status=409, code="CONFLICT")` を送出する。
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
    const rawRev = data["revision"];
    if (typeof rawRev === "number" && Number.isInteger(rawRev)) {
      revision = rawRev;
    }
    const rawUpdated = data["updatedAt"];
    if (typeof rawUpdated === "string" && rawUpdated.length > 0) {
      updatedAt = rawUpdated;
    }
  } catch {
    // 204 等で空ボディの場合も期待リビジョンで補完
  }

  return { revision, updatedAt };
}

/** 個別私書箱一括公開（`POST /api/admin/publish`）のオプション */
export interface PublishAllBoxesOptions {
  /** API ベース URL（空欄・未指定時は同一オリジン） */
  baseUrl?: string;
  /** 管理者 API トークン（Bearer 認証用） */
  adminToken: string;
  /** 暗号化公開する宛先リスト */
  recipients: readonly AdminRecipientEntry[];
  /** テスト用 fetch 互換モック */
  fetchFn?: FetchLike;
}

/** 個別私書箱一括公開の結果 */
export interface PublishAllBoxesResult {
  /** 公開完了した私書箱件数 */
  publishedCount: number;
  /** 公開日時（ISO-8601） */
  updatedAt: string;
}

/** 全宛先の個別私書箱を新規 IV で AES-256-GCM 暗号化し、一括公開する (`POST /api/admin/publish`)。 */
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
    const rawPublishedCount = data["publishedCount"];
    const rawCount = data["count"];
    const rawUpdated = data["updatedAt"];
    if (
      typeof rawPublishedCount === "number" &&
      Number.isInteger(rawPublishedCount)
    ) {
      publishedCount = rawPublishedCount;
    } else if (typeof rawCount === "number" && Number.isInteger(rawCount)) {
      publishedCount = rawCount;
    }
    if (typeof rawUpdated === "string" && rawUpdated.length > 0) {
      updatedAt = rawUpdated;
    }
  } catch {
    // JSON ボディが無い場合は送信件数を使用
  }

  return { publishedCount, updatedAt };
}

/** 認証付きで当年カード静的画像を取得する際のオプション */
export interface FetchAuthorizedCardBlobOptions {
  /** API ベース URL（空欄・未指定時は同一オリジン） */
  baseUrl?: string;
  /** 管理者 API トークン（Bearer 認証に使用） */
  adminToken: string;
  /** 中断制御用の AbortSignal */
  signal?: AbortSignal;
  /** テスト用 fetch 互換モック */
  fetchFn?: FetchLike;
}

/** 管理者トークンを付与して解禁前の当年カード画像を取得する。 */
export async function fetchAuthorizedCardBlob(
  assetPath: string,
  options: FetchAuthorizedCardBlobOptions,
): Promise<Blob> {
  const token = assertAdminToken(options.adminToken);
  const fetcher = options.fetchFn ?? globalThis.fetch;
  const normalizedPath = assetPath.startsWith("/")
    ? assetPath
    : `/${assetPath}`;
  const url = `${normalizeBaseUrl(options.baseUrl)}${normalizedPath}`;

  const response = await fetcher(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
    signal: options.signal,
  });

  if (!response.ok) {
    const detail = await readErrorMessage(response);
    throw new AdminApiError(
      `通信面画像の取得に失敗しました (${response.status}): ${detail}`,
      response.status,
      response.status === 401 || response.status === 403
        ? "UNAUTHORIZED"
        : "ASSET_FETCH_FAILED",
    );
  }

  return response.blob();
}

/** 宛先専用のゼロ知識共有 URL（`${origin}/u/${entry.id}#${entry.keyBase64Url}`）を組み立てる。 */
export function buildRecipientShareUrl(
  origin: string,
  entry: Pick<AdminRecipientEntry, "id" | "keyBase64Url">,
): string {
  const cleanOrigin = origin.replace(/\/+$/g, "");
  return `${cleanOrigin}/u/${entry.id}#${entry.keyBase64Url}`;
}

/** 宛先へ送る挨拶文付き共有テキストを生成する。 */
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
