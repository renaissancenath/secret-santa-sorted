import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CSS3DObject, CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { playChime } from '../audio/music';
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
const ROBOT_DOCK = v(3.3, 0, -2.45);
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

function logs(light: number, sat: number, rows = 9, repeat: [number, number] = [3, 1]) {
  return canvasTex(512, 512, (g) => {
    const hgt = 512 / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * hgt;
      const grd = g.createLinearGradient(0, y, 0, y + hgt);
      const hue = rand(22, 28);
      grd.addColorStop(0, `hsl(${hue}, ${sat}%, ${light - 12}%)`);
      grd.addColorStop(0.35, `hsl(${hue}, ${sat}%, ${light + 4}%)`);
      grd.addColorStop(0.7, `hsl(${hue}, ${sat}%, ${light}%)`);
      grd.addColorStop(1, `hsl(${hue}, ${sat}%, ${light - 16}%)`);
      g.fillStyle = grd;
      g.fillRect(0, y, 512, hgt);
      g.strokeStyle = `hsla(${hue}, 40%, ${light - 22}%, 0.35)`;
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        const yy = y + rand(5, hgt - 5);
        g.moveTo(0, yy);
        g.bezierCurveTo(170, yy + rand(-4, 4), 340, yy + rand(-4, 4), 512, yy);
        g.stroke();
      }
      // knots
      for (let i = 0; i < 2; i++) {
        g.fillStyle = `hsla(${hue}, 40%, ${light - 25}%, 0.5)`;
        g.beginPath();
        g.ellipse(rand(20, 490), y + hgt / 2, rand(4, 8), rand(2, 4), 0, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = 'rgba(25,12,5,0.75)';
      g.fillRect(0, y + hgt - 3, 512, 3);
    }
  }, repeat);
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

  const rbox = (w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  // little things you can click that react (they are not screens, just fun)
  const toys: { objects: THREE.Object3D[]; poke: () => string }[] = [];
  const bounce: { o: THREE.Object3D; t0: number; kind: 'hop' | 'spin' | 'wiggle'; base: THREE.Vector3; rot: number }[] = [];
  const now = () => performance.now() / 1000;
  const kick = (o: THREE.Object3D, kind: 'hop' | 'spin' | 'wiggle') => {
    if (bounce.some((b) => b.o === o)) return;
    bounce.push({ o, t0: now(), kind, base: o.position.clone(), rot: o.rotation.y });
  };
  anim.push(() => {
    const tn = now();
    for (let i = bounce.length - 1; i >= 0; i--) {
      const b = bounce[i];
      const k = (tn - b.t0) / 0.9;
      if (k >= 1) {
        b.o.position.copy(b.base);
        b.o.rotation.y = b.rot;
        b.o.rotation.z = 0;
        bounce.splice(i, 1);
        continue;
      }
      if (b.kind === 'hop') b.o.position.y = b.base.y + Math.sin(k * Math.PI) * 0.18;
      if (b.kind === 'spin') b.o.rotation.y = b.rot + k * Math.PI * 2;
      if (b.kind === 'wiggle') b.o.rotation.z = Math.sin(k * Math.PI * 6) * 0.18 * (1 - k);
    }
  });
  const wood = std('#7a4a2b');
  const darkWood = std('#4a2b1a');
  const W = 4, D = 3, H = 3.2;

  // Floor, walls, ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, 2 * D), std('#ffffff', { map: planks(), roughness: 0.7 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  void wallpaper;
  const paper = std('#ffffff', { map: logs(46, 48, 9, [3, 1]), roughness: 0.85 });
  const wallPiece = (x0: number, x1: number, y0: number, y1: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), paper.clone());
    const t = (m.material as THREE.MeshStandardMaterial).map!.clone();
    t.repeat.set((3 * (x1 - x0)) / (2 * W), (y1 - y0) / H);
    t.offset.set((x0 + W) / (2 * W) * 3, y0 / H);
    t.needsUpdate = true;
    (m.material as THREE.MeshStandardMaterial).map = t;
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, -D);
    scene.add(m);
  };
  const WX0 = 0.95, WX1 = 2.25, WY0 = 1.3, WY1 = 2.4;
  wallPiece(-W, WX0, 0, H);
  wallPiece(WX1, W, 0, H);
  wallPiece(WX0, WX1, 0, WY0);
  wallPiece(WX0, WX1, WY1, H);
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
  const outside = std('#ffffff', { map: logs(30, 45, 9, [2, 1]), roughness: 0.95 });
  box(0.12, H, D - 0.95, outside, W + 0.07, H / 2, (-D - 0.95) / 2);
  box(0.12, H, D - 0.15, outside, W + 0.07, H / 2, (D + 0.15) / 2);
  box(0.12, H - 2.2, 1.1, outside, W + 0.07, 2.2 + (H - 2.2) / 2, -0.4);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, 2 * D), std('#ffffff', { map: logs(38, 40, 14, [2, 2]), roughness: 0.9 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  scene.add(ceiling);
  for (let x = -3.4; x <= 3.4; x += 1.7) box(0.22, 0.26, 2 * D, darkWood, x, H - 0.13, 0);

  // wainscot
  const wains = std('#3e2414', { roughness: 0.6 });
  box(2 * W, 0.14, 0.04, wains, 0, 0.07, -D + 0.02);
  box(0.04, 0.14, 2 * D, wains, -W + 0.02, 0.07, 0);
  box(2 * W, 0.14, 0.04, wains, 0, 0.07, D - 0.02);
  box(0.04, 0.14, D - 0.95, wains, W - 0.02, 0.07, (-D - 0.95) / 2);
  box(0.04, 0.14, D - 0.15, wains, W - 0.02, 0.07, (D + 0.15) / 2);
  // corner posts, like a real log cabin
  for (const [x, z] of [[-W + 0.08, -D + 0.08], [W - 0.08, -D + 0.08], [-W + 0.08, D - 0.08], [W - 0.08, D - 0.08]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, H, 12), std('#6e4022', { roughness: 0.8 }));
    post.position.set(x, H / 2, z);
    scene.add(post);
  }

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
  letter.position.set(-0.5, 0.795, 0.66);
  desk.add(letter);
  // lamp
  box(0.14, 0.03, 0.14, std('#2c4f7a'), -0.68, 0.8, 0.4, desk);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.35, 8), std('#c9a34a', { metalness: 0.6 }));
  stem.position.set(-0.68, 0.97, 0.4);
  desk.add(stem);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.16, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#f2c14e', emissive: '#f2a93e', emissiveIntensity: 1.2, side: THREE.DoubleSide }));
  shade.position.set(-0.68, 1.18, 0.4);
  desk.add(shade);
  const lampLight = new THREE.PointLight('#ffc773', 1.1, 3, 1.8);
  lampLight.position.set(0.92, 1.12, -2.6);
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
  const frame = std('#f1e6d2');
  void windowView;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.1), new THREE.MeshStandardMaterial({ color: '#cfe3ff', transparent: true, opacity: 0.05, roughness: 0.05, metalness: 0, depthWrite: false }));
  glass.position.z = -0.12;
  win.add(glass);
  // the wall is thick: reveal the opening's sides
  box(1.3, 0.02, 0.3, frame, 0, 0.55, -0.13, win);
  box(1.3, 0.02, 0.3, frame, 0, -0.55, -0.13, win);
  box(0.02, 1.1, 0.3, frame, -0.65, 0, -0.13, win);
  box(0.02, 1.1, 0.3, frame, 0.65, 0, -0.13, win);
  // frost in the corners of the panes
  const frost = canvasTex(256, 256, (g) => {
    const grd = g.createRadialGradient(128, 128, 100, 128, 128, 185);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(1, 'rgba(235,245,255,0.3)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
  });
  const frostPane = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.1), new THREE.MeshBasicMaterial({ map: frost, transparent: true, depthWrite: false }));
  frostPane.position.z = -0.11;
  win.add(frostPane);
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
  const wreathOut = wreath.clone();
  wreathOut.position.x = 0.08;
  doorLeaf.add(wreathOut);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), glow(i % 2 ? '#ffcf5a' : '#ff2a40', 1.2));
    b.position.set(0.13, 1.65 + Math.sin(a) * 0.2, 0.55 + Math.cos(a) * 0.2);
    doorLeaf.add(b);
  }
  box(0.04, 0.12, 0.16, std('#c8102e'), 0.12, 1.43, 0.55, doorLeaf);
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
  for (let x = -W; x < W; x += 2) string(v(x, 2.95, D - 0.05), v(x + 2, 2.95, D - 0.05), 10, 0.22);
  for (let z = -D; z < D; z += 2) string(v(-W + 0.05, 2.95, z), v(-W + 0.05, 2.95, z + 2), 10, 0.22);
  anim.push((t) => fairy.forEach((b, i) => ((b.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.2 + 2.2 * (0.5 + 0.5 * Math.sin(t * 1.8 + i * 0.9)))));


  // ---------- The house from outside, the back street and the winter sky ----------
  function buildExterior() {
    const T = 0.24;
    const logOut = (rx: number) => std('#ffffff', { map: logs(30, 45, 9, [rx, 1]), roughness: 0.95 });
    // thick outer walls on every side (the right wall already has its skin)
    box(WX0 + W + T, H, T, logOut(2), (-W - T + WX0) / 2, H / 2, -D - T / 2);
    box(W + T - WX1, H, T, logOut(1.2), (WX1 + W + T) / 2, H / 2, -D - T / 2);
    box(WX1 - WX0, WY0, T, logOut(0.5), (WX0 + WX1) / 2, WY0 / 2, -D - T / 2);
    box(WX1 - WX0, H - WY1, T, logOut(0.5), (WX0 + WX1) / 2, (H + WY1) / 2, -D - T / 2);
    box(T, H, 2 * D + 2 * T, logOut(3), -W - T / 2, H / 2, 0);
    box(2 * W + 2 * T, H, T, logOut(4), 0, H / 2, D + T / 2);
    // stone foundation
    const stone = std('#ffffff', { map: bricks(), color: '#8d8f99', roughness: 1 });
    box(2 * W + 0.7, 0.3, 0.12, stone, 0, 0.15, -D - T - 0.05);
    box(2 * W + 0.7, 0.3, 0.12, stone, 0, 0.15, D + T + 0.05);
    box(0.12, 0.3, 2 * D + 0.7, stone, -W - T - 0.05, 0.15, 0);
    // corner logs sticking out, the way cabins are built
    for (const [x, z] of [[-W - T / 2, -D - T / 2], [W + 0.07, -D - T / 2], [-W - T / 2, D + T / 2], [W + 0.07, D + T / 2]]) {
      for (let y = 0.2; y < H; y += 0.36) {
        const a = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.7, 10), std('#5a3520', { roughness: 0.9 }));
        a.rotation.z = Math.PI / 2;
        a.position.set(x, y, z);
        scene.add(a);
        const b = a.clone();
        b.rotation.set(Math.PI / 2, 0, 0);
        b.position.y = y + 0.18;
        scene.add(b);
      }
    }

    // pitched roof with snow and icicles
    const RISE = 1.9;
    const OVER = 0.6;
    const half = D + OVER;
    const slope = Math.atan2(RISE, half);
    const L = Math.hypot(half, RISE) + 0.15;
    const shingles = std('#ffffff', {
      roughness: 0.9,
      map: canvasTex(256, 256, (g) => {
        g.fillStyle = '#3a2420';
        g.fillRect(0, 0, 256, 256);
        for (let r = 0; r < 8; r++)
          for (let c = -1; c < 8; c++) {
            g.fillStyle = `hsl(${rand(4, 14)}, ${rand(25, 40)}%, ${rand(18, 26)}%)`;
            g.fillRect(c * 36 + (r % 2 ? 18 : 0) + 1, r * 32 + 1, 34, 30);
          }
      }, [6, 4]),
    });
    const snowRoof = std('#f4f8ff', { roughness: 1 });
    for (const sd of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(0, H + 0.1 + RISE / 2, (sd * half) / 2);
      g.rotation.x = sd * slope;
      scene.add(g);
      box(2 * W + 1.3, 0.16, L, shingles, 0, 0, 0, g);
      const cap = box(2 * W + 1.1, 0.12, L - 0.4, snowRoof, 0, 0.13, -sd * 0.1, g);
      cap.scale.y = 1;
      // snow lip hanging over the edge
      const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2 * W + 1.1, 10), snowRoof);
      lip.rotation.z = Math.PI / 2;
      lip.position.set(0, 0.1, (sd * L) / 2 - sd * 0.15);
      g.add(lip);
      // icicles
      for (let x = -W - 0.4; x < W + 0.4; x += rand(0.18, 0.4)) {
        const ic = new THREE.Mesh(new THREE.ConeGeometry(0.025, rand(0.12, 0.4), 6), std('#dff0ff', { roughness: 0.1, metalness: 0.1, emissive: '#7fa8d8', emissiveIntensity: 0.25 }));
        ic.rotation.x = Math.PI - sd * slope;
        const zz = sd * (half - 0.02);
        ic.position.set(x, H + 0.02, zz);
        scene.add(ic);
      }
      // warm lights along the eaves
      for (let i = 0; i <= 26; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), glow(['#ffcf5a', '#ff3b4e', '#5fd0a8', '#7aa5ff'][i % 4], 2.5));
        b.position.set(-W - 0.45 + (i / 26) * (2 * W + 0.9), H + 0.12 - Math.sin(((i % 4) / 4) * Math.PI) * 0.06, sd * (half - 0.05));
        scene.add(b);
      }
    }
    // gables
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-D - T, 0);
    gableShape.lineTo(D + T, 0);
    gableShape.lineTo(0, RISE * ((D + T) / half) + 0.05);
    gableShape.closePath();
    const gTex = logs(30, 45, 9, [0.3, 0.45]);
    for (const sd of [-1, 1]) {
      const gm = new THREE.Mesh(new THREE.ExtrudeGeometry(gableShape, { depth: T, bevelEnabled: false }), std('#ffffff', { map: gTex, roughness: 0.95 }));
      gm.rotation.y = -Math.PI / 2;
      gm.position.set(sd > 0 ? W + 0.13 : -W, H, 0);
      scene.add(gm);
      // round attic window, lit
      const ow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), glow('#ffc46b', 0.9));
      ow.position.set(sd * (W + 0.15 + (sd < 0 ? T - 0.02 : 0)), H + 0.75, 0);
      ow.rotation.y = (sd * Math.PI) / 2;
      scene.add(ow);
      const or = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.05, 8, 24), std('#f1e6d2'));
      or.position.copy(ow.position);
      or.rotation.y = ow.rotation.y;
      scene.add(or);
    }

    // brick chimney on the back wall, with smoke
    const chim = std('#ffffff', { map: bricks() });
    const CH = H + RISE + 1.0;
    box(1.0, CH, 0.75, chim, -1.6, CH / 2, -D - T - 0.37);
    box(1.15, 0.14, 0.9, std('#4a4d57'), -1.6, CH + 0.07, -D - T - 0.37);
    box(1.05, 0.1, 0.8, snowRoof, -1.6, CH + 0.19, -D - T - 0.37);
    const puffTex = canvasTex(64, 64, (g) => {
      const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, 'rgba(220,226,238,0.8)');
      grd.addColorStop(1, 'rgba(220,226,238,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 64, 64);
    });
    const puffs: THREE.Sprite[] = [];
    for (let i = 0; i < 16; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0.5 }));
      scene.add(sp);
      puffs.push(sp);
    }
    anim.push((t) => {
      puffs.forEach((sp, i) => {
        const k = ((t * 0.18 + i / puffs.length) % 1);
        sp.position.set(-1.6 + k * 1.6 + Math.sin(t + i) * 0.15, CH + 0.3 + k * 4, -D - T - 0.37 - k * 0.8);
        sp.scale.setScalar(0.5 + k * 2.2);
        (sp.material as THREE.SpriteMaterial).opacity = 0.55 * (1 - k);
      });
    });

    // glowing windows seen from outside
    const shutter = std('#24573f', { roughness: 0.7 });
    const winFrame = std('#f1e6d2');
    const outWindow = (x: number, z: number, ry: number) => {
      const g = new THREE.Group();
      g.position.set(x, 1.7, z);
      g.rotation.y = ry;
      scene.add(g);
      box(0.95, 1.05, 0.02, glow('#ffc46b', 0.85), 0, 0, 0, g);
      box(1.05, 0.07, 0.07, winFrame, 0, 0.55, 0.03, g);
      box(1.05, 0.07, 0.07, winFrame, 0, -0.55, 0.03, g);
      box(0.07, 1.1, 0.07, winFrame, -0.5, 0, 0.03, g);
      box(0.07, 1.1, 0.07, winFrame, 0.5, 0, 0.03, g);
      box(0.04, 1.05, 0.05, winFrame, 0, 0, 0.03, g);
      box(0.95, 0.04, 0.05, winFrame, 0, 0.05, 0.03, g);
      box(1.2, 0.07, 0.2, winFrame, 0, -0.6, 0.1, g);
      box(1.15, 0.06, 0.18, snowRoof, 0, -0.54, 0.1, g);
      box(0.32, 1.15, 0.05, shutter, -0.7, 0, 0.04, g);
      box(0.32, 1.15, 0.05, shutter, 0.7, 0, 0.04, g);
      // little wreath under the window
      const wr = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.04, 8, 20), std('#1f5c45'));
      wr.position.set(0, -0.85, 0.06);
      g.add(wr);
    };
    outWindow(-2.0, D + T + 0.01, 0);
    outWindow(1.6, D + T + 0.01, 0);
    outWindow(-W - T - 0.01, -1.2, -Math.PI / 2);
    outWindow(-W - T - 0.01, 1.4, -Math.PI / 2);
    // the real study window, from behind the house
    const bw = new THREE.Group();
    bw.position.set(1.6, 1.85, -D - T - 0.01);
    bw.rotation.y = Math.PI;
    scene.add(bw);
    box(1.45, 0.08, 0.08, winFrame, 0, 0.59, 0.03, bw);
    box(1.45, 0.08, 0.08, winFrame, 0, -0.59, 0.03, bw);
    box(0.08, 1.26, 0.08, winFrame, -0.69, 0, 0.03, bw);
    box(0.08, 1.26, 0.08, winFrame, 0.69, 0, 0.03, bw);
    box(1.6, 0.07, 0.22, winFrame, 0, -0.66, 0.1, bw);
    box(1.5, 0.06, 0.2, snowRoof, 0, -0.6, 0.1, bw);

    // porch roof over the front door
    const pr = new THREE.Group();
    pr.position.set(W + 1.05, 2.72, -0.4);
    pr.rotation.z = -0.22;
    scene.add(pr);
    box(2.3, 0.12, 3.0, shingles, 0, 0, 0, pr);
    box(2.2, 0.1, 2.9, snowRoof, 0, 0.1, 0, pr);
    for (const z of [-1.75, 0.95]) box(0.14, 2.5, 0.14, std('#f1e6d2'), W + 1.95, 1.25, z);
    for (let i = 0; i <= 14; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), glow(['#ffcf5a', '#ff3b4e', '#5fd0a8'][i % 3], 2.5));
      b.position.set(W + 2.12, 2.42 - Math.sin((i / 14) * Math.PI) * 0.12, -1.85 + (i / 14) * 2.9);
      scene.add(b);
    }
    // stepping stones to the street
    // They end at the snowbank, so none of them lies on the road.
    for (let i = 0; i < 4; i++) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.05, 10), std('#7d8391', { roughness: 1 }));
      st.position.set(W + 2.4 + i * 0.75, 0.03, -0.1 + Math.sin(i) * 0.25);
      scene.add(st);
    }

    // pines around the house, but not in front of the study window
    for (let i = 0; i < 12; i++) addPine(-W - rand(2, 9), rand(-10, 10), rand(0.9, 1.6));
    for (let i = 0; i < 10; i++) addPine(rand(-10, 10), D + rand(2.5, 9), rand(0.9, 1.6));
    for (let i = 0; i < 6; i++) {
      const x = (i % 2 ? -1 : 1) * rand(3.5, 9);
      if (x > -0.5 && x < 4.5) continue;
      addPine(x, -D - rand(2, 6), rand(0.8, 1.3));
    }

    // the back street, seen through the study window
    const BZ = -D - 10;
    // It ends in a T at the front street (which runs along z at x = W + 7.5), so its
    // snowbanks and lines stop at that street's kerb instead of crossing it.
    const BX0 = -90, BX1 = W + 7.5 - 2.2;
    const road2 = new THREE.Mesh(new THREE.PlaneGeometry(BX1 - BX0, 4.4), std('#2b2f3a', { roughness: 0.6, metalness: 0.1 }));
    road2.rotation.x = -Math.PI / 2;
    road2.position.set((BX0 + BX1) / 2, 0.004, BZ);
    scene.add(road2);
    for (let x = BX0 + 1; x < BX1 - 1.5; x += 2.4) box(1.2, 0.01, 0.12, std('#e9e2c8'), x, 0.012, BZ);
    for (const sd of [-1, 1]) box(BX1 - 0.35 - BX0, 0.25, 0.7, snowCap, (BX0 + BX1 - 0.35) / 2, 0.1, BZ + sd * 2.55);
    for (let x = -16; x <= 16; x += 8) {
      const lz = BZ + 2.6;
      box(0.08, 3.2, 0.08, std('#1d2330', { metalness: 0.6, roughness: 0.4 }), x, 1.6, lz);
      box(0.06, 0.06, 0.6, std('#1d2330', { metalness: 0.6 }), x, 3.15, lz - 0.28);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), glow('#ffd9a0', 1.6));
      head.position.set(x, 3.05, lz - 0.55);
      scene.add(head);
    }
    const backLight = new THREE.PointLight('#ffd9a0', 1.4, 12, 1.5);
    backLight.position.set(1.5, 3, BZ + 1.5);
    scene.add(backLight);
    // shops and homes across the back street, facing the house
    const back: ShopDef[] = [
      { name: 'GIFT SHOP', wall: '#7a1f2b', awning: ['#fbf3e1', '#7a1f2b'] },
      { name: 'BOOKS', wall: '#2c4f7a', awning: ['#e9b949', '#2c4f7a'] },
      { name: 'FLOWERS', wall: '#24573f', awning: ['#fbf3e1', '#b3122e'] },
    ];
    back.forEach((sh, i) => addShop(sh, -5.5 + i * 6.2, BZ - 4.6, 0));
    // a little church with a steeple at the end
    const church = new THREE.Group();
    church.position.set(-14, 0, BZ - 6);
    scene.add(church);
    box(4, 4, 5, std('#d9d2c5'), 0, 2, 0, church);
    const steeple = new THREE.Mesh(new THREE.ConeGeometry(1.2, 4, 4), std('#3a2420'));
    steeple.position.set(0, 7.5, 2);
    steeple.rotation.y = Math.PI / 4;
    church.add(steeple);
    box(1.8, 2, 1.8, std('#d9d2c5'), 0, 5, 2, church);
    box(1.0, 1.6, 0.05, glow('#ffc46b', 0.8), 0, 1.2, 2.52, church);
    const rose = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20), glow('#ff8f6b', 0.9));
    rose.position.set(0, 5, 2.92);
    church.add(rose);
    // a skating pond with a tree, off to the side
    const pond = new THREE.Mesh(new THREE.CircleGeometry(3, 32), std('#a9c8ec', { roughness: 0.08, metalness: 0.3 }));
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(11, 0.01, BZ - 5);
    scene.add(pond);
    // cars on the back street
    // They stay on the tarmac: at the T they turn onto the front street, and they only
    // appear or vanish far away in the fog.
    const RX = W + 7.5;
    driveLoop(makeCar('#e9b949'), [[BX0 + 1, BZ + 1.05], [RX - 1.05 - 1.6, BZ + 1.05], [RX - 1.05, BZ + 1.05 + 1.6], [RX - 1.05, 90]], 5, 0);
    driveLoop(makeCar('#1f5c45'), [[RX + 1.05, 90], [RX + 1.05, BZ - 1.05 + 2.2], [RX + 1.05 - 2.2, BZ - 1.05], [BX0 + 1, BZ - 1.05]], 3.8, 40);
    // snow falling behind the house too
    const N2 = 1100;
    const f2 = new Float32Array(N2 * 3);
    for (let i = 0; i < N2; i++) {
      f2[i * 3] = rand(-12, 14);
      f2[i * 3 + 1] = rand(0, 9);
      f2[i * 3 + 2] = rand(-D - 18, -D - 0.6);
    }
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.BufferAttribute(f2, 3));
    const flake2 = canvasTex(32, 32, (g) => {
      const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 32, 32);
    });
    scene.add(new THREE.Points(g2, new THREE.PointsMaterial({ color: '#ffffff', size: 0.08, map: flake2, transparent: true, opacity: 0.85, depthWrite: false })));
    anim.push((t) => {
      const pa = g2.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < N2; i++) {
        let y = pa.getY(i) - 0.012 - (i % 7) * 0.001;
        if (y < 0) y = 9;
        pa.setY(i, y);
        pa.setX(i, pa.getX(i) + Math.sin(t + i) * 0.002);
      }
      pa.needsUpdate = true;
    });

    // ---------- the winter night sky ----------
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(140, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { t: { value: 0 } },
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform float t; varying vec3 vP;
          void main(){
            float h = clamp(vP.y, -0.2, 1.0);
            vec3 horizon = vec3(0.16,0.22,0.40);
            vec3 mid = vec3(0.05,0.09,0.22);
            vec3 top = vec3(0.01,0.02,0.07);
            vec3 c = mix(horizon, mid, smoothstep(0.0, 0.25, h));
            c = mix(c, top, smoothstep(0.25, 0.9, h));
            float a = atan(vP.x, vP.z);
            float band = smoothstep(0.12, 0.3, h) * (1.0 - smoothstep(0.35, 0.6, h));
            float wave = 0.5 + 0.5 * sin(a * 3.0 + t * 0.15 + sin(a * 7.0 + t * 0.3));
            c += vec3(0.05, 0.28, 0.2) * band * wave * 0.55;
            c += vec3(0.25, 0.1, 0.3) * band * (1.0 - wave) * 0.12;
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    );
    scene.add(sky);
    anim.push((t) => ((sky.material as THREE.ShaderMaterial).uniforms.t.value = t));
    const NS = 1600;
    const sp = new Float32Array(NS * 3);
    for (let i = 0; i < NS; i++) {
      const u = rand(0.08, 1);
      const a = rand(0, Math.PI * 2);
      const r = Math.sqrt(1 - u * u);
      sp[i * 3] = Math.cos(a) * r * 130;
      sp[i * 3 + 1] = u * 130;
      sp[i * 3 + 2] = Math.sin(a) * r * 130;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const starMat = new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9, depthWrite: false });
    scene.add(new THREE.Points(sg, starMat));
    anim.push((t) => (starMat.opacity = 0.75 + Math.sin(t * 2.3) * 0.15));
    // the moon, with a soft halo
    const moonPos = v(18, 34, -95);
    const moon2 = new THREE.Mesh(new THREE.SphereGeometry(4.2, 32, 32), new THREE.MeshBasicMaterial({ color: '#fff6dc', fog: false }));
    moon2.position.copy(moonPos);
    scene.add(moon2);
    const haloTex = canvasTex(128, 128, (g) => {
      const grd = g.createRadialGradient(64, 64, 10, 64, 64, 64);
      grd.addColorStop(0, 'rgba(255,240,200,0.55)');
      grd.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 128, 128);
    });
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    halo.position.copy(moonPos);
    halo.scale.setScalar(34);
    scene.add(halo);
    // snowy mountains all around the horizon
    const mtn = new THREE.MeshBasicMaterial({ color: '#1b2748', fog: false });
    const cap = new THREE.MeshBasicMaterial({ color: '#b9c8e6', fog: false });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rand(-0.1, 0.1);
      const r = rand(100, 118);
      const h = rand(14, 30);
      const w = rand(14, 24);
      const m = new THREE.Mesh(new THREE.ConeGeometry(w, h, 6), mtn);
      m.position.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r);
      m.rotation.y = rand(0, 3);
      scene.add(m);
      const c = new THREE.Mesh(new THREE.ConeGeometry(w * 0.28, h * 0.28, 6), cap);
      c.position.set(m.position.x, h - 2 - h * 0.14 + 0.05, m.position.z);
      c.rotation.y = m.rotation.y;
      scene.add(c);
    }
  }

  // ---------- Outside: porch, snow, trees, mailbox ----------
  const snowTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#e6eef9';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(200,214,236,0.5)' : 'rgba(255,255,255,0.9)';
      g.fillRect(rand(0, 256), rand(0, 256), rand(1, 3), rand(1, 3));
    }
  }, [40, 40]);
  const snow = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), std('#ffffff', { map: snowTex, roughness: 1 }));
  snow.rotation.x = -Math.PI / 2;
  snow.position.set(0, -0.02, 0);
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
  const road = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 180), std('#2b2f3a', { roughness: 0.6, metalness: 0.1 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(ROAD_X, 0.005, 0);
  scene.add(road);
  for (let z = -90; z < 90; z += 2.4) box(0.12, 0.01, 1.2, std('#e9e2c8'), ROAD_X, 0.012, z);
  // snowbanks on both sides; the house side has a gap where the back street joins
  const BACK_Z = -D - 10;
  box(0.7, 0.25, 180, snowCap, ROAD_X + 2.55, 0.1, 0);
  const gapA = BACK_Z - 2.9, gapB = BACK_Z + 2.9;
  box(0.7, 0.25, gapA + 90, snowCap, ROAD_X - 2.55, 0.1, (gapA - 90) / 2);
  box(0.7, 0.25, 90 - gapB, snowCap, ROAD_X - 2.55, 0.1, (gapB + 90) / 2);
  const lampPostMat = std('#1d2330', { metalness: 0.6, roughness: 0.4 });
  // Lamps stand on the house side of the street, on the kerb, with their arms reaching
  // over the road, so none of them ends up in front of a shop door. They skip the
  // garden path and the corner where the back street joins.
  for (const z of [-27, -19, -7, 6, 15, 24]) {
    for (const side of [-1]) {
      const lx = ROAD_X + side * 2.6;
      const lz = z;
      box(0.08, 3.2, 0.08, lampPostMat, lx, 1.6, lz);
      box(0.6, 0.06, 0.06, lampPostMat, lx - side * 0.28, 3.15, lz);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), glow('#ffd9a0', 1.6));
      head.position.set(lx - side * 0.55, 3.05, lz);
      scene.add(head);
      // a wreath on every other lamp post
      if (Math.abs(z) % 2 === 1) {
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
  const SHOP_X = ROAD_X + 5.4;
  // a snowy pavement in front of the shops
  box(1.9, 0.08, 34, std('#c9d3e3', { roughness: 1 }), ROAD_X + 3.9, 0.04, 0);
  const shops = [
    { name: 'BAKERY', wall: '#7c3b2a', awning: ['#b3122e', '#fbf3e1'], z: -9 },
    { name: 'TOY SHOP', wall: '#2c4f7a', awning: ['#e9b949', '#2c4f7a'], z: -3 },
    { name: 'POST OFFICE', wall: '#8a2a2a', awning: ['#fbf3e1', '#8a2a2a'], z: 3 },
    { name: 'CAFE', wall: '#24573f', awning: ['#fbf3e1', '#24573f'], z: 9 },
  ];
  type ShopDef = { name: string; wall: string; awning: string[] };
  const addShop = (sh: ShopDef, px: number, pz: number, ry: number) => {
    const g = new THREE.Group();
    g.position.set(px, 0, pz);
    g.rotation.y = ry;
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
  };
  for (const sh of shops) addShop(sh, SHOP_X, sh.z, -Math.PI / 2);
  // a big town Christmas tree at the end of the street
  const townTree = new THREE.Group();
  townTree.position.set(SHOP_X + 1.6, 0, -17);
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
  // Drives a car along a list of [x, z] points over and over. The road runs well into
  // the fog at both ends, so the jump back to the start is never seen.
  function driveLoop(car: THREE.Object3D, pts: [number, number][], speed: number, offset: number) {
    const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
    const total = lens.reduce((a, b) => a + b, 0);
    anim.push((t) => {
      let d = (offset + speed * t) % total;
      let i = 0;
      while (i < lens.length - 1 && d > lens[i]) d -= lens[i++];
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const k = d / lens[i];
      car.position.set(ax + (bx - ax) * k, 0, az + (bz - az) * k);
      car.rotation.y = Math.atan2(bx - ax, bz - az);
    });
  }
  driveLoop(makeCar('#b3122e'), [[ROAD_X - 1.05, -90], [ROAD_X - 1.05, 90]], 6, 20);
  driveLoop(makeCar('#2c4f7a'), [[ROAD_X + 1.05, 90], [ROAD_X + 1.05, -90]], 4.5, 70);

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
  toys.push({ objects: [snowman], poke: () => (kick(tophat, 'hop'), 'The snowman tips his hat to you.') });

  const porchLight = new THREE.PointLight('#ffd08a', 3, 6, 1.6);
  porchLight.position.set(W + 0.4, 2.3, 0.4);
  scene.add(porchLight);
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), glow('#ffd08a', 4));
  lantern.position.set(W + 0.15, 2.3, 0.35);
  scene.add(lantern);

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

  buildExterior();

  // ---------- Decorations ----------
  // "MERRY CHRISTMAS" bunting across the back wall
  const words = 'MERRY CHRISTMAS';
  const flagCols = ['#b3122e', '#1f5c45', '#d9a43a'];
  const bx0 = -0.85;
  const bx1 = 3.75;
  const ropePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 30; i++) {
    const k = i / 30;
    ropePts.push(v(bx0 + (bx1 - bx0) * k, 3.08 - Math.sin(k * Math.PI) * 0.16, -D + 0.06));
  }
  const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePts), 60, 0.006, 4), std('#e9dcc0'));
  scene.add(rope);
  [...words].forEach((ch, i) => {
    if (ch === ' ') return;
    const k = (i + 0.5) / words.length;
    const x = bx0 + (bx1 - bx0) * k;
    const y = 3.08 - Math.sin(k * Math.PI) * 0.16;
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
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.34), new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }));
    flag.position.set(x, y - 0.17, -D + 0.07);
    // a tiny bulb between flags
    const lb = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), glow(['#ffcf5a', '#ff3b4e', '#5fd0a8'][i % 3], 2.5));
    lb.position.set(x + (bx1 - bx0) / words.length / 2, y, -D + 0.08);
    scene.add(lb);
    flag.rotation.z = rand(-0.06, 0.06);
    scene.add(flag);
    anim.push((t) => (flag.rotation.z = Math.sin(t * 1.3 + i) * 0.04));
  });

  // sofa against the right wall, with cushions, a throw and a teddy
  const sofa = new THREE.Group();
  sofa.position.set(W - 0.5, 0, 1.75);
  sofa.rotation.y = -Math.PI / 2;
  scene.add(sofa);
  const sofaMat = std('#7a1f2b', { roughness: 0.95 });
  const sofaLeg = std('#3e2414');
  rbox(1.95, 0.3, 0.88, 0.06, sofaMat, 0, 0.27, 0, sofa);
  rbox(1.95, 0.62, 0.24, 0.08, sofaMat, 0, 0.66, -0.33, sofa);
  rbox(0.22, 0.5, 0.88, 0.09, sofaMat, -0.98, 0.5, 0, sofa);
  rbox(0.22, 0.5, 0.88, 0.09, sofaMat, 0.98, 0.5, 0, sofa);
  for (const x of [-0.45, 0.45]) rbox(0.86, 0.14, 0.66, 0.06, std('#8e2633', { roughness: 0.95 }), x, 0.48, 0.07, sofa);
  for (const [x, z] of [[-0.9, -0.36], [0.9, -0.36], [-0.9, 0.36], [0.9, 0.36]]) box(0.06, 0.12, 0.06, sofaLeg, x, 0.06, z, sofa);
  const cushionA = rbox(0.42, 0.38, 0.14, 0.06, std('#f1e6d2', { roughness: 1 }), -0.55, 0.73, -0.16, sofa);
  cushionA.rotation.set(-0.15, 0, 0.12);
  const cushionB = rbox(0.42, 0.38, 0.14, 0.06, std('#1f5c45', { roughness: 1 }), 0.62, 0.73, -0.16, sofa);
  cushionB.rotation.set(-0.15, 0, -0.1);
  // a proper teddy bear, sitting and facing the room
  const teddy = new THREE.Group();
  teddy.position.set(0.05, 0.55, 0.05);
  sofa.add(teddy);
  const fur = std('#a06a3c', { roughness: 1 });
  const furLight = std('#e3c49a', { roughness: 1 });
  const ball = (r: number, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    teddy.add(m);
    return m;
  };
  ball(0.13, fur, 0, 0.13, 0, 1, 1.1, 0.9);
  ball(0.08, furLight, 0, 0.12, 0.08, 1, 1.2, 0.5);
  ball(0.1, fur, 0, 0.33, 0.01);
  ball(0.045, furLight, 0, 0.31, 0.09, 1, 0.8, 0.9);
  ball(0.016, std('#1a0f08', { roughness: 0.3 }), 0, 0.325, 0.13);
  for (const x of [-0.038, 0.038]) ball(0.013, std('#111', { roughness: 0.2 }), x, 0.36, 0.088);
  for (const x of [-0.075, 0.075]) {
    ball(0.035, fur, x, 0.42, 0);
    ball(0.02, furLight, x, 0.42, 0.018, 1, 1, 0.4);
  }
  for (const x of [-0.12, 0.12]) ball(0.045, fur, x, 0.15, 0.04, 0.8, 1.4, 0.8).rotation.z = x > 0 ? -0.5 : 0.5;
  for (const x of [-0.07, 0.07]) {
    ball(0.05, fur, x, 0.03, 0.11, 0.9, 0.8, 1.3);
    ball(0.03, furLight, x, 0.03, 0.17, 1, 1, 0.3);
  }
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 6, 20), std('#c8102e'));
  bow.rotation.x = Math.PI / 2;
  bow.position.y = 0.245;
  teddy.add(bow);
  ball(0.022, std('#c8102e'), 0, 0.245, 0.08);
  toys.push({ objects: [teddy], poke: () => (kick(teddy, 'hop'), 'Teddy gives you a big fluffy hug.') });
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
  // an open case (back, sides, top, base) so the books inside can be seen
  box(1.4, 2.0, 0.04, darkWood, 0, 1.0, -0.16, shelf);
  for (const sx of [-0.68, 0.68]) box(0.04, 2.0, 0.36, darkWood, sx, 1.0, 0, shelf);
  box(1.4, 0.05, 0.36, darkWood, 0, 1.975, 0, shelf);
  box(1.4, 0.08, 0.36, darkWood, 0, 0.04, 0, shelf);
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
  toys.push({ objects: [globe], poke: () => (kick(globe, 'spin'), kick(globeTree, 'spin'), 'You shake the snow globe. A tiny blizzard swirls.') });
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
  const photo = (x: number, y: number, z: number, ry: number, paint: (g: CanvasRenderingContext2D) => void, fw = 0.56, fh = 0.44) => {
    const f = new THREE.Group();
    f.position.set(x, y, z);
    f.rotation.y = ry;
    scene.add(f);
    box(fw, fh, 0.03, frameMat, 0, 0, 0, f);
    box(fw - 0.05, fh - 0.05, 0.005, std('#f6efe0'), 0, 0, 0.017, f);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(fw - 0.12, fh - 0.12), new THREE.MeshStandardMaterial({ map: canvasTex(256, Math.round((256 * (fh - 0.12)) / (fw - 0.12)), paint) }));
    pic.position.z = 0.02;
    f.add(pic);
  };
  photo(0.15, 1.62, D - 0.02, Math.PI, (g) => {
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
  photo(0.95, 1.78, D - 0.02, Math.PI, (g) => {
    g.fillStyle = '#7a1f2b';
    g.fillRect(0, 0, 256, 192);
    g.fillStyle = '#f2c14e';
    g.font = 'italic 34px Fraunces, Georgia, serif';
    g.textAlign = 'center';
    g.fillText('Home for', 128, 86);
    g.fillText('the holidays', 128, 128);
  }, 0.62, 0.5);
  // a tall portrait: a snowman under the stars
  photo(-0.5, 1.75, D - 0.02, Math.PI, (g) => {
    const H2 = g.canvas.height;
    g.fillStyle = '#16264a';
    g.fillRect(0, 0, 256, H2);
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 40; i++) g.fillRect((i * 97) % 256, (i * 53) % (H2 * 0.6), 2, 2);
    g.fillStyle = '#eef3fb';
    g.fillRect(0, H2 * 0.78, 256, H2 * 0.22);
    for (const [cy, r] of [[0.7, 46], [0.5, 34], [0.35, 24]] as const) {
      g.beginPath();
      g.arc(128, H2 * cy, r, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#b3122e';
    g.fillRect(100, H2 * 0.41, 56, 10);
    g.fillStyle = '#e0812f';
    g.beginPath();
    g.moveTo(128, H2 * 0.35);
    g.lineTo(152, H2 * 0.36);
    g.lineTo(128, H2 * 0.37);
    g.fill();
  }, 0.4, 0.56);
  const clock = new THREE.Group();
  clock.position.set(W - 0.03, 2.1, 1.75);
  clock.rotation.y = -Math.PI / 2;
  scene.add(clock);
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.26, 32), std('#fbf3e1'));
  clock.add(clockFace);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.025, 8, 32), frameMat);
  clock.add(rim);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    box(0.012, i % 3 ? 0.03 : 0.05, 0.005, std('#2b1a10'), Math.sin(a) * 0.21, Math.cos(a) * 0.21, 0.005, clock).rotation.z = -a;
  }
  const hand1 = box(0.02, 0.16, 0.01, std('#2b1a10'), 0, 0.07, 0.01, clock);
  const hand2 = box(0.015, 0.22, 0.01, std('#2b1a10'), 0, 0.1, 0.012, clock);
  // a live countdown to Christmas Day under the clock
  const cdCanvas = document.createElement('canvas');
  cdCanvas.width = 512;
  cdCanvas.height = 220;
  const cdTex = new THREE.CanvasTexture(cdCanvas);
  cdTex.colorSpace = THREE.SRGBColorSpace;
  const cdBoard = new THREE.Group();
  cdBoard.position.set(W - 0.03, 1.5, 1.75);
  cdBoard.rotation.y = -Math.PI / 2;
  scene.add(cdBoard);
  rbox(0.92, 0.42, 0.04, 0.02, darkWood, 0, 0, 0, cdBoard);
  const cdFace = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.37), new THREE.MeshStandardMaterial({ map: cdTex, emissive: '#ffffff', emissiveMap: cdTex, emissiveIntensity: 0.35 }));
  cdFace.position.z = 0.022;
  cdBoard.add(cdFace);
  const untilChristmas = () => {
    const n = new Date();
    let target = new Date(n.getFullYear(), 11, 25);
    const end = new Date(n.getFullYear(), 11, 26);
    if (n >= end) target = new Date(n.getFullYear() + 1, 11, 25);
    const ms = target.getTime() - n.getTime();
    return { ms, isToday: n >= target && n < end };
  };
  const pad = (x: number) => String(x).padStart(2, '0');
  let lastSec = -1;
  const drawCountdown = () => {
    const { ms, isToday } = untilChristmas();
    const sec = Math.floor(ms / 1000);
    if (sec === lastSec) return;
    lastSec = sec;
    const g = cdCanvas.getContext('2d')!;
    g.fillStyle = '#14301f';
    g.fillRect(0, 0, 512, 220);
    g.strokeStyle = '#e9b949';
    g.lineWidth = 6;
    g.strokeRect(10, 10, 492, 200);
    g.textAlign = 'center';
    g.fillStyle = '#f7e7b0';
    if (isToday) {
      g.font = 'bold 54px Fraunces, Georgia, serif';
      g.fillText('MERRY CHRISTMAS', 256, 130);
    } else {
      const d = Math.floor(sec / 86400);
      const h = Math.floor((sec % 86400) / 3600);
      const m = Math.floor((sec % 3600) / 60);
      g.font = '600 30px Bricolage Grotesque, sans-serif';
      g.fillText('CHRISTMAS IN', 256, 58);
      g.font = 'bold 70px Fraunces, Georgia, serif';
      g.fillStyle = '#ffffff';
      g.fillText(`${d}d ${pad(h)}:${pad(m)}:${pad(sec % 60)}`, 256, 140);
      g.font = 'italic 24px Fraunces, Georgia, serif';
      g.fillStyle = '#e9b949';
      g.fillText('25 December', 256, 186);
    }
    cdTex.needsUpdate = true;
  };
  drawCountdown();
  anim.push(drawCountdown);
  toys.push({
    objects: [clock, cdBoard],
    poke: () => {
      playChime();
      kick(clock, 'wiggle');
      const { ms, isToday } = untilChristmas();
      if (isToday) return 'It is Christmas Day. Merry Christmas!';
      const d = Math.floor(ms / 86400000);
      const h = Math.floor((ms % 86400000) / 3600000);
      return `${d} day${d === 1 ? '' : 's'} and ${h} hour${h === 1 ? '' : 's'} until Christmas morning.`;
    },
  });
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
    const w = new THREE.Group();
    w.position.set(x, y, z);
    w.rotation.y = ry;
    scene.add(w);
    w.add(new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.26, 10, 28), std('#173f2c')));
    // fir sprigs all round, in two greens, so it reads as a bushy wreath
    const fir = [std('#1f5c45', { roughness: 0.9 }), std('#2e7351', { roughness: 0.9 })];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2 + rand(-0.05, 0.05);
      const rr = r + rand(-0.06, 0.06) * r * 3;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(r * 0.13, r * 0.5, 5), fir[i % 2]);
      sp.position.set(Math.cos(a) * rr, Math.sin(a) * rr, rand(0, r * 0.2));
      sp.rotation.z = a + (i % 2 ? 0.9 : -0.9);
      w.add(sp);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(r * (i % 4 ? 0.07 : 0.11), 10, 8), i % 4 ? std('#c8102e', { roughness: 0.3 }) : glow('#ffcf5a', 1.4));
      b.position.set(Math.cos(a) * r * 1.05, Math.sin(a) * r * 1.05, r * 0.28);
      w.add(b);
    }
    for (const a of [0.9, 2.5, 4.2]) {
      const pc = new THREE.Mesh(new THREE.SphereGeometry(r * 0.09, 8, 6), std('#6b4426'));
      pc.scale.set(1, 1.5, 1);
      pc.position.set(Math.cos(a) * r, Math.sin(a) * r, r * 0.3);
      w.add(pc);
    }
    // a velvet bow with two loops and two tails at the bottom
    const ribbon = std('#b3122e', { roughness: 0.6 });
    for (const s of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(r * 0.2, r * 0.06, 8, 16), ribbon);
      loop.scale.set(1.3, 0.8, 0.6);
      loop.position.set(s * r * 0.22, -r, r * 0.32);
      w.add(loop);
      const tail = box(r * 0.12, r * 0.55, 0.01, ribbon, s * r * 0.12, -r - r * 0.35, r * 0.3, w);
      tail.rotation.z = s * 0.3;
    }
    box(r * 0.16, r * 0.16, r * 0.1, ribbon, 0, -r, r * 0.36, w);
    return w;
  };
  wreathAt(2.4, 1.9, D - 0.05, Math.PI, 0.34);
  // a fir garland swagged along the top of the front wall, with baubles and warm bulbs
  {
    const xs = [-0.75, 0.55, 1.75, 3.0];
    const firA = std('#1f5c45', { roughness: 0.9 });
    const firB = std('#2e7351', { roughness: 0.9 });
    for (let k = 0; k < xs.length - 1; k++) {
      const a = xs[k], b = xs[k + 1];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const x = a + (b - a) * t;
        const y = 2.68 - Math.sin(t * Math.PI) * 0.22;
        const sp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 7, 6), i % 2 ? firA : firB);
        sp.scale.set(1.3, 0.8, 0.7);
        sp.position.set(x, y, D - 0.07);
        scene.add(sp);
        if (i % 3 === 1) {
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), glow('#ffd58a', 3));
          bulb.position.set(x + 0.03, y - 0.02, D - 0.13);
          scene.add(bulb);
        }
        if (i === 9) {
          const bauble = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), std(['#c8102e', '#d9a43a', '#2c4f7a'][k % 3], { metalness: 0.5, roughness: 0.2 }));
          bauble.position.set(x, y - 0.08, D - 0.1);
          scene.add(bauble);
        }
      }
    }
    for (const x of xs) {
      const knot = box(0.1, 0.1, 0.05, std('#b3122e'), x, 2.68, D - 0.12);
      knot.rotation.z = Math.PI / 4;
    }
    // a little pennant bunting spelling the season's greeting over the photos
    const word = 'MERRY & BRIGHT';
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      if (ch === ' ') continue;
      // the viewer faces +z here, so their left is +x: lay the letters out from +x
      const x = 1.17 - i * 0.145;
      const y = 2.26 - Math.sin((i / (word.length - 1)) * Math.PI) * 0.08;
      const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(0.12, 0.16),
        new THREE.MeshStandardMaterial({
          map: canvasTex(64, 84, (g) => {
            g.fillStyle = i % 2 ? '#b3122e' : '#1f5c45';
            g.beginPath();
            g.moveTo(0, 0);
            g.lineTo(64, 0);
            g.lineTo(32, 84);
            g.fill();
            g.fillStyle = '#fbf3e1';
            g.font = 'bold 34px Fraunces, Georgia, serif';
            g.textAlign = 'center';
            g.fillText(ch, 32, 40);
          }),
          transparent: true,
          side: THREE.DoubleSide,
        }),
      );
      flag.position.set(x, y, D - 0.04);
      flag.rotation.y = Math.PI;
      scene.add(flag);
    }
    // the cord the flags hang from
    const cordPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      cordPts.push(v(1.23 - t * 2.01, 2.34 - Math.sin(t * Math.PI) * 0.08, D - 0.035));
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(cordPts), new THREE.LineBasicMaterial({ color: '#7a5a3a' })));
  }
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
  const rig = new THREE.Group(); // everything that wiggles when you pet Jingle
  robot.add(rig);
  const shell = std('#f3f5f9', { roughness: 0.3, metalness: 0.05 });
  const accent = std('#c8102e', { roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.17, 28, 20), shell);
  body.position.y = 0.38;
  body.scale.set(1, 1.08, 0.95);
  rig.add(body);
  // glowing heart badge on the chest
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -0.03);
  heartShape.bezierCurveTo(0.05, 0.01, 0.035, 0.05, 0, 0.03);
  heartShape.bezierCurveTo(-0.035, 0.05, -0.05, 0.01, 0, -0.03);
  const badge = new THREE.Mesh(new THREE.ShapeGeometry(heartShape), glow('#ff4d6d', 1.6));
  badge.position.set(0, 0.36, 0.163);
  rig.add(badge);
  // knitted scarf around the neck
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 10, 28), accent);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.53;
  rig.add(scarf);
  const tail = rbox(0.06, 0.16, 0.03, 0.012, accent, 0.06, 0.45, 0.12, rig);
  tail.rotation.z = -0.25;
  // head with a screen face
  const headG = new THREE.Group();
  headG.position.y = 0.72;
  rig.add(headG);
  rbox(0.38, 0.3, 0.3, 0.1, shell, 0, 0, 0, headG);
  rbox(0.3, 0.2, 0.02, 0.05, std('#0f1a30', { roughness: 0.15, metalness: 0.3 }), 0, -0.005, 0.145, headG);
  const eyes: THREE.Mesh[] = [];
  const happy: THREE.Mesh[] = [];
  for (const x of [-0.065, 0.065]) {
    const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.025, 4, 10), glow('#7fe0ff', 3));
    e.position.set(x, 0.015, 0.158);
    headG.add(e);
    eyes.push(e);
    const hp = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.008, 6, 14, Math.PI), glow('#7fe0ff', 3));
    hp.position.set(x, 0.005, 0.158);
    hp.visible = false;
    headG.add(hp);
    happy.push(hp);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 14, Math.PI), glow('#7fe0ff', 2.5));
  mouth.rotation.z = Math.PI;
  mouth.position.set(0, -0.045, 0.158);
  headG.add(mouth);
  for (const x of [-0.11, 0.11]) {
    const blush = new THREE.Mesh(new THREE.CircleGeometry(0.018, 14), glow('#ff7aa2', 0.8));
    blush.position.set(x, -0.04, 0.157);
    headG.add(blush);
  }
  // ear lights and an antenna with a glowing tip
  for (const x of [-0.195, 0.195]) {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16), accent);
    ear.rotation.z = Math.PI / 2;
    ear.position.set(x, 0, 0);
    headG.add(ear);
  }
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 6), std('#9aa3b5', { metalness: 0.6 }));
  ant.position.set(-0.08, 0.19, 0);
  ant.rotation.z = 0.25;
  headG.add(ant);
  const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 10), glow('#ffd34d', 3));
  antTip.position.set(-0.092, 0.235, 0);
  headG.add(antTip);
  // Santa hat sitting on the head
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 18), accent);
  hat.position.set(0.04, 0.24, 0);
  hat.rotation.z = -0.3;
  headG.add(hat);
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.03, 8, 24), std('#ffffff', { roughness: 1 }));
  brim.rotation.x = Math.PI / 2;
  brim.position.set(0.01, 0.15, 0);
  brim.rotation.y = 0.3;
  headG.add(brim);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), std('#ffffff', { roughness: 1 }));
  pom.position.set(0.12, 0.34, 0);
  headG.add(pom);
  // stubby arms
  const arms: THREE.Mesh[] = [];
  for (const x of [-0.19, 0.19]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.1, 4, 10), shell);
    arm.position.set(x, 0.38, 0.02);
    arm.rotation.z = x > 0 ? 0.5 : -0.5;
    rig.add(arm);
    arms.push(arm);
  }
  const thruster = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), glow('#7fe0ff', 2));
  thruster.position.y = 0.18;
  thruster.scale.set(1, 0.4, 1);
  robot.add(thruster);
  const robotGlow = new THREE.PointLight('#7fe0ff', 0.6, 1.5, 2);
  robotGlow.position.y = 0.15;
  robot.add(robotGlow);
  // hearts that float up when you pet him
  const heartTex = canvasTex(64, 64, (g) => {
    g.fillStyle = '#ff4d6d';
    g.beginPath();
    g.moveTo(32, 54);
    g.bezierCurveTo(2, 34, 8, 6, 32, 20);
    g.bezierCurveTo(56, 6, 62, 34, 32, 54);
    g.fill();
  });
  const hearts: THREE.Sprite[] = [];
  for (let i = 0; i < 6; i++) {
    const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false }));
    h.visible = false;
    h.scale.setScalar(0.09);
    robot.add(h);
    hearts.push(h);
  }
  let petT = -10;
  const pet = () => {
    petT = now();
    playChime();
  };
  anim.push(() => {
    const k = now() - petT;
    const on = k >= 0 && k < 2.2;
    happy.forEach((h) => (h.visible = on));
    eyes.forEach((e) => (e.visible = !on));
    rig.rotation.z = on ? Math.sin(k * 14) * 0.12 * (1 - k / 2.2) : 0;
    headG.rotation.x = on ? -0.15 : 0;
    arms[0].rotation.z = on ? -1.2 - Math.sin(k * 16) * 0.4 : -0.5;
    arms[1].rotation.z = on ? 1.2 + Math.sin(k * 16) * 0.4 : 0.5;
    hearts.forEach((h, i) => {
      const hk = k - i * 0.18;
      h.visible = on && hk > 0 && hk < 1.4;
      if (h.visible) {
        h.position.set(Math.sin(i * 2.1) * 0.18, 0.95 + hk * 0.5, Math.cos(i * 2.1) * 0.1);
        (h.material as THREE.SpriteMaterial).opacity = 1 - hk / 1.4;
      }
    });
  });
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
    pet,
    toys: toys.filter((t) => t.objects.length),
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
  const ctl = useRef<{ go: (s: Spot | 'home') => void; stand: () => void; setUnread: (n: number) => void; setPresents: (n: number) => void; pet: () => void; setPaused: (p: boolean) => void; setActive: (s: SurfaceSpot | null) => void } | null>(null);
  const cb = useRef({ onArrive, onPick, onLeave });
  cb.current = { onArrive, onPick, onLeave };
  const [near, setNear] = useState<Spot | null>(null);
  const [bubble, setBubble] = useState<string | null>(null);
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
    scene.fog = new THREE.Fog('#1a2a52', 22, 70);
    const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 160);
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
    const CSS_K = 1000;
    const cssCamera = new THREE.PerspectiveCamera();
    const renderCss = () => {
      cssCamera.copy(camera);
      cssCamera.position.multiplyScalar(CSS_K);
      cssCamera.updateMatrixWorld();
      cssRenderer.render(cssScene, cssCamera);
    };
    const els: Partial<Record<SurfaceSpot, HTMLDivElement>> = {};
    const objs: Partial<Record<SurfaceSpot, CSS3DObject>> = {};
    (Object.keys(SURFACES) as SurfaceSpot[]).forEach((k) => {
      const sf = SURFACES[k];
      const div = document.createElement('div');
      div.className = `surface surface-${k}`;
      div.style.width = `${sf.px}px`;
      div.style.height = `${Math.round((sf.px * sf.h) / sf.w)}px`;
      div.style.display = 'none';
      const obj = new CSS3DObject(div);
      // The CSS world runs at CSS_K times the WebGL scale. At 1:1 each screen is
      // shrunk to a thousandth and blown back up by the perspective, and Chrome
      // paints focused text boxes at that scale as solid black.
      obj.position.copy(sf.center).addScaledVector(sf.normal, 0.006).multiplyScalar(CSS_K);
      obj.lookAt(sf.center.clone().addScaledVector(sf.normal, 2).multiplyScalar(CSS_K));
      obj.scale.setScalar((sf.w / sf.px) * CSS_K);
      obj.visible = false;
      cssScene.add(obj);
      els[k] = div;
      objs[k] = obj;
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

    if (import.meta.env.MODE === 'mock') {
      // screenshot helper for the local mock only
      (window as unknown as { __cam: unknown }).__cam = (x: number, y: number, z: number, yw: number, pt: number) => {
        path = [];
        pos.set(x, y, z);
        yaw = yw;
        pitch = pt;
        pos.y = y;
      };
    }
    let unreadN = 0;
    let bubbleTimer = 0;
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
      pet: () => house.pet(),
      setPaused: (p) => {
        paused = p;
      },
      setActive: (sp) => {
        activeSurface = sp;
        // CSS3DRenderer shows or hides each screen from its .visible flag
        (Object.keys(objs) as SurfaceSpot[]).forEach((k) => {
          objs[k]!.visible = k === sp;
          if (k !== sp) {
            els[k]!.classList.remove('on');
            els[k]!.style.display = 'none';
          }
        });
        renderCss();
        if (sp && els[sp]) {
          requestAnimationFrame(() => {
            if (activeSurface === sp) els[sp]?.classList.add('on');
          });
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
      if (k === 'p' && nearSpot === 'robot') {
        house.pet();
        return;
      }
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
    const toyAt = (cx: number, cy: number) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      let best: { d: number; poke: () => string } | null = null;
      for (const t of house.toys) {
        const hit = ray.intersectObjects(t.objects, true)[0];
        if (hit && hit.distance < 8 && (!best || hit.distance < best.d)) best = { d: hit.distance, poke: t.poke };
      }
      return best;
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
        if (e.pointerType === 'mouse' && !paused) cvs.style.cursor = !path.length && (pickAt(e.clientX, e.clientY) || toyAt(e.clientX, e.clientY)) ? 'pointer' : 'grab';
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
        const toy = toyAt(e.clientX, e.clientY);
        if (s) cb.current.onPick(s);
        else if (toy) {
          const msg = toy.poke();
          if (msg) {
            setBubble(msg);
            clearTimeout(bubbleTimer);
            bubbleTimer = window.setTimeout(() => setBubble(null), 3200);
          }
        }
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
      if (activeSurface) renderCss();

      const r = cvs.getBoundingClientRect();
      (Object.keys(ANCHORS) as Spot[]).forEach((s) => {
        const node = labelRefs.current[s];
        if (!node) return;
        const anchor = s === 'mailbox' && pos.x > 3.6 ? MAILBOX_OUT : ANCHORS[s];
        const p = anchor.clone().project(camera);
        const dist = anchor.distanceTo(pos);
        const show = !paused && !path.length && p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 && dist < 3.4;
        node.style.opacity = show ? String(Math.min(1, (3.4 - dist) / 0.8)) : '0';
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
        <div className="use-prompts">
          <button className="use-prompt" onClick={() => onPick(near)}>
            {!touch && <kbd>E</kbd>}
            {near === 'robot' ? 'Talk to Jingle' : near === 'door' ? 'Step outside' : `${touch ? 'Tap to use' : 'Use'} the ${labels[near].toLowerCase()}`}
          </button>
          {near === 'robot' && (
            <button className="use-prompt pet" onClick={() => ctl.current?.pet()}>
              {!touch && <kbd>P</kbd>}
              Pet Jingle
            </button>
          )}
        </div>
      )}
      {bubble && !paused && <div className="poke-bubble" key={bubble}>{bubble}</div>}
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
