import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine } from '../dist/js/audio.mjs';

test('user audio replaces collect, dog, squash impact and victory exactly once',()=>{
  const a=new AudioEngine({sfxVolume:.8,musicVolume:0}),played=[];
  a.sample=name=>{played.push(name);return true;};
  a.tone=()=>assert.fail('a loaded custom clip must not also play a fallback tone');
  a.events([{type:'collect'},{type:'dog'},{type:'smash'},{type:'won'}]);
  assert.deepEqual(played,['custom-collect-v1','custom-dog-v1','custom-smash-v1','custom-win-v2']);
});

test('squash windup stays quiet and mine explosion keeps its own sound',()=>{
  const a=new AudioEngine({sfxVolume:.8}),played=[];
  a.sample=name=>{played.push(name);return true;};
  a.events([{type:'windup'},{type:'explode'},{type:'lost'}]);
  assert.deepEqual(played,['potato_mine','losemusic']);
});

test('active custom clips follow live volume, mute and unmute',()=>{
  const a=new AudioEngine({sfxVolume:.8}),source={connect(){},start(){}},gain={gain:{value:0},connect(){}};
  a.context={state:'running',currentTime:1,createBufferSource:()=>source,createGain:()=>gain,destination:{}};
  a.samples.set('custom-dog-v1',{});assert.equal(a.sample('custom-dog-v1'),true);
  assert.equal(a.voices.size,1);assert.equal(gain.gain.value,.8*.65);
  a.settings.sfxVolume=.25;a.sync();assert.equal(gain.gain.value,.25*.65);
  a.enabled=false;a.sync();assert.equal(gain.gain.value,0);
  a.enabled=true;a.sync();assert.equal(gain.gain.value,.25*.65);
  source.onended();assert.equal(a.voices.size,0);
});

test('extra shots reinforce the volley without adding unbounded voices',()=>{
  const a=new AudioEngine({sfxVolume:1});let starts=0;
  a.context={state:'running',currentTime:1,createBufferSource:()=>({connect(){},start(){starts++;}}),createGain:()=>({gain:{value:0},connect(){}}),destination:{}};
  a.samples.set('throw',{});for(let i=0;i<14;i++)a.shot('throw',i);
  assert.equal(starts,10);assert.equal(a.voices.size,10);
  assert.ok([...a.voices].some(v=>v.extra>0));
});

function musicEngine() {
  const engine=new AudioEngine({sfxVolume:0,musicVolume:.35});
  const sources=[];
  engine.context={
    state:'running',currentTime:1,destination:{},
    createBufferSource(){
      const source={connect(){},disconnect(){},start(...args){this.started=args;},stop(){this.stopped=true;}};
      sources.push(source);
      return source;
    },
    createGain:()=>({gain:{value:0},connect(){},disconnect(){}}),
  };
  return {engine,sources};
}

test('rapid pickups share one custom clip and briefly duck beneath an urgent cue',()=>{
  const {engine}=musicEngine();
  engine.settings.sfxVolume=.8;
  for(const name of ['custom-collect-v1','collectTick','awooga'])engine.samples.set(name,{});
  for(let i=0;i<4;i++){
    engine.context.currentTime=1+i*.14;
    engine.events([{type:'collect'}]);
  }
  const long=[...engine.voices].filter(v=>v.kind==='collect');
  assert.equal(long.length,1);
  assert.equal([...engine.voices].filter(v=>v.kind==='collectTick').length,3);
  engine.events([{type:'danger'}]);
  const cue=[...engine.voices].find(v=>v.kind==='critical');
  assert.ok(cue);
  assert.equal(long[0].gain.gain.value,.8*.65*.32);
  cue.source.onended();
  assert.equal(long[0].gain.gain.value,.8*.65);
});

test('rolling, ridge collisions and the two throwers have distinct short cues',()=>{
  const engine=new AudioEngine({sfxVolume:1}),played=[];
  engine.playBuffer=name=>{played.push(name);return true;};
  engine.events([{type:'roll-impact'},{type:'ridge-impact'},{type:'splash',kind:'raft'},{type:'splash',kind:'lobber'}]);
  assert.deepEqual(played,['rollImpact','ridgeImpact','raftHit','lobberHit']);
});

test('BGM starts after decoding, loops once and obeys independent live volume and mute',()=>{
  const {engine,sources}=musicEngine();
  engine.tick(true);
  assert.equal(engine.musicVoice,null);
  engine.samples.set('bgm',{duration:80});
  engine.tick(true);engine.tick(true);
  assert.equal(sources.length,1);
  assert.equal(sources[0].loop,true);
  assert.equal(engine.musicVoice.gain.gain.value,.35*.70);
  engine.settings.musicVolume=0;engine.sync();
  assert.equal(engine.musicVoice.gain.gain.value,0);
  engine.settings.musicVolume=.7;engine.sync();
  assert.equal(engine.musicVoice.gain.gain.value,.7*.70);
  engine.enabled=false;engine.sync();
  assert.equal(engine.musicVoice.gain.gain.value,0);
});

test('BGM preserves its loop offset on pause and resets when starting a new game',()=>{
  const {engine,sources}=musicEngine();
  engine.samples.set('bgm',{duration:80});
  engine.tick(true);
  engine.context.currentTime=6;
  engine.tick(false);
  assert.equal(sources[0].stopped,true);
  assert.equal(engine.musicOffset,5);
  assert.equal(engine.musicVoice,null);
  engine.tick(true);
  assert.deepEqual(sources[1].started,[0,5]);
  engine.stopMusic(true);
  assert.equal(engine.musicOffset,0);
});

test('impact and new-mechanism events use distinct sounds without double flesh splat',()=>{
  const a=new AudioEngine({sfxVolume:.8}),played=[];
  a.playBuffer=(name,base)=>{played.push([name,base]);return true;};
  a.sample=name=>{played.push([name,.65]);return true;};
  a.events([
    {type:'impact',kind:'pea',armor:true},
    {type:'impact',kind:'pea',armor:false},
    {type:'impact',kind:'ice'},
    {type:'freeze'},
    {type:'magnet'},
    {type:'roll'},
  ]);
  assert.deepEqual(played.map(v=>v[0]),['armor','splat','iceHit','freeze','magnet','roll']);
});
test('rhythm is a cached two-second loop, follows music gain and stops with pause',()=>{
  const {engine,sources}=musicEngine();
  engine.samples.set('bgm',{duration:80});
  const rhythm={duration:2};engine.synthBuffer=()=>rhythm;
  engine.tick(true);engine.setIntensity(2);engine.tick(true);engine.tick(true);
  const rv=engine.rhythmVoice;
  assert.ok(rv);assert.equal(rv.source.loop,true);assert.equal(rv.source.buffer,rhythm);
  assert.equal(sources.filter(s=>s.loop&&s.buffer===rhythm).length,1);
  assert.equal(rv.gain.gain.value,.35*.28);
  engine.settings.musicVolume=.7;engine.sync();assert.equal(rv.gain.gain.value,.7*.28);
  engine.enabled=false;engine.sync();assert.equal(rv.gain.gain.value,0);
  engine.enabled=true;engine.tick(true);assert.equal(engine.rhythmVoice,rv,'same source across frames');
  engine.context.currentTime=7;engine.tick(false);
  assert.equal(rv.source.stopped,true);assert.equal(engine.rhythmVoice,null);assert.equal(engine.musicVoice,null);
});

test('enemy deaths use the dedicated sound, and menu music stops when battle starts',()=>{
  const {engine,sources}=musicEngine();
  const played=[];engine.playBuffer=name=>{played.push(name);return true;};
  engine.events([{type:'kill'}]);assert.deepEqual(played,['kill']);
  const menuBuffer={duration:4};engine.synthBuffer=name=>name==='menu'?menuBuffer:null;
  engine.menu(true);engine.tick(false);engine.tick(false);
  assert.equal(sources.length,1);
  assert.equal(sources[0].buffer,menuBuffer);
  assert.equal(sources[0].loop,true);
  engine.tick(true);assert.equal(sources[0].stopped,true);assert.equal(engine.menuVoice,null);
});

test('stage music replaces the fallback loop when its decoded score arrives',()=>{
  const {engine,sources}=musicEngine();
  engine.themeLoads.set('pool',Promise.resolve());
  engine.samples.set('bgm',{duration:80});
  engine.setTheme('pool');engine.tick(true);
  const pool={duration:36};engine.samples.set('bgm-pool',pool);engine.tick(true);
  assert.equal(sources[0].stopped,true);
  assert.equal(sources[1].buffer,pool);
});
