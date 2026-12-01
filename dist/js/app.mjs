import {VIEW,unproject,sunAtPointer} from './scene.mjs?v=0.9.16';
import { World, PLANTS, FLOWER_POT, LEVELS, ZOMBIES, CAMPAIGN, MAX_SEED_SLOTS, RETRY_SUN, cellAt, position, plantInfo, rangePreview, BOARD, startingArmor } from './core.mjs?v=0.9.16';
import { Renderer, loadImages } from './render.mjs?v=0.9.16';
import { loadSave, persistSave, recordResult, ChangeCache, campaignUnlocked, pendingCampaignReward, remainingCampaignRewards, claimCampaignReward, exportSaveCode, importSaveCode } from './state.mjs?v=0.9.16';
import { AudioEngine } from './audio.mjs?v=0.9.16';
import { arenaPreview, loadArenaArt, MAP_LEGENDS } from './arena-art.mjs?v=0.9.16';
const $ = id => document.getElementById(id);
let storage;try{storage=window.localStorage;}catch{storage=null;}
const save=loadSave(storage);
function writeSave(){persistSave(storage,save);}
const audio=new AudioEngine(save.settings,save.sound);
const cardRefs=new Map(),hudCache=new ChangeCache();
const roles = {
  sunflower:'economy', moonlamp:'economy', shooter:'attack', cactus:'attack', tandem:'attack', spinner:'attack',
  wall:'defense', frost:'control', magnet:'control', dew:'control', mine:'burst', squash:'burst', chomp:'burst',
  roll:'burst', pearls:'burst', raft:'lob', lobber:'lob', comet:'lob',
};
const roleLabels = {
  economy:['产','产光'], attack:['攻','输出'], defense:['挡','阻挡'],
  control:['控','控制'], burst:['爆','爆发'], lob:['抛','抛射'],
};
function badgeHTML(type,className){
  const role=roles[type],[mark,label]=roleLabels[role];
  return `<span class="${className} role-badge role-${role}" title="${label}" aria-label="${label}">${mark}</span>`;
}
const portraitQuery=window.matchMedia('(max-width: 900px) and (orientation: portrait)');
const motionQuery=window.matchMedia('(prefers-reduced-motion: reduce)');
let world=null,renderer=null,selected=null,hover=null,resultHandled=false,modalResume=false,toastUntil=0,bannerUntil=0,accumulator=0,hudElapsed=0,speed=1;
let preparedPlants=new Set(),prepareFrom='home-screen',resultRewards=[],resultRewardLevel=0,rewardQueue=[],rewardLevel=0,rewardDone=null;
let shovelConfirm=null, placementConfirm=null, guidePage='plants';
let preparationBackdrop=null;
let canvasPointer=null;
let tutorialStep=-1;
const speedLocked=()=>world?.level.id===1&&!save.campaign.cleared.includes(1);
const deckCapacity=level=>CAMPAIGN[level].slots??Math.min(MAX_SEED_SLOTS,CAMPAIGN[level].plants.length);
const tutorialHints=['先点亮着的奶葵卡，再点草坪左边发亮的格子。','选奶豆射手，再点标亮的格子。','点光球收一颗，按 C 一次收完。也可在设置开启自动收集。'];
let loadingAssets=false, redrawPending=true;
const canvas=$('game'),screens=['home-screen','levels-screen','prepare-screen','pause-screen','result-screen','reward-screen'];
function screen(id){
  redrawPending=true;
  if(id!=='prepare-screen')preparationBackdrop=null;
  const stage=$('game-stage');
  stage.dataset.screen=id||'battle';
  $('rotate-note').hidden=!portraitQuery.matches||(id!=='prepare-screen'&&id!=='pause-screen');
  stage.dataset.map=(preparationBackdrop??world)?.level.map??'lawn';
  for(const s of screens)$(s).hidden=s!==id;
  canvas.inert=id==='prepare-screen';
  if(id!=='result-screen')audio.stopResultSound();
  if(id==='levels-screen')$('level-list').closest('.level-scroll').scrollTop=0;
  audio.menu(!!id&&id!=='pause-screen');
}
const toastTimes=new Map();
function toast(message,duration=2300,key=message){
  const now=performance.now();
  for(const [recent,time] of toastTimes)if(now-time>=1500)toastTimes.delete(recent);
  if(toastTimes.has(key))return false;
  toastTimes.set(key,now);$('toast').textContent=message;$('toast').classList.add('visible');toastUntil=now+duration;
  return true;
}
function banner(message,duration=2800,final=false){const notice=$('wave-banner');notice.textContent=message;notice.classList.toggle('is-final',final);notice.classList.add('visible');bannerUntil=performance.now()+duration;}
function isPlantUnlocked(type){const info=plantInfo(type);return info.unlock===0||info.unlock<campaignUnlocked(save);}
function rangeDiagram(type,info){
  const range=rangePreview(type);
  if(!range)return '';
  const circle=range.kind==='circle',origin=circle||range.back?3:0;
  const width=Math.ceil((circle?range.radius:range.forward)/BOARD.cw);
  const back=circle?width:Math.ceil((range.back??0)/BOARD.cw);
  const rows=circle||range.rows?3:1;
  const cells=Array.from({length:rows*9},(_,i)=>{
    const col=i%9,row=Math.floor(i/9),center=Math.floor(rows/2);
    const targeted=circle?Math.hypot((col-origin)*BOARD.cw,(row-center)*BOARD.ch)<=range.radius:col>=origin-back&&col<=origin+width;
    return `<span class="${col===origin&&row===center?'origin':targeted?'target':''}"></span>`;
  }).join('');
  return `<div class="range-figure"><span>${info.rangeText}</span><div class="range-cells" aria-hidden="true">${cells}</div></div>`;
}
function plantDetailHTML(type){
  const info=plantInfo(type),unlocked=isPlantUnlocked(type);
  const stats=[['费用',info.cost],['冷却',`${info.cooldown}s`],['耐久',info.hp]];
  const values=stats.map(([key,value])=>`<div><dt>${key}</dt><dd>${value}</dd></div>`).join('');
  return `<div class="plant-profile"><div class="profile-top"><img src="${renderer.cardURL(type)}" alt=""><div class="profile-heading"><strong>${info.name}</strong><small>${unlocked?info.short:info.unlockText}</small></div></div><dl class="profile-stats">${values}</dl><p>${info.role}</p>${rangeDiagram(type,info)}<p>${info.use}</p></div>`;
}
function showPlantDetail(type,scroll=true){
  for(const card of $('plant-guide').children)card.setAttribute('aria-pressed',String(card.dataset.plant===type));
  const detail=$('plant-detail');detail.innerHTML=plantDetailHTML(type);detail.hidden=false;
  if(scroll&&portraitQuery.matches)detail.scrollIntoView({block:'nearest'});
}
function select(type){
  if(!world||world.status!=='playing')return;
  shovelConfirm=null;placementConfirm=null;
  canvas.focus({preventScroll:true});
  if(selected===type){selected=null;refreshHUD();return;}
  if(type==='pot'){
    if(world.level.map!=='roof')return;
  }else if(type!=='shovel'&&!world.allowedPlants.includes(type))return;
  const cfg=type==='pot'?FLOWER_POT:PLANTS[type];
  if(cfg){
    if(world.cooldowns[type]>.01){toast(`${cfg.name}还需冷却 ${Math.ceil(world.cooldowns[type])} 秒`);return;}
    if(world.sun<cfg.cost){world.sunStats.shortages++;toast(`${cfg.name}还差 ${cfg.cost-world.sun} 阳光，先去收集。`);return;}
  }
  selected=type;audio.ui('seedlift');
  refreshHUD();
}
function refreshHUD(){
  if(!world)return;
  const active=world.status==='playing';
  $('battle-progress').hidden=!active;$('battle-actions').hidden=!active;
  hudCache.update('sun',world.sun,v=>$('sun-count').textContent=v);
  hudCache.update('seed-order',world.allowedPlants,types=>{
    $('seed-bank').prepend(...types.map(type=>cardRefs.get(type).button),cardRefs.get('pot').button);
  });
  cardRefs.forEach(({button,image,mask,label,cfg,cache},type)=>{
    const isPot=type==='pot';
    const slot=world.allowedPlants.indexOf(type);
    const shortcut=isPot?(world.level.map==='roof'?'P':''):(slot<0?'':String(slot+1));
    cache.update('shortcut',shortcut,v=>{
      button.hidden=!v;
      button.querySelector('.seed-shortcut').textContent=v;
      if(v)button.setAttribute('aria-keyshortcuts',v);
      else button.removeAttribute('aria-keyshortcuts');
    });
    if(!shortcut)return;
    button.classList.toggle('tutorial-card',type===(tutorialStep===0?'sunflower':tutorialStep===1?'shooter':null)&&!selected);
    if(!image.hasAttribute('src'))image.src=renderer.cardURL(type);
    const cool=world.cooldowns[type],cooling=cool>(isPot?0:.01),seconds=cooling?Math.ceil(cool):0;
    cache.update('selected',selected===type,v=>{button.classList.toggle('selected',v);button.setAttribute('aria-pressed',String(v));});
    cache.update('unaffordable',world.sun<cfg.cost,v=>button.classList.toggle('unaffordable',v));
    cache.update('unavailable',cooling||world.sun<cfg.cost,v=>button.setAttribute('aria-disabled',String(v)));
    cache.update('fraction',Math.round(Math.min(100,cool/cfg.cooldown*100)),v=>mask.style.clipPath=`inset(${100-v}% 0 0 0)`);
    cache.update('seconds',seconds,v=>{
      label.textContent=v?`${v}s`:'';
      button.setAttribute('aria-label',`${cfg.name}，${cfg.cost} 阳光${v?`，冷却剩余 ${v} 秒`:''}`);
    });
  });
  const visibleCards=world.allowedPlants.length;
  $('seed-bank').querySelectorAll('.seed-empty').forEach((slot,i)=>slot.hidden=i>=deckCapacity(world.level.id)-visibleCards);
  const progress=world.battleProgress,final=world.wave===world.level.waves,dogsReady=world.dogs.filter(d=>world.activeRows.includes(d.row)&&d.state==='ready').length,dogsTotal=world.activeRows.length;
  const waveLabel=world.retryPrep?'重试布防':world.wave?`第 ${world.wave} / ${world.level.waves} 波`:`准备 · 共 ${world.level.waves} 波`;
  hudCache.update('wave',waveLabel,v=>$('battle-wave').textContent=v);
  hudCache.update('battle-copy',world.retryPrep?'进攻已暂停':final?`剩余 ${progress.remaining} 只`:`击败 ${progress.defeated} / ${progress.total}`,v=>$('battle-copy').textContent=v);
  hudCache.update('dog-count',`${dogsReady}/${dogsTotal}`,v=>$('dog-count').textContent=`奶狗 ${v}`);
  hudCache.update('battle-ratio',Math.round(progress.ratio*100),v=>{$('battle-fill').style.width=`${v}%`;$('battle-meter').setAttribute('aria-valuenow',v);});
  hudCache.update('battle-final',final,v=>$('battle-meter').classList.toggle('final',v));
  hudCache.update('shovel',selected==='shovel',v=>{$('shovel').classList.toggle('selected',v);$('shovel').setAttribute('aria-pressed',String(v));});
  hudCache.update('tool',selected==='shovel'||selected==='pot'?selected:selected?'plant':'',v=>canvas.dataset.tool=v);
  const fogWarning=world.fogWarning;
  const mark=world.retryMark;
  const placement=selected&&hover&&world.activeRows.includes(hover.row)?world.placementWarning(selected,hover.row,hover.col):'';
  const text=placement|| (world.retryPrep?(mark?.type&&!world.getPlant(mark.row,mark.col)
    ?`第 ${mark.row+1} 行第 ${mark.col+1} 列可补${PLANTS[mark.type].name}。布好后点「开始本波」。`
    :'补好失守行后，点「开始本波」继续。')
    : tutorialStep>=0 ? tutorialHints[tutorialStep]
    : selected ? `已选${selected==='shovel'?'铲子':selected==='pot'?'花盆':PLANTS[selected].name} · Esc 取消 · Shift 连续操作`
    : fogWarning?'迷雾即将向左推进，月酪灯能维持视野。':world.level.hint);
  hudCache.update('hint',text,v=>$('context-hint').textContent=v);
  hudCache.update('fog-warning',!!fogWarning,on=>{
    if(on)$('lane-announcement').textContent='迷雾将在两秒内向左推进一列';
  });
  const plan=world.nextWavePlan(),canNext=world.canCallNextWave(plan),next=$('next-wave');
  hudCache.update('next-wave',canNext,v=>{next.disabled=!v;next.title=v?'提前召唤下一波 · 快捷键 N':'当前不能提前来怪';});
  next.hidden=world.retryPrep;
  $('speed-toggle').hidden=world.retryPrep;
  $('retry-ready').hidden=!world.retryPrep;
  const nextLabel=!plan?'无下一波':canNext?'提前来怪':`${Math.ceil(plan.until)}s 来怪`;
  hudCache.update('next-wave-label',nextLabel,v=>next.textContent=v);
  $('speed-toggle').disabled=!!world.retryPrep||speedLocked();
  $('speed-toggle').title=speedLocked()?'首次完成第 1 关后可用 2× 速度':'切换 1× / 2× 速度 · X';
  hudCache.update('speed',speed,v=>{$('speed-toggle').textContent=v>1?'2× 加速':'1× 速度';$('speed-toggle').setAttribute('aria-pressed',String(v>1));});
}
function populateCards(){
  const seedBank=$('seed-bank'),plantGuide=$('plant-guide');
  seedBank.replaceChildren();plantGuide.replaceChildren();cardRefs.clear();hudCache.clear();
  for(const [type,cfg] of Object.entries({...PLANTS,pot:FLOWER_POT})){
    const button=document.createElement('button');button.type='button';button.className='seed-card';button.dataset.plant=type;button.hidden=true;
    button.innerHTML=`<span class="seed-name">${cfg.name}</span><img alt="" draggable="false"><span class="cooldown-mask" aria-hidden="true"></span><span class="cooldown-label" aria-hidden="true"></span><span class="seed-price">${cfg.cost}</span><kbd class="seed-shortcut" aria-hidden="true"></kbd>`;
    button.addEventListener('click',()=>select(type));seedBank.append(button);
    cardRefs.set(type,{button,cfg,image:button.querySelector('img'),mask:button.querySelector('.cooldown-mask'),label:button.querySelector('.cooldown-label'),cache:new ChangeCache()});
  }
  Object.entries(PLANTS).forEach(([type,cfg])=>{
    const info=plantInfo(type);
    const unlocked=isPlantUnlocked(type),guide=document.createElement('button');guide.type='button';guide.className=`guide-item${unlocked?'':' plant-locked'}`;guide.dataset.plant=type;
    guide.innerHTML=`${badgeHTML(type,'guide-badge')}<img alt=""><strong>${cfg.name}</strong><small>${unlocked?info.short:info.unlockText}</small><span class="guide-stats" title="阳光 · 植物耐久 · 冷却">☀ ${info.cost} · ♥ ${info.hp} · ${info.cooldown}s</span>`;
    const image=guide.querySelector('img');image.loading='lazy';
    if($('help-dialog').open)image.src=renderer.cardURL(type);
    guide.addEventListener('click',()=>showPlantDetail(type));plantGuide.append(guide);
  });
  for(let i=0;i<MAX_SEED_SLOTS;i++){const slot=document.createElement('span');slot.className='seed-empty';slot.setAttribute('aria-hidden','true');seedBank.append(slot);}
  document.querySelectorAll('[data-cast]').forEach(img=>img.src=renderer.cardURL(img.dataset.cast));
}
function populateLevels(showCards=false){
  const current=campaignUnlocked(save),pending=pendingCampaignReward(save);
  if(showCards)$('level-list').replaceChildren();
  for(const level of showCards?LEVELS:[]){
    const locked=level.id>current,b=document.createElement('button');b.type='button';b.className=`level-card${locked?' locked':''}${level.id===current?' recommended':''}`;b.disabled=locked;
    const best=save.campaign.cleared.includes(level.id)?save.best[level.id]:null,wins=save.campaign.cleared.includes(level.id)?save.stats.wins[level.id]:0;
    const badge=locked?'':pending===level.id?'领奖':save.stats.perfect.includes(level.id)?'满守':level.id===current?'推荐':'';
    b.innerHTML=`<div class="level-thumbnail"><img alt=""><span class="level-number">0${level.id}</span>${badge?`<span class="level-badge">${badge}</span>`:''}${locked?'<span class="lock-badge" aria-hidden="true">未解锁</span>':''}</div><strong>${level.name}</strong><p>${level.description}</p><small>${locked?(save.campaign.cleared.includes(level.id-1)?'领取前一关奖励后解锁':'通关并领取前一关奖励后解锁'):best?`已通关${wins?` ${wins} 次`:''} · 最快 ${formatTime(best)}`:`${level.waves} 波进攻 · 点击开始 →`}</small>`;
    b.querySelector('img').src=arenaPreview(level);
    const threat=level.special??(level.id===1?'normal':level.id===2?'cone':'bucket');
    const portrait=document.createElement('img');portrait.className='level-enemy';portrait.alt='';
    portrait.loading='lazy';portrait.src=renderer.zombiePortrait(threat);b.querySelector('.level-thumbnail').append(portrait);
    if(level.map)b.dataset.map=level.map;
    b.addEventListener('click',()=>start(level.id));$('level-list').append(b);
  }
  const startLabel=pending?`领取第${pending}关奖励`:current>1?`继续冒险 · 第${current}关`:'开始守草坪';
  $('home-progress').textContent=`${current} / ${LEVELS.length}`;
  $('start').setAttribute('aria-label',startLabel);
  $('start').querySelector('span').textContent=startLabel;
  $('choose-level').setAttribute('aria-label',`选择关卡，已解锁${current}/${LEVELS.length}`);
  updateStats();
}
function start(level,from=$('game-stage').dataset.screen){
  if(loadingAssets)return;
  const pending=pendingCampaignReward(save);
  if(pending){showRewards(pending,()=>start(level===pending?undefined:level,from));return;}
  level??=campaignUnlocked(save);
  if(level>campaignUnlocked(save))return;
  showPreparation(level,from);
}
async function loadStageAssets(load){
  if(loadingAssets)return false;
  loadingAssets=true;
  const stage=$('game-stage');
  stage.setAttribute('aria-busy','true');
  $('load-message').textContent='正在准备本关素材…';
  $('loading').hidden=false;
  try{
    await load();
    return true;
  }catch(error){
    console.error(error);
    toast('本关素材加载失败，请再次点击重试。',3400);
    return false;
  }finally{
    $('loading').hidden=true;
    stage.setAttribute('aria-busy','false');
    loadingAssets=false;
  }
}
function prepareCardHTML(type){
  const cfg=PLANTS[type];
  return `<img src="${renderer.cardURL(type)}" alt="" draggable="false"><strong>${cfg.name}</strong><span class="seed-cost" aria-label="${cfg.cost} 阳光">${cfg.cost}</span>`;
}
function showPrepareDetail(type){
  for(const card of $('prepare-cards').children)card.toggleAttribute('data-inspected',card.dataset.plant===type);
  $('prepare-inspect-title').textContent=`植物详情 · ${PLANTS[type].name}`;
  $('prepare-detail').innerHTML=plantDetailHTML(type);
}
function refreshPreparation(message=''){
  const slots=$('prepare-slots');
  slots.replaceChildren();
  const chosen=[...preparedPlants];
  const capacity=deckCapacity(preparationBackdrop.level.id);
  for(let i=0;i<capacity;i++){
    const type=chosen[i];
    if(!type){
      const empty=document.createElement('span');empty.className='prep-slot empty';empty.textContent=i+1;empty.setAttribute('aria-hidden','true');slots.append(empty);
      continue;
    }
    const button=document.createElement('button');button.type='button';button.className='prep-slot';
    button.innerHTML=`<span class="prep-index" aria-hidden="true">${i+1}</span>${prepareCardHTML(type)}`;
    button.setAttribute('aria-label',`移除第 ${i+1} 格的${PLANTS[type].name}`);
    button.addEventListener('click',()=>{
      togglePreparedPlant(type);
      $('prepare-cards').querySelector(`[data-plant="${type}"]`).focus();
    });
    slots.append(button);
  }
  for(const card of $('prepare-cards').children){
    const slot=chosen.indexOf(card.dataset.plant);
    card.dataset.slot=slot<0?'':String(slot+1);card.setAttribute('aria-pressed',String(slot>=0));
    card.setAttribute('aria-label',`${PLANTS[card.dataset.plant].name}${slot<0?'':`，出战第 ${slot+1} 张`}`);
  }
  $('prepare-count').textContent=`${chosen.length} / ${capacity}`;
  $('prepare-start').disabled=!chosen.length||portraitQuery.matches;
  $('prepare-message').textContent=chosen.length?message:'至少选择一种植物';
}
function togglePreparedPlant(type){
  showPrepareDetail(type);
  if(preparedPlants.delete(type)){
    refreshPreparation(`已移除${PLANTS[type].name}`);
  }else if(preparedPlants.size<deckCapacity(preparationBackdrop.level.id)){
    preparedPlants.add(type);
    refreshPreparation(`已加入${PLANTS[type].name}`);
  }else{
    $('prepare-message').textContent='卡槽已满，点上方卡片腾出一格';
  }
}
async function showPreparation(level,from){
  const loadout=CAMPAIGN[level],stage=LEVELS.find(item=>item.id===level);
  if(stage.map&&!await loadStageAssets(()=>Promise.all([loadArenaArt(stage.map),renderer.loadStageProps(stage.map)])))return;
  audio.stopMusic(true);
  prepareFrom=from;
  preparedPlants=new Set(from==='pause-screen'?world.allowedPlants:[]);
  preparationBackdrop=new World({level,seed:Math.floor(Date.now()%2147483647)});
  const catalog=$('prepare-cards');catalog.replaceChildren();
  $('prepare-level').textContent=`第 ${level} 关 · ${stage.name}`;
  $('prepare-sun').textContent=stage.sun;
  $('prepare-waves').textContent=`${stage.waves} 波`;
  $('prepare-map').src=arenaPreview(stage);
  $('prepare-map').alt=`${stage.name}地形概览`;
  $('prepare-subtitle').textContent=stage.hint;
  const terrain=$('prepare-terrain');
  terrain.innerHTML=(MAP_LEGENDS[stage.map]??[['▦',`${loadout.rows.length} 行可布防`]]).map(([icon,label])=>
    `<li><b aria-hidden="true">${icon}</b>${label}</li>`).join('');
  const roster=new Set(preparationBackdrop.schedule.map(entry=>entry.type));
  const enemyNotes={normal:'无护甲',swimmer:'深水加速，可减速',vaulter:'冰冻时无法起跳'};
  $('prepare-enemies').innerHTML=Object.entries(ZOMBIES).filter(([type])=>roster.has(type)).map(([type,enemy])=>
    `<li data-zombie="${type}"><img src="${renderer.zombiePortrait(type)}" alt=""><strong>${enemy.name}</strong><small>${enemyNotes[type]??`护甲 ${startingArmor(type,level)}`}</small></li>`).join('');
  $('prepare-ice').hidden=level!==5;
  $('prepare-alternate').hidden=!loadout.alternate;
  $('prepare-preset').textContent=loadout.alternate?'奶蛋守线':'推荐阵容';
  $('prepare-alternate').textContent='奶包埋伏';
  $('prepare-deck-note').textContent=loadout.alternate?`${loadout.plants.length} 选 ${deckCapacity(level)}`:'卡槽顺序对应数字键';
  const support=$('prepare-support');support.hidden=stage.map!=='roof';
  if(!support.hidden){
    support.querySelector('img').src=renderer.cardURL('pot');
    const cost=$('prepare-pot-cost');cost.textContent=FLOWER_POT.cost;cost.setAttribute('aria-label',`${FLOWER_POT.cost} 阳光`);
  }
  for(const type of loadout.plants){
    const button=document.createElement('button');button.type='button';button.className='prep-card';button.dataset.plant=type;
    button.innerHTML=prepareCardHTML(type);
    button.addEventListener('click',()=>togglePreparedPlant(type));
    catalog.append(button);
  }
  refreshPreparation();
  const first=[...preparedPlants][0]??loadout.plants.find(type=>PLANTS[type].unlock===level-1&&level>1)??loadout.plants[0];
  if(first)showPrepareDetail(first);
  else {$('prepare-inspect-title').textContent='植物详情';$('prepare-detail').textContent='点一张可选卡，查看植物用法和数值。';}
  hudCache.clear();hudCache.update('sun',stage.sun,value=>$('sun-count').textContent=value);
  $('level-label').textContent=`0${level} · ${stage.name}`;$('context-hint').textContent=stage.hint;
  $('wave-banner').classList.remove('visible');$('toast').classList.remove('visible');
  $('hud').hidden=true;$('pause').hidden=true;$('battle-progress').hidden=true;$('battle-actions').hidden=true;
  screen('prepare-screen');$('prepare-scroll').scrollTop=0;$('prepare-title').focus({preventScroll:true});
}
async function beginBattle(){
  if(!preparationBackdrop||!preparedPlants.size||preparedPlants.size>deckCapacity(preparationBackdrop.level.id)||portraitQuery.matches)return;
  const chosen=[...preparedPlants];
  if(!await loadStageAssets(()=>renderer.loadPlants(chosen))||portraitQuery.matches)return;
  audio.unlock();world=preparationBackdrop;
  world.allowedPlants=chosen;
  tutorialStep=speedLocked()&&chosen.includes('sunflower')&&chosen.includes('shooter')?0:-1;
  audio.setTheme(world.level.map);
  selected=null;hover=null;placementConfirm=null;resultHandled=false;accumulator=0;hudElapsed=0;speed=1;resultRewards=[];resultRewardLevel=0;
  renderer.clearTransient();hudCache.clear();cardRefs.forEach(r=>r.cache.clear());
  screen(null);showBattleChrome();
  $('level-label').textContent=`0${world.level.id} · ${world.level.name}`;refreshHUD();banner('收集阳光，准备迎接僵尸',3000);canvas.focus({preventScroll:true});
}
function leavePreparation(){
  if(loadingAssets)return;
  if(prepareFrom==='pause-screen'){
    screen('pause-screen');showBattleChrome();refreshHUD();$('restart').focus({preventScroll:true});
  }else if(prepareFrom==='result-screen'){
    $('level-label').textContent=`0${world.level.id} · ${world.level.name}`;
    screen('result-screen');$('result-primary').focus({preventScroll:true});
  }else if(prepareFrom==='levels-screen'){
    leaveToLevels();$('level-list').querySelector('.recommended')?.focus({preventScroll:true});
  }else{
    goHome();$('start').focus({preventScroll:true});
  }
}
function showBattleChrome(){
  shovelConfirm=null;placementConfirm=null;
  const night=world.level.map==='night';
  $('resource-name').textContent=night?'夜露':'阳光';
  $('sun-bank').setAttribute('aria-label',night?'当前资源，夜露计入阳光':'当前阳光');
  canvas.setAttribute('aria-label',`${world.activeRows.length} 行九列战场。数字键 1–6 选卡，方向键移动，Enter 种植，C 收取当前所有阳光。`);
  $('hud').hidden=false;$('pause').hidden=false;$('battle-progress').hidden=false;$('battle-actions').hidden=false;
  $('wave-banner').classList.remove('visible');$('toast').classList.remove('visible');toastTimes.clear();$('level-label').textContent=world?`0${world.level.id} · ${world.level.name}`:'草坪试炼';
}
function clearBattleChrome(){
  $('hud').hidden=true;$('pause').hidden=true;$('battle-progress').hidden=true;$('battle-actions').hidden=true;
  $('wave-banner').classList.remove('visible');$('wave-banner').textContent='';$('toast').classList.remove('visible');$('toast').textContent='';
  $('level-label').textContent='草坪试炼';$('context-hint').textContent='收集阳光，种下奶娃，守住家门。';
  $('battle-copy').textContent='准备迎敌';$('battle-fill').style.width='0%';
}
function goHome(){world=null;selected=null;hover=null;speed=1;resultHandled=false;renderer.clearTransient();clearBattleChrome();populateLevels();screen('home-screen');}
function leaveToLevels(){world=null;selected=null;hover=null;speed=1;renderer.clearTransient();clearBattleChrome();populateLevels(true);screen('levels-screen');}
function pauseGame(reason='manual'){if(!world||world.status!=='playing')return;world.pause();$('pause-detail').textContent=`${world.level.name} · 第${world.wave||1} / ${world.level.waves}波 · ${reason==='background'?'切换到后台，已自动暂停':reason==='keyboard'?'键盘暂停':reason==='orientation'?'转为竖屏，已暂停':'游戏已暂停'}`;$('wave-banner').classList.remove('visible');screen('pause-screen');$('resume').focus({preventScroll:true});}
function resumeGame(){if(world?.status!=='paused'||portraitQuery.matches||document.hidden)return;cancelAutoPause();world.resume();screen(null);canvas.focus({preventScroll:true});}
function formatTime(seconds){const n=Math.round(seconds);return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;}
function renderResultRewards(){
  resultRewards=world?.status==='won'?remainingCampaignRewards(save,resultRewardLevel):[];
  const panel=$('result-reward'),cards=$('result-reward-cards');
  panel.hidden=!resultRewards.length;
  cards.innerHTML='';
  for(const type of resultRewards){
    const info=plantInfo(type),b=document.createElement('button');b.type='button';b.className='result-reward-card';b.innerHTML=`${badgeHTML(type,'prepare-badge')}<img alt=""><strong>${info.name}</strong><small>${info.cost} 阳光 · 点击领取</small>`;
    b.querySelector('img').src=renderer.cardURL(type);
    b.addEventListener('click',()=>showRewards(resultRewardLevel,()=>{
      screen('result-screen');renderResultRewards();
      ($('result-reward-cards').querySelector('button')??$('result-primary')).focus({preventScroll:true});
    },type));
    cards.append(b);
  }
  const hasRewards=resultRewards.length>0;
  $('result-primary').disabled=false;
  if(resultRewards.length)$('result-description').textContent='先领取本关的新植物，领完后就能进入下一关。';
  else if(world?.status==='won'){
    const level=world.level.id,hasNext=level<LEVELS.at(-1).id;
    $('result-description').textContent=hasNext?'下一关已解锁，新的来客正在路上。':'全部九场试炼完成，奶娃们守住了家。';
    $('result-primary').disabled=false;$('result-primary').textContent=hasNext?'进入下一关 →':'再守一局 →';
  }
  $('result-primary').textContent=hasRewards?'选择下方奖励卡 ↓':$('result-primary').textContent||(world?.status==='won'?'进入下一关 →':'再守一局 →');
}
function showBreachDiagram(breach){
  const grid=$('result-board');
  grid.hidden=!breach;
  if(!breach)return;
  grid.setAttribute('role','img');
  grid.setAttribute('aria-label',`第 ${breach.row+1} 行失守${breach.shelter?`；可在第 ${breach.shelter.col+1} 列补防`:''}`);
  grid.innerHTML=world.activeRows.map(row=>`<b>${row+1}</b>${Array.from({length:BOARD.cols},(_,col)=>`<span class="${row===breach.row?'breach':''} ${row===breach.row&&col===breach.shelter?.col?'repair':''}"></span>`).join('')}`).join('');
}
function finish(){
  if(resultHandled||!world)return;resultHandled=true;
  const won=world.status==='won',level=world.level.id,remaining=world.dogs.filter(d=>world.activeRows.includes(d.row)&&d.state==='ready').length;
  const total=world.battleProgress.total,runTime=world.finishedAt??world.time;
  renderer.clearTransient();hover=null;selected=null;speed=1;
  world.corpses=[];world.zombies=[];world.bullets=[];world.lobs=[];world.rollers=[];world.suns=[];world.fx=[];
  clearBattleChrome();
  const fresh=won&&!save.campaign.cleared.includes(level);if(fresh)save.campaign.cleared.push(level);
  const previousBest=save.best[level];recordResult(save,{level,won,kills:world.attemptKills,time:runTime,perfect:remaining===world.activeRows.length});writeSave();updateStats();
  resultRewardLevel=level;resultRewards=won?remainingCampaignRewards(save,level):[];
  const panel=$('result-screen').querySelector('.menu-panel');panel.classList.toggle('lost',!won);panel.classList.toggle('ending',won&&level===LEVELS.at(-1).id);
  $('result-eyebrow').textContent=`0${level} · ${world.level.name}`;$('result-icon').textContent=won?'✦':'×';
  $('result-title').textContent=won?(level===LEVELS.at(-1).id?'草坪试炼完成！':'这片草坪，守住了！'):'家门被僵尸突破了';
  const hasNext=level<LEVELS.at(-1).id;
  $('result-description').textContent=won?(resultRewards.length?'先领取本关的新植物，领完后就能进入下一关。':hasNext?'下一关已解锁，新的来客正在路上。':'全部九场试炼完成，奶娃们守住了家。'):world.defeatAdvice();
  const recordLabel=remaining===world.activeRows.length&&won?'全员奶狗待命 · 满守':previousBest?(Math.round(runTime)<previousBest?`比纪录快 ${previousBest-Math.round(runTime)} 秒`:`最快 ${formatTime(previousBest)}`):'首次通关用时';
  $('result-stats').innerHTML=`<div><b>${world.kills} / ${total}</b><span>击败僵尸</span></div><div><b>${won?formatTime(runTime):(Number.isInteger(world.lastBreachRow)?`第${world.lastBreachRow+1}行`:'未知')}</b><span>${won?recordLabel:'失守位置'}</span></div><div><b>${remaining} / ${world.activeRows.length}</b><span>奶狗剩余</span></div>`;
  $('ending-credits').hidden=!(won&&level===LEVELS.at(-1).id);
  $('result-help').hidden=won;
  $('result-context').hidden=won||!world.defeatContext();
  $('result-context').textContent=won?'':world.defeatContext();
  showBreachDiagram(won?null:world.lastBreach);
  $('result-retry').hidden=won||!world.retryCheckpoint;
  $('result-retry').textContent=`布防后重试第 ${world.retryTarget?.retryWave||1} 波 · +${RETRY_SUN} 阳光`;
  $('result-retry').disabled=portraitQuery.matches;
  $('result-primary').disabled=false;$('result-primary').textContent=won?'先领取新植物': '重新开始本关 →';
  $('result-primary').onclick=()=>{if(resultRewards.length){$('result-reward').scrollIntoView({block:'nearest'});$('result-reward-cards').querySelector('button')?.focus();return;}start(won&&hasNext?level+1:level);};
  $('result-home').onclick=()=>leaveToLevels();$('result-retry').onclick=()=>retryLastWave();
  renderResultRewards();
  screen('result-screen');
  if($('result-primary').disabled)$('result-reward-cards').querySelector('button')?.focus({preventScroll:true});else $('result-primary').focus({preventScroll:true});
}
function retryLastWave(){
  if(portraitQuery.matches||!world?.retryCheckpoint||!world.retryFromCheckpoint())return;
  tutorialStep=-1;
  resultHandled=false;selected=null;hover=null;speed=1;accumulator=0;hudElapsed=0;resultRewards=[];world.endAt=0;world.rhythmBoostUntil=0;renderer.clearTransient();hudCache.clear();cardRefs.forEach(r=>r.cache.clear());
  screen(null);showBattleChrome();refreshHUD();canvas.focus({preventScroll:true});
}
function showRewards(level,done,first){
  rewardLevel=level;rewardQueue=remainingCampaignRewards(save,level);rewardDone=done;
  if(first&&rewardQueue.includes(first))rewardQueue=[first,...rewardQueue.filter(type=>type!==first)];
  if(!rewardQueue.length){done?.();return;}
  showRewardCard(!!first);
}
const rewardLines={
  wall:'「让它先啃我。」',mine:'「十四秒后，给它一个惊喜。」',
  squash:'「这一下，落稳了！」',cactus:'「省下的阳光，再守一行。」',
  chomp:'「等我嚼完，下一只！」',frost:'「慢一点，让队友瞄准。」',
  roll:'「这一整行，让我来。」',magnet:'「铁桶借我玩会儿。」',
  moonlamp:'「雾再大，也照得见。」',tandem:'「一发？我们来两发。」',
  raft:'「深水也有我的站位。」',lobber:'「高一点，就越得过瓦脊。」',
  spinner:'「转起来，就停不下。」',comet:'「扎堆？刚好砸一片。」',
  pearls:'「还有第二下呢！」',dew:'「给它们降点温。」',
};
function showRewardCard(reveal=false){
 if(!rewardQueue.length){const done=rewardDone;rewardDone=null;writeSave();populateCards();populateLevels();done?.();return;}
 const type=rewardQueue[0],cfg=PLANTS[type];screen('reward-screen');
 const panel=$('reward-screen');panel.classList.remove('revealed');panel.classList.remove('dropping');void panel.offsetWidth;panel.classList.add('dropping');
 $('reward-card-image').src=renderer.cardURL(type);$('reward-plant-name').textContent=cfg.name;$('reward-plant-role').textContent=cfg.role;$('reward-seed-role').innerHTML=badgeHTML(type,'reward-card-badge');$('reward-cost').textContent=cfg.cost+' 阳光';$('reward-card-name').textContent=cfg.name;
 $('reward-open').hidden=reveal;$('reward-details').hidden=!reveal;
 $('reward-confirmation').hidden=true;$('reward-next').hidden=true;$('reward-claim').hidden=false;
 $('reward-heading').textContent='你获得了新植物！';
 if(reveal){panel.classList.add('revealed');$('reward-claim').focus({preventScroll:true});}
 else $('reward-open').focus({preventScroll:true});
}
$('reward-open').addEventListener('click',()=>{$('reward-screen').classList.add('revealed');$('reward-open').hidden=true;$('reward-details').hidden=false;$('reward-claim').focus({preventScroll:true});});
$('reward-claim').addEventListener('click',()=>{
  const type=rewardQueue[0];
  if(!type||!claimCampaignReward(save,rewardLevel,type))return;
  writeSave();populateCards();populateLevels();rewardQueue.shift();
  $('reward-claim').hidden=true;
  $('reward-heading').textContent=`已领取 · ${PLANTS[type].name}`;
  $('reward-confirmation').textContent=rewardLines[type]??PLANTS[type].use;
  $('reward-confirmation').hidden=false;
  $('reward-next').textContent=rewardQueue.length?'查看下一张 →':'继续 →';
  $('reward-next').hidden=false;
  audio.ui('reward');$('reward-next').focus({preventScroll:true});
});
$('reward-next').addEventListener('click',()=>showRewardCard(true));
function toggleSound(){audio.enabled=!audio.enabled;save.sound=audio.enabled;writeSave();updateSound();if(audio.enabled){audio.unlock();audio.tone(392,.1,.03);}}
function updateSound(){
  audio.sync();
  const enabled=audio.enabled;
  const speaker='<path d="M3 9h4l5-4v14l-5-4H3z"/>';
  const waves=enabled?'<path d="M15 9a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"/>':'<path d="m15 9 5 6m0-6-5 6"/>';
  for(const id of ['sound-toggle','hud-sound']){
    const button=$(id);
    button.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${speaker}${waves}</svg><span>${enabled?'声音开':'已静音'}</span>`;
    button.setAttribute('aria-label',enabled?'关闭声音':'打开声音');
    button.setAttribute('aria-pressed',String(enabled));
  }
  for(const id of ['music-volume','sfx-volume'])$(id).disabled=!enabled;
}
function openModal(id){modalResume=world?.status==='playing';if(modalResume)world.pause();$(id).showModal();}
function closeModal(){if(modalResume&&world?.status==='paused'&&!portraitQuery.matches){world.resume();}else if(world?.status==='paused'&&portraitQuery.matches)screen('pause-screen');modalResume=false;}
function updateGuide(page){
  guidePage=page;
  const inBattle=page==='stage',plants=inBattle||page==='plants';
  const tabs={stage:'guide-stage',plants:'guide-all',enemies:'guide-enemies-tab',quick:'guide-quick'};
  for(const [name,id] of Object.entries(tabs))$(id).setAttribute('aria-pressed',String(page===name));
  $('guide-title').textContent=inBattle?`第 ${world.level.id} 关 · 布防提示`:'玩法图鉴';
  $('guide-rules').hidden=page!=='quick';$('guide-tips').hidden=!inBattle;
  $('guide-plants').hidden=!plants;$('guide-enemies').hidden=page!=='enemies';
  $('plant-detail').hidden=true;
  if(plants){
    const cards=[...$('plant-guide').children];
    for(const card of cards){
      card.hidden=inBattle&&!world.allowedPlants.includes(card.dataset.plant);
      const image=card.querySelector('img');
      if(!card.hidden&&!image.hasAttribute('src'))image.src=renderer.cardURL(card.dataset.plant);
    }
    const first=cards.find(card=>!card.hidden);
    if(first&&!portraitQuery.matches)showPlantDetail(first.dataset.plant,false);
  }else if(page==='enemies'&&!$('guide-enemies').children.length){
    const notes={normal:'无护甲',cone:'护甲随关卡增强',bucket:'铁桶可被奶磁吸走',swimmer:'深水移动加速',vaulter:'冰冻或遇到奶蛋时无法起跳'};
    $('guide-enemies').innerHTML=Object.entries(ZOMBIES).map(([type,enemy])=>`<article class="guide-enemy"><img src="${renderer.zombiePortrait(type)}" alt=""><strong>${enemy.name}</strong><p>生命 ${enemy.hp} · ${notes[type]}</p></article>`).join('');
  }
  $('help-dialog').querySelector('.dialog-content').scrollTop=0;
}
function openHelp(inBattle=false){
  const scoped=inBattle&&!!world;
  $('guide-stage').hidden=!scoped;
  if(scoped){
    const notes=[world.level.hint,'C 一次收取当前全部阳光。补射手时，先确认敌人在种植格右边。',
      world.lastBreach?world.defeatAdvice():world.level.id<=3?'每行奶狗只能救一次。看到过中线提示时，先补离家门最近的行。':'优先处理已经越过中线的来客。'];
    $('guide-tips').replaceChildren(...notes.map(note=>{const li=document.createElement('li');li.textContent=note;return li;}));
  }
  openModal('help-dialog');updateGuide(scoped?'stage':'plants');
}
for(const [id,page] of [['guide-stage','stage'],['guide-all','plants'],['guide-enemies-tab','enemies'],['guide-quick','quick']]){
  $(id).addEventListener('click',()=>{if(page!==guidePage)updateGuide(page);});
}
$('result-help').addEventListener('click',()=>openHelp(true));
$('help-dialog').addEventListener('close',closeModal);
$('settings-dialog').addEventListener('close',closeModal);
function updateStats(){const totalWins=Object.values(save.stats.wins).reduce((a,b)=>a+b,0),cleared=save.campaign.cleared.length;$('career-summary').innerHTML=`<span><b>${cleared} / ${LEVELS.length}</b>关卡通关</span><span><b>${save.stats.totalKills}</b>累计击败</span>`;$('career-detail').textContent=`累计：完成 ${save.stats.games} 局 · 通关 ${totalWins} 次 · 击败 ${save.stats.totalKills} 只`;}
function updateSettings(){audio.sync();redrawPending=true;
  $('music-volume').value=Math.round(save.settings.musicVolume*100);$('music-value').textContent=`${Math.round(save.settings.musicVolume*100)}%`;
  $('sfx-volume').value=Math.round(save.settings.sfxVolume*100);$('sfx-value').textContent=`${Math.round(save.settings.sfxVolume*100)}%`;
  $('reduced-effects').checked=save.settings.reducedEffects;
  $('auto-sun').checked=save.settings.autoSun;
  if(renderer){const reduced=save.settings.reducedEffects||motionQuery.matches;if(reduced&&!renderer.reducedEffects){renderer.fx=renderer.fx.filter(f=>f.ground||f.text?.startsWith('+'));renderer.shakeTime=0;}renderer.reducedEffects=reduced;}
}
function settings(){updateSettings();updateStats();openModal('settings-dialog');$('settings-dialog').querySelector('.dialog-content').scrollTop=0;}
$('home-settings-entry').addEventListener('click',settings);$('pause-settings').addEventListener('click',settings);$('pause-help').addEventListener('click',()=>openHelp(true));
for(const id of ['settings-close','settings-done'])$(id).addEventListener('click',()=>$('settings-dialog').close());
for(const [id,key] of [['music-volume','musicVolume'],['sfx-volume','sfxVolume']])$(id).addEventListener('input',()=>{save.settings[key]=Number($(id).value)/100;writeSave();updateSettings();audio.unlock();});
$('sfx-volume').addEventListener('change',()=>audio.tone(440,.12,.045));
$('reduced-effects').addEventListener('change',()=>{save.settings.reducedEffects=$('reduced-effects').checked;writeSave();updateSettings();});
$('auto-sun').addEventListener('change',()=>{save.settings.autoSun=$('auto-sun').checked;writeSave();});
motionQuery.addEventListener('change',updateSettings);
function checkOrientation(){
  const portrait=portraitQuery.matches;
  if(portrait&&world?.status==='playing'&&$('game-stage').dataset.screen==='battle')pauseGame('orientation');
  $('resume').disabled=portrait;
  $('result-retry').disabled=portrait;
  $('prepare-start').disabled=portrait||!preparedPlants.size;
  $('rotate-note').hidden=!portrait||($('prepare-screen').hidden&&$('pause-screen').hidden);
}
portraitQuery.addEventListener('change',checkOrientation);checkOrientation();
for(const id of ['help-close','help-done'])$(id).addEventListener('click',()=>$('help-dialog').close());
$('home-help').addEventListener('click',()=>openHelp());
$('sound-toggle').addEventListener('click',toggleSound);$('hud-sound').addEventListener('click',toggleSound);
$('start').addEventListener('click',()=>start());$('choose-level').addEventListener('click',()=>{populateLevels(true);screen('levels-screen');});$('levels-back').addEventListener('click',goHome);
$('pause').addEventListener('click',()=>pauseGame());$('resume').addEventListener('click',resumeGame);$('restart').addEventListener('click',()=>$('confirm-dialog').showModal());$('pause-home').addEventListener('click',goHome);
$('confirm-cancel').addEventListener('click',()=>$('confirm-dialog').close());$('confirm-restart').addEventListener('click',()=>{$('confirm-dialog').close();start(world.level.id);});
$('next-wave').addEventListener('click',()=>{if(world?.callNextWave()){refreshHUD();toast('提前召唤：下一波已并入队列，不会跳过敌人');}else toast('现在不能提前召唤下一波');});
$('speed-toggle').addEventListener('click',()=>{
  if(world?.status!=='playing'||world.retryPrep||speedLocked())return;
  speed=speed===1?2:1;refreshHUD();
  toast(speed===2?'已开启 2×，再按 X 或点此按钮恢复':'恢复 1× 速度');
});
$('shovel').addEventListener('click',()=>select('shovel'));$('reload').addEventListener('click',()=>location.reload());
$('prepare-detail-jump').addEventListener('click',()=>$('prepare-inspect').scrollIntoView({block:'start'}));
$('prepare-back').addEventListener('click',leavePreparation);
$('prepare-preset').addEventListener('click',()=>{
  const loadout=CAMPAIGN[preparationBackdrop.level.id];
  preparedPlants=new Set(loadout.defaults??loadout.plants.slice(0,MAX_SEED_SLOTS));
  showPrepareDetail([...preparedPlants][0]);refreshPreparation('已应用推荐阵容');
});
$('prepare-alternate').addEventListener('click',()=>{
  const deck=CAMPAIGN[preparationBackdrop.level.id].alternate;
  if(!deck)return;
  preparedPlants=new Set(deck);showPrepareDetail('mine');refreshPreparation('已应用奶包埋伏阵容');
});
$('retry-ready').addEventListener('click',()=>{
  if(!world?.finishRetryPrep())return;
  accumulator=0;refreshHUD();canvas.focus({preventScroll:true});
});
$('prepare-ice').addEventListener('click',()=>{
  if(preparationBackdrop?.level.id!==5)return;
  preparedPlants=new Set(CAMPAIGN[5].presets.ice);
  showPrepareDetail('frost');refreshPreparation('已应用冰控阵容');
});
$('prepare-start').addEventListener('click',beginBattle);
function backupStatus(text,error=false){
  const status=$('save-code-status');status.hidden=false;status.dataset.kind=error?'error':'success';
  status.textContent=`${error?'请检查':'已完成'} · ${text}`;
}
$('export-save').addEventListener('click',()=>{
  try{
    $('save-code').value=exportSaveCode(save);$('copy-save').hidden=false;
    backupStatus('进度码已生成，可以复制到其他设备。');
    $('save-code-status').scrollIntoView({block:'nearest'});
  }catch{backupStatus('无法生成进度码。',true);}
});
$('copy-save').addEventListener('click',async()=>{
  const field=$('save-code');
  try{await navigator.clipboard.writeText(field.value);backupStatus('进度码已复制。');}
  catch{field.focus();field.select();backupStatus('进度码已选中，可使用系统复制菜单。');}
});
$('download-save').addEventListener('click',()=>{
  const url=URL.createObjectURL(new Blob([exportSaveCode(save)],{type:'text/plain'}));
  const link=document.createElement('a');link.href=url;link.download='naiwa-save.txt';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);backupStatus('备份已下载。');
});
$('read-save-file').addEventListener('click',()=>$('save-file').click());
$('save-file').addEventListener('change',async event=>{
  const input=event.target,file=input.files[0];input.value='';
  if(!file)return;
  try{
    const code=file.size<=32768?await file.text():'';
    if(!importSaveCode(code).ok){backupStatus('无法识别此备份文件。',true);return;}
    $('save-code').value=code.trim();
    backupStatus('备份已读取，点击「导入进度码」确认覆盖。');
  }catch{backupStatus('无法读取此备份文件。',true);}
});
$('import-save').addEventListener('click',()=>{
  const result=importSaveCode($('save-code').value);
  if(!result.ok){backupStatus(result.error,true);return;}
  if(!window.confirm('导入会覆盖当前进度，确定吗？'))return;
  Object.assign(save,result.save);audio.settings=save.settings;audio.enabled=save.sound;writeSave();
  updateSettings();updateSound();updateStats();populateCards();populateLevels();backupStatus('进度已导入。');
});
function pointerPosition(e){const r=canvas.getBoundingClientRect();return unproject((e.clientX-r.left)*VIEW.width/r.width,(e.clientY-r.top)*VIEW.height/r.height);}
function hoveredSun(){
  if(!canvasPointer||world?.status!=='playing')return null;
  const {x,y}=canvasPointer,rect=canvas.getBoundingClientRect();
  const validCell=hover&&selected&&(selected==='shovel'?(world.getPlant(hover.row,hover.col)||world.getPot(hover.row,hover.col)):world.canPlant(selected,hover.row,hover.col).ok);
  return sunAtPointer(world.suns,x,y,rect,{visibleOnly:!!validCell,automatic:save.settings.autoSun});
}
function useCell(keep=false, reportFailure=true){
  if(!world||world.status!=='playing'||!hover)return false;
  if(selected==='shovel'){
    const plant=world.getPlant(hover.row,hover.col)??world.getPot(hover.row,hover.col);
    if(!plant){shovelConfirm=null;return false;}
    if(PLANTS[plant.type]?.cost>=100){
      const now=performance.now();
      if(shovelConfirm?.plant!==plant||now-shovelConfirm.at>2200){
        shovelConfirm={plant,at:now};
        toast(`再次点这一格铲除${PLANTS[plant.type].name}，不会返还阳光。`,2100,`dig:${plant.id}`);
        return true;
      }
    }
    shovelConfirm=null;
    if(world.dig(hover.row,hover.col)){if(!keep)selected=null;canvas.focus({preventScroll:true});refreshHUD();return true;}
    toast('点击要移除的植物');return false;
  }
  if(!selected)return false;
  const warning=world.placementWarning(selected,hover.row,hover.col);
  if(warning&&world.canPlant(selected,hover.row,hover.col).ok){
    const key=`${selected}:${hover.row}:${hover.col}`,now=performance.now();
    if(placementConfirm?.key!==key||now-placementConfirm.at>4500){
      placementConfirm={key,at:now};
      toast(warning,4400,'facing');
      return true;
    }
  }
  placementConfirm=null;
  const result=world.plant(selected,hover.row,hover.col);
  if(result.ok){
    if((tutorialStep===0&&selected==='sunflower')||(tutorialStep===1&&selected==='shooter'))tutorialStep++;
    if(!keep)selected=null;
    canvas.focus({preventScroll:true});refreshHUD();return true;
  }
  if(reportFailure&&toast(result.reason)){
    audio.tone(150,.10,.065,'triangle',96);
  }
  return false;
}
canvas.addEventListener('pointermove',e=>{const p=pointerPosition(e);hover=cellAt(p.x,p.y);canvasPointer=e.pointerType==='touch'?null:{x:e.clientX,y:e.clientY};});
canvas.addEventListener('pointerleave',()=>{hover=null;canvasPointer=null;});
canvas.addEventListener('contextmenu',e=>{e.preventDefault();selected=null;shovelConfirm=null;placementConfirm=null;refreshHUD();});
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||!world||world.status!=='playing')return;audio.unlock();const p=pointerPosition(e);hover=cellAt(p.x,p.y);
  const rect=canvas.getBoundingClientRect();
  const collect=sun=>{collectBattleSun(sun);canvas.focus({preventScroll:true});refreshHUD();};
  const visibleSun=sunAtPointer(world.suns,e.clientX,e.clientY,rect,{visibleOnly:true,automatic:save.settings.autoSun});
  if(visibleSun){collect(visibleSun);return;}
  if(hover&&useCell(e.shiftKey,false))return;
  const sun=sunAtPointer(world.suns,e.clientX,e.clientY,rect);
  if(sun){collect(sun);return;}
  if(!hover){if(selected){selected=null;refreshHUD();}return;}
  if(selected){if(selected==='shovel')toast('点击要移除的植物');else useCell(e.shiftKey);return;}
  if(!world.getPlant(hover.row,hover.col))toast('先点上方卡牌，再点草坪种植；Shift+种植可连续选卡');
});
let seedDrag=null, suppressSeedClick=false;
const seedBank=$('seed-bank');
document.addEventListener('pointerdown',()=>audio.unlock(),{capture:true});
document.addEventListener('keydown',()=>audio.unlock(),{capture:true});
document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(button&&!button.disabled&&!button.matches('.seed-card,#shovel,#hud-sound,#sound-toggle'))audio.ui('buttonclick');
},{capture:true});
document.addEventListener('pointerover',event=>{
  const button=event.target.closest('.classic-selector,.prep-card,.guide-item');
  if(event.pointerType==='mouse'&&button&&!button.contains(event.relatedTarget))audio.ui('hover');
});
function collectBattleSun(sun){
  if(world.collectSun(sun.id))completeSunTutorial();
}
function completeSunTutorial(){if(tutorialStep===2)tutorialStep=-1;}
function focusedZombie(){
  if(!canvasPointer||world?.status!=='playing'||!hover)return null;
  const point=pointerPosition({clientX:canvasPointer.x,clientY:canvasPointer.y});
  const distance=z=>Math.hypot(z.x-point.x,(position(z.row,0).y-18-point.y)*.66);
  return world.zombies.filter(z=>z.hp>0&&world.visible(z.row,z.x)&&distance(z)<51)
    .sort((a,b)=>distance(a)-distance(b))[0]?.id??null;
}
function tutorialCell(){
  if(tutorialStep<0||tutorialStep>1)return null;
  const type=tutorialStep===0?'sunflower':'shooter';
  if(selected!==type)return null;
  const row=world.activeRows[0],preferred=type==='sunflower'?[0,1,2,3]:[2,3,1,0];
  const col=preferred.find(col=>world.canPlant(type,row,col).ok);
  return col===undefined?null:{row,col};
}
seedBank.addEventListener('pointerdown',event=>{
  const seed=event.target.closest('[data-plant]');
  if(event.button===0&&seed)seedDrag={pointer:event.pointerId,type:seed.dataset.plant,x:event.clientX,y:event.clientY};
});
document.addEventListener('pointercancel',event=>{if(event.pointerId===seedDrag?.pointer)seedDrag=null;});
document.addEventListener('pointerup',event=>{
  if(event.pointerId!==seedDrag?.pointer)return;
  const drag=seedDrag;seedDrag=null;
  if(world?.status!=='playing'||Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<8)return;
  const point=pointerPosition(event),cell=cellAt(point.x,point.y);
  if(!cell)return;
  suppressSeedClick=true;setTimeout(()=>suppressSeedClick=false,0);
  if(selected!==drag.type)select(drag.type);
  if(selected===drag.type){hover=cell;useCell(event.shiftKey);}
});
seedBank.addEventListener('click',event=>{if(suppressSeedClick){event.preventDefault();event.stopImmediatePropagation();}},{capture:true});
document.addEventListener('keydown',e=>{
  if(loadingAssets||$('help-dialog').open||$('settings-dialog').open||$('confirm-dialog').open||portraitQuery.matches||e.repeat||e.ctrlKey||e.metaKey||e.altKey||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
  if(!world||!$('prepare-screen').hidden||!$('result-screen').hidden||!$('reward-screen').hidden)return;
  const onButton=e.target.closest?.('button');
  if(onButton&&(e.code==='Space'||e.key==='Enter'))return;
  if(e.code==='Space'||e.key==='Escape'){
    e.preventDefault();if(e.key==='Escape'&&selected&&world.status==='playing'){selected=null;shovelConfirm=null;refreshHUD();}else if(world.status==='paused')resumeGame();else pauseGame('keyboard');return;
  }
  if(world.status!=='playing')return;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();
    const rows=world.activeRows,base=hover||tutorialCell()||{row:rows[Math.floor(rows.length/2)],col:0};
    const rowIndex=Math.max(0,rows.indexOf(base.row))+(e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0);
    hover={row:rows[Math.max(0,Math.min(rows.length-1,rowIndex))],col:Math.max(0,Math.min(8,base.col+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0)))};
    refreshHUD();return;
  }
  if(e.key==='Enter'){
    e.preventDefault();
    if(!hover||selected&&selected!=='shovel'&&!world.canPlant(selected,hover.row,hover.col).ok)hover=tutorialCell()??hover;
    useCell(e.shiftKey);return;
  }
  if(e.key.toLowerCase()==='c'){e.preventDefault();if(world.collectSuns()){completeSunTutorial();refreshHUD();}return;}
  if(/^[1-6]$/.test(e.key)){const type=world.allowedPlants[Number(e.key)-1];if(type){e.preventDefault();select(type);}}
  if(e.key==='7'||e.key.toLowerCase()==='e'){e.preventDefault();select('shovel');}
  if(e.key.toLowerCase()==='p'&&world.level.map==='roof'){e.preventDefault();select('pot');}
  if(e.key.toLowerCase()==='n'){e.preventDefault();$('next-wave').click();}
  if(e.key.toLowerCase()==='x'){e.preventDefault();$('speed-toggle').click();}
  if(e.key.toLowerCase()==='m'){e.preventDefault();toggleSound();}
});
let autoPauseTimer;
function cancelAutoPause(){clearTimeout(autoPauseTimer);autoPauseTimer=undefined;}
function scheduleAutoPause(){
  cancelAutoPause();
  const activeWorld=world;
  if(activeWorld?.status!=='playing')return;
  autoPauseTimer=setTimeout(()=>{
    autoPauseTimer=undefined;
    if(world===activeWorld&&world.status==='playing'&&(document.hidden||!document.hasFocus()))pauseGame('background');
  },250);
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){audio.stopResultSound();scheduleAutoPause();}
  else if(document.hasFocus())cancelAutoPause();
});
window.addEventListener('blur',scheduleAutoPause);
window.addEventListener('focus',()=>{if(!document.hidden)cancelAutoPause();});

function demonstration(){const w=new World({adventure:false,level:1});w.sun=99999;for(let row=0;row<5;row++){w.cooldowns.sunflower=0;w.plant('sunflower',row,0);if(row!==3){w.cooldowns.shooter=0;w.plant('shooter',row,2);}if(row%2===0){w.cooldowns.wall=0;w.plant('wall',row,5);}}w.plant('mine',1,5);w.cooldowns.mine=0;w.plant('mine',3,4);w.plant('squash',3,6);w.spawn('normal',0,1218);w.spawn('cone',2,1218);w.spawn('bucket',4,1218);w.suns=[];w.status='paused';w.drainEvents();return w;}
async function boot(){
  updateSound();
  try{
    const images=await loadImages();renderer=new Renderer(canvas,images);
    document.documentElement.style.setProperty('--classic-border',`url(${images.classic.border.toDataURL()})`);document.documentElement.style.setProperty('--classic-options',`url(${images.classic.images.options_menuback.toDataURL()})`);$('pause').hidden=true;$('battle-progress').hidden=true;$('battle-actions').hidden=true;updateSettings();populateCards();populateLevels();const demo=demonstration();$('loading').hidden=true;$('game-stage').setAttribute('aria-busy','false');screen('home-screen');
    let last=performance.now(),plantOffset=0;
    function frame(now){
      const dt=Math.min((now-last)/1000,.12);last=now;
      if(world?.status==='playing'){
        accumulator+=dt*speed;
        let steps=0;
        while(accumulator>=1/60&&world.status==='playing'&&steps<24){world.update(1/60);accumulator-=1/60;steps++;}
        if(save.settings.autoSun&&world.suns.length&&world.collectSuns(sun=>sun.age>(sun.sky?2.6:.75)))completeSunTutorial();
        if(tutorialStep>=0&&world.time>=45)tutorialStep=-1;
        const events=world.drainEvents();renderer.pushEvents(events);audio.events(events);
        for(const e of events){
          if(e.type==='arrival'){
            $('lane-announcement').textContent=`第${e.row+1}行即将出现${ZOMBIES[e.zombieType]?.name??'僵尸'}`;
            if(e.firstBucket)toast(`首只铁桶在第${e.row+1}行 · 提前埋奶包，或用奶蛋挡住后让奶瓜压过去。`,6400);
          }
          if(e.type==='mine-unready')toast(`第${e.row+1}行奶包还有 ${e.remaining} 秒才好。贴脸先用奶蛋挡，奶包提前埋在其左边。`,3000);
          if(e.type==='mine-lost')toast(`第${e.row+1}行奶包被吃掉了，还差 ${e.remaining} 秒就绪。下回提前埋在必经格。`,3000);
          if(e.type==='wall-low')$('lane-announcement').textContent=`第${e.row+1}行奶蛋快撑不住了`;
          if(e.type==='retry-bonus')toast(`补给 ${e.amount} 阳光${e.rescue?` · ${PLANTS[e.rescue].name}已就绪`:''}`,4600);
          if(e.type==='line-crossed'){
            const hint=e.cell?` · 第 ${e.cell.col+1} 列可补${PLANTS[e.cell.type].name}`:' · 守住敌人左侧';
            toast(`第 ${e.row+1} 行来客已过中线${hint}`,4000,`crossed:${e.row}`);
          }
          if(e.type==='explode'||e.type==='smash'){
            const name=e.type==='explode'?'奶包引爆':'奶瓜砸落';
            toast(`第 ${e.row+1} 行 · ${name}${e.hits?` · 命中 ${e.hits}，击败 ${e.kills}`:' · 未命中'}`,5200,`${e.type}:${e.row}`);
          }
          if(e.type==='retry-ready')banner('布防结束 · 敌人继续进攻',1800);
          if(e.type==='assault'){if(world.level.id===3&&e.wave===7)toast('末波还有6秒：先补压力行，留奶瓜处理铁桶。',5000);world.rhythmBoostUntil=world.time+6;$('lane-announcement').textContent=`第${e.row+1}行即将强攻，请提前补防线`;}
          if(e.type==='danger'){
            $('lane-announcement').textContent=`第${e.row+1}行告急，${e.spent?'奶狗已用尽':'奶狗待命'}`;
            if(e.spent)toast(`第${e.row+1}行奶狗已出动过，快在家门前补防。`,2200,`breach:${e.row}`);
          }
          if(e.type==='wave'){
            if(world.level.id===7&&e.wave===6)toast('泳圈僵尸多路涉水加速。奶帆压水道，奶蛋守石台和上岸点。',4200);
            if(world.level.id===9&&e.wave===8)toast('两路跳瓦僵尸来袭。月酪灯照雾，奶蛋挡住第一次跳跃。',4200);
            const finalCopy=world.level.id===3?'最后一波！奶蛋守线，奶瓜处理铁桶':'最后一波！守住每一行';
            banner(e.final?finalCopy:`第 ${e.wave} 波僵尸正在接近`,e.final?2600:1800,e.final);
          }
        }
        hudElapsed+=dt;if(hudElapsed>=.05){refreshHUD();hudElapsed=0;}
      }
      if(world&&(world.status==='won'||world.status==='lost')&&!resultHandled){if(!world.endAt){world.endAt=now+900;world.finishedAt??=world.time;}world.time+=dt;if(now>=world.endAt)finish();}
      if(now>toastUntil)$('toast').classList.remove('visible');if(now>bannerUntil)$('wave-banner').classList.remove('visible');
      audio.setIntensity(world?.status==='playing'?(world.wave===world.level.waves?2:world.time<(world.rhythmBoostUntil||0)?2:world.wave>=3?1:0):0);audio.tick(world?.status==='playing');
      const deathTransition=world&&!resultHandled&&(world.status==='won'||world.status==='lost');
      const playing=world?.status==='playing',sun=hoveredSun();
      if(playing)plantOffset=world.retryPrep?0:Math.min(1/60,Math.max(0,accumulator));
      else if(world?.status!=='paused')plantOffset=0;
      canvas.toggleAttribute('data-over-sun',!!sun);
      if(playing||deathTransition||redrawPending){
        renderer.render(preparationBackdrop||world||demo,{selected,hover,sunHover:sun?.id,focusZombie:playing?focusedZombie():null,autoSun:save.settings.autoSun,tutorialCell:playing?tutorialCell():null,tutorialSun:playing&&tutorialStep===2?world.suns[0]?.id:null,interactive:playing,animate:playing||deathTransition,plantOffset,scouting:!!preparationBackdrop},world?.status==='paused'?0:dt);
        redrawPending=false;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }catch(error){console.error(error);$('load-message').textContent=`${error.message}。请确认网络或使用本地服务器打开。`;$('reload').hidden=false;}
}
boot();
