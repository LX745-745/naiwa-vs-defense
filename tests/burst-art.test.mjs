import test from 'node:test';
import assert from 'node:assert/strict';
import { burstEffects, drawBurst } from '../dist/js/burst-art.mjs';
import { World } from '../dist/js/core.mjs';

test('blast events select the illustrated sequence or its static reduced effect', () => {
  const event = {type:'explode', x:400, y:290, row:0};
  const [fire] = burstEffects(event,false);
  assert.equal(fire.art,'fire');
  assert.ok(fire.y>burstEffects({...event,row:1},false)[0].y);
  const [still,...rest] = burstEffects(event,true);
  assert.equal(still.art,'fire');
  assert.equal(still.still,true);
  assert.equal(still.age,0);
  assert.equal(rest.length,0);
  assert.deepEqual(burstEffects({type:'splash',kind:'dew'},false),[]);
});

test('the actual two berry pulses select the berry sprite at distinct scales', () => {
  const world = new World({level:9,adventure:false});
  world.plant('pearls',1,3);
  for(let tick=0;tick<105;tick++)world.update(1/60);
  const pulses = world.drainEvents().filter(event=>event.kind==='pearls');
  assert.deepEqual(pulses.map(({pulse,row})=>[pulse,row]),[[1,1],[2,1]]);
  const [first,second] = pulses.map(event=>burstEffects(event,false)[0]);
  assert.equal(first.art,'berry');
  assert.ok(first.width<second.width && second.flip);
});

test('the burst changes atlas cells in order and reduced mode uses a still drawing', () => {
  const event={type:'smash',x:60,y:80,row:1};
  const [dust] = burstEffects(event,false);
  const image = {naturalWidth:512};
  const animation = {naturalWidth:672};
  const calls = [];
  const ctx = {save(){},restore(){},translate(){},drawImage(...args){calls.push(args);}};
  drawBurst(ctx,image,dust,animation);
  drawBurst(ctx,image,{...dust,age:dust.life*.51},animation);
  drawBurst(ctx,image,burstEffects(event,true)[0],animation);
  assert.deepEqual(calls.map(args=>args.slice(0,5)),[
    [animation,0,672,224,224],
    [animation,224,896,224,224],
    [image,0,256,256,256],
  ]);
});
