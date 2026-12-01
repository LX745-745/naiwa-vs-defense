const CUSTOM_SFX=Object.freeze({
  collect:'custom-collect-v1',dog:'custom-dog-v1',smash:'custom-smash-v1',won:'custom-win-v2'
});
const CLASSIC_SFX=['plant','throw','splat','chomp','potato_mine','losemusic','awooga','hugewave','finalwave','seedlift','buttonclick'];
const MAX_VOICES=32, MAX_SHOTS=10;
const MUSIC_GAIN=.70, RHYTHM_GAIN=.28, MENU_GAIN=.36;
const TAU=Math.PI*2;
const THEMES=new Set(['night','pool','roof','fog']);

export class AudioEngine {
  constructor(settings, enabled = true) {
    this.enabled=enabled;this.settings=settings;this.context=null;
    this.samples=new Map();this.sampleLoads=null;this.sampleLast=new Map();
    this.synths=new Map();this.synthContext=null;this.shotLast=new Map();
    this.voices=new Set();this.musicVoice=null;this.musicOffset=0;
    this.theme='lawn';this.themeLoads=new Map();this.resumePending=null;
    this.rhythmVoice=null;this.rhythmIntensity=0;this.menuVoice=null;this.menuWanted=false;
  }
  unlock() {
    if(!this.enabled)return;
    try {
      this.context??=new (window.AudioContext||window.webkitAudioContext)();
      if(this.context.state!=='running'&&!this.resumePending){
        this.resumePending=this.context.resume().catch(()=>{}).finally(()=>{this.resumePending=null;});
      }
      this.prepareSamples();this.loadTheme();this.ensureMenu();
    }catch{}
  }
  setTheme(map){
    const theme=THEMES.has(map)?map:'lawn';
    if(theme!==this.theme){this.stopMusic(true);this.theme=theme;}
    this.loadTheme();
  }
  loadTheme(){
    if(!this.context||this.theme==='lawn'||this.themeLoads.has(this.theme))return;
    const theme=this.theme,key=`bgm-${theme}`;
    const load=fetch(new URL(`../assets/audio/bgm-${theme}-v1.ogg`,import.meta.url))
      .then(async response=>{
        if(!response.ok)throw new Error('Theme audio unavailable');
        this.samples.set(key,await this.context.decodeAudioData(await response.arrayBuffer()));
      }).catch(()=>{});
    this.themeLoads.set(theme,load);
  }
  ui(name){
    if(name==='reward'){this.short('victory',.34,.25);return;}
    if(name==='hover'){this.short('uiHover',.16,.13);return;}
    if(!this.short(name,name==='seedlift'?.52:.35,.04)){
      this.short(name==='seedlift'?'uiSeed':'uiClick',.25,.06);
    }
  }
  prepareSamples(){
    if(this.sampleLoads||!this.context)return;
    const files=[['bgm','../assets/audio/lawn-bgm-v1.ogg'],...Object.values(CUSTOM_SFX).map(name=>[name,`../assets/audio/${name}.m4a`]),...CLASSIC_SFX.map(name=>[name,`../assets/classic/audio/${name}.ogg`])];
    this.sampleLoads=Promise.all(files.map(async ([name,path])=>{
      try{const response=await fetch(new URL(path,import.meta.url));if(!response.ok)return;this.samples.set(name,await this.context.decodeAudioData(await response.arrayBuffer()));}catch{}
    }));
  }
  synthBuffer(name){
    const a=this.context;if(!a?.createBuffer)return null;
    if(this.synthContext!==a){this.synths.clear();this.synthContext=a;}
    if(this.synths.has(name))return this.synths.get(name);
    const duration={
      roll:.55,magnet:.48,spike:.14,iceShot:.16,iceHit:.22,freeze:.38,armor:.13,armorBreak:.28,kill:.32,
      collectTick:.10,rollImpact:.15,ridgeImpact:.12,raftHit:.20,lobberHit:.19,milkShot:.14,dogImpact:.20,
      rhythm:2,menu:8,victory:.82, tandemShot:.18, spinnerShot:.15, lobShot:.24,
      heavyHit:.37, landing:.16, breach:.85, uiHover:.065, uiClick:.07, uiSeed:.16, milkMumble:.28, coneMumble:.31, bucketMumble:.42, squashLeap:.24
    }[name];
    if(!duration)return null;
    const rate=a.sampleRate,buffer=a.createBuffer(1,Math.ceil(rate*duration),rate),data=buffer.getChannelData(0);
    const noise=()=>Math.random()*2-1;
    for(let i=0;i<data.length;i++){
      const t=i/rate,env=Math.max(0,1-t/duration),attack=Math.min(1,t/.005);
      let v=0;
      if(name==='roll')v=env*(Math.sin(TAU*(72+38*env)*t)*.55+noise()*.24*(.5+.5*Math.sin(TAU*10*t)));
      else if(name==='magnet')v=env*(Math.sin(TAU*(180+720*(t/duration))*t)*.42+Math.sin(TAU*(360+1440*(t/duration))*t)*.18+noise()*.06);
      else if(name==='spike')v=env*(Math.sin(TAU*(1300+900*env)*t)*.42+noise()*.08);
      else if(name==='iceShot')v=env*(Math.sin(TAU*(1500-700*(t/duration))*t)*.36+noise()*.12);
      else if(name==='iceHit')v=env*(Math.sin(TAU*1900*t)*.32+Math.sin(TAU*2600*t)*.18+noise()*.18*env);
      else if(name==='freeze')v=env*(Math.sin(TAU*1180*t)*.3+Math.sin(TAU*1760*t)*.2+Math.sin(TAU*2350*t)*.12+noise()*.05);
      else if(name==='armor')v=env*(Math.sin(TAU*1350*t)*.44+Math.sin(TAU*2050*t)*.22+noise()*.05);
      else if(name==='armorBreak')v=(noise()*.44*Math.exp(-t*43)+(Math.sin(TAU*680*t)+.33*Math.sin(TAU*1117*t))*.17*Math.exp(-t*13))*env;
      else if(name==='collectTick')v=env*(Math.sin(TAU*880*t)*.30+Math.sin(TAU*1320*t)*.16);
      else if(name==='rollImpact'||name==='dogImpact'){
        const weight=name==='dogImpact'?81:116;
        v=(Math.sin(TAU*(weight-96*t)*t)*.64+noise()*.19)*Math.exp(-t*19)*env;
      }
      else if(name==='ridgeImpact')v=(Math.sin(TAU*1410*t)*.40+Math.sin(TAU*1870*t)*.20+noise()*.21)*Math.exp(-t*35)*env;
      else if(name==='raftHit')v=(Math.sin(TAU*(240+800*t)*t)*.40+noise()*.32)*Math.exp(-t*13)*env;
      else if(name==='lobberHit')v=(Math.sin(TAU*392*t)*.34+Math.sin(TAU*680*t)*.25+noise()*.3)*Math.exp(-t*24)*env;
      else if(name==='milkShot'||name==='tandemShot'||name==='spinnerShot'||name==='lobShot'){
        const pitch={milkShot:640,tandemShot:825,spinnerShot:380,lobShot:510}[name];
        const sweep=name==='spinnerShot'?590:-710;
        const phase=TAU*(pitch+sweep*t)*t,body=Math.exp(-t*(name==='lobShot'?12:20));
        v=(.43*Math.sin(phase)+.18*Math.sin(phase*1.98)*Math.exp(-t*25)+noise()*.17*Math.exp(-t*28))*body*env;
        if(name==='tandemShot')v*=.72+.28*Math.cos(TAU*28*t);
      }
      else if(name==='heavyHit'||name==='landing'||name==='breach'){
        const freq={heavyHit:82,landing:230,breach:59}[name];
        v=(.49*Math.sin(TAU*freq*t)*Math.exp(-t*10)+noise()*.38*Math.exp(-t*26))*env;
        if(name==='breach')v+=.21*(Math.sin(TAU*146.8*t)+.55*Math.sin(TAU*207.65*t))*Math.exp(-t*4)*(.65+.35*Math.sin(TAU*6*t))*env;
      }
      else if(name==='uiHover'||name==='uiClick'||name==='uiSeed'){
        const pitch={uiHover:620,uiClick:390,uiSeed:720}[name];
        v=(.35*Math.sin(TAU*(pitch+310*t)*t)+.09*Math.sin(TAU*pitch*2*t))*env**2;
      }
      else if(name==='kill')v=(Math.sin(TAU*(95-70*t)*t)*.45*Math.exp(-t*12)+noise()*.28*Math.exp(-t*35))*env;
      else if(name==='milkMumble'||name==='coneMumble'||name==='bucketMumble'){
        const base=name==='bucketMumble'?86:name==='coneMumble'?136:174;
        const vibrato=Math.sin(t*TAU*19)*.036;
        const phase=TAU*(base*(1+vibrato)-77*t)*t;
        const syllables=.50+.50*Math.sin(Math.PI*t/duration*2)**2;
        v=(.27*Math.sin(phase)+.17*Math.sin(phase*3)+.09*Math.sin(phase*5))*env*syllables;
      }
      else if(name==='squashLeap')v=(.21*Math.sin(TAU*(184+1170*t)*t)+.17*noise())*env**2;
      else if(name==='victory'){
        for(const [index,note] of [392,494,587,784].entries()){
          const dt=t-index*.12;
          if(dt>=0&&dt<.45)v+=.12*Math.sin(TAU*note*dt)*Math.min(1,dt/.012)*Math.exp(-dt*8);
        }
      }
      else if(name==='menu'){
        const note=[261.6,329.6,392,329.6][Math.floor(t*2)%4],env2=.5+.5*Math.sin(Math.PI*(t*2%1));
        v=.12*env2*Math.sin(TAU*note*t)+.035*Math.sin(TAU*note*2*t);
      }
      else if(name==='rhythm'){
        // Two-second loop; four soft kicks and off-beat ticks. Created once, never per frame.
        const beat=.5,phase=t%beat,kick=Math.sin(TAU*(58-20*(phase/beat))*phase)*Math.max(0,1-phase/.18);
        const tick=(t%.25)<.035?noise()*.06:0;
        v=kick*.32+tick;
      }
      data[i]=Math.max(-1,Math.min(1,v*(name==='rhythm'||name==='menu'?1:attack)));
    }
    this.synths.set(name,buffer);
    return buffer;
  }
  playBuffer(name,base=.65,kind='sfx',rate=1,pan=0){
    if(!this.enabled||!this.settings.sfxVolume)return false;
    const a=this.context;
    if(!a||a.state!=='running')return false;
    const buffer=this.samples.get(name)||this.synthBuffer(name);
    if(!buffer)return false;
    if(kind==='shoot'&&[...this.voices].filter(v=>v.kind==='shoot').length>=MAX_SHOTS)return false;
    if(this.voices.size>=MAX_VOICES){
      if(kind==='shoot')return false;
      const voices=[...this.voices];
      const oldest=voices.find(v=>v.kind==='shoot'||v.kind==='collectTick')
        ?? (kind==='critical'||kind==='result'?voices.find(v=>v.kind!=='critical'&&v.kind!=='result'):null);
      if(!oldest)return false;
      try{oldest.source.stop();}catch{}
      oldest.source.disconnect?.();oldest.gain.disconnect?.();this.voices.delete(oldest);
    }
    const source=a.createBufferSource(),gain=a.createGain();
    source.buffer=buffer;
    if(source.playbackRate)source.playbackRate.value=rate;
    const panner=pan?a.createStereoPanner?.():null;
    source.connect(gain);
    if(panner){panner.pan.value=pan;gain.connect(panner);panner.connect(a.destination);}
    else gain.connect(a.destination);
    const voice={source,gain,panner,name,base,kind,pan,extra:0};this.voices.add(voice);
    this.syncVoiceGains();
    source.onended=()=>{this.voices.delete(voice);panner?.disconnect?.();this.syncVoiceGains();};
    source.start();
    return true;
  }
  sample(name,kind='sfx'){
    if(name==='throw')return this.shot(name,undefined,.42);
    return this.playBuffer(name,.65,kind);
  }
  shot(name,plantId,base=.42,row){
    const a=this.context;if(!a||a.state!=='running')return false;
    const now=a.currentTime,key=`${name}:${plantId??'global'}`;
    if(now-(this.shotLast.get(key)??-10)<.045)return false;
    this.shotLast.set(key,now);
    const pitch=1+(((plantId??0)%7)-3)*.038,pan=Number.isFinite(row)?(row-2)*.15:0;
    const shots=[...this.voices].filter(v=>v.kind==='shoot');
    if(shots.length<MAX_SHOTS&&this.voices.size<MAX_VOICES)return this.playBuffer(name,base,'shoot',pitch,pan);
    const representative=shots.find(v=>v.name===name&&v.pan===pan)??shots.find(v=>v.name===name)??shots.at(-1);
    if(!representative)return false;
    representative.extra=Math.min(.33,representative.extra+.09);
    this.syncVoiceGains();
    return true;
  }
  short(name,base,interval,kind='sfx'){
    const time=this.context?.currentTime??0;
    if(time-(this.sampleLast.get(name)??-Infinity)<interval||!this.playBuffer(name,base,kind))return false;
    this.sampleLast.set(name,time);return true;
  }
  syncVoiceGains(){
    const priority=[...this.voices].some(v=>v.kind==='critical'||v.kind==='result');
    for(const voice of this.voices){
      const quiet=priority&&(voice.kind==='collect'||voice.kind==='collectTick'||voice.kind==='shoot');
      voice.gain.gain.value=this.enabled?this.settings.sfxVolume*voice.base*(1+voice.extra)*(quiet?.32:1):0;
    }
  }
  sync(){
    this.syncVoiceGains();
    if(this.musicVoice)this.musicVoice.gain.gain.value=this.enabled?this.settings.musicVolume*MUSIC_GAIN:0;
    if(this.rhythmVoice)this.rhythmVoice.gain.gain.value=this.enabled?this.settings.musicVolume*RHYTHM_GAIN*Math.min(1,this.rhythmIntensity/2):0;
    if(this.menuVoice)this.menuVoice.gain.gain.value=this.enabled?this.settings.musicVolume*MENU_GAIN:0;
    if(!this.enabled)this.stopResultSound();
  }
  stopResultSound(){
    for(const voice of this.voices)if(voice.kind==='result'){
      try{voice.source.stop();}catch{}
      voice.source.disconnect?.();voice.gain.disconnect?.();voice.panner?.disconnect?.();this.voices.delete(voice);
    }
  }
  stopMusic(reset=false) {
    if(this.musicVoice){
      const {source,gain,startedAt}=this.musicVoice;
      this.musicOffset=(this.musicOffset+this.context.currentTime-startedAt)%source.buffer.duration;
      source.stop();source.disconnect();gain.disconnect();
      this.musicVoice=null;
    }
    if(this.rhythmVoice){try{this.rhythmVoice.source.stop();}catch{}this.rhythmVoice.source.disconnect?.();this.rhythmVoice.gain.disconnect?.();this.rhythmVoice=null;}
    if(reset)this.musicOffset=0;
  }
  menu(on){
    this.menuWanted=!!on;
    if(on)this.ensureMenu();else this.stopMenu();
  }
  stopMenu(){
    if(this.menuVoice){try{this.menuVoice.source.stop();}catch{}this.menuVoice.source.disconnect?.();this.menuVoice.gain.disconnect?.();this.menuVoice.filter?.disconnect();this.menuVoice=null;}
  }
  ensureMenu(){
    if(!this.menuWanted||!this.enabled||!this.settings.musicVolume||!this.context||this.context.state!=='running')return;
    const score=this.samples.get('bgm');
    if(this.menuVoice){if(!score||this.menuVoice.buffer===score)return;this.stopMenu();}
    const buffer=score||this.synthBuffer('menu');if(!buffer)return;
    const source=this.context.createBufferSource(),gain=this.context.createGain();
    source.buffer=buffer;source.loop=true;gain.gain.value=this.settings.musicVolume*MENU_GAIN;
    const filter=this.context.createBiquadFilter?.();
    if(filter){filter.type='lowpass';filter.frequency.value=1150;source.connect(filter);filter.connect(gain);}else source.connect(gain);
    gain.connect(this.context.destination);source.start();
    this.menuVoice={source,gain,filter,buffer};
  }
  setIntensity(value=0){
    this.rhythmIntensity=Math.max(0,Math.min(2,Number(value)||0));
    if(this.rhythmVoice)this.rhythmVoice.gain.gain.value=this.enabled?this.settings.musicVolume*RHYTHM_GAIN*Math.min(1,this.rhythmIntensity/2):0;
    if(this.rhythmIntensity>0)this.ensureRhythm();
  }
  ensureRhythm(){
    if(!this.enabled||this.rhythmVoice||!this.context||this.context.state!=='running'||this.rhythmIntensity<=0)return;
    const buffer=this.synthBuffer('rhythm');if(!buffer)return;
    const source=this.context.createBufferSource(),gain=this.context.createGain();
    source.buffer=buffer;source.loop=true;
    gain.gain.value=this.settings.musicVolume*RHYTHM_GAIN*Math.min(1,this.rhythmIntensity/2);
    source.connect(gain);gain.connect(this.context.destination);source.start();
    this.rhythmVoice={source,gain,startedAt:this.context.currentTime};
  }
  tone(freq,duration=.09,volume=.04,type='sine',end=freq,channel='sfx') {
    const gain=volume*(channel==='music'?this.settings.musicVolume:this.settings.sfxVolume);
    if(!this.enabled||!gain||!this.context||this.context.state!=='running')return;
    const a=this.context,t=a.currentTime,o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),t+duration);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(gain,t+.009);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+duration+.02);
  }
  crunch() {
    if(!this.enabled||!this.settings.sfxVolume||!this.context||this.context.state!=='running')return;
    const a=this.context,t=a.currentTime,buffer=a.createBuffer(1,Math.round(a.sampleRate*.19),a.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(i%430<180?1:.2);
    const source=a.createBufferSource(),filter=a.createBiquadFilter(),gain=a.createGain();source.buffer=buffer;filter.type='bandpass';filter.frequency.value=950;filter.Q.value=.8;
    gain.gain.setValueAtTime(.15*this.settings.sfxVolume,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.19);source.connect(filter);filter.connect(gain);gain.connect(a.destination);source.start(t);source.stop(t+.2);
    this.tone(135,.14,.05,'triangle',55);
  }
  events(events) {
    for(const e of events) {
      if(e.type==='arrival'){
        const cue={normal:'milkMumble',cone:'coneMumble',bucket:'bucketMumble'}[e.zombieType];
        if(cue)this.short(cue,.42,9);
        continue;
      }
      if(e.type==='squash-jump'){this.short('squashLeap',.37,.09);continue;}
      if(e.type==='collect'){
        if(![...this.voices].some(v=>v.kind==='collect')&&this.sample(CUSTOM_SFX.collect,'collect'))continue;
        this.short('collectTick',.29,.09,'collectTick');continue;
      }
      if(e.type==='shoot'){
        const cue={pea:'milkShot',ice:'iceShot',spike:'spike',tandem:'tandemShot',spinner:'spinnerShot',lob:'lobShot'}[e.kind]??'throw';
        this.shot(cue,e.plantId,.44,e.row);continue;
      }
      if(e.type==='impact'){
        const strength=Math.min(1,Math.max(.28,(e.damage??20)/70));
        const rate=1+(((e.id??0)%7)-3)*.035;
        if(e.kind==='ice')this.playBuffer('iceHit',.39+.22*strength,'sfx',rate);
        else if(e.armor)this.playBuffer('armor',.43+.20*strength,'sfx',rate);
        else if(e.damage)this.playBuffer('splat',.38+.22*strength,'sfx',rate);
        else this.sample('splat');
        continue;
      }
      if(e.type==='freeze'){this.short('freeze',.38,.055);continue;}
      if(e.type==='splash'){
        if(e.hits===0&&e.kind!=='pearls')this.short('landing',.23,.065);
        else if(e.kind==='raft')this.short('raftHit',.40,.055);
        else if(e.kind==='lobber')this.short('lobberHit',.50,.055);
        else if(e.kind==='comet'||e.kind==='pearls')this.short('heavyHit',Math.min(.72,.40+(e.hits??1)*.07),.07,'critical');
        else this.tone(195,.1,.024,'sine',125);
        continue;
      }
      if(e.type==='kill'){this.short('kill',e.damage>=100?.57:.37,.045);continue;}
      if(e.type==='roll'){this.playBuffer('roll',.62);continue;}
      if(e.type==='roll-impact'){this.short('rollImpact',.55,.09);continue;}
      if(e.type==='ridge-impact'){this.short('ridgeImpact',.48,.12);continue;}
      if(e.type==='dog-impact'){this.short('dogImpact',.68,.08,'critical');continue;}
      if(e.type==='magnet'){this.playBuffer('magnet',.58);continue;}
      const original=CUSTOM_SFX[e.type]||{plant:'plant',dig:'plant',eaten:'chomp',swallow:'chomp',explode:'potato_mine',danger:'awooga',assault:'hugewave',lost:'losemusic'}[e.type]||(e.type==='wave'&&e.final?'finalwave':null);
      const critical=['dog','danger','assault'].includes(e.type)||(e.type==='wave'&&e.final);
      if(e.type==='lost')this.playBuffer('breach',.62,'result');
      if(original&&this.sample(original,e.type==='won'||e.type==='lost'?'result':critical?'critical':'sfx'))continue;
      if(e.type==='plant')this.tone(145,.09,.035,'triangle',70);
      if(e.type==='hit'&&e.damage>=100)this.short('heavyHit',.44,.09);
      if(e.type==='eaten'||e.type==='swallow')this.crunch();
      if(e.type==='explode'||e.type==='smash')this.tone(105,.36,.1,'sawtooth',28);
      if(e.type==='danger'){this.tone(330,.12,.05,'square');this.tone(247,.25,.04,'triangle');}
      if(e.type==='assault')this.tone(185,.35,.045,'triangle',140);
      if(e.type==='dog'){this.tone(140,.4,.07,'sawtooth',70);this.tone(330,.3,.035,'square',150);}
      if(e.type==='armed')this.tone(410,.12,.02);
      if(e.type==='armor')this.short('armorBreak',.62,.06,'critical');
      if(e.type==='won')this.playBuffer('victory',.62,'result');

    }
  }
  tick(playing) {
    if(!playing||!this.enabled){
      this.stopMusic();
      if(this.enabled)this.ensureMenu();else this.stopMenu();
      return;
    }
    this.stopMenu();
    const context=this.context,buffer=this.samples.get(`bgm-${this.theme}`)??this.samples.get('bgm');
    if(this.musicVoice&&this.musicVoice.source.buffer!==buffer)this.stopMusic(true);
    if(!this.musicVoice&&buffer&&context?.state==='running'){
      const source=context.createBufferSource(),gain=context.createGain();
      source.buffer=buffer;source.loop=true;
      gain.gain.value=this.settings.musicVolume*MUSIC_GAIN;
      source.connect(gain);gain.connect(context.destination);
      this.musicVoice={source,gain,startedAt:context.currentTime};
      source.start(0,this.musicOffset);
    }
    this.ensureRhythm();
  }
}
