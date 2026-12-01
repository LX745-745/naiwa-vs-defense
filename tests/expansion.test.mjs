import test from 'node:test';
import assert from 'node:assert/strict';
import { NIGHT_DEW } from '../dist/js/expansion.mjs';
import { MAP_LEGENDS } from '../dist/js/arena-art.mjs';
import { CAMPAIGN, World, PLANTS, FLOWER_POT, position } from '../dist/js/core.mjs';
import { normalizeSave, pendingCampaignReward, claimCampaignReward, campaignUnlocked, importSaveCode, exportSaveCode } from '../dist/js/state.mjs';

function arena(level) {
  const world = new World({level});
  world.schedule = [{ t:999, type:'normal', row:0, wave:1 }];
  return world;
}

function advance(world, seconds) {
  for (let step=0;step<Math.round(seconds*50);step++) world.update(.02);
}

test('an old level-five clear can claim the two new plants without replaying the level',()=>{
  const save = normalizeSave({version:4,campaign:{cleared:[1,2,3,4,5],claimed:[1,2,3,4,5]},best:{5:177}});
  assert.equal(pendingCampaignReward(save),5);
  assert.equal(save.best[5],177);
  assert.ok(claimCampaignReward(save,5,'moonlamp'));
  assert.equal(campaignUnlocked(save),5);
  assert.ok(claimCampaignReward(save,5,'tandem'));
  const restored = importSaveCode(exportSaveCode(save)).save;
  assert.equal(campaignUnlocked(restored),6);
  assert.ok(!CAMPAIGN[5].plants.includes('tandem'));
  assert.ok(CAMPAIGN[6].plants.includes('tandem'));
});

test('night supplies dim sky drops and the lamp countdown follows its first and recurring production',()=>{
  const w = arena(6);
  const {plant} = w.plant('moonlamp',0,0);
  assert.equal(plant.sunInterval,8);
  advance(w,7.9);
  assert.ok(w.suns.some(s=>s.sky&&s.value===NIGHT_DEW.value));
  assert.match(w.level.hint,new RegExp(String(NIGHT_DEW.value)+'阳光'));
  assert.match(MAP_LEGENDS.night[0][1],new RegExp(String(NIGHT_DEW.value)+' 阳光'));
  assert.ok(!w.suns.some(s=>!s.sky));
  advance(w,.2);
  assert.ok(w.suns.some(s=>!s.sky&&s.value===25));
  const sun = w.suns.find(s=>!s.sky);
  assert.ok(w.collectSun(sun.id));
  assert.equal(plant.sunInterval,18);
  advance(w,17.7);
  assert.ok(!w.suns.some(s=>!s.sky));
  advance(w,.4);
  assert.ok(w.suns.some(s=>!s.sky&&s.value===25));
});

test('the pool rejects non-amphibious seeds in deep water, accepts them on islands, and slows walkers',()=>{
  const w = arena(7), initial = w.sun;
  assert.equal(w.plant('wall',1,3).ok,false);
  assert.equal(w.sun,initial);
  assert.equal(w.cooldowns.wall,0);
  assert.ok(w.plant('wall',1,4).ok);
  assert.ok(w.plant('raft',1,2).ok);
  const x = position(1,6).x, wet = w.spawn('normal',1,x), dry = w.spawn('normal',0,x);
  dry.speed=wet.speed=22;
  advance(w,1);
  assert.ok(x-wet.x < x-dry.x);
  assert.equal(wet.hp,dry.hp-PLANTS.raft.damage);
});

test('roof plants report blocked targeting and an already-fired projectile still hits the ridge',()=>{
  const w = arena(8), ridge = w.ridgeX(0), z = w.spawn('bucket',0,ridge+198);
  const {plant:rear}=w.plant('shooter',0,2);
  advance(w,1.4);
  assert.equal(z.armor,1100);
  assert.equal(rear.ridgeBlocked,true);
  assert.equal(w.drainEvents().some(e=>e.type==='shoot'),false);
  w.shoot(rear,'pea');
  advance(w,.6);
  assert.ok(w.drainEvents().some(e=>e.type==='ridge-impact'));
  assert.ok(w.plant('lobber',0,1).ok);
  advance(w,.75);
  assert.equal(z.armor,1100-PLANTS.lobber.damage);
  w.cooldowns.shooter=0;
  assert.ok(w.plant('pot',0,4).ok);
  assert.ok(w.plant('shooter',0,4).ok);
  advance(w,.65);
  assert.ok(z.armor<1100-PLANTS.lobber.damage);
});

test('fog indicates the incoming column two seconds before visibility changes',()=>{
  const w=arena(9), cell=position(2,6);
  advance(w,5.9);
  assert.equal(w.fogWarning,null);
  advance(w,.2);
  assert.ok(w.visible(2,cell.x));
  assert.ok(w.fogWarning.edge<cell.x);
  advance(w,2);
  assert.equal(w.fogWarning,null);
  assert.equal(w.visible(2,cell.x),false);
});

test('the fog prevents target acquisition until a lamp illuminates the enemy, and moves on game time',()=>{
  const w = arena(9), edge = w.fogEdge;
  const z = w.spawn('bucket',2,edge+57);
  assert.ok(w.plant('tandem',2,4).ok);
  advance(w,.3);
  assert.equal(w.bullets.length,0);
  assert.ok(w.plant('moonlamp',1,7).ok);
  assert.ok(w.visible(z.row,z.x));
  const lamp=w.getPlant(1,7);
  assert.ok(w.lampLit(1,lamp.x+PLANTS.moonlamp.radius));
  assert.ok(!w.lampLit(1,lamp.x+PLANTS.moonlamp.radius+.01));
  advance(w,.30);
  assert.equal(w.drainEvents().filter(e=>e.type==='shoot'&&e.kind==='tandem').length,2);
  advance(w,8);
  assert.ok(w.fogEdge<edge);
});

test('rotary fire ramps during sustained contact and winds down between targets',()=>{
  const w = arena(9);
  const z = w.spawn('bucket',0,760);
  const {plant} = w.plant('spinner',0,1);
  advance(w,3.2);
  const shots = w.drainEvents().filter(e=>e.type==='shoot'&&e.kind==='spinner');
  assert.ok(shots.length>=4);
  assert.ok(shots.at(-1).time-shots.at(-2).time < shots[1].time-shots[0].time);
  assert.equal(plant.spin,1);
  z.hp=0;
  advance(w,1);
  assert.equal(plant.spin,0);
});

test('star artillery charges before aiming at a crowd, and its flight survives checkpoint restore',()=>{
  const w = arena(8), base = position(2,6).x;
  const lone = w.spawn('bucket',2,base-90);
  const group = [w.spawn('bucket',1,base+210),w.spawn('bucket',2,base+210),w.spawn('bucket',3,base+210)];
  for(const z of [lone,...group])z.speed=0;
  assert.ok(w.plant('comet',2,1).ok);
  advance(w,8.9);
  assert.equal(w.lobs.length,0);
  advance(w,.4);
  assert.equal(w.lobs[0].row,2);
  const restored = arena(8);
  assert.ok(restored.restoreCheckpoint(w.snapshot()));
  advance(restored,1.1);
  assert.equal(restored.zombies.find(z=>z.id===lone.id).armor,1100);
  for(const z of group)assert.equal(restored.zombies.find(target=>target.id===z.id).armor,1100-PLANTS.comet.damage);
});

test('the berry pods pulse twice across rows and the dew splash slows nearby targets',()=>{
  const w = arena(9), point=position(2,4);
  const z=w.spawn('bucket',1,point.x), far=w.spawn('bucket',0,point.x+100);
  assert.ok(w.plant('pearls',2,4).ok);
  advance(w,.84);
  assert.equal(z.armor,1100-PLANTS.pearls.damage);
  assert.equal(far.armor,1100);
  advance(w,.82);
  assert.equal(z.armor,1100-2*PLANTS.pearls.damage);
  assert.equal(z.hp,270);
  assert.equal(w.getPlant(2,4),undefined);
  assert.ok(w.plant('dew',2,1).ok);
  advance(w,.8);
  assert.ok(z.frozenUntil>w.time);
  assert.equal(far.frozenUntil,0);
});

test('a swimmer moves faster in deep water, returns to normal on land and announces its lane',()=>{
  const w=arena(7);
  const start=position(1,2).x;
  const wet=w.spawn('swimmer',1,start), dry=w.spawn('swimmer',0,start);
  wet.speed=dry.speed=28;
  advance(w,1);
  assert.ok(Math.abs(start-wet.x-28*1.32)<.01);
  assert.ok(Math.abs(start-dry.x-28)<.01);
  const campaign=new World({level:7});
  const first=campaign.schedule.find(e=>e.type==='swimmer');
  advance(campaign,first.t-2.4);
  assert.ok(campaign.events.some(e=>e.type==='arrival'&&e.zombieType==='swimmer'&&e.row===first.row));
  assert.ok(!campaign.zombies.some(z=>z.type==='swimmer'));
});

test('a vaulter skips one ordinary plant, stays blocked by milk eggs, and resumes a restored jump',()=>{
  const w=arena(8);
  for(const [row,col] of [[2,6],[2,5],[0,6]]){
    assert.ok(w.plant('pot',row,col).ok);
    advance(w,FLOWER_POT.cooldown+.02);
  }
  const {plant:front}=w.plant('shooter',2,6);
  w.cooldowns.shooter=0;
  const {plant:rear}=w.plant('shooter',2,5);
  const {plant:wall}=w.plant('wall',0,6);
  const jumper=w.spawn('vaulter',2,front.x+55), stopped=w.spawn('vaulter',0,wall.x+55);
  advance(w,.18);
  assert.ok(jumper.vault);
  assert.equal(front.hp,PLANTS.shooter.hp);
  assert.equal(stopped.vaulted,undefined);
  assert.equal(stopped.state,'bite');
  const state=w.snapshot();
  const restored=arena(8);
  assert.ok(restored.restoreCheckpoint(state));
  advance(restored,3);
  const loaded=restored.zombies.find(z=>z.id===jumper.id);
  assert.equal(loaded.vault,null);
  assert.equal(loaded.vaulted,true);
  assert.ok(restored.getPlant(2,rear.col).hp<PLANTS.shooter.hp);
  assert.equal(state.zombies.find(z=>z.id===jumper.id).vault.progress,jumper.vault.progress);
});

test('roof supports cost sun, gate placement, and stay under dug plants',()=>{
  const w=arena(8), sun=w.sun;
  assert.equal(w.pots.length,15);
  assert.equal(w.plant('shooter',2,4).ok,false);
  assert.equal(w.sun,sun);
  assert.equal(w.cooldowns.shooter,0);
  const {pot}=w.plant('pot',2,4);
  assert.ok(pot);
  assert.equal(w.sun,sun-FLOWER_POT.cost);
  assert.equal(w.plant('pot',2,5).ok,false);
  assert.ok(w.plant('shooter',2,4).ok);
  assert.ok(w.dig(2,4));
  assert.equal(w.getPot(2,4),pot);
  assert.ok(w.dig(2,4));
  assert.equal(w.getPot(2,4),undefined);
  assert.equal(arena(7).plant('pot',0,2).ok,false);
});

test('worn pots survive snapshots and an older roof checkpoint gets supports under its saved plants',()=>{
  const w=arena(8);
  const {pot}=w.plant('pot',1,5);
  assert.ok(w.plant('wall',1,5).ok);
  pot.hp=100;
  const saved=w.snapshot(), restored=arena(8);
  assert.ok(restored.restoreCheckpoint(saved));
  assert.equal(restored.getPot(1,5).hp,100);
  assert.ok(restored.dig(1,5));
  const zombie=restored.spawn('vaulter',1,pot.x+56);
  advance(restored,1.1);
  assert.equal(zombie.vaulted,undefined);
  assert.equal(restored.getPot(1,5),undefined);
  delete saved.pots;delete saved.cooldowns.pot;
  assert.ok(restored.restoreCheckpoint(saved));
  assert.ok(restored.getPot(1,5));
  assert.equal(restored.cooldowns.pot,0);
});

test('single-target throws hit another zombie inside their landing area and signal a miss otherwise',()=>{
  const w=arena(7);
  const center=position(1,3),z=w.spawn('swimmer',1,center.x+20);
  const shot={type:'raft',targetId:-1,targetX:center.x,targetY:center.y,row:1,age:0,duration:.05};
  w.lobs.push({...shot},{...shot,targetX:center.x+180});
  advance(w,.08);
  assert.equal(z.hp,625-PLANTS.raft.damage);
  assert.deepEqual(w.drainEvents().filter(e=>e.type==='splash').map(e=>e.hits),[1,0]);
});

test('a chilled vaulter bites a blocker until it can jump again',()=>{
  const w=arena(8), p=w.plant('shooter',0,1).plant;
  const z=w.spawn('vaulter',0,p.x+40);
  z.frozenUntil=.35;
  advance(w,.24);assert.equal(z.state,'bite');assert.equal(z.vaulted,undefined);
  advance(w,.24);assert.equal(z.vaulted,true);
});
