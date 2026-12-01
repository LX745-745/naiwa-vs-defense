const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
const release = (elapsed, duration) => (1 - clamp(elapsed / duration)) ** 2;

// Each character has its own pace and range of motion. Values are in sprite
// units before the world transform, with the feet as the origin.
const idle = {
  sunflower: { pace:2.5, sway:8, breath:3, tips:8 },
  shooter:   { pace:3.8, sway:4, breath:4, tips:7 },
  frost:     { pace:2.1, sway:3, breath:4, tips:2 },
  cactus:    { pace:3.1, sway:8, breath:3, tips:4 },
  tandem:    { pace:3.6, sway:3, breath:4, tips:5 },
  spinner:   { pace:3.9, sway:4, breath:3, tips:5 },
  chomp:     { pace:2.2, sway:9, breath:4, tips:2 },
  lobber:    { pace:3.2, sway:4, breath:3, tips:7 },
  comet:     { pace:2.7, sway:4, breath:3, tips:7 },
  dew:       { pace:2.8, sway:4, breath:3, tips:8 },
  raft:      { pace:3.1, sway:4, breath:2, tips:7 },
  magnet:    { pace:2.5, sway:4, breath:3, tips:6 },
  moonlamp:  { pace:2.6, sway:4, breath:3, tips:7 },
  wall:      { pace:2.1, sway:2, breath:3.5, tips:1 },
  mine:      { pace:2.9, sway:1, breath:1, tips:1 },
  squash:    { pace:3.4, sway:4, breath:4, tips:4 },
  pearls:    { pace:5.3, sway:3, breath:4, tips:2 },
  roll:      { pace:4.6, sway:7, breath:4, tips:2 },
};
const ranged = {
  shooter: { reach:13, squash:9, followThrough:8, duration:.39 },
  frost:   { reach:9, squash:6, followThrough:4, duration:.32 },
  cactus:  { reach:7, squash:-9, followThrough:7, duration:.32 },
  tandem:  { reach:9, squash:6, followThrough:4, duration:.28 },
  spinner: { reach:8, squash:5, followThrough:6, duration:.27 },
};
const thrown = {
  lobber: { reach:18, flick:19, duration:.56 },
  comet:  { reach:13, flick:21, duration:.74 },
  dew:    { reach:16, flick:14, duration:.58 },
  raft:   { reach:14, flick:15, duration:.49 },
};

export function plantPose(p, time, afloat = false, idleOnly = false, offset = 0) {
  const { pace, sway, breath, tips } = idle[p.type];
  const age = p.age + offset, phase = age * pace + p.id * 2.39996;
  const breathing = Math.sin(phase * 1.51 + 1);
  const pose = {
    bend:sway * Math.sin(phase),
    lift:breath * breathing,
    tip:tips * Math.sin(phase * 1.22 - 1.1),
    width:1 - breathing * breath * .009,
    head:0, jaw:0, base:0,
  };
  const arrival = release(age, .29);
  pose.lift -= arrival * 7;
  pose.width += arrival * .09;
  if (afloat) pose.base = Math.sin(phase * .85) * 2.6;
  if (idleOnly) {
    if(p.type!=='wall'){
      const hit=release(time-(p.hitAt??-Infinity),.18);
      pose.bend-=hit*4;
      pose.lift-=hit*3;
    }
    const shotAge = time - (p.shotAt ?? -Infinity);
    if(p.type==='spinner'){
      const remaining=p.nextShot-time;
      const swing=ease((shotAge-.35)/.18)*(remaining>0?ease((remaining-.18)/.16):1);
      const angle=(p.rotorAngle??0)+Math.sin(phase)*.12;
      pose.rotor=Math.atan2(Math.sin(angle),Math.cos(angle))*swing;
    }
    if(p.type==='chomp'&&time<p.nextShot){
      const chew=ease((shotAge-.67)/.14)*(.35+.65*Math.sin(shotAge*10)**2);
      pose.jaw-=chew*6;
      pose.head+=chew*3;
    }
    return pose;
  }
  const hit = release(time - (p.hitAt ?? -Infinity), .21);
  pose.bend -= hit * (p.type === 'wall' ? 10 : 7);
  pose.lift -= hit * 6;

  const sinceShot = time - (p.shotAt ?? time - 99);
  const shot = ranged[p.type];
  const lob = thrown[p.type];
  if (shot) {
    if (p.windupAt != null) {
      const charge = ease((time - p.windupAt) / .12);
      pose.bend -= charge * 13;
      pose.lift -= charge * 9;
      pose.tip -= charge * 7;
      pose.width += charge * .07;
    }
    const recoil = release(sinceShot, shot.duration);
    pose.head += recoil * shot.reach;
    pose.bend -= recoil * shot.followThrough;
    pose.lift -= recoil * shot.squash;
    pose.tip += recoil * shot.followThrough * 2;
    pose.width += recoil * .06;
    if (p.type === 'spinner') {
      const spin = p.spin ?? 0;
      pose.rotor = (p.rotorAngle ?? 0) + Math.sin(phase) * .12;
      pose.bend += Math.sin(p.age * 15) * spin * 1.5;
    }
  } else if (lob) {
    const swing = release(sinceShot, lob.duration);
    const followThrough = Math.sin(clamp(sinceShot / lob.duration) * Math.PI * 2) * swing;
    pose.bend += (swing * .66 + followThrough) * lob.reach;
    pose.tip += (swing + followThrough) * lob.flick;
    pose.lift += swing * 6 - followThrough * 6;
    pose.width -= swing * .045;
    if (afloat) pose.base = Math.sin(phase * .85) * 2.6 - 3 * swing;
  } else if (p.type === 'chomp' && time < p.nextShot) {
    const lunge = release(sinceShot, .39);
    const chewing = (.45 + .55 * Math.sin(sinceShot * 13) ** 2) * (1 - lunge);
    pose.bend += lunge * 23 + chewing * 3;
    pose.head += lunge * 8 + chewing * 3;
    pose.jaw += lunge * 7 - chewing * 6;
    pose.width += lunge * .13 + chewing * .025;
  } else if (p.type === 'sunflower' || p.type === 'moonlamp') {
    const gather = 1 - ease((p.nextSun - p.age) / .65);
    const bloom = release(time - (p.producedAt ?? -Infinity), .72);
    pose.lift += bloom * 10 - gather * 6;
    pose.tip += bloom * 9 - gather * 5;
    pose.width += bloom * .08;
  } else if (p.type === 'magnet') {
    const pull = release(sinceShot, .63);
    pose.bend += pull * 13;
    pose.tip += Math.cos(sinceShot * 27) * pull * 12;
    pose.lift += pull * 9;
  } else if (p.type === 'pearls') {
    const charge = ((p.age % .8) / .8) ** 3;
    pose.lift += charge * 9;
    pose.width += charge * .14;
    pose.bend += Math.sin(p.age * 42) * charge * 4;
  } else if (p.type === 'mine' && p.armed) {
    pose.lift += release(time - p.armedAt, .45) * 7;
  } else if (p.type === 'squash') {
    if (p.action === 'windup') {
      const crouch = ease(p.actionT / .45);
      pose.lift -= 19 * crouch;
      pose.width += .17 * crouch;
      pose.bend -= 10 * crouch;
    }
    if (p.action === 'jump') {
      const flight = clamp(p.actionT / .6);
      const spring = release(p.actionT, .09);
      const stretch = Math.sin(flight * Math.PI);
      pose.lift += 10 * stretch - 19 * spring;
      pose.width += .17 * spring - .08 * stretch;
      pose.bend += 12 * stretch - 10 * spring + 6 * ease((flight - .7) / .3);
    }
  }
  return pose;
}

const joints = [0, .19, .36, .53, .69, .83, 1];
const spinnerLayers = new WeakMap();
const rotorCenter = { x:.782, y:.288 };

function spinnerParts(sprite) {
  if (spinnerLayers.has(sprite)) return spinnerLayers.get(sprite);
  const [, , width, height] = sprite.rect;
  const layer = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext('2d');
  };
  // Trace the flower's contact with the body and leave the rest of the
  // transparent margin inside the mask. Both layers use the confirmed art.
  const flowerMask = new Path2D('M .65 -.01 H 1.01 V .62 H .74 V .53 C .716 .46 .729 .40 .745 .353 L .715 .337 C .67 .369 .632 .387 .607 .366 C .585 .345 .587 .28 .601 .228 L .628 .173 Z');
  const body = layer(), flower = layer();
  body.drawImage(sprite.image, ...sprite.rect, 0, 0, width, height);
  body.globalCompositeOperation = 'destination-out';
  body.scale(width, height);
  body.fill(flowerMask);
  flower.scale(width, height);
  flower.clip(flowerMask);
  flower.drawImage(sprite.image, ...sprite.rect, 0, 0, 1, 1);
  const parts = { body:body.canvas, flower:flower.canvas };
  spinnerLayers.set(sprite, parts);
  return parts;
}

function offsetAt(pose, height) {
  const face = Math.sin(Math.PI * height ** 2) ** 2;
  return {
    x:pose.bend * height ** 1.45 + pose.tip * height ** 4 + pose.head * face,
    y:pose.base - pose.lift * height + pose.jaw * face,
  };
}

// Share the same band boundaries for the sprite and any attached marks.
export function plantAnchor(pose, x, y, spriteHeight) {
  if (!pose) return { x, y };
  const height = clamp(-y / spriteHeight);
  const upper = joints.findIndex(joint => joint >= height);
  const low = joints[Math.max(0, upper - 1)];
  const high = joints[upper];
  const a = offsetAt(pose, low), b = offsetAt(pose, high);
  const mix = high === low ? 0 : (height - low) / (high - low);
  return {
    x:x * pose.width + a.x + (b.x - a.x) * mix,
    y:y + a.y + (b.y - a.y) * mix,
  };
}

export function drawPlantMesh(ctx, sprite, width, height, pose, registration=null) {
  const [x, y, sw, sh] = sprite.rect;
  const baseline=registration?.baseline??1, reference=registration?.reference??1;
  const bands=registration?[(baseline-1)/reference,...joints,baseline/reference]:joints;
  let image = sprite.image;
  if (pose.rotor != null) {
    const parts = spinnerParts(sprite);
    const cx = width * (rotorCenter.x - .5), cy = height * (rotorCenter.y - 1);
    const joint = plantAnchor(pose, cx, cy, height);
    ctx.save();
    ctx.translate(joint.x, joint.y);
    ctx.rotate(pose.rotor);
    ctx.drawImage(parts.flower, -width * rotorCenter.x, -height * rotorCenter.y, width, height);
    ctx.restore();
    image = parts.body;
  }
  // Draw bottom to top. A tiny source overlap prevents subpixel gaps; the
  // affine transform keeps the same anchor across both sides of each joint.
  let bottom = offsetAt(pose, 0);
  for (let i=1; i<bands.length; i++) {
    const low = bands[i-1], high = bands[i];
    const top = offsetAt(pose, clamp(high));
    const span = (high-low)*reference, band = span*height;
    const shear = (bottom.x - top.x) / band;
    const scale = 1 + (bottom.y - top.y) / band;
    const overlap = i === 1 ? 0 : Math.min(.9/height,span);
    ctx.save();
    ctx.transform(pose.width, 0, shear, scale, top.x, -height * reference * high + top.y);
    ctx.drawImage(image, x, y + sh * (baseline-high*reference), sw, sh * (span+overlap),
      -width / 2, 0, width, band + height * overlap);
    ctx.restore();
    bottom = top;
  }
}
