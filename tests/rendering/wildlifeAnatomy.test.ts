import { Color, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';

it('gives the boar an unspotted coat, high shoulders and a narrow snout', () => {
  const { geometry } = decodeArtwork(artwork.boar);
  try {
    const { position: p, color } = geometry.attributes;
    const tint = new Color();
    let shoulder = 0,
      rump = 0,
      nose = 0,
      pepper = 0,
      bristles = 0;
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)),
        y = p.getY(i),
        z = p.getZ(i);
      if (z < -0.24) rump = Math.max(rump, y);
      if (z > 0.02 && z < 0.36) shoulder = Math.max(shoulder, y);
      // Measure the snout in front of the outer curve of the tusks.
      if (z > 0.81) nose = Math.max(nose, x);
      if (z < 0.39 && y > 0.56) {
        const c = tint.fromBufferAttribute(color, i).getHex();
        if (c === 0x45261e || c === 0x2a1c1a) pepper++;
        if (y > 0.94) bristles++;
      }
    }
    expect(pepper).toBe(0);
    expect(bristles).toBeGreaterThan(300);
    expect(shoulder - rump).toBeGreaterThan(0.081);
    expect(nose).toBeGreaterThan(0.075);
    expect(nose).toBeLessThan(0.15);
  } finally {
    geometry.dispose();
  }
});

it('gives the wool a fitted collar and keeps the team dye off the rest of the coat', () => {
  const { geometry } = decodeArtwork(artwork.sheep);
  try {
    const { position, heraldry } = geometry.attributes;
    let dye = 0,
      wool = 0,
      stray = 0;
    for (let i = 0; i < position.count; i++) {
      const z = position.getZ(i);
      if (heraldry.getX(i) > 0) {
        dye++;
        if (z < 0.16 || z > 0.35) stray++;
      } else if (position.getY(i) > 0.48 && z < 0.156) wool++;
    }
    expect(stray).toBe(0);
    expect(dye).toBeGreaterThan(75);
    expect(wool).toBeGreaterThan(1200);
  } finally {
    geometry.dispose();
  }
});

it('gives each side of the rack a branched crown above the ears', () => {
  const { geometry } = decodeArtwork(artwork.deer);
  const { position } = geometry.attributes;
  try {
    for (const side of [-1, 1]) {
      let sweep = 0,
        crown = 0;
      const depth = [];
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i) * side,
          y = position.getY(i),
          z = position.getZ(i);
        if (x <= 0 || y < 1.79) continue;
        sweep = Math.max(sweep, x);
        if (y > 2.055) crown++;
        if (y > 1.868) depth.push(z);
      }
      expect(sweep).toBeGreaterThan(0.46);
      expect(crown).toBeGreaterThan(30);
      expect(Math.max(...depth) - Math.min(...depth)).toBeGreaterThan(0.166);
    }
  } finally {
    geometry.dispose();
  }
});

it('gives the wolf a full trailing brush with a dark tip', () => {
  const { geometry } = decodeArtwork(artwork.wolf);
  const { position, color } = geometry.attributes;
  const c = new Color();
  try {
    let darkTip = 0;
    for (let k = 0; k < position.count; k++) {
      if (position.getZ(k) < -0.707 && position.getY(k) < 0.423 && c.fromBufferAttribute(color, k).r < 0.061) darkTip++;
    }
    expect(darkTip).toBeGreaterThan(12);
  } finally {
    geometry.dispose();
  }
});

it.each(['boar', 'sheep', 'deer', 'wolf'] as const)(
  'keeps the %s planted and the coat attached across a complete stride',
  (id) => {
    const { geometry, rig } = decodeArtwork(artwork[id]);
    const { position, joints } = geometry.attributes;
    const atlas = new PoseAtlas();
    const v = new Vector3();
    try {
      let reach = 0,
        lowest = Infinity,
        highest = -Infinity,
        muzzlePitch = -Infinity;
      for (let k = 0; k < 24; k++) {
        const t = k / 24;
        atlas.write(0, rig!, t, t, 1, 0, 0, false);
        let foot = Infinity,
          nose = -Infinity,
          eye = -Infinity;
        for (let i = 0; i < position.count; i++) {
          v.fromBufferAttribute(position, i);
          const bindZ = v.z,
            bindY = v.y;
          atlas.deform(0, v, joints.getX(i), joints.getY(i), joints.getZ(i));
          if (id === 'sheep') {
            if (bindZ > 0.75) nose = Math.max(nose, v.y);
            if (bindZ > 0.59 && bindZ < 0.64 && bindY > 0.6 && bindY < 0.655) eye = Math.max(eye, v.y);
          }
          foot = Math.min(v.y, foot);
          reach = Math.max(reach, v.length());
        }
        if (id === 'sheep') muzzlePitch = Math.max(muzzlePitch, nose - eye);
        lowest = Math.min(lowest, foot);
        highest = Math.max(highest, foot);
      }
      if (id === 'sheep') expect(muzzlePitch).toBeLessThan(-0.063);
      expect(reach).toBeLessThan(id === 'deer' ? 2.42 : 1.47);
      expect(lowest).toBeGreaterThan(-0.054);
      expect(highest).toBeLessThan(0.065);
    } finally {
      geometry.dispose();
      atlas.dispose();
    }
  },
);
