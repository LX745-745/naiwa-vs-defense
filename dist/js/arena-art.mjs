import { BOARD, PLANTS, position, seeded } from './core.mjs?v=0.9.16';

import { NIGHT_DEW } from './expansion.mjs?v=0.9.16';

export const MAP_LEGENDS = {
  night: [['☾',`夜露 +${NIGHT_DEW.value} 阳光`],['☼','月酪灯产光']],
  pool: [['≈','深水 · 只种奶帆'],['◆','石台 · 可种常规植物']],
  roof: [['▣','花盆 · 25 阳光'],['↗','脊后 · 用抛射'],['→','脊前 · 可直射']],
  fog: [['≋','雾内 · 无法瞄准'],['☼','照明 · 恢复瞄准']],
};

export const lobColors = { raft:'#a9ffdd', lobber:'#e8acee', comet:'#ffdf88', pearls:'#ffb0ab', dew:'#a9e7fa' };

const files = { night:'garden-moonlit-v1', pool:'garden-poolside-v1', roof:'garden-rooftop-v1', water:'pool-water-v1' };
// Source crop boundaries between the scenery, playable surface, and foreground.
const sceneBands = { night:[242,1004], pool:[196,1044], roof:[147,938] };
const art = {};
const { x, y, cw, ch, rows, cols, right } = BOARD;
const bottom = y+ch*rows;
const viewLeft = x-56, viewTop = y-90, viewWidth = right+56-viewLeft, viewHeight = bottom+24-viewTop;
const backdrops = new Map(), covers = new Map(), fogTextures = new Map();
let poolSurface, fogLayer;

const requests=new Map();
export function loadArenaArt(map) {
  const sources=map==='pool'?['pool','water']:[map==='fog'?'night':map];
  return Promise.all(sources.map(key=>{
    if(!requests.has(key)){
      const img=new Image();
      img.src=new URL(`../assets/${files[key]}.jpg`,import.meta.url).href;
      requests.set(key,img.decode().then(()=>{art[key]=img;}).catch(error=>{
        requests.delete(key);throw error;
      }));
    }
    return requests.get(key);
  }));
}

function surface(width,height) {
  const canvas = document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  return canvas;
}

function gradient(c,y1,y2,top,bottom) {
  const g=c.createLinearGradient(0,y1,0,y2);
  g.addColorStop(0,top);
  g.addColorStop(1,bottom);
  return g;
}

function oval(c,x,y,rx,ry,color,angle=0) {
  c.fillStyle=color;
  c.beginPath();
  c.ellipse(x,y,rx,ry,angle,0,Math.PI*2);
  c.fill();
}

function drawScene(c,map) {
  const source=map==='fog'?'night':map;
  const image=art[source], [top,base]=sceneBands[source];
  c.save();
  if(map==='fog')c.filter='saturate(.70) brightness(1.02)';
  if(map==='roof')c.filter='saturate(.74)';
  if(map==='pool')c.filter='saturate(.78)';
  c.drawImage(image,0,0,image.width,top,viewLeft,viewTop,viewWidth,y-viewTop);
  c.drawImage(image,0,top,image.width,base-top,viewLeft,y,viewWidth,bottom-y);
  c.drawImage(image,0,base,image.width,image.height-base,viewLeft,bottom,viewWidth,viewTop+viewHeight-bottom);
  c.restore();
}

function drawLaneShading(c,map) {
  for(let row=0;row<rows;row++){
    const top=y+row*ch;
    c.fillStyle=gradient(c,top,top+ch,'#122a3525','#142a3500');
    c.fillRect(x,top,right-x,map==='roof'?38:ch);
  }
}

function poolOutline(world) {
  const spans=[];
  for(let row=0;row<rows;row++){
    const wet=Array.from({length:cols},(_,col)=>col).filter(col=>world.terrain(row,col)!=='land');
    if(wet.length)spans.push({left:x+wet[0]*cw,right:x+(wet.at(-1)+1)*cw,top:y+row*ch});
  }
  const outline=[
    ...spans.flatMap(({right,top})=>[[right,top],[right,top+ch]]),
    ...spans.slice().reverse().flatMap(({left,top})=>[[left,top+ch],[left,top]])
  ];
  const points=outline.filter(([u,v],i)=>!i||u!==outline[i-1][0]||v!==outline[i-1][1]);
  const path = new Path2D();
  path.moveTo((points[0][0]+points[1][0])/2,(points[0][1]+points[1][1])/2);
  for(let i=1;i<=points.length;i++){
    path.arcTo(...points[i%points.length],...points[(i+1)%points.length],19);
  }
  path.closePath();
  return path;
}

function drawPool(c,world) {
  poolSurface=poolOutline(world);
  c.save();
  c.lineJoin='round';
  c.strokeStyle='#303c2477';c.lineWidth=26;c.stroke(poolSurface);
  c.strokeStyle='#b59a71';c.lineWidth=21;c.stroke(poolSurface);
  c.strokeStyle='#d6b783';c.lineWidth=15;c.stroke(poolSurface);
  c.strokeStyle='#766848';c.lineWidth=2;c.stroke(poolSurface);
  c.save();
  c.clip(poolSurface);
  c.filter='saturate(.62) brightness(.88)';
  c.drawImage(art.water,x+cw,y+ch,cw*7,ch*3);
  c.filter='none';
  c.fillStyle=gradient(c,y+ch,y+4*ch,'#01455170','#0c456208');
  c.fillRect(x+cw,y+ch,cw*7,ch*3);
  c.strokeStyle='#28575b95';c.lineWidth=14;c.stroke(poolSurface);
  c.strokeStyle='#b5f0e68f';c.lineWidth=3;c.stroke(poolSurface);

  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    if(world.terrain(row,col)!=='island')continue;
    const p=position(row,col);
    drawIsland(c,p.x,p.y+9);
  }
  c.restore();
  c.restore();
}

function drawWater(c,world) {
  c.save();c.clip(poolSurface);
  c.lineCap='round';c.lineWidth=2;c.strokeStyle='#defae0a0';
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    if(world.terrain(row,col)!=='water')continue;
    const p=position(row,col),phase=world.time*1.15+row*1.9+col*.8;
    c.globalAlpha=.14+.32*(Math.sin(phase)*.5+.5);
    const u=p.x-32+Math.sin(phase)*12,v=p.y-20+(col%3)*17;
    c.beginPath();c.moveTo(u,v);c.quadraticCurveTo(u+14,v-6,u+29,v-1);c.stroke();
  }
  c.restore();
}

function drawRoofRidge(c,world) {
  for(let row=0;row<rows;row++){
    const u=world.ridgeX(row),top=y+row*ch;
    const shade=c.createLinearGradient(x,0,u,0);
    shade.addColorStop(0,'#38232d22');shade.addColorStop(1,'#44252d44');
    c.fillStyle=shade;c.fillRect(x,top,u-x,ch);
    const shadow=c.createLinearGradient(u,0,u+22,0);
    shadow.addColorStop(0,'#4e2b27aa');shadow.addColorStop(1,'#4e2b2700');
    c.fillStyle=shadow;c.fillRect(u,top+2,22,ch-4);
    for(let offset=2;offset<ch-4;offset+=22){
      const v=top+offset;
      const cap=c.createLinearGradient(u-8,0,u+9,0);
      cap.addColorStop(0,'#704a45');cap.addColorStop(.32,'#e9bc91');cap.addColorStop(1,'#875e57');
      c.fillStyle=cap;
      c.beginPath();c.roundRect(u-8,v,17,Math.min(22,top+ch-2-v),[4,4,2,2]);c.fill();
    }
    c.strokeStyle='#f7dbad9c';c.lineWidth=2;c.beginPath();c.moveTo(u-4,top+5);c.lineTo(u-4,top+ch-5);c.stroke();
    if(row===1||row===4){
      terrainMark(c,u-29,top+93,'↗','#ffe5b0');
      terrainMark(c,u+29,top+93,'→','#ebffce');
    }
  }
}

function drawIsland(c,u,v) {
  oval(c,u,v+11,50,39,'#173c43a8');
  c.strokeStyle='#5c5b42';c.lineWidth=4;
  c.fillStyle=gradient(c,v-37,v+34,'#e9d39d','#bfa373');
  c.beginPath();c.roundRect(u-46,v-33,92,69,[19,24,17,16]);c.fill();c.stroke();
  c.strokeStyle='#fff1c5a0';c.lineWidth=2;
  c.beginPath();c.moveTo(u-32,v-23);c.quadraticCurveTo(u-6,v-31,u+27,v-23);c.stroke();
  oval(c,u+30,v+23,9,4,'#8c9754a8');
  oval(c,u-31,v+16,6,3,'#9b9a61a1');
}
function drawLight(c,p,strength) {
  const radius=PLANTS.moonlamp.radius, glow=c.createRadialGradient(p.x,p.y,7,p.x,p.y,radius);
  glow.addColorStop(0,'#ffe6a5'+strength);
  glow.addColorStop(.62,'#ffe8a62b');
  glow.addColorStop(1,'#ffedb200');
  c.fillStyle=glow;
  c.fillRect(p.x-radius,p.y-radius,radius*2,radius*2);
}

function paintMist(edge) {
  const layer=surface(right-x,bottom-y),g=layer.getContext('2d');
  g.translate(-x,-y);
  const start=edge-85, mist=g.createLinearGradient(start,0,right+30,0);
  mist.addColorStop(0,'#749e9e00');
  mist.addColorStop(.32,'#6f9b9a42');
  mist.addColorStop(.75,'#9eb7ad8a');
  mist.addColorStop(1,'#a7bdb389');
  g.fillStyle=mist;g.fillRect(start,y,right-start,bottom-y);
  const rng=seeded(901);
  for(let i=0;i<20;i++){
    const u=edge-15+rng()*(right-edge+20),v=y+(i+.5)*(bottom-y)/20;
    mistPuff(g,u,v,92+rng()*105,.13);
  }
  return layer;
}

function mistPuff(c,u,v,r,alpha){
  c.save();c.globalAlpha=alpha;c.translate(u,v);c.scale(1,.26);
  const puff=c.createRadialGradient(0,0,0,0,0,r);
  puff.addColorStop(0,'#dce9cf');puff.addColorStop(.45,'#bfd7c59c');puff.addColorStop(1,'#aecbb800');
  c.fillStyle=puff;c.fillRect(-r,-r,r*2,r*2);c.restore();
}

function drawFog(c,world,animate) {
  const edge=world.fogEdge;
  if(!fogTextures.has(edge))fogTextures.set(edge,paintMist(edge));
  fogLayer??=surface(right-x,bottom-y);
  const g=fogLayer.getContext('2d');
  g.clearRect(0,0,fogLayer.width,fogLayer.height);
  g.drawImage(fogTextures.get(edge),0,0);
  g.save();g.translate(-x,-y);
  for(let i=0;i<6;i++){
    const motion=animate?Math.sin(world.time*.36+i*1.7)*34:0;
    mistPuff(g,edge+58+(i%3)*62+motion,y+48+i*92,127,.16);
  }
  const lamps=world.plants.filter(p=>p.type==='moonlamp'&&p.hp>0);
  g.globalCompositeOperation='destination-out';
  for(const p of lamps){
    const r=PLANTS.moonlamp.radius;
    const clearing=g.createRadialGradient(p.x,p.y,r*.44,p.x,p.y,r);
    clearing.addColorStop(0,'#fff');clearing.addColorStop(1,'#fff0');
    g.fillStyle=clearing;g.fillRect(p.x-r,p.y-r,r*2,r*2);
  }
  g.restore();
  g.save();g.globalCompositeOperation='destination-in';
  const softEdges=g.createLinearGradient(0,0,0,fogLayer.height);
  softEdges.addColorStop(0,'#fff1');softEdges.addColorStop(.08,'#fff');
  softEdges.addColorStop(.93,'#fff');softEdges.addColorStop(1,'#fff0');
  g.fillStyle=softEdges;g.fillRect(0,0,fogLayer.width,fogLayer.height);g.restore();
  c.drawImage(fogLayer,x,y);
  for(const p of lamps)drawLight(c,p,'58');
}
export function terrainMark(c,u,v,glyph,color) {
  c.fillStyle='#152c35eb';
  c.beginPath();c.roundRect(u-11,v-10,22,20,5);c.fill();
  c.textAlign='center';c.textBaseline='middle';
  c.font='bold 17px sans-serif';c.fillStyle=color;c.fillText(glyph,u,v+1);
}

export function drawTerrainHints(c,world,selected,hover) {
  if(!hover||selected!=='pot'&&!PLANTS[selected])return;
  const { row,col }=hover, map=world.level.map, plant=PLANTS[selected];
  c.save();
  if(map==='pool'){
    for(const r of world.activeRows)for(let col=0;col<cols;col++){
      const terrain=world.terrain(r,col);
      if(terrain==='land')continue;
      const p=position(r,col),valid=terrain==='island'||plant?.amphibious;
      c.fillStyle=valid?'#ffedab38':'#142b3c68';
      c.beginPath();c.roundRect(p.x-49,p.y-46,98,94,10);c.fill();
      if(r===row||terrain==='island')terrainMark(c,p.x-34,p.y+36,terrain==='island'?'◆':valid?'≈':'×',valid?'#ffedb1':'#d4f1f3');
    }
  }
  if(map==='roof'&&plant?.attackInterval&&!plant.lobs){
    const u=world.ridgeX(row),top=y+row*ch;
    c.fillStyle='#2533444a';c.fillRect(x,top,u-x,ch);
    c.fillStyle='#ffe79e31';c.fillRect(u,top,right-u,ch);
    terrainMark(c,u-30,top+91,'↗','#ffd5aa');
    terrainMark(c,u+30,top+91,'→','#f2f6ba');
  }
  if(map==='roof'&&(selected==='pot'||!world.getPot(row,col))){
    const p=position(row,col),valid=world.canPlant(selected,row,col).ok;
    c.fillStyle=valid?'#ffe8ad4f':'#44232d70';
    c.strokeStyle=valid?'#ffe5a6':'#ffb99e';c.lineWidth=2;
    c.beginPath();c.roundRect(p.x-50,p.y-49,100,98,8);c.fill();c.stroke();
    if(!valid&&!world.getPot(row,col)&&selected!=='pot')terrainMark(c,p.x-32,p.y+34,'▣','#ffcaab');
  }
  c.restore();
}

export function drawArena(c,world,animate=true) {
  const map=world.level.map;
  if(!backdrops.has(map)){
    const layer=surface(viewWidth,viewHeight),g=layer.getContext('2d');
    g.translate(-viewLeft,-viewTop);
    drawScene(g,map);
    drawLaneShading(g,map);
    if(map==='pool')drawPool(g,world);
    if(map==='roof')drawRoofRidge(g,world);
    backdrops.set(map,layer);
  }
  c.drawImage(backdrops.get(map),viewLeft,viewTop);
  if(map==='pool'&&animate)drawWater(c,world);
  if(map==='fog'){
    drawFog(c,world,animate);
    const warning=world.fogWarning;
    if(warning){
      const shade=c.createLinearGradient(warning.edge-48,0,world.fogEdge,0);
      shade.addColorStop(0,'#b2dbca00');shade.addColorStop(1,'#b2dbca56');
      c.fillStyle=shade;c.fillRect(warning.edge-48,y,world.fogEdge-warning.edge+48,bottom-y);
      terrainMark(c,warning.edge+44,y+28,'←','#e8fff2');
    }
  }
  if(map==='night'){
    c.save();c.beginPath();c.rect(x,y,right-x,bottom-y);c.clip();
    for(const p of world.plants)if(p.type==='moonlamp'&&p.hp>0)drawLight(c,p,'9b');
    c.restore();
  }
}

export function drawArenaCover(c,map) {
  const left=right-16,width=viewLeft+viewWidth-left;
  if(!covers.has(map)){
    const layer=surface(width,viewHeight),g=layer.getContext('2d');
    g.drawImage(backdrops.get(map),left-viewLeft,0,width,viewHeight,0,0,width,viewHeight);
    g.globalCompositeOperation='destination-in';
    const mask=g.createLinearGradient(0,0,width,0);
    mask.addColorStop(0,'#fff0');mask.addColorStop(.34,'#fff4');mask.addColorStop(.73,'#fff');
    g.fillStyle=mask;g.fillRect(0,0,width,viewHeight);
    covers.set(map,layer);
  }
  c.drawImage(covers.get(map),left,viewTop);
}

export function arenaPreview(level) {
  return new URL(`../assets/map-preview-v3/${level.id}.webp`,import.meta.url).href;
}
