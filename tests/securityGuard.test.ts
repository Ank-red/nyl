/**
 * セキュリティガード・プロトタイプ汚染防御・structuredClone Proxy トラップ検証テスト
 */

import { describe, expect, test } from "bun:test";
import {
  parseAdminBackupJson,
  saveLocalAdminVault,
  validateAdminVaultPayload,
} from "../src/core/adminDb.ts";
import {
  decryptAdminVault,
  decryptBoxPayload,
  encryptAdminVault,
  encryptBoxPayload,
  generateBoxKeyBase64Url,
} from "../src/core/boxCrypto.ts";
import {
  decryptPublicBoxEnvelope,
  isEncryptedBoxEnvelope,
} from "../src/core/publicCardLogic.ts";
import {
  assertSafeObjectKey,
  base64UrlToBytes,
  bytesToBase64Url,
  hasForbiddenObjectKey,
  isPlainRecord,
} from "../src/core/securityGuard.ts";
import type {
  AdminVaultPayload,
  DecryptedBoxPayload,
  EncryptedBoxEnvelope,
} from "../src/core/types.ts";

/** 擬似 Svelte 5 `$state` Proxy を生成し、生のまま `structuredClone` に渡された場合に例外化する軽量ヘルパー */
function wrapWithReactiveProxy<T extends object>(target: T): T {
  const handler: ProxyHandler<object> = {
    get(obj, prop, receiver) {
      const value = Reflect.get(obj, prop, receiver);
      if (value !== null && typeof value === "object") {
        return wrapWithReactiveProxy(value);
      }
      return value;
    },
    ownKeys(obj) {
      return Reflect.ownKeys(obj);
    },
    getOwnPropertyDescriptor(obj, prop) {
      return Reflect.getOwnPropertyDescriptor(obj, prop);
    },
  };
  return new Proxy(target, handler) as T;
}

function createValidBoxPayload(): DecryptedBoxPayload {
  return {
    recipientName: "検証 太郎",
    honorific: "様",
    postalCode: "000-2027",
    addressVertical: "星屑県月影市 銀杏町一丁目一番一号",
    showAddress: true,
    years: {
      "2027": {
        year: 2027,
        cardYear: 2027,
        message: "テスト用メッセージ",
        lotteryNumber: "A-2027-0001",
      },
    },
  };
}

function createValidVaultPayload(): AdminVaultPayload {
  return {
    schemaVersion: 1,
    defaultYear: 2027,
    recipients: [
      {
        id: "proxy_test_01",
        keyBase64Url: generateBoxKeyBase64Url(),
        recipientName: "検証 花子",
        honorific: "様",
        postalCode: "109-2027",
        addressVertical: "月影府暁市 楓町二丁目三番四号",
        showAddress: true,
        sentYears: { "2027": false },
        years: {
          "2027": {
            year: 2027,
            cardYear: 2027,
            message: "あけましておめでとうございます。",
            lotteryNumber: "B-2027-0002",
          },
        },
        note: "proxy test",
        updatedAt: "2026-12-19T00:00:00.000Z",
      },
    ],
    updatedAt: "2026-12-19T00:00:00.000Z",
  };
}

describe("securityGuard utilities", () => {
  test("isPlainRecord はプレーンオブジェクトのみ true を返す", () => {
    expect(isPlainRecord({})).toBe(true);
    expect(isPlainRecord({ a: 1 })).toBe(true);
    expect(isPlainRecord(null)).toBe(false);
    expect(isPlainRecord(undefined)).toBe(false);
    expect(isPlainRecord([])).toBe(false);
    expect(isPlainRecord("text")).toBe(false);
    expect(isPlainRecord(123)).toBe(false);
  });

  test("hasForbiddenObjectKey と assertSafeObjectKey は危険キーを検知・遮断する", () => {
    const withProto = JSON.parse('{"__proto__":{"polluted":true}}') as Record<
      string,
      unknown
    >;
    const withConstructor = JSON.parse('{"constructor":{}}') as Record<
      string,
      unknown
    >;
    const withPrototype = JSON.parse('{"prototype":{}}') as Record<
      string,
      unknown
    >;

    expect(hasForbiddenObjectKey(withProto)).toBe(true);
    expect(hasForbiddenObjectKey(withConstructor)).toBe(true);
    expect(hasForbiddenObjectKey(withPrototype)).toBe(true);
    expect(hasForbiddenObjectKey({ safeKey: 1 })).toBe(false);

    expect(() => assertSafeObjectKey("__proto__", "test")).toThrow();
    expect(() => assertSafeObjectKey("constructor", "test")).toThrow();
    expect(() => assertSafeObjectKey("prototype", "test")).toThrow();
    expect(() => assertSafeObjectKey("2027", "test")).not.toThrow();
  });

  test("bytesToBase64Url / base64UrlToBytes の往復変換が一致する", () => {
    const sample = crypto.getRandomValues(new Uint8Array(24));
    const encoded = bytesToBase64Url(sample);
    expect(Array.from(base64UrlToBytes(encoded))).toEqual(Array.from(sample));
  });
});

describe("prototype pollution defenses", () => {
  test("boxCrypto は __proto__ / constructor / prototype を含むペイロードの暗号化を拒否する", async () => {
    const boxId = "proto_guard_box_01";
    const key = generateBoxKeyBase64Url();

    const pollutedBox = JSON.parse(
      JSON.stringify(createValidBoxPayload()).replace(
        "{",
        '{"__proto__":{"polluted":true},',
      ),
    ) as DecryptedBoxPayload;

    const pollutedYears = JSON.parse(
      JSON.stringify(createValidBoxPayload()).replace(
        '"years":{',
        '"years":{"constructor":{"bad":1},',
      ),
    ) as DecryptedBoxPayload;

    await expect(encryptBoxPayload(boxId, key, pollutedBox)).rejects.toThrow();
    await expect(
      encryptBoxPayload(boxId, key, pollutedYears),
    ).rejects.toThrow();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  test("boxCrypto はプロトタイプ汚染キーを含むエンベロープおよび復号結果を拒否する", async () => {
    const boxId = "proto_guard_box_02";
    const key = generateBoxKeyBase64Url();
    const validEnvelope = await encryptBoxPayload(
      boxId,
      key,
      createValidBoxPayload(),
    );

    const pollutedEnvelope = JSON.parse(
      JSON.stringify(validEnvelope).replace(
        "{",
        '{"prototype":{"polluted":true},',
      ),
    ) as EncryptedBoxEnvelope;

    await expect(
      decryptBoxPayload(boxId, key, pollutedEnvelope),
    ).rejects.toThrow();
    expect(isEncryptedBoxEnvelope(pollutedEnvelope)).toBe(false);
    expect(
      await decryptPublicBoxEnvelope(boxId, key, pollutedEnvelope),
    ).toBeNull();
  });

  test("adminDb / vault 検証はプロトタイプ汚染キーを拒否し Object.prototype を汚さない", async () => {
    const validVault = createValidVaultPayload();
    const pollutedJson = JSON.stringify(validVault).replace(
      "{",
      '{"__proto__":{"polluted":true},',
    );
    const pollutedObj = JSON.parse(pollutedJson) as AdminVaultPayload;

    expect(() => parseAdminBackupJson(pollutedJson)).toThrow();
    expect(() => validateAdminVaultPayload(pollutedObj)).toThrow();
    await expect(
      encryptAdminVault("test-passphrase-1234", pollutedObj),
    ).rejects.toThrow();

    const validEncrypted = await encryptAdminVault(
      "test-passphrase-1234",
      validVault,
    );
    const pollutedVaultEnvelope = JSON.parse(
      JSON.stringify({ ...validEncrypted, revision: 1 }).replace(
        "{",
        '{"constructor":{"polluted":true},',
      ),
    );
    await expect(
      decryptAdminVault("test-passphrase-1234", pollutedVaultEnvelope),
    ).rejects.toThrow();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("structuredClone Proxy trap defense", () => {
  test("生の Proxy は structuredClone で拒否されるが、validateAdminVaultPayload / saveLocalAdminVault 経由なら安全に保存できる", async () => {
    const rawVault = createValidVaultPayload();
    const proxiedVault = wrapWithReactiveProxy(rawVault);

    // 生の Proxy は structuredClone が失敗することを確認
    expect(() => structuredClone(proxiedVault)).toThrow();

    // validateAdminVaultPayload がプレーンオブジェクトへ正規化するため structuredClone が成功する
    const cleanSnapshot = validateAdminVaultPayload(proxiedVault);
    expect(() => structuredClone(cleanSnapshot)).not.toThrow();
    expect(cleanSnapshot).toEqual(rawVault);

    // saveLocalAdminVault も例外なく完了する（IndexedDB 不在環境ではフォールバック保存）
    await expect(saveLocalAdminVault(proxiedVault)).resolves.toBeUndefined();
  });
});
