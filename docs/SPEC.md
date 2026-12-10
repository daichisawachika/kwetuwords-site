# KwetuWords サイト仕様書(第2版)

第1版からの主な変更
- URLに教科を入れた(`/za/xh/maths/grade6/fractions/`)
- カリキュラム(`curriculum/`)を加えた。算数1〜6年の全134単元の目標と学期の配列が入っている
- 教科のページと学年のページ(単元の地図)を加えた
- 単元ページを「ブロックを並べる共通の型」にした。問題の生成と図の部品は技能ごとに1つ作り、全学年で使い回す
- 用語集を言語ごとに1つにした(単元ごとに持たない)
- 進め方を M2〜M5 に組み直した。M1(土台)は完了

## 1. 目的
母語の学習教材を、英語と並べて読めるサイトを作る。ドメインは `kwetuwords.com`。
最初の対象は南アフリカ(za)の isiXhosa(xh)、教科は算数。
**国・言語・教科・学年が増えても、コードをコピーせず、データを足すだけで広がる作り**にする。

利用者は児童と先生。安いスマホと限られた通信量を想定する。

## 2. 範囲
今回作るもの
- 算数1〜6年のカリキュラム(CAPS)から作る、教科のページと学年のページ
- 単元ページの共通の型と、最初の単元「6年 分数」(`reference/fractions-demo.html` を移植)
- 印刷用ワークシートと答え、用語集、About、404

今回作らないもの
- ログイン、データベース、サーバー処理
- アクセス解析、広告、課金
- 教材をAIで作る仕組み(別の非公開リポジトリで作り、完成したJSONだけをここに持ち込む)

## 3. 技術構成
- Astro(最新の安定版)+ TypeScript、静的出力のみ
- `curriculum/` のYAMLと `content/` のJSONを Content Collections で読み、zod で検証する
- UIフレームワークは使わず、動く部分は素の TypeScript
- 外部のフォント、CDN、解析スクリプトを読み込まない
- テストは Vitest(データの検証と問題の生成)と Playwright(画面)

## 4. 守ること
このリポジトリの `CLAUDE.md` にも写して、毎回守る。
1. **公式資料(CAPS、辞書など)から使うのは、用語(単語)と学習目標だけ。** 文、問題文、例題、図は写さない。
   数字や名前だけ変えて使うこともしない。足りない母語の文や用語はAIが書き、`ai_written` にする。
2. 問題の答えはコードで計算する。
3. 母語話者が未確認の内容には、画面と印刷の両方に注意書きを出す。
4. 全ページに `noindex` を入れる。`robots.txt` ではブロックしない(noindex が読まれなくなるため)。
5. 個人情報を集めない。アカウント、Cookie、解析は使わない。`localStorage` は校閲メモと表示設定だけ。
6. このリポジトリは公開される。元のPDF、抽出データ、APIキー、個人の連絡先を入れない。
7. 公的機関のサイトに見える作りにしない。紋章や省庁のロゴを使わない。
8. `curriculum/` に入れてよいのは、自分の言葉で書いた目標、用語、数の範囲、教える学期と時間の目安、
   CAPSのトピック番号とページ番号だけ。CAPSの文は入れない。

## 5. 設計の考え方
### 5.1 4つの層
| 層 | 置き場所 | 中身 | 何で変わるか |
|---|---|---|---|
| 共通 | `curriculum/topics/maths.yaml` | 領域、トピック、技能、図の部品の一覧 | どの国・言語でも同じ |
| カリキュラム | `curriculum/za/maths.yaml` | 学年ごとの単元、目標(英語)、数の範囲、学期ごとの順番と時間、CAPSのページ | 国ごと |
| 言語 | `content/za/xh/` | 単元の説明文、用語集、練習問題の文、目標の訳、言語のデータ | 国と言語ごと |
| コード | `src/models/`、`src/practice/` | 図の部品、問題の生成 | 技能ごとに1つ |

単元は「1つのトピック × 1つの学年」。単元の名前と目標はカリキュラムにあり、説明文は言語ごとにある。
説明文がなくても、単元はカリキュラムにあるので、学年のページに「準備中」として出る。

### 5.2 ID
| ID | 例 | 使うところ | 決まり |
|---|---|---|---|
| トピックID | `fractions` | URL、単元の特定、前後の単元 | 変えない |
| 技能ID | `fractions.equivalent` | 問題の生成、練習問題の文、レッスン | `<トピック>.<技能>`。変えない |
| 図の部品ID | `fraction-wall` | レッスンの図 | `models` の一覧にあるもの |
| 用語ID | `equivalent-fractions` | 用語集 | 英語の用語を小文字にし、空白をハイフンにしたもの |

### 5.3 何を足すと何が増えるか
| やりたいこと | 足すもの | コードの変更 |
|---|---|---|
| 単元の説明文を書く | `content/za/xh/maths/grade6/fractions.json` | なし(使う図と技能が作ってあれば) |
| 言語を足す(例: isiZulu) | `content/za/zu/` 一式 | なし |
| 新しい図や技能を使う | `src/models/<id>.ts`、`src/practice/<トピック>/<技能>.ts` | 部品と技能ごとに1つ |
| 国を足す | `curriculum/<国>/maths.yaml` と `content/<国>/<言語>/` | なし(足りないトピックと技能だけ足す) |
| 教科を足す | `curriculum/topics/<教科>.yaml` と `curriculum/za/<教科>.yaml` | その教科の図と技能 |

国によって違うもの(学年と学期の数え方、数の書き方、通貨)は、カリキュラムのファイルに書く。コードに書かない。

## 6. ページとURL
| URL | ページ | 中身 |
|---|---|---|
| `/` | トップ | KwetuWords の紹介。国と言語の一覧(言語ごとに、読める単元の数) |
| `/za/xh/` | 言語のトップ | 教科を選ぶ(今は Maths だけ) |
| `/za/xh/maths/` | 教科のトップ | 学年1〜6のカード(単元の数と、読める単元の数)。用語集へのリンク |
| `/za/xh/maths/grade6/` | 学年のページ | 単元の地図(7章) |
| `/za/xh/maths/grade6/fractions/` | 単元ページ | 8章 |
| `/za/xh/maths/grade6/fractions/worksheet/` | 印刷用ワークシート | 単元の技能から自動で作る |
| `/za/xh/maths/grade6/fractions/answers/` | 答え | |
| `/za/xh/maths/words/` | 用語集 | その言語の算数の用語すべて(英語のABC順) |
| `/about/` | About | 目的、作り方、未確認であること、政府機関と無関係であること |
| `/404.html` | 404 | トップへの案内 |

- URLの部分はすべて英語のIDで、言語が変わっても同じ。学年は `grade6`、単元はトピックID
- 説明文がまだない単元のページは作らない。学年のページで「準備中 / Coming soon」として名前だけ出す(リンクなし)
- 単元が1つもない言語でも、教科と学年のページは作る(カリキュラムの地図として使える)
- 全ページにパンくずを出す(例: Home › isiXhosa › Maths › Grade 6 › Common fractions)
- トップの文言とAboutの書き方は第1版と同じ

### 言語の切り替え
- 教科・学年・単元・印刷・用語集の各ページに、言語を選ぶボタンを出す
- 押すと、**同じ国の**別の言語の、同じパスへ移る(`/za/xh/maths/grade6/fractions/` → `/za/zu/maths/grade6/fractions/`)。`?seed=` は引き継ぐ
- 移り先のページがある言語だけを出す。1言語しかないときはボタンを出さない
- 国をまたぐ切り替えは出さない(カリキュラムが違うため)。国はトップから選ぶ
- ブラウザの言語設定で自動的に移動させない
- 表示の切り替え(併記 / 言語名 / English)の選択は、言語を移っても保つ
- 各ページが読み込む母語は1つだけ。ボタンは普通のリンクで作り、JavaScript がなくても使える

## 7. 学年のページ
- 見出し: 学年(併記)と、領域ごとの単元の数
- **領域別**: 5つの領域ごとに単元のカードを並べる。カードには題名(併記)、状態(読める / 下書き / 準備中)、
  教える学期の印(T1〜T4)
- **学期別**: Term 1〜4 を順に、カリキュラムの `plan` の順で並べる。単元名、`focus`、時間(1〜3年は回、4〜6年は時間)。
  復習(Revision)と評価(Assessment)は灰色の行にする
- 1〜3年の数の単元は、CAPSが学期ごとの合計しか示していないので、「Number topics(22 lessons)」の1行にまとめ、
  その下にその学期の単元を並べる
- 2つの表示は1ページに縦に並べ、ページ内リンクで移る。JavaScript がなくても全部読める

## 8. 単元ページの共通の型
上から順に出す。どの単元も同じ型で、中身はデータで変わる。
1. **見出し**: 題名(併記)、学年、領域、教える学期
2. **目標**: カリキュラムの `goals` を併記する(訳は 10.6 の `curriculum.json`)
3. **大事なことば**: カリキュラムの `words` を用語集から引いて併記する
4. **レッスン**: 1レッスンはふつう1つの技能。下のブロックを並べて作る
5. **練習**: 単元の技能(`check: auto` のもの)から問題を作る。「別の問題」ボタン。
   カリキュラムの `plan` に学期ごとの数があるときは学期を選べる(選ぶと、その学期の `params` で問題を作る)。
   学期で数が変わらないときは選択を出さない
6. **印刷**: ワークシートと答えへのリンク
7. **前後の単元**: 前の学年の同じトピック、次の学年の同じトピック、先に学ぶトピック(共通の `after`)。
   ページがない単元は名前だけ出す
8. **先生向け**(たたんでおく): CAPSのトピック番号とページ、教える学期と時間、技能の一覧、出典
9. 注意書き(母語が未確認のとき)と校閲モード

### レッスンのブロック
| `type` | 中身 |
|---|---|
| `text` | 短い文を1〜3つ(併記) |
| `model` | 図の部品1つと、その設定(`props`)と、読み上げ用の説明(`alt`) |
| `steps` | 図と文を1段ずつ進める例。段ごとに `props` と文を持つ |
| `try` | その技能の問題を2〜3問。答えるとすぐ正誤を出す |

### 文と問題の決まり(第1版と同じ)
- 基本は併記。表示の切り替え: 併記 / 言語名 / English。同じURLのまま切り替える
- 文は短くする。1つの文に1つのことだけ。数は文に入れず、式や図で見せる
- 図を中心にする。読み上げ(音声)は作らない
- 正解は必ず1つ。正解と同じ値の選択肢をほかに入れない
- 校閲モード: 母語の文をタップして修正案を書き、まとめてコピーする。
  コピーする内容は、ページのURL、ファイル、文のID、今の文、修正案。目標・用語・練習問題の文も対象にする

## 9. 図の部品と問題の生成
- 図の部品は `src/models/<id>.ts`。`curriculum/topics/maths.yaml` の `models` にあるIDだけ。SVGを返し、読み上げ用の説明を付ける
  - お金は、丸や四角に金額を書いた簡単な絵にする。本物の硬貨や紙幣の絵は使わない
  - 数はカリキュラムの `number_format` で書く(南アは小数点がコンマ `0,5`、桁区切りが空白 `1 000`)。通貨も `currency` から
- 問題の生成は `src/practice/<トピック>/<技能>.ts`。`check: auto` の技能だけ作る
  - `make(params, rng)` が問題(式や図、選択肢、答え、問題文のキー)を返す。同じ seed なら同じ問題
  - `params` は、単元の `params` に、選んだ学期の `params` を上書きしたもの
  - 問題文は言語の `prompts.json` から技能IDで取る。問題文に数を入れない
- `data` の付いた技能(数の名前、曜日と月、序数)は、その言語の `data/` のファイルがあるときだけ出す
- カリキュラムのYAMLはビルドのときに読む。ページにはそのページで使う部分(単元の数や学期の `params`)だけを入れ、
  ファイル全体をブラウザに送らない

### 最初に作るもの(M3)
- 図: `fraction-circle`、`fraction-bar`、`fraction-wall`、`number-line`、`counters`、`hundred-square`
- 技能: 試作の練習6種類と同じ動きにする

| 試作の種類 | 技能ID |
|---|---|
| `name` | `fractions.name` |
| `compare` | `fractions.compare` |
| `equivalent` | `fractions.equivalent` |
| `add_subtract` | `fractions.add-sub` |
| `mixed` | `fractions.mixed` |
| `of_number` | `fractions.of-number` |

## 10. データ形式
### 10.1 共通 `curriculum/topics/maths.yaml`
領域、図の部品、トピック(技能、使える `params`、先に学ぶトピック)。全体は添付のファイル。

```yaml
topics:
  - id: fractions
    strand: number
    title: Fractions
    after: [division]
    models: [fraction-circle, fraction-bar, fraction-wall, number-line, counters, hundred-square]
    params:
      denominators: Denominators used, e.g. [2, 3, 4]
      related: "Add and subtract when one denominator is a multiple of the other"
    skills:
      - {id: equivalent, title: Equal fractions, check: auto}
      - {id: add-sub, title: Add and subtract fractions, check: auto}
```

### 10.2 カリキュラム `curriculum/za/maths.yaml`
国の決まり、出典、単元、学期ごとの順番。全体は添付のファイル(1〜6年、134単元)。

```yaml
id: za-maths
country: za
subject: maths
grade_label: Grade
grades: [1, 2, 3, 4, 5, 6]
period: {label: Term, count: 4}
number_format: {decimal: ",", group: " "}
currency: {code: ZAR, major: R, minor: c, minor_per_major: 100}
time:
  - {grades: [1, 2, 3], unit: lessons, per_term: 40}
  - {grades: [4, 5, 6], unit: hours, per_term: 60}
units:
  - grade: 6
    topic: fractions
    title: Common fractions
    goals:
      - "I can compare and order fractions, including tenths and hundredths."
      - "I can add and subtract mixed numbers."
    skills: [fractions.name, fractions.compare, fractions.equivalent, fractions.add-sub, fractions.mixed, fractions.of-number, fractions.word-problem]
    params: {denominator_max: 100, subtract: true, related: true}
    words: [fraction, numerator, denominator, equivalent fractions, mixed number, tenth, hundredth]
    ref: {source: caps-ip, topics: ["1.2"], pages: [16]}
plan:
  - grade: 6
    term: 1
    items:
      - {units: [mental-maths], time: 8}
      - {units: [place-value], time: 2, focus: 6-digit numbers, params: {place-value: {digits: 6}}}
      - {units: [fractions], time: 10}
      - {kind: revision, time: 4}
```

- `plan` の `items` は教える順。1つの項目に単元が複数あるときは、その時間を分け合う
- `params`(学期ごと)は、単元の `params` を上書きする。`skills`(学期ごと)は、その学期に教える技能だけを選ぶ
- `kind` は `revision` か `assessment`

### 10.3 単元の説明文 `content/za/xh/maths/grade6/fractions.json`
ファイルの場所で、国・言語・教科・学年・トピックが決まる。題名と目標はここに書かない(10.6)。

```json
{
  "status": "draft",
  "lessons": [
    {
      "id": "equal-parts",
      "skill": "fractions.name",
      "heading": { "id": "equal-parts.h", "en": "Equal parts", "local": "…", "status": "ai_written" },
      "blocks": [
        { "type": "text", "sentences": [
          { "id": "equal-parts.1", "en": "The parts must be the same size.", "local": "…", "status": "ai_written" }
        ] },
        { "type": "model", "model": "fraction-circle", "props": { "parts": 4, "shaded": 1 },
          "alt": { "id": "equal-parts.alt", "en": "A circle cut into 4 equal parts. 1 part is coloured.", "local": "…", "status": "ai_written" } },
        { "type": "steps", "model": "fraction-bar", "steps": [
          { "props": { "parts": 2, "shaded": 1 }, "text": { "id": "equal-parts.s1", "en": "Cut it into 2 equal parts.", "local": "…", "status": "ai_written" } }
        ] },
        { "type": "try", "skill": "fractions.name", "count": 3 }
      ]
    }
  ],
  "practice": ["fractions.name", "fractions.compare", "fractions.equivalent", "fractions.add-sub", "fractions.mixed", "fractions.of-number"],
  "sources": [
    { "id": "dictionary", "title": "Multilingual Mathematics Dictionary Grade R–6", "url": "https://bua-lit.org.za/blog/multilingual-mathematics-dictionary-grade-r-6" }
  ]
}
```

- `practice` は省略できる。省略すると、単元の技能のうち `check: auto` のものを全部、カリキュラムの順に出す
- 文のIDは、そのページの中で重ならないようにする

### 10.4 用語集 `content/za/xh/maths/words.json`
```json
{
  "terms": [
    { "id": "numerator", "en": "numerator", "local": "inyumareyitha", "status": "attested", "source": "dictionary" }
  ],
  "sources": [
    { "id": "dictionary", "title": "Multilingual Mathematics Dictionary Grade R–6", "url": "https://bua-lit.org.za/blog/multilingual-mathematics-dictionary-grade-r-6" }
  ]
}
```

### 10.5 練習問題の文 `content/za/xh/maths/prompts.json`
キーは技能ID。1つの技能で文が複数いるときは `<技能ID>.<種類>` にする。

```json
{
  "fractions.name": { "id": "fractions.name", "en": "Which fraction is coloured?", "local": "…", "status": "ai_written" },
  "fractions.compare.bigger": { "id": "fractions.compare.bigger", "en": "Which fraction is bigger?", "local": "…", "status": "ai_written" }
}
```

### 10.6 カリキュラムの訳 `content/za/xh/maths/curriculum.json`
領域の名前と、単元の題名と目標の訳。キーは `<学年>/<トピック>`。

```json
{
  "strands": {
    "number": { "id": "strand.number", "en": "Numbers and operations", "local": "…", "status": "ai_written" }
  },
  "units": {
    "6/fractions": {
      "title": { "id": "6/fractions/title", "en": "Common fractions", "local": "…", "status": "ai_written" },
      "goals": [
        { "id": "6/fractions/goal-1", "en": "I can compare and order fractions, including tenths and hundredths.", "local": "…", "status": "ai_written" }
      ]
    }
  }
}
```

- `en` がカリキュラムの英語と違うときは、訳が古いとみなして英語を出す(下書きなら警告、公開ならビルドを止める)
- 訳がない単元は英語だけを出す

### 10.7 言語のデータ `content/za/xh/data/`
`data` の付いた技能で使う語の一覧。今は作らなくてよい(M3以降、その技能を使うときに作る)。
- `number-words.json`(数の名前)、`calendar-words.json`(曜日と月)、`ordinal-words.json`(序数)
- 中身は 10.4 と同じ形の一覧。母語話者の確認がとくに大事

### 10.8 言語の情報と画面の文
- `content/za/xh/meta.json`(今のまま): `{ "country": "za", "country_name": "South Africa", "language": "xh", "language_name": "isiXhosa" }`
- `content/za/xh/ui.json`: ボタンなどの共通の文。10.4 と同じ形

### 10.9 状態
文の状態(`status`)
| 値 | 使う対象 | 意味 |
|---|---|---|
| `verified` | 文、用語 | 母語話者が確認した |
| `ai_written` | 文、用語 | AIが書いた未確認のもの |
| `attested` | 用語だけ | 出典の資料で確認できた |
| `conflict` | 用語だけ | 資料の中で表記が食い違うので、1つ選んだ |

単元の状態(`status`)
| 値 | 表示する母語の文 | 注意書き |
|---|---|---|
| `draft` | すべて | AIが書いた下書き。母語話者は未確認 |
| `published` | `verified` だけ。ほかが混ざればビルドを失敗させる | なし |

母語を表示できない文は、どの表示モードでも英語を出す。単元の状態は言語ごとに別々に決める。

### 10.10 ビルドで止める点検
- カリキュラム: 知らないトピック・技能・図の部品、使えない `params`、`plan` にない単元、単元の重複、
  学期の時間の合計が `per_term` と違う、`plan` が知らない単元を指している
- 単元の説明文: カリキュラムにない単元のファイル、単元の技能にないレッスンの技能、`try` と `practice` の技能が
  `check: auto` でない、または生成がない、知らない図の部品、ページの中での文のIDの重複、
  `published` なのに `verified` 以外の文がある
- 警告で済ませるもの(ビルドは通す): 訳がない、訳が古い(下書きのとき)、用語集にない用語

## 11. 表示とデザイン
- 幅360pxから使える1カラム(最大600px)
- 色: 紺 `#17214a`、黄 `#ffb000`、緑 `#0f9d8a`、背景 `#f4f6fb`。ダークモード対応
- 端末の標準フォント
- ボタンは44px以上。キーボードで操作でき、図には読み上げ用の説明を付ける
- 英語には `lang="en"`、母語にはその言語コード(`lang="xh"` など)を付ける
- 1ページの読み込みは合計100KB以内
- JavaScript が動かなくても、説明、用語集、学年の地図は読める

## 12. 公開
第1版と同じ(設定済み)。`main` に反映されたら GitHub Actions でビルドして GitHub Pages に公開する。
`site` は `https://kwetuwords.com`、`base` は設定しない。

## 13. 進め方
段階を1つずつ進める。各段階の終わりにテストを実行し、できたこと、未確認のこと、人がやる作業を報告して止まる。

| 段階 | 内容 | 完了の条件 |
|---|---|---|
| M1 土台 | 完了 | — |
| M2 カリキュラムと地図 | `curriculum/` の2ファイルを入れ、スキーマと10.10の点検とテストを作る。URLに教科を入れる。言語のトップ、教科のトップ、学年のページ、用語集のページ(空でもよい)を作る。`CLAUDE.md` と README を新しい構成に直す | 6学年の地図に134単元がすべて出る。学期の時間の合計がCAPSどおり(1〜3年は40回、4〜6年は60時間)。わざと壊したデータでビルドが止まるテストがある |
| M3 単元の型と分数 | 8章の単元ページ、9章の図の部品と6つの技能、`prompts.json` と `words.json`、分数の説明文を移植、学期の選択、前後の単元 | 試作と同じ操作ができる。各技能で1万問作っても正解が常に1つ。テスト用の仮の2言語目で切り替えを確認(公開ビルドには含めない) |
| M4 印刷と校閲 | ワークシートと答え(`check: auto` の技能を2問ずつ、最大12問、A4で1枚)、`?seed=`、校閲モード | 同じ seed で問題と答えが一致し、A4に収まる。校閲モードで目標・用語・練習問題の文も直せる |
| M5 仕上げ | 画面テストと点検 | 360px幅で横スクロールなし、エラーなし、全ページ noindex、1ページ100KB以内、リンク切れなし |

## 14. 後でやること(今は作らない)
- 7年(MTbBEは2028年に7年まで広がる)、Grade R、教科「Natural Sciences and Technology」
- 南アのほかの言語(isiZulu など)。`content/za/zu/` を足す
- ほかの国。学年や学期の数え方が違ってもよいように、それらはカリキュラムのファイルに書いてある
- 英語以外と並べる国(フランス語やポルトガル語)。そのときは文の `en` を「並べる言語」に広げる
- 教材を作る非公開リポジトリは、このリポジトリの `curriculum/` を読んで、10.3〜10.6 の形のJSONを出す
