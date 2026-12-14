import { uniformProps } from './regaliaProps.mjs';
import { crest, wings } from './feathers.mjs';
import { pendant, standard } from './badges.mjs';
// Small, high-contrast attachments for jobs and promotions. These are baked
// through the same 3d-maker geometry pipeline as every other rigid model.
import * as T from 'three';
import { basket, haft } from './workshop.mjs';
import { recipe } from './studio.mjs';
import { group, barrel, box, timber, team, wood, dark } from './joinery.mjs';

function tool(job) {
  const root = group();
  haft(root);
  if (job === 'building') {
    box(root, wood, 0, 0.676, 0, 0.204, 0.209, 0.379);
    for (const side of [-1, 1]) box(root, dark, 0, 0.676, side * 0.127, 0.219, 0.222, 0.044);
  } else if (job === 'chopping') {
    box(root, dark, 0, 0.653, 0.05, 0.108, 0.126, 0.21);
    box(root, 0xbfcbd4, 0, 0.645, 0.168, 0.076, 0.213, 0.112);
    box(root, 0xf6f1d8, 0, 0.645, 0.238, 0.047, 0.223, 0.038);
  } else {
    for (const sign of [-1, 1]) {
      timber(root, 0x6c7b89, [0, 0.674, 0], [0, 0.618, sign * 0.202], 0.081);
      timber(root, 0xbec4c7, [0, 0.618, sign * 0.202], [0, 0.528, sign * 0.319], 0.057);
    }
  }
  return root;
}

function bundle() {
  const r = group();
  barrel(r, 0, 0, 0, 0.618);
  box(r, team, 0, 0.218, 0, 0.414, 0.108, 0.415);
  return r;
}

// Keep the campfire's ember bed, palette and four lobes. Subdivide each cone
// along its own axis to curl in the rising air. At game scale the pale inner
// flame needs to break clear of the orange shoulders on both sides.
function fire() {
  const hearth = recipe('stone-campfire-clearing').getObjectByName('StoneCampfireClearing');
  const fire = group();
  const coals = hearth.children.find((m) => m.material?.name === 'Glowing embers').clone();
  coals.position.set(0, 0.108, 0);
  coals.scale.multiplyScalar(1.18);
  fire.add(coals);
  const lobes = hearth.children.filter(
    (m) => m.geometry?.type === 'ConeGeometry' && Math.hypot(m.position.x, m.position.z) < coals.scale.x,
  );
  if (lobes.length !== 4 || lobes[3].material.name !== 'Inner hearth flame') throw Error('Check the campfire recipe');
  for (const [i, source] of [...lobes, lobes[3]].entries()) {
    const { radius, height, radialSegments } = source.geometry.parameters;
    const geometry = new T.ConeGeometry(radius, height * 2, radialSegments, 5);
    const pos = geometry.attributes.position;
    const inner = i >= 3;
    const side = i === 2 || i === 4 ? -1 : 1;
    for (let v = 0; v < pos.count; v++) {
      const t = (pos.getY(v) / height + 1) / 2;
      const curl = Math.sin(t * 2 * Math.PI + i * 0.73);
      const width = 0.88 + 0.85 * Math.sin(t * Math.PI);
      pos.setXYZ(
        v,
        width * pos.getX(v) + radius * (0.39 * curl + t * side * (i ? 1.26 : 0.25)),
        pos.getY(v),
        width * pos.getZ(v) + radius * (0.28 * curl + 0.52 * t),
      );
    }
    geometry.computeVertexNormals();
    const tone = inner ? source.material.color : [0xff5917, 0xff8b18, 0xff7010][i];
    const tongue = new T.Mesh(geometry, new T.MeshBasicMaterial({ color: tone }));
    tongue.quaternion.copy(source.quaternion);
    tongue.position.copy(source.position);
    tongue.position.y = 0.11 + height;
    if (inner) tongue.position.z = side * 0.154;
    else {
      tongue.position.x *= 1.69;
      tongue.position.z *= 1.32;
    }
    fire.add(tongue);
  }
  return fire;
}

export function props() {
  return {
    flame: fire(),
    smoke: new T.Mesh(new T.IcosahedronGeometry(0.5), new T.MeshStandardMaterial({ color: 0x605957 })),
    mallet: tool('building'),
    hatchet: tool('chopping'),
    pick: tool('mining'),
    fruitBasket: basket(),
    featherFan: crest('fan'),
    plume: crest('plume'),
    wings: wings(),
    pennant: standard(),
    ...uniformProps(),
    bundle: bundle(),
    rank: pendant(),
  };
}
