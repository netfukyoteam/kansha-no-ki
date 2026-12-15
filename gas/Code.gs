/**
 * 感謝の木：投稿の受付と、承認済みの言葉の配信
 * Googleスプレッドシートの「拡張機能 → Apps Script」に貼り付けて使います。
 */
const SHEET_NAME = '投稿';
const HEADERS = ['受付日時', '投稿ID', 'お名前', '感謝の言葉', '承認', '運営メモ'];
const COL_APPROVE = 5;      // 「承認」列（E列）
const MAX_ITEMS = 300;      // サイトに渡す最大件数（新しい順）
const CACHE_KEY = 'approved';
const CACHE_SEC = 120;      // サイトへの配信キャッシュ（秒）

/* ---------- 初回だけ実行：シートを準備 ---------- */
function setup() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
    .setFontWeight('bold').setBackground('#e8f0da');
  sh.setFrozenRows(1);
  sh.setColumnWidth(1, 150); sh.setColumnWidth(2, 120); sh.setColumnWidth(3, 120);
  sh.setColumnWidth(4, 480); sh.setColumnWidth(5, 60);  sh.setColumnWidth(6, 200);
  sh.getRange('D:D').setWrap(true);
}

/* ---------- メニュー ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('感謝の木')
    .addItem('Excel（.xlsx）で書き出す', 'exportXlsx')
    .addItem('サイトの表示をすぐ更新する', 'clearCache')
    .addToUi();
}

/* 承認の変更をすぐサイトに反映 */
function onEdit(e) {
  if (e && e.range && e.range.getSheet().getName() === SHEET_NAME) clearCache();
}
function clearCache() { CacheService.getScriptCache().remove(CACHE_KEY); }

/* Excelファイルとしてダウンロード */
function exportXlsx() {
  const url = 'https://docs.google.com/spreadsheets/d/' + SpreadsheetApp.getActive().getId() + '/export?format=xlsx';
  const html = HtmlService.createHtmlOutput(
    '<p style="font-family:sans-serif">下のリンクからExcelファイルを保存してください。</p>' +
    '<p><a href="' + url + '" target="_blank" style="font-size:16px">感謝の木_投稿一覧.xlsx をダウンロード</a></p>'
  ).setWidth(360).setHeight(140);
  SpreadsheetApp.getUi().showModalDialog(html, 'Excelで書き出す');
}

/* ---------- 投稿の受付（サイトから送信） ---------- */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = JSON.parse(e.postData.contents || '{}');
    const message = clean(d.message, 400);
    if (!message) return json({ ok: false, error: 'empty' });
    const name = clean(d.name, 20);
    const id = clean(d.id, 40) || Utilities.getUuid();

    const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
    // 同じIDの二重送信は無視
    const last = sh.getLastRow();
    if (last > 1) {
      const ids = sh.getRange(2, 2, last - 1, 1).getValues().flat();
      if (ids.indexOf(id) !== -1) return json({ ok: true, id: id });
    }
    const row = last + 1;
    sh.getRange(row, 1, 1, 6).setValues([[new Date(), id, name, message, false, '']]);
    sh.getRange(row, COL_APPROVE).insertCheckboxes();
    return json({ ok: true, id: id });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- 承認済みの言葉を配信（サイトが読み込む） ---------- */
function doGet() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get(CACHE_KEY);
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);

  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
  const last = sh.getLastRow();
  let items = [];
  let total = 0;   // 承認済みの件数（サイトでは数字を出さず「感謝のしるし」の量に使う）
  if (last > 1) {
    const ok = sh.getRange(2, 1, last - 1, 5).getValues()
      .filter(r => r[4] === true && String(r[3]).trim());
    total = ok.length;
    items = ok.map(r => ({ id: String(r[1]), name: String(r[2]), message: String(r[3]) }))
      .reverse()
      .slice(0, MAX_ITEMS);
  }
  const body = JSON.stringify({ items: items, total: total });
  try { cache.put(CACHE_KEY, body, CACHE_SEC); } catch (e) {}
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- 共通 ---------- */
function clean(v, max) {
  let s = String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  s = s.slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;   // 数式として実行されないように
  return s;
}
function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
