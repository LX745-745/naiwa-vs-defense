import test from 'node:test';
import assert from 'node:assert/strict';
import {World,PLANTS} from '../dist/js/core.mjs';
const isolated=()=>{const w=new World({adventure:false});w.sun=1000;w.schedule=[{t:9999,row:0,type:'normal',wave:1}];w.nextSkySun=9999;return w;};
const advance=(w,t)=>{for(let i=0;i<Math.round(t*60);i++)w.update(1/60);};
test('cactus is the sixth card with an independent price and cooldown',()=>{
 const w=isolated();assert.equal(Object.keys(PLANTS)[5],'cactus');assert.equal(w.plant('cactus',0,0).ok,true);assert.equal(w.sun,925);assert.equal(w.cooldowns.cactus,7.5);assert.equal(w.plant('cactus',1,0).ok,false);advance(w,7.6);assert.equal(w.plant('cactus',1,0).ok,true);
});
test('cactus targets only living enemies ahead in its row and respects firing interval',()=>{
 const w=isolated(),p=w.plant('cactus',2,3).plant;w.spawn('normal',1,p.x+300);w.spawn('normal',2,p.x-100);advance(w,.1);assert.equal(w.bullets.length,0);
 w.spawn('normal',2,p.x+600);advance(w,.1);assert.equal(w.bullets[0].kind,'spike');assert.equal(w.drainEvents().filter(e=>e.type==='shoot').length,1);advance(w,1);assert.equal(w.drainEvents().filter(e=>e.type==='shoot').length,0);
});
test('a cactus spike hits the closest armor once without piercing',()=>{
 const w=isolated();w.plant('cactus',2,0);const near=w.spawn('cone',2,450),far=w.spawn('normal',2,650);advance(w,.6);assert.equal(near.armor,350);assert.equal(near.hp,270);assert.equal(far.hp,270);assert.equal(w.bullets.length,0);
 w.pause();const before=JSON.stringify(w);advance(w,3);assert.equal(JSON.stringify(w),before);w.resume();assert.equal(w.dig(2,0),true);assert.equal(w.getPlant(2,0),undefined);
});
