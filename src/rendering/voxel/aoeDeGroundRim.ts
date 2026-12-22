/** The inexpensive path samples dirt from deFields.b. Use the duplicate
 * channel in its deCells texture to carry the surrounding visibility in
 * the same fetch as the cell's kind. Clamp the map edge like deCellAt.
 * Keep the source intact for tier changes, hulls, rollback and diffing. */
export function writeRimMasks(dst: Uint8Array, src: Uint8Array, width: number, height: number): void {
  dst.set(src);
  for (let y = 0; y < height; y++) {
    const n = y === 0 ? 0 : -4 * width;
    const s = y === height - 1 ? 0 : 4 * width;
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x);
      if (!src[i]) {
        dst[i + 1] = 0;
        continue;
      }
      const w = x === 0 ? 0 : -4;
      const e = x === width - 1 ? 0 : 4;
      dst[i + 1] =
        (!src[i + n + w] ? 1 : 0) |
        (!src[i + n] ? 2 : 0) |
        (!src[i + n + e] ? 4 : 0) |
        (!src[i + w] ? 8 : 0) |
        (!src[i + e] ? 16 : 0) |
        (!src[i + s + w] ? 32 : 0) |
        (!src[i + s] ? 64 : 0) |
        (!src[i + s + e] ? 128 : 0);
    }
  }
}

export const DE_GROUND_RIM = /* glsl */ `
// Bit order NW N NE W E SW S SE, shared by the software texture,
// the GPU stencil and the grass and stone instances at the boundary.
vec4 deRim( vec2 p, vec3 colour, float level, vec4 macro, int mask ) {
	if ( mask == 0 ) return vec4( colour, level );
	vec2 f = fract( p );
	vec4 side = min( vec4(1.), vec4(ivec4(mask) & ivec4(2, 8, 16, 64)) );
	vec4 corner = min( vec4(1.), vec4(ivec4(mask) & ivec4(1, 4, 32, 128)) );
	vec4 gap = vec4( f.y, f.x, 1.-f.x, 1.-f.y );
	vec4 d2 = gap*gap;
	vec4 nearSide = d2 + ( 1. - side );
	vec4 nearCorner = d2.yzyz + d2.xxww + ( 1. - corner );
	vec4 nearest = min( nearSide, nearCorner );
	float toRim = sqrt( min( min(nearest.x,nearest.y), min(nearest.z,nearest.w) ) );

	// Integrate a quadratic B-spline over only the unknown neighbours.
	// At the edge of the stencil its value and slope are both zero.
	vec2 centre = .5 + f * (1.-f);
	vec4 spread = .5 * d2.wzyx;
	vec4 diagonal = corner * spread.yzyz * spread.xxww;
	// Measure opposing cover, so a narrow spur fades but the equally
	// close centre of a broad slope stays legible. Order: N, W, E, S.
	vec4 cover = side * spread * centre.xyyx + diagonal.xxyz + diagonal.yzww;
	float pinch = 64. * dot( cover.xy, cover.wz );

	// The exact distance closes each shared edge. Scatter a little
	// skylight at the transition. The noise stays fixed on the map.
	float drift = .175 * (macro.a-.5) + .105 * (macro.b-.5);
	float fade = smoothstep(0., .845, toRim * (1.+drift));
	float outside = dot( side, spread * centre.xyyx ) + dot( diagonal, vec4(1.) );
	float exposure = pinch + outside;
	// In a one-cell strip a figure hides the centre. Spread a low
	// pool of light across the known ground under its feet. Both
	// curves reach full black with zero slope at the shared edge.
	float reach = 1. - .54*smoothstep(.22, .9, exposure);
	float tip = smoothstep(0., .22, toRim * (1.+drift)) * (.345+.022*fade);
	tip *= 1. - .18*smoothstep(1.75, 2.44, exposure);
	float t = mix(fade*reach, tip, smoothstep(.08, .4, pinch));
	vec3 light = vec3(.18, .22, .26) * (.4+.78*macro.b+.43*macro.g);
	vec3 shaded = mix( colour, light, (1.-t*t) * (.54+.2*macro.a) );
	return vec4( shaded, level*t*t );
}
`;
