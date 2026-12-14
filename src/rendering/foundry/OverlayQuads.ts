import {
  DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, type Scene, type ShaderMaterial,
} from 'three';

// A single draw per layer. Each instance owns one vec4 in each named
// attribute. Grow all the streams together and upload only the live rows.
export class OverlayQuads {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor(scene: Scene, name: string, order: number, material: ShaderMaterial, private readonly fields: string[]) {
    this.mesh = new Mesh(this.geometry(32), material);
    this.mesh.visible = false;
    this.mesh.name = name;
    this.mesh.renderOrder = order;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  private geometry(capacity: number): InstancedBufferGeometry {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const name of this.fields) {
      g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage));
    }
    g.instanceCount = 0;
    return g;
  }

  get count(): number {
    return this.mesh.geometry.instanceCount;
  }

  begin(): void {
    this.mesh.geometry.instanceCount = 0;
  }

  next(): number {
    const index = this.count;
    const g = this.mesh.geometry;
    if (index === g.getAttribute(this.fields[0]!).count) {
      const next = this.geometry(index * 2);
      for (const name of this.fields) next.getAttribute(name).array.set(g.getAttribute(name).array);
      this.mesh.geometry = next;
      g.dispose();
    }
    this.mesh.geometry.instanceCount = index + 1;
    return index;
  }

  end(): void {
    this.mesh.visible = this.count > 0;
    if (!this.mesh.visible) return;
    for (const name of this.fields) {
      const attr = this.mesh.geometry.getAttribute(name) as InstancedBufferAttribute;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, this.count * 4);
      attr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
