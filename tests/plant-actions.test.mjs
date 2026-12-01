import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { World, PLANTS, RANGE } from '../dist/js/core.mjs';
import { plantActionPhase, poseSample, rollingSample, terminalAction, terminalSample } from '../dist/js/plant-actions.mjs';

test('all playable plants have their own generated animation atlas',()=>{
  for(const type of Object.keys(PLANTS)){
    assert.ok(existsSync(new URL(`../dist/assets/plant-actions-v3/${type}.webp`,import.meta.url)),type);
  }
});

test('the follow-up plant switches drawn pose exactly when the second shot is emitted',()=>{
  const world=new World({level:6,adventure:false});
  const plant=world.plant('tandem',2,2).plant;
  world.spawn('bucket',2,plant.x+270);
  world.update(1/60);
  assert.equal(plantActionPhase(plant,world.time),0);
  assert.ok(plantActionPhase(plant,world.time+.13)>3);
  const first=plant.shotAt;
  while(plant.followUpAt)world.update(1/60);
  assert.ok(plant.shotAt-first>=.22&&plant.shotAt-first<.22+1/60);
  assert.equal(plantActionPhase(plant,world.time),5);
});

test('follow-on release cues clear when a ranged plant loses sight of its target',()=>{
  const world=new World({level:6,adventure:false});
  const plant=world.plant('frost',2,2).plant;
  const zombie=world.spawn('bucket',2,plant.x+200);
  world.update(1/60);
  assert.equal(plantActionPhase(plant,world.time),0);
  assert.equal(plantActionPhase(plant,world.time+.054),3);
  while(world.time<plant.nextShot-.12)world.update(1/60);
  const before=plantActionPhase(plant,world.time);
  assert.ok(before>0&&before<3);
  zombie.x=plant.x-80;
  world.update(1/60);
  assert.ok(Math.abs(plantActionPhase(plant,world.time)-before)<1e-6);
  assert.equal(plantActionPhase(plant,world.time+.14),null);
});

test('one-shot plants keep the impact drawing after they disappear from the board',()=>{
  const stomp=terminalAction({type:'smash'});
  assert.equal(terminalSample(stomp,0),33);
  assert.ok(terminalSample(stomp,.14)>33);
  assert.ok(terminalSample(terminalAction({type:'explode'}),.12)>0);
  assert.equal(terminalAction({type:'splash',kind:'pearls',pulse:1}),null);
  assert.equal(terminalSample(terminalAction({type:'splash',kind:'pearls',pulse:2}),0),30);
  assert.equal(rollingSample(0),0);
  assert.ok(rollingSample(465)>20);
});

test('crouch, landing and the planted bubble have the same pose across stage boundaries',()=>{
  const squash={type:'squash',action:'windup',actionT:.44};
  assert.equal(poseSample(plantActionPhase(squash,1,.016)),poseSample(plantActionPhase({...squash,action:'jump',actionT:0},1)));
  const diving=plantActionPhase({...squash,action:'jump',actionT:.59},1,.016);
  assert.equal(poseSample(diving),terminalSample(terminalAction({type:'smash'}),0));
  assert.equal(poseSample(plantActionPhase({type:'pearls',age:.799999,pulses:0},1)),15);
  assert.equal(poseSample(plantActionPhase({type:'pearls',age:.8,pulses:1},1)),15);
});

test('nearby melee targets cue anticipation before the existing trigger',()=>{
  const world=new World({level:5,adventure:false});
  const plant=world.plant('chomp',2,2).plant;
  const zombie=world.spawn('normal',2,plant.x+RANGE.chomp+2.5);
  world.update(1/60);
  assert.ok(plantActionPhase(plant,world.time)>0);
  assert.equal(zombie.hp,270);
  while(zombie.hp>0)world.update(1/60);
  assert.ok(plantActionPhase(plant,world.time)>2);
  assert.equal(plant.shotAt,world.time);
});

test('a close target removed during anticipation finishes the return to idle',()=>{
  const world=new World({level:5,adventure:false});
  const plant=world.plant('roll',2,2).plant;
  const zombie=world.spawn('normal',2,plant.x+RANGE.roll+2);
  world.update(1/60);
  const prep=plantActionPhase(plant,world.time);
  assert.ok(prep>0);
  world.hurt(zombie,9999);
  world.update(1/60);
  assert.equal(plantActionPhase(plant,world.time),prep);
  assert.equal(plantActionPhase(plant,world.time+.14),null);
  assert.ok(world.getPlant(2,2));
});
