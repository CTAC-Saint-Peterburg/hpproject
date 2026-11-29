import { spinConfig, rollSpin, spinTargets } from './spinRules.js';

// The outcome is sampled once. Spells only update visual effects, never faces/reward.
export function spinState(profile, items, potions, random = Math.random) {
  return (set, get) => ({
    active: false, phase: 'idle', paused: false, serial: 0, elapsed: 0, lastTick: null,
    stopTimes: [...spinConfig.stopTimes], error: null, selected: null, pending: null, result: null, effects: {}, castSequence: 0, spellId: null,
    enter: () => set({ error: null, active: true, phase: 'idle', paused: false, elapsed: 0, lastTick: null, selected: null, pending: null, result: null, effects: {} }),
    exit: () => set({ active: false, phase: 'idle', paused: false, pending: null, result: null, selected: null, effects: {}, lastTick: null }),
    setPaused: paused => { if (get().active) set({ paused, lastTick: null }); },
    pull: () => {
      const state = get();
      if (!state.active || state.paused || state.phase === 'spinning') return false;
      if (!profile().paySpin(spinConfig.cost)) { set({ error: 'shop.insufficient' }); return false; }
      const pending = rollSpin(profile(), items, potions, random);
      set({ error: null, stopTimes: [...spinConfig.stopTimes], phase: 'spinning', serial: state.serial + 1, elapsed: 0, lastTick: null, pending, result: null, selected: null, effects: {} });
      return true;
    },
    select: selected => { if (selected === null || spinTargets(get()).includes(selected)) set({ selected }); },
    nextTarget: () => {
      const targets = spinTargets(get());
      if (targets.length) set({ selected: targets[(targets.indexOf(get().selected) + 1) % targets.length] });
    },
    cast: spellId => {
      const state = get();
      if (!state.active || state.paused || !Number.isInteger(spellId) || spellId < 1 || spellId > 10) return false;
      set({ castSequence: state.castSequence + 1, spellId });
      if (state.selected === 'lever') return get().pull();
      if (![1, 2].includes(spellId) || !spinTargets(state).includes(state.selected) || typeof state.selected !== 'number') return false;
      const stopTimes = [...state.stopTimes];
      stopTimes[state.selected] = spellId === 2 ? state.elapsed
        : Math.min(spinConfig.duration + spinConfig.maxExtraSeconds, stopTimes[state.selected] + spinConfig.fireExtraSeconds);
      set({ stopTimes, selected: spellId === 2 ? null : state.selected, effects: { ...state.effects, [state.selected]: { spellId, until: state.elapsed + spinConfig.effectSeconds } } });
      return true;
    },
    tick: now => {
      const state = get();
      if (!state.active || state.paused || state.phase !== 'spinning' || !Number.isFinite(now)) return;
      if (state.lastTick === null) { set({ lastTick: now }); return; }
      const finishAt = Math.max(...state.stopTimes);
      const elapsed = Math.min(finishAt, state.elapsed + Math.max(0, Math.min(.1, (now - state.lastTick) / 1000)));
      if (elapsed >= finishAt - 1e-8) {
        // Close the transaction before notifying the persistent profile.
        const pending = state.pending;
        set({ elapsed: finishAt, phase: 'revealed', selected: null, pending: null, lastTick: now });
        const reward = profile().grantSpinReward(pending.reward);
        set({ result: { ...pending, reward } });
      } else {
        const selected = typeof state.selected === 'number' && elapsed >= state.stopTimes[state.selected] ? null : state.selected;
        set({ elapsed, lastTick: now, selected });
      }
    },
  });
}
