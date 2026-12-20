import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CSS3DObject, CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import type { Spot } from './spots';

/**
 * The cozy home, in first person. You stand in a small wooden cottage at night:
 * fireplace, Christmas tree, armchair, writing desk under the window, wardrobe,
 * notice board, and a front door that opens onto a snowy porch with the mailbox.
 * Tapping something walks the camera there (you sit down at the desk, you step
 * outside to the mailbox) and then the matching panel opens.
 */

export type Place = Spot | 'home';

type View = { pos: THREE.Vector3; look: THREE.Vector3 };
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const VIEWS: Record<Place, View> = {
  home: { pos: v(0.2, 1.62, 2.3), look: v(-0.2, 1.25, -3) },
  wardrobe: { pos: v(-2.0, 1.6, 1.7), look: v(-4, 1.25, 1.7) },
  board: { pos: v(-2.2, 1.62, -0.2), look: v(-4, 1.7, -0.2) },
  fireplace: { pos: v(-1.6, 1.35, -0.7), look: v(-1.6, 0.85, -3) },
  tree: { pos: v(-1.3, 1.45, -0.2), look: v(-3.0, 1.15, -2.2) },
  robot: { pos: v(2.2, 1.5, -0.9), look: v(3.2, 1.2, -2.2) },
  music: { pos: v(0.45, 1.45, -1.6), look: v(0.45, 0.7, -2.55) },
  desk: { pos: v(1.6, 1.22, -1.62), look: v(1.6, 0.62, -2.75) },
  door: { pos: v(5.3, 1.62, 0.4), look: v(12, 1.4, -1.5) },
  mailbox: { pos: v(4.9, 1.6, 0.6), look: v(6.6, 1.05, -0.5) },
};
/**
 * Real, clickable screens placed in the 3D room: the laptop on the desk, the letter
 * from the mailbox, the wardrobe mirror, the notice board and the card over the fireplace.
 * They are HTML laid into 3D space with CSS3DRenderer, so everything happens in the house.
 */
export type SurfaceSpot = 'desk' | 'mailbox' | 'wardrobe' | 'board' | 'fireplace' | 'robot';
type Surface = { center: THREE.Vector3; normal: THREE.Vector3; w: number; h: number; px: number };
const SURFACES: Record<SurfaceSpot, Surface> = {
  desk: { center: v(1.6, 1.084, -2.752), normal: v(0, Math.sin(0.12), Math.cos(0.12)), w: 0.78, h: 0.48, px: 1180 },
  mailbox: { center: v(5.95, 1.42, -0.42), normal: v(-1, 0, 0.25).normalize(), w: 0.62, h: 0.78, px: 700 },
  wardrobe: { center: v(-3.36, 1.25, 1.7), normal: v(1, 0, 0), w: 1.2, h: 0.98, px: 1100 },
  board: { center: v(-3.93, 1.72, -0.2), normal: v(1, 0, 0), w: 1.5, h: 0.95, px: 1180 },
  fireplace: { center: v(-1.6, 2.28, -2.58), normal: v(0, 0, 1), w: 1.0, h: 0.86, px: 980 },
  robot: { center: v(3.2, 1.45, -2.2), normal: v(-0.75, 0, 1).normalize(), w: 0.85, h: 0.95, px: 640 },
};
const ROBOT_DOCK = v(3.25, 0, -1.55);
export const isSurface = (s: string): s is SurfaceSpot => s in SURFACES;

function frameView(sf: Surface, aspect: number, fov: number): View {
  const t = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const dH = sf.h / 0.86 / 2 / t;
  const dW = sf.w / 0.9 / 2 / (t * aspect);
  const d = Math.max(dH, dW);
  return { pos: sf.center.clone().addScaledVector(sf.normal, d), look: sf.center.clone() };
}

const DOOR_IN: View = { pos: v(2.9, 1.6, -0.4), look: v(5, 1.4, -0.4) };
const DOOR_OUT: View = { pos: v(4.7, 1.6, -0.4), look: v(6.6, 1.2, -0.4) };
const DOOR_BACK: View = { pos: v(3.4, 1.6, -0.4), look: v(0, 1.4, -0.4) };

export const ANCHORS: Record<Spot, THREE.Vector3> = {
  wardrobe: v(-3.6, 2.35, 1.7),
  board: v(-3.9, 2.35, -0.2),
  fireplace: v(-1.6, 1.75, -2.6),
  tree: v(-3.0, 2.85, -2.2),
  desk: v(1.6, 1.15, -2.55),
  door: v(3.95, 2.45, -0.4),
  mailbox: v(3.95, 1.85, 0.25),
  robot: v(0, 1.2, 0),
  music: v(0.45, 1.0, -2.55),
};

// ---------- small texture helpers (all drawn in code) ----------
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function planks() {
  return canvasTex(512, 512, (g) => {
    const rows = 6;
    for (let r = 0; r < rows; r++) {
      const y = (r * 512) / rows;
      let x = -rand(0, 200);
      while (x < 512) {
        const w = rand(180, 320);
        const l = rand(30, 42);
        g.fillStyle = `hsl(${rand(22, 30)}, ${rand(42, 52)}%, ${l}%)`;
        g.fillRect(x, y, w, 512 / rows);
        g.strokeStyle = 'rgba(40,20,10,0.25)';
        for (let i = 0; i < 6; i++) {
          g.beginPath();
          const yy = y + rand(4, 512 / rows - 4);
          g.moveTo(x, yy);
          g.bezierCurveTo(x + w / 3, yy + rand(-3, 3), x + (2 * w) / 3, yy + rand(-3, 3), x + w, yy);
          g.stroke();
        }
        g.fillStyle = 'rgba(30,14,6,0.8)';
        g.fillRect(x, y, 3, 512 / rows);
        x += w;
      }
      g.fillStyle = 'rgba(30,14,6,0.85)';
      g.fillRect(0, y, 512, 3);
    }
  }, [3, 3]);
}

function wallpaper() {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#e9cfa8';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#e2c39a';
    for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 14, 256);
    g.fillStyle = '#b3473c';
    for (let y = 16; y < 256; y += 64)
      for (let x = 23; x < 256; x += 64) {
        g.beginPath();
        g.moveTo(x, y - 6);
        g.lineTo(x + 4, y);
        g.lineTo(x, y + 6);
        g.lineTo(x - 4, y);
        g.fill();
      }
  }, [6, 2]);
}

function bricks() {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#5b2a20';
    g.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 12; r++)
      for (let c = -1; c < 5; c++) {
        g.fillStyle = `hsl(${rand(6, 16)}, ${rand(45, 60)}%, ${rand(34, 44)}%)`;
        g.fillRect(c * 64 + (r % 2 ? 32 : 0) + 2, r * 21.3 + 2, 60, 18);
      }
  }, [2, 2]);
}

function labelTex(text: string, bg: string, fg: string, w = 256, h = 64, font = 'bold 34px Fraunces, Georgia, serif') {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 2);
  });
}

function windowView() {
  return canvasTex(512, 512, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#0b1634');
    sky.addColorStop(0.7, '#27406e');
    sky.addColorStop(1, '#4b6a9a');
    g.fillStyle = sky;
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#fdf3d0';
    g.beginPath();
    g.arc(390, 110, 38, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 120; i++) {
      g.fillStyle = `rgba(255,255,255,${rand(0.3, 0.9)})`;
      g.fillRect(rand(0, 512), rand(0, 300), 2, 2);
    }
    g.fillStyle = '#0f2140';
    for (let i = 0; i < 9; i++) {
      const x = i * 64 + rand(-10, 10);
      const hh = rand(90, 170);
      g.beginPath();
      g.moveTo(x, 400);
      g.lineTo(x + 26, 400 - hh);
      g.lineTo(x + 52, 400);
      g.fill();
    }
    // a neighbour's cottage with a lit window
    g.fillStyle = '#3a2330';
    g.fillRect(70, 330, 120, 80);
    g.beginPath();
    g.moveTo(58, 332);
    g.lineTo(130, 280);
    g.lineTo(202, 332);
    g.fill();
    g.fillStyle = '#ffcf7a';
    g.fillRect(100, 355, 24, 22);
    g.fillRect(140, 355, 24, 22);
    g.fillStyle = '#e8eef8';
    g.beginPath();
    g.moveTo(0, 420);
    g.bezierCurveTo(150, 380, 340, 440, 512, 395);
    g.lineTo(512, 512);
    g.lineTo(0, 512);
    g.fill();
  });
}

function letterTex() {
  return canvasTex(256, 340, (g) => {
    g.fillStyle = '#fbf3e1';
    g.fillRect(0, 0, 256, 340);
    g.fillStyle = '#8e1b2a';
    g.font = 'italic 30px Fraunces, Georgia, serif';
    g.fillText('Dear Santa,', 24, 52);
    g.strokeStyle = '#c9b8a0';
    g.lineWidth = 2;
    for (let y = 90; y < 320; y += 30) {
      g.beginPath();
      g.moveTo(24, y);
      g.lineTo(232, y);
      g.stroke();
    }
    g.strokeStyle = '#3b2a22';
    g.lineWidth = 2.5;
    for (let y = 84; y < 230; y += 30) {
      g.beginPath();
      let x = 28;
      g.moveTo(x, y);
      while (x < rand(150, 225)) {
        x += rand(6, 12);
        g.lineTo(x, y + rand(-4, 2));
      }
      g.stroke();
    }
  });
}

// ---------- scene ----------
type Hit = { spot: Spot; objects: THREE.Object3D[] };

function buildHouse(scene: THREE.Scene) {
  const hits: Hit[] = [];
  const anim: ((t: number) => void)[] = [];
  const std = (color: string | number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
  const glow = (color: string | number, intensity = 2) =>
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity });
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  const wood = std('#7a4a2b');
  const darkWood = std('#4a2b1a');
  const W = 4, D = 3, H = 3.2;

  // Floor, walls, ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, 2 * D), std('#ffffff', { map: planks(), roughness: 0.7 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const paper = std('#ffffff', { map: wallpaper(), roughness: 0.95 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, H), paper);
  back.position.set(0, H / 2, -D);
  scene.add(back);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(2 * D, H), paper);
  left.position.set(-W, H / 2, 0);
  left.rotation.y = Math.PI / 2;
  scene.add(left);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, H), paper);
  front.position.set(0, H / 2, D);
  front.rotation.y = Math.PI;
  scene.add(front);
  // right wall, with a doorway between z = -0.95 and 0.15
  const rightMat = paper.clone();
  const rw1 = new THREE.Mesh(new THREE.PlaneGeometry(D - 0.95, H), rightMat);
  rw1.position.set(W, H / 2, (-D - 0.95) / 2);
  rw1.rotation.y = -Math.PI / 2;
  scene.add(rw1);
  const rw2 = new THREE.Mesh(new THREE.PlaneGeometry(D - 0.15, H), rightMat);
  rw2.position.set(W, H / 2, (D + 0.15) / 2);
  rw2.rotation.y = -Math.PI / 2;
  scene.add(rw2);
  const lintel = new THREE.Mesh(new THREE.PlaneGeometry(1.1, H - 2.2), rightMat);
  lintel.position.set(W, 2.2 + (H - 2.2) / 2, -0.4);
  lintel.rotation.y = -Math.PI / 2;
  scene.add(lintel);
  // outer skin of the right wall, seen from the porch
  const outside = std('#6b3a2a', { roughness: 1 });
  box(0.12, H, D - 0.95, outside, W + 0.07, H / 2, (-D - 0.95) / 2);
  box(0.12, H, D - 0.15, outside, W + 0.07, H / 2, (D + 0.15) / 2);
  box(0.12, H - 2.2, 1.1, outside, W + 0.07, 2.2 + (H - 2.2) / 2, -0.4);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, 2 * D), std('#5a3622'));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  scene.add(ceiling);
  for (let x = -3.4; x <= 3.4; x += 1.7) box(0.22, 0.26, 2 * D, darkWood, x, H - 0.13, 0);

  // wainscot
  const wains = std('#5e3520', { roughness: 0.6 });
  box(2 * W, 0.9, 0.04, wains, 0, 0.45, -D + 0.02);
  box(0.04, 0.9, 2 * D, wains, -W + 0.02, 0.45, 0);
  box(2 * W, 0.9, 0.04, wains, 0, 0.45, D - 0.02);
  box(0.04, 0.9, D - 0.95, wains, W - 0.02, 0.45, (-D - 0.95) / 2);
  box(0.04, 0.9, D - 0.15, wains, W - 0.02, 0.45, (D + 0.15) / 2);
  box(2 * W, 0.06, 0.07, darkWood, 0, 0.92, -D + 0.04);
  box(0.07, 0.06, 2 * D, darkWood, -W + 0.04, 0.92, 0);

  // Rug
  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(1.5, 48),
    std('#ffffff', {
      map: canvasTex(256, 256, (g) => {
        g.fillStyle = '#8e1b2a';
        g.fillRect(0, 0, 256, 256);
        g.strokeStyle = '#e9b949';
        g.setLineDash([10, 8]);
        g.lineWidth = 5;
        g.beginPath();
        g.arc(128, 128, 110, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
        g.strokeStyle = '#b3243a';
        g.lineWidth = 10;
        g.beginPath();
        g.arc(128, 128, 70, 0, Math.PI * 2);
        g.stroke();
      }),
    }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.scale.set(1.3, 1, 1);
  rug.position.set(-0.6, 0.01, -0.3);
  scene.add(rug);

  // ---------- Fireplace ----------
  const fp = new THREE.Group();
  fp.position.set(-1.6, 0, -D);
  scene.add(fp);
  const brick = std('#ffffff', { map: bricks() });
  box(1.9, 1.35, 0.5, brick, 0, 0.675, 0.25, fp);
  const hole = box(1.0, 0.8, 0.3, std('#120806', { roughness: 1 }), 0, 0.42, 0.4, fp);
  hole.renderOrder = 1;
  box(2.2, 0.12, 0.62, wood, 0, 1.41, 0.3, fp); // mantel
  box(1.1, 1.8, 0.4, brick, 0, 2.3, 0.2, fp); // chimney breast
  // logs
  for (const [x, r] of [[-0.18, 0.3], [0.18, -0.3]] as const) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.6, 10), std('#3b2416'));
    log.rotation.z = Math.PI / 2;
    log.rotation.y = r;
    log.position.set(x, 0.1, 0.45);
    fp.add(log);
  }
  const flames: THREE.Mesh[] = [];
  const flameCols = ['#ff7b1c', '#ffb02e', '#ff4d1c', '#ffd36b'];
  for (let i = 0; i < 7; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(rand(0.07, 0.12), rand(0.3, 0.5), 8), glow(flameCols[i % 4], 3));
    f.position.set(rand(-0.28, 0.28), 0.3, 0.45 + rand(-0.05, 0.05));
    fp.add(f);
    flames.push(f);
  }
  const fireLight = new THREE.PointLight('#ff8a3a', 5, 9, 1.6);
  fireLight.position.set(-1.6, 0.6, -2.2);
  scene.add(fireLight);
  anim.push((t) => {
    flames.forEach((f, i) => {
      const s = 0.8 + 0.35 * Math.sin(t * 9 + i * 1.7) * Math.sin(t * 5.3 + i);
      f.scale.set(1, s, 1);
      f.position.y = 0.18 + (0.4 * s) / 2;
    });
    fireLight.intensity = 4.5 + Math.sin(t * 10) * 0.6 + Math.sin(t * 23) * 0.4;
  });
  // stockings
  const stockCols = ['#b3122e', '#1f5c45', '#b3122e', '#d9a43a'];
  stockCols.forEach((c, i) => {
    const s = new THREE.Group();
    s.position.set(-0.75 + i * 0.5, 1.2, 0.63);
    box(0.16, 0.3, 0.05, std(c), 0, -0.1, 0, s);
    box(0.24, 0.1, 0.05, std(c), 0.04, -0.27, 0, s);
    box(0.19, 0.08, 0.06, std('#f4efe6'), 0, 0.06, 0, s);
    s.rotation.z = rand(-0.06, 0.06);
    fp.add(s);
  });
  // candles and a garland on the mantel
  for (const x of [-0.85, 0.85]) {
    box(0.08, 0.22, 0.08, std('#f3ead6'), x, 1.58, 0.3, fp);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), glow('#ffcf5a', 4));
    flame.position.set(x, 1.72, 0.3);
    fp.add(flame);
  }
  const garlandMat = std('#1f5c45');
  for (let i = 0; i < 18; i++) {
    const x = -1.0 + (i / 17) * 2.0;
    const g = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), garlandMat);
    g.position.set(x, 1.47 - Math.sin((i / 17) * Math.PI) * 0.12, 0.6);
    fp.add(g);
    if (i % 3 === 1) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), glow(i % 2 ? '#ffcf5a' : '#ff3b4e', 2.5));
      b.position.set(x, g.position.y - 0.03, 0.66);
      fp.add(b);
    }
  }
  hits.push({ spot: 'fireplace', objects: [fp] });

  // ---------- Christmas tree ----------
  const tree = new THREE.Group();
  tree.position.set(-3.0, 0, -2.2);
  scene.add(tree);
  box(0.16, 0.35, 0.16, std('#4a2b1a'), 0, 0.17, 0, tree);
  const pine = std('#1d5a3a', { roughness: 0.9 });
  const tiers: [number, number, number][] = [[0.95, 1.0, 0.75], [0.75, 0.9, 1.3], [0.55, 0.8, 1.8], [0.33, 0.65, 2.25]];
  tiers.forEach(([r, h, y]) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), pine);
    c.position.y = y;
    tree.add(c);
  });
  const ornCols = ['#d62f4b', '#e9b949', '#f7f1e3', '#4f86d9', '#b3122e'];
  for (let i = 0; i < 26; i++) {
    const tier = tiers[i % 4];
    const a = rand(0, Math.PI * 2);
    const k = rand(0.15, 0.85);
    const rr = tier[0] * (1 - k) + 0.02;
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), std(ornCols[i % 5], { metalness: 0.5, roughness: 0.25 }));
    o.position.set(Math.cos(a) * rr, tier[2] - tier[1] / 2 + k * tier[1], Math.sin(a) * rr);
    tree.add(o);
  }
  const twinkles: THREE.Mesh[] = [];
  for (let i = 0; i < 60; i++) {
    const k = i / 60;
    const y = 0.35 + k * 2.15;
    const r = 0.95 * (1 - k) + 0.05;
    const a = k * Math.PI * 14;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), glow(['#ffd77a', '#fff2c4', '#ff9d5c'][i % 3], 3));
    b.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    tree.add(b);
    twinkles.push(b);
  }
  anim.push((t) => twinkles.forEach((b, i) => ((b.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.5 + 2 * Math.max(0, Math.sin(t * 2.4 + i * 1.3)))));
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.07 : 0.17;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const star = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.04, bevelEnabled: false }), glow('#ffd34d', 3));
  star.position.set(0, 2.68, 0);
  tree.add(star);
  anim.push((t) => (star.rotation.y = Math.sin(t * 0.8) * 0.5));
  const treeLight = new THREE.PointLight('#ffcf80', 1.6, 4, 1.5);
  treeLight.position.set(-2.6, 1.4, -1.7);
  scene.add(treeLight);
  const presents = new THREE.Group();
  tree.add(presents);
  hits.push({ spot: 'tree', objects: [tree] });

  // ---------- Armchair ----------
  const chair = new THREE.Group();
  chair.position.set(-0.25, 0, -1.95);
  chair.rotation.y = -1.05;
  const velvet = std('#a3162c', { roughness: 0.6 });
  box(0.9, 0.42, 0.8, velvet, 0, 0.32, 0, chair);
  box(0.9, 0.75, 0.2, velvet, 0, 0.85, 0.35, chair);
  box(0.18, 0.62, 0.8, velvet, -0.45, 0.42, 0, chair);
  box(0.18, 0.62, 0.8, velvet, 0.45, 0.42, 0, chair);
  box(0.4, 0.3, 0.12, std('#2f6b4f'), 0.1, 0.65, 0.2, chair).rotation.z = 0.2;
  scene.add(chair);
  // side table with cocoa
  box(0.5, 0.05, 0.5, wood, 0.45, 0.55, -2.55);
  box(0.06, 0.55, 0.06, wood, 0.45, 0.27, -2.55);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.11, 16), std('#c8102e'));
  mug.position.set(0.45, 0.63, -2.55);
  scene.add(mug);

  // ---------- Desk under the window ----------
  const desk = new THREE.Group();
  desk.position.set(1.6, 0, -D);
  scene.add(desk);
  box(1.7, 0.06, 0.8, wood, 0, 0.76, 0.42, desk);
  for (const [x, z] of [[-0.7, 0.1], [0.7, 0.1], [-0.7, 0.72], [0.7, 0.72]]) box(0.06, 0.76, 0.06, darkWood, x, 0.38, z, desk);
  box(0.5, 0.16, 0.66, darkWood, 0.5, 0.65, 0.42, desk);
  // laptop
  const alu = std('#c9ccd3', { metalness: 0.6, roughness: 0.35 });
  box(0.84, 0.025, 0.52, alu, 0, 0.802, 0.5, desk);
  box(0.74, 0.004, 0.3, std('#2a2d33'), 0, 0.816, 0.46, desk);
  const screenLid = new THREE.Group();
  screenLid.position.set(0, 0.815, 0.26);
  screenLid.rotation.x = -0.12;
  desk.add(screenLid);
  box(0.84, 0.54, 0.02, alu, 0, 0.27, 0, screenLid);
  const screenMesh = box(0.8, 0.5, 0.004, glow('#1d2f55', 0.25), 0, 0.27, 0.012, screenLid);
  screenMesh.name = 'screen';
  const letter = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.32), new THREE.MeshStandardMaterial({ map: letterTex(), roughness: 0.9 }));
  letter.rotation.x = -Math.PI / 2;
  letter.rotation.z = 0.25;
  letter.position.set(-0.58, 0.795, 0.6);
  desk.add(letter);
  // lamp
  box(0.14, 0.03, 0.14, std('#2c4f7a'), -0.68, 0.8, 0.2, desk);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.35, 8), std('#c9a34a', { metalness: 0.6 }));
  stem.position.set(-0.68, 0.97, 0.2);
  desk.add(stem);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.16, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#f2c14e', emissive: '#f2a93e', emissiveIntensity: 1.2, side: THREE.DoubleSide }));
  shade.position.set(-0.68, 1.18, 0.2);
  desk.add(shade);
  const lampLight = new THREE.PointLight('#ffc773', 1.1, 3, 1.8);
  lampLight.position.set(0.85, 1.12, -2.85);
  scene.add(lampLight);
  const deskMug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 16), std('#1f5c45'));
  deskMug.position.set(0.66, 0.84, 0.55);
  desk.add(deskMug);
  // envelopes stack
  
  // chair
  const dchair = new THREE.Group();
  dchair.position.set(0, 0, 1.15);
  box(0.46, 0.05, 0.44, wood, 0, 0.47, 0, dchair);
  box(0.46, 0.5, 0.05, wood, 0, 0.75, 0.2, dchair);
  for (const [x, z] of [[-0.2, -0.19], [0.2, -0.19], [-0.2, 0.19], [0.2, 0.19]]) box(0.04, 0.47, 0.04, darkWood, x, 0.23, z, dchair);
  desk.add(dchair);
  hits.push({ spot: 'desk', objects: [desk] });

  // window above the desk
  const win = new THREE.Group();
  win.position.set(1.6, 1.85, -D + 0.01);
  scene.add(win);
  const viewPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.1), new THREE.MeshBasicMaterial({ map: windowView() }));
  win.add(viewPlane);
  const frame = std('#f1e6d2');
  box(1.45, 0.08, 0.08, frame, 0, 0.59, 0.03, win);
  box(1.45, 0.08, 0.08, frame, 0, -0.59, 0.03, win);
  box(0.08, 1.26, 0.08, frame, -0.69, 0, 0.03, win);
  box(0.08, 1.26, 0.08, frame, 0.69, 0, 0.03, win);
  box(0.04, 1.1, 0.05, frame, 0, 0, 0.03, win);
  box(1.3, 0.04, 0.05, frame, 0, 0.05, 0.03, win);
  box(1.6, 0.06, 0.2, frame, 0, -0.64, 0.1, win);
  const curtainMat = std('#8e1b2a', { roughness: 0.9 });
  box(0.3, 1.5, 0.05, curtainMat, -0.9, -0.05, 0.08, win);
  box(0.3, 1.5, 0.05, curtainMat, 0.9, -0.05, 0.08, win);
  const moonLight = new THREE.PointLight('#8fb3ff', 0.8, 4, 1.5);
  moonLight.position.set(1.6, 1.8, -2.4);
  scene.add(moonLight);

  // ---------- Wardrobe ----------
  const ward = new THREE.Group();
  ward.position.set(-W + 0.32, 0, 1.7);
  ward.rotation.y = Math.PI / 2;
  scene.add(ward);
  box(1.3, 2.2, 0.6, std('#8a5a36'), 0, 1.1, 0, ward);
  box(1.4, 0.1, 0.66, darkWood, 0, 2.25, 0, ward);
  box(0.6, 1.9, 0.02, std('#9b6a42'), -0.31, 1.15, 0.31, ward);
  box(0.6, 1.9, 0.02, std('#9b6a42'), 0.31, 1.15, 0.31, ward);
  for (const x of [-0.06, 0.06]) {
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 10), std('#e0b44a', { metalness: 0.8, roughness: 0.3 }));
    k.position.set(x, 1.15, 0.34);
    ward.add(k);
  }
  const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.11), new THREE.MeshStandardMaterial({ map: labelTex('WARDROBE', '#f4ead6', '#5a3622', 256, 64, 'bold 30px Bricolage Grotesque, sans-serif') }));
  wl.position.set(-0.31, 1.75, 0.33);
  ward.add(wl);
  // a scarf hanging off the door
  box(0.08, 0.6, 0.03, std('#1f5c45'), 0.5, 1.5, 0.34, ward);
  hits.push({ spot: 'wardrobe', objects: [ward] });

  // ---------- Notice board ----------
  const board = new THREE.Group();
  board.position.set(-W + 0.04, 1.72, -0.2);
  board.rotation.y = Math.PI / 2;
  scene.add(board);
  box(1.66, 1.1, 0.05, darkWood, 0, 0, 0, board);
  box(1.56, 1.0, 0.03, std('#c19463'), 0, 0, 0.02, board);
  const noteCols = ['#fbf3e1', '#ffe9a8', '#f7d6dc', '#d9efe3', '#fbf3e1'];
  const notes: [number, number, number][] = [[-0.5, 0.2, 0.08], [0.05, 0.25, -0.05], [0.52, 0.17, 0.1], [-0.35, -0.22, -0.06], [0.3, -0.24, 0.05]];
  notes.forEach(([x, y, r], i) => {
    const n = box(0.26, 0.24, 0.005, std(noteCols[i]), x, y, 0.04, board);
    n.rotation.z = r;
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), std('#c8102e'));
    pin.position.set(x, y + 0.1, 0.05);
    board.add(pin);
  });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.12), new THREE.MeshStandardMaterial({ map: labelTex('TOP SANTAS', '#8e1b2a', '#fbf3e1', 256, 64, 'bold 28px Bricolage Grotesque, sans-serif') }));
  top.position.set(0, 0.62, 0.03);
  board.add(top);
  hits.push({ spot: 'board', objects: [board] });

  // ---------- Front door ----------
  const doorPivot = new THREE.Group();
  doorPivot.position.set(W, 0, -0.95);
  scene.add(doorPivot);
  const doorLeaf = new THREE.Group();
  doorPivot.add(doorLeaf);
  box(0.07, 2.18, 1.08, std('#24573f', { roughness: 0.6 }), 0, 1.09, 0.55, doorLeaf);
  box(0.09, 0.8, 0.8, std('#2d6a4d'), 0, 1.6, 0.55, doorLeaf);
  box(0.09, 0.7, 0.8, std('#2d6a4d'), 0, 0.6, 0.55, doorLeaf);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), std('#e0b44a', { metalness: 0.8, roughness: 0.3 }));
  knob.position.set(-0.07, 1.05, 0.95);
  doorLeaf.add(knob);
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 10, 28), std('#1f5c45'));
  wreath.rotation.y = Math.PI / 2;
  wreath.position.set(-0.08, 1.65, 0.55);
  doorLeaf.add(wreath);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), glow('#ff2a40', 1.2));
    b.position.set(-0.13, 1.65 + Math.sin(a) * 0.2, 0.55 + Math.cos(a) * 0.2);
    doorLeaf.add(b);
  }
  box(0.04, 0.12, 0.16, std('#c8102e'), -0.12, 1.43, 0.55, doorLeaf);
  // frame
  box(0.12, 2.3, 0.08, wood, W - 0.03, 1.15, -0.99);
  box(0.12, 2.3, 0.08, wood, W - 0.03, 1.15, 0.19);
  box(0.12, 0.1, 1.26, wood, W - 0.03, 2.25, -0.4);
  hits.push({ spot: 'door', objects: [doorLeaf] });

  // ---------- Fairy lights along the ceiling ----------
  const fairy: THREE.Mesh[] = [];
  const fCols = ['#ffcf5a', '#ff3b4e', '#5fd0a8', '#fff4d6', '#7aa5ff'];
  const string = (from: THREE.Vector3, to: THREE.Vector3, n: number, sag: number) => {
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const p = from.clone().lerp(to, k);
      p.y -= Math.sin(k * Math.PI) * sag;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), glow(fCols[(fairy.length + i) % 5], 3));
      b.position.copy(p);
      scene.add(b);
      fairy.push(b);
    }
  };
  for (let x = -W; x < W; x += 2) string(v(x, 2.95, -D + 0.05), v(x + 2, 2.95, -D + 0.05), 10, 0.22);
  for (let z = -D; z < D; z += 2) string(v(-W + 0.05, 2.95, z), v(-W + 0.05, 2.95, z + 2), 10, 0.22);
  anim.push((t) => fairy.forEach((b, i) => ((b.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.2 + 2.2 * (0.5 + 0.5 * Math.sin(t * 1.8 + i * 0.9)))));

  // ---------- Outside: porch, snow, trees, mailbox ----------
  const snow = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), std('#dfe8f5', { roughness: 1 }));
  snow.rotation.x = -Math.PI / 2;
  snow.position.set(W + 20, -0.02, 0);
  scene.add(snow);
  box(2.0, 0.1, 2.6, std('#6b4630'), W + 1.0, 0.03, -0.4); // porch boards
  const pineOut = std('#173f30', { roughness: 1 });
  const snowCap = std('#f2f6fc', { roughness: 1 });
  const addPine = (x: number, z: number, sc: number) => {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.7 * sc, 2.4 * sc, 9), pineOut);
    t.position.set(x, 1.2 * sc, z);
    scene.add(t);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3 * sc, 0.6 * sc, 9), snowCap);
    cap.position.set(x, 2.15 * sc, z);
    scene.add(cap);
  };
  for (let i = 0; i < 14; i++) {
    const z = (i % 2 ? 1 : -1) * rand(3, 12);
    addPine(W + rand(1.5, 4.5), z, rand(0.8, 1.5));
  }
  for (let i = 0; i < 18; i++) addPine(W + rand(19, 30), rand(-16, 16), rand(1, 2));

  // the street, with snowbanks, dashed lines and street lamps
  const ROAD_X = W + 7.5;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 60), std('#2b2f3a', { roughness: 0.6, metalness: 0.1 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(ROAD_X, 0.005, 0);
  scene.add(road);
  for (let z = -30; z < 30; z += 2.4) box(0.12, 0.01, 1.2, std('#e9e2c8'), ROAD_X, 0.012, z);
  for (const side of [-1, 1]) {
    const bank = box(0.7, 0.25, 60, snowCap, ROAD_X + side * 2.55, 0.1, 0);
    bank.scale.y = 1;
  }
  const lampPostMat = std('#1d2330', { metalness: 0.6, roughness: 0.4 });
  for (let z = -18; z <= 18; z += 9) {
    for (const side of [-1, 1]) {
      const lx = ROAD_X + side * 2.6;
      const lz = z + (side > 0 ? 4.5 : 0);
      box(0.08, 3.2, 0.08, lampPostMat, lx, 1.6, lz);
      box(0.6, 0.06, 0.06, lampPostMat, lx - side * 0.28, 3.15, lz);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), glow('#ffd9a0', 1.6));
      head.position.set(lx - side * 0.55, 3.05, lz);
      scene.add(head);
      // a wreath on every other lamp post
      if ((z / 9 + side) % 2 === 0) {
        const wr = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 8, 20), std('#1f5c45'));
        wr.position.set(lx, 2.3, lz);
        wr.rotation.y = Math.PI / 2;
        scene.add(wr);
      }
    }
  }
  const streetLight = new THREE.PointLight('#ffd9a0', 1.6, 10, 1.6);
  streetLight.position.set(ROAD_X - 1.5, 3, 0);
  scene.add(streetLight);

  // shops across the road
  const SHOP_X = ROAD_X + 4.6;
  const shops = [
    { name: 'BAKERY', wall: '#7c3b2a', awning: ['#b3122e', '#fbf3e1'], z: -9 },
    { name: 'TOY SHOP', wall: '#2c4f7a', awning: ['#e9b949', '#2c4f7a'], z: -3 },
    { name: 'POST OFFICE', wall: '#8a2a2a', awning: ['#fbf3e1', '#8a2a2a'], z: 3 },
    { name: 'CAFE', wall: '#24573f', awning: ['#fbf3e1', '#24573f'], z: 9 },
  ];
  for (const sh of shops) {
    const g = new THREE.Group();
    g.position.set(SHOP_X, 0, sh.z);
    g.rotation.y = -Math.PI / 2;
    scene.add(g);
    const h = rand(4.2, 5.6);
    box(5.4, h, 3, std(sh.wall, { roughness: 0.9 }), 0, h / 2, -1.5, g);
    box(5.6, 0.35, 3.2, std('#cdd8ea', { roughness: 1 }), 0, h + 0.15, -1.5, g);
    // shop window and door, lit warm
    box(3.0, 1.6, 0.06, glow('#ffb85c', 0.55), -0.7, 1.4, 0.02, g);
    box(0.9, 2.1, 0.06, std('#3a2216'), 1.75, 1.05, 0.02, g);
    box(0.25, 0.4, 0.04, glow('#ffb85c', 0.6), 1.75, 1.7, 0.06, g);
    // upstairs windows
    for (const x of [-1.6, 0, 1.6]) box(0.8, 0.9, 0.05, glow(Math.random() < 0.7 ? '#e9a24a' : '#1a2238', 0.5), x, 3.4, 0.02, g);
    // striped awning
    const awn = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 0.9),
      new THREE.MeshStandardMaterial({
        map: canvasTex(256, 64, (c) => {
          for (let i = 0; i < 8; i++) {
            c.fillStyle = sh.awning[i % 2];
            c.fillRect(i * 32, 0, 32, 64);
          }
        }),
        side: THREE.DoubleSide,
      }),
    );
    awn.position.set(-0.4, 2.5, 0.42);
    awn.rotation.x = -0.9;
    g.add(awn);
    // sign
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.55), new THREE.MeshStandardMaterial({ map: labelTex(sh.name, '#fbf3e1', '#2b1a10', 512, 110, 'bold 64px Fraunces, Georgia, serif'), emissive: '#ffffff', emissiveIntensity: 0.12, emissiveMap: labelTex(sh.name, '#fbf3e1', '#2b1a10', 512, 110, 'bold 64px Fraunces, Georgia, serif') }));
    sign.position.set(-0.4, 2.95 + 0.05, 0.05);
    g.add(sign);
    // string lights along the roofline
    for (let i = 0; i <= 12; i++) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), glow(['#ffcf5a', '#ff3b4e', '#5fd0a8', '#7aa5ff'][i % 4], 3));
      bulb.position.set(-2.6 + i * 0.43, h - 0.15 - Math.sin((i / 12) * Math.PI) * 0.25, 0.08);
      g.add(bulb);
    }
  }
  // a big town Christmas tree at the end of the street
  const townTree = new THREE.Group();
  townTree.position.set(ROAD_X + 1, 0, -22);
  scene.add(townTree);
  [[2.2, 3, 2], [1.7, 2.6, 3.6], [1.1, 2.2, 5]].forEach(([r, hh, y]) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(r, hh, 14), pineOut);
    c.position.y = y;
    townTree.add(c);
  });
  for (let i = 0; i < 40; i++) {
    const k = i / 40;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), glow(['#ffcf5a', '#ff3b4e', '#7aa5ff'][i % 3], 4));
    const a = k * Math.PI * 10;
    const r = 2.1 * (1 - k) + 0.2;
    b.position.set(Math.cos(a) * r, 1 + k * 5, Math.sin(a) * r);
    townTree.add(b);
  }
  const ttStar = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.1, bevelEnabled: false }), glow('#ffd34d', 4));
  ttStar.scale.setScalar(3);
  ttStar.position.y = 6.3;
  townTree.add(ttStar);

  // cars driving past with their headlights on
  const makeCar = (color: string) => {
    const car = new THREE.Group();
    const paint = std(color, { metalness: 0.5, roughness: 0.35 });
    box(1.7, 0.5, 3.6, paint, 0, 0.5, 0, car);
    box(1.5, 0.5, 1.9, paint, 0, 0.98, -0.15, car);
    box(1.46, 0.42, 1.8, std('#9fc3e6', { metalness: 0.8, roughness: 0.1 }), 0, 0.98, -0.15, car).scale.set(1.03, 1, 0.95);
    box(1.4, 0.12, 1.7, snowCap, 0, 1.28, -0.15, car);
    for (const [x, z] of [[-0.8, 1.15], [0.8, 1.15], [-0.8, -1.15], [0.8, -1.15]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14), std('#15171c'));
      w.rotation.z = Math.PI / 2;
      w.position.set(x, 0.32, z);
      car.add(w);
    }
    for (const x of [-0.55, 0.55]) {
      box(0.32, 0.14, 0.04, glow('#fff3d0', 5), x, 0.6, 1.81, car);
      box(0.32, 0.12, 0.04, glow('#ff2a2a', 3), x, 0.62, -1.81, car);
    }
    scene.add(car);
    return car;
  };
  const cars = [
    { car: makeCar('#b3122e'), lane: ROAD_X - 1.05, speed: 6, z: -25, dir: 1 },
    { car: makeCar('#2c4f7a'), lane: ROAD_X + 1.05, speed: 4.5, z: 18, dir: -1 },
  ];
  anim.push((t) => {
    for (const c of cars) {
      const span = 60;
      const z = ((((c.z + c.dir * c.speed * t) % span) + span * 1.5) % span) - span / 2;
      c.car.position.set(c.lane, 0, z);
      c.car.rotation.y = c.dir > 0 ? 0 : Math.PI;
    }
  });

  // a snowman in the yard
  const snowman = new THREE.Group();
  snowman.position.set(W + 3.2, 0, 2.2);
  snowman.rotation.y = -1.2;
  scene.add(snowman);
  [[0.45, 0.4], [0.32, 1.05], [0.22, 1.5]].forEach(([r, y]) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), snowCap);
    b.position.y = y;
    snowman.add(b);
  });
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 8), std('#e8792b'));
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.5, 0.28);
  snowman.add(nose);
  for (const x of [-0.08, 0.08]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), std('#111'));
    e.position.set(x, 1.58, 0.19);
    snowman.add(e);
  }
  box(0.5, 0.08, 0.1, std('#b3122e'), 0, 1.28, 0.2, snowman);
  const tophat = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.25, 14), std('#1a1a1a'));
  tophat.position.y = 1.82;
  snowman.add(tophat);

  const porchLight = new THREE.PointLight('#ffd08a', 3, 6, 1.6);
  porchLight.position.set(W + 0.4, 2.3, 0.4);
  scene.add(porchLight);
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), glow('#ffd08a', 4));
  lantern.position.set(W + 0.15, 2.3, 0.35);
  scene.add(lantern);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1.6, 24, 24), new THREE.MeshBasicMaterial({ color: '#fff3cf' }));
  moon.position.set(W + 30, 16, -14);
  scene.add(moon);
  const outsideFill = new THREE.HemisphereLight('#9db7ff', '#c7d6f0', 0.35);
  outsideFill.position.set(W + 10, 10, 0);
  scene.add(outsideFill);

  const mailbox = new THREE.Group();
  mailbox.position.set(W + 2.6, 0, -0.5);
  mailbox.rotation.y = -Math.PI / 2;
  scene.add(mailbox);
  box(0.1, 1.0, 0.1, std('#4a2b1a'), 0, 0.5, 0, mailbox);
  const red = std('#c8102e', { roughness: 0.45, metalness: 0.2 });
  box(0.42, 0.3, 0.6, red, 0, 1.15, 0, mailbox);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.6, 20, 1, false, 0, Math.PI), red);
  lid.rotation.z = Math.PI / 2;
  lid.rotation.y = Math.PI / 2;
  lid.position.set(0, 1.3, 0);
  mailbox.add(lid);
  box(0.36, 0.36, 0.02, std('#a50d26'), 0, 1.2, 0.31, mailbox);
  const post = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.08), new THREE.MeshStandardMaterial({ map: labelTex('POST', '#a50d26', '#fbe7b4', 128, 32, 'bold 22px Bricolage Grotesque, sans-serif') }));
  post.position.set(0, 1.1, 0.33);
  mailbox.add(post);
  const flagPivot = new THREE.Group();
  flagPivot.position.set(0.23, 1.1, -0.1);
  mailbox.add(flagPivot);
  box(0.02, 0.34, 0.04, std('#e9b949'), 0, 0.17, 0, flagPivot);
  box(0.02, 0.1, 0.14, std('#e9b949'), 0, 0.29, 0.07, flagPivot);
  const peek = box(0.26, 0.01, 0.17, glow('#fbf3e1', 0.6), 0, 1.32, 0.33, mailbox);
  peek.rotation.x = -0.9;
  const snowTop = box(0.44, 0.05, 0.5, snowCap, 0, 1.52, 0, mailbox);
  snowTop.scale.set(1, 1, 1);
  hits.push({ spot: 'mailbox', objects: [mailbox] });

  // falling snow outside (and drifting past the window)
  const N = 1400;
  const flakes = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    flakes[i * 3] = W + rand(0.3, 16);
    flakes[i * 3 + 1] = rand(0, 9);
    flakes[i * 3 + 2] = rand(-10, 10);
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(flakes, 3));
  const flakeTex = canvasTex(32, 32, (g) => {
    const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.6)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 32, 32);
  });
  const snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.07, map: flakeTex, transparent: true, opacity: 0.85, depthWrite: false }));
  scene.add(snowPts);
  anim.push((t) => {
    const p = snowGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < N; i++) {
      let y = p.getY(i) - 0.012 - (i % 7) * 0.001;
      if (y < 0) y = 9;
      p.setY(i, y);
      p.setX(i, p.getX(i) + Math.sin(t + i) * 0.002);
    }
    p.needsUpdate = true;
  });

  // ---------- Decorations ----------
  // "MERRY CHRISTMAS" bunting across the back wall
  const words = 'MERRY CHRISTMAS';
  const flagCols = ['#b3122e', '#1f5c45', '#d9a43a'];
  const bx0 = -3.3;
  const bx1 = 3.3;
  const ropePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 30; i++) {
    const k = i / 30;
    ropePts.push(v(bx0 + (bx1 - bx0) * k, 2.78 - Math.sin(k * Math.PI) * 0.28, -D + 0.06));
  }
  const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePts), 60, 0.006, 4), std('#e9dcc0'));
  scene.add(rope);
  [...words].forEach((ch, i) => {
    if (ch === ' ') return;
    const k = (i + 0.5) / words.length;
    const x = bx0 + (bx1 - bx0) * k;
    const y = 2.78 - Math.sin(k * Math.PI) * 0.28;
    const col = flagCols[i % 3];
    const tex = canvasTex(128, 160, (g) => {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(128, 0);
      g.lineTo(64, 160);
      g.closePath();
      g.fill();
      g.fillStyle = '#fbf3e1';
      g.font = 'bold 64px Fraunces, Georgia, serif';
      g.textAlign = 'center';
      g.fillText(ch, 64, 72);
    });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.38), new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }));
    flag.position.set(x, y - 0.19, -D + 0.07);
    flag.rotation.z = rand(-0.06, 0.06);
    scene.add(flag);
    anim.push((t) => (flag.rotation.z = Math.sin(t * 1.3 + i) * 0.04));
  });

  // sofa against the right wall, with cushions, a throw and a teddy
  const sofa = new THREE.Group();
  sofa.position.set(W - 0.5, 0, 1.75);
  sofa.rotation.y = -Math.PI / 2;
  scene.add(sofa);
  const sofaMat = std('#e8dcc6', { roughness: 0.9 });
  box(1.9, 0.42, 0.85, sofaMat, 0, 0.3, 0, sofa);
  box(1.9, 0.55, 0.22, sofaMat, 0, 0.75, -0.32, sofa);
  box(0.2, 0.55, 0.85, sofaMat, -0.95, 0.45, 0, sofa);
  box(0.2, 0.55, 0.85, sofaMat, 0.95, 0.45, 0, sofa);
  box(0.42, 0.36, 0.14, std('#b3122e'), -0.5, 0.72, -0.15, sofa).rotation.z = 0.15;
  box(0.42, 0.36, 0.14, std('#1f5c45'), 0.45, 0.72, -0.15, sofa).rotation.z = -0.12;
  box(0.7, 0.04, 0.9, std('#8e1b2a', { roughness: 1 }), 0.25, 0.53, 0.02, sofa);
  const teddy = new THREE.Group();
  teddy.position.set(-0.05, 0.52, 0.05);
  sofa.add(teddy);
  const fur = std('#8a5a36', { roughness: 1 });
  [[0.12, 0.12], [0.09, 0.3]].forEach(([r, y]) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), fur);
    b.position.y = y;
    teddy.add(b);
  });
  for (const x of [-0.07, 0.07]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), fur);
    ear.position.set(x, 0.38, 0);
    teddy.add(ear);
  }
  box(0.16, 0.04, 0.04, std('#b3122e'), 0, 0.22, 0.08, teddy);
  // floor lamp by the sofa
  box(0.25, 0.03, 0.25, darkWood, W - 0.35, 0.015, 2.75);
  box(0.03, 1.5, 0.03, std('#c9a34a', { metalness: 0.6 }), W - 0.35, 0.77, 2.75);
  const flShade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.3, 18, 1, true), new THREE.MeshStandardMaterial({ color: '#f4e2bf', emissive: '#f2b25c', emissiveIntensity: 1.1, side: THREE.DoubleSide }));
  flShade.position.set(W - 0.35, 1.6, 2.75);
  scene.add(flShade);
  const floorLight = new THREE.PointLight('#ffc98a', 1.6, 4, 1.6);
  floorLight.position.set(W - 0.6, 1.5, 2.5);
  scene.add(floorLight);

  // bookshelf on the front wall
  const shelf = new THREE.Group();
  shelf.position.set(-1.6, 0, D - 0.22);
  shelf.rotation.y = Math.PI;
  scene.add(shelf);
  box(1.4, 2.0, 0.36, darkWood, 0, 1.0, 0, shelf);
  const bookCols = ['#b3122e', '#1f5c45', '#2c4f7a', '#d9a43a', '#7a1f2b', '#f1e6d2', '#4a6b3a'];
  for (let row = 0; row < 4; row++) {
    const y = 0.22 + row * 0.47;
    box(1.32, 0.03, 0.32, wood, 0, y - 0.02, 0.03, shelf);
    let x = -0.6;
    while (x < 0.58) {
      const w = rand(0.05, 0.09);
      const h = rand(0.26, 0.38);
      const bk = box(w, h, 0.24, std(bookCols[Math.floor(rand(0, bookCols.length))]), x + w / 2, y + h / 2, 0.05, shelf);
      if (Math.random() < 0.12) bk.rotation.z = 0.2;
      x += w + 0.01;
      if (row === 2 && x > 0.1 && x < 0.2) x += 0.35; // a gap for a snow globe
    }
  }
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 14), new THREE.MeshStandardMaterial({ color: '#cfe6ff', transparent: true, opacity: 0.45, roughness: 0.05 }));
  globe.position.set(0.32, 1.27, 0.05);
  shelf.add(globe);
  const globeTree = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 8), std('#1f6b45'));
  globeTree.position.set(0.32, 1.24, 0.05);
  shelf.add(globeTree);
  // potted poinsettia on top
  box(0.2, 0.18, 0.2, std('#b5651d'), 0.4, 2.09, 0, shelf);
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), std(i % 2 ? '#c8102e' : '#1f5c45'));
    leaf.position.set(0.4 + Math.cos(i) * 0.1, 2.26 + rand(0, 0.08), Math.sin(i) * 0.1);
    leaf.scale.set(1, 0.5, 1.4);
    shelf.add(leaf);
  }

  // framed pictures and a wall clock
  const frameMat = std('#c9a34a', { metalness: 0.5, roughness: 0.4 });
  const photo = (x: number, y: number, z: number, ry: number, paint: (g: CanvasRenderingContext2D) => void) => {
    const f = new THREE.Group();
    f.position.set(x, y, z);
    f.rotation.y = ry;
    scene.add(f);
    box(0.56, 0.44, 0.03, frameMat, 0, 0, 0, f);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.36), new THREE.MeshStandardMaterial({ map: canvasTex(256, 192, paint) }));
    pic.position.z = 0.02;
    f.add(pic);
  };
  photo(0.2, 1.75, D - 0.02, Math.PI, (g) => {
    g.fillStyle = '#28406e';
    g.fillRect(0, 0, 256, 192);
    g.fillStyle = '#eef3fb';
    g.fillRect(0, 130, 256, 62);
    g.fillStyle = '#1f5c45';
    for (const x of [40, 120, 200]) {
      g.beginPath();
      g.moveTo(x, 40);
      g.lineTo(x - 28, 140);
      g.lineTo(x + 28, 140);
      g.fill();
    }
  });
  photo(0.9, 1.6, D - 0.02, Math.PI, (g) => {
    g.fillStyle = '#7a1f2b';
    g.fillRect(0, 0, 256, 192);
    g.fillStyle = '#f2c14e';
    g.font = 'italic 34px Fraunces, Georgia, serif';
    g.textAlign = 'center';
    g.fillText('Home for', 128, 86);
    g.fillText('the holidays', 128, 128);
  });
  const clock = new THREE.Group();
  clock.position.set(W - 0.03, 2.1, 1.75);
  clock.rotation.y = -Math.PI / 2;
  scene.add(clock);
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.26, 32), std('#fbf3e1'));
  clock.add(clockFace);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.025, 8, 32), frameMat);
  clock.add(rim);
  const hand1 = box(0.02, 0.16, 0.01, std('#2b1a10'), 0, 0.07, 0.01, clock);
  const hand2 = box(0.015, 0.22, 0.01, std('#2b1a10'), 0, 0.1, 0.012, clock);
  anim.push(() => {
    const d = new Date();
    const m = d.getMinutes() + d.getSeconds() / 60;
    const h = (d.getHours() % 12) + m / 60;
    hand1.rotation.z = -(h / 12) * Math.PI * 2;
    hand1.position.set(Math.sin((h / 12) * Math.PI * 2) * 0.07, Math.cos((h / 12) * Math.PI * 2) * 0.07, 0.01);
    hand2.rotation.z = -(m / 60) * Math.PI * 2;
    hand2.position.set(Math.sin((m / 60) * Math.PI * 2) * 0.1, Math.cos((m / 60) * Math.PI * 2) * 0.1, 0.012);
  });

  // wreaths on the walls, mistletoe over the door, star lanterns from the beams
  const wreathAt = (x: number, y: number, z: number, ry: number, r = 0.26) => {
    const w = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.3, 10, 28), std('#1f5c45'));
    w.position.set(x, y, z);
    w.rotation.y = ry;
    scene.add(w);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(r * 0.12, 8, 8), glow(i % 3 ? '#d62f4b' : '#ffcf5a', 1.2));
      const p = v(Math.cos(a) * r, Math.sin(a) * r, r * 0.25).applyAxisAngle(v(0, 1, 0), ry);
      b.position.set(x + p.x, y + p.y, z + p.z);
      scene.add(b);
    }
    box(0.12, 0.16, 0.04, std('#c8102e'), x, y - r, z).rotation.y = ry;
  };
  wreathAt(-W + 0.05, 2.25, 1.7, Math.PI / 2);
  wreathAt(1.6, 2.72, -D + 0.05, 0, 0.2);
  wreathAt(-0.9, 1.8, D - 0.05, Math.PI);
  const mist = new THREE.Group();
  mist.position.set(W - 0.2, 2.45, -0.4);
  scene.add(mist);
  for (let i = 0; i < 6; i++) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), std('#4f8a3a'));
    l.position.set(rand(-0.06, 0.06), rand(-0.1, 0), rand(-0.1, 0.1));
    l.scale.set(1, 0.4, 1.8);
    mist.add(l);
  }
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), std('#f4f4f0'));
    b.position.set(rand(-0.04, 0.04), -0.08, rand(-0.06, 0.06));
    mist.add(b);
  }
  box(0.04, 0.06, 0.12, std('#c8102e'), 0, 0.03, 0, mist);
  const lanterns: THREE.Mesh[] = [];
  for (const [x, z] of [[-2.4, 0.6], [0.6, -0.8], [2.2, 1.6], [-0.9, 2.0]] as const) {
    const cord = box(0.008, 0.5, 0.008, std('#2b1a10'), x, H - 0.25, z);
    cord.castShadow = false;
    const st = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.04, bevelEnabled: false }), glow('#ffd34d', 2.2));
    st.position.set(x, H - 0.62, z);
    scene.add(st);
    lanterns.push(st);
  }
  anim.push((t) => lanterns.forEach((l, i) => (l.rotation.y = t * 0.5 + i)));

  // presents stacked by the door, a sled and candles on the windowsill
  const stack = [[0.34, '#b3122e'], [0.28, '#1f5c45'], [0.2, '#d9a43a']] as const;
  let sy = 0;
  stack.forEach(([sz, c], i) => {
    const g = new THREE.Group();
    g.position.set(W - 0.4, sy + sz / 2, -1.5);
    g.rotation.y = i * 0.4;
    scene.add(g);
    box(sz, sz, sz, std(c), 0, 0, 0, g);
    box(sz + 0.01, sz + 0.01, 0.04, std('#fbf3e1'), 0, 0, 0, g);
    box(0.04, sz + 0.01, sz + 0.01, std('#fbf3e1'), 0, 0, 0, g);
    sy += sz;
  });
  const sled = new THREE.Group();
  sled.position.set(W - 0.15, 0, 0.55);
  sled.rotation.set(0, -Math.PI / 2, -0.25);
  scene.add(sled);
  box(0.4, 0.04, 1.0, std('#b3122e'), 0, 0.2, 0, sled);
  for (const x of [-0.18, 0.18]) box(0.03, 0.03, 1.1, std('#c9a34a', { metalness: 0.6 }), x, 0.05, 0.02, sled);
  for (const x of [1.15, 1.35, 2.05]) {
    box(0.06, rand(0.12, 0.2), 0.06, std('#f3ead6'), x, 1.28, -D + 0.12);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), glow('#ffcf5a', 4));
    fl.position.set(x, 1.42, -D + 0.12);
    scene.add(fl);
  }

  // ---------- Music box on the side table ----------
  const music = new THREE.Group();
  music.position.set(0.45, 0.575, -2.55);
  scene.add(music);
  box(0.24, 0.12, 0.17, std('#7a1f2b', { roughness: 0.4 }), 0, 0.06, 0, music);
  box(0.25, 0.02, 0.18, std('#e0b44a', { metalness: 0.7, roughness: 0.3 }), 0, 0.125, 0, music);
  const crank = box(0.02, 0.02, 0.08, std('#e0b44a', { metalness: 0.7 }), 0.13, 0.07, 0, music);
  const spinner = new THREE.Group();
  spinner.position.set(0, 0.14, 0);
  music.add(spinner);
  const miniTree = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 10), std('#1f6b45'));
  miniTree.position.y = 0.07;
  spinner.add(miniTree);
  const miniStar = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), glow('#ffd34d', 3));
  miniStar.position.y = 0.14;
  spinner.add(miniStar);
  const notesGlow = new THREE.PointLight('#ffd08a', 0, 1.2, 2);
  notesGlow.position.set(0, 0.3, 0);
  music.add(notesGlow);
  hits.push({ spot: 'music', objects: [music] });

  // ---------- Jingle, the robot pet ----------
  const robot = new THREE.Group();
  scene.add(robot);
  const shell = std('#eef1f6', { roughness: 0.35, metalness: 0.1 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.16, 6, 16), shell);
  body.position.y = 0.42;
  robot.add(body);
  box(0.2, 0.06, 0.02, std('#b3122e'), 0, 0.46, 0.155, robot); // scarf band
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 16), shell);
  head.position.y = 0.74;
  head.scale.set(1.15, 0.95, 1);
  robot.add(head);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 16, -0.9, 1.8, 0.75, 1.3), std('#11203a', { roughness: 0.2 }));
  face.position.set(0, 0.74, 0.03);
  face.scale.set(1.15, 0.95, 1);
  robot.add(face);
  const eyes: THREE.Mesh[] = [];
  for (const x of [-0.06, 0.06]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 10), glow('#7fe0ff', 3));
    e.position.set(x, 0.76, 0.175);
    e.scale.set(1, 1.3, 0.5);
    robot.add(e);
    eyes.push(e);
  }
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 14), std('#c8102e'));
  hat.position.set(0.03, 0.96, 0);
  hat.rotation.z = -0.35;
  robot.add(hat);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), std('#ffffff'));
  pom.position.set(0.1, 1.05, 0);
  robot.add(pom);
  for (const x of [-0.2, 0.2]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.12, 4, 8), shell);
    arm.position.set(x, 0.42, 0);
    arm.rotation.z = x > 0 ? 0.4 : -0.4;
    robot.add(arm);
  }
  const thruster = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), glow('#7fe0ff', 2));
  thruster.position.y = 0.2;
  thruster.scale.set(1, 0.4, 1);
  robot.add(thruster);
  const robotGlow = new THREE.PointLight('#7fe0ff', 0.6, 1.5, 2);
  robotGlow.position.y = 0.15;
  robot.add(robotGlow);
  const dock = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.05, 24), std('#2a2d33', { metalness: 0.5, roughness: 0.4 }));
  dock.position.set(ROBOT_DOCK.x, 0.025, ROBOT_DOCK.z);
  scene.add(dock);
  const dockRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.012, 8, 32), glow('#7fe0ff', 2));
  dockRing.rotation.x = Math.PI / 2;
  dockRing.position.set(ROBOT_DOCK.x, 0.055, ROBOT_DOCK.z);
  scene.add(dockRing);
  robot.position.set(-0.8, 0, 0.6);
  hits.push({ spot: 'robot', objects: [robot] });

  // ---------- room lighting ----------
  scene.add(new THREE.HemisphereLight('#ffe1bd', '#3a2216', 0.55));
  const ceilingWarm = new THREE.PointLight('#ffd9a8', 1.6, 9, 1.4);
  ceilingWarm.position.set(0, 2.8, 0.3);
  scene.add(ceilingWarm);

  return {
    hits,
    anim,
    door: doorPivot,
    flag: flagPivot,
    robot,
    eyes,
    spinner,
    crank,
    notesGlow,
    peek,
    setPresents(n: number) {
      presents.clear();
      const cols = ['#b3122e', '#1f5c45', '#e9b949', '#2c4f7a', '#f4efe6', '#8e1b2a'];
      const count = Math.min(7, Math.max(2, n + 1));
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 1.3 + 0.2;
        const s = rand(0.18, 0.3);
        const g = new THREE.Group();
        g.position.set(Math.cos(a) * 0.85, s / 2, Math.sin(a) * 0.85);
        g.rotation.y = rand(0, Math.PI);
        box(s, s, s, std(cols[i % cols.length]), 0, 0, 0, g);
        const ribbon = std(i % 2 ? '#e9b949' : '#f4efe6');
        box(s + 0.01, s + 0.01, 0.04, ribbon, 0, 0, 0, g);
        box(0.04, s + 0.01, s + 0.01, ribbon, 0, 0, 0, g);
        presents.add(g);
      }
    },
  };
}

const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

// ---------- where you can walk ----------
const EYE = 1.6;
function walkable(x: number, z: number) {
  if (x < 3.72) {
    if (x < -3.65 || z < -2.62 || z > 2.7) return false;
    if (Math.hypot(x + 3, z + 2.2) < 1.15) return false; // tree
    if (x > -2.65 && x < -0.55 && z < -2.25) return false; // fireplace
    if (x > 0.75 && x < 2.45 && z < -2.1) return false; // desk
    if (x < -3.1 && z > 0.95 && z < 2.45) return false; // wardrobe
    if (Math.hypot(x + 0.25, z + 1.95) < 0.65) return false; // armchair
    if (x > 2.9 && z > 0.6) return false; // sofa and floor lamp
    if (x > -2.5 && x < -0.7 && z > 2.45) return false; // bookshelf
    if (x > 3.3 && z > -1.9 && z < -1.1) return false; // presents by the door
    if (Math.hypot(x - 3.25, z + 1.55) < 0.35) return false; // robot dock
    if (Math.hypot(x - 0.45, z + 2.55) < 0.35) return false; // side table
    return true;
  }
  if (x <= 4.3) return z > -0.82 && z < 0.02; // doorway
  if (x > 15 || Math.abs(z) > 12) return false;
  if (Math.hypot(x - 6.6, z + 0.5) < 0.45) return false; // mailbox
  return true;
}

/** Spots you can use when you're close and roughly facing them. */
const USE_AT: Record<Spot, THREE.Vector3> = {
  wardrobe: v(-3.4, 1.2, 1.7),
  board: v(-3.9, 1.7, -0.2),
  fireplace: v(-1.6, 0.9, -2.5),
  tree: v(-3.0, 1.2, -2.2),
  desk: v(1.6, 0.8, -2.5),
  door: v(4, 1.2, -0.4),
  mailbox: v(6.6, 1.1, -0.5),
  robot: v(0, 0.6, 0),
  music: v(0.45, 0.7, -2.55),
};

const MAILBOX_OUT = v(6.6, 1.85, -0.5);

export type Goal = { spot: Spot | 'home' | null; n: number };

export default function House3D({
  goal,
  active,
  renderSurface,
  onLeave,
  canLeave = true,
  onArrive,
  onPick,
  unread,
  presents,
  labels,
  musicOn,
}: {
  goal: Goal;
  active: SurfaceSpot | null;
  renderSurface: (s: SurfaceSpot) => ReactNode;
  onLeave: () => void;
  canLeave?: boolean;
  onArrive: (s: Spot) => void;
  onPick: (s: Spot) => void;
  unread: number;
  presents: number;
  labels: Record<Spot, string>;
  musicOn: boolean;
}) {
  const paused = active !== null;
  const musicRef = useRef(musicOn);
  musicRef.current = musicOn;
  const [surfaceEls, setSurfaceEls] = useState<Partial<Record<SurfaceSpot, HTMLDivElement>>>({});
  const mount = useRef<HTMLDivElement>(null);
  const ctl = useRef<{ go: (s: Spot | 'home') => void; stand: () => void; setUnread: (n: number) => void; setPresents: (n: number) => void; setPaused: (p: boolean) => void; setActive: (s: SurfaceSpot | null) => void } | null>(null);
  const cb = useRef({ onArrive, onPick, onLeave });
  cb.current = { onArrive, onPick, onLeave };
  const [near, setNear] = useState<Spot | null>(null);
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [touch, setTouch] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  const labelRefs = useRef<Partial<Record<Spot, HTMLButtonElement | null>>>({});

  useEffect(() => {
    const el = mount.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.touchAction = 'none';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b1430');
    scene.fog = new THREE.Fog('#16213f', 14, 34);
    const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 80);
    const house = buildHouse(scene);

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.55, 0.9));
    composer.addPass(new OutputPass());

    // HTML screens placed in the room
    const cssRenderer = new CSS3DRenderer();
    cssRenderer.domElement.className = 'house-css3d';
    el.appendChild(cssRenderer.domElement);
    const cssScene = new THREE.Scene();
    const els: Partial<Record<SurfaceSpot, HTMLDivElement>> = {};
    (Object.keys(SURFACES) as SurfaceSpot[]).forEach((k) => {
      const sf = SURFACES[k];
      const div = document.createElement('div');
      div.className = `surface surface-${k}`;
      div.style.width = `${sf.px}px`;
      div.style.height = `${Math.round((sf.px * sf.h) / sf.w)}px`;
      div.style.display = 'none';
      const obj = new CSS3DObject(div);
      obj.position.copy(sf.center).addScaledVector(sf.normal, 0.006);
      obj.lookAt(sf.center.clone().addScaledVector(sf.normal, 2));
      obj.scale.setScalar(sf.w / sf.px);
      cssScene.add(obj);
      els[k] = div;
    });
    setSurfaceEls(els);
    let activeSurface: SurfaceSpot | null = null;

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h);
      composer.setSize(w, h);
      cssRenderer.setSize(w, h);
      camera.aspect = w / h;
      camera.fov = w / h < 0.9 ? 80 : 64;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    // ---- player ----
    const pos = VIEWS.home.pos.clone();
    let yaw = Math.atan2(-(VIEWS.home.look.x - pos.x), -(VIEWS.home.look.z - pos.z));
    let pitch = -0.08;
    const dirOf = (y: number, p: number) => new THREE.Vector3(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
    const anglesTo = (from: THREE.Vector3, to: THREE.Vector3) => {
      const d = to.clone().sub(from).normalize();
      return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)) };
    };

    // autopilot (tap something: you walk there, then it opens)
    type Seg = { from: View; to: View; dur: number; start: number };
    let path: Seg[] = [];
    let goalSpot: Spot | null = null;
    let paused = false;
    const go = (s: Spot | 'home') => {
      const outside = pos.x > 4.2;
      const goingOut = s === 'mailbox' || s === 'door';
      const steps: View[] = [];
      if (outside && !goingOut) steps.push(DOOR_OUT, DOOR_BACK);
      if (!outside && goingOut) steps.push(DOOR_IN, DOOR_OUT);
      steps.push(s !== 'home' && isSurface(s) ? frameView(SURFACES[s], camera.aspect, camera.fov) : VIEWS[s]);
      const now = performance.now();
      let prev: View = { pos: pos.clone(), look: pos.clone().add(dirOf(yaw, pitch)) };
      let t = now;
      path = steps.map((st) => {
        const dur = Math.max(600, Math.min(1600, prev.pos.distanceTo(st.pos) * 400));
        const seg = { from: prev, to: st, dur, start: t };
        t += dur;
        prev = st;
        return seg;
      });
      goalSpot = s === 'home' ? null : s;
    };
    const look = new THREE.Vector3();

    let unreadN = 0;
    ctl.current = {
      go,
      stand: () => {
        // after closing a panel, stand up (from the desk) and step back a little
        if (pos.y < EYE - 0.05) {
          const back = dirOf(yaw, 0).multiplyScalar(-0.5);
          if (walkable(pos.x + back.x, pos.z + back.z)) pos.add(new THREE.Vector3(back.x, 0, back.z));
        }
        pitch = Math.max(pitch, -0.15);
      },
      setUnread: (n) => {
        unreadN = n;
      },
      setPresents: (n) => house.setPresents(n),
      setPaused: (p) => {
        paused = p;
      },
      setActive: (sp) => {
        if (activeSurface && els[activeSurface]) {
          els[activeSurface]!.style.display = 'none';
          els[activeSurface]!.classList.remove('on');
        }
        activeSurface = sp;
        if (sp && els[sp]) {
          els[sp]!.style.display = 'block';
          requestAnimationFrame(() => els[sp]?.classList.add('on'));
        }
      },
    };

    // ---- input ----
    const keys = new Set<string>();
    const typing = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    };
    let nearSpot: Spot | null = null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused && e.key === 'Escape') {
        cb.current.onLeave();
        return;
      }
      if (paused || typing(e)) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'enter'].includes(k)) e.preventDefault();
      if ((k === 'e' || k === 'enter' || k === ' ') && nearSpot) {
        cb.current.onPick(nearSpot);
        return;
      }
      keys.add(k);
      path = [];
      goalSpot = null;
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    const onBlur = () => keys.clear();
    window.addEventListener('blur', onBlur);

    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const pickAt = (cx: number, cy: number): Spot | null => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      let best: { d: number; spot: Spot } | null = null;
      for (const h of house.hits) {
        const hit = ray.intersectObjects(h.objects, true)[0];
        if (hit && (!best || hit.distance < best.d)) best = { d: hit.distance, spot: h.spot };
      }
      return best?.spot ?? null;
    };

    // drag to look; on touch, the left side of the screen is a joystick
    type Drag = { id: number; mode: 'look' | 'stick'; x: number; y: number; sx: number; sy: number; moved: boolean };
    const drags = new Map<number, Drag>();
    const joy = { x: 0, y: 0 };
    const cvs = renderer.domElement;
    const onDown = (e: PointerEvent) => {
      if (paused) return;
      const isTouch = e.pointerType !== 'mouse';
      if (isTouch) setTouch(true);
      const mode = isTouch && e.clientX < window.innerWidth * 0.42 ? 'stick' : 'look';
      if (mode === 'stick' && [...drags.values()].some((d) => d.mode === 'stick')) return;
      drags.set(e.pointerId, { id: e.pointerId, mode, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false });
      cvs.setPointerCapture(e.pointerId);
      if (mode === 'stick') setStick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
    };
    const onMove = (e: PointerEvent) => {
      const d = drags.get(e.pointerId);
      if (!d) {
        if (e.pointerType === 'mouse' && !paused) cvs.style.cursor = !path.length && pickAt(e.clientX, e.clientY) ? 'pointer' : 'grab';
        return;
      }
      if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 8) d.moved = true;
      if (d.mode === 'look') {
        const speed = e.pointerType === 'mouse' ? 0.0042 : 0.006;
        yaw += (e.clientX - d.x) * speed;
        pitch = THREE.MathUtils.clamp(pitch + (e.clientY - d.y) * speed, -1.1, 1.0);
        if (d.moved) {
          path = [];
          goalSpot = null;
        }
        cvs.style.cursor = 'grabbing';
      } else {
        const dx = THREE.MathUtils.clamp((e.clientX - d.sx) / 55, -1, 1);
        const dy = THREE.MathUtils.clamp((e.clientY - d.sy) / 55, -1, 1);
        joy.x = dx;
        joy.y = dy;
        setStick({ x: d.sx, y: d.sy, dx, dy });
        path = [];
        goalSpot = null;
      }
      d.x = e.clientX;
      d.y = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      const d = drags.get(e.pointerId);
      drags.delete(e.pointerId);
      if (!d) return;
      if (d.mode === 'stick') {
        joy.x = joy.y = 0;
        setStick(null);
      }
      if (!d.moved && !paused) {
        const s = pickAt(e.clientX, e.clientY);
        if (s) cb.current.onPick(s);
      }
      cvs.style.cursor = 'grab';
    };
    cvs.addEventListener('pointerdown', onDown);
    cvs.addEventListener('pointermove', onMove);
    cvs.addEventListener('pointerup', onUp);
    cvs.addEventListener('pointercancel', onUp);

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last = performance.now();
    const clock = new THREE.Clock();
    let raf = 0;
    let visible = true;
    const onVis = () => (visible = !document.hidden);
    document.addEventListener('visibilitychange', onVis);
    let bobT = 0;
    let doorOpen = 0;
    const robotTarget = house.robot.position.clone();
    let robotWait = 1;
    let blink = 3;
    let shownNear: Spot | null = null;

    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!visible) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = clock.getElapsedTime();
      let moving = false;

      if (path.length) {
        const seg = path[0];
        const k = Math.min(1, (now - seg.start) / seg.dur);
        const e = reduce ? 1 : ease(k);
        pos.lerpVectors(seg.from.pos, seg.to.pos, e);
        look.lerpVectors(seg.from.look, seg.to.look, e);
        const a = anglesTo(pos, look);
        yaw = a.yaw;
        pitch = a.pitch;
        moving = k < 1;
        if (k >= 1) {
          path.shift();
          if (path.length) path[0].start = now;
          else if (goalSpot) {
            const s = goalSpot;
            goalSpot = null;
            // hold still right here while the screen opens
            if (isSurface(s)) paused = true;
            cb.current.onArrive(s);
          }
        }
      } else if (!paused) {
        // free walking
        let f = 0;
        let sd = 0;
        let turn = 0;
        if (keys.has('w') || keys.has('arrowup')) f += 1;
        if (keys.has('s') || keys.has('arrowdown')) f -= 1;
        if (keys.has('a')) sd -= 1;
        if (keys.has('d')) sd += 1;
        if (keys.has('arrowleft') || keys.has('q')) turn += 1;
        if (keys.has('arrowright') || (keys.has('e') && !nearSpot)) turn -= 1;
        f += -joy.y;
        sd += joy.x * 0.8;
        yaw += turn * 2.2 * dt;
        const speed = (keys.has('shift') ? 3.6 : 2.2) * dt;
        const fw = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        const rt = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
        const step = fw.multiplyScalar(f).add(rt.multiplyScalar(sd));
        if (step.lengthSq() > 1) step.normalize();
        step.multiplyScalar(speed);
        if (step.lengthSq() > 0) {
          if (walkable(pos.x + step.x, pos.z)) pos.x += step.x;
          if (walkable(pos.x, pos.z + step.z)) pos.z += step.z;
          moving = true;
        }
        pos.y += (EYE - pos.y) * Math.min(1, dt * 5);
      }

      // what can you use from here?
      let best: Spot | null = null;
      let bestD = 2.1;
      const fwd = dirOf(yaw, 0);
      (Object.keys(USE_AT) as Spot[]).forEach((s) => {
        const p = USE_AT[s];
        const to = new THREE.Vector3(p.x - pos.x, 0, p.z - pos.z);
        const dist = to.length();
        if (dist < bestD && to.normalize().dot(fwd) > 0.45) {
          best = s;
          bestD = dist;
        }
      });
      nearSpot = paused || path.length ? null : best;
      if (nearSpot !== shownNear) {
        shownNear = nearSpot;
        setNear(nearSpot);
      }

      const nearDoor = pos.x > 2.4 && pos.z > -1.6 && pos.z < 0.8;
      doorOpen += ((nearDoor || pos.x > 4 ? 1 : 0) - doorOpen) * 0.08;
      house.door.rotation.y = -doorOpen * 1.6;
      house.flag.rotation.x += ((unreadN > 0 ? 0 : -Math.PI / 2) - house.flag.rotation.x) * 0.1;
      house.peek.visible = unreadN > 0;
      for (const fn of house.anim) fn(t);

      // Jingle the robot: wanders the room, flies to its dock when you want help
      const rb = house.robot;
      const wantDock = activeSurface === 'robot' || goalSpot === 'robot';
      if (wantDock) robotTarget.copy(ROBOT_DOCK);
      else if (rb.position.distanceTo(robotTarget) < 0.05) {
        robotWait -= dt;
        if (robotWait <= 0) {
          for (let i = 0; i < 20; i++) {
            const x = rand(-3, 3);
            const z = rand(-2.0, 2.4);
            if (walkable(x, z) && Math.hypot(x - pos.x, z - pos.z) > 1.2) {
              robotTarget.set(x, 0, z);
              break;
            }
          }
          robotWait = rand(1.5, 4);
        }
      }
      const toT = new THREE.Vector3(robotTarget.x - rb.position.x, 0, robotTarget.z - rb.position.z);
      const dist = toT.length();
      let faceYaw = rb.rotation.y;
      if (dist > 0.04) {
        const sp = (wantDock ? 1.6 : 0.6) * dt;
        rb.position.addScaledVector(toT.normalize(), Math.min(sp, dist));
        faceYaw = Math.atan2(toT.x, toT.z);
      } else if (wantDock || Math.hypot(pos.x - rb.position.x, pos.z - rb.position.z) < 3) {
        faceYaw = Math.atan2(pos.x - rb.position.x, pos.z - rb.position.z);
      }
      let dy = faceYaw - rb.rotation.y;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      rb.rotation.y += dy * Math.min(1, dt * 5);
      rb.position.y = 0.06 + Math.sin(t * 2.2) * 0.04;
      blink -= dt;
      const eyeS = blink < 0.12 ? 0.15 : 1.3;
      if (blink < 0) blink = rand(2, 5);
      house.eyes.forEach((e) => (e.scale.y = eyeS));
      ANCHORS.robot.set(rb.position.x, 1.25, rb.position.z);
      USE_AT.robot.set(rb.position.x, 0.6, rb.position.z);

      // the music box spins while music plays
      if (musicRef.current) {
        house.spinner.rotation.y += dt * 1.6;
        house.crank.rotation.x += dt * 4;
        house.notesGlow.intensity = 0.8 + Math.sin(t * 6) * 0.3;
      } else house.notesGlow.intensity = 0;

      camera.position.copy(pos);
      if (moving && !reduce) {
        bobT += dt * 9;
        camera.position.y += Math.sin(bobT) * 0.03;
      }
      camera.lookAt(pos.clone().add(dirOf(yaw, pitch)));
      composer.render();
      if (activeSurface) cssRenderer.render(cssScene, camera);

      const r = cvs.getBoundingClientRect();
      (Object.keys(ANCHORS) as Spot[]).forEach((s) => {
        const node = labelRefs.current[s];
        if (!node) return;
        const anchor = s === 'mailbox' && pos.x > 3.6 ? MAILBOX_OUT : ANCHORS[s];
        const p = anchor.clone().project(camera);
        const dist = anchor.distanceTo(pos);
        const show = !paused && !path.length && p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 && dist < 7.5;
        node.style.opacity = show ? String(Math.min(1, (7.5 - dist) / 2)) : '0';
        node.style.pointerEvents = show ? 'auto' : 'none';
        node.style.transform = `translate(${((p.x + 1) / 2) * r.width}px, ${((1 - p.y) / 2) * r.height}px) translate(-50%, -100%)`;
      });
    };
    frame();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
      composer.dispose();
      renderer.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
      });
      el.removeChild(cvs);
      el.removeChild(cssRenderer.domElement);
      ctl.current = null;
    };
  }, []);

  useEffect(() => {
    if (goal.spot) ctl.current?.go(goal.spot);
  }, [goal]);
  useEffect(() => {
    ctl.current?.setPaused(paused);
    ctl.current?.setActive(active);
    if (!paused) ctl.current?.stand();
  }, [paused, active]);
  useEffect(() => {
    ctl.current?.setUnread(unread);
  }, [unread]);
  useEffect(() => {
    ctl.current?.setPresents(presents);
  }, [presents]);

  return (
    <div className="house3d" ref={mount}>
      <div className="house-labels">
        {(Object.keys(ANCHORS) as Spot[]).map((s) => (
          <button
            key={s}
            ref={(n) => {
              labelRefs.current[s] = n;
            }}
            className={`house-label ${near === s ? 'near' : ''} ${s === 'mailbox' && unread > 0 ? 'has-mail' : ''}`}
            onClick={() => onPick(s)}
            tabIndex={-1}
          >
            {s === 'mailbox' && unread > 0 ? `${labels[s]} (${unread})` : labels[s]}
          </button>
        ))}
      </div>
      {!paused && near && (
        <button className="use-prompt" onClick={() => onPick(near)}>
          {!touch && <kbd>E</kbd>}
          {near === 'robot' ? (touch ? 'Tap to talk to Jingle' : 'Talk to Jingle') : near === 'door' ? 'Step outside' : `${touch ? 'Tap to use' : 'Use'} the ${labels[near].toLowerCase()}`}
        </button>
      )}
      {stick && (
        <div className="joystick" style={{ left: stick.x, top: stick.y }}>
          <span style={{ transform: `translate(${stick.dx * 34}px, ${stick.dy * 34}px)` }} />
        </div>
      )}
      {active && surfaceEls[active] && createPortal(<div className="surface-inner">{renderSurface(active)}</div>, surfaceEls[active]!)}
      {paused && canLeave && (
        <button className="step-back" onClick={onLeave}>
          <kbd>Esc</kbd> Step back
        </button>
      )}
      {!paused && (
        <div className="controls-hint">
          {touch ? 'Left thumb to walk, right thumb to look, tap things to use them' : 'WASD or arrow keys to walk, drag to look, E to use, Shift to run'}
        </div>
      )}
    </div>
  );
}
