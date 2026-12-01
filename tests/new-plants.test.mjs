import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../dist/js/core.mjs';

function arena() {
  const world = new World({level:5});
  world.schedule = [];
  world.assaultWarnings = [];
  world.sun = 1000;
  return world;
}

function advance(world, seconds) {
  for (let t=0; t<seconds; t+=.05) world.update(.05);
}

test('奶噬 swallows only the nearest target in its lane and leaves no body',()=>{
  const w=arena(), {plant:p}=w.plant('chomp',2,3);
  const near=w.spawn('bucket',2,p.x+75), far=w.spawn('normal',2,p.x+100);
  const other=w.spawn('normal',1,p.x+65);
  advance(w,.1);
  assert.ok(near.hp<=0);
  assert.equal(w.corpses.length,0);
  assert.equal(w.kills,1);
  advance(w,1);
  assert.equal(far.hp,270);
  assert.equal(other.hp,270);
  assert.ok(p.nextShot>w.time);
});

test('奶冻 slows only its surviving target, then lets it return to normal speed',()=>{
  const w=arena(), {plant:p}=w.plant('frost',2,1);
  const z=w.spawn('bucket',2,p.x+100), other=w.spawn('normal',1,z.x);
  advance(w,.35);
  assert.equal(z.armor,1080);
  assert.equal(other.frozenUntil,0);
  assert.ok(z.frozenUntil>w.time);
  w.dig(2,1);
  let x=z.x;
  w.update(.1);
  assert.ok(Math.abs(x-z.x-z.speed*.05)<1e-6);
  advance(w,4.1);
  x=z.x;
  w.update(.1);
  assert.ok(Math.abs(x-z.x-z.speed*.1)<1e-6);
});

test('奶卷 consumes its tile and hits each zombie in that lane only once',()=>{
  const w=arena(), {plant:p}=w.plant('roll',2,2);
  const bucket=w.spawn('bucket',2,p.x+100), second=w.spawn('cone',2,p.x+270);
  const other=w.spawn('normal',3,p.x+150);
  advance(w,.8);
  assert.equal(w.getPlant(2,2),undefined);
  assert.equal(bucket.armor,450);
  assert.equal(bucket.hp,270);
  assert.ok(second.hp<=0);
  assert.equal(other.hp,270);
  advance(w,2);
  assert.equal(w.rollers.length,0);
});

test('奶磁 removes one nearby iron bucket without damaging the zombie or the cone',()=>{
  const w=arena(), {plant:p}=w.plant('magnet',2,3);
  const cone=w.spawn('cone',2,p.x+110), near=w.spawn('bucket',1,p.x+100);
  const far=w.spawn('bucket',2,p.x+245), other=w.spawn('bucket',0,p.x);
  advance(w,.1);
  assert.equal(near.armor,0);
  assert.equal(near.hp,270);
  assert.equal(cone.armor,370);
  assert.equal(other.armor,1100);
  advance(w,1);
  assert.equal(far.armor,1100);
});
