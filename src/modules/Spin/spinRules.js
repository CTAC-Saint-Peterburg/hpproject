import config from '../../static/spin.json' with { type: 'json' };
export { config as spinConfig };
const sample = random => Math.max(0, Math.min(.999999999, random()));
export function matchSpin(faces, settings = config) {
  const counts = Object.fromEntries(settings.symbols.map(symbol => [symbol, faces.filter(value => value === symbol).length]));
  return settings.rules.find(rule => rule.symbol === 'any' ? Math.max(...Object.values(counts)) >= rule.count : counts[rule.symbol] >= rule.count) ?? null;
}
export function rollSpin(profile, items, potions, random = Math.random, settings = config) {
  const outcome = weightedChoice(settings.outcomes, entry => entry.weight, random);
  const rule = settings.rules.find(entry => entry.id === outcome.ruleId) ?? null;
  const combinations = combinationsFor(settings).get(rule?.id ?? null);
  const faces = [...combinations[Math.floor(sample(random) * combinations.length)]];
  let reward = { kind: 'none' };
  if (rule?.kind === 'stones') reward = { kind: 'stones', amount: rule.amount };
  if (rule?.kind === 'item') {
    const candidates = items.filter(item => item.type === rule.category && !item.default && !profile.ownedItems.includes(item.id) && (!item.requires || profile.ownedItems.includes(item.requires)));
    reward = candidates.length ? { kind: 'item', id: weightedChoice(candidates, item => 1 / Math.max(1, item.price ?? 1), random).id, fallback: settings.duplicateStones }
      : { kind: 'stones', amount: settings.duplicateStones };
  }
  if (rule?.kind === 'potion' && potions.length) reward = { kind: 'potion', id: weightedChoice(potions, potion => 1 / Math.max(1, potion.price ?? 1), random).id, quality: rule.quality };
  return { faces, reward, ruleId: rule?.id ?? null };
}
export function spinTargets(state) {
  if (!state.active || state.paused) return [];
  if (state.phase !== 'spinning') return ['lever'];
  return (state.stopTimes ?? config.stopTimes).map((stop, i) => state.elapsed < stop ? i : null).filter(value => value !== null);
}
export function reelAngleAtRest(symbol) { return Math.max(0, config.symbols.indexOf(symbol)) * Math.PI / 3; }

function weightedChoice(entries, weight, random) {
  let draw = sample(random) * entries.reduce((sum, entry) => sum + weight(entry), 0);
  return entries.find(entry => (draw -= weight(entry)) < 0) ?? entries.at(-1);
}
const combinationCache = new WeakMap();
function combinationsFor(settings) {
  if (combinationCache.has(settings)) return combinationCache.get(settings);
  const groups = new Map();
  for (const a of settings.symbols) for (const b of settings.symbols)
    for (const c of settings.symbols) for (const d of settings.symbols) {
      const faces = [a,b,c,d], key = matchSpin(faces, settings)?.id ?? null;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(faces);
    }
  combinationCache.set(settings, groups); return groups;
}
