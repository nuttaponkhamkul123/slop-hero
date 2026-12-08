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
      if (mob.state === 'dead') {
        if (zone === 'dungeon' || (mob.id && mob.id.startsWith('dungeon_'))) {
          // Dungeon mobs NEVER respawn during an active run! Must leave and re-enter.
          continue;
        }
        mob.respawnTimer -= dt;
        if (mob.respawnTimer <= 0) {
          mob.state = 'idle';
          mob.hp = mob.maxHp;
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

        if (distToPlayerSq <= 1.44) {
          mob.facing = this.gs.calculateFacing(mob.x, mob.y, targetPlayer.x, targetPlayer.y);
          // Brief global hit lockout per player so a whole pack can't machine-gun one target
          if (mob.attackCooldown <= 0 && now < (targetPlayer.nextMobHitAt || 0)) {
            mob.attackCooldown = 0.15 + Math.random() * 0.2;
          } else if (mob.attackCooldown <= 0) {
            mob.attackCooldown = 1.2 + Math.random() * 0.5; // jitter desyncs packs
            targetPlayer.nextMobHitAt = now + (mob.isBoss ? 150 : 350);

            this.gs.mobStrikePlayer(mob, targetPlayer, zone);
          }
        } else {
          const distToPlayer = Math.sqrt(distToPlayerSq);
          let effectiveSpeed = mob.hasCommanderBuff ? mob.speed * 1.25 : mob.speed;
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
    if (damageDealt > 0) this.gs.checkSecondWind(targetPlayer, zone);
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
