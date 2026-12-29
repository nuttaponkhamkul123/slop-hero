// Item Database & Loot Tables for Slop Hero
import { ELEMENT_INFO } from './elements';
import { WING_SKIN_ITEMS } from './wingSkins';
import { SUPPORT_GEM_ITEMS } from './supportGems';
import { rollDropAttrs } from './itemAttributes';
import consumables from './data/items/consumables.json';
import materials from './data/items/materials.json';
import treasures from './data/items/treasures.json';
import weapons from './data/items/weapons.json';
import armor from './data/items/armor.json';
import helmets from './data/items/helmets.json';
import boots from './data/items/boots.json';
import gloves from './data/items/gloves.json';
import capes from './data/items/capes.json';
import rings from './data/items/rings.json';
import runes from './data/items/runes.json';
import craftingMats from './data/items/crafting.json';
import armorSets from './data/items/sets.json';
import type { Item } from './entities/types';

// Armor sets: wearing 2 / 4 pieces turns on the set's bonuses (see data/items/sets.json)
const ARMOR_SETS: Record<string, any> = armorSets;

const ITEM_CATEGORIES = {
  consumables,
  materials,
  treasures,
  weapons,
  armor,
  helmets,
  boots,
  gloves,
  capes,
  rings,
  runes,
  craftingMats
};

const ITEMS: Record<string, any> = {
  ...WING_SKIN_ITEMS,          // SP wing skins (wingSkins.ts)
  ...SUPPORT_GEM_ITEMS,        // PoE 2-style Support Gems & Jeweller's Orbs (supportGems.ts)
  ...consumables,
  ...materials,
  ...treasures,
  ...weapons,
  ...armor,
  ...helmets,
  ...boots,
  ...gloves,
  ...capes,
  ...rings,
  ...runes,
  ...craftingMats
};


// Weapons are class-locked: only the listed class can equip them.
const WEAPON_CLASS = {
  warrior: ['iron_blade', 'sweeping_claymore', 'inferno_blade', 'storm_breaker', 'excalibur',
    'woodsman_axe', 'iron_morningstar', 'thunder_maul', 'dragonbone_glaive', 'gatekeeper_greatsword'],
  mage: ['archmage_staff', 'glacial_spire', 'voidcaller_wand', 'dawn_scepter', 'sunfire_conduit'],
  rogue: ['shadow_daggers', 'wind_rapier', 'hunter_spear', 'frostbite_katana', 'venom_kris', 'ember_scythe', 'nightfall_twinblades']
};
// (riftwalker_edge is left out on purpose: every class can wield it)
for (const [cls, ids] of Object.entries(WEAPON_CLASS)) {
  for (const id of ids) ITEMS[id].cls = cls;
}

// Weapon abilities (right click). Same data shape and engine as SP card skills
// (see SP_SKILLS in spCards.js); colour and element come from the weapon.
const WEAPON_ABILITIES: Record<string, any> = {
  // Warrior
  iron_blade: { name: 'Shield Breaker', shape: 'strike', range: 3, dmg: 2.4, knock: 1, mp: 10, cd: 6 },
  sweeping_claymore: { name: 'Grand Sweep', shape: 'cone', range: 4, arc: 200, dmg: 2.0, mp: 12, cd: 6 },
  inferno_blade: { name: 'Flame Slash', shape: 'line', len: 6, width: 1.4, dmg: 2.4, burn: 3, mp: 14, cd: 7 },
  storm_breaker: { name: 'Thunderclap', shape: 'nova', r: 3.4, dmg: 2.4, chill: 1, mp: 16, cd: 8 },
  excalibur: { name: 'Holy Excalibur', shape: 'line', len: 10, width: 2, dmg: 4.0, heal: 0.08, mp: 24, cd: 12 },
  woodsman_axe: { name: 'Timber!', shape: 'blast', r: 2, range: 4, dmg: 2.6, chill: 1.5, mp: 12, cd: 7 },
  iron_morningstar: { name: 'Skull Crack', shape: 'strike', range: 3, dmg: 3.0, chill: 1.5, mp: 12, cd: 7 },
  thunder_maul: { name: 'Storm Hammer', shape: 'pulse', r: 3, n: 3, every: 0.3, dmg: 1.2, mp: 18, cd: 9 },
  dragonbone_glaive: { name: 'Dragon Breath', shape: 'cone', range: 5.5, arc: 70, dmg: 3.0, burn: 4, mp: 20, cd: 9 },
  // Mage
  archmage_staff: { name: 'Arcane Orb', shape: 'blast', r: 2.2, range: 8, dmg: 2.6, burn: 2, mp: 16, cd: 6 },
  glacial_spire: { name: 'Ice Prison', shape: 'pull', r: 3.5, range: 7, dmg: 2.0, chill: 3, mp: 18, cd: 9 },
  voidcaller_wand: { name: 'Void Bolts', shape: 'volley', range: 8, n: 4, dmg: 1.8, leech: 0.05, mp: 16, cd: 7 },
  dawn_scepter: { name: 'Dawn Blessing', shape: 'buff', r: 3, dmg: 1.5, heal: 0.2, shield: 0.1, mp: 20, cd: 14 },
  // Rogue
  shadow_daggers: { name: 'Shadow Fang', shape: 'strike', range: 4, dmg: 2.6, crit: 0.25, mp: 8, cd: 5 },
  wind_rapier: { name: 'Lunge', shape: 'dash', len: 5, width: 1.2, dmg: 2.2, mp: 8, cd: 6 },
  hunter_spear: { name: 'Spear Throw', shape: 'line', len: 8, width: 0.9, dmg: 2.6, mp: 10, cd: 6 },
  frostbite_katana: { name: 'Iaijutsu', shape: 'dash', len: 6, width: 1.4, dmg: 2.8, chill: 2, mp: 12, cd: 8 },
  venom_kris: { name: 'Venom Strike', shape: 'strike', range: 3.5, dmg: 2.0, poison: 6, mp: 8, cd: 6 },
  ember_scythe: { name: 'Reaper Spin', shape: 'nova', r: 3.2, dmg: 2.6, burn: 3, leech: 0.05, mp: 14, cd: 8 },
  nightfall_twinblades: { name: 'Eternal Alpha', shape: 'alpha', n: 5, range: 7, jump: 7, every: 0.12, dmg: 1.7, invuln: 0.9, mp: 20, cd: 12 },
  // Any class (James the Gatekeeper)
  riftwalker_edge: { name: 'Rift Step', shape: 'blink', len: 5.5, r: 3.5, dmg: 3.4, mp: 26, cd: 0.75, cdExact: true }
};
// Weapons whose power is passive instead of (or as well as) a right-click
// ability; recalculatePlayerStats and handlePlayerAttack read these.
//   dmgMult    - multiplies all of the wielder's damage
//   sweepReach - extra tiles the melee cleave reaches; sweepArc - its arc in degrees; minSwipe - cleave damage floor (%)
//   fireChannel - mage basic attack becomes one fireball into each of this many nearest enemies (no splash)
const WEAPON_POWERS: Record<string, any> = {
  gatekeeper_greatsword: { dmgMult: 0.7, sweepReach: 2.5, sweepArc: 220, minSwipe: 80 },
  sunfire_conduit: { dmgMult: 1.1, fireChannel: 5 }
};
function weaponPower(item: Item) {
  return (item && WEAPON_POWERS[item.id]) || null;
}
// Cooldowns above are scaled by this (rounded to 0.5s) so right-click stays snappy
const WEAPON_ABILITY_CD_MULT = 0.4;
const ELEMENT_COLORS = { neutral: '#e2e8f0', fire: '#f97316', ice: '#67e8f9', lightning: '#facc15', earth: '#4ade80', holy: '#fde68a', dark: '#a855f7' };
{
  const { normalizeSpSkill } = require('./spCards');
  for (const [weaponId, a] of Object.entries(WEAPON_ABILITIES)) {
    const weapon = ITEMS[weaponId];
    const element = (weapon && weapon.element) || 'neutral';
    // cdExact: the cooldown is used as written (no scaling, no 1s floor)
    if (!a.cdExact) a.cd = Math.max(1, Math.round(a.cd * WEAPON_ABILITY_CD_MULT * 2) / 2);
    normalizeSpSkill('wpn_' + weaponId, Object.assign(a, { element, color: (ELEMENT_COLORS as any)[element] || ELEMENT_COLORS.neutral }));
    if (weapon) weapon.abilityId = a.id;
  }
}

// The ability of a weapon item (by base id, so items saved earlier work too)
function weaponAbility(item: Item) {
  return (item && WEAPON_ABILITIES[item.id]) || null;
}

// Class required to equip an item, or null if anyone can. Looks up the base
// definition so items saved before the class lock still get checked.
function requiredClass(item: Item) {
  if (!item) return null;
  const base = ITEMS[item.id];
  return (base && base.cls) || item.cls || null;
}

// Minimum character level required to equip an item (1 if unrestricted).
// Uses explicit reqLevel if present, else rarity tier fallback for non-starter
// equipment, and takes the higher of that and any rolled itemLevel.
const STARTER_GEAR_IDS = new Set(['iron_blade', 'iron_helm', 'archmage_staff', 'mystic_robe', 'shadow_daggers', 'leather_tunic']);
const RARITY_REQ_LEVEL: Record<string, number> = { common: 1, uncommon: 1, rare: 10, epic: 35, legendary: 60, mythic: 75, divine: 80 };
function requiredLevel(item: Item): number {
  if (!item) return 1;
  const base = ITEMS[item.id];
  const explicitReq = (base && base.reqLevel) || item.reqLevel || 0;
  const rarityReq = (!explicitReq && item.type === 'equipment' && !STARTER_GEAR_IDS.has(item.id))
    ? (RARITY_REQ_LEVEL[(base && base.rarity) || item.rarity || 'common'] || 1)
    : 1;
  const baseReq = explicitReq || rarityReq;
  const iLvl = item.itemLevel || 1;
  return Math.max(baseReq, iLvl);
}

// Equipment drop pools by source. Monsters and plain chests roll from
// common/rare gear, bosses and boss chests from rare-and-up gear.
const GEAR_POOLS = {
  common: ['iron_blade', 'shadow_daggers', 'leather_tunic', 'iron_helm', 'iron_greaves',
    'woodsman_axe', 'iron_morningstar', 'hunter_spear', 'chain_hauberk', 'ranger_jerkin',
    'rogue_bandana', 'traveler_boots', 'copper_band', 'leather_gloves', 'iron_gauntlets',
    'travelers_cloak', 'wolfpelt_mantle'],
  rare: ['sweeping_claymore', 'inferno_blade', 'glacial_spire', 'shadow_hood', 'plate_cuirass',
    'frostbite_katana', 'venom_kris', 'voidcaller_wand', 'glacier_plate', 'horned_helm',
    'starweaver_hat', 'steel_sabatons', 'sapphire_signet', 'ruby_signet', 'emerald_loop', 'brawler_wraps', 'hunters_grips',
    'crimson_warcape', 'ranger_leafshroud'],
  boss: ['storm_breaker', 'wind_rapier', 'archmage_staff', 'excalibur', 'mystic_robe', 'archmage_cowl',
    'winged_boots', 'ring_of_power', 'ember_scythe', 'thunder_maul', 'dawn_scepter', 'dragonbone_glaive',
    'nightstalker_garb', 'dragonscale_plate', 'archon_vestments', 'winter_crown', 'bone_warden_mask',
    'ember_treads', 'shadowstep_boots', 'void_eye_ring', 'phoenix_ring', 'berserker_fists', 'assassin_grips', 'titans_grasp',
    'frostweave_mantle', 'emberwing_cape', 'ravenfeather_cloak', 'royal_ermine_mantle', 'starfall_cloak', 'stormbanner_cape', 'dragonwing_cape']
};
// Armor set pieces (any class) drop from bosses like the rest of the boss gear
for (const s of Object.values(ARMOR_SETS) as any[]) GEAR_POOLS.boss.push(...s.pieces);

// How many pieces of each armor set a hero has on: { setId: count }
function equippedSetCounts(equipment: any) {
  const counts: Record<string, number> = {};
  for (const eq of Object.values(equipment || {}) as any[]) {
    const setId = eq && ((ITEMS[eq.id] && ITEMS[eq.id].setId) || eq.setId);
    if (setId && ARMOR_SETS[setId]) counts[setId] = (counts[setId] || 0) + 1;
  }
  return counts;
}

function pickGear(pool: any) {
  const list = (GEAR_POOLS as any)[pool] || GEAR_POOLS.common;
  return list[Math.floor(Math.random() * list.length)];
}

// ---- Level-banded 3-step drops ----
// Step 1: Roll a TIER (common/rare/epic/legendary) from the tiers that fit the
//         monster's level using fixed tier weights. Adding new items to a tier
//         NEVER changes the odds of rolling that tier.
// Step 2: Roll whether the drop is a weapon or non-weapon (fixed share).
// Step 3: Pick uniformly from the matching items (weapons biased to killer's class).
const GEAR_TIER_BANDS = { common: [1, 40], rare: [10, 999], epic: [50, 999], legendary: [70, 999] };
const NORMAL_TIER_WEIGHT = { common: 1, rare: 0.65, epic: 0.08, legendary: 0 };   // legendary: bosses only
const BOSS_TIER_WEIGHT = { common: 0.05, rare: 0.35, epic: 1, legendary: 0.45 };
const BOSS_LEVEL_REACH = 20;      // bosses also drop tiers up to this many levels above them
const WEAPON_DROP_SHARE = 0.32;   // fixed chance a drop is a weapon (when tier has both)
const CLASS_WEAPON_SHARE = 0.6;   // share of weapon drops that fit the killer's class
const GEAR_TIER: Record<string, string> = {};
const GEAR_BY_TIER: Record<string, string[]> = { common: [], rare: [], epic: [], legendary: [] };
for (const id of GEAR_POOLS.common) { GEAR_TIER[id] = 'common'; GEAR_BY_TIER.common.push(id); }
for (const id of GEAR_POOLS.rare) { GEAR_TIER[id] = 'rare'; GEAR_BY_TIER.rare.push(id); }
for (const id of GEAR_POOLS.boss) {
  const t = ITEMS[id].rarity === 'legendary' ? 'legendary' : 'epic';
  GEAR_TIER[id] = t;
  GEAR_BY_TIER[t].push(id);
}

function weightedPick(entries: any) {
  const total = entries.reduce((t: any, e: any) => t + e.w, 0);
  let r = Math.random() * total;
  for (const e of entries) if ((r -= e.w) <= 0) return e.id;
  return entries[entries.length - 1].id;
}

// Gear id for a drop at `level`; cls biases weapon drops toward that class
function pickGearForLevel(level: any, { boss = false, cls = null }: { boss?: boolean; cls?: string | null } = {}) {
  const weights = boss ? BOSS_TIER_WEIGHT : NORMAL_TIER_WEIGHT;
  const reach = boss ? BOSS_LEVEL_REACH : 0;

  // Step 1: Roll tier using fixed weights (independent of item count per tier)
  const validTiers = (Object.keys(GEAR_TIER_BANDS) as string[])
    .filter((tier) => (weights as any)[tier] > 0 && GEAR_BY_TIER[tier].length > 0 &&
      (GEAR_TIER_BANDS as any)[tier][0] <= level + reach && level <= (GEAR_TIER_BANDS as any)[tier][1])
    .map((tier) => ({ id: tier, w: (weights as any)[tier] }));
  if (!validTiers.length) return pickGear(boss ? 'boss' : 'common');
  const chosenTier = weightedPick(validTiers);
  const pool = GEAR_BY_TIER[chosenTier];

  // Step 2: Roll weapon vs non-weapon using a fixed share
  const weapons = pool.filter(id => ITEMS[id].slot === 'weapon');
  const others = pool.filter(id => ITEMS[id].slot !== 'weapon');
  if (!weapons.length || (others.length && Math.random() >= WEAPON_DROP_SHARE)) {
    return others[Math.floor(Math.random() * others.length)];
  }

  // Step 3: Pick uniformly from class weapons (60%) or all tier weapons (40%)
  const mine = cls ? weapons.filter(id => ITEMS[id].cls === cls) : [];
  const wPool = mine.length && Math.random() < CLASS_WEAPON_SHARE ? mine : weapons;
  return wPool[Math.floor(Math.random() * wPool.length)];
}

// Enhancement (+1 .. +15) at the enchanter: price grows ~60% per level and
// the success chance drops sharply; failing from +5 upward drops one level.
const ENHANCE_MAX = 15;
const ENHANCE_BASE_COST = { common: 650, uncommon: 1000, rare: 1600, epic: 3500, legendary: 7500, divine: 14000 };
const ENHANCE_COST_GROWTH = 1.6;
const ENHANCE_CHANCE = [1, 0.95, 0.85, 0.72, 0.6, 0.48, 0.38, 0.3, 0.24, 0.19, 0.15, 0.12, 0.09, 0.07, 0.05];
const ENHANCE_SAFE_LEVEL = 5;

function enhanceCost(item: Item) {
  const lvl = item.upgradeLevel || 0;
  return Math.round(((ENHANCE_BASE_COST as any)[item.rarity] || ENHANCE_BASE_COST.common) * Math.pow(ENHANCE_COST_GROWTH, lvl));
}

function enhanceChance(item: Item) {
  return ENHANCE_CHANCE[item.upgradeLevel || 0] || 0;
}

/**
 * Generates an item instance with rolled stats, quality prefix, and secondary affixes
 * Weapons & gear found in chests will have unique stats instead of generic fixed values!
 */
// ELEMENT_INFO imported at top
const RESIST_ELEMENTS = ['fire', 'ice', 'lightning', 'earth', 'holy', 'dark'];

// itemLevel = level of the monster (or dungeon floor band) that dropped it.
// Stats grow smoothly with it: every 10 item levels is worth what one dungeon
// floor used to be (+3 base attack, +0.08 quality roll, +22% suffix).
function generateRandomizedGear(baseId: any, itemLevel = 1, isBoss = false) {
  const base = ITEMS[baseId];
  if (!base || base.type !== 'equipment') return { ...(base || {}) };
  itemLevel = Math.max(1, Math.round(itemLevel));
  const lvlSteps = (itemLevel - 1) / 10;

  // 1. Roll Quality Tier / Prefix
  const qualityRoll = Math.random() + (isBoss ? 0.25 : 0) + lvlSteps * 0.08;
  let qualityName = '';
  let qualityMult = 1.0;
  let rarity = base.rarity || 'common';

  if (qualityRoll < 0.15 && !isBoss) {
    qualityName = 'Crude';
    qualityMult = 0.82;
    rarity = 'common';
  } else if (qualityRoll < 0.55) {
    qualityName = 'Tempered';
    qualityMult = 1.0 + Math.random() * 0.12;
    rarity = base.rarity === 'legendary' ? 'legendary' : (base.rarity === 'epic' ? 'epic' : (qualityRoll < 0.35 ? 'common' : 'uncommon'));
  } else if (qualityRoll < 0.85) {
    qualityName = 'Honed';
    qualityMult = 1.18 + Math.random() * 0.15;
    rarity = base.rarity === 'legendary' ? 'legendary' : 'rare';
  } else if (qualityRoll < 1.15) {
    qualityName = 'Masterwork';
    qualityMult = 1.35 + Math.random() * 0.18;
    rarity = base.rarity === 'legendary' ? 'legendary' : 'epic';
  } else if (Math.random() < (isBoss ? 0.08 : 0.03)) {
    // the rarest roll there is: divine (5 attribute slots)
    qualityName = 'Divine';
    qualityMult = 1.85 + Math.random() * 0.25;
    rarity = 'divine';
  } else {
    qualityName = 'Mythic';
    qualityMult = 1.55 + Math.random() * 0.25;
    rarity = 'legendary';
  }

  // 2. Roll Secondary Affix / Suffix (Chance: 50% normal, 85% boss)
  const hasSuffix = Math.random() < (isBoss ? 0.85 : 0.5);
  const suffixes = [
    { name: 'of the Titan', stat: 'bonusHp', min: 20, max: 50, icon: '❤️' },
    { name: 'of the Mystic', stat: 'bonusMp', min: 20, max: 45, icon: '💧' },
    { name: 'of Savagery', stat: 'bonusDmg', min: 3, max: 9, icon: '⚔️' },
    { name: 'of the Bulwark', stat: 'bonusDef', min: 2, max: 6, icon: '🛡️' },
    { name: 'of the Zephyr', stat: 'bonusSpeed', min: 0.2, max: 0.5, icon: '👟' },
    { name: 'of Sweeping Edge', stat: 'bonusSwipe', min: 15, max: 35, icon: '🌊' },
    { name: 'of the Gale', stat: 'bonusAttackSpeed', min: 0.12, max: 0.30, icon: '⚡' }
  ];
  let chosenSuffix = null;
  if (hasSuffix) {
    chosenSuffix = suffixes[Math.floor(Math.random() * suffixes.length)];
  }

  // 3. Calculate randomized stats with floor scaling
  const item = {
    ...base,
    uniqueId: `${base.id}_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
    custom: true,
    rarity,
    quality: qualityName,
    itemLevel
  };

  if (base.slot === 'weapon') {
    const elemPool = ['neutral', 'neutral', 'fire', 'ice', 'lightning', 'earth', 'holy', 'dark'];
    item.element = base.element || elemPool[Math.floor(Math.random() * elemPool.length)];
    // Randomize sockets from 0 to 2 (maximum 2 base sockets)
    const baseSockets = Math.floor(Math.random() * 3);
    item.maxSockets = baseSockets;
    item.sockets = new Array(baseSockets).fill(null);
    item.brokenSockets = 0;
  }

  const floorBonus = lvlSteps * 3;
  if (base.bonusDmg) item.bonusDmg = Math.max(1, Math.round((base.bonusDmg + floorBonus) * qualityMult));
  if (base.bonusDef) item.bonusDef = Math.max(1, Math.round((base.bonusDef + Math.floor(floorBonus * 0.6)) * qualityMult));
  if (base.bonusHp) item.bonusHp = Math.max(5, Math.round((base.bonusHp + floorBonus * 12) * qualityMult));
  if (base.bonusMp) item.bonusMp = Math.max(5, Math.round((base.bonusMp + floorBonus * 8) * qualityMult));
  if (base.bonusSpeed) item.bonusSpeed = Number(((base.bonusSpeed || 0) * qualityMult).toFixed(2));
  if (base.bonusAttackSpeed) item.bonusAttackSpeed = Number(((base.bonusAttackSpeed || 0) * qualityMult).toFixed(2));
  if (base.bonusSwipe) item.bonusSwipe = Math.round((base.bonusSwipe + Math.floor(floorBonus * 0.8)) * qualityMult);
  // gloves: crit chance / crit damage in percent
  if (base.critChance) item.critChance = Number((base.critChance * qualityMult).toFixed(1));
  if (base.critDmg) item.critDmg = Math.round(base.critDmg * qualityMult);

  // Armor pieces roll 0-1 rune sockets (boss drops up to 2)
  if (ARMOR_SOCKET_SLOTS.has(base.slot)) {
    const n = isBoss ? (Math.random() < 0.5 ? 1 : 0) + (Math.random() < 0.15 ? 1 : 0) : (Math.random() < 0.25 ? 1 : 0);
    item.maxSockets = n;
    item.sockets = new Array(n).fill(null);
    item.brokenSockets = 0;
  }

  // Armor pieces can roll elemental resistances (bosses roll more often and higher)
  if (base.slot !== 'weapon') {
    item.elementResist = { ...(base.elementResist || {}) };
    const resistRolls = (Math.random() < (isBoss ? 0.7 : 0.3) ? 1 : 0) + (qualityName === 'Mythic' ? 1 : 0);
    for (let i = 0; i < resistRolls; i++) {
      const el = RESIST_ELEMENTS[Math.floor(Math.random() * RESIST_ELEMENTS.length)];
      const val = (0.06 + Math.random() * 0.09) * (isBoss ? 1.4 : 1.0);
      item.elementResist[el] = Number(Math.min(0.35, (item.elementResist[el] || 0) + val).toFixed(2));
    }
    if (Object.keys(item.elementResist).length === 0) delete item.elementResist;
  }

  if (chosenSuffix) {
    const suffixScale = 1 + lvlSteps * 0.22;
    const suffixVal = (chosenSuffix.stat === 'bonusSpeed' || chosenSuffix.stat === 'bonusAttackSpeed') ?
      Number(((chosenSuffix.min + Math.random() * (chosenSuffix.max - chosenSuffix.min)) * Math.min(2.0, suffixScale)).toFixed(2)) :
      Math.round((chosenSuffix.min + Math.random() * (chosenSuffix.max - chosenSuffix.min)) * suffixScale);

    item[chosenSuffix.stat] = (item[chosenSuffix.stat] || 0) + suffixVal;
    item.suffix = chosenSuffix.name;
  }

  // 4. Formulate rolled Name & Description
  const fullName = `${qualityName ? `${qualityName} ` : ''}${base.name}${chosenSuffix ? ` ${chosenSuffix.name}` : ''}`;
  item.name = fullName;

  const statList = [];
  if (item.element && item.element !== 'neutral') {
    const elIcons = { fire: '🔥 Fire', ice: '❄️ Ice', lightning: '⚡ Lightning', earth: '🌿 Earth', holy: '✨ Holy', dark: '💀 Dark' };
    statList.push(`[${(elIcons as any)[item.element] || item.element}]`);
  }
  if (item.bonusDmg) statList.push(`+${item.bonusDmg} DMG`);
  if (item.bonusDef) statList.push(`+${item.bonusDef} DEF`);
  if (item.bonusHp) statList.push(`+${item.bonusHp} HP`);
  if (item.bonusMp) statList.push(`+${item.bonusMp} MP`);
  if (item.bonusSpeed) statList.push(`+${item.bonusSpeed} SPD`);
  if (item.bonusAttackSpeed) statList.push(`+${Math.round(item.bonusAttackSpeed * 100)}% Atk Spd`);
  if (item.bonusSwipe) statList.push(`+${item.bonusSwipe}% Swipe`);
  if (item.critChance) statList.push(`+${item.critChance}% Crit`);
  if (item.critDmg) statList.push(`+${item.critDmg}% Crit DMG`);
  if (item.elementResist) {
    for (const [el, rawVal] of Object.entries(item.elementResist)) { const val = rawVal as number;
      const info = (ELEMENT_INFO as any)[el];
      statList.push(`${info ? `${info.icon} ${info.name}` : el} RES +${Math.round(val * 100)}%`);
    }
  }

  item.desc = `${statList.join(', ')} (${qualityName || 'Standard'} Roll)`;
  item.sellPrice = Math.round((base.sellPrice || 30) * qualityMult * (chosenSuffix ? 1.3 : 1.0));
  // attribute slots: the rarity sets the cap, the drop opens some of them
  rollDropAttrs(item);
  delete item.buyPrice;

  return item;
}

const REFORGE_COSTS = {
  common: 50,
  uncommon: 100,
  rare: 150,
  epic: 350,
  legendary: 750,
  divine: 1500
};

const SKYBLOCK_REFORGES = {
  weapon: {
    Spicy: {
      desc: 'Balanced offense with critical power and attack speed',
      stats: {
        common: { bonusDmg: 3, critChance: 2, critDmg: 20, bonusAttackSpeed: 0.04 },
        rare: { bonusDmg: 7, critChance: 4, critDmg: 35, bonusAttackSpeed: 0.08 },
        epic: { bonusDmg: 12, critChance: 6, critDmg: 55, bonusAttackSpeed: 0.12 },
        legendary: { bonusDmg: 20, critChance: 10, critDmg: 80, bonusAttackSpeed: 0.18 }
      }
    },
    Fabled: {
      desc: 'Raw damage and wide sweeping cleaves',
      stats: {
        common: { bonusDmg: 5, critDmg: 15, bonusSwipe: 15 },
        rare: { bonusDmg: 11, critDmg: 25, bonusSwipe: 25 },
        epic: { bonusDmg: 18, critDmg: 40, bonusSwipe: 35 },
        legendary: { bonusDmg: 28, critDmg: 65, bonusSwipe: 50 }
      }
    },
    Sharp: {
      desc: 'Extremely high critical hit chance and critical damage',
      stats: {
        common: { bonusDmg: 2, critChance: 6, critDmg: 15 },
        rare: { bonusDmg: 5, critChance: 12, critDmg: 25 },
        epic: { bonusDmg: 9, critChance: 18, critDmg: 40 },
        legendary: { bonusDmg: 15, critChance: 25, critDmg: 60 }
      }
    },
    Heroic: {
      desc: 'Favored by sorcerers, grants high mana and swift casting',
      stats: {
        common: { bonusDmg: 4, bonusMp: 20, bonusAttackSpeed: 0.04 },
        rare: { bonusDmg: 8, bonusMp: 45, bonusAttackSpeed: 0.08 },
        epic: { bonusDmg: 14, bonusMp: 75, bonusAttackSpeed: 0.12 },
        legendary: { bonusDmg: 22, bonusMp: 120, bonusAttackSpeed: 0.18 }
      }
    },
    Legendary: {
      desc: 'All-around formidable enhancement across all combat attributes',
      stats: {
        common: { bonusDmg: 4, critChance: 3, critDmg: 15, bonusMp: 10, bonusAttackSpeed: 0.04 },
        rare: { bonusDmg: 8, critChance: 6, critDmg: 28, bonusMp: 25, bonusAttackSpeed: 0.07 },
        epic: { bonusDmg: 14, critChance: 9, critDmg: 45, bonusMp: 45, bonusAttackSpeed: 0.10 },
        legendary: { bonusDmg: 24, critChance: 14, critDmg: 70, bonusMp: 70, bonusAttackSpeed: 0.15 }
      }
    },
    Fast: {
      desc: 'Extreme swiftness and rapid attack cadence',
      stats: {
        common: { bonusAttackSpeed: 0.12, bonusSpeed: 0.2 },
        rare: { bonusAttackSpeed: 0.22, bonusSpeed: 0.4 },
        epic: { bonusAttackSpeed: 0.32, bonusSpeed: 0.6 },
        legendary: { bonusAttackSpeed: 0.45, bonusSpeed: 0.9 }
      }
    },
    Odd: {
      desc: 'High critical gamble at the cost of mana',
      stats: {
        common: { critChance: 8, critDmg: 25, bonusMp: -10 },
        rare: { critChance: 14, critDmg: 45, bonusMp: -15 },
        epic: { critChance: 20, critDmg: 70, bonusMp: -25 },
        legendary: { critChance: 28, critDmg: 95, bonusMp: -35 }
      }
    }
  },
  armor: {
    Fierce: {
      desc: 'Offensive armor enhancement boosting damage, criticals and defense',
      stats: {
        common: { bonusDmg: 2, critChance: 2, critDmg: 10, bonusDef: 2 },
        rare: { bonusDmg: 5, critChance: 4, critDmg: 20, bonusDef: 6 },
        epic: { bonusDmg: 9, critChance: 6, critDmg: 32, bonusDef: 12 },
        legendary: { bonusDmg: 15, critChance: 10, critDmg: 50, bonusDef: 20 }
      }
    },
    Titanic: {
      desc: 'Colossal health pool and stalwart armor plating',
      stats: {
        common: { bonusHp: 20, bonusDef: 5 },
        rare: { bonusHp: 50, bonusDef: 14 },
        epic: { bonusHp: 90, bonusDef: 25 },
        legendary: { bonusHp: 160, bonusDef: 42 }
      }
    },
    Pure: {
      desc: 'Harmonious upgrade bestowing balanced boosts to every stat',
      stats: {
        common: { bonusDmg: 2, bonusDef: 3, bonusHp: 15, bonusSpeed: 0.1, critChance: 2, critDmg: 8 },
        rare: { bonusDmg: 4, bonusDef: 7, bonusHp: 35, bonusSpeed: 0.2, critChance: 4, critDmg: 16 },
        epic: { bonusDmg: 7, bonusDef: 13, bonusHp: 65, bonusSpeed: 0.3, critChance: 6, critDmg: 26 },
        legendary: { bonusDmg: 12, bonusDef: 22, bonusHp: 110, bonusSpeed: 0.5, critChance: 9, critDmg: 40 }
      }
    },
    Wise: {
      desc: 'Astronomical mana reservoir and increased mobility',
      stats: {
        common: { bonusMp: 25, bonusSpeed: 0.1 },
        rare: { bonusMp: 60, bonusSpeed: 0.2 },
        epic: { bonusMp: 110, bonusSpeed: 0.35 },
        legendary: { bonusMp: 180, bonusSpeed: 0.55 }
      }
    },
    Smart: {
      desc: 'Well-rounded arcane fortification with mana and defense',
      stats: {
        common: { bonusMp: 15, bonusDef: 4, bonusHp: 10 },
        rare: { bonusMp: 40, bonusDef: 10, bonusHp: 25 },
        epic: { bonusMp: 75, bonusDef: 18, bonusHp: 45 },
        legendary: { bonusMp: 130, bonusDef: 30, bonusHp: 80 }
      }
    },
    Ancient: {
      desc: 'Primeval relics enhancing critical might, health and defense',
      stats: {
        common: { bonusDmg: 3, critDmg: 12, bonusDef: 3 },
        rare: { bonusDmg: 7, critDmg: 24, bonusDef: 8 },
        epic: { bonusDmg: 12, critDmg: 38, bonusDef: 15 },
        legendary: { bonusDmg: 20, critDmg: 60, bonusDef: 26 }
      }
    },
    Heavy: {
      desc: 'Impenetrable defense at a slight cost to movement speed',
      stats: {
        common: { bonusDef: 8, bonusSpeed: -0.1 },
        rare: { bonusDef: 20, bonusSpeed: -0.15 },
        epic: { bonusDef: 38, bonusSpeed: -0.2 },
        legendary: { bonusDef: 65, bonusSpeed: -0.25 }
      }
    }
  },
  ring: {
    Godly: {
      desc: 'Divine accessory blessing amplifying raw damage and crits',
      stats: {
        common: { bonusDmg: 3, critChance: 3, critDmg: 15 },
        rare: { bonusDmg: 7, critChance: 6, critDmg: 30 },
        epic: { bonusDmg: 12, critChance: 9, critDmg: 50 },
        legendary: { bonusDmg: 20, critChance: 14, critDmg: 75 }
      }
    },
    Itchy: {
      desc: 'Substantial boost to critical damage and attack speed',
      stats: {
        common: { critDmg: 15, bonusAttackSpeed: 0.04 },
        rare: { critDmg: 30, bonusAttackSpeed: 0.08 },
        epic: { critDmg: 50, bonusAttackSpeed: 0.12 },
        legendary: { critDmg: 80, bonusAttackSpeed: 0.18 }
      }
    },
    Pleasant: {
      desc: 'Hearty vitality enhancement increasing maximum health',
      stats: {
        common: { bonusHp: 25 },
        rare: { bonusHp: 60 },
        epic: { bonusHp: 110 },
        legendary: { bonusHp: 180 }
      }
    },
    Silky: {
      desc: 'Pure concentrated critical damage',
      stats: {
        common: { critDmg: 20 },
        rare: { critDmg: 40 },
        epic: { critDmg: 70 },
        legendary: { critDmg: 110 }
      }
    }
  }
};

function getReforgeCategory(slot: any) {
  if (slot === 'weapon' || slot === 'gloves') return 'weapon';   // gloves are attack gear: weapon reforges
  if (slot === 'armor' || slot === 'helmet' || slot === 'boots' || slot === 'cape') return 'armor';
  if (slot === 'ring') return 'ring';
  return 'armor';
}

function rollSkyblockReforge(item: Item) {
  if (!item || item.type !== 'equipment') return null;
  const catKey = getReforgeCategory(item.slot);
  const options = SKYBLOCK_REFORGES[catKey];
  if (!options) return null;

  const names = Object.keys(options);
  // Pick a random reforge different from current if possible
  const filtered = names.filter(n => n !== item.reforge);
  const pool = filtered.length > 0 ? filtered : names;
  const chosenName = pool[Math.floor(Math.random() * pool.length)];
  return chosenName;
}

function applySkyblockReforge(item: Item, reforgeName: any) {
  if (!item || item.type !== 'equipment' || !reforgeName) return item;
  const catKey = getReforgeCategory(item.slot);
  const reforgeDef = SKYBLOCK_REFORGES[catKey] && (SKYBLOCK_REFORGES[catKey] as any)[reforgeName];
  if (!reforgeDef) return item;

  // reforges have four strengths: uncommon gear gets the common one, divine the legendary one
  const rarity = item.rarity === 'divine' ? 'legendary' : item.rarity === 'uncommon' ? 'common' : (item.rarity || 'common');
  const stats = (reforgeDef.stats[rarity] || reforgeDef.stats.common);

  if (!item.baseName) {
    // Strip any previous reforge prefix or upgrade suffix
    const allReforgeNames = Object.keys(SKYBLOCK_REFORGES.weapon)
      .concat(Object.keys(SKYBLOCK_REFORGES.armor))
      .concat(Object.keys(SKYBLOCK_REFORGES.ring));
    let base = item.name.replace(/\s\+\d+$/, '').trim();
    for (const rName of allReforgeNames) {
      if (base.startsWith(`${rName} `)) {
        base = base.substring(rName.length + 1).trim();
        break;
      }
    }
    item.baseName = base;
  }

  item.reforge = reforgeName;
  item.reforgeStats = { ...stats };
  const lvl = item.upgradeLevel || 0;
  item.name = lvl > 0 ? `${reforgeName} ${item.baseName} +${lvl}` : `${reforgeName} ${item.baseName}`;

  return item;
}

export {
  ITEMS,
  ITEM_CATEGORIES,
  requiredClass,
  requiredLevel,
  WEAPON_ABILITIES,
  weaponAbility,
  WEAPON_POWERS,
  weaponPower,
  GEAR_POOLS,
  ARMOR_SETS,
  equippedSetCounts,
  pickGear,
  pickGearForLevel,
  ENHANCE_MAX,
  ENHANCE_SAFE_LEVEL,
  ENHANCE_BASE_COST,
  ENHANCE_COST_GROWTH,
  ENHANCE_CHANCE,
  enhanceCost,
  enhanceChance,
  generateRandomizedGear,
  SKYBLOCK_REFORGES,
  REFORGE_COSTS,
  getReforgeCategory,
  rollSkyblockReforge,
  applySkyblockReforge
};
export const RUNE_DROP_CHANCE = 0.00005; // 0.005% drop chance from any monster
export const SOCKET_EXPANDER_DROP_CHANCE = 0.0000005; // 0.00005% drop chance from boss monsters

export const RUNES_DEF: Record<string, any> = {
  flame: { id: 'rune_flame', runeType: 'flame', name: 'Infernal Flame', icon: '🔴', color: '#ef4444', desc: '+25% Damage & Persistent Burn DoT' },
  frost: { id: 'rune_frost', runeType: 'frost', name: 'Glacial Frost', icon: '🔵', color: '#38bdf8', desc: '50% Chill Slow & 25% Freeze Chance' },
  tempest: { id: 'rune_tempest', runeType: 'tempest', name: 'Tempest Surge', icon: '⚡', color: '#eab308', desc: '-20% Cooldown & +10% Shock DMG' },
  vampiric: { id: 'rune_vampiric', runeType: 'vampiric', name: 'Vampiric Drain', icon: '🟣', color: '#a855f7', desc: '25% Damage Dealt as HP Life Leech' }
};

// Sockets: weapons take the elemental runes (up to 4 sockets), armor pieces
// the defensive ones (up to 2). A rune item's socketFor says which it fits.
export const ARMOR_SOCKET_SLOTS = new Set(['armor', 'helmet', 'gloves', 'boots', 'cape']);
export const SOCKET_MAX: Record<string, number> = { weapon: 4, armor: 2 };
export function socketKind(item: any): 'weapon' | 'armor' | null {
  if (!item || item.type !== 'equipment') return null;
  if (item.slot === 'weapon') return 'weapon';
  return ARMOR_SOCKET_SLOTS.has(item.slot) ? 'armor' : null;
}
export function runeFits(rune: any, item: any): boolean {
  const kind = socketKind(item);
  if (!kind || !rune || rune.type !== 'rune') return false;
  const base = ITEMS[rune.id] || rune;
  return (base.socketFor || 'weapon') === kind;
}

// Gives a weapon or armor piece its socket fields (items saved before sockets
// existed roll them the first time they are seen)
export function ensureSockets(item: any) {
  const kind = socketKind(item);
  if (!kind) return item;
  if (item.maxSockets === undefined) {
    item.maxSockets = kind === 'weapon' ? Math.floor(Math.random() * 3) : (Math.random() < 0.25 ? 1 : 0);
  }
  if (!Array.isArray(item.sockets)) {
    item.sockets = new Array(item.maxSockets).fill(null);
  }
  if (item.brokenSockets === undefined) {
    item.brokenSockets = 0;
  }
  return item;
}

export function ensureWeaponSockets(item: any) {
  if (!item || item.slot !== 'weapon') return item;
  if (item.maxSockets === undefined) {
    item.maxSockets = Math.floor(Math.random() * 3);
  }
  if (!Array.isArray(item.sockets)) {
    item.sockets = new Array(item.maxSockets).fill(null);
  }
  if (item.brokenSockets === undefined) {
    item.brokenSockets = 0;
  }
  return item;
}

export default ITEMS;
module.exports = {
  ITEMS,
  ITEM_CATEGORIES,
  requiredClass,
  requiredLevel,
  WEAPON_ABILITIES,
  weaponAbility,
  WEAPON_POWERS,
  weaponPower,
  GEAR_POOLS,
  ARMOR_SETS,
  equippedSetCounts,
  pickGear,
  pickGearForLevel,
  ENHANCE_MAX,
  ENHANCE_SAFE_LEVEL,
  ENHANCE_BASE_COST,
  ENHANCE_COST_GROWTH,
  ENHANCE_CHANCE,
  enhanceCost,
  enhanceChance,
  generateRandomizedGear,
  SKYBLOCK_REFORGES,
  REFORGE_COSTS,
  getReforgeCategory,
  rollSkyblockReforge,
  applySkyblockReforge,
  RUNE_DROP_CHANCE,
  SOCKET_EXPANDER_DROP_CHANCE,
  RUNES_DEF,
  ensureWeaponSockets,
  ensureSockets,
  socketKind,
  runeFits,
  SOCKET_MAX,
  ARMOR_SOCKET_SLOTS
};





