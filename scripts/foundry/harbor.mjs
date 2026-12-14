import { Mesh, MeshStandardMaterial, TorusGeometry } from 'three';
import { awning } from './awning.mjs';
import { recipe } from './studio.mjs';
import { barrel, beam, box, brass, flag, fit, group, oak, panel, round, shadow, team, timber, wood } from './joinery.mjs';
import { tiledGable } from './tiles.mjs';

const rope = 0xc0a16c;
const iron = 0x403b37;
const planks = [0x926244, 0xaf8056, 0xa7754f, 0xaa7e57, 0x956a4b, 0x9c6945, 0xb17f56];

function wharf(g) {
  // The cross beams rest on nine full-length piles. The end posts
  // double as mooring bollards with iron bands and turns of line.
  for (const z of [-1.2, 0, 1.2]) {
    box(g, 0x62402e, 0, 0.147, z, 2.689, 0.094, 0.119);
    for (const x of [-1.23, 0, 1.23]) {
      const h = x ? 0.521 : 0.364;
      round(g, 0x573729, x, h / 2, z, 0.102, h, 0.079);
      round(g, 0x342a26, x, 0.051, z, 0.104, 0.101, 0.101);
      if (!x) continue;
      round(g, oak, x, h, z, 0.08, 0.023, 0.071);
      round(g, iron, x, h - 0.023, z, 0.086, 0.036);
      for (let j = 0; j < 3; j++) round(g, rope, x, h - 0.06 - 0.022 * j, z, 0.091, 0.018, 0.092);
    }
  }
  for (const x of [-1.204, -0.59, 0, 0.59, 1.204]) box(g, beam, x, 0.207, 0, 0.113, 0.095, 2.652);
  for (let i = 0; i < 23; i++) {
    box(g, planks[(i * 3) % planks.length], 0.005 * Math.sin(i * 7), 0.249, (i - 11) * 0.114, 2.693, 0.051, 0.11);
  }
}

function landing(g) {
  const house = recipe('canal-boathouse');
  // Refinish the recipe locally. Its blue glass also appears in the
  // round attic window, so leave that pane separate from the inlet.
  house.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const paint = mesh.material.color.getHex();
    const tint = paint === 0x4e778c ? 0xead5aa :
      paint === 0x3e878e ? (mesh.geometry.type === 'BoxGeometry' ? beam : 0x2e3432) :
      paint === 0xd8b478 ? 0x966342 :
      paint === 0x2d3336 ? 0x462d24 : null;
    if (tint === null) return;
    mesh.material = mesh.material.clone();
    mesh.material.color.setHex(tint);
  });
  fit(g, house, 0, -0.248, 2.62, 1.917, 2.038, 0.154);
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 0.115;
    box(g, planks[i % 7], x, 0.276, 0.422, 0.111, 0.046, 0.656).rotation.x = 0.282;
  }
  for (const side of [-1, 1]) {
    for (const z of [-1.038, -0.489, 0.094]) box(g, beam, side * 1.112, 0.891, z, 0.086, 1.039, 0.067);
    for (const height of [0.535, 1.135, 1.369]) box(g, wood, side * 1.112, height, -0.461, 0.084, 0.074, 1.258);
    for (const z of [-1.038, -0.489, 0.094]) {
      timber(g, beam, [side * 1.114, 1.195, z], [side * 1.283, 1.475, z], 0.067);
    }
    for (const z of [-0.781, -0.212]) {
      panel(group(g, side * 1.112, 0.861, z, (side * Math.PI) / 2), 0, 0, 0.048, 0.293, 0.23);
    }
    for (const z of [0.229, -1.136]) timber(g, beam, [side * 1.32, 1.378, z], [0, 2.189, z], 0.096);
    box(g, beam, side * 1.07, 0.889, 0.13, 0.09, 1.052, 0.087);
    box(g, beam, side * 0.506, 0.888, 0.127, 0.089, 1.05, 0.099);
    timber(g, wood, [side * 0.512, 1.398, 0.18], [side * 0.512, 1.79, 0.18], 0.073);
    timber(g, wood, [side * 0.86, 1.411, 0.183], [side * 0.509, 1.66, 0.183], 0.061);
    for (const y of [0.43, 1.02]) box(g, iron, side * 0.254, y, 0.135, 0.387, 0.046, 0.037);
    timber(g, wood, [side * 0.426, 0.466, 0.134], [side * 0.063, 1, 0.134], 0.058);
  }
  // Glazed bullseye window with a pair of crossed muntins.
  for (const angle of [0, Math.PI / 2]) {
    box(g, rope, 0, 1.692, 0.197, 0.023, 0.243, 0.023).rotation.z = angle;
  }
  for (const y of [1.164, 1.376]) box(g, beam, 0, y, 0.167, 2.214, 0.077, 0.089);
  box(g, team, 0, 1.272, 0.171, 2.2, 0.168, 0.05);
  box(g, brass, 0, 1.208, 0.199, 2.2, 0.016, 0.01);
  box(g, shadow, 0, 0.718, 0.132, 0.038, 0.799, 0.035);
  tiledGable(group(g, 0, 1.451, -0.457), 2.68, 1.51, 0.795);
}

// Mooring line and the lifting block under the working end of the crane.
function rigging(g) {
  const twine = new MeshStandardMaterial({ color: rope, roughness: 1 });
  for (let i = 0; i < 3; i++) {
    const coil = new Mesh(new TorusGeometry(0.102 + i * 0.012, 0.015, 4, 11), twine);
    coil.position.set(0.846, 0.863 - i * 0.022, 0.417 + 0.016 * i);
    coil.scale.y = 1.37;
    coil.rotation.z = 0.2 * (i - 1);
    g.add(coil);
  }
  box(g, wood, 0.846, 1.014, 0.393, 0.038, 0.036, 0.216);
  for (const y of [0.517, 1.151]) round(g, iron, 0.847, y, 0.336, 0.073, 0.054);
  for (const x of [0.394, 0.452]) timber(g, rope, [0.423, 1.024, 0.662], [x, 0.891, 0.661], 0.013);
  round(g, wood, 0.423, 0.875, 0.66, 0.056, 0.077).rotation.x = Math.PI / 2;
  round(g, brass, 0.423, 0.875, 0.66, 0.018, 0.091).rotation.x = Math.PI / 2;
}

function stall(g) {
  fit(g, recipe('fishmonger-ice-table'), -0.794, 0.881, 0.927, 0.442, 0.47, 0.153, -0.12);
  for (const x of [-1.212, -0.272]) {
    box(g, beam, x, 0.672, 0.539, 0.058, 1.035, 0.066);
    timber(g, wood, [x, 1.299, 0.191], [x, 0.946, 1.191], 0.046);
    timber(g, wood, [x, 0.881, 0.54], [x, 1.034, 0.93], 0.051);
  }
  box(g, beam, -0.742, 0.95, 1.183, 1.041, 0.046, 0.044);
  awning(group(g, -0.742, 1.404, 0.189), 1.059, 1.043, 0.406);
}

export function dock() {
  const root = group();
  wharf(root);
  const g = group(root, 0, 0.121, 0);
  landing(g);
  stall(g);
  rigging(g);
  barrel(g, 0.806, 0.154, 1.012, 0.363);
  barrel(g, 0.515, 0.154, 0.963, 0.274);
  flag(g, 0, 2.239, -0.308, 0.88);
  return root;
}
