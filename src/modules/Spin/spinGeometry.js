import { CylinderGeometry, Shape, ShapeGeometry } from 'three';
export const symbolPolygons = {
  coin: [Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4)*.42,Math.sin(i*Math.PI/4)*.42])],
  leaf: [[[-.35,-.35],[-.4,.05],[-.2,.4],[.2,.47],[.38,.25],[.25,-.1],[0,-.35]], [[-.32,-.45],[-.28,-.45],[.22,.3],[.15,.3]]],
  slime: [[[-.45,-.15],[-.36,.12],[-.2,.25],[.08,.12],[.26,.38],[.43,.25],[.46,-.05],[.25,-.32],[-.18,-.35]]],
  wand: [[[-.4,-.38],[-.28,-.46],[.3,.24],[.18,.32]], [[.25,.5],[.3,.34],[.48,.28],[.31,.22],[.25,.05],[.2,.22],[.03,.28],[.2,.34]]],
  pot: [[[-.38,.23],[.38,.23],[.44,-.12],[.25,-.35],[-.25,-.35],[-.44,-.12]], [[-.42,.3],[.42,.3],[.42,.19],[-.42,.19]], [[-.27,-.3],[-.13,-.3],[-.2,-.48],[-.35,-.48]], [[.13,-.3],[.27,-.3],[.35,-.48],[.2,-.48]]],
  crystal: [[[0,.5],[.35,.12],[.18,-.35],[0,-.5],[-.18,-.35],[-.35,.12]]],
};
export function createSpinSymbolGeometry(symbol) {
  return new ShapeGeometry(symbolPolygons[symbol].map(points => {
    const shape = new Shape();points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();return shape;
  }));
}
export function createReelGeometry() {
  const geometry = new CylinderGeometry(1,1,.94,6,1,false,Math.PI/6);
  geometry.rotateZ(Math.PI/2);geometry.computeBoundingBox();return geometry;
}
export function writeSpinParticles(positions, time) {
  for(let i=0;i<positions.length/3;i++) {
    const angle=i*2.39996+time*(.09+(i%3)*.025);
    positions[i*3]=Math.cos(angle)*(2.7+(i%4)*.13);
    positions[i*3+1]=Math.sin(angle)*(1.4+(i%5)*.1);
    positions[i*3+2]=Math.sin(i*1.8+time*.18)*.6+.35;
  }
}
