// Main Game Controller for Aetheria Online MMORPG with Procedural Dungeons & Merchant Shop
document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('gameCanvas');
  const renderer = new IsometricRenderer(canvas);
  // First-person billboard view (firstPerson.js), toggled with its key binding
  let fpView = null;
  try {
    if (window.FirstPersonView) fpView = new FirstPersonView(canvas, renderer);
  } catch (err) {
    console.warn('First-person view unavailable:', err);
  }
  // Camera zoom range for the wheel / pinch; heroes enter at the closest zoom
  const MIN_ZOOM = 0.65;
  // Potato can not zoom out as far: a wide view draws ~2x the monsters, props and ground
  const POTATO_MIN_ZOOM = 0.9;
  const minZoom = () => (renderer && renderer.potatoMode ? POTATO_MIN_ZOOM : MIN_ZOOM);
  const MAX_ZOOM = 3.0;
  renderer.camera.zoom = MAX_ZOOM;
  const socket = io();
  if (window.Crafting) window.Crafting.init(socket, () => localPlayer);

  let localPlayerId = null;
  let localPlayer = null;
  let shopItemsCatalog = [];
  let passiveTreeData = null; // the shared passive tree (server/talents.ts CLIENT_TREE)

  let gameState = {
    map: null,
    players: [],
    mobs: [],
    groundItems: [],
    chests: []
  };

  // Eternal Rift HUD, build bar and James's forge (rift.js)
  window.RiftUI.init({
    socket, renderer, canvas,
    getPlayer: () => localPlayer,
    getPlayerId: () => localPlayerId,
    getState: () => gameState
  });

  let selectedTargetId = null;
  let selectedTargetType = null;
  let lastFrameTime = performance.now();

  let skill1CooldownTimer = 0;
  let skill1CooldownMax = 1.4;
  let skill2CooldownTimer = 0;
  let skill2CooldownMax = 1.8;
  let skill3CooldownTimer = 0;
  let skill3CooldownMax = 3.6;
  let dashCooldownTimer = 0;
  let dashCooldownMax = 1.2;
  let weaponCooldownTimer = 0;
  let weaponCooldownMax = 2.4;
  let weaponAbilities = {};   // right-click weapon abilities, by ability id
  let skillCooldownTimer = 0;
  let skillCooldownMax = 1.4;
  let lastBasicAttackTime = 0;

  // Calculate 8-directional facing vector between two isometric world coordinates
  function calculateFacingFromTo(fromX, fromY, toX, toY) {
    const dx = toX - fromX;
    const dy = toY - fromY;
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return 'S';

    const screenDx = dx - dy;
    const screenDy = (dx + dy) * 0.5;
    const angle = Math.atan2(screenDy, screenDx);
    const deg = (angle * 180) / Math.PI;

    if (deg >= -22.5 && deg < 22.5) return 'E';
    if (deg >= 22.5 && deg < 67.5) return 'SE';
    if (deg >= 67.5 && deg < 112.5) return 'S';
    if (deg >= 112.5 && deg < 157.5) return 'SW';
    if (deg >= 157.5 || deg < -157.5) return 'W';
    if (deg >= -157.5 && deg < -112.5) return 'NW';
    if (deg >= -112.5 && deg < -67.5) return 'N';
    if (deg >= -67.5 && deg < -22.5) return 'NE';

    return 'S';
  }

  let allSkillsCatalog = {};
  let skillRunesCatalog = {};
  let supportGemsCatalog = null;
  let activeSupportPicker = null; // { slot, socketIndex } | null
  let selectedLoadoutSlot = 'slot1';
  let activeSkillsModalTab = 'talents'; // Default to passive talents tree

  const activeKeys = { w: false, a: false, s: false, d: false };

  // Auth & Character Modal DOM Elements
  const authModal = document.getElementById('authModal') || document.getElementById('joinModal');
  const tabAuthLogin = document.getElementById('tabAuthLogin');
  const tabAuthRegister = document.getElementById('tabAuthRegister');
  const authAlertBanner = document.getElementById('authAlertBanner');

  // Login View
  const viewAuthLogin = document.getElementById('viewAuthLogin');
  const loginUsername = document.getElementById('loginUsername');
  const loginPassword = document.getElementById('loginPassword');
  const btnSubmitLogin = document.getElementById('btnSubmitLogin');

  // Character Select View
  const viewCharSelect = document.getElementById('viewCharSelect');
  const btnEnterWorld = document.getElementById('btnEnterWorld');
  const btnLogoutSwitch = document.getElementById('btnLogoutSwitch');

  // Register View
  const viewAuthRegister = document.getElementById('viewAuthRegister');
  const regStepAccount = document.getElementById('regStepAccount');
  const regStepClass = document.getElementById('regStepClass');
  const regUsername = document.getElementById('regUsername');
  const regPassword = document.getElementById('regPassword');
  const regConfirmPassword = document.getElementById('regConfirmPassword');
  const regHeroName = document.getElementById('regHeroName');
  const btnRegToClassStep = document.getElementById('btnRegToClassStep');
  const btnRegBackToAccount = document.getElementById('btnRegBackToAccount');
  const btnSubmitRegister = document.getElementById('btnSubmitRegister');

  // Backward compatibility aliases
  const joinModal = authModal;
  const btnJoinGame = btnEnterWorld;
  const inputHeroName = regHeroName;
  const classCards = document.querySelectorAll('.class-card');
  const previewClassName = document.getElementById('previewClassName');
  const previewClassRole = document.getElementById('previewClassRole');
  const previewClassLore = document.getElementById('previewClassLore');
  const previewClassStats = document.getElementById('previewClassStats');
  const classPreviewCanvas = document.getElementById('classPreviewCanvas');

  const hudPlayerName = document.getElementById('hudPlayerName');
  const hudPlayerClass = document.getElementById('hudPlayerClass');
  const playerAvatarIcon = document.getElementById('playerAvatarIcon');
  const playerLevelBadge = document.getElementById('playerLevelBadge');
  const hudHpFill = document.getElementById('hudHpFill');
  const hudHpText = document.getElementById('hudHpText');
  const hudHpTrail = document.getElementById('hudHpTrail');
  const hudHpAbsorb = document.getElementById('hudHpAbsorb');
  const hudEsFill = document.getElementById('hudEsFill');
  const targetHpTrail = document.getElementById('targetHpTrail');
  const hudMpFill = document.getElementById('hudMpFill');
  const hudMpText = document.getElementById('hudMpText');
  const hudExpFill = document.getElementById('hudExpFill');
  const onlineCountText = document.getElementById('onlineCountText');
  const goldCountText = document.getElementById('goldCountText');

  const zoneBadge = document.getElementById('zoneBadge');
  const zoneIcon = document.getElementById('zoneIcon');
  const zoneText = document.getElementById('zoneText');

  const targetHud = document.getElementById('targetHud');
  const targetName = document.getElementById('targetName');
  const targetHpFill = document.getElementById('targetHpFill');
  const targetIcon = document.getElementById('targetIcon');

  const slotTownPortal = document.getElementById('slotTownPortal');
  const portalCastBar = document.getElementById('portalCastBar');
  const portalCastFill = document.getElementById('portalCastFill');
  const slotTarget = document.getElementById('slotTarget');
  const slotAttack = document.getElementById('slotAttack');

  const slotSkill1 = document.getElementById('slotSkill1') || document.getElementById('slotSkill');
  const slotSkill1Icon = document.getElementById('slotSkill1Icon') || document.getElementById('slotSkillIcon');
  const cdOverlaySkill1 = document.getElementById('cdOverlaySkill1') || document.getElementById('cdOverlaySkill');

  const slotSkill2 = document.getElementById('slotSkill2');
  const slotSkill2Icon = document.getElementById('slotSkill2Icon');
  const cdOverlaySkill2 = document.getElementById('cdOverlaySkill2');

  const slotSkill3 = document.getElementById('slotSkill3');
  const slotSkill3Icon = document.getElementById('slotSkill3Icon');
  const cdOverlaySkill3 = document.getElementById('cdOverlaySkill3');

  const slotDash = document.getElementById('slotDash');
  const slotDashIcon = document.getElementById('slotDashIcon');
  const cdOverlayDash = document.getElementById('cdOverlayDash');
  const slotWeapon = document.getElementById('slotWeapon');
  const slotWeaponIcon = document.getElementById('slotWeaponIcon');
  const cdOverlayWeapon = document.getElementById('cdOverlayWeapon');
  const slotUlt = document.getElementById('slotUlt');
  const slotUltIcon = document.getElementById('slotUltIcon');
  const cdOverlayUlt = document.getElementById('cdOverlayUlt');
  const slotUltCharge = document.getElementById('slotUltCharge');

  // Alias for backward compatibility
  const slotSkill = slotSkill1;
  const slotSkillIcon = slotSkill1Icon;
  const cdOverlaySkill = cdOverlaySkill1;

  // 📱 Mobile HUD & Touch Control Elements
  const mobileControlsOverlay = document.getElementById('mobileControlsOverlay');
  const mobileJoystickZone = document.getElementById('mobileJoystickZone');
  const mobileJoystickBase = document.getElementById('mobileJoystickBase');
  const mobileJoystickKnob = document.getElementById('mobileJoystickKnob');
  const mobileActionCluster = document.getElementById('mobileActionCluster');
  const mobileBtnInteract = document.getElementById('mobileBtnInteract');
  const mobileInteractIcon = document.getElementById('mobileInteractIcon');
  const mobileInteractText = document.getElementById('mobileInteractText');
  const mobileBtnTarget = document.getElementById('mobileBtnTarget');
  const mobileBtnHp = document.getElementById('mobileBtnHp');
  const mobileBadgeHp = document.getElementById('mobileBadgeHp');
  const mobileBtnMp = document.getElementById('mobileBtnMp');
  const mobileBadgeMp = document.getElementById('mobileBadgeMp');
  const mobileBtnDash = document.getElementById('mobileBtnDash');
  const mobileDashIcon = document.getElementById('mobileDashIcon');
  const mobileCdDash = document.getElementById('mobileCdDash');
  const mobileBtnSkill1 = document.getElementById('mobileBtnSkill1');
  const mobileSkill1Icon = document.getElementById('mobileSkill1Icon');
  const mobileCdSkill1 = document.getElementById('mobileCdSkill1');
  const mobileBtnSkill2 = document.getElementById('mobileBtnSkill2');
  const mobileSkill2Icon = document.getElementById('mobileSkill2Icon');
  const mobileCdSkill2 = document.getElementById('mobileCdSkill2');
  const mobileBtnSkill3 = document.getElementById('mobileBtnSkill3');
  const mobileSkill3Icon = document.getElementById('mobileSkill3Icon');
  const mobileCdSkill3 = document.getElementById('mobileCdSkill3');
  const mobileBtnAttack = document.getElementById('mobileBtnAttack');
  const mobileAttackIcon = document.getElementById('mobileAttackIcon');
  const mobileCdAttack = document.getElementById('mobileCdAttack');

  const btnMobileMenuToggle = document.getElementById('btnMobileMenuToggle');
  const mobileMenuDrawer = document.getElementById('mobileMenuDrawer');
  const btnChatToggle = document.getElementById('btnChatToggle');
  const mBtnOpenSkillTree = document.getElementById('mBtnOpenSkillTree');
  const mBtnOpenShop = document.getElementById('mBtnOpenShop');
  const mBtnOpenStats = document.getElementById('mBtnOpenStats');
  const mBtnOpenInventory = document.getElementById('mBtnOpenInventory');
  const mBtnOpenHelp = document.getElementById('mBtnOpenHelp');

  const chatMessages = document.getElementById('chatMessages');
  const chatInput = document.getElementById('chatInput');

  const statsModal = document.getElementById('statsModal');
  const inventoryModal = document.getElementById('inventoryModal');
  const helpModal = document.getElementById('helpModal');
  const shopModal = document.getElementById('shopModal');
  const reforgeModal = document.getElementById('reforgeModal');
  const deathScreen = document.getElementById('deathScreen') || document.getElementById('death-screen');

  // Personal Chest Elements
  const personalChestModal = document.getElementById('personalChestModal');
  const btnCloseChest = document.getElementById('btnCloseChest');
  const chestVaultGrid = document.getElementById('chestVaultGrid');
  const chestBagGrid = document.getElementById('chestBagGrid');
  const chestCapacityText = document.getElementById('chestCapacityText');
  const chestBagCapacityText = document.getElementById('chestBagCapacityText');
  const btnChestDepositAll = document.getElementById('btnChestDepositAll');

  // Shop Elements
  const btnOpenShop = document.getElementById('btnOpenShop');
  const btnCloseShop = document.getElementById('btnCloseShop');
  const tabShopBuy = document.getElementById('tabShopBuy');
  const tabShopSell = document.getElementById('tabShopSell');
  const shopBuyList = document.getElementById('shopBuyList');
  const shopSellList = document.getElementById('shopSellList');
  const shopPlayerGold = document.getElementById('shopPlayerGold');

  // Reforge Blacksmith Elements
  const btnOpenReforge = document.getElementById('btnOpenReforge');
  const btnCloseReforge = document.getElementById('btnCloseReforge');
  const tabReforgeEquipped = document.getElementById('tabReforgeEquipped');
  const tabReforgeBag = document.getElementById('tabReforgeBag');
  const reforgeItemsList = document.getElementById('reforgeItemsList');
  const reforgeEmptyPrompt = document.getElementById('reforgeEmptyPrompt');
  const reforgeActiveView = document.getElementById('reforgeActiveView');
  const rfItemIcon = document.getElementById('rfItemIcon');
  const rfItemName = document.getElementById('rfItemName');
  const rfLevelBadge = document.getElementById('rfLevelBadge');
  const rfStatPreview = document.getElementById('rfStatPreview');
  const rfChanceVal = document.getElementById('rfChanceVal');
  const rfRiskTag = document.getElementById('rfRiskTag');
  const rfCostVal = document.getElementById('rfCostVal');
  const btnHammerItem = document.getElementById('btnHammerItem');

  // Class Skill Tree & Custom Spellbook Modal Elements
  const skillTreeModal = document.getElementById('skillTreeModal');
  const btnOpenSkillTree = document.getElementById('btnOpenSkillTree');
  const btnCloseSkillTree = document.getElementById('btnCloseSkillTree');
  const stClassName = document.getElementById('stClassName');
  const stAvailablePoints = document.getElementById('stAvailablePoints');
  const skillTreeGrid = document.getElementById('skillTreeGrid');
  const btnResetTalents = document.getElementById('btnResetTalents');
  const tabNavLoadout = document.getElementById('tabNavLoadout');
  const tabNavTalents = document.getElementById('tabNavTalents');
  const tabContentLoadout = document.getElementById('tabContentLoadout');
  const tabContentTalents = document.getElementById('tabContentTalents');
  const loadoutSlotsRow = document.getElementById('loadoutSlotsRow');
  const runesSelectorRow = document.getElementById('runesSelectorRow');
  const skillsCatalogGrid = document.getElementById('skillsCatalogGrid');
  const spBannerWrapper = document.getElementById('spBannerWrapper');

  let reforgeTab = 'equipped'; // 'equipped' or 'bag'
  let selectedReforgeTarget = null; // { target, slot, itemIndex, item }

  // Dungeon Expedition Portal Modal Elements
  const dungeonPortalModal = document.getElementById('dungeonPortalModal');
  const btnCloseDungeonPortal = document.getElementById('btnCloseDungeonPortal');
  const btnConfirmEnterDungeon = document.getElementById('btnConfirmEnterDungeon');
  const floorCards = document.querySelectorAll('.floor-node');
  const diffCards = document.querySelectorAll('.diff-card');

  let selectedDungeonFloor = 1;
  let selectedDungeonDifficulty = 'normal';

  const floorLevelReqs = {
    1: 1, 2: 16, 3: 31, 4: 46, 5: 61, 6: 76, 7: 91, 8: 106, 9: 121, 10: 136
  };

  // Potential rewards preview per dungeon floor (B1 - B10)
  const FLOOR_LOOT_PREVIEWS = {
    1: [
      { id: 'gold', name: 'Gold Coins (150-300)', count: 300, type: 'gold', rarity: 'common' },
      { id: 'health_potion', name: 'Health Potion', count: 3, type: 'consumable', rarity: 'common', desc: 'Restores 50 HP.' },
      { id: 'mana_potion', name: 'Mana Potion', count: 2, type: 'consumable', rarity: 'common', desc: 'Restores 50 MP.' },
      { id: 'ancient_ruby', name: 'Ancient Ruby', count: 1, type: 'treasure', rarity: 'rare', sellPrice: 80, desc: 'A gleaming red gem from the crypt. Sells for gold.' },
      { id: 'iron_blade', name: "Sentry's Iron Blade", count: 1, type: 'equipment', slot: 'weapon', rarity: 'rare', bonusDmg: 8, element: 'dark', desc: 'Weapon recovered from the Tomb Sentry.' }
    ],
    2: [
      { id: 'gold', name: 'Gold Coins (300-600)', count: 600, type: 'gold', rarity: 'common' },
      { id: 'greater_health_potion', name: 'Greater Health Potion', count: 2, type: 'consumable', rarity: 'rare', desc: 'Restores 150 HP.' },
      { id: 'cursed_chalice', name: 'Cursed Chalice', count: 1, type: 'treasure', rarity: 'epic', sellPrice: 200, desc: 'An ancient chalice dripping with dark magic. Sells for gold.' },
      { id: 'ancient_ruby', name: 'Ancient Ruby', count: 2, type: 'treasure', rarity: 'rare', sellPrice: 80, desc: 'Valuable gemstone.' },
      { id: 'leather_tunic', name: "Drowned Mariner's Garb", count: 1, type: 'equipment', slot: 'armor', rarity: 'rare', bonusDef: 12, bonusHp: 30, element: 'ice' }
    ],
    3: [
      { id: 'gold', name: 'Gold Coins (600-1200)', count: 1200, type: 'gold', rarity: 'common' },
      { id: 'elixir_of_fury', name: 'Elixir of Fury', count: 1, type: 'consumable', rarity: 'rare', desc: 'Temp boost to ATK & Attack Speed.' },
      { id: 'shadow_essence', name: 'Shadow Essence', count: 1, type: 'treasure', rarity: 'epic', sellPrice: 350, desc: 'Swirling dark vapor trapped in a crystal.' },
      { id: 'cursed_chalice', name: 'Cursed Chalice', count: 2, type: 'treasure', rarity: 'epic', sellPrice: 200, desc: 'Valuable relic.' },
      { id: 'sweeping_claymore', name: 'Obsidian Greatsword', count: 1, type: 'equipment', slot: 'weapon', rarity: 'epic', bonusDmg: 28, bonusSwipe: 20, element: 'fire' }
    ],
    4: [
      { id: 'gold', name: 'Gold Coins (1200-2200)', count: 2200, type: 'gold', rarity: 'common' },
      { id: 'revival_stone', name: 'Revival Stone', count: 1, type: 'consumable', rarity: 'rare', desc: 'Auto-revives upon death with 50% HP.' },
      { id: 'dragon_scale', name: 'Frost Drake Scale', count: 1, type: 'treasure', rarity: 'legendary', sellPrice: 600, desc: 'Glistening cryo-hardened dragon scale.' },
      { id: 'shadow_essence', name: 'Shadow Essence', count: 2, type: 'treasure', rarity: 'epic', sellPrice: 350, desc: 'Rare essence.' },
      { id: 'plate_cuirass', name: 'Glacial Permafrost Plate', count: 1, type: 'equipment', slot: 'armor', rarity: 'epic', bonusDef: 34, bonusHp: 120, element: 'ice' }
    ],
    5: [
      { id: 'gold', name: 'Gold Coins (2000-3800)', count: 3800, type: 'gold', rarity: 'common' },
      { id: 'elixir_of_iron', name: 'Elixir of Iron', count: 2, type: 'consumable', rarity: 'rare', desc: 'Temp boost to DEF & Max HP.' },
      { id: 'golden_idol', name: 'Golden Idol of Thok', count: 1, type: 'treasure', rarity: 'legendary', sellPrice: 850, desc: 'Pure solid gold relic. Very high value.' },
      { id: 'dragon_scale', name: 'Dragon Scale', count: 1, type: 'treasure', rarity: 'legendary', sellPrice: 600, desc: 'Ancient scale.' },
      { id: 'wind_rapier', name: 'Toxic Blight-Piercer', count: 1, type: 'equipment', slot: 'weapon', rarity: 'legendary', bonusDmg: 45, bonusAttackSpeed: 0.25, element: 'earth' }
    ],
    6: [
      { id: 'gold', name: 'Gold Coins (3500-6000)', count: 6000, type: 'gold', rarity: 'common' },
      { id: 'revival_stone', name: 'Revival Stone', count: 2, type: 'consumable', rarity: 'rare', desc: 'Revival on fatal hit.' },
      { id: 'golden_idol', name: 'Golden Idol', count: 2, type: 'treasure', rarity: 'legendary', sellPrice: 850, desc: 'Pure gold idol.' },
      { id: 'shadow_essence', name: 'Infernal Shadow Essence', count: 3, type: 'treasure', rarity: 'epic', sellPrice: 350, desc: 'Dense dark essence.' },
      { id: 'excalibur', name: 'Hellfire Sunderer', count: 1, type: 'equipment', slot: 'weapon', rarity: 'legendary', bonusDmg: 68, bonusSwipe: 25, element: 'fire' }
    ],
    7: [
      { id: 'gold', name: 'Gold Coins (5500-9000)', count: 9000, type: 'gold', rarity: 'common' },
      { id: 'elixir_of_fury', name: 'Celestial Elixir', count: 2, type: 'consumable', rarity: 'rare', desc: 'Ultimate combat stimulant.' },
      { id: 'dragon_scale', name: 'Astral Dragon Scale', count: 2, type: 'treasure', rarity: 'legendary', sellPrice: 600, desc: 'Shimmers with starlight.' },
      { id: 'golden_idol', name: 'Golden Idol', count: 2, type: 'treasure', rarity: 'legendary', sellPrice: 850, desc: 'Treasured antiquity.' },
      { id: 'archmage_staff', name: 'Singularity Void-Scepter', count: 1, type: 'equipment', slot: 'weapon', rarity: 'legendary', bonusDmg: 85, bonusMp: 180, element: 'holy' }
    ],
    8: [
      { id: 'gold', name: 'Gold Coins (8000-13000)', count: 13000, type: 'gold', rarity: 'common' },
      { id: 'revival_stone', name: 'Revival Stone', count: 2, type: 'consumable', rarity: 'rare', desc: 'Dungeon survival talisman.' },
      { id: 'dragon_scale', name: 'Deathlord Dragon Scale', count: 3, type: 'treasure', rarity: 'legendary', sellPrice: 600, desc: 'Dark-infused scale.' },
      { id: 'golden_idol', name: 'Golden Idol', count: 3, type: 'treasure', rarity: 'legendary', sellPrice: 850, desc: 'Royal gold statue.' },
      { id: 'plate_cuirass', name: 'Dread Citadel Netherplate', count: 1, type: 'equipment', slot: 'armor', rarity: 'mythic', bonusDef: 85, bonusHp: 350, element: 'dark' }
    ],
    9: [
      { id: 'gold', name: 'Gold Coins (11000-18000)', count: 18000, type: 'gold', rarity: 'common' },
      { id: 'dragon_scale', name: 'Imperator Drake Scale', count: 4, type: 'treasure', rarity: 'legendary', sellPrice: 600, desc: 'Pristine dragon crest.' },
      { id: 'golden_idol', name: 'Golden Idol', count: 3, type: 'treasure', rarity: 'legendary', sellPrice: 850, desc: 'Sacred hoard.' },
      { id: 'excalibur', name: "Wyrmfang Emperor's Blade", count: 1, type: 'equipment', slot: 'weapon', rarity: 'mythic', bonusDmg: 120, bonusAttackSpeed: 0.35, element: 'fire' },
      { id: 'winged_boots', name: 'Drake-Wing Greaves', count: 1, type: 'equipment', slot: 'boots', rarity: 'legendary', bonusDef: 40, bonusSpeed: 1.2 }
    ],
    10: [
      { id: 'gold', name: 'Gold Coins (18000-30000)', count: 30000, type: 'gold', rarity: 'common' },
      { id: 'dragon_scale', name: 'Primordial Chaos Scale', count: 5, type: 'treasure', rarity: 'mythic', sellPrice: 1500, desc: 'Cosmic scale of the Primordial Titan.' },
      { id: 'golden_idol', name: 'Oblivion Golden Relic', count: 5, type: 'treasure', rarity: 'mythic', sellPrice: 2000, desc: 'Mythic relic from beyond reality.' },
      { id: 'excalibur', name: 'Titan World-Cleaver', count: 1, type: 'equipment', slot: 'weapon', rarity: 'mythic', bonusDmg: 160, bonusSwipe: 40, bonusAttackSpeed: 0.4, element: 'dark' },
      { id: 'plate_cuirass', name: 'Chaos Titan Carapace', count: 1, type: 'equipment', slot: 'armor', rarity: 'mythic', bonusDef: 130, bonusHp: 600, bonusSpeed: 0.8 }
    ]
  };

  // Helper: Normalize raw loot strings/objects into inventory-compatible item objects
  function normalizeLootItem(it) {
    if (!it) return null;
    if (typeof it === 'object') {
      const copy = { ...it };
      if (!copy.name && copy.itemId) copy.name = copy.itemId.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
      if (copy.amount && !copy.count) copy.count = copy.amount;
      return copy;
    }
    const str = String(it);
    if (str.toLowerCase().includes('gold')) {
      const num = parseInt(str.replace(/[^\d]/g, ''), 10) || 1;
      return { id: 'gold', name: str, count: num, type: 'gold', rarity: 'common' };
    }
    return { id: 'item', name: str, count: 1, rarity: 'common', type: 'misc' };
  }

  // Merge identical stackable loot (potions, materials, treasures...) into one slot with a summed
  // count, like the bag does. Gear and SP cards stay one slot each (every roll is unique).
  function stackLootList(list) {
    const out = [], byKey = new Map();
    for (const raw of (list || [])) {
      const it = normalizeLootItem(raw);
      if (!it) continue;
      const unique = (it.type === 'equipment' || it.type === 'sp_card') || it.uniqueId;
      if (unique) { out.push(it); continue; }
      const isGold = it.type === 'gold' || it.id === 'gold';
      const key = isGold ? 'gold' : `${it.id || it.itemId || it.name}|${it.rarity || ''}`;
      const n = it.count || it.amount || 1;
      const prev = byKey.get(key);
      if (prev) {
        prev.count = (prev.count || 1) + n;
        if (isGold) prev.name = `${prev.count.toLocaleString()} Gold`;
        continue;
      }
      const copy = { ...it, count: n };
      byKey.set(key, copy);
      out.push(copy);
    }
    return out;
  }
  const lootUnits = (list) => list.reduce((s, it) => s + (it.type === 'gold' ? 0 : it.type === 'equipment' || it.type === 'sp_card' ? 1 : (it.count || 1)), 0);

  // Render an inventory-style slot cell with rarity border, pixel icon, count badge, and hover tooltip
  function renderLootItemSlot(itemInput, opts = {}) {
    const item = normalizeLootItem(itemInput);
    if (!item) return document.createElement('div');
    const slot = document.createElement('div');
    const rarity = item.rarity || 'common';
    slot.className = `inv-slot-compact rarity-${rarity}`;
    if (opts.customClass) slot.classList.add(opts.customClass);

    let iconHtml = '';
    if (item.type === 'gold' || item.id === 'gold') {
      iconHtml = (window.PixelIcons && window.PixelIcons.html) ? window.PixelIcons.html('coin') : '🪙';
    } else if (window.PixelIcons && window.PixelIcons.itemHtml) {
      iconHtml = window.PixelIcons.itemHtml(item);
    }

    const count = item.count || item.amount || 1;
    const badgeText = count > 1 ? (count > 9999 ? `${Math.floor(count / 1000)}k` : `${count}`) : '';

    slot.innerHTML = `
      <div class="inv-icon">${iconHtml}</div>
      ${item.upgradeLevel ? `<span class="upgrade-badge">+${item.upgradeLevel}</span>` : ''}
      ${badgeText ? `<div class="inv-badge">${badgeText}</div>` : ''}
    `;

    if (window.GameTooltip) {
      if (item.type === 'gold' || item.id === 'gold') {
        const amtStr = (count || 0).toLocaleString();
        GameTooltip.html(slot, `<div class="tip-card"><div class="tip-title" style="color:var(--gold,#facc15);">🪙 ${escapeHtml(item.name || 'Gold Coins')}</div><div class="tip-desc">${amtStr} Gold secured from the dungeon.</div></div>`);
      } else {
        GameTooltip.item(slot, item, { hint: opts.hint });
      }
    }
    return slot;
  }

  // Detail strip under the node path: shows the selected floor, or the hovered one
  function showFloorDetail(card) {
    if (!card) return;
    const playerLvl = (localPlayer && localPlayer.level) || 1;
    const minLvl = parseInt(card.dataset.min, 10) || 1;
    const locked = card.classList.contains('locked-floor');
    const detail = document.getElementById('floorDetail');
    document.getElementById('floorDetailNum').textContent = `B${card.dataset.floor}`;
    document.getElementById('floorDetailName').textContent = card.dataset.name || '';
    document.getElementById('floorDetailInfo').textContent = `Lv. ${card.dataset.min} - ${card.dataset.max} • ${card.dataset.desc || ''}`;
    const status = document.getElementById('floorDetailStatus');
    if (locked) status.textContent = `🔒 Requires Lv. ${minLvl}`;
    else if (card.classList.contains('boss-floor')) status.textContent = '💀 Final Floor';
    else status.textContent = playerLvl > (parseInt(card.dataset.max, 10) || 0) ? 'Below your level' : 'Recommended';
    if (detail) {
      detail.classList.toggle('locked', locked);
      detail.dataset.floor = card.dataset.floor || '1';
    }

    // Depth bar: how far this floor reaches into the abyss
    const meter = document.getElementById('floorDepthMeter');
    if (meter) {
      const depth = parseInt(card.dataset.floor, 10) || 1;
      meter.dataset.floor = String(depth);
      const cap = document.getElementById('floorDepthCap');
      if (cap) cap.textContent = `DEPTH ${depth} / 10`;
      meter.querySelectorAll('.floor-depth-pip').forEach((pip, i) => pip.classList.toggle('is-lit', i < depth));
    }

    const lootSlots = document.getElementById('floorLootSlots');
    if (lootSlots) {
      lootSlots.innerHTML = '';
      const fl = parseInt(card.dataset.floor, 10) || 1;
      const previews = FLOOR_LOOT_PREVIEWS[fl] || FLOOR_LOOT_PREVIEWS[1] || [];
      previews.forEach(item => {
        const cell = renderLootItemSlot(item, { hint: 'Expected floor drop' });
        lootSlots.appendChild(cell);
      });
    }
  }

  const selectedFloorCard = () => Array.from(floorCards).find(c => c.classList.contains('selected'));

  function updateTreasureMapTrail(previewFloor) {
    const playerLvl = (localPlayer && localPlayer.level) || 1;
    const activeFl = previewFloor || selectedDungeonFloor || 1;
    const segs = document.querySelectorAll('#dungeonTreasureMap .tm-seg');
    segs.forEach(seg => {
      const idx = parseInt(seg.getAttribute('data-seg'), 10) || 1;
      const nextFloor = idx + 1;
      const unlocked = playerLvl >= (floorLevelReqs[nextFloor] || 1);
      seg.classList.toggle('seg-unlocked', unlocked);
      seg.classList.toggle('seg-active', unlocked && idx < activeFl);
    });
  }

  floorCards.forEach(card => {
    card.addEventListener('click', () => {
      if (card.classList.contains('locked-floor')) {
        window.soundEngine.playUpgradeFail();
        return;
      }
      floorCards.forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedDungeonFloor = parseInt(card.getAttribute('data-floor'), 10) || 1;
      showFloorDetail(card);
      updateTreasureMapTrail(selectedDungeonFloor);
      if (window.DungeonFeatures) window.DungeonFeatures.renderPortal(localPlayer);
      window.soundEngine.playCoin();
    });
    card.addEventListener('mouseenter', () => {
      showFloorDetail(card);
      const fl = parseInt(card.getAttribute('data-floor'), 10) || 1;
      if (!card.classList.contains('locked-floor')) updateTreasureMapTrail(fl);
    });
    card.addEventListener('mouseleave', () => {
      showFloorDetail(selectedFloorCard());
      updateTreasureMapTrail(selectedDungeonFloor);
    });
  });

  // dungeon mode: classic labyrinth or Rush (one long hall holding every monster)
  let selectedDungeonMode = 'classic';
  const modeCards = document.querySelectorAll('.mode-card');
  modeCards.forEach(card => {
    card.addEventListener('click', () => {
      modeCards.forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedDungeonMode = card.getAttribute('data-mode') === 'rush' ? 'rush' : 'classic';
      window.soundEngine.playCoin();
    });
  });

  diffCards.forEach(card => {
    card.addEventListener('click', () => {
      diffCards.forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedDungeonDifficulty = card.getAttribute('data-diff') || 'normal';
      if (window.DungeonFeatures) window.DungeonFeatures.renderPortal(localPlayer);
      window.soundEngine.playCoin();
    });
  });

  function openDungeonPortalModal() {
    if (dungeonPortalModal) {
      const playerLvl = (localPlayer && localPlayer.level) || 1;

      floorCards.forEach(card => {
        const fl = parseInt(card.getAttribute('data-floor'), 10) || 1;
        const minLvl = floorLevelReqs[fl] || 1;
        const isLocked = playerLvl < minLvl;

        card.classList.toggle('locked-floor', isLocked);
        if (isLocked) card.classList.remove('selected');
        card.title = isLocked ? `Requires Lv. ${minLvl}` : '';
      });

      // If currently selected floor is locked, fall back to highest unlocked floor
      const curReq = floorLevelReqs[selectedDungeonFloor] || 1;
      if (playerLvl < curReq) {
        selectedDungeonFloor = 1;
        floorCards.forEach(c => {
          if (c.getAttribute('data-floor') === '1') c.classList.add('selected');
          else c.classList.remove('selected');
        });
      }

      dungeonPortalModal.style.display = 'flex';
      renderDungeonMods();
      if (window.DungeonFeatures) window.DungeonFeatures.renderPortal(localPlayer);
      const sel = selectedFloorCard();
      showFloorDetail(sel);
      updateTreasureMapTrail(selectedDungeonFloor);
      window.soundEngine.playSkillWhoosh();
    }
  }

  function closeDungeonPortalModal() {
    if (dungeonPortalModal) {
      dungeonPortalModal.style.display = 'none';
    }
  }

  // --- Town Crystal Fountain: Field Zone Waypoint Modal ---
  const fountainWaypointModal = document.getElementById('fountainWaypointModal');
  const btnCloseWaypointModal = document.getElementById('btnCloseWaypointModal');
  const waypointZoneGrid = document.getElementById('waypointZoneGrid');
  const waypointZoneDetail = document.getElementById('waypointZoneDetail');
  const waypointHeroLvl = document.getElementById('waypointHeroLvl');
  const waypointUnlockCount = document.getElementById('waypointUnlockCount');
  let waypointZonesCache = [];
  let waypointSelectedId = null;

  function closeFountainWaypointModal() {
    if (fountainWaypointModal) fountainWaypointModal.style.display = 'none';
  }
  if (btnCloseWaypointModal) btnCloseWaypointModal.addEventListener('click', closeFountainWaypointModal);
  if (fountainWaypointModal) {
    fountainWaypointModal.addEventListener('click', (e) => {
      if (e.target === fountainWaypointModal) closeFountainWaypointModal();
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && fountainWaypointModal && fountainWaypointModal.style.display === 'flex') {
      e.stopPropagation();
      closeFountainWaypointModal();
    }
  }, true);

  function renderFountainWaypointModal() {
    if (!waypointZoneGrid) return;
    const playerLvl = (localPlayer && localPlayer.level) || 1;
    const list = waypointZonesCache;
    const isUnlocked = (z) => (typeof z.unlocked === 'boolean') ? z.unlocked : (playerLvl >= (z.gateLevel || 1));
    const unlockedCount = list.filter(isUnlocked).length;

    if (waypointHeroLvl) waypointHeroLvl.innerHTML = `Hero Level: <b>Lv. ${playerLvl}</b>`;
    if (waypointUnlockCount) waypointUnlockCount.innerHTML = `Zones Unlocked: <b>${unlockedCount} / ${list.length}</b>`;

    if (!waypointSelectedId || !list.some(z => z.id === waypointSelectedId)) {
      const highestUnlocked = [...list].reverse().find(isUnlocked);
      waypointSelectedId = (highestUnlocked || list[0] || {}).id || null;
    }

    const lockIco = window.PixelIcons ? PixelIcons.html('lock') : '🔒';
    waypointZoneGrid.innerHTML = '';
    list.forEach((z, idx) => {
      const unlocked = isUnlocked(z);
      const selected = z.id === waypointSelectedId;
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `waypoint-row${selected ? ' is-selected' : ''}${unlocked ? '' : ' is-locked'}`;
      row.innerHTML = `
        <span class="waypoint-row-dot" style="background:${z.color || '#38bdf8'};"></span>
        <span class="waypoint-row-text">
          <span class="waypoint-row-name">${escapeHtml(z.name)}</span>
          <span class="waypoint-row-sub">Zone ${idx + 1} · Lv. ${z.minLevel}–${z.maxLevel}</span>
        </span>
        ${unlocked ? '<span class="waypoint-row-tag is-open">OPEN</span>' : `<span class="waypoint-row-tag is-locked">${lockIco} Lv.${z.gateLevel}</span>`}
      `;
      row.addEventListener('click', () => {
        waypointSelectedId = z.id;
        renderFountainWaypointModal();
        if (window.soundEngine) window.soundEngine.playTargetLock();
      });
      row.addEventListener('dblclick', () => {
        if (!unlocked) {
          if (window.soundEngine) window.soundEngine.playUpgradeFail();
          return;
        }
        socket.emit('teleport_field_zone', { zoneId: z.id });
        closeFountainWaypointModal();
        if (window.soundEngine) window.soundEngine.playSkillWhoosh();
      });
      waypointZoneGrid.appendChild(row);
    });

    if (!waypointZoneDetail) return;
    const activeIdx = list.findIndex(z => z.id === waypointSelectedId);
    const active = activeIdx >= 0 ? list[activeIdx] : null;
    if (!active) {
      waypointZoneDetail.innerHTML = '<div class="waypoint-empty">No field zones available.</div>';
      return;
    }
    const unlocked = isUnlocked(active);
    const gateLv = active.gateLevel || 1;
    const bossName = active.bossName || 'Field Guardian';
    const bossLv = active.bossLevel || active.maxLevel;
    const starIco = window.PixelIcons ? PixelIcons.html('star') : '';
    const skullIco = window.PixelIcons ? PixelIcons.html('skull') : '';

    waypointZoneDetail.innerHTML = `
      <div class="waypoint-hero">
        <div class="waypoint-hero-badge" style="--zone-color:${active.color || '#38bdf8'};">
          <span>Z${activeIdx + 1}</span>
        </div>
        <div class="waypoint-hero-meta">
          <div class="waypoint-hero-name">${escapeHtml(active.name)}</div>
          <div class="waypoint-hero-sub">Field Zone ${activeIdx + 1} · Monster Lv. ${active.minLevel}–${active.maxLevel}</div>
        </div>
      </div>
      <div class="waypoint-info-box">
        <div class="waypoint-info-title">ZONE DETAILS</div>
        <div class="waypoint-info-row"><span>${starIco} Recommended Level</span><b>Lv. ${active.minLevel} – ${active.maxLevel}</b></div>
        <div class="waypoint-info-row"><span>${skullIco} Zone Boss</span><b>${escapeHtml(bossName)} (Lv. ${bossLv})</b></div>
        <div class="waypoint-info-row ${unlocked ? 'is-met' : 'is-short'}"><span>Access Requirement</span><b>${unlocked ? 'Unlocked' : `Requires Lv. ${gateLv}+`}</b></div>
      </div>
      <button type="button" class="btn-primary waypoint-tp-btn" ${unlocked ? '' : 'disabled'}>${unlocked ? 'TELEPORT TO ZONE' : `LOCKED (REQUIRES LV. ${gateLv}+)`}</button>
    `;
    const tpBtn = waypointZoneDetail.querySelector('.waypoint-tp-btn');
    if (tpBtn) {
      tpBtn.addEventListener('click', () => {
        if (!unlocked) return;
        socket.emit('teleport_field_zone', { zoneId: active.id });
        closeFountainWaypointModal();
        if (window.soundEngine) window.soundEngine.playSkillWhoosh();
      });
    }
  }

  function openFountainWaypointModal(zones) {
    if (!fountainWaypointModal || !waypointZoneGrid) return;
    waypointZonesCache = Array.isArray(zones) ? zones : [];
    renderFountainWaypointModal();
    fountainWaypointModal.style.display = 'flex';
    if (window.soundEngine) window.soundEngine.playSkillWhoosh();
  }

  if (btnCloseDungeonPortal) {
    btnCloseDungeonPortal.addEventListener('click', closeDungeonPortalModal);
  }

  // Dungeon modifiers picked at the portal (server: dungeonMods.ts); remembered per browser
  let dungeonModCatalog = { max: 4, mods: [] };
  let selectedDungeonMods = [];
  try { selectedDungeonMods = JSON.parse(localStorage.getItem('slop_dungeon_mods') || '[]'); } catch (_) { }
  function renderDungeonMods() {
    const grid = document.getElementById('dmodGrid');
    const label = document.getElementById('dmodReward');
    if (!grid) return;
    selectedDungeonMods = selectedDungeonMods.filter(id => dungeonModCatalog.mods.some(m => m.id === id));
    grid.innerHTML = dungeonModCatalog.mods.map(m => {
      const on = selectedDungeonMods.includes(m.id);
      // compact chip: name and reward; the full effect is in the tooltip
      return `<button type="button" class="dmod-chip ${on ? 'selected' : ''}" data-mod="${m.id}" title="${escapeHtml(m.name)}: ${escapeHtml(m.desc)}">
        <span class="dmod-name">${escapeHtml(m.name)}</span><span class="dmod-plus">+${Math.round(m.reward * 100)}%</span></button>`;
    }).join('');
    const total = selectedDungeonMods.reduce((t, id) => t + ((dungeonModCatalog.mods.find(m => m.id === id) || {}).reward || 0), 0);
    if (label) {
      label.textContent = total > 0 ? `+${Math.round(total * 100)}% EXP & Gold` : `optional · up to ${dungeonModCatalog.max}`;
      label.classList.toggle('active', total > 0);
    }
    grid.querySelectorAll('.dmod-chip').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.mod;
      if (selectedDungeonMods.includes(id)) selectedDungeonMods = selectedDungeonMods.filter(x => x !== id);
      else if (selectedDungeonMods.length < dungeonModCatalog.max) selectedDungeonMods.push(id);
      try { localStorage.setItem('slop_dungeon_mods', JSON.stringify(selectedDungeonMods)); } catch (_) { }
      renderDungeonMods();
    }));
  }

  function enterDungeon(inviteParty) {
    socket.emit('enter_dungeon', {
      floor: selectedDungeonFloor,
      difficulty: selectedDungeonDifficulty,
      mode: selectedDungeonMode,
      mods: selectedDungeonMods,
      ...(window.DungeonFeatures ? window.DungeonFeatures.portalChoice() : {}),
      inviteParty
    });
    closeDungeonPortalModal();
    window.soundEngine.playLevelUp();
  }

  if (btnConfirmEnterDungeon) {
    btnConfirmEnterDungeon.addEventListener('click', () => enterDungeon(false));
  }
  const btnEnterDungeonWithParty = document.getElementById('btnEnterDungeonWithParty');
  if (btnEnterDungeonWithParty) {
    btnEnterDungeonWithParty.addEventListener('click', () => enterDungeon(true));
  }

  let spCatalog = null;       // SP card definitions from the server
  let enhanceRules = null;    // gear enhancement price / chance tables
  let selectedClass = 'warrior';
  let authenticatedAccount = null;

  // Character Creation Preview (3D hero showcase)
  const classPreview = (typeof window.ClassPreview === 'function' && classPreviewCanvas)
    ? new window.ClassPreview(classPreviewCanvas)
    : null;

  function applyClassSelection(cls) {
    selectedClass = cls;
    classCards.forEach(c => c.classList.toggle('selected', c.getAttribute('data-class') === cls));

    const meta = (window.CLASS_META && window.CLASS_META[cls]) || null;
    if (meta) {
      if (previewClassName) previewClassName.textContent = meta.name;
      if (previewClassRole) previewClassRole.textContent = `${meta.archetype} · ${meta.role}`;
      if (previewClassLore) previewClassLore.textContent = meta.lore;

      if (previewClassStats) {
        previewClassStats.innerHTML = Object.entries(meta.stats).map(([label, value]) => `
          <div class="class-stat-row">
            <span class="class-stat-label">${label}</span>
            <span class="class-stat-bar"><span class="class-stat-fill" style="width: ${value}%; background: ${meta.accent};"></span></span>
            <span class="class-stat-value">${value}</span>
          </div>
        `).join('');
      }
    }

    if (classPreview) classPreview.setClass(cls);
  }

  // Class Selection Setup
  classCards.forEach(card => {
    card.addEventListener('click', () => {
      applyClassSelection(card.getAttribute('data-class'));
    });
  });

  function showAuthAlert(msg, type = 'error') {
    if (!authAlertBanner) return;
    authAlertBanner.textContent = msg;
    authAlertBanner.style.display = 'block';
    authAlertBanner.className = `auth-alert-banner ${type}`;
  }

  function clearAuthAlert() {
    if (!authAlertBanner) return;
    authAlertBanner.textContent = '';
    authAlertBanner.style.display = 'none';
  }

  // Signed in: the card drops the login / register tabs and greets the account instead
  function setSignedInCard(on) {
    const card = document.querySelector('.auth-character-modal');
    const sub = document.querySelector('.login-card-header .modal-subtitle');
    if (card) card.classList.toggle('is-select', on);
    if (!sub) return;
    if (!sub.dataset.text) sub.dataset.text = sub.innerHTML;
    if (on && authenticatedAccount) {
      sub.innerHTML = '';
      const who = document.createElement('span');
      who.className = 'cs-welcome';
      who.textContent = authenticatedAccount.username || 'hero';
      sub.append('Welcome back, ', who, ' · choose your hero');
    } else {
      sub.innerHTML = sub.dataset.text;
    }
  }

  function switchAuthTab(mode) {
    clearAuthAlert();
    setSignedInCard(false);
    if (typeof setCreateMode === 'function') setCreateMode(false);
    if (mode === 'login') {
      if (tabAuthLogin) tabAuthLogin.classList.add('active');
      if (tabAuthRegister) tabAuthRegister.classList.remove('active');
      if (viewAuthLogin) viewAuthLogin.style.display = 'block';
      if (viewAuthRegister) viewAuthRegister.style.display = 'none';
      if (viewCharSelect) viewCharSelect.style.display = 'none';
      if (classPreview) classPreview.stop();
    } else if (mode === 'register') {
      if (tabAuthRegister) tabAuthRegister.classList.add('active');
      if (tabAuthLogin) tabAuthLogin.classList.remove('active');
      if (viewAuthLogin) viewAuthLogin.style.display = 'none';
      if (viewAuthRegister) viewAuthRegister.style.display = 'block';
      if (viewCharSelect) viewCharSelect.style.display = 'none';
      if (regStepAccount) regStepAccount.style.display = 'block';
      if (regStepClass) regStepClass.style.display = 'none';
      if (classPreview) classPreview.stop();
    }
  }

  if (tabAuthLogin) tabAuthLogin.addEventListener('click', () => switchAuthTab('login'));
  if (tabAuthRegister) tabAuthRegister.addEventListener('click', () => switchAuthTab('register'));

  // Register: Step 1 -> Step 2
  if (btnRegToClassStep) {
    btnRegToClassStep.addEventListener('click', () => {
      clearAuthAlert();
      const u = regUsername ? regUsername.value.trim() : '';
      const p = regPassword ? regPassword.value : '';
      const cp = regConfirmPassword ? regConfirmPassword.value : '';

      if (!u || u.length < 3) {
        showAuthAlert('Username ต้องมีความยาวอย่างน้อย 3 ตัวอักษร');
        return;
      }
      if (!p || p.length < 4) {
        showAuthAlert('Password ต้องมีความยาวอย่างน้อย 4 ตัวอักษร');
        return;
      }
      if (p !== cp) {
        showAuthAlert('ยืนยันรหัสผ่านไม่ตรงกัน กรุณาตรวจสอบอีกครั้ง');
        return;
      }

      if (regStepAccount) regStepAccount.style.display = 'none';
      if (regStepClass) regStepClass.style.display = 'block';
      const nameInput = document.getElementById('csFullName');
      if (nameInput && !nameInput.value.trim()) nameInput.focus();

      if (classPreview) {
        classPreview.setClass(selectedClass);
        classPreview.resize();
        classPreview.start();
      }
      window.soundEngine.playSkillWhoosh();
    });
  }

  if (btnRegBackToAccount) {
    btnRegBackToAccount.addEventListener('click', () => {
      clearAuthAlert();
      // creating a hero on a signed-in account: back to the character grid
      if (creatingCharacter) {
        setCreateMode(false);
        if (authenticatedAccount) displayCharacterCard(authenticatedAccount);
        window.soundEngine.playSkillWhoosh();
        return;
      }
      if (regStepClass) regStepClass.style.display = 'none';
      if (regStepAccount) regStepAccount.style.display = 'block';
      if (classPreview) classPreview.stop();
      window.soundEngine.playSkillWhoosh();
    });
  }

  // ---- Auth / Realm Loading Dialog Controller ----
  const authLoadingOverlay = document.getElementById('authLoadingOverlay');
  const authLoadingTitle = document.getElementById('authLoadingTitle');
  const authLoadingSub = document.getElementById('authLoadingSub');
  let _authLoadingTimer = null;
  let _authLoadingShownAt = 0;

  function setAuthButtonsBusy(busy) {
    if (btnSubmitLogin) btnSubmitLogin.disabled = busy;
    if (btnSubmitRegister) btnSubmitRegister.disabled = busy;
    if (btnEnterWorld) btnEnterWorld.disabled = busy;
  }

  function showAuthLoading(title, sub, timeoutMs = 12000) {
    _authLoadingShownAt = performance.now();
    if (authLoadingTitle) authLoadingTitle.textContent = title || 'LOADING...';
    if (authLoadingSub) authLoadingSub.textContent = sub || 'Please wait...';
    if (authLoadingOverlay) authLoadingOverlay.style.display = 'flex';
    setAuthButtonsBusy(true);
    clearTimeout(_authLoadingTimer);
    _authLoadingTimer = setTimeout(() => {
      hideAuthLoading(true);
      if (document.body.classList.contains('pre-login')) {
        showAuthAlert('การเชื่อมต่อใช้เวลานานเกินไป กรุณาลองใหม่อีกครั้ง (Connection timed out)');
      }
    }, timeoutMs);
  }

  function hideAuthLoading(immediate = false, onDone = null) {
    clearTimeout(_authLoadingTimer);
    _authLoadingTimer = null;
    const elapsed = performance.now() - _authLoadingShownAt;
    const delay = immediate ? 0 : Math.max(0, 260 - elapsed);
    const finish = () => {
      if (authLoadingOverlay) authLoadingOverlay.style.display = 'none';
      setAuthButtonsBusy(false);
      if (typeof onDone === 'function') onDone();
    };
    if (delay > 0) setTimeout(finish, delay);
    else finish();
  }

  // Submit Login
  if (btnSubmitLogin) {
    btnSubmitLogin.addEventListener('click', () => {
      clearAuthAlert();
      const u = loginUsername ? loginUsername.value.trim() : '';
      const p = loginPassword ? loginPassword.value : '';
      if (!u || !p) {
        showAuthAlert('กรุณากรอก Username และ Password');
        return;
      }
      window.soundEngine.playCoin();
      showAuthLoading('SIGNING IN...', `Authenticating ${u}...`);
      socket.emit('account_login', { username: u, password: p });
    });
  }

  if (loginPassword) {
    loginPassword.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        if (btnSubmitLogin) btnSubmitLogin.click();
      }
    });
  }

  // Submit Register
  if (btnSubmitRegister) {
    btnSubmitRegister.addEventListener('click', () => {
      clearAuthAlert();
      if (creatingCharacter) {
        const name = ((document.getElementById('csFullName') || {}).value || '').trim();
        if (name.length < 2) { showAuthAlert('ชื่อตัวละครต้องมีอย่างน้อย 2 ตัวอักษร'); return; }
        window.soundEngine.playLevelUp();
        showAuthLoading('FORGING HERO...', `Creating ${name}...`);
        socket.emit('create_character', { token: authenticatedAccount && authenticatedAccount.token, name, characterClass: selectedClass });
        return;
      }
      const u = regUsername ? regUsername.value.trim() : '';
      const p = regPassword ? regPassword.value : '';
      const nameEl = document.getElementById('csFullName');
      const h = ((nameEl && nameEl.value) || (regHeroName && regHeroName.value) || '').trim();
      if (!u || !p) {
        showAuthAlert('กรุณากรอกข้อมูลให้ครบถ้วน');
        return;
      }
      if (h.length < 2) {
        showAuthAlert('ชื่อตัวละครต้องมีอย่างน้อย 2 ตัวอักษร');
        if (nameEl) nameEl.focus();
        return;
      }
      window.soundEngine.playLevelUp();
      showAuthLoading('CREATING ACCOUNT...', `Registering ${u} & forging ${h}...`);
      socket.emit('account_register', {
        username: u,
        password: p,
        heroName: h,
        characterClass: selectedClass
      });
    });
  }

  // ---------------------------------------------------------------- character select
  let selectedSlot = 0;
  let joinedSlot = null;      // slot in the world, for reconnects
  let newCharClass = 'warrior';
  const csList = document.getElementById('csList');
  const csCreate = document.getElementById('csCreate');

  // "New character" opens the full class screen (register's step 2) with a name field on top;
  // Back returns to the character grid and the main button creates the hero
  var creatingCharacter = false;   // var: switchAuthTab may run before this line
  const regClassStepLabel = document.getElementById('regClassStepLabel');
  function setCreateMode(on) {
    creatingCharacter = on;
    const nameRow = document.getElementById('csFullNameRow');
    if (nameRow) nameRow.style.display = 'block';
    if (regClassStepLabel) {
      if (!regClassStepLabel.dataset.text) regClassStepLabel.dataset.text = regClassStepLabel.innerHTML;
      regClassStepLabel.innerHTML = on ? 'NEW CHARACTER &mdash; เลือกชื่อและอาชีพ' : regClassStepLabel.dataset.text;
    }
    if (btnRegBackToAccount) {
      if (!btnRegBackToAccount.dataset.text) btnRegBackToAccount.dataset.text = btnRegBackToAccount.textContent;
      btnRegBackToAccount.textContent = on ? 'ย้อนกลับ' : btnRegBackToAccount.dataset.text;
    }
    if (btnSubmitRegister) {
      if (!btnSubmitRegister.dataset.text) btnSubmitRegister.dataset.text = btnSubmitRegister.textContent;
      btnSubmitRegister.textContent = on ? 'สร้างตัวละคร' : btnSubmitRegister.dataset.text;
    }
  }
  function openCreateCharacter() {
    clearAuthAlert();
    stopCharShowcase();
    setSignedInCard(false);
    setCreateMode(true);
    if (csCreate) csCreate.style.display = 'none';
    if (viewCharSelect) viewCharSelect.style.display = 'none';
    if (viewAuthLogin) viewAuthLogin.style.display = 'none';
    if (viewAuthRegister) viewAuthRegister.style.display = 'block';
    if (regStepAccount) regStepAccount.style.display = 'none';
    if (regStepClass) regStepClass.style.display = 'block';
    const nameInput = document.getElementById('csFullName');
    if (nameInput) { nameInput.value = ''; nameInput.focus(); }
    if (classPreview) {
      classPreview.setClass(selectedClass);
      classPreview.resize();
      classPreview.start();
    }
    window.soundEngine.playSkillWhoosh();
  }

  // ---- Character Select Full Hero Showcase Renderer ----
  const CS_CLS_COLOR = { warrior: '#d67b5c', mage: '#a682c8', rogue: '#6bb583' };
  const CS_ZONE_LABELS = {
    town: 'TOWN OF SLOP HERO',
    field1: 'GREENMEADOW OUTSKIRTS',
    field2: 'WHISPERING WOODS',
    field3: 'ASHEN HIGHLANDS',
    field4: 'FROSTFELL PEAKS',
    field5: 'OBSIDIAN SANCTUM'
  };
  const CS_GEAR_SLOTS = [
    ['weapon', 'WPN'],
    ['helmet', 'HLM'],
    ['armor', 'ARM'],
    ['gloves', 'GLV'],
    ['boots', 'BTS'],
    ['cape', 'CPE']
  ];
  const CS_FACINGS = [
    { view: 'S', flip: false },
    { view: 'SE', flip: false },
    { view: 'E', flip: false },
    { view: 'NE', flip: false },
    { view: 'N', flip: false },
    { view: 'NE', flip: true },
    { view: 'E', flip: true },
    { view: 'SE', flip: true }
  ];

  const csShowcase = {
    canvas: document.getElementById('csShowcaseCanvas'),
    raf: 0,
    hero: null,
    facingIdx: 0,
    pose: 'idle',
    t: 0,
    lastTs: 0,
    dragX: null,
    motes: Array.from({ length: 18 }, () => ({
      x: (Math.random() - 0.5) * 210,
      y: Math.random() * 210 - 170,
      vy: -(8 + Math.random() * 14),
      vx: (Math.random() - 0.5) * 6,
      sz: Math.random() > 0.65 ? 3 : 2,
      a: 0.16 + Math.random() * 0.32,
      phase: Math.random() * Math.PI * 2
    }))
  };

  function resizeCharShowcase() {
    const cv = csShowcase.canvas;
    if (!cv) return;
    const rect = cv.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect.width || 520));
    const h = Math.max(240, Math.round(rect.height || 340));
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
  }

  function drawCharShowcaseFrame(ts) {
    if (!csShowcase.raf) return;
    if (!viewCharSelect || viewCharSelect.style.display === 'none' || (authModal && authModal.style.display === 'none')) {
      csShowcase.raf = 0;
      return;
    }
    const dt = csShowcase.lastTs ? Math.min(0.05, (ts - csShowcase.lastTs) / 1000) : 0.016;
    csShowcase.lastTs = ts;
    csShowcase.t += dt;

    const cv = csShowcase.canvas;
    if (cv) {
      resizeCharShowcase();
      const ctx = cv.getContext('2d');
      const w = cv.width, h = cv.height;
      ctx.clearRect(0, 0, w, h);

      const cx = Math.round(w * 0.5);
      const footY = Math.round(h * 0.78);
      const hero = csShowcase.hero;

      // 1. Subtle warm overhead pale-yellow torchlight cone
      const cone = ctx.createRadialGradient(cx, footY - 88, 12, cx, footY - 64, Math.max(w, h) * 0.54);
      cone.addColorStop(0, 'rgba(245, 230, 168, 0.14)');
      cone.addColorStop(0.5, 'rgba(232, 213, 138, 0.04)');
      cone.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = cone;
      ctx.fillRect(0, 0, w, h);

      // 2. Quiet drifting warm dust motes (pale yellow)
      ctx.save();
      ctx.translate(cx, footY - 24);
      for (let i = 0; i < csShowcase.motes.length; i++) {
        const m = csShowcase.motes[i];
        m.y += m.vy * dt;
        m.x += Math.sin(csShowcase.t * 0.9 + m.phase) * 4 * dt + m.vx * dt;
        if (m.y < -footY + 18) {
          m.y = 14;
          m.x = (Math.random() - 0.5) * 190;
        }
        const fade = Math.max(0, Math.min(1, 1 - Math.abs(m.y + 85) / 120));
        ctx.globalAlpha = m.a * fade;
        ctx.fillStyle = '#f5e6a8';
        ctx.fillRect(Math.round(m.x), Math.round(m.y), m.sz, m.sz);
      }
      ctx.restore();

      // 3. Dungeon Stone Plinth / Dais
      ctx.save();
      // Drop shadow
      ctx.beginPath();
      ctx.ellipse(cx, footY + 16, 102, 28, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fill();

      // Lower stone rim
      ctx.beginPath();
      ctx.ellipse(cx, footY + 10, 90, 24, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#1b1e28';
      ctx.fill();
      ctx.strokeStyle = '#0d0f16';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Top stone surface
      ctx.beginPath();
      ctx.ellipse(cx, footY + 1, 86, 22, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#262a36';
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 230, 168, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Inner engraved pale-yellow ring
      const pulse = 0.45 + Math.sin(csShowcase.t * 2.1) * 0.15;
      ctx.beginPath();
      ctx.ellipse(cx, footY + 1, 70, 17, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(245, 230, 168, ${pulse.toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Contact shadow directly under boots
      if (hero) {
        ctx.beginPath();
        ctx.ellipse(cx, footY, 34, 9, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(8, 10, 16, 0.72)';
        ctx.fill();
      }
      ctx.restore();

      // 4. Full Animated Geared Pixel Hero Model
      if (hero && window.PixelHeroes && renderer) {
        const PH = window.PixelHeroes;
        const cls = PH.classes.includes(hero.characterClass) ? hero.characterClass : 'warrior';
        const facing = CS_FACINGS[csShowcase.facingIdx % CS_FACINGS.length] || CS_FACINGS[0];
        const action = csShowcase.pose === 'run' ? 'run' : 'idle';
        const idx = PH.loopIndex(cls, action, csShowcase.t);
        const frame = renderer.heroFrameFor(hero, facing.view, action, idx);

        // Compute generous showcase scale from actual visible height (feet -> head) so hero never clips
        const ax = frame.ax || PH.AX;
        const ay = frame.ay || PH.AY;
        const lookKey = renderer.heroLookKey ? renderer.heroLookKey(hero) : null;
        const headTop = PH.headTop ? PH.headTop(cls, lookKey) : 16;
        const visibleH = Math.max(48, ay - headTop);
        const scale = Math.max(3.0, Math.min(4.6, (footY - 34) / visibleH));
        const nudge = PH.nudge ? PH.nudge(renderer.heroFrameFor(hero, facing.view, 'idle', 0)) : 0;

        // Subtle warm ground glow if armor/weapon is enhanced (+5+)
        const enh = renderer.enhanceTier ? renderer.enhanceTier(hero) : null;
        if (enh && (enh.armor || enh.weapon)) {
          const glowCol = (enh.armor && enh.armor.color) || (enh.weapon && enh.weapon.color) || '#f5e6a8';
          const aura = ctx.createRadialGradient(cx, footY - 4, 4, cx, footY - 4, 62);
          aura.addColorStop(0, glowCol + '38');
          aura.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.ellipse(cx, footY - 2, 62, 18, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(cx, footY);
        if (facing.flip) ctx.scale(-1, 1);
        const dw = Math.round(frame.width * scale);
        const dh = Math.round(frame.height * scale);
        const dx = Math.round((-ax + nudge) * scale);
        const dy = Math.round(-ay * scale);
        ctx.drawImage(frame, dx, dy, dw, dh);
        ctx.restore();
      }
    }

    csShowcase.raf = requestAnimationFrame(drawCharShowcaseFrame);
  }

  function startCharShowcase() {
    if (csShowcase.raf) return;
    csShowcase.lastTs = 0;
    csShowcase.raf = requestAnimationFrame(drawCharShowcaseFrame);
  }

  function stopCharShowcase() {
    if (csShowcase.raf) {
      cancelAnimationFrame(csShowcase.raf);
      csShowcase.raf = 0;
    }
  }

  function updateCharShowcase() {
    const chars = (authenticatedAccount && authenticatedAccount.characters) || [];
    const c = chars[selectedSlot] || null;
    csShowcase.hero = c;

    const emptyEl = document.getElementById('csEmptyStage');
    const plateEl = document.getElementById('csHeroPlate');
    const zoneEl = document.getElementById('csHeroZone');
    const nameEl = document.getElementById('csHeroName');
    const clsEl = document.getElementById('csHeroClass');
    const lvEl = document.getElementById('csHeroLv');
    const jobEl = document.getElementById('csHeroJob');
    const goldEl = document.getElementById('csHeroGold');
    const gearEl = document.getElementById('csHeroGear');
    const delBtn = document.getElementById('btnCsDelete');

    if (!c) {
      if (emptyEl) emptyEl.style.display = 'flex';
      if (plateEl) plateEl.style.opacity = '0.45';
      if (zoneEl) zoneEl.textContent = 'TOWN OF SLOP HERO';
      if (nameEl) nameEl.textContent = '—';
      if (clsEl) { clsEl.textContent = 'NONE'; clsEl.style.setProperty('--cls', '#8f8978'); }
      if (lvEl) lvEl.textContent = '—';
      if (jobEl) jobEl.textContent = '—';
      if (goldEl) goldEl.textContent = '0';
      if (gearEl) gearEl.innerHTML = '';
      if (delBtn) delBtn.disabled = true;
      return;
    }

    if (emptyEl) emptyEl.style.display = 'none';
    if (plateEl) plateEl.style.opacity = '1';
    if (delBtn) delBtn.disabled = false;

    const clsKey = (c.characterClass || 'warrior').toLowerCase();
    if (zoneEl) zoneEl.textContent = CS_ZONE_LABELS[c.zone] || String(c.zone || 'TOWN OF SLOP HERO').toUpperCase();
    if (nameEl) nameEl.textContent = c.name || 'Hero';
    if (clsEl) {
      clsEl.textContent = clsKey.toUpperCase();
      clsEl.style.setProperty('--cls', CS_CLS_COLOR[clsKey] || '#b5ae9a');
    }
    if (lvEl) lvEl.textContent = String(c.level || 1);
    if (jobEl) jobEl.textContent = String(c.jobLevel || 1);
    if (goldEl) goldEl.textContent = (c.gold || 0).toLocaleString();

    if (gearEl) {
      const eq = c.equipment || {};
      gearEl.innerHTML = '';
      CS_GEAR_SLOTS.forEach(([slotKey, abbr]) => {
        const item = eq[slotKey];
        const cell = document.createElement('div');
        cell.className = 'cs-gear-slot' + (item ? ` filled rarity-${item.rarity || 'common'}` : '');
        if (item) {
          cell.title = `${item.name || item.id}${item.upgradeLevel ? ` +${item.upgradeLevel}` : ''}`;
          cell.innerHTML = (window.PixelIcons ? PixelIcons.itemHtml(item) : '') +
            (item.upgradeLevel ? `<span class="cs-gear-up">+${item.upgradeLevel}</span>` : '');
        } else {
          cell.title = `Empty ${slotKey}`;
          cell.innerHTML = `<span class="cs-gear-empty">${abbr}</span>`;
        }
        gearEl.appendChild(cell);
      });
    }
  }

  // Stage rotation & pose controls + click-drag spin
  const btnCsRotLeft = document.getElementById('btnCsRotLeft');
  const btnCsRotRight = document.getElementById('btnCsRotRight');
  const btnCsTogglePose = document.getElementById('btnCsTogglePose');
  const btnCsNewChar = document.getElementById('btnCsNewChar');
  if (btnCsRotLeft) btnCsRotLeft.addEventListener('click', () => {
    csShowcase.facingIdx = (csShowcase.facingIdx + CS_FACINGS.length - 1) % CS_FACINGS.length;
  });
  if (btnCsRotRight) btnCsRotRight.addEventListener('click', () => {
    csShowcase.facingIdx = (csShowcase.facingIdx + 1) % CS_FACINGS.length;
  });
  if (btnCsTogglePose) btnCsTogglePose.addEventListener('click', () => {
    csShowcase.pose = csShowcase.pose === 'idle' ? 'run' : 'idle';
    btnCsTogglePose.textContent = csShowcase.pose === 'idle' ? 'IDLE' : 'WALK';
  });
  if (btnCsNewChar) btnCsNewChar.addEventListener('click', openCreateCharacter);
  if (csShowcase.canvas) {
    csShowcase.canvas.addEventListener('pointerdown', (e) => {
      csShowcase.dragX = e.clientX;
      try { csShowcase.canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });
    csShowcase.canvas.addEventListener('pointermove', (e) => {
      if (csShowcase.dragX === null) return;
      const dx = e.clientX - csShowcase.dragX;
      if (Math.abs(dx) >= 28) {
        const step = dx > 0 ? 1 : -1;
        csShowcase.facingIdx = (csShowcase.facingIdx + step + CS_FACINGS.length) % CS_FACINGS.length;
        csShowcase.dragX = e.clientX;
      }
    });
    const endDrag = () => { csShowcase.dragX = null; };
    csShowcase.canvas.addEventListener('pointerup', endDrag);
    csShowcase.canvas.addEventListener('pointercancel', endDrag);
  }

  // Keyboard navigation while on Character Select
  window.addEventListener('keydown', (e) => {
    if (!viewCharSelect || viewCharSelect.style.display === 'none') return;
    if (authModal && authModal.style.display === 'none') return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const chars = (authenticatedAccount && authenticatedAccount.characters) || [];
    if (!chars.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedSlot = (selectedSlot + 1) % chars.length;
      renderCharList();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedSlot = (selectedSlot - 1 + chars.length) % chars.length;
      renderCharList();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      enterWorld();
    }
  });

  function displayCharacterCard(account, token) {
    authenticatedAccount = Object.assign({}, authenticatedAccount || {}, account, token ? { token } : {});
    const chars = authenticatedAccount.characters || [];
    if (selectedSlot >= chars.length) selectedSlot = Math.max(0, chars.length - 1);
    setCreateMode(false);
    if (csCreate) csCreate.style.display = 'none';   // the old inline form; "New character" opens the full class screen

    if (viewAuthLogin) viewAuthLogin.style.display = 'none';
    if (viewAuthRegister) viewAuthRegister.style.display = 'none';
    if (viewCharSelect) viewCharSelect.style.display = 'block';
    if (classPreview) classPreview.stop();
    setSignedInCard(true);
    renderCharList();
    startCharShowcase();
  }

  function renderCharList() {
    if (!csList || !authenticatedAccount) return;
    const chars = authenticatedAccount.characters || [];
    const max = authenticatedAccount.maxCharacters || 10;
    const count = document.getElementById('csCount');
    if (count) count.textContent = `${chars.length} / ${max}`;
    csList.innerHTML = '';

    if (!chars.length) {
      const empty = document.createElement('div');
      empty.className = 'cs-empty-list';
      empty.textContent = 'No characters yet. Click + NEW CHARACTER below.';
      csList.appendChild(empty);
    }

    chars.forEach(c => {
      const row = document.createElement('div');
      const isSelected = c.slot === selectedSlot;
      row.className = `cs-row ${isSelected ? 'selected' : ''}`;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', isSelected ? 'true' : 'false');

      let portrait = '';
      if (window.PixelHeroes) {
        const gKey = PixelHeroes.gearKey ? PixelHeroes.gearKey(c.characterClass, c.equipment) : null;
        if (gKey && PixelHeroes.face) {
          try { portrait = PixelHeroes.face(c.characterClass, gKey, null, 48).toDataURL(); } catch (_) {}
        }
        if (!portrait) portrait = PixelHeroes.portrait(c.characterClass, 48);
      }
      row.style.setProperty('--cls', CS_CLS_COLOR[c.characterClass] || '#b5ae9a');
      row.innerHTML = `<img class="cs-portrait" src="${portrait}" alt="">
        <div class="cs-row-info">
          <div class="cs-row-name"><span class="cs-name-text"></span><span class="cs-class-tag">${escapeHtml((c.characterClass || '').toUpperCase())}</span></div>
          <div class="cs-row-meta">Job ${c.jobLevel || 1} &middot; ${(c.gold || 0).toLocaleString()}g</div>
        </div>
        <div class="cs-row-lv"><small>LV</small>${c.level || 1}</div>`;
      row.querySelector('.cs-name-text').textContent = c.name;
      row.addEventListener('click', () => {
        if (selectedSlot !== c.slot) {
          selectedSlot = c.slot;
          csShowcase.facingIdx = 0;
          renderCharList();
          if (window.soundEngine && window.soundEngine.playCoin) window.soundEngine.playCoin();
        }
      });
      row.addEventListener('dblclick', enterWorld);
      csList.appendChild(row);
    });

    if (btnCsNewChar) {
      btnCsNewChar.disabled = chars.length >= max;
      btnCsNewChar.style.display = chars.length < max ? '' : 'none';
    }
    const enterBtn = document.getElementById('btnEnterWorld');
    if (enterBtn) enterBtn.disabled = !chars.length;
    updateCharShowcase();
  }

  document.querySelectorAll('#csClassPick .cs-class-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      newCharClass = btn.dataset.class;
      document.querySelectorAll('#csClassPick .cs-class-btn').forEach(b => b.classList.toggle('active', b === btn));
    });
  });
  const btnCsCreateConfirm = document.getElementById('btnCsCreateConfirm');
  if (btnCsCreateConfirm) {
    btnCsCreateConfirm.addEventListener('click', () => {
      const name = (document.getElementById('csNewName').value || '').trim();
      if (name.length < 2) return showAuthAlert('ชื่อตัวละครต้องมีอย่างน้อย 2 ตัวอักษร');
      socket.emit('create_character', { token: authenticatedAccount && authenticatedAccount.token, name, characterClass: newCharClass });
    });
  }
  const btnCsCreateCancel = document.getElementById('btnCsCreateCancel');
  if (btnCsCreateCancel) btnCsCreateCancel.addEventListener('click', () => { csCreate.style.display = 'none'; });
  const btnCsDelete = document.getElementById('btnCsDelete');
  if (btnCsDelete) {
    btnCsDelete.addEventListener('click', () => {
      const c = authenticatedAccount && (authenticatedAccount.characters || [])[selectedSlot];
      if (!c) return;
      const typed = window.prompt(`ลบตัวละคร "${c.name}" ถาวร? พิมพ์ชื่อตัวละครเพื่อยืนยัน`);
      if (typed === null) return;
      if (typed.trim() !== c.name) return showAuthAlert('ชื่อไม่ตรง ยกเลิกการลบ');
      socket.emit('delete_character', { token: authenticatedAccount.token, slot: selectedSlot });
    });
  }

  socket.on('character_list_response', (res) => {
    if (!res.success) {
      hideAuthLoading(true);
      showAuthAlert(res.message || 'Something went wrong');
      window.soundEngine.playUpgradeFail();
      return;
    }
    const before = (authenticatedAccount.characters || []).length;
    hideAuthLoading(false, () => {
      displayCharacterCard(res.account);
      if (res.account.characters.length > before) {
        selectedSlot = res.account.characters.length - 1;   // select the new hero
        document.getElementById('csNewName').value = '';
        renderCharList();
      }
      window.soundEngine.playCoin();
    });
  });

  function enterWorld() {
    const c = authenticatedAccount && (authenticatedAccount.characters || [])[selectedSlot];
    if (!c) return;
    window.soundEngine.init();
    window.soundEngine.playLevelUp();
    if (classPreview) classPreview.stop();
    stopCharShowcase();
    joinedSlot = selectedSlot;
    renderer.camera.zoom = MAX_ZOOM; // every character enters fully zoomed in
    showAuthLoading('ENTERING REALM...', `Loading ${c.name || 'Hero'} into Town of Slop Hero...`, 15000);
    socket.emit('join_game', { token: authenticatedAccount.token, slot: selectedSlot });
    setupClassSkillHUD(c.characterClass);
  }

  // Enter World Button
  if (btnEnterWorld) btnEnterWorld.addEventListener('click', enterWorld);

  // Switch Account Button
  if (btnLogoutSwitch) {
    btnLogoutSwitch.addEventListener('click', () => {
      stopCharShowcase();
      authenticatedAccount = null;
      joinedSlot = null;
      switchAuthTab('login');
      if (loginPassword) loginPassword.value = '';
    });
  }

  // Saved Username Autocomplete
  try {
    const savedUser = localStorage.getItem('slophero_saved_user');
    if (savedUser && loginUsername) {
      loginUsername.value = savedUser;
    }
  } catch (_) { }

  // Back from an update reload: skip the login and re-enter the same
  // character (the join itself is sent on 'server_version')
  try {
    const resume = JSON.parse(sessionStorage.getItem('slop_update_resume') || 'null');
    sessionStorage.removeItem('slop_update_resume');
    const c = resume && resume.account && resume.account.token && (resume.account.characters || [])[resume.slot];
    if (c) {
      authenticatedAccount = resume.account;
      selectedSlot = resume.slot;
      joinedSlot = resume.slot;
      renderer.camera.zoom = MAX_ZOOM;
      if (authModal) authModal.style.display = 'none';
      setupClassSkillHUD(c.characterClass);
    }
  } catch (_) { }

  applyClassSelection(selectedClass);

  // Auto-join support for testing via URL query (e.g. ?autojoin=1)
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('autojoin') === '1' || urlParams.get('autojoin') === 'true') {
    btnJoinGame.click();
  }

  window.addEventListener('pixelicons:ready', () => {
    if (localPlayer) setupClassSkillHUD(localPlayer.characterClass);
    if (skillTreeModal && skillTreeModal.style.display === 'flex') {
      if (activeSkillsModalTab === 'loadout') renderCustomSkillLoadout();
      else renderSkillTree();
    }
  });

  // Avatar portrait: head-and-shoulders crop of the hero's pixel sprite
  function heroPortraitHtml(cls) {
    const nb3Portraits = {
      warrior: { src: 'sprites/warrior_walk_iso8.png?v=2', size: '800% 800%', pos: '0% 14.2857%' },
      mage: { src: 'sprites/mage_preview_se.png?v=2', size: '800% 100%', pos: '0% 0%' },
      rogue: { src: 'sprites/rogue_preview_se.png?v=2', size: '800% 100%', pos: '0% 0%' }
    };
    const p = nb3Portraits[cls || 'warrior'];
    if (p) {
      return `<div class="portrait-sprite" style="background-image:url('${p.src}'); background-size: ${p.size}; background-position: ${p.pos}; image-rendering: pixelated; inset: 0;"></div>`;
    }
    if (window.PixelHeroes) {
      const url = window.PixelHeroes.portrait(cls || 'warrior', 64);
      return `<div class="portrait-sprite" style="background-image:url('${url}'); background-size: cover; background-position: center; inset: 0;"></div>`;
    }
    const classSprites = { warrior: 'swordman_idle_strip.png', mage: 'mage_idle_strip.png', rogue: 'rogue_idle_strip.png' };
    return `<div class="portrait-sprite" style="background-image:url('sprites/${classSprites[cls] || classSprites.warrior}')"></div>`;
  }

  // Skill definition by id: class skills, or an SP card's own skills
  // SP skill shapes aimed at the mouse cursor instead of the nearest monster
  const CURSOR_AIMED_SHAPES = new Set(['shuriken', 'shadow', 'spear', 'jump', 'wall', 'rune', 'banner', 'hurl', 'fault', 'boomerang', 'firebird']);
  let lastCursor = null; // canvas px of the mouse
  // "Face the cursor" setting: last facing sent to the server and when
  let faceCursorOn = false;
  let monsterLockTargetOn = true;
  let sentAimFacing = null;
  let sentAimAt = 0;
  let shurikenRecall = null; // { slot, until }: Phantom Shuriken stars are out and can be called back

  function findSkillDef(skillId) {
    if (!skillId) return null;
    if (spCatalog && spCatalog.skills && spCatalog.skills[skillId]) return spCatalog.skills[skillId];
    if (weaponAbilities[skillId]) return weaponAbilities[skillId];
    for (const list of Object.values(allSkillsCatalog)) {
      const def = Array.isArray(list) && list.find(s => s.id === skillId);
      if (def) return def;
    }
    return null;
  }

  // Skill MP cost after the server's level scaling (player.manaCostMult)
  function manaCost(base) {
    return Math.round(base * ((localPlayer && localPlayer.manaCostMult) || 1));
  }
  window.manaCost = manaCost; // read by tooltip.js

  // The right-click ability of the equipped weapon (null without one)
  function currentWeaponAbility() {
    const weapon = localPlayer && localPlayer.equipment && localPlayer.equipment.weapon;
    return weapon ? weaponAbilities['wpn_' + weapon.id] || null : null;
  }

  function setupWeaponAbilityHUD() {
    if (!slotWeapon) return;
    const ability = currentWeaponAbility();
    if (slotWeaponIcon) SkillIcons.apply(slotWeaponIcon, ability ? ability.id : 'empty');
    slotWeapon.title = ability
      ? `${ability.name} [Right Click] (${manaCost(ability.mpCost)} MP, ${ability.cooldown}s) - ${ability.desc}`
      : 'Weapon Ability [Right Click] - equip a weapon';
    if (ability) weaponCooldownMax = ability.cooldown;
  }

  // SP Signature slot: shown while transformed, the overlay drains as it
  // charges, and it glows in the card's colour once ready
  let ultSlotCard = null;
  let ultSlotShown = null;
  let ultSlotLastText = null;
  let ultSlotLastReady = null;
  if (slotUlt) slotUlt.addEventListener('click', () => useSkill('ult'));
  function updateUltSlot() {
    if (!slotUlt) return;
    const card = localPlayer && localPlayer.spTransformed ? transformedCard() : null;
    const sig = card && card.signature;
    const show = !!sig;
    if (ultSlotShown !== show) {
      ultSlotShown = show;
      slotUlt.style.display = show ? '' : 'none';
    }
    if (!sig) { ultSlotCard = null; return; }
    if (ultSlotCard !== card.id) {
      ultSlotCard = card.id;
      if (slotUltIcon) SkillIcons.apply(slotUltIcon, sig.id);
      slotUlt.title = `✦ ${sig.name} [${keyLabel(keyBinds.ult)}]\n${sig.desc}\n\nCharges while transformed: hit, kill and take damage.`;
      slotUlt.style.setProperty('--ult-color', card.color || '#facc15');
    }
    const charge = Math.max(0, Math.min(100, localPlayer.ultCharge || 0));
    setElementHeightPct(cdOverlayUlt, 100 - charge);
    const ready = charge >= 100;
    const txt = ready ? '' : Math.floor(charge) + '%';
    if (slotUltCharge && ultSlotLastText !== txt) {
      ultSlotLastText = txt;
      slotUltCharge.textContent = txt;
    }
    if (ultSlotLastReady !== ready) {
      ultSlotLastReady = ready;
      slotUlt.classList.toggle('ult-ready', ready);
    }
  }

  let _lastSkillHudSig = null;
  const _slotAttackIconEl = document.getElementById('slotAttackIcon');
  function setupClassSkillHUD(cls) {
    if (!cls) return;
    const eq = localPlayer && localPlayer.equippedSkills;
    const weaponId = localPlayer && localPlayer.equipment && localPlayer.equipment.weapon ? localPlayer.equipment.weapon.id : '';
    const sig = `${cls}|${localPlayer ? (localPlayer.level || 1) : 0}|${weaponId}|${localPlayer ? (localPlayer.spTransformed ? (localPlayer.spCardId || '1') : '0') : '0'}|${eq ? JSON.stringify(eq) : ''}`;
    if (sig === _lastSkillHudSig) return;
    _lastSkillHudSig = sig;
    setupWeaponAbilityHUD();
    if (playerAvatarIcon) playerAvatarIcon.innerHTML = heroPortraitHtml(cls);
    const basicAttackIcons = { warrior: 'basic_attack', mage: 'basic_attack_mage', rogue: 'basic_attack_rogue' };
    const atkIconKey = basicAttackIcons[cls] || 'basic_attack';
    SkillIcons.apply(_slotAttackIconEl, atkIconKey);
    if (mobileAttackIcon) SkillIcons.apply(mobileAttackIcon, atkIconKey);

    // If player has equippedSkills configured:
    if (localPlayer && localPlayer.equippedSkills && allSkillsCatalog[cls]) {
      const eq = localPlayer.equippedSkills;
      const classSkills = allSkillsCatalog[cls];

      const getSlotSkill = (rawSlot, defaultIndex) => {
        const sid = typeof rawSlot === 'object' && rawSlot !== null ? rawSlot.skillId : rawSlot;
        return findSkillDef(sid) || classSkills[defaultIndex];
      };

      const getSlotRune = (slotKey) => {
        const rKey = (eq.runes && eq.runes[slotKey]) || (typeof eq[slotKey] === 'object' && eq[slotKey]?.rune) || 'none';
        return (skillRunesCatalog && skillRunesCatalog[rKey]) || { name: 'Standard', icon: '⚪', color: '#94a3b8' };
      };

      const getSlotSupportSummary = (slotKey, skillDef) => {
        const gemsMap = (supportGemsCatalog && supportGemsCatalog.gems) || {};
        const arr = (eq.supportGems && Array.isArray(eq.supportGems[slotKey])) ? eq.supportGems[slotKey] : [];
        const maxUnlocked = Math.max(1, Math.min(3, (eq.gemSockets && eq.gemSockets[slotKey]) || 1));
        const active = [];
        let cdMult = 1, mpMult = 1, lifetap = false;
        for (let i = 0; i < maxUnlocked; i++) {
          const def = arr[i] && gemsMap[arr[i]];
          if (!def) continue;
          active.push(def);
          if (def.mods && def.mods.cdMult) cdMult *= def.mods.cdMult;
          if (def.mods && def.mods.mpMult) mpMult *= def.mods.mpMult;
          if (def.mods && def.mods.lifetap) lifetap = true;
        }
        cdMult = Math.max(0.55, Math.min(1.6, cdMult));
        const baseMp = skillDef ? manaCost(skillDef.mpCost) : 0;
        const effMp = Math.max(1, Math.round(baseMp * mpMult));
        const costStr = lifetap ? `${Math.max(2, Math.round(effMp * 0.85))} HP (Lifetap)` : `${effMp} MP`;
        const linkStr = active.length ? ` [Linked: ${active.map(g => g.shortName || g.name).join(', ')}]` : '';
        return { cdMult, costStr, linkStr };
      };

      const s1 = getSlotSkill(eq.slot1, 0);
      const s2 = getSlotSkill(eq.slot2, 1);
      const s3 = getSlotSkill(eq.slot3, 2);
      const sd = getSlotSkill(eq.dash, classSkills.findIndex(s => s.isDash) >= 0 ? classSkills.findIndex(s => s.isDash) : 3);

      const r1 = getSlotRune('slot1');
      const r2 = getSlotRune('slot2');
      const r3 = getSlotRune('slot3');
      const rd = getSlotRune('dash');

      const g1 = getSlotSupportSummary('slot1', s1);
      const g2 = getSlotSupportSummary('slot2', s2);
      const g3 = getSlotSupportSummary('slot3', s3);
      const gd = getSlotSupportSummary('dash', sd);

      if (slotSkill1Icon && s1) SkillIcons.apply(slotSkill1Icon, s1.id);
      if (mobileSkill1Icon && s1) SkillIcons.apply(mobileSkill1Icon, s1.id);
      if (slotSkill1 && s1) slotSkill1.title = `${s1.name} [Q] (${g1.costStr})${g1.linkStr} - ${s1.desc}`;

      if (slotSkill2Icon && s2) SkillIcons.apply(slotSkill2Icon, s2.id);
      if (mobileSkill2Icon && s2) SkillIcons.apply(mobileSkill2Icon, s2.id);
      if (slotSkill2 && s2) slotSkill2.title = `${s2.name} [E] (${g2.costStr})${g2.linkStr} - ${s2.desc}`;

      if (slotSkill3Icon && s3) SkillIcons.apply(slotSkill3Icon, s3.id);
      if (mobileSkill3Icon && s3) SkillIcons.apply(mobileSkill3Icon, s3.id);
      if (slotSkill3 && s3) slotSkill3.title = `${s3.name} [R] (${g3.costStr})${g3.linkStr} - ${s3.desc}`;

      if (slotDashIcon && sd) SkillIcons.apply(slotDashIcon, sd.id);
      if (mobileDashIcon && sd) SkillIcons.apply(mobileDashIcon, sd.id);
      if (slotDash && sd) slotDash.title = `${sd.name} [Shift] (${gd.costStr})${gd.linkStr} - ${sd.desc}`;

      // slots holding a skill above the hero's level show a lock and the level it opens at
      const lvl = localPlayer.level || 1;
      [[slotSkill1, mobileSkill1Icon, s1], [slotSkill2, mobileSkill2Icon, s2], [slotSkill3, mobileSkill3Icon, s3], [slotDash, mobileDashIcon, sd]].forEach(([el, mob, s]) => {
        const req = s && s.reqLevel && lvl < s.reqLevel ? s.reqLevel : 0;
        for (const node of [el, mob && mob.closest ? mob.closest('button, .mobile-skill-btn, .action-slot') : null]) {
          if (!node) continue;
          node.classList.toggle('is-level-locked', !!req);
          if (req) node.dataset.reqLevel = 'Lv' + req; else delete node.dataset.reqLevel;
        }
        if (el && req) el.title = `🔒 ${s.name}: unlocks at Level ${req}. ` + el.title;
      });

      skill1CooldownMax = s1 ? s1.cooldown : 1.4;
      skill2CooldownMax = s2 ? s2.cooldown : 1.8;
      skill3CooldownMax = s3 ? s3.cooldown : 3.6;
      dashCooldownMax = sd ? sd.cooldown : 1.2;

      if (r1.id === 'tempest') skill1CooldownMax = Math.max(0.4, Number((skill1CooldownMax * 0.8).toFixed(1)));
      if (r2.id === 'tempest') skill2CooldownMax = Math.max(0.4, Number((skill2CooldownMax * 0.8).toFixed(1)));
      if (r3.id === 'tempest') skill3CooldownMax = Math.max(0.4, Number((skill3CooldownMax * 0.8).toFixed(1)));
      if (rd.id === 'tempest') dashCooldownMax = Math.max(0.4, Number((dashCooldownMax * 0.8).toFixed(1)));
      if (g1.cdMult !== 1) skill1CooldownMax = Math.max(0.4, Number((skill1CooldownMax * g1.cdMult).toFixed(1)));
      if (g2.cdMult !== 1) skill2CooldownMax = Math.max(0.4, Number((skill2CooldownMax * g2.cdMult).toFixed(1)));
      if (g3.cdMult !== 1) skill3CooldownMax = Math.max(0.4, Number((skill3CooldownMax * g3.cdMult).toFixed(1)));
      if (gd.cdMult !== 1) dashCooldownMax = Math.max(0.4, Number((dashCooldownMax * gd.cdMult).toFixed(1)));
      return;
    }

    if (cls === 'warrior') {
      if (slotSkill1Icon) SkillIcons.apply(slotSkill1Icon, 'whirlwind');
      if (mobileSkill1Icon) SkillIcons.apply(mobileSkill1Icon, 'whirlwind');
      if (slotSkill1) slotSkill1.title = 'Whirlwind Slash [Q] (14 MP) - 360° AoE Physical Spin';

      if (slotSkill2Icon) SkillIcons.apply(slotSkill2Icon, 'earthshaker');
      if (mobileSkill2Icon) SkillIcons.apply(mobileSkill2Icon, 'earthshaker');
      if (slotSkill2) slotSkill2.title = 'Earthshaker Slam [E] (16 MP) - Heavy Ground Slam & Slow';

      if (slotSkill3Icon) SkillIcons.apply(slotSkill3Icon, 'colossus_strike');
      if (mobileSkill3Icon) SkillIcons.apply(mobileSkill3Icon, 'colossus_strike');
      if (slotSkill3) slotSkill3.title = 'Colossus Strike [R] (28 MP) - Titanic Strike & Ground Shockwave';

      if (slotDashIcon) SkillIcons.apply(slotDashIcon, 'blade_charge');
      if (mobileDashIcon) SkillIcons.apply(mobileDashIcon, 'blade_charge');
      if (slotDash) slotDash.title = 'Blade Charge [Shift] (10 MP) - Short Dodge Roll';

      skill1CooldownMax = 1.4;
      skill2CooldownMax = 1.8;
      skill3CooldownMax = 3.6;
      dashCooldownMax = 1.2;
    } else if (cls === 'mage') {
      if (slotSkill1Icon) SkillIcons.apply(slotSkill1Icon, 'firestorm');
      if (mobileSkill1Icon) SkillIcons.apply(mobileSkill1Icon, 'firestorm');
      if (slotSkill1) slotSkill1.title = 'Firestorm Meteor [Q] (22 MP) - Apocalyptic Meteor & Burn DoT';

      if (slotSkill2Icon) SkillIcons.apply(slotSkill2Icon, 'frost_nova');
      if (mobileSkill2Icon) SkillIcons.apply(mobileSkill2Icon, 'frost_nova');
      if (slotSkill2) slotSkill2.title = 'Frost Nova [E] (18 MP) - Freezing Frost Ring & 50% Chill Slow';

      if (slotSkill3Icon) SkillIcons.apply(slotSkill3Icon, 'black_hole');
      if (mobileSkill3Icon) SkillIcons.apply(mobileSkill3Icon, 'black_hole');
      if (slotSkill3) slotSkill3.title = 'Singularity Black Hole [R] (35 MP) - Gravitational Vortex';

      if (slotDashIcon) SkillIcons.apply(slotDashIcon, 'arcane_blink');
      if (mobileDashIcon) SkillIcons.apply(mobileDashIcon, 'arcane_blink');
      if (slotDash) slotDash.title = 'Arcane Blink [Shift] (15 MP) - Teleport & Break Crowd Control';

      skill1CooldownMax = 1.8;
      skill2CooldownMax = 1.6;
      skill3CooldownMax = 4.8;
      dashCooldownMax = 1.4;
    } else if (cls === 'rogue') {
      if (slotSkill1Icon) SkillIcons.apply(slotSkill1Icon, 'fan_of_knives');
      if (mobileSkill1Icon) SkillIcons.apply(mobileSkill1Icon, 'fan_of_knives');
      if (slotSkill1) slotSkill1.title = 'Fan of Knives [Q] (14 MP) - 360° Lethal Dagger Flurry & High Crit';

      if (slotSkill2Icon) SkillIcons.apply(slotSkill2Icon, 'toxic_bomb');
      if (mobileSkill2Icon) SkillIcons.apply(mobileSkill2Icon, 'toxic_bomb');
      if (slotSkill2) slotSkill2.title = 'Toxic Smoke Bomb [E] (16 MP) - Chemical Fog & Poison DoT';

      if (slotSkill3Icon) SkillIcons.apply(slotSkill3Icon, 'death_blossom');
      if (mobileSkill3Icon) SkillIcons.apply(mobileSkill3Icon, 'death_blossom');
      if (slotSkill3) slotSkill3.title = 'Death Blossom [R] (30 MP) - 360° Lethal Dagger Spiral';

      if (slotDashIcon) SkillIcons.apply(slotDashIcon, 'shadow_dash');
      if (mobileDashIcon) SkillIcons.apply(mobileDashIcon, 'shadow_dash');
      if (slotDash) slotDash.title = 'Shadow Dash [Shift] (8 MP) - Swift Phantom Dash & Speed Boost';

      skill1CooldownMax = 1.2;
      skill2CooldownMax = 1.8;
      skill3CooldownMax = 3.4;
      dashCooldownMax = 1.0;
    }
    // (an update-resume runs this before the key bindings below are set up;
    // they refresh the labels themselves once loaded)
    try { refreshKeyLabels(); } catch (_) { }
  }

  // ================= NETWORKING & SOCKET EVENTS =================

  // Audio Context & City BGM Auto-Unlocker on first interaction
  const unlockAudioEngine = () => {
    window.soundEngine.init();
    window.soundEngine.updateZoneBgm(localPlayer ? (localPlayer.zone || 'town') : 'login');
  };
  window.addEventListener('pointerdown', unlockAudioEngine, { once: true });
  window.addEventListener('keydown', unlockAudioEngine, { once: true });

  // Account Authentication Listeners
  socket.on('account_register_response', (res) => {
    hideAuthLoading(false, () => {
      if (res.success && res.account) {
        try {
          localStorage.setItem('slophero_saved_user', res.account.username);
        } catch (_) { }
        displayCharacterCard(res.account, res.token);
        window.soundEngine.playLevelUp();
      } else {
        showAuthAlert(res.message || 'การสมัครสมาชิกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
        window.soundEngine.playUpgradeFail();
      }
    });
  });

  socket.on('account_login_response', (res) => {
    hideAuthLoading(false, () => {
      if (res.success && res.account) {
        try {
          localStorage.setItem('slophero_saved_user', res.account.username);
        } catch (_) { }
        displayCharacterCard(res.account, res.token);
        window.soundEngine.playCoin();
      } else {
        showAuthAlert(res.message || 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
        window.soundEngine.playUpgradeFail();
      }
    });
  });

  // The server sends its client-files version on every connection. Same
  // version: rejoin the world as before. New version (an update restarted the
  // server): reload to get the new files, then re-enter the same character.
  let knownClientVersion = null;
  // Ctrl+W (or closing the tab) mid-game asks "Leave site?" first: browsers do not
  // let a page swallow that shortcut, but they do honour this prompt. Our own
  // update reload skips it.
  let reloadingForUpdate = false;
  window.addEventListener('beforeunload', (e) => {
    if (reloadingForUpdate || !localPlayerId || document.body.classList.contains('pre-login')) return;
    e.preventDefault();
    e.returnValue = '';
  });
  // Browser shortcuts that would pull the player out mid-fight. In-game (and not
  // while typing) the cancellable ones are swallowed: save, bookmark, find, print,
  // reload, history, downloads, view source, caret browsing, back/forward. Ctrl+W /
  // T / N / Tab are reserved by the browser and only reach the page in Game Mode:
  // fullscreen with the Keyboard Lock API (Chrome / Edge; hold Esc to leave).
  const BLOCKED_CTRL_KEYS = new Set(['KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyP', 'KeyR', 'KeyH', 'KeyJ', 'KeyU', 'KeyE', 'KeyK', 'KeyL', 'KeyO', 'KeyB']);
  // Ctrl+Shift+P: performance overlay (per-pass render timings)
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && (e.key === 'P' || e.key === 'p')) {
      e.preventDefault();
      if (renderer && renderer.perfToggle) renderer.perfToggle();
    }
  });
  const BLOCKED_BARE_KEYS = new Set(['F1', 'F3', 'F5', 'F6', 'F7', 'BrowserBack', 'BrowserForward', 'BrowserRefresh', 'BrowserSearch']);
  const RESERVED_CTRL_KEYS = new Set(['KeyW', 'KeyT', 'KeyN', 'Tab', 'PageUp', 'PageDown']);
  const isTypingTarget = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  const inWorld = () => !!localPlayerId && !document.body.classList.contains('pre-login');
  let gameModeOn = false;
  const keyboardLock = navigator.keyboard && navigator.keyboard.lock ? navigator.keyboard : null;
  const btnGameMode = document.getElementById('btnGameMode');
  if (btnGameMode && !document.fullscreenEnabled) btnGameMode.style.display = 'none';

  async function setGameMode(on) {
    try {
      if (on) {
        if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        // no key list: lock everything, so Ctrl+W / Ctrl+T / Esc all come to the game
        if (keyboardLock) await keyboardLock.lock();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.warn('Game mode:', err);
    }
  }
  document.addEventListener('fullscreenchange', () => {
    gameModeOn = !!document.fullscreenElement;
    if (!gameModeOn && keyboardLock) keyboardLock.unlock();
    if (btnGameMode) {
      btnGameMode.classList.toggle('active', gameModeOn);
      const label = btnGameMode.querySelector('.game-mode-label');
      if (label) label.textContent = gameModeOn ? 'Exit Game Mode [F10]' : 'Game Mode [F10]';
    }
  });
  if (btnGameMode) btnGameMode.addEventListener('click', () => setGameMode(!gameModeOn));

  window.addEventListener('keydown', (e) => {
    if (!inWorld() || isTypingTarget(e.target)) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.code === 'F10' && !ctrl && !e.altKey) {
      e.preventDefault();
      setGameMode(!gameModeOn);
      return;
    }
    if (ctrl && (BLOCKED_CTRL_KEYS.has(e.code) || RESERVED_CTRL_KEYS.has(e.code))) e.preventDefault();
    else if (!ctrl && !e.altKey && BLOCKED_BARE_KEYS.has(e.code)) e.preventDefault();
    else if (e.altKey && (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'Home')) e.preventDefault();
  }, true);

  socket.on('server_version', (version) => {
    if (knownClientVersion && version !== knownClientVersion) {
      try {
        if (authenticatedAccount && authenticatedAccount.token && joinedSlot !== null) {
          sessionStorage.setItem('slop_update_resume', JSON.stringify({ account: authenticatedAccount, slot: joinedSlot }));
        }
      } catch (_) { }
      reloadingForUpdate = true;
      location.reload();
      return;
    }
    knownClientVersion = version;
    if (authenticatedAccount && authenticatedAccount.token && joinedSlot !== null) {
      socket.emit('join_game', { token: authenticatedAccount.token, slot: joinedSlot });
    } else if (localPlayer && localPlayer.name) {
      socket.emit('join_game', { name: localPlayer.name, characterClass: localPlayer.characterClass });
    }
  });

  const reconnectOverlay = document.getElementById('reconnectOverlay');
  const reconnectTitle = document.getElementById('reconnectTitle');
  socket.on('server_restarting', () => {
    if (reconnectTitle) reconnectTitle.textContent = 'Updating server...';
  });
  socket.on('disconnect', () => {
    if (joinedSlot === null || !reconnectOverlay) return;
    reconnectOverlay.classList.add('active');
  });

  socket.on('init_game', (data) => {
    // in the world now: show the canvas and HUD, drop the login scene (login.css)
    if (authModal) authModal.style.display = 'none';
    hideAuthLoading(false);
    document.body.classList.remove('pre-login');
    if (reconnectOverlay) reconnectOverlay.classList.remove('active');
    if (reconnectTitle) reconnectTitle.textContent = 'Connection lost';
    localPlayerId = data.playerId;
    spCatalog = data.spCatalog || null;
    window.SP_CATALOG = spCatalog;
    if (data.wingSkins) window.WING_SKINS = data.wingSkins;
    enhanceRules = data.enhanceRules || null;
    gameState.map = data.map;
    gameState.players = data.players;
    gameState.mobs = data.mobs;
    gameState.groundItems = data.groundItems;
    shopItemsCatalog = data.shopItems || [];
    passiveTreeData = data.passiveTree || null;
    if (data.allSkillsCatalog) {
      allSkillsCatalog = data.allSkillsCatalog;
    } else if (data.allSkills) {
      if (Array.isArray(data.allSkills.warrior)) {
        allSkillsCatalog = data.allSkills;
      } else {
        const skillsArr = Object.values(data.allSkills);
        allSkillsCatalog = {
          warrior: skillsArr.filter(s => s.class === 'warrior').sort((a, b) => (a.reqLevel || 1) - (b.reqLevel || 1)),
          mage: skillsArr.filter(s => s.class === 'mage').sort((a, b) => (a.reqLevel || 1) - (b.reqLevel || 1)),
          rogue: skillsArr.filter(s => s.class === 'rogue').sort((a, b) => (a.reqLevel || 1) - (b.reqLevel || 1))
        };
      }
    } else {
      allSkillsCatalog = {};
    }
    skillRunesCatalog = data.skillRunes || {};
    supportGemsCatalog = data.supportGemsCatalog || null;
    window.SupportGemsCatalog = supportGemsCatalog;
    weaponAbilities = data.weaponAbilities || {};
    window.WeaponAbilities = weaponAbilities; // read by tooltip.js
    window.ArmorSets = data.armorSets || {};  // armor set bonuses, read by tooltip.js
    window.RuneCatalog = data.runeCatalog || {};   // every rune: effect and weapon / armor fit
    window.SocketMax = data.socketMax || { weapon: 4, armor: 2 };
    if (window.Crafting) window.Crafting.setCatalog(data.crafting);
    if (data.dungeonMods) dungeonModCatalog = data.dungeonMods;
    if (data.dungeonFeatures && window.DungeonFeatures) window.DungeonFeatures.setCatalog(data.dungeonFeatures);
    window.ArmorSetPieceNames = data.itemNames || {};
    window.getLocalPlayer = () => localPlayer;
    window.RiftUI.setCatalog(data.riftCatalog);

    localPlayer = data.player;
    updatePlayerHUD(localPlayer);
    setupClassSkillHUD(localPlayer.characterClass);
    if (myEffects.trail) sendEffects();          // your saved trail follows you into the world
    requestAdminCatalog();
    renderShopBuyList();
    renderInventoryGrid();
    renderer.setCameraTarget(localPlayer.x, localPlayer.y);

    // City BGM update
    window.soundEngine.updateZoneBgm(localPlayer.zone || 'town');
  });

  // Chests are looted per player: a chest is "opened" only if we opened it
  function withOwnChestState(chests) {
    return (chests || []).map(c => ({ ...c, opened: !!(c.openedBy && c.openedBy.includes(socket.id)) }));
  }

  // ---------------------------------------------------------------- dimension warp
  // Plays when you arrive somewhere new (dungeon floor, field zone, town, the Rift): the screen is
  // covered by a swirling star tunnel that opens like an iris onto the new place, with a title card.
  const WARP_THEMES = {
    dungeon: { a: '#12062a', b: '#3b1470', arm: '#a855f7', glow: '#e9d5ff', star: '#c4b5fd', tag: 'DIMENSION' },
    rift: { a: '#1f0636', b: '#6b1d8f', arm: '#e879f9', glow: '#fdf4ff', star: '#f0abfc', tag: 'THE RIFT' },
    town: { a: '#2a1a06', b: '#7a4f12', arm: '#fbbf24', glow: '#fffbeb', star: '#fde68a', tag: 'SANCTUARY' },
    frostfell: { a: '#04182c', b: '#0e4c7c', arm: '#38bdf8', glow: '#f0f9ff', star: '#bae6fd', tag: 'FROZEN REALM' },
    field: { a: '#04200f', b: '#0f5a2c', arm: '#4ade80', glow: '#f0fdf4', star: '#bbf7d0', tag: 'WILDS' }
  };
  let warpState = null;
  function playDimensionWarp(data, title) {
    const kind = data.rift ? 'rift' : data.zone === 'dungeon' ? 'dungeon' : data.zone === 'town' ? 'town'
      : data.zone === 'frostfell' ? 'frostfell' : 'field';
    const T = WARP_THEMES[kind];
    if (warpState) warpState.stop();
    const cv = document.createElement('canvas');
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:4500;pointer-events:none;';
    const label = document.createElement('div');
    label.style.cssText = 'position:fixed;left:0;right:0;top:40%;z-index:4501;pointer-events:none;text-align:center;opacity:0;' +
      'font-family:var(--font-title-px, "Press Start 2P", monospace);color:#fff;text-shadow:0 3px 0 #000,0 0 18px ' + T.arm + ';';
    label.innerHTML = '<div style="font-size:13px;letter-spacing:6px;color:' + T.star + ';margin-bottom:10px;">' + T.tag +
      (data.floorLevel && kind === 'dungeon' ? ' ' + data.floorLevel : '') + '</div><div style="font-size:30px;">' + escapeHtml(title || '') + '</div>';
    document.body.appendChild(cv);
    document.body.appendChild(label);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.width = Math.round(window.innerWidth * dpr), H = cv.height = Math.round(window.innerHeight * dpr);
    const g = cv.getContext('2d');
    const cx = W / 2, cy = H / 2, maxR = Math.hypot(cx, cy) * 1.05;
    const HOLD = 0.3, OPEN = 0.95, TOTAL = HOLD + OPEN + 0.15;
    const streaks = Array.from({ length: 140 }, (_, i) => ({ a: (i / 140) * Math.PI * 2 + Math.random() * 0.04, s: 0.4 + Math.random() * 1.2, o: Math.random(), w: 1 + Math.random() * 2 }));
    const t0 = performance.now();
    let raf = 0, dead = false;
    const stop = () => { if (dead) return; dead = true; cancelAnimationFrame(raf); cv.remove(); label.remove(); if (warpState && warpState.stop === stop) warpState = null; };
    warpState = { stop };
    const frame = () => {
      if (dead) return;
      const t = (performance.now() - t0) / 1000;
      if (t >= TOTAL) { stop(); return; }
      const open = Math.max(0, Math.min(1, (t - HOLD) / OPEN)), eased = 1 - Math.pow(1 - open, 3);
      const spin = t * 2.2 + open * 3;
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, W, H);
      // the dimension's sky
      const bg = g.createRadialGradient(cx, cy, 0, cx, cy, maxR);
      bg.addColorStop(0, T.b); bg.addColorStop(1, T.a);
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      // spiral arms turning into the centre
      g.lineCap = 'round';
      for (let arm = 0; arm < 5; arm++) {
        g.beginPath();
        for (let k = 0; k <= 60; k++) {
          const r = (k / 60) * maxR, a = spin + arm * (Math.PI * 2 / 5) + (k / 60) * 5.2 - (1 - (k / 60)) * 0.0;
          const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.8;
          if (k) g.lineTo(x, y); else g.moveTo(x, y);
        }
        g.strokeStyle = T.arm; g.globalAlpha = 0.22; g.lineWidth = 18 * dpr; g.stroke();
        g.globalAlpha = 0.45; g.lineWidth = 5 * dpr; g.stroke();
      }
      // stars streaking outward past the camera
      g.globalAlpha = 1;
      for (const s of streaks) {
        const p = (s.o + t * s.s * 0.9) % 1, r0 = Math.pow(p, 2.2) * maxR, r1 = Math.pow(Math.min(1, p + 0.07 + p * 0.12), 2.2) * maxR;
        g.beginPath();
        g.moveTo(cx + Math.cos(s.a) * r0, cy + Math.sin(s.a) * r0);
        g.lineTo(cx + Math.cos(s.a) * r1, cy + Math.sin(s.a) * r1);
        g.strokeStyle = T.star; g.globalAlpha = Math.min(1, p * 1.6) * 0.9; g.lineWidth = s.w * dpr * (0.4 + p); g.stroke();
      }
      g.globalAlpha = 1;
      // the iris: a hole that opens onto the new world, ringed by a bright glowing edge
      if (open > 0) {
        const r = eased * maxR;
        g.globalCompositeOperation = 'lighter';
        const ring = g.createRadialGradient(cx, cy, Math.max(0, r - 60 * dpr), cx, cy, r + 14 * dpr);
        ring.addColorStop(0, 'rgba(255,255,255,0)'); ring.addColorStop(0.75, T.glow); ring.addColorStop(1, 'rgba(255,255,255,0)');
        g.globalAlpha = 1 - open * 0.6;
        g.fillStyle = ring;
        g.beginPath(); g.arc(cx, cy, r + 14 * dpr, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'destination-out';
        const hole = g.createRadialGradient(cx, cy, Math.max(0, r - 40 * dpr), cx, cy, r);
        hole.addColorStop(0, 'rgba(0,0,0,1)'); hole.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = hole;
        g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
      }
      // title card: fades in while the tunnel spins, out as the iris finishes opening
      label.style.opacity = String(Math.max(0, Math.min(1, (t - 0.12) / 0.2, (TOTAL - 0.1 - t) / 0.35)));
      label.style.transform = 'scale(' + (1 + (1 - Math.min(1, t / 0.5)) * 0.12) + ')';
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- destructible field props
  // The server breaks a prop after a few hits and grows it back 20 s later; we hide / show it and
  // play the chips and dust.
  const PROP_DEBRIS = {
    oak_tree: ['earth', 'poison'], pine_tree: ['earth', 'poison'], snow_pine: ['earth', 'ice'], dead_tree: ['earth', 'dust'],
    boulder: ['earth', 'dust'], stone_pillar: ['earth', 'dust'], frost_monolith: ['ice', 'earth'], ice_crystal: ['ice', 'spark'],
    giant_mushroom: ['poison', 'dust'], cactus: ['poison', 'dust']
  };
  function propDebris(type, x, y, count, big) {
    if (!renderer) return;
    const [a, b] = PROP_DEBRIS[type] || ['earth', 'dust'];
    renderer.addParticles(x, y, a, Math.ceil(count * 0.6), { speed: big ? 2.4 : 1.6, z: 0.5 });
    renderer.addParticles(x, y, b, Math.floor(count * 0.4), { speed: big ? 2 : 1.2, z: 0.3 });
  }
  socket.on('prop_hit', (d) => {
    if (!d) return;
    propDebris(d.type, d.x, d.y, 4, false);
    if (window.soundEngine && window.soundEngine.playHit) window.soundEngine.playHit();
  });
  socket.on('prop_state', (d) => {
    if (!d) return;
    const o = ((gameState.map && gameState.map.obstacles) || []).find(p => p.id === d.id);
    if (o) { if (d.destroyed) o.destroyed = true; else delete o.destroyed; }
    if (d.destroyed) {
      propDebris(d.type, d.x, d.y, 16, true);
      if (renderer) renderer.triggerScreenShake(3, 0.08);
    } else if (renderer) {
      renderer.addParticles(d.x, d.y, 'spark', 6, { speed: 1, z: 0.4 });   // it grows back with a little glint
    }
  });
  socket.on('field_feature_state', (d) => {
    if (!d) return;
    const o = ((gameState.map && gameState.map.obstacles) || []).find(p => p.id === d.id);
    if (o) {
      if (d.opened !== undefined) o.opened = d.opened;
      if (d.used !== undefined) o.used = d.used;
    }
  });

  socket.on('zone_change', (data) => {
    window.RiftUI.onZoneChange(data);
    gameState.map = data.map;
    gameState.players = data.players || [];
    gameState.mobs = data.mobs || [];
    gameState.groundItems = data.groundItems || [];
    gameState.chests = withOwnChestState(data.chests);

    if (data.player) {
      localPlayer = data.player;
      updatePlayerHUD(localPlayer);
      renderer.setCameraTarget(localPlayer.x, localPlayer.y);
      renderer.camera.x = renderer.camera.targetX;
      renderer.camera.y = renderer.camera.targetY;
    }
    cancelPortalCast();
    syncPlayerPortalObstacle();

    // City BGM update when entering town or dungeon
    window.soundEngine.updateZoneBgm(data.zone || (localPlayer && localPlayer.zone) || 'town');

    if (zoneIcon && zoneText) {
      if (data.rift) {
        zoneIcon.dataset.pxi = 'whirl';
        zoneText.textContent = 'The Eternal Rift';
        window.soundEngine.playSkillWhoosh();
      } else if (data.zone === 'dungeon') {
        const floorName = (data.map && data.map.name) ? data.map.name : `Dungeon Floor ${data.floorLevel || 1}`;
        const floorIcon = (data.map && data.map.icon) ? data.map.icon : 'whirl';
        zoneIcon.dataset.pxi = floorIcon;
        zoneText.textContent = `B${data.floorLevel || 1}: ${floorName}`;
        window.soundEngine.playSkillWhoosh();
      } else if (data.zone === 'frostfell') {
        zoneIcon.dataset.pxi = 'snow';
        zoneText.textContent = `Frostfell Peaks${data.zoneLevel ? ' (' + data.zoneLevel + ')' : ''}`;
        window.soundEngine.playFrostNova();
      } else if (data.zoneName) {
        zoneIcon.dataset.pxi = 'compass';
        zoneText.textContent = `${data.zoneName}${data.zoneLevel ? ' (' + data.zoneLevel + ')' : ''}`;
        window.soundEngine.playSkillWhoosh();
      } else {
        zoneIcon.dataset.pxi = 'castle';
        zoneText.textContent = 'Town of Slop Hero';
        window.soundEngine.playLevelUp();
      }
    }

    // Field raid / world boss widget: show while a raid boss is up in this zone
    if (data.raid && data.raid.active) {
      showRaidWidget(data.raid);
    } else {
      hideRaidWidget();
    }

    // arriving in a new dimension
    try { playDimensionWarp(data, zoneText ? zoneText.textContent : ''); } catch (err) { /* cosmetic only */ }
  });

  // ---------------------------------------------------------------- field raid / world boss
  const raidPanel = document.getElementById('raidPanel');
  const raidNameEl = document.getElementById('raidName');
  const raidHpFill = document.getElementById('raidHpFill');
  const raidTimerEl = document.getElementById('raidTimer');
  const raidDmgRow = document.getElementById('raidDmgRow');
  const raidCountEl = document.getElementById('raidCount');
  const raidYouEl = document.getElementById('raidYou');

  function hideRaidWidget() {
    if (raidPanel) raidPanel.style.display = 'none';
  }

  function showRaidWidget(info) {
    if (!raidPanel) return;
    raidPanel.style.display = 'block';
    if (raidNameEl) raidNameEl.textContent = `${info.name || 'Raid Boss'}${info.level ? ` (Lv. ${info.level})` : ''}`;
    const pct = info.maxHp ? Math.max(0, Math.min(100, (info.hp / info.maxHp) * 100)) : 100;
    if (raidHpFill) raidHpFill.style.width = `${pct}%`;
    if (raidTimerEl) {
      raidTimerEl.textContent = info.endsIn != null && info.endsIn >= 0
        ? `⏳ ${Math.floor(info.endsIn / 60)}:${String(Math.floor(info.endsIn % 60)).padStart(2, '0')}`
        : '';
    }
    const top = info.top || [];
    const medals = ['🥇', '🥈', '🥉'];
    let html = '';
    top.slice(0, 3).forEach((r, i) => {
      const me = r.id === localPlayerId ? ' rd-you' : '';
      html += `<div class="rd-line rd-${i + 1}${me}">${medals[i]} ${escapeHtml(r.name)}<span>${r.dmg.toLocaleString()}</span></div>`;
    });
    if (raidDmgRow) raidDmgRow.innerHTML = html;
    if (raidCountEl) raidCountEl.textContent = `${info.count || 0} Raider${(info.count || 0) === 1 ? '' : 's'}`;
    if (raidYouEl) {
      const myIdx = top.findIndex(r => r.id === localPlayerId);
      raidYouEl.textContent = myIdx >= 0
        ? `You: #${myIdx + 1} · ${top[myIdx].dmg.toLocaleString()} dmg`
        : 'Strike the boss to enter the board!';
    }
  }

  socket.on('raid_spawn', (data) => showRaidWidget(data));
  socket.on('raid_leaderboard', (data) => showRaidWidget(data));
  socket.on('raid_gone', () => hideRaidWidget());
  socket.on('raid_reward', (data) => {
    if (!data) return;
    const parts = [
      data.gold ? `+${data.gold.toLocaleString()} Gold` : null,
      data.exp ? `+${data.exp.toLocaleString()} EXP` : null,
      data.fragments ? `+${data.fragments} Fragments` : null
    ].filter(Boolean);
    appendChatMessage({
      senderClass: 'system',
      text: `🏆 RAID REWARD (${data.label || 'Reward'} ${data.rank}/${data.total}): ${parts.join(', ') || '—'} from [${data.bossName || 'the Raid Boss'}].`
    });
  });

  if (zoneBadge) {
    zoneBadge.style.cursor = 'pointer';
    zoneBadge.title = 'Click to Teleport (Town <-> Dungeon)';
    zoneBadge.addEventListener('click', () => {
      if (!localPlayer) return;
      if (localPlayer.zone === 'town') {
        openDungeonPortalModal();
      } else {
        confirmLeaveDungeon(() => socket.emit('leave_dungeon'));
      }
    });
  }

  socket.on('open_dungeon_portal_modal', () => {
    openDungeonPortalModal();
  });

  socket.on('open_fountain_waypoint_modal', (data) => {
    openFountainWaypointModal(data && data.zones);
  });

  // --- PoE2-style Open Town Portal state & 1.15s channel ---
  let activePlayerPortal = null;
  let portalCastState = null; // { start, duration, startX, startY, raf }
  const PORTAL_CAST_MS = 1150;

  function updatePortalSlotUi() {
    if (!slotTownPortal) return;
    slotTownPortal.classList.toggle('has-portal', !!activePlayerPortal);
    slotTownPortal.classList.toggle('is-casting', !!portalCastState);
    if (activePlayerPortal) {
      slotTownPortal.title = `Open Town Portal [${keyLabel(keyBinds.openPortal)}] — Active portal linked to ${activePlayerPortal.originLabel}`;
    } else {
      slotTownPortal.title = `Open Town Portal [${keyLabel(keyBinds.openPortal)}] — Open a two-way portal between here and Town`;
    }
  }

  function syncPlayerPortalObstacle() {
    if (!gameState.map) return;
    if (!gameState.map.obstacles) gameState.map.obstacles = [];
    gameState.map.obstacles = gameState.map.obstacles.filter(o => o.type !== 'player_portal');
    if (!activePlayerPortal || !localPlayer) return;

    if (localPlayer.zone === 'town') {
      gameState.map.obstacles.push({
        id: activePlayerPortal.id,
        type: 'player_portal',
        isToTown: false,
        x: activePlayerPortal.townX,
        y: activePlayerPortal.townY,
        label: `Return: ${activePlayerPortal.originLabel}`,
        collidable: false
      });
    } else if (localPlayer.zone === activePlayerPortal.originZone) {
      const sameInst = localPlayer.zone === 'dungeon'
        ? (!activePlayerPortal.originDungeonInstId || localPlayer.dungeonInstanceId === activePlayerPortal.originDungeonInstId)
        : (!activePlayerPortal.originFieldInstId || localPlayer.fieldInstanceId === activePlayerPortal.originFieldInstId);
      if (sameInst) {
        gameState.map.obstacles.push({
          id: activePlayerPortal.id,
          type: 'player_portal',
          isToTown: true,
          x: activePlayerPortal.originX,
          y: activePlayerPortal.originY,
          label: 'Town Portal',
          collidable: false
        });
      }
    }
  }

  function cancelPortalCast() {
    if (!portalCastState) return;
    if (portalCastState.raf) cancelAnimationFrame(portalCastState.raf);
    portalCastState = null;
    if (portalCastBar) portalCastBar.style.display = 'none';
    if (portalCastFill) portalCastFill.style.width = '0%';
    updatePortalSlotUi();
  }

  function castOpenTownPortal() {
    if (!localPlayer || localPlayer.isDead) return;
    if (portalCastState) {
      cancelPortalCast();
      return;
    }
    if (localPlayer.zone === 'town') {
      if (activePlayerPortal) {
        const d = Math.hypot(activePlayerPortal.townX - localPlayer.x, activePlayerPortal.townY - localPlayer.y);
        if (d <= PORTAL_USE_RANGE + 0.5) socket.emit('use_player_portal');
        else socket.emit('player_input', { type: 'click_move', x: activePlayerPortal.townX, y: activePlayerPortal.townY });
      } else {
        socket.emit('open_town_portal');
      }
      return;
    }
    // Stop current click-move and start PoE2-style channel
    socket.emit('player_input', { type: 'move', dx: 0, dy: 0 });
    portalCastState = {
      start: performance.now(),
      duration: PORTAL_CAST_MS,
      startX: localPlayer.x,
      startY: localPlayer.y,
      raf: 0
    };
    if (portalCastBar) portalCastBar.style.display = 'block';
    if (portalCastFill) portalCastFill.style.width = '0%';
    updatePortalSlotUi();
    if (window.soundEngine) window.soundEngine.playSkillWhoosh();

    const step = (now) => {
      if (!portalCastState) return;
      if (!localPlayer || localPlayer.isDead || localPlayer.zone === 'town') {
        cancelPortalCast();
        return;
      }
      if (Math.hypot(localPlayer.x - portalCastState.startX, localPlayer.y - portalCastState.startY) > 0.35) {
        cancelPortalCast();
        if (renderer) renderer.addFloatingText(localPlayer.x, localPlayer.y - 0.8, 'Portal cast cancelled', '#94a3b8', 13);
        return;
      }
      const pct = Math.min(1, (now - portalCastState.start) / portalCastState.duration);
      if (portalCastFill) portalCastFill.style.width = `${Math.round(pct * 100)}%`;
      if (pct >= 1) {
        cancelPortalCast();
        socket.emit('open_town_portal');
        if (window.soundEngine) window.soundEngine.playLevelUp();
        return;
      }
      portalCastState.raf = requestAnimationFrame(step);
    };
    portalCastState.raf = requestAnimationFrame(step);
  }

  socket.on('player_portal_update', (data) => {
    activePlayerPortal = (data && data.portal) || null;
    syncPlayerPortalObstacle();
    updatePortalSlotUi();
  });

  // Reusable tick lookup collections & cached Target HUD DOM refs
  const _tickPlayerMap = new Map();
  const _tickIncomingPlayerIds = new Set();
  const _tickMobMap = new Map();
  const _tickIncomingMobIds = new Set();
  const _targetElemBadgeEl = document.getElementById('targetElementBadge');
  const _targetWeakRowEl = document.getElementById('targetWeaknessRow');
  const _ELEM_NAMES = { fire: '🔥 Fire', ice: '❄️ Ice', lightning: '⚡ Lightning', earth: '🌿 Earth', holy: '✨ Holy', dark: '🌑 Dark', neutral: '⚪ Neutral' };
  const _ELEM_ICONS = { fire: '🔥', ice: '❄️', lightning: '⚡', earth: '🌿', holy: '✨', dark: '🌑' };
  let _lastTargetMobId = null;
  let _lastTargetHpPct = -1;
  let _lastTargetNameLvl = '';

  socket.on('game_tick', (tickData) => {
    const incomingPlayers = tickData.players || [];
    _tickPlayerMap.clear();
    for (let i = 0; i < gameState.players.length; i++) {
      const oldP = gameState.players[i];
      _tickPlayerMap.set(oldP.id, oldP);
    }
    _tickIncomingPlayerIds.clear();
    for (let i = 0; i < incomingPlayers.length; i++) {
      const p = incomingPlayers[i];
      _tickIncomingPlayerIds.add(p.id);
      const existing = _tickPlayerMap.get(p.id);
      if (existing) {
        existing.targetX = p.x;
        existing.targetY = p.y;
        existing.facing = p.facing;
        existing.isMoving = p.isMoving;
        existing.hp = p.hp;
        existing.maxHp = p.maxHp;
        existing.mp = p.mp;
        existing.maxMp = p.maxMp;
        existing.shieldHp = p.shieldHp || 0;     // absorb shield (drawn over the HP bar)
        existing.es = p.es || 0;                 // mage Energy Shield
        existing.esMax = p.esMax || 0;
        existing.setCounts = p.setCounts || {};
        existing.level = p.level;
        existing.gold = p.gold;
        existing.speechBubble = p.speechBubble;
        existing.isDead = p.isDead;
        existing.trail = p.trail || null;          // Effects dialog: the trail this hero wears
        existing.statusEffects = p.statusEffects || [];
        // bag / gear / talents only arrive when they change (see broadcastSnapshot)
        if (p.inventory) existing.inventory = p.inventory;
        if (p.equipment) existing.equipment = p.equipment;
        if (p.baseStats) existing.baseStats = p.baseStats;
        existing.dmg = p.dmg;
        existing.mastery = p.mastery;
        existing.def = p.def;
        existing.speed = p.speed;
        if (p.elementResist) existing.elementResist = p.elementResist;
        existing.jobLevel = p.jobLevel;
        existing.spTransformed = p.spTransformed;
        existing.spCardId = p.spCardId;
        existing.spLevel = p.spLevel;
        existing.wingStyle = p.wingStyle || 'auto';   // SP wing wardrobe
        existing.ultCharge = p.ultCharge || 0;
        existing.spToggles = p.spToggles || [];
        existing.buffs = p.buffs || [];
        existing.minions = p.minions;             // Gravelord undead minions (drawn by the renderer)
        existing.skillPoints = p.skillPoints !== undefined ? p.skillPoints : (existing.skillPoints || 0);
        existing.skills = p.skills || existing.skills || {};
        existing.equippedSkills = p.equippedSkills || existing.equippedSkills;
      } else {
        p.targetX = p.x;
        p.targetY = p.y;
        // a tick without the heavy fields: keep what we already know about ourselves
        if (p.id === localPlayerId && localPlayer) {
          for (const k of ['inventory', 'equipment', 'baseStats', 'skills', 'equippedSkills', 'elementResist', 'wingSkins', 'dungeonDepth']) {
            if (p[k] === undefined) p[k] = localPlayer[k];
          }
        }
        gameState.players.push(p);
        _tickPlayerMap.set(p.id, p);
      }
    }
    // Remove players no longer present in O(N)
    if (gameState.players.length !== _tickIncomingPlayerIds.size) {
      let write = 0;
      for (let i = 0; i < gameState.players.length; i++) {
        if (_tickIncomingPlayerIds.has(gameState.players[i].id)) {
          gameState.players[write++] = gameState.players[i];
        }
      }
      gameState.players.length = write;
    }

    if (localPlayer) {
      const isTown = localPlayer.zone === 'town';
      const isDungeonZone = localPlayer.zone === 'dungeon';
      const incomingMobs = isTown ? (tickData.townMobs || [])
        : isDungeonZone ? (tickData.dungeonMobs || [])
          : ((tickData.fieldMobs && tickData.fieldMobs[localPlayer.zone]) || []);

      _tickMobMap.clear();
      for (let i = 0; i < gameState.mobs.length; i++) {
        const oldM = gameState.mobs[i];
        _tickMobMap.set(oldM.id, oldM);
      }
      _tickIncomingMobIds.clear();
      // dungeon ticks are diffs between full refreshes: unchanged mobs are left out
      const mobDiff = isDungeonZone && tickData.dungeonMobsFull === false;
      for (let i = 0; i < incomingMobs.length; i++) {
        const m = incomingMobs[i];
        _tickIncomingMobIds.add(m.id);
        const existingMob = _tickMobMap.get(m.id);
        if (existingMob) {
          existingMob.targetX = m.x;
          existingMob.targetY = m.y;
          existingMob.facing = m.facing;
          // hp dropped -> the monster just got hit: pop the impact slash on it
          if ((m.hp != null) && existingMob.hp !== undefined && m.hp < existingMob.hp && renderer) {
            renderer.queueMobHit(m.id, existingMob.hp - m.hp, m.x, m.y);
          }
          existingMob.hp = m.hp;
          existingMob.maxHp = m.maxHp;
          existingMob.state = m.state;
          existingMob.buffs = m.buffs || [];
          existingMob.isCommander = !!m.isCommander;
          existingMob.auraRadius = m.auraRadius || 0;
          existingMob.hasCommanderBuff = !!m.hasCommanderBuff;
          // mage card states (frozen / stasis, Scorch & Frost stacks)
          existingMob.frozen = m.frozen || 0;
          existingMob.scorch = m.scorch || 0;
          existingMob.frost = m.frost || 0;
        } else if (m.type) {
          // (a delta-only entry for a mob we never got in full waits for the next full one)
          m.targetX = m.x;
          m.targetY = m.y;
          gameState.mobs.push(m);
          _tickMobMap.set(m.id, m);
        }
      }
      if (mobDiff) {
        const goneArr = tickData.dungeonMobsGone;
        if (goneArr && goneArr.length) {
          const gone = new Set(goneArr);
          let write = 0;
          for (let i = 0; i < gameState.mobs.length; i++) {
            const oldM = gameState.mobs[i];
            if (!gone.has(oldM.id)) gameState.mobs[write++] = oldM;
            else {
              if (renderer && localPlayer && Math.hypot(oldM.x - localPlayer.x, oldM.y - localPlayer.y) <= 12) {
                const pKind = oldM.element === 'ice' ? 'ice' : oldM.element === 'fire' ? 'fire' : 'spark';
                renderer.addParticles(oldM.x, oldM.y, pKind, oldM.isElite || oldM.isBoss ? 14 : 7, { speed: 2.3 });
              }
              _tickMobMap.delete(oldM.id);
            }
          }
          gameState.mobs.length = write;
        }
      } else {
        let write = 0;
        for (let i = 0; i < gameState.mobs.length; i++) {
          const oldM = gameState.mobs[i];
          if (_tickIncomingMobIds.has(oldM.id)) gameState.mobs[write++] = oldM;
          else {
            if (renderer && localPlayer && Math.hypot(oldM.x - localPlayer.x, oldM.y - localPlayer.y) <= 10) {
              const pKind = oldM.element === 'ice' ? 'ice' : oldM.element === 'fire' ? 'fire' : 'spark';
              renderer.addParticles(oldM.x, oldM.y, pKind, oldM.isElite || oldM.isBoss ? 14 : 7, { speed: 2.3 });
            }
            _tickMobMap.delete(oldM.id);
          }
        }
        gameState.mobs.length = write;
      }

      if (!isDungeonZone) gameState.chests = [];
      else if (tickData.dungeonChests) gameState.chests = withOwnChestState(tickData.dungeonChests);

      const me = _tickPlayerMap.get(localPlayerId);
      if (me) {
        // fields only our own player_updated carries (not the shared snapshot): keep them
        if (localPlayer && localPlayer !== me) {
          for (const k of ['wingSkins', 'dungeonDepth']) if (localPlayer[k] !== undefined) me[k] = localPlayer[k];
        }
        localPlayer = me;
        updatePlayerHUD(me);
        renderer.setCameraTarget(me.x, me.y);

        if (deathScreen) {
          const dead = !!me.isDead;
          if (deathScreen.classList.contains('active') !== dead) {
            deathScreen.classList.toggle('active', dead);
          }
        }
      }
    }

    // Update target HUD with Elemental Badge and Weaknesses (dirty-checked)
    if (!monsterLockTargetOn) {
      if (selectedTargetId) {
        selectedTargetId = null;
        selectedTargetType = null;
      }
      if (targetHud && targetHud.classList.contains('active')) {
        targetHud.classList.remove('active');
        if (_targetElemBadgeEl) _targetElemBadgeEl.style.display = 'none';
        if (_targetWeakRowEl) _targetWeakRowEl.style.display = 'none';
        _lastTargetMobId = null;
        _lastTargetHpPct = -1;
        _lastTargetNameLvl = '';
      }
    } else if (selectedTargetId && gameState.mobs) {
      const mob = _tickMobMap.get(selectedTargetId);
      if (mob && mob.state !== 'dead') {
        const isNewTarget = _lastTargetMobId !== mob.id;
        if (isNewTarget || !targetHud.classList.contains('active')) {
          targetHud.classList.add('active');
        }
        const nameLvl = `${mob.name} (Lv. ${mob.level})`;
        if (_lastTargetNameLvl !== nameLvl) {
          _lastTargetNameLvl = nameLvl;
          targetName.textContent = nameLvl;
        }
        const hpPct = Math.round((mob.hp / mob.maxHp) * 100);
        if (isNewTarget || _lastTargetHpPct !== hpPct) {
          _lastTargetHpPct = hpPct;
          targetHpFill.style.width = `${hpPct}%`;
          setHpTrail(targetHpTrail, hpPct, isNewTarget || !targetHpTrail || targetHpTrail.__mobId !== mob.id);
          if (targetHpTrail) targetHpTrail.__mobId = mob.id;
        }
        if (isNewTarget) {
          _lastTargetMobId = mob.id;
          const iconKey = mob.isBoss ? 'crown' : mob.isMiniboss ? 'sword' : 'skull';
          if (targetIcon.dataset.pxi !== iconKey) targetIcon.dataset.pxi = iconKey;

          if (_targetElemBadgeEl) {
            const elem = mob.element || 'neutral';
            _targetElemBadgeEl.textContent = _ELEM_NAMES[elem] || elem.toUpperCase();
            _targetElemBadgeEl.className = `target-element-badge elem-${elem}`;
            _targetElemBadgeEl.style.display = 'inline-flex';
          }
          if (_targetWeakRowEl) {
            if (mob.elementResist && Object.keys(mob.elementResist).length > 0) {
              const weaknesses = [];
              const resists = [];
              for (const [k, v] of Object.entries(mob.elementResist)) {
                const icon = _ELEM_ICONS[k] || '';
                if (v < 0) weaknesses.push(`${icon} +${Math.round(Math.abs(v) * 100)}%`);
                else if (v > 0) resists.push(`${icon} -${Math.round(v * 100)}%`);
              }
              let infoText = '';
              if (weaknesses.length > 0) infoText += `Weak: ${weaknesses.join(' ')} `;
              if (resists.length > 0) infoText += `| Resist: ${resists.join(' ')}`;
              _targetWeakRowEl.textContent = infoText.trim();
              _targetWeakRowEl.style.display = infoText ? 'block' : 'none';
            } else {
              _targetWeakRowEl.style.display = 'none';
            }
          }
        }
      } else {
        targetHud.classList.remove('active');
        selectedTargetId = null;
        _lastTargetMobId = null;
        _lastTargetHpPct = -1;
        _lastTargetNameLvl = '';
        if (_targetElemBadgeEl) _targetElemBadgeEl.style.display = 'none';
        if (_targetWeakRowEl) _targetWeakRowEl.style.display = 'none';
      }
    }

    if (onlineCountText) {
      const count = gameState.players.length;
      setText(onlineCountText, `${count} Hero${count > 1 ? 'es' : ''} Online`);
    }
  });

  const _craftingModalEl = document.getElementById('craftingModal');
  // ---- Bottom-Right Loot Toasts & Newly-Obtained Inventory Highlight ----
  const lootToastContainer = document.getElementById('lootToastContainer');
  const newlyObtainedLoot = new Set();
  const _activeLootToasts = new Map(); // mergeKey -> { el, count, timer }

  function lootTrackKey(it) {
    if (!it) return null;
    if (it.uniqueId) return 'u:' + it.uniqueId;
    const id = it.id || it.itemId;
    return id ? 'i:' + id : null;
  }

  function syncNewLootDot() {
    const hasNew = newlyObtainedLoot.size > 0;
    const b1 = document.getElementById('btnOpenInventory');
    const b2 = document.getElementById('mBtnOpenInventory');
    const b3 = document.getElementById('btnQuickMenuBundle');
    if (b1) b1.classList.toggle('has-new-loot', hasNew);
    if (b2) b2.classList.toggle('has-new-loot', hasNew);
    if (b3) b3.classList.toggle('has-new-loot', hasNew);
  }

  function pruneNewLootSet(player) {
    if (!newlyObtainedLoot.size || !player || !player.inventory) return;
    const present = new Set();
    for (const it of player.inventory.items || []) {
      const k = lootTrackKey(it);
      if (k) present.add(k);
    }
    for (const k of Array.from(newlyObtainedLoot)) {
      if (!present.has(k)) newlyObtainedLoot.delete(k);
    }
    syncNewLootDot();
  }

  function markItemNewlyObtained(key) {
    if (!key) return;
    newlyObtainedLoot.add(key);
    syncNewLootDot();
  }

  function showLootToast(t) {
    if (!lootToastContainer || !t) return;
    const kind = t.kind || 'item';
    const rarity = String(t.rarity || 'common').toLowerCase();
    const isGold = kind === 'gold';
    const isSalvage = kind === 'salvage';
    const mergeKey = isGold ? (t.bagged ? 'gold_bag' : 'gold')
      : (isSalvage ? null : (!t.uniqueId && t.itemId ? `item:${t.itemId}:${t.bagged ? 1 : 0}` : null));

    const fmtTitle = (cnt) => {
      if (isGold) return `+${Math.round(cnt).toLocaleString()} Gold`;
      if (isSalvage) return `+${Math.round(t.gold || 0).toLocaleString()}g Salvaged`;
      return `${t.name || 'Item'}${cnt > 1 ? ` ×${cnt}` : ''}`;
    };
    const subLine = isSalvage ? `${t.name || 'Gear'} → Gold`
      : t.bagged ? 'Dungeon Bag (Clear Boss to Keep)'
      : t.uniqueEffect ? '★ Chase Unique Obtained!'
      : isGold ? 'Added to Purse' : 'Added to Inventory';

    if (mergeKey && _activeLootToasts.has(mergeKey)) {
      const rec = _activeLootToasts.get(mergeKey);
      rec.count += (t.count || 1);
      const nameEl = rec.el.querySelector('.loot-toast-name');
      if (nameEl) nameEl.textContent = fmtTitle(rec.count);
      rec.el.classList.remove('is-pop', 'is-leaving');
      void rec.el.offsetWidth;
      rec.el.classList.add('is-pop');
      clearTimeout(rec.timer);
      rec.timer = setTimeout(() => dismissToast(rec, mergeKey), 3800);
      return;
    }

    const el = document.createElement('div');
    el.className = `loot-toast rarity-${rarity}${isGold ? ' is-gold' : ''}${isSalvage ? ' is-salvage' : ''}`;
    const iconHtml = window.PixelIcons
      ? (t.iconKey ? PixelIcons.html(t.iconKey) : PixelIcons.itemHtml({ id: t.itemId, name: t.name, slot: t.slot, type: t.type }))
      : '';
    el.innerHTML = `
      <span class="loot-toast-ico rarity-${isGold ? 'legendary' : rarity}">${iconHtml}</span>
      <span class="loot-toast-body">
        <span class="loot-toast-name">${escapeHtml(fmtTitle(t.count || 1))}</span>
        <span class="loot-toast-sub">${escapeHtml(subLine)}</span>
      </span>`;
    lootToastContainer.appendChild(el);

    // Cap visible toasts to 5 so combat never gets crowded
    while (lootToastContainer.children.length > 5) {
      const oldest = lootToastContainer.firstElementChild;
      if (oldest) oldest.remove();
    }

    const rec = { el, count: t.count || 1, timer: null };
    const dismissToast = (r, mk) => {
      if (mk && _activeLootToasts.get(mk) === r) _activeLootToasts.delete(mk);
      r.el.classList.add('is-leaving');
      setTimeout(() => r.el.remove(), 300);
    };
    if (mergeKey) _activeLootToasts.set(mergeKey, rec);
    rec.timer = setTimeout(() => dismissToast(rec, mergeKey), 3800);
  }

  socket.on('loot_toast', (data) => {
    if (!data) return;
    showLootToast(data);
    if (data.kind === 'item' && !data.bagged && !data.isQuickPotion) {
      const key = data.uniqueId ? ('u:' + data.uniqueId) : (data.itemId ? ('i:' + data.itemId) : null);
      markItemNewlyObtained(key);
      if (inventoryModal && inventoryModal.style.display === 'flex') renderInventoryGrid();
    }
  });

  socket.on('player_updated', (updatedPlayer) => {
    if (updatedPlayer.role === 'admin' && !adminCatalog) requestAdminCatalog();
    localPlayer = updatedPlayer;
    pruneNewLootSet(localPlayer);
    updatePlayerHUD(localPlayer);
    setupClassSkillHUD(localPlayer.characterClass);
    if (inventoryModal && inventoryModal.style.display === 'flex') renderInventoryGrid();
    if (shopModal && shopModal.style.display === 'flex') {
      renderShopSellList();
      if (tabShopBuy && tabShopBuy.classList.contains('active')) renderShopBuyList();
    }
    if (enchanterModal && enchanterModal.style.display === 'flex') renderEnchanter();
    if (attrModal && attrModal.style.display === 'flex') renderAttrSmith();
    if (window.Crafting && _craftingModalEl && _craftingModalEl.style.display === 'flex') window.Crafting.render();
    if (shopPlayerGold) setText(shopPlayerGold, (localPlayer.gold || 0).toLocaleString());
    if (skillTreeModal && skillTreeModal.style.display === 'flex') {
      if (activeSkillsModalTab === 'loadout') {
        renderCustomSkillLoadout();
      } else {
        renderSkillTree();
      }
    }
  });

  socket.on('skill_tree_updated', (data) => {
    if (localPlayer) {
      localPlayer.skillPoints = data.skillPoints;
      localPlayer.skills = data.skills;
    }
    renderSkillTree();
  });

  socket.on('custom_skills_updated', (data) => {
    if (localPlayer) {
      localPlayer.equippedSkills = data.equippedSkills;
      setupClassSkillHUD(localPlayer.characterClass);
      if (skillTreeModal && skillTreeModal.style.display === 'flex' && activeSkillsModalTab === 'loadout') {
        renderCustomSkillLoadout();
      }
    }
  });

  socket.on('salvage_result', (res) => {
    if (!res) return;
    if (!res.ok) {
      if (renderer && localPlayer) renderer.addFloatingText(localPlayer.x, localPlayer.y - 0.8, res.message || 'Cannot salvage', '#ef4444', 14);
      return;
    }
    if (window.soundEngine && window.soundEngine.playRareDropChime) window.soundEngine.playRareDropChime('rare');
    if (inventoryModal && inventoryModal.style.display === 'flex') renderInventoryGrid();
  });

  socket.on('item_dropped', (item) => {
    if (localPlayer && item.zone === localPlayer.zone && gameState.groundItems) {
      if (!gameState.groundItems.some(i => i.id === item.id)) {
        gameState.groundItems.push(item);
      }
      const rarity = (item.customItemData && item.customItemData.rarity) || item.rarity || '';
      if (window.soundEngine && window.soundEngine.playRareDropChime &&
          (rarity === 'rare' || rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic' || rarity === 'divine')) {
        window.soundEngine.playRareDropChime(rarity);
      }
    }
  });

  // Killstreak HUD state (updated by 'killstreak' socket event, ticked in gameLoop)
  const _ksHud = document.getElementById('killstreakHud');
  const _ksLabel = document.getElementById('killstreakLabel');
  const _ksCount = document.getElementById('killstreakCount');
  const _ksBonus = document.getElementById('killstreakBonus');
  const _ksFill = document.getElementById('killstreakFill');
  let _ksActive = 0;
  let _ksUntil = 0;
  let _ksDuration = 8000;
  let _ksVisible = false;

  socket.on('killstreak', (data) => {
    if (!data || !data.count) return;
    _ksActive = data.count;
    _ksDuration = data.durationMs || 8000;
    _ksUntil = performance.now() + _ksDuration;
    if (_ksHud) {
      const t4 = _ksActive >= 35, t3 = _ksActive >= 20, t2 = _ksActive >= 10;
      _ksHud.classList.toggle('ks-t2', t2 && !t3);
      _ksHud.classList.toggle('ks-t3', t3 && !t4);
      _ksHud.classList.toggle('ks-t4', t4);
      if (_ksLabel) _ksLabel.textContent = t4 ? 'GODLIKE' : t3 ? 'UNSTOPPABLE' : t2 ? 'RAMPAGE' : _ksActive >= 5 ? 'STREAK' : 'COMBO';
      if (_ksCount) _ksCount.textContent = `x${_ksActive}`;
      if (_ksBonus) {
        const dmg = t4 ? 22 : t3 ? 15 : t2 ? 10 : _ksActive >= 5 ? 5 : 0;
        const exp = t4 ? 20 : t3 ? 15 : t2 ? 10 : _ksActive >= 5 ? 5 : 0;
        _ksBonus.textContent = dmg ? `+${dmg}% DMG · +${exp}% EXP` : 'Keep killing to build bonus';
      }
      if (!_ksVisible) {
        _ksHud.style.display = 'flex';
        _ksVisible = true;
      }
    }
  });

  socket.on('combo_burst', (data) => {
    if (!data || !renderer) return;
    const part = data.kind === 'shatter' ? 'ice' : data.kind === 'overload' ? 'fire' : 'spark';
    renderer.addParticles(data.x, data.y, part, data.kind === 'melt' ? 10 : 18, { speed: 2.6 });
    renderer.addParticles(data.x, data.y, 'spark', 8, { speed: 2.0 });
    if (renderer.aoeRings) {
      renderer.aoeRings.push({ x: data.x, y: data.y, r: data.r || 2.4, life: 0.36, max: 0.36, color: data.color || '#67e8f9' });
    }
    if (data.kind !== 'melt') {
      renderer.triggerScreenShake(data.kind === 'overload' ? 6 : 5, 0.16);
      if (renderer.triggerHitstop) renderer.triggerHitstop(0.03);
    }
    if (window.soundEngine && window.soundEngine.playComboBurst) {
      window.soundEngine.playComboBurst(data.kind);
    }
  });

  socket.on('item_despawned', (data) => {
    gameState.groundItems = gameState.groundItems.filter(i => i.id !== data.itemId);
    if (renderer) renderer.addParticles(data.x, data.y, 'dust', 4);
  });

  socket.on('item_picked', (data) => {
    gameState.groundItems = gameState.groundItems.filter(i => i.id !== data.itemId);
    if (data.pickerId === localPlayerId) {
      window.soundEngine.playCoin();
      if (renderer) renderer.addParticles(localPlayer.x, localPlayer.y, 'gold', 8);
    }
  });

  socket.on('chest_opened', (data) => {
    window.soundEngine.playLevelUp();
    feel('good', 'CHEST OPENED');
    if (gameState.chests) {
      const chest = gameState.chests.find(c => c.id === data.chestId);
      if (chest) chest.opened = true;
    }
  });

  socket.on('entity_attack_fx', (fx) => {
    // Only trigger animation for other players/mobs (local player already triggered client-side with zero latency)
    if (renderer && fx.attackerId !== localPlayerId) {
      renderer.triggerAttackAnimation(fx);
    }
    // every swing (ours too) bursts particles on the enemies it hit
    if (renderer && fx.hits) renderer.addSwingHits(fx);

    if (fx.attackerType === 'player') {
      if (fx.class === 'mage') {
        window.soundEngine.playFireball();
      } else {
        if (fx.hasSweep && window.soundEngine.playSweepingEdge) {
          window.soundEngine.playSweepingEdge();
        } else {
          window.soundEngine.playSlash();
        }
      }
    } else {
      window.soundEngine.playHit();
    }
  });

  // SP card skills: rich elemental + shape SFX dispatch
  function playSpSkillSound(fx) {
    const se = window.soundEngine;
    if (!se) return;
    if (fx.cardId === 'sp_eclipse_reaper') return se.playElementSkill('eclipse', fx.shape);
    if (fx.element && se.playElementSkill) {
      se.playElementSkill(fx.element, fx.shape);
      return;
    }
    if (fx.shape === 'aura') return fx.off ? se.playSkillWhoosh() : se.playBerserk();
    if (fx.skillId === 'wpn_riftwalker_edge') { se.playBlink(); return se.playElementSkill('void', 'blink'); }
    if (fx.shape === 'blink') return se.playBlink();
    if (fx.shape === 'dash') return se.playBladeCharge();
    if (fx.shape === 'pull') return se.playSingularity();
    if (fx.shape === 'buff') return se.playShield();
    return se.playElementSkill('physical', fx.shape);
  }

  // Boss & Elite attack telegraphs: crisp warning chime + impact boom when it lands
  socket.on('boss_telegraph', (t) => {
    if (!renderer) return;
    renderer.addBossTelegraph(t);
    if (!t.quiet && window.soundEngine) {
      if (window.soundEngine.playTelegraphWarning) window.soundEngine.playTelegraphWarning(!!t.isBoss);
      setTimeout(() => { if (window.soundEngine) window.soundEngine.playExplosion(); }, t.delay || 1000);
    }
  });
  socket.on('boss_telegraph_cancel', (d) => { if (renderer && d) renderer.cancelBossTelegraphs(d.bossId); });
  socket.on('boss_stagger', () => {
    if (window.soundEngine && window.soundEngine.playBossStagger) window.soundEngine.playBossStagger();
    if (renderer && renderer.triggerScreenShake) renderer.triggerScreenShake(12, 0.30);
  });
  socket.on('unique_proc', () => {
    if (window.soundEngine && window.soundEngine.playUniqueProc) window.soundEngine.playUniqueProc();
  });

  // ---- Smart Loot Filter & Auto-Salvage Persistence ----
  window.slopLootHideBelow = 0;
  let _autoSalvageBelow = 0;
  try {
    window.slopLootHideBelow = Math.max(0, Math.min(4, parseInt(localStorage.getItem('slop_loot_hide') || '0', 10) || 0));
    _autoSalvageBelow = Math.max(0, Math.min(3, parseInt(localStorage.getItem('slop_auto_salvage') || '0', 10) || 0));
  } catch (_) {}
  function syncLootFilterToServer() {
    if (socket && socket.connected) {
      socket.emit('set_loot_filter', { autoSalvageBelow: _autoSalvageBelow });
    }
  }
  const _lootHideEl = document.getElementById('lootHideSelect');
  const _lootSalvEl = document.getElementById('lootAutoSalvageSelect');
  if (_lootHideEl) {
    _lootHideEl.value = String(window.slopLootHideBelow);
    _lootHideEl.addEventListener('change', () => {
      window.slopLootHideBelow = Math.max(0, Math.min(4, parseInt(_lootHideEl.value, 10) || 0));
      try { localStorage.setItem('slop_loot_hide', String(window.slopLootHideBelow)); } catch (_) {}
    });
  }
  if (_lootSalvEl) {
    _lootSalvEl.value = String(_autoSalvageBelow);
    _lootSalvEl.addEventListener('change', () => {
      _autoSalvageBelow = Math.max(0, Math.min(3, parseInt(_lootSalvEl.value, 10) || 0));
      try { localStorage.setItem('slop_auto_salvage', String(_autoSalvageBelow)); } catch (_) {}
      syncLootFilterToServer();
    });
  }
  socket.on('connect', syncLootFilterToServer);
  socket.on('init_game', syncLootFilterToServer);

  socket.on('skill_fx', (fx) => {
    if (renderer) renderer.addSkillEffect(fx);

    // follow-up beats of variant warrior skills (landings, bursts) get their own sound
    if (fx.type === 'sp_skill' && !fx.playerId) {
      const se = window.soundEngine;
      if (fx.shape === 'jump' && fx.landed) se.playEarthshaker();
      else if (fx.shape === 'spear' && fx.dive) se.playThunder();
      else if (fx.shape === 'rune' && fx.burst) se.playExplosion();
      else if (fx.shape === 'doom' && fx.burst) se.playSingularity();
      else if (fx.shape === 'riposte') se.playShield();
      else if (fx.shape === 'rebirth') se.playFireball();
    }

    // Phantom Shuriken stars / a planted Sky Lance: the next press recalls (dives), cooldown or not
    if (fx.type === 'sp_skill' && (fx.shape === 'shuriken' || fx.shape === 'spear') && fx.ownerId === localPlayerId) {
      if (fx.recall || fx.dive) {
        shurikenRecall = null;
        window.soundEngine.playFanOfKnives();
      } else if (fx.skillSlot) {
        shurikenRecall = { slot: fx.skillSlot, until: performance.now() + (fx.duration || 5) * 1000 - 150 };
      }
    }

    if (fx.playerId === localPlayerId) {
      const slot = fx.skillSlot === 'skill1' ? 'slot1' : fx.skillSlot === 'skill2' ? 'slot2' : fx.skillSlot === 'skill3' ? 'slot3' : fx.skillSlot;
      if (slot === 'slot1') {
        skill1CooldownMax = fx.cooldown || skill1CooldownMax;
        skill1CooldownTimer = skill1CooldownMax;
        skillCooldownTimer = skill1CooldownTimer;
        skillCooldownMax = skill1CooldownMax;
      } else if (slot === 'slot2') {
        skill2CooldownMax = fx.cooldown || skill2CooldownMax;
        skill2CooldownTimer = skill2CooldownMax;
      } else if (slot === 'slot3') {
        skill3CooldownMax = fx.cooldown || skill3CooldownMax;
        skill3CooldownTimer = skill3CooldownMax;
      } else if (slot === 'dash') {
        dashCooldownMax = fx.cooldown || dashCooldownMax;
        dashCooldownTimer = dashCooldownMax;
      } else if (slot === 'weapon') {
        weaponCooldownMax = fx.cooldown || weaponCooldownMax;
        weaponCooldownTimer = weaponCooldownMax;
      } else if (slot === 'ult') {
        // the Signature has no cooldown bar: its charge meter empties instead
        if (localPlayer) localPlayer.ultCharge = 0;
      } else {
        skill1CooldownMax = fx.cooldown || skill1CooldownMax;
        skill1CooldownTimer = skill1CooldownMax;
      }
    }

    if (fx.type === 'sp_skill') {
      if (fx.playerId) playSpSkillSound(fx);
    } else if (fx.type === 'whirlwind') {
      window.soundEngine.playSkillWhoosh();
    } else if (fx.type === 'blade_charge') {
      window.soundEngine.playBladeCharge();
    } else if (fx.type === 'earthshaker' || fx.type === 'colossus_strike' || fx.type === 'war_stomp') {
      window.soundEngine.playEarthshaker();
    } else if (fx.type === 'shield_slam' || fx.type === 'iron_fortress' || fx.type === 'mana_shield') {
      window.soundEngine.playShield();
    } else if (fx.type === 'blood_rage') {
      window.soundEngine.playBerserk();
    } else if (fx.type === 'firestorm' || fx.type === 'pyroblast') {
      window.soundEngine.playExplosion();
    } else if (fx.type === 'frost_nova' || fx.type === 'blizzard') {
      window.soundEngine.playFrostNova();
    } else if (fx.type === 'arcane_blink' || fx.type === 'shadowstep') {
      window.soundEngine.playBlink();
    } else if (fx.type === 'chain_lightning') {
      window.soundEngine.playThunder();
    } else if (fx.type === 'black_hole') {
      window.soundEngine.playSingularity();
    } else if (fx.type === 'fan_of_knives' || fx.type === 'poison_darts') {
      window.soundEngine.playFanOfKnives();
    } else if (fx.type === 'toxic_bomb' || fx.type === 'smoke_screen') {
      window.soundEngine.playToxicBomb();
    } else if (fx.type === 'shadow_dash') {
      window.soundEngine.playShadowDash();
    } else if (fx.type === 'death_blossom') {
      window.soundEngine.playBlossom();
    } else if (fx.type === 'caltrops') {
      window.soundEngine.playShuriken();
    } else {
      window.soundEngine.playSkillWhoosh();
    }
  });

  socket.on('projectile_spawned', (data) => {
    if (renderer && localPlayer && data.zone === localPlayer.zone) renderer.addProjectile(data);
  });

  socket.on('projectile_exploded', (data) => {
    window.soundEngine.playExplosion();
    if (renderer) renderer.explodeProjectile(data);
  });

  // The server batches zone-wide texts (damage numbers) once per tick
  socket.on('floating_texts', (list) => {
    if (!Array.isArray(list)) return;
    for (const d of list) {
      renderer.addFloatingText(d.x, d.y, d.text, d.color, d.size || 16, !!d.crit);
      if (d.crit && renderer.triggerHitstop) renderer.triggerHitstop(0.026);
    }
  });
  socket.on('floating_text', (data) => {
    renderer.addFloatingText(data.x, data.y, data.text, data.color, data.size || 16, !!data.crit);
    if (data.crit) {
      if (renderer.triggerHitstop) renderer.triggerHitstop(0.028);
      if (renderer.triggerScreenShake && localPlayer && Math.hypot(data.x - localPlayer.x, data.y - localPlayer.y) <= 9) {
        renderer.triggerScreenShake(3.2, 0.09);
      }
      if (renderer.addParticles) renderer.addParticles(data.x, data.y, 'spark', 5, { speed: 2.0 });
    }
  });

  // Lobby counters on the login screen: heroes in town and running dungeons
  socket.on('server_stats', (s) => {
    if (!s) return;
    const town = document.getElementById('lobbyTownCount');
    const runs = document.getElementById('lobbyDungeonCount');
    if (town) town.textContent = s.town || 0;
    if (runs) runs.textContent = s.dungeonRuns || 0;
  });
  socket.on('connect', () => socket.emit('server_stats_request'));
  if (socket.connected) socket.emit('server_stats_request');

  // Quick pings: toast + a marker over the caller when they share your zone
  const PING_META = {
    help: ['HELP', '#41a6f6'], moving: ['ON MY WAY', '#a7f070'],
    danger: ['DANGER', '#ef7d57'], thanks: ['THANKS', '#ffcd75']
  };
  socket.on('party_ping', (d) => {
    if (!d || d.fromId === localPlayerId) return;
    const meta = PING_META[d.kind] || PING_META.help;
    if (window.UXFeedback) window.UXFeedback.play('minor', `${d.name}: ${meta[0]}`, { silent: true, color: meta[1] });
    if (renderer && localPlayer && d.zone === localPlayer.zone) {
      renderer.addFloatingText(d.x, d.y - 1.3, meta[0], meta[1], 18);
    }
  });
  window.addEventListener('ux:ping', (e) => {
    const kind = (e.detail && e.detail.kind) || 'help';
    socket.emit('party_ping', { kind });
    const meta = PING_META[kind] || PING_META.help;
    if (window.UXFeedback) window.UXFeedback.play('minor', `PING SENT: ${meta[0]}`, { silent: true, color: meta[1] });
  });

  socket.on('level_up', (data) => {
    if (data.playerId === localPlayerId) {
      window.soundEngine.playLevelUp();
      if (window.UXFeedback) window.UXFeedback.play('great', 'LEVEL UP', { silent: true });
    }
    renderer.addParticles(data.x, data.y, 'level', 30);
  });

  socket.on('reforge_result', (data) => {
    window.soundEngine.playAnvil();
    if (renderer) renderer.triggerScreenShake(data.success ? 8 : 4, 0.22);

    setTimeout(() => {
      if (data.success) {
        window.soundEngine.playUpgradeSuccess();
        feel('great', 'REFORGE SUCCEEDED');
        if (renderer && localPlayer) {
          renderer.addParticles(localPlayer.x, localPlayer.y, 'level', 25);
        }
      } else {
        window.soundEngine.playUpgradeFail();
      }

      if (selectedReforgeTarget) {
        selectedReforgeTarget.item = data.item;
      }
      renderReforgeItemsList();
      renderInventoryGrid();
    }, 180);
  });

  socket.on('chat_broadcast', (msg) => {
    appendChatMessage(msg);
    if (msg && msg.senderClass && msg.senderClass.includes('admin-feedback')) {
      pushAdminLog(msg.text);
      // a successful /op turns the menu on
      if (!adminCatalog && /Admin/.test(msg.text) && msg.text.includes('👑')) requestAdminCatalog();
    }
  });

  // Death Screen & Revival Stone Handling
  const btnUseRevivalStone = document.getElementById('btnUseRevivalStone');
  const revivalStoneCount = document.getElementById('revivalStoneCount');
  const btnUseSuperRevivalStone = document.getElementById('btnUseSuperRevivalStone');
  const superRevivalStoneCount = document.getElementById('superRevivalStoneCount');

  if (btnUseRevivalStone) {
    btnUseRevivalStone.addEventListener('click', () => {
      socket.emit('use_revival_stone');
      window.soundEngine.playLevelUp();
    });
  }
  if (btnUseSuperRevivalStone) {
    btnUseSuperRevivalStone.addEventListener('click', () => {
      socket.emit('use_revival_stone', { super: true });
      window.soundEngine.playLevelUp();
    });
  }

  // Death screen: skip the respawn wait and go back to town now
  const btnRespawnTown = document.getElementById('btnRespawnTown');
  if (btnRespawnTown) {
    btnRespawnTown.addEventListener('click', () => {
      socket.emit('respawn_town');
      btnRespawnTown.disabled = true;
      setTimeout(() => { btnRespawnTown.disabled = false; }, 1200);
    });
  }

  // One button per stone the hero carries: normal (30% HP) and super (100% HP)
  function updateDeathScreenRevivalButton() {
    if (!localPlayer) return;
    const invItems = (localPlayer.inventory && localPlayer.inventory.items) || [];
    const show = (btn, label, id) => {
      if (!btn) return;
      const stone = invItems.find(i => i.id === id);
      const count = stone ? (stone.count || 1) : 0;
      if (label) label.textContent = count;
      btn.style.display = count > 0 ? 'inline-block' : 'none';
    };
    show(btnUseRevivalStone, revivalStoneCount, 'revival_stone');
    show(btnUseSuperRevivalStone, superRevivalStoneCount, 'super_revival_stone');
  }

  socket.on('player_died', (data) => {
    if (data.playerId === localPlayerId) {
      updateDeathScreenRevivalButton();
      if (deathScreen) deathScreen.classList.add('active');
      if (window.UXFeedback) window.UXFeedback.play('bad', 'YOU HAVE FALLEN', { silent: true });
    }
  });

  socket.on('player_respawned', (data) => {
    if (data.playerId === localPlayerId) {
      if (deathScreen) deathScreen.classList.remove('active');
      localAttackUntil = 0;
      if (btnRespawnTown) btnRespawnTown.disabled = false;
    }
  });

  // ================= DUNGEON RUN: LOOT BAG & RESULT =================
  // Chest loot is held by the server until the boss dies; leaving early is a
  // failed run that only keeps part of it.
  let dungeonRunState = { active: false };

  const runBagPanel = document.createElement('div');
  runBagPanel.className = 'dungeon-run-bag hud-panel';
  runBagPanel.style.display = 'none';
  document.body.appendChild(runBagPanel);

  // SP wing wardrobe (wingWardrobe.js)
  if (window.WingWardrobe) {
    window.WingWardrobe.bind(socket, () => localPlayer);
    const wwBtn = document.getElementById('btnWingWardrobe');
    if (wwBtn) wwBtn.addEventListener('click', () => window.WingWardrobe.open());
  }

  if (window.DungeonFeatures) {
    window.DungeonFeatures.bind(socket, { gameState: () => gameState, renderer: () => renderer, localPlayer: () => localPlayer });
  }

  // Shared feedback vocabulary: every door, chest and milestone uses one of four tiers
  const feel = (tier, text) => { if (window.UXFeedback) window.UXFeedback.play(tier, text, { silent: true }); };

  socket.on('dungeon_doors_opened', (data) => {
    const map = gameState.map;
    feel('good', 'DOOR OPENED');
    if (!map || !map.isDungeon || !data || !data.doors) return;
    for (const d of data.doors) {
      if (map.doors) {
        const found = map.doors.find(ed => ed.id === d.id);
        if (found) found.open = true;
      }
      for (const [x, y] of d.tiles) if (map.tiles[y]) map.tiles[y][x] = 4;
      map._tilesVersion = (map._tilesVersion || 0) + 1; // repaint cached ground & minimap
      map.obstacles = (map.obstacles || []).filter(o => o.id !== d.id);
      if (renderer) renderer.addParticles(d.x, d.y, d.boss ? 'fire' : 'gold', 18);
    }
    window.soundEngine.playCoin();
  });

  socket.on('boss_portal_spawned', (data) => {
    if (!data || !data.portal) return;
    const p = data.portal;
    if (gameState.map) {
      if (!gameState.map.obstacles) gameState.map.obstacles = [];
      if (!gameState.map.obstacles.some(o => o.id === p.id)) {
        gameState.map.obstacles.push(p);
      }
    }
    if (renderer) renderer.addParticles(p.x, p.y, 'magic', 30);
    if (window.soundEngine) window.soundEngine.playLevelUp();
  });

  socket.on('player_teleport', (data) => {
    if (!data) return;
    if (!data.id || (localPlayer && data.id === localPlayer.id)) {
      if (localPlayer) {
        localPlayer.x = data.x;
        localPlayer.y = data.y;
        localPlayer.targetX = null;
        localPlayer.targetY = null;
        if (renderer) {
          renderer.camera.x = data.x;
          renderer.camera.y = data.y;
          renderer.addParticles(data.x, data.y, 'magic', 25);
        }
        if (window.soundEngine) window.soundEngine.playBlink();
      }
    } else if (gameState.players) {
      const other = gameState.players.find(p => p.id === data.id);
      if (other) {
        other.x = data.x;
        other.y = data.y;
        other.targetX = null;
        other.targetY = null;
        if (renderer) renderer.addParticles(data.x, data.y, 'magic', 20);
      }
    }
  });

  // A room just opened: its monsters rise out of summoning circles
  socket.on('dungeon_mobs_spawned', (data) => {
    if (renderer && data && data.mobs) renderer.triggerMobSpawn(data.mobs);
  });

  // Run timer: server elapsed time, advanced locally between updates
  let runStartLocal = 0;
  const fmtDuration = (ms) => {
    const sec = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  };
  setInterval(() => {
    if (!dungeonRunState.active || dungeonRunState.cleared) return;
    const el = document.getElementById('runTimerValue');
    if (el) setText(el, fmtDuration(Date.now() - runStartLocal));
  }, 250);

  // Right-side dungeon panel: timer, progress, loot bag and Return to Town
  socket.on('dungeon_run_update', (data) => {
    dungeonRunState = data || { active: false };
    if (renderer) renderer.dungeonClearedRooms = new Set(dungeonRunState.clearedRooms || []);
    if (dungeonRunState.active && dungeonRunState.startedAt) {
      runStartLocal = Date.now() - ((dungeonRunState.serverNow || Date.now()) - dungeonRunState.startedAt);
    }
    if (!dungeonRunState.active) {
      runBagPanel.style.display = 'none';
      return;
    }
    const st = dungeonRunState;
    const items = st.items || [];
    const lootItems = stackLootList((st.lootItems && st.lootItems.length) ? st.lootItems : items);
    const lootCount = lootUnits(lootItems);
    const time = st.cleared && st.clearedMs != null ? st.clearedMs : Date.now() - runStartLocal;
    runBagPanel.style.display = 'flex';
    runBagPanel.innerHTML = `
      <div class="run-head">
        <span class="run-floor">B${st.floor || '?'} - ${(st.difficulty || 'normal').toUpperCase()}${st.mode === 'rush' ? ' · RUSH' : ''}</span>
        <span class="run-state ${st.cleared ? 'is-cleared' : ''}">${st.cleared ? 'CLEARED' : 'IN PROGRESS'}</span>
      </div>
      ${st.mods && st.mods.length ? `<div class="run-mods" title="Dungeon modifiers">${st.mods.map(id => {
      const m = dungeonModCatalog.mods.find(x => x.id === id);
      return m ? `<span title="${escapeHtml(m.name + ': ' + m.desc)}">${m.icon}</span>` : '';
    }).join('')}<b>+${Math.round((st.modReward || 0) * 100)}%</b></div>` : ''}
      <div class="run-clock ${st.cleared ? 'is-cleared' : ''}" id="runTimerValue">${fmtDuration(time)}</div>
      ${window.DungeonFeatures ? window.DungeonFeatures.runPanelHtml(st) : ''}
      <div class="run-kill-progress-box">
        <div class="run-kill-header">
          <span class="run-kill-title">💀 MONSTER PURGE</span>
          <span class="run-kill-val">${st.killPercent || 0}%</span>
        </div>
        <div class="run-kill-bar">
          <div class="run-kill-fill" style="width: ${Math.min(100, Math.max(0, st.killPercent || 0))}%;"></div>
        </div>
      </div>
      ${st.bossPortalReady && !st.bossPortalSpawned && !st.cleared ? `
        <button class="run-boss-btn" id="btnSpawnBossPortal">🌀 SUMMON BOSS PORTAL</button>
      ` : ''}
      ${st.bossPortalSpawned && !st.cleared ? `
        <div class="run-boss-active-note">🌀 Boss Portal is Open!</div>
      ` : ''}
      <div class="run-stats">
        <div><b>${st.roomsCleared || 0}/${st.roomsTotal || 0}</b><span>ROOMS</span></div>
        <div><b>${st.deaths || 0}</b><span>DEATHS</span></div>
        <div><b>${(st.gold || 0).toLocaleString()}</b><span>GOLD</span></div>
        <div><b>${lootCount}</b><span>ITEMS</span></div>
      </div>
      <div class="run-bag-header">
        <span class="run-bag-title">🎒 ESCROWED LOOT</span>
        <span class="run-bag-count">${lootCount} item(s)</span>
      </div>
      <div class="run-bag-grid" id="runBagGrid"></div>
      <div class="run-note">${st.cleared ? 'All chest loot is secured.' : 'Defeat the boss to keep your loot. Leaving now fails the run.'}</div>
      <button class="run-leave-btn ${st.cleared ? 'is-safe' : ''}" id="btnRunLeave">${PixelIcons.html('castle')} RETURN TO TOWN</button>
    `;

    const btnSpawn = document.getElementById('btnSpawnBossPortal');
    if (btnSpawn) {
      btnSpawn.addEventListener('click', () => {
        socket.emit('spawn_boss_portal');
      });
    }

    const bagGrid = document.getElementById('runBagGrid');
    if (bagGrid) {
      let count = 0;
      if (st.gold > 0) {
        bagGrid.appendChild(renderLootItemSlot({ id: 'gold', name: `${st.gold.toLocaleString()} Gold`, count: st.gold, type: 'gold', rarity: 'common' }, { hint: 'Escrowed dungeon gold' }));
        count++;
      }
      lootItems.forEach(it => {
        bagGrid.appendChild(renderLootItemSlot(it, { hint: 'Chest reward (at risk)' }));
        count++;
      });
      if (count === 0) {
        bagGrid.innerHTML = '<div class="run-bag-empty">No loot found yet. Open room chests!</div>';
      }
    }

    document.getElementById('btnRunLeave').addEventListener('click', () => {
      confirmLeaveDungeon(() => socket.emit('leave_dungeon'));
    });
  });

  socket.on('dungeon_result', (data) => {
    const overlay = document.createElement('div');
    overlay.className = `dungeon-result-overlay ${data.success ? 'is-success' : 'is-failed'}`;
    const keptList = stackLootList((data.keptItems && data.keptItems.length) ? data.keptItems : (data.kept || []));
    const lostList = stackLootList((data.lostItems && data.lostItems.length) ? data.lostItems : (data.lost || []));

    if (data.success && data.rank) {
      const r = data.rewards || {};
      const diffLabel = (data.difficulty || 'normal').toUpperCase();
      overlay.innerHTML = `
        <div class="dungeon-result-card hud-panel v2">
          <div class="dr-top">
            <div class="dr-rank rank-${data.rank}">${data.rank}</div>
            <div class="dr-heading">
              <div class="dungeon-result-title">CONGRATULATIONS!</div>
              <div class="dungeon-result-sub">${escapeHtml(data.bossName || 'The boss')} has fallen - ${escapeHtml(data.floorName || 'Dungeon')} B${data.floor} (${diffLabel})</div>
            </div>
          </div>
          <div class="dr-stats">
            <div class="dr-stat"><b>${fmtDuration(data.timeMs || 0)}</b><span>Clear time</span></div>
            <div class="dr-stat"><b>${data.deaths || 0}</b><span>Deaths</span></div>
            <div class="dr-stat"><b>${data.kills || 0}</b><span>Kills</span></div>
            <div class="dr-stat"><b>${data.roomsCleared || 0}/${data.roomsTotal || 0}</b><span>Rooms</span></div>
          </div>
          <div class="dr-rewards">
            <div class="dr-reward-row"><span>Chest gold</span><b>${(r.chestGold || 0).toLocaleString()} G</b></div>
            <div class="dr-reward-row"><span>Clear bonus (rank ${data.rank})</span><b>+${(r.bonusGold || 0).toLocaleString()} G</b></div>
            <div class="dr-reward-row"><span>EXP earned in the run</span><b>${(r.runExp || 0).toLocaleString()}</b></div>
            <div class="dr-reward-row"><span>Clear bonus EXP</span><b>+${(r.bonusExp || 0).toLocaleString()}</b></div>
            ${window.DungeonFeatures ? window.DungeonFeatures.resultHtml(data) : ''}
          </div>
          <div class="dr-loot-section">
            <div class="dr-loot-title">✨ SECURED CHEST REWARDS (${keptList.length})</div>
            <div class="dr-loot-grid" id="drKeptGrid"></div>
          </div>
          <button class="btn-primary dungeon-result-close">CONTINUE</button>
        </div>`;

      const grid = overlay.querySelector('#drKeptGrid');
      if (grid) {
        if (keptList.length > 0) {
          keptList.forEach(it => grid.appendChild(renderLootItemSlot(it, { hint: 'Secured dungeon reward' })));
        } else {
          grid.innerHTML = '<div class="run-bag-empty">No item drops in this run.</div>';
        }
      }
    } else {
      overlay.innerHTML = `
        <div class="dungeon-result-card hud-panel">
          <div class="dungeon-result-title">${data.success ? 'DUNGEON CLEARED' : 'MISSION FAILED'}</div>
          <div class="dungeon-result-sub">${data.success
          ? 'The boss has fallen. All chest loot is yours.'
          : 'You left before defeating the boss. Most of the chest loot was lost.'}</div>
          <div class="dungeon-result-lists">
            <div class="dr-loot-section">
              <div class="dr-loot-title" style="color: var(--lime, #4ade80);">🎒 KEPT REWARDS (${keptList.length})</div>
              <div class="dr-loot-grid" id="drKeptGrid"></div>
            </div>
            ${lostList.length ? `
            <div class="dr-loot-section">
              <div class="dr-loot-title" style="color: var(--crimson, #ef4444);">💀 LOST TO THE DUNGEON (${lostList.length})</div>
              <div class="dr-loot-grid" id="drLostGrid"></div>
            </div>` : ''}
            ${(!keptList.length && !lostList.length) ? '<div class="result-empty">No chest loot collected this run.</div>' : ''}
          </div>
          <button class="btn-primary dungeon-result-close">CONTINUE</button>
        </div>`;

      const keptGrid = overlay.querySelector('#drKeptGrid');
      if (keptGrid) {
        if (keptList.length > 0) {
          keptList.forEach(it => keptGrid.appendChild(renderLootItemSlot(it, { hint: 'Kept reward' })));
        } else {
          keptGrid.innerHTML = '<div class="run-bag-empty">No items kept.</div>';
        }
      }
      const lostGrid = overlay.querySelector('#drLostGrid');
      if (lostGrid && lostList.length) {
        lostList.forEach(it => lostGrid.appendChild(renderLootItemSlot(it, { hint: 'Lost to dungeon' })));
      }
    }
    document.body.appendChild(overlay);
    overlay.querySelector('.dungeon-result-close').addEventListener('click', () => overlay.remove());
    if (data.success) window.soundEngine.playLevelUp();
  });

  // Ask (with an in-game dialog) before leaving a dungeon run that has not been cleared yet
  function confirmLeaveDungeon(onLeave) {
    if (window.RiftUI.active()) return window.RiftUI.confirmLeave();
    if (!dungeonRunState.active || dungeonRunState.cleared) return onLeave();
    if (document.querySelector('.leave-confirm-overlay')) return;
    const overlay = document.createElement('div');
    overlay.className = 'dungeon-result-overlay leave-confirm-overlay is-failed';
    overlay.innerHTML = `
      <div class="dungeon-result-card hud-panel">
        <div class="dungeon-result-title">LEAVE DUNGEON?</div>
        <div class="dungeon-result-sub">The boss is still alive. Leaving now counts as a <b>FAILED</b> mission and you will lose most of the chest loot.</div>
        <div class="leave-confirm-actions">
          <button class="btn-secondary leave-confirm-stay">STAY</button>
          <button class="btn-primary leave-confirm-go">LEAVE ANYWAY</button>
        </div>
      </div>`;
    const close = () => {
      overlay.remove();
      window.removeEventListener('keydown', onKey, true);
    };
    // Esc stays; keys don't reach the game (skills, movement) while the dialog is open
    const onKey = (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') close();
    };
    overlay.querySelector('.leave-confirm-stay').addEventListener('click', close);
    overlay.querySelector('.leave-confirm-go').addEventListener('click', () => { close(); onLeave(); });
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    window.addEventListener('keydown', onKey, true);
    document.body.appendChild(overlay);
    overlay.querySelector('.leave-confirm-stay').focus();
  }

  // ================= INPUT & CONTROLS =================

  let isPointerDown = false;
  let lastMoveEmitTime = 0;

  // Prevent default right-click context menu on game canvas
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // ...and anywhere else on the page once in the world (HUD, panels, chat log),
  // so a stray right-click never pops the browser menu mid-fight. Text fields
  // keep it for copy / paste.
  document.addEventListener('contextmenu', (e) => {
    if (!localPlayer) return;
    if (e.target.closest('input, textarea, [contenteditable="true"]')) return;
    e.preventDefault();
  });

  // Cached canvas bounding rect (invalidated on resize / scroll / fullscreen)
  // to avoid forcing synchronous layout on every mousemove/pointer event.
  let _canvasRect = null;
  const invalidateCanvasRect = () => { _canvasRect = null; };
  function getCanvasRect() {
    if (!_canvasRect || (_canvasRect.width === 0 && _canvasRect.height === 0)) {
      _canvasRect = canvas.getBoundingClientRect();
    }
    return _canvasRect;
  }
  window.addEventListener('resize', invalidateCanvasRect, { passive: true });
  window.addEventListener('scroll', invalidateCanvasRect, { passive: true });
  document.addEventListener('fullscreenchange', invalidateCanvasRect);

  // worldOverride: a world point picked some other way (the first-person crosshair)
  function handlePointerAction(e, isDragging = false, worldOverride = null) {
    window.soundEngine.init();
    if (!localPlayer || localPlayer.isDead) return;

    let worldPos = worldOverride;
    if (!worldPos) {
      const rect = getCanvasRect();
      worldPos = Isometric.screenToWorld(e.clientX - rect.left, e.clientY - rect.top, renderer.camera, renderer.viewW, renderer.viewH);
    }

    // Placing an Eternal Rift structure: this click builds (or right click cancels)
    if (!isDragging && window.RiftUI.handleClick(worldPos, e.button)) return;

    // If dragging / holding mouse down, continuously stream destination
    if (isDragging) {
      const now = performance.now();
      if (now - lastMoveEmitTime > 65) {
        lastMoveEmitTime = now;
        socket.emit('player_input', {
          type: 'click_move',
          x: worldPos.x,
          y: worldPos.y
        });
      }
      return;
    }

    // Single Click Actions (Right click uses the weapon ability, Left click checks interactables)
    const isRightClick = e.button === 2;
    if (isRightClick) {
      if (!isDragging) useSkill('weapon', worldPos);
      return;
    }

    if (!isRightClick) {
      // 1. Check if clicked on any town shop building, NPC, or portal
      if (localPlayer.zone === 'town') {
        const townObstacles = (gameState.map && gameState.map.obstacles) || [];
        const clickInsideBox = (o) => o && o.box && worldPos.x >= o.box.x0 - 0.3 && worldPos.x <= o.box.x1 + 0.3 && worldPos.y >= o.box.y0 - 0.9 && worldPos.y <= o.box.y1 + 0.3;
        const playerInsideBox = (o) => o && o.rooms && o.rooms.some(r => localPlayer.x > r.x0 && localPlayer.x < r.x1 && localPlayer.y > r.y0 && localPlayer.y < r.y1);
        const handleShopClick = (npc, buildingId, openFn) => {
          const bld = buildingId ? townObstacles.find(o => o.id === buildingId) : null;
          if (!npc) return false;
          const isIndoor = !!(bld && bld.rooms && bld.rooms.length);
          // Indoor NPCs cannot be clicked or interacted with from outside their house
          if (isIndoor && !playerInsideBox(bld)) return false;
          const hitNpc = Math.hypot(npc.x - worldPos.x, npc.y - worldPos.y) < 1.3;
          if (!hitNpc) return false;
          if (isIndoor || Math.hypot(npc.x - localPlayer.x, npc.y - localPlayer.y) <= 3.5) {
            openFn();
          } else {
            socket.emit('player_input', { type: 'click_move', x: npc.x, y: npc.y + 1.0 });
          }
          return true;
        };
        const merchant = townObstacles.find(o => o.id === 'npc_merchant');
        const brom = townObstacles.find(o => o.id === 'npc_blacksmith');
        const valka = townObstacles.find(o => o.id === 'npc_enchanter');
        const jerry = townObstacles.find(o => o.id === 'npc_jerry');
        if (handleShopClick(valka, 'building_enchanter', openEnchanter)) return;
        if (handleShopClick(jerry, 'building_attributes', openAttrSmith)) return;
        if (handleShopClick(merchant, 'building_general', openShopModal)) return;
        if (handleShopClick(brom, 'building_smithy', openReforgeModal)) return;
        // James the Gatekeeper (Rift Forge) and the Eternal Rift gate beside him
        const james = townObstacles.find(o => o.id === 'npc_james');
        if (james && Math.hypot(james.x - worldPos.x, james.y - worldPos.y) < 1.3) {
          if (Math.hypot(james.x - localPlayer.x, james.y - localPlayer.y) <= 3.5) window.RiftUI.openForge();
          else socket.emit('player_input', { type: 'click_move', x: james.x - 1.4, y: james.y + 0.6 });
          return;
        }
        const riftGate = townObstacles.find(o => o.id === 'portal_rift');
        if (riftGate && Math.hypot(riftGate.x - worldPos.x, riftGate.y - worldPos.y) < 1.1) {
          if (Math.hypot(riftGate.x - localPlayer.x, riftGate.y - localPlayer.y) <= PORTAL_USE_RANGE) socket.emit('use_portal');
          else socket.emit('player_input', { type: 'click_move', x: riftGate.x, y: riftGate.y + 1 });
          return;
        }
        const treasurer = townObstacles.find(o => o.id === 'npc_treasurer' || o.type === 'treasurer');
        if (handleShopClick(treasurer, 'town_treasury', openPersonalChestModal)) return;
        // Grand Central Crystal Fountain: Field Zone Waypoint Teleporter
        const fountain = townObstacles.find(o => o.id === 'fountain_center' || o.type === 'fountain') || { x: 20, y: 20 };
        if (Math.hypot(fountain.x - worldPos.x, fountain.y - worldPos.y) < 1.9) {
          if (Math.hypot(fountain.x - localPlayer.x, fountain.y - localPlayer.y) <= 3.8) {
            socket.emit('open_field_waypoints');
          } else {
            socket.emit('player_input', { type: 'click_move', x: fountain.x, y: fountain.y + 2.35 });
          }
          return;
        }
        const dungeonPortal = townObstacles.find(o => o.id === 'portal_dungeon') || { x: 37.2, y: 20.5 };
        const clickDistToPortal = Math.hypot(dungeonPortal.x - worldPos.x, dungeonPortal.y - worldPos.y);

        const clickDistToFrostPortal = Math.hypot(16.5 - worldPos.x, 16.5 - worldPos.y);
        if (clickDistToFrostPortal < 1.1) {
          socket.emit('player_input', { type: 'click_move', x: 16.5, y: 16.5 });
          return;
        }

        if (clickDistToPortal < 1.1) {
          const playerDist = Math.hypot(dungeonPortal.x - localPlayer.x, dungeonPortal.y - localPlayer.y);
          if (playerDist <= 3.0) {
            openDungeonPortalModal();
          } else {
            socket.emit('player_input', { type: 'click_move', x: dungeonPortal.x - 1.2, y: dungeonPortal.y });
          }
          return;
        }
      } else if (localPlayer.zone !== 'dungeon') {
        // Field zones: clicking a zone portal walks onto it
        const fieldPortal = ((gameState.map && gameState.map.obstacles) || []).find(o =>
          o.type === 'field_portal' && Math.hypot(o.x - worldPos.x, o.y - worldPos.y) < 1.3);
        if (fieldPortal) {
          socket.emit('player_input', { type: 'click_move', x: fieldPortal.x, y: fieldPortal.y });
          return;
        }
      }

      // 0. Check if clicked on player's own PoE2-style Town / Return Portal
      const myPortal = ((gameState.map && gameState.map.obstacles) || []).find(o =>
        o.type === 'player_portal' && Math.hypot(o.x - worldPos.x, o.y - worldPos.y) < 1.35);
      if (myPortal) {
        if (Math.hypot(myPortal.x - localPlayer.x, myPortal.y - localPlayer.y) <= PORTAL_USE_RANGE + 0.4) {
          socket.emit('use_player_portal');
        } else {
          socket.emit('player_input', { type: 'click_move', x: myPortal.x, y: myPortal.y });
        }
        return;
      }

      // 1.5. Check if clicked on a Boss Portal in dungeon
      if (localPlayer.zone === 'dungeon') {
        const bossPortal = ((gameState.map && gameState.map.obstacles) || []).find(o =>
          o.type === 'dungeon_boss_portal' && Math.hypot(o.x - worldPos.x, o.y - worldPos.y) < 1.4);
        if (bossPortal) {
          if (Math.hypot(bossPortal.x - localPlayer.x, bossPortal.y - localPlayer.y) <= PORTAL_USE_RANGE) {
            socket.emit('use_portal');
          } else {
            socket.emit('player_input', { type: 'click_move', x: bossPortal.x, y: bossPortal.y });
          }
          return;
        }
      }

      // 1.6. The cursed shrine: walk up to it, or open its bargain when close
      if (localPlayer.zone === 'dungeon' && window.DungeonFeatures) {
        const shrine = ((gameState.map && gameState.map.obstacles) || []).find(o =>
          o.type === 'dungeon_shrine' && !window.DungeonFeatures.shrineUsed.has(o.id) && Math.hypot(o.x - worldPos.x, o.y - worldPos.y) < 1.4);
        if (shrine) {
          if (Math.hypot(shrine.x - localPlayer.x, shrine.y - localPlayer.y) <= 2.2) window.DungeonFeatures.openShrine(shrine);
          else socket.emit('player_input', { type: 'click_move', x: shrine.x, y: shrine.y + 1 });
          return;
        }
      }

      // 2. Check if clicked on a Chest in dungeon
      if (localPlayer.zone === 'dungeon' && gameState.chests) {
        for (const chest of gameState.chests) {
          if (!chest.opened && Math.hypot(chest.x - worldPos.x, chest.y - worldPos.y) < 2.0) {
            socket.emit('open_chest', { chestId: chest.id });
            return;
          }
        }
      }

      // 2.5. Check if clicked on a Field Chest or Field Buff Shrine
      if (localPlayer.zone !== 'town' && localPlayer.zone !== 'dungeon') {
        const feat = ((gameState.map && gameState.map.obstacles) || []).find(o =>
          ((o.type === 'field_chest' && !o.opened) || (o.type === 'field_shrine' && !o.used)) &&
          Math.hypot(o.x - worldPos.x, o.y - worldPos.y) < 1.6
        );
        if (feat) {
          if (Math.hypot(feat.x - localPlayer.x, feat.y - localPlayer.y) <= 2.8) {
            socket.emit('use_field_feature', { id: feat.id });
          } else {
            socket.emit('player_input', { type: 'click_move', x: feat.x, y: feat.y + 0.8 });
          }
          return;
        }
      }

      // 3. Check if clicked on a Ground Item to pick up
      let clickedItem = null;
      for (const it of gameState.groundItems) {
        const d = Math.hypot(it.x - worldPos.x, it.y - worldPos.y);
        if (d < 1.4) {
          clickedItem = it;
          break;
        }
      }

      if (clickedItem) {
        socket.emit('pickup_item', clickedItem.id);
        return;
      }

      // 4. Check if clicked on a Mob to target and attack
      let clickedMob = null;
      if (gameState.mobs) {
        for (const mob of gameState.mobs) {
          if (mob.state === 'dead') continue;
          const d = Math.hypot(mob.x - worldPos.x, mob.y - worldPos.y);
          if (d < (mob.isBoss ? 2.2 : 1.3)) {
            clickedMob = mob;
            break;
          }
        }
      }

      if (clickedMob) {
        if (monsterLockTargetOn) {
          selectedTargetId = clickedMob.id;
          selectedTargetType = 'mob';
        }

        const now = performance.now();
        const atkSpeed = Math.max(0.4, (localPlayer && localPlayer.attackSpeed) || 1.0);
        const cooldownMs = window.swingWindowMs ? window.swingWindowMs(atkSpeed) : Math.round(550 / atkSpeed);

        if (now - lastBasicAttackTime >= cooldownMs) {
          lastBasicAttackTime = now;
          if (localPlayer) {
            localPlayer.facing = calculateFacingFromTo(localPlayer.x, localPlayer.y, clickedMob.x, clickedMob.y);
            if (renderer) {
              renderer.triggerAttackAnimation({
                attackerId: localPlayer.id,
                class: localPlayer.characterClass,
                cardId: localPlayer.spTransformed && localPlayer.equipment && localPlayer.equipment.sp ? localPlayer.equipment.sp.cardId : null,
                x: localPlayer.x,
                y: localPlayer.y,
                facing: localPlayer.facing,
                attackSpeed: atkSpeed,
                hasSweep: true,
                sweepRange: localPlayer.sweepReach || 0,
                sweepArc: localPlayer.sweepArc || 0
              });
            }
          }
          socket.emit('player_attack', {
            targetId: clickedMob.id,
            targetType: 'mob'
          });
        }
        return;
      }
    }

    // Destination Move
    renderer.addClickMarker(worldPos.x, worldPos.y);
    if (localPlayer) {
      localPlayer.facing = calculateFacingFromTo(localPlayer.x, localPlayer.y, worldPos.x, worldPos.y);
      localPlayer.isMoving = true;
    }
    socket.emit('player_input', {
      type: 'click_move',
      x: worldPos.x,
      y: worldPos.y
    });
  }

  canvas.addEventListener('mousedown', (e) => {
    isPointerDown = e.button !== 2;   // right button casts, it never drag-moves
    handlePointerAction(e, false);
  });

  window.addEventListener('mouseup', () => {
    isPointerDown = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = getCanvasRect();
    lastCursor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    if (isPointerDown && !selectedTargetId) {
      handlePointerAction(e, true);
    }
  });

  // Mouse Wheel Zoom
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const zoomDelta = e.deltaY > 0 ? -0.1 : 0.1;
    renderer.camera.zoom = Math.max(minZoom(), Math.min(MAX_ZOOM, renderer.camera.zoom + zoomDelta));
  }, { passive: false });

  // Mobile Touch Gestures (Pinch-to-zoom & Tap-to-move)
  let touchStartDist = 0;
  let touchStartZoom = 1.0;
  let isPinching = false;

  canvas.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      isPinching = true;
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      touchStartDist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      touchStartZoom = renderer.camera.zoom;
      e.preventDefault();
    } else if (e.touches.length === 1 && !isPinching) {
      const t = e.touches[0];
      isPointerDown = true;
      handlePointerAction({ clientX: t.clientX, clientY: t.clientY, button: 0 }, false);
    }
  }, { passive: false });

  canvas.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && isPinching && touchStartDist > 0) {
      e.preventDefault();
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      const ratio = dist / touchStartDist;
      renderer.camera.zoom = Math.max(minZoom(), Math.min(MAX_ZOOM, touchStartZoom * ratio));
    } else if (e.touches.length === 1 && !isPinching && isPointerDown && !selectedTargetId) {
      const t = e.touches[0];
      handlePointerAction({ clientX: t.clientX, clientY: t.clientY, button: 0 }, true);
    }
  }, { passive: false });

  canvas.addEventListener('touchend', (e) => {
    if (e.touches.length < 2) {
      isPinching = false;
    }
    if (e.touches.length === 0) {
      isPointerDown = false;
    }
  });

  canvas.addEventListener('touchcancel', () => {
    isPinching = false;
    isPointerDown = false;
  });

  // Live HTMLCollections avoid querySelectorAll allocations; inline display
  // checks avoid 17x getComputedStyle synchronous style recalcs on every keydown
  // and every 40ms attack-hold tick.
  const _modalOverlaysLive = document.getElementsByClassName('modal-overlay');
  const _dungeonOverlaysLive = document.getElementsByClassName('dungeon-result-overlay');
  function isOverlayVisible(el) {
    if (!el) return false;
    const d = el.style.display;
    if (d === 'none') return false;
    if (d === 'flex' || d === 'block' || d === 'grid' || d === 'inline-flex') return true;
    return getComputedStyle(el).display !== 'none';
  }

  // Game shortcuts only work once in the world (not on the login / character
  // screen) and never while typing into a text field
  function gameHotkeysEnabled(e) {
    if (!localPlayer) return false;
    if (authModal && isOverlayVisible(authModal)) return false;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return false;
    // While any dialog is open only Esc (close) or toggling the open inventory (I / B) reaches the game
    if (e.code !== 'Escape' && anyDialogOpen()) {
      const invOpen = inventoryModal && inventoryModal.style.display === 'flex';
      if (invOpen && (e.code === 'KeyI' || (e.key && e.key.toLowerCase() === 'i') || e.code === 'KeyB' || (e.key && e.key.toLowerCase() === 'b'))) {
        return true;
      }
      return false;
    }
    return true;
  }

  function anyDialogOpen() {
    for (let i = 0; i < _modalOverlaysLive.length; i++) {
      const el = _modalOverlaysLive[i];
      if (el.id === 'authModal' || el.id === 'joinModal') continue;
      if (isOverlayVisible(el)) return true;
    }
    for (let i = 0; i < _dungeonOverlaysLive.length; i++) {
      if (isOverlayVisible(_dungeonOverlaysLive[i])) return true;
    }
    return false;
  }

  // Keyboard Event Listeners
  window.addEventListener('keydown', (e) => {
    if (document.activeElement === chatInput) {
      if (e.key === 'Enter') sendChatMessage();
      return;
    }
    if (!gameHotkeysEnabled(e)) return;

    const code = e.code;
    const key = e.key.toLowerCase();

    // WASD & Arrow Movement (Layout-independent e.code so Thai keyboards work!)
    if (code === 'KeyW' || code === 'ArrowUp' || key === 'w' || key === 'arrowup') {
      activeKeys.w = true;
      updateWASDInput();
      return;
    }
    if (code === 'KeyA' || code === 'ArrowLeft' || key === 'a' || key === 'arrowleft') {
      activeKeys.a = true;
      updateWASDInput();
      return;
    }
    if (code === 'KeyS' || code === 'ArrowDown' || key === 's' || key === 'arrowdown') {
      activeKeys.s = true;
      updateWASDInput();
      return;
    }
    if (code === 'KeyD' || code === 'ArrowRight' || key === 'd' || key === 'arrowright') {
      activeKeys.d = true;
      updateWASDInput();
      return;
    }

    // hotbar actions follow the player's key bindings (Settings > Controls)
    const boundAction = actionForKey(code);
    if (boundAction) {
      e.preventDefault();
      // Basic attack is hold-to-attack: our own repeat keeps swinging while you walk (the browser
      // stops auto-repeating a held key as soon as you press another one, like WASD)
      if (boundAction.id === 'attack') { startAttackHold(); return; }
      runKeyAction(boundAction);
      return;
    }

    if (code === 'Enter') {
      chatInput.focus();
      return;
    }

    if (code === 'F2' && adminCatalog) {
      e.preventDefault();
      toggleAdminPanel();
      return;
    }

    if (code === 'KeyK' || key === 'k') {
      toggleSkillTreeModal();
      return;
    }

    if (code === 'Escape') {
      for (const el of document.querySelectorAll('.modal-overlay')) {
        if (el.id !== 'authModal' && el.id !== 'joinModal') el.style.display = 'none';
      }
      if (window.GameTooltip) window.GameTooltip.hide();
      const qmc = document.getElementById('quickMenuContainer');
      if (qmc) qmc.classList.remove('is-open');
      chatInput.blur();
      return;
    }
    if (code === 'KeyC' || key === 'c') toggleModal(statsModal);
    if (code === 'KeyI' || key === 'i') {
      if (inventoryModal.style.display !== 'flex') renderInventoryGrid();
      toggleModal(inventoryModal);
      return;
    }
    if (code === 'KeyH' || key === 'h') toggleModal(helpModal);
    if ((code === 'KeyJ' || key === 'j') && window.Crafting) window.Crafting.toggle();
    if (code === 'KeyO' || key === 'o') togglePartyPanel();
    if (code === 'KeyM' || key === 'm') toggleAudio();
    // Resume the wing you were last in (Character / Forge)
    if ((code === 'KeyB' || key === 'b') && window.UXHubs && window.UXHubs.openLast('character')) return;
    if ((code === 'KeyN' || key === 'n') && window.UXHubs && window.UXHubs.openLast('forge')) return;
  });

  // ---- hold the attack key to keep attacking. A swing no longer roots the hero:
  // he walks and swings at the same time, and the cadence is paced by attack speed.
  let attackHoldTimer = null;
  let localAttackUntil = 0;
  let bufferedAttackAt = 0;
  function stopAttackHold() {
    if (attackHoldTimer) { clearInterval(attackHoldTimer); attackHoldTimer = null; }
  }
  function startAttackHold() {
    if (attackHoldTimer) return;                       // already swinging (key auto-repeat lands here)
    useBasicAttack();
    attackHoldTimer = setInterval(() => {
      // useBasicAttack paces itself by attack speed; this just keeps asking while the key is down
      if (!localPlayer || localPlayer.isDead || document.activeElement === chatInput || anyDialogOpen()) { stopAttackHold(); return; }
      useBasicAttack();
    }, 40);
  }
  window.addEventListener('blur', stopAttackHold);

  window.addEventListener('keyup', (e) => {
    if (normKey(e.code) === keyBinds.attack) stopAttackHold();
    if (document.activeElement === chatInput) return;
    const code = e.code;
    const key = e.key.toLowerCase();

    if (code === 'KeyW' || code === 'ArrowUp' || key === 'w' || key === 'arrowup') activeKeys.w = false;
    if (code === 'KeyA' || code === 'ArrowLeft' || key === 'a' || key === 'arrowleft') activeKeys.a = false;
    if (code === 'KeyS' || code === 'ArrowDown' || key === 's' || key === 'arrowdown') activeKeys.s = false;
    if (code === 'KeyD' || code === 'ArrowRight' || key === 'd' || key === 'arrowright') activeKeys.d = false;
    updateWASDInput();
  });

  function updateWASDInput() {
    let dx = 0;
    let dy = 0;
    // Attacking while walking: the swing is only a pose here — the server no
    // longer roots the hero, and movement keeps streaming normally.
    if (activeKeys.w) { dy -= 1; }
    if (activeKeys.s) { dy += 1; }
    if (activeKeys.a) { dx -= 1; }
    if (activeKeys.d) { dx += 1; }

    // First person: W walks where you look, A / D strafe
    if ((dx !== 0 || dy !== 0) && fpView && fpView.active) {
      const mv = fpView.moveVector(dx, dy);
      if (localPlayer) localPlayer.isMoving = true;
      syncFirstPersonFacing();
      socket.emit('player_input', { type: 'wasd_move', dx: mv.dx, dy: mv.dy });
      return;
    }

    if (dx !== 0 || dy !== 0) {
      if (localPlayer && faceCursorOn) {
        localPlayer.isMoving = true;
      } else if (localPlayer) {
        if (dx > 0 && dy < 0) localPlayer.facing = 'NE';
        else if (dx < 0 && dy < 0) localPlayer.facing = 'NW';
        else if (dx > 0 && dy > 0) localPlayer.facing = 'SE';
        else if (dx < 0 && dy > 0) localPlayer.facing = 'SW';
        else if (dy < 0) localPlayer.facing = 'N';
        else if (dy > 0) localPlayer.facing = 'S';
        else if (dx > 0) localPlayer.facing = 'E';
        else if (dx < 0) localPlayer.facing = 'W';
        localPlayer.isMoving = true;
      }
      socket.emit('player_input', { type: 'wasd_move', dx, dy });
    } else {
      if (localPlayer) localPlayer.isMoving = false;
      socket.emit('player_input', { type: 'stop_move' });
    }
  }

  // Tab Key Target Cycling through nearby alive enemies
  function cycleNextTarget() {
    if (!monsterLockTargetOn) return;
    if (!localPlayer || localPlayer.isDead || !gameState.mobs) return;

    const TARGET_RADIUS = 9.0;
    const aliveNearbyMobs = gameState.mobs.filter(m => {
      if (m.state === 'dead') return false;
      const dist = Math.hypot(m.x - localPlayer.x, m.y - localPlayer.y);
      return dist <= TARGET_RADIUS;
    });

    if (aliveNearbyMobs.length === 0) {
      selectedTargetId = null;
      selectedTargetType = null;
      if (targetHud) targetHud.classList.remove('active');
      return;
    }

    // Sort by distance to player
    aliveNearbyMobs.sort((a, b) => {
      const da = Math.hypot(a.x - localPlayer.x, a.y - localPlayer.y);
      const db = Math.hypot(b.x - localPlayer.x, b.y - localPlayer.y);
      return da - db;
    });

    // If currently targeting one in this list, pick the next one
    let nextIndex = 0;
    if (selectedTargetId) {
      const curIndex = aliveNearbyMobs.findIndex(m => m.id === selectedTargetId);
      if (curIndex !== -1) {
        nextIndex = (curIndex + 1) % aliveNearbyMobs.length;
      }
    }

    const nextTarget = aliveNearbyMobs[nextIndex];
    selectedTargetId = nextTarget.id;
    selectedTargetType = 'mob';

    window.soundEngine.playTargetLock();

    if (targetHud) {
      targetHud.classList.add('active');
      targetName.textContent = `${nextTarget.name} (Lv. ${nextTarget.level})`;
      const hpPct = Math.round((nextTarget.hp / nextTarget.maxHp) * 100);
      targetHpFill.style.width = `${hpPct}%`;
      setHpTrail(targetHpTrail, hpPct, true);
      if (targetHpTrail) targetHpTrail.__mobId = nextTarget.id;
      targetIcon.dataset.pxi = nextTarget.isBoss ? 'crown' : nextTarget.isMiniboss ? 'sword' : 'skull';
    }
  }

  // Space Key Smart Attack: Attacks locked target or auto-finds closest enemy
  function useBasicAttack() {
    if (!localPlayer || localPlayer.isDead) return;

    // 1. Check Attack Speed Cooldown:
    // Attacks must strictly respect player attack speed stat!
    const now = performance.now();
    const atkSpeed = Math.max(0.4, localPlayer.attackSpeed || 1.0);
    const cooldownMs = window.swingWindowMs ? window.swingWindowMs(atkSpeed) : Math.round(550 / atkSpeed);

    if (now - lastBasicAttackTime < cooldownMs) {
      // Input buffer: a tap in the last 160ms of the cooldown still swings as soon
      // as the attack is ready, so the game answers the press instead of eating it.
      const remaining = cooldownMs - (now - lastBasicAttackTime);
      if (remaining <= 160 && now > bufferedAttackAt) {
        bufferedAttackAt = now + remaining + 10;
        setTimeout(() => {
          if (!localPlayer || localPlayer.isDead) return;
          useBasicAttack();
        }, remaining + 8);
      }
      return;
    }

    localAttackUntil = now + cooldownMs;   // the swing's clock: pose, footwork and cadence share one clock

    // PoE 2 style Cursor-Directed Aiming:
    // Aim toward the mouse cursor instead of 360-degree blind auto-lock.
    // Falls back to locked target / facing when playing on touch without a cursor.
    const isRanged = localPlayer.characterClass === 'mage';
    const attackRange = isRanged ? 6.5 : Math.max(2.6, (localPlayer.attackRange || 1.6) + 1.1);
    let targetMob = null;
    let attackAimX = undefined;
    let attackAimY = undefined;

    const cursorWorld = (lastCursor && renderer)
      ? Isometric.screenToWorld(lastCursor.x, lastCursor.y, renderer.camera, renderer.viewW, renderer.viewH)
      : null;

    if (cursorWorld) {
      attackAimX = cursorWorld.x;
      attackAimY = cursorWorld.y;
      localPlayer.facing = calculateFacingFromTo(localPlayer.x, localPlayer.y, cursorWorld.x, cursorWorld.y);

      if (gameState.mobs && gameState.mobs.length > 0) {
        const aimDx = cursorWorld.x - localPlayer.x;
        const aimDy = cursorWorld.y - localPlayer.y;
        const aimLen = Math.hypot(aimDx, aimDy) || 1;
        const aimNx = aimDx / aimLen;
        const aimNy = aimDy / aimLen;

        if (isRanged) {
          // Ranged: only snap onto a mob if the cursor is hovering right over it (within 1.15 tiles)
          let bestCursorDist = 1.15;
          for (const m of gameState.mobs) {
            if (m.state === 'dead') continue;
            const dHero = Math.hypot(m.x - localPlayer.x, m.y - localPlayer.y);
            if (dHero > attackRange) continue;
            const dCur = Math.hypot(m.x - cursorWorld.x, m.y - cursorWorld.y);
            if (dCur < bestCursorDist) {
              bestCursorDist = dCur;
              targetMob = m;
            }
          }
        } else {
          // Melee: hit the best-aligned mob in melee reach inside the forward cursor cone (~±60 deg)
          let bestScore = Infinity;
          for (const m of gameState.mobs) {
            if (m.state === 'dead') continue;
            const dx = m.x - localPlayer.x;
            const dy = m.y - localPlayer.y;
            const dist = Math.hypot(dx, dy);
            if (dist > attackRange) continue;
            const dot = dist > 0.001 ? (dx * aimNx + dy * aimNy) / dist : 1.0;
            if (dot < 0.5) continue; // must be roughly in front of cursor aim!
            const score = dist * (1.35 - dot * 0.5);
            if (score < bestScore) {
              bestScore = score;
              targetMob = m;
            }
          }
        }
      }
    } else if (monsterLockTargetOn && gameState.mobs) {
      // Touch / no-cursor fallback: use locked target or closest in range
      if (selectedTargetId) {
        const mob = gameState.mobs.find(m => m.id === selectedTargetId);
        if (mob && mob.state !== 'dead' && Math.hypot(mob.x - localPlayer.x, mob.y - localPlayer.y) <= attackRange + 1.5) {
          targetMob = mob;
        }
      }
      if (!targetMob) {
        let closestDist = attackRange;
        for (const m of gameState.mobs) {
          if (m.state === 'dead') continue;
          const d = Math.hypot(m.x - localPlayer.x, m.y - localPlayer.y);
          if (d < closestDist) { closestDist = d; targetMob = m; }
        }
      }
      if (targetMob) {
        localPlayer.facing = calculateFacingFromTo(localPlayer.x, localPlayer.y, targetMob.x, targetMob.y);
        attackAimX = targetMob.x;
        attackAimY = targetMob.y;
      }
    }

    // Update target HUD passively when landing cursor aim on a mob
    if (targetMob && monsterLockTargetOn && selectedTargetId !== targetMob.id) {
      selectedTargetId = targetMob.id;
      selectedTargetType = 'mob';
      if (targetHud) {
        targetHud.classList.add('active');
        targetName.textContent = `${targetMob.name} (Lv. ${targetMob.level})`;
        const hpPct = Math.round((targetMob.hp / targetMob.maxHp) * 100);
        targetHpFill.style.width = `${hpPct}%`;
        setHpTrail(targetHpTrail, hpPct, true);
        if (targetHpTrail) targetHpTrail.__mobId = targetMob.id;
        targetIcon.dataset.pxi = targetMob.isBoss ? 'crown' : targetMob.isMiniboss ? 'sword' : 'skull';
      }
    }

    // Register attack timestamp
    lastBasicAttackTime = now;

    // 5. Dispatch Attack (always strictly in cursor/aim direction — no automatic lunge override)
    if (targetMob) {
      socket.emit('player_attack', {
        targetId: targetMob.id,
        targetType: 'mob',
        worldX: attackAimX !== undefined ? attackAimX : targetMob.x,
        worldY: attackAimY !== undefined ? attackAimY : targetMob.y
      });
    } else {
      let attackWorldX = attackAimX;
      let attackWorldY = attackAimY;
      if (attackWorldX === undefined || attackWorldY === undefined) {
        const facingVectors = {
          E: { x: 1, y: 0 }, SE: { x: 0.707, y: 0.707 }, S: { x: 0, y: 1 }, SW: { x: -0.707, y: 0.707 },
          W: { x: -1, y: 0 }, NW: { x: -0.707, y: -0.707 }, N: { x: 0, y: -1 }, NE: { x: 0.707, y: -0.707 }
        };
        const fv = facingVectors[localPlayer.facing] || { x: 1, y: 0 };
        attackWorldX = localPlayer.x + fv.x * 3;
        attackWorldY = localPlayer.y + fv.y * 3;
      }
      socket.emit('player_attack', {
        targetId: null,
        targetType: 'none',
        worldX: attackWorldX,
        worldY: attackWorldY
      });
    }

    // Immediate client-side attack slash animation trigger with locked target facing!
    if (renderer && localPlayer) {
      renderer.triggerAttackAnimation({
        attackerId: localPlayer.id,
        class: localPlayer.characterClass,
        cardId: localPlayer.spTransformed && localPlayer.equipment && localPlayer.equipment.sp ? localPlayer.equipment.sp.cardId : null,
        x: localPlayer.x,
        y: localPlayer.y,
        facing: localPlayer.facing,
        targetX: targetMob ? targetMob.x : attackAimX,
        targetY: targetMob ? targetMob.y : attackAimY,
        attackSpeed: atkSpeed,
        hasSweep: true,
        // the cleave's true reach and arc (from the server snapshot), so the slash grows with range
        sweepRange: localPlayer.sweepReach || 0,
        sweepArc: localPlayer.sweepArc || 0
      });
    }
  }

  function useSkill(slot = 'slot1', aim = null) {
    if (!localPlayer || localPlayer.isDead) return;

    // Normalize slot names
    if (slot === 'skill1') slot = 'slot1';
    if (slot === 'skill2') slot = 'slot2';
    if (slot === 'skill3') slot = 'slot3';
    // SP Signature: only transformed, only when fully charged (no mana)
    if (slot === 'ult') {
      if (!localPlayer.spTransformed) {
        if (renderer) renderer.addFloatingText(localPlayer.x, localPlayer.y - 0.7, 'Transform [T] to use your Signature', '#94a3b8', 14);
        return;
      }
      if ((localPlayer.ultCharge || 0) < 100) {
        if (renderer) renderer.addFloatingText(localPlayer.x, localPlayer.y - 0.7, `✦ Signature ${Math.floor(localPlayer.ultCharge || 0)}%`, '#94a3b8', 14);
        return;
      }
    }

    const rawEquipped = localPlayer.equippedSkills && localPlayer.equippedSkills[slot];
    const equippedDef = findSkillDef(typeof rawEquipped === 'object' && rawEquipped ? rawEquipped.skillId : rawEquipped);
    // a class skill still above the hero's level: no cast (the server refuses it too)
    if (!localPlayer.spTransformed && equippedDef && equippedDef.reqLevel && (localPlayer.level || 1) < equippedDef.reqLevel) {
      if (renderer) renderer.addFloatingText(localPlayer.x, localPlayer.y - 0.7, `Requires Level ${equippedDef.reqLevel}`, '#ef4444', 14);
      if (window.soundEngine && window.soundEngine.playUpgradeFail) window.soundEngine.playUpgradeFail();
      return;
    }
    // Nightblade throws go where the mouse points, not at the nearest monster
    const firstPerson = !!(fpView && fpView.active);
    if (!aim && equippedDef && CURSOR_AIMED_SHAPES.has(equippedDef.shape) && firstPerson) {
      aim = fpView.aimPoint(localPlayer, 6);
    } else if (!aim && equippedDef && CURSOR_AIMED_SHAPES.has(equippedDef.shape) && lastCursor && renderer) {
      aim = Isometric.screenToWorld(lastCursor.x, lastCursor.y, renderer.camera, renderer.viewW, renderer.viewH);
    }
    // Phantom Shuriken out: pressing again calls the stars back, cooldown or not
    if (shurikenRecall && shurikenRecall.slot === slot && performance.now() < shurikenRecall.until) {
      shurikenRecall = null;
      socket.emit('player_skill', { skillSlot: slot, targetX: localPlayer.x, targetY: localPlayer.y, dirX: 0, dirY: 0 });
      return;
    }

    if (slot === 'slot1' && skill1CooldownTimer > 0) return;
    if (slot === 'slot2' && skill2CooldownTimer > 0) return;
    if (slot === 'slot3' && skill3CooldownTimer > 0) return;
    if (slot === 'dash' && dashCooldownTimer > 0) return;
    if (slot === 'weapon') {
      if (weaponCooldownTimer > 0) return;
      if (!currentWeaponAbility()) {
        if (renderer) renderer.addFloatingText(localPlayer.x, localPlayer.y - 0.7, 'No weapon ability', '#94a3b8', 14);
        return;
      }
    }

    let mpCost = 15;
    const cls = localPlayer.characterClass || 'warrior';
    if (slot === 'ult') {
      mpCost = 0;
    } else if (slot === 'weapon') {
      mpCost = manaCost(currentWeaponAbility().mpCost);
    } else if (localPlayer.equippedSkills && localPlayer.equippedSkills[slot] && allSkillsCatalog[cls]) {
      const raw = localPlayer.equippedSkills[slot];
      const skillDef = findSkillDef(typeof raw === 'object' ? raw.skillId : raw);
      if (skillDef) mpCost = manaCost(skillDef.mpCost);
      const manaFlow = localPlayer.skills && localPlayer.skills.mana_flow;
      if (manaFlow) mpCost = Math.max(2, Math.round(mpCost * (1 - manaFlow * 0.30)));
    } else {
      const mpCosts = {
        warrior: { slot1: 14, slot2: 16, slot3: 28, dash: 10 },
        mage: { slot1: 22, slot2: 18, slot3: 35, dash: 15 },
        rogue: { slot1: 14, slot2: 16, slot3: 30, dash: 8 }
      };
      const clsCosts = mpCosts[cls] || mpCosts.warrior;
      mpCost = manaCost(clsCosts[slot] || 15);
    }

    if (localPlayer.mp < mpCost) {
      if (renderer) renderer.addFloatingText(localPlayer.x, localPlayer.y - 0.7, '⚠️ Not enough Mana!', '#38bdf8', 15);
      return;
    }

    let targetX = localPlayer.x;
    let targetY = localPlayer.y;

    if (aim) {
      // aimed at the cursor (weapon ability)
      targetX = aim.x;
      targetY = aim.y;
    } else if (monsterLockTargetOn && selectedTargetId && gameState.mobs) {
      const mob = gameState.mobs.find(m => m.id === selectedTargetId);
      if (mob) {
        targetX = mob.x;
        targetY = mob.y;
      }
    } else if (monsterLockTargetOn && gameState.mobs) {
      // Auto-target closest enemy if none targeted
      let closestMob = null;
      let closestDist = 8.0;
      for (const m of gameState.mobs) {
        if (m.state === 'dead') continue;
        const d = Math.hypot(m.x - localPlayer.x, m.y - localPlayer.y);
        if (d < closestDist) {
          closestDist = d;
          closestMob = m;
        }
      }
      if (closestMob) {
        targetX = closestMob.x;
        targetY = closestMob.y;
        selectedTargetId = closestMob.id;
        selectedTargetType = 'mob';
      }
    } else if (firstPerson) {
      // first person: the crosshair (the 2D cursor is hidden under the 3D view)
      const aimPos = fpView.aimPoint(localPlayer, 6);
      targetX = aimPos.x;
      targetY = aimPos.y;
    } else if (lastCursor && renderer) {
      const aimPos = Isometric.screenToWorld(lastCursor.x, lastCursor.y, renderer.camera, renderer.viewW, renderer.viewH);
      if (aimPos) {
        targetX = aimPos.x;
        targetY = aimPos.y;
      }
    }

    // Direction calculation for Dash / Mobility skill
    let dirX = 0;
    let dirY = 0;
    if (aim) {
      const d = Math.hypot(aim.x - localPlayer.x, aim.y - localPlayer.y) || 1;
      dirX = (aim.x - localPlayer.x) / d;
      dirY = (aim.y - localPlayer.y) / d;
    } else if (slot === 'dash' && firstPerson) {
      // first person: the held WASD direction relative to the view, else straight ahead
      const kx = (activeKeys.d ? 1 : 0) - (activeKeys.a ? 1 : 0);
      const ky = (activeKeys.s ? 1 : 0) - (activeKeys.w ? 1 : 0);
      const wd = fpView.worldDir(kx, ky);
      dirX = wd.x;
      dirY = wd.y;
      localPlayer.facing = calculateFacingFromTo(0, 0, dirX, dirY);
    } else if (slot === 'dash') {
      if (activeKeys.w || activeKeys.a || activeKeys.s || activeKeys.d) {
        let dx = 0;
        let dy = 0;
        if (activeKeys.w) dy -= 1;
        if (activeKeys.s) dy += 1;
        if (activeKeys.a) dx -= 1;
        if (activeKeys.d) dx += 1;
        const len = Math.hypot(dx, dy) || 1;
        const normSx = dx / len;
        const normSy = dy / len;
        dirX = (normSx + normSy * 2) * 0.5;
        dirY = (normSy * 2 - normSx) * 0.5;
      } else if (localPlayer.targetX !== null && localPlayer.targetY !== null) {
        const d = Math.hypot(localPlayer.targetX - localPlayer.x, localPlayer.targetY - localPlayer.y);
        if (d > 0.1) {
          dirX = (localPlayer.targetX - localPlayer.x) / d;
          dirY = (localPlayer.targetY - localPlayer.y) / d;
        }
      }

      if (Math.hypot(dirX, dirY) < 0.001) {
        const facingVectors = {
          'E': { dx: 1, dy: -1 },
          'SE': { dx: 1, dy: 0 },
          'S': { dx: 1, dy: 1 },
          'SW': { dx: 0, dy: 1 },
          'W': { dx: -1, dy: 1 },
          'NW': { dx: -1, dy: 0 },
          'N': { dx: -1, dy: -1 },
          'NE': { dx: 0, dy: -1 }
        };
        const vec = facingVectors[localPlayer.facing] || { dx: 1, dy: 0 };
        dirX = vec.dx;
        dirY = vec.dy;
      }
    }

    socket.emit('player_skill', { skillSlot: slot, targetX, targetY, dirX, dirY });

    if (slot === 'dash' && renderer && localPlayer) {
      renderer.triggerDashAnimation({ playerId: localPlayer.id, duration: 340, facing: localPlayer.facing });
    }
  }

  function useClassSkill() {
    useSkill('skill1');
  }

  // Quick-slot potion types: key 1 = health, key 2 = mana
  const POTION_CHOICES = {
    health: [
      { id: 'health_potion', name: 'Health Potion', pct: 45, iconKey: 'hp_potion' },
      { id: 'greater_health_potion', name: 'Greater Health', pct: 75, iconKey: 'hp_potion' }
    ],
    mana: [
      { id: 'mana_potion', name: 'Mana Potion', pct: 50, iconKey: 'mp_potion' },
      { id: 'greater_mana_potion', name: 'Greater Mana', pct: 80, iconKey: 'mp_potion' }
    ]
  };

  function selectedPotion(p, kind) {
    const slots = p && p.inventory && p.inventory.potionSlots;
    return (slots && slots[kind]) || POTION_CHOICES[kind][0].id;
  }

  function potionCount(p, itemId) {
    if (!p || !p.inventory) return 0;
    if (itemId === 'health_potion') return p.inventory.healthPotions || 0;
    if (itemId === 'mana_potion') return p.inventory.manaPotions || 0;
    let total = 0;
    const items = p.inventory.items || [];
    for (let i = 0; i < items.length; i++) {
      if (items[i] && items[i].id === itemId) total += (items[i].count || 1);
    }
    return total;
  }

  const _potionLabelMeta = [
    { kind: 'health', label: document.getElementById('invHpLabel'), slot: document.getElementById('invHpSlot'), key: '1' },
    { kind: 'mana', label: document.getElementById('invMpLabel'), slot: document.getElementById('invMpSlot'), key: '2' }
  ];
  function renderPotionSlotLabels(p) {
    for (let i = 0; i < _potionLabelMeta.length; i++) {
      const m = _potionLabelMeta[i];
      const selId = selectedPotion(p, m.kind);
      const choices = POTION_CHOICES[m.kind];
      let current = choices[0];
      for (let j = 0; j < choices.length; j++) {
        if (choices[j].id === selId) { current = choices[j]; break; }
      }
      setText(m.label, current.name);
      setTitle(m.slot, `Click to choose ${m.kind === 'health' ? 'Health' : 'Mana'} potion for key ${m.key}`);
    }
  }

  function setPotionSlot(kind, itemId) {
    if (!localPlayer) return;
    const choices = POTION_CHOICES[kind];
    const next = choices.find(c => c.id === itemId) || choices[0];

    if (!localPlayer.inventory) localPlayer.inventory = {};
    if (!localPlayer.inventory.potionSlots) localPlayer.inventory.potionSlots = {};
    localPlayer.inventory.potionSlots[kind] = next.id;

    socket.emit('set_potion_slot', { kind, itemId: next.id });

    const count = potionCount(localPlayer, next.id);
    if (renderer) {
      const color = kind === 'health' ? '#4ade80' : '#38bdf8';
      renderer.addFloatingText(localPlayer.x, localPlayer.y - 0.7, `⇄ ${next.name} (${count})`, color, 14);
    }
    if (window.soundEngine) {
      if (window.soundEngine.playItemPickup) window.soundEngine.playItemPickup();
      else if (window.soundEngine.playBladeCharge) window.soundEngine.playBladeCharge();
    }
    updatePlayerHUD(localPlayer);
  }

  function switchPotionSlot(kind) {
    if (!localPlayer) return;
    const choices = POTION_CHOICES[kind];
    const idx = choices.findIndex(c => c.id === selectedPotion(localPlayer, kind));
    const next = choices[(idx + 1) % choices.length];
    setPotionSlot(kind, next.id);
  }

  // Potion cooldowns (server is authoritative and sends 'potion_cooldown');
  // both sizes of a kind share one cooldown: HP 10s, MP 5s
  const potionCd = { health: { left: 0, max: 10 }, mana: { left: 0, max: 5 } };
  const potionCdEls = {
    health: {
      overlay: document.getElementById('cdOverlayHpPotion'), text: document.getElementById('cdTextHpPotion'),
      mOverlay: document.getElementById('mobileCdHpPotion'), mText: document.getElementById('mobileCdTextHpPotion')
    },
    mana: {
      overlay: document.getElementById('cdOverlayMpPotion'), text: document.getElementById('cdTextMpPotion'),
      mOverlay: document.getElementById('mobileCdMpPotion'), mText: document.getElementById('mobileCdTextMpPotion')
    }
  };
  let _potionCdActive = false;
  const _POTION_KINDS = ['health', 'mana'];
  socket.on('potion_cooldown', (d) => {
    if (!d || !potionCd[d.kind]) return;
    potionCd[d.kind].left = (d.remainingMs || 0) / 1000;
    potionCd[d.kind].max = (d.totalMs || d.remainingMs || 1000) / 1000;
    _potionCdActive = true;
  });
  function updatePotionCooldowns(dt) {
    if (!_potionCdActive) return;
    let anyLeft = false;
    for (let i = 0; i < _POTION_KINDS.length; i++) {
      const kind = _POTION_KINDS[i];
      const cd = potionCd[kind], els = potionCdEls[kind];
      if (cd.left > 0) {
        cd.left = Math.max(0, cd.left - dt);
        if (cd.left > 0) anyLeft = true;
      }
      const pct = cd.left > 0 ? (cd.left / cd.max) * 100 : 0;
      const label = cd.left > 0 ? String(Math.ceil(cd.left)) : '';
      setElementHeightPct(els.overlay, pct);
      setElementHeightPct(els.mOverlay, pct);
      setText(els.text, label);
      setText(els.mText, label);
    }
    _potionCdActive = anyLeft;
  }

  function drinkPotion(type) {
    if (!localPlayer || localPlayer.isDead) return;
    const kind = (type === 'health' || type === 'mana') ? type
      : (type && /mana/.test(type.itemId) ? 'mana' : 'health');
    if (potionCd[kind].left > 0) {
      if (renderer) renderer.addFloatingText(localPlayer.x, localPlayer.y - 0.7, `⏳ ${Math.ceil(potionCd[kind].left)}s`, '#94a3b8', 12);
      return;
    }
    socket.emit('use_potion', type);
    window.soundEngine.playPotion();
  }

  // ---------------------------------------------------------------- auto potion
  // Settings > Controls: drink the selected HP / MP potion by itself when the
  // bar drops below a share of its max (0 = off). Saved per browser.
  const AUTO_POTION_GAP_MS = 1500;
  const autoPotion = { health: 0, mana: 0, last: { health: 0, mana: 0 } };
  try {
    const saved = JSON.parse(localStorage.getItem('slop_auto_potion') || '{}');
    autoPotion.health = Math.max(0, Math.min(90, Number(saved.health) || 0));
    autoPotion.mana = Math.max(0, Math.min(90, Number(saved.mana) || 0));
  } catch (_) { }

  function updateAutoPotion(now) {
    if (!autoPotion.health && !autoPotion.mana) return;
    const p = localPlayer;
    if (!p || p.isDead) return;
    for (let i = 0; i < _POTION_KINDS.length; i++) {
      const kind = _POTION_KINDS[i];
      const pct = autoPotion[kind];
      if (!pct || now - autoPotion.last[kind] < AUTO_POTION_GAP_MS || potionCd[kind].left > 0) continue;
      const cur = kind === 'health' ? p.hp : p.mp, max = kind === 'health' ? p.maxHp : p.maxMp;
      if (!max || (cur / max) * 100 >= pct) continue;
      if (potionCount(p, selectedPotion(p, kind)) <= 0) continue;
      autoPotion.last[kind] = now;
      drinkPotion(kind);
    }
  }

  // ---------------------------------------------------------------- key bindings
  // Hotbar actions can be rebound in Settings > Controls; saved per browser.
  // Movement (WASD / arrows), Enter, Esc and F2 stay fixed. A bound key wins
  // over the fixed menu shortcuts (C, I, H, O, K, M).
  const KEYBIND_ACTIONS = [
    { id: 'openPortal', label: 'Open Town Portal', def: 'KeyP', slot: 'slotTownPortal' },
    { id: 'target', label: 'Lock / Cycle Target', def: 'Tab', slot: 'slotTarget' },
    { id: 'attack', label: 'Basic Attack', def: 'Space', slot: 'slotAttack' },
    { id: 'slot1', label: 'Skill 1', def: 'KeyQ', slot: 'slotSkill1' },
    { id: 'slot2', label: 'Skill 2', def: 'KeyE', slot: 'slotSkill2' },
    { id: 'slot3', label: 'Skill 3', def: 'KeyR', slot: 'slotSkill3' },
    { id: 'ult', label: 'SP Signature (when charged)', def: 'KeyG', slot: 'slotUlt' },
    { id: 'dash', label: 'Dash / Mobility', def: 'Shift', slot: 'slotDash' },
    { id: 'weapon', label: 'Weapon Ability (Right Click too)', def: '', slot: 'slotWeapon' },
    { id: 'transform', label: 'SP Card Transform', def: 'KeyT', slot: 'slotSpCard' },
    { id: 'potionHp', label: 'Health Potion', def: 'Digit1', slot: 'slotHealthPotion' },
    { id: 'potionMp', label: 'Mana Potion', def: 'Digit2', slot: 'slotManaPotion' },
    { id: 'portal', label: 'Use Portal', def: 'KeyF' },
    { id: 'firstPerson', label: 'Toggle First-Person View', def: 'KeyV' }
  ];
  const RESERVED_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape', 'Enter', 'F2', 'F10']);
  const KEY_GLYPHS = { Space: 'SPC', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Control: 'CTRL', CapsLock: 'CAPS' };
  // left and right modifiers count as one key
  const normKey = (code) => String(code || '').replace(/^(Shift|Control|Alt|Meta)(Left|Right)$/, '$1');
  const keyLabel = (code) => !code ? '—' : KEY_GLYPHS[code] || (code.startsWith('Key') ? code.slice(3)
    : code.startsWith('Digit') ? code.slice(5) : code.startsWith('Numpad') ? 'N' + code.slice(6) : code.toUpperCase().slice(0, 5));
  const keyBinds = Object.fromEntries(KEYBIND_ACTIONS.map(a => [a.id, a.def]));
  try {
    const saved = JSON.parse(localStorage.getItem('slop_keybinds') || '{}');
    for (const a of KEYBIND_ACTIONS) if (typeof saved[a.id] === 'string' && !RESERVED_KEYS.has(saved[a.id])) keyBinds[a.id] = saved[a.id];
  } catch (_) { }
  const saveKeyBinds = () => { try { localStorage.setItem('slop_keybinds', JSON.stringify(keyBinds)); } catch (_) { } };
  const actionForKey = (code) => { const k = normKey(code); return k ? KEYBIND_ACTIONS.find(a => keyBinds[a.id] === k) : null; };

  function runKeyAction(a) {
    if (a.id === 'openPortal') castOpenTownPortal();
    else if (a.id === 'target') cycleNextTarget();
    else if (a.id === 'attack') useBasicAttack();
    else if (a.id === 'transform') requestTransform();
    else if (a.id === 'potionHp') drinkPotion('health');
    else if (a.id === 'potionMp') drinkPotion('mana');
    else if (a.id === 'portal') usePortal();
    else if (a.id === 'firstPerson') toggleFirstPerson();
    else useSkill(a.id);
  }

  // ---- First-person view: swoops the camera down from the iso view to the
  // hero's eyes; WASD then moves relative to the look direction, the mouse
  // looks around (pointer lock) and skills fire where you look
  let fpAimFacing = null;
  function toggleFirstPerson() {
    if (!fpView) return;
    const on = fpView.toggle();
    fpAimFacing = null;
    if (!on && localPlayer && !faceCursorOn) socket.emit('player_input', { type: 'aim_facing', facing: null });
    sentAimFacing = null;
    updateWASDInput();
    if (renderer && localPlayer) renderer.addFloatingText(localPlayer.x, localPlayer.y - 0.7, on ? 'First-Person View' : 'Isometric View', '#e2e8f0', 14);
  }
  // face where the camera looks, so attacks and skills go that way
  function syncFirstPersonFacing() {
    if (!fpView || !fpView.active || !localPlayer || localPlayer.isDead) return;
    const facing = fpView.facing();
    localPlayer.facing = facing;
    if (facing !== fpAimFacing) {
      fpAimFacing = facing;
      socket.emit('player_input', { type: 'aim_facing', facing });
    }
  }
  if (fpView) {
    let lastTurnSend = 0;
    fpView.onTurn = () => {
      syncFirstPersonFacing();
      // re-aim a held WASD walk at the new heading (throttled)
      const now = performance.now();
      if ((activeKeys.w || activeKeys.a || activeKeys.s || activeKeys.d) && now - lastTurnSend > 60) {
        lastTurnSend = now;
        updateWASDInput();
      }
    };
    fpView.onClick = (button, worldPos) => {
      if (!localPlayer || localPlayer.isDead) return;
      if (button === 2) { useSkill('weapon', worldPos || undefined); return; }
      if (button !== 0) return;
      // looking at the sky or far away: a plain attack forward
      if (!worldPos) { useBasicAttack(); return; }
      // a monster / NPC / chest under the crosshair goes through the normal click handling;
      // clicking the ground walks there
      handlePointerAction({ button: 0 }, false, worldPos);
    };
  }

  // Hotbar key badges and the key named in each slot's tooltip
  function refreshKeyLabels() {
    for (const a of KEYBIND_ACTIONS) {
      const slotEl = a.slot && document.getElementById(a.slot);
      if (!slotEl) continue;
      const label = keyLabel(keyBinds[a.id]);
      const shown = a.id === 'weapon' ? (keyBinds.weapon ? `${label}/RMB` : 'RMB') : label;
      const badge = slotEl.querySelector('.slot-key');
      if (badge) badge.textContent = shown;
      if (slotEl.title) slotEl.title = slotEl.title.replace(/\[[^\]\s]{1,12}\]/, `[${shown}]`);
    }
  }
  refreshKeyLabels();

  function sendChatMessage() {
    const text = chatInput.value.trim();
    if (text) {
      if (text.startsWith('/invite ') || text.startsWith('/party ')) {
        const parts = text.split(' ');
        const targetName = parts.slice(1).join(' ').trim();
        if (targetName) {
          socket.emit('party_invite', { targetName });
        }
      } else if (text === '/leave') {
        socket.emit('party_leave');
      } else if (text.startsWith('/kick ')) {
        const parts = text.split(' ');
        const targetName = parts.slice(1).join(' ').trim();
        let partyHandled = false;
        if (targetName && currentParty && currentParty.members && currentParty.leaderId === localPlayerId) {
          const member = currentParty.members.find(m => m.name.toLowerCase() === targetName.toLowerCase());
          if (member) {
            socket.emit('party_kick', { targetId: member.id });
            partyHandled = true;
          }
        }
        if (!partyHandled) {
          socket.emit('send_chat', text);
        }
      } else {
        socket.emit('send_chat', text);
      }
      chatInput.value = '';
    }
    chatInput.blur();
  }

  // ---- Shining On-Screen Raid Event Rail Banner ----
  const raidEventRail = document.getElementById('raidEventRail');
  const raidRailText = document.getElementById('raidRailText');
  let _raidRailTimer = null;
  function showRaidEventRail(rawText, variant) {
    if (!raidEventRail || !raidRailText) return;
    const clean = String(rawText || '').replace(/^[☠️⚔️💨🏆🌟🔥]+\s*/, '').trim();
    const badgeEl = raidEventRail.querySelector('.raid-rail-badge');
    if (badgeEl) {
      badgeEl.textContent = variant === 'victory' ? '🏆 RAID CLEARED' : variant === 'retreat' ? '💨 RAID RETREAT' : '☠ RAID EVENT';
    }
    raidEventRail.classList.remove('is-victory', 'is-retreat', 'is-showing');
    if (variant === 'victory') raidEventRail.classList.add('is-victory');
    else if (variant === 'retreat') raidEventRail.classList.add('is-retreat');
    raidRailText.innerHTML = escapeHtml(clean)
      .replace(/\[([^\]]+)\]/g, '<b class="raid-hl">$1</b>');
    raidEventRail.style.display = 'block';
    void raidEventRail.offsetWidth;
    raidEventRail.classList.add('is-showing');
    if (variant === 'spawn' && window.soundEngine && window.soundEngine.playBossWarning) {
      window.soundEngine.playBossWarning();
    } else if (variant === 'victory' && window.soundEngine && window.soundEngine.playLevelUp) {
      window.soundEngine.playLevelUp();
    }
    clearTimeout(_raidRailTimer);
    _raidRailTimer = setTimeout(() => {
      raidEventRail.classList.remove('is-showing');
      setTimeout(() => { if (!raidEventRail.classList.contains('is-showing')) raidEventRail.style.display = 'none'; }, 350);
    }, 9500);
  }
  if (raidEventRail) {
    raidEventRail.addEventListener('click', () => {
      clearTimeout(_raidRailTimer);
      raidEventRail.classList.remove('is-showing');
      raidEventRail.style.display = 'none';
    });
  }

  function appendChatMessage(msg) {
    const div = document.createElement('div');
    const txt = String((msg && msg.text) || '');
    const isRaidSpawn = msg.senderId === 'system' && (/RAID EVENT!/i.test(txt) || /has awakened in \[/i.test(txt));
    const isRaidVictory = msg.senderId === 'system' && (/RAID BOSS SLAIN|RAID CLEARED|RAID VICTORY|fell to the heroes|bounty awarded/i.test(txt));
    const isRaidRetreat = msg.senderId === 'system' && (/retreats into the deep/i.test(txt));
    const isRaidMsg = isRaidSpawn || isRaidVictory || isRaidRetreat;

    div.className = `chat-msg ${msg.senderClass || ''}${isRaidMsg ? ' raid-event' : ''}${isRaidVictory ? ' is-victory' : ''}`;
    if (msg.senderId === 'system') {
      if (isRaidMsg) {
        const tag = isRaidVictory ? 'RAID CLEAR' : isRaidRetreat ? 'RAID' : 'RAID EVENT';
        const formatted = escapeHtml(txt.replace(/^[☠️⚔️💨🏆🌟🔥]+\s*/, ''))
          .replace(/RAID EVENT!\s*/i, '')
          .replace(/\[([^\]]+)\]/g, '<b class="raid-hl">$1</b>');
        div.innerHTML = `<span class="raid-chat-badge">${tag}</span> <span class="raid-chat-body">${formatted}</span>`;
        showRaidEventRail(txt, isRaidVictory ? 'victory' : isRaidRetreat ? 'retreat' : 'spawn');
      } else {
        div.textContent = txt;
      }
    } else {
      div.innerHTML = `<span class="sender">[${escapeHtml(msg.senderName)}]:</span> ${escapeHtml(txt)}`;
    }
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // --- Game Settings, GUI Scale & Master Audio Controls ---
  const settingsModal = document.getElementById('settingsModal');
  const btnSettingsToggle = document.getElementById('btnSettingsToggle');
  const btnCloseSettings = document.getElementById('btnCloseSettings');
  const mBtnOpenSettings = document.getElementById('mBtnOpenSettings');
  const sliderGuiScale = document.getElementById('sliderGuiScale');
  const lblGuiScaleVal = document.getElementById('lblGuiScaleVal');
  const guiScalePresets = document.querySelectorAll('.gui-scale-preset[data-scale]');
  const graphicsPresets = document.querySelectorAll('.gui-scale-preset[data-quality]');
  const lblGraphicsVal = document.getElementById('lblGraphicsVal');
  const btnResetGuiScale = document.getElementById('btnResetGuiScale');
  const btnSettingsResetCamera = document.getElementById('btnSettingsResetCamera');
  const sliderBgm = document.getElementById('sliderBgm');
  const sliderSfx = document.getElementById('sliderSfx');
  const lblBgmVal = document.getElementById('lblBgmVal');
  const lblSfxVal = document.getElementById('lblSfxVal');
  const btnSettingsMuteToggle = document.getElementById('btnSettingsMuteToggle');
  const iconSettingsMute = document.getElementById('iconSettingsMute');
  const lblSettingsMute = document.getElementById('lblSettingsMute');

  // GUI Scale logic (persisted in localStorage)
  let currentGuiScalePct = 100;
  try {
    const saved = localStorage.getItem('slop_gui_scale');
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (parsed >= 60 && parsed <= 160) currentGuiScalePct = parsed;
    }
  } catch (_) { }

  function applyGuiScale(pct) {
    currentGuiScalePct = Math.max(60, Math.min(150, pct));
    const factor = (currentGuiScalePct / 100).toFixed(2);
    document.documentElement.style.setProperty('--gui-scale', factor);
    if (lblGuiScaleVal) lblGuiScaleVal.textContent = `${currentGuiScalePct}%`;
    if (sliderGuiScale && parseInt(sliderGuiScale.value, 10) !== currentGuiScalePct) {
      sliderGuiScale.value = currentGuiScalePct;
    }
    guiScalePresets.forEach(b => {
      const p = parseInt(b.dataset.scale, 10);
      b.classList.toggle('active', p === currentGuiScalePct);
    });
    try {
      localStorage.setItem('slop_gui_scale', currentGuiScalePct.toString());
    } catch (_) { }
  }

  // Initial apply on boot
  applyGuiScale(currentGuiScalePct);

  if (sliderGuiScale) {
    sliderGuiScale.addEventListener('input', (e) => {
      applyGuiScale(parseInt(e.target.value, 10));
    });
  }

  guiScalePresets.forEach(btn => {
    btn.addEventListener('click', () => {
      const scale = parseInt(btn.dataset.scale, 10);
      if (scale) applyGuiScale(scale);
    });
  });

  if (btnResetGuiScale) {
    btnResetGuiScale.addEventListener('click', () => {
      applyGuiScale(100);
    });
  }

  // Graphics quality (persisted in localStorage): the world is drawn into a
  // smaller canvas buffer and stretched, which is what slow laptops need most.
  // Auto starts sharp and steps down while the frame rate stays low.
  const GRAPHICS_SCALES = { high: 1, medium: 0.75, low: 0.55, potato: 0.42 };
  const AUTO_SCALE_STEPS = [1, 0.75, 0.55, 0.42];
  const AUTO_LOW_FPS = 42;          // average fps over one window that counts as lagging
  const AUTO_WINDOW_MS = 2000;
  let graphicsQuality = 'auto';
  let autoScaleStep = 0;
  const fpsWindow = { start: 0, frames: 0 };
  try {
    const saved = localStorage.getItem('slop_graphics_quality');
    if (saved === 'auto' || GRAPHICS_SCALES[saved]) graphicsQuality = saved;
    // Auto resumes at the level it settled on last time, so a slow PC does not
    // sit through several laggy seconds of High every launch; a first launch on
    // a machine reporting 2 cores or 2 GB of memory starts at Low
    const savedStep = parseInt(localStorage.getItem('slop_auto_step'), 10);
    if (savedStep >= 0 && savedStep < AUTO_SCALE_STEPS.length) autoScaleStep = savedStep;
    else if ((navigator.hardwareConcurrency || 8) <= 2 || (navigator.deviceMemory || 8) <= 2) autoScaleStep = 2;
  } catch (_) { }

  function applyGraphicsQuality(quality) {
    graphicsQuality = quality;
    const scale = quality === 'auto' ? AUTO_SCALE_STEPS[autoScaleStep] : (GRAPHICS_SCALES[quality] || 1);
    renderer.setRenderScale(scale);
    const effQuality = quality === 'auto'
      ? (autoScaleStep >= 3 ? 'potato' : (autoScaleStep >= 2 ? 'low' : (autoScaleStep >= 1 ? 'medium' : 'high')))
      : quality;
    if (renderer.setQuality) {
      renderer.setQuality(effQuality);
    } else {
      renderer.lowEffects = quality === 'low' || quality === 'potato' || (quality === 'auto' && autoScaleStep >= 2);
    }
    fpsWindow.start = 0;
    graphicsPresets.forEach(b => b.classList.toggle('active', b.dataset.quality === quality));
    if (lblGraphicsVal) {
      const label = quality === 'potato' ? 'Potato' : (quality.charAt(0).toUpperCase() + quality.slice(1));
      lblGraphicsVal.textContent = `${label} · ${Math.round(scale * 100)}%`;
    }
    try {
      localStorage.setItem('slop_graphics_quality', quality);
    } catch (_) { }
  }

  // Called once per frame by the game loop
  function trackFrameRate(now) {
    // only judge the world itself, not the login screen's 3D class preview
    if (graphicsQuality !== 'auto' || autoScaleStep >= AUTO_SCALE_STEPS.length - 1 || !localPlayer) return;
    // a long gap (tab hidden, alert, loading) is not lag; start a fresh window
    if (!fpsWindow.start || now - fpsWindow.last > 250) {
      fpsWindow.start = now;
      fpsWindow.frames = 0;
    }
    fpsWindow.last = now;
    fpsWindow.frames++;
    const elapsed = now - fpsWindow.start;
    if (elapsed < AUTO_WINDOW_MS) return;
    const fps = (fpsWindow.frames * 1000) / elapsed;
    fpsWindow.start = 0;
    if (fps < AUTO_LOW_FPS) {
      autoScaleStep++;
      try { localStorage.setItem('slop_auto_step', String(autoScaleStep)); } catch (_) { }
      applyGraphicsQuality('auto');
      afterQualityChange();
    }
  }

  applyGraphicsQuality(graphicsQuality);

  graphicsPresets.forEach(btn => {
    btn.addEventListener('click', () => {
      // picking Auto again gives it a fresh start at full sharpness
      if (btn.dataset.quality === 'auto') {
        autoScaleStep = 0;
        try { localStorage.removeItem('slop_auto_step'); } catch (_) { }
      }
      applyGraphicsQuality(btn.dataset.quality);
      afterQualityChange();
    });
  });

  // Potato and back: re-apply its 30 FPS cap and pull the camera in to its zoom limit
  function afterQualityChange() {
    applyTargetFps(targetFps);
    renderer.camera.zoom = Math.max(minZoom(), renderer.camera.zoom);
  }

  // Target FPS limiter (30 FPS eco, 60 FPS, Uncapped)
  const targetFpsPresets = document.querySelectorAll('.gui-scale-preset[data-fps]');
  const lblFpsLimitVal = document.getElementById('lblFpsLimitVal');
  let targetFps = 0; // 0 = uncapped
  let frameInterval = 0; // ms
  let lastRenderTime = 0;

  try {
    const savedFps = localStorage.getItem('slop_target_fps');
    if (savedFps !== null) {
      const parsed = parseInt(savedFps, 10);
      if (!isNaN(parsed) && (parsed === 0 || parsed === 30 || parsed === 60)) {
        targetFps = parsed;
      }
    }
  } catch (_) { }

  // Potato runs at 30 FPS unless the player picked a limit themselves: half the
  // frames is half the CPU work, and a cooler laptop throttles itself less
  const POTATO_FPS = 30;
  function applyTargetFps(fps) {
    targetFps = parseInt(fps, 10) || 0;
    const effective = targetFps || (renderer.potatoMode ? POTATO_FPS : 0);
    frameInterval = effective > 0 ? (1000 / effective) : 0;
    targetFpsPresets.forEach(b => b.classList.toggle('active', parseInt(b.dataset.fps, 10) === targetFps));
    if (lblFpsLimitVal) {
      lblFpsLimitVal.textContent = targetFps ? `${targetFps} FPS` : (effective ? `${effective} FPS (Potato)` : 'Uncapped');
    }
    try {
      localStorage.setItem('slop_target_fps', targetFps.toString());
    } catch (_) { }
  }
  applyTargetFps(targetFps);

  targetFpsPresets.forEach(btn => {
    btn.addEventListener('click', () => {
      applyTargetFps(btn.dataset.fps);
    });
  });

  // 3D Town Props mode (Auto, On, Off/2D Fast)
  const townPropsPresets = document.querySelectorAll('.gui-scale-preset[data-props]');
  const lblTownPropsVal = document.getElementById('lblTownPropsVal');
  let townPropsMode = 'auto';

  try {
    const savedProps = localStorage.getItem('slop_town_props');
    if (savedProps === 'auto' || savedProps === 'on' || savedProps === 'off') {
      townPropsMode = savedProps;
    }
  } catch (_) { }

  function applyTownPropsMode(mode) {
    townPropsMode = mode;
    if (renderer && renderer.setTownPropsMode) {
      renderer.setTownPropsMode(mode);
    }
    townPropsPresets.forEach(b => b.classList.toggle('active', b.dataset.props === mode));
    if (lblTownPropsVal) {
      lblTownPropsVal.textContent = mode === 'auto' ? 'Auto' : (mode === 'on' ? '3D On' : '2D Fast');
    }
    try {
      localStorage.setItem('slop_town_props', mode);
    } catch (_) { }
  }
  applyTownPropsMode(townPropsMode);

  townPropsPresets.forEach(btn => {
    btn.addEventListener('click', () => {
      applyTownPropsMode(btn.dataset.props);
    });
  });

  // Face the Cursor (On / Off)
  const faceCursorPresets = document.querySelectorAll('.gui-scale-preset[data-facecursor]');
  const lblFaceCursorVal = document.getElementById('lblFaceCursorVal');
  try {
    faceCursorOn = localStorage.getItem('slop_face_cursor') === 'on';
  } catch (_) { }

  function applyFaceCursor(on) {
    faceCursorOn = on;
    faceCursorPresets.forEach(b => b.classList.toggle('active', b.dataset.facecursor === (on ? 'on' : 'off')));
    if (lblFaceCursorVal) lblFaceCursorVal.textContent = on ? 'On' : 'Off';
    if (!on && sentAimFacing) socket.emit('player_input', { type: 'aim_facing', facing: null });
    sentAimFacing = null;
    try {
      localStorage.setItem('slop_face_cursor', on ? 'on' : 'off');
    } catch (_) { }
  }
  applyFaceCursor(faceCursorOn);

  faceCursorPresets.forEach(btn => {
    btn.addEventListener('click', () => {
      applyFaceCursor(btn.dataset.facecursor === 'on');
    });
  });

  // Monster Lock Target (On / Off, Enabled by default)
  const lockTargetPresets = document.querySelectorAll('.gui-scale-preset[data-locktarget]');
  const lblLockTargetVal = document.getElementById('lblLockTargetVal');
  try {
    const saved = localStorage.getItem('slop_lock_target');
    monsterLockTargetOn = saved !== 'off'; // default: true (On)
  } catch (_) { }

  function applyMonsterLockTarget(on) {
    monsterLockTargetOn = on;
    lockTargetPresets.forEach(b => b.classList.toggle('active', b.dataset.locktarget === (on ? 'on' : 'off')));
    if (lblLockTargetVal) lblLockTargetVal.textContent = on ? 'On' : 'Off';
    if (!on) {
      selectedTargetId = null;
      selectedTargetType = null;
      if (targetHud) targetHud.classList.remove('active');
      const elemBadge = document.getElementById('targetElementBadge');
      if (elemBadge) elemBadge.style.display = 'none';
      const weakRow = document.getElementById('targetWeaknessRow');
      if (weakRow) weakRow.style.display = 'none';
    }
    try {
      localStorage.setItem('slop_lock_target', on ? 'on' : 'off');
    } catch (_) { }
  }
  applyMonsterLockTarget(monsterLockTargetOn);

  lockTargetPresets.forEach(btn => {
    btn.addEventListener('click', () => {
      applyMonsterLockTarget(btn.dataset.locktarget === 'on');
    });
  });

  // Auto HP / MP potion thresholds
  for (const [kind, sliderId, lblId] of [['health', 'sliderAutoHp', 'lblAutoHpVal'], ['mana', 'sliderAutoMp', 'lblAutoMpVal']]) {
    const slider = document.getElementById(sliderId), lbl = document.getElementById(lblId);
    if (!slider) continue;
    const show = () => { if (lbl) lbl.textContent = autoPotion[kind] ? `< ${autoPotion[kind]}%` : 'Off'; };
    slider.value = autoPotion[kind];
    show();
    slider.addEventListener('input', () => {
      autoPotion[kind] = Number(slider.value) || 0;
      show();
      try { localStorage.setItem('slop_auto_potion', JSON.stringify({ health: autoPotion.health, mana: autoPotion.mana })); } catch (_) { }
    });
  }

  // Key binding editor: click a key, press the new one
  const keybindList = document.getElementById('keybindList');
  let keybindListening = null; // action id waiting for a key
  function renderKeybinds() {
    if (!keybindList) return;
    keybindList.innerHTML = KEYBIND_ACTIONS.map(a => `
      <div class="keybind-row">
        <span>${a.label}</span>
        <button type="button" class="keybind-key${keybindListening === a.id ? ' listening' : ''}" data-bind="${a.id}">${keybindListening === a.id ? 'Press a key...' : keyLabel(keyBinds[a.id])}</button>
      </div>`).join('');
  }
  if (keybindList) {
    keybindList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-bind]');
      if (!btn) return;
      keybindListening = keybindListening === btn.dataset.bind ? null : btn.dataset.bind;
      renderKeybinds();
    });
    // capture phase, so the game and the dialog never see the key being bound
    window.addEventListener('keydown', (e) => {
      if (!keybindListening) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const id = keybindListening;
      const code = normKey(e.code);
      if (code === 'Escape') { keybindListening = null; renderKeybinds(); return; }
      if (code === 'Backspace' || code === 'Delete') keyBinds[id] = '';
      else if (RESERVED_KEYS.has(code)) {
        // movement / chat / menu keys stay fixed: say so on the button, keep listening
        const btn = keybindList.querySelector(`[data-bind="${id}"]`);
        if (btn) btn.textContent = `${keyLabel(code)} is reserved`;
        return;
      } else {
        // a key already used by another action swaps over
        const other = KEYBIND_ACTIONS.find(a => a.id !== id && keyBinds[a.id] === code);
        if (other) keyBinds[other.id] = keyBinds[id];
        keyBinds[id] = code;
      }
      keybindListening = null;
      saveKeyBinds();
      renderKeybinds();
      refreshKeyLabels();
    }, true);
  }
  const btnResetKeybinds = document.getElementById('btnResetKeybinds');
  if (btnResetKeybinds) btnResetKeybinds.addEventListener('click', () => {
    for (const a of KEYBIND_ACTIONS) keyBinds[a.id] = a.def;
    keybindListening = null;
    saveKeyBinds();
    renderKeybinds();
    refreshKeyLabels();
  });
  renderKeybinds();

  // Tell the server which way the mouse is from the hero: on change, and
  // every 1.5 s so a fresh login or map change picks it up again
  function updateAimFacing(now) {
    if (fpView && fpView.active) {
      // re-send now and then so a map change / respawn keeps the look direction
      if (now - sentAimAt > 1500) { fpAimFacing = null; sentAimAt = now; }
      syncFirstPersonFacing();
      return;
    }
    if (!faceCursorOn || !lastCursor || !localPlayer || localPlayer.isDead) return;
    const aim = Isometric.screenToWorld(lastCursor.x, lastCursor.y, renderer.camera, renderer.viewW, renderer.viewH);
    const facing = calculateFacingFromTo(localPlayer.x, localPlayer.y, aim.x, aim.y);
    if (facing === sentAimFacing && now - sentAimAt < 1500) return;
    sentAimFacing = facing;
    sentAimAt = now;
    socket.emit('player_input', { type: 'aim_facing', facing });
  }

  // VFX & Particles quality (Auto, Full, Reduced, Minimal)
  const vfxPresets = document.querySelectorAll('.gui-scale-preset[data-vfx]');
  const lblVfxVal = document.getElementById('lblVfxVal');
  let vfxLevel = 'auto';

  try {
    const savedVfx = localStorage.getItem('slop_vfx_level');
    if (savedVfx === 'auto' || savedVfx === 'full' || savedVfx === 'reduced' || savedVfx === 'minimal') {
      vfxLevel = savedVfx;
    }
  } catch (_) { }

  function applyVfxLevel(level) {
    vfxLevel = level;
    if (renderer && renderer.setVfxLevel) {
      renderer.setVfxLevel(level);
    }
    vfxPresets.forEach(b => b.classList.toggle('active', b.dataset.vfx === level));
    if (lblVfxVal) {
      lblVfxVal.textContent = level.charAt(0).toUpperCase() + level.slice(1);
    }
    try {
      localStorage.setItem('slop_vfx_level', level);
    } catch (_) { }
  }
  applyVfxLevel(vfxLevel);

  vfxPresets.forEach(btn => {
    btn.addEventListener('click', () => {
      applyVfxLevel(btn.dataset.vfx);
    });
  });

  // Lighting quality (Auto, Smooth, Simple, Off): dungeon darkness, torch glow
  const lightingPresets = document.querySelectorAll('.gui-scale-preset[data-lighting]');
  const lblLightingVal = document.getElementById('lblLightingVal');
  const LIGHTING_MODES = ['auto', 'smooth', 'simple', 'off'];
  let lightingMode = 'auto';
  try {
    const savedLighting = localStorage.getItem('slop_lighting');
    if (LIGHTING_MODES.includes(savedLighting)) lightingMode = savedLighting;
  } catch (_) { }

  function applyLightingMode(mode) {
    lightingMode = mode;
    if (renderer && renderer.setLightingMode) renderer.setLightingMode(mode);
    lightingPresets.forEach(b => b.classList.toggle('active', b.dataset.lighting === mode));
    if (lblLightingVal) lblLightingVal.textContent = mode.charAt(0).toUpperCase() + mode.slice(1);
    try { localStorage.setItem('slop_lighting', mode); } catch (_) { }
  }
  applyLightingMode(lightingMode);

  lightingPresets.forEach(btn => {
    btn.addEventListener('click', () => applyLightingMode(btn.dataset.lighting));
  });

  // Other players' skill effects (All, Reduced, Own only)
  const otherFxPresets = document.querySelectorAll('.gui-scale-preset[data-otherfx]');
  const lblOtherFxVal = document.getElementById('lblOtherFxVal');
  const OTHER_FX_LABELS = { all: 'All', reduced: 'Reduced', own: 'Own Only' };
  let otherFxMode = 'all';
  try {
    const saved = localStorage.getItem('slop_other_fx');
    if (OTHER_FX_LABELS[saved]) otherFxMode = saved;
  } catch (_) { }

  function applyOtherFxMode(mode) {
    otherFxMode = mode;
    if (renderer && renderer.setOtherFxMode) renderer.setOtherFxMode(mode);
    otherFxPresets.forEach(b => b.classList.toggle('active', b.dataset.otherfx === mode));
    if (lblOtherFxVal) lblOtherFxVal.textContent = OTHER_FX_LABELS[mode];
    try { localStorage.setItem('slop_other_fx', mode); } catch (_) { }
  }
  applyOtherFxMode(otherFxMode);
  otherFxPresets.forEach(btn => btn.addEventListener('click', () => applyOtherFxMode(btn.dataset.otherfx)));

  // Render distance (Full, Far, Medium, Near), in tiles from your hero
  const renderDistPresets = document.querySelectorAll('.gui-scale-preset[data-renderdist]');
  const lblRenderDistVal = document.getElementById('lblRenderDistVal');
  const RENDER_DISTANCES = { full: { tiles: Infinity, label: 'Full' }, far: { tiles: 14, label: 'Far' }, medium: { tiles: 10, label: 'Medium' }, near: { tiles: 7, label: 'Near' } };
  let renderDist = 'full';
  try {
    const saved = localStorage.getItem('slop_render_distance');
    if (RENDER_DISTANCES[saved]) renderDist = saved;
  } catch (_) { }

  function applyRenderDistance(key) {
    renderDist = key;
    if (renderer && renderer.setRenderDistance) renderer.setRenderDistance(RENDER_DISTANCES[key].tiles);
    renderDistPresets.forEach(b => b.classList.toggle('active', b.dataset.renderdist === key));
    if (lblRenderDistVal) lblRenderDistVal.textContent = RENDER_DISTANCES[key].label;
    try { localStorage.setItem('slop_render_distance', key); } catch (_) { }
  }
  applyRenderDistance(renderDist);
  renderDistPresets.forEach(btn => btn.addEventListener('click', () => applyRenderDistance(btn.dataset.renderdist)));

  if (btnSettingsResetCamera) {
    btnSettingsResetCamera.addEventListener('click', () => {
      if (renderer && renderer.resetCamera) {
        renderer.resetCamera();
      } else if (renderer && renderer.camera) {
        renderer.camera.zoom = 1;
      }
      if (window.soundEngine && window.soundEngine.playLevelUp) {
        window.soundEngine.playLevelUp();
      }
    });
  }

  // Audio Controls inside Settings
  if (sliderBgm && window.soundEngine) {
    const bgmPct = Math.round((window.soundEngine.bgmVolume !== undefined ? window.soundEngine.bgmVolume : 0.6) * 100);
    sliderBgm.value = bgmPct;
    if (lblBgmVal) lblBgmVal.textContent = `${bgmPct}%`;
    sliderBgm.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      if (lblBgmVal) lblBgmVal.textContent = `${val}%`;
      window.soundEngine.setBgmVolume(val / 100);
    });
  }

  if (sliderSfx && window.soundEngine) {
    const sfxPct = Math.round((window.soundEngine.sfxVolume !== undefined ? window.soundEngine.sfxVolume : 0.7) * 100);
    sliderSfx.value = sfxPct;
    if (lblSfxVal) lblSfxVal.textContent = `${sfxPct}%`;
    sliderSfx.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      if (lblSfxVal) lblSfxVal.textContent = `${val}%`;
      window.soundEngine.setSfxVolume(val / 100);
    });
  }

  function updateMuteStateUI() {
    if (!window.soundEngine) return;
    const isMuted = !!window.soundEngine.muted;
    if (lblSettingsMute) lblSettingsMute.textContent = isMuted ? '🔊 Unmute All Audio' : '🔇 Mute All Audio';
    if (iconSettingsMute) iconSettingsMute.dataset.pxi = isMuted ? 'mute' : 'sound';
    if (btnSettingsMuteToggle) {
      btnSettingsMuteToggle.classList.toggle('is-muted', isMuted);
    }
  }

  if (btnSettingsMuteToggle) {
    btnSettingsMuteToggle.addEventListener('click', () => {
      if (window.soundEngine) {
        window.soundEngine.toggleMute();
        updateMuteStateUI();
      }
    });
  }

  // Settings category tabs (Interface / Graphics / Audio / Gameplay / Controls);
  // the last one opened is remembered per browser
  const settingsTabs = document.querySelectorAll('.settings-tab[data-settings-tab]');
  const settingsPanes = document.querySelectorAll('[data-settings-pane]');
  function showSettingsTab(tab) {
    if (![...settingsTabs].some(b => b.dataset.settingsTab === tab)) tab = 'interface';
    settingsTabs.forEach(b => {
      const on = b.dataset.settingsTab === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    settingsPanes.forEach(p => p.classList.toggle('is-hidden', p.dataset.settingsPane !== tab));
    const body = settingsModal && settingsModal.querySelector('.settings-modal-body');
    if (body) body.scrollTop = 0;
    try { localStorage.setItem('slop_settings_tab', tab); } catch (_) { }
  }
  settingsTabs.forEach(b => b.addEventListener('click', () => showSettingsTab(b.dataset.settingsTab)));
  let savedSettingsTab = 'interface';
  try { savedSettingsTab = localStorage.getItem('slop_settings_tab') || 'interface'; } catch (_) { }
  showSettingsTab(savedSettingsTab);

  function openSettingsModal() {
    if (!settingsModal) return;
    updateMuteStateUI();
    if (sliderGuiScale) sliderGuiScale.value = currentGuiScalePct;
    if (lblGuiScaleVal) lblGuiScaleVal.textContent = `${currentGuiScalePct}%`;
    settingsModal.style.display = 'flex';
  }

  function closeSettingsModal() {
    if (settingsModal) settingsModal.style.display = 'none';
  }

  function toggleSettingsModal() {
    if (!settingsModal) return;
    if (settingsModal.style.display === 'flex') {
      closeSettingsModal();
    } else {
      openSettingsModal();
    }
  }

  if (btnSettingsToggle) {
    btnSettingsToggle.addEventListener('click', toggleSettingsModal);
  }
  if (btnCloseSettings) {
    btnCloseSettings.addEventListener('click', closeSettingsModal);
  }
  if (mBtnOpenSettings) {
    mBtnOpenSettings.addEventListener('click', () => {
      const mobileDrawer = document.getElementById('mobileMenuDrawer');
      if (mobileDrawer) mobileDrawer.style.display = 'none';
      openSettingsModal();
    });
  }

  function toggleAudio() {
    if (window.soundEngine) {
      window.soundEngine.toggleMute();
      updateMuteStateUI();
    }
  }

  // --- Party System Client Logic ---
  let currentParty = null;
  let pendingPartyInvite = null;
  const partyFrame = document.getElementById('partyFrame');
  const partyCountText = document.getElementById('partyCountText');
  const partyMembersList = document.getElementById('partyMembersList');
  const btnLeaveParty = document.getElementById('btnLeaveParty');
  const partyInviteBanner = document.getElementById('partyInviteBanner');
  const partyInviterName = document.getElementById('partyInviterName');
  const btnAcceptParty = document.getElementById('btnAcceptParty');
  const btnDeclineParty = document.getElementById('btnDeclineParty');

  if (btnLeaveParty) {
    btnLeaveParty.addEventListener('click', async () => {
      const ok = window.UXConfirm
        ? await window.UXConfirm({ title: 'LEAVE PARTY', body: 'Leave this party? You can be invited again later.', confirmLabel: 'LEAVE' })
        : true;
      if (ok) socket.emit('party_leave');
    });
  }

  if (btnAcceptParty) {
    btnAcceptParty.addEventListener('click', () => {
      if (pendingPartyInvite) {
        socket.emit('party_accept', { partyId: pendingPartyInvite.partyId });
        pendingPartyInvite = null;
      }
      if (partyInviteBanner) partyInviteBanner.style.display = 'none';
    });
  }

  if (btnDeclineParty) {
    btnDeclineParty.addEventListener('click', () => {
      if (pendingPartyInvite) {
        socket.emit('party_decline', { inviterId: pendingPartyInvite.inviterId });
        pendingPartyInvite = null;
      }
      if (partyInviteBanner) partyInviteBanner.style.display = 'none';
    });
  }

  socket.on('party_invite_received', (data) => {
    pendingPartyInvite = data;
    if (partyInviterName) partyInviterName.textContent = data.inviterName;
    if (partyInviteBanner) {
      partyInviteBanner.style.display = 'flex';
      setTimeout(() => {
        if (pendingPartyInvite === data) {
          partyInviteBanner.style.display = 'none';
          pendingPartyInvite = null;
        }
      }, 20000);
    }
    window.soundEngine.playLevelUp();
  });

  socket.on('party_updated', (partyData) => {
    currentParty = partyData;
    renderPartyFrame();
    renderPartyPanel();
  });

  socket.on('party_left', () => {
    currentParty = null;
    if (partyFrame) partyFrame.style.display = 'none';
    renderPartyPanel();
  });

  // --- Party summon (teleport to a member's map / dungeon) ---
  const partySummonBanner = document.getElementById('partySummonBanner');
  let pendingSummon = null;
  let summonHideTimer = null;

  socket.on('party_summon_received', (data) => {
    pendingSummon = data;
    const nameEl = document.getElementById('partySummonerName');
    const whereEl = document.getElementById('partySummonWhere');
    if (nameEl) nameEl.textContent = data.fromName;
    if (whereEl) whereEl.textContent = data.where;
    if (!partySummonBanner) return;
    partySummonBanner.style.display = 'flex';
    window.soundEngine.playLevelUp();
    clearTimeout(summonHideTimer);
    summonHideTimer = setTimeout(() => {
      partySummonBanner.style.display = 'none';
      pendingSummon = null;
    }, 30000);
  });

  const btnAcceptSummon = document.getElementById('btnAcceptSummon');
  const btnDeclineSummon = document.getElementById('btnDeclineSummon');
  if (btnAcceptSummon) {
    btnAcceptSummon.addEventListener('click', () => {
      if (pendingSummon) socket.emit('party_summon_accept', { fromId: pendingSummon.fromId });
      pendingSummon = null;
      if (partySummonBanner) partySummonBanner.style.display = 'none';
    });
  }
  if (btnDeclineSummon) {
    btnDeclineSummon.addEventListener('click', () => {
      pendingSummon = null;
      if (partySummonBanner) partySummonBanner.style.display = 'none';
    });
  }

  function summonParty() {
    socket.emit('party_summon');
  }
  const btnPartyFrameSummon = document.getElementById('btnPartyFrameSummon');
  if (btnPartyFrameSummon) btnPartyFrameSummon.addEventListener('click', summonParty);

  // --- Party panel (invite online players, summon, leave) ---
  const partyModal = document.getElementById('partyModal');
  const partyPanelMembers = document.getElementById('partyPanelMembers');
  const partyPanelCandidates = document.getElementById('partyPanelCandidates');
  const partyPanelCount = document.getElementById('partyPanelCount');
  const btnPartyPanelSummon = document.getElementById('btnPartyPanelSummon');
  const btnPartyPanelLeave = document.getElementById('btnPartyPanelLeave');
  const ZONE_LABELS = { town: 'Town', dungeon: 'Dungeon', frostfell: 'Frostfell', meadow: 'Outskirts' };
  const zoneLabel = (zone) => ZONE_LABELS[zone] || (zone ? zone.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : '');
  const classIcon = (cls) => cls === 'mage' ? '🔮' : cls === 'rogue' ? '🗡️' : '⚔️';
  let partyCandidates = [];

  function hasPartyMates() {
    return !!(currentParty && currentParty.members && currentParty.members.length > 1);
  }

  function renderPartyPanel() {
    const btnWithParty = document.getElementById('btnEnterDungeonWithParty');
    if (btnWithParty) btnWithParty.style.display = hasPartyMates() ? '' : 'none';
    if (!partyModal || partyModal.style.display !== 'flex') return;

    const members = (currentParty && currentParty.members) || [];
    if (partyPanelCount) partyPanelCount.textContent = members.length ? `(${members.length}/4)` : '';
    if (btnPartyPanelSummon) btnPartyPanelSummon.style.display = hasPartyMates() ? '' : 'none';
    if (btnPartyPanelLeave) btnPartyPanelLeave.style.display = members.length ? '' : 'none';

    partyPanelMembers.innerHTML = '';
    if (!members.length) {
      partyPanelMembers.innerHTML = '<div class="party-panel-empty">You are not in a party. Invite someone below!</div>';
    }
    members.forEach(m => {
      const row = document.createElement('div');
      row.className = 'party-panel-row';
      row.innerHTML = `<span>${classIcon(m.characterClass)}</span>
        <span class="party-panel-name"></span>
        <span class="party-panel-meta">Lv. ${m.level} · ${zoneLabel(m.zone)}</span>`;
      row.querySelector('.party-panel-name').textContent = (m.isLeader ? '👑 ' : '') + m.name;
      partyPanelMembers.appendChild(row);
    });

    partyPanelCandidates.innerHTML = '';
    const partyFull = members.length >= 4;
    if (!partyCandidates.length) {
      partyPanelCandidates.innerHTML = '<div class="party-panel-empty">No other players available to invite.</div>';
    }
    partyCandidates.forEach(c => {
      const row = document.createElement('div');
      row.className = 'party-panel-row';
      row.innerHTML = `<span>${classIcon(c.characterClass)}</span>
        <span class="party-panel-name"></span>
        <span class="party-panel-meta">Lv. ${c.level} · ${zoneLabel(c.zone)}</span>
        <button class="party-row-invite-btn">+ Invite</button>`;
      row.querySelector('.party-panel-name').textContent = c.name;
      const btn = row.querySelector('.party-row-invite-btn');
      btn.disabled = partyFull;
      btn.addEventListener('click', () => {
        socket.emit('party_invite', { targetPlayerId: c.id });
        btn.disabled = true;
        btn.textContent = 'Sent';
      });
      partyPanelCandidates.appendChild(row);
    });
  }

  socket.on('party_candidates', (list) => {
    partyCandidates = list || [];
    renderPartyPanel();
  });

  function openPartyPanel() {
    if (!partyModal) return;
    partyModal.style.display = 'flex';
    socket.emit('party_list_candidates');
    renderPartyPanel();
  }

  function togglePartyPanel() {
    if (partyModal && partyModal.style.display === 'flex') partyModal.style.display = 'none';
    else openPartyPanel();
  }

  const btnOpenParty = document.getElementById('btnOpenParty');
  if (btnOpenParty) btnOpenParty.addEventListener('click', togglePartyPanel);
  const btnCloseParty = document.getElementById('btnCloseParty');
  if (btnCloseParty) btnCloseParty.addEventListener('click', () => { partyModal.style.display = 'none'; });
  if (partyModal) {
    partyModal.addEventListener('click', (e) => {
      if (e.target === partyModal) partyModal.style.display = 'none';
    });
  }
  const btnPartyRefresh = document.getElementById('btnPartyRefresh');
  if (btnPartyRefresh) btnPartyRefresh.addEventListener('click', () => socket.emit('party_list_candidates'));
  if (btnPartyPanelSummon) btnPartyPanelSummon.addEventListener('click', summonParty);
  if (btnPartyPanelLeave) btnPartyPanelLeave.addEventListener('click', () => socket.emit('party_leave'));
  const mBtnOpenParty = document.getElementById('mBtnOpenParty');
  if (mBtnOpenParty) {
    mBtnOpenParty.addEventListener('click', () => {
      if (mobileMenuDrawer) mobileMenuDrawer.style.display = 'none';
      openPartyPanel();
    });
  }

  function renderPartyFrame() {
    if (!partyFrame || !partyMembersList) return;
    if (!currentParty || !currentParty.members || currentParty.members.length <= 1) {
      partyFrame.style.display = 'none';
      return;
    }

    partyFrame.style.display = 'flex';
    if (partyCountText) partyCountText.textContent = `${currentParty.members.length}/4`;

    const isLeader = localPlayer && currentParty.leaderId === localPlayer.id;
    partyMembersList.innerHTML = '';

    currentParty.members.forEach(m => {
      const row = document.createElement('div');
      row.className = 'party-member-row';

      const avatar = document.createElement('div');
      avatar.className = 'party-member-avatar';
      avatar.textContent = m.characterClass === 'mage' ? '🔮' : m.characterClass === 'rogue' ? '🗡️' : '⚔️';

      const info = document.createElement('div');
      info.className = 'party-member-info';

      const nameRow = document.createElement('div');
      nameRow.className = 'party-member-name-row';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'party-member-name';
      nameSpan.textContent = (m.isLeader ? '👑 ' : '') + m.name;
      if (localPlayer && m.id === localPlayer.id) {
        nameSpan.style.color = '#38bdf8';
      }

      const lvlSpan = document.createElement('span');
      lvlSpan.className = 'party-member-level';
      lvlSpan.textContent = `Lv. ${m.level}`;
      if (localPlayer && m.id !== localPlayer.id && m.zone !== localPlayer.zone) {
        const zoneSpan = document.createElement('span');
        zoneSpan.className = 'party-member-zone';
        zoneSpan.textContent = ` · ${zoneLabel(m.zone)}`;
        lvlSpan.appendChild(zoneSpan);
      } else if (localPlayer && m.id !== localPlayer.id && m.zone === localPlayer.zone && typeof m.x === 'number') {
        const me = currentParty.members.find((x) => x.id === localPlayer.id);
        if (me && typeof me.x === 'number') {
          const dist = Math.hypot(m.x - me.x, m.y - me.y);
          const distSpan = document.createElement('span');
          distSpan.className = 'party-member-zone';
          distSpan.textContent = ` · ${dist.toFixed(1)}m`;
          lvlSpan.appendChild(distSpan);
        }
      }

      nameRow.appendChild(nameSpan);
      nameRow.appendChild(lvlSpan);

      const bars = document.createElement('div');
      bars.className = 'party-member-bars';

      const hpBar = document.createElement('div');
      hpBar.className = 'party-mini-bar';
      const hpFill = document.createElement('div');
      hpFill.className = 'party-mini-fill-hp';
      const hpPct = Math.max(0, Math.min(100, Math.round((m.hp / (m.maxHp || 1)) * 100)));
      hpFill.style.width = `${hpPct}%`;
      hpBar.appendChild(hpFill);

      const mpBar = document.createElement('div');
      mpBar.className = 'party-mini-bar';
      const mpFill = document.createElement('div');
      mpFill.className = 'party-mini-fill-mp';
      const mpPct = Math.max(0, Math.min(100, Math.round((m.mp / (m.maxMp || 1)) * 100)));
      mpFill.style.width = `${mpPct}%`;
      mpBar.appendChild(mpFill);

      bars.appendChild(hpBar);
      bars.appendChild(mpBar);

      info.appendChild(nameRow);
      info.appendChild(bars);

      row.appendChild(avatar);
      row.appendChild(info);

      if (isLeader && localPlayer && m.id !== localPlayer.id) {
        const kickBtn = document.createElement('button');
        kickBtn.className = 'party-kick-btn';
        kickBtn.title = `Kick ${m.name}`;
        kickBtn.textContent = '✕';
        kickBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          socket.emit('party_kick', { targetId: m.id });
        });
        row.appendChild(kickBtn);
      }

      partyMembersList.appendChild(row);
    });
  }


  // HUD Update
  // Buff / debuff chips right of the player frame. Ticks carry p.buffs as
  // [{ k, n, i, t?, v?, d? }] (see heroBuffs on the server); a raw
  // 'player_updated' object has none, so the tray keeps what it shows.
  const buffTray = document.getElementById('buffTray');
  let buffTraySig = '';
  let buffTrayKeysSig = '';
  let buffTrayChips = [];
  function renderBuffTray(p) {
    if (!buffTray || !Array.isArray(p.buffs)) return;
    const buffs = p.buffs;
    let sig = '';
    let keysSig = '';
    for (let i = 0; i < buffs.length; i++) {
      const b = buffs[i];
      keysSig += `${b.k}|${b.d ? 1 : 0};`;
      sig += `${b.k}|${b.t || ''}|${b.v !== undefined ? b.v : ''}|${b.d ? 1 : 0};`;
    }
    if (sig === buffTraySig) return;
    buffTraySig = sig;
    if (keysSig === buffTrayKeysSig && buffTrayChips.length === buffs.length) {
      for (let i = 0; i < buffs.length; i++) {
        const b = buffs[i];
        const c = buffTrayChips[i];
        const title = b.n + (b.v !== undefined ? ` (${b.v})` : '') + (b.t ? ` - ${b.t}s` : b.d ? '' : ' - until switched off');
        setTitle(c.chip, title);
        setText(c.icon, b.i);
        if (b.v !== undefined) {
          if (!c.stack) {
            const v = document.createElement('span');
            v.className = 'buff-stack';
            c.chip.insertBefore(v, c.time);
            c.stack = v;
          }
          setText(c.stack, b.v);
        } else if (c.stack) {
          c.stack.remove();
          c.stack = null;
        }
        setText(c.time, b.t ? `${b.t}s` : (b.d ? '' : 'ON'));
      }
      return;
    }
    buffTrayKeysSig = keysSig;
    buffTrayChips = [];
    const nodes = new Array(buffs.length);
    for (let i = 0; i < buffs.length; i++) {
      const b = buffs[i];
      const chip = document.createElement('div');
      chip.className = 'buff-chip' + (b.d ? ' is-debuff' : '');
      const title = b.n + (b.v !== undefined ? ` (${b.v})` : '') + (b.t ? ` - ${b.t}s` : b.d ? '' : ' - until switched off');
      chip.__hudTitle = title;
      chip.title = title;
      const icon = document.createElement('span');
      icon.className = 'buff-icon';
      icon.__hudText = String(b.i);
      icon.textContent = b.i;
      chip.appendChild(icon);
      let stack = null;
      if (b.v !== undefined) {
        stack = document.createElement('span');
        stack.className = 'buff-stack';
        stack.__hudText = String(b.v);
        stack.textContent = b.v;
        chip.appendChild(stack);
      }
      const time = document.createElement('span');
      time.className = 'buff-time';
      const timeTxt = b.t ? `${b.t}s` : (b.d ? '' : 'ON');
      time.__hudText = timeTxt;
      time.textContent = timeTxt;
      chip.appendChild(time);
      nodes[i] = chip;
      buffTrayChips.push({ chip, icon, stack, time });
    }
    buffTray.replaceChildren(...nodes);
  }

  // The HUD refreshes on every server tick (25 a second); a DOM write costs a
  // style pass and an emoji scan (pixelIcons) even when nothing changed, so
  // these only touch the page when the value is different. They compare with
  // what they last wrote, not with the page: pixelIcons rewrites text holding
  // symbols (★ ⇄), so reading it back would never match and loop every tick.
  const setText = (el, v) => { v = String(v); if (el && el.__hudText !== v) { el.__hudText = v; el.textContent = v; } };
  const setWidth = (el, pct) => { const v = pct.toFixed(1) + '%'; if (el && el.__hudWidth !== v) { el.__hudWidth = v; el.style.width = v; } };
  const setTitle = (el, v) => { if (el && el.__hudTitle !== v) { el.__hudTitle = v; el.title = v; } };

  // Yellow "damage taken" trail behind an HP fill: it holds the old width for a
  // moment and then drains down; heals (or a new target, `reset`) snap it.
  function setHpTrail(el, pct, reset = false) {
    if (!el) return;
    const prev = el.__trailPct;
    if (!reset && prev === pct) return;
    if (reset || prev === undefined || pct >= prev) {
      el.classList.remove('draining');
      el.style.width = pct.toFixed(1) + '%';
    } else if (pct < prev) {
      el.classList.add('draining');
      el.style.width = pct.toFixed(1) + '%';
    }
    el.__trailPct = pct;
  }
  window.setHpTrail = setHpTrail;

  const _invHpCountEl = document.getElementById('invHpCount');
  const _invMpCountEl = document.getElementById('invMpCount');
  const _invGoldTextEl = document.getElementById('invGoldText');
  const _hudJobBadgeEl = document.getElementById('hudJobBadge');
  const _hudJobFillEl = document.getElementById('hudJobFill');
  let _lastGoldVal = -1;
  let _lastGoldStr = '0';
  let _lastStatsRenderAt = 0;

  function updatePlayerHUD(p) {
    renderBuffTray(p);
    setText(hudPlayerName, p.name);
    setText(hudPlayerClass, p.characterClass);
    setText(playerLevelBadge, `Lv. ${p.level}`);

    // HP + absorb shield share the bar; when they overflow Max HP the bar
    // rescales so the shield stays visible (as in most RPGs)
    const shield = Math.max(0, p.shieldHp || 0);
    const span = Math.max(p.maxHp || 1, (p.hp || 0) + shield);
    const hpPct = Math.max(0, Math.min(100, (p.hp / span) * 100));
    setWidth(hudHpFill, hpPct);
    setHpTrail(hudHpTrail, hpPct);
    if (hudHpAbsorb) {
      const absorbPct = Math.min(100 - hpPct, (shield / span) * 100);
      const leftStr = hpPct.toFixed(1) + '%';
      if (hudHpAbsorb.__left !== leftStr) { hudHpAbsorb.__left = leftStr; hudHpAbsorb.style.left = leftStr; }
      setWidth(hudHpAbsorb, absorbPct);
    }
    setWidth(hudEsFill, p.esMax > 0 ? Math.max(0, Math.min(100, (p.es / p.esMax) * 100)) : 0);
    const extras = (shield > 0 ? ` +${shield} SH` : '') + (p.esMax > 0 ? ` +${p.es} ES` : '');
    setText(hudHpText, `${p.hp} / ${p.maxHp} HP${extras}`);

    setWidth(hudMpFill, Math.max(0, Math.min(100, (p.mp / p.maxMp) * 100)));
    setText(hudMpText, `${p.mp} / ${p.maxMp} MP`);

    setWidth(hudExpFill, Math.max(0, Math.min(100, (p.exp / p.expNext) * 100)));

    const goldVal = p.gold || 0;
    if (goldVal !== _lastGoldVal) {
      _lastGoldVal = goldVal;
      _lastGoldStr = goldVal.toLocaleString();
    }
    setText(goldCountText, `${_lastGoldStr} Gold`);
    if (shopPlayerGold) setText(shopPlayerGold, _lastGoldStr);

    if (p.inventory) {
      const hpId = selectedPotion(p, 'health');
      const mpId = selectedPotion(p, 'mana');
      const hpCount = potionCount(p, hpId);
      const mpCount = potionCount(p, mpId);
      setText(badgeHealthPotion, hpCount);
      setText(badgeManaPotion, mpCount);
      setText(mobileBadgeHp, hpCount);
      setText(mobileBadgeMp, mpCount);

      const isGreaterHp = hpId === 'greater_health_potion';
      const isGreaterMp = mpId === 'greater_mana_potion';

      if (slotHealthPotion) {
        if (slotHealthPotion.__isGreater !== isGreaterHp) {
          slotHealthPotion.__isGreater = isGreaterHp;
          slotHealthPotion.classList.toggle('greater-potion', isGreaterHp);
        }
        setTitle(slotHealthPotion, `${isGreaterHp ? '★ Greater Health Potion (+75% HP)' : 'Health Potion (+45% HP)'} [x${hpCount}]\n• Click or ⇄ to Switch Size\n• Press [1] to Drink`);
      }
      if (slotManaPotion) {
        if (slotManaPotion.__isGreater !== isGreaterMp) {
          slotManaPotion.__isGreater = isGreaterMp;
          slotManaPotion.classList.toggle('greater-potion', isGreaterMp);
        }
        setTitle(slotManaPotion, `${isGreaterMp ? '★ Greater Mana Potion (+80% MP)' : 'Mana Potion (+50% MP)'} [x${mpCount}]\n• Click or ⇄ to Switch Size\n• Press [2] to Drink`);
      }

      setText(_invHpCountEl, hpCount);
      setText(_invMpCountEl, mpCount);
      setText(_invGoldTextEl, _lastGoldStr);
      renderPotionSlotLabels(p);
    }

    // Job level bar and SP transform slot
    const jobPct = p.jobExpNext ? Math.max(0, Math.min(100, ((p.jobExp || 0) / p.jobExpNext) * 100)) : 0;
    setText(_hudJobBadgeEl, `JOB ${p.jobLevel || 1}`);
    setWidth(_hudJobFillEl, jobPct);
    updateSpSlot(p);
    if (statsModal && statsModal.style.display === 'flex') {
      const now = performance.now();
      if (now - _lastStatsRenderAt >= 250) {
        _lastStatsRenderAt = now;
        renderStatsPanel(p);
      }
    }
  }

  // ---------------------------------------------------------------- SP cards
  let _spCatalogRef = null;
  const _spCardMap = new Map();
  function spCardDef(cardId) {
    if (!spCatalog || !cardId) return null;
    if (_spCatalogRef !== spCatalog) {
      _spCatalogRef = spCatalog;
      _spCardMap.clear();
      if (spCatalog.cards) {
        for (const list of Object.values(spCatalog.cards)) {
          for (let i = 0; i < list.length; i++) _spCardMap.set(list[i].id, list[i]);
        }
      }
    }
    return _spCardMap.get(cardId) || null;
  }

  const _slotSpCardEl = document.getElementById('slotSpCard');
  const _mobileSpEl = document.getElementById('mobileBtnSp');
  const _slotSpIconEl = document.getElementById('slotSpIcon');
  let _lastSpSlotSig = null;

  function updateSpSlot(p) {
    const cardItem = p.equipment && p.equipment.sp;
    const card = cardItem && spCardDef(cardItem.cardId);
    const hasCard = !!card;
    const transformed = !!p.spTransformed;
    const upg = cardItem ? (cardItem.upgradeLevel || 0) : 0;
    const jobReqMet = !card || (p.jobLevel || 1) >= card.jobReq;
    const sig = `${card ? card.id : ''}|${upg}|${transformed ? 1 : 0}|${jobReqMet ? 1 : 0}`;
    if (sig === _lastSpSlotSig) return;
    _lastSpSlotSig = sig;

    if (_slotSpCardEl) {
      _slotSpCardEl.classList.toggle('has-card', hasCard);
      _slotSpCardEl.classList.toggle('is-active', transformed);
    }
    if (_mobileSpEl) {
      _mobileSpEl.classList.toggle('has-card', hasCard);
      _mobileSpEl.classList.toggle('is-active', transformed);
    }
    // the T slot wears the equipped card's face; the plain card icon when there is none
    if (_slotSpIconEl && window.PixelIcons && PixelIcons.cardFaceUrl) {
      const url = card ? PixelIcons.cardFaceUrl(card.id) : null;
      if (url && _slotSpIconEl.dataset.face !== card.id) {
        delete _slotSpIconEl.dataset.pxi; delete _slotSpIconEl.dataset.pxiDone;
        _slotSpIconEl.innerHTML = `<img class="pxi sp-card-face" src="${url}" alt="" draggable="false">`;
        _slotSpIconEl.dataset.face = card.id;
      } else if (!url && _slotSpIconEl.dataset.face) {
        _slotSpIconEl.dataset.face = '';
        _slotSpIconEl.innerHTML = '';
        _slotSpIconEl.dataset.pxi = 'card';
      }
    }
    if (_slotSpCardEl && window.GameTooltip) {
      const tipHtml = card
        ? `<div class="tip-text"><b style="color:${card.color}">${escapeHtml(card.name)}${upg ? ' +' + upg : ''}</b><br>${transformed ? 'Transformed - press T to revert' : 'Press T to transform'}${!jobReqMet ? `<br><span style="color:#ff6b6b">Requires Job Lv. ${card.jobReq}</span>` : ''}</div>`
        : '<div class="tip-text"><b>SP Card</b><br>Equip an SP card in your inventory, then press T to transform.</div>';
      GameTooltip.html(_slotSpCardEl, tipHtml);
    }
  }

  function requestTransform() {
    if (!localPlayer || localPlayer.isDead) return;
    socket.emit('sp_transform');
  }

  const slotSpCard = document.getElementById('slotSpCard');
  if (slotSpCard) slotSpCard.addEventListener('click', requestTransform);
  const mobileBtnSpEl = document.getElementById('mobileBtnSp');
  if (mobileBtnSpEl) mobileBtnSpEl.addEventListener('click', requestTransform);

  socket.on('sp_transform', (data) => {
    if (renderer) renderer.triggerSpTransform(data);
    if (!data.refresh) window.soundEngine.playLevelUp();
  });

  socket.on('job_level_up', (data) => {
    if (renderer) renderer.addParticles(data.x, data.y, 'arcane', 24);
    if (data.playerId === localPlayerId) window.soundEngine.playLevelUp();
  });

  // ---------------------------------------------------------------- stats panel
  const ELEMENT_NAMES = { fire: 'Fire', ice: 'Ice', lightning: 'Lightning', earth: 'Earth', holy: 'Holy', dark: 'Dark', neutral: 'Neutral' };
  const ELEMENT_COLORS = { fire: '#f97316', ice: '#38bdf8', lightning: '#facc15', earth: '#4ade80', holy: '#fef08a', dark: '#a855f7', neutral: '#94a3b8' };
  const portraitCache = {};
  function heroPortraitUrl(cls) {
    if (!window.PixelHeroes) return '';
    if (!portraitCache[cls]) portraitCache[cls] = PixelHeroes.portrait(cls, 72);
    return portraitCache[cls];
  }

  // Sum of the bonus stats on worn gear (with reforges)
  function gearTotals(eq) {
    const keys = ['bonusDmg', 'bonusDef', 'bonusHp', 'bonusMp', 'bonusSpeed', 'bonusAttackSpeed', 'bonusSwipe', 'critChance', 'critDmg'];
    const tot = Object.fromEntries(keys.map(k => [k, 0]));
    for (const it of Object.values(eq || {})) {
      if (!it || it.type !== 'equipment') continue;
      for (const k of keys) tot[k] += (it[k] || 0) + ((it.reforgeStats && it.reforgeStats[k]) || 0);
    }
    tot.critChance = Number(tot.critChance.toFixed(1));
    return tot;
  }

  function renderStatsPanel(p) {
    const body = document.getElementById('statsBody');
    if (!body || !p) return;
    const gear = gearTotals(p.equipment);
    const cardItem = p.equipment && p.equipment.sp;
    const card = cardItem && spCardDef(cardItem.cardId);
    const pct = (a, b) => (b ? Math.max(0, Math.min(100, (a / b) * 100)) : 0);
    const bonus = v => (v ? `<i>+${v}</i>` : '');
    const critChance = Math.round((0.15 + (p.critChanceBonus || 0)) * 100);
    const critDmg = Math.round((1.5 + (p.critDmgBonus || 0)) * 100);
    const statCards = [
      ['sword', 'Attack', p.dmg, bonus(gear.bonusDmg)],
      ['crown', 'Mastery', `x${(p.mastery || 1).toFixed(2)}`, '<i>ATK, from Lv 21</i>'],
      ['shield', 'Defense', p.def, bonus(gear.bonusDef)],
      ['heart', 'Max HP', p.maxHp, bonus(gear.bonusHp)],
      ['mp_potion', 'Max MP', p.maxMp, bonus(gear.bonusMp)],
      ['bolt', 'Attack Speed', `${(p.attackSpeed || 1).toFixed(2)}x`, gear.bonusAttackSpeed ? `<i>+${Math.round(gear.bonusAttackSpeed * 100)}%</i>` : ''],
      ['boots', 'Move Speed', (p.speed || 0).toFixed(1), ''],
      ['whirl', 'Swipe', `${p.swipe || 0}%`, ''],
      ['target', 'Crit Chance', `${critChance}%`, ''],
      ['burst', 'Crit Damage', `${critDmg}%`, ''],
      ['feather', 'Dodge', `${Math.round((p.dodgeChance || 0) * 100)}%`, ''],
      ['fang', 'Life Steal', `${Math.round((p.lifeSteal || 0) * 1000) / 10}%`, ''],
      ['heart', 'HP Regen', `${(p.hpRegen || 0).toLocaleString()}/s`, p.hpRegenFlat ? `<i>+${p.hpRegenFlat}</i>` : ''],
      ['mp_potion', 'MP Regen', `${(p.mpRegen || 0).toLocaleString()}/s`, p.mpRegenFlat ? `<i>+${p.mpRegenFlat}</i>` : ''],
      ['refresh', 'Cooldown Red.', `${+((p.cdr || 0) * 100).toFixed(1)}%`, '<i>max 40%</i>'],
      ['thorns', 'Thorns', p.thorns || 0, '']
    ];
    // Talent branch mechanics, shown once unlocked
    const tp = p.talentProcs || {};
    const pc = v => `${+(v * 100).toFixed(1)}%`;
    if (tp.burnPower) statCards.push(['fire', 'Ignite', `${pc(tp.burnPower)} ATK/0.6s`, '']);
    if (tp.chillChance) statCards.push(['snow', 'Frostbite', `${pc(tp.chillChance)} chill`, `<i>+${pc(tp.shatterBonus || 0)} dmg</i>`]);
    if (tp.echoChance) statCards.push(['essence', 'Void Echo', pc(tp.echoChance), `<i>${pc(tp.manaLeech || 0)} MP leech</i>`]);
    if (tp.poisonPower) statCards.push(['poison', 'Venom', `${pc(tp.poisonPower)} ATK/stack`, '<i>max x5</i>']);
    const weaponEl = (p.spTransformed && card) ? card.element
      : (p.equipment && p.equipment.weapon && p.equipment.weapon.element) || 'neutral';
    const resist = p.elementResist || {};
    const spLine = card
      ? `SP: <b style="color:${card.color}">${escapeHtml(card.name)}${cardItem.upgradeLevel ? ' +' + cardItem.upgradeLevel : ''}</b> - ${p.spTransformed ? 'transformed' : (p.jobLevel || 1) < card.jobReq ? `needs Job ${card.jobReq}` : 'ready (T)'}`
      : 'SP: no card equipped';

    body.innerHTML = `
      <div class="stats-hero">
        <img class="stats-portrait" src="${heroPortraitUrl(p.characterClass)}" alt="">
        <div class="stats-hero-info">
          <div class="stats-hero-name">${escapeHtml(p.name)}<small>${(p.characterClass || '').toUpperCase()}</small></div>
          <div class="stats-bar exp"><div style="width:${pct(p.exp, p.expNext)}%"></div><span>Lv. ${p.level} - ${p.exp} / ${p.expNext} EXP</span></div>
          <div class="stats-bar job"><div style="width:${pct(p.jobExp || 0, p.jobExpNext)}%"></div><span>Job ${p.jobLevel || 1} - ${p.jobExp || 0} / ${p.jobExpNext || 0}</span></div>
          <div class="stats-sp">${spLine}</div>
        </div>
      </div>
      <div class="stats-section">
        <div class="stats-section-title">COMBAT</div>
        <div class="stat-grid">${statCards.map(([icon, label, value, extra]) => `
          <div class="stat-card">${PixelIcons.html(icon)}<div><div class="stat-card-label">${label}</div><div class="stat-card-value">${value}${extra}</div></div></div>`).join('')}
        </div>
      </div>
      <div class="stats-section">
        <div class="stats-section-title">ELEMENTS</div>
        <div class="elem-row"><span>Attack</span><span style="color:${ELEMENT_COLORS[weaponEl]}">${ELEMENT_NAMES[weaponEl] || weaponEl}</span><b></b></div>
        ${['fire', 'ice', 'lightning', 'earth', 'holy', 'dark'].map(el => {
      const v = Math.round((resist[el] || 0) * 100);
      return `<div class="elem-row"><span style="color:${ELEMENT_COLORS[el]}">${ELEMENT_NAMES[el]} RES</span><div class="stats-bar"><div style="width:${Math.min(100, v / 0.6)}%; background:${ELEMENT_COLORS[el]}"></div></div><b>${v}%</b></div>`;
    }).join('')}
      </div>
      <div class="stats-section">
        <div class="stats-section-title">RECORDS</div>
        <div class="stats-records">
          <span>Monsters slain <b>${(p.inventory && p.inventory.kills) || 0}</b></span>
          <span>Gold <b>${(p.gold || 0).toLocaleString()}</b></span>
          <span>Skill points <b>${p.skillPoints || 0}</b></span>
        </div>
      </div>`;
  }

  // ================= PERSONAL STORAGE CHEST UI =================
  function openPersonalChestModal() {
    if (!personalChestModal) return;
    socket.emit('open_personal_chest');
    personalChestModal.style.display = 'flex';
    renderPersonalChest();
  }

  function renderPersonalChest(storage, inventory) {
    if (!personalChestModal) return;
    const store = storage || (localPlayer && localPlayer.storage) || { maxSlots: 50, items: [] };
    const inv = inventory || (localPlayer && localPlayer.inventory) || { maxSlots: BAG_CAPACITY, items: [] };

    const maxChestSlots = store.maxSlots || 50;
    const storeItems = Array.isArray(store.items) ? store.items : [];
    if (chestCapacityText) {
      chestCapacityText.textContent = `${storeItems.length} / ${maxChestSlots}`;
      chestCapacityText.classList.toggle('is-full', storeItems.length >= maxChestSlots);
    }

    const maxBagSlots = inv.maxSlots || BAG_CAPACITY;
    const bagItems = Array.isArray(inv.items) ? inv.items : [];
    if (chestBagCapacityText) {
      chestBagCapacityText.textContent = `${bagItems.length} / ${maxBagSlots}`;
      chestBagCapacityText.classList.toggle('is-full', bagItems.length >= maxBagSlots);
    }

    // Render Chest Vault Grid (Left pane)
    if (chestVaultGrid) {
      chestVaultGrid.innerHTML = '';
      const totalChestCells = Math.max(maxChestSlots, Math.ceil(storeItems.length / 6) * 6);
      for (let i = 0; i < totalChestCells; i++) {
        const cell = document.createElement('div');
        cell.className = 'inv-slot-compact';
        const item = storeItems[i];
        if (!item) {
          cell.classList.add('empty');
          chestVaultGrid.appendChild(cell);
          continue;
        }

        cell.classList.add(`rarity-${item.rarity || 'common'}`);
        cell.innerHTML = `
          <div class="inv-icon">${PixelIcons.itemHtml(item)}</div>
          ${item.upgradeLevel ? `<span class="upgrade-badge">+${item.upgradeLevel}</span>` : ''}
          ${item.count > 1 ? `<div class="inv-badge">x${item.count}</div>` : ''}`;

        GameTooltip.item(cell, item, { hint: 'Click to withdraw to backpack' });
        const slotIdx = i;
        cell.addEventListener('click', () => {
          socket.emit('withdraw_from_chest', { itemIndex: slotIdx });
          window.soundEngine.playSlash();
        });
        chestVaultGrid.appendChild(cell);
      }
    }

    // Render Bag Grid (Right pane)
    if (chestBagGrid) {
      chestBagGrid.innerHTML = '';
      const totalBagCells = Math.max(maxBagSlots, Math.ceil(bagItems.length / 6) * 6);
      for (let i = 0; i < totalBagCells; i++) {
        const cell = document.createElement('div');
        cell.className = 'inv-slot-compact';
        const item = bagItems[i];
        if (!item) {
          cell.classList.add('empty');
          chestBagGrid.appendChild(cell);
          continue;
        }

        cell.classList.add(`rarity-${item.rarity || 'common'}`);
        cell.innerHTML = `
          <div class="inv-icon">${PixelIcons.itemHtml(item)}</div>
          ${item.upgradeLevel ? `<span class="upgrade-badge">+${item.upgradeLevel}</span>` : ''}
          ${item.count > 1 ? `<div class="inv-badge">x${item.count}</div>` : ''}`;

        GameTooltip.item(cell, item, { hint: 'Click to deposit into chest' });
        const itemIdx = i;
        cell.addEventListener('click', () => {
          socket.emit('deposit_to_chest', { itemIndex: itemIdx });
          window.soundEngine.playSlash();
        });
        chestBagGrid.appendChild(cell);
      }
    }
  }

  socket.on('personal_chest_data', (data) => {
    if (localPlayer) {
      if (data.storage) localPlayer.storage = data.storage;
      if (data.inventory) localPlayer.inventory = data.inventory;
      renderInventoryGrid();
    }
    renderPersonalChest(data.storage, data.inventory);
  });

  if (btnCloseChest) {
    btnCloseChest.addEventListener('click', () => {
      if (personalChestModal) personalChestModal.style.display = 'none';
    });
  }
  if (btnChestDepositAll) {
    btnChestDepositAll.addEventListener('click', () => {
      socket.emit('deposit_to_chest', { all: true });
      window.soundEngine.playSlash();
    });
  }

  // ================= SHOP & INVENTORY UI =================

  function openShopModal() {
    buySelectedId = null;
    buySelectedQty = 1;
    renderShopBuyList();
    renderShopSellList();
    if (shopPlayerGold && localPlayer) shopPlayerGold.textContent = (localPlayer.gold || 0).toLocaleString();
    shopModal.style.display = 'flex';
  }

  let buySelectedId = null;
  let buySelectedQty = 1;

  function formatShopPrice(val) {
    if (!val) return '0g';
    if (val >= 1000000) {
      const m = val / 1000000;
      return (m % 1 === 0 ? m : m.toFixed(1)) + 'M';
    }
    if (val >= 1000) {
      const k = val / 1000;
      return (k % 1 === 0 ? k : k.toFixed(1)) + 'k';
    }
    return val + 'g';
  }

  let buySearch = '';
  let sellSearch = '';

  function itemMatchesSearch(item, query) {
    const q = (query || '').trim().toLowerCase();
    if (!q) return true;
    if (!item) return false;
    const hay = [item.name, item.rarity, item.type, item.slot, item.element, item.cls]
      .filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  }

  function renderShopBuyList() {
    if (!shopBuyList || !shopItemsCatalog.length) return;
    shopBuyList.innerHTML = '';

    const visibleItems = shopItemsCatalog.filter(it => itemMatchesSearch(it, buySearch));

    const grid = document.createElement('div');
    grid.className = 'inventory-grid-compact buy-grid';
    shopBuyList.appendChild(grid);

    const detail = document.createElement('div');
    detail.className = 'buy-detail';
    shopBuyList.appendChild(detail);

    const cells = [];
    const totalSlots = Math.max(18, Math.ceil(visibleItems.length / 6) * 6);

    const renderDetail = () => {
      if (!buySelectedId) {
        detail.style.display = 'none';
        detail.innerHTML = '';
        return;
      }

      const item = shopItemsCatalog.find(i => i.id === buySelectedId);
      if (!item) {
        detail.style.display = 'none';
        detail.innerHTML = '';
        return;
      }

      detail.style.display = 'flex';
      const unitPrice = item.buyPrice || 0;
      const playerGold = (localPlayer && localPlayer.gold) || 0;
      const totalCost = buySelectedQty * unitPrice;
      const canAfford = playerGold >= totalCost;

      detail.innerHTML = `
        <div class="shop-item-icon rarity-${item.rarity || 'common'}">
          ${PixelIcons.itemHtml(item)}
        </div>
        <div class="shop-item-details">
          <div class="shop-item-name">${item.name}</div>
          <div class="shop-item-desc"><span style="color: #fde68a; font-weight: bold;">${unitPrice.toLocaleString()}g</span> each</div>
        </div>
        <div class="buy-qty-controls">
          <button type="button" class="buy-qty-btn btn-qty-sub" title="Decrease amount">-</button>
          <input type="number" class="buy-qty-input" min="1" max="999" value="${buySelectedQty}" title="Amount to buy">
          <button type="button" class="buy-qty-btn btn-qty-add" title="Increase amount">+</button>
          <button type="button" class="buy-qty-max" title="Max affordable">MAX</button>
        </div>
        <div class="buy-action-group">
          <button type="button" class="buy-action-btn ${canAfford ? '' : 'disabled'}" ${canAfford ? '' : 'disabled'}>
            <span data-pxi="coin"></span>
            <span class="buy-btn-text">${canAfford ? `BUY (${totalCost.toLocaleString()}g)` : `NEED ${totalCost.toLocaleString()}g`}</span>
          </button>
          <button type="button" class="buy-cancel-btn" title="Cancel selection">✕</button>
        </div>
      `;

      const btnSub = detail.querySelector('.btn-qty-sub');
      const btnAdd = detail.querySelector('.btn-qty-add');
      const btnMax = detail.querySelector('.buy-qty-max');
      const inputVal = detail.querySelector('.buy-qty-input');
      const btnBuy = detail.querySelector('.buy-action-btn');
      const btnCancel = detail.querySelector('.buy-cancel-btn');

      const updateUI = () => {
        const currentTotal = buySelectedQty * unitPrice;
        const afford = playerGold >= currentTotal;
        inputVal.value = buySelectedQty;
        btnBuy.disabled = !afford;
        btnBuy.classList.toggle('disabled', !afford);
        const textSpan = btnBuy.querySelector('.buy-btn-text');
        if (textSpan) {
          textSpan.textContent = afford ? `BUY (${currentTotal.toLocaleString()}g)` : `NEED ${currentTotal.toLocaleString()}g`;
        }
      };

      btnSub.addEventListener('click', (e) => {
        e.stopPropagation();
        buySelectedQty = Math.max(1, buySelectedQty - 1);
        updateUI();
      });

      btnAdd.addEventListener('click', (e) => {
        e.stopPropagation();
        buySelectedQty = Math.min(999, buySelectedQty + 1);
        updateUI();
      });

      btnMax.addEventListener('click', (e) => {
        e.stopPropagation();
        const maxAffordable = unitPrice > 0 ? Math.floor(playerGold / unitPrice) : 999;
        buySelectedQty = Math.max(1, Math.min(999, maxAffordable));
        updateUI();
      });

      inputVal.addEventListener('change', () => {
        let v = parseInt(inputVal.value, 10);
        if (isNaN(v) || v < 1) v = 1;
        if (v > 999) v = 999;
        buySelectedQty = v;
        updateUI();
      });
      inputVal.addEventListener('input', () => {
        let v = parseInt(inputVal.value, 10);
        if (!isNaN(v) && v >= 1 && v <= 999) {
          buySelectedQty = v;
          updateUI();
        }
      });
      inputVal.addEventListener('click', (e) => e.stopPropagation());
      inputVal.addEventListener('keydown', (e) => e.stopPropagation());

      btnBuy.addEventListener('click', (e) => {
        e.stopPropagation();
        const currentTotal = buySelectedQty * unitPrice;
        if (playerGold < currentTotal) return;

        socket.emit('buy_item', { itemId: item.id, count: buySelectedQty });
        window.soundEngine.playCoin();

        // Done process: reset selection and close amount panel
        buySelectedId = null;
        buySelectedQty = 1;
        cells.forEach(c => c.classList.remove('selected'));
        renderDetail();
      });

      btnCancel.addEventListener('click', (e) => {
        e.stopPropagation();
        buySelectedId = null;
        buySelectedQty = 1;
        cells.forEach(c => c.classList.remove('selected'));
        renderDetail();
      });
    };

    if (visibleItems.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.className = 'item-search-empty';
      emptyMsg.textContent = `No items match "${buySearch.trim()}".`;
      grid.appendChild(emptyMsg);
    } else {
      // Build the inventory layout grid
      for (let i = 0; i < totalSlots; i++) {
        const cell = document.createElement('div');
        cell.className = 'inv-slot-compact';
        const item = visibleItems[i];

        if (!item) {
          cell.classList.add('empty');
          grid.appendChild(cell);
          continue;
        }

        cell.classList.add(`rarity-${item.rarity || 'common'}`);
        if (item.id === buySelectedId) {
          cell.classList.add('selected');
        }

        cell.innerHTML = `<div class="inv-icon">${PixelIcons.itemHtml(item)}</div>`;

        GameTooltip.item(cell, item, {
          buyPrice: item.buyPrice,
          hint: 'Click to choose amount & buy'
        });

        cell.addEventListener('click', () => {
          if (buySelectedId === item.id) {
            buySelectedId = null;
            buySelectedQty = 1;
          } else {
            buySelectedId = item.id;
            buySelectedQty = 1;
          }
          cells.forEach((c, idx) => {
            c.classList.toggle('selected', shopItemsCatalog[idx] && shopItemsCatalog[idx].id === buySelectedId);
          });
          renderDetail();
        });

        cells.push(cell);
        grid.appendChild(cell);
      }
    }

    renderDetail();
  }

  // Favorites (right-click a bag slot): protected from selling. Jerry's attribute materials
  // are left out of the sell tab's Select all (they can still be picked by hand).
  const ATTR_MATERIAL_IDS = new Set(['attr_roller', 'attr_socketer', 'attr_reseter']);
  const favBadge = (item) => (item && item.favorite ? `<span class="fav-badge">${PixelIcons.html('star')}</span>` : '');
  function toggleFavorite(itemIndex) {
    const item = localPlayer && localPlayer.inventory.items[itemIndex];
    if (!item) return;
    socket.emit('toggle_favorite', { target: 'inventory', itemIndex });
    window.soundEngine.playCoin();
  }

  // Sell tab state: selected bag slots (index -> item id, so a changed bag drops
  // stale picks) and whether Shift is held (Shift = sell the whole stack).
  const sellSelected = new Map();
  const sellQty = new Map();
  let sellFocus = -1;
  let sellShiftHeld = false;
  let sellRefreshers = [];
  function setSellShift(held) {
    if (held === sellShiftHeld) return;
    sellShiftHeld = held;
    sellRefreshers.forEach(fn => fn());
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Shift') setSellShift(true); });
  document.addEventListener('keyup', (e) => { if (e.key === 'Shift') setSellShift(false); });
  window.addEventListener('blur', () => setSellShift(false));

  function renderShopSellList() {
    if (!shopSellList || !localPlayer || !localPlayer.inventory) return;
    shopSellList.innerHTML = '';
    sellRefreshers = [];

    const items = localPlayer.inventory.items || [];
    for (const [index, id] of sellSelected) {
      if (!items[index] || items[index].id !== id) { sellSelected.delete(index); sellQty.delete(index); }
    }
    for (const index of sellQty.keys()) {
      if (!sellSelected.has(index)) sellQty.delete(index);
    }
    if (!items[sellFocus]) sellFocus = -1;
    if (items.length === 0) {
      shopSellList.innerHTML = '<div style="color: var(--text-muted); text-align: center; padding: 30px;">Your bag has no relics to sell. Delve into the dungeon to find loot!</div>';
      return;
    }

    const countOf = (index) => items[index].count || 1;
    const qtyOf = (index) => sellShiftHeld ? countOf(index) : Math.max(1, Math.min(countOf(index), sellQty.get(index) || 1));

    const isSpecialCard = (it) => it && (it.type === 'sp_card' || (it.id && it.id.startsWith('sp_card_')));
    // favorites can't be picked to sell at all; Jerry's attribute materials are only left out of Select all
    const isFavorite = (it) => !!(it && it.favorite);
    const skipInSelectAll = (it) => isSpecialCard(it) || isFavorite(it) || ATTR_MATERIAL_IDS.has(it && it.id);

    // Bulk bar: select all + sell every ticked slot in one go (Special Cards, favorites and attribute materials protected)
    const bar = document.createElement('div');
    bar.className = 'sell-bulk-bar';
    bar.innerHTML = `
      <label class="sell-bulk-all"><input type="checkbox"> Select all</label>
      <span class="sell-bulk-hint">Click slots to select - hold SHIFT to sell stacks - right-click to favorite (favorites, SP cards and attribute materials are skipped by Select all)</span>
      <button class="btn-shop-action sell sell-bulk-btn"></button>`;
    shopSellList.appendChild(bar);
    const allBox = bar.querySelector('input');
    const bulkBtn = bar.querySelector('.sell-bulk-btn');

    const grid = document.createElement('div');
    grid.className = 'inventory-grid-compact sell-grid';
    shopSellList.appendChild(grid);

    const detail = document.createElement('div');
    detail.className = 'sell-detail';
    shopSellList.appendChild(detail);

    const visibleEntries = items
      .map((item, index) => ({ item, index }))
      .filter(e => itemMatchesSearch(e.item, sellSearch));

    const cells = [];
    const refreshBulk = () => {
      let total = 0;
      for (const index of sellSelected.keys()) {
        if (items[index]) total += (items[index].sellPrice || 10) * qtyOf(index);
      }
      bulkBtn.textContent = `Sell selected (${sellSelected.size}) +${total}g`;
      bulkBtn.disabled = sellSelected.size === 0;
      const sellableEntries = visibleEntries.filter(e => !skipInSelectAll(e.item));
      const selectedVisible = sellableEntries.filter(e => sellSelected.has(e.index)).length;
      allBox.checked = sellableEntries.length > 0 && selectedVisible === sellableEntries.length;
      cells.forEach((cell, index) => cell.classList.toggle('selected', sellSelected.has(index)));
    };

    // Detail bar for the last clicked slot: quantity + single sell
    const renderDetail = () => {
      if (sellFocus < 0) {
        detail.innerHTML = '<span class="sell-detail-empty">Select an item to see its price</span>';
        return;
      }
      const item = items[sellFocus];
      const index = sellFocus;
      const count = countOf(index);
      const unitPrice = item.sellPrice || 10;
      if (isFavorite(item)) {
        detail.innerHTML = `
          <div class="shop-item-icon">${PixelIcons.itemHtml(item)}</div>
          <div class="shop-item-details">
            <div class="shop-item-name">${escapeHtml(item.name)} ${count > 1 ? `x${count}` : ''}</div>
            <div class="shop-item-desc">${PixelIcons.html('star')} Favorite - can't be sold. Right-click it to unfavorite.</div>
          </div>`;
        return;
      }
      detail.innerHTML = `
        <div class="shop-item-icon">${PixelIcons.itemHtml(item)}</div>
        <div class="shop-item-details">
          <div class="shop-item-name">${item.name} ${count > 1 ? `x${count}` : ''}</div>
          <div class="shop-item-desc">${unitPrice.toLocaleString()}g each</div>
        </div>
        <div class="sell-qty-controls">
          ${count > 1 ? `
            <input type="number" class="sell-qty-input" min="1" max="${count}" value="${sellQty.get(index) || 1}" title="Amount to sell">
            <button class="sell-qty-max" title="Sell all">MAX</button>
          ` : ''}
          <button class="btn-shop-action sell"></button>
        </div>`;
      const btn = detail.querySelector('.btn-shop-action');
      const qtyInput = detail.querySelector('.sell-qty-input');
      const refreshPrice = () => {
        btn.textContent = `${sellShiftHeld && count > 1 ? 'Sell all' : 'Sell'} +${(unitPrice * qtyOf(index)).toLocaleString()}g`;
      };
      const setQty = (val) => {
        sellQty.set(index, Math.max(1, Math.min(count, parseInt(val, 10) || 1)));
        refreshPrice();
        refreshBulk();
      };
      if (qtyInput) {
        qtyInput.addEventListener('input', () => setQty(qtyInput.value));
        qtyInput.addEventListener('keydown', (e) => e.stopPropagation());
        detail.querySelector('.sell-qty-max').addEventListener('click', () => {
          qtyInput.value = count;
          setQty(count);
        });
      }
      btn.addEventListener('click', (e) => {
        socket.emit('sell_item', { itemIndex: index, quantity: e.shiftKey ? count : qtyOf(index) });
        window.soundEngine.playCoin();
      });
      sellRefreshers.push(refreshPrice);
      refreshPrice();
    };

    sellRefreshers.push(refreshBulk);
    allBox.addEventListener('change', () => {
      sellSelected.clear();
      if (allBox.checked) {
        visibleEntries.forEach(({ item, index }) => {
          if (!skipInSelectAll(item)) sellSelected.set(index, item.id);
        });
      }
      refreshBulk();
    });
    bulkBtn.addEventListener('click', () => {
      if (sellSelected.size === 0) return;
      const entries = [...sellSelected.keys()]
        .filter(index => items[index] && !isSpecialCard(items[index]) && !isFavorite(items[index]))
        .map(index => ({ itemIndex: index, quantity: qtyOf(index) }));
      sellSelected.clear();
      sellQty.clear();
      sellFocus = -1;
      if (entries.length > 0) {
        socket.emit('sell_items', { entries });
        window.soundEngine.playCoin();
      }
    });

    const curCap = getBagCapacity();
    const slots = Math.max(curCap, Math.ceil(visibleEntries.length / 6) * 6);
    if (visibleEntries.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.className = 'item-search-empty';
      emptyMsg.textContent = `No items match "${sellSearch.trim()}".`;
      grid.appendChild(emptyMsg);
    } else {
      for (let slotPos = 0; slotPos < slots; slotPos++) {
        const cell = document.createElement('div');
        cell.className = 'inv-slot-compact';
        const entry = visibleEntries[slotPos];
        if (!entry) {
          cell.classList.add('empty');
          grid.appendChild(cell);
          continue;
        }
        const { item, index: i } = entry;
        const isSp = isSpecialCard(item);
        cell.classList.add(`rarity-${item.rarity || 'common'}`);
        if (isSp) cell.classList.add('sp-card-protected');
        if (isFavorite(item)) cell.classList.add('is-favorite');
        cell.innerHTML = `
        <div class="inv-icon">${PixelIcons.itemHtml(item)}</div>
        ${favBadge(item)}
        ${item.upgradeLevel ? `<span class="upgrade-badge">+${item.upgradeLevel}</span>` : ''}
        ${item.count > 1 ? `<div class="inv-badge">x${item.count}</div>` : ''}`;
        GameTooltip.item(cell, item, {
          hint: isFavorite(item) ? 'Favorite - can\'t be sold (right-click to unfavorite)'
            : isSp ? 'Specialist Card (Protected from Select All)'
              : `Sell price ${(item.sellPrice || 10).toLocaleString()}g${item.count > 1 ? ' each' : ''}${ATTR_MATERIAL_IDS.has(item.id) ? ' - skipped by Select all' : ''} - right-click to favorite`
        });
        cell.addEventListener('contextmenu', (e) => { e.preventDefault(); toggleFavorite(i); });
        cell.addEventListener('click', () => {
          if (isFavorite(item)) {
            // favorites never go into the sell selection: just show why
            sellSelected.delete(i);
            sellFocus = i;
            renderDetail();
            refreshBulk();
            return;
          }
          if (sellSelected.has(i) && sellFocus === i) {
            sellSelected.delete(i);
            sellQty.delete(i);
          } else {
            sellSelected.set(i, item.id);
          }
          sellFocus = sellSelected.has(i) ? i : -1;
          renderDetail();
          refreshBulk();
        });
        cells[i] = cell;
        grid.appendChild(cell);
      }
    }

    renderDetail();
    refreshBulk();
  }

  let invFilter = 'all';
  let invSorted = false;
  let invSearch = '';
  const BAG_CAPACITY = 150;
  function getBagCapacity(p) {
    const player = p || localPlayer;
    return (player && player.inventory && player.inventory.maxSlots) || BAG_CAPACITY;
  }
  const RARITY_RANK = { mythic: 7, divine: 6, legendary: 5, epic: 4, rare: 3, uncommon: 2, common: 1 };
  const TYPE_RANK = { sp_card: 0, equipment: 1, consumable: 2, material: 3, treasure: 4 };
  const EQUIP_SLOTS = [
    ['eqSlotHelmet', 'helmet'], ['eqSlotArmor', 'armor'], ['eqSlotGloves', 'gloves'], ['eqSlotWeapon', 'weapon'],
    ['eqSlotRing', 'ring'], ['eqSlotBoots', 'boots'], ['eqSlotCape', 'cape'], ['eqSlotSp', 'sp']
  ];

  // Gear locked to another class (weapons, SP cards) goes in OTHER instead of GEAR
  function isOtherClassGear(item) {
    return !!(item.cls && localPlayer && item.cls !== localPlayer.characterClass);
  }

  function itemMatchesFilter(item) {
    if (!itemMatchesSearch(item, invSearch)) return false;
    if (invFilter === 'all') return !equipBlocker(item);
    if (invFilter === 'gear') return (item.type === 'equipment' || item.type === 'sp_card') && !isOtherClassGear(item);
    if (invFilter === 'other') return !!equipBlocker(item);
    if (invFilter === 'consumable') return item.type === 'consumable';
    if (invFilter === 'loot') return item.type === 'treasure' || item.type === 'material';
    return true;
  }

  // Why this gear can't be equipped right now (wrong class, level/job level too low), or null
  function equipBlocker(item) {
    if (item.type !== 'equipment' && item.type !== 'sp_card') return null;
    if (isOtherClassGear(item)) return `${item.cls.charAt(0).toUpperCase() + item.cls.slice(1)} only`;
    const reqLvl = Math.max(item.reqLevel || 1, item.itemLevel || 1);
    if (reqLvl > 1 && localPlayer && (localPlayer.level || 1) < reqLvl) {
      return `Requires Lv. ${reqLvl}`;
    }
    if (item.type === 'sp_card') {
      const card = spCardDef(item.cardId);
      if (card && localPlayer && (localPlayer.jobLevel || 1) < card.jobReq) return `Requires Job Lv. ${card.jobReq}`;
    }
    return null;
  }

  function bagHint(item) {
    const blocker = equipBlocker(item);
    if (blocker) return `Can't equip: ${blocker}`;
    if (item.type === 'rune') return 'Click to open Socket Forge';
    if (item.type === 'support_gem') return 'Click to open Skills & link gem';
    if (item.type === 'jeweller_orb') return 'Click to open Skills & unlock socket';
    if (item.id === 'socket_expander') return 'Click to open Socket Forge';
    if (item.id === 'bag_expander_sm') return 'Click to expand: +1 Row (+6 slots)';
    if (item.id === 'bag_expander_md') return 'Click to expand: +2 Rows (+12 slots)';
    if (item.id === 'bag_expander_lg') return 'Click to expand: +5 Rows (+30 slots)';
    if (item.id === 'chest_expander_sm') return 'Click to expand Chest: +10 slots';
    if (item.id === 'chest_expander_md') return 'Click to expand Chest: +20 slots';
    if (item.id === 'chest_expander_lg') return 'Click to expand Chest: +50 slots';
    if (item.type === 'equipment') return 'Click to equip';
    if (item.type === 'sp_card') {
      const card = spCardDef(item.cardId);
      return card ? `Click to equip (Job Lv. ${card.jobReq})` : 'Click to equip';
    }
    if (/potion/.test(item.id || '')) return 'Click to drink';
    return `Sell to Olaf for ${(item.sellPrice || 10).toLocaleString()}g`;
  }

  // Live idle preview of the hero (in costume when transformed)
  let invPreviewRaf = 0;
  function startInvHeroPreview() {
    if (invPreviewRaf || !window.PixelHeroes || !renderer) return;
    const cv = document.getElementById('invHeroCanvas');
    if (!cv) return;
    const g = cv.getContext('2d');
    const step = (ts) => {
      if (inventoryModal.style.display !== 'flex' || !localPlayer) { invPreviewRaf = 0; return; }
      g.clearRect(0, 0, cv.width, cv.height);
      g.imageSmoothingEnabled = false;
      // feet on the preview's floor line (y 66), whatever the sprite frame's height
      const frame = renderer.heroFrameFor(localPlayer, 'S', 'idle', PixelHeroes.loopIndex(localPlayer.characterClass, 'idle', ts / 1000));
      const aside = PixelHeroes.nudge ? PixelHeroes.nudge(renderer.heroFrameFor(localPlayer, 'S', 'idle', 0)) : 0;
      g.drawImage(frame, PixelHeroes.AX - (frame.ax || PixelHeroes.AX) + aside, 66 - (frame.ay || PixelHeroes.AY));
      invPreviewRaf = requestAnimationFrame(step);
    };
    invPreviewRaf = requestAnimationFrame(step);
  }

  function renderInventoryGrid() {
    if (!localPlayer) return;
    const eq = localPlayer.equipment || {};

    // 1. Paper doll
    EQUIP_SLOTS.forEach(([id, slot]) => {
      const el = document.getElementById(id);
      if (!el) return;
      const item = eq[slot];
      const content = el.querySelector('.equip-item-content');
      const placeholder = el.querySelector('.slot-placeholder-icon');
      el.className = 'equip-slot';
      el.querySelectorAll('.upgrade-badge').forEach(b => b.remove());
      if (item) {
        el.classList.add('filled', `rarity-${item.rarity || 'common'}`);
        if (placeholder) placeholder.style.display = 'none';
        content.innerHTML = PixelIcons.itemHtml(item);
        if (item.upgradeLevel) el.insertAdjacentHTML('beforeend', `<span class="upgrade-badge">+${item.upgradeLevel}</span>`);
        GameTooltip.item(el, item, { hint: 'Click to unequip' });
        el.onclick = () => {
          socket.emit('unequip_item', { slot });
          window.soundEngine.playSlash();
        };
      } else {
        if (placeholder) placeholder.style.display = '';
        content.innerHTML = '';
        GameTooltip.html(el, `<div class="tip-text"><b>${slot === 'sp' ? 'SP CARD' : slot.toUpperCase()}</b><br>${slot === 'sp' ? 'Equip an SP card, then press T to transform.' : 'Empty - click gear in your bag to equip.'}</div>`);
        el.onclick = null;
      }
    });
    const nameEl = document.getElementById('invHeroName');
    const subEl = document.getElementById('invHeroSub');
    if (nameEl) nameEl.textContent = localPlayer.name;
    if (subEl) subEl.textContent = `Lv. ${localPlayer.level} ${localPlayer.characterClass} - Job ${localPlayer.jobLevel || 1}`;
    startInvHeroPreview();

    // 2. Gear totals
    const bonusesBar = document.getElementById('gearBonusesSummary');
    if (bonusesBar) {
      const t = gearTotals(eq);
      const rows = [
        ['sword', 'Attack', t.bonusDmg && `+${t.bonusDmg}`],
        ['shield', 'Defense', t.bonusDef && `+${t.bonusDef}`],
        ['heart', 'Max HP', t.bonusHp && `+${t.bonusHp}`],
        ['mp_potion', 'Max MP', t.bonusMp && `+${t.bonusMp}`],
        ['boots', 'Speed', t.bonusSpeed && `+${t.bonusSpeed.toFixed(1)}`],
        ['bolt', 'Atk Spd', t.bonusAttackSpeed && `+${Math.round(t.bonusAttackSpeed * 100)}%`],
        ['whirl', 'Swipe', t.bonusSwipe && `+${t.bonusSwipe}%`],
        ['target', 'Crit', (t.critChance || t.critDmg) && `+${t.critChance}% / +${t.critDmg}%`],
        ['fire', 'Element', eq.weapon && eq.weapon.element && eq.weapon.element !== 'neutral' ? ELEMENT_NAMES[eq.weapon.element] : '']
      ];
      bonusesBar.innerHTML = rows.map(([icon, label, val]) =>
        `<span class="stat-pill ${val ? 'active' : ''}"><span>${PixelIcons.html(icon)}${label}</span><b>${val || '-'}</b></span>`).join('');
    }

    // 3. Bag
    const invGrid = document.getElementById('invItemsGrid');
    if (!invGrid || !localPlayer.inventory) return;
    const items = localPlayer.inventory.items || [];
    const curBagCap = getBagCapacity();
    const capacityText = document.getElementById('invCapacityText');
    if (capacityText) {
      capacityText.textContent = `${items.length} / ${curBagCap}`;
      capacityText.classList.toggle('is-full', items.length >= curBagCap);
    }
    let list = items.map((item, index) => ({ item, index })).filter(e => itemMatchesFilter(e.item));
    if (invSorted) {
      list.sort((a, b) => (RARITY_RANK[b.item.rarity] || 0) - (RARITY_RANK[a.item.rarity] || 0)
        || (TYPE_RANK[a.item.type] || 9) - (TYPE_RANK[b.item.type] || 9)
        || String(a.item.name).localeCompare(String(b.item.name)));
    }
    invGrid.innerHTML = '';
    const cells = Math.max(curBagCap, Math.ceil(list.length / 6) * 6);
    for (let i = 0; i < cells; i++) {
      const cell = document.createElement('div');
      cell.className = 'inv-slot-compact';
      const entry = list[i];
      if (!entry) {
        cell.classList.add('empty');
        invGrid.appendChild(cell);
        continue;
      }
      const { item, index } = entry;
      cell.classList.add(`rarity-${item.rarity || 'common'}`);
      if (equipBlocker(item)) {
        cell.classList.add('unusable');
        const reqLvl = item.type === 'equipment' ? Math.max(item.reqLevel || 1, item.itemLevel || 1) : 1;
        if (reqLvl > 1 && localPlayer && (localPlayer.level || 1) < reqLvl) {
          cell.classList.add('over-level');
        }
      }
      if (item.favorite) cell.classList.add('is-favorite');
      const newKey = lootTrackKey(item);
      const isNewLoot = !!(newKey && newlyObtainedLoot.has(newKey));
      if (isNewLoot) cell.classList.add('is-new-loot');
      cell.innerHTML = `
        <div class="inv-icon">${PixelIcons.itemHtml(item)}</div>
        ${isNewLoot ? '<span class="new-loot-badge">NEW</span>' : favBadge(item)}
        ${item.upgradeLevel ? `<span class="upgrade-badge">+${item.upgradeLevel}</span>` : ''}
        ${item.count > 1 ? `<div class="inv-badge">x${item.count}</div>` : ''}`;
      if (isNewLoot) {
        const clearNew = () => {
          if (!newlyObtainedLoot.has(newKey)) return;
          newlyObtainedLoot.delete(newKey);
          cell.classList.remove('is-new-loot');
          const nb = cell.querySelector('.new-loot-badge');
          if (nb) nb.remove();
          syncNewLootDot();
        };
        cell.addEventListener('pointerenter', clearNew, { once: true });
      }
      GameTooltip.item(cell, item, { compare: item.slot ? eq[item.slot] : null, hint: `${bagHint(item)}${item.favorite ? ' - Favorite (right-click to unfavorite)' : item.type === 'equipment' ? ' - right-click favorite, Shift+right-click salvage' : ' - right-click to favorite'}` });
      cell.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (e.shiftKey && item.type === 'equipment' && !item.favorite) {
          socket.emit('salvage_item', { itemIndex: index });
          return;
        }
        toggleFavorite(index);
      });
      cell.addEventListener('click', () => {
        if (item.type === 'equipment' || item.type === 'sp_card') {
          socket.emit('equip_item', { itemIndex: index });
          window.soundEngine.playLevelUp();
        } else if (item.type === 'support_gem' || item.type === 'jeweller_orb') {
          if (inventoryModal) inventoryModal.style.display = 'none';
          activeSkillsModalTab = 'loadout';
          if (skillTreeModal) {
            skillTreeModal.style.display = 'flex';
            if (tabSkillLoadout) tabSkillLoadout.classList.add('active');
            if (tabPassiveTree) tabPassiveTree.classList.remove('active');
            if (panelSkillLoadout) panelSkillLoadout.style.display = 'block';
            if (panelPassiveTree) panelPassiveTree.style.display = 'none';
            renderCustomSkillLoadout();
          }
        } else if (item.type === 'rune' || item.id === 'socket_expander') {
          enchTab = 'socket';
          enchSelected = 'eq:weapon';
          if (enchanterModal) enchanterModal.style.display = 'flex';
          renderEnchanter();
        } else if (item.id && item.id.startsWith('bag_expander_')) {
          socket.emit('use_bag_expander', { itemIndex: index });
          window.soundEngine.playLevelUp();
        } else if (item.id && item.id.startsWith('chest_expander_')) {
          socket.emit('use_chest_expander', { itemIndex: index });
          window.soundEngine.playLevelUp();
        } else if (item.id === 'health_potion') {
          drinkPotion('health');
        } else if (item.id === 'mana_potion') {
          drinkPotion('mana');
        } else if (item.id === 'greater_health_potion' || item.id === 'greater_mana_potion') {
          drinkPotion({ itemId: item.id });
        } else if (item.id === 'town_scroll') {
          socket.emit('use_town_scroll', { itemIndex: index });
        } else if (item.type === 'wing_skin') {
          socket.emit('use_wing_skin', { itemIndex: index });
          window.soundEngine.playLevelUp();
        }
      });
      invGrid.appendChild(cell);
    }
  }

  document.querySelectorAll('#invTabs .inv-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      invFilter = tab.dataset.filter;
      document.querySelectorAll('#invTabs .inv-tab').forEach(t => t.classList.toggle('active', t === tab));
      renderInventoryGrid();
    });
  });
  const invSortBtn = document.getElementById('invSortBtn');
  if (invSortBtn) {
    invSortBtn.addEventListener('click', () => {
      invSorted = !invSorted;
      invSortBtn.classList.toggle('active', invSorted);
      renderInventoryGrid();
    });
  }
  const invSearchInput = document.getElementById('invSearchInput');
  const invSearchClear = document.getElementById('invSearchClear');
  if (invSearchInput) {
    const applyInvSearch = (val) => {
      invSearch = val;
      if (invSearchClear) invSearchClear.style.display = invSearch ? 'inline-block' : 'none';
      renderInventoryGrid();
    };
    invSearchInput.addEventListener('input', () => applyInvSearch(invSearchInput.value));
    invSearchInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape' && invSearchInput.value) {
        invSearchInput.value = '';
        applyInvSearch('');
      }
    });
    if (invSearchClear) {
      invSearchClear.addEventListener('click', () => {
        invSearchInput.value = '';
        applyInvSearch('');
        invSearchInput.focus();
      });
    }
  }

  // ---------------------------------------------------------------- Valka's rune forge
  const enchanterModal = document.getElementById('enchanterModal');
  let enchTab = 'gear';
  let enchSelected = null;   // 'eq:<slot>' | 'inv:<index>' | card id (exchange tab)
  let enchResult = null;     // { ok, text }

  function openEnchanter() {
    if (!enchanterModal) return;
    enchResult = null;
    renderEnchanter();
    enchanterModal.style.display = 'flex';
  }

  function fragmentCount() {
    const stack = localPlayer && localPlayer.inventory.items.find(i => i.id === 'spirit_fragment');
    return stack ? (stack.count || 1) : 0;
  }

  // Rune Forge: items with sockets, and which kind of rune each rune item fits
  const SOCKET_SLOTS = ['weapon', 'armor', 'helmet', 'gloves', 'boots', 'cape'];
  const runeSocketFor = (rune) => ((window.RuneCatalog && window.RuneCatalog[rune.id]) || rune).socketFor || 'weapon';

  function enchEntries() {
    const eq = localPlayer.equipment || {};
    const out = [];
    if (enchTab === 'socket') {
      // weapons take elemental runes, armor pieces the defensive ones
      for (const slot of SOCKET_SLOTS) {
        const it = eq[slot];
        if (it && it.type === 'equipment') out.push({ key: `eq:${slot}`, item: it, target: 'equipped', slot, equipped: true });
      }
      (localPlayer.inventory.items || []).forEach((it, i) => {
        if (it && it.type === 'equipment' && SOCKET_SLOTS.includes(it.slot)) {
          out.push({ key: `inv:${i}`, item: it, target: 'inventory', itemIndex: i });
        }
      });
      return out;
    }
    const want = enchTab === 'gear' ? 'equipment' : 'sp_card';
    for (const [slot, it] of Object.entries(eq)) if (it && it.type === want) out.push({ key: `eq:${slot}`, item: it, target: 'equipped', slot, equipped: true });
    localPlayer.inventory.items.forEach((it, i) => { if (it.type === want) out.push({ key: `inv:${i}`, item: it, target: 'inventory', itemIndex: i }); });
    return out;
  }

  function gearEnhanceInfo(item) {
    const lvl = item.upgradeLevel || 0;
    const r = enhanceRules || { max: 15, safeLevel: 7, base: { common: 400, rare: 900, epic: 2000, legendary: 4500 }, growth: 1.55, chance: [] };
    return {
      lvl, max: r.max, safe: r.safeLevel,
      cost: Math.round((r.base[item.rarity] || r.base.common) * Math.pow(r.growth, lvl)),
      chance: r.chance[lvl] || 0
    };
  }

  // An item's stats at +lvl: same formula as GameServer.applyItemUpgradeStats (5% of the item's
  // base stats per level, plus a flat bonus per level that depends on the slot)
  const GEAR_SLOT_PER_LEVEL = {
    weapon: { bonusDmg: 4, bonusSwipe: 3, bonusAttackSpeed: 0.02 },
    armor: { bonusDef: 2, bonusHp: 25 },
    helmet: { bonusDef: 2, bonusHp: 15, bonusMp: 10 },
    boots: { bonusDef: 1, bonusSpeed: 0.08, bonusHp: 10 },
    gloves: { bonusDmg: 4, bonusAttackSpeed: 0.01 },
    cape: { bonusDef: 2, bonusHp: 12 },
    ring: { bonusDmg: 3, bonusHp: 15, bonusMp: 15, bonusAttackSpeed: 0.01 }
  };
  const GEAR_STAT_ROWS = [
    ['bonusDmg', 'Attack', v => `+${v}`],
    ['bonusDef', 'Defense', v => `+${v}`],
    ['bonusHp', 'Max HP', v => `+${v}`],
    ['bonusMp', 'Max MP', v => `+${v}`],
    ['bonusSpeed', 'Move Speed', v => `+${(+v).toFixed(2)}`],
    ['bonusAttackSpeed', 'Attack Speed', v => `+${Math.round(v * 100)}%`],
    ['bonusSwipe', 'Cleave', v => `+${v}%`]
  ];
  function gearStatsAt(item, lvl) {
    const base = (k) => {
      const b = item['base' + k[0].toUpperCase() + k.slice(1)];
      return b !== undefined ? b : (item[k] || 0);
    };
    const per = GEAR_SLOT_PER_LEVEL[item.slot] || {};
    const pct = lvl * 0.05;
    const out = {};
    for (const [k] of GEAR_STAT_ROWS) {
      let v = base(k);
      if (k === 'bonusDmg' || k === 'bonusDef' || k === 'bonusHp' || k === 'bonusMp') v += Math.round(base(k) * pct);
      v += (per[k] || 0) * lvl;
      out[k] = k === 'bonusSpeed' || k === 'bonusAttackSpeed' ? Number(v.toFixed(2)) : Math.round(v);
    }
    return out;
  }
  // ---- Rune Forge layout. Every tab uses the same pieces: a grouped list on the left (fgRow),
  // and on the right a scrolling detail (header, level plaques, a stat table, odds) with the cost
  // and the action button pinned at the bottom (fgAction).
  const FG_RARITY = { common: '#e2e8f0', uncommon: '#4ade80', rare: '#41a6f6', epic: '#c084fc', legendary: '#ef7d57', divine: '#fff1a6', mythic: '#f43f5e' };
  const fgColor = (item) => FG_RARITY[(item && item.rarity) || 'common'] || FG_RARITY.common;
  const fgPct = (v) => `${Math.round(v * 100)}%`;
  let fgDrillArmed = false;   // the socket drill asks for a second click before it risks a break

  // Upgrade effects (forgeFx.js): a charge-up starts on the click, the server's answer resolves it
  // into a success burst or a failure shatter. While one plays, the forge ignores another click.
  let forgeFx = null;
  let pendingCardLvl = null, pendingTradeName = '';
  function forgeStart(iconHtml, color) {
    if (!window.ForgeFx) return true;
    if (ForgeFx.busy()) return false;
    const host = enchanterModal && enchanterModal.querySelector('.enchanter-card');
    forgeFx = ForgeFx.start(host, { iconHtml, color });
    return true;
  }
  function forgeEnd(outcome) {
    if (!forgeFx) return;
    if (outcome) forgeFx.resolve(outcome); else forgeFx.cancel();
    forgeFx = null;
  }

  function fgGroup(listEl, title) {
    const h = document.createElement('div');
    h.className = 'fg-group';
    h.textContent = title;
    listEl.appendChild(h);
  }
  function fgRow(listEl, { iconHtml, name, color, sub, badge, selected, onClick, item }) {
    const row = document.createElement('div');
    row.className = 'fg-row' + (selected ? ' is-selected' : '');
    row.setAttribute('role', 'button');
    row.tabIndex = 0;
    row.innerHTML = `<span class="fg-row-icon" style="--rc:${color}">${iconHtml}</span>
      <span class="fg-row-text"><span class="fg-row-name" style="color:${color}">${escapeHtml(name)}</span><span class="fg-row-sub">${sub || ''}</span></span>
      <span class="fg-row-badge">${badge || ''}</span>`;
    if (item && window.GameTooltip) GameTooltip.item(row, item);
    row.addEventListener('click', onClick);
    row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } });
    listEl.appendChild(row);
    return row;
  }
  function fgHead(iconHtml, name, color, type) {
    return `<div class="fg-head"><span class="fg-head-icon" style="--rc:${color}">${iconHtml}</span>
      <div class="fg-head-text"><div class="fg-head-name" style="color:${color}">${escapeHtml(name)}</div><div class="fg-head-type">${type}</div></div></div>`;
  }
  // big "+3 → +4" plaques
  function fgLevels(lvl, max) {
    if (lvl >= max) return `<div class="fg-levels"><span class="fg-plaque is-max">+${lvl}</span><span class="fg-maxed">MAX LEVEL</span></div>`;
    return `<div class="fg-levels"><span class="fg-plaque">+${lvl}</span><span class="fg-arrow"></span><span class="fg-plaque is-next">+${lvl + 1}</span></div>`;
  }
  // rows: [{ label, from, to, delta, cls }]; heads: [label, from, to]
  function fgTable(rows, heads, title) {
    if (!rows.length) return '';
    return `<div class="fg-section">${title ? `<div class="fg-section-title">${title}</div>` : ''}
      <table class="fg-table"><thead><tr><th>${heads[0]}</th><th>${heads[1]}</th>${heads[2] !== undefined ? `<th>${heads[2]}</th><th></th>` : ''}</tr></thead>
      <tbody>${rows.map(r => `<tr><td>${r.label}</td><td>${r.from}</td>${heads[2] !== undefined ? `<td class="${r.cls || ''}">${r.to}</td><td class="fg-delta ${r.cls || ''}">${r.delta || ''}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
  }
  // success / harmless fail / break as one segmented bar with a legend
  function fgOdds(parts, note, noteCls) {
    const segs = parts.filter(p => p.v > 0).map(p => `<i class="${p.cls}" style="width:${p.v * 100}%"></i>`).join('');
    const legend = parts.map(p => `<span class="${p.cls}"><b>${fgPct(p.v)}</b> ${p.label}</span>`).join('');
    return `<div class="fg-section"><div class="fg-section-title">Odds</div><div class="fg-odds">${segs}</div>
      <div class="fg-odds-legend">${legend}</div>${note ? `<div class="fg-note ${noteCls || ''}">${note}</div>` : ''}</div>`;
  }
  // costs: [{ icon, need, have, label }]
  function fgCosts(costs) {
    return `<div class="fg-costs">${costs.map(c => `<span class="fg-cost${c.have < c.need ? ' is-short' : ''}">${PixelIcons.html(c.icon)}<b>${c.need.toLocaleString()}</b> ${c.label}<small>have ${c.have.toLocaleString()}</small></span>`).join('')}</div>`;
  }
  function fgResult() {
    if (!enchResult) return '';
    return `<div class="fg-result ${enchResult.ok ? 'is-ok' : 'is-bad'}">${escapeHtml(enchResult.text)}</div>`;
  }
  // the detail panel: scrolling body + pinned action strip
  function fgDetail(detailEl, body, action) {
    detailEl.innerHTML = `<div class="fg-body">${body}</div><div class="fg-action">${action}</div>`;
  }

  // A "+3 → +4" stat table: every stat the item has at either level, the change highlighted
  function gearCompareHtml(from, to, fromLvl, toLvl, title) {
    const rows = GEAR_STAT_ROWS.filter(([k]) => from[k] || to[k]).map(([k, label, fmt]) => {
      const d = Number((to[k] - from[k]).toFixed(2));
      const cls = d > 0 ? 'up' : d < 0 ? 'down' : '';
      const delta = d === 0 ? '' : (k === 'bonusAttackSpeed' ? `${d > 0 ? '+' : '-'}${Math.round(Math.abs(d) * 100)}%`
        : k === 'bonusSpeed' ? `${d > 0 ? '+' : '-'}${Math.abs(d).toFixed(2)}`
          : `${d > 0 ? '+' : '-'}${Math.abs(d)}${k === 'bonusSwipe' ? '%' : ''}`);
      return { label, from: fmt(from[k]), to: fmt(to[k]), delta, cls };
    });
    return fgTable(rows, ['Stat', `+${fromLvl}`, `+${toLvl}`], title);
  }
  let pendingGearEnhance = null; // the level when ENHANCE was pressed, for the result effect's "+3 → +4"

  function cardEnhanceInfo(item) {
    const lvl = item.upgradeLevel || 0;
    const card = spCardDef(item.cardId);
    const c = spCatalog;
    return {
      lvl, max: c.maxLevel, safe: c.safeLevel, card,
      // same formula as server/spCards.js cardEnhanceCost
      gold: Math.round((c.enhanceBase[card.tier] * Math.pow(c.growth, lvl / (c.levelStep || 1))) / (c.levelStep || 1)),
      fragments: Math.max(1, Math.round((((lvl / (c.levelStep || 1)) + 1) * 2) / (c.levelStep || 1))),
      chance: c.chance[lvl] || 0
    };
  }

  // A card's stats at +lvl: [{ label, raw, text }]
  const CARD_STAT_LABEL = { bonusDmg: 'Attack', bonusDef: 'Defense', bonusHp: 'Max HP', bonusMp: 'Max MP', bonusSpeed: 'Move Speed', bonusAttackSpeed: 'Attack Speed', critChance: 'Crit Chance' };
  function cardStatValues(card, lvl) {
    const k = 1 + spCatalog.statPerLevel * lvl;
    return Object.entries(card.stats).map(([st, v]) => {
      const raw = v * k;
      const text = st === 'bonusAttackSpeed' ? `+${Math.round(raw * 100)}%` : st === 'critChance' ? `+${Math.round(raw)}%` : st === 'bonusSpeed' ? `+${raw.toFixed(2)}` : `+${Math.round(raw)}`;
      return { st, label: CARD_STAT_LABEL[st] || st, raw, text };
    });
  }

  // Highest level of this card the hero owns (worn or in the bag), else undefined
  function ownedCardLevel(cardId) {
    if (!localPlayer) return undefined;
    const items = [localPlayer.equipment && localPlayer.equipment.sp, ...((localPlayer.inventory && localPlayer.inventory.items) || [])];
    let best;
    for (const it of items) if (it && it.type === 'sp_card' && it.cardId === cardId) best = Math.max(best || 0, it.upgradeLevel || 0);
    return best;
  }

  // The card's Signature (ultimate) and Passive, for the card panels and the spellbook
  function spCardExtrasHtml(card) {
    let html = '';
    if (card.signature) html += `<div class="sp-sig" style="--sig-color:${card.color || '#facc15'}"><b>✦ [${keyLabel(keyBinds.ult)}] Signature: ${escapeHtml(card.signature.name)}</b>${escapeHtml(card.signature.desc)}</div>`;
    if (card.passive) html += `<div class="sp-passive"><b>◆ Passive: ${escapeHtml(card.passive.name)}</b>${escapeHtml(card.passive.desc || '')}</div>`;
    return html;
  }

  const fgItemType = (item) => `${(item.rarity || 'common')} ${item.slot || item.type || ''}`.toUpperCase();
  const fgSockets = (item) => {
    const max = item.maxSockets !== undefined ? item.maxSockets : 0;
    const broken = item.brokenSockets || 0;
    return { max, broken, usable: Math.max(0, max - broken), list: Array.isArray(item.sockets) ? item.sockets : [] };
  };
  const fgRuneInfo = (id) => {
    const r = (window.RuneCatalog || {})[id] || {};
    return { name: r.name || id, effect: r.effect || r.desc || '', color: r.color || '#94a3b8', icon: r.iconKey || 'gem' };
  };

  function renderEnchanter() {
    if (!enchanterModal || !localPlayer) return;
    document.getElementById('enchGold').textContent = (localPlayer.gold || 0).toLocaleString();
    document.getElementById('enchFragments').textContent = fragmentCount();
    document.querySelectorAll('#enchTabs .ench-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === enchTab));
    const listEl = document.getElementById('enchList');
    const detailEl = document.getElementById('enchDetail');
    listEl.innerHTML = '';
    detailEl.innerHTML = '';
    const pick = (key) => { enchSelected = key; enchResult = null; fgDrillArmed = false; renderEnchanter(); };

    // ---------------- Card exchange: every card of the class, by tier
    if (enchTab === 'exchange') {
      const cards = ((spCatalog && spCatalog.cards[localPlayer.characterClass]) || []).slice().sort((a, b) => a.tier - b.tier || a.jobReq - b.jobReq);
      if (!enchSelected || !cards.some(c => c.id === enchSelected)) enchSelected = cards[0] && cards[0].id;
      let tier = null;
      cards.forEach(card => {
        if (card.tier !== tier) { tier = card.tier; fgGroup(listEl, `Tier ${tier}`); }
        const owned = ownedCardLevel(card.id);
        fgRow(listEl, {
          iconHtml: PixelIcons.cardHtml(card.id), name: card.name, color: card.color,
          sub: `Job ${card.jobReq} · ${ELEMENT_NAMES[card.element] || card.element}`,
          badge: owned !== undefined ? `<span class="fg-tag is-owned">+${owned}</span>` : card.exchange ? '' : '<span class="fg-tag">Drop</span>',
          selected: card.id === enchSelected, onClick: () => pick(card.id)
        });
      });
      const card = cards.find(c => c.id === enchSelected);
      if (!card) { listEl.innerHTML = '<div class="fg-empty">No cards for this class.</div>'; return; }
      const owned = ownedCardLevel(card.id);
      const names = { slot1: 'Q', slot2: 'E', slot3: 'R', dash: 'Shift' };
      const skills = Object.entries(card.skills).map(([slot, id]) => {
        const sk = findSkillDef(id);
        return sk ? `<div class="fg-skill" title="${escapeHtml(sk.name)}: ${escapeHtml(sk.desc)}"><span class="fg-key">${names[slot]}</span>${escapeHtml(sk.name)}</div>` : '';
      }).join('');
      const unlocks = Object.entries(card.unlocks || {}).map(([id, need]) => {
        const sk = findSkillDef(id);
        if (!sk) return '';
        const open = owned !== undefined && owned >= need;
        return `<div class="fg-skill ${open ? 'is-open' : 'is-locked'}" title="${escapeHtml(sk.name)}: ${escapeHtml(sk.desc)}"><span class="fg-key">+${need}</span>${escapeHtml(sk.name)}</div>`;
      }).join('');
      const special = [
        card.signature ? `<div class="fg-special" style="--sc:${card.color}"><span class="fg-special-tag">Signature [${keyLabel(keyBinds.ult)}]</span><b>${escapeHtml(card.signature.name)}</b><p>${escapeHtml(card.signature.desc)}</p></div>` : '',
        card.passive ? `<div class="fg-special"><span class="fg-special-tag">Passive</span><b>${escapeHtml(card.passive.name)}</b><p>${escapeHtml(card.passive.desc || '')}</p></div>` : ''
      ].join('');
      const drops = Object.entries(card.drop.chances).map(([d, c]) => `${d} ${(c * 100).toFixed(c < 0.01 ? 2 : 1)}%`).join(' · ');
      const stats = cardStatValues(card, 0).map(s => `<span class="fg-stat"><small>${s.label}</small><b>${s.text}</b></span>`).join('');
      const ex = card.exchange;
      const canTrade = ex && fragmentCount() >= ex.fragments && localPlayer.gold >= ex.gold;
      fgDetail(detailEl, `
        ${fgHead(PixelIcons.cardHtml(card.id), card.name, card.color, `${card.rarity.toUpperCase()} · TIER ${card.tier} · ${(ELEMENT_NAMES[card.element] || '').toUpperCase()} · JOB ${card.jobReq}${owned !== undefined ? ` · <span class="fg-ok">OWNED +${owned}</span>` : ''}`)}
        <p class="fg-desc">${escapeHtml(card.desc)}</p>
        <div class="fg-section"><div class="fg-section-title">Base stats</div><div class="fg-stats">${stats}</div></div>
        <div class="fg-section"><div class="fg-section-title">Skills</div><div class="fg-skills">${skills}</div></div>
        ${special ? `<div class="fg-section">${special}</div>` : ''}
        ${unlocks ? `<div class="fg-section"><div class="fg-section-title">Unlocks with card level</div><div class="fg-skills">${unlocks}</div></div>` : ''}
        <div class="fg-section"><div class="fg-section-title">How to get</div><div class="fg-note">Dungeon boss drop from Floor ${card.drop.minFloor}+ (${drops} per boss kill)${ex ? ', or trade for it here.' : '. Cannot be traded.'}</div></div>`,
        ex ? `${fgCosts([{ icon: 'fragment', need: ex.fragments, have: fragmentCount(), label: 'Fragments' }, { icon: 'coin', need: ex.gold, have: localPlayer.gold || 0, label: 'Gold' }])}
          <button class="fg-btn" id="enchAction" ${canTrade ? '' : 'disabled'}>Trade for card</button>${fgResult()}`
          : `<button class="fg-btn" disabled>Boss drop only</button>${fgResult()}`);
      const btn = document.getElementById('enchAction');
      if (btn) btn.addEventListener('click', () => {
        if (!forgeStart(PixelIcons.cardHtml(card.id), card.color)) return;
        pendingTradeName = card.name;
        socket.emit('sp_card_exchange', { cardId: card.id });
      });
      return;
    }

    // ---------------- Gear +, SP card + and Sockets: the hero's items, worn first
    const entries = enchEntries();
    if (!entries.some(e => e.key === enchSelected)) enchSelected = entries[0] ? entries[0].key : null;
    if (!entries.length) {
      listEl.innerHTML = `<div class="fg-empty">${enchTab === 'card' ? 'No SP cards yet. Bosses drop them, or trade fragments in Card Exchange.' : 'No weapons or armor to work on.'}</div>`;
      return;
    }
    let lastGroup = null;
    entries.forEach(e => {
      const group = e.equipped ? 'Equipped' : 'In bag';
      if (group !== lastGroup) { lastGroup = group; fgGroup(listEl, group); }
      let badge, iconHtml = PixelIcons.itemHtml(e.item), color = fgColor(e.item), name = e.item.name;
      if (enchTab === 'socket') {
        const s = fgSockets(e.item);
        let pips = '';
        for (let i = 0; i < s.usable; i++) pips += s.list[i] ? `<i class="is-full" style="--pc:${fgRuneInfo(s.list[i]).color}"></i>` : '<i></i>';
        for (let i = 0; i < s.broken; i++) pips += '<i class="is-broken"></i>';
        badge = pips ? `<span class="fg-pips">${pips}</span>` : '<span class="fg-tag">0 sockets</span>';
      } else if (enchTab === 'card') {
        const def = spCardDef(e.item.cardId);
        if (def) { iconHtml = PixelIcons.cardHtml(def.id); color = def.color; name = def.name; }
        badge = `<span class="fg-lvl">+${e.item.upgradeLevel || 0}</span>`;
      } else {
        badge = `<span class="fg-lvl">+${e.item.upgradeLevel || 0}</span>`;
      }
      fgRow(listEl, { iconHtml, name, color, sub: escapeHtml(fgItemType(e.item).toLowerCase()), badge, selected: e.key === enchSelected, onClick: () => pick(e.key), item: e.item });
    });
    const sel = entries.find(e => e.key === enchSelected);
    const item = sel.item;

    // ---------------- Gear +
    if (enchTab === 'gear') {
      const info = gearEnhanceInfo(item);
      const maxed = info.lvl >= info.max;
      const risky = info.lvl >= info.safe;
      fgDetail(detailEl, `
        ${fgHead(PixelIcons.itemHtml(item), item.name, fgColor(item), fgItemType(item))}
        ${fgLevels(info.lvl, info.max)}
        ${maxed ? '' : gearCompareHtml(gearStatsAt(item, info.lvl), gearStatsAt(item, info.lvl + 1), info.lvl, info.lvl + 1, 'Current stats → after success')}
        ${maxed ? '<div class="fg-note">This item is fully enhanced.</div>' : fgOdds([
        { v: info.chance, label: 'success', cls: 'is-ok' },
        { v: 1 - info.chance, label: risky ? `fail · drops to +${info.lvl - 1}` : 'fail · only the gold is lost', cls: risky ? 'is-bad' : 'is-warn' }
      ], risky ? `Risky zone: from +${info.safe} a failure costs a level.` : `Safe until +${info.safe}.`, risky ? 'is-bad' : 'is-ok')}`,
        maxed ? `<button class="fg-btn" disabled>Max level</button>${fgResult()}`
          : `${fgCosts([{ icon: 'coin', need: info.cost, have: localPlayer.gold || 0, label: 'Gold' }])}
          <button class="fg-btn" id="enchAction" ${localPlayer.gold < info.cost ? 'disabled' : ''}>Enhance to +${info.lvl + 1}</button>${fgResult()}`);
      const btn = document.getElementById('enchAction');
      if (btn) btn.addEventListener('click', () => {
        if (!forgeStart(PixelIcons.itemHtml(item), fgColor(item))) return;
        pendingGearEnhance = { key: sel.key, lvl: info.lvl };
        socket.emit('enhance_item', { target: sel.target, slot: sel.slot, itemIndex: sel.itemIndex });
      });
      return;
    }

    // ---------------- SP card +
    if (enchTab === 'card') {
      const info = cardEnhanceInfo(item);
      const card = info.card;
      const maxed = info.lvl >= info.max;
      const risky = info.lvl >= info.safe;
      const now = cardStatValues(card, info.lvl), next = cardStatValues(card, Math.min(info.max, info.lvl + 1));
      const rows = now.map((s, i) => {
        const d = next[i].raw - s.raw;
        const delta = s.st === 'bonusAttackSpeed' ? `+${(d * 100).toFixed(1)}%` : s.st === 'bonusSpeed' ? `+${d.toFixed(2)}` : s.st === 'critChance' ? `+${d.toFixed(1)}%` : `+${Math.round(next[i].raw) - Math.round(s.raw)}`;
        return { label: s.label, from: s.text, to: next[i].text, delta: d > 0 ? delta : '', cls: d > 0 ? 'up' : '' };
      });
      const enough = (localPlayer.gold || 0) >= info.gold && fragmentCount() >= info.fragments;
      fgDetail(detailEl, `
        ${fgHead(PixelIcons.cardHtml(card.id), card.name, card.color, `TIER ${card.tier} · ${(ELEMENT_NAMES[card.element] || '').toUpperCase()} · JOB ${card.jobReq}`)}
        ${fgLevels(info.lvl, info.max)}
        ${maxed ? fgTable(now.map(s => ({ label: s.label, from: s.text })), ['Stat', `+${info.lvl}`]) : fgTable(rows, ['Stat', `+${info.lvl}`, `+${info.lvl + 1}`], 'On success')}
        ${maxed ? '<div class="fg-note">This card is fully empowered.</div>' : fgOdds([
        { v: info.chance, label: 'success', cls: 'is-ok' },
        { v: 1 - info.chance, label: risky ? `fail · drops to +${info.lvl - 1}` : 'fail · only the cost is lost', cls: risky ? 'is-bad' : 'is-warn' }
      ], risky ? `Risky zone: from +${info.safe} a failure costs a level.` : `Safe until +${info.safe}.`, risky ? 'is-bad' : 'is-ok')}
        <div class="fg-note">Each level: +4% card stats and +2% skill power. The aura grows at +8, +14 and +20.</div>`,
        maxed ? `<button class="fg-btn" disabled>Max level</button>${fgResult()}`
          : `${fgCosts([{ icon: 'coin', need: info.gold, have: localPlayer.gold || 0, label: 'Gold' }, { icon: 'fragment', need: info.fragments, have: fragmentCount(), label: 'Fragments' }])}
          <button class="fg-btn" id="enchAction" ${enough ? '' : 'disabled'}>Empower to +${info.lvl + 1}</button>${fgResult()}`);
      const btn = document.getElementById('enchAction');
      if (btn) btn.addEventListener('click', () => {
        if (!forgeStart(PixelIcons.cardHtml(card.id), card.color)) return;
        pendingCardLvl = info.lvl;
        socket.emit('sp_card_enhance', { target: sel.target, itemIndex: sel.itemIndex });
      });
      return;
    }

    // ---------------- Sockets: runes into gear, and drilling new sockets
    const s = fgSockets(item);
    const kind = item.slot === 'weapon' ? 'weapon' : 'armor';
    const LIMIT = (window.SocketMax && window.SocketMax[kind]) || (kind === 'weapon' ? 4 : 2);
    const bagItems = localPlayer.inventory.items || [];
    const runesInBag = [];
    bagItems.forEach((it, idx) => { if (it && it.type === 'rune' && runeSocketFor(it) === kind) runesInBag.push({ item: it, index: idx }); });
    const expander = bagItems.find(it => it && it.id === 'socket_expander');
    const expanderCount = expander ? (expander.count || 1) : 0;
    const firstEmpty = (() => { for (let i = 0; i < s.usable; i++) if (!s.list[i]) return i; return -1; })();
    const RATES = [{ success: 0.7, fail: 0.3, brk: 0 }, { success: 0.5, fail: 0.3, brk: 0.2 }, { success: 0.35, fail: 0.35, brk: 0.3 }, { success: 0.2, fail: 0.35, brk: 0.45 }];
    const rate = RATES[Math.min(3, s.max)] || RATES[0];
    const atLimit = s.max >= LIMIT;

    let tiles = '';
    for (let i = 0; i < s.usable; i++) {
      const rId = s.list[i];
      if (rId) {
        const r = fgRuneInfo(rId);
        tiles += `<div class="fg-socket is-full" style="--pc:${r.color}"><span class="fg-socket-gem">${PixelIcons.html(r.icon)}</span>
          <div class="fg-socket-text"><b style="color:${r.color}">${escapeHtml(r.name)}</b><small>${escapeHtml(r.effect)}</small></div>
          <button class="fg-mini" data-unsocket="${i}">Extract</button></div>`;
      } else {
        tiles += `<div class="fg-socket"><span class="fg-socket-gem"></span><div class="fg-socket-text"><b>Empty socket</b><small>${kind === 'weapon' ? 'Takes an elemental rune' : 'Takes a defensive rune'}</small></div></div>`;
      }
    }
    for (let i = 0; i < s.broken; i++) {
      tiles += '<div class="fg-socket is-broken"><span class="fg-socket-gem"></span><div class="fg-socket-text"><b>Broken socket</b><small>Lost to a failed drill</small></div></div>';
    }
    if (!tiles) tiles = '<div class="fg-note">No sockets yet. Drill one with an Ancient Socket Expander.</div>';

    const runeCards = runesInBag.map(r => {
      const info = fgRuneInfo(r.item.id);
      return `<div class="fg-rune" style="--pc:${info.color}"><span class="fg-socket-gem">${PixelIcons.html(info.icon)}</span>
        <div class="fg-socket-text"><b style="color:${info.color}">${escapeHtml(info.name)} <i>x${r.item.count || 1}</i></b><small>${escapeHtml(info.effect)}</small></div>
        <button class="fg-mini" data-insert="${r.index}" ${firstEmpty < 0 ? 'disabled' : ''}>Insert</button></div>`;
    }).join('');

    const drillLabel = atLimit ? `Max sockets (${LIMIT})` : expanderCount <= 0 ? 'Needs an Ancient Socket Expander'
      : fgDrillArmed ? `Confirm drill (${fgPct(rate.brk)} break risk)` : `Drill socket ${s.max + 1} / ${LIMIT}`;
    fgDetail(detailEl, `
      ${fgHead(PixelIcons.itemHtml(item), item.name, fgColor(item), `${fgItemType(item)} · ${kind === 'weapon' ? 'ELEMENTAL' : 'DEFENSIVE'} RUNES`)}
      <div class="fg-section"><div class="fg-section-title">Sockets <span>${s.list.filter(Boolean).length} / ${s.usable}${s.broken ? ` · ${s.broken} broken` : ''}</span></div><div class="fg-sockets">${tiles}</div></div>
      <div class="fg-section"><div class="fg-section-title">Runes in your bag</div>${runeCards ? `<div class="fg-sockets">${runeCards}</div>${firstEmpty < 0 && s.usable ? '<div class="fg-note">Every socket is full: extract a rune first.</div>' : ''}` : `<div class="fg-note">No ${kind === 'weapon' ? 'elemental' : 'defensive'} runes in your bag.</div>`}</div>
      ${atLimit ? '' : fgOdds([
      { v: rate.success, label: 'new socket', cls: 'is-ok' },
      { v: rate.fail, label: 'nothing happens', cls: 'is-warn' },
      { v: rate.brk, label: 'a socket breaks', cls: 'is-bad' }
    ], `Each drill uses 1 Ancient Socket Expander (you have ${expanderCount}).`)}`,
      `<button class="fg-btn ${fgDrillArmed ? 'is-danger' : ''}" id="btnExpandSocket" ${!atLimit && expanderCount > 0 ? '' : 'disabled'}>${drillLabel}</button>${fgResult()}`);

    detailEl.querySelectorAll('[data-insert]').forEach(btn => btn.addEventListener('click', () => {
      if (firstEmpty < 0) return;
      socket.emit('socket_rune', { target: sel.target, slot: sel.slot, itemIndex: sel.itemIndex, socketSlotIndex: firstEmpty, runeIndex: Number(btn.dataset.insert) });
    }));
    detailEl.querySelectorAll('[data-unsocket]').forEach(btn => btn.addEventListener('click', () => {
      socket.emit('unsocket_rune', { target: sel.target, slot: sel.slot, itemIndex: sel.itemIndex, socketSlotIndex: Number(btn.dataset.unsocket) });
    }));
    const drill = document.getElementById('btnExpandSocket');
    if (drill) drill.addEventListener('click', () => {
      if (!fgDrillArmed && rate.brk > 0) { fgDrillArmed = true; renderEnchanter(); return; }
      if (!forgeStart(PixelIcons.itemHtml(item), fgColor(item))) return;
      fgDrillArmed = false;
      socket.emit('expand_socket', { target: sel.target, slot: sel.slot, itemIndex: sel.itemIndex, expanderIndex: expander ? bagItems.indexOf(expander) : -1 });
    });
  }

  document.querySelectorAll('#enchTabs .ench-tab').forEach(tab => {
    tab.addEventListener('click', () => { enchTab = tab.dataset.tab; enchSelected = null; enchResult = null; fgDrillArmed = false; renderEnchanter(); });
  });
  const btnCloseEnchanter = document.getElementById('btnCloseEnchanter');
  if (btnCloseEnchanter) btnCloseEnchanter.addEventListener('click', () => { enchanterModal.style.display = 'none'; });
  if (enchanterModal) enchanterModal.addEventListener('click', (e) => { if (e.target === enchanterModal) enchanterModal.style.display = 'none'; });

  const showEnchResult = (data, okText) => {
    enchResult = data.ok
      ? { ok: data.success, text: data.success ? okText(data) : data.downgraded ? `Failed... dropped to +${data.level}` : 'Failed! The runes fizzle out.' }
      : { ok: false, text: data.message };
    if (data.ok && !forgeFx) (data.success ? window.soundEngine.playLevelUp() : window.soundEngine.playUpgradeFail());
    renderEnchanter();
  };
  // What the upgrade effect shows for an enhance / empower answer
  const forgeOutcome = (data, from, epic) => {
    if (!data.ok) return null;
    if (data.success) return { kind: 'success', title: epic ? 'Great Success!' : 'Success!', sub: `+${from} &rarr; <b>+${data.level}</b>`, epic };
    if (data.downgraded) return { kind: 'down', title: 'Failed', sub: `+${from} &rarr; <s>+${data.level}</s>` };
    return { kind: 'fail', title: 'Failed', sub: 'The runes fizzle out. Only the cost is lost.' };
  };
  socket.on('enhance_result', (data) => {
    const before = pendingGearEnhance;
    pendingGearEnhance = null;
    const from = before ? before.lvl : Math.max(0, (data.level || 0) - 1);
    showEnchResult(data, d => `Success! Now +${d.level}`);
    forgeEnd(forgeOutcome(data, from, data.success && data.level >= 7));
  });
  socket.on('sp_enhance_result', (data) => {
    const from = pendingCardLvl !== null ? pendingCardLvl : Math.max(0, (data.level || 0) - 1);
    pendingCardLvl = null;
    showEnchResult(data, d => `Card empowered to +${d.level}!`);
    forgeEnd(forgeOutcome(data, from, data.success && data.level % 10 === 0));
  });
  socket.on('sp_exchange_result', (data) => {
    enchResult = data.ok ? { ok: true, text: 'Card obtained! Check your bag.' } : { ok: false, text: data.message };
    if (data.ok && !forgeFx) window.soundEngine.playLevelUp();
    renderEnchanter();
    forgeEnd(data.ok ? { kind: 'success', title: 'Card Obtained!', sub: escapeHtml(pendingTradeName), epic: true } : null);
  });
  socket.on('socket_result', (data) => {
    enchResult = data.ok
      ? { ok: true, text: data.action === 'socket' ? 'Rune successfully socketed into weapon!' : 'Rune extracted back to bag!' }
      : { ok: false, text: data.message || 'Socket operation failed!' };
    if (data.ok) window.soundEngine.playLevelUp();
    else window.soundEngine.playUpgradeFail();
    renderEnchanter();
    renderInventoryGrid();
  });
  socket.on('socket_expand_result', (data) => {
    enchResult = data.ok
      ? {
        ok: data.success,
        text: data.success
          ? `Expansion Successful! Total sockets: ${data.maxSockets}`
          : data.broken
            ? `Expansion Failed! Socket broke! (${data.brokenSockets} broken)`
            : 'Expansion Failed! The drill shattered harmlessly.'
      }
      : { ok: false, text: data.message || 'Expansion failed!' };
    if (!forgeFx) {
      if (data.success) window.soundEngine.playLevelUp();
      else window.soundEngine.playUpgradeFail();
    }
    renderEnchanter();
    renderInventoryGrid();
    forgeEnd(!data.ok ? null
      : data.success ? { kind: 'success', title: 'New Socket!', sub: `<b>${data.maxSockets}</b> sockets`, epic: data.maxSockets >= 3 }
        : data.broken ? { kind: 'break', title: 'Socket Broke', sub: `<s>${data.brokenSockets} broken</s>` }
          : { kind: 'fail', title: 'Failed', sub: 'The drill shattered harmlessly.' });
  });

  // Shared Potion Type Picker renderer (used by both Inventory and HUD Quick Potion Bar)
  function populatePotionPicker(container, kind, onClose) {
    if (!container || !localPlayer) return;
    const isHp = kind === 'health';
    const currentId = selectedPotion(localPlayer, kind);
    const choices = POTION_CHOICES[kind] || [];
    const statLabel = isHp ? 'HP' : 'MP';
    const keyNum = isHp ? '1' : '2';

    container.innerHTML = `<div class="inv-potion-picker-head">SELECT ${statLabel} POTION (KEY ${keyNum})</div>`;
    for (let i = 0; i < choices.length; i++) {
      const c = choices[i];
      const count = potionCount(localPlayer, c.id);
      const selected = c.id === currentId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `inv-potion-opt${selected ? ' is-selected' : ''}${count <= 0 ? ' is-empty' : ''}`;
      const iconHtml = window.PixelIcons
        ? window.PixelIcons.itemHtml({ id: c.id, iconKey: c.iconKey })
        : '';
      btn.innerHTML = `
        ${iconHtml}
        <span class="inv-potion-opt-info">
          <span class="inv-potion-opt-name">${escapeHtml(c.name)}${selected ? ' ✓' : ''}</span>
          <span class="inv-potion-opt-sub">Restores ${c.pct}% ${statLabel}</span>
        </span>
        <span class="inv-potion-opt-count">x${count}</span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        setPotionSlot(kind, c.id);
        if (onClose) onClose();
      });
      container.appendChild(btn);
    }
  }

  // Hook Quick Potions inside inventory modal: click opens potion type picker with bag counts
  const modalHp = document.getElementById('invHpSlot');
  const modalMp = document.getElementById('invMpSlot');
  const invPotionPicker = document.getElementById('invPotionPicker');
  let _openPotionPickerKind = null;

  function closePotionPicker() {
    _openPotionPickerKind = null;
    if (invPotionPicker) invPotionPicker.style.display = 'none';
    if (modalHp) modalHp.classList.remove('is-picker-open');
    if (modalMp) modalMp.classList.remove('is-picker-open');
  }

  function openPotionPicker(kind) {
    if (!invPotionPicker || !localPlayer) return;
    if (_openPotionPickerKind === kind && invPotionPicker.style.display === 'flex') {
      closePotionPicker();
      return;
    }
    _openPotionPickerKind = kind;
    const isHp = kind === 'health';
    populatePotionPicker(invPotionPicker, kind, closePotionPicker);
    invPotionPicker.style.display = 'flex';
    if (modalHp) modalHp.classList.toggle('is-picker-open', isHp);
    if (modalMp) modalMp.classList.toggle('is-picker-open', !isHp);
  }

  // Hook Quick Potions on the HUD action bar: same picker as Inventory!
  const hudPotionPicker = document.getElementById('hudPotionPicker');
  let _openHudPotionPickerKind = null;

  function closeHudPotionPicker() {
    _openHudPotionPickerKind = null;
    if (hudPotionPicker) hudPotionPicker.style.display = 'none';
    if (slotHealthPotion) slotHealthPotion.classList.remove('is-picker-open');
    if (slotManaPotion) slotManaPotion.classList.remove('is-picker-open');
  }

  function openHudPotionPicker(kind) {
    if (!hudPotionPicker || !localPlayer) return;
    if (_openHudPotionPickerKind === kind && hudPotionPicker.style.display === 'flex') {
      closeHudPotionPicker();
      return;
    }
    _openHudPotionPickerKind = kind;
    const isHp = kind === 'health';
    populatePotionPicker(hudPotionPicker, kind, closeHudPotionPicker);
    hudPotionPicker.style.display = 'flex';
    if (slotHealthPotion) slotHealthPotion.classList.toggle('is-picker-open', isHp);
    if (slotManaPotion) slotManaPotion.classList.toggle('is-picker-open', !isHp);
  }

  if (hudPotionPicker) {
    hudPotionPicker.addEventListener('mousedown', (e) => e.stopPropagation());
    hudPotionPicker.addEventListener('click', (e) => e.stopPropagation());
  }
  document.addEventListener('click', (e) => {
    if (!_openHudPotionPickerKind || !hudPotionPicker) return;
    if (hudPotionPicker.contains(e.target)) return;
    if ((slotHealthPotion && slotHealthPotion.contains(e.target)) || (slotManaPotion && slotManaPotion.contains(e.target))) return;
    closeHudPotionPicker();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && _openHudPotionPickerKind) {
      e.stopPropagation();
      closeHudPotionPicker();
    }
  }, true);

  if (modalHp) {
    modalHp.addEventListener('click', (e) => {
      e.stopPropagation();
      openPotionPicker('health');
    });
  }
  if (modalMp) {
    modalMp.addEventListener('click', (e) => {
      e.stopPropagation();
      openPotionPicker('mana');
    });
  }
  document.addEventListener('click', (e) => {
    if (!_openPotionPickerKind || !invPotionPicker) return;
    if (invPotionPicker.contains(e.target)) return;
    if ((modalHp && modalHp.contains(e.target)) || (modalMp && modalMp.contains(e.target))) return;
    closePotionPicker();
  });

  // Shop Tabs & Search
  const shopSearchInput = document.getElementById('shopSearchInput');
  const shopSearchClear = document.getElementById('shopSearchClear');
  const isShopSellActive = () => tabShopSell && tabShopSell.classList.contains('active');
  const syncShopSearchBar = () => {
    if (!shopSearchInput) return;
    const val = isShopSellActive() ? sellSearch : buySearch;
    shopSearchInput.value = val;
    if (shopSearchClear) shopSearchClear.style.display = val ? 'inline-block' : 'none';
  };
  if (shopSearchInput) {
    const applyShopSearch = (val) => {
      if (isShopSellActive()) {
        sellSearch = val;
        renderShopSellList();
      } else {
        buySearch = val;
        renderShopBuyList();
      }
      if (shopSearchClear) shopSearchClear.style.display = val ? 'inline-block' : 'none';
    };
    shopSearchInput.addEventListener('input', () => applyShopSearch(shopSearchInput.value));
    shopSearchInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape' && shopSearchInput.value) {
        shopSearchInput.value = '';
        applyShopSearch('');
      }
    });
    if (shopSearchClear) {
      shopSearchClear.addEventListener('click', () => {
        shopSearchInput.value = '';
        applyShopSearch('');
        shopSearchInput.focus();
      });
    }
  }

  tabShopBuy.addEventListener('click', () => {
    tabShopBuy.classList.add('active');
    tabShopSell.classList.remove('active');
    shopBuyList.style.display = 'flex';
    shopSellList.style.display = 'none';
    syncShopSearchBar();
    renderShopBuyList();
  });

  tabShopSell.addEventListener('click', () => {
    tabShopSell.classList.add('active');
    tabShopBuy.classList.remove('active');
    shopBuyList.style.display = 'none';
    shopSellList.style.display = 'flex';
    syncShopSearchBar();
    renderShopSellList();
  });

  if (btnOpenShop) btnOpenShop.addEventListener('click', openShopModal);
  btnCloseShop.addEventListener('click', () => shopModal.style.display = 'none');

  // ---------------------------------------------------------------- Jerry the Attribute Smith
  // Left: the hero's gear (worn first). Right: the picked item's attribute slots, each filled
  // slot with a lock, and the three actions (open a slot, roll, reset values) pinned below.
  const attrModal = document.getElementById('attrModal');
  const ATTR_MATS = [
    { id: 'attr_socketer', name: 'Socketer' },
    { id: 'attr_roller', name: 'Roller' },
    { id: 'attr_reseter', name: 'Reseter' }
  ];
  let attrSel = null;          // 'eq:<slot>' | 'inv:<index>'
  let attrLocks = new Set();   // locked slot indexes of the picked item
  let attrResult = null;       // { ok, text }
  let attrFlash = null;        // { key, changed: [i], at } rows to light up after an action

  function attrMatCount(id) {
    const st = localPlayer && (localPlayer.inventory.items || []).find(i => i && i.id === id);
    return st ? (st.count || 1) : 0;
  }

  function openAttrSmith() {
    if (!attrModal) return;
    attrResult = null;
    renderAttrSmith();
    attrModal.style.display = 'flex';
  }

  function attrEntries() {
    const IA = window.ItemAttrs;
    const eq = localPlayer.equipment || {};
    const out = [];
    for (const [, slot] of EQUIP_SLOTS) {
      const it = eq[slot];
      if (IA.isGear(it)) out.push({ key: `eq:${slot}`, item: it, target: 'equipped', slot, equipped: true });
    }
    (localPlayer.inventory.items || []).forEach((it, i) => {
      if (IA.isGear(it)) out.push({ key: `inv:${i}`, item: it, target: 'inventory', itemIndex: i });
    });
    return out;
  }

  function renderAttrSmith() {
    if (!attrModal || !localPlayer || !window.ItemAttrs) return;
    const IA = window.ItemAttrs;
    const listEl = document.getElementById('attrList');
    const detailEl = document.getElementById('attrDetail');
    document.getElementById('attrFoot').innerHTML = ATTR_MATS.map(m =>
      `<span>${PixelIcons.html(m.id)} <b>${attrMatCount(m.id).toLocaleString()}</b> ${m.name}${attrMatCount(m.id) === 1 ? '' : 's'}</span>`).join('');
    listEl.innerHTML = '';
    detailEl.innerHTML = '';

    const entries = attrEntries();
    if (!entries.some(e => e.key === attrSel)) { attrSel = entries[0] ? entries[0].key : null; attrLocks = new Set(); }
    if (!entries.length) {
      listEl.innerHTML = '<div class="fg-empty">No weapons or armor to work on.</div>';
      return;
    }
    const pick = (key) => { attrSel = key; attrLocks = new Set(); attrResult = null; attrFlash = null; renderAttrSmith(); };
    let lastGroup = null;
    for (const e of entries) {
      const group = e.equipped ? 'Equipped' : 'In bag';
      if (group !== lastGroup) { lastGroup = group; fgGroup(listEl, group); }
      const cap = IA.cap(e.item), list = IA.slots(e.item);
      let pips = '';
      for (let i = 0; i < cap; i++) pips += i < list.length ? (list[i] ? '<i class="is-full" style="--pc:var(--lime)"></i>' : '<i></i>') : '<i class="is-closed"></i>';
      fgRow(listEl, {
        iconHtml: PixelIcons.itemHtml(e.item), name: e.item.name, color: fgColor(e.item),
        sub: escapeHtml(fgItemType(e.item).toLowerCase()),
        badge: cap ? `<span class="fg-pips">${pips}</span>` : '<span class="fg-tag">no slots</span>',
        selected: e.key === attrSel, onClick: () => pick(e.key), item: e.item
      });
    }

    const sel = entries.find(e => e.key === attrSel);
    const item = sel.item;
    const cap = IA.cap(item);
    const list = IA.slots(item);
    for (const i of [...attrLocks]) if (!list[i]) attrLocks.delete(i);
    const filled = list.filter(Boolean).length;
    const rarity = item.rarity || 'common';
    const head = fgHead(PixelIcons.itemHtml(item), item.name, fgColor(item), `${rarity.toUpperCase()} ${(item.slot || '').toUpperCase()}${item.itemLevel ? ` · ITEM LV. ${item.itemLevel}` : ''}`);
    const flash = attrFlash && attrFlash.key === attrSel && Date.now() - attrFlash.at < 1500 ? new Set(attrFlash.changed) : new Set();

    let slotsHtml = '';
    for (let i = 0; i < cap; i++) {
      const a = list[i];
      const isNew = flash.has(i) ? ' is-new' : '';
      if (i >= list.length) {
        slotsHtml += `<div class="at-slot is-closed"><span class="at-lock-gap"></span><span class="at-name">Closed slot</span><span class="at-hint">open with a Socketer</span></div>`;
      } else if (!a) {
        slotsHtml += `<div class="at-slot is-empty${isNew}"><span class="at-lock-gap"></span><span class="at-name">Empty slot</span><span class="at-hint">roll to fill</span></div>`;
      } else {
        const locked = attrLocks.has(i);
        const d = IA.ATTRS[a.k] || {};
        slotsHtml += `<div class="at-slot${locked ? ' is-locked' : ''}${isNew}">
          <button class="at-lock" data-i="${i}" title="${locked ? 'Unlock: this attribute will change on the next roll' : 'Lock: keep this attribute when rolling'}">${PixelIcons.html('lock')}</button>
          <span class="at-icon">${PixelIcons.html(d.icon || 'star')}</span>
          <span class="at-name">${escapeHtml(IA.label(a))}</span>
          <b class="at-val attr-${IA.tier(a)}">${IA.value(a)}</b></div>`;
      }
    }
    const capNote = `Slots by rarity: <span style="color:${IA.RARITY_COLOR.uncommon}">uncommon 1</span> · <span style="color:${IA.RARITY_COLOR.rare}">rare 2</span> · <span style="color:${IA.RARITY_COLOR.epic}">epic 3</span> · <span style="color:${IA.RARITY_COLOR.legendary}">legendary 4</span> · <span style="color:${IA.RARITY_COLOR.divine}">divine 5</span>`;
    const body = cap
      ? `${head}
        <div class="fg-section"><div class="fg-section-title">Attribute slots <span>${filled} filled · ${list.length}/${cap} open</span></div>
          <div class="at-slots">${slotsHtml}</div>
          <div class="fg-note">Lock an attribute to keep it. Each roll costs one Roller per locked attribute (at least one).</div></div>
        <div class="fg-section"><div class="fg-note">${capNote}</div></div>`
      : `${head}<div class="fg-section"><div class="fg-note is-bad">Common gear has no attribute slots.</div><div class="fg-note">${capNote}</div></div>`;

    const rollCost = Math.max(1, attrLocks.size);
    const unlockedFilled = list.filter((a, i) => a && !attrLocks.has(i)).length;
    const acts = [
      {
        action: 'socket', label: 'Open slot', mat: 'attr_socketer', need: 1,
        ok: cap > 0 && list.length < cap, why: list.length >= cap ? 'all open' : ''
      },
      {
        action: 'roll', label: 'Roll', mat: 'attr_roller', need: rollCost,
        ok: list.length > 0 && attrLocks.size < list.length, why: !list.length ? 'no open slot' : attrLocks.size >= list.length ? 'all locked' : ''
      },
      {
        action: 'reset', label: 'Reset values', mat: 'attr_reseter', need: 1,
        ok: unlockedFilled > 0, why: !unlockedFilled ? 'nothing to reset' : ''
      }
    ];
    const action = cap ? `<div class="at-actions">${acts.map(a => {
      const have = attrMatCount(a.mat);
      const can = a.ok && have >= a.need;
      return `<div class="at-act"><button class="fg-btn" data-act="${a.action}" ${can ? '' : 'disabled'}>${a.label}</button>
        <span class="at-cost${have < a.need ? ' is-short' : ''}">${PixelIcons.html(a.mat)} <b>×${a.need}</b> <small>have ${have}</small>${a.why ? ` <em>${a.why}</em>` : ''}</span></div>`;
    }).join('')}</div>${attrResult ? `<div class="fg-result ${attrResult.ok ? 'is-ok' : 'is-bad'}">${escapeHtml(attrResult.text)}</div>` : ''}`
      : `<button class="fg-btn" disabled>No attribute slots</button>`;
    fgDetail(detailEl, body, action);

    detailEl.querySelectorAll('.at-lock').forEach(btn => btn.addEventListener('click', () => {
      const i = Number(btn.dataset.i);
      if (attrLocks.has(i)) attrLocks.delete(i); else attrLocks.add(i);
      attrResult = null;
      renderAttrSmith();
    }));
    detailEl.querySelectorAll('[data-act]').forEach(btn => btn.addEventListener('click', () => {
      btn.disabled = true;
      socket.emit('item_attributes', {
        action: btn.dataset.act, target: sel.target, slot: sel.slot, itemIndex: sel.itemIndex, locks: [...attrLocks]
      });
    }));
  }

  socket.on('attr_result', (data) => {
    if (!data) return;
    attrResult = { ok: !!data.ok, text: data.message || (data.ok ? 'Done' : 'Failed') };
    if (data.ok) {
      // the bag may have shifted when a material stack ran out: follow the item
      if (data.target === 'inventory' && Number.isInteger(data.itemIndex) && data.itemIndex >= 0) attrSel = `inv:${data.itemIndex}`;
      attrFlash = { key: attrSel, changed: data.changed || [], at: Date.now() };
      try { window.soundEngine[data.action === 'socket' ? 'playAnvil' : 'playUpgradeSuccess'](); } catch (_) { }
    }
    // a success re-renders on the player_updated that follows
    if (!data.ok && attrModal && attrModal.style.display === 'flex') renderAttrSmith();
  });
  const btnCloseAttr = document.getElementById('btnCloseAttr');
  if (btnCloseAttr) btnCloseAttr.addEventListener('click', () => { attrModal.style.display = 'none'; });
  if (attrModal) attrModal.addEventListener('click', (e) => { if (e.target === attrModal) attrModal.style.display = 'none'; });

  // ================= HYPIXEL SKYBLOCK REFORGE ANVIL UI =================
  const SKYBLOCK_REFORGE_COSTS = {
    common: 50,
    uncommon: 100,
    rare: 150,
    epic: 350,
    legendary: 750,
    divine: 1500
  };

  function openReforgeModal() {
    renderReforgeItemsList();
    updateReforgeBench();
    reforgeModal.style.display = 'flex';
  }

  function renderReforgeItemsList() {
    if (!reforgeItemsList || !localPlayer) return;
    reforgeItemsList.innerHTML = '';

    let itemsToDisplay = [];
    if (reforgeTab === 'equipped') {
      const eq = localPlayer.equipment || {};
      for (const [slot, item] of Object.entries(eq)) {
        if (item) {
          itemsToDisplay.push({ target: 'equipped', slot, item });
        }
      }
    } else {
      const invItems = (localPlayer.inventory && localPlayer.inventory.items) || [];
      invItems.forEach((item, index) => {
        if (item.type === 'equipment') {
          itemsToDisplay.push({ target: 'inventory', itemIndex: index, item });
        }
      });
    }

    if (itemsToDisplay.length === 0) {
      reforgeItemsList.innerHTML = `<div style="color:var(--text-muted); font-size:12px; text-align:center; padding:30px 10px;">No equipment in this tab.</div>`;
      if (selectedReforgeTarget && selectedReforgeTarget.target === reforgeTab) {
        selectedReforgeTarget = null;
        updateReforgeBench();
      }
      return;
    }

    itemsToDisplay.forEach(entry => {
      const { item } = entry;
      const isSelected = selectedReforgeTarget &&
        ((entry.target === 'equipped' && selectedReforgeTarget.slot === entry.slot) ||
          (entry.target === 'inventory' && selectedReforgeTarget.itemIndex === entry.itemIndex));

      const refName = item.reforge || item.reforgeName;
      const displayName = item.baseName ? (refName ? `${refName} ${item.baseName}` : item.baseName) : item.name;
      const reforgeBadge = refName ? `[${refName}]` : 'Vanilla';

      const row = document.createElement('div');
      row.className = `reforge-list-item ${isSelected ? 'selected' : ''} rarity-${item.rarity || 'common'}`;
      row.innerHTML = `
        <div class="rf-item-left">
          <div class="rf-item-icon">${PixelIcons.itemHtml(item)}</div>
          <div class="rf-item-name">${displayName}</div>
        </div>
        <span class="rf-item-lvl" style="color: ${refName ? '#38bdf8' : 'var(--text-muted)'}; font-size: 11px;">${reforgeBadge}</span>
      `;

      row.addEventListener('click', () => {
        selectedReforgeTarget = entry;
        renderReforgeItemsList();
        updateReforgeBench();
        window.soundEngine.playTargetLock();
      });

      reforgeItemsList.appendChild(row);
    });

    if (selectedReforgeTarget) {
      if (selectedReforgeTarget.target === 'equipped' && localPlayer.equipment) {
        selectedReforgeTarget.item = localPlayer.equipment[selectedReforgeTarget.slot];
      } else if (selectedReforgeTarget.target === 'inventory' && localPlayer.inventory && localPlayer.inventory.items) {
        selectedReforgeTarget.item = localPlayer.inventory.items[selectedReforgeTarget.itemIndex];
      }
      updateReforgeBench();
    }
  }

  function updateReforgeBench() {
    if (!selectedReforgeTarget || !selectedReforgeTarget.item) {
      if (reforgeEmptyPrompt) reforgeEmptyPrompt.style.display = 'block';
      if (reforgeActiveView) reforgeActiveView.style.display = 'none';
      return;
    }

    const item = selectedReforgeTarget.item;
    if (reforgeEmptyPrompt) reforgeEmptyPrompt.style.display = 'none';
    if (reforgeActiveView) reforgeActiveView.style.display = 'flex';

    const rfResultIcon = document.getElementById('rfResultIcon');
    const rfReforgeTag = document.getElementById('rfReforgeTag');
    const rfRarityFooter = document.getElementById('rfRarityFooter');
    const sbLoreCard = document.getElementById('sbLoreCard');

    if (rfItemIcon) rfItemIcon.dataset.pxi = PixelIcons.item(item);
    if (rfResultIcon) rfResultIcon.dataset.pxi = PixelIcons.item(item);

    const refName = item.reforge || item.reforgeName;
    const displayName = item.baseName ? (refName ? `${refName} ${item.baseName}` : item.baseName) : item.name;
    const rarity = item.rarity || 'common';

    if (rfItemName) {
      rfItemName.textContent = displayName;
      const rarityColors = { common: '#fff', uncommon: '#4ade80', rare: '#38bdf8', epic: '#c084fc', legendary: '#f59e0b', divine: '#fff1a6' };
      rfItemName.style.color = rarityColors[rarity] || '#facc15';
    }

    if (sbLoreCard) {
      const rarityBorders = { common: '#4b5563', uncommon: '#16a34a', rare: '#0284c7', epic: '#7c3aed', legendary: '#d97706', divine: '#fde68a' };
      sbLoreCard.style.borderColor = rarityBorders[rarity] || '#7c3aed';
    }

    if (rfReforgeTag) {
      if (refName) {
        rfReforgeTag.textContent = `Reforged with [${refName}]`;
        rfReforgeTag.style.color = '#38bdf8';
      } else {
        rfReforgeTag.textContent = 'Unforged Item (Ready for Skyblock Reforge)';
        rfReforgeTag.style.color = 'var(--text-muted)';
      }
    }

    const slotName = (item.slot || 'gear').toUpperCase();
    if (rfRarityFooter) {
      rfRarityFooter.textContent = `${rarity.toUpperCase()} ${slotName}`;
      rfRarityFooter.className = `sb-lore-rarity-footer rarity-${rarity}`;
    }

    const cost = SKYBLOCK_REFORGE_COSTS[rarity] || 150;
    if (rfCostVal) rfCostVal.textContent = cost.toLocaleString();

    // Hypixel Skyblock Lore Card Stats Lines Rendering
    const rf = item.reforgeStats || {};
    let statLines = [];

    if (item.slot === 'weapon' || item.slot === 'gloves') {
      const baseDmg = item.baseBonusDmg !== undefined ? item.baseBonusDmg : (item.bonusDmg || 10);
      statLines.push(`
        <div class="sb-stat-line" style="color: #ef4444;">
          <span>Damage:</span>
          <div>
            <strong>+${baseDmg}</strong>
            ${rf.bonusDmg ? `<span class="sb-reforge-bonus" style="color: #38bdf8; margin-left: 6px;">(+${rf.bonusDmg})</span>` : ''}
          </div>
        </div>
      `);

      if (rf.strength) {
        statLines.push(`
          <div class="sb-stat-line" style="color: #f87171;">
            <span>Strength:</span>
            <div>
              <strong>+${rf.strength}</strong>
              <span class="sb-reforge-bonus" style="color: #38bdf8; margin-left: 6px;">(+${rf.strength})</span>
            </div>
          </div>
        `);
      }

      if (rf.critChance) {
        statLines.push(`
          <div class="sb-stat-line" style="color: #60a5fa;">
            <span>Critical Chance:</span>
            <div>
              <strong>+${rf.critChance}%</strong>
              <span class="sb-reforge-bonus" style="color: #38bdf8; margin-left: 6px;">(+${rf.critChance}%)</span>
            </div>
          </div>
        `);
      }

      if (rf.critDmg) {
        statLines.push(`
          <div class="sb-stat-line" style="color: #60a5fa;">
            <span>Critical Damage:</span>
            <div>
              <strong>+${rf.critDmg}%</strong>
              <span class="sb-reforge-bonus" style="color: #38bdf8; margin-left: 6px;">(+${rf.critDmg}%)</span>
            </div>
          </div>
        `);
      }

      if (rf.bonusAttackSpeed) {
        statLines.push(`
          <div class="sb-stat-line" style="color: #facc15;">
            <span>Bonus Attack Speed:</span>
            <div>
              <strong>+${Math.round(rf.bonusAttackSpeed * 100)}%</strong>
              <span class="sb-reforge-bonus" style="color: #38bdf8; margin-left: 6px;">(+${Math.round(rf.bonusAttackSpeed * 100)}%)</span>
            </div>
          </div>
        `);
      }
    } else {
      // Armor, Helmet, Boots, Ring
      if (item.baseBonusDef !== undefined || item.bonusDef || rf.bonusDef) {
        const baseDef = item.baseBonusDef !== undefined ? item.baseBonusDef : (item.bonusDef || 0);
        statLines.push(`
          <div class="sb-stat-line" style="color: #4ade80;">
            <span>Defense:</span>
            <div>
              <strong>+${baseDef}</strong>
              ${rf.bonusDef ? `<span class="sb-reforge-bonus" style="color: #38bdf8; margin-left: 6px;">(+${rf.bonusDef})</span>` : ''}
            </div>
          </div>
        `);
      }

      if (item.baseBonusHp !== undefined || item.bonusHp || rf.bonusHp) {
        const baseHp = item.baseBonusHp !== undefined ? item.baseBonusHp : (item.bonusHp || 0);
        statLines.push(`
          <div class="sb-stat-line" style="color: #ef4444;">
            <span>Health:</span>
            <div>
              <strong>+${baseHp} HP</strong>
              ${rf.bonusHp ? `<span class="sb-reforge-bonus" style="color: #38bdf8; margin-left: 6px;">(+${rf.bonusHp})</span>` : ''}
            </div>
          </div>
        `);
      }

      if (item.baseBonusMp !== undefined || item.bonusMp || rf.bonusMp) {
        const baseMp = item.baseBonusMp !== undefined ? item.baseBonusMp : (item.bonusMp || 0);
        statLines.push(`
          <div class="sb-stat-line" style="color: #00ffff;">
            <span>Intelligence (Mana):</span>
            <div>
              <strong>+${baseMp}</strong>
              ${rf.bonusMp ? `<span class="sb-reforge-bonus" style="color: #38bdf8; margin-left: 6px;">(+${rf.bonusMp})</span>` : ''}
            </div>
          </div>
        `);
      }

      if (item.baseBonusSpeed !== undefined || item.bonusSpeed || rf.bonusSpeed) {
        const baseSpd = item.baseBonusSpeed !== undefined ? item.baseBonusSpeed : (item.bonusSpeed || 0);
        statLines.push(`
          <div class="sb-stat-line" style="color: #ffffff;">
            <span>Speed:</span>
            <div>
              <strong>+${baseSpd.toFixed(1)}</strong>
              ${rf.bonusSpeed ? `<span class="sb-reforge-bonus" style="color: #38bdf8; margin-left: 6px;">(+${rf.bonusSpeed.toFixed(1)})</span>` : ''}
            </div>
          </div>
        `);
      }

      if (rf.critChance) {
        statLines.push(`
          <div class="sb-stat-line" style="color: #60a5fa;">
            <span>Critical Chance:</span>
            <div>
              <strong>+${rf.critChance}%</strong>
              <span class="sb-reforge-bonus" style="color: #38bdf8; margin-left: 6px;">(+${rf.critChance}%)</span>
            </div>
          </div>
        `);
      }

      if (rf.critDmg) {
        statLines.push(`
          <div class="sb-stat-line" style="color: #60a5fa;">
            <span>Critical Damage:</span>
            <div>
              <strong>+${rf.critDmg}%</strong>
              <span class="sb-reforge-bonus" style="color: #38bdf8; margin-left: 6px;">(+${rf.critDmg}%)</span>
            </div>
          </div>
        `);
      }
    }

    if (item.reforgeBonusDesc) {
      statLines.push(`
        <div class="sb-reforge-ability" style="margin-top: 8px; padding-top: 6px; border-top: 1px dashed rgba(255,255,255,0.15); color: #facc15; font-size: 11px;">
          <strong>Reforge Ability:</strong> ${item.reforgeBonusDesc}
        </div>
      `);
    } else {
      statLines.push(`
        <div class="sb-reforge-ability" style="margin-top: 8px; padding-top: 6px; border-top: 1px dashed rgba(255,255,255,0.15); color: #94a3b8; font-size: 11px; font-style: italic;">
          ⚡ Anvil Reforging applies permanent Skyblock stat modifiers.
        </div>
      `);
    }

    if (rfStatPreview) rfStatPreview.innerHTML = statLines.join('');

    if (btnHammerItem) {
      const hasEnoughGold = (localPlayer && localPlayer.gold !== undefined) ? localPlayer.gold >= cost : true;
      btnHammerItem.disabled = !hasEnoughGold;
      btnHammerItem.innerHTML = hasEnoughGold
        ? `🔨 REFORGE ITEM (${cost.toLocaleString()} Gold)`
        : `⚠️ NOT ENOUGH GOLD (${cost.toLocaleString()} Gold Required)`;
    }
  }

  // Reforge Tabs & Buttons
  if (tabReforgeEquipped) {
    tabReforgeEquipped.addEventListener('click', () => {
      reforgeTab = 'equipped';
      tabReforgeEquipped.classList.add('active');
      tabReforgeBag.classList.remove('active');
      renderReforgeItemsList();
    });
  }

  if (tabReforgeBag) {
    tabReforgeBag.addEventListener('click', () => {
      reforgeTab = 'bag';
      tabReforgeBag.classList.add('active');
      tabReforgeEquipped.classList.remove('active');
      renderReforgeItemsList();
    });
  }

  if (btnOpenReforge) btnOpenReforge.addEventListener('click', openReforgeModal);
  if (btnCloseReforge) btnCloseReforge.addEventListener('click', () => reforgeModal.style.display = 'none');

  if (btnHammerItem) {
    btnHammerItem.addEventListener('click', async () => {
      if (!selectedReforgeTarget || !selectedReforgeTarget.item) return;

      const ok = window.UXConfirm
        ? await window.UXConfirm({
          title: 'REFORGE ITEM',
          body: 'Spend gold to reroll this item? Gold is spent even if the new roll is worse.',
          confirmLabel: 'REFORGE'
        })
        : true;
      if (!ok) return;

      socket.emit('reforge_item', {
        target: selectedReforgeTarget.target,
        slot: selectedReforgeTarget.slot,
        itemIndex: selectedReforgeTarget.itemIndex
      });

      // Quick hammer clank feedback
      window.soundEngine.playAnvil();
    });
  }

  // Action Slots
  if (slotTownPortal) slotTownPortal.addEventListener('click', () => castOpenTownPortal());
  if (slotTarget) slotTarget.addEventListener('click', () => {
    if (!monsterLockTargetOn) {
      if (renderer && localPlayer) renderer.addFloatingText(localPlayer.x, localPlayer.y - 0.7, 'Target Lock Disabled (Settings)', '#94a3b8', 14);
      return;
    }
    cycleNextTarget();
  });
  if (slotAttack) slotAttack.addEventListener('click', () => useBasicAttack());
  if (slotSkill1) slotSkill1.addEventListener('click', () => useSkill('slot1'));
  if (slotSkill2) slotSkill2.addEventListener('click', () => useSkill('slot2'));
  if (slotSkill3) slotSkill3.addEventListener('click', () => useSkill('slot3'));
  if (slotDash) slotDash.addEventListener('click', () => useSkill('dash'));
  if (slotHealthPotion) {
    slotHealthPotion.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.shiftKey) drinkPotion('health');
      else openHudPotionPicker('health');
    });
    slotHealthPotion.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openHudPotionPicker('health');
    });
  }
  if (slotManaPotion) {
    slotManaPotion.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.shiftKey) drinkPotion('mana');
      else openHudPotionPicker('mana');
    });
    slotManaPotion.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openHudPotionPicker('mana');
    });
  }

  const btnSwapHp = document.getElementById('btnSwapHp');
  if (btnSwapHp) {
    btnSwapHp.addEventListener('click', (e) => {
      e.stopPropagation();
      openHudPotionPicker('health');
    });
  }
  const btnSwapMp = document.getElementById('btnSwapMp');
  if (btnSwapMp) {
    btnSwapMp.addEventListener('click', (e) => {
      e.stopPropagation();
      openHudPotionPicker('mana');
    });
  }

  // ================= CLASS SKILL TREE & LOADOUT CUSTOMIZER UI =================
  function openSkillTreeModal() {
    if (activeSkillsModalTab === 'loadout') {
      if (tabContentLoadout) tabContentLoadout.style.display = 'block';
      if (tabContentTalents) tabContentTalents.style.display = 'none';
      if (tabNavLoadout) tabNavLoadout.classList.add('active');
      if (tabNavTalents) tabNavTalents.classList.remove('active');
      if (spBannerWrapper) spBannerWrapper.style.display = 'none';
      renderCustomSkillLoadout();
    } else {
      if (tabContentLoadout) tabContentLoadout.style.display = 'none';
      if (tabContentTalents) tabContentTalents.style.display = 'block';
      if (tabNavLoadout) tabNavLoadout.classList.remove('active');
      if (tabNavTalents) tabNavTalents.classList.add('active');
      if (spBannerWrapper) spBannerWrapper.style.display = 'flex';
      renderSkillTree();
    }
    if (skillTreeModal) {
      skillTreeModal.style.display = 'flex';
      window.soundEngine.playLevelUp();
    }
  }

  function closeSkillTreeModal() {
    if (passiveView) passiveView.hideTip();
    if (skillTreeModal) {
      skillTreeModal.style.display = 'none';
    }
  }

  function toggleSkillTreeModal() {
    if (!skillTreeModal) return;
    if (skillTreeModal.style.display === 'flex') {
      closeSkillTreeModal();
    } else {
      openSkillTreeModal();
    }
  }

  if (tabNavLoadout) {
    tabNavLoadout.addEventListener('click', () => {
      activeSkillsModalTab = 'loadout';
      if (passiveView) passiveView.hideTip();
      tabNavLoadout.classList.add('active');
      if (tabNavTalents) tabNavTalents.classList.remove('active');
      if (tabContentLoadout) tabContentLoadout.style.display = 'block';
      if (tabContentTalents) tabContentTalents.style.display = 'none';
      if (spBannerWrapper) spBannerWrapper.style.display = 'none';
      renderCustomSkillLoadout();
      window.soundEngine.playSkillWhoosh();
    });
  }

  if (tabNavTalents) {
    tabNavTalents.addEventListener('click', () => {
      activeSkillsModalTab = 'talents';
      tabNavTalents.classList.add('active');
      if (tabNavLoadout) tabNavLoadout.classList.remove('active');
      if (tabContentLoadout) tabContentLoadout.style.display = 'none';
      if (tabContentTalents) tabContentTalents.style.display = 'block';
      if (spBannerWrapper) spBannerWrapper.style.display = 'flex';
      renderSkillTree();
      window.soundEngine.playSkillWhoosh();
    });
  }

  // The SP card the hero is transformed with, or null
  function transformedCard() {
    if (!localPlayer || !localPlayer.spTransformed) return null;
    const cardItem = localPlayer.equipment && localPlayer.equipment.sp;
    return cardItem ? spCardDef(cardItem.cardId) : null;
  }

  const SLOT_KEYS = { slot1: 'Q', slot2: 'E', slot3: 'R', dash: 'Shift' };

  // ---- Active skills: the 4 hotbar slots on top, then the class's skills as an unlock path
  // (one node per skill, in level order, linked by a rail that lights up as you level), and a
  // details panel for the picked skill with "equip to Q / E / R / Shift" buttons. Click a node to
  // inspect it, double-click (or drag it onto a slot) to equip it in the selected slot.
  let selectedSkillId = null;

  // Skills unlocked since the player last looked get a NEW tag until they are clicked
  function seenSkillsKey(cls) { return 'slop_seen_skills_' + cls; }
  function loadSeenSkills(cls, unlockedNow) {
    try {
      const raw = localStorage.getItem(seenSkillsKey(cls));
      if (raw) return new Set(JSON.parse(raw));
      const seeded = new Set(unlockedNow);           // first visit: nothing is "new"
      localStorage.setItem(seenSkillsKey(cls), JSON.stringify([...seeded]));
      return seeded;
    } catch (_) { return new Set(unlockedNow); }
  }
  function markSkillSeen(cls, id) {
    try {
      const seen = new Set(JSON.parse(localStorage.getItem(seenSkillsKey(cls)) || '[]'));
      seen.add(id);
      localStorage.setItem(seenSkillsKey(cls), JSON.stringify([...seen]));
    } catch (_) { }
  }

  function renderCustomSkillLoadout() {
    if (!localPlayer || !loadoutSlotsRow || !skillsCatalogGrid) return;

    const cls = localPlayer.characterClass || 'warrior';
    // Transformed: the spellbook lists the card's own arsenal instead of the class skills
    const spCard = transformedCard();
    const classSkills = spCard
      ? (spCard.arsenal || []).map(findSkillDef).filter(Boolean)
      : ((allSkillsCatalog && allSkillsCatalog[cls]) || []);
    const equipped = localPlayer.equippedSkills || {};

    if (stClassName) {
      stClassName.textContent = spCard ? `${spCard.name.toUpperCase()} SP SPELLBOOK` : `${cls.toUpperCase()} SKILLS`;
    }
    let sigInfo = document.getElementById('spSigInfo');
    if (!sigInfo && loadoutSlotsRow.parentNode) {
      sigInfo = document.createElement('div');
      sigInfo.id = 'spSigInfo';
      sigInfo.className = 'sp-skill-list sp-sig-info';
      loadoutSlotsRow.parentNode.insertBefore(sigInfo, loadoutSlotsRow.nextSibling);
    }
    if (sigInfo) {
      sigInfo.style.display = spCard ? '' : 'none';
      sigInfo.innerHTML = spCard ? spCardExtrasHtml(spCard) : '';
    }
    // card level: the card's extra skills unlock at card +5 / +10 / ...
    const spCardLvl = (localPlayer.equipment && localPlayer.equipment.sp && localPlayer.equipment.sp.upgradeLevel) || 0;

    const getSlotSkillId = (slotKey) => {
      const val = equipped[slotKey];
      if (typeof val === 'object' && val !== null) return val.skillId;
      return val || (slotKey === 'dash' ? (classSkills.find(s => s.isDash)?.id || 'blade_charge') : (classSkills[0]?.id || 'whirlwind'));
    };
    const SLOTS = [
      { key: 'slot1', label: 'Primary' },
      { key: 'slot2', label: 'Secondary' },
      { key: 'slot3', label: 'Ultimate' },
      { key: 'dash', label: 'Mobility' }
    ];
    const slotOf = (id) => (SLOTS.find(sl => getSlotSkillId(sl.key) === id) || {}).key || null;
    const level = localPlayer.level || 1;
    const reqOf = (s) => spCard ? ((spCard.unlocks && spCard.unlocks[s.id]) || 0) : (s.reqLevel || 1);
    const lockedOf = (s) => spCard ? reqOf(s) > spCardLvl : level < reqOf(s);
    const reqText = (s) => spCard ? (reqOf(s) ? `Card +${reqOf(s)}` : 'Base') : `Lv ${reqOf(s)}`;
    const fitsSlot = (s, slotKey) => !spCard || !!s.isDash === (slotKey === 'dash');
    const skills = [...classSkills].sort((a, b) => reqOf(a) - reqOf(b));
    if (!selectedSkillId || !skills.some(s => s.id === selectedSkillId)) selectedSkillId = getSlotSkillId(selectedLoadoutSlot);

    const unlocked = skills.filter(s => !lockedOf(s));
    const seen = loadSeenSkills(spCard ? spCard.id : cls, unlocked.map(s => s.id));
    const nextUp = skills.find(lockedOf) || null;

    const equipTo = (slotKey, skillId) => {
      const sk = findSkillDef(skillId);
      if (!sk || lockedOf(sk)) return;
      if (!fitsSlot(sk, slotKey)) {
        if (renderer) renderer.addFloatingText(localPlayer.x, localPlayer.y - 0.7, sk.isDash ? 'Movement skills go in [Shift]' : 'Only movement skills fit [Shift]', '#ef4444', 15);
        return;
      }
      if (!localPlayer.equippedSkills) localPlayer.equippedSkills = {};
      localPlayer.equippedSkills[slotKey] = skillId;
      socket.emit('customize_skill_slot', { slot: slotKey, skillId });
      window.soundEngine.playBladeCharge();
      selectedLoadoutSlot = slotKey;
      selectedSkillId = skillId;
      renderCustomSkillLoadout();
      setupClassSkillHUD(localPlayer.characterClass);
    };
    const lockIcon = () => (window.PixelIcons ? PixelIcons.html('lock', 'sk-lock') : '');

    // 1. Hotbar: four slots (also drop targets for dragged skills + miniature Support Gem socket pips)
    const gemsMap = (supportGemsCatalog && supportGemsCatalog.gems) || {};
    const maxSupSockets = (supportGemsCatalog && supportGemsCatalog.maxSockets) || 3;
    const getUnlockedCount = (slotKey) => {
      const raw = equipped.gemSockets && typeof equipped.gemSockets[slotKey] === 'number' ? equipped.gemSockets[slotKey] : 1;
      return Math.max(1, Math.min(maxSupSockets, raw));
    };
    const getLinkedGems = (slotKey) => {
      const n = getUnlockedCount(slotKey);
      const raw = (equipped.supportGems && Array.isArray(equipped.supportGems[slotKey])) ? equipped.supportGems[slotKey] : [];
      const out = [];
      for (let i = 0; i < n; i++) out.push((raw[i] && gemsMap[raw[i]]) ? raw[i] : null);
      return out;
    };
    const bagItems = (localPlayer.inventory && localPlayer.inventory.items) || [];
    const countBagItem = (id) => bagItems.reduce((sum, it) => sum + (it && it.id === id ? (it.count || 1) : 0), 0);

    loadoutSlotsRow.className = 'sk-hotbar';
    loadoutSlotsRow.innerHTML = '';
    SLOTS.forEach(sl => {
      const skill = findSkillDef(getSlotSkillId(sl.key));
      const unlockedCnt = getUnlockedCount(sl.key);
      const linked = getLinkedGems(sl.key);
      let pipsHtml = '<span class="sk-slot-pips">';
      for (let i = 0; i < maxSupSockets; i++) {
        if (i >= unlockedCnt) {
          pipsHtml += '<span class="sk-pip is-locked" title="Locked Support Socket"></span>';
        } else if (linked[i] && gemsMap[linked[i]]) {
          const g = gemsMap[linked[i]];
          pipsHtml += `<span class="sk-pip is-filled" style="background:${g.color};color:${g.color};" title="${escapeHtml(g.name)}"></span>`;
        } else {
          pipsHtml += '<span class="sk-pip" title="Empty Support Socket"></span>';
        }
      }
      pipsHtml += '</span>';

      const el = document.createElement('div');
      el.className = 'sk-slot' + (selectedLoadoutSlot === sl.key ? ' is-selected' : '');
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      el.innerHTML = `<span class="sk-key">${SLOT_KEYS[sl.key]}</span>
        <span class="sk-slot-icon">${SkillIcons.svg(skill ? skill.id : 'empty')}</span>
        <span class="sk-slot-text"><span class="sk-slot-name">${escapeHtml(skill ? skill.name : 'Empty')}</span><span class="sk-slot-label">${sl.label}</span>${pipsHtml}</span>`;
      const pick = () => {
        selectedLoadoutSlot = sl.key;
        if (activeSupportPicker && activeSupportPicker.slot !== sl.key) activeSupportPicker = null;
        if (skill) selectedSkillId = skill.id;
        renderCustomSkillLoadout();
        window.soundEngine.playTargetLock();
      };
      el.addEventListener('click', pick);
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      el.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; el.classList.add('drag-over'); });
      el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('drag-over'); });
      el.addEventListener('drop', (e) => {
        e.preventDefault();
        el.classList.remove('drag-over');
        const id = e.dataTransfer.getData('text/plain');
        if (id) equipTo(sl.key, id);
      });
      loadoutSlotsRow.appendChild(el);
    });

    // 1b. PoE 2-style Linked Support Gem Tray for the selected hotbar slot
    let sgTray = document.getElementById('supportGemTray');
    if (!sgTray && loadoutSlotsRow.parentNode) {
      sgTray = document.createElement('div');
      sgTray.id = 'supportGemTray';
      sgTray.className = 'sg-tray';
      const anchor = sigInfo || loadoutSlotsRow;
      anchor.parentNode.insertBefore(sgTray, anchor.nextSibling);
    }
    if (sgTray) {
      const selSlot = selectedLoadoutSlot || 'slot1';
      const selSlotSkill = findSkillDef(getSlotSkillId(selSlot));
      const unlockedCnt = getUnlockedCount(selSlot);
      const linked = getLinkedGems(selSlot);
      const lesserOrbId = (supportGemsCatalog && supportGemsCatalog.lesserOrbId) || 'lesser_jeweller_orb';
      const greaterOrbId = (supportGemsCatalog && supportGemsCatalog.greaterOrbId) || 'greater_jeweller_orb';
      const lesserCnt = countBagItem(lesserOrbId);
      const greaterCnt = countBagItem(greaterOrbId);
      const pxIcon = (name) => (window.PixelIcons ? PixelIcons.html(name) : '');

      const gemTipHtml = (g, footerNote) => {
        const pros = (g.pros || []).map(p => `<div class="tip-line"><span style="color:#4ade80;">+ ${escapeHtml(p)}</span></div>`).join('');
        const cons = (g.cons || []).map(c => `<div class="tip-line"><span style="color:#f87171;">- ${escapeHtml(c)}</span></div>`).join('');
        return `<div class="tip-head"><div class="tip-name" style="color:${g.color || '#c084fc'};">${escapeHtml(g.name)}</div><div class="tip-meta">Support Gem · ${escapeHtml((g.tier || 'rare').toUpperCase())}</div></div>${pros}${cons}<div class="tip-flavour">${escapeHtml(g.desc || '')}</div>${footerNote ? `<div class="tip-line" style="color:#facc15;font-size:11px;margin-top:4px;"><span>${escapeHtml(footerNote)}</span></div>` : ''}`;
      };

      // Map of every Support Gem currently linked anywhere in the build (for PoE 2 1-per-build rule)
      const usedElsewhere = {};
      SLOTS.forEach(s => {
        getLinkedGems(s.key).forEach(gid => { if (gid) usedElsewhere[gid] = s.key; });
      });

      sgTray.innerHTML = `
        <div class="sg-tray-top">
          <div class="sg-tray-title">
            <span class="sg-tray-key">${SLOT_KEYS[selSlot]}</span>
            <b>${escapeHtml(selSlotSkill ? selSlotSkill.name : 'Skill')}</b>
            <span class="sg-tray-sub">Support Gems (${linked.filter(Boolean).length}/${unlockedCnt})</span>
          </div>
          <div class="sg-orbs">
            <span class="sg-orb-chip" title="Lesser Jeweller's Orb — unlocks Socket 2">${pxIcon(lesserOrbId)} <b>${lesserCnt}</b></span>
            <span class="sg-orb-chip" title="Greater Jeweller's Orb — unlocks Socket 3">${pxIcon(greaterOrbId)} <b>${greaterCnt}</b></span>
          </div>
        </div>
        <div class="sg-links"></div>`;

      const linksRow = sgTray.querySelector('.sg-links');
      for (let i = 0; i < maxSupSockets; i++) {
        if (i > 0) {
          const bar = document.createElement('span');
          bar.className = 'sg-link-bar' + (i < unlockedCnt && linked[i - 1] && linked[i] ? ' is-lit' : '');
          linksRow.appendChild(bar);
        }
        const isLocked = i >= unlockedCnt;
        const gemId = !isLocked ? linked[i] : null;
        const gDef = gemId && gemsMap[gemId];
        const btn = document.createElement('button');
        btn.type = 'button';

        if (isLocked) {
          const isNextUnlock = (i === unlockedCnt);
          const needOrb = i === 1 ? lesserOrbId : greaterOrbId;
          const orbHave = i === 1 ? lesserCnt : greaterCnt;
          const orbLabel = i === 1 ? 'Lesser Orb' : 'Greater Orb';
          const canUnlock = isNextUnlock && orbHave > 0;
          btn.className = 'sg-socket is-locked' + (canUnlock ? ' can-unlock' : '');
          btn.disabled = !isNextUnlock;
          btn.innerHTML = `<span class="sg-sock-ico">${canUnlock ? pxIcon(needOrb) : lockIcon()}</span>
            <span class="sg-sock-meta"><span class="sg-sock-name">Socket ${i + 1}</span><span class="sg-sock-sub">${canUnlock ? `Unlock (${orbLabel})` : `Needs ${orbLabel}`}</span></span>`;
          if (window.GameTooltip && window.GameTooltip.html) {
            window.GameTooltip.html(btn, `<div class="tip-head"><div class="tip-name" style="color:${i === 1 ? '#38bdf8' : '#f59e0b'};">Locked Support Socket #${i + 1}</div></div><div class="tip-flavour">${isNextUnlock ? `Use 1x ${i === 1 ? "Lesser Jeweller's Orb (Olaf's Shop / Elites)" : "Greater Jeweller's Orb (Boss Drops)"} to unlock this socket.` : 'Unlock Socket 2 first.'}</div>`);
          }
          btn.addEventListener('click', () => {
            if (!isNextUnlock) return;
            socket.emit('unlock_skill_socket', { slot: selSlot });
            window.soundEngine.playLevelUp();
          });
        } else if (gDef) {
          btn.className = 'sg-socket is-filled';
          btn.style.setProperty('--sg-color', gDef.color || '#c084fc');
          btn.innerHTML = `<span class="sg-sock-ico">${pxIcon(gDef.id)}</span>
            <span class="sg-sock-meta"><span class="sg-sock-name" style="color:${gDef.color};">${escapeHtml(gDef.shortName || gDef.name)}</span><span class="sg-sock-sub">Click to unsocket</span></span>`;
          if (window.GameTooltip && window.GameTooltip.html) {
            window.GameTooltip.html(btn, gemTipHtml(gDef, 'Click to unsocket back to bag (free)'));
          }
          btn.addEventListener('click', () => {
            activeSupportPicker = null;
            if (window.GameTooltip && window.GameTooltip.hide) window.GameTooltip.hide();
            socket.emit('unsocket_support_gem', { slot: selSlot, socketIndex: i });
            window.soundEngine.playTargetLock();
          });
        } else {
          const isOpen = !!(activeSupportPicker && activeSupportPicker.slot === selSlot && activeSupportPicker.socketIndex === i);
          btn.className = 'sg-socket' + (isOpen ? ' is-active' : '');
          btn.innerHTML = `<span class="sg-sock-ico">+</span>
            <span class="sg-sock-meta"><span class="sg-sock-name">Socket ${i + 1}</span><span class="sg-sock-sub">Click to link gem</span></span>`;
          btn.addEventListener('click', () => {
            activeSupportPicker = isOpen ? null : { slot: selSlot, socketIndex: i };
            renderCustomSkillLoadout();
            window.soundEngine.playTargetLock();
          });
        }
        linksRow.appendChild(btn);
      }

      // Inline Support Gem Picker when an empty socket is clicked
      if (activeSupportPicker && activeSupportPicker.slot === selSlot && activeSupportPicker.socketIndex < unlockedCnt) {
        const ownedGems = bagItems.filter(it => it && it.type === 'support_gem' && gemsMap[it.gemId || it.id]);
        const picker = document.createElement('div');
        picker.className = 'sg-picker';
        picker.innerHTML = `<div class="sg-picker-head"><span>Pick a Support Gem from your bag for <b>[${SLOT_KEYS[selSlot]}] Socket ${activeSupportPicker.socketIndex + 1}</b> (1 unique gem per build)</span><button type="button" class="sg-picker-close">✕ Close</button></div><div class="sg-picker-grid"></div>`;
        picker.querySelector('.sg-picker-close').addEventListener('click', () => {
          activeSupportPicker = null;
          renderCustomSkillLoadout();
        });
        const grid = picker.querySelector('.sg-picker-grid');
        if (!ownedGems.length) {
          grid.innerHTML = `<div class="sg-pick-empty">No Support Gems in bag yet — buy starter gems at <b>Olaf's Shop</b> in Town or loot them from monsters &amp; bosses!</div>`;
        } else {
          ownedGems.forEach(it => {
            const gid = it.gemId || it.id;
            const g = gemsMap[gid];
            const usedIn = usedElsewhere[gid];
            const itemBtn = document.createElement('button');
            itemBtn.type = 'button';
            itemBtn.className = 'sg-pick-item';
            itemBtn.style.setProperty('--sg-color', g.color || '#c084fc');
            itemBtn.disabled = !!usedIn;
            itemBtn.innerHTML = `${pxIcon(g.id)}<span class="sg-pick-info"><span class="sg-pick-name" style="color:${g.color};">${escapeHtml(g.name)}${(it.count || 1) > 1 ? ` ×${it.count}` : ''}</span><span class="sg-pick-tag">${usedIn ? `Already linked on [${SLOT_KEYS[usedIn]}]` : escapeHtml((g.pros && g.pros[0]) || '')}</span></span>`;
            if (window.GameTooltip && window.GameTooltip.html) {
              window.GameTooltip.html(itemBtn, gemTipHtml(g, usedIn ? `Already linked to [${SLOT_KEYS[usedIn]}] (max 1 per build)` : 'Click to link to this socket'));
            }
            itemBtn.addEventListener('click', () => {
              const targetIdx = activeSupportPicker ? activeSupportPicker.socketIndex : 0;
              activeSupportPicker = null;
              if (window.GameTooltip && window.GameTooltip.hide) window.GameTooltip.hide();
              socket.emit('socket_support_gem', { slot: selSlot, socketIndex: targetIdx, gemId: gid });
              window.soundEngine.playBladeCharge();
            });
            grid.appendChild(itemBtn);
          });
        }
        sgTray.appendChild(picker);
      }
    }

    // 2. The unlock path
    skillsCatalogGrid.className = 'sk-board';
    const pct = skills.length ? Math.round((unlocked.length / skills.length) * 100) : 0;
    const nextText = nextUp
      ? (spCard ? `Next: <b>${escapeHtml(nextUp.name)}</b> at card +${reqOf(nextUp)}`
        : `Next: <b>${escapeHtml(nextUp.name)}</b> at Lv ${reqOf(nextUp)} <i>(${reqOf(nextUp) - level} to go)</i>`)
      : 'Every skill unlocked';
    skillsCatalogGrid.innerHTML = `
      <div class="sk-path-card">
        <div class="sk-path-head"><b>Skill Path</b><span>${unlocked.length} / ${skills.length} unlocked</span><span class="sk-next">${nextText}</span></div>
        <div class="sk-progress"><i style="width:${pct}%"></i></div>
        <div class="sk-path"></div>
        <div class="sk-hint">Click a skill to see it · double-click or drag it onto a slot to equip</div>
      </div>
      <div class="sk-detail"></div>`;
    const pathEl = skillsCatalogGrid.querySelector('.sk-path');
    skills.forEach((s) => {
      const locked = lockedOf(s);
      const inSlot = slotOf(s.id);
      const isNew = !locked && !seen.has(s.id);
      const node = document.createElement('div');
      node.className = ['sk-node',
        locked ? 'is-locked' : 'is-unlocked',
        s === nextUp ? 'is-next' : '',
        inSlot ? 'is-equipped' : '',
        isNew ? 'is-new' : '',
        s.id === selectedSkillId ? 'is-selected' : ''].filter(Boolean).join(' ');
      node.setAttribute('role', 'button');
      node.tabIndex = 0;
      node.title = s.name + (locked ? ` (${reqText(s)})` : '');
      node.innerHTML = `<span class="sk-rail${locked ? '' : ' is-lit'}"></span>
        <span class="sk-gem"><span class="sk-ico">${SkillIcons.svg(s.id)}</span>${locked ? lockIcon() : ''}
          ${inSlot ? `<span class="sk-node-key">${SLOT_KEYS[inSlot]}</span>` : ''}${isNew ? '<span class="sk-new">NEW</span>' : ''}</span>
        <span class="sk-req">${locked ? reqText(s) : escapeHtml(s.name)}</span>`;
      const inspect = () => {
        selectedSkillId = s.id;
        if (isNew) markSkillSeen(spCard ? spCard.id : cls, s.id);
        renderCustomSkillLoadout();
        window.soundEngine.playTargetLock();
      };
      node.addEventListener('click', inspect);
      node.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inspect(); } });
      if (!locked) {
        node.addEventListener('dblclick', () => equipTo(selectedLoadoutSlot, s.id));
        node.draggable = true;
        node.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/plain', s.id);
          e.dataTransfer.effectAllowed = 'move';
          node.classList.add('is-dragging');
          loadoutSlotsRow.classList.add('is-drop-target');
        });
        node.addEventListener('dragend', () => {
          node.classList.remove('is-dragging');
          loadoutSlotsRow.classList.remove('is-drop-target');
        });
      }
      pathEl.appendChild(node);
    });

    // 3. Details of the picked skill
    const det = skillsCatalogGrid.querySelector('.sk-detail');
    const sel = findSkillDef(selectedSkillId);
    if (det && sel) {
      const locked = lockedOf(sel);
      const inSlot = slotOf(sel.id);
      let status;
      if (!locked) status = `<span class="sk-ok">Unlocked</span>${inSlot ? ` · in [${SLOT_KEYS[inSlot]}]` : ''}`;
      else if (spCard) status = `<span class="sk-bad">Enhance the card to +${reqOf(sel)}</span>`;
      else status = `<span class="sk-bad">Unlocks at Lv ${reqOf(sel)}</span> · ${reqOf(sel) - level} level${reqOf(sel) - level === 1 ? '' : 's'} to go`;
      det.innerHTML = `
        <div class="sk-detail-head">
          <span class="sk-detail-icon${locked ? ' is-locked' : ''}">${SkillIcons.svg(sel.id)}</span>
          <div><div class="sk-detail-name">${escapeHtml(sel.name)}</div>
          <div class="sk-detail-type">${escapeHtml(sel.category || (spCard ? 'SP Skill' : 'Class Skill'))}</div></div>
        </div>
        <div class="sk-detail-status">${status}</div>
        <div class="sk-stats">
          <span><small>Cooldown</small><b>${sel.cooldown}s</b></span>
          <span><small>Mana</small><b>${manaCost(sel.mpCost)}</b></span>
          ${sel.damageMultiplier ? `<span><small>Damage</small><b>${Math.round(sel.damageMultiplier * 100)}%</b></span>` : ''}
        </div>
        <p class="sk-desc">${escapeHtml(sel.desc || '')}</p>
        <div class="sk-equip-label">Equip to</div>
        <div class="sk-equip">${SLOTS.map(sl => {
        const here = inSlot === sl.key;
        const ok = !locked && fitsSlot(sel, sl.key);
        return `<button type="button" class="sk-equip-btn${here ? ' is-here' : ''}" data-slot="${sl.key}" ${ok && !here ? '' : 'disabled'}>${SLOT_KEYS[sl.key]}</button>`;
      }).join('')}</div>`;
      det.querySelectorAll('.sk-equip-btn').forEach(b => b.addEventListener('click', () => equipTo(b.dataset.slot, sel.id)));
    }
  }

  // ---- Passive tree: one giant tree shared by every class (server/talents.ts), drawn by
  // public/js/passiveTree.js on a canvas. Points go in through allocate_passive_path (a whole
  // path at once), single nodes come back out through refund_passive.
  let passiveView = null;
  let passiveViewCls = null;

  function renderSkillTree() {
    if (!localPlayer || !skillTreeGrid || !passiveTreeData || !window.PassiveTreeView) return;

    const cls = localPlayer.characterClass || 'warrior';
    const skills = localPlayer.skills || {};
    const availablePoints = localPlayer.skillPoints || 0;
    let pointsSpent = 0;
    for (const rank of Object.values(skills)) pointsSpent += (rank || 0);

    if (stClassName) stClassName.textContent = `${cls.toUpperCase()} · PASSIVE TREE (${passiveTreeData.nodes.length} NODES)`;
    if (stAvailablePoints) stAvailablePoints.textContent = availablePoints;
    if (btnResetTalents) {
      const cost = Math.min(500, pointsSpent * 50);
      btnResetTalents.textContent = `🔄 Reset All Passives (${cost.toLocaleString()} Gold)`;
      btnResetTalents.disabled = pointsSpent === 0;
      btnResetTalents.style.opacity = pointsSpent === 0 ? '0.5' : '1';
    }

    if (!passiveView || !skillTreeGrid.contains(passiveView.el)) {
      skillTreeGrid.innerHTML = '';
      skillTreeGrid.classList.add('talent-poe');
      passiveView = PassiveTreeView.create(skillTreeGrid, {
        tree: passiveTreeData,
        refundCost: 25,
        getState: () => ({
          cls: localPlayer ? localPlayer.characterClass : '',
          skills: (localPlayer && localPlayer.skills) || {},
          points: (localPlayer && localPlayer.skillPoints) || 0
        }),
        // optimistic: the server answers with skill_tree_updated either way
        onAllocate: (ids) => {
          localPlayer.skillPoints = Math.max(0, (localPlayer.skillPoints || 0) - ids.length);
          localPlayer.skills = Object.assign({}, localPlayer.skills || {});
          ids.forEach(id => { localPlayer.skills[id] = 1; });
          socket.emit('allocate_passive_path', { ids });
          window.soundEngine.playLevelUp();
          renderSkillTree();
        },
        onRefund: (id) => {
          socket.emit('refund_passive', { id });
          window.soundEngine.playCoin();
        }
      });
    }
    if (passiveViewCls !== cls) {
      passiveViewCls = cls;
      passiveView.resetView();
    }
    passiveView.update();
  }

  if (btnOpenSkillTree) btnOpenSkillTree.addEventListener('click', toggleSkillTreeModal);
  if (btnCloseSkillTree) btnCloseSkillTree.addEventListener('click', closeSkillTreeModal);
  if (btnResetTalents) {
    btnResetTalents.addEventListener('click', () => {
      socket.emit('reset_skill_points');
      window.soundEngine.playCoin();
    });
  }

  // ---------------------------------------------------------------- admin cheat menu
  // Admins only. Every button sends the /command chat would, so the server's
  // admin checks still apply; the catalog just fills the dropdowns.
  const adminModal = document.getElementById('adminModal');
  const adminBody = document.getElementById('adminBody');
  const btnOpenAdmin = document.getElementById('btnOpenAdmin');
  let adminCatalog = null;
  const adminLog = [];
  const adminCmd = (text) => socket.emit('send_chat', text.trim());
  const requestAdminCatalog = () => socket.emit('admin_catalog');

  socket.on('admin_catalog', (cat) => {
    adminCatalog = cat && cat.isAdmin ? cat : null;
    if (btnOpenAdmin) btnOpenAdmin.style.display = adminCatalog ? '' : 'none';
    if (adminModal.style.display === 'flex') renderAdminPanel();
  });

  function pushAdminLog(text) {
    adminLog.unshift(text);
    adminLog.length = Math.min(adminLog.length, 30);
    const box = adminBody.querySelector('.admin-log');
    if (box) box.innerHTML = adminLog.map(t => `<div>${escapeHtml(t)}</div>`).join('');
  }

  function toggleAdminPanel() {
    if (adminModal.style.display === 'flex') {
      adminModal.style.display = 'none';
      return;
    }
    requestAdminCatalog();
    renderAdminPanel();
    adminModal.style.display = 'flex';
  }

  function renderAdminPanel() {
    const log = `<div class="admin-log">${adminLog.map(t => `<div>${escapeHtml(t)}</div>`).join('') || 'Results show up here.'}</div>`;
    if (!adminCatalog) {
      adminBody.innerHTML = `
        <div class="admin-section">
          <h3>ADMIN LOGIN</h3>
          <div class="admin-row"><label>Password</label><input id="admPass" class="input-field" type="password" autocomplete="off">
            <button class="btn-shop-action" data-act="op">Become Admin</button></div>
          <div class="admin-hint">Same as typing /op &lt;password&gt; in chat.</div>
        </div>${log}`;
      return;
    }
    const c = adminCatalog;
    const opt = (v, label, sel) => `<option value="${escapeHtml(v)}"${sel ? ' selected' : ''}>${escapeHtml(label)}</option>`;
    const prevTarget = (adminBody.querySelector('#admTarget') || {}).value || '';
    const players = c.players.map(p => opt(p.name, `${p.name} (Lv.${p.level}, ${p.zone})`, p.name === prevTarget)).join('');
    const itemsBySlot = {};
    for (const it of c.items) (itemsBySlot[it.slot] = itemsBySlot[it.slot] || []).push(it);
    const items = Object.entries(itemsBySlot).map(([slot, list]) =>
      `<optgroup label="${escapeHtml(slot)}">${list.map(it => opt(it.id, `${it.name} [${it.rarity || '-'}]`)).join('')}</optgroup>`).join('');
    const cards = c.cards.map(cd => opt(cd.id, `${cd.name} (${cd.cls}, T${cd.tier})`)).join('');
    const zones = c.zones.map(z => opt(z, z)).join('');
    const mobs = c.mobTypes.map(m => opt(m, m)).join('');
    adminBody.innerHTML = `
      <div class="admin-section">
        <div class="admin-row"><label>Target</label>
          <select id="admTarget" class="input-field">${opt('', '(myself)')}${players}</select>
          <button class="btn-shop-action" data-act="refresh">Refresh</button>
          <button class="btn-shop-action" data-act="who">Who</button></div>
        <div class="admin-hint">Heal, level, gold, EXP, items and player actions apply to the target.</div>
      </div>
      <div class="admin-grid">
        <div class="admin-section">
          <h3>CHARACTER</h3>
          <div class="admin-row">
            <button class="btn-shop-action${c.godMode ? ' on' : ''}" data-act="god">God Mode: ${c.godMode ? 'ON' : 'OFF'}</button>
            <button class="btn-shop-action" data-act="heal">Full Heal</button></div>
          <div class="admin-row"><label>Speed</label><input id="admSpeed" class="input-field" type="number" min="0.5" max="5" step="0.5" value="1"><button class="btn-shop-action" data-act="speed">Set</button></div>
          <div class="admin-row"><label>Level</label><input id="admLevel" class="input-field" type="number" min="1" max="150" value="${localPlayer ? localPlayer.level || 1 : 1}"><button class="btn-shop-action" data-act="level">Set</button></div>
          <div class="admin-row"><label>Job Level</label><input id="admJobLevel" class="input-field" type="number" min="1" max="60" value="10"><button class="btn-shop-action" data-act="joblevel">Set</button></div>
          <div class="admin-row"><label>Gold</label><input id="admGold" class="input-field" type="number" min="1" value="10000"><button class="btn-shop-action" data-act="gold">Add</button></div>
          <div class="admin-row"><label>EXP</label><input id="admExp" class="input-field" type="number" min="1" value="5000"><button class="btn-shop-action" data-act="exp">Add</button></div>
          <div class="admin-row"><label>Job EXP</label><input id="admJobExp" class="input-field" type="number" min="1" value="5000"><button class="btn-shop-action" data-act="jobexp">Add</button></div>
        </div>
        <div class="admin-section">
          <h3>ITEMS</h3>
          <div class="admin-row"><label>Search</label><input id="admItemFilter" class="input-field" type="text" placeholder="name or id"></div>
          <div class="admin-row"><label>Item</label><select id="admItem" class="input-field">${items}</select></div>
          <div class="admin-row"><label>Count</label><input id="admCount" class="input-field" type="number" min="1" max="999" value="1"><button class="btn-shop-action" data-act="give">Give</button></div>
          <div class="admin-row"><label>SP Card</label><select id="admCard" class="input-field">${cards}</select></div>
          <div class="admin-row"><label>Upgrade</label><input id="admCardLv" class="input-field" type="number" min="0" max="10" value="0"><button class="btn-shop-action" data-act="givesp">Give Card</button></div>
          <div class="admin-row"><button class="btn-shop-action danger" data-act="clearinv">Clear Inventory</button></div>
        </div>
        <div class="admin-section">
          <h3>WORLD</h3>
          <div class="admin-row"><label>Warp</label><select id="admZone" class="input-field">${zones}</select><button class="btn-shop-action" data-act="warp">Go</button></div>
          <div class="admin-row"><label>Go to X, Y</label><input id="admX" class="input-field" type="number" value="${localPlayer ? Math.round(localPlayer.x) : 0}"><input id="admY" class="input-field" type="number" value="${localPlayer ? Math.round(localPlayer.y) : 0}"><button class="btn-shop-action" data-act="goto">Go</button></div>
          <div class="admin-row"><label>Spawn</label><select id="admMob" class="input-field">${mobs}</select><input id="admMobCount" class="input-field" type="number" min="1" max="20" value="3"></div>
          <div class="admin-row"><label><input id="admBoss" type="checkbox"> Boss</label><button class="btn-shop-action" data-act="spawn">Spawn Here</button></div>
          <div class="admin-row"><label>Kill radius</label><input id="admRadius" class="input-field" type="number" min="1" max="100" value="15"><button class="btn-shop-action danger" data-act="killall">Kill All</button></div>
        </div>
        <div class="admin-section">
          <h3>PLAYERS &amp; SERVER</h3>
          <div class="admin-row"><button class="btn-shop-action" data-act="tp">Teleport to Target</button><button class="btn-shop-action" data-act="bring">Bring Target</button></div>
          <div class="admin-row"><label>Kick reason</label><input id="admKickReason" class="input-field" type="text" placeholder="optional"><button class="btn-shop-action danger" data-act="kick">Kick</button></div>
          <div class="admin-row"><label>Announce</label><input id="admAnnounce" class="input-field" type="text" maxlength="90"><button class="btn-shop-action" data-act="announce">Send</button></div>
          <div class="admin-row"><label>Account role</label><input id="admRoleUser" class="input-field" type="text" placeholder="username">
            <select id="admRoleKind" class="input-field">${opt('admin', 'admin')}${opt('player', 'player')}</select><button class="btn-shop-action" data-act="role">Set</button></div>
          <div class="admin-row"><button class="btn-shop-action" data-act="saveall">Save All Players</button></div>
        </div>
      </div>${log}`;
  }

  // keep typing in the menu from triggering game hotkeys (Escape still closes it)
  adminBody.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  adminBody.addEventListener('input', (e) => {
    if (e.target.id !== 'admItemFilter' || !adminCatalog) return;
    const q = e.target.value.trim().toLowerCase();
    const sel = adminBody.querySelector('#admItem');
    let first = null;
    for (const o of sel.querySelectorAll('option')) {
      const show = !q || o.value.includes(q) || o.textContent.toLowerCase().includes(q);
      o.hidden = !show;
      if (show && !first) first = o;
    }
    for (const g of sel.querySelectorAll('optgroup')) g.hidden = ![...g.children].some(o => !o.hidden);
    if (first) sel.value = first.value;
  });
  adminBody.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const v = (id) => String((adminBody.querySelector('#' + id) || {}).value || '').trim();
    const num = (id, d) => { const x = parseFloat(v(id)); return Number.isFinite(x) ? x : d; };
    const who = v('admTarget');
    const needTarget = (fn) => () => (who ? fn() : pushAdminLog('⚠️ Pick a target player first.'));
    const acts = {
      op: () => adminCmd(`/op ${v('admPass')}`),
      refresh: requestAdminCatalog,
      who: () => adminCmd('/who'),
      god: () => { adminCmd('/god'); setTimeout(requestAdminCatalog, 250); },
      heal: () => adminCmd(`/heal ${who}`),
      speed: () => adminCmd(`/speed ${num('admSpeed', 1)}`),
      level: () => adminCmd(`/setlevel ${Math.round(num('admLevel', 1))} ${who}`),
      joblevel: () => adminCmd(`/setjoblevel ${Math.round(num('admJobLevel', 1))} ${who}`),
      gold: () => adminCmd(`/addgold ${Math.round(num('admGold', 0))} ${who}`),
      exp: () => adminCmd(`/addexp ${Math.round(num('admExp', 0))} ${who}`),
      jobexp: () => adminCmd(`/addjobexp ${Math.round(num('admJobExp', 0))} ${who}`),
      give: () => adminCmd(`/give ${v('admItem')} ${Math.max(1, Math.round(num('admCount', 1)))} ${who}`),
      givesp: () => adminCmd(`/givesp ${v('admCard')} ${Math.round(num('admCardLv', 0))} ${who}`),
      clearinv: () => { if (confirm(`Clear the whole inventory of ${who || 'yourself'}?`)) adminCmd(`/clearinv ${who}`); },
      warp: () => adminCmd(`/warp ${v('admZone')}`),
      goto: () => adminCmd(`/goto ${num('admX', 0)} ${num('admY', 0)}`),
      spawn: () => adminCmd(`/spawn ${v('admMob')} ${Math.round(num('admMobCount', 1))}${adminBody.querySelector('#admBoss').checked ? ' boss' : ''}`),
      killall: () => adminCmd(`/killall ${Math.round(num('admRadius', 15))}`),
      tp: needTarget(() => adminCmd(`/tp ${who}`)),
      bring: needTarget(() => adminCmd(`/bring ${who}`)),
      kick: needTarget(() => { if (confirm(`Kick ${who}?`)) adminCmd(`/kick ${who} ${v('admKickReason')}`); }),
      announce: () => { if (v('admAnnounce')) adminCmd(`/announce ${v('admAnnounce')}`); },
      role: () => { if (v('admRoleUser')) adminCmd(`/role ${v('admRoleUser')} ${v('admRoleKind')}`); },
      saveall: () => adminCmd('/saveall')
    };
    if (acts[b.dataset.act]) acts[b.dataset.act]();
  });
  if (btnOpenAdmin) btnOpenAdmin.addEventListener('click', toggleAdminPanel);
  document.getElementById('btnCloseAdmin').addEventListener('click', () => { adminModal.style.display = 'none'; });

  function toggleModal(modal) {
    if (modal.style.display === 'flex') {
      modal.style.display = 'none';
    } else {
      if (modal === statsModal && localPlayer) renderStatsPanel(localPlayer);
      modal.style.display = 'flex';
    }
  }

  // One entry point for the hub rails: switch wings without closing everything first.
  window.GameUI = {
    openModal(id) {
      const modals = {
        statsModal, inventoryModal, skillTreeModal, effectsModal, attrModal,
        enchanterModal, reforgeModal, partyModal,
        craftingModal: document.getElementById('craftingModal')
      };
      const modal = modals[id];
      if (!modal) return;
      document.querySelectorAll('.modal-overlay').forEach((el) => {
        if (el === modal || el.id === 'joinModal' || el.id === 'confirmModal') return;
        el.style.display = 'none';
      });
      if (id === 'statsModal' && localPlayer) renderStatsPanel(localPlayer);
      else if (id === 'inventoryModal') renderInventoryGrid();
      else if (id === 'skillTreeModal') openSkillTreeModal();
      else if (id === 'effectsModal') openEffects();
      else if (id === 'attrModal') openAttrSmith();
      else if (id === 'enchanterModal') openEnchanter();
      else if (id === 'reforgeModal') openReforgeModal();
      else if (id === 'partyModal') openPartyPanel();
      else if (id === 'craftingModal' && window.Crafting) { window.Crafting.open(); return; }
      modal.style.display = 'flex';
    }
  };

  document.getElementById('btnOpenStats').addEventListener('click', () => toggleModal(statsModal));
  document.getElementById('btnCloseStats').addEventListener('click', () => statsModal.style.display = 'none');

  document.getElementById('btnOpenInventory').addEventListener('click', () => {
    renderInventoryGrid();
    toggleModal(inventoryModal);
  });
  document.getElementById('btnCloseInventory').addEventListener('click', () => inventoryModal.style.display = 'none');

  document.getElementById('btnOpenHelp').addEventListener('click', () => toggleModal(helpModal));
  const btnOpenCrafting = document.getElementById('btnOpenCrafting');
  if (btnOpenCrafting) btnOpenCrafting.addEventListener('click', () => window.Crafting && window.Crafting.toggle());
  document.getElementById('btnCloseHelp').addEventListener('click', () => helpModal.style.display = 'none');

  // ---------------------------------------------------------------- Effects dialog (trails)
  // Pick a trail that follows your hero. It is saved in this browser, sent to the server (so other
  // players see it too) and each card previews the real effect on a little walking hero.
  const effectsModal = document.getElementById('effectsModal');
  const effectsGrid = document.getElementById('effectsTrailGrid');
  const myEffects = { trail: null };
  try {
    const saved = JSON.parse(localStorage.getItem('slop_effects') || '{}');
    if (saved && window.TrailFx && window.TrailFx.KINDS[saved.trail]) myEffects.trail = saved.trail;
  } catch (_) { /* storage can be blocked */ }
  window.slopLocalTrail = myEffects.trail;      // the renderer shows your own trail straight from this
  function sendEffects() { window.slopLocalTrail = myEffects.trail; socket.emit('set_effects', { trail: myEffects.trail }); }
  let effectsRaf = 0, effectsPreviews = [];

  function renderEffectsDialog() {
    if (!effectsGrid || !window.TrailFx) return;
    effectsGrid.innerHTML = '';
    effectsPreviews = [];
    const entries = [{ id: null, name: 'No Trail', desc: 'Keep it clean: nothing follows you.' }]
      .concat(window.TrailFx.ORDER.map(id => ({ id, name: window.TrailFx.KINDS[id].name, desc: window.TrailFx.KINDS[id].desc })));
    for (const e of entries) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'effect-card' + (myEffects.trail === e.id ? ' is-selected' : '');
      card.innerHTML = '<canvas width="200" height="64"></canvas><span class="effect-name"></span><span class="effect-desc"></span><span class="effect-state"></span>';
      card.querySelector('.effect-name').textContent = e.name;
      card.querySelector('.effect-desc').textContent = e.desc;
      card.querySelector('.effect-state').textContent = myEffects.trail === e.id ? 'Equipped' : '';
      card.addEventListener('click', () => {
        myEffects.trail = e.id;
        try { localStorage.setItem('slop_effects', JSON.stringify(myEffects)); } catch (_) { /* ignore */ }
        sendEffects();
        if (window.soundEngine && window.soundEngine.playCoin) window.soundEngine.playCoin();
        renderEffectsDialog();
      });
      effectsGrid.appendChild(card);
      effectsPreviews.push({ id: e.id, canvas: card.querySelector('canvas'), list: [], st: { acc: 0, dx: 1, dy: 0 }, t: Math.random() * 3, last: 0 });
    }
  }

  // each card: a little hero paces left and right and sheds the trail
  function effectsPreviewFrame(now) {
    if (!effectsModal || effectsModal.style.display === 'none') { effectsRaf = 0; return; }
    const TF = window.TrailFx, time = now / 1000;
    for (const pv of effectsPreviews) {
      const dt = Math.min(0.05, pv.last ? (now - pv.last) / 1000 : 0.016);
      const clone = pv.id && TF.KINDS[pv.id] && TF.KINDS[pv.id].special === 'afterimage';
      pv.last = now;
      pv.t += dt;
      const ph = (pv.t * 0.55) % 2, hx = ph < 1 ? ph : 2 - ph;                // ping-pong 0..1
      const worldX = 0.2 + hx * 3.3, dir = ph < 1 ? 1 : -1;
      pv.st.dx = dir; pv.st.dy = 0;
      if (pv.id) TF.shed(pv.id, pv.st, worldX, 0, Math.abs(dir) * dt * 0.55 * 3.3, pv.list, 140);
      TF.step(pv.list, dt);
      const g = pv.canvas.getContext('2d');
      g.clearRect(0, 0, 200, 64);
      g.fillStyle = 'rgba(255,255,255,0.05)';
      g.fillRect(0, 50, 200, 2);                                             // the ground line
      const project = (x, y, z) => ({ x: 22 + x * 46, y: 49 - z * 36 });
      if (pv.id) TF.draw(g, pv.list, project, 1.1, time);
      const hx0 = Math.round(22 + worldX * 46);
      if (clone) {                                                           // silhouettes of the hero where it has been
        pv.hist = pv.hist || [];
        if (!pv.hist.length || now - pv.hist[0].t > 85) pv.hist.unshift({ x: hx0, t: now, f: Math.floor(pv.t * 8) % 2 });
        pv.hist = pv.hist.filter(h => now - h.t < 700);
        for (let k = pv.hist.length - 1; k >= 0; k--) {
          const h = pv.hist[k], a = 1 - (now - h.t) / 700;
          g.globalAlpha = a * 0.6; g.fillStyle = '#2a0f58';
          g.fillRect(h.x - 3, 36, 6, 11); g.fillRect(h.x - 2, 30, 5, 5);
          g.globalAlpha = a * a * 0.5; g.fillStyle = '#a855f7';
          g.fillRect(h.x - 3, 36, 1, 11); g.fillRect(h.x - 2, 30, 1, 5);
        }
        g.globalAlpha = 1;
      }
      g.fillStyle = '#7c8db5'; g.fillRect(hx0 - 3, 36, 6, 11);                // body
      g.fillStyle = '#f1c9a5'; g.fillRect(hx0 - 2, 30, 5, 5);                 // head
      g.fillStyle = '#334155'; g.fillRect(hx0 - 3 + (Math.floor(pv.t * 8) % 2) * 2, 47, 2, 3); g.fillRect(hx0 + 1 - (Math.floor(pv.t * 8) % 2) * 2, 47, 2, 3); // feet
    }
    effectsRaf = requestAnimationFrame(effectsPreviewFrame);
  }
  // Customize: tabs down the left side (Wings - the SP wing wardrobe, Trails - the effects above)
  let customizeTab = 'wings';
  try { const t = localStorage.getItem('slop_customize_tab'); if (t === 'wings' || t === 'trails') customizeTab = t; } catch (_) { /* ignore */ }
  function showCustomizeTab(tab) {
    customizeTab = tab;
    try { localStorage.setItem('slop_customize_tab', tab); } catch (_) { /* ignore */ }
    if (!effectsModal) return;
    effectsModal.querySelectorAll('.cz-tab').forEach(b => b.classList.toggle('active', b.dataset.cz === tab));
    effectsModal.querySelectorAll('.cz-pane').forEach(p => { p.style.display = p.dataset.cz === tab ? '' : 'none'; });
    if (tab === 'trails') {
      renderEffectsDialog();
      if (!effectsRaf && effectsModal.style.display === 'flex') effectsRaf = requestAnimationFrame(effectsPreviewFrame);
    } else {
      // the trail previews only animate while their tab is showing
      if (effectsRaf) { cancelAnimationFrame(effectsRaf); effectsRaf = 0; }
      if (window.WingWardrobe) window.WingWardrobe.render();
    }
  }
  if (effectsModal) effectsModal.querySelectorAll('.cz-tab').forEach(b => b.addEventListener('click', () => {
    showCustomizeTab(b.dataset.cz);
    if (window.soundEngine && window.soundEngine.playCoin) window.soundEngine.playCoin();
  }));
  function openEffects(tab) {
    if (!effectsModal) return;
    effectsModal.style.display = 'flex';
    showCustomizeTab(tab || customizeTab);
  }
  function closeEffects() {
    if (effectsModal) effectsModal.style.display = 'none';
    if (effectsRaf) { cancelAnimationFrame(effectsRaf); effectsRaf = 0; }
  }
  window.openCustomize = openEffects;
  const btnOpenEffects = document.getElementById('btnOpenEffects');
  if (btnOpenEffects) btnOpenEffects.addEventListener('click', () => (effectsModal.style.display === 'flex' ? closeEffects() : openEffects()));
  const btnCloseEffects = document.getElementById('btnCloseEffects');
  if (btnCloseEffects) btnCloseEffects.addEventListener('click', closeEffects);

  // Quick Menu Bundle Toggle (Bottom-Right on smaller screens)
  const btnQuickMenuBundle = document.getElementById('btnQuickMenuBundle');
  const quickMenuContainer = document.getElementById('quickMenuContainer');
  if (btnQuickMenuBundle && quickMenuContainer) {
    btnQuickMenuBundle.addEventListener('click', (e) => {
      e.stopPropagation();
      quickMenuContainer.classList.toggle('is-open');
    });

    // Automatically close bundled popover when any menu button inside is clicked
    quickMenuContainer.querySelectorAll('.quick-menu-group .menu-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        quickMenuContainer.classList.remove('is-open');
      });
    });

    // Close popover when clicking anywhere outside
    document.addEventListener('click', (e) => {
      if (!quickMenuContainer.contains(e.target)) {
        quickMenuContainer.classList.remove('is-open');
      }
    });
  }

  [statsModal, inventoryModal, helpModal, shopModal, reforgeModal, skillTreeModal, personalChestModal].forEach(modal => {
    if (!modal) return;
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.style.display = 'none';
    });
  });

  // 📱 Mobile Contextual Interaction Logic
  let mobileContextualAction = null;

  // Portals are used on purpose: standing near one shows a button (click or F)
  const PORTAL_USE_RANGE = 2.5;   // matches server/gameServer.js
  const portalPrompt = document.getElementById('portalPrompt');
  const portalPromptText = document.getElementById('portalPromptText');
  function nearbyPortal() {
    if (!localPlayer || localPlayer.isDead || !gameState.map) return null;
    let best = null, bestD = Infinity;
    for (const o of gameState.map.obstacles || []) {
      const isFountain = (localPlayer.zone === 'town' && (o.id === 'fountain_center' || o.type === 'fountain'));
      if (!isFountain && o.type !== 'player_portal' && o.type !== 'field_portal' && o.type !== 'dungeon_boss_portal' && o.id !== 'portal_dungeon' && o.id !== 'portal_rift') continue;
      const limit = isFountain ? (PORTAL_USE_RANGE + 1.1) : PORTAL_USE_RANGE;
      const d = Math.hypot(o.x - localPlayer.x, o.y - localPlayer.y);
      if (d < limit && d < bestD) { bestD = d; best = o; }
    }
    return best;
  }
  function portalLabel(o) {
    if (o.type === 'player_portal') return o.isToTown ? 'Enter Town Portal' : (o.label || 'Return Through Portal');
    if (o.id === 'fountain_center' || o.type === 'fountain') return 'Crystal Waypoint (Field Zones)';
    if (o.type === 'dungeon_boss_portal') return o.isReturn ? 'Return to Dungeon' : 'Enter Boss Chamber';
    if (o.id === 'portal_dungeon') return 'Enter the Abyssal Dungeon';
    if (o.id === 'portal_rift') return 'Enter the Eternal Rift';
    const text = (o.label || o.name || 'Portal').replace(/^.*?→\s*/, '').replace(/^Back to\s*/i, '');
    return `Travel to ${text}`;
  }
  function usePortal() {
    if (nearbyPortal()) socket.emit('use_portal');
  }
  // Fork doors use the same prompt language as portals: one floating action that
  // says what is in front of you and how to take it.
  const DOOR_LABELS = {
    treasure: 'Treasure', shrine: 'Cursed shrine', spring: 'Healing spring',
    miniboss: 'Miniboss', elite: 'Elite gauntlet', ward: 'Hold the ward',
    dark: 'Lights out', fight: 'Monsters'
  };
  function nearbyChoiceDoor() {
    if (!localPlayer || localPlayer.isDead || !gameState.map) return null;
    for (const o of gameState.map.obstacles || []) {
      if (o.type !== 'dungeon_door' || !o.choice || o.sealed) continue;
      if (Math.hypot(o.x - localPlayer.x, o.y - localPlayer.y) <= 2.4) return o;
      if ((o.tiles || []).some(([x, y]) => Math.hypot(localPlayer.x - (x + 0.5), localPlayer.y - (y + 0.5)) <= 2.1)) return o;
    }
    return null;
  }
  const portalPromptKey = portalPrompt ? portalPrompt.querySelector('.portal-prompt-key') : null;
  function updatePortalPrompt() {
    if (!portalPrompt) return;
    const portal = nearbyPortal();
    const door = portal ? null : nearbyChoiceDoor();
    if (!portal && !door) {
      if (portalPrompt.style.display !== 'none') portalPrompt.style.display = 'none';
      return;
    }
    const mode = portal ? 'portal' : 'door';
    const label = portal ? portalLabel(portal) : `Choose: ${DOOR_LABELS[door.icon] || 'Path'}`;
    if (portalPrompt.dataset.mode !== mode) portalPrompt.dataset.mode = mode;
    setText(portalPromptText, label);
    if (portalPromptKey) setText(portalPromptKey, mode === 'portal' ? 'F' : 'WALK');
    if (portalPrompt.style.display !== 'inline-flex') portalPrompt.style.display = 'inline-flex';
  }
  if (portalPrompt) portalPrompt.addEventListener('click', (e) => {
    e.stopPropagation();
    if (portalPrompt.dataset.mode === 'door') {
      // Touch players get a tappable cue: tapping walks the hero into the doorway,
      // which is what triggers the choice on the server.
      const door = nearbyChoiceDoor();
      if (door) socket.emit('player_input', { type: 'click_move', x: door.x, y: door.y });
      return;
    }
    usePortal();
  });

  let _cachedTownObsRef = null;
  let _cachedTownNpcs = null;
  function getTownNpcs(townObstacles) {
    if (_cachedTownObsRef === townObstacles && _cachedTownNpcs) return _cachedTownNpcs;
    _cachedTownObsRef = townObstacles;
    let merchant = null, brom = null, valka = null, dungeonPortal = null, personalChest = null, james = null, jerry = null;
    for (let i = 0; i < townObstacles.length; i++) {
      const o = townObstacles[i];
      if (o.id === 'npc_merchant') merchant = o;
      else if (o.id === 'npc_blacksmith') brom = o;
      else if (o.id === 'npc_enchanter') valka = o;
      else if (o.id === 'portal_dungeon') dungeonPortal = o;
      else if (o.id === 'npc_treasurer' || o.type === 'treasurer') personalChest = o;
      else if (o.id === 'npc_james') james = o;
      else if (o.id === 'npc_jerry') jerry = o;
    }
    _cachedTownNpcs = {
      merchant: merchant || { x: 26.5, y: 13.75 },
      brom: brom || { x: 14.1, y: 24.5 },
      valka: valka || { x: 26.25, y: 24.75 },
      dungeonPortal: dungeonPortal || { x: 37.2, y: 20.5 },
      personalChest, james, jerry
    };
    return _cachedTownNpcs;
  }

  function updateMobileContextualInteract() {
    if (!mobileBtnInteract || !localPlayer) return;

    let targetInteract = null;

    if (localPlayer.zone === 'town') {
      const townObstacles = (gameState.map && gameState.map.obstacles) || [];
      const npcs = getTownNpcs(townObstacles);
      const px = localPlayer.x, py = localPlayer.y;

      const distOlaf = Math.hypot(npcs.merchant.x - px, npcs.merchant.y - py);
      const distBrom = Math.hypot(npcs.brom.x - px, npcs.brom.y - py);
      const distValka = Math.hypot(npcs.valka.x - px, npcs.valka.y - py);
      const distDungeon = Math.hypot(npcs.dungeonPortal.x - px, npcs.dungeonPortal.y - py);
      const distFrost = Math.hypot(16.5 - px, 16.5 - py);

      const distChest = npcs.personalChest ? Math.hypot(npcs.personalChest.x - px, npcs.personalChest.y - py) : Infinity;
      const distJames = npcs.james ? Math.hypot(npcs.james.x - px, npcs.james.y - py) : Infinity;
      const distJerry = npcs.jerry ? Math.hypot(npcs.jerry.x - px, npcs.jerry.y - py) : Infinity;
      const inBld = (id) => {
        const b = townObstacles.find(o => o.id === id);
        return !!(b && b.rooms && b.rooms.some(r => px > r.x0 && px < r.x1 && py > r.y0 && py < r.y1));
      };
      const fountainObs = townObstacles.find(o => o.id === 'fountain_center' || o.type === 'fountain') || { x: 20, y: 20 };
      const distFountain = Math.hypot(fountainObs.x - px, fountainObs.y - py);
      if (distFountain <= 3.6) {
        targetInteract = {
          icon: 'gem',
          label: 'WAYPOINT',
          action: () => socket.emit('open_field_waypoints')
        };
      } else if (distJerry <= 3 && inBld('building_attributes')) {
        targetInteract = {
          icon: 'attr_roller',
          label: 'ATTRIBUTES',
          action: () => openAttrSmith()
        };
      } else if (distJames <= 3.5) {
        targetInteract = {
          icon: 'essence',
          label: 'FORGE',
          action: () => window.RiftUI.openForge()
        };
      } else if (distChest <= 2.8 && inBld('town_treasury')) {
        targetInteract = {
          icon: 'chest',
          label: 'STORAGE',
          action: () => openPersonalChestModal()
        };
      } else if (distOlaf <= 3.5 && inBld('building_general')) {
        targetInteract = {
          icon: 'coin',
          label: 'SHOP',
          action: () => openShopModal()
        };
      } else if (distBrom <= 3.5 && inBld('building_smithy')) {
        targetInteract = {
          icon: 'hammer',
          label: 'REFORGE',
          action: () => openReforgeModal()
        };
      } else if (distValka <= 3.5 && inBld('building_enchanter')) {
        targetInteract = {
          icon: 'anvil',
          label: 'ENHANCE',
          action: () => openEnchanter()
        };
      } else if (distDungeon <= 3.0) {
        targetInteract = {
          icon: 'whirl',
          label: 'DUNGEON',
          action: () => openDungeonPortalModal()
        };
      } else if (distFrost <= 2.5) {
        targetInteract = {
          icon: 'snow',
          label: 'PEAKS',
          action: () => socket.emit('player_input', { type: 'click_move', x: 16.5, y: 16.5 })
        };
      }
    } else if (localPlayer.zone === 'dungeon') {
      const bossPortal = ((gameState.map && gameState.map.obstacles) || []).find(o =>
        o.type === 'dungeon_boss_portal' && Math.hypot(o.x - localPlayer.x, o.y - localPlayer.y) <= PORTAL_USE_RANGE);
      const shrine = window.DungeonFeatures && window.DungeonFeatures.nearShrine(gameState, localPlayer);
      if (window.DungeonFeatures) window.DungeonFeatures.noteHeroPosition(gameState, localPlayer);
      if (bossPortal) {
        targetInteract = {
          icon: 'door',
          label: bossPortal.isReturn ? 'RETURN' : 'BOSS',
          action: () => socket.emit('use_portal')
        };
      } else if (shrine) {
        targetInteract = { icon: 'chalice', label: 'SHRINE', action: () => window.DungeonFeatures.openShrine(shrine) };
      } else if (gameState.chests) {
        for (const chest of gameState.chests) {
          if (!chest.opened && Math.hypot(chest.x - localPlayer.x, chest.y - localPlayer.y) <= 2.2) {
            targetInteract = {
              icon: 'chest',
              label: 'OPEN',
              action: () => socket.emit('open_chest', { chestId: chest.id })
            };
            break;
          }
        }
      }
    } else {
      const obsList = (gameState.map && gameState.map.obstacles) || [];
      const fieldPortal = obsList.find(o =>
        o.type === 'field_portal' && Math.hypot(o.x - localPlayer.x, o.y - localPlayer.y) <= 2.5);
      const fieldFeature = obsList.find(o =>
        ((o.type === 'field_chest' && !o.opened) || (o.type === 'field_shrine' && !o.used)) &&
        Math.hypot(o.x - localPlayer.x, o.y - localPlayer.y) <= 2.6);
      if (fieldPortal) {
        targetInteract = {
          icon: 'door',
          label: 'ENTER',
          action: () => socket.emit('use_portal')
        };
      } else if (fieldFeature) {
        targetInteract = {
          icon: fieldFeature.type === 'field_chest' ? 'chest' : 'chalice',
          label: fieldFeature.type === 'field_chest' ? 'OPEN' : 'SHRINE',
          action: () => socket.emit('use_field_feature', { id: fieldFeature.id })
        };
      }
    }

    // any other portal in reach (e.g. player's Town Portal or the town's north gate)
    if (!targetInteract) {
      const portal = nearbyPortal();
      if (portal && portal.type === 'player_portal') targetInteract = { icon: 'whirl', label: portal.isToTown ? 'TOWN' : 'RETURN', action: () => socket.emit('use_player_portal') };
      else if (portal && portal.type === 'field_portal') targetInteract = { icon: 'door', label: 'ENTER', action: () => socket.emit('use_portal') };
    }

    if (!targetInteract && gameState.groundItems && gameState.groundItems.length > 0) {
      let closestItem = null;
      let minItemDist = 2.2;
      for (const it of gameState.groundItems) {
        const d = Math.hypot(it.x - localPlayer.x, it.y - localPlayer.y);
        if (d < minItemDist) {
          minItemDist = d;
          closestItem = it;
        }
      }
      if (closestItem) {
        targetInteract = {
          icon: 'star',
          label: 'LOOT',
          action: () => socket.emit('pickup_item', closestItem.id)
        };
      }
    }

    if (targetInteract) {
      mobileContextualAction = targetInteract.action;
      // runs every frame: rewriting an unchanged icon still fires the DOM observers
      if (mobileInteractIcon && mobileInteractIcon.dataset.pxi !== targetInteract.icon) mobileInteractIcon.dataset.pxi = targetInteract.icon;
      setText(mobileInteractText, targetInteract.label);
      if (mobileBtnInteract.style.display !== 'inline-flex') mobileBtnInteract.style.display = 'inline-flex';
    } else {
      mobileContextualAction = null;
      if (mobileBtnInteract.style.display !== 'none') mobileBtnInteract.style.display = 'none';
    }
  }

  // 📱 Mobile Virtual Joystick & Touch System Setup
  function setupMobileControls() {
    if (!mobileJoystickZone || !mobileJoystickBase || !mobileJoystickKnob) return;

    let activeJoystickTouchId = null;
    let joystickBaseRect = null;
    let joystickCenter = { x: 0, y: 0 };
    const maxRadius = 46; // px
    let moveEmitInterval = null;
    let currentNormX = 0;
    let currentNormY = 0;

    function resetJoystick() {
      activeJoystickTouchId = null;
      currentNormX = 0;
      currentNormY = 0;
      mobileJoystickKnob.style.transform = 'translate(0px, 0px)';
      if (moveEmitInterval) {
        clearInterval(moveEmitInterval);
        moveEmitInterval = null;
      }
      if (localPlayer) localPlayer.isMoving = false;
      socket.emit('player_input', { type: 'stop_move' });
    }

    function handleJoystickTouch(touch) {
      const dx = touch.clientX - joystickCenter.x;
      const dy = touch.clientY - joystickCenter.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 6) {
        currentNormX = 0;
        currentNormY = 0;
        mobileJoystickKnob.style.transform = 'translate(0px, 0px)';
        if (localPlayer) localPlayer.isMoving = false;
        socket.emit('player_input', { type: 'stop_move' });
        return;
      }

      const clampedDist = Math.min(maxRadius, dist);
      const angle = Math.atan2(dy, dx);
      const knobX = Math.cos(angle) * clampedDist;
      const knobY = Math.sin(angle) * clampedDist;

      mobileJoystickKnob.style.transform = `translate(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px)`;

      // Normalized screen direction
      currentNormX = Number(Math.cos(angle).toFixed(3));
      currentNormY = Number(Math.sin(angle).toFixed(3));

      // Local player prediction facing
      if (localPlayer) {
        localPlayer.isMoving = true;
        const deg = (angle * 180) / Math.PI;
        if (deg >= -22.5 && deg < 22.5) localPlayer.facing = 'E';
        else if (deg >= 22.5 && deg < 67.5) localPlayer.facing = 'SE';
        else if (deg >= 67.5 && deg < 112.5) localPlayer.facing = 'S';
        else if (deg >= 112.5 && deg < 157.5) localPlayer.facing = 'SW';
        else if (deg >= 157.5 || deg < -157.5) localPlayer.facing = 'W';
        else if (deg >= -157.5 && deg < -112.5) localPlayer.facing = 'NW';
        else if (deg >= -112.5 && deg < -67.5) localPlayer.facing = 'N';
        else if (deg >= -67.5 && deg < -22.5) localPlayer.facing = 'NE';
      }

      socket.emit('player_input', { type: 'wasd_move', dx: currentNormX, dy: currentNormY });
    }

    mobileJoystickZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      window.soundEngine.init();

      if (activeJoystickTouchId === null && e.changedTouches.length > 0) {
        const touch = e.changedTouches[0];
        activeJoystickTouchId = touch.identifier;
        joystickBaseRect = mobileJoystickBase.getBoundingClientRect();
        joystickCenter = {
          x: joystickBaseRect.left + joystickBaseRect.width / 2,
          y: joystickBaseRect.top + joystickBaseRect.height / 2
        };
        handleJoystickTouch(touch);

        if (!moveEmitInterval) {
          moveEmitInterval = setInterval(() => {
            if (activeJoystickTouchId !== null && (currentNormX !== 0 || currentNormY !== 0)) {
              socket.emit('player_input', { type: 'wasd_move', dx: currentNormX, dy: currentNormY });
            }
          }, 60);
        }
      }
    }, { passive: false });

    mobileJoystickZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      e.stopPropagation();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.identifier === activeJoystickTouchId) {
          handleJoystickTouch(touch);
          break;
        }
      }
    }, { passive: false });

    const endHandler = (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === activeJoystickTouchId) {
          resetJoystick();
          break;
        }
      }
    };

    mobileJoystickZone.addEventListener('touchend', endHandler);
    mobileJoystickZone.addEventListener('touchcancel', endHandler);

    // Mouse fallback for testing joystick in mobile emulation
    let isMouseJoy = false;
    mobileJoystickZone.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      isMouseJoy = true;
      joystickBaseRect = mobileJoystickBase.getBoundingClientRect();
      joystickCenter = {
        x: joystickBaseRect.left + joystickBaseRect.width / 2,
        y: joystickBaseRect.top + joystickBaseRect.height / 2
      };
      handleJoystickTouch(e);
      if (!moveEmitInterval) {
        moveEmitInterval = setInterval(() => {
          if (isMouseJoy && (currentNormX !== 0 || currentNormY !== 0)) {
            socket.emit('player_input', { type: 'wasd_move', dx: currentNormX, dy: currentNormY });
          }
        }, 60);
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (isMouseJoy) {
        handleJoystickTouch(e);
      }
    });

    window.addEventListener('mouseup', () => {
      if (isMouseJoy) {
        isMouseJoy = false;
        resetJoystick();
      }
    });

    // Mobile Action Cluster buttons with zero-latency pointerdown
    function bindFastButton(btn, callback) {
      if (!btn) return;
      const fire = (e) => {
        e.preventDefault();
        e.stopPropagation();
        window.soundEngine.init();
        if (navigator.vibrate) {
          try { navigator.vibrate(12); } catch (_) { }
        }
        callback();
      };
      btn.addEventListener('pointerdown', fire);
    }

    bindFastButton(mobileBtnAttack, () => useBasicAttack());
    bindFastButton(mobileBtnSkill1, () => useSkill('slot1'));
    bindFastButton(mobileBtnSkill2, () => useSkill('slot2'));
    bindFastButton(mobileBtnSkill3, () => useSkill('slot3'));
    bindFastButton(mobileBtnDash, () => useSkill('dash'));
    bindFastButton(mobileBtnHp, () => drinkPotion('health'));
    bindFastButton(mobileBtnMp, () => drinkPotion('mana'));
    bindFastButton(mobileBtnTarget, () => {
      if (!monsterLockTargetOn) {
        if (renderer && localPlayer) renderer.addFloatingText(localPlayer.x, localPlayer.y - 0.7, 'Target Lock Disabled (Settings)', '#94a3b8', 14);
        return;
      }
      cycleNextTarget();
    });
    bindFastButton(mobileBtnInteract, () => {
      if (mobileContextualAction) mobileContextualAction();
    });

    // Mobile Drawer Navigation
    if (btnMobileMenuToggle && mobileMenuDrawer) {
      btnMobileMenuToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        mobileMenuDrawer.style.display = mobileMenuDrawer.style.display === 'none' ? 'flex' : 'none';
      });
      document.addEventListener('click', (e) => {
        if (!mobileMenuDrawer.contains(e.target) && e.target !== btnMobileMenuToggle) {
          mobileMenuDrawer.style.display = 'none';
        }
      });
    }

    if (mBtnOpenSkillTree) {
      mBtnOpenSkillTree.addEventListener('click', () => {
        if (mobileMenuDrawer) mobileMenuDrawer.style.display = 'none';
        toggleSkillTreeModal();
      });
    }
    if (mBtnOpenShop) {
      mBtnOpenShop.addEventListener('click', () => {
        if (mobileMenuDrawer) mobileMenuDrawer.style.display = 'none';
        openShopModal();
      });
    }
    if (mBtnOpenStats) {
      mBtnOpenStats.addEventListener('click', () => {
        if (mobileMenuDrawer) mobileMenuDrawer.style.display = 'none';
        toggleModal(statsModal);
      });
    }
    if (mBtnOpenInventory) {
      mBtnOpenInventory.addEventListener('click', () => {
        if (mobileMenuDrawer) mobileMenuDrawer.style.display = 'none';
        renderInventoryGrid();
        toggleModal(inventoryModal);
      });
    }
    if (mBtnOpenHelp) {
      mBtnOpenHelp.addEventListener('click', () => {
        if (mobileMenuDrawer) mobileMenuDrawer.style.display = 'none';
        toggleModal(helpModal);
      });
    }
    const mBtnOpenCrafting = document.getElementById('mBtnOpenCrafting');
    if (mBtnOpenCrafting) {
      mBtnOpenCrafting.addEventListener('click', () => {
        if (mobileMenuDrawer) mobileMenuDrawer.style.display = 'none';
        if (window.Crafting) window.Crafting.toggle();
      });
    }

    // Chat collapsible toggle, movable drag bar & resizable corner handle
    const chatContainer = document.getElementById('chatContainer');
    const chatDragBar = document.getElementById('chatDragBar');
    const chatResizeHandle = document.getElementById('chatResizeHandle');
    const btnChatReset = document.getElementById('btnChatReset');
    const btnChatMin = document.getElementById('btnChatMin');
    const CHAT_RECT_KEY = 'slop_chat_rect';

    const saveChatRect = () => {
      if (!chatContainer) return;
      const r = chatContainer.getBoundingClientRect();
      const detached = chatContainer.classList.contains('is-detached');
      try {
        localStorage.setItem(CHAT_RECT_KEY, JSON.stringify({
          detached,
          left: Math.round(r.left),
          top: Math.round(r.top),
          w: Math.round(chatContainer.offsetWidth),
          h: Math.round(chatContainer.offsetHeight)
        }));
      } catch (_) {}
    };

    const applyChatBounds = (left, top, w, h, detached) => {
      if (!chatContainer) return;
      const cw = Math.max(240, Math.min(Math.min(640, window.innerWidth - 20), w));
      const ch = Math.max(120, Math.min(Math.min(480, window.innerHeight - 60), h));
      chatContainer.style.width = cw + 'px';
      chatContainer.style.height = ch + 'px';
      if (detached) {
        chatContainer.classList.add('is-detached');
        const cx = Math.max(8, Math.min(window.innerWidth - cw - 8, left));
        const cy = Math.max(8, Math.min(window.innerHeight - ch - 8, top));
        chatContainer.style.left = cx + 'px';
        chatContainer.style.top = cy + 'px';
        chatContainer.style.right = 'auto';
        chatContainer.style.bottom = 'auto';
      }
    };

    const resetChatBox = () => {
      if (!chatContainer) return;
      chatContainer.classList.remove('is-detached', 'is-minimized');
      chatContainer.style.left = '';
      chatContainer.style.top = '';
      chatContainer.style.right = '';
      chatContainer.style.bottom = '';
      chatContainer.style.width = '';
      chatContainer.style.height = '';
      if (btnChatMin) btnChatMin.textContent = '–';
      try { localStorage.removeItem(CHAT_RECT_KEY); } catch (_) {}
    };

    if (chatContainer) {
      // Restore saved chat position/size on desktop
      if (window.innerWidth > 768) {
        try {
          const saved = JSON.parse(localStorage.getItem(CHAT_RECT_KEY) || 'null');
          if (saved && Number.isFinite(saved.w) && Number.isFinite(saved.h)) {
            applyChatBounds(saved.left || 16, saved.top || (window.innerHeight - saved.h - 16), saved.w, saved.h, !!saved.detached);
          }
        } catch (_) {}
      }
      // Keep pointer interaction on chat from clicking the game canvas underneath
      chatContainer.addEventListener('mousedown', (e) => e.stopPropagation());
    }

    if (btnChatReset) {
      btnChatReset.addEventListener('click', (e) => {
        e.stopPropagation();
        resetChatBox();
      });
    }
    if (btnChatMin && chatContainer) {
      btnChatMin.addEventListener('click', (e) => {
        e.stopPropagation();
        const min = chatContainer.classList.toggle('is-minimized');
        btnChatMin.textContent = min ? '+' : '–';
      });
    }
    if (chatDragBar && chatContainer) {
      chatDragBar.addEventListener('dblclick', (e) => {
        if (e.target.closest('button')) return;
        resetChatBox();
      });
      chatDragBar.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.target.closest('button')) return;
        e.preventDefault();
        e.stopPropagation();
        const r = chatContainer.getBoundingClientRect();
        const offsetX = e.clientX - r.left;
        const offsetY = e.clientY - r.top;
        const w = chatContainer.offsetWidth;
        const h = chatContainer.offsetHeight;
        chatContainer.classList.add('is-dragging');
        const onMove = (m) => {
          applyChatBounds(m.clientX - offsetX, m.clientY - offsetY, w, h, true);
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          chatContainer.classList.remove('is-dragging');
          saveChatRect();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }
    if (chatResizeHandle && chatContainer) {
      chatResizeHandle.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const r = chatContainer.getBoundingClientRect();
        const startX = e.clientX;
        const startY = e.clientY;
        const startW = chatContainer.offsetWidth;
        const startH = chatContainer.offsetHeight;
        const startLeft = r.left;
        const startBottom = r.bottom;
        const isDetached = chatContainer.classList.contains('is-detached');
        chatContainer.classList.remove('is-minimized');
        if (btnChatMin) btnChatMin.textContent = '–';
        chatContainer.classList.add('is-resizing');
        const onMove = (m) => {
          const dx = m.clientX - startX;
          const dy = startY - m.clientY; // dragging top-right handle UP grows taller!
          const nextW = Math.max(240, Math.min(Math.min(640, window.innerWidth - 20), startW + dx));
          const nextH = Math.max(120, Math.min(Math.min(480, window.innerHeight - 60), startH + dy));
          if (isDetached) {
            const nextTop = Math.max(8, startBottom - nextH);
            applyChatBounds(startLeft, nextTop, nextW, nextH, true);
          } else {
            chatContainer.style.width = nextW + 'px';
            chatContainer.style.height = nextH + 'px';
          }
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          chatContainer.classList.remove('is-resizing');
          saveChatRect();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }

    if (btnChatToggle) {
      btnChatToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        if (chatContainer) {
          chatContainer.classList.toggle('is-collapsed');
        }
      });
    }

    // Collapse chat on small mobile screens initially
    if (chatContainer && window.innerWidth <= 768) {
      chatContainer.classList.add('is-collapsed');
    }
  }

  // Prevent DOM layout thrashing by caching height percentage
  function setElementHeightPct(el, pct) {
    if (!el) return;
    // GPU-composited scaleY avoids CSS Layout/Reflow every frame during skill cooldowns!
    const rounded = Math.round(Math.max(0, Math.min(100, pct)) * 10) / 10;
    if (el._lastPct !== rounded) {
      el._lastPct = rounded;
      el.style.transform = `scaleY(${(rounded * 0.01).toFixed(3)})`;
    }
  }

  // ---- Live FPS / Frame-Time p99 Performance HUD (Settings -> Graphics or F3) ----
  const _perfSamples = new Float32Array(120);
  let _perfIdx = 0, _perfCount = 0, _perfLastPaint = 0, _perfHudEl = null, _perfVisible = false;
  try { _perfVisible = localStorage.getItem('slop_perf_hud') === '1'; } catch (_) {}
  function syncPerfHudSettingsUi() {
    const lbl = document.getElementById('lblPerfHudVal');
    if (lbl) lbl.textContent = _perfVisible ? 'On' : 'Off';
    document.querySelectorAll('[data-perfhud]').forEach(btn => {
      btn.classList.toggle('active', (btn.dataset.perfhud === '1') === _perfVisible);
    });
  }
  function ensurePerfHud() {
    if (_perfHudEl || typeof document === 'undefined') return _perfHudEl;
    const el = document.createElement('div');
    el.id = 'slopPerfHud';
    if (_perfVisible) el.classList.add('is-visible');
    el.innerHTML = '<span class="perf-fps">60 FPS</span><span class="perf-avg">avg 16.6ms</span><span class="perf-p99">p99 16.6ms</span><span class="perf-gl">GL2</span>';
    document.body.appendChild(el);
    _perfHudEl = el;
    return el;
  }
  window.toggleSlopPerfHud = function (forceVal) {
    _perfVisible = typeof forceVal === 'boolean' ? forceVal : !_perfVisible;
    try { localStorage.setItem('slop_perf_hud', _perfVisible ? '1' : '0'); } catch (_) {}
    const el = ensurePerfHud();
    if (el) el.classList.toggle('is-visible', _perfVisible);
    syncPerfHudSettingsUi();
  };
  document.querySelectorAll('[data-perfhud]').forEach(btn => {
    btn.addEventListener('click', () => {
      window.toggleSlopPerfHud(btn.dataset.perfhud === '1');
    });
  });
  syncPerfHudSettingsUi();
  if (_perfVisible) ensurePerfHud();
  document.addEventListener('keydown', (e) => {
    if (e.key === 'F3') { e.preventDefault(); window.toggleSlopPerfHud(); }
  });
  function updatePerfHud(now, dtSec) {
    const ms = Math.max(0.1, Math.min(250, dtSec * 1000));
    _perfSamples[_perfIdx] = ms;
    _perfIdx = (_perfIdx + 1) % _perfSamples.length;
    if (_perfCount < _perfSamples.length) _perfCount++;
    if (!_perfVisible || now - _perfLastPaint < 250 || _perfCount < 4) return;
    _perfLastPaint = now;
    const el = ensurePerfHud();
    if (!el) return;
    let sum = 0;
    const sorted = [];
    for (let i = 0; i < _perfCount; i++) { sum += _perfSamples[i]; sorted.push(_perfSamples[i]); }
    sorted.sort((a, b) => a - b);
    const avg = sum / _perfCount;
    const p99 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.98))];
    const fps = Math.round(1000 / Math.max(1, avg));
    const glOn = !!(window.BlenderVfxEngine && window.BlenderVfxEngine.getGlLayer && window.BlenderVfxEngine.getGlLayer());
    const fpsEl = el.querySelector('.perf-fps');
    if (fpsEl) {
      fpsEl.textContent = fps + ' FPS';
      fpsEl.className = 'perf-fps' + (fps < 42 ? ' bad' : (fps < 55 ? ' warn' : ''));
    }
    const avgEl = el.querySelector('.perf-avg');
    if (avgEl) avgEl.textContent = 'avg ' + avg.toFixed(1) + 'ms';
    const p99El = el.querySelector('.perf-p99');
    if (p99El) p99El.textContent = 'p99 ' + p99.toFixed(1) + 'ms';
    const glEl = el.querySelector('.perf-gl');
    if (glEl) glEl.textContent = glOn ? 'WebGL2' : '2D';
  }

  // Cached state for hot-loop aura toggle & contextual prompt throttling
  let _lastAuraRef = null;
  let _lastAuraEqRef = null;
  const _auraSet = new Set();
  const _EMPTY_OBJ = {};
  const _auraSlots = [
    { slot: 'slot1', el1: slotSkill1, el2: mobileBtnSkill1 },
    { slot: 'slot2', el1: slotSkill2, el2: mobileBtnSkill2 },
    { slot: 'slot3', el1: slotSkill3, el2: mobileBtnSkill3 }
  ];
  let _lastPromptCheckAt = 0;
  let _lastInvCamOpen = false;
  let _lastInvCamW = 0;

  // Main Render Loop (with Target FPS throttling for low-end hardware)
  function gameLoop(currentTime) {
    if (frameInterval > 0) {
      const elapsed = currentTime - lastRenderTime;
      if (elapsed < frameInterval - 1) {
        requestAnimationFrame(gameLoop);
        return;
      }
      lastRenderTime = currentTime - (elapsed % frameInterval);
    } else {
      lastRenderTime = currentTime;
    }

    const dt = Math.min(0.1, (currentTime - lastFrameTime) / 1000);
    lastFrameTime = currentTime;
    updatePerfHud(currentTime, dt);
    trackFrameRate(currentTime);
    updateAimFacing(currentTime);
    updateAutoPotion(currentTime);
    if (_ksVisible && _ksHud) {
      const rem = _ksUntil - currentTime;
      if (rem <= 0) {
        _ksHud.style.display = 'none';
        _ksVisible = false;
        _ksActive = 0;
      } else if (_ksFill) {
        const ksScale = Math.max(0, Math.min(1, rem / _ksDuration));
        _ksFill.style.transform = `scaleX(${ksScale.toFixed(3)})`;
      }
    }

    if (skill1CooldownTimer > 0) {
      skill1CooldownTimer = Math.max(0, skill1CooldownTimer - dt);
      const cdPct = (skill1CooldownTimer / skill1CooldownMax) * 100;
      setElementHeightPct(cdOverlaySkill1, cdPct);
      setElementHeightPct(cdOverlaySkill, cdPct);
      setElementHeightPct(mobileCdSkill1, cdPct);
    } else {
      setElementHeightPct(cdOverlaySkill1, 0);
      setElementHeightPct(cdOverlaySkill, 0);
      setElementHeightPct(mobileCdSkill1, 0);
    }

    if (skill2CooldownTimer > 0) {
      skill2CooldownTimer = Math.max(0, skill2CooldownTimer - dt);
      const cdPct = (skill2CooldownTimer / skill2CooldownMax) * 100;
      setElementHeightPct(cdOverlaySkill2, cdPct);
      setElementHeightPct(mobileCdSkill2, cdPct);
    } else {
      setElementHeightPct(cdOverlaySkill2, 0);
      setElementHeightPct(mobileCdSkill2, 0);
    }

    if (skill3CooldownTimer > 0) {
      skill3CooldownTimer = Math.max(0, skill3CooldownTimer - dt);
      const cdPct = (skill3CooldownTimer / skill3CooldownMax) * 100;
      setElementHeightPct(cdOverlaySkill3, cdPct);
      setElementHeightPct(mobileCdSkill3, cdPct);
    } else {
      setElementHeightPct(cdOverlaySkill3, 0);
      setElementHeightPct(mobileCdSkill3, 0);
    }

    updatePotionCooldowns(dt);

    if (dashCooldownTimer > 0) {
      dashCooldownTimer = Math.max(0, dashCooldownTimer - dt);
      const cdPct = (dashCooldownTimer / dashCooldownMax) * 100;
      setElementHeightPct(cdOverlayDash, cdPct);
      setElementHeightPct(mobileCdDash, cdPct);
    } else {
      setElementHeightPct(cdOverlayDash, 0);
      setElementHeightPct(mobileCdDash, 0);
    }

    if (weaponCooldownTimer > 0) {
      weaponCooldownTimer = Math.max(0, weaponCooldownTimer - dt);
      setElementHeightPct(cdOverlayWeapon, (weaponCooldownTimer / weaponCooldownMax) * 100);
    } else {
      setElementHeightPct(cdOverlayWeapon, 0);
    }
    updateUltSlot();

    // Toggled blood auras light up their hotbar slots (only recompute when toggles/equippedSkills change)
    if (localPlayer) {
      const auras = localPlayer.spToggles;
      const eq = localPlayer.equippedSkills;
      if (auras !== _lastAuraRef || eq !== _lastAuraEqRef) {
        _lastAuraRef = auras;
        _lastAuraEqRef = eq;
        _auraSet.clear();
        if (auras) {
          if (Array.isArray(auras)) {
            for (let i = 0; i < auras.length; i++) _auraSet.add(auras[i].id);
          } else {
            for (const k in auras) _auraSet.add(k);
          }
        }
        const eqObj = eq || _EMPTY_OBJ;
        for (let i = 0; i < _auraSlots.length; i++) {
          const pair = _auraSlots[i];
          const active = _auraSet.has(eqObj[pair.slot]);
          if (pair.el1 && pair.el1.classList.contains('is-toggled') !== active) pair.el1.classList.toggle('is-toggled', active);
          if (pair.el2 && pair.el2.classList.contains('is-toggled') !== active) pair.el2.classList.toggle('is-toggled', active);
        }
      }
    }

    // Basic Attack Cooldown on Mobile
    if (localPlayer) {
      const atkSpeed = Math.max(0.4, localPlayer.attackSpeed || 1.0);
      const atkCooldownMs = Math.round(550 / atkSpeed);
      const elapsedAtk = currentTime - lastBasicAttackTime;
      if (elapsedAtk < atkCooldownMs) {
        const atkPct = ((atkCooldownMs - elapsedAtk) / atkCooldownMs) * 100;
        setElementHeightPct(mobileCdAttack, atkPct);
      } else {
        setElementHeightPct(mobileCdAttack, 0);
      }
    }

    // Contextual interaction detection for mobile, and the portal button (throttled to ~10Hz)
    if (currentTime - _lastPromptCheckAt >= 100) {
      _lastPromptCheckAt = currentTime;
      updateMobileContextualInteract();
      updatePortalPrompt();
    }

    // Smooth entity position interpolation (0.35 per 60 fps frame, scaled by
    // dt so heroes and mobs don't trail behind on slow machines)
    const lerpFactor = 1 - Math.pow(0.65, dt * 60);
    const players = gameState.players;
    if (players) {
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (p.targetX !== undefined) {
          p.x += (p.targetX - p.x) * lerpFactor;
          p.y += (p.targetY - p.y) * lerpFactor;
        }
      }
    }
    const mobs = gameState.mobs;
    if (mobs) {
      for (let i = 0; i < mobs.length; i++) {
        const m = mobs[i];
        if (m.targetX !== undefined) {
          m.x += (m.targetX - m.x) * lerpFactor;
          m.y += (m.targetY - m.y) * lerpFactor;
        }
      }
    }

    // Slide camera right when inventory is open so the character stands cleanly beside the panel
    const invOpen = !!(inventoryModal && inventoryModal.style.display === 'flex');
    const vw = window.innerWidth;
    if (invOpen !== _lastInvCamOpen || (invOpen && vw !== _lastInvCamW)) {
      _lastInvCamOpen = invOpen;
      _lastInvCamW = vw;
      if (invOpen && vw > 860) {
        const card = inventoryModal.querySelector('.inventory-modal-card');
        const panelW = card ? card.getBoundingClientRect().width : Math.min(780, vw * 0.6);
        renderer.setCameraScreenOffset((panelW + 24) * 0.5);
      } else {
        renderer.setCameraScreenOffset(0);
        closePotionPicker();
      }
    }

    try {

      renderer.render(gameState, localPlayerId, monsterLockTargetOn ? selectedTargetId : null, dt);
    } catch (err) {
      console.error('Render error:', err);
    }
    if (fpView) {
      try {
        fpView.update(dt, gameState, localPlayerId);
      } catch (err) {
        console.error('First-person render error:', err);
      }
    }

    requestAnimationFrame(gameLoop);
  }

  // Initialize mobile touch controls
  setupMobileControls();

  requestAnimationFrame(gameLoop);
});
