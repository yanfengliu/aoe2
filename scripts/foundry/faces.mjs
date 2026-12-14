import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';

// Continuous painted surfaces for the studio bake. Each pair of triangles
// shares its diagonal. Across seams the packer also merges vertices that
// agree on their position, dye, colour and sky exposure.
const pigment = new Color();
const finish = new MeshStandardMaterial({ vertexColors: true });

export class Faces {
  #points = [];
  #colors = [];
  #index = [];

  triangle(tint, a, b, c) {
    const i = this.#points.length / 3;
    this.#points.push(...a, ...b, ...c);
    const { r, g, b: blue } = pigment.setHex(tint);
    for (let n = 0; n < 3; n++) this.#colors.push(r, g, blue);
    this.#index.push(i, i + 1, i + 2);
  }

  quad(tint, a, b, c, d, reverse = false) {
    const i = this.#points.length / 3;
    this.#points.push(...a, ...b, ...c, ...d);
    const { r, g, b: blue } = pigment.setHex(tint);
    for (let n = 0; n < 4; n++) this.#colors.push(r, g, blue);
    if (reverse) this.#index.push(i, i + 2, i + 1, i + 2, i, i + 3);
    else this.#index.push(i, i + 1, i + 2, i + 2, i + 3, i);
  }

  addTo(parent) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.#points, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.#colors, 3));
    geometry.setIndex(this.#index);
    geometry.computeVertexNormals();
    parent.add(new Mesh(geometry, finish));
  }
}
