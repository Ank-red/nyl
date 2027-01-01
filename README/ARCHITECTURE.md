# ARCHITECTURE — nyl

> 本ドキュメントは `ank-architecture` により自動生成されます。手動追記は `<!-- manual:start -->` 〜 `<!-- manual:end -->` 内に記載してください。

## 1. 戦区サマリー & レイヤー別モジュール一覧

- 解析対象モジュール数: **15**
- 総行数: **4,580** 行
- 800 行超ファイル数: **0**
- doc 未記載の公開要素数: **0**

| レイヤー     | ファイル                               | 行数 | 要約                                                                                                 |
| :----------- | :------------------------------------- | ---: | :--------------------------------------------------------------------------------------------------- |
| `root`       | `astro.config.mjs`                     |   85 | —                                                                                                    |
| `cloudflare` | `cloudflare/worker.ts`                 |  621 | Cloudflare Worker API エントリポイント（私書箱配信・Fail-Closed 管理 API・セキュリティヘッダー付与） |
| `src/core`   | `src/core/adminDb.ts`                  |  426 | 管理台帳のローカル永続化（IndexedDB／フォールバック）と厳格スキーマ検証・JSON バックアップ           |
| `src/core`   | `src/core/adminSyncService.ts`         |  272 | 管理画面 `/admin` のリモート E2EE 台帳同期・個別私書箱一括公開オーケストレーション                   |
| `src/core`   | `src/core/adminVaultClient.ts`         |  555 | 管理画面と Cloudflare Workers API 間の E2EE 台帳同期・一括公開・共有 URL 生成クライアント            |
| `src/core`   | `src/core/boxCrypto.ts`                |  443 | 私書箱および管理台帳の Web Crypto AES-256-GCM／PBKDF2 暗号化・復号・定数時間認証                     |
| `src/core`   | `src/core/cardArchive.ts`              |  110 | 歴代年賀状アーカイブ定義と年別カードメタデータ取得ヘルパー（欠番年を許容）                           |
| `src/core`   | `src/core/fictionalAddress.ts`         |  276 | 固有架空住所・郵便番号・私書箱 ID・共有鍵・お年玉番号の CSPRNG 生成ヘルパー                          |
| `src/core`   | `src/core/publicCardLogic.ts`          |  418 | 公開年賀状のルート解析・元旦解禁判定・カウントダウン整形・復号・おみくじ抽選ロジック                 |
| `src/core`   | `src/core/readmeSafeHtml.ts`           |  228 | `@ankred/toolkit-dev/readme` へ委譲する案内用 Markdown 安全 HTML 変換・URL サニタイズ                |
| `src/core`   | `src/core/securityGuard.ts`            |   56 | 未知データ検証・プロトタイプ汚染防御・Base64URL 変換の共通セキュリティ補助                           |
| `src/core`   | `src/core/types.ts`                    |  174 | ANKRED Nyl 共通型・暗号・API 境界契約（全小隊共通正本）                                              |
| `src`        | `src/env.d.ts`                         |    6 | —                                                                                                    |
| `src/states` | `src/states/adminState.svelte.ts`      |  595 | 管理画面 `/admin` の Svelte 5 Runes 状態管理（IndexedDB 自動保存・編集・E2EE 同期・一括公開）        |
| `src/states` | `src/states/publicCardState.svelte.ts` |  315 | 公開年賀状ビューの Svelte 5 Runes 状態管理（URL 解析・私書箱復号・解禁タイマー・3D 操作）            |

## 2. モジュール依存関係図

ローカル import 解析に基づくモジュール依存グラフです。

```mermaid
flowchart LR
  n_astro_config_mjs["astro.config.mjs"]
  n_cloudflare_worker_ts["cloudflare/worker.ts"]
  n_src_core_adminDb_ts["src/core/adminDb.ts"]
  n_src_core_adminSyncService_ts["src/core/adminSyncService.ts"]
  n_src_core_adminVaultClient_ts["src/core/adminVaultClient.ts"]
  n_src_core_boxCrypto_ts["src/core/boxCrypto.ts"]
  n_src_core_cardArchive_ts["src/core/cardArchive.ts"]
  n_src_core_fictionalAddress_ts["src/core/fictionalAddress.ts"]
  n_src_core_publicCardLogic_ts["src/core/publicCardLogic.ts"]
  n_src_core_readmeSafeHtml_ts["src/core/readmeSafeHtml.ts"]
  n_src_core_securityGuard_ts["src/core/securityGuard.ts"]
  n_src_core_types_ts["src/core/types.ts"]
  n_src_env_d_ts["src/env.d.ts"]
  n_src_states_adminState_svelte_ts["src/states/adminState.svelte.ts"]
  n_src_states_publicCardState_svelte_ts["src/states/publicCardState.svelte.ts"]
  n_astro_config_mjs --> n_src_core_readmeSafeHtml_ts
  n_cloudflare_worker_ts --> n_src_core_boxCrypto_ts
  n_cloudflare_worker_ts --> n_src_core_securityGuard_ts
  n_cloudflare_worker_ts --> n_src_core_types_ts
  n_src_core_adminDb_ts --> n_src_core_securityGuard_ts
  n_src_core_adminDb_ts --> n_src_core_types_ts
  n_src_core_adminSyncService_ts --> n_src_core_adminVaultClient_ts
  n_src_core_adminSyncService_ts --> n_src_core_types_ts
  n_src_core_adminVaultClient_ts --> n_src_core_adminDb_ts
  n_src_core_adminVaultClient_ts --> n_src_core_boxCrypto_ts
  n_src_core_adminVaultClient_ts --> n_src_core_types_ts
  n_src_core_boxCrypto_ts --> n_src_core_securityGuard_ts
  n_src_core_boxCrypto_ts --> n_src_core_types_ts
  n_src_core_cardArchive_ts --> n_src_core_types_ts
  n_src_core_fictionalAddress_ts --> n_src_core_securityGuard_ts
  n_src_core_fictionalAddress_ts --> n_src_core_types_ts
  n_src_core_publicCardLogic_ts --> n_src_core_boxCrypto_ts
  n_src_core_publicCardLogic_ts --> n_src_core_cardArchive_ts
  n_src_core_publicCardLogic_ts --> n_src_core_securityGuard_ts
  n_src_core_publicCardLogic_ts --> n_src_core_types_ts
  n_src_states_adminState_svelte_ts --> n_src_core_adminDb_ts
  n_src_states_adminState_svelte_ts --> n_src_core_adminSyncService_ts
  n_src_states_adminState_svelte_ts --> n_src_core_adminVaultClient_ts
  n_src_states_adminState_svelte_ts --> n_src_core_cardArchive_ts
  n_src_states_adminState_svelte_ts --> n_src_core_fictionalAddress_ts
  n_src_states_adminState_svelte_ts --> n_src_core_types_ts
  n_src_states_publicCardState_svelte_ts --> n_src_core_cardArchive_ts
  n_src_states_publicCardState_svelte_ts --> n_src_core_publicCardLogic_ts
  n_src_states_publicCardState_svelte_ts --> n_src_core_types_ts
```

## 3. 公開型・Discriminated Union・Rust 型カタログ

| 種別                  | 型名                             | ファイル                               | 説明                                                                               |
| :-------------------- | :------------------------------- | :------------------------------------- | :--------------------------------------------------------------------------------- |
| `type`                | `SyncStatusKind`                 | `src/core/adminSyncService.ts`         | リモート E2EE 同期ステータス                                                       |
| `interface`           | `AdminSyncConnection`            | `src/core/adminSyncService.ts`         | 同期 API 接続に必要な認証情報（メモリのみ保持・永続化禁止）                        |
| `discriminated-union` | `PullSyncOutcome`                | `src/core/adminSyncService.ts`         | リモート台帳取得（Pull）の結果                                                     |
| `discriminated-union` | `PushSyncOutcome`                | `src/core/adminSyncService.ts`         | リモート台帳保存（Push）の結果                                                     |
| `discriminated-union` | `PublishSyncOutcome`             | `src/core/adminSyncService.ts`         | 個別私書箱一括公開（Publish）の結果                                                |
| `class`               | `AdminApiError`                  | `src/core/adminVaultClient.ts`         | 管理 API 呼び出し時の HTTP / 業務エラー                                            |
| `interface`           | `DiffPublishPlan`                | `src/core/adminVaultClient.ts`         | 差分公開用の抽出結果                                                               |
| `type`                | `FetchLike`                      | `src/core/adminVaultClient.ts`         | `fetch` 互換の最小関数型（テスト時のモック注入用）                                 |
| `interface`           | `PullRemoteVaultOptions`         | `src/core/adminVaultClient.ts`         | リモート E2EE 台帳取得（`GET /api/admin/vault`）のオプション                       |
| `type`                | `PullRemoteVaultResult`          | `src/core/adminVaultClient.ts`         | リモート E2EE 台帳取得の結果（未作成または復号済み台帳）                           |
| `interface`           | `PushRemoteVaultOptions`         | `src/core/adminVaultClient.ts`         | リモート E2EE 台帳保存（`PUT /api/admin/vault`）のオプション                       |
| `interface`           | `PushRemoteVaultResult`          | `src/core/adminVaultClient.ts`         | リモート E2EE 台帳保存の結果                                                       |
| `interface`           | `PublishAllBoxesOptions`         | `src/core/adminVaultClient.ts`         | 個別私書箱一括公開（`POST /api/admin/publish`）のオプション                        |
| `interface`           | `PublishAllBoxesResult`          | `src/core/adminVaultClient.ts`         | 個別私書箱一括公開の結果                                                           |
| `interface`           | `FetchAuthorizedCardBlobOptions` | `src/core/adminVaultClient.ts`         | 認証付きで当年カード静的画像を取得する際のオプション                               |
| `interface`           | `ParsedCardRoute`                | `src/core/publicCardLogic.ts`          | URL パス・クエリ・フラグメントから抽出した公開カードルート情報                     |
| `interface`           | `UnlockCheckOptions`             | `src/core/publicCardLogic.ts`          | 元旦解禁判定オプション                                                             |
| `interface`           | `CountdownParts`                 | `src/core/publicCardLogic.ts`          | 元旦カウントダウンの表示パーツ                                                     |
| `interface`           | `EncryptedBoxEnvelope`           | `src/core/types.ts`                    | KV へ保存する個別私書箱の AES-256-GCM 暗号化エンベロープ                           |
| `interface`           | `YearGreetingPayload`            | `src/core/types.ts`                    | 1 年分の年賀状挨拶データ                                                           |
| `interface`           | `RecipientCardFields`            | `src/core/types.ts`                    | 公開私書箱・管理台帳で共通利用する宛名・架空住所・年別挨拶の基底フィールド         |
| `interface`           | `DecryptedBoxPayload`            | `src/core/types.ts`                    | `#<KEY>` で復号された私書箱の中身（複数年のデータを保持し同一 URL を永続利用可能） |
| `interface`           | `EncryptedVaultEnvelope`         | `src/core/types.ts`                    | ゼロ知識 E2EE 管理台帳エンベロープ（`/api/admin/vault` 保存形式）                  |
| `interface`           | `FictionalAddress`               | `src/core/types.ts`                    | 固有架空住所ジェネレータの生成結果                                                 |
| `interface`           | `AdminRecipientEntry`            | `src/core/types.ts`                    | 管理画面で扱う 1 宛先レコード                                                      |
| `interface`           | `AdminVaultPayload`              | `src/core/types.ts`                    | 管理画面台帳全体（IndexedDB および E2EE Vault に保存するペイロード）               |
| `type`                | `GetVaultResponse`               | `src/core/types.ts`                    | `GET /api/admin/vault` レスポンス                                                  |
| `interface`           | `PutVaultRequest`                | `src/core/types.ts`                    | `PUT /api/admin/vault` リクエスト                                                  |
| `interface`           | `PublishBoxesRequest`            | `src/core/types.ts`                    | `POST /api/admin/publish` リクエスト                                               |
| `interface`           | `CardArchiveEntry`               | `src/core/types.ts`                    | 歴代年賀状アーカイブの 1 年分メタデータ（欠番年を許容）                            |
| `interface`           | `OmikujiResult`                  | `src/core/types.ts`                    | 新春おみくじ結果                                                                   |
| `interface`           | `KvNamespaceLike`                | `src/core/types.ts`                    | Cloudflare Workers KV 互換最小インタフェース（テスト用モック兼用）                 |
| `interface`           | `AssetsBindingLike`              | `src/core/types.ts`                    | Cloudflare Workers Static Assets バインディング互換最小インタフェース              |
| `interface`           | `WorkerEnv`                      | `src/core/types.ts`                    | Cloudflare Worker 実行環境バインディング                                           |
| `type`                | `SentFilterMode`                 | `src/states/adminState.svelte.ts`      | 宛先一覧の送付済みフィルタ種別                                                     |
| `type`                | `PreviewSideMode`                | `src/states/adminState.svelte.ts`      | プレビュー表裏モード                                                               |
| `interface`           | `AdminToastState`                | `src/states/adminState.svelte.ts`      | トースト通知モデル                                                                 |
| `class`               | `PublicCardState`                | `src/states/publicCardState.svelte.ts` | 公開年賀状ビューの状態・タイマー・復号・UI 操作を集約する Svelte 5 Runes 状態管理  |

## 4. 公開関数・Tauri コマンド仕様一覧

| 種別       | シグネチャ                                                                                                                                                                                                | ファイル                               | 説明                                                                                                                                    |
| :--------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------- |
| `function` | `export async function handleWorkerRequest( request: Request, env: WorkerEnv, ): Promise<Response>`                                                                                                       | `cloudflare/worker.ts`                 | ANKRED Nyl Cloudflare Worker のメインリクエストハンドラ。                                                                               |
| `function` | `export function createEmptyAdminVault( defaultYear: number = CURRENT_NEW_YEAR, ): AdminVaultPayload`                                                                                                     | `src/core/adminDb.ts`                  | 空の初期管理台帳ペイロードを生成する。                                                                                                  |
| `function` | `export function validateAdminVaultPayload(value: unknown): AdminVaultPayload`                                                                                                                            | `src/core/adminDb.ts`                  | 任意の未知データを `AdminVaultPayload` スキーマとして厳格検証し、安全なクローンを返す。                                                 |
| `function` | `export function serializeAdminBackupJson(payload: AdminVaultPayload): string`                                                                                                                            | `src/core/adminDb.ts`                  | 管理台帳を整形済み JSON バックアップ文字列へシリアライズする。                                                                          |
| `function` | `export function parseAdminBackupJson(rawJson: string): AdminVaultPayload`                                                                                                                                | `src/core/adminDb.ts`                  | JSON バックアップ文字列を 5MB 上限・厳格スキーマ検証付きで復元する。                                                                    |
| `function` | `export async function loadLocalAdminVault(): Promise<AdminVaultPayload \| null>`                                                                                                                         | `src/core/adminDb.ts`                  | ブラウザの IndexedDB（不在時は localStorage / メモリ）からローカル管理台帳を読み込む。                                                  |
| `function` | `export async function saveLocalAdminVault( payload: AdminVaultPayload, ): Promise<void>`                                                                                                                 | `src/core/adminDb.ts`                  | ローカル管理台帳をプレーンオブジェクトへ検証・クローンした上で IndexedDB へ保存する。 IndexedDB 不在または利用不可環境では              |
| `function` | `export async function executePullRemoteVault( connection: AdminSyncConnection, ): Promise<PullSyncOutcome>`                                                                                              | `src/core/adminSyncService.ts`         | リモート E2EE 管理台帳を取得・復号し、UI 反映用の結果モデルを返す。                                                                     |
| `function` | `export async function executePushRemoteVault( connection: AdminSyncConnection, expectedRevision: number, payload: AdminVaultPayload, ): Promise<PushSyncOutcome>`                                        | `src/core/adminSyncService.ts`         | 管理台帳をゼロ知識暗号化してリモート保存し、楽観ロック競合を含む結果モデルを返す。                                                      |
| `function` | `export async function executePublishAllBoxes( connection: Pick<AdminSyncConnection, "baseUrl" \| "adminToken" \| "fetchFn">, recipients: readonly AdminRecipientEntry[], ): Promise<PublishSyncOutcome>` | `src/core/adminSyncService.ts`         | 未公開・変更分の宛先のみを毎回新規 IV で暗号化して差分公開し、KV 書込枠を保護した結果モデルを返す。                                     |
| `function` | `export async function copyTextToClipboard(text: string): Promise<boolean>`                                                                                                                               | `src/core/adminSyncService.ts`         | ブラウザの Clipboard API を用いてテキストを安全にコピーする。 成功時は `true`、利用不可または失敗時は `false` を返す。                  |
| `function` | `export function collectUsedPostalCodes( recipients: readonly AdminRecipientEntry[], extraExclude?: string, ): Set<string>`                                                                               | `src/core/adminSyncService.ts`         | 既存の宛先一覧と除外郵便番号から使用済み架空郵便番号集合を集計する。                                                                    |
| `function` | `export async function encryptVaultForRemote( passphrase: string, payload: AdminVaultPayload, ): Promise<Omit<EncryptedVaultEnvelope, "revision">>`                                                       | `src/core/adminVaultClient.ts`         | 管理台帳を PBKDF2-HMAC-SHA-256（210,000 回）＋ AES-256-GCM でゼロ知識暗号化する。 暗号処理本体は                                        |
| `function` | `export async function decryptVaultFromRemote( passphrase: string, envelope: EncryptedVaultEnvelope \| Omit<EncryptedVaultEnvelope, "revision">, ): Promise<AdminVaultPayload>`                           | `src/core/adminVaultClient.ts`         | 暗号化済み管理台帳エンベロープをパスフレーズで復号し、厳格スキーマ検証済み台帳を返す。 暗号処理本体は `boxCrypto.ts` へ一本化している。 |
| `function` | `export async function computeRecipientPublishDigest( entry: AdminRecipientEntry, ): Promise<string>`                                                                                                     | `src/core/adminVaultClient.ts`         | 宛先の公開対象コンテンツと共有鍵から、差分公開判定用の決定論的 SHA-256 ダイジェスト（64 桁 hex）を算出する。                            |
| `function` | `export async function planChangedRecipientsForPublish( recipients: readonly AdminRecipientEntry[], ): Promise<DiffPublishPlan>`                                                                          | `src/core/adminVaultClient.ts`         | 全宛先から未公開または公開対象フィールドが変化した宛先のみを抽出する（KV Write 枠保護）。                                               |
| `function` | `export async function buildPublishBoxesRequest( recipients: readonly AdminRecipientEntry[], ): Promise<PublishBoxesRequest>`                                                                             | `src/core/adminVaultClient.ts`         | 全宛先を一括公開 API (`POST /api/admin/publish`) 用リクエストへ変換する。 すべての宛先を毎回新規 12B IV で                              |
| `function` | `export async function pullRemoteVault( options: PullRemoteVaultOptions, ): Promise<PullRemoteVaultResult>`                                                                                               | `src/core/adminVaultClient.ts`         | リモート E2EE 管理台帳を取得して復号する (`GET /api/admin/vault`)。                                                                     |
| `function` | `export async function pushRemoteVault( options: PushRemoteVaultOptions, ): Promise<PushRemoteVaultResult>`                                                                                               | `src/core/adminVaultClient.ts`         | 管理台帳をゼロ知識暗号化してリモート保存する (`PUT /api/admin/vault`)。 楽観ロック競合（`409 Conflict`）時は                            |
| `function` | `export async function publishAllBoxes( options: PublishAllBoxesOptions, ): Promise<PublishAllBoxesResult>`                                                                                               | `src/core/adminVaultClient.ts`         | 全宛先の個別私書箱を新規 IV で AES-256-GCM 暗号化し、一括公開する (`POST /api/admin/publish`)。                                         |
| `function` | `export async function fetchAuthorizedCardBlob( assetPath: string, options: FetchAuthorizedCardBlobOptions, ): Promise<Blob>`                                                                             | `src/core/adminVaultClient.ts`         | 管理者トークンを付与して解禁前の当年カード画像を取得する。                                                                              |
| `function` | `export function buildRecipientShareUrl( origin: string, entry: Pick<AdminRecipientEntry, "id" \| "keyBase64Url">, ): string`                                                                             | `src/core/adminVaultClient.ts`         | 宛先専用のゼロ知識共有 URL（`${origin}/u/${entry.id}#${entry.keyBase64Url}`）を組み立てる。                                             |
| `function` | `export function buildShareGreetingText( origin: string, entry: AdminRecipientEntry, year: number, ): string`                                                                                             | `src/core/adminVaultClient.ts`         | 宛先へ送る挨拶文付き共有テキストを生成する。                                                                                            |
| `function` | `export function generateBoxKeyBase64Url(): string`                                                                                                                                                       | `src/core/boxCrypto.ts`                | 256-bit（32 バイト）の暗号学的乱数鍵を生成し、43 文字の base64url 文字列として返す。                                                    |
| `function` | `export async function encryptBoxPayload( boxId: string, keyBase64Url: string, payload: DecryptedBoxPayload, ): Promise<EncryptedBoxEnvelope>`                                                            | `src/core/boxCrypto.ts`                | 私書箱ペイロードを AES-256-GCM で暗号化する。 呼び出しごとに必ず新規 12 バイト CSPRNG IV を生成し、AAD に                               |
| `function` | `export async function decryptBoxPayload( boxId: string, keyBase64Url: string, envelope: EncryptedBoxEnvelope, ): Promise<DecryptedBoxPayload>`                                                           | `src/core/boxCrypto.ts`                | 暗号化私書箱エンベロープを AES-256-GCM で検証・復号し、ペイロード構造を検査して返す。                                                   |
| `function` | `export async function encryptAdminVault( passphrase: string, payload: AdminVaultPayload, iterations?: number, ): Promise<Omit<EncryptedVaultEnvelope, "revision">>`                                      | `src/core/boxCrypto.ts`                | 管理台帳ペイロードを PBKDF2-HMAC-SHA256 + AES-256-GCM で暗号化する。 呼び出しごとに必ず新規 16 バイト                                   |
| `function` | `export async function decryptAdminVault( passphrase: string, envelope: EncryptedVaultEnvelope, ): Promise<AdminVaultPayload>`                                                                            | `src/core/boxCrypto.ts`                | 暗号化管理台帳エンベロープを PBKDF2-HMAC-SHA256 + AES-256-GCM で検証・復号する。                                                        |
| `function` | `export async function verifyBearerTokenConstantTime( authHeader: string \| null, expectedSecret: string, ): Promise<boolean>`                                                                            | `src/core/boxCrypto.ts`                | `Authorization: Bearer <token>` と期待するシークレットを、 双方 SHA-256 で固定 32                                                       |
| `function` | `export function getCardByYear(year: number): CardArchiveEntry`                                                                                                                                           | `src/core/cardArchive.ts`              | 指定年のカードメタデータを取得する（欠番時は最新年へフォールバック）                                                                    |
| `function` | `export function toKanjiNumber(value: number): string`                                                                                                                                                    | `src/core/fictionalAddress.ts`         | 1〜99 の整数を縦書き年賀状向けの漢数字へ変換する。                                                                                      |
| `function` | `export function normalizePostalCodeDigits(postalCode: string): string`                                                                                                                                   | `src/core/fictionalAddress.ts`         | 郵便番号文字列から 7 桁数字を抽出する（比較・7 桁枠表示用）。                                                                           |
| `function` | `export function generateUniqueFictionalAddress( usedPostalCodes: ReadonlySet<string> = new Set(), ): FictionalAddress`                                                                                   | `src/core/fictionalAddress.ts`         | 既存の郵便番号集合と衝突しない固有の架空住所と 7 桁架空郵便番号を生成する。                                                             |
| `function` | `export function generateRecipientBoxId(): string`                                                                                                                                                        | `src/core/fictionalAddress.ts`         | 公開私書箱 ID（`BOX_ID_PATTERN` 準拠の URL セーフ 12 文字）を CSPRNG で生成する。                                                       |
| `function` | `export function generateRecipientKeyBase64Url(): string`                                                                                                                                                 | `src/core/fictionalAddress.ts`         | 256-bit AES-GCM 共有鍵（パディング無し base64url 43 文字）を CSPRNG で生成する。                                                        |
| `function` | `export function generateLotteryNumber(year: number): string`                                                                                                                                             | `src/core/fictionalAddress.ts`         | 年賀状のお年玉番号（例: `B-2027-4821`）をランダム生成する。                                                                             |
| `function` | `export function parseCardRoute( pathname: string, search: string, hash: string, ): ParsedCardRoute`                                                                                                      | `src/core/publicCardLogic.ts`          | URL のパス・クエリ・ハッシュから私書箱 ID・復号鍵・プレビュー要求・指定年を抽出する                                                     |
| `function` | `export function getNewYearUnlockTimestampMs(year: number): number`                                                                                                                                       | `src/core/publicCardLogic.ts`          | 指定年の元旦 0:00:00（JST / UTC+9）の UNIX ミリ秒を返す                                                                                 |
| `function` | `export function isYearUnlocked( year: number, nowMs: number, options?: UnlockCheckOptions, ): boolean`                                                                                                   | `src/core/publicCardLogic.ts`          | 指定年の通信面が解禁済みかどうかを判定する                                                                                              |
| `function` | `export function formatCountdownParts( targetMs: number, nowMs: number, ): CountdownParts`                                                                                                                | `src/core/publicCardLogic.ts`          | 目標時刻までの残り時間を日・時・分・秒・ミリ秒へ分解する                                                                                |
| `function` | `export function isEncryptedBoxEnvelope( value: unknown, ): value is EncryptedBoxEnvelope`                                                                                                                | `src/core/publicCardLogic.ts`          | 値が EncryptedBoxEnvelope 契約を満たしているか検査する型ガード                                                                          |
| `function` | `export async function decryptPublicBoxEnvelope( boxId: string, keyBase64Url: string, envelope: EncryptedBoxEnvelope, ): Promise<DecryptedBoxPayload \| null>`                                            | `src/core/publicCardLogic.ts`          | 公開私書箱の AES-256-GCM エンベロープをブラウザ内で復号する                                                                             |
| `function` | `export function createFallbackPublicGreeting( year: number, ): DecryptedBoxPayload`                                                                                                                      | `src/core/publicCardLogic.ts`          | 鍵なしアクセス・未存在 ID・復号失敗時に自然に切り替わる一般公開年賀状データを生成する                                                   |
| `function` | `export function getGreetingForYear( payload: DecryptedBoxPayload, year: number, ): YearGreetingPayload`                                                                                                  | `src/core/publicCardLogic.ts`          | ペイロードから指定年の挨拶データを取り出す（未登録年時は一般公開文面へフォールバック）                                                  |
| `function` | `export function splitPostalCodeDigits(postalCode: string): string[]`                                                                                                                                     | `src/core/publicCardLogic.ts`          | 郵便番号文字列から 7 桁枠向けの数字配列（長さ 7）を生成する                                                                             |
| `function` | `export function drawOmikuji(seedInput?: string): OmikujiResult`                                                                                                                                          | `src/core/publicCardLogic.ts`          | 新春おみくじを抽選する（seedInput 指定時は決定論的、未指定時は乱数抽選）                                                                |
| `function` | `export function sanitizeGuideUrl(rawUrl: string): string \| null`                                                                                                                                        | `src/core/readmeSafeHtml.ts`           | 危険スキーム（javascript / vbscript / data / file / blob / プロトコル相対 //）を遮断する。 実装本体は                                   |
| `function` | `export function sanitizeGuideImageUrl(rawUrl: string): string \| null`                                                                                                                                   | `src/core/readmeSafeHtml.ts`           | 画像埋め込み（`img[src]`）専用 URL サニタイズ。 厳格な                                                                                  |
| `function` | `export function renderSafeReadmeHtml(markdown: string): string`                                                                                                                                          | `src/core/readmeSafeHtml.ts`           | Markdown 本文を XSS 無害化済み HTML へ変換する。 厳格な base64 SVG 画像埋め込みを安全に維持し、公開画面で 404                           |
| `function` | `export function isPlainRecord( value: unknown, ): value is Record<string, unknown>`                                                                                                                      | `src/core/securityGuard.ts`            | 値が配列でない非 null オブジェクト（プレーンレコード候補）か判定する。                                                                  |
| `function` | `export function hasForbiddenObjectKey( record: Record<string, unknown>, ): boolean`                                                                                                                      | `src/core/securityGuard.ts`            | オブジェクト自身がプロトタイプ汚染の危険キー（`__proto__` / `constructor` / `prototype`）を持つか検査する。                             |
| `function` | `export function assertSafeObjectKey(key: string, label: string): void`                                                                                                                                   | `src/core/securityGuard.ts`            | オブジェクトキーがプロトタイプ汚染に悪用される禁止キーでないことを検証し、該当時は例外を送出する。                                      |
| `function` | `export function base64UrlToBytes(encoded: string): Uint8Array<ArrayBuffer>`                                                                                                                              | `src/core/securityGuard.ts`            | パディング無し RFC 4648 base64url 文字列をバイト配列へデコードする。 不正文字または不正長の場合は例外を送出する。                       |
| `function` | `export function createPublicCardState(): PublicCardState`                                                                                                                                                | `src/states/publicCardState.svelte.ts` | 公開年賀状ビュー用の新しい `PublicCardState` インスタンスを生成する。                                                                   |

## 5. 品質メトリクス

### 800 行超ファイル警告

- なし（全モジュールが 800 行以下です）

### doc 未記載の公開要素

- なし（全公開要素に doc コメントが記載されています）

<!-- manual:start -->
<!-- ここにリポジトリ固有の設計メモや運用図を追記できます（再生成時に保持されます） -->
<!-- manual:end -->
