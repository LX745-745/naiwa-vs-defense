import { BOARD, PLANTS, ZOMBIES, RANGE, position, rangePreview } from './core.mjs?v=0.9.16';
import { VIEW,SX,SY,sunRadius,applyWorldTransform,plantRowOffset,ClassicZombies,loadClassic,zombieTone } from './scene.mjs?v=0.9.16';
import { drawArena, drawArenaCover, drawTerrainHints, terrainMark, lobColors } from './arena-art.mjs?v=0.9.16';
import { drawPlantMesh, plantAnchor, plantPose } from './plant-motion.mjs?v=0.9.16';
import { burstEffects, drawBurst, loadBurstArt, loadBurstMotion } from './burst-art.mjs?v=0.9.16';
import { drawActionFrame, loadPlantAction, plantActionPhase, poseSample, rollingSample, terminalAction, terminalSample } from './plant-actions.mjs?v=0.9.16';
import { NIGHT_DEW } from './expansion.mjs?v=0.9.16';
const TAU = Math.PI * 2;
const clamp = (x,a,b) => Math.min(b, Math.max(a,x));
const spriteRequests=new Map();
const introPlants=['sunflower','shooter','wall','mine','squash'];
const directShooters=new Set(['shooter','frost','cactus','tandem','spinner']);
const burstPlants=new Set(['mine','squash','comet','pearls']);
const lobOrigin={raft:[23,-22],lobber:[27,-41],comet:[18,-49],dew:[28,-39]};
const propsByMap={pool:['duck'],roof:['headband','pole','pot'],fog:['headband','pole']};
const stageArt=new Set(Object.values(propsByMap).flat());
const roofLift=19;

function spriteURL(type){
  const directory=stageArt.has(type)?'stage-props-v1':type==='dog'||type==='sun'?'sprites-v1':'sprites-v2';
  return new URL(`../assets/${directory}/${type}.webp`,import.meta.url).href;
}

function loadSprite(type){
  if(!spriteRequests.has(type)){
    const img=new Image();
    img.src=spriteURL(type);
    const task=img.decode().then(()=>({
      image:img, rect:[0,0,img.naturalWidth,img.naturalHeight], ratio:img.naturalWidth/img.naturalHeight,
    })).catch(error=>{spriteRequests.delete(type);throw error;});
    spriteRequests.set(type,task);
  }
  return spriteRequests.get(type);
}

export async function loadImages() {
  const intro=Promise.all(introPlants.map(async type=>[type,await loadSprite(type)]));
  const [classic,dog,sun,plants,bursts]=await Promise.all([loadClassic(),loadSprite('dog'),loadSprite('sun'),intro,loadBurstArt()]);
  return {classic,dog,sun,plants:Object.fromEntries(plants),bursts};
}

export const DOG_LAYOUT=Object.freeze({homeX:97,drawOffset:70,halfWidth:22,drawWidth:44,rowLabelX:167,rowLabelY:-28,firstPlantLeft:BOARD.x+BOARD.cw/2-53});
export class Renderer {
  constructor(canvas, images) {
    this.canvas=canvas;this.ctx=canvas.getContext('2d');this.images=images;this.fx=[];this.ambient=0;this.shakeTime=0;this.reducedEffects=false;this.alerts=[];this.classic=images.classic;this.classicZombies=new ClassicZombies(images.classic);
    this.stageProps={};this.zombieColors=new WeakMap();this.zombieHits=new WeakMap();
    this.plants=images.plants;this.dog=images.dog;this.crowded=false;this.actions={};
    const dpr=Math.min(2,window.devicePixelRatio||1);canvas.width=VIEW.width*dpr;canvas.height=VIEW.height*dpr;this.dpr=dpr;
  }
  cardURL(type){return spriteURL(type);}
  zombiePortrait(type){
    this.zombiePortraits??=new Map();
    if(!this.zombiePortraits.has(type)){
      const portrait=document.createElement('canvas');portrait.width=176;portrait.height=166;
      const context=portrait.getContext('2d');
      context.translate(88,134);context.scale(SX*1.18,SY*1.18);
      this.drawZombie({type,armor:ZOMBIES[type].armor},0,0,'walk',0,{context});
      this.zombiePortraits.set(type,portrait.toDataURL());
    }
    return this.zombiePortraits.get(type);
  }
  async loadStageProps(map){
    await Promise.all((propsByMap[map]??[]).map(async type=>{
      this.stageProps[type]=await loadSprite(type);
    }));
    if(this.stageProps.headband)this.classicZombies.gear(this.stageProps.headband.image);
  }
  async loadPlants(types){
    const loadActions=types.map(async type=>{
      const [sprite,action]=await Promise.all([
        this.plants[type]??loadSprite(type),
        this.actions[type]??loadPlantAction(type),
      ]);
      this.plants[type]=sprite;
      this.actions[type]=action;
    });
    if(!this.burstMotion&&types.some(type=>burstPlants.has(type))){
      loadActions.push(loadBurstMotion().then(image=>{this.burstMotion=image;}));
    }
    await Promise.all(loadActions);
  }
  actionSprite(type,index,x,y,w,h,alpha=1,flash=false,pose=null){
    const image=this.actions[type];
    if(this.reducedEffects||index==null||!image)return false;
    const c=this.ctx, height=Math.min(w/this.plants[type].ratio,h);
    c.save();c.translate(x,y);c.scale(1,SX/SY);c.globalAlpha=alpha;
    if(flash)c.filter=`brightness(${1+flash*.27})`;
    drawActionFrame(c,image,index,height,pose);
    c.restore();
    return true;
  }
  sprite(s,x,y,w,h,{flip=false,angle=0,scaleX=1,scaleY=1,alpha=1,flash=false,stride=0,pose=null}={}) {
    const ctx=this.ctx;let dw=Math.min(w,h*s.ratio),dh=dw/s.ratio;
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(flip?-scaleX:scaleX,scaleY*SX/SY);ctx.globalAlpha=alpha;
    if(flash)ctx.filter=`brightness(${1+flash*.28})`;
    if(pose){
      drawPlantMesh(ctx,s,dw,dh,pose);
    }else if(stride){
      const [left,top,width,height]=s.rect,split=Math.round(height*.73),upper=dh*split/height;
      ctx.drawImage(s.image,left,top,width,split,-dw/2,-dh,dw,upper);
      for(let side=0;side<2;side++){
        ctx.save();ctx.translate((side-.5)*dw/2,upper-dh);ctx.rotate((side?1:-1)*stride);
        ctx.drawImage(s.image,left+side*width/2,top+split-1,width/2,height-split+1,-dw/4,-1,dw/2,dh-upper+1);
        ctx.restore();
      }
    }else ctx.drawImage(s.image,...s.rect,-dw/2,-dh,dw,dh);
    ctx.restore();
  }
  shadow(x,y,w=34,alpha=.18){const c=this.ctx;c.save();c.fillStyle=`rgba(23,35,10,${alpha})`;c.beginPath();c.ellipse(x,y,w,w*.25,0,0,TAU);c.fill();c.restore();}
  clearTransient(){this.fx=[];this.alerts=[];this.shakeTime=0;}
  pushEvents(events){
    const addText=item=>{if(this.fx.filter(f=>f.text&&!Number.isFinite(f.amount)).length<8)this.fx.push(item);};
    const combineDamage=(effect,amount)=>{
      effect.amount+=amount;effect.hits=(effect.hits||1)+1;
      effect.text=`−${effect.amount} ×${effect.hits}`;
    };
    for(const e of events){
      if(e.type==='splash'||e.type==='explode'||e.type==='smash'){
        const terminal=terminalAction(e);
        const missedThrow=e.type==='splash'&&e.kind!=='pearls'&&e.hits===0;
        if(!this.reducedEffects&&terminal){
          this.fx.push({x:e.x,y:e.y+42+plantRowOffset(e.row)/SY,age:0,life:terminal.life,
            startedAt:e.time,terminal});
        }
        const bursts=burstEffects(e,this.reducedEffects);
        if(missedThrow){
          this.fx.push({x:e.x,y:e.y,row:e.row,radius:25,age:0,life:.28,color:'#dac9ac'});
          if(!this.reducedEffects)addText({x:e.x,y:e.y-9,vy:-24,age:0,life:.42,text:'落空',damageId:'miss',color:'#eadcc4'});
        }else if(bursts.length)this.fx.push(...bursts.map(effect=>({...effect,startedAt:e.time})));
        else if(e.type==='splash')this.fx.push({x:e.x,y:e.y,row:e.row,radius:e.radius,age:0,life:.55,color:lobColors[e.kind]});
      }
      if(e.type==='ridge-impact')this.fx.push({x:e.x,y:e.y-18,radius:21,age:0,life:.23,color:'#f5d1a5'});
      if(e.type==='dog'&&!this.reducedEffects)this.shakeTime=.23;
      if(e.type==='dog-impact'&&!this.reducedEffects){
        this.shakeTime=Math.max(this.shakeTime,.16);
        this.fx.push({x:e.x,y:e.y+13,age:0,life:.22,radius:58,color:'#fff0a3'});
      }
      if(e.type==='impact'){
        const color=e.kind==='ice'?'#b5efff':e.armor?'#ffd883':'#fff4c2';
        const spark=this.fx.find(f=>f.impact&&f.id===e.id&&e.id!==undefined&&f.age<.12);
        if(spark)Object.assign(spark,{x:e.x,y:e.y,age:0,color,armor:e.armor});
        else this.fx.push({x:e.x,y:e.y,id:e.id,row:e.row,impact:true,armor:e.armor,color,age:0,life:this.reducedEffects?.1:e.armor?.25:.20});
        if(!this.reducedEffects&&(e.armor||e.kind==='ice')){
          for(let i=0;i<4;i++)this.fx.push({x:e.x,y:e.y,vx:(Math.random()-.5)*200,vy:-35-Math.random()*90,age:0,life:.2+Math.random()*.22,color,size:2+Math.random()*3});
        }
      }
      if(e.type==='freeze'&&!this.reducedEffects){
        const frost=this.fx.find(f=>f.frost&&e.id!==undefined&&f.id===e.id);
        if(frost)Object.assign(frost,{x:e.x,y:e.y+18,age:0});
        else this.fx.push({x:e.x,y:e.y+18,id:e.id,age:0,life:.55,frost:true});
      }
      if(e.type==='magnet'){
        this.fx.push({x:e.fromX,y:e.fromY-58,toX:e.x,toY:e.y-34,age:0,life:.48,magnetFly:true});
      }
      if(e.type==='combo'&&!this.reducedEffects){
        const combo=this.fx.find(f=>f.comboRow===e.row&&f.age<.45);
        if(!combo)this.fx.push({x:e.x,y:e.y+29,age:0,life:.75,vy:-18,text:e.label,comboRow:e.row,damageId:'combo',color:'#aaf6e5'});
      }
      if(e.type==='mine-lost'){
        this.fx=this.fx.filter(f=>!((f.mineLost||f.damageId==='fuse')&&f.x===e.x));this.alerts=this.alerts.filter(a=>a.type!=='mine-unready'||a.row!==e.row);
        this.fx.push({x:e.x,y:e.y,age:0,life:2.2,mineLost:true,remaining:e.remaining});
      }
      if(e.type==='mine-unready'){
        addText({x:e.x,y:e.y-52,vx:0,vy:-18,age:0,life:1.15,text:`还没好！${e.remaining}s`,color:'#ffd98d',damageId:'fuse'});
        this.alerts=this.alerts.filter(a=>a.plantRow!==e.row||a.type!=='mine-unready');
        this.alerts.push({row:e.row,plantRow:e.row,type:'mine-unready',age:0,life:1.2,label:'还没好'});
      }
      if(e.type==='line-crossed'){
        this.alerts=this.alerts.filter(a=>a.type!=='line-crossed'||a.row!==e.row);
        this.alerts.push({row:e.row,type:e.type,col:e.cell?.col,age:0,life:5,label:'已过中线'});
      }
      if(e.type==='arrival'){
        this.alerts=this.alerts.filter(a=>a.row!==e.row||a.type!=='arrival');
        this.alerts.push({row:e.row,type:'arrival',zombieType:e.zombieType,age:0,life:(e.lead??2.5)+.2});
      }
      if(['danger','assault','dog','eaten'].includes(e.type)){
        this.alerts=this.alerts.filter(a=>a.row!==e.row||a.type!==e.type);
        this.alerts.push({row:e.row,type:e.type,age:0,life:e.type==='assault'?6:e.type==='danger'?4:2.5,label:e.type==='assault'?'强攻':e.type==='danger'?(e.spent?'告急 · 无奶狗':'告急'):e.type==='dog'?'奶狗出动':'补防线'});
      }
      if(e.type==='eaten'&&e.plantType){
        this.fx.push({x:e.x,y:e.y,row:e.row,fallenPlant:e.plantType,age:0,life:.42});
      }
      if(e.type==='damage'&&e.amount>0&&!this.reducedEffects){
        const row=e.row??clamp(Math.floor((e.y+65-BOARD.y)/BOARD.ch),0,BOARD.rows-1);
        const existing=this.fx.find(f=>f.damageId===e.id&&f.armor===!!e.armor);
        if(existing){
          combineDamage(existing,e.amount);
          existing.age=Math.min(existing.age,.35);
        }else{
          const laneDamage=this.fx.filter(f=>f.damageRow===row);
          if(laneDamage.length>=6){
            const oldest=laneDamage.reduce((a,b)=>a.age>b.age?a:b);
            if(oldest.amount>=100&&e.amount<100)continue;
            this.fx.splice(this.fx.indexOf(oldest),1);
          }
          this.fx.push({x:e.x+(e.armor?-13:14),y:e.y+89+(e.armor?21:0),vx:0,vy:-36,age:0,life:.7,
            text:`−${e.amount}`,amount:e.amount,armor:!!e.armor,damageId:e.id,damageRow:row,color:e.armor?'#abe9ff':'#fff0a7'});
        }
      }
      if(e.type==='explode'||e.type==='smash'){
        this.fx.push({x:e.x,y:e.y,row:e.row,ground:e.type,age:0,life:e.type==='explode'?5.5:3.8,
          label:e.hits===undefined?null:e.hits?`${e.type==='explode'?'奶包':'奶瓜'} · 击败 ${e.kills}`:'奶瓜 · 未命中'});
        if(!this.reducedEffects)this.shakeTime=Math.max(this.shakeTime,e.type==='explode'?.18:.32);
      }
      if((e.type==='roll'||e.type==='roll-impact')&&!this.reducedEffects){for(let i=0;i<7;i++)this.fx.push({x:e.x-20,y:e.y+30,vx:-30-Math.random()*80,vy:-20-Math.random()*55,age:0,life:.35+Math.random()*.35,color:'#c9ae74',size:2+Math.random()*4});}
      if(e.type==='swallow'&&!this.reducedEffects&&!this.actions?.chomp){
        this.fx.push({x:e.x+18,y:e.y,age:0,life:.42,chompBite:true});
        const mouthX=e.x+32;
        for(let i=0;i<6;i++){
          const x=(e.fromX??mouthX)+(i-2)*4,y=e.y-31+i*5;
          this.fx.push({x,y,vx:(mouthX-x)*5,vy:(e.y-20-y)*5,age:0,life:.2,color:'#fce5a4',size:4});
        }
      }
      let n=0,color='#c4db76';
    if(e.type==='plant'||e.type==='dig'||e.type==='pot-break'){n=9;color=e.type==='pot-break'?'#d78554':'#997147';}
      if(e.type==='hit'){n=3;color='#a7bf62';}
      if(e.type==='impact'&&!e.armor&&e.kind!=='ice'){n=4;color='#eacb8d';}
      if(e.type==='kill'){n=6;color='#b4b887';}
      if(e.type==='produce'){n=8;color='#ffe891';}
      if(e.type==='eaten'){n=14;color='#a9bc6a';}
      if(this.reducedEffects)n=0;
      else if(this.crowded)n=Math.min(n,5);
      for(let i=0;i<n;i++)this.fx.push({x:e.x,y:e.y+(e.type==='plant'?30:0),vx:(Math.random()-.5)*115,vy:-30-Math.random()*100,age:0,life:.4+Math.random()*.55,color,size:2+Math.random()*4});
      if(e.type==='collect')addText({x:e.x+21,y:e.y+17,vx:13,vy:-39,age:0,life:.8,text:`+${e.value}`,color:'#fff1a2'});
      if(e.type==='armor'&&!this.reducedEffects){
        this.fx=this.fx.filter(f=>f.damageId!==e.id||!f.armor||e.id===undefined);
        addText({x:e.x,y:e.y+32,vx:8,vy:-19,age:0,life:1.05,text:'护甲破裂',color:'#ffe2a0',damageId:'armor'});
        this.fx.push({x:e.x,y:e.y-45,vx:55,vy:-120,age:0,life:.54,armorDrop:e.zombieType});
      }
      if(e.type==='magnet'&&!this.reducedEffects)addText({x:e.targetX,y:e.targetY-65,vx:0,vy:-30,age:0,life:.9,text:'铁桶吸走',color:'#d4eef1',damageId:'magnet'});
    }
    // Decorative debris shares a pool. Impact, armor and wave cues have their own lifetimes.
    const debris=this.fx.filter(f=>f.size);
    if(debris.length>140){
      const discarded=new Set(debris.slice(0,debris.length-140));
      this.fx=this.fx.filter(f=>!discarded.has(f));
    }
  }
  render(world,{selected=null,hover=null,sunHover=null,tutorialCell=null,tutorialSun=null,focusZombie=null,autoSun=false,interactive=true,animate=true,plantOffset=0,scouting=false}={},delta=0){
    const c=this.ctx,t=world.time,actionTime=t+plantOffset;this.ambient+=delta;
    const plantLift=world.level.map==='roof'?roofLift:0;
    const water=(z)=>z.type==='swimmer'&&world.terrain(z.row,Math.floor((z.x-BOARD.x)/BOARD.cw))==='water';
    this.crowded=world.plants.length>=40;
    if(animate)this.shakeTime=Math.max(0,this.shakeTime-delta);
    c.setTransform(this.dpr,0,0,this.dpr,0,0);c.clearRect(0,0,VIEW.width,VIEW.height);
    c.save();
    if(!world.level.map){
      c.filter='saturate(.76) brightness(.96)';
      c.drawImage(this.classic.images['background1.jpg'],-VIEW.backgroundOffset,0);
    }
    if(world.adventure&&world.activeRows.length<5){
      c.drawImage(this.classic.images['background1unsodded.jpg'],-VIEW.backgroundOffset,0);
      for(const row of world.activeRows){const y=80+row*100;c.drawImage(this.classic.images['background1.jpg'],VIEW.backgroundOffset+30,y,744,100,30,y,744,100);}
      // Unify the copied row strips: soft mowing bands instead of visible tile seams.
      c.save();
      c.fillStyle='rgba(72,112,46,.10)';
      for(let y=0;y<500;y+=12)c.fillRect(30,80+y,744,6);
      for(let row=0;row<5;row++){
        if(world.activeRows.includes(row))continue;
        const y=80+row*100;
        c.fillStyle='rgba(43,35,22,.25)';c.fillRect(30,y,744,100);
        c.strokeStyle='rgba(28,24,16,.12)';c.lineWidth=2;c.setLineDash([16,18]);
        for(let x=30;x<774;x+=48){c.beginPath();c.moveTo(x,y+96);c.lineTo(x+28,y+8);c.stroke();}
        c.setLineDash([]);
        c.fillStyle='rgba(246,229,176,.32)';c.font='bold 10px sans-serif';c.textAlign='left';
        c.fillText('待开垦',44,y+56);
        c.fillStyle='rgba(120,147,79,.28)';for(let x=150;x<760;x+=190){c.beginPath();c.ellipse(x,y+73,18,4,0,0,TAU);c.fill();}
      }
      c.restore();
    }
    c.restore();
    applyWorldTransform(c,this.dpr);
    if(!scouting&&this.shakeTime>0&&!this.reducedEffects)c.translate(Math.sin(this.ambient*95)*4*this.shakeTime/.33,0);
    if(world.level.map){c.save();drawArena(c,world,animate&&!this.reducedEffects);if(interactive)drawTerrainHints(c,world,selected,hover);c.restore();}
    if(scouting){
      for(const pot of world.pots)this.drawPot(pot,t);
      if(world.level.map)drawArenaCover(c,world.level.map);
      return;
    }
    c.save();
    if(animate){for(const a of this.alerts)a.age+=delta;this.alerts=this.alerts.filter(a=>a.age<a.life);}
    for(const a of this.alerts.filter(item=>item.type!=='arrival')){const y=BOARD.y+a.row*BOARD.ch;const glow=c.createLinearGradient(BOARD.x,y,BOARD.right,y);glow.addColorStop(0,'rgba(197,91,32,.28)');glow.addColorStop(.42,'rgba(197,91,32,.05)');glow.addColorStop(1,'rgba(197,91,32,.12)');c.fillStyle=glow;c.fillRect(BOARD.x,y+8,BOARD.cw*BOARD.cols,BOARD.ch-16);}
    if(interactive)this.drawPlantingGrid(world);
    if(world.retryPrep&&world.retryMark){
      const {row,col}=world.retryMark,y=BOARD.y+row*BOARD.ch;
      c.fillStyle='#ffe49132';c.fillRect(BOARD.x,y,BOARD.right-BOARD.x,BOARD.ch);
      c.strokeStyle='#ffe596';c.lineWidth=4;c.strokeRect(BOARD.x+2,y+2,BOARD.right-BOARD.x-4,BOARD.ch-4);
      if(col!=null){c.fillStyle='#fff1b64d';c.fillRect(BOARD.x+col*BOARD.cw+3,y+3,BOARD.cw-6,BOARD.ch-6);}
    }
    if(tutorialCell){
      const x=BOARD.x+tutorialCell.col*BOARD.cw,y=BOARD.y+tutorialCell.row*BOARD.ch;
      c.fillStyle='#fff0a734';c.fillRect(x+4,y+4,BOARD.cw-8,BOARD.ch-8);
      c.strokeStyle='#fff4a7';c.lineWidth=5;c.strokeRect(x+4,y+4,BOARD.cw-8,BOARD.ch-8);
    }
    c.restore();
    if(interactive&&hover&&selected&&selected!=='shovel'&&world.activeRows.includes(hover.row)){
      const rp=rangePreview(selected),p=position(hover.row,hover.col);
      if(rp){
        c.save();
        if(selected==='mine'){
          this.drawMineGuide(world,hover,p,rp);
        }else if(rp.kind==='lane'){
          const ridge=world.ridgeX(hover.row),cfg=PLANTS[selected];
          const end=(!cfg.lobs&&cfg.attackInterval&&p.x<ridge)?Math.min(ridge,BOARD.right):BOARD.right;
          const x1=Math.max(BOARD.x,p.x-rp.back),x2=Math.min(end,p.x+rp.forward);
          const behind=world.placementWarning(selected,hover.row,hover.col);
          if(behind)this.callout(p.x,p.y+40,'敌人已在左侧 · 建议向左补位','#fff0d2','#703026f0');
          for(const row of world.activeRows.filter(row=>Math.abs(row-hover.row)<=(rp.rows??0))){
            const y=BOARD.y+row*BOARD.ch;
            c.fillStyle='rgba(255,242,164,.10)';c.fillRect(x1,y+7,x2-x1,BOARD.ch-14);
            c.strokeStyle=behind?'#ffa58e':'#fff2a4b8';c.lineWidth=2;c.setLineDash([8,7]);c.strokeRect(x1,y+7,x2-x1,BOARD.ch-14);c.setLineDash([]);
            c.fillStyle='rgba(255,242,164,.8)';c.beginPath();c.moveTo(x2-7,y+BOARD.ch/2);c.lineTo(x2-21,y+BOARD.ch/2-8);c.lineTo(x2-21,y+BOARD.ch/2+8);c.closePath();c.fill();
          }
        }else{
          c.fillStyle='rgba(207,238,247,.10)';c.strokeStyle='rgba(207,238,247,.65)';c.lineWidth=2;c.setLineDash([8,7]);
          c.beginPath();c.ellipse(p.x,p.y,rp.radius,PLANTS[selected].radius?rp.radius:rp.radius*SX/SY,0,0,TAU);c.fill();c.stroke();c.setLineDash([]);
          if(rp.rows){for(const row of world.activeRows)if(Math.abs(row-hover.row)<=rp.rows&&row!==hover.row){c.fillStyle='rgba(207,238,247,.035)';c.fillRect(BOARD.x,BOARD.y+row*BOARD.ch,BOARD.cw*BOARD.cols,BOARD.ch);}}
        }
        c.restore();
      }
    }
    for(const f of this.fx)if(f.ground)this.drawSkillMark(f);
    for(let row=0;row<5;row++){
      if(!world.activeRows.includes(row))continue;
      const y=position(row,0).y;
      const dog=world.dogs[row];
      c.save();c.translate(DOG_LAYOUT.rowLabelX,y+DOG_LAYOUT.rowLabelY);c.scale(1/SX,1/SY);
      c.fillStyle='rgba(47,36,20,.84)';c.fillRect(-13,-16,26,20);
      c.strokeStyle='#c9a86a';c.lineWidth=1.2;c.strokeRect(-13,-16,26,20);
      c.fillStyle='#fff0bd';c.font='bold 12px sans-serif';c.textAlign='center';c.fillText(String(row+1),0,-2);
      c.fillStyle=dog.state==='ready'?'#bfd778':dog.state==='running'?'#ffe28a':'#8a806b';c.font='bold 9px sans-serif';
      c.fillText(dog.state==='spent'?'狗·已用':'狗',0,26);
      c.restore();
      if(dog.state==='ready'){
        const running=false,center=dog.x+DOG_LAYOUT.drawOffset,pose=(row*3+row%2)%4;
        const bob=this.reducedEffects||!animate?0:Math.sin(this.ambient*(2.2+pose*.12)+row*1.7)*(1.2+pose*.28);
        c.save();c.fillStyle='rgba(255,239,171,.55)';c.strokeStyle='#fff0b5';c.lineWidth=2;c.beginPath();c.ellipse(center,y+43,19,8,0,0,TAU);c.fill();c.stroke();c.restore();
        this.shadow(center,y+42,19);
        this.sprite(this.dog,center,y+44+bob,DOG_LAYOUT.drawWidth,76,{flip:pose%2===0,angle:(pose-1.5)*.018,scaleX:.95+pose*.025,scaleY:1.02-pose*.012});
        if(hover?.row===row&&!selected&&hover.col===0){c.save();c.font='14px sans-serif';c.textAlign='left';c.fillStyle='#fff4c9';c.strokeStyle='#302519';c.lineWidth=3;c.strokeText(`${row+1}号奶狗 · 一次性最后防线`,BOARD.x,y-65);c.fillText(`${row+1}号奶狗 · 一次性最后防线`,BOARD.x,y-65);c.restore();}
      }else if(dog.state==='spent'){c.save();c.strokeStyle='rgba(76,67,43,.3)';c.lineWidth=2;c.setLineDash([3,5]);c.beginPath();c.ellipse(DOG_LAYOUT.homeX+DOG_LAYOUT.drawOffset,y+37,19,8,0,0,TAU);c.stroke();c.restore();}
      for(const pot of world.pots??[])if(pot.row===row)this.drawPot(pot,t);
      for(const p of world.plants.filter(p=>p.row===row&&p.action!=='jump')){
        this.drawPlant(p,actionTime,p.type==='raft'&&world.terrain(p.row,p.col)==='water',plantOffset,plantLift);
      }
      for(const f of this.fx)if(f.fallenPlant&&f.row===row){
        const progress=clamp(f.age/f.life,0,1),scale=1-progress*.32;
        this.sprite(this.plants[f.fallenPlant],f.x,f.y+42-plantLift+plantRowOffset(row)/SY,92,105,{
          alpha:1-progress,angle:this.reducedEffects?0:-progress*.46,scaleX:scale,scaleY:scale,
        });
      }
      for(const z of world.corpses.filter(z=>z.row===row&&world.visible(z.row,z.x))){
        const swimming=water(z);
        if(!swimming)this.shadow(z.x,y+43,25);
        const elapsed=t-z.diedAt,fall=this.reducedEffects?0:clamp((elapsed-.08)/.52,0,1);
        this.drawZombie(z,z.x+fall*21,y+44+(swimming?19:0)+fall*(swimming?21:13),'death',elapsed,{
          alpha:1-clamp((elapsed-.15)/.7,0,1), swimming,fall,tone:zombieTone(this.zombieHits,z,t,animate),
        });
      }
      const laneZombies=world.zombies.filter(z=>z.row===row&&world.visible(z.row,z.x)).sort((a,b)=>b.x-a.x||a.id-b.id);
      for(const [zi,z] of laneZombies.entries()){
        const recoil=this.reducedEffects?0:Math.max(0,1-(t-z.hitAt)/.14)*8+Math.sin(Math.PI*clamp(1-(t-(z.armorBrokenAt??-10))/.36,0,1))*13,jitter=this.reducedEffects?0:(zi%3-1)*2;
        const swimming=water(z), bob=swimming&&!this.reducedEffects?Math.sin(z.age*7)*2:0;
        const lift=z.vault?Math.sin(z.vault.progress*Math.PI)*(this.reducedEffects?22:58):0;
        if(!swimming)this.shadow(z.x,y+43,25);
        if(z.id===focusZombie){
          c.save();c.strokeStyle='#fff0b7';c.lineWidth=4;c.beginPath();c.ellipse(z.x,y+41,37,11,0,0,TAU);c.stroke();c.restore();
        }
        this.drawZombie(z,z.x+recoil+jitter,y+44-lift+(swimming?19:0)+bob,z.state==='bite'?'eat':'walk',z.age*(.88+(z.id%7)*.04)+(z.id%13)*.13,{
          swimming,tone:zombieTone(this.zombieHits,z,t,animate),
        });
      }
      for(const p of world.plants.filter(p=>p.row===row&&p.action==='jump')){
        this.drawPlant(p,actionTime,false,plantOffset,plantLift*(1-clamp((p.actionT+plantOffset)/.6,0,1)));
      }
      if(dog.state==='running'){
        const sinceImpact=t-(dog.impactAt??-10),lag=this.reducedEffects?0:38*Math.sin(Math.PI*clamp(sinceImpact/.13,0,1));
        const center=dog.x+DOG_LAYOUT.drawOffset-lag,pose=(row*3+row%2)%4,bob=this.reducedEffects||!animate?0:Math.sin(dog.t*36+pose)*3.4;
        this.shadow(center,y+42,19);
        const braced=!this.reducedEffects&&sinceImpact<.10,launch=!this.reducedEffects&&dog.t<.17;
        const stride=!this.reducedEffects&&animate&&!braced?Math.sin(dog.t*36)*.30:0;
        this.sprite(this.dog,center,y+44+(braced?0:bob),DOG_LAYOUT.drawWidth,76,{
          angle:launch?-.16:braced?.09:-.03,scaleX:braced?1.13:launch?1.08:1,scaleY:braced?.87:launch?.89:1,stride
        });
        if(!this.reducedEffects){c.save();c.strokeStyle='rgba(255,241,178,.7)';c.lineWidth=3;for(let j=0;j<3;j++){c.beginPath();c.moveTo(dog.x-55-j*10,y+10+j*9);c.lineTo(dog.x-95-j*10,y+10+j*9);c.stroke();}c.restore();}
      }
    }
    for(const a of this.alerts.filter(item=>item.type==='arrival')){
      const y=position(a.row,0).y;c.save();const g=c.createLinearGradient(BOARD.right-90,0,BOARD.right,0);g.addColorStop(0,'rgba(255,224,137,0)');g.addColorStop(1,'rgba(255,224,137,.26)');c.fillStyle=g;c.fillRect(BOARD.right-90,y+18,90,64);c.fillStyle='#f2d27e';c.beginPath();c.moveTo(BOARD.right-22,y+50);c.lineTo(BOARD.right-8,y+42);c.lineTo(BOARD.right-8,y+58);c.closePath();c.fill();c.restore();
      if(ZOMBIES[a.zombieType]?.special){
        c.save();terrainMark(c,BOARD.right-37,y+49,a.zombieType==='swimmer'?'≈':'↗','#fff0ba');c.restore();
      }
    }
    for(const row of new Set(this.alerts.filter(a=>a.type!=='arrival').map(a=>a.row))){const a=this.alerts.filter(a=>a.row===row&&a.type!=='arrival').sort((a,b)=>(a.type==='danger'?-1:0)-(b.type==='danger'?-1:0)||a.age-b.age)[0],y=position(row,0).y;
      c.save();c.fillStyle='#b22b1f';c.beginPath();c.moveTo(BOARD.right+5,y);c.lineTo(BOARD.right+21,y-10);c.lineTo(BOARD.right+21,y+10);c.closePath();c.fill();c.restore();
    }
    if(interactive&&selected&&hover&&world.activeRows.includes(hover.row)){const x=BOARD.x+hover.col*BOARD.cw,y=BOARD.y+hover.row*BOARD.ch;c.save();c.strokeStyle=selected==='shovel'||world.canPlant(selected,hover.row,hover.col).ok?'#fff1a6':'#ff9e8c';c.lineWidth=4;c.setLineDash([7,4]);c.strokeRect(x+2,y+3,BOARD.cw-4,BOARD.ch-6);c.setLineDash([]);c.restore();}
    if(selected&&selected!=='shovel'&&hover&&world.canPlant(selected,hover.row,hover.col).ok){
      const p=position(hover.row,hover.col);
      if(selected==='pot')this.drawPot({...p,row:hover.row},t,.55);
      else this.sprite(this.plants[selected],p.x,p.y+40-plantLift+plantRowOffset(hover.row)/SY,93,105,{alpha:.43});
    }
    if(interactive&&hover&&['pot','shovel'].includes(selected)&&world.activeRows.includes(hover.row)){
      const p=position(hover.row,hover.col);
      this.callout(p.x,p.y+37,selected==='pot'?'花盆 · P':'铲子 · E');
    }
    for(const roll of world.rollers){
      const foot=position(roll.row,0).y+42+plantRowOffset(roll.row)/SY;
      const x=roll.x+465*plantOffset,distance=x-roll.startX;
      this.shadow(x,foot,32);
      if(this.actionSprite('roll',rollingSample(distance,roll.prep),x,foot,88,88))continue;
      c.save();c.translate(x,foot-35);
      if(!this.reducedEffects)c.rotate(distance/40);
      this.sprite(this.plants.roll,0,35,88,88);
      c.restore();
    }
    for(const shot of world.lobs){
      const a=clamp(shot.age/shot.duration,0,1),heavy=shot.type==='comet';
      const [handX,handY]=lobOrigin[shot.type];
      const release=1-a;
      const x=shot.startX+(shot.targetX-shot.startX)*a+handX*release**3;
      const y=shot.startY+(shot.targetY-shot.startY)*a-Math.sin(a*Math.PI)*(heavy?137:84)+handY*release**3-plantLift*release;
      c.save();c.strokeStyle='#3e3b56';c.lineWidth=2;c.fillStyle=lobColors[shot.type];
      c.beginPath();c.arc(x,y,heavy?13:8,0,TAU);c.fill();c.stroke();c.restore();
    }
    c.save();c.translate(0,-plantLift);
    for(const b of world.bullets){
      if(b.kind==='tandem'||b.kind==='spinner'){
        c.save();c.fillStyle=b.kind==='tandem'?'#c0f4d3':'#ffb878';c.strokeStyle='#493633';c.lineWidth=2;
        c.beginPath();c.ellipse(b.x,b.y,b.kind==='tandem'?12:8,6,0,0,TAU);c.fill();c.stroke();c.restore();
        continue;
      }
      if(!this.reducedEffects&&(b.kind==='ice'||b.kind==='pea')){
        const tail=b.kind==='ice'?42:49;
        c.save();c.lineCap='round';c.beginPath();c.moveTo(b.x-tail,b.y);c.lineTo(b.x-8,b.y);
        c.strokeStyle='#3b351ad4';c.lineWidth=10;c.stroke();
        const trail=c.createLinearGradient(b.x-tail,b.y,b.x,b.y);
        trail.addColorStop(0,'#ffedb719');trail.addColorStop(1,b.kind==='ice'?'#9de6ff':'#fff2b9');
        c.strokeStyle=trail;c.lineWidth=6;c.stroke();c.restore();
      }
      if(b.kind==='pea'){
        c.save();c.translate(b.x,b.y);
        const bean=c.createLinearGradient(0,-8,0,8);
        bean.addColorStop(0,'#fffac9');bean.addColorStop(1,'#dba951');
        c.fillStyle=bean;c.strokeStyle='#66502a';c.lineWidth=2;
        c.beginPath();c.ellipse(0,0,14,8,-.18,0,TAU);c.fill();c.stroke();
        c.fillStyle='#fff8dd';c.beginPath();c.ellipse(-4,-2,4,1.3,-.24,0,TAU);c.fill();c.restore();
      }else if(b.kind==='ice'){
        c.save();c.fillStyle='#b9ebfa';c.strokeStyle='#3e7899';c.lineWidth=2;c.beginPath();c.ellipse(b.x,b.y,15,10,0,0,TAU);c.fill();c.stroke();c.fillStyle='#efffff';c.beginPath();c.arc(b.x+3,b.y-2,3.5,0,TAU);c.fill();c.restore();
      }else if(b.kind==='spike'){c.save();c.globalAlpha=.38;c.strokeStyle='#e8922f';c.lineWidth=10;c.lineCap='round';c.beginPath();c.moveTo(b.x-52,b.y);c.lineTo(b.x-12,b.y);c.stroke();c.globalAlpha=1;c.fillStyle='#fff7c4';c.strokeStyle='#4b3217';c.lineWidth=3;c.beginPath();c.moveTo(b.x+10,b.y);c.lineTo(b.x-25,b.y-9);c.lineTo(b.x-17,b.y);c.lineTo(b.x-25,b.y+9);c.closePath();c.fill();c.stroke();c.restore();}else c.drawImage(this.classic.images['ProjectilePea.png'],b.x-10,b.y-8,20,16);
    }
    c.restore();
    for(const f of this.fx.filter(f=>f.radius)){
      const progress=clamp(f.age/f.life,0,1),radius=f.radius*(.22+.78*progress);
      c.save();c.globalAlpha=1-progress;c.strokeStyle=f.color;c.lineWidth=5*(1-progress)+1;
      if(f.row!==undefined){c.beginPath();c.rect(BOARD.x,BOARD.y+f.row*BOARD.ch,BOARD.right-BOARD.x,BOARD.ch);c.clip();}
      c.beginPath();c.ellipse(f.x,f.y+19,radius,radius*.40,0,0,TAU);c.stroke();c.restore();
    }
    if(animate){
      for(const f of this.fx){
        if(f.startedAt!=null){f.age=Math.max(0,actionTime-f.startedAt);continue;}
        f.age+=delta;f.x+=(f.vx||0)*delta;f.y+=(f.vy||0)*delta;
        if(!f.ground&&!f.impact&&!f.text&&!f.radius&&!f.frost&&!f.magnetFly&&!f.mineLost&&!f.art&&!f.terminal&&!f.chompBite&&!f.fallenPlant)f.vy+=270*delta;
      }
      this.fx=this.fx.filter(f=>f.age<f.life);
    }
    for(const f of this.fx){
      if(f.terminal){
        const {type}=f.terminal;
        const width=type==='squash'?89:type==='mine'?92:96;
        const height=type==='squash'?100:type==='mine'?67:108;
        const alpha=clamp((1-f.age/f.life)/.55,0,1);
        this.actionSprite(type,terminalSample(f.terminal,f.age),f.x,f.y,width,height,alpha);
        continue;
      }
      if(f.art){drawBurst(c,this.images.bursts,f,this.burstMotion);continue;}
      if(f.impact){
        if(f.row!==undefined&&!world.visible(f.row,f.x))continue;
        const progress=clamp(f.age/f.life,0,1),r=9+progress*21;
        c.save();c.globalAlpha=1-progress;c.translate(f.x-14,f.y-plantLift);
        c.fillStyle='#fff9e4';
        c.strokeStyle='#34271c';c.lineWidth=3;c.beginPath();
        if(f.armor){c.moveTo(-13,0);c.lineTo(0,-10);c.lineTo(13,0);c.lineTo(0,10);c.closePath();}
        else c.ellipse(0,0,9+progress*3,6,0,0,TAU);
        c.fill();c.stroke();c.strokeStyle=f.color;c.lineWidth=f.armor?5:4;
        if(!this.reducedEffects)for(let ray=0;ray<5;ray++){
          const a=ray*TAU/5+.3,dx=Math.cos(a),dy=Math.sin(a);
          c.beginPath();c.moveTo(dx*r*.54,dy*r*.54);c.lineTo(dx*r,dy*r);c.stroke();
        }
        c.restore();continue;
      }
      if(f.ground||f.fallenPlant||f.radius||f.armorDrop)continue;
      if(f.amount<90&&(f.hits??1)<3&&f.damageId!==focusZombie)continue;
      c.save();c.globalAlpha=clamp(1-f.age/f.life,0,1);if(f.chompBite){c.strokeStyle='#fff1b5';c.lineWidth=3;c.beginPath();c.arc(f.x,f.y-10,24,-.6,.6);c.stroke();c.fillStyle='#f8df91';c.beginPath();c.arc(f.x+12,f.y-17,7,0,TAU);c.fill();}else if(f.mineLost){c.fillStyle='#7b6c58';c.strokeStyle='#41392d';c.lineWidth=2;c.beginPath();c.ellipse(f.x,f.y+25,23,8,0,0,TAU);c.fill();c.stroke();c.fillStyle='#d8c18f';c.beginPath();c.moveTo(f.x-15,f.y+23);c.lineTo(f.x-7,f.y+7);c.lineTo(f.x+3,f.y+19);c.lineTo(f.x+12,f.y+5);c.lineTo(f.x+17,f.y+24);c.closePath();c.fill();c.stroke();c.fillStyle='#fff5d2';c.strokeStyle='#5f4729';c.lineWidth=2;c.beginPath();c.roundRect?c.roundRect(f.x-48,f.y-44,96,25,6):c.rect(f.x-48,f.y-44,96,25);c.fill();c.stroke();c.fillStyle='#553b20';c.font='bold 12px sans-serif';c.textAlign='center';c.fillText(`还差${f.remaining}s就好了`,f.x,f.y-27);}else if(f.magnetFly){const a=clamp(f.age/f.life,0,1);c.translate(f.x+(f.toX-f.x)*a,f.y+(f.toY-f.y)*a-Math.sin(a*Math.PI)*(this.reducedEffects?0:70));c.rotate(a*5);c.fillStyle='#ccdce1';c.strokeStyle='#425561';c.lineWidth=3;c.beginPath();c.moveTo(-18,-20);c.lineTo(18,-20);c.lineTo(12,13);c.quadraticCurveTo(0,20,-12,13);c.closePath();c.fill();c.stroke();c.beginPath();c.ellipse(0,-20,18,5,0,0,TAU);c.fill();c.stroke();c.beginPath();c.arc(0,-15,19,0,Math.PI);c.stroke();}else if(f.frost){c.strokeStyle='#b8efff';c.fillStyle='#a2ddeb55';c.lineWidth=2;c.beginPath();c.ellipse(f.x,f.y+20,43,12,0,0,TAU);c.fill();for(let j=0;j<5;j++){const x=f.x-30+j*15;c.beginPath();c.moveTo(x,f.y+14);c.lineTo(x+5,f.y-10-j%2*8);c.lineTo(x+10,f.y+14);c.stroke();}}else if(f.text){c.textAlign='center';c.font=f.damageId?(f.amount>=100?'bold 25px sans-serif':'bold 19px sans-serif'):f.text.startsWith('+')?'bold 26px sans-serif':'bold 39px serif';c.fillStyle=f.color;c.strokeStyle='#211b13';c.lineWidth=4.5;c.lineJoin='round';c.strokeText(f.text,f.x,f.y);c.fillText(f.text,f.x,f.y);}else{c.fillStyle=f.color;c.translate(f.x,f.y);c.rotate(f.age*4);c.fillRect(-f.size/2,-f.size/2,f.size,f.size);}c.restore();}
    if(world.level.map)drawArenaCover(c,world.level.map);
    else{
      c.save();c.setTransform(this.dpr,0,0,this.dpr,0,0);
      const hedge=c.createLinearGradient(VIEW.width-26,0,VIEW.width,0);hedge.addColorStop(0,'rgba(27,47,22,0)');hedge.addColorStop(.55,'rgba(27,47,22,.72)');hedge.addColorStop(1,'#1d341b');
      c.fillStyle=hedge;c.fillRect(VIEW.width-26,0,26,VIEW.height);
      c.fillStyle='#2d4f26';for(let y=8;y<VIEW.height;y+=24){c.beginPath();c.arc(VIEW.width-10,y,9,0,TAU);c.fill();}
      c.restore();
    }
    this.drawBattleOverlays(world,sunHover,tutorialSun,focusZombie,autoSun);
  }
  drawPlantingGrid(world){
    const c=this.ctx,map=world.level.map;
    c.save();
    c.lineWidth=1.65;
    c.strokeStyle=map==='night'||map==='fog'?'#d1e6c76f':map==='pool'?'#ecf0ba70':'#e7e7a660';
    for(const row of world.activeRows){
      const y=BOARD.y+row*BOARD.ch;
      for(let col=0;col<BOARD.cols;col++){
        const x=BOARD.x+col*BOARD.cw;
        c.beginPath();
        c.moveTo(x+5,y+20);c.lineTo(x+5,y+5);c.lineTo(x+20,y+5);
        c.moveTo(x+BOARD.cw-20,y+BOARD.ch-5);c.lineTo(x+BOARD.cw-5,y+BOARD.ch-5);c.lineTo(x+BOARD.cw-5,y+BOARD.ch-20);
        c.stroke();
      }
    }
    c.restore();
  }
  callout(x,y,label,color='#ffe8ad',background='#272723ef'){
    const c=this.ctx;c.save();c.translate(x,y);c.scale(1/SX,1/SY);
    c.font='bold 12px "Microsoft YaHei", sans-serif';c.textAlign='center';c.textBaseline='middle';
    const width=c.measureText(label).width+16;
    c.fillStyle=background;c.strokeStyle=color;c.lineWidth=1;
    c.beginPath();c.roundRect(-width/2,-10,width,20,4);c.fill();c.stroke();
    c.fillStyle=color;c.fillText(label,0,0);c.restore();
  }
  drawMineGuide(world,hover,p,range){
    const c=this.ctx,{row,col}=hover,top=BOARD.y+row*BOARD.ch;
    const left=Math.max(BOARD.x,p.x-range.back),right=Math.min(BOARD.right,p.x+range.forward);
    c.fillStyle='#ffc87e31';c.fillRect(left,top+6,right-left,BOARD.ch-12);
    c.strokeStyle='#ffdb98ba';c.lineWidth=2;c.setLineDash([8,5]);
    c.strokeRect(left,top+6,right-left,BOARD.ch-12);c.setLineDash([]);
    const hasWallCell=col<BOARD.cols-1&&world.terrain(row,col+1)!=='water';
    if(hasWallCell){
      c.fillStyle='#9cd28236';c.fillRect(p.x+BOARD.cw/2+2,top+25,BOARD.cw-4,BOARD.ch-28);
    }
    const labelX=clamp(p.x+(hasWallCell?BOARD.cw/2:0),BOARD.x+145,BOARD.right-145);
    const label=hasWallCell?'奶包放左 · 奶蛋放右 ← 来敌':'只炸本行 · 等敌人接触';
    this.callout(labelX,top+16,label);
  }
  drawBattleOverlays(world,sunHover,tutorialSun,focusZombie,autoSun){
    const c=this.ctx;
    const hovered=world.suns.find(s=>s.id===sunHover);
    for(const sun of world.suns)if(!sun.collected)this.sun(sun,world.sunLifetime,sun===hovered,autoSun);
    for(const sun of world.suns)if(sun.id===tutorialSun){
      c.save();c.strokeStyle='#fff0a3';c.lineWidth=4;c.beginPath();c.ellipse(sun.x,sun.y,38,29,0,0,TAU);c.stroke();c.restore();
    }
    let focus=null;
    for(const f of this.fx.filter(item=>item.armorDrop)){
      c.save();c.globalAlpha=1-f.age/f.life;c.translate(f.x,f.y);c.rotate(f.age*10);
      this.armorShape(f.armorDrop,13);
      c.restore();
    }
    for(const row of world.activeRows){
      const top=BOARD.y+row*BOARD.ch,dog=world.dogs[row],right=BOARD.right;
      const zombies=world.zombies.filter(z=>z.row===row&&z.x<=right&&world.visible(row,z.x));
      const injured=zombies.filter(z=>z.id===focusZombie||z.hp<ZOMBIES[z.type].hp||z.armor>0);
      const tracks=[[],[],[]];
      for(const z of injured.sort((a,b)=>Number(b.id===focusZombie)-Number(a.id===focusZombie)||Number(b.armor>0)-Number(a.armor>0)||a.x-b.x)){
        const x=clamp(z.x,BOARD.x+48,right-42);
        const track=tracks.findIndex(positions=>positions.every(other=>Math.abs(other-x)>=91));
        if(track<0)continue;
        const y=top+(row===0?29:10)+track*24/SY;
        tracks[track].push(x);
        if(z.id===focusZombie)focus={z,x,y};
        else this.drawZombieBadge(z,x,y,false,focusZombie==null?1:.6);
      }
      const crossed=this.alerts.find(a=>a.type==='line-crossed'&&a.row===row);
      if(crossed){
        const x=crossed.col==null?BOARD.x+190:position(row,crossed.col).x;
        this.callout(x,top+87,crossed.col==null?'已过中线':`← 第 ${crossed.col+1} 列补防`,'#ffefbb','#673f25f0');
      }
      if(zombies.some(z=>z.x<BOARD.x+125)){
        const label=dog.state==='spent'?'告急 · 奶狗已用':'告急';
        this.callout(BOARD.x+75,top+91,`第${row+1}行 ${label}`,'#fff0c6','#8b3222f4');
      }
      const arrival=this.alerts.find(a=>a.type==='arrival'&&a.row===row);
      if(arrival){
        const entryLine={normal:'闻到奶香了',cone:'奶盖护体',bucket:'铁桶来续杯'}[arrival.zombieType];
        this.callout(right-84,top+83,`第${row+1}行 · ${ZOMBIES[arrival.zombieType]?.name??'来客'} ←`);
        if(entryLine&&!this.reducedEffects)this.callout(right-80,top+55,entryLine,'#f9edd3','#3c4836ed');
      }
    }
    for(const p of world.plants)if(p.ridgeBlocked)this.callout(p.x,p.y+43,'瓦脊挡住直射','#ffe3b5','#452a22ed');
    if(focus)this.drawZombieBadge(focus.z,focus.x,focus.y,true);
    for(const f of this.fx)if(f.ground&&f.label&&world.visible(f.row,f.x))
      this.callout(clamp(f.x,BOARD.x+86,BOARD.right-86),f.y+38,f.label,'#fff3cc',f.ground==='explode'?'#5b301cf2':'#395239f2');
  }
  drawSkillMark(f){
    const c=this.ctx,mine=f.ground==='explode',alpha=clamp((f.life-f.age)/1.2,0,1);
    c.save();c.globalAlpha=alpha*.85;c.translate(f.x,f.y+32);
    c.fillStyle=mine?'#432a1e':'#8c853e';c.strokeStyle=mine?'#cd9362':'#fff1ba';c.lineWidth=3;
    c.beginPath();c.ellipse(0,0,mine?52:66,mine?18:12,0,0,TAU);c.fill();c.stroke();
    if(mine){
      c.fillStyle='#251910';c.beginPath();c.ellipse(0,1,32,10,0,0,TAU);c.fill();
    }else{
      c.strokeStyle='#fff0b2';c.beginPath();c.ellipse(0,0,49,6,0,0,TAU);c.stroke();
      if(f.age<.24&&!this.reducedEffects){
        c.strokeStyle='#fff6d4';c.lineWidth=5;c.beginPath();c.ellipse(0,0,67+f.age*170,18+f.age*48,0,0,TAU);c.stroke();
      }
    }
    c.restore();
  }
  drawPot(p,t,alpha=1){
    const sprite=this.stageProps.pot;if(!sprite)return;
    const y=p.y+51+plantRowOffset(p.row)/SY;
    if(alpha===1)this.shadow(p.x,y-2,25,.20);
    this.sprite(sprite,p.x,y,61,45,{alpha,flash:Math.max(0,1-(t-(p.hitAt??-10))/.12)});
  }
  drawPlant(p,t,afloat=false,offset=0,lift=0){
    const c=this.ctx,age=p.age+offset,sprite=this.plants[p.type];
    const idle=plantPose(p,t,afloat,!!this.actions[p.type]||this.reducedEffects,offset);
    const pose=this.reducedEffects?{bend:idle.bend*.2,lift:idle.lift*.2,tip:idle.tip*.15,width:1+(idle.width-1)*.2,head:0,jaw:0,base:0}:idle;
    const sinceShot=t-p.shotAt, flash=clamp(1-(t-p.hitAt)/.12,0,1)**2;
    const phase=this.reducedEffects?null:plantActionPhase(p,t,offset);
    const frame=poseSample(phase);
    const atlasPose=pose?.rotor==null?pose:{...pose,rotor:undefined};
    c.save();c.translate(0,plantRowOffset(p.row)/SY);
    let x=p.x,y=p.y+42-lift,w=96,h=108,sx=1,sy=1;
    if(p.type==='sunflower'){w=106;h=111;}
    if(p.type==='roll'){w=88;h=88;}
    if(p.type==='cactus'){w=76;h=111;}
    if(p.type==='wall'){w=91;h=107;}
    if(p.type==='mine'){w=92;h=67;}
    if(p.type==='squash'){
      w=89;h=100;
      if(this.reducedEffects&&p.action==='windup'){sx=1.1;sy=.83;}
      if(p.action==='windup'||p.action==='jump'){
        c.save();c.strokeStyle='#fff1ba';c.lineWidth=3;c.setLineDash([7,5]);
        c.beginPath();c.ellipse(p.targetX,p.y+32-lift,52,12,0,0,TAU);c.stroke();c.restore();
      }
      if(p.action==='jump'){
        const flight=clamp((p.actionT+offset)/.6,0,1);
        x=p.x+(p.targetX-p.x)*flight;
        const arc=flight<.82?Math.sin(Math.PI*.5*flight/.82)**.63:1-((flight-.82)/.18)**1.8;
        y-=arc*(this.reducedEffects?85:158);
        c.save();c.strokeStyle='#fff2b8a6';c.lineWidth=3;c.beginPath();
        c.moveTo(x-21,y-22);c.lineTo(x-41,y+14);c.moveTo(x+17,y-16);c.lineTo(x+33,y+15);c.stroke();c.restore();
      }
    }
    if(!lift||p.action==='jump')this.shadow(p.action==='jump'?p.targetX:p.x,p.y+44,p.type==='mine'?32:35,p.action==='jump'?.1:.24);
    if(p.type==='mine'){
      const ready=clamp((age-(RANGE.mineFuse-.3))/.65,0,1),cut=p.y+29-lift;
      // Dark soil behind, the rising bun, then soil/grass in front conceal the clipping edge.
      c.save();c.fillStyle='#37451f';c.beginPath();c.ellipse(p.x,cut+5,40,12,0,0,TAU);c.fill();
      c.save();c.beginPath();c.rect(p.x-55,p.y-42-lift,110,76);c.clip();
      const buriedY=y+(1-ready)*40;
      if(!this.actionSprite(p.type,frame,x,buriedY,w,h,1,flash,atlasPose)){
        this.sprite(sprite,x,buriedY,w,h,{pose,flash});
      }
      c.restore();
      const soil=c.createLinearGradient(0,cut,0,cut+18);soil.addColorStop(0,'#9b7845');soil.addColorStop(1,'#655b31');c.fillStyle=soil;c.beginPath();c.ellipse(p.x,cut+12,42,12,0,0,TAU);c.fill();
      c.fillStyle='#b4975c';for(const [dx,dy] of [[-25,8],[23,9],[-11,16],[15,18]]){c.beginPath();c.ellipse(p.x+dx,cut+dy,3,2,0,0,TAU);c.fill();}
      c.strokeStyle='#56772e';c.lineWidth=2;for(const dx of [-35,-28,29,37]){c.beginPath();c.moveTo(p.x+dx,cut+15);c.lineTo(p.x+dx-3,cut+5);c.moveTo(p.x+dx,cut+15);c.lineTo(p.x+dx+4,cut+9);c.stroke();}c.restore();
      const readyAge=t-p.armedAt;
      if(p.armed&&readyAge>=0&&readyAge<.62){
        c.save();c.globalAlpha=1-readyAge/.62;c.strokeStyle='#ffe9a1';c.lineWidth=3;
        c.beginPath();c.ellipse(p.x,cut+8,38+readyAge*29,11+readyAge*8,0,0,TAU);c.stroke();c.restore();
      }
      c.restore();return;
    }
    const active=this.actionSprite(p.type,frame,x,y,w,h,1,flash,atlasPose);
    if(!active)this.sprite(sprite,x,y,w,h,{pose,scaleX:sx,scaleY:sy,flash});
    if(p.type==='shooter'&&sinceShot>=0&&sinceShot<.16){
      c.save();c.globalAlpha=1-sinceShot/.16;c.fillStyle='#fff1ae';c.strokeStyle='#5a4721';c.lineWidth=2;
      c.beginPath();c.ellipse(p.x+43,p.y-20-lift,13,7,0,0,TAU);c.fill();c.stroke();c.restore();
    }
    if(!active&&pose&&p.type!=='shooter'&&directShooters.has(p.type)&&sinceShot>=0&&sinceShot<.12){
      const flash=1-sinceShot/.12;
      c.save();c.fillStyle=p.type==='frost'?'#d2f4ff':'#fff1b0';c.globalAlpha=flash;
      c.beginPath();c.ellipse(p.x+37,p.y-20-lift,4+flash*5,2+flash*3,0,0,TAU);c.fill();c.restore();
    }
    if(p.type==='wall'&&p.hp<2600){
      const spriteHeight=Math.min(w/sprite.ratio,h),aspect=SX/SY;
      const crack=points=>{
        points.forEach(([dx,dy],i)=>{
          const pt=plantAnchor(pose,dx,(dy-42)/aspect,spriteHeight);
          if(i===0)c.moveTo(x+pt.x,y+pt.y*aspect);
          else c.lineTo(x+pt.x,y+pt.y*aspect);
        });
      };
      c.save();c.strokeStyle='rgba(96,66,26,.55)';c.lineWidth=p.hp<1300?3:2;c.beginPath();
      crack([[20,-16],[8,-2],[17,8],[3,21]]);
      if(p.hp<1300)crack([[-23,9],[-13,20],[-20,31]]);
      c.stroke();c.restore();
    }
    c.restore();
  }
  zombieColor(image,tone){
    if(tone==='normal')return image;
    let variants=this.zombieColors.get(image);
    if(!variants){variants={};this.zombieColors.set(image,variants);}
    if(variants[tone])return variants[tone];
    const canvas=document.createElement('canvas');
    canvas.width=image.width;canvas.height=image.height;
    const g=canvas.getContext('2d');g.drawImage(image,0,0);
    g.globalCompositeOperation='source-atop';
    g.fillStyle=tone==='hit'?'#f42b3a83':'#318af499';
    g.fillRect(0,0,canvas.width,canvas.height);
    variants[tone]=canvas;
    return canvas;
  }
  drawZombie(z,x,y,state,age,{alpha=1,tone='normal',swimming=false,fall=0,context=this.ctx}={}){
    const c=context;
    const variant=ZOMBIES[z.type]?.special||z.armor>0?z.type:'normal';
    const frame=this.zombieColor(this.classicZombies.frame(state,age,variant,z.type),tone);
    c.save();c.translate(x,y);c.scale(1/SX,1/SY);c.translate(0,35);c.scale(.76,.76);c.translate(0,-35);c.globalAlpha=alpha;
    const vault=z.vault?Math.sin(z.vault.progress*Math.PI):0;
    if(!this.reducedEffects&&vault)c.rotate(vault*.19);
    if(fall)c.rotate(-fall*(swimming?.47:z.type==='vaulter'?1.2:z.type==='bucket'?1.03:.82));
    if(!this.reducedEffects&&tone==='hit'&&!fall)c.scale(1.025,.965);
    if(swimming&&!this.reducedEffects){
      c.save();c.globalAlpha*=.35;c.strokeStyle='#c8fbf5';c.lineWidth=2;
      c.beginPath();c.ellipse(7,-21,48+Math.sin(age*7)*5,9,0,0,TAU);c.stroke();
      c.restore();
    }
    if(variant==='vaulter'&&(!z.vaulted||z.vault)&&state!=='death'&&this.stageProps.pole){
      const pole=this.zombieColor(this.stageProps.pole.image,tone);
      c.save();c.translate(-10,-47);c.rotate(-.12-vault*1.16+Math.sin(age*9)*.04);
      c.drawImage(pole,-86,-3,153,7);c.restore();
    }
    if(swimming){
      c.save();c.beginPath();c.rect(-88,-174,182,148);c.clip();
    }
    c.drawImage(frame,-75,-165);
    if(swimming)c.restore();
    if(variant==='swimmer'&&this.stageProps.duck){
      const duck=this.zombieColor(this.stageProps.duck.image,tone);
      c.drawImage(duck,-50,swimming?-66:-84,89,66);
    }
    c.restore();
  }
  armorShape(type,size){
    const c=this.ctx;c.fillStyle=type==='bucket'?'#c8d4dd':'#f4a35a';c.strokeStyle='#423425';c.lineWidth=1.6;
    c.beginPath();
    if(type==='bucket'){c.moveTo(-size,-size*.6);c.lineTo(size,-size*.6);c.lineTo(size*.68,size*.62);c.lineTo(-size*.68,size*.62);}
    else{c.moveTo(0,-size*.8);c.lineTo(size,size*.65);c.lineTo(-size,size*.65);}
    c.closePath();c.fill();c.stroke();
  }
  drawZombieBadge(z,x,y,focus=false,alpha=1){
    const c=this.ctx,cfg=ZOMBIES[z.type]||ZOMBIES.normal,width=47;
    if(Math.abs(z.x-x)>8){
      c.save();c.lineWidth=1.7;c.strokeStyle='#fff0c99c';
      c.beginPath();c.moveTo(x,y+10);c.lineTo(z.x,y+21);c.stroke();c.restore();
    }
    c.save();c.globalAlpha=alpha;c.translate(x,y);c.scale(1/SX,1/SY);
    const armored=z.armor>0;
    c.fillStyle='#211f1cf7';c.strokeStyle=focus?'#fff1a2':'#f4e5c7ab';c.lineWidth=focus?2:1;
    c.beginPath();c.roundRect(-31,-6,59,armored?19:12,3);c.fill();c.stroke();
    const bar=(fraction,y,color,icon)=>{
      c.fillStyle='#4e4741';c.fillRect(-20,y,width,6);
      c.fillStyle=color;c.fillRect(-20,y,Math.max(1,width*clamp(fraction,0,1)),6);
      c.font='bold 8px sans-serif';c.textAlign='center';c.fillText(icon,-25,y+6);
    };
    if(armored){
      const armor=z.armor/(z.maxArmor??cfg.armor);
      bar(armor,-4,armor<=.25?'#ffac65':'#8bdaef',armor<=.25?'!':'◆');
    }
    bar(z.hp/cfg.hp,armored?4:-3,z.hp/cfg.hp>.4?'#bedb80':'#ff8c79','♥');
    if(focus){
      c.textAlign='center';c.font='bold 10px sans-serif';c.strokeStyle='#19170f';c.lineWidth=3;c.fillStyle='#fff5d6';
      const label=`${cfg.name} ${Math.ceil(z.hp)} HP${armored?` · 甲 ${z.armor}`:''}`;
      c.strokeText(label,0,-10);c.fillText(label,0,-10);
    }
    c.restore();
  }
  sun(s,life,hovered,automatic){
    const c=this.ctx,{x,y}=s,r=sunRadius(automatic),night=s.sky&&s.value===NIGHT_DEW.value;
    c.save();
    c.globalAlpha=(hovered||this.reducedEffects||s.age<=life-3?1:.65+Math.sin(this.ambient*10)*.26)*(automatic&&!hovered?.54:.88);
    if(night){
      c.translate(x,y);c.scale(r/SX,r/SY);
      c.fillStyle='#90d4e1';c.strokeStyle='#305767';c.lineWidth=.11;
      c.beginPath();c.moveTo(0,-.89);c.bezierCurveTo(.19,-.58,.67,-.18,.67,.25);
      c.arc(0,.25,.67,0,Math.PI);c.bezierCurveTo(-.67,-.18,-.19,-.58,0,-.89);c.closePath();c.fill();c.stroke();
      c.fillStyle='#e3fbeb';c.beginPath();c.ellipse(-.24,.13,.12,.29,.28,0,TAU);c.fill();
    }else{
      c.filter=`drop-shadow(0 0 ${hovered?4:1}px #ffe59580)`;
      c.drawImage(this.images.sun.image,x-r/SX,y-r/SY,2*r/SX,2*r/SY);
    }
    c.restore();
  }
}
