import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD,cellAt,position } from '../dist/js/core.mjs';
import { VIEW,SX,SY,plantRowOffset,project,unproject,sunAtPointer,zombieTone } from '../dist/js/scene.mjs';

test('hit red is drawn once, then active slow shows blue until it expires',()=>{
  const memory=new WeakMap(),z={hitAt:-10,frozenUntil:0};
  assert.equal(zombieTone(memory,z,2),'normal');
  z.hitAt=2;z.frozenUntil=6;
  assert.equal(zombieTone(memory,z,2+.03),'hit');
  assert.equal(zombieTone(memory,z,2+.03,false),'hit');
  assert.equal(zombieTone(memory,z,2+.03),'cold');
  z.hitAt=4;
  assert.equal(zombieTone(memory,z,4),'hit');
  assert.equal(zombieTone(memory,z,4.02),'cold');
  assert.equal(zombieTone(memory,z,6),'normal');
});

test('sun picking uses at least 44 CSS pixels at different canvas sizes',()=>{
  const sun={id:1,...unproject(300,300)};
  for(const width of [400,800,1200]){
    const rect={left:19,top:31,width,height:width*.75};
    const center={x:rect.left+300*width/800,y:rect.top+300*width/800};
    const radius=Math.max(44,32*width/800);
    assert.equal(sunAtPointer([sun],center.x+radius-1,center.y,rect),sun);
    assert.equal(sunAtPointer([sun],center.x,center.y+radius-1,rect),sun);
    assert.equal(sunAtPointer([sun],center.x+radius+1,center.y,rect),null);
  }
});

test('sun picking chooses the closest uncollected sun when hit areas overlap',()=>{
  const rect={left:0,top:0,width:800,height:600};
  const first={id:1,...unproject(300,300)},second={id:2,...unproject(330,300)};
  assert.equal(sunAtPointer([first,second],305,300,rect),first);
  assert.equal(sunAtPointer([first,second],325,300,rect),second);
  second.collected=true;
  assert.equal(sunAtPointer([first,second],325,300,rect),first);
  assert.equal(sunAtPointer([first],300,300,{...rect,width:0}),null);
});

test('the sun sprite takes priority without swallowing clicks in the larger pickup margin',()=>{
  const rect={left:0,top:0,width:800,height:600};
  const sun={id:1,...unproject(300,300)};
  assert.equal(sunAtPointer([sun],320,300,rect,{visibleOnly:true}),sun);
  assert.equal(sunAtPointer([sun],320,300,rect,{visibleOnly:true,automatic:true}),null);
  assert.equal(sunAtPointer([sun],300,328,rect,{visibleOnly:true}),null);
  assert.equal(sunAtPointer([sun],331,300,rect,{visibleOnly:true}),null);
  assert.equal(sunAtPointer([sun],331,300,rect),sun);
});
test('classic PC viewport preserves the original lawn geometry at every cell',()=>{
  assert.equal(VIEW.width/VIEW.height,4/3);assert.equal(VIEW.backgroundOffset,220);
  assert.deepEqual(project(BOARD.x,BOARD.y),{x:40,y:80});assert.deepEqual(project(BOARD.right,BOARD.y+5*BOARD.ch),{x:760,y:580});
  for(let row=0;row<5;row++)for(let col=0;col<9;col++){
    const native={x:40+(col+.5)*80,y:80+(row+.5)*100},p=unproject(native.x,native.y);
    assert.deepEqual(cellAt(p.x,p.y),{row,col});assert.deepEqual(project(p.x,p.y),native);
  }
  const outside=unproject(760,300);assert.equal(cellAt(outside.x,outside.y),null);
});

test('the tallest first-row plant clears the seed bank while its feet stay in the row',()=>{
 const center=position(0,0),foot=project(center.x,center.y+42).y+plantRowOffset(0),top=foot-111*SX;
 assert.ok(top>=95,`top=${top}`);assert.ok(foot<=VIEW.y+VIEW.ch,`foot=${foot}`);
 for(let row=1;row<5;row++)assert.equal(plantRowOffset(row),0);
});
