import { expect, it, vi } from 'vitest';
import { Color, Matrix4, Scene, Vector3 } from 'three';
import type { UnitType } from '../../src/game/simulation/types';
import { artwork, type ArtworkId } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { unitModel } from '../../src/rendering/foundry/modelSelection';
import { addOutfit } from '../../src/rendering/foundry/outfit';
import { ModelBatch } from '../../src/rendering/foundry/ModelBatch';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { Finish } from '../../src/rendering/foundry/surfaceTypes';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

function fitting(type: UnitType, field: boolean) {
  const profile = unitVisualProfile(type)!;
  const id = unitModel(type, profile);
  const body = decodeArtwork(artwork[id], field ? 'field' : undefined, id);
  const atlas = new PoseAtlas(),
    batch = new ModelBatch(new Scene(), 'Outfit');
  const parts = new Map<ArtworkId, Matrix4>();
  const put = vi.spyOn(batch, 'put').mockImplementation((key, matrix) => {
    parts.set(key, matrix.clone());
    return undefined;
  });
  const rig = body.rig!;
  return {
    rig,
    geometry: body.geometry,
    atlas,
    parts,
    put,
    frame(t: number, act = 0) {
      parts.clear();
      atlas.write(0, rig, t, t, 1 - act, t, act, profile.mount !== 'none');
      addOutfit(batch, atlas, 0, new Matrix4(), rig, profile, id, 0xffffff, undefined, field);
    },
    dispose() {
      put.mockRestore();
      batch.dispose();
      atlas.dispose();
      body.geometry.dispose();
    },
  };
}

it('retains the Long Swordsman’s carried prop on the animated hand', () => {
  const view = fitting('long-swordsman', false);
  try {
    for (const action of [0, 1])
      for (let i = 0; i < 12; i++) {
        view.frame(i / 12, action);
        const piece = view.parts.get('sidearm');
        expect(piece).toBeDefined();
        const wrist = view.atlas.socket(0, view.rig, 'hand', new Matrix4());
        const local = wrist.invert().multiply(piece!);
        expect(new Vector3().setFromMatrixPosition(local).length()).toBeLessThan(0.19);
      }
  } finally {
    view.dispose();
  }
});

it.each(['plume', 'armet', 'featherFan'] as const)('models the individual feathers in %s', (id) => {
  const { geometry } = decodeArtwork(artwork[id], undefined, id);
  try {
    const { finish, heraldry } = geometry.attributes;
    const vanes = Array.from(finish.array).filter((v) => v === Finish.fur);
    expect(vanes.length).toBeGreaterThan(90);
    expect(Array.from(heraldry.array).some((v) => v > 0)).toBe(true);
  } finally {
    geometry.dispose();
  }
});

const mounts = [
  ['eagle-warrior', 'featherFan'],
  ['elite-eagle-warrior', 'featherFan'],
  ['plumed-archer', 'featherFan'],
  ['elite-plumed-archer', 'featherFan'],
  ['halberdier', 'plume'],
  ['arbalest', 'plume'],
  ['paladin', 'plume'],
  ['mangudai', 'plume'],
  ['elite-longbowman', 'crown'],
  ['cataphract', 'armet'],
  ['elite-samurai', 'plume'],
] as const;

it.each(mounts)('%s carries its %s in contact with the head or hat', (type, model) => {
  const { geometry } = decodeArtwork(artwork[model], undefined, model);
  const root = geometry.attributes.position;
  const p = new Vector3();
  try {
    for (const field of [true, false]) {
      const view = fitting(type, field);
      try {
        const { position, joints } = view.geometry.attributes;
        const cap = new Set(view.geometry.index!.array);
        for (const phase of [0.07, 0.56]) {
          view.frame(phase);
          const frame = view.parts.get(model);
          expect(frame).toBeDefined();
          const inverse = frame!.clone().invert();
          const edge = new Vector3();
          let distance = Infinity;
          for (const n of cap) {
            if (joints.getX(n) !== view.rig.sockets!.head[0]) continue;
            p.fromBufferAttribute(position, n);
            view.atlas.deform(0, p, joints.getX(n), joints.getY(n), joints.getZ(n));
            p.applyMatrix4(inverse);
            // At least one part of the hat or hair must reach the fitting. A nearby
            // point below the bottom edge would allow a visible air gap.
            if (p.y < 0 || p.y > 0.12) continue;
            for (let k = 0; k < root.count; k++) {
              if (root.getY(k) > 0.06) continue;
              distance = Math.min(distance, edge.fromBufferAttribute(root, k).distanceToSquared(p));
            }
          }
          expect(Math.sqrt(distance), type + ' ' + field).toBeLessThan(0.033);
        }
      } finally {
        view.dispose();
      }
    }
  } finally {
    geometry.dispose();
  }
});

it.each([
  'plume',
  'armet',
  'featherFan',
  'wings',
  'roundel',
  'hideCap',
  'headband',
  'northernCap',
  'courtCap',
  'desertWrap',
  'wolfHood',
  'jaguarHood',
] as const)('saves faces on the field view of %s without dropping the crest', (id) => {
  const full = decodeArtwork(artwork[id], undefined, id).geometry;
  const field = decodeArtwork(artwork[id], 'field', id).geometry;
  try {
    expect(field.index!.count).toBeLessThan(full.index!.count * 0.74);
    field.computeBoundingBox();
    full.computeBoundingBox();
    expect(field.boundingBox!.min.distanceTo(full.boundingBox!.min)).toBeLessThan(0.038);
    expect(field.boundingBox!.max.distanceTo(full.boundingBox!.max)).toBeLessThan(0.038);
  } finally {
    full.dispose();
    field.dispose();
  }
});

it.each(['elite-eagle-warrior', 'elite-plumed-archer'] as const)(
  'sets the %s standard against the back and off the crest',
  (type) => {
    const view = fitting(type, false);
    const flag = decodeArtwork(artwork.pennant).geometry;
    try {
      const attr = flag.attributes.position;
      let low = new Vector3(),
        high = new Vector3();
      for (let i = 0; i < attr.count; i++) {
        const p = new Vector3().fromBufferAttribute(attr, i);
        if (i === 0 || p.y < low.y) low = p;
        if (p.y > high.y) high = p;
      }
      for (const phase of [0.08, 0.29, 0.7]) {
        view.frame(phase);
        const socket = view.atlas.socket(0, view.rig, 'back', new Matrix4());
        const matrix = socket.invert().multiply(view.parts.get('pennant')!);
        const foot = low.clone().applyMatrix4(matrix),
          tip = high.clone().applyMatrix4(matrix);
        expect(Math.abs(foot.x)).toBeLessThan(0.14);
        expect(foot.z).toBeGreaterThan(-0.159);
        expect(foot.z).toBeLessThan(-0.045);
        expect(Math.abs(tip.x)).toBeGreaterThan(0.251);
      }
    } finally {
      view.dispose();
      flag.dispose();
    }
  },
);

const fittings = [
  ['militia', 'hideCap', Finish.leather],
  ['huskarl', 'northernCap', Finish.metal],
  ['woad-raider', 'headband', Finish.cloth],
  ['jaguar-warrior', 'jaguarHood', Finish.fur],
  ['berserk', 'wolfHood', Finish.fur],
  ['janissary', 'courtCap', Finish.cloth],
  ['mameluke', 'desertWrap', Finish.cloth],
  ['elite-mameluke', 'desertWrap', Finish.cloth],
] as const;

it.each(fittings)('keeps the %s eyes clear with %s seated on the head', (type, model, material) => {
  for (const field of [true, false]) {
    const view = fitting(type, field);
    const mesh = decodeArtwork(artwork[model], field ? 'field' : undefined, model).geometry;
    try {
      const { position, finish, heraldry } = mesh.attributes;
      const used = [...new Set(mesh.index!.array)];
      expect(used.filter((i) => finish.getX(i) === material).length).toBeGreaterThan(70);
      for (const phase of [0.08, 0.46, 0.79]) {
        view.frame(phase);
        const socket = view.atlas.socket(0, view.rig, 'head', new Matrix4());
        const local = socket.invert().multiply(view.parts.get(model)!);
        const points = used.map((i) => new Vector3().fromBufferAttribute(position, i).applyMatrix4(local));
        // Nothing crosses the face at either eye. The center strip of the
        // northern helm passes down the bridge of the nose.
        const eyes = type === 'janissary' || type === 'jaguar-warrior' ? 0.06 : model === 'desertWrap' ? 0.073 : 0.095;
        const overlap = points.some(
          (p) =>
            p.z > 0.095 && p.y < eyes + 0.008 && p.y > eyes - 0.009 && Math.abs(p.x) > 0.023 && Math.abs(p.x) < 0.064,
        );
        expect(overlap).toBe(false);
        expect(points.some((p) => p.y > 0.115 && p.y < 0.18 && Math.abs(p.x) < 0.093 && p.z > 0.095)).toBe(true);
        if (model === 'desertWrap' || model === 'courtCap') {
          const stud = points.filter(
            (p, j) =>
              heraldry.getX(used[j]) > 0.5 && p.z > (model === 'courtCap' ? 0.16 : 0.213) && Math.abs(p.x) < 0.02,
          );
          expect(stud.length).toBeGreaterThan(2);
        }
      }
    } finally {
      mesh.dispose();
      view.dispose();
    }
  }
});

const northern = [
  'militia',
  'huskarl',
  'elite-huskarl',
  'throwing-axeman',
  'elite-throwing-axeman',
  'berserk',
  'elite-berserk',
  'woad-raider',
  'elite-woad-raider',
] as const;

it.each(northern)('dresses %s from its profile and keeps the carried prop in the moving hand', (type) => {
  const profile = unitVisualProfile(type)!;
  for (const field of [true, false]) {
    const view = fitting(type, field);
    const tool = profile.signature === 'axe-bundle' ? 'hatchet' : 'sidearm';
    const { origin, size } = artwork[tool];
    const center = new Vector3(0, tool === 'hatchet' ? 0.165 : 0.128, -origin[2] - size[2] / 2);
    const anchor = view.rig.sockets!.hand;
    const palm = new Vector3().fromArray(anchor, 13).add(new Vector3(-0.081, -0.026, 0));
    try {
      for (const action of [0, 1])
        for (let i = 0; i < 8; i++) {
          view.frame(i / 8, action);
          expect(view.parts.has('roundel')).toBe(profile.shield === 'round');
          expect(view.parts.has('sidearm')).toBe(tool === 'sidearm');
          expect(view.parts.has('hatchet')).toBe(tool === 'hatchet');
          const prop = view.parts.get(tool);
          expect(prop).toBeDefined();
          const grip = palm.clone();
          view.atlas.deform(0, grip, anchor[0], anchor[0], 0);
          expect(center.clone().applyMatrix4(prop!).distanceTo(grip)).toBeLessThan(0.006);
        }
    } finally {
      view.dispose();
    }
  }
});

const wearers = [
  ['man-at-arms', 'sidearm', 1],
  ['long-swordsman', 'sidearm', 1],
  ['jaguar-warrior', 'jade', 1],
  ['elite-jaguar-warrior', 'jade', 1],
  ['eagle-warrior', 'jade', 1],
  ['samurai', 'lacquer', 1],
  ['elite-samurai', 'lacquer', 1],
  ['teutonic-knight', 'courtSteel', 1.175],
  ['two-handed-swordsman', 'courtSteel', 1.074],
] as const;
it.each(wearers)('keeps the %s accessory centered inside the hand at both detail levels', (type, model, scale) => {
  for (const field of [true, false]) {
    const view = fitting(type, field);
    try {
      const anchor = view.rig.sockets!.hand;
      const palm = new Vector3().fromArray(anchor, 13).addScaledVector(new Vector3(-0.081, -0.026, 0), scale);
      for (const action of [0, 1])
        for (let i = 0; i < 10; i++) {
          view.frame(i / 10, action);
          const part = view.parts.get(model);
          expect(part, model).toBeDefined();
          const { origin, size } = artwork[model];
          const at = new Vector3(0, 0.128, -origin[2] - size[2] / 2).applyMatrix4(part!);
          const grip = palm.clone();
          view.atlas.deform(0, grip, anchor[0], anchor[0], 0);
          expect(at.distanceTo(grip)).toBeLessThan(0.006);
        }
    } finally {
      view.dispose();
    }
  }
});
it.each(['sidearm', 'courtSteel', 'jade', 'lacquer', 'quiver'] as const)(
  'centers the %s without the display stand and retains its trim',
  (model) => {
    expect(artwork[model]).toBeDefined();
    const { origin, size } = artwork[model];
    expect(Math.abs(origin[0] + size[0] / 2)).toBeLessThan(0.005);
    expect(size[0]).toBeLessThan(0.28);
    const high = decodeArtwork(artwork[model], undefined, model).geometry;
    const low = decodeArtwork(artwork[model], 'field', model).geometry;
    try {
      expect(low.index!.count).toBeLessThan(high.index!.count * 0.55);
      for (const mesh of [high, low]) {
        const { position, finish } = mesh.attributes;
        const materials = new Set(finish.array);
        expect(materials.has(Finish.gold)).toBe(true);
        expect(materials.has(Finish.leather)).toBe(true);
        if (model === 'quiver') {
          expect(materials.has(Finish.bristle)).toBe(true);
          continue;
        }
        const points = [];
        for (let i = 0; i < position.count; i++) {
          if (position.getY(i) > 0.055 && position.getY(i) < 0.2)
            points.push(Math.hypot(position.getX(i), position.getZ(i) + origin[2] + size[2] / 2));
        }
        expect(points.length).toBeGreaterThan(5);
        expect(Math.max(...points)).toBeLessThan(0.024);
      }
    } finally {
      high.dispose();
      low.dispose();
    }
  },
);

it.each([
  'archer',
  'longbowman',
  'plumed-archer',
  'elite-longbowman',
  'cavalry-archer',
  'heavy-cavalry-archer',
  'mangudai',
  'skirmisher',
  'chu-ko-nu',
] as const)('keeps the case on the back of the %s while moving', (type) => {
  for (const field of [true, false]) {
    const view = fitting(type, field);
    const { position, joints } = view.geometry.attributes;
    const point = new Vector3();
    try {
      for (let i = 0; i < 8; i++) {
        view.frame(i / 8, i % 2);
        const part = view.parts.get('quiver');
        expect(part).toBeDefined();
        const inverse = part!.clone().invert();
        let nearest = Infinity;
        for (let j = 0; j < position.count; j++) {
          point.fromBufferAttribute(position, j);
          view.atlas.deform(0, point, joints.getX(j), joints.getY(j), joints.getZ(j));
          point.applyMatrix4(inverse);
          if (point.y > 0.025 && point.y < 0.49 && point.z > 0)
            nearest = Math.min(nearest, Math.hypot(point.x, point.z));
        }
        // The leather shell has a radius of 0.11 in its local frame.
        expect(nearest).toBeLessThan(0.148);
      }
    } finally {
      view.dispose();
    }
  }
});

it.each(['archer', 'longbowman', 'elite-longbowman'] as const)(
  'retains distinct dress on the %s with a shared leather case',
  (type) => {
    for (const field of [true, false]) {
      const view = fitting(type, field);
      try {
        view.frame(0.53);
        expect(view.parts.has('quiver')).toBe(true);
        expect(unitModel(type, unitVisualProfile(type)!)).toBe(type === 'archer' ? 'archer' : 'longbow');
        expect(view.put.mock.calls.filter(([id]) => id === 'quiver')).toHaveLength(1);
        expect('greenMantle' in artwork).toBe(false);
        expect(view.parts.has('crown')).toBe(type === 'elite-longbowman');
      } finally {
        view.dispose();
      }
    }
  },
);

it.each(['chu-ko-nu', 'elite-chu-ko-nu', 'crossbowman', 'arbalest', 'conquistador', 'elite-conquistador'] as const)(
  'carries exactly one case without a fixed hip copy on the %s',
  (type) => {
    const large = type === 'chu-ko-nu' || type === 'elite-chu-ko-nu';
    for (const field of [true, false]) {
      const view = fitting(type, field);
      try {
        const { color, position: p } = view.geometry.attributes;
        const tint = new Color();
        // Inspect the body as well as the separately submitted accessories.
        // The imported case runs diagonally below the left belt loop.
        const leather = new Set([0x7d5c46, 0x5c4434, 0xa38763, 0xd9d5cc]);
        let fixed = 0;
        for (const i of new Set(view.geometry.index!.array)) {
          if (
            p.getX(i) > 0.18 &&
            p.getX(i) < 0.27 &&
            p.getY(i) > 0.59 &&
            p.getY(i) < 0.81 &&
            leather.has(tint.fromBufferAttribute(color, i).getHex())
          )
            fixed++;
        }
        expect(fixed).toBe(0);
        for (const act of [0, 1]) {
          view.put.mockClear();
          view.frame(0.31, act);
          const cases = view.put.mock.calls.map((c) => c[0]).filter((id) => id === 'quiver' || id === 'beltCase');
          expect(cases).toEqual([large ? 'quiver' : 'beltCase']);
        }
      } finally {
        view.dispose();
      }
    }
  },
);

it.each(['monk', 'missionary'] as const)('retains one gilt pendant on the moving chest of the %s', (type) => {
  for (const field of [true, false]) {
    const outfit = fitting(type, field);
    try {
      for (const t of [0.08, 0.368, 0.592, 0.833]) {
        outfit.put.mockClear();
        outfit.frame(t);
        const pieces = outfit.put.mock.calls.filter(([id]) => id === 'rank');
        expect(pieces).toHaveLength(1);
        const frame = outfit.atlas
          .socket(0, outfit.rig, 'back', new Matrix4())
          .invert()
          .multiply(outfit.parts.get('rank')!);
        expect(Math.abs(frame.elements[12])).toBeLessThan(0.01);
        expect(frame.elements[14]).toBeGreaterThan(0.14);
        expect(frame.elements[14]).toBeLessThan(0.201);
        expect(frame.elements[13]).toBeGreaterThan(-0.08);
      }
    } finally {
      outfit.dispose();
    }
  }
});

it.each([true, false])(
  'clears the back of the woven hat through the Chu Ko Nu stride and action (field %s)',
  (field) => {
    const actor = fitting('chu-ko-nu', field);
    const mesh = decodeArtwork(artwork.quiver, field ? 'field' : undefined).geometry;
    try {
      const { position: p } = mesh.attributes;
      const h = actor.rig.sockets!.head[0];
      const frame = new Matrix4(),
        q = new Vector3();
      let closest = Infinity;
      for (const act of [0, 0.5, 1])
        for (let k = 0; k < 32; k++) {
          actor.frame(k / 32, act);
          actor.atlas.joint(0, h, frame).invert().multiply(actor.parts.get('quiver')!);
          for (const index of new Set(mesh.index!.array)) {
            q.fromBufferAttribute(p, index).applyMatrix4(frame);
            // Hat rim in the bind frame, including the dipped rear seam.
            const gap = Math.max(1.53 - q.y, Math.hypot(q.x, q.z + 0.04) - 0.252);
            closest = Math.min(gap, closest);
          }
        }
      expect(closest).toBeGreaterThan(0.01);
    } finally {
      mesh.dispose();
      actor.dispose();
    }
  },
);
