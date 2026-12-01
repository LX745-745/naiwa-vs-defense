import { ATTACK_CUE_SECONDS, RANGE } from './core.mjs?v=0.9.16';
import { drawPlantMesh } from './plant-motion.mjs?v=0.9.16';

const cache = new Map();
const recovery = {
  shooter:.50, frost:.46, cactus:.44, spinner:.41,
  raft:.49, lobber:.52, comet:.62, dew:.55,
  magnet:.59, chomp:.74,
};
const aim = [[0,0],[.27,.32],[.58,1.35],[.89,2.7],[1,3]];
const duoAim = [[0,0],[.48,.75],[1,2]];
const recoil = [[0,3],[.11,3.55],[.29,4.58],[.53,6],[.76,7.58],[.91,8.58],[1,9]];
const bite = [[0,3],[.12,3.38],[.23,4.12],[.46,5.3],[.64,6.45],[.85,7.7],[1,9]];
const throwArc = [[0,3],[.08,3.42],[.25,4.16],[.47,5.18],[.67,6.46],[.88,8.28],[1,9]];
const tug = [[0,3],[.16,3.43],[.33,4.16],[.54,5.5],[.77,7.25],[.92,8.65],[1,9]];
const shooterRecoil = [[0,3],[.07,4.1],[.16,5.1],[.28,5.35],[.56,6.7],[.83,8.15],[1,9]];
const recoveryTrack = {shooter:shooterRecoil,chomp:bite,magnet:tug,raft:throwArc,lobber:throwArc,comet:throwArc,dew:throwArc};
const snap = [[0,0],[.31,.32],[.67,1.75],[1,3]];
const takeoff = [[0,2.8],[.12,3.52],[.43,4.42],[.73,5.45],[1,6.65]];
const crouch = [[0,0],[.24,.38],[.57,1.5],[.85,2.48],[1,2.8]];
const bloom = [[0,4],[.13,4.5],[.35,5.85],[.64,7.35],[.85,8.55],[1,9]];
const gather = [[0,0],[.35,.75],[.75,2.65],[1,4]];
const submerged = [[0,0],[.32,.72],[.75,2.2],[1,3]];
const emerge = [[0,3],[.2,4.12],[.38,5.43],[.64,7.12],[.84,8.42],[1,9]];
const tandemFirst = [[0,2],[.13,2.38],[.51,3.67],[.79,4.49],[1,5]];
const tandemSecond = [[0,5],[.22,5.62],[.52,7.08],[.78,8.38],[1,9]];
const chargePearl = [[0,0],[.25,.58],[.58,1.68],[.86,2.67],[1,3]];
const pearlSecond = [[0,3],[.2,3.81],[.46,4.22],[.75,5],[1,6]];
const tuck = [[0,0],[.22,.65],[.62,2.55],[1,4]];
const settleSquash = [[0,6.65],[.36,7.15],[1,7.65]];
const settleMine = [[0,0],[.34,2.8],[.75,4.55],[1,5.53]];
const settlePearl = [[0,6],[.5,6.72],[1,7.35]];

export function loadPlantAction(type) {
  if (!cache.has(type)) {
    const image = new Image();
    image.src = new URL(`../assets/plant-actions-v3/${type}.webp`,import.meta.url).href;
    cache.set(type,image.decode().then(()=>image).catch(error=>{
      cache.delete(type);
      throw error;
    }));
  }
  return cache.get(type);
}

// Marks are [fraction of elapsed time, painted pose], with subposes using
// the same registration as their two neighboring paintings.
function phaseAt(marks,elapsed,duration) {
  if (!(elapsed>=0&&elapsed<duration)) return null;
  const t=elapsed/duration;
  for(let i=1;i<marks.length;i++){
    const [end,pose]=marks[i];
    if(t<=end){
      const [start,from]=marks[i-1];
      return from+(pose-from)*(t-start)/(end-start);
    }
  }
  return marks.at(-1)[1];
}

function shotPhase(p,time) {
  const elapsed=time-p.shotAt, length=recovery[p.type];
  const from=p.type==='shooter'?3:Math.max((p.releasePrep??0)*2.6,preparedPhase(p,aim));
  const lead=.054*(1-from/3);
  if(lead&&elapsed<lead){
    const phase=phaseAt(snap,elapsed,lead);
    return phase==null?null:from+phase*(1-from/3);
  }
  return phaseAt(recoveryTrack[p.type]??recoil,elapsed-lead,length-lead);
}

function preparedPhase(p,marks) {
  const progress=p.shotPrep??0;
  return progress>=1?marks.at(-1)[1]:phaseAt(marks,progress,1);
}

function approachPhase(p,time) {
  if(p.closePrep>0)return p.closePrep*2.6;
  const remaining=1-(time-p.closeReleasedAt)/.13;
  return remaining>0?(p.closeReleasedProgress??0)*2.6*remaining**2:null;
}

function windupPhase(p,time) {
  const cue=p.type==='shooter'?p.windupAt:p.visualWindupAt;
  const duration=p.type==='shooter'?.12:ATTACK_CUE_SECONDS;
  const marks=p.type==='tandem'?duoAim:aim;
  if(cue!=null)return phaseAt(marks,Math.min(time-cue,duration-1e-6),duration);
  if(p.aimReleasedAt!=null){
    const start=phaseAt(marks,Math.min(p.aimReleasedElapsed,duration-1e-6),duration);
    return phaseAt([[0,start],[.48,start*.45],[1,0]],time-p.aimReleasedAt,.13);
  }
  return null;
}

export function plantActionPhase(p,time,offset=0) {
  const age=p.age+offset;
  switch(p.type){
    case 'sunflower':
    case 'moonlamp':
      return phaseAt(bloom,time-p.producedAt,.54)
        ?? phaseAt(gather,Math.min(age-p.nextSun+.35,.35-1e-6),.35);
    case 'wall': {
      const since=time-p.hitAt;
      if(since<.049){
        const lastHit=p.hitAt-p.previousHitAt;
        const from=(lastHit<.049?phaseAt(snap,lastHit,.049):phaseAt(recoil,lastHit-.049,.34))??0;
        const phase=phaseAt(snap,since,.049);
        return phase==null?null:from+(3-from)*phase/3;
      }
      return phaseAt(recoil,since-.049,.34);
    }
    case 'mine':
      return p.armed ? phaseAt(emerge,time-p.armedAt,.47)
        : phaseAt(submerged,Math.min(age-RANGE.mineFuse+.30,.30-1e-6),.30);
    case 'squash':
      if(p.action==='windup')return phaseAt(crouch,Math.min(.449999,p.actionT+offset),.45);
      if(p.action==='jump')return phaseAt(takeoff,Math.min(.599999,p.actionT+offset),.6);
      return null;
    case 'tandem': {
      if(p.followUpAt){
        const since=time-(p.volleyAt??p.shotAt);
        const from=preparedPhase(p,duoAim), lead=.045*(1-from/2);
        if(lead&&since<lead){
          const phase=phaseAt(duoAim,since,lead);
          return phase==null?null:from+phase*(1-from/2);
        }
        return phaseAt(tandemFirst,Math.min(.22-.000001,since)-lead,.22-lead);
      }
      return phaseAt(tandemSecond,time-p.shotAt,.31)
        ?? windupPhase(p,time);
    }
    case 'pearls':
      if(!p.pulses)return phaseAt(chargePearl,Math.min(age,.799999)-.20,.60);
      return phaseAt(pearlSecond,Math.min(age,1.599999)-.8,.8);
    case 'roll':
      return approachPhase(p,time);
    default:
      return shotPhase(p,time)??windupPhase(p,time)??approachPhase(p,time);
  }
}

export function poseSample(phase) {
  if(phase==null)return null;
  return Math.round(Math.max(0,Math.min(9,phase))*5);
}

export function rollingSample(distance,preparation=0) {
  const elapsed=Math.max(0,distance/465);
  if(elapsed<.18){
    const from=preparation*2.6;
    return poseSample(from+phaseAt(tuck,elapsed,.18)*(1-from/4));
  }
  const orbit=(elapsed-.18)*17%4;
  if(orbit<3)return poseSample(4+orbit);
  const closer=Math.round((orbit-3)*5);
  return closer===0?35:closer===5?20:45+closer;
}

export function terminalAction(event) {
  if(event.type==='explode')return {type:'mine',track:settleMine,life:.21};
  if(event.type==='smash')return {type:'squash',track:settleSquash,life:.19};
  if(event.type==='splash'&&event.kind==='pearls'&&event.pulse===2){
    return {type:'pearls',track:settlePearl,life:.18};
  }
  return null;
}

export function terminalSample(action,elapsed) {
  return poseSample(phaseAt(action.track,elapsed,action.life));
}

// All poses share a 224-unit composition, ground at 161, with the neutral
// portrait registered to 124 units of height.
export function drawActionFrame(ctx,image,index,spriteHeight,pose) {
  const tile=image.naturalWidth/8,unit=spriteHeight/124,extent=224*unit;
  const rect=[index%8*tile,Math.floor(index/8)*tile,tile,tile];
  if(pose){
    drawPlantMesh(ctx,{image,rect},extent,extent,pose,{baseline:161/224,reference:124/224});
  }else{
    ctx.drawImage(image,...rect,-112*unit,-161*unit,extent,extent);
  }
}
