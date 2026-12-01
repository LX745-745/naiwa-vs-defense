import test from 'node:test';
import assert from 'node:assert/strict';
import { World, LEVELS, CAMPAIGN, PLANTS, RANGE, BOARD, plantInfo } from '../dist/js/core.mjs';
import { normalizeSave, remainingCampaignRewards, claimCampaignReward, campaignUnlocked, exportSaveCode, importSaveCode } from '../dist/js/state.mjs';

function isolated(){
  const w=new World({adventure:false,seed:17});
  w.schedule=[{t:9999,row:0,type:'normal',wave:1}];w.nextSkySun=9999;w.assaultWarnings=[];w.sun=2000;
  return w;
}

test('advance-wave availability matches the scheduling cutoff',()=>{
  const w=isolated();
  w.schedule=[{t:6,wave:1,row:0,type:'normal',pressureRow:null}];
  w.time=5;
  assert.equal(w.nextWavePlan().until,1);
  assert.equal(w.canCallNextWave(),false);
  assert.equal(w.callNextWave(),false);
  w.time=4.4;
  assert.equal(w.canCallNextWave(),true);
  assert.equal(w.callNextWave(),true);
});
function advance(w,seconds){for(let i=0;i<Math.round(seconds*60);i++)w.update(1/60);}

test('shared reach constants hit zombies biting a wall one tile ahead without infinite range',()=>{
  const w=isolated(),wall=w.plant('wall',2,4).plant,squash=w.plant('squash',2,3).plant;
  assert.ok(RANGE.squash>57+BOARD.cw,'reach must cover wall.x+57 from one tile behind');
  const z=w.spawn('normal',2,wall.x+57);z.speed=0;
  w.update(1/60);
  assert.equal(squash.action,'windup');
  advance(w,1.2);
  assert.ok(z.hp<=0);
  assert.equal(w.getPlant(2,3),undefined);

  const far=isolated(),farWall=far.plant('wall',2,7).plant,farSquash=far.plant('squash',2,3).plant;
  far.spawn('normal',2,farWall.x+57).speed=0;
  far.update(1/60);
  assert.equal(farSquash.action,'idle');
});
test('chomp can swallow a zombie biting the wall in front and uses its 12 second chew',()=>{
  const w=isolated(),wall=w.plant('wall',4,4).plant,chomp=w.plant('chomp',4,3).plant;
  const z=w.spawn('bucket',4,wall.x+57);z.speed=0;
  w.update(1/60);
  assert.ok(z.hp<=0);
  assert.ok(chomp.nextShot>=w.time+11.9);
  assert.equal(PLANTS.chomp.chew,12);
});
test('magnet covers the same station and one adjacent row but not two rows away',()=>{
  const w=isolated(),magnet=w.plant('magnet',1,3).plant;
  const near=w.spawn('bucket',2,3+0);near.x=magnet.x;near.speed=0;
  w.update(.05);
  assert.equal(near.armor,0);
  const w2=isolated(),m2=w2.plant('magnet',1,3).plant,far=w2.spawn('bucket',3,m2.x);far.speed=0;
  w2.update(.05);
  assert.equal(far.armor,1100);
});
test('level four uses gap 18, sun 575, seven final enemies and a mine in its default loadout',()=>{
  const level=LEVELS.find(item=>item.id===4),w=new World({level:4,seed:17});
  assert.equal(level.gap,18);assert.equal(level.sun,575);assert.equal(level.waves,8);
  assert.equal(w.schedule.filter(e=>e.wave===8).length,7);
  assert.ok(CAMPAIGN[4].defaults.includes('mine'));
  assert.ok(CAMPAIGN[5].defaults.includes('roll')&&CAMPAIGN[5].defaults.includes('magnet')&&CAMPAIGN[5].defaults.includes('chomp'));
});
test('level one is four waves and reaches its reduced final pressure before 55 seconds',()=>{
  const w=new World({level:1,seed:17});
  assert.equal(w.level.waves,4);assert.equal(w.schedule.filter(e=>e.wave===4).length,5);assert.equal(w.schedule.length,11);assert.ok(w.schedule.at(-1).t<55);
  assert.equal(w.activeRows.length,1);assert.ok(w.schedule.every(e=>e.row===2));
});
test('calling the next wave pulls the schedule forward without losing event spawns',()=>{
  const w=new World({adventure:false,level:2,seed:17});w.sun=99999;w.nextSkySun=9999;
  const total=w.schedule.length,firstTime=w.schedule[0].t;
  assert.equal(w.canCallNextWave(),true);assert.equal(w.callNextWave(),true);
  assert.ok(w.schedule[0].t<firstTime);assert.equal(w.canCallNextWave(),false);
  for(let i=0;i<240*60&&w.status==='playing';i++){w.update(1/60);for(const z of w.zombies)w.hurt(z,99999);w.drainEvents();}
  assert.equal(w.spawnCount,total);assert.equal(w.eventIndex,total);assert.equal(w.wave,6);assert.equal(w.status,'won');
});
test('calling the next wave leaves unspawned current-wave enemies in place and keeps order',()=>{
  const w=isolated();
  w.schedule=[
    {t:2,row:0,type:'normal',wave:1,pressureRow:null},
    {t:20,row:1,type:'normal',wave:1,pressureRow:null},
    {t:30,row:2,type:'normal',wave:2,pressureRow:null},
    {t:32,row:3,type:'normal',wave:2,pressureRow:null},
    {t:50,row:4,type:'normal',wave:3,pressureRow:null},
  ];
  w.eventIndex=0;w.wave=0;w.arrivalWarningIndex=0;
  advance(w,2.1);
  assert.equal(w.wave,1);assert.equal(w.eventIndex,1);
  const pendingCurrent=w.schedule[1].t;
  const oldTarget=w.schedule[2].t;
  assert.equal(w.callNextWave(),true);
  assert.equal(w.schedule[1].t,pendingCurrent,'current-wave pending enemy must not move');
  assert.ok(w.schedule[2].t<oldTarget,'target wave must move earlier');
  assert.ok(w.schedule[2].t>w.schedule[1].t,'target must stay after pending current-wave enemies');
  const times=w.schedule.map(e=>e.t);assert.deepEqual(times,[...times].sort((a,b)=>a-b));
  assert.equal(w.eventIndex,1);assert.equal(w.schedule.length,5);
});
test('wave checkpoint restores plants, sun, dogs, cooldowns and random state for retry',()=>{
  const w=isolated();w.sun=500;w.plant('shooter',0,0);w.dogs[0].state='spent';
  w.schedule=[{t:1,row:0,type:'normal',wave:1},{t:3,row:1,type:'normal',wave:2}];
  advance(w,3.05);
  const checkpoint=w.retryCheckpoint,sun=w.sun,plants=w.plants.length,cooldown=w.cooldowns.shooter;
  assert.equal(w.retryWave,2);assert.ok(checkpoint);assert.equal(checkpoint.eventIndex,1);
  w.plants=[];w.sun=0;w.status='lost';
  assert.equal(w.restoreCheckpoint(checkpoint),true);
  assert.equal(w.status,'playing');assert.equal(w.retryWave,2);assert.equal(w.eventIndex,1);assert.equal(w.sun,sun);assert.equal(w.plants.length,plants);assert.equal(w.cooldowns.shooter,checkpoint.cooldowns.shooter);assert.equal(w.dogs[0].state,'spent');
  const replay=()=>{w.restoreCheckpoint(checkpoint);for(let i=0;i<180;i++)w.update(1/60);return JSON.stringify(w.snapshot());};
  assert.equal(replay(),replay());
});
test('frost slows bite frequency as well as movement',()=>{
  for(const frozen of [false,true]){
    const w=isolated(),wall=w.plant('wall',0,3).plant,z=w.spawn('normal',0,wall.x+40);z.speed=0;if(frozen)z.frozenUntil=99;
    advance(w,1.2);
    assert.equal(wall.hp,frozen?3950:3900,`frozen=${frozen}`);
  }
});
test('plant guide values come from the live plant and range definitions',()=>{
  assert.equal(PLANTS.cactus.cost,75);assert.equal(PLANTS.chomp.chew,12);
  assert.equal(plantInfo('cactus').cost,75);assert.equal(plantInfo('chomp').chew,12);assert.equal(plantInfo('chomp').cooldown,15);
  assert.equal(plantInfo('squash').range,RANGE.squash);assert.equal(plantInfo('magnet').range,RANGE.magnetRadius);
  assert.match(plantInfo('frost').role,/降低啃咬/);assert.equal(plantInfo('magnet').unlockText,'通关第4关并领取');
});
test('reward claims are individual, persistent through export/import, and old saves still migrate',()=>{
  const save=normalizeSave({campaign:{cleared:[1],claimed:[]},stats:{games:1}});
  assert.deepEqual(remainingCampaignRewards(save,1),['wall','mine']);
  assert.equal(claimCampaignReward(save,1,'wall'),true);
  assert.deepEqual(remainingCampaignRewards(save,1),['mine']);
  assert.equal(save.campaign.claimed.length,0);
  const code=exportSaveCode(save),restored=importSaveCode(code);
  assert.equal(restored.ok,true);assert.deepEqual(restored.save.campaign.rewardClaims[1],['wall']);
  assert.equal(claimCampaignReward(restored.save,1,'mine'),true);assert.equal(campaignUnlocked(restored.save),2);
  assert.equal(claimCampaignReward(restored.save,1,'mine'),false);
  assert.equal(importSaveCode('NAIWA1:deadbeef:abc').ok,false);assert.equal(importSaveCode(code.slice(0,-2)+'xx').ok,false);
  const legacy=normalizeSave({version:3,campaign:{cleared:[1],claimed:[1]}});
  assert.deepEqual(legacy.campaign.rewardClaims[1],['wall','mine']);assert.equal(legacy.campaign.claimed.includes(1),true);
});
