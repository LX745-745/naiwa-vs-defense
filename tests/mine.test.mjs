import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../dist/js/core.mjs';

function setup() {
  const world = new World({ level:3, seed:17 });
  world.schedule = [{ t:9999, row:0, type:'normal', wave:1 }];
  world.assaultWarnings = [];
  world.nextSkySun = 9999;
  return { world, mine:world.plant('mine',2,4).plant };
}
function advance(world, seconds, dt=1/60) {
  for(let i=0;i<Math.round(seconds/dt);i++)world.update(dt);
}

test('a ready mine detonates when each zombie type walks into it at different update rates',()=>{
  for(const type of ['normal','cone','bucket'])for(const dt of [1/60,1/30,.1]){
    const { world, mine } = setup();
    advance(world,15,dt);
    assert.equal(mine.armed,true);
    world.drainEvents();
    const zombie = world.spawn(type,mine.row,mine.x+180);
    advance(world,10,dt);
    assert.ok(zombie.hp<=0,`${type} at dt=${dt} must be killed after walking up`);
    assert.equal(world.kills,1);
    assert.equal(world.getPlant(mine.row,mine.col),undefined);
    assert.equal(world.events.filter(e=>e.type==='explode').length,1);
    assert.equal(world.events.some(e=>e.type==='eaten'),false);
  }
});

test('a mine triggers on the plant contact boundary but not just outside it',()=>{
  for(const [distance,shouldExplode] of [[57,true],[57.01,false],[-26,true],[-26.01,false]]){
    const { world, mine } = setup();
    advance(world,15);
    world.drainEvents();
    const zombie = world.spawn('normal',mine.row,mine.x+distance);
    zombie.speed=0;
    world.update(1/60);
    assert.equal(world.events.some(e=>e.type==='explode'),shouldExplode,`distance ${distance}`);
  }
});

test('a mine becoming ready while being bitten detonates without waiting for another approach',()=>{
  const { world, mine } = setup();
  advance(world,13.8);
  assert.equal(mine.armed,false);
  const zombie = world.spawn('bucket',mine.row,mine.x+56);
  advance(world,.3);
  assert.ok(zombie.hp<=0);
  assert.equal(world.events.filter(e=>e.type==='armed').length,1);
  assert.equal(world.events.filter(e=>e.type==='explode').length,1);
  assert.equal(world.events.some(e=>e.type==='eaten'),false);
});

test('an unready mine eaten before arming reports mine-lost once, not an explosion or eaten',()=>{
  const { world, mine } = setup();
  const zombie=world.spawn('normal',mine.row,mine.x+40);zombie.speed=0;
  advance(world,3.1);
  const lost=world.events.filter(e=>e.type==='mine-lost');
  assert.equal(lost.length,1);
  assert.equal(lost[0].plantId,mine.id);
  assert.equal(lost[0].row,mine.row);
  assert.ok(lost[0].remaining>0);
  assert.equal(world.events.filter(e=>e.type==='explode').length,0);
  assert.equal(world.events.filter(e=>e.type==='eaten').length,0);
});

test('one mine explosion deals 1800 local lane damage and consumes the mine once',()=>{
  const { world, mine } = setup();
  advance(world,15);
  world.drainEvents();
  const trigger=world.spawn('bucket',mine.row,mine.x+56);
  trigger.armor=2000;
  const nearby=world.spawn('bucket',mine.row,mine.x+112);
  const far=world.spawn('normal',mine.row,mine.x+113);
  const nextLane=world.spawn('normal',mine.row+1,mine.x+56);
  world.update(1/60);
  assert.equal(trigger.armor,200);
  assert.equal(trigger.hp,270);
  assert.ok(nearby.hp<=0);
  assert.equal(far.hp,270);
  assert.equal(nextLane.hp,270);
  assert.equal(world.getPlant(mine.row,mine.col),undefined);
  advance(world,.2);
  assert.equal(world.events.filter(e=>e.type==='explode').length,1);
  assert.equal(trigger.armor,200);
});
