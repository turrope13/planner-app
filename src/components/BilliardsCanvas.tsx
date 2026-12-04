'use client';

import React, { useEffect, useRef } from 'react';
import {
  Ball,
  ChalkParticle,
  CueSkin,
  FloatingCallout,
  GlobalSettings,
  ImpactShockwave,
  MatchState,
  PocketDropAnim,
  Spin,
  TableConfig,
  Vector2,
} from '@/types/billiards';
import {
  computeAimPrediction,
  isValidBallPlacement,
} from '@/lib/physics';
import { getPoolBallGroup, hasClearedPoolGroup } from '@/lib/rules';
import { soundEngine } from '@/lib/sound';

interface BilliardsCanvasProps {
  ballsRef: React.MutableRefObject<Ball[]>;
  dropAnimsRef: React.MutableRefObject<PocketDropAnim[]>;
  calloutsRef: React.MutableRefObject<FloatingCallout[]>;
  particlesRef: React.MutableRefObject<ChalkParticle[]>;
  shockwavesRef?: React.MutableRefObject<ImpactShockwave[]>;
  cameraShakeRef?: React.MutableRefObject<number>;
  clutchFocus?: { active: boolean; x: number; y: number } | null;
  table: TableConfig;
  cueSkin: CueSkin;
  matchState: MatchState;
  aimAngle: number;
  onAimAngleChange: (angle: number) => void;
  pullPower: number; // 0..1 current slider pull preview
  spin: Spin;
  settings: GlobalSettings;
  isRotated90: boolean;
  isReplaying?: boolean;
  onSelectCueBall: (ballId: number) => void;
  onSelectCalledPocket: (pocketId: number) => void;
  onConfirmBallInHand: (pos: Vector2) => void;
  renderTrigger: number;
}

export default function BilliardsCanvas({
  ballsRef,
  dropAnimsRef,
  calloutsRef,
  particlesRef,
  shockwavesRef,
  cameraShakeRef,
  clutchFocus = null,
  table,
  cueSkin,
  matchState,
  aimAngle,
  onAimAngleChange,
  pullPower,
  spin,
  settings,
  isRotated90,
  isReplaying = false,
  onSelectCueBall,
  onSelectCalledPocket,
  onConfirmBallInHand,
}: BilliardsCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const camStateRef = useRef<{ zoom: number; fx: number; fy: number }>({
    zoom: 1,
    fx: 0,
    fy: 0,
  });
  const dustMotesRef = useRef<
    Array<{ x: number; y: number; vx: number; vy: number; r: number; phase: number }>
  >(
    Array.from({ length: 24 }, (_, idx) => ({
      x: ((idx * 137.5) % 100) / 100,
      y: ((idx * 73.1) % 100) / 100,
      vx: (((idx % 5) - 2) * 0.00012) || 0.00008,
      vy: -0.00009 - (idx % 3) * 0.00005,
      r: 1.1 + (idx % 4) * 0.65,
      phase: idx * 0.8,
    }))
  );
  const texturesRef = useRef<{
    mahogany: HTMLImageElement | null;
    ebony: HTMLImageElement | null;
    clothWeave: HTMLImageElement | null;
  }>({
    mahogany: null,
    ebony: null,
    clothWeave: null,
  });

  // Preload seamless 3D material textures once
  useEffect(() => {
    const loadImg = (
      src: string,
      key: 'mahogany' | 'ebony' | 'clothWeave'
    ) => {
      const img = new Image();
      img.src = src;
      img.onload = () => {
        texturesRef.current[key] = img;
      };
    };
    loadImg('/assets/wood-mahogany-grain.jpg', 'mahogany');
    loadImg('/assets/wood-ebony-carbon.jpg', 'ebony');
    loadImg('/assets/cloth-weave-texture.jpg', 'clothWeave');
  }, []);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    mode: 'aim' | 'bih';
    lastAngleToPointer: number;
    startTablePos: Vector2;
    movedSignificantly: boolean;
  } | null>(null);

  // Convert client (screen) coordinates into virtual table playfield coordinates (0..playWidth, 0..playHeight)
  const clientToTableCoords = (clientX: number, clientY: number): Vector2 | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const totalW = table.playWidth + table.railWidth * 2;
    const totalH = table.playHeight + table.railWidth * 2;

    let normX = 0;
    let normY = 0;

    if (!isRotated90) {
      normX = (clientX - rect.left) / (rect.width || 1);
      normY = (clientY - rect.top) / (rect.height || 1);
    } else {
      // When parent container is rotated +90deg clockwise:
      // Screen X maps from right-to-left -> local Y, Screen Y maps top-to-bottom -> local X
      normX = (clientY - rect.top) / (rect.height || 1);
      normY = 1 - (clientX - rect.left) / (rect.width || 1);
    }

    return {
      x: normX * totalW - table.railWidth,
      y: normY * totalH - table.railWidth,
    };
  };

  // Continuous 60fps Canvas Render Loop
  useEffect(() => {
    let rafId = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = settings.highQualityGraphics
          ? Math.min(window.devicePixelRatio || 1, 2)
          : 1;
        const totalW = table.playWidth + table.railWidth * 2;
        const totalH = table.playHeight + table.railWidth * 2;

        const targetW = Math.round(totalW * dpr);
        const targetH = Math.round(totalH * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          drawScene(ctx, totalW, totalH);
          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(render);
    };

    const drawScene = (
      ctx: CanvasRenderingContext2D,
      totalW: number,
      totalH: number
    ) => {
      const rw = table.railWidth;
      const pw = table.playWidth;
      const ph = table.playHeight;
      const balls = ballsRef.current;
      const hq = settings.highQualityGraphics;

      ctx.clearRect(0, 0, totalW, totalH);

      // Smooth Cinematic Camera Zoom (Clutch Shot Bullet-Time) + Damped Impact Micro-Shake
      ctx.save();
      if (hq) {
        const cam = camStateRef.current;
        const targetZoom = clutchFocus?.active ? 1.15 : 1.0;
        const targetFx = clutchFocus?.active
          ? rw + clutchFocus.x
          : totalW * 0.5;
        const targetFy = clutchFocus?.active
          ? rw + clutchFocus.y
          : totalH * 0.5;

        cam.zoom += (targetZoom - cam.zoom) * 0.09;
        if (cam.fx === 0 && cam.fy === 0) {
          cam.fx = totalW * 0.5;
          cam.fy = totalH * 0.5;
        } else {
          cam.fx += (targetFx - cam.fx) * 0.09;
          cam.fy += (targetFy - cam.fy) * 0.09;
        }

        let shakeX = 0;
        let shakeY = 0;
        if (cameraShakeRef && cameraShakeRef.current > 0.08) {
          const mag = cameraShakeRef.current;
          shakeX = (Math.random() - 0.5) * mag * 2;
          shakeY = (Math.random() - 0.5) * mag * 2;
          cameraShakeRef.current *= 0.84;
          if (cameraShakeRef.current < 0.08) cameraShakeRef.current = 0;
        }

        if (Math.abs(cam.zoom - 1) > 0.002 || shakeX !== 0 || shakeY !== 0) {
          ctx.translate(totalW * 0.5 + shakeX, totalH * 0.5 + shakeY);
          ctx.scale(cam.zoom, cam.zoom);
          ctx.translate(-cam.fx, -cam.fy);
        }
      }

      // 1. Sculpted 3D Hardwood Cabinet Frame with Real Wood Grain & Piano Lacquer Sheen
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(0, 0, totalW, totalH, 28);
      ctx.clip();

      const frameGrad = ctx.createLinearGradient(0, 0, totalW, totalH);
      frameGrad.addColorStop(0, table.railColorSecondary);
      frameGrad.addColorStop(0.32, table.railColorPrimary);
      frameGrad.addColorStop(0.68, table.railColorPrimary);
      frameGrad.addColorStop(1, table.railColorSecondary);
      ctx.fillStyle = frameGrad;
      ctx.fillRect(0, 0, totalW, totalH);

      // Blend real seamless wood grain texture (Mahogany for Russian, Ebony-Carbon for Pool)
      const woodImg =
        table.mode === 'russian'
          ? texturesRef.current.mahogany
          : texturesRef.current.ebony;
      if (hq && woodImg && woodImg.complete && woodImg.naturalWidth > 0) {
        ctx.save();
        ctx.globalAlpha = table.mode === 'russian' ? 0.34 : 0.28;
        ctx.globalCompositeOperation = 'soft-light';
        const pat = ctx.createPattern(woodImg, 'repeat');
        if (pat) {
          ctx.fillStyle = pat;
          ctx.fillRect(0, 0, totalW, totalH);
        }
        ctx.restore();
      }

      // 3D Rounded Wood Rail Bevel Lighting (top/left specular sheen + bottom/right deep bevel)
      if (hq) {
        const topRailSheen = ctx.createLinearGradient(0, 0, 0, rw);
        topRailSheen.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
        topRailSheen.addColorStop(0.28, 'rgba(255, 255, 255, 0.09)');
        topRailSheen.addColorStop(0.82, 'rgba(0, 0, 0, 0.22)');
        topRailSheen.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
        ctx.fillStyle = topRailSheen;
        ctx.fillRect(0, 0, totalW, rw);

        const botRailSheen = ctx.createLinearGradient(0, totalH - rw, 0, totalH);
        botRailSheen.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
        botRailSheen.addColorStop(0.4, 'rgba(0, 0, 0, 0.06)');
        botRailSheen.addColorStop(1, 'rgba(0, 0, 0, 0.62)');
        ctx.fillStyle = botRailSheen;
        ctx.fillRect(0, totalH - rw, totalW, rw);
      }

      // 3D Cast Metal & Tooled Leather Pocket Castings (Brushed Chrome for Pool, Antique Brass for Russian)
      for (const p of table.pockets) {
        const px = rw + p.x;
        const py = rw + p.y;
        const castR = p.visualRadius + 13;

        // Outer recessed wood socket shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
        ctx.beginPath();
        ctx.arc(px, py, castR + 2, 0, Math.PI * 2);
        ctx.fill();

        // Multi-stop 3D brushed metallic casting
        const metalGrad = ctx.createLinearGradient(
          px - castR,
          py - castR,
          px + castR,
          py + castR
        );
        if (table.mode === 'russian') {
          metalGrad.addColorStop(0, '#fef08a');
          metalGrad.addColorStop(0.35, '#d4af37');
          metalGrad.addColorStop(0.7, '#92400e');
          metalGrad.addColorStop(1, '#451a03');
        } else {
          metalGrad.addColorStop(0, '#f8fafc');
          metalGrad.addColorStop(0.35, '#94a3b8');
          metalGrad.addColorStop(0.7, '#475569');
          metalGrad.addColorStop(1, '#0f172a');
        }
        ctx.fillStyle = metalGrad;
        ctx.beginPath();
        ctx.arc(px, py, castR, 0, Math.PI * 2);
        ctx.fill();

        // Stitched dark leather inner pocket collar
        ctx.fillStyle = table.mode === 'russian' ? '#29150c' : '#111827';
        ctx.beginPath();
        ctx.arc(px, py, p.visualRadius + 6, 0, Math.PI * 2);
        ctx.fill();

        // Decorative 3D metallic rivets on corner/side castings
        if (hq) {
          for (let a = 0; a < 4; a++) {
            const ang = (a * Math.PI) / 2 + Math.PI / 4;
            const rx = px + Math.cos(ang) * (castR - 3.6);
            const ry = py + Math.sin(ang) * (castR - 3.6);
            ctx.fillStyle = 'rgba(255,255,255,0.65)';
            ctx.beginPath();
            ctx.arc(rx, ry, 1.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Outer 3D Luxury Cabinet Bezel Trim
      ctx.strokeStyle =
        table.mode === 'russian'
          ? 'rgba(251, 191, 36, 0.5)'
          : 'rgba(226, 232, 240, 0.42)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(1.5, 1.5, totalW - 3, totalH - 3, 27);
      ctx.stroke();

      // Inner recessed golden/chrome inlay line along rail perimeter
      ctx.strokeStyle =
        table.mode === 'russian'
          ? 'rgba(212, 175, 55, 0.28)'
          : 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(7, 7, totalW - 14, totalH - 14, 22);
      ctx.stroke();
      ctx.restore();

      // 2. Baize Cloth Playfield with Real Simonis Wool Weave & Overhead Arena Chandelier Light
      ctx.save();
      ctx.translate(rw, rw);

      // Cloth radial gradient (overhead table lamp illumination!)
      const clothGrad = ctx.createRadialGradient(
        pw * 0.5,
        ph * 0.5,
        ph * 0.05,
        pw * 0.5,
        ph * 0.5,
        pw * 0.74
      );
      clothGrad.addColorStop(0, table.clothColorPrimary);
      clothGrad.addColorStop(0.65, table.clothColorPrimary);
      clothGrad.addColorStop(1, table.clothColorSecondary);

      ctx.fillStyle = clothGrad;
      ctx.fillRect(-14, -14, pw + 28, ph + 28);

      // Blend real woven baize textile texture
      const clothImg = texturesRef.current.clothWeave;
      if (hq && clothImg && clothImg.complete && clothImg.naturalWidth > 0) {
        ctx.save();
        ctx.globalAlpha = 0.13;
        ctx.globalCompositeOperation = 'overlay';
        const cPat = ctx.createPattern(clothImg, 'repeat');
        if (cPat) {
          ctx.fillStyle = cPat;
          ctx.fillRect(-14, -14, pw + 28, ph + 28);
        }
        ctx.restore();
      }

      // Soft warm Twin Overhead Billiard Chandelier Spotlights + Velvety Cinema Corner Vignette
      if (hq) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (const lxRatio of [0.3, 0.7]) {
          const lx = pw * lxRatio;
          const ly = ph * 0.5;
          const lampCone = ctx.createRadialGradient(lx, ly, 8, lx, ly, ph * 0.78);
          lampCone.addColorStop(
            0,
            table.mode === 'russian'
              ? 'rgba(254, 243, 199, 0.14)'
              : 'rgba(224, 242, 254, 0.13)'
          );
          lampCone.addColorStop(
            0.52,
            table.mode === 'russian'
              ? 'rgba(253, 230, 138, 0.05)'
              : 'rgba(186, 230, 253, 0.04)'
          );
          lampCone.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = lampCone;
          ctx.fillRect(-14, -14, pw + 28, ph + 28);
        }
        ctx.restore();

        // Subtle outer corner cinema vignette on cloth
        const clothVignette = ctx.createRadialGradient(
          pw * 0.5,
          ph * 0.5,
          ph * 0.35,
          pw * 0.5,
          ph * 0.5,
          pw * 0.68
        );
        clothVignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
        clothVignette.addColorStop(1, 'rgba(0, 0, 0, 0.32)');
        ctx.fillStyle = clothVignette;
        ctx.fillRect(0, 0, pw, ph);
      }

      // Subtle watermark crest in center of cloth
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(pw * 0.5, ph * 0.5, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 3D Cushion Cast Shadows onto Slate Playfield
      if (hq) {
        const topShad = ctx.createLinearGradient(0, 0, 0, 15);
        topShad.addColorStop(0, 'rgba(0, 0, 0, 0.48)');
        topShad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = topShad;
        ctx.fillRect(0, 0, pw, 15);

        const botShad = ctx.createLinearGradient(0, ph - 13, 0, ph);
        botShad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        botShad.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
        ctx.fillStyle = botShad;
        ctx.fillRect(0, ph - 13, pw, 13);

        const leftShad = ctx.createLinearGradient(0, 0, 14, 0);
        leftShad.addColorStop(0, 'rgba(0, 0, 0, 0.44)');
        leftShad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = leftShad;
        ctx.fillRect(0, 0, 14, ph);

        const rightShad = ctx.createLinearGradient(pw - 14, 0, pw, 0);
        rightShad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        rightShad.addColorStop(1, 'rgba(0, 0, 0, 0.44)');
        ctx.fillStyle = rightShad;
        ctx.fillRect(pw - 14, 0, 14, ph);
      }

      // 3D Sculpted Cushion Rubber Banks (beveled strips + crisp top nose highlight)
      for (const seg of table.cushions) {
        ctx.beginPath();
        const dx = seg.bx - seg.ax;
        const dy = seg.by - seg.ay;
        const isHoriz = Math.abs(dx) > Math.abs(dy);
        const depth = 13.5;
        if (isHoriz) {
          const sign = seg.ay === 0 ? -1 : 1;
          ctx.moveTo(seg.ax - 8, seg.ay + sign * depth);
          ctx.lineTo(seg.bx + 8, seg.by + sign * depth);
          ctx.lineTo(seg.bx, seg.by);
          ctx.lineTo(seg.ax, seg.ay);
        } else {
          const sign = seg.ax === 0 ? -1 : 1;
          ctx.moveTo(seg.ax + sign * depth, seg.ay - 8);
          ctx.lineTo(seg.bx + sign * depth, seg.by + 8);
          ctx.lineTo(seg.bx, seg.by);
          ctx.lineTo(seg.ax, seg.ay);
        }
        ctx.closePath();
        ctx.fillStyle = table.clothCushionColor;
        ctx.fill();

        // 3D Nose edge specular rim on cushion face
        if (hq) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(seg.ax, seg.ay);
          ctx.lineTo(seg.bx, seg.by);
          ctx.stroke();
        }
      }

      // 3D Beveled Mother-of-Pearl / Gold Diamond Sights on Wooden Rails
      const diamondOffset = rw * 0.52;
      for (let i = 1; i <= 7; i++) {
        if (i === 4) continue; // Center pocket
        const sx = (pw / 8) * i;
        drawDiamond3D(ctx, sx, -diamondOffset, 4.6, table.mode);
        drawDiamond3D(ctx, sx, ph + diamondOffset, 4.6, table.mode);
      }
      for (let j = 1; j <= 3; j++) {
        const sy = (ph / 4) * j;
        drawDiamond3D(ctx, -diamondOffset, sy, 4.6, table.mode);
        drawDiamond3D(ctx, pw + diamondOffset, sy, 4.6, table.mode);
      }

      // Head string ("Линия дома") & Foot spot markings
      ctx.strokeStyle = table.clothLineColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(table.headStringX, 0);
      ctx.lineTo(table.headStringX, ph);
      ctx.stroke();

      // D-zone / Kitchen subtle hint when Ball-in-Hand in kitchen
      if (
        matchState.phase === 'ball_in_hand' &&
        matchState.ballInHandKitchenOnly
      ) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fillRect(0, 0, table.headStringX, ph);
      }

      // Foot spot dot
      ctx.fillStyle = table.clothLineColor;
      ctx.beginPath();
      ctx.arc(table.footSpotX, ph / 2, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // 3. Pockets (Dark leather drop + Russian net pattern if Russian mode)
      const activePlayer = matchState.players[matchState.currentPlayer];
      const isShootingEight =
        table.mode === 'pool' &&
        !matchState.isOpenTable &&
        hasClearedPoolGroup(balls, activePlayer.group);

      for (const p of table.pockets) {
        // 3D Slate Cutout Lip Rim
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.visualRadius + 2, 0, Math.PI * 2);
        ctx.fill();

        // Deep 3D Abyssal Hole
        const pGrad = ctx.createRadialGradient(
          p.x + 2,
          p.y + 2,
          p.visualRadius * 0.1,
          p.x,
          p.y,
          p.visualRadius
        );
        pGrad.addColorStop(0, '#010309');
        pGrad.addColorStop(0.65, '#070d19');
        pGrad.addColorStop(0.9, '#131d2e');
        pGrad.addColorStop(1, '#263346');
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.visualRadius, 0, Math.PI * 2);
        ctx.fill();

        // Subtle 3D woven pocket net mesh inside pocket wall
        if (hq) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.visualRadius - 1, 0, Math.PI * 2);
          ctx.clip();
          ctx.strokeStyle =
            table.mode === 'russian'
              ? 'rgba(212, 175, 55, 0.24)'
              : 'rgba(148, 163, 184, 0.14)';
          ctx.lineWidth = 0.9;
          for (let k = -p.visualRadius; k <= p.visualRadius; k += 5.5) {
            ctx.beginPath();
            ctx.moveTo(p.x + k, p.y - p.visualRadius);
            ctx.lineTo(p.x + k + 7, p.y + p.visualRadius);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(p.x + k, p.y + p.visualRadius);
            ctx.lineTo(p.x + k + 7, p.y - p.visualRadius);
            ctx.stroke();
          }
          // Re-darken center bottom of pocket so net only shows along pocket walls
          const abyss = ctx.createRadialGradient(
            p.x,
            p.y,
            1,
            p.x,
            p.y,
            p.visualRadius * 0.78
          );
          abyss.addColorStop(0, 'rgba(1, 3, 9, 0.96)');
          abyss.addColorStop(1, 'rgba(1, 3, 9, 0)');
          ctx.fillStyle = abyss;
          ctx.fillRect(
            p.x - p.visualRadius,
            p.y - p.visualRadius,
            p.visualRadius * 2,
            p.visualRadius * 2
          );
          ctx.restore();
        }

        // Russian Pyramid classic braided golden cord rim!
        if (table.mode === 'russian') {
          ctx.strokeStyle = 'rgba(234, 179, 8, 0.45)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([3, 2.5]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.visualRadius - 1.8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // 8-Ball Called Pocket interactive highlight!
        if (
          isShootingEight &&
          (matchState.phase === 'aiming' ||
            matchState.phase === 'ball_in_hand' ||
            matchState.phase === 'ai_thinking')
        ) {
          const isSelected = matchState.calledPocket === p.id;
          ctx.save();
          ctx.strokeStyle = isSelected ? '#facc15' : 'rgba(255,255,255,0.45)';
          ctx.lineWidth = isSelected ? 3.5 : 1.8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.visualRadius + (isSelected ? 5 : 2), 0, Math.PI * 2);
          ctx.stroke();

          if (isSelected) {
            ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // 4. Ball-in-Hand draggable indicator
      if (matchState.phase === 'ball_in_hand') {
        const cue = balls.find((b) => b.id === matchState.cueBallId);
        if (cue && !cue.pocketed) {
          const valid = isValidBallPlacement(
            cue.x,
            cue.y,
            cue.id,
            balls,
            table,
            matchState.ballInHandKitchenOnly
          );
          ctx.save();
          ctx.strokeStyle = valid ? '#4ade80' : '#f87171';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(cue.x, cue.y, cue.radius + 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      // 5. Russian Pyramid selectable striker rings & active striker halo
      if (
        table.mode === 'russian' &&
        !matchState.isBreakShot &&
        matchState.phase === 'aiming' &&
        !activePlayer.isAI
      ) {
        for (const b of balls) {
          if (b.pocketed) continue;
          if (b.id === matchState.cueBallId) {
            ctx.save();
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius + 5.5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          } else {
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius + 3.5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }
      } else if (
        table.mode === 'russian' &&
        matchState.phase === 'ai_thinking'
      ) {
        const aiCue = balls.find(
          (b) => b.id === matchState.cueBallId && !b.pocketed
        );
        if (aiCue) {
          ctx.save();
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(aiCue.x, aiCue.y, aiCue.radius + 5.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 6. Dual-Layer 3D Ground Shadows (Soft directional arena shadow + tight AO contact shadow)
      if (hq) {
        for (const b of balls) {
          if (b.pocketed) continue;
          const r = b.radius;
          // Directional shadow cast outward from overhead center chandelier
          const ox = ((b.x - pw * 0.5) / pw) * 6.5 + 1.8;
          const oy = ((b.y - ph * 0.5) / ph) * 6.5 + 2.6;
          const dirShadow = ctx.createRadialGradient(
            b.x + ox,
            b.y + oy,
            r * 0.18,
            b.x + ox,
            b.y + oy,
            r * 1.28
          );
          dirShadow.addColorStop(0, 'rgba(0, 0, 0, 0.44)');
          dirShadow.addColorStop(0.65, 'rgba(0, 0, 0, 0.22)');
          dirShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = dirShadow;
          ctx.beginPath();
          ctx.arc(b.x + ox, b.y + oy, r * 1.28, 0, Math.PI * 2);
          ctx.fill();

          // Tight dark Ambient Occlusion (AO) contact shadow right beneath sphere base
          const aoShadow = ctx.createRadialGradient(
            b.x,
            b.y + 1,
            r * 0.1,
            b.x,
            b.y + 1,
            r * 0.88
          );
          aoShadow.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
          aoShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = aoShadow;
          ctx.beginPath();
          ctx.arc(b.x, b.y + 1, r * 0.88, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 7. Smooth Pocket-Drop Animations (balls spiraling gently into pocket!)
      const nowMs = performance.now();
      dropAnimsRef.current = dropAnimsRef.current.filter((anim) => {
        const elapsed = nowMs - anim.startedAt;
        if (elapsed >= 270) return false;
        const t = elapsed / 270;
        const curX = anim.fromX + (anim.pocketX - anim.fromX) * t;
        const curY = anim.fromY + (anim.pocketY - anim.fromY) * t;
        const scale = Math.max(0.15, 1 - t * 0.78);

        ctx.save();
        ctx.globalAlpha = 1 - t * 0.75;
        ctx.translate(curX, curY);
        ctx.scale(scale, scale);
        ctx.fillStyle = anim.color;
        ctx.beginPath();
        ctx.arc(0, 0, anim.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return true;
      });

      // 8a. Fast-ball luminous motion trails (HQ graphics)
      if (settings.highQualityGraphics) {
        for (const b of balls) {
          if (b.pocketed) continue;
          const speed = Math.hypot(b.vx, b.vy);
          if (speed > 4.2) {
            const tailLen = Math.min(48, speed * 2.2);
            const ux = b.vx / speed;
            const uy = b.vy / speed;
            const trailGrad = ctx.createLinearGradient(
              b.x,
              b.y,
              b.x - ux * tailLen,
              b.y - uy * tailLen
            );
            trailGrad.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
            trailGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.save();
            ctx.strokeStyle = trailGrad;
            ctx.lineWidth = b.radius * 1.45;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(b.x, b.y);
            ctx.lineTo(b.x - ux * tailLen, b.y - uy * tailLen);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // 8. Render all active Balls with 3D shading, stripes & numbers
      for (const b of balls) {
        if (b.pocketed) continue;
        drawBall(ctx, b, table.mode, settings.highQualityGraphics);
      }

      // 8a-2. Cinematic Impact Shockwaves & Pocket Lens Flares
      if (hq && shockwavesRef) {
        shockwavesRef.current = shockwavesRef.current.filter((sw) => {
          const elapsed = nowMs - sw.startedAt;
          if (elapsed >= sw.durationMs) return false;
          const t = elapsed / sw.durationMs;
          const easeOut = 1 - Math.pow(1 - t, 3);
          const curR = Math.max(2, sw.maxRadius * easeOut);
          const alpha = (1 - t) * (sw.isPocketFlare ? 0.85 : 0.65);

          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          if (sw.isPocketFlare) {
            // Radial cinema pocket bloom + horizontal anamorphic streak!
            const flareGrad = ctx.createRadialGradient(
              sw.x,
              sw.y,
              1,
              sw.x,
              sw.y,
              curR
            );
            flareGrad.addColorStop(0, '#ffffff');
            flareGrad.addColorStop(0.35, sw.color);
            flareGrad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.globalAlpha = alpha;
            ctx.fillStyle = flareGrad;
            ctx.beginPath();
            ctx.arc(sw.x, sw.y, curR, 0, Math.PI * 2);
            ctx.fill();

            // Subtle cinema anamorphic horizontal lens streak
            ctx.globalAlpha = alpha * 0.65;
            ctx.fillStyle = sw.color;
            ctx.beginPath();
            ctx.ellipse(sw.x, sw.y, curR * 1.65, 2.2 * (1 - t), 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Crisp expanding collision shockwave ring
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = sw.color;
            ctx.lineWidth = Math.max(0.8, 2.8 * (1 - t));
            ctx.beginPath();
            ctx.arc(sw.x, sw.y, curR, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
          return true;
        });
      }

      // 8b. Chalk Puff Particles
      particlesRef.current = particlesRef.current.filter((pt) => {
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vx *= 0.92;
        pt.vy *= 0.92;
        pt.alpha -= 0.032;
        if (pt.alpha <= 0.02) return false;
        ctx.save();
        ctx.globalAlpha = pt.alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return true;
      });

      // 8c. Floating Callouts ("СВОЯК! +1", "ДУПЛЕТ!", etc.)
      calloutsRef.current = calloutsRef.current.filter((co) => {
        const elapsed = nowMs - co.startedAt;
        if (elapsed >= 1350) return false;
        const t = elapsed / 1350;
        const riseY = co.y - t * 28;
        const alpha = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.font = '900 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.lineWidth = 3.5;
        ctx.strokeText(co.text, co.x, riseY);
        ctx.fillStyle = co.color;
        ctx.fillText(co.text, co.x, riseY);
        ctx.restore();
        return true;
      });

      // 8. Aiming Guideline & Animated Cue Stick
      const showAim =
        !isReplaying &&
        ((matchState.phase === 'aiming' && !activePlayer.isAI) ||
          matchState.phase === 'ai_thinking');

      if (showAim) {
        const prediction = computeAimPrediction(
          balls,
          table,
          matchState.cueBallId,
          aimAngle,
          spin
        );

        if (prediction) {
          // Guideline length scales down on Hard AI difficulty as specified in prompt!
          const isCompAI =
            matchState.subMode === 'ai' || matchState.subMode === 'tournament';
          const diffScale =
            isCompAI && matchState.aiDifficulty === 'hard'
              ? 0.42
              : isCompAI && matchState.aiDifficulty === 'medium'
              ? 0.75
              : 1.0;
          const extScale = settings.showExtendedGuideline ? 1.0 : 0.45;
          const targetRayLen = 195 * diffScale * extScale;
          const cueDeflectLen = 85 * diffScale * extScale;

          // Check if target hit in Pool would be a foul (warn player visually!)
          let isIllegalHitWarning = false;
          if (table.mode === 'pool' && prediction.hitBall) {
            const hitGroup = getPoolBallGroup(prediction.hitBall.id);
            if (matchState.isOpenTable && !matchState.isBreakShot && hitGroup === 'eight') {
              isIllegalHitWarning = true;
            } else if (!matchState.isOpenTable) {
              if (isShootingEight && hitGroup !== 'eight') {
                isIllegalHitWarning = true;
              } else if (
                !isShootingEight &&
                activePlayer.group &&
                hitGroup !== activePlayer.group
              ) {
                isIllegalHitWarning = true;
              }
            }
          }

          const linePrimaryColor = isIllegalHitWarning
            ? 'rgba(248, 113, 113, 0.92)'
            : 'rgba(255, 255, 255, 0.88)';
          const glowBeamColor = isIllegalHitWarning
            ? 'rgba(239, 68, 68, 0.32)'
            : table.mode === 'pool'
            ? 'rgba(56, 189, 248, 0.28)'
            : 'rgba(251, 191, 36, 0.26)';

          // Primary Cinematic Dual-Layer Laser Ray from striker to ghost ball
          ctx.save();
          if (hq) {
            ctx.strokeStyle = glowBeamColor;
            ctx.lineWidth = 5.5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(prediction.cueStart.x, prediction.cueStart.y);
            ctx.lineTo(prediction.ghostCenter.x, prediction.ghostCenter.y);
            ctx.stroke();
          }

          ctx.strokeStyle = linePrimaryColor;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([8, 5]);
          ctx.lineDashOffset = -((nowMs * 0.028) % 13);
          ctx.beginPath();
          ctx.moveTo(prediction.cueStart.x, prediction.cueStart.y);
          ctx.lineTo(prediction.ghostCenter.x, prediction.ghostCenter.y);
          ctx.stroke();
          ctx.setLineDash([]);

          // 3D Translucent Glass Ghost Sphere with Specular Glint
          const gr = table.ballRadius;
          if (hq) {
            const ghostFill = ctx.createRadialGradient(
              prediction.ghostCenter.x - gr * 0.3,
              prediction.ghostCenter.y - gr * 0.3,
              gr * 0.08,
              prediction.ghostCenter.x,
              prediction.ghostCenter.y,
              gr
            );
            ghostFill.addColorStop(
              0,
              isIllegalHitWarning
                ? 'rgba(254, 202, 202, 0.42)'
                : 'rgba(255, 255, 255, 0.38)'
            );
            ghostFill.addColorStop(
              0.7,
              isIllegalHitWarning
                ? 'rgba(239, 68, 68, 0.14)'
                : 'rgba(186, 230, 253, 0.1)'
            );
            ghostFill.addColorStop(
              1,
              isIllegalHitWarning
                ? 'rgba(239, 68, 68, 0.34)'
                : 'rgba(255, 255, 255, 0.26)'
            );
            ctx.fillStyle = ghostFill;
            ctx.beginPath();
            ctx.arc(
              prediction.ghostCenter.x,
              prediction.ghostCenter.y,
              gr,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }

          ctx.strokeStyle = isIllegalHitWarning
            ? '#f87171'
            : 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(
            prediction.ghostCenter.x,
            prediction.ghostCenter.y,
            gr,
            0,
            Math.PI * 2
          );
          ctx.stroke();

          // Target ball trajectory line (with soft golden bloom!)
          if (prediction.hitBall && prediction.targetDir && !isIllegalHitWarning) {
            const tx = prediction.hitBall.x + prediction.targetDir.x * targetRayLen;
            const ty = prediction.hitBall.y + prediction.targetDir.y * targetRayLen;
            if (hq) {
              ctx.strokeStyle = 'rgba(251, 191, 36, 0.3)';
              ctx.lineWidth = 5;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(prediction.hitBall.x, prediction.hitBall.y);
              ctx.lineTo(tx, ty);
              ctx.stroke();
            }
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 2.1;
            ctx.beginPath();
            ctx.moveTo(prediction.hitBall.x, prediction.hitBall.y);
            ctx.lineTo(tx, ty);
            ctx.stroke();
          }

          // Striker deflection / spin exit line
          if (prediction.cueDeflectDir) {
            ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(prediction.ghostCenter.x, prediction.ghostCenter.y);
            ctx.lineTo(
              prediction.ghostCenter.x + prediction.cueDeflectDir.x * cueDeflectLen,
              prediction.ghostCenter.y + prediction.cueDeflectDir.y * cueDeflectLen
            );
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.restore();

          // Draw 3D Cylindrical Cue Stick behind striker ball
          drawCueStick(
            ctx,
            prediction.cueStart,
            aimAngle,
            pullPower,
            table.ballRadius,
            cueSkin,
            table.mode,
            hq
          );

          // 2.8x Sniper Aim Magnifier Lens (PIP) when locked onto a target ball
          if (settings.showAimMagnifier && prediction.hitBall) {
            const lensR = 46;
            const zoom = 2.8;
            // Place lens on whichever upper side of playing area is farthest from target ball
            const lensX =
              prediction.hitBall.x < table.playWidth * 0.5
                ? table.playWidth - lensR - 12
                : lensR + 12;
            const lensY = lensR + 12;
            const focusX = (prediction.hitBall.x + prediction.ghostCenter.x) * 0.5;
            const focusY = (prediction.hitBall.y + prediction.ghostCenter.y) * 0.5;

            ctx.save();
            // Outer drop shadow for PIP lens
            ctx.shadowColor = 'rgba(0,0,0,0.65)';
            ctx.shadowBlur = 12;
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.arc(lensX, lensY, lensR + 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;

            // Clip inner magnified viewport
            ctx.save();
            ctx.beginPath();
            ctx.arc(lensX, lensY, lensR, 0, Math.PI * 2);
            ctx.clip();

            // Cloth background inside lens
            ctx.fillStyle = table.clothColorPrimary;
            ctx.fillRect(lensX - lensR, lensY - lensR, lensR * 2, lensR * 2);

            // Transform world coordinates around contact focus point
            ctx.translate(lensX, lensY);
            ctx.scale(zoom, zoom);
            ctx.translate(-focusX, -focusY);

            // Nearby balls in zoomed view
            for (const nb of balls) {
              if (nb.pocketed) continue;
              if (
                Math.hypot(nb.x - focusX, nb.y - focusY) <
                (lensR / zoom) + nb.radius * 2
              ) {
                drawBall(ctx, nb, table.mode, settings.highQualityGraphics);
              }
            }

            // Incoming trajectory ray
            ctx.strokeStyle = isIllegalHitWarning
              ? 'rgba(248, 113, 113, 0.9)'
              : 'rgba(255, 255, 255, 0.85)';
            ctx.lineWidth = 0.8;
            ctx.setLineDash([2.5, 2.5]);
            ctx.beginPath();
            ctx.moveTo(prediction.cueStart.x, prediction.cueStart.y);
            ctx.lineTo(prediction.ghostCenter.x, prediction.ghostCenter.y);
            ctx.stroke();
            ctx.setLineDash([]);

            // Ghost ball circle
            ctx.strokeStyle = isIllegalHitWarning
              ? '#f87171'
              : 'rgba(255, 255, 255, 0.92)';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.arc(
              prediction.ghostCenter.x,
              prediction.ghostCenter.y,
              table.ballRadius,
              0,
              Math.PI * 2
            );
            ctx.stroke();

            // Target exit ray
            if (prediction.targetDir && !isIllegalHitWarning) {
              ctx.strokeStyle = '#fbbf24';
              ctx.lineWidth = 1.05;
              ctx.beginPath();
              ctx.moveTo(prediction.hitBall.x, prediction.hitBall.y);
              ctx.lineTo(
                prediction.hitBall.x + prediction.targetDir.x * 45,
                prediction.hitBall.y + prediction.targetDir.y * 45
              );
              ctx.stroke();
            }

            // Deflection exit ray
            if (prediction.cueDeflectDir) {
              ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
              ctx.lineWidth = 0.8;
              ctx.setLineDash([2, 2]);
              ctx.beginPath();
              ctx.moveTo(prediction.ghostCenter.x, prediction.ghostCenter.y);
              ctx.lineTo(
                prediction.ghostCenter.x + prediction.cueDeflectDir.x * 35,
                prediction.ghostCenter.y + prediction.cueDeflectDir.y * 35
              );
              ctx.stroke();
              ctx.setLineDash([]);
            }
            ctx.restore();

            // Precision sniper reticle ticks + metallic bezel
            ctx.strokeStyle = isIllegalHitWarning
              ? 'rgba(248, 113, 113, 0.85)'
              : table.mode === 'pool'
              ? 'rgba(56, 189, 248, 0.85)'
              : 'rgba(52, 211, 153, 0.85)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(lensX, lensY, lensR, 0, Math.PI * 2);
            ctx.stroke();

            // Subtle scope crosshair ticks on bezel
            ctx.strokeStyle = 'rgba(255,255,255,0.45)';
            ctx.lineWidth = 1;
            for (const ang of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
              ctx.beginPath();
              ctx.moveTo(
                lensX + Math.cos(ang) * (lensR - 6),
                lensY + Math.sin(ang) * (lensR - 6)
              );
              ctx.lineTo(
                lensX + Math.cos(ang) * lensR,
                lensY + Math.sin(ang) * lensR
              );
              ctx.stroke();
            }

            // Small zoom pill label at bottom of lens
            ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
            ctx.beginPath();
            ctx.roundRect(lensX - 22, lensY + lensR - 11, 44, 14, 5);
            ctx.fill();
            ctx.fillStyle = '#e2e8f0';
            ctx.font = '700 8.5px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('2.8x ЗУМ', lensX, lensY + lensR - 3.5);
            ctx.restore();
          }
        }
      }

      // 9. Atmospheric Floating Dust Motes Shimmering in Overhead Lamp Beams
      if (hq) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (const dm of dustMotesRef.current) {
          dm.x = (dm.x + dm.vx + 1) % 1;
          dm.y = (dm.y + dm.vy + 1) % 1;
          const mx = dm.x * pw;
          const my = dm.y * ph;
          const dLamp1 = Math.hypot(mx - pw * 0.3, my - ph * 0.5);
          const dLamp2 = Math.hypot(mx - pw * 0.7, my - ph * 0.5);
          const minLampD = Math.min(dLamp1, dLamp2);
          if (minLampD < ph * 0.68) {
            const lampFalloff = 1 - minLampD / (ph * 0.68);
            const twinkle = 0.55 + 0.45 * Math.sin(nowMs * 0.002 + dm.phase);
            ctx.globalAlpha = lampFalloff * twinkle * 0.24;
            ctx.fillStyle = table.mode === 'russian' ? '#fef3c7' : '#e0f2fe';
            ctx.beginPath();
            ctx.arc(mx, my, dm.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // TV Broadcast Instant Replay Badge
      if (isReplaying) {
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.beginPath();
        ctx.roundRect(16, 14, 168, 30, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(32, 29, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 12px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('КИНО-ПОВТОР', 44, 29.5);
        ctx.restore();
      }

      ctx.restore(); // Restore playfield translate(rw, rw)
      ctx.restore(); // Restore cinematic camera zoom/shake
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [
    table,
    cueSkin,
    matchState,
    aimAngle,
    pullPower,
    spin,
    settings,
    ballsRef,
    dropAnimsRef,
    calloutsRef,
    particlesRef,
    shockwavesRef,
    cameraShakeRef,
    clutchFocus,
    isRotated90,
    isReplaying,
  ]);

  // Pointer Down handler
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const activePlayer = matchState.players[matchState.currentPlayer];
    if (activePlayer.isAI) return;
    if (matchState.phase !== 'aiming' && matchState.phase !== 'ball_in_hand') {
      return;
    }

    const pos = clientToTableCoords(e.clientX, e.clientY);
    if (!pos) return;

    e.currentTarget.setPointerCapture(e.pointerId);

    // Ball-in-hand placement drag
    if (matchState.phase === 'ball_in_hand') {
      const cue = ballsRef.current.find((b) => b.id === matchState.cueBallId);
      if (cue) {
        if (
          isValidBallPlacement(
            pos.x,
            pos.y,
            cue.id,
            ballsRef.current,
            table,
            matchState.ballInHandKitchenOnly
          )
        ) {
          cue.x = pos.x;
          cue.y = pos.y;
        }
      }
      dragStateRef.current = {
        active: true,
        pointerId: e.pointerId,
        mode: 'bih',
        lastAngleToPointer: 0,
        startTablePos: pos,
        movedSignificantly: false,
      };
      return;
    }

    // Check if tapping a pocket in Pool when shooting at 8-ball to call pocket!
    if (
      table.mode === 'pool' &&
      !matchState.isOpenTable &&
      hasClearedPoolGroup(ballsRef.current, activePlayer.group)
    ) {
      for (const p of table.pockets) {
        if (Math.hypot(pos.x - p.x, pos.y - p.y) < p.visualRadius + 18) {
          onSelectCalledPocket(p.id);
          soundEngine.playFineWheelTick();
          return;
        }
      }
    }

    // Start aiming rotation drag (also tracks tap for selecting Russian striker ball!)
    const cue = ballsRef.current.find(
      (b) => b.id === matchState.cueBallId && !b.pocketed
    );
    const angleToPointer = cue
      ? Math.atan2(pos.y - cue.y, pos.x - cue.x)
      : aimAngle;

    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      mode: 'aim',
      lastAngleToPointer: angleToPointer,
      startTablePos: pos,
      movedSignificantly: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag || !drag.active || drag.pointerId !== e.pointerId) return;

    const pos = clientToTableCoords(e.clientX, e.clientY);
    if (!pos) return;

    if (
      Math.hypot(pos.x - drag.startTablePos.x, pos.y - drag.startTablePos.y) > 8
    ) {
      drag.movedSignificantly = true;
    }

    if (drag.mode === 'bih') {
      const cue = ballsRef.current.find((b) => b.id === matchState.cueBallId);
      if (
        cue &&
        isValidBallPlacement(
          pos.x,
          pos.y,
          cue.id,
          ballsRef.current,
          table,
          matchState.ballInHandKitchenOnly
        )
      ) {
        cue.x = pos.x;
        cue.y = pos.y;
      }
      return;
    }

    // Smooth angular delta rotation around active striker ball
    const cue = ballsRef.current.find(
      (b) => b.id === matchState.cueBallId && !b.pocketed
    );
    if (!cue) return;

    const distFromCue = Math.hypot(pos.x - cue.x, pos.y - cue.y);
    if (distFromCue < 8) return;

    const currentPointerAngle = Math.atan2(pos.y - cue.y, pos.x - cue.x);
    let delta = currentPointerAngle - drag.lastAngleToPointer;
    // Normalize delta to (-PI, PI]
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;

    drag.lastAngleToPointer = currentPointerAngle;
    onAimAngleChange(aimAngle + delta * settings.aimSensitivity);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;

    const pos = clientToTableCoords(e.clientX, e.clientY);

    if (drag.mode === 'bih') {
      const cue = ballsRef.current.find((b) => b.id === matchState.cueBallId);
      if (
        cue &&
        isValidBallPlacement(
          cue.x,
          cue.y,
          cue.id,
          ballsRef.current,
          table,
          matchState.ballInHandKitchenOnly
        )
      ) {
        onConfirmBallInHand({ x: cue.x, y: cue.y });
      }
      return;
    }

    // If user tapped without dragging:
    // 1. In Russian Pyramid (after break), check if user tapped another ball to select it as striker!
    // 2. Otherwise, aim directly toward tapped point on table!
    if (!drag.movedSignificantly && pos) {
      if (table.mode === 'russian' && !matchState.isBreakShot) {
        for (const b of ballsRef.current) {
          if (b.pocketed) continue;
          if (Math.hypot(pos.x - b.x, pos.y - b.y) <= b.radius * 1.65) {
            if (b.id !== matchState.cueBallId) {
              onSelectCueBall(b.id);
              soundEngine.playFineWheelTick();
              return;
            }
          }
        }
      }

      // Quick tap-to-aim toward touched spot!
      const cue = ballsRef.current.find(
        (b) => b.id === matchState.cueBallId && !b.pocketed
      );
      if (cue && Math.hypot(pos.x - cue.x, pos.y - cue.y) > cue.radius * 1.7) {
        onAimAngleChange(Math.atan2(pos.y - cue.y, pos.x - cue.x));
      }
    }
  };

  const totalAspect =
    (table.playWidth + table.railWidth * 2) /
    (table.playHeight + table.railWidth * 2);

  return (
    <div className="relative flex items-center justify-center w-full h-full select-none touch-none overflow-hidden p-1">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          aspectRatio: `${totalAspect}`,
          maxWidth: '100%',
          maxHeight: '100%',
        }}
        className="w-auto h-auto max-w-full max-h-full drop-shadow-[0_14px_30px_rgba(0,0,0,0.75)] rounded-[18px] cursor-crosshair touch-none"
      />
    </div>
  );
}

function drawDiamond3D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  mode: 'pool' | 'russian'
) {
  ctx.save();
  // Dark inlay bezel socket
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.beginPath();
  ctx.moveTo(x, y - (size + 1) * 0.72);
  ctx.lineTo(x + size + 1, y);
  ctx.lineTo(x, y + (size + 1) * 0.72);
  ctx.lineTo(x - size - 1, y);
  ctx.closePath();
  ctx.fill();

  // Mother-of-pearl / Brass 3D faceted diamond
  const dGrad = ctx.createLinearGradient(x - size, y - size, x + size, y + size);
  if (mode === 'russian') {
    dGrad.addColorStop(0, '#fef9c3');
    dGrad.addColorStop(0.5, '#eab308');
    dGrad.addColorStop(1, '#854d0e');
  } else {
    dGrad.addColorStop(0, '#ffffff');
    dGrad.addColorStop(0.5, '#cbd5e1');
    dGrad.addColorStop(1, '#64748b');
  }
  ctx.fillStyle = dGrad;
  ctx.beginPath();
  ctx.moveTo(x, y - size * 0.7);
  ctx.lineTo(x + size, y);
  ctx.lineTo(x, y + size * 0.7);
  ctx.lineTo(x - size, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBall(
  ctx: CanvasRenderingContext2D,
  b: Ball,
  mode: 'pool' | 'russian',
  hq: boolean
) {
  const r = b.radius;
  ctx.save();
  ctx.translate(b.x, b.y);

  // Clip sphere silhouette
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  // 1. Phenolic Resin Base Material (Aramith warm ivory vs saturated solid pigment)
  if (mode === 'pool' && b.isStripe) {
    const ivoryGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
    ivoryGrad.addColorStop(0, '#ffffff');
    ivoryGrad.addColorStop(0.68, '#f6f2e6');
    ivoryGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = ivoryGrad;
    ctx.fillRect(-r, -r, r * 2, r * 2);

    // 3D Curved Stripe Band rotating across sphere
    ctx.save();
    ctx.rotate((b.rollX - b.rollY) * 0.28);
    const bandShift = Math.sin(b.rollY * 0.7) * r * 0.16;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.ellipse(0, bandShift, r * 1.12, r * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (mode === 'russian' && b.id !== 0) {
    // Classic Heavy Russian Pyramid Warm Elephant Ivory Sphere
    const rusIvory = ctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.08, 0, 0, r);
    rusIvory.addColorStop(0, '#fffdf7');
    rusIvory.addColorStop(0.55, '#f4ebd6');
    rusIvory.addColorStop(0.88, '#d6c7a5');
    rusIvory.addColorStop(1, '#9c8c69');
    ctx.fillStyle = rusIvory;
    ctx.fillRect(-r, -r, r * 2, r * 2);
  } else if (b.id === 0 && mode === 'pool') {
    // Pro-Cup White Phenolic Cue Ball
    const cueIvory = ctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.08, 0, 0, r);
    cueIvory.addColorStop(0, '#ffffff');
    cueIvory.addColorStop(0.65, '#f4f4f0');
    cueIvory.addColorStop(1, '#c8ccd4');
    ctx.fillStyle = cueIvory;
    ctx.fillRect(-r, -r, r * 2, r * 2);
  } else {
    // Rich solid pigment (Pool solids 1..8 or Russian imperial burgundy cue ball 0)
    ctx.fillStyle = b.color;
    ctx.fillRect(-r, -r, r * 2, r * 2);
  }

  // 2. Pro-Cup Red Measles Spots on Pool Cue Ball (3D spherical rotation)
  if (b.id === 0 && mode === 'pool') {
    const spots = [
      { ax: b.rollX, ay: b.rollY },
      { ax: b.rollX + 2.09, ay: b.rollY + 1.1 },
      { ax: b.rollX + 4.18, ay: b.rollY - 1.1 },
    ];
    ctx.fillStyle = '#dc2626';
    for (const sp of spots) {
      const sx = Math.sin(sp.ax) * r * 0.56;
      const sy = Math.cos(sp.ay) * r * 0.56;
      const dist = Math.hypot(sx, sy) / r;
      if (dist < 0.78) {
        const tilt = Math.sqrt(Math.max(0.25, 1 - dist * dist));
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(Math.atan2(sy, sx));
        ctx.scale(tilt, 1);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.145, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  } else if (b.id === 0 && mode === 'russian') {
    // Subtle gold-crest ring on Russian Imperial Burgundy Striker Ball
    const sx = Math.sin(b.rollX) * r * 0.34;
    const sy = Math.cos(b.rollY) * r * 0.34;
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.28, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. Number Medallion with True 3D Spherical Foreshortening for Balls 1..15
  if (b.id >= 1) {
    const offX = Math.sin(b.rollX) * r * 0.36;
    const offY = Math.cos(b.rollY) * r * 0.34;
    const normD = Math.min(0.88, Math.hypot(offX, offY) / r);
    const cosTilt = Math.sqrt(Math.max(0.38, 1 - normD * normD * 0.85));
    const tiltAngle = Math.atan2(offY, offX);

    ctx.save();
    ctx.translate(offX, offY);
    ctx.rotate(tiltAngle);
    ctx.scale(cosTilt, 1);
    ctx.rotate(-tiltAngle);

    if (mode === 'pool') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#090d16';
      ctx.font = `800 ${Math.round(r * 0.56)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(b.id), 0, 0.5);
    } else {
      // Classic Russian Aramith double-crisp black ring + serif number on warm ivory
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(r * 0.55)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(b.id), 0, 0.5);
    }
    ctx.restore();
  }

  // 4. Multi-Layer 3D PBR Phenolic Glaze, Terminator Shadow & Dual Arena Softbox Reflections
  if (hq) {
    // Deep 3D spherical lighting & terminator shadow
    const shadeGrad = ctx.createRadialGradient(
      -r * 0.34,
      -r * 0.34,
      r * 0.06,
      0,
      0,
      r
    );
    shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
    shadeGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.04)');
    shadeGrad.addColorStop(0.68, 'rgba(0, 0, 0, 0.12)');
    shadeGrad.addColorStop(0.9, 'rgba(0, 0, 0, 0.42)');
    shadeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.65)');
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(-r, -r, r * 2, r * 2);

    // Subtle colored bounce-light reflection from baize cloth onto bottom rim of sphere
    const bounceGrad = ctx.createLinearGradient(0, r * 0.35, 0, r);
    bounceGrad.addColorStop(0, 'rgba(255,255,255,0)');
    bounceGrad.addColorStop(
      1,
      mode === 'pool'
        ? 'rgba(56, 189, 248, 0.18)'
        : 'rgba(52, 211, 153, 0.18)'
    );
    ctx.fillStyle = bounceGrad;
    ctx.fillRect(-r, r * 0.35, r * 2, r * 0.65);

    // Primary curved arena softbox reflection window
    const specGrad = ctx.createLinearGradient(-r * 0.6, -r * 0.6, 0, 0);
    specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
    specGrad.addColorStop(1, 'rgba(255, 255, 255, 0.12)');
    ctx.fillStyle = specGrad;
    ctx.beginPath();
    ctx.ellipse(
      -r * 0.33,
      -r * 0.35,
      r * 0.28,
      r * 0.15,
      -Math.PI / 4,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Pinpoint crisp specular hot-spot
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.beginPath();
    ctx.arc(-r * 0.42, -r * 0.4, r * 0.075, 0, Math.PI * 2);
    ctx.fill();

    // Crisp micro-fresnel outer glass rim
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.4, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawCueStick(
  ctx: CanvasRenderingContext2D,
  cuePos: Vector2,
  aimAngle: number,
  pullPower: number,
  ballRadius: number,
  cueSkin: CueSkin,
  mode: 'pool' | 'russian',
  hq: boolean
) {
  ctx.save();
  ctx.translate(cuePos.x, cuePos.y);
  ctx.rotate(aimAngle + Math.PI); // Point backward behind striker ball

  const pullOffset = ballRadius + 9 + pullPower * 95;
  const cueLength = 285;
  const tipHalfW = 2.5;
  const buttHalfW = 6.6;

  // 1. Dynamic 3D Soft Cast Shadow on Cloth & Rail (drops deeper as player pulls back!)
  const shadowLift = 4.5 + pullPower * 5;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.moveTo(pullOffset + 2, -tipHalfW + shadowLift);
  ctx.lineTo(pullOffset + cueLength + 3, -buttHalfW + shadowLift + 2);
  ctx.lineTo(pullOffset + cueLength + 3, buttHalfW + shadowLift + 2);
  ctx.lineTo(pullOffset + 2, tipHalfW + shadowLift);
  ctx.closePath();
  ctx.fill();

  // Clip 3D Tapered Cylinder Silhouette (with domed leather tip & rounded bumper)
  ctx.save();
  ctx.beginPath();
  ctx.arc(pullOffset + 1.5, 0, tipHalfW, Math.PI * 0.5, Math.PI * 1.5);
  ctx.lineTo(pullOffset + cueLength - 3, -buttHalfW);
  ctx.arc(pullOffset + cueLength - 3, 0, buttHalfW, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.lineTo(pullOffset + 1.5, tipHalfW);
  ctx.closePath();
  ctx.clip();

  // Base wood/carbon shaft & butt gradient
  const shaftGrad = ctx.createLinearGradient(
    pullOffset + 10,
    0,
    pullOffset + cueLength,
    0
  );
  shaftGrad.addColorStop(0, cueSkin.shaftStops[0]);
  shaftGrad.addColorStop(0.47, cueSkin.shaftStops[1]);
  shaftGrad.addColorStop(0.52, cueSkin.shaftStops[2]);
  shaftGrad.addColorStop(1, cueSkin.shaftStops[3]);
  ctx.fillStyle = shaftGrad;
  ctx.fillRect(pullOffset - 2, -buttHalfW - 2, cueLength + 6, buttHalfW * 2 + 4);

  const jointX = pullOffset + cueLength * 0.5;

  // Mode-authentic luxury cue inlays & splices
  if (hq) {
    if (mode === 'russian') {
      // Classic Russian Pyramid V-shaped Crown Wood Splices ("Коронные запилы")
      const spliceColors = [cueSkin.shaftStops[3], cueSkin.ringColor];
      for (let i = 0; i < 3; i++) {
        const sx = jointX + 10 + i * 32;
        const tipX = sx - 22;
        ctx.fillStyle = spliceColors[i % spliceColors.length];
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.moveTo(sx + 24, -buttHalfW - 1);
        ctx.lineTo(tipX, -0.9);
        ctx.lineTo(sx + 24, -0.2);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(sx + 24, buttHalfW + 1);
        ctx.lineTo(tipX, 0.9);
        ctx.lineTo(sx + 24, 0.2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      // American Pool wrap + diamond inlays
      const wrapStart = pullOffset + cueLength * 0.65;
      const wrapEnd = pullOffset + cueLength * 0.86;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.fillRect(wrapStart, -buttHalfW, wrapEnd - wrapStart, buttHalfW * 2);

      for (const dx of [jointX + 20, jointX + 38, wrapEnd + 14]) {
        ctx.fillStyle = cueSkin.ringColor;
        ctx.beginPath();
        ctx.moveTo(dx - 5, 0);
        ctx.lineTo(dx, -2.3);
        ctx.lineTo(dx + 5, 0);
        ctx.lineTo(dx, 2.3);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // Chalked Kamui Leather Tip + Polished Ferrule
  ctx.fillStyle = cueSkin.tipColor;
  ctx.fillRect(pullOffset - 1, -buttHalfW, 4.8, buttHalfW * 2);
  ctx.fillStyle = '#3b2314';
  ctx.fillRect(pullOffset + 3.8, -buttHalfW, 1.5, buttHalfW * 2);
  ctx.fillStyle = cueSkin.ferruleColor;
  ctx.fillRect(pullOffset + 5.3, -buttHalfW, 6.5, buttHalfW * 2);

  // Engraved Metallic Joint Collar + Twin Trim Rings
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(jointX - 3, -buttHalfW, 8.5, buttHalfW * 2);
  ctx.fillStyle = cueSkin.ringColor;
  ctx.fillRect(jointX - 1.5, -buttHalfW, 5.5, buttHalfW * 2);

  // Rubber Bumper + Butt Ring
  ctx.fillStyle = cueSkin.ringColor;
  ctx.fillRect(pullOffset + cueLength - 9, -buttHalfW, 2.5, buttHalfW * 2);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(pullOffset + cueLength - 6.5, -buttHalfW, 8, buttHalfW * 2);

  // 2. Transverse 3D Cylindrical Gloss Shading along entire cue!
  if (hq) {
    const cylGrad = ctx.createLinearGradient(0, -buttHalfW, 0, buttHalfW);
    cylGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0.55)');
    cylGrad.addColorStop(0.24, 'rgba(255, 255, 255, 0.48)');
    cylGrad.addColorStop(0.4, 'rgba(255, 255, 255, 0.08)');
    cylGrad.addColorStop(0.75, 'rgba(0, 0, 0, 0.25)');
    cylGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.68)');
    ctx.fillStyle = cylGrad;
    ctx.fillRect(pullOffset - 2, -buttHalfW - 1, cueLength + 6, buttHalfW * 2 + 2);
  }

  ctx.restore();
  ctx.restore();
}
