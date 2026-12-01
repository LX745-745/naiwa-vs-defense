import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer } from '../dist/js/render.mjs';
function effects(reduced=false){const r=Object.create(Renderer.prototype);r.fx=[];r.alerts=[];r.shakeTime=0;r.reducedEffects=reduced;return r;}
test('basic and heavy damage are labeled separately from the armor break',()=>{
  const r=effects();r.pushEvents([{type:'damage',id:1,amount:20,x:10,y:10},{type:'damage',id:2,amount:1800,x:20,y:20},{type:'armor',zombieType:'bucket',x:30,y:30}]);
  assert.equal(r.fx.some(e=>e.damageId===1&&e.text==='−20'),true);assert.ok(r.fx.some(e=>e.text==='−1800'));assert.ok(r.fx.some(e=>e.text==='护甲破裂'));
});
test('lane warnings refresh rather than stacking duplicates; reduced effects keeps warnings',()=>{
  const r=effects(true);r.pushEvents([{type:'assault',row:2},{type:'assault',row:2},{type:'danger',row:2,spent:true},{type:'damage',id:3,amount:100,x:10,y:10},{type:'armor',zombieType:'cone',x:10,y:10}]);
  assert.equal(r.alerts.length,2);assert.equal(r.alerts[0].life,6);assert.match(r.alerts[1].label,/无奶狗/);assert.equal(r.fx.length,0);
});

test('leaving battle clears warning lines, particles and camera shake together',()=>{
 const r=effects();r.pushEvents([{type:'assault',row:0},{type:'danger',row:4},{type:'dog',row:1}]);r.fx.push({text:'test'});assert.equal(r.alerts.length,3);assert.ok(r.shakeTime>0);
 r.clearTransient();assert.deepEqual(r.alerts,[]);assert.deepEqual(r.fx,[]);assert.equal(r.shakeTime,0);
});

test('particle budget does not erase lane warnings or impact flashes',()=>{
  const r=effects();
  for(let row=0;row<5;row++)for(const type of ['arrival','danger','assault'])r.pushEvents([{type,row}]);
  r.pushEvents([{type:'impact',kind:'pea',id:7,x:200,y:200},
    ...Array.from({length:40},()=>({type:'plant',x:200,y:200}))]);
  assert.equal(r.alerts.length,15);
  assert.equal(r.fx.filter(e=>e.size).length,140);
  assert.ok(r.fx.some(e=>e.impact&&e.id===7));
});

test('empty throws show a miss while empty berry pulses still detonate',()=>{
  const r=effects();
  r.pushEvents([{type:'splash',kind:'comet',x:200,y:300,row:1,hits:0},
    {type:'splash',kind:'pearls',x:200,y:300,row:1,hits:0,pulse:2}]);
  assert.equal(r.fx.filter(f=>f.text==='落空').length,1);
  assert.ok(r.fx.some(f=>f.art==='berry'));
  assert.ok(r.fx.some(f=>f.terminal?.type==='pearls'));
});

test('mine and squash leave distinct ground feedback with the actual result',()=>{
  const r=effects();
  r.pushEvents([{type:'explode',x:300,y:320,row:1,hits:2,kills:2},{type:'smash',x:420,y:320,row:1,hits:0,kills:0}]);
  const marks=r.fx.filter(f=>f.ground);
  assert.deepEqual(marks.map(f=>f.label),['奶包 · 击败 2','奶瓜 · 未命中']);
  assert.ok(marks[0].life>=5);assert.ok(r.shakeTime>.23);
});
