import { create } from 'zustand';
import { useGameStore } from '../Stores/GameStore';
import { shopItems, potionTypes } from '../../static/themedConfigs';
import { spinState } from './spinState';
export const useSpinStore = create(spinState(() => useGameStore.getState(), shopItems, potionTypes));
