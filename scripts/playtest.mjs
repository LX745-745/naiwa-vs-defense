import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { BOARD, CAMPAIGN, FLOWER_POT, LEVELS, PLANTS, ZOMBIES } from '../dist/js/core.mjs';

const { values } = parseArgs({options:{level:{type:'string',default:'1'}, seed:{type:'string',default:'17'}, model:{type:'string',default:'未核实'}, port:{type:'string',default:'4194'}, playwright:{type:'string'}, chromium:{type:'string'}, help:{type:'boolean'}}});
if(values.help){
  console.log('node scripts/playtest.mjs --level 1 --seed 17 --model "桌面端实际显示的模型" [--port 4194] [--playwright 路径] [--chromium 路径]');
  process.exit(0);
}
const levelId=Number(values.level), seed=Number(values.seed), port=Number(values.port);
const level=LEVELS.find(item=>item.id===levelId);
if(!level||!Number.isInteger(seed)||seed<0||seed>4294967295||!Number.isInteger(port)||port<1024||port>65535)throw new Error('关卡、种子或端口超出范围');
const installedOnThisPc='D:/codex/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs';
const browserLibrary=values.playwright??process.env.NAIWA_PLAYWRIGHT??(process.platform==='win32'&&existsSync(installedOnThisPc)?installedOnThisPc:null);
const { chromium }=await import(browserLibrary?pathToFileURL(path.resolve(browserLibrary)).href:'playwright-core');
const executablePath=values.chromium??process.env.NAIWA_CHROMIUM;
const browserOptions=executablePath?{executablePath}:browserLibrary===installedOnThisPc?{channel:'msedge'}:{};
const start=new Date();
const stamp=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'medium'}).format(start).replaceAll(':','-').replace(' ','_');
const folder=fileURLToPath(new URL(`../../output/doubao-playtest/${stamp}-L${levelId}-${process.pid}/`,import.meta.url));
await mkdir(folder,{recursive:true});
const version=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
const origin=`http://127.0.0.1:${port}`;
const server=spawn(process.execPath,[fileURLToPath(new URL('./serve.mjs',import.meta.url))],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe'],windowsHide:true});
const serverReady=new Promise((resolve,reject)=>{
  server.stdout.once('data',resolve);
  server.stderr.once('data',chunk=>reject(new Error(chunk.toString())));
  server.once('error',reject);
  server.once('exit',code=>reject(new Error(`本地游戏服务已退出 ${code}`)));
});
const records=[], browserErrors=[];
let browser, input, turn=0, last;
const reportFile=path.join(folder,'试玩报告.md');

const prompt=`你在给《奶娃大战僵尸》做黑盒试玩。你是实际选择操作的玩家。我用隔离浏览器执行你的操作，再给你下一帧和执行反馈。请根据每一轮游戏快照，考虑阳光、冷却和出怪，决定下一步。行列从1计数，行从上往下，列从左往右。卡号以 observations.cards 的 slot 为准；收集以 observations.suns 的 id 为准。
仅回复一段 JSON，按格式 {"turn":0,"actions":[{"type":"plant","slot":1,"row":3,"col":1},{"type":"wait","seconds":4}],"notes":[{"severity":"P2","title":"问题标题","evidence":"画面或动作的具体表现","expected":"预期"}]}。turn 必须对上当前快照。可把 notes 留空。
动作只可选 plant、pot、collect、dig、wait、next_wave、finish。pot 只适用于屋顶，用 row、col 先摆花盆，再种植物。collect 用 id，dig 用 row、col，wait 用 seconds（0.25–25），finish 结束并写报告。每轮最多12步，建议在关键操作后等几秒再观察。每次摆盆、种植、收集与铲除会推进0.18秒。允许记录策略或体验问题，写清出现时的动作、可见表现和预期。请勿把失败或推测当作已复现缺陷，只根据当前快照和这次实际试玩记录给结论。`;
await writeFile(path.join(folder,'豆包试玩指令.txt'),prompt,'utf8');

const gridClick=async (page,row,col)=>{
  const box=await page.locator('#game').boundingBox();
  await page.mouse.click(box.x+(40+(col-.5)*80)*box.width/800,box.y+(80+(row-.5)*100)*box.height/600);
};

async function observe(page) {
  return page.evaluate(({names,plants,potCost,coverX})=>{
    const w=globalThis.__naiwaPlaytest.world;
    const read=id=>document.getElementById(id)?.textContent.trim();
    const place=(x,y)=>({x:Math.round(40+(x-200)*80/112),y:Math.round(80+(y-184)*100/112)});
    const cards=w.allowedPlants.map((id,index)=>{
      const {name,cost,short:role}=plants[id];
      return {slot:index+1,name,cost,cooldown:Math.ceil(w.cooldowns[id]),role};
    });
    return {level:w.level.name, time:Number(w.time.toFixed(2)), status:w.status, wave:w.wave, waves:w.level.waves, sun:w.sun,
      cards, activeRows:w.activeRows.map(r=>r+1), dogs:w.dogs.filter(d=>w.activeRows.includes(d.row)).map(d=>({row:d.row+1,state:d.state})),
      plants:w.plants.map(p=>({name:plants[p.type].name,row:p.row+1,col:p.col+1})),
      roofPot:w.level.map==='roof'?{cost:potCost,cooldown:Math.ceil(w.cooldowns.pot),cells:w.pots.map(p=>({row:p.row+1,col:p.col+1}))}:null,
      enemies:w.zombies.filter(z=>w.visible(z.row,z.x)&&z.x<=coverX).map(z=>({kind:names[z.type],row:z.row+1,col:Number(((z.x-200)/112+1).toFixed(1))})),
      suns:w.suns.map(s=>({id:s.id,value:s.value,...place(s.x,s.y)})), kills:w.kills, battle:read('battle-copy'), hint:read('context-hint'), toast:read('toast'),
      result:document.getElementById('result-screen').hidden?'':read('result-description')};
  }, { names:Object.fromEntries(Object.entries(ZOMBIES).map(([type,z])=>[type,z.name])), plants:PLANTS, potCost:FLOWER_POT.cost, coverX:BOARD.right+26 });
}

function compact(note,max=360){return typeof note==='string'?note.trim().replace(/[\r\n\t]+/g,' ').slice(0,max):'';}
function validate(order,state){
  if(!order||order.turn!==turn||!Array.isArray(order.actions)||order.actions.length>12||!Array.isArray(order.notes??[]))throw new Error('turn 必须匹配，actions 最多12步，notes 必须是数组');
  const allowed=['plant','pot','collect','dig','wait','next_wave','finish'];
  let waited=0;
  for(const a of order.actions){
    if(!a||!allowed.includes(a.type))throw new Error('含不支持的指令');
    if(['plant','pot','dig'].includes(a.type)&&(!Number.isInteger(a.row)||a.row<1||a.row>5||!Number.isInteger(a.col)||a.col<1||a.col>9))throw new Error('行列超出范围');
    if(a.type==='plant'&&!state.cards.some(c=>c.slot===a.slot))throw new Error('卡号超出范围');
    if(a.type==='pot'&&!state.roofPot)throw new Error('花盆只在屋顶使用');
    if(a.type==='collect'&&(!Number.isInteger(a.id)||a.id<1))throw new Error('非法阳光 ID');
    if(a.type==='wait'){
      if(!Number.isFinite(a.seconds)||a.seconds<.25||a.seconds>25)throw new Error('单次等待须在0.25至25秒之间');
      waited+=a.seconds;
    }
  }
  if(waited>25)throw new Error('一轮最多等待25秒');
  if(order.actions.some((a,i)=>a.type==='finish'&&i!==order.actions.length-1))throw new Error('finish 必须在最后');
  if(!order.actions.length)throw new Error('请给出至少一步操作，或用 finish 结束');
  const notes=(order.notes??[]).slice(0,10).filter(n=>n&&typeof n==='object').map(n=>({severity:['P0','P1','P2','P3'].includes(n.severity)?n.severity:'待核实',title:compact(n.title,100),evidence:compact(n.evidence,700),expected:compact(n.expected)})).filter(n=>n.title&&n.evidence);
  return {actions:order.actions.map(({type,row,col,slot,id,seconds})=>({type,row,col,slot,id,seconds})),notes};
}

async function execute(page,action){
  const before=await observe(page);
  if(action.type==='finish')return {action,ok:true,detail:'玩家结束测试'};
  if(before.status!=='playing')return {action,ok:false,detail:`当前状态为 ${before.status}`};
  const occupant=state=>state.plants.find(plant=>plant.row===action.row&&plant.col===action.col);
  const support=state=>state.roofPot?.cells.some(p=>p.row===action.row&&p.col===action.col);
  if(['plant','pot','dig'].includes(action.type)&&await page.evaluate(()=>Boolean(globalThis.__naiwaPlaytest.selected)))await page.keyboard.press('Escape');
  if(action.type==='plant'||action.type==='pot'){
    await page.keyboard.press(action.type==='pot'?'p':String(action.slot));
    await gridClick(page,action.row,action.col);
  }
  if(action.type==='dig'){
    await page.locator('#shovel').click();
    await gridClick(page,action.row,action.col);
    if(await page.locator('#shovel').getAttribute('aria-pressed')==='true')await gridClick(page,action.row,action.col);
  }
  if(action.type==='collect'){
    const sun=before.suns.find(s=>s.id===action.id);
    if(!sun)return {action,ok:false,detail:'阳光已拾取或消失'};
    const box=await page.locator('#game').boundingBox();
    await page.mouse.click(box.x+sun.x*box.width/800,box.y+sun.y*box.height/600);
  }
  if(action.type==='next_wave'){
    const button=page.locator('#next-wave');
    if(await button.isDisabled())return {action,ok:false,detail:'下一波按钮暂不可用'};
    await button.click();
  }
  await page.clock.runFor(action.type==='wait'?Math.round(action.seconds*1000):180);
  const after=await observe(page);
  const ok=action.type==='plant'?(!occupant(before)&&occupant(after)?.name===before.cards.find(c=>c.slot===action.slot).name)
    :action.type==='pot'?(!support(before)&&support(after))
    :action.type==='dig'?(occupant(before)?!occupant(after):support(before)&&!support(after))
    :action.type==='collect'?(!after.suns.some(s=>s.id===action.id)&&after.sun>before.sun):true;
  return {action,ok,detail:ok?'':after.toast||'画面未显示预期操作结果',sun:[before.sun,after.sun],time:after.time,wave:after.wave};
}

async function capture(page,feedback=[]){
  const name=`turn-${String(turn).padStart(3,'0')}`;
  const screenshot=`${name}.png`;
  await page.locator('main').screenshot({path:path.join(folder,screenshot),animations:'disabled'});
  const observations=await observe(page);
  const data={turn,screenshot,observations,feedback};
  const body=JSON.stringify(data,null,2);
  await writeFile(path.join(folder,`${name}.json`),body,'utf8');
  await writeFile(path.join(folder,'最新快照.json'),body,'utf8');
  await writeFile(path.join(folder,'发给豆包.txt'),`${turn===0?`${prompt}\n\n`:''}当前游戏快照，请返回第 ${turn} 轮操作 JSON。\n${JSON.stringify(data)}`,'utf8');
  console.log(JSON.stringify({turn,folder,status:observations.status,time:observations.time,file:`${name}.json`}));
  return data;
}

async function writeReport(reason){
  const end=last?.observations;
  const issues=records.flatMap(record=>record.notes.map(note=>({...note,turn:record.turn,before:record.before,after:record.after,time:record.state.time,wave:record.state.wave})));
  const lines=[`# 游戏试玩报告`, '',`- 版本 v${version}，第 ${levelId} 关 ${level.name}，种子 ${seed}`,
    `- 记录标签 ${compact(values.model,100)}。只有在豆包界面实际核对后才应填写模型名。`,
    `- 测试开始 ${stamp.replace('_',' ')}（北京时间）`,
    `- 结束原因 ${reason}。局内状态 ${end?.status??'未开局'}，时间 ${end?.time??0} 秒，第 ${end?.wave??0}/${level.waves} 波，击败 ${end?.kills??0} 只。`,
    `- 累计 ${records.length} 轮，${records.flatMap(r=>r.steps).length} 步。测试时钟按指令推进，适用于规则与界面检查，实时反应与设备表现需另外试玩。`,
    '', '## 玩家提出的问题与体验', ''];
  if(!issues.length)lines.push('这次没有录入玩家问题条目。');
  for(const [i,n] of issues.entries())lines.push(`### ${i+1}. ${n.severity} ${n.title}`,'',`- 第 ${n.turn+1} 轮，结束时 ${n.time} 秒、第 ${n.wave} 波。`, `- 玩家记录 ${n.evidence}`, `- 预期 ${n.expected||'未填写'}`,`- [操作前画面](${n.before}) · [操作后画面](${n.after}) · [本轮数据和操作反馈](${n.after.replace('.png','.json')})`, '');
  lines.push('', '## 操作记录', '', '| 轮次 | 时间与波次 | 操作与实际反馈 | 截图 |','| --- | --- | --- | --- |');
  for(const r of records){
    const steps=r.steps.map(s=>`${JSON.stringify(s.action)} ${s.ok?'成功':`未完成 · ${s.detail}`}，阳光 ${s.sun?.join('→')??'—'}`).join('；').replaceAll('|','\\|').replace(/[\r\n]+/g,' ');
    lines.push(`| ${r.turn+1} | ${r.state.time} 秒 · 第 ${r.state.wave} 波 | ${steps} | [查看](${r.after}) |`);
  }
  lines.push('', '## 运行证据','', `- 浏览器脚本异常 ${browserErrors.length} 项。`, '- 每轮原始状态见 `turn-NNN.json`，操作和备注见 `操作记录.jsonl`。玩家意见待依据前后画面独立复核。');
  for(const error of browserErrors)lines.push(`- ${compact(error,500)}`);
  await writeFile(reportFile,lines.join('\n'),'utf8');
}

try{
  await serverReady;
  browser=await chromium.launch({headless:true,...browserOptions,timeout:12000});
  const page=await browser.newPage({viewport:{width:1100,height:850},reducedMotion:'reduce'});
  page.on('pageerror',error=>browserErrors.push(error.message));
  const cleared=LEVELS.filter(l=>l.id<levelId).map(l=>l.id);
  const rewardClaims=Object.fromEntries(cleared.map(id=>[id,CAMPAIGN[id].rewards]));
  await page.addInitScript(({cleared,rewardClaims})=>localStorage.setItem('naiwa-defense-save-v1',JSON.stringify({sound:false,campaign:{cleared,claimed:cleared,rewardClaims}})),{cleared,rewardClaims});
  await page.route('**/js/app.mjs*',async route=>{
    const response=await route.fetch();
    const code=(await response.text()).replace('Math.floor(Date.now()%2147483647)',String(seed));
    await route.fulfill({response,body:`${code}\nglobalThis.__naiwaPlaytest={get world(){return world},get selected(){return selected}};`});
  });
  const clockStart=new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time:clockStart});
  await page.clock.pauseAt(new Date(+clockStart+1500));
  await page.goto(origin);
  await page.locator('#home-screen').waitFor({state:'visible',timeout:12000});
  await page.locator('#start').click();
  await page.locator('#prepare-screen:visible, #seed-bank:visible').first().waitFor({state:'visible'});
  if(await page.locator('#prepare-screen').isVisible()){
    await page.locator('#prepare-preset').click();
    await page.locator('#prepare-start').click();
  }
  await page.locator('#seed-bank').waitFor({state:'visible'});
  await page.clock.runFor(180);
  last=await capture(page);
  await writeReport('等待玩家操作');
  input=createInterface({input:process.stdin,crlfDelay:Infinity,terminal:false});
  for await(const line of input){
    if(!line.trim())continue;
    let order;
    try{order=validate(JSON.parse(line),last.observations);}catch(error){console.log(JSON.stringify({turn,error:error.message}));continue;}
    const steps=[];
    for(const a of order.actions)steps.push(await execute(page,a));
    const finished=order.actions.at(-1)?.type==='finish';
    const record={turn,before:last.screenshot,notes:order.notes,steps};
    turn++;
    last=await capture(page,steps);
    Object.assign(record,{after:last.screenshot,state:last.observations});
    records.push(record);
    await appendFile(path.join(folder,'操作记录.jsonl'),`${JSON.stringify(record)}\n`,'utf8');
    await writeReport(finished?'玩家结束试玩':last.observations.status==='playing'?'等待玩家操作':'战斗已结算，等待玩家总结');
    if(finished)break;
  }
  if(records.at(-1)?.steps.at(-1)?.action.type!=='finish')await writeReport('输入会话关闭');
  console.log(JSON.stringify({report:reportFile}));
}catch(error){
  browserErrors.push(error.message);
  await writeReport('执行器报错');
  throw error;
}finally{
  input?.close();
  await browser?.close();
  server.kill();
}
