import test from 'node:test';
import assert from 'node:assert/strict';
import { World, BOARD, PLANTS, ZOMBIES, RANGE, RETRY_SUN, cellAt, position, rangePreview, plantInfo } from '../dist/js/core.mjs';

function isolated(){const w=new World({adventure:false,seed:17});w.schedule=[{t:9999,row:0,type:'normal',wave:1}];w.nextSkySun=9999;return w;}
function advance(w,seconds){for(let i=0;i<Math.round(seconds*60);i++)w.update(1/60);}

test('level three final pressure has six enemies with just one bucket and a twelve second recovery',()=>{
  for(let seed=1;seed<=100;seed++){
    const w=new World({level:3,seed});
    const final=w.schedule.filter(e=>e.wave===7),before=w.schedule.filter(e=>e.wave===6);
    assert.equal(w.schedule.length,24);
    const firstWaves=w.schedule.filter(e=>e.wave<=3);
    assert.equal(new Set(firstWaves.map(e=>e.row)).size,5);
    assert.ok(firstWaves.every(e=>e.type==='normal'));
    const waveStarts=[1,2,3].map(wave=>firstWaves.find(e=>e.wave===wave).t);
    assert.ok(waveStarts[1]-waveStarts[0]>=23&&waveStarts[2]-waveStarts[1]>=24);
    assert.equal(final.length,6);
    assert.equal(final.filter(e=>e.type==='bucket').length,1);
    assert.equal(final.filter(e=>e.type==='cone').length,1);
    assert.equal(final.filter(e=>e.type==='normal').length,4);
    assert.ok(w.schedule.filter(e=>e.type==='bucket').every(e=>e.wave>=6));
    assert.ok(Math.min(...final.map(e=>e.t))-Math.max(...before.map(e=>e.t))>=12);
  }
});

test('ordinary arrivals announce their lane before spawning and do not repeat while paused',()=>{
  const w=isolated();
  w.schedule=[{t:3,row:2,type:'normal',wave:1}];
  advance(w,.6);
  assert.equal(w.zombies.length,0);
  const arrival=w.drainEvents().filter(e=>e.type==='arrival');
  assert.equal(arrival.length,1);
  assert.equal(arrival[0].row,2);
  assert.ok(3-arrival[0].time>=2.45);
  w.pause();advance(w,3);
  assert.equal(w.drainEvents().length,0);
  w.resume();advance(w,2.5);
  assert.equal(w.zombies.length,1);
  assert.equal(w.events.filter(e=>e.type==='arrival').length,0);
});

test('unarmed mines warn immediately once each on first bite, with a fresh warning in the next game',()=>{
  for(let game=0;game<2;game++){
    const w=isolated();
    w.sun=1000;
    const first=w.plant('mine',0,3).plant;
    w.spawn('normal',0,first.x+40);
    advance(w,.1);
    assert.equal(w.events.filter(e=>e.type==='mine-unready').length,1);
    w.cooldowns.mine=0;
    const second=w.plant('mine',1,3).plant;
    w.spawn('normal',1,second.x+40);
    advance(w,3.1);
    assert.equal(w.events.filter(e=>e.type==='mine-unready').length,2);
    assert.equal(w.getPlant(0,3),undefined);
    assert.equal(w.getPlant(1,3),undefined);
  }
  const w=isolated(),p=w.plant('mine',0,3).plant;
  p.armed=true;w.spawn('normal',0,p.x+40);advance(w,.1);
  assert.equal(w.events.some(e=>e.type==='mine-unready'),false);
});

test('grid boundaries map to exactly five rows and nine columns',()=>{
  assert.deepEqual(cellAt(200,184),{row:0,col:0});assert.deepEqual(cellAt(1207.99,743.99),{row:4,col:8});
  assert.equal(cellAt(1208,400),null);assert.equal(cellAt(199.9,400),null);assert.equal(cellAt(500,744),null);
});
test('failed planting is atomic: resource, cooldown and occupancy do not change',()=>{
  const w=isolated();w.sun=50;
  assert.equal(w.plant('shooter',0,0).ok,false);assert.equal(w.sun,50);assert.equal(w.cooldowns.shooter,0);
  assert.equal(w.plant('sunflower',0,0).ok,true);assert.equal(w.sun,0);w.sun=500;
  const n=w.plants.length;assert.equal(w.plant('wall',0,0).ok,false);assert.equal(w.sun,500);assert.equal(w.cooldowns.wall,0);assert.equal(w.plants.length,n);
  assert.equal(w.plant('wall',-1,0).ok,false);assert.equal(w.plant('wall',0,.5).ok,false);
});
test('card cooldown blocks a second copy and elapses in game time',()=>{
  const w=isolated();w.sun=500;w.plant('shooter',0,0);assert.equal(w.plant('shooter',0,1).ok,false);advance(w,7.6);assert.equal(w.plant('shooter',0,1).ok,true);
});
test('pause freezes every part of simulation and blocks spending/collecting',()=>{
  const w=isolated();w.plant('sunflower',0,0);const s=w.addSun(300,300);w.spawn('normal',2);w.pause();const before=JSON.stringify(w);
  advance(w,30);assert.equal(JSON.stringify(w),before);assert.equal(w.plant('mine',0,1).ok,false);assert.equal(w.collectSun(s.id),false);w.resume();advance(w,1);assert.ok(w.time>.99);
});
test('a sun can be collected once, and stale identifiers do not grant resources',()=>{
  const w=isolated(),s=w.addSun(300,400),before=w.sun;
  assert.equal(w.collectSun(s.id),true);assert.equal(w.collectSun(s.id),false);assert.equal(w.sun,before+25);
});
test('sunflower produces real collectible sun, not free resource increments',()=>{
  const w=isolated();w.plant('sunflower',0,0);const before=w.sun;advance(w,9.1);assert.equal(w.suns.length,1);assert.equal(w.sun,before);w.collectSun(w.suns[0].id);assert.equal(w.sun,before+25);
});
test('projectiles hit the nearest enemy in the same row without piercing',()=>{
  const w=isolated(),z=w.spawn('normal',1,610),far=w.spawn('normal',1,640),other=w.spawn('normal',2,610);z.speed=far.speed=other.speed=0;
  w.bullets.push({id:999,x:580,oldX:580,row:1,y:300});w.update(.1);assert.equal(z.hp,250);assert.equal(far.hp,270);assert.equal(other.hp,270);assert.equal(w.bullets.length,0);
});
test('armor absorbs damage before body HP; death is counted only once',()=>{
  const w=isolated(),z=w.spawn('cone',0);w.hurt(z,20);assert.equal(z.armor,350);assert.equal(z.hp,270);w.hurt(z,400);assert.equal(z.armor,0);assert.equal(z.hp,220);w.hurt(z,220);w.hurt(z,999);assert.equal(w.kills,1);
});
test('potato mine does not detonate early and only hits its local row',()=>{
  const w=isolated();const p=w.plant('mine',1,4).plant;advance(w,13.9);assert.equal(p.armed,false);advance(w,.2);assert.equal(p.armed,true);
  const z=w.spawn('bucket',1,p.x+35),next=w.spawn('normal',2,p.x+30),far=w.spawn('normal',1,p.x+150);w.update(1/60);
  assert.ok(z.hp<=0);assert.equal(next.hp,270);assert.equal(far.hp,270);assert.equal(w.getPlant(1,4),undefined);
});
test('squash finishes its jump when the originally locked target dies',()=>{
  const w=isolated(),p=w.plant('squash',2,3).plant,z=w.spawn('normal',2,p.x+120);w.update(1/60);assert.equal(p.action,'windup');w.hurt(z,999);advance(w,1.2);assert.equal(w.getPlant(2,3),undefined);assert.ok(w.events.some(e=>e.type==='smash'));
});
test('squash attacks a nearby bucket and is consumed on landing',()=>{
  const w=isolated(),p=w.plant('squash',3,4).plant,z=w.spawn('bucket',3,p.x+130);advance(w,1.2);assert.ok(z.hp<=0);assert.equal(w.getPlant(3,4),undefined);
});
test('a dog clears its own row as it passes, not the whole row instantaneously',()=>{
  const w=isolated(),near=w.spawn('normal',1,BOARD.x-13),far=w.spawn('bucket',1,1100),other=w.spawn('normal',2,BOARD.x+20);advance(w,.1);
  assert.equal(w.dogs[1].state,'running');assert.ok(near.hp<=0);assert.equal(far.hp,270);assert.equal(other.hp,270);advance(w,1.2);assert.ok(far.hp<=0);assert.equal(other.hp,270);
});
test('a spent dog cannot trigger a second time and a second breakthrough loses',()=>{
  const w=isolated();w.spawn('normal',0,BOARD.x-13);advance(w,2);assert.equal(w.dogs[0].state,'spent');w.spawn('normal',0,BOARD.x-90);w.update(1/60);assert.equal(w.status,'lost');assert.equal(w.events.filter(e=>e.type==='dog').length,1);
});
test('victory waits until both future spawn events and living enemies are gone',()=>{
  const w=isolated();w.schedule=[{t:2,row:0,type:'normal',wave:1}];advance(w,1);assert.equal(w.status,'playing');advance(w,1.1);assert.equal(w.zombies.length,1);assert.equal(w.status,'playing');w.hurt(w.zombies[0],999);w.update(1/60);assert.equal(w.status,'won');
});
test('digging removes the selected plant without a refund or another cell changing',()=>{
  const w=isolated();w.sun=500;w.plant('wall',0,0);w.cooldowns.wall=0;w.plant('wall',0,1);const before=w.sun;assert.equal(w.dig(0,0),true);assert.equal(w.sun,before);assert.equal(w.getPlant(0,0),undefined);assert.ok(w.getPlant(0,1));
});
test('restart creates clean entities, cooldowns, timers, dogs and schedule',()=>{
  const w=new World({adventure:false,level:2,seed:123});w.plant('shooter',0,0);advance(w,20);const next=new World({adventure:false,level:2,seed:123});assert.equal(next.time,0);assert.equal(next.plants.length,0);assert.equal(next.zombies.length,0);assert.equal(next.sun,450);assert.ok(Object.values(next.cooldowns).every(v=>v===0));assert.ok(next.dogs.every(d=>d.state==='ready'));assert.deepEqual(next.schedule,w.schedule);
});
test('all three levels can complete without event or entity leaks under a supported defense',()=>{
  for(let level=1;level<=3;level++){
    const w=new World({adventure:false,level,seed:9281});w.sun=99999;
    for(let r=0;r<5;r++)for(let col=0;col<4;col++){w.cooldowns.shooter=0;w.plant('shooter',r,col);}
    for(let i=0;i<360*60&&w.status==='playing';i++){w.update(1/60);w.drainEvents();}
    assert.equal(w.status,'won',`level ${level}`);assert.equal(w.zombies.length,0);assert.equal(w.eventIndex,w.schedule.length);assert.ok(w.bullets.length<100);assert.equal(w.events.length,0);
  }
});

test('progress measures defeated enemies and does not fill just because time elapsed',()=>{
  const w=isolated();w.schedule=[];const a=w.spawn('normal',1,1000),b=w.spawn('normal',2,1000);w.hurt(a,270);
  assert.deepEqual(w.battleProgress,{defeated:1,remaining:1,total:2,ratio:.5});w.time=1000;assert.equal(w.battleProgress.ratio,.5);w.hurt(b,270);w.update(1/60);assert.equal(w.status,'won');assert.equal(w.battleProgress.ratio,1);
});
test('same-lane spawns are spaced and pressure waves use a deliberate capped lane',()=>{
  for(const level of [2,3]){
    const w=new World({adventure:false,level,seed:123}),last=Array(5).fill(-100);
    for(const e of w.schedule){assert.ok(e.t-last[e.row]>=4.8-1e-9);last[e.row]=e.t;}
    const counts=[0,1,2,3,4].map(row=>w.schedule.filter(e=>e.row===row).length);
    assert.ok(Math.max(...counts)<=(level===2?7:8),`level ${level} row load ${counts}`);
    if(level===2)assert.deepEqual(counts.filter(Boolean).sort((a,b)=>a-b),[6,6,7]);
    for(let wave=3;wave<=w.level.waves;wave++){
      const batch=w.schedule.filter(e=>e.wave===wave),row=batch[0].pressureRow,perRow=[0,1,2,3,4].map(r=>batch.filter(e=>e.row===r).length);
      assert.ok(row>=0&&row<5);assert.equal(batch.filter(e=>e.row===row).length,Math.max(...perRow));
      assert.ok(w.assaultWarnings.some(a=>a.wave===wave&&a.row===row&&a.t<batch[0].t));
    }
  }
});
test('an out-of-order delayed spawn cannot decrease the displayed wave',()=>{
  const w=isolated();w.schedule=[{t:1,row:0,type:'normal',wave:2},{t:1.1,row:1,type:'normal',wave:1}];advance(w,1.2);assert.equal(w.wave,2);assert.equal(w.retryWave,2);
});
test('produced sun pops upward and settles away from its source',()=>{
  const w=isolated(),s=w.addSun(400,300);advance(w,.1);assert.ok(s.y<300);advance(w,.4);assert.equal(s.x,s.targetX);assert.equal(s.y,s.targetY);assert.ok(s.x>400&&s.y>300);
});
test('approaching home emits a warning before the dog is activated',()=>{
  const w=isolated();w.spawn('normal',2,BOARD.x+50);w.update(1/60);assert.equal(w.dogs[2].state,'ready');assert.ok(w.events.some(e=>e.type==='danger'&&e.row===2));advance(w,3.3);assert.ok(w.events.some(e=>e.type==='dog'&&e.row===2));
});
test('a plant eaten by multiple zombies produces one destruction event',()=>{
  const w=isolated(),p=w.plant('wall',0,3).plant;p.hp=50;w.spawn('normal',0,p.x+40);w.spawn('normal',0,p.x+42);advance(w,.6);assert.equal(w.getPlant(0,3),undefined);assert.equal(w.events.filter(e=>e.type==='eaten').length,1);
});

test('ordinary pressure is taught before armored pressure and bucket introduction',()=>{
  for(const seed of [17,123,9281]){
    const first=new World({adventure:false,level:1,seed}),second=new World({adventure:false,level:2,seed}),third=new World({adventure:false,level:3,seed});
    const lesson=second.schedule.filter(e=>e.wave===2),final=first.schedule.filter(e=>e.wave===4);
    assert.equal(lesson.length,2);assert.equal(new Set(lesson.map(e=>e.row)).size,1);assert.ok(lesson.every(e=>e.type==='normal'));
    assert.equal(first.level.waves,4);assert.equal(final.length,5);assert.ok(final.every(e=>e.type==='normal'));assert.equal(first.schedule.length,11);
    assert.ok(first.schedule.at(-1).t<55,'level one final pressure should arrive before 55 seconds');
    assert.ok(first.assaultWarnings.length===0);assert.ok(second.assaultWarnings.some(e=>e.wave===2));
    assert.ok(second.schedule.filter(e=>e.wave<4).every(e=>e.type==='normal'));
    assert.ok(second.schedule.some(e=>e.wave===4&&e.type==='cone'));assert.ok(third.schedule.filter(e=>e.type==='bucket').every(e=>e.wave>=6));
    assert.equal(second.sun,450);assert.equal(third.sun,550);
  }
});
test('defeat captures the actual breach row, enemy and surviving defense',()=>{
  const w=isolated();w.sun=500;w.plant('shooter',3,2);w.dogs[3].state='spent';w.spawn('bucket',3,BOARD.x-90);w.update(1/60);
  assert.equal(w.lastBreachRow,3);assert.equal(w.lastBreach.type,'bucket');assert.deepEqual(w.lastBreach.plants,['shooter']);
  assert.match(w.defeatAdvice(),/第4行被铁桶僵尸突破/);assert.match(w.defeatAdvice(),/没有奶蛋/);
  assert.ok(w.events.some(e=>e.type==='lost'&&e.row===3));
});
test('defeat advice explains a wall eaten in the breached lane',()=>{
  const w=isolated();w.sun=500;const p=w.plant('wall',1,2).plant;p.hp=50;w.spawn('cone',1,p.x+40);advance(w,.6);
  w.dogs[1].state='spent';w.spawn('normal',1,BOARD.x-90);w.update(1/60);assert.match(w.defeatAdvice(),/奶蛋已被吃掉/);
});
test('breaking armor emits an armor event without overwriting its event type',()=>{
  const w=isolated(),z=w.spawn('bucket',1);w.hurt(z,1100);
  const event=w.events.find(e=>e.type==='armor');assert.ok(event);assert.equal(event.zombieType,'bucket');assert.equal(z.hp,270);
});

test('shovel removes squash during windup and jump without triggering its attack',()=>{
  for(const delay of [0.05,0.5]){const w=isolated(),p=w.plant('squash',2,3).plant,z=w.spawn('normal',2,p.x+120);z.speed=0;advance(w,delay);assert.equal(p.action,delay<.45?'windup':'jump');assert.equal(w.dig(2,3),true);advance(w,1);assert.equal(w.getPlant(2,3),undefined);assert.equal(z.hp,270);assert.equal(w.events.some(e=>e.type==='smash'),false);}
});

test('all normal bodies use 270 HP, with armor damage applied separately',()=>{
  const w=isolated();
  const normal=w.spawn('normal',0),cone=w.spawn('cone',1),bucket=w.spawn('bucket',2);
  assert.deepEqual([normal.hp,cone.hp,bucket.hp],[270,270,270]);
  assert.deepEqual([normal.armor,cone.armor,bucket.armor],[0,370,1100]);
  for(let i=0;i<13;i++)w.hurt(normal,20);
  assert.equal(normal.hp,10);
  assert.equal(w.kills,0);
  w.hurt(normal,20);
  assert.equal(w.kills,1);
});

test('sky sun repeats every 4.25 to 7 seconds and stays frozen while paused',()=>{
  const w=isolated();
  w.nextSkySun=0;
  const spawnTimes=[];
  let next=w.nextSkySun;
  for(let tick=0;tick<120*60;tick++){
    w.update(1/60);
    if(w.nextSkySun!==next){
      spawnTimes.push(w.time);
      assert.ok(w.nextSkySun-w.time>=4.25 && w.nextSkySun-w.time<7);
      next=w.nextSkySun;
    }
  }
  assert.ok(spawnTimes.length>=17);
  w.pause();
  const before=w.nextSkySun;
  w.update(.1);
  assert.equal(w.nextSkySun,before);
});

test('L2 keeps the first three waves normal, starts cones on wave four and has 7/6/6 lane loads',()=>{
  const w=new World({level:2,seed:17});
  assert.ok(w.schedule.filter(e=>e.wave<=3).every(e=>e.type==='normal'));
  assert.ok(w.schedule.some(e=>e.wave===4&&e.type==='cone'));
  const loads=w.activeRows.map(row=>w.schedule.filter(e=>e.row===row).length).sort((a,b)=>a-b);
  assert.deepEqual(loads,[6,6,7]);
  assert.equal(w.sun,450);
});

test('L1-L3 suns last 20 seconds while L4-L5 keep 13',()=>{
  const early=isolated();early.level={...early.level,id:2};early.schedule=[{t:9999,row:0,type:'normal',wave:1}];early.nextSkySun=9999;
  const sun=early.addSun(300,300);assert.equal(early.sunLifetime,20);
  advance(early,19.8);assert.ok(early.suns.some(s=>s.id===sun.id));advance(early,.3);assert.equal(early.suns.some(s=>s.id===sun.id),false);
  const late=new World({adventure:false,level:4,seed:3});assert.equal(late.sunLifetime,13);assert.equal(late.sun,575);
});

test('repeated retries restore the original checkpoint plus the same supply, including after the wave restarts',()=>{
  const w=isolated();
  w.schedule=[{t:.05,row:0,type:'normal',wave:2}];
  w.kills=7;
  w.dogs[0].state='spent';w.update(.1);
  const base=w.retryCheckpoint.sun;
  assert.equal(w.retryFromCheckpoint(),false);
  for(let n=0;n<2;n++){
    w.status='lost';
    assert.equal(w.retryFromCheckpoint(),true);assert.equal(w.status,'playing');
    assert.equal(w.sun,base+RETRY_SUN);assert.equal(w.dogs[0].state,'spent');
    assert.equal(w.kills,7);assert.equal(w.attemptKills,0);
    const before=w.time;
    advance(w,25);assert.equal(w.time,before);assert.equal(w.retryPrep,true);
    assert.equal(w.canCallNextWave(),false);
    assert.ok(w.plant('wall',2,3).ok);
    assert.equal(w.finishRetryPrep(),true);assert.equal(w.retryPrep,false);
    w.update(.1);assert.equal(w.wave,2);assert.equal(w.retryCheckpoint.sun,base);
    const zombie=w.zombies.find(z=>z.row===0);
    w.hurt(zombie,99999);
    assert.equal(w.kills,8);assert.equal(w.attemptKills,1);
  }
});

test('plant guide and planting overlay expose the mine’s same-row blast width',()=>{
  assert.deepEqual(rangePreview('mine'),{kind:'lane',back:RANGE.mineRadius,forward:RANGE.mineRadius});
  assert.match(plantInfo('mine').rangeText,/只炸本行/);
  assert.match(plantInfo('mine').use,/奶包放左格、奶蛋放右格/);
});

test('the first dog collision emits one impact and clears the lane',()=>{
  const w=isolated();
  w.spawn('normal',2,BOARD.x-13);
  w.spawn('cone',2,BOARD.x+8);
  advance(w,.3);
  assert.equal(w.kills,2);
  assert.equal(w.drainEvents().filter(e=>e.type==='dog-impact').length,1);
});

test('eaten plants include identity and column and mine tuning is live',()=>{
  assert.equal(PLANTS.mine.cooldown,20);assert.equal(RANGE.mineRadius,112);
  const w=isolated();w.sun=500;const wall=w.plant('wall',2,3).plant;wall.hp=100;const z=w.spawn('normal',2,wall.x+40);z.speed=0;
  advance(w,1.6);const eaten=w.events.find(e=>e.type==='eaten');
  assert.ok(eaten);assert.equal(eaten.plantType,'wall');assert.equal(eaten.plantId,wall.id);assert.equal(eaten.col,3);
});

test('early campaign armor ramps up without changing later heavy armor',()=>{
  for(const [level,type,armor] of [[2,'cone',250],[3,'cone',300],[3,'bucket',720],[4,'bucket',900],[5,'bucket',1100]]){
    const w=new World({level});
    const z=w.spawn(type,w.activeRows[0]);
    assert.equal(z.armor,armor);
    assert.equal(z.maxArmor,armor);
    w.hurt(z,armor+20);
    assert.equal(z.hp,250);
    assert.deepEqual(w.drainEvents().filter(e=>e.type==='damage').map(e=>[e.amount,e.armor]),[[armor,true],[20,false]]);
  }
});

test('sun expiry is tracked for loss advice and restored with a checkpoint',()=>{
  const w=isolated(), sun=w.addSun(400,300);
  sun.age=w.sunLifetime-.01;w.update(.02);
  assert.equal(w.sunStats.missed,25);
  assert.ok(w.collectSun(w.addSun(400,300).id));
  assert.equal(w.sunStats.collected,25);
  const checkpoint=w.snapshot();
  w.sunStats.missed=0;
  assert.ok(w.restoreCheckpoint(checkpoint));
  assert.equal(w.sunStats.missed,25);
});

test('batch pickup collects every uncollected sun once and emits one combined cue',()=>{
  const w=isolated(),before=w.sun;
  const a=w.addSun(300,400,25),b=w.addSun(400,400,20);
  assert.equal(w.collectSuns(),2);
  assert.equal(w.collectSuns(),0);assert.equal(w.collectSun(a.id),false);assert.equal(w.collectSun(b.id),false);
  assert.equal(w.sun,before+45);
  const [event]=w.drainEvents();
  assert.equal(event.type,'collect');assert.equal(event.value,45);assert.equal(event.count,2);
});

test('shot preview warns for enemies behind a tile and midline warnings supply a legal rear cell',()=>{
  const w=isolated(), z=w.spawn('normal',2,550);
  assert.match(w.placementWarning('shooter',2,5),/越过/);
  assert.equal(w.placementWarning('shooter',2,1),'');
  w.update(.1);
  const warning=w.drainEvents().find(event=>event.type==='line-crossed');
  assert.deepEqual(warning.cell,{row:2,col:1,type:'shooter'});
  assert.ok(z.x>position(2,1).x);
  w.update(.1);assert.ok(!w.drainEvents().some(event=>event.type==='line-crossed'));
});

test('retry restores one rescue card and moves back a wave if the final checkpoint has no room',()=>{
  const w=isolated();w.cooldowns.shooter=6;w.cooldowns.wall=18;
  w.retryWave=4;w.earlierCheckpoint=w.snapshot();
  w.retryWave=5;w.dogs[3].state='spent';w.spawn('normal',3,BOARD.x+10);
  w.retryCheckpoint=w.snapshot();w.lastBreachRow=3;w.status='lost';
  assert.equal(w.retryTarget.retryWave,4);
  assert.ok(w.retryFromCheckpoint());
  assert.equal(w.cooldowns.shooter,0);assert.equal(w.cooldowns.wall,18);
  assert.deepEqual(w.retryMark,{row:3,col:1,type:'shooter'});
  assert.ok(w.plant(w.retryMark.type,w.retryMark.row,w.retryMark.col).ok);
  assert.equal(w.cooldowns.shooter,PLANTS.shooter.cooldown);
});
