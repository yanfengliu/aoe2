import { MeshStandardMaterial, LatheGeometry, Mesh, Vector2 } from 'three';
import { recipe } from './studio.mjs';
import { group, round, box, brass, wood, beam, oak } from './joinery.mjs';

// A complete cart sets the bounds for picking and projected shadows.
// The render batches reuse one copy of each rotating axle.
export const wheelSets = new WeakMap();
const track = 0.539; // Half the spacing. Keep the inner rims outside the widest side boards.
const iron = 0x35373b,
  worn = 0x6d6560,
  heart = 0x875032;
function cartWheels() {
  const root = group();
  const donor = recipe('gilded-royal-carriage').getObjectByName('RearWheelL').children[0];
  const tire = new LatheGeometry(
    [
      [0.287, -0.043],
      [0.3, -0.04],
      [0.304, -0.031],
      [0.304, 0.031],
      [0.3, 0.04],
      [0.287, 0.043],
    ].map(([x, y]) => new Vector2(x, y)),
    24,
  );
  round(root, beam, 0, 0, 0, 0.048, 2 * track, 0.048, 10).rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    const mount = group(root, side * track);
    mount.rotation.z = (-side * Math.PI) / 2;
    const wheel = donor.clone();
    wheel.quaternion.identity();
    wheel.scale.set(0.579, 0.929, 0.579);
    mount.add(wheel);
    const [rim, hub, ...spokes] = wheel.children;
    if (!rim.isMesh || !hub.isMesh || spokes.length !== 10) throw new Error('Unexpected carriage wheel');
    rim.material = new MeshStandardMaterial({ color: heart });
    hub.material = new MeshStandardMaterial({ color: wood });
    for (const [i, spoke] of spokes.entries()) {
      spoke.scale.x *= 1.32;
      spoke.material = new MeshStandardMaterial({ color: i % 2 ? oak : 0x955e37 });
    }
    mount.add(new Mesh(tire, new MeshStandardMaterial({ color: iron })));
    round(mount, iron, 0, 0.061, 0, 0.073, 0.025, 0.073, 12);
    round(mount, oak, 0, 0.079, 0, 0.049, 0.029, 0.043, 10);
    round(mount, brass, 0, 0.098, 0, 0.026, 0.013, 0.021, 8);
    for (let i = 0; i < 5; i++) {
      const t = i * 0.4 * Math.PI;
      round(mount, worn, 0.266 * Math.sin(t), 0.047, 0.266 * Math.cos(t), 0.012, 0.009, 0.009, 5);
    }
  }
  return root;
}
export function wheelbase() {
  const g = group();
  for (const side of [-1, 1]) {
    box(g, wood, side * 0.344, 0.327, 0, 0.129, 0.144, 1.591);
    for (const z of [-0.602, 0.602]) {
      box(g, beam, side * 0.344, 0.307, z, 0.162, 0.163, 0.157);
      box(g, worn, side * 0.344, 0.317, z, 0.17, 0.177, 0.044);
    }
  }
  for (let i = 0; i < 9; i++) box(g, i % 2 ? oak : wood, 0, 0.422, (i - 4) * 0.169, 0.86, 0.101, 0.165);
  const wheels = cartWheels();
  const pairs = [];
  for (const z of [-0.602, 0.602]) {
    const pair = wheels.clone();
    pair.position.set(0, 0.304, z);
    g.add(pair);
    pairs.push(pair);
  }
  wheelSets.set(g, pairs);
  return g;
}
export function rollingStock() {
  const base = recipe('siege-catapult');
  base.updateMatrixWorld(true);
  const carriage = base.getObjectByName('WheelL').parent;
  const discs = carriage.children.filter(
    (m) => m.geometry?.type === 'CylinderGeometry' && m.material.color.getHex() === 0x25282a && m.position.z < 0,
  );
  if (discs.length !== 2) throw Error('Expected two rear discs');
  const { x, y, z } = discs[0].position;
  carriage.remove(...discs);
  const rear = cartWheels();
  rear.scale.set(Math.abs(x) / track, y / 0.304, y / 0.304);
  rear.position.set(0, y, z);
  base.add(rear);
  const pair = group(base);
  for (const name of ['WheelL', 'WheelR']) {
    const wheel = base.getObjectByName(name);
    pair.attach(wheel);
  }
  const hub = pair.getObjectByName('WheelR').position;
  round(pair, beam, 0, hub.y, hub.z, 0.048, Math.abs(hub.x) * 2, 0.048, 10).rotation.z = Math.PI / 2;
  wheelSets.set(base, [pair, rear]);
  return { catapult: base, highAxle: pair.clone(), lowAxle: rear.clone(), cartAxle: cartWheels() };
}
