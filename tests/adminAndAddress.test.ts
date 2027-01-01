import { describe, expect, test } from "bun:test";
import {
  createEmptyAdminVault,
  loadLocalAdminVault,
  MAX_ADMIN_BACKUP_BYTES,
  parseAdminBackupJson,
  saveLocalAdminVault,
  serializeAdminBackupJson,
} from "../src/core/adminDb.ts";
import { executePublishAllBoxes } from "../src/core/adminSyncService.ts";
import {
  AdminApiError,
  base64UrlToBytes,
  buildPublishBoxesRequest,
  buildRecipientShareUrl,
  buildShareGreetingText,
  computeRecipientPublishDigest,
  decryptVaultFromRemote,
  encryptVaultForRemote,
  planChangedRecipientsForPublish,
  publishAllBoxes,
  pullRemoteVault,
  pushRemoteVault,
} from "../src/core/adminVaultClient.ts";
import type { FetchLike } from "../src/core/adminVaultClient.ts";
import {
  generateLotteryNumber,
  generateRecipientBoxId,
  generateRecipientKeyBase64Url,
  generateUniqueFictionalAddress,
  toKanjiNumber,
} from "../src/core/fictionalAddress.ts";
import {
  BOX_AAD_PREFIX,
  BOX_ID_PATTERN,
  CURRENT_NEW_YEAR,
  VAULT_PBKDF2_ITERATIONS,
} from "../src/core/types.ts";
import type {
  AdminRecipientEntry,
  AdminVaultPayload,
  DecryptedBoxPayload,
} from "../src/core/types.ts";

function createTestRecipient(
  index: number,
  usedPostalCodes: Set<string>,
): AdminRecipientEntry {
  const addr = generateUniqueFictionalAddress(usedPostalCodes);
  usedPostalCodes.add(addr.postalCode);
  return {
    id: generateRecipientBoxId(),
    keyBase64Url: generateRecipientKeyBase64Url(),
    recipientName: `架空 テスト太郎${index}`,
    honorific: "様",
    postalCode: addr.postalCode,
    addressVertical: addr.addressVertical,
    showAddress: true,
    sentYears: { [String(CURRENT_NEW_YEAR)]: index % 2 === 0 },
    years: {
      [String(CURRENT_NEW_YEAR)]: {
        year: CURRENT_NEW_YEAR,
        cardYear: CURRENT_NEW_YEAR,
        message: `新年のご挨拶テスト ${index}`,
        lotteryNumber: generateLotteryNumber(CURRENT_NEW_YEAR),
      },
    },
    note: `管理者限定メモ-${index}`,
    updatedAt: "2026-12-20T00:00:00.000Z",
  };
}

function createTestVault(recipientCount: number): AdminVaultPayload {
  const usedPostalCodes = new Set<string>();
  const recipients: AdminRecipientEntry[] = [];
  for (let i = 1; i <= recipientCount; i++) {
    recipients.push(createTestRecipient(i, usedPostalCodes));
  }
  return {
    schemaVersion: 1,
    defaultYear: CURRENT_NEW_YEAR,
    recipients,
    updatedAt: "2026-12-20T00:00:00.000Z",
  };
}

async function decryptBoxWithKey(
  id: string,
  keyBase64Url: string,
  ivBase64Url: string,
  ctBase64Url: string,
  aadOverride?: string,
): Promise<Record<string, unknown>> {
  const keyBytes = base64UrlToBytes(keyBase64Url);
  const iv = base64UrlToBytes(ivBase64Url);
  const ct = base64UrlToBytes(ctBase64Url);
  const aadEncoded = new TextEncoder().encode(
    aadOverride ?? `${BOX_AAD_PREFIX}${id}`,
  );
  const aadBuf = new ArrayBuffer(aadEncoded.byteLength);
  const aad = new Uint8Array(aadBuf);
  aad.set(aadEncoded);

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "AES-GCM" },
    false,
    ["decrypt"],
  );
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    cryptoKey,
    ct,
  );
  return JSON.parse(new TextDecoder().decode(plainBuf)) as Record<
    string,
    unknown
  >;
}

describe("fictionalAddress", () => {
  test("500 回連続実行して 7 桁郵便番号の衝突が 0 件かつ縦書き漢数字フォーマット準拠である", () => {
    const usedPostalCodes = new Set<string>();
    const postalPattern = /^\d{3}-\d{4}$/;
    const kanjiAddressPattern =
      /^[\u4e00-\u9fff]+[都道府県][\u4e00-\u9fff]+[市区] [\u4e00-\u9fff]+[一二三四五六七八九十]+丁目[一二三四五六七八九十]+番[一二三四五六七八九十]+号$/;
    const realPrefectures = [
      "東京都",
      "大阪府",
      "京都府",
      "北海道",
      "神奈川県",
      "愛知県",
      "福岡県",
    ];

    for (let i = 0; i < 500; i++) {
      const result = generateUniqueFictionalAddress(usedPostalCodes);
      expect(result.postalCode).toMatch(postalPattern);
      expect(usedPostalCodes.has(result.postalCode)).toBe(false);
      usedPostalCodes.add(result.postalCode);

      expect(result.addressVertical).toMatch(kanjiAddressPattern);
      for (const realPref of realPrefectures) {
        expect(result.addressVertical.startsWith(realPref)).toBe(false);
      }
    }

    expect(usedPostalCodes.size).toBe(500);
  });

  test("ID・256-bit 鍵・お年玉番号・漢数字変換が仕様準拠である", () => {
    const id = generateRecipientBoxId();
    expect(id.length).toBe(12);
    expect(BOX_ID_PATTERN.test(id)).toBe(true);

    const key = generateRecipientKeyBase64Url();
    expect(key.length).toBe(43);
    expect(base64UrlToBytes(key).byteLength).toBe(32);

    const lottery = generateLotteryNumber(2027);
    expect(lottery).toMatch(/^[A-F]-2027-\d{4}$/);

    expect(toKanjiNumber(1)).toBe("一");
    expect(toKanjiNumber(10)).toBe("十");
    expect(toKanjiNumber(14)).toBe("十四");
    expect(toKanjiNumber(29)).toBe("二十九");
  });
});

describe("adminDb", () => {
  test("JSON バックアップの正常往復と破損・不正スキーマ・上限超過の拒否", () => {
    const vault = createTestVault(2);
    const serialized = serializeAdminBackupJson(vault);
    const restored = parseAdminBackupJson(serialized);
    expect(restored).toEqual(vault);

    // 破損 JSON
    expect(() => parseAdminBackupJson("{broken json")).toThrow();

    // 空 JSON
    expect(() => parseAdminBackupJson("")).toThrow();

    // schemaVersion 不正
    expect(() =>
      parseAdminBackupJson(JSON.stringify({ ...vault, schemaVersion: 2 })),
    ).toThrow();

    // 不正な私書箱 ID
    const badIdVault = structuredClone(vault);
    badIdVault.recipients[0]!.id = "bad/id!";
    expect(() => parseAdminBackupJson(JSON.stringify(badIdVault))).toThrow();

    // 重複 ID
    const dupIdVault = structuredClone(vault);
    dupIdVault.recipients[1]!.id = dupIdVault.recipients[0]!.id;
    expect(() => parseAdminBackupJson(JSON.stringify(dupIdVault))).toThrow();

    // 不正な鍵長
    const badKeyVault = structuredClone(vault);
    badKeyVault.recipients[0]!.keyBase64Url = "short-key";
    expect(() => parseAdminBackupJson(JSON.stringify(badKeyVault))).toThrow();

    // 5MB 超過
    const oversized = "a".repeat(MAX_ADMIN_BACKUP_BYTES + 1);
    expect(() => parseAdminBackupJson(oversized)).toThrow();
  });

  test("IndexedDB 不在環境でもフォールバック経由でローカル保存・読込が動作する", async () => {
    const vault = createEmptyAdminVault(CURRENT_NEW_YEAR);
    await saveLocalAdminVault(vault);
    const loaded = await loadLocalAdminVault();
    expect(loaded).toEqual(vault);
  });
});

describe("adminVaultClient", () => {
  test("E2EE Vault の PBKDF2 210k 往復暗号化・復号と誤パスフレーズ拒否", async () => {
    const vault = createTestVault(2);
    const passphrase = "test-vault-passphrase-for-unit-test";

    const enc1 = await encryptVaultForRemote(passphrase, vault);
    const enc2 = await encryptVaultForRemote(passphrase, vault);

    expect(enc1.v).toBe(1);
    expect(enc1.kdf).toBe("PBKDF2-SHA256");
    expect(enc1.iter).toBe(VAULT_PBKDF2_ITERATIONS);
    expect(base64UrlToBytes(enc1.salt).byteLength).toBe(16);
    expect(base64UrlToBytes(enc1.iv).byteLength).toBe(12);

    // 毎回新規 salt かつ新規 IV であること
    expect(enc1.salt).not.toBe(enc2.salt);
    expect(enc1.iv).not.toBe(enc2.iv);

    const decrypted = await decryptVaultFromRemote(passphrase, {
      ...enc1,
      revision: 1,
    });
    expect(decrypted).toEqual(vault);

    // 誤パスフレーズは復号拒否
    await expect(
      decryptVaultFromRemote("wrong-passphrase", { ...enc1, revision: 1 }),
    ).rejects.toThrow();
  });

  test("buildPublishBoxesRequest の 2 回実行で全宛先 IV が異なり、公開ボックスに管理者情報を含めない", async () => {
    const vault = createTestVault(4);

    const req1 = await buildPublishBoxesRequest(vault.recipients);
    const req2 = await buildPublishBoxesRequest(vault.recipients);

    expect(req1.boxes.length).toBe(4);
    expect(req2.boxes.length).toBe(4);

    const allIvs = new Set<string>();
    for (const box of [...req1.boxes, ...req2.boxes]) {
      expect(box.envelope.v).toBe(1);
      expect(box.envelope.alg).toBe("AES-256-GCM");
      expect(base64UrlToBytes(box.envelope.iv).byteLength).toBe(12);
      allIvs.add(box.envelope.iv);
    }
    // 4 宛先 × 2 回 = 8 件すべての IV が一意
    expect(allIvs.size).toBe(8);

    // 先頭ボックスを復号し、公開スキーマのみ・管理者メモや鍵が除外されていることを検証
    const firstRecipient = vault.recipients[0]!;
    const firstBox = req1.boxes[0]!;
    const decryptedRaw = await decryptBoxWithKey(
      firstRecipient.id,
      firstRecipient.keyBase64Url,
      firstBox.envelope.iv,
      firstBox.envelope.ct,
    );

    const decrypted = decryptedRaw as unknown as DecryptedBoxPayload;
    expect(decrypted.recipientName).toBe(firstRecipient.recipientName);
    expect(decrypted.honorific).toBe(firstRecipient.honorific);
    expect(decrypted.postalCode).toBe(firstRecipient.postalCode);
    expect(decrypted.addressVertical).toBe(firstRecipient.addressVertical);
    expect(decrypted.showAddress).toBe(firstRecipient.showAddress);
    expect(decrypted.years).toEqual(firstRecipient.years);

    // 管理者専用フィールドが絶対に混入しないこと
    expect("note" in decryptedRaw).toBe(false);
    expect("sentYears" in decryptedRaw).toBe(false);
    expect("keyBase64Url" in decryptedRaw).toBe(false);
    expect("id" in decryptedRaw).toBe(false);

    // 異なる AAD（別 boxId）では復号が必ず失敗すること
    await expect(
      decryptBoxWithKey(
        firstRecipient.id,
        firstRecipient.keyBase64Url,
        firstBox.envelope.iv,
        firstBox.envelope.ct,
        `${BOX_AAD_PREFIX}other-box-id`,
      ),
    ).rejects.toThrow();
  });

  test("pushRemoteVault / publishAllBoxes / pullRemoteVault が必須ヘッダを付与し 409 Conflict を適切に返却する", async () => {
    const vault = createTestVault(2);
    const adminToken = "test-admin-token-0123456789abcdef";
    const passphrase = "test-sync-passphrase";

    const capturedHeaders: Array<{
      url: string;
      method: string;
      auth: string | null;
      nylHeader: string | null;
    }> = [];

    // 1. pushRemoteVault 正常送信
    let storedEnvelopeJson = "";
    const pushFetch: FetchLike = async (input, init) => {
      const headers = new Headers(init?.headers);
      capturedHeaders.push({
        url: String(input),
        method: init?.method ?? "GET",
        auth: headers.get("Authorization"),
        nylHeader: headers.get("X-Nyl-Request"),
      });
      const parsedBody = JSON.parse(String(init?.body)) as {
        expectedRevision: number;
        vault: Record<string, unknown>;
      };
      expect(parsedBody.expectedRevision).toBe(0);
      storedEnvelopeJson = JSON.stringify({
        exists: true,
        vault: {
          ...parsedBody.vault,
          revision: 1,
        },
      });
      return new Response(
        JSON.stringify({ revision: 1, updatedAt: vault.updatedAt }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const pushResult = await pushRemoteVault({
      baseUrl: "https://nyl.example.test/",
      adminToken,
      passphrase,
      expectedRevision: 0,
      payload: vault,
      fetchFn: pushFetch,
    });
    expect(pushResult.revision).toBe(1);
    expect(capturedHeaders[0]).toEqual({
      url: "https://nyl.example.test/api/admin/vault",
      method: "PUT",
      auth: `Bearer ${adminToken}`,
      nylHeader: "1",
    });

    // 2. pullRemoteVault 正常復号
    const pullFetch: FetchLike = async (input, init) => {
      const headers = new Headers(init?.headers);
      expect(String(input)).toBe("https://nyl.example.test/api/admin/vault");
      expect(headers.get("Authorization")).toBe(`Bearer ${adminToken}`);
      return new Response(storedEnvelopeJson, {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const pullResult = await pullRemoteVault({
      baseUrl: "https://nyl.example.test",
      adminToken,
      passphrase,
      fetchFn: pullFetch,
    });
    expect(pullResult.exists).toBe(true);
    if (pullResult.exists) {
      expect(pullResult.revision).toBe(1);
      expect(pullResult.payload).toEqual(vault);
    }

    // 3. pushRemoteVault 409 Conflict ハンドリング
    const conflictFetch: FetchLike = async () => {
      return new Response(JSON.stringify({ error: "Revision mismatch" }), {
        status: 409,
        headers: { "Content-Type": "application/json" },
      });
    };

    try {
      await pushRemoteVault({
        baseUrl: "https://nyl.example.test",
        adminToken,
        passphrase,
        expectedRevision: 0,
        payload: vault,
        fetchFn: conflictFetch,
      });
      expect.unreachable("409 Conflict は例外送出される必要があります。");
    } catch (error) {
      expect(error).toBeInstanceOf(AdminApiError);
      const apiError = error as AdminApiError;
      expect(apiError.status).toBe(409);
      expect(apiError.code).toBe("CONFLICT");
    }

    // 4. publishAllBoxes が必須ヘッダを付与すること
    const publishFetch: FetchLike = async (input, init) => {
      const headers = new Headers(init?.headers);
      expect(String(input)).toBe("https://nyl.example.test/api/admin/publish");
      expect(init?.method).toBe("POST");
      expect(headers.get("Authorization")).toBe(`Bearer ${adminToken}`);
      expect(headers.get("X-Nyl-Request")).toBe("1");

      const body = JSON.parse(String(init?.body)) as {
        boxes: Array<{ id: string }>;
      };
      expect(body.boxes.length).toBe(2);
      return new Response(
        JSON.stringify({
          publishedCount: body.boxes.length,
          updatedAt: "2026-12-20T01:00:00.000Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const publishResult = await publishAllBoxes({
      baseUrl: "https://nyl.example.test",
      adminToken,
      recipients: vault.recipients,
      fetchFn: publishFetch,
    });
    expect(publishResult.publishedCount).toBe(2);
  });

  test("buildRecipientShareUrl と buildShareGreetingText が /u/<ID>#<KEY> 形式を生成する", () => {
    const vault = createTestVault(1);
    const entry = vault.recipients[0]!;

    const url = buildRecipientShareUrl("https://nyl.ank.red/", entry);
    expect(url).toBe(`https://nyl.ank.red/u/${entry.id}#${entry.keyBase64Url}`);

    const greetingText = buildShareGreetingText(
      "https://nyl.ank.red",
      entry,
      CURRENT_NEW_YEAR,
    );
    expect(greetingText).toContain(`${entry.recipientName}${entry.honorific}`);
    expect(greetingText).toContain(`${CURRENT_NEW_YEAR} 年`);
    expect(greetingText).toContain(url);
    expect(greetingText).not.toContain(entry.note ?? "管理者限定メモ");
  });

  test("差分公開により未変更宛先の KV 書込をスキップし、公開内容変更分のみ送信する", async () => {
    const vault = createTestVault(3);
    const adminToken = "test-admin-token-0123456789abcdef";
    const publishedBatches: string[][] = [];

    const mockFetch: FetchLike = async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as {
        boxes: Array<{ id: string }>;
      };
      publishedBatches.push(body.boxes.map((b) => b.id));
      return new Response(
        JSON.stringify({
          publishedCount: body.boxes.length,
          updatedAt: "2026-12-25T00:00:00.000Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    // 1 回目: 全 3 件が未公開のため 3 件送信される
    const first = await executePublishAllBoxes(
      { baseUrl: "https://nyl.example.test", adminToken, fetchFn: mockFetch },
      vault.recipients,
    );
    expect(first.kind).toBe("published");
    if (first.kind === "published") {
      expect(first.publishedCount).toBe(3);
      expect(first.skippedCount).toBe(0);
      for (const entry of vault.recipients) {
        entry.publishedDigest = first.publishedDigests[entry.id];
      }
    }

    // 管理者専用フィールド（note / sentYears）のみ変更しても公開ダイジェストは変わらない
    vault.recipients[0]!.note = "メモだけ更新";
    vault.recipients[0]!.sentYears[String(CURRENT_NEW_YEAR)] = true;
    const savedDigest = vault.recipients[0]!.publishedDigest ?? "";
    expect(savedDigest).toHaveLength(64);
    expect(await computeRecipientPublishDigest(vault.recipients[0]!)).toBe(
      savedDigest,
    );

    // 2 回目: 全件未変更のため API 呼び出し自体をスキップ（KV Write 0 回）
    const second = await executePublishAllBoxes(
      { baseUrl: "https://nyl.example.test", adminToken, fetchFn: mockFetch },
      vault.recipients,
    );
    expect(second.kind).toBe("skipped");
    if (second.kind === "skipped") {
      expect(second.skippedCount).toBe(3);
    }
    expect(publishedBatches).toHaveLength(1);

    // 3 回目: 2 件目の挨拶文のみ変更 → 1 件だけ送信され残り 2 件はスキップ
    vault.recipients[1]!.years[String(CURRENT_NEW_YEAR)]!.message =
      "追記したご挨拶文面";
    const plan = await planChangedRecipientsForPublish(vault.recipients);
    expect(plan.changedRecipients.map((r) => r.id)).toEqual([
      vault.recipients[1]!.id,
    ]);
    expect(plan.skippedCount).toBe(2);

    const third = await executePublishAllBoxes(
      { baseUrl: "https://nyl.example.test", adminToken, fetchFn: mockFetch },
      vault.recipients,
    );
    expect(third.kind).toBe("published");
    if (third.kind === "published") {
      expect(third.publishedCount).toBe(1);
      expect(third.skippedCount).toBe(2);
    }
    expect(publishedBatches).toHaveLength(2);
    expect(publishedBatches[1]).toEqual([vault.recipients[1]!.id]);
  });
});
