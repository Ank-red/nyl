/** ANKRED Nyl 共通型・暗号・API 境界契約（全小隊共通正本） */

/** 私書箱 AES-256-GCM 暗号化の AAD プレフィックス（UTF-8 `nyl-box:v1:${boxId}`） */
export const BOX_AAD_PREFIX = "nyl-box:v1:";

/** 管理台帳 E2EE Vault の AES-256-GCM AAD 文字列 */
export const VAULT_AAD = "nyl-admin-vault:v1";

/** 管理台帳 PBKDF2-HMAC-SHA-256 反復回数（OWASP 推奨下限 210,000 回） */
export const VAULT_PBKDF2_ITERATIONS = 210_000;

/** 公開私書箱 ID 許可パターン（6〜64 文字の URL セーフ英数字・ハイフン・アンダースコア） */
export const BOX_ID_PATTERN = /^[A-Za-z0-9_-]{6,64}$/;

/** 最新の年賀状ターゲット年 */
export const CURRENT_NEW_YEAR = 2027;

/** KV へ保存する個別私書箱の AES-256-GCM 暗号化エンベロープ */
export interface EncryptedBoxEnvelope {
  v: 1;
  alg: "AES-256-GCM";
  /** 12 バイト CSPRNG IV（パディング無し base64url、暗号化ごとに毎回新規生成必須） */
  iv: string;
  /**
   * UTF-8 JSON(DecryptedBoxPayload) の Web Crypto AES-GCM
   * 出力（暗号文+16B認証タグ、base64url）
   */
  ct: string;
  /** 最終更新日時（ISO-8601） */
  updatedAt: string;
}

/** 1 年分の年賀状挨拶データ */
export interface YearGreetingPayload {
  /** 対象年（例: 2027） */
  year: number;
  /** 使用する通信面アートワークの年（例: 2027） */
  cardYear: number;
  /** 縦書き個別メッセージ本文 */
  message: string;
  /** お年玉番号（例: `B-2027-0101`） */
  lotteryNumber: string;
}

/** 公開私書箱・管理台帳で共通利用する宛名・架空住所・年別挨拶の基底フィールド */
export interface RecipientCardFields {
  /** 宛名（例: `山田 太郎` / 一般公開時は `ご覧の皆様へ`） */
  recipientName: string;
  /** 敬称（例: `様` / 一般公開時は空文字） */
  honorific: string;
  /** 7 桁固有架空郵便番号（例: `104-2027` または `1042027`） */
  postalCode: string;
  /** 縦書き用固有架空住所（実住所は使用しない） */
  addressVertical: string;
  /** 宛名面に架空住所を表示するか */
  showAddress: boolean;
  /** 年文字列（`"2027"` 等）→ 年別挨拶ペイロード */
  years: Record<string, YearGreetingPayload>;
}

/** `#<KEY>` で復号された私書箱の中身（複数年のデータを保持し同一 URL を永続利用可能） */
export interface DecryptedBoxPayload extends RecipientCardFields {}

/** ゼロ知識 E2EE 管理台帳エンベロープ（`/api/admin/vault` 保存形式） */
export interface EncryptedVaultEnvelope {
  v: 1;
  kdf: "PBKDF2-SHA256";
  /** PBKDF2 反復回数（210,000 以上） */
  iter: number;
  /** 16 バイト CSPRNG salt（base64url） */
  salt: string;
  /** 12 バイト CSPRNG IV（base64url、保存ごとに毎回新規生成必須） */
  iv: string;
  /** UTF-8 JSON(AdminVaultPayload) の AES-256-GCM 暗号文（AAD=`VAULT_AAD`、base64url） */
  ct: string;
  /** 楽観ロック用リビジョン番号（1 から単調増加） */
  revision: number;
  updatedAt: string;
}

/** 固有架空住所ジェネレータの生成結果 */
export interface FictionalAddress {
  /** 7 桁ハイフン区切り架空郵便番号（例: `704-1928`） */
  postalCode: string;
  /** 縦書き用架空住所（例: `星屑県月影市 銀杏町三丁目七番二号`） */
  addressVertical: string;
}

/** 管理画面で扱う 1 宛先レコード */
export interface AdminRecipientEntry extends RecipientCardFields {
  /** 私書箱 ID（`/u/<id>#<key>` の `<id>`） */
  id: string;
  /** 256-bit 共有鍵（パディング無し base64url 43 文字、URL フラグメント `#<key>` に使用） */
  keyBase64Url: string;
  /** 年文字列 → 送付済みフラグ */
  sentYears: Record<string, boolean>;
  /** 管理者メモ（公開私書箱には含めない） */
  note?: string;
  /** 直近公開済みペイロードの SHA-256 ダイジェスト（未変更分の KV 書込スキップ用・公開私書箱には含めない） */
  publishedDigest?: string;
  updatedAt: string;
}

/** 管理画面台帳全体（IndexedDB および E2EE Vault に保存するペイロード） */
export interface AdminVaultPayload {
  schemaVersion: 1;
  defaultYear: number;
  recipients: AdminRecipientEntry[];
  updatedAt: string;
}

/** `GET /api/admin/vault` レスポンス */
export type GetVaultResponse =
  | { exists: false; revision: 0 }
  | { exists: true; vault: EncryptedVaultEnvelope };

/** `PUT /api/admin/vault` リクエスト */
export interface PutVaultRequest {
  expectedRevision: number;
  vault: Omit<EncryptedVaultEnvelope, "revision">;
}

/** `POST /api/admin/publish` リクエスト */
export interface PublishBoxesRequest {
  boxes: Array<{
    id: string;
    envelope: EncryptedBoxEnvelope;
  }>;
}

/** 歴代年賀状アーカイブの 1 年分メタデータ（欠番年を許容） */
export interface CardArchiveEntry {
  year: number;
  title: string;
  zodiac: string;
  themeColor: string;
  /** AVIF アセットパス（存在する場合 `<picture>` の `<source type="image/avif">` に使用） */
  avifUrl?: string;
  /** フォールバック画像パス（SVG / PNG 等） */
  imageUrl: string;
  /** 解禁後に利用可能な原本ダウンロードパス */
  downloadUrl: string;
  /** ライセンス・クレジット表記 */
  licenseLabel: string;
  description: string;
}

/** 新春おみくじ結果 */
export interface OmikujiResult {
  rank: string;
  title: string;
  poem: string;
  luckyItem: string;
}

/** Cloudflare Workers KV 互換最小インタフェース（テスト用モック兼用） */
export interface KvNamespaceLike {
  get(key: string, options?: { cacheTtl?: number }): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  delete?(key: string): Promise<void>;
}

/** Cloudflare Workers Static Assets バインディング互換最小インタフェース */
export interface AssetsBindingLike {
  fetch(request: Request | URL | string): Promise<Response>;
}

/** Cloudflare Worker 実行環境バインディング */
export interface WorkerEnv {
  NYL_KV: KvNamespaceLike;
  ASSETS: AssetsBindingLike;
  NYL_ADMIN_TOKEN?: string;
}
