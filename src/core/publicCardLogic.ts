import { CARD_ARCHIVE, getCardByYear } from "../data/cards.ts";
import {
  BOX_AAD_PREFIX,
  BOX_ID_PATTERN,
  type DecryptedBoxPayload,
  type EncryptedBoxEnvelope,
  type OmikujiResult,
  type YearGreetingPayload,
} from "./types.ts";

/** URL パス・クエリ・フラグメントから抽出した公開カードルート情報 */
export interface ParsedCardRoute {
  /** 許可パターンに一致した私書箱 ID（一般公開・不正 ID 時は null） */
  boxId: string | null;
  /** URL フラグメント（`#<KEY>`）から抽出した復号鍵（サーバー非送信） */
  keyBase64Url: string | null;
  /** `?preview=true` が指定されているか */
  previewRequested: boolean;
  /** `?year=YYYY` で指定された対象年（未指定・不正時は null） */
  requestedYear: number | null;
}

/** 元旦解禁判定オプション */
export interface UnlockCheckOptions {
  /** URL に `?preview=true` が付いているか */
  previewRequested?: boolean;
  /** 開発環境プレビュー解除を許可するか（本番ビルドでは必ず false） */
  allowDevPreview?: boolean;
}

/** 元旦カウントダウンの表示パーツ */
export interface CountdownParts {
  remainingMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  milliseconds: number;
  isReached: boolean;
}

/** 新春おみくじテーブル（10 種） */
export const OMIKUJI_TABLE: readonly OmikujiResult[] = [
  {
    rank: "新春特吉",
    title: "初日の出の約束",
    poem: "待ち望んだ願いが澄み渡る朝陽とともに実を結びます。新しい一歩を軽やかに踏み出しましょう。",
    luckyItem: "朱色の封筒",
  },
  {
    rank: "大吉",
    title: "松竹梅の追い風",
    poem: "これまでの積み重ねが周囲と響き合い、心地よい追い風が吹く一年になります。",
    luckyItem: "金の水引",
  },
  {
    rank: "大吉",
    title: "鶴亀の満ち潮",
    poem: "穏やかで豊かな縁が次々と舞い込みます。丁寧な挨拶がさらなる幸運を呼びます。",
    luckyItem: "手漉きの和紙",
  },
  {
    rank: "中吉",
    title: "和紙に咲く紅梅",
    poem: "寒さの中で静かに蕾がほどけるように、春先へ向けて運気が華やぎます。",
    luckyItem: "温かい焙じ茶",
  },
  {
    rank: "中吉",
    title: "朝霧の晴れ間",
    poem: "迷っていたことも視界がすっと晴れて道筋が見えてきます。直感を信じて吉。",
    luckyItem: "万年筆のインク",
  },
  {
    rank: "吉",
    title: "穏やかな陽だまり",
    poem: "背伸びをせず日々のリズムを大切にすることで、確かな充実感が訪れます。",
    luckyItem: "縁側のクッション",
  },
  {
    rank: "吉",
    title: "新茶の一服",
    poem: "ひと呼吸置いて見渡すと、身近な場所に嬉しい発見が隠れています。",
    luckyItem: "湯呑み茶碗",
  },
  {
    rank: "小吉",
    title: "静かなる芽吹き",
    poem: "小さな種まきが夏以降に大きな花を咲かせます。焦らずコツコツ続けると吉。",
    luckyItem: "小さな手帳",
  },
  {
    rank: "末吉",
    title: "遠き鐘の余韻",
    poem: "後半になるほど運気が上向く大器晩成の兆し。大切な人への連絡が転機に。",
    luckyItem: "古い絵葉書",
  },
  {
    rank: "吉（非同期成就）",
    title: "Promise の解決",
    poem: "今は pending に見える計画も、時が満ちれば見事に fulfilled へ転じます。",
    luckyItem: "お気に入りのキーボード",
  },
];

const DEFAULT_PUBLIC_ADDRESS = "星影県初春市 曙町一丁目一番一号";

const DEFAULT_PUBLIC_MESSAGES: Readonly<Record<number, string>> = {
  2027: "謹んで新春のお慶びを申し上げます。\n旧年中は温かいご縁をいただき、心より感謝申し上げます。\n二〇二七年が穏やかで実り多き一年となりますようお祈りいたします。",
  2026: "あけましておめでとうございます。\n新しい光が満ちる一年となりますように。\n本年も変わらぬお付き合いのほどよろしくお願い申し上げます。",
  2025: "謹賀新年。\n健やかで心豊かな日々が続きますようお祈り申し上げます。\n本年もどうぞよろしくお願いいたします。",
};

const GENERIC_PUBLIC_MESSAGE =
  "謹んで新春のお慶びを申し上げます。\n皆様のご健康とご多幸を心よりお祈りいたします。\n本年もどうぞよろしくお願い申し上げます。";

/**
 * URL のパス・クエリ・ハッシュから私書箱 ID・復号鍵・プレビュー要求・指定年を抽出する
 */
export function parseCardRoute(
  pathname: string,
  search: string,
  hash: string,
): ParsedCardRoute {
  const normalizedSearch =
    search.length === 0 ? "" : search.startsWith("?") ? search : `?${search}`;
  const params = new URLSearchParams(normalizedSearch);

  let rawBoxId: string | null = null;
  const pathMatch = /^\/u\/([^/?#]+)\/?$/.exec(pathname);
  if (pathMatch?.[1]) {
    try {
      rawBoxId = decodeURIComponent(pathMatch[1]);
    } catch {
      rawBoxId = null;
    }
  } else {
    const queryId = params.get("id");
    if (queryId) {
      rawBoxId = queryId;
    }
  }

  const boxId = rawBoxId && BOX_ID_PATTERN.test(rawBoxId) ? rawBoxId : null;

  const rawHash = hash.replace(/^#/, "").trim();
  const keyBase64Url =
    rawHash.length > 0 && !/[\s\u0000-\u001f\u007f]/.test(rawHash)
      ? rawHash
      : null;

  const previewRequested = params.get("preview") === "true";

  const rawYear = params.get("year");
  let requestedYear: number | null = null;
  if (rawYear && /^\d{4}$/.test(rawYear)) {
    const parsed = Number(rawYear);
    if (parsed >= 2000 && parsed <= 2100) {
      requestedYear = parsed;
    }
  }

  return {
    boxId,
    keyBase64Url,
    previewRequested,
    requestedYear,
  };
}

/**
 * 指定年の元旦 0:00:00（JST / UTC+9）の UNIX ミリ秒を返す
 */
export function getNewYearUnlockTimestampMs(year: number): number {
  return Date.UTC(year - 1, 11, 31, 15, 0, 0);
}

/**
 * 指定年の通信面が解禁済みかどうかを判定する
 *
 * `?preview=true` による解除は `allowDevPreview === true`（開発環境限定）でのみ許可する。
 */
export function isYearUnlocked(
  year: number,
  nowMs: number,
  options?: UnlockCheckOptions,
): boolean {
  if (options?.allowDevPreview === true && options?.previewRequested === true) {
    return true;
  }
  return nowMs >= getNewYearUnlockTimestampMs(year);
}

/**
 * 目標時刻までの残り時間を日・時・分・秒・ミリ秒へ分解する
 */
export function formatCountdownParts(
  targetMs: number,
  nowMs: number,
): CountdownParts {
  const remainingMs = Math.max(0, targetMs - nowMs);
  const days = Math.floor(remainingMs / 86_400_000);
  const hours = Math.floor((remainingMs % 86_400_000) / 3_600_000);
  const minutes = Math.floor((remainingMs % 3_600_000) / 60_000);
  const seconds = Math.floor((remainingMs % 60_000) / 1_000);
  const milliseconds = Math.floor(remainingMs % 1_000);

  return {
    remainingMs,
    days,
    hours,
    minutes,
    seconds,
    milliseconds,
    isReached: targetMs <= nowMs,
  };
}

/**
 * Base64URL 文字列を厳密にデコードして Uint8Array<ArrayBuffer> を返す（不正形式時は null）
 */
function decodeBase64Url(input: string): Uint8Array<ArrayBuffer> | null {
  const trimmed = input.trim();
  if (!trimmed || !/^[A-Za-z0-9_-]+={0,2}$/.test(trimmed)) {
    return null;
  }

  const base64 = trimmed.replace(/-/g, "+").replace(/_/g, "/");
  const mod = base64.length % 4;
  if (mod === 1) {
    return null;
  }

  const padded = mod === 0 ? base64 : base64 + "=".repeat(4 - mod);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

/**
 * 値が EncryptedBoxEnvelope 契約を満たしているか検査する型ガード
 */
export function isEncryptedBoxEnvelope(
  value: unknown,
): value is EncryptedBoxEnvelope {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    candidate.v === 1 &&
    candidate.alg === "AES-256-GCM" &&
    typeof candidate.iv === "string" &&
    typeof candidate.ct === "string" &&
    typeof candidate.updatedAt === "string"
  );
}

function parseDecryptedBoxPayload(value: unknown): DecryptedBoxPayload | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const obj = value as Record<string, unknown>;
  if (
    typeof obj.recipientName !== "string" ||
    typeof obj.honorific !== "string" ||
    typeof obj.postalCode !== "string" ||
    typeof obj.addressVertical !== "string" ||
    typeof obj.showAddress !== "boolean" ||
    !obj.years ||
    typeof obj.years !== "object" ||
    Array.isArray(obj.years)
  ) {
    return null;
  }

  const rawYears = obj.years as Record<string, unknown>;
  const normalizedYears: Record<string, YearGreetingPayload> = {};
  for (const [key, entry] of Object.entries(rawYears)) {
    if (!entry || typeof entry !== "object") {
      return null;
    }
    const item = entry as Record<string, unknown>;
    if (
      typeof item.year !== "number" ||
      !Number.isFinite(item.year) ||
      typeof item.cardYear !== "number" ||
      !Number.isFinite(item.cardYear) ||
      typeof item.message !== "string" ||
      typeof item.lotteryNumber !== "string"
    ) {
      return null;
    }
    normalizedYears[key] = {
      year: item.year,
      cardYear: item.cardYear,
      message: item.message,
      lotteryNumber: item.lotteryNumber,
    };
  }

  return {
    recipientName: obj.recipientName,
    honorific: obj.honorific,
    postalCode: obj.postalCode,
    addressVertical: obj.addressVertical,
    showAddress: obj.showAddress,
    years: normalizedYears,
  };
}

/**
 * 公開私書箱の AES-256-GCM エンベロープをブラウザ内で復号する
 *
 * AAD に `BOX_AAD_PREFIX + boxId` を要求し、鍵不一致・改ざん・形式不正時は例外を投げず `null` を返す。
 */
export async function decryptPublicBoxEnvelope(
  boxId: string,
  keyBase64Url: string,
  envelope: EncryptedBoxEnvelope,
): Promise<DecryptedBoxPayload | null> {
  if (!BOX_ID_PATTERN.test(boxId) || !isEncryptedBoxEnvelope(envelope)) {
    return null;
  }

  const keyBytes = decodeBase64Url(keyBase64Url);
  const ivBytes = decodeBase64Url(envelope.iv);
  const ctBytes = decodeBase64Url(envelope.ct);

  // AES-256 (32B) ・GCM IV (12B) ・暗号文 + 16B 認証タグを検証
  if (
    !keyBytes ||
    keyBytes.byteLength !== 32 ||
    !ivBytes ||
    ivBytes.byteLength !== 12 ||
    !ctBytes ||
    ctBytes.byteLength < 17
  ) {
    return null;
  }

  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) {
      return null;
    }

    const cryptoKey = await subtle.importKey(
      "raw",
      keyBytes,
      { name: "AES-GCM" },
      false,
      ["decrypt"],
    );

    const encodedAad = new TextEncoder().encode(`${BOX_AAD_PREFIX}${boxId}`);
    const aadBytes = new Uint8Array(new ArrayBuffer(encodedAad.byteLength));
    aadBytes.set(encodedAad);

    const plainBuffer = await subtle.decrypt(
      {
        name: "AES-GCM",
        iv: ivBytes,
        additionalData: aadBytes,
      },
      cryptoKey,
      ctBytes,
    );

    const jsonText = new TextDecoder().decode(plainBuffer);
    const parsed: unknown = JSON.parse(jsonText);
    return parseDecryptedBoxPayload(parsed);
  } catch {
    return null;
  }
}

function buildFallbackYearGreeting(year: number): YearGreetingPayload {
  const card = getCardByYear(year);
  return {
    year,
    cardYear: card.year,
    message: DEFAULT_PUBLIC_MESSAGES[year] ?? GENERIC_PUBLIC_MESSAGE,
    lotteryNumber: `NYL-${year}-0101`,
  };
}

/**
 * 鍵なしアクセス・未存在 ID・復号失敗時に自然に切り替わる一般公開年賀状データを生成する
 */
export function createFallbackPublicGreeting(
  year: number,
): DecryptedBoxPayload {
  const years: Record<string, YearGreetingPayload> = {};
  for (const entry of CARD_ARCHIVE) {
    years[String(entry.year)] = buildFallbackYearGreeting(entry.year);
  }
  const yearKey = String(year);
  if (!years[yearKey]) {
    years[yearKey] = buildFallbackYearGreeting(year);
  }

  const suffix = String(Math.abs(Math.trunc(year)))
    .slice(-4)
    .padStart(4, "0");

  return {
    recipientName: "ご覧の皆様へ",
    honorific: "",
    postalCode: `000-${suffix}`,
    addressVertical: DEFAULT_PUBLIC_ADDRESS,
    showAddress: true,
    years,
  };
}

/**
 * ペイロードから指定年の挨拶データを取り出す（未登録年時は一般公開文面へフォールバック）
 */
export function getGreetingForYear(
  payload: DecryptedBoxPayload,
  year: number,
): YearGreetingPayload {
  const found = payload.years[String(year)];
  if (found) {
    return found;
  }
  return buildFallbackYearGreeting(year);
}

/**
 * 郵便番号文字列から 7 桁枠向けの数字配列（長さ 7）を生成する
 */
export function splitPostalCodeDigits(postalCode: string): string[] {
  const normalized = postalCode
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[^0-9]/g, "");
  const digits = normalized.slice(0, 7).split("");
  while (digits.length < 7) {
    digits.push("0");
  }
  return digits;
}

function hashSeedFnv1a(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * 新春おみくじを抽選する（seedInput 指定時は決定論的、未指定時は乱数抽選）
 */
export function drawOmikuji(seedInput?: string): OmikujiResult {
  const count = OMIKUJI_TABLE.length;
  let index: number;

  if (seedInput !== undefined && seedInput.length > 0) {
    index = hashSeedFnv1a(seedInput) % count;
  } else if (globalThis.crypto?.getRandomValues) {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    index = (buf[0] ?? 0) % count;
  } else {
    index = Math.floor(Math.random() * count);
  }

  return OMIKUJI_TABLE[index] ?? (OMIKUJI_TABLE[0] as OmikujiResult);
}
