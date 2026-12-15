/**
 * 排程、相鄰交通重算、衝突偵測、費用統計與 ICS 匯出引擎
 */

window.ScheduleEngine = (() => {
  const CATEGORY_LABELS = {
    spot: '景點',
    concert: '演唱會',
    food: '餐飲',
    hotel: '住宿',
    transport: '交通'
  };

  const MODE_LABELS = {
    flight: '飛機',
    highway_bus: '高速巴士',
    bus: '公車',
    train: 'JR / 鐵道',
    subway: '地鐵',
    shinkansen: '新幹線',
    car: '自駕',
    taxi: '計程車',
    bike: '腳踏車',
    walk: '步行',
    mixed: '多段轉乘'
  };

  function parseTimeToMin(hhmm) {
    if (!hhmm || typeof hhmm !== 'string') return 540;
    const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return 540;
    const h = Math.min(27, Math.max(0, Number(m[1])));
    const min = Math.min(59, Math.max(0, Number(m[2])));
    return h * 60 + min;
  }

  function minToTime(totalMin) {
    const clamped = Math.max(0, Math.min(26 * 60 + 59, Math.round(totalMin)));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  /**
   * 格式化時長：不足 1 小時顯示分鐘，滿 1 小時顯示小時與分鐘
   */
  function formatDuration(minutes) {
    const mins = Math.max(0, Math.round(Number(minutes) || 0));
    if (mins < 60) {
      return `${mins} 分`;
    }
    const h = Math.floor(mins / 60);
    const rem = mins % 60;
    return `${h} 小時 ${rem} 分`;
  }

  function getLocalClockParts(timeZone) {
    try {
      const now = new Date();
      const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: timeZone || 'Asia/Tokyo',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });
      const hhmm = fmt.format(now);
      return { hhmm, minutes: parseTimeToMin(hhmm) };
    } catch {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      return { hhmm, minutes: parseTimeToMin(hhmm) };
    }
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    if ([lat1, lng1, lat2, lng2].some((v) => typeof v !== 'number' || Number.isNaN(v))) {
      return null;
    }
    const R = 6371;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function estimateTransitMinutes(mode, km) {
    if (km == null) return null;
    const speeds = {
      walk: 4.3,
      bike: 13.5,
      bus: 22,
      highway_bus: 55,
      subway: 28,
      train: 52,
      shinkansen: 140,
      car: 42,
      taxi: 30,
      flight: 600,
      mixed: 32
    };
    const speed = speeds[mode] || 28;
    const raw = (km / speed) * 60 + (mode === 'walk' ? 2 : 5);
    return Math.max(5, Math.min(240, Math.round(raw / 5) * 5));
  }

  function isPureWalkItem(item) {
    if (!item || item.category !== 'transport') return false;
    if (item.transportMode === 'walk') {
      if (!Array.isArray(item.segments) || item.segments.length === 0) return true;
      return item.segments.every((s) => s.mode === 'walk');
    }
    if (Array.isArray(item.segments) && item.segments.length > 0) {
      return item.segments.every((s) => s.mode === 'walk');
    }
    return false;
  }

  function getMergedWalkMinutes(item) {
    if (!isPureWalkItem(item)) return item.durationMin || 0;
    if (Array.isArray(item.segments) && item.segments.length > 0) {
      const sum = item.segments.reduce((acc, seg) => acc + (Number(seg.durationMin) || 0), 0);
      return sum > 0 ? sum : Number(item.durationMin) || 0;
    }
    return Number(item.durationMin) || 0;
  }

  /**
   * 排序某日行程
   */
  function sortDayItems(items, date) {
    return items
      .filter((it) => it.date === date)
      .slice()
      .sort((a, b) => parseTimeToMin(a.startTime) - parseTimeToMin(b.startTime));
  }

  /**
   * 新增或移動某筆行程後，只更新其前後「緊鄰且未鎖定、未經使用者確認」的交通路段
   */
  function recalculateAroundItem(allItems, changedId) {
    const items = allItems.map((it) => ({ ...it }));
    const changed = items.find((it) => it.id === changedId);
    if (!changed) return { items, updatedIds: [] };

    const dayList = sortDayItems(items, changed.date);
    const idx = dayList.findIndex((it) => it.id === changedId);
    if (idx === -1) return { items, updatedIds: [] };

    const updatedIds = [];

    const updateAdjacentTransit = (transitItem, fromItem, toItem, isBeforeChanged) => {
      if (!transitItem || transitItem.category !== 'transport') return;
      if (transitItem.locked || transitItem.confirmed) return;

      if (fromItem && toItem) {
        transitItem.originLabel = fromItem.title.replace(/（.*?）/g, '').trim();
        transitItem.destLabel = toItem.title.replace(/（.*?）/g, '').trim();
        transitItem.title = `${transitItem.originLabel} ➔ ${transitItem.destLabel}`;

        const km = haversineKm(fromItem.lat, fromItem.lng, toItem.lat, toItem.lng);
        const estMin = estimateTransitMinutes(transitItem.transportMode || 'walk', km);
        if (estMin != null) {
          transitItem.durationMin = estMin;
          if (Array.isArray(transitItem.segments) && transitItem.segments.length === 1) {
            transitItem.segments = [{ ...transitItem.segments[0], durationMin: estMin }];
          }
        }
        if (isBeforeChanged && fromItem) {
          transitItem.startTime = minToTime(parseTimeToMin(fromItem.startTime) + (fromItem.durationMin || 30));
        } else if (!isBeforeChanged && changed) {
          transitItem.startTime = minToTime(parseTimeToMin(changed.startTime) + (changed.durationMin || 30));
        }
        transitItem.verificationNote = '相鄰行程異動後自動估算（待確認）';
        if (transitItem.cost && transitItem.cost.status === 'tbd') {
          transitItem.cost = { ...transitItem.cost, status: 'estimated' };
        }
        updatedIds.push(transitItem.id);
      }
    };

    if (changed.category !== 'transport') {
      const prev = idx > 0 ? dayList[idx - 1] : null;
      const prevPrev = idx > 1 ? dayList[idx - 2] : null;
      const next = idx < dayList.length - 1 ? dayList[idx + 1] : null;
      const nextNext = idx < dayList.length - 2 ? dayList[idx + 2] : null;

      if (prev && prev.category === 'transport') {
        updateAdjacentTransit(prev, prevPrev, changed, true);
      }
      if (next && next.category === 'transport') {
        updateAdjacentTransit(next, changed, nextNext, false);
      }
    }

    return { items, updatedIds };
  }

  /**
   * 偵測單日重疊與遲到風險
   */
  function analyzeDayConflicts(dayItems) {
    const sorted = dayItems
      .slice()
      .sort((a, b) => parseTimeToMin(a.startTime) - parseTimeToMin(b.startTime));
    const map = {};
    sorted.forEach((it) => {
      map[it.id] = [];
    });

    for (let i = 0; i < sorted.length; i += 1) {
      const curr = sorted[i];
      const currStart = parseTimeToMin(curr.startTime);

      if (curr.hardCutoffTime) {
        const cutoffMin = parseTimeToMin(curr.hardCutoffTime);
        if (currStart > cutoffMin) {
          map[curr.id].push({
            type: 'late',
            label: '可能遲到',
            detail: `${curr.hardCutoffLabel || '截止時間'}（${curr.hardCutoffTime}）已超過！`
          });
        }
      }

      if (i > 0) {
        const prev = sorted[i - 1];
        if (!prev.isOpenEnded) {
          const prevStart = parseTimeToMin(prev.startTime);
          const prevEnd = prevStart + (Number(prev.durationMin) || 0);
          if (prevEnd > currStart) {
            const diff = prevEnd - currStart;
            map[prev.id].push({
              type: 'overlap',
              label: '時間重疊',
              detail: `與後續「${curr.title}」重疊 ${diff} 分鐘`
            });
            map[curr.id].push({
              type: 'overlap',
              label: prev.category === 'transport' ? '可能遲到/重疊' : '時間重疊',
              detail: `前段「${prev.title}」預計 ${minToTime(prevEnd)} 結束，晚於本項開始 ${curr.startTime}`
            });
          }
        }
      }
    }

    return map;
  }

  /**
   * 計算週行事曆中同一天事件的重疊欄位 (lane layout)
   */
  function computeOverlapLanes(dayItems) {
    const sorted = dayItems
      .slice()
      .sort((a, b) => parseTimeToMin(a.startTime) - parseTimeToMin(b.startTime));
    const lanes = [];
    const placement = {};

    sorted.forEach((item) => {
      const start = parseTimeToMin(item.startTime);
      // 保留最小視覺高度 (~15分) 避免極短 5-10 分鐘移動卡被後方卡片遮擋
      const end = start + Math.max(15, Number(item.durationMin) || 15);
      let placedLane = -1;
      for (let i = 0; i < lanes.length; i += 1) {
        if (lanes[i] <= start) {
          placedLane = i;
          lanes[i] = end;
          break;
        }
      }
      if (placedLane === -1) {
        placedLane = lanes.length;
        lanes.push(end);
      }
      placement[item.id] = { lane: placedLane, totalLanes: 1 };
    });

    // 算出同一區段實際視覺欄數
    sorted.forEach((a) => {
      const aS = parseTimeToMin(a.startTime);
      const aE = aS + Math.max(15, Number(a.durationMin) || 15);
      let maxLane = placement[a.id].lane;
      sorted.forEach((b) => {
        if (a.id === b.id) return;
        const bS = parseTimeToMin(b.startTime);
        const bE = bS + Math.max(15, Number(b.durationMin) || 15);
        if (aS < bE && bS < aE) {
          maxLane = Math.max(maxLane, placement[b.id].lane);
        }
      });
      placement[a.id].totalLanes = maxLane + 1;
    });

    return placement;
  }

  /**
   * 計算單一項目的實際全團金額（依每人 / 每車 / 全團規則）
   */
  function getItemGroupAmount(item, travelers) {
    const c = item.cost;
    if (!c || c.amount == null || c.unitType === 'free' || c.unitType === 'tbd') {
      return null;
    }
    const base = Number(c.amount);
    if (Number.isNaN(base)) return null;
    if (c.unitType === 'per_person') return base * travelers;
    return base; // per_vehicle | group
  }

  function formatCostBadge(cost, travelers) {
    if (!cost || cost.amount == null) {
      if (cost && cost.minAmount != null && cost.maxAmount != null) {
        const unitStr = cost.unitType === 'per_person' ? '/人' : cost.unitType === 'per_vehicle' ? '/車' : '';
        return `估算 ¥${Number(cost.minAmount).toLocaleString()}–${Number(cost.maxAmount).toLocaleString()}${unitStr}`;
      }
      return cost && cost.note ? `待估` : '未填金額（待估）';
    }
    if (cost.unitType === 'free' || cost.amount === 0) {
      return cost.status === 'estimated' ? '¥0（估算／飯店單車）' : '免費';
    }
    const symbol = cost.currency === 'TWD' ? 'NT$' : '¥';
    const unitLabel =
      cost.unitType === 'per_person'
        ? `/人（${travelers}人 ${symbol}${(cost.amount * travelers).toLocaleString()}）`
        : cost.unitType === 'per_vehicle'
          ? '/車'
          : '/全團';
    const prefix = cost.status === 'estimated' ? '估算 ' : '';
    return `${prefix}${symbol}${Number(cost.amount).toLocaleString()}${unitLabel}`;
  }

  /**
   * 費用總覽統計（先按幣別與匯率換算，再合計與取整；區分已確認、估算與待估）
   */
  function computeExpenses(tripData, items) {
    const travelers = tripData.meta.travelers || 2;
    const rate = tripData.meta.exchangeRate || 0.2065;

    const categoryTotals = {
      transport: { label: '交通與機票', color: '#B9DAA5', confirmedTwd: 0, estimatedTwd: 0, jpy: 0, twdNative: 0, count: 0 },
      spot: { label: '景點與演唱會', color: '#F6D27A', confirmedTwd: 0, estimatedTwd: 0, jpy: 0, twdNative: 0, count: 0 },
      hotel: { label: '住宿與稅金', color: '#A8D3E6', confirmedTwd: 0, estimatedTwd: 0, jpy: 0, twdNative: 0, count: 0 },
      food: { label: '餐飲美食', color: '#F2A497', confirmedTwd: 0, estimatedTwd: 0, jpy: 0, twdNative: 0, count: 0 }
    };

    const rows = [];
    const tbdItems = [];
    let confirmedJpy = 0;
    let confirmedTwdNative = 0;
    let confirmedGrandTwd = 0;
    let estimatedJpy = 0;
    let estimatedGrandTwd = 0;

    const allEntries = [
      ...items.map((it) => ({ ...it, _source: 'item' })),
      ...(tripData.extraFees || []).map((f) => ({ ...f, date: '2027-04-22', _source: 'extra' }))
    ];

    allEntries.forEach((entry) => {
      const catKey = entry.category === 'concert' ? 'spot' : entry.category;
      const bucket = categoryTotals[catKey] || categoryTotals.spot;
      bucket.count += 1;

      const cost = entry.cost || {
        unitType: entry.unitType,
        amount: entry.amount,
        currency: entry.currency || 'JPY',
        status: entry.status || 'tbd',
        note: entry.note
      };

      const groupAmt = getItemGroupAmount({ cost }, travelers);
      if (groupAmt === null) {
        tbdItems.push({
          id: entry.id,
          date: entry.date,
          title: entry.title,
          category: entry.category,
          note: cost.note || '待確認金額'
        });
        rows.push({
          id: entry.id,
          date: entry.date,
          title: entry.title,
          category: entry.category,
          unitType: cost.unitType || 'tbd',
          currency: cost.currency || 'JPY',
          unitAmount: null,
          groupAmount: null,
          convertedTwd: null,
          status: 'tbd',
          note: cost.note || ''
        });
        return;
      }

      const curr = cost.currency || 'JPY';
      const twdValue = curr === 'TWD' ? groupAmt : groupAmt * rate;

      if (cost.status === 'confirmed') {
        if (curr === 'JPY') confirmedJpy += groupAmt;
        else confirmedTwdNative += groupAmt;
        confirmedGrandTwd += twdValue;
        bucket.confirmedTwd += twdValue;
      } else {
        if (curr === 'JPY') estimatedJpy += groupAmt;
        estimatedGrandTwd += twdValue;
        bucket.estimatedTwd += twdValue;
      }

      if (curr === 'JPY') bucket.jpy += groupAmt;
      else bucket.twdNative += groupAmt;

      rows.push({
        id: entry.id,
        date: entry.date,
        title: entry.title,
        category: entry.category,
        unitType: cost.unitType,
        currency: curr,
        unitAmount: cost.amount,
        groupAmount: groupAmt,
        convertedTwd: Math.round(twdValue),
        status: cost.status || 'estimated',
        note: cost.note || ''
      });
    });

    const grandTotalTwd = Math.round(confirmedGrandTwd + estimatedGrandTwd);
    const totalJpyAll = Math.round(confirmedJpy + estimatedJpy);

    Object.keys(categoryTotals).forEach((k) => {
      categoryTotals[k].totalTwd = Math.round(categoryTotals[k].confirmedTwd + categoryTotals[k].estimatedTwd);
    });

    return {
      travelers,
      rate,
      confirmedJpy: Math.round(confirmedJpy),
      confirmedTwdNative: Math.round(confirmedTwdNative),
      confirmedGrandTwd: Math.round(confirmedGrandTwd),
      estimatedJpy: Math.round(estimatedJpy),
      estimatedGrandTwd: Math.round(estimatedGrandTwd),
      totalJpyAll,
      grandTotalTwd,
      perPersonGrandTwd: Math.round(grandTotalTwd / travelers),
      categoryTotals,
      rows,
      tbdItems
    };
  }

  /**
   * 產生符合當地時區 (Asia/Tokyo) 的 .ics 行事曆檔案內容
   */
  function buildICS(tripData, items) {
    const tz = tripData.meta.timezone || 'Asia/Tokyo';
    const formatDt = (dateStr, minVal) => {
      const dayOffset = Math.floor(minVal / 1440);
      const localMin = minVal % 1440;
      const base = new Date(`${dateStr}T00:00:00Z`);
      base.setUTCDate(base.getUTCDate() + dayOffset);
      const y = base.getUTCFullYear();
      const m = String(base.getUTCMonth() + 1).padStart(2, '0');
      const d = String(base.getUTCDate()).padStart(2, '0');
      const hh = String(Math.floor(localMin / 60)).padStart(2, '0');
      const mm = String(localMin % 60).padStart(2, '0');
      return `${y}${m}${d}T${hh}${mm}00`;
    };

    const escapeIcs = (str) =>
      String(str || '')
        .replace(/\\/g, '\\\\')
        .replace(/\n/g, '\\n')
        .replace(/,/g, '\\,')
        .replace(/;/g, '\\;');

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//SagaFukuoka2027//TripPlanner//ZH-TW',
      'CALSCALE:GREGORIAN',
      `X-WR-CALNAME:${escapeIcs(tripData.meta.title)}`,
      `X-WR-TIMEZONE:${tz}`,
      'BEGIN:VTIMEZONE',
      `TZID:${tz}`,
      'BEGIN:STANDARD',
      'DTSTART:19700101T000000',
      'TZOFFSETFROM:+0900',
      'TZOFFSETTO:+0900',
      'TZNAME:JST',
      'END:STANDARD',
      'END:VTIMEZONE'
    ];

    items.forEach((item) => {
      const startMin = parseTimeToMin(item.startTime);
      const endMin = startMin + Math.max(15, Number(item.durationMin) || 30);
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${item.id}@saga-fukuoka-2027`);
      lines.push(`DTSTART;TZID=${tz}:${formatDt(item.date, startMin)}`);
      lines.push(`DTEND;TZID=${tz}:${formatDt(item.date, endMin)}`);
      lines.push(`SUMMARY:${escapeIcs(`[${CATEGORY_LABELS[item.category] || '行程'}] ${item.title}`)}`);
      if (item.address) lines.push(`LOCATION:${escapeIcs(item.address)}`);
      if (item.notes) lines.push(`DESCRIPTION:${escapeIcs(item.notes)}`);
      lines.push('END:VEVENT');
    });

    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  return {
    CATEGORY_LABELS,
    MODE_LABELS,
    parseTimeToMin,
    minToTime,
    formatDuration,
    getLocalClockParts,
    haversineKm,
    estimateTransitMinutes,
    isPureWalkItem,
    getMergedWalkMinutes,
    sortDayItems,
    recalculateAroundItem,
    analyzeDayConflicts,
    computeOverlapLanes,
    getItemGroupAmount,
    formatCostBadge,
    computeExpenses,
    buildICS
  };
})();
