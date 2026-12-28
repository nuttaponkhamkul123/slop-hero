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

// The starting map is a scenic riverside fantasy citadel: a circular Grand
// Fountain Plaza at the heart, a winding Silverflow Canal curving across the
// south and east quarters with arched timber bridges, and 4 distinct themed
// districts (Royal Bank, Grand Bazaar, Ember Forge & Training Yard, Arcane
// Court & East Portal Sanctum).
export const CITY = {
  WALL_MIN: 2,
  WALL_MAX: 39,
  BOULEVARD: [18, 22] as [number, number],          // main north/east approaches
  LANES: [[9, 10], [31, 32]] as [number, number][],
  PLAZA: [16, 24] as [number, number],
  NORTH_GATE: { x: 20.5, y: 3.6 }
};

const inRange = (v: number, [a, b]: [number, number]) => v >= a && v <= b;

// Organic winding Silverflow Canal: enters from the West (y~30), curves past
// the south of the plaza (y~28..30), sweeps north-east along x~30, and opens
// into the Sapphire Cascade Lake in the NE corner.
function inCanal(x: number, y: number): boolean {
  const cx = x + 0.5, cy = y + 0.5;
  // South-west to south-central winding river arm
  if (cx >= 3 && cx <= 31.5) {
    const riverY = 30.2 + Math.sin((cx - 7) * 0.24) * 1.45 - Math.max(0, cx - 22) * 0.14;
    if (Math.abs(cy - riverY) < 1.38) return true;
  }
  // East curving canal arm rising toward NE Cascade Lake
  if (cy >= 6.5 && cy <= 30.2) {
    const canalX = 30.6 + Math.sin((cy - 14) * 0.26) * 1.15;
    if (Math.abs(cx - canalX) < 1.35) return true;
  }
  // North-East Sapphire Cascade Lake
  if (Math.hypot((cx - 32.8) * 0.62, cy - 6.8) < 2.85) return true;
  // Cozy NW Noble Reflection Pond
  if (Math.hypot((cx - 6.8) * 0.78, (cy - 7.4) * 0.9) < 2.05) return true;
  return false;
}

// 3 wide arched timber bridges crossing the Silverflow Canal
function inBridge(x: number, y: number): boolean {
  // South Plaza Bridge (connects plaza to South Gardens)
  if (x >= 18 && x <= 22 && y >= 27 && y <= 33) return true;
  // East Citadel Bridge (grand crossing to Dungeon Portal, Rift & Valor Hall)
  if (x >= 28 && x <= 33 && y >= 18 && y <= 22) return true;
  // South-West Artisan Bridge (connects Ember Forge to SW Riverside Grove)
  if (x >= 11 && x <= 14 && y >= 28 && y <= 33) return true;
  // North-East Market Pier Bridge (connects Bazaar to Lakeside Promenade)
  if (x >= 28 && x <= 33 && y >= 10 && y <= 12) return true;
  return false;
}

// Curved organic citadel avenues & district squares (no boring checkerboard grid!)
function inCitadelRoad(x: number, y: number): boolean {
  const cx = x + 0.5, cy = y + 0.5;
  // North Royal Avenue from Plaza to North City Gate (gracefully curved verges)
  if (cy >= 3 && cy <= 16.5) {
    const roadX = 20.5 + Math.sin((cy - 4) * 0.22) * 0.65;
    if (Math.abs(cx - roadX) <= 2.15) return true;
  }
  // South Promenade from Plaza over South Bridge into the Southern Park
  if (cy >= 24 && cy <= 36.5) {
    const roadX = 20.3 - Math.sin((cy - 24) * 0.26) * 0.8;
    if (Math.abs(cx - roadX) <= 1.85) return true;
  }
  // West Avenue from Plaza past Training Ring & Forge toward West Orchard
  if (cx >= 5.5 && cx <= 16.5) {
    const roadY = 20.2 + Math.sin((cx - 6) * 0.28) * 0.85;
    if (Math.abs(cy - roadY) <= 1.85) return true;
  }
  // East Grand Processional Way from Plaza across East Bridge to Dungeon Portal
  if (cx >= 24 && cx <= 37.5) {
    const roadY = 20.3 + Math.sin((cx - 24) * 0.22) * 0.45;
    if (Math.abs(cy - roadY) <= 2.0) return true;
  }
  // Curved NW Promenade linking Royal Bank to North Avenue & West Avenue
  if (cx >= 10 && cx <= 19.5 && cy >= 11.5 && cy <= 19.5) {
    const d = Math.hypot(cx - 19.5, cy - 19.5);
    if (d >= 5.4 && d <= 8.2) return true;
  }
  // Curved NE Bazaar Promenade linking Olaf's Emporium & Market Stalls
  if (cx >= 21.5 && cx <= 29.5 && cy >= 11.5 && cy <= 19.5) {
    const d = Math.hypot(cx - 20.5, cy - 19.5);
    if (d >= 5.4 && d <= 8.6) return true;
  }
  // East Sanctum Crescent linking Rift Grotto (N), Dungeon Portal (mid), Valor Hall (S)
  if (cx >= 33 && cx <= 37.5 && cy >= 14 && cy <= 28.5) return true;
  return false;
}

const inCircularPlaza = (x: number, y: number) => Math.hypot(x + 0.5 - 20.5, y + 0.5 - 20.5) <= 5.55;
const inBankTerrace = (x: number, y: number) => x >= 10 && x <= 17 && y >= 11 && y <= 17;
const inBazaarTerrace = (x: number, y: number) => x >= 23 && x <= 29 && y >= 11 && y <= 18;
const inForgeYard = (x: number, y: number) => x >= 9 && x <= 16 && y >= 22 && y <= 28;
const inTrainingRing = (x: number, y: number) => Math.hypot(x + 0.5 - 14.0, y + 0.5 - 21.0) <= 2.35;
const inArcaneYard = (x: number, y: number) => x >= 22 && x <= 28 && y >= 22 && y <= 28;
const inGuildYard = (x: number, y: number) => x >= 33 && x <= 38 && y >= 24 && y <= 30;
const inPortalSanctuary = (x: number, y: number) => x >= 33 && x <= 38 && y >= 13 && y <= 23;
const inSouthGarden = (x: number, y: number) => x >= 4 && x <= 37 && y >= 32 && y <= 38;

export function generateMap(): MapData {
  const tiles: number[][] = [];
  const obstacles: MapObstacle[] = [];

  for (let y = 0; y < MAP_HEIGHT; y++) {
    tiles[y] = [];
    for (let x = 0; x < MAP_WIDTH; x++) {
      let tile = TILES.GRASS;
      const inside = x > CITY.WALL_MIN && x < CITY.WALL_MAX && y > CITY.WALL_MIN && y < CITY.WALL_MAX;

      if (inside) {
        if (inCitadelRoad(x, y) || inBankTerrace(x, y) || inBazaarTerrace(x, y) || inGuildYard(x, y)) {
          tile = TILES.COBBLESTONE;
        }
        // Specialized district stonework
        if (inForgeYard(x, y) || inArcaneYard(x, y)) tile = TILES.STONE_RUIN;
        if (inTrainingRing(x, y)) tile = TILES.DIRT;
        // Grand Circular Citadel Plaza
        if (inCircularPlaza(x, y)) tile = TILES.SPAWN_ZONE;
        // East Portal Sanctuary monumental runic terrace
        if (inPortalSanctuary(x, y)) {
          tile = Math.hypot(x + 0.5 - 37.0, y + 0.5 - 20.3) <= 3.15 ? TILES.SPAWN_ZONE : TILES.STONE_RUIN;
        }
        // Winding garden stepping-stone trail in the southern grove
        if (inSouthGarden(x, y) && tile === TILES.GRASS) {
          const trailY = 35.0 + Math.sin(x * 0.35) * 1.1;
          if (Math.abs(y + 0.5 - trailY) < 0.72) tile = TILES.STONE_RUIN;
        }
        // Winding Silverflow Canal & Cascade Lake with arched cedar bridges
        if (inCanal(x, y)) {
          tile = inBridge(x, y) ? TILES.WOOD_BRIDGE : TILES.WATER;
        }
      }

      // North Royal Avenue runs out through the North City Gate
      if (y >= 1 && y <= CITY.WALL_MIN && inRange(x, CITY.BOULEVARD)) tile = TILES.COBBLESTONE;

      if (x === 0 || x === MAP_WIDTH - 1 || y === 0 || y === MAP_HEIGHT - 1) tile = TILES.CLIFF;
      tiles[y][x] = tile;
    }
  }

  const add = (o: MapObstacle) => obstacles.push(o);
  const distTo = (o: MapObstacle, x: number, y: number) => o.box
    ? Math.hypot(Math.max(o.box.x0 - x, 0, x - o.box.x1), Math.max(o.box.y0 - y, 0, y - o.box.y1))
    : Math.hypot(o.x - x, o.y - y);
  const near = (x: number, y: number, r: number) => obstacles.some(o => distTo(o, x, y) < r);
  const walls: number[][] = [];
  const WALL_TYPES = new Set(['town_wall', 'gate_tower', 'corner_keep']);

  // ---- Grand Circular Crystal Fountain Plaza ----
  add({ id: 'fountain_center', x: 20, y: 20, type: 'fountain', collidable: false });
  [[16.6, 16.6], [24.4, 16.6], [16.6, 24.4], [24.4, 24.4]].forEach(([x, y], i) =>
    add({ id: `torch_${i + 1}`, x, y, type: 'torch', collidable: false })
  );
  add({ id: 'plaza_signpost', x: 23.6, y: 17.5, type: 'signpost', label: 'East → Dungeon & Rift  |  North → Outskirts', collidable: true, radius: 0.4 });
  add({ id: 'plaza_bench_ne', x: 24.1, y: 18.7, type: 'bench', collidable: true, radius: 0.4 });
  add({ id: 'plaza_bench_nw', x: 16.9, y: 18.4, type: 'bench', collidable: true, radius: 0.4 });
  add({ id: 'plaza_bench_se', x: 23.4, y: 21.0, type: 'bench', collidable: true, radius: 0.4 });
  [[17.6, 15.2], [23.4, 15.2], [17.6, 25.4], [23.4, 25.4]].forEach(([x, y], i) =>
    add({ id: `plaza_banner_${i}`, x, y, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 })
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

  // ---- NW Quarter: Royal Bank & Noble Courtyard ----
  const TREASURY_POS = { x: 13.6, y: 13.0 };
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
  add({ id: 'bank_lantern_w', x: 11.4, y: 15.6, type: 'hanging_lantern', variant: 0, collidable: true, radius: 0.25 });
  add({ id: 'bank_banner_e', x: 16.4, y: 15.2, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 });

  // ---- NE Quarter: Olaf's Grand Bazaar & Waterfront Terrace ----
  const GENERAL_POS = { x: 25.8, y: 13.2 };
  const generalDoor = addShopBuilding('building_general', 'shop_general', "Olaf's Trading Emporium", GENERAL_POS.x, GENERAL_POS.y);
  add({ id: 'npc_merchant', x: GENERAL_POS.x + 0.1, y: GENERAL_POS.y - 0.45, type: 'merchant', name: 'Olaf the Trader', buildingId: 'building_general', door: generalDoor, collidable: true, radius: 0.65 });
  add({ id: 'emporium_lantern', x: 23.8, y: 15.3, type: 'hanging_lantern', variant: 0, collidable: true, radius: 0.25 });
  add({ id: 'emporium_crates', x: 27.6, y: 15.2, type: 'crates', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'emporium_barrels', x: 28.4, y: 15.4, type: 'barrel_stack', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'emporium_banner', x: 27.4, y: 16.6, type: 'town_banner', variant: 1, collidable: true, radius: 0.3 });

  // ---- SW Quarter: Brom's Ember Forge & Sunlit Training Arena ----
  const SMITHY_POS = { x: 12.6, y: 24.4 };
  const smithyDoor = addShopBuilding('building_smithy', 'shop_smithy', "Brom's Ironworks", SMITHY_POS.x, SMITHY_POS.y);
  add({ id: 'npc_blacksmith', x: SMITHY_POS.x + 0.1, y: SMITHY_POS.y - 0.5, type: 'blacksmith', name: 'Brom the Master Smith', buildingId: 'building_smithy', door: smithyDoor, collidable: true, radius: 0.65 });
  // Open front approach to Brom's doorway & training yard
  add({ id: 'forge_hearth_main', x: 9.8, y: 26.8, type: 'forge_hearth', collidable: true, radius: 0.6 });
  add({ id: 'forge_weapon_rack_0', x: 15.6, y: 26.2, type: 'weapon_rack', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'forge_coal_0', x: 9.6, y: 27.9, type: 'coal_pile', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'forge_barrels', x: 10.0, y: 24.8, type: 'barrel_stack', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'forge_banner', x: 15.8, y: 23.8, type: 'town_banner', variant: 2, collidable: true, radius: 0.3 });

  // ---- SE Quarter: Valka's Arcane Sanctum (rotated 180° to open directly onto the Grand Plaza!) ----
  const ENCHANT_POS = { x: 25.0, y: 24.8 };
  const enchantDoor = addShopBuilding('building_enchanter', 'shop_enchanter', "Valka's Arcane Sanctum", ENCHANT_POS.x, ENCHANT_POS.y);
  add({ id: 'npc_enchanter', x: ENCHANT_POS.x + 0.05, y: ENCHANT_POS.y + 0.35, type: 'enchanter', name: 'Valka the Enchanter', buildingId: 'building_enchanter', door: enchantDoor, collidable: true, radius: 0.65 });
  // Obelisks & braziers neatly flanking the dry stone yard, well clear of the wide north plaza doorway
  add({ id: 'enchanter_banner', x: 22.2, y: 23.8, type: 'town_banner', variant: 3, collidable: true, radius: 0.3 });
  add({ id: 'enchanter_obelisk_w', x: 22.4, y: 22.6, type: 'rune_obelisk', variant: 1, collidable: true, radius: 0.45 });
  add({ id: 'enchanter_obelisk_e', x: 27.9, y: 22.9, type: 'rune_obelisk', variant: 1, collidable: true, radius: 0.45 });
  add({ id: 'enchanter_brazier_w', x: 22.4, y: 25.4, type: 'brazier', collidable: true, radius: 0.4 });
  add({ id: 'enchanter_brazier_e', x: 27.6, y: 25.2, type: 'brazier', collidable: true, radius: 0.4 });

  // ---- East Citadel Bank (across East Bridge): Jerry's Valor Hall ----
  const ATTR_POS = { x: 35.6, y: 26.2 };
  const attrDoor = addShopBuilding('building_attributes', 'shop_attributes', "Jerry's Valor Hall", ATTR_POS.x, ATTR_POS.y);
  add({ id: 'npc_jerry', x: ATTR_POS.x + 0.1, y: ATTR_POS.y - 0.45, type: 'attribute_smith', name: 'Jerry the Attribute Smith', buildingId: 'building_attributes', door: attrDoor, collidable: true, radius: 0.65 });
  add({ id: 'guild_weapon_rack_w', x: 33.8, y: 28.4, type: 'weapon_rack', variant: 1, collidable: true, radius: 0.45 });
  add({ id: 'guild_weapon_rack_e', x: 37.0, y: 28.4, type: 'weapon_rack', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'guild_banner_w', x: 33.8, y: 29.4, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 });
  add({ id: 'guild_banner_e', x: 37.0, y: 29.4, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 });
  add({ id: 'guild_brazier', x: 37.6, y: 28.4, type: 'brazier', collidable: true, radius: 0.4 });

  // ---- East Portal Sanctum: Abyssal Dungeon Portal & James's Eternal Rift Grotto ----
  add({ id: 'portal_dungeon', x: 37.0, y: 20.3, type: 'portal', facing: 'W', name: 'Abyssal Dungeon Portal', collidable: false, radius: 1.2 });
  add({ id: 'dungeon_obelisk_n', x: 35.8, y: 18.2, type: 'rune_obelisk', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'dungeon_obelisk_s', x: 35.8, y: 22.4, type: 'rune_obelisk', variant: 0, collidable: true, radius: 0.45 });
  add({ id: 'dungeon_brazier_n', x: 34.4, y: 18.6, type: 'brazier', collidable: true, radius: 0.4 });
  add({ id: 'dungeon_brazier_s', x: 34.4, y: 22.0, type: 'brazier', collidable: true, radius: 0.4 });
  add({ id: 'dungeon_banner_n', x: 33.0, y: 18.7, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 });
  add({ id: 'dungeon_banner_s', x: 33.0, y: 21.9, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 });

  // Eternal Rift Grotto (north side of East Sanctum)
  const RIFT_CAVE = { x: 35.8, y: 15.2 };
  add({ id: 'portal_rift', x: RIFT_CAVE.x, y: RIFT_CAVE.y, type: 'portal', style: 'cave', name: 'Eternal Rift', label: '🌌 Eternal Rift', color: '#c084fc', collidable: false, radius: 1.2 });
  add({ id: 'rift_cave_rock', x: RIFT_CAVE.x, y: RIFT_CAVE.y - 1.6, type: 'collider', collidable: true, radius: 1.3 });
  add({ id: 'rift_cave_rock_w', x: RIFT_CAVE.x - 1.15, y: RIFT_CAVE.y - 0.45, type: 'collider', collidable: true, radius: 0.6 });
  add({ id: 'rift_cave_rock_e', x: RIFT_CAVE.x + 1.15, y: RIFT_CAVE.y - 0.5, type: 'collider', collidable: true, radius: 0.6 });
  add({ id: 'npc_james', x: RIFT_CAVE.x - 1.9, y: RIFT_CAVE.y + 1.1, type: 'gatekeeper', name: 'James the Gatekeeper', collidable: true, radius: 0.7 });
  add({ id: 'rift_obelisk_w', x: 34.0, y: 13.6, type: 'rune_obelisk', variant: 1, collidable: true, radius: 0.45 });
  add({ id: 'rift_obelisk_e', x: 37.6, y: 13.6, type: 'rune_obelisk', variant: 1, collidable: true, radius: 0.45 });
  add({ id: 'rift_brazier_e', x: 37.2, y: 16.0, type: 'brazier', collidable: true, radius: 0.4 });
  [[33.5, 12.2, 0], [35.2, 11.4, 1], [37.0, 11.6, 2], [38.3, 12.8, 0], [38.4, 14.8, 1], [38.1, 16.4, 0]]
    .forEach(([x, y, v], i) => add({ id: `rift_boulder_${i}`, x, y, type: 'boulder', variant: v, collidable: true, radius: 0.55 }));

  // North City Gate → Field Zones
  add({
    id: 'portal_outskirts', x: CITY.NORTH_GATE.x, y: CITY.NORTH_GATE.y, type: 'field_portal',
    target: 'meadow', arrive: 'south', label: 'City Gate → Greenmeadow Outskirts [Lv. 1+]', color: '#86efac',
    collidable: false, radius: 1.2
  });
  add({ id: 'north_gate_obelisk_w', x: 17.5, y: 4.5, type: 'rune_obelisk', variant: 2, collidable: true, radius: 0.45 });
  add({ id: 'north_gate_obelisk_e', x: 23.5, y: 4.5, type: 'rune_obelisk', variant: 2, collidable: true, radius: 0.45 });
  add({ id: 'north_gate_brazier_w', x: 17.6, y: 6.2, type: 'brazier', collidable: true, radius: 0.4 });
  add({ id: 'north_gate_brazier_e', x: 23.4, y: 6.2, type: 'brazier', collidable: true, radius: 0.4 });
  add({ id: 'north_gate_banner_w', x: 17.7, y: 8.0, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 });
  add({ id: 'north_gate_banner_e', x: 23.3, y: 8.0, type: 'town_banner', variant: 0, collidable: true, radius: 0.3 });

  // ---- City Curtain Walls, Gate Towers & Corner Keeps ----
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

  // ---- Lively Waterfront Market Stalls (framing the Bazaar & Plaza Promenade, clear of Valka's north doorway) ----
  const BAZAAR_STALLS: [number, number, number][] = [
    [28.0, 17.2, 1],
    [22.8, 12.2, 0],
    [10.2, 17.6, 2]
  ];
  BAZAAR_STALLS.forEach(([x, y, v], i) => {
    add({ id: `stall_${i}`, x, y, type: 'market_stall', variant: v, collidable: true, radius: 0.8 });
  });
  [[27.2, 16.0], [11.0, 17.0], [10.4, 16.2]].forEach(([x, y], i) =>
    add({ id: `crates_${i}`, x, y, type: 'crates', variant: i % 2, collidable: true, radius: 0.45 })
  );
  [[15.8, 16.8, 0], [27.0, 17.8, 1], [16.8, 25.0, 1]].forEach(([x, y, v], i) =>
    add({ id: `market_lantern_${i}`, x, y, type: 'hanging_lantern', variant: v, collidable: true, radius: 0.25 })
  );
  [[28.6, 17.8, 0], [11.2, 18.2, 1]].forEach(([x, y, v], i) =>
    add({ id: `market_barrels_${i}`, x, y, type: 'barrel_stack', variant: v, collidable: true, radius: 0.45 })
  );
  add({ id: 'market_signpost', x: 16.2, y: 17.8, type: 'signpost', label: 'West → Training Yard & Forge  |  NE → Bazaar', collidable: true, radius: 0.35 });

  // ---- Asymmetric Cozy Residential Cottages nestled in scenic quarters ----
  const COTTAGE_SPOTS: [number, number, number][] = [
    [6.6, 14.2, 0],   // West Noble Cottage
    [6.2, 23.8, 1],   // Forge Quarter Cottage
    [13.4, 6.2, 2],   // North-West Orchard Villa
    [25.6, 6.2, 0],   // Lakeside Cottage
    [26.2, 35.6, 1],  // South Riverside Villa
    [34.8, 35.2, 2]   // South-East Watchman's House
  ];
  COTTAGE_SPOTS.forEach(([x, y, build], idx) => {
    const ext = HOUSES.houseExtent(build);
    if (obstacles.some(o => !WALL_TYPES.has(o.type) && distTo(o, x, y) < 2.6)) return;
    add({
      id: `house_${idx}`, x, y, type: 'house', variant: idx % 3, build, collidable: false, radius: 1.3,
      rooms: HOUSES.houseRooms(x, y, build),
      box: { x0: x + ext.x0, y0: y + ext.y0, x1: x + ext.x1, y1: y + ext.y1 }
    });
    for (const s of HOUSES.houseWalls(x, y, build)) walls.push(s);
  });

  // ---- Warm Lantern Posts along the Bridges & Avenues ----
  const LANTERN_SPOTS: [number, number][] = [
    [17.8, 10.5], [23.2, 10.5],
    [17.8, 27.0], [22.8, 27.0],
    [17.8, 32.8], [22.8, 32.8],
    [28.5, 18.2], [28.5, 22.3],
    [32.6, 18.2], [32.6, 22.3],
    [11.4, 27.4], [14.2, 32.6],
    [28.2, 10.2], [32.2, 12.2]
  ];
  LANTERN_SPOTS.forEach(([x, y], i) => {
    if (!near(x, y, 1.3)) {
      add({ id: `lamp_${i}`, x, y, type: 'lamp_post', collidable: true, radius: 0.2 });
    }
  });

  // ---- North-East Sapphire Cascade Park ----
  add({ id: 'park_bench_0', x: 27.2, y: 8.2, type: 'bench', collidable: true, radius: 0.4 });
  add({ id: 'park_bench_1', x: 36.2, y: 9.2, type: 'bench', collidable: true, radius: 0.4 });
  [[29.6, 4.0, 'blossom_tree', 0], [37.4, 4.2, 'oak_tree', 0], [37.6, 7.6, 'blossom_tree', 1],
   [28.2, 4.6, 'oak_tree', 1], [33.8, 3.6, 'blossom_tree', 2], [36.8, 10.2, 'blossom_tree', 0]]
    .forEach(([x, y, type, v]) => add({ id: `tree_${x}_${y}`, x: x as number, y: y as number, type: type as string, variant: v as number, collidable: true, radius: 0.3 }));

  // ---- North-West Pond Orchard ----
  add({ id: 'nw_bench_0', x: 9.2, y: 8.6, type: 'bench', collidable: true, radius: 0.4 });
  [[4.2, 4.4, 'blossom_tree', 1], [9.6, 4.2, 'oak_tree', 0], [4.4, 10.2, 'blossom_tree', 2]]
    .forEach(([x, y, type, v]) => add({ id: `tree_nw_${x}_${y}`, x: x as number, y: y as number, type: type as string, variant: v as number, collidable: true, radius: 0.3 }));

  // ---- South Riverside Gardens & Hero's Memorial ----
  [[5.2, 33.4], [8.8, 33.4], [5.2, 36.8], [8.8, 36.8]].forEach(([px, py], idx) => {
    add({ id: `pillar_${idx}`, x: px, y: py, type: 'stone_pillar', collidable: true, radius: 0.45 });
  });
  add({ id: 'garden_well', x: 7.0, y: 35.1, type: 'well', collidable: true, radius: 0.7 });
  [[3.8, 37.6, 'pine_tree', 0], [10.4, 37.4, 'blossom_tree', 0], [16.6, 37.2, 'blossom_tree', 1],
   [23.6, 37.4, 'blossom_tree', 2], [30.2, 37.2, 'oak_tree', 0], [37.4, 32.4, 'blossom_tree', 1],
   [4.2, 32.2, 'pine_tree', 1], [15.4, 33.2, 'blossom_tree', 0]]
    .forEach(([x, y, type, v]) => add({ id: `tree_s_${x}_${y}`, x: x as number, y: y as number, type: type as string, variant: v as number, collidable: true, radius: 0.3 }));
  [[16.8, 34.4], [23.4, 34.2], [30.6, 34.2]].forEach(([x, y], i) => add({ id: `garden_bench_${i}`, x, y, type: 'bench', collidable: true, radius: 0.4 }));
  [[12.2, 36.6], [16.4, 36.4], [24.2, 33.4], [30.4, 33.4], [7.0, 37.6]].forEach(([x, y], i) =>
    add({ id: `garden_flowers_${i}`, x, y, type: 'flower_bed', variant: (i + 1) % 3, collidable: true, radius: 0.45 })
  );
  [[5.6, 35.1, 0], [8.4, 35.1, 0], [17.2, 33.4, 1], [23.2, 33.4, 2]].forEach(([x, y, v], i) =>
    add({ id: `garden_hedge_${i}`, x, y, type: 'hedge', variant: v, collidable: true, radius: 0.4 })
  );

  // ---- Organic trees & flowers in remaining open meadow pockets ----
  const pseudoRandom = (seed: number) => {
    const x = Math.sin(seed) * 10000;
    return x - Math.floor(x);
  };
  let seed = 108;
  for (let i = 0; i < 120; i++) {
    const tx = 3 + Math.floor(pseudoRandom(seed++) * 36);
    const ty = 3 + Math.floor(pseudoRandom(seed++) * 36);
    if (tiles[ty][tx] !== TILES.GRASS) continue;
    const x = tx + 0.5, y = ty + 0.5;
    if (near(x, y, 2.1)) continue;
    const roll = pseudoRandom(seed++);
    if (roll < 0.34) add({ id: `tree_${tx}_${ty}`, x, y, type: 'blossom_tree', variant: (tx + ty) % 3, collidable: true, radius: 0.3 });
    else if (roll < 0.72) add({ id: `tree_${tx}_${ty}`, x, y, type: roll < 0.54 ? 'oak_tree' : 'pine_tree', collidable: true, radius: 0.3 });
    else add({ id: `flowers_y_${tx}_${ty}`, x, y, type: 'flower_bed', variant: ty % 3, collidable: true, radius: 0.45 });
  }

  return {
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    theme: 'town',
    tiles,
    obstacles,
    walls,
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

