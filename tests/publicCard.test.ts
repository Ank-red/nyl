import { describe, expect, test } from "bun:test";
import {
  OMIKUJI_TABLE,
  createFallbackPublicGreeting,
  decryptPublicBoxEnvelope,
  drawOmikuji,
  formatCountdownParts,
  getGreetingForYear,
  getNewYearUnlockTimestampMs,
  isYearUnlocked,
  parseCardRoute,
  splitPostalCodeDigits,
} from "../src/core/publicCardLogic.ts";
import { BOX_AAD_PREFIX } from "../src/core/types.ts";
import type {
  DecryptedBoxPayload,
  EncryptedBoxEnvelope,
} from "../src/core/types.ts";
import { getCardByYear } from "../src/core/cardArchive.ts";

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function encryptBoxForTest(
  boxId: string,
  payload: DecryptedBoxPayload,
): Promise<{ keyBase64Url: string; envelope: EncryptedBoxEnvelope }> {
  const keyBytes = crypto.getRandomValues(new Uint8Array(32));
  const ivBytes = crypto.getRandomValues(new Uint8Array(12));
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );
  const aadBytes = new TextEncoder().encode(`${BOX_AAD_PREFIX}${boxId}`);
  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: ivBytes,
      additionalData: aadBytes,
    },
    cryptoKey,
    plainBytes,
  );

  return {
    keyBase64Url: encodeBase64Url(keyBytes),
    envelope: {
      v: 1,
      alg: "AES-256-GCM",
      iv: encodeBase64Url(ivBytes),
      ct: encodeBase64Url(new Uint8Array(encrypted)),
      updatedAt: "2026-12-20T00:00:00.000Z",
    },
  };
}

describe("元旦解禁（JST 0:00）とプレビュー境界", () => {
  test("2027 年元旦解禁タイムスタンプが JST 2027-01-01T00:00:00+09:00 と一致する", () => {
    const unlockMs = getNewYearUnlockTimestampMs(2027);
    expect(unlockMs).toBe(Date.parse("2027-01-01T00:00:00+09:00"));
    expect(unlockMs).toBe(Date.UTC(2026, 11, 31, 15, 0, 0));
  });

  test("2026-12-31T23:59:59+09:00 は未解禁、2027-01-01T00:00:00+09:00 で解禁される", () => {
    const oneSecBefore = Date.parse("2026-12-31T23:59:59+09:00");
    const oneMsBefore = Date.parse("2026-12-31T23:59:59.999+09:00");
    const exactNewYear = Date.parse("2027-01-01T00:00:00+09:00");

    expect(isYearUnlocked(2027, oneSecBefore)).toBe(false);
    expect(isYearUnlocked(2027, oneMsBefore)).toBe(false);
    expect(isYearUnlocked(2027, exactNewYear)).toBe(true);
    expect(isYearUnlocked(2026, oneSecBefore)).toBe(true);
  });

  test("本番モード（allowDevPreview: false）では ?preview=true が付いても絶対に解禁されない", () => {
    const beforeUnlock = Date.parse("2026-12-31T23:59:59+09:00");

    expect(
      isYearUnlocked(2027, beforeUnlock, {
        previewRequested: true,
        allowDevPreview: false,
      }),
    ).toBe(false);

    expect(
      isYearUnlocked(2027, beforeUnlock, {
        previewRequested: true,
      }),
    ).toBe(false);
  });

  test("開発モード（allowDevPreview: true）かつ ?preview=true のときのみ未解禁プレビューを許可する", () => {
    const beforeUnlock = Date.parse("2026-12-31T23:59:59+09:00");

    expect(
      isYearUnlocked(2027, beforeUnlock, {
        previewRequested: true,
        allowDevPreview: true,
      }),
    ).toBe(true);

    expect(
      isYearUnlocked(2027, beforeUnlock, {
        previewRequested: false,
        allowDevPreview: true,
      }),
    ).toBe(false);
  });

  test("formatCountdownParts が残り時間を正確に分解し、到達後は 0 で固定される", () => {
    const targetMs = getNewYearUnlockTimestampMs(2027);
    const delta = 2 * 86_400_000 + 3 * 3_600_000 + 4 * 60_000 + 5 * 1_000 + 678;
    const parts = formatCountdownParts(targetMs, targetMs - delta);

    expect(parts).toEqual({
      remainingMs: delta,
      days: 2,
      hours: 3,
      minutes: 4,
      seconds: 5,
      milliseconds: 678,
      isReached: false,
    });

    const reached = formatCountdownParts(targetMs, targetMs + 5_000);
    expect(reached).toEqual({
      remainingMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      milliseconds: 0,
      isReached: true,
    });
  });
});

describe("URL ルート解析（parseCardRoute）", () => {
  test("/u/<ID>#<KEY> を正しく抽出する", () => {
    const parsed = parseCardRoute("/u/abc12345", "", "#secretkey");
    expect(parsed).toEqual({
      boxId: "abc12345",
      keyBase64Url: "secretkey",
      previewRequested: false,
      requestedYear: null,
    });
  });

  test("/?id=<ID>&preview=true&year=2026#<KEY> を正しく抽出する", () => {
    const parsed = parseCardRoute(
      "/",
      "?id=abc12345&preview=true&year=2026",
      "#secretkey",
    );
    expect(parsed).toEqual({
      boxId: "abc12345",
      keyBase64Url: "secretkey",
      previewRequested: true,
      requestedYear: 2026,
    });
  });

  test("不正な ID や一般公開ルートでは boxId を null にする", () => {
    expect(parseCardRoute("/u/ab", "", "#secretkey").boxId).toBeNull();
    expect(parseCardRoute("/u/invalid$id", "", "#secretkey").boxId).toBeNull();
    expect(parseCardRoute("/", "", "").boxId).toBeNull();
    expect(parseCardRoute("/", "", "").keyBase64Url).toBeNull();
  });
});

describe("AES-256-GCM 復号と一般公開フォールバック", () => {
  const samplePayload: DecryptedBoxPayload = {
    recipientName: "月影 テスト",
    honorific: "様",
    postalCode: "704-2027",
    addressVertical: "星屑県月影市 銀杏町三丁目七番二号",
    showAddress: true,
    years: {
      "2027": {
        year: 2027,
        cardYear: 2027,
        message: "本年もよろしくお願いいたします。",
        lotteryNumber: "A-2027-0777",
      },
    },
  };

  test("正しい鍵・boxId・エンベロープで DecryptedBoxPayload を復号できる", async () => {
    const boxId = "box_2027_valid";
    const { keyBase64Url, envelope } = await encryptBoxForTest(
      boxId,
      samplePayload,
    );

    const decrypted = await decryptPublicBoxEnvelope(
      boxId,
      keyBase64Url,
      envelope,
    );
    expect(decrypted).toEqual(samplePayload);
  });

  test("不正鍵・別 ID（AAD 不一致）・暗号文改ざん時は例外を投げず null を返す", async () => {
    const boxId = "box_2027_secure";
    const { keyBase64Url, envelope } = await encryptBoxForTest(
      boxId,
      samplePayload,
    );

    // 別の 32 バイト鍵
    const wrongKey = encodeBase64Url(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    expect(
      await decryptPublicBoxEnvelope(boxId, wrongKey, envelope),
    ).toBeNull();

    // 短すぎる鍵
    expect(
      await decryptPublicBoxEnvelope(boxId, "not-a-32-byte-key", envelope),
    ).toBeNull();

    // 別の boxId（AAD 不一致）
    expect(
      await decryptPublicBoxEnvelope("another_box_id", keyBase64Url, envelope),
    ).toBeNull();

    // 暗号文の 1 文字改ざん
    const tamperedCt =
      (envelope.ct.startsWith("A") ? "B" : "A") + envelope.ct.slice(1);
    expect(
      await decryptPublicBoxEnvelope(boxId, keyBase64Url, {
        ...envelope,
        ct: tamperedCt,
      }),
    ).toBeNull();
  });

  test("createFallbackPublicGreeting は一般公開「ご覧の皆様へ」データを返す", () => {
    const fallback = createFallbackPublicGreeting(2027);
    expect(fallback.recipientName).toBe("ご覧の皆様へ");
    expect(fallback.honorific).toBe("");
    expect(fallback.postalCode).toBe("000-2027");
    expect(fallback.addressVertical).toBe("星影県初春市 曙町一丁目一番一号");
    expect(fallback.showAddress).toBe(true);
    expect(fallback.years["2027"]?.lotteryNumber).toBe("NYL-2027-0101");
    expect(fallback.years["2018"]?.year).toBe(2018);
    expect(splitPostalCodeDigits(fallback.postalCode)).toEqual([
      "0",
      "0",
      "0",
      "2",
      "0",
      "2",
      "7",
    ]);
  });
});

describe("欠番年フォールバックとおみくじ抽選", () => {
  test("欠番年（2021）指定時に最新年カードおよび挨拶へ安全にフォールバックする", () => {
    const card = getCardByYear(2021);
    expect(card.year).toBe(2027);
    expect(card.imageUrl).toBe("/cards/2027.svg");

    const fallbackPayload = createFallbackPublicGreeting(2027);
    const missingYearGreeting = getGreetingForYear(fallbackPayload, 2021);
    expect(missingYearGreeting.year).toBe(2021);
    expect(missingYearGreeting.cardYear).toBe(2027);
    expect(missingYearGreeting.lotteryNumber).toBe("NYL-2021-0101");
  });

  test("おみくじは 8 種以上のテーブルから有効な結果を抽選し、シード指定で再現できる", () => {
    expect(OMIKUJI_TABLE.length).toBeGreaterThanOrEqual(8);

    const randomResult = drawOmikuji();
    expect(OMIKUJI_TABLE).toContainEqual(randomResult);

    const seededA = drawOmikuji("nyl-seed-2027");
    const seededB = drawOmikuji("nyl-seed-2027");
    expect(seededA).toEqual(seededB);
    expect(seededA.rank.length).toBeGreaterThan(0);
    expect(seededA.poem.length).toBeGreaterThan(0);
    expect(seededA.luckyItem.length).toBeGreaterThan(0);
  });
});
