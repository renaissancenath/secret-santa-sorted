import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { startMusic } from '../audio/music';

/**
 * The opening: a wrapped present sits in the snow, rattling now and then as if
 * something inside wants out. Click it: the lid flies off, gold light pours out,
 * the camera dives in, and the title zooms up to meet you. Shown once per visit.
 */
export default function Intro({ onDone }: { onDone: () => void }) {
  const mount = useRef<HTMLDivElement>(null);
  const openRef = useRef<() => void>(() => {});
  const [opened, setOpened] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [hover, setHover] = useState(false);

  const open = () => {
    if (opened) return;
    setOpened(true);
    openRef.current();
    startMusic();
    sessionStorage.setItem('introSeen', '1');
    setTimeout(() => setLeaving(true), 4200);
    setTimeout(onDone, 5000);
  };
  const clickRef = useRef(open);
  clickRef.current = open;

  useEffect(() => {
    const el = mount.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070d22');
    scene.fog = new THREE.Fog('#070d22', 8, 22);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 1.5, 5.2);
    const look = new THREE.Vector3(0, 0.55, 0);

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.6, 0.8);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    const tex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, rep?: [number, number]) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d')!);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      if (rep) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(...rep);
      }
      return t;
    };
    // wrapping paper: deep red with gold snowflakes
    const paper = tex(256, 256, (g) => {
      g.fillStyle = '#9e0f26';
      g.fillRect(0, 0, 256, 256);
      g.strokeStyle = '#e9c46a';
      g.lineWidth = 3;
      g.lineCap = 'round';
      for (const [x, y, r] of [[64, 64, 22], [192, 192, 22], [192, 64, 12], [64, 192, 12]]) {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          g.stroke();
          g.beginPath();
          g.moveTo(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55);
          g.lineTo(x + Math.cos(a + 0.5) * r * 0.8, y + Math.sin(a + 0.5) * r * 0.8);
          g.stroke();
        }
      }
      g.fillStyle = 'rgba(233,196,106,0.7)';
      for (let i = 0; i < 40; i++) {
        g.beginPath();
        g.arc(Math.random() * 256, Math.random() * 256, 1.4, 0, Math.PI * 2);
        g.fill();
      }
    }, [2, 2]);
    const wrap = new THREE.MeshPhysicalMaterial({ map: paper, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3, sheen: 0.4, sheenColor: new THREE.Color('#ff8a9a') });
    const satin = new THREE.MeshPhysicalMaterial({ color: '#e6b84a', roughness: 0.25, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.15, sheen: 1, sheenColor: new THREE.Color('#fff1c1') });

    const gift = new THREE.Group();
    scene.add(gift);
    const S = 1.3;
    const bodyM = new THREE.Mesh(new RoundedBoxGeometry(S, S * 0.85, S, 4, 0.04), wrap);
    bodyM.position.y = (S * 0.85) / 2;
    bodyM.castShadow = true;
    gift.add(bodyM);
    for (const rot of [0, Math.PI / 2]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.2, S * 0.85 + 0.004, S + 0.012), satin);
      band.position.y = (S * 0.85) / 2;
      band.rotation.y = rot;
      gift.add(band);
    }
    const lid = new THREE.Group();
    lid.position.y = S * 0.85;
    gift.add(lid);
    const lidM = new THREE.Mesh(new RoundedBoxGeometry(S + 0.1, 0.24, S + 0.1, 4, 0.05), wrap);
    lidM.position.y = 0.1;
    lidM.castShadow = true;
    lid.add(lidM);
    for (const rot of [0, Math.PI / 2]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.245, S + 0.112), satin);
      band.position.y = 0.1;
      band.rotation.y = rot;
      lid.add(band);
    }
    // the bow: four looping petals and two tails
    const bow = new THREE.Group();
    bow.position.y = 0.24;
    lid.add(bow);
    for (let i = 0; i < 4; i++) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.055, 12, 36), satin);
      loop.scale.set(1, 0.62, 0.5);
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      loop.position.set(Math.cos(a) * 0.17, 0.12, Math.sin(a) * 0.17);
      loop.rotation.set(0, -a, 0.55);
      loop.rotateX(Math.PI / 2);
      loop.castShadow = true;
      bow.add(loop);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 16), satin);
    knot.position.y = 0.07;
    knot.scale.set(1, 0.8, 1);
    bow.add(knot);
    for (const s of [-1, 1]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.5), satin);
      tail.position.set(s * 0.14, 0.01, 0.28);
      tail.rotation.set(0.1, s * 0.5, s * 0.15);
      bow.add(tail);
    }
    // gift tag
    const tag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.2),
      new THREE.MeshStandardMaterial({
        side: THREE.DoubleSide,
        map: tex(256, 150, (g) => {
          g.fillStyle = '#fbf3e1';
          g.beginPath();
          g.roundRect(0, 0, 256, 150, 18);
          g.fill();
          g.fillStyle = '#9e0f26';
          g.font = 'italic 600 46px Fraunces, Georgia, serif';
          g.textAlign = 'center';
          g.fillText('For you', 128, 92);
        }),
      }),
    );
    tag.position.set(0.5, S * 0.55, S / 2 + 0.03);
    tag.rotation.z = -0.18;
    gift.add(tag);

    // glow inside the box, revealed when the lid flies off
    const inner = new THREE.PointLight('#ffd27a', 0, 6, 1.6);
    inner.position.y = S * 0.8;
    gift.add(inner);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.3, 4, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    beam.position.y = S * 0.85 + 2;
    gift.add(beam);

    // snowy ground
    const ground = new THREE.Mesh(new THREE.CircleGeometry(14, 64), new THREE.MeshStandardMaterial({ color: '#dfe8f6', roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    for (let i = 0; i < 6; i++) {
      const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshStandardMaterial({ color: '#e7eef9', roughness: 1 }));
      const a = (i / 6) * Math.PI * 2;
      mound.scale.set(1.6, 0.35, 1.2);
      mound.position.set(Math.cos(a) * 4.5, -0.05, Math.sin(a) * 3.5 - 2);
      scene.add(mound);
    }
    // little pines behind
    for (let i = 0; i < 14; i++) {
      const x = -7 + i * 1.05 + (Math.random() - 0.5) * 0.4;
      const z = -4.5 - Math.random() * 3;
      const h = 1.4 + Math.random() * 1.4;
      const pine = new THREE.Mesh(new THREE.ConeGeometry(h * 0.33, h, 9), new THREE.MeshStandardMaterial({ color: '#163a2c', roughness: 1 }));
      pine.position.set(x, h / 2, z);
      scene.add(pine);
    }
    // bokeh fairy lights in the dark
    const bokeh: THREE.Mesh[] = [];
    const cols = ['#ffcf5a', '#ff3b4e', '#5fd0a8', '#7aa5ff', '#fff4d6'];
    for (let i = 0; i < 46; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), new THREE.MeshBasicMaterial({ color: cols[i % cols.length] }));
      const k = i / 45;
      b.position.set(-7 + k * 14, 3.4 - Math.sin(k * Math.PI * 3) * 0.5 + Math.random() * 0.2, -5 - Math.random() * 1.5);
      scene.add(b);
      bokeh.push(b);
    }
    // falling snow
    const N = 900;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 14;
      pos[i * 3 + 1] = Math.random() * 7;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 10;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const flake = tex(32, 32, (g) => {
      const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 32, 32);
    });
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.06, map: flake, transparent: true, depthWrite: false })));
    // sparkles that burst out on opening
    const SP = 220;
    const spPos = new Float32Array(SP * 3);
    const spVel: THREE.Vector3[] = [];
    for (let i = 0; i < SP; i++) spVel.push(new THREE.Vector3((Math.random() - 0.5) * 3, 2 + Math.random() * 4, (Math.random() - 0.5) * 3));
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    const spMat = new THREE.PointsMaterial({ size: 0.09, map: flake, color: '#ffd98a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    scene.add(new THREE.Points(spGeo, spMat));

    // lighting: cool moonlight plus a warm key light
    scene.add(new THREE.HemisphereLight('#9db7ff', '#2a1a14', 0.5));
    const key = new THREE.SpotLight('#ffe2b8', 40, 14, 0.5, 0.6, 1.6);
    key.position.set(2.5, 5, 3.5);
    key.target = gift;
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const rim = new THREE.PointLight('#7aa5ff', 12, 10, 1.8);
    rim.position.set(-3, 2.5, -2);
    scene.add(rim);

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h);
      composer.setSize(w, h);
      camera.aspect = w / h;
      camera.fov = w / h < 0.8 ? 55 : 38;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    // hover and click on the present itself
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const over = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return ray.intersectObject(gift, true).length > 0;
    };
    const onMove = (e: PointerEvent) => {
      const h = !openedAt && over(e);
      renderer.domElement.style.cursor = h ? 'pointer' : 'default';
      setHover(h);
    };
    const onClick = (e: PointerEvent) => {
      if (over(e)) clickRef.current();
    };
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onClick);

    let openedAt = 0;
    const lidVel = new THREE.Vector3(1.4, 5.2, -1.8);
    openRef.current = () => {
      if (openedAt) return;
      openedAt = performance.now() / 1000;
      for (let i = 0; i < SP; i++) {
        spPos[i * 3] = (Math.random() - 0.5) * 0.8;
        spPos[i * 3 + 1] = S * 0.85;
        spPos[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
      }
    };
    const clock = new THREE.Clock();
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;
      const now = performance.now() / 1000;
      if (!openedAt) {
        // rattles every couple of seconds, as if something inside wants out
        const c = t % 2.2;
        const shake = c < 0.6 ? Math.sin(c * 42) * (0.6 - c) * 0.16 : 0;
        gift.rotation.z = shake;
        gift.rotation.y = Math.sin(t * 0.4) * 0.25 + 0.5;
        gift.position.y = c < 0.6 ? Math.abs(Math.sin(c * 21)) * 0.06 : 0;
        lid.position.y = S * 0.85 + (c < 0.6 ? Math.abs(Math.sin(c * 30)) * 0.05 : 0);
        camera.position.set(Math.sin(t * 0.2) * 0.5, 1.5, 5.2);
      } else {
        const k = now - openedAt;
        gift.rotation.z *= 0.9;
        // lid flies off and tumbles
        lidVel.y -= 9.8 * dt;
        lid.position.addScaledVector(lidVel, dt);
        lid.rotation.x += dt * 3;
        lid.rotation.z -= dt * 2;
        inner.intensity = Math.min(14, k * 20);
        (beam.material as THREE.MeshBasicMaterial).opacity = Math.min(0.55, k * 0.8) * (k > 3 ? Math.max(0, 1 - (k - 3)) : 1);
        bloom.strength = 0.7 + Math.min(0.8, k * 0.5);
        spMat.opacity = k < 2.5 ? 1 : Math.max(0, 1 - (k - 2.5));
        for (let i = 0; i < SP; i++) {
          spVel[i].y -= 3 * dt;
          spPos[i * 3] += spVel[i].x * dt;
          spPos[i * 3 + 1] += spVel[i].y * dt;
          spPos[i * 3 + 2] += spVel[i].z * dt;
        }
        spGeo.attributes.position.needsUpdate = true;
        // camera rises and dives towards the light
        const e = Math.min(1, k / 3.6);
        const ease = e * e * (3 - 2 * e);
        camera.position.set(0, 1.5 + ease * 2.2, 5.2 - ease * 3.6);
        look.set(0, 0.55 + ease * 1.4, 0);
      }
      camera.lookAt(look);
      const p = sg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < N; i++) {
        let y = p.getY(i) - dt * (0.4 + (i % 5) * 0.08);
        if (y < 0) y = 7;
        p.setY(i, y);
        p.setX(i, p.getX(i) + Math.sin(t + i) * 0.002);
      }
      p.needsUpdate = true;
      bokeh.forEach((b, i) => b.scale.setScalar(0.8 + 0.4 * Math.sin(t * 2 + i)));
      composer.render();
    };
    frame();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onClick);
      composer.dispose();
      renderer.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
      });
      el.removeChild(renderer.domElement);
    };
  }, []);

  const word = 'time.'.split('');
  return (
    <div className={`intro intro3d ${opened ? 'opened' : 'waiting'} ${leaving ? 'leaving' : ''}`} role="dialog" aria-label="Welcome">
      <div className="intro-stage" ref={mount} />
      <div className="intro-flash" />
      {!opened ? (
        <div className="intro-hint">
          <p className="intro-kicker">Christmas 2026</p>
          <button className={`intro-tap-btn ${hover ? 'hot' : ''}`} onClick={open}>
            A present for you. Click it to open.
          </button>
        </div>
      ) : (
        <div className="intro-titles">
          <p className="intro-small">It's</p>
          <h1 className="intro-big" aria-label="time">
            {word.map((ch, i) => (
              <span key={i} style={{ animationDelay: `${1.2 + i * 0.12}s` }}>
                {ch}
              </span>
            ))}
          </h1>
          <p className="intro-title zoom">
            Secret Santa, <em>Sorted</em>
          </p>
        </div>
      )}
    </div>
  );
}
