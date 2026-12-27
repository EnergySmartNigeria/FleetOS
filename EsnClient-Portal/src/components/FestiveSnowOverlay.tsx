import React, { useEffect, useRef, useState } from 'react';

const SNOW_STORAGE_KEY = 'fleetos_festive_snow_enabled';
const SNOW_EVENT = 'fleetos:festive-snow-toggle';

export const isFestiveSnowEnabled = (): boolean => {
  try {
    const saved = localStorage.getItem(SNOW_STORAGE_KEY);
    if (saved !== null) return saved === 'true';
  } catch {
    // ignore storage restrictions
  }
  // Default ON during festive season (Dec 1 – Jan 7)
  const now = new Date();
  const month = now.getMonth(); // 0 = Jan, 11 = Dec
  const day = now.getDate();
  return month === 11 || (month === 0 && day <= 7);
};

export const setFestiveSnowEnabled = (enabled: boolean) => {
  try {
    localStorage.setItem(SNOW_STORAGE_KEY, String(enabled));
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(SNOW_EVENT, { detail: enabled }));
};

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  alpha: number;
  phase: number;
  sway: number;
}

const FestiveSnowOverlay: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [enabled, setEnabled] = useState<boolean>(() => isFestiveSnowEnabled());

  useEffect(() => {
    const onToggle = (e: Event) => {
      const custom = e as CustomEvent<boolean>;
      if (typeof custom.detail === 'boolean') {
        setEnabled(custom.detail);
      } else {
        setEnabled(isFestiveSnowEnabled());
      }
    };
    window.addEventListener(SNOW_EVENT, onToggle);
    return () => window.removeEventListener(SNOW_EVENT, onToggle);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const flakeCount = Math.min(85, Math.max(40, Math.floor(width / 18)));
    const flakes: Flake[] = Array.from({ length: flakeCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.4 + Math.random() * 2.8,
      vy: 0.45 + Math.random() * 1.15,
      vx: -0.25 + Math.random() * 0.5,
      alpha: 0.35 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
      sway: 0.25 + Math.random() * 0.65,
    }));

    let tick = 0;
    const draw = () => {
      tick += 0.012;
      ctx.clearRect(0, 0, width, height);

      for (const f of flakes) {
        f.y += f.vy;
        f.x += f.vx + Math.sin(tick + f.phase) * f.sway;

        if (f.y > height + 8) {
          f.y = -8;
          f.x = Math.random() * width;
        }
        if (f.x > width + 8) f.x = -8;
        if (f.x < -8) f.x = width + 8;

        // Subtle icy-blue halo + crisp white core so snow is visible on both light & dark surfaces
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r + 0.8, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(148, 197, 245, ${f.alpha * 0.42})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.95, f.alpha + 0.2)})`;
        ctx.fill();
      }

      animId = window.requestAnimationFrame(draw);
    };

    animId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-40"
    />
  );
};

export default FestiveSnowOverlay;
