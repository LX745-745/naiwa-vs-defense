import { EXPANSION_PLANTS, EXPANSION_LEVELS, MOONLAMP_SUN, NIGHT_DEW, FOG_INTERVAL, expansionSchedule, terrainAt, ridgeColumn, fogColumn } from './expansion.mjs?v=0.9.16';

export const BOARD = Object.freeze({ x: 200, y: 184, cw: 112, ch: 112, rows: 5, cols: 9, right: 1208, width: 1400, height: 820 });

// One shared set of reach values feeds simulation, the planting preview and the almanac.
// 1.75 cells is deliberately enough for a plant one tile behind a wall: the wall stops a
// zombie at wall.x + 57, which is 169 units from the plant behind it.
export const RANGE = Object.freeze({
  projectile: BOARD.cw * 8.5,
  squash: BOARD.cw * 1.75,
  chomp: BOARD.cw * 1.75,
  roll: BOARD.cw * 1.75,
  back: BOARD.cw * .6,
  magnetRadius: BOARD.cw * 2.1,
  magnetRows: 1,
  mineRadius: 112,
  mineFuse: 14,
  frostBiteMultiplier: .55,
});

const LAWN_PLANTS = {
  sunflower: { name: '奶葵', cost: 50, hp: 400, cooldown: 7.5, atlas: 0, role: '每18秒产出25阳光', short: '生产阳光', badge: '产', damage: 0, range: 0, unlock: 0, use: '种在后排，持续收集它产出的阳光。' },
  shooter: { name: '奶豆射手', cost: 100, hp: 450, cooldown: 6, atlas: 1, role: '向同一行发射20伤害的奶豆，卡牌每6秒可再种', short: '快速补位', badge: '射', damage: 20, range: RANGE.projectile, attackInterval: 1.5, unlock: 0, use: '先守有来客预告的行，把射手补在敌人左边。' },
  wall: { name: '奶蛋', cost: 50, hp: 4000, cooldown: 20, atlas: 2, role: '用厚实身体挡住僵尸', short: '阻挡进攻', badge: '挡', damage: 0, range: 0, unlock: 1, use: '放在射手前一格，替后排争取时间。' },
  mine: { name: '奶包', cost: 25, hp: 300, cooldown: 20, atlas: 3, role: '埋好14秒后，敌人触碰才引爆，只炸本行', short: '埋伏爆炸', badge: '爆', damage: 1800, range: RANGE.mineRadius, unlock: 1, use: '提前埋在必经格。用奶蛋掩护时，奶包放左格、奶蛋放右格，等敌人越过奶蛋并碰到奶包才会炸。' },
  squash: { name: '奶瓜', cost: 50, hp: 350, cooldown: 24, atlas: 4, role: '靠近时跃起，砸向同一行敌人', short: '起跳砸击', badge: '砸', damage: 1800, range: RANGE.squash, unlock: 2, use: '可站在奶蛋后一格，跳砸贴脸目标。' },
  cactus: { name: '奶刺', cost: 75, hp: 450, cooldown: 7.5, role: '以较低费用补充同排火力，每枚尖刺造成20伤害', short: '低费补射', badge: '刺', damage: 20, range: RANGE.projectile, attackInterval: 1.5, unlock: 2, use: '每株省25阳光，适合慢慢铺开；急着补多行时奶豆射手卡恢复更快。' },
  chomp: { name: '奶噬', cost: 150, hp: 300, cooldown: 15, role: '吞掉面前最近的一只僵尸，咀嚼12秒后才能再次吞咬', short: '近身吞咬', badge: '吞', damage: 99999, range: RANGE.chomp, chew: 12, unlock: 3, use: '贴前排或奶蛋后一格，吞掉最近目标。' },
  frost: { name: '奶冻', cost: 150, hp: 425, cooldown: 7.5, role: '发射20伤害冰弹，减速移动并降低啃咬频率4秒', short: '冰弹减速', badge: '控', damage: 20, range: RANGE.projectile, attackInterval: 1.5, slow: 4, unlock: 3, use: '能拖慢泳圈和啃咬，冰冻中的跳瓦也无法起跳。' },
  roll: { name: '奶卷', cost: 100, hp: 300, cooldown: 16, role: '滚过整行，每只敌人承受650伤害，可直接清掉路障', short: '滚动撞击', badge: '滚', damage: 650, range: RANGE.roll, unlock: 4, use: '等一行聚起敌人再用；遇到铁桶时先让奶磁卸甲。' },
  magnet: { name: '奶磁', cost: 100, hp: 300, cooldown: 15, role: '吸掉附近一个铁桶，每15秒一次，可覆盖相邻行', short: '吸走铁桶', badge: '磁', damage: 0, range: RANGE.magnetRadius, unlock: 4, use: '放在铁桶多的行旁，覆盖同一站位和相邻行。' },
};
export const PLANTS = Object.freeze({
  ...LAWN_PLANTS,
  ...Object.fromEntries(Object.entries(EXPANSION_PLANTS).map(([type, plant]) => [type, { ...plant, range:(plant.reach ?? 0)*BOARD.cw }])),
});
export const ZOMBIES = Object.freeze({
  normal: { name: '普通僵尸', hp: 270, armor: 0, speed: 22, atlas: 0 },
  cone: { name: '路障僵尸', hp: 270, armor: 370, speed: 21.5, atlas: 1 },
  bucket: { name: '铁桶僵尸', hp: 270, armor: 1100, speed: 21, atlas: 2 },
  swimmer: { name: '泳圈僵尸', hp: 625, armor: 0, speed: 28, atlas: 0, special:true },
  vaulter: { name: '跳瓦僵尸', hp: 540, armor: 0, speed: 26, atlas: 0, special:true },
});
const earlyArmor = {2:{cone:250},3:{cone:300,bucket:720},4:{bucket:900}};
export const startingArmor = (type, level) => earlyArmor[level]?.[type] ?? ZOMBIES[type]?.armor ?? 0;

export const LEVELS = Object.freeze([
  { id: 1, name: '草坪初见', description: '一行草坪 · 奶葵与射手；通关领取奶蛋、奶包。', waves: 4, gap: 10, sun: 300, color: '#d6b45b', types: ['normal'], hint: '左侧种奶葵，第3、4列先各放一株射手。收阳光后再向右补火力。' },
  { id: 2, name: '路障来客', description: '三行草坪 · 学习阻挡与埋伏；通关领取奶瓜、奶刺。', waves: 6, gap: 17, sun: 450, color: '#cf8f50', types: ['normal', 'cone'], hint: '按入场预警轮流守三行。射手放敌人左侧；提前埋奶包，用右侧的奶蛋挡来敌。' },
  { id: 3, name: '铁桶压境', description: '五行草坪 · 通关领取奶噬、奶冻。', waves: 7, gap: 25, sun: 550, color: '#859d86', types: ['normal', 'cone', 'bucket'], hint: '前三波先补齐五路基础火力。第四波开始出现路障，第六波首只铁桶可用奶瓜处理。' },
  { id: 4, name: '冰牙守线', description: '五行草坪 · 冰弹减速、近身吞咬；通关领取奶卷、奶磁。', waves: 8, gap: 18, sun: 575, color: '#8db7b6', types: ['normal', 'cone', 'bucket'], hint: '开局先立两行射手中线；铁桶前用奶冻控速、奶包和奶瓜点杀，奶蛋冷却20秒可更快补墙。' },
  { id: 5, name: '滚磁反攻', description: '奶卷与奶磁联防，通关领取月酪灯、奶豆接力。', waves: 9, gap: 20, sun: 700, color: '#ac9865', types: ['normal', 'cone', 'bucket'], hint: '奶卷能清普通和路障队列。遇铁桶先用奶磁卸甲，或用奶噬直接吞掉。' },
  ...EXPANSION_LEVELS,
]);
export const MAX_SEED_SLOTS = 6;
export const FLOWER_POT = Object.freeze({name:'花盆',cost:25,cooldown:2.5,hp:300});
const ROOF_STARTER_POTS = 3;
export const ATTACK_CUE_SECONDS = .18;
export const RETRY_SUN = 150;
const DEFENSE_COLUMNS = [1,2,0,3,4,5,6,7,8];
const PROJECTILES = { shooter:'pea', cactus:'spike', frost:'ice', tandem:'tandem', spinner:'spinner' };
const cloneState = value => JSON.parse(JSON.stringify(value));
// Mines must trigger at the same contact edge that stops a zombie to bite.
const touchingPlant = (z,p) => z.hp > 0 && z.row === p.row && z.x >= p.x - 26 && z.x <= p.x + 57;
function approachCue(zombies, boundary) {
  let progress=0;
  for(const zombie of zombies){
    if(zombie.hp<=0||zombie.state!=='walk')continue;
    const gap=zombie.x-boundary(zombie);
    if(gap>0)progress=Math.max(progress,1-gap/Math.max(1,zombie.speed*.24));
  }
  return progress;
}
function updateApproachCue(plant, progress, time) {
  if(progress===0&&plant.closePrep>0){
    plant.closeReleasedAt=time;
    plant.closeReleasedProgress=plant.closePrep;
  }
  plant.closePrep=progress;
}
export const CAMPAIGN=Object.freeze({
  1:{rows:[2],plants:['sunflower','shooter'],rewards:['wall','mine']},
  2:{rows:[1,2,3],plants:['sunflower','shooter','wall','mine'],slots:3,defaults:['sunflower','shooter','wall'],alternate:['sunflower','shooter','mine'],rewards:['squash','cactus']},
  3:{rows:[0,1,2,3,4],plants:Object.keys(PLANTS).slice(0,6),slots:5,defaults:['sunflower','shooter','wall','squash','cactus'],alternate:['sunflower','shooter','mine','squash','cactus'],rewards:['chomp','frost']},
  4:{rows:[0,1,2,3,4],plants:Object.keys(PLANTS).slice(0,8),rewards:['roll','magnet'],defaults:['sunflower','shooter','wall','mine','squash','frost']},
  5:{rows:[0,1,2,3,4],plants:Object.keys(LAWN_PLANTS),rewards:['moonlamp','tandem'],defaults:['sunflower','shooter','wall','chomp','roll','magnet'],presets:{standard:['sunflower','shooter','wall','chomp','roll','magnet'],ice:['sunflower','shooter','wall','frost','roll','magnet']}},
  6:{rows:[0,1,2,3,4],plants:Object.keys(PLANTS).filter(type=>PLANTS[type].unlock<6),rewards:['raft','lobber'],defaults:['moonlamp','tandem','cactus','wall','chomp','magnet']},
  7:{rows:[0,1,2,3,4],plants:Object.keys(PLANTS).filter(type=>PLANTS[type].unlock<7),rewards:['spinner','comet'],defaults:['sunflower','raft','tandem','wall','lobber','magnet']},
  8:{rows:[0,1,2,3,4],plants:Object.keys(PLANTS).filter(type=>PLANTS[type].unlock<8),rewards:['pearls','dew'],defaults:['sunflower','raft','lobber','wall','magnet','squash']},
  9:{rows:[0,1,2,3,4],plants:Object.keys(PLANTS),rewards:[],defaults:['sunflower','moonlamp','lobber','wall','magnet','comet']},
});

export const position = (row, col) => ({ x: BOARD.x + (col + .5) * BOARD.cw, y: BOARD.y + (row + .5) * BOARD.ch });
const roofPot=(row,col)=>({type:'pot',row,col,...position(row,col),hp:FLOWER_POT.hp,hitAt:-10});
export function cellAt(x, y) {
  const col = Math.floor((x - BOARD.x) / BOARD.cw), row = Math.floor((y - BOARD.y) / BOARD.ch);
  return row >= 0 && row < BOARD.rows && col >= 0 && col < BOARD.cols ? { row, col } : null;
}
export function rangePreview(type) {
  const cfg = PLANTS[type]; if (!cfg) return null;
  if (cfg.radius) return { kind:'circle', radius:cfg.radius };
  if (cfg.rowReach) return { kind:'lane', back:0, forward:cfg.range, rows:cfg.rowReach };
  if (type === 'magnet') return { kind:'circle', radius:RANGE.magnetRadius, rows:RANGE.magnetRows };
  if (type === 'mine') return { kind:'lane', back:RANGE.mineRadius, forward:RANGE.mineRadius };
  if (type === 'squash' || type === 'chomp') return { kind:'lane', back:RANGE.back, forward:cfg.range };
  if (type === 'roll') return { kind:'lane', back:RANGE.back, forward:cfg.range };
  if (cfg.range > 0) return { kind:'lane', back:0, forward:cfg.range };
  return null;
}
export function plantInfo(type) {
  const cfg = PLANTS[type]; if (!cfg) return null;
  let rangeText = '—';
  if (type === 'moonlamp') rangeText = `照亮周围约${(cfg.radius/BOARD.cw).toFixed(1)}格`;
  else if (cfg.radius) rangeText = `以种植点为中心，半径约${(cfg.radius / BOARD.cw).toFixed(1)}格`;
  else if (cfg.rowReach) rangeText = `本行及相邻行前方约${(cfg.range / BOARD.cw).toFixed(1)}格`;
  else if (type === 'magnet') rangeText = `半径约${(RANGE.magnetRadius / BOARD.cw).toFixed(1)}格，可覆盖相邻行`;
  else if (type === 'mine') rangeText = `只炸本行，左右各约${(RANGE.mineRadius / BOARD.cw).toFixed(1)}格`;
  else if (type === 'squash' || type === 'chomp' || type === 'roll') rangeText = `前方约${(cfg.range / BOARD.cw).toFixed(2)}格`;
  else if (cfg.range > 0) rangeText = `同行前方约${(cfg.range / BOARD.cw).toFixed(1)}格`;
  return {
    type, name:cfg.name, cost:cfg.cost, hp:cfg.hp, cooldown:cfg.cooldown, damage:cfg.damage,
    damageText: cfg.damage >= 99999 ? '秒杀' : cfg.damage ? `${cfg.damage} 点` : '—',
    range:cfg.range, rangeText, role:cfg.role, short:cfg.short, badge:cfg.badge, use:cfg.use,
    unlock:cfg.unlock, unlockText:cfg.unlock ? `通关第${cfg.unlock}关并领取` : '初始可用',
    attackInterval:cfg.attackInterval ?? null, chew:cfg.chew ?? null, slow:cfg.slow ?? null,
  };
}
export function seeded(seed) {
  let s = seed >>> 0;
  const next = () => { s += 0x6D2B79F5; let t = Math.imul(s ^ s >>> 15, 1 | s); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  next.getState = () => s >>> 0;
  next.setState = value => { s = value >>> 0; };
  return next;
}
export function makeSchedule(level, rng) {
  if (level.map) return expansionSchedule(level, rng);
  const events = [], rowRelease = Array(5).fill(-100);
  const focus = Math.floor(rng() * 5), second = (focus + 2 + Math.floor(rng() * 2)) % 5;
  for (let w = 0; w < level.waves; w++) {
    const lesson = (level.id === 2 && w === 1);
    const pressureRow = lesson ? focus : level.id >= 2 && w >= 2 ? (w % 2 ? second : focus) : null;
    let count;
    if (level.id === 1) count = [1, 2, 3, 5][w] ?? 1;
    else count = 1 + Math.floor(w / 2) + (w === level.waves - 1 ? 3 : 0) + (level.id >= 2 && w > 2 ? (level.id === 2 ? 1 : 2) : 0);
    if (lesson) count = 2;
    if (level.id === 3 && w === 1) count++;
    if (level.id === 3 && w === 3) count--;
    if (level.id === 3 && w === level.waves - 1) count = 7;
    if (level.id === 4 && w === level.waves - 1) count = 7;
    let cursor = (level.id === 1 ? 10 : 12) + w * level.gap;
    if (level.id === 2 && w >= 1 && w <= 2) cursor += 4;
    if (level.id === 3) cursor = [15,38,63,88,113,143,174][w];
    if (level.id >= 4) cursor -= Math.max(0, w - 3) * 1.5;
    for (let j = 0; j < count; j++) {
      let type = 'normal';
      const row = pressureRow !== null && (lesson || j === 0 || j % 2 === 0) ? pressureRow : (w + j + focus) % 5;
      if (level.id >= 2 && w >= (level.id <= 3 ? 3 : 2) && (j === 0 || (w > 2 && rng() < (level.id === 2 ? .25 : .35)))) type = 'cone';
      if (level.id >= 3 && w >= (level.id === 5 ? 2 : level.id === 4 ? 4 : 5) && (j === 0 || (w === level.waves - 1 && j === 4) || (level.id === 5 && w >= 5 && w % 2 === 1 && j === 2))) type = 'bucket';
      if ((level.id === 2 || level.id === 3) && j > 0 && type === 'cone') type = 'normal';
      if (level.id === 3 && w === level.waves - 1) type = j === 0 ? 'bucket' : j === 1 ? 'cone' : 'normal';
      const t = Math.max(cursor, rowRelease[row] + 4.8 + rng() * .5);
      rowRelease[row] = t; cursor += 1.5 + rng() * .8;
      const event = { t, row, type, wave: w + 1, offset: rng() * 16, pressureRow };
      // Level 3 introduces buckets; the final pressure lane carries just one.
      if (!(level.id === 3 && w === level.waves - 1 && j === 4)) events.push(event);
    }
  }
  return events.sort((a, b) => a.t - b.t);
}

function distributeLanes(schedule, levelId, rows) {
  const loads = new Map(rows.map(row => [row, 0]));
  const last = new Map(rows.map(row => [row, -100]));
  const lessonRow = rows[1];
  const events = schedule.map(event => ({ ...event }));
  let previous = -100;
  for (const [index, event] of events.entries()) {
    if (levelId === 3) {
      if(event.wave<=3){
        const available=rows.filter(row=>loads.get(row)===0);
        if(available.length&&!available.includes(event.row))event.row=available[0];
      }
      // Keep the familiar pressure lanes, moving only overflow traffic late in the level.
      if (event.wave >= 4 && loads.get(event.row) >= 8) {
        const alternate = rows.filter(row => row !== event.row && loads.get(row) < 8 && event.t - last.get(row) >= 4.8 && !events.slice(index + 1).some(next => next.row === row && next.t - event.t < 4.8))
          .sort((a, b) => loads.get(a) - loads.get(b) || last.get(a) - last.get(b))[0];
        if (alternate !== undefined) event.row = alternate;
      }
    } else if (levelId === 2 && event.wave === 2) {
      event.row = lessonRow;
    } else {
      const byLoad = [...rows].sort((a, b) => loads.get(a) - loads.get(b) || last.get(a) - last.get(b));
      const allowed = levelId === 2 ? byLoad.filter(row => loads.get(row) < 7) : byLoad;
      event.row = allowed.find(row => event.t - last.get(row) >= 4.8) ?? allowed[0];
    }
    event.t = Math.max(event.t, last.get(event.row) + 4.8, previous + .25);
    previous = event.t;
    loads.set(event.row, loads.get(event.row) + 1);
    last.set(event.row, event.t);
  }
  for (const wave of new Set(events.map(event => event.wave))) {
    const batch = events.filter(event => event.wave === wave);
    if (wave === 1) continue;
    const counts = rows.map(row => ({ row, count:batch.filter(event => event.row === row).length }));
    const pressure = counts.sort((a, b) => b.count - a.count)[0].row;
    for (const event of batch) event.pressureRow = pressure;
  }
  return events;
}

export class World {
  constructor({ level = 1, seed = 20261028, adventure = true } = {}) {
    this.level = LEVELS.find(l => l.id === level) || LEVELS[0];
    this.adventure=adventure;this.activeRows=adventure?CAMPAIGN[this.level.id].rows:[0,1,2,3,4];this.allowedPlants=adventure?CAMPAIGN[this.level.id].plants:Object.keys(PLANTS);
    this.seed = seed; this.rng = seeded(seed); this.time = 0; this.status = 'playing'; this.sun = this.level.sun;
    this.plants = []; this.zombies = []; this.bullets = []; this.lobs = []; this.rollers = []; this.suns = []; this.corpses = [];
    this.pots = this.level.map==='roof'
      ? this.activeRows.flatMap(row=>Array.from({length:ROOF_STARTER_POTS},(_,col)=>roofPot(row,col)))
      : [];
    this.dogs = Array.from({ length: 5 }, (_, row) => ({ row, state: 'ready', x: 97, oldX: 97, t: 0, warningAt: -100 }));
    this.cooldowns = Object.fromEntries(Object.keys(PLANTS).map(k => [k, 0]));
    this.cooldowns.pot=0;
    this.schedule = makeSchedule(this.level, this.rng);
    if(adventure&&!this.level.map){
      const release={},rowGap=this.level.id===1?2.8:5;
      this.schedule=this.schedule.map(e=>({...e,row:this.activeRows[e.row%this.activeRows.length],pressureRow:e.pressureRow===null?null:this.activeRows[e.pressureRow%this.activeRows.length]})).map(e=>{const t=Math.max(e.t,(release[e.row]??-100)+rowGap);release[e.row]=t;return {...e,t};}).sort((a,b)=>a.t-b.t);
    }
    let lastEntry=-100;this.schedule=this.schedule.map(e=>{const t=Math.max(e.t,lastEntry+.25);lastEntry=t;return {...e,t};});
    if (!this.level.map && this.level.id > 1) this.schedule = distributeLanes(this.schedule, this.level.id, this.adventure ? this.activeRows : CAMPAIGN[this.level.id].rows);
    // The cross-lane release pass above can pull an early final-wave event
    // forward. Apply the L3 recovery gap to the completed schedule, shifting
    // the whole final wave together so its internal order and count survive.
    if(this.level.id===3){
      const finalWave=this.level.waves,finalEvents=this.schedule.filter(e=>e.wave===finalWave),earlier=this.schedule.filter(e=>e.wave<finalWave);
      if(finalEvents.length&&earlier.length){
        const lastBefore=Math.max(...earlier.map(e=>e.t)),firstFinal=Math.min(...finalEvents.map(e=>e.t));
        const shift=Math.max(0,lastBefore+12-firstFinal);
        if(shift>0)this.schedule=this.schedule.map(e=>e.wave===finalWave?{...e,t:e.t+shift}:e).sort((a,b)=>a.t-b.t);
      }
    }
    this.eventIndex = 0; this.events = [];
    this.nextSkySun = 4; this.wave = 0; this.kills = 0; this.id = 0; this.spent = 0; this.spawnCount = 0;
    this.assaultWarnings = this.schedule.filter((e,i,a) => e.pressureRow !== null && !a.slice(0,i).some(p => p.wave === e.wave)).map(e => ({t:e.t-6,row:e.pressureRow,wave:e.wave}));
    this.warningIndex = 0; this.arrivalWarningIndex = 0; this.mineWarningShown = false;
    this.lastBreachRow = null; this.lastBreach = null; this.eatenByRow = Array(5).fill(null);
    this.retryCheckpoint=null;this.earlierCheckpoint=null;this.retryWave = 0; this.nextWaveCallAt = 0;
    this.sunStats = {collected:0, missed:0, shortages:0};
    this.retreatWarnings=Array(BOARD.rows).fill(null);
    this.retryPrep = false; this.retryMark=null; this.attemptStartKills = 0; this.finishedAt = null;
  }
  get sunLifetime() { return this.level.id <= 3 ? 20 : 13; }
  get fogEdge() { return this.level.map === 'fog' ? BOARD.x + fogColumn(this.time)*BOARD.cw : Infinity; }
  get fogWarning() {
    if(this.level.map!=='fog')return null;
    const remaining=FOG_INTERVAL-this.time%FOG_INTERVAL;
    const edge=BOARD.x+fogColumn(this.time+remaining+.01)*BOARD.cw;
    return remaining<=2&&edge<this.fogEdge?{edge,remaining}:null;
  }
  get attemptKills() { return this.kills-this.attemptStartKills; }
  terrain(row, col) { return terrainAt(this.level.map, row, col); }
  ridgeX(row) { return this.level.map === 'roof' ? BOARD.x + ridgeColumn(row)*BOARD.cw : Infinity; }
  lampLit(row, x) {
    return this.plants.some(p => p.type === 'moonlamp' && p.hp > 0 && Math.hypot(p.x-x,(p.row-row)*BOARD.ch) <= PLANTS.moonlamp.radius);
  }
  visible(row, x) {
    return x < this.fogEdge || this.lampLit(row,x);
  }
  get battleProgress() {
    const pending = this.schedule.length - this.eventIndex, alive = this.zombies.filter(z => z.hp > 0).length;
    const total = this.kills + pending + alive;
    return { defeated: this.kills, remaining: pending + alive, total, ratio: total ? this.kills / total : this.status === 'won' ? 1 : 0 };
  }
  emit(type, detail = {}) { this.events.push({ type, time: this.time, ...detail }); if (this.events.length > 256) this.events.shift(); }
  drainEvents() { const e = this.events; this.events = []; return e; }
  getPlant(row, col) { return this.plants.find(p => p.row === row && p.col === col && p.hp > 0); }
  getPot(row,col) { return this.pots.find(pot=>pot.row===row&&pot.col===col&&pot.hp>0); }
  canPlant(type, row, col, {planning=false}={}) {
    if (!planning && this.status !== 'playing') return { ok: false, reason: '请先继续游戏' };
    const support=type==='pot', cfg=support?FLOWER_POT:PLANTS[type], roof=this.level.map==='roof';
    if (!cfg || !Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row >= BOARD.rows || col < 0 || col >= BOARD.cols) return { ok: false, reason: '请种在战场格子里' };
    if (!this.activeRows.includes(row)) return {ok:false,reason:'这条草坪尚未开放'};
    if (support&&!roof) return {ok:false,reason:'花盆只在屋顶使用'};
    if (!support&&!this.allowedPlants.includes(type)) return {ok:false,reason:'本关尚未解锁这种植物'};
    if (this.terrain(row,col) === 'water' && !cfg.amphibious) return {ok:false,reason:'这是深水格，可种奶帆投手'};
    if (this.getPlant(row, col)) return { ok: false, reason: '这里已经有植物了' };
    if(roof){
      const pot=this.getPot(row,col);
      if(support&&pot)return {ok:false,reason:'这里已经有花盆了'};
      if(!support&&!pot)return {ok:false,reason:'瓦片上要先摆花盆'};
    }
    if (!planning && this.cooldowns[type] > 0) return { ok: false, reason: '卡牌还在冷却' };
    if (!planning && this.sun < cfg.cost) return { ok: false, reason: '阳光不足，先收集阳光' };
    return { ok: true };
  }
  placementWarning(type,row,col) {
    if(!PROJECTILES[type]&&!PLANTS[type]?.lobs)return '';
    const {x}=position(row,col), rows=PLANTS[type].rowReach??0;
    const threats=this.zombies.filter(z=>z.hp>0&&Math.abs(z.row-row)<=rows&&this.visible(z.row,z.x));
    if(threats.length&&threats.every(z=>z.x<=x+15))return '来客已越过这里。把射手种到它左侧；再次点此格可照常种植。';
    return '';
  }
  defenseCell(row,threatX,types) {
    if(!this.activeRows.includes(row))return null;
    for(const type of types){
      if(!this.allowedPlants.includes(type))continue;
      for(const col of DEFENSE_COLUMNS){
        const {x}=position(row,col);
        if(!this.canPlant(type,row,col,{planning:true}).ok||x+16>=threatX)continue;
        if(type==='squash'&&threatX-x>=RANGE.squash)continue;
        if(!PLANTS[type].lobs&&PLANTS[type].attackInterval&&x<this.ridgeX(row)&&threatX>=this.ridgeX(row)&&this.level.map==='roof')continue;
        return {row,col,type};
      }
    }
    return null;
  }
  plant(type, row, col) {
    const result = this.canPlant(type, row, col); if (!result.ok) return result;
    if(type==='pot'){
      const pot=roofPot(row,col);
      this.pots.push(pot);
      this.sun-=FLOWER_POT.cost;this.spent+=FLOWER_POT.cost;this.cooldowns.pot=FLOWER_POT.cooldown;
      this.emit('plant',{x:pot.x,y:pot.y,name:FLOWER_POT.name});
      return {ok:true,pot};
    }
    const cfg = PLANTS[type], { x, y } = position(row, col);
    const p = { id: ++this.id, type, row, col, x, y, hp: cfg.hp, age: 0, nextShot: 0, nextSun: 7 + this.rng() * 2, armed: false, armedAt: 0, warned: false, nextWarnAt: 0, action: 'idle', actionT: 0, hitAt: -10, shotAt: -10 };
    if (type === 'comet') p.nextShot = this.time + 9;
    if (type === 'moonlamp') { p.nextSun = MOONLAMP_SUN.first; p.sunInterval = MOONLAMP_SUN.first; }
    if (type === 'spinner') p.spin = 0;
    if (type === 'pearls') p.pulses = 0;
    this.sun -= cfg.cost; this.spent += cfg.cost; this.cooldowns[type] = cfg.cooldown; this.plants.push(p);
    this.emit('plant', { x, y, name: cfg.name }); return { ok: true, plant: p };
  }
  dig(row, col) {
    if (this.status !== 'playing') return false;
    const p = this.getPlant(row,col)??this.getPot(row,col); if(!p)return false;
    p.hp=0;this.emit('dig',{x:p.x,y:p.y});
    if(p.type==='pot')this.pots=this.pots.filter(pot=>pot.hp>0);
    else this.plants=this.plants.filter(plant=>plant.hp>0);
    return true;
  }
  addSun(x, y, value = 25, sky = false) {
    const s = { id: ++this.id, x, y: sky ? BOARD.y - 35 : y, originX: x, originY: y, targetX: Math.min(BOARD.right-25,x+(sky?0:14)), targetY: sky?y:Math.min(BOARD.y+BOARD.rows*BOARD.ch-28,y+44), age: 0, value, sky, collected: false };
    this.suns.push(s); return s;
  }
  collectSun(id) {
    if (this.status !== 'playing') return false;
    return this.collectSuns(s=>s.id===id)>0;
  }
  collectSuns(eligible=()=>true) {
    if(this.status!=='playing')return 0;
    let count=0,value=0,anchor;
    this.suns=this.suns.filter(s=>{
      if(s.collected)return false;
      if(!eligible(s))return true;
      count++;value+=s.value;anchor??=s;
      return false;
    });
    if(count){
      this.sun+=value;this.sunStats.collected+=value;
      this.emit('collect',{x:anchor.x,y:anchor.y,value,count});
    }
    return count;
  }
  spawn(type, row, x = 1195) {
    if(!this.activeRows.includes(row))return null;
    const cfg = ZOMBIES[type] || ZOMBIES.normal;
    const armor = startingArmor(type, this.adventure ? this.level.id : null);
    const z = { id: ++this.id, type, row, x, hp: cfg.hp, armor, maxArmor: armor, speed: cfg.speed * (.96 + this.rng() * .08), age: 0, bite: 0, state: 'walk', hitAt: -10, frozenUntil: 0 };
    this.zombies.push(z); this.spawnCount++; return z;
  }
  hurt(z, damage, leaveCorpse = true, emitHit = true) {
    if (z.hp <= 0) return false;
    const armorHit = z.armor > 0;
    const y = position(z.row,0).y;
    const armorDamage = Math.min(z.armor, damage);
    const hpDamage = Math.min(z.hp, damage - armorDamage);
    if (damage < 99999) {
      if (armorDamage) this.emit('damage', { id:z.id, x:z.x, y:y-65, row:z.row, amount:armorDamage, armor:true });
      if (hpDamage) this.emit('damage', { id:z.id, x:z.x, y:y-65, row:z.row, amount:hpDamage, armor:false });
      const combo = damage >= 180 && z.frozenUntil > this.time ? '冰控连击'
        : damage === PLANTS.roll.damage && this.time - (z.disarmedAt ?? -Infinity) < 10 ? '卸甲连滚' : null;
      if (combo) this.emit('combo', {x:z.x,y,row:z.row,label:combo});
    }
    z.armor -= armorDamage; z.hp -= damage - armorDamage; z.hitAt = this.time;
    if (armorDamage > 0 && z.armor <= 0) {
      z.armorBrokenAt=this.time;
      this.emit('armor', { id:z.id,x:z.x,y,row:z.row,zombieType:z.type });
    }
    if (z.hp <= 0) {
      this.kills++; if (leaveCorpse) this.corpses.push({ ...z, diedAt: this.time });
      this.emit('kill', { x:z.x, y, damage, zombieType:z.type });
    } else if (emitHit) this.emit('hit', { x:z.x, y, damage, armor:armorHit });
    return armorHit;
  }
  explode(p, radius = RANGE.mineRadius) {
    const outcome=this.strikeLane(p.x,p.row,radius,PLANTS.mine.damage);
    p.hp = 0; this.emit('explode', { x:p.x,y:p.y,row:p.row,radius,...outcome });
  }
  strikeLane(x,row,radius,damage) {
    let hits=0,kills=0;
    for(const z of this.zombies){
      if(z.hp<=0||z.row!==row||Math.abs(z.x-x)>radius)continue;
      this.hurt(z,damage);hits++;
      if(z.hp<=0)kills++;
    }
    return {hits,kills};
  }
  pause() { if (this.status === 'playing') this.status = 'paused'; }
  resume() { if (this.status === 'paused') this.status = 'playing'; }
  nextWaveNumber() {
    for (let i = this.eventIndex; i < this.schedule.length; i++) if (this.schedule[i].wave > this.wave) return this.schedule[i].wave;
    return 0;
  }
  nextWavePlan() {
    const target = this.nextWaveNumber();
    const firstIndex = this.schedule.findIndex((e, i) => i >= this.eventIndex && e.wave === target);
    if (firstIndex < 0) return null;
    const first = this.schedule[firstIndex];
    // Never pull unspawned enemies from the current wave into the past. The target
    // wave starts after the last still-pending current-wave event.
    let lastCurrentTime = this.time;
    for (let i = this.eventIndex; i < firstIndex; i++) lastCurrentTime = Math.max(lastCurrentTime, this.schedule[i].t);
    const targetTime = Math.max(this.time + 1.2, lastCurrentTime + .6);
    const shift = first.t - targetTime;
    return { target,firstIndex,shift,until:first.t-this.time };
  }
  canCallNextWave(plan=this.nextWavePlan()) {
    return this.status==='playing'&&!this.retryPrep&&this.time>=this.nextWaveCallAt&&(plan?.shift??0)>=.25;
  }
  callNextWave() {
    const plan=this.nextWavePlan();
    if(!this.canCallNextWave(plan))return false;
    const {target,firstIndex,shift}=plan;
    for (let i = firstIndex; i < this.schedule.length; i++) this.schedule[i] = { ...this.schedule[i], t: this.schedule[i].t - shift };
    this.arrivalWarningIndex = Math.min(this.arrivalWarningIndex, firstIndex);
    const rebuiltWarnings = [], seenWaves = new Set();
    for (const e of this.schedule) {
      if (e.pressureRow === null || seenWaves.has(e.wave)) continue;
      seenWaves.add(e.wave);
      rebuiltWarnings.push({ t:e.t - 6, row:e.pressureRow, wave:e.wave });
    }
    this.assaultWarnings = rebuiltWarnings;
    const nextWarning = rebuiltWarnings.findIndex(w => w.t >= this.time);
    this.warningIndex = nextWarning < 0 ? rebuiltWarnings.length : nextWarning;
    this.nextWaveCallAt = this.time + 3;
    this.emit('next-wave', { wave:target });
    return true;
  }
  snapshot() {
    return cloneState({
      level:this.level.id, seed:this.seed, adventure:this.adventure, activeRows:[...this.activeRows], allowedPlants:[...this.allowedPlants],
      time:this.time, sun:this.sun, plants:this.plants, pots:this.pots, zombies:this.zombies, bullets:this.bullets, lobs:this.lobs,
      rollers:this.rollers.map(r => ({ ...r, hit:[...r.hit] })), suns:this.suns, cooldowns:{...this.cooldowns},
      dogs:this.dogs, schedule:this.schedule, eventIndex:this.eventIndex, nextSkySun:this.nextSkySun,
      wave:this.wave, kills:this.kills, id:this.id, spent:this.spent, spawnCount:this.spawnCount,
      assaultWarnings:this.assaultWarnings, warningIndex:this.warningIndex, arrivalWarningIndex:this.arrivalWarningIndex,
      eatenByRow:[...this.eatenByRow], retreatWarnings:[...this.retreatWarnings], retryWave:this.retryWave, nextWaveCallAt:this.nextWaveCallAt,
      attemptStartKills:this.attemptStartKills, sunStats:this.sunStats,
      rngState:this.rng.getState(),
    });
  }
  restoreCheckpoint(snapshot) {
    if (!snapshot || !snapshot.level) return false;
    const s = cloneState(snapshot);
    this.level = LEVELS.find(l => l.id === s.level) || LEVELS[0];
    this.adventure = s.adventure; this.activeRows = [...s.activeRows]; this.allowedPlants = [...s.allowedPlants];
    this.seed = s.seed; this.rng = seeded(s.seed); if (Number.isFinite(s.rngState)) this.rng.setState(s.rngState);
    this.time = s.time; this.sun = s.sun; this.plants = s.plants.map(p => ({ ...p })); this.zombies = s.zombies.map(z => ({ ...z, vault:z.vault ? { ...z.vault } : null }));
    this.pots=s.pots??(this.level.map==='roof'
      ? this.activeRows.flatMap(row=>Array.from({length:BOARD.cols},(_,col)=>col)
        .filter(col=>col<ROOF_STARTER_POTS||this.getPlant(row,col)).map(col=>roofPot(row,col)))
      : []);
    this.bullets = s.bullets.map(b => ({ ...b })); this.lobs = s.lobs || []; this.rollers = s.rollers.map(r => ({ ...r, hit:new Set(r.hit) }));
    this.suns = s.suns.map(sun => ({ ...sun })); this.corpses = []; this.cooldowns = { pot:0,...s.cooldowns };
    this.dogs = s.dogs.map(d => ({ ...d })); this.schedule = s.schedule.map(e => ({ ...e }));
    this.eventIndex = s.eventIndex; this.nextSkySun = s.nextSkySun; this.wave = s.wave; this.kills = s.kills; this.id = s.id; this.spent = s.spent;
    this.spawnCount = s.spawnCount; this.assaultWarnings = s.assaultWarnings.map(w => ({ ...w })); this.warningIndex = s.warningIndex;
    this.arrivalWarningIndex = s.arrivalWarningIndex; this.eatenByRow = [...s.eatenByRow]; this.lastBreachRow = null; this.lastBreach = null;
    this.status = 'playing'; this.events = []; this.mineWarningShown = false; this.nextWaveCallAt = s.nextWaveCallAt ?? this.time + 2;
    this.retryCheckpoint=cloneState(snapshot);this.earlierCheckpoint=null;this.retryWave = s.retryWave;
    this.sunStats = s.sunStats ?? {collected:0, missed:0, shortages:0};
    this.retreatWarnings=s.retreatWarnings??Array(BOARD.rows).fill(null);
    this.attemptStartKills=s.attemptStartKills??0;this.retryPrep=false;this.retryMark=null;this.finishedAt=null;
    return true;
  }
  get retryTarget() {
    const current=this.retryCheckpoint,row=this.lastBreachRow;
    if(current&&this.earlierCheckpoint&&current.dogs[row]?.state==='spent'
      &&current.zombies.some(z=>z.hp>0&&z.row===row&&z.x<position(row,0).x+16)){
      return this.earlierCheckpoint;
    }
    return current;
  }
  retryFromCheckpoint() {
    const checkpoint=this.retryTarget,row=this.lastBreachRow;
    if(this.status!=='lost'||!checkpoint||!this.restoreCheckpoint(checkpoint))return false;
    this.attemptStartKills=this.kills;
    this.retryPrep=true; this.sun+=RETRY_SUN;
    const threats=this.zombies.filter(z=>z.row===row&&z.hp>0&&this.visible(row,z.x));
    const threatX=Math.min(BOARD.right,...threats.map(z=>z.x));
    const ranged=['shooter','cactus','frost','tandem','spinner','raft','lobber','dew'];
    this.retryMark=this.defenseCell(row,threatX,threats.length?['squash','wall',...ranged,'chomp','pearls']:[...ranged,'wall','squash']);
    const rescue=this.retryMark?.type??['squash','wall','shooter','raft','lobber','chomp'].find(type=>this.allowedPlants.includes(type)&&this.cooldowns[type]>0);
    if(rescue)this.cooldowns[rescue]=0;
    if(!this.retryMark&&this.activeRows.includes(row))this.retryMark={row,col:null};
    this.emit('retry-bonus', { amount:RETRY_SUN,wave:this.retryWave,rescue });
    return true;
  }
  finishRetryPrep() {
    if(this.status!=='playing'||!this.retryPrep)return false;
    this.retryPrep=false;
    this.retryMark=null;
    this.emit('retry-ready');
    return true;
  }
  shoot(p, kind) {
    const x = p.x+38, y = p.y-20;
    this.bullets.push({ id:++this.id, x, y, row:p.row, oldX:x, kind, damage:PLANTS[p.type].damage });
    p.shotAt = this.time;
    this.emit('shoot', { x, y, kind, row:p.row, plantType:p.type, plantId:p.id });
  }
  updateRangedPlant(p, dt) {
    const cfg = PLANTS[p.type], kind = PROJECTILES[p.type];
    if (!kind && !cfg.lobs) return;
    if (p.followUpAt && this.time >= p.followUpAt) {
      this.shoot(p, kind);
      p.followUpAt = 0;
    }
    const ridge=this.ridgeX(p.row), behindRidge=kind&&Number.isFinite(ridge)&&p.x<ridge;
    const remaining = p.nextShot - this.time;
    if (remaining > ATTACK_CUE_SECONDS && p.type !== 'spinner'&&!behindRidge) return;
    const targets = this.zombies.filter(z => z.hp > 0 && Math.abs(z.row-p.row) <= (cfg.rowReach ?? 0)
      && z.x > p.x+15 && z.x < p.x+cfg.range && this.visible(z.row,z.x));
    const inSight=behindRidge?targets.filter(z=>z.x<ridge):targets;
    if(behindRidge)p.ridgeBlocked=targets.length>0&&!inSight.length;
    if (p.type === 'spinner') {
      p.spin = Math.max(0,Math.min(1,p.spin+(inSight.length ? dt/2.6 : -dt/.9)));
      p.rotorAngle = ((p.rotorAngle ?? 0) + dt * p.spin * (15 + 8 * p.spin)) % (2 * Math.PI);
    }
    if(!inSight.length){
      const cue=p.type==='shooter'?p.windupAt:p.visualWindupAt;
      if(cue!=null){
        p.aimReleasedAt=this.time;
        p.aimReleasedElapsed=Math.max(0,this.time-dt-cue);
      }
      p.windupAt=null;p.visualWindupAt=null;
      return;
    }
    if(remaining>0){
      if(p.type!=='shooter'&&remaining<=ATTACK_CUE_SECONDS){
        p.visualWindupAt??=this.time;
      }
      return;
    }
    p.shotPrep=p.visualWindupAt==null?0:Math.min(1,(this.time-p.visualWindupAt)/ATTACK_CUE_SECONDS);
    p.visualWindupAt=null;
    if (kind) {
      if(p.type==='shooter'){
        p.windupAt??=this.time;
        if(this.time-p.windupAt+1e-8<.12)return;
        p.windupAt=null;
      }
      this.shoot(p, kind);
      const extra=p.type==='spinner'?(1-p.spin)*.9:p.type==='shooter'?-.12:0;
      p.nextShot = this.time + cfg.attackInterval + extra;
      if (p.type === 'tandem') {
        p.volleyAt = this.time;
        p.followUpAt = this.time+.22;
      }
      return;
    }
    const distance = (a,b) => Math.hypot(a.x-b.x, (a.row-b.row)*BOARD.ch);
    const target = p.type === 'comet'
      ? targets.map(z => ({ z, count:targets.filter(other => distance(z,other) <= cfg.splash).length }))
        .sort((a,b) => b.count-a.count || a.z.x-b.z.x)[0].z
      : targets.sort((a,b) => a.x-b.x)[0];
    const duration = p.type === 'comet' ? 1.25 : .68;
    const aimX = target.x-(target.state === 'walk' ? target.speed*duration : 0);
    this.lobs.push({ type:p.type, startX:p.x, startY:p.y-15, targetX:aimX, targetY:position(target.row,0).y, row:target.row, targetId:target.id, age:0, duration });
    p.nextShot = this.time+cfg.attackInterval;
    p.shotAt = this.time;
    this.emit('shoot', { x:p.x, y:p.y, kind:'lob', row:p.row, plantType:p.type, plantId:p.id });
  }
  areaHit(x, row, radius, damage, slow=0) {
    let hits = 0;
    for (const z of this.zombies) {
      if (z.hp <= 0 || Math.hypot(z.x-x,(z.row-row)*BOARD.ch) > radius) continue;
      this.hurt(z,damage);
      if (slow && z.hp > 0) z.frozenUntil = Math.max(z.frozenUntil,this.time+slow);
      hits++;
    }
    if (hits >= 3) this.emit('combo', {x,y:position(row,0).y,row,label:`溅射 ×${hits}`});
    return hits;
  }
  update(dt) {
    if (this.status !== 'playing' || !Number.isFinite(dt) || dt <= 0) return;
    dt = Math.min(dt, .1);
    if(this.retryPrep)return;
    this.time += dt;
    for (const k of Object.keys(this.cooldowns)) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    const arrivalLead=this.level.id<=3?4:2.5;
    while (this.arrivalWarningIndex < this.schedule.length && this.time >= this.schedule[this.arrivalWarningIndex].t - arrivalLead) {
      const arrival = this.schedule[this.arrivalWarningIndex++];
      const firstBucket=this.level.id===3&&arrival.type==='bucket'&&!this.schedule.slice(0,this.arrivalWarningIndex-1).some(e=>e.type==='bucket');
      this.emit('arrival', { row:arrival.row, wave:arrival.wave, zombieType:arrival.type, lead:arrivalLead, firstBucket });
    }
    while (this.warningIndex < this.assaultWarnings.length && this.time >= this.assaultWarnings[this.warningIndex].t) {
      const warning = this.assaultWarnings[this.warningIndex++]; this.emit('assault', { row: warning.row, wave: warning.wave });
    }
    while (this.eventIndex < this.schedule.length && this.time >= this.schedule[this.eventIndex].t) {
      const e = this.schedule[this.eventIndex];
      if (e.wave > this.wave && e.wave !== this.retryWave) {
        this.earlierCheckpoint=this.retryCheckpoint;
        this.retryWave=e.wave;
        this.retryCheckpoint=this.snapshot();
      }
      this.eventIndex++;
      if (e.wave > this.wave) { this.wave = e.wave; this.emit('wave', { wave: e.wave, final: e.wave === this.level.waves }); }
      this.spawn(e.type, e.row, (this.level.map ? 1275 : 1195) + (e.offset || 0) * .12 + e.row * 1.4);
    }
    if (this.time >= this.nextSkySun) {
      const night = this.level.map === 'night';
      this.addSun(BOARD.x + 65 + this.rng() * (BOARD.right - BOARD.x - 130), this.adventure?position(this.activeRows[Math.floor(this.rng()*this.activeRows.length)],0).y:BOARD.y + 55 + this.rng() * 450, night ? NIGHT_DEW.value : 25, true);
      this.nextSkySun = this.time + (night ? NIGHT_DEW.interval : 4.25) + this.rng() * (night ? NIGHT_DEW.variance : 2.75);
    }
    for (const s of this.suns) {
      s.age += dt;
      if (s.sky) s.y += (s.targetY-s.y)*Math.min(1,dt*.75);
      else { const a=Math.min(1,s.age/.45); s.x=s.originX+(s.targetX-s.originX)*a; s.y=s.originY+(s.targetY-s.originY)*a-48*Math.sin(a*Math.PI); }
    }
    this.suns = this.suns.filter(s => {
      if (s.collected) return false;
      if (s.age < this.sunLifetime) return true;
      this.sunStats.missed += s.value;
      return false;
    });

    for (const p of this.plants) {
      if (p.hp <= 0) continue; p.age += dt;
      if (p.type === 'sunflower' && p.age >= p.nextSun) {
        this.addSun(p.x + 38, p.y - 5);
        p.producedAt = this.time;
        p.nextSun += 18;
        this.emit('produce', { x: p.x, y: p.y });
      }
      if (p.type === 'moonlamp' && p.age >= p.nextSun) {
        this.addSun(p.x+30,p.y-5,MOONLAMP_SUN.value);
        p.producedAt = this.time;
        p.sunInterval = this.level.map === 'night' ? MOONLAMP_SUN.night : MOONLAMP_SUN.other;
        p.nextSun += p.sunInterval;
        this.emit('produce', { x:p.x, y:p.y });
      }
      this.updateRangedPlant(p,dt);
      if (p.type === 'pearls' && p.age >= (p.pulses+1)*.8) {
        const hits=this.areaHit(p.x,p.row,PLANTS.pearls.radius,PLANTS.pearls.damage);
        this.emit('splash', { x:p.x, y:p.y, row:p.row, radius:PLANTS.pearls.radius, kind:p.type, pulse:p.pulses+1, hits, damage:PLANTS.pearls.damage });
        if (++p.pulses === 2) p.hp = 0;
      }
      if (p.type === 'chomp' && this.time >= p.nextShot) {
        const target = this.zombies.filter(z => z.hp > 0 && z.row === p.row && z.x >= p.x - RANGE.back && z.x <= p.x + RANGE.chomp).sort((a,b) => Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];
        if (target) {
          p.releasePrep=p.closePrep??0;
          p.closePrep=0;
          this.hurt(target, 99999, false);
          p.nextShot = this.time + PLANTS.chomp.chew;
          p.shotAt = this.time;
          this.emit('swallow', { x:p.x, y:p.y, fromX:target.x });
        }else updateApproachCue(p,approachCue(this.zombies,z=>z.row===p.row?p.x+RANGE.chomp:-Infinity),this.time);
      }
      if (p.type === 'roll') {
        if (this.zombies.some(z => z.hp > 0 && z.row === p.row && z.x >= p.x - RANGE.back && z.x <= p.x + RANGE.roll)) {
          this.rollers.push({ x:p.x, startX:p.x, row:p.row, prep:p.closePrep??0, hit:new Set() });
          p.hp = 0;
          this.emit('roll', { x:p.x, y:p.y });
        }else updateApproachCue(p,approachCue(this.zombies,z=>z.row===p.row?p.x+RANGE.roll:-Infinity),this.time);
      }
      if (p.type === 'magnet' && this.time >= p.nextShot) {
        const distance = z => Math.hypot(z.x-p.x,(z.row-p.row)*BOARD.ch);
        const target = this.zombies.filter(z => z.hp > 0 && z.type === 'bucket' && z.armor > 0 && Math.abs(z.row-p.row) <= RANGE.magnetRows && distance(z) <= RANGE.magnetRadius).sort((a,b) => distance(a)-distance(b))[0];
        if (target) {
          p.releasePrep=p.closePrep??0;
          p.closePrep=0;
          target.armor = 0;
          target.disarmedAt = this.time;
          p.nextShot = this.time + 15;
          p.shotAt = this.time;
          this.emit('magnet', { x:p.x, y:p.y, targetX:target.x, targetY:position(target.row,0).y, fromX:target.x, fromY:position(target.row,0).y, targetRow:target.row });
        }else{
          const progress=approachCue(this.zombies,z=>{
            const rows=Math.abs(z.row-p.row);
            if(z.type!=='bucket'||z.armor<=0||rows>RANGE.magnetRows)return -Infinity;
            return p.x+Math.sqrt(RANGE.magnetRadius**2-(rows*BOARD.ch)**2);
          });
          updateApproachCue(p,progress,this.time);
        }
      }
      if (p.type === 'mine') {
        if (!p.armed && p.age >= RANGE.mineFuse) { p.armed = true; p.armedAt = this.time; this.emit('armed', { x:p.x,y:p.y,row:p.row }); }
        if (p.armed && this.zombies.some(z => touchingPlant(z,p))) this.explode(p);
      }
      if (p.type === 'squash') {
        if (p.action === 'idle') {
          const targets = this.zombies.filter(z => z.hp > 0 && z.row === p.row && z.x - p.x > -RANGE.back && z.x - p.x < RANGE.squash).sort((a,b) => Math.abs(a.x-p.x)-Math.abs(b.x-p.x));
          if (targets.length) { p.action = 'windup'; p.actionT = 0; p.targetX = targets[0].x; p.targetId = targets[0].id; this.emit('windup', { x: p.x, y: p.y }); }
        } else {
          p.actionT += dt;
          if (p.action === 'windup' && p.actionT >= .45) { const target = this.zombies.find(z => z.id === p.targetId && z.hp > 0); p.targetX = target ? target.x : p.targetX; p.action = 'jump'; p.actionT = 0; this.emit('squash-jump',{x:p.x,y:p.y,row:p.row,targetX:p.targetX}); }
          if (p.action === 'jump' && p.actionT >= .6) {
            const outcome=this.strikeLane(p.targetX,p.row,85,PLANTS.squash.damage);
            p.hp=0;this.emit('smash',{x:p.targetX,y:p.y,row:p.row,...outcome});
          }
        }
      }
    }

    for (const b of this.bullets) {
      b.oldX = b.x; b.x += 350 * dt;
      const ridge = this.ridgeX(b.row), blocked = b.oldX < ridge && b.x >= ridge;
      const target = this.zombies.filter(z => z.hp > 0 && z.row === b.row && z.x + 28 >= b.oldX && z.x - 26 <= b.x && (b.oldX >= ridge || z.x < ridge)).sort((a,b) => a.x - b.x)[0];
      if (target) {
        const armorHit = this.hurt(target, b.damage ?? 20, true, false);
        const frozen = b.kind === 'ice' && target.hp > 0;
        if (frozen) target.frozenUntil = this.time + 4;
        this.emit('impact', { x:target.x, y:position(target.row,0).y-52, row:target.row, id:target.id, kind:b.kind, armor:armorHit, zombieType:target.type, damage:b.damage ?? 20 });
        if (frozen) this.emit('freeze', { x:target.x, y:position(target.row,0).y, row:target.row, id:target.id });
        b.dead = true;
      } else if (blocked) {
        this.emit('ridge-impact', { x:ridge, y:b.y });
        b.dead = true;
      }
    }
    this.bullets = this.bullets.filter(b => !b.dead && b.x < 1420);
    for (const shot of this.lobs) {
      shot.age += dt;
      if (shot.age < shot.duration) continue;
      const cfg = PLANTS[shot.type];
      let hits = 0;
      if (cfg.splash) hits = this.areaHit(shot.targetX,shot.row,cfg.splash,cfg.damage,cfg.slow);
      else {
        const targets = this.zombies.filter(z => z.row === shot.row && z.hp > 0 && Math.abs(z.x-shot.targetX) <= 56);
        const target = targets.find(z => z.id === shot.targetId)
          ?? targets.sort((a,b) => Math.abs(a.x-shot.targetX)-Math.abs(b.x-shot.targetX))[0];
        if (target) { this.hurt(target,cfg.damage); hits = 1; }
      }
      this.emit('splash', { x:shot.targetX, y:shot.targetY, row:shot.row, radius:cfg.splash ?? 26, kind:shot.type, hits, damage:cfg.damage });
    }
    this.lobs = this.lobs.filter(shot => shot.age < shot.duration);
    for (const roll of this.rollers) {
      const oldX = roll.x;
      roll.x += 465 * dt;
      for (const z of this.zombies) {
        if (z.hp <= 0 || z.row !== roll.row || roll.hit.has(z.id) || z.x < oldX - 26 || z.x > roll.x + 40) continue;
        this.hurt(z, PLANTS.roll.damage);
        this.emit('roll-impact', { x:z.x, y:position(z.row,0).y });
        roll.hit.add(z.id);
      }
    }
    this.rollers = this.rollers.filter(roll => roll.x < 1360);
    for (const z of this.zombies) {
      if (z.hp <= 0) continue;
      const frozen = z.frozenUntil > this.time;
      const water = this.terrain(z.row,Math.floor((z.x-BOARD.x)/BOARD.cw)) === 'water';
      const terrainRate = water ? (z.type === 'swimmer' ? 1.32 : .77) : 1;
      const walkRate = (frozen ? .5 : 1)*terrainRate, biteRate = frozen ? RANGE.frostBiteMultiplier : 1;
      if (z.vault) {
        const jump = z.vault;
        jump.progress = Math.min(1,jump.progress + dt*(frozen ? .5 : 1)/.48);
        z.x = jump.from + (jump.to-jump.from)*jump.progress;
        if (jump.progress === 1) { z.vault = null; z.state = 'walk'; }
        continue;
      }
      const blocker=this.plants.filter(p=>p.hp>0&&p.action!=='jump'&&touchingPlant(z,p)).sort((a,b)=>b.x-a.x)[0];
      const pot=this.pots.find(p=>p.hp>0&&touchingPlant(z,p));
      const p=pot&&(!blocker||pot.x>blocker.x)?pot:blocker;
      if(p){
        if (z.type === 'vaulter' && !frozen && !z.vaulted && p.type !== 'wall' && p.type !== 'pot') {
          z.vaulted = true;
          z.vault = { from:z.x, to:p.x-32, progress:0 };
          z.state = 'jump';
          continue;
        }
        if (p.type === 'mine' && !p.armed && !p.warned) {
          p.warned = true;
          this.mineWarningShown = true;
          this.emit('mine-unready', { row:p.row, x:p.x, y:p.y, remaining:Math.max(0,Math.ceil(RANGE.mineFuse-p.age)) });
        }
        const tutorialGrace = this.level.id === 2 && p.type !== 'wall' ? .8 : 1;
        z.state = 'bite'; z.bite += dt * biteRate * tutorialGrace; z.age += dt * (frozen ? .7 : 1);
        while (z.bite >= .5 && p.hp > 0) {
          z.bite-=.5;p.hp-=50;
          if(p.hitAt!==this.time)p.previousHitAt=p.hitAt;
          p.hitAt=this.time;
          if(p.type==='wall'&&p.hp>0&&p.hp<=PLANTS.wall.hp/4&&!p.lowWarned){
            p.lowWarned=true;this.emit('wall-low',{row:p.row,x:p.x,y:p.y});
          }
          if(p.hp<=0){
            if(p.type==='pot'){this.emit('pot-break',{x:p.x,y:p.y});break;}
            this.eatenByRow[z.row]=p.type;
            const detail={plantId:p.id,plantType:p.type,row:p.row,col:p.col,x:p.x,y:p.y};
            if(p.type==='mine'&&!p.armed)this.emit('mine-lost',{...detail,remaining:Math.max(0,Math.ceil(RANGE.mineFuse-p.age))});
            else this.emit('eaten',detail);
          }
        }
      } else { z.state = 'walk'; z.bite = 0; z.age += dt * walkRate; z.x -= z.speed * dt * walkRate; }
    }
    for (const dog of this.dogs) {
      if(!this.activeRows.includes(dog.row))continue;
      dog.t += dt;
      const line=BOARD.x+BOARD.cw*4;
      if(this.retreatWarnings[dog.row]!==this.wave&&this.zombies.some(z=>z.hp>0&&z.row===dog.row&&z.x<line&&z.x>BOARD.x+125)
        &&!this.plants.some(p=>p.hp>0&&p.row===dog.row&&p.x<line-BOARD.cw&&(PROJECTILES[p.type]||PLANTS[p.type].lobs))){
        this.retreatWarnings[dog.row]=this.wave;
        const first=Math.min(...this.zombies.filter(z=>z.hp>0&&z.row===dog.row).map(z=>z.x));
        this.emit('line-crossed',{row:dog.row,cell:this.defenseCell(dog.row,first,['shooter','cactus','frost','tandem','spinner','raft','lobber'])});
      }
      if (this.time-dog.warningAt > 12 && this.zombies.some(z => z.hp > 0 && z.row === dog.row && z.x < BOARD.x + 125)) {
        dog.warningAt = this.time; this.emit('danger', {row:dog.row,spent:dog.state==='spent'});
      }
      if (dog.state === 'ready' && this.zombies.some(z => z.hp > 0 && z.row === dog.row && z.x < BOARD.x - 12)) {
        dog.state = 'running'; dog.t = 0; this.emit('dog', { row: dog.row, x: dog.x, y: position(dog.row, 0).y });
      }
      if (dog.state === 'running') {
        dog.oldX = dog.x; dog.x += 920 * dt;
        for (const z of this.zombies) if (z.hp > 0 && z.row === dog.row && z.x <= dog.x + 115 && z.x >= dog.oldX + 5) {
          this.hurt(z, 99999);
          if(dog.impactAt===undefined){
            dog.impactAt=this.time;
            this.emit('dog-impact',{row:dog.row,x:z.x,y:position(dog.row,0).y});
          }
        }
        if (dog.x > 1480) dog.state = 'spent';
      }
    }
    this.zombies = this.zombies.filter(z => z.hp > 0); this.plants = this.plants.filter(p => p.hp > 0);
    if(this.pots.length)this.pots=this.pots.filter(p=>p.hp>0);
    this.corpses = this.corpses.filter(z => this.time - z.diedAt < .85);
    const breach = this.zombies.find(z => z.x < BOARD.x - 85);
    if (breach) {
      const {row,type,armor}=breach;
      this.lastBreachRow=row;
      const shelter=this.defenseCell(row,position(row,3).x,['shooter','cactus','frost','tandem','spinner','raft','lobber','wall']);
      const nearRows=new Set(this.zombies.filter(z=>z.x<BOARD.x+BOARD.cw*4).map(z=>z.row)).size;
      const cooling=['squash','wall','chomp','magnet'].filter(card=>this.allowedPlants.includes(card)&&this.cooldowns[card]>=1)
        .map(card=>({card,seconds:Math.ceil(this.cooldowns[card])}));
      this.lastBreach={row,type,armor,plants:this.plants.filter(p=>p.row===row).map(p=>p.type),
        lastEaten:this.eatenByRow[row],shelter,nearRows,cooling,dogSpent:this.dogs[row].state==='spent'};
      this.status='lost';this.finishedAt=this.time;this.emit('lost',{row});
    }
    else if (this.eventIndex >= this.schedule.length && !this.zombies.length) { this.status = 'won'; this.finishedAt=this.time; this.emit('won'); }
  }
  defeatContext() {
    const b=this.lastBreach;
    if(!b)return '';
    const facts=[];
    if(b.dogSpent)facts.push('该行奶狗已出动');
    if(b.nearRows>1)facts.push(`${b.nearRows} 路敌人已过中线`);
    if(b.cooling?.length)facts.push(b.cooling.map(({card,seconds})=>`${PLANTS[card].name}还需 ${seconds} 秒`).join('、'));
    if(b.shelter)facts.push(`下次可提前在第 ${b.row+1} 行第 ${b.shelter.col+1} 列补${PLANTS[b.shelter.type].name}`);
    return facts.join(' · ');
  }
  defeatAdvice() {
    const b=this.lastBreach;if(!b)return '留意行边的强攻标记，提前在那一行安排阻挡和爆发植物。';
    const enemy=ZOMBIES[b.type]?.name||'僵尸',prefix=`第${b.row+1}行被${enemy}突破。`;
    const {missed,collected,shortages}=this.sunStats;
    if(missed>=75&&missed>=collected/2&&(shortages>0||this.sun<100))return prefix+`本局有 ${missed} 阳光消失，记得及时收集，或在设置里开启自动收集。`;
    if(b.armor>0&&!this.allowedPlants.some(type=>['mine','squash','chomp','magnet','comet','pearls'].includes(type)))return prefix+'阵容缺少爆发或卸甲植物，备战时选一张奶包、奶瓜或奶磁。';
    if(b.lastEaten==='wall')return prefix+'奶蛋已被吃掉，下次趁它阻挡时补射手或用奶瓜清场。';
    if(b.type==='vaulter'&&!b.plants.includes('wall'))return prefix+'用奶冻减速阻止起跳，或在前排放奶蛋挡住它。';
    if(b.type==='swimmer')return prefix+'用奶帆封住深水，或在石台用奶冻减速。';
    if(!b.plants.some(type=>PROJECTILES[type]||PLANTS[type].lobs))return prefix+'失守行缺少能向来客方向射击的植物。';
    if(!b.plants.includes('wall'))return prefix+'该行没有奶蛋阻挡，下次预留50阳光补防线。';
    return prefix+(b.armor>0?'护甲还没打穿，试试提前埋奶包，或用奶瓜处理。':'僵尸已越过前排，及时在它前方补阻挡并增加射手。');
  }
}
