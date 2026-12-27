import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import type { Theme } from "../types";

const LIGHT_COLORS = ["#C5FF41", "#8052FF", "#FF4691", "#63A1FF", "#9BE067"];
const DARK_COLORS = ["#8052FF", "#FF1F7A", "#FF4691", "#FF8FBB", "#4C1D95"];

function hexToRgb(hex: string) {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return { r: 128, g: 82, b: 255 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

/**
 * FloatingHaze — faithfully adapted from Daily-Planner-main's AnimatedAura.jsx.
 * Renders 18 large, soft radial-gradient blurred balls drifting slowly via GSAP sine yoyo tweens.
 * Colors adapt dynamically to Editorial Cream & Neon Lime (light) and Obsidian Neon (dark).
 */
export function FloatingHaze({ theme }: { theme: Theme }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<Theme>(theme);
  themeRef.current = theme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const palette = theme === "dark" ? DARK_COLORS : LIGHT_COLORS;
    const isDark = theme === "dark";

    const particles = Array.from({ length: 18 }, (_, index) => ({
      x: Math.random(),
      y: Math.random(),
      radius: 130 + Math.random() * 200,
      color: palette[index % palette.length],
      alpha: isDark ? 0.11 + Math.random() * 0.12 : 0.14 + Math.random() * 0.14,
    }));

    function resize() {
      if (!canvas || !ctx) return;
      const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw() {
      if (!canvas || !ctx) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      for (const p of particles) {
        const cx = p.x * w;
        const cy = p.y * h;
        const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, p.radius);
        const rgb = hexToRgb(p.color);
        gradient.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${p.alpha})`);
        gradient.addColorStop(0.55, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${p.alpha * 0.4})`);
        gradient.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(cx, cy, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    resize();
    draw();
    window.addEventListener("resize", resize);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tweens: gsap.core.Tween[] = [];

    if (!reducedMotion) {
      particles.forEach((particle, index) => {
        tweens.push(
          gsap.to(particle, {
            x: 0.08 + Math.random() * 0.84,
            y: 0.08 + Math.random() * 0.84,
            duration: 9 + index * 0.4,
            ease: "sine.inOut",
            repeat: -1,
            yoyo: true,
          })
        );
      });
      gsap.ticker.add(draw);
    }

    return () => {
      window.removeEventListener("resize", resize);
      tweens.forEach((t) => t.kill());
      gsap.ticker.remove(draw);
    };
  }, [theme]);

  return (
    <>
      {theme === "dark" && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 h-80 z-0 opacity-45"
          style={{
            background:
              "radial-gradient(circle at 20% 0%, rgba(255,31,122,0.16), transparent 46%), radial-gradient(circle at 80% 10%, rgba(128,82,255,0.2), transparent 50%)",
          }}
        />
      )}
      <canvas
        ref={canvasRef}
        id="planora-bg"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-90"
      />
    </>
  );
}
