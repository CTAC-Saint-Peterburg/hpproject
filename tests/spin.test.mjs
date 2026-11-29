import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from 'zustand/vanilla';
import { spinState } from '../src/modules/Spin/spinState.js';
import { spinConfig, rollSpin, matchSpin, spinTargets, reelAngleAtRest } from '../src/modules/Spin/spinRules.js';
import { createReelGeometry, createSpinSymbolGeometry, writeSpinParticles } from '../src/modules/Spin/spinGeometry.js';
import { isGameplayScreen } from '../src/modules/Display/screenMode.js';

const items=[{id:'wand_a',type:'wand'},{id:'wand_b',type:'wand'},{id:'pot_a',type:'pot'},{id:'crystal_a',type:'crystal'}];
function fixture(random=()=>0) {
  const rewards=[],profile={stones:600,ownedItems:[],paySpin:amount=>{if(profile.stones<amount)return false;profile.stones-=amount;return true;},grantSpinReward:reward=>{rewards.push(reward);return reward;}};
  const store=createStore(spinState(()=>profile,items,[{id:'frost'}],random));
  const s=()=>store.getState();s().enter();
  let now=0;
  const advance=seconds=>{s().tick(now);for(let i=0;i<Math.round(seconds*40);i++){now+=25;s().tick(now);}};
  return {s,store,rewards,advance,profile};
}
test('all 1296 outcomes have deterministic ordered matching; only the best rule pays',()=>{
  for(const a of spinConfig.symbols)for(const b of spinConfig.symbols)for(const c of spinConfig.symbols)for(const d of spinConfig.symbols){
    const faces=[a,b,c,d],rule=matchSpin(faces);
    assert.equal(matchSpin([...faces].reverse())?.id,rule?.id);
    if(rule) assert.ok(rule.symbol==='any'?faces.filter(x=>x===a).length>=rule.count||faces.filter(x=>x===b).length>=rule.count||faces.filter(x=>x===c).length>=rule.count||faces.filter(x=>x===d).length>=rule.count:faces.filter(x=>x===rule.symbol).length>=rule.count);
  }
  assert.equal(matchSpin(['coin','coin','coin','coin']).id,'coins4');
  assert.equal(matchSpin(['leaf','leaf','leaf','leaf']).id,'leaf4');
  assert.equal(matchSpin(['coin','leaf','wand','pot']),null);
});
test('paid spin fixes outcome once, fire extends only one reel, ice stops it immediately',()=>{
  let calls=0;const f=fixture(()=>{calls++;return .89;});
  assert.equal(f.s().pull(),true);assert.equal(f.profile.stones,540);
  const pending=structuredClone(f.s().pending),draws=calls;
  assert.equal(f.s().pull(),false);assert.equal(f.profile.stones,540);
  f.s().select(3);f.s().cast(1);
  assert.deepEqual(f.s().stopTimes,[9.1,9.4,9.7,12]);
  f.advance(10);assert.equal(f.rewards.length,0);assert.deepEqual(spinTargets(f.s()),[3]);
  f.s().cast(2);assert.deepEqual(spinTargets(f.s()),[]);
  assert.equal(calls,draws);assert.deepEqual(f.s().pending,pending);
  f.advance(.025);assert.equal(f.s().phase,'revealed');assert.equal(f.rewards.length,1);
  assert.equal(f.rewards[0].amount,500);assert.deepEqual(f.s().result.faces,pending.faces);
  f.advance(20);assert.equal(f.rewards.length,1);
});
test('insufficient funds do not draw or start; base spin ends at ten seconds',()=>{
  const f=fixture();f.profile.stones=59;assert.equal(f.s().pull(),false);
  assert.equal(f.s().pending,null);assert.equal(f.profile.stones,59);
  f.profile.stones=60;assert.equal(f.s().pull(),true);assert.equal(f.profile.stones,0);
  f.advance(9.975);assert.equal(f.rewards.length,0);f.advance(.025);assert.equal(f.rewards.length,1);
});
test('freezing all reels finishes early, repeated fire has a finite limit',()=>{
 const f=fixture();f.s().pull();f.advance(1);
 for(let i=0;i<4;i++){f.s().select(i);for(let j=0;j<20;j++)f.s().cast(1);assert.equal(f.s().stopTimes[i],16);f.s().cast(2);}
 f.advance(.025);assert.equal(f.s().phase,'revealed');assert.equal(f.rewards.length,1);
});
test('selection excludes stopped reels; idle auto-select chooses the lever and casting starts it',()=>{
  const f=fixture();assert.deepEqual(spinTargets(f.s()),['lever']);
  f.s().select(0);assert.equal(f.s().selected,null);
  f.s().nextTarget();assert.equal(f.s().selected,'lever');f.s().cast(3);
  assert.equal(f.s().phase,'spinning');f.s().nextTarget();assert.equal(f.s().selected,0);
  f.advance(9.2);assert.equal(f.s().selected,null);assert.deepEqual(spinTargets(f.s()),[1,2,3]);
  f.s().select(0);assert.equal(f.s().selected,null);f.s().nextTarget();assert.equal(f.s().selected,1);
});
test('pause freezes timing and exit discards an unfinished paid spin without awarding it',()=>{
  const f=fixture();f.s().pull();f.advance(2);f.s().setPaused(true);f.advance(20);
  assert.ok(Math.abs(f.s().elapsed-2)<1e-6);assert.deepEqual(spinTargets(f.s()),[]);
  f.s().setPaused(false);f.advance(1);assert.ok(Math.abs(f.s().elapsed-3)<1e-6);
  f.s().exit();f.advance(10);assert.equal(f.rewards.length,0);assert.equal(f.s().pending,null);
  assert.equal(isGameplayScreen(false,'idle','idle','open',true),true);
  assert.equal(isGameplayScreen(false,'idle','idle','opening',true),false);
});
test('owned item categories pay the configured fallback and potion quality is fixed at draw time',()=>{
  const owned={ownedItems:['wand_a','wand_b']};
  assert.deepEqual(rollSpin(owned,items,[],()=>.965).reward,{kind:'stones',amount:spinConfig.duplicateStones});
  const fresh=rollSpin({ownedItems:[]},items,[],()=>.965);
  assert.equal(fresh.reward.kind,'item');assert.equal(fresh.reward.id,'wand_b');
  const potion=rollSpin({ownedItems:[]},items,[{id:'frost'}],()=>.945);
  assert.deepEqual(potion.reward,{kind:'potion',id:'frost',quality:'masterwork'});
});
test('hexagonal faces align with every final symbol and geometry/particles stay bounded',()=>{
  const body=createReelGeometry();assert.ok(body.index.count/3<=24);
  for(const [i,symbol] of spinConfig.symbols.entries()){
    const angle=reelAngleAtRest(symbol);
    assert.ok(Math.abs(angle-i*Math.PI/3)<1e-8);
    const y=Math.sin(i*Math.PI/3)*Math.cos(angle)-Math.cos(i*Math.PI/3)*Math.sin(angle);
    assert.ok(Math.abs(y)<1e-8);
    const glyph=createSpinSymbolGeometry(symbol);
    assert.ok([...glyph.attributes.position.array].every(Number.isFinite));glyph.dispose();
  }
  const particles=new Float32Array(64*3);writeSpinParticles(particles,10000);
  assert.ok([...particles].every(v=>Number.isFinite(v)&&Math.abs(v)<3.2));body.dispose();
});

test('configured probability is exactly 40% cost recovery and high value categories are capped',()=>{
 const counts=new Map();
 for(let i=0;i<1000;i++){
   let first=true;const result=rollSpin({ownedItems:[]},items,[{id:'frost',price:350}],()=>{if(first){first=false;return(i+.5)/1000;}return .3;});
   counts.set(result.ruleId,(counts.get(result.ruleId)??0)+1);
   assert.equal(matchSpin(result.faces)?.id??null,result.ruleId);
 }
 assert.equal(counts.get(null),600);
 assert.equal([...counts].filter(([id])=>id!==null).reduce((sum,[,n])=>sum+n,0),400);
 for(const id of ['wand','pot','crystal','leaf4','slime4','coins4'])assert.ok(counts.get(id)<=50);
});


test('more expensive items have lower conditional probability within their category',()=>{
 const catalog=[{id:'cheap',type:'wand',price:100},{id:'rare',type:'wand',price:1000}];
 const counts={cheap:0,rare:0};
 for(let i=0;i<1000;i++){
  let call=0;const result=rollSpin({ownedItems:[]},catalog,[],()=>++call===1?.965:call===2?.5:(i+.5)/1000);
  counts[result.reward.id]++;
 }
 assert.ok(counts.cheap>counts.rare*9);assert.ok(counts.rare<100);
});
