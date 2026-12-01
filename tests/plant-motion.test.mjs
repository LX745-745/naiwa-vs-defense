import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANTS, World } from '../dist/js/core.mjs';
import { drawPlantMesh, plantAnchor, plantPose } from '../dist/js/plant-motion.mjs';

test('every plant moves in idle while land plants stay at their planting anchor', () => {
  for (const type of Object.keys(PLANTS)) {
    const first = plantPose({ id:3, age:2, type, shotAt:-10, nextShot:0, nextSun:12 }, 2);
    const later = plantPose({ id:3, age:2.37, type, shotAt:-10, nextShot:0, nextSun:12 }, 2.37);
    const firstHead = plantAnchor(first, 0, -90, 100);
    const laterHead = plantAnchor(later, 0, -90, 100);
    assert.ok(Number.isFinite(firstHead.x) && Number.isFinite(laterHead.y), type);
    assert.notDeepEqual(firstHead, laterHead, type);
    assert.deepEqual(plantAnchor(first, 0, 0, 100), { x:0, y:0 }, type);
  }
  const raft = plantPose({ id:3, age:2, type:'raft' }, 2, true);
  assert.notEqual(plantAnchor(raft, 0, 0, 100).y, 0);
});

test('the sprite bands meet at the same joints as their attached marks', () => {
  const pose = plantPose({ id:1, age:2, type:'chomp', shotAt:2, nextShot:14 }, 2);
  const bands = [];
  const ctx = {
    save() {}, restore() {},
    transform(...matrix) { this.matrix = matrix; },
    drawImage(image, sourceX, sourceY, sourceW, sourceH, x, y, width, height) {
      bands.push({ matrix:this.matrix, sourceY, x });
    },
  };
  drawPlantMesh(ctx, { image:{}, rect:[0, 0, 100, 100] }, 85, 100, pose);
  for (const { matrix:[sx, , , , dx, dy], sourceY, x } of bands) {
    const anchor = plantAnchor(pose, x, sourceY - 100, 100);
    assert.ok(Math.abs(dx + x * sx - anchor.x) < 1e-9);
    assert.ok(Math.abs(dy - anchor.y) < 1e-9);
  }
});

test('production pose comes from the real drop and survives a checkpoint', () => {
  for (const type of ['sunflower', 'moonlamp']) {
    const world = new World({ level:6, adventure:false });
    const { plant } = world.plant(type, 2, 1);
    plant.nextSun = .1;
    world.update(.11);
    assert.equal(plant.producedAt, world.time);
    assert.ok(world.drainEvents().some(event => event.type === 'produce'));
    const pose = plantPose(plant, world.time);
    assert.equal(pose.lift - plantPose({ ...plant, producedAt:undefined }, world.time).lift, 10);
    const restored = new World();
    assert.ok(restored.restoreCheckpoint(world.snapshot()));
    const beforePause = restored.getPlant(2, 1);
    restored.pause();
    restored.update(1);
    assert.deepEqual(plantPose(beforePause, restored.time), pose);
  }
});

test('the spinner builds up rotor motion only when tracking an enemy and slows afterward', () => {
  const world = new World({ level:8, adventure:false });
  assert.ok(world.plant('pot',2,6).ok);
  const { plant } = world.plant('spinner', 2, 6);
  world.update(.1);
  assert.equal(plant.rotorAngle, 0);
  const zombie = world.spawn('bucket', 2, plant.x + 100);
  world.update(.1);
  const first = plant.rotorAngle;
  world.update(.1);
  const second = plant.rotorAngle - first;
  assert.ok(second > first && first > 0);
  zombie.x = plant.x - 60;
  world.update(.1);
  assert.equal(plant.rotorAngle, first + second);
});
