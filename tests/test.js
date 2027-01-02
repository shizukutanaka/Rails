'use strict';
/* Rails コアロジックのテスト。index.html 内のコア部を取り出して実行する。
 * 実行: node tests/test.js */
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const begin = html.indexOf('/* ==RAILS-CORE-BEGIN== */');
const end = html.indexOf('/* ==RAILS-CORE-END== */');
if (begin < 0 || end < 0) { console.error('core markers not found in index.html'); process.exit(1); }
const coreCode = html.slice(begin, end);
const RailsCore = new Function(coreCode + '\nreturn RailsCore;')();
const C = RailsCore;
const STOP = C.STOP;

let passed = 0, failed = 0;
function ok(cond, label) {
  if (cond) { passed++; }
  else { failed++; console.error('FAIL: ' + label); }
}
function eq(actual, expected, label) {
  ok(actual === expected, label + ' (expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual) + ')');
}
function deepEq(actual, expected, label) {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  ok(a === b, label + (a === b ? '' : '\n  expected: ' + b + '\n  got:      ' + a));
}

// ---- 時刻 ----
eq(C.parseTime('9:05'), 545, 'parseTime 9:05');
eq(C.parseTime('905'), 545, 'parseTime 905');
eq(C.parseTime('0905'), 545, 'parseTime 0905');
eq(C.parseTime('25:30'), 1530, 'parseTime 25:30');
eq(C.parseTime('1:30'), 1530, 'parseTime 1:30 は 25:30 に読み替え');
eq(C.parseTime('0:00'), 1440, 'parseTime 0:00 は 24:00');
eq(C.parseTime('3:00'), 180, 'parseTime 3:00');
eq(C.parseTime('27:59'), 1679, 'parseTime 27:59');
eq(C.parseTime('28:00'), null, 'parseTime 28:00 は不正');
eq(C.parseTime('9:60'), null, 'parseTime 9:60 は不正');
eq(C.parseTime('abc'), null, 'parseTime abc は不正');
eq(C.parseTime(''), null, 'parseTime 空は null');
eq(C.formatTime(545), '9:05', 'formatTime 545');
eq(C.formatTime(1530), '25:30', 'formatTime 1530');
eq(C.formatTime(null), '', 'formatTime null');
eq(C.parseOudTime('533'), 333, 'parseOudTime 533');
eq(C.parseOudTime('2505'), 1505, 'parseOudTime 2505');
eq(C.formatOudTime(1505), '2505', 'formatOudTime 1505');
eq(C.formatOudTime(333), '533', 'formatOudTime 333');

// ---- 色 ----
eq(C.colorToOud('#e60012'), '001200E6', 'colorToOud は 00BBGGRR');
eq(C.colorFromOud('001200E6'), '#e60012', 'colorFromOud');
eq(C.colorFromOud('00FF0000'), '#0000ff', 'colorFromOud 青');

// ---- サンプルデータ ----
const sample = C.sampleData();
eq(sample.stations.length, 6, 'サンプルは6駅');
eq(sample.diagrams.length, 2, 'サンプルは2ダイヤ');
deepEq(C.validate(sample), [], 'サンプルは検証エラー・警告ゼロ');
eq(C.destination(sample, sample.diagrams[0].trains[0]), '浜辺', '下り列車の行先は浜辺');
eq(C.destination(sample, sample.diagrams[0].trains[5]), '青葉', '上り列車の行先は青葉');

// ---- 駅時刻表 ----
const deps = C.stationDepartures(sample, 0, 0, 'down');
deepEq(deps.map(d => d.time), [360, 370, 380, 390, 1438], '青葉・下りの発車時刻一覧 (時刻順)');
ok(deps.every(d => d.dest === '浜辺'), '青葉・下りの行先は全て浜辺');
const depsUp = C.stationDepartures(sample, 0, 5, 'up');
deepEq(depsUp.map(d => d.time), [365, 375, 400], '浜辺・上りの発車時刻一覧');
const ghostDown = C.sampleData();
ghostDown.diagrams[0].trains[0].stops[5].dep = 388; // 終着・浜辺に発時刻だけ残った形
deepEq(C.stationDepartures(ghostDown, 0, 5, 'down').map(d => d.train.number), [], '終着駅に発時刻が残っていても下り駅時刻表に載せない');
ok(C.stationDepartures(ghostDown, 0, 0, 'down').some(d => d.train.number === '101'), '終着駅の余分な発時刻で始発駅の発車が消えない');
const ghostUp = C.sampleData();
ghostUp.diagrams[0].trains[5].stops[0].dep = 394; // 上りの終着・青葉に発時刻だけ残った形
deepEq(C.stationDepartures(ghostUp, 0, 0, 'up').map(d => d.train.number), [], '終着駅に発時刻が残っていても上り駅時刻表に載せない');
ok(C.stationDepartures(ghostUp, 0, 5, 'up').some(d => d.train.number === '102'), '終着駅の余分な発時刻で上り始発駅の発車が消えない');

// ---- ダイヤグラム線分 ----
const segs = C.trainSegments(sample.diagrams[0].trains[2], 6); // 下り特急
eq(segs.length, 1, '特急は1線分');
eq(segs[0].length, 7, '特急の点は7つ (高原で着・発2点)');
eq(segs[0][0].x, 390, '特急の始点時刻');
const diagramRange = C.diagramTimeRange();
deepEq(diagramRange, { start: 180, end: 1679 }, 'ダイヤグラムの表示範囲は 3:00-27:59');
const lateTrain = Object.assign(C.newTrain(3), {
  direction: 'down',
  stops: [
    { s: STOP.STOP, arr: null, dep: 1630 },
    { s: STOP.STOP, arr: 1645, dep: 1646 },
    { s: STOP.STOP, arr: 1679, dep: null }
  ]
});
const lateSegs = C.trainSegments(lateTrain, 3);
eq(lateSegs.length, 1, '27時台の列車は1線分');
ok(lateSegs[0].every(p => p.x >= diagramRange.start && p.x <= diagramRange.end),
  '27時台の列車線分はダイヤグラムの表示範囲内');

// ---- 駅の挿入/削除/移動 ----
const d2 = C.sampleData();
C.insertStation(d2, 2, '新駅');
eq(d2.stations.length, 7, '挿入で7駅');
eq(d2.diagrams[0].trains[0].stops.length, 7, '挿入で stops も7件');
eq(d2.diagrams[0].trains[0].stops[3].arr, 369, '挿入で川向の時刻が index 3 にずれる');
eq(d2.diagrams[0].trains[0].stops[2].s, STOP.NONE, '挿入された駅は未設定');
C.removeStation(d2, 2);
eq(d2.stations.length, 6, '削除で6駅に戻る');
eq(d2.diagrams[0].trains[0].stops[2].arr, 369, '削除で時刻が index 2 に戻る');
C.moveStation(d2, 0, 1);
eq(d2.stations[0].name, '新町', '移動で駅順が入れ替わる');
eq(d2.diagrams[0].trains[0].stops[0].arr, 364, '移動で stops も入れ替わる');

// ---- 検証の検出 ----
function miniData(stopsList) {
  return {
    lineName: '検証線',
    stations: [{ name: 'A' }, { name: 'B' }, { name: 'C' }],
    types: [{ name: '普通', abbr: '普', color: '#000000' }],
    diagrams: [{ name: '平日', trains: [Object.assign(C.newTrain(3), { number: '1', stops: stopsList })] }]
  };
}
function S(s, arr, dep) { return { s, arr, dep }; }
let iss = C.validate(miniData([S(1, null, 600), S(1, 610, 605), S(1, 620, null)]));
ok(iss.some(i => i.code === 'arr-after-dep' && i.level === 'error'), '着>発 を検出');
iss = C.validate(miniData([S(1, null, 600), S(1, 590, 595), S(1, 620, null)]));
ok(iss.some(i => i.code === 'time-regression' && i.level === 'error'), '時刻の逆行を検出');
iss = C.validate(miniData([S(1, null, 600), S(1, null, 610), S(1, 620, null)]));
ok(iss.some(i => i.code === 'dep-only'), '途中駅の発のみを検出');
iss = C.validate(miniData([S(1, null, 600), S(1, 610, null), S(1, 620, null)]));
ok(iss.some(i => i.code === 'arr-only'), '途中駅の着のみを検出');
iss = C.validate(miniData([S(1, null, 600), S(1, null, null), S(1, 620, null)]));
ok(iss.some(i => i.code === 'stop-no-time'), '停車・時刻なしを検出');
iss = C.validate(miniData([S(1, null, 600), S(0, 610, 612), S(1, 620, null)]));
ok(iss.some(i => i.code === 'unset-with-time'), '未設定・時刻ありを検出');
iss = C.validate(miniData([S(1, null, 600), S(3, 610, null), S(1, 620, null)]));
ok(iss.some(i => i.code === 'skip-with-time'), '経由なし・時刻ありを検出');
iss = C.validate(miniData([S(1, null, 600), S(2, null, 610), S(1, 620, null)]));
deepEq(iss, [], '正常な通過列車は問題なし');

iss = C.validate(miniData([S(1, 600, null), S(1, 610, 612), S(1, 620, null)]));
ok(iss.some(i => i.code === 'first-arr-only' && i.level === 'warning'), '運行開始駅が着のみで後続へ進む列車を検出');
iss = C.validate(miniData([S(1, null, 600), S(1, 610, 612), S(1, null, 620)]));
ok(iss.some(i => i.code === 'last-dep-only' && i.level === 'warning'), '運行終了駅が発のみで前続から来る列車を検出');
const upPartial = miniData([S(1, 620, null), S(1, 610, 612), S(1, 600, null)]);
upPartial.diagrams[0].trains[0].direction = 'up';
iss = C.validate(upPartial);
ok(iss.some(i => i.code === 'first-arr-only' && i.station === 'C'), '上りでも運行開始駅が着のみなら検出');
upPartial.diagrams[0].trains[0].stops = [S(1, null, 620), S(1, 610, 612), S(1, null, 600)];
iss = C.validate(upPartial);
ok(iss.some(i => i.code === 'last-dep-only' && i.station === 'A'), '上りでも運行終了駅が発のみなら検出');

// 同じ列車番号と同じ駅名が重複していても、検証結果が位置情報で区別できること
const dupIds = {
  lineName: '重複線',
  stations: [{ name: 'A' }, { name: 'A' }, { name: 'C' }],
  types: [{ name: '普通', abbr: '普', color: '#000000' }],
  diagrams: [{ name: '平日', trains: [
    Object.assign(C.newTrain(3), { number: '101', stops: [S(1, null, 600), S(1, 612, 610), S(1, 620, null)] }),
    Object.assign(C.newTrain(3), { number: '101', stops: [S(1, null, 630), S(1, 642, 640), S(1, 650, null)] })
  ] }]
};
const dupIssues = C.validate(dupIds).filter(i => i.code === 'arr-after-dep');
eq(dupIssues.length, 2, '重複識別子データでは2件の着>発を検出');
deepEq(dupIssues.map(i => [i.diagramIndex, i.trainIndex, i.stationIndex]), [[0, 0, 1], [0, 1, 1]],
  '重複識別子でも検証結果が列車・駅の位置を保持');
eq(dupIssues[0].train, dupIssues[1].train, '重複列車の表示ラベル自体は同じまま (位置情報で区別する)');
eq(dupIssues[0].station, dupIssues[1].station, '重複駅の表示ラベル自体は同じまま (位置情報で区別する)');

// ---- JSON 往復 ----
deepEq(C.importJSON(C.exportJSON(sample)), sample, 'JSON 往復で一致');

// ---- OuDia 往復 ----
function normalize(data) {
  return {
    lineName: data.lineName,
    stations: data.stations.map(s => s.name),
    types: data.types.map(t => [t.name, t.abbr, t.color]),
    diagrams: data.diagrams.map(d => ({
      name: d.name,
      trains: d.trains.map(tr => [tr.number, tr.name, tr.typeIndex, tr.direction, tr.note,
        tr.stops.map(s => [s.s, s.arr, s.dep])])
        .sort((a, b) => (a[3] + a[0]).localeCompare(b[3] + b[0]))
    }))
  };
}
const oudText = C.toOudia(sample);
ok(oudText.startsWith('FileType=OuDia.1.02'), 'OuDia 先頭は FileType');
ok(oudText.includes('EkiJikoku=1;600,'), '始発は発時刻のみ単記 (1;600)');
ok(oudText.includes('1;2426/'), '終着は着時刻+スラッシュ (24:26 -> 1;2426/)');
deepEq(normalize(C.fromOudia(oudText)), normalize(sample), 'OuDia 往復で一致');

// 改行を含む名前は OuDia の行構造を壊し、再読み込み時に駅や列車を注入できるため書き出さない
const injectedStation = JSON.parse(JSON.stringify(sample));
injectedStation.stations[0].name = '青葉\r\n.\r\nEki.\r\nEkimei=注入駅\r\n.';
let oudInjectionError = null;
try { C.toOudia(injectedStation); } catch (e) { oudInjectionError = e; }
ok(oudInjectionError instanceof Error && /line break/.test(oudInjectionError.message),
  'OuDia書出: 改行を含む駅名は理由つきで拒否');

// ---- 実在形式に近い .oud 断片のパース ----
const snippet = [
  'FileType=OuDia.1.02',
  'Rosen.',
  'Rosenmei=テスト線',
  'Eki.', 'Ekimei=甲', 'Ekijikokukeisiki=Jikokukeisiki_Hatsu', 'Ekikibo=Ekikibo_Ippan', '.',
  'Eki.', 'Ekimei=乙', 'Ekijikokukeisiki=Jikokukeisiki_Hatsuchaku', 'Ekikibo=Ekikibo_Ippan', '.',
  'Eki.', 'Ekimei=丙', 'Ekijikokukeisiki=Jikokukeisiki_Hatsu', 'Ekikibo=Ekikibo_Ippan', '.',
  'Ressyasyubetsu.', 'Syubetsumei=普通', 'Ryakusyou=普', 'JikokuhyouMojiColor=00FF0000',
  'JikokuhyouFontIndex=0', 'DiagramSenColor=00FF0000', 'DiagramSenStyle=SenStyle_Jissen', '.',
  'Dia.', 'DiaName=平日',
  'Kudari.', 'Ressya.', 'Houkou=Kudari', 'Syubetsu=0', 'Ressyabangou=101M',
  'EkiJikoku=1;533,2;540,1;548/', '.', '.',
  'Nobori.', 'Ressya.', 'Houkou=Nobori', 'Syubetsu=0', 'Ressyabangou=102M',
  'EkiJikoku=1;600,1;610/612,1;620/', '.', '.',
  '.', '.',
  'FileTypeAppComment=OuDia Ver. 1.02.05'
].join('\r\n');
const parsed = C.fromOudia(snippet);
eq(parsed.lineName, 'テスト線', '断片: 路線名');
deepEq(parsed.stations.map(s => s.name), ['甲', '乙', '丙'], '断片: 駅名');
eq(parsed.types[0].color, '#0000ff', '断片: 色は 00BBGGRR から変換');
const down = parsed.diagrams[0].trains.find(t => t.direction === 'down');
eq(down.number, '101M', '断片: 列車番号');
deepEq(down.stops[0], { s: 1, arr: null, dep: 333 }, '断片: 始発は発のみ (1;533)');
deepEq(down.stops[1], { s: 2, arr: null, dep: 340 }, '断片: 通過 (2;540)');
deepEq(down.stops[2], { s: 1, arr: 348, dep: null }, '断片: 終着は着のみ (1;548/)');
const up = parsed.diagrams[0].trains.find(t => t.direction === 'up');
deepEq(up.stops[2], { s: 1, arr: null, dep: 360 }, '断片: 上りは運行順 (丙が始発)');
deepEq(up.stops[1], { s: 1, arr: 370, dep: 372 }, '断片: 上りの中間駅は着/発 (1;610/612)');
deepEq(up.stops[0], { s: 1, arr: 380, dep: null }, '断片: 上りの終着は甲');

// 末尾省略 (経由なし) の扱い
const snippet2 = snippet.replace('EkiJikoku=1;600,1;610/612,1;620/', 'EkiJikoku=1;600');
const parsed2 = C.fromOudia(snippet2);
const up2 = parsed2.diagrams[0].trains.find(t => t.direction === 'up');
eq(up2.stops[1].s, STOP.SKIP, '末尾省略された駅は経由なし');
eq(up2.stops[0].s, STOP.SKIP, '末尾省略された駅は経由なし (2)');

function expectOudiaStructureError(text, label) {
  let err = null;
  try { C.fromOudia(text); } catch (e) { err = e; }
  ok(err instanceof Error && /OuDia structure/.test(err.message),
    label + (err ? ' (got: ' + err.message + ')' : ' (受理されてしまった)'));
}
const truncatedRessya = snippet.split('EkiJikoku=1;533')[0] + 'EkiJikoku=1;533';
expectOudiaStructureError(truncatedRessya, 'OuDia読込: 列車の途中で切れたファイルは拒否');
const missingStationDot = snippet.replace(
  'Ekijikokukeisiki=Jikokukeisiki_Hatsu\r\nEkikibo=Ekikibo_Ippan\r\n.\r\nEki.',
  'Ekijikokukeisiki=Jikokukeisiki_Hatsu\r\nEkikibo=Ekikibo_Ippan\r\nEki.'
);
expectOudiaStructureError(missingStationDot, 'OuDia読込: 駅の閉じドット欠落は拒否');
expectOudiaStructureError(snippet.replace('FileTypeAppComment=OuDia Ver. 1.02.05', '.\r\nFileTypeAppComment=OuDia Ver. 1.02.05'),
  'OuDia読込: 余分な閉じドットは拒否');

function snippetWithTime(timeSpec) {
  return snippet.replace('EkiJikoku=1;533,2;540,1;548/', 'EkiJikoku=1;533,' + timeSpec + ',1;548/');
}
function expectOudiaTimeError(text, label) {
  let err = null;
  try { C.fromOudia(text); } catch (e) { err = e; }
  ok(err instanceof Error && /OuDia time error/.test(err.message),
    label + (err ? ' (got: ' + err.message + ')' : ' (受理されてしまった)'));
}
expectOudiaTimeError(snippetWithTime('2;2800'), 'OuDia読込: 28:00 の通過時刻は黙って捨てず拒否');
expectOudiaTimeError(snippetWithTime('2;960'), 'OuDia読込: 分が 60 の時刻は黙って捨てず拒否');
expectOudiaTimeError(snippetWithTime('2;abc'), 'OuDia読込: 数値でない時刻は黙って捨てず拒否');
expectOudiaTimeError(snippetWithTime('1;610/abc'), 'OuDia読込: 発時刻が不正なら黙って捨てず拒否');
const lateNight = C.fromOudia(snippetWithTime('2;2500'));
eq(lateNight.diagrams[0].trains[0].stops[1].dep, 1500, 'OuDia読込: 深夜の 2500 表記は 25:00 として保持');
const lastMinute = C.fromOudia(snippetWithTime('2;2759'));
eq(lastMinute.diagrams[0].trains[0].stops[1].dep, 1679, 'OuDia読込: 境界値 2759 は保持');


// ---- OuDia のバイト列デコード ----
function bytesFromHex(hex) {
  return new Uint8Array(hex.match(/../g).map(function (x) { return parseInt(x, 16); }));
}
function concatBytes(parts) {
  let len = 0;
  parts.forEach(function (p) { len += p.length; });
  const out = new Uint8Array(len);
  let pos = 0;
  parts.forEach(function (p) { out.set(p, pos); pos += p.length; });
  return out;
}
function cp932OudiaFixture(nameHex) {
  const enc = new TextEncoder();
  const name = bytesFromHex(nameHex);
  return concatBytes([
    enc.encode(['FileType=OuDia.1.02', 'Rosen.', 'Rosenmei=CP932Line', 'Eki.', 'Ekimei='].join('\r\n')),
    name,
    enc.encode('\r\n' + [
      'Ekijikokukeisiki=Jikokukeisiki_Hatsuchaku', 'Ekikibo=Ekikibo_Ippan', '.',
      'Eki.', 'Ekimei=End', 'Ekijikokukeisiki=Jikokukeisiki_Hatsuchaku', 'Ekikibo=Ekikibo_Ippan', '.',
      'Ressyasyubetsu.', 'Syubetsumei=Local', 'Ryakusyou=L', 'DiagramSenColor=00000000', '.',
      'Dia.', 'DiaName=All', 'Kudari.', 'Ressya.', 'Houkou=Kudari', 'Syubetsu=0', 'Ressyabangou=1', 'Ressyamei='
    ].join('\r\n')),
    name,
    enc.encode('\r\n' + [
      'EkiJikoku=1;600,1;610/', '.', '.', 'Nobori.', '.', '.', '.', 'FileTypeAppComment=OuDia Ver. 1.02.05', ''
    ].join('\r\n'))
  ]);
}
// ed95 8977 は CP932 では「﨑駅」だが、UTF-8 としても「핉w」と読めてしまう
const ambiguousCp932 = cp932OudiaFixture('ed958977');
let ambiguousUtf8Valid = false;
try { new TextDecoder('utf-8', { fatal: true }).decode(ambiguousCp932); ambiguousUtf8Valid = true; } catch (e) {}
ok(ambiguousUtf8Valid, 'OuDiaデコード前提: CP932 の「﨑駅」を含むバイト列は UTF-8 としても valid');
const decodedCp932 = C.fromOudia(C.decodeOudiaBytes(ambiguousCp932));
eq(decodedCp932.stations[0].name, '﨑駅', 'OuDiaデコード: CP932 の機種依存文字を含む駅名を保持');
eq(decodedCp932.diagrams[0].trains[0].name, '﨑駅', 'OuDiaデコード: CP932 の機種依存文字を含む列車名を保持');
const railsMarkedUtf8 = 'FileTypeAppComment=Rails\r\nEkimei=青葉\r\n';
eq(C.decodeOudiaBytes(new TextEncoder().encode(railsMarkedUtf8)), railsMarkedUtf8,
  'OuDiaデコード: Rails 書出し印のある UTF-8 は UTF-8 として読む');
const plainUtf8 = 'Rosenmei=テスト線\r\n';
eq(C.decodeOudiaBytes(new TextEncoder().encode(plainUtf8)), plainUtf8,
  'OuDiaデコード: Shift_JIS と両立しない UTF-8 は従来どおり読める');

// ---- GTFS 読み込み ----
// 自作の最小フィード (実データではない) で往復を検証する
const feedA = {
  'agency.txt': 'agency_id,agency_name\nA1,テスト交通\n',
  'stops.txt': 'stop_id,stop_name\nS1,北浜\nS2,中央\nS3,南町\nS4,港南\n',
  'routes.txt': 'route_id,agency_id,route_short_name,route_long_name,route_type,route_color\nR1,A1,青浜,青浜線,2,E60012\n',
  'calendar.txt': 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n' +
    'WD,1,1,1,1,1,0,0,20260101,20261231\nWE,0,0,0,0,0,1,1,20260101,20261231\n',
  'trips.txt': 'route_id,service_id,trip_id,trip_headsign,direction_id,trip_short_name\n' +
    'R1,WD,T1,港南,0,101\nR1,WD,T2,北浜,1,102\nR1,WD,T6,中央,0,106\nR1,WE,T3,港南,0,201\n',
  'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type\n' +
    'T1,,08:00:00,S1,1,0,0\nT1,08:04:00,08:04:00,S2,2,1,1\nT1,08:09:00,08:10:00,S3,3,0,0\nT1,08:16:00,,S4,4,0,0\n' +
    'T2,08:37:00,,S1,4,0,0\nT2,08:31:00,08:32:00,S2,3,0,0\nT2,08:25:00,08:26:00,S3,2,0,0\nT2,,08:20:00,S4,1,0,0\n' +
    'T6,,09:00:00,S1,1,0,0\nT6,09:04:00,09:05:00,S2,2,0,0\n' +
    'T3,,10:00:00,S1,1,0,0\nT3,10:04:00,10:05:00,S2,2,0,0\nT3,10:09:00,10:10:00,S3,3,0,0\nT3,10:16:00,,S4,4,0,0\n'
};
const resA = C.fromGtfs(feedA);
const gA = resA.data;
eq(gA.lineName, '青浜線', 'GTFS: 路線名は route_long_name');
deepEq(gA.stations.map(s => s.name), ['北浜', '中央', '南町', '港南'], 'GTFS: 駅は基準便の停車順');
deepEq(gA.types, [{ name: '青浜線', abbr: '青浜', color: '#e60012' }], 'GTFS: 種別は路線から (色は route_color)');
deepEq(gA.diagrams.map(d => d.name), ['平日', '土休日'], 'GTFS: 曜日パターンがダイヤになる');
const wdTrains = gA.diagrams[0].trains;
deepEq(wdTrains.map(t => t.number), ['101', '106', '102'], 'GTFS: 平日ダイヤは下り→上り・時刻順');
deepEq(wdTrains[0].stops, [
  { s: 1, arr: null, dep: 480 }, { s: 2, arr: null, dep: 484 },
  { s: 1, arr: 489, dep: 490 }, { s: 1, arr: 496, dep: null }
], 'GTFS: 停車/通過 (乗降不可) と時刻の変換');
const gT2 = wdTrains[2];
eq(gT2.direction, 'up', 'GTFS: direction_id 1 は上り');
deepEq(gT2.stops[0], { s: 1, arr: 517, dep: null }, 'GTFS: 上りの終着は駅順の先頭');
deepEq(gT2.stops[3], { s: 1, arr: null, dep: 500 }, 'GTFS: 上りの始発は駅順の末尾');
deepEq(wdTrains[1].stops.map(s => s.s), [1, 1, 3, 3], 'GTFS: 区間便は運行範囲外が経由なし');
deepEq(C.validate(gA), [], 'GTFS: 取り込んだデータは検証を通過');
const gDeps = C.stationDepartures(gA, 0, 0, 'down');
deepEq(gDeps.map(d => d.time), [480, 540], 'GTFS: 駅時刻表に現れる');
deepEq(gDeps.map(d => d.dest), ['港南', '中央'], 'GTFS: 駅時刻表の行先');
deepEq(resA.report.items, [], 'GTFS: 欠落のないフィードは報告ゼロ');
eq(resA.report.trainCount, 4, 'GTFS: 列車数');

function gtfsArbitraryIdFeed(ids) {
  ids = ids || {};
  const stopId = ids.stop || 'S1';
  const tripId = ids.trip || 'T1';
  const routeId = ids.route || 'R1';
  return {
    'stops.txt': 'stop_id,stop_name\n' + stopId + ',北浜\nS2,港南\n',
    'routes.txt': 'route_id,route_short_name,route_long_name,route_type\n' + routeId + ',試験,試験線,2\n',
    'calendar.txt': 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n' +
      'WD,1,1,1,1,1,0,0,20260101,20261231\n',
    'trips.txt': 'route_id,service_id,trip_id,direction_id,trip_short_name\n' +
      routeId + ',WD,' + tripId + ',0,101\n',
    'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n' +
      tripId + ',,08:00:00,' + stopId + ',1\n' +
      tripId + ',08:10:00,,S2,2\n'
  };
}
function gtfsImportSummary(files) {
  try {
    const res = C.fromGtfs(files);
    return {
      stations: res.data.stations.map(s => s.name),
      trainCount: res.report.trainCount,
      diagramNames: res.data.diagrams.map(d => d.name)
    };
  } catch (e) {
    return { error: e.message };
  }
}
const gtfsArbitraryIdExpected = gtfsImportSummary(gtfsArbitraryIdFeed({}));
deepEq(gtfsArbitraryIdExpected, { stations: ['北浜', '港南'], trainCount: 1, diagramNames: ['平日'] },
  'GTFS ID: 通常 ID の最小フィードは駅名・列車数・ダイヤ名が取り込める');
[['stop', 'stop_id'], ['trip', 'trip_id'], ['route', 'route_id']].forEach(pair => {
  ['__proto__', 'constructor'].forEach(id => {
    const ids = {};
    ids[pair[0]] = id;
    deepEq(gtfsImportSummary(gtfsArbitraryIdFeed(ids)), gtfsArbitraryIdExpected,
      'GTFS ID: ' + pair[1] + ' が ' + id + ' でも通常 ID と同じ取り込み結果');
  });
});

// 取り込めない要素は件数と理由つきで報告される
const feedB = {
  'stops.txt': 'stop_id,stop_name\nS1,北浜\nS2,中央\nS3,南町\nS4,港南\nS5,中央\nSX,分岐駅\n',
  'routes.txt': 'route_id,route_short_name,route_long_name,route_type\nR1,青浜,青浜線,2\nR2,山,山線,2\n',
  'calendar.txt': 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n' +
    'WD,1,1,1,1,1,0,0,20260101,20261231\nWD2,1,1,1,1,1,0,0,20260101,20261231\n',
  'calendar_dates.txt': 'service_id,date,exception_type\nWD,20260101,2\nWD,20260102,1\n',
  'frequencies.txt': 'trip_id,start_time,end_time,headway_secs\nT8,07:00:00,08:00:00,600\n',
  'trips.txt': 'route_id,service_id,trip_id,trip_headsign,direction_id,trip_short_name\n' +
    'R1,WD,T1,港南,0,101\nR1,WD,T7,港南,0,107\nR1,WD,T8,港南,0,108\nR2,WD,T9,中央,0,901\nR1,WD,T10,港南,0,110\nR1,WD2,T11,港南,0,111\n',
  'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type\n' +
    'T1,,08:00:00,S1,1,0,0\nT1,08:04:00,08:04:00,S2,2,1,1\nT1,08:09:00,08:10:00,S3,3,0,0\nT1,08:16:00,,S4,4,0,0\n' +
    'T7,,12:00:00,S1,1,0,0\nT7,12:05:00,12:05:00,SX,2,0,0\nT7,28:30:00,,S4,3,0,0\n' +
    'T8,,07:00:00,S1,1,0,0\nT8,07:16:00,,S4,2,0,0\n' +
    'T9,,06:00:00,S1,1,0,0\nT9,06:05:00,,S2,2,0,0\n' +
    'T10,,13:00:00,S1,1,0,0\nT10,13:04:30,13:05:00,S5,2,0,0\nT10,13:12:00,,S4,3,0,0\n' +
    'T11,,14:00:00,S1,1,0,0\nT11,14:10:00,,S4,2,0,0\n'
};
const resB = C.fromGtfs(feedB);
const itemsB = {};
resB.report.items.forEach(i => { itemsB[i.code] = i; });
eq(itemsB['routes-skipped'].count, 1, 'GTFS B: 取り込まない路線の件数');
deepEq(itemsB['routes-skipped'].names, ['山線'], 'GTFS B: 取り込まない路線の名前');
eq(itemsB['trips-frequency'].count, 1, 'GTFS B: 発車間隔ベースの便は取り込まない');
eq(itemsB['stops-unplaced'].count, 1, 'GTFS B: 駅並びに置けない停車の件数');
deepEq(itemsB['stops-unplaced'].names, ['分岐駅'], 'GTFS B: 置けない駅の名前');
eq(itemsB['stops-merged'].count, 1, 'GTFS B: 同名駅の統合');
eq(itemsB['times-dropped'].count, 1, 'GTFS B: 範囲外の時刻 (28:30) は取り込まない');
eq(itemsB['times-seconds-rounded'].count, 1, 'GTFS B: 秒は分に丸める');
eq(itemsB['calendar-exceptions'].count, 2, 'GTFS B: 特定日の例外は件数だけ報告');
eq(itemsB['services-merged'].count, 1, 'GTFS B: 同じ曜日パターンの運行区分は統合');
ok(!itemsB['trips-no-times'], 'GTFS B: 停車なし便は報告されない');
deepEq(resB.data.diagrams.map(d => d.name), ['平日'], 'GTFS B: ダイヤは1つに統合される');
eq(resB.report.trainCount, 4, 'GTFS B: 取り込んだ列車数');
const gT10 = resB.data.diagrams[0].trains.find(t => t.number === '110');
deepEq(gT10.stops[1], { s: 1, arr: 785, dep: 785 }, 'GTFS B: 同名駅への統合と秒の丸め (13:04:30 -> 785)');

// calendar が無いフィード
const feedC = Object.assign({}, feedA);
delete feedC['calendar.txt'];
feedC['trips.txt'] = feedA['trips.txt'].replace(/WD|WE/g, 'X');
const resC = C.fromGtfs(feedC);
eq(resC.data.diagrams.length, 1, 'GTFS: calendar なしは1ダイヤ');
eq(resC.data.diagrams[0].name, '曜日不明', 'GTFS: calendar なしは曜日不明');

// direction_id が無いフィードは駅順から推定する
const feedD = {
  'stops.txt': feedA['stops.txt'],
  'routes.txt': feedA['routes.txt'],
  'trips.txt': 'route_id,service_id,trip_id,trip_headsign,direction_id,trip_short_name\n' +
    'R1,X,TD1,港南,,301\nR1,X,TD2,北浜,,302\n',
  'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n' +
    'TD1,,08:00:00,S1,1\nTD1,08:16:00,,S4,2\n' +
    'TD2,,09:00:00,S4,1\nTD2,09:16:00,,S1,2\n'
};
const resD = C.fromGtfs(feedD);
eq(resD.data.diagrams[0].trains.find(t => t.number === '301').direction, 'down', 'GTFS: direction_id なしは駅順から推定 (下り)');
eq(resD.data.diagrams[0].trains.find(t => t.number === '302').direction, 'up', 'GTFS: direction_id なしは駅順から推定 (上り)');

// direction_id が両方向とも同じ値の実フィード (鹿児島市営バス GTFS-JP で実測:
// 全便 direction_id=1 で、方向ごとに別 stop_id・同じ停留所名) を再現する。
// direction_id を信じると半数の便の方向が逆になり、時刻の逆行エラーになる。
const feedE = {
  'stops.txt': 'stop_id,stop_name\nS1,北浜\nS2,中央\nS3,港南\nX1,港南\nX2,中央\nX3,北浜\n',
  'routes.txt': feedA['routes.txt'],
  'trips.txt': 'route_id,service_id,trip_id,trip_headsign,direction_id,trip_short_name\n' +
    'R1,X,TE1,港南,1,401\nR1,X,TE2,北浜,1,402\n',
  'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n' +
    'TE1,08:00:00,08:00:00,S1,1\nTE1,08:05:00,08:05:00,S2,2\nTE1,08:10:00,08:10:00,S3,3\n' +
    'TE2,,09:00:00,X1,1\nTE2,09:05:00,09:05:00,X2,2\nTE2,09:10:00,,X3,3\n'
};
const resE = C.fromGtfs(feedE);
const itemsE = {};
resE.report.items.forEach(i => { itemsE[i.code] = i; });
eq(resE.data.diagrams[0].trains.find(t => t.number === '401').direction, 'up', 'GTFS E: 北浜→港南の便は駅順の逆向き (上り)');
eq(resE.data.diagrams[0].trains.find(t => t.number === '402').direction, 'down', 'GTFS E: direction_id が逆でも停車順から下りと判定');
eq(itemsE['directions-corrected'].count, 1, 'GTFS E: 方向を判定し直した便が報告される');
deepEq(C.validate(resE.data), [], 'GTFS E: 取り込んだデータは検証を通過 (時刻の逆行なし)');
const eDeps = C.stationDepartures(resE.data, 0, resE.data.stations.findIndex(s => s.name === '北浜'), 'up');
deepEq(eDeps.map(d => d.dest), ['港南'], 'GTFS E: 北浜の上り発車の行先は港南');
// 始発・終着に着発両方の時刻が入っている実フィードの形 (TE1) は、
// 始発は発のみ・終着は着のみに正規化され、終着駅に「発車」が現れない
const gTE1 = resE.data.diagrams[0].trains.find(t => t.number === '401');
deepEq(gTE1.stops[2], { s: 1, arr: null, dep: 480 }, 'GTFS E: 始発は発のみ (着は落とす)');
deepEq(gTE1.stops[0], { s: 1, arr: 490, dep: null }, 'GTFS E: 終着は着のみ (発は落とす)');
deepEq(C.stationDepartures(resE.data, 0, 0, 'up'), [], 'GTFS E: 終着駅 (港南) の上り発車は無い');

function gtfsErrorMessage(files) {
  try { C.fromGtfs(files); } catch (e) { return e.message; }
  return null;
}
function feedWithBadStopSequence(value) {
  return {
    'stops.txt': feedA['stops.txt'],
    'routes.txt': feedA['routes.txt'],
    'trips.txt': 'route_id,service_id,trip_id,trip_headsign,direction_id,trip_short_name\n' +
      'R1,X,TBAD,港南,0,501\n',
    'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n' +
      'TBAD,,08:00:00,S1,' + value + '\nTBAD,08:16:00,,S4,2\n'
  };
}
['abc', '-5', '1.5', ''].forEach(function (value) {
  eq(
    gtfsErrorMessage(feedWithBadStopSequence(value)),
    'GTFS feed has invalid stop_sequence in stop_times for trip_id TBAD: ' + JSON.stringify(value),
    'GTFS stop_sequence: ' + (value === '' ? '空文字' : JSON.stringify(value)) + ' は trip_id と値つきで拒否'
  );
});
const feedSeqWhitespace = feedWithBadStopSequence('2');
feedSeqWhitespace['stop_times.txt'] = feedSeqWhitespace['stop_times.txt'].replace('S1,2\n', 'S1," 1"\n');
eq(gtfsErrorMessage(feedSeqWhitespace), null, 'GTFS stop_sequence: 前後の空白は許容される');

// 引用符が閉じていない CSV は、残りを黙って1フィールドに飲み込まず、ファイル名と開始行つきで拒否する
function expectGtfsUnclosedQuote(file, replaceFrom, replaceTo, line, label) {
  const feed = Object.assign({}, feedA);
  feed[file] = feed[file].replace(replaceFrom, replaceTo);
  eq(
    gtfsErrorMessage(feed),
    'GTFS feed has invalid CSV in ' + file + ': unterminated quoted field starting at line ' + line,
    label
  );
}
expectGtfsUnclosedQuote('stops.txt', 'S1,北浜', 'S1,"北浜', 2,
  'GTFS CSV: stops.txt の未閉じ引用符は理由つきで拒否');
expectGtfsUnclosedQuote('trips.txt', 'T1,港南', 'T1,"港南', 2,
  'GTFS CSV: trips.txt の未閉じ引用符は理由つきで拒否');
expectGtfsUnclosedQuote('stop_times.txt', 'T2,08:37:00', 'T2,"08:37:00', 6,
  'GTFS CSV: stop_times.txt の未閉じ引用符は理由つきで拒否');
expectGtfsUnclosedQuote('agency.txt', 'A1,テスト交通', 'A1,"テスト交通', 2,
  'GTFS CSV: 任意ファイル agency.txt の未閉じ引用符も理由つきで拒否');

// 正しく閉じられた引用符の中では、カンマ・改行・二重引用符エスケープをデータとして読む
const quotedCsvFeed = Object.assign({}, feedA, {
  'stops.txt': 'stop_id,stop_name\nS1,"北,浜"\nS2,"改行を\n含む駅"\nS3,"quote ""inside"""\nS4,港南\n'
});
deepEq(C.fromGtfs(quotedCsvFeed).data.stations.map(s => s.name),
  ['北,浜', '改行を\n含む駅', 'quote "inside"', '港南'],
  'GTFS CSV: 正しい引用符内のカンマ・改行・エスケープは保持する');

const feedOtherRouteBadSeq = {
  'stops.txt': feedA['stops.txt'],
  'routes.txt': 'route_id,route_short_name,route_long_name,route_type\nR1,青浜,青浜線,2\nR2,山,山線,2\n',
  'trips.txt': 'route_id,service_id,trip_id,trip_headsign,direction_id,trip_short_name\n' +
    'R1,X,TOK1,港南,0,601\nR1,X,TOK2,港南,0,602\nR2,X,TOTHER,港南,0,901\n',
  'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n' +
    'TOK1,,08:00:00,S1,1\nTOK1,08:16:00,,S4,2\n' +
    'TOK2,,09:00:00,S1,1\nTOK2,09:16:00,,S4,2\n' +
    'TOTHER,,06:00:00,S1,abc\nTOTHER,06:16:00,,S4,2\n'
};
const resOtherRouteBadSeq = C.fromGtfs(feedOtherRouteBadSeq);
eq(resOtherRouteBadSeq.report.trainCount, 2, 'GTFS stop_sequence: 他路線の便の不正値では拒否されない');

// ---- GTFS 上限の早期判定 ----
// 結果側の上限 (checkCounts) で必ず落ちるフィードは、変換前に同じ文面で落ちる。
// 逆に、変換で消える分 (駅並びに置けない便) を差し引けば上限内になるフィードは受理される。
function gtfsThrows(files, needle, label) {
  let msg = null;
  try { C.fromGtfs(files); } catch (e) { msg = e.message; }
  ok(msg !== null && msg.indexOf(needle) >= 0, label + ' (got: ' + msg + ')');
}
const limCalHead = 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n';
function limCalendar(bitsList) {
  let s = limCalHead;
  bitsList.forEach((bits, i) => {
    s += 'V' + i + ',' + bits.split('').join(',') + ',20260101,20261231\n';
  });
  return s;
}
const limRoutes = 'route_id,agency_id,route_short_name,route_long_name,route_type\nR1,A1,幹線,幹線線,2\n';
const limAgency = 'agency_id,agency_name\nA1,テスト交通\n';
const limStops2 = 'stop_id,stop_name\nS1,北浜\nS2,港南\n';
const limTripHead = 'route_id,service_id,trip_id,direction_id\n';
const limStHead = 'trip_id,arrival_time,departure_time,stop_id,stop_sequence\n';

// 駅数上限: 基準便が 1001 駅に停まれば stations 上限で拒否、1000 駅なら受理
let stopsF = 'stop_id,stop_name\n', stsF = limStHead;
for (let i = 0; i < 1001; i++) {
  stopsF += 'S' + i + ',駅' + i + '\n';
  stsF += 'T1,08:00:00,08:00:00,S' + i + ',' + (i + 1) + '\n';
}
gtfsThrows({
  'agency.txt': limAgency, 'stops.txt': stopsF, 'routes.txt': limRoutes,
  'calendar.txt': limCalHead + 'WD,1,1,1,1,1,0,0,20260101,20261231\n',
  'trips.txt': limTripHead + 'R1,WD,T1,0\n', 'stop_times.txt': stsF
}, 'timetable exceeds import limits: stations 1001 > 1000', 'GTFS 上限: 駅数 1001 は stations 上限で拒否');
let stopsF2 = 'stop_id,stop_name\n', stsF2 = limStHead;
for (let i = 0; i < 1000; i++) {
  stopsF2 += 'S' + i + ',駅' + i + '\n';
  stsF2 += 'T1,08:00:00,08:00:00,S' + i + ',' + (i + 1) + '\n';
}
const resF2 = C.fromGtfs({
  'agency.txt': limAgency, 'stops.txt': stopsF2, 'routes.txt': limRoutes,
  'calendar.txt': limCalHead + 'WD,1,1,1,1,1,0,0,20260101,20261231\n',
  'trips.txt': limTripHead + 'R1,WD,T1,0\n', 'stop_times.txt': stsF2
});
eq(resF2.data.stations.length, 1000, 'GTFS 上限: 駅数 1000 は受理される');

// 列車数上限: 1 ダイヤ 5001 便は trains 上限で拒否、5000 便なら受理
let tripsG = limTripHead, stsG = limStHead;
for (let i = 0; i < 5001; i++) {
  tripsG += 'R1,WD,T' + i + ',0\n';
  stsG += 'T' + i + ',,08:00:00,S1,1\nT' + i + ',08:30:00,,S2,2\n';
}
gtfsThrows({
  'agency.txt': limAgency, 'stops.txt': limStops2, 'routes.txt': limRoutes,
  'calendar.txt': limCalHead + 'WD,1,1,1,1,1,0,0,20260101,20261231\n',
  'trips.txt': tripsG, 'stop_times.txt': stsG
}, 'diagram 0 trains 5001 > 5000', 'GTFS 上限: 1ダイヤ 5001 便は trains 上限で拒否');
let tripsG2 = limTripHead, stsG2 = limStHead;
for (let i = 0; i < 5000; i++) {
  tripsG2 += 'R1,WD,T' + i + ',0\n';
  stsG2 += 'T' + i + ',,08:00:00,S1,1\nT' + i + ',08:30:00,,S2,2\n';
}
const resG2 = C.fromGtfs({
  'agency.txt': limAgency, 'stops.txt': limStops2, 'routes.txt': limRoutes,
  'calendar.txt': limCalHead + 'WD,1,1,1,1,1,0,0,20260101,20261231\n',
  'trips.txt': tripsG2, 'stop_times.txt': stsG2
});
eq(resG2.report.trainCount, 5000, 'GTFS 上限: 1ダイヤ 5000 便は受理される');

// ダイヤ数上限: 101 パターンは diagrams 上限で拒否
const bits101 = [];
for (let s = 1; s <= 101; s++) bits101.push(s.toString(2).padStart(7, '0'));
let tripsH = limTripHead, stsH = limStHead;
for (let s = 0; s < 101; s++) {
  tripsH += 'R1,V' + s + ',T' + s + ',0\n';
  stsH += 'T' + s + ',,08:00:00,S1,1\nT' + s + ',08:30:00,,S2,2\n';
}
gtfsThrows({
  'agency.txt': limAgency, 'stops.txt': limStops2, 'routes.txt': limRoutes,
  'calendar.txt': limCalendar(bits101),
  'trips.txt': tripsH, 'stop_times.txt': stsH
}, 'timetable exceeds import limits: diagrams 101 > 100', 'GTFS 上限: 101 ダイヤは diagrams 上限で拒否');

// 上限超のパターンでも、全便が駅並びに置けなければ変換で消えるので受理される
const bits100 = [];
for (let s = 1; s <= 100; s++) bits100.push(s.toString(2).padStart(7, '0'));
bits100.push((101).toString(2).padStart(7, '0')); // V100 = 全便が置けないパターン
let tripsI = limTripHead, stsI = limStHead;
for (let s = 0; s < 100; s++) {
  tripsI += 'R1,V' + s + ',T' + s + ',0\n';
  stsI += 'T' + s + ',,08:00:00,S1,1\nT' + s + ',08:30:00,,S2,2\n';
}
for (let t = 0; t < 3; t++) {
  tripsI += 'R1,V100,U' + t + ',0\n';
  stsI += 'U' + t + ',,09:00:00,X1,1\nU' + t + ',09:30:00,,X2,2\n';
}
const resI = C.fromGtfs({
  'agency.txt': limAgency,
  'stops.txt': 'stop_id,stop_name\nS1,北浜\nS2,港南\nX1,離島\nX2,離島南\n',
  'routes.txt': limRoutes, 'calendar.txt': limCalendar(bits100),
  'trips.txt': tripsI, 'stop_times.txt': stsI
});
eq(resI.report.diagramCount, 100, 'GTFS 上限: 置けない便だけのパターンはダイヤ数に数えない');
eq(resI.report.trainCount, 100, 'GTFS 上限: 置けない便は列車数に数えない');
const itemsI = {};
resI.report.items.forEach(i => { itemsI[i.code] = i; });
eq(itemsI['trips-no-times'].count, 3, 'GTFS 上限: 置けない便は trips-no-times に報告される');

// 他路線の stop_times は振り分けず、未知の便の行だけが stops-unplaced に数えられる
let tripsJ = limTripHead, stsJ = limStHead;
for (let t = 0; t < 50; t++) {
  tripsJ += 'R1,WD,T' + t + ',0\n';
  stsJ += 'T' + t + ',,08:00:00,S1,1\nT' + t + ',08:30:00,,S2,2\n';
}
for (let t = 0; t < 40; t++) {
  tripsJ += 'R2,WD,X' + t + ',0\n';
  for (let k = 0; k < 100; k++) stsJ += 'X' + t + ',09:00:00,09:00:00,S1,' + (k + 1) + '\n';
}
stsJ += 'ZZZ,09:00:00,09:00:00,S9,1\nZZZ,09:01:00,09:01:00,S9,2\nZZZ,09:02:00,09:02:00,S9,3\n';
const feedJ = {
  'agency.txt': limAgency,
  'stops.txt': 'stop_id,stop_name\nS1,北浜\nS2,港南\nS9,未知駅\n',
  'routes.txt': 'route_id,agency_id,route_short_name,route_long_name,route_type\nR1,A1,幹線,幹線線,2\nR2,A1,支線,支線線,2\n',
  'calendar.txt': limCalHead + 'WD,1,1,1,1,1,0,0,20260101,20261231\n',
  'trips.txt': tripsJ, 'stop_times.txt': stsJ
};
const resJ = C.fromGtfs(feedJ);
eq(resJ.report.trainCount, 50, 'GTFS 振り分け: 取り込むのは最多便の路線だけ');
const itemsJ = {};
resJ.report.items.forEach(i => { itemsJ[i.code] = i; });
eq(itemsJ['routes-skipped'].count, 1, 'GTFS 振り分け: 他路線は routes-skipped に報告');
eq(itemsJ['stops-unplaced'].count, 3, 'GTFS 振り分け: 未知の便の行は stops-unplaced に数える');
deepEq(itemsJ['stops-unplaced'].names, ['未知駅'], 'GTFS 振り分け: 未知の便の駅名が報告される');
const resJ2 = C.fromGtfs({
  'agency.txt': limAgency, 'stops.txt': limStops2, 'routes.txt': limRoutes,
  'calendar.txt': limCalHead + 'WD,1,1,1,1,1,0,0,20260101,20261231\n',
  'trips.txt': (() => { let s = limTripHead; for (let t = 0; t < 50; t++) s += 'R1,WD,T' + t + ',0\n'; return s; })(),
  'stop_times.txt': (() => { let s = limStHead; for (let t = 0; t < 50; t++) s += 'T' + t + ',,08:00:00,S1,1\nT' + t + ',08:30:00,,S2,2\n'; return s; })()
});
deepEq(resJ.data, resJ2.data, 'GTFS 振り分け: 他路線と未知の便があっても取り込み結果は変わらない');

// 同じ便が同じ駅に2回以上停まる stop_times (循環便やスイッチバックで現実に起こる形):
// 「1列車×駅は1スロット」のモデル上2回目は表現できないため、最初の停車を保持し、
// 2回目以降は取り込まず件数を報告する (黙って上書きして始発の発時刻を消さない)。
const feedRep = {
  'stops.txt': 'stop_id,stop_name\nS1,北浜\nS2,中央\nS3,南町\n',
  'routes.txt': feedA['routes.txt'],
  'calendar.txt': 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n' +
    'WD,1,1,1,1,1,0,0,20260101,20261231\n',
  'trips.txt': 'route_id,service_id,trip_id,trip_headsign,direction_id,trip_short_name\n' +
    'R1,WD,TR1,南町,0,501\nR1,WD,TR2,北浜,0,502\n',
  'stop_times.txt': 'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type\n' +
    // TR1: S2 が2回現れる便。2回目の行には範囲外の時刻 (28:30) を入れ、
    // スキップした行の時刻パースで timesDropped が動かないことも確かめる
    'TR1,,08:00:00,S1,1,0,0\nTR1,08:05:00,08:05:00,S2,2,0,0\nTR1,08:10:00,,S3,3,0,0\nTR1,28:30:00,,S2,4,0,0\n' +
    // TR2: 循環形 (始発駅=終着駅、S1→S2→S1)。2回目の S1 は始発の発時刻を上書きしてはいけない
    'TR2,,09:00:00,S1,1,0,0\nTR2,09:05:00,09:05:00,S2,2,0,0\nTR2,09:10:00,,S1,3,0,0\n'
};
const resRep = C.fromGtfs(feedRep);
const repTrains = resRep.data.diagrams[0].trains;
const gTR1 = repTrains.find(t => t.number === '501');
const gTR2 = repTrains.find(t => t.number === '502');
deepEq(gTR1.stops[1], { s: 1, arr: 485, dep: 485 }, 'GTFS 繰り返し停車: 2回現れる駅は最初の停車の時刻が保持される');
deepEq(gTR1.stops[0], { s: 1, arr: null, dep: 480 }, 'GTFS 繰り返し停車: 繰り返しのある便でも始発は発のみ');
deepEq(gTR1.stops[2], { s: 1, arr: 490, dep: null }, 'GTFS 繰り返し停車: 繰り返しのある便でも終着は着のみ');
eq(gTR2.stops[0].dep, 540, 'GTFS 繰り返し停車: 循環便 (S1→S2→S1) で始発の発時刻 9:00 が消えない');
eq(gTR2.stops[0].arr, null, 'GTFS 繰り返し停車: 循環便の始発スロットに2回目の着時刻が上書きされない');
const itemsRep = {};
resRep.report.items.forEach(i => { itemsRep[i.code] = i; });
eq(itemsRep['stops-repeated-in-trip'] && itemsRep['stops-repeated-in-trip'].count, 2,
  'GTFS 繰り返し停車: 取り込まなかった2回目以降の停車が件数つきで報告される');
ok(!itemsRep['times-dropped'], 'GTFS 繰り返し停車: スキップした行の時刻はパースされない (times-dropped は動かない)');
ok(!itemsRep['times-missing'], 'GTFS 繰り返し停車: スキップした行は times-missing も動かさない');
const itemsA2 = {};
resA.report.items.forEach(i => { itemsA2[i.code] = i; });
ok(!itemsA2['stops-repeated-in-trip'], 'GTFS 繰り返し停車: 繰り返しの無い通常便では報告されない');

// ---- GTFS ZIP ----
const zlib = require('zlib');
function crc32Test(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function buildZip(entries) {
  const chunks = [], central = [];
  let offset = 0;
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const raw = Buffer.from(e.text, 'utf8');
    const usize = e.fakeUsize == null ? raw.length : e.fakeUsize;
    const data = e.method === 8 ? zlib.deflateRawSync(raw) : raw;
    const crc = crc32Test(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(e.method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(usize, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    chunks.push(local, nameBuf, data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(e.method, 10);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(data.length, 20);
    cen.writeUInt32LE(usize, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cdBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, cdBuf, eocd]);
}
const zipA = buildZip([
  { name: 'stops.txt', text: feedA['stops.txt'], method: 0 },
  { name: 'routes.txt', text: feedA['routes.txt'], method: 8 },
  { name: 'trips.txt', text: feedA['trips.txt'], method: 8 },
  { name: 'stop_times.txt', text: feedA['stop_times.txt'], method: 8 },
  { name: 'calendar.txt', text: feedA['calendar.txt'], method: 8 },
  { name: 'agency.txt', text: feedA['agency.txt'], method: 8 }
]);
const resZip = C.fromGtfsZip(new Uint8Array(zipA));
deepEq(resZip.data, resA.data, 'GTFS ZIP: 展開して同じデータになる (stored + deflate)');
deepEq(resZip.report, resA.report, 'GTFS ZIP: 報告も同じ');
const zipSub = buildZip(Object.keys(feedA).map(k => ({ name: 'feed/' + k, text: feedA[k], method: 8 })));
deepEq(C.fromGtfsZip(new Uint8Array(zipSub)).data, resA.data, 'GTFS ZIP: サブフォルダ内もファイル名で拾う');
let threw = false;
try { C.fromGtfsZip(new Uint8Array([1, 2, 3, 4])); } catch (e) { threw = true; }
ok(threw, 'GTFS ZIP: ZIP でない入力は例外');
function fakeHugeZip() {
  const name = Buffer.from('stops.txt');
  const cen = Buffer.alloc(46);
  cen.writeUInt32LE(0x02014b50, 0);
  cen.writeUInt16LE(8, 10);
  cen.writeUInt32LE(10, 20);
  cen.writeUInt32LE(100 * 1024 * 1024, 24); // 展開後 100MB と申告
  cen.writeUInt16LE(name.length, 28);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(46 + name.length, 12);
  eocd.writeUInt32LE(0, 16);
  return Buffer.concat([cen, name, eocd]);
}
threw = false;
try { C.fromGtfsZip(new Uint8Array(fakeHugeZip())); } catch (e) { threw = true; }
ok(threw, 'GTFS ZIP: 展開後サイズが上限を超える申告は例外 (ZIP 爆弾対策)');
const zipSizeMismatch = buildZip(Object.keys(feedA).map(k => ({
  name: k, text: feedA[k], method: 8,
  fakeUsize: k === 'agency.txt' ? Buffer.from(feedA[k], 'utf8').length - 1 : undefined
})));
let sizeMismatchError = '';
try { C.fromGtfsZip(new Uint8Array(zipSizeMismatch)); } catch (e) { sizeMismatchError = e.message; }
eq(sizeMismatchError, 'corrupt ZIP entry size: agency.txt',
  'GTFS ZIP: 申告サイズと実際の展開サイズが違うエントリは例外');

// CRC だけが食い違う1バイト破損は、内容が CSV として valid でも取り込まない。
// ここでは到着時刻 08:04 が 09:04 へ変わる mutation を使う (無言で時刻が化ける実害型)。
const zipCrcProbe = buildZip(Object.keys(feedA).map(k => ({ name: k, text: feedA[k], method: 0 })));
const probePos = zipCrcProbe.indexOf(Buffer.from('08:04:00', 'ascii'));
ok(probePos >= 0, 'GTFS ZIP CRC probe: 変異対象の時刻が fixture にある');
const zipCrcMutated = Buffer.from(zipCrcProbe);
zipCrcMutated.write('09:04:00', probePos, 'ascii');
deepEq(C.fromGtfsZip(new Uint8Array(zipCrcProbe)).data, resA.data, 'GTFS ZIP: CRC が正しい stored 入力は受理される');
let crcMismatchError = '';
try { C.fromGtfsZip(new Uint8Array(zipCrcMutated)); } catch (e) { crcMismatchError = e.message; }
eq(crcMismatchError, 'corrupt ZIP entry CRC: stop_times.txt',
  'GTFS ZIP: CRC が食い違う1バイト破損は理由つきで拒否');
let bigStops = 'stop_id,stop_name\n';
['北浜', '中央', '南町', '港南'].forEach((nm, i) => { bigStops += 'S' + (i + 1) + ',' + nm + '\n'; });
for (let i = 1; i <= 5000; i++) bigStops += 'X' + i + ',ダミー駅' + i + '\n';
const feedBig = Object.assign({}, feedA, { 'stops.txt': bigStops });
const zipBig = buildZip(Object.keys(feedBig).map(k => ({ name: k, text: feedBig[k], method: 8 })));
deepEq(C.fromGtfsZip(new Uint8Array(zipBig)).data, resA.data, 'GTFS ZIP: 大きなファイルでも展開できる');

// ---- GTFS 書き出し ----
eq(C.formatGtfsTime(480), '08:00:00', 'GTFS書出: 480分は 08:00:00');
eq(C.formatGtfsTime(1466), '24:26:00', 'GTFS書出: 深夜は 24:26:00 のまま表記');
eq(C.formatGtfsTime(180), '03:00:00', 'GTFS書出: 始まりは 03:00:00');
eq(C.formatGtfsTime(null), '', 'GTFS書出: 時刻なしは空');

const expSample = C.toGtfs(sample);
deepEq(Object.keys(expSample.files),
  ['agency.txt', 'stops.txt', 'routes.txt', 'calendar.txt', 'trips.txt', 'stop_times.txt'],
  'GTFS書出: ファイル構成');
ok(expSample.files['stops.txt'].includes('S1,青葉'), 'GTFS書出: stops に駅が並ぶ');
ok(expSample.files['calendar.txt'].includes('SVC1,1,1,1,1,1,0,0,'), 'GTFS書出: 平日は月-金のパターン');
ok(expSample.files['calendar.txt'].includes('SVC2,0,0,0,0,0,1,1,'), 'GTFS書出: 土休日は土日のパターン');
eq(expSample.files['trips.txt'].trim().split('\n').length, 12, 'GTFS書出: 便は11件 (+ヘッダ)');
ok(expSample.files['stop_times.txt'].includes('24:26:00'), 'GTFS書出: 深夜の着時刻が 24:26:00 で出る');
eq(expSample.report.trainCount, 11, 'GTFS書出: 列車数');
deepEq(expSample.report.items,
  [{ code: 'types-not-exported', count: 3, names: ['普通', '快速', '特急'] }],
  'GTFS書出: サンプルで書き出せないのは種別だけ');

function protoNameExport(names) {
  const data = { lineName: '名前線', stations: names.map(name => ({ name: name })), types: [], diagrams: [] };
  const item = C.toGtfs(data).report.items.find(i => i.code === 'stations-duplicate-names');
  return item ? { count: item.count, names: item.names } : null;
}
['constructor', '__proto__', 'toString'].forEach(name => {
  eq(protoNameExport([name]), null, 'GTFS書出: prototype 名の単独駅 ' + name + ' は重複扱いしない');
});
deepEq(['constructor', '__proto__', 'toString'].map(name => protoNameExport([name, name])), [
  { count: 1, names: ['constructor'] },
  { count: 1, names: ['__proto__'] },
  { count: 1, names: ['toString'] }
], 'GTFS書出: prototype 名の同名2駅は重複1件だけ報告');
deepEq(protoNameExport(['Alpha', 'Alpha']), { count: 1, names: ['Alpha'] },
  'GTFS書出: 通常名の同名2駅は従来どおり重複として報告');

// GTFS 往復 (種別は GTFS に無い概念なので、再読み込み時に作られる1種別と typeIndex 0 に置き換えて比較する)
function normalizeGtfs(data) {
  const norm = normalize(data);
  norm.diagrams.forEach(d => d.trains.forEach(tr => { tr[2] = 0; }));
  return norm;
}
const backSample = C.fromGtfs(expSample.files).data;
deepEq(backSample.types, [{ name: '青葉線', abbr: '青', color: '#000000' }],
  'GTFS往復: 種別は路線から1つ作られる');
const normSample = normalizeGtfs(sample); normSample.types = backSample.types.map(t => [t.name, t.abbr, t.color]);
deepEq(normalizeGtfs(backSample), normSample, 'GTFS往復: サンプルは種別以外が一致');
deepEq(C.validate(backSample), [], 'GTFS往復: 再読み込みしたデータは検証を通過');

// 読み込んだフィードは無損失で書き出せ、報告もゼロになる
const expA = C.toGtfs(resA.data);
deepEq(expA.report.items, [], 'GTFS書出: feedA は報告ゼロ');
deepEq(C.fromGtfs(expA.files).data, resA.data, 'GTFS往復: feedA は完全に一致 (種別含む)');

// ZIP 往復 (自作 ZIP を自作リーダで読む)
const zipExp = C.toGtfsZip(resA.data);
ok(zipExp.bytes[0] === 0x50 && zipExp.bytes[1] === 0x4b && zipExp.bytes[2] === 0x03 && zipExp.bytes[3] === 0x04,
  'GTFS書出: ZIP のマジック');
deepEq(C.fromGtfsZip(zipExp.bytes).data, resA.data, 'GTFS往復: ZIP 経由でも完全に一致');
deepEq(C.fromGtfsZip(C.toGtfsZip(sample).bytes).data, backSample,
  'GTFS往復: サンプルの ZIP 往復は CSV 往復と同じ結果');

// CSV の引用: カンマを含む駅名がそのまま往復する
const commaData = {
  lineName: '引用線',
  stations: [{ name: '甲,乙' }, { name: '丙' }],
  types: [{ name: '引用線', abbr: '引', color: '#000000' }],
  diagrams: [{ name: '平日', trains: [Object.assign(C.newTrain(2), {
    number: '1', direction: 'down',
    stops: [S(1, null, 600), S(1, 610, null)]
  })] }]
};
ok(C.toGtfs(commaData).files['stops.txt'].includes('"甲,乙"'), 'GTFS書出: カンマを含む駅名は引用される');
eq(C.fromGtfs(C.toGtfs(commaData).files).data.stations[0].name, '甲,乙', 'GTFS往復: カンマを含む駅名');

// CSV の空白: 引用符つきの前後空白はデータとして保持し、引用符なしの余分な空白は取り除く
const spaceNameData = {
  lineName: '空白線',
  stations: [{ name: ' 甲駅 ' }, { name: '乙' }],
  types: [{ name: '空白線', abbr: '空', color: '#000000' }],
  diagrams: [{ name: '平日', trains: [Object.assign(C.newTrain(2), {
    number: '1', direction: 'down',
    stops: [S(1, null, 600), S(1, 610, null)]
  })] }]
};
const expSpaceName = C.toGtfs(spaceNameData);
ok(expSpaceName.files['stops.txt'].includes('" 甲駅 "'), 'GTFS書出: 前後の空白を含む駅名は引用される');
eq(C.fromGtfs(expSpaceName.files).data.stations[0].name, ' 甲駅 ', 'GTFS往復: 前後の空白を含む駅名');
const quotedSpaceFeed = Object.assign({}, feedA, {
  'stops.txt': 'stop_id,stop_name\nS1," 北浜 "\nS2,中央\nS3,南町\nS4,港南\n'
});
eq(C.fromGtfs(quotedSpaceFeed).data.stations[0].name, ' 北浜 ', 'GTFS: 引用符つきの前後空白は保持する');
const unquotedSpaceFeed = Object.assign({}, feedA, {
  'stops.txt': 'stop_id,stop_name\nS1, 北浜 \nS2,中央\nS3,南町\nS4,港南\n'
});
eq(C.fromGtfs(unquotedSpaceFeed).data.stations[0].name, '北浜', 'GTFS: 引用符なしの余分な空白は取り除く');

// 基準便が止まらない駅も、ダミーの通過で駅の並びが保たれる
const anchorData = {
  lineName: '分岐線',
  stations: [{ name: 'A' }, { name: 'B' }, { name: 'C' }],
  types: [{ name: '分岐線', abbr: '分', color: '#000000' }],
  diagrams: [{ name: '平日', trains: [
    Object.assign(C.newTrain(3), { number: '1', direction: 'down',
      stops: [S(1, null, 600), S(1, 610, null), S(3, null, null)] }),
    Object.assign(C.newTrain(3), { number: '2', direction: 'down',
      stops: [S(3, null, null), S(1, null, 700), S(1, 710, null)] })
  ] }]
};
const expAnchor = C.toGtfs(anchorData);
const backAnchor = C.fromGtfs(expAnchor.files).data;
deepEq(backAnchor.stations.map(s => s.name), ['A', 'B', 'C'], 'GTFS往復: 基準便が止まらない駅も消えない');
eq(backAnchor.diagrams[0].trains.find(tr => tr.number === '1').stops[2].s, STOP.PASS,
  'GTFS往復: ダミーを補った駅は通過になる');
eq(backAnchor.diagrams[0].trains.find(tr => tr.number === '2').stops[0].s, STOP.SKIP,
  'GTFS往復: 運行範囲外の経由なしはそのまま');
const anchorItems = {};
expAnchor.report.items.forEach(i => { anchorItems[i.code] = i; });
eq(anchorItems['stops-state-changed'].count, 1, 'GTFS書出: ダミーを補った停車は状態変化として報告');

// ダイヤ名の往復 (毎日 / 特定日 / 曜日不明)
function oneTrainDia(name) {
  return { name: name, trains: [Object.assign(C.newTrain(2), {
    number: '1', direction: 'down', stops: [S(1, null, 600), S(1, 610, null)]
  })] };
}
const diaNameData = {
  lineName: '名前線',
  stations: [{ name: 'A' }, { name: 'B' }],
  types: [{ name: '名前線', abbr: '名', color: '#000000' }],
  diagrams: [oneTrainDia('毎日'), oneTrainDia('特定日'), oneTrainDia('曜日不明')]
};
const backDiaNames = C.fromGtfs(C.toGtfs(diaNameData).files).data;
deepEq(backDiaNames.diagrams.map(d => d.name), ['毎日', '特定日', '曜日不明'],
  'GTFS往復: 毎日/特定日/曜日不明のダイヤ名が保たれる');

// 書き出せない要素は件数と理由つきで報告される
function lossyTrain(number, name, stops) {
  return Object.assign(C.newTrain(5), { number: number, name: name || '', typeIndex: 1, direction: 'down', stops: stops });
}
const lossy = {
  lineName: '損失線',
  stations: [{ name: '甲' }, { name: '乙' }, { name: '乙' }, { name: '丙' }, { name: '丁' }],
  types: [
    { name: '普通', abbr: '普', color: '#000000' },
    { name: '快速', abbr: '快', color: '#ff0000' }
  ],
  diagrams: [
    { name: '平日', trains: [
      lossyTrain('1', 'あおぞら', [S(1, null, 600), S(3, null, null), S(2, 610, 611), S(1, 620, null), S(0, null, null)]),
      lossyTrain('99', '', [S(3, null, null), S(3, null, null), S(3, null, null), S(3, null, null), S(3, null, null)])
    ] },
    { name: '月火水木金', trains: [
      lossyTrain('2', '', [S(1, null, 700), S(1, 705, 706), S(1, 710, 711), S(1, 715, null), S(3, null, null)])
    ] },
    { name: '臨時', trains: [
      lossyTrain('3', '', [S(1, null, 800), S(1, 805, 806), S(1, 810, 811), S(1, 815, null), S(3, null, null)])
    ] },
    { name: '空', trains: [] }
  ]
};
const expLossy = C.toGtfs(lossy);
const lossyItems = {};
expLossy.report.items.forEach(i => { lossyItems[i.code] = i; });
eq(lossyItems['types-not-exported'].count, 2, 'GTFS書出(損失): 種別の件数');
deepEq(lossyItems['types-not-exported'].names, ['普通', '快速'], 'GTFS書出(損失): 種別の名前');
eq(lossyItems['train-names-not-exported'].count, 1, 'GTFS書出(損失): 列車名の件数');
deepEq(lossyItems['train-names-not-exported'].names, ['あおぞら'], 'GTFS書出(損失): 列車名');
eq(lossyItems['diagram-names-not-exported'].count, 2, 'GTFS書出(損失): 表せないダイヤ名の件数 (月火水木金は「平日」に戻る)');
deepEq(lossyItems['diagram-names-not-exported'].names, ['月火水木金', '臨時'], 'GTFS書出(損失): 表せないダイヤ名');
eq(lossyItems['diagrams-merged'].count, 1, 'GTFS書出(損失): 同じパターンのダイヤは統合される');
deepEq(lossyItems['diagrams-merged'].names, ['月火水木金'], 'GTFS書出(損失): 統合されるダイヤ名');
eq(lossyItems['diagrams-no-trains'].count, 1, 'GTFS書出(損失): 列車のないダイヤ');
eq(lossyItems['stations-duplicate-names'].count, 1, 'GTFS書出(損失): 同名の駅');
deepEq(lossyItems['stations-duplicate-names'].names, ['乙'], 'GTFS書出(損失): 同名の駅名');
eq(lossyItems['stations-unserved'].count, 1, 'GTFS書出(損失): どの列車も使わない駅');
deepEq(lossyItems['stations-unserved'].names, ['丁'], 'GTFS書出(損失): 使われない駅名');
eq(lossyItems['trains-no-stops'].count, 1, 'GTFS書出(損失): 停車のない列車');
eq(lossyItems['stops-state-changed'].count, 2, 'GTFS書出(損失): 状態を保持できない停車 (範囲内の経由なし + 未設定)');
eq(lossyItems['pass-arrival-dropped'].count, 1, 'GTFS書出(損失): 通過駅の着時刻');
eq(expLossy.report.trainCount, 3, 'GTFS書出(損失): 書き出された列車数');
eq(expLossy.report.diagramCount, 3, 'GTFS書出(損失): 書き出されたダイヤ数');

// ---- パターンダイヤ (列車の繰り返し複製) ----
{
  const base = C.newTrain(3);
  base.number = '101'; base.name = 'はやて'; base.typeIndex = 1; base.direction = 'up';
  base.stops = [{ s: STOP.STOP, arr: 545, dep: null }, { s: STOP.PASS, arr: null, dep: 540 }, { s: STOP.STOP, arr: null, dep: 530 }];
  const rep = C.repeatTrain(base, 15, 3);
  eq(rep.trains.length, 3, 'repeatTrain: 3本作る');
  eq(rep.overflow, 0, 'repeatTrain: 範囲内なら overflow 0');
  deepEq(rep.trains.map(tr => tr.stops[2].dep), [545, 560, 575], 'repeatTrain: 15分ずつずれる');
  deepEq(rep.trains[2].stops, [{ s: STOP.STOP, arr: 590, dep: null }, { s: STOP.PASS, arr: null, dep: 585 }, { s: STOP.STOP, arr: null, dep: 575 }], 'repeatTrain: 状態と空欄を保つ');
  eq(rep.trains[0].number, '', 'repeatTrain: 列車番号は空欄');
  deepEq([rep.trains[0].name, rep.trains[0].typeIndex, rep.trains[0].direction], ['はやて', 1, 'up'], 'repeatTrain: 名前・種別・方向を引き継ぐ');
  eq(base.stops[2].dep, 530, 'repeatTrain: 元の列車は変えない');
  const late = C.repeatTrain(base, 600, 3);
  eq(late.trains.length, 1, 'repeatTrain: 27:59 を超える複製は作らない');
  eq(late.overflow, 2, 'repeatTrain: 作らなかった本数を返す');
  deepEq(C.validate({ stations: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], types: [{ name: '普通' }, { name: '快速' }],
    diagrams: [{ name: '平日', trains: [base].concat(rep.trains) }] }), [], 'repeatTrain: 複製は検証で新しい警告を出さない');
  rep.trains[0].stops[0].arr = 0;
  eq(rep.trains[1].stops[0].arr, 575, 'repeatTrain: 複製どうしは stops を共有しない');
}

// ---- importJSON の入口ガード (不正な構造を理由のあるエラーで拒否する) ----
{
  function expectInvalid(mutate, label) {
    const data = C.sampleData();
    mutate(data);
    let err = null;
    try { C.importJSON(JSON.stringify(data)); } catch (e) { err = e; }
    ok(err instanceof Error && err.message === 'invalid timetable JSON', label);
  }
  expectInvalid(d => { d.stations[0] = null; }, 'importJSON: stations の要素が null なら拒否');
  expectInvalid(d => { d.stations[1] = '駅名'; }, 'importJSON: stations の要素が文字列なら拒否');
  expectInvalid(d => { d.types[0] = null; }, 'importJSON: types の要素が null なら拒否');
  expectInvalid(d => { d.types[1] = '普通'; }, 'importJSON: types の要素が文字列なら拒否');
  expectInvalid(d => { d.diagrams[0] = null; }, 'importJSON: diagrams の要素が null なら拒否');
  expectInvalid(d => { d.diagrams[0] = '平日'; }, 'importJSON: diagrams の要素が文字列なら拒否');
  expectInvalid(d => { d.diagrams[0].trains = '列車'; }, 'importJSON: trains が文字列なら拒否');
  expectInvalid(d => { d.diagrams[0].trains = 3; }, 'importJSON: trains が数値なら拒否');
  expectInvalid(d => { d.diagrams[0].trains[0] = null; }, 'importJSON: 列車の要素が null なら拒否');
  expectInvalid(d => { d.diagrams[0].trains[0] = '101'; }, 'importJSON: 列車の要素が文字列なら拒否');
  expectInvalid(d => { d.diagrams[0].trains[0].stops = '停車'; }, 'importJSON: stops が文字列なら拒否');
  expectInvalid(d => { d.diagrams[0].trains[0].stops = 5; }, 'importJSON: stops が数値なら拒否');
  expectInvalid(d => { d.diagrams[0].trains[0].stops = { s: 1 }; }, 'importJSON: stops がオブジェクトなら拒否');

  function repeatItems(count, make) {
    return Array.from({ length: count }, function (_, i) { return make(i); });
  }
  function countData(stationCount, typeCount, diagramCount, trainCount) {
    return {
      lineName: '上限線',
      stations: repeatItems(stationCount, i => ({ name: '駅' + i })),
      types: repeatItems(typeCount, i => ({ name: '種別' + i, abbr: '種' + i, color: '#000000' })),
      diagrams: repeatItems(diagramCount, i => ({
        name: 'ダイヤ' + i,
        trains: repeatItems(trainCount, () => ({}))
      }))
    };
  }
  function expectCountInvalid(data, label) {
    let err = null;
    try { C.importJSON(JSON.stringify(data)); } catch (e) { err = e; }
    ok(err instanceof Error && err.message === 'invalid timetable JSON', label);
  }
  function expectCountAccepted(data, label) {
    let err = null;
    try { C.importJSON(JSON.stringify(data)); } catch (e) { err = e; }
    ok(!err, label);
  }
  expectCountInvalid(countData(1001, 1, 1, 1), 'importJSON: stations が 1001 件なら拒否');
  expectCountAccepted(countData(1000, 1, 1, 1), 'importJSON: stations が 1000 件なら受理');
  expectCountInvalid(countData(1, 101, 1, 1), 'importJSON: types が 101 件なら拒否');
  expectCountAccepted(countData(1, 100, 1, 1), 'importJSON: types が 100 件なら受理');
  expectCountInvalid(countData(1, 1, 101, 1), 'importJSON: diagrams が 101 件なら拒否');
  expectCountAccepted(countData(1, 1, 100, 1), 'importJSON: diagrams が 100 件なら受理');
  expectCountInvalid(countData(1, 1, 1, 5001), 'importJSON: 1ダイヤの trains が 5001 件なら拒否');
  expectCountAccepted(countData(1, 1, 1, 5000), 'importJSON: 1ダイヤの trains が 5000 件なら受理');

  // trains / stops が null・未定義のときは空として扱う
  {
    const data = C.sampleData();
    delete data.diagrams[1].trains;
    const tr = data.diagrams[0].trains[0];
    delete tr.stops;
    const imported = C.importJSON(JSON.stringify(data));
    deepEq(imported.diagrams[1].trains, [], 'importJSON: trains が無ければ空配列');
    eq(imported.diagrams[0].trains[0].stops.length, data.stations.length, 'importJSON: stops が無ければ駅数まで newStop で埋まる');
    deepEq(imported.diagrams[0].trains[0].stops[0], { s: STOP.NONE, arr: null, dep: null }, 'importJSON: 埋めた停車は newStop 相当');
  }

  // stops の要素が null 等なら位置を保ったまま newStop に置き換える
  {
    const data = C.sampleData();
    const stops = data.diagrams[0].trains[0].stops;
    const keep0 = JSON.parse(JSON.stringify(stops[0]));
    const keep5 = JSON.parse(JSON.stringify(stops[5]));
    stops[2] = null;
    stops[3] = '経由';
    stops[4] = [1, 2];
    const imported = C.importJSON(JSON.stringify(data));
    const got = imported.diagrams[0].trains[0].stops;
    eq(got.length, 6, 'importJSON: 不正な停車を置き換えても駅数は保たれる');
    deepEq(got[0], keep0, 'importJSON: 正常な停車(先頭)はそのまま');
    deepEq(got[5], keep5, 'importJSON: 正常な停車(末尾)はそのまま');
    deepEq(got[2], { s: STOP.NONE, arr: null, dep: null }, 'importJSON: null の停車はその位置で newStop に');
    deepEq(got[3], { s: STOP.NONE, arr: null, dep: null }, 'importJSON: 文字列の停車はその位置で newStop に');
    deepEq(got[4], { s: STOP.NONE, arr: null, dep: null }, 'importJSON: 配列の停車はその位置で newStop に');
  }

  // stop の s / arr / dep と列車の typeIndex を正規化する
  {
    const data = C.sampleData();
    const stops = data.diagrams[0].trains[0].stops;
    const normal = JSON.parse(JSON.stringify(stops[0]));
    stops[1].s = '1';
    stops[2].s = 99;
    stops[3].arr = '9:05';
    data.diagrams[0].trains[0].typeIndex = 99;
    data.diagrams[0].trains[1].typeIndex = '1';
    const imported = C.importJSON(JSON.stringify(data));
    const got = imported.diagrams[0].trains[0].stops;
    deepEq(got[1], { s: STOP.NONE, arr: null, dep: null }, 'importJSON: s が文字列の停車は newStop に');
    deepEq(got[2], { s: STOP.NONE, arr: null, dep: null }, 'importJSON: s が範囲外の停車は newStop に');
    eq(got[3].arr, null, 'importJSON: arr が文字列なら null に');
    eq(got[3].dep, 376, 'importJSON: arr が文字列でも正常な dep は保持');
    eq(imported.diagrams[0].trains[0].typeIndex, 0, 'importJSON: 範囲外の typeIndex は 0 に');
    eq(imported.diagrams[0].trains[1].typeIndex, 0, 'importJSON: 文字列の typeIndex は 0 に');
    deepEq(got[0], normal, 'importJSON: 正常な停車はそのまま保持');
  }

  // JSON テキストの 1e999 は Infinity になるため arr に保持しない
  {
    const data = C.sampleData();
    data.diagrams[0].trains[0].stops[1].arr = 54321;
    const text = JSON.stringify(data).replace('"arr":54321', '"arr":1e999');
    const imported = C.importJSON(text);
    eq(imported.diagrams[0].trains[0].stops[1].arr, null, 'importJSON: JSON テキストの 1e999 (Infinity) の arr は null に');
  }

  // 正常な sampleData の JSON 往復は従来どおり一致する
  {
    const orig = C.sampleData();
    deepEq(C.importJSON(C.exportJSON(orig)), JSON.parse(JSON.stringify(orig)), 'importJSON: sampleData の JSON 往復は一致する');
  }

  // 時刻は 3:00〜27:59 (180〜1679 分) の整数だけを保持する
  {
    const data = C.sampleData();
    const stops = data.diagrams[0].trains[0].stops;
    stops[0].arr = 5000;
    stops[1].dep = -100;
    stops[2].arr = 360.5;
    stops[3].arr = 180;
    stops[3].dep = 1679;
    stops[4].arr = 5000;
    stops[4].dep = 540;
    const imported = C.importJSON(JSON.stringify(data));
    const got = imported.diagrams[0].trains[0].stops;
    eq(got[0].arr, null, 'importJSON: 範囲外 (大) の arr は null に');
    eq(got[1].dep, null, 'importJSON: 範囲外 (負) の dep は null に');
    eq(got[2].arr, null, 'importJSON: 小数の arr は null に');
    eq(got[3].arr, 180, 'importJSON: 境界値 180 の arr は保持');
    eq(got[3].dep, 1679, 'importJSON: 境界値 1679 の dep は保持');
    eq(got[4].arr, null, 'importJSON: 正常な dep がある停車でも範囲外の arr は null に');
    eq(got[4].dep, 540, 'importJSON: 範囲外の arr を null 化しても正常な dep は保持');
  }

  // 文字列フィールドは文字列だけを保持し、不正値は既定値に正規化する
  {
    const data = C.sampleData();
    data.lineName = { text: '青葉線' };
    data.stations[0].name = { text: '青葉' };
    data.stations[1].name = ' 新町 ';
    data.types[0].name = { text: '普通' };
    data.types[0].abbr = 1;
    data.types[0].color = { hex: '#000000' };
    data.types[1].name = ' 快速 ';
    data.types[1].abbr = ' 快 ';
    data.types[1].color = 'e60012';
    data.types[2].color = '#E60012';
    data.diagrams[0].name = ['平日'];
    data.diagrams[1].name = ' 土休日 ';
    const badTrain = data.diagrams[0].trains[0];
    badTrain.number = { text: '101' };
    badTrain.name = 101;
    badTrain.note = ['乗換'];
    badTrain.direction = 'east';
    const goodTrain = data.diagrams[0].trains[5];
    goodTrain.number = ' 102 ';
    goodTrain.name = ' あさま ';
    goodTrain.note = ' 平日のみ ';
    goodTrain.direction = 'up';

    const imported = C.importJSON(JSON.stringify(data));
    eq(imported.lineName, '', 'importJSON: 非文字列の lineName は空文字に');
    eq(imported.stations[0].name, '', 'importJSON: 非文字列の駅名は空文字に');
    eq(imported.stations[1].name, ' 新町 ', 'importJSON: 正常な駅名は空白も含めて保持');
    eq(imported.types[0].name, '', 'importJSON: 非文字列の種別名は空文字に');
    eq(imported.types[0].abbr, '', 'importJSON: 非文字列の種別略称は空文字に');
    eq(imported.types[0].color, '#000000', 'importJSON: 非文字列の種別色は #000000 に');
    eq(imported.types[1].name, ' 快速 ', 'importJSON: 正常な種別名は空白も含めて保持');
    eq(imported.types[1].abbr, ' 快 ', 'importJSON: 正常な種別略称は空白も含めて保持');
    eq(imported.types[1].color, '#000000', 'importJSON: # のない種別色は #000000 に');
    eq(imported.types[2].color, '#E60012', 'importJSON: 正常な種別色は大文字小文字を変えず保持');
    eq(imported.diagrams[0].name, '', 'importJSON: 非文字列のダイヤ名は空文字に');
    eq(imported.diagrams[1].name, ' 土休日 ', 'importJSON: 正常なダイヤ名は空白も含めて保持');

    const normalizedBad = imported.diagrams[0].trains[0];
    eq(normalizedBad.number, '', 'importJSON: 非文字列の列車番号は空文字に');
    eq(normalizedBad.name, '', 'importJSON: 非文字列の列車名は空文字に');
    eq(normalizedBad.note, '', 'importJSON: 非文字列の備考は空文字に');
    eq(normalizedBad.direction, 'down', 'importJSON: 不正な direction は down に');
    const normalizedGood = imported.diagrams[0].trains[5];
    eq(normalizedGood.number, ' 102 ', 'importJSON: 正常な列車番号は空白も含めて保持');
    eq(normalizedGood.name, ' あさま ', 'importJSON: 正常な列車名は空白も含めて保持');
    eq(normalizedGood.note, ' 平日のみ ', 'importJSON: 正常な備考は空白も含めて保持');
    eq(normalizedGood.direction, 'up', 'importJSON: 正常な direction up は保持');

    ok(!C.toOudia(imported).includes('[object Object]'), 'importJSON: 正規化後の OuDia 出力に [object Object] が出ない');
  }
}


// ---- fromOudia / fromGtfs の件数上限 ----
{
  function repeatItems(count, make) {
    return Array.from({ length: count }, function (_, i) { return make(i); });
  }
  function oudiaCountText(stationCount, typeCount, diagramCount, trainCount) {
    const lines = ['FileType=OuDia.1.02', 'Rosen.', 'Rosenmei=上限線'];
    for (let i = 0; i < stationCount; i++) {
      lines.push('Eki.', 'Ekimei=駅' + i, 'Ekijikokukeisiki=Jikokukeisiki_Hatsuchaku', 'Ekikibo=Ekikibo_Ippan', '.');
    }
    for (let i = 0; i < typeCount; i++) {
      lines.push('Ressyasyubetsu.', 'Syubetsumei=種別' + i, 'Ryakusyou=種' + i, 'DiagramSenColor=00000000', '.');
    }
    for (let d = 0; d < diagramCount; d++) {
      lines.push('Dia.', 'DiaName=ダイヤ' + d, 'Kudari.');
      for (let t = 0; t < trainCount; t++) {
        lines.push('Ressya.', 'Houkou=Kudari', 'Syubetsu=0', 'Ressyabangou=' + t, 'EkiJikoku=1;600,1;610/', '.');
      }
      lines.push('.', '.');
    }
    lines.push('.', 'FileTypeAppComment=Rails');
    return lines.join('\r\n') + '\r\n';
  }
  function expectCapError(makeInput, convert, detail, label) {
    let err = null;
    try { convert(makeInput()); } catch (e) { err = e; }
    ok(err instanceof Error && err.message.indexOf(detail) >= 0,
      label + (err ? ' (got: ' + err.message + ')' : ' (受理されてしまった)'));
  }
  function expectCapAccepted(makeInput, convert, check, label) {
    let err = null, result = null;
    try { result = convert(makeInput()); } catch (e) { err = e; }
    ok(!err && check(result), label + (err ? ' (got: ' + err.message + ')' : ''));
  }

  expectCapError(
    () => oudiaCountText(1001, 1, 1, 0),
    C.fromOudia,
    'stations 1001 > 1000 (over limit by 1)',
    'fromOudia: stations が 1001 件なら理由つきで拒否'
  );
  expectCapAccepted(
    () => oudiaCountText(1000, 1, 1, 0),
    C.fromOudia,
    data => data.stations.length === 1000,
    'fromOudia: stations が 1000 件なら受理'
  );
  expectCapError(
    () => oudiaCountText(2, 1, 1, 5001),
    C.fromOudia,
    'trains 5001 > 5000 (over limit by 1)',
    'fromOudia: 1ダイヤの trains が 5001 件なら理由つきで拒否'
  );
  expectCapAccepted(
    () => oudiaCountText(2, 1, 1, 5000),
    C.fromOudia,
    data => data.diagrams[0].trains.length === 5000,
    'fromOudia: 1ダイヤの trains が 5000 件なら受理'
  );
  expectCapError(
    () => oudiaCountText(2, 101, 1, 0),
    C.fromOudia,
    'types 101 > 100 (over limit by 1)',
    'fromOudia: types が 101 件なら理由つきで拒否'
  );
  expectCapError(
    () => oudiaCountText(2, 1, 101, 0),
    C.fromOudia,
    'diagrams 101 > 100 (over limit by 1)',
    'fromOudia: diagrams が 101 件なら理由つきで拒否'
  );

  // 超過と不正時刻が混在する入力: 早期チェックが無いと列車変換中の
  // 'OuDia time error' が先に出るので、このテストは早期性そのものを固定する
  {
    let err = null;
    const overText = oudiaCountText(2, 1, 101, 1)
      .replace('EkiJikoku=1;600,1;610/', 'EkiJikoku=1;600,2;2800/');
    try { C.fromOudia(overText); } catch (e) { err = e; }
    ok(err instanceof Error && err.message.indexOf('timetable exceeds import limits') === 0,
      'fromOudia: 上限超過と不正時刻の混在は上限エラーが先に出る' +
      (err ? ' (got: ' + err.message + ')' : ' (受理されてしまった)'));
  }

  function gtfsCountFeed(trainCount) {
    const trips = ['route_id,service_id,trip_id,direction_id,trip_short_name'];
    const times = ['trip_id,arrival_time,departure_time,stop_id,stop_sequence'];
    for (let i = 0; i < trainCount; i++) {
      const id = 'T' + i;
      trips.push('R1,WD,' + id + ',0,' + i);
      times.push(id + ',,08:00:00,S1,1', id + ',08:10:00,,S2,2');
    }
    return {
      'stops.txt': 'stop_id,stop_name\nS1,北\nS2,南\n',
      'routes.txt': 'route_id,route_long_name,route_type\nR1,上限線,2\n',
      'calendar.txt': 'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n' +
        'WD,1,1,1,1,1,1,1,20260101,20261231\n',
      'trips.txt': trips.join('\n') + '\n',
      'stop_times.txt': times.join('\n') + '\n'
    };
  }
  expectCapError(
    () => gtfsCountFeed(5001),
    C.fromGtfs,
    'trains 5001 > 5000 (over limit by 1)',
    'fromGtfs: 1ダイヤの trains が 5001 件なら理由つきで拒否'
  );
  expectCapAccepted(
    () => gtfsCountFeed(5000),
    C.fromGtfs,
    res => res.data.diagrams[0].trains.length === 5000,
    'fromGtfs: 1ダイヤの trains が 5000 件なら受理'
  );

  function gtfsDiagramCountFeed(diagramCount) {
    const calendar = ['service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date'];
    const trips = ['route_id,service_id,trip_id,direction_id,trip_short_name'];
    const times = ['trip_id,arrival_time,departure_time,stop_id,stop_sequence'];
    for (let i = 0; i < diagramCount; i++) {
      const bits = repeatItems(7, j => ((i + 1) & (1 << j)) ? '1' : '0').join('');
      calendar.push('SV' + i + ',' + bits.split('').join(',') + ',20260101,20261231');
      trips.push('R1,SV' + i + ',T' + i + ',0,' + i);
      times.push('T' + i + ',,08:00:00,S1,1', 'T' + i + ',08:10:00,,S2,2');
    }
    return {
      'stops.txt': 'stop_id,stop_name\nS1,北\nS2,南\n',
      'routes.txt': 'route_id,route_long_name,route_type\nR1,上限線,2\n',
      'calendar.txt': calendar.join('\n') + '\n',
      'trips.txt': trips.join('\n') + '\n',
      'stop_times.txt': times.join('\n') + '\n'
    };
  }
  expectCapError(
    () => gtfsDiagramCountFeed(101),
    C.fromGtfs,
    'diagrams 101 > 100 (over limit by 1)',
    'fromGtfs: diagrams が 101 件なら理由つきで拒否'
  );

  // ---- 文字列フィールド長の上限 ----
  const overText = 'x'.repeat(1001);
  const limitText = 'x'.repeat(1000);
  function jsonWithText(set, value) {
    const data = C.sampleData();
    set(data, value);
    return JSON.stringify(data);
  }
  function expectExactCapError(makeInput, convert, detail, label) {
    let err = null;
    try { convert(makeInput()); } catch (e) { err = e; }
    ok(err instanceof Error && err.message === 'timetable exceeds import limits: ' + detail,
      label + (err ? ' (got: ' + err.message + ')' : ' (受理されてしまった)'));
  }
  const textFields = [
    ['lineName', 'lineName', (data, value) => { data.lineName = value; }, data => data.lineName],
    ['駅名', 'station 0 name', (data, value) => { data.stations[0].name = value; }, data => data.stations[0].name],
    ['種別名', 'type 0 name', (data, value) => { data.types[0].name = value; }, data => data.types[0].name],
    ['種別略称', 'type 0 abbr', (data, value) => { data.types[0].abbr = value; }, data => data.types[0].abbr],
    ['ダイヤ名', 'diagram 0 name', (data, value) => { data.diagrams[0].name = value; }, data => data.diagrams[0].name],
    ['列車番号', 'diagram 0 train 0 number', (data, value) => { data.diagrams[0].trains[0].number = value; }, data => data.diagrams[0].trains[0].number],
    ['列車名', 'diagram 0 train 0 name', (data, value) => { data.diagrams[0].trains[0].name = value; }, data => data.diagrams[0].trains[0].name],
    ['備考', 'diagram 0 train 0 note', (data, value) => { data.diagrams[0].trains[0].note = value; }, data => data.diagrams[0].trains[0].note]
  ];
  textFields.forEach(function (field) {
    expectExactCapError(
      () => jsonWithText(field[2], overText),
      C.importJSON,
      field[1] + ' length 1001 > 1000 (over limit by 1)',
      'importJSON: ' + field[0] + ' が 1001 字なら理由つきで拒否'
    );
    expectCapAccepted(
      () => jsonWithText(field[2], limitText),
      C.importJSON,
      data => field[3](data) === limitText,
      'importJSON: ' + field[0] + ' が 1000 字なら受理'
    );
  });
  expectExactCapError(
    () => oudiaCountText(2, 1, 1, 0).replace('Ekimei=駅0', 'Ekimei=' + overText),
    C.fromOudia,
    'station 0 name length 1001 > 1000 (over limit by 1)',
    'fromOudia: Ekimei が 1001 字なら理由つきで拒否'
  );
}


// ---- 書き出し側の上限 ----
{
  function expectExportExactCapError(convert, data, detail, label) {
    let err = null;
    try { convert(data); } catch (e) { err = e; }
    ok(err instanceof Error && err.message === 'timetable exceeds import limits: ' + detail,
      label + (err ? ' (got: ' + err.message + ')' : ' (書き出せてしまった)'));
  }

  const overNameData = C.sampleData();
  overNameData.stations[0].name = 'x'.repeat(1001);
  const overNameDetail = 'station 0 name length 1001 > 1000 (over limit by 1)';
  expectExportExactCapError(C.exportJSON, overNameData, overNameDetail,
    'exportJSON: 駅名が 1001 字なら取り込み側と同一文面で拒否');

  const countOverData = {
    lineName: '上限線',
    stations: Array.from({ length: 1001 }, (_, i) => ({ name: '駅' + i })),
    types: [{ name: '普通', abbr: '普', color: '#000000' }],
    diagrams: [{ name: '平日', trains: [] }]
  };
  expectExportExactCapError(C.exportJSON, countOverData, 'stations 1001 > 1000 (over limit by 1)',
    'exportJSON: stations が 1001 件なら取り込み側と同一文面で拒否');

  const limitNameData = C.sampleData();
  limitNameData.stations[0].name = 'x'.repeat(1000);
  deepEq(C.importJSON(C.exportJSON(limitNameData)), limitNameData,
    'exportJSON: 駅名がちょうど 1000 字なら書き出せ importJSON と往復一致');

  expectExportExactCapError(C.toGtfs, overNameData, overNameDetail,
    'toGtfs: 駅名が 1001 字なら取り込み側と同一文面で拒否');
  expectExportExactCapError(C.toGtfsZip, overNameData, overNameDetail,
    'toGtfsZip: 駅名が 1001 字なら取り込み側と同一文面で拒否');

  expectExportExactCapError(C.toOudia, overNameData, overNameDetail,
    'toOudia: 駅名が 1001 字なら取り込み側と同一文面で拒否');
  expectExportExactCapError(C.toOudia, countOverData, 'stations 1001 > 1000 (over limit by 1)',
    'toOudia: stations が 1001 件なら取り込み側と同一文面で拒否');
  eq(C.fromOudia(C.toOudia(limitNameData)).stations[0].name, limitNameData.stations[0].name,
    'toOudia: 駅名がちょうど 1000 字なら書き出せ fromOudia と往復一致');
}


// ---- localStorage 保存側が使う上限検査の公開 ----
{
  eq(typeof C.checkCounts, 'function', 'checkCounts: RailsCore から公開されている');

  let acceptedError = null;
  try { C.checkCounts(C.sampleData()); } catch (e) { acceptedError = e; }
  eq(acceptedError, null, 'checkCounts: 上限内のデータは合格');

  function expectCheckCountsError(data, detail, label) {
    let err = null;
    try { C.checkCounts(data); } catch (e) { err = e; }
    ok(err instanceof Error && err.message === 'timetable exceeds import limits: ' + detail,
      label + (err ? ' (got: ' + err.message + ')' : ' (合格してしまった)'));
  }

  const overStationName = C.sampleData();
  overStationName.stations[0].name = 'x'.repeat(1001);
  expectCheckCountsError(overStationName,
    'station 0 name length 1001 > 1000 (over limit by 1)',
    'checkCounts: 駅名が 1001 字なら理由つきで throw');

  const overStations = C.sampleData();
  overStations.stations = Array.from({ length: 1001 }, (_, i) => ({ name: '駅' + i }));
  expectCheckCountsError(overStations,
    'stations 1001 > 1000 (over limit by 1)',
    'checkCounts: stations が 1001 件なら理由つきで throw');
}


console.log(passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
