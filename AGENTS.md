# AGENTS.md — ANKRED Nyl (`await new Year();`)

## 1. 共通規約の参照

- `../ankred-handler-one/README/agents.md`（ローカル並列配置時のみ参照）
- `../ankred-handler-one/README/common.md`（ローカル並列配置時のみ参照）
- `../ankred-handler-one/README/web-svelte.md`（ローカル並列配置時のみ参照）

---

## 2. プロジェクト概要とディレクトリ構成

**ANKRED Nyl**（`await new Year();`）は、ゼロ知識 E2EE 私書箱・縦書き 3D 年賀状・元旦解禁ロックを備えたデジタル年賀状 Web アプリです（Astro + Svelte 5 + TypeScript + Cloudflare Workers、ライセンス: `GPL-3.0-only`）。

- `cloudflare/`: Cloudflare Worker ルーター＆KV API（`cloudflare/worker.ts`）。ブラウザ用の `src/` と分離管理する。
- `src/pages/`: Astro 静的ルートページ（`/`・`/u/`・`/admin/`）。
- `src/views/`: Svelte 5 画面層（親画面は `Postcard.svelte`・`Admin.svelte`、専用部品は `Postcard*.svelte`・`Admin*.svelte`。公開画面の `Postcard*.svelte` は BeerCSS 禁止、管理画面の `Admin*.svelte` は BeerCSS v5 専用）。
- `src/states/`: Svelte 5 Runes（`*State.svelte.ts`）による状態管理。
- `src/core/`: 暗号化・復号・架空住所生成・IndexedDB・README サニタイザ・API クライアント・歴代年賀状アーカイブ（`cardArchive.ts`）等の Svelte 非依存ロジックと型契約（`types.ts`）。
- `tests/`: 単体テスト一式（`*.test.ts`）。

---

## 3. リポジトリ固有の境界制約・セキュリティ不変条件

1. **個人情報・秘密鍵ゼロ**: リポジトリ（コード・アセット・テスト・OGP・Git 履歴）に実名・実住所・実鍵・管理トークンを一切含めないこと。
2. **AES-256-GCM の IV 一意性**: 個別私書箱および管理台帳の暗号化・更新時は毎回必ず `crypto.getRandomValues(new Uint8Array(12))` で新規 12 バイト IV を生成すること（IV 再利用厳禁）。
3. **元旦解禁ロックの DOM 非マウント**: `YYYY-01-01T00:00:00+09:00`（JST）前は通信面 `<picture>` / `<img>` を DOM にマウントしないこと（CSS 非表示禁止）。`?preview=true` 解除は `import.meta.env.DEV` または `/admin` 内プレビュー限定とする。
4. **公開／管理バンドル分離**: `/admin` 専用の `beercss` を公開画面（`/`・`/u/*`）から import しないこと。
5. **IndexedDB Proxy 防御**: Svelte 5 `$state` を IndexedDB や `structuredClone` へ渡す直前は必ず `$state.snapshot()` を通すこと。
6. **管理 API Fail-Closed**: `NYL_ADMIN_TOKEN` 未設定または 16 文字未満時は必ず HTTP `500` で全管理 API を遮断し、比較は SHA-256 ダイジェスト後の定数時間比較を行うこと。

---

## 4. 検証ゲート

- 整形・設定／CSS 自動ソート: `bun run fmt`
- 静的解析・型・フォーマット検査: `bun run check`
- 単体テスト: `bun test`
- 本番ビルド検証: `bun run build`
- UI 変更時は `chrome-devtools` MCP で PC（`1280×800`）・モバイル（`390×844`）・コンソールエラー 0 件を実測確認すること。
