import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, DynamicDrawUsage } from 'three';
import { theme } from '../../static/theme';
import { useSpinStore } from './SpinStore';
import { spinConfig, reelAngleAtRest } from './spinRules';
import { createReelGeometry, writeSpinParticles } from './spinGeometry';
import { SpinGlyph } from './SpinSymbol';
import { isSelectionClick } from '../Input/selectionClick';
import TouchHitArea from '../Input/TouchHitArea';

const geometry=createReelGeometry(), TAU=Math.PI*2;
const ignore=()=>null;
const elapsedAtFrame=s=>s.elapsed+(s.phase==='spinning'&&!s.paused&&s.lastTick!==null?Math.min(.05,Math.max(0,(Date.now()-s.lastTick)/1000)):0);
function Reel({ index, preview, gestureRef, reduced }) {
  const root=useRef(), material=useRef(), motion=useRef({serial:-1,from:null,to:0});
  const selected=useSpinStore(s=>!preview&&s.selected===index);
  useFrame((_,rawDelta)=>{
    const s=useSpinStore.getState(),delta=Math.min(.05,rawDelta), t=elapsedAtFrame(s);
    if(preview) { if(!reduced)root.current.rotation.x+=delta*.15;return; }
    if(s.paused)return;
    if(motion.current.serial!==s.serial){motion.current={serial:s.serial,from:null,to:0};}
    const effect=s.effects[index], spell=effect?.until>t?effect.spellId:null;
    material.current.emissive.set(spell===1?theme.colors.crystalBurn:spell===2?theme.colors.crystalFreeze:theme.colors.button);
    material.current.emissiveIntensity=spell?.6:.08;
    if(s.phase==='revealed'&&s.result)root.current.rotation.x=reelAngleAtRest(s.result.faces[index]);
    if(s.phase!=='spinning'||!s.pending)return;
    const stop=s.stopTimes[index], settle=stop-spinConfig.settleSeconds;
    if(motion.current.stop!==stop){motion.current.from=null;motion.current.stop=stop;}
    const target=reelAngleAtRest(s.pending.faces[index]);
    if(t>=stop){root.current.rotation.x=target;return;}
    if(reduced){ if(t>=stop)root.current.rotation.x=target;return; }
    if(t<settle){
      const multiplier=spell===1?spinConfig.fireMultiplier:1;
      root.current.rotation.x+=delta*spinConfig.visualSpeed*multiplier;
    } else {
      if(motion.current.from===null){
        motion.current.from=root.current.rotation.x;
        motion.current.to=target+Math.ceil((motion.current.from-target)/TAU)*TAU+TAU;
      }
      const progress=Math.min(1,Math.max(0,(t-settle)/spinConfig.settleSeconds));
      root.current.rotation.x=motion.current.from+(motion.current.to-motion.current.from)*(1-Math.pow(1-progress,3));
    }
  });
  return <group position={[(index-1.5)*1.1,0,0]}>
    <group ref={root} rotation={[index*Math.PI/3,0,0]} onClick={event=>{
      if(preview||!isSelectionClick(event,gestureRef?.current))return;
      event.stopPropagation();useSpinStore.getState().select(index);
    }}>
      <mesh geometry={geometry} dispose={null}><meshStandardMaterial ref={material} color={theme.colors.button} roughness={.65} metalness={.2} flatShading /></mesh>
      {spinConfig.symbols.map((symbol,i)=><group key={symbol} position={[0,Math.sin(i*Math.PI/3)*.878,Math.cos(i*Math.PI/3)*.878]} rotation={[-i*Math.PI/3,0,0]} scale={.72}><SpinGlyph symbol={symbol} /></group>)}
    </group>
    {selected&&<mesh geometry={geometry} dispose={null} scale={1.06} raycast={ignore}><meshBasicMaterial color={theme.colors.runeStart} wireframe /></mesh>}
  </group>;
}
function MachineParticles({ preview, reduced }) {
  const points=useRef(), clock=useRef(0);
  const arrays=useMemo(()=>{
    const positions=new Float32Array(64*3),colors=new Float32Array(64*3);
    const palette=[theme.colors.rune,theme.colors.crystalBurn,theme.colors.crystalFreeze,theme.colors.potSelected,theme.colors.crystal];
    for(let i=0;i<64;i++)new Color(palette[i%palette.length]).toArray(colors,i*3);
    writeSpinParticles(positions,0);return {positions,colors};
  },[]);
  useFrame((_,delta)=>{
    const s=useSpinStore.getState();if(!preview&&s.paused)return;
    if(!reduced)clock.current+=Math.min(delta,.05);
    writeSpinParticles(arrays.positions,clock.current);
    points.current.geometry.setDrawRange(0,!preview&&s.phase==='spinning'?64:16);
    points.current.geometry.attributes.position.needsUpdate=true;
  });
  return <points ref={points} raycast={ignore} frustumCulled={false}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[arrays.positions,3]} usage={DynamicDrawUsage}/><bufferAttribute attach="attributes-color" args={[arrays.colors,3]}/></bufferGeometry>
    <pointsMaterial vertexColors size={preview?2:3.5} sizeAttenuation={false} transparent opacity={.7} depthWrite={false}/>
  </points>;
}
export default function SpinMachine({ preview=false, gestureRef, reduced=false }) {
  const root=useRef(),lever=useRef(),clock=useRef(0);
  const selected=useSpinStore(s=>!preview&&s.selected==='lever');
  useFrame((_,delta)=>{
    const s=useSpinStore.getState();if(!preview&&s.paused)return;
    if(!reduced)clock.current+=Math.min(delta,.05);
    const spinning=!preview&&s.phase==='spinning';
    root.current.scale.setScalar(reduced?1:1+Math.sin(clock.current*(spinning?6:1.2))*(spinning?.035:.006));
    const target=spinning?1.2:0;
    lever.current.rotation.x+= (target-lever.current.rotation.x)*Math.min(1,delta*7);
  });
  return <group ref={root}>
    {[-1,1].map(side=><mesh key={side} position={[side*2.32,0,0]}><boxGeometry args={[.28,2.35,1.7]}/><meshStandardMaterial color={theme.colors.roomWoodDark} roughness={.8}/></mesh>)}
    <mesh position={[0,-1.25,0]}><boxGeometry args={[4.95,.18,1.8]}/><meshStandardMaterial color={theme.colors.coinBorder}/></mesh>
    {[0,1,2,3].map(index=><Reel key={index} index={index} preview={preview} gestureRef={gestureRef} reduced={reduced}/>)}
    <group position={[2.95,-.6,0]} onClick={event=>{
      if(preview||!isSelectionClick(event,gestureRef?.current))return;
      event.stopPropagation();useSpinStore.getState().pull();
    }}>
      <mesh position={[-.25,0,0]}><boxGeometry args={[.8,.22,.22]}/><meshStandardMaterial color={theme.colors.coinBorder}/></mesh>
      <group ref={lever}>
        <mesh position={[0,.7,0]}><boxGeometry args={[.16,1.4,.16]}/><meshStandardMaterial color={selected?theme.colors.runeStart:theme.colors.coinBorder}/></mesh>
        <mesh position={[0,1.4,0]}><octahedronGeometry args={[.38,0]}/><meshStandardMaterial color={theme.colors.crystal} emissive={theme.colors.crystal} emissiveIntensity={selected?.8:.15}/></mesh>
        {!preview&&<TouchHitArea position={[0,.9,0]} size={52}/>}
      </group>
    </group>
    <MachineParticles preview={preview} reduced={reduced}/>
  </group>;
}
