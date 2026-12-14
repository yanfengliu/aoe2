// Which of its two shaders the Natural ground draws with (spec §14.5): the full blend of surfaces, or one surface
// sample per pixel when the WebGL renderer is a CPU rasteriser.
//
// SwiftShader evaluates both sides of many branches and does extra work for
// each texture read. Choose one detail layer per explored pixel.
// Keep the full blend on hardware. See tests/browser/de-ground-frame-cost.spec.ts.
//
// DETECTED, NOT CONFIGURED. The tier comes from the renderer the game's own WebGL context names, never from a
// build flag or a URL: Chromium falls back to SwiftShader on its own when a GPU is blocklisted or its GPU process
// fails, and a player whose browser did that is the player who needs the cheap ground. A context that names no
// renderer keeps the blend.
//
// The one override is DE_GROUND_TIER_STORAGE_KEY in localStorage, read when the renderer is built. It exists so
// a browser spec can draw the blend on SwiftShader, which is what CI draws with: without it CI would never run
// the shader a player with a graphics card sees (tests/browser/de-ground-full-blend.spec.ts).

/** `blend`: the four nearest cells' surfaces blended, as a graphics card draws it. `single-sample`: the dominant
 *  surface with filtered colours at layer transitions, from one read of the surface texture. */
export type DeGroundTier = 'blend' | 'single-sample';

export const DE_GROUND_TIERS: readonly DeGroundTier[] = ['blend', 'single-sample'];

export const DE_GROUND_TIER_STORAGE_KEY = 'aoe2:de-ground-tier';

// CPU rasterisers as WebGL names them: Chromium's SwiftShader ("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device
// (Subzero) (0x0000C0DE)), SwiftShader driver)"), Direct3D's WARP ("Microsoft Basic Render Driver"), Mesa's
// llvmpipe, softpipe and lavapipe, and Apple's software renderer.
const CPU_RASTERISER = /SwiftShader|llvmpipe|softpipe|lavapipe|Basic Render Driver|Apple Software Renderer/i;

/** Whether a WebGL renderer name is a CPU rasteriser's. */
export function isCpuRasteriser(renderer: string): boolean {
  return CPU_RASTERISER.test(renderer);
}

/** The tier a renderer draws the ground with. An unnamed renderer keeps the blend. */
export function deGroundTierFor(renderer: string | null): DeGroundTier {
  return renderer !== null && isCpuRasteriser(renderer) ? 'single-sample' : 'blend';
}

/** The part of a WebGL context that names its renderer. */
export interface RendererNamingContext {
  getExtension(name: 'WEBGL_debug_renderer_info'): { readonly UNMASKED_RENDERER_WEBGL: number } | null;
  getParameter(parameter: number): unknown;
  readonly RENDERER: number;
}

/** The renderer a WebGL context draws with: the unmasked name where the browser gives one, else RENDERER. Null
 *  when there is no context, it is lost, or the browser names nothing. */
export function webglRendererName(context: RendererNamingContext | null | undefined): string | null {
  if (!context) return null;
  try {
    const info = context.getExtension('WEBGL_debug_renderer_info');
    const name = context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER);
    return typeof name === 'string' && name !== '' ? name : null;
  } catch {
    return null;
  }
}

export interface DeGroundTierStorage {
  getItem(key: string): string | null;
}

function defaultStorage(): DeGroundTierStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The stored override, or null to detect. Anything but a tier's name is ignored, and a storage that throws is
 *  read as no override: a question about looks must not stop the game from booting. */
export function readDeGroundTierOverride(storage = defaultStorage()): DeGroundTier | null {
  if (!storage) return null;
  try {
    const stored = storage.getItem(DE_GROUND_TIER_STORAGE_KEY);
    return DE_GROUND_TIERS.find((tier) => tier === stored) ?? null;
  } catch {
    return null;
  }
}

let cachedCpuRasteriser: boolean | null = null;

/** Probes a minimal 1x1 WebGL context once to see whether this browser falls back to a CPU rasteriser.
 *  Used before Three allocates the world canvas so software rendering skips costly 4x MSAA while hardware
 *  GPUs keep it unchanged. Returns false when WebGL is unavailable or names no renderer. */
export function probeCpuRasteriser(
  doc: Pick<Document, 'createElement'> | null | undefined = globalThis.document,
): boolean {
  if (cachedCpuRasteriser !== null) return cachedCpuRasteriser;
  if (!doc) return false;
  try {
    const probe = doc.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const attrs: WebGLContextAttributes = { antialias: false, depth: false, stencil: false };
    const gl = (probe.getContext('webgl2', attrs) ?? probe.getContext('webgl', attrs)) as
      (RendererNamingContext & { getExtension(name: 'WEBGL_lose_context'): { loseContext(): void } | null }) | null;
    if (!gl) return false;
    const name = webglRendererName(gl);
    const cpu = name !== null && isCpuRasteriser(name);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedCpuRasteriser = cpu;
    return cpu;
  } catch {
    return false;
  }
}

/** Resets the cached rasteriser probe; for unit tests only. */
export function resetCpuRasteriserProbeForTest(): void {
  cachedCpuRasteriser = null;
}
