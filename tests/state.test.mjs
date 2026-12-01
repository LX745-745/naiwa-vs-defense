import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../dist/js/core.mjs';
import { normalizeSave, loadSave, persistSave, recordResult, importSaveCode, exportSaveCode, ChangeCache, SAVE_KEY } from '../dist/js/state.mjs';

test('v0.1 saves keep the legacy unlock field, best times and mute preference after migration',()=>{
  const s=normalizeSave({version:1,unlocked:3,best:{1:134,3:309},sound:false});
  assert.equal(s.version,4);assert.equal(s.unlocked,3);assert.deepEqual(s.best,{1:134,3:309});assert.equal(s.sound,false);assert.equal(s.settings.sfxVolume,.8);assert.equal(s.stats.totalKills,0);
});
test('bad or absent storage cannot prevent the game from loading',()=>{
  assert.equal(loadSave({getItem(){return '{broken';}}).unlocked,1);assert.equal(loadSave(null).unlocked,1);
  assert.equal(persistSave({setItem(){throw new Error('Quota exceeded');}},normalizeSave()),false);
});
test('saved volumes are bounded and malformed scores are discarded',()=>{
  const s=normalizeSave({unlocked:99,best:{1:'bad',2:-1},settings:{musicVolume:-2,sfxVolume:8,reducedEffects:true},stats:{totalKills:NaN,games:-1,wins:{1:4,2:-5}}});
  assert.equal(s.unlocked,LEVELS.length);assert.deepEqual(s.best,{});assert.equal(s.settings.musicVolume,0);assert.equal(s.settings.sfxVolume,1);assert.equal(s.settings.reducedEffects,true);assert.equal(s.stats.games,0);assert.equal(s.stats.wins[1],4);assert.equal(s.stats.wins[2],0);
});
test('volume, effects, records and career totals survive a full storage round trip',()=>{
  const storage={value:null,getItem(key){assert.equal(key,SAVE_KEY);return this.value;},setItem(key,value){assert.equal(key,SAVE_KEY);this.value=value;}};
  const s=normalizeSave();s.settings.musicVolume=.12;s.settings.sfxVolume=.64;s.settings.reducedEffects=true;
  recordResult(s,{level:1,won:true,kills:12,time:109});recordResult(s,{level:2,won:false,kills:9,time:80});assert.equal(persistSave(storage,s),true);
  const next=loadSave(storage);assert.deepEqual(next,s);assert.equal(next.unlocked,1);assert.equal(next.stats.totalKills,21);assert.equal(next.stats.games,2);assert.equal(next.stats.wins[1],1);assert.equal(next.stats.wins[2],0);
});
test('cached writes do not repeat for unchanged HUD values across render frames',()=>{
  const cache=new ChangeCache();let writes=0;
  for(let frame=0;frame<600;frame++){cache.update('sun',250,()=>writes++);cache.update('selected','shooter',()=>writes++);}
  assert.equal(writes,2);cache.update('sun',225,()=>writes++);assert.equal(writes,3);cache.clear();cache.update('sun',225,()=>writes++);assert.equal(writes,4);
});

test('backup round trip preserves automatic collection and the full-defense award',()=>{
  const save=normalizeSave({settings:{autoSun:true}});
  recordResult(save,{level:1,won:true,kills:11,time:70,perfect:true});
  recordResult(save,{level:1,won:true,kills:11,time:75,perfect:true});
  recordResult(save,{level:2,won:false,kills:0,time:1,perfect:true});
  const restored=importSaveCode(exportSaveCode(save)).save;
  assert.equal(restored.settings.autoSun,true);
  assert.deepEqual(restored.stats.perfect,[1]);
});
