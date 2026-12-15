/**
 * Google 試算表雲端版本自動同步引擎 (SyncEngine)
 * 透過部署於試算表的 Google Apps Script Web App 達成跨裝置自動上傳／拉取與版本控制。
 */

window.SyncEngine = (() => {
  const CFG_KEY = 'saga_fukuoka_gsheet_sync_cfg_v1';
  const META_KEY = 'saga_fukuoka_gsheet_sync_meta_v1';
  const DEBOUNCE_MS = 1200;

  const runtime = {
    cfg: {
      scriptUrl: '',
      token: '',
      device: '',
      autoSync: true,
      pollIntervalSec: 30
    },
    meta: {
      lastRevision: 0,
      lastSyncedAt: '',
      lastUpdatedBy: '',
      dirty: false
    },
    status: 'unconfigured', // 'unconfigured' | 'idle' | 'pending' | 'syncing' | 'synced' | 'conflict' | 'error'
    statusMessage: '尚未綁定 Google 試算表',
    conflictInfo: null,
    suppressSchedule: false,
    inFlight: false,
    pendingTimer: null,
    pollTimer: null,
    callbacks: {
      onRemoteData: null,
      onStatusChange: null,
      getCurrentData: null,
      isModalOpen: null,
      notify: null
    }
  };

  function detectDefaultDeviceLabel() {
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|Android|Mobile/i.test(ua)) return '手機瀏覽器';
    return '桌面瀏覽器';
  }

  function loadStoredState(defaultCfg) {
    const baseCfg = {
      scriptUrl: (defaultCfg && defaultCfg.scriptUrl) || '',
      token: (defaultCfg && defaultCfg.token) || '',
      device: detectDefaultDeviceLabel(),
      autoSync: defaultCfg && typeof defaultCfg.autoSync === 'boolean' ? defaultCfg.autoSync : true,
      pollIntervalSec: (defaultCfg && Number(defaultCfg.pollIntervalSec)) || 30
    };
    try {
      const rawCfg = localStorage.getItem(CFG_KEY);
      if (rawCfg) {
        Object.assign(baseCfg, JSON.parse(rawCfg));
      }
    } catch {}
    if (!baseCfg.device) baseCfg.device = detectDefaultDeviceLabel();
    runtime.cfg = baseCfg;

    try {
      const rawMeta = localStorage.getItem(META_KEY);
      if (rawMeta) {
        Object.assign(runtime.meta, JSON.parse(rawMeta));
      }
    } catch {}
  }

  function persistConfig() {
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify(runtime.cfg));
    } catch {}
  }

  function persistMeta() {
    try {
      localStorage.setItem(META_KEY, JSON.stringify(runtime.meta));
    } catch {}
  }

  function applyQueryParamsFromUrl() {
    try {
      const urlObj = new URL(window.location.href);
      const syncParam = urlObj.searchParams.get('sync');
      if (!syncParam) return false;
      const cleanedUrl = syncParam.trim();
      if (!cleanedUrl) return false;
      const isNewUrl = runtime.cfg.scriptUrl !== cleanedUrl;
      runtime.cfg.scriptUrl = cleanedUrl;
      const tokenParam = urlObj.searchParams.get('token');
      if (tokenParam !== null) {
        runtime.cfg.token = tokenParam.trim();
      }
      if (isNewUrl) {
        runtime.cfg.autoSync = true;
      }
      persistConfig();
      return isNewUrl;
    } catch {
      return false;
    }
  }

  function emitStatus(status, message) {
    runtime.status = status;
    if (message !== undefined) runtime.statusMessage = message;
    if (typeof runtime.callbacks.onStatusChange === 'function') {
      runtime.callbacks.onStatusChange(getSnapshot());
    }
  }

  function formatShortTime(isoStr) {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      if (Number.isNaN(d.getTime())) return '';
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${hh}:${mm}`;
    } catch {
      return '';
    }
  }

  function buildSheetsPayload(data) {
    if (!data) return {};
    const dayMap = {};
    (data.days || []).forEach((d) => {
      dayMap[d.date] = d;
    });

    const itinerary = (data.items || []).map((it) => {
      const dayInfo = dayMap[it.date];
      const costText = it.cost && it.cost.amount != null ? `${it.cost.currency || 'JPY'} ${it.cost.amount}` : (it.cost && it.cost.note) || '待估';
      return [
        dayInfo ? `Day ${dayInfo.dayNum}` : '',
        it.date || '',
        it.startTime || '',
        it.durationMin || 0,
        it.category || '',
        it.title || '',
        it.address || '',
        costText,
        `${it.confirmed ? '已確認' : '待確認'}${it.locked ? ' / 鎖定' : ''}`,
        [it.parking, it.notes].filter(Boolean).join('｜')
      ];
    });

    const foodKindText = { food: '美食', dessert: '甜點・咖啡', sake: '酒類・酒吧' };
    const foods = (data.foodRecommendations || []).map((f) => [
      foodKindText[f.kind] || '美食',
      f.area || '',
      f.categoryTag || '',
      f.name || '',
      f.dayTip || '',
      f.mustEat || '',
      f.priceRange || '',
      f.hours || '',
      f.closedDay || '',
      f.address || ''
    ]);

    const souvenirs = (data.souvenirs || []).map((s) => [
      s.bought ? '✅ 已入手' : '⬜ 待採購',
      s.area || '',
      s.category || '',
      s.name || '',
      s.shop || '',
      s.priceRange || '',
      s.qtyNote || '',
      `${s.hours || ''}｜${s.closedDay || ''}`,
      s.highlight || ''
    ]);

    const stays = [
      ...(data.flights || []).map((fl) => [
        '航班',
        `${fl.label}（${fl.originCode}➔${fl.destCode}）`,
        `${fl.date} ${fl.time}`,
        fl.pricePerPerson != null ? `${fl.currency || 'TWD'} ${fl.pricePerPerson}/人` : '待補填',
        `${fl.airline || ''} ${fl.flightNo || ''}｜${fl.note || ''}`
      ]),
      ...(data.stays || []).map((st) => [
        '住宿',
        st.name || '',
        st.nightsLabel || '',
        `JPY ${Number(st.totalJpy || 0).toLocaleString()}`,
        `${st.plan || ''}｜${st.taxNote || ''}`
      ]),
      ...(data.extraFees || []).map((fe) => [
        '額外稅費',
        fe.title || '',
        '現地支付',
        `${fe.currency || 'JPY'} ${fe.amount || 0}`,
        fe.note || ''
      ])
    ];

    const checklists = [
      ...(data.preTripChecklist || []).map((t) => [
        '出發前待辦',
        t.checked ? '✅ 已完成' : '⬜ 待辦',
        t.stage || '',
        t.text || '',
        t.note || ''
      ]),
      ...(data.packingGroups || []).flatMap((g) =>
        (g.items || []).map((item) => [
          '行李清單',
          item.checked ? '✅ 已裝箱' : '⬜ 未裝',
          g.title || '',
          `${item.name || ''}（${item.qty || ''}）`,
          item.note || ''
        ])
      ),
      ...(data.manholes || []).map((m) => [
        '人孔蓋收集',
        m.checked ? '✅ 已拍攝' : '⬜ 待收集',
        `Day ${m.day}｜${m.city}`,
        m.character || '',
        m.spot || ''
      ])
    ];

    const overview = [
      ['旅程標題', (data.meta && data.meta.title) || '', (data.meta && data.meta.subtitle) || ''],
      ['日期範圍', `${(data.meta && data.meta.startDate) || ''} ～ ${(data.meta && data.meta.endDate) || ''}`, `${(data.days || []).length} 天（時區 ${(data.meta && data.meta.timezone) || 'Asia/Tokyo'}）`],
      ['旅伴人數', (data.meta && data.meta.travelerLabel) || '', `匯率 1 JPY = ${(data.meta && data.meta.exchangeRate) || ''}`],
      ['項目數量統計', `行程 ${(data.items || []).length} 筆｜美食 ${(data.foodRecommendations || []).length} 筆｜伴手禮 ${(data.souvenirs || []).length} 項`, `待辦 ${(data.preTripChecklist || []).length} 項｜人孔蓋 ${(data.manholes || []).length} 枚`]
    ];

    return { overview, itinerary, foods, souvenirs, stays, checklists };
  }

  function buildGetUrl(action) {
    const base = String(runtime.cfg.scriptUrl || '').trim();
    const sep = base.includes('?') ? '&' : '?';
    let url = `${base}${sep}action=${encodeURIComponent(action)}&_ts=${Date.now()}`;
    if (runtime.cfg.token) {
      url += `&token=${encodeURIComponent(runtime.cfg.token)}`;
    }
    return url;
  }

  async function requestJsonGet(action) {
    const res = await fetch(buildGetUrl(action), {
      method: 'GET',
      cache: 'no-store'
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json || typeof json !== 'object') throw new Error('試算表回傳格式異常');
    return json;
  }

  async function testConnection() {
    if (!isConfigured()) {
      return { ok: false, error: '請先填入 Google Apps Script 網頁應用程式網址' };
    }
    try {
      emitStatus('syncing', '測試連線中...');
      const resp = await requestJsonGet('status');
      if (!resp.ok) {
        emitStatus('error', resp.error || '連線失敗');
        return resp;
      }
      const msg = resp.hasData
        ? `連線成功（雲端目前為 v${resp.revision}）`
        : '連線成功（試算表尚未寫入行程，可點立即上傳）';
      emitStatus(runtime.meta.dirty ? 'pending' : 'synced', msg);
      return resp;
    } catch (err) {
      const msg = `連線失敗：${err.message}`;
      emitStatus('error', msg);
      return { ok: false, error: msg };
    }
  }

  async function pushNow({ force = false, silent = false } = {}) {
    if (!isConfigured()) {
      emitStatus('unconfigured', '尚未綁定 Google 試算表');
      return { ok: false, error: '尚未設定網址' };
    }
    if (runtime.inFlight) return { ok: false, error: '同步進行中' };

    const data = typeof runtime.callbacks.getCurrentData === 'function' ? runtime.callbacks.getCurrentData() : null;
    if (!data) return { ok: false, error: '無可同步的旅程資料' };

    runtime.inFlight = true;
    emitStatus('syncing', '正在同步至 Google 試算表...');
    try {
      const res = await fetch(String(runtime.cfg.scriptUrl || '').trim(), {
        method: 'POST',
        // 使用 text/plain 避免 Google Apps Script 遭遇瀏覽器 CORS preflight 阻擋
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'push',
          token: runtime.cfg.token || '',
          baseRevision: runtime.meta.lastRevision || 0,
          force: Boolean(force),
          device: runtime.cfg.device || detectDefaultDeviceLabel(),
          data,
          sheets: buildSheetsPayload(data)
        })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();

      if (json.conflict) {
        runtime.conflictInfo = json;
        emitStatus('conflict', `雲端已有更新版本 v${json.revision}（${json.updatedBy || '其他裝置'}）`);
        if (typeof runtime.callbacks.notify === 'function') {
          runtime.callbacks.notify(`⚠️ Google 試算表已有新版 v${json.revision}，請點上方自動同步狀態按鈕選擇保留版本`);
        }
        return json;
      }

      if (!json.ok) {
        throw new Error(json.error || '上傳失敗');
      }

      runtime.conflictInfo = null;
      runtime.meta.lastRevision = Number(json.revision || runtime.meta.lastRevision + 1);
      runtime.meta.lastSyncedAt = json.updatedAt || new Date().toISOString();
      runtime.meta.lastUpdatedBy = json.updatedBy || runtime.cfg.device;
      runtime.meta.dirty = false;
      persistMeta();

      const hhmm = formatShortTime(runtime.meta.lastSyncedAt);
      emitStatus('synced', `已同步 v${runtime.meta.lastRevision}${hhmm ? `（${hhmm}）` : ''}`);
      if (!silent && typeof runtime.callbacks.notify === 'function') {
        runtime.callbacks.notify(`☁️ 已同步至 Google 試算表（v${runtime.meta.lastRevision}）`);
      }
      return json;
    } catch (err) {
      emitStatus('error', `上傳失敗：${err.message}`);
      if (!silent && typeof runtime.callbacks.notify === 'function') {
        runtime.callbacks.notify(`⚠️ Google 試算表同步失敗：${err.message}`);
      }
      return { ok: false, error: err.message };
    } finally {
      runtime.inFlight = false;
    }
  }

  async function pullNow({ forceApply = false, silent = false } = {}) {
    if (!isConfigured()) {
      emitStatus('unconfigured', '尚未綁定 Google 試算表');
      return { ok: false, error: '尚未設定網址' };
    }
    if (runtime.inFlight) return { ok: false, error: '同步進行中' };

    runtime.inFlight = true;
    emitStatus('syncing', '正在從試算表拉取資料...');
    try {
      const resp = await requestJsonGet('pull');
      if (!resp.ok) throw new Error(resp.error || '拉取失敗');
      if (!resp.hasData || !resp.data || !Array.isArray(resp.data.items)) {
        emitStatus(runtime.meta.dirty ? 'pending' : 'idle', '試算表目前尚無備份資料，可點「立即上傳」寫入');
        return { ok: false, empty: true };
      }

      if (!forceApply && runtime.meta.dirty && resp.revision > runtime.meta.lastRevision) {
        runtime.conflictInfo = resp;
        emitStatus('conflict', `本機有未上傳變更，且雲端已有 v${resp.revision}`);
        if (typeof runtime.callbacks.notify === 'function') {
          runtime.callbacks.notify(`⚠️ 偵測到同步衝突，請點擊上方自動同步狀態按鈕決定採用版本`);
        }
        return { ok: false, conflict: true, ...resp };
      }

      runtime.suppressSchedule = true;
      try {
        if (typeof runtime.callbacks.onRemoteData === 'function') {
          runtime.callbacks.onRemoteData(resp.data, resp);
        }
      } finally {
        runtime.suppressSchedule = false;
      }

      runtime.conflictInfo = null;
      runtime.meta.lastRevision = Number(resp.revision || 0);
      runtime.meta.lastSyncedAt = resp.updatedAt || new Date().toISOString();
      runtime.meta.lastUpdatedBy = resp.updatedBy || '';
      runtime.meta.dirty = false;
      persistMeta();

      const hhmm = formatShortTime(runtime.meta.lastSyncedAt);
      emitStatus('synced', `已同步 v${runtime.meta.lastRevision}${hhmm ? `（${hhmm}）` : ''}`);
      if (!silent && typeof runtime.callbacks.notify === 'function') {
        runtime.callbacks.notify(`☁️ 已從 Google 試算表同步至 v${runtime.meta.lastRevision}`);
      }
      return resp;
    } catch (err) {
      emitStatus('error', `拉取失敗：${err.message}`);
      if (!silent && typeof runtime.callbacks.notify === 'function') {
        runtime.callbacks.notify(`⚠️ Google 試算表拉取失敗：${err.message}`);
      }
      return { ok: false, error: err.message };
    } finally {
      runtime.inFlight = false;
    }
  }

  async function checkRemote({ autoApply = true } = {}) {
    if (!isConfigured() || !runtime.cfg.autoSync || runtime.inFlight) return;
    if (typeof runtime.callbacks.isModalOpen === 'function' && runtime.callbacks.isModalOpen()) {
      return; // 使用者正開啟表單編輯中，暫緩背景拉取避免打斷輸入
    }
    try {
      const resp = await requestJsonGet('status');
      if (!resp.ok || !resp.hasData) return;
      const remoteRev = Number(resp.revision || 0);
      if (remoteRev > (runtime.meta.lastRevision || 0)) {
        if (autoApply && !runtime.meta.dirty) {
          await pullNow({ forceApply: false, silent: false });
        } else if (runtime.meta.dirty) {
          const pullResp = await requestJsonGet('pull');
          runtime.conflictInfo = pullResp;
          emitStatus('conflict', `雲端已有更新 v${remoteRev}（本機尚有未同步變更）`);
        }
      }
    } catch {
      // 背景輪詢靜默略過暫時性離線錯誤
    }
  }

  function schedulePush() {
    if (runtime.suppressSchedule) return;
    runtime.meta.dirty = true;
    persistMeta();

    if (!isConfigured()) {
      emitStatus('unconfigured', '尚未綁定 Google 試算表（目前僅存於此裝置）');
      return;
    }
    if (!runtime.cfg.autoSync) {
      emitStatus('pending', '已關閉自動同步（有未上傳變更）');
      return;
    }

    emitStatus('pending', '偵測到變更，即將自動同步至試算表...');
    clearTimeout(runtime.pendingTimer);
    runtime.pendingTimer = setTimeout(() => {
      pushNow({ force: false, silent: true });
    }, DEBOUNCE_MS);
  }

  function restartPolling() {
    clearInterval(runtime.pollTimer);
    runtime.pollTimer = null;
    const sec = Math.max(10, Number(runtime.cfg.pollIntervalSec) || 30);
    if (!isConfigured() || !runtime.cfg.autoSync) return;
    runtime.pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkRemote({ autoApply: true });
      }
    }, sec * 1000);
  }

  function updateConfig(nextCfg) {
    const prevUrl = runtime.cfg.scriptUrl;
    runtime.cfg = {
      ...runtime.cfg,
      ...nextCfg,
      scriptUrl: String(nextCfg.scriptUrl !== undefined ? nextCfg.scriptUrl : runtime.cfg.scriptUrl).trim(),
      token: String(nextCfg.token !== undefined ? nextCfg.token : runtime.cfg.token).trim(),
      device: String(nextCfg.device !== undefined ? nextCfg.device : runtime.cfg.device).trim() || detectDefaultDeviceLabel(),
      autoSync: Boolean(nextCfg.autoSync !== undefined ? nextCfg.autoSync : runtime.cfg.autoSync),
      pollIntervalSec: Math.max(10, Number(nextCfg.pollIntervalSec || runtime.cfg.pollIntervalSec || 30))
    };

    if (runtime.cfg.scriptUrl !== prevUrl) {
      runtime.meta.lastRevision = 0;
      runtime.meta.lastSyncedAt = '';
      runtime.conflictInfo = null;
      persistMeta();
    }
    persistConfig();
    restartPolling();

    if (!isConfigured()) {
      emitStatus('unconfigured', '尚未綁定 Google 試算表');
    } else if (runtime.meta.dirty && runtime.cfg.autoSync) {
      pushNow({ force: false, silent: true });
    } else {
      emitStatus(runtime.meta.lastRevision > 0 ? 'synced' : 'idle', runtime.meta.lastRevision > 0 ? `已設定・目前 v${runtime.meta.lastRevision}` : '已儲存試算表設定');
    }
  }

  function clearConfig() {
    clearTimeout(runtime.pendingTimer);
    clearInterval(runtime.pollTimer);
    runtime.cfg.scriptUrl = '';
    runtime.cfg.token = '';
    runtime.meta.lastRevision = 0;
    runtime.meta.lastSyncedAt = '';
    runtime.meta.lastUpdatedBy = '';
    runtime.conflictInfo = null;
    persistConfig();
    persistMeta();
    emitStatus('unconfigured', '已解除 Google 試算表綁定');
  }

  function isConfigured() {
    return Boolean(runtime.cfg.scriptUrl && /^https?:\/\//i.test(runtime.cfg.scriptUrl));
  }

  function buildShareUrl() {
    if (!isConfigured()) return '';
    const base = new URL(window.location.href);
    base.searchParams.set('sync', runtime.cfg.scriptUrl);
    if (runtime.cfg.token) {
      base.searchParams.set('token', runtime.cfg.token);
    } else {
      base.searchParams.delete('token');
    }
    return base.toString();
  }

  function getSnapshot() {
    return {
      configured: isConfigured(),
      cfg: { ...runtime.cfg },
      meta: { ...runtime.meta },
      status: runtime.status,
      statusMessage: runtime.statusMessage,
      conflictInfo: runtime.conflictInfo
    };
  }

  function init(options) {
    runtime.callbacks = { ...runtime.callbacks, ...(options || {}) };
    loadStoredState(options && options.defaultSyncConfig);
    const appliedFromUrl = applyQueryParamsFromUrl();

    if (!isConfigured()) {
      emitStatus('unconfigured', '尚未綁定 Google 試算表');
    } else {
      const hhmm = formatShortTime(runtime.meta.lastSyncedAt);
      const initialMsg = runtime.meta.lastRevision > 0 ? `已同步 v${runtime.meta.lastRevision}${hhmm ? `（${hhmm}）` : ''}` : '已綁定 Google 試算表';
      emitStatus(runtime.meta.dirty ? 'pending' : (runtime.meta.lastRevision > 0 ? 'synced' : 'idle'), initialMsg);
      restartPolling();
      checkRemote({ autoApply: true });
      if (appliedFromUrl && typeof runtime.callbacks.notify === 'function') {
        runtime.callbacks.notify('☁️ 已由分享連結自動設定 Google 試算表同步');
      }
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && isConfigured() && runtime.cfg.autoSync) {
        checkRemote({ autoApply: true });
      }
    });
  }

  return {
    init,
    schedulePush,
    pushNow,
    pullNow,
    checkRemote,
    testConnection,
    updateConfig,
    clearConfig,
    buildShareUrl,
    getSnapshot,
    formatShortTime
  };
})();
