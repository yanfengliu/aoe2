import { OrthographicCamera, Scene, WebGLRenderer } from 'three';

import { ShipWakes } from '../../../src/rendering/foundry/ShipWakes';
import type { ProjectedEntityView } from '../../../src/game/simulation/types';

// Orthographic view from above. Each 64px square corresponds to one tile.
// Keep this isolated from the ship, the surf and the rest of the sea, so
// those layers cannot hide a backwards-facing or fully discarded wake.
export function drawWakes() {
  const size = 192;
  const scene = new Scene();
  const camera = new OrthographicCamera(-1.5, 1.5, 1.5, -1.5, .1, 20);
  camera.up.set(0, 0, -1);
  camera.position.set(1.5, 8, 1.5);
  camera.lookAt(1.5, 0, 1.5);
  const renderer = new WebGLRenderer({ alpha: true, antialias: false });
  renderer.setSize(size, size);
  renderer.setClearColor(0, 0);
  const gl = renderer.getContext();
  const wakes = new ShipWakes(scene);
  const sea: ProjectedEntityView[] = Array.from({ length: 9 }, (_, i) => ({
    id: i, generation: 0, kind: 'tile', layer: 'terrain', entityType: 'water', owner: null,
    x: i % 3, y: Math.floor(i / 3), tint: 0x39788a, size: 1, footprintWidth: 1, footprintHeight: 1,
    visualVariant: 'default', selected: false, currentHp: null, maxHp: null, isMemory: false,
  }));
  function sample(angle: number, moving: number, visible = sea, shroud = false, x = 1.5, z = 1.5) {
    wakes.begin(visible, shroud ? x => x === 2 : undefined);
    wakes.put('merchantCog', x, z, 0, angle, .397, moving, 3.3);
    wakes.end();
    renderer.render(scene, camera);
    const pixels = new Uint8Array(size * size * 4);
    gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return pixels;
  }

  try {
    return Array.from({ length: 8 }, (_, j) => {
      const yaw = j * Math.PI / 4;
      const moving = sample(yaw, 1);
      const idle = sample(yaw, 0);
      const masked = sample(yaw, 1, sea.slice(4, 5));
      const faded = sample(yaw, 1, sea.slice(4, 5), true);
      // Both positions reach the GPU as exactly (2, 2). The clip and
      // shroud masks must use the same origin at that rounding boundary.
      const bay = sea.filter(c => c.x > 0 && c.y > 0);
      const crossing = sample(yaw, 1, bay, false, 1.99999999, 1.99999999);
      const aligned = sample(yaw, 1, bay, false, 2, 2);
      let shifted = 0, dimmed = 0, hidden = 0, changed = 0, center = 0, trail = 0;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = 4 * (y * size + x) + 3;
          if (crossing[i] !== aligned[i]) shifted++;
          if (x >= 64 && x < 128 && y >= 64 && y < 128) {
            if (masked[i] > 12) center++;
            if (x >= 120 && faded[i] > 1) hidden++;
            if (faded[i] < masked[i] - 12) dimmed++;
            if (Math.abs(masked[i] - moving[i]) > 1) changed++;
          } else if (masked[i]) hidden++;
          const forward = (x - 95.5) * Math.sin(yaw) - (y - 95.5) * Math.cos(yaw);
          if (forward < -54 && moving[i] > idle[i] + 12) trail++;
        }
      }
      return { center, trail, changed, hidden, dimmed, shifted, calls: renderer.info.render.calls };
    });
  } finally {
    wakes.dispose();
    renderer.dispose();
  }
}
