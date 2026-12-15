/**
 * 2027 九州佐賀・福岡 7 日旅行規劃主控模組
 */

(() => {
  const SEED = window.TRIP_DATA;
  const CURRENT_SCHEMA_VERSION = 2;
  const DRAFT_KEY = 'saga_fukuoka_trip_planner_v7';
  const LEGACY_DRAFT_KEYS = [
    'saga_fukuoka_trip_planner_v6',
    'saga_fukuoka_trip_planner_v5',
    'saga_fukuoka_trip_planner_v4'
  ];
  const PRE_IMPORT_BACKUP_KEY = 'saga_fukuoka_pre_import_backup_v1';
  const MAX_UNDO = 25;

  const PAGE_PANEL_IDS = {
    planner: 'plannerPage',
    expenses: 'expensespage',
    stays: 'stayspage',
    food: 'foodpage',
    souvenirs: 'souvenirspage',
    manholes: 'manholespage',
    packing: 'packingpage'
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function isPlainObject(val) {
    return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
  }

  function formatVerifiedLabel(verifiedAt) {
    const clean = typeof verifiedAt === 'string' ? verifiedAt.trim() : '';
    return clean ? `最後核對：${clean}` : '尚未標示（出發前再確認）';
  }

  function formatVerifiedShort(verifiedAt) {
    const clean = typeof verifiedAt === 'string' ? verifiedAt.trim() : '';
    return clean ? `最後核對 ${clean}` : '核對日：出發前再確認';
  }

  /**
   * 向前相容的草稿與匯入資料遷移器：補齊缺漏欄位與預設值，不改動既有行程日期、時間與金額。
   */
  function migrateTripData(rawObj) {
    const base = clone(SEED);
    if (!isPlainObject(rawObj)) {
      return base;
    }

    const incomingVer = Number(rawObj.schemaVersion || (rawObj.meta && rawObj.meta.schemaVersion) || 0);
    const next = {
      ...base,
      ...rawObj,
      meta: {
        ...base.meta,
        ...(isPlainObject(rawObj.meta) ? rawObj.meta : {})
      }
    };

    if (!(Number.isFinite(Number(next.meta.exchangeRate)) && Number(next.meta.exchangeRate) > 0)) {
      next.meta.exchangeRate = base.meta.exchangeRate;
    }
    if (!next.meta.timezone) next.meta.timezone = base.meta.timezone;
    if (!next.meta.localCurrency) next.meta.localCurrency = base.meta.localCurrency;
    if (!next.meta.settlementCurrency) next.meta.settlementCurrency = base.meta.settlementCurrency;

    next.days = Array.isArray(rawObj.days) && rawObj.days.length > 0
      ? rawObj.days.map((d, i) => ({
          ...(base.days[i] || {}),
          ...(isPlainObject(d) ? d : {})
        }))
      : base.days;

    next.items = Array.isArray(rawObj.items)
      ? rawObj.items.filter(isPlainObject).map((it, idx) => {
          const costObj = isPlainObject(it.cost) ? it.cost : {};
          return {
            ...it,
            id: String(it.id || `item-migrated-${idx}`),
            date: String(it.date || (next.days[0] && next.days[0].date) || '2027-04-20'),
            startTime: String(it.startTime || '09:00'),
            durationMin: Math.max(5, Number(it.durationMin) || 30),
            category: String(it.category || 'spot'),
            title: String(it.title || '未命名行程'),
            address: String(it.address || ''),
            transportMode: String(it.transportMode || 'walk'),
            segments: Array.isArray(it.segments) ? it.segments : [],
            cost: {
              unitType: costObj.unitType || 'tbd',
              amount: costObj.amount === undefined ? null : costObj.amount,
              currency: costObj.currency || 'JPY',
              status: costObj.status || (costObj.amount != null ? 'confirmed' : 'tbd'),
              note: costObj.note || ''
            },
            locked: Boolean(it.locked),
            confirmed: Boolean(it.confirmed),
            notes: String(it.notes || ''),
            verificationNote: String(it.verificationNote || ''),
            verifiedAt: typeof it.verifiedAt === 'string' ? it.verifiedAt.trim() : ''
          };
        })
      : base.items;

    next.flights = Array.isArray(rawObj.flights)
      ? rawObj.flights.filter(isPlainObject).map((fl, i) => ({
          ...(base.flights[i] || {}),
          ...fl,
          verifiedAt: typeof fl.verifiedAt === 'string' ? fl.verifiedAt.trim() : ''
        }))
      : base.flights;

    next.stays = Array.isArray(rawObj.stays)
      ? rawObj.stays.filter(isPlainObject).map((st, i) => ({
          ...(base.stays[i] || {}),
          ...st,
          totalJpy: Number(st.totalJpy) || 0,
          perPersonJpy: Number(st.perPersonJpy) || 0,
          reminders: Array.isArray(st.reminders) ? st.reminders : [],
          verifiedAt: typeof st.verifiedAt === 'string' ? st.verifiedAt.trim() : ''
        }))
      : base.stays;

    next.extraFees = Array.isArray(rawObj.extraFees) ? rawObj.extraFees.filter(isPlainObject) : base.extraFees;
    next.preTripChecklist = Array.isArray(rawObj.preTripChecklist)
      ? rawObj.preTripChecklist.filter(isPlainObject).map((t, i) => ({
          id: String(t.id || `todo-${i}`),
          stage: String(t.stage || '待辦'),
          text: String(t.text || ''),
          checked: Boolean(t.checked),
          note: String(t.note || '')
        }))
      : base.preTripChecklist;

    next.packingGroups = Array.isArray(rawObj.packingGroups)
      ? rawObj.packingGroups.filter(isPlainObject).map((grp, gi) => ({
          id: String(grp.id || `pack-${gi}`),
          title: String(grp.title || `分類 ${gi + 1}`),
          colorKey: String(grp.colorKey || 'yellow'),
          items: Array.isArray(grp.items)
            ? grp.items.filter(isPlainObject).map((item, ii) => ({
                id: String(item.id || `pk-${gi}-${ii}`),
                name: String(item.name || ''),
                qty: String(item.qty || '1 份'),
                note: String(item.note || ''),
                checked: Boolean(item.checked)
              }))
            : []
        }))
      : base.packingGroups;

    next.gasStations = Array.isArray(rawObj.gasStations) ? rawObj.gasStations.filter(isPlainObject) : base.gasStations;
    next.transitGuide = Array.isArray(rawObj.transitGuide) ? rawObj.transitGuide.filter(isPlainObject) : base.transitGuide;

    next.foodRecommendations = Array.isArray(rawObj.foodRecommendations)
      ? rawObj.foodRecommendations.filter(isPlainObject).map((f, idx) => ({
          ...f,
          id: String(f.id || `food-${idx}`),
          kind: ['food', 'dessert', 'sake'].includes(f.kind) ? f.kind : 'food',
          area: String(f.area || '其他地區'),
          categoryTag: String(f.categoryTag || '美食推薦'),
          name: String(f.name || '未命名店家'),
          dayTip: String(f.dayTip || ''),
          mustEat: String(f.mustEat || ''),
          priceRange: String(f.priceRange || ''),
          hours: String(f.hours || ''),
          closedDay: String(f.closedDay || ''),
          address: String(f.address || ''),
          verifiedAt: typeof f.verifiedAt === 'string' ? f.verifiedAt.trim() : ''
        }))
      : base.foodRecommendations;

    next.souvenirs = Array.isArray(rawObj.souvenirs)
      ? rawObj.souvenirs.filter(isPlainObject).map((s, idx) => ({
          ...s,
          id: String(s.id || `souv-${idx}`),
          area: String(s.area || '其他地區'),
          category: String(s.category || '伴手禮'),
          name: String(s.name || '未命名商品'),
          shop: String(s.shop || ''),
          priceRange: String(s.priceRange || ''),
          hours: String(s.hours || ''),
          closedDay: String(s.closedDay || ''),
          qtyNote: String(s.qtyNote || ''),
          highlight: String(s.highlight || ''),
          address: String(s.address || ''),
          bought: Boolean(s.bought),
          verifiedAt: typeof s.verifiedAt === 'string' ? s.verifiedAt.trim() : ''
        }))
      : base.souvenirs;

    next.manholes = Array.isArray(rawObj.manholes)
      ? rawObj.manholes.filter(isPlainObject).map((m, idx) => ({
          id: String(m.id || `mh-${idx}`),
          day: Number(m.day) || 1,
          city: String(m.city || ''),
          character: String(m.character || ''),
          spot: String(m.spot || ''),
          lat: m.lat,
          lng: m.lng,
          checked: Boolean(m.checked)
        }))
      : base.manholes;

    next.syncConfig = isPlainObject(rawObj.syncConfig) ? rawObj.syncConfig : base.syncConfig;

    next.schemaVersion = CURRENT_SCHEMA_VERSION;
    return next;
  }

  function validateImportedTripJson(parsed) {
    if (!isPlainObject(parsed)) {
      return { valid: false, error: '檔案根層必須為 JSON 物件' };
    }
    if (!Array.isArray(parsed.days) || parsed.days.length === 0) {
      return { valid: false, error: '缺少有效的 days 日期陣列' };
    }
    for (let i = 0; i < parsed.days.length; i += 1) {
      const d = parsed.days[i];
      if (!isPlainObject(d) || !/^\d{4}-\d{2}-\d{2}$/.test(String(d.date || '')) || typeof d.title !== 'string') {
        return { valid: false, error: `days 第 ${i + 1} 筆缺少 YYYY-MM-DD 日期或標題` };
      }
    }
    if (!Array.isArray(parsed.items)) {
      return { valid: false, error: '缺少有效的 items 行程陣列' };
    }
    for (let i = 0; i < parsed.items.length; i += 1) {
      const it = parsed.items[i];
      if (!isPlainObject(it) || !String(it.title || '').trim()) {
        return { valid: false, error: `items 第 ${i + 1} 筆缺少名稱` };
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(it.date || ''))) {
        return { valid: false, error: `行程「${it.title}」缺少合法 YYYY-MM-DD 日期` };
      }
      if (!/^\d{1,2}:\d{2}$/.test(String(it.startTime || ''))) {
        return { valid: false, error: `行程「${it.title}」缺少合法 HH:MM 開始時間` };
      }
      if (it.durationMin != null && !(Number.isFinite(Number(it.durationMin)) && Number(it.durationMin) > 0)) {
        return { valid: false, error: `行程「${it.title}」的時長必須為正數` };
      }
    }
    if (parsed.meta != null && !isPlainObject(parsed.meta)) {
      return { valid: false, error: 'meta 欄位格式不正確' };
    }
    if (parsed.meta && parsed.meta.exchangeRate != null && !(Number.isFinite(Number(parsed.meta.exchangeRate)) && Number(parsed.meta.exchangeRate) > 0)) {
      return { valid: false, error: 'meta.exchangeRate 必須為正數' };
    }

    const arrayKeys = [
      'flights',
      'stays',
      'extraFees',
      'preTripChecklist',
      'packingGroups',
      'gasStations',
      'transitGuide',
      'foodRecommendations',
      'souvenirs',
      'manholes'
    ];
    for (const key of arrayKeys) {
      if (parsed[key] != null) {
        if (!Array.isArray(parsed[key]) || parsed[key].some((entry) => !isPlainObject(entry))) {
          return { valid: false, error: `${key} 欄位格式必須為物件陣列` };
        }
      }
    }
    if (Array.isArray(parsed.packingGroups)) {
      for (const grp of parsed.packingGroups) {
        if (grp.items != null && !Array.isArray(grp.items)) {
          return { valid: false, error: 'packingGroups.items 必須為陣列' };
        }
      }
    }
    return { valid: true };
  }

  function loadInitialData() {
    const keysToCheck = [DRAFT_KEY, ...LEGACY_DRAFT_KEYS];
    for (const key of keysToCheck) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (isPlainObject(parsed) && Array.isArray(parsed.items) && Array.isArray(parsed.days)) {
          return migrateTripData(parsed);
        }
      } catch {
        // 若單一草稿損毀則略過不覆寫，繼續嘗試下一來源
      }
    }
    return migrateTripData(null);
  }

  const state = {
    data: loadInitialData(),
    activePage: 'planner', // 'planner' | 'expenses' | 'stays' | 'food' | 'souvenirs' | 'manholes' | 'packing'
    activeDayDate: null,
    calendarView: 'timeline', // 'timeline' | 'week'
    currency: 'JPY', // 'JPY' | 'TWD'
    showBudget: false, // 預設隱藏總花費
    reduceMotion: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    focusedItemId: null,
    mapPurpose: 'fit', // 'fit' | 'preview'
    mapProvider: 'custom',
    routePanelExpanded: true,
    foodSearch: '',
    foodDayFilter: 'all',
    foodAreaFilter: 'all',
    foodKindFilter: 'all',
    souvenirSearch: '',
    souvenirBoughtFilter: 'all', // 'all' | 'todo' | 'bought'
    souvenirAreaFilter: 'all',
    souvenirCategoryFilter: 'all',
    packSearch: '',
    packFilter: 'all', // 'all' | 'todo' | 'done'
    undoStack: []
  };

  state.activeDayDate = state.data.days[0] ? state.data.days[0].date : '2027-04-20';

  let toastTimer = null;
  let timelineScaleRange = { minStart: 480, maxEnd: 1320 };
  let scrollRaf = null;
  let lastBouncedDate = null;

  function saveDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(state.data));
    } catch {
      // 忽略私密模式限制
    }
    if (window.SyncEngine) {
      window.SyncEngine.schedulePush();
    }
  }

  function pushUndoSnapshot() {
    state.undoStack.push(clone(state.data));
    if (state.undoStack.length > MAX_UNDO) {
      state.undoStack.shift();
    }
    updateUndoButton();
  }

  function updateUndoButton() {
    const btn = document.getElementById('undoBtn');
    if (btn) btn.disabled = state.undoStack.length === 0;
  }

  function undoLastAction() {
    if (state.undoStack.length === 0) return;
    state.data = state.undoStack.pop();
    saveDraft();
    updateUndoButton();
    renderAll();
    showToast('已復原上一步操作');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    el.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => {
        el.hidden = true;
      }, 210);
    }, 3800);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getActiveDay() {
    return state.data.days.find((d) => d.date === state.activeDayDate) || state.data.days[0];
  }

  function getDayItems(date) {
    return ScheduleEngine.sortDayItems(state.data.items, date);
  }

  // ==================== 頁首、倒數計時與航班 ====================
  function renderHeroAndFlights() {
    const meta = state.data.meta;
    const days = state.data.days;
    const spotsCount = state.data.items.filter((i) => i.category !== 'transport').length;

    const brandBox = document.getElementById('brandIlluContainer');
    if (brandBox) {
      brandBox.innerHTML = TripIllustrations.getBrandBannerSvg(meta);
    }

    const titleEl = document.getElementById('tripTitle');
    const subEl = document.getElementById('tripSubtitle');
    const pillsEl = document.getElementById('tripMetaPills');

    if (titleEl) titleEl.textContent = meta.title;
    if (subEl) subEl.textContent = meta.subtitle;
    if (pillsEl) {
      const startShort = days[0] ? days[0].date.replace(/-/g, '.') : meta.startDate;
      const endShort = days[days.length - 1] ? days[days.length - 1].date.slice(5).replace('-', '.') : '';
      const nights = Math.max(0, days.length - 1);
      pillsEl.innerHTML = `
        <span class="meta-pill">📅 ${escapeHtml(startShort)}–${escapeHtml(endShort)}（${days.length} 天 ${nights} 夜）</span>
        <span class="meta-pill">📍 ${spotsCount} 個行程地標</span>
        <span class="meta-pill">👥 ${escapeHtml(meta.travelerLabel)}</span>
        <span class="meta-pill">🕒 時區 ${escapeHtml(meta.timezone)} (${escapeHtml(meta.utcOffsetLabel)})</span>
      `;
    }

    updateCountdown();
    renderFlights();
    updateHeaderTotalCost();
  }

  function updateCountdown() {
    const digitsEl = document.getElementById('countdownDigits');
    const subEl = document.getElementById('countdownSub');
    if (!digitsEl || !subEl) return;

    const target = new Date(state.data.meta.departureTargetISO);
    const now = new Date();
    const diffMs = target.getTime() - now.getTime();

    if (Number.isNaN(target.getTime())) {
      digitsEl.innerHTML = '<strong>待設定日期</strong>';
      return;
    }

    if (diffMs <= 0) {
      digitsEl.innerHTML = '<strong style="color:var(--green-deep);">🎉 旅程進行中／已出發！</strong>';
      subEl.textContent = `目標抵達：${state.data.meta.startDate} 11:20 (JST)`;
      return;
    }

    const totalMin = Math.floor(diffMs / 60000);
    const days = Math.floor(totalMin / 1440);
    const hours = Math.floor((totalMin % 1440) / 60);
    const mins = totalMin % 60;

    digitsEl.innerHTML = `
      <span class="cd-unit"><strong>${days}</strong><span>天</span></span>
      <span class="cd-unit"><strong>${String(hours).padStart(2, '0')}</strong><span>時</span></span>
      <span class="cd-unit"><strong>${String(mins).padStart(2, '0')}</strong><span>分</span></span>
    `;
    subEl.textContent = `目標：${state.data.meta.startDate} 11:20 抵達福岡機場 (JST)`;
  }

  function renderFlights() {
    const strip = document.getElementById('flightsStrip');
    if (!strip) return;
    strip.innerHTML = state.data.flights
      .map((fl) => {
        const priceText =
          fl.pricePerPerson != null
            ? `NT$${Number(fl.pricePerPerson).toLocaleString()} /人（${state.data.meta.travelers}人 NT$${(
                fl.pricePerPerson * state.data.meta.travelers
              ).toLocaleString()}）`
            : '票價待補填';
        return `
          <article class="flight-card">
            <div class="flight-card-head">
              <div class="flight-badge-group">
                <span class="flight-dir-badge">✈️ ${escapeHtml(fl.label)}</span>
                <span class="status-badge ${fl.status === 'confirmed' ? '' : 'is-est'}">
                  ${escapeHtml(fl.airline)}｜${escapeHtml(fl.flightNo)}
                </span>
              </div>
              <button type="button" class="mini-action-btn" data-edit-flight="${escapeHtml(fl.id)}">編輯航班</button>
            </div>
            <div class="flight-route-line">
              <span>${escapeHtml(fl.originCode)} ➔ ${escapeHtml(fl.destCode)}</span>
              <span class="flight-time-tag">${escapeHtml(fl.date.slice(5).replace('-', '/'))} ${escapeHtml(fl.time)} ${escapeHtml(fl.timeRole)}</span>
            </div>
            <div class="flight-meta-line">
              <span>💳 ${escapeHtml(priceText)}</span>
              <span>📝 ${escapeHtml(fl.note)}</span>
              <span><span class="verified-date-pill ${fl.verifiedAt ? 'is-verified' : ''}">🗓 ${escapeHtml(formatVerifiedLabel(fl.verifiedAt))}</span></span>
            </div>
          </article>
        `;
      })
      .join('');

    strip.querySelectorAll('[data-edit-flight]').forEach((btn) => {
      btn.addEventListener('click', () => openFlightModal(btn.dataset.editFlight, btn));
    });
  }

  function updateHeaderTotalCost() {
    const el = document.getElementById('headerTotalCost');
    const eyeBtn = document.getElementById('toggleBudgetBtn');
    const currBtn = document.getElementById('currencyToggleBtn');
    if (currBtn) {
      currBtn.innerHTML = `幣別：<strong>${state.currency}</strong>`;
    }
    if (!el) return;
    if (!state.showBudget) {
      el.textContent = '•••••';
      if (eyeBtn) eyeBtn.setAttribute('aria-pressed', 'false');
      return;
    }
    if (eyeBtn) eyeBtn.setAttribute('aria-pressed', 'true');
    const exp = ScheduleEngine.computeExpenses(state.data, state.data.items);
    if (state.currency === 'TWD') {
      el.textContent = `NT$${exp.grandTotalTwd.toLocaleString()} 起`;
    } else {
      el.textContent = `¥${exp.totalJpyAll.toLocaleString()}${exp.confirmedTwdNative ? ` + NT$${exp.confirmedTwdNative}` : ''}`;
    }
  }

  // ==================== 日期軌道與小插圖動畫 ====================
  function renderDateBar(animateTransition = false) {
    const days = state.data.days;
    const grid = document.getElementById('dateStationsGrid');
    const mover = document.getElementById('dateIllustMover');
    const monthLabel = document.getElementById('calendarMonthLabel');
    if (!grid || !mover) return;

    grid.style.setProperty('--day-count', days.length);
    const activeDay = getActiveDay();
    if (monthLabel && activeDay) {
      const [y, m] = activeDay.date.split('-');
      monthLabel.textContent = `${y} 年 ${Number(m)} 月`;
    }

    const activeIdx = Math.max(
      0,
      days.findIndex((d) => d.date === state.activeDayDate)
    );
    const pct = ((activeIdx + 0.5) / Math.max(1, days.length)) * 100;

    mover.innerHTML = TripIllustrations.getDayIllustrationSvg(activeDay, getDayItems(activeDay.date));
    mover.style.left = `${pct}%`;

    if (animateTransition && !state.reduceMotion) {
      mover.classList.remove('is-sliding');
      void mover.offsetWidth;
      mover.classList.add('is-sliding');
    }

    grid.innerHTML = days
      .map((d) => {
        const isActive = d.date === state.activeDayDate;
        const shouldBounce = animateTransition && isActive && lastBouncedDate === d.date && !state.reduceMotion;
        return `
          <button
            type="button"
            class="date-station-btn ${isActive ? 'active' : ''} ${shouldBounce ? 'is-bouncing' : ''}"
            role="tab"
            aria-selected="${isActive}"
            tabindex="${isActive ? '0' : '-1'}"
            data-day-date="${escapeHtml(d.date)}"
            title="Day ${d.dayNum} ${escapeHtml(d.title)}"
          >
            <span class="station-dot">${d.dayNum}</span>
            <span class="station-meta">${escapeHtml(d.shortDate)}</span>
            <span class="station-weekday">${escapeHtml(d.weekdayLabel)}</span>
          </button>
        `;
      })
      .join('');

    const selectDay = (nextDate, restoreTabFocus = false) => {
      if (nextDate === state.activeDayDate) return;
      state.activeDayDate = nextDate;
      lastBouncedDate = nextDate;
      state.focusedItemId = null;
      state.mapPurpose = 'fit';
      renderDateBar(true);
      renderCalendarBody();
      renderRoutePanel();
      updateMapView();
      if (restoreTabFocus) {
        const nextBtn = grid.querySelector(`.date-station-btn[data-day-date="${nextDate}"]`);
        if (nextBtn) nextBtn.focus();
      }
    };

    grid.querySelectorAll('.date-station-btn').forEach((btn) => {
      btn.addEventListener('click', () => selectDay(btn.dataset.dayDate, false));
    });

    bindTablistKeyboard(grid, '.date-station-btn', (targetBtn) => {
      selectDay(targetBtn.dataset.dayDate, true);
    });
  }

  // ==================== 行事曆主視圖 (單日時間軸 vs 週行事曆) ====================
  function renderCalendarBody() {
    const calBody = document.getElementById('calendarBody');
    if (!calBody) return;

    document.querySelectorAll('.viewtoggle-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.calview === state.calendarView);
    });

    if (state.calendarView === 'timeline') {
      calBody.classList.add('timelinepreview');
      renderSingleDayTimeline(calBody);
    } else {
      calBody.classList.remove('timelinepreview');
      renderWeekCalendar(calBody);
    }
  }

  function renderSingleDayTimeline(container) {
    const day = getActiveDay();
    const dayItems = getDayItems(day.date);
    const conflicts = ScheduleEngine.analyzeDayConflicts(dayItems);

    // 計算當日起訖分鐘範圍
    let minStart = ScheduleEngine.parseTimeToMin(day.availableStart || '08:00');
    let maxEnd = ScheduleEngine.parseTimeToMin(day.availableEnd || '22:00');
    dayItems.forEach((it) => {
      const s = ScheduleEngine.parseTimeToMin(it.startTime);
      const e = s + (Number(it.durationMin) || 30);
      if (s < minStart) minStart = Math.floor(s / 30) * 30;
      if (e > maxEnd) maxEnd = Math.ceil(e / 30) * 30;
    });
    if (maxEnd - minStart < 120) maxEnd = minStart + 120;
    timelineScaleRange = { minStart, maxEnd };

    // 產生小時刻度
    const firstTickHour = Math.ceil(minStart / 60);
    const lastTickHour = Math.floor(maxEnd / 60);
    const ticksHtml = [];
    for (let h = firstTickHour; h <= lastTickHour; h += 2) {
      const pct = ((h * 60 - minStart) / (maxEnd - minStart)) * 100;
      ticksHtml.push(`
        <div class="scale-tick" style="top:${pct.toFixed(2)}%;">
          <span class="scale-tick-mark"></span>
          <span class="scale-tick-text">${String(h).padStart(2, '0')}</span>
        </div>
      `);
    }

    const clock = ScheduleEngine.getLocalClockParts(state.data.meta.timezone);
    const cardsHtml = dayItems
      .map((item, idx) => {
        const isPureWalk = ScheduleEngine.isPureWalkItem(item);
        const displayDur = isPureWalk ? ScheduleEngine.getMergedWalkMinutes(item) : item.durationMin;
        const durLabel = ScheduleEngine.formatDuration(displayDur);
        const startMin = ScheduleEngine.parseTimeToMin(item.startTime);
        const endStr = item.isOpenEnded ? '過夜' : ScheduleEngine.minToTime(startMin + (Number(item.durationMin) || 0));
        const itemConflicts = conflicts[item.id] || [];
        const costText = ScheduleEngine.formatCostBadge(item.cost, state.data.meta.travelers);
        const isTbdCost = !item.cost || item.cost.amount == null;

        const prevStop = idx > 0 ? dayItems[idx - 1] : null;
        const legOrigin =
          prevStop && prevStop.lat != null
            ? [prevStop.lat, prevStop.lng]
            : item.originLabel || '';
        const legDest =
          item.lat != null ? [item.lat, item.lng] : item.destLabel || item.address || '';
        const legNavUrl = MapEngine.buildGoogleNavUrl(legOrigin, legDest, item.transportMode);
        const placeUrl = MapEngine.buildGooglePlaceUrl(item);

        const renderSegmentPill = (s) => {
          const segNav =
            s.fromCoords && s.toCoords
              ? MapEngine.buildGoogleNavUrl(s.fromCoords, s.toCoords, s.mode)
              : legNavUrl;
          return `
            <span class="mode-pill" data-mode="${escapeHtml(s.mode)}">
              ${TripIllustrations.getModeIconSvg(s.mode)} ${escapeHtml(
            s.label || ScheduleEngine.MODE_LABELS[s.mode] || s.mode
          )} ${s.durationMin ? ScheduleEngine.formatDuration(s.durationMin) : ''}
              <a class="seg-nav-pill" href="${escapeHtml(segNav)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" title="開啟此段 Google 導航">🧭 導航</a>
            </span>
          `;
        };

        let segmentsHtml = '';
        if (item.category === 'transport') {
          if (isPureWalk) {
            segmentsHtml = `
              <div class="transit-route-box">
                <div class="transit-endpoints">📍 ${escapeHtml(item.originLabel || '起點')} ➔ ${escapeHtml(item.destLabel || '終點')}</div>
                <div class="transit-segments">
                  <span class="mode-pill" data-mode="walk">${TripIllustrations.getModeIconSvg('walk')} 純步行・合計 ${escapeHtml(durLabel)}</span>
                  <a class="nav-link-pill" href="${escapeHtml(legNavUrl)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">🧭 Google 步行導航</a>
                </div>
              </div>
            `;
          } else {
            const segs = Array.isArray(item.segments) && item.segments.length > 0
              ? item.segments
              : [{ mode: item.transportMode || 'walk', label: ScheduleEngine.MODE_LABELS[item.transportMode] || '移動', durationMin: item.durationMin }];
            segmentsHtml = `
              <div class="transit-route-box">
                <div class="transit-endpoints">
                  📍 ${escapeHtml(item.originLabel || '出發地')} ➔ ${escapeHtml(item.destLabel || '目的地')}
                  <a class="nav-link-pill" style="margin-left:6px;" href="${escapeHtml(legNavUrl)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">🧭 全段導航</a>
                </div>
                <div class="transit-segments">
                  ${segs.map(renderSegmentPill).join('')}
                </div>
              </div>
            `;
          }
        }

        const modeTag =
          item.category !== 'transport' && item.transportMode
            ? `<span class="mode-pill" data-mode="${escapeHtml(item.transportMode)}">${TripIllustrations.getModeIconSvg(item.transportMode)} ${escapeHtml(
                ScheduleEngine.MODE_LABELS[item.transportMode] || item.transportMode
              )}</span>`
            : '';

        return `
          <div class="timeline-time-row ${idx === 0 ? 'timeline-current' : ''}" data-item-id="${escapeHtml(item.id)}" data-start-min="${startMin}">
            <article class="timeline-card ${isPureWalk ? 'is-pure-walk' : ''}" data-cat="${escapeHtml(item.category)}" tabindex="0">
              <div class="card-top-row">
                <div class="card-time-group">
                  <span class="card-time-text">${escapeHtml(item.startTime)}–${escapeHtml(endStr)}</span>
                  <span class="card-dur-pill">${escapeHtml(durLabel)}</span>
                  <span class="cat-badge" data-cat="${escapeHtml(item.category)}">${escapeHtml(ScheduleEngine.CATEGORY_LABELS[item.category] || item.category)}</span>
                  ${modeTag}
                  ${item.mustGo ? '<span class="mustgo-badge">★ 必去</span>' : ''}
                  ${item.locked ? '<span class="lock-badge">🔒 已鎖定</span>' : ''}
                </div>
                <div>
                  ${itemConflicts
                    .map((c) => `<span class="conflict-badge" title="${escapeHtml(c.detail)}">⚠️ ${escapeHtml(c.label)}</span>`)
                    .join(' ')}
                </div>
              </div>

              <h4 class="card-title">${escapeHtml(item.title)}</h4>
              ${
                item.address || item.lat != null
                  ? `<p class="card-address">
                      📍 ${escapeHtml(item.address || item.title)}
                      <a class="nav-link-pill" style="margin-left:6px;" href="${escapeHtml(placeUrl)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">↗ Google 地圖</a>
                    </p>`
                  : ''
              }
              ${item.parking ? `<div class="parking-badge-box">${escapeHtml(item.parking)}</div>` : ''}
              ${segmentsHtml}

              ${item.notes ? `<p class="card-notes">${escapeHtml(item.notes)}</p>` : ''}
              ${item.verificationNote ? `<p class="card-notes">🔎 ${escapeHtml(item.verificationNote)}</p>` : ''}
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:4px;">
                <span class="verified-date-pill ${item.verifiedAt ? 'is-verified' : ''}">🗓 ${escapeHtml(formatVerifiedShort(item.verifiedAt))}</span>
                ${
                  item.officialSource && item.officialSource.url
                    ? `<a class="card-source-link" href="${escapeHtml(item.officialSource.url)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">🔗 官方來源：${escapeHtml(
                        item.officialSource.label
                      )}</a>`
                    : ''
                }
              </div>

              <div class="card-footer-row">
                <span class="card-cost-pill ${isTbdCost ? 'is-tbd' : ''}">💴 ${escapeHtml(costText)}</span>
                <div class="card-actions-mini">
                  <button type="button" class="mini-action-btn" data-focus-item="${escapeHtml(item.id)}">📍 地圖定位</button>
                  <button type="button" class="mini-action-btn" data-edit-item="${escapeHtml(item.id)}">✏️ 編輯</button>
                </div>
              </div>
            </article>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="timeline-intro">
        <div class="timeline-intro-main">
          <h3>Day ${day.dayNum}｜${escapeHtml(day.shortDate)}（${escapeHtml(day.weekdayLabel)}）${escapeHtml(day.title)}</h3>
          <p>💡 ${escapeHtml(day.reminder || '')}</p>
        </div>
        <span class="timeline-clock-pill" id="tokyoClockPill">🕒 日本時間 ${escapeHtml(clock.hhmm)}</span>
      </div>
      <div class="timeline-list" id="timelineList">
        <aside class="day-time-scale" aria-label="當日比例時間軸">
          <span class="scale-bound-label scale-bound-start">${escapeHtml(ScheduleEngine.minToTime(minStart))}</span>
          <div class="scale-track-inner" id="scaleTrackInner">
            <div class="scale-rail"></div>
            ${ticksHtml.join('')}
            <div class="scale-focus-dot" id="scaleFocusDot" style="top:0%;"></div>
            <div class="scale-now-line" id="scaleNowLine" hidden>
              <span class="scale-now-badge" id="scaleNowBadge">00:00</span>
            </div>
          </div>
          <span class="scale-bound-label scale-bound-end">${escapeHtml(ScheduleEngine.minToTime(maxEnd))}</span>
        </aside>
        <div class="timeline-cards" id="timelineCards">${cardsHtml || '<p>本日尚無行程，請點擊「＋ 新增」。</p>'}</div>
      </div>
    `;

    bindTimelineEvents();
    updateTimelineFocus();
    updateTokyoNowLine();
  }

  function bindTimelineEvents() {
    const list = document.getElementById('timelineList');
    if (!list) return;

    // 滑鼠滾輪單次縱向移動上限為 32 CSS px（觸控捲動與鍵盤操作維持原生）
    list.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaY) > 0) {
          e.preventDefault();
          const clamped = Math.max(-32, Math.min(32, e.deltaY));
          list.scrollTop += clamped;
        }
      },
      { passive: false }
    );

    list.addEventListener('scroll', () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = null;
        updateTimelineFocus();
      });
    });

    list.querySelectorAll('[data-focus-item]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        focusItemOnMap(btn.dataset.focusItem);
      });
    });

    list.querySelectorAll('[data-edit-item]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openItemModal(btn.dataset.editItem, btn);
      });
    });

    list.querySelectorAll('.timeline-time-row').forEach((row) => {
      row.addEventListener('click', () => {
        focusItemOnMap(row.dataset.itemId);
      });
      row.addEventListener('dblclick', () => {
        openItemModal(row.dataset.itemId);
      });
      const card = row.querySelector('.timeline-card');
      if (card) {
        card.addEventListener('keydown', (e) => {
          if (e.target === card && e.key === 'Enter') {
            e.preventDefault();
            focusItemOnMap(row.dataset.itemId);
          }
        });
      }
    });
  }

  function updateTimelineFocus() {
    const list = document.getElementById('timelineList');
    const dot = document.getElementById('scaleFocusDot');
    if (!list || !dot) return;

    const rows = Array.from(list.querySelectorAll('.timeline-time-row'));
    if (rows.length === 0) return;

    const listRect = list.getBoundingClientRect();
    const viewportCenterY = listRect.top + listRect.height * 0.45;
    const atTop = list.scrollTop <= 4;
    const atBottom = list.scrollTop + list.clientHeight >= list.scrollHeight - 8;

    let currentIdx = 0;
    if (atTop) {
      currentIdx = 0;
    } else if (atBottom) {
      currentIdx = rows.length - 1;
    } else {
      let bestDist = Infinity;
      rows.forEach((row, i) => {
        const r = row.getBoundingClientRect();
        const center = r.top + r.height / 2;
        const d = Math.abs(center - viewportCenterY);
        if (d < bestDist) {
          bestDist = d;
          currentIdx = i;
        }
      });
    }

    const focusRow = rows[currentIdx];
    const focusRect = focusRow.getBoundingClientRect();
    const focusCenterY = focusRect.top + focusRect.height / 2;
    const normDenom = Math.max(180, listRect.height * 0.55);

    rows.forEach((row, i) => {
      row.classList.toggle('timeline-current', i === currentIdx);
      row.dataset.dir = i < currentIdx ? 'above' : 'below';
      const r = row.getBoundingClientRect();
      const center = r.top + r.height / 2;
      const factor = i === currentIdx ? 0 : Math.min(1, Math.abs(center - focusCenterY) / normDenom);
      row.style.setProperty('--blur-factor', factor.toFixed(3));
    });

    // 圓點對齊起訖或目前可視卡片比例
    if (atTop) {
      dot.style.top = '0%';
    } else if (atBottom) {
      dot.style.top = '100%';
    } else {
      const startMin = Number(focusRow.dataset.startMin) || timelineScaleRange.minStart;
      const span = Math.max(1, timelineScaleRange.maxEnd - timelineScaleRange.minStart);
      const pct = Math.max(0, Math.min(100, ((startMin - timelineScaleRange.minStart) / span) * 100));
      dot.style.top = `${pct.toFixed(2)}%`;
    }
  }

  function updateTokyoNowLine() {
    const lineEl = document.getElementById('scaleNowLine');
    const badgeEl = document.getElementById('scaleNowBadge');
    const pillEl = document.getElementById('tokyoClockPill');
    const clock = ScheduleEngine.getLocalClockParts(state.data.meta.timezone);

    if (pillEl) {
      pillEl.textContent = `🕒 日本時間 ${clock.hhmm}`;
    }
    if (!lineEl || !badgeEl) return;

    const { minStart, maxEnd } = timelineScaleRange;
    if (clock.minutes >= minStart && clock.minutes <= maxEnd) {
      const pct = ((clock.minutes - minStart) / Math.max(1, maxEnd - minStart)) * 100;
      lineEl.hidden = false;
      lineEl.style.top = `${pct.toFixed(2)}%`;
      badgeEl.textContent = clock.hhmm;
    } else {
      lineEl.hidden = true;
    }
  }

  // ==================== 週行事曆視圖（單擊預覽／雙擊編輯／按住 3 秒拖移／底部把手調時長） ====================
  function renderWeekSelectionBar(container) {
    const bar = container.querySelector('#weekSelectionBar');
    if (!bar) return;
    const item =
      state.data.items.find((it) => it.id === state.focusedItemId) ||
      getDayItems(state.activeDayDate)[0];
    if (!item) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    bar.innerHTML = `
      <span>📌 目前選取：<strong>${escapeHtml(item.date.slice(5).replace('-', '/'))} ${escapeHtml(item.startTime)}</strong> ${escapeHtml(item.title)}</span>
      <button type="button" class="mini-action-btn" id="weekSelectedEditBtn">✏️ 編輯此筆</button>
    `;
    const btn = bar.querySelector('#weekSelectedEditBtn');
    if (btn) {
      btn.addEventListener('click', () => openItemModal(item.id, btn));
    }
  }

  function renderWeekCalendar(container) {
    const days = state.data.days;
    const minHour = 6;
    const maxHour = 24;
    const hourPx = 84;
    const totalHeight = (maxHour - minHour) * hourPx;

    const hoursLabels = [];
    for (let h = minHour; h < maxHour; h += 1) {
      hoursLabels.push(`<div class="week-hour-label">${String(h).padStart(2, '0')}:00</div>`);
    }

    const headerCells = [
      `<div class="week-header-cell">時間</div>`,
      ...days.map(
        (d) => `
          <div class="week-header-cell ${d.date === state.activeDayDate ? 'is-active-day' : ''}">
            Day ${d.dayNum}｜${escapeHtml(d.shortDate)} (${escapeHtml(d.weekdayLabel)})
          </div>
        `
      )
    ].join('');

    const dayColumns = days
      .map((d) => {
        const dayItems = getDayItems(d.date);
        const lanes = ScheduleEngine.computeOverlapLanes(dayItems);
        const conflicts = ScheduleEngine.analyzeDayConflicts(dayItems);

        const cards = dayItems
          .map((item) => {
            const sMin = ScheduleEngine.parseTimeToMin(item.startTime);
            const dur = Math.max(10, Number(item.durationMin) || 30);
            const topPx = ((sMin - minHour * 60) / 60) * hourPx;
            const heightPx = Math.max(20, (dur / 60) * hourPx);
            const isCompact = dur < 35;
            const laneInfo = lanes[item.id] || { lane: 0, totalLanes: 1 };
            const widthPct = 100 / laneInfo.totalLanes;
            const leftPct = laneInfo.lane * widthPct;
            const hasConflict = (conflicts[item.id] || []).length > 0;

            return `
              <div
                class="week-event-card ${isCompact ? 'is-compact' : ''} ${item.id === state.focusedItemId ? 'is-selected' : ''} ${hasConflict ? 'is-conflict' : ''}"
                data-week-item="${escapeHtml(item.id)}"
                data-day-date="${escapeHtml(d.date)}"
                data-cat="${escapeHtml(item.category)}"
                style="top:${topPx.toFixed(1)}px;height:${heightPx.toFixed(1)}px;left:calc(${leftPct.toFixed(2)}% + 2px);width:calc(${widthPct.toFixed(2)}% - 4px);"
                tabindex="0"
                title="${escapeHtml(item.startTime)} ${escapeHtml(item.title)}（按住 3 秒可拖移）"
              >
                <div class="week-ev-top">
                  <span>${escapeHtml(item.startTime)} ${item.locked ? '🔒' : ''}${item.mustGo ? '★' : ''}</span>
                  <div style="display:inline-flex;align-items:center;gap:3px;">
                    <span>${hasConflict ? '⚠️重疊' : ScheduleEngine.formatDuration(item.durationMin)}</span>
                    <button type="button" class="week-mobile-edit-btn" data-mobile-edit="${escapeHtml(item.id)}" aria-label="編輯 ${escapeHtml(item.title)}">編輯</button>
                  </div>
                </div>
                <div class="week-ev-title">${escapeHtml(item.title)}</div>
                <div class="week-resize-handle" data-resize-item="${escapeHtml(item.id)}" title="上下拖曳調整時長"></div>
              </div>
            `;
          })
          .join('');

        return `<div class="week-day-col" data-week-col="${escapeHtml(d.date)}" style="height:${totalHeight}px;">${cards}</div>`;
      })
      .join('');

    container.innerHTML = `
      <div class="week-calendar-wrap">
        <div class="week-hint-bar">
          <span>🖱 桌面：單擊預覽・雙擊編輯・<strong>按住 3 秒後拖移</strong>・拖曳底部把手調整時長</span>
          <span>📱 手機：點選卡片右上「編輯」或下方選取列可直接修改</span>
        </div>
        <div class="week-selection-bar" id="weekSelectionBar" hidden></div>
        <div class="week-grid-container" style="--day-count:${days.length};">
          ${headerCells}
          <div class="week-time-col" style="height:${totalHeight}px;">${hoursLabels.join('')}</div>
          ${dayColumns}
        </div>
      </div>
    `;

    renderWeekSelectionBar(container);
    bindWeekInteractions(container, minHour, hourPx);
  }

  function bindWeekInteractions(container, minHour, hourPx) {
    // 手機直接編輯按鈕
    container.querySelectorAll('[data-mobile-edit]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openItemModal(btn.dataset.mobileEdit, btn);
      });
    });

    // 底部把手調整時長
    container.querySelectorAll('[data-resize-item]').forEach((handle) => {
      handle.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const itemId = handle.dataset.resizeItem;
        const item = state.data.items.find((it) => it.id === itemId);
        if (!item) return;
        if (item.locked) {
          showToast('🔒 此行程已鎖定，請於編輯視窗解鎖後再調整時長');
          return;
        }
        const card = handle.closest('.week-event-card');
        const startY = e.clientY;
        const origDur = Number(item.durationMin) || 30;
        let newDur = origDur;

        const onMove = (ev) => {
          const dy = ev.clientY - startY;
          const deltaMin = Math.round(((dy / hourPx) * 60) / 5) * 5;
          newDur = Math.max(15, Math.min(480, origDur + deltaMin));
          card.style.height = `${Math.max(20, (newDur / 60) * hourPx)}px`;
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          if (newDur !== origDur) {
            pushUndoSnapshot();
            const target = state.data.items.find((it) => it.id === itemId);
            if (target) {
              target.durationMin = newDur;
              const recalc = ScheduleEngine.recalculateAroundItem(state.data.items, itemId);
              state.data.items = recalc.items;
              saveDraft();
              renderAll();
              showToast(`已調整時長為 ${ScheduleEngine.formatDuration(newDur)}`);
            }
          }
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    });

    // 單擊預覽、雙擊編輯、按住 3 秒拖移
    container.querySelectorAll('.week-event-card').forEach((card) => {
      let holdTimer = null;
      let isDragging = false;
      let holdCancelled = false;
      let downX = 0;
      let downY = 0;

      card.addEventListener('click', (e) => {
        if (e.target.closest('.week-mobile-edit-btn') || e.target.closest('.week-resize-handle')) return;
        const id = card.dataset.weekItem;
        const item = state.data.items.find((it) => it.id === id);
        if (item) {
          state.activeDayDate = item.date;
          renderDateBar(false);
          focusItemOnMap(id);
          renderRoutePanel();
          renderWeekSelectionBar(container);
          container.querySelectorAll('.week-event-card').forEach((c) => c.classList.toggle('is-selected', c.dataset.weekItem === id));
        }
      });

      card.addEventListener('dblclick', (e) => {
        if (e.target.closest('.week-mobile-edit-btn') || e.target.closest('.week-resize-handle')) return;
        openItemModal(card.dataset.weekItem);
      });

      card.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.target.closest('.week-resize-handle') || e.target.closest('.week-mobile-edit-btn')) return;
        const itemId = card.dataset.weekItem;
        const item = state.data.items.find((it) => it.id === itemId);
        if (!item) return;

        downX = e.clientX;
        downY = e.clientY;
        holdCancelled = false;
        isDragging = false;
        card.classList.add('is-holding');

        holdTimer = setTimeout(() => {
          if (holdCancelled) return;
          if (item.locked) {
            card.classList.remove('is-holding');
            showToast('🔒 已預約／鎖定項目不可拖移（請雙擊解鎖）');
            return;
          }
          isDragging = true;
          card.classList.remove('is-holding');
          card.classList.add('is-dragging');
          showToast('✋ 已進入拖移模式，放開即可放置到新時段');
        }, 3000);

        const onMove = (ev) => {
          const dist = Math.hypot(ev.clientX - downX, ev.clientY - downY);
          if (!isDragging && dist > 6) {
            holdCancelled = true;
            clearTimeout(holdTimer);
            card.classList.remove('is-holding');
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            return;
          }
          if (isDragging) {
            const dy = ev.clientY - downY;
            const origMin = ScheduleEngine.parseTimeToMin(item.startTime);
            const nextTop = ((origMin - minHour * 60) / 60) * hourPx + dy;
            card.style.top = `${Math.max(0, nextTop)}px`;
          }
        };

        const onUp = (ev) => {
          clearTimeout(holdTimer);
          card.classList.remove('is-holding');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);

          if (isDragging) {
            card.classList.remove('is-dragging');
            const cols = Array.from(container.querySelectorAll('.week-day-col'));
            const hoveredCol = cols.find((col) => {
              const r = col.getBoundingClientRect();
              return ev.clientX >= r.left && ev.clientX <= r.right;
            });
            const targetDate = hoveredCol ? hoveredCol.dataset.weekCol : item.date;
            const colRect = (hoveredCol || card.closest('.week-day-col')).getBoundingClientRect();
            const dy = ev.clientY - downY;
            const origTop = ((ScheduleEngine.parseTimeToMin(item.startTime) - minHour * 60) / 60) * hourPx;
            const newTopPx = Math.max(0, Math.min(colRect.height - 30, origTop + dy));
            const rawMin = minHour * 60 + (newTopPx / hourPx) * 60;
            const snappedMin = Math.round(rawMin / 15) * 15;
            const newTime = ScheduleEngine.minToTime(snappedMin);

            pushUndoSnapshot();
            const targetItem = state.data.items.find((it) => it.id === itemId);
            if (targetItem) {
              targetItem.date = targetDate;
              targetItem.startTime = newTime;
              const recalc = ScheduleEngine.recalculateAroundItem(state.data.items, itemId);
              state.data.items = recalc.items;
              state.activeDayDate = targetDate;
              saveDraft();
              renderAll();
              showToast(`已移動至 ${targetDate.slice(5).replace('-', '/')} ${newTime}${recalc.updatedIds.length ? '（已重算相鄰未確認交通）' : ''}`);
            }
          }
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    });
  }

  // ==================== 地圖與交通明細 ====================
  function focusItemOnMap(itemId) {
    state.focusedItemId = itemId;
    state.mapPurpose = 'preview';
    updateMapButtons();
    updateMapView();
    renderRoutePanel();
  }

  function updateMapButtons() {
    const prevBtn = document.getElementById('previewroute');
    const fitBtn = document.getElementById('fit');
    if (prevBtn) prevBtn.classList.toggle('active', state.mapPurpose === 'preview');
    if (fitBtn) fitBtn.classList.toggle('active', state.mapPurpose === 'fit');
  }

  function updateMapView() {
    const dayItems = getDayItems(state.activeDayDate);
    MapEngine.renderDay(dayItems, state.focusedItemId, state.mapPurpose);
  }

  function renderRoutePanel() {
    const box = document.getElementById('routeSummaryList');
    if (!box) return;
    const dayItems = getDayItems(state.activeDayDate);
    const legs = dayItems.filter((it) => it.category === 'transport');

    const isDrivingDay = ['2027-04-22', '2027-04-23', '2027-04-24'].includes(state.activeDayDate);
    const dayGasStations = (state.data.gasStations || []).filter(
      (g) => !Array.isArray(g.days) || g.days.includes(state.activeDayDate)
    );
    const gasHtml =
      isDrivingDay && dayGasStations.length > 0
        ? `
          <div class="gas-strip-box">
            <div class="gas-strip-title">⛽ 當日沿線順路／平價自助加油站（共 ${dayGasStations.length} 處）</div>
            ${dayGasStations
              .map(
                (g) => `
                  <div class="gas-item-line">
                    <div>
                      <span class="meta-pill" style="margin-right:4px;font-size:0.7rem;padding:1px 7px;">${escapeHtml(g.area || '佐賀')}</span>
                      <strong>${escapeHtml(g.name)}</strong><br/>
                      <span style="color:var(--ink-muted);">${escapeHtml(g.routeFit)}｜${escapeHtml(g.hours)}</span>
                    </div>
                    <a class="nav-link-pill" href="${escapeHtml(MapEngine.buildGoogleQueryUrl(g.mapQuery))}" target="_blank" rel="noopener noreferrer">↗ 地圖</a>
                  </div>
                `
              )
              .join('')}
          </div>
        `
        : '';

    if (legs.length === 0) {
      box.innerHTML = `<p style="margin:0;font-size:0.84rem;color:var(--ink-muted);">本日目前沒有拆分的交通移動段。</p>${gasHtml}`;
      return;
    }

    const legsHtml = legs
      .map((leg) => {
        const isPureWalk = ScheduleEngine.isPureWalkItem(leg);
        const durText = ScheduleEngine.formatDuration(isPureWalk ? ScheduleEngine.getMergedWalkMinutes(leg) : leg.durationMin);
        const costText = ScheduleEngine.formatCostBadge(leg.cost, state.data.meta.travelers);
        const modeLabel = ScheduleEngine.MODE_LABELS[leg.transportMode] || leg.transportMode;
        const statusText = leg.confirmed ? '✅ 已確認' : leg.cost && leg.cost.status === 'estimated' ? '估算' : '待確認';

        const fullIdx = dayItems.findIndex((d) => d.id === leg.id);
        const prevItem = fullIdx > 0 ? dayItems[fullIdx - 1] : null;
        const legOrigin = prevItem && prevItem.lat != null ? [prevItem.lat, prevItem.lng] : leg.originLabel || '';
        const legDest = leg.lat != null ? [leg.lat, leg.lng] : leg.destLabel || leg.address || '';
        const legNavUrl = MapEngine.buildGoogleNavUrl(legOrigin, legDest, leg.transportMode);

        const subSegLinks =
          Array.isArray(leg.segments) && leg.segments.length > 1
            ? `<div style="margin-top:5px;display:flex;flex-wrap:wrap;gap:4px;">
                ${leg.segments
                  .map((s) => {
                    const sNav =
                      s.fromCoords && s.toCoords ? MapEngine.buildGoogleNavUrl(s.fromCoords, s.toCoords, s.mode) : legNavUrl;
                    return `<a class="seg-nav-pill" href="${escapeHtml(sNav)}" target="_blank" rel="noopener noreferrer">🧭 ${escapeHtml(
                      s.label.split('（')[0]
                    )}</a>`;
                  })
                  .join('')}
              </div>`
            : '';

        return `
          <div class="route-leg-row ${leg.id === state.focusedItemId ? 'is-active' : ''}" data-leg-id="${escapeHtml(leg.id)}">
            <div class="route-leg-main">
              <div class="route-leg-title">${escapeHtml(leg.startTime)}｜${escapeHtml(leg.title)}</div>
              <div class="route-leg-meta">
                <span class="mode-pill" data-mode="${escapeHtml(leg.transportMode || 'walk')}">${TripIllustrations.getModeIconSvg(
          leg.transportMode || 'walk'
        )} ${escapeHtml(modeLabel)}</span>
                <span>⏱ ${escapeHtml(durText)}</span>
                <span>💴 ${escapeHtml(costText)}</span>
                <span>${escapeHtml(statusText)}</span>
              </div>
              ${subSegLinks}
            </div>
            <div style="display:flex;flex-direction:column;gap:4px;flex-shrink:0;align-items:flex-end;">
              <div style="display:flex;gap:4px;">
                <button type="button" class="mini-action-btn" data-leg-preview="${escapeHtml(leg.id)}">預覽</button>
                <button type="button" class="mini-action-btn" data-leg-edit="${escapeHtml(leg.id)}">編輯</button>
              </div>
              <a class="nav-link-pill" href="${escapeHtml(legNavUrl)}" target="_blank" rel="noopener noreferrer">🧭 Google 導航</a>
            </div>
          </div>
        `;
      })
      .join('');

    box.innerHTML = `${legsHtml}${gasHtml}`;

    box.querySelectorAll('[data-leg-preview]').forEach((b) => {
      b.addEventListener('click', () => focusItemOnMap(b.dataset.legPreview));
    });
    box.querySelectorAll('[data-leg-edit]').forEach((b) => {
      b.addEventListener('click', () => openItemModal(b.dataset.legEdit, b));
    });
  }

  // ==================== 費用總覽頁 (#expensespage) ====================
  function renderExpensesPage() {
    const container = document.getElementById('expensesGridContainer');
    if (!container) return;

    const exp = ScheduleEngine.computeExpenses(state.data, state.data.items);
    const cats = Object.entries(exp.categoryTotals);
    const sumCatTwd = cats.reduce((acc, [, v]) => acc + v.totalTwd, 0) || 1;

    // SVG 圓餅圖 (平塗與墨灰描線)
    let cumAngle = -Math.PI / 2;
    const cx = 110;
    const cy = 110;
    const rOuter = 88;
    const rInner = 42;
    const slices = cats
      .map(([, c]) => {
        if (c.totalTwd <= 0) return '';
        const frac = c.totalTwd / sumCatTwd;
        const a1 = cumAngle;
        const a2 = cumAngle + frac * Math.PI * 2;
        cumAngle = a2;
        const largeArc = frac > 0.5 ? 1 : 0;
        const x1 = cx + rOuter * Math.cos(a1);
        const y1 = cy + rOuter * Math.sin(a1);
        const x2 = cx + rOuter * Math.cos(a2);
        const y2 = cy + rOuter * Math.sin(a2);
        const ix1 = cx + rInner * Math.cos(a2);
        const iy1 = cy + rInner * Math.sin(a2);
        const ix2 = cx + rInner * Math.cos(a1);
        const iy2 = cy + rInner * Math.sin(a1);
        return `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(
          1
        )} L ${ix1.toFixed(1)} ${iy1.toFixed(1)} A ${rInner} ${rInner} 0 ${largeArc} 0 ${ix2.toFixed(1)} ${iy2.toFixed(1)} Z" fill="${
          c.color
        }" stroke="#3E3A39" stroke-width="2.5"/>`;
      })
      .join('');

    const pieSvg = `
      <svg viewBox="0 0 220 220" width="210" height="210" role="img" aria-label="支出類別圓餅圖">
        <circle cx="${cx}" cy="${cy}" r="${rOuter}" fill="#FFFCF6" stroke="#3E3A39" stroke-width="2.5"/>
        ${slices}
        <circle cx="${cx}" cy="${cy}" r="${rInner}" fill="#FFFFFF" stroke="#3E3A39" stroke-width="2.5"/>
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#6C6562">換算合計</text>
        <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="13" font-weight="700" fill="#3E3A39">NT$${exp.grandTotalTwd.toLocaleString()}</text>
      </svg>
    `;

    const legendHtml = cats
      .map(([, c]) => {
        const pct = sumCatTwd > 0 ? Math.round((c.totalTwd / sumCatTwd) * 100) : 0;
        return `
          <div class="pie-legend-row">
            <span><i class="pie-swatch" style="background:${c.color};"></i>${escapeHtml(c.label)}</span>
            <strong>NT$${c.totalTwd.toLocaleString()} (${pct}%)</strong>
          </div>
        `;
      })
      .join('');

    const tbdListHtml = exp.tbdItems
      .map(
        (t) => `
          <li>
            <strong>${escapeHtml(t.date.slice(5).replace('-', '/'))}</strong>｜${escapeHtml(t.title)}
            <span style="color:var(--ink-muted);">（${escapeHtml(t.note)}）</span>
            <button type="button" class="mini-action-btn" data-exp-edit="${escapeHtml(t.id)}">補填金額</button>
          </li>
        `
      )
      .join('');

    const tableRowsHtml = exp.rows
      .map((r) => {
        const unitLabel = r.unitType === 'per_person' ? `每人×${exp.travelers}` : r.unitType === 'per_vehicle' ? '每車' : r.unitType === 'free' ? '免費' : '全團';
        const amtText =
          r.groupAmount == null
            ? '待估（未填）'
            : `${r.currency === 'TWD' ? 'NT$' : '¥'}${Number(r.groupAmount).toLocaleString()} (${unitLabel})`;
        const twdText = r.convertedTwd == null ? '—' : `NT$${r.convertedTwd.toLocaleString()}`;
        const statusTag = r.status === 'confirmed' ? '✅ 已確認' : r.status === 'estimated' ? '📊 估算' : '⏳ 待估';
        return `
          <tr class="${r.category === 'food' ? 'is-food-row' : ''}">
            <td>${escapeHtml(r.date.slice(5).replace('-', '/'))}</td>
            <td><strong>${escapeHtml(r.title)}</strong><br/><span style="font-size:0.74rem;color:var(--ink-muted);">${escapeHtml(r.note)}</span></td>
            <td><span class="cat-badge" data-cat="${escapeHtml(r.category)}">${escapeHtml(ScheduleEngine.CATEGORY_LABELS[r.category] || r.category)}</span></td>
            <td>${escapeHtml(amtText)}</td>
            <td><strong>${escapeHtml(twdText)}</strong></td>
            <td>${escapeHtml(statusTag)}</td>
            <td>${r.id.startsWith('fee-') ? '固定稅費' : `<button type="button" class="mini-action-btn" data-exp-edit="${escapeHtml(r.id)}">編輯</button>`}</td>
          </tr>
        `;
      })
      .join('');

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:16px;">
        <div class="card-box">
          <div class="card-box-header" style="background:var(--green);">
            <h2>💴 費用與匯率換算合計</h2>
            <span>1 JPY = ${exp.rate} TWD</span>
          </div>
          <div class="card-box-body">
            <div class="expense-kpi-grid">
              <div class="expense-kpi-card">
                <div class="expense-kpi-label">外幣合計（日圓 JPY｜已填寫與估算項目）</div>
                <div class="expense-kpi-value">¥${exp.totalJpyAll.toLocaleString()}</div>
                <div class="expense-kpi-sub">其中已確認 ¥${exp.confirmedJpy.toLocaleString()} ｜ 估算 ¥${exp.estimatedJpy.toLocaleString()}</div>
              </div>
              <div class="expense-kpi-card">
                <div class="expense-kpi-label">結算幣別原幣項目（台幣 TWD）</div>
                <div class="expense-kpi-value">NT$${exp.confirmedTwdNative.toLocaleString()}</div>
                <div class="expense-kpi-sub">去回程機票費用目前留空待補填</div>
              </div>
              <div class="expense-kpi-card is-highlight">
                <div class="expense-kpi-label">先依幣別換算後總額（2 位成人合計）</div>
                <div class="expense-kpi-value">NT$${exp.grandTotalTwd.toLocaleString()}</div>
                <div class="expense-kpi-sub">平均每人約 NT$${exp.perPersonGrandTwd.toLocaleString()}（不含下欄待估項目）</div>
              </div>
            </div>
          </div>
        </div>

        <div class="card-box">
          <div class="card-box-header" style="background:var(--yellow);">
            <h3>⏳ 尚未填入金額／待確認項目（共 ${exp.tbdItems.length} 項）</h3>
          </div>
          <div class="card-box-body">
            <p style="margin:0 0 8px;font-size:0.82rem;color:var(--ink-muted);">系統保留所有未填寫項目而不自動捏造金額，您可隨時點選「補填金額」或等訂票後更新：</p>
            <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:0.82rem;">
              ${tbdListHtml}
            </ul>
          </div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px;">
        <div class="card-box">
          <div class="card-box-header" style="background:var(--aqua);">
            <h2>📊 各類別支出組成（沿用行事曆配色）</h2>
          </div>
          <div class="card-box-body">
            <div class="pie-layout">
              ${pieSvg}
              <div class="pie-legend">${legendHtml}</div>
            </div>
          </div>
        </div>

        <div class="card-box">
          <div class="card-box-header" style="background:var(--coral);">
            <h3>🧾 逐筆費用明細表（含每人 / 每車 / 全團標示）</h3>
          </div>
          <div class="card-box-body expense-table-wrap">
            <table class="expense-table">
              <thead>
                <tr>
                  <th>日期</th>
                  <th>項目名稱</th>
                  <th>類別</th>
                  <th>原幣明細</th>
                  <th>換算 TWD</th>
                  <th>狀態</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>${tableRowsHtml}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-exp-edit]').forEach((btn) => {
      btn.addEventListener('click', () => openItemModal(btn.dataset.expEdit, btn));
    });
  }

  // ==================== 住宿資訊頁 (#stayspage) ====================
  function renderStaysPage() {
    const container = document.getElementById('staysContainer');
    if (!container) return;

    const staysHtml = state.data.stays
      .map((s) => {
        const gMapUrl = MapEngine.buildGooglePlaceUrl({ title: s.name, address: s.address, lat: s.lat, lng: s.lng });
        return `
          <article class="card-box">
            <div class="card-box-header" style="background:var(--aqua);">
              <div>
                <div style="font-size:0.76rem;font-weight:700;">${escapeHtml(s.nightsLabel)}｜${escapeHtml(s.city)}</div>
                <h3>🏨 ${escapeHtml(s.name)}</h3>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <a class="nav-link-pill" href="${escapeHtml(gMapUrl)}" target="_blank" rel="noopener noreferrer">↗ Google 地圖</a>
                <button type="button" class="mini-action-btn" data-stay-map="${escapeHtml(s.lat)},${escapeHtml(s.lng)}">📍 地圖定位</button>
              </div>
            </div>
            <div class="stay-card-body">
              <div class="stay-info-line"><strong>房型方案：</strong>${escapeHtml(s.room)}｜${escapeHtml(s.plan)}</div>
              <div class="stay-info-line"><strong>入住／退房：</strong>IN ${escapeHtml(s.checkIn)} ／ OUT ${escapeHtml(s.checkOut)}</div>
              <div class="stay-info-line"><strong>費用：</strong>¥${s.totalJpy.toLocaleString()}（約 ¥${s.perPersonJpy.toLocaleString()}/人）｜${escapeHtml(s.taxNote)}</div>
              <div class="stay-info-line"><strong>餐食：</strong>${escapeHtml(s.meals)}</div>
              <div class="stay-info-line"><strong>設施與洗衣：</strong>${escapeHtml(s.facilities)}</div>
              <div class="stay-info-line"><span class="verified-date-pill ${s.verifiedAt ? 'is-verified' : ''}">🗓 ${escapeHtml(formatVerifiedLabel(s.verifiedAt))}</span></div>
              <ul style="margin:2px 0 0;padding-left:18px;">
                ${s.reminders.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
              </ul>
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:4px;">
                <span style="font-size:0.78rem;color:var(--ink-muted);">📍 ${escapeHtml(s.address)}｜☎️ ${escapeHtml(s.phone)}</span>
                <div style="display:flex;gap:10px;align-items:center;">
                  <a class="card-source-link" href="${escapeHtml(gMapUrl)}" target="_blank" rel="noopener noreferrer">🗺 開啟 Google 地圖</a>
                  <a class="card-source-link" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">↗ 一休官方頁參考</a>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    const gasRows = (state.data.gasStations || [])
      .map(
        (g) => `
          <tr>
            <td><span class="meta-pill" style="font-size:0.74rem;">${escapeHtml(g.area || '佐賀')}</span></td>
            <td><strong>${escapeHtml(g.name)}</strong><br/><span style="font-size:0.74rem;color:var(--ink-muted);">${escapeHtml(g.address)}</span></td>
            <td>${escapeHtml(g.hours)}</td>
            <td>${escapeHtml(g.routeFit)}<br/><span style="font-size:0.74rem;color:var(--ink-muted);">${escapeHtml(g.payment)}</span></td>
            <td><a class="nav-link-pill" href="${escapeHtml(MapEngine.buildGoogleQueryUrl(g.mapQuery))}" target="_blank" rel="noopener noreferrer">↗ Google 地圖</a></td>
          </tr>
        `
      )
      .join('');

    const parkingItems = state.data.items.filter((it) => it.parking);
    const parkingRows = parkingItems
      .map(
        (it) => `
          <tr>
            <td><strong>${escapeHtml(it.date.slice(5).replace('-', '/'))}</strong></td>
            <td><strong>${escapeHtml(it.title)}</strong></td>
            <td>${escapeHtml(it.parking)}</td>
            <td><a class="nav-link-pill" href="${escapeHtml(MapEngine.buildGooglePlaceUrl(it))}" target="_blank" rel="noopener noreferrer">↗ 地圖</a></td>
          </tr>
        `
      )
      .join('');

    const transitCardsHtml = (state.data.transitGuide || [])
      .map(
        (tg) => `
          <article class="transit-guide-card">
            <div class="transit-guide-head" style="background:var(--${escapeHtml(tg.colorKey || 'aqua')});">
              <strong style="font-size:0.93rem;">${escapeHtml(tg.title)}</strong>
              <span class="meta-pill" style="font-size:0.73rem;">${escapeHtml(tg.badge)}</span>
            </div>
            <div class="transit-guide-body">
              <div>${escapeHtml(tg.summary)}</div>
              <ul>
                ${(tg.tips || []).map((tip) => `<li>${escapeHtml(tip)}</li>`).join('')}
              </ul>
            </div>
          </article>
        `
      )
      .join('');

    container.innerHTML = `
      <div class="stays-grid">${staysHtml}</div>
      ${
        transitCardsHtml
          ? `
        <div class="card-box" style="margin-top:16px;">
          <div class="card-box-header" style="background:var(--aqua);">
            <h3>🚆 本趟交通評估＆實用攻略（佐賀・自駕・機場・福岡有用重點）</h3>
          </div>
          <div class="card-box-body">
            <div class="transit-guide-grid">${transitCardsHtml}</div>
          </div>
        </div>
      `
          : ''
      }
      <div class="card-box" style="margin-top:16px;">
        <div class="card-box-header" style="background:var(--yellow);">
          <h3>⛽ 自駕順路・平價自助加油站一覽（鹿島・太良・嬉野・武雄・伊萬里・唐津・佐賀）</h3>
        </div>
        <div class="card-box-body expense-table-wrap">
          <table class="expense-table">
            <thead><tr><th>地區</th><th>加油站名稱／地址</th><th>營業時間</th><th>順路說明與支付方式</th><th>導航</th></tr></thead>
            <tbody>${gasRows}</tbody>
          </table>
        </div>
      </div>
      <div class="card-box" style="margin-top:16px;">
        <div class="card-box-header" style="background:var(--green);">
          <h3>🅿️ 自駕期間（Day 3–5）各景點／餐廳停車場整理</h3>
        </div>
        <div class="card-box-body expense-table-wrap">
          <table class="expense-table">
            <thead><tr><th>日期</th><th>地點名稱</th><th>停車場資訊</th><th>地圖</th></tr></thead>
            <tbody>${parkingRows}</tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-stay-map]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [lat, lng] = btn.dataset.stayMap.split(',').map(Number);
        const match = state.data.items.find((it) => it.lat === lat && it.lng === lng);
        switchPage('planner');
        if (match) {
          state.activeDayDate = match.date;
          renderDateBar(false);
          renderCalendarBody();
          focusItemOnMap(match.id);
        }
      });
    });
  }

  // ==================== 無障礙焦點管理・行動導覽收合・頁籤鍵盤操作 ====================
  const modalPrevFocus = {};

  function getFocusableIn(rootEl) {
    if (!rootEl) return [];
    return Array.from(
      rootEl.querySelectorAll(
        'button:not([disabled]), a[href], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.offsetParent !== null && !el.closest('[hidden]'));
  }

  function getTopOpenModal() {
    const ids = ['itemModal', 'flightModal', 'foodModal', 'souvenirModal', 'syncModal', 'manholesModal'];
    for (let i = ids.length - 1; i >= 0; i -= 1) {
      const el = document.getElementById(ids[i]);
      if (el && !el.hidden) return el;
    }
    return null;
  }

  function escAttr(val) {
    const str = String(val == null ? '' : val);
    return window.CSS && typeof window.CSS.escape === 'function' ? window.CSS.escape(str) : str.replace(/"/g, '\\"');
  }

  function isElementVisibleForFocus(el) {
    return Boolean(el && el.isConnected && !el.disabled && el.offsetParent !== null && !el.closest('[hidden]'));
  }

  function openAccessibleModal(modalEl, triggerEl) {
    if (!modalEl) return;
    const prev = triggerEl && typeof triggerEl.focus === 'function' ? triggerEl : document.activeElement;
    if (prev && prev !== document.body && typeof prev.focus === 'function') {
      modalPrevFocus[modalEl.id] = prev;
    }
    modalEl.hidden = false;
    requestAnimationFrame(() => {
      const bodyTarget = modalEl.querySelector('.modal-body input:not([type="hidden"]):not([disabled]), .modal-body select:not([disabled]), .modal-body textarea:not([disabled])');
      const allFocusable = getFocusableIn(modalEl);
      const firstTarget = bodyTarget && bodyTarget.offsetParent !== null ? bodyTarget : allFocusable[0];
      if (firstTarget && typeof firstTarget.focus === 'function') {
        firstTarget.focus();
      }
    });
  }

  function closeAccessibleModal(modalEl, ...fallbackSelectors) {
    if (!modalEl || modalEl.hidden) return;
    modalEl.hidden = true;
    const prev = modalPrevFocus[modalEl.id];
    delete modalPrevFocus[modalEl.id];
    requestAnimationFrame(() => {
      let target = isElementVisibleForFocus(prev) ? prev : null;
      if (!target) {
        for (const sel of fallbackSelectors) {
          if (typeof sel !== 'string' || !sel) continue;
          const candidate = document.querySelector(sel);
          if (isElementVisibleForFocus(candidate)) {
            target = candidate;
            break;
          }
        }
      }
      if (target && typeof target.focus === 'function') {
        try {
          target.focus();
        } catch {}
      }
    });
  }

  function bindTablistKeyboard(containerEl, tabSelector, onActivate) {
    if (!containerEl || containerEl.dataset.kbdBound === '1') return;
    containerEl.dataset.kbdBound = '1';
    containerEl.addEventListener('keydown', (e) => {
      const tabs = Array.from(containerEl.querySelectorAll(tabSelector));
      if (tabs.length === 0) return;
      const idx = tabs.indexOf(document.activeElement);
      if (idx < 0) return;

      let nextIdx = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        nextIdx = (idx + 1) % tabs.length;
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        nextIdx = (idx - 1 + tabs.length) % tabs.length;
      } else if (e.key === 'Home') {
        nextIdx = 0;
      } else if (e.key === 'End') {
        nextIdx = tabs.length - 1;
      }
      if (nextIdx >= 0) {
        e.preventDefault();
        onActivate(tabs[nextIdx]);
      }
    });
  }

  function setMobileNavOpen(open) {
    const nav = document.getElementById('topNav');
    const toggleBtn = document.getElementById('mobileNavToggleBtn');
    if (!nav || !toggleBtn) return;
    nav.classList.toggle('is-mobile-open', Boolean(open));
    toggleBtn.setAttribute('aria-expanded', String(Boolean(open)));
    toggleBtn.textContent = open ? '✕ 收合' : '☰ 選單';
  }

  // ==================== 美食・甜點・酒類／伴手禮共用輔助 ====================
  const FOOD_KIND_META = {
    food: { label: '🍽 美食料理', short: '美食料理', icon: '🍽', headerBg: 'var(--coral)' },
    dessert: { label: '🍰 甜點・咖啡', short: '甜點・咖啡', icon: '🍰', headerBg: 'var(--yellow)' },
    sake: { label: '🍶 酒類・酒吧', short: '酒類・酒吧', icon: '🍶', headerBg: 'var(--aqua)' }
  };

  function getFoodKindMeta(kind) {
    return FOOD_KIND_META[kind] || FOOD_KIND_META.food;
  }

  function buildCardMapUrl(entry) {
    if (typeof entry.lat === 'number' && typeof entry.lng === 'number' && !Number.isNaN(entry.lat)) {
      return MapEngine.buildGooglePlaceUrl({ title: entry.name, address: entry.address, lat: entry.lat, lng: entry.lng });
    }
    return MapEngine.buildGoogleQueryUrl(`${entry.name || ''} ${entry.address || ''}`.trim());
  }

  const SOUVENIR_CAT_ICONS = {
    '菓子・甜點': '🍬',
    '明太子・鹹食': '🌶',
    '茶葉・飲品・清酒': '🍵',
    '工藝・雜貨・限定周邊': '🏺'
  };

  function renderFilterPills(values, activeValue, attrName, allLabel, extraClass, labelFn) {
    return values
      .map((val) => {
        const label = val === 'all' ? allLabel : (labelFn ? labelFn(val) : val);
        const isActive = activeValue === val;
        return `
          <button type="button" class="food-filter-btn ${extraClass || ''} ${isActive ? 'active' : ''}" aria-pressed="${isActive ? 'true' : 'false'}" ${attrName}="${escapeHtml(val)}">
            ${escapeHtml(label)}
          </button>
        `;
      })
      .join('');
  }

  function extractFoodDays(food) {
    if (Array.isArray(food.days) && food.days.length > 0) {
      return food.days.map((n) => Number(n)).filter((n) => Number.isFinite(n));
    }
    const rawTip = String(food.dayTip || '').replace(/[（(][^）)]*休[^）)]*[）)]/g, '');
    const matched = new Set();
    const rangeRe = /(?:Day|D)\s*(\d+)\s*[–\-~～至]\s*(?:Day|D)?\s*(\d+)/gi;
    let m;
    while ((m = rangeRe.exec(rawTip)) !== null) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      if (a >= 1 && b >= a && b <= 14) {
        for (let k = a; k <= b; k += 1) matched.add(k);
      }
    }
    const singleRe = /(?:Day|D)\s*(\d+)/gi;
    while ((m = singleRe.exec(rawTip)) !== null) {
      const n = Number(m[1]);
      if (n >= 1 && n <= 14) matched.add(n);
    }
    return Array.from(matched);
  }

  function matchesFoodItem(f) {
    const areaOk = state.foodAreaFilter === 'all' || f.area === state.foodAreaFilter;
    const kindOk = state.foodKindFilter === 'all' || (f.kind || 'food') === state.foodKindFilter;
    const dayOk = state.foodDayFilter === 'all' || extractFoodDays(f).includes(Number(state.foodDayFilter));
    if (!areaOk || !kindOk || !dayOk) return false;
    const q = state.foodSearch.trim().toLowerCase();
    if (!q) return true;
    const haystack = [f.name, f.area, f.categoryTag, f.mustEat, f.dayTip, f.priceRange, f.hours, f.closedDay, f.address]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  }

  function matchesSouvenirItem(s) {
    const areaOk = state.souvenirAreaFilter === 'all' || s.area === state.souvenirAreaFilter;
    const catOk = state.souvenirCategoryFilter === 'all' || s.category === state.souvenirCategoryFilter;
    const boughtOk =
      state.souvenirBoughtFilter === 'all' ||
      (state.souvenirBoughtFilter === 'bought' && Boolean(s.bought)) ||
      (state.souvenirBoughtFilter === 'todo' && !s.bought);
    if (!areaOk || !catOk || !boughtOk) return false;
    const q = state.souvenirSearch.trim().toLowerCase();
    if (!q) return true;
    const haystack = [s.name, s.area, s.category, s.shop, s.highlight, s.priceRange, s.qtyNote, s.hours, s.closedDay, s.address]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  }

  // ==================== 美食・甜點・酒類推薦頁 (#foodpage，支援新增／編輯／刪除) ====================
  function openFoodModal(foodId, triggerEl) {
    const modal = document.getElementById('foodModal');
    const titleEl = document.getElementById('foodModalTitle');
    const delBtn = document.getElementById('deleteFoodModalBtn');
    if (!modal) return;

    const list = state.data.foodRecommendations || [];
    const food = foodId ? list.find((f) => f.id === foodId) : null;

    if (food) {
      titleEl.textContent = '✏️ 編輯美食・甜點・酒類推薦';
      document.getElementById('editFoodId').value = food.id;
      document.getElementById('editFoodKind').value = food.kind || 'food';
      document.getElementById('editFoodArea').value = food.area || '';
      document.getElementById('editFoodTag').value = food.categoryTag || '';
      document.getElementById('editFoodName').value = food.name || '';
      document.getElementById('editFoodDayTip').value = food.dayTip || '';
      document.getElementById('editFoodMustEat').value = food.mustEat || '';
      document.getElementById('editFoodPrice').value = food.priceRange || '';
      document.getElementById('editFoodHours').value = food.hours || '';
      document.getElementById('editFoodClosed').value = food.closedDay || '';
      document.getElementById('editFoodAddress').value = food.address || '';
      document.getElementById('editFoodUrl').value = food.url || '';
      document.getElementById('editFoodVerifiedAt').value = food.verifiedAt || '';
      delBtn.hidden = false;
    } else {
      titleEl.textContent = '🍜 新增美食・甜點・酒類推薦';
      document.getElementById('editFoodId').value = '';
      document.getElementById('editFoodKind').value = state.foodKindFilter !== 'all' ? state.foodKindFilter : 'food';
      document.getElementById('editFoodArea').value = state.foodAreaFilter !== 'all' ? state.foodAreaFilter : '福岡・天神藥院';
      document.getElementById('editFoodTag').value = '';
      document.getElementById('editFoodName').value = '';
      document.getElementById('editFoodDayTip').value = state.foodDayFilter !== 'all' ? `Day ${state.foodDayFilter}` : '';
      document.getElementById('editFoodMustEat').value = '';
      document.getElementById('editFoodPrice').value = '';
      document.getElementById('editFoodHours').value = '';
      document.getElementById('editFoodClosed').value = '';
      document.getElementById('editFoodAddress').value = '';
      document.getElementById('editFoodUrl').value = '';
      document.getElementById('editFoodVerifiedAt').value = '';
      delBtn.hidden = true;
    }

    openAccessibleModal(modal, triggerEl);
  }

  function closeFoodModal(...fallbackSelectors) {
    closeAccessibleModal(document.getElementById('foodModal'), ...fallbackSelectors);
  }

  function saveFoodFromModal(e) {
    e.preventDefault();
    const idVal = document.getElementById('editFoodId').value;
    const list = state.data.foodRecommendations || (state.data.foodRecommendations = []);

    pushUndoSnapshot();

    const payload = {
      id: idVal || `food-${Date.now()}`,
      kind: document.getElementById('editFoodKind').value || 'food',
      area: document.getElementById('editFoodArea').value.trim() || '其他地區',
      categoryTag: document.getElementById('editFoodTag').value.trim() || '美食推薦',
      name: document.getElementById('editFoodName').value.trim(),
      dayTip: document.getElementById('editFoodDayTip').value.trim() || '彈性安排時段',
      mustEat: document.getElementById('editFoodMustEat').value.trim(),
      priceRange: document.getElementById('editFoodPrice').value.trim() || '依現場菜單（待估）',
      hours: document.getElementById('editFoodHours').value.trim() || '營業時間待確認',
      closedDay: document.getElementById('editFoodClosed').value.trim() || '公休日待確認',
      address: document.getElementById('editFoodAddress').value.trim(),
      url: document.getElementById('editFoodUrl').value.trim() || null,
      verifiedAt: document.getElementById('editFoodVerifiedAt').value.trim()
    };

    const idx = list.findIndex((f) => f.id === payload.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...payload };
    } else {
      list.push(payload);
    }

    saveDraft();
    renderFoodPage();
    closeFoodModal(`[data-edit-food="${escAttr(payload.id)}"]`, '#addFoodBtn');
    showToast(`已儲存推薦項目「${payload.name}」`);
  }

  function deleteFoodById(foodId) {
    const list = state.data.foodRecommendations || [];
    const target = list.find((f) => f.id === foodId);
    if (!target) return;
    pushUndoSnapshot();
    state.data.foodRecommendations = list.filter((f) => f.id !== foodId);
    if (
      state.foodAreaFilter !== 'all' &&
      !state.data.foodRecommendations.some((f) => f.area === state.foodAreaFilter)
    ) {
      state.foodAreaFilter = 'all';
    }
    saveDraft();
    renderFoodPage();
    closeFoodModal('#addFoodBtn');
    updateUndoButton();
    showToast(`已刪除「${target.name}」（可按復原恢復）`);
  }

  function renderFoodResultsOnly() {
    const resultsWrap = document.getElementById('foodResultsRegion');
    const summaryEl = document.getElementById('foodCountSummary');
    const clearBtn = document.getElementById('foodClearFilterBtn');
    if (!resultsWrap) return;

    const list = state.data.foodRecommendations || [];
    const filtered = list.filter(matchesFoodItem);
    const hasFilter =
      Boolean(state.foodSearch.trim()) ||
      state.foodAreaFilter !== 'all' ||
      state.foodKindFilter !== 'all' ||
      state.foodDayFilter !== 'all';

    if (summaryEl) {
      summaryEl.textContent = hasFilter
        ? `篩選結果：顯示 ${filtered.length} / 共 ${list.length} 筆`
        : `目前顯示全部 ${list.length} 筆`;
    }
    if (clearBtn) {
      clearBtn.hidden = !hasFilter;
    }

    resultsWrap.innerHTML =
      filtered.length === 0
        ? `<div class="card-box" style="grid-column:1 / -1;"><div class="card-box-body"><p style="margin:0;">沒有符合目前搜尋或篩選條件的美食項目，請調整關鍵字、清除篩選或點擊「＋ 新增推薦」。</p></div></div>`
        : filtered
            .map((f) => {
              const km = getFoodKindMeta(f.kind);
              const mapUrl = buildCardMapUrl(f);
              return `
                <article class="card-box">
                  <div class="card-box-header" style="background:${km.headerBg};">
                    <div>
                      <div style="font-size:0.76rem;font-weight:700;">${escapeHtml(km.short)}｜${escapeHtml(f.area)}｜${escapeHtml(f.categoryTag)}</div>
                      <h3>${km.icon} ${escapeHtml(f.name)}</h3>
                    </div>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
                      <a class="nav-link-pill" href="${escapeHtml(mapUrl)}" target="_blank" rel="noopener noreferrer">↗ Google 地圖</a>
                      <button type="button" class="mini-action-btn" data-edit-food="${escapeHtml(f.id)}">✏️ 編輯</button>
                      <button type="button" class="mini-action-btn" data-delete-food="${escapeHtml(f.id)}" style="color:var(--coral-deep);border-color:var(--coral-deep);">🗑 刪除</button>
                    </div>
                  </div>
                  <div class="stay-card-body">
                    <div class="stay-info-line"><strong>適合時段：</strong>${escapeHtml(f.dayTip)}</div>
                    <div class="stay-info-line"><strong>推薦亮點：</strong>${escapeHtml(f.mustEat)}</div>
                    <div class="stay-info-line"><strong>價位參考：</strong>${escapeHtml(f.priceRange)}</div>
                    <div class="stay-info-line"><strong>營業時間：</strong>${escapeHtml(f.hours)}</div>
                    <div class="stay-info-line"><strong>公休提醒：</strong>${escapeHtml(f.closedDay)}</div>
                    <div class="stay-info-line"><span class="verified-date-pill ${f.verifiedAt ? 'is-verified' : ''}">🗓 ${escapeHtml(formatVerifiedLabel(f.verifiedAt))}</span></div>
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:4px;">
                      <span style="font-size:0.78rem;color:var(--ink-muted);">📍 ${escapeHtml(f.address)}</span>
                      ${
                        f.url
                          ? `<a class="card-source-link" href="${escapeHtml(f.url)}" target="_blank" rel="noopener noreferrer">🔗 官方網站</a>`
                          : ''
                      }
                    </div>
                  </div>
                </article>
              `;
            })
            .join('');

    resultsWrap.querySelectorAll('[data-edit-food]').forEach((btn) => {
      btn.addEventListener('click', () => openFoodModal(btn.dataset.editFood, btn));
    });

    resultsWrap.querySelectorAll('[data-delete-food]').forEach((btn) => {
      btn.addEventListener('click', () => deleteFoodById(btn.dataset.deleteFood));
    });
  }

  function renderFoodPage() {
    const container = document.getElementById('foodContainer');
    if (!container) return;

    const list = state.data.foodRecommendations || [];
    const areas = ['all', ...Array.from(new Set(list.map((f) => f.area)))];
    const kinds = ['all', 'food', 'dessert', 'sake'];
    const daysList = ['all', ...(state.data.days || []).map((d) => String(d.dayNum))];
    if (!areas.includes(state.foodAreaFilter)) state.foodAreaFilter = 'all';
    if (!kinds.includes(state.foodKindFilter)) state.foodKindFilter = 'all';
    if (!daysList.includes(state.foodDayFilter)) state.foodDayFilter = 'all';

    const foodCount = list.filter((f) => (f.kind || 'food') === 'food').length;
    const dessertCount = list.filter((f) => f.kind === 'dessert').length;
    const sakeCount = list.filter((f) => f.kind === 'sake').length;

    const kindButtons = renderFilterPills(
      kinds,
      state.foodKindFilter,
      'data-food-kind',
      '全部品類',
      'kind-filter-btn',
      (val) => getFoodKindMeta(val).label
    );
    const dayButtons = renderFilterPills(
      daysList,
      state.foodDayFilter,
      'data-food-day',
      '全部旅程日',
      'day-filter-btn',
      (val) => {
        const d = (state.data.days || []).find((day) => String(day.dayNum) === val);
        return d ? `D${d.dayNum} ${d.shortDate}` : `Day ${val}`;
      }
    );
    const areaButtons = renderFilterPills(areas, state.foodAreaFilter, 'data-food-area', '全部地區', '');

    container.innerHTML = `
      <div class="packing-toolbar list-toolbar-card">
        <div class="list-toolbar-head">
          <div>
            <strong style="font-size:1.05rem;">🍜 各地美食・🍰 甜點・🍶 酒類推薦指南（共 ${list.length} 筆｜美食 ${foodCount}・甜點 ${dessertCount}・酒類 ${sakeCount}）</strong>
            <div style="font-size:0.8rem;color:var(--ink-muted);margin-top:2px;">
              可自由新增、編輯或刪除您的口袋名單！｜<strong id="foodCountSummary"></strong>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            <button type="button" id="foodUndoBtn" class="tool-btn" ${state.undoStack.length === 0 ? 'disabled' : ''}>↺ 復原</button>
            <button type="button" id="addFoodBtn" class="btn-primary" style="padding:5px 13px;font-size:0.84rem;">＋ 新增推薦</button>
          </div>
        </div>

        <div class="list-search-row">
          <input
            type="search"
            id="foodSearchInput"
            class="field-input list-search-input"
            placeholder="🔍 搜尋店名、地區、菜色、時段、地址或公休..."
            aria-label="搜尋美食清單"
            value="${escapeHtml(state.foodSearch)}"
          />
          <button type="button" id="foodClearFilterBtn" class="tool-btn" hidden>✕ 清除搜尋與篩選</button>
        </div>

        <div class="food-filter-stack">
          <div class="food-filter-bar" role="group" aria-label="按品類篩選美食">${kindButtons}</div>
          <div class="food-filter-bar" role="group" aria-label="按旅程日篩選美食">${dayButtons}</div>
          <div class="food-filter-bar" role="group" aria-label="按地區篩選美食">${areaButtons}</div>
        </div>
      </div>
      <div id="foodResultsRegion" class="food-grid" aria-live="polite"></div>
    `;

    renderFoodResultsOnly();

    const searchInput = document.getElementById('foodSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        state.foodSearch = searchInput.value;
        renderFoodResultsOnly();
      });
    }

    const clearBtn = document.getElementById('foodClearFilterBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        state.foodSearch = '';
        state.foodKindFilter = 'all';
        state.foodDayFilter = 'all';
        state.foodAreaFilter = 'all';
        renderFoodPage();
        const fresh = document.getElementById('foodSearchInput');
        if (fresh) fresh.focus();
      });
    }

    const syncPillSelection = (selector, attrKey, currentVal) => {
      container.querySelectorAll(selector).forEach((b) => {
        const active = b.dataset[attrKey] === currentVal;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    };

    container.querySelectorAll('[data-food-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.foodKindFilter = btn.dataset.foodKind;
        syncPillSelection('[data-food-kind]', 'foodKind', state.foodKindFilter);
        renderFoodResultsOnly();
      });
    });

    container.querySelectorAll('[data-food-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.foodDayFilter = btn.dataset.foodDay;
        syncPillSelection('[data-food-day]', 'foodDay', state.foodDayFilter);
        renderFoodResultsOnly();
      });
    });

    container.querySelectorAll('[data-food-area]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.foodAreaFilter = btn.dataset.foodArea;
        syncPillSelection('[data-food-area]', 'foodArea', state.foodAreaFilter);
        renderFoodResultsOnly();
      });
    });

    const addFoodBtn = document.getElementById('addFoodBtn');
    if (addFoodBtn) addFoodBtn.addEventListener('click', () => openFoodModal(null, addFoodBtn));

    const foodUndoBtn = document.getElementById('foodUndoBtn');
    if (foodUndoBtn) foodUndoBtn.addEventListener('click', undoLastAction);
  }

  // ==================== 伴手禮推薦頁 (#souvenirspage，可編輯／刪除／打勾) ====================
  function openSouvenirModal(souvenirId, triggerEl) {
    const modal = document.getElementById('souvenirModal');
    const titleEl = document.getElementById('souvenirModalTitle');
    const delBtn = document.getElementById('deleteSouvenirModalBtn');
    if (!modal) return;

    const list = state.data.souvenirs || [];
    const item = souvenirId ? list.find((s) => s.id === souvenirId) : null;

    if (item) {
      titleEl.textContent = '✏️ 編輯伴手禮推薦';
      document.getElementById('editSouvenirId').value = item.id;
      document.getElementById('editSouvenirArea').value = item.area || '';
      document.getElementById('editSouvenirCategory').value = item.category || '';
      document.getElementById('editSouvenirName').value = item.name || '';
      document.getElementById('editSouvenirShop').value = item.shop || '';
      document.getElementById('editSouvenirPrice').value = item.priceRange || '';
      document.getElementById('editSouvenirHours').value = item.hours || '';
      document.getElementById('editSouvenirClosed').value = item.closedDay || '';
      document.getElementById('editSouvenirQtyNote').value = item.qtyNote || '';
      document.getElementById('editSouvenirHighlight').value = item.highlight || '';
      document.getElementById('editSouvenirAddress').value = item.address || '';
      document.getElementById('editSouvenirUrl').value = item.url || '';
      document.getElementById('editSouvenirVerifiedAt').value = item.verifiedAt || '';
      delBtn.hidden = false;
    } else {
      titleEl.textContent = '🎁 新增伴手禮推薦';
      document.getElementById('editSouvenirId').value = '';
      document.getElementById('editSouvenirArea').value = state.souvenirAreaFilter !== 'all' ? state.souvenirAreaFilter : '福岡・博多站（車站＆百貨）';
      document.getElementById('editSouvenirCategory').value = state.souvenirCategoryFilter !== 'all' ? state.souvenirCategoryFilter : '菓子・甜點';
      document.getElementById('editSouvenirName').value = '';
      document.getElementById('editSouvenirShop').value = '';
      document.getElementById('editSouvenirPrice').value = '';
      document.getElementById('editSouvenirHours').value = '';
      document.getElementById('editSouvenirClosed').value = '';
      document.getElementById('editSouvenirQtyNote').value = '';
      document.getElementById('editSouvenirHighlight').value = '';
      document.getElementById('editSouvenirAddress').value = '';
      document.getElementById('editSouvenirUrl').value = '';
      document.getElementById('editSouvenirVerifiedAt').value = '';
      delBtn.hidden = true;
    }

    openAccessibleModal(modal, triggerEl);
  }

  function closeSouvenirModal(...fallbackSelectors) {
    closeAccessibleModal(document.getElementById('souvenirModal'), ...fallbackSelectors);
  }

  function saveSouvenirFromModal(e) {
    e.preventDefault();
    const idVal = document.getElementById('editSouvenirId').value;
    const list = state.data.souvenirs || (state.data.souvenirs = []);

    pushUndoSnapshot();

    const payload = {
      id: idVal || `souv-${Date.now()}`,
      area: document.getElementById('editSouvenirArea').value.trim() || '其他地區',
      category: document.getElementById('editSouvenirCategory').value.trim() || '伴手禮',
      name: document.getElementById('editSouvenirName').value.trim(),
      shop: document.getElementById('editSouvenirShop').value.trim(),
      priceRange: document.getElementById('editSouvenirPrice').value.trim() || '依現場標價',
      hours: document.getElementById('editSouvenirHours').value.trim() || '營業時間依門市公告',
      closedDay: document.getElementById('editSouvenirClosed').value.trim() || '依門市公告',
      qtyNote: document.getElementById('editSouvenirQtyNote').value.trim(),
      highlight: document.getElementById('editSouvenirHighlight').value.trim(),
      address: document.getElementById('editSouvenirAddress').value.trim(),
      url: document.getElementById('editSouvenirUrl').value.trim() || null,
      verifiedAt: document.getElementById('editSouvenirVerifiedAt').value.trim()
    };

    const idx = list.findIndex((s) => s.id === payload.id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...payload };
    } else {
      list.push({ ...payload, bought: false });
    }

    saveDraft();
    renderSouvenirsPage();
    closeSouvenirModal(`[data-edit-souvenir="${escAttr(payload.id)}"]`, '#addSouvenirBtn');
    showToast(`已儲存伴手禮「${payload.name}」`);
  }

  function deleteSouvenirById(souvenirId) {
    const list = state.data.souvenirs || [];
    const target = list.find((s) => s.id === souvenirId);
    if (!target) return;
    pushUndoSnapshot();
    state.data.souvenirs = list.filter((s) => s.id !== souvenirId);
    if (
      state.souvenirAreaFilter !== 'all' &&
      !state.data.souvenirs.some((s) => s.area === state.souvenirAreaFilter)
    ) {
      state.souvenirAreaFilter = 'all';
    }
    if (
      state.souvenirCategoryFilter !== 'all' &&
      !state.data.souvenirs.some((s) => s.category === state.souvenirCategoryFilter)
    ) {
      state.souvenirCategoryFilter = 'all';
    }
    saveDraft();
    renderSouvenirsPage();
    closeSouvenirModal('#addSouvenirBtn');
    updateUndoButton();
    showToast(`已刪除伴手禮「${target.name}」（可按復原恢復）`);
  }

  function toggleSouvenirBought(souvenirId) {
    const list = state.data.souvenirs || [];
    const item = list.find((s) => s.id === souvenirId);
    if (!item) return;
    const btnSelector = `[data-toggle-souvenir="${escAttr(souvenirId)}"]`;
    const wasFocused = document.activeElement && document.activeElement.matches(btnSelector);
    pushUndoSnapshot();
    item.bought = !item.bought;
    saveDraft();
    renderSouvenirsPage();
    updateUndoButton();
    if (wasFocused) {
      const nextFocus = document.querySelector(btnSelector) || document.getElementById('souvenirSearchInput');
      if (nextFocus) nextFocus.focus();
    }
    showToast(item.bought ? `已標記入手「${item.name}」` : `已取消入手標記「${item.name}」`);
  }

  function renderSouvenirsResultsOnly() {
    const resultsWrap = document.getElementById('souvenirsResultsRegion');
    const summaryEl = document.getElementById('souvenirsCountSummary');
    const clearBtn = document.getElementById('souvenirClearFilterBtn');
    if (!resultsWrap) return;

    const list = state.data.souvenirs || [];
    const filtered = list.filter(matchesSouvenirItem);
    const hasFilter =
      Boolean(state.souvenirSearch.trim()) ||
      state.souvenirBoughtFilter !== 'all' ||
      state.souvenirCategoryFilter !== 'all' ||
      state.souvenirAreaFilter !== 'all';

    if (summaryEl) {
      summaryEl.textContent = hasFilter
        ? `篩選結果：顯示 ${filtered.length} / 共 ${list.length} 項`
        : `目前顯示全部 ${list.length} 項`;
    }
    if (clearBtn) {
      clearBtn.hidden = !hasFilter;
    }

    resultsWrap.innerHTML =
      filtered.length === 0
        ? `<div class="card-box" style="grid-column:1 / -1;"><div class="card-box-body"><p style="margin:0;">沒有符合目前搜尋或篩選條件的伴手禮項目，請調整關鍵字、清除篩選或點擊「＋ 新增伴手禮」。</p></div></div>`
        : filtered
            .map((s) => {
              const mapUrl = buildCardMapUrl(s);
              return `
                <article class="card-box souvenir-card ${s.bought ? 'is-bought' : ''}">
                  <div class="card-box-header" style="background:var(--green);">
                    <div>
                      <div style="font-size:0.76rem;font-weight:700;">${escapeHtml(s.area)}｜${escapeHtml(s.category)}${s.qtyNote ? `｜${escapeHtml(s.qtyNote)}` : ''}</div>
                      <h3>🎁 ${escapeHtml(s.name)}</h3>
                    </div>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
                      <button type="button" class="souvenir-bought-btn ${s.bought ? 'is-bought' : ''}" data-toggle-souvenir="${escapeHtml(s.id)}" aria-pressed="${s.bought ? 'true' : 'false'}">
                        ${s.bought ? '✅ 已入手' : '⬜ 待採購'}
                      </button>
                      <a class="nav-link-pill" href="${escapeHtml(mapUrl)}" target="_blank" rel="noopener noreferrer">↗ Google 地圖</a>
                      <button type="button" class="mini-action-btn" data-edit-souvenir="${escapeHtml(s.id)}">✏️ 編輯</button>
                      <button type="button" class="mini-action-btn" data-delete-souvenir="${escapeHtml(s.id)}" style="color:var(--coral-deep);border-color:var(--coral-deep);">🗑 刪除</button>
                    </div>
                  </div>
                  <div class="stay-card-body">
                    <div class="stay-info-line"><strong>購買店鋪：</strong>${escapeHtml(s.shop)}</div>
                    <div class="stay-info-line"><strong>推薦特色：</strong>${escapeHtml(s.highlight)}</div>
                    <div class="stay-info-line"><strong>參考價格：</strong>${escapeHtml(s.priceRange)}</div>
                    <div class="stay-info-line"><strong>營業時間：</strong>${escapeHtml(s.hours)}｜${escapeHtml(s.closedDay)}</div>
                    <div class="stay-info-line"><span class="verified-date-pill ${s.verifiedAt ? 'is-verified' : ''}">🗓 ${escapeHtml(formatVerifiedLabel(s.verifiedAt))}</span></div>
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:4px;">
                      <span style="font-size:0.78rem;color:var(--ink-muted);">📍 ${escapeHtml(s.address)}</span>
                      ${
                        s.url
                          ? `<a class="card-source-link" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">🔗 官方網站</a>`
                          : ''
                      }
                    </div>
                  </div>
                </article>
              `;
            })
            .join('');

    resultsWrap.querySelectorAll('[data-toggle-souvenir]').forEach((btn) => {
      btn.addEventListener('click', () => toggleSouvenirBought(btn.dataset.toggleSouvenir));
    });

    resultsWrap.querySelectorAll('[data-edit-souvenir]').forEach((btn) => {
      btn.addEventListener('click', () => openSouvenirModal(btn.dataset.editSouvenir, btn));
    });

    resultsWrap.querySelectorAll('[data-delete-souvenir]').forEach((btn) => {
      btn.addEventListener('click', () => deleteSouvenirById(btn.dataset.deleteSouvenir));
    });
  }

  function renderSouvenirsPage() {
    const container = document.getElementById('souvenirsContainer');
    if (!container) return;

    const list = state.data.souvenirs || [];
    const areas = ['all', ...Array.from(new Set(list.map((s) => s.area)))];
    const categories = ['all', ...Array.from(new Set(list.map((s) => s.category)))];
    const boughtModes = ['all', 'todo', 'bought'];
    if (!areas.includes(state.souvenirAreaFilter)) state.souvenirAreaFilter = 'all';
    if (!categories.includes(state.souvenirCategoryFilter)) state.souvenirCategoryFilter = 'all';
    if (!boughtModes.includes(state.souvenirBoughtFilter)) state.souvenirBoughtFilter = 'all';

    const boughtCount = list.filter((s) => s.bought).length;
    const boughtLabels = { todo: '⬜ 未採購', bought: '✅ 已入手' };
    const boughtButtons = renderFilterPills(
      boughtModes,
      state.souvenirBoughtFilter,
      'data-souvenir-bought',
      '全部狀態',
      'bought-filter-btn',
      (val) => boughtLabels[val] || val
    );
    const catButtons = renderFilterPills(
      categories,
      state.souvenirCategoryFilter,
      'data-souvenir-cat',
      '全部品類',
      'kind-filter-btn',
      (val) => (SOUVENIR_CAT_ICONS[val] ? `${SOUVENIR_CAT_ICONS[val]} ${val}` : val)
    );
    const areaButtons = renderFilterPills(areas, state.souvenirAreaFilter, 'data-souvenir-area', '全部地區', 'souvenir-filter-btn');

    container.innerHTML = `
      <div class="packing-toolbar list-toolbar-card">
        <div class="list-toolbar-head">
          <div>
            <strong style="font-size:1.05rem;">🎁 九州佐賀・福岡伴手禮採買清單（共 ${list.length} 項｜已入手 ${boughtCount} / ${list.length}）</strong>
            <div style="font-size:0.8rem;color:var(--ink-muted);margin-top:2px;">
              可直接新增、編輯購買數量或勾選採購進度！｜<strong id="souvenirsCountSummary"></strong>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            <button type="button" id="souvenirUndoBtn" class="tool-btn" ${state.undoStack.length === 0 ? 'disabled' : ''}>↺ 復原</button>
            <button type="button" id="addSouvenirBtn" class="btn-primary" style="padding:5px 13px;font-size:0.84rem;">＋ 新增伴手禮</button>
          </div>
        </div>

        <div class="list-search-row">
          <input
            type="search"
            id="souvenirSearchInput"
            class="field-input list-search-input"
            placeholder="🔍 搜尋伴手禮名稱、店鋪、地區、特色或備忘..."
            aria-label="搜尋伴手禮清單"
            value="${escapeHtml(state.souvenirSearch)}"
          />
          <button type="button" id="souvenirClearFilterBtn" class="tool-btn" hidden>✕ 清除搜尋與篩選</button>
        </div>

        <div class="food-filter-stack">
          <div class="food-filter-bar" role="group" aria-label="按採購狀態篩選伴手禮">${boughtButtons}</div>
          <div class="food-filter-bar" role="group" aria-label="按品類篩選伴手禮">${catButtons}</div>
          <div class="food-filter-bar" role="group" aria-label="按地區篩選伴手禮">${areaButtons}</div>
        </div>
      </div>
      <div id="souvenirsResultsRegion" class="food-grid" aria-live="polite"></div>
    `;

    renderSouvenirsResultsOnly();

    const searchInput = document.getElementById('souvenirSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        state.souvenirSearch = searchInput.value;
        renderSouvenirsResultsOnly();
      });
    }

    const clearBtn = document.getElementById('souvenirClearFilterBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        state.souvenirSearch = '';
        state.souvenirBoughtFilter = 'all';
        state.souvenirCategoryFilter = 'all';
        state.souvenirAreaFilter = 'all';
        renderSouvenirsPage();
        const fresh = document.getElementById('souvenirSearchInput');
        if (fresh) fresh.focus();
      });
    }

    const syncSouvenirPills = (selector, attrKey, currentVal) => {
      container.querySelectorAll(selector).forEach((b) => {
        const active = b.dataset[attrKey] === currentVal;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    };

    container.querySelectorAll('[data-souvenir-bought]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.souvenirBoughtFilter = btn.dataset.souvenirBought;
        syncSouvenirPills('[data-souvenir-bought]', 'souvenirBought', state.souvenirBoughtFilter);
        renderSouvenirsResultsOnly();
      });
    });

    container.querySelectorAll('[data-souvenir-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.souvenirCategoryFilter = btn.dataset.souvenirCat;
        syncSouvenirPills('[data-souvenir-cat]', 'souvenirCat', state.souvenirCategoryFilter);
        renderSouvenirsResultsOnly();
      });
    });

    container.querySelectorAll('[data-souvenir-area]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.souvenirAreaFilter = btn.dataset.souvenirArea;
        syncSouvenirPills('[data-souvenir-area]', 'souvenirArea', state.souvenirAreaFilter);
        renderSouvenirsResultsOnly();
      });
    });

    const addBtn = document.getElementById('addSouvenirBtn');
    if (addBtn) addBtn.addEventListener('click', () => openSouvenirModal(null, addBtn));

    const undoBtn = document.getElementById('souvenirUndoBtn');
    if (undoBtn) undoBtn.addEventListener('click', undoLastAction);
  }

  // ==================== 聖地人孔蓋獨立分頁 (#manholespage) ====================
  function renderManholesPage() {
    const container = document.getElementById('manholesContainer');
    if (!container) return;

    const list = state.data.manholes || [];
    const done = list.filter((m) => m.checked).length;
    const pct = list.length > 0 ? Math.round((done / list.length) * 100) : 0;

    const rows = list
      .map((m, idx) => {
        const gUrl = MapEngine.buildGooglePlaceUrl({ title: `${m.character}人孔蓋`, address: m.spot, lat: m.lat, lng: m.lng });
        return `
          <tr class="${m.checked ? 'is-checked' : ''}">
            <td>
              <input type="checkbox" data-manhole-idx="${idx}" ${m.checked ? 'checked' : ''} aria-label="已收集 ${escapeHtml(m.character)} (${escapeHtml(m.city)})" />
            </td>
            <td><strong>Day ${m.day}</strong></td>
            <td>${escapeHtml(m.city)}</td>
            <td><span class="cat-badge" data-cat="spot">${escapeHtml(m.character)}</span></td>
            <td>${escapeHtml(m.spot)}</td>
            <td><a class="nav-link-pill" href="${escapeHtml(gUrl)}" target="_blank" rel="noopener noreferrer">↗ Google 地圖</a></td>
          </tr>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="packing-toolbar">
        <div>
          <strong style="font-size:1.05rem;">🎭《佐賀偶像是傳奇》順路人孔蓋收集總表（共 ${list.length} 枚）</strong>
          <div class="packing-progress-wrap" style="margin-top:6px;">
            <div class="progress-bar-shell"><div class="progress-bar-fill" style="width:${pct}%;"></div></div>
            <span style="font-size:0.84rem;font-weight:700;">已收集 ${done}/${list.length} (${pct}%)</span>
          </div>
        </div>
        <button type="button" class="tool-btn" id="jumpDay2ManholesBtn">📅 回到行程規劃</button>
      </div>
      <div class="card-box">
        <div class="card-box-body expense-table-wrap">
          <table class="expense-table">
            <thead>
              <tr><th>完成</th><th>天數</th><th>城市</th><th>角色</th><th>設置地點</th><th>位置導航</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-manhole-idx]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const i = Number(cb.dataset.manholeIdx);
        if (state.data.manholes[i]) {
          state.data.manholes[i].checked = cb.checked;
          saveDraft();
          renderManholesPage();
          const fresh = document.querySelector(`[data-manhole-idx="${escAttr(cb.dataset.manholeIdx)}"]`);
          if (fresh) fresh.focus();
        }
      });
    });

    const jumpBtn = document.getElementById('jumpDay2ManholesBtn');
    if (jumpBtn) {
      jumpBtn.addEventListener('click', () => switchPage('planner'));
    }
  }

  // ==================== 出發前清單與行李清單 (#packingpage) ====================
  function renderPackingPage() {
    const container = document.getElementById('packingContainer');
    if (!container) return;

    const todos = state.data.preTripChecklist || [];
    const todoDone = todos.filter((t) => t.checked).length;

    const allPackItems = state.data.packingGroups.flatMap((g) => g.items);
    const packDone = allPackItems.filter((p) => p.checked).length;
    const packPct = allPackItems.length > 0 ? Math.round((packDone / allPackItems.length) * 100) : 0;

    const q = state.packSearch.trim().toLowerCase();

    const groupsHtml = state.data.packingGroups
      .map((grp) => {
        const filtered = grp.items.filter((item) => {
          if (state.packFilter === 'todo' && item.checked) return false;
          if (state.packFilter === 'done' && !item.checked) return false;
          if (q) {
            return `${item.name} ${item.note || ''}`.toLowerCase().includes(q);
          }
          return true;
        });

        const grpDone = grp.items.filter((i) => i.checked).length;
        return `
          <section class="card-box">
            <div class="card-box-header pack-group-head-${escapeHtml(grp.colorKey)}">
              <h3>${escapeHtml(grp.title)}</h3>
              <span class="meta-pill">${grpDone}/${grp.items.length}</span>
            </div>
            <div class="card-box-body">
              <div class="check-list-rows">
                ${
                  filtered.length === 0
                    ? '<p style="margin:0;font-size:0.82rem;color:var(--ink-muted);">此條件下無符合項目</p>'
                    : filtered
                        .map(
                          (item) => `
                            <label class="check-row ${item.checked ? 'is-checked' : ''}">
                              <input type="checkbox" data-pack-id="${escapeHtml(item.id)}" ${item.checked ? 'checked' : ''} />
                              <div>
                                <div class="check-title"><strong>${escapeHtml(item.name)}</strong> <span style="font-size:0.78rem;">（${escapeHtml(item.qty)}）</span></div>
                                ${item.note ? `<div class="check-meta">${escapeHtml(item.note)}</div>` : ''}
                              </div>
                            </label>
                          `
                        )
                        .join('')
                }
              </div>
            </div>
          </section>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="card-box" style="margin-bottom:16px;">
        <div class="card-box-header" style="background:var(--yellow);">
          <h2>✅ 出發前待辦與預訂確認清單（${todoDone}/${todos.length}）</h2>
          <button type="button" id="addTodoBtn" class="tool-btn">＋ 新增待辦</button>
        </div>
        <div class="card-box-body">
          <div class="check-list-rows">
            ${todos
              .map(
                (t) => `
                  <label class="check-row ${t.checked ? 'is-checked' : ''}">
                    <input type="checkbox" data-todo-id="${escapeHtml(t.id)}" ${t.checked ? 'checked' : ''} />
                    <div>
                      <div class="check-title"><span class="meta-pill" style="margin-right:6px;">${escapeHtml(t.stage)}</span><strong>${escapeHtml(t.text)}</strong></div>
                      ${t.note ? `<div class="check-meta">${escapeHtml(t.note)}</div>` : ''}
                    </div>
                  </label>
                `
              )
              .join('')}
          </div>
        </div>
      </div>

      <div class="packing-toolbar" style="margin-bottom:16px;">
        <div>
          <strong style="font-size:1.05rem;">🧳 行李清單（6 色分類）</strong>
          <div class="packing-progress-wrap" style="margin-top:6px;">
            <div class="progress-bar-shell"><div class="progress-bar-fill" style="width:${packPct}%;"></div></div>
            <span style="font-size:0.84rem;font-weight:700;">${packDone}/${allPackItems.length} (${packPct}%)</span>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
          <input type="search" id="packSearchInput" class="field-input" style="width:190px;" placeholder="搜尋行李項目..." aria-label="搜尋行李清單" value="${escapeHtml(state.packSearch)}" />
          <select id="packFilterSelect" class="field-input" style="width:125px;" aria-label="篩選行李完成狀態">
            <option value="all" ${state.packFilter === 'all' ? 'selected' : ''}>全部顯示</option>
            <option value="todo" ${state.packFilter === 'todo' ? 'selected' : ''}>尚未完成</option>
            <option value="done" ${state.packFilter === 'done' ? 'selected' : ''}>已完成</option>
          </select>
          <button type="button" id="addPackItemBtn" class="tool-btn">＋ 新增行李</button>
        </div>
      </div>

      <div class="packing-groups-grid">${groupsHtml}</div>
    `;

    container.querySelectorAll('[data-todo-id]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const todoId = cb.dataset.todoId;
        const target = state.data.preTripChecklist.find((t) => t.id === todoId);
        if (target) {
          target.checked = cb.checked;
          saveDraft();
          renderPackingPage();
          const fresh = document.querySelector(`[data-todo-id="${escAttr(todoId)}"]`);
          if (fresh) fresh.focus();
        }
      });
    });

    container.querySelectorAll('[data-pack-id]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const packId = cb.dataset.packId;
        state.data.packingGroups.forEach((g) => {
          const it = g.items.find((x) => x.id === packId);
          if (it) it.checked = cb.checked;
        });
        saveDraft();
        renderPackingPage();
        const fresh = document.querySelector(`[data-pack-id="${escAttr(packId)}"]`);
        if (fresh) fresh.focus();
      });
    });

    const searchInput = document.getElementById('packSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        state.packSearch = searchInput.value;
        renderPackingPage();
        const fresh = document.getElementById('packSearchInput');
        if (fresh) {
          fresh.focus();
          fresh.setSelectionRange(fresh.value.length, fresh.value.length);
        }
      });
    }

    const filterSel = document.getElementById('packFilterSelect');
    if (filterSel) {
      filterSel.addEventListener('change', () => {
        state.packFilter = filterSel.value;
        renderPackingPage();
        const fresh = document.getElementById('packFilterSelect');
        if (fresh) fresh.focus();
      });
    }

    const addTodoBtn = document.getElementById('addTodoBtn');
    if (addTodoBtn) {
      addTodoBtn.addEventListener('click', () => {
        const text = window.prompt('請輸入新的出發前待辦事項：');
        if (!text || !text.trim()) return;
        pushUndoSnapshot();
        state.data.preTripChecklist.push({
          id: `todo-${Date.now()}`,
          stage: '自訂待辦',
          text: text.trim(),
          checked: false,
          note: ''
        });
        saveDraft();
        renderPackingPage();
        showToast('已新增出發前待辦');
      });
    }

    const addPackBtn = document.getElementById('addPackItemBtn');
    if (addPackBtn) {
      addPackBtn.addEventListener('click', () => {
        const name = window.prompt('請輸入要攜帶的行李物品名稱（將加至最後一組）：');
        if (!name || !name.trim()) return;
        pushUndoSnapshot();
        const grp = state.data.packingGroups[state.data.packingGroups.length - 1];
        grp.items.push({
          id: `pk-${Date.now()}`,
          name: name.trim(),
          qty: '1 份',
          note: '自訂新增項目',
          checked: false
        });
        saveDraft();
        renderPackingPage();
        showToast('已新增行李項目');
      });
    }
  }

  // ==================== Modal：新增／編輯行程或交通 ====================
  function openItemModal(itemId, triggerEl) {
    const modal = document.getElementById('itemModal');
    const titleEl = document.getElementById('itemModalTitle');
    const delBtn = document.getElementById('deleteItemBtn');
    const dateSel = document.getElementById('editDate');
    if (!modal || !dateSel) return;

    dateSel.innerHTML = state.data.days
      .map((d) => `<option value="${escapeHtml(d.date)}">Day ${d.dayNum}｜${escapeHtml(d.shortDate)} (${escapeHtml(d.weekdayLabel)})</option>`)
      .join('');

    const item = itemId ? state.data.items.find((it) => it.id === itemId) : null;
    if (item) {
      titleEl.textContent = item.category === 'transport' ? '🚌 編輯交通路段與估價' : '✏️ 編輯行程項目';
      document.getElementById('editItemId').value = item.id;
      dateSel.value = item.date;
      document.getElementById('editCategory').value = item.category;
      document.getElementById('editStartTime').value = item.startTime;
      document.getElementById('editDuration').value = item.durationMin || 30;
      document.getElementById('editTitle').value = item.title;
      document.getElementById('editAddress').value = item.address || '';
      document.getElementById('editLat').value = item.lat != null ? item.lat : '';
      document.getElementById('editLng').value = item.lng != null ? item.lng : '';
      document.getElementById('editTransportMode').value = item.transportMode || 'walk';
      document.getElementById('editCostUnit').value = (item.cost && item.cost.unitType) || 'tbd';
      document.getElementById('editCostAmount').value = item.cost && item.cost.amount != null ? item.cost.amount : '';
      document.getElementById('editCostCurrency').value = (item.cost && item.cost.currency) || 'JPY';
      document.getElementById('editCostStatus').value = (item.cost && item.cost.status) || 'tbd';
      document.getElementById('editNotes').value = item.notes || '';
      document.getElementById('editVerifiedAt').value = item.verifiedAt || '';
      document.getElementById('editMustGo').checked = Boolean(item.mustGo);
      document.getElementById('editLocked').checked = Boolean(item.locked);
      document.getElementById('editConfirmed').checked = Boolean(item.confirmed);
      delBtn.hidden = false;
    } else {
      titleEl.textContent = '➕ 新增行程或交通';
      document.getElementById('editItemId').value = '';
      dateSel.value = state.activeDayDate;
      document.getElementById('editCategory').value = 'spot';
      document.getElementById('editStartTime').value = '10:00';
      document.getElementById('editDuration').value = 60;
      document.getElementById('editTitle').value = '';
      document.getElementById('editAddress').value = '';
      document.getElementById('editLat').value = '';
      document.getElementById('editLng').value = '';
      document.getElementById('editTransportMode').value = 'walk';
      document.getElementById('editCostUnit').value = 'per_person';
      document.getElementById('editCostAmount').value = '';
      document.getElementById('editCostCurrency').value = 'JPY';
      document.getElementById('editCostStatus').value = 'tbd';
      document.getElementById('editNotes').value = '';
      document.getElementById('editVerifiedAt').value = '';
      document.getElementById('editMustGo').checked = false;
      document.getElementById('editLocked').checked = false;
      document.getElementById('editConfirmed').checked = true;
      delBtn.hidden = true;
    }

    openAccessibleModal(modal, triggerEl);
  }

  function closeItemModal(...fallbackSelectors) {
    closeAccessibleModal(document.getElementById('itemModal'), ...fallbackSelectors, '#dockToggleBtn');
  }

  function saveItemFromModal(e) {
    e.preventDefault();
    const idVal = document.getElementById('editItemId').value;
    const rawAmt = document.getElementById('editCostAmount').value.trim();
    const unitType = document.getElementById('editCostUnit').value;
    const parsedAmt = unitType === 'free' ? 0 : rawAmt === '' ? null : Number(rawAmt);
    const latRaw = document.getElementById('editLat').value.trim();
    const lngRaw = document.getElementById('editLng').value.trim();

    pushUndoSnapshot();

    const payload = {
      id: idVal || `custom-${Date.now()}`,
      date: document.getElementById('editDate').value,
      category: document.getElementById('editCategory').value,
      startTime: document.getElementById('editStartTime').value,
      durationMin: Math.max(5, Number(document.getElementById('editDuration').value) || 30),
      title: document.getElementById('editTitle').value.trim(),
      address: document.getElementById('editAddress').value.trim(),
      lat: latRaw !== '' ? Number(latRaw) : null,
      lng: lngRaw !== '' ? Number(lngRaw) : null,
      transportMode: document.getElementById('editTransportMode').value,
      cost: {
        unitType: parsedAmt === null && unitType !== 'free' ? unitType : unitType,
        amount: parsedAmt,
        currency: document.getElementById('editCostCurrency').value,
        status: parsedAmt === null ? 'tbd' : document.getElementById('editCostStatus').value,
        note: parsedAmt === null ? '待估（未填金額）' : ''
      },
      notes: document.getElementById('editNotes').value.trim(),
      verifiedAt: document.getElementById('editVerifiedAt').value.trim(),
      mustGo: document.getElementById('editMustGo').checked,
      locked: document.getElementById('editLocked').checked,
      confirmed: document.getElementById('editConfirmed').checked
    };

    const existingIdx = state.data.items.findIndex((it) => it.id === payload.id);
    if (existingIdx >= 0) {
      const prev = state.data.items[existingIdx];
      state.data.items[existingIdx] = {
        ...prev,
        ...payload,
        cost: { ...prev.cost, ...payload.cost, note: payload.cost.note || (prev.cost && prev.cost.note) || '' }
      };
    } else {
      state.data.items.push(payload);
    }

    const recalc = ScheduleEngine.recalculateAroundItem(state.data.items, payload.id);
    state.data.items = recalc.items;
    state.activeDayDate = payload.date;
    state.focusedItemId = payload.id;

    saveDraft();
    renderAll();
    closeItemModal(`[data-edit-item="${escAttr(payload.id)}"]`, `[data-leg-edit="${escAttr(payload.id)}"]`, '#addItemBtn');
    showToast(
      `已儲存「${payload.title}」${recalc.updatedIds.length ? '（已更新相鄰未鎖定交通段）' : ''}`
    );
  }

  function deleteCurrentItem() {
    const idVal = document.getElementById('editItemId').value;
    if (!idVal) return;
    pushUndoSnapshot();
    state.data.items = state.data.items.filter((it) => it.id !== idVal);
    saveDraft();
    renderAll();
    closeItemModal('#addItemBtn');
    showToast('已刪除該項目（可按「復原」恢復）');
  }

  // ==================== Modal：航班編輯 ====================
  function openFlightModal(flightId, triggerEl) {
    const fl = state.data.flights.find((f) => f.id === flightId);
    const modal = document.getElementById('flightModal');
    if (!fl || !modal) return;

    document.getElementById('editFlightId').value = fl.id;
    document.getElementById('editFlightAirline').value = fl.airline || '';
    document.getElementById('editFlightNo').value = fl.flightNo || '';
    document.getElementById('editFlightOrigin').value = fl.originCode || '';
    document.getElementById('editFlightDest').value = fl.destCode || '';
    document.getElementById('editFlightTime').value = fl.time || '11:20';
    document.getElementById('editFlightPrice').value = fl.pricePerPerson != null ? fl.pricePerPerson : '';
    document.getElementById('editFlightNote').value = fl.note || '';
    document.getElementById('editFlightVerifiedAt').value = fl.verifiedAt || '';
    openAccessibleModal(modal, triggerEl);
  }

  function saveFlightModal(e) {
    e.preventDefault();
    const id = document.getElementById('editFlightId').value;
    const fl = state.data.flights.find((f) => f.id === id);
    if (!fl) return;

    pushUndoSnapshot();
    fl.airline = document.getElementById('editFlightAirline').value.trim();
    fl.flightNo = document.getElementById('editFlightNo').value.trim();
    fl.originCode = document.getElementById('editFlightOrigin').value.trim();
    fl.destCode = document.getElementById('editFlightDest').value.trim();
    fl.time = document.getElementById('editFlightTime').value;
    const pRaw = document.getElementById('editFlightPrice').value.trim();
    fl.pricePerPerson = pRaw === '' ? null : Number(pRaw);
    fl.status = fl.flightNo && !/待補填/.test(fl.flightNo) ? 'confirmed' : 'partial';
    fl.note = document.getElementById('editFlightNote').value.trim();
    fl.verifiedAt = document.getElementById('editFlightVerifiedAt').value.trim();

    // 同步至對應的交通項目 (d1-01 或 d7-03)
    const linkedItemId = fl.direction === 'outbound' ? 'd1-01' : 'd7-03';
    const linked = state.data.items.find((it) => it.id === linkedItemId);
    if (linked) {
      linked.startTime = fl.time;
      linked.cost = {
        unitType: 'per_person',
        amount: fl.pricePerPerson,
        currency: 'TWD',
        status: fl.pricePerPerson != null ? 'confirmed' : 'tbd',
        note: fl.pricePerPerson != null ? `${fl.airline} ${fl.flightNo} 機票` : '機票費用待補填'
      };
    }

    saveDraft();
    renderAll();
    closeAccessibleModal(document.getElementById('flightModal'), `[data-edit-flight="${escAttr(fl.id)}"]`);
    showToast('已更新航班與機票費用資料');
  }

  // ==================== 頁面切換與匯入匯出 ====================
  function switchPage(page, options = {}) {
    state.activePage = page;
    let activeLabel = '';
    document.querySelectorAll('.nav-tab-btn').forEach((btn) => {
      const active = btn.dataset.page === page;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
      btn.setAttribute('tabindex', active ? '0' : '-1');
      if (active) activeLabel = btn.textContent.trim();
    });

    const mobileBadge = document.getElementById('mobileActivePageBadge');
    if (mobileBadge && activeLabel) {
      mobileBadge.textContent = activeLabel;
    }

    document.getElementById('heroHeaderCard').hidden = page !== 'planner';
    Object.entries(PAGE_PANEL_IDS).forEach(([key, panelId]) => {
      const panel = document.getElementById(panelId);
      if (!panel) return;
      const isCurrent = key === page;
      panel.hidden = !isCurrent;
      panel.setAttribute('tabindex', isCurrent ? '0' : '-1');
    });

    if (!options.keepMobileMenuOpen) {
      setMobileNavOpen(false);
    }

    if (page === 'planner') {
      MapEngine.invalidate();
      updateMapView();
    } else if (page === 'expenses') {
      renderExpensesPage();
    } else if (page === 'stays') {
      renderStaysPage();
    } else if (page === 'food') {
      renderFoodPage();
    } else if (page === 'souvenirs') {
      renderSouvenirsPage();
    } else if (page === 'manholes') {
      renderManholesPage();
    } else if (page === 'packing') {
      renderPackingPage();
    }
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function openManholesModal() {
    const body = document.getElementById('manholesModalBody');
    const modal = document.getElementById('manholesModal');
    if (!body || !modal) return;
    body.innerHTML = `
      <table class="expense-table">
        <thead><tr><th>天數</th><th>城市</th><th>角色</th><th>設置地點</th></tr></thead>
        <tbody>
          ${state.data.manholes
            .map(
              (m) => `
              <tr>
                <td><strong>Day ${m.day}</strong></td>
                <td>${escapeHtml(m.city)}</td>
                <td><span class="cat-badge" data-cat="spot">${escapeHtml(m.character)}</span></td>
                <td>${escapeHtml(m.spot)}</td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
    `;
    openAccessibleModal(modal);
  }

  function updateBackupButton() {
    const restoreBtn = document.getElementById('dockRestoreBackupBtn');
    if (!restoreBtn) return;
    let hasBackup = false;
    try {
      const raw = localStorage.getItem(PRE_IMPORT_BACKUP_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        hasBackup = Boolean(parsed && parsed.data && Array.isArray(parsed.data.items));
      }
    } catch {}
    restoreBtn.hidden = !hasBackup;
  }

  function renderAll() {
    renderHeroAndFlights();
    renderDateBar(false);
    renderCalendarBody();
    renderRoutePanel();
    updateMapButtons();
    updateMapView();
    if (state.activePage === 'expenses') renderExpensesPage();
    if (state.activePage === 'stays') renderStaysPage();
    if (state.activePage === 'food') renderFoodPage();
    if (state.activePage === 'souvenirs') renderSouvenirsPage();
    if (state.activePage === 'manholes') renderManholesPage();
    if (state.activePage === 'packing') renderPackingPage();
    updateUndoButton();
    updateBackupButton();
  }

  function initEvents() {
    const navTabList = document.getElementById('navTabList');
    document.querySelectorAll('.nav-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchPage(btn.dataset.page));
    });

    bindTablistKeyboard(navTabList, '.nav-tab-btn', (targetBtn) => {
      switchPage(targetBtn.dataset.page);
      targetBtn.focus();
    });

    const mobileToggleBtn = document.getElementById('mobileNavToggleBtn');
    if (mobileToggleBtn) {
      mobileToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const nav = document.getElementById('topNav');
        const nextOpen = !(nav && nav.classList.contains('is-mobile-open'));
        setMobileNavOpen(nextOpen);
      });
    }

    document.addEventListener('click', (e) => {
      const nav = document.getElementById('topNav');
      if (nav && nav.classList.contains('is-mobile-open') && !e.target.closest('#topNav')) {
        setMobileNavOpen(false);
      }
    });

    document.querySelectorAll('[data-clear-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.dataset.clearDate);
        if (input) {
          input.value = '';
          input.focus();
        }
      });
    });

    const reduceBtn = document.getElementById('reduceMotionBtn');
    const applyReduceMotion = () => {
      document.body.classList.toggle('reduce-motion', state.reduceMotion);
      if (reduceBtn) {
        reduceBtn.classList.toggle('active', state.reduceMotion);
        reduceBtn.setAttribute('aria-pressed', String(state.reduceMotion));
      }
    };
    applyReduceMotion();
    if (reduceBtn) {
      reduceBtn.addEventListener('click', () => {
        state.reduceMotion = !state.reduceMotion;
        applyReduceMotion();
        showToast(state.reduceMotion ? '已開啟「減少動態效果」' : '已恢復繪本動態效果');
      });
    }

    document.getElementById('currencyToggleBtn').addEventListener('click', () => {
      state.currency = state.currency === 'JPY' ? 'TWD' : 'JPY';
      updateHeaderTotalCost();
    });

    document.getElementById('toggleBudgetBtn').addEventListener('click', () => {
      state.showBudget = !state.showBudget;
      updateHeaderTotalCost();
    });

    document.querySelectorAll('.viewtoggle-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.calendarView = btn.dataset.calview;
        renderCalendarBody();
      });
    });

    document.getElementById('undoBtn').addEventListener('click', undoLastAction);
    const addItemBtn = document.getElementById('addItemBtn');
    addItemBtn.addEventListener('click', () => openItemModal(null, addItemBtn));

    document.getElementById('previewroute').addEventListener('click', () => {
      if (!state.focusedItemId) {
        const items = getDayItems(state.activeDayDate);
        if (items.length > 0) state.focusedItemId = items[0].id;
      }
      state.mapPurpose = 'preview';
      updateMapButtons();
      updateMapView();
    });

    document.getElementById('fit').addEventListener('click', () => {
      state.mapPurpose = 'fit';
      updateMapButtons();
      updateMapView();
    });

    document.querySelectorAll('.provider-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mapProvider = btn.dataset.provider;
        document.querySelectorAll('.provider-btn').forEach((b) => b.classList.toggle('active', b === btn));
        MapEngine.setProvider(state.mapProvider);
        updateMapView();
      });
    });

    const routeToggleBtn = document.getElementById('routeToggleBtn');
    const routeBody = document.getElementById('routepanelBody');
    routeToggleBtn.addEventListener('click', () => {
      state.routePanelExpanded = !state.routePanelExpanded;
      routeToggleBtn.setAttribute('aria-expanded', String(state.routePanelExpanded));
      routeBody.hidden = !state.routePanelExpanded;
    });

    // 底部綠色工具按鈕
    const dockToggleBtn = document.getElementById('dockToggleBtn');
    const dockMenu = document.getElementById('dockMenu');
    dockToggleBtn.addEventListener('click', () => {
      const open = dockMenu.hidden;
      dockMenu.hidden = !open;
      dockToggleBtn.setAttribute('aria-expanded', String(open));
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.floating-dock') && !dockMenu.hidden) {
        dockMenu.hidden = true;
        dockToggleBtn.setAttribute('aria-expanded', 'false');
      }
    });

    document.getElementById('dockAddBtn').addEventListener('click', () => {
      dockMenu.hidden = true;
      dockToggleBtn.setAttribute('aria-expanded', 'false');
      openItemModal(null, dockToggleBtn);
    });

    document.getElementById('dockSyncBtn').addEventListener('click', () => {
      dockMenu.hidden = true;
      dockToggleBtn.setAttribute('aria-expanded', 'false');
      openSyncModal(dockToggleBtn);
    });

    document.getElementById('dockExportJsonBtn').addEventListener('click', () => {
      dockMenu.hidden = true;
      downloadFile('saga-fukuoka-2027-trip.json', JSON.stringify(state.data, null, 2), 'application/json');
      showToast('已匯出旅程 JSON 檔案');
    });

    document.getElementById('dockImportJsonBtn').addEventListener('click', () => {
      dockMenu.hidden = true;
      document.getElementById('jsonFileInput').click();
    });

    document.getElementById('jsonFileInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          const check = validateImportedTripJson(parsed);
          if (!check.valid) {
            throw new Error(check.error || '格式不符合旅程 JSON');
          }
          try {
            localStorage.setItem(
              PRE_IMPORT_BACKUP_KEY,
              JSON.stringify({ backedUpAt: new Date().toISOString(), data: clone(state.data) })
            );
          } catch {}
          pushUndoSnapshot();
          state.data = migrateTripData(parsed);
          state.activeDayDate = state.data.days[0].date;
          saveDraft();
          renderAll();
          showToast('已匯入 JSON（已保留匯入前備份，可用「復原」或選單還原）');
        } catch (err) {
          showToast(`❌ 匯入失敗：${err.message}（已保留目前資料）`);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    const restoreBackupBtn = document.getElementById('dockRestoreBackupBtn');
    if (restoreBackupBtn) {
      restoreBackupBtn.addEventListener('click', () => {
        dockMenu.hidden = true;
        try {
          const raw = localStorage.getItem(PRE_IMPORT_BACKUP_KEY);
          if (!raw) {
            showToast('目前沒有可還原的匯入前備份');
            return;
          }
          const parsed = JSON.parse(raw);
          if (!parsed || !parsed.data) throw new Error('備份資料無效');
          pushUndoSnapshot();
          state.data = migrateTripData(parsed.data);
          state.activeDayDate = (state.data.days[0] && state.data.days[0].date) || state.activeDayDate;
          saveDraft();
          renderAll();
          showToast('已還原至 JSON 匯入前的備份資料');
        } catch (err) {
          showToast(`還原備份失敗：${err.message}`);
        }
      });
    }

    document.getElementById('dockExportIcsBtn').addEventListener('click', () => {
      dockMenu.hidden = true;
      const ics = ScheduleEngine.buildICS(state.data, state.data.items);
      downloadFile('saga-fukuoka-2027-jst.ics', ics, 'text/calendar;charset=utf-8');
      showToast(`已匯出 ICS 行事曆（時區 ${state.data.meta.timezone}）`);
    });

    document.getElementById('dockManholesBtn').addEventListener('click', () => {
      dockMenu.hidden = true;
      switchPage('manholes');
    });

    document.getElementById('dockResetBtn').addEventListener('click', () => {
      dockMenu.hidden = true;
      if (window.confirm('確定要還原為原始預設行程與清單資料嗎？（可按復原取消）')) {
        pushUndoSnapshot();
        state.data = clone(SEED);
        localStorage.removeItem(DRAFT_KEY);
        state.activeDayDate = state.data.days[0].date;
        renderAll();
        showToast('已恢復為原始旅程資料');
      }
    });

    // Modals
    document.getElementById('closeItemModalBtn').addEventListener('click', () => closeItemModal());
    document.getElementById('cancelItemModalBtn').addEventListener('click', () => closeItemModal());
    document.getElementById('itemForm').addEventListener('submit', saveItemFromModal);
    document.getElementById('deleteItemBtn').addEventListener('click', deleteCurrentItem);

    document.getElementById('closeFlightModalBtn').addEventListener('click', () => {
      closeAccessibleModal(document.getElementById('flightModal'));
    });
    document.getElementById('cancelFlightModalBtn').addEventListener('click', () => {
      closeAccessibleModal(document.getElementById('flightModal'));
    });
    document.getElementById('flightForm').addEventListener('submit', saveFlightModal);

    document.getElementById('closeFoodModalBtn').addEventListener('click', () => closeFoodModal());
    document.getElementById('cancelFoodModalBtn').addEventListener('click', () => closeFoodModal());
    document.getElementById('foodForm').addEventListener('submit', saveFoodFromModal);
    document.getElementById('deleteFoodModalBtn').addEventListener('click', () => {
      const id = document.getElementById('editFoodId').value;
      if (id) deleteFoodById(id);
    });

    document.getElementById('closeSouvenirModalBtn').addEventListener('click', () => closeSouvenirModal());
    document.getElementById('cancelSouvenirModalBtn').addEventListener('click', () => closeSouvenirModal());
    document.getElementById('souvenirForm').addEventListener('submit', saveSouvenirFromModal);
    document.getElementById('deleteSouvenirModalBtn').addEventListener('click', () => {
      const id = document.getElementById('editSouvenirId').value;
      if (id) deleteSouvenirById(id);
    });

    document.getElementById('closeManholesModalBtn').addEventListener('click', () => {
      closeAccessibleModal(document.getElementById('manholesModal'));
    });
    document.getElementById('closeManholesModalBtn2').addEventListener('click', () => {
      closeAccessibleModal(document.getElementById('manholesModal'));
    });

    // Google 試算表同步 Modal
    document.getElementById('syncStatusBtn').addEventListener('click', () => {
      const syncBtn = document.getElementById('syncStatusBtn');
      const mobileToggle = document.getElementById('mobileNavToggleBtn');
      const fallbackTrigger = mobileToggle && mobileToggle.offsetParent !== null ? mobileToggle : syncBtn;
      setMobileNavOpen(false);
      openSyncModal(fallbackTrigger);
    });
    document.getElementById('closeSyncModalBtn').addEventListener('click', () => closeSyncModal());
    document.getElementById('closeSyncModalBtn2').addEventListener('click', () => closeSyncModal());

    document.getElementById('syncConfigForm').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!window.SyncEngine) return;
      window.SyncEngine.updateConfig({
        scriptUrl: document.getElementById('syncScriptUrl').value,
        device: document.getElementById('syncDeviceLabel').value,
        token: document.getElementById('syncTokenInput').value,
        autoSync: document.getElementById('syncAutoToggle').checked,
        pollIntervalSec: Number(document.getElementById('syncPollInterval').value || 30)
      });
      renderSyncModalBody();
      showToast('已儲存 Google 試算表同步設定');
    });

    document.getElementById('syncTestBtn').addEventListener('click', async () => {
      if (!window.SyncEngine) return;
      window.SyncEngine.updateConfig({
        scriptUrl: document.getElementById('syncScriptUrl').value,
        device: document.getElementById('syncDeviceLabel').value,
        token: document.getElementById('syncTokenInput').value,
        autoSync: document.getElementById('syncAutoToggle').checked,
        pollIntervalSec: Number(document.getElementById('syncPollInterval').value || 30)
      });
      const resp = await window.SyncEngine.testConnection();
      renderSyncModalBody();
      showToast(resp.ok ? `連線成功（雲端 v${resp.revision}）` : (resp.error || '連線失敗'));
    });

    document.getElementById('syncDisconnectBtn').addEventListener('click', () => {
      if (!window.SyncEngine) return;
      window.SyncEngine.clearConfig();
      renderSyncModalBody();
      showToast('已解除 Google 試算表同步綁定');
    });

    document.getElementById('syncPushNowBtn').addEventListener('click', async () => {
      if (!window.SyncEngine) return;
      await window.SyncEngine.pushNow({ force: false, silent: false });
      renderSyncModalBody();
    });

    document.getElementById('syncPullNowBtn').addEventListener('click', async () => {
      if (!window.SyncEngine) return;
      await window.SyncEngine.pullNow({ forceApply: false, silent: false });
      renderSyncModalBody();
    });

    document.getElementById('syncUseCloudBtn').addEventListener('click', async () => {
      if (!window.SyncEngine) return;
      await window.SyncEngine.pullNow({ forceApply: true, silent: false });
      renderSyncModalBody();
    });

    document.getElementById('syncForcePushBtn').addEventListener('click', async () => {
      if (!window.SyncEngine) return;
      await window.SyncEngine.pushNow({ force: true, silent: false });
      renderSyncModalBody();
    });

    document.getElementById('syncShareLinkBtn').addEventListener('click', async () => {
      if (!window.SyncEngine) return;
      const shareUrl = window.SyncEngine.buildShareUrl();
      if (!shareUrl) {
        showToast('請先填入並儲存試算表 Web App 網址');
        return;
      }
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast('已複製含試算表設定的旅伴分享連結！');
      } catch {
        window.prompt('請複製以下旅伴同步連結：', shareUrl);
      }
    });

    document.getElementById('syncCopyScriptBtn').addEventListener('click', async () => {
      try {
        const res = await fetch('./google-sheets-sync/Code.gs', { cache: 'no-store' });
        if (!res.ok) throw new Error('無法讀取 Code.gs');
        const text = await res.text();
        await navigator.clipboard.writeText(text);
        showToast('已複製 Google Apps Script 程式碼（Code.gs）！');
      } catch {
        showToast('請直接開啟資料夾中的 google-sheets-sync/Code.gs 複製貼上');
      }
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          closeAccessibleModal(backdrop);
        }
      });
    });

    document.addEventListener('keydown', (e) => {
      const activeModal = getTopOpenModal();
      if (activeModal) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeAccessibleModal(activeModal);
          return;
        }
        if (e.key === 'Tab') {
          const focusables = getFocusableIn(activeModal);
          if (focusables.length === 0) {
            e.preventDefault();
            return;
          }
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey) {
            if (document.activeElement === first || !activeModal.contains(document.activeElement)) {
              e.preventDefault();
              last.focus();
            }
          } else if (document.activeElement === last || !activeModal.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }

      if (e.key === 'Escape') {
        const nav = document.getElementById('topNav');
        if (nav && nav.classList.contains('is-mobile-open')) {
          setMobileNavOpen(false);
          const toggleBtn = document.getElementById('mobileNavToggleBtn');
          if (toggleBtn) toggleBtn.focus();
        }
      }
    });
  }

  function renderSyncStatusUI(snapshot) {
    const snap = snapshot || (window.SyncEngine ? window.SyncEngine.getSnapshot() : null);
    if (!snap) return;

    const pill = document.getElementById('syncStatusBtn');
    if (pill) {
      pill.dataset.syncState = snap.status;
      const autoOn = Boolean(snap.cfg && snap.cfg.autoSync);
      if (snap.status === 'syncing') {
        pill.textContent = '🔄 自動同步中';
      } else if (snap.status === 'pending') {
        if (!snap.configured) {
          pill.textContent = '☁️ 自動同步：未設定';
        } else {
          pill.textContent = autoOn ? '⏳ 自動同步：待上傳' : '⏸ 自動同步：已關閉';
        }
      } else if (snap.status === 'synced') {
        pill.textContent = autoOn
          ? `✅ 自動同步 v${snap.meta.lastRevision || 1}`
          : `⏸ 自動同步：已關閉 (v${snap.meta.lastRevision || 1})`;
      } else if (snap.status === 'idle') {
        pill.textContent = autoOn ? '☁️ 自動同步：已連線' : '⏸ 自動同步：已關閉';
      } else if (snap.status === 'conflict') {
        pill.textContent = '⚠️ 自動同步：衝突';
      } else if (snap.status === 'error') {
        pill.textContent = '⚠️ 自動同步：失敗';
      } else {
        pill.textContent = '☁️ 自動同步：未設定';
      }
      pill.title = snap.statusMessage || 'Google 試算表自動同步狀態';
    }

    const modal = document.getElementById('syncModal');
    if (modal && !modal.hidden) {
      renderSyncModalBody(snap);
    }
  }

  function renderSyncModalBody(snapshot) {
    const snap = snapshot || (window.SyncEngine ? window.SyncEngine.getSnapshot() : null);
    if (!snap) return;

    const card = document.getElementById('syncStatusCard');
    const headline = document.getElementById('syncStatusHeadline');
    const revBadge = document.getElementById('syncRevBadge');
    const metaEl = document.getElementById('syncStatusMeta');
    const conflictBox = document.getElementById('syncConflictBox');
    const conflictMsg = document.getElementById('syncConflictMsg');

    if (card) card.dataset.syncState = snap.status;
    if (headline) headline.textContent = snap.statusMessage || 'Google 試算表同步';
    if (revBadge) {
      revBadge.textContent = snap.configured
        ? `試算表 v${snap.meta.lastRevision || 0}${snap.meta.dirty ? '（有未上傳變更）' : ''}`
        : '本機模式';
    }
    if (metaEl) {
      if (!snap.configured) {
        metaEl.textContent = '貼入 Google Apps Script 網址並儲存後，即可於筆電與手機間自動保持試算表同步。';
      } else {
        const hhmm = window.SyncEngine.formatShortTime(snap.meta.lastSyncedAt);
        metaEl.textContent = `裝置：${snap.cfg.device}｜自動同步：${snap.cfg.autoSync ? `每 ${snap.cfg.pollIntervalSec} 秒` : '已關閉'}${hhmm ? `｜上次同步 ${hhmm}（${snap.meta.lastUpdatedBy || snap.cfg.device}）` : ''}`;
      }
    }

    if (conflictBox) {
      const hasConflict = snap.status === 'conflict' && snap.conflictInfo;
      conflictBox.hidden = !hasConflict;
      if (hasConflict && conflictMsg) {
        const c = snap.conflictInfo;
        conflictMsg.textContent = `雲端試算表目前為 v${c.revision}（更新者：${c.updatedBy || '其他裝置'}），而本機仍有未送出的變更，請選擇要保留哪一份：`;
      }
    }
  }

  function openSyncModal(triggerEl) {
    const modal = document.getElementById('syncModal');
    if (!modal || !window.SyncEngine) return;
    const snap = window.SyncEngine.getSnapshot();
    document.getElementById('syncScriptUrl').value = snap.cfg.scriptUrl || '';
    document.getElementById('syncDeviceLabel').value = snap.cfg.device || '';
    document.getElementById('syncTokenInput').value = snap.cfg.token || '';
    document.getElementById('syncAutoToggle').checked = Boolean(snap.cfg.autoSync);
    document.getElementById('syncPollInterval').value = String(snap.cfg.pollIntervalSec || 30);
    renderSyncModalBody(snap);
    openAccessibleModal(modal, triggerEl);
  }

  function closeSyncModal() {
    closeAccessibleModal(document.getElementById('syncModal'), '#mobileNavToggleBtn', '#dockToggleBtn');
  }

  function isAnyModalOpen() {
    return ['itemModal', 'flightModal', 'foodModal', 'souvenirModal', 'manholesModal', 'syncModal'].some((id) => {
      const el = document.getElementById(id);
      return el && !el.hidden;
    });
  }

  function bootstrap() {
    MapEngine.init('map', (clickedId) => {
      state.focusedItemId = clickedId;
      state.mapPurpose = 'preview';
      updateMapButtons();
      renderRoutePanel();
      if (state.calendarView === 'timeline') {
        const row = document.querySelector(`.timeline-time-row[data-item-id="${clickedId}"]`);
        if (row) {
          row.scrollIntoView({ behavior: state.reduceMotion ? 'auto' : 'smooth', block: 'center' });
        }
      }
    });

    initEvents();
    renderAll();

    if (window.SyncEngine) {
      window.SyncEngine.init({
        defaultSyncConfig: SEED.syncConfig,
        getCurrentData: () => state.data,
        isModalOpen: isAnyModalOpen,
        notify: (msg) => showToast(msg),
        onStatusChange: (snap) => renderSyncStatusUI(snap),
        onRemoteData: (remoteData) => {
          pushUndoSnapshot();
          state.data = migrateTripData(remoteData);
          if (!state.data.days.some((d) => d.date === state.activeDayDate) && state.data.days[0]) {
            state.activeDayDate = state.data.days[0].date;
          }
          try {
            localStorage.setItem(DRAFT_KEY, JSON.stringify(state.data));
          } catch {}
          renderAll();
        }
      });
    }

    // 每 15 秒依旅程當地時區 (Asia/Tokyo) 更新紅線與 HH:MM，並刷新出發倒數
    setInterval(() => {
      updateTokyoNowLine();
      updateCountdown();
    }, 15000);
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
