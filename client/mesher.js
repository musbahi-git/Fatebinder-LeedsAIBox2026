// Turns a chunk of blocks into the faces somebody could actually see.
//
// A face is drawn only where solid rock meets open air. Everything else is
// inside the stone, and drawing it costs a small graphics chip more than the
// whole visible cave does. Corners where blocks crowd a face are darkened, which
// is what gives a dug-out room its depth.
//
// Plain data in and out, so it can be tested without a browser.

import { blockShade } from './shade.js';

/** What a lookup outside the chunk returns when that rock has not arrived. */
export const UNKNOWN = 255;

// Axis the face looks along, and the axes its texture runs along.
const FACES = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
];
const CORNERS = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
// Brightness of a corner by how many of its three neighbours are open.
const CROWDED = [0.5, 0.68, 0.84, 1];

/**
 * @param voxels  Uint8Array of size³ block types, x fastest, then y, then z
 * @param size    blocks along one side
 * @param origin  world position of block 0,0,0
 * @param outside (x, y, z) => block type just beyond the chunk, in chunk
 *                coordinates, or UNKNOWN
 * @returns Map of block type to { position, normal, uv, color, index }, with
 *          positions measured from the middle of the chunk
 */
export function meshChunk(voxels, size, origin, outside = () => UNKNOWN) {
  const pad = size + 2;
  const padded = new Uint8Array(pad * pad * pad);
  const step = [1, pad, pad * pad];
  for (let z = -1; z <= size; z += 1) {
    for (let y = -1; y <= size; y += 1) {
      const row = (y + 1) * pad + (z + 1) * pad * pad;
      const inner = y >= 0 && y < size && z >= 0 && z < size;
      if (inner) {
        const from = y * size + z * size * size;
        padded.set(voxels.subarray(from, from + size), row + 1);
        padded[row] = outside(-1, y, z);
        padded[row + size + 1] = outside(size, y, z);
      } else {
        for (let x = -1; x <= size; x += 1) padded[row + x + 1] = outside(x, y, z);
      }
    }
  }

  const along = (axis) => axis[0] * step[0] + axis[1] * step[1] + axis[2] * step[2];
  const faces = FACES.map((f) => ({ ...f, dn: along(f.n), du: along(f.u), dv: along(f.v) }));

  const counts = new Map();
  for (let z = 0; z < size; z += 1) for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const at = x + 1 + (y + 1) * pad + (z + 1) * pad * pad;
    const type = padded[at];
    if (type === 0) continue;
    for (const f of faces) if (padded[at + f.dn] === 0) counts.set(type, (counts.get(type) ?? 0) + 1);
  }

  const built = new Map();
  for (const [type, count] of counts) {
    built.set(type, {
      position: new Float32Array(count * 12),
      normal: new Int8Array(count * 12),
      uv: new Uint8Array(count * 8),
      color: new Float32Array(count * 12),
      index: count * 4 > 65535 ? new Uint32Array(count * 6) : new Uint16Array(count * 6),
      faces: 0,
    });
  }

  const solid = (i) => padded[i] !== 0 && padded[i] !== UNKNOWN;
  const half = size / 2;
  const light = [0, 0, 0, 0];
  for (let z = 0; z < size; z += 1) for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const at = x + 1 + (y + 1) * pad + (z + 1) * pad * pad;
    const type = padded[at];
    if (type === 0) continue;
    let shade = 0;
    for (const f of faces) {
      const front = at + f.dn;
      if (padded[front] !== 0) continue;
      shade ||= blockShade(origin[0] + x, origin[1] + y, origin[2] + z);
      const out = built.get(type);
      const face = out.faces;
      out.faces += 1;
      for (let c = 0; c < 4; c += 1) {
        const [cu, cv] = CORNERS[c];
        const a = solid(front + cu * f.du);
        const b = solid(front + cv * f.dv);
        const open = a && b ? 0 : 3 - a - b - solid(front + cu * f.du + cv * f.dv);
        light[c] = CROWDED[open];
        const v = face * 4 + c;
        for (let i = 0; i < 3; i += 1) {
          const middle = (i === 0 ? x : i === 1 ? y : z) - half;
          out.position[v * 3 + i] = middle + (f.n[i] + cu * f.u[i] + cv * f.v[i]) * 0.5;
          out.normal[v * 3 + i] = f.n[i] * 127;
          out.color[v * 3 + i] = shade * light[c];
        }
        out.uv[v * 2] = cu > 0 ? 1 : 0;
        out.uv[v * 2 + 1] = cv > 0 ? 1 : 0;
      }
      // Split the square along its brighter diagonal, or the shading creases.
      const v = face * 4;
      const order = light[0] + light[3] > light[1] + light[2]
        ? [0, 2, 3, 0, 3, 1]
        : [0, 2, 1, 2, 3, 1];
      for (let i = 0; i < 6; i += 1) out.index[face * 6 + i] = v + order[i];
    }
  }
  return built;
}

/**
 * The first solid block along a line. Blocks are centred on whole numbers.
 * The block the line starts in is skipped, so a view from inside one still works.
 */
export function castRay(origin, direction, reach, solidAt) {
  const length = Math.hypot(...direction);
  if (!length) return null;
  const cell = [0, 0, 0], stride = [0, 0, 0], next = [0, 0, 0], span = [0, 0, 0];
  for (let i = 0; i < 3; i += 1) {
    const d = direction[i] / length;
    cell[i] = Math.round(origin[i]);
    stride[i] = Math.sign(d);
    span[i] = d === 0 ? Infinity : Math.abs(1 / d);
    next[i] = d === 0 ? Infinity : (cell[i] + stride[i] * 0.5 - origin[i]) / d;
  }
  for (;;) {
    const i = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : (next[1] < next[2] ? 1 : 2);
    const distance = next[i];
    if (!(distance <= reach)) return null;
    cell[i] += stride[i];
    next[i] += span[i];
    if (solidAt(cell[0], cell[1], cell[2])) return { x: cell[0], y: cell[1], z: cell[2], distance };
  }
}
