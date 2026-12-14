# ANKRED Nyl 固有コーディング規約

共通規約は `../ankred-handler-one/standards/common.md` および `../ankred-handler-one/standards/stack-svelte-ts.md`（ローカル並列配置時のみ参照）を正本とする。

## ディレクトリ責務

- `cloudflare/`: Cloudflare Worker ルーター＆KV API（`cloudflare/worker.ts`）。ブラウザ用の `src/` と分離して管理する
- `src/pages/`: Astro 静的ルートページ（`/`・`/u/`・`/admin/`）
- `src/views/`: Svelte 5 画面層（親画面は `View` なしの `Postcard.svelte`・`Admin.svelte`、専用部品は `Postcard*.svelte`・`Admin*.svelte` として直下にフラット配置。公開画面の `Postcard*.svelte` は BeerCSS 禁止、管理画面の `Admin*.svelte` は BeerCSS v5 専用）
- `src/states/`: Svelte 5 Runes (`*State.svelte.ts`) による状態管理
- `src/core/`: 暗号化・復号・架空住所生成・IndexedDB・README サニタイザ・API クライアント・歴代年賀状アーカイブ（`cardArchive.ts`、個人情報を含めないこと）等の Svelte 非依存ロジックと型契約（`types.ts`）
- `tests/`: 単体テスト一括集約（`*.test.ts`）
