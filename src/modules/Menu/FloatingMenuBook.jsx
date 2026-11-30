import { useThree } from '@react-three/fiber';
import { Billboard, Html } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import TriptychModel from './TriptychModel';
import { openTriptych } from './triptychStore';
import { useReducedMotion } from './useReducedMotion';

export default function FloatingMenuBook() {
  const { camera, viewport, size }=useThree(),{t}=useTranslation();
  const reduced=useReducedMotion(),view=viewport.getCurrentViewport(camera,[0,0,0]);
  return <Billboard position={[view.width*.43,camera.position.y+view.height*.34,0]}>
    <group scale={view.height/size.height*80/3.2}><TriptychModel reduced={reduced}/></group>
    <Html center zIndexRange={[20,15]}><button className="scene-control scene-menu-compact" aria-label={t('menu.return')}
      onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();openTriptych();}}>menu</button></Html>
  </Billboard>;
}
