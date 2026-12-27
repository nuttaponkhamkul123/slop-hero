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
const inPond = (x: number, y: number) => Math.hypot((x + 0.5 - 30.5) * 0.55, y + 0.5 - 5.8) < 2.6;
const inGardenPond = (x: number, y: number) => Math.hypot((x + 0.5 - 14.5) * 0.72, (y + 0.5 - 32.5) * 0.85) < 2.0;
const inGarden = (x: number, y: number) => x >= 3 && x <= 17 && y >= 25 && y <= 38;
const inForgeYard = (x: number, y: number) => x >= 11 && x <= 16 && y >= 24 && y <= 29;
const inArcaneYard = (x: number, y: number) => x >= 23 && x <= 29 && y >= 24 && y <= 29;
const inEmporiumApron = (x: number, y: number) => x >= 24 && x <= 30 && y >= 13 && y <= 17;
const inGuildYard = (x: number, y: number) => x >= 33 && x <= 38 && y >= 24 && y <= 29;
const inMarketApron = (x: number, y: number) => ((x >= 11 && x <= 15) || (x >= 25 && x <= 30)) && ((y >= 16 && y <= 17) || (y >= 23 && y <= 24));
const inPortalSanctuary = (x: number, y: number) => x >= 33 && x <= 38 && y >= 15 && y <= 23;

export function generateMap(): MapData {
  const tiles: number[][] = [];
  const obstacles: MapObstacle[] = []; // { x, y, type, collidable, radius? }

  for (let y = 0; y < MAP_HEIGHT; y++) {
    tiles[y] = [];
    for (let x = 0; x < MAP_WIDTH; x++) {
      let tile = TILES.GRASS;
      const inside = x > CITY.WALL_MIN && x < CITY.WALL_MAX && y > CITY.WALL_MIN && y < CITY.WALL_MAX;

      if (inside && (isRoadTile(x) || isRoadTile(y))) tile = TILES.COBBLESTONE;
      if (inside && (inMarketApron(x, y) || inEmporiumApron(x, y) || inGuildYard(x, y))) tile = TILES.COBBLESTONE;
      if (inRange(x, CITY.PLAZA) && inRange(y, CITY.PLAZA)) tile = TILES.SPAWN_ZONE;
      // cobblestone walkway linking the Hexagon Royal Treasury doorway (+x at ~16.6, 13.6) to the north boulevard & plaza
      if (x >= 16 && x <= 17 && y >= 13 && y <= 15) tile = TILES.COBBLESTONE;
      // Blacksmith & Forge Courtyard soot-stone paving
      if (inForgeYard(x, y)) tile = TILES.STONE_RUIN;
      // Arcane Sanctum slate terrace (SE of plaza)
      if (inArcaneYard(x, y)) tile = TILES.STONE_RUIN;
      // East Portal Sanctuary monumental stone terrace
      if (inPortalSanctuary(x, y)) tile = (y >= 18 && y <= 22) ? TILES.SPAWN_ZONE : TILES.STONE_RUIN;
      // old paving along the garden walks
      if (inGarden(x, y) && tile === TILES.GRASS && (x === 13 || y === 29)) tile = TILES.STONE_RUIN;
      // scenic NE Lakeside Park pond & SW Hero's Garden reflection pond with footbridges
      if (inPond(x, y)) tile = isRoadTile(x) ? TILES.WOOD_BRIDGE : TILES.WATER;
      if (inGardenPond(x, y)) tile = x === 13 ? TILES.WOOD_BRIDGE : TILES.WATER;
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

  // ---- Grand Central Fountain Plaza: open & bustling around the fountain ----
  add({ id: 'fountain_center', x: 20, y: 20, type: 'fountain', collidable: false });
  [[16.4, 16.4], [24.6, 16.4], [16.4, 24.6], [24.6, 24.6]].forEach(([x, y], i) => add({ id: `torch_${i + 1}`, x, y, type: 'torch', collidable: false }));
  add({ id: 'plaza_signpost', x: 23.8, y: 17.1, type: 'signpost', label: 'East → Dungeon & Rift  |  North → Outskirts', collidable: true, radius: 0.4 });
  add({ id: 'plaza_bench_ne', x: 23.8, y: 18.4, type: 'bench', collidable: true, radius: 0.4 });
  add({ id: 'plaza_bench_nw', x: 16.8, y: 18.2, type: 'bench', collidable: true, radius: 0.4 });
  add({ id: 'plaza_bench_se', x: 23.8, y: 21.8, type: 'bench', collidable: true, radius: 0.4 });
  add({ id: 'plaza_bench_sw', x: 16.8, y: 21.8, type: 'bench', collidable: true, radius: 0.4 });
  // royal banners framing the 4 boulevard entrances to the plaza
  [[17.4, 15.6], [23.6, 15.6], [17.4, 25.3], [23.6, 25.3]].forEach(([x, y], i) =>
    add({ id: `plaza_banner_${i}`, x, y, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 })
  );
  // manicured hedges framing the outer plaza corners (flower beds removed from spawn plaza)
  [[16.4, 15.2, 1], [24.4, 15.4, 2]].forEach(([x, y, v], i) =>
    add({ id: `plaza_hedge_${i}`, x, y, type: 'hedge', variant: v, collidable: true, radius: 0.4 })
  );

  // ---- Helper for walk-in themed shop buildings (townHouses.ts) ----
  const addShopBuilding = (id: string, type: string, name: string, x: number, y: number) => {
    const ext = HOUSES.shopExtent(type);
    const door = HOUSES.shopDoorWorld(x, y, type);
    add({
      id, x, y, type, name, collidable: false, radius: 1.5,
      rooms: HOUSES.shopRooms(x, y, type),
      box: { x0: x + ext.x0, y0: y + ext.y0, x1: x + ext.x1, y1: y + ext.y1 },
      door
    });
    for (const s of HOUSES.shopWalls(x, y, type)) walls.push(s);
    return door;
  };

  // ---- NW: Royal Bank (classic rectangular walk-in personal storage bank) ----
  const TREASURY_POS = { x: 14.5, y: 13.4 };
  const bankDoor = HOUSES.treasuryDoor(TREASURY_POS.x, TREASURY_POS.y);
  add({
    id: 'town_treasury',
    x: TREASURY_POS.x,
    y: TREASURY_POS.y,
    type: 'treasury',
    name: 'Royal Bank',
    collidable: false,
    radius: 2.2,
    door: bankDoor,
    rooms: HOUSES.treasuryRooms(TREASURY_POS.x, TREASURY_POS.y),
    box: HOUSES.treasuryBox(TREASURY_POS.x, TREASURY_POS.y)
  });
  for (const s of HOUSES.treasuryWalls(TREASURY_POS.x, TREASURY_POS.y)) walls.push(s);
  add({ id: 'npc_treasurer', x: TREASURY_POS.x, y: TREASURY_POS.y - 0.5, type: 'treasurer', name: 'Aldric the Treasurer', buildingId: 'town_treasury', door: bankDoor, collidable: true, radius: 0.65 });

  // ---- NE: Olaf's Trading Emporium (General Shop building) ----
  const GENERAL_POS = { x: 26.4, y: 14.2 };
  const generalDoor = addShopBuilding('building_general', 'shop_general', "Olaf's Trading Emporium", GENERAL_POS.x, GENERAL_POS.y);
  add({ id: 'npc_merchant', x: GENERAL_POS.x + 0.1, y: GENERAL_POS.y - 0.45, type: 'merchant', name: 'Olaf the Trader', buildingId: 'building_general', door: generalDoor, collidable: true, radius: 0.65 });
  add({ id: 'emporium_lantern', x: 24.4, y: 16.3, type: 'hanging_lantern', variant: 0, collidable: true, radius: 0.25 });
  add({ id: 'emporium_crates', x: 27.6, y: 16.2, type: 'crates', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'emporium_barrels', x: 28.6, y: 16.2, type: 'barrel_stack', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'emporium_banner', x: 27.4, y: 17.0, type: 'town_banner', variant: 1, collidable: true, radius: 0.3 });

  // ---- SW: Brom's Ironworks (Master Forge Hall) ----
  const SMITHY_POS = { x: 14.0, y: 25.0 };
  const smithyDoor = addShopBuilding('building_smithy', 'shop_smithy', "Brom's Ironworks", SMITHY_POS.x, SMITHY_POS.y);
  add({ id: 'npc_blacksmith', x: SMITHY_POS.x + 0.1, y: SMITHY_POS.y - 0.5, type: 'blacksmith', name: 'Brom the Master Smith', buildingId: 'building_smithy', door: smithyDoor, collidable: true, radius: 0.65 });
  // Blacksmith & Forge Courtyard (wide open front approach to Brom's doorway at ~13.47, 26.46)
  add({ id: 'forge_hearth_main', x: 11.4, y: 28.0, type: 'forge_hearth', collidable: true, radius: 0.6 });
  add({ id: 'forge_weapon_rack_0', x: 16.1, y: 27.6, type: 'weapon_rack', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'forge_coal_0', x: 11.3, y: 29.0, type: 'coal_pile', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'forge_coal_1', x: 15.3, y: 28.8, type: 'coal_pile', variant: 1, collidable: true, radius: 0.45 });
  add({ id: 'forge_barrels', x: 11.3, y: 26.5, type: 'barrel_stack', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'forge_banner', x: 16.9, y: 27.2, type: 'town_banner', variant: 2, collidable: true, radius: 0.3 });

  // ---- SE: Valka's Arcane Sanctum (Rune Forge Tower) ----
  const ENCHANT_POS = { x: 26.2, y: 25.2 };
  const enchantDoor = addShopBuilding('building_enchanter', 'shop_enchanter', "Valka's Arcane Sanctum", ENCHANT_POS.x, ENCHANT_POS.y);
  add({ id: 'npc_enchanter', x: ENCHANT_POS.x + 0.05, y: ENCHANT_POS.y - 0.45, type: 'enchanter', name: 'Valka the Enchanter', buildingId: 'building_enchanter', door: enchantDoor, collidable: true, radius: 0.65 });
  add({ id: 'enchanter_banner', x: 23.8, y: 26.3, type: 'town_banner', variant: 3, collidable: true, radius: 0.3 });
  add({ id: 'enchanter_obelisk_w', x: 24.1, y: 27.3, type: 'rune_obelisk', variant: 1, collidable: true, radius: 0.45 });
  add({ id: 'enchanter_obelisk_e', x: 27.5, y: 27.3, type: 'rune_obelisk', variant: 1, collidable: true, radius: 0.45 });
  add({ id: 'enchanter_brazier_w', x: 24.3, y: 28.5, type: 'brazier', collidable: true, radius: 0.4 });
  add({ id: 'enchanter_brazier_e', x: 27.3, y: 28.5, type: 'brazier', collidable: true, radius: 0.4 });

  // ---- East Road: Jerry's Valor Hall (Attribute Guild, right along the road to Dungeon & Rift) ----
  const ATTR_POS = { x: 35.6, y: 26.0 };
  const attrDoor = addShopBuilding('building_attributes', 'shop_attributes', "Jerry's Valor Hall", ATTR_POS.x, ATTR_POS.y);
  add({ id: 'npc_jerry', x: ATTR_POS.x + 0.1, y: ATTR_POS.y - 0.45, type: 'attribute_smith', name: 'Jerry the Attribute Smith', buildingId: 'building_attributes', door: attrDoor, collidable: true, radius: 0.65 });
  add({ id: 'guild_weapon_rack_w', x: 33.6, y: 28.2, type: 'weapon_rack', variant: 1, collidable: true, radius: 0.45 });
  add({ id: 'guild_weapon_rack_e', x: 36.9, y: 28.2, type: 'weapon_rack', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'guild_banner_w', x: 33.6, y: 29.3, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 });
  add({ id: 'guild_banner_e', x: 36.9, y: 29.3, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 });
  add({ id: 'guild_brazier', x: 37.6, y: 28.4, type: 'brazier', collidable: true, radius: 0.4 });
  add({ id: 'guild_crates', x: 33.4, y: 26.8, type: 'crates', variant: 1, collidable: true, radius: 0.45 });

  // ---- Portal Sanctuary / Gateways: Dungeon Portal, Eternal Rift Cave & North City Gate ----
  add({ id: 'portal_dungeon', x: 37.2, y: 20.5, type: 'portal', facing: 'W', name: 'Abyssal Dungeon Portal', collidable: false, radius: 1.2 });
  // Abyssal Dungeon Sanctuary obelisks, braziers & banners framing the east boulevard approach
  add({ id: 'dungeon_obelisk_n', x: 36.0, y: 18.3, type: 'rune_obelisk', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'dungeon_obelisk_s', x: 36.0, y: 22.7, type: 'rune_obelisk', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'dungeon_brazier_n', x: 34.8, y: 18.7, type: 'brazier', collidable: true, radius: 0.4 });
  add({ id: 'dungeon_brazier_s', x: 34.8, y: 22.3, type: 'brazier', collidable: true, radius: 0.4 });
  add({ id: 'dungeon_banner_n', x: 33.2, y: 18.9, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 });
  add({ id: 'dungeon_banner_s', x: 33.2, y: 22.1, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 });

  // ---- the Eternal Rift: a cave mouth in a pile of boulders in the east block
  // (north of the east boulevard, past the side lane), kept by James ----
  const RIFT_CAVE = { x: 35.8, y: 16.0 };   // the cave floor at its mouth
  add({ id: 'portal_rift', x: RIFT_CAVE.x, y: RIFT_CAVE.y, type: 'portal', style: 'cave', name: 'Eternal Rift', label: '🌌 Eternal Rift', color: '#c084fc', collidable: false, radius: 1.2 });
  // the rock mound behind the mouth blocks like a wall (the portal sprite draws it)
  add({ id: 'rift_cave_rock', x: RIFT_CAVE.x, y: RIFT_CAVE.y - 1.6, type: 'collider', collidable: true, radius: 1.3 });
  add({ id: 'rift_cave_rock_w', x: RIFT_CAVE.x - 1.15, y: RIFT_CAVE.y - 0.45, type: 'collider', collidable: true, radius: 0.6 });
  add({ id: 'rift_cave_rock_e', x: RIFT_CAVE.x + 1.15, y: RIFT_CAVE.y - 0.5, type: 'collider', collidable: true, radius: 0.6 });
  add({ id: 'npc_james', x: RIFT_CAVE.x - 2.0, y: RIFT_CAVE.y + 1.0, type: 'gatekeeper', name: 'James the Gatekeeper', collidable: true, radius: 0.7 });
  // arcane obelisks & braziers framing the Eternal Rift sanctuary
  add({ id: 'rift_obelisk_w', x: 34.1, y: 14.3, type: 'rune_obelisk', variant: 1, collidable: true, radius: 0.45 });
  add({ id: 'rift_obelisk_e', x: 37.6, y: 14.3, type: 'rune_obelisk', variant: 1, collidable: true, radius: 0.45 });
  add({ id: 'rift_brazier_e', x: 37.0, y: 16.6, type: 'brazier', collidable: true, radius: 0.4 });
  // boulders piled around the cave
  [[33.4, 13.0, 0], [35.0, 11.9, 1], [36.9, 11.8, 2], [38.4, 13.2, 0], [38.5, 15.5, 1], [33.3, 15.2, 2], [38.1, 17.1, 0]]
    .forEach(([x, y, v], i) => add({ id: `rift_boulder_${i}`, x, y, type: 'boulder', variant: v, collidable: true, radius: 0.55 }));
  add({
    id: 'portal_outskirts', x: CITY.NORTH_GATE.x, y: CITY.NORTH_GATE.y, type: 'field_portal',
    target: 'meadow', arrive: 'south', label: 'City Gate → Greenmeadow Outskirts [Lv. 1+]', color: '#86efac',
    collidable: false, radius: 1.2
  });
  // North Gate Sanctuary obelisks, braziers & banners
  add({ id: 'north_gate_obelisk_w', x: 17.4, y: 4.5, type: 'rune_obelisk', variant: 2, collidable: true, radius: 0.45 });
  add({ id: 'north_gate_obelisk_e', x: 23.6, y: 4.5, type: 'rune_obelisk', variant: 2, collidable: true, radius: 0.45 });
  add({ id: 'north_gate_brazier_w', x: 17.5, y: 6.1, type: 'brazier', collidable: true, radius: 0.4 });
  add({ id: 'north_gate_brazier_e', x: 23.5, y: 6.1, type: 'brazier', collidable: true, radius: 0.4 });
  add({ id: 'north_gate_banner_w', x: 17.5, y: 7.7, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 });
  add({ id: 'north_gate_banner_e', x: 23.5, y: 7.7, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 });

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

  // ---- Lively Open-Air Market Promenade (framing the plaza, clear of all shop doors) ----
  const PROMENADE_STALLS: [number, number, number][] = [
    [11.4, 16.9, 0],
    [11.4, 23.9, 2],
    [29.4, 16.9, 1],
    [29.4, 24.1, 3]
  ];
  PROMENADE_STALLS.forEach(([x, y, v], i) => {
    add({ id: `stall_${i}`, x, y, type: 'market_stall', variant: v, collidable: true, radius: 0.8 });
  });
  [[12.9, 16.5], [29.4, 15.6], [30.5, 24.3], [10.6, 16.5]].forEach(([x, y], i) =>
    add({ id: `crates_${i}`, x, y, type: 'crates', variant: i % 2, collidable: true, radius: 0.45 })
  );
  [[12.9, 17.5, 0], [28.0, 17.5, 1], [28.1, 23.4, 0]].forEach(([x, y, v], i) =>
    add({ id: `market_lantern_${i}`, x, y, type: 'hanging_lantern', variant: v, collidable: true, radius: 0.25 })
  );
  [[15.5, 16.9, 0], [30.6, 16.9, 1]].forEach(([x, y, v], i) =>
    add({ id: `market_barrels_${i}`, x, y, type: 'barrel_stack', variant: v, collidable: true, radius: 0.45 })
  );
  add({ id: 'market_banner_w', x: 10.6, y: 17.3, type: 'town_banner', variant: 1, collidable: true, radius: 0.3 });
  add({ id: 'market_banner_e', x: 30.4, y: 23.4, type: 'town_banner', variant: 1, collidable: true, radius: 0.3 });
  add({ id: 'market_signpost', x: 15.2, y: 17.7, type: 'signpost', label: 'Market Quarter — Emporium, Forge & Guild', collidable: true, radius: 0.35 });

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
      if (x > 32.5 && y > 10.5 && y < 24) continue;                  // the Eternal Rift cave & Dungeon Sanctuary
      // a build that fits the block, and nothing already standing on its footprint
      const build = houseN % HOUSES.HOUSE_BUILDS;
      const ext = HOUSES.houseExtent(build);
      if (x + ext.x0 < bx0 + 0.2 || x + ext.x1 > bx1 + 0.8 || y + ext.y0 < by0 + 0.2 || y + ext.y1 > by1 + 0.8) continue;
      if (obstacles.some(o => !WALL_TYPES.has(o.type) && distTo(o, x, y) < 2.8)) continue;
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

  // ---- north-east: lakeside park with flowering blossom trees, benches & manicured hedges ----
  add({ id: 'park_bench_0', x: 26.4, y: 8.6, type: 'bench', collidable: true, radius: 0.4 });
  add({ id: 'park_bench_1', x: 35.4, y: 8.6, type: 'bench', collidable: true, radius: 0.4 });
  [[24.5, 4.2, 'blossom_tree', 0], [37.3, 4.2, 'oak_tree', 0], [37.4, 7.8, 'blossom_tree', 1],
   [24.2, 7.8, 'oak_tree', 1], [27.5, 3.4, 'blossom_tree', 2], [34.5, 3.4, 'blossom_tree', 0]]
    .forEach(([x, y, type, v]) => add({ id: `tree_${x}_${y}`, x: x as number, y: y as number, type: type as string, variant: v as number, collidable: true, radius: 0.3 }));
  [[25.2, 8.6, 1], [28.0, 8.6, 2], [34.0, 8.6, 1], [36.6, 8.6, 0]].forEach(([x, y, v], i) =>
    add({ id: `park_hedge_${i}`, x, y, type: 'hedge', variant: v, collidable: true, radius: 0.4 })
  );

  // ---- south-west: Hero's Garden, reflection pond with footbridge, blossom trees & hedges ----
  [[4.2, 25.6], [7.8, 25.6], [4.2, 29.6], [7.8, 29.6], [4.6, 35.5], [7.4, 35.5]].forEach(([px, py], idx) => {
    add({ id: `pillar_${idx}`, x: px, y: py, type: 'stone_pillar', collidable: true, radius: 0.45 });
  });
  add({ id: 'garden_well', x: 6, y: 27.6, type: 'well', collidable: true, radius: 0.7 });
  [[3.6, 37.6, 'pine_tree', 0], [8.4, 37.4, 'blossom_tree', 0], [16.6, 37.5, 'blossom_tree', 1],
   [11.6, 35.2, 'blossom_tree', 0], [16.5, 30.0, 'blossom_tree', 2], [4.0, 32.8, 'pine_tree', 1]]
    .forEach(([x, y, type, v]) => add({ id: `tree_${x}_${y}`, x: x as number, y: y as number, type: type as string, variant: v as number, collidable: true, radius: 0.3 }));
  [[6, 33.8], [14.6, 29.6], [15, 35.6]].forEach(([x, y], i) => add({ id: `garden_bench_${i}`, x, y, type: 'bench', collidable: true, radius: 0.4 }));
  [[11.8, 29.6], [16.4, 28.6], [6, 37.6], [12, 37.6], [11.6, 32.5]].forEach(([x, y], i) => add({ id: `garden_flowers_${i}`, x, y, type: 'flower_bed', variant: (i + 1) % 3, collidable: true, radius: 0.45 }));
  [[4.8, 27.6, 0], [7.2, 27.6, 0], [11.8, 30.8, 1], [16.8, 34.4, 2]].forEach(([x, y, v], i) =>
    add({ id: `garden_hedge_${i}`, x, y, type: 'hedge', variant: v, collidable: true, radius: 0.4 })
  );

  // ---- yard trees (including flowering trees), crates and flowers in leftover grass ----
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
    if (roll < 0.22) add({ id: `tree_${tx}_${ty}`, x, y, type: 'blossom_tree', variant: (tx + ty) % 3, collidable: true, radius: 0.3 });
    else if (roll < 0.58) add({ id: `tree_${tx}_${ty}`, x, y, type: roll < 0.42 ? 'oak_tree' : 'pine_tree', collidable: true, radius: 0.3 });
    else if (roll < 0.78) add({ id: `crates_y_${tx}_${ty}`, x, y, type: 'crates', variant: tx % 2, collidable: true, radius: 0.45 });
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

