import { BOX_ID_PATTERN, type FictionalAddress } from "./types.ts";

/** 架空の「都」リスト（実在自治体と完全非重複） */
const FICTIONAL_METROPOLISES = [
  "蒼穹都",
  "霞雲都",
  "東雲都",
  "陽炎都",
] as const;

/** 架空の「県・府・道」リスト（実在自治体と完全非重複） */
const FICTIONAL_PREFECTURES = [
  "星屑県",
  "月影府",
  "白銀道",
  "紅梅県",
  "翠嵐府",
  "雪見道",
  "宵待県",
  "初霜県",
  "凪海県",
  "霧氷府",
  "銀漢道",
  "暁県",
] as const;

/** 架空の「区」リスト（「都」と組み合わせる） */
const FICTIONAL_WARDS = [
  "琥珀区",
  "星見区",
  "風鳴区",
  "蒼月区",
  "初音区",
  "茜雲区",
  "宵闇区",
  "雲海区",
  "月影区",
  "銀杏区",
] as const;

/** 架空の「市」リスト（「県・府・道」と組み合わせる） */
const FICTIONAL_CITIES = [
  "暁市",
  "月輪市",
  "雪華市",
  "朝凪市",
  "白露市",
  "銀雪市",
  "春告市",
  "澄空市",
  "星影市",
  "風鈴市",
  "水引市",
  "初夢市",
] as const;

/** 架空の町名・通り名リスト */
const FICTIONAL_TOWNS = [
  "風鈴町",
  "銀杏坂",
  "雪見台",
  "星影町",
  "水引通",
  "紅梅坂",
  "朝露台",
  "白妙町",
  "月白通",
  "玉響町",
  "宵星坂",
  "花明台",
  "栞坂",
  "薄紅町",
  "金糸町",
  "琴音町",
  "彩雲台",
  "初夢通",
  "雪輪町",
  "雲紋坂",
] as const;

/**
 * 実在郵便番号帯と混同しにくい未割当 3 桁プレフィックス帯（22 帯 = 220,000 通り）
 * 枯渇時のみ 000〜999 全域へフォールバックする。
 */
const FICTIONAL_POSTAL_PREFIXES = [
  "000",
  "008",
  "009",
  "109",
  "117",
  "118",
  "119",
  "126",
  "127",
  "128",
  "129",
  "137",
  "138",
  "139",
  "147",
  "148",
  "149",
  "159",
  "209",
  "217",
  "218",
  "219",
] as const;

const KANJI_DIGITS = [
  "",
  "一",
  "二",
  "三",
  "四",
  "五",
  "六",
  "七",
  "八",
  "九",
] as const;

const LOTTERY_GROUPS = ["A", "B", "C", "D", "E", "F"] as const;

/**
 * CSPRNG により `[0, maxExclusive)` の偏りのない整数を返す。
 */
function randomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError("maxExclusive は正の整数である必要があります。");
  }
  const maxUint32 = 0x1_0000_0000;
  const limit = maxUint32 - (maxUint32 % maxExclusive);
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    const value = buf[0] ?? 0;
    if (value < limit) {
      return value % maxExclusive;
    }
  }
}

function pickRandom<T>(items: readonly T[]): T {
  return items[randomInt(items.length)] as T;
}

function encodeBase64UrlNoPad(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] as number);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

/**
 * 1〜99 の整数を縦書き年賀状向けの漢数字へ変換する。
 */
export function toKanjiNumber(value: number): string {
  if (!Number.isInteger(value) || value < 1 || value > 99) {
    throw new RangeError("漢数字変換は 1〜99 の整数に対応しています。");
  }
  if (value < 10) {
    return KANJI_DIGITS[value] as string;
  }
  const tens = Math.floor(value / 10);
  const ones = value % 10;
  const tensText = tens === 1 ? "十" : `${KANJI_DIGITS[tens] as string}十`;
  return ones === 0 ? tensText : `${tensText}${KANJI_DIGITS[ones] as string}`;
}

/**
 * 郵便番号文字列から 7 桁数字を抽出する（比較・7 桁枠表示用）。
 */
export function normalizePostalCodeDigits(postalCode: string): string {
  return postalCode.replace(/[^0-9]/g, "").slice(0, 7);
}

/**
 * 7 桁数字を `XXX-XXXX` 形式へ整形する。
 */
function formatPostalCode(prefix: string, suffixNumber: number): string {
  const suffix = String(suffixNumber).padStart(4, "0");
  return `${prefix}-${suffix}`;
}

/**
 * `usedPostalCodes` と重複しない 7 桁架空郵便番号（`XXX-XXXX`）を生成する。
 */
function generateUniquePostalCode(
  usedPostalCodes: ReadonlySet<string>,
): string {
  const normalizedUsed = new Set<string>();
  for (const code of usedPostalCodes) {
    const digits = normalizePostalCodeDigits(code);
    if (digits.length === 7) {
      normalizedUsed.add(digits);
    }
  }

  // 1. 未割当プレフィックス帯から高速ランダム抽選
  for (let attempt = 0; attempt < 256; attempt++) {
    const prefix = pickRandom(FICTIONAL_POSTAL_PREFIXES);
    const suffix = randomInt(10_000);
    const digits = `${prefix}${String(suffix).padStart(4, "0")}`;
    if (!normalizedUsed.has(digits)) {
      return formatPostalCode(prefix, suffix);
    }
  }

  // 2. 未割当帯の線形スキャン（高密度時）
  const startPrefixIndex = randomInt(FICTIONAL_POSTAL_PREFIXES.length);
  const startSuffix = randomInt(10_000);
  for (let pi = 0; pi < FICTIONAL_POSTAL_PREFIXES.length; pi++) {
    const prefix = FICTIONAL_POSTAL_PREFIXES[
      (startPrefixIndex + pi) % FICTIONAL_POSTAL_PREFIXES.length
    ] as string;
    for (let si = 0; si < 10_000; si++) {
      const suffix = (startSuffix + si) % 10_000;
      const digits = `${prefix}${String(suffix).padStart(4, "0")}`;
      if (!normalizedUsed.has(digits)) {
        return formatPostalCode(prefix, suffix);
      }
    }
  }

  // 3. 万一未割当帯がすべて枯渇した場合の 000〜999 全域フォールバック
  const startFull = randomInt(10_000_000);
  for (let offset = 0; offset < 10_000_000; offset++) {
    const num = (startFull + offset) % 10_000_000;
    const digits = String(num).padStart(7, "0");
    if (!normalizedUsed.has(digits)) {
      return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    }
  }

  throw new Error("利用可能な架空郵便番号が枯渇しました。");
}

/**
 * 既存の郵便番号集合と衝突しない固有の架空住所と 7 桁架空郵便番号を生成する。
 */
export function generateUniqueFictionalAddress(
  usedPostalCodes: ReadonlySet<string> = new Set(),
): FictionalAddress {
  const postalCode = generateUniquePostalCode(usedPostalCodes);

  const totalRegionCount =
    FICTIONAL_METROPOLISES.length + FICTIONAL_PREFECTURES.length;
  const regionIndex = randomInt(totalRegionCount);

  const regionAndMunicipality =
    regionIndex < FICTIONAL_METROPOLISES.length
      ? `${FICTIONAL_METROPOLISES[regionIndex] as string}${pickRandom(FICTIONAL_WARDS)}`
      : `${FICTIONAL_PREFECTURES[regionIndex - FICTIONAL_METROPOLISES.length] as string}${pickRandom(FICTIONAL_CITIES)}`;

  const town = pickRandom(FICTIONAL_TOWNS);
  const chome = randomInt(9) + 1;
  const ban = randomInt(29) + 1;
  const go = randomInt(25) + 1;

  const addressVertical = `${regionAndMunicipality} ${town}${toKanjiNumber(chome)}丁目${toKanjiNumber(ban)}番${toKanjiNumber(go)}号`;

  return {
    postalCode,
    addressVertical,
  };
}

/**
 * 公開私書箱 ID（`BOX_ID_PATTERN` 準拠の URL セーフ 12 文字）を CSPRNG で生成する。
 */
export function generateRecipientBoxId(): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  const id = encodeBase64UrlNoPad(bytes);
  if (!BOX_ID_PATTERN.test(id)) {
    throw new Error("私書箱 ID の生成検証に失敗しました。");
  }
  return id;
}

/**
 * 256-bit AES-GCM 共有鍵（パディング無し base64url 43 文字）を CSPRNG で生成する。
 */
export function generateRecipientKeyBase64Url(): string {
  const keyBytes = new Uint8Array(32);
  crypto.getRandomValues(keyBytes);
  return encodeBase64UrlNoPad(keyBytes);
}

/**
 * 年賀状のお年玉番号（例: `B-2027-4821`）をランダム生成する。
 */
export function generateLotteryNumber(year: number): string {
  const safeYear = Number.isInteger(year) ? year : new Date().getFullYear();
  const group = pickRandom(LOTTERY_GROUPS);
  const serial = String(randomInt(9999) + 1).padStart(4, "0");
  return `${group}-${safeYear}-${serial}`;
}
