import { SX, SY, plantRowOffset } from './scene.mjs?v=0.9.16';

const tiles = { fire:[0,0], dust:[0,1], berry:[1,1] };
const strips = { fire:0, dust:1, berry:2 };
const sequences = {
  explode:{ art:'fire', width:245, life:.88 },
  smash:  { art:'dust', width:233, life:.60 },
  pearls: { art:'berry', width:274, life:.58 },
  comet:  { art:'fire', width:204, life:.63 },
};
let motion;

async function loadImage(file) {
  const image = new Image();
  image.src = new URL(`../assets/${file}`,import.meta.url).href;
  await image.decode();
  return image;
}

export function loadBurstArt() {
  return loadImage('bursts-v1.webp');
}

export function loadBurstMotion() {
  motion ??= loadImage('bursts-motion-v1.webp').catch(error=>{
    motion=undefined;
    throw error;
  });
  return motion;
}

export function burstEffects(event, reduced) {
  const kind = event.type === 'splash' ? event.kind : event.type;
  const sequence = sequences[kind];
  if (!sequence) return [];
  return [{
    ...sequence,
    x:event.x,
    y:event.y + 38 + plantRowOffset(event.row) / SY,
    age:0,
    life:reduced ? .32 : sequence.life,
    width:sequence.width * (kind === 'pearls' && event.pulse === 1 ? .83 : 1),
    flip:kind === 'pearls' && event.pulse === 2,
    still:reduced,
  }];
}

export function drawBurst(ctx, image, effect, animated) {
  const phase = effect.age / effect.life;
  const width = effect.width, height = width * SX / SY;
  ctx.save();
  ctx.translate(effect.x,effect.y);
  if (effect.flip) ctx.scale(-1,1);
  if (animated&&!effect.still) {
    const index = Math.min(8,Math.floor(phase*9));
    const tile = animated.naturalWidth / 3;
    const col = index % 3, row = strips[effect.art] * 3 + Math.floor(index / 3);
    ctx.globalAlpha = Math.min(1,(1-phase)/.17);
    ctx.drawImage(animated,col*tile,row*tile,tile,tile,-width/2,-height*161/224,width,height);
  } else if (image) {
    const [col,row] = tiles[effect.art];
    const tile = image.naturalWidth / 2;
    ctx.globalAlpha = .67 * Math.min(1,(1-phase)/.32);
    ctx.drawImage(image,col*tile,row*tile,tile,tile,-width/2,-height*.88,width,height);
  }
  ctx.restore();
}
