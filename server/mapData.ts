// Map Generator and Collision Data for Isometric World
import * as HOUSES from './townHouses';
export const MAP_WIDTH = 42;
export const MAP_HEIGHT = 42;

// Tile types
export const TILES = {
  GRASS: 0,
  COBBLESTONE: 1,
  DIRT: 2,
  WATER: 3,
  STONE_RUIN: 4,
  WOOD_BRIDGE: 5,
  SPAWN_ZONE: 6,
  CLIFF: 7,
  SNOW: 9,
  ICE: 10,
  FROST_STONE: 11,
  FROST_CLIFF: 12
};

export interface MapObstacle {
  id: string;
  x: number;
  y: number;
  type: string;
  name?: string;
  collidable: boolean;
  radius?: number;
  variant?: number;
  /** walk-in houses (townHouses.ts): build, rooms and footprint box in world tiles */
  build?: number;
  rooms?: { x0: number; y0: number; x1: number; y1: number }[];
  box?: { x0: number; y0: number; x1: number; y1: number };
  axis?: string;
  back?: boolean;
  target?: string;
  arrive?: string;
  label?: string;
  color?: string;
  [key: string]: any;
}

export interface MapData {
  width: number;
  height: number;
  theme: string;
  tiles: number[][];
  obstacles: MapObstacle[];
  arrivals?: Record<string, { x: number; y: number }>;
  spawnPoint?: { x: number; y: number };
  zoneId?: string;
  zoneName?: string;
  blockingTiles?: number[];
  [key: string]: any;
}

// The starting map is one walled city: a grand plaza at the crossing of two
// boulevards, a grid of side streets, housing blocks, a market street, a
// lakeside park in the north-east and a garden in the south-west. Monsters
// live outside, past the north gate (first field zone).
export const CITY = {
  WALL_MIN: 2,
  WALL_MAX: 39,
  BOULEVARD: [18, 22] as [number, number],          // main roads (x and y), tiles inclusive
  LANES: [[9, 10], [31, 32]] as [number, number][], // side streets (x and y), tiles inclusive
  PLAZA: [16, 24] as [number, number],              // polished plaza around the fountain
  NORTH_GATE: { x: 20.5, y: 3.6 }
};

const inRange = (v: number, [a, b]: [number, number]) => v >= a && v <= b;
const isRoadTile = (v: number) => inRange(v, CITY.BOULEVARD) || CITY.LANES.some(l => inRange(v, l));
const inPond = (x: number, y: number) => Math.hypot((x + 0.5 - 30.5) * 0.55, y + 0.5 - 5.8) < 2.5;
const inGarden = (x: number, y: number) => x >= 3 && x <= 17 && y >= 25 && y <= 38;

export function generateMap(): MapData {
  const tiles: number[][] = [];
  const obstacles: MapObstacle[] = []; // { x, y, type, collidable, radius? }

  for (let y = 0; y < MAP_HEIGHT; y++) {
    tiles[y] = [];
    for (let x = 0; x < MAP_WIDTH; x++) {
      let tile = TILES.GRASS;
      const inside = x > CITY.WALL_MIN && x < CITY.WALL_MAX && y > CITY.WALL_MIN && y < CITY.WALL_MAX;

      if (inside && (isRoadTile(x) || isRoadTile(y))) tile = TILES.COBBLESTONE;
      if (inRange(x, CITY.PLAZA) && inRange(y, CITY.PLAZA)) tile = TILES.SPAWN_ZONE;
      // cobblestone walkway linking the Hexagon Royal Treasury doorway (+x at ~16.6, 13.6) to the north boulevard & plaza
      if (x >= 16 && x <= 17 && y >= 13 && y <= 15) tile = TILES.COBBLESTONE;
      // old paving along the garden walks
      if (inGarden(x, y) && tile === TILES.GRASS && (x === 13 || y === 28)) tile = TILES.STONE_RUIN;
      if (inPond(x, y)) tile = isRoadTile(x) ? TILES.WOOD_BRIDGE : TILES.WATER;
      // the north boulevard runs out through the gate
      if (y >= 1 && y <= CITY.WALL_MIN && inRange(x, CITY.BOULEVARD)) tile = TILES.COBBLESTONE;

      if (x === 0 || x === MAP_WIDTH - 1 || y === 0 || y === MAP_HEIGHT - 1) tile = TILES.CLIFF;
      tiles[y][x] = tile;
    }
  }

  const add = (o: MapObstacle) => obstacles.push(o);
  // (a walk-in house counts by its footprint box, not just its middle)
  const distTo = (o: MapObstacle, x: number, y: number) => o.box
    ? Math.hypot(Math.max(o.box.x0 - x, 0, x - o.box.x1), Math.max(o.box.y0 - y, 0, y - o.box.y1))
    : Math.hypot(o.x - x, o.y - y);
  const near = (x: number, y: number, r: number) => obstacles.some(o => distTo(o, x, y) < r);
  const walls: number[][] = [];   // walk-in house walls (townHouses.ts), for collision
  const WALL_TYPES = new Set(['town_wall', 'gate_tower', 'corner_keep']);
  const nearProp = (x: number, y: number, r: number) => obstacles.some(o => !WALL_TYPES.has(o.type) && distTo(o, x, y) < r);

  // ---- plaza: fountain, braziers, NE corner signpost & bench ----
  add({ id: 'fountain_center', x: 20, y: 20, type: 'fountain', collidable: false });
  [[16.6, 16.6], [24.4, 16.6], [16.6, 24.4], [24.4, 24.4]].forEach(([x, y], i) => add({ id: `torch_${i + 1}`, x, y, type: 'torch', collidable: false }));
  add({ id: 'plaza_signpost', x: 23.2, y: 16.6, type: 'signpost', label: 'East → Dungeon & Rift  |  North → Outskirts', collidable: true, radius: 0.4 });
  add({ id: 'plaza_bench_ne', x: 23.8, y: 18.1, type: 'bench', collidable: true, radius: 0.4 });

  // ---- the town NPCs & Hexagon Treasury (walk-in personal storage) ----
  add({ id: 'npc_merchant', x: 16.2, y: 19.6, type: 'merchant', name: 'Olaf the Trader', collidable: true, radius: 1.0 });
  const TREASURY_POS = { x: 14.5, y: 13.6 };
  add({
    id: 'town_treasury',
    x: TREASURY_POS.x,
    y: TREASURY_POS.y,
    type: 'treasury',
    name: 'Royal Treasury',
    collidable: false,
    radius: 2.4,
    rooms: HOUSES.treasuryRooms(TREASURY_POS.x, TREASURY_POS.y),
    box: HOUSES.treasuryBox(TREASURY_POS.x, TREASURY_POS.y)
  });
  for (const s of HOUSES.treasuryWalls(TREASURY_POS.x, TREASURY_POS.y)) walls.push(s);
  add({ id: 'npc_treasurer', x: TREASURY_POS.x - 0.65, y: TREASURY_POS.y, type: 'treasurer', name: 'Aldric the Treasurer', collidable: true, radius: 0.65 });
  add({ id: 'npc_enchanter', x: 23.8, y: 23.4, type: 'enchanter', name: 'Valka the Enchanter', collidable: true, radius: 1.0 });
  add({ id: 'npc_blacksmith', x: 16.2, y: 23.4, type: 'blacksmith', name: 'Brom the Master Smith', collidable: true, radius: 1.0 });

  // ---- portals: dungeon at the east boulevard end (beside the Rift cave, facing West down the boulevard), outside world through north gate ----
  add({ id: 'portal_dungeon', x: 37.2, y: 20.5, type: 'portal', facing: 'W', name: 'Abyssal Dungeon Portal', collidable: false, radius: 1.2 });
  // ---- the Eternal Rift: a cave mouth in a pile of boulders in the east block
  // (north of the east boulevard, past the side lane), kept by James ----
  const RIFT_CAVE = { x: 35.8, y: 16.0 };   // the cave floor at its mouth
  add({ id: 'portal_rift', x: RIFT_CAVE.x, y: RIFT_CAVE.y, type: 'portal', style: 'cave', name: 'Eternal Rift', label: '🌌 Eternal Rift', color: '#c084fc', collidable: false, radius: 1.2 });
  // the rock mound behind the mouth blocks like a wall (the portal sprite draws it)
  add({ id: 'rift_cave_rock', x: RIFT_CAVE.x, y: RIFT_CAVE.y - 1.6, type: 'collider', collidable: true, radius: 1.3 });
  add({ id: 'rift_cave_rock_w', x: RIFT_CAVE.x - 1.15, y: RIFT_CAVE.y - 0.45, type: 'collider', collidable: true, radius: 0.6 });
  add({ id: 'rift_cave_rock_e', x: RIFT_CAVE.x + 1.15, y: RIFT_CAVE.y - 0.5, type: 'collider', collidable: true, radius: 0.6 });
  add({ id: 'npc_james', x: RIFT_CAVE.x - 2.0, y: RIFT_CAVE.y + 1.0, type: 'gatekeeper', name: 'James the Gatekeeper', collidable: true, radius: 0.7 });
  // boulders piled around the cave
  [[33.4, 13.0, 0], [35.0, 11.9, 1], [36.9, 11.8, 2], [38.4, 13.2, 0], [38.5, 15.5, 1], [33.3, 15.2, 2], [38.1, 17.1, 0]]
    .forEach(([x, y, v], i) => add({ id: `rift_boulder_${i}`, x, y, type: 'boulder', variant: v, collidable: true, radius: 0.55 }));
  add({
    id: 'portal_outskirts', x: CITY.NORTH_GATE.x, y: CITY.NORTH_GATE.y, type: 'field_portal',
    target: 'meadow', arrive: 'south', label: 'City Gate → Greenmeadow Outskirts [Lv. 1+]', color: '#86efac',
    collidable: false, radius: 1.2
  });

  // ---- city wall around the whole map, gate on the north boulevard ----
  const { WALL_MIN, WALL_MAX } = CITY;
  const isGateTower = (v: number) => v === CITY.BOULEVARD[0] - 1 || v === CITY.BOULEVARD[1] + 1;
  for (let v = WALL_MIN + 1; v < WALL_MAX; v++) {
    [
      { x: v, y: WALL_MIN, axis: 'x', back: true, gate: true },
      { x: v, y: WALL_MAX, axis: 'x', back: false },
      { x: WALL_MIN, y: v, axis: 'y', back: true },
      { x: WALL_MAX, y: v, axis: 'y', back: false }
    ].forEach(sg => {
      if (sg.gate && inRange(v, CITY.BOULEVARD)) return;
      if (sg.gate && isGateTower(v)) {
        add({ id: `gate_tower_${sg.x}_${sg.y}`, x: sg.x, y: sg.y, type: 'gate_tower', collidable: true, radius: 0.7 });
      } else {
        add({ id: `town_wall_${sg.x}_${sg.y}`, x: sg.x, y: sg.y, type: 'town_wall', axis: sg.axis, back: sg.back, collidable: true, radius: 0.55 });
      }
    });
  }
  [[WALL_MIN, WALL_MIN], [WALL_MAX, WALL_MIN], [WALL_MIN, WALL_MAX], [WALL_MAX, WALL_MAX]].forEach(([cx, cy]) => {
    add({ id: `corner_keep_${cx}_${cy}`, x: cx, y: cy, type: 'corner_keep', collidable: true, radius: 0.9 });
  });

  // ---- market street: stalls along the west and east boulevards ----
  let stall = 0;
  for (const x of [11.6, 14.2, 26.6, 29.2]) {
    for (const y of [16.9, 24.1]) {
      // the blue stall south-east of the plaza is Jerry's, the Attribute Smith (faces the boulevard)
      if (stall === 5) add({ id: 'npc_jerry', x, y, type: 'market_stall', variant: stall % 4, name: 'Jerry the Attribute Smith', collidable: true, radius: 0.8 });
      else add({ id: `stall_${stall}`, x, y, type: 'market_stall', variant: stall % 4, collidable: true, radius: 0.8 });
      stall++;
    }
  }
  [[12.9, 16.4], [27.9, 24.6], [25.4, 16.5], [12.9, 24.6]].forEach(([x, y], i) => add({ id: `crates_${i}`, x, y, type: 'crates', variant: i % 2, collidable: true, radius: 0.45 }));

  // ---- residential blocks: one walk-in house per block, at the heroes' scale ----
  // (townHouses.ts: the build, its rooms and its walls; the walls go in `walls` for collision)
  const spans = [[3, 8], [11, 17], [23, 30], [33, 38]]; // tiles between roads, each axis
  let houseN = 0;
  for (const [bx0, bx1] of spans) {
    for (const [by0, by1] of spans) {
      const x = (bx0 + bx1 + 1) / 2, y = (by0 + by1 + 1) / 2;
      const tx = Math.floor(x), ty = Math.floor(y);
      if (tiles[ty][tx] !== TILES.GRASS || inGarden(tx, ty)) continue;
      if (inRange(tx, [14, 26] as [number, number]) && inRange(ty, [14, 26] as [number, number])) continue; // plaza, booths & portal
      if (Math.hypot(x - 30.5, (y - 5.8) * 1.6) < 8.5) continue;    // lakeside park
      if (x > 32.5 && y > 10.5 && y < 18) continue;                  // the Eternal Rift cave
      // a build that fits the block, and nothing already standing on its footprint
      const build = houseN % HOUSES.HOUSE_BUILDS;
      const ext = HOUSES.houseExtent(build);
      if (x + ext.x0 < bx0 + 0.2 || x + ext.x1 > bx1 + 0.8 || y + ext.y0 < by0 + 0.2 || y + ext.y1 > by1 + 0.8) continue;
      if (obstacles.some(o => !WALL_TYPES.has(o.type) && o.x > x + ext.x0 - 0.6 && o.x < x + ext.x1 + 0.6 && o.y > y + ext.y0 - 0.6 && o.y < y + ext.y1 + 0.6)) continue;
      add({ id: `house_${houseN}`, x, y, type: 'house', variant: houseN % 3, build, collidable: false, radius: 1.3,
        // walk-in: the rooms (for the client's cut-away) and the footprint (to keep props off it)
        rooms: HOUSES.houseRooms(x, y, build), box: { x0: x + ext.x0, y0: y + ext.y0, x1: x + ext.x1, y1: y + ext.y1 } });
      for (const s of HOUSES.houseWalls(x, y, build)) walls.push(s);
      houseN++;
    }
  }

  // ---- street lamps along the boulevards ----
  const lampEdges = [CITY.BOULEVARD[0] - 0.4, CITY.BOULEVARD[1] + 1.4];
  for (let v = 4.5; v <= 37.5; v += 4) {
    for (const edge of lampEdges) {
      for (const [x, y] of [[edge, v], [v, edge]]) {
        if (inRange(Math.floor(x), CITY.PLAZA) && inRange(Math.floor(y), CITY.PLAZA)) continue;
        if (isRoadTile(Math.floor(x)) && isRoadTile(Math.floor(y))) continue;
        if (near(x, y, 1.6)) continue;
        add({ id: `lamp_${x}_${y}`, x, y, type: 'lamp_post', collidable: true, radius: 0.2 });
      }
    }
  }

  // ---- north-east: lakeside park ----
  add({ id: 'park_bench_0', x: 26.4, y: 8.6, type: 'bench', collidable: true, radius: 0.4 });
  add({ id: 'park_bench_1', x: 35.4, y: 8.6, type: 'bench', collidable: true, radius: 0.4 });
  [[24.5, 4.2], [37.3, 4.2], [37.4, 7.8], [24.2, 7.8], [27.5, 3.4], [34.5, 3.4]].forEach(([x, y]) => add({ id: `tree_${x}_${y}`, x, y, type: 'oak_tree', collidable: true, radius: 0.3 }));

  // ---- south-west: Hero's Garden, four lawns split by the side streets ----
  [[4.2, 25.6], [7.8, 25.6], [4.2, 29.6], [7.8, 29.6], [4.6, 35.5], [7.4, 35.5]].forEach(([px, py], idx) => {
    add({ id: `pillar_${idx}`, x: px, y: py, type: 'stone_pillar', collidable: true, radius: 0.45 });
  });
  add({ id: 'garden_well', x: 6, y: 27.6, type: 'well', collidable: true, radius: 0.7 });
  [[3.6, 37.6], [8.4, 37.4], [16.6, 25.8], [16.5, 37.5], [11.6, 34], [16.4, 30.2]].forEach(([x, y]) => add({ id: `tree_${x}_${y}`, x, y, type: 'pine_tree', collidable: true, radius: 0.3 }));
  [[6, 33.8], [14.6, 26.2], [15, 35.6]].forEach(([x, y], i) => add({ id: `garden_bench_${i}`, x, y, type: 'bench', collidable: true, radius: 0.4 }));
  [[11.8, 26.2], [16.2, 28.6], [6, 37.6], [12, 37.6], [14.6, 30.4]].forEach(([x, y], i) => add({ id: `garden_flowers_${i}`, x, y, type: 'flower_bed', variant: (i + 1) % 3, collidable: true, radius: 0.45 }));

  // ---- yard trees, crates and flowers in leftover grass ----
  const pseudoRandom = (seed: number) => {
    const x = Math.sin(seed) * 10000;
    return x - Math.floor(x);
  };
  let seed = 42;
  for (let i = 0; i < 160; i++) {
    const tx = 3 + Math.floor(pseudoRandom(seed++) * 36);
    const ty = 3 + Math.floor(pseudoRandom(seed++) * 36);
    if (tiles[ty][tx] !== TILES.GRASS) continue;
    const x = tx + 0.5, y = ty + 0.5;
    if (near(x, y, 1.9)) continue;
    const roll = pseudoRandom(seed++);
    if (roll < 0.55) add({ id: `tree_${tx}_${ty}`, x, y, type: roll < 0.35 ? 'oak_tree' : 'pine_tree', collidable: true, radius: 0.3 });
    else if (roll < 0.8) add({ id: `crates_y_${tx}_${ty}`, x, y, type: 'crates', variant: tx % 2, collidable: true, radius: 0.45 });
    else add({ id: `flowers_y_${tx}_${ty}`, x, y, type: 'flower_bed', variant: ty % 3, collidable: true, radius: 0.45 });
  }

  return {
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    theme: 'town',
    tiles,
    obstacles,
    walls,
    // where you appear when walking back in through the north gate
    arrivals: { north: { x: CITY.NORTH_GATE.x, y: CITY.NORTH_GATE.y + 2.6 } }
  };
}

// Generate New Map: Frostfell Peaks (Winter Realm)
export function generateFrostfellMap(): MapData {
  const width = MAP_WIDTH;
  const height = MAP_HEIGHT;
  const tiles: number[][] = [];
  const obstacles: MapObstacle[] = [];

  for (let y = 0; y < height; y++) {
    tiles[y] = [];
    for (let x = 0; x < width; x++) {
      let tile = TILES.SNOW;

      // Frozen Lake in the center (x: 14-28, y: 12-24)
      const lakeDist = Math.hypot((x - 21) * 1.1, y - 18);
      if (lakeDist < 6.5) {
        tile = TILES.ICE;
      }

      // Ancient Frost Stone Roads & Ritual Altars
      if ((x >= 19 && x <= 23 && y >= 25 && y <= 35) || (Math.hypot(x - 10, y - 12) < 4.5)) {
        tile = TILES.FROST_STONE;
      }

      // Mountain Cliffs around borders
      if (x <= 1 || x >= width - 2 || y <= 1 || y >= height - 2) {
        tile = TILES.FROST_CLIFF;
      }

      tiles[y][x] = tile;
    }
  }

  // Return Portal to Town (at south plateau)
  obstacles.push({
    id: 'portal_town_return',
    x: 21,
    y: 34,
    type: 'town_portal',
    name: 'Return to Town Portal',
    collidable: false,
    radius: 1.2
  });

  // Frost Obelisks & Shards
  const obelisks: [number, number, string][] = [
    [10, 12, 'frost_monolith'],
    [32, 10, 'frost_monolith'],
    [31, 28, 'frost_monolith'],
    [12, 28, 'frost_monolith']
  ];
  obelisks.forEach(([ox, oy, type], idx) => {
    obstacles.push({
      id: `obelisk_${idx}`,
      x: ox,
      y: oy,
      type,
      collidable: true,
      radius: 0.5
    });
  });

  // Snow Pine Trees & Glacial Ice Crystals
  const pseudoRandom = (seed: number) => {
    const x = Math.sin(seed++) * 10000;
    return x - Math.floor(x);
  };
  let seed = 108;
  for (let i = 0; i < 75; i++) {
    const tx = Math.floor(pseudoRandom(seed++) * (width - 6)) + 3;
    const ty = Math.floor(pseudoRandom(seed++) * (height - 6)) + 3;
    const tile = tiles[ty][tx];

    // Don't place on ice lake or near spawn portal
    const nearSpawn = Math.hypot(tx - 21, ty - 34) < 4.0;
    if (!nearSpawn && tile !== TILES.ICE && tile !== TILES.FROST_CLIFF) {
      const collides = obstacles.some(o => Math.hypot(o.x - tx, o.y - ty) < 2.0);
      if (!collides) {
        const isCrystal = pseudoRandom(seed++) > 0.65;
        obstacles.push({
          id: `frost_obs_${tx}_${ty}`,
          x: tx,
          y: ty,
          type: isCrystal ? 'ice_crystal' : 'snow_pine',
          collidable: true,
          radius: isCrystal ? 0.4 : 0.3
        });
      }
    }
  }

  return {
    width,
    height,
    theme: 'frostfell',
    tiles,
    obstacles,
    spawnPoint: { x: 21, y: 32 }
  };
}

module.exports = {
  MAP_WIDTH,
  MAP_HEIGHT,
  TILES,
  CITY,
  generateMap,
  generateFrostfellMap
};

