import test from 'node:test';
import assert from 'node:assert/strict';
import {World,PLANTS,LEVELS} from '../dist/js/core.mjs';
import {AudioEngine} from '../dist/js/audio.mjs';
test('projectile impacts distinguish armor, flesh and freezing',()=>{
 for(const [kind,type] of [['pea','bucket'],['pea','normal'],['ice','normal']]){
  const w=new World({level:3});w.schedule=[{t:999,row:0,type:'normal',wave:1}];w.nextSkySun=999;w.spawn(type,0,600);
  w.bullets.push({id:99,x:580,oldX:580,y:200,row:0,kind});w.update(.1);
  const events=w.drainEvents(),hit=events.find(e=>e.type==='impact');assert.ok(hit);assert.equal(hit.armor,type==='bucket');assert.equal(hit.kind,kind);assert.equal(events.some(e=>e.type==='freeze'),kind==='ice');
 }
});
test('new mechanism sounds have distinct mappings and armor avoids flesh splat',()=>{
 const a=new AudioEngine({sfxVolume:1}),names=[];a.playBuffer=n=>{names.push(n);return true};a.sample=n=>{names.push(n);return true};
 a.events([{type:'roll'},{type:'magnet'},{type:'freeze'},{type:'impact',kind:'ice'},{type:'impact',kind:'pea',armor:true},{type:'impact',kind:'pea',armor:false}]);
 assert.deepEqual(names,['roll','magnet','freeze','iceHit','armor','splat']);
});
test('theme rhythm follows independent music volume and stops with pause',()=>{
 const a=new AudioEngine({sfxVolume:0,musicVolume:.5});let stopped=0;
 a.context={state:'running',currentTime:1,sampleRate:100,createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n)}),createBufferSource:()=>({connect(){},start(){},stop(){stopped++},disconnect(){}}),createGain:()=>({gain:{value:0},connect(){},disconnect(){}})};
 a.setIntensity(2);assert.ok(a.rhythmVoice);a.settings.musicVolume=0;a.sync();assert.equal(a.rhythmVoice.gain.gain.value,0);a.tick(false);assert.equal(stopped,1);assert.equal(a.rhythmVoice,null);
});
test('third-level bucket lesson is later and final wave has one bucket',()=>{
 const w=new World({level:3,seed:17});assert.equal(PLANTS.wall.cooldown,20);assert.equal(PLANTS.frost.cost,150);assert.equal(LEVELS[2].sun,550);assert.equal(PLANTS.mine.cooldown,20);
 assert.ok(w.schedule.filter(e=>e.type==='bucket').every(e=>e.wave>=6));assert.equal(w.schedule.filter(e=>e.wave===7&&e.type==='bucket').length,1);
});
