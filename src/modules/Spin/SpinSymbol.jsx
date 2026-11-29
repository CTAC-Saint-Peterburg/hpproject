import { theme } from '../../static/theme';
import { createSpinSymbolGeometry, symbolPolygons } from './spinGeometry';

const geometries=Object.fromEntries(Object.keys(symbolPolygons).map(id=>[id,createSpinSymbolGeometry(id)]));
const colors={coin:theme.colors.coin,leaf:theme.colors.health,slime:theme.colors.potSelected,wand:theme.colors.crystalBurn,pot:theme.colors.rune,crystal:theme.colors.crystalFreeze};
export function SpinGlyph({ symbol }) {
  return <group>
    <mesh geometry={geometries[symbol]} dispose={null} raycast={()=>null}>
      <meshBasicMaterial color={colors[symbol]} />
    </mesh>
    {symbol==='coin' && <mesh position={[0,0,.004]} raycast={()=>null}><ringGeometry args={[.12,.17,6]} /><meshBasicMaterial color={theme.colors.arenaWoodLine} /></mesh>}
  </group>;
}
export function SpinSymbolIcon({ symbol }) {
  return <svg viewBox="-.6 -.6 1.2 1.2" className="spin-symbol" aria-hidden="true" style={{color:colors[symbol]}}>
    <g transform="scale(1,-1)" fill="currentColor">{symbolPolygons[symbol].map((points,i)=><polygon key={i} points={points.map(p=>p.join(',')).join(' ')} />)}</g>
    {symbol==='coin' && <circle r=".15" fill="none" stroke="var(--color-arena-wood-line)" strokeWidth=".06" />}
  </svg>;
}
