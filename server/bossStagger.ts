// Slop Hero - Multi-Phase Boss Mechanics, Stagger/Break Bar & Town DPS Training Dummy
import type { GameServer } from './gameServer';
import type { Mob, Player } from './entities/types';

export interface BossPhaseAction {
  kind: 'safe_ring' | 'triple_meteor';
  left: number;
  cx: number;
  cy: number;
  innerR?: number;
  outerR?: number;
  spots?: Array<{ x: number; y: number; r: number }>;
}

export interface BossStaggerState {
  val: number;
  max: number;
  brokenUntil: number;
  phase: number;
  overdriveCd: number;
  pending: BossPhaseAction | null;
}

const bossStateMap = new Map<string, BossStaggerState>();

export function getOrCreateBossState(mob: Mob): BossStaggerState {
  let st = bossStateMap.get(mob.id);
  if (!st) {
    const max = Math.max(100, Math.round(120 + (mob.level || 1) * 14));
    st = { val: 0, max, brokenUntil: 0, phase: 1, overdriveCd: 5.0, pending: null };
    bossStateMap.set(mob.id, st);
  }
  return st;
}

export function clearBossState(mobId: string) {
  bossStateMap.delete(mobId);
}

export function getBossStaggerSnap(mob: Mob): { stagger: number; maxStagger: number; staggered: boolean; bossPhase: number } | null {
  if (!mob || !mob.isBoss) return null;
  const st = getOrCreateBossState(mob);
  const now = Date.now();
  return {
    stagger: Math.round(st.val),
    maxStagger: st.max,
    staggered: st.brokenUntil > now,
    bossPhase: st.phase
  };
}

export function getBossBreakMult(mob: Mob): number {
  if (!mob || !mob.isBoss) return 1.0;
  const st = bossStateMap.get(mob.id);
  return (st && st.brokenUntil > Date.now()) ? 1.65 : 1.0;
}

export function addBossStagger(gs: GameServer, mob: Mob, player: Player | null, amount: number) {
  if (!mob || !mob.isBoss || mob.state === 'dead' || amount <= 0) return;
  const st = getOrCreateBossState(mob);
  const now = Date.now();
  if (st.brokenUntil > now) return; // already broken; wait for recovery

  st.val = Math.min(st.max, st.val + amount);
  if (st.val >= st.max) {
    st.val = 0;
    st.brokenUntil = now + 4500;
    st.pending = null;
    mob.frozenTimer = Math.max(mob.frozenTimer || 0, 4.5);
    const zone = (player && player.zone) || (mob as any).fieldZone || 'dungeon';
    const instId = player && player.zone === 'dungeon' ? player.dungeonInstanceId : null;
    gs.emitZone(zone, 'boss_telegraph_cancel', { bossId: mob.id }, instId);
    gs.emitZone(zone, 'boss_stagger', { bossId: mob.id, x: mob.x, y: mob.y }, instId);
    gs.emitZone(zone, 'skill_fx', { type: 'sp_skill', cardId: 'sp_crusader', shape: 'nova', element: 'holy', x: mob.x, y: mob.y, radius: 3.4 }, instId);
    gs.emitZone(zone, 'floating_text', {
      x: mob.x, y: mob.y - 1.5,
      text: '💥 STAGGERED! (1.65x BREAK DMG)',
      color: '#fde047', size: 22, crit: true
    }, instId);
  }
}

export function tickBossPhases(gs: GameServer, mob: Mob, zone: string, dt: number, zonePlayers: Player[], instanceId: any) {
  if (!mob || !mob.isBoss || mob.state !== 'chase' || !zonePlayers.length) return;
  const st = getOrCreateBossState(mob);
  const now = Date.now();
  if (st.brokenUntil > now) return;

  // Resolve active phase hazard telegraph
  if (st.pending) {
    st.pending.left -= dt;
    if (st.pending.left <= 0) {
      const act = st.pending;
      st.pending = null;
      if (act.kind === 'safe_ring') {
        gs.emitZone(zone, 'skill_fx', { type: 'sp_skill', cardId: 'sp_pyromancer', shape: 'nova', element: 'fire', x: act.cx, y: act.cy, radius: act.outerR || 7.2 }, instanceId);
        const inSq = (act.innerR || 2.7) ** 2;
        const outSq = (act.outerR || 7.4) ** 2;
        for (const p of zonePlayers) {
          if (p.isDead) continue;
          const d2 = (p.x - act.cx) ** 2 + (p.y - act.cy) ** 2;
          if (d2 >= inSq && d2 <= outSq) {
            gs.mobStrikePlayer(mob, p, zone, { mechanic: true, mult: 1.75 });
          }
        }
      } else if (act.kind === 'triple_meteor' && act.spots) {
        for (const sp of act.spots) {
          gs.emitZone(zone, 'skill_fx', { type: 'firestorm', x: sp.x, y: sp.y, radius: sp.r }, instanceId);
          const rSq = (sp.r + 0.35) ** 2;
          for (const p of zonePlayers) {
            if (p.isDead) continue;
            const d2 = (p.x - sp.x) ** 2 + (p.y - sp.y) ** 2;
            if (d2 <= rSq) {
              gs.mobStrikePlayer(mob, p, zone, { mechanic: true, mult: 1.55 });
            }
          }
        }
      }
    }
    return;
  }

  const hpPct = (mob.hp || 0) / Math.max(1, mob.maxHp || 1);

  // PHASE 2 Transition (<= 65% HP): Inner Safe-Zone Arena Ring!
  if (hpPct <= 0.65 && st.phase < 2) {
    st.phase = 2;
    const innerR = 2.7, outerR = 7.4;
    st.pending = { kind: 'safe_ring', left: 1.55, cx: mob.x, cy: mob.y, innerR, outerR };
    gs.emitZone(zone, 'floating_text', {
      x: mob.x, y: mob.y - 1.7,
      text: `⚔ PHASE 2: GET INSIDE SAFE RING!`,
      color: '#fb923c', size: 22, crit: true
    }, instanceId);
    gs.emitZone(zone, 'boss_telegraph', {
      id: `boss_p2_${mob.id}_${now}`,
      bossId: mob.id,
      isBoss: true,
      windup: 1.55,
      delay: 1550,
      color: '#ef4444',
      label: 'PHASE 2 RING — STAND CLOSE!',
      shapes: [{ shape: 'ring', x: mob.x, y: mob.y, innerR, r: outerR }]
    }, instanceId);
    return;
  }

  // PHASE 3 Transition (<= 30% HP): Cataclysm Overdrive!
  if (hpPct <= 0.30 && st.phase < 3) {
    st.phase = 3;
    st.overdriveCd = 1.0;
    gs.emitZone(zone, 'floating_text', {
      x: mob.x, y: mob.y - 1.7,
      text: `🔥 PHASE 3: CATACLYSM OVERDRIVE!`,
      color: '#f43f5e', size: 23, crit: true
    }, instanceId);
    return;
  }

  // Phase 3 periodic Triple Meteor Cataclysm
  if (st.phase >= 3) {
    st.overdriveCd -= dt;
    if (st.overdriveCd <= 0) {
      st.overdriveCd = 6.5;
      const alive = zonePlayers.filter(p => !p.isDead);
      if (alive.length > 0) {
        const spots: Array<{ x: number; y: number; r: number }> = [];
        const baseP = alive[0];
        for (let k = 0; k < 3; k++) {
          const p = alive[k % alive.length];
          const ang = (k / 3) * Math.PI * 2 + Math.random() * 0.7;
          const off = k === 0 ? 0 : 2.1;
          spots.push({ x: p.x + Math.cos(ang) * off, y: p.y + Math.sin(ang) * off, r: 2.1 });
        }
        st.pending = { kind: 'triple_meteor', left: 1.3, cx: baseP.x, cy: baseP.y, spots };
        gs.emitZone(zone, 'boss_telegraph', {
          id: `boss_p3_${mob.id}_${now}`,
          bossId: mob.id,
          isBoss: true,
          windup: 1.3,
          delay: 1300,
          color: '#f97316',
          label: 'CATACLYSM METEORS!',
          shapes: spots.map(sp => ({ shape: 'circle', x: sp.x, y: sp.y, r: sp.r }))
        }, instanceId);
      }
    }
  }
}

// =====================================================================
// TOWN DPS TRAINING DUMMY (LIVE ROLLING 4s DPS & PEAK HIT METER)
// =====================================================================
const dummyHits: Array<{ t: number; dmg: number }> = [];
let dummyPeak = 0;
let dummyLastHit = 0;

export function createTownTrainingDummy(): Mob {
  return {
    id: 'town_training_dummy',
    type: 'training_dummy',
    name: '⚔ Training Dummy',
    level: 1,
    x: 14.0,
    y: 21.0,
    spawnX: 14.0,
    spawnY: 21.0,
    facing: 'SE',
    hp: 999999,
    maxHp: 999999,
    dmg: 0,
    def: 0,
    speed: 0,
    exp: 0,
    gold: 0,
    state: 'idle',
    targetPlayerId: null,
    attackCooldown: 999,
    respawnTimer: 0,
    wanderTarget: null,
    nextWanderTime: Infinity,
    isBoss: false,
    isTrainingDummy: true,
    element: 'neutral',
    elementResist: {},
    buffs: []
  } as any;
}

export function recordTrainingDummyHit(mob: Mob, damage: number) {
  const now = Date.now();
  if (now - dummyLastHit > 4500) {
    dummyHits.length = 0;
    dummyPeak = 0;
  }
  dummyLastHit = now;
  dummyHits.push({ t: now, dmg: damage });
  if (damage > dummyPeak) dummyPeak = damage;

  const cutoff = now - 4000;
  while (dummyHits.length && dummyHits[0].t < cutoff) dummyHits.shift();

  let sum = 0;
  for (let i = 0; i < dummyHits.length; i++) sum += dummyHits[i].dmg;
  const spanSec = Math.max(1.0, (now - dummyHits[0].t) / 1000);
  const dps = Math.round(sum / spanSec);
  mob.name = `⚔ Dummy · ${dps.toLocaleString('en-US')} DPS (Peak ${dummyPeak.toLocaleString('en-US')})`;
  mob.hp = mob.maxHp;
}

export function tickTrainingDummy(mob: Mob) {
  if (!mob || !(mob as any).isTrainingDummy) return;
  mob.hp = mob.maxHp;
  mob.state = 'idle';
  if (dummyLastHit > 0 && Date.now() - dummyLastHit > 4500) {
    dummyHits.length = 0;
    dummyPeak = 0;
    dummyLastHit = 0;
    mob.name = '⚔ Training Dummy';
  }
}
