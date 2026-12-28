// Loot and ground items: handing loot to a hero, loot entry names and items, finding a zone's ground-item map, spawning drops and sweeping expired ones.
// Moved verbatim out of GameServer (Phase C of docs/REFACTOR_PLAN.md): `this` is the server, reached as this.gs;
// GameServer keeps one-line forwarding methods, so no call site changed.
import type { GameServer } from '../gameServer';
import { ITEMS } from '../items';
import { DEFAULT_BAG_SLOTS, ITEM_DESPAWN_MS, ITEM_SWEEP_INTERVAL_MS } from '../config/constants';
import { ItemFactory } from '../entities/item';
import { createGroundItem } from '../entities/world';
import type { Player } from '../entities/types';

export class LootSystem {
  private _lastItemSweep = 0; // time of the last expired-drop sweep
  constructor(private readonly gs: GameServer) {}

  getGroundItemsMap(zone: any, playerOrInstId: any = null) {
    if (zone === 'town') return this.gs.townGroundItems;
    if (this.gs.fields && this.gs.fields.has(zone)) {
      const st = this.gs.getFieldState ? this.gs.getFieldState(zone, playerOrInstId) : this.gs.fields.get(zone);
      return st ? st.groundItems : this.gs.fields.get(zone).groundItems;
    }
    if (zone === 'dungeon') {
      let instId = null;
      if (typeof playerOrInstId === 'string') instId = playerOrInstId;
      else if (playerOrInstId && playerOrInstId.dungeonInstanceId) instId = playerOrInstId.dungeonInstanceId;
      if (!instId) instId = this.gs.ctxInstanceId;
      if (instId && this.gs.dungeonInstances.has(instId)) {
        return this.gs.dungeonInstances.get(instId).groundItems;
      }
    }
    return this.gs.dungeonGroundItems;
  }

  // Add one loot entry ({ type: 'gold', amount } or { itemId, amount, customItemData })
  // to the player's purse / inventory. In live play, obtained loot is sent as a
  // bottom-right `loot_toast` instead of cluttering overhead combat/damage text.
  giveLootToPlayer(player: Player, entry: any, showText = true) {
    const isLive = !!(this.gs as any).tickInterval;
    const playerSocket = isLive && this.gs.io && this.gs.io.sockets && this.gs.io.sockets.sockets
      ? this.gs.io.sockets.sockets.get(player.id)
      : null;
    const text = (label: any, color: any) => {
      if (showText && !isLive) {
        this.gs.emitZone(player.zone, 'floating_text', { x: player.x, y: player.y - 0.6, text: label, color });
      }
    };
    const warnText = (label: any, color: any) => {
      if (showText) {
        this.gs.emitZone(player.zone, 'floating_text', { x: player.x, y: player.y - 0.6, text: label, color });
      }
    };
    const emitToast = (payload: any) => {
      if (showText && playerSocket) playerSocket.emit('loot_toast', payload);
    };

    if (entry.type === 'gold') {
      player.gold += entry.amount;
      text(`+${entry.amount.toLocaleString('en-US')} Gold`, '#facc15');
      emitToast({ kind: 'gold', itemId: 'coin', iconKey: 'coin', name: 'Gold', count: entry.amount, rarity: 'common' });
    } else if (entry.itemId === 'health_potion') {
      const n = entry.amount || 1;
      player.inventory.healthPotions += n;
      text(`+${n} Health Potion`, '#f87171');
      emitToast({ kind: 'item', itemId: 'health_potion', iconKey: 'hp_potion', name: 'Health Potion', count: n, rarity: 'common', isQuickPotion: true });
    } else if (entry.itemId === 'mana_potion') {
      const n = entry.amount || 1;
      player.inventory.manaPotions += n;
      text(`+${n} Mana Potion`, '#60a5fa');
      emitToast({ kind: 'item', itemId: 'mana_potion', iconKey: 'mp_potion', name: 'Mana Potion', count: n, rarity: 'common', isQuickPotion: true });
    } else {
      // Collectible Relic / Equipment / Consumables
      const def = entry.customItemData || ITEMS[entry.itemId];
      if (def) {
        // Smart Auto-Salvage: convert low-rarity gear directly into Gold (never salvages Chase Uniques!)
        const filterCfg = this.gs.playerLootFilterMap && this.gs.playerLootFilterMap.get(player.id);
        if (filterCfg && filterCfg.autoSalvageBelow > 0 && def.type === 'equipment' && !def.uniqueEffect) {
          const rankMap: Record<string, number> = { common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, mythic: 6 };
          const rank = rankMap[String(def.rarity || 'common').toLowerCase()] || 1;
          if (rank <= filterCfg.autoSalvageBelow) {
            const salvageGold = Math.max(10, Math.round((def.level || player.level || 1) * 4 * rank + 8));
            player.gold += salvageGold;
            text(`+${salvageGold}g ♻ Salvaged (${def.name})`, '#fbbf24');
            emitToast({ kind: 'salvage', itemId: def.id, name: def.name, gold: salvageGold, rarity: def.rarity || 'common' });
            return;
          }
        }
        const n = entry.amount || 1;
        let addedItem: any = null;
        const existing = player.inventory.items.find((i: any) => i.id === def.id && !def.custom);
        if (existing && def.type !== 'equipment') {
          existing.count = (existing.count || 1) + n;
          addedItem = existing;
        } else {
          const maxLootCap = player.inventory.maxSlots || DEFAULT_BAG_SLOTS;
          if (player.inventory.items.length >= maxLootCap) {
            warnText('⚠️ Inventory full!', '#ef4444');
            return;
          }
          addedItem = ItemFactory.stack(def, def.type === 'equipment' ? 1 : n);
          player.inventory.items.push(addedItem);
        }
        text(`+${def.name}`, def.uniqueEffect ? '#fef08a' : def.rarity === 'legendary' ? '#f59e0b' : def.rarity === 'epic' ? '#a855f7' : def.rarity === 'rare' ? '#38bdf8' : '#4ade80');
        emitToast({
          kind: 'item',
          itemId: def.id,
          uniqueId: addedItem && addedItem.uniqueId ? addedItem.uniqueId : null,
          name: def.name,
          count: def.type === 'equipment' ? 1 : n,
          rarity: def.rarity || 'common',
          slot: def.slot || null,
          type: def.type || null,
          uniqueEffect: !!def.uniqueEffect
        });
      }
    }
  }

  lootEntryName(entry: any) {
    return ItemFactory.lootEntryName(entry);
  }

  lootEntryToItem(entry: any) {
    return ItemFactory.fromLootEntry(entry);
  }

  spawnGroundItem(zone: any, type: any, itemIdOrName: any, x: any, y: any, amount: any, customItemData: any = null, instanceId: any = null) {
    const id = `item_${this.gs.nextEntityId++}`;
    const itemsMap = this.gs.getGroundItemsMap(zone, instanceId);

    const item = createGroundItem({ id, zone, type, itemIdOrName, x, y, amount, customItemData });

    itemsMap.set(id, item);
    this.gs.emitZone(zone, 'item_dropped', item, instanceId);
  }

  // Remove ground loot older than ITEM_DESPAWN_MS in every zone and instance
  sweepGroundItems() {
    const now = Date.now();
    if (this.gs._lastItemSweep && now - this.gs._lastItemSweep < ITEM_SWEEP_INTERVAL_MS) return;
    this.gs._lastItemSweep = now;
    const sweep = (map: any, zone: string, instanceId: any = null) => {
      for (const [id, item] of map) {
        if (item.expiresAt && item.expiresAt <= now) {
          map.delete(id);
          this.gs.emitZone(zone, 'item_despawned', { itemId: id, x: item.x, y: item.y }, instanceId);
        }
      }
    };
    sweep(this.gs.townGroundItems, 'town');
    for (const [fieldId, field] of this.gs.fields) sweep(field.groundItems, fieldId);
    for (const inst of this.gs.dungeonInstances.values()) sweep(inst.groundItems, 'dungeon', inst.id);
  }
}
