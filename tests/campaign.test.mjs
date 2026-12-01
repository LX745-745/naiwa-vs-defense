import test from 'node:test';
import assert from 'node:assert/strict';
import {World,CAMPAIGN} from '../dist/js/core.mjs';
import {normalizeSave,campaignUnlocked,pendingCampaignReward,persistSave,loadSave} from '../dist/js/state.mjs';
test('adventure exposes one, three, then five rows; locked lanes and plants reject spending',()=>{
 for(const level of [1,2,3]){const w=new World({level});assert.deepEqual(w.activeRows,CAMPAIGN[level].rows);assert.deepEqual(w.allowedPlants,CAMPAIGN[level].plants);assert.ok(w.schedule.every(e=>w.activeRows.includes(e.row)&&(e.pressureRow===null||w.activeRows.includes(e.pressureRow))));
 for(let row=0;row<5;row++)if(!w.activeRows.includes(row)){const before=w.sun;assert.equal(w.plant('shooter',row,0).ok,false);assert.equal(w.sun,before);assert.equal(w.spawn('normal',row),null);}
 if(level===1){assert.equal(w.plant('wall',2,0).ok,false);assert.equal(w.cooldowns.wall,0);assert.equal(w.plant('shooter',2,0).ok,true);}
 if(level===2)assert.equal(w.plant('cactus',2,0).ok,false);
 }
});
test('a completed three-stage save can claim the new plants and progress through stages four and five',()=>{
 const save=normalizeSave({version:3,campaign:{cleared:[1,2,3],claimed:[1,2]},stats:{wins:{3:2}},best:{3:165}});
 assert.equal(pendingCampaignReward(save),3);
 assert.equal(campaignUnlocked(save),3);
 assert.equal(save.stats.wins[3],2);
 assert.equal(save.best[3],165);
 assert.deepEqual(CAMPAIGN[3].rewards,['chomp','frost']);
 assert.equal(new World({level:3}).plant('frost',2,2).ok,false);
 save.campaign.claimed.push(3);
 assert.equal(campaignUnlocked(save),4);
 assert.equal(pendingCampaignReward(save),null);
 assert.equal(new World({level:4}).plant('chomp',2,2).ok,true);
 assert.equal(new World({level:4}).plant('roll',2,2).ok,false);
 save.campaign.cleared.push(4);
 assert.equal(pendingCampaignReward(save),4);
 save.campaign.claimed.push(4);
 const restored=normalizeSave(save);
 assert.equal(campaignUnlocked(restored),5);
 assert.deepEqual(CAMPAIGN[4].rewards,['roll','magnet']);
 assert.equal(new World({level:5}).plant('roll',2,2).ok,true);
 assert.equal(new World({level:5}).plant('magnet',2,2).ok,true);
});
test('sky sun lands only in an active adventure lane',()=>{
 const w=new World({level:1});w.update(.1);w.nextSkySun=0;w.update(.1);assert.ok(w.suns.length);assert.ok(w.suns.every(s=>s.targetY>=408&&s.targetY<520));
});
test('new adventure progress preserves legacy records and resumes unclaimed rewards',()=>{
 const save=normalizeSave({unlocked:3,best:{1:80},sound:false});assert.equal(campaignUnlocked(save),1);assert.equal(save.best[1],80);assert.equal(save.sound,false);
 save.campaign.cleared.push(1);assert.equal(campaignUnlocked(save),1);let data='';const storage={getItem:()=>data,setItem:(k,v)=>data=v};persistSave(storage,save);const next=loadSave(storage);assert.deepEqual(next.campaign,{cleared:[1],claimed:[],rewardClaims:{}});next.campaign.claimed.push(1);assert.equal(campaignUnlocked(next),2);next.campaign.cleared.push(2);next.campaign.claimed.push(2);assert.equal(campaignUnlocked(next),3);
});
