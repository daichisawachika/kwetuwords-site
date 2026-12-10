# KwetuWords

母語の学習教材を、英語と並べて読めるサイト(`https://kwetuwords.com`)。最初の対象は南アフリカ(za)の isiXhosa(xh)。
Astro + TypeScript の静的サイト。サイトは1つで、言語・国・単元は `content/` にJSONやフォルダを足して増やす。

## 守ること(毎回守る)

1. **公式資料(CAPS、辞書など)から使うのは、用語(単語)と学習目標だけ。** 文、問題文、例題、図は写さない。
   数字や名前だけ変えて使うこともしない。足りない母語の文や用語はAIが書き、`ai_written` にする。
2. 問題の答えはコードで計算する。
3. 母語話者が未確認の内容には、画面と印刷の両方に注意書きを出す。
4. 全ページに `noindex` を入れる。`robots.txt` ではブロックしない(noindex が読まれなくなるため)。
5. 個人情報を集めない。アカウント、Cookie、解析は使わない。`localStorage` は校閲メモと表示設定だけ。
6. このリポジトリは公開される。元のPDF、抽出データ、APIキー、個人の連絡先を入れない。
7. 公的機関のサイトに見える作りにしない。紋章や省庁のロゴを使わない。

## 構成

- URL: `/<国コード>/<言語コード>/<gradeN>/<単元>/`(例: `/za/xh/grade6/fractions/`)。`za` は国、`xh` は言語。
- 教材は `content/` のJSON。Content Collections(`src/content.config.ts`)でスキーマを検証する。
  - `content/<国>/<言語>/meta.json`: 国名と言語名。画面の表示名はここから出し、コードに直接書かない。
  - `content/<国>/<言語>/grade<N>/<単元>.json`: 単元。同じ国の中では、学年と単元のファイル名を言語間でそろえる。
- データ形式とロジックは `src/lib/`(`schema.ts` がデータ形式、`catalog.ts` が一覧の組み立て)。Astro に依存させず、Vitest で直接テストする。
- UIフレームワークは使わない。動く部分は素の TypeScript。外部のフォント、CDN、解析スクリプトを読み込まない。
- `astro.config.mjs` の `site` は `https://kwetuwords.com`。`base` は設定しない。`public/CNAME` を消さない。
- `reference/` は参照用の置き場。ビルドにも公開にも含めない。

## コマンド

| コマンド | 内容 |
|---|---|
| `npm run dev` | 開発サーバー |
| `npm run verify` | 型検査 + Vitest + ビルド + `dist/` の点検。公開前に必ず通す(GitHub Actions も同じものを実行する) |
| `npm run check` / `npm test` / `npm run build` / `npm run check:dist` | `verify` の各段階を単独で実行 |

`scripts/check-dist.mjs` は、全ページの noindex、外部読み込みの禁止、リンク切れ、1ページ100KB以内などを点検する。

## 進め方

仕様書は `SPEC.md`(リポジトリには含めない。作業前にユーザーに場所を確認する)。
段階 M1(土台)→ M2(単元)→ M3(印刷と校閲)→ M4(仕上げ)を **1つずつ** 進める。
各段階の終わりにテストを実行し、できたこと・未確認のこと・人がやる作業を報告して止まる。次の段階には勝手に進まない。
