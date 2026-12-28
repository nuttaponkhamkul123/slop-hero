// Eternal Rift client: wave HUD, the build bar and placement ghost, the
// checkpoint "continue or leave" prompt, run results, the town gate dialog and
// James the Gatekeeper's forge. game.js wires it up with RiftUI.init(...).
(function () {
  const STRUCT_TYPES = { turret: 'rift_turret', frost: 'rift_frost', barrier: 'rift_barrier', totem: 'rift_totem' };
  const ESSENCE_ID = 'rift_essence';

  let ctx = null;          // { socket, renderer, canvas, getPlayer, getPlayerId, getState }
  let catalog = { structures: {}, recipes: [], maxWaves: 30, checkpointEvery: 5, buildReach: 7 };
  let inRift = false;
  let state = null;        // last rift_state from the server
  let placing = null;      // structure kind being placed
  let mouseWorld = null;
  let choiceTimer = null;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (name) => (window.PixelIcons ? window.PixelIcons.html(name) : '');
  const fmt = (n) => Math.round(n || 0).toLocaleString();
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  };

  // ---------------------------------------------------------------- HUD
  const hud = el('div', 'rift-hud hud-panel');
  hud.style.display = 'none';
  const buildBar = el('div', 'rift-build hud-panel');
  buildBar.style.display = 'none';
  let buildCollapsed = false;
  try { buildCollapsed = localStorage.getItem('riftBuildCollapsed') === '1'; } catch (err) { /* storage can be blocked */ }
  const banner = el('div', 'rift-banner');
  banner.style.display = 'none';

  function myId() { return ctx && ctx.getPlayerId(); }
  function myPoints() { return (state && state.points && state.points[myId()]) || 0; }
  function myBank() { return (state && state.banked && state.banked[myId()]) || { gold: 0, essence: 0 }; }

  function phaseLine(s) {
    switch (s.phase) {
      case 'prep': return `Prepare your defences - wave 1 in <b>${s.timer}s</b>`;
      case 'break': return `Wave ${s.upcoming} in <b>${s.timer}s</b> - build now!`;
      case 'wave': return `<b>${s.remaining}</b> monster${s.remaining === 1 ? '' : 's'} left`;
      case 'choice': return `Checkpoint! Continue or leave (<b>${s.timer}s</b>)`;
      case 'victory': return '<b class="rift-good">VICTORY</b> - the fountain stands!';
      case 'defeat': return '<b class="rift-bad">THE HOLY FOUNTAIN HAS FALLEN</b>';
      default: return '';
    }
  }

  function renderHud() {
    if (!state) return;
    const s = state;
    const f = s.fountain || { hp: 0, maxHp: 1 };
    const pct = Math.max(0, Math.min(100, (f.hp / (f.maxHp || 1)) * 100));
    const bank = myBank();
    const nextCp = Math.min(s.maxWaves, Math.ceil(Math.max(1, s.upcoming) / s.checkpointEvery) * s.checkpointEvery);
    hud.innerHTML = `
      <div class="rift-hud-top">
        <span class="rift-title">${icon('whirl')} ETERNAL RIFT</span>
        <span class="rift-wave">WAVE ${Math.max(1, s.upcoming)}/${s.maxWaves}</span>
        <span class="rift-lv">${catalog.modes && catalog.modes[s.mode] ? catalog.modes[s.mode].name + ' · ' : ''}Lv. ${s.level}</span>
      </div>
      <div class="rift-phase">${phaseLine(s)}</div>
      <div class="rift-fountain">
        <span class="rift-fountain-label">${icon('star')} HOLY FOUNTAIN</span>
        <div class="rift-bar"><div class="rift-bar-fill ${pct < 30 ? 'is-low' : ''}" style="width:${pct}%"></div>
          <span class="rift-bar-text">${fmt(f.hp)} / ${fmt(f.maxHp)}</span></div>
      </div>
      <div class="rift-bank" title="Paid out only when you leave at a checkpoint or clear wave ${s.maxWaves}. Lost if the fountain falls or you leave mid-wave.">
        ${icon('essence')} Banked: <b>${bank.essence}</b> essence · <b>${fmt(bank.gold)}</b> gold
        <span class="rift-dim">· next checkpoint: wave ${nextCp}</span>
      </div>`;
  }

  function renderBuildBar() {
    if (!state) return;
    const pts = myPoints();
    const counts = {};
    for (const st of state.structures || []) counts[st.kind] = (counts[st.kind] || 0) + 1;
    const over = state.phase === 'victory' || state.phase === 'defeat';
    // the header is a button: click it to fold the whole panel away to just this row
    let html = `<button type="button" class="rift-build-head rift-build-toggle" title="${buildCollapsed ? 'Expand' : 'Collapse'} the build menu"><span>${icon('hammer')} BUILD ${buildCollapsed ? '▸' : '▾'}</span><span class="rift-points">${fmt(pts)} RP</span></button>`;
    buildBar.classList.toggle('is-collapsed', buildCollapsed);
    if (buildCollapsed) { buildBar.innerHTML = html; return; }
    for (const [kind, def] of Object.entries(catalog.structures || {})) {
      const n = counts[kind] || 0;
      const full = def.max && n >= def.max;
      const off = over || pts < def.cost || full;
      html += `<button type="button" class="rift-build-btn ${placing === kind ? 'is-placing' : ''}" data-kind="${kind}" ${off ? 'disabled' : ''} title="${esc(def.desc)}">
        <span class="rift-build-icon">${icon(def.icon)}</span>
        <span class="rift-build-name">${esc(def.name)}${def.max ? ` <span class="rift-dim">${n}/${def.max}</span>` : ''}</span>
        <span class="rift-build-cost">${def.cost}</span>
      </button>`;
    }
    html += `<div class="rift-build-hint">${placing ? 'Click the ground to place · Right click / Esc to cancel' : 'Kill monsters to earn Rift Points (RP). They vanish when you leave.'}</div>
      <button type="button" class="rift-leave-btn">${icon('castle')} LEAVE RIFT</button>`;
    buildBar.innerHTML = html;
  }

  buildBar.addEventListener('click', (e) => {
    if (e.target.closest('.rift-build-toggle')) {
      buildCollapsed = !buildCollapsed;
      if (buildCollapsed) placing = null; // nothing to place from a folded menu
      try { localStorage.setItem('riftBuildCollapsed', buildCollapsed ? '1' : '0'); } catch (err) { /* storage can be blocked */ }
      renderBuildBar();
      return;
    }
    const btn = e.target.closest('.rift-build-btn');
    if (btn && !btn.disabled) {
      const kind = btn.dataset.kind;
      const def = catalog.structures[kind];
      if (def && def.instant) {
        ctx.socket.emit('rift_build', { kind });
        placing = null;
      } else {
        placing = placing === kind ? null : kind;
      }
      renderBuildBar();
      return;
    }
    if (e.target.closest('.rift-leave-btn')) confirmLeave();
  });
  // clicks on the panels never reach the canvas underneath
  for (const p of [hud, buildBar]) p.addEventListener('mousedown', (e) => e.stopPropagation());

  // Drag a panel by its handle; the spot is remembered. A press that barely moves
  // stays a click (so the Build header can still fold the menu).
  function makeDraggable(panel, key, handleSel) {
    const place = (x, y) => {
      const r = panel.getBoundingClientRect();
      x = Math.max(0, Math.min(window.innerWidth - r.width, x));
      y = Math.max(0, Math.min(window.innerHeight - 30, y));
      Object.assign(panel.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto', transform: 'none' });
    };
    panel.classList.add('rift-draggable');
    try {
      const s = JSON.parse(localStorage.getItem(key) || 'null');
      if (s && Number.isFinite(s.x) && Number.isFinite(s.y)) panel._restore = () => place(s.x, s.y);
    } catch (err) { /* storage can be blocked */ }
    panel.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.target.closest(handleSel)) return;
      const r = panel.getBoundingClientRect();
      const dx = e.clientX - r.left, dy = e.clientY - r.top, sx = e.clientX, sy = e.clientY;
      let moved = false;
      const move = (m) => {
        if (!moved && Math.hypot(m.clientX - sx, m.clientY - sy) < 5) return;
        moved = true;
        panel.classList.add('is-dragging');
        place(m.clientX - dx, m.clientY - dy);
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        panel.classList.remove('is-dragging');
        if (!moved) return;
        // the click that ends a drag must not fold / press anything
        panel.addEventListener('click', (c) => { c.stopPropagation(); c.preventDefault(); }, { capture: true, once: true });
        const b = panel.getBoundingClientRect();
        try { localStorage.setItem(key, JSON.stringify({ x: Math.round(b.left), y: Math.round(b.top) })); } catch (err) { /* ignore */ }
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
  }
  makeDraggable(hud, 'riftHudPos', '*');
  makeDraggable(buildBar, 'riftBuildPos', '.rift-build-head');

  // Structures and the fountain's HP ride on the map's obstacle list so the
  // renderer depth-sorts them with everything else
  function syncObstacles() {
    const gs = ctx && ctx.getState();
    const map = gs && gs.map;
    if (!map || !map.isRift || !state) return;
    const kept = (map.obstacles || []).filter(o => !o.riftStructure);
    const fountain = kept.find(o => o.type === 'holy_fountain');
    if (fountain) { fountain.hp = state.fountain.hp; fountain.maxHp = state.fountain.maxHp; }
    for (const s of state.structures || []) {
      kept.push({ id: s.id, type: STRUCT_TYPES[s.kind], x: s.x, y: s.y, hp: s.hp, maxHp: s.maxHp, riftStructure: true, collidable: false });
    }
    map.obstacles = kept;
  }

  function showBanner(title, sub, cls) {
    banner.className = `rift-banner ${cls || ''}`;
    banner.innerHTML = `<div class="rift-banner-title">${title}</div>${sub ? `<div class="rift-banner-sub">${sub}</div>` : ''}`;
    banner.style.display = 'block';
    banner.style.animation = 'none';
    void banner.offsetWidth;
    banner.style.animation = '';
    clearTimeout(showBanner.t);
    showBanner.t = setTimeout(() => { banner.style.display = 'none'; }, 2800);
  }

  // ---------------------------------------------------------------- checkpoint prompt
  let choiceOverlay = null;
  function closeChoice() {
    if (choiceOverlay) choiceOverlay.remove();
    choiceOverlay = null;
    clearInterval(choiceTimer);
  }
  function openChoice(data) {
    closeChoice();
    const ends = performance.now() + (data.seconds || 10) * 1000;
    const bank = myBank();
    choiceOverlay = el('div', 'rift-choice-overlay');
    choiceOverlay.innerHTML = `
      <div class="rift-choice-card modal-card">
        <div class="rift-choice-title">WAVE ${data.wave} CLEARED</div>
        <div class="rift-choice-sub">Checkpoint reached. Leave now to keep what you banked, or push on for more.</div>
        <div class="rift-choice-bank">${icon('essence')} <b>${bank.essence}</b> Rift Essence · ${icon('coin')} <b>${fmt(bank.gold)}</b> gold</div>
        <div class="rift-choice-warn">If you continue and the fountain falls, you lose all of it.</div>
        <div class="rift-choice-timer"><div class="rift-choice-timer-fill"></div><span class="rift-choice-secs"></span></div>
        <div class="rift-choice-actions">
          <button type="button" class="btn-primary rift-choice-go">CONTINUE TO WAVE ${data.wave + 1} <span class="rift-dim">(Lv. ${data.nextLevel})</span></button>
          <button type="button" class="btn-secondary rift-choice-leave">${icon('castle')} LEAVE WITH REWARDS</button>
        </div>
        <div class="rift-choice-note">No answer when the timer runs out = continue.</div>
      </div>`;
    const fill = choiceOverlay.querySelector('.rift-choice-timer-fill');
    const secs = choiceOverlay.querySelector('.rift-choice-secs');
    const tick = () => {
      const left = Math.max(0, ends - performance.now());
      fill.style.width = `${(left / ((data.seconds || 10) * 1000)) * 100}%`;
      secs.textContent = `${Math.ceil(left / 1000)}s`;
      if (left <= 0) closeChoice();
    };
    tick();
    choiceTimer = setInterval(tick, 100);
    choiceOverlay.querySelector('.rift-choice-go').addEventListener('click', (e) => {
      ctx.socket.emit('rift_choice', { choice: 'continue' });
      e.currentTarget.disabled = true;
      e.currentTarget.textContent = 'READY - WAITING FOR PARTY...';
    });
    choiceOverlay.querySelector('.rift-choice-leave').addEventListener('click', () => {
      ctx.socket.emit('rift_choice', { choice: 'leave' });
      closeChoice();
    });
    choiceOverlay.addEventListener('mousedown', (e) => e.stopPropagation());
    document.body.appendChild(choiceOverlay);
  }

  // ---------------------------------------------------------------- leaving
  function confirmLeave() {
    if (!state || state.phase === 'choice' || state.phase === 'victory' || state.phase === 'defeat') {
      ctx.socket.emit(state && state.phase === 'choice' ? 'rift_choice' : 'leave_dungeon', { choice: 'leave' });
      return;
    }
    if (document.querySelector('.leave-confirm-overlay')) return;
    const bank = myBank();
    const overlay = el('div', 'dungeon-result-overlay leave-confirm-overlay is-failed');
    overlay.innerHTML = `
      <div class="dungeon-result-card hud-panel">
        <div class="dungeon-result-title">LEAVE THE RIFT?</div>
        <div class="dungeon-result-sub">Leaving mid-wave forfeits your banked reward${bank.essence || bank.gold ? ` (<b>${bank.essence}</b> essence, <b>${fmt(bank.gold)}</b> gold)` : ''} and all your Rift Points. Leave at a checkpoint prompt to keep it.</div>
        <div class="leave-confirm-actions">
          <button class="btn-secondary leave-confirm-stay">STAY</button>
          <button class="btn-primary leave-confirm-go">LEAVE ANYWAY</button>
        </div>
      </div>`;
    const onKey = (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); };
    const close = () => { overlay.remove(); window.removeEventListener('keydown', onKey, true); };
    overlay.querySelector('.leave-confirm-stay').addEventListener('click', close);
    overlay.querySelector('.leave-confirm-go').addEventListener('click', () => { close(); ctx.socket.emit('leave_dungeon'); });
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    window.addEventListener('keydown', onKey, true);
    document.body.appendChild(overlay);
  }

  function showResult(data) {
    closeChoice();
    const won = !!data.success;
    const title = data.victory ? 'RIFT CONQUERED' : data.left && won ? 'RETURNED SAFELY' : data.left ? 'RIFT ABANDONED' : 'FOUNTAIN FALLEN';
    const sub = data.victory ? `All ${catalog.maxWaves} waves held. The Holy Fountain stands!`
      : won ? `You left after wave ${data.wave} with everything you banked.`
        : data.left ? `You left mid-wave ${data.wave}. The banked reward was forfeited.`
          : `The Holy Fountain fell during wave ${data.wave}. The banked reward is lost.`;
    const overlay = el('div', `dungeon-result-overlay ${won ? 'is-success' : 'is-failed'}`);
    overlay.innerHTML = `
      <div class="dungeon-result-card hud-panel">
        <div class="dungeon-result-title">${title}</div>
        <div class="dungeon-result-sub">${sub}</div>
        <div class="rift-result-loot ${won ? '' : 'is-lost'}">
          <span>${icon('essence')} ${data.essence || 0} Rift Essence</span>
          <span>${icon('coin')} ${fmt(data.gold)} Gold</span>
        </div>
        <div class="leave-confirm-actions"><button class="btn-primary rift-result-ok">OK</button></div>
      </div>`;
    const close = () => overlay.remove();
    overlay.querySelector('.rift-result-ok').addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    document.body.appendChild(overlay);
    if (window.soundEngine) (won ? window.soundEngine.playLevelUp : window.soundEngine.playUpgradeFail).call(window.soundEngine);
  }

  // ---------------------------------------------------------------- town gate dialog
  // Difficulty modes (server RIFT_MODES), remembered between visits
  let riftModePick = 'normal';
  try { riftModePick = localStorage.getItem('slop_rift_mode') || 'normal'; } catch (_) {}
  function modeHint(m) {
    const start = m.start === null ? 'your level' : `Lv ${m.start}`;
    return `Starts at ${start}, +${m.perWave} Lv per wave${m.spawn > 1 ? `, ${m.spawn}x monsters` : ''}`;
  }

  function openPortal(info) {
    info = info || {};
    const modes = catalog.modes || { normal: { name: 'Normal', start: null, perWave: 1, spawn: 1 } };
    const modeIds = Object.keys(modes);
    if (!modes[riftModePick]) riftModePick = modeIds[0];
    closeModal('riftPortalModal');
    const party = info.partyRun;
    const overlay = el('div', 'modal-overlay rift-modal');
    overlay.id = 'riftPortalModal';
    overlay.innerHTML = `
      <div class="hud-panel modal-card rift-modal-card">
        <button class="modal-close" aria-label="Close">✕</button>
        <div class="modal-header">
          <h2 class="modal-title rift-modal-title">THE ETERNAL RIFT</h2>
          <p class="modal-subtitle">Defend the Holy Fountain across ${catalog.maxWaves} waves</p>
        </div>
        <div class="rift-pill-row">
          <div class="rift-pill">${icon('hammer')}<span>Spend <b>Rift Points</b> on turrets &amp; wards</span></div>
          <div class="rift-pill">${icon('essence')}<span>Bank <b>Essence</b> every ${catalog.checkpointEvery} waves</span></div>
          <div class="rift-pill">${icon('skull')}<span>Fountain falls = banked loot lost</span></div>
        </div>
        ${party ? '' : `<div class="rift-mode-pick">${modeIds.map(id => `<button type="button" class="gui-scale-preset rift-mode${id === riftModePick ? ' active' : ''}" data-mode="${id}"><b>${modes[id].name}</b><span>${modeHint(modes[id])}</span></button>`).join('')}</div>`}
        ${party ? `<div class="rift-party-note">${icon('crown')} Party inside (Wave ${Math.max(1, party.wave)}). Entering joins them.</div>`
          : info.inParty ? `<div class="rift-party-note">${icon('crown')} Your party shares one rift.</div>` : ''}
        <div class="portal-actions">
          <button class="btn-primary btn-enter-portal rift-enter">${icon('whirl')} ${party ? 'JOIN PARTY' : 'ENTER THE RIFT'}</button>
          ${info.inParty && !party ? `<button class="btn-primary btn-enter-portal btn-enter-with-party rift-enter-party">ENTER &amp; SUMMON PARTY</button>` : ''}
        </div>
      </div>`;
    overlay.querySelector('.modal-close').addEventListener('click', () => overlay.remove());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
    overlay.querySelectorAll('.rift-mode').forEach(btn => btn.addEventListener('click', () => {
      riftModePick = btn.dataset.mode;
      try { localStorage.setItem('slop_rift_mode', riftModePick); } catch (_) {}
      overlay.querySelectorAll('.rift-mode').forEach(b => b.classList.toggle('active', b === btn));
    }));
    overlay.querySelector('.rift-enter').addEventListener('click', () => { ctx.socket.emit('enter_rift', { mode: riftModePick }); overlay.remove(); });
    const withParty = overlay.querySelector('.rift-enter-party');
    if (withParty) withParty.addEventListener('click', () => { ctx.socket.emit('enter_rift', { mode: riftModePick, inviteParty: true }); overlay.remove(); });
    document.body.appendChild(overlay);
  }

  function closeModal(id) {
    const old = document.getElementById(id);
    if (old) old.remove();
  }

  // ---------------------------------------------------------------- James the Gatekeeper
  let jamesSelectedId = null;

  function countItem(p, id) {
    const items = (p && p.inventory && p.inventory.items) || [];
    return items.reduce((n, it) => n + (it && it.id === id ? (it.count || 1) : 0), 0);
  }

  function equippedForSlot(p, slot) {
    const eq = p && p.equipment;
    if (!eq || !slot) return null;
    return eq[slot] || null;
  }

  function statChipsHtml(it) {
    const chips = [];
    if (it.bonusDmg) chips.push(`<span><b>+${Math.round(it.bonusDmg)}</b> ATK</span>`);
    if (it.bonusDef) chips.push(`<span><b>+${Math.round(it.bonusDef)}</b> DEF</span>`);
    if (it.bonusHp) chips.push(`<span><b>+${Math.round(it.bonusHp)}</b> HP</span>`);
    if (it.bonusMp) chips.push(`<span><b>+${Math.round(it.bonusMp)}</b> MP</span>`);
    if (it.bonusAttackSpeed) chips.push(`<span><b>+${Math.round(it.bonusAttackSpeed * 100)}%</b> ASPD</span>`);
    if (it.bonusSpeed) chips.push(`<span><b>+${Number(it.bonusSpeed).toFixed(2)}</b> SPD</span>`);
    if (it.bonusSwipe) chips.push(`<span><b>+${Math.round(it.bonusSwipe)}%</b> Cleave</span>`);
    if (!chips.length) return '';
    return `<div class="james-stats">${chips.join('')}</div>`;
  }

  function renderForge(overlay) {
    const p = ctx.getPlayer();
    const recipes = (catalog.recipes || []).filter(r => r && r.item);
    const essence = countItem(p, ESSENCE_ID);
    const fragments = countItem(p, 'spirit_fragment');
    const gold = (p && p.gold) || 0;
    const playerCls = p && p.heroClass ? String(p.heroClass).toLowerCase() : '';

    if (!jamesSelectedId || !recipes.some(r => r.itemId === jamesSelectedId)) {
      const own = recipes.find(r => r.item.cls && r.item.cls.toLowerCase() === playerCls);
      jamesSelectedId = (own || recipes[0] || {}).itemId || null;
    }

    const listEl = overlay.querySelector('.james-list');
    const detailEl = overlay.querySelector('.james-detail');
    const footEl = overlay.querySelector('.james-foot');

    footEl.innerHTML = `
      <span>${icon('essence')} <b>${fmt(essence)}</b> Essence</span>
      <span>${icon('coin')} <b>${fmt(gold)}</b> Gold</span>
      <span>${icon('fragment')} <b>${fmt(fragments)}</b> Fragments</span>`;

    listEl.innerHTML = '';
    for (const r of recipes) {
      const it = r.item;
      const clsLabel = it.cls ? it.cls.charAt(0).toUpperCase() + it.cls.slice(1) : 'Any';
      const ok = essence >= r.essence && gold >= r.gold && fragments >= (r.fragments || 0);
      const selected = r.itemId === jamesSelectedId;
      const row = el('button', `james-row${selected ? ' is-selected' : ''}${ok ? ' is-ready' : ''}`, `
        <span class="james-row-ico">${window.PixelIcons ? window.PixelIcons.html(window.PixelIcons.item(it)) : ''}</span>
        <span class="james-row-text">
          <span class="james-row-name">${esc(it.name)}</span>
          <span class="james-row-sub">${esc(it.slot || 'gear')} · ${esc(clsLabel)}</span>
        </span>
        ${ok ? '<span class="james-ready-dot" title="Ready to forge"></span>' : ''}`);
      row.type = 'button';
      row.addEventListener('click', () => {
        jamesSelectedId = r.itemId;
        renderForge(overlay);
        if (window.soundEngine && window.soundEngine.playTargetLock) window.soundEngine.playTargetLock();
      });
      if (window.GameTooltip && window.GameTooltip.item) {
        window.GameTooltip.item(row, it, { compare: equippedForSlot(p, it.slot), hint: 'Hold Shift to compare' });
      }
      listEl.appendChild(row);
    }

    const active = recipes.find(r => r.itemId === jamesSelectedId);
    if (!active) {
      detailEl.innerHTML = '<div class="james-empty">No recipes available.</div>';
      return;
    }
    const it = active.item;
    const clsLabel = it.cls ? it.cls.charAt(0).toUpperCase() + it.cls.slice(1) : 'Any Class';
    const ok = essence >= active.essence && gold >= active.gold && fragments >= (active.fragments || 0);
    const costRow = (have, need, label, iconName) => `
      <div class="james-req ${have >= need ? 'is-met' : 'is-short'}">
        <span class="james-req-left">${icon(iconName)} ${label}</span>
        <b>${fmt(have)} / ${fmt(need)}</b>
      </div>`;

    detailEl.innerHTML = `
      <div class="james-hero">
        <div class="james-hero-ico">${window.PixelIcons ? window.PixelIcons.html(window.PixelIcons.item(it)) : ''}</div>
        <div class="james-hero-meta">
          <div class="james-hero-name">${esc(it.name)}</div>
          <div class="james-hero-sub">Legendary · ${esc(it.slot || 'gear')} · ${esc(clsLabel)}</div>
        </div>
      </div>
      ${statChipsHtml(it)}
      ${it.desc ? `<p class="james-desc">${esc(it.desc)}</p>` : ''}
      <div class="james-reqs">
        <div class="james-reqs-title">REQUIRED MATERIALS</div>
        ${costRow(essence, active.essence, 'Rift Essence', 'essence')}
        ${costRow(gold, active.gold, 'Gold', 'coin')}
        ${active.fragments ? costRow(fragments, active.fragments, 'Spirit Fragments', 'fragment') : ''}
      </div>
      <button type="button" class="btn-primary james-forge-btn" data-item="${esc(active.itemId)}" ${ok ? '' : 'disabled'}>${ok ? 'FORGE ITEM' : 'NOT ENOUGH MATERIALS'}</button>`;

    const heroIcon = detailEl.querySelector('.james-hero-ico');
    if (heroIcon && window.GameTooltip && window.GameTooltip.item) {
      window.GameTooltip.item(heroIcon, it, { compare: equippedForSlot(p, it.slot), hint: 'Hold Shift to compare with equipped' });
    }
  }

  function openForge() {
    closeModal('jamesForgeModal');
    const overlay = el('div', 'modal-overlay rift-modal');
    overlay.id = 'jamesForgeModal';
    overlay.innerHTML = `
      <div class="hud-panel modal-card james-modal-card">
        <button class="modal-close" aria-label="Close">✕</button>
        <div class="modal-header james-header">
          <h2 class="modal-title rift-modal-title">JAMES THE GATEKEEPER</h2>
          <p class="modal-subtitle">Rift Forge · Legendary Gear</p>
        </div>
        <div class="james-body">
          <div class="james-list"></div>
          <div class="james-detail"></div>
        </div>
        <div class="james-foot"></div>
      </div>`;
    const close = () => {
      if (window.GameTooltip && window.GameTooltip.hide) window.GameTooltip.hide();
      window.removeEventListener('keydown', onKey, true);
      overlay.remove();
    };
    const onKey = (e) => {
      if (!document.body.contains(overlay)) { window.removeEventListener('keydown', onKey, true); return; }
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
    };
    window.addEventListener('keydown', onKey, true);
    overlay.querySelector('.modal-close').addEventListener('click', close);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) return close();
      const btn = e.target.closest('.james-forge-btn');
      if (btn && !btn.disabled) {
        btn.disabled = true;
        ctx.socket.emit('james_forge', { itemId: btn.dataset.item });
      }
    });
    document.body.appendChild(overlay);
    renderForge(overlay);
  }

  // ---------------------------------------------------------------- placement
  function placementValid(kind, x, y) {
    const p = ctx.getPlayer();
    if (!p) return false;
    if (Math.hypot(x - p.x, y - p.y) > (catalog.buildReach || 7)) return false;
    const def = catalog.structures[kind];
    if (Math.hypot(x - 20, y - 20) < 1.4 + def.radius + 0.8) return false;
    for (const s of (state && state.structures) || []) {
      const sd = catalog.structures[s.kind];
      if (Math.hypot(s.x - x, s.y - y) < (sd ? sd.radius : 0.6) + def.radius + 0.1) return false;
    }
    const map = ctx.getState().map;
    const row = map && map.tiles[Math.floor(y)];
    const tile = row && row[Math.floor(x)];
    return tile !== undefined && tile !== 7 && tile !== 8;
  }

  function handleClick(worldPos, button) {
    if (!inRift || !placing) return false;
    if (button === 2) {
      placing = null;
      renderBuildBar();
      return true;
    }
    ctx.socket.emit('rift_build', { kind: placing, x: worldPos.x, y: worldPos.y });
    placing = null;
    renderBuildBar();
    return true;
  }

  function drawOverlay(c2d, R) {
    if (!inRift || !placing || !mouseWorld) return;
    const p = ctx.getPlayer();
    const def = catalog.structures[placing];
    if (!p || !def) return;
    const ok = placementValid(placing, mouseWorld.x, mouseWorld.y);
    c2d.save();
    c2d.setLineDash([6, 6]);
    c2d.lineWidth = 2;
    c2d.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    R.spGroundPath(c2d, p.x, p.y, catalog.buildReach || 7);
    c2d.stroke();
    if (def.range) {
      c2d.strokeStyle = ok ? 'rgba(125, 211, 252, 0.7)' : 'rgba(248, 113, 113, 0.7)';
      R.spGroundPath(c2d, mouseWorld.x, mouseWorld.y, def.range);
      c2d.stroke();
    }
    c2d.setLineDash([]);
    c2d.globalAlpha = 0.6;
    if (!ok) c2d.filter = 'sepia(1) saturate(6) hue-rotate(-50deg)';
    const screen = Isometric.worldToScreen(mouseWorld.x, mouseWorld.y, 0, R.camera, R.viewW, R.viewH);
    R.drawRiftProp(c2d, { type: STRUCT_TYPES[placing], x: mouseWorld.x, y: mouseWorld.y, ghost: true }, screen, R.camera.zoom);
    c2d.restore();
  }

  // ---------------------------------------------------------------- zone changes
  function onZoneChange(data) {
    const nowRift = !!(data && data.rift && data.map && data.map.isRift);
    if (!nowRift) {
      inRift = false;
      state = null;
      placing = null;
      hud.style.display = 'none';
      buildBar.style.display = 'none';
      closeChoice();
      return;
    }
    inRift = true;
    hud.style.display = 'block';
    buildBar.style.display = 'flex';
    // put dragged panels back where the player left them (needs them on screen to measure)
    for (const p of [hud, buildBar]) if (p._restore) { p._restore(); p._restore = null; }
  }

  function init(c) {
    ctx = c;
    document.body.appendChild(hud);
    document.body.appendChild(buildBar);
    document.body.appendChild(banner);
    const s = c.socket;

    s.on('rift_state', (data) => {
      if (!inRift) return;
      const prevPhase = state && state.phase;
      state = data;
      renderHud();
      renderBuildBar();
      syncObstacles();
      if (prevPhase === 'choice' && data.phase !== 'choice') closeChoice();
    });
    s.on('rift_wave', (d) => {
      const sub = `Lv. ${d.level} · ${d.count} monsters${d.boss ? ' · THE ETERNAL DEVOURER APPROACHES' : d.elite ? ' · a Rift Warden leads them' : ''}`;
      showBanner(d.boss ? `FINAL WAVE ${d.wave}` : `WAVE ${d.wave}`, sub, d.boss ? 'is-boss' : d.elite ? 'is-elite' : '');
      if (window.soundEngine && window.soundEngine.playSkillWhoosh) window.soundEngine.playSkillWhoosh();
    });
    s.on('rift_wave_cleared', (d) => {
      const extra = d.reward ? ` · banked +${d.reward.essence} essence, +${fmt(d.reward.gold)} gold` : '';
      showBanner(`WAVE ${d.wave} CLEARED`, `+${d.bonus} RP to everyone${extra}`, 'is-clear');
      if (window.soundEngine && window.soundEngine.playCoin) window.soundEngine.playCoin();
    });
    s.on('rift_checkpoint', openChoice);
    s.on('rift_result', showResult);
    s.on('open_rift_portal_modal', openPortal);
    s.on('james_forge_result', () => {
      // player_updated arrives first; redraw the forge with the new wallet
      const overlay = document.getElementById('jamesForgeModal');
      if (overlay) setTimeout(() => renderForge(overlay), 0);
      if (window.soundEngine && window.soundEngine.playLevelUp) window.soundEngine.playLevelUp();
    });

    c.canvas.addEventListener('mousemove', (e) => {
      if (!inRift || !placing) return;
      const rect = c.canvas.getBoundingClientRect();
      mouseWorld = Isometric.screenToWorld(e.clientX - rect.left, e.clientY - rect.top, c.renderer.camera, c.renderer.viewW, c.renderer.viewH);
    });
    window.addEventListener('keydown', (e) => {
      if (placing && e.key === 'Escape') {
        e.stopPropagation();
        placing = null;
        renderBuildBar();
      }
    }, true);
  }

  window.RiftUI = {
    init,
    setCatalog: (cat) => { if (cat) catalog = cat; },
    onZoneChange,
    active: () => inRift,
    handleClick,
    drawOverlay,
    openPortal,
    openForge,
    confirmLeave
  };
})();
