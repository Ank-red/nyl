import { describe, expect, spyOn, test } from "bun:test";
import {
  handleWorkerRequest,
  PUBLIC_BOX_KV_CACHE_TTL_SECONDS,
} from "../cloudflare/worker.ts";
import {
  decryptBoxPayload,
  encryptAdminVault,
  encryptBoxPayload,
  generateBoxKeyBase64Url,
} from "../src/core/boxCrypto.ts";
import type {
  AdminVaultPayload,
  AssetsBindingLike,
  DecryptedBoxPayload,
  EncryptedBoxEnvelope,
  GetVaultResponse,
  KvNamespaceLike,
  PublishBoxesRequest,
  PutVaultRequest,
  WorkerEnv,
} from "../src/core/types.ts";

const TEST_ORIGIN = "https://nyl.example";
const TEST_ADMIN_TOKEN = "mock-admin-token-at-least-16-chars";

interface MockEnvBundle {
  env: WorkerEnv;
  kvStore: Map<string, string>;
  kvGetCalls: Array<{ key: string; cacheTtl?: number }>;
  assetRequests: string[];
}

function resolveMockFetchUrl(input: Request | URL | string): string {
  if (typeof input === "string") {
    return input;
  }
  if (input instanceof URL) {
    return input.toString();
  }
  return input.url;
}

function createMockEnv(adminToken?: string): MockEnvBundle {
  const kvStore = new Map<string, string>();
  const kvGetCalls: Array<{ key: string; cacheTtl?: number }> = [];
  const assetRequests: string[] = [];

  const kv: KvNamespaceLike = {
    async get(
      key: string,
      options?: { cacheTtl?: number },
    ): Promise<string | null> {
      kvGetCalls.push({ key, cacheTtl: options?.cacheTtl });
      return kvStore.get(key) ?? null;
    },
    async put(key: string, value: string): Promise<void> {
      kvStore.set(key, value);
    },
    async delete(key: string): Promise<void> {
      kvStore.delete(key);
    },
  };

  const assets: AssetsBindingLike = {
    async fetch(input: Request | URL | string): Promise<Response> {
      const targetUrl = resolveMockFetchUrl(input);
      assetRequests.push(targetUrl);

      const pathname = new URL(targetUrl).pathname;
      if (pathname === "/index.html") {
        return new Response("<!doctype html><html><body>Nyl</body></html>", {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }
      return new Response("console.log('asset');", {
        status: 200,
        headers: {
          "Content-Type": "application/javascript; charset=utf-8",
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    },
  };

  return {
    env: {
      NYL_KV: kv,
      ASSETS: assets,
      NYL_ADMIN_TOKEN: adminToken,
    },
    kvStore,
    kvGetCalls,
    assetRequests,
  };
}

function createSampleBoxPayload(name: string): DecryptedBoxPayload {
  return {
    recipientName: name,
    honorific: "様",
    postalCode: "704-2027",
    addressVertical: "星屑県月影市 銀杏町三丁目七番二号",
    showAddress: true,
    years: {
      "2027": {
        year: 2027,
        cardYear: 2027,
        message: "謹賀新年。テスト用メッセージです。",
        lotteryNumber: "B-2027-0101",
      },
    },
  };
}

function createSampleVaultPayload(): AdminVaultPayload {
  return {
    schemaVersion: 1,
    defaultYear: 2027,
    recipients: [],
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

function expectApiSecurityHeaders(response: Response): void {
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  expect(response.headers.get("X-Frame-Options")).toBe("DENY");
  expect(response.headers.get("Permissions-Policy")).toContain(
    "geolocation=()",
  );
  expect(response.headers.get("Content-Security-Policy")).toBe(
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  );
  expect(response.headers.get("Cache-Control")).toBe("no-store");
}

describe("admin API Fail-Closed & authentication guards", () => {
  test("NYL_ADMIN_TOKEN 未設定および 15 文字以下は全管理 API を 500 Fail-Closed 遮断する", async () => {
    const invalidTokens = [undefined, "", "   ", "123456789012345"];

    for (const token of invalidTokens) {
      const { env } = createMockEnv(token);
      const endpoints: Array<{ method: string; path: string }> = [
        { method: "GET", path: "/api/admin/vault" },
        { method: "PUT", path: "/api/admin/vault" },
        { method: "POST", path: "/api/admin/publish" },
      ];

      for (const endpoint of endpoints) {
        const res = await handleWorkerRequest(
          new Request(`${TEST_ORIGIN}${endpoint.path}`, {
            method: endpoint.method,
            headers: {
              Authorization: `Bearer ${TEST_ADMIN_TOKEN}`,
              "X-Nyl-Request": "1",
            },
          }),
          env,
        );
        expect(res.status).toBe(500);
        expectApiSecurityHeaders(res);
        expect(await res.json()).toEqual({
          error: "admin_token_not_configured",
        });
      }
    }
  });

  test("誤トークン・Authorization 欠落時は 401 を返す", async () => {
    const { env } = createMockEnv(TEST_ADMIN_TOKEN);

    const noAuth = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/vault`, { method: "GET" }),
      env,
    );
    expect(noAuth.status).toBe(401);
    expectApiSecurityHeaders(noAuth);

    const wrongAuth = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/vault`, {
        method: "GET",
        headers: { Authorization: "Bearer wrong-admin-token-value-0000" },
      }),
      env,
    );
    expect(wrongAuth.status).toBe(401);
    expectApiSecurityHeaders(wrongAuth);
  });

  test("状態変更メソッドで X-Nyl-Request 欠落・Sec-Fetch-Site: cross-site・別 Origin を 403 拒否する", async () => {
    const { env } = createMockEnv(TEST_ADMIN_TOKEN);
    const body = JSON.stringify({ boxes: [] });

    const missingHeader = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/publish`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${TEST_ADMIN_TOKEN}`,
          "Content-Type": "application/json",
        },
        body,
      }),
      env,
    );
    expect(missingHeader.status).toBe(403);
    expectApiSecurityHeaders(missingHeader);

    const crossSite = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/publish`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${TEST_ADMIN_TOKEN}`,
          "X-Nyl-Request": "1",
          "Sec-Fetch-Site": "cross-site",
          "Content-Type": "application/json",
        },
        body,
      }),
      env,
    );
    expect(crossSite.status).toBe(403);
    expectApiSecurityHeaders(crossSite);

    const foreignOrigin = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/publish`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${TEST_ADMIN_TOKEN}`,
          "X-Nyl-Request": "1",
          Origin: "https://attacker.example",
          "Content-Type": "application/json",
        },
        body,
      }),
      env,
    );
    expect(foreignOrigin.status).toBe(403);
    expectApiSecurityHeaders(foreignOrigin);
  });
});

describe("admin vault optimistic concurrency control", () => {
  test("GET / PUT /api/admin/vault の初回保存・更新・409 リビジョン競合が正しく動作する", async () => {
    const { env } = createMockEnv(TEST_ADMIN_TOKEN);

    // 初期状態は exists: false, revision: 0
    const initialGet = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/vault`, {
        method: "GET",
        headers: { Authorization: `Bearer ${TEST_ADMIN_TOKEN}` },
      }),
      env,
    );
    expect(initialGet.status).toBe(200);
    expectApiSecurityHeaders(initialGet);
    const initialJson = (await initialGet.json()) as GetVaultResponse;
    expect(initialJson).toEqual({ exists: false, revision: 0 });

    const encryptedVault = await encryptAdminVault(
      "worker-test-passphrase",
      createSampleVaultPayload(),
    );

    // 初回に expectedRevision: 1 を送ると 409 Conflict
    const conflictInitial = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/vault`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${TEST_ADMIN_TOKEN}`,
          "X-Nyl-Request": "1",
          Origin: TEST_ORIGIN,
          "Sec-Fetch-Site": "same-origin",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          expectedRevision: 1,
          vault: encryptedVault,
        } satisfies PutVaultRequest),
      }),
      env,
    );
    expect(conflictInitial.status).toBe(409);
    expectApiSecurityHeaders(conflictInitial);
    expect(await conflictInitial.json()).toEqual({
      error: "revision_conflict",
      currentRevision: 0,
    });

    // expectedRevision: 0 で初回保存成功 → revision: 1
    const firstPut = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/vault`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${TEST_ADMIN_TOKEN}`,
          "X-Nyl-Request": "1",
          Origin: TEST_ORIGIN,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          expectedRevision: 0,
          vault: encryptedVault,
        } satisfies PutVaultRequest),
      }),
      env,
    );
    expect(firstPut.status).toBe(200);
    expectApiSecurityHeaders(firstPut);
    expect(await firstPut.json()).toEqual({ ok: true, revision: 1 });

    // GET で revision: 1 の Vault を取得できる
    const afterFirstGet = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/vault`, {
        method: "GET",
        headers: { Authorization: `Bearer ${TEST_ADMIN_TOKEN}` },
      }),
      env,
    );
    expect(afterFirstGet.status).toBe(200);
    const afterFirstJson = (await afterFirstGet.json()) as GetVaultResponse;
    expect(afterFirstJson.exists).toBe(true);
    if (afterFirstJson.exists) {
      expect(afterFirstJson.vault.revision).toBe(1);
      expect(afterFirstJson.vault.ct).toBe(encryptedVault.ct);
    }

    // 古い expectedRevision: 0 で再送信すると 409 Conflict (currentRevision: 1)
    const stalePut = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/vault`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${TEST_ADMIN_TOKEN}`,
          "X-Nyl-Request": "1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          expectedRevision: 0,
          vault: encryptedVault,
        } satisfies PutVaultRequest),
      }),
      env,
    );
    expect(stalePut.status).toBe(409);
    expect(await stalePut.json()).toEqual({
      error: "revision_conflict",
      currentRevision: 1,
    });

    // expectedRevision: 1 で更新成功 → revision: 2
    const secondPut = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/vault`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${TEST_ADMIN_TOKEN}`,
          "X-Nyl-Request": "1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          expectedRevision: 1,
          vault: encryptedVault,
        } satisfies PutVaultRequest),
      }),
      env,
    );
    expect(secondPut.status).toBe(200);
    expect(await secondPut.json()).toEqual({ ok: true, revision: 2 });
  });

  test("PUT /api/admin/vault で 2MB 超過ボディを 413 拒否する", async () => {
    const { env } = createMockEnv(TEST_ADMIN_TOKEN);
    const hugeBody = "a".repeat(2 * 1024 * 1024 + 10);

    const res = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/vault`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${TEST_ADMIN_TOKEN}`,
          "X-Nyl-Request": "1",
          "Content-Type": "application/json",
        },
        body: hugeBody,
      }),
      env,
    );
    expect(res.status).toBe(413);
    expectApiSecurityHeaders(res);
  });
});

describe("publish & public box retrieval", () => {
  test("POST /api/admin/publish から GET /api/boxes/:id で暗号化私書箱を往復復号できる", async () => {
    const { env } = createMockEnv(TEST_ADMIN_TOKEN);
    const boxId1 = "demo_user_01";
    const boxId2 = "demo_user_02";
    const key1 = generateBoxKeyBase64Url();
    const key2 = generateBoxKeyBase64Url();
    const payload1 = createSampleBoxPayload("星屑 太郎");
    const payload2 = createSampleBoxPayload("月影 花子");

    const env1 = await encryptBoxPayload(boxId1, key1, payload1);
    const env2 = await encryptBoxPayload(boxId2, key2, payload2);

    const publishReq: PublishBoxesRequest = {
      boxes: [
        { id: boxId1, envelope: env1 },
        { id: boxId2, envelope: env2 },
      ],
    };

    const publishRes = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/publish`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${TEST_ADMIN_TOKEN}`,
          "X-Nyl-Request": "1",
          Origin: TEST_ORIGIN,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(publishReq),
      }),
      env,
    );
    expect(publishRes.status).toBe(200);
    expectApiSecurityHeaders(publishRes);
    expect(await publishRes.json()).toEqual({ ok: true, publishedCount: 2 });

    const getRes = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/boxes/${boxId1}`, { method: "GET" }),
      env,
    );
    expect(getRes.status).toBe(200);
    expectApiSecurityHeaders(getRes);
    const fetchedEnvelope = (await getRes.json()) as EncryptedBoxEnvelope;
    expect(fetchedEnvelope).toEqual(env1);

    const decrypted = await decryptBoxPayload(boxId1, key1, fetchedEnvelope);
    expect(decrypted).toEqual(payload1);
  });

  test("POST /api/admin/publish の件数上限・サイズ上限・不正エントリを全件検証で 400 拒否する", async () => {
    const { env, kvStore } = createMockEnv(TEST_ADMIN_TOKEN);
    const validEnvelope: EncryptedBoxEnvelope = {
      v: 1,
      alg: "AES-256-GCM",
      iv: "AAAAAAAAAAAAAAAA",
      ct: "BBBBBBBBBBBBBBBBBBBBBB",
      updatedAt: "2026-12-01T00:00:00.000Z",
    };

    // 201 件（上限 200 件超過）
    const tooMany = Array.from({ length: 201 }, (_, idx) => ({
      id: `box_item_${String(idx).padStart(4, "0")}`,
      envelope: validEnvelope,
    }));
    const resTooMany = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/publish`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${TEST_ADMIN_TOKEN}`,
          "X-Nyl-Request": "1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ boxes: tooMany }),
      }),
      env,
    );
    expect(resTooMany.status).toBe(400);
    expect(kvStore.size).toBe(0);

    // 2 件目に 64KB 超過のエンベロープが混入している場合、1 件目も保存しない
    const oversizedEnvelope: EncryptedBoxEnvelope = {
      ...validEnvelope,
      ct: "A".repeat(65 * 1024),
    };
    const resOversized = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/publish`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${TEST_ADMIN_TOKEN}`,
          "X-Nyl-Request": "1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          boxes: [
            { id: "valid_box_first", envelope: validEnvelope },
            { id: "oversized_box_02", envelope: oversizedEnvelope },
          ],
        }),
      }),
      env,
    );
    expect(resOversized.status).toBe(400);
    expect(kvStore.size).toBe(0);
  });

  test("GET /api/boxes/:id で不正 ID は 400、未存在 ID は 404 を返す", async () => {
    const { env } = createMockEnv(TEST_ADMIN_TOKEN);

    for (const invalidPath of [
      "/api/boxes/short",
      "/api/boxes/bad!id_123",
      "/api/boxes/nested/path123",
    ]) {
      const res = await handleWorkerRequest(
        new Request(`${TEST_ORIGIN}${invalidPath}`, { method: "GET" }),
        env,
      );
      expect(res.status).toBe(400);
      expectApiSecurityHeaders(res);
    }

    const notFound = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/boxes/missing_box_01`, { method: "GET" }),
      env,
    );
    expect(notFound.status).toBe(404);
    expectApiSecurityHeaders(notFound);
    expect(await notFound.json()).toEqual({ error: "not_found" });
  });

  test("公開私書箱 GET は cacheTtl 付きで KV Read 枠を保護し、管理台帳 GET は cacheTtl なしで即時整合性を維持する", async () => {
    const { env, kvGetCalls } = createMockEnv(TEST_ADMIN_TOKEN);

    await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/boxes/missing_box_02`, { method: "GET" }),
      env,
    );
    await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/api/admin/vault`, {
        method: "GET",
        headers: { Authorization: `Bearer ${TEST_ADMIN_TOKEN}` },
      }),
      env,
    );

    expect(kvGetCalls).toEqual([
      {
        key: "box:missing_box_02",
        cacheTtl: PUBLIC_BOX_KV_CACHE_TTL_SECONDS,
      },
      {
        key: "admin:vault",
        cacheTtl: undefined,
      },
    ]);
  });
});

describe("static assets & /u/:id SPA fallback", () => {
  test("GET /u/demo123 は /index.html を配信し Referrer-Policy: no-referrer を付与する", async () => {
    const { env, assetRequests } = createMockEnv(TEST_ADMIN_TOKEN);

    const res = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/u/demo123`, { method: "GET" }),
      env,
    );
    expect(res.status).toBe(200);
    expect(assetRequests).toEqual([`${TEST_ORIGIN}/index.html`]);
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Permissions-Policy")).toContain("camera=()");
    const csp = res.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(await res.text()).toContain("Nyl");
  });

  test("その他の静的アセットはそのまま ASSETS へ委譲しセキュリティヘッダを付与する", async () => {
    const { env, assetRequests } = createMockEnv(TEST_ADMIN_TOKEN);

    const res = await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/assets/app.js`, { method: "GET" }),
      env,
    );
    expect(res.status).toBe(200);
    expect(assetRequests).toEqual([`${TEST_ORIGIN}/assets/app.js`]);
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
  });

  test("短すぎる /u/short は SPA フォールバック対象外として通常の ASSETS へ委譲される", async () => {
    const { env, assetRequests } = createMockEnv(TEST_ADMIN_TOKEN);

    await handleWorkerRequest(
      new Request(`${TEST_ORIGIN}/u/short`, { method: "GET" }),
      env,
    );
    expect(assetRequests).toEqual([`${TEST_ORIGIN}/u/short`]);
  });
});

describe("pre-unlock /cards/2027.* direct access guard", () => {
  const BEFORE_UNLOCK_MS = Date.parse("2026-12-31T23:59:59+09:00");
  const AT_UNLOCK_MS = Date.parse("2027-01-01T00:00:00+09:00");

  test("解禁前の /cards/2027.svg および /cards/2027.avif の未認証アクセスを 403 遮断する", async () => {
    const dateSpy = spyOn(Date, "now").mockReturnValue(BEFORE_UNLOCK_MS);
    try {
      const { env, assetRequests } = createMockEnv(TEST_ADMIN_TOKEN);

      for (const path of ["/cards/2027.svg", "/cards/2027.avif"]) {
        const res = await handleWorkerRequest(
          new Request(`${TEST_ORIGIN}${path}`, { method: "GET" }),
          env,
        );
        expect(res.status).toBe(403);
        expectApiSecurityHeaders(res);
      }
      expect(assetRequests).toEqual([]);
    } finally {
      dateSpy.mockRestore();
    }
  });

  test("解禁前は Bearer または X-Nyl-Admin-Token 認証付きでのみ private, no-store で返す", async () => {
    const dateSpy = spyOn(Date, "now").mockReturnValue(BEFORE_UNLOCK_MS);
    try {
      const { env, assetRequests } = createMockEnv(TEST_ADMIN_TOKEN);

      const bearerRes = await handleWorkerRequest(
        new Request(`${TEST_ORIGIN}/cards/2027.svg`, {
          method: "GET",
          headers: { Authorization: `Bearer ${TEST_ADMIN_TOKEN}` },
        }),
        env,
      );
      expect(bearerRes.status).toBe(200);
      expect(bearerRes.headers.get("Cache-Control")).toBe("private, no-store");
      expect(bearerRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(bearerRes.headers.get("Referrer-Policy")).toBe("no-referrer");
      expect(bearerRes.headers.get("X-Frame-Options")).toBe("DENY");

      const headerRes = await handleWorkerRequest(
        new Request(`${TEST_ORIGIN}/cards/2027.avif`, {
          method: "GET",
          headers: { "X-Nyl-Admin-Token": TEST_ADMIN_TOKEN },
        }),
        env,
      );
      expect(headerRes.status).toBe(200);
      expect(headerRes.headers.get("Cache-Control")).toBe("private, no-store");
      expect(assetRequests).toEqual([
        `${TEST_ORIGIN}/cards/2027.svg`,
        `${TEST_ORIGIN}/cards/2027.avif`,
      ]);
    } finally {
      dateSpy.mockRestore();
    }
  });

  test("解禁前は不正トークンおよび NYL_ADMIN_TOKEN 未設定・短文字時に 403 Fail-Closed 遮断する", async () => {
    const dateSpy = spyOn(Date, "now").mockReturnValue(BEFORE_UNLOCK_MS);
    try {
      const { env: validEnv, assetRequests: validAssets } =
        createMockEnv(TEST_ADMIN_TOKEN);
      const wrongRes = await handleWorkerRequest(
        new Request(`${TEST_ORIGIN}/cards/2027.svg`, {
          method: "GET",
          headers: { Authorization: "Bearer wrong-token-00000000" },
        }),
        validEnv,
      );
      expect(wrongRes.status).toBe(403);
      expectApiSecurityHeaders(wrongRes);
      expect(validAssets).toEqual([]);

      for (const badSecret of [undefined, "", "too-short-15chr"]) {
        const { env, assetRequests } = createMockEnv(badSecret);
        const res = await handleWorkerRequest(
          new Request(`${TEST_ORIGIN}/cards/2027.svg`, {
            method: "GET",
            headers: {
              Authorization: `Bearer ${badSecret || TEST_ADMIN_TOKEN}`,
            },
          }),
          env,
        );
        expect(res.status).toBe(403);
        expectApiSecurityHeaders(res);
        expect(assetRequests).toEqual([]);
      }
    } finally {
      dateSpy.mockRestore();
    }
  });

  test("解禁時刻以降は未認証で取得でき、過去年 /cards/2026.svg は解禁前でも遮断しない", async () => {
    const beforeSpy = spyOn(Date, "now").mockReturnValue(BEFORE_UNLOCK_MS);
    try {
      const { env, assetRequests } = createMockEnv(TEST_ADMIN_TOKEN);
      const pastRes = await handleWorkerRequest(
        new Request(`${TEST_ORIGIN}/cards/2026.svg`, { method: "GET" }),
        env,
      );
      expect(pastRes.status).toBe(200);
      expect(pastRes.headers.get("Cache-Control")).toBe(
        "public, max-age=31536000, immutable",
      );
      expect(assetRequests).toEqual([`${TEST_ORIGIN}/cards/2026.svg`]);
    } finally {
      beforeSpy.mockRestore();
    }

    const afterSpy = spyOn(Date, "now").mockReturnValue(AT_UNLOCK_MS);
    try {
      const { env, assetRequests } = createMockEnv(TEST_ADMIN_TOKEN);
      const unlockedRes = await handleWorkerRequest(
        new Request(`${TEST_ORIGIN}/cards/2027.svg`, { method: "GET" }),
        env,
      );
      expect(unlockedRes.status).toBe(200);
      expect(unlockedRes.headers.get("Cache-Control")).toBe(
        "public, max-age=31536000, immutable",
      );
      expect(assetRequests).toEqual([`${TEST_ORIGIN}/cards/2027.svg`]);
    } finally {
      afterSpy.mockRestore();
    }
  });
});
