// Seamless, organic, Bayer-dithered pixel-art canyon cliffs for field zones.
// Adjacent cliff tiles share continuous world-space noise & connected plateau
// edges — zero sawtooth peaks, zero blocky cubes, zero gridlines.
(function () {
  'use strict';

  const TW = 64, TH = 32;
  const WALL_H = 30;            // average vertical cliff face height in screen px
  const W = 80, H = 84;         // padded tile slice canvas (handles wall height + overhang + shadow)
  const AX = 40, AY = 60;       // tile ground diamond center (tx, ty) in canvas space
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);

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
  const fbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.1 + 5.7, y * 2.1 + 2.3) * 0.3 + vnoise(x * 4.3 + 1.9, y * 4.3 + 8.1) * 0.15;
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const ramp = list => list.map(rgb);
  const quant = (r, v, x, y) => {
    const i = Math.floor(v + BAYER[((y & 3) << 2) | (x & 3)] - 0.5);
    return r[i < 0 ? 0 : i >= r.length ? r.length - 1 : i];
  };

  // Biome-matched rock ramps & overhanging top cap materials (matches fieldGround.js)
  const BIOMES = {
    12: { rock: ramp(['#1d2430', '#2b3544', '#3b485b', '#4d5d73', '#62748d', '#7b8fa8']), cap: ramp(['#96aac2', '#b3c5db', '#d2dfee', '#edf3fa']), outline: '#11161f', vein: null },
    16: { rock: ramp(['#2c2620', '#3f352c', '#54473b', '#6b5b4c', '#84715e', '#9e8974']), cap: ramp(['#2c4e21', '#3b6628', '#4f8235', '#679c44']), outline: '#17130e', vein: null },
    20: { rock: ramp(['#3c1b12', '#55271a', '#703524', '#8d4630', '#a9583c', '#c36d4c']), cap: ramp(['#a8864e', '#c19f63', '#d7b779', '#e8cd93']), outline: '#1e0e08', vein: null },
    24: { rock: ramp(['#21201b', '#302e26', '#423f34', '#565243', '#6c6655', '#847d69']), cap: ramp(['#223319', '#2f4622', '#405d2e', '#52733a']), outline: '#12120e', vein: null },
    28: { rock: ramp(['#171314', '#241e20', '#332a2c', '#45383b', '#5a484c', '#725c60']), cap: ramp(['#2e2827', '#3f3736', '#524846', '#665b58']), outline: '#0e0b0c', vein: [249, 115, 22] },
    32: { rock: ramp(['#221938', '#332654', '#483575', '#604699', '#7b5dbd', '#9c7ee0']), cap: ramp(['#4f4673', '#665b8f', '#8074ad', '#9e92cc']), outline: '#120d1f', vein: [216, 180, 254] },
    36: { rock: ramp(['#161924', '#222638', '#313750', '#434a6b', '#58628a', '#717da8']), cap: ramp(['#2c2a2f', '#3d3a40', '#504d54', '#66626a']), outline: '#0c0e14', vein: [129, 140, 248] },
    40: { rock: ramp(['#4d5566', '#626b80', '#79849c', '#939fb8', '#b0bbd1', '#cdd6e8']), cap: ramp(['#c5cde0', '#d8dfee', '#e9edf7', '#fafbfe']), outline: '#222630', vein: [250, 204, 21] }
  };

  // Continuous world-space ridge offset so adjacent tiles ALWAYS share seamless heights
  const ridgeAt = (wx, wy) => Math.round((fbm(wx * 0.42 + 11.3, wy * 0.42 + 7.1) - 0.5) * 14);

  // Per-tile cache for identical interior / repeated tiles? World noise makes every exposed
  // cliff unique and seamless, so cache per (tx, ty) on a WeakMap(map) with a small LRU!
  const mapCaches = new WeakMap();

  function buildTile(map, tx, ty, tileType) {
    const bio = BIOMES[tileType];
    const mw = map.width, mh = map.height, tiles = map.tiles;
    const isCliff = (x, y) => x < 0 || y < 0 || x >= mw || y >= mh || !!BIOMES[tiles[y][x]];
    const expSE = !isCliff(tx + 1, ty); // +x (front-right face)
    const expSW = !isCliff(tx, ty + 1); // +y (front-left face)
    const expNW = !isCliff(tx, ty - 1); // -y (back-left edge)
    const expNE = !isCliff(tx - 1, ty); // -x (back-right edge)

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(W, H);
    const data = img.data;
    const outCol = rgb(bio.outline);

    // Tile center in continuous iso pixel space
    const isoCX = (tx - ty) * (TW / 2);
    const isoCY = (tx + ty) * (TH / 2);

    const setPx = (x, y, col, a = 255) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = (y * W + x) * 4;
      data[i] = col[0]; data[i + 1] = col[1]; data[i + 2] = col[2]; data[i + 3] = a;
    };

    // Paint organic continuous rock extrusion + flat top plateau seamlessly across neighbors!
    // Each pixel maps back to continuous world (wx, wy) in the tile's ground diamond [tx-0.5..tx+0.5]
    const drawFace = (isSW) => {
      // Sample along the exposed front edge:
      // SW edge (+y): wx goes from tx-0.5 to tx+0.5, wy = ty+0.5
      // SE edge (+x): wy goes from ty-0.5 to ty+0.5, wx = tx+0.5
      const steps = 40;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps - 0.5;
        const wx = isSW ? (tx + u) : (tx + 0.5);
        const wy = isSW ? (ty + 0.5) : (ty + u);
        // Subtle organic curve so the cliff wall winds instead of forming rigid straight lines
        const wob = (fbm(wx * 1.4 + 3.1, wy * 1.4 + 9.7) - 0.5) * 4.5;
        const bx = Math.round(AX + (wx - tx) * (TW / 2) - (wy - ty) * (TW / 2) + (isSW ? -wob : wob) * 0.45);
        const by = Math.round(AY + (wx - tx) * (TH / 2) + (wy - ty) * (TH / 2) + wob * 0.3);
        const wallH = WALL_H + ridgeAt(wx, wy);
        const topY = by - wallH;
        const lipH = 5 + Math.floor(fbm(wx * 3.1, wy * 3.1) * 5) + Math.floor(vnoise(wx * 7.5, wy * 7.5) * 2.5);

        // Soft drop shadow along foot of cliff wall
        for (let sh = 1; sh <= 4; sh++) {
          const a = Math.round((1 - sh / 5) * 95);
          if (by + sh < H && bx >= 0 && bx < W) {
            const idx = ((by + sh) * W + bx) * 4;
            if (data[idx + 3] < a) setPx(bx, by + sh, [10, 10, 14], a);
          }
        }

        // Fill vertical rocky column from topY down to by (continuous strata using WORLD iso coords!)
        for (let dy = 0; dy <= wallH; dy++) {
          const py = topY + dy;
          if (py < 0 || py >= H || bx < 0 || bx >= W) continue;
          const gX = isoCX + (bx - AX);
          const gY = isoCY + (py - AY);
          if (dy <= lipH) {
            // Overhanging biome top cap (grass / snow / sand / moss / pale rim)
            const lit = (isSW ? 0.55 : -0.3) + (1 - dy / (lipH + 1)) * 1.6 + (vnoise(gX * 0.25, gY * 0.25) - 0.5) * 0.8;
            setPx(bx, py, quant(bio.cap, 1.5 + lit, gX, gY));
          } else {
            const n = fbm(gX * 0.055, gY * 0.09);
            const strata = Math.sin(gY * 0.26 + n * 4.8) * 0.75;
            const crag = Math.abs(vnoise(gX * 0.14, gY * 0.04) - 0.5) < 0.048 ? -1.4 : 0;
            const crack = Math.abs(vnoise(gX * 0.05, gY * 0.19) - 0.5) < 0.042 ? -1.1 : 0;
            // Warm sunlight hits front-left (SW); cooler shadow falls on front-right (SE)
            const faceLit = isSW ? 0.85 : -0.85;
            const overhang = dy <= lipH + 2 ? -1.2 : 0;
            const footAO = dy > wallH - 5 ? -(dy - (wallH - 5)) * 0.35 : 0;
            let col = quant(bio.rock, 2.7 + faceLit + strata + crag + crack + overhang + footAO + (n - 0.5) * 1.2, gX, gY);
            if (bio.vein && (crag < -1 || crack < -1) && n > 0.58 && dy > lipH + 4 && dy < wallH - 4) {
              col = bio.vein;
            }
            setPx(bx, py, col);
          }
        }
        // Subtle 1px dark rim right along top lip ONLY where facing open air behind
        if (topY > 0) setPx(bx, topY - 1, outCol, 150);
      }
    };

    // Paint the elevated continuous plateau top surface shifted up by WALL_H (seamless across all cliff tiles!)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        // Test whether (x, y) lies inside the raised isometric tile diamond
        const sx = x - AX;
        const gX = isoCX + sx;
        const gY_base = isoCY + (y - AY + WALL_H);
        const wx = ((sx) / (TW / 2) + (y - AY + WALL_H) / (TH / 2)) / 2 + tx;
        const wy = ((y - AY + WALL_H) / (TH / 2) - (sx) / (TW / 2)) / 2 + ty;
        const dx = wx - tx, dy = wy - ty;
        // Shift y smoothly by world-space ridge noise so plateau tops roll naturally
        const rOff = ridgeAt(wx, wy);
        const wyR = ((y - AY + WALL_H + rOff) / (TH / 2) - sx / (TW / 2)) / 2 + ty;
        const wxR = (sx / (TW / 2) + (y - AY + WALL_H + rOff) / (TH / 2)) / 2 + tx;
        const u = wxR - tx, v = wyR - ty;
        // Slight overlap (0.54) eliminates 1px cracks between diagonal neighbor tiles
        if (Math.abs(u) > 0.535 || Math.abs(v) > 0.535) continue;
        // Slightly round exposed outer corners so the cliff silhouette feels organic, not stair-stepped
        const edgeWob = (fbm(wxR * 1.9 + 2, wyR * 1.9 + 5) - 0.5) * 0.16;
        if (expSE && expSW && u > 0.25 + edgeWob && v > 0.25 + edgeWob && Math.hypot(u - 0.25, v - 0.25) > 0.28) continue;
        if (expNW && expNE && v < -0.25 + edgeWob && u < -0.25 + edgeWob && Math.hypot(u + 0.25, v + 0.25) > 0.28) continue;
        if (expSE && expNW && u > 0.28 + edgeWob && v < -0.28 + edgeWob && Math.hypot(u - 0.28, v + 0.28) > 0.25) continue;
        if (expSW && expNE && v > 0.28 + edgeWob && u < -0.28 + edgeWob && Math.hypot(u + 0.28, v - 0.28) > 0.25) continue;
        const n = fbm(wxR * 0.75 + 4, wyR * 0.75 + 2);
        const fine = vnoise(wxR * 3.8, wyR * 3.8);
        const nearRim = (expSE && u > 0.34) || (expSW && v > 0.34) || (expNW && v < -0.34) || (expNE && u < -0.34);
        let lit = 1.6 + n * 1.9 + (fine - 0.5) * 0.8 + (nearRim ? 0.55 : 0);
        // Subtle darker crease right along NW/NE outer rim drop-off
        if ((expNW && v < -0.46) || (expNE && u < -0.46)) lit -= 0.9;
        const isRockPatch = n < 0.32 && !nearRim;
        const col = isRockPatch
          ? quant(bio.rock, 2.2 + fine * 1.5, gX, gY_base)
          : quant(bio.cap, lit, gX, gY_base);
        setPx(x, y, col);
        void dx; void dy;
      }
    }

    // Paint continuous vertical rocky faces on exposed front sides (SW / SE)
    if (expSW) drawFace(true);
    if (expSE) drawFace(false);

    ctx.putImageData(img, 0, 0);
    return { img: canvas, w: W, h: H, ax: AX, ay: AY };
  }

  function getCliff(map, tx, ty, tileType) {
    if (!BIOMES[tileType]) return null;
    let cache = mapCaches.get(map);
    if (!cache) { cache = new Map(); mapCaches.set(map, cache); }
    const key = ty * 4096 + tx;
    if (cache.has(key)) return cache.get(key);
    const tile = buildTile(map, tx, ty, tileType);
    if (cache.size > 1600) cache.clear();
    cache.set(key, tile);
    return tile;
  }

  window.FieldCliffs = { getCliff, has: (t) => !!BIOMES[t], BIOMES };
})();
