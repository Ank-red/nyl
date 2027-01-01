# 更新履歴

## [1.0.1] - 2027-01-02

### 🐛 修正

- 公開画面の重複する裏返し操作を整理し外部フォント参照を除去 ([`eee92b4`](https://github.com/Ank-red/nyl/commit/eee92b4))

## [1.0.0-pre.2] - 2026-12-20

### 🛠️ 変更・改善

- CI/リリース/配備を単一 ci.yml へ統合し release スクリプトを 1 行化 ([`997ff16`](https://github.com/Ank-red/nyl/commit/997ff16))

### 🐛 修正

- 案内画面の画像とリンク切れを解消し公開ページの表示設定を共通化 ([`e41bc7e`](https://github.com/Ank-red/nyl/commit/e41bc7e))
- 解禁前の今年の年賀状画像への直接アクセスを遮断し管理画面での確認に対応 ([`973a6c9`](https://github.com/Ank-red/nyl/commit/973a6c9))

## [0.1.0-pre.3] - 2026-12-10

### ✨ 追加

- 公開ページと管理通信の安全保護を強化 ([`5f0682e`](https://github.com/Ank-red/nyl/commit/5f0682e))

### 🐛 修正

- 年賀状通信面の画像表示とダウンロード形式を修正 ([`2f5b332`](https://github.com/Ank-red/nyl/commit/2f5b332))

## [0.1.0-pre.2] - 2026-12-08

### ✨ 追加

- 公開3D縦書き年賀状・元旦Promiseロック・おみくじ・案内ドロワーを実装 ([`9fd13a2`](https://github.com/Ank-red/nyl/commit/9fd13a2))
- /admin管理画面・固有架空住所ジェネレータ・2ペイン縦書きプレビュー・E2EE同期を実装 ([`0882236`](https://github.com/Ank-red/nyl/commit/0882236))
- NylのAES-256-GCM/PBKDF2暗号コアとFail-Closed Worker APIを実装 ([`fbc0680`](https://github.com/Ank-red/nyl/commit/fbc0680))

### 🐛 修正

- Deployワークフローにconcurrency制御を追加しtoolkit-dev v1.0.0-pre.7へ更新 ([`a923740`](https://github.com/Ank-red/nyl/commit/a923740))
- README安全HTML変換のインラインコード付きリンク展開不具合を修正 ([`872acd8`](https://github.com/Ank-red/nyl/commit/872acd8))

## [0.1.0-pre.1] - 2026-12-08

### ✨ 追加

- ANKRED Nylの共通型契約・Astro+Workers基盤・CI設定を構築 ([`613cc5f`](https://github.com/Ank-red/nyl/commit/613cc5f))
