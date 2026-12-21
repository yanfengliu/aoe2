import { HORSE_SCALE, METRE } from './worldScale';
import { type BatchedMesh, type Scene, ShaderMaterial, Vector2 } from 'three';
import { buildingCondition, standing } from './constructionStage';
import { BuildingMeters } from './buildingMeters';
import { OverlayQuads } from './OverlayQuads';

import type { SelectionBoxState } from '../viewTypes';
import type { PreparedVoxelEntity } from '../voxel/aoeVoxelEntityPrep';
import type { UnitType } from '../../game/simulation/types';
import { unitVisualProfile } from '../voxel/aoeVoxelUnitVisualProfiles';
import { artwork, type ArtworkId } from './artwork';
import { horseDrawn } from './rolling';
import { unitFit } from './modelShape';
import { shipSection } from './shipSection';

// Land units get a circle. Ships carry a turning oval. Buildings keep their whole lot.
// All stroke widths and health meters are in CSS pixels, so the ink stays
// fine at close zoom and a selected worker still reads at the overview.
const vertexShader = /* glsl */ `
uniform vec2 viewport;
attribute vec4 anchor;
attribute vec4 marker;
varying vec2 point;
varying vec2 extent;
varying vec2 info;
void main() {
  float pixels = projectionMatrix[1][1] * viewport.y * 0.5;
  info = marker.zw;
  if (marker.z > 2.5) {
    // The drag belongs to the pointer, independent of the camera and scene depth.
    extent = marker.xy;
    point = position.xy * (extent + 2.);
    vec2 center = vec2(anchor.x, viewport.y - anchor.y);
    gl_Position = vec4((center + point) * 2. / viewport - 1., -0.9999, 1.);
  } else if (marker.z > 1.5) {
    // A screen-facing meter, anchored above the top of the model.
    float span = marker.x * pixels;
    float width = marker.y > 0.5 ? clamp(span, 26., 72.) : clamp(span, 16., 34.);
    extent = vec2(width, clamp(3.2 + pixels * 0.019, 4., 5.5)) * 0.5;
    point = position.xy * (extent + 1.);
    vec4 clip = projectionMatrix * modelViewMatrix * vec4(anchor.xyz, 1.);
    // Buildings use the projected peak and a small screen-space gap.
    float padding = marker.y > 0.5 ? clamp(pixels * .133, 7., 10.) : 0.;
    clip.xy += (2. * (point + vec2(0., padding)) / viewport) * clip.w;
    // A visible unit keeps its full health bar through roofs and scaffolds.
    // Buildings and other objects keep their ordinary depth.
    if (marker.y == 0.) clip.z = -0.9999 * clip.w;
    gl_Position = clip;
  } else {
    extent = marker.xy;
    point = position.xy * (extent + 8. / pixels);
    vec2 delta = vec2(point.x, -point.y);
    if (marker.z < -0.5) {
      float c = cos(anchor.w), s = sin(anchor.w);
      delta = mat2(c, -s, s, c) * delta;
    }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(anchor.xyz + vec3(delta.x, 0., delta.y), 1.);
  }
}
`;

const fragmentShader = /* glsl */ `
uniform float density;
varying vec2 point;
varying vec2 extent;
varying vec2 info;
const vec3 ink = vec3(0.007, 0.021, 0.023);

float roundedBox(vec2 p, vec2 size, float radius) {
  vec2 d = abs(p) - size + radius;
  return length(max(d, vec2(0.))) + min(max(d.x, d.y), 0.) - radius;
}
void main() {
  float edge = 0.65 / density;
  if (info.x > 2.5) {
    float rim = roundedBox(point, extent, min(3., min(extent.x, extent.y)));
    vec3 ice = vec3(0.242, 0.845, 1.);
    float stroke = 1. - smoothstep(0.84 - edge, 0.84 + edge, abs(rim));
    float border = 1. - smoothstep(1.43 - edge, 1.43 + edge, abs(rim));
    float tint = rim < 0. ? 0.068 : 0.;
    gl_FragColor = vec4(mix(ice, ink, border * (1. - stroke)), max(tint, mix(border * 0.52, 1., stroke)));
  } else if (info.x > 1.5) {
    vec3 pigment = info.y > 0.6 ? vec3(0.25, 0.82, 0.414)
      : info.y > 0.3 ? vec3(1., 0.589, 0.121) : vec3(0.97, 0.145, 0.09);
    float rim = roundedBox(point, extent, 1.6);
    float innerWidth = 2. * (extent.x - 1.);
    float amount = max(1.5, info.y * innerWidth) - 0.5 * innerWidth;
    float fill = (info.y > 0. ? 1. - smoothstep(amount - edge, amount + edge, point.x) : 0.)
      * (1. - smoothstep(-1. - edge, -1. + edge, rim));
    gl_FragColor = vec4(mix(ink, pigment, fill), 1. - smoothstep(-edge, edge, rim));
  } else {
    bool lot = info.x > 0.5;
    float distanceToEdge = lot ? roundedBox(point, extent, 0.078) : length(point) - extent.x;
    if (info.x < -0.5) distanceToEdge = length(point / extent) - 1.;
    // Convert world-space distance to pixels along the projected normal.
    float grad = length(vec2(dFdx(distanceToEdge), dFdy(distanceToEdge)));
    float d = distanceToEdge / max(grad * density, 0.00001);
    bool preview = info.y > 0.5;
    float thickness = preview ? 0.71 : 0.96;
    if (lot) {
      vec2 ends = extent - abs(point);
      thickness += 0.58 * (1. - smoothstep(0.11, 0.31, max(ends.x, ends.y)));
    }
    vec3 gold = vec3(1., 0.822, 0.303);
    vec3 paint = preview ? vec3(0.242, 0.845, 1.) : gold;
    float inner = 1. - smoothstep(thickness - edge, thickness + edge, abs(d));
    float border = 1. - smoothstep(thickness + 0.7 - edge, thickness + 0.7 + edge, abs(d));
    gl_FragColor = vec4(mix(ink, paint, inner), mix(0.54 * border, 1., inner));
  }
  #include <colorspace_fragment>
}
`;

/** Depth-tested overlays. The software path draws ground rings before
 * depth-writing projected shadows can cover them, but still after solids.
 * Health meters and the drag rectangle stay above translucent effects. */
export class WorldMarkers {
  private readonly buildings = new BuildingMeters();
  private readonly viewport = new Vector2();
  private readonly density = { value: 1 };
  private readonly quads: OverlayQuads;
  private readonly rings: OverlayQuads;
  private separateRings = false;
  private readonly preview = new Set<number>();

  constructor(scene: Scene) {
    const layer = (name: string, order: number) => {
      const material = new ShaderMaterial({
        uniforms: { viewport: { value: this.viewport }, density: this.density },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      });
      const quads = new OverlayQuads(scene, name, order, material, ['anchor', 'marker']);
      quads.mesh.onBeforeRender = (renderer) => {
        renderer.getSize(this.viewport);
        this.density.value = renderer.getPixelRatio();
      };
      return quads;
    };
    this.quads = layer('Foundry markers', 2);
    this.rings = layer('Ground rings', -0.5);
  }

  get count(): number {
    return this.quads.count + this.rings.count;
  }

  begin(preview?: readonly number[], sunlight = false): void {
    this.separateRings = !sunlight;
    this.rings.begin();
    this.quads.begin();
    this.preview.clear();
    if (preview) for (const id of preview) this.preview.add(id);
  }

  put(
    { entity: e, ground, visualTop, animationState: a }: PreparedVoxelEntity,
    key?: ArtworkId,
    scenery?: BatchedMesh,
    slot = 0,
  ): void {
    if (e.isMemory || e.kind === 'tile') return;
    const highlight = e.selected || this.preview.has(e.id);
    const hp = e.currentHp,
      max = e.maxHp;
    const meter = hp !== null && max !== null && max > 0 && (e.selected || hp < max);
    if (!highlight && !meter) return;
    const lot = e.kind === 'building';
    const x = e.x + (lot ? e.footprintWidth * 0.5 : 0.5);
    const z = e.y + (lot ? e.footprintHeight * 0.5 : 0.5);
    if (highlight) {
      const profile = key && e.layer === 'unit' ? unitVisualProfile(e.entityType as UnitType) : undefined;
      const preview = e.selected ? 0 : 1;
      if (key && horseDrawn(key)) {
        this.push(x, ground + 0.036, z, HORSE_SCALE, 2.42 * HORSE_SCALE, -1, preview, a ? Math.atan2(a.directionX, a.directionZ) : 0);
      } else if (key && profile?.role === 'ship') {
        const { sx, sz } = unitFit(key, profile);
        const w = Math.max(0.414, shipSection(key).halfBeam * sx + 0.228);
        const d = (artwork[key].size[2] * sz) / 2 + 0.113;
        this.push(x, ground + 0.036, z, w, d, -1, preview, a ? Math.atan2(a.directionX, a.directionZ) : 0);
      } else {
        const radius = Math.max(METRE, e.size * 0.53);
        const w = lot ? 0.5 * e.footprintWidth + 0.026 : radius;
        const d = lot ? 0.5 * e.footprintHeight + 0.026 : radius;
        this.push(x, ground + 0.036, z, w, d, lot ? 1 : 0, preview);
      }
    }
    if (meter) {
      const span = lot ? Math.min(1.2, Math.max(0.72, e.footprintWidth * 0.36)) : Math.max(0.42, e.size * 0.58);
      const peak = lot && scenery && key ? this.buildings.top(scenery, slot, key, standing(buildingCondition(e))) : visualTop;
      this.push(x, lot ? peak : peak + 0.42 * METRE, z, span, lot ? 1 : e.kind === 'unit' ? 0 : -1, 2, Math.min(1, Math.max(0, hp / max)));
    }
  }

  private push(x: number, y: number, z: number, w: number, d: number, kind: number, value: number, yaw = 0): void {
    const layer = this.separateRings && kind < 2 ? this.rings : this.quads;
    const index = layer.next();
    const { anchor, marker } = layer.mesh.geometry.attributes;
    anchor.setXYZW(index, x, y, z, yaw);
    marker.setXYZW(index, w, d, kind, value);
  }

  end(box?: Readonly<SelectionBoxState> | null): void {
    if (box?.active) {
      const cx = (box.startX + box.currentX) * 0.5;
      const cy = (box.startY + box.currentY) * 0.5;
      this.push(cx, cy, 0, box.width * 0.5, box.height * 0.5, 3, 0);
    }
    this.rings.end();
    this.quads.end();
  }

  dispose(): void {
    this.rings.dispose();
    this.quads.dispose();
  }
}
