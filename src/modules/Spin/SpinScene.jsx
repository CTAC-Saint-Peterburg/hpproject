import { useEffect, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Billboard, Html } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import CastleRoom from '../Room/CastleRoom';
import TriptychModel from '../Menu/TriptychModel';
import { openTriptych } from '../Menu/triptychStore';
import { useReducedMotion } from '../Menu/useReducedMotion';
import { HintToggle } from '../Menu/HintControls';
import { useHintVisibility } from '../Menu/useHintVisibility';
import AutoSelectButton from '../Input/AutoSelectButton';
import { useInputStore } from '../Input/inputStore';
import { createPointerInput } from '../Input/pointerInput';
import { recognizeGesture } from '../Recognaizer/recognaizer';
import MagicGestureTrail from '../Gestures/MagicGestureTrail';
import { requestTarget } from '../Display/requestTarget';
import SpellHint from '../Pot/SpellHint';
import CurrencyCoin from '../Menu/CurrencyCoin';
import { useGameStore } from '../Stores/GameStore';
import { shopItems, potionTypes } from '../../static/themedConfigs';
import { useSpinStore } from './SpinStore';
import { spinConfig } from './spinRules';
import SpinMachine from './SpinMachine';
import { SpinSymbolIcon } from './SpinSymbol';
import './Spin.css';

function SpinBook() {
  const { camera, viewport, size }=useThree(),{t}=useTranslation();
  const reduced=useReducedMotion(),view=viewport.getCurrentViewport(camera,[0,0,0]);
  return <Billboard position={[view.width*.43,camera.position.y+view.height*.34,0]}>
    <group scale={view.height/size.height*80/3.2}><TriptychModel reduced={reduced}/></group>
    <Html center zIndexRange={[20,15]}><button className="scene-control scene-menu-compact" aria-label={t('menu.return')}
      onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();openTriptych();}}>menu</button></Html>
  </Billboard>;
}
function rewardText(t,reward) {
  if(!reward||reward.kind==='none')return t('spin.noPrize');
  if(reward.kind==='stones')return t('spin.stonesPrize',{value:reward.amount});
  if(reward.kind==='item')return t('spin.itemPrize',{item:t(shopItems.find(i=>i.id===reward.id)?.name)});
  return t('spin.potionPrize',{item:t(potionTypes.find(i=>i.id===reward.id)?.name),quality:t('potion.quality.'+reward.quality)});
}
export default function SpinScene() {
  const s=useSpinStore(),{t}=useTranslation(),stones=useGameStore(state=>state.stones);
  const reduced=useReducedMotion(),[hints,toggleHints]=useHintVisibility('spin');
  const [stroke,setStroke]=useState([]),input=useRef(null),gestureRef=useRef({suppressed:false,pointerId:null});
  const capture=useRef(null),mode=useInputStore(state=>state.mode);
  useEffect(()=>{
    input.current=createPointerInput({
      getMode:()=>useInputStore.getState().mode,
      isEnabled:()=>useSpinStore.getState().active&&!useSpinStore.getState().paused,
      onStroke:setStroke,
      onCast:({points,aspectRatio})=>{
        const spell=recognizeGesture(points,{aspectRatio});if(!spell)return;
        const state=useSpinStore.getState();if(state.selected===null)requestTarget();state.cast(spell);
      },
      onSuppressClick:(suppressed,pointerId)=>{gestureRef.current={suppressed,pointerId};},
    });
    return()=>{input.current?.reset();input.current=null;};
  },[]);
  useEffect(()=>{
    const reset=()=>{input.current?.reset();const held=capture.current;capture.current=null;if(held?.target.hasPointerCapture?.(held.id))held.target.releasePointerCapture(held.id);};
    reset();window.addEventListener('blur',reset);
    return()=>{window.removeEventListener('blur',reset);reset();};
  },[s.paused,mode]);
  useEffect(()=>{
    const timer=setInterval(()=>useSpinStore.getState().tick(Date.now()),25);
    const visibility=()=>{if(document.hidden)useSpinStore.getState().setPaused(true);};
    const key=e=>{
      if(e.repeat||e.target.isContentEditable||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
      if(e.code==='Escape')openTriptych();
      if(e.code==='KeyP')useSpinStore.getState().setPaused(!useSpinStore.getState().paused);
    };
    document.addEventListener('visibilitychange',visibility);window.addEventListener('keydown',key);
    return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('keydown',key);};
  },[]);
  const release=()=>{const held=capture.current;capture.current=null;if(held?.target.hasPointerCapture?.(held.id))held.target.releasePointerCapture(held.id);};
  return <section className="spin-game">
    <div className="spin-canvas" onPointerDown={e=>{
      if(input.current?.down(e,e.currentTarget.getBoundingClientRect())){e.target.setPointerCapture?.(e.pointerId);capture.current={target:e.target,id:e.pointerId};}
    }} onPointerMove={e=>input.current?.move(e,e.currentTarget.getBoundingClientRect())}
    onPointerUp={e=>{if(input.current?.getSession()?.id===e.pointerId){input.current.up(e,e.currentTarget.getBoundingClientRect());release();}}}
    onPointerCancel={e=>{if(input.current?.cancel(e))release();}} onLostPointerCapture={e=>input.current?.cancel(e)}>
      <Canvas camera={{position:[0,.35,7.6],fov:42}} dpr={[1,1.5]}>
        <CastleRoom furniture={false}/>
        <group position={[.5,.5,0]}><SpinMachine gestureRef={gestureRef} reduced={reduced}/></group>
        <SpinBook/>
      </Canvas>
      <MagicGestureTrail points={stroke} paused={s.paused} enabled/>
    </div>
    <aside className="spin-combinations"><h2>{t('spin.combinations')}</h2>
      {spinConfig.rules.map(rule=><div className={'spin-combo'+(s.result?.ruleId===rule.id?' is-win':'')} key={rule.id}>
        <span>{rule.symbol==='any'?t('spin.any'):<SpinSymbolIcon symbol={rule.symbol}/>} ×{rule.count}</span>
        <span>{rule.kind==='item'?t('spin.symbol.'+rule.category):rule.kind==='potion'?t('spin.potionShort')+' '+(rule.quality==='fine'?'★★':'★★★'):rule.amount+' '+t('hud.stones')}</span>
      </div>)}<small>{t('spin.bestOnly',{value:spinConfig.duplicateStones})}</small>
    </aside>
    <div className="spin-wallet"><CurrencyCoin/> {stones}</div>
    <div className={'spin-runes periodic-hint'+(s.paused?' hint-paused':'')}>
      <div className="pot-rune pot-rune-heat"><SpellHint spellId={1} labelKey="spin.faster"/><span>{t('spin.faster')}</span></div><div className="pot-rune pot-rune-cool"><SpellHint spellId={2} labelKey="spin.slower"/><span>{t('spin.slower')}</span></div>
    </div>
    <div className="spin-feedback" role="status">{s.error?t(s.error):s.phase==='revealed'?rewardText(t,s.result?.reward):s.phase==='spinning'?t('spin.spinning'):t('spin.pull',{cost:spinConfig.cost})}
      {s.selected!==null&&<small>{t(s.selected==='lever'?'spin.selectedLever':'spin.selectedReel',{value:Number(s.selected)+1})}</small>}
    </div>
    <p className="spin-help" id="spin-help" hidden={!hints}>{t('spin.help')}</p>
    <HintToggle visible={hints} onToggle={toggleHints} panelId="spin-help"/>
    <AutoSelectButton onSelect={s.nextTarget} disabled={s.paused}/>
    {s.paused&&<div className="spin-paused"><p>{t('arena.paused')}</p><button onClick={()=>s.setPaused(false)}>{t('arena.resume')}</button></div>}
  </section>;
}
