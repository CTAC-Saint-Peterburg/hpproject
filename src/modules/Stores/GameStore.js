import { guideActions, freshGuide } from '../Guide/guideState';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import missions from '../../static/missions.json';
import { ENEMY_TYPES, ENEMY_FLIGHT_MS, ENEMY_SHOT_MS, PROJECTILE_FLIGHT_MS, isPotBlocked, randomSlimeSpells } from '../../static/enemies';
import achievements from '../../static/achievements.json';
import { shopItems, potionTypes } from '../../static/themedConfigs';
import brewing from '../../static/brewing.json';
import { addPotionInventory, consumePotionEntry, resolvePotionProfile, POTION_IDS, POTION_QUALITIES } from './potionInventory';
import { ingredientFlightSeconds } from '../Ingredients/ingredientAnimation';
import { arenaLoadoutSettings } from './arenaUpgrades';
import { potionPrice } from '../Potions/potionCatalog';
import { brewingRating } from '../Pot/brewingRating';

const equipmentTypes = ['wand', 'pot', 'crystal'];
const permanentTypes = [...equipmentTypes, 'upgrade'];
const defaultEquipment = Object.fromEntries(equipmentTypes.map(type => [type,
  shopItems.find(item => item.type === type && item.default)?.id ?? type + '_default']));

const nonnegativeSeconds = (value, fallback) => Number.isFinite(value) ? Math.max(0, value) : fallback;
const canSpawnEnemy = (state, type, now) => type === 'enemyslime'
  ? !state.enemies.some(enemy => enemy.type === 'enemyslime') && (state.slimeRespawnAt === null || now >= state.slimeRespawnAt)
  : [-1, 1].some(side => !state.enemies.some(enemy => enemy.side === side));

export function resolveEquipmentProfile(saved = {}) {
  const validItems = new Map(shopItems.filter(item => permanentTypes.includes(item.type)).map(item => [item.id, item]));
  const previous = Array.isArray(saved?.ownedItems) ? saved.ownedItems
    : Object.entries(saved?.ownedItems ?? {}).filter(([, value]) => value === 1).map(([id]) => id);
  const ownedItems = [...new Set([...Object.values(defaultEquipment), ...previous.filter(id => validItems.has(id))])];
  const owned = new Set(ownedItems);
  const equippedItems = Object.fromEntries(equipmentTypes.map(type => {
    const id = saved?.equippedItems?.[type];
    return [type, validItems.get(id)?.type === type && owned.has(id) ? id : defaultEquipment[type]];
  }));
  return { ownedItems, equippedItems };
}

export const useGameStore = create(persist((set, get) => ({
  ...guideActions(set),
  paySpin: amount => {
    if (!Number.isInteger(amount) || amount <= 0 || get().stones < amount) return false;
    set({ stones: get().stones - amount }); return true;
  },
  grantSpinReward: reward => {
    const s = get();
    if (reward.kind === 'stones' && Number.isFinite(reward.amount) && reward.amount > 0) {
      set({ stones: s.stones + Math.floor(reward.amount) }); return reward;
    }
    if (reward.kind === 'item') {
      const item = shopItems.find(entry => entry.id === reward.id && equipmentTypes.includes(entry.type));
      if (!item) return { kind: 'none' };
      if (s.ownedItems.includes(item.id)) return get().grantSpinReward({ kind: 'stones', amount: reward.fallback });
      set({ ownedItems: [...s.ownedItems, item.id] }); return reward;
    }
    if (reward.kind === 'potion' && POTION_IDS.includes(reward.id) && POTION_QUALITIES.includes(reward.quality)) {
      set({ potionInventory: addPotionInventory(s.potionInventory, [reward.id], reward.quality) }); return reward;
    }
    return { kind: 'none' };
  },

  enemies: [], projectiles: [], selectedEnemyId: null, enemiesSpawned: 0,
  nextEnemyAt: null, enemySerial: 0, slimeRespawnAt: null,
  selectEnemy: id => {
    const s = get();
    if (s.status !== 'playing' || s.paused || !s.enemies.some(enemy => enemy.id === id)) return;
    set({ selectedEnemyId: s.selectedEnemyId === id ? null : id, isPotSelected: false, currentSpell: null, selectedIngredientId: null, heldIngredientId: null,
      message: s.enemies.find(enemy => enemy.id === id)?.type === 'enemyslime' ? 'messages.slimeSelected' : 'messages.enemySelected' });
  },
  spawnEnemy: (type, forced = false, now = Date.now()) => {
    const s = get();
    if (s.status !== 'playing' || s.paused || !s.startGame || !ENEMY_TYPES[type]) return false;
    const slime = type === 'enemyslime';
    if (slime && s.enemies.some(enemy => enemy.type === 'enemyslime')) {
      if (forced) set({ message: 'messages.slimePresent' });
      return false;
    }
    if (slime && s.slimeRespawnAt !== null && now < s.slimeRespawnAt) {
      if (forced) set({ message: 'messages.slimeCooldown', messageValues: { seconds: Math.ceil((s.slimeRespawnAt - now) / 1000) } });
      return false;
    }
    const freeSide = slime ? [0] : [-1, 1].filter(side => !s.enemies.some(enemy => enemy.side === side));
    if (!freeSide.length) { if (forced) set({ message: 'messages.full' }); return false; }
    const side = freeSide[Math.floor(Math.random() * freeSide.length)];
    const serial = s.enemySerial + 1;
    const enemy = { id: 'enemy-' + serial, type, side, bornAt: now,
      ...(slime ? { entrySide: Math.random() < .5 ? -1 : 1, remainingSpells: randomSlimeSpells() }
        : { nextShotAt: now + ENEMY_FLIGHT_MS + ENEMY_SHOT_MS }) };
    set({ enemies: [...s.enemies, enemy], enemySerial: serial,
      ...(forced ? { debugUsed: true, message: 'messages.spawned' } : {}) });
    return true;
  },
  updateEnemies: now => {
    let s = get();
    if (s.status !== 'playing' || s.paused) return;
    const impacts = s.projectiles.filter(shot => shot.impactAt <= now);
    const temperatureDelta = impacts.reduce((sum, shot) => sum + ENEMY_TYPES[shot.type].temperatureDelta, 0);
    let serial = s.enemySerial;
    const shots = s.projectiles.filter(shot => shot.impactAt > now);
    const enemies = s.enemies.map(enemy => {
      if (enemy.type === 'enemyslime' || now < enemy.nextShotAt) return enemy;
      shots.push({ id: 'shot-' + (++serial), type: enemy.type, side: enemy.side, bornAt: enemy.bornAt,
        launchedAt: now, impactAt: now + PROJECTILE_FLIGHT_MS });
      return { ...enemy, nextShotAt: now + ENEMY_SHOT_MS };
    });
    set({ enemies, projectiles: shots, enemySerial: serial,
      ...(isPotBlocked(enemies, now) ? { isPotSelected: false } : {}),
      potTemperature: Math.max(20, Math.min(110, s.potTemperature + temperatureDelta)),
      ...(impacts.length ? { message: 'messages.impact', messageValues: { delta: (temperatureDelta >= 0 ? '+' : '') + temperatureDelta } } : {}) });
    s = get();
    const config = s.mission.enemySpawn;
    const allowed = (config?.allowed || []).filter(type => ENEMY_TYPES[type] && canSpawnEnemy(s, type, now));
    if (!allowed.length || s.nextEnemyAt === null || now < s.nextEnemyAt) return;
    const budget = Math.max(1, Math.min(10, Math.trunc(config.rarity || 1)));
    if (s.enemiesSpawned >= budget) return;
    const type = allowed[Math.floor(Math.random() * allowed.length)];
    if (get().spawnEnemy(type, false, now)) {
      const interval = (config.spawnWindow ?? s.mission.timeLimit ?? 150) * 1000 / (budget + 1);
      set({ enemiesSpawned: s.enemiesSpawned + 1, nextEnemyAt: now + interval });
    }
  },

  tutorialProgress: {},
  resetProgress: () => {
    get().exitToMenu();
    set({ guide: freshGuide(), stones: 0, unlocked: [], records: {}, completed: [], tutorialProgress: {}, mageCards: {},
      selectedLevel: 'level_01', fireHintSeen: false, ...resolveEquipmentProfile(),
      ...resolvePotionProfile({}), showFirstVisitWelcome: false });
  },
  unlockEverything: () => set(s => ({
    ownedItems: shopItems.filter(item => permanentTypes.includes(item.type)).map(item => item.id),
    completed: Object.keys(missions), records: Object.fromEntries(Object.keys(missions).map(id => [id, 3])),
    unlocked: achievements.map(item => item.id),
    tutorialProgress: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, 2])),
    mageCards: Object.fromEntries(Array.from({ length: 10 }, (_, i) => ['mage_' + (i + 1), Math.max(1, s.mageCards['mage_' + (i + 1)] || 0)])),
    potionInventory: Object.fromEntries(POTION_IDS.map(id => [id, Object.fromEntries(POTION_QUALITIES.map(quality =>
      [quality, Math.max(99, s.potionInventory[id]?.[quality] || 0)]))])),
    firstVisitGranted: true, showFirstVisitWelcome: false,
  })),
  ...resolvePotionProfile(), mageCards: {},
  markProfileInitialized: () => set({ firstVisitGranted: true }),
  dismissFirstVisit: () => set({ showFirstVisitWelcome: false }),
  addPotions: (ids, quality = 'fine') => set(s => ({ potionInventory: addPotionInventory(s.potionInventory, ids, quality) })),
  consumeEntryPotions: ids => {
    const s = get();
    const entry = consumePotionEntry(s.potionInventory, ids, arenaLoadoutSettings(s).slots);
    if (!entry) return false;
    set({ potionInventory: entry.inventory });
    return entry;
  },
  awardMageCard: id => {
    if (!/^mage_(10|[1-9])$/.test(id)) return;
    set(s => ({ mageCards: { ...s.mageCards, [id]: (s.mageCards[id] || 0) + 1 } }));
  },
  ...resolveEquipmentProfile(),
  buyItem: id => {
    const item = shopItems.find(entry => entry.id === id);
    if (!item || !permanentTypes.includes(item.type) || !Number.isInteger(item.price) || item.price < 0) return 'shop.invalid';
    let result;
    set(s => {
      if (item.default || s.ownedItems.includes(id)) { result = 'shop.owned'; return s; }
      if (item.requires && !s.ownedItems.includes(item.requires)) { result = 'shop.upgradeRequirement'; return s; }
      if (s.stones < item.price) { result = 'shop.insufficient'; return s; }
      result = item.type === 'upgrade' ? 'shop.upgradePurchased' : 'shop.purchased';
      return { stones: s.stones - item.price, ownedItems: [...s.ownedItems, id] };
    });
    return result;
  },
  buyPotion: (id, requestedQuality) => {
    const potion = potionTypes.find(entry => entry.id === id);
    const quality = requestedQuality ?? potion?.purchaseQuality ?? 'basic';
    const price = potionPrice(potion, quality);
    if (!potion || !POTION_IDS.includes(id) || price === null || !POTION_QUALITIES.includes(quality)) return 'shop.invalid';
    let result;
    set(s => {
      if (s.stones < price) { result = 'shop.insufficient'; return s; }
      result = 'shop.potionPurchased';
      return { stones: s.stones - price, potionInventory: addPotionInventory(s.potionInventory, [id], quality) };
    });
    return result;
  },
  equipItem: id => {
    const item = shopItems.find(entry => entry.id === id);
    const s = get();
    if (!item || !equipmentTypes.includes(item.type)) return 'shop.invalid';
    if (!item.default && !s.ownedItems.includes(id)) return 'shop.notOwned';
    set({ equippedItems: { ...s.equippedItems, [item.type]: id } });
    return 'shop.applied';
  },
  recordTraining: id => {
    if (!Number.isInteger(id) || id < 1 || id > 10) return;
    set(s => ({ tutorialProgress: { ...s.tutorialProgress, [id]: Math.min(2, (s.tutorialProgress[id] || 0) + 1) } }));
    get().claimTrainingReward();
  },
  claimTrainingReward: () => set(s => {
    const achievement = achievements.find(item => item.id === 'training');
    if (s.unlocked.includes('training') || !Array.from({ length: 10 }, (_, i) => i + 1)
      .every(id => s.tutorialProgress[id] >= 2)) return s;
    return { stones: s.stones + achievement.stonesReward, unlocked: [...s.unlocked, 'training'] };
  }),
  stones: 0, unlocked: [], records: {}, completed: [], selectedLevel: 'level_01',
  runId: 0, startGame: false, status: 'idle', paused: false, pausedAt: null, mission: null, currentStage: 0, timerFrozen: false,
  toggleTimerFrozen: () => {
    let s = get();
    if (!s.startGame || s.status !== 'playing' || s.paused || s.deadline === null) return false;
    get().tick(Date.now());
    s = get();
    if (s.status !== 'playing') return false;
    set({ timerFrozen: !s.timerFrozen, debugUsed: true });
    return true;
  },
  setPaused: paused => {
    const s = get();
    if (!s.startGame || s.status !== 'playing' || s.paused === paused) return;
    const now = Date.now();
    if (paused) {
      get().tick(now);
      if (get().status === 'playing') set({ paused: true, pausedAt: now });
      return;
    }
    const delay = Math.max(0, now - s.pausedAt);
    const shift = time => time == null ? time : time + delay;
    set({ paused: false, pausedAt: null, lastTick: now,
      deadline: shift(s.deadline), nextEnemyAt: shift(s.nextEnemyAt), slimeRespawnAt: shift(s.slimeRespawnAt),
      stirUntil: s.stirUntil ? shift(s.stirUntil) : 0,
      ingredientFlight: s.ingredientFlight ? { ...s.ingredientFlight, startedAt: shift(s.ingredientFlight.startedAt) } : null,
      ingredientRefills: Object.fromEntries(Object.entries(s.ingredientRefills).map(([id, at]) => [id, shift(at)])),
      spellCast: s.spellCast ? { ...s.spellCast, at: shift(s.spellCast.at) } : null,
      enemies: s.enemies.map(enemy => ({ ...enemy, bornAt: shift(enemy.bornAt), nextShotAt: shift(enemy.nextShotAt) })),
      projectiles: s.projectiles.map(shot => ({ ...shot, bornAt: shift(shot.bornAt), launchedAt: shift(shot.launchedAt), impactAt: shift(shot.impactAt) })) });
  },
  currentSpell: null, isPotSelected: false, potTemperature: 20, heatLevel: 0,
  selectedIngredientId: null, heldIngredientId: null,
  ingredientFlight: null, ingredientFlightSerial: 0, ingredientRefills: {},
  beginIngredientDrop: (id, from) => {
    get().tick(Date.now());
    const s = get();
    if (!s.startGame || s.status !== 'playing' || s.paused || s.ingredientFlight || s.heldIngredientId !== id ||
      !Array.isArray(from) || from.length !== 3 || !from.every(Number.isFinite) || Math.hypot(from[0], from[1]) >= 1 ||
      isPotBlocked(s.enemies, Date.now())) return false;
    const now = Date.now();
    const sequence = s.ingredientFlightSerial + 1;
    set({ ingredientFlight: { id, from: [...from], startedAt: now, stage: s.currentStage, sequence }, ingredientFlightSerial: sequence,
      ingredientRefills: { ...s.ingredientRefills, [id]: now }, heldIngredientId: null, selectedIngredientId: null, currentSpell: null });
    return true;
  },
  agitation: 0, stirUntil: 0, fireHintSeen: false, resultQuality: null,
  selectIngredient: id => {
    const s = get();
    if (s.status !== 'playing' || s.paused || s.ingredientFlight || ![1,2,3,4,5,6].includes(id) ||
      Date.now() - (s.ingredientRefills[id] ?? -Infinity) < brewing.ingredientAnimation.refillSeconds * 1000 || isPotBlocked(s.enemies, Date.now())) return;
    set({ selectedIngredientId: s.selectedIngredientId === id ? null : id,
      heldIngredientId: null, isPotSelected: false, selectedEnemyId: null, currentSpell: null });
  },
  score: 0, mistakes: 0, rating: 0, reward: 0, remaining: null, fps: 0,
  message: '', messageValues: {}, debugUsed: false, lastTick: 0, deadline: null,
  spellCast: null, spellCastSerial: 0,
  setCurrentSpell: currentSpell => {
    if (!Number.isInteger(currentSpell) || currentSpell < 1 || currentSpell > 10) return;
    get().tick(Date.now());
    const s = get();
    if (s.status !== 'playing' || s.paused) return;
    const enemy = s.enemies.find(item => item.id === s.selectedEnemyId);
    const cast = {
      sequence: s.spellCastSerial + 1, spellId: currentSpell, at: Date.now(),
      target: enemy ? { kind: 'enemy', enemy: { ...enemy } } : s.isPotSelected ? { kind: 'pot' } : { kind: 'wand' },
    };
    if (enemy) {
      if (enemy.type === 'enemyslime') {
        const index = enemy.remainingSpells.indexOf(currentSpell);
        if (index < 0) { set({ currentSpell: null, message: 'messages.slimeWrong' }); return; }
        const remainingSpells = enemy.remainingSpells.filter((_, i) => i !== index);
        set({ enemies: remainingSpells.length ? s.enemies.map(item => item.id === enemy.id ? { ...item, remainingSpells } : item) : s.enemies.filter(item => item.id !== enemy.id),
          ...(!remainingSpells.length ? { slimeRespawnAt: Date.now() + nonnegativeSeconds(brewing.slimeRespawnCooldownSeconds, 30) * 1000 } : {}),
          selectedEnemyId: remainingSpells.length ? enemy.id : null, currentSpell: null,
          spellCast: cast, spellCastSerial: cast.sequence, message: remainingSpells.length ? 'messages.slimeHit' : 'messages.defeated' });
        return;
      }
      if (ENEMY_TYPES[enemy.type].counterSpell === currentSpell) {
        set({ enemies: s.enemies.filter(item => item.id !== enemy.id), selectedEnemyId: null,
          currentSpell: null, spellCast: cast, spellCastSerial: cast.sequence, message: 'messages.defeated' });
      } else {
        set({ currentSpell: null, message: 'messages.wrongSpell' });
      }
    } else {
      set({ currentSpell, spellCast: cast, spellCastSerial: cast.sequence });
      if (isPotBlocked(s.enemies, Date.now())) return;
      if (currentSpell === brewing.liftSpell && s.selectedIngredientId !== null) set({ heldIngredientId: s.selectedIngredientId });
      if (currentSpell === brewing.dropSpell) set({ heldIngredientId: null, selectedIngredientId: null });
      if (s.isPotSelected) {
        if (currentSpell === 1) get().changePotTemperature(1);
        if (currentSpell === 2) get().changePotTemperature(-1);
        if (currentSpell === brewing.stirSpell) {
          const config = { ...brewing.stirring, ...s.mission?.stirring };
          set({ agitation: Math.min(100, s.agitation + config.perCast), stirUntil: Date.now() + config.swaySeconds * 1000,
            heldIngredientId: null, selectedIngredientId: null, message: 'messages.stirred' });
        }
      }
    }
  },
  togglePotSelected: () => {
    const s = get();
    if (s.status !== 'playing' || s.paused) return;
    if (isPotBlocked(s.enemies, Date.now())) { set({ message: 'messages.slimeBlocked' }); return; }
    set({ isPotSelected: !s.isPotSelected, selectedEnemyId: null, currentSpell: null, heldIngredientId: null, selectedIngredientId: null });
  },
  changePotTemperature: value => {
    const s = get();
    if (s.status !== 'playing' || s.paused) return;
    if (isPotBlocked(s.enemies, Date.now())) { set({ message: 'messages.slimeBlocked' }); return; }
    const heatLevel = Math.max(0, Math.min(3, s.heatLevel + value));
    set({ heatLevel, ...(heatLevel > 0 ? { fireHintSeen: true } : {}) });
  },
  changeStones: value => {
    if (Number.isFinite(value)) set(s => ({ stones: Math.max(0, s.stones + Math.trunc(value)) }));
  },
  setLevel: selectedLevel => { if (missions[selectedLevel]) set({ selectedLevel }); },
  beginMission: id => {
    const mission = missions[id];
    if (!mission) return;
    const now = Date.now();
    set({ runId: get().runId + 1, selectedLevel: id, mission, startGame: true, status: 'playing', paused: false, pausedAt: null, currentStage: 0,
      currentSpell: null, spellCast: null, spellCastSerial: 0, isPotSelected: false, potTemperature: 20, heatLevel: 0,
      selectedIngredientId: null, heldIngredientId: null, agitation: 0, stirUntil: 0, resultQuality: null,
      ingredientFlight: null, ingredientFlightSerial: 0, ingredientRefills: {},
      score: 0, mistakes: 0, rating: 0, reward: 0, message: '', debugUsed: false, timerFrozen: false,
      remaining: mission.timeLimit ?? null, deadline: mission.timeLimit ? now + mission.timeLimit * 1000 : null,
      lastTick: now, enemies: [], projectiles: [], selectedEnemyId: null, enemiesSpawned: 0, enemySerial: 0, slimeRespawnAt: null,
      nextEnemyAt: mission.enemySpawn?.allowed?.length ? now +
        (mission.enemySpawn.spawnWindow ?? mission.timeLimit ?? 150) * 1000 /
        (Math.max(1, Math.min(10, Math.trunc(mission.enemySpawn.rarity || 1))) + 1) : null });
  },
  exitToMenu: () => set({ guideActive: false, timerFrozen: false, ingredientFlight: null, ingredientRefills: {}, runId: 0, startGame: false, status: 'idle', paused: false, pausedAt: null, currentSpell: null, spellCast: null, isPotSelected: false, heatLevel: 0, selectedIngredientId: null, heldIngredientId: null, agitation: 0, stirUntil: 0, enemies: [], projectiles: [], selectedEnemyId: null, nextEnemyAt: null, slimeRespawnAt: null }),
  tick: now => {
    const s = get();
    if (!s.startGame || s.status !== 'playing' || s.paused) return;
    const dt = Math.max(0, (now - s.lastTick) / 1000);
    const target = 20 + s.heatLevel * 30;
    const change = (target - s.potTemperature) * (1 - Math.exp(-dt / 4));
    const deadline = s.deadline !== null && s.timerFrozen ? s.deadline + dt * 1000 : s.deadline;
    const remaining = deadline === null ? null : Math.max(0, (deadline - now) / 1000);
    const stirring = { ...brewing.stirring, ...s.mission?.stirring };
    set({ potTemperature: Math.max(20, Math.min(110, s.potTemperature + change)), remaining, deadline, lastTick: now,
      agitation: Math.max(0, s.agitation - stirring.decayPerSecond * dt) });
    if (remaining === 0) { get().finish(false); return; }
    get().updateEnemies(now);
    const flight = get().ingredientFlight;
    if (flight && now - flight.startedAt >= ingredientFlightSeconds(brewing.ingredientAnimation) * 1000) {
      set({ ingredientFlight: null });
      if (get().currentStage === flight.stage) get().addIngredient(flight.id);
    }
  },
  addIngredient: id => {
    if (get().ingredientFlight) return;
    get().tick(Date.now());
    const s = get();
    if (s.status !== 'playing' || s.paused || s.ingredientFlight) return;
    if (isPotBlocked(s.enemies, Date.now())) { set({ message: 'messages.slimeBlocked' }); return; }
    const stage = s.mission.stages[s.currentStage];
    if (!stage) return;
    const stirring = stage.stirring ?? { min: 0, max: 100 };
    if (id !== stage.id || s.potTemperature < stage.temperature.min || s.potTemperature > stage.temperature.max || s.agitation < stirring.min || s.agitation > stirring.max) {
      set({ score: Math.max(0, s.score - stage.points_deduct), mistakes: s.mistakes + 1,
        message: id !== stage.id ? 'messages.wrongIngredient' : s.potTemperature < stage.temperature.min || s.potTemperature > stage.temperature.max ? 'messages.wrongTemperature' : 'messages.wrongStirring' });
      return;
    }
    const deadline = s.deadline === null ? null : s.deadline + nonnegativeSeconds(brewing.ingredientTimeBonusSeconds, 5) * 1000;
    set({ currentStage: s.currentStage + 1, score: s.score + stage.points_add, message: 'messages.accepted', heldIngredientId: null, selectedIngredientId: null, currentSpell: null,
      deadline, remaining: deadline === null ? null : Math.max(0, (deadline - Date.now()) / 1000) });
    if (get().currentStage === s.mission.stages.length) get().finish(true);
  },
  debugAdvance: () => {
    const s = get();
    if (s.status !== 'playing' || s.paused) return;
    set({ debugUsed: true, currentStage: s.currentStage + 1, ingredientFlight: null });
    if (get().currentStage >= s.mission.stages.length) get().finish(true);
  },
  finish: won => {
    const s = get();
    if (s.status !== 'playing' || s.paused) return;
    const rating = won ? brewingRating(s.mission, s.mistakes) : 0;
    const reward = won && !s.debugUsed ? s.mission.stonesReward * rating : 0;
    const completed = won && !s.debugUsed ? [...new Set([...s.completed, s.selectedLevel])] : s.completed;
    const records = won && !s.debugUsed ? { ...s.records, [s.selectedLevel]: Math.max(s.records[s.selectedLevel] || 0, rating) } : s.records;
    const unlocked = new Set(s.unlocked);
    if (won && !s.debugUsed) {
      const facts = { wins: completed.length, rating, mistakes: s.mistakes, difficulty: s.mission.difficulty ?? 1,
        recipes: new Set(completed.map(id => missions[id]?.rewardPotion).filter(Boolean)).size,
        masterRecipes: new Set(Object.entries(records).filter(([,stars])=>stars===3).map(([id])=>missions[id]?.rewardPotion).filter(Boolean)).size,
        timed: s.mission.timeLimit != null, remaining: s.remaining ?? 0 };
      achievements.forEach(a => {
        if (Object.entries(a.conditions).every(([key, rule]) =>
          rule.eq !== undefined ? facts[key] === rule.eq : facts[key] >= rule.min)) unlocked.add(a.id);
      });
    }
    const resultQuality = won ? ['basic','fine','masterwork'][rating - 1] : null;
    const potionInventory = won && !s.debugUsed && s.mission.rewardPotion
      ? addPotionInventory(s.potionInventory, [s.mission.rewardPotion], resultQuality) : s.potionInventory;
    set({ status: won ? 'won' : 'lost', timerFrozen: false, spellCast: null, rating, resultQuality, reward, stones: s.stones + reward, potionInventory,
      heldIngredientId: null, selectedIngredientId: null, stirUntil: 0,
      ingredientFlight: null, ingredientRefills: {},
      completed, records, unlocked: [...unlocked], heatLevel: 0, enemies: [], projectiles: [], selectedEnemyId: null, nextEnemyAt: null, slimeRespawnAt: null });
  },
}), {
  name: 'hpproject-save-v1',
  merge: (saved, current) => ({ ...current, ...saved, ...resolvePotionProfile(saved), ...resolveEquipmentProfile(saved) }),
  onRehydrateStorage: () => state => state?.markProfileInitialized(),
  partialize: s => ({ guide: s.guide, stones: s.stones, unlocked: s.unlocked, records: s.records, completed: s.completed, tutorialProgress: s.tutorialProgress,
    ownedItems: Object.fromEntries(shopItems.filter(item => permanentTypes.includes(item.type)).map(item => [item.id, s.ownedItems.includes(item.id) ? 1 : 0])),
    equippedItems: s.equippedItems, potionInventory: s.potionInventory, mageCards: s.mageCards, firstVisitGranted: s.firstVisitGranted, fireHintSeen: s.fireHintSeen }),
}));

