"use client";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

type P = { cx: number; y: number; r: number; ry: number; a: number; sp: number; col: string; al: number; sz: number };

/**
 * The Followy "customer vortex": thousands of light streaks swirling into a funnel
 * that spreads into a disc. Fills its positioned parent. Respects reduced motion
 * (draws one still frame).
 */
export function VortexCanvas({ particles = 5000, className, style }: { particles?: number; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let parts: P[] = [];
    let W = 0, H = 0;

    const step = () => {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(10,17,24,0.13)";
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (const p of parts) {
        const x0 = p.cx + p.r * Math.cos(p.a), y0 = p.y + p.r * p.ry * Math.sin(p.a);
        p.a += p.sp;
        const s = Math.sin(p.a), x = p.cx + p.r * Math.cos(p.a), y = p.y + p.r * p.ry * s;
        ctx.strokeStyle = `rgba(${p.col},${s < 0 ? p.al * 0.4 : p.al})`;
        ctx.lineWidth = p.sz;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x, y); ctx.stroke();
      }
    };

    const init = () => {
      cancelAnimationFrame(raf);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = c.clientWidth || 1440; H = c.clientHeight || 900;
      c.width = W * dpr; c.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Fewer streaks on small screens keeps phones smooth.
      const n = Math.round(particles * Math.min(1, Math.max(0.35, W / 1440)));
      const cx = W / 2, diskY = H * 0.74, topY = -H * 0.08, neck = Math.max(46, W * 0.06), wide = Math.max(W * 0.5, 420);
      const pick = () => { const r = Math.random(); return r < 0.04 ? "255,107,91" : r < 0.07 ? "245,184,65" : r < 0.2 ? "142,224,207" : "236,242,241"; };
      parts = [];
      for (let i = 0; i < n; i++) {
        if (i < n * 0.45) {
          const s = Math.pow(Math.random(), 0.8);
          const r = neck + (wide - neck) * Math.pow(1 - s, 2.6) + W * 0.32 * Math.pow(s, 16);
          parts.push({ cx, y: topY + s * (diskY - topY), r, ry: 0.16, a: Math.random() * 6.283, sp: 0.003 + 0.018 * neck / r, col: pick(), al: 0.18 + Math.random() * 0.5, sz: Math.random() < 0.1 ? 1.5 : 0.9 });
        } else {
          const r = neck * 1.15 + Math.pow(Math.random(), 1.5) * W * 0.78;
          parts.push({ cx, y: diskY, r, ry: 0.2, a: Math.random() * 6.283, sp: 0.0015 + 0.016 * Math.pow(neck / r, 1.2), col: pick(), al: 0.12 + Math.random() * 0.45, sz: Math.random() < 0.08 ? 1.5 : 0.9 });
        }
      }
      ctx.fillStyle = "#0A1118"; ctx.fillRect(0, 0, W, H);
      if (mq.matches) { for (let k = 0; k < 40; k++) step(); return; }
      const loop = () => { step(); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
    };

    init();
    let t: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => { clearTimeout(t); t = setTimeout(init, 150); };
    window.addEventListener("resize", onResize);
    mq.addEventListener("change", init);
    return () => { cancelAnimationFrame(raf); clearTimeout(t); window.removeEventListener("resize", onResize); mq.removeEventListener("change", init); };
  }, [particles]);
  return <canvas ref={ref} aria-hidden="true" className={className} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", ...style }} />;
}

/** Full-screen vortex behind login, sign-up and password pages; the card sits on top. */
export function AuthBackdrop({ children }: { children: ReactNode }) {
  return (
    <div style={{ position: "relative", minHeight: "100vh", background: "#0A1118", overflow: "hidden" }}>
      <div style={{ position: "fixed", inset: 0 }}><VortexCanvas particles={4200} /></div>
      <div aria-hidden="true" style={{ position: "fixed", inset: 0, background: "radial-gradient(ellipse 40% 45% at 50% 50%, rgba(10,17,24,.65), rgba(10,17,24,0) 100%)" }} />
      <div style={{ position: "relative", zIndex: 1, minHeight: "100vh" }}>{children}</div>
    </div>
  );
}
