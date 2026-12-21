// The same real Three.js geometry and instance buffers as the game. No GPU
// needed for the motion tests. tests/calls.mjs exercises the WebGL shader.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../public/vendor/three/build/three.module.min.js';
import {TILE,villageEffects} from '../public/effects.js';

const png=fs.readFileSync('public/art/village-fx.png');
assert.equal(png.readUInt32BE(16),256);
assert.equal(png.readUInt32BE(20),256);
assert.ok(png.length<65536);
const v=(...xyz)=>new T.Vector3(...xyz);
function fixture(q=0,reduced=false) {
  const scene=new T.Scene(), c=new T.PerspectiveCamera(), perf={};
  c.position.set(2,3,7);
  const fx=villageEffects(T,scene,c,q,perf,reduced,new T.Texture());
  const W={room:{position:v(0,-40,0)},ember:{position:v(2,.3,-2)},water:{position:v(20,0,0)},
    akhraProps:{tree:v(-20,0,0)}};
  const game={mode:'play',p:{pos:v()}}, story={routine:{W,S:{mode:'walk'},arch:{}},area:()=>1};
  const wind=new T.Vector4(1,0,.9,0);
  const step=(dt=.04,weather={})=>{
    fx.update(dt,game,story,weather,wind,{items:[]});
    assert.ok(fx.im.instanceMatrix.array.every(Number.isFinite));
    assert.ok(fx.im.geometry.attributes.cell.array.every(Number.isFinite));
    assert.ok(fx.im.count<=fx.im.instanceMatrix.count);
    return Array.from({length:fx.im.count},(_,i)=>fx.im.geometry.attributes.cell.getX(i));
  };
  assert.equal(scene.children.length,1);
  return {fx,step,story,game,perf,W};
}
const p=v(1,0,3), dir=v(0,0,1);
function hoof(hz) {
  const {fx,step}=fixture();
  fx.burst('hoof',p,dir);
  for(let i=0;i<hz/6;i++)step(1/hz);
  assert.ok(fx.im.count>1);
  for(let i=0;i<fx.im.count;i++){
    const m=new T.Matrix4();fx.im.getMatrixAt(i,m);
    const pos=v().setFromMatrixPosition(m);
    assert.ok(pos.y>0 && pos.z<p.z-.5,'soil goes up and behind the hoof');
  }
  return fx.im.instanceMatrix.array;
}
assert.deepEqual(hoof(24),hoof(120));
for(const quality of [0,1,2]){
  const {fx,step,game,story,W,perf}=fixture(quality);
  for(const [kind,tile] of [['land',TILE.soil],['beat',TILE.petal],['hit',TILE.fibre],['splash',TILE.crown]]){
    fx.burst(kind,p,dir);
    assert.ok(step().includes(tile),kind);
    assert.equal(step(3).length,0);
    assert.ok(!fx.im.visible);
  }
  fx.rainDrop(2,5);assert.ok(step().includes(TILE.drop));
  fx.clear();
  for(let i=0;i<12;i++)fx.burst('victory',p);
  assert.equal(fx.pieces.live,fx.pieces.items.length);
  for(const P of [fx.dustPool,fx.sparkPool])fx.emit(P,p,{vel:v(),size:.3,life:.8});
  const crowd=step(.45);
  assert.ok(crowd.includes(TILE.petal)&&crowd.includes(TILE.glow)&&crowd.some(t=>t<=3));
  game.mode='story';assert.equal(step().length,0,'no effects survive the ring');
  game.p.pos.copy(W.water.position);
  assert.ok(step(.04,{night:1}).includes(TILE.firefly));
  assert.ok(step(.04,{rain:1}).includes(TILE.steam));
  game.p.pos.copy(W.akhraProps.tree);assert.ok(step().includes(TILE.leaf));
  perf.thin=true;assert.equal(step().length,0);
  story.routine.S.mode='aim';story.routine.arch.fly={k:.67,from:v(1,1,1),to:v(1,1,-5)};
  assert.ok(step().includes(TILE.streak));
  story.routine.arch.fly=null;assert.equal(step().length,0);
  story.area=()=>2;
  const room=step();
  assert.ok(room.includes(TILE.flame) && room.includes(TILE.steam));
  W.visits={active:true};assert.equal(step().length,0);
}
{
  const {step,fx,game,W}=fixture(0,true);
  fx.burst('victory',p);fx.rainDrop(3,4);assert.equal(step().length,0);
  game.mode='story';game.p.pos.copy(W.water.position);
  assert.equal(step(.04,{night:1}).length,0);
}
console.log('Effects pass at all tiers, including slow phones, reduced motion and scene cleanup.');
