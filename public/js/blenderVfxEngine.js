// Slop Hero - Universal 60 FPS Luminous Blender 3D Skill VFX Engine
// Renders ALL 25 SP cards, ALL 48 base class skills, and ALL weapon abilities using
// 36 pre-rendered 60-frame anti-aliased RGBA8 HDR-bloomed Blender 3D atlases (2,160 frames!)
// with sub-frame cross-blending, lazy + contextual family preloading, and live 60 FPS
// additive floor light-bounce, energy streaks, lightning chains, and blood/void tethers.
(function () {
  'use strict';
  if (!window.IsometricRenderer) return;

  const VFX_VERSION = '3';
  const FRAME_W = 256;
  const FRAME_H = 224;
  const GRID_COLS = 10;
  const NUM_FRAMES = 60;
  const ANCHOR_X = 128;
  const ANCHOR_Y = 152;

  const ATLAS_FAMILIES = {
    eclipse: ['er_total_eclipse', 'er_crimson_bloom', 'er_black_sun', 'er_harvest_vortex', 'er_crimson_rift', 'er_reaper_scythe'],
    fire:    ['fire_slash', 'fire_meteor', 'fire_nova', 'fire_phoenix', 'fire_pillar'],
    ice:     ['ice_nova', 'ice_comet', 'ice_slash', 'ice_prison', 'ice_lance'],
    storm:   ['storm_bolt', 'storm_nova', 'storm_slash', 'storm_dive', 'storm_vortex'],
    holy:    ['holy_smite', 'holy_sanctuary', 'holy_slash', 'holy_chrono', 'holy_burst'],
    void:    ['void_singularity', 'void_slash', 'void_rift', 'void_blossom', 'void_beam'],
    earth:   ['earth_shatter', 'earth_venom_nova', 'earth_grave_burst', 'earth_rune_seal', 'earth_slash']
  };

  // Family ambient floor glow & connector RGB palettes
  const FAMILY_GLOW = {
    eclipse: { core: '255, 196, 92', mid: '225, 28, 86',   outer: '92, 12, 148',  line: '#fb2c6e', tip: '#fff5d6' },
    fire:    { core: '255, 214, 96', mid: '249, 98, 18',   outer: '148, 20, 8',   line: '#f97316', tip: '#fff7d6' },
    ice:     { core: '214, 248, 255',mid: '34, 196, 255',  outer: '14, 72, 184',  line: '#38bdf8', tip: '#f0fdff' },
    storm:   { core: '255, 242, 142',mid: '62, 182, 255',  outer: '30, 56, 178',  line: '#facc15', tip: '#fffde6' },
    holy:    { core: '255, 248, 192',mid: '250, 194, 42',  outer: '166, 86, 12',  line: '#fde047', tip: '#fffef0' },
    void:    { core: '242, 182, 255',mid: '168, 42, 255',  outer: '64, 12, 146',  line: '#c084fc', tip: '#faf0ff' },
    earth:   { core: '226, 255, 134',mid: '52, 211, 102',  outer: '24, 108, 42',  line: '#4ade80', tip: '#f4ffe0' },
    amber:   { core: '255, 216, 118',mid: '234, 126, 24',  outer: '112, 46, 12',  line: '#f59e0b', tip: '#fff8db' },
    jade:    { core: '188, 255, 224',mid: '20, 218, 148',  outer: '10, 88, 72',   line: '#34d399', tip: '#ecfdf5' }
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

  const sheets = Object.create(null);
  const preloadedFamilies = new Set();

  function loadAtlas(name) {
    if (!name || !ATLAS_TO_FAMILY[name]) return null;
    if (sheets[name]) return sheets[name];
    const entry = { img: null, ready: false, failed: false };
    if (typeof Image !== 'undefined') {
      const img = new Image();
      img.decoding = 'async';
      img.onload = function () { entry.ready = true; };
      img.onerror = function () { entry.failed = true; };
      img.src = 'assets/vfx/' + name + '.png?v=' + VFX_VERSION;
      entry.img = img;
    }
    sheets[name] = entry;
    // Also warm the rest of this atlas's elemental family so sibling skills play immediately
    const fam = ATLAS_TO_FAMILY[name];
    if (fam && !preloadedFamilies.has(fam)) {
      preloadedFamilies.add(fam);
      ATLAS_FAMILIES[fam].forEach(n => { if (n !== name) loadAtlas(n); });
    }
    return entry;
  }

  function preloadFamily(fam) {
    if (!fam || !ATLAS_FAMILIES[fam] || preloadedFamilies.has(fam)) return;
    preloadedFamilies.add(fam);
    ATLAS_FAMILIES[fam].forEach(loadAtlas);
  }

  // Warm Eclipse + core combat families asynchronously without blocking initial load
  preloadFamily('eclipse');
  if (typeof window !== 'undefined' && typeof setTimeout !== 'undefined') {
    setTimeout(() => { preloadFamily('fire'); preloadFamily('ice'); preloadFamily('storm'); }, 350);
    setTimeout(() => { preloadFamily('holy'); preloadFamily('void'); preloadFamily('earth'); }, 1100);
  }

  // =====================================================================
  // GPU 60 FPS SPRITE STAMPER + SUB-FRAME CROSS-BLENDING + LIVE CONNECTORS
  // =====================================================================
  function drawFrameCell(ctx, img, idx, ox, oy, dw, dh) {
    const col = idx % GRID_COLS;
    const row = (idx / GRID_COLS) | 0;
    ctx.drawImage(img, col * FRAME_W, row * FRAME_H, FRAME_W, FRAME_H, ox, oy, dw, dh);
  }

  function stampAtlas(ctx, atlasName, screenPt, progress, z, scaleMult, opts) {
    const entry = loadAtlas(atlasName);
    if (!entry || !entry.ready || !entry.img) return false;
    if (!screenPt || isNaN(screenPt.x) || isNaN(screenPt.y)) return false;

    const p = Math.max(0, Math.min(0.9999, progress));
    const f = p * (NUM_FRAMES - 1);
    const i0 = Math.floor(f);
    const i1 = Math.min(NUM_FRAMES - 1, i0 + 1);
    const frac = f - i0;

    const s = z * (scaleMult || 1.0) * 0.64;
    const dw = FRAME_W * s;
    const dh = FRAME_H * s;
    const ox = -ANCHOR_X * s;
    const oy = -ANCHOR_Y * s;
    const baseAlpha = (opts && opts.alpha !== undefined) ? Math.max(0, Math.min(1, opts.alpha)) : 1.0;

    ctx.save();
    ctx.translate(screenPt.x, screenPt.y);
    if (opts && opts.flipX) ctx.scale(-1, 1);
    if (opts && opts.rotRad) ctx.rotate(opts.rotRad);
    ctx.imageSmoothingEnabled = true;
    if (ctx.imageSmoothingQuality) ctx.imageSmoothingQuality = 'high';

    if (i0 === i1 || frac < 0.04) {
      ctx.globalAlpha = baseAlpha;
      drawFrameCell(ctx, entry.img, i0, ox, oy, dw, dh);
    } else if (frac > 0.96) {
      ctx.globalAlpha = baseAlpha;
      drawFrameCell(ctx, entry.img, i1, ox, oy, dw, dh);
    } else {
      ctx.globalAlpha = baseAlpha * (1 - frac * 0.55);
      drawFrameCell(ctx, entry.img, i0, ox, oy, dw, dh);
      ctx.globalAlpha = baseAlpha * frac;
      drawFrameCell(ctx, entry.img, i1, ox, oy, dw, dh);
    }
    ctx.restore();
    return true;
  }

  function drawAmbientGlow(ctx, pt, radiusPx, intensity, palKey) {
    if (!pt || isNaN(pt.x) || isNaN(pt.y) || intensity <= 0.02 || radiusPx <= 4) return;
    const pal = FAMILY_GLOW[palKey] || FAMILY_GLOW.eclipse;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(pt.x, pt.y);
    ctx.scale(1, 0.52);
    const g = ctx.createRadialGradient(0, 0, radiusPx * 0.06, 0, 0, radiusPx);
    g.addColorStop(0.0, 'rgba(' + pal.core + ', ' + (intensity * 0.40).toFixed(3) + ')');
    g.addColorStop(0.48, 'rgba(' + pal.mid + ', ' + (intensity * 0.24).toFixed(3) + ')');
    g.addColorStop(1.0, 'rgba(' + pal.outer + ', 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, radiusPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawLuminousBeam(ctx, p0, p1, life, width, z, palKey, jagged) {
    if (!p0 || !p1 || life <= 0.02) return;
    const pal = FAMILY_GLOW[palKey] || FAMILY_GLOW.eclipse;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const buildPath = () => {
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      if (jagged) {
        const segs = 7;
        const dx = p1.x - p0.x, dy = p1.y - p0.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const phase = Math.floor(life * 26);
        for (let i = 1; i < segs; i++) {
          const u = i / segs;
          const j = Math.sin(i * 19.7 + phase * 3.1) * Math.sin(u * Math.PI) * Math.min(20 * z, len * 0.14);
          ctx.lineTo(p0.x + dx * u + nx * j, p0.y + dy * u + ny * j);
        }
      }
      ctx.lineTo(p1.x, p1.y);
    };

    ctx.strokeStyle = 'rgba(' + pal.mid + ', ' + (life * 0.42).toFixed(3) + ')';
    ctx.lineWidth = (width + 6.5) * z;
    buildPath(); ctx.stroke();

    ctx.strokeStyle = pal.line;
    ctx.globalAlpha = life * 0.88;
    ctx.lineWidth = width * z;
    buildPath(); ctx.stroke();

    ctx.strokeStyle = pal.tip;
    ctx.globalAlpha = life * 0.96;
    ctx.lineWidth = Math.max(1.2, width * 0.34 * z);
    buildPath(); ctx.stroke();
    ctx.restore();
  }

  function drawCurvedTether(ctx, op, tp, progress, i, z, palKey, siphon) {
    const pal = FAMILY_GLOW[palKey] || FAMILY_GLOW.eclipse;
    const fade = progress < 0.68 ? 1 : Math.max(0, 1 - (progress - 0.68) / 0.32);
    if (fade <= 0.02) return;
    const dx = tp.x - op.x, dy = tp.y - op.y, len = Math.hypot(dx, dy) || 1;
    const wave = Math.sin(progress * 18 + i * 2.1) * 5 * z;
    const bow = len * 0.22 * (i % 2 ? 1 : -1) + wave;
    const cx = (op.x + tp.x) * 0.5 - (dy / len) * bow;
    const cy = (op.y + tp.y) * 0.5 + (dx / len) * bow - 12 * z;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.globalAlpha = fade * 0.42;
    ctx.strokeStyle = 'rgba(' + pal.outer + ', 1)';
    ctx.lineWidth = 7.5 * z;
    ctx.beginPath(); ctx.moveTo(op.x, op.y); ctx.quadraticCurveTo(cx, cy, tp.x, tp.y); ctx.stroke();

    ctx.globalAlpha = fade * 0.88;
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 2.8 * z;
    ctx.beginPath(); ctx.moveTo(op.x, op.y); ctx.quadraticCurveTo(cx, cy, tp.x, tp.y); ctx.stroke();

    ctx.globalAlpha = fade * 0.95;
    ctx.strokeStyle = pal.tip;
    ctx.lineWidth = 1.1 * z;
    ctx.beginPath(); ctx.moveTo(op.x, op.y); ctx.quadraticCurveTo(cx, cy, tp.x, tp.y); ctx.stroke();

    for (let k = 0; k < 2; k++) {
      const raw = (progress * 1.55 + i * 0.19 + k * 0.5) % 1;
      const tOrb = siphon ? (1 - raw) : raw;
      const u = 1 - tOrb;
      const ox = u * u * op.x + 2 * u * tOrb * cx + tOrb * tOrb * tp.x;
      const oy = u * u * op.y + 2 * u * tOrb * cy + tOrb * tOrb * tp.y;
      const og = ctx.createRadialGradient(ox, oy, 0.5, ox, oy, 7 * z);
      og.addColorStop(0, 'rgba(' + pal.core + ', ' + fade.toFixed(3) + ')');
      og.addColorStop(0.45, 'rgba(' + pal.mid + ', ' + (fade * 0.7).toFixed(3) + ')');
      og.addColorStop(1, 'rgba(' + pal.outer + ', 0)');
      ctx.fillStyle = og;
      ctx.beginPath(); ctx.arc(ox, oy, 7 * z, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // =====================================================================
  // UNIVERSAL SKILL -> 60 FPS BLENDER 3D ATLAS RESOLVER
  // =====================================================================
  function resolveBaseSkill(fx) {
    const t = fx.type;
    switch (t) {
      // --- BASE WARRIOR SKILLS ---
      case 'whirlwind':          return { atlas: 'storm_slash',      glow: 'storm',   scale: Math.max(1.12, (fx.radius || 3.2) / 2.55), spinFlip: true };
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

      // --- BASE MAGE SKILLS ---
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

      // --- BASE ROGUE SKILLS ---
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

      // --- AMBIENT / PROC EFFECTS ---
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

    // 1. Dedicated Eclipse Reaper bespoke mapping (all 8 skills + Ultimate!)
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

    // 2. Determine elemental family (by SP card, or weapon element, or skill element)
    const fam = CARD_FAMILY[cardId] || ELEMENT_TO_FAMILY[fx.element] || (
      skillId.includes('frost') || skillId.includes('ice') || skillId.includes('glacial') ? 'ice' :
      skillId.includes('fire') || skillId.includes('inferno') || skillId.includes('ember') || skillId.includes('phoenix') ? 'fire' :
      skillId.includes('storm') || skillId.includes('thunder') || skillId.includes('wind') ? 'storm' :
      skillId.includes('holy') || skillId.includes('dawn') || skillId.includes('excalibur') ? 'holy' :
      skillId.includes('void') || skillId.includes('shadow') || skillId.includes('dread') ? 'void' :
      skillId.includes('venom') || skillId.includes('earth') || skillId.includes('grave') ? 'earth' : 'storm'
    );

    // 3. Special signature SP card overrides so each card feels unmistakably unique!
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

    // 4. General Family x Shape Mapping (covers every remaining SP skill, extra skill, Ultimate & Weapon skill!)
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
      if (fx.shape === 'field') return null; // persistent ground fields keep their dedicated ground renderer
      return resolveSpOrWeaponSkill(fx);
    }
    return resolveBaseSkill(fx);
  }

  // =====================================================================
  // CORE FULL-RES 60 FPS RENDER EXECUTION
  // =====================================================================
  function renderSpec(ctx, fx, spec, progress, toScreen, z) {
    // Ensure primary atlas is ready before claiming ownership; otherwise smoothly fall back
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
    const pulseEnv = Math.sin(p * Math.PI);
    const scale = spec.scale || 1.1;
    const glowKey = spec.glow || 'eclipse';

    // Determine horizontal orientation for directional cone/slash skills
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

    // 1. Live 60 FPS additive floor light bounce
    drawAmbientGlow(ctx, anchorPt, 84 * z * Math.min(1.5, scale * 0.9), pulseEnv * 0.95, glowKey);

    // 2. Dash / Blink / Lunge warp streak + origin burst
    if (spec.streak && p < 0.54 && Math.hypot(tx - sx, ty - sy) > 0.35) {
      drawLuminousBeam(ctx, toScreen(sx, sy, 0.55), toScreen(tx, ty, 0.55), 1 - p / 0.54, 5.0, z, glowKey, !!spec.jagged);
    }
    if (spec.originAtlas && (fx.origin || Math.hypot(tx - sx, ty - sy) > 0.75) && p < 0.68) {
      stampAtlas(ctx, spec.originAtlas, startPt, p / 0.68, z, Math.max(0.72, scale * 0.72), { alpha: 0.85 });
    }

    // 3. Beam corridor (`line`, `arcane_hyperbeam`)
    if (spec.beam && Math.hypot(tx - sx, ty - sy) > 0.35) {
      const bLife = Math.sin(p * Math.PI);
      drawLuminousBeam(ctx, toScreen(sx, sy, 0.55), toScreen(tx, ty, 0.55), bLife, 9.5, z, glowKey, !!spec.jagged);
    }

    // 4. Multi-point Chain Lightning / Curved Blood & Void Tethers
    const pts = fx.points || fx.bolts || fx.path || [];
    if ((spec.tether || spec.chain) && Array.isArray(pts) && pts.length > 0) {
      const op = toScreen(sx, sy, 0.65);
      let prevPt = op;
      pts.forEach((pt, i) => {
        if (!pt || isNaN(pt.x) || isNaN(pt.y)) return;
        const tp = toScreen(pt.x, pt.y, 0.65);
        if (spec.chain) {
          drawLuminousBeam(ctx, prevPt, tp, pulseEnv * 1.15, 4.4, z, glowKey, true);
          prevPt = tp;
        } else {
          drawCurvedTether(ctx, op, tp, p, i, z, glowKey, !!spec.siphon);
        }
        const hitAtlas = spec.pointAtlas || spec.atlas;
        stampAtlas(ctx, hitAtlas, toScreen(pt.x, pt.y, 0), Math.min(0.99, p * 1.12), z, 0.58);
      });
    }

    // 5. Primary 60 FPS Blender 3D Atlas
    const mainP = (spec.originAtlas && spec.streak) ? Math.max(0, (p - 0.06) / 0.94) : p;
    stampAtlas(ctx, spec.atlas, anchorPt, mainP, z, scale, { flipX });

    // 6. Layered Secondary 60 FPS Atlas for Ultimates & Cataclysm Combos!
    if (spec.atlas2 && p > 0.08) {
      stampAtlas(ctx, spec.atlas2, anchorPt, (p - 0.08) / 0.92, z, scale * 0.92, { flipX });
    }

    return true;
  }

  // Expose public API + attach cleanly onto IsometricRenderer.prototype
  window.BlenderVfxEngine = {
    ATLAS_FAMILIES: ATLAS_FAMILIES,
    preloadFamily: preloadFamily,
    loadAtlas: loadAtlas,
    stampAtlas: stampAtlas,
    resolveEffectSpec: resolveEffectSpec
  };

  IsometricRenderer.prototype.canDrawBlenderSkillVfx = function (fx) {
    const spec = resolveEffectSpec(fx);
    if (!spec) return false;
    const primary = loadAtlas(spec.atlas);
    return !!(primary && primary.ready);
  };

  IsometricRenderer.prototype.drawBlenderSkillVfx = function (ctx, fx, progress, alpha) {
    const spec = resolveEffectSpec(fx);
    if (!spec) return false;
    const z = this.camera.zoom;
    const W = this.viewW, H = this.viewH;
    const toScreen = (x, y, h) => Isometric.worldToScreen(x, y, h || 0, this.camera, W, H);
    return renderSpec(ctx, fx, spec, progress, toScreen, z);
  };

  // Also override drawSpSkill & drawEclipseReaperSkill so direct callers always get 60 FPS Blender VFX
  const origDrawSpSkill = IsometricRenderer.prototype.drawSpSkill;
  IsometricRenderer.prototype.drawSpSkill = function (ctx, fx, progress, alpha) {
    if (this.drawBlenderSkillVfx(ctx, fx, progress, alpha)) return true;
    return origDrawSpSkill ? origDrawSpSkill.call(this, ctx, fx, progress, alpha) : false;
  };
})();
