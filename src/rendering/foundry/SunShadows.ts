import { DirectionalLight, PCFShadowMap, WebGLRenderer, type Mesh, type Scene } from 'three';
import type { AoeVoxelCameraView } from '../voxel/aoeCameraSync';
import { isCpuRasteriser } from '../voxel/aoeDeGroundTier';

/** Share the runtime sun between textured ground and opaque models.
 * Software and adapters without
 * native shadow support retain the much cheaper baked profile projection. */
export class SunShadows {
  private light?: DirectionalLight;
  private casters = -1;
  private x = NaN;
  private z = NaN;
  private half = 0;
  private active = false;

  get enabled(): boolean {
    return this.active;
  }

  select(scene: Scene, renderer: unknown, ground: Mesh, rasteriser: string | null, natural: boolean): boolean {
    const sun = scene.getObjectByName('voxel-daylight-sun');
    if (!(renderer instanceof WebGLRenderer) || !(sun instanceof DirectionalLight)) return false;
    const on = natural && !!rasteriser && !isCpuRasteriser(rasteriser);
    if (this.light && this.light !== sun) this.dispose();
    this.active = on;
    this.light = sun;
    renderer.shadowMap.enabled = on;
    sun.castShadow = ground.receiveShadow = on;
    if (!on) return false;
    renderer.shadowMap.type = PCFShadowMap;
    const shadow = sun.shadow;
    shadow.mapSize.set(2048, 2048);
    shadow.intensity = 0.71;
    shadow.radius = 1.28;
    shadow.bias = -0.00016;
    shadow.autoUpdate = false;
    shadow.camera.near = 0.25;
    shadow.camera.far = 128;
    this.half = 0; // reconfigure even after context restoration
    return true;
  }

  update(view: AoeVoxelCameraView, casters: number): void {
    if (!this.active || !this.light) return;
    const { x, z } = view.center;
    // The ground camera sees a diamond in map coordinates. The sun is
    // nearly parallel to its diagonal. Include off-screen roofs at the rim.
    const half = Math.ceil((0.8 * Math.max(view.width / 64, view.height / 32)) / view.zoom + 5);
    if (casters === this.casters && this.half === half && x === this.x && z === this.z) return;
    const shadow = this.light.shadow;
    if (half !== this.half) {
      const c = shadow.camera;
      c.top = c.right = half;
      c.bottom = c.left = -half;
      c.updateProjectionMatrix();
      this.half = half;
    }
    this.x = x;
    this.z = z;
    this.casters = casters;
    shadow.needsUpdate = true;
  }

  dispose(): void {
    if (this.light) {
      this.light.castShadow = false;
      this.light.shadow.dispose();
    }
    this.active = false;
    this.light = undefined;
    this.casters = -1;
  }
}
