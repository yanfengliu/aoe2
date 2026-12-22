// The Natural style's ground shader (spec §14.5; the de-look plan's step 2), spliced into Three's Lambert
// material so the ground is lit by exactly the lights, tone curve and colour encoding that light the models.
//
// Per fragment it reads the 3x3 cells around it (the cell texture, packed by aoeDeGroundData.ts) and:
//   * blends the surfaces of the four nearest cell centres. The weights are bilinear, then sharpened, and the
//     line between two surfaces is moved by each surface's texture "height" and by a tile-sized wander field,
//     so it is soft and irregular. Water follows the wave field in seaSurfaceShader.ts.
//   * lays sand on land within about half a tile of water, lightens water near land, and lays dirt around
//     building footprints (the cell texture's dirt channel);
//   * leaves a cell the player has never explored black, and fades known ground to black beside one, over
//     about a tile, with less light reaching narrow spurs. Nothing in an unexplored cell is ever
//     read, because nothing about it is packed;
//   * darkens explored-but-unseen ground to half brightness through the linearly filtered fields texture's fog
//     level, so the edge of vision is a gradient that reaches at most half a tile past the visible cells.
// Every surface is sampled with explicit gradients, because a mipmapped lookup inside a branch has no
// derivatives of its own.
//
// That is the BLEND, which a graphics card draws. Where the renderer is a CPU rasteriser the material defines
// DE_GROUND_SINGLE_SAMPLE and the ground draws one surface sample per pixel instead (aoeDeGroundTier.ts says
// why and how the renderer is told apart; the tier's own comment below says what it draws).

import type { WebGLProgramParametersWithUniforms } from 'three';

import { DE_GROUND_RIM } from './aoeDeGroundRim';
import { SEA_SURFACE } from './seaSurfaceShader';
import { DE_GROUND_KIND_CODE } from './aoeDeGroundData';
import {
  DE_GROUND_DETAIL_SIZE,
  DE_GROUND_DETAIL_SPAN,
  DE_GROUND_LAYERS,
  DE_GROUND_MACRO_SPAN,
  pastureWarp,
} from './aoeDeGroundDetail';

/** Bumped whenever the GLSL below changes, so Three compiles the new program rather than reusing a cached one. */
export const DE_GROUND_PROGRAM_KEY = 'aoe2-de-ground-15';

function layerIndex(layer: (typeof DE_GROUND_LAYERS)[number]): string {
  return `${String(DE_GROUND_LAYERS.indexOf(layer))}.0`;
}

const VERTEX_PARS = /* glsl */ `
varying vec3 vDeWorld;
varying vec3 vDeNormal;
`;

const VERTEX_BODY = /* glsl */ `
vDeWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
vDeNormal = normalize( mat3( modelMatrix ) * objectNormal );
`;

// A rotated pair of low-frequency shifts moves the repeating texture
// farther between patches without the steep gradients of local noise.
const across = Math.cos(pastureWarp.angle) * pastureWarp.rate;
const along = Math.sin(pastureWarp.angle) * pastureWarp.rate;

const FRAGMENT_PARS = /* glsl */ `
uniform sampler2D deCells;
uniform sampler2D deFields;
uniform sampler2DArray deDetail;
uniform sampler2D deMacro;
uniform vec2 deMapSize;
varying vec3 vDeWorld;
varying vec3 vDeNormal;

const int DE_GRASS = ${String(DE_GROUND_KIND_CODE.grass)};
const int DE_FOREST = ${String(DE_GROUND_KIND_CODE.forest)};
const int DE_HILL = ${String(DE_GROUND_KIND_CODE.hill)};
const int DE_WATER = ${String(DE_GROUND_KIND_CODE.water)};
const float DE_LAYER_GRASS = ${layerIndex('grass')};
const float DE_LAYER_FOREST = ${layerIndex('forest')};
const float DE_LAYER_HILL = ${layerIndex('hill')};
const float DE_LAYER_WATER = ${layerIndex('water')};
const float DE_LAYER_SAND = ${layerIndex('sand')};
const float DE_LAYER_DIRT = ${layerIndex('dirt')};
const float DE_LAYER_BANK = ${layerIndex('bank')};
const float DE_DETAIL_SPAN = ${DE_GROUND_DETAIL_SPAN.toFixed(1)};
const float DE_DETAIL_SIZE = ${DE_GROUND_DETAIL_SIZE.toFixed(1)};
const float DE_MACRO_SPAN = ${DE_GROUND_MACRO_SPAN.toFixed(1)};

// Past the map's edge the edge cell continues, so the ground runs to the edge and down the slab's side as the
// voxel terrain does. An unexplored edge cell continues unexplored.
${SEA_SURFACE}

vec4 deCellAt( ivec2 cell ) {
	return texelFetch( deCells, clamp( cell, ivec2( 0 ), ivec2( deMapSize ) - 1 ), 0 );
}

int deKindOf( vec4 cell ) {
	return int( cell.r * 255.0 + 0.5 );
}

float deLayerOf( int kind ) {
	return kind == DE_GRASS ? DE_LAYER_GRASS
		: kind == DE_FOREST ? DE_LAYER_FOREST
		: kind == DE_HILL ? DE_LAYER_HILL
		: DE_LAYER_WATER;
}

// Center the distortion on the original pasture phase. Bound both
// gradients together to keep the texture from folding back on itself.
// Shoreline distance, terrain and visibility stay in world space.
vec2 dePastureUv( vec2 uv, vec4 macro ) {
	const mat2 field = mat2( ${-along}, ${across}, ${across}, ${along} );
	vec2 bend = ${pastureWarp.reach} * sin( field * uv + vec2( .82, 2.326 ) );
	vec2 drift = ( macro.zw - .5 ) * ${pastureWarp.fine} + ( macro.rg - .5 ) * ${pastureWarp.broad};
	return uv + bend + drift + .16;
}

// The colour of the meadow belongs to the land. Slow changes of moisture
// and sunlight carry across many swatches of grass. Tufts interrupt the
// boundary between the short green turf and the taller straw on dry ground.
vec3 dePasture( vec3 texel, vec4 field, float hill ) {
	// A raised tile already has lighter soil. Use the same moisture as
	// the surrounding slopes, broken by pockets of sheltered growth.
	float ridge = .035 + .31 * ( field.b - field.a );
	float dry = dot( field, vec4( .60, .14, .37, -.17 ) ) + .03 + ridge * hill;
	float bank = dot( field, vec4( .30, .43, -.37, .34 ) ) + .15;
	float stem = texel.g - .176 - .05 * hill;
	float straw = smoothstep( .55, .84, dry + .27 * stem );
	vec3 lush = mix( vec3( .58, .79, .97 ), vec3( 1.14, 1.08, .84 ), smoothstep( .08, .8, bank ) );
	vec3 rye = mix( vec3( 1.65, 1.04, .75 ), vec3( 1.32, 1.04, .9 ), hill );
	vec3 dye = mix( lush, rye, straw );
	// Let blade light vary without turning every bright blade into a
	// different crop. The grazed grass between patches stays quieter.
	vec3 turf = texel * ( 1. - .67 * stem );
	return turf * dye * ( .865 + .22 * field.g + .14 * field.a );
}

// Shallow water lightens as it approaches known land.
vec3 deTinted( int kind, vec3 texel, vec4 macro, float shallow ) {
	if ( kind == DE_GRASS || kind == DE_HILL ) return dePasture( texel, macro, kind == DE_HILL ? 1. : .0 );
	if ( kind == DE_FOREST ) return texel * ( 0.88 + 0.24 * macro.g );
	vec3 surface = texel * ( 0.86 + 0.28 * macro.r );
	return mix( surface, surface * vec3( 1.25, 1.35, 1.3 ), shallow * 0.6 );
}

${DE_GROUND_RIM}

// The two vertical cuts meet on the same value of along. Offset the
// bedding gently over several tiles so it does not repeat in a row.
vec2 deBankUv( vec2 uv ) {
	float depth = -vDeWorld.y;
	float along = vDeWorld.x + vDeWorld.z;
	vec2 warp = vec2(.041,.032) * sin( vec2(1.03,.792) * along );
	return uv + vec2( warp.x, warp.y * depth );
}

vec3 deBank( vec4 bed, vec3 turf, float water ) {
	float depth = -vDeWorld.y;
	float blades = smoothstep(.0,.087,depth);
	vec3 lip = mix( turf * 1.91, bed.rgb * vec3(.63,1.1,.67), .84 * blades );
	vec3 shore = mix( bed.rgb, lip, bed.a );

	// Attenuate the actual surface colour into a column of green-blue
	// scatter. Waves carry refracted patches of light down the upper face.
	vec2 phase = SEA_X.xy * vDeWorld.x + SEA_Z.xy * vDeWorld.z + deWavePhase.xy;
	float focus = .5 + .5 * sin(phase.x + 6.3 * depth + 1.5 * sin(phase.y - 2.7 * depth));
	vec3 trans = exp( -vec3(11.1,8.4,8.1) * depth );
	vec3 below = mix(vec3(.019,.235,.268),vec3(.008,.062,.113),smoothstep(.04,.83,depth));
	vec3 river = mix( below, turf * 1.94, trans ) * (1. + .35 * focus * focus * (1. - smoothstep(.28,.76,depth)));
	// The sand cut slopes under the waterline.
	float column = mix( water, smoothstep(.05,.82,water - depth * .18), smoothstep(.0,.38,depth) );
	return mix( shore, river, column ) * ( 1.0 - 0.72 * smoothstep( 0.38, 1.0, depth ) );
}

// Shade flecks in world space so the material switch cannot introduce a seam.
// Separated into a helper so single-sample can skip the hash on non-litter quads.
float deLitterGrain( vec2 p, vec4 macro ) {
	vec2 grainUv = mat2( 34., 9., -7., 28. ) * p + macro.ba * 3.;
	uvec2 cell = uvec2( ivec2( floor( grainUv ) ) );
	uvec4 i = cell.x + uvec4(0u, 1u, 0u, 1u);
	uvec4 j = cell.y + uvec4(0u, 0u, 1u, 1u);
	uvec4 seed = ( i * 0x9E3779B1u ) ^ ( j * 0x85EBCA77u );
	seed = ( seed ^ ( seed >> 16u ) ) * 0x7FEB352Du;
	seed = ( seed ^ ( seed >> 15u ) ) * 0x846CA68Bu;
	vec4 d = vec4( seed >> 8u ) * ( 1. / 16777216. );
	vec2 f = smoothstep( vec2(0.), vec2(1.), fract( grainUv ) );
	return mix( mix( d.x, d.y, f.x ), mix( d.z, d.w, f.x ), f.y );
}

#ifdef DE_GROUND_SINGLE_SAMPLE

// Each explored fragment takes one surface sample. Filtered forest, hill, dirt and water masks
// carry colour across the seams. At a change of layer the detail fades to the local mix, so
// switching textures leaves no hard line. Only the exact cell decides whether to draw at all.
// The owning cell supplies all eight visibility bits for the same rim as the full blend.
//
// SwiftShader evaluates both arms of a conditional, but does skip the loop for entirely
// unexplored quads. Use explicit mip levels there, with derivatives from before the loop.
vec4 deGround( vec2 p, vec2 gx, vec2 gy, vec2 cut, vec2 cx, vec2 cy ) {
	vec4 owner = deCellAt( ivec2( floor( p ) ) );
	int kind = deKindOf( owner );
	vec2 dx = gx * DE_DETAIL_SIZE;
	vec2 dy = gy * DE_DETAIL_SIZE;
	float lod = 0.5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) );
	vec4 result = vec4( 0.0 );
	bool side = vDeNormal.y < .5;
	for ( int known = kind == 0 ? 0 : 1; known > 0; known -- ) {
		// r the fog level, g known, b dirt, a known water.
		vec4 field = textureLod( deFields, p / deMapSize, 0.0 );
		vec4 macro = textureLod( deMacro, p / DE_MACRO_SPAN, 0.0 );
		// Filter cover, never terrain codes. The exact cell above still owns
		// the fog test. Only explored neighbours contribute to these weights.
		vec2 green = textureLod( deCells, p / deMapSize, 0.0 ).ba;
		vec4 cover = vec4( green, field.b, field.a ) / max( field.g, 0.001 );
		float wander = macro.b - 0.5;
		vec2 land;
		land.y = smoothstep( .30, .70, cover.y + wander * .21 );
		// Scatter litter across the transition instead of stamping an
		// almost-black diamond under a lone tree. Keep the exact cells.
		float leafNoise = .45 * wander + .33 * ( macro.r - .5 );
		land.x = clamp( cover.x + leafNoise * cover.x * ( 1. - cover.x ) * 4., .0, 1. );
		float earth = smoothstep( 0.35, 0.68, cover.z + ( macro.a - 0.5 ) * 0.30 - 0.025 );
		float warp = deBankWarp(p, macro);
		float bank = cover.w + warp * smoothstep(.0,.21,cover.w);
		float beach = smoothstep( 0.161, 0.344, bank );
		float water = smoothstep( 0.39, 0.61, bank );

		// Pick a single detail layer and carry the softer surface colours
		// through the transition. The constants are linear-light averages
		// of the tileable surface layers in aoeDeGroundDetail.ts.
		int ground = land.x > 0.5 ? DE_FOREST : land.y > 0.5 ? DE_HILL : DE_GRASS;
		// Reuse the sand layer below water, where the sea replaces
		// the complete lighting result. The one-sample budget is unchanged.
		float layer = water > 0.5 ? DE_LAYER_SAND : earth > 0.5 ? DE_LAYER_DIRT
			: beach > 0.5 ? DE_LAYER_SAND : deLayerOf( ground );
		bool meadow = layer == DE_LAYER_GRASS || layer == DE_LAYER_HILL;
		vec2 mapUv = p / DE_DETAIL_SPAN;
		vec2 bedUv = meadow ? 1.11 * dePastureUv( mapUv, macro ) : mapUv;
		// The section replaces the surface sample on the vertical face.
		// Skip its extra arithmetic on horizontal quads in SwiftShader.
		vec4 address = vec4( bedUv, layer, lod + ( meadow ? log2( 1.11 ) : .0 ) );
		for ( int edge = side ? 1 : 0; edge > 0; edge -- )
			address = vec4( deBankUv( cut ), DE_LAYER_BANK, log2( DE_DETAIL_SIZE ) + .5 * log2( max( dot(cx,cx), dot(cy,cy) ) ) );
		vec4 bed = textureLod( deDetail, address.xyz, address.w );
		vec3 texel = bed.rgb;

		vec3 turf = mix( vec3( 0.119, 0.182, 0.054 ), vec3( 0.203, 0.233, 0.084 ), land.y );
		turf = mix( turf, vec3( 0.080, 0.101, 0.028 ), land.x );
		float wetness = 1.0 - 0.28 * smoothstep( 0.32, 0.5, bank );
		vec3 sand = vec3( 0.392, 0.306, 0.15 ) * wetness;
		turf = mix( turf, sand, beach );
		turf = mix( turf, vec3( 0.179, 0.111, 0.06 ), earth );
		turf = mix( turf, vec3( 0.029, 0.132, 0.203 ), water );

		float edgeLand = min( abs( land.x - 0.5 ), abs( land.y - 0.5 ) );
		float edgeShore = min( abs( water - 0.5 ), abs( beach - 0.5 ) );
		float detail = smoothstep( 0.0, 0.5, min( min( edgeLand, edgeShore ), abs( earth - 0.5 ) ) );
		vec3 surface = water > 0.5 ? texel * wetness
			: earth > 0.5 ? texel : beach > 0.5 ? texel * wetness : deTinted( ground, texel, macro, 0.0 );
		// Skip the procedural litter hash, sea surface and shroud rim on quads where they do not apply
		// using single-statement loops SwiftShader can jump over (unlike predicated if branches).
		float litter = 4. * land.x * ( 1. - land.x ) * ( 1. - max( earth, beach ) );
		for ( int flecked = litter > 0.0001 && lod < 1.2 ? 1 : 0; flecked > 0; flecked -- )
			turf *= 1. + litter * ( deLitterGrain( p, macro ) - .5 ) * .49 * ( 1. - smoothstep( .2, 1.2, lod ) );
		vec3 colour = mix( turf, surface, side ? .0 : detail );
		for ( int wet = cover.w >= 0.11 ? 1 : 0; wet > 0; wet -- )
			colour = deSea( p, gx, gy, cover.w, warp, macro, !side && layer == DE_LAYER_SAND ? bed : vec4(0.), colour );
		float level = pow( field.r, 2.2 );
		int mask = int( owner.g * 255. + .5 );
		result = vec4( colour, level );
		for ( int rim = mask != 0 ? 1 : 0; rim > 0; rim -- )
			result = deRim( p, colour, level, macro, mask );
		for ( int edge = side ? 1 : 0; edge > 0; edge -- ) result.rgb = deBank( bed, result.rgb, water );
	}
	return result;
}

#else

vec4 deSurface( float layer, vec2 uv, vec2 gx, vec2 gy ) {
	return textureGrad( deDetail, vec3( uv, layer ), gx, gy );
}

// Distance from the fragment (local position f in its own cell) to neighbour cell (dx, dy).
float deCellDistance( vec2 f, int dx, int dy ) {
	vec2 lo = vec2( float( dx ), float( dy ) );
	vec2 gap = max( max( lo - f, f - ( lo + 1.0 ) ), 0.0 );
	return length( gap );
}

// rgb: linear albedo; a: how bright the fog leaves this ground.
vec4 deGround( vec2 p, vec2 gx, vec2 gy, vec2 cut, vec2 cx, vec2 cy ) {
	ivec2 own = ivec2( floor( p ) );
	vec2 f = p - vec2( own );
	int kinds[ 9 ];
	float dirts[ 9 ];
	for ( int j = 0; j < 3; j ++ ) {
		for ( int i = 0; i < 3; i ++ ) {
			vec4 cell = deCellAt( own + ivec2( i - 1, j - 1 ) );
			kinds[ j * 3 + i ] = deKindOf( cell );
			dirts[ j * 3 + i ] = cell.g;
		}
	}
	int ownKind = kinds[ 4 ];
	if ( ownKind == 0 ) return vec4( 0.0 );

	// Pack the unknown neighbours and measure distances only to known land and water.
	int mask = 0;
	float toWater = 2.0;
	float toLand = 2.0;
	for ( int j = 0; j < 3; j ++ ) {
		for ( int i = 0; i < 3; i ++ ) {
			int kind = kinds[ j * 3 + i ];
			float d = deCellDistance( f, i - 1, j - 1 );
			if ( kind == 0 ) {
				int index = j * 3 + i;
				mask |= 1 << ( index < 4 ? index : index - 1 );
			}
			else if ( kind == DE_WATER ) toWater = min( toWater, d );
			else toLand = min( toLand, d );
		}
	}

	vec2 uv = p / DE_DETAIL_SPAN;
	vec4 macro = textureLod( deMacro, p / DE_MACRO_SPAN, 0.0 );

	// The four nearest cell centres and their bilinear weights. An unexplored one takes no part: the known
	// ones share its weight, so the blend never turns toward it. (The fragment's own cell is always one of
	// the four, with a weight of at least a quarter.) Every weight reaches zero where a cell leaves the four,
	// so nothing jumps along the lines between cell centres.
	vec2 q = p - 0.5;
	ivec2 base = ivec2( floor( q ) ) - own + 1;
	vec2 w = q - floor( q );
	vec4 kindWeight = vec4( 0.0 );
	float dirt = 0.0;
	float known = 0.0;
	for ( int c = 0; c < 4; c ++ ) {
		int ci = base.x + ( c & 1 );
		int cj = base.y + ( c >> 1 );
		int kind = kinds[ cj * 3 + ci ];
		if ( kind == 0 ) continue;
		float weight = ( ( c & 1 ) == 1 ? w.x : 1.0 - w.x ) * ( ( c >> 1 ) == 1 ? w.y : 1.0 - w.y );
		kindWeight[ kind - 1 ] += weight;
		dirt += weight * dirts[ cj * 3 + ci ];
		known += weight;
	}
	kindWeight /= known;
	dirt /= known;

	// Sand within about half a tile of water, and dirt around buildings, lie over every land surface; water
	// surfaces keep neither, so the blend below decides where they stop.
	float wander = macro.b - 0.5;
	vec4 sandTexel = vec4( 0.0 );
	float sand = 0.0;
	float warp = 0.;
	if ( toWater < 0.58 ) {
		warp = deBankWarp(p, macro);
		sandTexel = deSurface( DE_LAYER_SAND, uv, gx, gy );
		sand = 0.96 * ( 1.0 - smoothstep( 0.052, 0.24, toWater - warp * .85 - ( sandTexel.a - .25 ) * .172 ) );
		sandTexel.rgb *= mix( 0.72, 1.0, smoothstep( 0.0, 0.18, toWater ) );
	}
	vec4 dirtTexel = vec4( 0.0 );
	float dirtAmount = 0.0;
	if ( dirt > 0.12 ) {
		dirtTexel = deSurface( DE_LAYER_DIRT, uv, gx, gy );
		dirtAmount = smoothstep( 0.34, 0.7, dirt + ( dirtTexel.a - 0.5 ) * 0.34 + ( macro.a - 0.5 ) * 0.3 );
	}

	// Each surface present: its texel, and a score whose soft maximum picks the surface.
	vec3 colour = vec3( 0.0 );
	float total = 0.0;
	// Hold the sand close to the edge of a navigable cell.
	float nearWater = min( 1.0, kindWeight[ DE_WATER - 1 ] * 2.0 );
	float heightReach = mix( 0.34, 0.12, nearWater );
	float wanderReach = mix( 0.36, 0.08, nearWater );
	float shallow = 1.0 - smoothstep( 0.0, 0.9, toLand );
	// Broaden woodland transitions on dry land. Keep the shore sharp.
	float woodland = smoothstep( 0., .14, kindWeight[ DE_FOREST - 1 ] ) * ( 1. - smoothstep( 0., .18, nearWater ) );
	float falloff = mix( 12., 1.65, woodland );
	for ( int k = 0; k < 4; k ++ ) {
		if ( kindWeight[ k ] <= 0.0 ) continue;
		int kind = k + 1;
		float layer = deLayerOf( kind );
		vec4 texel;
		if ( kind == DE_GRASS || kind == DE_HILL ) {
			// Two scales of growth. Rotate the smaller thatch so stalks cross
			// without tracing the same contours. Match both mip footprints.
			vec2 pasture = dePastureUv( uv, macro );
			const mat2 thatch = mat2( 2.37, 1.74, -1.74, 2.37 );
			vec4 broad = deSurface( layer, 1.11 * pasture, 1.11 * gx, 1.11 * gy );
			texel = broad;
			// Fade out the finer thatch as soon as a pixel spans several
			// blades. Both tiers then converge on the same filtered pasture.
			float footprint = max( length( gx ), length( gy ) ) * DE_DETAIL_SIZE;
			if ( footprint < 2.65 ) {
				float focus = 1.0 - smoothstep( 1.06, 2.65, footprint );
				vec4 fine = deSurface( layer, thatch * pasture, thatch * gx, thatch * gy );
				texel = mix( broad, fine, .39 * focus );
				texel.rgb *= 1.0 + focus * .26 * ( fine.a - .5 );
			}
		} else {
			texel = deSurface( layer, uv, gx, gy );
		}
		float height = kind == DE_WATER ? 0.5 : texel.a;
		float score = kindWeight[ k ] + ( height - 0.5 ) * heightReach + wander * ( kind == DE_WATER ? 0.06 : wanderReach );
		vec3 surface = deTinted( kind, texel.rgb, macro, shallow );
		if ( kind != DE_WATER ) {
			surface = mix( mix( surface, sandTexel.rgb, sand ), dirtTexel.rgb, dirtAmount );
		}
		// Scaled by the weight itself, so a surface leaving the four nearest fades out rather than vanishing.
		if ( kind == DE_FOREST ) score += woodland * ( wander * .72 + ( macro.r - .5 ) * .46 );
		float e = kindWeight[ k ] * exp( falloff * score );
		colour += surface * e;
		total += e;
	}
	colour = deSea( p, gx, gy, kindWeight[ DE_WATER - 1 ], warp, macro, sandTexel, colour / total );
	float water = smoothstep( 0.32, 0.68, kindWeight[ DE_WATER - 1 ] );

	// The fog texture stores an sRGB level. Apply its linear equivalent here.
	float level = pow( textureLod( deFields, p / deMapSize, 0.0 ).r, 2.2 );
	vec4 result = deRim( p, colour, level, macro, mask );
	if ( vDeNormal.y < .5 && result.a > .0 ) {
		vec4 bed = deSurface( DE_LAYER_BANK, deBankUv( cut ), cx, cy );
		result.rgb = deBank( bed, result.rgb, water );
	}
	return result;
}

#endif

`;

const FRAGMENT_BODY = /* glsl */ `
vec2 deGroundPoint = vDeWorld.xz - vDeNormal.xz * 0.02;
vec2 deGroundUv = deGroundPoint / DE_DETAIL_SPAN;
vec2 deCut = vec2( ( vDeWorld.x + vDeWorld.z ) / 3.82, .125 - .75 * vDeWorld.y );
vec4 deGroundSample = deGround( deGroundPoint, dFdx( deGroundUv ), dFdy( deGroundUv ), deCut, dFdx(deCut), dFdy(deCut) );
diffuseColor.rgb *= deGroundSample.rgb * deGroundSample.a;
`;

function splice(source: string, anchor: string, insert: string, where: 'before' | 'after', stage: string): string {
  const at = source.indexOf(anchor);
  if (at < 0 || source.indexOf(anchor, at + anchor.length) >= 0) {
    throw new Error(
      `The Natural ground shader splices into Three's Lambert ${stage} shader at "${anchor}", which appears `
      + `${at < 0 ? 'nowhere' : 'more than once'} in it. Three's shader chunks changed: update aoeDeGroundShader.ts.`,
    );
  }
  return where === 'before'
    ? `${source.slice(0, at)}${insert}\n${source.slice(at)}`
    : `${source.slice(0, at + anchor.length)}\n${insert}${source.slice(at + anchor.length)}`;
}

/** The uniforms the ground shader reads; the ground owns the objects and swaps their values in place. */
export interface DeGroundUniforms {
  readonly deRipples: { value: unknown };
  readonly deCoast: { value: unknown };
  readonly deWavePhase: { value: import('three').Vector4 };
  readonly deReflected: { value: unknown };
  readonly deScreenPixel: { value: import('three').Vector2 };
  readonly deDrift: { value: import('three').Vector4 };
  readonly deCells: { value: unknown };
  readonly deFields: { value: unknown };
  readonly deDetail: { value: unknown };
  readonly deMacro: { value: unknown };
  readonly deMapSize: { value: { x: number; y: number } };
}

/** Rewrites a MeshLambertMaterial's program into the ground's. Used as its `onBeforeCompile`. */
export function spliceDeGroundShader(shader: WebGLProgramParametersWithUniforms, uniforms: DeGroundUniforms): void {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = splice(
    splice(shader.vertexShader, 'void main() {', VERTEX_PARS, 'before', 'vertex'),
    '#include <worldpos_vertex>',
    VERTEX_BODY,
    'after',
    'vertex',
  );
  shader.fragmentShader = splice(
    splice(shader.fragmentShader, 'void main() {', FRAGMENT_PARS, 'before', 'fragment'),
    '#include <color_fragment>',
    FRAGMENT_BODY,
    'after',
    'fragment',
  );
}
