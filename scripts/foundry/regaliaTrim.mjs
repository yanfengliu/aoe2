import { Color, Vector3 } from 'three';
import { recipe } from './studio.mjs';
const { sin, cos } = Math;
const welt = 0x4c2d20,
  brown = 0x79442b,
  stitch = 0xbf8a57,
  brass = 0xc69e58;

export function belt(g, p, finish) {
  const width = p.lean ? 0.929 : p.scale;
  const rows = [
    [-38, 190, 134, welt],
    [-37, 205, 148, welt],
    [-30, 203, 148, stitch],
    [-26, 203, 148, brown],
    [16, 198, 144, brown],
    [20, 198, 145, stitch],
    [24, 197, 145, welt],
    [25, 178, 127, welt],
  ];
  g.strip(rows.length, 20, (i, t) => {
    const [dy, w, h, c] = rows[i];
    const y = p.waist + dy - 5 * cos(t) + 7 * sin(t);
    return g.point(sin(t) * w * width, y, p.depth(y) + h * cos(t) * width, c, p.spine(y));
  });
  finish('leather');
  const y = p.waist - 13,
    z = p.depth(y) + 149 * width;
  const points = [
    [-36, 27],
    [33, 27],
    [33, -27],
    [-36, -27],
    [-36, 27],
    [33, 27],
  ];
  g.tube(
    'Hips',
    brass,
    points.map(([x, u]) => [x, y + u, z - 1, 6]),
    6,
  );
  g.tube(
    'Hips',
    brass,
    [
      [-33, y, z - 3, 5],
      [8, y, z + 6, 5],
      [22, y + 2, z + 3, 3],
    ],
    5,
  );
  finish('gold');
}

// Keep the hardware of the cloak and the paired straps, flap and
// bevelled leather of the satchel. Drop the studio stands and props.
// Remove the studio display transform so a costume can fit the part to its own joint.
export function studioPart(id, name) {
  const part = recipe(id).getObjectByName(name);
  part.removeFromParent();
  part.position.set(0, 0, 0);
  part.rotation.set(0, 0, 0);
  return part;
}

export function studioPiece(g, model, joint, adapt) {
  model.updateMatrixWorld(true);
  const q = new Vector3();
  model.traverse((m) => {
    if (!m.isMesh) return;
    const convert = adapt(m, m.material.color.getHex());
    if (!convert) return;
    const {
      index,
      attributes: { position },
    } = m.geometry;
    const points = [];
    for (let i = 0; i < position.count; i++) {
      q.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld);
      const [x, y, z, c] = convert(q);
      points.push(g.point(x, y, z, c, joint));
    }
    const at = (i) => points[index ? index.getX(i) : i];
    for (let i = 0; i < (index?.count ?? position.count); i += 3) g.face(at(i), at(i + 1), at(i + 2));
  });
}

function purse(g, p, finish, side) {
  const bag = recipe('leather-medic-satchel');
  const theta = side * 0.84;
  const u = sin(theta),
    v = cos(theta),
    d = p.scale;
  const cy = p.waist - 57;
  for (const metal of [false, true]) {
    studioPiece(g, bag, 'Hips', (m, paint) => {
      const seam = m.geometry.type === 'BoxGeometry' && m.position.z > 0.23 && m.position.z < 0.3;
      const leather = paint === 0x7a3c28;
      if (!(leather || (seam && [0x2d3336, 0x9aaba9].includes(paint))) || metal !== (paint === 0x9aaba9)) return;
      const tint = metal ? brass : leather ? (m.parent.name === 'BagLid' ? 0x865338 : brown) : welt;
      return (q) => {
        const x = (q.x + 0.04) * 158,
          z = q.z * 128;
        const y = (q.y - 0.4) * 174 - (m.parent.name === 'BagLid' ? 8 : 0);
        return [220 * d * u + x * v + z * u, cy + y, p.depth(cy) + 165 * d * v + z * v - x * u, tint];
      };
    });
    finish(metal ? 'gold' : 'leather');
  }
}

export function clasp(g, p, finish) {
  if (p.broad) purse(g, p, finish, 1);
  if (!p.lean) purse(g, p, finish, -1);
  if (p.horse) return;
  const pin = recipe('royal-heraldic-cape').getObjectByName('CapeClasp');
  studioPiece(g, pin, 'Spine2', (_m, paint) => (q) => {
    const x = q.x * (p.broad ? 348 : 309) * p.scale;
    const y = p.shoulder - 51 + (q.y - 1.34) * 294;
    const z = p.depth(y) + p.scale * (151 + (q.z - 0.25) * 307 - 0.00164 * x * x);
    return [x, y, z, paint === 0x3e878e ? 0x28666c : brass];
  });
  finish('gold');
}

// Bring a retained costume mesh into the millimetre frame of the new
// anatomy. Preserve the source colors for both indexed and loose triangles.
export function handPiece(g, root, name, joint, swatch = (c) => c) {
  const piece = root.getObjectByName(name);
  const { position, color } = piece.geometry.attributes;
  const indices = piece.geometry.index;
  const v = new Vector3(),
    tint = new Color();
  for (let i = 0; i < (indices?.count ?? position.count); i += 3) {
    const tri = [];
    for (let k = i; k < i + 3; k++) {
      const vertex = indices ? indices.getX(k) : k;
      v.fromBufferAttribute(position, vertex).applyMatrix4(piece.matrixWorld);
      const paint = color
        ? tint.fromBufferAttribute(color, vertex).multiply(piece.material.color).getHex()
        : piece.material.color.getHex();
      tri.push(g.point(v.x * 1000, v.y * 1000, v.z * 1000, swatch(paint), joint));
    }
    g.face(...tri);
  }
}
