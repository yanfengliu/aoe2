// One mesh and pick hull per wall cell, even at a corner. Built once by the
// art compiler. A straight run and a turn use the same stones and timbers.
import { recipe, freeModel } from './studio.mjs';
import { beam, box, brass, dark, fit, group, oak, round, slate, stone, team, timber, trim, wood } from './joinery.mjs';

const quarter = Math.PI / 2;
const sides = [-1, 1];

// Reuse the portcullis battlements without the drawbridge or moat. Match the
// top row by location, independent of the order of all the other parts.
function merlon() {
  const source = recipe('castle-moat-portcullis').getObjectByName('CastleMoatPortcullis');
  const crown = source.children.filter((m) => m.isMesh && m.position.y > 2.36);
  if (crown.length !== 10) throw Error('Check the 3d-maker battlements before rebuilding walls.');
  const tile = crown[0].clone();
  tile.position.set(0, 0, 0);
  tile.material = tile.material.clone();
  tile.material.color.setHex(0xb9aa93);
  return tile;
}

function badge(g, x, y, z, angle, scale = 1) {
  const root = group(g, x, y, z, angle);
  root.scale.setScalar(scale);
  box(root, beam, 0, 0.012, 0, 0.254, 0.035, 0.035);
  box(root, team, 0, -0.111, 0.009, 0.192, 0.234, 0.024);
  box(root, trim, 0, -0.03, 0.024, 0.192, 0.033, 0.012);
  box(root, brass, 0, -0.151, 0.025, 0.069, 0.069, 0.015).rotation.z = quarter / 2;
  return root;
}

function stoneRun(masonry, cap, dressed = true) {
  const g = group();
  box(g, dark, 0, 0.071, 0, 1, 0.142, 0.511);
  box(g, 0x897662, 0, 0.149, 0, 1, 0.061, 0.475);
  box(g, 0x91816e, 0, 0.495, 0, 1, 0.731, 0.397);
  // Leave the two end faces to the core. Coincident faces flicker when
  // a run ends at an opening. Turn the unadorned panels the other way.
  fit(g, masonry, 0, 0, 0.986, 0.459, 0.696, 0.165, dressed ? 0 : Math.PI);
  for (const side of sides) {
    for (const y of [0.305, 0.519, 0.725]) box(g, stone, 0.479 * side, y, 0, 0.041, 0.187, 0.409);
  }
  box(g, dark, 0, 0.848, 0, 1, 0.052, 0.496);
  box(g, stone, 0, 0.901, 0, 1, 0.085, 0.536);
  for (const z of sides) {
    for (const x of sides) fit(g, cap.clone(), 0.25 * x, 0.175 * z, 0.264, 0.163, 0.164, 0.936);
    if (dressed) badge(g, 0, 0.843, 0.249 * z, z < 0 ? Math.PI : 0, 0.878);
  }
  return g;
}

function pier(cap) {
  const g = group();
  box(g, dark, 0, 0.093, 0, 1, 0.186, 1);
  box(g, stone, 0, 0.189, 0, 0.975, 0.092, 0.975);
  box(g, 0x998979, 0, 0.613, 0, 0.898, 0.826, 0.898);
  for (let i = 0; i < 5; i++) box(g, i % 2 ? 0xa79885 : 0xafa08a, 0, 0.31 + i * 0.158, 0, 0.919, 0.152, 0.919);
  for (const x of sides) {
    for (const z of sides) {
      for (let i = 0; i < 5; i++) {
        const a = i % 2 === 0;
        box(
          g,
          a ? 0xc7b59b : 0xb1a086,
          x * (a ? 0.378 : 0.405),
          0.31 + i * 0.158,
          z * (a ? 0.405 : 0.378),
          a ? 0.244 : 0.19,
          0.15,
          a ? 0.19 : 0.244,
        );
      }
      fit(g, cap.clone(), 0.378 * x, 0.378 * z, 0.244, 0.244, 0.198, 1.131);
    }
  }
  box(g, dark, 0, 1.018, 0, 0.946, 0.066, 0.946);
  box(g, stone, 0, 1.088, 0, 1, 0.092, 1);
  for (let i = 0; i < 4; i++) {
    const face = group(g, 0, 0, 0, quarter * i);
    badge(face, 0, 0.974, 0.462, 0, 1.14);
    fit(face, cap.clone(), 0, 0.392, 0.225, 0.216, 0.198, 1.131);
  }
  return g;
}

function stockade(stakes) {
  const g = group();
  fit(g, stakes, 0, 0, 1, 0.286, 1.049);
  box(g, wood, 0, 0.434, 0, 1, 0.845, 0.051);
  for (const z of sides) {
    box(g, beam, 0, 0.285, 0.146 * z, 1, 0.048, 0.034);
    box(g, wood, 0, 0.731, 0.146 * z, 1, 0.056, 0.034);
    badge(g, 0, 0.737, z * 0.169, z < 0 ? Math.PI : 0, 0.83);
  }
  return g;
}

function timberPier() {
  const g = group();
  box(g, beam, 0, 0.324, 0, 0.813, 0.648, 0.813);
  for (const x of sides) for (const z of sides) box(g, wood, x * 0.423, 0.457, z * 0.423, 0.154, 0.914, 0.154);
  for (let j = 0; j < 4; j++) {
    const face = group(g, 0, 0, 0, quarter * j);
    for (let i = 0; i < 6; i++) {
      const x = -0.42 + 0.14 * i;
      const h = i === 0 ? 1.11 : 0.925 + 0.062 * Math.cos(i * 5);
      round(face, i % 2 ? oak : wood, x, h / 2, 0.414, 0.075, h, 0.075, 6);
      round(face, 0xd49a5d, x, h + 0.08, 0.414, 0.075, 0.161, 0.001, 6);
    }
    for (const y of [0.29, 0.74]) box(face, beam, 0, y, 0.48, 0.91, 0.061, 0.04);
    // The posts must remain the widest points. The renderer fits a turn
    // to its cell, so an overhanging shield opens a gap at a diagonal.
    badge(face, 0, 0.69, 0.49, 0).scale.z = 0.28;
  }
  return g;
}

// The beam, masonry and roofs are authored at their final depth. A piece
// along the diagonal fits in the cell when length + depth <= sqrt(2).
// Only the two small end posts should reach the cell boundary.
function stoneEnds(g) {
  const width = 0.224;
  for (const s of sides) {
    const q = s * (0.5 - width / 2);
    box(g, dark, q, 0.069, q, width, 0.138, width);
    box(g, 0x847660, q, 0.49, q, width - 0.02, 0.73, width - 0.02);
    for (let i = 0; i < 4; i++) {
      box(g, i % 2 ? 0xb7a58b : stone, q, 0.224 + i * 0.178, q, width - 0.009, 0.168, width - 0.009);
    }
    box(g, dark, q, 0.86, q, width - 0.006, 0.044, width - 0.006);
    box(g, 0xc9b89b, q, 0.915, q, width, 0.074, width);
  }
}

function stoneBend(cap) {
  const g = group();
  const span = group(g, 0, 0, 0, -quarter / 2);
  box(span, dark, 0, 0.061, 0, 1.052, 0.122, 0.34);
  box(span, 0x8d7963, 0, 0.146, 0, 1.042, 0.061, 0.309);
  box(span, 0x82735f, 0, 0.5, 0, 1, 0.67, 0.247);
  // Half stones at alternate ends break the vertical joints. Recess the
  // mortar behind both faces, including where a panel meets the end post.
  const tones = [0xa99880, 0xad9e85, 0x9d8d78, 0xb8a98e, 0xa79884];
  for (let j = 0; j < 4; j++) {
    const half = j % 2;
    for (let i = 0; i < 4 + half; i++) {
      const left = Math.max(-0.5, -0.5 + (i - half / 2) * 0.25);
      const right = Math.min(0.5, -0.5 + (i + 1 - half / 2) * 0.25);
      const shade = (3 * i + 2 * j) % tones.length;
      box(span, tones[shade], (left + right) / 2, 0.259 + j * 0.163, 0, right - left - 0.011, 0.15, 0.272 + shade * 0.004);
    }
  }
  box(span, dark, 0, 0.846, 0, 1.032, 0.054, 0.315);
  box(span, stone, 0, 0.905, 0, 1.045, 0.078, 0.343);
  for (const z of sides) {
    for (const x of [-0.35, 0, 0.35]) fit(span, cap.clone(), x, 0.098 * z, 0.205, 0.136, 0.163, 0.937);
    badge(span, 0, 0.818, 0.147 * z, z < 0 ? Math.PI : 0, 0.835);
  }
  stoneEnds(g);
  return g;
}

function timberEnds(g) {
  const width = 0.156;
  for (const s of sides) {
    const q = s * (0.5 - width / 2);
    box(g, wood, q, 0.444, q, width, 0.888, width);
    const tip = round(g, 0xd49a5d, q, 0.966, q, 0.103, 0.158, 0.001, 4);
    tip.rotation.y = quarter / 2;
  }
}

function timberBend(stakes) {
  const g = group();
  fit(g, stockade(stakes), 0, 0, 1.091, 0.304, 1.049, 0, -quarter / 2);
  timberEnds(g);
  return g;
}

function diagonalDoor(door, wooden) {
  const g = group();
  if (wooden) {
    fit(g, door, 0, 0, 1.044, 0.35, 1.365, 0, -quarter / 2);
    timberEnds(g);
  } else {
    fit(g, door, 0, 0, 0.943, 0.45, 1.676, 0, -quarter / 2);
    stoneEnds(g);
  }
  return g;
}

function gatehouse() {
  const g = group();
  fit(g, recipe('castle-gatehouse'), 0, 0, 1, 0.725, 1.608);
  for (const s of sides) {
    const x = 0.324 * s;
    for (const y of [0.199, 0.286, 1.166]) box(g, y === 0.286 ? stone : dark, x, y, -0.027, 0.32, 0.063, 0.553);
    box(g, 0x3b3027, 0.473 * s, 0.789, -0.019, 0.022, 0.226, 0.058);
    round(g, brass, x, 1.614, -0.029, 0.023, 0.124, 0.001);
  }
  return g;
}

function timberGate(lodge) {
  const g = group();
  fit(g, lodge, 0, 0, 1, 0.544, 1.365);
  for (const s of sides) {
    box(g, beam, s * 0.39, 0.414, 0, 0.141, 0.828, 0.332);
    for (const z of sides) {
      timber(g, oak, [0.37 * s, 0.495, z * 0.179], [0.172 * s, 0.877, z * 0.179], 0.056);
      for (const y of [0.181, 0.647]) box(g, slate, 0.389 * s, y, z * 0.163, 0.166, 0.056, 0.031);
    }
  }
  return g;
}

export async function fortifications() {
  const cap = merlon();
  const masonry = await freeModel('climbable-stone-wall-0052e0');
  const plain = stoneRun(masonry.clone(), cap, false);
  const stoneWall = stoneRun(masonry, cap);
  const stakes = await freeModel('palisade-wall-621e29');
  const palisade = stockade(stakes.clone());
  const lodge = await freeModel('village-gatehouse-181a9e');
  const gate = gatehouse();
  const timberDoor = timberGate(lodge);
  return {
    stoneWall,
    stonePlain: plain,
    stockade: palisade,
    gate,
    timberGate: timberDoor,
    stonePier: pier(cap),
    timberPier: timberPier(),
    stoneBend: stoneBend(cap),
    timberBend: timberBend(stakes),
    gateDiagonal: diagonalDoor(gate.clone(), false),
    timberGateDiagonal: diagonalDoor(timberDoor.clone(), true),
  };
}
