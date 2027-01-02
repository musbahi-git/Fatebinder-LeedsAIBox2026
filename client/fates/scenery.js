// The large plain things: water, mist, ore seen through rock, words that hang
// in the air, and the rope when there is one.

import * as THREE from 'three';

function plane(height, colour, opacity) {
  const material = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const uniforms = { t: { value: 0 }, strength: { value: height } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float t; uniform float strength; varying vec3 at;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nat = (modelMatrix * vec4(position, 1.0)).xyz; transformed.z += strength * (sin(at.x * 1.3 + t * 1.4) + sin(at.z * 1.7 - t * 1.1));');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float t; varying vec3 at;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wv = sin(at.x * 2.3 + t * 1.3 + 1.6 * sin(at.z * 1.4 + t * 0.6)) * sin(at.z * 2.1 - t + sin(at.x * 1.1));
        diffuseColor.rgb *= 0.75 + 0.5 * wv; diffuseColor.a *= (0.82 + 0.3 * wv) * smoothstep(15.0, 6.0, length(at.xz - cameraPosition.xz));`);
  };
  const made = new THREE.Mesh(new THREE.PlaneGeometry(30, 30, 30, 30).rotateX(-Math.PI / 2), material);
  made.visible = false;
  made.renderOrder = 3;
  return { mesh: made, uniforms, opacity, level: 0, k: 0 };
}

function lettering(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const g = canvas.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const words = text.split(' ');
  let size = 92;
  let lines = [];
  // Two lines at most, and as large as fits.
  for (; size > 34; size -= 6) {
    g.font = `600 ${size}px Georgia, serif`;
    lines = [''];
    for (const word of words) {
      const longer = `${lines[lines.length - 1]} ${word}`.trim();
      if (g.measureText(longer).width > 980) lines.push(word); else lines[lines.length - 1] = longer;
    }
    if (lines.length <= 2) break;
  }
  g.shadowColor = '#ff6a1a';
  g.shadowBlur = 22;
  g.fillStyle = '#ffe9cf';
  lines.slice(0, 2).forEach((line, i) => g.fillText(line, 512, 128 + (i - (Math.min(2, lines.length) - 1) / 2) * size * 1.15));
  return new THREE.CanvasTexture(canvas);
}

export function createScenery(scene) {
  const water = plane(0.045, 0x1d5d78, 0.72);
  const mist = plane(0.14, 0xb9aea6, 0.34);
  scene.add(water.mesh, mist.mesh);

  // Ore through rock: small bright cubes that ignore what is in front of them.
  const most = 220;
  const ore = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.5, 0.5),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), most);
  ore.count = 0;
  ore.frustumCulled = false;
  ore.visible = false;
  ore.renderOrder = 5;
  ore.setColorAt(0, new THREE.Color(1, 1, 1));
  scene.add(ore);
  const put = new THREE.Matrix4();
  const shade = new THREE.Color();
  let oreK = 0;

  // A rope of short knots, so it can hang slack and pull straight.
  const knots = 26;
  const rope = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 1), new THREE.MeshLambertMaterial({ color: 0xa98254 }), knots);
  rope.frustumCulled = false;
  rope.visible = false;
  scene.add(rope);
  const link = new THREE.Object3D();
  const span = new THREE.Vector3();
  const hang = (out, from, to, share, slack) => out.lerpVectors(from, to, share).setY(from.y + (to.y - from.y) * share - slack * 4 * share * (1 - share));
  const held = new THREE.Vector3();
  const tied = new THREE.Vector3();

  const words = new THREE.Group();
  scene.add(words);
  let wordsK = 0;
  let said = '';
  let map = null;

  function surface(sheet, want, feet, dt, t, at) {
    sheet.k += (want - sheet.k) * Math.min(1, dt * 0.9);
    sheet.mesh.visible = sheet.k > 0.02;
    if (!sheet.mesh.visible) { sheet.level = feet; return; }
    sheet.level += (feet - sheet.level) * Math.min(1, dt * 1.6);
    sheet.mesh.position.set(Math.round(at.x), sheet.level + sheet.k - 0.12, Math.round(at.z));
    sheet.mesh.material.opacity = Math.min(1, sheet.k * 3) * sheet.opacity;
    sheet.uniforms.t.value = t % 600;
  }

  return {
    ease(dt, t, want, c) {
      surface(water, want.water ?? 0, c.feet, dt, t, c.at);
      surface(mist, (want.mist ?? 0) * 0.5, c.feet, dt, t, c.at);

      oreK += ((want.seen ?? 0) - oreK) * Math.min(1, dt * 2);
      ore.visible = oreK > 0.02;
      if (ore.visible) {
        const found = c.ores();
        ore.count = Math.min(most, found.length);
        for (let i = 0; i < ore.count; i += 1) {
          const { x, y, z, type } = found[i];
          const gap = Math.hypot(x - c.at.x, y - c.at.y, z - c.at.z);
          const beat = 0.75 + 0.25 * Math.sin(t * 2.4 + x + y * 2 + z);
          put.makeScale(beat, beat, beat).setPosition(x, y, z);
          ore.setMatrixAt(i, put);
          ore.setColorAt(i, shade.setHex(type === 3 ? 0x5fe6ff : 0xffb734).multiplyScalar(Math.max(0, 1 - gap / 20)));
        }
        ore.instanceMatrix.needsUpdate = true;
        ore.instanceColor.needsUpdate = true;
        ore.material.opacity = Math.min(1, oreK * 1.1);
      }

      rope.visible = Boolean(want.rope);
      if (rope.visible) {
        held.set(c.x + c.right.x * 0.12 + c.ahead.x * 0.22, c.y - 0.75, c.z + c.right.z * 0.12 + c.ahead.z * 0.22);
        tied.set(want.rope.x, want.rope.y - 1.45, want.rope.z);
        const slack = Math.max(0.05, 1.1 - held.distanceTo(tied) * 0.13);
        for (let i = 0; i < knots; i += 1) {
          hang(link.position, tied, held, (i + 0.5) / knots, slack);
          hang(span, tied, held, (i + 1) / knots, slack);
          link.lookAt(span);
          link.scale.set(1, 1, Math.max(0.02, link.position.distanceTo(span) * 2.1));
          link.updateMatrix();
          rope.setMatrixAt(i, link.matrix);
        }
        rope.instanceMatrix.needsUpdate = true;
      }

      wordsK += ((want.words ?? 0) - wordsK) * Math.min(1, dt * 1.5);
      if (wordsK > 0.02 && want.text && want.text !== said) {
        said = want.text;
        for (const sprite of words.children) sprite.material.dispose();
        words.clear();
        map?.dispose();
        map = lettering(said);
        for (let i = 0; i < 5; i += 1) {
          const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
          const a = (i / 5) * Math.PI * 2 + 0.3;
          sprite.userData = { a, r: 3.4 + (i % 2) * 1.6, h: 0.35 + (i % 3) * 0.55 };
          sprite.scale.set(3.6, 0.9, 1);
          words.add(sprite);
        }
      }
      words.visible = wordsK > 0.02;
      if (words.visible) {
        words.position.lerp(c.at, words.userData.placed ? Math.min(1, dt * 0.8) : 1);
        words.userData.placed = true;
        for (const sprite of words.children) {
          const { a, r, h } = sprite.userData;
          const turn = a + t * 0.07;
          sprite.position.set(Math.cos(turn) * r, h + Math.sin(t * 0.8 + a * 3) * 0.12, Math.sin(turn) * r);
          sprite.material.opacity = Math.min(1, wordsK * 1.2) * 0.92;
        }
      } else { words.userData.placed = false; said = ''; }
    },
    get active() {
      return [water.mesh.visible && 'water', mist.mesh.visible && 'mist', ore.visible && 'seen', words.visible && 'words', rope.visible && 'rope'].filter(Boolean);
    },
  };
}
