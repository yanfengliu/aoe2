// A seeded lattice in scene units. The bed, exposed soil and the distant
// ridges take differently scaled samples without advancing the tree RNG.
export function noise(x, z, seed = 0) {
  const i = Math.floor(x),
    j = Math.floor(z);
  let u = x - i,
    v = z - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const lattice = (a, b) => {
    let h = Math.imul(a, 0x53a77211) ^ Math.imul(b, 0x3542e88f) ^ Math.imul(seed, 0x667135ed);
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return (h ^ (h >>> 16)) / 2147483648;
  };
  return (
    (1 - v) * ((1 - u) * lattice(i, j) + u * lattice(i + 1, j)) +
    v * ((1 - u) * lattice(i, j + 1) + u * lattice(i + 1, j + 1))
  );
}

export const strata = `
float grain(vec2 p) {
  vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float mist(vec2 p){
  vec2 i=floor(p), u=fract(p);
  u=u*u*(3.-2.*u);
  return mix(mix(grain(i),grain(i+vec2(1.,0.)),u.x),
    mix(grain(i+vec2(0.,1.)),grain(i+vec2(1.,1.)),u.x),u.y);
}
`;
