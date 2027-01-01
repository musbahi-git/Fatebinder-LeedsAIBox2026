/** A steady brightness for one block position, between 0.8 and 1.08. */
export function blockShade(x, y, z) {
  let h = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77) ^ Math.imul(z, 0xc2b2ae3d);
  h = Math.imul(h ^ (h >>> 15), 0x2545f491);
  return 0.8 + (((h ^ (h >>> 13)) >>> 0) / 4294967296) * 0.28;
}
