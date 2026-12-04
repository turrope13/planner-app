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
  clutchFocusRef?: React.MutableRefObject<{
    active: boolean;
    x: number;
    y: number;
  } | null>;
  table: TableConfig;
  cueSkin: CueSkin;
  matchState: MatchState;
  aimAngle: number;
  onAimAngleChange: (angle: number) => void;
  pullPower: number;
  spin: Spin;
  settings: GlobalSettings;
  isRotated90: boolean;
  isReplaying?: boolean;
  onSelectCueBall: (ballId: number) => void;
  onSelectCalledPocket: (pocketId: number) => void;
  onConfirmBallInHand: (pos: Vector2) => void;
  renderTrigger: number;
}

interface BallSprites {
  key: string;
  gloss: HTMLCanvasElement;
  dirShadow: HTMLCanvasElement;
  aoShadow: HTMLCanvasElement;
  rusIvory: HTMLCanvasElement;
  poolWhite: HTMLCanvasElement;
}

export default function BilliardsCanvas({
  ballsRef,
  dropAnimsRef,
  calloutsRef,
  particlesRef,
  shockwavesRef,
  cameraShakeRef,
  clutchFocusRef,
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

  // Store frequently changing props in a ref so the single 60fps RAF loop NEVER tears down or restarts!
  const liveRef = useRef({
    table,
    cueSkin,
    matchState,
    aimAngle,
    pullPower,
    spin,
    settings,
    isRotated90,
    isReplaying,
  });
  liveRef.current = {
    table,
    cueSkin,
    matchState,
    aimAngle,
    pullPower,
    spin,
    settings,
    isRotated90,
    isReplaying,
  };

  const camStateRef = useRef<{ zoom: number; fx: number; fy: number }>({
    zoom: 1,
    fx: 0,
    fy: 0,
  });

  const dustMotesRef = useRef(
    Array.from({ length: 18 }, (_, idx) => ({
      x: ((idx * 137.5) % 100) / 100,
      y: ((idx * 73.1) % 100) / 100,
      vx: ((idx % 5) - 2) * 0.0001 || 0.00007,
      vy: -0.00008 - (idx % 3) * 0.00004,
      r: 1.0 + (idx % 3) * 0.65,
      phase: idx * 0.9,
    }))
  );

  const texturesRef = useRef<{
    mahogany: HTMLImageElement | null;
    ebony: HTMLImageElement | null;
    clothWeave: HTMLImageElement | null;
    version: number;
  }>({
    mahogany: null,
    ebony: null,
    clothWeave: null,
    version: 0,
  });

  // Offscreen cached static 3D table + pre-rendered PBR ball sprites (eliminates 99% of per-frame CPU/GPU cost!)
  const tableCacheRef = useRef<{
    key: string;
    canvas: HTMLCanvasElement;
  } | null>(null);
  const ballSpritesRef = useRef<BallSprites | null>(null);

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
        texturesRef.current.version += 1;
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

  const clientToTableCoords = (
    clientX: number,
    clientY: number
  ): Vector2 | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cur = liveRef.current;
    const totalW = cur.table.playWidth + cur.table.railWidth * 2;
    const totalH = cur.table.playHeight + cur.table.railWidth * 2;

    let normX = 0;
    let normY = 0;

    if (!cur.isRotated90) {
      normX = (clientX - rect.left) / (rect.width || 1);
      normY = (clientY - rect.top) / (rect.height || 1);
    } else {
      normX = (clientY - rect.top) / (rect.height || 1);
      normY = 1 - (clientX - rect.left) / (rect.width || 1);
    }

    return {
      x: normX * totalW - cur.table.railWidth,
      y: normY * totalH - cur.table.railWidth,
    };
  };

  // Single persistent 60fps GPU-friendly Render Loop (mounts ONCE, zero teardown churn!)
  useEffect(() => {
    let rafId = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const cur = liveRef.current;
        const tbl = cur.table;
        const hq = cur.settings.highQualityGraphics;
        const dpr = hq ? Math.min(window.devicePixelRatio || 1, 1.75) : 1;
        const totalW = tbl.playWidth + tbl.railWidth * 2;
        const totalH = tbl.playHeight + tbl.railWidth * 2;

        const targetW = Math.round(totalW * dpr);
        const targetH = Math.round(totalH * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        // Ensure Static 3D Table Cache is built for current table skin + dpr + loaded textures
        const tableKey = `${tbl.mode}-${tbl.clothColorPrimary}-${tbl.clothColorSecondary}-${dpr}-${hq ? 1 : 0}-v${texturesRef.current.version}`;
        if (!tableCacheRef.current || tableCacheRef.current.key !== tableKey) {
          tableCacheRef.current = {
            key: tableKey,
            canvas: buildStaticTableCanvas(tbl, totalW, totalH, dpr, hq, texturesRef.current),
          };
        }

        // Ensure PBR Sphere Sprites Cache is built for current mode
        const spriteKey = `${tbl.mode}-${tbl.ballRadius}`;
        if (!ballSpritesRef.current || ballSpritesRef.current.key !== spriteKey) {
          ballSpritesRef.current = buildBallSprites(tbl.mode, tbl.ballRadius);
        }

        const ctx = canvas.getContext('2d', { alpha: true });
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          drawDynamicScene(
            ctx,
            totalW,
            totalH,
            cur,
            tableCacheRef.current.canvas,
            ballSpritesRef.current
          );
          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(render);
    };

    const drawDynamicScene = (
      ctx: CanvasRenderingContext2D,
      totalW: number,
      totalH: number,
      cur: typeof liveRef.current,
      staticTableCanvas: HTMLCanvasElement,
      sprites: BallSprites
    ) => {
      const tbl = cur.table;
      const rw = tbl.railWidth;
      const pw = tbl.playWidth;
      const ph = tbl.playHeight;
      const balls = ballsRef.current;
      const ms = cur.matchState;
      const hq = cur.settings.highQualityGraphics;
      const clutch = clutchFocusRef?.current ?? null;
      const nowMs = performance.now();

      ctx.clearRect(0, 0, totalW, totalH);

      // 1. Smooth Cinematic Camera Zoom (Clutch Bullet-Time) + Damped Micro-Shake
      ctx.save();
      if (hq) {
        const cam = camStateRef.current;
        const targetZoom = clutch?.active ? 1.15 : 1.0;
        const targetFx = clutch?.active ? rw + clutch.x : totalW * 0.5;
        const targetFy = clutch?.active ? rw + clutch.y : totalH * 0.5;

        cam.zoom += (targetZoom - cam.zoom) * 0.1;
        if (cam.fx === 0 && cam.fy === 0) {
          cam.fx = totalW * 0.5;
          cam.fy = totalH * 0.5;
        } else {
          cam.fx += (targetFx - cam.fx) * 0.1;
          cam.fy += (targetFy - cam.fy) * 0.1;
        }

        let shakeX = 0;
        let shakeY = 0;
        if (cameraShakeRef && cameraShakeRef.current > 0.08) {
          const mag = cameraShakeRef.current;
          shakeX = (Math.random() - 0.5) * mag * 2;
          shakeY = (Math.random() - 0.5) * mag * 2;
          cameraShakeRef.current *= 0.82;
          if (cameraShakeRef.current < 0.08) cameraShakeRef.current = 0;
        }

        if (Math.abs(cam.zoom - 1) > 0.002 || shakeX !== 0 || shakeY !== 0) {
          ctx.translate(totalW * 0.5 + shakeX, totalH * 0.5 + shakeY);
          ctx.scale(cam.zoom, cam.zoom);
          ctx.translate(-cam.fx, -cam.fy);
        }
      }

      // 2. Blit Pre-Rendered Photorealistic 3D Table in ONE single GPU drawImage call!
      ctx.drawImage(staticTableCanvas, 0, 0, totalW, totalH);

      // Translate into playfield coordinate space (0..pw, 0..ph)
      ctx.save();
      ctx.translate(rw, rw);

      const activePlayer = ms.players[ms.currentPlayer];
      const isShootingEight =
        tbl.mode === 'pool' &&
        !ms.isOpenTable &&
        hasClearedPoolGroup(balls, activePlayer.group);

      // Kitchen highlight during break / Ball-in-Hand in kitchen
      if (ms.phase === 'ball_in_hand' && ms.ballInHandKitchenOnly) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fillRect(0, 0, tbl.headStringX, ph);
      }

      // 8-Ball Called Pocket interactive highlight
      if (
        isShootingEight &&
        (ms.phase === 'aiming' ||
          ms.phase === 'ball_in_hand' ||
          ms.phase === 'ai_thinking')
      ) {
        for (let i = 0; i < tbl.pockets.length; i++) {
          const p = tbl.pockets[i];
          const isSelected = ms.calledPocket === p.id;
          ctx.strokeStyle = isSelected ? '#facc15' : 'rgba(255,255,255,0.42)';
          ctx.lineWidth = isSelected ? 3.4 : 1.6;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.visualRadius + (isSelected ? 5 : 2), 0, Math.PI * 2);
          ctx.stroke();
          if (isSelected) {
            ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
            ctx.fill();
          }
        }
      }

      // Ball-in-Hand draggable indicator
      if (ms.phase === 'ball_in_hand') {
        const cue = balls.find((b) => b.id === ms.cueBallId);
        if (cue && !cue.pocketed) {
          const valid = isValidBallPlacement(
            cue.x,
            cue.y,
            cue.id,
            balls,
            tbl,
            ms.ballInHandKitchenOnly
          );
          ctx.strokeStyle = valid ? '#4ade80' : '#f87171';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(cue.x, cue.y, cue.radius + 8.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // Russian Pyramid selectable striker rings & active striker halo
      if (
        tbl.mode === 'russian' &&
        !ms.isBreakShot &&
        ms.phase === 'aiming' &&
        !activePlayer.isAI
      ) {
        for (let i = 0; i < balls.length; i++) {
          const b = balls[i];
          if (b.pocketed) continue;
          if (b.id === ms.cueBallId) {
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius + 5, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius + 3.2, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      } else if (tbl.mode === 'russian' && ms.phase === 'ai_thinking') {
        const aiCue = balls.find((b) => b.id === ms.cueBallId && !b.pocketed);
        if (aiCue) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(aiCue.x, aiCue.y, aiCue.radius + 5, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 3. Fast Sprite-Blitted Dual-Layer 3D Ground Shadows (ZERO per-frame gradient allocations!)
      if (hq) {
        for (let i = 0; i < balls.length; i++) {
          const b = balls[i];
          if (b.pocketed) continue;
          const r = b.radius;
          const ox = ((b.x - pw * 0.5) / pw) * 6.2 + 1.6;
          const oy = ((b.y - ph * 0.5) / ph) * 6.2 + 2.4;
          const dsSize = r * 2.55;
          ctx.drawImage(
            sprites.dirShadow,
            b.x + ox - dsSize * 0.5,
            b.y + oy - dsSize * 0.5,
            dsSize,
            dsSize
          );
          const aoSize = r * 1.85;
          ctx.drawImage(
            sprites.aoShadow,
            b.x - aoSize * 0.5,
            b.y + 1 - aoSize * 0.5,
            aoSize,
            aoSize
          );
        }
      }

      // 4. Pocket-Drop Animations
      if (dropAnimsRef.current.length > 0) {
        dropAnimsRef.current = dropAnimsRef.current.filter((anim) => {
          const elapsed = nowMs - anim.startedAt;
          if (elapsed >= 260) return false;
          const t = elapsed / 260;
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
      }

      // 5. Fast-ball motion trails (HQ)
      if (hq) {
        for (let i = 0; i < balls.length; i++) {
          const b = balls[i];
          if (b.pocketed) continue;
          const speedSq = b.vx * b.vx + b.vy * b.vy;
          if (speedSq > 20) {
            const speed = Math.sqrt(speedSq);
            const tailLen = Math.min(42, speed * 2.0);
            const ux = b.vx / speed;
            const uy = b.vy / speed;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
            ctx.lineWidth = b.radius * 1.25;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(b.x, b.y);
            ctx.lineTo(b.x - ux * tailLen, b.y - uy * tailLen);
            ctx.stroke();
          }
        }
      }

      // 6. Render all active Balls using Ultra-Fast PBR Sprite Blitting
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (b.pocketed) continue;
        drawBallFast3D(ctx, b, tbl.mode, hq, sprites);
      }

      // 7. Cinematic Impact Shockwaves & Pocket Flares (no slow composite mode switches!)
      if (hq && shockwavesRef && shockwavesRef.current.length > 0) {
        shockwavesRef.current = shockwavesRef.current.filter((sw) => {
          const elapsed = nowMs - sw.startedAt;
          if (elapsed >= sw.durationMs) return false;
          const t = elapsed / sw.durationMs;
          const easeOut = 1 - (1 - t) * (1 - t);
          const curR = Math.max(2, sw.maxRadius * easeOut);
          const alpha = (1 - t) * (sw.isPocketFlare ? 0.78 : 0.6);

          ctx.save();
          if (sw.isPocketFlare) {
            ctx.globalAlpha = alpha * 0.45;
            ctx.fillStyle = sw.color;
            ctx.beginPath();
            ctx.arc(sw.x, sw.y, curR * 0.75, 0, Math.PI * 2);
            ctx.fill();

            ctx.globalAlpha = alpha;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.2 * (1 - t);
            ctx.beginPath();
            ctx.arc(sw.x, sw.y, curR, 0, Math.PI * 2);
            ctx.stroke();

            // Anamorphic horizontal cinema streak
            ctx.globalAlpha = alpha * 0.65;
            ctx.fillStyle = sw.color;
            ctx.beginPath();
            ctx.ellipse(sw.x, sw.y, curR * 1.6, Math.max(1, 2.2 * (1 - t)), 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = sw.color;
            ctx.lineWidth = Math.max(0.8, 2.4 * (1 - t));
            ctx.beginPath();
            ctx.arc(sw.x, sw.y, curR, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
          return true;
        });
      }

      // 8. Chalk & Pocket Ember Particles
      if (particlesRef.current.length > 0) {
        particlesRef.current = particlesRef.current.filter((pt) => {
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.vx *= 0.92;
          pt.vy *= 0.92;
          pt.alpha -= 0.035;
          if (pt.alpha <= 0.02) return false;
          ctx.globalAlpha = pt.alpha;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
          return true;
        });
        ctx.globalAlpha = 1;
      }

      // 9. Floating Callouts
      if (calloutsRef.current.length > 0) {
        calloutsRef.current = calloutsRef.current.filter((co) => {
          const elapsed = nowMs - co.startedAt;
          if (elapsed >= 1300) return false;
          const t = elapsed / 1300;
          const riseY = co.y - t * 26;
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
      }

      // 10. Laser-Optics Aiming Guideline, 3D Cue Stick & 2.8x Sniper Magnifier
      const showAim =
        !cur.isReplaying &&
        ((ms.phase === 'aiming' && !activePlayer.isAI) ||
          ms.phase === 'ai_thinking');

      if (showAim) {
        const prediction = computeAimPrediction(
          balls,
          tbl,
          ms.cueBallId,
          cur.aimAngle,
          cur.spin
        );

        if (prediction) {
          const isCompAI =
            ms.subMode === 'ai' || ms.subMode === 'tournament';
          const diffScale =
            isCompAI && ms.aiDifficulty === 'hard'
              ? 0.42
              : isCompAI && ms.aiDifficulty === 'medium'
              ? 0.75
              : 1.0;
          const extScale = cur.settings.showExtendedGuideline ? 1.0 : 0.45;
          const targetRayLen = 195 * diffScale * extScale;
          const cueDeflectLen = 85 * diffScale * extScale;

          let isIllegalHitWarning = false;
          if (tbl.mode === 'pool' && prediction.hitBall) {
            const hitGroup = getPoolBallGroup(prediction.hitBall.id);
            if (ms.isOpenTable && !ms.isBreakShot && hitGroup === 'eight') {
              isIllegalHitWarning = true;
            } else if (!ms.isOpenTable) {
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
            ? 'rgba(239, 68, 68, 0.28)'
            : tbl.mode === 'pool'
            ? 'rgba(56, 189, 248, 0.24)'
            : 'rgba(251, 191, 36, 0.22)';

          ctx.save();
          if (hq) {
            ctx.strokeStyle = glowBeamColor;
            ctx.lineWidth = 5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(prediction.cueStart.x, prediction.cueStart.y);
            ctx.lineTo(prediction.ghostCenter.x, prediction.ghostCenter.y);
            ctx.stroke();
          }

          ctx.strokeStyle = linePrimaryColor;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([8, 5]);
          ctx.lineDashOffset = -((nowMs * 0.025) % 13);
          ctx.beginPath();
          ctx.moveTo(prediction.cueStart.x, prediction.cueStart.y);
          ctx.lineTo(prediction.ghostCenter.x, prediction.ghostCenter.y);
          ctx.stroke();
          ctx.setLineDash([]);

          // Translucent 3D Ghost Sphere
          const gr = tbl.ballRadius;
          ctx.fillStyle = isIllegalHitWarning
            ? 'rgba(239, 68, 68, 0.22)'
            : 'rgba(255, 255, 255, 0.16)';
          ctx.beginPath();
          ctx.arc(prediction.ghostCenter.x, prediction.ghostCenter.y, gr, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = isIllegalHitWarning
            ? '#f87171'
            : 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Target ball trajectory line
          if (prediction.hitBall && prediction.targetDir && !isIllegalHitWarning) {
            const tx = prediction.hitBall.x + prediction.targetDir.x * targetRayLen;
            const ty = prediction.hitBall.y + prediction.targetDir.y * targetRayLen;
            if (hq) {
              ctx.strokeStyle = 'rgba(251, 191, 36, 0.26)';
              ctx.lineWidth = 4.8;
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

          // Striker deflection line
          if (prediction.cueDeflectDir) {
            ctx.strokeStyle = 'rgba(125, 211, 252, 0.78)';
            ctx.lineWidth = 1.5;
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

          // Draw 3D Cylindrical Cue Stick
          drawCueStick(
            ctx,
            prediction.cueStart,
            cur.aimAngle,
            cur.pullPower,
            tbl.ballRadius,
            cur.cueSkin,
            tbl.mode,
            hq
          );

          // 2.8x Sniper Aim Magnifier Lens (PIP)
          if (cur.settings.showAimMagnifier && prediction.hitBall) {
            const lensR = 46;
            const zoom = 2.8;
            const lensX =
              prediction.hitBall.x < pw * 0.5
                ? pw - lensR - 12
                : lensR + 12;
            const lensY = lensR + 12;
            const focusX = (prediction.hitBall.x + prediction.ghostCenter.x) * 0.5;
            const focusY = (prediction.hitBall.y + prediction.ghostCenter.y) * 0.5;

            ctx.save();
            ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
            ctx.beginPath();
            ctx.arc(lensX + 2, lensY + 3, lensR + 3, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.arc(lensX, lensY, lensR + 2.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.save();
            ctx.beginPath();
            ctx.arc(lensX, lensY, lensR, 0, Math.PI * 2);
            ctx.clip();

            ctx.fillStyle = tbl.clothColorPrimary;
            ctx.fillRect(lensX - lensR, lensY - lensR, lensR * 2, lensR * 2);

            ctx.translate(lensX, lensY);
            ctx.scale(zoom, zoom);
            ctx.translate(-focusX, -focusY);

            const maxNear = lensR / zoom + tbl.ballRadius * 2;
            for (let i = 0; i < balls.length; i++) {
              const nb = balls[i];
              if (nb.pocketed) continue;
              const dx = nb.x - focusX;
              const dy = nb.y - focusY;
              if (dx * dx + dy * dy < maxNear * maxNear) {
                drawBallFast3D(ctx, nb, tbl.mode, hq, sprites);
              }
            }

            ctx.strokeStyle = isIllegalHitWarning
              ? 'rgba(248, 113, 113, 0.9)'
              : 'rgba(255, 255, 255, 0.85)';
            ctx.lineWidth = 0.75;
            ctx.setLineDash([2.5, 2.5]);
            ctx.beginPath();
            ctx.moveTo(prediction.cueStart.x, prediction.cueStart.y);
            ctx.lineTo(prediction.ghostCenter.x, prediction.ghostCenter.y);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.strokeStyle = isIllegalHitWarning
              ? '#f87171'
              : 'rgba(255, 255, 255, 0.92)';
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.arc(
              prediction.ghostCenter.x,
              prediction.ghostCenter.y,
              tbl.ballRadius,
              0,
              Math.PI * 2
            );
            ctx.stroke();

            if (prediction.targetDir && !isIllegalHitWarning) {
              ctx.strokeStyle = '#fbbf24';
              ctx.lineWidth = 1.0;
              ctx.beginPath();
              ctx.moveTo(prediction.hitBall.x, prediction.hitBall.y);
              ctx.lineTo(
                prediction.hitBall.x + prediction.targetDir.x * 45,
                prediction.hitBall.y + prediction.targetDir.y * 45
              );
              ctx.stroke();
            }
            ctx.restore();

            ctx.strokeStyle = isIllegalHitWarning
              ? 'rgba(248, 113, 113, 0.85)'
              : tbl.mode === 'pool'
              ? 'rgba(56, 189, 248, 0.85)'
              : 'rgba(52, 211, 153, 0.85)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(lensX, lensY, lensR, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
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

      // 11. Subtle Floating Dust Motes in Overhead Lamp Beams (lightweight alpha fill, no blend switch!)
      if (hq) {
        ctx.fillStyle = tbl.mode === 'russian' ? '#fef3c7' : '#e0f2fe';
        for (let i = 0; i < dustMotesRef.current.length; i++) {
          const dm = dustMotesRef.current[i];
          dm.x = (dm.x + dm.vx + 1) % 1;
          dm.y = (dm.y + dm.vy + 1) % 1;
          const mx = dm.x * pw;
          const my = dm.y * ph;
          const dx1 = mx - pw * 0.3;
          const dx2 = mx - pw * 0.7;
          const dy = my - ph * 0.5;
          const minSq = Math.min(dx1 * dx1 + dy * dy, dx2 * dx2 + dy * dy);
          const maxR = ph * 0.65;
          if (minSq < maxR * maxR) {
            const falloff = 1 - Math.sqrt(minSq) / maxR;
            const twinkle = 0.55 + 0.45 * Math.sin(nowMs * 0.002 + dm.phase);
            ctx.globalAlpha = falloff * twinkle * 0.2;
            ctx.beginPath();
            ctx.arc(mx, my, dm.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      }

      // TV Broadcast Instant Replay Badge
      if (cur.isReplaying) {
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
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

      ctx.restore(); // Restore playfield translate
      ctx.restore(); // Restore camera zoom/shake
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [ballsRef, dropAnimsRef, calloutsRef, particlesRef, shockwavesRef, cameraShakeRef, clutchFocusRef]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cur = liveRef.current;
    const ms = cur.matchState;
    const tbl = cur.table;
    const activePlayer = ms.players[ms.currentPlayer];
    if (activePlayer.isAI) return;
    if (ms.phase !== 'aiming' && ms.phase !== 'ball_in_hand') return;

    const pos = clientToTableCoords(e.clientX, e.clientY);
    if (!pos) return;

    e.currentTarget.setPointerCapture(e.pointerId);

    if (ms.phase === 'ball_in_hand') {
      const cue = ballsRef.current.find((b) => b.id === ms.cueBallId);
      if (
        cue &&
        isValidBallPlacement(
          pos.x,
          pos.y,
          cue.id,
          ballsRef.current,
          tbl,
          ms.ballInHandKitchenOnly
        )
      ) {
        cue.x = pos.x;
        cue.y = pos.y;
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

    if (
      tbl.mode === 'pool' &&
      !ms.isOpenTable &&
      hasClearedPoolGroup(ballsRef.current, activePlayer.group)
    ) {
      for (const p of tbl.pockets) {
        if (Math.hypot(pos.x - p.x, pos.y - p.y) < p.visualRadius + 18) {
          onSelectCalledPocket(p.id);
          soundEngine.playFineWheelTick();
          return;
        }
      }
    }

    const cue = ballsRef.current.find(
      (b) => b.id === ms.cueBallId && !b.pocketed
    );
    const angleToPointer = cue
      ? Math.atan2(pos.y - cue.y, pos.x - cue.x)
      : cur.aimAngle;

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

    const cur = liveRef.current;
    if (
      Math.hypot(pos.x - drag.startTablePos.x, pos.y - drag.startTablePos.y) > 8
    ) {
      drag.movedSignificantly = true;
    }

    if (drag.mode === 'bih') {
      const cue = ballsRef.current.find(
        (b) => b.id === cur.matchState.cueBallId
      );
      if (
        cue &&
        isValidBallPlacement(
          pos.x,
          pos.y,
          cue.id,
          ballsRef.current,
          cur.table,
          cur.matchState.ballInHandKitchenOnly
        )
      ) {
        cue.x = pos.x;
        cue.y = pos.y;
      }
      return;
    }

    const cue = ballsRef.current.find(
      (b) => b.id === cur.matchState.cueBallId && !b.pocketed
    );
    if (!cue) return;

    const distFromCue = Math.hypot(pos.x - cue.x, pos.y - cue.y);
    if (distFromCue < 8) return;

    const currentPointerAngle = Math.atan2(pos.y - cue.y, pos.x - cue.x);
    let delta = currentPointerAngle - drag.lastAngleToPointer;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;

    drag.lastAngleToPointer = currentPointerAngle;
    onAimAngleChange(cur.aimAngle + delta * cur.settings.aimSensitivity);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;

    const cur = liveRef.current;
    const pos = clientToTableCoords(e.clientX, e.clientY);

    if (drag.mode === 'bih') {
      const cue = ballsRef.current.find(
        (b) => b.id === cur.matchState.cueBallId
      );
      if (
        cue &&
        isValidBallPlacement(
          cue.x,
          cue.y,
          cue.id,
          ballsRef.current,
          cur.table,
          cur.matchState.ballInHandKitchenOnly
        )
      ) {
        onConfirmBallInHand({ x: cue.x, y: cue.y });
      }
      return;
    }

    if (!drag.movedSignificantly && pos) {
      if (cur.table.mode === 'russian' && !cur.matchState.isBreakShot) {
        for (const b of ballsRef.current) {
          if (b.pocketed) continue;
          if (Math.hypot(pos.x - b.x, pos.y - b.y) <= b.radius * 1.65) {
            if (b.id !== cur.matchState.cueBallId) {
              onSelectCueBall(b.id);
              soundEngine.playFineWheelTick();
              return;
            }
          }
        }
      }

      const cue = ballsRef.current.find(
        (b) => b.id === cur.matchState.cueBallId && !b.pocketed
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
        className="w-auto h-auto max-w-full max-h-full rounded-[20px] shadow-[0_18px_40px_rgba(0,0,0,0.85)] cursor-crosshair touch-none"
      />
    </div>
  );
}

/**
 * Renders the ENTIRE 3D Textured Billiard Table ONCE onto an offscreen canvas!
 * Because this only runs when loading/switching cloth, it delivers rich 3D PBR textures at 0ms per-frame cost.
 */
function buildStaticTableCanvas(
  table: TableConfig,
  totalW: number,
  totalH: number,
  dpr: number,
  hq: boolean,
  textures: {
    mahogany: HTMLImageElement | null;
    ebony: HTMLImageElement | null;
    clothWeave: HTMLImageElement | null;
  }
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = Math.round(totalW * dpr);
  off.height = Math.round(totalH * dpr);
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  ctx.save();
  ctx.scale(dpr, dpr);

  const rw = table.railWidth;
  const pw = table.playWidth;
  const ph = table.playHeight;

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

  const woodImg =
    table.mode === 'russian' ? textures.mahogany : textures.ebony;
  if (hq && woodImg && woodImg.complete && woodImg.naturalWidth > 0) {
    ctx.save();
    ctx.globalAlpha = table.mode === 'russian' ? 0.36 : 0.3;
    ctx.globalCompositeOperation = 'soft-light';
    const pat = ctx.createPattern(woodImg, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, totalW, totalH);
    }
    ctx.restore();
  }

  // 3D Rounded Wood Rail Bevel Lighting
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

  // 3D Cast Metal & Stitched Leather Pocket Castings
  for (const p of table.pockets) {
    const px = rw + p.x;
    const py = rw + p.y;
    const castR = p.visualRadius + 13;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    ctx.beginPath();
    ctx.arc(px, py, castR + 2, 0, Math.PI * 2);
    ctx.fill();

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

    ctx.fillStyle = table.mode === 'russian' ? '#29150c' : '#111827';
    ctx.beginPath();
    ctx.arc(px, py, p.visualRadius + 6, 0, Math.PI * 2);
    ctx.fill();

    for (let a = 0; a < 4; a++) {
      const ang = (a * Math.PI) / 2 + Math.PI / 4;
      const rx = px + Math.cos(ang) * (castR - 3.6);
      const ry = py + Math.sin(ang) * (castR - 3.6);
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.beginPath();
      ctx.arc(rx, ry, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Outer 3D Luxury Cabinet Bezel Trim + Inner Inlay Pinstripe
  ctx.strokeStyle =
    table.mode === 'russian'
      ? 'rgba(251, 191, 36, 0.52)'
      : 'rgba(226, 232, 240, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(1.5, 1.5, totalW - 3, totalH - 3, 27);
  ctx.stroke();

  ctx.strokeStyle =
    table.mode === 'russian'
      ? 'rgba(212, 175, 55, 0.3)'
      : 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(7.5, 7.5, totalW - 15, totalH - 15, 22);
  ctx.stroke();
  ctx.restore();

  // 2. Baize Cloth Playfield + Real Simonis Weave + Twin Overhead Spotlights
  ctx.save();
  ctx.translate(rw, rw);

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

  const clothImg = textures.clothWeave;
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

  // Twin Overhead Billiard Chandelier Spotlights + Velvety Vignette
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

  // Subtle tournament watermark ring + balkline + foot spot
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(pw * 0.5, ph * 0.5, 34, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = table.clothLineColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(table.headStringX, 0);
  ctx.lineTo(table.headStringX, ph);
  ctx.stroke();

  ctx.fillStyle = table.clothLineColor;
  ctx.beginPath();
  ctx.arc(table.footSpotX, ph / 2, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // 3D Cushion Cast Shadows onto Slate Playfield
  const topShad = ctx.createLinearGradient(0, 0, 0, 15);
  topShad.addColorStop(0, 'rgba(0, 0, 0, 0.46)');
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

  // 3D Sculpted Cushion Rubber Banks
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

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(seg.ax, seg.ay);
    ctx.lineTo(seg.bx, seg.by);
    ctx.stroke();
  }

  // 3D Beveled Diamond Sights
  const diamondOffset = rw * 0.52;
  for (let i = 1; i <= 7; i++) {
    if (i === 4) continue;
    const sx = (pw / 8) * i;
    drawDiamond3D(ctx, sx, -diamondOffset, 4.6, table.mode);
    drawDiamond3D(ctx, sx, ph + diamondOffset, 4.6, table.mode);
  }
  for (let j = 1; j <= 3; j++) {
    const sy = (ph / 4) * j;
    drawDiamond3D(ctx, -diamondOffset, sy, 4.6, table.mode);
    drawDiamond3D(ctx, pw + diamondOffset, sy, 4.6, table.mode);
  }

  // 3D Deep Pockets with Braided Net Mesh
  for (const p of table.pockets) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.visualRadius + 2, 0, Math.PI * 2);
    ctx.fill();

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

    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.visualRadius - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle =
      table.mode === 'russian'
        ? 'rgba(212, 175, 55, 0.25)'
        : 'rgba(148, 163, 184, 0.15)';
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

    if (table.mode === 'russian') {
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 2.5]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.visualRadius - 1.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  ctx.restore();
  ctx.restore();
  return off;
}

/**
 * Pre-renders reusable high-DPI 3D sphere shading, ivory material & shadow sprites ONCE!
 */
function buildBallSprites(mode: 'pool' | 'russian', ballRadius: number): BallSprites {
  const S = 88;
  const half = S / 2;
  const r = half - 2;

  // 1. 3D PBR Phenolic Glaze + Terminator Shadow + Arena Softbox Reflection Sprite
  const gloss = document.createElement('canvas');
  gloss.width = S;
  gloss.height = S;
  const gCtx = gloss.getContext('2d')!;
  gCtx.translate(half, half);
  gCtx.beginPath();
  gCtx.arc(0, 0, r, 0, Math.PI * 2);
  gCtx.clip();

  const shadeGrad = gCtx.createRadialGradient(-r * 0.34, -r * 0.34, r * 0.06, 0, 0, r);
  shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
  shadeGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.04)');
  shadeGrad.addColorStop(0.68, 'rgba(0, 0, 0, 0.12)');
  shadeGrad.addColorStop(0.9, 'rgba(0, 0, 0, 0.42)');
  shadeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.65)');
  gCtx.fillStyle = shadeGrad;
  gCtx.fillRect(-r, -r, r * 2, r * 2);

  const bounceGrad = gCtx.createLinearGradient(0, r * 0.35, 0, r);
  bounceGrad.addColorStop(0, 'rgba(255,255,255,0)');
  bounceGrad.addColorStop(
    1,
    mode === 'pool' ? 'rgba(56, 189, 248, 0.18)' : 'rgba(52, 211, 153, 0.18)'
  );
  gCtx.fillStyle = bounceGrad;
  gCtx.fillRect(-r, r * 0.35, r * 2, r * 0.65);

  const specGrad = gCtx.createLinearGradient(-r * 0.6, -r * 0.6, 0, 0);
  specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
  specGrad.addColorStop(1, 'rgba(255, 255, 255, 0.12)');
  gCtx.fillStyle = specGrad;
  gCtx.beginPath();
  gCtx.ellipse(-r * 0.33, -r * 0.35, r * 0.28, r * 0.15, -Math.PI / 4, 0, Math.PI * 2);
  gCtx.fill();

  gCtx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  gCtx.beginPath();
  gCtx.arc(-r * 0.42, -r * 0.4, r * 0.075, 0, Math.PI * 2);
  gCtx.fill();

  gCtx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  gCtx.lineWidth = 1.2;
  gCtx.beginPath();
  gCtx.arc(0, 0, r - 0.6, 0, Math.PI * 2);
  gCtx.stroke();

  // 2. Directional Soft Arena Shadow Sprite
  const dirShadow = document.createElement('canvas');
  dirShadow.width = 72;
  dirShadow.height = 72;
  const dsCtx = dirShadow.getContext('2d')!;
  const dsG = dsCtx.createRadialGradient(36, 36, 5, 36, 36, 35);
  dsG.addColorStop(0, 'rgba(0, 0, 0, 0.44)');
  dsG.addColorStop(0.65, 'rgba(0, 0, 0, 0.22)');
  dsG.addColorStop(1, 'rgba(0, 0, 0, 0)');
  dsCtx.fillStyle = dsG;
  dsCtx.fillRect(0, 0, 72, 72);

  // 3. Tight AO Contact Shadow Sprite
  const aoShadow = document.createElement('canvas');
  aoShadow.width = 64;
  aoShadow.height = 64;
  const aoCtx = aoShadow.getContext('2d')!;
  const aoG = aoCtx.createRadialGradient(32, 32, 3, 32, 32, 31);
  aoG.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
  aoG.addColorStop(1, 'rgba(0, 0, 0, 0)');
  aoCtx.fillStyle = aoG;
  aoCtx.fillRect(0, 0, 64, 64);

  // 4. Pre-rendered Russian Warm Elephant Ivory Sphere Base
  const rusIvory = document.createElement('canvas');
  rusIvory.width = S;
  rusIvory.height = S;
  const riCtx = rusIvory.getContext('2d')!;
  riCtx.translate(half, half);
  const riG = riCtx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.08, 0, 0, r);
  riG.addColorStop(0, '#fffdf7');
  riG.addColorStop(0.55, '#f4ebd6');
  riG.addColorStop(0.88, '#d6c7a5');
  riG.addColorStop(1, '#9c8c69');
  riCtx.fillStyle = riG;
  riCtx.beginPath();
  riCtx.arc(0, 0, r, 0, Math.PI * 2);
  riCtx.fill();

  // 5. Pre-rendered Pool Phenolic White Base
  const poolWhite = document.createElement('canvas');
  poolWhite.width = S;
  poolWhite.height = S;
  const pwCtx = poolWhite.getContext('2d')!;
  pwCtx.translate(half, half);
  const pwG = pwCtx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.08, 0, 0, r);
  pwG.addColorStop(0, '#ffffff');
  pwG.addColorStop(0.68, '#f5f3ea');
  pwG.addColorStop(1, '#cbd5e1');
  pwCtx.fillStyle = pwG;
  pwCtx.beginPath();
  pwCtx.arc(0, 0, r, 0, Math.PI * 2);
  pwCtx.fill();

  return {
    key: `${mode}-${ballRadius}`,
    gloss,
    dirShadow,
    aoShadow,
    rusIvory,
    poolWhite,
  };
}

function drawDiamond3D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  mode: 'pool' | 'russian'
) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.beginPath();
  ctx.moveTo(x, y - (size + 1) * 0.72);
  ctx.lineTo(x + size + 1, y);
  ctx.lineTo(x, y + (size + 1) * 0.72);
  ctx.lineTo(x - size - 1, y);
  ctx.closePath();
  ctx.fill();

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

/**
 * Ultra-fast 3D Sphere Renderer using Pre-Rendered PBR Sprites (ZERO gradient allocations per frame!)
 */
function drawBallFast3D(
  ctx: CanvasRenderingContext2D,
  b: Ball,
  mode: 'pool' | 'russian',
  hq: boolean,
  sprites: BallSprites
) {
  const r = b.radius;
  const spritePad = r * (44 / 42);

  ctx.save();
  ctx.translate(b.x, b.y);

  // 1. Base Material (only striped balls need a clip!)
  if (mode === 'pool' && b.isStripe) {
    ctx.drawImage(sprites.poolWhite, -spritePad, -spritePad, spritePad * 2, spritePad * 2);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.rotate((b.rollX - b.rollY) * 0.28);
    const bandShift = Math.sin(b.rollY * 0.7) * r * 0.16;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.ellipse(0, bandShift, r * 1.1, r * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (mode === 'russian' && b.id !== 0) {
    ctx.drawImage(sprites.rusIvory, -spritePad, -spritePad, spritePad * 2, spritePad * 2);
  } else if (b.id === 0 && mode === 'pool') {
    ctx.drawImage(sprites.poolWhite, -spritePad, -spritePad, spritePad * 2, spritePad * 2);
  } else {
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Pro-Cup Red Measles Spots on Pool Cue Ball / Gold Ring on Russian Burgundy Cue Ball
  if (b.id === 0 && mode === 'pool') {
    ctx.fillStyle = '#dc2626';
    for (let k = 0; k < 3; k++) {
      const ax = b.rollX + k * 2.094;
      const ay = b.rollY + (k === 1 ? 1.1 : k === 2 ? -1.1 : 0);
      const sx = Math.sin(ax) * r * 0.54;
      const sy = Math.cos(ay) * r * 0.54;
      const distSq = (sx * sx + sy * sy) / (r * r);
      if (distSq < 0.6) {
        const tilt = Math.sqrt(Math.max(0.28, 1 - distSq));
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
    const sx = Math.sin(b.rollX) * r * 0.34;
    const sy = Math.cos(b.rollY) * r * 0.34;
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.28, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. Number Medallion with True 3D Spherical Foreshortening (Balls 1..15)
  if (b.id >= 1) {
    const offX = Math.sin(b.rollX) * r * 0.36;
    const offY = Math.cos(b.rollY) * r * 0.34;
    const normDSq = Math.min(0.78, (offX * offX + offY * offY) / (r * r));
    const cosTilt = Math.sqrt(Math.max(0.38, 1 - normDSq * 0.85));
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

  // 4. Stamp Pre-Rendered 3D PBR Phenolic Gloss & Arena Softbox Reflection Sprite!
  if (hq) {
    ctx.drawImage(sprites.gloss, -spritePad, -spritePad, spritePad * 2, spritePad * 2);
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
  ctx.rotate(aimAngle + Math.PI);

  const pullOffset = ballRadius + 9 + pullPower * 95;
  const cueLength = 285;
  const tipHalfW = 2.5;
  const buttHalfW = 6.6;

  // Cast shadow
  const shadowLift = 4.5 + pullPower * 5;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.moveTo(pullOffset + 2, -tipHalfW + shadowLift);
  ctx.lineTo(pullOffset + cueLength + 3, -buttHalfW + shadowLift + 2);
  ctx.lineTo(pullOffset + cueLength + 3, buttHalfW + shadowLift + 2);
  ctx.lineTo(pullOffset + 2, tipHalfW + shadowLift);
  ctx.closePath();
  ctx.fill();

  // Clip 3D Tapered Cylinder Silhouette
  ctx.save();
  ctx.beginPath();
  ctx.arc(pullOffset + 1.5, 0, tipHalfW, Math.PI * 0.5, Math.PI * 1.5);
  ctx.lineTo(pullOffset + cueLength - 3, -buttHalfW);
  ctx.arc(pullOffset + cueLength - 3, 0, buttHalfW, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.lineTo(pullOffset + 1.5, tipHalfW);
  ctx.closePath();
  ctx.clip();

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

  if (hq) {
    if (mode === 'russian') {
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

  ctx.fillStyle = cueSkin.tipColor;
  ctx.fillRect(pullOffset - 1, -buttHalfW, 4.8, buttHalfW * 2);
  ctx.fillStyle = '#3b2314';
  ctx.fillRect(pullOffset + 3.8, -buttHalfW, 1.5, buttHalfW * 2);
  ctx.fillStyle = cueSkin.ferruleColor;
  ctx.fillRect(pullOffset + 5.3, -buttHalfW, 6.5, buttHalfW * 2);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(jointX - 3, -buttHalfW, 8.5, buttHalfW * 2);
  ctx.fillStyle = cueSkin.ringColor;
  ctx.fillRect(jointX - 1.5, -buttHalfW, 5.5, buttHalfW * 2);

  ctx.fillStyle = cueSkin.ringColor;
  ctx.fillRect(pullOffset + cueLength - 9, -buttHalfW, 2.5, buttHalfW * 2);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(pullOffset + cueLength - 6.5, -buttHalfW, 8, buttHalfW * 2);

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
