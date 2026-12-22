import { flankPivot, FLANK_RISE, HORSE_SCALE, METRE } from './worldScale';
import { axleModel, cartOffsets, horseDrawn, rollAxle, setStandard } from './rolling';
import { fallProgress, knifePhase } from './animalStrike';
import { swingRam } from './ramStroke';
import { tipTrunk } from './treeFall';
import { fitSaddle } from './saddle';
import { Matrix4, Scene, Vector3 } from 'three';

import type { ProjectedEntityView, UnitType } from '../../game/simulation/types';
import type { PlacementPreviewViewState, SelectionBoxState } from '../viewTypes';
import { finishingStroke, lowPick } from '../displayedWork';
import { occlusionSilhouetteTint } from '../voxel/aoeVoxelOcclusionSilhouettes';
import type { PreparedVoxelEntity } from '../voxel/aoeVoxelEntityPrep';
import { unitVisualProfile } from '../voxel/aoeVoxelUnitVisualProfiles';
import { sampleUnitAttack } from '../voxel/aoeVoxelUnitAttackSampling';
import { artwork, type ArtworkId } from './artwork';
import { resourceFit, unitFit, vehicleStandard } from './modelShape';
import { CropPlots } from './cropPlots';
import { placeBuilding, type BuildingAppearance } from './placeBuilding';
import { buildingCondition, siteModel, standing } from './constructionStage';
import { wallModel } from './buildingShape';
import type { RoofEffects } from './fire';
import type { LossPose } from './lossPose';
import { smoothstep } from '../voxel/voxelMath';
import { ModelSurfaces } from './ModelSurfaces';
import { WorldMarkers } from './WorldMarkers';
import { setOarMatrix } from './rowing';
import { type SeaChart, WaveClock } from '../voxel/seaState';
import { placeSchool } from './school';
import { floatHull } from './shipSection';
import { GroundContacts } from './GroundContacts';
import { WaterReflections } from './WaterReflections';
import { ShipWakes } from './ShipWakes';
import type { AoeVoxelCameraView } from '../voxel/aoeCameraSync';
import { createTreeFields } from './treeShade';
import { TreeDetail } from './treeDetail';
import { finishTexture } from './finishTexture';
import { ModelBatch } from './ModelBatch';
import { drawFallingBuildings, type FallingLot } from './fallingBuildings';
import { Smoke } from './Smoke';
import { buildingModel, modelFor } from './modelSelection';
import { releasePick } from './pickGrip';
import { addOutfit } from './outfit';
import { PoseAtlas } from './poseAtlas';

export interface ModelFrame {
  readonly epoch: string;
  readonly viewer?: number;
  readonly seed?: string;
  readonly entities: readonly PreparedVoxelEntity[];
  readonly sunlight?: boolean;
  readonly visibleTerrain?: readonly ProjectedEntityView[];
  readonly unknownTile?: (x: number, z: number) => boolean;
  readonly sampleTimeMs: number;
  readonly covered: ReadonlySet<number>;
  readonly preview: PlacementPreviewViewState | null;
  readonly selectionBox?: Readonly<SelectionBoxState> | null;
  readonly previewUnits?: readonly number[];
  readonly losses?: readonly LossPose[];
  readonly falling?: FallingLot[];
}

const coverOpacity = 0.72;
const turn = 2 * Math.PI;
const white = 0xffffff;
const scale = new Vector3();
const matrix = new Matrix4();
const extra = new Matrix4();

// The attack feed lasts past the authored impact. Ease the body back into
// the live idle or gait pose before that feed reaches its last sample.
function recovery(phase: number): number {
  return smoothstep((1 - phase) / 0.4);
}

function place(x: number, y: number, z: number, yaw: number, width: number, height = width, depth = width): Matrix4 {
  return matrix
    .makeRotationY(yaw)
    .scale(scale.set(width, height, depth))
    .setPosition(x, y, z);
}

// Clothing in daylight is deeper than the high-contrast glimpse of the same
// figure through a wall. Keep the eight hues in the same seat order.
const teamDyes = [0x2269d1, 0xc82922, 0x2cb241, 0xffd51e, 0x21bdc2, 0x9041d0, 0xc7cfd7, 0xf2550c];
function teamColor(view: ProjectedEntityView): number {
  if (view.owner === null) return view.tint;
  return teamDyes[view.owner - 1] ?? occlusionSilhouetteTint(view.owner);
}

/** Display-only state. Every row is derived from projected entities and
 * simulation time. A camera-only draw reuses the last accepted model frame. */
export class WorldModels {
  private readonly atlas = new PoseAtlas();
  private readonly texture = finishTexture();
  private readonly actors: ModelBatch;
  private readonly scenery: ModelBatch;
  private readonly shoal: ModelBatch;
  private readonly rigid: ModelBatch;
  private readonly effects: RoofEffects;
  private readonly appearance: BuildingAppearance;
  private readonly contacts: GroundContacts;
  private readonly wakes: ShipWakes;
  readonly reflections = new WaterReflections();
  readonly treeFields = createTreeFields();
  private readonly waves = new WaveClock();
  private readonly markers: WorldMarkers;
  private sunlight = false;
  private field = false;
  private readonly detail = new TreeDetail();
  private readonly plots = new CropPlots();
  readonly surfaces: ModelSurfaces;
  private readonly cueAtlas = new PoseAtlas(4);
  private readonly cues: ModelBatch;
  private covered = false;
  private fires = 0;
  private readonly memory: ModelBatch;
  private readonly preview: ModelBatch;
  private readonly batches: readonly (ModelBatch | Smoke)[];
  private revision = 0;
  private previous: ModelFrame | null = null;

  constructor(scene: Scene, camera?: 'isometric') {
    this.actors = new ModelBatch(scene, 'actors', { atlas: this.atlas, castShadow: true, texture: this.texture });
    this.scenery = new ModelBatch(scene, 'scenery', { castShadow: true, cover: true, texture: this.texture, treeFields: this.treeFields });
    // A ship, wagon or carried tool is part of a unit. Keep its pixels
    // out of the cover mask even when a second unit is behind it.
    this.rigid = new ModelBatch(scene, 'rigid units', { castShadow: true, texture: this.texture });
    this.effects = {
      flames: new ModelBatch(scene, 'flames', { surface: 'flame' }),
      smoke: new Smoke(scene),
    };
    this.appearance = { effects: this.effects, fires: 0, camera };
    this.contacts = new GroundContacts(scene);
    this.markers = new WorldMarkers(scene);
    this.wakes = new ShipWakes(scene);
    this.shoal = new ModelBatch(scene, 'shoal', { surface: 'shoal' });
    this.surfaces = new ModelSurfaces(this.actors, this.atlas);
    this.memory = new ModelBatch(scene, 'memory', { surface: 'memory' });
    this.preview = new ModelBatch(scene, 'preview', { opacity: 0.52 });
    this.cues = new ModelBatch(scene, 'silhouettes', { atlas: this.cueAtlas, opacity: coverOpacity, cue: true });
    this.batches = [
      this.actors, this.scenery, this.shoal, this.rigid, this.effects.flames, this.effects.smoke,
      this.memory, this.preview, this.cues,
    ];
  }

  // The idle horse belongs to its visible stable. Keep it off previews,
  // remembered lots and the unit list. Fit to the in-game yard plane,
  // retaining natural proportions under regional changes of roof height.
  private paddock(slot: number, id: number, time: number): void {
    this.scenery.mesh.getMatrixAt(slot, extra);
    const size = Math.min(HORSE_SCALE, 0.509 * scale.setFromMatrixScale(extra).x);
    const point = scale.set(0.623, 0.073, 0.413).applyMatrix4(extra);
    const m = place(point.x, point.y, point.z, -0.564, size);
    const key = 'paddockHorse';
    const rig = this.actors.put(key, m, white, 1, this.actorDetail(key))!;
    this.atlas.write(this.actors.count - 1, rig, time / 6000 + id * 0.373, 0, 0, 0, 0, false);
  }

  useCoverStencil(enabled: boolean): void {
    this.cues.coverStencil = enabled;
  }

  // Keep a single draw order across people, mounts and vehicles. Actors
  // use the pose just submitted. A rigid instance needs only its matrix.
  private actorDetail(key: ArtworkId): 'field' | undefined {
    return this.field && artwork[key].field ? 'field' : undefined;
  }

  private cue(key: ArtworkId, tint: number, selected: boolean, rigid?: Matrix4): void {
    if (!this.covered) return;
    this.cues.put(key, rigid ?? matrix, tint, Number(selected), this.actorDetail(key));
    if (rigid) this.cueAtlas.rigid(this.cues.count - 1);
    else this.cueAtlas.copy(this.cues.count - 1, this.atlas, this.actors.count - 1);
  }

  private unit(
    item: Pick<PreparedVoxelEntity, 'entity' | 'ground' | 'animationState'>,
    key: ArtworkId, time: number, loss?: LossPose,
  ): void {
    const { entity: e, animationState: a, ground } = item;
    const profile = unitVisualProfile(e.entityType as UnitType)!;
    const x = e.x + .5, z = e.y + .5;
    const dye = teamColor(e);
    const step = (a?.gaitPhaseRadians ?? 0) / turn;
    const effort = loss?.effort ?? 1, moving = (a?.locomotionWeight ?? 0) * effort;
    const shift = (a?.phaseRadians ?? 0) / turn;
    const ambient = time / 2520 + shift;
    const yaw = a ? Math.atan2(a.directionX, a.directionZ) : 0;
    // A hunter can begin gathering on the same tick as the hit. Let the
    // strike finish before either the work pose or its prop takes the hand.
    const attacking = a && a.attackWeight > 0;
    const strike = attacking ? a.attackWeight * recovery(a.attackPhase) : 0;
    const finishing = profile.role === 'villager' && !attacking ? finishingStroke(e) : undefined;
    const verb = attacking ? undefined : e.activeVerb ?? finishing;
    const work = verb && verb !== 'building' ? 1 - (a?.locomotionWeight ?? 0) : (a?.workWeight ?? 0);
    const hit = verb === 'striking' || verb === 'butchering' ? e.strikeTick : undefined;
    const action = attacking ? a.attackPhase : hit !== undefined ? knifePhase(time, hit)
      : a && (a.workWeight || finishing || verb === 'mining') ? a.workPhase : time / 928 + shift;
    const acting = (attacking ? strike : work) * effort;
    const lunge = profile.weapon === 'ram' ? 0 : strike * Math.sin(action * Math.PI) * 0.098;
    const px = x + Math.sin(yaw) * lunge, pz = z + Math.cos(yaw) * lunge;
    const light = (loss?.shade ?? 1) * (profile.elite ? 1.12 : 1);
    const fit = unitFit(key, profile);
    const { vehicle, mount, saddle, sx, sy, sz, draft, along } = fit;
    if (!loss && !e.isMemory && profile.role !== 'ship') {
      if (mount) this.contacts.put(px, ground, pz, yaw, (mount === 'elephant' ? 2.8 : 1.45) * saddle, artwork[mount].size[2] * saddle * 1.12);
      else if (horseDrawn(key)) this.contacts.put(px, ground, pz, yaw, 1.84 * sx, 4.59 * sx);
      else if (vehicle) this.contacts.put(px, ground, pz, yaw, 0.95, 1.32);
      else this.contacts.put(px, ground, pz, yaw, 1.03 * sy, sy);
    }
    if (vehicle) {
      let bx = px, bz = pz;
      if (horseDrawn(key)) {
        const team = cartOffsets(key, yaw, sx);
        bx += team.cartX;
        bz += team.cartZ;
        const dray = place(px + team.horseX, ground, pz + team.horseZ, yaw, sx, sy, sz);
        if (loss) dray.premultiply(loss.pivot);
        const rig = this.actors.put('dray', dray, dye, light, this.actorDetail('dray'))!;
        this.atlas.write(this.actors.count - 1, rig, ambient * 0.5, step * 2, moving, 0, 0, false);
        if (!loss && !e.isMemory) this.contacts.feet(dray, rig, this.atlas, this.actors.count - 1, ground, yaw);
        this.cue('dray', occlusionSilhouetteTint(e.owner), e.selected);
      }
      const model = place(bx, ground - draft, bz, yaw, sx, sy, sz);
      let wake = -1;
      if (draft && !e.isMemory) {
        if (loss) this.waves.set(time);
        floatHull(model, this.waves, key, px, ground, pz, yaw, sx, sy);
        if (!loss) wake = this.wakes.put(key, px, pz, ground, yaw, sx, moving, (time * .001 + shift * 16) % 64);
      }
      if (loss) model.premultiply(loss.pivot);
      const reflect = this.sunlight && wake >= 0;
      if (reflect) this.reflections.put(key, model, dye, light);
      this.rigid.put(key, model, dye, light);
      this.cue(key, occlusionSilhouetteTint(e.owner), e.selected, model);
      const axles = artwork[key].axles;
      if (axles) {
        for (let i = 0; i < axles.length; i++) {
          const pair = axleModel(key, i);
          if (!loss && !e.isMemory) this.contacts.axle(model, pair, axles[i], yaw, sx);
          const wheels = rollAxle(extra, model, pair, axles[i], a?.gaitPhaseRadians ?? 0, sx / sy);
          this.rigid.put(pair, wheels, dye, light);
          this.cue(pair, occlusionSilhouetteTint(e.owner), e.selected, wheels);
        }
      }
      if (profile.weapon === 'ram') {
        swingRam(extra, model, e, action, attacking ? a.attackWeight : 0, (piece, transform) => {
          this.rigid.put(piece, transform, dye, light);
          this.cue(piece, occlusionSilhouetteTint(e.owner), e.selected, transform);
        });
      }
      if (key === 'longship') {
        for (let side = -1; side <= 1; side += 2) {
          const bank = setOarMatrix(extra, model, side, a?.gaitPhaseRadians ?? 0, moving);
          if (wake >= 0 && moving > 0) this.wakes.paddles(wake, side, bank);
          if (reflect) this.reflections.put('oarBank', bank, dye, light);
          this.rigid.put('oarBank', bank, dye, light);
          this.cue('oarBank', occlusionSilhouetteTint(e.owner), e.selected, bank);
        }
      }
      const standard = vehicleStandard(key, profile);
      if (standard && !loss) {
        setStandard(extra, model, key, sx, sy, sz);
        if (reflect) this.reflections.put(standard, extra, dye);
        this.rigid.put(standard, extra, dye);
      }
      return;
    }
    const riding = mount !== undefined;
    let carrier: Matrix4 | undefined;
    if (riding) {
      const horse = place(px + along * Math.sin(yaw), ground, pz + along * Math.cos(yaw), yaw, saddle);
      if (loss) horse.premultiply(loss.pivot);
      const rig = this.actors.put(mount, horse, dye, loss?.shade, this.actorDetail(mount))!;
      this.atlas.write(this.actors.count - 1, rig, ambient * 0.42, step, moving, 0, 0, false);
      if (!loss && !e.isMemory) this.contacts.feet(horse, rig, this.atlas, this.actors.count - 1, ground, yaw);
      const tack = artwork[mount].saddle!;
      carrier = fitSaddle(this.atlas, this.actors.count - 1, tack, artwork[key].rider!, fit, strike, step).premultiply(horse);
      this.cue(mount, e.owner === null ? dye : occlusionSilhouetteTint(e.owner), e.selected);
    }
    const m = carrier ? matrix.copy(carrier) : place(px, ground, pz, yaw, sx, sy, sz);
    if (!carrier && loss) m.premultiply(loss.pivot);
    const rig = this.actors.put(key, m, dye, light, this.actorDetail(key))!;
    const mine = verb === 'mining';
    const harvest = verb === 'foraging' || verb === 'gathering' || verb === 'farming' || verb === 'fishing';
    const clip = mine ? rig.mine : harvest ? rig.harvest : rig.action;
    // Cut low with the same hand after the first stroke.
    const cut = mine ? 2 * action : verb === 'butchering' && hit === undefined ? .92 + .08 * Math.cos(turn * action) : action;
    this.atlas.write(this.actors.count - 1, rig, ambient, step, moving, cut, acting, riding, clip);
    if (loss && mine) releasePick(this.atlas, this.actors.count - 1, rig, key === 'matron', lowPick(e), cut, moving, effort);
    else if (!loss) {
      const haul = !e.isMemory && !attacking && !verb ? e.haul : undefined;
      addOutfit(this.rigid, this.atlas, this.actors.count - 1, m, rig, profile, key, dye, verb, this.field, haul, lowPick(e), cut, moving);
    }
    this.cue(key, e.owner === null ? dye : occlusionSilhouetteTint(e.owner), e.selected);
  }

  private resource(item: PreparedVoxelEntity, key: ArtworkId, time: number): void {
    const { entity: e, ground, animal } = item;
    const x = e.x + 0.5,
      z = e.y + 0.5;
    const fit = resourceFit(key, e);
    const { sx, sy, sz, seed, yaw } = fit;
    const model = artwork[key];
    const light = e.isMemory ? 0.37 : 0.889 + seed * 0.252;
    if (!model.rig) {
      const batch = e.isMemory ? this.memory : this.scenery;
      if (key === 'fish') {
        placeSchool(e.isMemory ? this.memory : this.shoal, this.waves, e.isMemory ? undefined : this.wakes,
          this.field, x, ground, z, fit);
        return;
      }
      const detail = this.detail.forResource(model, x, ground, z, seed, e.isMemory, e.berriesPerBunch, e.oreCut);
      const m = place(x, ground, z, yaw, sx, sy, sz);
      if (e.treeFall) tipTrunk(m, e, time);
      batch.put(key, m, white, light, detail);
      if (this.sunlight && !e.isMemory && e.entityType === 'tree') {
        if (detail !== undefined) {
          // Seat the roots on the visible tile. A round patch needs
          // no rotation, so even a border tree stays inside the cell.
          const span = Math.min(0.96, 0.556 * model.size[1] * sx);
          this.contacts.put(x, ground, z, 0, span, span);
        }
        if (this.wakes.nearWater(x, z, 3)) this.reflections.put(key, m, white, light);
      }
      return;
    }
    const strike = sampleUnitAttack(e, time);
    const heading = animal?.heading ?? yaw;
    const step = animal?.step ?? 0, moving = animal?.moving ?? 0;
    const dead = e.wildlifeAlive === false;
    const fall = dead ? fallProgress(time, e.strikeTick) : 0;
    const roll = Math.PI * .5 * fall;
    const side = dead ? flankPivot(key) * Math.sin(roll) : 0;
    const shove = strike ? strike.poseWeight * recovery(strike.phase) * 0.145 : 0;
    const m = place(
      x + shove * Math.sin(heading) + side * Math.cos(heading),
      ground + fall * FLANK_RISE,
      z + shove * Math.cos(heading) - side * Math.sin(heading),
      heading,
      sx, sy, sz,
    );
    if (!dead && !e.isMemory) {
      this.contacts.put(m.elements[12], ground, m.elements[14], heading, 0.65 * sy * model.size[1] + 0.62 * METRE, sz * model.size[2]);
    }
    if (dead) m.multiply(extra.makeRotationZ(roll));
    else if (strike) m.multiply(extra.makeRotationX(shove * 1.3));
    const rig = this.actors.put(
      key, m, key === 'sheep' ? teamColor(e) : white, e.isMemory ? 0.27 : 1 - .415 * fall, this.actorDetail(key),
    )!;
    const stopped = dead || e.isMemory;
    this.atlas.write(this.actors.count - 1, rig, stopped ? 0 : time / 5900 + e.id * 0.29,
      step, stopped ? 0 : moving, 0, 0, false);
    if (!stopped) this.contacts.feet(m, rig, this.atlas, this.actors.count - 1, ground, heading);
    this.cue(key, e.owner === null ? 0xf8d698 : teamColor(e), e.selected);
  }

  /** Shadow casting follows the submitted geometry, including camera-only detail changes. */
  update(
    frame: ModelFrame | null,
    sunlight = false,
    view: AoeVoxelCameraView | number = 1,
    coast?: SeaChart,
    cpuRasteriser = false,
  ): number {
    const detailChanged = this.detail.update(cpuRasteriser ? 0 : view);
    // Studio and portrait draws have no viewport. Always use the full sculpture there.
    // Recognised CPU rasterisers stay on the shipped field/base meshes so close zooms stay playable.
    const field = cpuRasteriser || (typeof view !== 'number' && view.zoom < 1.86);
    if (this.previous === frame && this.sunlight === sunlight && !detailChanged
      && this.field === field && this.waves.coast === coast) return this.revision;
    this.waves.coast = coast;
    this.field = field;
    this.sunlight = sunlight;
    this.reflections.begin();
    this.wakes.begin(frame?.visibleTerrain, frame?.unknownTile);
    this.contacts.begin(sunlight, frame?.entities.length ?? 0);
    this.markers.begin(frame?.previewUnits, sunlight);
    this.fires = 0;
    this.atlas.begin();
    this.surfaces.begin();
    this.plots.begin();
    for (const batch of this.batches) batch.begin(frame?.sampleTimeMs);
    if (frame) {
      const time = frame.sampleTimeMs;
      this.waves.set(time);
      for (const item of frame.entities) {
        const { entity: view } = item;
        const key = wallModel(siteModel(view) ?? modelFor(view), item.axis);
        const props = view.layer === 'unit' ? this.rigid : key === 'fish' ? this.shoal : this.scenery;
        const actor = this.actors.count, prop = props.count;
        if (!key) {
          this.markers.put(item);
          this.surfaces.record(actor, props, prop, prop);
          continue;
        }
        let propEnd: number | undefined;
        this.covered = frame.covered.has(view.id);
        if (view.layer === 'unit') this.unit(item, key, time);
        else if (view.layer === 'building' || key === 'farm') {
          const w = view.footprintWidth, d = view.footprintHeight;
          const fading = view.isMemory;
          const pier = key === 'dock' || key === 'fishTrap';
          const reflect = this.sunlight && !fading && pier
            && this.wakes.nearWater(view.x + w / 2, view.y + d / 2, 1 + Math.max(w, d) * .5);
          const stage = buildingCondition(view);
          propEnd = prop + (fading ? 0 : key === 'mill' && standing(stage) ? 2 : 1);
          const appearance = this.appearance;
          appearance.axis = item.axis;
          appearance.hearth = !fading && !stage && view.visualVariant === 'complete';
          appearance.fires = !fading && view.visualVariant === 'damaged' ? (w >= 3 ? 3 : 2) : 0;
          appearance.reflections = reflect ? this.reflections : undefined;
          appearance.detail = key === 'farm' ? this.plots.detail(view, frame.entities, !this.field) : stage;
          this.fires += placeBuilding(
            fading ? this.memory : this.scenery,
            key,
            view.x + w / 2, view.y + d / 2, w, d, item.ground,
            teamColor(view),
            fading ? 0 : time,
            view.architecture,
            fading ? 0.404 : 1,
            appearance,
          );
          if (key === 'stable' && !fading && standing(stage)) this.paddock(prop, view.id, time);
        } else this.resource(item, key, time);
        this.markers.put(item, key, this.scenery.mesh, prop);
        this.surfaces.record(actor, props, prop, propEnd ?? props.count, key === 'stable' || horseDrawn(key));
      }
      this.covered = false;
      this.fires += drawFallingBuildings(this.scenery, this.effects, frame.falling, time, teamColor);
      for (const loss of frame.losses ?? []) this.unit(loss.stance, loss.key, loss.stance.sampleTimeMs, loss);
      const p = frame.preview;
      if (p?.active)
        placeBuilding(
          this.preview,
          buildingModel(p.buildingType, p.architecture, p.cellX, p.cellY),
          p.cellX + p.width / 2,
          p.cellY + p.height / 2,
          p.width,
          p.height,
          0.027,
          p.isValid ? 0x48e888 : 0xff4343,
          0,
          p.architecture,
          p.isValid ? 1.26 : 0.819,
        );
    }
    this.previous = frame;
    this.contacts.end();
    this.reflections.end();
    this.wakes.end();
    this.markers.end(frame?.selectionBox);
    for (const batch of this.batches) batch.end();
    if (this.actors.count) this.atlas.commit();
    if (this.cues.count) this.cueAtlas.commit();
    return ++this.revision;
  }

  inspectMatrix(identity: string, part: string): number[] | null {
    const index = this.previous?.entities.findIndex((e) => !e.entity.isMemory && e.identity === identity);
    return index !== undefined && index >= 0 ? this.surfaces.matrix(index, part) : null;
  }

  stats() {
    return {
      actors: this.actors.count,
      scenery: this.scenery.count + this.shoal.count + this.rigid.count + this.effects.flames.count + this.effects.smoke.count,
      silhouettes: this.cues.count,
      animatedJoints: this.atlas.animatedJoints,
      poseUpdates: this.atlas.poseUpdates,
      falls: this.previous?.losses?.length ?? 0,
      fires: this.fires,
      memory: this.memory.count,
      preview: this.preview.count,
      markers: this.markers.count,
      wakes: this.wakes.count - this.wakes.schools,
      fishRipples: this.wakes.schools,
      reflected: this.reflections.count,
      reflectionTriangles: this.reflections.triangles,
      triangles: this.batches.reduce((sum, b) => sum + b.triangles,
        // Translucent surfaces have one additional depth pass.
        this.memory.triangles + this.shoal.triangles + this.reflections.triangles + 2 * (this.contacts.count + this.markers.count + this.wakes.count)),
      matrixWrites: this.batches.reduce((sum, b) => sum + b.matrixWrites, this.contacts.count + this.reflections.matrixWrites),
    };
  }

  dispose(): void {
    this.update(null);
    for (const batch of this.batches) batch.dispose();
    this.contacts.dispose();
    this.wakes.dispose();
    this.reflections.dispose();
    this.markers.dispose();
    this.texture.dispose();
    this.atlas.dispose();
    this.cueAtlas.dispose();
  }
}
