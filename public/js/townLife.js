// Town life for Slop Hero: a pixel-art ground texture for the walled city,
// pixel-art trees, and cosmetic ambience (cloud shadows, chimney smoke,
// pigeons, butterflies, birds, falling leaves, cats and a dog).
//
// Everything here is client-side decoration; nothing touches game state.
// The ground is painted once per map into one canvas at 1 texel per screen
// pixel at zoom 1 (iso coordinates), so it lines up with the 64x32 tiles and
// matches the pixel density of the hero sprites.
(function () {
  'use strict';

  const TW = 64, TH = 32;           // isometric tile size (isometric.js)
  const TILE_PX = 32 * Math.SQRT2;  // one tile edge in model units (townProps3D.js)

  // ---------------------------------------------------------------- noise
  function hash2(x, y) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y) {
    return vnoise(x, y) * 0.5 + vnoise(x * 2.07 + 7.3, y * 2.07 + 1.7) * 0.3 + vnoise(x * 4.3 + 3.1, y * 4.3 + 9.2) * 0.2;
  }
  // 4x4 ordered dither, so colour ramps break into pixel-art patterns
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);

  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const pack = ([r, g, b]) => (255 << 24) | (b << 16) | (g << 8) | r;
  const packRgb = (r, g, b) => (255 << 24) | ((b < 0 ? 0 : b > 255 ? 255 : b | 0) << 16) | ((g < 0 ? 0 : g > 255 ? 255 : g | 0) << 8) | (r < 0 ? 0 : r > 255 ? 255 : r | 0);
  const rampRgb = list => list.map(rgb);
  const ramp = list => list.map(h => pack(rgb(h)));

  // Smooth painterly 24-bit ramp sampling (eliminates harsh Bayer crosshatch noise!)
  function sample(r, v) {
    const maxI = r.length - 1;
    const clamped = v <= 0 ? 0 : v >= maxI ? maxI : v;
    const i = clamped | 0;
    const f = clamped - i;
    const a = r[i], b = r[i < maxI ? i + 1 : maxI];
    return packRgb(
      a[0] + (b[0] - a[0]) * f,
      a[1] + (b[1] - a[1]) * f,
      a[2] + (b[2] - a[2]) * f
    );
  }

  // Warm sunlit medieval fantasy palette (smooth 24-bit ramps)
  const SRAMPS = {
    grass:     rampRgb(['#2d5824', '#386c2b', '#448132', '#52943a', '#63a744', '#76ba4f', '#8dcb5e']),
    sunGrass:  rampRgb(['#446c2a', '#568132', '#6a963c', '#7faa47', '#96be55', '#aed067']),
    sandstone: rampRgb(['#5d554a', '#70675a', '#857b6c', '#9a8f7e', '#afa390', '#c3b7a2', '#d6cab6']),
    mortar:    rampRgb(['#3d3730', '#49423a', '#554d44']),
    moss:      rampRgb(['#2d4a23', '#3b5f2c', '#4a7536']),
    sand:      rampRgb(['#6b5539', '#836947', '#9c7f57', '#b5966a', '#cca97a', '#dec090']),
    shore:     rampRgb(['#4d463a', '#6a604e', '#887b64', '#a6987e', '#c0b297']),
    paving:    rampRgb(['#6c655c', '#827a6f', '#989083', '#aea597', '#c4bbb0', '#d8d0c4', '#eae3d7']),
    brass:     rampRgb(['#6e5120', '#946e2b', '#ba8f39', '#dbb04c', '#f2ce6b', '#ffe596']),
    manaVein:  rampRgb(['#1b4965', '#2a7da8', '#46b3e6', '#82dcff']),
    rugRed:    rampRgb(['#5c161c', '#851f28', '#ad2b35', '#cf3d47', '#e55c65']),
    rugBlue:   rampRgb(['#192d57', '#254482', '#335cad', '#4576d1', '#6896eb']),
    wood:      rampRgb(['#452914', '#5c381c', '#754925', '#8f5b2f', '#a86e3b', '#be824b']),
    basalt:    rampRgb(['#252326', '#333036', '#423f47', '#524f59', '#64606c']),
    ember:     rampRgb(['#5c2210', '#963814', '#cf5619', '#f07c24', '#fcbd40']),
    runeSlate: rampRgb(['#1e2336', '#282f47', '#343d5c', '#434f75', '#55638f', '#6b7aa8']),
    rock:      rampRgb(['#262930', '#333742', '#424754', '#535969', '#666d80'])
  };
  const RAMPS = {
    grass: ramp(['#2a4a1f', '#335a24', '#3e6a2a', '#497a30', '#558937', '#62973e', '#71a547', '#83b352'])
  };
  const FLOWERS = ['#fff8eb', '#fde047', '#f472b6', '#c084fc', '#fb923c'].map(h => pack(rgb(h)));
  const PEBBLE = pack(rgb('#a39b8c'));
  const PEBBLE_DARK = pack(rgb('#625b50'));

  function quant(r, v, tx, ty) {
    const i = Math.floor(v + BAYER[((ty & 3) << 2) | (tx & 3)] - 0.5);
    return r[i < 0 ? 0 : i >= r.length ? r.length - 1 : i];
  }

  // ---------------------------------------------------------------- ground
  const GRASS = 0, COBBLE = 1, DIRT = 2, WATER = 3, FLAGSTONE = 4, BRIDGE = 5, PLAZA = 6, CLIFF = 7;
  const PAVED = new Set([COBBLE, PLAZA, BRIDGE]);

  // Blender-baked 3D seamless PBR town terrain textures (loaded once, sampled in world-space)
  const BLENDER_TEX_FILES = {
    grass: 'assets/terrain/town_grass.png?v=1',
    cobble: 'assets/terrain/town_cobble.png?v=1',
    plaza: 'assets/terrain/town_plaza.png?v=1',
    flagstone: 'assets/terrain/town_flagstone.png?v=1',
    bridge: 'assets/terrain/town_bridge.png?v=1',
    water: 'assets/terrain/town_water.png?v=1'
  };
  const BLENDER_TEX = {};
  let blenderTexPending = Object.keys(BLENDER_TEX_FILES).length;
  let blenderTexReady = false;
  if (typeof Image !== 'undefined' && typeof document !== 'undefined') {
    Object.entries(BLENDER_TEX_FILES).forEach(([name, src]) => {
      const im = new Image();
      const finish = () => {
        blenderTexPending--;
        if (blenderTexPending <= 0) blenderTexReady = true;
      };
      im.onload = () => {
        try {
          const cv = document.createElement('canvas');
          cv.width = im.naturalWidth || 256;
          cv.height = im.naturalHeight || 256;
          const g = cv.getContext('2d');
          g.drawImage(im, 0, 0);
          const id = g.getImageData(0, 0, cv.width, cv.height);
          BLENDER_TEX[name] = { w: cv.width, h: cv.height, data: id.data };
        } catch (_) {}
        finish();
      };
      im.onerror = finish;
      im.src = src;
    });
  } else {
    blenderTexReady = true;
  }

  function sampleBlenderTex(tex, u, v, mult) {
    if (!tex) return 0;
    const w = tex.w, h = tex.h;
    const iu = ((Math.floor(u * w) % w) + w) % w;
    const iv = ((Math.floor(v * h) % h) + h) % h;
    const i = (iv * w + iu) << 2;
    const d = tex.data;
    const m = mult < 0.28 ? 0.28 : mult > 1.25 ? 1.25 : mult;
    let r = (d[i] * m) | 0;
    let g = (d[i + 1] * m) | 0;
    let b = (d[i + 2] * m) | 0;
    if (r > 255) r = 255;
    if (g > 255) g = 255;
    if (b > 255) b = 255;
    return 0xff000000 | (b << 16) | (g << 8) | r;
  }

  // Soft contact shadows around props, sampled from a coarse grid
  function buildOcclusion(map) {
    const R = 4;
    const gw = map.width * R + 1, gh = map.height * R + 1;
    const ao = new Float32Array(gw * gh);
    const SHAPES = {
      house: { hx: 1.06, hy: 0.84, rad: 0.55, str: 0.85 },
      shop_general: { hx: 2.05, hy: 1.48, rad: 0.65, str: 0.85 },
      shop_smithy: { hx: 2.05, hy: 1.48, rad: 0.65, str: 0.88 },
      shop_enchanter: { hx: 1.92, hy: 1.48, rad: 0.65, str: 0.85 },
      shop_attributes: { hx: 1.96, hy: 1.48, rad: 0.65, str: 0.85 },
      treasury: { hx: 2.08, hy: 1.5, rad: 0.65, str: 0.85 },
      town_wall: { r: 0.45, rad: 0.5, str: 0.55 },
      gate_tower: { r: 0.8, rad: 0.7, str: 0.7 },
      corner_keep: { r: 1, rad: 0.8, str: 0.7 },
      oak_tree: { r: 0.15, rad: 0.75, str: 0.55 },
      pine_tree: { r: 0.12, rad: 0.6, str: 0.5 },
      blossom_tree: { r: 0.16, rad: 0.75, str: 0.52 },
      market_stall: { r: 0.6, rad: 0.5, str: 0.45 },
      flower_bed: { r: 0.3, rad: 0.35, str: 0.4 },
      hedge: { r: 0.35, rad: 0.35, str: 0.45 },
      crates: { r: 0.3, rad: 0.35, str: 0.45 },
      barrel_stack: { r: 0.32, rad: 0.35, str: 0.45 },
      bench: { r: 0.25, rad: 0.3, str: 0.35 },
      well: { r: 0.5, rad: 0.45, str: 0.45 },
      stone_pillar: { r: 0.3, rad: 0.4, str: 0.45 },
      town_banner: { r: 0.2, rad: 0.3, str: 0.35 },
      weapon_rack: { r: 0.32, rad: 0.35, str: 0.42 },
      coal_pile: { r: 0.35, rad: 0.35, str: 0.48 },
      forge_hearth: { r: 0.45, rad: 0.45, str: 0.52 },
      rune_obelisk: { r: 0.35, rad: 0.42, str: 0.5 },
      brazier: { r: 0.25, rad: 0.32, str: 0.4 },
      hanging_lantern: { r: 0.18, rad: 0.28, str: 0.32 },
      signpost: { r: 0.2, rad: 0.28, str: 0.32 }
    };
    for (const o of map.obstacles || []) {
      const s = SHAPES[o.type];
      if (!s) continue;
      const ext = (s.hx || s.r) + s.rad, exty = (s.hy || s.r) + s.rad;
      const gx0 = Math.max(0, Math.floor((o.x - ext + 0.5) * R)), gx1 = Math.min(gw - 1, Math.ceil((o.x + ext + 0.5) * R));
      const gy0 = Math.max(0, Math.floor((o.y - exty + 0.5) * R)), gy1 = Math.min(gh - 1, Math.ceil((o.y + exty + 0.5) * R));
      for (let gy = gy0; gy <= gy1; gy++) {
        for (let gx = gx0; gx <= gx1; gx++) {
          const wx = gx / R - 0.5, wy = gy / R - 0.5;
          let d;
          if (s.hx) {
            const dx = Math.max(Math.abs(wx - o.x) - s.hx, 0), dy = Math.max(Math.abs(wy - o.y) - s.hy, 0);
            d = Math.hypot(dx, dy);
          } else {
            d = Math.max(0, Math.hypot(wx - o.x, wy - o.y) - s.r);
          }
          const k = Math.max(0, 1 - d / s.rad);
          const a = s.str * k * k;
          const i = gy * gw + gx;
          if (a > ao[i]) ao[i] = a;
        }
      }
    }
    return (wx, wy) => {
      const fx = (wx + 0.5) * R, fy = (wy + 0.5) * R;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      if (x0 < 0 || y0 < 0 || x0 >= gw - 1 || y0 >= gh - 1) return 0;
      const u = fx - x0, v = fy - y0, i = y0 * gw + x0;
      return (ao[i] * (1 - u) + ao[i + 1] * u) * (1 - v) + (ao[i + gw] * (1 - u) + ao[i + gw + 1] * u) * v;
    };
  }

  // Where a house's door ([x, z] on its street face) and chimney top ([x, y, z]) are, in
  // model units from its anchor: each of the 3D house builds has its own (townProps3D.js)
  function houseInfo(o) {
    const M = window.TownPropModels;
    return (M && M.houseInfo && M.houseInfo(o)) || { door: [-24, 36], chimney: [-28, 85.4, -12] };
  }

  // Worn dirt footpaths from each house door down to the street in front of it
  function buildFootpaths(map) {
    const buckets = new Map();
    const tileAt = (x, y) => (map.tiles[y] && map.tiles[y][x] !== undefined ? map.tiles[y][x] : -1);
    for (const o of map.obstacles || []) {
      if (o.type !== 'house' && !o.type.startsWith('shop_')) continue;
      const door = houseInfo(o).door;
      const dx = o.x + door[0] / TILE_PX, dy = o.y + door[1] / TILE_PX;
      const tx = Math.round(dx);
      let end = null;
      for (let k = 1; k <= 6; k++) {
        const ty = Math.round(dy) + k;
        if (PAVED.has(tileAt(tx, ty))) { end = ty - 0.5 + 0.12; break; }
      }
      if (end === null) continue;
      const seg = { x: dx, y0: dy, y1: end, seed: hash2(Math.round(o.x * 7), Math.round(o.y * 7)) * 10 };
      for (let ty = Math.floor(dy) - 1; ty <= Math.ceil(end) + 1; ty++) {
        for (let tx2 = tx - 1; tx2 <= tx + 1; tx2++) {
          const key = ty * 1000 + tx2;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(seg);
        }
      }
    }
    return (ix, iy, wx, wy) => {
      const list = buckets.get(iy * 1000 + ix);
      if (!list) return Infinity;
      let best = Infinity;
      for (const s of list) {
        if (wy < s.y0 - 0.05 || wy > s.y1) continue;
        const cx = s.x + 0.07 * Math.sin(wy * 3.6 + s.seed);
        const w = 0.15 + 0.05 * vnoise(wy * 3, s.seed);
        const d = Math.abs(wx - cx) / w;
        if (d < best) best = d;
      }
      return best;
    };
  }

  // Slowly varying noise precomputed on a coarse world grid (R samples per
  // tile) and interpolated, instead of evaluated for every texel
  function makeField(W, H, R, fn) {
    const gw = W * R + 1, gh = H * R + 1;
    const f = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) f[gy * gw + gx] = fn(gx / R - 0.5, gy / R - 0.5);
    return (wx, wy) => {
      const fx = Math.min(Math.max((wx + 0.5) * R, 0), gw - 1.001), fy = Math.min(Math.max((wy + 0.5) * R, 0), gh - 1.001);
      const x0 = fx | 0, y0 = fy | 0, u = fx - x0, v = fy - y0, i = y0 * gw + x0;
      return (f[i] * (1 - u) + f[i + 1] * u) * (1 - v) + (f[i + gw] * (1 - u) + f[i + gw + 1] * u) * v;
    };
  }

  // Generator: yields every few rows so the town can be painted over several frames
  function* generateGround(map) {
    const W = map.width, H = map.height;
    const tiles = map.tiles;
    const tileAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : tiles[y][x]);
    // (a yield between setup steps keeps each frame's slice short)
    const macroF = makeField(W, H, 4, (x, y) => fbm(x * 0.16, y * 0.16));
    yield;
    const fineF = makeField(W, H, 8, (x, y) => vnoise(x * 2.2, y * 2.2));
    yield;
    const dryF = makeField(W, H, 2, (x, y) => vnoise(x * 0.09 + 31.7, y * 0.09 + 11.3));
    const flowerF = makeField(W, H, 2, (x, y) => vnoise(x * 0.35 + 70, y * 0.35 + 13));
    const grimeF = makeField(W, H, 4, (x, y) => fbm(x * 0.3, y * 0.3));
    yield;
    const earthF = makeField(W, H, 8, (x, y) => fbm(x * 1.3, y * 1.3));
    yield;
    const minX = -(H - 1) * (TW / 2) - TW / 2, maxX = (W - 1) * (TW / 2) + TW / 2;
    const minY = -TH / 2, maxY = (W + H - 2) * (TH / 2) + TH / 2;
    const cw = maxX - minX, ch = maxY - minY;
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const cctx = canvas.getContext('2d');
    const img = cctx.createImageData(cw, ch);
    const px = new Uint32Array(img.data.buffer);
    const aoAt = buildOcclusion(map);
    yield;
    const pathAt = buildFootpaths(map);

    // distance from (wx, wy) to the nearest neighbouring tile matching pred
    const edgeDist = (ix, iy, wx, wy, pred) => {
      let best = Infinity;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const t = tileAt(ix + dx, iy + dy);
          if (t < 0 || !pred(t)) continue;
          const nx = ix + dx, ny = iy + dy;
          const ex = Math.max(nx - 0.5 - wx, 0, wx - nx - 0.5), ey = Math.max(ny - 0.5 - wy, 0, wy - ny - 0.5);
          const d = Math.hypot(ex, ey);
          if (d < best) best = d;
        }
      }
      return best;
    };
    const isSoft = t => t === GRASS || t === DIRT || t === CLIFF;
    const isHard = t => PAVED.has(t) || t === FLAGSTONE;
    // per tile: does any neighbour need edge blending? (skips most edge searches)
    const nbrFlags = (pred) => {
      const out = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          for (let dy = -1; dy <= 1 && !out[y * W + x]; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const t = tileAt(x + dx, y + dy);
              if ((dx || dy) && t >= 0 && pred(t)) { out[y * W + x] = 1; break; }
            }
          }
        }
      }
      return out;
    };
    const hardNbr = nbrFlags(isHard), softNbr = nbrFlags(isSoft);
    const waterNbr = nbrFlags(t => t === WATER);
    const plazaEdge = nbrFlags(t => t !== PLAZA);
    const fountain = (map.obstacles || []).find(o => o.type === 'fountain') || { x: W / 2, y: H / 2 };

    const tGrass = BLENDER_TEX.grass;
    const tCobble = BLENDER_TEX.cobble;
    const tPlaza = BLENDER_TEX.plaza;
    const tFlag = BLENDER_TEX.flagstone;
    const tBridge = BLENDER_TEX.bridge;
    const tWater = BLENDER_TEX.water;

    // Smooth sunlit travertine paving helper (backed by Blender 3D travertine slabs)
    const paving = (wx, wy, hs, hiEdge, loEdge, grain, ao) => {
      if (tPlaza) {
        let m = 0.96 + (macroF(wx * 0.7, wy * 0.7) - 0.5) * 0.14 - ao * 0.42;
        if (hiEdge) m += 0.09;
        else if (loEdge) m -= 0.11;
        return sampleBlenderTex(tPlaza, wx * 0.36, wy * 0.36, m);
      }
      let v = 3.3 + hs * 1.45 + grain * 0.28 - ao * 2.1;
      if (hiEdge) v += 0.72;
      else if (loEdge) v -= 0.78;
      return sample(SRAMPS.paving, v);
    };

    // Lush 3D Blender meadow grass with subtle sunlit macro patches & building AO
    const grass = (wx, wy, tx, ty, shade, ao) => {
      if (tGrass) {
        const m = macroF(wx * 0.65, wy * 0.65);
        const mult = 0.88 + (m - 0.5) * 0.24 - shade * 0.24 - ao * 0.46;
        return sampleBlenderTex(tGrass, wx * 0.34, wy * 0.34, mult);
      }
      const m = macroF(wx, wy);
      const fn = fineF(wx, wy);
      const dry = dryF(wx, wy);
      const h = hash2(tx, ty);
      if (h > 0.991 && shade < 0.3 && ao < 0.18 && flowerF(wx, wy) > 0.56) {
        return FLOWERS[Math.floor(hash2(tx + 3, ty) * FLOWERS.length)];
      }
      const tuft = (vnoise(wx * 5.4, wy * 5.4) - 0.5) * 0.55;
      let v = 1.6 + m * 3.1 + (fn - 0.5) * 0.9 + tuft - shade - ao * 2.5;
      if (dry > 0.62) {
        return sample(SRAMPS.sunGrass, v * 0.85 + (dry - 0.62) * 1.8);
      }
      return sample(SRAMPS.grass, v);
    };

    // Golden-sand training pit / worn footpath / warm riverbank soil
    const sandEarth = (wx, wy, tx, ty, ao, ringMark) => {
      const n = earthF(wx, wy);
      const h = hash2(tx + 11, ty + 5);
      if (h < 0.008) return PEBBLE;
      if (h < 0.015) return PEBBLE_DARK;
      let v = 2.4 + (n - 0.5) * 1.6 - ao * 2.0 + (ringMark || 0);
      return sample(SRAMPS.sand, v);
    };

    for (let ty = 0; ty < ch; ty++) {
      if ((ty & 7) === 0) yield;
      const Y = minY + ty + 0.5;
      for (let tx = 0; tx < cw; tx++) {
        const X = minX + tx + 0.5;
        const wx = (X / (TW / 2) + Y / (TH / 2)) / 2;
        const wy = (Y / (TH / 2) - X / (TW / 2)) / 2;
        const ix = Math.round(wx), iy = Math.round(wy);
        if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
        const t = tiles[iy][ix];
        const ao = aoAt(wx, wy);
        const grain = (hash2(tx, ty) - 0.5);
        let c;

        // Soft sandy/pebble riverbank rim along the Silverflow Canal & lakes
        const nearWater = t !== WATER && t !== BRIDGE && waterNbr[iy * W + ix];
        const dw = nearWater ? edgeDist(ix, iy, wx, wy, tt => tt === WATER) : Infinity;

        if (dw < 0.24 + vnoise(wx * 4.2, wy * 4.2) * 0.14 && t === GRASS) {
          c = sample(SRAMPS.shore, 1.4 + dw * 7.5 + (earthF(wx, wy) - 0.5) * 1.1 - ao * 1.6);
        } else if (t === GRASS) {
          const path = pathAt(ix, iy, wx, wy);
          const hard = hardNbr[iy * W + ix];
          const n = path < 2 || hard ? vnoise(wx * 5.2, wy * 5.2) : 0;
          if (path < 0.65 + n * 0.25) c = sandEarth(wx, wy, tx, ty, ao, -0.5);
          else if (path < 1.05 + n * 0.25) c = grass(wx, wy, tx, ty, 0.55, ao);
          else {
            const dp = hard ? edgeDist(ix, iy, wx, wy, isHard) : Infinity;
            c = grass(wx, wy, tx, ty, dp < 0.15 + n * 0.08 ? 0.55 : 0, ao);
          }
        } else if (t === COBBLE) {
          const soft = softNbr[iy * W + ix];
          const de = soft ? edgeDist(ix, iy, wx, wy, isSoft) : Infinity;
          const n = soft ? vnoise(wx * 4.8, wy * 4.8) : 0.5;
          if (de < 0.05 + n * 0.08) {
            c = grass(wx, wy, tx, ty, 0.5, ao);
          } else if (de < 0.17) {
            // Carved warm limestone curbstone along avenue edges
            const cur = ((wx + wy) * 1.35) % 1;
            c = cur < 0.06
              ? sample(SRAMPS.mortar, 0.8 - ao)
              : sample(SRAMPS.sandstone, 2.5 + hash2(Math.floor((wx + wy) * 1.35), 9) * 0.9 + (de < 0.10 ? 0.5 : -0.3) - ao * 2.0);
          } else {
            // Rich royal carpets at Olaf's Emporium, Royal Bank, and Jerry's Valor Hall doorways
            const onBankCarpet = wx >= 13.05 && wx <= 14.15 && wy >= 14.3 && wy <= 16.4;
            const onEmporiumCarpet = wx >= 25.25 && wx <= 26.35 && wy >= 14.5 && wy <= 16.9;
            const onGuildCarpet = wx >= 34.95 && wx <= 36.05 && wy >= 27.6 && wy <= 29.8;
            if (onBankCarpet || onEmporiumCarpet || onGuildCarpet) {
              const rx0 = onBankCarpet ? 13.05 : onEmporiumCarpet ? 25.25 : 34.95;
              const lu = (wx - rx0) / 1.1;
              const edgeU = Math.min(lu, 1 - lu);
              const rRamp = onGuildCarpet ? SRAMPS.rugBlue : SRAMPS.rugRed;
              c = edgeU < 0.14
                ? sample(SRAMPS.brass, 3.0 + grain * 0.35 - ao * 1.5)
                : sample(rRamp, 2.3 + grain * 0.3 - ao * 1.8);
            } else if (tCobble) {
              // Blender 3D sculpted rounded medieval cobblestones in true world-space isometric projection
              const grime = (grimeF(wx * 0.75, wy * 0.75) - 0.5) * 0.16;
              const mult = 0.94 + grime - ao * 0.44;
              c = sampleBlenderTex(tCobble, wx * 0.38, wy * 0.38, mult);
            } else {
              // Fallback procedural paving
              const scaleU = 1.35, scaleV = 1.35;
              const gv = wy * scaleV;
              const row = Math.floor(gv);
              const fv = gv - row;
              const gu = wx * scaleU + (row & 1) * 0.5;
              const col = Math.floor(gu);
              const fu = gu - col;
              const seam = 0.065;
              if (fu < seam || fv < seam) {
                c = de < 0.55 && n > 0.42
                  ? sample(SRAMPS.moss, 1.0 + n * 0.8 - ao * 1.4)
                  : sample(SRAMPS.mortar, 1.1 + grain * 0.3 - ao * 1.4);
              } else {
                const hs = hash2(col * 19 + 3, row * 31 + 7);
                const grime = (grimeF(wx, wy) - 0.5) * 1.15;
                let val = 2.85 + hs * 1.65 + grime + grain * 0.25 - ao * 2.3;
                if (fu < seam + 0.09 || fv < seam + 0.09) val += 0.65;
                else if (fu > 0.91 || fv > 0.91) val -= 0.65;
                c = sample(SRAMPS.sandstone, val);
              }
            }
          }
        } else if (t === FLAGSTONE) {
          const inForge = wx >= 8.5 && wx <= 16.5 && wy >= 21.5 && wy <= 28.5;
          const inArcane = wx >= 21.5 && wx <= 28.5 && wy >= 21.5 && wy <= 28.5;
          const inSanctuary = wx >= 32.5 && wy >= 12.5 && wy <= 23.5;

          const dHearth = inForge ? Math.hypot(wx - 9.8, wy - 26.8) : 99;
          const dRune = inArcane ? Math.hypot(wx - 24.9, wy - 27.1) : 99;
          const dRift = inSanctuary ? Math.hypot(wx - 35.8, wy - 15.2) : 99;

          if (inForge && dHearth < 1.9) {
            c = sample(SRAMPS.ember, Math.max(0, 2.2 - dHearth * 1.0) + grain * 0.2);
          } else if (inArcane && (Math.abs(dRune - 1.35) < 0.09 || Math.abs(dRune - 0.72) < 0.07)) {
            c = sample(SRAMPS.brass, 3.2 + grain * 0.3 - ao * 1.2);
          } else if (inSanctuary && Math.abs(dRift - 2.1) < 0.12) {
            c = sample(SRAMPS.manaVein, 2.2 + grain * 0.3 - ao);
          } else if (tFlag) {
            const grime = (grimeF(wx * 0.7, wy * 0.7) - 0.5) * 0.16;
            const mult = (inForge ? 0.86 : 0.96) + grime - ao * 0.44;
            c = sampleBlenderTex(tFlag, wx * 0.36, wy * 0.36, mult);
          } else {
            c = sample(SRAMPS.runeSlate, 1.8 - ao * 1.8);
          }
        } else if (t === BRIDGE) {
          // Detect whether this bridge runs E-W (water N/S) or N-S (water E/W)
          const waterNS = tileAt(ix, iy - 1) === WATER || tileAt(ix, iy + 1) === WATER;
          const along = waterNS ? wx : wy;
          const across = waterNS ? wy : wx;
          const side = edgeDist(ix, iy, wx, wy, tt => tt === WATER);
          if (side < 0.11) {
            c = sample(SRAMPS.wood, 0.55 + (side < 0.05 ? 0.6 : 0) - ao * 1.4);
          } else if (tBridge) {
            c = sampleBlenderTex(tBridge, along * 0.42, across * 0.42, 0.96 - ao * 0.42);
          } else {
            const r = Math.floor(along * 4.2);
            const fv = along * 4.2 - r;
            c = fv < 0.09 ? sample(SRAMPS.wood, 0.25) : sample(SRAMPS.wood, 2.5 + hash2(r, 7) * 1.5 - ao * 1.8);
          }
        } else if (t === PLAZA) {
          const de = plazaEdge[iy * W + ix] ? edgeDist(ix, iy, wx, wy, tt => tt !== PLAZA) : Infinity;
          if (wx > 31) {
            // East Portal Sanctuary: midnight runic slate with luminous ember-gold ritual circle
            const dr = Math.hypot(wx - 37.0, wy - 20.3);
            const ang = Math.atan2(wy - 20.3, wx - 37.0);
            const spoke = Math.abs(Math.sin(ang * 4)) < 0.065 && dr > 1.25 && dr < 3.15;
            if (de < 0.16) {
              c = sample(SRAMPS.runeSlate, 1.0 + (de < 0.05 ? 0.8 : 0) - ao * 1.6);
            } else if (Math.abs(dr - 1.45) < 0.12 || Math.abs(dr - 2.95) < 0.12 || spoke) {
              c = sample(SRAMPS.ember, 2.8 + grain * 0.4 - ao * 1.2);
            } else if (tFlag) {
              c = sampleBlenderTex(tFlag, wx * 0.36, wy * 0.36, 0.88 - ao * 0.42);
            } else {
              c = sample(SRAMPS.runeSlate, 2.1 - ao * 1.8);
            }
          } else {
            // Grand Circular Citadel Plaza: Blender travertine marble, gold compass rose & sapphire mana inlay
            const r = Math.hypot(wx - fountain.x, wy - fountain.y);
            const ang = Math.atan2(wy - fountain.y, wx - fountain.x);
            const starRay = r > 1.9 && r < 5.05 && Math.abs(Math.sin(ang * 4)) < (0.12 * (1 - (r - 1.9) / 3.8));
            if (de < 0.18) {
              const joint = ((wx + wy) * 1.5) % 1;
              c = joint < 0.06
                ? sample(SRAMPS.mortar, 0.7)
                : sample(SRAMPS.paving, 1.3 + hash2(Math.floor((wx + wy) * 1.5), 5) * 0.8 + (de < 0.06 ? 0.6 : 0) - ao * 1.8);
            } else if (Math.abs(r - 2.25) < 0.09) {
              c = sample(SRAMPS.manaVein, 2.1 + grain * 0.25 - ao * 1.2);
            } else if (Math.abs(r - 3.35) < 0.12 || Math.abs(r - 5.15) < 0.12 || starRay) {
              const ringOff = Math.abs(r - 3.35) < 0.12 ? r - 3.35 : Math.abs(r - 5.15) < 0.12 ? r - 5.15 : 0;
              c = sample(SRAMPS.brass, 3.1 - ringOff * 7 + grain * 0.3 - ao * 1.4);
            } else {
              const band = Math.floor(r / 0.65), fr = r / 0.65 - band;
              const segs = Math.max(8, Math.floor((Math.PI * 2 * (band + 0.5) * 0.65) / 0.62));
              const angSeg = (ang / (Math.PI * 2) + 1 + band * 0.31) * segs;
              const seg = Math.floor(angSeg), fa = angSeg - seg;
              const arc = (Math.PI * 2 * r) / segs;
              if (fr < 0.065 || fa * arc < 0.038 || (1 - fa) * arc < 0.02) {
                c = sample(SRAMPS.mortar, 1.35 - ao * 1.2);
              } else {
                c = paving(wx, wy, hash2(seg, band * 13 + 1), fr < 0.18, fr > 0.88, grain, ao);
              }
            }
          }
        } else if (t === DIRT) {
          // Sunlit golden-sand Training Arena around the Training Dummy (14.0, 21.0)
          const dArena = Math.hypot(wx - 14.0, wy - 21.0);
          if (Math.abs(dArena - 2.15) < 0.18) {
            c = sample(SRAMPS.sandstone, 2.2 + grain * 0.3 - ao * 1.6);
          } else {
            const ringMark = Math.abs(dArena - 1.25) < 0.08 ? 0.85 : 0;
            c = sandEarth(wx, wy, tx, ty, ao, ringMark);
          }
        } else if (t === CLIFF) {
          c = sample(SRAMPS.rock, 1.8 + (fbm(wx * 1.1, wy * 1.1) - 0.5) * 2.2 + grain * 0.3);
        } else if (t === WATER && tWater) {
          // Blender 3D canal water with recessed stone embankment edge & depth shadow near banks
          const dLand = edgeDist(ix, iy, wx, wy, tt => tt !== WATER && tt !== BRIDGE);
          if (dLand < 0.12) {
            c = sample(SRAMPS.mortar, 0.9 + (dLand < 0.05 ? 0.6 : 0) - ao * 1.2);
          } else {
            const bankShade = dLand < 0.42 ? 0.78 + ((dLand - 0.12) / 0.30) * 0.22 : 1.0;
            c = sampleBlenderTex(tWater, wx * 0.32, wy * 0.32, bankShade * (0.98 - ao * 0.25));
          }
        } else {
          continue;
        }
        px[ty * cw + tx] = c;
      }
    }
    cctx.putImageData(img, 0, 0);
    return { canvas, minX, minY };
  }

  // The town map is the same every session, and baking its ground is seconds of
  // work on a slow PC, so finished textures are kept: in memory by content (the
  // server sends a fresh map object on every zone change) and in IndexedDB
  // across sessions. The key covers the tiles, the props and the painter's own
  // source, so editing either one bakes a fresh texture.
  const GROUND_DB = 'slop_ground_cache', GROUND_STORE = 'tex';
  const groundByKey = new Map();
  let painterHash = null;
  function strHash(s, h) {
    h = h >>> 0 || 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function groundKey(map) {
    if (painterHash === null) painterHash = strHash('blender_terrain_v1|' + generateGround.toString() + buildOcclusion.toString() + buildFootpaths.toString());
    let h = strHash(map.width + 'x' + map.height, painterHash);
    for (const row of map.tiles) h = strHash(row.join(','), h);
    for (const o of map.obstacles || []) h = strHash(o.type + '@' + o.x + ',' + o.y, h);
    return 'g' + h.toString(36);
  }
  function groundDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(GROUND_DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(GROUND_STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  function loadGround(key) {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return groundDb().then(db => new Promise(resolve => {
      const req = db.transaction(GROUND_STORE, 'readonly').objectStore(GROUND_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    })).then(rec => {
      if (!rec || !rec.blob) return null;
      return createImageBitmap(rec.blob).then(bmp => {
        const canvas = document.createElement('canvas');
        canvas.width = bmp.width;
        canvas.height = bmp.height;
        canvas.getContext('2d').drawImage(bmp, 0, 0);
        if (bmp.close) bmp.close();
        return { canvas, minX: rec.minX, minY: rec.minY };
      });
    }).catch(() => null);
  }
  function saveGround(key, tex) {
    if (typeof indexedDB === 'undefined' || !tex.canvas.toBlob) return;
    // PNG encoding runs off the main thread; only this town's latest bake is kept
    tex.canvas.toBlob(blob => {
      if (!blob) return;
      groundDb().then(db => {
        const store = db.transaction(GROUND_STORE, 'readwrite').objectStore(GROUND_STORE);
        store.clear();
        store.put({ blob, minX: tex.minX, minY: tex.minY }, key);
      }).catch(() => {});
    }, 'image/png');
  }

  // Returns the finished texture, or null while it is still being painted (or
  // read back from the cache): each call spends at most budgetMs baking, so
  // entering town never stalls. budgetMs 0 only asks whether it is ready.
  const groundJobs = new WeakMap();
  function groundTexture(map, budgetMs = 6) {
    if (!map || !map.tiles) return null;
    if (!blenderTexReady) return null;
    const version = map._tilesVersion || 0;
    let job = groundJobs.get(map);
    if (!job || job.version !== version) {
      const key = groundKey(map);
      job = { version, key, it: null, tex: groundByKey.get(key) || null, loading: false };
      groundJobs.set(map, job);
      if (!job.tex) {
        // try the saved bake first; start painting only if there is none
        job.loading = true;
        loadGround(key).then(tex => {
          job.loading = false;
          if (tex && !job.tex) { job.tex = tex; groundByKey.set(key, tex); }
        });
      }
    }
    if (job.tex || job.loading) return job.tex;
    if (!job.it) job.it = generateGround(map);
    const t0 = performance.now();
    while (performance.now() - t0 < budgetMs) {
      const step = job.it.next();
      if (step.done) {
        job.tex = step.value;
        groundByKey.set(job.key, job.tex);
        saveGround(job.key, job.tex);
        break;
      }
    }
    return job.tex;
  }

  // ---------------------------------------------------------------- pixel painter
  // Material grid -> shaded, outlined pixel sprite (lit from the top-left).
  function paintSprite(W, H, palette, outline, draw) {
    const grid = new Array(W * H).fill(null);
    const flat = new Map();
    const mats = {};
    for (const [name, col] of Object.entries(palette)) {
      const c = rgb(col);
      const mix = (t) => c.map(v => Math.round(t >= 0 ? v + (255 - v) * t : v * (1 + t)));
      mats[name] = { b: c, l: mix(0.25), d: mix(-0.3) };
    }
    const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? y * W + x : -1);
    const api = {
      set(x, y, m) { const i = at(x, y); if (i >= 0) { grid[i] = m; flat.delete(i); } },
      clear(x, y) { const i = at(x, y); if (i >= 0) { grid[i] = null; flat.delete(i); } },
      fill(x0, y0, x1, y1, m) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) api.set(x, y, m); },
      dot(x, y, col) { const i = at(x, y); if (i >= 0) { grid[i] = '*'; flat.set(i, typeof col === 'string' ? rgb(col) : col); } }
    };
    draw(api);
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const sctx = canvas.getContext('2d');
    const img = sctx.createImageData(W, H);
    const out = rgb(outline);
    const cell = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? null : grid[y * W + x]);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x, m = grid[i];
        let col = null;
        if (m === null) {
          if (cell(x - 1, y) || cell(x + 1, y) || cell(x, y - 1) || cell(x, y + 1)) col = out;
        } else if (flat.has(i)) col = flat.get(i);
        else {
          const t = mats[m];
          if (cell(x, y - 1) === null || cell(x - 1, y) === null) col = t.l;
          else if (cell(x + 1, y) !== m || cell(x, y + 1) !== m) col = t.d;
          else col = t.b;
        }
        if (!col) continue;
        img.data.set([col[0], col[1], col[2], 255], i * 4);
      }
    }
    sctx.putImageData(img, 0, 0);
    return canvas;
  }

  // ---------------------------------------------------------------- trees
  // Procedural pixel trees: shaded leaf clusters (oak) or jagged tiers (pine).
  // Trunk and crown are separate canvases so the crown can sway.
  const LEAVES = ramp(['#132a17', '#1a3a1e', '#224a25', '#2c5c2c', '#376e33', '#46813b', '#589346', '#6ea653']);
  const NEEDLES = ramp(['#0e2216', '#132e1d', '#1a3b25', '#21492d', '#2a5836', '#35683f', '#427949']);
  const BARK = ramp(['#24170f', '#352318', '#4a3222', '#5f432e']);
  const treeCache = new Map();

  function rasterTree(W, H, fn, outlineHex) {
    const px = new Uint32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = fn(x, y); if (c) px[y * W + x] = c; }
    const out = pack(rgb(outlineHex));
    const lined = px.slice();
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (px[y * W + x]) continue;
        const n = (x > 0 && px[y * W + x - 1]) || (x < W - 1 && px[y * W + x + 1]) || (y > 0 && px[(y - 1) * W + x]) || (y < H - 1 && px[(y + 1) * W + x]);
        if (n) lined[y * W + x] = out;
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const cctx = canvas.getContext('2d');
    const img = cctx.createImageData(W, H);
    new Uint32Array(img.data.buffer).set(lined);
    cctx.putImageData(img, 0, 0);
    return canvas;
  }

  function treeSprite(type, variant) {
    // isometric 3D trees from pixelProps.js (loaded after this file, so looked up when first drawn)
    if (window.PixelProps && window.PixelProps.isoTree) return window.PixelProps.isoTree(type, variant);
    const key = `${type}|${variant}`;
    if (treeCache.has(key)) return treeCache.get(key);
    const seed = variant * 101 + (type === 'pine_tree' ? 7 : 3);
    let spr;
    if (type === 'pine_tree') {
      const W = 40, H = 82, ax = 20, ay = 80;
      const trunk = rasterTree(W, H, (x, y) => {
        if (y < 66 || y > 79) return 0;
        const dx = x - ax + 0.5;
        if (Math.abs(dx) > 2.5) return 0;
        return quant(BARK, 2 - dx * 0.6 + (hash2(x, y + seed) - 0.5), x, y);
      }, '#140d08');
      const tiers = [[6, 30, 9], [20, 46, 13], [34, 61, 16], [48, 72, 18]];
      const crown = rasterTree(W, H, (x, y) => {
        const dx = x - ax + 0.5;
        for (let k = tiers.length - 1; k >= 0; k--) {
          const [y0, y1, hw] = tiers[k];
          const jag = (hash2(x * 3 + k, seed) < 0.5 ? 1 : 0) + ((x + k) % 3 === 0 ? 2 : 0);
          if (y < y0 || y > y1 - jag) continue;
          const f = (y - y0) / (y1 - y0);
          const half = 1 + f * hw;
          if (Math.abs(dx) > half) continue;
          const v = 2.6 - (dx / half) * 1.8 - f * 1.4 + (hash2(x + seed, y) - 0.5) * 1.2 + (k === 0 ? 0.6 : 0);
          return quant(NEEDLES, v, x, y);
        }
        return 0;
      }, '#081510');
      spr = { trunk, crown, ax, ay };
    } else {
      const W = 60, H = 80, ax = 30, ay = 78;
      const blobs = [];
      const rnd = (i) => hash2(i * 13 + seed, seed * 7 + i);
      blobs.push({ x: 30, y: 32, r: 15 });
      for (let i = 0; i < 11; i++) {
        const a = rnd(i) * Math.PI * 2, d = 0.35 + rnd(i + 40) * 0.6;
        blobs.push({ x: 30 + Math.cos(a) * 17 * d, y: 30 + Math.sin(a) * 14 * d - 3, r: 7 + rnd(i + 80) * 5 });
      }
      const L = [-0.55, -0.68, 0.48];
      const trunk = rasterTree(W, H, (x, y) => {
        if (y < 40 || y > 77) return 0;
        const dx = x - ax + 0.5;
        const flare = y > 72 ? (y - 72) * 0.9 : 0;
        if (Math.abs(dx) > 3.2 + flare) return 0;
        // a fork into two limbs inside the crown
        return quant(BARK, 2.1 - dx * 0.45 + (hash2(x + seed, y * 3) < 0.18 ? -1 : 0), x, y);
      }, '#140d08');
      const crown = rasterTree(W, H, (x, y) => {
        let best = 0, bb = null;
        for (const b of blobs) {
          const k = 1 - ((x - b.x) ** 2 + (y - b.y) ** 2) / (b.r * b.r);
          if (k > best) { best = k; bb = b; }
        }
        if (!bb) return 0;
        const nx = (x - bb.x) / bb.r, ny = (y - bb.y) / bb.r, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const lit = nx * L[0] + ny * L[1] + nz * L[2];
        const v = 1.2 + lit * 4.2 + (32 - y) / 26 + (hash2(x * 5 + seed, y * 3) - 0.5) * 1.3;
        return quant(LEAVES, v, x, y);
      }, '#0b1a0e');
      spr = { trunk, crown, ax, ay };
    }
    treeCache.set(key, spr);
    return spr;
  }

  // ---------------------------------------------------------------- critter sprites
  const spriteCache = new Map();
  const cached = (key, make) => {
    if (!spriteCache.has(key)) spriteCache.set(key, make());
    return spriteCache.get(key);
  };

  // pigeon, facing right: 'stand' | 'peck' | 'flyUp' | 'flyDown'
  function pigeonSprite(pose) {
    return cached('pigeon|' + pose, () => paintSprite(15, 11, {
      body: '#8d91a0', wing: '#a6aab6', bar: '#4f5361', tail: '#5d6170', neck: '#3f8a72', neck2: '#7b5a96', head: '#9599a8'
    }, '#22202a', ({ fill, set, clear, dot }) => {
      const flying = pose === 'flyUp' || pose === 'flyDown';
      fill(3, 5, 10, 8, 'body');
      clear(3, 8);
      fill(0, 5, 2, 6, 'tail');
      if (!flying) {
        fill(4, 5, 8, 6, 'wing');
        set(6, 6, 'bar');
        set(8, 6, 'bar');
        dot(6, 9, '#d88f6f');
        dot(8, 9, '#d88f6f');
        dot(5, 10, '#d88f6f');
        dot(9, 10, '#d88f6f');
      } else if (pose === 'flyUp') {
        fill(5, 1, 7, 4, 'wing');
        fill(6, 0, 7, 0, 'wing');
        set(7, 3, 'bar');
      } else {
        fill(5, 8, 7, 10, 'wing');
        set(6, 9, 'bar');
      }
      if (pose === 'peck') {
        fill(10, 6, 11, 7, 'neck');
        set(11, 7, 'neck2');
        fill(11, 8, 13, 9, 'head');
        dot(13, 8, '#f08a2c');
        dot(14, 9, '#3a3540');
      } else {
        fill(9, 3, 10, 5, 'neck');
        set(9, 5, 'neck2');
        set(10, 5, 'neck2');
        fill(10, 1, 12, 3, 'head');
        clear(12, 1);
        dot(12, 2, '#f08a2c');
        dot(13, 3, '#3a3540');
      }
    }));
  }

  const CAT_COATS = [
    { fur: '#d98a3d', dark: '#a85f22', chest: '#f3e2c4' },  // ginger tabby
    { fur: '#7d808a', dark: '#565963', chest: '#e6e2da' },  // grey
    { fur: '#2f2b35', dark: '#1f1c24', chest: '#e9e5dc' }   // tuxedo
  ];
  // sitting cat facing the viewer, head turned right; tail frame 0/1, blink
  function catSprite(coat, tail, blink) {
    const c = CAT_COATS[coat];
    return cached(`cat|${coat}|${tail}|${blink}`, () => paintSprite(15, 15, {
      fur: c.fur, dark: c.dark, chest: c.chest
    }, '#1a161d', ({ fill, set, clear, dot }) => {
      // body and haunches
      fill(2, 7, 9, 13, 'fur');
      fill(1, 10, 10, 13, 'fur');
      clear(1, 10);
      clear(10, 10);
      fill(4, 8, 6, 12, 'chest');
      dot(4, 13, c.chest);
      dot(6, 13, c.chest);
      // head with ears
      fill(2, 2, 8, 6, 'fur');
      clear(2, 2);
      clear(8, 2);
      set(2, 1, 'fur');
      set(3, 1, 'fur');
      set(7, 1, 'fur');
      set(8, 1, 'fur');
      set(2, 0, 'fur');
      set(8, 0, 'fur');
      dot(3, 2, '#e8a0a8');
      dot(7, 2, '#e8a0a8');
      for (const x of [4, 6]) set(x, 2, 'dark');
      set(1, 11, 'dark');
      set(9, 9, 'dark');
      fill(4, 5, 6, 6, 'chest');
      if (blink) {
        dot(3, 4, c.dark);
        dot(7, 4, c.dark);
      } else {
        dot(3, 4, '#b6e05c');
        dot(7, 4, '#b6e05c');
      }
      dot(5, 5, '#e3949a');
      // tail curling around the side
      if (tail === 0) {
        fill(10, 12, 12, 13, 'fur');
        set(13, 12, 'fur');
        set(13, 11, 'dark');
      } else {
        fill(10, 12, 11, 13, 'fur');
        set(12, 11, 'fur');
        set(12, 10, 'fur');
        set(13, 9, 'dark');
      }
    }));
  }

  // dog, side view facing right: frame 0-3 walk cycle, 4 = sitting
  function dogSprite(frame, wag) {
    return cached(`dog|${frame}|${wag}`, () => paintSprite(20, 15, {
      fur: '#a8723f', dark: '#6e4522', light: '#d2a26a', white: '#efe6d6', ear: '#5c391c'
    }, '#1c140e', ({ fill, set, clear, dot }) => {
      const sit = frame === 4;
      // tail
      if (wag) { set(3, 4, 'fur'); set(2, 3, 'fur'); set(1, 2, 'light'); } else { set(3, 5, 'fur'); set(2, 4, 'fur'); set(1, 4, 'light'); }
      if (sit) {
        fill(4, 7, 11, 11, 'fur');
        fill(5, 11, 10, 12, 'fur');
        fill(12, 5, 14, 12, 'fur');
        fill(13, 7, 14, 11, 'white');
        fill(12, 12, 13, 13, 'dark');
        fill(5, 13, 7, 13, 'dark');
      } else {
        fill(4, 6, 13, 10, 'fur');
        fill(6, 10, 12, 10, 'light');
        fill(12, 5, 14, 10, 'fur');
        fill(13, 7, 14, 10, 'white');
        // legs: back pair at 5/7, front pair at 11/13; they scissor through the cycle
        const off = [[1, -1, 1, -1], [0, 0, 0, 0], [-1, 1, -1, 1], [0, 0, 0, 0]][frame];
        const lift = [[0, 1, 0, 1], [0, 0, 0, 0], [1, 0, 1, 0], [0, 0, 0, 0]][frame];
        [5, 7, 11, 13].forEach((lx, i) => {
          const x = lx + off[i];
          fill(x, 11, x, 13 - lift[i], i % 2 ? 'dark' : 'fur');
        });
      }
      // head
      const hy = sit ? 0 : 1;
      fill(13, hy + 1, 16, hy + 4, 'fur');
      fill(17, hy + 3, 18, hy + 4, 'light');
      dot(18, hy + 3, '#16110e');
      dot(15, hy + 2, '#16110e');
      fill(13, hy + 1, 13, hy + 4, 'ear');
      set(14, hy, 'ear');
      clear(16, hy + 1);
      if (sit || frame % 2) dot(17, hy + 5, '#e4788a');
    }));
  }

  // ---------------------------------------------------------------- ambience
  const worldToScreen = (R, x, y, z = 0) => Isometric.worldToScreen(x, y, z, R.camera, R.viewW, R.viewH);
  const onScreen = (R, s, m = 80) => s.x > -m && s.y > -m && s.x < R.viewW + m && s.y < R.viewH + m;
  const WIND = { x: 0.16, y: -0.1 }; // tiles per second
  // Ambient wandering townsfolk sprites (small pixel-art citizens matching town scale)
  const VILLAGER_OUTFITS = [
    { h: '#5a3a22', t: '#c2410c', p: '#3f3f46', s: '#f1c6a0', hat: '#eab308' }, // baker / merchant
    { h: '#2e221b', t: '#1d4ed8', p: '#334155', s: '#e8b994', hat: null },      // town guard / courier
    { h: '#b45309', t: '#15803d', p: '#44403c', s: '#f4ceb0', hat: null },      // florist / villager
    { h: '#451a03', t: '#7e22ce', p: '#312e81', s: '#ecc19f', hat: '#6b21a8' }, // scholar
    { h: '#f5f5f4', t: '#991b1b', p: '#292524', s: '#e6b896', hat: null },      // elder
    { h: '#78350f', t: '#0f766e', p: '#3f3f46', s: '#f2cba9', hat: '#d97706' }  // traveling bard
  ];
  function villagerSprite(outfitIdx, step, wave) {
    const key = `villager|${outfitIdx}|${step}|${wave}`;
    return cached(key, () => {
      const o = VILLAGER_OUTFITS[outfitIdx % VILLAGER_OUTFITS.length];
      const pal = { h: o.h, t: o.t, p: o.p, s: o.s, b: '#2a1c14', k: o.hat || o.h };
      return paintSprite(14, 22, pal, '#16110e', set => {
        const ly = step === 1 ? -1 : 0, ry = step === 2 ? -1 : 0;
        // boots & trousers
        set(4, 19 + ly, 'b'); set(5, 19 + ly, 'b'); set(8, 19 + ry, 'b'); set(9, 19 + ry, 'b');
        for (let y = 15; y <= 18; y++) { set(4, y + (y > 16 ? ly : 0), 'p'); set(5, y + (y > 16 ? ly : 0), 'p'); set(8, y + (y > 16 ? ry : 0), 'p'); set(9, y + (y > 16 ? ry : 0), 'p'); }
        // tunic body
        for (let y = 10; y <= 15; y++) for (let x = 4; x <= 9; x++) set(x, y, 't');
        // arms (wave raises right arm!)
        set(3, 11, 't'); set(3, 12, 't'); set(3, 13, 's');
        if (wave) { set(10, 10, 't'); set(11, 9, 't'); set(11, 8, 's'); }
        else { set(10, 11, 't'); set(10, 12, 't'); set(10, 13, 's'); }
        // head
        for (let y = 4; y <= 9; y++) for (let x = 4; x <= 9; x++) set(x, y, 's');
        // hair & optional hat
        for (let x = 4; x <= 9; x++) set(x, 4, 'h');
        set(4, 5, 'h'); set(4, 6, 'h'); set(9, 5, 'h');
        if (o.hat) {
          for (let x = 3; x <= 10; x++) set(x, 3, 'k');
          for (let x = 4; x <= 9; x++) set(x, 2, 'k');
        }
        // eyes
        set(6, 7, 'b'); set(8, 7, 'b');
      });
    });
  }

  const BUTTERFLY_COLOURS = [['#f8f4e6', '#b8b2a0'], ['#f7d24a', '#b8901c'], ['#f08a3c', '#a4521a'], ['#8fb8f0', '#4a6fb0'], ['#e88ad0', '#a24c8c']];

  class Ambience {
    constructor(map) {
      this.map = map;
      this.time = 0;
      const obs = map.obstacles || [];
      this.houses = obs.filter(o => o.type === 'house' || o.type === 'shop_general' || o.type === 'shop_smithy').map(o => {
        // chimney top on the 3D house / shop, through the 30 deg tilt
        const { door, chimney: ch } = houseInfo(o);
        return {
          o, door, isForge: o.type === 'shop_smithy',
          cx: o.x + ch[0] / TILE_PX, cy: o.y + ch[2] / TILE_PX, cz: (ch[1] * Math.cos(Math.PI / 6)) / TH,
          timer: hash2(Math.round(o.x * 10), Math.round(o.y * 10)) * 0.6
        };
      });
      this.enchanterShop = obs.find(o => o.type === 'shop_enchanter') || null;
      this.arcaneMotes = [];
      this.oaks = obs.filter(o => o.type === 'oak_tree').map(o => ({ o, timer: 1 + hash2(Math.round(o.x * 9), Math.round(o.y * 9)) * 5 }));
      this.blossoms = obs.filter(o => o.type === 'blossom_tree').map(o => ({ o, timer: 0.4 + hash2(Math.round(o.x * 11), Math.round(o.y * 11)) * 2.4 }));
      this.forges = obs.filter(o => o.type === 'forge_hearth' || o.type === 'blacksmith' || o.type === 'shop_smithy').map(o => ({ o, timer: 0.2 + hash2(Math.round(o.x * 7), Math.round(o.y * 7)) * 0.6 }));
      this.fountain = obs.find(o => o.type === 'fountain') || null;
      this.lights = obs.filter(o =>
        o.type === 'lamp_post' || o.type === 'hanging_lantern' || o.type === 'forge_hearth' || o.type === 'brazier' || o.type === 'rune_obelisk' ||
        o.type === 'shop_general' || o.type === 'shop_smithy' || o.type === 'shop_enchanter' || o.type === 'shop_attributes' || o.type === 'treasury'
      ).map(o => ({
        x: o.door ? o.door.x : o.x,
        y: o.door ? o.door.y + 0.35 : o.y,
        type: o.type, variant: o.variant || 0,
        phase: hash2(Math.round(o.x * 13), Math.round(o.y * 13)) * 10
      }));
      this.buntings = [
        { x0: 17.4, y0: 15.6, x1: 23.6, y1: 15.6, z: 2.55 }, // North plaza entrance
        { x0: 17.4, y0: 25.3, x1: 23.6, y1: 25.3, z: 2.55 }, // South plaza entrance
        { x0: 15.6, y0: 17.4, x1: 15.6, y1: 23.6, z: 2.55 }, // West plaza entrance
        { x0: 25.3, y0: 17.4, x1: 25.3, y1: 23.6, z: 2.55 }  // East plaza entrance
      ];
      // 10 wandering townsfolk strolling between plaza, market promenade & themed shop entrances
      const POIS = [
        [20.0, 17.4], [22.6, 20.0], [17.4, 20.0], [20.0, 22.8],  // fountain plaza ring
        [25.8, 16.5], [29.4, 18.2], [28.6, 22.8],                // Olaf's Emporium & stalls
        [13.5, 27.6], [16.8, 22.4],                              // Brom's Ironworks yard
        [25.6, 28.0],                                            // Valka's Arcane Sanctum
        [35.1, 28.6], [33.0, 20.5],                              // Jerry's Valor Hall & dungeon road
        [16.8, 13.8], [13.2, 18.0]                               // Royal Treasury & west market
      ];
      this.villagers = [];
      for (let i = 0; i < 10; i++) {
        const start = POIS[i % POIS.length];
        const next = POIS[(i + 3) % POIS.length];
        this.villagers.push({
          x: start[0] + (hash2(i, 41) - 0.5) * 0.6,
          y: start[1] + (hash2(i, 42) - 0.5) * 0.6,
          tx: next[0], ty: next[1],
          speed: 0.72 + hash2(i, 43) * 0.35,
          outfit: i % VILLAGER_OUTFITS.length,
          pause: hash2(i, 44) * 2.5,
          phase: hash2(i, 45) * 12,
          flip: false,
          emote: i % 4 === 0 ? 'note' : i % 4 === 1 ? 'spark' : 'dot',
          pois: POIS
        });
      }
      this.portals = obs.filter(o => o.type === 'portal' || o.type === 'field_portal').map(o => ({
        x: o.x, y: o.y, id: o.id, color: o.color || (o.id === 'portal_dungeon' ? '#f97316' : '#c084fc')
      }));

      // scenic water lilies & koi fish inside water tiles (NE Lakeside Park & SW Garden Reflection Pond)
      this.lilies = [];
      this.koi = [];
      if (map.tiles) {
        const W = map.width, H = map.height;
        for (let ty = 1; ty < H - 1; ty++) {
          for (let tx = 1; tx < W - 1; tx++) {
            if (map.tiles[ty][tx] !== WATER) continue;
            const h = hash2(tx * 17, ty * 23);
            if (h > 0.42) {
              this.lilies.push({
                x: tx + 0.25 + hash2(tx + 3, ty) * 0.5,
                y: ty + 0.25 + hash2(tx, ty + 7) * 0.5,
                r: 0.14 + hash2(tx + 9, ty + 2) * 0.1,
                bloom: h > 0.72 ? (h > 0.86 ? '#fff1f2' : '#f472b6') : null,
                phase: h * 12
              });
            }
          }
        }
        // gliding koi fish in the Cascade Lake, NW Pond & Silverflow Canal
        const koiSpots = [
          { cx: 32.8, cy: 6.8, rx: 1.4, ry: 0.9, col: '#f97316' },
          { cx: 34.0, cy: 6.5, rx: 1.1, ry: 0.8, col: '#fbbf24' },
          { cx: 31.4, cy: 7.4, rx: 1.0, ry: 0.7, col: '#f8fafc' },
          { cx: 6.8, cy: 7.4, rx: 0.95, ry: 0.75, col: '#fb923c' },
          { cx: 25.0, cy: 29.8, rx: 1.1, ry: 0.5, col: '#f43f5e' },
          { cx: 30.8, cy: 15.0, rx: 0.55, ry: 1.0, col: '#fbbf24' }
        ];
        koiSpots.forEach((k, i) => {
          const tx = Math.floor(k.cx), ty = Math.floor(k.cy);
          if (map.tiles[ty] && map.tiles[ty][tx] === WATER) {
            this.koi.push({ ...k, phase: i * 1.9, speed: 0.45 + (i % 3) * 0.14 });
          }
        });
      }

      // warm evening fireflies hovering around the ponds, Hero's Garden, and flower beds
      this.fireflies = [];
      const fireflyAnchors = [
        { x: 28.0, y: 7.4 }, { x: 33.8, y: 7.4 }, { x: 26.5, y: 4.8 }, { x: 35.5, y: 4.8 },
        { x: 14.5, y: 31.2 }, { x: 14.8, y: 34.0 }, { x: 6.2, y: 27.6 }, { x: 7.2, y: 33.5 },
        { x: 12.2, y: 35.5 }, { x: 20.0, y: 18.2 }, { x: 20.0, y: 21.8 }, { x: 24.4, y: 20.3 }
      ];
      fireflyAnchors.forEach((a, i) => {
        for (let k = 0; k < 2; k++) {
          this.fireflies.push({
            ax: a.x + (hash2(i, k * 5) - 0.5) * 1.2,
            ay: a.y + (hash2(k * 7, i) - 0.5) * 1.2,
            phase: hash2(i + 3, k + 11) * 20,
            speed: 0.6 + hash2(i + 9, k + 2) * 0.6,
            warm: (i + k) % 3 !== 0
          });
        }
      });

      this.smoke = [];
      this.leaves = [];
      this.petals = [];
      this.embers = [];
      this.sparkles = [];
      this.fountainTimer = 0.15;
      this.flocks = [];
      this.flockTimer = 3;

      this.clouds = [];
      for (let i = 0; i < 6; i++) {
        const lobes = [];
        for (let k = 0; k < 3; k++) lobes.push({ dx: (hash2(i, k) - 0.5) * 5, dy: (hash2(k, i + 7) - 0.5) * 4, r: 3.5 + hash2(i + 3, k + 5) * 3.5 });
        this.clouds.push({ x: hash2(i, 99) * 60 - 10, y: hash2(99, i) * 60 - 10, lobes });
      }

      // plaza pigeons
      this.plaza = { x0: 16.6, x1: 23.4, y0: 16.6, y1: 23.4 };
      this.blocked = obs.filter(o => ['fountain', 'merchant', 'blacksmith', 'enchanter', 'portal', 'flower_bed', 'torch', 'bench'].includes(o.type))
        .map(o => ({ x: o.x, y: o.y, r: o.type === 'fountain' ? 2.3 : o.type === 'flower_bed' || o.type === 'torch' || o.type === 'bench' ? 0.7 : 1.6 }));
      this.pigeons = [];
      for (let i = 0; i < 12; i++) {
        const p = this.pigeonSpot(i * 3.7) || { x: 18, y: 21 };
        this.pigeons.push({ x: p.x, y: p.y, z: 0, state: 'ground', act: 'idle', t: hash2(i, 5) * 2, flip: hash2(i, 9) < 0.5, phase: hash2(i, 3) * 10 });
      }

      this.butterflies = obs.filter(o => o.type === 'flower_bed' || (o.type === 'hedge' && (o.variant || 0) > 0)).map((o, i) => ({
        bed: o, phase: hash2(i, 31) * 20, speed: 0.7 + hash2(i, 33) * 0.6, colour: BUTTERFLY_COLOURS[i % BUTTERFLY_COLOURS.length], x: o.x, y: o.y, z: 0.5
      }));

      // cats lounging on a few doorsteps
      this.cats = this.houses.filter((h, i) => i % 5 === 1).slice(0, 3).map((h, i) => ({
        x: h.o.x + h.door[0] / TILE_PX + 0.5, y: h.o.y + h.door[1] / TILE_PX + 0.35, coat: i % CAT_COATS.length,
        flip: i % 2 === 0, phase: hash2(i, 77) * 10, blinkAt: 2 + hash2(i, 78) * 3
      }));

      this.dog = { x: 20, y: 26, phase: 0, moving: false, flip: false, ownerIndex: 1 };
    }

    pigeonSpot(seed) {
      const P = this.plaza;
      for (let k = 0; k < 20; k++) {
        const x = P.x0 + hash2(Math.floor(seed * 100) + k, 3) * (P.x1 - P.x0);
        const y = P.y0 + hash2(Math.floor(seed * 100) + k, 7) * (P.y1 - P.y0);
        if (!this.blocked.some(b => Math.hypot(b.x - x, b.y - y) < b.r)) return { x, y };
      }
      return null;
    }

    update(dt, R, walkers) {
      dt = Math.min(dt, 0.1);
      this.time += dt;
      const t = this.time;

      for (const c of this.clouds) {
        c.x += WIND.x * 1.6 * dt;
        c.y += WIND.y * 1.6 * dt;
        if (c.x > 55) c.x -= 70;
        if (c.y < -15) c.y += 70;
      }

      // pigeons peck about and burst into the air when someone walks close
      const near = (x, y, r) => {
        const r2 = r * r;
        for (let i = 0; i < walkers.length; i++) {
          const dx = walkers[i].x - x, dy = walkers[i].y - y;
          if (dx * dx + dy * dy < r2) return true;
        }
        return false;
      };
      for (const p of this.pigeons) {
        p.t -= dt;
        if (p.state === 'ground') {
          if (near(p.x, p.y, 1.4)) {
            const w = walkers.reduce((a, b) => (Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? b : a));
            let ax = p.x - w.x, ay = p.y - w.y;
            const l = Math.hypot(ax, ay) || 1;
            ax = ax / l + (Math.random() - 0.5) * 0.8;
            ay = ay / l + (Math.random() - 0.5) * 0.8;
            Object.assign(p, { state: 'fly', vx: ax * 2.6, vy: ay * 2.6, vz: 2.4, t: 2.6 });
            continue;
          }
          if (p.act === 'walk') {
            const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
            if (d < 0.02) p.t = 0;
            else {
              const s = Math.min(d, 0.8 * dt);
              p.x += (dx / d) * s;
              p.y += (dy / d) * s;
              p.phase += dt * 14;
            }
          }
          if (p.t <= 0) {
            const r = Math.random();
            if (r < 0.5) Object.assign(p, { act: 'peck', t: 0.6 + Math.random() * 1.2 });
            else if (r < 0.8) {
              const a = Math.random() * Math.PI * 2, d = 0.25 + Math.random() * 0.5;
              const tx = p.x + Math.cos(a) * d, ty = p.y + Math.sin(a) * d;
              const P = this.plaza;
              const ok = tx > P.x0 && tx < P.x1 && ty > P.y0 && ty < P.y1 && !this.blocked.some(b => Math.hypot(b.x - tx, b.y - ty) < b.r);
              Object.assign(p, ok ? { act: 'walk', tx, ty, t: 2 } : { act: 'idle', t: 0.5 });
              if (ok) p.flip = (tx - ty) - (p.x - p.y) < 0;
            } else Object.assign(p, { act: 'idle', t: 0.4 + Math.random() * 1.5 });
          }
        } else if (p.state === 'fly') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.flip = p.vx - p.vy < 0;
          if (p.t <= 0) Object.assign(p, { state: 'gone', t: 6 + Math.random() * 9 });
        } else if (p.state === 'gone') {
          if (p.t <= 0) {
            const spot = this.pigeonSpot(Math.random() * 50);
            if (spot && !near(spot.x, spot.y, 2.5)) {
              const fromX = spot.x - 2.5 - Math.random(), fromY = spot.y + (Math.random() - 0.5) * 2;
              Object.assign(p, { state: 'land', sx: fromX, sy: fromY, ex: spot.x, ey: spot.y, t: 1.6, flip: false, x: fromX, y: fromY, z: 3.5 });
            } else p.t = 2;
          }
        } else if (p.state === 'land') {
          const k = 1 - Math.max(0, p.t) / 1.6;
          const e = 1 - (1 - k) * (1 - k);
          p.x = p.sx + (p.ex - p.sx) * e;
          p.y = p.sy + (p.ey - p.sy) * e;
          p.z = 3.5 * (1 - e);
          if (p.t <= 0) Object.assign(p, { state: 'ground', act: 'idle', z: 0, t: 0.5 });
        }
      }

      for (const b of this.butterflies) {
        const a = t * 0.9 * b.speed + b.phase;
        b.x = b.bed.x + Math.cos(a) * 0.55 + Math.sin(a * 2.3) * 0.15;
        b.y = b.bed.y + Math.sin(a * 1.7) * 0.4;
        b.z = 0.45 + 0.18 * Math.sin(a * 3.1);
      }

      // the dog trots after its owner and sits when they stop
      const folk = R.townsfolk && R.townsfolk.folk;
      const owner = folk && folk[this.dog.ownerIndex];
      if (owner) {
        const d = this.dog;
        const dx = owner.x - d.x, dy = owner.y - d.y, dist = Math.hypot(dx, dy);
        if (dist > 6) { d.x = owner.x - 0.6; d.y = owner.y + 0.3; }
        else if (dist > 0.85) {
          const s = Math.min(dist - 0.75, (dist > 1.6 ? 3 : 1.7) * dt);
          d.x += (dx / dist) * s;
          d.y += (dy / dist) * s;
          d.phase += s * 7;
          d.moving = true;
          const sx = dx - dy;
          if (Math.abs(sx) > 0.01) d.flip = sx < 0;
        } else d.moving = false;
      }

      // chimney smoke from houses, Olaf's Emporium & Brom's Ironworks
      for (const h of this.houses) {
        const s = worldToScreen(R, h.cx, h.cy, h.cz);
        if (!onScreen(R, s, 300)) continue;
        h.timer -= dt;
        if (h.timer <= 0) {
          h.timer = h.isForge ? (0.14 + Math.random() * 0.1) : (0.28 + Math.random() * 0.2);
          this.smoke.push({
            x: h.cx + (Math.random() - 0.5) * 0.08, y: h.cy, z: h.cz,
            age: 0, life: h.isForge ? (4.6 + Math.random() * 1.4) : (4 + Math.random() * 1.5),
            size: h.isForge ? (4.2 + Math.random() * 2.2) : (2.5 + Math.random() * 1.5),
            shade: h.isForge ? (0.05 + Math.random() * 0.15) : (0.7 + Math.random() * 0.3),
            dark: h.isForge
          });
        }
      }
      // floating violet/cyan arcane motes around Valka's Arcane Sanctum
      if (this.enchanterShop) {
        const ex = this.enchanterShop.x, ey = this.enchanterShop.y;
        const es = worldToScreen(R, ex, ey, 2.2);
        if (onScreen(R, es, 240)) {
          this._moteTimer = (this._moteTimer || 0) - dt;
          if (this._moteTimer <= 0 && this.arcaneMotes.length < 22) {
            this._moteTimer = 0.2 + Math.random() * 0.2;
            const a = Math.random() * Math.PI * 2;
            this.arcaneMotes.push({
              x: ex + 1.1 + Math.cos(a) * 0.7, y: ey + 0.8 + Math.sin(a) * 0.7, z: 0.4 + Math.random() * 2.6,
              age: 0, life: 1.8 + Math.random() * 1.2, cyan: Math.random() < 0.4, phase: Math.random() * 6
            });
          }
        }
      }
      for (let i = this.arcaneMotes.length - 1; i >= 0; i--) {
        const m = this.arcaneMotes[i];
        m.age += dt;
        if (m.age >= m.life) { this.arcaneMotes.splice(i, 1); continue; }
        m.z += 0.45 * dt;
        m.x += Math.sin(m.age * 3 + m.phase) * 0.22 * dt;
      }
      // strolling townsfolk moving smoothly along the plaza & shopfronts
      for (const v of this.villagers) {
        if (v.pause > 0) {
          v.pause -= dt;
          if (v.pause <= 0) {
            const p = v.pois[Math.floor(Math.random() * v.pois.length)];
            v.tx = p[0] + (Math.random() - 0.5) * 0.7;
            v.ty = p[1] + (Math.random() - 0.5) * 0.7;
          }
        } else {
          const dx = v.tx - v.x, dy = v.ty - v.y;
          const d = Math.hypot(dx, dy);
          if (d < 0.22) {
            v.pause = 2.0 + Math.random() * 3.8;
          } else {
            const step = Math.min(d, v.speed * dt);
            v.x += (dx / d) * step;
            v.y += (dy / d) * step;
            v.flip = (dx - dy) < 0;
            v.phase += dt * 7.5;
          }
        }
      }
      for (let i = this.smoke.length - 1; i >= 0; i--) {
        const p = this.smoke[i];
        p.age += dt;
        if (p.age >= p.life) { this.smoke.splice(i, 1); continue; }
        const k = p.age / p.life;
        p.x += WIND.x * (0.5 + k * 1.5) * dt;
        p.y += WIND.y * (0.5 + k * 1.5) * dt;
        p.z += (0.42 - k * 0.2) * dt;
      }

      // leaves drift down from the oaks
      for (const tr of this.oaks) {
        const s = worldToScreen(R, tr.o.x, tr.o.y);
        if (!onScreen(R, s, 200)) continue;
        tr.timer -= dt;
        if (tr.timer <= 0) {
          tr.timer = 2.5 + Math.random() * 5;
          this.leaves.push({
            x: tr.o.x + (Math.random() - 0.5) * 0.7, y: tr.o.y + (Math.random() - 0.5) * 0.5, z: 1.3 + Math.random() * 0.6,
            age: 0, rest: 0, hue: Math.random(), phase: Math.random() * 6
          });
        }
      }
      for (let i = this.leaves.length - 1; i >= 0; i--) {
        const l = this.leaves[i];
        l.age += dt;
        if (l.z > 0) {
          l.z = Math.max(0, l.z - 0.32 * dt);
          l.x += (WIND.x + Math.sin(l.age * 2.6 + l.phase) * 0.35) * dt;
          l.y += WIND.y * 0.5 * dt;
        } else {
          l.rest += dt;
          if (l.rest > 4) this.leaves.splice(i, 1);
        }
      }

      // drifting petals from flowering blossom trees (cherry blossom, golden maple, orchard white)
      for (const tr of this.blossoms) {
        const s = worldToScreen(R, tr.o.x, tr.o.y);
        if (!onScreen(R, s, 220)) continue;
        tr.timer -= dt;
        if (tr.timer <= 0 && this.petals.length < 32) {
          tr.timer = 0.9 + Math.random() * 1.6;
          this.petals.push({
            x: tr.o.x + (Math.random() - 0.5) * 0.9, y: tr.o.y + (Math.random() - 0.5) * 0.7, z: 1.4 + Math.random() * 0.7,
            age: 0, rest: 0, variant: tr.o.variant || 0, phase: Math.random() * 6
          });
        }
      }
      for (let i = this.petals.length - 1; i >= 0; i--) {
        const p = this.petals[i];
        p.age += dt;
        if (p.z > 0) {
          p.z = Math.max(0, p.z - 0.24 * dt);
          p.x += (WIND.x * 1.4 + Math.sin(p.age * 2.2 + p.phase) * 0.42) * dt;
          p.y += (WIND.y * 0.8 + Math.cos(p.age * 1.8 + p.phase) * 0.18) * dt;
        } else {
          p.rest += dt;
          if (p.rest > 3.2) this.petals.splice(i, 1);
        }
      }

      // warm rising ember sparks from the Blacksmith Forge Courtyard
      for (const fg of this.forges) {
        const s = worldToScreen(R, fg.o.x, fg.o.y);
        if (!onScreen(R, s, 220)) continue;
        fg.timer -= dt;
        if (fg.timer <= 0 && this.embers.length < 26) {
          fg.timer = 0.16 + Math.random() * 0.28;
          this.embers.push({
            x: fg.o.x + (Math.random() - 0.5) * 0.45,
            y: fg.o.y + (Math.random() - 0.5) * 0.35,
            z: 0.45 + Math.random() * 0.25,
            vx: (Math.random() - 0.5) * 0.35 + WIND.x * 0.8,
            vy: (Math.random() - 0.5) * 0.25 + WIND.y * 0.6,
            vz: 0.75 + Math.random() * 0.55,
            age: 0, life: 1.2 + Math.random() * 0.9, phase: Math.random() * 6
          });
        }
      }
      for (let i = this.embers.length - 1; i >= 0; i--) {
        const e = this.embers[i];
        e.age += dt;
        if (e.age >= e.life) { this.embers.splice(i, 1); continue; }
        e.x += (e.vx + Math.sin(e.age * 7 + e.phase) * 0.18) * dt;
        e.y += e.vy * dt;
        e.z += e.vz * dt;
      }

      // animated mist sparkles rising around the Grand Central Fountain
      if (this.fountain) {
        const fs = worldToScreen(R, this.fountain.x, this.fountain.y);
        if (onScreen(R, fs, 220)) {
          this.fountainTimer -= dt;
          if (this.fountainTimer <= 0 && this.sparkles.length < 18) {
            this.fountainTimer = 0.14 + Math.random() * 0.16;
            const a = Math.random() * Math.PI * 2;
            const rr = 0.2 + Math.random() * 0.85;
            this.sparkles.push({
              x: this.fountain.x + Math.cos(a) * rr,
              y: this.fountain.y + Math.sin(a) * rr,
              z: 0.35 + Math.random() * 0.65,
              age: 0, life: 0.8 + Math.random() * 0.6
            });
          }
        }
      }
      for (let i = this.sparkles.length - 1; i >= 0; i--) {
        const sp = this.sparkles[i];
        sp.age += dt;
        sp.z += 0.28 * dt;
        if (sp.age >= sp.life) this.sparkles.splice(i, 1);
      }

      // a flock crosses the sky now and then
      this.flockTimer -= dt;
      if (this.flockTimer <= 0) {
        this.flockTimer = 14 + Math.random() * 14;
        const c = Isometric.screenToWorld(R.viewW / 2, R.viewH / 2, R.camera, R.viewW, R.viewH);
        const a = Math.random() * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
        const n = 3 + Math.floor(Math.random() * 5);
        const birds = [];
        for (let i = 0; i < n; i++) {
          const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
          // V formation behind the leader
          birds.push({ ox: -dx * row * 0.7 + -dy * side * row * 0.6, oy: -dy * row * 0.7 + dx * side * row * 0.6, phase: Math.random() * 6 });
        }
        this.flocks.push({ x: c.x - dx * 16, y: c.y - dy * 16, vx: dx * 3.4, vy: dy * 3.4, z: 6 + Math.random() * 2, age: 0, birds });
      }
      for (let i = this.flocks.length - 1; i >= 0; i--) {
        const f = this.flocks[i];
        f.age += dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.age > 14) this.flocks.splice(i, 1);
      }
    }

    // Cloud shadows, warm lantern glow pools, portal runic floor rings, and scenic pond life
    drawGround(ctx, R) {
      const z = R.camera.zoom;
      const t = this.time;
      const makeGlow = (key, stops) => {
        if (TownLife[key]) return TownLife[key];
        const c = document.createElement('canvas');
        c.width = 96; c.height = 96;
        const gctx = c.getContext('2d');
        const g = gctx.createRadialGradient(48, 48, 0, 48, 48, 48);
        for (const [stop, col] of stops) g.addColorStop(stop, col);
        gctx.fillStyle = g;
        gctx.fillRect(0, 0, 96, 96);
        return (TownLife[key] = c);
      };
      const blob = makeGlow('_cloudBlob', [[0, 'rgba(12, 22, 40, 0.16)'], [0.6, 'rgba(12, 22, 40, 0.1)'], [1, 'rgba(12, 22, 40, 0)']]);
      const warmGlow = makeGlow('_warmGlow', [[0, 'rgba(255, 200, 100, 0.26)'], [0.45, 'rgba(249, 145, 42, 0.12)'], [1, 'rgba(249, 145, 42, 0)']]);
      const arcaneGlow = makeGlow('_arcaneGlow', [[0, 'rgba(192, 132, 252, 0.28)'], [0.5, 'rgba(139, 92, 246, 0.12)'], [1, 'rgba(139, 92, 246, 0)']]);
      const emeraldGlow = makeGlow('_emeraldGlow', [[0, 'rgba(74, 222, 128, 0.24)'], [0.5, 'rgba(34, 197, 94, 0.10)'], [1, 'rgba(34, 197, 94, 0)']]);

      ctx.save();
      for (const c of this.clouds) {
        for (const l of c.lobes) {
          const s = worldToScreen(R, c.x + l.dx, c.y + l.dy);
          const rx = l.r * TILE_PX * z;
          const ry = rx * 0.5;
          if (s.x < -rx || s.x > R.viewW + rx || s.y < -ry || s.y > R.viewH + ry) continue;
          ctx.drawImage(blob, s.x - rx, s.y - ry, rx * 2, rx);
        }
      }

      // Scenic pond life: gliding koi fish, water lilies with lotus blooms, and gentle surface ripples
      for (const k of this.koi) {
        const a = t * k.speed + k.phase;
        const kx = k.cx + Math.cos(a) * k.rx;
        const ky = k.cy + Math.sin(a * 1.3) * k.ry;
        const s = worldToScreen(R, kx, ky);
        if (!onScreen(R, s, 30)) continue;
        const dx = -Math.sin(a) * k.rx;
        const dy = Math.cos(a * 1.3) * 1.3 * k.ry;
        const ang = Math.atan2((dx + dy) * 0.5, dx - dy);
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(ang);
        ctx.fillStyle = k.col;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.2 * z, 2.0 * z, 0, 0, Math.PI * 2);
        ctx.fill();
        // gently swishing tail
        const wag = Math.sin(t * 9 + k.phase) * 1.6 * z;
        ctx.beginPath();
        ctx.moveTo(-4.5 * z, 0);
        ctx.lineTo(-8.2 * z, -2.0 * z + wag);
        ctx.lineTo(-8.2 * z, 2.0 * z + wag);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      for (const l of this.lilies) {
        const s = worldToScreen(R, l.x, l.y);
        if (!onScreen(R, s, 25)) continue;
        const rx = l.r * 34 * z, ry = rx * 0.52;
        // subtle water ripple ring
        const rip = ((t * 0.45 + l.phase) % 1);
        ctx.strokeStyle = `rgba(224, 242, 254, ${(1 - rip) * 0.25})`;
        ctx.lineWidth = 1 * z;
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, rx * (1.1 + rip * 1.2), ry * (1.1 + rip * 1.2), 0, 0, Math.PI * 2);
        ctx.stroke();
        // lily pad with notch
        ctx.fillStyle = '#2d6a3e';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, rx, ry, 0, 0.25, Math.PI * 2 - 0.15);
        ctx.lineTo(s.x, s.y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#439053';
        ctx.beginPath();
        ctx.ellipse(s.x - rx * 0.15, s.y - ry * 0.15, rx * 0.55, ry * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        if (l.bloom) {
          ctx.fillStyle = l.bloom;
          ctx.beginPath();
          ctx.arc(s.x, s.y - 1.2 * z, 2.4 * z, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fde047';
          ctx.fillRect(s.x - 0.7 * z, s.y - 1.9 * z, 1.4 * z, 1.4 * z);
        }
      }

      // Pulsing runic floor circles around the Town Portals (Dungeon, Eternal Rift & North Gate)
      for (const p of this.portals) {
        const s = worldToScreen(R, p.x, p.y);
        if (!onScreen(R, s, 120)) continue;
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + p.x);
        const rad = (p.id === 'portal_dungeon' ? 76 : 58) * z;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.scale(1, 0.5);
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = 0.22 + pulse * 0.16;
        ctx.lineWidth = 2.0 * z;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1.2 * z;
        ctx.beginPath();
        ctx.arc(0, 0, rad * 0.74, t * 0.4, t * 0.4 + Math.PI * 1.55);
        ctx.stroke();
        ctx.restore();
      }

      // Warm lantern, hearth, brazier & obelisk ground light pools (additive-soft, pre-baked)
      ctx.globalCompositeOperation = 'lighter';
      for (const l of this.lights) {
        const s = worldToScreen(R, l.x, l.y);
        if (!onScreen(R, s, 120)) continue;
        const flick = 0.88 + 0.12 * Math.sin(t * 5.2 + l.phase) * Math.cos(t * 2.7 + l.phase);
        let tex = warmGlow, rad = 52;
        if (l.type === 'forge_hearth' || l.type === 'shop_smithy') { rad = 88; }
        else if (l.type === 'shop_enchanter') { rad = 84; tex = arcaneGlow; }
        else if (l.type === 'shop_general' || l.type === 'shop_attributes' || l.type === 'treasury') { rad = 74; }
        else if (l.type === 'brazier') { rad = 62; }
        else if (l.type === 'hanging_lantern') { rad = 46; }
        else if (l.type === 'rune_obelisk') {
          rad = 54;
          tex = l.variant === 1 ? arcaneGlow : l.variant === 2 ? emeraldGlow : warmGlow;
        }
        const rx = rad * flick * z, ry = rx * 0.54;
        ctx.globalAlpha = 0.75 * flick;
        ctx.drawImage(tex, s.x - rx, s.y - ry, rx * 2, ry * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      ctx.fillStyle = 'rgba(10, 16, 24, 0.22)';
      for (const f of this.flocks) {
        for (const b of f.birds) {
          // the sun is high in the south-west, so shadows fall a little north-east of the bird
          const s = worldToScreen(R, f.x + b.ox + 1.2, f.y + b.oy - 1.6);
          if (!onScreen(R, s)) continue;
          ctx.beginPath();
          ctx.ellipse(s.x, s.y, 4 * z, 1.6 * z, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Depth-sorted creatures for the renderer's painter's-algorithm pass (reused array & entries)
    critters() {
      if (!this._crittersOut) {
        this._crittersOut = [];
        this._critterPool = [];
      }
      const out = this._crittersOut;
      const pool = this._critterPool;
      let idx = 0;
      const push = (kind, c) => {
        let e = pool[idx];
        if (!e) { e = { kind, c, x: c.x, y: c.y }; pool[idx] = e; }
        else { e.kind = kind; e.c = c; e.x = c.x; e.y = c.y; }
        out[idx++] = e;
      };
      for (let i = 0; i < this.pigeons.length; i++) {
        const p = this.pigeons[i];
        if (p.state !== 'gone') push('pigeon', p);
      }
      for (let i = 0; i < this.butterflies.length; i++) push('butterfly', this.butterflies[i]);
      for (let i = 0; i < this.cats.length; i++) push('cat', this.cats[i]);
      for (let i = 0; i < this.villagers.length; i++) push('villager', this.villagers[i]);
      push('dog', this.dog);
      out.length = idx;
      return out;
    }

    drawCritter(ctx, R, item) {
      const z = R.camera.zoom;
      const c = item.c;
      const ground = worldToScreen(R, c.x, c.y);
      if (!onScreen(R, ground, 60)) return;
      const t = this.time;
      const blit = (img, sx, sy, p, flip, ax, ay) => {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(Math.round(sx), Math.round(sy));
        if (flip) ctx.scale(-1, 1);
        ctx.drawImage(img, -ax * p, -ay * p, img.width * p, img.height * p);
        ctx.restore();
      };
      const shadow = (rx, ry, a) => {
        ctx.fillStyle = `rgba(0, 0, 0, ${a})`;
        ctx.beginPath();
        ctx.ellipse(ground.x, ground.y, rx * z, ry * z, 0, 0, Math.PI * 2);
        ctx.fill();
      };
      if (item.kind === 'pigeon') {
        const p = 1.3 * z;
        let pose = 'stand', hop = 0;
        if (c.state === 'fly' || c.state === 'land') pose = Math.sin(t * 28 + c.phase) > 0 ? 'flyUp' : 'flyDown';
        else if (c.act === 'peck') pose = Math.sin(t * 9 + c.phase) > 0 ? 'peck' : 'stand';
        else if (c.act === 'walk') hop = Math.abs(Math.sin(c.phase)) * 1.5 * p;
        shadow(5 / (1 + c.z), 2 / (1 + c.z), 0.28 / (1 + c.z));
        const s = worldToScreen(R, c.x, c.y, c.z);
        blit(pigeonSprite(pose), s.x, s.y - hop, p, c.flip, 7, 10);
      } else if (item.kind === 'butterfly') {
        const s = worldToScreen(R, c.x, c.y, c.z);
        const p = Math.max(1, Math.round(1.2 * z));
        const open = Math.abs(Math.sin(t * 20 + c.phase));
        const wing = open > 0.55 ? 2 : 1;
        const x = Math.round(s.x), y = Math.round(s.y);
        ctx.fillStyle = c.colour[1];
        ctx.fillRect(x - wing * p, y + p, wing * p, p);
        ctx.fillRect(x + p, y + p, wing * p, p);
        ctx.fillStyle = c.colour[0];
        ctx.fillRect(x - wing * p, y - p, wing * p, 2 * p);
        ctx.fillRect(x + p, y - p, wing * p, 2 * p);
        ctx.fillStyle = '#231c1a';
        ctx.fillRect(x, y - p, p, 3 * p);
      } else if (item.kind === 'cat') {
        const p = 1.5 * z;
        const tail = Math.sin(t * 1.4 + c.phase) > 0.2 ? 1 : 0;
        const blink = ((t + c.phase) % c.blinkAt) < 0.15;
        shadow(8, 3, 0.3);
        blit(catSprite(c.coat, tail, blink ? 1 : 0), ground.x, ground.y, p, c.flip, 6, 14);
      } else if (item.kind === 'villager') {
        const p = 1.65 * z;
        const moving = c.pause <= 0;
        const step = moving ? (Math.floor(c.phase) % 2) + 1 : 0;
        const hop = moving ? Math.abs(Math.sin(c.phase)) * 1.4 * p : 0;
        const wave = !moving && Math.sin(t * 4.5 + c.outfit) > 0.35 ? 1 : 0;
        shadow(8.5, 3.2, 0.28);
        blit(villagerSprite(c.outfit, step, wave), ground.x, ground.y - hop, p, c.flip, 7, 20);
        if (!moving && Math.sin(t * 1.8 + c.outfit * 2.3) > 0.55) {
          const em = c.emote === 'note' ? ['♪', '#fde047'] : c.emote === 'spark' ? ['✦', '#d8b4fe'] : ['•', '#f8fafc'];
          ctx.save();
          ctx.font = `${Math.max(9, Math.round(11 * z))}px "DotGothic16", monospace`;
          ctx.textAlign = 'center';
          ctx.fillStyle = '#000';
          ctx.fillText(em[0], ground.x + 1, ground.y - 38 * z - Math.abs(Math.sin(t * 3 + c.outfit)) * 4 * z + 1);
          ctx.fillStyle = em[1];
          ctx.fillText(em[0], ground.x, ground.y - 38 * z - Math.abs(Math.sin(t * 3 + c.outfit)) * 4 * z);
          ctx.restore();
        }
      } else if (item.kind === 'dog') {
        const p = 1.5 * z;
        const frame = c.moving ? Math.floor(c.phase) % 4 : 4;
        const wag = Math.sin(t * (c.moving ? 10 : 16)) > 0 ? 1 : 0;
        shadow(10, 3.5, 0.3);
        blit(dogSprite(frame, wag), ground.x, ground.y, p, c.flip, 10, 14);
      }
    }

    // Above the rooftops: chimney smoke, falling leaves, birds
    drawSky(ctx, R) {
      const z = R.camera.zoom;
      const t = this.time;
      ctx.save();
      for (const p of this.smoke) {
        const s = worldToScreen(R, p.x, p.y, p.z);
        if (!onScreen(R, s, 40)) continue;
        const k = p.age / p.life;
        const a = (k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9) * (p.dark ? 0.34 : 0.24);
        const r = (p.size + k * 12) * z;
        const g = p.dark ? Math.round(62 + p.shade * 35) : Math.round(185 + p.shade * 30);
        ctx.fillStyle = p.dark ? `rgba(${g}, ${g - 4}, ${g - 8}, ${a})` : `rgba(${g}, ${g - 3}, ${g - 8}, ${a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // floating violet/cyan arcane motes rising around Valka's Sanctum
      for (const m of this.arcaneMotes) {
        const s = worldToScreen(R, m.x, m.y, m.z);
        if (!onScreen(R, s, 30)) continue;
        const k = m.age / m.life;
        const p = Math.max(1, Math.round(1.5 * z));
        ctx.globalAlpha = Math.sin(k * Math.PI) * 0.9;
        ctx.fillStyle = m.cyan ? '#67e8f9' : '#d8b4fe';
        ctx.fillRect(Math.round(s.x), Math.round(s.y), p, p);
      }
      ctx.globalAlpha = 1;
      // festive swaying overhead bunting strings framing the 4 plaza entrances
      const FLAGS = ['#ef4444', '#facc15', '#3b82f6', '#22c55e', '#a855f7'];
      for (const bn of this.buntings) {
        const s0 = worldToScreen(R, bn.x0, bn.y0, bn.z);
        const s1 = worldToScreen(R, bn.x1, bn.y1, bn.z);
        if (!onScreen(R, s0, 260) && !onScreen(R, s1, 260)) continue;
        const sag = 18 * z + Math.sin(t * 1.4 + bn.x0) * 2.5 * z;
        const mx = (s0.x + s1.x) / 2, my = (s0.y + s1.y) / 2 + sag;
        ctx.strokeStyle = 'rgba(42, 30, 20, 0.72)';
        ctx.lineWidth = Math.max(1, 1.3 * z);
        ctx.beginPath();
        ctx.moveTo(s0.x, s0.y);
        ctx.quadraticCurveTo(mx, my, s1.x, s1.y);
        ctx.stroke();
        const segs = 10;
        for (let i = 1; i < segs; i++) {
          const u = i / segs, iu = 1 - u;
          const fx = iu * iu * s0.x + 2 * iu * u * mx + u * u * s1.x;
          const fy = iu * iu * s0.y + 2 * iu * u * my + u * u * s1.y;
          const sway = Math.sin(t * 3.1 + i * 0.9 + bn.y0) * 2.2 * z;
          ctx.fillStyle = FLAGS[(i + Math.floor(bn.x0)) % FLAGS.length];
          ctx.beginPath();
          ctx.moveTo(fx - 3.6 * z, fy);
          ctx.lineTo(fx + 3.6 * z, fy);
          ctx.lineTo(fx + sway, fy + 8.5 * z);
          ctx.closePath();
          ctx.fill();
        }
      }
      const LEAF = TownLife._LEAF || (TownLife._LEAF = [['#c9862e', '#8a5a1c'], ['#d9b23c', '#9a7a20'], ['#7aa03c', '#4e6e24']]);
      for (const l of this.leaves) {
        const s = worldToScreen(R, l.x, l.y, l.z);
        if (!onScreen(R, s, 20)) continue;
        const p = Math.max(1, Math.round(1.3 * z));
        const col = LEAF[Math.floor(l.hue * LEAF.length)];
        const flipping = l.z > 0 ? Math.cos(l.age * 5 + l.phase) : 1;
        ctx.globalAlpha = l.rest > 3 ? 4 - l.rest : 1;
        ctx.fillStyle = flipping > 0 ? col[0] : col[1];
        ctx.fillRect(Math.round(s.x), Math.round(s.y), (Math.abs(flipping) > 0.4 ? 2 : 1) * p, p);
      }
      ctx.globalAlpha = 1;
      // drifting cherry blossom & golden petals
      const PETAL = TownLife._PETAL || (TownLife._PETAL = [['#fbcfe8', '#f472b6'], ['#fde047', '#f59e0b'], ['#ffffff', '#e2e8f0']]);
      for (const pt of this.petals) {
        const s = worldToScreen(R, pt.x, pt.y, pt.z);
        if (!onScreen(R, s, 20)) continue;
        const p = Math.max(1, Math.round(1.3 * z));
        const col = PETAL[pt.variant % PETAL.length];
        const flip = pt.z > 0 ? Math.cos(pt.age * 4.5 + pt.phase) : 1;
        ctx.globalAlpha = pt.rest > 2.2 ? Math.max(0, 3.2 - pt.rest) : 0.92;
        ctx.fillStyle = flip > 0 ? col[0] : col[1];
        ctx.fillRect(Math.round(s.x), Math.round(s.y), (Math.abs(flip) > 0.35 ? 2 : 1) * p, p);
      }
      // rising warm forge ember sparks
      for (const e of this.embers) {
        const s = worldToScreen(R, e.x, e.y, e.z);
        if (!onScreen(R, s, 20)) continue;
        const k = e.age / e.life;
        const p = Math.max(1, Math.round(1.3 * z));
        ctx.globalAlpha = (1 - k) * 0.95;
        ctx.fillStyle = k < 0.35 ? '#fef08a' : k < 0.7 ? '#fb923c' : '#ea580c';
        ctx.fillRect(Math.round(s.x), Math.round(s.y), p, p);
      }
      // fountain mist water sparkles
      for (const sp of this.sparkles) {
        const s = worldToScreen(R, sp.x, sp.y, sp.z);
        if (!onScreen(R, s, 20)) continue;
        const k = sp.age / sp.life;
        const p = Math.max(1, Math.round(1.2 * z));
        ctx.globalAlpha = Math.sin(k * Math.PI) * 0.85;
        ctx.fillStyle = k < 0.5 ? '#ffffff' : '#bae6fd';
        ctx.fillRect(Math.round(s.x), Math.round(s.y), p, p);
      }
      // glowing fireflies gently bobbing around parks & gardens
      for (const ff of this.fireflies) {
        const a = t * ff.speed + ff.phase;
        const fx = ff.ax + Math.cos(a) * 0.7;
        const fy = ff.ay + Math.sin(a * 1.4) * 0.6;
        const fz = 0.5 + 0.25 * Math.sin(a * 2.1);
        const s = worldToScreen(R, fx, fy, fz);
        if (!onScreen(R, s, 20)) continue;
        const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 3.8 + ff.phase));
        const p = Math.max(1, Math.round(1.3 * z));
        ctx.globalAlpha = pulse * 0.32;
        ctx.fillStyle = ff.warm ? '#fde047' : '#a3e635';
        ctx.beginPath();
        ctx.arc(s.x, s.y, 4.2 * z, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(Math.round(s.x - p * 0.5), Math.round(s.y - p * 0.5), p, p);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#1d1a22';
      for (const f of this.flocks) {
        for (const b of f.birds) {
          const s = worldToScreen(R, f.x + b.ox, f.y + b.oy, f.z);
          if (!onScreen(R, s, 20)) continue;
          const p = Math.max(1, Math.round(1.4 * z));
          const flap = Math.sin(t * 11 + b.phase);
          const x = Math.round(s.x), y = Math.round(s.y);
          const wy = flap > 0.3 ? -1 : flap < -0.3 ? 1 : 0;
          ctx.fillRect(x - p, y, 3 * p, p);                 // body
          ctx.fillRect(x - 3 * p, y + wy * p, 2 * p, p);    // wings
          ctx.fillRect(x + 2 * p, y + wy * p, 2 * p, p);
          ctx.fillRect(x - 4 * p, y + wy * 2 * p, p, p);    // wing tips
          ctx.fillRect(x + 4 * p, y + wy * 2 * p, p, p);
        }
      }
      ctx.restore();
    }
  }

  window.TownLife = {
    groundTexture, treeSprite, Ambience, hash2,
    // shared pixel-art helpers (dungeonLife.js)
    pixel: { hash2, vnoise, fbm, BAYER, rgb, pack, paintSprite }
  };
})();
