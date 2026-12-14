import { Color, Vector2, WebGLRenderTarget, type Camera, type Texture, type WebGLRenderer } from 'three';
import { ModelBatch } from './ModelBatch';

/** The terrain draws the image, never the geometry below it. Render just
 * the visible coastal instances, with the same matrices and camera as
 * the main view. This also keeps the mirror out of picking and shadows. */
export class WaterReflections extends ModelBatch {
  private target?: WebGLRenderTarget;
  private readonly size = new Vector2();
  private readonly clear = new Color();

  constructor() {
    super(null, 'reflections', { surface: 'reflection' });
    this.mesh.scale.y = -1;
  }

  draw(renderer: WebGLRenderer, camera: Camera, pixel: Vector2): Texture | null {
    pixel.set(0, 0);
    if (!this.count) return null;
    const previous = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace();
    const level = renderer.getActiveMipmapLevel();
    const { x, y } = previous ? this.size.set(previous.width, previous.height) : renderer.getDrawingBufferSize(this.size);
    if (!x || !y) return null;
    const ratio = Math.min(.5, 1280 / Math.max(x, y));
    const w = Math.ceil(x * ratio), h = Math.ceil(y * ratio);
    if (!this.target) this.target = new WebGLRenderTarget(w, h);
    else this.target.setSize(w, h);

    // This runs from the ground's onBeforeRender. Count both passes in
    // the outer frame and leave the caller's framebuffer and clear state intact.
    const reset = renderer.info.autoReset, auto = renderer.autoClear;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clear);
    try {
      renderer.info.autoReset = renderer.autoClear = false;
      renderer.setRenderTarget(this.target);
      renderer.setClearColor(0, 0);
      renderer.clear(true, true, false);
      renderer.render(this.mesh, camera);
      pixel.set(1 / x, 1 / y);
      return this.target.texture;
    } finally {
      renderer.setRenderTarget(previous, face, level);
      renderer.setClearColor(this.clear, alpha);
      renderer.info.autoReset = reset;
      renderer.autoClear = auto;
    }
  }

  override dispose(): void {
    this.target?.dispose();
    this.target = undefined;
    super.dispose();
  }
}
