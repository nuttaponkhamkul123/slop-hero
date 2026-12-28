// Slop Hero - Universal 60 FPS WebGL2 + Off-Thread ImageBitmap Blender 3D VFX Engine
// Renders ALL 25 SP cards, ALL 45 base class skills, and ALL weapon abilities using
// 36 lightweight 1920x1008 WebP 60-frame HDR-bloomed Blender atlases (2,160 frames),
// decoded 100% off the main thread via createImageBitmap() and batched on WebGL2 GPU!
(function () {
  'use strict';
  if (!window.IsometricRenderer) return;

  const VFX_VERSION = '4';
  const ATLAS_W = 1920;
  const ATLAS_H = 1008;
  const FRAME_W = 192;
  const FRAME_H = 168;
  const GRID_COLS = 10;
  const GRID_ROWS = 6;
  const NUM_FRAMES = 60;
  const ANCHOR_X = 96;
  const ANCHOR_Y = 114;
  // Scale factor adjusted for 192x168 frames (256/192 * 0.64 = 0.8533) so world sizes match identically
  const BASE_SCALE = 0.8533;
  const CELL_U = 1 / GRID_COLS;
  const CELL_V = 1 / GRID_ROWS;
  // Half-texel UV inset prevents bleeding between adjacent atlas cells under linear GPU filtering
  const PAD_U = 0.75 / ATLAS_W;
  const PAD_V = 0.75 / ATLAS_H;

  const ATLAS_FAMILIES = {
    eclipse: ['er_total_eclipse', 'er_crimson_bloom', 'er_black_sun', 'er_harvest_vortex', 'er_crimson_rift', 'er_reaper_scythe'],
    fire:    ['fire_slash', 'fire_meteor', 'fire_nova', 'fire_phoenix', 'fire_pillar'],
    ice:     ['ice_nova', 'ice_comet', 'ice_slash', 'ice_prison', 'ice_lance'],
    storm:   ['storm_bolt', 'storm_nova', 'storm_slash', 'storm_dive', 'storm_vortex'],
    holy:    ['holy_smite', 'holy_sanctuary', 'holy_slash', 'holy_chrono', 'holy_burst'],
    void:    ['void_singularity', 'void_slash', 'void_rift', 'void_blossom', 'void_beam'],
    earth:   ['earth_shatter', 'earth_venom_nova', 'earth_grave_burst', 'earth_rune_seal', 'earth_slash']
  };

  // Normalized 0..1 RGB tuples for WebGL2 shader + CSS strings for Canvas2D fallback
  const FAMILY_GLOW = {
    eclipse: { core: [1.0, 0.77, 0.36], mid: [0.88, 0.11, 0.34], coreCss: '255, 196, 92', midCss: '225, 28, 86',  outerCss: '92, 12, 148', line: '#fb2c6e', tip: '#fff5d6' },
    fire:    { core: [1.0, 0.84, 0.38], mid: [0.98, 0.38, 0.07], coreCss: '255, 214, 96', midCss: '249, 98, 18',  outerCss: '148, 20, 8',  line: '#f97316', tip: '#fff7d6' },
    ice:     { core: [0.84, 0.97, 1.0], mid: [0.13, 0.77, 1.0],  coreCss: '214, 248, 255',midCss: '34, 196, 255', outerCss: '14, 72, 184', line: '#38bdf8', tip: '#f0fdff' },
    storm:   { core: [1.0, 0.95, 0.56], mid: [0.24, 0.71, 1.0],  coreCss: '255, 242, 142',midCss: '62, 182, 255', outerCss: '30, 56, 178', line: '#facc15', tip: '#fffde6' },
    holy:    { core: [1.0, 0.97, 0.75], mid: [0.98, 0.76, 0.16], coreCss: '255, 248, 192',midCss: '250, 194, 42', outerCss: '166, 86, 12', line: '#fde047', tip: '#fffef0' },
    void:    { core: [0.95, 0.71, 1.0], mid: [0.66, 0.16, 1.0],  coreCss: '242, 182, 255',midCss: '168, 42, 255', outerCss: '64, 12, 146', line: '#c084fc', tip: '#faf0ff' },
    earth:   { core: [0.89, 1.0, 0.52], mid: [0.20, 0.83, 0.40], coreCss: '226, 255, 134',midCss: '52, 211, 102', outerCss: '24, 108, 42', line: '#4ade80', tip: '#f4ffe0' },
    amber:   { core: [1.0, 0.85, 0.46], mid: [0.92, 0.49, 0.09], coreCss: '255, 216, 118',midCss: '234, 126, 24', outerCss: '112, 46, 12', line: '#f59e0b', tip: '#fff8db' },
    jade:    { core: [0.74, 1.0, 0.88], mid: [0.08, 0.85, 0.58], coreCss: '188, 255, 224',midCss: '20, 218, 148', outerCss: '10, 88, 72',  line: '#34d399', tip: '#ecfdf5' }
  };

  const CARD_FAMILY = {
    sp_eclipse_reaper: 'eclipse',
    sp_pyromancer:     'fire',
    sp_berserker:      'fire',
    sp_reaver:         'fire',
    sp_warchief:       'fire',
    sp_phoenix_oath:   'fire',
    sp_cryo_sage:      'ice',
    sp_frost_templar:  'ice',
    sp_frost_shade:    'ice',
    sp_tempest:        'storm',
    sp_storm_herald:   'storm',
    sp_dragoon:        'storm',
    sp_blade_dancer:   'storm',
    sp_crusader:       'holy',
    sp_sentinel:       'holy',
    sp_bannerman:      'holy',
    sp_chronomancer:   'holy',
    sp_void_archon:    'void',
    sp_dread_lord:     'void',
    sp_nightblade:     'void',
    sp_duskblade:      'void',
    sp_venom_lord:     'earth',
    sp_gravelord:      'earth',
    sp_runeknight:     'earth',
    sp_titan:          'earth'
  };

  const CLASS_DEFAULT_FAMILIES = {
    warrior: ['fire', 'earth', 'storm'],
    mage:    ['fire', 'ice', 'storm'],
    rogue:   ['void', 'earth', 'eclipse']
  };

  const ELEMENT_TO_FAMILY = {
    fire: 'fire',
    ice: 'ice',
    lightning: 'storm',
    holy: 'holy',
    dark: 'void',
    earth: 'earth',
    neutral: 'storm'
  };

  const ATLAS_TO_FAMILY = Object.create(null);
  Object.keys(ATLAS_FAMILIES).forEach(fam => {
    ATLAS_FAMILIES[fam].forEach(name => { ATLAS_TO_FAMILY[name] = fam; });
  });

  // Shared WebGL2 GPU layer (initialized lazily on first frame if supported)
  let sharedGlLayer = null;
  function getGlLayer() {
    if (sharedGlLayer === null) {
      sharedGlLayer = (typeof window !== 'undefined' && window.WebGLVfxLayer)
        ? new window.WebGLVfxLayer(16)
        : { available: false };
    }
    return sharedGlLayer.available && !sharedGlLayer.contextLost ? sharedGlLayer : null;
  }

  // Off-thread decoded atlas cache (ImageBitmap preferred -> zero main-thread decode stutter!)
  const sheets = Object.create(null);
  const preloadedFamilies = new Set();
  const MAX_BITMAP_CACHE = 20;
  let accessSeq = 0;

  function evictOldBitmapsIfNeeded() {
    const keys = Object.keys(sheets);
    let readyCount = 0;
    for (let i = 0; i < keys.length; i++) if (sheets[keys[i]].ready) readyCount++;
    if (readyCount <= MAX_BITMAP_CACHE) return;
    let oldestKey = null, oldestTick = Infinity;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i], e = sheets[k];
      if (e.ready && e.lastUsed < oldestTick) { oldestTick = e.lastUsed; oldestKey = k; }
    }
    if (oldestKey) {
      const old = sheets[oldestKey];
      if (old.bitmap && typeof old.bitmap.close === 'function') {
        try { old.bitmap.close(); } catch (_) {}
      }
      delete sheets[oldestKey];
    }
  }

  function loadAtlas(name) {
    if (!name || !ATLAS_TO_FAMILY[name]) return null;
    if (sheets[name]) {
      sheets[name].lastUsed = ++accessSeq;
      return sheets[name];
    }
    const entry = { bitmap: null, img: null, ready: false, failed: false, lastUsed: ++accessSeq };
    sheets[name] = entry;
    const url = 'assets/vfx/' + name + '.webp?v=' + VFX_VERSION;

    // Preferred zero-stall path: fetch Blob -> createImageBitmap() decodes off the main thread!
    if (typeof fetch === 'function' && typeof createImageBitmap === 'function') {
      fetch(url)
        .then(res => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.blob();
        })
        .then(blob => createImageBitmap(blob))
        .then(bmp => {
          entry.bitmap = bmp;
          entry.ready = true;
          entry.lastUsed = ++accessSeq;
          evictOldBitmapsIfNeeded();
        })
        .catch(() => {
          // Fallback to standard Image element if fetch/createImageBitmap fails
          loadViaImage(entry, url);
        });
    } else {
      loadViaImage(entry, url);
    }

    // Warm sibling atlases in the same family so the player's Q/E/R/Shift are already decoded
    const fam = ATLAS_TO_FAMILY[name];
    if (fam && !preloadedFamilies.has(fam)) {
      preloadedFamilies.add(fam);
      ATLAS_FAMILIES[fam].forEach(n => { if (n !== name) loadAtlas(n); });
    }
    return entry;
  }

  function loadViaImage(entry, url) {
    if (typeof Image === 'undefined') { entry.failed = true; return; }
    const img = new Image();
    img.decoding = 'async';
    img.onload = function () {
      if (typeof createImageBitmap === 'function') {
        createImageBitmap(img).then(bmp => {
          entry.bitmap = bmp;
          entry.ready = true;
          entry.lastUsed = ++accessSeq;
        }).catch(() => {
          entry.img = img;
          entry.ready = true;
        });
      } else {
        entry.img = img;
        entry.ready = true;
      }
    };
    img.onerror = function () { entry.failed = true; };
    img.src = url;
    entry.img = img;
  }

  function preloadFamily(fam) {
    if (!fam || !ATLAS_FAMILIES[fam] || preloadedFamilies.has(fam)) return;
    preloadedFamilies.add(fam);
    ATLAS_FAMILIES[fam].forEach(loadAtlas);
  }

  // Context-aware warming: ONLY preloads the active player's current SP card or class family!
  // Zero 500 MB background decode storm!
  let lastWarmedKey = '';
  function warmForPlayer(player) {
    if (!player) return;
    const spId = (player.spCard && player.spCard.id) || player.spCardId || '';
    const cls = (player.heroClass || player.className || '').toLowerCase();
    const key = spId + '|' + cls;
    if (key === lastWarmedKey) return;
    lastWarmedKey = key;
    if (spId && CARD_FAMILY[spId]) {
      preloadFamily(CARD_FAMILY[spId]);
    } else if (cls && CLASS_DEFAULT_FAMILIES[cls]) {
      preloadFamily(CLASS_DEFAULT_FAMILIES[cls][0]);
    }
  }

  // =====================================================================
  // UV HELPER + WEBGL2 QUEUEING + CANVAS2D FALLBACK
  // =====================================================================
  function frameUv(idx) {
    const col = idx % GRID_COLS;
    const row = (idx / GRID_COLS) | 0;
    const u0 = col * CELL_U + PAD_U;
    const v0 = row * CELL_V + PAD_V;
    return [u0, v0, u0 + CELL_U - 2 * PAD_U, v0 + CELL_V - 2 * PAD_V];
  }

  function queueAtlasToGl(glLayer, atlasName, screenPt, progress, z, scaleMult, opts) {
    const entry = loadAtlas(atlasName);
    if (!entry || !entry.ready) return false;
    const source = entry.bitmap || entry.img;
    if (!source || !screenPt || isNaN(screenPt.x) || isNaN(screenPt.y)) return false;

    const p = Math.max(0, Math.min(0.9999, progress));
    const f = p * (NUM_FRAMES - 1);
    const i0 = Math.floor(f);
    const i1 = Math.min(NUM_FRAMES - 1, i0 + 1);
    const frac = f - i0;

    const s = z * (scaleMult || 1.0) * BASE_SCALE;
    const dw = FRAME_W * s;
    const dh = FRAME_H * s;
    const dx = screenPt.x - ANCHOR_X * s;
    const dy = screenPt.y - ANCHOR_Y * s;
    const alpha = (opts && opts.alpha !== undefined) ? Math.max(0, Math.min(1, opts.alpha)) : 1.0;
    const flipX = !!(opts && opts.flipX);

    const uv0 = frameUv(i0);
    const uv1 = frameUv(i1);
    return glLayer.queueAtlas(
      atlasName, source, dx, dy, dw, dh,
      uv0[0], uv0[1], uv0[2], uv0[3],
      uv1[0], uv1[1], uv1[2], uv1[3],
      frac, alpha, flipX
    );
  }

  function queueBeamToGl(glLayer, p0, p1, life, width, z, palKey, jagged) {
    if (!p0 || !p1 || life <= 0.02) return;
    const pal = FAMILY_GLOW[palKey] || FAMILY_GLOW.eclipse;
    const hw = (width + 5.5) * z * 0.55;
    if (!jagged) {
      glLayer.queueBeamSegment(p0.x, p0.y, p1.x, p1.y, hw, life * 0.95, pal.core, pal.mid);
      return;
    }
    const segs = 6;
    const dx = p1.x - p0.x, dy = p1.y - p0.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const phase = Math.floor(life * 24);
    let px = p0.x, py = p0.y;
    for (let i = 1; i <= segs; i++) {
      const u = i / segs;
      const j = (i < segs) ? Math.sin(i * 19.7 + phase * 3.1) * Math.sin(u * Math.PI) * Math.min(20 * z, len * 0.14) : 0;
      const qx = p0.x + dx * u + nx * j;
      const qy = p0.y + dy * u + ny * j;
      glLayer.queueBeamSegment(px, py, qx, qy, hw, life * 0.95, pal.core, pal.mid);
      px = qx; py = qy;
    }
  }

  function queueTetherToGl(glLayer, op, tp, progress, i, z, palKey, siphon) {
    const pal = FAMILY_GLOW[palKey] || FAMILY_GLOW.eclipse;
    const fade = progress < 0.68 ? 1 : Math.max(0, 1 - (progress - 0.68) / 0.32);
    if (fade <= 0.02) return;
    const dx = tp.x - op.x, dy = tp.y - op.y, len = Math.hypot(dx, dy) || 1;
    const wave = Math.sin(progress * 18 + i * 2.1) * 5 * z;
    const bow = len * 0.22 * (i % 2 ? 1 : -1) + wave;
    const cx = (op.x + tp.x) * 0.5 - (dy / len) * bow;
    const cy = (op.y + tp.y) * 0.5 + (dx / len) * bow - 12 * z;

    const segs = 7;
    const hw = 4.6 * z;
    let px = op.x, py = op.y;
    for (let s = 1; s <= segs; s++) {
      const t = s / segs, u = 1 - t;
      const qx = u * u * op.x + 2 * u * t * cx + t * t * tp.x;
      const qy = u * u * op.y + 2 * u * t * cy + t * t * tp.y;
      glLayer.queueBeamSegment(px, py, qx, qy, hw, fade * 0.88, pal.core, pal.mid);
      px = qx; py = qy;
    }
    for (let k = 0; k < 2; k++) {
      const raw = (progress * 1.55 + i * 0.19 + k * 0.5) % 1;
      const tOrb = siphon ? (1 - raw) : raw;
      const u = 1 - tOrb;
      const ox = u * u * op.x + 2 * u * tOrb * cx + tOrb * tOrb * tp.x;
      const oy = u * u * op.y + 2 * u * tOrb * cy + tOrb * tOrb * tp.y;
      glLayer.queueRadialGlow(ox, oy, 8.5 * z, 8.5 * z, fade * 1.15, pal.core, pal.mid);
    }
  }

  // --- Fast Canvas2D fallback (used only if browser lacks WebGL2 or in headless Node tests) ---
  function drawFrameCell2D(ctx, src, idx, ox, oy, dw, dh) {
    const col = idx % GRID_COLS;
    const row = (idx / GRID_COLS) | 0;
    ctx.drawImage(src, col * FRAME_W, row * FRAME_H, FRAME_W, FRAME_H, ox, oy, dw, dh);
  }

  function stampAtlas2D(ctx, atlasName, screenPt, progress, z, scaleMult, opts) {
    const entry = loadAtlas(atlasName);
    if (!entry || !entry.ready) return false;
    const src = entry.bitmap || entry.img;
    if (!src || !screenPt || isNaN(screenPt.x) || isNaN(screenPt.y)) return false;

    const p = Math.max(0, Math.min(0.9999, progress));
    const f = p * (NUM_FRAMES - 1);
    const i0 = Math.floor(f);
    const i1 = Math.min(NUM_FRAMES - 1, i0 + 1);
    const frac = f - i0;

    const s = z * (scaleMult || 1.0) * BASE_SCALE;
    const dw = FRAME_W * s;
    const dh = FRAME_H * s;
    const ox = -ANCHOR_X * s;
    const oy = -ANCHOR_Y * s;
    const baseAlpha = (opts && opts.alpha !== undefined) ? Math.max(0, Math.min(1, opts.alpha)) : 1.0;

    ctx.save();
    ctx.translate(screenPt.x, screenPt.y);
    if (opts && opts.flipX) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = true;
    if (ctx.imageSmoothingQuality) ctx.imageSmoothingQuality = 'high';

    if (i0 === i1 || frac < 0.04) {
      ctx.globalAlpha = baseAlpha;
      drawFrameCell2D(ctx, src, i0, ox, oy, dw, dh);
    } else if (frac > 0.96) {
      ctx.globalAlpha = baseAlpha;
      drawFrameCell2D(ctx, src, i1, ox, oy, dw, dh);
    } else {
      ctx.globalAlpha = baseAlpha * (1 - frac * 0.55);
      drawFrameCell2D(ctx, src, i0, ox, oy, dw, dh);
      ctx.globalAlpha = baseAlpha * frac;
      drawFrameCell2D(ctx, src, i1, ox, oy, dw, dh);
    }
    ctx.restore();
    return true;
  }

  // =====================================================================
  // UNIVERSAL SKILL -> 60 FPS BLENDER 3D ATLAS RESOLVER (100% COVERAGE)
  // =====================================================================
  function resolveBaseSkill(fx) {
    const t = fx.type;
    switch (t) {
      case 'whirlwind':          return { atlas: 'storm_slash',      glow: 'storm',   scale: Math.max(1.12, (fx.radius || 3.2) / 2.55) };
      case 'bladestorm_frenzy':  return { atlas: 'storm_vortex',     atlas2: 'fire_slash', glow: 'storm', scale: Math.max(1.25, (fx.radius || 3.8) / 2.65) };
      case 'blade_charge':       return { atlas: 'fire_slash',       glow: 'fire',    scale: 1.05, streak: true };
      case 'earthshaker':        return { atlas: 'earth_shatter',    glow: 'amber',   scale: Math.max(1.15, (fx.radius || 4.0) / 2.8) };
      case 'war_stomp':          return { atlas: 'earth_shatter',    glow: 'amber',   scale: Math.max(1.05, (fx.radius || 3.2) / 2.6) };
      case 'shield_slam':        return { atlas: 'holy_burst',       glow: 'holy',    scale: 1.02 };
      case 'colossus_strike':    return { atlas: 'holy_smite',       glow: 'holy',    scale: 1.16 };
      case 'sundering_cleave':   return { atlas: 'earth_slash',      glow: 'amber',   scale: 1.22, orient: true };
      case 'blood_rage':         return { atlas: 'fire_phoenix',     glow: 'fire',    scale: 1.08 };
      case 'dragon_roar':        return { atlas: 'fire_phoenix',     atlas2: 'fire_nova', glow: 'fire', scale: 1.25 };
      case 'iron_fortress':      return { atlas: 'holy_sanctuary',   glow: 'holy',    scale: 1.05 };
      case 'titan_bastion':      return { atlas: 'holy_sanctuary',   atlas2: 'earth_shatter', glow: 'amber', scale: 1.22 };
      case 'meteor_dive':        return { atlas: 'fire_meteor',      glow: 'fire',    scale: Math.max(1.2, (fx.radius || 3.5) / 2.5), streak: true };
      case 'ragnarok_slash':     return { atlas: 'fire_slash',       atlas2: 'fire_meteor', glow: 'fire', scale: 1.38, orient: true };

      case 'firestorm':          return { atlas: 'fire_nova',        glow: 'fire',    scale: Math.max(1.15, (fx.radius || 4.0) / 2.8) };
      case 'pyroblast':          return { atlas: 'fire_meteor',      glow: 'fire',    scale: Math.max(1.12, (fx.radius || 3.2) / 2.5) };
      case 'supernova_blast':    return { atlas: 'fire_nova',        atlas2: 'fire_meteor', glow: 'fire', scale: 1.42 };
      case 'frost_nova':         return { atlas: 'ice_nova',         glow: 'ice',     scale: Math.max(1.12, (fx.radius || 3.5) / 2.6) };
      case 'blizzard':           return { atlas: 'ice_comet',        atlas2: 'ice_nova', glow: 'ice', scale: Math.max(1.18, (fx.radius || 4.0) / 2.85) };
      case 'glacial_comet':      return { atlas: 'ice_comet',        glow: 'ice',     scale: Math.max(1.22, (fx.radius || 3.6) / 2.55) };
      case 'chain_lightning':    return { atlas: 'storm_bolt',       glow: 'storm',   scale: 0.92, chain: true, jagged: true };
      case 'thunder_storm':      return { atlas: 'storm_nova',       atlas2: 'storm_bolt', glow: 'storm', scale: Math.max(1.25, (fx.radius || 4.5) / 2.9) };
      case 'arcane_blink':       return { atlas: 'void_rift',        glow: 'void',    scale: 0.95, streak: true, originAtlas: 'void_rift' };
      case 'mana_shield':        return { atlas: 'holy_sanctuary',   glow: 'ice',     scale: 1.02 };
      case 'black_hole':         return { atlas: 'void_singularity', glow: 'void',    scale: Math.max(1.22, (fx.radius || 4.2) / 2.75) };
      case 'arcane_hyperbeam':   return { atlas: 'void_beam',        glow: 'void',    scale: 1.24, beam: true };
      case 'time_dilation':      return { atlas: 'holy_chrono',      glow: 'holy',    scale: Math.max(1.2, (fx.radius || 4.0) / 2.75) };
      case 'genesis_cataclysm':  return { atlas: 'holy_smite',       atlas2: 'holy_burst', glow: 'holy', scale: 1.48 };

      case 'fan_of_knives':      return { atlas: 'void_blossom',     glow: 'void',    scale: Math.max(1.08, (fx.radius || 3.2) / 2.6) };
      case 'death_blossom':      return { atlas: 'void_blossom',     atlas2: 'void_slash', glow: 'void', scale: Math.max(1.22, (fx.radius || 4.0) / 2.7) };
      case 'toxic_bomb':         return { atlas: 'earth_venom_nova', glow: 'earth',   scale: Math.max(1.08, (fx.radius || 3.2) / 2.55) };
      case 'poison_darts':       return { atlas: 'earth_slash',      glow: 'earth',   scale: 1.02, orient: true };
      case 'venomous_barrage':   return { atlas: 'earth_venom_nova', atlas2: 'earth_slash', glow: 'earth', scale: 1.24 };
      case 'caltrops':           return { atlas: 'earth_shatter',    glow: 'earth',   scale: 0.96 };
      case 'smoke_screen':       return { atlas: 'earth_venom_nova', glow: 'void',    scale: 1.05 };
      case 'shadow_dash':        return { atlas: 'void_slash',       glow: 'void',    scale: 1.05, streak: true, originAtlas: 'void_rift' };
      case 'shadowstep':         return { atlas: 'void_rift',        glow: 'void',    scale: 1.02, streak: true, originAtlas: 'void_rift' };
      case 'shadow_strike':      return { atlas: 'void_slash',       glow: 'void',    scale: 1.12, streak: true };
      case 'phantom_assassins':  return { atlas: 'void_slash',       atlas2: 'void_blossom', glow: 'void', scale: 1.26 };
      case 'assassins_cull':     return { atlas: 'void_slash',       atlas2: 'void_beam', glow: 'void', scale: 1.28 };
      case 'abyssal_tether':     return { atlas: 'void_singularity', glow: 'void',    scale: 1.0, tether: true, pointAtlas: 'void_rift' };
      case 'blade_dance':        return { atlas: 'storm_slash',      atlas2: 'storm_vortex', glow: 'storm', scale: 1.22 };
      case 'eclipse_execution':  return { atlas: 'er_total_eclipse', atlas2: 'er_crimson_bloom', glow: 'eclipse', scale: 1.32 };

      case 'rift_frost':         return { atlas: 'ice_nova',         glow: 'ice',     scale: 1.05 };
      case 'set_proc':           return { atlas: 'holy_burst',       glow: 'holy',    scale: 0.92 };
      default: return null;
    }
  }

  function resolveSpOrWeaponSkill(fx) {
    const cardId = fx.cardId || '';
    const skillId = fx.skillId || '';
    const shape = fx.shape || '';
    const isUlt = skillId.startsWith('ult_');
    const rScale = fx.radius ? Math.max(0.98, Math.min(1.55, fx.radius / 2.75)) : 1.12;
    const rangeScale = fx.range ? Math.max(1.02, Math.min(1.45, fx.range / 3.0)) : 1.12;

    if (cardId === 'sp_eclipse_reaper') {
      const BY_SHAPE = {
        strike: 'sp_total_eclipse', volley: 'sp_blood_tether', nova: 'sp_crimson_bloom',
        dash: 'sp_reaper_step', cone: 'sp_reaper_scythe', blast: 'sp_black_sun',
        pull: 'sp_harvest', blink: 'sp_crimson_blink'
      };
      const sid = skillId || BY_SHAPE[shape] || 'sp_total_eclipse';
      switch (sid) {
        case 'sp_total_eclipse': return { atlas: 'er_total_eclipse', glow: 'eclipse', scale: 1.18, streak: true };
        case 'sp_blood_tether':  return { atlas: 'er_harvest_vortex', glow: 'eclipse', scale: 0.76, tether: true, siphon: true, pointAtlas: 'er_crimson_rift', atStart: true };
        case 'sp_crimson_bloom': return { atlas: 'er_crimson_bloom', glow: 'eclipse', scale: Math.max(1.12, (fx.radius || 4.5) / 2.75) };
        case 'sp_reaper_step':
        case 'sp_crimson_blink': return { atlas: 'er_crimson_rift', glow: 'eclipse', scale: Math.max(0.96, (fx.radius || 2.4) / 2.1), streak: true, originAtlas: 'er_crimson_rift' };
        case 'sp_reaper_scythe': return { atlas: 'er_reaper_scythe', glow: 'eclipse', scale: Math.max(1.12, (fx.range || 4) / 2.95), orient: true };
        case 'sp_black_sun':     return { atlas: 'er_black_sun', glow: 'eclipse', scale: Math.max(1.06, (fx.radius || 3.0) / 2.35) };
        case 'sp_harvest':       return { atlas: 'er_harvest_vortex', glow: 'eclipse', scale: Math.max(1.16, (fx.radius || 4.5) / 2.85) };
        default:                 return { atlas: 'er_crimson_bloom', atlas2: 'er_black_sun', glow: 'eclipse', scale: 1.52 };
      }
    }

    const fam = CARD_FAMILY[cardId] || ELEMENT_TO_FAMILY[fx.element] || (
      skillId.includes('frost') || skillId.includes('ice') || skillId.includes('glacial') ? 'ice' :
      skillId.includes('fire') || skillId.includes('inferno') || skillId.includes('ember') || skillId.includes('phoenix') ? 'fire' :
      skillId.includes('storm') || skillId.includes('thunder') || skillId.includes('wind') ? 'storm' :
      skillId.includes('holy') || skillId.includes('dawn') || skillId.includes('excalibur') ? 'holy' :
      skillId.includes('void') || skillId.includes('shadow') || skillId.includes('dread') ? 'void' :
      skillId.includes('venom') || skillId.includes('earth') || skillId.includes('grave') ? 'earth' : 'storm'
    );

    if (cardId === 'sp_chronomancer') {
      if (isUlt) return { atlas: 'holy_chrono', atlas2: 'holy_burst', glow: 'holy', scale: 1.45 };
      if (shape === 'buff' || shape === 'aura') return { atlas: 'holy_sanctuary', atlas2: 'holy_chrono', glow: 'holy', scale: 1.08 };
      if (shape === 'blast' || shape === 'strike') return { atlas: 'holy_smite', glow: 'holy', scale: rScale };
      return { atlas: 'holy_chrono', glow: 'holy', scale: rScale, streak: shape === 'blink' || shape === 'dash', beam: shape === 'line', tether: shape === 'volley' || shape === 'chain', pointAtlas: 'holy_chrono' };
    }
    if (cardId === 'sp_gravelord') {
      if (isUlt) return { atlas: 'earth_grave_burst', atlas2: 'earth_shatter', glow: 'jade', scale: 1.48 };
      if (shape === 'cone' || shape === 'strike' || shape === 'dash') return { atlas: 'earth_slash', glow: 'jade', scale: rangeScale, orient: shape === 'cone', streak: shape === 'dash' };
      return { atlas: 'earth_grave_burst', glow: 'jade', scale: rScale, streak: shape === 'blink', tether: shape === 'volley' || shape === 'chain', pointAtlas: 'earth_grave_burst' };
    }
    if (cardId === 'sp_runeknight') {
      if (isUlt) return { atlas: 'earth_rune_seal', atlas2: 'earth_shatter', glow: 'jade', scale: 1.46 };
      if (shape === 'cone' || shape === 'strike' || shape === 'dash' || shape === 'line') return { atlas: 'earth_slash', glow: 'jade', scale: rangeScale, orient: true, streak: shape === 'dash', beam: shape === 'line' };
      return { atlas: 'earth_rune_seal', glow: 'jade', scale: rScale, streak: shape === 'blink', chain: shape === 'chain', pointAtlas: 'earth_rune_seal' };
    }
    if (cardId === 'sp_venom_lord') {
      if (isUlt) return { atlas: 'earth_venom_nova', atlas2: 'earth_slash', glow: 'earth', scale: 1.46 };
      if (shape === 'cone' || shape === 'strike' || shape === 'dash' || shape === 'boomerang' || shape === 'shuriken') {
        return { atlas: 'earth_slash', glow: 'earth', scale: rangeScale, orient: true, streak: shape === 'dash' };
      }
      return { atlas: 'earth_venom_nova', glow: 'earth', scale: rScale, streak: shape === 'blink' || shape === 'backstep', tether: shape === 'volley', pointAtlas: 'earth_venom_nova' };
    }
    if (cardId === 'sp_titan') {
      if (isUlt) return { atlas: 'earth_shatter', atlas2: 'holy_sanctuary', glow: 'amber', scale: 1.48 };
      if (shape === 'cone' || shape === 'strike' || shape === 'dash') return { atlas: 'earth_slash', glow: 'amber', scale: rangeScale, orient: true, streak: shape === 'dash' };
      return { atlas: 'earth_shatter', glow: 'amber', scale: rScale, streak: shape === 'jump' };
    }
    if (cardId === 'sp_dragoon') {
      if (isUlt) return { atlas: 'storm_dive', atlas2: 'storm_nova', glow: 'storm', scale: 1.48 };
      if (shape === 'jump' || shape === 'spear' || shape === 'blast' || shape === 'rain' || shape === 'line') {
        return { atlas: 'storm_dive', glow: 'storm', scale: rScale, streak: shape === 'jump', beam: shape === 'line' };
      }
      if (shape === 'cone' || shape === 'strike' || shape === 'dash') return { atlas: 'storm_slash', glow: 'storm', scale: rangeScale, orient: true, streak: shape === 'dash' };
      return { atlas: 'storm_nova', glow: 'storm', scale: rScale };
    }
    if (cardId === 'sp_phoenix_oath') {
      if (isUlt) return { atlas: 'fire_phoenix', atlas2: 'fire_meteor', glow: 'fire', scale: 1.5 };
      if (shape === 'firebird' || shape === 'buff' || shape === 'aura' || shape === 'rally' || shape === 'sacrifice' || shape === 'dash') {
        return { atlas: 'fire_phoenix', glow: 'fire', scale: rScale, streak: shape === 'dash' };
      }
    }

    switch (fam) {
      case 'fire':
        if (isUlt) return { atlas: 'fire_phoenix', atlas2: 'fire_meteor', glow: 'fire', scale: 1.48 };
        if (shape === 'buff' || shape === 'aura' || shape === 'rally' || shape === 'rage' || shape === 'firebird' || shape === 'sacrifice') return { atlas: 'fire_phoenix', glow: 'fire', scale: 1.12 };
        if (shape === 'blast' || shape === 'rain' || shape === 'jump' || shape === 'hurl') return { atlas: 'fire_meteor', glow: 'fire', scale: rScale };
        if (shape === 'nova' || shape === 'pulse' || shape === 'detonate' || shape === 'orbit' || shape === 'pull') return { atlas: 'fire_nova', glow: 'fire', scale: rScale };
        if (shape === 'cone' || shape === 'strike' || shape === 'boomerang' || shape === 'shuriken' || shape === 'ricochet') return { atlas: 'fire_slash', glow: 'fire', scale: rangeScale, orient: true };
        return { atlas: 'fire_pillar', glow: 'fire', scale: rScale, streak: shape === 'dash' || shape === 'blink' || shape === 'backstep', beam: shape === 'line', tether: shape === 'volley' || shape === 'chain', originAtlas: 'fire_pillar', pointAtlas: 'fire_pillar' };

      case 'ice':
        if (isUlt) return { atlas: 'ice_comet', atlas2: 'ice_nova', glow: 'ice', scale: 1.48 };
        if (shape === 'buff' || shape === 'aura' || shape === 'wall' || shape === 'smoke' || skillId.includes('prison') || skillId.includes('bulwark') || skillId.includes('permafrost')) return { atlas: 'ice_prison', glow: 'ice', scale: rScale };
        if (shape === 'blast' || shape === 'rain' || shape === 'jump') return { atlas: 'ice_comet', glow: 'ice', scale: rScale };
        if (shape === 'nova' || shape === 'pulse' || shape === 'pull' || shape === 'detonate') return { atlas: 'ice_nova', glow: 'ice', scale: rScale };
        if (shape === 'cone' || shape === 'strike' || shape === 'boomerang' || shape === 'shuriken') return { atlas: 'ice_slash', glow: 'ice', scale: rangeScale, orient: true };
        return { atlas: 'ice_lance', glow: 'ice', scale: rScale, streak: shape === 'dash' || shape === 'blink' || shape === 'backstep', beam: shape === 'line', tether: shape === 'volley' || shape === 'chain', originAtlas: 'ice_prison', pointAtlas: 'ice_lance' };

      case 'storm':
        if (isUlt) return { atlas: 'storm_bolt', atlas2: 'storm_vortex', glow: 'storm', scale: 1.48 };
        if (shape === 'jump' || shape === 'spear') return { atlas: 'storm_dive', glow: 'storm', scale: rScale, streak: true };
        if (shape === 'pull' || shape === 'orbit' || shape === 'buff' || shape === 'aura' || shape === 'phantom') return { atlas: 'storm_vortex', glow: 'storm', scale: rScale };
        if (shape === 'nova' || shape === 'pulse' || shape === 'detonate') return { atlas: 'storm_nova', glow: 'storm', scale: rScale };
        if (shape === 'cone' || shape === 'strike' || shape === 'dash' || shape === 'boomerang' || shape === 'ricochet' || shape === 'shuriken') return { atlas: 'storm_slash', glow: 'storm', scale: rangeScale, orient: true, streak: shape === 'dash' };
        return { atlas: 'storm_bolt', glow: 'storm', scale: rScale, streak: shape === 'blink' || shape === 'backstep', beam: shape === 'line', chain: shape === 'chain' || shape === 'volley', jagged: true, originAtlas: 'storm_bolt', pointAtlas: 'storm_bolt' };

      case 'holy':
        if (isUlt) return { atlas: 'holy_smite', atlas2: 'holy_burst', glow: 'holy', scale: 1.48 };
        if (shape === 'buff' || shape === 'aura' || shape === 'wall' || shape === 'banner') return { atlas: 'holy_sanctuary', glow: 'holy', scale: rScale };
        if (shape === 'blast' || shape === 'rain' || shape === 'line' || shape === 'fault' || shape === 'jump' || shape === 'spear') return { atlas: 'holy_smite', glow: 'holy', scale: rScale, beam: shape === 'line' };
        if (shape === 'cone' || shape === 'strike' || shape === 'dash' || shape === 'boomerang') return { atlas: 'holy_slash', glow: 'holy', scale: rangeScale, orient: true, streak: shape === 'dash' };
        return { atlas: 'holy_burst', glow: 'holy', scale: rScale, streak: shape === 'blink', tether: shape === 'volley' || shape === 'chain', pointAtlas: 'holy_smite' };

      case 'void':
        if (isUlt) return { atlas: 'void_singularity', atlas2: 'void_beam', glow: 'void', scale: 1.48 };
        if (shape === 'pull' || shape === 'orbit' || shape === 'detonate' || shape === 'blast') return { atlas: 'void_singularity', glow: 'void', scale: rScale };
        if (shape === 'cone' || shape === 'strike' || shape === 'dash' || shape === 'boomerang' || shape === 'shadow') return { atlas: 'void_slash', glow: 'void', scale: rangeScale, orient: true, streak: shape === 'dash' };
        if (shape === 'blink' || shape === 'backstep' || shape === 'phantom' || shape === 'smoke') return { atlas: 'void_rift', glow: 'void', scale: rScale, streak: true, originAtlas: 'void_rift' };
        if (shape === 'nova' || shape === 'pulse' || shape === 'volley' || shape === 'shuriken' || shape === 'ricochet') return { atlas: 'void_blossom', glow: 'void', scale: rScale, tether: shape === 'volley', pointAtlas: 'void_rift' };
        return { atlas: 'void_beam', glow: 'void', scale: rScale, beam: shape === 'line', chain: shape === 'chain', pointAtlas: 'void_rift' };

      case 'earth':
      default:
        if (isUlt) return { atlas: 'earth_shatter', atlas2: 'earth_venom_nova', glow: 'earth', scale: 1.48 };
        if (shape === 'cone' || shape === 'strike' || shape === 'dash' || shape === 'boomerang') return { atlas: 'earth_slash', glow: 'earth', scale: rangeScale, orient: true, streak: shape === 'dash' };
        if (shape === 'nova' || shape === 'pulse' || shape === 'smoke' || shape === 'volley') return { atlas: 'earth_venom_nova', glow: 'earth', scale: rScale, tether: shape === 'volley', pointAtlas: 'earth_venom_nova' };
        return { atlas: 'earth_shatter', glow: 'amber', scale: rScale, streak: shape === 'blink' || shape === 'jump', beam: shape === 'line' };
    }
  }

  function resolveEffectSpec(fx) {
    if (!fx) return null;
    if (fx.type === 'sp_skill') {
      if (fx.shape === 'field') return null;
      return resolveSpOrWeaponSkill(fx);
    }
    return resolveBaseSkill(fx);
  }

  // =====================================================================
  // BATCHED WEBGL2 PASS + SINGLE-ITEM FALLBACK
  // =====================================================================
  function queueItemToGl(glLayer, fx, spec, progress, toScreen, z) {
    const sx = fx.startX !== undefined && !isNaN(fx.startX) ? fx.startX : fx.x;
    const sy = fx.startY !== undefined && !isNaN(fx.startY) ? fx.startY : fx.y;
    const tx = fx.x !== undefined && !isNaN(fx.x) ? fx.x : sx;
    const ty = fx.y !== undefined && !isNaN(fx.y) ? fx.y : sy;
    if (tx === undefined || ty === undefined || isNaN(tx) || isNaN(ty)) return false;

    const p = Math.max(0, Math.min(0.9999, progress));
    const pulseEnv = Math.sin(p * Math.PI);
    const scale = spec.scale || 1.1;
    const glowKey = spec.glow || 'eclipse';
    const pal = FAMILY_GLOW[glowKey] || FAMILY_GLOW.eclipse;

    let flipX = false;
    if (spec.orient) {
      const dirX = fx.dirX !== undefined ? fx.dirX : (tx - sx || 1);
      const dirY = fx.dirY !== undefined ? fx.dirY : (ty - sy || 0);
      const scVec = toScreen(tx + dirX, ty + dirY, 0);
      const cPt = toScreen(tx, ty, 0);
      flipX = (scVec.x - cPt.x) < 0;
    }

    const startPt = toScreen(sx, sy, 0);
    const targetPt = toScreen(tx, ty, 0);
    const anchorPt = spec.atStart ? startPt : targetPt;

    // 1. Batched GPU radial floor light bounce (zero createRadialGradient!)
    const gRad = 86 * z * Math.min(1.5, scale * 0.9);
    glLayer.queueRadialGlow(anchorPt.x, anchorPt.y, gRad, gRad * 0.52, pulseEnv * 0.9, pal.core, pal.mid);

    // 2. Warp streak / origin rift
    if (spec.streak && p < 0.54 && Math.hypot(tx - sx, ty - sy) > 0.35) {
      queueBeamToGl(glLayer, toScreen(sx, sy, 0.55), toScreen(tx, ty, 0.55), 1 - p / 0.54, 5.2, z, glowKey, !!spec.jagged);
    }
    if (spec.originAtlas && (fx.origin || Math.hypot(tx - sx, ty - sy) > 0.75) && p < 0.68) {
      queueAtlasToGl(glLayer, spec.originAtlas, startPt, p / 0.68, z, Math.max(0.72, scale * 0.72), { alpha: 0.85 });
    }

    // 3. Beam corridor
    if (spec.beam && Math.hypot(tx - sx, ty - sy) > 0.35) {
      queueBeamToGl(glLayer, toScreen(sx, sy, 0.55), toScreen(tx, ty, 0.55), Math.sin(p * Math.PI), 9.5, z, glowKey, !!spec.jagged);
    }

    // 4. Multi-point chain lightning & curved blood/void tethers
    const pts = fx.points || fx.bolts || fx.path || [];
    if ((spec.tether || spec.chain) && Array.isArray(pts) && pts.length > 0) {
      const op = toScreen(sx, sy, 0.65);
      let prevPt = op;
      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        if (!pt || isNaN(pt.x) || isNaN(pt.y)) continue;
        const tp = toScreen(pt.x, pt.y, 0.65);
        if (spec.chain) {
          queueBeamToGl(glLayer, prevPt, tp, pulseEnv * 1.15, 4.6, z, glowKey, true);
          prevPt = tp;
        } else {
          queueTetherToGl(glLayer, op, tp, p, i, z, glowKey, !!spec.siphon);
        }
        queueAtlasToGl(glLayer, spec.pointAtlas || spec.atlas, toScreen(pt.x, pt.y, 0), Math.min(0.99, p * 1.12), z, 0.58);
      }
    }

    // 5. Primary & layered secondary 60 FPS Blender 3D atlas quads
    const mainP = (spec.originAtlas && spec.streak) ? Math.max(0, (p - 0.06) / 0.94) : p;
    queueAtlasToGl(glLayer, spec.atlas, anchorPt, mainP, z, scale, { flipX });
    if (spec.atlas2 && p > 0.08) {
      queueAtlasToGl(glLayer, spec.atlas2, anchorPt, (p - 0.08) / 0.92, z, scale * 0.92, { flipX });
    }
    return true;
  }

  function renderSpec2D(ctx, fx, spec, progress, toScreen, z) {
    const primary = loadAtlas(spec.atlas);
    if (!primary || !primary.ready) return false;
    if (spec.atlas2) loadAtlas(spec.atlas2);
    if (spec.originAtlas) loadAtlas(spec.originAtlas);
    if (spec.pointAtlas) loadAtlas(spec.pointAtlas);

    const sx = fx.startX !== undefined && !isNaN(fx.startX) ? fx.startX : fx.x;
    const sy = fx.startY !== undefined && !isNaN(fx.startY) ? fx.startY : fx.y;
    const tx = fx.x !== undefined && !isNaN(fx.x) ? fx.x : sx;
    const ty = fx.y !== undefined && !isNaN(fx.y) ? fx.y : sy;
    if (tx === undefined || ty === undefined || isNaN(tx) || isNaN(ty)) return false;

    const p = Math.max(0, Math.min(0.9999, progress));
    const scale = spec.scale || 1.1;
    let flipX = false;
    if (spec.orient) {
      const dirX = fx.dirX !== undefined ? fx.dirX : (tx - sx || 1);
      const dirY = fx.dirY !== undefined ? fx.dirY : (ty - sy || 0);
      const scVec = toScreen(tx + dirX, ty + dirY, 0);
      const cPt = toScreen(tx, ty, 0);
      flipX = (scVec.x - cPt.x) < 0;
    }

    const startPt = toScreen(sx, sy, 0);
    const targetPt = toScreen(tx, ty, 0);
    const anchorPt = spec.atStart ? startPt : targetPt;

    if (spec.originAtlas && (fx.origin || Math.hypot(tx - sx, ty - sy) > 0.75) && p < 0.68) {
      stampAtlas2D(ctx, spec.originAtlas, startPt, p / 0.68, z, Math.max(0.72, scale * 0.72), { alpha: 0.85 });
    }
    const pts = fx.points || fx.bolts || fx.path || [];
    if ((spec.tether || spec.chain) && Array.isArray(pts) && pts.length > 0) {
      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        if (!pt || isNaN(pt.x) || isNaN(pt.y)) continue;
        stampAtlas2D(ctx, spec.pointAtlas || spec.atlas, toScreen(pt.x, pt.y, 0), Math.min(0.99, p * 1.12), z, 0.58);
      }
    }
    const mainP = (spec.originAtlas && spec.streak) ? Math.max(0, (p - 0.06) / 0.94) : p;
    stampAtlas2D(ctx, spec.atlas, anchorPt, mainP, z, scale, { flipX });
    if (spec.atlas2 && p > 0.08) {
      stampAtlas2D(ctx, spec.atlas2, anchorPt, (p - 0.08) / 0.92, z, scale * 0.92, { flipX });
    }
    return true;
  }

  window.BlenderVfxEngine = {
    ATLAS_FAMILIES: ATLAS_FAMILIES,
    preloadFamily: preloadFamily,
    warmForPlayer: warmForPlayer,
    loadAtlas: loadAtlas,
    resolveEffectSpec: resolveEffectSpec,
    getGlLayer: getGlLayer
  };

  IsometricRenderer.prototype.canDrawBlenderSkillVfx = function (fx) {
    const spec = resolveEffectSpec(fx);
    if (!spec) return false;
    const primary = loadAtlas(spec.atlas);
    if (spec.atlas2) loadAtlas(spec.atlas2);
    if (spec.originAtlas) loadAtlas(spec.originAtlas);
    if (spec.pointAtlas) loadAtlas(spec.pointAtlas);
    return !!(primary && primary.ready);
  };

  IsometricRenderer.prototype.drawBlenderSkillVfx = function (ctx, fx, progress, alpha) {
    const spec = resolveEffectSpec(fx);
    if (!spec) return false;
    const z = this.camera.zoom;
    const W = this.viewW, H = this.viewH;
    const toScreen = (x, y, h) => Isometric.worldToScreen(x, y, h || 0, this.camera, W, H);
    const glLayer = getGlLayer();
    if (glLayer && glLayer.beginPass(W, H, this.canvas ? this.canvas.width : W, this.canvas ? this.canvas.height : H)) {
      queueItemToGl(glLayer, fx, spec, progress, toScreen, z);
      return glLayer.flushTo2D(ctx);
    }
    return renderSpec2D(ctx, fx, spec, progress, toScreen, z);
  };

  // Batched GPU pass: renders an entire queue of active skills in ONE WebGL2 pass + ONE blit!
  IsometricRenderer.prototype.flushBlenderVfxQueue = function (ctx, queue) {
    if (!queue || !queue.length) return;
    const z = this.camera.zoom;
    const W = this.viewW, H = this.viewH;
    const toScreen = (x, y, h) => Isometric.worldToScreen(x, y, h || 0, this.camera, W, H);
    const glLayer = getGlLayer();
    if (glLayer && glLayer.beginPass(W, H, this.canvas ? this.canvas.width : W, this.canvas ? this.canvas.height : H)) {
      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        const spec = resolveEffectSpec(item.fx);
        if (!spec) continue;
        try {
          queueItemToGl(glLayer, item.fx, spec, item.progress, toScreen, z);
        } catch (err) {
          if (this.reportDrawError) this.reportDrawError('webgl_vfx:' + (item.fx.skillId || item.fx.type), err);
          item.fx.life = 0;
        }
      }
      glLayer.flushTo2D(ctx);
      return;
    }
    // Canvas2D fallback if WebGL2 unavailable
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      const spec = resolveEffectSpec(item.fx);
      if (!spec) continue;
      try {
        renderSpec2D(ctx, item.fx, spec, item.progress, toScreen, z);
      } catch (err) {
        if (this.reportDrawError) this.reportDrawError('vfx2d:' + (item.fx.skillId || item.fx.type), err);
        item.fx.life = 0;
      }
    }
  };

  const origDrawSpSkill = IsometricRenderer.prototype.drawSpSkill;
  IsometricRenderer.prototype.drawSpSkill = function (ctx, fx, progress, alpha) {
    if (this.drawBlenderSkillVfx(ctx, fx, progress, alpha)) return true;
    return origDrawSpSkill ? origDrawSpSkill.call(this, ctx, fx, progress, alpha) : false;
  };
})();
