import { Box3, Matrix4, Scene, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { artwork } from '../../src/rendering/foundry/artwork';
import { decodeArtwork } from '../../src/rendering/foundry/decodeArtwork';
import { ModelBatch } from '../../src/rendering/foundry/ModelBatch';
import { PoseAtlas } from '../../src/rendering/foundry/poseAtlas';
import { addOutfit } from '../../src/rendering/foundry/outfit';
import { unitVisualProfile } from '../../src/rendering/voxel/aoeVoxelUnitVisualProfiles';

// Measure both actual rendered palms, including the working wrist's blend
// with the last stride. A correct socket alone can hide a detached hand.
it.each(['villager', 'farmer', 'matron'] as const)(
  'keeps both hands of the %s on the shaft, clear of the body',
  (id) => {
    const { geometry, rig } = decodeArtwork(artwork[id]);
    const { position, joints } = geometry.attributes;
    const lead = rig!.sockets![id === 'matron' ? 'left' : 'hand'][0];
    const support = rig!.sockets![id === 'matron' ? 'hand' : 'left'][0];
    const atlas = new PoseAtlas();
    const tools = new ModelBatch(new Scene(), 'grip');
    const local = new Matrix4(),
      actor = new Matrix4();
    const palm = new Box3(),
      rear = new Box3(),
      v = new Vector3();
    let slip = 0,
      space = Infinity,
      body = Infinity,
      butt = Infinity;
    try {
      for (const low of [false, true]) {
        for (let i = 0; i < 64; i++) {
          const phase = (i % 40) / 40;
          const moving = i < 40 ? 0 : [0.34, 0.67, 1][i % 3]!;
          atlas.write(0, rig!, 0, i / 8, moving, phase, 1 - moving, false, rig!.mine);
          tools.begin();
          addOutfit(
            tools,
            atlas,
            0,
            actor,
            rig!,
            unitVisualProfile('villager')!,
            id,
            0xffffff,
            'mining',
            false,
            undefined,
            low,
            phase,
            moving,
          );
          tools.end();
          tools.mesh.getMatrixAt(0, local).invert();
          palm.makeEmpty();
          rear.makeEmpty();
          for (let n = 0; n < position.count; n++) {
            const a = joints.getX(n);
            if (a > 5 && a !== lead && a !== support) continue;
            v.fromBufferAttribute(position, n);
            atlas.deform(0, v, a, joints.getY(n), joints.getZ(n));
            if (a === lead) palm.expandByPoint(v);
            else if (a === support) rear.expandByPoint(v);
            else {
              v.applyMatrix4(local);
              if (v.y >= 0 && v.y <= 0.82) body = Math.min(body, Math.hypot(v.x, v.z));
            }
          }
          palm.getCenter(v).applyMatrix4(local);
          slip = Math.max(slip, Math.hypot(v.x, v.z));
          const front = v.y;
          rear.getCenter(v).applyMatrix4(local);
          slip = Math.max(slip, Math.hypot(v.x, v.z));
          space = Math.min(space, front - v.y);
          butt = Math.min(butt, v.y);
        }
      }
    } finally {
      atlas.dispose();
      tools.dispose();
      geometry.dispose();
    }
    // Metres. The smallest radius of the wood at the grips is 17 mm.
    expect(slip).toBeLessThan(0.017);
    expect(space).toBeGreaterThan(0.13);
    expect(body).toBeGreaterThan(0.032);
    expect(butt).toBeGreaterThan(0.023);
  },
);
