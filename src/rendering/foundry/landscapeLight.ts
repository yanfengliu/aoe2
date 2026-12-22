import type { ArtworkId } from './artwork';

/** Shared by the offline sun projection and the live scale and UV transforms. */
export const shadeSteps = 32;
export const shadeSize = 56;
export const resourceWidth: Partial<Record<ArtworkId, number>> = {
  pine: 1.103,
  birch: 1.1,
  maple: 1.14,
  gold: 1.115,
  goldVein: 1.175,
};
