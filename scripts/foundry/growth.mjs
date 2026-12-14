import { buttress, leader } from './bark.mjs';
import { Box3, Color, Vector3 } from 'three';
import { Sprays, angle, from } from './sprays.mjs';

import { frond, sprig, Branches } from './leaves.mjs';
import { fork, whorl } from './twigs.mjs';

import { closeModels } from './pieces.mjs';

// The donor trunks include short, capped limbs. Start the next fork
// inside the upper ring of the nearest limb.
function stemCaps(tree, height) {
  return tree.children
    .filter((m) => !m.userData.cluster)
    .map((m) => {
      const p = m.geometry.getAttribute('position');
      const h = new Box3().setFromObject(m, true).max.y;
      const tip = new Vector3(),
        v = new Vector3();
      let n = 0;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
        if (v.y >= h - 0.017 * height) {
          tip.add(v);
          n++;
        }
      }
      if (!n) throw new Error('Expected a trunk with a finite upper ring');
      return tip.divideScalar(n);
    });
}
function broadleaf(tree, kind, base, height, wood, fine) {
  const caps = kind === 'cedar' ? [] : stemCaps(tree, height);
  const clusters = tree.children.filter((m) => m.userData.cluster);
  for (const [i, mesh] of clusters.entries()) {
    const box = new Box3().setFromObject(mesh, true);
    const center = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    const hue = mesh.material.color.getHex();
    if (i === 0 && kind === 'elm') size.multiplyScalar(0.77);
    center.x = (center.x - base.x) * 0.947 + base.x;
    center.z = (center.z - base.z) * 0.947 + base.z;
    // The high forks of this elm lean east of the trunk.
    if (kind === 'elm') center.x += height * 0.061 * Math.max(0, (center.y - base.y) / height - 0.51) * 2;
    const a = Math.atan2(center.z - base.z, center.x - base.x);
    const w = size.x * 0.355,
      d = size.z * 0.369,
      h = size.y * 0.407;
    const start = caps.length
      ? caps.reduce((best, p) => (p.distanceToSquared(center) < best.distanceToSquared(center) ? p : best))
      : from(base, a, 0, height * 0.351);
    const elbow = start.clone().lerp(center, 0.58);
    elbow.y -= kind === 'cedar' ? 0.034 * height : 0.067 * start.distanceTo(center);
    const bark = kind === 'birch' ? 0xb1a18b : 0x65402b;
    wood.limb(start, elbow, height * 0.013, height * 0.009, bark, 3);
    wood.limb(elbow, center, height * 0.009, 0.003 * height, bark, 3);
    fork(fine, kind, i, elbow, center, w, h, d, height, hue);
    tree.remove(mesh);
  }
  if (kind === 'birch') {
    // Slender hanging shoots on the low spurs.
    for (const p of caps) {
      if (p.y > base.y + 0.45 * height) continue;
      const a = Math.atan2(p.z - base.z, p.x - base.x);
      sprig(
        fine,
        kind,
        p,
        from(p, a, 0.095 * height, -0.052 * height),
        a + 2 * Math.PI,
        7,
        0x648948,
        height * 0.085,
        0.345,
        true,
      );
    }
  }
}

// Scale the broad needle skirts inward and separate them into open
// whorls. Trunk, top and wind direction come from the source pine.
function spire(tree, kind, base, height, wood, fine) {
  const fir = kind === 'fir';
  const original = tree.children[1];
  const { position } = original.geometry.attributes;
  let highest = 0;
  for (let i = 1; i < position.count; i++) if (position.getY(i) > position.getY(highest)) highest = i;
  const peak = new Vector3().fromBufferAttribute(position, highest);
  const tip = fir ? 0x709165 : 0x759553;
  leader(tree.children[0], base, peak, height, wood);
  for (let level = 0; level < 8; level++) {
    const t = level / 8;
    const at = (fir ? 0.304 : 0.34) + t * (fir ? 0.646 : 0.63);

    const radius = height * (fir ? 0.163 : 0.164) * Math.pow(1 - t * 0.919, 0.44);
    const shadeAt = fir ? 0x224937 : 0x284633;
    const hue = new Color(shadeAt).lerp(new Color(tip), 0.11 + t * t * 0.87).getHex();
    for (let j = 0; j < 5; j++) {
      // Shoots in a whorl share a short length of stem but don't
      // emerge at a single height or a perfectly even azimuth.
      const phase = level * 4.341 + j * 3.791;
      const a = level * 1.939 + (j * 2 * Math.PI) / 5 + 0.162 * Math.sin(phase);
      const joint = base.clone().lerp(peak, at + 0.029 * Math.sin(2.21 * phase));
      const r = radius * (0.965 + 0.111 * Math.cos(a * 7));
      const tilt = (fir ? -0.51 : -0.228) + 0.671 * t + 0.358 * Math.sin(phase + 0.89 * level);
      whorl(fine, kind, joint, a, r, tilt, hue, level);
    }
  }
  // The current year's terminal shoots turn up around the leader.
  for (let i = 0; i < 6; i++) {
    const at = base.clone().lerp(peak, 0.839 + 0.02351 * i);
    const end = from(at, i * angle, height * (0.061 - 0.008 * i), height * (0.057 - 0.003 * i));
    frond(fine, kind, at, end, height * (0.049 - 0.005 * i), tip, i * angle);
  }
  tree.remove(original);
  // Center the picking frame on the leading shoot, independent of
  // the outermost twig on the longest branch.
  return base.clone().lerp(peak, 0.67);
}

const indices = (tree) =>
  tree.children.reduce((n, { geometry }) => n + (geometry.index ?? geometry.attributes.position).count, 0);
export function grow(trees) {
  for (const [kind, tree] of Object.entries(trees)) {
    tree.updateMatrixWorld(true);
    const bounds = new Box3().setFromObject(tree, true);
    const base = new Box3().setFromObject(tree.children[0], true).getCenter(new Vector3());
    base.y = bounds.min.y;
    const height = bounds.max.y - base.y;
    const wood = new Sprays(),
      fine = new Branches();
    let pivot;
    if (kind === 'pine' || kind === 'fir') pivot = spire(tree, kind, base, height, wood, fine);
    else broadleaf(tree, kind, base, height, wood, fine);
    if (!['pine', 'fir', 'birch'].includes(kind)) {
      const leader = bounds.getCenter(new Vector3()).lerp(base, 0.35);
      leader.y = base.y + 0.714 * height;
      const end = leader.clone();
      end.y += height * 0.11;
      const start = base.clone().lerp(end, 0.431);
      // Continue the bole through the open forks into a central spray.
      wood.limb(start, end, height * 0.032, height * 0.006, kind === 'oak' ? 0x72452a : 0x704628, 5);
      pivot = start.clone().lerp(end, 0.754);
      if (kind === 'oak')
        for (let i = 0; i < 6; i++) {
          const at = start.clone().lerp(end, 0.473 + i * 0.083);
          sprig(
            fine,
            kind,
            at,
            from(at, angle * i, height * 0.102, height * 0.051),
            i,
            8,
            0x659c44,
            height * 0.118,
            0.375,
            true,
          );
        }
      if (kind !== 'cedar' && kind !== 'oak') {
        const color = kind === 'maple' ? 0xd8842b : kind === 'elm' ? 0x5b8544 : 0x879747;
        // Around the tip the year's three new shoots turn toward the light.
        for (let i = 0; i < 3; i++) {
          const at = start.clone().lerp(end, 0.827 + 0.0865 * i);
          const to = from(at, i * angle, height * (0.063 + 0.009 * i), height * (0.106 - 0.021 * i));
          if (kind === 'elm') to.x += 0.059 * height;
          sprig(fine, kind, at, to, i + 0.97, 8, color, height * 0.106, 0.364, true);
        }
      }
    }
    const [roots, closeRoots] = buttress(tree.children[0], kind, base.y, height);
    wood.grow(tree);
    const detailed = tree.clone();
    detailed.add(closeRoots, fine.mesh());
    closeModels.set(tree, { model: detailed, pivot });
    tree.add(roots, fine.outline.mesh());
    const outline = indices(tree);
    tree.add(fine.sprays.mesh());
    tree.userData.canopy = [outline, indices(tree)];
  }
  return trees;
}
