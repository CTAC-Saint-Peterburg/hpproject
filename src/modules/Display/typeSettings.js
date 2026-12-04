import {create} from 'zustand';
import {persist} from 'zustand/middleware';

export const groups = {menu:['menuText'], brewing:['brewHints','recipe','brewIcons'], defense:['arenaHints','arenaLabels','arenaIcons']};
export const offsets = [-4,-2,0,2,4];
const defaults = Object.fromEntries(Object.values(groups).flat().map(key=>[key,0]));
export const useTypeSettings = create(persist(set=>({
  sizes:defaults,
  change:(key,value)=>{if(Object.keys(defaults).includes(key) && offsets.includes(value))set(s=>({sizes:{...s.sizes,[key]:value}}));},
}),{name:'hpproject-type-v1',partialize:s=>({sizes:s.sizes}),
  merge:(saved,current)=>({...current,sizes:Object.fromEntries(Object.keys(defaults).map(key=>[key,offsets.includes(saved?.sizes?.[key])?saved.sizes[key]:0]))})
}));
