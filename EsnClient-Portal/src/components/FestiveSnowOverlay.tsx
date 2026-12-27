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
    const root = document.documentElement;
    if (enabled) {
      root.classList.add('fleetos-frosted');
    } else {
      root.classList.remove('fleetos-frosted');
    }
    return () => {
      root.classList.remove('fleetos-frosted');
    };
  }, [enabled]);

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

    const flakeCount = Math.min(95, Math.max(48, Math.floor(width / 16)));
    const flakes: (Flake & { crystal: boolean; rot: number; vrot: number })[] = Array.from(
      { length: flakeCount },
      (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: idx % 5 === 0 ? 3.2 + Math.random() * 2.6 : 1.3 + Math.random() * 2.4,
        vy: 0.4 + Math.random() * 1.05,
        vx: -0.22 + Math.random() * 0.44,
        alpha: 0.38 + Math.random() * 0.52,
        phase: Math.random() * Math.PI * 2,
        sway: 0.25 + Math.random() * 0.65,
        crystal: idx % 5 === 0,
        rot: Math.random() * Math.PI * 2,
        vrot: (-0.012 + Math.random() * 0.024),
      }),
    );

    const drawCrystal = (x: number, y: number, r: number, rot: number, alpha: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.strokeStyle = `rgba(224, 242, 254, ${Math.min(0.92, alpha + 0.15)})`;
      ctx.lineWidth = 0.9;
      ctx.lineCap = 'round';
      for (let a = 0; a < 3; a++) {
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.lineTo(r, 0);
        ctx.stroke();
        ctx.rotate(Math.PI / 3);
      }
      ctx.restore();
    };

    let tick = 0;
    const draw = () => {
      tick += 0.012;
      ctx.clearRect(0, 0, width, height);

      for (const f of flakes) {
        f.y += f.vy;
        f.x += f.vx + Math.sin(tick + f.phase) * f.sway;
        f.rot += f.vrot;

        if (f.y > height + 10) {
          f.y = -10;
          f.x = Math.random() * width;
        }
        if (f.x > width + 10) f.x = -10;
        if (f.x < -10) f.x = width + 10;

        if (f.crystal) {
          drawCrystal(f.x, f.y, f.r, f.rot, f.alpha);
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r + 0.9, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(125, 211, 252, ${f.alpha * 0.38})`;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(240, 249, 255, ${Math.min(0.95, f.alpha + 0.22)})`;
          ctx.fill();
        }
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
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-40"
      />
      {/* Subtle Arctic frost vignette along viewport edges */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-30"
        style={{
          boxShadow:
            'inset 0 24px 48px -20px rgba(125, 211, 252, 0.22), inset 0 -28px 54px -22px rgba(186, 230, 253, 0.24)',
        }}
      />
    </>
  );
};

export default FestiveSnowOverlay;
