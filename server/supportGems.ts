// PoE 2-inspired Support Gem System for Slop Hero.
// Every active skill slot (Q / E / R / Shift) has 1 unlocked Support Socket by default,
// expandable up to 3 sockets using Lesser (1->2) and Greater (2->3) Jeweller's Orbs.
// Enforces PoE 2's signature rule: each unique Support Gem can only be socketed once
// across your active build, and unsocketing always returns the gem to your bag for free.

import type { Player } from './entities/types';

export const SUPPORT_SLOTS = ['slot1', 'slot2', 'slot3', 'dash'] as const;
export type SupportSlot = (typeof SUPPORT_SLOTS)[number];

export const DEFAULT_SUPPORT_SOCKETS = 1;
export const MAX_SUPPORT_SOCKETS = 3;

export const LESSER_JEWELLER_ID = 'lesser_jeweller_orb';
export const GREATER_JEWELLER_ID = 'greater_jeweller_orb';

export interface SupportGemDef {
  id: string;
  name: string;
  shortName: string;
  color: string;
  tier: 'common' | 'rare' | 'mythic';
  category: 'damage' | 'utility' | 'elemental' | 'trigger';
  pros: string[];
  cons: string[];
  desc: string;
  dropWeight: number;
  shopPrice?: number;
  mods: {
    dmgMult?: number;        // e.g. 1.45 = +45% damage
    aoeMult?: number;        // e.g. 1.40 = +40% radius
    cdMult?: number;         // e.g. 0.75 = -25% cooldown
    mpMult?: number;         // e.g. 1.35 = +35% MP cost
    lifetap?: boolean;       // pay HP instead of MP
    critChanceBonus?: number;// e.g. 0.25 = +25% crit chance
    critDmgMult?: number;    // e.g. 1.20 = +20% crit damage
    staggerMult?: number;    // e.g. 1.80 = +80% boss stagger
    executeBonus?: number;   // e.g. 0.55 = +55% dmg vs <=35% HP or staggered boss
    burn?: boolean;          // inflicts strong Burn DoT
    chillFreeze?: boolean;   // inflicts 4s Chill + 30% Freeze + +20% dmg vs chilled
    leechPct?: number;       // restores % of skill dmg dealt as HP (capped at 10% maxHp)
    chainCount?: number;     // bounces hit to N nearby enemies at 50% dmg
    aftershock?: boolean;    // repeats skill 0.45s later at 55% dmg
  };
}

export const SUPPORT_GEMS: Record<string, SupportGemDef> = {
  gem_aftershock: {
    id: 'gem_aftershock',
    name: 'Aftershock Support',
    shortName: 'Aftershock',
    color: '#f59e0b',
    tier: 'mythic',
    category: 'trigger',
    pros: ['Repeats skill 0.45s later at 55% damage'],
    cons: ['+35% Mana cost'],
    desc: 'Echoes the supported skill after 0.45s for 55% power. Cannot echo itself.',
    dropWeight: 5,
    mods: { aftershock: true, mpMult: 1.35 }
  },
  gem_magnified: {
    id: 'gem_magnified',
    name: 'Magnified Area',
    shortName: 'Magnified',
    color: '#38bdf8',
    tier: 'common',
    category: 'utility',
    pros: ['+40% Area of Effect radius'],
    cons: ['+20% Cooldown'],
    desc: 'Greatly expands skill reach for clearing dense monster packs.',
    dropWeight: 14,
    shopPrice: 1800,
    mods: { aoeMult: 1.40, cdMult: 1.20 }
  },
  gem_concentrated: {
    id: 'gem_concentrated',
    name: 'Concentrated Effect',
    shortName: 'Concentrated',
    color: '#ef4444',
    tier: 'rare',
    category: 'damage',
    pros: ['+45% Skill Damage'],
    cons: ['-25% Area of Effect radius'],
    desc: 'Focuses skill energy into a tighter zone for massive single-target & boss burst.',
    dropWeight: 9,
    shopPrice: 3200,
    mods: { dmgMult: 1.45, aoeMult: 0.75 }
  },
  gem_chain: {
    id: 'gem_chain',
    name: 'Chain Support',
    shortName: 'Chain',
    color: '#facc15',
    tier: 'mythic',
    category: 'trigger',
    pros: ['Hits arc to 2 nearby enemies for 50% DMG'],
    cons: ['+20% Mana cost'],
    desc: 'Skill hits discharge lightning arcs to nearby foes within 4.5 tiles.',
    dropWeight: 6,
    mods: { chainCount: 2, mpMult: 1.20 }
  },
  gem_heavy_impact: {
    id: 'gem_heavy_impact',
    name: 'Heavy Impact',
    shortName: 'Impact',
    color: '#fb923c',
    tier: 'common',
    category: 'utility',
    pros: ['+80% Boss Stagger buildup', '+15% Skill Damage'],
    cons: ['+15% Cooldown'],
    desc: 'Crushes boss posture rapidly to trigger 1.65x Stagger Break windows.',
    dropWeight: 13,
    shopPrice: 2000,
    mods: { staggerMult: 1.80, dmgMult: 1.15, cdMult: 1.15 }
  },
  gem_execute: {
    id: 'gem_execute',
    name: 'Execute Support',
    shortName: 'Execute',
    color: '#dc2626',
    tier: 'rare',
    category: 'damage',
    pros: ['+55% DMG vs foes under 35% HP or Staggered'],
    cons: ['+10% Mana cost'],
    desc: 'Turns the supported skill into a devastating finisher for low-HP and staggered bosses.',
    dropWeight: 8,
    mods: { executeBonus: 0.55, mpMult: 1.10 }
  },
  gem_arcane_tempo: {
    id: 'gem_arcane_tempo',
    name: 'Arcane Tempo',
    shortName: 'Tempo',
    color: '#a855f7',
    tier: 'common',
    category: 'utility',
    pros: ['-25% Cooldown'],
    cons: ['-10% Skill Damage'],
    desc: 'Accelerates skill recovery for rapid, fluid combat rotations.',
    dropWeight: 14,
    shopPrice: 2200,
    mods: { cdMult: 0.75, dmgMult: 0.90 }
  },
  gem_lifetap: {
    id: 'gem_lifetap',
    name: 'Lifetap Support',
    shortName: 'Lifetap',
    color: '#e11d48',
    tier: 'rare',
    category: 'utility',
    pros: ['Costs HP instead of Mana', '+18% Skill Damage'],
    cons: ['Drains HP on cast'],
    desc: 'Fuels the skill with your own vitality instead of Mana for sustained casting.',
    dropWeight: 9,
    shopPrice: 2800,
    mods: { lifetap: true, dmgMult: 1.18 }
  },
  gem_inferno: {
    id: 'gem_inferno',
    name: 'Infernal Ignition',
    shortName: 'Inferno',
    color: '#f97316',
    tier: 'common',
    category: 'elemental',
    pros: ['+25% Skill Damage', 'Ignites foes with heavy Burn DoT'],
    cons: ['+15% Mana cost'],
    desc: 'Infuses the skill with searing fire that scorches enemies over 4 seconds.',
    dropWeight: 13,
    shopPrice: 1800,
    mods: { dmgMult: 1.25, burn: true, mpMult: 1.15 }
  },
  gem_glacier: {
    id: 'gem_glacier',
    name: 'Glacial Bite',
    shortName: 'Glacier',
    color: '#06b6d4',
    tier: 'common',
    category: 'elemental',
    pros: ['Chills 4s + 30% Freeze', '+20% DMG vs chilled foes'],
    cons: ['+10% Mana cost'],
    desc: 'Coats hits in glacial rime, locking down packs and shattering chilled enemies.',
    dropWeight: 13,
    shopPrice: 1800,
    mods: { chillFreeze: true, mpMult: 1.10 }
  },
  gem_vampiric: {
    id: 'gem_vampiric',
    name: 'Soul Leech',
    shortName: 'Leech',
    color: '#c084fc',
    tier: 'rare',
    category: 'utility',
    pros: ['Restores 6% of skill damage dealt as HP'],
    cons: ['+15% Mana cost'],
    desc: 'Siphons enemy life force on skill hits (capped at 10% Max HP per cast).',
    dropWeight: 10,
    mods: { leechPct: 0.06, mpMult: 1.15 }
  },
  gem_crit_surge: {
    id: 'gem_crit_surge',
    name: 'Inevitable Critical',
    shortName: 'Crit Surge',
    color: '#10b981',
    tier: 'mythic',
    category: 'damage',
    pros: ['+25% Critical Strike Chance', '+20% Crit Damage'],
    cons: ['+20% Mana cost'],
    desc: 'Sharpens skill precision to trigger lethal critical strikes and crit-proc uniques.',
    dropWeight: 6,
    mods: { critChanceBonus: 0.25, critDmgMult: 1.20, mpMult: 1.20 }
  }
};

export const SUPPORT_GEM_LIST: SupportGemDef[] = Object.values(SUPPORT_GEMS);

// Item catalog entries merged into ITEMS (server/items.ts)
export const SUPPORT_GEM_ITEMS: Record<string, any> = (() => {
  const out: Record<string, any> = {};
  for (const g of SUPPORT_GEM_LIST) {
    const rarity = g.tier === 'mythic' ? 'legendary' : g.tier === 'rare' ? 'epic' : 'rare';
    const item: any = {
      id: g.id,
      gemId: g.id,
      name: g.name,
      type: 'support_gem',
      rarity,
      color: g.color,
      icon: g.id,
      sellPrice: g.tier === 'mythic' ? 1200 : g.tier === 'rare' ? 600 : 300,
      desc: `${g.pros.join(' · ')}${g.cons.length ? ` | Tradeoff: ${g.cons.join(', ')}` : ''}. Socket in Skills [K].`
    };
    if (g.shopPrice) item.buyPrice = g.shopPrice;
    out[g.id] = item;
  }
  out[LESSER_JEWELLER_ID] = {
    id: LESSER_JEWELLER_ID,
    name: "Lesser Jeweller's Orb",
    type: 'jeweller_orb',
    rarity: 'epic',
    color: '#38bdf8',
    icon: LESSER_JEWELLER_ID,
    buyPrice: 4500,
    sellPrice: 900,
    desc: 'Unlocks the 2nd Support Gem socket on any active skill slot in the Skills [K] menu.'
  };
  out[GREATER_JEWELLER_ID] = {
    id: GREATER_JEWELLER_ID,
    name: "Greater Jeweller's Orb",
    type: 'jeweller_orb',
    rarity: 'legendary',
    color: '#f59e0b',
    icon: GREATER_JEWELLER_ID,
    sellPrice: 4500,
    desc: 'Unlocks the 3rd and final Support Gem socket on any active skill slot in the Skills [K] menu. Drops from Bosses.'
  };
  return out;
})();

export function clientSupportCatalog() {
  return {
    gems: SUPPORT_GEMS,
    maxSockets: MAX_SUPPORT_SOCKETS,
    defaultSockets: DEFAULT_SUPPORT_SOCKETS,
    lesserOrbId: LESSER_JEWELLER_ID,
    greaterOrbId: GREATER_JEWELLER_ID
  };
}

export interface ComputedSupportMods {
  gemIds: string[];
  dmgMult: number;
  aoeMult: number;
  cdMult: number;
  mpMult: number;
  lifetap: boolean;
  critChanceBonus: number;
  critDmgMult: number;
  staggerMult: number;
  executeBonus: number;
  burn: boolean;
  chillFreeze: boolean;
  leechPct: number;
  chainCount: number;
  aftershock: boolean;
}

export function isValidSupportSlot(slot: any): slot is SupportSlot {
  return slot === 'slot1' || slot === 'slot2' || slot === 'slot3' || slot === 'dash';
}

export function getSlotSocketCount(player: Player | null | undefined, slot: string): number {
  const eq = player && player.equippedSkills;
  const raw = eq && eq.gemSockets && typeof eq.gemSockets[slot] === 'number'
    ? eq.gemSockets[slot]
    : DEFAULT_SUPPORT_SOCKETS;
  return Math.max(DEFAULT_SUPPORT_SOCKETS, Math.min(MAX_SUPPORT_SOCKETS, Math.floor(raw)));
}

export function getSlotSupportGems(player: Player | null | undefined, slot: string): (string | null)[] {
  const count = getSlotSocketCount(player, slot);
  const eq = player && player.equippedSkills;
  const arr = eq && eq.supportGems && Array.isArray(eq.supportGems[slot]) ? eq.supportGems[slot] : [];
  const out: (string | null)[] = [];
  for (let i = 0; i < count; i++) {
    const id = arr[i];
    out.push(typeof id === 'string' && SUPPORT_GEMS[id] ? id : null);
  }
  return out;
}

export function hasAnySupportGems(player: Player | null | undefined, slot: string): boolean {
  const eq = player && player.equippedSkills;
  const arr = eq && eq.supportGems && Array.isArray(eq.supportGems[slot]) ? eq.supportGems[slot] : null;
  if (!arr || arr.length === 0) return false;
  const count = getSlotSocketCount(player, slot);
  for (let i = 0; i < count; i++) {
    if (typeof arr[i] === 'string' && SUPPORT_GEMS[arr[i]]) return true;
  }
  return false;
}

export function findGemEquippedSlot(player: Player | null | undefined, gemId: string): { slot: SupportSlot; socketIndex: number } | null {
  if (!player || !player.equippedSkills || !player.equippedSkills.supportGems) return null;
  for (const slot of SUPPORT_SLOTS) {
    const gems = getSlotSupportGems(player, slot);
    const idx = gems.indexOf(gemId);
    if (idx >= 0) return { slot, socketIndex: idx };
  }
  return null;
}

export function computeSkillSupportMods(player: Player | null | undefined, slot: string): ComputedSupportMods {
  const res: ComputedSupportMods = {
    gemIds: [],
    dmgMult: 1,
    aoeMult: 1,
    cdMult: 1,
    mpMult: 1,
    lifetap: false,
    critChanceBonus: 0,
    critDmgMult: 1,
    staggerMult: 1,
    executeBonus: 0,
    burn: false,
    chillFreeze: false,
    leechPct: 0,
    chainCount: 0,
    aftershock: false
  };
  if (!isValidSupportSlot(slot)) return res;
  const gems = getSlotSupportGems(player, slot);
  for (const id of gems) {
    if (!id) continue;
    const def = SUPPORT_GEMS[id];
    if (!def) continue;
    res.gemIds.push(id);
    const m = def.mods;
    if (m.dmgMult) res.dmgMult *= m.dmgMult;
    if (m.aoeMult) res.aoeMult *= m.aoeMult;
    if (m.cdMult) res.cdMult *= m.cdMult;
    if (m.mpMult) res.mpMult *= m.mpMult;
    if (m.lifetap) res.lifetap = true;
    if (m.critChanceBonus) res.critChanceBonus += m.critChanceBonus;
    if (m.critDmgMult) res.critDmgMult *= m.critDmgMult;
    if (m.staggerMult) res.staggerMult *= m.staggerMult;
    if (m.executeBonus) res.executeBonus += m.executeBonus;
    if (m.burn) res.burn = true;
    if (m.chillFreeze) res.chillFreeze = true;
    if (m.leechPct) res.leechPct += m.leechPct;
    if (m.chainCount) res.chainCount = Math.min(3, res.chainCount + m.chainCount);
    if (m.aftershock) res.aftershock = true;
  }
  res.aoeMult = Math.max(0.6, Math.min(1.65, res.aoeMult));
  res.cdMult = Math.max(0.55, Math.min(1.6, res.cdMult));
  return res;
}

function ensureSupportContainers(player: Player) {
  if (!player.equippedSkills) {
    player.equippedSkills = { slot1: 'whirlwind', slot2: 'earthshaker', slot3: 'colossus_strike', dash: 'blade_charge', runes: { slot1: 'none', slot2: 'none', slot3: 'none', dash: 'none' } };
  }
  if (!player.equippedSkills.gemSockets) {
    player.equippedSkills.gemSockets = { slot1: DEFAULT_SUPPORT_SOCKETS, slot2: DEFAULT_SUPPORT_SOCKETS, slot3: DEFAULT_SUPPORT_SOCKETS, dash: DEFAULT_SUPPORT_SOCKETS };
  }
  if (!player.equippedSkills.supportGems) {
    player.equippedSkills.supportGems = { slot1: [null], slot2: [null], slot3: [null], dash: [null] };
  }
  // Keep baseEquippedSkills synchronized while SP-transformed so gems survive untransform & save
  if (player.spTransformed && player.baseEquippedSkills) {
    player.baseEquippedSkills.gemSockets = player.equippedSkills.gemSockets;
    player.baseEquippedSkills.supportGems = player.equippedSkills.supportGems;
  }
}

function consumeBagItem(player: Player, itemId: string): boolean {
  const items = player.inventory && player.inventory.items;
  if (!Array.isArray(items)) return false;
  const idx = items.findIndex((it: any) => it && it.id === itemId && (it.count || 1) > 0);
  if (idx < 0) return false;
  const stack = items[idx];
  const nextCount = (stack.count || 1) - 1;
  if (nextCount <= 0) items.splice(idx, 1);
  else stack.count = nextCount;
  return true;
}

function returnGemToBag(player: Player, gemId: string, itemLookup: Record<string, any>): boolean {
  const def = itemLookup[gemId];
  if (!def || !player.inventory || !Array.isArray(player.inventory.items)) return false;
  const existing = player.inventory.items.find((it: any) => it && it.id === gemId);
  if (existing) {
    existing.count = (existing.count || 1) + 1;
    return true;
  }
  const maxSlots = player.inventory.maxSlots || 150;
  if (player.inventory.items.length >= maxSlots) return false;
  player.inventory.items.push({ ...def, count: 1 });
  return true;
}

export interface SupportOpResult {
  ok: boolean;
  message: string;
  color?: string;
}

const SLOT_LABEL: Record<SupportSlot, string> = {
  slot1: 'Q',
  slot2: 'E',
  slot3: 'R',
  dash: 'Shift'
};

export function socketSupportGem(
  player: Player,
  slot: string,
  socketIndex: number,
  gemId: string,
  itemLookup: Record<string, any>
): SupportOpResult {
  if (!isValidSupportSlot(slot)) return { ok: false, message: 'Invalid skill slot.', color: '#ef4444' };
  const gemDef = SUPPORT_GEMS[gemId];
  if (!gemDef) return { ok: false, message: 'Unknown Support Gem.', color: '#ef4444' };

  const unlocked = getSlotSocketCount(player, slot);
  const idx = Math.floor(Number(socketIndex));
  if (!Number.isFinite(idx) || idx < 0 || idx >= unlocked) {
    return { ok: false, message: 'That support socket is locked! Use a Jeweller\'s Orb to unlock it.', color: '#f59e0b' };
  }

  // PoE 2 signature rule: only 1 copy of each unique Support Gem across the entire build
  const existing = findGemEquippedSlot(player, gemId);
  if (existing) {
    if (existing.slot === slot && existing.socketIndex === idx) {
      return { ok: false, message: `${gemDef.name} is already socketed here.`, color: '#94a3b8' };
    }
    return {
      ok: false,
      message: `${gemDef.name} is already linked to [${SLOT_LABEL[existing.slot]}] (max 1 per build).`,
      color: '#f59e0b'
    };
  }

  ensureSupportContainers(player);
  const arr: (string | null)[] = Array.isArray(player.equippedSkills.supportGems[slot])
    ? player.equippedSkills.supportGems[slot]
    : [];
  while (arr.length < unlocked) arr.push(null);

  const prevGemId = arr[idx];
  // Check bag space BEFORE consuming if replacing a gem when bag is full and gem isn't stacked
  if (prevGemId && SUPPORT_GEMS[prevGemId]) {
    const items = (player.inventory && player.inventory.items) || [];
    const hasPrevStack = items.some((it: any) => it && it.id === prevGemId);
    const hasNewOne = items.find((it: any) => it && it.id === gemId);
    const freesSlot = hasNewOne && (hasNewOne.count || 1) === 1;
    if (!hasPrevStack && !freesSlot && items.length >= (player.inventory.maxSlots || 150)) {
      return { ok: false, message: 'Inventory is full! Make room before swapping gems.', color: '#ef4444' };
    }
  }

  if (!consumeBagItem(player, gemId)) {
    return { ok: false, message: `You don't have [${gemDef.name}] in your bag.`, color: '#ef4444' };
  }

  if (prevGemId && SUPPORT_GEMS[prevGemId]) {
    returnGemToBag(player, prevGemId, itemLookup);
  }

  arr[idx] = gemId;
  player.equippedSkills.supportGems[slot] = arr;
  return {
    ok: true,
    message: `Linked [${gemDef.name}] to [${SLOT_LABEL[slot]}] Socket ${idx + 1}!`,
    color: gemDef.color
  };
}

export function unsocketSupportGem(
  player: Player,
  slot: string,
  socketIndex: number,
  itemLookup: Record<string, any>
): SupportOpResult {
  if (!isValidSupportSlot(slot)) return { ok: false, message: 'Invalid skill slot.', color: '#ef4444' };
  const unlocked = getSlotSocketCount(player, slot);
  const idx = Math.floor(Number(socketIndex));
  if (!Number.isFinite(idx) || idx < 0 || idx >= unlocked) {
    return { ok: false, message: 'Invalid socket index.', color: '#ef4444' };
  }

  ensureSupportContainers(player);
  const arr: (string | null)[] = Array.isArray(player.equippedSkills.supportGems[slot])
    ? player.equippedSkills.supportGems[slot]
    : [];
  const prevGemId = arr[idx];
  if (!prevGemId || !SUPPORT_GEMS[prevGemId]) {
    return { ok: false, message: 'Socket is already empty.', color: '#94a3b8' };
  }

  if (!returnGemToBag(player, prevGemId, itemLookup)) {
    return { ok: false, message: 'Inventory is full! Free a slot to unsocket.', color: '#ef4444' };
  }

  arr[idx] = null;
  player.equippedSkills.supportGems[slot] = arr;
  return {
    ok: true,
    message: `Unsocketed [${SUPPORT_GEMS[prevGemId].name}] back to bag.`,
    color: '#94a3b8'
  };
}

export function unlockSkillSocket(player: Player, slot: string): SupportOpResult {
  if (!isValidSupportSlot(slot)) return { ok: false, message: 'Invalid skill slot.', color: '#ef4444' };
  const current = getSlotSocketCount(player, slot);
  if (current >= MAX_SUPPORT_SOCKETS) {
    return { ok: false, message: `[${SLOT_LABEL[slot]}] already has all ${MAX_SUPPORT_SOCKETS} sockets unlocked!`, color: '#facc15' };
  }

  const orbId = current === 1 ? LESSER_JEWELLER_ID : GREATER_JEWELLER_ID;
  const orbName = current === 1 ? "Lesser Jeweller's Orb" : "Greater Jeweller's Orb";
  if (!consumeBagItem(player, orbId)) {
    return { ok: false, message: `Requires 1x [${orbName}] to unlock Socket ${current + 1}.`, color: '#f59e0b' };
  }

  ensureSupportContainers(player);
  const nextCount = current + 1;
  player.equippedSkills.gemSockets[slot] = nextCount;
  const arr: (string | null)[] = Array.isArray(player.equippedSkills.supportGems[slot])
    ? player.equippedSkills.supportGems[slot]
    : [];
  while (arr.length < nextCount) arr.push(null);
  player.equippedSkills.supportGems[slot] = arr;

  return {
    ok: true,
    message: `Unlocked Socket ${nextCount} on [${SLOT_LABEL[slot]}]!`,
    color: '#38bdf8'
  };
}

// Weighted random Support Gem / Jeweller's Orb drop table for live combat
export function rollSupportGemDrop(mob: { isBoss?: boolean; isMiniboss?: boolean; level?: number }): string | null {
  const isBoss = !!mob.isBoss;
  const isElite = !!mob.isMiniboss;

  // Jeweller's Orbs drop independently from bosses/elites
  if (isBoss && Math.random() < 0.22) {
    return Math.random() < 0.35 ? GREATER_JEWELLER_ID : LESSER_JEWELLER_ID;
  }
  if (isElite && Math.random() < 0.12) {
    return LESSER_JEWELLER_ID;
  }

  // Support Gem drop chance: 35% Boss, 14% Miniboss/Elite, 2.2% Normal mob
  const gemChance = isBoss ? 0.35 : isElite ? 0.14 : 0.022;
  if (Math.random() >= gemChance) return null;

  // Bosses & higher-level mobs have better odds for rare/mythic gems
  const lvl = mob.level || 1;
  const pool = SUPPORT_GEM_LIST.filter(g => isBoss || isElite || lvl >= 8 || g.tier !== 'mythic');
  const totalWeight = pool.reduce((sum, g) => sum + (isBoss && g.tier === 'mythic' ? g.dropWeight * 2.2 : g.dropWeight), 0);
  let r = Math.random() * totalWeight;
  for (const g of pool) {
    const w = isBoss && g.tier === 'mythic' ? g.dropWeight * 2.2 : g.dropWeight;
    r -= w;
    if (r <= 0) return g.id;
  }
  return pool[0].id;
}
