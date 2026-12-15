/**
 * 互動式地圖與按交通方式著色路線引擎
 * 支援：自訂灰階底圖＋淡藍水域（含多圖源自動備援與離線九州海岸線/城鎮標示底圖）、
 * 地理院淡色、Google 地圖嵌入與分段個別 Google 導航連結。
 */

window.MapEngine = (() => {
  const MODE_COLORS = {
    train: '#4678C5',
    subway: '#9266C2',
    shinkansen: '#D8902C',
    bus: '#3A9B80',
    highway_bus: '#3A9B80',
    walk: '#84909E',
    taxi: '#D77968',
    car: '#D77968',
    bike: '#5B9A3E',
    flight: '#245B73',
    mixed: '#4678C5'
  };

  // 北九州陸地輪廓（無外部圖磚時提供清晰的灰階陸地與 #A8D3E6 淡藍水域）
  const KYUSHU_COAST_POLYGON = [
    [33.86, 130.92],
    [33.89, 130.72],
    [33.78, 130.48],
    [33.66, 130.41],
    [33.61, 130.34],
    [33.60, 130.22],
    [33.54, 130.12],
    [33.46, 130.01],
    [33.46, 129.96],
    [33.53, 129.85],
    [33.51, 129.74],
    [33.36, 129.66],
    [33.24, 129.62],
    [33.15, 129.74],
    [33.04, 129.78],
    [32.89, 129.82],
    [32.72, 129.95],
    [32.75, 130.18],
    [32.88, 130.21],
    [32.98, 130.18],
    [33.04, 130.16],
    [33.11, 130.17],
    [33.16, 130.24],
    [33.18, 130.35],
    [33.12, 130.46],
    [32.98, 130.52],
    [32.78, 130.65],
    [32.75, 131.05],
    [33.20, 131.20],
    [33.75, 131.10]
  ];

  // 離線備援底圖城鎮標籤
  const CITY_LABELS = [
    { name: '福岡・博多', lat: 33.59, lng: 130.41 },
    { name: '鳥栖', lat: 33.374, lng: 130.52 },
    { name: '佐賀市', lat: 33.264, lng: 130.297 },
    { name: '唐津市', lat: 33.448, lng: 129.974 },
    { name: '伊萬里', lat: 33.271, lng: 129.877 },
    { name: '武雄', lat: 33.19, lng: 130.03 },
    { name: '嬉野溫泉', lat: 33.095, lng: 129.983 },
    { name: '鹿島・太良', lat: 33.065, lng: 130.13 }
  ];

  let map = null;
  let tileLayer = null;
  let underlayLayer = null;
  let routesLayer = null;
  let markersLayer = null;
  let currentProvider = 'custom'; // 'custom' | 'gsi' | 'osm' | 'gmap'
  let tileErrors = 0;
  let autoSwitchedToGsi = false;
  let osrmCache = {};
  let onMarkerSelectCb = null;
  let lastDayItems = [];
  let lastFocusedId = null;

  function toGoogleTravelMode(mode) {
    if (mode === 'walk') return 'walking';
    if (mode === 'bike') return 'bicycling';
    if (['car', 'taxi'].includes(mode)) return 'driving';
    if (['train', 'subway', 'shinkansen', 'bus', 'highway_bus', 'mixed'].includes(mode)) return 'transit';
    return 'driving';
  }

  function buildGooglePlaceUrl(item) {
    if (!item) return 'https://www.google.com/maps';
    if (typeof item.lat === 'number' && typeof item.lng === 'number' && !Number.isNaN(item.lat)) {
      const label = item.title ? `${item.title} ${item.address || ''}` : `${item.lat},${item.lng}`;
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        item.lat && item.lng ? `${item.lat},${item.lng}` : label
      )}`;
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.address || item.title || 'Saga Japan')}`;
  }

  function buildGoogleQueryUrl(queryText) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryText || 'Saga Japan')}`;
  }

  function buildGoogleNavUrl(origin, dest, mode) {
    const o = Array.isArray(origin) ? `${origin[0]},${origin[1]}` : String(origin || '').trim();
    const d = Array.isArray(dest) ? `${dest[0]},${dest[1]}` : String(dest || '').trim();
    if (!d) return 'https://www.google.com/maps';
    const travelmode = toGoogleTravelMode(mode);
    if (!o) {
      return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(d)}&travelmode=${travelmode}`;
    }
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(o)}&destination=${encodeURIComponent(d)}&travelmode=${travelmode}`;
  }

  function init(containerId, onSelect) {
    onMarkerSelectCb = onSelect;
    const el = document.getElementById(containerId);
    if (!el || typeof L === 'undefined') return false;

    map = L.map(containerId, {
      zoomControl: true,
      attributionControl: true
    }).setView([33.32, 130.22], 10);

    // 建立嚴格位於 .leaflet-tile-pane (z-index: 200) 下方的備援圖層，避免遮蓋真實地圖圖磚
    map.createPane('underlayPane');
    map.getPane('underlayPane').style.zIndex = '100';
    map.getPane('underlayPane').style.pointerEvents = 'none';
    map.createPane('underlayLabelPane');
    map.getPane('underlayLabelPane').style.zIndex = '110';
    map.getPane('underlayLabelPane').style.pointerEvents = 'none';

    // 淡藍水域底層 + 九州陸地與城市參考文字備援圖層（僅於圖磚未載入或離線時透出）
    underlayLayer = L.layerGroup().addTo(map);
    L.rectangle([[31.5, 128.0], [35.0, 133.0]], {
      pane: 'underlayPane',
      stroke: false,
      fillColor: '#A8D3E6',
      fillOpacity: 1,
      interactive: false
    }).addTo(underlayLayer);

    L.polygon(KYUSHU_COAST_POLYGON, {
      pane: 'underlayPane',
      color: '#ACA79E',
      weight: 2,
      fillColor: '#F3F1EC',
      fillOpacity: 1,
      interactive: false
    }).addTo(underlayLayer);

    CITY_LABELS.forEach((c) => {
      L.marker([c.lat, c.lng], {
        pane: 'underlayLabelPane',
        interactive: false,
        icon: L.divIcon({
          className: 'underlay-city-label',
          iconSize: [72, 18],
          iconAnchor: [36, 9],
          html: `<span style="font-family:'Huninn',sans-serif;font-size:10px;color:#7C7671;font-weight:700;text-shadow:0 1px 0 #fff;white-space:nowrap;">${c.name}</span>`
        })
      }).addTo(underlayLayer);
    });

    routesLayer = L.layerGroup().addTo(map);
    markersLayer = L.layerGroup().addTo(map);

    setProvider('custom');
    window.addEventListener('resize', () => {
      if (map) map.invalidateSize();
    });
    return true;
  }

  function setProvider(provider) {
    const normalized = provider === 'gmap' ? 'gmap' : 'custom';
    currentProvider = normalized;
    autoSwitchedToGsi = false;
    const mapEl = document.getElementById('map');
    const gmapWrap = document.getElementById('gmapEmbedWrap');
    const fallbackNote = document.getElementById('mapFallbackNote');
    if (!mapEl || !gmapWrap) return;

    if (normalized === 'gmap') {
      mapEl.hidden = true;
      gmapWrap.hidden = false;
      if (fallbackNote) fallbackNote.hidden = true;
      updateExternalLinks(lastDayItems, lastFocusedId);
      return;
    }

    mapEl.hidden = false;
    gmapWrap.hidden = true;
    mapEl.classList.remove('is-custom-grayscale');
    mapEl.classList.add('is-custom-carto');

    if (!map) return;
    if (tileLayer) {
      map.removeLayer(tileLayer);
      tileLayer = null;
    }
    tileErrors = 0;
    if (fallbackNote) fallbackNote.hidden = true;

    const addTileSource = (srcUrl, opts) => {
      tileLayer = L.tileLayer(srcUrl, {
        minZoom: 5,
        maxZoom: 18,
        opacity: 1,
        ...opts
      });
      tileLayer.on('tileerror', () => {
        tileErrors += 1;
        // 若國土地理院圖磚連線異常，自動切換至 OpenStreetMap 備援圖磚
        if (!autoSwitchedToGsi && tileErrors >= 3) {
          autoSwitchedToGsi = true;
          tileErrors = 0;
          if (tileLayer) map.removeLayer(tileLayer);
          addTileSource('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap'
          });
          return;
        }
        if (tileErrors >= 4 && fallbackNote) {
          fallbackNote.hidden = false;
        }
      });
      tileLayer.addTo(map);
    };

    // 「灰階淡藍底圖」：以國土地理院淡色圖磚為基礎搭配低飽和淡藍濾鏡（免 API Key）
    addTileSource('https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png', {
      attribution: '&copy; 国土地理院',
      maxNativeZoom: 17
    });

    setTimeout(() => map && map.invalidateSize(), 60);
  }

  async function fetchOsrmGeometry(from, to, mode) {
    const profile = mode === 'walk' ? 'foot' : mode === 'bike' ? 'bike' : 'driving';
    const key = `${profile}:${from.lat.toFixed(4)},${from.lng.toFixed(4)}->${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
    if (osrmCache[key]) return osrmCache[key];

    const url = `https://router.project-osrm.org/route/v1/${profile}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=simplified&geometries=geojson`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2200);
    try {
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) return null;
      const json = await res.json();
      const coords = json && json.routes && json.routes[0] && json.routes[0].geometry && json.routes[0].geometry.coordinates;
      if (Array.isArray(coords) && coords.length > 1) {
        const latLngs = coords.map(([lng, lat]) => [lat, lng]);
        osrmCache[key] = latLngs;
        return latLngs;
      }
    } catch {
      clearTimeout(timer);
    }
    return null;
  }

  function getLegColor(mode) {
    return MODE_COLORS[mode] || '#555555';
  }

  function createDayPinIcon(numLabel, isFocused, isMustGo) {
    const bg = isFocused ? '#F6D27A' : '#FFFFFF';
    const ring = isMustGo ? '#A33C32' : '#555555';
    const size = isFocused ? 30 : 24;
    return L.divIcon({
      className: 'custom-map-pin',
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      html: `<div style="
        width:${size}px;
        height:${size}px;
        border-radius:50%;
        background:${bg};
        border:3px solid ${ring};
        color:#3E3A39;
        font-family:'Huninn',sans-serif;
        font-weight:700;
        font-size:${isFocused ? 13 : 11}px;
        display:flex;
        align-items:center;
        justify-content:center;
        box-shadow:0 2px 4px rgba(0,0,0,0.28);
      ">${numLabel}</div>`
    });
  }

  function drawSegmentPolyline(fromPt, toPt, mode, label, isFocused, itemId) {
    if (!fromPt || !toPt || (fromPt.lat === toPt.lat && fromPt.lng === toPt.lng)) return;
    const color = getLegColor(mode);
    const isDashed = mode === 'walk' || mode === 'flight';

    const line = L.polyline(
      [
        [fromPt.lat, fromPt.lng],
        [toPt.lat, toPt.lng]
      ],
      {
        color,
        weight: isFocused ? 6 : 4,
        opacity: isFocused ? 0.96 : 0.82,
        dashArray: isDashed ? '7, 6' : null
      }
    ).addTo(routesLayer);

    if (label) line.bindTooltip(label, { sticky: true });
    line.on('click', () => {
      if (onMarkerSelectCb && itemId) onMarkerSelectCb(itemId);
    });

    if (['car', 'taxi', 'walk', 'bike'].includes(mode)) {
      fetchOsrmGeometry(fromPt, toPt, mode).then((realCoords) => {
        if (realCoords && routesLayer.hasLayer(line)) {
          line.setLatLngs(realCoords);
        }
      });
    }
  }

  async function renderDay(dayItems, focusedId, viewPurpose) {
    lastDayItems = dayItems || [];
    lastFocusedId = focusedId || null;
    updateExternalLinks(lastDayItems, lastFocusedId);
    if (!map || !routesLayer || !markersLayer) return;

    map.invalidateSize();
    routesLayer.clearLayers();
    markersLayer.clearLayers();

    const validItems = lastDayItems.filter(
      (it) => typeof it.lat === 'number' && typeof it.lng === 'number' && !Number.isNaN(it.lat)
    );
    if (validItems.length === 0) return;

    const boundsPoints = [];
    let spotCounter = 0;

    validItems.forEach((item) => {
      const pt = [item.lat, item.lng];
      boundsPoints.push(pt);

      if (item.category !== 'transport') {
        spotCounter += 1;
        const gUrl = buildGooglePlaceUrl(item);
        const marker = L.marker(pt, {
          icon: createDayPinIcon(spotCounter, item.id === focusedId, item.mustGo)
        });
        marker.bindPopup(`
          <div style="font-family:'Huninn',sans-serif;min-width:180px;">
            <strong>${spotCounter}. ${item.title}</strong><br/>
            <span style="font-size:12px;color:#555;">${item.startTime}｜${item.address || ''}</span><br/>
            <a href="${gUrl}" target="_blank" rel="noopener noreferrer" style="font-size:12px;color:#245B73;font-weight:700;">↗ 在 Google 地圖開啟</a>
          </div>
        `);
        marker.on('click', () => {
          if (onMarkerSelectCb) onMarkerSelectCb(item.id);
        });
        marker.addTo(markersLayer);
      }
    });

    // 繪製交通路段線形（含多段子路段各自上色）
    for (let i = 0; i < validItems.length; i += 1) {
      const curr = validItems[i];
      if (curr.category === 'transport') {
        const isFocused = curr.id === focusedId;
        const hasDetailedSegs =
          Array.isArray(curr.segments) &&
          curr.segments.length > 0 &&
          curr.segments.every((s) => Array.isArray(s.fromCoords) && Array.isArray(s.toCoords));

        if (hasDetailedSegs) {
          curr.segments.forEach((seg) => {
            const fp = { lat: seg.fromCoords[0], lng: seg.fromCoords[1] };
            const tp = { lat: seg.toCoords[0], lng: seg.toCoords[1] };
            boundsPoints.push(seg.fromCoords, seg.toCoords);
            drawSegmentPolyline(fp, tp, seg.mode, `${seg.label} (${seg.durationMin || ''}分)`, isFocused, curr.id);
          });
        } else {
          const prev = i > 0 ? validItems[i - 1] : null;
          const next = i < validItems.length - 1 ? validItems[i + 1] : null;
          const fromPt = prev ? { lat: prev.lat, lng: prev.lng } : null;
          const toPt = next ? { lat: next.lat, lng: next.lng } : { lat: curr.lat, lng: curr.lng };
          const m = curr.transportMode === 'mixed' && Array.isArray(curr.segments) && curr.segments[0]
            ? curr.segments[0].mode
            : curr.transportMode || 'walk';
          drawSegmentPolyline(fromPt, toPt, m, `${curr.title} (${curr.durationMin}分)`, isFocused, curr.id);
        }
      } else if (i > 0 && validItems[i - 1].category !== 'transport') {
        // 兩個連續停留點間若無獨立交通卡，仍以淡色虛線串聯全天動線
        const prev = validItems[i - 1];
        drawSegmentPolyline(
          { lat: prev.lat, lng: prev.lng },
          { lat: curr.lat, lng: curr.lng },
          curr.transportMode || 'walk',
          `移動至 ${curr.title}`,
          curr.id === focusedId,
          curr.id
        );
      }
    }

    if (viewPurpose === 'preview' && focusedId) {
      const target = validItems.find((it) => it.id === focusedId);
      if (target) {
        if (target.category === 'transport') {
          const idx = validItems.findIndex((it) => it.id === focusedId);
          const prev = idx > 0 ? validItems[idx - 1] : null;
          if (prev) {
            map.fitBounds(
              [
                [prev.lat, prev.lng],
                [target.lat, target.lng]
              ],
              { padding: [46, 46], maxZoom: 15 }
            );
            return;
          }
        }
        map.setView([target.lat, target.lng], 15, { animate: !document.body.classList.contains('reduce-motion') });
        return;
      }
    }

    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 14);
    } else if (boundsPoints.length > 1) {
      map.fitBounds(boundsPoints, { padding: [36, 36], maxZoom: 14 });
    }
  }

  function updateExternalLinks(dayItems, focusedId) {
    const extLink = document.getElementById('externalGmapLink');
    const embedFrame = document.getElementById('gmapEmbedFrame');
    const valid = (dayItems || []).filter((it) => typeof it.lat === 'number' && typeof it.lng === 'number');
    if (valid.length === 0) return;

    const focusedIdx = valid.findIndex((it) => it.id === focusedId);
    const focused = focusedIdx >= 0 ? valid[focusedIdx] : valid[0];
    const stops = valid.filter((it) => it.category !== 'transport');
    const routeStops = stops.length >= 2 ? stops : valid;

    if (extLink) {
      if (routeStops.length >= 2) {
        const origin = `${routeStops[0].lat},${routeStops[0].lng}`;
        const dest = `${routeStops[routeStops.length - 1].lat},${routeStops[routeStops.length - 1].lng}`;
        const wp = routeStops
          .slice(1, -1)
          .slice(0, 8)
          .map((s) => `${s.lat},${s.lng}`)
          .join('|');
        extLink.href = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}${wp ? `&waypoints=${encodeURIComponent(wp)}` : ''}`;
      } else {
        extLink.href = buildGooglePlaceUrl(focused);
      }
    }

    if (embedFrame && currentProvider === 'gmap') {
      if (focused.category === 'transport' && focusedIdx > 0) {
        const prev = valid[focusedIdx - 1];
        embedFrame.src = `https://maps.google.com/maps?saddr=${prev.lat},${prev.lng}&daddr=${focused.lat},${focused.lng}&output=embed`;
      } else {
        embedFrame.src = `https://maps.google.com/maps?q=${focused.lat},${focused.lng}&z=14&output=embed`;
      }
    }
  }

  function invalidate() {
    if (map) {
      setTimeout(() => map.invalidateSize(), 60);
    }
  }

  function getModeColor(mode) {
    return MODE_COLORS[mode] || '#555555';
  }

  return {
    init,
    setProvider,
    renderDay,
    updateExternalLinks,
    invalidate,
    getModeColor,
    buildGooglePlaceUrl,
    buildGoogleQueryUrl,
    buildGoogleNavUrl
  };
})();
