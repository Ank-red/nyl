# AGENTS.md — ANKRED Nyl (`await new Year();`)

## 1. 共通規約の参照（作業開始前に必読）

本リポジトリでは、`ankred-handler-one`（並列パス `../ankred-handler-one/`）の共通規約を適用する。個別ルールと競合する場合は、本ファイルおよび本リポジトリ内の仕様書を優先する。

- 行動・運用ルール: `../ankred-handler-one/COMMON_AGENTS.md`（ローカル並列配置時のみ参照）
- 共通コーディング規約: `../ankred-handler-one/standards/common.md`（ローカル並列配置時のみ参照）
- 適用スタック規約: `../ankred-handler-one/standards/stack-svelte-ts.md`（ローカル並列配置時のみ参照）

単体リポジトリのみを開いており `../ankred-handler-one/` が存在しない場合は、本ファイルと [`README/CODING_STANDARDS.md`](./README/CODING_STANDARDS.md) に従って作業する。複数リポジトリにまたがる仕様変更や共通化が必要な場合は、独断で範囲を広げず開発者へ報告すること。

## 2. プロジェクト概要・開発運用

**ANKRED Nyl**（`await new Year();`）は、ゼロ知識 E2EE 私書箱・縦書き 3D 年賀状・元旦解禁ロックを備えたデジタル年賀状 Web アプリ（Astro + Svelte 5 + TypeScript + Cloudflare Workers）。

- 固有コーディング規約・ディレクトリ責務: [`README/CODING_STANDARDS.md`](./README/CODING_STANDARDS.md)
- **ブランチ・PR 運用**: `prime` ブランチへの直接コミット／直接 push を禁止する。日常の開発および作業ブランチ（`add/*`・`change/*`・`fix/*`・`remove/*`・`dev/*`）の変更は `develop` へ統合・検証して `origin/develop` へ push し、完成後に `gh pr create --base prime --head develop` で Pull Request を提出する（最終承認・マージは開発者が実施）。Web アプリのため LTS ブランチ（`lts/v*`）は設けない。
- **リリース・本番配備（Release-Gated Deploy）**: バージョン更新（`bun run release`）・タグ作成・公開は開発者が実施する。本番デプロイは `prime` マージ時ではなく、安定版タグ（`vX.Y.Z`）発行時に連動させる。
- **コミット規約**: 先頭は `Add:` / `Change:` / `Fix:` / `Remove:` / `Dev:` の 5 種のみ。前 4 種の 1 行目には関数名・ファイル名・技術専門用語を書かず、使う人から見た変化を平易な日本語で記述する。内部整備・CI・依存更新・規約同期・バージョン更新はすべて `Dev:` を使用する。
- **依存・ランタイム**: 公開済みの共通基盤（`@ankred/toolkit-dev` 等）は SemVer 範囲指定（未公開・プレリリース段階の内部依存のみ `#prime`）とし、`bun update` で更新する。フロントエンド系コマンドは `bun --bun` 経由で実行する。

## 3. リポジトリ固有の境界制約・セキュリティ不変条件

1. **個人情報・秘密鍵ゼロ**: リポジトリ（コード・アセット・テスト・OGP・Git 履歴）に実名・実住所・実鍵・管理トークンを一切含めないこと。
2. **AES-256-GCM の IV 一意性**: 個別私書箱および管理台帳の暗号化・更新時は毎回必ず `crypto.getRandomValues(new Uint8Array(12))` で新規 12 バイト IV を生成すること（IV 再利用厳禁）。
3. **元旦解禁ロックの DOM 非マウント**: `YYYY-01-01T00:00:00+09:00`（JST）前は通信面 `<picture>` / `<img>` を DOM にマウントしないこと（CSS 非表示禁止）。`?preview=true` 解除は `import.meta.env.DEV` または `/admin` 内プレビュー限定とする。
4. **公開／管理バンドル分離**: `/admin` 専用の `beercss` を公開画面（`/`・`/u/*`）から import しないこと。
5. **IndexedDB Proxy 防御**: Svelte 5 `$state` を IndexedDB や `structuredClone` へ渡す直前は必ず `$state.snapshot()` を通すこと。
6. **管理 API Fail-Closed**: `NYL_ADMIN_TOKEN` 未設定または 16 文字未満時は必ず HTTP `500` で全管理 API を遮断し、比較は SHA-256 ダイジェスト後の定数時間比較を行うこと。

## 4. 検証ゲート

PR 提出・完了報告前に、以下がエラー・警告ゼロで通過することを確認する：

- `bun run check`（エラー・警告ゼロ）
- `bun test`（全 PASS）
- `bun run build`（Astro 静的ビルド成功）
- UI 変更時は `chrome-devtools` MCP で PC (`1280×800`)・モバイル (`390×844`)・コンソールエラー 0 件を実測確認すること（利用できない環境ではその旨を PR に明記する）。
