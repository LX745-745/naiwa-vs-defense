import { BOARD } from './core.mjs?v=0.9.16';
// PC 2009 day scene constants: GameConstants.h, BOARD_OFFSET=220.
export const VIEW=Object.freeze({width:800,height:600,x:40,y:80,cw:80,ch:100,backgroundOffset:220});
export const plantRowOffset=row=>row===0?12:0;
export const SX=VIEW.cw/BOARD.cw,SY=VIEW.ch/BOARD.ch;
export const sunRadius=(automatic=false)=>automatic?15:21;
export const project=(x,y)=>({x:VIEW.x+(x-BOARD.x)*SX,y:VIEW.y+(y-BOARD.y)*SY});
export const unproject=(x,y)=>({x:BOARD.x+(x-VIEW.x)/SX,y:BOARD.y+(y-VIEW.y)/SY});
export function sunAtPointer(suns, clientX, clientY, rect, { visibleOnly = false,automatic=false } = {}) {
  if (rect.width <= 0 || rect.height <= 0) return null;
  // Keep the generous pickup area independent of the painted sprite.
  const radius = Math.max(44, 32 * rect.width / VIEW.width);
  let nearest = null, nearestDistance = radius * radius;
  for (let i = suns.length - 1; i >= 0; i--) {
    const sun = suns[i];
    if (sun.collected) continue;
    const point = project(sun.x, sun.y);
    const dx = clientX - rect.left - point.x * rect.width / VIEW.width;
    const dy = clientY - rect.top - point.y * rect.height / VIEW.height;
    if (visibleOnly) {
      const rx = sunRadius(automatic) * rect.width / VIEW.width;
      const ry = sunRadius(automatic) * rect.height / VIEW.height;
      if ((dx/rx)**2 + (dy/ry)**2 > 1) continue;
    }
    const distance = dx * dx + dy * dy;
    if (distance < nearestDistance) {
      nearest = sun;
      nearestDistance = distance;
    }
  }
  return nearest;
}
export function applyWorldTransform(c,dpr=1){c.setTransform(dpr*SX,0,0,dpr*SY,dpr*(VIEW.x-BOARD.x*SX),dpr*(VIEW.y-BOARD.y*SY));}
const base=new URL('../assets/classic/',import.meta.url);
async function imageFile(file){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error(`经典素材加载失败：${file}`));image.src=new URL(file,base).href;});}
export async function loadClassic(){
  const animation=await fetch(new URL('zombie-animation.json',base)).then(r=>{if(!r.ok)throw new Error('僵尸动画数据加载失败');return r.json();});
  const files=[...new Set(['dialog_topleft.png','dialog_topmiddle.png','dialog_topright.png','dialog_centerleft.png','dialog_centermiddle.png','dialog_centerright.png','dialog_bottomleft.png','dialog_bottommiddle.png','dialog_bottomright.png','background1.jpg','background1unsodded.jpg','ProjectilePea.png','SelectorScreen_BG.jpg','SelectorScreen_BG_Center.jpg','SelectorScreen_BG_Center_.png','SelectorScreen_BG_Left.jpg','SelectorScreen_BG_Left_.png','SelectorScreen_BG_Right.jpg','SelectorScreen_BG_Right_.png','SelectorScreen_Leaves.png','options_menuback.jpg','options_menuback_.png',...Object.values(animation.images)])];
  const images=Object.fromEntries(await Promise.all(files.map(async f=>[f,await imageFile(f)])));
  // Original assets store RGB and a separate grayscale alpha plane. Combine only in memory.
  for(const file of ['SelectorScreen_BG_Center','SelectorScreen_BG_Left','SelectorScreen_BG_Right','options_menuback']){
    const rgb=images[file+'.jpg'],mask=images[file+'_.png'],canvas=document.createElement('canvas');canvas.width=rgb.width;canvas.height=rgb.height;
    const c=canvas.getContext('2d',{willReadFrequently:true});c.drawImage(mask,0,0);const alpha=c.getImageData(0,0,canvas.width,canvas.height).data;c.clearRect(0,0,canvas.width,canvas.height);c.drawImage(rgb,0,0);const pixels=c.getImageData(0,0,canvas.width,canvas.height);
    for(let i=0;i<pixels.data.length;i+=4)pixels.data[i+3]=alpha[i];c.putImageData(pixels,0,0);images[file]=canvas;
  }
  const menu=document.createElement('canvas');menu.width=800;menu.height=600;const c=menu.getContext('2d');
  c.drawImage(images['SelectorScreen_BG.jpg'],0,0,800,600);c.drawImage(images.SelectorScreen_BG_Center,80,250);c.drawImage(images.SelectorScreen_BG_Left,0,-80);c.drawImage(images.SelectorScreen_BG_Right,71,41);c.drawImage(images['SelectorScreen_Leaves.png'],-2,537);
  const border=document.createElement('canvas');border.width=320;border.height=265;const bc=border.getContext('2d');
  const rows=['top','center','bottom'],cols=['left','middle','right'];
  for(let r=0;r<3;r++)for(let col=0;col<3;col++)bc.drawImage(images[`dialog_${rows[r]}${cols[col]}.png`],[0,107,200][col],[0,97,151][r]);
  return {images,animation,menu,border};
}
export function zombieTone(memory,z,time,advance=true){
  const previous=memory.get(z);
  if(!advance&&previous)return previous.tone;
  const since=time-z.hitAt;
  const tone=previous?.hitAt!==z.hitAt&&since>=0&&since<=.15
    ? 'hit':z.frozenUntil>time?'cold':'normal';
  memory.set(z,{hitAt:z.hitAt,tone});
  return tone;
}

const dairyUniform={
  normal:{coat:'#e6bd72bf',badge:'#ffedbd',trim:'#536c41'},
  cone:{coat:'#a97955c5',badge:'#ffd090',trim:'#824e2b'},
  bucket:{coat:'#77939ed4',badge:'#dbf5e9',trim:'#2b5554'},
};
export class ClassicZombies{
  constructor({images,animation}){
    this.images=images;this.data=animation;this.frames=new Map();this.clothes=new Map();this.headband=null;
  }
  gear(image){this.headband=image;}
  garment(image,color){
    const key=color+':'+image.src;
    if(this.clothes.has(key))return this.clothes.get(key);
    const layer=document.createElement('canvas');layer.width=image.width;layer.height=image.height;
    const g=layer.getContext('2d');g.drawImage(image,0,0);
    g.globalCompositeOperation='source-atop';g.fillStyle=color;g.fillRect(0,0,layer.width,layer.height);
    this.clothes.set(key,layer);return layer;
  }
  frame(state,age,variant,uniform=variant){
    const clip=this.data.clips[state]||this.data.clips.walk,index=state==='death'?Math.min(clip[1],clip[0]+Math.floor(age*(clip[1]-clip[0]+1)/.85)):clip[0]+Math.floor(age*this.data.fps)%(clip[1]-clip[0]+1),key=`${variant}:${uniform}:${state}:${index}`;
    if(this.frames.has(key))return this.frames.get(key);
    const canvas=document.createElement('canvas');canvas.width=180;canvas.height=200;const c=canvas.getContext('2d');c.translate(30,40);
    const dairy=dairyUniform[uniform];
    for(const track of this.data.tracks){
      const name=track.name,vaulter=variant==='vaulter',swimmer=variant==='swimmer';
      if(name==='anim_cone'&&variant!=='cone'||name==='anim_bucket'&&variant!=='bucket'||name==='anim_hair'&&!['normal','swimmer'].includes(variant))continue;
      if((vaulter||swimmer)&&name==='Zombie_tie')continue;
      const f=track.frames[index];if(!f?.i||f.f===-1||f.a===0)continue;
      const original=this.images[this.data.images[f.i]];if(!original)continue;
      let image=original;
      if((vaulter||swimmer)&&(name==='Zombie_body'||/arm.*(?:upper|1)$/.test(name))){
        image=this.garment(original,vaulter?'#a43248bd':'#36787cbd');
      }else if(dairy&&(name==='Zombie_body'||/arm_?upper$/.test(name))){
        image=this.garment(original,dairy.coat);
      }else if(vaulter&&/leg_(?:upper|lower)$/.test(name)){
        image=this.garment(original,'#273952b0');
      }
      const kx=f.kx*Math.PI/180,ky=f.ky*Math.PI/180;
      c.save();c.transform(Math.cos(ky)*f.sx,Math.sin(ky)*f.sx,-Math.sin(kx)*f.sy,Math.cos(kx)*f.sy,f.x,f.y);
      c.globalAlpha=f.a;c.drawImage(image,0,0);
      if(dairy&&name==='Zombie_body'){
        c.translate(24,22);c.fillStyle=dairy.badge;c.strokeStyle=dairy.trim;c.lineWidth=2.3;
        c.beginPath();c.roundRect(-12,-9,24,18,4);c.fill();c.stroke();
        c.fillStyle=dairy.trim;c.font='bold 12px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('奶',0,.5);
      }
      if(vaulter&&name==='anim_head1'&&this.headband)c.drawImage(this.headband,5,-2,47,16);
      c.restore();
    }
    this.frames.set(key,canvas);return canvas;
  }
}
