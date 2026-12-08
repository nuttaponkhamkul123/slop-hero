// Open-world field zones, chained by level from the city outskirts (Lv 1) to Lv 100.
// Each zone is a 42x42 map entered from the south (portal back to the previous
// zone) with a portal to the next zone on its far north side.
import { generateFrostfellMap } from './mapData';
import { mobExp, mobHpMult, mobDefMult } from './progression';

// Themed ground tiles (13+). The renderer has a matching palette.
const FIELD_TILES = {
  WILD_GRASS: 13, WILD_PATH: 14, WILD_WATER: 15, WILD_CLIFF: 16,
  SAND: 17, SANDSTONE: 18, OASIS: 19, MESA: 20,
  BOG: 21, MUD: 22, SWAMP_WATER: 23, MIRE_CLIFF: 24,
  ASH: 25, BASALT: 26, LAVA: 27, OBSIDIAN: 28,
  CRYSTAL_GROUND: 29, CRYSTAL_PATH: 30, CRYSTAL_POOL: 31, AMETHYST: 32,
  DEAD_EARTH: 33, RUIN_FLAG: 34, VOID_POOL: 35, SHADOW_CLIFF: 36,
  CLOUD: 37, GOLD_PATH: 38, STAR_VOID: 39, MARBLE_CLIFF: 40
};

// Mob stats scale with level so every zone feels the same at its own level.
// EXP comes from progression.js (kills-per-level curve).
function mobStats(level: any, isBoss: any) {
  const base = {
    maxHp: Math.round((140 + level * 55 + Math.pow(level, 1.35) * 6) * mobHpMult(level)),
    dmg: Math.round(14 + level * 3.0),
    def: Math.round(10 + level * 1.7),
    exp: mobExp(level),
    gold: Math.round(5 + level * 3)
  };
  if (!isBoss) return base;
  return {
    maxHp: base.maxHp * 6,
    dmg: Math.round(base.dmg * 1.6),
    def: Math.round(base.def * 1.5),
    exp: mobExp(level, 'boss'),
    gold: Math.round(base.gold * 4)
  };
}

// Mob "type" picks the body drawn by the renderer; hue tints it per zone.
const FIELD_ZONES: any[] = [
  {
    // Just outside the city's north gate: the starter monsters that used to roam the town
    id: 'meadow', name: 'Greenmeadow Outskirts', minLevel: 1, maxLevel: 5, gateLevel: 1,
    theme: 'wildwood', color: '#86efac',
    tiles: { ground: 13, path: 14, liquid: 15, cliff: 16 },
    decor: [{ type: 'oak_tree', weight: 5 }, { type: 'pine_tree', weight: 2 }, { type: 'boulder', weight: 1 }, { type: 'stone_pillar', weight: 1 }],
    mobs: [
      { type: 'slime', name: 'Meadow Slime', level: 1, count: 7, speed: 2.3, element: 'earth', elementResist: { fire: -0.4, ice: 0.1, earth: 0.3 }, stats: { maxHp: 120, def: 5, dmg: 14, gold: 15 } },
      { type: 'goblin', name: 'Goblin Scout', level: 3, count: 6, speed: 3.2, element: 'earth', elementResist: { fire: -0.3, ice: 0.1, earth: 0.2 }, stats: { maxHp: 260, def: 10, dmg: 22, gold: 35 } },
      { type: 'skeleton', name: 'Ancient Skeleton', level: 5, count: 5, speed: 2.8, element: 'dark', elementResist: { holy: -0.6, fire: -0.2, dark: 0.4 }, stats: { maxHp: 440, def: 16, dmg: 32, gold: 75 } }
    ],
    boss: { type: 'golem', name: 'Titan Stone Golem', level: 8, element: 'earth', elementResist: { lightning: -0.5, earth: 0.5, holy: 0.2 }, stats: { maxHp: 1400, def: 26, dmg: 52, gold: 300 } }
  },
  {
    id: 'frostfell', name: 'Frostfell Peaks', minLevel: 6, maxLevel: 15, gateLevel: 4,
    theme: 'frostfell', color: '#38bdf8',
    // snow, frost-stone roads, frozen lakes and frost cliffs (mapData TILES 9-12)
    tiles: { ground: 9, path: 11, liquid: 10, cliff: 12 },
    decor: [{ type: 'pine_tree', weight: 4 }, { type: 'ice_crystal', weight: 3 }, { type: 'frost_monolith', weight: 2 }, { type: 'boulder', weight: 1 }],
    mobs: [
      { type: 'frost_wolf', name: 'Frostbite Wolf', level: 6, count: 6, speed: 3.8, buffs: ['frostbite'], element: 'ice', elementResist: { fire: -0.5, ice: 0.5 }, stats: { maxHp: 550, def: 15, dmg: 38, gold: 90 } },
      { type: 'ice_elemental', name: 'Glacial Elemental', level: 8, count: 6, speed: 2.5, buffs: ['frostbite'], element: 'ice', elementResist: { fire: -0.6, ice: 0.6 }, stats: { maxHp: 750, def: 20, dmg: 48, gold: 140 } }
    ],
    boss: { type: 'frost_titan', name: 'Frost Titan Ymir', level: 12, buffs: ['frostbite', 'fortified'], element: 'ice', elementResist: { fire: -0.5, ice: 0.4, holy: -0.2 }, stats: { maxHp: 2800, def: 35, dmg: 75, gold: 750 } }
  },
  {
    id: 'wildwood', name: 'Verdant Wildwood', minLevel: 16, maxLevel: 27,
    theme: 'wildwood', color: '#4ade80',
    tiles: { ground: 13, path: 14, liquid: 15, cliff: 16 },
    decor: [{ type: 'oak_tree', weight: 5 }, { type: 'pine_tree', weight: 3 }, { type: 'giant_mushroom', weight: 2, hue: 0 }, { type: 'boulder', weight: 1 }],
    mobs: [
      { type: 'goblin', name: 'Wildwood Bandit', level: 17, count: 7, hue: 90 },
      { type: 'frost_wolf', name: 'Dire Timberwolf', level: 21, count: 6, hue: 160, buffs: [] },
      { type: 'golem', name: 'Mossback Treant', level: 25, count: 4, hue: 70 }
    ],
    boss: { type: 'golem', name: 'Elder Treant Oakheart', level: 28, hue: 80, scale: 1.25 }
  },
  {
    id: 'dunes', name: 'Scorched Dunes', minLevel: 28, maxLevel: 39,
    theme: 'dunes', color: '#fbbf24',
    tiles: { ground: 17, path: 18, liquid: 19, cliff: 20 },
    decor: [{ type: 'cactus', weight: 4 }, { type: 'boulder', weight: 3, hue: 20 }, { type: 'stone_pillar', weight: 1, hue: 30 }, { type: 'dead_tree', weight: 1 }],
    mobs: [
      { type: 'slime', name: 'Quicksand Ooze', level: 29, count: 7, hue: 35 },
      { type: 'skeleton', name: 'Sun-Bleached Revenant', level: 33, count: 6, hue: 25 },
      { type: 'golem', name: 'Sandstone Sentinel', level: 37, count: 4, hue: 30 }
    ],
    boss: { type: 'frost_titan', name: 'Pharaoh Colossus Sekhmar', level: 40, hue: 200, scale: 1.1 }
  },
  {
    id: 'mirefen', name: 'Mirefen Swamp', minLevel: 40, maxLevel: 51,
    theme: 'mirefen', color: '#84cc16',
    tiles: { ground: 21, path: 22, liquid: 23, cliff: 24 },
    decor: [{ type: 'dead_tree', weight: 4 }, { type: 'giant_mushroom', weight: 3, hue: 220 }, { type: 'oak_tree', weight: 2, hue: 40 }],
    mobs: [
      { type: 'slime', name: 'Bog Slime', level: 41, count: 7, hue: 60, buffs: ['venomous'] },
      { type: 'ice_elemental', name: 'Will-o-Wisp', level: 45, count: 6, hue: 260, buffs: ['venomous'] },
      { type: 'goblin', name: 'Mire Troll', level: 49, count: 4, hue: 120, scale: 1.3 }
    ],
    boss: { type: 'frost_titan', name: 'Bog Behemoth Grulmoss', level: 52, hue: 270, scale: 1.15, buffs: ['venomous'] }
  },
  {
    id: 'ashen', name: 'Ashen Wastes', minLevel: 52, maxLevel: 63,
    theme: 'ashen', color: '#f97316',
    tiles: { ground: 25, path: 26, liquid: 27, cliff: 28 },
    decor: [{ type: 'boulder', weight: 3, hue: 330 }, { type: 'dead_tree', weight: 2 }, { type: 'ice_crystal', weight: 2, hue: 175 }],
    mobs: [
      { type: 'frost_wolf', name: 'Cinder Hellhound', level: 53, count: 7, hue: 175, buffs: ['ignited'] },
      { type: 'ice_elemental', name: 'Magma Elemental', level: 57, count: 6, hue: 170, buffs: ['ignited'] },
      { type: 'golem', name: 'Obsidian Golem', level: 61, count: 4, hue: 250 }
    ],
    boss: { type: 'frost_titan', name: 'Ember Titan Pyrrhus', level: 64, hue: 165, scale: 1.2, buffs: ['ignited', 'fortified'] }
  },
  {
    id: 'crystal', name: 'Crystal Highlands', minLevel: 64, maxLevel: 75,
    theme: 'crystal', color: '#c084fc',
    tiles: { ground: 29, path: 30, liquid: 31, cliff: 32 },
    decor: [{ type: 'ice_crystal', weight: 5, hue: 70 }, { type: 'frost_monolith', weight: 1, hue: 70 }, { type: 'boulder', weight: 2, hue: 240 }],
    mobs: [
      { type: 'ice_elemental', name: 'Prism Sprite', level: 65, count: 7, hue: 75 },
      { type: 'frost_wolf', name: 'Shardfang Stalker', level: 69, count: 6, hue: 80, buffs: ['frostbite'] },
      { type: 'golem', name: 'Amethyst Golem', level: 73, count: 4, hue: 250 }
    ],
    boss: { type: 'frost_titan', name: 'Crystal Colossus Prismara', level: 76, hue: 75, scale: 1.2, buffs: ['frostbite', 'fortified'] }
  },
  {
    id: 'shadowfell', name: 'Shadowfell Ruins', minLevel: 76, maxLevel: 87,
    theme: 'shadowfell', color: '#a855f7',
    tiles: { ground: 33, path: 34, liquid: 35, cliff: 36 },
    decor: [{ type: 'stone_pillar', weight: 3, hue: 240 }, { type: 'dead_tree', weight: 3 }, { type: 'frost_monolith', weight: 1, hue: 90 }],
    mobs: [
      { type: 'skeleton', name: 'Shadow Knight', level: 77, count: 7, hue: 250 },
      { type: 'ice_elemental', name: 'Wailing Wraith', level: 81, count: 6, hue: 90, buffs: ['venomous'] },
      { type: 'goblin', name: 'Shade Stalker', level: 85, count: 4, hue: 230, scale: 1.2 }
    ],
    boss: { type: 'frost_titan', name: 'Lich King Morvath', level: 88, hue: 95, scale: 1.2, buffs: ['venomous', 'fortified'] }
  },
  {
    id: 'celestial', name: 'Celestial Reach', minLevel: 88, maxLevel: 100,
    theme: 'celestial', color: '#fde68a',
    tiles: { ground: 37, path: 38, liquid: 39, cliff: 40 },
    decor: [{ type: 'stone_pillar', weight: 3, hue: 0 }, { type: 'ice_crystal', weight: 3, hue: 230 }, { type: 'frost_monolith', weight: 1, hue: 230 }],
    mobs: [
      { type: 'ice_elemental', name: 'Star Seraph', level: 89, count: 7, hue: 220 },
      { type: 'frost_wolf', name: 'Astral Lion', level: 93, count: 6, hue: 230 },
      { type: 'golem', name: 'Celestial Guardian', level: 97, count: 4, hue: 200 }
    ],
    boss: { type: 'frost_titan', name: 'Aether Sovereign Solaris', level: 100, hue: 220, scale: 1.3, buffs: ['fortified', 'ignited'] }
  }
];

FIELD_ZONES.forEach((z, i) => {
  z.index = i;
  z.prev = i === 0 ? 'town' : FIELD_ZONES[i - 1].id;
  z.next = i < FIELD_ZONES.length - 1 ? FIELD_ZONES[i + 1].id : null;
  if (z.gateLevel === undefined) z.gateLevel = Math.max(1, z.minLevel - 3);
});
const FIELD_ZONE_BY_ID = Object.fromEntries(FIELD_ZONES.map(z => [z.id, z]));

// Portal placement shared by every field map
// Collision radius per decoration: trunks and pillars are slim
const DECOR_RADIUS = {
  oak_tree: 0.3,
  pine_tree: 0.3,
  dead_tree: 0.28,
  cactus: 0.3,
  stone_pillar: 0.45,
  frost_monolith: 0.5,
  ice_crystal: 0.4,
  giant_mushroom: 0.45,
  boulder: 0.6
};

// Field zones are lively open maps (112x112, ~7x the city's area) with
// handcrafted landmarks (Boss Arena, Waypoint Camp, Side Clearings with Chests & Shrines)
// and pack-based monster spawning (~22x base species count + Rare Elite guardians).
const FIELD_SIZE = 112;
const FIELD_MOB_MULT = 22;
// The road winds across the map; lakes are scattered on a jittered grid
const ROAD_SWAY = Math.round(FIELD_SIZE / 9);
const ROAD_FREQ = 0.15 * 72 / FIELD_SIZE;
const LAKE_GRID = 4;
const FIELD_MID = Math.floor(FIELD_SIZE / 2);
const SOUTH_PORTAL = { x: FIELD_MID, y: FIELD_SIZE - 6 };   // back to the previous zone
const SOUTH_ARRIVAL = { x: FIELD_MID, y: FIELD_SIZE - 9 };
const NORTH_PORTAL = { x: FIELD_MID, y: 4 };                // on to the next zone
const NORTH_ARRIVAL = { x: FIELD_MID, y: 7 };
const BOSS_ARENA = { x: FIELD_MID, y: 15, r: 6.5 };

function seededRandom(seed: any) {
  let s = seed;
  return () => {
    const x = Math.sin(s++) * 10000;
    return x - Math.floor(x);
  };
}

function portalObstacles(zone: any) {
  const obstacles = [];
  const prevName = zone.prev === 'town' ? 'Town of Slop Hero' : FIELD_ZONE_BY_ID[zone.prev].name;
  obstacles.push({
    id: 'portal_prev', x: SOUTH_PORTAL.x, y: SOUTH_PORTAL.y, type: 'field_portal',
    target: zone.prev, arrive: 'north', label: `Back to ${prevName}`, color: '#facc15',
    collidable: false, radius: 1.2
  });
  if (zone.next) {
    const nz = FIELD_ZONE_BY_ID[zone.next];
    obstacles.push({
      id: 'portal_next', x: NORTH_PORTAL.x, y: NORTH_PORTAL.y, type: 'field_portal',
      target: nz.id, arrive: 'south', label: `${nz.name} [Lv. ${nz.gateLevel}+]`, color: nz.color,
      collidable: false, radius: 1.2
    });
  }
  return obstacles;
}

function generateFieldMap(zone: any) {
  if (zone.custom) {
    // A hand-made zone keeps the old Frostfell layout; only the portals are swapped in
    const map = generateFrostfellMap();
    map.obstacles = map.obstacles.filter(o => o.id !== 'portal_town_return' && Math.hypot(o.x - NORTH_PORTAL.x, o.y - NORTH_PORTAL.y) > 2.5);
    map.obstacles.push(...portalObstacles(zone));
    for (let y = 3; y <= 6; y++) for (let x = 19; x <= 23; x++) map.tiles[y][x] = 11; // frost stone pad
    for (let y = 34; y <= 37; y++) for (let x = 19; x <= 23; x++) map.tiles[y][x] = 11;
    map.zoneId = zone.id;
    map.zoneName = zone.name;
    map.blockingTiles = [12];
    map.arrivals = { south: SOUTH_ARRIVAL, north: NORTH_ARRIVAL };
    return map;
  }

  const T = zone.tiles;
  const rand = seededRandom(1000 + zone.index * 97);
  const width = FIELD_SIZE, height = FIELD_SIZE;
  const tiles: any[][] = [];

  // a winding road from the south portal up to the north portal
  const roadX = (y: any) => FIELD_MID + Math.round(Math.sin(y * ROAD_FREQ + zone.index) * ROAD_SWAY);

  // Handcrafted Points of Interest (POIs) per zone:
  // 1. Roadside Waypoint Camp (mid-map) with a healing campfire & signpost
  // 2. Three off-road Side Clearings (connected by side trails) holding Treasure Chests & Buff Shrines
  const campY = Math.round(height * 0.54);
  const campSide = zone.index % 2 === 0 ? 1 : -1;
  const campPos = { x: Math.max(14, Math.min(width - 14, roadX(campY) + campSide * 8)), y: campY, r: 3.8, kind: 'camp' };

  const sideClearings = [
    { x: Math.round(width * (0.20 + rand() * 0.08)), y: Math.round(height * (0.72 + rand() * 0.08)), r: 4.2, kind: 'chest', isGold: false },
    { x: Math.round(width * (0.72 + rand() * 0.08)), y: Math.round(height * (0.48 + rand() * 0.08)), r: 4.2, kind: 'shrine', shrineKind: zone.index % 2 === 0 ? 'might' : 'swiftness' },
    { x: Math.round(width * (0.22 + rand() * 0.08)), y: Math.round(height * (0.28 + rand() * 0.07)), r: 4.4, kind: 'chest', isGold: true },
    { x: Math.round(width * (0.74 + rand() * 0.08)), y: Math.round(height * (0.25 + rand() * 0.07)), r: 4.0, kind: 'shrine', shrineKind: 'fortune' }
  ];
  const allPois = [
    { x: BOSS_ARENA.x, y: BOSS_ARENA.y, r: BOSS_ARENA.r, kind: 'boss_arena' },
    campPos,
    ...sideClearings
  ];

  // liquid features (lake / lava / void): one per cell of a jittered grid, kept clear of POIs & portals
  const lakes: any[] = [];
  const cell = width / LAKE_GRID;
  for (let gy = 0; gy < LAKE_GRID; gy++) {
    for (let gx = 0; gx < LAKE_GRID; gx++) {
      const lx = cell * (gx + 0.2 + rand() * 0.6);
      const ly = cell * (gy + 0.2 + rand() * 0.6);
      const lr = 3.2 + rand() * 3.4;
      if (allPois.some(p => Math.hypot(lx - p.x, ly - p.y) < p.r + lr + 3.5)) continue;
      lakes.push({ x: lx, y: ly, r: lr });
    }
  }

  for (let y = 0; y < height; y++) {
    tiles[y] = [];
    for (let x = 0; x < width; x++) {
      let tile = T.ground;
      // keep the portals, arrival points, and POIs dry
      const nearPortal = [SOUTH_PORTAL, SOUTH_ARRIVAL, NORTH_PORTAL, NORTH_ARRIVAL].some(p => Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < 5);
      const nearPoi = allPois.some(p => Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < p.r + 1.5);
      if (!nearPortal && !nearPoi && lakes.some(l => Math.hypot((x - l.x) * 1.1, y - l.y) < l.r)) tile = T.liquid;
      if (Math.abs(x - roadX(y)) <= 1) tile = T.path;
      // carved circular plazas for Boss Arena, Waypoint Camp, and Side Clearings
      for (const p of allPois) {
        if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) <= p.r) tile = T.path;
      }
      // portal plazas
      if (Math.abs(x - FIELD_MID) <= 2 && (Math.abs(y - SOUTH_PORTAL.y) <= 2 || Math.abs(y - NORTH_PORTAL.y) <= 2)) tile = T.path;
      if (x <= 1 || x >= width - 2 || y <= 1 || y >= height - 2) tile = T.cliff;
      tiles[y][x] = tile;
    }
  }
  // make sure the road reaches both portals and Boss Arena cleanly
  for (let y = NORTH_PORTAL.y; y <= SOUTH_PORTAL.y; y++) {
    const rx = roadX(y);
    for (let x = Math.min(rx, FIELD_MID); x <= Math.max(rx, FIELD_MID); x++) {
      if (y <= BOSS_ARENA.y + 4 || y >= SOUTH_PORTAL.y - 2) tiles[y][x] = T.path;
    }
  }
  // carve narrow side trails linking the Waypoint Camp and every Side Clearing back to the main road
  const carveTrail = (x0: number, y0: number, x1: number, y1: number) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 2;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const sway = Math.sin(t * Math.PI) * 2.2;
      const cx = Math.round(x0 + (x1 - x0) * t);
      const cy = Math.round(y0 + (y1 - y0) * t + sway);
      for (let dy = 0; dy <= 1; dy++) {
        for (let dx = 0; dx <= 1; dx++) {
          const tx = cx + dx, ty = cy + dy;
          if (tx > 2 && tx < width - 3 && ty > 2 && ty < height - 3 && tiles[ty][tx] !== T.cliff) {
            tiles[ty][tx] = T.path;
          }
        }
      }
    }
  };
  carveTrail(campPos.x, campPos.y, roadX(campPos.y), campPos.y);
  for (const c of sideClearings) carveTrail(c.x, c.y, roadX(c.y), c.y);

  const obstacles: any[] = portalObstacles(zone);
  const pillarType = zone.decor.some((d: any) => d.type === 'frost_monolith') ? 'frost_monolith' : 'stone_pillar';
  const pillarHue = (zone.decor.find((d: any) => d.type === pillarType) || {}).hue;
  const rockType = zone.decor.some((d: any) => d.type === 'ice_crystal') ? 'ice_crystal' : 'boulder';
  const rockHue = (zone.decor.find((d: any) => d.type === rockType) || {}).hue;

  // 1. Boss Arena stone circle: 8 pillars around the perimeter, leaving north & south road entrances open
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    if (Math.abs(Math.cos(a)) < 0.25) continue; // keep direct North & South approaches open
    const px = +(BOSS_ARENA.x + Math.cos(a) * (BOSS_ARENA.r + 0.6)).toFixed(1);
    const py = +(BOSS_ARENA.y + Math.sin(a) * (BOSS_ARENA.r + 0.6)).toFixed(1);
    obstacles.push({
      id: `${zone.id}_boss_pillar_${i}`, x: px, y: py, type: pillarType,
      hue: pillarHue, collidable: true, radius: (DECOR_RADIUS as any)[pillarType] || 0.45
    });
  }

  // 2. Roadside Waypoint Camp: healing campfire, directional signpost, crates
  obstacles.push({
    id: `${zone.id}_camp_fire`, x: campPos.x, y: campPos.y, type: 'campfire',
    label: '🔥 Waypoint Camp (Restores HP/MP)', collidable: false, radius: 0.55
  });
  obstacles.push({
    id: `${zone.id}_camp_sign`, x: campPos.x - campSide * 2.2, y: campPos.y - 1.4, type: 'signpost',
    label: `North → ${zone.boss.name} [Lv. ${zone.boss.level}]`, collidable: true, radius: 0.4
  });
  obstacles.push({
    id: `${zone.id}_camp_crates`, x: campPos.x + campSide * 2.0, y: campPos.y + 1.5, type: 'crates',
    variant: zone.index % 2, collidable: true, radius: 0.45
  });

  // 3. Side Clearings: Field Treasure Chests & Buff Shrines framed by thematic ruins
  const SHRINE_LABELS: Record<string, string> = {
    might: '⚔️ Shrine of Might (+20% ATK)',
    swiftness: '💨 Shrine of Swiftness (+20% SPD)',
    fortune: '✨ Shrine of Fortune (+35% EXP & Gold)'
  };
  sideClearings.forEach((c: any, idx: number) => {
    if (c.kind === 'chest') {
      obstacles.push({
        id: `${zone.id}_field_chest_${idx}`, x: c.x, y: c.y, type: 'field_chest',
        isGold: !!c.isGold, opened: false, collidable: false, radius: 0.6,
        label: c.isGold ? '👑 Gilded Field Chest' : '📦 Field Treasure Chest'
      });
    } else if (c.kind === 'shrine') {
      obstacles.push({
        id: `${zone.id}_field_shrine_${idx}`, x: c.x, y: c.y, type: 'field_shrine',
        shrineKind: c.shrineKind || 'might', used: false, collidable: false, radius: 0.6,
        label: SHRINE_LABELS[c.shrineKind || 'might']
      });
    }
    // frame the far arc of each clearing with 3 thematic pillars/crystals
    const dirAway = c.x < FIELD_MID ? Math.PI : 0;
    for (const off of [-0.7, 0, 0.7]) {
      const a = dirAway + off;
      const rx = +(c.x + Math.cos(a) * (c.r + 0.5)).toFixed(1);
      const ry = +(c.y + Math.sin(a) * (c.r + 0.5)).toFixed(1);
      obstacles.push({
        id: `${zone.id}_clearing_ruin_${idx}_${off}`, x: rx, y: ry,
        type: off === 0 ? pillarType : rockType,
        hue: off === 0 ? pillarHue : rockHue,
        collidable: true, radius: (DECOR_RADIUS as any)[off === 0 ? pillarType : rockType] || 0.5
      });
    }
  });

  // 4. Clustered groves around lakeshores + organic wild decor
  const totalWeight = zone.decor.reduce((s: any, d: any) => s + d.weight, 0);
  const pickDecor = () => {
    let pick = rand() * totalWeight;
    return zone.decor.find((d: any) => (pick -= d.weight) < 0) || zone.decor[0];
  };
  for (const lake of lakes) {
    const count = 4 + Math.floor(rand() * 3);
    for (let k = 0; k < count; k++) {
      const a = rand() * Math.PI * 2;
      const dist = lake.r + 1.4 + rand() * 2.4;
      const tx = Math.round(lake.x + Math.cos(a) * dist);
      const ty = Math.round(lake.y + Math.sin(a) * dist);
      if (tx < 3 || tx >= width - 3 || ty < 3 || ty >= height - 3) continue;
      if (tiles[ty][tx] !== T.ground) continue;
      if (obstacles.some(o => Math.hypot(o.x - tx, o.y - ty) < 1.8)) continue;
      const deco = pickDecor();
      obstacles.push({
        id: `${zone.id}_grove_${tx}_${ty}`, x: tx, y: ty, type: deco.type,
        hue: deco.hue, collidable: true, radius: (DECOR_RADIUS as any)[deco.type] || 0.6
      });
    }
  }

  const DECOR_TRIES = Math.round(95 * (width * height) / (42 * 42));
  for (let i = 0; i < DECOR_TRIES; i++) {
    const tx = Math.floor(rand() * (width - 6)) + 3;
    const ty = Math.floor(rand() * (height - 6)) + 3;
    if (tiles[ty][tx] !== T.ground) continue;
    if (Math.abs(tx - roadX(ty)) <= 2) continue;
    if (Math.hypot(tx - FIELD_MID, ty - SOUTH_PORTAL.y) < 4.5 || Math.hypot(tx - FIELD_MID, ty - NORTH_PORTAL.y) < 4.5) continue;
    if (allPois.some(p => Math.hypot(tx - p.x, ty - p.y) < p.r + 2.0)) continue;
    if (obstacles.some(o => Math.hypot(o.x - tx, o.y - ty) < 2.1)) continue;
    const deco = pickDecor();
    obstacles.push({
      id: `${zone.id}_deco_${tx}_${ty}`, x: tx, y: ty, type: deco.type,
      hue: deco.hue, collidable: true, radius: (DECOR_RADIUS as any)[deco.type] || 0.6
    });
  }

  return {
    width, height, tiles, obstacles,
    theme: zone.theme,
    zoneId: zone.id,
    zoneName: zone.name,
    bossArena: { x: BOSS_ARENA.x, y: BOSS_ARENA.y, r: BOSS_ARENA.r, color: zone.color },
    pois: sideClearings,
    camp: campPos,
    blockingTiles: [T.liquid, T.cliff],
    spawnPoint: SOUTH_ARRIVAL,
    arrivals: { south: SOUTH_ARRIVAL, north: NORTH_ARRIVAL }
  };
}

// Collidable props bucketed per tile (built once per map and cached on it), so
// collision checks on a big field only look at the props around a point
function fieldObstacleGrid(map: any) {
  if (map._obsGrid) return map._obsGrid;
  const grid = new Map();
  for (const o of map.obstacles) {
    if (!o.collidable) continue;
    const key = Math.floor(o.y) * 4096 + Math.floor(o.x);
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(o);
  }
  Object.defineProperty(map, '_obsGrid', { value: grid, enumerable: false }); // not sent to clients
  return grid;
}

// Props in the 5x5 tiles around (x, y): covers any collision reach under 2 tiles
function nearObstacles(grid: any, x: any, y: any) {
  const out = [];
  const tx = Math.floor(x), ty = Math.floor(y);
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const list = grid.get((ty + dy) * 4096 + tx + dx);
      if (list) for (const o of list) if (!o.destroyed) out.push(o);   // a broken prop no longer blocks anyone
    }
  }
  return out;
}

// Zero-allocation collision check against the 5x5 tile neighborhood around (x, y)
function hasNearObstacleCollision(grid: any, x: number, y: number, radius: number): boolean {
  const tx = Math.floor(x), ty = Math.floor(y);
  for (let dy = -2; dy <= 2; dy++) {
    const rowBase = (ty + dy) * 4096 + tx;
    for (let dx = -2; dx <= 2; dx++) {
      const list = grid.get(rowBase + dx);
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        if (o.destroyed) continue;
        const r = radius + (o.radius || 0.65);
        const odx = o.x - x;
        const ody = o.y - y;
        if (odx * odx + ody * ody < r * r) return true;
      }
    }
  }
  return false;
}

// Mob roster for a zone: natural packs (3-5 mobs clustered together), roaming loners,
// Rare Elite guardians at side clearings, and the Zone Boss staged in its Boss Arena.
function buildFieldMobs(zone: any, map: any) {
  if (zone.custom) return null; // a hand-made zone (custom: true) keeps its own roster
  const rand = seededRandom(5000 + zone.index * 131);
  const blocking = new Set(map.blockingTiles);
  const spots: any = [];
  const yMin = 10, yMax = map.height - 11;
  const grid = fieldObstacleGrid(map);
  const camp = map.camp;
  const arena = map.bossArena || BOSS_ARENA;
  for (let y = yMin; y <= yMax; y++) {
    for (let x = 4; x <= map.width - 4; x++) {
      // mobs stand at tile centres; keep them clear of liquids, cliffs, props, Waypoint Camp, and Boss Arena
      if (blocking.has(map.tiles[y][x])) continue;
      if (camp && Math.hypot(x + 0.5 - camp.x, y + 0.5 - camp.y) < camp.r + 2.5) continue;
      if (Math.hypot(x + 0.5 - arena.x, y + 0.5 - arena.y) < arena.r + 1.8) continue;
      if (nearObstacles(grid, x + 0.5, y + 0.5).some(o => Math.hypot(o.x - (x + 0.5), o.y - (y + 0.5)) < (o.radius || 0.6) + 0.6)) continue;
      spots.push({ x, y });
    }
  }
  const defs: any[] = [];
  const makeMobDef = (m: any, s: { x: number; y: number }, isElite = false, patrol = 3) => {
    const level = m.level + (isElite ? 2 : Math.floor(rand() * 3));
    const baseStats = { ...mobStats(level, false), ...(m.stats || {}) };
    if (m.stats && m.stats.maxHp) baseStats.maxHp = Math.round(m.stats.maxHp * mobHpMult(level));
    if (isElite) {
      baseStats.maxHp = Math.round(baseStats.maxHp * 2.5);
      baseStats.dmg = Math.round(baseStats.dmg * 1.35);
      baseStats.def = Math.round(baseStats.def * 1.2);
      baseStats.gold = Math.round(baseStats.gold * 3);
    }
    return {
      type: m.type,
      name: isElite ? `★ ${m.name}` : m.name,
      level,
      hue: m.hue,
      scale: isElite ? +((m.scale || 1) * 1.28).toFixed(2) : m.scale,
      isElite,
      buffs: m.buffs || [],
      element: m.element,
      elementResist: m.elementResist,
      ...baseStats,
      speed: m.speed || (m.type === 'golem' ? 2.2 : m.type === 'frost_wolf' ? 3.8 : 3.0),
      zone: { minX: s.x - patrol, maxX: s.x + patrol, minY: s.y - patrol, maxY: s.y + patrol },
      spawn: { x: s.x + 0.5, y: s.y + 0.5 }
    };
  };

  zone.mobs.forEach((m: any, mi: any) => {
    // each species keeps to its own band of the map (south -> north = weaker -> stronger)
    const bandH = (yMax - yMin) / zone.mobs.length;
    const band = spots.filter((s: any) => s.y >= yMax - (mi + 1) * bandH && s.y <= yMax - mi * bandH);
    const pool = band.length ? band : spots;
    const total = m.count * FIELD_MOB_MULT;
    let placed = 0;

    // ~65% spawn in natural packs of 3-5 around cluster anchors
    const packTarget = Math.floor(total * 0.65);
    while (placed < packTarget) {
      const anchor = pool[Math.floor(rand() * pool.length)];
      const packSize = Math.min(packTarget - placed, 3 + Math.floor(rand() * 3));
      const nearby = pool.filter((s: any) => Math.hypot(s.x - anchor.x, s.y - anchor.y) <= 4.5);
      for (let k = 0; k < packSize; k++) {
        const s = nearby.length ? nearby[Math.floor(rand() * nearby.length)] : anchor;
        defs.push(makeMobDef(m, s, false, 3.5));
        placed++;
      }
    }

    // remaining ~35% roam the wilds individually
    while (placed < total) {
      const s = pool[Math.floor(rand() * pool.length)];
      defs.push(makeMobDef(m, s, false, 4));
      placed++;
    }
  });

  // Rare Elite guardians (+ 2 escorts) defending each off-road side clearing (Chests & Shrines)
  const pois = map.pois || [];
  pois.forEach((p: any, idx: number) => {
    const species = zone.mobs[Math.min(zone.mobs.length - 1, Math.floor((idx / Math.max(1, pois.length)) * zone.mobs.length))] || zone.mobs[0];
    const ex = Math.round(p.x + (p.x < FIELD_MID ? 1.8 : -1.8));
    const ey = Math.round(p.y + 1.5);
    defs.push(makeMobDef(species, { x: ex, y: ey }, true, 3.5));
    for (const [dx, dy] of [[-2, 1], [2, -1]]) {
      const sx = Math.max(4, Math.min(map.width - 5, Math.round(p.x + dx)));
      const sy = Math.max(yMin, Math.min(yMax, Math.round(p.y + dy)));
      if (!blocking.has(map.tiles[sy][sx])) defs.push(makeMobDef(species, { x: sx, y: sy }, false, 3));
    }
  });

  // Zone Boss staged in the center of the carved Boss Arena
  const b = zone.boss;
  defs.push({
    type: b.type, name: `${b.name} [Boss]`, level: b.level, hue: b.hue, scale: b.scale, buffs: b.buffs || [],
    element: b.element, elementResist: b.elementResist,
    isBoss: true, ...mobStats(b.level, true), ...(b.stats || {}), speed: 2.2,
    ...(b.stats && b.stats.maxHp ? { maxHp: Math.round(b.stats.maxHp * mobHpMult(b.level)) } : {}),
    zone: { minX: arena.x - 4, maxX: arena.x + 4, minY: arena.y - 4, maxY: arena.y + 4 }, spawn: { x: arena.x, y: arena.y }
  });
  for (const d of defs) d.def = Math.round((d.def || 0) * mobDefMult(d.level));
  return defs;
}

export { FIELD_ZONES, FIELD_ZONE_BY_ID, FIELD_TILES, FIELD_MID, generateFieldMap, buildFieldMobs, mobStats, fieldObstacleGrid, nearObstacles, hasNearObstacleCollision };
export default FIELD_ZONES;
module.exports = { FIELD_ZONES, FIELD_ZONE_BY_ID, FIELD_TILES, FIELD_MID, generateFieldMap, buildFieldMobs, mobStats, fieldObstacleGrid, nearObstacles, hasNearObstacleCollision };


