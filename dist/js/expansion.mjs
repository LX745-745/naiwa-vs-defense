export const NIGHT_DEW=Object.freeze({value:20, interval:9, variance:2.75});
export const MOONLAMP_SUN = Object.freeze({ first:8, night:18, other:27, value:25 });

export const EXPANSION_PLANTS = {
  moonlamp: { name:'月酪灯', cost:50, hp:320, cooldown:7.5, short:'产光照雾', badge:'灯', damage:0, radius:196, unlock:5, role:`夜晚每${MOONLAMP_SUN.night}秒产${MOONLAMP_SUN.value}阳光，其余地图每${MOONLAMP_SUN.other}秒，并能照亮周围的迷雾`, use:'夜晚可放后排收集阳光。面对迷雾，把灯种到中线，照出本行和相邻行的敌人。' },
  tandem: { name:'奶豆接力', cost:150, hp:320, cooldown:7.5, short:'双段点射', badge:'双', damage:22, attackInterval:2.05, reach:8.5, unlock:5, role:'两颗奶豆间隔0.22秒射出，每颗造成22伤害', use:'持续火力适合放在奶蛋后，第二颗可以接力打到队列下一只敌人。' },
  raft: { name:'奶帆投手', cost:125, hp:420, cooldown:7.5, short:'水陆抛射', badge:'帆', damage:46, attackInterval:2.35, reach:6.5, lobs:true, amphibious:true, unlock:6, role:'可直接种进深水，每次抛射造成46伤害', use:'种在深水格填补火力缺口，抛射也能越过屋顶的高瓦脊。' },
  lobber: { name:'奶瓢投罐', cost:175, hp:340, cooldown:9, short:'近点溅射', badge:'抛', damage:68, attackInterval:2.75, reach:7.5, lobs:true, splash:66, unlock:6, role:'奶罐砸向同行前排，对挤在一起的僵尸造成68溅射伤害', use:'躲在瓦脊后面安全投罐，搭配奶蛋让敌人聚到一起。' },
  spinner: { name:'奶罐转轮', cost:250, hp:370, cooldown:12, short:'升速连射', badge:'转', damage:18, attackInterval:.58, reach:8.5, unlock:7, role:'同一行持续有目标时逐渐升速，最快每0.58秒发射18伤害', use:'用阻挡植物保护它；目标断档后转轮会逐渐降速。' },
  comet: { name:'奶星火台', cost:350, hp:450, cooldown:25, short:'跨行重击', badge:'星', damage:470, attackInterval:23, reach:8, lobs:true, splash:152, rowReach:1, unlock:7, role:'种下需充能9秒，优先轰击本行或相邻行的敌群，溅射470伤害', use:'放在中间三行以扩大覆盖。落点在发射时锁定，两次发射间隔23秒。' },
  pearls: { name:'双莓奶泡', cost:175, hp:360, cooldown:28, short:'延时双爆', badge:'泡', damage:410, radius:145, unlock:8, role:'种下0.8秒后爆一次，1.6秒后再爆一次，每次410伤害', use:'落地放在敌群中央，覆盖旁边行。两次爆炸后耗尽。' },
  dew: { name:'凝露奶盏', cost:150, hp:340, cooldown:9, short:'跨行黏露', badge:'露', damage:32, attackInterval:3.45, reach:6.5, lobs:true, splash:123, rowReach:1, slow:2.4, unlock:8, role:'向本行或相邻行抛洒32伤害的黏露，减速2.4秒', use:'放在压力最大的两行之间，配合奶星火台或奶罐转轮输出。' },
};

export const EXPANSION_LEVELS = [
  { id:6, map:'night', name:'夜晚 · 月井暖灯', description:'夜露稀少，靠月酪灯维持后排供给。', hint:`夜里约每${NIGHT_DEW.interval}–${Math.round(NIGHT_DEW.interval+NIGHT_DEW.variance)}秒落下一份${NIGHT_DEW.value}阳光的夜露。优先布防有来客预告的行。`, sun:600, gap:22, color:'#adb0e7' },
  { id:7, map:'pool', name:'水池 · 浮岛试航', description:'交错深水与石台，提防泳圈僵尸。', hint:'泳圈僵尸在深水中加速。深水用奶帆投手，石台可用奶冻减速或奶蛋拦截。', sun:600, gap:24, color:'#81dab9', special:'swimmer' },
  { id:8, map:'roof', name:'屋顶 · 斜瓦高台', description:'先摆花盆再种植。抛射可越过瓦脊。', hint:'前三列已有花盆。扩建需先摆花盆（25 阳光），再种植物。抛射可越过瓦脊，奶蛋能挡住跳瓦。', sun:750, gap:26, color:'#f1bb8c', special:'vaulter' },
  { id:9, map:'fog', name:'迷雾 · 风谷奶雾', description:'雾带随风移动，用月酪灯恢复瞄准。', hint:'雾带约每8秒变化。月酪灯照出敌人，留意雾边的跳瓦僵尸。', sun:825, gap:26, color:'#b5d7d0', special:'vaulter' },
].map(level => ({
  ...level, waves:9, types:['normal','cone','bucket',...(level.special ? [level.special] : [])],
}));

const wavesByMap = {
  night:['1 3','0 2 4','1c 2 3','0c 0 4c','2b 3 4c','0c 1c 2 3b','1b 1 2c 4b','0b 0c 1c 2 3b 3 4c','0b 1b 2c 3b 4b 2b 0c 4c'],
  pool:['1 3','2 0 4','1s 1 3c','0c 2s 3 3','1b 2c 4c','1s 3s 2b 2s','0c 1s 3b 4b','0 1b 1s 2c 3b 3s 4c','1s 0b 4b 2s 1b 3b 2b 3s 4b 1s 3s 0c'],
  roof:['0 2','1 3 4','0c 1v 3','1c 1v 2c 4','0b 3c 4v','0 2b 2v 3','1b 1v 3c 4b 1v 0c','0v 1b 2b 2v 3b 4c 4','4v 0b 1b 2v 3b 4b 0v 2b 3v 1v 4v 2v 4b'],
  fog:['1 2 3','0c 4c','0 1c 2c 4','1 2c 2 3c','0b 1v 2 4c','1c 2c 3b 3v 4','0c 0 1b 2c 3v 4b','1v 3v 1b 3b 0b 1v 3v 4b','0v 4v 1b 2b 3b 0b 4b 2v 1c 3v 2b 2v'],
};

const enemyByToken = { b:'bucket', c:'cone', s:'swimmer', v:'vaulter' };

export function expansionSchedule(level, rng) {
  return wavesByMap[level.map].flatMap((line, index) => {
    const tokens = line.split(' '), release = Array(5).fill(-Infinity);
    return tokens.map((token, i) => {
      const row = Number(token[0]);
      const t = Math.max(13 + index * level.gap + i * 1.7, release[row] + 5);
      release[row] = t;
      return { t, row, wave:index+1, type:enemyByToken[token[1]] ?? 'normal', offset:rng()*16, pressureRow:index ? Number(tokens[0][0]) : null };
    }).sort((a,b) => a.t-b.t);
  });
}

const poolCells = ['.........','..~~o~~~.','...~~~o~.','.~o~~~...','.........'];
const roofRidges = [4,5,4,3,4];

export function terrainAt(map, row, col) {
  if (map !== 'pool') return 'land';
  const cell = poolCells[row]?.[col];
  return cell === '~' ? 'water' : cell === 'o' ? 'island' : 'land';
}

export const ridgeColumn = row => roofRidges[row];

export const FOG_INTERVAL=8;
export function fogColumn(time) {
  const positions = [7,6,5,6];
  return positions[Math.floor(time/FOG_INTERVAL) % positions.length];
}
