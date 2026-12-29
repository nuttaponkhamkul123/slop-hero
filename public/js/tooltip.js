// Slop Hero - in-game tooltips.
// Replaces the browser's native title popups everywhere: any element with a
// title (or data-tip) shows a pixel-styled tooltip instead, and items get a
// rich card (rarity, stats, element, resistances, comparison, price).
(function () {
  'use strict';

  const RARITY_COLOR = { common: '#e2e8f0', uncommon: '#4ade80', rare: '#38bdf8', epic: '#c084fc', legendary: '#f59e0b', divine: '#fff1a6', mythic: '#f43f5e' };
  const SLOT_LABEL = { weapon: 'Weapon', armor: 'Armor', helmet: 'Helmet', boots: 'Boots', gloves: 'Gloves', cape: 'Cape', ring: 'Ring' };
  const ELEMENT_LABEL = { fire: 'Fire', ice: 'Ice', lightning: 'Lightning', earth: 'Earth', holy: 'Holy', dark: 'Dark', neutral: 'Neutral' };
  const ELEMENT_COLOR = { fire: '#f97316', ice: '#38bdf8', lightning: '#facc15', earth: '#4ade80', holy: '#fef08a', dark: '#a855f7', neutral: '#94a3b8' };
  // [field, label, formatter]
  const STATS = [
    ['bonusDmg', 'Attack', v => `+${v}`],
    ['bonusDef', 'Defense', v => `+${v}`],
    ['bonusHp', 'Max HP', v => `+${v}`],
    ['bonusMp', 'Max MP', v => `+${v}`],
    ['bonusSpeed', 'Move Speed', v => `+${Number(v).toFixed(2)}`],
    ['bonusAttackSpeed', 'Attack Speed', v => `+${Math.round(v * 100)}%`],
    ['bonusSwipe', 'Swipe', v => `+${v}%`],
    ['critChance', 'Crit Chance', v => `+${v}%`],
    ['critDmg', 'Crit Damage', v => `+${v}%`],
    ['hpRegen', 'HP Regen', v => `+${v}/s`],
    ['mpRegen', 'MP Regen', v => `+${v}/s`],
    ['cdr', 'Cooldown Reduction', v => `+${v}%`]
  ];
  // Attribute slots (Jerry): open slots with their attribute, then the ones still closed
  function attrsHtml(item) {
    const IA = window.ItemAttrs;
    if (!IA || !IA.isGear(item)) return '';
    const cap = IA.cap(item);
    if (!cap) return '';
    const list = IA.slots(item);
    let html = `<div class="tip-sub">Attributes (${list.filter(Boolean).length}/${cap})</div>`;
    for (const a of list) {
      html += a
        ? `<div class="tip-line attr"><span>◆ ${esc(IA.label(a))}</span><b class="attr-${IA.tier(a)}">${IA.value(a)}</b></div>`
        : `<div class="tip-line" style="color:#64748b"><span>◇ Empty slot</span><i>(Attribute Roller)</i></div>`;
    }
    for (let i = list.length; i < cap; i++) {
      html += `<div class="tip-line" style="color:#475569"><span>✕ Closed slot</span><i>(Attribute Socketer)</i></div>`;
    }
    return html;
  }
  const REFORGE_STATS = [
    ['bonusDmg', 'Attack', v => `+${v}`], ['bonusDef', 'Defense', v => `+${v}`], ['bonusHp', 'Max HP', v => `+${v}`],
    ['bonusMp', 'Max MP', v => `+${v}`], ['bonusSpeed', 'Move Speed', v => `+${v}`],
    ['bonusAttackSpeed', 'Attack Speed', v => `+${Math.round(v * 100)}%`], ['bonusSwipe', 'Swipe', v => `+${v}%`],
    ['critChance', 'Crit Chance', v => `+${v}%`], ['critDmg', 'Crit Damage', v => `+${v}%`]
  ];

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let tip = null;
  function ensureTip() {
    if (tip) return tip;
    tip = document.createElement('div');
    tip.className = 'game-tooltip';
    tip.style.display = 'none';
    document.body.appendChild(tip);
    return tip;
  }

  // Armor set block: name, pieces you wear (lit) and the 2 / 4 piece bonuses
  function setHtml(item) {
    const sets = window.ArmorSets || {};
    const set = item.setId && sets[item.setId];
    if (!set) return '';
    const me = window.getLocalPlayer ? window.getLocalPlayer() : null;
    const worn = new Set(Object.values((me && me.equipment) || {}).filter(Boolean).map(e => e.id));
    const count = set.pieces.filter(id => worn.has(id)).length;
    const names = window.ArmorSetPieceNames || {};
    let html = `<div class="tip-sub" style="color:${set.color}">${set.icon} ${esc(set.name)} (${count}/${set.pieces.length})</div>`;
    for (const id of set.pieces) {
      const on = worn.has(id);
      html += `<div class="tip-line" style="color:${on ? set.color : '#64748b'}"><span>${on ? '◆' : '◇'} ${esc(names[id] || id)}</span></div>`;
    }
    for (const n of ['2', '4']) {
      const b = set.bonuses[n];
      if (!b) continue;
      const active = count >= Number(n);
      html += `<div class="tip-flavour" style="color:${active ? '#a7f070' : '#64748b'}; font-style: normal;">(${n}) ${esc(b.desc)}</div>`;
    }
    return html;
  }

  function itemHtml(item, opts = {}) {
    if (!item) return '';
    const rarity = item.rarity || 'common';
    const color = RARITY_COLOR[rarity] || RARITY_COLOR.common;
    const icon = window.PixelIcons ? window.PixelIcons.itemHtml(item, 'tip-icon') : '';
    const lvl = item.upgradeLevel || 0;
    const typeLine = item.type === 'equipment'
      ? `${rarity.toUpperCase()} ${SLOT_LABEL[item.slot] || 'Gear'}`
      : item.type === 'rune' ? `${rarity.toUpperCase()} Elemental Rune`
        : item.type === 'consumable' ? `${rarity.toUpperCase()} Consumable`
          : item.type === 'treasure' ? `${rarity.toUpperCase()} Treasure`
            : item.type === 'sp_card' ? `${rarity.toUpperCase()} Specialist Card` : rarity.toUpperCase();

    let body = '';
    if (item.type === 'equipment') {
      if (item.cls) {
        body += `<div class="tip-line"><span>Class</span><b>${esc(item.cls.charAt(0).toUpperCase() + item.cls.slice(1))} only</b></div>`;
      }
      const reqLvl = Math.max(item.reqLevel || 1, item.itemLevel || 1);
      if (reqLvl > 1) {
        const me = window.getLocalPlayer ? window.getLocalPlayer() : null;
        const tooLow = me && (me.level || 1) < reqLvl;
        body += `<div class="tip-line"><span>Req. Level</span><b${tooLow ? ' style="color:#f87171"' : ''}>Lv. ${reqLvl}</b></div>`;
      }
      if (item.element && item.element !== 'neutral') {
        body += `<div class="tip-line"><span>Element</span><b style="color:${ELEMENT_COLOR[item.element]}">${ELEMENT_LABEL[item.element] || item.element}</b></div>`;
      }
      const cmp = opts.compare && opts.compare !== item ? opts.compare : null;
      const showDiffs = !!(cmp && opts.showDiffs);
      for (const [k, label, fmt] of STATS) {
        const v = item[k] || 0;
        const cv = cmp ? (cmp[k] || 0) : 0;
        if (!v && !(showDiffs && cv)) continue;
        let delta = '';
        if (cmp) {
          const d = v - cv;
          if (Math.abs(d) > 1e-6) {
            const shown = k === 'bonusAttackSpeed' ? `${Math.round(d * 100)}%` : k === 'bonusSpeed' ? d.toFixed(2) : Math.round(d);
            delta = ` <i class="${d > 0 ? 'up' : 'down'}">(${d > 0 ? '+' : ''}${shown})</i>`;
          }
        }
        const valText = v ? fmt(v) : (k === 'bonusAttackSpeed' ? '0%' : '0');
        body += `<div class="tip-line"><span>${label}</span><b>${valText}${delta}</b></div>`;
      }
      if (item.reforge && item.reforgeStats) {
        body += `<div class="tip-sub">Reforge: ${esc(item.reforge)}</div>`;
        for (const [k, label, fmt] of REFORGE_STATS) {
          if (item.reforgeStats[k]) body += `<div class="tip-line reforge"><span>${label}</span><b>${fmt(item.reforgeStats[k])}</b></div>`;
        }
      }
      body += attrsHtml(item);
      if (item.elementResist && Object.keys(item.elementResist).length) {
        body += `<div class="tip-sub">Resistances</div>`;
        for (const [el, v] of Object.entries(item.elementResist)) {
          body += `<div class="tip-line"><span style="color:${ELEMENT_COLOR[el]}">${ELEMENT_LABEL[el] || el}</span><b>+${Math.round(v * 100)}%</b></div>`;
        }
      }
      const ability = item.slot === 'weapon' && window.WeaponAbilities && window.WeaponAbilities['wpn_' + item.id];
      if (ability) {
        body += `<div class="tip-sub">Right Click: ${esc(ability.name)}</div>`;
        body += `<div class="tip-line"><span>${window.manaCost ? window.manaCost(ability.mpCost) : ability.mpCost} MP</span><b>${ability.cooldown}s cooldown</b></div>`;
        body += `<div class="tip-flavour">${esc(ability.desc)}</div>`;
      }
      // weapons always list their sockets; armor pieces only when they have some
      const isArmorPiece = ['armor', 'helmet', 'gloves', 'boots', 'cape'].includes(item.slot);
      if (item.slot === 'weapon' || (isArmorPiece && (item.maxSockets || 0) > 0)) {
        const maxSockets = item.maxSockets || 0;
        const brokenSockets = item.brokenSockets || 0;
        const sockets = Array.isArray(item.sockets) ? item.sockets : [];
        const usableSockets = Math.max(0, maxSockets - brokenSockets);
        body += `<div class="tip-sub">${isArmorPiece ? 'Armor' : 'Weapon'} Sockets (${sockets.filter(s => !!s).length}/${usableSockets})</div>`;
        if (maxSockets === 0) {
          body += `<div class="tip-line" style="color: #94a3b8;"><span>No sockets</span><i>(Expand via Socket Expander)</i></div>`;
        } else {
          const RUNE_INFO = {
            rune_flame: { name: 'Infernal Flame Rune', icon: '🔴', effect: '+25% DMG & Burn DoT', color: '#ef4444' },
            flame: { name: 'Infernal Flame Rune', icon: '🔴', effect: '+25% DMG & Burn DoT', color: '#ef4444' },
            rune_frost: { name: 'Glacial Frost Rune', icon: '🔵', effect: '50% Chill Slow & Freeze', color: '#38bdf8' },
            frost: { name: 'Glacial Frost Rune', icon: '🔵', effect: '50% Chill Slow & Freeze', color: '#38bdf8' },
            rune_tempest: { name: 'Tempest Surge Rune', icon: '⚡', effect: '-20% CD & +10% Shock', color: '#eab308' },
            tempest: { name: 'Tempest Surge Rune', icon: '⚡', effect: '-20% CD & +10% Shock', color: '#eab308' },
            rune_vampiric: { name: 'Vampiric Drain Rune', icon: '🟣', effect: '25% Life Leech', color: '#a855f7' },
            vampiric: { name: 'Vampiric Drain Rune', icon: '🟣', effect: '25% Life Leech', color: '#a855f7' }
          };
          for (const [id, r] of Object.entries(window.RuneCatalog || {})) {
            if (!RUNE_INFO[id]) RUNE_INFO[id] = { name: r.name, icon: r.icon, effect: r.effect, color: r.color };
          }
          for (let i = 0; i < usableSockets; i++) {
            const rId = sockets[i];
            if (rId && RUNE_INFO[rId]) {
              const r = RUNE_INFO[rId];
              body += `<div class="tip-line"><span style="color:${r.color};">${r.icon} ${esc(r.name)}</span><b style="color:${r.color}; font-size:11px;">${r.effect}</b></div>`;
            } else {
              body += `<div class="tip-line" style="color: #64748b;"><span>⬡ Empty Socket</span><i>(Insert Rune)</i></div>`;
            }
          }
          for (let i = 0; i < brokenSockets; i++) {
            body += `<div class="tip-line" style="color: #ef4444;"><span>✕ Broken Socket</span><i>(Damaged)</i></div>`;
          }
        }
      }
      body += setHtml(item);
      const flavour = (item.desc || '').split('. ').slice(1).join('. ');
      if (!item.custom && flavour) body += `<div class="tip-flavour">${esc(flavour)}</div>`;
    } else if (item.type === 'rune') {
      const RUNE_BONUS = {
        flame: '+25% Damage & Persistent Burn DoT',
        frost: '50% Chill Slow for 3.5s & 25% Freeze Chance',
        tempest: '-20% Cooldown Reduction & +10% Electric Shock DMG',
        vampiric: '25% Damage Dealt as HP Life Leech'
      };
      const cat = (window.RuneCatalog || {})[item.id];
      const forArmor = (cat ? cat.socketFor : item.socketFor) === 'armor';
      const bonus = RUNE_BONUS[item.runeType] || (cat && cat.effect) || item.effect || '';
      if (bonus) {
        body += `<div class="tip-line" style="margin-top: 4px;"><span style="color:${item.color || '#f59e0b'};">${forArmor ? 'Armor' : 'Weapon'} Bonus:</span><b style="color:${item.color || '#f59e0b'};">${esc(bonus)}</b></div>`;
      }
      body += `<div class="tip-flavour">${esc(item.desc)}</div>`;
      body += `<div class="tip-line" style="color: #94a3b8; font-size: 11px;"><span>Usage</span><i>Socket into ${forArmor ? 'armor, helmet, gloves, boots or capes' : 'weapons'} at Valka's Rune Forge</i></div>`;
    } else if (item.type === 'support_gem') {
      const cat = window.SupportGemsCatalog && window.SupportGemsCatalog.gems && window.SupportGemsCatalog.gems[item.gemId || item.id];
      const col = (cat && cat.color) || item.color || '#c084fc';
      const tier = (cat && cat.tier) ? cat.tier.toUpperCase() : 'SUPPORT';
      body += `<div class="tip-sub" style="color:${col};">Support Gem · ${esc(tier)}</div>`;
      if (cat && Array.isArray(cat.pros)) {
        for (const p of cat.pros) body += `<div class="tip-line"><span style="color:#4ade80;">+ ${esc(p)}</span></div>`;
      }
      if (cat && Array.isArray(cat.cons)) {
        for (const c of cat.cons) body += `<div class="tip-line"><span style="color:#f87171;">- ${esc(c)}</span></div>`;
      }
      if (cat && cat.desc) body += `<div class="tip-flavour">${esc(cat.desc)}</div>`;
      else if (item.desc) body += `<div class="tip-flavour">${esc(item.desc)}</div>`;
      body += `<div class="tip-line" style="color:#94a3b8; font-size:11px;"><span>Rule</span><i>Socket in Skills [K] · Max 1 per build · Free unsocket</i></div>`;
    } else if (item.type === 'jeweller_orb') {
      const isGreat = item.id === 'greater_jeweller_orb';
      body += `<div class="tip-line" style="color:${isGreat ? '#f59e0b' : '#38bdf8'};"><span>Skill Socket Orb</span><b>${isGreat ? 'Unlocks Socket #3' : 'Unlocks Socket #2'}</b></div>`;
      body += `<div class="tip-flavour">${esc(item.desc)}</div>`;
      body += `<div class="tip-line" style="color:#94a3b8; font-size:11px;"><span>Usage</span><i>Open Skills [K] and click a locked socket</i></div>`;
    } else if (item.id === 'socket_expander') {
      body += `<div class="tip-line" style="color: #f59e0b;"><span>Titan Relic</span><b>Drill +1 Socket (Max 4)</b></div>`;
      body += `<div class="tip-flavour">${esc(item.desc)}</div>`;
      body += `<div class="tip-line" style="color: #ef4444; font-size: 11px;"><span>Risk</span><i>Chance to break socket slot on failure!</i></div>`;
    } else if (item.id && item.id.startsWith('bag_expander_')) {
      const rows = item.id === 'bag_expander_sm' ? 1 : item.id === 'bag_expander_md' ? 2 : 5;
      const slots = rows * 6;
      body += `<div class="tip-line" style="color: #facc15;"><span>Backpack Expansion</span><b>+${rows} ${rows === 1 ? 'Row' : 'Rows'} (+${slots} Slots)</b></div>`;
      body += `<div class="tip-flavour">${esc(item.desc)}</div>`;
      body += `<div class="tip-line" style="color: #4ade80; font-size: 11px;"><span>Usage</span><i>Click in bag to permanently expand capacity</i></div>`;
    } else if (item.id && item.id.startsWith('chest_expander_')) {
      const rows = item.id === 'chest_expander_sm' ? 1 : item.id === 'chest_expander_md' ? 2 : 5;
      const slots = rows * 10;
      body += `<div class="tip-line" style="color: #facc15;"><span>Personal Vault Expansion</span><b>+${slots} Storage Slots (+${rows} ${rows === 1 ? 'Row' : 'Rows'})</b></div>`;
      body += `<div class="tip-flavour">${esc(item.desc)}</div>`;
      body += `<div class="tip-line" style="color: #4ade80; font-size: 11px;"><span>Usage</span><i>Click in bag to permanently expand personal chest</i></div>`;
    } else if (item.desc) {
      body += `<div class="tip-flavour">${esc(item.desc)}</div>`;
    }

    if (opts.buyPrice !== undefined || (opts.isShop && item.buyPrice)) {
      const priceVal = opts.buyPrice !== undefined ? opts.buyPrice : item.buyPrice;
      body += `<div class="tip-line" style="color: #facc15; font-size: 13px; margin-top: 6px; padding-top: 4px; border-top: 1px dashed rgba(255,255,255,0.18); display: flex; justify-content: space-between; align-items: center;"><span style="color: #cbd5e1;">Buy Price:</span><b style="color: #facc15;">${priceVal.toLocaleString()} Gold</b></div>`;
    }

    const footer = [];
    if (item.favorite) footer.push('<span class="tip-fav">Favorite</span>');
    if (item.count > 1) footer.push(`x${item.count}`);
    if (item.sellPrice && !opts.buyPrice) footer.push(`Sell ${item.sellPrice.toLocaleString()}g`);
    if (opts.hint) footer.push(esc(opts.hint));
    if (opts.compare && opts.compare !== item && !opts.showDiffs) {
      footer.push('<span class="tip-shift-hint">Hold Shift to compare</span>');
    }

    const banner = opts.banner ? `<div class="tip-banner ${opts.bannerCls || ''}">${esc(opts.banner)}</div>` : '';

    return `
      ${banner}
      <div class="tip-head">
        <div class="tip-icon-wrap rarity-${rarity}">${icon}</div>
        <div>
          <div class="tip-name" style="color:${color}">${esc(item.name)}${lvl > 0 && !/\+\d+$/.test(item.name) ? ` +${lvl}` : ''}</div>
          <div class="tip-type">${typeLine}${item.quality ? ` - ${esc(item.quality)}` : ''}${item.itemLevel ? ` - Item Lv. ${item.itemLevel}` : ''}</div>
        </div>
      </div>
      ${body ? `<div class="tip-body">${body}</div>` : ''}
      ${item.uniqueEffect ? `<div class="tip-unique-fx"><strong>✦ ${esc(item.uniqueEffect.name)}:</strong> ${esc(item.uniqueEffect.desc)}</div>` : ''}
      ${footer.length ? `<div class="tip-foot">${footer.join(' &middot; ')}</div>` : ''}`;
  }

  function itemCompareHtml(item, opts = {}) {
    const cmp = opts && opts.compare && opts.compare !== item ? opts.compare : null;
    if (!cmp) return itemHtml(item, opts);
    const eqCard = itemHtml(cmp, { banner: 'CURRENTLY EQUIPPED', bannerCls: 'tip-banner-eq' });
    const invCard = itemHtml(item, { ...opts, showDiffs: true, banner: 'IN INVENTORY', bannerCls: 'tip-banner-inv' });
    return `<div class="tip-compare-wrap"><div class="tip-compare-col">${eqCard}</div><div class="tip-compare-col">${invCard}</div></div>`;
  }

  // Registry: element -> (shiftHeld) => html
  const sources = new WeakMap();
  let current = null;
  let currentSrc = null;
  let shiftHeld = false;
  let lastX = 0, lastY = 0;

  function sourceFor(el) {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (sources.has(n)) return { el: n, html: sources.get(n) };
      if (n.hasAttribute && n.hasAttribute('title')) {
        const text = n.getAttribute('title');
        n.removeAttribute('title');
        if (text) n.dataset.tip = text;
      }
      if (n.dataset && n.dataset.tip) {
        const text = n.dataset.tip;
        return { el: n, html: () => `<div class="tip-text">${esc(text).replace(/\n/g, '<br>')}</div>` };
      }
    }
    return null;
  }

  let tipW = 0, tipH = 0;

  function place(x, y) {
    const t = ensureTip();
    const pad = 14;
    const w = tipW || t.offsetWidth, h = tipH || t.offsetHeight;
    let left = x + pad, top = y + pad;
    if (left + w > window.innerWidth - 6) left = x - w - pad;
    if (top + h > window.innerHeight - 6) top = y - h - pad;
    t.style.left = `${Math.max(6, left)}px`;
    t.style.top = `${Math.max(6, top)}px`;
  }

  function show(src, x, y) {
    const t = ensureTip();
    const html = src.html(shiftHeld);
    if (!html) return hide();
    current = src.el;
    currentSrc = src;
    lastX = x;
    lastY = y;
    t.classList.toggle('is-comparing', html.indexOf('tip-compare-wrap') !== -1);
    t.innerHTML = html;
    t.style.display = 'block';
    tipW = t.offsetWidth;
    tipH = t.offsetHeight;
    place(x, y);
  }

  function hide() {
    current = null;
    currentSrc = null;
    if (tip) {
      tip.style.display = 'none';
      tip.classList.remove('is-comparing');
    }
  }

  function setShift(held) {
    if (shiftHeld === held) return;
    shiftHeld = held;
    if (current && currentSrc && document.body.contains(current)) {
      show(currentSrc, lastX, lastY);
    }
  }

  document.addEventListener('mouseover', (e) => {
    shiftHeld = !!e.shiftKey;
    const src = sourceFor(e.target);
    if (!src) { if (current) hide(); return; }
    if (src.el !== current) show(src, e.clientX, e.clientY);
  }, { passive: true });
  document.addEventListener('mousemove', (e) => {
    lastX = e.clientX;
    lastY = e.clientY;
    if (!!e.shiftKey !== shiftHeld) setShift(!!e.shiftKey);
    if (current) {
      if (!document.body.contains(current)) return hide();
      place(e.clientX, e.clientY);
    }
  }, { passive: true });
  window.addEventListener('keydown', (e) => { if (e.key === 'Shift') setShift(true); });
  window.addEventListener('keyup', (e) => { if (e.key === 'Shift') setShift(false); });
  document.addEventListener('mousedown', hide, true);
  window.addEventListener('blur', () => { shiftHeld = false; hide(); });

  window.GameTooltip = {
    // Rich item card; opts: { compare: equippedItem, hint: 'Click to equip' }
    item(el, item, opts) {
      if (!el) return;
      el.removeAttribute('title');
      sources.set(el, (compareMode) => (compareMode && opts && opts.compare && opts.compare !== item)
        ? itemCompareHtml(item, opts)
        : itemHtml(item, opts));
    },
    html(el, htmlOrFn) {
      if (!el) return;
      el.removeAttribute('title');
      sources.set(el, typeof htmlOrFn === 'function' ? htmlOrFn : () => htmlOrFn);
    },
    itemHtml,
    hide
  };
})();
