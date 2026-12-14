// A swatch can appear in different materials even on a single building.
// Tag only the parts already assembled. Later children keep their own finish.
const marks = new WeakMap();

export function markSurface(group, type) {
  group.traverseVisible((part) => {
    if (part.isMesh) marks.set(part, type);
  });
}

// The 3d-maker opaque bake emits visible meshes in traversal order.
// Its mesh boundaries are disjoint. Preserve them through the packer's
// corner welding and record contiguous runs in the existing actor format.
export function applyFinishes(root, opaque) {
  const ranges = {};
  let end = 0;
  root.traverseVisible((part) => {
    if (!part.isMesh) return;
    const start = end;
    const g = part.geometry;
    end += (g.index?.count ?? g.attributes.position.count) * (part.isInstancedMesh ? part.count : 1);
    const type = marks.get(part);
    if (!type || end === start) return;
    const runs = (ranges[type] ??= []);
    if (runs.at(-1) === start) runs[runs.length - 1] = end;
    else runs.push(start, end);
  });
  if (Object.keys(ranges).length === 0) return;
  if (end !== opaque.index.count) throw new Error('Building material ranges disagree with the opaque bake');
  const materials = new Array(opaque.attributes.position.count);
  for (const [type, runs] of Object.entries(ranges)) {
    for (let i = 0; i < runs.length; i += 2) {
      for (let j = runs[i]; j < runs[i + 1]; j++) materials[opaque.index.array[j]] = type;
    }
  }
  opaque.userData.surfaces = { ranges, materials };
}
