# ANKRED Nyl 固有コーディング規約

共通規約は `../ankred-handler-one/standards/common.md` および `../ankred-handler-one/standards/stack-svelte-ts.md`（ローカル並列配置時のみ参照）を正本とする。

## ディレクトリ責務

- `src/core/`: 暗号化・復号・架空住所生成・IndexedDB・README サニタイザ・API クライアント等の Svelte 非依存ロジックと型契約（`types.ts`）
- `src/states/`: Svelte 5 Runes (`*.svelte.ts`) による状態管理
- `src/components/public/`: 公開年賀状 UI（BeerCSS 禁止）
- `src/components/admin/`: `/admin` 管理画面 UI（BeerCSS v5 専用）
- `src/worker/`: Cloudflare Worker ルーター＆KV API
- `src/data/`: 歴代年賀状メタデータ（個人情報を含めないこと）
