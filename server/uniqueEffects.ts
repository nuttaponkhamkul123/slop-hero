// Slop Hero - Build-Defining Chase Uniques & Skill-Altering Proc System
// Keeps gear progression exciting by giving Legendary/Mythic & Boss drops true ARPG build changers!
import type { GameServer } from './gameServer';
import type { Mob, Player } from './entities/types';

export interface UniqueEffectDef {
  id: string;
  name: string;
  desc: string;
  slotHint?: string[];
}

export const UNIQUE_EFFECTS: Record<string, UniqueEffectDef> = {
  dodge_frost_nova: {
    id: 'dodge_frost_nova',
    name: 'Glacierstep Echo',
    desc: 'Perfect Dodge unleashes a freezing Frost Nova (160% ATK) around you.',
    slotHint: ['boots', 'legs', 'ring']
  },
  finisher_storm_bolt: {
    id: 'finisher_storm_bolt',
    name: "Thunderlord's Verdict",
    desc: 'Every 3rd Combo Finisher calls down a Storm Bolt (145% ATK AoE).',
    slotHint: ['weapon', 'gloves', 'ring']
  },
  skill_echo: {
    id: 'skill_echo',
    name: 'Chrono Echo',
    desc: 'AoE / Nova / Blast SP skills have a 35% chance to Echo 0.45s later at 60% power.',
    slotHint: ['amulet', 'ring', 'helmet']
  },
  crit_void_pull: {
    id: 'crit_void_pull',
    name: 'Singularity Signet',
    desc: 'Critical hits have a 25% chance (3s ICD) to spawn a Void Singularity pulling foes inward.',
    slotHint: ['ring', 'amulet', 'weapon']
  },
  kill_phoenix_burst: {
    id: 'kill_phoenix_burst',
    name: 'Ashes of the Phoenix',
    desc: 'Slaying a foe erupts a Phoenix Fire Nova (120% ATK, 2.5s ICD) and heals 6% Max HP.',
    slotHint: ['chest', 'cape', 'amulet']
  },
  low_hp_sanctuary: {
    id: 'low_hp_sanctuary',
    name: 'Aegis of Dawn',
    desc: 'Dropping below 35% HP (20s ICD) summons Holy Sanctuary (+30% Max HP barrier & knockback).',
    slotHint: ['chest', 'shield', 'helmet']
  },
  venom_chain: {
    id: 'venom_chain',
    name: 'Plagueweaver Fang',
    desc: 'Slaying enemies erupts Venomous Spores (110% ATK AoE, 2s ICD) to nearby foes.',
    slotHint: ['weapon', 'gloves', 'boots']
  },
  eclipse_reap: {
    id: 'eclipse_reap',
    name: 'Heart of the Eclipse',
    desc: 'Casting any skill restores +8 MP and fires a bonus Crimson Rift (115% ATK, 2s ICD).',
    slotHint: ['amulet', 'cape', 'weapon']
  }
};

const ALL_UNIQUE_IDS = Object.keys(UNIQUE_EFFECTS);

// Roll a build-defining unique effect for high-rarity loot drops
export function rollUniqueEffectForGear(gear: any, isBossDrop = false): UniqueEffectDef | null {
  if (!gear || gear.uniqueEffect) return gear ? gear.uniqueEffect : null;
  const r = String(gear.rarity || '').toLowerCase();
  const chance = r === 'mythic' ? 0.90 : r === 'legendary' ? 0.65 : (r === 'epic' && isBossDrop ? 0.28 : 0);
  if (chance <= 0 || Math.random() >= chance) return null;

  const slot = String(gear.slot || '').toLowerCase();
  const preferred = ALL_UNIQUE_IDS.filter(id => UNIQUE_EFFECTS[id].slotHint && UNIQUE_EFFECTS[id].slotHint!.includes(slot));
  const pool = preferred.length > 0 && Math.random() < 0.7 ? preferred : ALL_UNIQUE_IDS;
  const chosenId = pool[Math.floor(Math.random() * pool.length)];
  const def = UNIQUE_EFFECTS[chosenId];
  return { id: def.id, name: def.name, desc: def.desc };
}

// Collect active unique effect IDs across all equipped items
export function getPlayerUniqueIds(player: Player): Set<string> {
  const out = new Set<string>();
  const eq: any = player && player.equipment;
  if (!eq) return out;
  for (const k of Object.keys(eq)) {
    const item = eq[k];
    if (item && item.uniqueEffect && item.uniqueEffect.id) {
      out.add(item.uniqueEffect.id);
    }
  }
  return out;
}

// Internal per-player ICD tracker
const uniqueIcdMap = new Map<string, number>();
function readyIcd(playerId: string, effectId: string, cdMs: number): boolean {
  const now = Date.now();
  const key = `${playerId}:${effectId}`;
  if ((uniqueIcdMap.get(key) || 0) > now) return false;
  uniqueIcdMap.set(key, now + cdMs);
  return true;
}

function aoeUniqueDamage(gs: GameServer, player: Player, cx: number, cy: number, radius: number, dmg: number) {
  const mobsMap = gs.getMobsMap(player.zone, player);
  if (!mobsMap) return;
  const rSq = radius * radius;
  for (const m of mobsMap.values()) {
    if (!m || m.state === 'dead') continue;
    const dx = m.x - cx, dy = m.y - cy;
    if (dx * dx + dy * dy <= rSq) {
      gs.applyDamageToMob(player, m, Math.max(1, Math.round(dmg)), false, true);
    }
  }
}

function emitProcTag(gs: GameServer, player: Player, x: number, y: number, label: string, color: string) {
  const instId = player.zone === 'dungeon' ? player.dungeonInstanceId : null;
  gs.emitZone(player.zone, 'floating_text', { x, y: y - 1.25, text: label, color, size: 17, crit: true }, instId);
  gs.emitZone(player.zone, 'unique_proc', { playerId: player.id, x, y, label }, instId);
}

// 1) Perfect Dodge -> Glacierstep Frost Nova
export function onPerfectDodgeUnique(gs: GameServer, player: Player) {
  const ids = getPlayerUniqueIds(player);
  if (!ids.has('dodge_frost_nova') || !readyIcd(player.id, 'dodge_frost_nova', 1800)) return;
  const instId = player.zone === 'dungeon' ? player.dungeonInstanceId : null;
  gs.emitZone(player.zone, 'skill_fx', { type: 'frost_nova', x: player.x, y: player.y, radius: 3.4, playerId: player.id }, instId);
  emitProcTag(gs, player, player.x, player.y, '❄️ GLACIERSTEP NOVA!', '#67e8f9');
  aoeUniqueDamage(gs, player, player.x, player.y, 3.4, (player.dmg || 20) * 1.6);
}

// 2) 3rd Combo Finisher -> Thunderlord's Storm Bolt
export function onComboFinisherUnique(gs: GameServer, player: Player, targetMob: Mob) {
  const ids = getPlayerUniqueIds(player);
  if (!ids.has('finisher_storm_bolt') || !readyIcd(player.id, 'finisher_storm_bolt', 1200)) return;
  const instId = player.zone === 'dungeon' ? player.dungeonInstanceId : null;
  gs.emitZone(player.zone, 'skill_fx', { type: 'sp_skill', cardId: 'sp_tempest', shape: 'blast', element: 'lightning', x: targetMob.x, y: targetMob.y, radius: 2.6, playerId: player.id }, instId);
  emitProcTag(gs, player, targetMob.x, targetMob.y, '⚡ THUNDERLORD BOLT!', '#facc15');
  aoeUniqueDamage(gs, player, targetMob.x, targetMob.y, 2.6, (player.dmg || 20) * 1.45);
}

// 3) Critical Hit -> Singularity Signet Void Pull
export function onCritHitUnique(gs: GameServer, player: Player, mob: Mob) {
  const ids = getPlayerUniqueIds(player);
  if (!ids.has('crit_void_pull')) return;
  if (Math.random() >= 0.25 || !readyIcd(player.id, 'crit_void_pull', 3000)) return;
  const instId = player.zone === 'dungeon' ? player.dungeonInstanceId : null;
  gs.emitZone(player.zone, 'skill_fx', { type: 'black_hole', x: mob.x, y: mob.y, radius: 3.2, playerId: player.id }, instId);
  emitProcTag(gs, player, mob.x, mob.y, '🌀 SINGULARITY PULL!', '#c084fc');
  const mobsMap = gs.getMobsMap(player.zone, player);
  if (mobsMap) {
    for (const other of mobsMap.values()) {
      if (!other || other.state === 'dead' || (other as any).isTrainingDummy) continue;
      const dx = mob.x - other.x, dy = mob.y - other.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.3 && d <= 3.6 && !other.isBoss) {
        const nx = other.x + (dx / d) * Math.min(1.4, d - 0.3);
        const ny = other.y + (dy / d) * Math.min(1.4, d - 0.3);
        if (!gs.isColliding(nx, ny, player.zone, 0.35)) { other.x = nx; other.y = ny; }
      }
    }
  }
  aoeUniqueDamage(gs, player, mob.x, mob.y, 3.2, (player.dmg || 20) * 0.95);
}

// 4) On Kill -> Phoenix Fire Nova / Plagueweaver Venom Spores
export function onMobKillUnique(gs: GameServer, player: Player, mob: Mob) {
  const ids = getPlayerUniqueIds(player);
  const instId = player.zone === 'dungeon' ? player.dungeonInstanceId : null;
  if (ids.has('kill_phoenix_burst') && readyIcd(player.id, 'kill_phoenix_burst', 2500)) {
    const heal = Math.max(5, Math.round((player.maxHp || 100) * 0.06));
    player.hp = Math.min(player.maxHp || 100, (player.hp || 0) + heal);
    gs.emitZone(player.zone, 'skill_fx', { type: 'firestorm', x: mob.x, y: mob.y, radius: 3.0, playerId: player.id }, instId);
    emitProcTag(gs, player, mob.x, mob.y, `🔥 PHOENIX ASH (+${heal} HP)`, '#fb923c');
    aoeUniqueDamage(gs, player, mob.x, mob.y, 3.0, (player.dmg || 20) * 1.2);
  }
  if (ids.has('venom_chain') && readyIcd(player.id, 'venom_chain', 2000)) {
    gs.emitZone(player.zone, 'skill_fx', { type: 'toxic_bomb', x: mob.x, y: mob.y, radius: 2.8, playerId: player.id }, instId);
    emitProcTag(gs, player, mob.x, mob.y, '☠️ PLAGUE SPORES!', '#4ade80');
    aoeUniqueDamage(gs, player, mob.x, mob.y, 2.8, (player.dmg || 20) * 1.1);
  }
}

// 5) Low HP Trigger -> Aegis of Dawn Holy Sanctuary
export function onPlayerLowHpUnique(gs: GameServer, player: Player) {
  if (!player || player.isDead || (player.hp / Math.max(1, player.maxHp)) > 0.35) return;
  const ids = getPlayerUniqueIds(player);
  if (!ids.has('low_hp_sanctuary') || !readyIcd(player.id, 'low_hp_sanctuary', 20000)) return;
  const instId = player.zone === 'dungeon' ? player.dungeonInstanceId : null;
  const shield = Math.round((player.maxHp || 100) * 0.30);
  player.shieldHp = Math.max(player.shieldHp || 0, shield);
  gs.emitZone(player.zone, 'skill_fx', { type: 'iron_fortress', x: player.x, y: player.y, radius: 3.4, playerId: player.id }, instId);
  emitProcTag(gs, player, player.x, player.y, `🛡️ AEGIS SANCTUARY (+${shield} SHIELD)!`, '#fde047');
  // Knock nearby non-boss foes back
  const mobsMap = gs.getMobsMap(player.zone, player);
  if (mobsMap) {
    for (const m of mobsMap.values()) {
      if (!m || m.state === 'dead' || m.isBoss || (m as any).isTrainingDummy) continue;
      const dx = m.x - player.x, dy = m.y - player.y, d = Math.hypot(dx, dy);
      if (d > 0.05 && d <= 3.5) {
        const nx = m.x + (dx / d) * 1.8, ny = m.y + (dy / d) * 1.8;
        if (!gs.isColliding(nx, ny, player.zone, 0.35)) { m.x = nx; m.y = ny; }
      }
    }
  }
}

// 6) On Skill Cast -> Heart of the Eclipse (+8 MP & Crimson Rift) + Chrono Echo (35% AoE echo!)
export function onSkillCastUnique(gs: GameServer, player: Player, skillFx: { x: number; y: number; radius?: number; shape?: string; cardId?: string; element?: string }) {
  const ids = getPlayerUniqueIds(player);
  const instId = player.zone === 'dungeon' ? player.dungeonInstanceId : null;

  if (ids.has('eclipse_reap')) {
    player.mp = Math.min(player.maxMp || 100, (player.mp || 0) + 8);
    if (readyIcd(player.id, 'eclipse_reap', 2000)) {
      const mobsMap = gs.getMobsMap(player.zone, player);
      let best: Mob | null = null, bestD = 7.5 * 7.5;
      if (mobsMap) {
        for (const m of mobsMap.values()) {
          if (!m || m.state === 'dead') continue;
          const d2 = (m.x - player.x) ** 2 + (m.y - player.y) ** 2;
          if (d2 < bestD) { bestD = d2; best = m; }
        }
      }
      if (best) {
        gs.emitZone(player.zone, 'skill_fx', { type: 'sp_skill', cardId: 'sp_eclipse_reaper', skillId: 'sp_crimson_blink', shape: 'blink', startX: player.x, startY: player.y, x: best.x, y: best.y, radius: 2.0, playerId: player.id }, instId);
        emitProcTag(gs, player, best.x, best.y, '🌑 ECLIPSE REAP!', '#fb7185');
        gs.applyDamageToMob(player, best, Math.max(1, Math.round((player.dmg || 20) * 1.15)), false, true);
      }
    }
  }

  const echoShapes = new Set(['nova', 'blast', 'pulse', 'rain', 'cone']);
  if (ids.has('skill_echo') && skillFx.shape && echoShapes.has(skillFx.shape) && Math.random() < 0.35 && readyIcd(player.id, 'skill_echo', 2500)) {
    const cx = skillFx.x, cy = skillFx.y, rad = skillFx.radius || 3.2;
    const zone = player.zone;
    setTimeout(() => {
      if (player.isDead || player.zone !== zone) return;
      gs.emitZone(zone, 'skill_fx', {
        type: 'sp_skill',
        cardId: skillFx.cardId || 'sp_chronomancer',
        shape: skillFx.shape,
        element: skillFx.element || 'holy',
        x: cx, y: cy, radius: rad * 0.85,
        playerId: player.id
      }, instId);
      emitProcTag(gs, player, cx, cy, '⏳ CHRONO ECHO!', '#38bdf8');
      aoeUniqueDamage(gs, player, cx, cy, rad * 0.85, (player.dmg || 20) * 0.85);
    }, 450);
  }
}
