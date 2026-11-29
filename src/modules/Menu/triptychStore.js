import { create } from 'zustand';
import { useGameStore } from '../Stores/GameStore';
import { useDefenseStore } from '../Defense/DefenseStore';
import { beginMenuTransition, finishMenuTransition } from './triptychState';
import { useSpinStore } from '../Spin/SpinStore';

export const useTriptychStore = create(set => ({ phase: 'closed', setPhase: phase => set({ phase }) }));
export const openTriptych = () => {
  useSpinStore.getState().setPaused(true);
  return beginMenuTransition(useGameStore.getState(), useDefenseStore.getState(), useTriptychStore.getState());
};
export const finishTriptych = () => {
  if (useTriptychStore.getState().phase === 'opening') useSpinStore.getState().exit();
  return finishMenuTransition(useGameStore.getState(), useDefenseStore.getState(), useTriptychStore.getState());
};
