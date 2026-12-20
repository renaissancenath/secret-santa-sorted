import { useEffect, useRef } from 'react';

/** A one-off burst of paper confetti and snow, drawn on a canvas. */
export default function Confetti({ fire }: { fire: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!fire) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const dpr = Math.min(window.devicePixelRatio, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.scale(dpr, dpr);
    const colors = ['#b3122e', '#f2c14e', '#1f6f50', '#f7f1e3', '#d62f4b', '#7aa5e8'];
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.45;
    const parts = Array.from({ length: 160 }, () => {
      const a = Math.random() * Math.PI * 2;
      const s = 4 + Math.random() * 9;
      return {
        x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 6,
        w: 6 + Math.random() * 8, h: 3 + Math.random() * 5, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
        c: colors[(Math.random() * colors.length) | 0], round: Math.random() < 0.25,
      };
    });
    let frame = 0;
    let t = 0;
    const tick = () => {
      t++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of parts) {
        p.vy += 0.22;
        p.vx *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.globalAlpha = Math.max(0, 1 - t / 160);
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.h, 0, Math.PI * 2);
          ctx.fill();
        } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.cos(t * 0.1 + p.r));
        ctx.restore();
      }
      if (t < 170) frame = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [fire]);
  return <canvas ref={ref} className="confetti" aria-hidden="true" />;
}
