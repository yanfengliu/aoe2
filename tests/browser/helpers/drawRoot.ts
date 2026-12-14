import { AmbientLight, Matrix4, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { artwork } from '../../../src/rendering/foundry/artwork';
import { createTreeFields } from '../../../src/rendering/foundry/treeShade';
import { ModelBatch } from '../../../src/rendering/foundry/ModelBatch';
import { finishTexture } from '../../../src/rendering/foundry/finishTexture';
import { AoeDeGround } from '../../../src/rendering/voxel/aoeDeGround';
import { DE_GROUND_KIND_CODE as kind, writeGroundKind } from '../../../src/rendering/voxel/aoeDeGroundData';

// An isolated trunk viewed horizontally. Toggle only the known bits
// next to its tile. The crown remains above the darkened forest floor.
export function drawRoot() {
  const scene = new Scene();
  scene.add(new AmbientLight(0xffffff, 2));
  const camera = new OrthographicCamera(-0.56, 0.56, 0.92, 0, 0.01, 8);
  camera.position.set(1.5, 0, 4);
  camera.lookAt(1.5, 0, 1.5);
  const renderer = new WebGLRenderer({ antialias: false });
  renderer.setSize(224, 184);
  const texture = finishTexture();
  const treeFields = createTreeFields();
  const ground = new AoeDeGround(undefined, treeFields);
  const batch = new ModelBatch(scene, 'roots', { texture, treeFields });
  try {
    const scale = 1.75 / artwork.oak.size[1];
    batch.begin();
    batch.put('oak', new Matrix4().makeScale(scale, scale, scale).setPosition(1.5, 0, 1.5), 0xffffff, 1, 'close');
    batch.end();
    function draw(hidden: boolean) {
      const fields = new Uint8Array(36),
        cells = fields.slice();
      for (let i = 0; i < 9; i++) {
        if (hidden && i !== 4) continue;
        writeGroundKind(cells, 4 * i, kind.forest);
        fields[4 * i] = fields[4 * i + 1] = 255;
      }
      ground.update({ width: 3, height: 3, cells, fields }, 0);
      renderer.render(scene, camera);
      const gl = renderer.getContext();
      const data = new Uint8Array(224 * 184 * 4);
      gl.readPixels(0, 0, 224, 184, gl.RGBA, gl.UNSIGNED_BYTE, data);
      const sum = (a: number, b: number) => {
        let n = 0;
        for (let i = a * 224 * 4; i < b * 224 * 4; i += 4) n += data[i] + data[i + 1] + data[i + 2];
        return n;
      };
      return [sum(0, 24), sum(99, 165)];
    }
    const full = [draw(false), draw(true), draw(false)];
    ground.setTier('single-sample');
    return [...full, draw(false), draw(true), draw(false)];
  } finally {
    batch.dispose();
    texture.dispose();
    ground.dispose();
    renderer.dispose();
  }
}
