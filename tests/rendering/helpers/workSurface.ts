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
  for (const point of tool) {
    if (point.y > edge + .045) continue;
    for (let i = 0; i < surface.length; i += 3) {
      triangle.set(surface[i]!, surface[i + 1]!, surface[i + 2]!);
      const hit = triangle.closestPointToPoint(point, closest);
      squared = Math.min(squared, point.distanceToSquared(hit));
    }
  }
  return Math.sqrt(squared);
}
