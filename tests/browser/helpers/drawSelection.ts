import { BoxGeometry, Mesh, MeshBasicMaterial, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import type { ProjectedEntityView } from '../../../src/game/simulation/types';
import { WorldMarkers } from '../../../src/rendering/foundry/WorldMarkers';
import { AoeVoxelAdapter } from '../../../src/rendering/voxel/aoeVoxelAdapter';
import { ProjectedShadows, projectedBatch } from '../../../src/rendering/voxel/ProjectedShadows';

// Isolate selection on the ground from the actors that cast the shadows.
// The box provides a separate check for occlusion by actual solid geometry.
export function drawSelection() {
  const size = 256,
    scene = new Scene();
  const camera = new OrthographicCamera(-1.4, 1.4, 1.4, -1.4, 0.1, 4000);
  camera.up.set(0, 0, -1);
  camera.position.set(0.5, 10, 0.5);
  camera.lookAt(0.5, 0, 0.5);
  const renderer = new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false);
  const adapter = new AoeVoxelAdapter({ models: true });
  const markers = new WorldMarkers(scene);
  const shadows = new ProjectedShadows();
  const wall = new Mesh(new BoxGeometry(1, 1, 2), new MeshBasicMaterial({ color: 0x153048 }));
  wall.position.set(1, 0.5, 0.5);
  scene.add(shadows.mesh, wall);
  const unit: ProjectedEntityView = {
    id: 110,
    generation: 1,
    layer: 'unit',
    kind: 'unit',
    entityType: 'villager',
    x: 0,
    y: 0,
    owner: 1,
    size: 1,
    elevation: 0,
    footprintWidth: 1,
    footprintHeight: 1,
    currentHp: null,
    maxHp: null,
    selected: true,
    tint: 0x0055cc,
    isMemory: false,
    visualVariant: 'complete',
  };
  const casters = Array.from({ length: 28 }, (_, id): ProjectedEntityView => ({
    ...unit,
    id: id + 1,
    kind: 'resource',
    layer: 'resource',
    entityType: 'tree',
    selected: false,
    owner: null,
    x: -0.54,
    y: -0.49,
  }));
  let revision = 0;
  const capture = (count: number, solid: boolean, preview = false) => {
    const snapshot = adapter.createSnapshot([{ ...unit, selected: !preview }, ...casters.slice(0, count)], ++revision);
    const item = adapter.modelFrame()!.entities.find((p) => p.entity.id === unit.id)!;
    const batch = projectedBatch(snapshot);
    shadows.update(batch);
    wall.visible = solid;
    markers.begin(preview ? [unit.id] : []);
    markers.put(item, 'villager');
    markers.end();
    renderer.render(scene, camera);
    const context = renderer.getContext(),
      pixels = new Uint8Array(4 * size * size);
    context.readPixels(0, 0, size, size, context.RGBA, context.UNSIGNED_BYTE, pixels);
    // A shadow can dim the feathered edge of the stroke. Count directions
    // around the center so a bright fragment cannot hide a gap elsewhere.
    const gold = new Set<number>(),
      blue = new Set<number>();
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i],
        g = pixels[i + 1],
        b = pixels[i + 2];
      if (g <= 120) continue;
      const x = ((i / 4) % size) + 0.5 - size / 2;
      const y = Math.floor(i / 4 / size) + 0.5 - size / 2;
      if (Math.abs(Math.hypot(x, y) - (0.53 * size) / 2.8) > 3) continue;
      const sector = Math.floor((64 * Math.atan2(y, x)) / Math.PI);
      if (r > 145 && r > b + 42) gold.add(sector);
      if (b > 145 && b > r + 42) blue.add(sector);
    }
    return { gold: gold.size, blue: blue.size, pieces: batch?.instanceKeys.length ?? 0 };
  };
  try {
    return [
      capture(0, false),
      capture(28, false),
      capture(28, true),
      capture(28, false, true),
      capture(28, true, true),
    ];
  } finally {
    markers.dispose();
    shadows.dispose();
    wall.geometry.dispose();
    wall.material.dispose();
    renderer.dispose();
  }
}
