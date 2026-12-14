// Closed clothing sits on the body. The free-hanging aprons can be seen
// from either side. A separate lining keeps the two surfaces apart.
export function fabricQuad(g, k, stride, inside = false) {
  const a = k - stride - 1,
    b = k - stride,
    d = k - 1;
  if (inside) {
    g.face(k, b, a);
    g.face(d, k, a);
  } else {
    g.face(a, b, k);
    g.face(a, k, d);
  }
}
