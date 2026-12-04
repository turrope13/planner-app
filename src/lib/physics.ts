import {
  Ball,
  ChalkParticle,
  ClothSkin,
  CushionSegment,
  FloatingCallout,
  GameMode,
  ImpactShockwave,
  JawCorner,
  Pocket,
  PocketDropAnim,
  PocketedBallEvent,
  ShotSummary,
  Spin,
  TableConfig,
  Vector2,
} from '@/types/billiards';
import { soundEngine } from '@/lib/sound';

const POOL_COLORS: Record<number, { color: string; stripe: boolean }> = {
  0: { color: '#fcfcfc', stripe: false }, // Cue ball
  1: { color: '#f5b800', stripe: false }, // Yellow
  2: { color: '#1756d4', stripe: false }, // Blue
  3: { color: '#dc2626', stripe: false }, // Red
  4: { color: '#6d28d9', stripe: false }, // Purple
  5: { color: '#ea580c', stripe: false }, // Orange
  6: { color: '#15803d', stripe: false }, // Green
  7: { color: '#7f1d1d', stripe: false }, // Maroon
  8: { color: '#171717', stripe: false }, // Black 8-ball
  9: { color: '#f5b800', stripe: true },
  10: { color: '#1756d4', stripe: true },
  11: { color: '#dc2626', stripe: true },
  12: { color: '#6d28d9', stripe: true },
  13: { color: '#ea580c', stripe: true },
  14: { color: '#15803d', stripe: true },
  15: { color: '#7f1d1d', stripe: true },
};

function makeSegment(ax: number, ay: number, bx: number, by: number, inwardRight: boolean): CushionSegment {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  // Normal pointing into the table interior
  const nx = inwardRight ? -dy / len : dy / len;
  const ny = inwardRight ? dx / len : -dx / len;
  return { ax, ay, bx, by, nx, ny };
}

export function createTableConfig(
  mode: GameMode,
  clothSkin?: ClothSkin
): TableConfig {
  if (mode === 'pool') {
    const W = 1000;
    const H = 500;
    const cornerGap = 40; // Forgiving American Pool corner mouth
    const sideGap = 36;
    const dropCorner = 30;
    const dropSide = 28;

    const pockets: Pocket[] = [
      { id: 0, name: 'Верхняя левая', x: 4, y: 4, dropRadius: dropCorner, visualRadius: 27 },
      { id: 1, name: 'Верхняя средняя', x: W / 2, y: -5, dropRadius: dropSide, visualRadius: 25 },
      { id: 2, name: 'Верхняя правая', x: W - 4, y: 4, dropRadius: dropCorner, visualRadius: 27 },
      { id: 3, name: 'Нижняя левая', x: 4, y: H - 4, dropRadius: dropCorner, visualRadius: 27 },
      { id: 4, name: 'Нижняя средняя', x: W / 2, y: H + 5, dropRadius: dropSide, visualRadius: 25 },
      { id: 5, name: 'Нижняя правая', x: W - 4, y: H - 4, dropRadius: dropCorner, visualRadius: 27 },
    ];

    // Cushion segments (playfield goes from 0..W, 0..H)
    const cushions: CushionSegment[] = [
      // Top-left to top-middle
      makeSegment(cornerGap, 0, W / 2 - sideGap, 0, false),
      // Top-middle to top-right
      makeSegment(W / 2 + sideGap, 0, W - cornerGap, 0, false),
      // Bottom-left to bottom-middle
      makeSegment(cornerGap, H, W / 2 - sideGap, H, true),
      // Bottom-middle to bottom-right
      makeSegment(W / 2 + sideGap, H, W - cornerGap, H, true),
      // Left rail
      makeSegment(0, cornerGap, 0, H - cornerGap, true),
      // Right rail
      makeSegment(W, cornerGap, W, H - cornerGap, false),
    ];

    // Rounded pocket jaws
    const jawR = 6;
    const jaws: JawCorner[] = [
      { x: cornerGap, y: -jawR, radius: jawR },
      { x: -jawR, y: cornerGap, radius: jawR },
      { x: W / 2 - sideGap, y: -jawR, radius: jawR },
      { x: W / 2 + sideGap, y: -jawR, radius: jawR },
      { x: W - cornerGap, y: -jawR, radius: jawR },
      { x: W + jawR, y: cornerGap, radius: jawR },

      { x: cornerGap, y: H + jawR, radius: jawR },
      { x: -jawR, y: H - cornerGap, radius: jawR },
      { x: W / 2 - sideGap, y: H + jawR, radius: jawR },
      { x: W / 2 + sideGap, y: H + jawR, radius: jawR },
      { x: W - cornerGap, y: H + jawR, radius: jawR },
      { x: W + jawR, y: H - cornerGap, radius: jawR },
    ];

    return {
      mode: 'pool',
      playWidth: W,
      playHeight: H,
      railWidth: 46,
      ballRadius: 14.2,
      ballMass: 1.0,
      friction: 0.9885,
      restitutionBall: 0.94,
      restitutionCushion: 0.80,
      maxShotSpeed: 26.5,
      headStringX: W * 0.25,
      footSpotX: W * 0.74,
      pockets,
      cushions,
      jaws,
      clothColorPrimary: clothSkin?.primaryColor ?? '#1171b0',
      clothColorSecondary: clothSkin?.secondaryColor ?? '#0a4c7a',
      clothCushionColor: clothSkin?.cushionColor ?? '#09436b',
      clothLineColor: 'rgba(255, 255, 255, 0.28)',
      railColorPrimary: '#231f20',
      railColorSecondary: '#3b3335',
      metalTrimColor: '#cbd5e1',
    };
  } else {
    // RUSSIAN BILLIARDS (Свободная пирамида)
    // Larger table, larger heavier ivory balls, STRICT narrow pockets with tight jaw knuckles!
    const W = 1100;
    const H = 550;
    const cornerGap = 28; // Much tighter than Pool!
    const sideGap = 24;
    const dropCorner = 22.5;
    const dropSide = 21.5;

    const pockets: Pocket[] = [
      { id: 0, name: 'Верхняя левая луза', x: 2, y: 2, dropRadius: dropCorner, visualRadius: 22 },
      { id: 1, name: 'Верхняя средняя луза', x: W / 2, y: -4, dropRadius: dropSide, visualRadius: 20.5 },
      { id: 2, name: 'Верхняя правая луза', x: W - 2, y: 2, dropRadius: dropCorner, visualRadius: 22 },
      { id: 3, name: 'Нижняя левая луза', x: 2, y: H - 2, dropRadius: dropCorner, visualRadius: 22 },
      { id: 4, name: 'Нижняя средняя луза', x: W / 2, y: H + 4, dropRadius: dropSide, visualRadius: 20.5 },
      { id: 5, name: 'Нижняя правая луза', x: W - 2, y: H - 2, dropRadius: dropCorner, visualRadius: 22 },
    ];

    const cushions: CushionSegment[] = [
      makeSegment(cornerGap, 0, W / 2 - sideGap, 0, false),
      makeSegment(W / 2 + sideGap, 0, W - cornerGap, 0, false),
      makeSegment(cornerGap, H, W / 2 - sideGap, H, true),
      makeSegment(W / 2 + sideGap, H, W - cornerGap, H, true),
      makeSegment(0, cornerGap, 0, H - cornerGap, true),
      makeSegment(W, cornerGap, W, H - cornerGap, false),
    ];

    // Strict jaw knuckles ("губки русских луз") — off-center shots rattle between jaws!
    const jawR = 6.5;
    const jaws: JawCorner[] = [
      { x: cornerGap, y: -jawR + 1.5, radius: jawR },
      { x: -jawR + 1.5, y: cornerGap, radius: jawR },
      { x: W / 2 - sideGap, y: -jawR + 1, radius: jawR },
      { x: W / 2 + sideGap, y: -jawR + 1, radius: jawR },
      { x: W - cornerGap, y: -jawR + 1.5, radius: jawR },
      { x: W + jawR - 1.5, y: cornerGap, radius: jawR },

      { x: cornerGap, y: H + jawR - 1.5, radius: jawR },
      { x: -jawR + 1.5, y: H - cornerGap, radius: jawR },
      { x: W / 2 - sideGap, y: H + jawR - 1, radius: jawR },
      { x: W / 2 + sideGap, y: H + jawR - 1, radius: jawR },
      { x: W - cornerGap, y: H + jawR - 1.5, radius: jawR },
      { x: W + jawR - 1.5, y: H - cornerGap, radius: jawR },
    ];

    return {
      mode: 'russian',
      playWidth: W,
      playHeight: H,
      railWidth: 50,
      ballRadius: 15.6, // Heavier, larger 68mm balls relative to pocket throat!
      ballMass: 1.35,
      friction: 0.9892,
      restitutionBall: 0.95,
      restitutionCushion: 0.78,
      maxShotSpeed: 28.0,
      headStringX: W * 0.24,
      footSpotX: W * 0.75,
      pockets,
      cushions,
      jaws,
      clothColorPrimary: clothSkin?.primaryColor ?? '#157a3c',
      clothColorSecondary: clothSkin?.secondaryColor ?? '#0c4f26',
      clothCushionColor: clothSkin?.cushionColor ?? '#0a4220',
      clothLineColor: 'rgba(245, 240, 220, 0.26)',
      railColorPrimary: '#4a1812',
      railColorSecondary: '#6b251b',
      metalTrimColor: '#d4af37', // Classic brass plates!
    };
  }
}

export function createRackBalls(table: TableConfig): Ball[] {
  const r = table.ballRadius;
  const balls: Ball[] = [];

  if (table.mode === 'pool') {
    // Cue ball behind head string
    balls.push({
      id: 0,
      x: table.headStringX * 0.85,
      y: table.playHeight / 2,
      vx: 0,
      vy: 0,
      radius: r,
      color: POOL_COLORS[0].color,
      isStripe: false,
      isCue: true,
      pocketed: false,
      rollX: 0,
      rollY: 0,
      cushionBouncesThisShot: 0,
      hitOtherBallThisShot: false,
    });

    // Official 8-Ball rack order:
    // Row 0 (apex): 1
    // Row 1: 9, 2
    // Row 2: 10, 8 (center!), 3
    // Row 3: 4, 14, 6, 11
    // Row 4 (back corners must be one solid & one stripe): 12, 5, 13, 15, 7
    const rackOrder = [
      [1],
      [9, 2],
      [10, 8, 3],
      [4, 14, 6, 11],
      [12, 5, 13, 15, 7],
    ];

    const rowSpacingX = r * Math.sqrt(3) * 1.008;
    const colSpacingY = r * 2.016;

    for (let row = 0; row < rackOrder.length; row++) {
      const ids = rackOrder[row];
      const startY = table.playHeight / 2 - ((ids.length - 1) * colSpacingY) / 2;
      for (let col = 0; col < ids.length; col++) {
        const id = ids[col];
        const jitterX = (Math.random() - 0.5) * 0.18;
        const jitterY = (Math.random() - 0.5) * 0.18;
        balls.push({
          id,
          x: table.footSpotX + row * rowSpacingX + jitterX,
          y: startY + col * colSpacingY + jitterY,
          vx: 0,
          vy: 0,
          radius: r,
          color: POOL_COLORS[id].color,
          isStripe: POOL_COLORS[id].stripe,
          isCue: false,
          pocketed: false,
          rollX: Math.random() * Math.PI * 2,
          rollY: Math.random() * Math.PI * 2,
          cushionBouncesThisShot: 0,
          hitOtherBallThisShot: false,
        });
      }
    }
  } else {
    // RUSSIAN BILLIARDS:
    // Ball 0 = Dark Crimson/Burgundy cue ball on break behind balkline ("дом")
    balls.push({
      id: 0,
      x: table.headStringX * 0.85,
      y: table.playHeight / 2 + 12, // Slight classic offset for pyramid break!
      vx: 0,
      vy: 0,
      radius: r,
      color: '#8f1426',
      isStripe: false,
      isCue: true,
      pocketed: false,
      rollX: 0,
      rollY: 0,
      cushionBouncesThisShot: 0,
      hitOtherBallThisShot: false,
    });

    // 15 ivory numbered balls in tight pyramid
    const rackOrder = [
      [1],
      [2, 3],
      [4, 5, 6],
      [7, 8, 9, 10],
      [11, 12, 13, 14, 15],
    ];
    const rowSpacingX = r * Math.sqrt(3) * 1.008;
    const colSpacingY = r * 2.016;

    for (let row = 0; row < rackOrder.length; row++) {
      const ids = rackOrder[row];
      const startY = table.playHeight / 2 - ((ids.length - 1) * colSpacingY) / 2;
      for (let col = 0; col < ids.length; col++) {
        const id = ids[col];
        const jitterX = (Math.random() - 0.5) * 0.18;
        const jitterY = (Math.random() - 0.5) * 0.18;
        balls.push({
          id,
          x: table.footSpotX + row * rowSpacingX + jitterX,
          y: startY + col * colSpacingY + jitterY,
          vx: 0,
          vy: 0,
          radius: r,
          color: '#f5efe0', // Authentic Russian Aramith ivory
          isStripe: false,
          isCue: false,
          pocketed: false,
          rollX: Math.random() * Math.PI * 2,
          rollY: Math.random() * Math.PI * 2,
          cushionBouncesThisShot: 0,
          hitOtherBallThisShot: false,
        });
      }
    }
  }

  return balls.sort((a, b) => a.id - b.id);
}

/** Active shot physics runtime tracker */
export interface ActiveShotTracker {
  strikerBallId: number;
  shotDirX: number;
  shotDirY: number;
  shotPowerRatio: number;
  spin: Spin;
  /** Remaining follow/draw spin impulse to release after first ball contact */
  pendingSpinFollow: number;
  pendingSpinSide: number;
  hasStruckFirstBall: boolean;
  firstHitBallId: number | null;
  firstTargetStartPos: Vector2 | null;
  cueStartPos: Vector2;
  totalCushionHits: number;
  pocketedEvents: PocketedBallEvent[];
  ballStartPositions: Map<number, Vector2>;
  dropAnims: PocketDropAnim[];
  callouts: FloatingCallout[];
  particles: ChalkParticle[];
  shockwaves: ImpactShockwave[];
  cameraImpulse: number;
}

export function initiateShot(
  balls: Ball[],
  table: TableConfig,
  strikerId: number,
  angleRad: number,
  powerRatio: number,
  spin: Spin
): ActiveShotTracker {
  const clampedPower = Math.max(0.04, Math.min(1, powerRatio));
  const speed = clampedPower * table.maxShotSpeed;
  const dx = Math.cos(angleRad);
  const dy = Math.sin(angleRad);

  const startMap = new Map<number, Vector2>();
  let cueStart: Vector2 = { x: 0, y: 0 };

  for (const b of balls) {
    b.pocketedThisTurn = false;
    b.cushionBouncesThisShot = 0;
    b.hitOtherBallThisShot = false;
    if (!b.pocketed) {
      startMap.set(b.id, { x: b.x, y: b.y });
    }
    if (b.id === strikerId) {
      cueStart = { x: b.x, y: b.y };
      // Subtle side english squirt (very mild so aiming remains intuitive)
      const squirtAngle = spin.x * 0.012 * clampedPower;
      const cosA = Math.cos(angleRad - squirtAngle);
      const sinA = Math.sin(angleRad - squirtAngle);
      b.vx = cosA * speed;
      b.vy = sinA * speed;
    }
  }

  soundEngine.playCueStrike(clampedPower, table.mode);

  // Spawn blue chalk puff particles at strike point!
  const particles: ChalkParticle[] = [];
  const count = Math.round(4 + clampedPower * 10);
  for (let i = 0; i < count; i++) {
    const spread = (Math.random() - 0.5) * 1.8;
    const pSpeed = (0.4 + Math.random() * 1.6) * (0.5 + clampedPower);
    particles.push({
      x: cueStart.x - dx * table.ballRadius * 0.8,
      y: cueStart.y - dy * table.ballRadius * 0.8,
      vx: Math.cos(angleRad + Math.PI + spread) * pSpeed,
      vy: Math.sin(angleRad + Math.PI + spread) * pSpeed,
      color: Math.random() > 0.35 ? '#38bdf8' : '#e0f2fe',
      alpha: 0.85,
      size: 1.5 + Math.random() * 2,
    });
  }

  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const shockwaves: ImpactShockwave[] = [];
  if (clampedPower >= 0.52) {
    shockwaves.push({
      id: `strike-${nowMs}`,
      x: cueStart.x,
      y: cueStart.y,
      maxRadius: table.ballRadius * (1.8 + clampedPower * 1.6),
      color: table.mode === 'pool' ? '#7dd3fc' : '#fde68a',
      durationMs: 280,
      startedAt: nowMs,
    });
  }

  return {
    strikerBallId: strikerId,
    shotDirX: dx,
    shotDirY: dy,
    shotPowerRatio: clampedPower,
    spin: { ...spin },
    pendingSpinFollow: spin.y * speed * 0.62,
    pendingSpinSide: spin.x * speed * 0.35,
    hasStruckFirstBall: false,
    firstHitBallId: null,
    firstTargetStartPos: null,
    cueStartPos: cueStart,
    totalCushionHits: 0,
    pocketedEvents: [],
    ballStartPositions: startMap,
    dropAnims: [],
    callouts: [],
    particles,
    shockwaves,
    cameraImpulse: clampedPower >= 0.65 ? (clampedPower - 0.55) * 6.2 : 0,
  };
}

function closestPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): Vector2 {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) return { x: ax, y: ay };
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  return { x: ax + t * abx, y: ay + t * aby };
}

/**
 * Advances physics by 1 frame (with 10 sub-steps for high precision).
 * Returns true if any ball is still moving, false when all balls have come to complete rest.
 */
export function stepPhysicsFrame(
  balls: Ball[],
  table: TableConfig,
  tracker: ActiveShotTracker,
  timeScale = 1
): boolean {
  const SUBSTEPS = 8;
  const clampedScale = Math.max(0.15, Math.min(1, timeScale));
  const dt = clampedScale / SUBSTEPS;
  const subFriction = Math.pow(table.friction, dt);
  const spinDecayAfter = Math.pow(0.92, dt * 10);
  const spinDecayBefore = Math.pow(0.996, dt * 10);
  const lowSpeedDragStep = 0.0048 * dt * 10;
  const stopThreshold = 0.055;
  const stopThresholdSq = stopThreshold * stopThreshold;
  const ballLen = balls.length;

  for (let step = 0; step < SUBSTEPS; step++) {
    // 1. Move balls & apply spin progressive curve after contact
    for (let i = 0; i < ballLen; i++) {
      const b = balls[i];
      if (b.pocketed) continue;

      if (b.id === tracker.strikerBallId) {
        if (tracker.hasStruckFirstBall) {
          if (Math.abs(tracker.pendingSpinFollow) > 0.02) {
            const impulse = tracker.pendingSpinFollow * 0.046 * dt * 10;
            b.vx += tracker.shotDirX * impulse;
            b.vy += tracker.shotDirY * impulse;
            tracker.pendingSpinFollow *= spinDecayAfter;
          }
        } else {
          tracker.pendingSpinFollow *= spinDecayBefore;
          tracker.pendingSpinSide *= spinDecayBefore;
        }
      }

      if (b.vx === 0 && b.vy === 0) continue;

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Update visual roll phase
      const invR = 1 / b.radius;
      b.rollX += b.vx * dt * invR;
      b.rollY += b.vy * dt * invR;

      // Cloth friction + crisp rolling drag at low speeds
      b.vx *= subFriction;
      b.vy *= subFriction;
      const speedSq = b.vx * b.vx + b.vy * b.vy;
      if (speedSq > 0 && speedSq < 1.69) {
        const speed = Math.sqrt(speedSq);
        const extraDrag = Math.max(0, (speed - lowSpeedDragStep) / speed);
        b.vx *= extraDrag;
        b.vy *= extraDrag;
      }
    }

    // 2. Check pocket drops & slate throat bevel pull BEFORE cushion bounce
    for (let i = 0; i < ballLen; i++) {
      const b = balls[i];
      if (b.pocketed) continue;
      for (let pIdx = 0; pIdx < table.pockets.length; pIdx++) {
        const pocket = table.pockets[pIdx];
        const dx = pocket.x - b.x;
        const dy = pocket.y - b.y;
        const distSq = dx * dx + dy * dy;
        const bevelR = pocket.dropRadius * 1.28;

        if (distSq < pocket.dropRadius * pocket.dropRadius) {
          const prevX = b.x;
          const prevY = b.y;
          b.pocketed = true;
          b.pocketedThisTurn = true;
          b.vx = 0;
          b.vy = 0;

          const startPos = tracker.ballStartPositions.get(b.id) ?? { x: prevX, y: prevY };
          const travelDist = Math.hypot(pocket.x - startPos.x, pocket.y - startPos.y);
          const cueTravelToPocket = Math.hypot(
            pocket.x - tracker.cueStartPos.x,
            pocket.y - tracker.cueStartPos.y
          );

          const isCue = b.id === tracker.strikerBallId;
          const isFoulScratch =
            table.mode === 'pool' ? isCue : isCue && !b.hitOtherBallThisShot;

          soundEngine.playPocketDrop(isFoulScratch);

          const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
          tracker.dropAnims.push({
            ballId: b.id,
            color: b.color,
            isStripe: Boolean(b.isStripe),
            pocketX: pocket.x,
            pocketY: pocket.y,
            fromX: prevX,
            fromY: prevY,
            radius: b.radius,
            startedAt: nowMs,
          });

          // Floating callout text over pocket!
          let calloutText = `ШАР №${b.id}`;
          let calloutColor = '#fde047';
          if (isFoulScratch) {
            calloutText = 'ФОЛ! БИТОК';
            calloutColor = '#f87171';
          } else if (table.mode === 'russian' && isCue && b.hitOtherBallThisShot) {
            calloutText = 'СВОЯК! +1';
            calloutColor = '#34d399';
          } else if (b.cushionBouncesThisShot > 0) {
            calloutText = 'ДУПЛЕТ!';
            calloutColor = '#38bdf8';
          } else if (table.mode === 'russian') {
            calloutText = 'ЧУЖОЙ! +1';
            calloutColor = '#fbbf24';
          }

          tracker.callouts.push({
            id: `${b.id}-${nowMs}-${Math.random()}`,
            text: calloutText,
            color: calloutColor,
            x: Math.max(60, Math.min(table.playWidth - 60, pocket.x)),
            y: Math.max(36, Math.min(table.playHeight - 24, pocket.y)),
            startedAt: nowMs,
          });

          // Cinematic Pocket Light Flare + Celebratory Ember Burst!
          tracker.shockwaves.push({
            id: `pocket-${b.id}-${nowMs}-${Math.random()}`,
            x: pocket.x,
            y: pocket.y,
            maxRadius: pocket.visualRadius * 2.55,
            color: isFoulScratch ? '#f87171' : calloutColor,
            durationMs: 540,
            startedAt: nowMs,
            isPocketFlare: true,
          });
          const emberCount = isFoulScratch ? 8 : 15;
          for (let ep = 0; ep < emberCount; ep++) {
            const ang = (ep / emberCount) * Math.PI * 2 + Math.random() * 0.4;
            const spd = 0.7 + Math.random() * 2.3;
            tracker.particles.push({
              x: pocket.x,
              y: pocket.y,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              color: isFoulScratch
                ? '#fca5a5'
                : ep % 2 === 0
                ? '#fef08a'
                : calloutColor,
              alpha: 0.95,
              size: 1.6 + Math.random() * 2.1,
            });
          }

          tracker.pocketedEvents.push({
            ballId: b.id,
            pocketId: pocket.id,
            wasCueBall: isCue,
            cushionBounces: b.cushionBouncesThisShot,
            hadBallContact: b.hitOtherBallThisShot,
            shotTravelDistance: Math.max(travelDist, cueTravelToPocket),
          });
          break;
        } else if (distSq < bevelR * bevelR && distSq > 1e-4) {
          // Subtle pocket slate lip gravity pull so balls hanging on pocket brink roll naturally in
          const dist = Math.sqrt(distSq);
          const pull = (1 - dist / bevelR) * 0.055 * dt * 10;
          b.vx += (dx / dist) * pull;
          b.vy += (dy / dist) * pull;
        }
      }
    }

    // 3. Ball-to-ball collisions
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.pocketed) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.pocketed) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius;
        const distSq = dx * dx + dy * dy;

        if (distSq < minDist * minDist && distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;

          // Separate overlapping balls
          const overlap = (minDist - dist) * 0.502;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          // Record contact events
          a.hitOtherBallThisShot = true;
          b.hitOtherBallThisShot = true;

          if (
            !tracker.hasStruckFirstBall &&
            (a.id === tracker.strikerBallId || b.id === tracker.strikerBallId)
          ) {
            tracker.hasStruckFirstBall = true;
            const other = a.id === tracker.strikerBallId ? b : a;
            tracker.firstHitBallId = other.id;
            tracker.firstTargetStartPos = tracker.ballStartPositions.get(other.id) ?? {
              x: other.x,
              y: other.y,
            };
          }

          // Relative velocity along collision normal
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;

          if (velAlongNormal < 0) {
            const e = table.restitutionBall;
            const jImpulse = (-(1 + e) * velAlongNormal) / 2;
            const ix = jImpulse * nx;
            const iy = jImpulse * ny;

            a.vx -= ix;
            a.vy -= iy;
            b.vx += ix;
            b.vy += iy;

            const impactSpeed = Math.abs(velAlongNormal);
            soundEngine.playBallHit(impactSpeed, table.maxShotSpeed, table.mode);

            // Cinematic Collision Shockwave + Micro-Sparks + Camera Impulse on solid impacts
            if (impactSpeed > 3.6) {
              const nowHit = typeof performance !== 'undefined' ? performance.now() : Date.now();
              const cx = (a.x + b.x) * 0.5;
              const cy = (a.y + b.y) * 0.5;
              const ratio = Math.min(1, impactSpeed / table.maxShotSpeed);
              if (impactSpeed > 5.2 && tracker.shockwaves.length < 18) {
                tracker.shockwaves.push({
                  id: `hit-${a.id}-${b.id}-${nowHit}-${Math.random()}`,
                  x: cx,
                  y: cy,
                  maxRadius: a.radius * (1.7 + ratio * 2.1),
                  color: '#fef9c3',
                  durationMs: 240 + ratio * 120,
                  startedAt: nowHit,
                });
              }
              if (impactSpeed > 8.0) {
                tracker.cameraImpulse = Math.max(
                  tracker.cameraImpulse,
                  Math.min(5.2, ratio * 5.8)
                );
              }
              const sparkCnt = Math.min(7, Math.floor(ratio * 8));
              for (let sp = 0; sp < sparkCnt; sp++) {
                const sang = Math.random() * Math.PI * 2;
                const sspd = 0.6 + Math.random() * 2.2 * ratio;
                tracker.particles.push({
                  x: cx,
                  y: cy,
                  vx: Math.cos(sang) * sspd,
                  vy: Math.sin(sang) * sspd,
                  color: sp % 2 === 0 ? '#ffffff' : '#fde68a',
                  alpha: 0.9,
                  size: 1.1 + Math.random() * 1.4,
                });
              }
            }
          }
        }
      }
    }

    // 4. Cushion segment collisions & Pocket Jaw knuckle collisions
    for (const b of balls) {
      if (b.pocketed) continue;

      let hitRailThisSubstep = false;

      // 4a. Straight cushion segments
      for (let sIdx = 0; sIdx < table.cushions.length; sIdx++) {
        const seg = table.cushions[sIdx];
        const cp = closestPointOnSegment(b.x, b.y, seg.ax, seg.ay, seg.bx, seg.by);
        const dx = b.x - cp.x;
        const dy = b.y - cp.y;
        const distSq = dx * dx + dy * dy;

        if (distSq < b.radius * b.radius && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const dotNormal = b.vx * nx + b.vy * ny;
          b.x = cp.x + nx * (b.radius + 0.05);
          b.y = cp.y + ny * (b.radius + 0.05);

          if (dotNormal < 0) {
            const e = table.restitutionCushion;
            b.vx -= (1 + e) * dotNormal * nx;
            b.vy -= (1 + e) * dotNormal * ny;

            if (b.id === tracker.strikerBallId && Math.abs(tracker.pendingSpinSide) > 0.05) {
              const tx = -ny;
              const ty = nx;
              b.vx += tx * tracker.pendingSpinSide * 0.45;
              b.vy += ty * tracker.pendingSpinSide * 0.45;
              tracker.pendingSpinSide *= 0.45;
            }

            hitRailThisSubstep = true;
            soundEngine.playCushionHit(Math.abs(dotNormal), table.maxShotSpeed);
          }
        }
      }

      // 4b. Pocket Jaw knuckles (essential for strict Russian Pyramid pockets!)
      for (let jIdx = 0; jIdx < table.jaws.length; jIdx++) {
        const jaw = table.jaws[jIdx];
        const dx = b.x - jaw.x;
        const dy = b.y - jaw.y;
        const minDist = b.radius + jaw.radius;
        const distSq = dx * dx + dy * dy;

        if (distSq < minDist * minDist && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          b.x = jaw.x + nx * (minDist + 0.05);
          b.y = jaw.y + ny * (minDist + 0.05);

          const dotNormal = b.vx * nx + b.vy * ny;
          if (dotNormal < 0) {
            const jawRestitution = table.mode === 'russian' ? 0.66 : 0.75;
            b.vx -= (1 + jawRestitution) * dotNormal * nx;
            b.vy -= (1 + jawRestitution) * dotNormal * ny;
            hitRailThisSubstep = true;
            soundEngine.playCushionHit(Math.abs(dotNormal), table.maxShotSpeed);
          }
        }
      }

      if (hitRailThisSubstep) {
        tracker.totalCushionHits += 1;
        // Count bank shot bounce if ball is already in motion from a collision or shot
        if (b.hitOtherBallThisShot || b.id === tracker.strikerBallId) {
          b.cushionBouncesThisShot += 1;
        }
      }

      // Safety outer boundary clamp so no ball ever escapes table bounds without pocketing
      const maxOut = b.radius * 1.4;
      if (b.x < -maxOut) {
        b.x = b.radius;
        b.vx = Math.abs(b.vx) * 0.6;
      } else if (b.x > table.playWidth + maxOut) {
        b.x = table.playWidth - b.radius;
        b.vx = -Math.abs(b.vx) * 0.6;
      }
      if (b.y < -maxOut) {
        b.y = b.radius;
        b.vy = Math.abs(b.vy) * 0.6;
      } else if (b.y > table.playHeight + maxOut) {
        b.y = table.playHeight - b.radius;
        b.vy = -Math.abs(b.vy) * 0.6;
      }
    }
  }

  // Check if any ball is still moving
  let anyMoving = false;
  for (let i = 0; i < ballLen; i++) {
    const b = balls[i];
    if (b.pocketed) continue;
    const speedSq = b.vx * b.vx + b.vy * b.vy;
    if (speedSq < stopThresholdSq) {
      b.vx = 0;
      b.vy = 0;
    } else {
      anyMoving = true;
    }
  }

  return anyMoving;
}

export function buildShotSummary(tracker: ActiveShotTracker): ShotSummary {
  return {
    strikerBallId: tracker.strikerBallId,
    firstHitBallId: tracker.firstHitBallId,
    totalCushionHits: tracker.totalCushionHits,
    pocketedEvents: [...tracker.pocketedEvents],
    shotPowerRatio: tracker.shotPowerRatio,
    spinUsed: { ...tracker.spin },
    cueStartPos: { ...tracker.cueStartPos },
    firstTargetStartPos: tracker.firstTargetStartPos
      ? { ...tracker.firstTargetStartPos }
      : null,
  };
}

/**
 * Checks if placing a ball at (x, y) is legal (no overlap with other balls or cushions/pockets).
 */
export function isValidBallPlacement(
  x: number,
  y: number,
  ignoreBallId: number,
  balls: Ball[],
  table: TableConfig,
  kitchenOnly: boolean
): boolean {
  const r = table.ballRadius;
  const margin = r + 2;
  const maxX = kitchenOnly ? table.headStringX - r : table.playWidth - margin;

  if (x < margin || x > maxX || y < margin || y > table.playHeight - margin) {
    return false;
  }

  for (const p of table.pockets) {
    if (Math.hypot(x - p.x, y - p.y) < p.dropRadius + r * 0.6) {
      return false;
    }
  }

  for (const b of balls) {
    if (b.pocketed || b.id === ignoreBallId) continue;
    if (Math.hypot(x - b.x, y - b.y) < r * 2.08) {
      return false;
    }
  }

  return true;
}

/**
 * Finds the nearest free spot to (preferredX, preferredY) to respot a cue ball or penalty ball.
 */
export function findNearestFreeSpot(
  preferredX: number,
  preferredY: number,
  ignoreBallId: number,
  balls: Ball[],
  table: TableConfig,
  kitchenOnly: boolean = false
): Vector2 {
  if (isValidBallPlacement(preferredX, preferredY, ignoreBallId, balls, table, kitchenOnly)) {
    return { x: preferredX, y: preferredY };
  }

  for (let dist = 8; dist < 600; dist += 8) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
      const cx = preferredX + Math.cos(a) * dist;
      const cy = preferredY + Math.sin(a) * dist;
      if (isValidBallPlacement(cx, cy, ignoreBallId, balls, table, kitchenOnly)) {
        return { x: cx, y: cy };
      }
    }
  }

  return { x: table.headStringX * 0.7, y: table.playHeight / 2 };
}

export interface AimPrediction {
  cueStart: Vector2;
  ghostCenter: Vector2;
  hitBall: Ball | null;
  targetDir: Vector2 | null;
  cueDeflectDir: Vector2 | null;
}

/**
 * Sweep-circle raycast from the active striker ball along angleRad to compute
 * exact ghost-ball contact position, target ball path, and cue ball deflection!
 */
export function computeAimPrediction(
  balls: Ball[],
  table: TableConfig,
  strikerId: number,
  angleRad: number,
  spin: Spin
): AimPrediction | null {
  const cue = balls.find((b) => b.id === strikerId && !b.pocketed);
  if (!cue) return null;

  const dx = Math.cos(angleRad);
  const dy = Math.sin(angleRad);
  const rSum = cue.radius * 2;

  let minT = Infinity;
  let hitBall: Ball | null = null;

  // 1. Ray-vs-expanded-circle for every other active ball
  for (const b of balls) {
    if (b.pocketed || b.id === strikerId) continue;
    const ocx = cue.x - b.x;
    const ocy = cue.y - b.y;
    const proj = ocx * dx + ocy * dy;
    const cVal = ocx * ocx + ocy * ocy - rSum * rSum;
    const disc = proj * proj - cVal;
    if (disc >= 0) {
      const t = -proj - Math.sqrt(disc);
      if (t > 0.01 && t < minT) {
        minT = t;
        hitBall = b;
      }
    }
  }

  // 2. Ray-vs-rail bounds
  const r = cue.radius;
  const railCandidates: number[] = [];
  if (dx > 1e-5) railCandidates.push((table.playWidth - r - cue.x) / dx);
  if (dx < -1e-5) railCandidates.push((r - cue.x) / dx);
  if (dy > 1e-5) railCandidates.push((table.playHeight - r - cue.y) / dy);
  if (dy < -1e-5) railCandidates.push((r - cue.y) / dy);

  let railT = Infinity;
  for (const t of railCandidates) {
    if (t > 0.01 && t < railT) railT = t;
  }

  if (railT < minT) {
    minT = railT;
    hitBall = null;
  }

  const ghostCenter = {
    x: cue.x + dx * minT,
    y: cue.y + dy * minT,
  };

  if (!hitBall) {
    // Cushion bounce preview direction
    let rvx = dx;
    let rvy = dy;
    if (Math.abs(ghostCenter.x - r) < 1.5 || Math.abs(ghostCenter.x - (table.playWidth - r)) < 1.5) {
      rvx = -dx;
    }
    if (Math.abs(ghostCenter.y - r) < 1.5 || Math.abs(ghostCenter.y - (table.playHeight - r)) < 1.5) {
      rvy = -dy;
    }
    return {
      cueStart: { x: cue.x, y: cue.y },
      ghostCenter,
      hitBall: null,
      targetDir: null,
      cueDeflectDir: { x: rvx, y: rvy },
    };
  }

  // Normal from ghost ball center to hitBall center
  const nx = (hitBall.x - ghostCenter.x) / rSum;
  const ny = (hitBall.y - ghostCenter.y) / rSum;

  // Tangent direction for cue ball + spin preview!
  const dot = dx * nx + dy * ny;
  let cxDir = dx - dot * nx + nx * spin.y * 0.45;
  let cyDir = dy - dot * ny + ny * spin.y * 0.45;
  const cLen = Math.hypot(cxDir, cyDir) || 1;
  cxDir /= cLen;
  cyDir /= cLen;

  return {
    cueStart: { x: cue.x, y: cue.y },
    ghostCenter,
    hitBall,
    targetDir: { x: nx, y: ny },
    cueDeflectDir: { x: cxDir, y: cyDir },
  };
}
