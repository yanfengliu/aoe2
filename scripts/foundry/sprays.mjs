import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, Vector3 } from 'three';

// Open-ended, tapered branches, root buttresses and ridges on the trunk.
const foliage = new MeshStandardMaterial({ vertexColors: true });
export const angle = Math.PI * (3 - Math.sqrt(5));
export const from = (c, a, r, h) => new Vector3(c.x + r * Math.cos(a), c.y + h, c.z + r * Math.sin(a));

export class Sprays {
  #points = [];
  #colours = [];
  #index = [];

  #point(p, tint, exposure = 1) {
    const colour = new Color(tint).multiplyScalar(exposure);
    this.#points.push(p.x, p.y, p.z);
    this.#colours.push(colour.r, colour.g, colour.b);
    return this.#points.length / 3 - 1;
  }

  patch(tint, a, b, c, d, reverse = false) {
    const i = this.#point(a, tint);
    this.#point(b, tint, 0.85);
    this.#point(c, tint);
    this.#point(d, tint, 1.1);
    if (reverse) this.#index.push(i, i + 2, i + 1, i, i + 3, i + 2);
    else this.#index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  // Open ends are buried in a trunk or a leaf fan. Choose a transverse
  // frame even for vertical stems, then taper from base to tip.
  limb(a, b, radius, tip, tint, sides = 4) {
    const axis = b.clone().sub(a).normalize();
    const u = new Vector3(0, 0, 1);
    if (Math.abs(axis.z) > 0.92) u.set(1, 0, 0);
    u.cross(axis).normalize();
    const v = axis.clone().cross(u);
    const start = this.#points.length / 3;
    for (let i = 0; i < sides; i++) {
      const turn = (i * 2 * Math.PI) / sides;
      const r = u.clone().multiplyScalar(Math.cos(turn)).addScaledVector(v, Math.sin(turn));
      const x = this.#point(a.clone().addScaledVector(r, radius), tint, i === 0 ? 0.77 : 0.95);
      this.#point(b.clone().addScaledVector(r, tip), tint);
      const next = start + 2 * ((i + 1) % sides);
      this.#index.push(x, next, x + 1, next, next + 1, x + 1);
    }
  }

  grow(tree) {
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(this.#points, 3));
    shape.setAttribute('color', new Float32BufferAttribute(this.#colours, 3));
    shape.setIndex(this.#index);
    shape.computeVertexNormals();
    tree.add(new Mesh(shape, foliage));
  }
}
