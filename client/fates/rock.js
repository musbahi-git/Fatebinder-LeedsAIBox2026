// What a fate does to the cave itself.
//
// Every block already goes through one of three materials. These add to their
// shaders: the rock can move, sweat, glow, rust or turn to gold without a
// single block being rebuilt. Movement depends only on where a point is in the
// world, so the faces of neighbouring blocks never come apart.

import * as THREE from 'three';

// Each piece: what it does to a point (move) or to its colour (paint), and to
// the light it gives off by itself (glow). `w` is the place in the world, `n`
// the way the face looks, `a` the strength and `t` the time.
const PIECES = {
  wave: { move: 'p.x += a * 0.34 * sin(w.y * 0.7 + t * 1.2); p.y += a * 0.22 * sin((w.x + w.z) * 0.45 + t * 0.9);' },
  breathe: { move: 'vec3 bv = w - eye; float bd = length(bv) + 0.001; p -= bv / bd * a * 0.34 * sin(t * 2.3) * smoothstep(0.6, 4.0, bd);' },
  sag: { move: 'float sg = sin(w.x * 1.7) * sin(w.z * 1.3 + 2.0) * 0.5 + 0.5; p.y -= a * 0.55 * sg * (0.75 + 0.25 * sin(t * 0.8 + w.x));' },
  frost: { paint: 'float ft = smoothstep(0.1, 0.7, n.y) + 0.45 * rn(w * 1.7); c = mix(c, vec3(0.68, 0.86, 1.0) * (0.55 + 0.4 * rn(w * 7.0)), clamp(ft, 0.0, 1.0) * a * 0.9);' },
  ash: { paint: 'c = mix(c, vec3(0.3, 0.29, 0.29) * (0.55 + 0.5 * rn(w * 5.0)), a * (0.6 + 0.4 * max(n.y, 0.0)));' },
  moss: { paint: 'float ms = smoothstep(0.62 - 0.45 * a, 0.75 - 0.35 * a, rn(w * 0.9) + 0.25 * n.y); c = mix(c, vec3(0.09, 0.34, 0.08) * (0.5 + rn(w * 9.0)), ms * 0.95);' },
  rust: { paint: 'float rs = rn(vec3(w.x * 1.6, w.y * 0.35, w.z * 1.6)); c = mix(c, vec3(0.42, 0.13, 0.03) * (0.5 + 0.9 * rs), a * 0.85);' },
  mud: { paint: 'c = mix(c, vec3(0.1, 0.055, 0.025) * (0.7 + 0.6 * rn(w * 2.0 + vec3(0.0, t * 0.2, 0.0))), a * 0.85 * smoothstep(-0.6, 0.6, n.y + 0.2));' },
  flesh: { paint: 'float fv = rn(w * 1.3 + 0.3 * sin(t * 0.6)); c = mix(c, mix(vec3(0.42, 0.06, 0.08), vec3(0.7, 0.26, 0.24), fv), a * 0.92);', glow: 'g += vec3(0.16, 0.01, 0.02) * a * (0.6 + 0.4 * sin(t * 2.3)) * rn(w * 2.6);' },
  gilt: { paint: 'c = mix(c, vec3(1.0, 0.62, 0.1) * (0.35 + 0.75 * rn(w * 3.1)), a * 0.92);', glow: 'g += vec3(1.0, 0.72, 0.25) * a * (0.05 + 1.1 * pow(rn(w * 6.0 + vec3(0.0, 0.0, t * 0.5)), 9.0));' },
  gloss: { paint: 'c *= 1.0 - 0.25 * a;', glow: 'float gl = pow(clamp(1.0 - abs(dot(normalize(eye - w), n)), 0.0, 1.0), 2.0); g += vec3(0.55, 0.4, 0.34) * a * gl * 0.6;' },
  rainbow: { glow: 'vec3 rb = 0.5 + 0.5 * cos(6.28318 * (w.y * 0.09 + (w.x + w.z) * 0.035 - t * 0.12 + vec3(0.0, 0.33, 0.67))); g += rb * a * 0.36; c = mix(c, c * (0.5 + rb), a);' },
  hot: { glow: 'float hc = abs(rn(w * 1.05) - 0.5) + 0.35 * abs(rn(w * 2.9) - 0.5); g += vec3(1.0, 0.27, 0.03) * a * smoothstep(0.1, 0.0, hc) * (0.8 + 0.35 * sin(t * 1.7 + w.x)); c *= 1.0 - 0.3 * a;' },
  grid: { glow: 'vec3 gr = abs(fract(w) - 0.5); gr = mix(gr, vec3(0.5), step(0.5, abs(n))); float gm = min(min(gr.x, gr.y), gr.z); g += vec3(0.15, 0.95, 0.75) * a * 0.85 * smoothstep(0.035, 0.0, gm);' },
  rings: { glow: 'float rd = length(w - eye); for (int i = 0; i < 3; i++) { float rr = mod(t * 7.0 + float(i) * 8.0, 24.0); g += vec3(0.35, 0.8, 1.0) * a * 1.2 * exp(-pow((rd - rr) * 1.6, 2.0)) * (1.0 - rr / 24.0); }' },
  stars: { glow: 'vec3 sc = floor(w * 4.0); float sh = rh(sc); g += vec3(0.85, 0.9, 1.0) * a * step(0.965, sh) * (0.5 + 0.5 * sin(t * 2.0 + sh * 400.0)) * smoothstep(0.5, 0.1, length(fract(w * 4.0) - 0.5)) * 2.2; c *= 1.0 - 0.6 * a; g += vec3(0.02, 0.02, 0.09) * a;' },
  caustic: { glow: 'float cv = sin(w.x * 1.9 + t * 1.1 + 1.8 * sin(w.z * 1.1 + t * 0.7)) + sin(w.z * 2.1 - t * 0.9 + 1.6 * sin(w.y * 1.3 + w.x + t * 0.5)); g += vec3(0.1, 0.5, 0.62) * a * 0.55 * pow(1.0 - abs(cv) * 0.5, 6.0); c = mix(c, c * vec3(0.45, 0.8, 1.05), a * 0.7);' },
};

export const ROCK_PIECES = [...Object.keys(PIECES), 'seen', 'buried', 'fools'];

const KEYS = Object.keys(PIECES);
const moving = KEYS.filter((key) => PIECES[key].move);
const block = (key, stage) => `if (k_${key} > 0.004) { float a = k_${key}; ${PIECES[key][stage] ?? ''} }`;
const DECLARE = `uniform float fateTime; uniform vec3 fateEye; ${KEYS.map((k) => `uniform float k_${k};`).join(' ')} uniform float fateAny;`;
const NOISE = `
float rh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rn(vec3 x) { vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(rh(i), rh(i + vec3(1,0,0)), f.x), mix(rh(i + vec3(0,1,0)), rh(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(rh(i + vec3(0,0,1)), rh(i + vec3(1,0,1)), f.x), mix(rh(i + vec3(0,1,1)), rh(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

/** Teach the voxel materials every piece above. Costs one test when idle. */
export function createRock(materials) {
  const uniforms = { fateTime: { value: 0 }, fateEye: { value: new THREE.Vector3() }, fateAny: { value: 0 } };
  for (const key of KEYS) uniforms[`k_${key}`] = { value: 0 };
  const [, rock, ore, gem] = materials;
  const looks = { rock: rock.map, ore: ore.map, gem: gem.map };

  for (const material of [rock, ore, gem]) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${DECLARE}\nvarying vec3 fateAt; varying vec3 fateOut;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          fateAt = (modelMatrix * vec4(position, 1.0)).xyz; fateOut = normal;
          if (fateAny > 0.0) { vec3 p = transformed; vec3 w = fateAt; vec3 eye = fateEye; float t = fateTime;
            ${moving.map((key) => block(key, 'move')).join('\n')}
            transformed = p; }`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${DECLARE}\nvarying vec3 fateAt; varying vec3 fateOut;\n${NOISE}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (fateAny > 0.0) { vec3 c = diffuseColor.rgb; vec3 g = vec3(0.0); vec3 w = fateAt; vec3 n = normalize(fateOut); vec3 eye = fateEye; float t = fateTime;
            ${KEYS.filter((key) => PIECES[key].paint || PIECES[key].glow).map((key) => `${block(key, 'paint')}\n${block(key, 'glow')}`).join('\n')}
            diffuseColor.rgb = c; totalEmissiveRadiance += g; }`);
    };
    material.customProgramCacheKey = () => 'fate-rock';
  }

  const held = {};
  let wanted = {};
  return {
    want(pieces) { wanted = pieces; for (const key of KEYS) if (pieces[key]) held[key] ??= 0; },
    ease(dt, now, eye) {
      for (const key in held) {
        const to = wanted[key] ?? 0;
        held[key] += (to - held[key]) * Math.min(1, dt * 2.4);
        if (to === 0 && held[key] < 0.01) { delete held[key]; uniforms[`k_${key}`].value = 0; } else uniforms[`k_${key}`].value = held[key];
      }
      uniforms.fateAny.value = Object.keys(held).length ? 1 : 0;
      uniforms.fateTime.value = (now / 1000) % 3600;
      uniforms.fateEye.value.copy(eye);
      // Lies about what is rock and what is not are a change of picture.
      const plain = wanted.buried ? looks.rock : null;
      rock.map = wanted.fools ? looks.ore : looks.rock;
      ore.map = plain ?? looks.ore;
      gem.map = plain ?? looks.gem;
    },
    get active() { return Object.keys(held); },
  };
}
