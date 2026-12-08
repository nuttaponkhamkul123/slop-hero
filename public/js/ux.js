// Slop Hero UX layer.
//  - one feedback vocabulary: minor / good / great / bad -> toast + sound (+ world fx)
//  - one confirmation dialog for destructive actions
//  - hub rails that turn the pile of separate modals into Character / Forge wings
//  - a two-key ping wheel for party play
//  - accessibility preferences (reduced motion, colour-blind friendly markers)
(function () {
  'use strict';

  const LS_MOTION = 'slop_reduced_motion';
  const LS_COLOR = 'slop_colorbind';
  const LS_HUB = 'slop_hub_last';

  const readLS = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const writeLS = (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* storage can be blocked */ } };

  // ------------------------------------------------------------------ accessibility
  function applyAccessibility() {
    const osReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const savedMotion = readLS(LS_MOTION);
    const motion = savedMotion === null ? !!osReduced : savedMotion === '1';
    const color = readLS(LS_COLOR) === '1';
    document.body.classList.toggle('reduce-motion', motion);
    document.body.classList.toggle('cb-friendly', color);
    document.querySelectorAll('[data-a11y-motion]').forEach((b) => {
      b.classList.toggle('active', (b.dataset.a11yMotion === 'on') === motion);
    });
    document.querySelectorAll('[data-a11y-color]').forEach((b) => {
      b.classList.toggle('active', (b.dataset.a11yColor === 'on') === color);
    });
    window.UX = window.UX || {};
    window.UX.reducedMotion = motion;
    window.UX.colourBlind = color;
  }

  document.addEventListener('click', (e) => {
    const motionBtn = e.target.closest('[data-a11y-motion]');
    if (motionBtn) {
      writeLS(LS_MOTION, motionBtn.dataset.a11yMotion === 'on' ? '1' : '0');
      applyAccessibility();
      return;
    }
    const colorBtn = e.target.closest('[data-a11y-color]');
    if (colorBtn) {
      writeLS(LS_COLOR, colorBtn.dataset.a11yColor === 'on' ? '1' : '0');
      applyAccessibility();
    }
  });

  // ------------------------------------------------------------------ toasts
  // Four tiers only, so the loudness of an event always matches its importance.
  const TIERS = {
    minor: { color: '#94b0c2', sound: 'playCoin', life: 1400 },
    good: { color: '#a7f070', sound: 'playCoin', life: 1700 },
    great: { color: '#ffcd75', sound: 'playLevelUp', life: 2300 },
    bad: { color: '#ef7d57', sound: 'playUpgradeFail', life: 2200 }
  };

  function toast(text, tierName, opts) {
    const host = document.getElementById('fxToastStack');
    if (!host || !text) return;
    const tier = TIERS[tierName] || TIERS.minor;
    const el = document.createElement('div');
    el.className = `fx-toast tier-${tierName || 'minor'}`;
    el.style.setProperty('--tier', (opts && opts.color) || tier.color);
    const bar = document.createElement('span');
    bar.className = 'fx-toast-bar';
    const label = document.createElement('span');
    label.className = 'fx-toast-text';
    label.textContent = text;
    el.appendChild(bar);
    el.appendChild(label);
    host.appendChild(el);
    while (host.children.length > 4) host.removeChild(host.firstChild);
    requestAnimationFrame(() => el.classList.add('in'));
    const life = (opts && opts.life) || tier.life;
    setTimeout(() => {
      el.classList.remove('in');
      setTimeout(() => el.remove(), 260);
    }, life);
    return el;
  }

  function playTierSound(tierName) {
    const tier = TIERS[tierName];
    if (!tier || !tier.sound) return;
    const se = window.soundEngine;
    if (se && typeof se[tier.sound] === 'function') {
      try { se[tier.sound](); } catch (_) { /* audio may not be unlocked yet */ }
    }
  }

  window.UXFeedback = {
    toast,
    // The single entry point for meaningful events in the game.
    play(tierName, text, opts) {
      if (!(opts && opts.silent)) playTierSound(tierName);
      if (text) toast(text, tierName, opts);
    }
  };

  // ------------------------------------------------------------------ confirmation
  const confirmModal = document.getElementById('confirmModal');
  const confirmTitle = document.getElementById('confirmTitle');
  const confirmBody = document.getElementById('confirmBody');
  const confirmOk = document.getElementById('confirmOk');
  const confirmCancel = document.getElementById('confirmCancel');
  let confirmResolve = null;

  function closeConfirm(result) {
    if (!confirmModal || !confirmResolve) return;
    confirmModal.style.display = 'none';
    const resolve = confirmResolve;
    confirmResolve = null;
    resolve(result);
  }

  function confirmAction(opts) {
    const o = opts || {};
    if (!confirmModal) return Promise.resolve(window.confirm ? window.confirm(o.body || 'Are you sure?') : true);
    if (confirmResolve) closeConfirm(false);
    if (confirmTitle) confirmTitle.textContent = o.title || 'ARE YOU SURE?';
    if (confirmBody) confirmBody.textContent = o.body || '';
    if (confirmOk) confirmOk.textContent = o.confirmLabel || 'CONFIRM';
    if (confirmCancel) confirmCancel.textContent = o.cancelLabel || 'CANCEL';
    confirmModal.classList.toggle('danger', o.danger !== false);
    confirmModal.style.display = 'flex';
    return new Promise((resolve) => { confirmResolve = resolve; });
  }

  if (confirmOk) confirmOk.addEventListener('click', () => closeConfirm(true));
  if (confirmCancel) confirmCancel.addEventListener('click', () => closeConfirm(false));
  if (confirmModal) {
    confirmModal.addEventListener('click', (e) => { if (e.target === confirmModal) closeConfirm(false); });
  }
  window.addEventListener('keydown', (e) => {
    if (!confirmModal || confirmModal.style.display === 'none') return;
    if (e.key === 'Escape') { e.preventDefault(); closeConfirm(false); }
    else if (e.key === 'Enter') { e.preventDefault(); closeConfirm(true); }
  }, true);

  window.UXConfirm = confirmAction;

  // ------------------------------------------------------------------ hub rails
  // The seven separate windows stay exactly as they are, but each gains a wing rail
  // so character work and forge work feel like two places instead of seven dialogs.
  const HUBS = [
    {
      id: 'character',
      label: 'CHARACTER',
      modals: {
        statsModal: { pane: 'overview', label: 'OVERVIEW', icon: 'stats' },
        inventoryModal: { pane: 'bag', label: 'BAG', icon: 'bag' },
        skillTreeModal: { pane: 'passives', label: 'PASSIVES', icon: 'tree' },
        effectsModal: { pane: 'looks', label: 'LOOKS', icon: 'star' },
        attrModal: { pane: 'attrs', label: 'ATTRS', icon: 'gem' }
      }
    },
    {
      id: 'forge',
      label: 'FORGE',
      modals: {
        craftingModal: { pane: 'craft', label: 'CRAFT', icon: 'hammer' },
        enchanterModal: { pane: 'runes', label: 'RUNES', icon: 'scroll' },
        reforgeModal: { pane: 'reforge', label: 'REFORGE', icon: 'hammer' }
      }
    },
    {
      id: 'fellowship',
      label: 'FELLOWSHIP',
      modals: {
        partyModal: { pane: 'party', label: 'PARTY', icon: 'shield' }
      }
    }
  ];

  const paneByPane = {};
  const railByModal = {};

  function lastPaneFor(hubId) {
    const raw = readLS(LS_HUB);
    if (!raw) return null;
    try {
      const saved = JSON.parse(raw);
      return saved && saved[hubId] ? saved[hubId] : null;
    } catch (_) { return null; }
  }

  function rememberPane(hubId, paneId) {
    let saved = {};
    try { saved = JSON.parse(readLS(LS_HUB) || '{}') || {}; } catch (_) { saved = {}; }
    saved[hubId] = paneId;
    writeLS(LS_HUB, JSON.stringify(saved));
  }

  function modalVisible(id) {
    const el = document.getElementById(id);
    if (!el) return false;
    if (el.style.display === 'none') return false;
    if (el.style.display === 'flex' || el.style.display === 'block') return true;
    return getComputedStyle(el).display !== 'none';
  }

  function syncRails() {
    for (const modalId of Object.keys(railByModal)) {
      const rail = railByModal[modalId];
      if (!rail) continue;
      const open = modalVisible(modalId);
      if (open) {
        const pane = rail.querySelector(`[data-hub-modal="${modalId}"]`);
        if (pane) pane.classList.add('active');
      }
    }
  }

  function openPane(modalId, hubId, paneId) {
    rememberPane(hubId, paneId);
    const api = window.GameUI;
    if (api && typeof api.openModal === 'function') {
      api.openModal(modalId);
    }
  }

  function buildRail(hub) {
    const modalIds = Object.keys(hub.modals);
    for (const modalId of modalIds) {
      const overlay = document.getElementById(modalId);
      if (!overlay) continue;
      const rail = document.createElement('nav');
      rail.className = 'hub-rail';
      rail.setAttribute('aria-label', `${hub.label} navigation`);
      const head = document.createElement('div');
      head.className = 'hub-rail-title';
      head.textContent = hub.label;
      rail.appendChild(head);
      for (const otherId of modalIds) {
        const info = hub.modals[otherId];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hub-rail-btn';
        btn.dataset.hubModal = otherId;
        btn.dataset.hubId = hub.id;
        btn.dataset.pane = info.pane;
        const icon = document.createElement('span');
        icon.className = 'hub-rail-icon';
        icon.dataset.pxi = info.icon;
        const label = document.createElement('span');
        label.textContent = info.label;
        btn.appendChild(icon);
        btn.appendChild(label);
        if (otherId === modalId) btn.classList.add('active');
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          openPane(otherId, hub.id, info.pane);
        });
        rail.appendChild(btn);
        paneByPane[`${hub.id}:${info.pane}`] = { modalId, hubId: hub.id, pane: info.pane };
      }
      overlay.appendChild(rail);
      railByModal[modalId] = rail;
      // Keep the highlighted tab in step when the window is opened by a hotkey
      try {
        new MutationObserver(syncRails).observe(overlay, { attributes: true, attributeFilter: ['style'] });
      } catch (_) { /* MutationObserver missing: rails still work */ }
    }
  }

  function initHubs() {
    HUBS.forEach(buildRail);
    syncRails();
  }

  window.UXHubs = {
    init: initHubs,
    // Reopen the wing where you left off (or close it if already open)
    openLast(hubId) {
      const id = hubId || 'character';
      const hub = HUBS.find((h) => h.id === id);
      if (hub) {
        for (const modalId of Object.keys(hub.modals)) {
          if (modalVisible(modalId)) {
            const el = document.getElementById(modalId);
            if (el) el.style.display = 'none';
            return true;
          }
        }
      }
      const pane = lastPaneFor(id);
      if (!pane) return false;
      const target = paneByPane[`${id}:${pane}`];
      if (!target) return false;
      openPane(target.modalId, target.hubId, target.pane);
      return true;
    },
    lastPane: lastPaneFor
  };

  // ------------------------------------------------------------------ ping wheel
  const wheel = document.getElementById('pingWheel');
  let wheelOpen = false;

  function setWheel(open) {
    if (!wheel) return;
    wheelOpen = open;
    wheel.style.display = open ? 'grid' : 'none';
    wheel.classList.toggle('open', open);
    if (open) {
      const first = wheel.querySelector('.ping-btn');
      if (first) first.focus({ preventScroll: true });
    }
  }

  function sendPing(kind) {
    setWheel(false);
    window.dispatchEvent(new CustomEvent('ux:ping', { detail: { kind } }));
  }

  function initPingWheel() {
    if (!wheel) return;
    const fab = document.getElementById('btnPingWheel');
    if (fab) fab.addEventListener('click', () => setWheel(!wheelOpen));
    wheel.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ping]');
      if (btn) { e.stopPropagation(); sendPing(btn.dataset.ping); }
    });
    window.addEventListener('keydown', (e) => {
      const typing = document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA');
      if (typing) return;
      if (!wheelOpen && (e.code === 'KeyX' || e.key.toLowerCase() === 'x')) {
        const dialogOpen = Array.from(document.querySelectorAll('.modal-overlay'))
          .some((el) => el.id !== 'joinModal' && getComputedStyle(el).display !== 'none');
        if (dialogOpen) return;
        e.preventDefault();
        e.stopPropagation();
        setWheel(true);
        return;
      }
      if (!wheelOpen) return;
      const map = { Digit1: 'help', Digit2: 'moving', Digit3: 'danger', Digit4: 'thanks' };
      if (map[e.code]) {
        e.preventDefault();
        e.stopPropagation();
        sendPing(map[e.code]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setWheel(false);
      }
    }, true);
  }

  window.UXPing = { open: () => setWheel(true), close: () => setWheel(false), isOpen: () => wheelOpen };

  // ------------------------------------------------------------------ boot
  applyAccessibility();
  initHubs();
  initPingWheel();
  // The rails are built before game.js defines its modal API; clicks happen later, so that is fine.
  window.addEventListener('resize', () => syncRails());
})();
