// Monster behaviour each tick (respawn, status damage, aggro, wandering, chasing, returning) and how a monster blow lands on a hero.
// Moved verbatim out of GameServer (Phase C of docs/REFACTOR_PLAN.md): `this` is the server, reached as this.gs;
// GameServer keeps one-line forwarding methods, so no call site changed.
import * as DF from '../dungeonFeatures';
import type { GameServer } from '../gameServer';
import { MOB_EFFECTS } from '../effects/mobEffects';
import { calculateElementalMultiplier } from '../elements';
import * as SP from '../spCards';
import { SKILL_DAMAGE_SCALE } from '../config/constants';
import type { Mob, Player } from '../entities/types';
import { onPerfectDodgeUnique, onPlayerLowHpUnique } from '../uniqueEffects';
import { tickBossPhases, tickTrainingDummy } from '../bossStagger';

export class MobAISystem {
  constructor(private readonly gs: GameServer) {}

  updateMobsList(mobsMap: any, zone: any, dt: any, instanceId: any = null, prefilteredPlayers?: Player[]) {
    if (!mobsMap || mobsMap.size === 0) return;
    const now = Date.now();

    // Collect living players in this zone/instance once instead of scanning all players per idle mob
    let zonePlayers: Player[];
    if (prefilteredPlayers) {
      zonePlayers = prefilteredPlayers;
    } else {
      zonePlayers = [];
      for (const p of this.gs.players.values()) {
        if (!p.isDead && p.zone === zone && (!instanceId || p.dungeonInstanceId === instanceId)) {
          zonePlayers.push(p);
        }
      }
    }

    // Reuse a single effect context across all mobs in this zone/tick
    let currentMob: any = null;
    const effectCtx = {
      gs: this.gs,
      zone,
      instanceId,
      dotOwner: () => {
        const p = currentMob && currentMob.lastHitBy && this.gs.players.get(currentMob.lastHitBy);
        return p && p.zone === zone && !p.isDead && (!instanceId || p.dungeonInstanceId === instanceId) ? p : null;
      }
    };

    for (const mob of mobsMap.values()) {
      // Town Training Dummy stays stationary and updates its idle DPS timer
      if ((mob as any).isTrainingDummy) {
        tickTrainingDummy(mob);
        continue;
      }
      if (mob.state === 'dead') {
        if (zone === 'dungeon' || (mob.id && mob.id.startsWith('dungeon_'))) {
          // Dungeon mobs NEVER respawn during an active run! Must leave and re-enter.
          continue;
        }
        mob.respawnTimer -= dt;
        if (mob.respawnTimer <= 0) {
          // Never pop a field monster right on top of a hero looting or fighting nearby
          if (mob.fieldZone && zonePlayers.some(p => {
            const dx = p.x - mob.spawnX, dy = p.y - mob.spawnY;
            return dx * dx + dy * dy < 49.0; // 7-tile safe radius
          })) {
            mob.respawnTimer = 2.5;
            continue;
          }
          mob.state = 'idle';
          mob.hp = mob.maxHp;
          if ((mob as any).maxShield > 0) mob.shield = (mob as any).maxShield;
          if ((mob as any)._archAction) (mob as any)._archAction = null;
          if ((mob as any)._archCd) (mob as any)._archCd = 0;
          mob.x = mob.spawnX;
          mob.y = mob.spawnY;
          mob.targetPlayerId = null;
        }
        continue;
      }

      // Still rising from its room's summon: no AI yet
      if (mob.spawnUntil) {
        if (now < mob.spawnUntil) continue;
        mob.spawnUntil = 0;
      }

      if (mob.attackCooldown > 0) mob.attackCooldown = Math.max(0, mob.attackCooldown - dt);

      // Mob Status Effects (Chill, Burn DoT, Poison DoT). Fast-path skip when no timer is active.
      if (
        mob.chillTimer > 0 || mob.burnTimer > 0 || mob.poisonTimer > 0 ||
        mob.shadowMarkTimer > 0 || mob.staticCharge > 0 || mob.conductTimer > 0 ||
        mob.scorchTimer > 0 || mob.frostTimer > 0
      ) {
        currentMob = mob;
        let diedOfEffect = false;
        for (let i = 0; i < MOB_EFFECTS.length; i++) {
          if (MOB_EFFECTS[i].tick(mob, dt, effectCtx) === 'dead') { diedOfEffect = true; break; }
        }
        if (diedOfEffect) continue;
      }
      // Bosses run their telegraphed moveset; while one winds up, charges or roars it skips
      // the plain chase / melee below (bossMechanics.ts)
      // Roles, behaviour affixes and miniboss traits (dungeonFeatures.ts)
      if (mob.dfAI && zone === 'dungeon' && DF.mobAI(this.gs, mob, dt, instanceId)) continue;
      if (mob.mechanics && this.gs.bossMech.update(mob, zone, dt, instanceId)) continue;

      // Frozen solid (Cryo) or stopped in time (Chrono): no moving, no attacking
      if (mob.frozenTimer > 0) {
        mob.frozenTimer = Math.max(0, mob.frozenTimer - dt);
        mob.attackCooldown = Math.max(mob.attackCooldown, 0.3);
        continue;
      }

      // Eternal Rift monsters march on the Holy Fountain instead of idling
      if (mob.riftMob) {
        const riftInst = instanceId && this.gs.dungeonInstances.get(instanceId);
        if (riftInst && riftInst.rift) this.gs.updateRiftMob(mob, riftInst, dt);
        continue;
      }

      // Roaming Loot Goblin: flees from heroes and escapes after its timer runs out
      if ((mob as any).isLootGoblin) {
        const gAny = mob as any;
        gAny.goblinEscapeTimer = (gAny.goblinEscapeTimer || 25) - dt;
        if (gAny.goblinEscapeTimer <= 0) {
          mob.state = 'dead';
          mob.hp = 0;
          mob.respawnTimer = Infinity;
          this.gs.emitZone(zone, 'floating_text', { x: mob.x, y: mob.y - 0.9, text: 'Loot Goblin escaped!', color: '#fbbf24', size: 16 }, instanceId);
          continue;
        }
        let threat: Player | null = null;
        let threatDistSq = 100;
        for (let i = 0; i < zonePlayers.length; i++) {
          const p = zonePlayers[i];
          const dx = p.x - mob.x, dy = p.y - mob.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < threatDistSq) { threatDistSq = dSq; threat = p; }
        }
        if (threat) {
          const dx = mob.x - threat.x, dy = mob.y - threat.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          const fleeSpeed = (mob.speed || 3.4) * (mob.chillTimer > 0 ? 0.55 : 1.0);
          const step = fleeSpeed * dt;
          const mx = (dx / d) * step, my = (dy / d) * step;
          if (!this.gs.isColliding(mob.x + mx, mob.y + my, zone)) {
            mob.x += mx; mob.y += my;
          } else if (!this.gs.isColliding(mob.x - my, mob.y + mx, zone)) {
            mob.x -= my; mob.y += mx;
          } else if (!this.gs.isColliding(mob.x + my, mob.y - mx, zone)) {
            mob.x += my; mob.y -= mx;
          }
          mob.facing = this.gs.calculateFacing(0, 0, mx, my);
          // Drop sparkling gold coin trail while fleeing!
          gAny._trailCd = (gAny._trailCd || 0.8) - dt;
          if (gAny._trailCd <= 0) {
            gAny._trailCd = 1.4;
            const coinAmt = Math.max(8, Math.round(6 + (mob.level || 1) * 4));
            this.gs.spawnGroundItem(zone, 'gold', null, mob.x, mob.y, coinAmt, null, instanceId);
          }
        }
        continue;
      }

      if (mob.state === 'idle') {
        let closestPlayer: Player | null = null;
        // a boss notices anyone who steps into its arena
        const aggroRange = mob.mechanics === 'boss' ? 16.0 : 5.0;
        let closestDistSq = aggroRange * aggroRange;

        for (let i = 0; i < zonePlayers.length; i++) {
          const p = zonePlayers[i];
          const dx = p.x - mob.x;
          const dy = p.y - mob.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < closestDistSq) {
            closestDistSq = dSq;
            closestPlayer = p;
          }
        }

        if (closestPlayer) {
          mob.state = 'chase';
          mob.targetPlayerId = closestPlayer.id;
          // Wind-up so freshly aggroed mobs don't all land a hit the instant they arrive
          mob.attackCooldown = Math.max(mob.attackCooldown, 0.6 + Math.random() * 0.5);
        } else {
          if (now > mob.nextWanderTime) {
            mob.nextWanderTime = now + 2000 + Math.random() * 4000;
            const angle = Math.random() * Math.PI * 2;
            const dist = Math.random() * 2.5;
            mob.wanderTarget = {
              x: mob.spawnX + Math.cos(angle) * dist,
              y: mob.spawnY + Math.sin(angle) * dist
            };
          }

          if (mob.wanderTarget) {
            const wdx = mob.wanderTarget.x - mob.x;
            const wdy = mob.wanderTarget.y - mob.y;
            const wdSq = wdx * wdx + wdy * wdy;
            if (wdSq > 0.04) {
              const wd = Math.sqrt(wdSq);
              const step = Math.min(wd, (mob.speed * 0.4) * dt);
              const wx = (wdx / wd) * step;
              const wy = (wdy / wd) * step;
              if (!this.gs.isColliding(mob.x + wx, mob.y + wy, zone)) {
                mob.x += wx;
                mob.y += wy;
                mob.facing = this.gs.calculateFacing(0, 0, wx, wy);
              } else {
                mob.wanderTarget = null;
              }
            } else {
              mob.wanderTarget = null;
            }
          }
        }
      } else if (mob.state === 'chase') {
        const targetPlayer = this.gs.players.get(mob.targetPlayerId);
        if (!targetPlayer || targetPlayer.isDead || targetPlayer.zone !== zone) {
          mob.state = 'return';
          mob.targetPlayerId = null;
          continue;
        }

        const pdx = targetPlayer.x - mob.x;
        const pdy = targetPlayer.y - mob.y;
        const distToPlayerSq = pdx * pdx + pdy * pdy;
        const sdx = mob.spawnX - mob.x;
        const sdy = mob.spawnY - mob.y;
        const distToSpawnSq = sdx * sdx + sdy * sdy;

        // bosses fight across their whole arena; everything else gives up a short way from home
        const maxChaseSq = mob.mechanics === 'boss' ? 900 : 100.0;
        const maxHomeSq = mob.mechanics === 'boss' ? 1600 : 196.0;
        if (distToPlayerSq > maxChaseSq || distToSpawnSq > maxHomeSq) {
          mob.state = 'return';
          mob.targetPlayerId = null;
          continue;
        }

        // Multi-Phase Boss Arena Mechanics (Phase 2 Safe Ring + Phase 3 Cataclysm Meteors)
        if (mob.isBoss && (this.gs as any).tickInterval) {
          tickBossPhases(this.gs, mob, zone, dt, zonePlayers, instanceId);
        }

        // Reactive mob & Elite archetypes (archer / caster / charger / bomber / tank / brawler)
        // Uses boss_telegraph danger zones so players actively dodge & trigger Perfect Dodge!
        if (!mob.mechanics && !mob.isBoss && !mob.isMiniboss && !mob.riftMob) {
          let arch = (mob as any).archetype || (mob as any)._arch;
          if (arch === undefined) {
            const idStr = String(mob.id || '');
            let h = 0;
            for (let ci = 0; ci < idStr.length; ci++) h = (h * 31 + idStr.charCodeAt(ci)) | 0;
            const bucket = Math.abs(h) % 20;
            if ((mob as any).isElite) {
              arch = bucket < 7 ? 'bomber' : bucket < 14 ? 'charger' : 'caster';
            } else {
              arch = bucket < 4 ? 'charger' : bucket < 7 ? 'bomber' : bucket < 10 ? 'caster' : 'brawler';
            }
            (mob as any)._arch = arch;
          }
          const mAny = mob as any;
          const isHasted = !!(mob.buffs && mob.buffs.includes('hasted'));
          const cdScale = isHasted ? 0.78 : 1.0;
          if (mAny._archAction) {
            mAny._archAction.left -= dt;
            if (mAny._archAction.left <= 0) {
              const act = mAny._archAction;
              mAny._archAction = null;
              if (act.kind === 'charge') {
                const steps = 4;
                let fx = mob.x, fy = mob.y;
                for (let s = 1; s <= steps; s++) {
                  const tx = mob.x + (act.x2 - mob.x) * (s / steps);
                  const ty = mob.y + (act.y2 - mob.y) * (s / steps);
                  if (!this.gs.isColliding(tx, ty, zone)) { fx = tx; fy = ty; } else break;
                }
                mob.x = fx; mob.y = fy;
                for (let pi = 0; pi < zonePlayers.length; pi++) {
                  const p = zonePlayers[pi];
                  const lx = act.x2 - act.x, ly = act.y2 - act.y;
                  const len2 = lx * lx + ly * ly || 1;
                  const t = Math.max(0, Math.min(1, ((p.x - act.x) * lx + (p.y - act.y) * ly) / len2));
                  const dx = p.x - (act.x + lx * t), dy = p.y - (act.y + ly * t);
                  if (dx * dx + dy * dy <= 0.95 * 0.95) {
                    this.gs.mobStrikePlayer(mob, p, zone, { mechanic: true, mult: mAny.isElite ? 1.45 : 1.25 });
                  }
                }
              } else if (act.kind === 'snipe') {
                // Piercing arrow volley down the telegraphed line (archer stays at range!)
                for (let pi = 0; pi < zonePlayers.length; pi++) {
                  const p = zonePlayers[pi];
                  const lx = act.x2 - act.x, ly = act.y2 - act.y;
                  const len2 = lx * lx + ly * ly || 1;
                  const t = Math.max(0, Math.min(1, ((p.x - act.x) * lx + (p.y - act.y) * ly) / len2));
                  const dx = p.x - (act.x + lx * t), dy = p.y - (act.y + ly * t);
                  if (dx * dx + dy * dy <= 0.85 * 0.85) {
                    this.gs.mobStrikePlayer(mob, p, zone, { mechanic: true, mult: mAny.isElite ? 1.35 : 1.15 });
                  }
                }
                this.gs.emitZone(zone, 'entity_attack_fx', { attackerId: mob.id, attackerType: 'mob', targetId: targetPlayer.id, x: mob.x, y: mob.y }, instanceId);
              } else if (act.kind === 'bomb' || act.kind === 'cast' || act.kind === 'slam') {
                const rSq = (act.r + 0.35) * (act.r + 0.35);
                const mult = act.kind === 'bomb' ? (mAny.isElite ? 1.55 : 1.3)
                  : act.kind === 'slam' ? (mAny.isElite ? 1.5 : 1.35)
                  : (mAny.isElite ? 1.3 : 1.15);
                for (let pi = 0; pi < zonePlayers.length; pi++) {
                  const p = zonePlayers[pi];
                  const dx = p.x - act.x, dy = p.y - act.y;
                  if (dx * dx + dy * dy <= rSq) {
                    this.gs.mobStrikePlayer(mob, p, zone, { mechanic: true, mult });
                  }
                }
              }
            }
            continue;
          }
          if (mAny._archCd > 0) mAny._archCd -= dt;
          else if (arch === 'archer' && distToPlayerSq >= 6.5 && distToPlayerSq <= 81.0) {
            const d = Math.sqrt(distToPlayerSq) || 1;
            const len = Math.min(9.0, d + 2.2);
            const x2 = mob.x + (pdx / d) * len;
            const y2 = mob.y + (pdy / d) * len;
            mAny._archAction = { kind: 'snipe', x: mob.x, y: mob.y, x2, y2, left: 0.75 };
            mAny._archCd = ((mAny.isElite ? 3.2 : 4.0) + Math.random() * 1.4) * cdScale;
            mob.facing = this.gs.calculateFacing(mob.x, mob.y, targetPlayer.x, targetPlayer.y);
            this.gs.emitZone(zone, 'boss_telegraph', {
              id: `arch_${mob.id}_${now}`,
              windup: 0.75,
              color: '#facc15',
              label: mAny.isElite ? 'SNIPER VOLLEY!' : 'SHOT',
              shapes: [{ shape: 'line', x: mob.x, y: mob.y, x2, y2, width: mAny.isElite ? 1.0 : 0.8 }]
            }, instanceId);
            continue;
          } else if (arch === 'charger' && distToPlayerSq >= 5.0 && distToPlayerSq <= 36.0) {
            const d = Math.sqrt(distToPlayerSq) || 1;
            const len = Math.min(5.6, d + 1.4);
            const x2 = mob.x + (pdx / d) * len;
            const y2 = mob.y + (pdy / d) * len;
            mAny._archAction = { kind: 'charge', x: mob.x, y: mob.y, x2, y2, left: 0.85 };
            mAny._archCd = ((mAny.isElite ? 4.2 : 5.5) + Math.random() * 1.8) * cdScale;
            mob.facing = this.gs.calculateFacing(mob.x, mob.y, targetPlayer.x, targetPlayer.y);
            this.gs.emitZone(zone, 'boss_telegraph', {
              id: `arch_${mob.id}_${now}`,
              windup: 0.85,
              color: '#f97316',
              label: mAny.isElite ? 'ELITE CHARGE!' : 'CHARGE',
              shapes: [{ shape: 'line', x: mob.x, y: mob.y, x2, y2, width: mAny.isElite ? 1.2 : 1.0 }]
            }, instanceId);
            continue;
          } else if (arch === 'bomber' && distToPlayerSq <= 11.5) {
            const rad = mAny.isElite ? 2.55 : 2.1;
            mAny._archAction = { kind: 'bomb', x: mob.x, y: mob.y, r: rad, left: 1.05 };
            mAny._archCd = ((mAny.isElite ? 4.5 : 6.0) + Math.random() * 2.0) * cdScale;
            this.gs.emitZone(zone, 'boss_telegraph', {
              id: `arch_${mob.id}_${now}`,
              windup: 1.05,
              color: '#ef4444',
              label: mAny.isElite ? 'ELITE SLAM!' : 'NOVA',
              shapes: [{ shape: 'circle', x: mob.x, y: mob.y, r: rad }]
            }, instanceId);
            continue;
          } else if (arch === 'tank' && distToPlayerSq <= 8.5) {
            const rad = mAny.isElite ? 2.6 : 2.25;
            mAny._archAction = { kind: 'slam', x: mob.x, y: mob.y, r: rad, left: 0.92 };
            mAny._archCd = ((mAny.isElite ? 4.4 : 5.6) + Math.random() * 1.6) * cdScale;
            mob.facing = this.gs.calculateFacing(mob.x, mob.y, targetPlayer.x, targetPlayer.y);
            this.gs.emitZone(zone, 'boss_telegraph', {
              id: `arch_${mob.id}_${now}`,
              windup: 0.92,
              color: '#38bdf8',
              label: mAny.isElite ? 'AEGIS SLAM!' : 'SHIELD SLAM',
              shapes: [{ shape: 'circle', x: mob.x, y: mob.y, r: rad }]
            }, instanceId);
            continue;
          } else if (arch === 'caster' && distToPlayerSq >= 5.0 && distToPlayerSq <= 49.0) {
            const rad = mAny.isElite ? 1.75 : 1.45;
            mAny._archAction = { kind: 'cast', x: targetPlayer.x, y: targetPlayer.y, r: rad, left: 0.9 };
            mAny._archCd = ((mAny.isElite ? 3.8 : 4.8) + Math.random() * 1.6) * cdScale;
            mob.facing = this.gs.calculateFacing(mob.x, mob.y, targetPlayer.x, targetPlayer.y);
            this.gs.emitZone(zone, 'boss_telegraph', {
              id: `arch_${mob.id}_${now}`,
              windup: 0.9,
              color: '#a855f7',
              label: mAny.isElite ? 'ARCANE BLAST!' : 'HEX',
              shapes: [{ shape: 'circle', x: targetPlayer.x, y: targetPlayer.y, r: rad }]
            }, instanceId);
            continue;
          }
        }

        // Archers & explicit field casters prefer keeping tactical distance (kite back slightly if rushed)
        const explicitArch = (mob as any).archetype;
        if ((explicitArch === 'archer' || explicitArch === 'caster') && distToPlayerSq > 1.44 && distToPlayerSq < 25.0) {
          mob.facing = this.gs.calculateFacing(mob.x, mob.y, targetPlayer.x, targetPlayer.y);
          if (distToPlayerSq < 7.0) {
            const d = Math.sqrt(distToPlayerSq) || 1;
            const backSpeed = (mob.speed || 2.7) * (mob.chillTimer > 0 ? 0.5 : 0.72);
            const bx = -(pdx / d) * backSpeed * dt;
            const by = -(pdy / d) * backSpeed * dt;
            if (!this.gs.isColliding(mob.x + bx, mob.y + by, zone)) {
              mob.x += bx;
              mob.y += by;
            }
          }
          continue;
        }

        if (distToPlayerSq <= 1.44) {
          mob.facing = this.gs.calculateFacing(mob.x, mob.y, targetPlayer.x, targetPlayer.y);
          // Brief global hit lockout per player so a whole pack can't machine-gun one target
          if (mob.attackCooldown <= 0 && now < (targetPlayer.nextMobHitAt || 0)) {
            mob.attackCooldown = 0.15 + Math.random() * 0.2;
          } else if (mob.attackCooldown <= 0) {
            const hasteCd = (mob.buffs && mob.buffs.includes('hasted')) ? 0.78 : 1.0;
            mob.attackCooldown = (1.2 + Math.random() * 0.5) * hasteCd; // jitter desyncs packs
            targetPlayer.nextMobHitAt = now + (mob.isBoss ? 150 : 350);

            this.gs.mobStrikePlayer(mob, targetPlayer, zone);
          }
        } else {
          const distToPlayer = Math.sqrt(distToPlayerSq);
          let effectiveSpeed = mob.hasCommanderBuff ? mob.speed * 1.25 : mob.speed;
          if (mob.buffs && mob.buffs.includes('hasted')) effectiveSpeed *= 1.25;
          if (mob.chillTimer > 0) effectiveSpeed *= 0.5;
          const step = Math.min(distToPlayer, effectiveSpeed * dt);
          const mx = (pdx / distToPlayer) * step;
          const my = (pdy / distToPlayer) * step;

          // slide along pillars and pools instead of sticking to them
          if (!this.gs.isColliding(mob.x + mx, mob.y + my, zone)) {
            mob.x += mx;
            mob.y += my;
          } else if (Math.abs(mx) > 1e-4 && !this.gs.isColliding(mob.x + Math.sign(mx) * step, mob.y, zone)) {
            mob.x += Math.sign(mx) * step;
          } else if (Math.abs(my) > 1e-4 && !this.gs.isColliding(mob.x, mob.y + Math.sign(my) * step, zone)) {
            mob.y += Math.sign(my) * step;
          }
          mob.facing = this.gs.calculateFacing(mob.x, mob.y, targetPlayer.x, targetPlayer.y);
        }
      } else if (mob.state === 'return') {
        const sdx = mob.spawnX - mob.x;
        const sdy = mob.spawnY - mob.y;
        const distToSpawnSq = sdx * sdx + sdy * sdy;
        if (distToSpawnSq > 0.04) {
          const distToSpawn = Math.sqrt(distToSpawnSq);
          mob.facing = this.gs.calculateFacing(mob.x, mob.y, mob.spawnX, mob.spawnY);
          const step = Math.min(distToSpawn, (mob.speed * 1.2) * dt);
          mob.x += (sdx / distToSpawn) * step;
          mob.y += (sdy / distToSpawn) * step;
          mob.hp = Math.min(mob.maxHp, mob.hp + (mob.maxHp * 0.2 * dt));
        } else {
          mob.state = 'idle';
          mob.hp = mob.maxHp;
          if (mob.mechanics) this.gs.bossMech.reset(mob);
        }
      }
    }
  }

  // One monster blow landing on a hero: immunities, dodges, shields, thorns,
  // elemental resistance and on-hit affixes. The caller handles reach and cooldown.
  // opts.mechanic: a telegraphed boss attack (bossMechanics.ts). It can't be dodged, smoked or
  // parried (you dodge it by moving), armor counts half, it reflects no thorns, and opts.mult
  // scales the boss's damage.
  mobStrikePlayer(mob: Mob, targetPlayer: Player, zone: any, opts: any = {}) {
    const now = Date.now();
    const mech = !!opts.mechanic;
    if (targetPlayer.godMode) {
      this.gs.emitZone(zone, 'floating_text', { x: targetPlayer.x, y: targetPlayer.y - 0.7, text: '🛡️ IMMUNE (God Mode)', color: '#facc15' });
      return;
    }
    // Perfect Dodge (Shift Dash timed through a monster attack or telegraph!)
    if (this.gs.dodgeUntilMap && (this.gs.dodgeUntilMap.get(targetPlayer.id) || 0) > now) {
      this.gs.dodgeUntilMap.delete(targetPlayer.id);
      if (this.gs.counterSurgeMap) this.gs.counterSurgeMap.set(targetPlayer.id, now + 4000);
      targetPlayer.mp = Math.min(targetPlayer.maxMp || 100, (targetPlayer.mp || 0) + 20);
      if (targetPlayer.skillCooldowns) {
        for (const sk of ['slot1', 'slot2', 'slot3']) {
          if (targetPlayer.skillCooldowns[sk] > 0) targetPlayer.skillCooldowns[sk] = Math.max(0, targetPlayer.skillCooldowns[sk] - 1.5);
        }
      }
      const pSock = this.gs.io && this.gs.io.sockets && this.gs.io.sockets.sockets && this.gs.io.sockets.sockets.get(targetPlayer.id);
      if (pSock) pSock.emit('player_updated', targetPlayer);
      this.gs.emitZone(zone, 'floating_text', { x: targetPlayer.x, y: targetPlayer.y - 1.1, text: '⚡ PERFECT DODGE! (+1.75x CRIT)', color: '#67e8f9', size: 19, crit: true });
      this.gs.emitZone(zone, 'combo_burst', { x: targetPlayer.x, y: targetPlayer.y, kind: 'overload', color: '#67e8f9', r: 2.2 });
      onPerfectDodgeUnique(this.gs, targetPlayer);
      return;
    }

    // Dragoon in the air: nothing on the ground can reach him
    if (mech && targetPlayer.airborneUntil > now) return;
    if (mech) return this.gs.landMobDamage(mob, targetPlayer, zone, Math.round((mob.dmg || 0) * (opts.mult || 1)), 0.25, true);

    if (targetPlayer.smokeScreenTimer > 0) {
      this.gs.emitZone(zone, 'floating_text', { x: targetPlayer.x, y: targetPlayer.y - 0.7, text: '💨 MISS! (Stealth)', color: '#94a3b8' });
      return;
    }
    // Dragoon in the air: nothing on the ground can reach him
    if (targetPlayer.airborneUntil > now) return;
    // Sentinel Riposte Stance: the blow is blocked and returned
    if (targetPlayer.parry && targetPlayer.parry.until > now) {
      const back = Math.max(1, Math.round(targetPlayer.dmg * targetPlayer.parry.riposte * SKILL_DAMAGE_SCALE));
      this.gs.applyDamageToMob(targetPlayer, mob, back, false);
      mob.attackCooldown = Math.max(mob.attackCooldown, 1.6);
      this.gs.emitZone(zone, 'skill_fx', { type: 'sp_skill', shape: 'riposte', startX: targetPlayer.x, startY: targetPlayer.y, x: mob.x, y: mob.y, element: 'holy', color: '#fde68a', cardId: 'sp_sentinel', skillId: 'sp_sentinel_riposte' });
      this.gs.emitZone(zone, 'floating_text', { x: targetPlayer.x, y: targetPlayer.y - 0.7, text: '🛡️ RIPOSTE!', color: '#fde68a', size: 16 });
      return;
    }
    if (Math.random() < this.gs.smokeMissChance(targetPlayer)) {
      this.gs.emitZone(zone, 'floating_text', { x: targetPlayer.x, y: targetPlayer.y - 0.7, text: '💨 MISS! (Smoke)', color: '#94a3b8' });
      return;
    }

    // Dodge chance from talents
    if (targetPlayer.dodgeChance && Math.random() < targetPlayer.dodgeChance) {
      this.gs.emitZone(zone, 'floating_text', { x: targetPlayer.x, y: targetPlayer.y - 0.7, text: '💨 DODGE!', color: '#38bdf8' });
      return;
    }

    const effectiveDmg = mob.hasCommanderBuff ? Math.round(mob.dmg * 1.35) : mob.dmg;
    this.gs.landMobDamage(mob, targetPlayer, zone, effectiveDmg, 0.5, false);
  }

  // The shared tail of a monster hit: armor (armorShare of Defense is subtracted), element,
  // crushing blows, thorns (not for mechanics), shields, death
  landMobDamage(mob: Mob, targetPlayer: Player, zone: any, effectiveDmg: any, armorShare: any, mech: any) {
    let damageDealt = Math.max(1, Math.round(effectiveDmg - (targetPlayer.def * armorShare)));

    // Monster element vs the player's elemental resistance from gear
    const elemResistMult = calculateElementalMultiplier(mob.element || 'neutral', 'neutral', targetPlayer.elementResist || {});
    damageDealt = Math.max(1, Math.round(damageDealt * elemResistMult));

    // Crushing Blow from high level monsters against underleveled players!
    let isCrushing = false;
    if (!mob.noLevelGap && mob.level && targetPlayer.level && (mob.level - targetPlayer.level >= 5)) {
      const gap = mob.level - targetPlayer.level;
      const crushingMult = 1.0 + Math.min(4.0, (gap - 3) * 0.08);
      damageDealt = Math.round(damageDealt * crushingMult);
      isCrushing = true;
    }

    // Thorns reflection (Iron Fortress + passive Unyielding Spikes/Colossus Avatar)
    const runeThorns = targetPlayer.armorRunes && targetPlayer.armorRunes.thorns ? Math.round(targetPlayer.maxHp * 0.03 * targetPlayer.armorRunes.thorns) : 0;
    const thornsDmg = mech ? 0 : (targetPlayer.ironFortressTimer > 0 ? 25 : 0) + (targetPlayer.thorns || 0) + runeThorns;
    if (thornsDmg > 0) {
      this.gs.applyDamageToMob(targetPlayer, mob, thornsDmg, false);
      this.gs.emitZone(zone, 'floating_text', { x: mob.x, y: mob.y - 0.7, text: `🌵 ${thornsDmg} Thorns!`, color: '#e2e8f0' });
    }

    // Iron Fortress: -60% damage
    if (targetPlayer.ironFortressTimer > 0) {
      damageDealt = Math.max(1, Math.round(damageDealt * 0.40));
    }

    // SP card passive (damage reduction, reflect, shields) and signature charge
    if (targetPlayer.spTransformed) damageDealt = this.gs.passiveOnHurt(targetPlayer, mob, damageDealt, zone);

    // Shield Barrier absorption, then the mage's Energy Shield
    damageDealt = this.gs.absorbIncomingDamage(targetPlayer, damageDealt, zone);

    targetPlayer.hp -= damageDealt;
    if (damageDealt > 0) {
      this.gs.checkSecondWind(targetPlayer, zone);
      onPlayerLowHpUnique(this.gs, targetPlayer);
    }
    if (targetPlayer.undyingTimer > 0 && targetPlayer.hp < 1) {
      targetPlayer.hp = 1;
      this.gs.emitZone(zone, 'floating_text', { x: targetPlayer.x, y: targetPlayer.y - 1.0, text: '💀 UNDYING RAGE!', color: '#c084fc', size: 18 });
    }
    if (targetPlayer.hp <= 0) this.gs.phoenixRebirth(targetPlayer);

    // Apply Mob Buffs/Affixes to targetPlayer
    if (mob.buffs && mob.buffs.length > 0) {
      if (mob.buffs.includes('venomous')) {
        this.gs.applyStatusEffect(targetPlayer, 'poison', 4.5, 9);
      }
      if (mob.buffs.includes('frostbite')) {
        this.gs.applyStatusEffect(targetPlayer, 'chill', 2.5, 0.45);
      }
      if (mob.buffs.includes('ignited')) {
        this.gs.applyStatusEffect(targetPlayer, 'burn', 3.0, 14);
      }
      if (mob.buffs.includes('vampiric') && damageDealt > 0 && mob.hp > 0 && mob.hp < mob.maxHp) {
        const leech = Math.max(5, Math.round(damageDealt * 0.25));
        mob.hp = Math.min(mob.maxHp, mob.hp + leech);
        this.gs.emitZone(zone, 'floating_text', { x: mob.x, y: mob.y - 0.85, text: `+${leech}`, color: '#f43f5e', size: 13 });
      }
    }

    if (isCrushing) {
      this.gs.emitZone(zone, 'floating_text', { x: targetPlayer.x, y: targetPlayer.y - 0.7, text: `-${damageDealt}`, color: '#dc2626', size: 18 });
    } else if (elemResistMult < 1) {
      this.gs.emitZone(zone, 'floating_text', { x: targetPlayer.x, y: targetPlayer.y - 0.7, text: `-${damageDealt}`, color: '#fca5a5' });
    } else {
      this.gs.emitZone(zone, 'floating_text', { x: targetPlayer.x, y: targetPlayer.y - 0.7, text: `-${damageDealt}`, color: '#ef4444' });
    }
    if (!mech) this.gs.emitZone(zone, 'entity_attack_fx', { attackerId: mob.id, attackerType: 'mob', targetId: targetPlayer.id, x: mob.x, y: mob.y });

    if (targetPlayer.hp <= 0) {
      targetPlayer.hp = 0;
      targetPlayer.isDead = true;
      if (targetPlayer.dungeonRun) targetPlayer.dungeonRun.deaths = (targetPlayer.dungeonRun.deaths || 0) + 1;
      targetPlayer.respawnTimer = 5.0;
      this.gs.emitZone(zone, 'player_died', { playerId: targetPlayer.id, killerName: mob.name });
      this.gs.broadcastSystemMessage(`☠️ [${targetPlayer.name}] was slain by [${mob.name}]!`);
      // a boss turns on the next hero still fighting it instead of walking home to heal
      const next = mob.isBoss ? (Array.from(this.gs.players.values()) as any[]).find(p => !p.isDead && p.zone === zone
        && p.dungeonInstanceId === targetPlayer.dungeonInstanceId && Math.hypot(p.x - mob.x, p.y - mob.y) < 30) : null;
      if (next) { mob.state = 'chase'; mob.targetPlayerId = next.id; }
      else mob.state = 'return';
    }
  }
}
