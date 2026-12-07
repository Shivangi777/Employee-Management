'use client';
import { useEffect, useRef } from 'react';

/**
 * Lightweight animated "network" background (canvas).
 * - points drift slowly and link to nearby points
 * - the mouse gently attracts nearby points and draws links to them
 * - pauses when the tab is hidden; static when the user prefers reduced motion
 */
export function NetworkBackground({ color = '120, 200, 220', density = 1, linkDistance = 150, className }: {
  color?: string; density?: number; linkDistance?: number; className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, dpr = 1, raf = 0, running = true;
    const mouse = { x: -9999, y: -9999, active: false };
    type P = { x: number; y: number; vx: number; vy: number; r: number };
    let pts: P[] = [];

    const resize = () => {
      const rect = canvas.parentElement!.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width; h = rect.height;
      canvas.width = w * dpr; canvas.height = h * dpr;
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(140, Math.max(18, (w * h) / 16000)) * density);
      pts = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25,
        r: Math.random() < 0.15 ? 2.4 : 1.4,
      }));
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const L = linkDistance, L2 = L * L;
      for (const p of pts) {
        if (!reduce) {
          // gentle pull toward the cursor
          if (mouse.active) {
            const dx = mouse.x - p.x, dy = mouse.y - p.y, d2 = dx * dx + dy * dy;
            if (d2 < 200 * 200 && d2 > 1) { const f = 0.012 / Math.sqrt(d2); p.vx += dx * f; p.vy += dy * f; }
          }
          p.vx *= 0.985; p.vy *= 0.985;
          const sp = Math.hypot(p.vx, p.vy);
          if (sp < 0.08) { p.vx += (Math.random() - 0.5) * 0.04; p.vy += (Math.random() - 0.5) * 0.04; }
          p.x += p.vx; p.y += p.vy;
          if (p.x < -20) p.x = w + 20; if (p.x > w + 20) p.x = -20;
          if (p.y < -20) p.y = h + 20; if (p.y > h + 20) p.y = -20;
        }
      }
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
          if (d2 < L2) {
            ctx.strokeStyle = `rgba(${color}, ${0.22 * (1 - Math.sqrt(d2) / L)})`;
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
        if (mouse.active) {
          const dx = a.x - mouse.x, dy = a.y - mouse.y, d2 = dx * dx + dy * dy;
          if (d2 < 180 * 180) {
            ctx.strokeStyle = `rgba(${color}, ${0.35 * (1 - Math.sqrt(d2) / 180)})`;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
          }
        }
        ctx.fillStyle = `rgba(${color}, ${a.r > 2 ? 0.75 : 0.5})`;
        ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
      }
      if (running && !reduce) raf = requestAnimationFrame(draw);
    };

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
      mouse.active = mouse.x >= 0 && mouse.y >= 0 && mouse.x <= r.width && mouse.y <= r.height;
    };
    const onLeave = () => { mouse.active = false; };
    const onVis = () => {
      const was = running; running = !document.hidden;
      if (running && !was && !reduce) raf = requestAnimationFrame(draw);
    };

    resize(); draw();
    const ro = new ResizeObserver(() => { resize(); if (reduce) draw(); });
    ro.observe(canvas.parentElement!);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [color, density, linkDistance]);

  return <canvas ref={ref} aria-hidden className={className ?? 'pointer-events-none absolute inset-0'} />;
}
