import { AmbientLight, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { AoeDeGround } from '../../../src/rendering/voxel/aoeDeGround';
import { DE_GROUND_KIND_CODE as kind, writeGroundKind } from '../../../src/rendering/voxel/aoeDeGroundData';

export { drawRoot } from './drawRoot';

// One isolated tree, a small stand and a straight border across the last
// four known columns. Read the grass-to-duff profile in twelfths of a tile.
export function drawFloor() {
  const width = 13,
    height = 5,
    scale = 72;
  const scene = new Scene();
  const ground = new AoeDeGround();
  const renderer = new WebGLRenderer({ antialias: false });
  renderer.setSize(width * scale, height * scale);
  const camera = new OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.1, 50);
  camera.up.set(0, 0, -1);
  camera.position.set(width / 2, 12, height / 2);
  camera.lookAt(width / 2, 0, height / 2);
  const cells = new Uint8Array(width * height * 4),
    fields = cells.slice();
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      if (x === 12) continue;
      const forest = x >= 10 || (x === 2 && y === 2) || (x >= 5 && x < 8 && y === 2) || (x === 6 && y === 1);
      writeGroundKind(cells, at, forest ? kind.forest : kind.grass);
      fields[at] = fields[at + 1] = 255;
    }
  ground.update({ width, height, cells, fields });
  scene.add(ground.mesh, new AmbientLight(0xffffff, Math.PI));
  const w = width * scale,
    h = height * scale;
  const gl = renderer.getContext(),
    image = new Uint8Array(4 * w * h);
  try {
    return (['single-sample', 'blend'] as const).map((tier) => {
      ground.setTier(tier);
      renderer.render(scene, camera);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, image);
      const profile = Array.from({ length: 25 }, (_, i) => {
        const x0 = 9 * scale + Math.floor((i * scale) / 12);
        let sum = 0;
        for (let y = 0; y < h; y++)
          for (let x = x0; x < x0 + 6; x++) {
            const at = (w * y + x) * 4;
            sum += image[at] * 0.2126 + image[at + 1] * 0.7152 + image[at + 2] * 0.0722;
          }
        return Math.round(sum / (6 * h));
      });
      let rim = 0;
      for (let y = 0; y < h; y++)
        for (let x = 12 * scale; x < w; x++) {
          const at = (w * y + x) * 4;
          rim = Math.max(rim, image[at], image[at + 1], image[at + 2]);
        }
      // Force the close grass path on this test renderer even if the host
      // has no GPU. Time advances independently of the camera and fog.
      ground.mesh.receiveShadow = true;
      function draw(time: number) {
        ground.update({ width, height, cells, fields }, time);
        ground.frame({ width: w, height: h, zoom: 2.4, center: { x: width / 2, y: 0, z: height / 2 } });
        renderer.render(scene, camera);
        const bytes = new Uint8Array(image.length);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        return bytes;
      }
      const still = draw(0);
      function differences(bytes: Uint8Array) {
        let n = 0;
        for (let i = 0; i < still.length; i += 4) {
          if (bytes[i] === still[i] && bytes[i + 1] === still[i + 1] && bytes[i + 2] === still[i + 2]) continue;
          if ((i / 4) % w >= 12 * scale) throw Error('Plant entered never-explored ground');
          n++;
        }
        return n;
      }
      const visible = differences(image);
      const paused = differences(draw(0));
      const breeze = differences(draw(920));
      const rewind = differences(draw(0));
      ground.mesh.receiveShadow = false;
      ground.frame({ width: w, height: h, zoom: 2.4, center: { x: width / 2, y: 0, z: height / 2 } });
      return { tier, profile, rim, visible, paused, breeze, rewind };
    });
  } finally {
    ground.dispose();
    renderer.dispose();
  }
}
