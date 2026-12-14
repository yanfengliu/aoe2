import * as T from 'three';
import { waterline, surfaceDepth, waterFinish } from './previewWave.mjs';

// The longest waves travel towards +Z, a little east of due south.
// Carry their energy downwind through the wet part of the grid. Branch
// between adjacent samples so a cape casts a soft wind shadow. The open
// boundary brings in fully developed waves, land cuts the fetch to zero.
export function exposure(depths, columns, dz) {
  const energy = new Float32Array(depths.length);
  const decay = Math.exp(-dz / 2.7);
  for (let i = 0; i < depths.length; i++) {
    if (depths[i] <= 0) continue;
    const previous = i - columns;
    const up = previous < 0 ? 1 : energy[previous];
    const west = previous < 0 || i % columns === 0 ? 1 : energy[previous - 1];
    const east = previous < 0 || (i + 1) % columns === 0 ? 1 : energy[previous + 1];
    const incoming = up * 0.5 + west * 0.4 + east * 0.1;
    energy[i] = 1 - (1 - incoming) * decay;
  }
  return energy;
}

export function inlet(scene, level, renderer, camera, wakes) {
  const columns = 455,
    rows = 551;
  const basin = new T.PlaneGeometry(44, 55, columns - 1, rows - 1).rotateX(-Math.PI / 2).translate(0, waterline, -12.5);
  const pos = basin.getAttribute('position');
  const depths = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) depths[i] = Math.max(0, waterline - level(pos.getX(i), pos.getZ(i)));
  const energy = exposure(depths, columns, 55 / (rows - 1));
  for (let i = 0; i < pos.count; i++) {
    const { height } = surfaceDepth(pos.getX(i), pos.getZ(i), waterline - depths[i], energy[i]);
    pos.setY(i, height);
  }
  basin.setAttribute('depth', new T.BufferAttribute(depths, 1));
  basin.setAttribute('exposure', new T.BufferAttribute(energy, 1));
  basin.computeVertexNormals();
  const { finish, release } = waterFinish(renderer, scene, camera, wakes);
  const sea = new T.Mesh(basin, finish);
  sea.receiveShadow = true;
  scene.add(sea);
  return () => {
    basin.dispose();
    release();
  };
}

// The bow points along local +Z. Use the midpoint of the immersed
// section so long spars or an off-centre origin cannot shift the wake.
export function wake(ship, { halfBeam, bow, stern }) {
  const heading = new T.Vector2(Math.sin(ship.rotation.y), Math.cos(ship.rotation.y));
  const offset = 0.5 * (bow + stern) * ship.scale.z;
  const keel = new T.Vector4(
    ship.position.x + heading.x * offset,
    ship.position.z + heading.y * offset,
    (bow - stern) * ship.scale.z,
    halfBeam * ship.scale.x,
  );
  return { keel, heading };
}
