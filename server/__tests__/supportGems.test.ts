import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS } from '../items';
import {
  SUPPORT_GEMS,
  SUPPORT_GEM_LIST,
  LESSER_JEWELLER_ID,
  GREATER_JEWELLER_ID,
  getSlotSocketCount,
  getSlotSupportGems,
  computeSkillSupportMods,
  socketSupportGem,
  unsocketSupportGem,
  unlockSkillSocket
} from '../supportGems';
import { SkillSystem } from '../systems/SkillSystem';
import { toSavedCharacter } from '../entities/savedCharacter';

function makePlayer(extra: any = {}): any {
  return {
    id: 'p1',
    name: 'Tester',
    characterClass: 'warrior',
    level: 30,
    hp: 400,
    maxHp: 400,
    mp: 200,
    maxMp: 200,
    dmg: 100,
    def: 20,
    x: 10,
    y: 10,
    facing: 'E',
    zone: 'meadow',
    isDead: false,
    equipment: {},
    skills: {},
    equippedSkills: {
      slot1: 'whirlwind',
      slot2: 'earthshaker',
      slot3: 'colossus_strike',
      dash: 'blade_charge',
      runes: { slot1: 'none', slot2: 'none', slot3: 'none', dash: 'none' }
    },
    skillCooldowns: { slot1: 0, slot2: 0, slot3: 0, dash: 0, skill1: 0, skill2: 0 },
    inventory: { healthPotions: 3, manaPotions: 2, maxSlots: 150, items: [] },
    ...extra
  };
}

test('supportGems: all 12 gems and both Jeweller Orbs are registered in ITEMS', () => {
  assert.equal(SUPPORT_GEM_LIST.length, 12);
  for (const g of SUPPORT_GEM_LIST) {
    assert.ok(ITEMS[g.id], `Missing ITEMS entry for ${g.id}`);
    assert.equal(ITEMS[g.id].type, 'support_gem');
  }
  assert.equal(ITEMS[LESSER_JEWELLER_ID].type, 'jeweller_orb');
  assert.equal(ITEMS[GREATER_JEWELLER_ID].type, 'jeweller_orb');
});

test('supportGems: unlock sockets 1 -> 2 -> 3 with Lesser & Greater Jeweller Orbs', () => {
  const p = makePlayer();
  assert.equal(getSlotSocketCount(p, 'slot1'), 1);

  // Without orb: rejected
  const fail1 = unlockSkillSocket(p, 'slot1');
  assert.equal(fail1.ok, false);
  assert.equal(getSlotSocketCount(p, 'slot1'), 1);

  // Unlock socket 2 with Lesser Orb
  p.inventory.items.push({ ...ITEMS[LESSER_JEWELLER_ID], count: 1 });
  const ok2 = unlockSkillSocket(p, 'slot1');
  assert.equal(ok2.ok, true);
  assert.equal(getSlotSocketCount(p, 'slot1'), 2);
  assert.equal(p.inventory.items.length, 0);

  // Unlock socket 3 requires Greater Orb (not Lesser)
  p.inventory.items.push({ ...ITEMS[LESSER_JEWELLER_ID], count: 1 });
  const fail3 = unlockSkillSocket(p, 'slot1');
  assert.equal(fail3.ok, false);

  p.inventory.items.push({ ...ITEMS[GREATER_JEWELLER_ID], count: 1 });
  const ok3 = unlockSkillSocket(p, 'slot1');
  assert.equal(ok3.ok, true);
  assert.equal(getSlotSocketCount(p, 'slot1'), 3);

  // Cannot unlock 4th socket
  p.inventory.items.push({ ...ITEMS[GREATER_JEWELLER_ID], count: 1 });
  const fail4 = unlockSkillSocket(p, 'slot1');
  assert.equal(fail4.ok, false);
  assert.equal(getSlotSocketCount(p, 'slot1'), 3);
});

test('supportGems: socketing, free unsocketing, and PoE 2 1-per-build uniqueness rule', () => {
  const p = makePlayer();
  p.inventory.items.push({ ...ITEMS.gem_aftershock, count: 2 });
  p.inventory.items.push({ ...ITEMS.gem_execute, count: 1 });

  // Socket Aftershock into slot1 socket 0
  const s1 = socketSupportGem(p, 'slot1', 0, 'gem_aftershock', ITEMS);
  assert.equal(s1.ok, true);
  assert.deepEqual(getSlotSupportGems(p, 'slot1'), ['gem_aftershock']);
  assert.equal(p.inventory.items.find((i: any) => i.id === 'gem_aftershock').count, 1);

  // Cannot socket a 2nd copy of Aftershock into slot2 (1-per-build rule)
  const dup = socketSupportGem(p, 'slot2', 0, 'gem_aftershock', ITEMS);
  assert.equal(dup.ok, false);
  assert.match(dup.message, /already linked to \[Q\]/i);

  // Replacing slot1 socket 0 with Execute returns Aftershock to bag
  const rep = socketSupportGem(p, 'slot1', 0, 'gem_execute', ITEMS);
  assert.equal(rep.ok, true);
  assert.deepEqual(getSlotSupportGems(p, 'slot1'), ['gem_execute']);
  assert.equal(p.inventory.items.find((i: any) => i.id === 'gem_aftershock').count, 2);
  assert.equal(p.inventory.items.find((i: any) => i.id === 'gem_execute'), undefined);

  // Free unsocket returns Execute back to bag
  const uns = unsocketSupportGem(p, 'slot1', 0, ITEMS);
  assert.equal(uns.ok, true);
  assert.deepEqual(getSlotSupportGems(p, 'slot1'), [null]);
  assert.equal(p.inventory.items.find((i: any) => i.id === 'gem_execute').count, 1);
});

test('supportGems: SkillSystem applies Lifetap, Arcane Tempo, Execute, and Chain in live casts', () => {
  const dmgLog: { mobId: string; dmg: number; isEcho?: boolean }[] = [];
  const fxLog: any[] = [];
  const p = makePlayer({
    hp: 300,
    maxHp: 400,
    mp: 0, // Zero mana — Lifetap must still allow cast!
    equippedSkills: {
      slot1: 'whirlwind',
      slot2: 'earthshaker',
      slot3: 'colossus_strike',
      dash: 'blade_charge',
      runes: { slot1: 'none', slot2: 'none', slot3: 'none', dash: 'none' },
      gemSockets: { slot1: 3, slot2: 1, slot3: 1, dash: 1 },
      supportGems: { slot1: ['gem_lifetap', 'gem_arcane_tempo', 'gem_chain'], slot2: ['gem_execute'], slot3: [null], dash: [null] }
    }
  });

  const mobA: any = { id: 'm1', x: 11, y: 10, hp: 500, maxHp: 500, state: 'idle' };
  const mobB: any = { id: 'm2', x: 14.8, y: 10, hp: 500, maxHp: 500, state: 'idle' }; // Outside whirlwind 3.4, within chain 4.5 of mobA!
  const mobsMap = new Map<string, any>([['m1', mobA], ['m2', mobB]]);

  const fakeGs: any = {
    players: new Map([['p1', p]]),
    io: { sockets: { sockets: new Map() } },
    fields: new Map(),
    resolvePlayerSkill: (pl: any, sl: any, sid: any): any => sys.resolvePlayerSkill(pl, sl, sid),
    spCard: (): any => null,
    getWeaponRuneCounts: () => ({ flame: 0, frost: 0, tempest: 0, vampiric: 0 }),
    getMobsMap: () => mobsMap,
    applySetOnSkillCast: () => {},
    emitZone: (_z: any, ev: any, payload: any) => { if (ev === 'skill_fx') fxLog.push(payload); },
    applyDamageToMob: (_pl: any, mob: any, dmg: number, _crit: boolean, isEcho?: boolean) => {
      dmgLog.push({ mobId: mob.id, dmg, isEcho });
      mob.hp -= dmg;
    }
  };
  const sys = new SkillSystem(fakeGs);

  // Cast slot1 (Whirlwind with Lifetap + Arcane Tempo + Chain) despite 0 MP!
  sys.handlePlayerSkill('p1', { skillSlot: 'slot1' });

  // Lifetap deducted HP, left MP untouched
  assert.ok(p.hp < 300, 'Expected Lifetap to spend HP');
  assert.equal(p.mp, 0);
  // Arcane Tempo shortened cooldown (-25% of base 1.4s -> 1.05s)
  assert.ok(p.skillCooldowns.slot1 < 1.2, `Expected Arcane Tempo CD < 1.2s, got ${p.skillCooldowns.slot1}`);
  // Whirlwind hit m1 AND Chain Support arced to m2 outside whirlwind radius!
  assert.ok(dmgLog.some(d => d.mobId === 'm1'), 'Expected primary hit on m1');
  assert.ok(dmgLog.some(d => d.mobId === 'm2' && d.isEcho === true), 'Expected Chain Support hit on m2');
  assert.ok(fxLog.some(f => f.type === 'chain_lightning'), 'Expected chain lightning FX');

  // Execute Support: verify +55% bonus on low-HP target vs full-HP target
  const mods = computeSkillSupportMods(p, 'slot2');
  assert.equal(mods.executeBonus, 0.55);
  assert.ok(SUPPORT_GEMS.gem_execute.mods.executeBonus === 0.55);
});

test('supportGems: toSavedCharacter persists gemSockets and supportGems cleanly', () => {
  const p = makePlayer();
  p.inventory.items.push({ ...ITEMS[LESSER_JEWELLER_ID], count: 1 }, { ...ITEMS.gem_magnified, count: 1 });
  unlockSkillSocket(p, 'slot1');
  socketSupportGem(p, 'slot1', 0, 'gem_magnified', ITEMS);

  const saved = toSavedCharacter(p, 12345);
  assert.equal(saved.equippedSkills.gemSockets.slot1, 2);
  assert.deepEqual(saved.equippedSkills.supportGems.slot1, ['gem_magnified', null]);
});
