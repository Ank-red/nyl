# ANKRED Nyl — 開発・セルフホストガイド

## 技術スタック

- **フロントエンド**: Astro (`output: "static"`) + Svelte 5 (Runes) + TypeScript (`strict: true`)
  - 公開ページ（`/`・`/u/*`）は BeerCSS 非依存の軽量独自 CSS
  - 管理ページ（`/admin`）のみ BeerCSS v5 を採用
- **バックエンド / 配信**: Cloudflare Workers Static Assets (`[assets]`, `workers_dev = false`) + Workers KV (`NYL_KV`)
- **ツールチェーン**: Bun (`bun --bun`)

## ローカル開発・検証コマンド

```bash
bun install
bun run dev       # ローカル開発サーバー（?preview=true で未解禁確認可）
bun run check     # svelte-check + bun check + bun fmt
bun run check:ci  # CI 検証ゲート
bun test          # ユニットテスト
bun run build     # dist/ 静的ビルド
bun run preview   # ビルド済みプレビュー
```

## Cloudflare Workers デプロイ設定

1. Cloudflare Workers KV Namespace を作成し、`wrangler.toml` の `[[kv_namespaces]]` `id` に設定します。
2. 管理 API 用トークン（**16 文字以上の高エントロピー文字列必須**、未設定または 16 文字未満時は `500` Fail-Closed）を Secret 登録します：
   ```bash
   bunx wrangler secret put NYL_ADMIN_TOKEN
   ```
3. `wrangler.toml` にカスタムドメイン／ルートを設定し、安定版タグ（`vX.Y.Z`）発行時の `deploy.yml`（Release-Gated Deploy）で本番配備します。開発中の動作確認はローカルまたは `workflow_dispatch`（`preview`）で行います。

## コミット規約

- `Add:` / `Change:` / `Fix:` / `Remove:` の 1 行目は、関数名・ファイル名・技術専門用語を使わず利用者から見た変化を平易な日本語で記述します。
- CI・依存更新・ドキュメント整備・リファクタリング等の裏方変更は `Dev:` を使用します。

## API 仕様概要

| エンドポイント            | 認証 / 保護                                                                             | 役割                                                       |
| :------------------------ | :-------------------------------------------------------------------------------------- | :--------------------------------------------------------- |
| `GET /api/boxes/:id`      | 公開（暗号文のみ返却）                                                                  | 指定私書箱の AES-256-GCM 暗号化 JSON を取得                |
| `GET /api/admin/vault`    | `Authorization: Bearer <NYL_ADMIN_TOKEN>`                                               | E2EE 暗号化済み管理台帳（PBKDF2 210k + AES-256-GCM）を取得 |
| `PUT /api/admin/vault`    | Bearer + `X-Nyl-Request: 1` + `Origin`/`Sec-Fetch-Site` + `expectedRevision` 楽観ロック | 管理台帳をゼロ知識暗号文のまま保存（競合時 `409`）         |
| `POST /api/admin/publish` | Bearer + `X-Nyl-Request: 1` + `Origin`/`Sec-Fetch-Site`                                 | 個別私書箱の暗号化エンベロープを一括公開                   |
