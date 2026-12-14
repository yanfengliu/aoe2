import { Color } from "three";
import { expect, it } from "vitest";
import { artwork } from "../../src/rendering/foundry/artwork";
import { decodeArtwork } from "../../src/rendering/foundry/decodeArtwork";
import { Finish } from "../../src/rendering/foundry/surfaceTypes";

const firedClay = new Set([
  0x965541, 0x714431, 0x8d5744, 0x895242, 0xa66a51, 0x925b45,
]);
const patina = new Set([
  0x446565, 0x386257, 0x45706d, 0x385852, 0x395753, 0x243c3b, 0x4d7164,
  0x406760,
]);

// Inspect actual vertices after the 3d-maker merge and index packing.
// A wooden ridge shares paint with one course of the chimney on the same roof.
it.each([
  "town",
  "chapel",
  "croft",
  "gable",
  "alpineHall",
  "alpineHouse",
  "alpineCourt",
] as const)("keeps all six brick shades on %s masonry", (id) => {
  const { geometry } = decodeArtwork(artwork[id], undefined, id);
  try {
    const { color, finish, position } = geometry.attributes;
    const rgb = new Color(),
      seen = new Set<number>();
    let ridge = 0;
    for (let i = 0; i < color.count; i++) {
      const tone = rgb.fromBufferAttribute(color, i).getHex();
      if (!firedClay.has(tone)) continue;
      if (id === "gable" && tone === 0x714431 && position.getX(i) > -0.21) {
        expect(finish.getX(i)).toBe(Finish.wood);
        ridge++;
        continue;
      }
      seen.add(tone);
      expect(finish.getX(i)).toBe(Finish.stone);
    }
    expect(seen).toEqual(firedClay);
    if (id === "gable") expect(ridge).toBeGreaterThan(0);
  } finally {
    geometry.dispose();
  }
});

it.each(["lagoonHall", "oasisHall"] as const)(
  "distinguishes the copper sheets on %s from the masonry",
  (id) => {
    const { geometry } = decodeArtwork(artwork[id], undefined, id);
    try {
      const { color, finish } = geometry.attributes;
      const rgb = new Color(),
        seen = new Set<number>();
      let balcony = 0;
      for (let i = 0; i < color.count; i++) {
        const tone = rgb.fromBufferAttribute(color, i).getHex();
        if (patina.has(tone)) {
          expect(finish.getX(i)).toBe(Finish.metal);
          seen.add(tone);
        }
        if (tone === 0x8d5744 && id === "lagoonHall") {
          expect(finish.getX(i)).toBe(Finish.wood);
          balcony++;
        }
      }
      expect(seen).toEqual(patina);
      if (id === "lagoonHall") expect(balcony).toBeGreaterThan(0);
    } finally {
      geometry.dispose();
    }
  },
);

// Include the earth-stained toe of each curb as well as the flat stones.
it.each(["town", "wonder", "alpineHall", "lagoonHall"] as const)(
  "keeps the paving on %s stone",
  (id) => {
    const { geometry } = decodeArtwork(artwork[id], undefined, id);
    try {
      const { color, finish, position } = geometry.attributes;
      const sandstone = new Set([
        0x7f6e53, 0x7a684f, 0x776349, 0x77644a, 0x836d55, 0x725e41, 0x8a7359,
        0x937e6b, 0x9f8e73, 0x847661, 0x907d65, 0x96846b, 0xa18c74, 0x86725e,
        0xa18e79, 0xa28e79, 0x927d70, 0xae9b87, 0x968576, 0x9c8b79, 0xa5957d,
        0xb4a18b,
      ]);
      const rgb = new Color(),
        seen = new Set<number>();
      for (let i = 0; i < color.count; i++) {
        if (position.getY(i) > 0.19) continue;
        const tone = rgb.fromBufferAttribute(color, i).getHex();
        if (!sandstone.has(tone)) continue;
        expect(finish.getX(i)).toBe(Finish.stone);
        seen.add(tone);
      }
      expect(seen).toEqual(sandstone);
    } finally {
      geometry.dispose();
    }
  },
);
