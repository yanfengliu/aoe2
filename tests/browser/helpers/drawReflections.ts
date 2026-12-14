import { AmbientLight, Color, OrthographicCamera, Scene, WebGLRenderer } from 'three';

import type { ProjectedEntityView } from '../../../src/game/simulation/types';
import { WorldModels } from '../../../src/rendering/foundry/WorldModels';
import { AoeVoxelAdapter } from '../../../src/rendering/voxel/aoeVoxelAdapter';
import { AoeDeGround } from '../../../src/rendering/voxel/aoeDeGround';
import { packDeGround } from '../../../src/rendering/voxel/aoeDeGroundData';

// Isolate the reflected geometry. Only the sea is visible to the camera.
// The bottom half of the framebuffer is the water in front of the ship.
export function drawReflections() {
  const scene = new Scene();
  const camera = new OrthographicCamera(-1.5, 1.5, 1.5, -1.5, .1, 20);
  const renderer = new WebGLRenderer({ alpha: true, antialias: false });
  const models = new WorldModels(new Scene());
  const adapter = new AoeVoxelAdapter({ models: true });
  const ground = new AoeDeGround(models.reflections);
  scene.add(new AmbientLight(0xffffff, 3), ground.mesh);
  const sea: ProjectedEntityView[] = Array.from({ length: 36 }, (_, i) => ({
    id: i, generation: 0, kind: 'tile', layer: 'terrain', entityType: 'water', owner: null,
    x: i % 6, y: Math.floor(i / 6), tint: 0x39788a, size: 1, footprintWidth: 1, footprintHeight: 1,
    visualVariant: 'default', selected: false, currentHp: null, maxHp: null, isMemory: false,
  }));
  const galley: ProjectedEntityView = {
    ...sea[14], id: 80, entityType: 'galley', kind: 'unit', layer: 'unit', owner: 1, visualVariant: 'complete',
  };
  adapter.createSnapshot([...sea, galley], 0);
  const frame = adapter.modelFrame()!;
  const surface = packDeGround(sea, null, .4);
  const gl = renderer.getContext();
  const result = [];
  renderer.setClearColor(0x228855, .75);
  const clear = renderer.getClearColor(new Color());
  try {
    for (const size of [192, 300]) {
      renderer.setSize(size, size);
      const x = size === 192 ? 2.5 : 2;
      camera.position.set(x, 5, 11);
      camera.lookAt(x, 0, 3);
      const render = (on: boolean, fog: boolean, time: number) => {
        const fields = surface.fields.slice();
        if (fog) for (let i = 18; i < 36; i++) fields[i * 4] = 102;
        models.update({ ...frame, sampleTimeMs: time }, on);
        ground.update({ ...surface, fields }, time);
        renderer.render(scene, camera);
        const pixels = new Uint8Array(size * size * 4);
        gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        if (gl.getError() !== gl.NO_ERROR || renderer.getRenderTarget() ||
          !clear.equals(renderer.getClearColor(new Color())) || renderer.getClearAlpha() !== .75 ||
          !renderer.autoClear || !renderer.info.autoReset) throw new Error('Reflection leaked WebGL state');
        return { pixels, calls: renderer.info.render.calls };
      };
      const difference = (a: ReturnType<typeof render>, b: ReturnType<typeof render>, half?: 'front' | 'back') => {
        const middle = size * size * 2;
        let n = 0;
        for (let i = half === 'back' ? middle : 0; i < (half === 'front' ? middle : middle * 2); i += 4) {
          if (Math.abs(a.pixels[i] - b.pixels[i]) + Math.abs(a.pixels[i + 1] - b.pixels[i + 1]) +
            Math.abs(a.pixels[i + 2] - b.pixels[i + 2]) > 6) n++;
        }
        return n;
      };
      const bare = render(false, false, 800);
      const lit = render(true, false, 800);
      const dim = render(true, true, 800);
      const empty = render(false, true, 800);
      render(true, true, 2200);
      const rewind = render(true, false, 800);
      const reset = render(false, false, 800);
      result.push({
        calls: [bare.calls, lit.calls, reset.calls],
        front: difference(bare, lit, 'front'), back: difference(bare, lit, 'back'),
        fog: difference(dim, empty, 'front'), visible: difference(dim, empty, 'back'),
        rewound: difference(lit, rewind), cleared: difference(bare, reset),
      });
    }
    return result;
  } finally {
    models.dispose();
    ground.dispose();
    renderer.dispose();
  }
}
