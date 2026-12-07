# ANKRED Nyl — `await new Year();`

![ANKRED Nyl 概要図](./README/img/overview.svg)

**ANKRED Nyl** は、大切な人ごとに異なる手書き風の縦書き年賀状を、プライバシーを守りながら安全に届けられるデジタル年賀状アプリです。

## 主な特徴

- **ゼロ知識 E2EE プライベート私書箱（`/u/<ID>#<KEY>`）**
  - 宛名や個別メッセージはブラウザ内で **AES-256-GCM** によって暗号化され、復号鍵（`#<KEY>`）はサーバーへ一切送信されません。
  - 鍵のないアクセスや一般公開 URL では「ご覧の皆様へ」宛の共通年賀状として自然に楽しめます。
  - 年別の挨拶データを同じ私書箱に積み重ねられるため、翌年以降も同じ URL で新しい年賀状を閲覧できます。
- **官製ハガキ比率（100:148）の縦書き 3D ハガキ**
  - 縦書きの宛名面（固有の架空郵便番号・架空住所・宛名・メッセージ・お年玉番号）と、鮮やかな通信面を 3D フリップでくるっと裏返して眺められます。
  - モーション軽減設定（`prefers-reduced-motion`）にも対応しています。
- **元旦 0:00（JST）までの `await new Year();` ロック**
  - 新年（元旦 0:00 JST）を迎えるまでは `Promise { <pending> }` カウントダウンで通信面が封印され、年明けの瞬間に解禁されます（未解禁時は通信面画像自体を読み込みません）。
- **新春おみくじ ＆ 歴代年賀状アーカイブ**
  - 消印やお年玉番号をタップするとおみくじを引けます。詳細ドロワーからは過去の歴代年賀状（2018〜2027 年）への切り替えや、解禁後の原本ダウンロードも行えます。

## 開発・セルフホストガイド

ディレクトリ構成、Cloudflare Workers + KV のデプロイ手順、管理画面（`/admin`）および API 仕様は [`README/DEVELOPMENT.md`](./README/DEVELOPMENT.md) および [`README/CODING_STANDARDS.md`](./README/CODING_STANDARDS.md) を参照してください。

## ライセンス

本ソフトウェアは GNU General Public License v3.0（[`GPL-3.0-only`](./LICENSE)）の下で公開されています。

Copyleft 🄯 ANKRED All Rights Reversed.
