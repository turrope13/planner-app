'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Pause,
  RotateCcw,
  Home,
  Trophy,
  Volume2,
  VolumeX,
  Crosshair,
  Sparkles,
  Check,
  X,
  Smartphone,
  Undo2,
  ChevronRight,
  Video,
  Timer,
  Search,
  Zap,
} from 'lucide-react';
import {
  Achievement,
  AIDifficulty,
  Ball,
  ChalkParticle,
  FloatingCallout,
  GameMode,
  GlobalSettings,
  ImpactShockwave,
  MatchState,
  MatchSubMode,
  PocketDropAnim,
  ReplayBallSnapshot,
  Spin,
  Vector2,
} from '@/types/billiards';
import {
  ActiveShotTracker,
  buildShotSummary,
  createRackBalls,
  createTableConfig,
  initiateShot,
  stepPhysicsFrame,
} from '@/lib/physics';
import {
  createInitialMatchState,
  getRemainingGroupBalls,
  hasClearedPoolGroup,
  resolveCompletedShot,
} from '@/lib/rules';
import {
  createChallengeBalls,
  getChallengesForMode,
} from '@/lib/challenges';
import {
  getActiveClothSkin,
  getActiveCueSkin,
} from '@/lib/customization';
import { computeAIShot } from '@/lib/ai';
import { soundEngine } from '@/lib/sound';
import BilliardsCanvas from '@/components/BilliardsCanvas';
import { Badge3D, MiniBall3D } from '@/components/Graphics3D';

interface GameMatchViewProps {
  mode: GameMode;
  subMode: MatchSubMode;
  aiDifficulty: AIDifficulty;
  challengeId?: string;
  onSelectChallenge?: (challengeId: string) => void;
  tournamentMeta?: { opponentName: string; stageLabel: string };
  onReturnToTournament?: () => void;
  settings: GlobalSettings;
  onUpdateSettings: (next: GlobalSettings) => void;
  isRotated90: boolean;
  onExitToModeMenu: () => void;
  onExitToMainHub: () => void;
}

const POOL_MINI_COLORS: Record<number, string> = {
  1: '#f5b800',
  2: '#1756d4',
  3: '#dc2626',
  4: '#6d28d9',
  5: '#ea580c',
  6: '#15803d',
  7: '#7f1d1d',
  8: '#171717',
  9: '#f5b800',
  10: '#1756d4',
  11: '#dc2626',
  12: '#6d28d9',
  13: '#ea580c',
  14: '#15803d',
  15: '#7f1d1d',
};

export default function GameMatchView({
  mode,
  subMode,
  aiDifficulty,
  challengeId,
  onSelectChallenge,
  tournamentMeta,
  onReturnToTournament,
  settings,
  onUpdateSettings,
  isRotated90,
  onExitToModeMenu,
  onExitToMainHub,
}: GameMatchViewProps) {
  const clothSkin = useMemo(() => getActiveClothSkin(mode), [mode]);
  const cueSkin = useMemo(() => getActiveCueSkin(mode), [mode]);
  const table = useMemo(
    () => createTableConfig(mode, clothSkin),
    [mode, clothSkin]
  );

  const challengeLevel = useMemo(() => {
    if (subMode !== 'challenge') return undefined;
    const all = getChallengesForMode(mode);
    return all.find((c) => c.id === challengeId) ?? all[0];
  }, [mode, subMode, challengeId]);

  const ballsRef = useRef<Ball[]>(
    challengeLevel
      ? createChallengeBalls(challengeLevel, table)
      : createRackBalls(table)
  );
  const dropAnimsRef = useRef<PocketDropAnim[]>([]);
  const calloutsRef = useRef<FloatingCallout[]>([]);
  const particlesRef = useRef<ChalkParticle[]>([]);
  const shockwavesRef = useRef<ImpactShockwave[]>([]);
  const cameraShakeRef = useRef<number>(0);
  const clutchFocusRef = useRef<{
    active: boolean;
    x: number;
    y: number;
  } | null>(null);
  const [isClutchSlowMo, setIsClutchSlowMo] = useState<boolean>(false);

  // Instant Replay recording & playback state
  const currentShotFramesRef = useRef<ReplayBallSnapshot[][]>([]);
  const [lastPotReplay, setLastPotReplay] = useState<
    ReplayBallSnapshot[][] | null
  >(null);
  const [isReplaying, setIsReplaying] = useState(false);

  // Undo snapshot for Practice mode
  const [practiceUndo, setPracticeUndo] = useState<{
    balls: Ball[];
    state: MatchState;
  } | null>(null);

  const [matchState, setMatchState] = useState<MatchState>(() =>
    createInitialMatchState(
      mode,
      subMode,
      aiDifficulty,
      challengeLevel,
      tournamentMeta
    )
  );
  const matchStateRef = useRef<MatchState>(matchState);
  matchStateRef.current = matchState;

  const [aimAngle, setAimAngle] = useState<number>(0);
  const aimAngleRef = useRef<number>(0);
  aimAngleRef.current = aimAngle;

  const [pullPower, setPullPower] = useState<number>(0);
  const [powerCancelZone, setPowerCancelZone] = useState<boolean>(false);
  const [spin, setSpin] = useState<Spin>({ x: 0, y: 0 });
  const spinRef = useRef<Spin>(spin);
  spinRef.current = spin;

  const [showSpinModal, setShowSpinModal] = useState<boolean>(false);
  const [showPauseModal, setShowPauseModal] = useState<boolean>(false);
  const [wheelOffset, setWheelOffset] = useState<number>(0);
  const [renderTrigger, setRenderTrigger] = useState<number>(0);
  const [blitzTimeLeft, setBlitzTimeLeft] = useState<number>(
    mode === 'pool' ? 90 : 120
  );
  const [blitzDeltaBadge, setBlitzDeltaBadge] = useState<{
    delta: number;
    key: number;
  } | null>(null);

  // Toast queue for unlocked achievements during match
  const [toastQueue, setToastQueue] = useState<Achievement[]>([]);

  const activeShotRef = useRef<ActiveShotTracker | null>(null);

  const enqueueToasts = useCallback((unlocked: Achievement[]) => {
    if (unlocked.length === 0) return;
    soundEngine.playAchievementUnlock();
    setToastQueue((prev) => [...prev, ...unlocked]);
  }, []);

  // Auto-dismiss oldest toast every 4.2s
  useEffect(() => {
    if (toastQueue.length === 0) return;
    const timer = setTimeout(() => {
      setToastQueue((prev) => prev.slice(1));
    }, 4200);
    return () => clearTimeout(timer);
  }, [toastQueue]);

  // Live Blitz Time-Attack Countdown Timer
  useEffect(() => {
    if (subMode !== 'blitz') return;
    if (showPauseModal || isReplaying || matchState.phase === 'match_over') {
      return;
    }

    const interval = setInterval(() => {
      setBlitzTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(interval);
  }, [subMode, showPauseModal, isReplaying, matchState.phase]);

  // Trigger Blitz Match-Over once timer hits 0 and no balls are currently rolling
  useEffect(() => {
    if (
      subMode === 'blitz' &&
      blitzTimeLeft <= 0 &&
      matchState.phase !== 'shooting' &&
      matchState.phase !== 'match_over'
    ) {
      soundEngine.playMatchEnd(true);
      setMatchState((prev) => ({
        ...prev,
        phase: 'match_over',
        winner: 0,
        winReason: `Время вышло! Итоговый счёт блица: ${prev.blitzScore ?? 0} очков`,
      }));
    }
  }, [subMode, blitzTimeLeft, matchState.phase]);

  // Auto-point cue toward nearest legal ball at start of human turn
  const autoOrientAimToBestBall = useCallback(
    (state: MatchState, balls: Ball[]) => {
      const cue = balls.find((b) => b.id === state.cueBallId && !b.pocketed);
      if (!cue) return;

      if (state.isBreakShot) {
        const apex = balls.find((b) => b.id === 1 && !b.pocketed);
        if (apex) {
          setAimAngle(Math.atan2(apex.y - cue.y, apex.x - cue.x));
          return;
        }
      }

      const activePlayer = state.players[state.currentPlayer];
      const shootingEight =
        state.mode === 'pool' &&
        !state.isOpenTable &&
        hasClearedPoolGroup(balls, activePlayer.group);

      let bestBall: Ball | null = null;
      let bestDist = Infinity;

      for (const b of balls) {
        if (b.pocketed || b.id === cue.id) continue;
        if (state.mode === 'pool') {
          if (shootingEight && b.id !== 8) continue;
          if (!shootingEight && b.id === 8) continue;
          if (!state.isOpenTable && !shootingEight) {
            const isSolid = b.id >= 1 && b.id <= 7;
            if (activePlayer.group === 'solids' && !isSolid) continue;
            if (activePlayer.group === 'stripes' && isSolid) continue;
          }
        }
        const d = Math.hypot(b.x - cue.x, b.y - cue.y);
        if (d < bestDist) {
          bestDist = d;
          bestBall = b;
        }
      }

      if (bestBall) {
        setAimAngle(Math.atan2(bestBall.y - cue.y, bestBall.x - cue.x));
      }
    },
    []
  );

  // Re-initialize when challengeLevel changes (e.g. "Следующее испытание")
  useEffect(() => {
    activeShotRef.current = null;
    dropAnimsRef.current = [];
    calloutsRef.current = [];
    particlesRef.current = [];
    setPracticeUndo(null);
    const nextBalls = challengeLevel
      ? createChallengeBalls(challengeLevel, table)
      : createRackBalls(table);
    ballsRef.current = nextBalls;
    const fresh = createInitialMatchState(
      mode,
      subMode,
      aiDifficulty,
      challengeLevel,
      tournamentMeta
    );
    setMatchState(fresh);
    setBlitzTimeLeft(mode === 'pool' ? 90 : 120);
    setBlitzDeltaBadge(null);
    setLastPotReplay(null);
    setIsReplaying(false);
    setPullPower(0);
    setSpin({ x: 0, y: 0 });
    autoOrientAimToBestBall(fresh, nextBalls);
    setRenderTrigger((n) => n + 1);
  }, [
    challengeLevel,
    tournamentMeta,
    table,
    mode,
    subMode,
    aiDifficulty,
    autoOrientAimToBestBall,
  ]);

  // Restart / Rematch handler
  const handleRestartMatch = useCallback(() => {
    activeShotRef.current = null;
    dropAnimsRef.current = [];
    calloutsRef.current = [];
    particlesRef.current = [];
    shockwavesRef.current = [];
    cameraShakeRef.current = 0;
    clutchFocusRef.current = null;
    setIsClutchSlowMo(false);
    setPracticeUndo(null);
    setLastPotReplay(null);
    setIsReplaying(false);
    setBlitzTimeLeft(mode === 'pool' ? 90 : 120);
    setBlitzDeltaBadge(null);
    const nextBalls = challengeLevel
      ? createChallengeBalls(challengeLevel, table)
      : createRackBalls(table);
    ballsRef.current = nextBalls;
    const fresh = createInitialMatchState(
      mode,
      subMode,
      aiDifficulty,
      challengeLevel,
      tournamentMeta
    );
    setMatchState(fresh);
    autoOrientAimToBestBall(fresh, nextBalls);
    setPullPower(0);
    setSpin({ x: 0, y: 0 });
    setShowPauseModal(false);
    setShowSpinModal(false);
    setRenderTrigger((n) => n + 1);
  }, [
    table,
    mode,
    subMode,
    aiDifficulty,
    challengeLevel,
    tournamentMeta,
    autoOrientAimToBestBall,
  ]);

  const handleUndoPracticeShot = useCallback(() => {
    if (!practiceUndo || matchState.phase === 'shooting') return;
    ballsRef.current = practiceUndo.balls.map((b) => ({ ...b }));
    setMatchState({
      ...practiceUndo.state,
      statusBanner: 'Удар отменён! Попробуйте другую силу или винт',
    });
    setPracticeUndo(null);
    setRenderTrigger((n) => n + 1);
  }, [practiceUndo, matchState.phase]);

  // Execute a shot (called by Human slider release or AI)
  const executeShot = useCallback(
    (
      strikerId: number,
      angle: number,
      powerRatio: number,
      shotSpin: Spin,
      calledPocketOverride?: number | null
    ) => {
      if (subMode === 'practice') {
        setPracticeUndo({
          balls: ballsRef.current.map((b) => ({ ...b })),
          state: {
            ...matchStateRef.current,
            players: [
              { ...matchStateRef.current.players[0] },
              { ...matchStateRef.current.players[1] },
            ],
          },
        });
      }

      const tracker = initiateShot(
        ballsRef.current,
        table,
        strikerId,
        angle,
        powerRatio,
        shotSpin
      );
      if (tracker.particles.length > 0) {
        particlesRef.current.push(...tracker.particles);
        tracker.particles = [];
      }
      if (tracker.shockwaves.length > 0) {
        shockwavesRef.current.push(...tracker.shockwaves);
        tracker.shockwaves = [];
      }
      if (tracker.cameraImpulse > 0) {
        cameraShakeRef.current = Math.max(
          cameraShakeRef.current,
          tracker.cameraImpulse
        );
        tracker.cameraImpulse = 0;
      }
      clutchFocusRef.current = null;
      setIsClutchSlowMo(false);
      currentShotFramesRef.current = [
        ballsRef.current.map((b) => ({
          id: b.id,
          x: b.x,
          y: b.y,
          pocketed: b.pocketed,
          rollX: b.rollX,
          rollY: b.rollY,
        })),
      ];
      activeShotRef.current = tracker;

      setMatchState((prev) => ({
        ...prev,
        cueBallId: strikerId,
        calledPocket:
          calledPocketOverride !== undefined
            ? calledPocketOverride
            : prev.calledPocket,
        phase: 'shooting',
      }));
      setPullPower(0);
      setPowerCancelZone(false);
    },
    [table, subMode]
  );

  // Main Deterministic 60Hz Fixed-Timestep Physics Loop when phase === 'shooting'
  useEffect(() => {
    if (matchState.phase !== 'shooting') return;
    let rafId = 0;
    let slowMoFramesUsed = 0;
    const FIXED_DT = 1000 / 60;
    let lastTime = performance.now();
    let accumulator = FIXED_DT; // Step immediately on first frame after shot release

    const finishShot = (tracker: ActiveShotTracker) => {
      clutchFocusRef.current = null;
      setIsClutchSlowMo(false);
      const summary = buildShotSummary(tracker);
      activeShotRef.current = null;

      if (
        summary.pocketedEvents.length > 0 &&
        currentShotFramesRef.current.length > 5
      ) {
        setLastPotReplay([...currentShotFramesRef.current]);
      }

      const { nextState, newlyUnlockedAchievements } = resolveCompletedShot(
        matchStateRef.current,
        ballsRef.current,
        table,
        summary
      );

      setSpin({ x: 0, y: 0 });
      if (
        subMode === 'blitz' &&
        nextState.blitzTimeBonusDelta &&
        nextState.blitzTimeBonusDelta !== 0
      ) {
        const d = nextState.blitzTimeBonusDelta;
        setBlitzTimeLeft((prev) => Math.max(0, prev + d));
        setBlitzDeltaBadge({ delta: d, key: Date.now() });
      }
      setMatchState(nextState);
      setRenderTrigger((n) => n + 1);

      if (newlyUnlockedAchievements.length > 0) {
        enqueueToasts(newlyUnlockedAchievements);
      }

      if (nextState.phase === 'match_over') {
        const won = nextState.winner === 0 || subMode === 'pass_and_play';
        soundEngine.playMatchEnd(won);
      } else if (
        (nextState.phase === 'aiming' || nextState.phase === 'ball_in_hand') &&
        !nextState.players[nextState.currentPlayer].isAI
      ) {
        autoOrientAimToBestBall(nextState, ballsRef.current);
      }
    };

    const tick = (now: number) => {
      const tracker = activeShotRef.current;
      if (!tracker) return;

      const deltaMs = Math.min(64, Math.max(0, now - lastTime));
      lastTime = now;
      accumulator += deltaMs;

      let stillMoving = true;
      let stepsThisFrame = 0;

      while (accumulator >= FIXED_DT && stepsThisFrame < 4) {
        accumulator -= FIXED_DT;
        stepsThisFrame += 1;

        // Detect Cinematic Match-Point Clutch Moment
        let activeClutch: { active: boolean; x: number; y: number } | null = null;
        if (settings.highQualityGraphics && slowMoFramesUsed < 56) {
          const st = matchStateRef.current;
          const curP = st.players[st.currentPlayer];
          const poolOnEight =
            st.mode === 'pool' &&
            !st.isOpenTable &&
            hasClearedPoolGroup(ballsRef.current, curP.group);
          const rusOnMatchBall = st.mode === 'russian' && curP.score === 7;
          const challengeFinalPot =
            st.subMode === 'challenge' &&
            (st.challengePotsCount ?? 0) + 1 >= (challengeLevel?.targetPots ?? 1);

          if (poolOnEight || rusOnMatchBall || challengeFinalPot) {
            for (const b of ballsRef.current) {
              if (b.pocketed) continue;
              if (poolOnEight && b.id !== 8) continue;
              if (challengeFinalPot && b.id === st.cueBallId && st.mode === 'pool') continue;
              const spdSq = b.vx * b.vx + b.vy * b.vy;
              if (spdSq < 0.3025) continue;
              const spd = Math.sqrt(spdSq);
              const ux = b.vx / spd;
              const uy = b.vy / spd;
              for (const pk of table.pockets) {
                const dx = pk.x - b.x;
                const dy = pk.y - b.y;
                const distSq = dx * dx + dy * dy;
                if (distSq > pk.dropRadius * pk.dropRadius && distSq < 7056) {
                  const dist = Math.sqrt(distSq);
                  const align = (dx * ux + dy * uy) / dist;
                  if (align > 0.86) {
                    activeClutch = { active: true, x: pk.x, y: pk.y };
                    break;
                  }
                }
              }
              if (activeClutch) break;
            }
          }
        }

        if (activeClutch) {
          slowMoFramesUsed += 1;
          clutchFocusRef.current = activeClutch;
          setIsClutchSlowMo((prev) => (prev ? prev : true));
        } else if (clutchFocusRef.current) {
          clutchFocusRef.current = null;
          setIsClutchSlowMo((prev) => (prev ? false : prev));
        }

        const timeScale = activeClutch ? 0.28 : 1.0;
        stillMoving = stepPhysicsFrame(
          ballsRef.current,
          table,
          tracker,
          timeScale
        );

        if (currentShotFramesRef.current.length < 520) {
          currentShotFramesRef.current.push(
            ballsRef.current.map((b) => ({
              id: b.id,
              x: b.x,
              y: b.y,
              pocketed: b.pocketed,
              rollX: b.rollX,
              rollY: b.rollY,
            }))
          );
        }
        if (tracker.dropAnims.length > 0) {
          dropAnimsRef.current.push(...tracker.dropAnims);
          tracker.dropAnims = [];
        }
        if (tracker.callouts.length > 0) {
          calloutsRef.current.push(...tracker.callouts);
          tracker.callouts = [];
        }
        if (tracker.particles.length > 0) {
          particlesRef.current.push(...tracker.particles);
          tracker.particles = [];
        }
        if (tracker.shockwaves.length > 0) {
          shockwavesRef.current.push(...tracker.shockwaves);
          tracker.shockwaves = [];
        }
        if (tracker.cameraImpulse > 0) {
          cameraShakeRef.current = Math.max(
            cameraShakeRef.current,
            tracker.cameraImpulse
          );
          tracker.cameraImpulse = 0;
        }

        if (!stillMoving) break;
      }

      if (stillMoving) {
        rafId = requestAnimationFrame(tick);
      } else {
        finishShot(tracker);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    matchState.phase,
    table,
    subMode,
    settings.highQualityGraphics,
    challengeLevel,
    enqueueToasts,
    autoOrientAimToBestBall,
  ]);

  // AI Turn Orchestrator when phase === 'ai_thinking'
  useEffect(() => {
    if (matchState.phase !== 'ai_thinking') return;
    let cancelled = false;

    // Was AI awarded ball-in-hand from previous player's foul?
    const hadFoulInBanner = matchState.statusBanner.includes('Шар в руке');

    const decision = computeAIShot(
      matchState,
      ballsRef.current,
      table,
      hadFoulInBanner
    );

    // Step 1: Show AI selected ball / ball-in-hand placement & start aiming animation
    const t1 = setTimeout(() => {
      if (cancelled) return;
      if (decision.ballInHandPos) {
        const cue = ballsRef.current.find((b) => b.id === 0);
        if (cue) {
          cue.x = decision.ballInHandPos.x;
          cue.y = decision.ballInHandPos.y;
        }
      }
      if (table.mode === 'russian') {
        ballsRef.current.forEach(
          (b) => (b.isCue = b.id === decision.chosenCueBallId)
        );
      }
      setMatchState((prev) => ({
        ...prev,
        cueBallId: decision.chosenCueBallId,
        calledPocket:
          decision.calledPocket !== null ? decision.calledPocket : prev.calledPocket,
        statusBanner:
          table.mode === 'russian' && !prev.isBreakShot
            ? `${prev.players[prev.currentPlayer].name} выбрал биток №${
                decision.chosenCueBallId === 0 ? 'Б' : decision.chosenCueBallId
              } и прицеливается...`
            : `${prev.players[prev.currentPlayer].name} прицеливается...`,
      }));
      setAimAngle(decision.angleRad);
      setSpin(decision.spin);
    }, 450);

    // Step 2: Pull cue back visually
    const t2 = setTimeout(() => {
      if (cancelled) return;
      setPullPower(decision.powerRatio);
    }, 1050);

    // Step 3: Release cue & strike!
    const t3 = setTimeout(() => {
      if (cancelled) return;
      executeShot(
        decision.chosenCueBallId,
        decision.angleRad,
        decision.powerRatio,
        decision.spin,
        decision.calledPocket
      );
    }, 1480);

    return () => {
      cancelled = true;
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [matchState.phase, matchState, table, executeShot]);

  // Instant Replay Playback Loop
  const handleWatchReplay = useCallback(() => {
    if (!lastPotReplay || lastPotReplay.length < 2 || isReplaying) return;
    if (matchState.phase === 'shooting') return;

    const savedLiveBalls = ballsRef.current.map((b) => ({ ...b }));
    setIsReplaying(true);

    let frameIdx = 0;
    let rafId = 0;

    const playFrame = () => {
      if (frameIdx >= lastPotReplay.length) {
        ballsRef.current = savedLiveBalls;
        setIsReplaying(false);
        setRenderTrigger((n) => n + 1);
        return;
      }

      const snap = lastPotReplay[frameIdx];
      const prevSnap = lastPotReplay[Math.max(0, frameIdx - 1)];
      for (const s of snap) {
        const b = ballsRef.current.find((x) => x.id === s.id);
        const ps = prevSnap.find((x) => x.id === s.id);
        if (b) {
          b.vx = ps ? s.x - ps.x : 0;
          b.vy = ps ? s.y - ps.y : 0;
          b.x = s.x;
          b.y = s.y;
          b.pocketed = s.pocketed;
          b.rollX = s.rollX;
          b.rollY = s.rollY;
        }
      }

      frameIdx += 1;
      rafId = requestAnimationFrame(playFrame);
    };

    soundEngine.playCueStrike(0.6, mode);
    rafId = requestAnimationFrame(playFrame);
    return () => cancelAnimationFrame(rafId);
  }, [lastPotReplay, isReplaying, matchState.phase, mode]);

  // Auto-update calledPocket in Pool when aiming at 8-ball toward a pocket (can also tap pocket manually)
  const handleAimChange = useCallback(
    (nextAngle: number) => {
      setAimAngle(nextAngle);
    },
    []
  );

  // Fine-Tune Wheel Touch Handler
  const wheelDragRef = useRef<{
    active: boolean;
    pointerId: number;
    lastCoord: number;
  } | null>(null);

  const getLocalVerticalCoord = (clientX: number, clientY: number) => {
    return isRotated90 ? -clientX : clientY;
  };

  const getLocalHorizontalCoord = (clientX: number, clientY: number) => {
    return isRotated90 ? clientY : clientX;
  };

  const handleWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      matchState.phase !== 'aiming' ||
      matchState.players[matchState.currentPlayer].isAI
    ) {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    wheelDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      lastCoord: getLocalVerticalCoord(e.clientX, e.clientY),
    };
  };

  const handleWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const w = wheelDragRef.current;
    if (!w || !w.active || w.pointerId !== e.pointerId) return;
    const cur = getLocalVerticalCoord(e.clientX, e.clientY);
    const dy = cur - w.lastCoord;
    w.lastCoord = cur;

    // Ultra-fine precision rotation (ideal for Russian Billiards strict pockets!)
    const fineStep = dy * 0.0016 * settings.aimSensitivity;
    setAimAngle((prev) => prev + fineStep);
    setWheelOffset((prev) => (prev + dy) % 24);
    if (Math.abs(dy) >= 1.5) {
      soundEngine.playFineWheelTick();
    }
  };

  const handleWheelUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelDragRef.current?.pointerId === e.pointerId) {
      wheelDragRef.current = null;
    }
  };

  // Power Cue Slider Touch Handler (with pull-to-side cancel gesture!)
  const powerDragRef = useRef<{
    active: boolean;
    pointerId: number;
    startV: number;
    startH: number;
    trackHeight: number;
  } | null>(null);

  const handlePowerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const activePlayer = matchState.players[matchState.currentPlayer];
    if (activePlayer.isAI || matchState.phase !== 'aiming') return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const trackLen = isRotated90 ? rect.width : rect.height;

    powerDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startV: getLocalVerticalCoord(e.clientX, e.clientY),
      startH: getLocalHorizontalCoord(e.clientX, e.clientY),
      trackHeight: Math.max(120, trackLen - 28),
    };
    setPullPower(0.02);
    setPowerCancelZone(false);
  };

  const handlePowerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = powerDragRef.current;
    if (!p || !p.active || p.pointerId !== e.pointerId) return;

    const curV = getLocalVerticalCoord(e.clientX, e.clientY);
    const curH = getLocalHorizontalCoord(e.clientX, e.clientY);
    const pullPx = Math.max(0, curV - p.startV);
    const sidePx = Math.abs(curH - p.startH);

    const ratio = Math.min(1, pullPx / p.trackHeight);
    setPullPower(ratio);
    // Cancel if finger slides sideways > 54px!
    setPowerCancelZone(sidePx > 54);
  };

  const handlePowerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = powerDragRef.current;
    if (!p || !p.active || p.pointerId !== e.pointerId) return;
    powerDragRef.current = null;

    if (powerCancelZone || pullPower < 0.045) {
      setPullPower(0);
      setPowerCancelZone(false);
      return;
    }

    executeShot(
      matchState.cueBallId,
      aimAngleRef.current,
      pullPower,
      spinRef.current
    );
  };

  // Spin Pad Interactive Drag
  const spinPadRef = useRef<HTMLDivElement | null>(null);
  const updateSpinFromPointer = (clientX: number, clientY: number) => {
    const el = spinPadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    let nx = 0;
    let ny = 0;
    if (!isRotated90) {
      nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    } else {
      nx = ((clientY - rect.top) / rect.height) * 2 - 1;
      ny = ((clientX - rect.left) / rect.width) * 2 - 1;
    }
    const mag = Math.hypot(nx, ny);
    if (mag > 0.85) {
      nx = (nx / mag) * 0.85;
      ny = (ny / mag) * 0.85;
    }
    setSpin({ x: Number(nx.toFixed(2)), y: Number(ny.toFixed(2)) });
  };

  const activePlayer = matchState.players[matchState.currentPlayer];
  const isHumanTurn =
    !activePlayer.isAI &&
    (matchState.phase === 'aiming' || matchState.phase === 'ball_in_hand');

  const p0SolidsOrStripes = getRemainingGroupBalls(
    ballsRef.current,
    matchState.players[0].group
  );
  const p1SolidsOrStripes = getRemainingGroupBalls(
    ballsRef.current,
    matchState.players[1].group
  );

  const shootingEightNow =
    mode === 'pool' &&
    !matchState.isOpenTable &&
    hasClearedPoolGroup(ballsRef.current, activePlayer.group);

  return (
    <div className="relative flex flex-col w-full h-full select-none overflow-hidden bg-black text-white">
      {/* CINEMATIC 3D BILLIARD CLUB ENVIRONMENT BACKDROP + THEATER VIGNETTE (Zero GPU Blur Filter!) */}
      <img
        src={
          mode === 'pool'
            ? '/assets/env-pool-arena-cinematic.jpg'
            : '/assets/env-russian-club-cinematic.jpg'
        }
        alt=""
        className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-45"
      />
      <div
        style={{
          background:
            mode === 'pool'
              ? 'radial-gradient(circle at 50% 52%, rgba(8,24,48,0.42) 0%, rgba(3,7,18,0.90) 78%, rgba(0,0,0,0.97) 100%)'
              : 'radial-gradient(circle at 50% 52%, rgba(12,34,20,0.42) 0%, rgba(6,13,9,0.90) 78%, rgba(0,0,0,0.97) 100%)',
        }}
        className="pointer-events-none absolute inset-0"
      />

      {/* ANAMORPHIC 2.35:1 CINEMA LETTERBOX BARS (Clutch Bullet-Time Slow-Mo & Instant Replay!) */}
      <AnimatePresence>
        {(isClutchSlowMo || isReplaying) && (
          <>
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 22, opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="pointer-events-none absolute top-0 inset-x-0 z-30 bg-black/95 border-b border-amber-400/25"
            />
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 22, opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="pointer-events-none absolute bottom-0 inset-x-0 z-30 bg-black/95 border-t border-amber-400/25 flex items-center justify-center"
            >
              {isClutchSlowMo && (
                <span className="text-[9px] font-black uppercase tracking-[0.25em] text-amber-300 animate-pulse">
                  ● РЕШАЮЩИЙ УДАР • SLOW-MO ●
                </span>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
      {/* ACHIEVEMENT UNLOCKED TOAST BANNER */}
      <AnimatePresence>
        {toastQueue.length > 0 && (
          <motion.div
            key={toastQueue[0].id}
            initial={{ opacity: 0, y: -50, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -40, scale: 0.95 }}
            className="absolute top-2 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-slate-950/95 via-slate-900/95 to-slate-950/95 text-white shadow-[0_12px_34px_rgba(245,158,11,0.45)] border-2 border-amber-400/70 max-w-[92%]"
          >
            <Badge3D theme="gold" size="md" shape="shield">
              <span className="text-xl">{toastQueue[0].icon}</span>
            </Badge3D>
            <div className="leading-tight">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> 3D-Награда открыта!
              </div>
              <div className="text-sm font-black text-white">{toastQueue[0].title}</div>
              <div className="text-[11px] font-medium text-slate-300 line-clamp-1">
                {toastQueue[0].description}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TOP SCORE & PLAYERS HUD — Symmetrical 3-Column Layout */}
      <header className="shrink-0 grid grid-cols-[auto_1fr_auto] items-center gap-2 px-3 h-14 bg-slate-950/90 border-b border-white/12 z-20">
        {/* Left: Uniform 36×36px Square Icon Bar */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowPauseModal(true)}
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 border border-white/10 hover:bg-white/20 active:scale-95 transition"
            title="Пауза / Меню"
          >
            <Pause className="w-4 h-4 text-white" />
          </button>
          <button
            onClick={() =>
              onUpdateSettings({
                ...settings,
                soundEnabled: !settings.soundEnabled,
              })
            }
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 border border-white/10 hover:bg-white/20 active:scale-95 transition"
            title="Звук"
          >
            {settings.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" />
            )}
          </button>
          <button
            onClick={() =>
              onUpdateSettings({
                ...settings,
                forceLandscapeRotate: !settings.forceLandscapeRotate,
              })
            }
            className={`w-9 h-9 flex items-center justify-center rounded-xl border transition active:scale-95 ${
              settings.forceLandscapeRotate
                ? 'bg-amber-500/25 text-amber-300 border-amber-400/50'
                : 'bg-white/10 text-slate-300 border-white/10 hover:bg-white/20'
            }`}
            title="Повернуть экран на 90° (альбомный вид)"
          >
            <Smartphone className="w-4 h-4" />
          </button>
          <button
            onClick={() =>
              onUpdateSettings({
                ...settings,
                showAimMagnifier: !settings.showAimMagnifier,
              })
            }
            className={`w-9 h-9 flex items-center justify-center rounded-xl border transition active:scale-95 ${
              settings.showAimMagnifier
                ? 'bg-sky-500/25 text-sky-300 border-sky-400/50'
                : 'bg-white/10 text-slate-300 border-white/10 hover:bg-white/20'
            }`}
            title="Прицельная лупа 2.8x (Зум точки соударения)"
          >
            <Search className="w-4 h-4" />
          </button>
        </div>

        {/* Center: Symmetrical Players Scoreboard or Blitz Time-Attack HUD */}
        {subMode === 'blitz' ? (
          <div className="flex items-center gap-2 sm:gap-3 justify-center min-w-0">
            <div
              className={`relative h-9 flex items-center gap-1.5 px-3 rounded-xl border font-black text-sm tabular-nums transition ${
                blitzTimeLeft <= 15
                  ? 'bg-red-500/25 border-red-400 text-red-200 animate-pulse'
                  : 'bg-white/10 border-white/15 text-white'
              }`}
            >
              <Timer className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {Math.floor(blitzTimeLeft / 60)}:
                {String(blitzTimeLeft % 60).padStart(2, '0')}
              </span>
              {blitzDeltaBadge && (
                <motion.span
                  key={blitzDeltaBadge.key}
                  initial={{ opacity: 1, y: 0 }}
                  animate={{ opacity: 0, y: -14 }}
                  transition={{ duration: 1.4 }}
                  className={`ml-1 text-[11px] font-black ${
                    blitzDeltaBadge.delta > 0
                      ? 'text-emerald-300'
                      : 'text-red-300'
                  }`}
                >
                  {blitzDeltaBadge.delta > 0
                    ? `+${blitzDeltaBadge.delta}с`
                    : `${blitzDeltaBadge.delta}с`}
                </motion.span>
              )}
            </div>

            <div className="h-9 flex items-center gap-1.5 px-3 rounded-xl bg-amber-500/20 border border-amber-400/40">
              <span className="text-[10px] uppercase font-bold text-amber-200/80">
                Очки
              </span>
              <span className="text-sm sm:text-base font-black text-amber-300 tabular-nums">
                {matchState.blitzScore ?? 0}
              </span>
            </div>

            <div
              className={`h-9 flex items-center gap-1 px-2.5 rounded-xl border text-xs font-black tabular-nums ${
                (matchState.blitzCombo ?? 1) >= 3
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-[0_0_10px_rgba(52,211,153,0.3)]'
                  : 'bg-white/10 border-white/15 text-slate-200'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>x{matchState.blitzCombo ?? 1}</span>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 sm:gap-3 justify-center min-w-0">
            {/* Player 1 Symmetrical Card (Fixed h-11) */}
            <div
              className={`h-11 flex items-center gap-2.5 px-3 rounded-xl border transition min-w-[128px] sm:min-w-[164px] justify-between ${
                matchState.currentPlayer === 0
                  ? mode === 'pool'
                    ? 'bg-sky-500/20 border-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.25)]'
                    : 'bg-emerald-500/20 border-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.25)]'
                  : 'bg-white/5 border-white/10 opacity-75'
              }`}
            >
              <div className="text-left min-w-0">
                <div className="text-xs font-bold flex items-center gap-1.5 leading-none">
                  <span className="truncate">{matchState.players[0].name}</span>
                  {matchState.currentPlayer === 0 && (
                    <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
                  )}
                </div>
                {mode === 'pool' ? (
                  <div className="flex items-center gap-1 mt-1 h-3.5">
                    {matchState.players[0].group === null ? (
                      <span className="text-[10px] text-slate-300 leading-none">
                        Открытый стол
                      </span>
                    ) : p0SolidsOrStripes.length === 0 ? (
                      <span className="text-[10px] font-bold text-amber-300 leading-none">
                        Чёрный №8!
                      </span>
                    ) : (
                      p0SolidsOrStripes.map((id) => (
                        <MiniBall3D
                          key={id}
                          id={id}
                          mode="pool"
                          color={POOL_MINI_COLORS[id]}
                          sizePx={13}
                        />
                      ))
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-0.5 mt-1 h-3.5">
                    {Array.from({ length: 8 }).map((_, idx) => (
                      <MiniBall3D
                        key={idx}
                        mode="russian"
                        pocketed={idx < matchState.players[0].score}
                        sizePx={11}
                      />
                    ))}
                  </div>
                )}
              </div>
              {mode === 'russian' && (
                <div className="w-7 h-7 flex items-center justify-center text-sm font-black rounded-lg bg-black/50 border border-white/10 text-amber-300 tabular-nums shrink-0">
                  {matchState.players[0].score}
                </div>
              )}
            </div>

            {/* Center Matchup Crest / Banner */}
            <div className="hidden md:flex flex-col items-center justify-center text-center px-1.5 min-w-0">
              <span className="text-[10px] uppercase tracking-widest text-white/55 font-bold leading-tight">
                {subMode === 'challenge'
                  ? challengeLevel?.title ?? 'Испытание'
                  : subMode === 'tournament'
                  ? matchState.tournamentStageLabel ?? 'Кубок'
                  : mode === 'pool'
                  ? '8-Ball Пул'
                  : 'Пирамида'}
              </span>
              <span className="text-[11px] font-semibold text-amber-300/95 max-w-[230px] truncate leading-tight mt-0.5">
                {matchState.statusBanner}
              </span>
            </div>

            {/* Player 2 / AI / Tournament / Challenge / Practice Symmetrical Card */}
            {subMode === 'ai' ||
            subMode === 'pass_and_play' ||
            subMode === 'tournament' ? (
              <div
                className={`h-11 flex items-center gap-2.5 px-3 rounded-xl border transition min-w-[128px] sm:min-w-[164px] justify-between ${
                  matchState.currentPlayer === 1
                    ? mode === 'pool'
                      ? 'bg-sky-500/20 border-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.25)]'
                      : 'bg-emerald-500/20 border-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.25)]'
                    : 'bg-white/5 border-white/10 opacity-75'
                }`}
              >
                {mode === 'russian' && (
                  <div className="w-7 h-7 flex items-center justify-center text-sm font-black rounded-lg bg-black/50 border border-white/10 text-amber-300 tabular-nums shrink-0">
                    {matchState.players[1].score}
                  </div>
                )}
                <div className="text-right min-w-0 ml-auto">
                  <div className="text-xs font-bold flex items-center justify-end gap-1.5 leading-none">
                    {matchState.currentPlayer === 1 && (
                      <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
                    )}
                    <span className="truncate">{matchState.players[1].name}</span>
                  </div>
                  {mode === 'pool' ? (
                    <div className="flex items-center justify-end gap-1 mt-1 h-3.5">
                      {matchState.players[1].group === null ? (
                        <span className="text-[10px] text-slate-300 leading-none">
                          Открытый стол
                        </span>
                      ) : p1SolidsOrStripes.length === 0 ? (
                        <span className="text-[10px] font-bold text-amber-300 leading-none">
                          Чёрный №8!
                        </span>
                      ) : (
                        p1SolidsOrStripes.map((id) => (
                          <MiniBall3D
                            key={id}
                            id={id}
                            mode="pool"
                            color={POOL_MINI_COLORS[id]}
                            sizePx={13}
                          />
                        ))
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-end gap-0.5 mt-1 h-3.5">
                      {Array.from({ length: 8 }).map((_, idx) => (
                        <MiniBall3D
                          key={idx}
                          mode="russian"
                          pocketed={idx < matchState.players[1].score}
                          sizePx={11}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : subMode === 'challenge' ? (
              <div className="h-11 px-3.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-xs font-bold text-amber-200 flex items-center gap-2 tabular-nums">
                <span>Ударов: {matchState.challengeShotsLeft ?? 0}</span>
                <span>•</span>
                <span>
                  Цель: {matchState.challengePotsCount ?? 0}/
                  {challengeLevel?.targetPots ?? 1}
                </span>
              </div>
            ) : (
              <div className="h-11 px-3.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-xs font-semibold text-amber-200 flex items-center">
                Свободная тренировка
              </div>
            )}
          </div>
        )}

        {/* Right: Uniform Height Quick Action Badges & Restart Button */}
        <div className="flex items-center justify-end gap-1.5">
          {lastPotReplay &&
            !isReplaying &&
            matchState.phase !== 'shooting' &&
            matchState.phase !== 'ai_thinking' && (
              <button
                onClick={handleWatchReplay}
                className="h-9 flex items-center gap-1.5 px-2.5 rounded-xl bg-red-500/20 border border-red-400/50 text-[11px] font-bold text-red-200 hover:bg-red-500/30 active:scale-95 transition"
                title="Посмотреть повтор последнего результативного удара"
              >
                <Video className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span className="hidden lg:inline">Повтор</span>
              </button>
            )}
          {subMode === 'practice' && practiceUndo && (
            <button
              onClick={handleUndoPracticeShot}
              className="h-9 flex items-center gap-1.5 px-2.5 rounded-xl bg-amber-400/20 border border-amber-400/50 text-[11px] font-bold text-amber-200 hover:bg-amber-400/30 active:scale-95 transition"
              title="Вернуть позицию до удара"
            >
              <Undo2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Отмена</span>
            </button>
          )}
          {shootingEightNow && (
            <button
              onClick={() => {
                const nextP = ((matchState.calledPocket ?? 0) + 1) % 6;
                setMatchState((prev) => ({ ...prev, calledPocket: nextP }));
              }}
              className="h-9 flex items-center px-2.5 rounded-xl bg-amber-400/20 border border-amber-400 text-[11px] font-bold text-amber-300 hover:bg-amber-400/30 transition tabular-nums"
            >
              Луза #{(matchState.calledPocket ?? 0) + 1}
            </button>
          )}
          {mode === 'russian' && !matchState.isBreakShot && (
            <div className="hidden sm:flex h-9 items-center gap-1 px-2.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-[11px] text-amber-200 font-semibold tabular-nums">
              Биток: {matchState.cueBallId === 0 ? 'Б' : `№${matchState.cueBallId}`}
            </div>
          )}
          <button
            onClick={handleRestartMatch}
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/10 border border-white/10 hover:bg-white/20 active:scale-95 transition"
            title="Начать партию заново"
          >
            <RotateCcw className="w-4 h-4 text-white/85" />
          </button>
        </div>
      </header>

      {/* Mobile compact status ticker */}
      <div className="md:hidden h-6 flex items-center justify-center px-3 bg-slate-950/80 text-[11px] text-amber-200/95 truncate border-b border-white/5">
        {matchState.statusBanner}
      </div>

      {/* MAIN PLAY AREA: Symmetrical [56px Left Sidebar] + [3D Table Canvas] + [56px Right Sidebar] */}
      <div className="flex-1 flex items-center justify-between min-h-0 px-2 sm:px-3 py-1.5 gap-2 sm:gap-3">
        {/* LEFT ANDROID CONTROLS (Exact w-14): Cue Spin Sphere + Micro-Aim Wheel */}
        <div className="shrink-0 flex flex-col items-center justify-center gap-2 h-full max-h-64 py-1 z-10 w-14">
          <div className="flex flex-col items-center gap-1 shrink-0">
            <button
              onClick={() => isHumanTurn && setShowSpinModal(true)}
              disabled={!isHumanTurn}
              className={`group relative w-11 h-11 rounded-full bg-gradient-to-br from-white via-slate-100 to-slate-300 shadow-[0_6px_14px_rgba(0,0,0,0.65)] border-2 border-amber-400/85 flex items-center justify-center transition active:scale-95 ${
                !isHumanTurn ? 'opacity-40' : 'hover:scale-105'
              }`}
              title="Точка удара / Винт (Накат, Оттяжка)"
            >
              <Crosshair className="w-5 h-5 text-slate-400/65" />
              <span
                style={{
                  transform: `translate(${spin.x * 12}px, ${-spin.y * 12}px)`,
                }}
                className="absolute w-2.5 h-2.5 rounded-full bg-red-600 ring-2 ring-white shadow"
              />
            </button>
            <span className="text-[9px] font-extrabold text-white/75 uppercase tracking-wider leading-none">
              ВИНТ
            </span>
          </div>

          {/* Fine-Tune Aim Wheel */}
          <div className="flex flex-col items-center flex-1 min-h-0 w-full">
            <div
              onPointerDown={handleWheelDown}
              onPointerMove={handleWheelMove}
              onPointerUp={handleWheelUp}
              onPointerCancel={handleWheelUp}
              className={`relative flex-1 w-11 rounded-2xl bg-slate-900/95 border border-white/20 shadow-inner overflow-hidden touch-none flex flex-col items-center justify-between py-2 ${
                isHumanTurn && matchState.phase === 'aiming'
                  ? 'cursor-ns-resize'
                  : 'opacity-40 pointer-events-none'
              }`}
              title="Колесо точной микроподстройки угла прицела"
            >
              <div className="absolute inset-0 flex flex-col justify-around pointer-events-none">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <div
                    key={idx}
                    style={{
                      transform: `translateY(${wheelOffset * 0.5}px)`,
                    }}
                    className={`mx-2 h-[2px] rounded-full ${
                      idx === 4 ? 'bg-amber-400 h-[2.5px]' : 'bg-white/25'
                    }`}
                  />
                ))}
              </div>
              <span className="relative z-10 text-[8px] font-bold uppercase text-amber-300/95 bg-slate-950/90 px-1.5 py-0.5 rounded leading-none">
                Точно
              </span>
              <span className="relative z-10 text-[9px] text-white/65 bg-slate-950/90 px-1.5 py-0.5 rounded leading-none">
                ↕
              </span>
            </div>
          </div>
        </div>

        {/* CENTER TABLE CANVAS */}
        <div className="flex-1 h-full min-w-0 min-h-0 flex items-center justify-center">
          <BilliardsCanvas
            ballsRef={ballsRef}
            dropAnimsRef={dropAnimsRef}
            calloutsRef={calloutsRef}
            particlesRef={particlesRef}
            shockwavesRef={shockwavesRef}
            cameraShakeRef={cameraShakeRef}
            clutchFocusRef={clutchFocusRef}
            table={table}
            cueSkin={cueSkin}
            matchState={matchState}
            aimAngle={aimAngle}
            onAimAngleChange={handleAimChange}
            pullPower={pullPower}
            spin={spin}
            settings={settings}
            isRotated90={isRotated90}
            isReplaying={isReplaying}
            onSelectCueBall={(ballId) => {
              ballsRef.current.forEach((b) => (b.isCue = b.id === ballId));
              setMatchState((prev) => ({
                ...prev,
                cueBallId: ballId,
                statusBanner: `Выбран биток: ${
                  ballId === 0 ? 'Цветной шар' : `Шар №${ballId}`
                }. Прицельтесь и нанесите удар!`,
              }));
              autoOrientAimToBestBall(
                { ...matchState, cueBallId: ballId },
                ballsRef.current
              );
            }}
            onSelectCalledPocket={(pocketId) => {
              const pName =
                table.pockets.find((p) => p.id === pocketId)?.name ??
                `Луза #${pocketId + 1}`;
              setMatchState((prev) => ({
                ...prev,
                calledPocket: pocketId,
                statusBanner: `Заказана луза для чёрной 8-ки: ${pName}`,
              }));
            }}
            onConfirmBallInHand={() => {
              setMatchState((prev) => ({
                ...prev,
                phase: 'aiming',
                statusBanner: 'Биток установлен! Прицельтесь и нанесите удар',
              }));
              autoOrientAimToBestBall(matchState, ballsRef.current);
            }}
            renderTrigger={renderTrigger}
          />
        </div>

        {/* RIGHT ANDROID CONTROLS (Exact w-14): Symmetrical Vertical Power Cue Slider */}
        <div className="shrink-0 flex flex-col items-center justify-center h-full max-h-64 py-1 z-10 w-14">
          {matchState.phase === 'ball_in_hand' && !activePlayer.isAI ? (
            <button
              onClick={() => {
                setMatchState((prev) => ({
                  ...prev,
                  phase: 'aiming',
                  statusBanner: 'Биток установлен! Прицельтесь и нанесите удар',
                }));
                autoOrientAimToBestBall(matchState, ballsRef.current);
              }}
              className="flex flex-col items-center justify-center gap-1.5 w-11 py-5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black shadow-lg active:scale-95 transition"
            >
              <Check className="w-6 h-6" />
              <span className="text-[10px] uppercase tracking-tight">Ок</span>
            </button>
          ) : (
            <div className="flex flex-col items-center h-full w-full gap-1.5">
              <div className="h-4 flex items-center justify-center text-[10px] font-black text-amber-300 tabular-nums leading-none">
                {powerCancelZone
                  ? 'ОТМ'
                  : `${Math.round(pullPower * 100)}%`}
              </div>

              <div
                onPointerDown={handlePowerDown}
                onPointerMove={handlePowerMove}
                onPointerUp={handlePowerUp}
                onPointerCancel={handlePowerUp}
                className={`relative flex-1 w-11 rounded-2xl border overflow-hidden touch-none select-none transition ${
                  powerCancelZone
                    ? 'bg-red-950/90 border-red-400'
                    : 'bg-slate-900/95 border-white/20'
                } ${
                  isHumanTurn && matchState.phase === 'aiming'
                    ? 'cursor-grab active:cursor-grabbing'
                    : 'opacity-40 pointer-events-none'
                }`}
                title="Потяните вниз для силы удара (уведите палец вбок для отмены)"
              >
                <div
                  style={{ height: `${Math.round(pullPower * 100)}%` }}
                  className={`absolute top-0 left-0 right-0 transition-none ${
                    powerCancelZone
                      ? 'bg-red-500/40'
                      : pullPower > 0.75
                      ? 'bg-gradient-to-b from-emerald-400 via-amber-400 to-red-500'
                      : pullPower > 0.4
                      ? 'bg-gradient-to-b from-emerald-400 to-amber-400'
                      : 'bg-emerald-400/80'
                  }`}
                />

                <div
                  style={{
                    top: `calc(${Math.min(90, pullPower * 88)}% + 4px)`,
                  }}
                  className={`absolute left-1 right-1 h-5 rounded-lg border shadow-md flex items-center justify-center text-[9px] font-black leading-none ${
                    powerCancelZone
                      ? 'bg-red-500 border-white text-white'
                      : 'bg-gradient-to-r from-amber-300 to-yellow-500 border-amber-900 text-slate-950'
                  }`}
                >
                  {powerCancelZone ? '✕' : 'КИЙ'}
                </div>

                <div className="absolute inset-y-3 right-1 flex flex-col justify-between pointer-events-none">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <span key={idx} className="w-1.5 h-[1.5px] bg-white/35" />
                  ))}
                </div>
              </div>

              <span className="text-[9px] font-extrabold text-white/75 uppercase tracking-wider leading-none">
                Удар ↓
              </span>
            </div>
          )}
        </div>
      </div>

      {/* SPIN ("ВИНТ") INTERACTIVE MODAL */}
      <AnimatePresence>
        {showSpinModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-40 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowSpinModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-white/15 rounded-3xl p-5 max-w-sm w-full shadow-2xl flex flex-col items-center gap-3"
            >
              <div className="flex items-center justify-between w-full">
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-amber-300">
                  Точка удара по битку (Винт)
                </h3>
                <button
                  onClick={() => setShowSpinModal(false)}
                  className="p-1 rounded-lg bg-white/10 hover:bg-white/20"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Interactive Big Cue Ball */}
              <div
                ref={spinPadRef}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateSpinFromPointer(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (e.buttons > 0) {
                    updateSpinFromPointer(e.clientX, e.clientY);
                  }
                }}
                className="relative w-36 h-36 rounded-full bg-gradient-to-br from-white via-slate-100 to-slate-400 shadow-[inset_-8px_-8px_20px_rgba(0,0,0,0.35),0_8px_25px_rgba(0,0,0,0.6)] border-4 border-amber-400/60 cursor-crosshair touch-none flex items-center justify-center"
              >
                {/* Crosshairs */}
                <div className="absolute inset-x-4 h-[1px] bg-slate-400/50 pointer-events-none" />
                <div className="absolute inset-y-4 w-[1px] bg-slate-400/50 pointer-events-none" />
                <span className="absolute top-2 text-[9px] font-bold text-slate-600 pointer-events-none">
                  НАКАТ
                </span>
                <span className="absolute bottom-2 text-[9px] font-bold text-slate-600 pointer-events-none">
                  ОТТЯЖКА
                </span>

                {/* Red tip contact spot */}
                <div
                  style={{
                    transform: `translate(${spin.x * 54}px, ${-spin.y * 54}px)`,
                  }}
                  className="w-5 h-5 rounded-full bg-red-600 ring-2 ring-white shadow-lg pointer-events-none"
                />
              </div>

              {/* Quick Spin Presets */}
              <div className="grid grid-cols-3 gap-1.5 w-full text-xs font-semibold">
                <button
                  onClick={() => setSpin({ x: 0, y: 0.75 })}
                  className="py-1.5 rounded-xl bg-white/10 hover:bg-white/20"
                >
                  ↑ Накат
                </button>
                <button
                  onClick={() => setSpin({ x: 0, y: 0 })}
                  className="py-1.5 rounded-xl bg-amber-500/25 text-amber-300 border border-amber-400/40"
                >
                  • Центр
                </button>
                <button
                  onClick={() => setSpin({ x: 0, y: -0.8 })}
                  className="py-1.5 rounded-xl bg-white/10 hover:bg-white/20"
                >
                  ↓ Оттяжка
                </button>
              </div>

              <button
                onClick={() => setShowSpinModal(false)}
                className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition"
              >
                Применить
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* PAUSE MODAL */}
      <AnimatePresence>
        {showPauseModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-40 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="bg-slate-900 border border-white/15 rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-3"
            >
              <h2 className="text-lg font-black text-center">Пауза</h2>
              <p className="text-xs text-center text-slate-400">
                {mode === 'pool'
                  ? 'Американский пул (Восьмёрка)'
                  : 'Русский бильярд (Свободная пирамида)'}
              </p>

              <div className="space-y-2 pt-1">
                <button
                  onClick={() => setShowPauseModal(false)}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition"
                >
                  Продолжить матч
                </button>
                <button
                  onClick={handleRestartMatch}
                  className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-sm transition flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" /> Начать заново
                </button>
                <button
                  onClick={onExitToModeMenu}
                  className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-sm transition"
                >
                  В меню раздела ({mode === 'pool' ? 'Пул' : 'Русский бильярд'})
                </button>
                <button
                  onClick={onExitToMainHub}
                  className="w-full py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 font-bold text-sm transition flex items-center justify-center gap-2"
                >
                  <Home className="w-4 h-4" /> В главный Хаб 2-в-1
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MATCH OVER VICTORY / DEFEAT MODAL (hidden temporarily while Instant Replay plays!) */}
      <AnimatePresence>
        {matchState.phase === 'match_over' && !isReplaying && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-40 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.88, y: 20, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              className="bg-slate-900 border border-amber-400/35 rounded-3xl p-6 max-w-md w-full shadow-2xl text-center space-y-4"
            >
              <img
                src={
                  mode === 'pool'
                    ? '/assets/icon-trophy-pool-3d.png'
                    : '/assets/icon-trophy-russian-3d.png'
                }
                alt="3D Кубок"
                className="w-20 h-20 mx-auto rounded-3xl object-cover border-2 border-amber-300/60 shadow-[0_10px_28px_rgba(245,158,11,0.4)]"
              />

              <div>
                <div className="text-xs uppercase tracking-widest text-amber-300 font-bold">
                  {subMode === 'blitz'
                    ? 'Блиц на время завершён!'
                    : subMode === 'challenge'
                    ? matchState.winner === 0
                      ? 'Испытание пройдено!'
                      : 'Попытка не удалась'
                    : subMode === 'tournament'
                    ? matchState.tournamentStageLabel ?? 'Матч Кубка'
                    : 'Партия завершена'}
                </div>
                <h2 className="text-2xl font-black mt-0.5">
                  {subMode === 'blitz'
                    ? `${matchState.blitzScore ?? 0} очков!`
                    : subMode === 'challenge'
                    ? matchState.winner === 0
                      ? 'Отличный удар!'
                      : 'Попробуйте ещё раз!'
                    : matchState.winner !== null
                    ? `Победитель: ${matchState.players[matchState.winner].name}!`
                    : 'Матч окончен'}
                </h2>
                <p className="text-xs text-slate-300 mt-1">
                  {matchState.winReason}
                </p>
              </div>

              {/* Match mini stats */}
              <div className="grid grid-cols-3 gap-2 bg-black/40 p-3 rounded-2xl border border-white/10 text-xs">
                <div>
                  <div className="text-slate-400 text-[10px]">Лучшая серия</div>
                  <div className="text-base font-black text-amber-300">
                    {matchState.maxRunPlayer0}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 text-[10px]">Точность</div>
                  <div className="text-base font-black text-emerald-400">
                    {matchState.shotsTakenPlayer0 > 0
                      ? `${Math.round(
                          (matchState.successfulPotsPlayer0 /
                            matchState.shotsTakenPlayer0) *
                            100
                        )}%`
                      : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 text-[10px]">Фолы</div>
                  <div className="text-base font-black text-sky-300">
                    {matchState.players[0].fouls}
                  </div>
                </div>
              </div>

              {lastPotReplay && (
                <button
                  onClick={handleWatchReplay}
                  className="w-full py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-200 font-bold text-xs flex items-center justify-center gap-2 transition"
                >
                  <Video className="w-4 h-4 text-red-400" />
                  <span>Смотреть повтор победного удара</span>
                </button>
              )}

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                {subMode === 'tournament' && onReturnToTournament ? (
                  <button
                    onClick={onReturnToTournament}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm transition flex items-center justify-center gap-1.5"
                  >
                    <Trophy className="w-4 h-4" /> В сетку Кубка
                  </button>
                ) : (
                  <>
                    {subMode === 'challenge' &&
                      matchState.winner === 0 &&
                      onSelectChallenge &&
                      (() => {
                        const all = getChallengesForMode(mode);
                        const curIdx = all.findIndex(
                          (c) => c.id === challengeLevel?.id
                        );
                        const nextCh =
                          curIdx >= 0 && curIdx + 1 < all.length
                            ? all[curIdx + 1]
                            : null;
                        if (!nextCh) return null;
                        return (
                          <button
                            onClick={() => onSelectChallenge(nextCh.id)}
                            className="flex-1 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-sm transition flex items-center justify-center gap-1"
                          >
                            <span>Следующее</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        );
                      })()}
                    <button
                      onClick={handleRestartMatch}
                      className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm transition flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-4 h-4" />{' '}
                      {subMode === 'challenge' ? 'Повторить' : 'Реванш'}
                    </button>
                  </>
                )}
                <button
                  onClick={onExitToModeMenu}
                  className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-sm transition"
                >
                  Меню раздела
                </button>
                <button
                  onClick={onExitToMainHub}
                  className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-sm transition flex items-center justify-center"
                  title="Главный Хаб"
                >
                  <Home className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
