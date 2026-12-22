import { describe, expect, it } from 'vitest';
import { Box3, Matrix4, Scene, Vector3 } from 'three';

import type { UnitType } from '../../src/game/simulation/types';
import { ALL_UNIT_TYPES } from '../../src/input/unitTypeMap';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { unitModel, mountModel, workTool } from '../../src/rendering/foundry/modelSelection';
import { addOutfit } from '../../src/rendering/foundry/outfit';
import { ModelBatch } from '../../src/rendering/foundry/ModelBatch';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

function identity(id: UnitType) {
  const p = unitVisualProfile(id)!;
  return unitModel(id, p);
}

describe('visible role distinctions in the Foundry roster', () => {
  it('keeps each ship legible both end-on and broadside at game scale', () => {
    const hulls = new Set<string>();
    for (const type of Object.keys(ALL_UNIT_TYPES) as UnitType[]) {
      const profile = unitVisualProfile(type)!;
      if (profile.role !== 'ship') continue;
      const id = identity(type);
      hulls.add(id);
      const [beam, height, length] = artwork[id].size;
      expect(beam / length, id).toBeGreaterThan(.30);
      expect(height / length, id).toBeGreaterThan(.35);
    }
    expect(hulls.size).toBeGreaterThan(8);
  });

  it('dresses line infantry, archers, heavy cavalry, and cargo vessels separately', () => {
    const lines: UnitType[][] = [
      ['militia', 'man-at-arms', 'long-swordsman', 'champion', 'samurai', 'teutonic-knight'],
      ['spearman', 'archer', 'crossbowman', 'hand-cannoneer'],
      ['war-wagon', 'cavalry-archer', 'knight', 'scout'],
      ['fishing-ship', 'transport-ship', 'galleon', 'longboat', 'war-galley'],
    ];
    for (const line of lines) {
      expect(new Set(line.map(identity)).size).toBe(line.length);
    }
    expect(mountModel(unitVisualProfile('scout')!)).toBe('horse');
    expect(mountModel(unitVisualProfile('paladin')!)).toBe('barded');
  });

  it('provides a full rig and a seated pose to each character that rides', () => {
    const checked = new Set<string>();
    for (const type of Object.keys(ALL_UNIT_TYPES) as UnitType[]) {
      const key = identity(type);
      const p = unitVisualProfile(type)!;
      const model = artwork[key];
      expect(model, type).toBeTruthy();
      if (p.role === 'ship' || p.role === 'siege' || key === 'warWagon') {
        expect(model.rig, type).toBeUndefined();
        continue;
      }
      expect(model.rig, type).toBeDefined();
      if (p.mount !== 'none') {
        expect(model.rig!.ride, type).toBeDefined();
        expect(artwork[mountModel(p)!].rig, type).toBeDefined();
      }
      checked.add(key);
    }
    expect(checked.size).toBeGreaterThanOrEqual(14);
  });

  it('keeps the head above the chest and the full action continuous at the loop seam on every human rig', () => {
    const atlas = new PoseAtlas();
    let count = 0;
    for (const [id, model] of Object.entries(artwork)) {
      if (!model.rig?.action) continue;
      count++;
      const { rig, geometry } = decodeArtwork(model);
      const position = (key: 'head' | 'back' | 'hand' | 'left') =>
        new Vector3().setFromMatrixPosition(atlas.socket(0, rig!, key, new Matrix4()));
      atlas.write(0, rig!, 0, 0, 0, 0, 0, false);
      const height = position('head').y;
      const upper = height - position('back').y;
      let previous: Vector3[] = [];
      for (let frame = 0; frame <= 20; frame++) {
        atlas.write(0, rig!, 0, 0, 0, frame / 20, 1, false);
        const pose = [position('head'), position('hand'), position('left')];
        const label = id + ' at ' + frame / 20;
        expect(pose[0].y - position('back').y, label).toBeGreaterThan(upper * 0.65);
        expect(pose[0].y, label).toBeGreaterThan(height * 0.8);
        previous.forEach((joint, i) => {
          expect(pose[i].distanceTo(joint) / height, label).toBeLessThan(i === 0 ? 0.09 : 0.17);
        });
        previous = pose;
      }
      geometry.dispose();
    }
    expect(count).toBeGreaterThanOrEqual(18);
    atlas.dispose();
  });

  it('lifts and lowers the working hand while the basket arm stays low', () => {
    const atlas = new PoseAtlas();
    for (const id of ['villager', 'farmer', 'matron'] as const) {
      const { rig, geometry } = decodeArtwork(artwork[id]);
      const height = (name: 'head' | 'left' | 'hand') => atlas.socket(0, rig!, name, new Matrix4()).elements[13];
      atlas.write(0, rig!, 0, 0, 0, 0, 0, false);
      const head = height('head');
      const hand = id === 'matron' ? 'left' : 'hand';
      const swing: number[] = [];
      for (let i = 0; i < 20; i++) {
        atlas.write(0, rig!, 0, 0, 0, i / 20, 1, false);
        swing.push(height(hand) / head);
        if (id === 'matron') expect(height('hand') / head).toBeLessThan(0.72);
      }
      expect(Math.max(...swing), id).toBeGreaterThan(0.91);
      expect(Math.min(...swing), id).toBeLessThan(0.64);
      geometry.dispose();
    }
    atlas.dispose();
  });

  it.each(['villager', 'farmer', 'matron'] as const)('keeps the grip in the palm of the %s through every work pose', id => {
    const { rig, geometry } = decodeArtwork(artwork[id]);
    const atlas = new PoseAtlas();
    const batch = new ModelBatch(new Scene(), 'worker grips');
    const { position, joints } = geometry.attributes;
    const palm = new Box3();
    const point = new Vector3();
    for (const verb of ['building', 'chopping', 'mining', 'foraging'] as const) {
      const joint = rig!.sockets![id === 'matron' && verb !== 'foraging' ? 'left' : 'hand'][0];
      const tool = artwork[workTool(verb)!];
      const clip = verb === 'foraging' ? rig!.harvest : verb === 'mining' ? rig!.mine : rig!.action;
      for (let i = 0; i < 20; i++) {
        atlas.write(0, rig!, 0, 0, 0, i / 20, 1, false, clip);
        // A two-handed tool also poses its worker, so read the final skin.
        batch.begin();
        addOutfit(batch, atlas, 0, new Matrix4(), rig!, unitVisualProfile('villager')!, id, 0xffffff,
          verb, false, undefined, false, i / 20);
        batch.end();
        expect(batch.count).toBe(1);
        palm.makeEmpty();
        for (let n = 0; n < position.count; n++) {
          if (joints.getX(n) !== joint) continue;
          point.fromBufferAttribute(position, n);
          atlas.deform(0, point, joint, joints.getY(n), joints.getZ(n));
          palm.expandByPoint(point);
        }
        const frame = batch.mesh.getMatrixAt(0, new Matrix4()).invert();
        const local = palm.getCenter(point).applyMatrix4(frame);
        const label = verb + ' at ' + i / 20;
        if (verb === 'foraging') {
          // The fruit sits below the handle, and the hand is at its crown.
          expect(local.y, label).toBeGreaterThan(0.4);
          // Palm centre stays over the narrow grip, even for a sideways shift
          // that would leave the basket height and body clearance unchanged.
          expect(Math.abs(local.x), label).toBeLessThan(0.025);
          expect(Math.abs(local.z), label).toBeLessThan(0.068);
          expect(Math.abs(local.y - tool.size[1]), label).toBeLessThan(0.045);
          // The basket hangs below the hand. Keep the full width of its
          // mouth clear of the knee, sleeve and apron on the carrying side.
          let clearance = Infinity;
          for (let n = 0; n < position.count; n++) {
            point.fromBufferAttribute(position, n);
            atlas.deform(0, point, joints.getX(n), joints.getY(n), joints.getZ(n));
            point.applyMatrix4(frame);
            if (point.y >= 0 && point.y <= 0.29) {
              clearance = Math.min(clearance, Math.hypot(point.x, point.z) - tool.size[0] / 2);
            }
          }
          expect(clearance, label).toBeGreaterThan(0);
        } else {
          // The shaft runs up local Y. Indexing centres each prop on its
          // bounds, which puts the shaft off centre for asymmetric tools.
          const shaftZ = -tool.origin[2] - tool.size[2] / 2;
          expect(Math.hypot(local.x, local.z - shaftZ), label).toBeLessThan(0.032);
          expect(local.y, label).toBeGreaterThan(0.10);
          expect(local.y, label).toBeLessThan(0.26);
        }
      }
    }
    batch.dispose();
    atlas.dispose();
    geometry.dispose();
  });

  it('attaches work tools to the sampled hand through a stroke and detaches on idle', () => {
    expect(workTool(undefined)).toBeUndefined();
    expect(new Set((['building', 'chopping', 'mining', 'foraging'] as const).map(workTool)).size).toBe(4);
    for (const id of ['villager', 'farmer', 'matron'] as const) {
      const atlas = new PoseAtlas();
      const decoded = decodeArtwork(artwork[id]);
      const rig = decoded.rig!;
      const sample = (phase: number) => {
        atlas.write(0, rig, 0, 0, 0, phase, 1, false);
        const hand = atlas.socket(0, rig, id === 'matron' ? 'left' : 'hand', new Matrix4());
        expect(hand.elements.every(Number.isFinite)).toBe(true);
        expect(hand.elements[13]).toBeGreaterThan(0);
        return hand;
      };
      const first = sample(0);
      expect(sample(.45)).not.toEqual(first);
      expect(sample(0)).toEqual(first);
      decoded.geometry.dispose();
      atlas.dispose();
    }
  });
});
