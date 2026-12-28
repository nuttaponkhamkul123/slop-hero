import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { UNIQUE_EFFECTS, rollUniqueEffectForGear, getPlayerUniqueIds } from '../uniqueEffects';
import {
  addBossStagger,
  clearBossState,
  createTownTrainingDummy,
  getBossBreakMult,
  getBossStaggerSnap,
  recordTrainingDummyHit,
  tickBossPhases
} from '../bossStagger';
import { LootSystem } from '../systems/LootSystem';

describe('New ARPG Systems (Uniques, Boss Stagger/Phases, Training Dummy, Auto-Salvage)', () => {
  it('defines all 8 build-defining Chase Uniques and extracts active IDs from equipment', () => {
    const keys = Object.keys(UNIQUE_EFFECTS);
    assert.equal(keys.length, 8);
    const fakePlayer: any = {
      equipment: {
        boots: { id: 'b1', uniqueEffect: UNIQUE_EFFECTS.dodge_frost_nova },
        ring: { id: 'r1', uniqueEffect: UNIQUE_EFFECTS.skill_echo }
      }
    };
    const active = getPlayerUniqueIds(fakePlayer);
    assert.equal(active.has('dodge_frost_nova'), true);
    assert.equal(active.has('skill_echo'), true);
    assert.equal(active.size, 2);

    // Common gear never rolls a unique; Mythic gear rolls cleanly
    assert.equal(rollUniqueEffectForGear({ rarity: 'common', slot: 'boots' }, false), null);
  });

  it('builds Boss Stagger, triggers 1.65x Break Damage, and fires Phase 2 & Phase 3 telegraphs', () => {
    const events: Array<{ ev: string; data: any }> = [];
    const fakeGs: any = {
      emitZone(_z: string, ev: string, data: any) { events.push({ ev, data }); },
      mobStrikePlayer() {}
    };
    const boss: any = { id: 'test_boss_1', name: 'Archlich', level: 10, x: 10, y: 10, hp: 1000, maxHp: 1000, state: 'chase', isBoss: true, frozenTimer: 0 };
    const player: any = { id: 'p1', zone: 'dungeon', x: 12, y: 10, isDead: false };

    clearBossState(boss.id);
    assert.equal(getBossBreakMult(boss), 1.0);

    // Fill stagger bar -> triggers break!
    const snap0 = getBossStaggerSnap(boss)!;
    assert.ok(snap0.maxStagger >= 100);
    addBossStagger(fakeGs, boss, player, snap0.maxStagger);
    assert.equal(getBossBreakMult(boss), 1.65);
    assert.ok(events.some(e => e.ev === 'boss_stagger'));

    // Fresh boss transitions to Phase 2 at <= 65% HP and emits Safe-Zone Ring telegraph
    clearBossState(boss.id);
    events.length = 0;
    boss.hp = 600;
    tickBossPhases(fakeGs, boss, 'dungeon', 0.1, [player], null);
    assert.equal(getBossStaggerSnap(boss)!.bossPhase, 2);
    assert.ok(events.some(e => e.ev === 'boss_telegraph' && e.data.shapes && e.data.shapes[0].shape === 'ring'));

    // Resolve Phase 2 pending action then drop to Phase 3 (<= 30% HP)
    tickBossPhases(fakeGs, boss, 'dungeon', 2.0, [player], null);
    boss.hp = 250;
    tickBossPhases(fakeGs, boss, 'dungeon', 0.1, [player], null);
    assert.equal(getBossStaggerSnap(boss)!.bossPhase, 3);
    clearBossState(boss.id);
  });

  it('tracks live DPS & Peak Hit on the immortal Town Training Dummy', () => {
    const dummy = createTownTrainingDummy();
    assert.equal((dummy as any).isTrainingDummy, true);
    assert.equal(dummy.hp, 999999);
    recordTrainingDummyHit(dummy, 450);
    recordTrainingDummyHit(dummy, 920);
    assert.equal(dummy.hp, 999999);
    assert.match(dummy.name, /DPS/);
    assert.match(dummy.name, /Peak 920/);
  });

  it('auto-salvages low-rarity gear into Gold while protecting Chase Uniques', () => {
    const filterMap = new Map<string, { autoSalvageBelow: number }>();
    filterMap.set('p1', { autoSalvageBelow: 2 }); // Uncommon & below
    const fakeGs: any = {
      playerLootFilterMap: filterMap,
      emitZone() {}
    };
    const loot = new LootSystem(fakeGs);
    const player: any = { id: 'p1', zone: 'field_1', x: 5, y: 5, level: 10, gold: 0, inventory: { items: [], maxSlots: 30, healthPotions: 0, manaPotions: 0 } };

    // Uncommon plain sword -> auto-salvaged into gold, bag stays empty!
    loot.giveLootToPlayer(player, {
      itemId: 'test_sword',
      amount: 1,
      customItemData: { id: 'test_sword', name: 'Rusty Blade', type: 'equipment', rarity: 'uncommon', level: 10, custom: true }
    }, false);
    assert.equal(player.inventory.items.length, 0);
    assert.ok(player.gold > 0);

    // Uncommon item WITH a Chase Unique -> NEVER auto-salvaged!
    loot.giveLootToPlayer(player, {
      itemId: 'test_unique',
      amount: 1,
      customItemData: { id: 'test_unique', name: 'Echo Ring', type: 'equipment', rarity: 'uncommon', level: 10, custom: true, uniqueEffect: UNIQUE_EFFECTS.skill_echo }
    }, false);
    assert.equal(player.inventory.items.length, 1);
  });
});
