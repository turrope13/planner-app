'use client';

import React, { useEffect, useRef } from 'react';
import {
  Ball,
  ChalkParticle,
  CueSkin,
  FloatingCallout,
  GlobalSettings,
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

      ctx.clearRect(0, 0, totalW, totalH);

      // 1. Outer Wood Cabinet Frame with rounded corners
      const frameGrad = ctx.createLinearGradient(0, 0, totalW, totalH);
      frameGrad.addColorStop(0, table.railColorSecondary);
      frameGrad.addColorStop(0.5, table.railColorPrimary);
      frameGrad.addColorStop(1, table.railColorSecondary);

      ctx.fillStyle = frameGrad;
      ctx.beginPath();
      ctx.roundRect(0, 0, totalW, totalH, 26);
      ctx.fill();

      // Subtle outer metallic/wood bevel border
      ctx.strokeStyle =
        table.mode === 'russian'
          ? 'rgba(212, 175, 55, 0.45)'
          : 'rgba(203, 213, 225, 0.35)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Corner & Side Metallic Plates (Chrome for Pool, Brass for Russian)
      ctx.save();
      ctx.fillStyle = table.metalTrimColor;
      for (const p of table.pockets) {
        const px = rw + p.x;
        const py = rw + p.y;
        ctx.beginPath();
        ctx.arc(px, py, p.visualRadius + 9, 0, Math.PI * 2);
        ctx.fill();
      }
      // Restore inner wood edge where playfield sits
      ctx.restore();

      // 2. Baize Cloth Playfield
      ctx.save();
      ctx.translate(rw, rw);

      // Cloth radial gradient (overhead table lamp illumination!)
      const clothGrad = ctx.createRadialGradient(
        pw * 0.5,
        ph * 0.5,
        ph * 0.08,
        pw * 0.5,
        ph * 0.5,
        pw * 0.72
      );
      clothGrad.addColorStop(0, table.clothColorPrimary);
      clothGrad.addColorStop(1, table.clothColorSecondary);

      ctx.fillStyle = clothGrad;
      ctx.fillRect(-14, -14, pw + 28, ph + 28);

      // Cushion Rubber Banks (beveled strips along each cushion segment)
      ctx.fillStyle = table.clothCushionColor;
      for (const seg of table.cushions) {
        ctx.beginPath();
        const dx = seg.bx - seg.ax;
        const dy = seg.by - seg.ay;
        const isHoriz = Math.abs(dx) > Math.abs(dy);
        const depth = 13;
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
        ctx.fill();
      }

      // Inner rail shadow on cloth
      if (settings.highQualityGraphics) {
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.lineWidth = 6;
        ctx.strokeRect(0, 0, pw, ph);
      }

      // Diamond sights on wooden rails
      ctx.fillStyle =
        table.mode === 'pool' ? '#e2e8f0' : '#ebd598';
      const diamondOffset = rw * 0.52;
      for (let i = 1; i <= 7; i++) {
        if (i === 4) continue; // Center pocket
        const sx = (pw / 8) * i;
        drawDiamond(ctx, sx, -diamondOffset, 4);
        drawDiamond(ctx, sx, ph + diamondOffset, 4);
      }
      for (let j = 1; j <= 3; j++) {
        const sy = (ph / 4) * j;
        drawDiamond(ctx, -diamondOffset, sy, 4);
        drawDiamond(ctx, pw + diamondOffset, sy, 4);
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
        // Deep hole
        const pGrad = ctx.createRadialGradient(
          p.x,
          p.y,
          p.visualRadius * 0.15,
          p.x,
          p.y,
          p.visualRadius
        );
        pGrad.addColorStop(0, '#030712');
        pGrad.addColorStop(0.8, '#0f172a');
        pGrad.addColorStop(1, '#1e293b');
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.visualRadius, 0, Math.PI * 2);
        ctx.fill();

        // Russian Pyramid classic woven cord net rim!
        if (table.mode === 'russian') {
          ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.visualRadius - 2.5, 0, Math.PI * 2);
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

      // 6. Ball drop shadows (drawn underneath all balls first)
      if (settings.highQualityGraphics) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        for (const b of balls) {
          if (b.pocketed) continue;
          // Offset slightly away from overhead center lamp
          const ox = ((b.x - pw * 0.5) / pw) * 5 + 2;
          const oy = ((b.y - ph * 0.5) / ph) * 5 + 3;
          ctx.beginPath();
          ctx.arc(b.x + ox, b.y + oy, b.radius * 0.98, 0, Math.PI * 2);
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
            ? 'rgba(248, 113, 113, 0.88)'
            : 'rgba(255, 255, 255, 0.82)';

          // Primary ray from striker to ghost ball
          ctx.save();
          ctx.strokeStyle = linePrimaryColor;
          ctx.lineWidth = 1.8;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.moveTo(prediction.cueStart.x, prediction.cueStart.y);
          ctx.lineTo(prediction.ghostCenter.x, prediction.ghostCenter.y);
          ctx.stroke();
          ctx.setLineDash([]);

          // Ghost ball circle
          ctx.strokeStyle = isIllegalHitWarning
            ? '#ef4444'
            : 'rgba(255, 255, 255, 0.75)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(
            prediction.ghostCenter.x,
            prediction.ghostCenter.y,
            table.ballRadius,
            0,
            Math.PI * 2
          );
          ctx.stroke();

          // Target ball trajectory line
          if (prediction.hitBall && prediction.targetDir && !isIllegalHitWarning) {
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(prediction.hitBall.x, prediction.hitBall.y);
            ctx.lineTo(
              prediction.hitBall.x + prediction.targetDir.x * targetRayLen,
              prediction.hitBall.y + prediction.targetDir.y * targetRayLen
            );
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

          // Draw Tapered Cue Stick behind striker ball
          drawCueStick(
            ctx,
            prediction.cueStart,
            aimAngle,
            pullPower,
            table.ballRadius,
            cueSkin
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

      // TV Broadcast Instant Replay Badge
      if (isReplaying) {
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.beginPath();
        ctx.roundRect(16, 14, 158, 30, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.75)';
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
        ctx.fillText('ПОВТОР УДАРА', 44, 29.5);
        ctx.restore();
      }

      ctx.restore();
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

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
) {
  ctx.beginPath();
  ctx.moveTo(x, y - size * 0.7);
  ctx.lineTo(x + size, y);
  ctx.lineTo(x, y + size * 0.7);
  ctx.lineTo(x - size, y);
  ctx.closePath();
  ctx.fill();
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

  // Clip circle
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  if (mode === 'pool' && b.isStripe) {
    // Ivory base + colored stripe band rotated slightly by roll
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-r, -r, r * 2, r * 2);

    ctx.save();
    ctx.rotate((b.rollX + b.rollY) * 0.25);
    ctx.fillStyle = b.color;
    ctx.fillRect(-r, -r * 0.56, r * 2, r * 1.12);
    ctx.restore();
  } else {
    ctx.fillStyle = b.color;
    ctx.fillRect(-r, -r, r * 2, r * 2);
  }

  // Cue ball red spot (Pool) or subtle burgundy ring (Russian cue ball 0)
  if (b.id === 0 && mode === 'pool') {
    const dotX = Math.sin(b.rollX) * r * 0.38;
    const dotY = Math.cos(b.rollY) * r * 0.38;
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(dotX, dotY, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  // Number medallion for balls 1..15
  if (b.id >= 1) {
    const offX = Math.sin(b.rollX) * r * 0.2;
    const offY = Math.cos(b.rollY) * r * 0.2;

    if (mode === 'pool') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(offX, offY, r * 0.44, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.font = `bold ${Math.round(r * 0.56)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(b.id), offX, offY + 0.5);
    } else {
      // Classic Russian Aramith black ring + serif/bold number on ivory ball
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(offX, offY, r * 0.46, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#111827';
      ctx.font = `700 ${Math.round(r * 0.54)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(b.id), offX, offY + 0.5);
    }
  }

  // 3D Spherical shading + specular highlight
  if (hq) {
    const shadeGrad = ctx.createRadialGradient(
      -r * 0.32,
      -r * 0.32,
      r * 0.1,
      0,
      0,
      r
    );
    shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
    shadeGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0.04)');
    shadeGrad.addColorStop(0.8, 'rgba(0, 0, 0, 0.16)');
    shadeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(-r, -r, r * 2, r * 2);

    // Crisp glossy highlight dot
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.34, r * 0.22, r * 0.14, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawCueStick(
  ctx: CanvasRenderingContext2D,
  cuePos: Vector2,
  aimAngle: number,
  pullPower: number,
  ballRadius: number,
  cueSkin: CueSkin
) {
  ctx.save();
  ctx.translate(cuePos.x, cuePos.y);
  ctx.rotate(aimAngle + Math.PI); // Point backward behind striker ball

  const pullOffset = ballRadius + 9 + pullPower * 95;
  const cueLength = 275;
  const tipHalfW = 2.4;
  const buttHalfW = 6.2;

  // Cue shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.moveTo(pullOffset, -tipHalfW + 4);
  ctx.lineTo(pullOffset + cueLength, -buttHalfW + 5);
  ctx.lineTo(pullOffset + cueLength, buttHalfW + 5);
  ctx.lineTo(pullOffset, tipHalfW + 4);
  ctx.closePath();
  ctx.fill();

  // Chalk tip + ferrule from unlocked CueSkin
  ctx.fillStyle = cueSkin.tipColor;
  ctx.fillRect(pullOffset, -tipHalfW, 4, tipHalfW * 2);
  ctx.fillStyle = cueSkin.ferruleColor;
  ctx.fillRect(pullOffset + 4, -tipHalfW - 0.2, 6, (tipHalfW + 0.2) * 2);

  // Custom shaft stops
  const shaftGrad = ctx.createLinearGradient(
    pullOffset + 10,
    0,
    pullOffset + cueLength,
    0
  );
  shaftGrad.addColorStop(0, cueSkin.shaftStops[0]);
  shaftGrad.addColorStop(0.46, cueSkin.shaftStops[1]);
  shaftGrad.addColorStop(0.54, cueSkin.shaftStops[2]);
  shaftGrad.addColorStop(1, cueSkin.shaftStops[3]);

  ctx.fillStyle = shaftGrad;
  ctx.beginPath();
  ctx.moveTo(pullOffset + 10, -tipHalfW - 0.2);
  ctx.lineTo(pullOffset + cueLength, -buttHalfW);
  ctx.lineTo(pullOffset + cueLength, buttHalfW);
  ctx.lineTo(pullOffset + 10, tipHalfW + 0.2);
  ctx.closePath();
  ctx.fill();

  // Metallic joint ring
  const jointX = pullOffset + cueLength * 0.52;
  ctx.fillStyle = cueSkin.ringColor;
  ctx.fillRect(jointX, -4.4, 5, 8.8);

  ctx.restore();
}
