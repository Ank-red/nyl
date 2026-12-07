import { describe, expect, test } from "bun:test";
import {
  MAX_VAULT_PBKDF2_ITERATIONS,
  base64UrlToBytes,
  bytesToBase64Url,
  decryptAdminVault,
  decryptBoxPayload,
  encryptAdminVault,
  encryptBoxPayload,
  generateBoxKeyBase64Url,
  verifyBearerTokenConstantTime,
} from "../src/core/boxCrypto.ts";
import { VAULT_PBKDF2_ITERATIONS } from "../src/core/types.ts";
import type {
  AdminVaultPayload,
  DecryptedBoxPayload,
  EncryptedBoxEnvelope,
  EncryptedVaultEnvelope,
} from "../src/core/types.ts";

function createSampleBoxPayload(): DecryptedBoxPayload {
  return {
    recipientName: "星屑 太郎",
    honorific: "様",
    postalCode: "704-2027",
    addressVertical: "星屑県月影市 銀杏町三丁目七番二号",
    showAddress: true,
    years: {
      "2027": {
        year: 2027,
        cardYear: 2027,
        message: "謹賀新年。本年もよろしくお願いいたします。",
        lotteryNumber: "B-2027-0101",
      },
    },
  };
}

function createSampleVaultPayload(): AdminVaultPayload {
  const key = generateBoxKeyBase64Url();
  return {
    schemaVersion: 1,
    defaultYear: 2027,
    recipients: [
      {
        id: "demo_box_01",
        keyBase64Url: key,
        recipientName: "月影 花子",
        honorific: "様",
        postalCode: "812-2027",
        addressVertical: "白鳥県暁市 楓町一丁目二番三号",
        showAddress: true,
        sentYears: { "2027": false },
        years: {
          "2027": {
            year: 2027,
            cardYear: 2027,
            message: "あけましておめでとうございます。",
            lotteryNumber: "A-2027-0042",
          },
        },
        note: "サンプルテスト用エントリ",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
    ],
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

function flipFirstBitBase64Url(encoded: string): string {
  const bytes = base64UrlToBytes(encoded);
  if (bytes.length === 0) {
    throw new Error("Empty bytes cannot be flipped");
  }
  bytes[0] = (bytes[0] ?? 0) ^ 0x01;
  return bytesToBase64Url(bytes);
}

describe("base64url utilities", () => {
  test("パディング無し RFC 4648 base64url の往復変換ができる", () => {
    const samples = [
      new Uint8Array([]),
      new Uint8Array([0]),
      new Uint8Array([0xfb, 0xff, 0xfe]),
      new Uint8Array([1, 2, 3, 4, 5]),
      crypto.getRandomValues(new Uint8Array(32)),
    ];

    for (const sample of samples) {
      const encoded = bytesToBase64Url(sample);
      expect(encoded).not.toContain("+");
      expect(encoded).not.toContain("/");
      expect(encoded).not.toContain("=");
      expect(Array.from(base64UrlToBytes(encoded))).toEqual(Array.from(sample));
    }
  });

  test("不正文字や不正長の base64url を拒否する", () => {
    expect(() => base64UrlToBytes("abc+def")).toThrow();
    expect(() => base64UrlToBytes("abc/def")).toThrow();
    expect(() => base64UrlToBytes("abcd==")).toThrow();
    expect(() => base64UrlToBytes("abc def")).toThrow();
    expect(() => base64UrlToBytes("a")).toThrow();
    expect(() => base64UrlToBytes("abcde")).toThrow();
  });
});

describe("box AES-256-GCM encryption", () => {
  test("generateBoxKeyBase64Url は 32 バイト（43 文字）のランダム鍵を生成する", () => {
    const key1 = generateBoxKeyBase64Url();
    const key2 = generateBoxKeyBase64Url();
    expect(key1).toHaveLength(43);
    expect(key2).toHaveLength(43);
    expect(base64UrlToBytes(key1).byteLength).toBe(32);
    expect(key1).not.toBe(key2);
  });

  test("100 回連続 encryptBoxPayload で生成される IV はすべて一意かつ 12 バイト", async () => {
    const boxId = "box_iv_uniqueness_01";
    const key = generateBoxKeyBase64Url();
    const payload = createSampleBoxPayload();
    const seenIvs = new Set<string>();

    for (let i = 0; i < 100; i += 1) {
      const envelope = await encryptBoxPayload(boxId, key, payload);
      expect(base64UrlToBytes(envelope.iv).byteLength).toBe(12);
      seenIvs.add(envelope.iv);
    }

    expect(seenIvs.size).toBe(100);
  });

  test("AES-256-GCM で暗号化・復号の往復が一致する", async () => {
    const boxId = "sample_box_2027";
    const key = generateBoxKeyBase64Url();
    const payload = createSampleBoxPayload();

    const envelope = await encryptBoxPayload(boxId, key, payload);
    expect(envelope.v).toBe(1);
    expect(envelope.alg).toBe("AES-256-GCM");

    const decrypted = await decryptBoxPayload(boxId, key, envelope);
    expect(decrypted).toEqual(payload);
  });

  test("改ざん暗号文・改ざん IV・別 boxId（AAD 不一致）・誤鍵の復号を拒否する", async () => {
    const boxId = "sample_box_aad_01";
    const otherBoxId = "sample_box_aad_02";
    const key = generateBoxKeyBase64Url();
    const wrongKey = generateBoxKeyBase64Url();
    const payload = createSampleBoxPayload();
    const envelope = await encryptBoxPayload(boxId, key, payload);

    const tamperedCt: EncryptedBoxEnvelope = {
      ...envelope,
      ct: flipFirstBitBase64Url(envelope.ct),
    };
    const tamperedIv: EncryptedBoxEnvelope = {
      ...envelope,
      iv: flipFirstBitBase64Url(envelope.iv),
    };

    await expect(decryptBoxPayload(boxId, key, tamperedCt)).rejects.toThrow();
    await expect(decryptBoxPayload(boxId, key, tamperedIv)).rejects.toThrow();
    await expect(
      decryptBoxPayload(otherBoxId, key, envelope),
    ).rejects.toThrow();
    await expect(
      decryptBoxPayload(boxId, wrongKey, envelope),
    ).rejects.toThrow();
  });

  test("不正な boxId や鍵長を暗号化・復号前に拒否する", async () => {
    const payload = createSampleBoxPayload();
    const shortKey = bytesToBase64Url(
      crypto.getRandomValues(new Uint8Array(16)),
    );
    const validKey = generateBoxKeyBase64Url();

    await expect(
      encryptBoxPayload("short", validKey, payload),
    ).rejects.toThrow();
    await expect(
      encryptBoxPayload("valid_box_id_01", shortKey, payload),
    ).rejects.toThrow();
  });
});

describe("admin vault PBKDF2-SHA256 + AES-256-GCM encryption", () => {
  test("PBKDF2 210,000 回以上で往復でき、低反復指定も下限へ強制される", async () => {
    const passphrase = "test-only-passphrase-for-unit-test";
    const payload = createSampleVaultPayload();

    // 下限未満を指定しても 210,000 回へ強制される
    const encrypted = await encryptAdminVault(passphrase, payload, 10_000);
    expect(encrypted.v).toBe(1);
    expect(encrypted.kdf).toBe("PBKDF2-SHA256");
    expect(encrypted.iter).toBe(VAULT_PBKDF2_ITERATIONS);
    expect(base64UrlToBytes(encrypted.salt).byteLength).toBe(16);
    expect(base64UrlToBytes(encrypted.iv).byteLength).toBe(12);

    const envelope: EncryptedVaultEnvelope = { ...encrypted, revision: 1 };
    const decrypted = await decryptAdminVault(passphrase, envelope);
    expect(decrypted).toEqual(payload);

    // 誤パスフレーズおよび暗号文改ざんは復号拒否
    await expect(
      decryptAdminVault("wrong-passphrase-for-unit-test", envelope),
    ).rejects.toThrow();
    await expect(
      decryptAdminVault(passphrase, {
        ...envelope,
        ct: flipFirstBitBase64Url(envelope.ct),
      }),
    ).rejects.toThrow();
  });

  test("空パスフレーズや反復回数範囲外の Vault を拒否する", async () => {
    const payload = createSampleVaultPayload();
    await expect(encryptAdminVault("", payload)).rejects.toThrow();

    const encrypted = await encryptAdminVault(
      "another-test-passphrase",
      payload,
    );
    const envelope: EncryptedVaultEnvelope = { ...encrypted, revision: 1 };

    await expect(decryptAdminVault("", envelope)).rejects.toThrow();
    await expect(
      decryptAdminVault("another-test-passphrase", {
        ...envelope,
        iter: VAULT_PBKDF2_ITERATIONS - 1,
      }),
    ).rejects.toThrow();
    await expect(
      decryptAdminVault("another-test-passphrase", {
        ...envelope,
        iter: MAX_VAULT_PBKDF2_ITERATIONS + 1,
      }),
    ).rejects.toThrow();
  });

  test("保存ごとに salt と IV が毎回新規生成される", async () => {
    const passphrase = "unique-salt-iv-passphrase";
    const payload = createSampleVaultPayload();

    const first = await encryptAdminVault(passphrase, payload);
    const second = await encryptAdminVault(passphrase, payload);

    expect(first.salt).not.toBe(second.salt);
    expect(first.iv).not.toBe(second.iv);
  });
});

describe("verifyBearerTokenConstantTime", () => {
  const secret = "test-admin-secret-token-value-1234";

  test("正しい Bearer トークンのみ true を返す", async () => {
    expect(
      await verifyBearerTokenConstantTime(`Bearer ${secret}`, secret),
    ).toBe(true);
  });

  test("不一致・空文字・形式違反はすべて false を返す", async () => {
    expect(
      await verifyBearerTokenConstantTime(
        "Bearer test-admin-secret-token-value-1235",
        secret,
      ),
    ).toBe(false);
    expect(await verifyBearerTokenConstantTime("Bearer short", secret)).toBe(
      false,
    );
    expect(await verifyBearerTokenConstantTime(null, secret)).toBe(false);
    expect(await verifyBearerTokenConstantTime("", secret)).toBe(false);
    expect(await verifyBearerTokenConstantTime("Bearer ", secret)).toBe(false);
    expect(await verifyBearerTokenConstantTime(`Basic ${secret}`, secret)).toBe(
      false,
    );
    expect(
      await verifyBearerTokenConstantTime(`Bearer ${secret} extra`, secret),
    ).toBe(false);
    expect(await verifyBearerTokenConstantTime(`Bearer ${secret}`, "")).toBe(
      false,
    );
  });
});
