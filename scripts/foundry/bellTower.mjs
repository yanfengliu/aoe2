import { recipe } from './studio.mjs';
import { beam, box, door, group, stone, timber } from './joinery.mjs';
import { masonry } from './masonry.mjs';
import { spire } from './spire.mjs';
import { hanging, lancet } from './tracery.mjs';

function footing(g) {
  // Take the belfry off the wharf. The spring of the arch sits below
  // the first string course. The bottom step meets the dirt.
  box(g, 0x726659, 0, 0.138, 0, 1.521, 0.276, 1.48);
  box(g, 0x928574, 0, 0.075, -0.038, 1.79, 0.15, 1.664);
  box(g, 0xb19f86, 0, 0.291, 0, 1.592, 0.108, 1.493);
  for (let i = 0; i < 3; i++) {
    box(g, i === 2 ? 0xc6b69c : 0xa08c76, 0, 0.0465 + i * 0.091, 0.793 - i * 0.049, 0.892 - i * 0.081, 0.093, 0.154);
  }
  door(g, 0, 0.274, 0.706, 0.439, 0.835);
  for (let i = 0; i < 4; i++) {
    const side = group(g, 0, 0, 0, (i * Math.PI) / 2);
    masonry(side, 1.333, 0.69, 0.346, 0.916, 6, 7);
    if (i) for (const s of [-1, 1]) lancet(side, s * 0.235, 0.84, 0.712, 0.151, 0.504);
    for (let row = 0; row < 6; row++) {
      const w = row % 2 ? 0.169 : 0.24;
      box(
        side,
        row % 2 ? 0xc5b49b : 0xbba78b,
        0.715 - w * 0.5,
        0.418 + row * 0.153,
        0.715 - (0.405 - w) * 0.5,
        w,
        0.146,
        0.405 - w,
      );
    }
    masonry(side, 1.161, 0.59, 1.34, 0.516, 5, 4);
    for (const s of [-1, 1]) lancet(side, s * 0.379, 1.61, 0.611, 0.092, 0.319);
    hanging(side, 0, 1.859, 0.637, 0.391, 0.461);
  }
  for (const [y, w, h] of [
    [1.302, 1.463, 0.096],
    [1.896, 1.297, 0.079],
  ]) {
    box(g, 0x776b60, 0, y - 0.044, 0, w - 0.024, 0.038, w - 0.024);
    box(g, stone, 0, y, 0, w, h, w);
  }
}

function gallery(g) {
  const bell = g.getObjectByName('HarborBell');
  for (const part of bell.children) {
    part.material = part.material.clone();
    part.material.color.setHex(part.geometry.type === 'LatheGeometry' ? 0xb58445 : 0x7c582a);
  }
  box(g, 0xb19f84, 0, 2.041, 0, 1.271, 0.065, 1.271);
  for (let i = 0; i < 4; i++) {
    const f = group(g, 0, 0, 0, (i * Math.PI) / 2);
    for (const y of [2.129, 2.787]) {
      box(f, 0xc2ac8c, 0.44, y, 0.44, 0.244, 0.105, 0.244);
      box(f, 0x8b7a68, 0.44, y + (y < 2.5 ? 0.065 : -0.065), 0.44, 0.222, 0.032, 0.222);
    }
    for (const s of [-1, 1]) {
      timber(f, beam, [s * 0.386, 2.616, 0.451], [s * 0.174, 2.874, 0.451], 0.067, 0.092);
      timber(f, 0x7a5133, [s * 0.44, 2.76, 0.491], [s * 0.44, 2.912, 0.651], 0.074);
    }
    box(f, beam, 0, 2.867, 0.443, 1.104, 0.089, 0.148);
  }
  box(g, 0x61412d, 0, 2.921, 0, 1.255, 0.077, 1.255);
  const roof = group(g, 0, 0, 0, Math.PI / 4);
  spire(roof, 0, 3.011, 0, 1, 0.614, 0.035, 4, 7);
}

export function bellTower() {
  const root = recipe('harbor-bell-tower');
  const g = root.getObjectByName('HarborBellTower');
  // Keep the studio's stepped shaft, bell, posts and weather vane.
  for (const part of [...g.children]) {
    if (!part.isMesh) continue;
    const y = part.position.y;
    if (part.material.color.getHex() === 0xc2b9a7 || y >= 3.5 || (y > 1.9 && y < 2.9)) continue;
    part.removeFromParent();
  }
  footing(g);
  gallery(g);
  return root;
}
