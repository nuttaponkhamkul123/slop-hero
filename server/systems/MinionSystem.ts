// Gravelord: corpses left by dead monsters and the undead minions raised from them.
// Moved verbatim out of GameServer (Phase C of docs/REFACTOR_PLAN.md): `this` is the server, reached as this.gs;
// GameServer keeps one-line forwarding methods, so no call site changed.
import type { GameServer } from '../gameServer';
import { GRAVE_CORPSE_MS, GRAVE_CORPSE_MAX, MINION_MAX, MINION_SPEED, MINION_REACH, MINION_ATTACK_EVERY, MINION_AGGRO, MINION_LEASH } from '../config/constants';
import type { Mob, Player } from '../entities/types';

export class MinionSystem {
  private minionSeq = 0; // ids of raised minions
  constructor(private readonly gs: GameServer) {}

  // ---- Gravelord: corpses and undead minions ----
  corpseKey(zone: any, instId: any) { return zone === 'dungeon' ? 'dungeon:' + (instId || '') : zone; }

  addCorpse(mob: Mob, zone: any, instId: any) {
    if (!this.gs.corpses) this.gs.corpses = new Map();
    const key = this.gs.corpseKey(zone, instId);
    const now = Date.now();
    const list = (this.gs.corpses.get(key) || []).filter((c: any) => now - c.at < GRAVE_CORPSE_MS);
    list.push({ x: mob.x, y: mob.y, type: mob.type, hue: mob.hue || 0, scale: mob.scale || 1, name: mob.name, at: now });
    while (list.length > GRAVE_CORPSE_MAX) list.shift();
    this.gs.corpses.set(key, list);
  }

  // corpses within r of (x, y), nearest first (up to n), taken off the ground
  takeCorpses(zone: any, instId: any, x: any, y: any, r: any, n: any) {
    if (!this.gs.corpses) return [];
    const key = this.gs.corpseKey(zone, instId);
    const now = Date.now();
    const list = (this.gs.corpses.get(key) || []).filter((c: any) => now - c.at < GRAVE_CORPSE_MS);
    const picks = list.filter((c: any) => Math.hypot(c.x - x, c.y - y) <= r)
      .sort((a: any, b: any) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, n);
    this.gs.corpses.set(key, list.filter((c: any) => !picks.includes(c)));
    return picks;
  }

  raiseMinion(player: Player, corpse: any, skill: any) {
    const now = Date.now();
    const lvl = skill.dmg ? (skill.dmgMult || skill.dmg) / skill.dmg : 1;
    player.minions = (player.minions || []).filter((m: any) => m.until > now);
    while (player.minions.length >= MINION_MAX) this.gs.crumbleMinion(player, player.minions.shift());
    player.minions.push({
      id: 'minion_' + (++this.minionSeq), type: corpse.type, hue: corpse.hue || 0, scale: Math.min(1.15, (corpse.scale || 1) * 0.95),
      name: corpse.thrall ? 'Grave Thrall' : `Risen ${corpse.name || 'Dead'}`,
      x: corpse.x, y: corpse.y, facing: 'S', born: now, until: now + skill.dur * 1000, dur: skill.dur * 1000,
      mult: skill.minion * lvl, nextAtk: now + 500, atkAt: 0, targetId: null,
      zone: player.zone, instanceId: player.dungeonInstanceId || null
    });
  }

  crumbleMinion(player: Player, m: any) {
    if (!m) return;
    this.gs.emitZone(m.zone, 'skill_fx', { type: 'sp_skill', shape: 'crumble', element: 'earth', color: '#4ade80', cardId: 'sp_gravelord', skillId: 'sp_gravelord_raise', x: m.x, y: m.y, duration: 0.7 }, m.instanceId);
  }

  dismissMinions(player: Player) {
    for (const m of player.minions || []) this.gs.crumbleMinion(player, m);
    player.minions = [];
  }

  // each tick: walk to the nearest enemy and strike it, or follow the lord
  tickMinions(player: Player, dt: any) {
    const now = Date.now();
    const zone = player.zone, inst = player.dungeonInstanceId || null;
    const keep = [];
    for (const m of player.minions) {
      if (now >= m.until || m.zone !== zone || m.instanceId !== inst) this.gs.crumbleMinion(player, m);
      else keep.push(m);
    }
    player.minions = keep;
    if (!keep.length) return;
    const mobsMap = this.gs.getMobsMap(zone);
    const leashSq = MINION_LEASH * MINION_LEASH;
    const aggroSq = MINION_AGGRO * MINION_AGGRO;
    const reachSq = MINION_REACH * MINION_REACH;
    const rage = player.minionRage && player.minionRage.until > now ? player.minionRage : null;
    const step = (m: any, tx: any, ty: any, speed: any) => {
      const dx = tx - m.x, dy = ty - m.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < 0.0025) return;
      const d = Math.sqrt(dSq);
      const k = Math.min(1, (speed * dt) / d);
      const nx = m.x + dx * k, ny = m.y + dy * k;
      if (!this.gs.isColliding(nx, ny, zone)) { m.x = nx; m.y = ny; }
      else if (!this.gs.isColliding(nx, m.y, zone)) m.x = nx;
      else if (!this.gs.isColliding(m.x, ny, zone)) m.y = ny;
      m.facing = this.gs.calculateFacing(m.x, m.y, tx, ty);
    };
    for (let i = 0; i < keep.length; i++) {
      const m = keep[i];
      let tgt = m.targetId ? mobsMap.get(m.targetId) : null;
      if (tgt) {
        if (tgt.state === 'dead' || !(tgt.hp > 0) || tgt.isDummy) tgt = null;
        else {
          const tdx = tgt.x - player.x, tdy = tgt.y - player.y;
          if (tdx * tdx + tdy * tdy > leashSq) tgt = null;
        }
      }
      if (!tgt) {
        let best = null, bestDSq = aggroSq;
        for (const o of mobsMap.values()) {
          if (o.state === 'dead' || !(o.hp > 0) || o.isDummy) continue;
          const pdx = o.x - player.x, pdy = o.y - player.y;
          if (pdx * pdx + pdy * pdy > leashSq) continue;
          const mdx = o.x - m.x, mdy = o.y - m.y;
          const dSq = mdx * mdx + mdy * mdy;
          if (dSq < bestDSq) { best = o; bestDSq = dSq; }
        }
        tgt = best;
        m.targetId = tgt ? tgt.id : null;
      }
      if (tgt) {
        const dx = tgt.x - m.x, dy = tgt.y - m.y;
        if (dx * dx + dy * dy > reachSq) step(m, tgt.x, tgt.y, MINION_SPEED * (rage ? 1.25 : 1));
        else {
          m.facing = this.gs.calculateFacing(m.x, m.y, tgt.x, tgt.y);
          if (now >= m.nextAtk) {
            // Grave Frenzy: harder, faster, and now and then a crit
            m.nextAtk = now + (MINION_ATTACK_EVERY / (rage ? 1 + rage.aspd : 1)) * 1000;
            m.atkAt = now;
            let dmg = player.dmg * m.mult * (rage ? 1 + rage.dmg : 1);
            const crit = !!rage && Math.random() < rage.crit;
            if (crit) dmg *= rage.critMult;
            this.gs.applyDamageToMob(player, tgt, Math.max(1, Math.round(dmg)), crit, true);
          }
        }
      } else {
        // no prey: fall in behind the lord, spread round him
        const a = (i / keep.length) * Math.PI * 2 + 0.6;
        const fx = player.x + Math.cos(a) * 1.6, fy = player.y + Math.sin(a) * 1.6;
        const fdx = fx - m.x, fdy = fy - m.y;
        if (fdx * fdx + fdy * fdy > 0.36) {
          const ldx = player.x - m.x, ldy = player.y - m.y;
          step(m, fx, fy, MINION_SPEED * (ldx * ldx + ldy * ldy > 25 ? 1.6 : 1));
        }
      }
    }
  }
}
