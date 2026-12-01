import { World, LEVELS, CAMPAIGN, BOARD, PLANTS, FLOWER_POT, MAX_SEED_SLOTS } from '../dist/js/core.mjs';

// Simulates legal player actions only: real income, normal prices and cooldowns.
// It is a planning check, not a substitute for human playtesting.
export function playLegally(level, seed, loadout = CAMPAIGN[level].defaults, {pickupEvery=6, decisionEvery=6}={}) {
  const w = new World({level,seed});
  if(loadout){
    if(!loadout.length||loadout.length>MAX_SEED_SLOTS||new Set(loadout).size!==loadout.length||loadout.some(type=>!w.allowedPlants.includes(type))){
      throw new Error(`Illegal loadout for level ${level}`);
    }
    w.allowedPlants = loadout;
  }
  function plant(type,row,col){
    if(w.level.map==='roof'&&!w.getPot(row,col)&&w.allowedPlants.includes(type)&&w.cooldowns[type]===0
       &&w.sun>=PLANTS[type].cost+FLOWER_POT.cost){
      return w.plant('pot',row,col).ok;
    }
    return w.plant(type,row,col).ok;
  }
  const rows=w.activeRows;
  const map=w.level.map;

  for(let tick=0;tick<420*30&&w.status==='playing';tick++){
    w.update(1/30);w.drainEvents();
    if(tick%pickupEvery===0)w.collectSuns();
    if(tick%decisionEvery)continue;
    let acted=false;
    const threats=w.zombies.filter(z=>w.visible(z.row,z.x)).sort((a,b)=>a.x-b.x);

    if(map){
      const attackers=map==='night'?['tandem','cactus','shooter']:map==='pool'?['raft','lobber','tandem','shooter']:['lobber','raft','dew','spinner','cactus'];
      for(const z of threats){
        const col=Math.max(0,Math.min(8,Math.floor((z.x-BOARD.x-64)/BOARD.cw-.5)));
        if(z.type==='bucket'&&z.armor&&z.x<920&&plant('magnet',z.row,col)){acted=true;break;}
        if(z.x<(map==='night'?700:800)){
          const supported=w.plants.some(p=>p.row===z.row&&p.x+38<z.x&&attackers.includes(p.type));
          if(plant('chomp',z.row,col)||plant('pearls',z.row,col)||plant('squash',z.row,col)
              || (supported&&plant('wall',z.row,col))){acted=true;break;}
        }
        if(map!=='night'&&z.x<1000&&!w.plants.some(p=>p.row===z.row&&attackers.includes(p.type))){
          for(const c of [3,2,4,5])if(!acted)acted=attackers.some(type=>plant(type,z.row,c));
          if(acted)break;
        }
      }
      if(map==='fog'&&!acted){
        for(const [r,c] of (w.time<80?[[1,5],[3,5]]:[[1,5],[3,5],[1,7],[3,7]]))if(!acted)acted=plant('moonlamp',r,c);
      }
      const income=map==='night'&&w.allowedPlants.includes('moonlamp')?'moonlamp':'sunflower';
      if(!acted&&w.plants.filter(p=>p.type===income).length<(map==='night'?9:8)){
        for(const c of [0,1])for(const r of rows)if(!acted)acted=plant(income,r,c);
      }
      if(!acted&&w.time>95&&w.plants.filter(p=>p.type==='comet').length<2){
        for(const r of [2,1,3])if(!acted)acted=plant('comet',r,4)||plant('comet',r,6);
      }
      const needed=[...new Set([...threats.map(z=>z.row),...rows])];
      for(const c of [2,3,4,5,6])for(const r of needed){
        if(acted)break;
        acted=attackers.some(type=>(map!=='roof'||!['spinner','cactus'].includes(type)||BOARD.x+(c+.5)*BOARD.cw>=w.ridgeX(r))&&plant(type,r,c));
      }
      continue;
    }

    for(const z of threats){
      const colAhead=Math.max(0,Math.min(8,Math.floor((z.x-BOARD.x-70)/BOARD.cw)));
      if(level>=4&&z.x<700){
        if(plant('chomp',z.row,colAhead)||plant('roll',z.row,colAhead)){acted=true;break;}
      }
      if(level>=4&&z.armor>100&&z.x<1030){
        if(z.type==='bucket'&&plant('magnet',z.row,colAhead)){acted=true;break;}
        if(plant('chomp',z.row,colAhead)){acted=true;break;}
      }
      if(level===5&&z.x<1060&&(z.armor>100||threats.some(other=>other!==z&&other.row===z.row))){
        if(plant('roll',z.row,colAhead)){acted=true;break;}
      }
      const shots=w.plants.filter(p=>p.type==='shooter'&&p.row===z.row).length;
      if(!shots){acted=plant('shooter',z.row,2);if(acted)break;}
      if(z.x<850&&z.x>790&&!w.getPlant(z.row,5)){acted=plant('wall',z.row,5);if(acted)break;}
      if(z.x<900&&(z.armor>100||z.x<600)){acted=plant('squash',z.row,Math.max(3,Math.min(8,Math.floor((z.x-200)/112)-1)));if(acted)break;}
      if(shots<2&&z.armor>0){acted=plant('frost',z.row,3)||plant('shooter',z.row,3);if(acted)break;}
    }
    if(acted)continue;

    const sunCount=w.plants.filter(p=>p.type==='sunflower').length;
    if(sunCount<(level===1?4:9)){
      for(let c=0;c<2&&!acted;c++)for(const r of rows){if(!acted&&!w.getPlant(r,c))acted=plant('sunflower',r,c);}
    }
    if(acted)continue;
    // Level one has one lane; filling the back of that lane is legal and is what
    // makes the 70-80 second teaching target reachable without another enemy.
    const lastShooterColumn=level===1?9:5;
    for(let c=2;c<lastShooterColumn&&!acted;c++)for(const r of rows){if(!acted&&!w.getPlant(r,c))acted=plant('shooter',r,c);}
  }
  return {level,seed,status:w.status,time:Math.round(w.time),kills:w.kills,sun:w.sun,spent:w.spent,dogs:w.dogs.filter(d=>w.activeRows.includes(d.row)&&d.state==='ready').length};
}
if(process.argv[1]?.endsWith('balance.mjs')){
  const results=[];for(const {id:level} of LEVELS)for(const seed of [17,123,9281])results.push(playLegally(level,seed));
  console.table(results);if(results.some(r=>r.status!=='won'))process.exitCode=1;
}
