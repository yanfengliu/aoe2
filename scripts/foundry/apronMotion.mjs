import { bannerBone, bannerWave } from './silkBanner.mjs';
import { habitBones, swingHabit, wearsHabit } from './habitMotion.mjs';
import { hasMantle, mantleBones, swingMantle } from './cloak.mjs';
import { Bone, Vector3 } from 'three';

// Sample cloth with the same skeleton as the body. The apron follows the
// leading knee and the long back of the dress follows the trailing heel.
// The runtime interpolates these joints with the rest of the pose.
export function tailorBones(id, source) {
  if (id === 'samurai') return bannerBone(source);
  if (id === 'friar' || id === 'monk') return habitBones(id, source);
  if (id === 'longbow' || id === 'champion') return mantleBones(source);
  if (id !== 'villager' && id !== 'matron' && id !== 'warrior') return source;
  const hips = source.find((b) => b.name === 'Hips');
  const pivot = new Bone();
  pivot.name = 'Apron';
  pivot.position.copy(hips.worldToLocal(id === 'matron' ? new Vector3(0, 0.898, 0.163) : new Vector3(0, 0.988, 0.147)));
  hips.add(pivot);
  pivot.updateMatrixWorld(true);
  if (id !== 'matron') return [...source, pivot];
  const train = new Bone();
  train.name = 'Train';
  train.position.copy(hips.worldToLocal(new Vector3(0, 0.75, -0.146)));
  hips.add(train);
  train.updateMatrixWorld(true);
  return [...source, train, pivot];
}
export function drape(bones, t, walking) {
  const panel = bones.at(-1);
  if (panel.name === 'Sashimono') return bannerWave(panel, t, walking);
  if (wearsHabit(panel)) return swingHabit(bones, t, walking);
  if (hasMantle(panel)) return swingMantle(bones, t, walking);
  if (panel.name !== 'Apron') return;
  const train = bones.at(-2).name === 'Train' ? bones.at(-2) : undefined;
  const hinge = panel.getWorldPosition(new Vector3());
  const knees = ['Left', 'Right'].map((side) =>
    bones.find((b) => b.name === side + 'Leg').getWorldPosition(new Vector3()),
  );
  const thrust = knees.map((k) => Math.atan2(k.z - hinge.z + 0.155, hinge.y - k.y));
  const step = Math.max(0, ...thrust);
  const side = thrust[1] - thrust[0];
  panel.rotation.set(
    -0.041 - step * (train ? 0.57 : 0.753) - (walking ? 0.019 * Math.sin(t * Math.PI * 4 - 0.4) : 0),
    side * 0.253,
    side * 0.024,
  );
  panel.updateMatrixWorld(true);
  if (train) {
    const pivot = train.getWorldPosition(new Vector3());
    const ankles = ['Left', 'Right'].map((side) =>
      bones.find((b) => b.name === side + 'Foot').getWorldPosition(new Vector3()),
    );
    const lift = ankles.map((p) => Math.atan2(pivot.z - p.z + 0.172, pivot.y - p.y));
    const pull = Math.max(...lift, 0);
    train.rotation.set(0.046 + pull * 1.06, (lift[0] - lift[1]) * 0.256, side * 0.024);
    train.updateMatrixWorld(true);
  }
}
