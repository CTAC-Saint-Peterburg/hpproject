import SlimeRunes from '../Enemies/SlimeRunes';
import TemperatureIndicator from '../Pot/TemperatureIndicator';
import StirringIndicator from '../Pot/StirringIndicator';
import SelectionSparks from '../Input/SelectionSparks';
import { pointerPoint } from '../Input/pointerInput';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../Stores/GameStore';
import { exercises } from './guideState';
import { theme } from '../../static/theme';
import { spellLessons } from '../../static/spellLessons';
import { recognizeGesture } from '../Recognaizer/recognaizer';
import { createPointerInput } from '../Input/pointerInput';
import HandWand from '../Wand/HandWand';
import BestiaryModel from '../Menu/BestiaryModel';
import CauldronModel from '../Pot/CauldronModel';
import FloatingMenuBook from '../Menu/FloatingMenuBook';
import MagicGestureTrail from '../Gestures/MagicGestureTrail';
import './Guide.css';

const targets = ['pot','pot','pot','ingredient','enemycold','enemyslime'];
function Workshop({page,count,chosen,onPick,held,effects}) {
  const {viewport} = useThree();
  const {t} = useTranslation();
  const pot=useRef(), lastCount=useRef(count), sway=useRef(0);
  useFrame((_,dt)=>{
    if(lastCount.current!==count){sway.current=page===2?.95:0;lastCount.current=count;}
    sway.current=Math.max(0,sway.current-dt);
    pot.current.rotation.z=Math.sin(sway.current*18)*sway.current*.14;
  });
  const side = viewport.width * .28;
  const pick = id => event => {event.stopPropagation();onPick(id);};
  return <>
    <ambientLight intensity={2}/><directionalLight position={[2,4,5]} intensity={3}/>
    <group ref={pot} rotation={[.22,0,0]} onClick={pick('pot')}>
      <CauldronModel color={theme.colors.potDefault} selected={chosen==='pot'} warmth={page===0?count/3:page===1?1-count/3:0}/>
    </group>
    {page===3 && <>
      <mesh position={[side,-.42,0]}><boxGeometry args={[1.45,.16,.9]}/><meshStandardMaterial color={theme.colors.roomWoodDark}/></mesh>
      <mesh position={[-side,0,-.12]}><boxGeometry args={[viewport.width*.22,1,.12]}/><meshStandardMaterial color={theme.colors.roomWoodDark}/></mesh>
      <Html center position={[-side,0,0]}><div className="guide-board">{t('ingredients.1')} ×1</div></Html>
      {count<2 && <group rotation={[.34,0,0]} position={count===1?[held.x*viewport.width/2,held.y*viewport.height/2,.2]:[side,0,0]} onClick={pick('ingredient')}>
        <BestiaryModel model={{kind:'ingredient',id:1}}/>{chosen==='ingredient' && <SelectionSparks radius={.75} height={.45} color={theme.colors.potSelected}/>}
      </group>}
    </>}
    {page===4 && ['enemycold','enemyfire'].map((type,i)=>count<=i && <group key={type} position={[i?side:-side,0,0]} onClick={pick(type)}>
      <BestiaryModel model={{kind:'brewingEnemy',type}}/>{chosen===type && <SelectionSparks radius={.52} height={.65} color={theme.colors.potSelected}/>}</group>)}
    {page===5 && count<3 && <group position={[0,0,1]} onClick={pick('enemyslime')}><BestiaryModel model={{kind:'brewingEnemy',type:'enemyslime'}}/>{chosen==='enemyslime' && <SelectionSparks radius={1.1} height={.7} color={theme.colors.potSelected}/>}<Html center position={[0,-.96,0]} style={{pointerEvents:'none'}}><SlimeRunes spells={exercises[5].slice(count)}/></Html></group>}
    <HandWand getEffectState={()=>effects.current}/><FloatingMenuBook/>
  </>;
}

function Practice({page}) {
  const {t}=useTranslation();
  const guide=useGameStore(s=>s.guide), count=guide.counts[page];
  const expected=exercises[page][count], target=page===4 && count===1?'enemyfire':targets[page];
  const [chosen,setChosen]=useState(null), [message,setMessage]=useState('');
  const [stroke,setStroke]=useState([]), [held,setHeld]=useState({x:.56,y:.15});
  const callbacks=useRef({}), suppressed=useRef(false);
  const input=useRef(null), effects=useRef({status:'playing',paused:false,spellCast:null});
  useEffect(()=>{
    input.current=createPointerInput({
    onStroke:setStroke, onSuppressClick:value=>{suppressed.current=value;},
    onCast:data=>callbacks.current.cast(data),
    isDragStart:(p,e,rect)=>callbacks.current.nearHeld(p,rect),
    onDrag:p=>callbacks.current.move(p),
    });
    const cancel=()=>input.current?.reset();
    window.addEventListener('blur',cancel);
    return ()=>{window.removeEventListener('blur',cancel);cancel();};
  },[]);
  function cast({points,aspectRatio}) {
    if(!expected)return;
    const spell=recognizeGesture(points,{aspectRatio,minExtent:.075,threshold:.42});
    if(spell){
      const offset=2 * 7 * Math.tan(21*Math.PI/180)*aspectRatio*.28;
      const x=chosen==='enemycold'?-offset:chosen==='ingredient'||chosen==='enemyfire'?offset:0;
      const event={sequence:(effects.current.spellCast?.sequence??0)+1,spellId:spell,target:{kind:'world',position:[x,0,.4]}};
      effects.current.spellCast=event;
      useGameStore.setState({guideCast:event});
    }
    if(chosen!==target){setMessage('display.selectTarget');return;}
    if(spell!==expected){setMessage('training.failed');return;}
    useGameStore.getState().guideAction(spell);setMessage('');
  }
  function move(p) {
    if(expected!=='deliver')return;
    setHeld(p);
    if(Math.hypot(p.x,p.y)<.13)useGameStore.getState().guideAction('deliver');
  }
  function near(p,x,y,rect,radius) {
    return p && Math.hypot((p.x-x)*rect.width/2,(p.y-y)*rect.height/2)<=Math.max(25,rect.height*radius);
  }
  function nearHeld(p,rect){return expected==='deliver' && near(p,held.x,held.y,rect,.11);}
  function tap(p,rect){
    const choices=page===4?[[-.56,'enemycold'],[.56,'enemyfire']].slice(count):
      page===3?[[.56,'ingredient'],[0,'pot']]:[[0,page===5?'enemyslime':'pot']];
    const hit=choices.find(([x,id])=>near(p,x,0,rect,(id==='pot'||id==='enemyslime') ? .18 : .11));
    if(hit){setChosen(hit[1]);setMessage('');}
  }
  useLayoutEffect(()=>{callbacks.current={cast,move,nearHeld};});
  const initialCount=useRef(count);
  useEffect(()=>{
    if(expected!==undefined || initialCount.current===count || page===exercises.length-1)return;
    const timer=setTimeout(()=>useGameStore.getState().guidePage(page+1),1400);
    return ()=>clearTimeout(timer);
  },[count,expected,page]);
  const lesson=spellLessons.find(item=>item.id===expected);
  const rect=e=>e.currentTarget.getBoundingClientRect();
  return <section className="guide">
    <div className="guide-world" onPointerDown={e=>{if(input.current?.down(e,rect(e)))e.target.setPointerCapture?.(e.pointerId);}}
      onPointerMove={e=>input.current?.move(e,rect(e))} onPointerUp={e=>{
        const bounds=rect(e);
        if(input.current?.up(e,bounds) && !suppressed.current)tap(pointerPoint(e,bounds),bounds);
      }}
      onPointerCancel={e=>input.current?.cancel(e)} onLostPointerCapture={e=>input.current?.cancel(e)}>
      <Canvas camera={{position:[0,0,7],fov:42}} dpr={[1,1.5]}>
        <Workshop effects={effects} page={page} count={count} held={held} chosen={chosen} onPick={id=>{if(!suppressed.current){setChosen(id);setMessage('');}}}/>
      </Canvas><MagicGestureTrail points={stroke}/>
    </div>
    <nav className="guide-nav"><button disabled={!page} aria-label={t('mode.previous')} onClick={()=>useGameStore.getState().guidePage(page-1)}>‹</button>
      <strong>{page+1}/{exercises.length} · {t('guide.step'+page)}</strong>
      <button disabled={page===exercises.length-1} aria-label={t('mode.next')} onClick={()=>useGameStore.getState().guidePage(page+1)}>›</button></nav>
    {lesson && <svg key={expected} className="guide-glyph" viewBox="0 0 1 1" aria-label={t(lesson.name)}>
      <polyline points={lesson.points.map(p=>p.join(',')).join(' ')} pathLength="1"/>
      <circle cx={lesson.points[0][0]} cy={lesson.points[0][1]} r=".045"/>
    </svg>}
    {page<=2 && <div className="brewing-meters guide-meters">{page===2?<StirringIndicator value={count*25}/>:<TemperatureIndicator value={20+30*(page===1?3-count:count)}/>}</div>}
    <div className="guide-caption" aria-live="polite">
      {expected===undefined ? guide.completed?t('guide.reward'):t('guide.done') : t(page===0&&count?'guide.more':expected==='deliver'?'guide.deliver':'guide.hint'+page)}
      {page<3 && (count>0||page===1) && <strong>{page===2?count*25+'%':'🔥 '+(page===1?3-count:count)+'/3'}</strong>}
      {expected!==undefined && <small>{message?t(message):chosen===target && lesson?t(lesson.name):''}</small>}
    </div>
  </section>;
}
export default function GuideScene(){
  const page=useGameStore(s=>s.guide.page);
  return <Practice key={page} page={page}/>;
}
