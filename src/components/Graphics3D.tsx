'use client';

import React, { useEffect, useRef } from 'react';
import { CueSkin, GameMode } from '@/types/billiards';

export type Badge3DTheme =
  | 'gold'
  | 'sapphire'
  | 'emerald'
  | 'amethyst'
  | 'amber'
  | 'crimson'
  | 'platinum'
  | 'locked';

const BADGE_THEMES: Record<
  Badge3DTheme,
  {
    rimOuter: string;
    rimInner: string;
    domeCenter: string;
    domeEdge: string;
    glow: string;
  }
> = {
  gold: {
    rimOuter: 'from-[#fff3b0] via-[#d97706] to-[#78350f]',
    rimInner: 'border-[#fde68a]/70',
    domeCenter: 'radial-gradient(circle at 35% 28%, #fbbf24 0%, #92400e 65%, #3b1704 100%)',
    domeEdge: 'shadow-[0_6px_18px_rgba(245,158,11,0.4),inset_0_-4px_8px_rgba(0,0,0,0.6)]',
    glow: 'rgba(251, 191, 36, 0.35)',
  },
  sapphire: {
    rimOuter: 'from-[#e0f2fe] via-[#0284c7] to-[#0c4a6e]',
    rimInner: 'border-[#7dd3fc]/70',
    domeCenter: 'radial-gradient(circle at 35% 28%, #38bdf8 0%, #0369a1 62%, #082f49 100%)',
    domeEdge: 'shadow-[0_6px_18px_rgba(14,165,233,0.4),inset_0_-4px_8px_rgba(0,0,0,0.6)]',
    glow: 'rgba(56, 189, 248, 0.35)',
  },
  emerald: {
    rimOuter: 'from-[#d1fae5] via-[#059669] to-[#064e3b]',
    rimInner: 'border-[#6ee7b7]/70',
    domeCenter: 'radial-gradient(circle at 35% 28%, #34d399 0%, #047857 62%, #022c22 100%)',
    domeEdge: 'shadow-[0_6px_18px_rgba(16,185,129,0.4),inset_0_-4px_8px_rgba(0,0,0,0.6)]',
    glow: 'rgba(52, 211, 153, 0.35)',
  },
  amethyst: {
    rimOuter: 'from-[#f3e8ff] via-[#9333ea] to-[#3b0764]',
    rimInner: 'border-[#d8b4fe]/70',
    domeCenter: 'radial-gradient(circle at 35% 28%, #c084fc 0%, #6b21a8 62%, #2e1065 100%)',
    domeEdge: 'shadow-[0_6px_18px_rgba(168,85,247,0.4),inset_0_-4px_8px_rgba(0,0,0,0.6)]',
    glow: 'rgba(192, 132, 252, 0.35)',
  },
  amber: {
    rimOuter: 'from-[#ffedd5] via-[#ea580c] to-[#7c2d12]',
    rimInner: 'border-[#fdba74]/70',
    domeCenter: 'radial-gradient(circle at 35% 28%, #fb923c 0%, #c2410c 62%, #431407 100%)',
    domeEdge: 'shadow-[0_6px_18px_rgba(249,115,22,0.4),inset_0_-4px_8px_rgba(0,0,0,0.6)]',
    glow: 'rgba(251, 146, 60, 0.35)',
  },
  crimson: {
    rimOuter: 'from-[#ffe4e6] via-[#e11d48] to-[#4c0519]',
    rimInner: 'border-[#fda4af]/70',
    domeCenter: 'radial-gradient(circle at 35% 28%, #fb7185 0%, #be123c 62%, #4c0519 100%)',
    domeEdge: 'shadow-[0_6px_18px_rgba(244,63,94,0.4),inset_0_-4px_8px_rgba(0,0,0,0.6)]',
    glow: 'rgba(251, 113, 133, 0.35)',
  },
  platinum: {
    rimOuter: 'from-[#ffffff] via-[#94a3b8] to-[#1e293b]',
    rimInner: 'border-white/70',
    domeCenter: 'radial-gradient(circle at 35% 28%, #cbd5e1 0%, #475569 62%, #0f172a 100%)',
    domeEdge: 'shadow-[0_6px_16px_rgba(148,163,184,0.3),inset_0_-4px_8px_rgba(0,0,0,0.6)]',
    glow: 'rgba(203, 213, 225, 0.25)',
  },
  locked: {
    rimOuter: 'from-slate-600 via-slate-800 to-slate-950',
    rimInner: 'border-slate-500/30',
    domeCenter: 'radial-gradient(circle at 35% 28%, #334155 0%, #1e293b 65%, #090d16 100%)',
    domeEdge: 'shadow-[inset_0_-3px_6px_rgba(0,0,0,0.7)]',
    glow: 'transparent',
  },
};

interface Badge3DProps {
  children: React.ReactNode;
  theme?: Badge3DTheme;
  size?: 'sm' | 'md' | 'lg';
  shape?: 'rounded' | 'circle' | 'shield';
  className?: string;
}

/**
 * Volumetric 3D Metallic Medallion / Icon Crest with beveled gold/gem rim & curved glass dome highlight
 */
export function Badge3D({
  children,
  theme = 'gold',
  size = 'md',
  shape = 'rounded',
  className = '',
}: Badge3DProps) {
  const t = BADGE_THEMES[theme];
  const dim =
    size === 'sm'
      ? 'w-9 h-9 text-sm'
      : size === 'lg'
      ? 'w-12 h-12 text-xl'
      : 'w-11 h-11 text-lg';
  const radius =
    shape === 'circle'
      ? 'rounded-full'
      : shape === 'shield'
      ? 'rounded-t-2xl rounded-b-[20px]'
      : 'rounded-2xl';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 p-[2px] bg-gradient-to-b ${t.rimOuter} ${dim} ${radius} ${t.domeEdge} select-none leading-none ${className}`}
    >
      <div
        style={{ background: t.domeCenter }}
        className={`relative w-full h-full ${radius} border ${t.rimInner} flex items-center justify-center overflow-hidden leading-none`}
      >
        {/* Top curved 3D glass dome specular glint */}
        <div
          className="pointer-events-none absolute -top-1/3 inset-x-1 h-2/3 rounded-full bg-gradient-to-b from-white/50 via-white/10 to-transparent"
        />
        {/* Inner content with subtle 3D drop shadow & optical centering */}
        <div className="relative z-10 drop-shadow-[0_2px_3px_rgba(0,0,0,0.75)] flex items-center justify-center leading-none">
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Proportional 2:1 Miniature 3D Billiard Table Swatch (4 beveled wood rails, 6 pockets, head-string & illuminated baize)
 */
export function ClothTableSwatch3D({
  primaryColor,
  secondaryColor,
  mode,
}: {
  primaryColor: string;
  secondaryColor: string;
  mode: GameMode;
}) {
  return (
    <div
      style={{
        background:
          mode === 'pool'
            ? 'linear-gradient(145deg, #475569 0%, #1e293b 50%, #0f172a 100%)'
            : 'linear-gradient(145deg, #7c2d12 0%, #451a03 55%, #270e02 100%)',
      }}
      className="relative w-[76px] h-[42px] rounded-xl p-[4.5px] border border-amber-200/30 shrink-0 shadow-[0_6px_14px_rgba(0,0,0,0.65)] flex items-center justify-center"
    >
      {/* 6 Proportional Miniature Pockets */}
      <span className="absolute top-[2px] left-[2px] w-2 h-2 rounded-full bg-slate-950 ring-1 ring-amber-300/45 z-10" />
      <span className="absolute top-[1.5px] left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-slate-950 ring-1 ring-amber-300/40 z-10" />
      <span className="absolute top-[2px] right-[2px] w-2 h-2 rounded-full bg-slate-950 ring-1 ring-amber-300/45 z-10" />
      <span className="absolute bottom-[2px] left-[2px] w-2 h-2 rounded-full bg-slate-950 ring-1 ring-amber-300/45 z-10" />
      <span className="absolute bottom-[1.5px] left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-slate-950 ring-1 ring-amber-300/40 z-10" />
      <span className="absolute bottom-[2px] right-[2px] w-2 h-2 rounded-full bg-slate-950 ring-1 ring-amber-300/45 z-10" />

      {/* Baize Playfield */}
      <div
        style={{
          background: `radial-gradient(circle at 50% 50%, ${primaryColor} 0%, ${secondaryColor} 100%)`,
        }}
        className="relative w-full h-full rounded-[6px] shadow-[inset_0_2px_5px_rgba(0,0,0,0.65)] border border-white/15 overflow-hidden"
      >
        {/* Head string line & foot spot */}
        <span className="absolute inset-y-0 left-[26%] w-[1px] bg-white/25" />
        <span className="absolute top-1/2 left-[74%] -translate-y-1/2 w-1 h-1 rounded-full bg-white/45" />
      </div>
    </div>
  );
}

/**
 * 3D Glossy Mini Billiard Sphere for HUD scoreboards & ball racks
 */
export function MiniBall3D({
  id,
  mode,
  color,
  pocketed = false,
  sizePx = 16,
}: {
  id?: number;
  mode: GameMode;
  color?: string;
  pocketed?: boolean;
  sizePx?: number;
}) {
  if (mode === 'russian') {
    if (!pocketed) {
      return (
        <span
          style={{ width: sizePx, height: sizePx }}
          className="inline-block rounded-full bg-black/55 border border-white/15 shadow-inner"
        />
      );
    }
    return (
      <span
        style={{
          width: sizePx,
          height: sizePx,
          background:
            'radial-gradient(circle at 32% 28%, #ffffff 0%, #f5efe0 42%, #cbbd9d 80%, #7d7056 100%)',
        }}
        className="relative inline-flex items-center justify-center rounded-full shadow-[0_2px_5px_rgba(0,0,0,0.7),inset_0_-2px_3px_rgba(0,0,0,0.35)] border border-amber-200/40"
      >
        <span className="pointer-events-none absolute top-[14%] left-[22%] w-[32%] h-[22%] rounded-full bg-white/85 blur-[0.3px]" />
      </span>
    );
  }

  const isStripe = (id ?? 0) >= 9;
  const baseCol = color ?? '#f8fafc';

  return (
    <span
      style={{
        width: sizePx,
        height: sizePx,
        background: isStripe
          ? 'radial-gradient(circle at 32% 28%, #ffffff 0%, #e2e8f0 70%, #94a3b8 100%)'
          : `radial-gradient(circle at 32% 28%, #ffffff 0%, ${baseCol} 32%, ${baseCol} 70%, #090d16 100%)`,
      }}
      className="relative inline-flex items-center justify-center rounded-full overflow-hidden shadow-[0_2px_5px_rgba(0,0,0,0.75)]"
    >
      {isStripe && (
        <span
          style={{ backgroundColor: baseCol }}
          className="absolute inset-x-0 h-[56%] opacity-95"
        />
      )}
      <span className="relative z-10 w-[62%] h-[62%] rounded-full bg-white/95 flex items-center justify-center text-[7px] font-black text-slate-950 leading-none shadow-inner">
        {id}
      </span>
      <span className="pointer-events-none absolute top-[10%] left-[20%] w-[36%] h-[22%] rounded-full bg-white/75 z-20" />
    </span>
  );
}

/**
 * High-DPI 3D Cylindrical Cue Stick Renderer for the Arsenal ("Кии и сукно") Showcase
 * Renders realistic 3D rounded wood/carbon cylinder, Russian crown splices ("коронные запилы"),
 * mother-of-pearl diamond inlays, leather Kamui tip with chalk, metallic joint collar, and velvet shadow!
 */
export function Cue3DPreviewCanvas({
  cue,
  mode,
}: {
  cue: CueSkin;
  mode: GameMode;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = 360;
    const h = 52;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Rich dark velvet backdrop with subtle radial spotlight
    const bgGrad = ctx.createRadialGradient(w * 0.45, h * 0.5, 8, w * 0.5, h * 0.5, w * 0.6);
    if (mode === 'pool') {
      bgGrad.addColorStop(0, '#0f294a');
      bgGrad.addColorStop(1, '#050b14');
    } else {
      bgGrad.addColorStop(0, '#123321');
      bgGrad.addColorStop(1, '#060f0a');
    }
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 14);
    ctx.fill();

    const startX = 18;
    const endX = w - 18;
    const cueLen = endX - startX;
    const cy = h * 0.5;
    const tipHalf = 3.2;
    const buttHalf = 7.4;

    // 1. Soft 3D cast shadow on velvet beneath cue cylinder
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.beginPath();
    ctx.moveTo(startX, cy - tipHalf);
    ctx.lineTo(endX, cy - buttHalf);
    ctx.lineTo(endX, cy + buttHalf);
    ctx.lineTo(startX, cy + tipHalf);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Clip to tapered 3D cue silhouette (with domed leather tip & rounded rubber bumper)
    ctx.save();
    ctx.beginPath();
    ctx.arc(startX + 2, cy, tipHalf, Math.PI * 0.5, Math.PI * 1.5);
    ctx.lineTo(endX - 4, cy - buttHalf);
    ctx.arc(endX - 4, cy, buttHalf, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.lineTo(startX + 2, cy + tipHalf);
    ctx.closePath();
    ctx.clip();

    // Base shaft & butt longitudinal wood/carbon gradient
    const baseGrad = ctx.createLinearGradient(startX, 0, endX, 0);
    baseGrad.addColorStop(0, cue.shaftStops[0]);
    baseGrad.addColorStop(0.45, cue.shaftStops[1]);
    baseGrad.addColorStop(0.49, cue.shaftStops[2]);
    baseGrad.addColorStop(1, cue.shaftStops[3]);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(startX - 5, 0, cueLen + 10, h);

    // Mode-specific authentic luxury details:
    const jointX = startX + cueLen * 0.46;
    if (mode === 'russian') {
      // Authentic Russian Pyramid V-shaped Crown Splices ("Коронные запилы")
      const spliceColors = [cue.shaftStops[3], cue.ringColor, cue.shaftStops[0]];
      for (let i = 0; i < 4; i++) {
        const sx = jointX + 8 + i * 32;
        const tipX = sx - 26;
        ctx.fillStyle = spliceColors[i % spliceColors.length];
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.moveTo(sx + 28, cy - buttHalf - 2);
        ctx.lineTo(tipX, cy - 1.2);
        ctx.lineTo(sx + 28, cy - 0.3);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(sx + 28, cy + buttHalf + 2);
        ctx.lineTo(tipX, cy + 1.2);
        ctx.lineTo(sx + 28, cy + 0.3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      // American Pool luxury wrap texture + mother-of-pearl diamond inlays on butt
      const wrapStart = startX + cueLen * 0.62;
      const wrapEnd = startX + cueLen * 0.84;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.fillRect(wrapStart, 0, wrapEnd - wrapStart, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      for (let wx = wrapStart; wx < wrapEnd; wx += 3.5) {
        ctx.beginPath();
        ctx.moveTo(wx, 0);
        ctx.lineTo(wx, h);
        ctx.stroke();
      }

      // Mother-of-pearl / gold diamond inlays in forearm & butt sleeve
      for (const dx of [jointX + 22, jointX + 42, wrapEnd + 16]) {
        ctx.fillStyle = cue.ringColor;
        ctx.beginPath();
        ctx.moveTo(dx - 6, cy);
        ctx.lineTo(dx, cy - 2.7);
        ctx.lineTo(dx + 6, cy);
        ctx.lineTo(dx, cy + 2.7);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Domed Leather Tip + Chalk Crown (left end)
    ctx.fillStyle = cue.tipColor;
    ctx.fillRect(startX - 2, 0, 6.5, h);
    ctx.fillStyle = '#3b2314'; // stacked leather layer
    ctx.fillRect(startX + 4.5, 0, 2.2, h);

    // Polished Ferrule
    ctx.fillStyle = cue.ferruleColor;
    ctx.fillRect(startX + 6.7, 0, 8.5, h);

    // Engraved Metallic Joint Collar + Twin Trim Rings
    ctx.fillStyle = '#111827';
    ctx.fillRect(jointX - 4, 0, 11, h);
    ctx.fillStyle = cue.ringColor;
    ctx.fillRect(jointX - 2, 0, 7, h);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(jointX + 0.5, 0, 1.8, h);

    // Butt Cap + Rubber Bumper (right end)
    ctx.fillStyle = cue.ringColor;
    ctx.fillRect(endX - 11, 0, 3.5, h);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(endX - 7.5, 0, 10, h);

    // 2. Crucial 3D Cylindrical Shading Overlay (top rim light, glossy specular ribbon, dark bottom curvature!)
    const cylGrad = ctx.createLinearGradient(0, cy - buttHalf, 0, cy + buttHalf);
    cylGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0.55)');
    cylGrad.addColorStop(0.18, 'rgba(255, 255, 255, 0.12)');
    cylGrad.addColorStop(0.32, 'rgba(255, 255, 255, 0.52)');
    cylGrad.addColorStop(0.44, 'rgba(255, 255, 255, 0.08)');
    cylGrad.addColorStop(0.75, 'rgba(0, 0, 0, 0.28)');
    cylGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.72)');
    ctx.fillStyle = cylGrad;
    ctx.fillRect(startX - 5, cy - buttHalf - 2, cueLen + 10, buttHalf * 2 + 4);

    ctx.restore();

    // Subtle glass border around velvet display box
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(0.5, 0.5, w - 1, h - 1, 14);
    ctx.stroke();

    ctx.restore();
  }, [cue, mode]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-[52px] rounded-[14px] block shadow-inner"
    />
  );
}
