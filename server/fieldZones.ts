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
// Tuned for lower-density, higher-impact encounters: tougher mobs with proportionally
// richer EXP and gold so progression stays brisk while every pack feels meaningful.
function mobStats(level: any, isBoss: any) {
  const base = {
    maxHp: Math.round((140 + level * 55 + Math.pow(level, 1.35) * 6) * mobHpMult(level) * 1.5),
    dmg: Math.round((14 + level * 3.0) * 1.3),
    def: Math.round((10 + level * 1.7) * 1.15),
    exp: Math.round(mobExp(level) * 1.65),
    gold: Math.round((5 + level * 3) * 1.75)
  };
  if (!isBoss) return base;
  return {
    maxHp: Math.round(base.maxHp * 5.6),
    dmg: Math.round(base.dmg * 1.55),
    def: Math.round(base.def * 1.5),
    exp: Math.round(mobExp(level, 'boss') * 1.6),
    gold: Math.round(base.gold * 4)
  };
}

// Mob "type" picks the body drawn by the renderer (12 distinct pixel-art bodies);
// "archetype" controls tactical AI (brawler / archer / caster / charger / bomber / tank).
const FIELD_ZONES: any[] = [
  {
    // Just outside the city's north gate: varied starter roster teaching dodge, range, and charge
    id: 'meadow', name: 'Greenmeadow Outskirts', minLevel: 1, maxLevel: 5, gateLevel: 1,
    theme: 'wildwood', color: '#86efac',
    tiles: { ground: 13, path: 14, liquid: 15, cliff: 16 },
    decor: [{ type: 'oak_tree', weight: 5 }, { type: 'pine_tree', weight: 2 }, { type: 'boulder', weight: 1 }, { type: 'stone_pillar', weight: 1 }],
    mobs: [
      { type: 'slime', archetype: 'brawler', name: 'Meadow Slime', level: 1, count: 5, speed: 2.3, element: 'earth', elementResist: { fire: -0.4, ice: 0.1, earth: 0.3 }, stats: { maxHp: 175, def: 6, dmg: 18, gold: 26 } },
      { type: 'goblin', archetype: 'brawler', name: 'Goblin Raider', level: 2, count: 4, speed: 3.1, element: 'earth', elementResist: { fire: -0.3, ice: 0.1, earth: 0.2 }, stats: { maxHp: 320, def: 11, dmg: 26, gold: 52 } },
      { type: 'skeleton_archer', archetype: 'archer', name: 'Briar Marksman', level: 4, count: 4, speed: 2.7, element: 'dark', elementResist: { holy: -0.5, fire: -0.2, dark: 0.3 }, stats: { maxHp: 360, def: 11, dmg: 30, gold: 78 } },
      { type: 'dire_boar', archetype: 'charger', name: 'Tusked Briarboar', level: 5, count: 3, speed: 3.5, element: 'earth', elementResist: { fire: -0.2, earth: 0.35 }, stats: { maxHp: 560, def: 17, dmg: 38, gold: 110 } }
    ],
    boss: { type: 'golem', name: 'Titan Stone Golem', level: 8, element: 'earth', elementResist: { lightning: -0.5, earth: 0.5, holy: 0.2 }, stats: { maxHp: 2100, def: 30, dmg: 64, gold: 480 } }
  },
  {
    id: 'frostfell', name: 'Frostfell Peaks', minLevel: 6, maxLevel: 15, gateLevel: 4,
    theme: 'frostfell', color: '#38bdf8',
    // snow, frost-stone roads, frozen lakes and frost cliffs (mapData TILES 9-12)
    tiles: { ground: 9, path: 11, liquid: 10, cliff: 12 },
    decor: [{ type: 'pine_tree', weight: 4 }, { type: 'ice_crystal', weight: 3 }, { type: 'frost_monolith', weight: 2 }, { type: 'boulder', weight: 1 }],
    mobs: [
      { type: 'frost_wolf', archetype: 'charger', name: 'Frostbite Wolf', level: 6, count: 4, speed: 3.8, buffs: ['frostbite'], element: 'ice', elementResist: { fire: -0.5, ice: 0.5 }, stats: { maxHp: 780, def: 17, dmg: 46, gold: 145 } },
      { type: 'skeleton_archer', archetype: 'archer', name: 'Glacial Ranger', level: 8, count: 4, hue: 185, speed: 2.8, buffs: ['frostbite'], element: 'ice', elementResist: { fire: -0.5, ice: 0.45 }, stats: { maxHp: 820, def: 18, dmg: 52, gold: 175 } },
      { type: 'ice_elemental', archetype: 'caster', name: 'Glacial Elemental', level: 10, count: 4, speed: 2.5, buffs: ['frostbite'], element: 'ice', elementResist: { fire: -0.6, ice: 0.6 }, stats: { maxHp: 1040, def: 22, dmg: 58, gold: 220 } },
      { type: 'shield_knight', archetype: 'tank', name: 'Rimebound Vanguard', level: 12, count: 3, hue: 190, speed: 2.3, buffs: ['frostbite'], element: 'ice', elementResist: { fire: -0.4, ice: 0.55 }, stats: { maxHp: 1480, def: 30, dmg: 64, gold: 270 } }
    ],
    boss: { type: 'frost_titan', name: 'Frost Titan Ymir', level: 12, buffs: ['frostbite', 'fortified'], element: 'ice', elementResist: { fire: -0.5, ice: 0.4, holy: -0.2 }, stats: { maxHp: 4000, def: 40, dmg: 92, gold: 1150 } }
  },
  {
    id: 'wildwood', name: 'Verdant Wildwood', minLevel: 16, maxLevel: 27,
    theme: 'wildwood', color: '#4ade80',
    tiles: { ground: 13, path: 14, liquid: 15, cliff: 16 },
    decor: [{ type: 'oak_tree', weight: 5 }, { type: 'pine_tree', weight: 3 }, { type: 'giant_mushroom', weight: 2, hue: 0 }, { type: 'boulder', weight: 1 }],
    mobs: [
      { type: 'goblin', archetype: 'brawler', name: 'Wildwood Bandit', level: 17, count: 4, hue: 90 },
      { type: 'skeleton_archer', archetype: 'archer', name: 'Thornwood Bowman', level: 19, count: 4, hue: 95 },
      { type: 'volatile_imp', archetype: 'bomber', name: 'Sporeburst Imp', level: 22, count: 4, hue: 110, buffs: ['venomous'] },
      { type: 'dire_boar', archetype: 'charger', name: 'Ironhide Direboar', level: 25, count: 3, hue: 65 }
    ],
    boss: { type: 'golem', name: 'Elder Treant Oakheart', level: 28, hue: 80, scale: 1.25 }
  },
  {
    id: 'dunes', name: 'Scorched Dunes', minLevel: 28, maxLevel: 39,
    theme: 'dunes', color: '#fbbf24',
    tiles: { ground: 17, path: 18, liquid: 19, cliff: 20 },
    decor: [{ type: 'cactus', weight: 4 }, { type: 'boulder', weight: 3, hue: 20 }, { type: 'stone_pillar', weight: 1, hue: 30 }, { type: 'dead_tree', weight: 1 }],
    mobs: [
      { type: 'skeleton', archetype: 'brawler', name: 'Sun-Bleached Revenant', level: 29, count: 4, hue: 25 },
      { type: 'skeleton_archer', archetype: 'archer', name: 'Dune Deadeye', level: 32, count: 4, hue: 35 },
      { type: 'cultist', archetype: 'caster', name: 'Sunfire Heretic', level: 35, count: 4, hue: 35, buffs: ['ignited'] },
      { type: 'golem', archetype: 'tank', name: 'Sandstone Sentinel', level: 38, count: 3, hue: 30 }
    ],
    boss: { type: 'frost_titan', name: 'Pharaoh Colossus Sekhmar', level: 40, hue: 200, scale: 1.1 }
  },
  {
    id: 'mirefen', name: 'Mirefen Swamp', minLevel: 40, maxLevel: 51,
    theme: 'mirefen', color: '#84cc16',
    tiles: { ground: 21, path: 22, liquid: 23, cliff: 24 },
    decor: [{ type: 'dead_tree', weight: 4 }, { type: 'giant_mushroom', weight: 3, hue: 220 }, { type: 'oak_tree', weight: 2, hue: 40 }],
    mobs: [
      { type: 'slime', archetype: 'brawler', name: 'Bog Slime', level: 41, count: 4, hue: 60, buffs: ['venomous'] },
      { type: 'volatile_imp', archetype: 'bomber', name: 'Blight Sporeling', level: 44, count: 4, hue: 95, buffs: ['venomous'] },
      { type: 'cultist', archetype: 'caster', name: 'Mire Witchdoctor', level: 47, count: 4, hue: 120, buffs: ['venomous'] },
      { type: 'shield_knight', archetype: 'tank', name: 'Drowned Templar', level: 50, count: 3, hue: 115, buffs: ['venomous'] }
    ],
    boss: { type: 'frost_titan', name: 'Bog Behemoth Grulmoss', level: 52, hue: 270, scale: 1.15, buffs: ['venomous'] }
  },
  {
    id: 'ashen', name: 'Ashen Wastes', minLevel: 52, maxLevel: 63,
    theme: 'ashen', color: '#f97316',
    tiles: { ground: 25, path: 26, liquid: 27, cliff: 28 },
    decor: [{ type: 'boulder', weight: 3, hue: 330 }, { type: 'dead_tree', weight: 2 }, { type: 'ice_crystal', weight: 2, hue: 175 }],
    mobs: [
      { type: 'volatile_imp', archetype: 'bomber', name: 'Cinder Bomber', level: 53, count: 4, hue: 0, buffs: ['ignited'] },
      { type: 'dire_boar', archetype: 'charger', name: 'Hellfire Tusker', level: 56, count: 4, hue: 345, buffs: ['ignited'] },
      { type: 'cultist', archetype: 'caster', name: 'Pyre Acolyte', level: 59, count: 4, hue: 350, buffs: ['ignited'] },
      { type: 'golem', archetype: 'tank', name: 'Obsidian Golem', level: 62, count: 3, hue: 250 }
    ],
    boss: { type: 'frost_titan', name: 'Ember Titan Pyrrhus', level: 64, hue: 165, scale: 1.2, buffs: ['ignited', 'fortified'] }
  },
  {
    id: 'crystal', name: 'Crystal Highlands', minLevel: 64, maxLevel: 75,
    theme: 'crystal', color: '#c084fc',
    tiles: { ground: 29, path: 30, liquid: 31, cliff: 32 },
    decor: [{ type: 'ice_crystal', weight: 5, hue: 70 }, { type: 'frost_monolith', weight: 1, hue: 70 }, { type: 'boulder', weight: 2, hue: 240 }],
    mobs: [
      { type: 'ice_elemental', archetype: 'caster', name: 'Prism Sprite', level: 65, count: 4, hue: 75 },
      { type: 'skeleton_archer', archetype: 'archer', name: 'Quartz Sniper', level: 68, count: 4, hue: 270 },
      { type: 'frost_wolf', archetype: 'charger', name: 'Shardfang Stalker', level: 71, count: 4, hue: 80, buffs: ['frostbite'] },
      { type: 'shield_knight', archetype: 'tank', name: 'Amethyst Warden', level: 74, count: 3, hue: 275 }
    ],
    boss: { type: 'frost_titan', name: 'Crystal Colossus Prismara', level: 76, hue: 75, scale: 1.2, buffs: ['frostbite', 'fortified'] }
  },
  {
    id: 'shadowfell', name: 'Shadowfell Ruins', minLevel: 76, maxLevel: 87,
    theme: 'shadowfell', color: '#a855f7',
    tiles: { ground: 33, path: 34, liquid: 35, cliff: 36 },
    decor: [{ type: 'stone_pillar', weight: 3, hue: 240 }, { type: 'dead_tree', weight: 3 }, { type: 'frost_monolith', weight: 1, hue: 90 }],
    mobs: [
      { type: 'skeleton', archetype: 'brawler', name: 'Shadow Reaver', level: 77, count: 4, hue: 250 },
      { type: 'cultist', archetype: 'caster', name: 'Void Ritualist', level: 80, count: 4, hue: 265, buffs: ['venomous'] },
      { type: 'volatile_imp', archetype: 'bomber', name: 'Dread Wisp Imp', level: 83, count: 4, hue: 275 },
      { type: 'shield_knight', archetype: 'tank', name: 'Dread Knight', level: 86, count: 3, hue: 255 }
    ],
    boss: { type: 'frost_titan', name: 'Lich King Morvath', level: 88, hue: 95, scale: 1.2, buffs: ['venomous', 'fortified'] }
  },
  {
    id: 'celestial', name: 'Celestial Reach', minLevel: 88, maxLevel: 100,
    theme: 'celestial', color: '#fde68a',
    tiles: { ground: 37, path: 38, liquid: 39, cliff: 40 },
    decor: [{ type: 'stone_pillar', weight: 3, hue: 0 }, { type: 'ice_crystal', weight: 3, hue: 230 }, { type: 'frost_monolith', weight: 1, hue: 230 }],
    mobs: [
      { type: 'ice_elemental', archetype: 'caster', name: 'Star Seraph', level: 89, count: 4, hue: 220 },
      { type: 'skeleton_archer', archetype: 'archer', name: 'Astral Huntsman', level: 92, count: 4, hue: 48 },
      { type: 'dire_boar', archetype: 'charger', name: 'Solaris Charger', level: 95, count: 4, hue: 45 },
      { type: 'shield_knight', archetype: 'tank', name: 'Celestial Paladin', level: 98, count: 3, hue: 50 }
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

// Field zones are PoE2-style procedural narrow-path ARPG farming maps (112x112)
// carved through impassable cliffs and chasms into winding farming lanes (5-8 tiles wide),
// branching loops/switchbacks/chokepoints, Boss Arena, Waypoint Camp, and rewarding side
// alcoves (Chests & Shrines) packed with dense monster groups and Rare Elite guardians.
const FIELD_SIZE = 112;
const FIELD_MOB_MULT = 4;
const FIELD_MID = Math.floor(FIELD_SIZE / 2);
const SOUTH_PORTAL = { x: FIELD_MID, y: FIELD_SIZE - 6 };   // back to the previous zone
const SOUTH_ARRIVAL = { x: FIELD_MID, y: FIELD_SIZE - 9 };
const NORTH_PORTAL = { x: FIELD_MID, y: 4 };                // on to the next zone
const NORTH_ARRIVAL = { x: FIELD_MID, y: 7 };
const BOSS_ARENA = { x: FIELD_MID, y: 15, r: 6.5 };

// Raid boss spawn pockets (from raidBosses.ts) that must stay carved and connected
const RAID_BOSS_POCKETS: Record<string, { x: number; y: number; r: number }> = {
  frostfell: { x: FIELD_MID + 9, y: 20, r: 4.8 },
  celestial: { x: FIELD_MID - 9, y: 34, r: 4.8 }
};

type FieldArchetype = 'ravine' | 'twin_loop' | 'switchback' | 'causeway';
const FIELD_ARCHETYPES: FieldArchetype[] = ['ravine', 'twin_loop', 'switchback', 'causeway'];

function seededRandom(seed: any) {
  let s = seed;
  return () => {
    const x = Math.sin(s++) * 10000;
    return x - Math.floor(x);
  };
}

// Smooth 2D value noise for organic canyon walls & shoreline jitter
function edgeNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const h = (ix: number, iy: number) => {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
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

function generateFieldMap(zone: any, seedOverride?: number) {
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
  const seed = seedOverride !== undefined ? seedOverride : (1000 + zone.index * 97);
  const rand = seededRandom(seed);
  const width = FIELD_SIZE, height = FIELD_SIZE;
  const archetype: FieldArchetype = FIELD_ARCHETYPES[Math.abs(zone.index) % FIELD_ARCHETYPES.length];
  const mirror = (zone.index % 2 === 1) ? -1 : 1;

  // Start completely filled with impassable cliff walls; carve PoE2 corridors, loops, plazas & alcoves.
  const tiles: number[][] = Array.from({ length: height }, () => new Array(width).fill(T.cliff));
  // Track lane centerline distance so decor never clogs narrow passages
  const laneCore = new Uint8Array(width * height);
  const clampCoord = (v: number, lo = 5, hi = width - 6) => Math.max(lo, Math.min(hi, v));

  // Stamp an organic walkable circle (ground + optional central path)
  const carveDisk = (cx: number, cy: number, radius: number, pathRadius = 0, markCore = false) => {
    const rCeil = Math.ceil(radius + 2);
    const x0 = Math.max(3, Math.floor(cx - rCeil)), x1 = Math.min(width - 4, Math.ceil(cx + rCeil));
    const y0 = Math.max(3, Math.floor(cy - rCeil)), y1 = Math.min(height - 4, Math.ceil(cy + rCeil));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        const jitter = (edgeNoise(x * 0.22, y * 0.22, seed + 17) - 0.5) * 1.15;
        if (d <= radius + jitter) {
          if (tiles[y][x] === T.cliff || tiles[y][x] === T.liquid) tiles[y][x] = T.ground;
          if (pathRadius > 0 && d <= pathRadius + jitter * 0.45) tiles[y][x] = T.path;
          if (markCore && d <= Math.max(1.6, radius * 0.55)) laneCore[y * width + x] = 1;
        }
      }
    }
  };

  // Carve a smooth winding polyline corridor with variable width (5-8 tiles wide = halfWidth 2.5-4.0)
  const lanePoints: Array<{ x: number; y: number; choke?: boolean }> = [];
  const carvePolyline = (
    pts: Array<{ x: number; y: number; r?: number; choke?: boolean }>,
    defaultHalfW = 3.2,
    pathHalfW = 1.25,
    recordWaypoints = true
  ) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.ceil(dist * 1.6));
      const rA = a.r ?? defaultHalfW;
      const rB = b.r ?? defaultHalfW;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        // Subtle organic curve sway on longer segments
        const sway = dist > 10 ? Math.sin(t * Math.PI) * ((edgeNoise(i * 1.7, t * 2.1, seed + 53) - 0.5) * 2.6) : 0;
        const nx = -(b.y - a.y) / (dist || 1);
        const ny = (b.x - a.x) / (dist || 1);
        const px = clampCoord(a.x + (b.x - a.x) * t + nx * sway, 6, width - 7);
        const py = clampCoord(a.y + (b.y - a.y) * t + ny * sway, 5, height - 6);
        const r = rA + (rB - rA) * t;
        carveDisk(px, py, r, pathHalfW, true);
        if (recordWaypoints && s % 5 === 0) {
          lanePoints.push({ x: px, y: py, choke: !!(a.choke || b.choke || r <= 2.75) });
        }
      }
    }
  };

  // Build archetype-specific lane skeleton connecting South Portal -> Boss Arena -> North Portal
  const jx = (base: number, span = 4) => clampCoord(base + (rand() - 0.5) * span, 14, width - 15);
  const jy = (base: number, span = 4) => clampCoord(base + (rand() - 0.5) * span, 22, height - 16);

  let campAnchor = { x: FIELD_MID + mirror * 10, y: 58 };
  let alcoveAnchors: Array<{ x: number; y: number; joinX: number; joinY: number }> = [];

  if (archetype === 'ravine') {
    // Winding Ravine: S-curving gorge with tight chokepoints + mid-map split loop around a rocky massif
    const s1 = { x: jx(FIELD_MID + mirror * 12), y: jy(88), r: 3.3 };
    const splitS = { x: jx(FIELD_MID + mirror * 4), y: jy(74), r: 3.6 };
    const westMid1 = { x: jx(FIELD_MID - mirror * 24, 5), y: jy(62), r: 3.1 };
    const westChoke = { x: jx(FIELD_MID - mirror * 28, 4), y: jy(48), r: 2.6, choke: true };
    const westMid2 = { x: jx(FIELD_MID - mirror * 18, 4), y: jy(35), r: 3.2 };
    const eastMid1 = { x: jx(FIELD_MID + mirror * 24, 5), y: jy(60), r: 3.0 };
    const eastChoke = { x: jx(FIELD_MID + mirror * 26, 4), y: jy(45), r: 2.6, choke: true };
    const eastMid2 = { x: jx(FIELD_MID + mirror * 16, 4), y: jy(34), r: 3.2 };
    const mergeN = { x: jx(FIELD_MID - mirror * 4), y: jy(27), r: 3.5 };

    carvePolyline([
      { x: FIELD_MID, y: SOUTH_PORTAL.y, r: 3.8 },
      { x: FIELD_MID, y: SOUTH_ARRIVAL.y, r: 3.6 },
      s1,
      splitS
    ], 3.3, 1.35);
    carvePolyline([splitS, westMid1, westChoke, westMid2, mergeN], 3.0, 1.25);
    carvePolyline([splitS, eastMid1, eastChoke, eastMid2, mergeN], 3.0, 1.25);
    carvePolyline([mergeN, { x: BOSS_ARENA.x, y: BOSS_ARENA.y, r: 3.6 }, { x: NORTH_PORTAL.x, y: NORTH_PORTAL.y, r: 3.2 }], 3.4, 1.4);

    campAnchor = { x: clampCoord(splitS.x + mirror * 7, 14, width - 15), y: splitS.y - 2 };
    alcoveAnchors = [
      { x: clampCoord(s1.x - mirror * 18, 12, width - 13), y: clampCoord(s1.y - 2, 24, height - 16), joinX: s1.x, joinY: s1.y },
      { x: clampCoord(eastMid1.x + mirror * 14, 12, width - 13), y: clampCoord(eastMid1.y + 4, 24, height - 16), joinX: eastMid1.x, joinY: eastMid1.y },
      { x: clampCoord(westMid2.x - mirror * 15, 12, width - 13), y: clampCoord(westMid2.y - 5, 22, height - 16), joinX: westMid2.x, joinY: westMid2.y },
      { x: clampCoord(eastMid2.x + mirror * 15, 12, width - 13), y: clampCoord(eastMid2.y - 6, 22, height - 16), joinX: eastMid2.x, joinY: eastMid2.y }
    ];
  } else if (archetype === 'twin_loop') {
    // Twin-Lane Canyon Loop: two parallel winding canyon lanes linked by 2 cross-bridges
    const forkS = { x: FIELD_MID, y: jy(91, 3), r: 3.6 };
    const w1 = { x: jx(24, 5), y: jy(80), r: 3.2 };
    const w2 = { x: jx(20, 5), y: jy(62), r: 2.8, choke: true };
    const w3 = { x: jx(28, 5), y: jy(44), r: 3.2 };
    const w4 = { x: jx(34, 4), y: jy(29), r: 3.1 };
    const e1 = { x: jx(88, 5), y: jy(79), r: 3.2 };
    const e2 = { x: jx(92, 5), y: jy(60), r: 2.8, choke: true };
    const e3 = { x: jx(84, 5), y: jy(42), r: 3.2 };
    const e4 = { x: jx(78, 4), y: jy(28), r: 3.1 };
    const hubMid = { x: jx(FIELD_MID, 6), y: jy(56, 4), r: 3.8 };
    const joinN = { x: FIELD_MID, y: 24, r: 3.6 };

    carvePolyline([{ x: FIELD_MID, y: SOUTH_PORTAL.y, r: 3.8 }, forkS], 3.5, 1.4);
    carvePolyline([forkS, w1, w2, w3, w4, joinN], 3.1, 1.25);
    carvePolyline([forkS, e1, e2, e3, e4, joinN], 3.1, 1.25);
    // Two cross-bridges creating rich farming loops
    carvePolyline([w2, hubMid, e2], 2.75, 1.15);
    carvePolyline([w3, { x: FIELD_MID, y: 40, r: 2.6, choke: true }, e3], 2.65, 1.1);
    carvePolyline([joinN, { x: BOSS_ARENA.x, y: BOSS_ARENA.y, r: 3.6 }, { x: NORTH_PORTAL.x, y: NORTH_PORTAL.y, r: 3.2 }], 3.5, 1.4);

    campAnchor = { x: hubMid.x, y: hubMid.y };
    alcoveAnchors = [
      { x: clampCoord(w1.x - 10, 11, width - 12), y: clampCoord(w1.y - 4, 24, height - 16), joinX: w1.x, joinY: w1.y },
      { x: clampCoord(e1.x + 10, 11, width - 12), y: clampCoord(e1.y - 6, 24, height - 16), joinX: e1.x, joinY: e1.y },
      { x: clampCoord(w3.x - 14, 11, width - 12), y: clampCoord(w3.y - 7, 22, height - 16), joinX: w3.x, joinY: w3.y },
      { x: clampCoord(e3.x + 14, 11, width - 12), y: clampCoord(e3.y - 8, 22, height - 16), joinX: e3.x, joinY: e3.y }
    ];
  } else if (archetype === 'switchback') {
    // Zigzag Switchback Pass: sweeping mountain hairpins + a daring central shortcut cut
    const p1 = { x: jx(FIELD_MID + mirror * 28, 5), y: jy(88, 3), r: 3.3 };
    const p2 = { x: jx(FIELD_MID + mirror * 34, 4), y: jy(74, 3), r: 3.1 };
    const p3 = { x: jx(FIELD_MID - mirror * 30, 5), y: jy(64, 3), r: 2.9, choke: true };
    const p4 = { x: jx(FIELD_MID - mirror * 34, 4), y: jy(50, 3), r: 3.2 };
    const p5 = { x: jx(FIELD_MID + mirror * 30, 5), y: jy(40, 3), r: 2.9, choke: true };
    const p6 = { x: jx(FIELD_MID + mirror * 22, 4), y: jy(28, 3), r: 3.2 };

    carvePolyline([
      { x: FIELD_MID, y: SOUTH_PORTAL.y, r: 3.8 },
      { x: FIELD_MID, y: SOUTH_ARRIVAL.y, r: 3.5 },
      p1, p2, p3, p4, p5, p6,
      { x: BOSS_ARENA.x, y: BOSS_ARENA.y, r: 3.6 },
      { x: NORTH_PORTAL.x, y: NORTH_PORTAL.y, r: 3.2 }
    ], 3.2, 1.3);
    // Vertical canyon shortcut cut linking lower & upper switchbacks into a fast loop
    carvePolyline([
      { x: FIELD_MID + mirror * 6, y: Math.round((p2.y + p3.y) / 2), r: 2.65, choke: true },
      { x: FIELD_MID - mirror * 4, y: Math.round((p4.y + p5.y) / 2), r: 2.65, choke: true }
    ], 2.65, 1.1);

    campAnchor = { x: clampCoord(FIELD_MID - mirror * 10, 14, width - 15), y: Math.round((p3.y + p4.y) / 2) };
    alcoveAnchors = [
      { x: clampCoord(FIELD_MID - mirror * 26, 12, width - 13), y: clampCoord(p1.y - 2, 24, height - 16), joinX: FIELD_MID, joinY: SOUTH_ARRIVAL.y - 4 },
      { x: clampCoord(p2.x + mirror * 8, 12, width - 13), y: clampCoord(p2.y - 10, 24, height - 16), joinX: p2.x, joinY: p2.y },
      { x: clampCoord(p4.x - mirror * 8, 12, width - 13), y: clampCoord(p4.y - 12, 22, height - 16), joinX: p4.x, joinY: p4.y },
      { x: clampCoord(p6.x + mirror * 14, 12, width - 13), y: clampCoord(p6.y - 4, 22, height - 16), joinX: p6.x, joinY: p6.y }
    ];
  } else {
    // Ruined Causeway: interconnected combat plazas & narrow stone bridges over chasms + flanking loop
    const isle1 = { x: jx(FIELD_MID - mirror * 14, 5), y: jy(82, 3), r: 5.2 };
    const isle2 = { x: jx(FIELD_MID + mirror * 12, 5), y: jy(58, 3), r: 5.5 };
    const isle3 = { x: jx(FIELD_MID - mirror * 12, 5), y: jy(35, 3), r: 5.2 };
    const flank1 = { x: jx(FIELD_MID + mirror * 32, 4), y: jy(76, 3), r: 3.0 };
    const flank2 = { x: jx(FIELD_MID - mirror * 32, 4), y: jy(48, 3), r: 2.8, choke: true };

    // Main causeway spine across the 3 terraced combat plazas
    carvePolyline([
      { x: FIELD_MID, y: SOUTH_PORTAL.y, r: 3.6 },
      { x: isle1.x, y: isle1.y, r: 3.0 },
      { x: Math.round((isle1.x + isle2.x) / 2), y: Math.round((isle1.y + isle2.y) / 2), r: 2.6, choke: true },
      { x: isle2.x, y: isle2.y, r: 3.0 },
      { x: Math.round((isle2.x + isle3.x) / 2), y: Math.round((isle2.y + isle3.y) / 2), r: 2.6, choke: true },
      { x: isle3.x, y: isle3.y, r: 3.0 },
      { x: BOSS_ARENA.x, y: BOSS_ARENA.y, r: 3.4 },
      { x: NORTH_PORTAL.x, y: NORTH_PORTAL.y, r: 3.2 }
    ], 2.85, 1.55);
    // Flanking causeway arcs for looping
    carvePolyline([{ x: isle1.x, y: isle1.y, r: 2.9 }, flank1, { x: isle2.x, y: isle2.y, r: 2.9 }], 2.8, 1.25);
    carvePolyline([{ x: isle2.x, y: isle2.y, r: 2.9 }, flank2, { x: isle3.x, y: isle3.y, r: 2.9 }], 2.8, 1.25);

    carveDisk(isle1.x, isle1.y, isle1.r, 2.8, false);
    carveDisk(isle2.x, isle2.y, isle2.r, 3.0, false);
    carveDisk(isle3.x, isle3.y, isle3.r, 2.8, false);

    campAnchor = { x: clampCoord(isle2.x + mirror * 10, 14, width - 15), y: isle2.y + 3 };
    alcoveAnchors = [
      { x: clampCoord(isle1.x - mirror * 18, 12, width - 13), y: clampCoord(isle1.y - 3, 24, height - 16), joinX: isle1.x, joinY: isle1.y },
      { x: clampCoord(flank1.x + mirror * 10, 12, width - 13), y: clampCoord(flank1.y - 12, 24, height - 16), joinX: flank1.x, joinY: flank1.y },
      { x: clampCoord(flank2.x - mirror * 10, 12, width - 13), y: clampCoord(flank2.y - 10, 22, height - 16), joinX: flank2.x, joinY: flank2.y },
      { x: clampCoord(isle3.x + mirror * 24, 12, width - 13), y: clampCoord(isle3.y - 6, 22, height - 16), joinX: isle3.x, joinY: isle3.y }
    ];
  }

  // Carve major plazas: South Portal staging area, North Portal exit, Boss Arena, Waypoint Camp, Side Alcoves
  carveDisk(SOUTH_PORTAL.x, SOUTH_PORTAL.y, 5.4, 3.2, true);
  carveDisk(SOUTH_ARRIVAL.x, SOUTH_ARRIVAL.y, 4.6, 2.4, true);
  carveDisk(NORTH_PORTAL.x, NORTH_PORTAL.y, 4.4, 2.8, true);
  carveDisk(NORTH_ARRIVAL.x, NORTH_ARRIVAL.y, 3.8, 2.0, true);
  carveDisk(BOSS_ARENA.x, BOSS_ARENA.y, BOSS_ARENA.r + 0.8, BOSS_ARENA.r, true);

  const campPos = { x: Math.round(campAnchor.x), y: Math.round(campAnchor.y), r: 4.0, kind: 'camp' };
  carveDisk(campPos.x, campPos.y, campPos.r + 0.5, 2.8, false);
  // Ensure camp is linked cleanly to nearest lane waypoint
  const nearestLane = (px: number, py: number) => {
    let best = { x: FIELD_MID, y: Math.max(20, Math.min(height - 14, py)) };
    let bestD = Infinity;
    for (const lp of lanePoints) {
      const d = Math.hypot(lp.x - px, lp.y - py);
      if (d < bestD) { bestD = d; best = lp; }
    }
    return best;
  };
  const campJoin = nearestLane(campPos.x, campPos.y);
  carvePolyline([{ x: campPos.x, y: campPos.y, r: 2.8 }, { x: campJoin.x, y: campJoin.y, r: 2.8 }], 2.8, 1.2, false);

  // Four rewarding side alcoves housing Field Chests & Buff Shrines
  const alcoveConfigs = [
    { kind: 'chest', isGold: false },
    { kind: 'shrine', shrineKind: zone.index % 2 === 0 ? 'might' : 'swiftness' },
    { kind: 'chest', isGold: true },
    { kind: 'shrine', shrineKind: 'fortune' }
  ];
  const sideClearings = alcoveAnchors.map((a, idx) => {
    const cfg = alcoveConfigs[idx];
    const cx = Math.round(a.x), cy = Math.round(a.y), r = cfg.kind === 'chest' && cfg.isGold ? 4.4 : 4.1;
    carvePolyline([{ x: cx, y: cy, r: 2.5 }, { x: a.joinX, y: a.joinY, r: 2.7 }], 2.5, 1.0, false);
    carveDisk(cx, cy, r + 0.4, 2.8, false);
    return { x: cx, y: cy, r, ...cfg };
  });

  // Carve Raid Boss pocket if this zone hosts a scheduled World Raid Boss
  const raidPocket = RAID_BOSS_POCKETS[zone.id];
  if (raidPocket) {
    const rJoin = nearestLane(raidPocket.x, raidPocket.y);
    carvePolyline([{ x: raidPocket.x, y: raidPocket.y, r: 3.0 }, { x: rJoin.x, y: rJoin.y, r: 3.0 }], 3.0, 1.3, false);
    carveDisk(raidPocket.x, raidPocket.y, raidPocket.r, 3.0, false);
  }

  // Paint dramatic scenic liquid chasms / rivers / lakes inside the impassable cliff walls
  // (never overwriting walkable ground/path, so navigation is 100% preserved!)
  const chasmCount = archetype === 'causeway' ? 22 : 13;
  const liquidPools: Array<{ x: number; y: number; r: number }> = [];
  for (let i = 0; i < chasmCount; i++) {
    const lx = 8 + rand() * (width - 16);
    const ly = 10 + rand() * (height - 20);
    const lr = archetype === 'causeway' ? (5.0 + rand() * 5.5) : (3.6 + rand() * 4.2);
    liquidPools.push({ x: lx, y: ly, r: lr });
    const rCeil = Math.ceil(lr + 2);
    const x0 = Math.max(3, Math.floor(lx - rCeil)), x1 = Math.min(width - 4, Math.ceil(lx + rCeil));
    const y0 = Math.max(3, Math.floor(ly - rCeil)), y1 = Math.min(height - 4, Math.ceil(ly + rCeil));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (tiles[y][x] !== T.cliff) continue;
        const d = Math.hypot((x - lx) * 1.08, y - ly);
        const jitter = (edgeNoise(x * 0.2, y * 0.2, seed + 91) - 0.5) * 1.4;
        if (d < lr + jitter) tiles[y][x] = T.liquid;
      }
    }
  }

  // Hard outer cliff border (2 tiles thick)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x <= 1 || x >= width - 2 || y <= 1 || y >= height - 2) tiles[y][x] = T.cliff;
    }
  }

  // Belt-and-suspenders BFS reachability guarantee from SOUTH_ARRIVAL to every critical target
  const blocking = new Set([T.liquid, T.cliff]);
  const bfsVisited = () => {
    const vis = new Uint8Array(width * height);
    const sx = Math.floor(SOUTH_ARRIVAL.x), sy = Math.floor(SOUTH_ARRIVAL.y);
    if (blocking.has(tiles[sy][sx])) tiles[sy][sx] = T.path;
    const qx = new Int16Array(width * height);
    const qy = new Int16Array(width * height);
    let head = 0, tail = 0;
    vis[sy * width + sx] = 1;
    qx[tail] = sx; qy[tail] = sy; tail++;
    while (head < tail) {
      const cx = qx[head], cy = qy[head]; head++;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let d = 0; d < 4; d++) {
        const nx = cx + dirs[d][0], ny = cy + dirs[d][1];
        if (nx <= 1 || nx >= width - 2 || ny <= 1 || ny >= height - 2) continue;
        const idx = ny * width + nx;
        if (vis[idx] || blocking.has(tiles[ny][nx])) continue;
        vis[idx] = 1;
        qx[tail] = nx; qy[tail] = ny; tail++;
      }
    }
    return vis;
  };

  const criticalTargets = [
    { x: NORTH_PORTAL.x, y: NORTH_PORTAL.y },
    { x: NORTH_ARRIVAL.x, y: NORTH_ARRIVAL.y },
    { x: BOSS_ARENA.x, y: BOSS_ARENA.y },
    { x: campPos.x, y: campPos.y },
    ...sideClearings.map(c => ({ x: c.x, y: c.y })),
    ...(raidPocket ? [{ x: raidPocket.x, y: raidPocket.y }] : [])
  ];
  let reachable = bfsVisited();
  let carvedFallback = false;
  for (const tgt of criticalTargets) {
    const tx = Math.floor(tgt.x), ty = Math.floor(tgt.y);
    if (!reachable[ty * width + tx]) {
      const join = nearestLane(tgt.x, tgt.y);
      carvePolyline([{ x: tgt.x, y: tgt.y, r: 2.8 }, { x: join.x, y: join.y, r: 2.8 }], 2.8, 1.2, false);
      carvedFallback = true;
    }
  }
  if (carvedFallback) reachable = bfsVisited();

  const allPois = [
    { x: BOSS_ARENA.x, y: BOSS_ARENA.y, r: BOSS_ARENA.r, kind: 'boss_arena' },
    campPos,
    ...sideClearings,
    ...(raidPocket ? [{ x: raidPocket.x, y: raidPocket.y, r: raidPocket.r, kind: 'raid_pocket' }] : [])
  ];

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
  const campSide = campPos.x >= FIELD_MID ? 1 : -1;
  obstacles.push({
    id: `${zone.id}_camp_fire`, x: campPos.x, y: campPos.y, type: 'campfire',
    label: '🔥 Waypoint Camp (Restores HP/MP)', collidable: false, radius: 0.55
  });
  obstacles.push({
    id: `${zone.id}_camp_sign`, x: campPos.x - campSide * 2.1, y: campPos.y - 1.3, type: 'signpost',
    label: `North → ${zone.boss.name} [Lv. ${zone.boss.level}]`, collidable: true, radius: 0.4
  });
  obstacles.push({
    id: `${zone.id}_camp_crates`, x: campPos.x + campSide * 1.9, y: campPos.y + 1.4, type: 'crates',
    variant: zone.index % 2, collidable: true, radius: 0.45
  });

  // 3. Side Alcoves: Field Treasure Chests & Buff Shrines framed by thematic ruins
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
    const dirAway = c.x < FIELD_MID ? Math.PI : 0;
    for (const off of [-0.7, 0, 0.7]) {
      const a = dirAway + off;
      const rx = +(c.x + Math.cos(a) * (c.r + 0.3)).toFixed(1);
      const ry = +(c.y + Math.sin(a) * (c.r + 0.3)).toFixed(1);
      obstacles.push({
        id: `${zone.id}_clearing_ruin_${idx}_${off}`, x: rx, y: ry,
        type: off === 0 ? pillarType : rockType,
        hue: off === 0 ? pillarHue : rockHue,
        collidable: true, radius: (DECOR_RADIUS as any)[off === 0 ? pillarType : rockType] || 0.5
      });
    }
  });

  // 4. Canyon-edge & lane-margin decor: trees, boulders, crystals hugging the cliff walls
  // (never placed on T.path or laneCore so narrow PoE2 corridors stay silky-smooth to traverse)
  const totalWeight = zone.decor.reduce((s: any, d: any) => s + d.weight, 0);
  const pickDecor = () => {
    let pick = rand() * totalWeight;
    return zone.decor.find((d: any) => (pick -= d.weight) < 0) || zone.decor[0];
  };
  const nearCliffOrLiquid = (tx: number, ty: number) => {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const t = tiles[ty + dy]?.[tx + dx];
        if (t === T.cliff || t === T.liquid) return true;
      }
    }
    return false;
  };

  const DECOR_TRIES = Math.round(135 * (width * height) / (42 * 42));
  for (let i = 0; i < DECOR_TRIES; i++) {
    const tx = Math.floor(rand() * (width - 6)) + 3;
    const ty = Math.floor(rand() * (height - 6)) + 3;
    if (tiles[ty][tx] !== T.ground) continue;
    if (laneCore[ty * width + tx]) continue;
    if (!nearCliffOrLiquid(tx, ty)) continue;
    if (Math.hypot(tx - FIELD_MID, ty - SOUTH_PORTAL.y) < 5.5 || Math.hypot(tx - FIELD_MID, ty - NORTH_PORTAL.y) < 5.0) continue;
    if (allPois.some(p => Math.hypot(tx - p.x, ty - p.y) < p.r + 1.8)) continue;
    if (obstacles.some(o => Math.hypot(o.x - tx, o.y - ty) < 2.2)) continue;
    const deco = pickDecor();
    obstacles.push({
      id: `${zone.id}_deco_${tx}_${ty}`, x: tx, y: ty, type: deco.type,
      hue: deco.hue, collidable: true, radius: (DECOR_RADIUS as any)[deco.type] || 0.6
    });
  }

  const map: any = {
    width, height, tiles, obstacles,
    theme: zone.theme,
    archetype,
    zoneId: zone.id,
    zoneName: zone.name,
    bossArena: { x: BOSS_ARENA.x, y: BOSS_ARENA.y, r: BOSS_ARENA.r, color: zone.color },
    pois: sideClearings,
    camp: campPos,
    blockingTiles: [T.liquid, T.cliff],
    spawnPoint: SOUTH_ARRIVAL,
    arrivals: { south: SOUTH_ARRIVAL, north: NORTH_ARRIVAL }
  };
  // Keep reachable mask non-enumerable so clients never receive it over the wire
  Object.defineProperty(map, '_reachable', { value: reachable, enumerable: false });
  Object.defineProperty(map, '_lanePoints', { value: lanePoints, enumerable: false });
  return map;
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

// Mob roster for a zone: dense PoE2-style packs (4-7 mobs tightly clustered) along
// the carved lanes & chokepoints, roaming scouts, Rare Elite guardians (+ escorts)
// defending side alcoves, and the Zone Boss staged in its Boss Arena.
function buildFieldMobs(zone: any, map: any) {
  if (zone.custom) return null; // a hand-made zone (custom: true) keeps its own roster
  const rand = seededRandom(5000 + zone.index * 131);
  const blocking = new Set(map.blockingTiles);
  const reachable: Uint8Array | undefined = map._reachable;
  const spots: Array<{ x: number; y: number }> = [];
  const yMin = 10, yMax = map.height - 11;
  const grid = fieldObstacleGrid(map);
  const camp = map.camp;
  const arena = map.bossArena || BOSS_ARENA;

  const isSafeSpot = (tx: number, ty: number, allowNearPoi = false) => {
    if (tx < 3 || tx >= map.width - 3 || ty < 3 || ty >= map.height - 3) return false;
    if (blocking.has(map.tiles[ty][tx])) return false;
    if (reachable && !reachable[ty * map.width + tx]) return false;
    const cx = tx + 0.5, cy = ty + 0.5;
    if (Math.hypot(cx - SOUTH_ARRIVAL.x, cy - SOUTH_ARRIVAL.y) < 6.5) return false;
    if (Math.hypot(cx - NORTH_PORTAL.x, cy - NORTH_PORTAL.y) < 5.0) return false;
    if (camp && Math.hypot(cx - camp.x, cy - camp.y) < camp.r + 2.2) return false;
    if (!allowNearPoi && Math.hypot(cx - arena.x, cy - arena.y) < arena.r + 1.8) return false;
    if (hasNearObstacleCollision(grid, cx, cy, 0.62)) return false;
    return true;
  };

  for (let y = yMin; y <= yMax; y++) {
    for (let x = 4; x <= map.width - 4; x++) {
      if (isSafeSpot(x, y, false)) spots.push({ x, y });
    }
  }

  const ELITE_AFFIX_POOL = ['hasted', 'shielded', 'vampiric', 'molten', 'fortified'];
  const ELITE_TITLES: Record<string, string> = {
    hasted: 'Swift',
    shielded: 'Aegis',
    vampiric: 'Blood',
    molten: 'Molten',
    fortified: 'Iron'
  };

  const defs: any[] = [];
  const makeMobDef = (m: any, s: { x: number; y: number }, isElite = false, patrol = 2.6) => {
    const level = m.level + (isElite ? 2 : Math.floor(rand() * 3));
    const baseStats = { ...mobStats(level, false), ...(m.stats || {}) };
    if (m.stats && m.stats.maxHp) baseStats.maxHp = Math.round(m.stats.maxHp * mobHpMult(level));
    const arch = m.archetype || (m.type === 'golem' || m.type === 'shield_knight' ? 'tank'
      : m.type === 'skeleton_archer' ? 'archer'
      : m.type === 'cultist' || m.type === 'ice_elemental' ? 'caster'
      : m.type === 'volatile_imp' ? 'bomber'
      : m.type === 'dire_boar' || m.type === 'frost_wolf' ? 'charger' : 'brawler');

    // Archetype stat identity: tanks are beefy with a guard shield; archers/casters/bombers are nimbler
    if (arch === 'tank') {
      baseStats.maxHp = Math.round(baseStats.maxHp * 1.25);
      baseStats.def = Math.round(baseStats.def * 1.2);
    } else if (arch === 'bomber') {
      baseStats.maxHp = Math.round(baseStats.maxHp * 0.85);
      baseStats.dmg = Math.round(baseStats.dmg * 1.15);
    } else if (arch === 'archer' || arch === 'caster') {
      baseStats.maxHp = Math.round(baseStats.maxHp * 0.9);
      baseStats.dmg = Math.round(baseStats.dmg * 1.1);
    }

    const buffs = [...(m.buffs || [])];
    let displayName = m.name;
    let shield = arch === 'tank' ? Math.round(baseStats.maxHp * 0.25) : 0;

    if (isElite) {
      baseStats.maxHp = Math.round(baseStats.maxHp * 2.8);
      baseStats.dmg = Math.round(baseStats.dmg * 1.45);
      baseStats.def = Math.round(baseStats.def * 1.25);
      baseStats.exp = Math.round(baseStats.exp * 3.5);
      baseStats.gold = Math.round(baseStats.gold * 3.5);
      const affix1 = ELITE_AFFIX_POOL[Math.floor(rand() * ELITE_AFFIX_POOL.length)];
      if (!buffs.includes(affix1)) buffs.push(affix1);
      if (level >= 15 && rand() < 0.5) {
        const affix2 = ELITE_AFFIX_POOL[Math.floor(rand() * ELITE_AFFIX_POOL.length)];
        if (!buffs.includes(affix2)) buffs.push(affix2);
      }
      if (buffs.includes('shielded')) shield = Math.max(shield, Math.round(baseStats.maxHp * 0.35));
      if (buffs.includes('fortified')) baseStats.def = Math.round(baseStats.def * 1.25);
      displayName = `★ ${ELITE_TITLES[affix1] || 'Rare'} ${m.name}`;
    }

    return {
      type: m.type,
      archetype: arch,
      name: displayName,
      level,
      hue: m.hue,
      scale: isElite ? +((m.scale || 1) * 1.3).toFixed(2) : m.scale,
      isElite,
      buffs,
      element: m.element,
      elementResist: m.elementResist,
      ...baseStats,
      ...(shield > 0 ? { shield, maxShield: shield } : {}),
      respawnSec: isElite ? 45 : 28,
      speed: m.speed || (arch === 'tank' ? 2.2 : arch === 'charger' ? 3.6 : arch === 'bomber' ? 3.5 : arch === 'archer' ? 2.8 : 2.9),
      zone: { minX: s.x - patrol, maxX: s.x + patrol, minY: s.y - patrol, maxY: s.y + patrol },
      spawn: { x: s.x + 0.5, y: s.y + 0.5 }
    };
  };

  // Track pack anchors across species so packs space cleanly along the carved lanes & chokepoints
  const packAnchors: Array<{ x: number; y: number }> = [];
  const chokeWaypoints: Array<{ x: number; y: number; choke?: boolean }> = (map._lanePoints || []).filter((p: any) => p.choke);
  let lanePackIndex = 0;

  zone.mobs.forEach((m: any, mi: any) => {
    // Each species keeps to its own north-south progression band (south -> north = weaker -> stronger)
    const bandH = (yMax - yMin) / zone.mobs.length;
    const bandMinY = yMax - (mi + 1) * bandH;
    const bandMaxY = yMax - mi * bandH;
    const band = spots.filter(s => s.y >= bandMinY && s.y <= bandMaxY);
    const pool = band.length ? band : spots;
    const total = m.count * FIELD_MOB_MULT;
    let placed = 0;

    // Seed chokepoint ambush packs first inside this species' band (2-4 mobs, lead can be Rare)
    const bandChokes = chokeWaypoints.filter(c => c.y >= bandMinY && c.y <= bandMaxY);
    for (const ch of bandChokes) {
      if (placed >= total) break;
      const nearby = pool.filter(s => Math.hypot(s.x - ch.x, s.y - ch.y) <= 3.0);
      if (!nearby.length) continue;
      const packSize = Math.min(total - placed, 2 + Math.floor(rand() * 3));
      const promoteLead = (lanePackIndex++ % 4 === 2);
      packAnchors.push({ x: ch.x, y: ch.y });
      for (let k = 0; k < packSize; k++) {
        const s = nearby[Math.floor(rand() * nearby.length)];
        defs.push(makeMobDef(m, s, promoteLead && k === 0, 2.2));
        placed++;
      }
    }

    // ~85% of the band spawns in deliberate PoE2-style packs of 2-4 spaced >= 8.5 tiles apart
    const packTarget = Math.floor(total * 0.85);
    while (placed < packTarget && pool.length) {
      let anchor = pool[Math.floor(rand() * pool.length)];
      for (let tries = 0; tries < 10; tries++) {
        const cand = pool[Math.floor(rand() * pool.length)];
        if (packAnchors.every(a => Math.hypot(a.x - cand.x, a.y - cand.y) >= 8.5)) {
          anchor = cand;
          break;
        }
      }
      packAnchors.push(anchor);
      const packSize = Math.min(packTarget - placed, 2 + Math.floor(rand() * 3));
      const promoteLead = (lanePackIndex++ % 4 === 2);
      const nearby = pool.filter(s => Math.hypot(s.x - anchor.x, s.y - anchor.y) <= 2.7);
      for (let k = 0; k < packSize; k++) {
        const s = nearby.length ? nearby[Math.floor(rand() * nearby.length)] : anchor;
        defs.push(makeMobDef(m, s, promoteLead && k === 0, 2.3));
        placed++;
      }
    }

    // Remaining ~15% patrol the lanes & pockets as roaming scouts
    while (placed < total && pool.length) {
      const s = pool[Math.floor(rand() * pool.length)];
      defs.push(makeMobDef(m, s, false, 2.8));
      placed++;
    }
  });

  // Helper to snap a POI guardian/escort to a guaranteed walkable, collision-free tile near (tx, ty)
  const findValidNear = (cx: number, cy: number, maxR = 4) => {
    let best: { x: number; y: number } | null = null;
    let bestD = Infinity;
    for (let dy = -maxR; dy <= maxR; dy++) {
      for (let dx = -maxR; dx <= maxR; dx++) {
        const tx = Math.round(cx) + dx, ty = Math.round(cy) + dy;
        if (!isSafeSpot(tx, ty, true)) continue;
        const d = Math.hypot(tx + 0.5 - cx, ty + 0.5 - cy);
        if (d < bestD) { bestD = d; best = { x: tx, y: ty }; }
      }
    }
    return best;
  };

  // Rare Elite guardians (+ 2 escorts) defending each side alcove (Chests & Shrines)
  const pois = map.pois || [];
  pois.forEach((p: any, idx: number) => {
    const species = zone.mobs[Math.min(zone.mobs.length - 1, Math.floor((idx / Math.max(1, pois.length)) * zone.mobs.length))] || zone.mobs[0];
    const eliteSpot = findValidNear(p.x + (p.x < FIELD_MID ? 1.6 : -1.6), p.y + 1.4, 4);
    if (eliteSpot) defs.push(makeMobDef(species, eliteSpot, true, 2.6));
    for (const [dx, dy] of [[-1.8, 1.1], [1.8, -1.0]]) {
      const escSpot = findValidNear(p.x + dx, p.y + dy, 3);
      if (escSpot) defs.push(makeMobDef(species, escSpot, false, 2.3));
    }
  });

  // Zone Boss staged in the center of the carved Boss Arena (75s respawn)
  const b = zone.boss;
  defs.push({
    type: b.type, name: `${b.name} [Boss]`, level: b.level, hue: b.hue, scale: b.scale, buffs: b.buffs || [],
    element: b.element, elementResist: b.elementResist,
    isBoss: true, ...mobStats(b.level, true), ...(b.stats || {}), speed: 2.2, respawnSec: 75,
    ...(b.stats && b.stats.maxHp ? { maxHp: Math.round(b.stats.maxHp * mobHpMult(b.level)) } : {}),
    zone: { minX: arena.x - 4, maxX: arena.x + 4, minY: arena.y - 4, maxY: arena.y + 4 }, spawn: { x: arena.x, y: arena.y }
  });
  for (const d of defs) d.def = Math.round((d.def || 0) * mobDefMult(d.level));
  return defs;
}

export { FIELD_ZONES, FIELD_ZONE_BY_ID, FIELD_TILES, FIELD_MID, generateFieldMap, buildFieldMobs, mobStats, fieldObstacleGrid, nearObstacles, hasNearObstacleCollision };
export default FIELD_ZONES;
module.exports = { FIELD_ZONES, FIELD_ZONE_BY_ID, FIELD_TILES, FIELD_MID, generateFieldMap, buildFieldMobs, mobStats, fieldObstacleGrid, nearObstacles, hasNearObstacleCollision };


