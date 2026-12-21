import { type BatchedMesh, Matrix4, type Scene, Triangle, Vector3 } from 'three';

// Read actual batched triangles. A separately calculated tool position or
// an animated rock that follows the pick through the air cannot pass.
export function submitted(scene: Scene, name: string, index = 0) {
  const mesh = scene.getObjectByName('Foundry ' + name) as BatchedMesh;
  const { vertexStart, vertexCount, indexStart, indexCount } = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(index))!;
  const matrix = mesh.getMatrixAt(index, new Matrix4());
  const position = mesh.geometry.getAttribute('position');
  const vertices = Array.from({ length: vertexCount }, (_, i) =>
    new Vector3().fromBufferAttribute(position, vertexStart + i).applyMatrix4(matrix));
  const corners = Array.from({ length: indexCount }, (_, i) =>
    vertices[mesh.geometry.index!.getX(indexStart + i) - vertexStart]!);
  return { vertices, corners, matrix };
}

export function clearance(tool: Vector3[], surface: Vector3[]) {
  const edge = Math.min(...tool.map(v => v.y));
  const triangle = new Triangle();
  const closest = new Vector3();
  let squared = Infinity;
  const points = tool.filter(point => point.y <= edge + .045);
  // The closest vertex on the blade can be different for each triangle.
  // Reject only a point outside the triangle's bounds by more than the
  // best distance so far. Keep the exact surface test for every contender.
  for (let i = 0; i < surface.length; i += 3) {
    const a = surface[i]!, b = surface[i + 1]!, c = surface[i + 2]!;
    const lowX = Math.min(a.x, b.x, c.x), highX = Math.max(a.x, b.x, c.x);
    const lowY = Math.min(a.y, b.y, c.y), highY = Math.max(a.y, b.y, c.y);
    const lowZ = Math.min(a.z, b.z, c.z), highZ = Math.max(a.z, b.z, c.z);
    triangle.set(a, b, c);
    for (const point of points) {
      const x = Math.max(lowX - point.x, 0, point.x - highX);
      if (x * x > squared) continue;
      const y = Math.max(lowY - point.y, 0, point.y - highY);
      if (x * x + y * y > squared) continue;
      const z = Math.max(lowZ - point.z, 0, point.z - highZ);
      if (x * x + y * y + z * z > squared) continue;
      squared = Math.min(squared, point.distanceToSquared(triangle.closestPointToPoint(point, closest)));
    }
  }
  return Math.sqrt(squared);
}
