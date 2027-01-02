// What a fate does to your sight.
//
// The cave is drawn out of sight, and one shader draws that picture on the
// screen through whatever is wrong with your eyes. That shader is put
// together from the pieces below and holds only the ones in use, so a phone
// pays for what it can see and nothing at all when no fate needs this.
//
// Each piece says where in the picture to look (warp), how to read it (mix),
// what to do with the colour (tone), or what lies on top (over). `a` is how
// strongly it has hold, `t` is time in seconds, `v` is the place on the screen
// from 0 to 1 and `q` is the same measured from the middle in equal units.

import * as THREE from 'three';

const PIECES = {
  // ── Where to look ─────────────────────────────────────────────────────
  halves: { warp: 'uv.x = mix(uv.x, fract(uv.x * 2.0) * 0.5 + 0.25, step(0.001, a));', over: 'c *= 1.0 - smoothstep(0.004, 0.0, abs(v.x - 0.5));' },
  facets: { warp: 'vec2 fc = vec2(14.0 - 7.0 * a) * vec2(asp, 1.0); vec2 fr = uv * fc; fr.x += 0.5 * mod(floor(fr.y), 2.0); vec2 fg = fract(fr) - 0.5; vec2 fm = (floor(fr) + 0.5 - vec2(0.5 * mod(floor(fr.y), 2.0), 0.0)) / fc; uv = mix(uv, fm + fg * 0.22, 0.92); facet = length(fg);', head: 'float facet = 0.0;', over: 'c *= 1.0 - 0.75 * a * smoothstep(0.36, 0.52, facet);' },
  kaleido: { warp: 'vec2 kq = (uv - 0.5) * vec2(asp, 1.0); float kr = length(kq); float ka = atan(kq.y, kq.x) + t * 0.12; float ks = 6.28318 / (4.0 + floor(a * 4.0)); ka = abs(mod(ka, ks) - ks * 0.5) - 1.3 + 0.9 * sin(t * 0.23); uv = mix(uv, vec2(cos(ka), sin(ka)) * kr / vec2(asp, 1.0) + 0.5, smoothstep(0.02, 0.1 + 0.25 * (1.0 - a), kr));' },
  shatter: { warp: 'vec2 sg = uv * vec2(asp, 1.0) * 5.0; vec2 sb = floor(sg); float sd = 9.0; float s2 = 9.0; vec2 sid = vec2(0.0); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = sb + vec2(float(i), float(j)); vec2 h = hash2(o); float d = length(o + h - sg); if (d < sd) { s2 = sd; sd = d; sid = h; } else if (d < s2) s2 = d; } uv += (sid - 0.5) * 0.11 * a; crack = s2 - sd;', head: 'float crack = 1.0;', over: 'c += 0.35 * a * smoothstep(0.05, 0.0, crack);' },
  rift: { warp: 'float rj = 0.5 + 0.035 * sin(v.y * 23.0) + 0.02 * sin(v.y * 61.0); float rs = step(rj, v.x) * 2.0 - 1.0; uv.y += rs * a * (0.07 + 0.05 * sin(t * 0.7)); uv.x -= rs * a * 0.03; riftd = abs(v.x - rj);', head: 'float riftd = 1.0;', over: 'c = mix(c, vec3(0.0), smoothstep(0.03 * a, 0.0, riftd));' },
  slice: { warp: 'float sl = floor(v.y * 26.0); float sn = hash(vec2(sl, floor(t * 7.0))); uv.x += (sn - 0.5) * 0.3 * a * step(0.72, hash(vec2(sl * 1.7, floor(t * 4.0))));' },
  pixel: { warp: 'vec2 pn = vec2(asp, 1.0) * mix(200.0, 62.0, a); uv = (floor(uv * pn) + 0.5) / pn;' },
  bulge: { warp: 'vec2 bd = uv - 0.5; float br = length(bd * vec2(asp, 1.0)); uv = 0.5 + bd * (1.0 - 0.55 * a * (1.0 - smoothstep(0.0, 0.62, br)));' },
  pinch: { warp: 'vec2 pd = uv - 0.5; float pr = dot(pd, pd); uv = 0.5 + pd * (1.0 + a * (0.9 * pr + 0.25 * sin(t * 1.7) * pr));' },
  swirl: { warp: 'vec2 wd = (uv - 0.5) * vec2(asp, 1.0); float wr = length(wd); float wa = a * 1.5 * sin(t * 0.5) * (1.0 - smoothstep(0.0, 0.85, wr)); wd = mat2(cos(wa), -sin(wa), sin(wa), cos(wa)) * wd; uv = wd / vec2(asp, 1.0) + 0.5;' },
  ripple: { warp: 'uv += a * vec2(sin(v.y * 17.0 + t * 1.9), cos(v.x * 14.0 + t * 1.5)) * 0.012;', tone: 'c = mix(c, c * vec3(0.62, 0.95, 1.12), 0.6 * a);' },
  haze: { warp: 'float hh = noise(vec2(v.x * 9.0, v.y * 7.0 - t * 2.2)); uv += a * (hh - 0.5) * vec2(0.022, 0.03) * (1.25 - v.y);' },
  shock: { warp: 'float sp = fract(t / 5.5); float sw = length(q) - sp * 1.9; uv += normalize(q + 1e-4) * a * 0.09 * exp(-sw * sw * 90.0) * (1.0 - sp);' },
  hum: { warp: 'uv.x += a * 0.006 * sin(v.y * 190.0 + t * 30.0); uv.y += a * 0.003 * sin(t * 47.0);' },
  drops: { warp: 'for (int i = 0; i < 2; i++) { float fi = float(i); vec2 g = v * vec2(asp, 1.0) * (7.0 + fi * 5.0); g.y += t * (0.5 + fi * 0.35) + hash(vec2(floor(g.x), fi)) * 7.0; vec2 h = hash2(floor(g) + fi * 31.0); vec2 d = fract(g) - 0.25 - h * 0.5; float on = step(h.x, 0.25 + 0.5 * a); float r = 0.19 * h.y + 0.05; float m = smoothstep(r, 0.0, length(d * vec2(1.0, 0.62))) * on; uv -= d * m * 0.34 * a; wet += m; }', head: 'float wet = 0.0;', over: 'c += 0.1 * a * wet;' },

  // ── How to read it ────────────────────────────────────────────────────
  double: { mix: 'c = mix(c, S(uv + a * vec2(0.045 * sin(t * 0.8) + 0.03, 0.014 * cos(t * 1.1))), 0.5);' },
  split: { mix: 'vec2 so = q * 0.022 * a + 0.003 * a * vec2(sin(t * 3.0), 0.0); c = vec3(S(uv + so).r, c.g, S(uv - so).b);' },
  rush: { mix: 'if (moving > 0.02) { vec3 ru = c; for (int i = 1; i < 7; i++) ru += S(mix(uv, vec2(0.5), float(i) * 0.03 * a * moving)); c = ru / 7.0; }' },
  bloom: { mix: 'vec3 bl = vec3(0.0); for (int i = 0; i < 8; i++) { float ba = float(i) * 0.7854; vec2 bo = vec2(cos(ba), sin(ba) * asp); vec3 b1 = S(uv + bo * 0.012); vec3 b2 = S(uv + bo * 0.03); bl += max(b1 - 0.32, 0.0) + max(b2 - 0.38, 0.0) * 0.8; } c += bl * 0.24 * a;' },
  ink: { mix: 'float ig = 0.0; { vec2 e = 1.5 / size; float l = L(S(uv)); ig = abs(L(S(uv + vec2(e.x, 0.0))) - l) + abs(L(S(uv + vec2(0.0, e.y))) - l) + abs(L(S(uv - vec2(e.x, 0.0))) - l); } float il = L(c); float ih = step(0.5, fract((v.x * asp + v.y) * 90.0)) * step(il, 0.17) + step(0.5, fract((v.x * asp - v.y) * 90.0)) * step(il, 0.08); vec3 paper = vec3(0.93, 0.88, 0.77) - 0.06 * noise(v * 190.0); c = mix(c, mix(paper, vec3(0.1, 0.07, 0.09), clamp(ig * 9.0 + ih * 0.5, 0.0, 1.0)), a);' },

  // ── What to do with the colour ────────────────────────────────────────
  grey: { tone: 'c = mix(c, vec3(L(c)) * 1.15, a);' },
  sepia: { tone: 'c = mix(c, L(c) * vec3(1.45, 1.12, 0.78), a);' },
  negative: { tone: 'c = mix(c, vec3(1.0) - c.bgr * 1.25, a);' },
  poster: { tone: 'c = mix(c, floor(pow(c, vec3(0.8)) * 5.0 + 0.5) / 5.0, a);' },
  hue: { tone: '{ float ha = a * (t * 0.9 + length(q) * 1.5); vec3 k = vec3(0.57735); float cs = cos(ha); c = c * cs + cross(k, c) * sin(ha) + k * dot(k, c) * (1.0 - cs); c = max(c, 0.0); }' },
  pastel: { tone: 'c = mix(c, 0.32 + 0.68 * mix(vec3(L(c)), c, 0.75).brg, a * 0.75);' },
  gold: { tone: '{ float gk = smoothstep(0.1, 0.34, min(c.r, c.g) - c.b) * smoothstep(0.3, 0.55, c.g); c = mix(mix(c, vec3(L(c)) * 0.8, a), c * (1.0 + 0.5 * a), gk); }' },
  night: { tone: 'c = mix(c, vec3(0.25, 1.0, 0.4) * pow(L(c), 0.72) * 1.35 + 0.05 * hash(v * size + t), a);' },
  thermal: { tone: '{ float h = clamp(pow(L(c), 0.75) * 1.5, 0.0, 1.0); vec3 th = mix(vec3(0.03, 0.0, 0.25), vec3(0.75, 0.05, 0.5), smoothstep(0.05, 0.4, h)); th = mix(th, vec3(1.0, 0.6, 0.05), smoothstep(0.35, 0.68, h)); th = mix(th, vec3(1.0, 1.0, 0.85), smoothstep(0.65, 1.0, h)); c = mix(c, th, a); }' },
  glare: { tone: '{ float g = L(c); c = mix(c, vec3(1.0, 0.97, 0.9) * (0.16 + 1.9 * g), a * 0.85 * smoothstep(0.1, 0.6, g + 0.16 * (1.0 - length(q)))); }' },
  dither: { tone: '{ vec2 dp = floor(v * size / max(2.0, size.y / 260.0)); float dm = (mod(dp.x, 2.0) * 2.0 + mod(dp.y + dp.x, 2.0)) * 0.25 - 0.375; float dl = clamp(floor(pow(L(c), 0.7) * 3.4 + dm + 0.5), 0.0, 3.0); vec3 dc = dl < 0.5 ? vec3(0.06, 0.1, 0.09) : dl < 1.5 ? vec3(0.19, 0.38, 0.23) : dl < 2.5 ? vec3(0.53, 0.66, 0.26) : vec3(0.84, 0.9, 0.55); c = mix(c, dc, a); }' },
  throb: { tone: '{ float th = pow(max(0.0, sin(t * 6.0)) * step(0.5, fract(t * 0.477)), 3.0); c *= 1.0 + 0.3 * a * th; c = mix(c, c * vec3(1.35, 0.6, 0.55), a * (0.25 + 0.5 * th) * smoothstep(0.1, 0.9, length(q))); }' },

  // Last of all, or whatever brightens the picture would brighten it again
  // every frame until nothing else was left.
  trails: { last: 'c = mix(c, max(c, texture2D(prev, v).rgb * 0.97), 0.45 + 0.5 * a);', feedback: true },

  // ── What lies on top ──────────────────────────────────────────────────
  scan: { over: 'c *= 1.0 - 0.3 * a * step(0.5, fract(v.y * size.y / 4.0)); c += a * 0.07 * smoothstep(0.03, 0.0, abs(fract(t * 0.16) - v.y)); c *= 1.0 - 0.5 * a * smoothstep(0.55, 1.0, length(q));' },
  film: { over: '{ float ft = floor(t * 13.0); c *= 1.0 - 0.13 * a * hash(vec2(ft, 1.0)); float fx = hash(vec2(ft * 0.37, 2.0)); c += 0.35 * a * smoothstep(0.0022, 0.0, abs(v.x - fx)) * step(0.45, hash(vec2(ft, 3.0))); vec2 fd = v - hash2(vec2(ft, 4.0)); c *= 1.0 - 0.8 * a * smoothstep(0.014, 0.008, length(fd * vec2(asp, 1.0))); c += (hash(v * size + ft) - 0.5) * 0.13 * a; c *= 1.0 - 0.7 * a * smoothstep(0.5, 1.05, length(q)); }' },
  frost: { over: '{ float fn = noise(v * vec2(asp, 1.0) * 11.0) * 0.6 + noise(v * vec2(asp, 1.0) * 37.0) * 0.4; float fe = smoothstep(1.0 - 0.38 * a, 1.16 - 0.16 * a, length(q) + fn * 0.55); c = mix(c, vec3(0.78, 0.9, 1.0) * (0.55 + 0.5 * fn), fe * 0.9); c = mix(c, c * vec3(0.72, 0.92, 1.2), 0.6 * a); }' },
  blood: { over: '{ float bn = noise(vec2(v.x * 12.0, v.y * 2.5 + t * 0.06)); float be = smoothstep(0.78 - 0.3 * a, 1.25, length(q) + 0.45 * bn); c = mix(c, vec3(0.32, 0.0, 0.0), be * 0.92); c *= mix(vec3(1.0), vec3(1.2, 0.72, 0.66), 0.7 * a); }' },
  blots: { over: '{ float bo = noise(v * vec2(asp, 1.0) * 3.2 + vec2(0.0, t * 0.05)) * 0.65 + noise(v * vec2(asp, 1.0) * 8.0 + vec2(0.0, t * 0.12)) * 0.35; float bl2 = smoothstep(0.74 - 0.13 * a, 0.78 - 0.13 * a, bo + 0.12 * length(q)); c = mix(c, vec3(0.02, 0.015, 0.03), bl2 * 0.96 * smoothstep(0.0, 0.25, a)); }' },
  fade: { over: '{ float fw = smoothstep(1.0 - 0.6 * a, 1.25 - 0.3 * a, length(q) + 0.25 * noise(v * 6.0 + t * 0.2)); c = mix(c, vec3(0.94, 0.9, 0.85), fw); }' },
  lids: { over: '{ float lc = pow(max(0.0, sin(t * 0.9)), 7.0) + 0.65 * pow(max(0.0, sin(t * 2.3 + 1.0)), 24.0); float lo = mix(1.05, 0.02, clamp(lc * 1.2, 0.0, 1.0) * a) - 0.24 * a; float ld = abs(q.y) * 0.95 + q.x * q.x * 0.22; c *= 1.0 - smoothstep(lo - 0.12, lo + 0.06, ld); }' },
  lapse: { over: '{ float lp = smoothstep(0.86 - 0.1 * a, 0.93 - 0.1 * a, sin(t * 1.25) * 0.5 + 0.5); c *= 1.0 - lp * min(1.0, 0.45 + a); }' },
  gasp: { over: '{ float go = 0.52 + 0.28 * sin(t * 1.9); c *= 1.0 - a * smoothstep(go, go + 0.5, length(q)); c = mix(c, c * vec3(0.95, 1.0, 0.6), 0.6 * a); }' },
  spot: { over: '{ float sr = length(q - vec2(0.05 * sin(t * 0.7), 0.05 * cos(t * 0.9))); c *= mix(1.0, smoothstep(0.52, 0.38, sr) * 1.35 + 0.015, a); }' },
  blindspot: { over: '{ float bs = length(q - 0.06 * vec2(sin(t * 0.9), cos(t * 0.7))); c *= 1.0 - a * 0.98 * smoothstep(0.34, 0.12, bs); }' },
  eclipse: { over: '{ float ed = length(q); float er = 0.15 + 0.2 * a; float ec = smoothstep(0.1, 0.0, ed - er) * step(er, ed); c *= 1.0 - 0.45 * a * smoothstep(1.1, 0.3, ed); c = mix(c, vec3(0.0), smoothstep(er + 0.004, er, ed) * smoothstep(0.0, 0.2, a)); c += vec3(1.0, 0.68, 0.24) * pow(ec, 3.0) * (0.75 + 0.25 * noise(vec2(atan(q.y, q.x) * 7.0, t))) * a; }' },
  holes: { over: '{ vec2 hl = vec2(abs(q.x) - 0.42, q.y * 1.25 + 0.1 * (abs(q.x) - 0.42)); float hd = length(hl); float hr = 1.25 - 0.76 * a; c *= 1.0 - smoothstep(hr - 0.06, hr + 0.03, hd) * smoothstep(0.0, 0.25, a); }' },
  halo: { over: '{ vec2 hq = (q - vec2(0.0, 0.6)) * vec2(1.0, 2.6); float hg = abs(length(hq) - 0.5); c += vec3(1.0, 0.86, 0.45) * a * (0.9 * smoothstep(0.05, 0.0, hg) + 0.3 * smoothstep(0.35, 0.0, hg)); c *= 1.0 + 0.14 * a; }' },
  bars: { over: '{ float bx = abs(fract(v.x * 6.0 + 0.5) - 0.5) / 6.0 * asp; float bw = 0.006 + 0.014 * a; float bm = smoothstep(bw, bw - 0.004, bx) * smoothstep(0.0, 0.2, a); c = mix(c, vec3(0.13, 0.12, 0.13) + 0.22 * smoothstep(bw, 0.0, bx), bm); }' },
  lines: { over: '{ for (int i = 0; i < 4; i++) { float lx = 0.5 + (float(i) - 1.5) * 0.24 + 0.02 * sin(t * 1.3 + float(i) * 2.0) * v.y; float ll = smoothstep(0.0016, 0.0, abs(v.x - mix(lx, 0.5 + (float(i) - 1.5) * 0.1, v.y * 0.6))) * step(0.28, v.y); c = mix(c, vec3(0.86, 0.78, 0.66), ll * a * 0.85); } }' },
  slot: { over: '{ float sh = 1.05 - 0.6 * a + 0.03 * sin(t * 0.8); c *= 1.0 - smoothstep(sh - 0.02, sh, abs(q.y)); }' },
  gnaw: { over: '{ float gn = noise(v * vec2(asp, 1.0) * 16.0) * 0.22 + hash(floor(v * vec2(asp, 1.0) * 42.0)) * 0.1; vec2 ge = min(v, 1.0 - v) * vec2(asp, 1.0); c *= step(0.3 * a * gn * 2.2, min(ge.x, ge.y) + 0.001); }' },
  web: { over: '{ vec2 wc = (v - vec2(0.16, 0.86)) * vec2(asp, 1.0); float wr2 = length(wc); float wth = atan(wc.y, wc.x); float seg = 0.3927; float wk = abs(mod(wth, seg) - seg * 0.5); float spoke = smoothstep(0.0032, 0.0, (seg * 0.5 - wk) * wr2); float ring = smoothstep(0.0045, 0.0, abs(fract(wr2 * (9.0 - 3.0 * a) + wk * 0.75) - 0.5) / 9.0); c = mix(c, vec3(0.82, 0.84, 0.88), clamp(spoke + ring, 0.0, 1.0) * a * 0.6 * smoothstep(0.7 + 1.2 * a, 0.2, wr2)); }' },
  jaws: { over: '{ float jo = 0.98 - (0.46 + 0.16 * sin(t * 1.4)) * a; float jx = abs(fract(v.x * 5.5) - 0.5) * 2.0; float jy = abs(q.y) + 0.06 * sin(v.x * 3.1416); float jt = jo + 0.24 * jx * (0.7 + 0.3 * hash(vec2(floor(v.x * 5.5), step(0.0, q.y)))); float jm = smoothstep(jt, jt + 0.012, jy); vec3 tooth = vec3(0.86, 0.8, 0.66) * (1.05 - 0.55 * jx) * smoothstep(jo + 0.45, jo + 0.1, jy); c = mix(c, mix(vec3(0.16, 0.01, 0.02), tooth, smoothstep(jo + 0.34, jo + 0.2, jy)), jm * smoothstep(0.0, 0.2, a)); }' },
};

export const SCREEN_PIECES = Object.keys(PIECES);

const VERTEX = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

function fragmentFor(names) {
  const parts = names.map((name) => [name, PIECES[name]]);
  const stage = (key) => parts.filter(([, p]) => p[key])
    .map(([name, p]) => `{ float a = k_${name}; ${p[key]} }`).join('\n  ');
  return `
uniform sampler2D tex; uniform sampler2D prev;
uniform vec2 size; uniform float t; uniform float asp; uniform float moving;
${names.map((name) => `uniform float k_${name};`).join('\n')}
varying vec2 v;
float hash(vec2 p) { vec3 h = fract(vec3(p.xyx) * 0.1031); h += dot(h, h.yzx + 33.33); return fract((h.x + h.y) * h.z); }
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 17.31)); }
float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
vec3 S(vec2 p) { return texture2D(tex, clamp(p, 0.001, 0.999)).rgb; }
float L(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
${parts.map(([, p]) => p.head ?? '').filter(Boolean).join('\n')}
void main() {
  vec2 uv = v;
  vec2 q = (v - 0.5) * vec2(asp, 1.0) * 1.35;
  ${stage('warp')}
  vec3 c = S(uv);
  ${stage('mix')}
  ${stage('tone')}
  ${stage('over')}
  ${stage('last')}
  gl_FragColor = vec4(c, 1.0);
}`;
}

export function createScreen(renderer) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const stage = new THREE.Scene();
  stage.add(quad);
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new THREE.Vector2();
  const held = {};              // piece name to how strongly it has hold now
  const made = new Map();       // names joined to a material already built
  let wanted = {};
  let cave = null;             // the cave as it would have looked
  let last = null;             // what was shown a moment ago, for pieces that smear
  let spare = null;
  let fresh = true;

  function material(names) {
    const key = names.join();
    if (made.has(key)) return made.get(key);
    const uniforms = {
      tex: { value: null }, prev: { value: null }, size: { value: size },
      t: { value: 0 }, asp: { value: 1 }, moving: { value: 0 },
    };
    for (const name of names) uniforms[`k_${name}`] = { value: 0 };
    const built = new THREE.ShaderMaterial({
      uniforms, vertexShader: VERTEX, fragmentShader: fragmentFor(names), depthTest: false, depthWrite: false,
    });
    if (made.size > 24) {
      const [oldest, dead] = made.entries().next().value;
      dead.dispose();
      made.delete(oldest);
    }
    made.set(key, built);
    return built;
  }

  // Drawn to in the same colours as the screen itself, so the cave's materials
  // do not have to be built a second time the moment a fate lands.
  function sheet(samples) {
    const target = new THREE.WebGLRenderTarget(size.x, size.y, {
      samples, depthBuffer: samples > 0, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8',
    });
    target.isXRRenderTarget = true;
    return target;
  }

  function sheets(smears) {
    renderer.getDrawingBufferSize(size);
    if (cave && (cave.width !== size.x || cave.height !== size.y)) for (const each of [cave, last, spare]) each?.setSize(size.x, size.y);
    cave ??= sheet(4);
    if (!smears) { fresh = true; return; }
    last ??= sheet(0);
    spare ??= sheet(0);
  }

  const plain = new THREE.ShaderMaterial({
    uniforms: { tex: { value: null } }, vertexShader: VERTEX, depthTest: false, depthWrite: false,
    fragmentShader: 'uniform sampler2D tex; varying vec2 v; void main() { gl_FragColor = vec4(texture2D(tex, v).rgb, 1.0); }',
  });

  function paint(chosen, target) {
    quad.material = chosen;
    renderer.setRenderTarget(target);
    renderer.render(stage, eye);
  }

  return {
    /** Ask for a set of pieces. They ease in, and out again once not asked for. */
    want(pieces) {
      wanted = pieces;
      for (const name in pieces) if (PIECES[name]) held[name] ??= 0;
    },
    ease(dt) {
      for (const name in held) {
        const to = wanted[name] ?? 0;
        held[name] += (to - held[name]) * Math.min(1, dt * 3.2);
        if (to === 0 && Math.abs(held[name]) < 0.01) delete held[name];
      }
    },
    clear() { wanted = {}; for (const name in held) delete held[name]; },
    get active() { return Object.keys(held); },
    /** Draw the cave through everything that has hold of the eyes. */
    draw(now, moving, drawCave) {
      // In the order they are written above, whatever order they arrived in.
      const names = SCREEN_PIECES.filter((name) => name in held);
      if (!names.length) { fresh = true; drawCave(); return; }
      const smears = names.some((name) => PIECES[name].feedback);
      sheets(smears);
      renderer.setRenderTarget(cave);
      drawCave();
      const chosen = material(names);
      const u = chosen.uniforms;
      u.tex.value = cave.texture;
      u.prev.value = fresh ? cave.texture : last.texture;
      u.t.value = (now / 1000) % 3600;
      u.asp.value = size.x / size.y;
      u.moving.value = moving;
      for (const name of names) u[`k_${name}`].value = held[name];
      if (smears) {
        paint(chosen, spare);
        [last, spare] = [spare, last];
        fresh = false;
        plain.uniforms.tex.value = last.texture;
        paint(plain, null);
      } else paint(chosen, null);
    },
    dispose() {
      for (const each of made.values()) each.dispose();
      for (const each of [cave, last, spare]) each?.dispose();
      plain.dispose();
    },
  };
}
