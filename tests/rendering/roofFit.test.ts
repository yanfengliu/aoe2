import { describe, expect, it } from 'vitest';
import { Group, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { beam, roof, wood } from '../../scripts/foundry/joinery.mjs';
import { tiledGable } from '../../scripts/foundry/tiles.mjs';

const profiles = [
  { name: 'wagon', width: 1.17, depth: 1.746, rise: 0.294, gauge: 0.195 },
  { name: 'harbor', width: 2.68, depth: 1.51, rise: 0.795, gauge: 0.176 },
  { name: 'belfry', width: 1.325, depth: 1.319, rise: 0.917, gauge: 0.195 },
];

function disposeMeshes(g: Group) {
  g.traverse((o) => {
    if (o instanceof Mesh) o.geometry.dispose();
  });
}

describe.each(profiles)('ridge fit on $name', ({ width, depth, rise, gauge }) => {
  it('closes the space below every crown on both sides, including the tapered end', () => {
    // Work in the tile mesh alone. Fascias, chimneys and flags can mask a hole.
    const tiles = new Group();
    tiledGable(tiles, width, depth, rise, undefined, gauge);
    tiles.updateMatrixWorld(true);
    const cast = new Raycaster();
    const misses: number[] = [];
    try {
      for (const side of [-1, 1])
        for (let i = 0; i < 81; i++) {
          const z = depth * ((i + 0.37) / 81 - 0.5);
          for (const height of [0.05, 0.094, 0.137, 0.181, 0.23]) {
            cast.set(new Vector3(side * width, rise + gauge * height, z), new Vector3(-side, 0, 0));
            if (!cast.intersectObject(tiles, true).some((hit) => hit.distance < width)) misses.push(z);
          }
        }
      expect(misses.length).toBe(0);
    } finally {
      disposeMeshes(tiles);
    }
  });
});

it('keeps rafter tails underneath the slates', () => {
  const { width, depth, rise } = profiles[0];
  const attic = new Group();
  roof(attic, 0, 0, 0, width, depth, rise);
  attic.updateMatrixWorld(true);
  const cast = new Raycaster();
  let leaks = 0;
  try {
    for (const sign of [-1, 1])
      for (let i = -2; i <= 2; i++)
        for (let j = 1; j <= 20; j++) {
          cast.set(new Vector3(sign * width * (0.431 + 0.0034 * j), 2, i * depth * 0.211), new Vector3(0, -1, 0));
          const hit = cast.intersectObject(attic, true)[0];
          if (!hit) throw Error('Missing slates');
          const mesh = hit.object as Mesh;
          if (mesh.material instanceof MeshStandardMaterial && mesh.material.color.getHex() === wood) leaks++;
        }
    expect(leaks).toBe(0);
  } finally {
    disposeMeshes(attic);
  }
});

// Watch the ends of the tie beams, which are further up the pitch
// than the five tails. Trace down at both gable faces.
it.each(profiles.filter(({ name }) => name !== 'harbor'))(
  'shelters both tie beams on the $name',
  ({ width, depth, rise }) => {
    const attic = new Group();
    roof(attic, 0, 0, 0, width, depth, rise);
    attic.updateMatrixWorld(true);
    const cast = new Raycaster();
    let leaks = 0;
    try {
      for (const end of [-1, 1])
        for (const side of [-1, 1])
          for (let col = 0; col < 34; col++) {
            cast.set(
              new Vector3(side * width * (0.37 + col * 0.003), rise + 1, end * (depth * 0.42 + 0.003)),
              new Vector3(0, -1, 0),
            );
            const hit = cast.intersectObject(attic, true)[0];
            if (!hit) throw Error('Missing tiles');
            const mesh = hit.object as Mesh;
            if (mesh.material instanceof MeshStandardMaterial && mesh.material.color.getHex() === beam) leaks++;
          }
      expect(leaks).toBe(0);
    } finally {
      disposeMeshes(attic);
    }
  },
);
