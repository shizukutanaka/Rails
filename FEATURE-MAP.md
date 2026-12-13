# Rails 機能地図

対象: `index.html` / `electron-main.cjs` / `tests/test.js`（2026-12-14 時点の `main`、コミット `14c8d9190e4b3e3d8a1a7e8b8227141f2ef661c6`）。
この地図の識別子は現行コード内で grep 確認したものだけを使う。UI の操作数は Electron 実機で再測定していないため「設計上の値」とし、コアロジックの件数・時刻・往復結果は Node.js での実測値とする。

## 1. 機能一覧

| 機能 | UI / CLI / API での到達方法 | 操作対象の識別子 | 備考 |
|---|---|---|---|
| デスクトップアプリ起動 | 配布アプリを起動。開発時は `npm start` | `createWindow`、`BrowserWindow`、`win.loadFile('index.html')` | Electron の `contextIsolation` / `nodeIntegration` / `sandbox` は `true` / `false` / `true`。画面遷移・リダイレクト・新規ウィンドウは拒否される。 |
| 初期データ表示 | アプリ起動直後（保存データがないとき） | `sampleData()`、`render()`、`view = 'edit'` | 保存データが無ければ架空の「青葉線」サンプルを表示。実測: 6駅・3種別・2ダイヤ・計11列車・検証問題0件。 |
| 自動保存・復元 | 編集画面の各入力を確定するたび自動保存 | `save()`、`LS_KEY = 'rails.timetable.v1'`、`storageWarn` | 保存失敗時は `storageSaveFailed`、保存データの読込失敗時は `storageLoadFailed` を表示。読込失敗時の元データは `rails.timetable.v1.backup` へ退避する設計。 |
| 言語切替 | ヘッダーの `EN` / `日本語` ボタン | `btnLang`、`I18N`、`t(k)` | 日本語と英語。選択は `rails.timetable.v1.lang` に保存される。 |
| JSON 書き出し | ヘッダーの「JSON保存」 | `btnSaveJson`、`exportJSON()`、`download()` | ファイル名は `(路線名または timetable).json`。 pretty-print した JSON。 |
| JSON 読み込み | ヘッダーの「JSON読込」→ファイル選択 | `btnLoadJson`、`fileJson`、`importJSON()` | 受け付ける input の `accept` は `.json,application/json`。不正な構造は `invalid timetable JSON`。文字列でない名前類は空文字、色が `#rrggbb` でなければ `#000000`、不正な方向は `down` に正規化。 |
| OuDia 書き出し | ヘッダーの「OuDia書出」 | `btnExportOud`、`toOudia()` | ファイル名は `(路線名または timetable).oud`。`FileType=OuDia.1.02`、UTF-8。改行を含む路線名・駅名・種別名・ダイヤ名・列車番号・列車名・備考は注入防止のため拒否。 |
| OuDia 読み込み | ヘッダーの「OuDia読込」→ファイル選択 | `btnImportOud`、`fileOud`、`fromOudia()`、`decodeOudiaBytes()` | input の `accept` は `.oud,.oud2,.txt`。Shift_JIS / UTF-8 を判定して読む。`Rosen` / `Eki` / `Ressyasyubetsu` / `Dia` / `Kudari` / `Nobori` / `Ressya` / `EkiJikoku` を解釈。 |
| GTFS 読み込み | ヘッダーの「GTFS読込」→ ZIP 選択 | `btnImportGtfs`、`fileGtfs`、`fromGtfsZip()`、`fromGtfs()` | input の `accept` は `.zip,application/zip`。読むのは `stops.txt` / `routes.txt` / `trips.txt` / `stop_times.txt` / `calendar.txt` / `calendar_dates.txt` / `agency.txt` / `frequencies.txt`。便数が最も多い1路線だけを取り込み、捨てた要素は `report.items` と alert で件数・理由を示す。 |
| GTFS 書き出し | ヘッダーの「GTFS書出」 | `btnExportGtfs`、`toGtfsZip()`、`toGtfs()`、`zipStore()` | ファイル名は `(路線名または timetable)-gtfs.zip`。無圧縮 ZIP に `agency.txt` / `stops.txt` / `routes.txt` / `calendar.txt` / `trips.txt` / `stop_times.txt` を入れる。表現できない要素は `report.items` と alert で示す。 |
| サンプルへ戻す | ヘッダーの「サンプル」→確認 | `btnSample`、`sampleData()` | 現在のデータ破棄の確認後、青葉線サンプルに置き換える。 |
| 新規データ | ヘッダーの「新規」→確認 | `btnNew`、`emptyData()` | 初期値は空の路線名、駅1・駅2、種別「普通」、ダイヤ「平日」、列車0本。 |
| 路線名・ダイヤ編集 | 「編集」タブ上部 | `lineName`、`diaSel`、`diaName`、`btnAddDia`、`btnDelDia` | ダイヤ追加は「ダイヤN」。削除はダイヤが2件以上のときだけ確認付きで実行。 |
| 駅の編集 | 「編集」タブ左パネル「駅」 | `btnAddStation`、`.st-name`、`.st-up`、`.st-down`、`.st-del`、`insertStation()`、`removeStation()`、`moveStation()` | 駅の追加・改名・上下移動・削除。全列車の `stops` を同じ index 操作に追随させる。駅は2件未満にできない。 |
| 列車種別の編集 | 「編集」タブ左パネル「列車種別」 | `btnAddType`、`.ty-name`、`.ty-abbr`、`.ty-color`、`.ty-del` | 名前・略称・色を編集。種別は1件未満にできない。削除した種別を使う列車は先頭種別へ付け替え、後続の `typeIndex` を詰める。 |
| 列車の追加・属性編集・削除 | 「編集」タブ右側グリッド上部と列ヘッダ | `btnAddTrainDown`、`btnAddTrainUp`、`.tr-number`、`.tr-type`、`.tr-dir`、`.tr-name`、`.tr-del`、`newTrain()` | 下り / 上りを個別に追加。列車番号・種別・方向・列車名を編集。削除は確認付き。列車の `note` は OuDia / GTFS / JSON にはあるが、編集UIの入力欄は見つかっていない。 |
| 駅ごとの状態・着発時刻編集 | 「編集」タブの列車グリッド各セル | `.cell-state`、`.cell-arr`、`.cell-dep`、`parseTime()`、`formatTime()` | 状態は `STOP.NONE=0`（未設定）、`STOP.STOP=1`（停車）、`STOP.PASS=2`（通過）、`STOP.SKIP=3`（経由なし）。不正時刻は `.invalid` になり保存しない。未設定セルへ有効な時刻を入れると状態を自動で停車にする。 |
| パターンダイヤ複製 | 「編集」タブで列車選択後、間隔・本数を入れて「複製」 | `repTrain`、`repInterval`、`repCount`、`btnRepeat`、`repeatTrain()` | 既定値は 10分間隔・5本。UI 側の入力制限は整数で間隔1〜1439分、本数1〜200本。27:59 を超える複製は作らず `overflow` 件数を alert する。複製列車の番号は空欄。 |
| 列車時刻表 | 「列車時刻表」タブ | `data-view="train"`、`diaSel2`、`trainSel`、`destination()` | 選択ダイヤ・選択列車を運行順に表示。停車は時刻、通過は `レ`、経由なしは `‥`、未設定は `―`。同名列車は先頭に連番を付けて区別。 |
| 駅時刻表 | 「駅時刻表」タブ | `data-view="station"`、`diaSel3`、`stSel`、`dirSel`、`stationDepartures()` | 選択ダイヤ・駅・方向の発車を時帯ごとに分単位・種別色・行先つきで表示。終着駅に発時刻だけ残っていても、後続駅へ運行が無ければ載せない。 |
| ダイヤグラム | 「ダイヤグラム」タブ | `data-view="diagram"`、`diaSel4`、`diagramWrap`、`trainSegments()`、`diagramTimeRange()` | SVG。横軸は3:00〜27:59。種別色の線分、停車駅に点、列車番号ラベル。経由なしで線分を切り、時刻のない駅は点を打たず線をつなぐ。 |
| 検証 | 「検証」タブ。問題件数はタブのバッジにも出る | `data-view="check"`、`validate()`、`ISSUE_TEXT` | エラー: `arr-after-dep`、`time-regression`。警告: `stop-no-time`、`unset-with-time`、`skip-with-time`、`arr-only`、`dep-only`、`first-arr-only`、`last-dep-only`。重複名はダイヤ index・列車 index・駅 index で区別する。 |

### 検証コード索引

| code | level | 意味 |
|---|---|---|
| `arr-after-dep` | error | 同じ駅で着時刻が発時刻より後 |
| `time-regression` | error | 運行順に見た時刻が前の時刻より戻る |
| `stop-no-time` | warning | 停車なのに着発とも未入力 |
| `unset-with-time` | warning | 未設定なのに時刻が入っている |
| `skip-with-time` | warning | 経由なしなのに時刻が入っている |
| `arr-only` | warning | 途中駅で着時刻のみ |
| `dep-only` | warning | 途中駅で発時刻のみ |
| `first-arr-only` | warning | 運行開始駅で着時刻のみ |
| `last-dep-only` | warning | 運行終了駅で発時刻のみ |

### GTFS 報告コード索引

読込 `report.items` の code: `routes-skipped`（取り込まなかった路線）、`trips-frequency`（発車間隔ベースの便）、`trips-no-times`（停車を取り込めなかった便）、`stops-unplaced`（駅の並びに置けなかった停車）、`stops-merged`（同名駅へ統合）、`times-dropped`（範囲外・不正な時刻）、`times-seconds-rounded`（秒を分へ丸めた時刻）、`times-missing`（時刻のない停車）、`directions-corrected`（停車順から方向を判定し直した便）、`calendar-exceptions`（反映しない特定日情報）、`services-merged`（同じ曜日パターンへ統合した運行区分）。

書出し `report.items` の code: `types-not-exported`（種別をそのまま表現できない）、`train-names-not-exported`（列車名を表現できない）、`diagram-names-not-exported`（ダイヤ名が曜日パターンで表せない）、`diagrams-merged`（同じ曜日パターンのダイヤ）、`diagrams-no-trains`（列車のないダイヤ）、`stations-duplicate-names`（同名駅）、`stations-unserved`（停車・通過する列車のない駅）、`trains-no-stops`（停車・通過のない列車）、`stops-state-changed`（再読込で状態が変わる停車）、`pass-arrival-dropped`（通過駅の着時刻）。

## 2. 核の流れ

操作数の数え方: アプリ起動を1、タブやボタンのクリック1回を1、1つの入力欄への文字入力を1、`change` イベントを起こす入力確定（通常は blur）を1と数える。Electron 実機では未検証なので、操作数はいずれも現行コードから数えた設計上の値である。

### A. 最初の成功: 起動してサンプル「青葉線」を表示する

| 手順 | 操作 | 識別子 | 操作数 |
|---|---|---|---:|
| 1 | アプリを起動する | `createWindow`、`win.loadFile('index.html')` | 1 |
| 2 | 操作不要。保存データが無ければサンプルデータが読み込まれ、「編集」タブが描画される | `sampleData()`、`view = 'edit'`、`render()` | 0 |
| 合計 | 起動だけで青葉線サンプルが表示される設計 | — | **1（設計上の値・実機未検証）** |

実測済みのコアデータ: `sampleData()` は `lineName: 青葉線`、6駅、3種別、2ダイヤ（平日8本・土休日3本、計11本）、`validate()` 0件。サンプル内の最早時刻は6:00、最遅時刻は24:26。

### B. 最初の編集成功: 既存列車の発車時刻を変えて列車時刻表で確認する

| 手順 | 操作 | 識別子 | 操作数 |
|---|---|---|---:|
| 1 | アプリを起動する。サンプルの「編集」タブが初期表示される | `renderEdit()` | 1 |
| 2 | 平日・下り101の青葉駅「発」欄をクリックする | `.cell-dep`（1列目・1行目の生成DOM） | 1 |
| 3 | `5:55` と入力する | `parseTime()` | 1 |
| 4 | 入力を確定する。正規化されて `5:55` のまま保存される | `save()`、`formatTime()` | 1 |
| 5 | 「列車時刻表」タブを開き、先頭列車（既定は1本目）の青葉駅発車を確認する | `data-view="train"`、`trainSel`、`diaSel2` | 1 |
| 合計 | 既存列車の時刻変更を時刻表で確認 | — | **5（設計上の値・実機未検証）** |

### C. コアロジックで実測した往復

| 流れ | 実測結果 |
|---|---|
| JSON: `importJSON(exportJSON(sampleData()))` | 元データと完全一致 |
| OuDia: `fromOudia(toOudia(sampleData()))` | 往復後の `validate()` は0件。テストでは正規化データの一致も確認済み |
| GTFS: `fromGtfsZip(toGtfsZip(sampleData()).bytes)` | 6駅・11列車・2ダイヤで再読込でき、`report.items` は空、`validate()` は0件 |

## 3. 上限と定数

| 対象 | 値 | 実効値・条件 |
|---|---:|---|
| 時刻の1日 | 3:00〜27:59 | 内部では0:00からの分で `180`〜`1679`。0:00〜2:59 は24:00〜26:59に読み替える。28:00以降、分60以上、形式外は不正。 |
| 駅数（読込） | 1000 | `MAX_STATIONS`。1001件は拒否、1000件は受理されることがテスト済み。 |
| 列車種別数（読込） | 100 | `MAX_TYPES`。101件は拒否されることがテスト済み。 |
| ダイヤ数（読込） | 100 | `MAX_DIAGRAMS`。101件は拒否されることがテスト済み。 |
| 1ダイヤの列車数（読込） | 5000 | `MAX_TRAINS_PER_DIAGRAM`。5001本は拒否、5000本は受理されることがテスト済み。 |
| 編集画面での件数上限 | 未確認 | 駅・種別・ダイヤ・列車の追加ボタンには上記と別の明示上限は見つかっていない。読込上限と編集上限は同じとは限らない。 |
| パターンダイヤ複製 | 間隔1〜1439分、本数1〜200本 | UI 入力は整数のみ。既定は10分・5本。複製後の時刻が27:59を超える列車は作らない。実測: 平日101を10分間隔5本で複製すると5本作成・overflow 0、先発は6:10・最後は6:50。10分間隔200本では129本作成・overflow 71、最後は27:30。 |
| GTFS ZIP エントリ数 | 2000 | `GTFS_LIMITS.entries`。超過は `too many entries in ZIP`。 |
| GTFS ZIP 内の対象1ファイル | 32 MiB | `GTFS_LIMITS.fileBytes = 32 * 1024 * 1024`。`GTFS_WANTED` にあるファイルの展開後サイズで判定。 |
| GTFS ZIP 内の対象ファイル合計 | 64 MiB | `GTFS_LIMITS.totalBytes = 64 * 1024 * 1024`。`GTFS_WANTED` にあるファイルの展開後サイズ合計。 |
| GTFS ZIP 形式 | stored / deflate | 圧縮方式0（stored）と8（deflate）のみ。ZIP64 と暗号化エントリは未対応で拒否。 |
| GTFS 読込対象時刻 | 3:00〜27:59 | `HH:MM[:SS]`。秒ありは分へ丸め、30秒以上は切り上げ。範囲外・形式不正は `times-dropped`。 |
| ダイヤグラム表示範囲 | 3:00〜27:59 | `diagramTimeRange()` の `{start: 180, end: 1679}`。描画定数は `left=64`、`top=28`、`pxPerMin=1.1`、`rowH=52`。 |
| GTFS 書出しカレンダー期間 | 2026-01-01〜2026-12-31 | `calendar.txt` に固定値 `20260101` / `20261231` で書く。timezone は `Asia/Tokyo`、agency_lang は `ja`。 |
| localStorage | `rails.timetable.v1` など | 本体は `rails.timetable.v1`、言語は `rails.timetable.v1.lang`、破損時退避は `rails.timetable.v1.backup`。容量上限はブラウザ / Electron 依存で未確認。 |
| サンプルデータ | 6駅・3種別・2ダイヤ・11列車 | 実測値。平日8本、土休日3本。`validate()` は0件。 |
| GTFS 書出しファイル数 | 6ファイル | `agency.txt`、`stops.txt`、`routes.txt`、`calendar.txt`、`trips.txt`、`stop_times.txt`。サンプルの ZIP 実測サイズは3113 bytes。ファイルサイズは内容依存のため固定値ではない。 |

## 4. 確かめ方

### テスト全走

```sh
node tests/test.js
```

CI と同じ inline script の構文確認:

```sh
node -e "
const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
if (!scripts.length) { console.error('no inline script found'); process.exit(1); }
scripts.forEach((s, i) => { new Function(s); });
console.log(scripts.length + ' inline script(s) parsed OK');
"
```

### コアロジックの実測値を再確認する

```sh
node <<'NODE'
const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const core = html.slice(html.indexOf('/* ==RAILS-CORE-BEGIN== */'), html.indexOf('/* ==RAILS-CORE-END== */'));
const C = new Function(core + '\nreturn RailsCore;')();
const sample = C.sampleData();
const times = sample.diagrams.flatMap(d => d.trains).flatMap(t => t.stops).flatMap(s => [s.arr, s.dep]).filter(v => v != null);
const gtfs = C.toGtfsZip(sample);
const back = C.fromGtfsZip(gtfs.bytes);
console.log({
  stations: sample.stations.length,
  types: sample.types.length,
  diagrams: sample.diagrams.length,
  trainsByDiagram: sample.diagrams.map(d => d.trains.length),
  validationIssues: C.validate(sample).length,
  minTime: C.formatTime(Math.min(...times)),
  maxTime: C.formatTime(Math.max(...times)),
  gtfsFiles: Object.keys(gtfs.files),
  gtfsZipBytes: gtfs.bytes.length,
  gtfsReimport: {
    stations: back.data.stations.length,
    trains: back.report.trainCount,
    diagrams: back.report.diagramCount,
    reportItems: back.report.items.length,
    validationIssues: C.validate(back.data).length
  },
  jsonRoundTrip: JSON.stringify(C.importJSON(C.exportJSON(sample))) === JSON.stringify(sample)
});
NODE
```

### UI 識別子を再確認する

```sh
grep -nE 'btnSaveJson|btnLoadJson|btnExportOud|btnImportOud|btnImportGtfs|btnExportGtfs|btnSample|btnNew|btnLang|fileJson|fileOud|fileGtfs|storageWarn|data-view="(edit|train|station|diagram|check)"' index.html
grep -nE 'lineName|diaSel|diaName|btnAddDia|btnDelDia|btnAddStation|btnAddType|btnAddTrainDown|btnAddTrainUp|repTrain|repInterval|repCount|btnRepeat' index.html
grep -nE 'st-name|st-up|st-down|st-del|ty-name|ty-abbr|ty-color|ty-del|tr-number|tr-type|tr-dir|tr-name|tr-del|cell-state|cell-arr|cell-dep' index.html
grep -nE 'diaSel2|trainSel|diaSel3|stSel|dirSel|diaSel4|diagramWrap|sampleData|repeatTrain|validate|stationDepartures|trainSegments|diagramTimeRange|toOudia|fromOudia|fromGtfsZip|toGtfsZip|exportJSON|importJSON|GTFS_LIMITS|MAX_STATIONS' index.html
```

### UI 操作数を再測定する

1. `npm ci` の後に `npm start` で Electron を起動する。
2. 上の「核の流れ A」について、起動後に追加操作なしで青葉線サンプルが見えるかを確認し、起動を1操作として数え直す。
3. 上の「核の流れ B」について、クリック・文字入力・確定・タブ切替をこの地図の定義どおり数え直す。
4. 自動保存はDevToolsで `localStorage.getItem('rails.timetable.v1')` を確認する。

このレーンでは Electron 実機起動と画面操作の再測定は行っていない。操作数は設計上の値であり、実測が必要なら上記手順で更新すること。
