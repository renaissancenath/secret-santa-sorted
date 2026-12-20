import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * A three.js winter night behind every page: snowy hills, pine trees, floating presents
 * and falling snow. On the landing page it reacts to scrolling: the camera glides down
 * into the valley and the snow, presents and lights get livelier the further you scroll.
 */
export default function WinterScene({ lively = true }: { lively?: boolean }) {
  const mount = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = mount.current!;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const small = window.innerWidth < 700;

    const renderer = new THREE.WebGLRenderer({ antialias: !small, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0d1b33, 0.035);
    const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
    camera.position.set(0, 6, 16);

    // Light: cold moonlight plus a warm glow from the presents
    scene.add(new THREE.HemisphereLight(0x9bb8ff, 0x1a2238, 0.9));
    const moon = new THREE.DirectionalLight(0xdde8ff, 1.1);
    moon.position.set(-8, 14, 6);
    scene.add(moon);
    const warm = new THREE.PointLight(0xffb35c, 30, 30, 1.6);
    warm.position.set(0, 2.5, 4);
    scene.add(warm);

    // Moon
    const moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff3d6, fog: false }),
    );
    moonMesh.position.set(-14, 13, -30);
    scene.add(moonMesh);

    // Snowy hills
    const hills = new THREE.PlaneGeometry(120, 80, 80, 60);
    const pos = hills.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      pos.setZ(i, Math.sin(x * 0.12) * 1.4 + Math.cos(y * 0.15) * 1.2 + Math.sin((x + y) * 0.05) * 2);
    }
    hills.computeVertexNormals();
    const ground = new THREE.Mesh(hills, new THREE.MeshStandardMaterial({ color: 0xe9f0ff, roughness: 0.95, flatShading: true }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -2.2;
    scene.add(ground);

    // Pine trees
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x1f6f50, flatShading: true, roughness: 0.8 });
    const snowCap = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b3a29 });
    const makeTree = (x: number, z: number, s: number) => {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.6, 6), trunkMat);
      trunk.position.y = 0.3;
      g.add(trunk);
      for (let k = 0; k < 3; k++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(1.1 - k * 0.28, 1.3, 7), treeMat);
        cone.position.y = 0.9 + k * 0.7;
        g.add(cone);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45 - k * 0.1, 0.4, 7), snowCap);
        cap.position.y = 1.4 + k * 0.7;
        g.add(cap);
      }
      g.position.set(x, -2.2 + Math.sin(x * 0.12) * 1.4 + Math.cos(-z * 0.15) * 1.2, z);
      g.scale.setScalar(s);
      scene.add(g);
    };
    const rand = mulberry(7);
    for (let i = 0; i < (small ? 22 : 40); i++) {
      const x = (rand() - 0.5) * 60;
      const z = -rand() * 40 + 2;
      if (Math.abs(x) < 4 && z > -6) continue;
      makeTree(x, z, 0.8 + rand() * 1.4);
    }

    // Floating presents and ornaments
    const palette = [0xb3122e, 0x1f6f50, 0xf2c14e, 0x2c5aa0, 0xd62f4b];
    const gifts: THREE.Group[] = [];
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      const color = palette[i % palette.length];
      const ribbon = new THREE.MeshStandardMaterial({ color: color === 0xf2c14e ? 0xb3122e : 0xf2c14e, metalness: 0.5, roughness: 0.3 });
      const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
      g.add(box);
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.02, 0.18), ribbon);
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.02, 1.02), ribbon);
      g.add(r1, r2);
      const bow = new THREE.Mesh(new THREE.TorusKnotGeometry(0.16, 0.05, 48, 6, 2, 3), ribbon);
      bow.position.y = 0.62;
      g.add(bow);
      const angle = (i / 9) * Math.PI * 2;
      g.position.set(Math.cos(angle) * (6 + (i % 3) * 2.5), 1 + (i % 4) * 1.3, Math.sin(angle) * 4 - 6);
      g.scale.setScalar(0.5 + (i % 3) * 0.25);
      g.userData = { base: g.position.y, phase: i * 1.3, spin: 0.2 + (i % 4) * 0.1 };
      scene.add(g);
      gifts.push(g);
    }
    const ornaments: THREE.Mesh[] = [];
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 24, 24),
        new THREE.MeshStandardMaterial({ color: palette[i % palette.length], metalness: 0.8, roughness: 0.15, emissive: palette[i % palette.length], emissiveIntensity: 0.25 }),
      );
      m.position.set((rand() - 0.5) * 22, 1 + rand() * 7, -rand() * 14 - 2);
      m.userData = { base: m.position.y, phase: rand() * 6 };
      scene.add(m);
      ornaments.push(m);
    }

    // Snow
    const flakeTex = makeFlakeTexture();
    const count = small ? 1400 : 3000;
    const snowGeo = new THREE.BufferGeometry();
    const snowPos = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      snowPos[i * 3] = (rand() - 0.5) * 50;
      snowPos[i * 3 + 1] = rand() * 22 - 2;
      snowPos[i * 3 + 2] = (rand() - 0.5) * 40 - 4;
      speeds[i] = 0.6 + rand() * 1.2;
    }
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snow = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({ size: 0.22, map: flakeTex, transparent: true, depthWrite: false, opacity: 0.95 }),
    );
    scene.add(snow);

    // Stars
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(600 * 3);
    for (let i = 0; i < 600; i++) {
      starPos[i * 3] = (rand() - 0.5) * 160;
      starPos[i * 3 + 1] = 15 + rand() * 40;
      starPos[i * 3 + 2] = -50 - rand() * 30;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.35, color: 0xffffff, map: flakeTex, transparent: true, depthWrite: false }));
    scene.add(stars);

    // Scroll + pointer
    let scroll = 0;
    let pointerX = 0;
    let pointerY = 0;
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      scroll = lively && max > 0 ? Math.min(1, window.scrollY / max) : 0;
    };
    const onPointer = (e: PointerEvent) => {
      pointerX = e.clientX / window.innerWidth - 0.5;
      pointerY = e.clientY / window.innerHeight - 0.5;
    };
    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('resize', onResize);
    onScroll();

    const clock = new THREE.Clock();
    let frame = 0;
    let smooth = 0;
    const render = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      smooth += (scroll - smooth) * 0.06;
      const energy = lively ? 1 + smooth * 2.2 : 0.6; // livelier as you scroll

      // camera glides down into the valley
      camera.position.x += (pointerX * 2 - camera.position.x) * 0.03;
      camera.position.y = 6 - smooth * 4 + -pointerY * 0.8;
      camera.position.z = 16 - smooth * 7;
      camera.lookAt(0, 1.5 - smooth * 0.5, -6);

      const p = snowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < count; i++) {
        let y = p.getY(i) - speeds[i] * dt * energy;
        let x = p.getX(i) + Math.sin(t * 0.6 + i) * dt * 0.3 * energy + dt * smooth * 1.5;
        if (y < -2.5) {
          y = 20;
          x = (Math.random() - 0.5) * 50;
        }
        if (x > 25) x = -25;
        p.setX(i, x);
        p.setY(i, y);
      }
      p.needsUpdate = true;

      for (const g of gifts) {
        const u = g.userData;
        g.position.y = u.base + Math.sin(t * 0.8 + u.phase) * 0.35 * energy;
        g.rotation.y += dt * u.spin * energy;
        g.rotation.x = Math.sin(t * 0.5 + u.phase) * 0.2;
      }
      for (const o of ornaments) {
        o.position.y = o.userData.base + Math.sin(t + o.userData.phase) * 0.25;
      }
      warm.intensity = 25 + Math.sin(t * 2) * 5 + smooth * 30;
      stars.rotation.z = Math.sin(t * 0.02) * 0.02;

      renderer.render(scene, camera);
      if (!reduced) frame = requestAnimationFrame(render);
    };
    render();

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      el.removeChild(renderer.domElement);
    };
  }, [lively]);

  return <div ref={mount} className="winter-scene" aria-hidden="true" />;
}

function makeFlakeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.8)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
