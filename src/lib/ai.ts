import {
  AIDifficulty,
  Ball,
  MatchState,
  Pocket,
  Spin,
  TableConfig,
  Vector2,
} from '@/types/billiards';
import { isValidBallPlacement } from '@/lib/physics';
import { getPoolBallGroup, hasClearedPoolGroup } from '@/lib/rules';

export interface AIDecision {
  chosenCueBallId: number;
  ballInHandPos: Vector2 | null;
  calledPocket: number | null;
  angleRad: number;
  powerRatio: number;
  spin: Spin;
}

/**
 * Returns an aiming target slightly inside the pocket mouth so shots pass cleanly
 * between cushion jaws instead of clipping a corner knuckle!
 */
function getPocketAimMouth(pocket: Pocket, table: TableConfig): Vector2 {
  const inset = table.mode === 'russian' ? 11 : 9;
  let ax = pocket.x;
  let ay = pocket.y;

  if (pocket.id === 0) {
    ax += inset;
    ay += inset;
  } else if (pocket.id === 1) {
    ay += inset + 5;
  } else if (pocket.id === 2) {
    ax -= inset;
    ay += inset;
  } else if (pocket.id === 3) {
    ax += inset;
    ay -= inset;
  } else if (pocket.id === 4) {
    ay -= inset + 5;
  } else if (pocket.id === 5) {
    ax -= inset;
    ay -= inset;
  }
  return { x: ax, y: ay };
}

function isCorridorClear(
  from: Vector2,
  to: Vector2,
  balls: Ball[],
  ignoreIds: number[],
  clearanceRadius: number
): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const segLen = Math.hypot(dx, dy);
  if (segLen < 1e-4) return true;
  const ux = dx / segLen;
  const uy = dy / segLen;

  for (const b of balls) {
    if (b.pocketed || ignoreIds.includes(b.id)) continue;
    const vx = b.x - from.x;
    const vy = b.y - from.y;
    const proj = vx * ux + vy * uy;
    if (proj <= 0 || proj >= segLen) continue;
    const perpDist = Math.abs(vx * uy - vy * ux);
    if (perpDist < clearanceRadius) {
      return false;
    }
  }
  return true;
}

export function computeAIShot(
  state: MatchState,
  balls: Ball[],
  table: TableConfig,
  wasBallInHand: boolean
): AIDecision {
  if (state.mode === 'pool') {
    return computePoolAIShot(state, balls, table, wasBallInHand);
  }
  return computeRussianAIShot(state, balls, table);
}

function getAngularJitter(difficulty: AIDifficulty, isRussian: boolean): number {
  const maxSpread =
    difficulty === 'easy'
      ? isRussian
        ? 0.025
        : 0.036
      : difficulty === 'medium'
      ? isRussian
        ? 0.0095
        : 0.014
      : isRussian
      ? 0.002
      : 0.0032;
  return (Math.random() * 2 - 1) * maxSpread;
}

function computePoolAIShot(
  state: MatchState,
  balls: Ball[],
  table: TableConfig,
  wasBallInHand: boolean
): AIDecision {
  const aiPlayer = state.players[state.currentPlayer];
  const cue = balls.find((b) => b.id === 0)!;
  const r = table.ballRadius;

  // Break shot
  if (state.isBreakShot) {
    const apex = balls.find((b) => b.id === 1 && !b.pocketed) ?? {
      x: table.footSpotX,
      y: table.playHeight / 2,
    };
    const angle = Math.atan2(apex.y - cue.y + (Math.random() - 0.5) * 4, apex.x - cue.x);
    return {
      chosenCueBallId: 0,
      ballInHandPos: null,
      calledPocket: 0,
      angleRad: angle,
      powerRatio: 0.92,
      spin: { x: 0, y: -0.2 },
    };
  }

  const shootingEight =
    !state.isOpenTable && hasClearedPoolGroup(balls, aiPlayer.group);

  const legalTargets = balls.filter((b) => {
    if (b.pocketed || b.id === 0) return false;
    if (shootingEight) return b.id === 8;
    if (b.id === 8) return false;
    if (state.isOpenTable) return true;
    return getPoolBallGroup(b.id) === aiPlayer.group;
  });

  // If AI has Ball-in-Hand, try placing cue ball right in line with the easiest target -> pocket!
  let placedCuePos: Vector2 | null = null;
  let simCueX = cue.x;
  let simCueY = cue.y;

  if (wasBallInHand && legalTargets.length > 0) {
    let bestBIHScore = -Infinity;
    for (const target of legalTargets) {
      for (const pocket of table.pockets) {
        const mouth = getPocketAimMouth(pocket, table);
        if (!isCorridorClear(target, mouth, balls, [0, target.id], r * 1.98)) continue;

        const tpDist = Math.hypot(mouth.x - target.x, mouth.y - target.y);
        const dirX = (mouth.x - target.x) / (tpDist || 1);
        const dirY = (mouth.y - target.y) / (tpDist || 1);

        for (const backDist of [110, 155, 80, 200]) {
          const candX = target.x - dirX * backDist;
          const candY = target.y - dirY * backDist;
          if (
            isValidBallPlacement(
              candX,
              candY,
              0,
              balls,
              table,
              state.ballInHandKitchenOnly
            ) &&
            isCorridorClear(
              { x: candX, y: candY },
              target,
              balls,
              [0, target.id],
              r * 2.02
            )
          ) {
            const score = 1000 - tpDist;
            if (score > bestBIHScore) {
              bestBIHScore = score;
              placedCuePos = { x: candX, y: candY };
            }
          }
        }
      }
    }

    if (!placedCuePos) {
      // Fallback safe placement
      for (let tries = 0; tries < 40; tries++) {
        const rx = r * 3 + Math.random() * (table.playWidth - r * 6);
        const ry = r * 3 + Math.random() * (table.playHeight - r * 6);
        if (isValidBallPlacement(rx, ry, 0, balls, table, state.ballInHandKitchenOnly)) {
          placedCuePos = { x: rx, y: ry };
          break;
        }
      }
    }

    if (placedCuePos) {
      simCueX = placedCuePos.x;
      simCueY = placedCuePos.y;
    }
  }

  // Evaluate all direct shots (simCue -> ghost -> target -> pocket)
  interface Candidate {
    angle: number;
    power: number;
    pocketId: number;
    score: number;
    spin: Spin;
  }

  const candidates: Candidate[] = [];
  const cueOrigin = { x: simCueX, y: simCueY };

  for (const target of legalTargets) {
    for (const pocket of table.pockets) {
      const mouth = getPocketAimMouth(pocket, table);
      const tpx = mouth.x - target.x;
      const tpy = mouth.y - target.y;
      const tpDist = Math.hypot(tpx, tpy);
      if (tpDist < 1) continue;

      const pDirX = tpx / tpDist;
      const pDirY = tpy / tpDist;

      const ghost: Vector2 = {
        x: target.x - pDirX * (r * 2),
        y: target.y - pDirY * (r * 2),
      };

      // Ghost ball must be inside table rails
      if (
        ghost.x < r ||
        ghost.x > table.playWidth - r ||
        ghost.y < r ||
        ghost.y > table.playHeight - r
      ) {
        continue;
      }

      const cgx = ghost.x - cueOrigin.x;
      const cgy = ghost.y - cueOrigin.y;
      const cgDist = Math.hypot(cgx, cgy);
      if (cgDist < r * 1.2) continue;

      const cDirX = cgx / cgDist;
      const cDirY = cgy / cgDist;

      // Cut alignment: 1.0 = dead straight, 0 = 90 degree thin cut
      const cutCos = cDirX * pDirX + cDirY * pDirY;
      if (cutCos < 0.25) continue;

      if (!isCorridorClear(cueOrigin, ghost, balls, [0, target.id], r * 2.02)) continue;
      if (!isCorridorClear(target, mouth, balls, [0, target.id], r * 1.98)) continue;

      const score = cutCos * 420 - cgDist * 0.22 - tpDist * 0.35;
      const idealPower = Math.min(
        0.82,
        Math.max(0.32, (cgDist + tpDist * 1.15) / (table.playWidth * 1.05) + (1 - cutCos) * 0.22)
      );

      const smartSpin: Spin =
        state.aiDifficulty === 'hard'
          ? { x: 0, y: cutCos > 0.85 ? -0.45 : 0.2 }
          : { x: 0, y: 0 };

      candidates.push({
        angle: Math.atan2(cgy, cgx),
        power: idealPower,
        pocketId: pocket.id,
        score,
        spin: smartSpin,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  if (candidates.length > 0) {
    const pickIdx =
      state.aiDifficulty === 'easy' && candidates.length > 1 && Math.random() < 0.35
        ? 1
        : 0;
    const chosen = candidates[pickIdx];
    const jitter = getAngularJitter(state.aiDifficulty, false);

    return {
      chosenCueBallId: 0,
      ballInHandPos: placedCuePos,
      calledPocket: chosen.pocketId,
      angleRad: chosen.angle + jitter,
      powerRatio: chosen.power,
      spin: chosen.spin,
    };
  }

  // Fallback: hit nearest unobstructed legal ball cleanly so no foul occurs
  for (const target of legalTargets) {
    if (isCorridorClear(cueOrigin, target, balls, [0, target.id], r * 1.95)) {
      const angle = Math.atan2(target.y - cueOrigin.y, target.x - cueOrigin.x);
      // Aim toward closest pocket for 8-ball call
      let nearestPocket = 0;
      let bestPD = Infinity;
      for (const p of table.pockets) {
        const d = Math.hypot(p.x - target.x, p.y - target.y);
        if (d < bestPD) {
          bestPD = d;
          nearestPocket = p.id;
        }
      }
      return {
        chosenCueBallId: 0,
        ballInHandPos: placedCuePos,
        calledPocket: nearestPocket,
        angleRad: angle + getAngularJitter(state.aiDifficulty, false),
        powerRatio: 0.58,
        spin: { x: 0, y: 0 },
      };
    }
  }

  // Last resort bank attempt toward any legal ball
  const fallbackTarget = legalTargets[0] ?? balls.find((b) => !b.pocketed && b.id !== 0)!;
  const fallbackAngle = fallbackTarget
    ? Math.atan2(fallbackTarget.y - cueOrigin.y, fallbackTarget.x - cueOrigin.x)
    : 0;

  return {
    chosenCueBallId: 0,
    ballInHandPos: placedCuePos,
    calledPocket: 0,
    angleRad: fallbackAngle,
    powerRatio: 0.65,
    spin: { x: 0, y: 0 },
  };
}

function computeRussianAIShot(
  state: MatchState,
  balls: Ball[],
  table: TableConfig
): AIDecision {
  const r = table.ballRadius;
  const activeBalls = balls.filter((b) => !b.pocketed);

  if (state.isBreakShot) {
    const cue = activeBalls.find((b) => b.id === 0) ?? activeBalls[0];
    const apex = activeBalls.find((b) => b.id === 1) ?? {
      x: table.footSpotX,
      y: table.playHeight / 2,
    };
    // Classic slight-cut pyramid break or smash break
    const angle = Math.atan2(apex.y - cue.y - r * 0.45, apex.x - cue.x);
    return {
      chosenCueBallId: cue.id,
      ballInHandPos: null,
      calledPocket: null,
      angleRad: angle,
      powerRatio: 0.88,
      spin: { x: 0, y: 0.15 },
    };
  }

  // In Free Pyramid, ANY ball on the table can be chosen as the striker ball!
  interface RusCandidate {
    cueId: number;
    angle: number;
    power: number;
    score: number;
    spin: Spin;
  }

  const candidates: RusCandidate[] = [];

  for (const cueBall of activeBalls) {
    for (const target of activeBalls) {
      if (cueBall.id === target.id) continue;

      // 1. Evaluate "Чужой" (potting target into any strict pocket)
      for (const pocket of table.pockets) {
        const mouth = getPocketAimMouth(pocket, table);
        const tpx = mouth.x - target.x;
        const tpy = mouth.y - target.y;
        const tpDist = Math.hypot(tpx, tpy);
        if (tpDist < 1) continue;

        const pDirX = tpx / tpDist;
        const pDirY = tpy / tpDist;

        const ghost: Vector2 = {
          x: target.x - pDirX * (r * 2),
          y: target.y - pDirY * (r * 2),
        };

        if (
          ghost.x < r ||
          ghost.x > table.playWidth - r ||
          ghost.y < r ||
          ghost.y > table.playHeight - r
        ) {
          continue;
        }

        const cgx = ghost.x - cueBall.x;
        const cgy = ghost.y - cueBall.y;
        const cgDist = Math.hypot(cgx, cgy);
        if (cgDist < r * 1.2) continue;

        const cDirX = cgx / cgDist;
        const cDirY = cgy / cgDist;

        const cutCos = cDirX * pDirX + cDirY * pDirY;
        if (cutCos < 0.38) continue; // Strict Russian pockets favor straighter cuts!

        if (!isCorridorClear(cueBall, ghost, balls, [cueBall.id, target.id], r * 2.02)) {
          continue;
        }
        if (!isCorridorClear(target, mouth, balls, [cueBall.id, target.id], r * 2.0)) {
          continue;
        }

        // Russian pockets reward controlled firm-calm speed so jaws don't rattle!
        const idealPower = Math.min(
          0.68,
          Math.max(0.3, (cgDist + tpDist) / (table.playWidth * 1.15) + 0.08)
        );
        const score = cutCos * 500 - tpDist * 0.48 - cgDist * 0.25;

        candidates.push({
          cueId: cueBall.id,
          angle: Math.atan2(cgy, cgx),
          power: idealPower,
          score,
          spin: { x: 0, y: 0.1 },
        });
      }

      // 2. Evaluate "Свояк" (caroming cueBall off target into a pocket!)
      for (const pocket of table.pockets) {
        const mouth = getPocketAimMouth(pocket, table);
        // Estimate tangent line from target toward pocket mouth
        for (const sign of [-1, 1]) {
          // For an elastic ~half-ball hit, tangent direction from ghost to pocket is ~90° to normal
          const gpx = mouth.x - target.x;
          const gpy = mouth.y - target.y;
          const gpDist = Math.hypot(gpx, gpy);
          if (gpDist < r * 3 || gpDist > table.playWidth * 0.55) continue;

          const tangentX = gpx / gpDist;
          const tangentY = gpy / gpDist;
          // Normal is perpendicular to tangent
          const normX = -sign * tangentY;
          const normY = sign * tangentX;

          const ghost: Vector2 = {
            x: target.x - normX * (r * 2),
            y: target.y - normY * (r * 2),
          };
          if (
            ghost.x < r ||
            ghost.x > table.playWidth - r ||
            ghost.y < r ||
            ghost.y > table.playHeight - r
          ) {
            continue;
          }

          const cgx = ghost.x - cueBall.x;
          const cgy = ghost.y - cueBall.y;
          const cgDist = Math.hypot(cgx, cgy);
          if (cgDist < r * 2) continue;

          const cDirX = cgx / cgDist;
          const cDirY = cgy / cgDist;

          // Check ~35-55 degree cut angle for natural elastic svoyak
          const dotN = cDirX * normX + cDirY * normY;
          const dotT = cDirX * tangentX + cDirY * tangentY;
          if (dotN < 0.45 || dotN > 0.85 || dotT < 0.45) continue;

          if (!isCorridorClear(cueBall, ghost, balls, [cueBall.id, target.id], r * 2.02)) {
            continue;
          }
          if (!isCorridorClear(ghost, mouth, balls, [cueBall.id, target.id], r * 2.02)) {
            continue;
          }

          const score = 380 - gpDist * 0.45 - cgDist * 0.25;
          candidates.push({
            cueId: cueBall.id,
            angle: Math.atan2(cgy, cgx),
            power: 0.46,
            score,
            spin: { x: 0, y: 0.15 },
          });
        }
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  if (candidates.length > 0) {
    const pickIdx =
      state.aiDifficulty === 'easy' && candidates.length > 2
        ? Math.floor(Math.random() * Math.min(3, candidates.length))
        : 0;
    const chosen = candidates[pickIdx];
    return {
      chosenCueBallId: chosen.cueId,
      ballInHandPos: null,
      calledPocket: null,
      angleRad: chosen.angle + getAngularJitter(state.aiDifficulty, true),
      powerRatio: chosen.power,
      spin: chosen.spin,
    };
  }

  // Fallback safe rail contact shot
  const c0 = activeBalls[0];
  const t0 = activeBalls[1] ?? activeBalls[0];
  const angle = Math.atan2(t0.y - c0.y, t0.x - c0.x);
  return {
    chosenCueBallId: c0.id,
    ballInHandPos: null,
    calledPocket: null,
    angleRad: angle + getAngularJitter(state.aiDifficulty, true),
    powerRatio: 0.55,
    spin: { x: 0, y: 0 },
  };
}
