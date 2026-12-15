/**
 * 2027 九州佐賀・福岡 7 日旅行規劃 — Google 試算表自動雙向同步腳本 (Apps Script)
 *
 * 【部署步驟】
 * 1. 新建一個 Google 試算表（Google Sheets）。
 * 2. 點擊上方選單「擴充功能」➔「Apps Script」。
 * 3. 清空預設程式碼，將本檔案完整貼上並按下 Ctrl+S 儲存。
 * 4. 點擊右上角「部署」➔「新增部署」➔ 類型選「網頁應用程式 (Web App)」。
 *    - 執行身分：我（您的 Google 帳號）
 *    - 誰可以存取：任何人（含匿名使用者；若想多一層保護可於下方設定 SYNC_TOKEN）
 * 5. 複製產生的「網頁應用程式網址 (.../exec)」，貼回旅行網站的「☁️ 試算表同步」設定即完成！
 */

// 選填：若想限制只有知道密鑰的人能同步，請改成自訂密碼字串（需與網站內設定一致）；留空代表不設密碼
const SYNC_TOKEN = '';

const STATE_SHEET_NAME = '_SYNC_STATE';
const CHUNK_SIZE = 40000; // 避開 Google 試算表單一儲存格 50,000 字元上限

const THEME = {
  paper: '#FFFCF6',
  ink: '#3E3A39',
  coral: '#F2A497',
  yellow: '#F6D27A',
  aqua: '#A8D3E6',
  green: '#B9DAA5'
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🗾 九州行程同步')
    .addItem('📊 查看目前同步版本資訊', 'showSyncInfoDialog')
    .addToUi();
}

function showSyncInfoDialog() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const state = readSyncState_(ss);
  SpreadsheetApp.getUi().alert(
    '雲端試算表同步狀態',
    '目前版本：v' + state.revision + '\n最後更新時間：' + (state.updatedAt || '尚未同步') + '\n來源裝置：' + (state.updatedBy || '—'),
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function validateToken_(token) {
  if (!SYNC_TOKEN) return true;
  return String(token || '') === SYNC_TOKEN;
}

function getOrCreateStateSheet_(ss) {
  let sh = ss.getSheetByName(STATE_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(STATE_SHEET_NAME);
    sh.getRange('A1:B5').setValues([
      ['key', 'value'],
      ['revision', 0],
      ['updatedAt', ''],
      ['updatedBy', ''],
      ['chunkCount', 0]
    ]);
    sh.hideSheet();
  }
  return sh;
}

function readSyncState_(ss) {
  const sh = getOrCreateStateSheet_(ss);
  const revision = Number(sh.getRange('B2').getValue() || 0);
  const updatedAt = String(sh.getRange('B3').getValue() || '');
  const updatedBy = String(sh.getRange('B4').getValue() || '');
  const chunkCount = Number(sh.getRange('B5').getValue() || 0);

  let data = null;
  if (chunkCount > 0) {
    const vals = sh.getRange(6, 2, chunkCount, 1).getValues();
    const rawJson = vals.map((r) => String(r[0] || '')).join('');
    if (rawJson) {
      try {
        data = JSON.parse(rawJson);
      } catch (err) {
        data = null;
      }
    }
  }
  return {
    revision: revision,
    updatedAt: updatedAt,
    updatedBy: updatedBy,
    hasData: Boolean(data),
    data: data
  };
}

function writeSyncState_(ss, revision, updatedAt, updatedBy, dataObj) {
  const sh = getOrCreateStateSheet_(ss);
  const rawJson = JSON.stringify(dataObj || {});
  const chunks = [];
  for (let i = 0; i < rawJson.length; i += CHUNK_SIZE) {
    chunks.push([ 'chunk_' + chunks.length, rawJson.slice(i, i + CHUNK_SIZE) ]);
  }
  if (chunks.length === 0) chunks.push(['chunk_0', '{}']);

  sh.getRange('A1:B5').setValues([
    ['key', 'value'],
    ['revision', revision],
    ['updatedAt', updatedAt],
    ['updatedBy', updatedBy],
    ['chunkCount', chunks.length]
  ]);

  const maxRows = sh.getMaxRows();
  if (maxRows > 5) {
    sh.getRange(6, 1, maxRows - 5, 2).clearContent();
  }
  sh.getRange(6, 1, chunks.length, 2).setValues(chunks);
  if (!sh.isSheetHidden()) sh.hideSheet();
}

function writeReadableSheet_(ss, name, headerColor, headers, rows) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
  }
  sh.clearContents();
  sh.clearFormats();

  const totalCols = headers.length;
  const allRows = [headers].concat(rows || []);
  sh.getRange(1, 1, allRows.length, totalCols).setValues(allRows);

  const headerRange = sh.getRange(1, 1, 1, totalCols);
  headerRange
    .setBackground(headerColor || THEME.yellow)
    .setFontColor(THEME.ink)
    .setFontWeight('bold')
    .setWrap(true)
    .setVerticalAlignment('middle');

  if (allRows.length > 1) {
    sh.getRange(2, 1, allRows.length - 1, totalCols)
      .setBackground(THEME.paper)
      .setFontColor(THEME.ink)
      .setWrap(true)
      .setVerticalAlignment('top');
  }

  sh.getRange(1, 1, allRows.length, totalCols).setBorder(true, true, true, true, true, true, '#B7AEA6', SpreadsheetApp.BorderStyle.SOLID);
  sh.setFrozenRows(1);

  for (let c = 1; c <= totalCols; c++) {
    sh.autoResizeColumn(c);
    if (sh.getColumnWidth(c) > 360) sh.setColumnWidth(c, 360);
    if (sh.getColumnWidth(c) < 85) sh.setColumnWidth(c, 85);
  }
}

function updateHumanSheets_(ss, payload, revision, updatedAt, updatedBy) {
  const sheets = payload && payload.sheets ? payload.sheets : null;
  if (!sheets) return;

  const overviewRows = (sheets.overview || []).concat([
    ['試算表同步版本', 'v' + revision, '系統自動維護'],
    ['最後更新時間 (UTC)', updatedAt, updatedBy || '網頁端']
  ]);
  writeReadableSheet_(ss, '總覽與版本', THEME.yellow, ['項目', '內容', '備註'], overviewRows);

  if (sheets.itinerary) {
    writeReadableSheet_(
      ss,
      '每日行程',
      THEME.aqua,
      ['天數', '日期', '時間', '時長(分)', '類別', '名稱', '地點/地址', '費用', '狀態', '停車與備註'],
      sheets.itinerary
    );
  }

  if (sheets.foods) {
    writeReadableSheet_(
      ss,
      '美食甜點酒類',
      THEME.coral,
      ['分類', '地區', '標籤', '名稱', '適合時段', '推薦亮點', '價位', '營業時間', '公休提醒', '地址'],
      sheets.foods
    );
  }

  if (sheets.souvenirs) {
    writeReadableSheet_(
      ss,
      '伴手禮清單',
      THEME.green,
      ['已入手', '地區', '品類', '名稱', '購買店鋪', '參考價格', '採購備忘', '營業與提醒', '特色說明'],
      sheets.souvenirs
    );
  }

  if (sheets.stays) {
    writeReadableSheet_(
      ss,
      '住宿與費用',
      THEME.aqua,
      ['區塊', '名稱', '期間/日期', '金額', '說明'],
      sheets.stays
    );
  }

  if (sheets.checklists) {
    writeReadableSheet_(
      ss,
      '待辦行李人孔蓋',
      THEME.yellow,
      ['清單類型', '狀態', '分組/城市', '項目名稱', '備註/位置'],
      sheets.checklists
    );
  }

  // 移除新建試算表時的空白「工作表1」
  const defaultSheet = ss.getSheetByName('工作表1') || ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 2) {
    try {
      ss.deleteSheet(defaultSheet);
    } catch (e) {}
  }
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  if (!validateToken_(params.token)) {
    return jsonOut_({ ok: false, error: '同步密鑰 (token) 不正確' });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const action = String(params.action || 'status');
  const state = readSyncState_(ss);

  if (action === 'status') {
    return jsonOut_({
      ok: true,
      revision: state.revision,
      updatedAt: state.updatedAt,
      updatedBy: state.updatedBy,
      hasData: state.hasData
    });
  }

  if (action === 'pull') {
    return jsonOut_({
      ok: true,
      revision: state.revision,
      updatedAt: state.updatedAt,
      updatedBy: state.updatedBy,
      hasData: state.hasData,
      data: state.data
    });
  }

  return jsonOut_({ ok: false, error: '不支援的 GET action：' + action });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const raw = (e && e.postData && e.postData.contents) || '{}';
    const payload = JSON.parse(raw);

    if (!validateToken_(payload.token)) {
      return jsonOut_({ ok: false, error: '同步密鑰 (token) 不正確' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const current = readSyncState_(ss);
    const baseRevision = Number(payload.baseRevision || 0);
    const force = Boolean(payload.force);

    if (!force && current.revision > 0 && baseRevision < current.revision) {
      return jsonOut_({
        ok: false,
        conflict: true,
        revision: current.revision,
        updatedAt: current.updatedAt,
        updatedBy: current.updatedBy,
        data: current.data,
        error: '試算表已有更新版本 (v' + current.revision + ')'
      });
    }

    const nextRevision = current.revision + 1;
    const nowIso = new Date().toISOString();
    const updatedBy = String(payload.device || '網頁端');

    writeSyncState_(ss, nextRevision, nowIso, updatedBy, payload.data);
    updateHumanSheets_(ss, payload, nextRevision, nowIso, updatedBy);

    return jsonOut_({
      ok: true,
      revision: nextRevision,
      updatedAt: nowIso,
      updatedBy: updatedBy
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (e2) {}
  }
}
