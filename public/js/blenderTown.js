// Slop Hero - Blender-rendered multi-layer town buildings & 3D stratified field cliffs.
(function () {
  'use strict';
  const meta = window.BLENDER_WORLD_META;
  if (!meta) return;

  const town = {};
  const cliffs = {};

  function loadImg(src) {
    const img = new Image();
    img.src = src;
    return img;
  }

  for (const [id, info] of Object.entries(meta.town || {})) {
    const entry = {
      img: null, w: info.w, h: info.h, ax: info.ax, ay: info.ay,
      interior: null
    };
    town[id] = entry;
  }

  for (const [tid, info] of Object.entries(meta.cliffs || {})) {
    cliffs[+tid] = { img: null, w: info.w, h: info.h, ax: info.ax, ay: info.ay };
  }

  const ready = (img) => img && img.complete && img.naturalWidth > 0;

  window.BlenderTown = {
    getHouse() { return null; },
    getTreasury() { return null; },
    getFountain() { return null; },
    getCliff(tileType) {
      const e = cliffs[tileType];
      return e && ready(e.img) ? e : null;
    },
    ready
  };
})();
