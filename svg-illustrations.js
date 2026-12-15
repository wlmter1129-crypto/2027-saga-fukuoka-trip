/**
 * 原創日系繪本風 SVG 插圖產生器
 * 依目的地與每日實際行程內容動態選題並產生向量圖樣。
 * 統一風格：墨灰 #3E3A39 圓端描邊、平塗色彩與短高光。
 */

window.TripIllustrations = (() => {
  /**
   * 品牌橫向場景插圖 (251 x 66 viewBox)
   * 含熱氣球（佐賀）、海中鳥居（鹿島/太良）、城郭（佐賀城/唐津城）、音符與玫瑰（Live/Roselia）、可移動綠色列車 (.brand-train)
   */
  function getBrandBannerSvg(meta) {
    const destText = (meta && (meta.destination + ' ' + meta.title)) || '';
    const hasConcerts = /演唱會|Live|Roselia|法蘭秀秀/i.test(destText);
    return `
      <svg viewBox="0 0 251 66" width="236" height="62" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="九州佐賀與福岡旅程品牌插圖">
        <!-- 晴空太陽與雲朵 -->
        <circle cx="24" cy="18" r="9" fill="#F6D27A" stroke="#3E3A39" stroke-width="2.6"/>
        <path d="M16 14C18 11.5 21 11 23 11.5" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M72 15C72 11.5 75.5 9 79 10C81.5 7.5 87 8.5 89 12C92 12 94 14.5 93 17H70C68.5 16.5 69.5 15 72 15Z" fill="#FFFFFF" stroke="#3E3A39" stroke-width="2.4" stroke-linejoin="round"/>

        <!-- 佐賀熱氣球 -->
        <path d="M44 26C44 16 53 11 58 18C63 11 50 11 47 18" fill="none"/>
        <ellipse cx="50" cy="21" rx="8.5" ry="10.5" fill="#F2A497" stroke="#3E3A39" stroke-width="2.5"/>
        <path d="M50 10.5C53 14 53 27 50 31.5" stroke="#3E3A39" stroke-width="1.8"/>
        <path d="M50 10.5C47 14 47 27 50 31.5" stroke="#3E3A39" stroke-width="1.8"/>
        <path d="M45.5 16.5C46 14 47.5 13 49 12.5" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round"/>
        <rect x="47.5" y="34.5" width="5" height="4.5" rx="1" fill="#F6D27A" stroke="#3E3A39" stroke-width="2"/>
        <path d="M48 31.5L48.5 34.5M52 31.5L51.5 34.5" stroke="#3E3A39" stroke-width="1.6" stroke-linecap="round"/>

        <!-- 鹿島／太良紅色鳥居與海浪 -->
        <path d="M106 54V35M122 54V35" stroke="#F2A497" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M106 54V35M122 54V35" stroke="#3E3A39" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M100 33C108 35.5 120 35.5 128 33L126.5 37H101.5L100 33Z" fill="#F2A497" stroke="#3E3A39" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M103 42H125" stroke="#3E3A39" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M97 53C101 50.5 105 50.5 109 53C113 55 117 55 121 53C124 51 127 51 130 53" stroke="#A8D3E6" stroke-width="2.8" stroke-linecap="round"/>

        <!-- 佐賀城／唐津城城郭 -->
        <path d="M148 54V39H182V54" fill="#FFFFFF" stroke="#3E3A39" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M143 39L150 32H180L187 39H143Z" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2.6" stroke-linejoin="round"/>
        <rect x="155" y="25" width="20" height="7" rx="1" fill="#FFFFFF" stroke="#3E3A39" stroke-width="2.4"/>
        <path d="M151 25L165 17L179 25H151Z" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2.6" stroke-linejoin="round"/>
        <rect x="162" y="44" width="6" height="10" rx="1" fill="#F6D27A" stroke="#3E3A39" stroke-width="2"/>
        <path d="M156 22L165 19" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round"/>

        ${
          hasConcerts
            ? `
        <!-- 演唱會應援音符與玫瑰意象 -->
        <circle cx="206" cy="24" r="4" fill="#F6D27A" stroke="#3E3A39" stroke-width="2.2"/>
        <path d="M210 24V12L221 10V21" stroke="#3E3A39" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="217" cy="21" r="4" fill="#F2A497" stroke="#3E3A39" stroke-width="2.2"/>
        <circle cx="233" cy="40" r="8" fill="#A8D3E6" stroke="#3E3A39" stroke-width="2.5"/>
        <path d="M229 40C230 37 236 37 237 40C235 43 231 43 229 40Z" fill="#F2A497" stroke="#3E3A39" stroke-width="1.8"/>
        <path d="M233 48V54" stroke="#3E3A39" stroke-width="2.4" stroke-linecap="round"/>
        `
            : ''
        }

        <!-- 地面鐵道線 -->
        <path d="M8 56H243" stroke="#3E3A39" stroke-width="3" stroke-linecap="round"/>

        <!-- 可輕微水平移動的綠色列車群組 -->
        <g class="brand-train">
          <rect x="66" y="40" width="40" height="14" rx="4.5" fill="#B9DAA5" stroke="#3E3A39" stroke-width="2.6"/>
          <rect x="71" y="44" width="7.5" height="5" rx="1.5" fill="#FFFCF6" stroke="#3E3A39" stroke-width="1.8"/>
          <rect x="82" y="44" width="7.5" height="5" rx="1.5" fill="#FFFCF6" stroke="#3E3A39" stroke-width="1.8"/>
          <rect x="93" y="44" width="7.5" height="5" rx="1.5" fill="#FFFCF6" stroke="#3E3A39" stroke-width="1.8"/>
          <path d="M70 42.5H101" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round"/>
          <circle cx="75" cy="56" r="3.3" fill="#FFFFFF" stroke="#3E3A39" stroke-width="2.4"/>
          <circle cx="97" cy="56" r="3.3" fill="#FFFFFF" stroke="#3E3A39" stroke-width="2.4"/>
        </g>
      </svg>
    `;
  }

  /**
   * 依單日行程內容動態決定小插圖類型與可及名稱 (40 x 30 viewBox, stroke-width 1.7)
   */
  function pickDayTheme(day, dayItems) {
    const items = Array.isArray(dayItems) ? dayItems : [];
    const blob = [
      day.title || '',
      day.city || '',
      ...items.map((it) => `${it.title || ''} ${it.address || ''} ${it.notes || ''} ${it.category || ''} ${it.transportMode || ''}`)
    ].join(' ');

    const hasArrival = /抵達福岡機場|入境/.test(blob);
    const hasDeparture = /起飛|返程|返台/.test(blob);
    const hasRoselia = /Roselia|太陽宮|吉他|演唱會/.test(blob) && /太陽宮|Roselia/.test(blob);
    const hasLiveTrain = /Live Viewing|文化會館|鳥栖/.test(blob);
    const hasSpace = /宇宙科學館|夢想銀河/.test(blob);
    const hasToriiOnsen = /祐德稻荷|海中鳥居|華翠苑|嬉野溫泉/.test(blob);
    const hasCastleManhole = /佐賀城|人孔蓋|本丸|駿河屋/.test(blob);
    const hasFoodOnly = items.length > 0 && items.filter((i) => i.category === 'food').length >= Math.ceil(items.length / 2);
    const hasShopping = /逛街|ゆめタウン|モラージュ|伴手禮/.test(blob);

    if (hasArrival) return { key: 'arrival-plane', label: '抵達九州班機與高速巴士插圖' };
    if (hasDeparture) return { key: 'departure-plane', label: '行李箱與返程班機插圖' };
    if (hasRoselia) return { key: 'roselia-live', label: '福岡演唱會電吉他與音符插圖' };
    if (hasLiveTrain) return { key: 'live-train', label: '法蘭秀秀 Live 應援與 JR 列車插圖' };
    if (hasSpace) return { key: 'space-castle', label: '宇宙科學館火箭與唐津城插圖' };
    if (hasToriiOnsen) return { key: 'torii-onsen', label: '海中鳥居與嬉野溫泉插圖' };
    if (hasCastleManhole) return { key: 'castle-bike', label: '佐賀城門與聖地巡禮單車插圖' };
    if (hasShopping) return { key: 'shopping-bag', label: '購物袋與伴手禮插圖' };
    if (hasFoodOnly) return { key: 'gourmet-bowl', label: '九州在地美食碗公插圖' };
    return { key: 'hotel-walk', label: '和風旅宿與散策插圖' };
  }

  function getDayIllustrationSvg(day, dayItems) {
    const { key, label } = pickDayTheme(day, dayItems);
    const wrap = (inner) =>
      `<svg viewBox="0 0 40 30" width="40" height="30" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}">${inner}</svg>`;

    switch (key) {
      case 'arrival-plane':
        return wrap(`
          <path d="M4 12H10M2 16H8" stroke="#A8D3E6" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M8 14L17 12L24 5L27 6L22 12.5L32 13L35 9.5L37 10.5L34.5 16L22 16.5L26 22L23 23L17 17L10 16.5L8 14Z" fill="#FFFFFF" stroke="#3E3A39" stroke-width="1.7" stroke-linejoin="round"/>
          <path d="M16 14.5H27" stroke="#F2A497" stroke-width="1.9" stroke-linecap="round"/>
          <rect x="6" y="21" width="16" height="6.5" rx="2" fill="#B9DAA5" stroke="#3E3A39" stroke-width="1.6"/>
          <circle cx="10" cy="27.5" r="1.4" fill="#FFFFFF" stroke="#3E3A39" stroke-width="1.3"/>
          <circle cx="18" cy="27.5" r="1.4" fill="#FFFFFF" stroke="#3E3A39" stroke-width="1.3"/>
        `);

      case 'castle-bike':
        return wrap(`
          <path d="M8 23V13H24V23" fill="#FFFFFF" stroke="#3E3A39" stroke-width="1.7" stroke-linejoin="round"/>
          <path d="M5 13L10 8H22L27 13H5Z" fill="#A8D3E6" stroke="#3E3A39" stroke-width="1.7" stroke-linejoin="round"/>
          <path d="M10 8L16 4L22 8H10Z" fill="#F6D27A" stroke="#3E3A39" stroke-width="1.7" stroke-linejoin="round"/>
          <rect x="14" y="16" width="4" height="7" fill="#F2A497" stroke="#3E3A39" stroke-width="1.4"/>
          <circle cx="29" cy="23" r="4" fill="#F6D27A" stroke="#3E3A39" stroke-width="1.7"/>
          <circle cx="29" cy="23" r="1.3" fill="#FFFFFF" stroke="#3E3A39" stroke-width="1.2"/>
          <path d="M4 25.5H36" stroke="#3E3A39" stroke-width="1.7" stroke-linecap="round"/>
        `);

      case 'torii-onsen':
        return wrap(`
          <path d="M8 23V11M20 23V11" stroke="#F2A497" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M8 23V11M20 23V11" stroke="#3E3A39" stroke-width="1.6" stroke-linecap="round"/>
          <path d="M4 9.5C10 11.5 18 11.5 24 9.5L23 12.2H5L4 9.5Z" fill="#F2A497" stroke="#3E3A39" stroke-width="1.6" stroke-linejoin="round"/>
          <path d="M6 15.5H22" stroke="#3E3A39" stroke-width="1.7" stroke-linecap="round"/>
          <path d="M3 24C6 22 9 22 12 24C15 26 18 26 21 24" stroke="#A8D3E6" stroke-width="2" stroke-linecap="round"/>
          <ellipse cx="30.5" cy="22.5" rx="6.5" ry="4" fill="#A8D3E6" stroke="#3E3A39" stroke-width="1.6"/>
          <path d="M28 16C27 14 29 12.5 28 10.5M32.5 15.5C31.5 13.5 33.5 12 32.5 10" stroke="#F2A497" stroke-width="1.6" stroke-linecap="round"/>
        `);

      case 'space-castle':
        return wrap(`
          <path d="M12 6C15.5 9 16.5 14 15 19H9C7.5 14 8.5 9 12 6Z" fill="#FFFFFF" stroke="#3E3A39" stroke-width="1.7" stroke-linejoin="round"/>
          <circle cx="12" cy="12" r="2" fill="#A8D3E6" stroke="#3E3A39" stroke-width="1.4"/>
          <path d="M9 17L6 20H9M15 17L18 20H15" fill="#F2A497" stroke="#3E3A39" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="M10.5 19.5L12 23.5L13.5 19.5" fill="#F6D27A" stroke="#3E3A39" stroke-width="1.3" stroke-linejoin="round"/>
          <path d="M23 25V16H35V25" fill="#FFFFFF" stroke="#3E3A39" stroke-width="1.6"/>
          <path d="M21 16L29 10L37 16H21Z" fill="#B9DAA5" stroke="#3E3A39" stroke-width="1.6" stroke-linejoin="round"/>
          <path d="M4 26H37" stroke="#3E3A39" stroke-width="1.7" stroke-linecap="round"/>
        `);

      case 'live-train':
        return wrap(`
          <rect x="5" y="13" width="21" height="10" rx="3" fill="#B9DAA5" stroke="#3E3A39" stroke-width="1.7"/>
          <rect x="8.5" y="16" width="4.5" height="3.5" rx="0.8" fill="#FFFCF6" stroke="#3E3A39" stroke-width="1.3"/>
          <rect x="15.5" y="16" width="4.5" height="3.5" rx="0.8" fill="#FFFCF6" stroke="#3E3A39" stroke-width="1.3"/>
          <circle cx="10" cy="24.5" r="2" fill="#FFFFFF" stroke="#3E3A39" stroke-width="1.5"/>
          <circle cx="21" cy="24.5" r="2" fill="#FFFFFF" stroke="#3E3A39" stroke-width="1.5"/>
          <rect x="30" y="7" width="4" height="10" rx="2" fill="#F2A497" stroke="#3E3A39" stroke-width="1.6"/>
          <rect x="30.8" y="17" width="2.4" height="6" rx="1" fill="#FFFFFF" stroke="#3E3A39" stroke-width="1.5"/>
          <path d="M27 8L25.5 6.5M37 8L38.5 6.5M32 4.5V2.5" stroke="#F6D27A" stroke-width="1.7" stroke-linecap="round"/>
          <path d="M3 26.5H37" stroke="#3E3A39" stroke-width="1.7" stroke-linecap="round"/>
        `);

      case 'roselia-live':
        return wrap(`
          <path d="M8 21C6 18 7.5 14 11 14C12.5 14 13.5 13 14.5 11.5C15.5 10 17.5 10 18.5 12C19.5 14 18 16 18 17.5C18 19.5 19.5 21 17.5 23.5C15 26 10 24.5 8 21Z" fill="#A8D3E6" stroke="#3E3A39" stroke-width="1.7" stroke-linejoin="round"/>
          <path d="M16 12L25 4" stroke="#3E3A39" stroke-width="2" stroke-linecap="round"/>
          <circle cx="26" cy="4" r="2" fill="#F6D27A" stroke="#3E3A39" stroke-width="1.4"/>
          <circle cx="13" cy="18.5" r="2" fill="#FFFFFF" stroke="#3E3A39" stroke-width="1.3"/>
          <circle cx="28" cy="21" r="3" fill="#F2A497" stroke="#3E3A39" stroke-width="1.6"/>
          <path d="M31 21V13L36 11.5V18" stroke="#3E3A39" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="34" cy="18.5" r="2.2" fill="#F6D27A" stroke="#3E3A39" stroke-width="1.5"/>
        `);

      case 'departure-plane':
        return wrap(`
          <rect x="6" y="13" width="11" height="12" rx="2.5" fill="#F6D27A" stroke="#3E3A39" stroke-width="1.7"/>
          <path d="M9.5 13V10.5H13.5V13" stroke="#3E3A39" stroke-width="1.6" stroke-linejoin="round"/>
          <path d="M9 17.5H14" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round"/>
          <path d="M19 13L25 11.5L31 5L33.5 6L30 11.5L37 12L35 15.5L26.5 15.5L23.5 20L21 19.5L22.5 15L19 14.5V13Z" fill="#FFFFFF" stroke="#3E3A39" stroke-width="1.6" stroke-linejoin="round"/>
          <path d="M24 13.5H31" stroke="#A8D3E6" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M4 26.5H36" stroke="#3E3A39" stroke-width="1.7" stroke-linecap="round"/>
        `);

      case 'shopping-bag':
        return wrap(`
          <rect x="11" y="10" width="18" height="15" rx="3" fill="#F2A497" stroke="#3E3A39" stroke-width="1.7"/>
          <path d="M16 10V7.5C16 5.5 18 4.5 20 4.5C22 4.5 24 5.5 24 7.5V10" stroke="#3E3A39" stroke-width="1.7" stroke-linecap="round"/>
          <circle cx="20" cy="17.5" r="3" fill="#F6D27A" stroke="#3E3A39" stroke-width="1.5"/>
        `);

      case 'gourmet-bowl':
        return wrap(`
          <path d="M8 15H32C31.5 21 26.5 25 20 25C13.5 25 8.5 21 8 15Z" fill="#F6D27A" stroke="#3E3A39" stroke-width="1.7" stroke-linejoin="round"/>
          <path d="M15 25.5H25" stroke="#3E3A39" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M14 11C13 9 15 7.5 14 5.5M20 11C19 9 21 7.5 20 5.5M26 11C25 9 27 7.5 26 5.5" stroke="#F2A497" stroke-width="1.6" stroke-linecap="round"/>
        `);

      default:
        return wrap(`
          <rect x="9" y="12" width="22" height="14" rx="2.5" fill="#A8D3E6" stroke="#3E3A39" stroke-width="1.7"/>
          <path d="M7 12L20 5L33 12H7Z" fill="#F6D27A" stroke="#3E3A39" stroke-width="1.7" stroke-linejoin="round"/>
          <rect x="17" y="18" width="6" height="8" fill="#FFFFFF" stroke="#3E3A39" stroke-width="1.5"/>
        `);
    }
  }

  /**
   * Font Awesome 風格向量交通圖示 (單色跟隨文字色彩)
   */
  function getModeIconSvg(mode) {
    const paths = {
      flight: '<path fill="currentColor" d="M21 16v-2l-8-5V3.5A1.5 1.5 0 0 0 11.5 2 1.5 1.5 0 0 0 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>',
      highway_bus: '<path fill="currentColor" d="M4 16c0 .88.39 1.67 1 2.22V20a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h8v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm9 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM6 11V6h12v5H6z"/>',
      bus: '<path fill="currentColor" d="M4 16c0 .88.39 1.67 1 2.22V20a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h8v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm9 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM6 11V6h12v5H6z"/>',
      train: '<path fill="currentColor" d="M12 2c-4 0-8 .5-8 4v9.5A3.5 3.5 0 0 0 7.5 19L6 20.5v.5h2l2-2h4l2 2h2v-.5L16.5 19a3.5 3.5 0 0 0 3.5-3.5V6c0-3.5-4-4-8-4zM7.5 17a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3.5-7H6V6h5v4zm2 0V6h5v4h-5zm3.5 7a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/>',
      subway: '<path fill="currentColor" d="M17.8 2.8C16 2.09 13.86 2 12 2s-4 .09-5.8.8C3.53 3.84 2 6.05 2 8.86V22h20V8.86c0-2.81-1.53-5.02-4.2-6.06zM9.17 20l1.5-1.5h2.66l1.5 1.5H9.17zm-2.16-6V9h10v5h-10zm8.5 4a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5zm-7 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5z"/>',
      shinkansen: '<path fill="currentColor" d="M12 2c-3.8 0-7.2 1.8-7.8 5.2L3 15.5A3.5 3.5 0 0 0 6.5 19L5 21h14l-1.5-2a3.5 3.5 0 0 0 3.5-3.5l-1.2-8.3C19.2 3.8 15.8 2 12 2zM7 11l1-4h8l1 4H7zm1.5 6a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm7 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/>',
      car: '<path fill="currentColor" d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h12v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-8l-2.08-5.99zM6.5 16a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm11 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM5 11l1.5-4.5h11L19 11H5z"/>',
      taxi: '<path fill="currentColor" d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5H15V3H9v2H6.5c-.66 0-1.21.42-1.42 1.01L3 12v8a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h12v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-8l-2.08-5.99zM6.5 16a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm11 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM5 11l1.5-4.5h11L19 11H5z"/>',
      bike: '<path fill="currentColor" d="M15.5 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM5 12a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 8.5A3.5 3.5 0 1 1 8.5 17 3.5 3.5 0 0 1 5 20.5zm5.8-10 2.4-2.4.8.8c1.3 1.3 3 2.1 5 2.1V9c-1.5 0-2.7-.6-3.6-1.5l-1.9-1.9c-.5-.4-1-.6-1.6-.6s-1.1.2-1.4.6L7.8 8.4c-.4.4-.6.9-.6 1.4 0 .6.2 1.1.6 1.4L11 14v5h2v-6.2l-2.2-2.3zM19 12a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 8.5a3.5 3.5 0 1 1 3.5-3.5 3.5 3.5 0 0 1-3.5 3.5z"/>',
      walk: '<path fill="currentColor" d="M13.5 5.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9.8 8.9 7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6a2 2 0 0 0-1.7-1c-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7z"/>',
      mixed: '<path fill="currentColor" d="M4 15.5A3.5 3.5 0 0 1 7.5 12H16a1.5 1.5 0 0 0 0-3H8V7h8a3.5 3.5 0 0 1 0 7H7.5a1.5 1.5 0 0 0 0 3H17v2H7.5A3.5 3.5 0 0 1 4 15.5zM19 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM5 19a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"/>'
    };
    const inner = paths[mode] || paths.walk;
    return `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" class="mode-svg-icon">${inner}</svg>`;
  }

  return {
    getBrandBannerSvg,
    getDayIllustrationSvg,
    getModeIconSvg,
    pickDayTheme
  };
})();
