# Rails GTFS parseCsv 未閉じ引用符レーン報告（第71波）

## 結果概要

- 対象: `shizukutanaka/Rails`、基点 `2295355`、ブランチ `lane/rails-parsecsv-quote`。
- 未閉じ引用符を含む GTFS CSV を、黙って残り全体へ飲み込むのではなく、ファイル名と引用符開始行を含む入力エラーで全体拒否するようにした。
- 正常な CSV（引用符内のカンマ・改行・`""` エスケープを含む）の `parseCsv` 結果は、pristine との同一性を probe で確認した。
- テスト総数は pristine の 317 件から 322 件へ増えた。削減・skip・mock による隠蔽はしていない。

## pristine 再現表

probe は `index.html` の core 部を一時的な Node 評価環境へ取り出し、`parseCsv` を観察用にだけ露出したもの。production コードは pristine のまま使った。

| 入力 | pristine の parse 結果 | pristine の利用者向け結果 |
|---|---|---|
| 正常な基準フィード | `stops.txt` は 5 行、各行 2 フィールド | 受理。4駅・4列車・2ダイヤ、報告なし |
| `stops.txt` 先頭データ行で未閉じ (`S1,"北浜`) | 5行あるべきところ 2行になり、先頭データ行の第2フィールドが `北浜\nS2,中央\nS3,南町\nS4,港南\n` へ膨張 | **受理**。駅名が改行入りの1駅に潰れ、4列車・2ダイヤのまま。`stops-unplaced` 10件（駅名なし）という的外れな報告 |
| `stops.txt` 最終データ行で未閉じ (`S4,"港南`) | 行数は 5 のままだが、最終駅名が `港南\n` になる | **受理**。4駅・4列車・2ダイヤ、報告なし。駅名の破損は黙って入る |
| `trips.txt` 先頭データ行で未閉じ | 5行あるべきところ 2行になり、先頭便の4列目へ残り全部が入る | **受理**。4駅だが1列車・1ダイヤに縮退。`stops-unplaced` 10件（北浜・中央・南町・港南）という的外れな報告 |
| `stop_times.txt` 中盤で未閉じ | 15行あるべきところ 6行になり、最終行は2フィールドだけ | 例外になるが、理由は `GTFS feed has invalid stop_sequence ... ""` であり、実際の原因（未閉じ引用符）ではない |
| `agency.txt` で未閉じ | 2行になり、agency name が `テスト交通\n` になる | **受理**。4駅・4列車・2ダイヤ、報告なし |

再現の核は、未閉じ引用符の後ろにある改行・カンマがすべて引用符内データとして扱われ、以後の行構造が失われることだった。位置によって「1駅化」「列車喪失」「駅名破損」「原因と無関係な下流エラー」に分かれるが、いずれも入力構造の破損を直接報告していなかった。

## parseCsv の呼び出し側の列挙

- `parseCsv` は `csvObjects` からだけ呼ばれる。
- `csvObjects` は `fromGtfs` からだけ呼ばれ、GTFS の必須4ファイル (`stops.txt`, `routes.txt`, `trips.txt`, `stop_times.txt`) と任意4ファイル (`calendar.txt`, `calendar_dates.txt`, `agency.txt`, `frequencies.txt`) を読む。
- production の ZIP 入口は `fromGtfsZip` で、ZIP 展開後の各ファイルをテキスト化して `fromGtfs` へ渡す。UI の GTFS 読込はこの `fromGtfsZip` を呼び、例外時は既存どおり `loadFailed` + error message を alert する。
- `parseCsv` / `csvObjects` を使う GTFS 以外の入口は無かった。したがって影響範囲は GTFS 読み込みに限定される。

既存の作法は、不正な `stop_sequence` を trip_id と値つきで拒否する PR #22 の経路、ZIP 構造エラーの拒否、`importJSON` の `invalid timetable JSON` と同じく「理由つきの入力エラーで全体を拒否する」ものだった。全体拒否が既存作法と合わない証拠は出なかった。

## 修正内容

- `parseCsv` 内で物理行番号と引用符開始行を追跡し、EOF 到達時にまだ引用符内なら `unterminated quoted field starting at line N` を投げるようにした。
- `csvObjects` はこの例外を `GTFS feed has invalid CSV in <file>: unterminated quoted field starting at line N` に写像する。これにより、利用者にはファイル名・原因・開始行が出る。
- 8つの GTFS CSV ファイルすべてに同じ写像を適用した。
- 行単位の読み飛ばしや自動補修はしていない。正常な引用符の解析分岐は変えていない。

主な変更箇所:

- `index.html` `parseCsv` / `csvObjects` / `fromGtfs` の CSV 読み込み部
- `tests/test.js` GTFS CSV 回帰テスト

コミット:

- `ca8c98d test(import): cover GTFS CSV unterminated quotes`
- `095feea fix(import): reject unterminated GTFS CSV quotes`

## 修正後 probe

同じ入力を修正後に probe した結果:

| 入力 | 修正後 |
|---|---|
| 正常な基準フィード | 受理。4駅・4列車・2ダイヤ、報告なし（pristine と同じ） |
| `stops.txt` 先頭データ行で未閉じ | `GTFS feed has invalid CSV in stops.txt: unterminated quoted field starting at line 2` で拒否 |
| `stops.txt` 最終データ行で未閉じ | `GTFS feed has invalid CSV in stops.txt: unterminated quoted field starting at line 5` で拒否 |
| `trips.txt` 先頭データ行で未閉じ | `GTFS feed has invalid CSV in trips.txt: unterminated quoted field starting at line 2` で拒否 |
| `stop_times.txt` 中盤で未閉じ | `GTFS feed has invalid CSV in stop_times.txt: unterminated quoted field starting at line 6` で拒否 |
| `agency.txt` で未閉じ | `GTFS feed has invalid CSV in agency.txt: unterminated quoted field starting at line 2` で拒否 |

production 入口側も、malformed `stops.txt` を入れた ZIP を `fromGtfsZip` に渡す probe で次を確認した:

```text
fromGtfsZip malformed: thrown: GTFS feed has invalid CSV in stops.txt: unterminated quoted field starting at line 2
```

### 正常 CSV の不変確認

pristine と修正後の `parseCsv` 出力を JSON 化して完全一致を確認した入力:

- plain CSV
- 引用符内カンマ
- 引用符内改行
- `""` による二重引用符エスケープ
- 引用符つき前後空白
- 空の引用フィールド
- CRLF 入力

結果:

```text
plain: same
quotedCommaNewlineEscape: same
quotedWhitespace: same
emptyQuoted: same
crlf: same
normal-parse-compare: all same
```

さらに回帰テストとして、引用符内のカンマ・改行・二重引用符エスケープを含む `stops.txt` から駅名 `北,浜` / `改行を\n含む駅` / `quote "inside"` / `港南` が得られることを固定した。

## テスト件数の前後比較と負の確認

- pristine 基点 `2295355`: `317 passed, 0 failed` (exit 0)
- 追加した回帰テストを pristine production コードと組み合わせた負の確認: `318 passed, 4 failed` (exit 1)
  - 失敗した4件は `stops.txt` / `trips.txt` / `stop_times.txt` / `agency.txt` の未閉じ引用符拒否テスト。
  - 正常な引用符のテストは pristine でも通り、既存挙動を変えていないことを示す。
- 修正後: `322 passed, 0 failed`

テスト総数は 317 件から 322 件へ増え、減っていない。

## 選ばなかった案と理由

- **行単位で黙って読み飛ばす案**: 採らなかった。不正行以後の依存関係が分からず、駅・便・時刻の黙った欠落になり、P-13 系の「黙って壊れる」を再発させるため。
- **EOF で引用符を自動的に閉じる案**: 採らなかった。欠損した入力から存在しない行構造や駅名を推測して作り、黙ったデータ補修になるため。
- **報告だけ追加して受理を続ける案**: 採らなかった。行構造が壊れた後の rows は信頼できず、報告件数自体が誤りになる。既存の stop_sequence / ZIP / JSON 検証と同じく全体拒否が整合的だった。
- **CSV を全面 strict 化する案**: 採らなかった。閉じ引用符の後ろの余分な文字、列数不一致、引用符がフィールド途中に現れる入力など、今回の観察対象外の lenient 挙動まで製品判断なしに変えてしまうため。

## 暗黙の不変条件と境界

- 引用符内改行は正常な CSV として受理し続ける必要がある。したがって「引用符が行をまたいだ」だけでは不正と判定できず、今回検出できるのは EOF 到達時にまだ引用符内にいる場合である。
- 後続データ中に別の引用符がある入力では、字句上はそれが閉じ引用符としてペアになりうる。正常な複数行引用を壊さない限り、元の行で閉じ忘れたのか意図した複数行引用なのかを機械的に区別できない。
- 行番号は既存パーサーと同じく `\n` を基準に数える物理行。 lone `\r` を行末として扱う挙動は変えていない。
- 引用符がフィールド途中に現れる入力、閉じ引用符後の余分な文字、列数不一致といった既存の lenient 挙動は変えていない。

## 自己レビュー

- 触った範囲は `index.html` の GTFS CSV 解析・検証経路、`tests/test.js`、この `REPORT.md`、`LANE-CHECKPOINT.md` に限定した。
- README、version、依存定義、CI 定義、importJSON/fromOudia のバイト上限には触れていない。
- テストの assertion 削除、skip、mock による隠蔽はしていない。
- 正常な引用符の処理経路を変えず、EOF での未閉じ検出とエラー写像だけを追加した。
- 8ファイルすべてで同じエラー写像になることをコード上確認したが、回帰テストでは代表的な必須3ファイル (`stops`, `trips`, `stop_times`) と任意ファイル (`agency`) を固定した。

## 実際に実行して検証したこと

- pristine 基点での `node tests/test.js`: 317 passed, 0 failed。
- pristine production コード + 新規回帰テスト: 318 passed, 4 failed（負の確認）。
- 修正後 `npm test` / `node tests/test.js`: 322 passed, 0 failed。
- pristine/fixed の `parseCsv` 出力比較 probe: 正常系はすべて一致。
- malformed CSV をファイル位置別に変えた `fromGtfs` probe: すべて理由つき拒否。
- malformed `stops.txt` を含む ZIP の `fromGtfsZip` probe: 理由つき拒否。

## 未検証のこと

- 実在の大規模 GTFS フィードそのものは今回実行していない。検証はテスト用の合成フィードと production 入口の ZIP probe。
- ブラウザ/Electron の画面を手動操作して alert 文面を目視確認はしていない。ただし UI が呼ぶ `fromGtfsZip` の例外 message を probe で確認し、UI 側の catch/alert 経路はコードを確認した。

## ループへの還元

### 分類

P-13 系: 入力構造の破損を parser が黙って正規化し、下流の意味論が縮退・誤報する fail-open 解析欠陥。

### 再発点検

- 同じ `parseCsv` の他入口は無く、GTFS 以外への直接の再発は無い。
- OuDia は未閉じ構造を `OuDia structure error` で拒否し、importJSON は構造不正を `invalid timetable JSON` で拒否する経路が既にあった。少なくとも今回の「ファイル末尾まで黙って飲み込む」型は CSV 固有の穴だった。
- GTFS CSV には、列数不一致や引用符の途中出現など、別の lenient 挙動が残っている。これらは正常な複数行引用との互換性や実フィード寛容性に関わるため、製品判断なしに strict 化せず次の種に分ける。

### 次の種

- GTFS CSV の列数不一致（不足列の空欄化・余分列の切り捨て）が、どの入口でどれだけ黙った欠落を起こすかを実測する。
- フィールド途中の引用符・閉じ引用符後の余分な文字をどこまで strict にすべきか、実フィード互換性の証拠を集めて製品判断へ分ける。
