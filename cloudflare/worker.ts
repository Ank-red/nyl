/** Cloudflare Worker API エントリポイント（私書箱配信・Fail-Closed 管理 API・セキュリティヘッダー付与） */

import {
  MAX_VAULT_PBKDF2_ITERATIONS,
  verifyBearerTokenConstantTime,
} from "../src/core/boxCrypto.ts";
import { isPlainRecord } from "../src/core/securityGuard.ts";
import {
  BOX_ID_PATTERN,
  CURRENT_NEW_YEAR,
  VAULT_PBKDF2_ITERATIONS,
} from "../src/core/types.ts";
import type {
  EncryptedBoxEnvelope,
  EncryptedVaultEnvelope,
  GetVaultResponse,
  PutVaultRequest,
  WorkerEnv,
} from "../src/core/types.ts";

/** 管理トークンの最小許可文字数 */
const MIN_ADMIN_TOKEN_LENGTH = 16;

/** KV 内の管理台帳キー */
const ADMIN_VAULT_KV_KEY = "admin:vault";

/** `PUT /api/admin/vault` の最大ボディサイズ（2 MiB） */
const MAX_VAULT_BODY_BYTES = 2 * 1024 * 1024;

/** `POST /api/admin/publish` の最大同時公開件数 */
const MAX_PUBLISH_BOXES = 200;

/** 個別私書箱エンベロープの最大シリアライズサイズ（64 KiB） */
const MAX_BOX_ENVELOPE_BYTES = 64 * 1024;

/** `POST /api/admin/publish` の最大リクエストボディサイズ（16 MiB） */
const MAX_PUBLISH_BODY_BYTES = 16 * 1024 * 1024;

/** 公開私書箱 KV 読み取り時のエッジキャッシュ有効期間（秒、未存在 ID 連打を含む KV Read 枠保護用） */
export const PUBLIC_BOX_KV_CACHE_TTL_SECONDS = 300;

/** 当年カードの元旦解禁時刻（JST 00:00:00） */
const CURRENT_CARD_UNLOCK_TIMESTAMP_MS = Date.parse(
  `${CURRENT_NEW_YEAR}-01-01T00:00:00+09:00`,
);

/** 解禁前アクセス遮断対象となる当年カード静的アセットパス */
const CURRENT_CARD_ASSET_PATTERN = new RegExp(
  `^\\/cards\\/${CURRENT_NEW_YEAR}\\.[a-z0-9]+$`,
  "i",
);

/** 公開私書箱ルート（SPA `/index.html` 配信対象、`BOX_ID_PATTERN` と同一文字数条件） */
const PUBLIC_BOX_PAGE_PATTERN = /^\/u\/[A-Za-z0-9_-]{6,64}\/?$/;

/** 管理 API の状態変更メソッド集合 */
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: true });

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** 公開・管理 HTML 向け Content-Security-Policy（外部通信・埋め込み・object を遮断） */
const PAGE_CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

/** API 応答向け厳格 Content-Security-Policy */
const API_CONTENT_SECURITY_POLICY =
  "default-src 'none'; frame-ancestors 'none'; base-uri 'none'";

/** 端末機能アクセスを全面禁止する Permissions-Policy */
const PERMISSIONS_POLICY =
  "camera=(), microphone=(), geolocation=(), payment=(), usb=()";

function applySecurityHeaders(headers: Headers, isApi: boolean): void {
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Permissions-Policy", PERMISSIONS_POLICY);
  headers.set(
    "Content-Security-Policy",
    isApi ? API_CONTENT_SECURITY_POLICY : PAGE_CONTENT_SECURITY_POLICY,
  );
  if (isApi) {
    headers.set("Cache-Control", "no-store");
  }
}

function withSecurityHeaders(response: Response, isApi: boolean): Response {
  const headers = new Headers(response.headers);
  applySecurityHeaders(headers, isApi);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function apiJsonResponse(
  payload: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
  });
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      headers.set(key, value);
    }
  }
  applySecurityHeaders(headers, true);
  return new Response(JSON.stringify(payload), { status, headers });
}

type BodyReadResult =
  { ok: true; text: string } | { ok: false; status: 400 | 413; error: string };

/** メモリ枯渇防止のため、ストリーム単位で上限バイト数を検査しながらリクエスト本文を読み取る。 */
async function readRequestTextWithLimit(
  request: Request,
  maxBytes: number,
): Promise<BodyReadResult> {
  const contentLengthHeader = request.headers.get("Content-Length");
  if (contentLengthHeader !== null) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      return { ok: false, status: 413, error: "payload_too_large" };
    }
  }

  if (!request.body) {
    return { ok: false, status: 400, error: "empty_body" };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!value) {
        continue;
      }
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413, error: "payload_too_large" };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return { ok: true, text: textDecoder.decode(merged) };
  } catch {
    return { ok: false, status: 400, error: "invalid_utf8" };
  }
}

function parseEncryptedBoxEnvelope(
  value: unknown,
): EncryptedBoxEnvelope | null {
  if (!isPlainRecord(value)) {
    return null;
  }
  const iv = value["iv"];
  const ct = value["ct"];
  const updatedAt = value["updatedAt"];
  if (
    value["v"] !== 1 ||
    value["alg"] !== "AES-256-GCM" ||
    !isNonEmptyString(iv) ||
    !isNonEmptyString(ct) ||
    !isNonEmptyString(updatedAt)
  ) {
    return null;
  }
  return {
    v: 1,
    alg: "AES-256-GCM",
    iv,
    ct,
    updatedAt,
  };
}

function parseVaultBody(
  value: unknown,
): Omit<EncryptedVaultEnvelope, "revision"> | null {
  if (!isPlainRecord(value)) {
    return null;
  }
  const iter = value["iter"];
  const salt = value["salt"];
  const iv = value["iv"];
  const ct = value["ct"];
  const updatedAt = value["updatedAt"];
  if (
    value["v"] !== 1 ||
    value["kdf"] !== "PBKDF2-SHA256" ||
    typeof iter !== "number" ||
    !Number.isSafeInteger(iter) ||
    iter < VAULT_PBKDF2_ITERATIONS ||
    iter > MAX_VAULT_PBKDF2_ITERATIONS ||
    !isNonEmptyString(salt) ||
    !isNonEmptyString(iv) ||
    !isNonEmptyString(ct) ||
    !isNonEmptyString(updatedAt)
  ) {
    return null;
  }
  return {
    v: 1,
    kdf: "PBKDF2-SHA256",
    iter,
    salt,
    iv,
    ct,
    updatedAt,
  };
}

function parseStoredVaultEnvelope(raw: string): EncryptedVaultEnvelope | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isPlainRecord(parsed)) {
    return null;
  }
  const revision = parsed["revision"];
  if (
    typeof revision !== "number" ||
    !Number.isSafeInteger(revision) ||
    revision < 1
  ) {
    return null;
  }
  const base = parseVaultBody(parsed);
  if (!base) {
    return null;
  }
  return {
    ...base,
    revision,
  };
}

function parsePutVaultRequest(value: unknown): PutVaultRequest | null {
  if (!isPlainRecord(value)) {
    return null;
  }
  const expectedRevision = value["expectedRevision"];
  if (
    typeof expectedRevision !== "number" ||
    !Number.isSafeInteger(expectedRevision) ||
    expectedRevision < 0
  ) {
    return null;
  }
  const vault = parseVaultBody(value["vault"]);
  if (!vault) {
    return null;
  }
  return {
    expectedRevision,
    vault,
  };
}

interface ValidatedPublishEntry {
  id: string;
  serialized: string;
}

function parsePublishBoxesRequest(
  value: unknown,
): ValidatedPublishEntry[] | null {
  if (!isPlainRecord(value) || !Array.isArray(value["boxes"])) {
    return null;
  }
  const rawBoxes = value["boxes"] as unknown[];
  if (rawBoxes.length > MAX_PUBLISH_BOXES) {
    return null;
  }

  const entries: ValidatedPublishEntry[] = [];
  for (const item of rawBoxes) {
    if (!isPlainRecord(item) || typeof item["id"] !== "string") {
      return null;
    }
    const itemId = item["id"];
    if (!BOX_ID_PATTERN.test(itemId)) {
      return null;
    }
    const envelope = parseEncryptedBoxEnvelope(item["envelope"]);
    if (!envelope) {
      return null;
    }
    const serialized = JSON.stringify(envelope);
    if (textEncoder.encode(serialized).byteLength > MAX_BOX_ENVELOPE_BYTES) {
      return null;
    }
    entries.push({ id: itemId, serialized });
  }
  return entries;
}

async function handlePublicBoxGet(
  request: Request,
  env: WorkerEnv,
  pathname: string,
): Promise<Response> {
  if (request.method.toUpperCase() !== "GET") {
    return apiJsonResponse({ error: "method_not_allowed" }, 405, {
      Allow: "GET",
    });
  }

  const boxId = pathname.slice("/api/boxes/".length);
  if (!BOX_ID_PATTERN.test(boxId)) {
    return apiJsonResponse({ error: "invalid_box_id" }, 400);
  }

  const stored = await env.NYL_KV.get(`box:${boxId}`, {
    cacheTtl: PUBLIC_BOX_KV_CACHE_TTL_SECONDS,
  });
  if (stored === null) {
    return apiJsonResponse({ error: "not_found" }, 404);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return apiJsonResponse({ error: "corrupted_box_data" }, 500);
  }
  const envelope = parseEncryptedBoxEnvelope(parsed);
  if (!envelope) {
    return apiJsonResponse({ error: "corrupted_box_data" }, 500);
  }
  return apiJsonResponse(envelope, 200);
}

async function handleAdminRequest(
  request: Request,
  env: WorkerEnv,
  url: URL,
): Promise<Response> {
  // 1. Fail-Closed: 管理トークン未設定または 16 文字未満時は無条件で 500 遮断
  const adminToken = env.NYL_ADMIN_TOKEN?.trim() ?? "";
  if (adminToken.length < MIN_ADMIN_TOKEN_LENGTH) {
    return apiJsonResponse({ error: "admin_token_not_configured" }, 500);
  }

  // 2. Bearer トークン定数時間認証
  const authorized = await verifyBearerTokenConstantTime(
    request.headers.get("Authorization"),
    adminToken,
  );
  if (!authorized) {
    return apiJsonResponse({ error: "unauthorized" }, 401);
  }

  // 3. 状態変更リクエストに対する CSRF / クロスサイト検証
  const method = request.method.toUpperCase();
  if (MUTATING_METHODS.has(method)) {
    if (request.headers.get("X-Nyl-Request") !== "1") {
      return apiJsonResponse({ error: "forbidden_missing_custom_header" }, 403);
    }
    const secFetchSite = request.headers
      .get("Sec-Fetch-Site")
      ?.trim()
      .toLowerCase();
    if (secFetchSite === "cross-site") {
      return apiJsonResponse({ error: "forbidden_cross_site" }, 403);
    }
    const origin = request.headers.get("Origin");
    if (origin !== null && origin !== url.origin) {
      return apiJsonResponse({ error: "forbidden_origin" }, 403);
    }
  }

  // 4. 各管理エンドポイントのルーティング
  if (url.pathname === "/api/admin/vault") {
    if (method === "GET") {
      return handleAdminVaultGet(env);
    }
    if (method === "PUT") {
      return handleAdminVaultPut(request, env);
    }
    return apiJsonResponse({ error: "method_not_allowed" }, 405, {
      Allow: "GET, PUT",
    });
  }

  if (url.pathname === "/api/admin/publish") {
    if (method === "POST") {
      return handleAdminPublishPost(request, env);
    }
    return apiJsonResponse({ error: "method_not_allowed" }, 405, {
      Allow: "POST",
    });
  }

  return apiJsonResponse({ error: "not_found" }, 404);
}

async function handleAdminVaultGet(env: WorkerEnv): Promise<Response> {
  const stored = await env.NYL_KV.get(ADMIN_VAULT_KV_KEY);
  if (stored === null) {
    const response: GetVaultResponse = { exists: false, revision: 0 };
    return apiJsonResponse(response, 200);
  }

  const vault = parseStoredVaultEnvelope(stored);
  if (!vault) {
    return apiJsonResponse({ error: "corrupted_vault_data" }, 500);
  }
  const response: GetVaultResponse = { exists: true, vault };
  return apiJsonResponse(response, 200);
}

async function handleAdminVaultPut(
  request: Request,
  env: WorkerEnv,
): Promise<Response> {
  const bodyResult = await readRequestTextWithLimit(
    request,
    MAX_VAULT_BODY_BYTES,
  );
  if (!bodyResult.ok) {
    return apiJsonResponse({ error: bodyResult.error }, bodyResult.status);
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(bodyResult.text);
  } catch {
    return apiJsonResponse({ error: "invalid_json" }, 400);
  }

  const putRequest = parsePutVaultRequest(parsedBody);
  if (!putRequest) {
    return apiJsonResponse({ error: "invalid_vault_request" }, 400);
  }

  const existingRaw = await env.NYL_KV.get(ADMIN_VAULT_KV_KEY);
  let currentRevision = 0;
  if (existingRaw !== null) {
    const existingVault = parseStoredVaultEnvelope(existingRaw);
    if (!existingVault) {
      return apiJsonResponse({ error: "corrupted_vault_data" }, 500);
    }
    currentRevision = existingVault.revision;
  }

  if (putRequest.expectedRevision !== currentRevision) {
    return apiJsonResponse(
      { error: "revision_conflict", currentRevision },
      409,
    );
  }

  const nextRevision = currentRevision + 1;
  const nextEnvelope: EncryptedVaultEnvelope = {
    ...putRequest.vault,
    revision: nextRevision,
  };
  await env.NYL_KV.put(ADMIN_VAULT_KV_KEY, JSON.stringify(nextEnvelope));
  return apiJsonResponse({ ok: true, revision: nextRevision }, 200);
}

async function handleAdminPublishPost(
  request: Request,
  env: WorkerEnv,
): Promise<Response> {
  const bodyResult = await readRequestTextWithLimit(
    request,
    MAX_PUBLISH_BODY_BYTES,
  );
  if (!bodyResult.ok) {
    return apiJsonResponse({ error: bodyResult.error }, bodyResult.status);
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(bodyResult.text);
  } catch {
    return apiJsonResponse({ error: "invalid_json" }, 400);
  }

  const entries = parsePublishBoxesRequest(parsedBody);
  if (!entries) {
    return apiJsonResponse({ error: "invalid_publish_request" }, 400);
  }

  // 全件の事前検証通過後にのみ KV へ書き込む
  for (const entry of entries) {
    await env.NYL_KV.put(`box:${entry.id}`, entry.serialized);
  }

  return apiJsonResponse({ ok: true, publishedCount: entries.length }, 200);
}

function resolveCardPreviewAuthHeader(request: Request): string | null {
  const authHeader = request.headers.get("Authorization");
  if (authHeader !== null && authHeader.length > 0) {
    return authHeader;
  }
  const tokenHeader = request.headers.get("X-Nyl-Admin-Token");
  if (tokenHeader !== null) {
    const trimmed = tokenHeader.trim();
    if (trimmed.length > 0) {
      return `Bearer ${trimmed}`;
    }
  }
  return null;
}

async function handleCurrentYearCardAsset(
  request: Request,
  env: WorkerEnv,
): Promise<Response> {
  if (Date.now() >= CURRENT_CARD_UNLOCK_TIMESTAMP_MS) {
    const assetResponse = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetResponse, false);
  }

  const adminToken = env.NYL_ADMIN_TOKEN?.trim() ?? "";
  const authHeader = resolveCardPreviewAuthHeader(request);
  const authorized =
    adminToken.length >= MIN_ADMIN_TOKEN_LENGTH &&
    (await verifyBearerTokenConstantTime(authHeader, adminToken));

  if (!authorized) {
    return apiJsonResponse({ error: "card_locked" }, 403);
  }

  const assetResponse = await env.ASSETS.fetch(request);
  const secured = withSecurityHeaders(assetResponse, false);
  const headers = new Headers(secured.headers);
  headers.set("Cache-Control", "private, no-store");
  return new Response(secured.body, {
    status: secured.status,
    statusText: secured.statusText,
    headers,
  });
}

/** ANKRED Nyl Cloudflare Worker のメインリクエストハンドラ。 */
export async function handleWorkerRequest(
  request: Request,
  env: WorkerEnv,
): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname.startsWith("/api/boxes/")) {
    return handlePublicBoxGet(request, env, pathname);
  }

  if (pathname === "/api/admin" || pathname.startsWith("/api/admin/")) {
    return handleAdminRequest(request, env, url);
  }

  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return apiJsonResponse({ error: "not_found" }, 404);
  }

  if (CURRENT_CARD_ASSET_PATTERN.test(pathname)) {
    return handleCurrentYearCardAsset(request, env);
  }

  if (
    request.method.toUpperCase() === "GET" &&
    PUBLIC_BOX_PAGE_PATTERN.test(pathname)
  ) {
    const assetResponse = await env.ASSETS.fetch(
      new URL("/index.html", request.url),
    );
    return withSecurityHeaders(assetResponse, false);
  }

  const assetResponse = await env.ASSETS.fetch(request);
  return withSecurityHeaders(assetResponse, false);
}

export default {
  fetch: handleWorkerRequest,
};
