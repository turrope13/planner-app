import {
  Ball,
  ChallengeLevel,
  GameMode,
  MatchState,
  MatchSubMode,
  PoolGroup,
  ShotSummary,
  TableConfig,
  Achievement,
  AIDifficulty,
} from '@/types/billiards';
import { createRackBalls, findNearestFreeSpot } from '@/lib/physics';
import {
  getChallengesForMode,
  markChallengeCompleted,
} from '@/lib/challenges';
import { recordTournamentMatchResult } from '@/lib/tournament';
import { recordDailyQuestEvent } from '@/lib/daily';
import {
  AchievementMutation,
  loadGlobalSettings,
  loadModeStats,
  saveModeStats,
  updateAchievements,
} from '@/lib/storage';

export function getPoolBallGroup(ballId: number): PoolGroup | 'eight' | 'cue' {
  if (ballId === 0) return 'cue';
  if (ballId === 8) return 'eight';
  if (ballId >= 1 && ballId <= 7) return 'solids';
  return 'stripes';
}

export function hasClearedPoolGroup(balls: Ball[], group: PoolGroup): boolean {
  if (!group) return false;
  for (const b of balls) {
    if (b.pocketed) continue;
    if (group === 'solids' && b.id >= 1 && b.id <= 7) return false;
    if (group === 'stripes' && b.id >= 9 && b.id <= 15) return false;
  }
  return true;
}

export function getRemainingGroupBalls(balls: Ball[], group: PoolGroup): number[] {
  if (!group) return [];
  return balls
    .filter(
      (b) =>
        !b.pocketed &&
        ((group === 'solids' && b.id >= 1 && b.id <= 7) ||
          (group === 'stripes' && b.id >= 9 && b.id <= 15))
    )
    .map((b) => b.id);
}

export function createInitialMatchState(
  mode: GameMode,
  subMode: MatchSubMode,
  aiDifficulty: AIDifficulty,
  challenge?: ChallengeLevel,
  tournamentMeta?: { opponentName: string; stageLabel: string }
): MatchState {
  const diffLabel =
    aiDifficulty === 'easy'
      ? 'ИИ (Лёгкий)'
      : aiDifficulty === 'medium'
      ? 'ИИ (Средний)'
      : 'ИИ (Профи)';

  const gs = loadGlobalSettings();
  const customName = gs.playerName?.trim() || 'Вы';

  const player2Name =
    subMode === 'tournament' && tournamentMeta
      ? tournamentMeta.opponentName
      : subMode === 'ai'
      ? diffLabel
      : subMode === 'pass_and_play'
      ? 'Игрок 2'
      : subMode === 'challenge'
      ? challenge?.title ?? 'Испытание'
      : subMode === 'blitz'
      ? 'Блиц на время'
      : 'Тренировка';

  const banner =
    subMode === 'challenge' && challenge
      ? challenge.description
      : subMode === 'blitz'
      ? mode === 'pool'
        ? 'Пул-Блиц! Забивайте шары подряд для роста комбо и бонусных секунд!'
        : 'Блиц-Пирамида! Бейте любым шаром: +8с за чужого, +12с и x2 очки за «свояка»!'
      : subMode === 'tournament' && tournamentMeta
      ? `${tournamentMeta.stageLabel}: ${customName} против ${tournamentMeta.opponentName}! Ваш разбой`
      : mode === 'pool'
      ? 'Разбой пирамиды! Бейте белым битком из дома'
      : 'Свободная пирамида! Разбой цветным битком из дома';

  const initialCueId =
    subMode === 'challenge' && challenge
      ? challenge.balls.find((b) => b.isCue)?.id ?? 0
      : 0;

  return {
    mode,
    subMode,
    aiDifficulty,
    challengeId: challenge?.id,
    challengeShotsLeft: challenge?.maxShots ?? 0,
    challengePotsCount: 0,
    tournamentStageLabel: tournamentMeta?.stageLabel,
    blitzScore: 0,
    blitzCombo: 1,
    blitzRacksCleared: 0,
    blitzTimeBonusDelta: 0,
    players: [
      {
        index: 0,
        name: subMode === 'pass_and_play' ? 'Игрок 1' : customName,
        isAI: false,
        group: null,
        score: 0,
        fouls: 0,
      },
      {
        index: 1,
        name: player2Name,
        isAI: subMode === 'ai' || subMode === 'tournament',
        group: null,
        score: 0,
        fouls: 0,
      },
    ],
    currentPlayer: 0,
    phase: 'aiming',
    isBreakShot: subMode !== 'challenge',
    isOpenTable: true,
    calledPocket: 0,
    ballInHandKitchenOnly: subMode !== 'challenge',
    cueBallId: initialCueId,
    winner: null,
    winReason: '',
    statusBanner: banner,
    currentRunBalls: 0,
    maxRunPlayer0: 0,
    shotsTakenPlayer0: 0,
    successfulPotsPlayer0: 0,
    consecutiveSpinPotsPlayer0: 0,
    wasDownZeroToSevenPlayer0: false,
    player0UninterruptedBreakAndRun: true,
    player0Visits: 1,
  };
}

function respotBallOnFoot(ball: Ball, balls: Ball[], table: TableConfig) {
  ball.pocketed = false;
  ball.vx = 0;
  ball.vy = 0;
  const spot = findNearestFreeSpot(
    table.footSpotX,
    table.playHeight / 2,
    ball.id,
    balls,
    table,
    false
  );
  ball.x = spot.x;
  ball.y = spot.y;
}

function respotCueInKitchen(cue: Ball, balls: Ball[], table: TableConfig) {
  cue.pocketed = false;
  cue.vx = 0;
  cue.vy = 0;
  const spot = findNearestFreeSpot(
    table.headStringX * 0.75,
    table.playHeight / 2,
    cue.id,
    balls,
    table,
    true
  );
  cue.x = spot.x;
  cue.y = spot.y;
}

function pickNextRussianCueBall(balls: Ball[], preferredId: number): number {
  const preferred = balls.find((b) => b.id === preferredId && !b.pocketed);
  if (preferred) {
    balls.forEach((b) => (b.isCue = b.id === preferred.id));
    return preferred.id;
  }
  const firstActive = balls.find((b) => !b.pocketed);
  if (firstActive) {
    balls.forEach((b) => (b.isCue = b.id === firstActive.id));
    return firstActive.id;
  }
  return 0;
}

export interface ShotResolutionResult {
  nextState: MatchState;
  newlyUnlockedAchievements: Achievement[];
}

export function resolveCompletedShot(
  prevState: MatchState,
  balls: Ball[],
  table: TableConfig,
  summary: ShotSummary
): ShotResolutionResult {
  if (prevState.subMode === 'challenge') {
    return resolveChallengeShot(prevState, balls, summary);
  }
  if (prevState.subMode === 'blitz') {
    return resolveBlitzShot(prevState, balls, table, summary);
  }
  if (prevState.mode === 'pool') {
    return resolvePoolShot(prevState, balls, table, summary);
  }
  return resolveRussianShot(prevState, balls, table, summary);
}

function resolveBlitzShot(
  prevState: MatchState,
  balls: Ball[],
  table: TableConfig,
  summary: ShotSummary
): ShotResolutionResult {
  const state: MatchState = {
    ...prevState,
    players: [{ ...prevState.players[0] }, { ...prevState.players[1] }],
    blitzTimeBonusDelta: 0,
  };

  const isPool = state.mode === 'pool';
  const stats = loadModeStats(state.mode);
  const mutations: AchievementMutation[] = [];

  stats.totalShots += 1;
  state.shotsTakenPlayer0 += 1;
  state.isBreakShot = false;

  const poolCueScratch =
    isPool && summary.pocketedEvents.some((e) => e.ballId === 0);
  const rusPureScratch =
    !isPool &&
    summary.pocketedEvents.some((e) => e.wasCueBall && !e.hadBallContact);
  const missedAll = summary.firstHitBallId === null;

  if (poolCueScratch || rusPureScratch || missedAll) {
    state.players[0].fouls += 1;
    stats.totalFouls += 1;
    state.blitzCombo = 1;
    state.currentRunBalls = 0;
    state.blitzTimeBonusDelta = -8;

    if (isPool) {
      const cue = balls.find((b) => b.id === 0);
      if (cue && cue.pocketed) respotCueInKitchen(cue, balls, table);
      state.phase = 'ball_in_hand';
      state.ballInHandKitchenOnly = false;
    } else {
      for (const ev of summary.pocketedEvents) {
        const b = balls.find((x) => x.id === ev.ballId);
        if (b) respotBallOnFoot(b, balls, table);
      }
      state.cueBallId = pickNextRussianCueBall(balls, state.cueBallId);
      state.phase = 'aiming';
    }

    state.statusBanner = 'Штраф -8 сек! Множитель комбо сброшен до x1';
    saveModeStats(state.mode, stats);
    return { nextState: state, newlyUnlockedAchievements: [] };
  }

  // Valid pots in Blitz
  const validEvents = summary.pocketedEvents.filter((ev) =>
    isPool ? ev.ballId !== 0 : !(ev.wasCueBall && !ev.hadBallContact)
  );

  if (validEvents.length === 0) {
    state.blitzCombo = 1;
    state.currentRunBalls = 0;
    if (!isPool) {
      state.cueBallId = pickNextRussianCueBall(balls, state.cueBallId);
    }
    state.phase = 'aiming';
    state.statusBanner = 'Без забитых шаров — комбо x1. Спешите!';
    saveModeStats(state.mode, stats);
    return { nextState: state, newlyUnlockedAchievements: [] };
  }

  // Score points + time bonus!
  let combo = state.blitzCombo ?? 1;
  let pointsEarned = 0;
  let secondsAdded = 0;
  let svoyakCount = 0;
  let bankCount = 0;

  for (const ev of validEvents) {
    const isSvoyak = !isPool && ev.wasCueBall && ev.hadBallContact;
    if (isSvoyak) {
      svoyakCount += 1;
      pointsEarned += 250 * combo;
      secondsAdded += 12;
    } else {
      pointsEarned += (isPool ? 100 : 120) * combo;
      secondsAdded += isPool ? 6 : 8;
    }
    if (!ev.wasCueBall && ev.cushionBounces > 0) {
      bankCount += 1;
    }
    combo = Math.min(5, combo + 1);
  }

  state.successfulPotsPlayer0 += 1;
  state.currentRunBalls += validEvents.length;
  state.maxRunPlayer0 = Math.max(state.maxRunPlayer0, state.currentRunBalls);
  stats.shotsWithPot += 1;
  stats.totalBallsPocketed += validEvents.length;
  stats.bestRun = Math.max(stats.bestRun, state.maxRunPlayer0);
  stats.svoyaks += svoyakCount;
  stats.bankShots += bankCount;

  // Check if entire rack cleared -> instant fresh pyramid + big bonus!
  const remainingTargetBalls = isPool
    ? balls.filter((b) => b.id !== 0 && !b.pocketed).length
    : balls.filter((b) => !b.pocketed).length;

  let clearedRackNow = false;
  if ((isPool && remainingTargetBalls === 0) || (!isPool && remainingTargetBalls < 2)) {
    clearedRackNow = true;
    pointsEarned += isPool ? 500 : 600;
    secondsAdded += isPool ? 20 : 25;
    state.blitzRacksCleared = (state.blitzRacksCleared ?? 0) + 1;

    const freshBalls = createRackBalls(table);
    balls.splice(0, balls.length, ...freshBalls);
    state.cueBallId = 0;
    state.isBreakShot = true;
  } else if (!isPool) {
    state.cueBallId = pickNextRussianCueBall(balls, state.cueBallId);
  }

  const nextScore = (state.blitzScore ?? 0) + pointsEarned;
  state.blitzScore = nextScore;
  state.blitzCombo = combo;
  state.blitzTimeBonusDelta = secondsAdded;
  state.players[0].score = nextScore;
  state.phase = 'aiming';

  stats.bestBlitzScore = Math.max(stats.bestBlitzScore ?? 0, nextScore);

  state.statusBanner = clearedRackNow
    ? `ПИРАМИДА ЗАЧИЩЕНА! +${pointsEarned} очк. и +${secondsAdded} сек! Новая пирамида на столе!`
    : `+${pointsEarned} очк. (+${secondsAdded} сек) • Комбо x${combo}!`;

  // Achievements & Daily Quests for Blitz
  if (isPool) {
    mutations.push({ id: 'pool_50_balls', type: 'increment', amount: validEvents.length });
    mutations.push({ id: 'pool_blitz_1000', type: 'max', amount: nextScore });
    mutations.push({ id: 'pool_blitz_combo4', type: 'max', amount: combo });
    if (clearedRackNow) {
      mutations.push({ id: 'pool_blitz_rack', type: 'max', amount: 1 });
    }
    if (bankCount > 0) {
      mutations.push({ id: 'pool_bank_king', type: 'increment', amount: bankCount });
    }
    recordDailyQuestEvent('pool', {
      ballsPotted: validEvents.length,
      bankShots: bankCount,
      spinPots: Math.abs(summary.spinUsed.y) >= 0.35 ? validEvents.length : 0,
      blitzScore: nextScore,
    });
  } else {
    mutations.push({ id: 'rus_veteran_100', type: 'increment', amount: validEvents.length });
    mutations.push({ id: 'rus_blitz_1000', type: 'max', amount: nextScore });
    mutations.push({ id: 'rus_blitz_2500', type: 'max', amount: nextScore });
    mutations.push({ id: 'rus_blitz_combo4', type: 'max', amount: combo });
    if (svoyakCount > 0) {
      mutations.push({ id: 'rus_svoyak_master', type: 'increment', amount: svoyakCount });
    }
    if (bankCount > 0) {
      mutations.push({ id: 'rus_french_bank', type: 'max', amount: 1 });
    }
    recordDailyQuestEvent('russian', {
      ballsPotted: validEvents.length,
      svoyaks: svoyakCount,
      bankShots: bankCount,
      blitzScore: nextScore,
    });
  }

  saveModeStats(state.mode, stats);
  const { newlyUnlocked } = updateAchievements(state.mode, mutations);
  return { nextState: state, newlyUnlockedAchievements: newlyUnlocked };
}

function resolveChallengeShot(
  prevState: MatchState,
  balls: Ball[],
  summary: ShotSummary
): ShotResolutionResult {
  const state: MatchState = {
    ...prevState,
    players: [{ ...prevState.players[0] }, { ...prevState.players[1] }],
  };

  const level = getChallengesForMode(state.mode).find(
    (c) => c.id === state.challengeId
  );
  if (!level) {
    state.phase = 'match_over';
    return { nextState: state, newlyUnlockedAchievements: [] };
  }

  state.shotsTakenPlayer0 += 1;
  const shotsLeft = Math.max(0, (state.challengeShotsLeft ?? 1) - 1);
  state.challengeShotsLeft = shotsLeft;

  const isPool = state.mode === 'pool';
  const poolCueScratch =
    isPool && summary.pocketedEvents.some((e) => e.ballId === 0);
  const missedAll = summary.firstHitBallId === null;

  if (poolCueScratch || missedAll) {
    state.winner = 1; // Failed challenge
    state.phase = 'match_over';
    state.winReason = poolCueScratch
      ? 'Неудача: белый биток упал в лузу!'
      : 'Неудача: биток не коснулся прицельного шара!';
    state.statusBanner = state.winReason;
    return { nextState: state, newlyUnlockedAchievements: [] };
  }

  // Count valid pots for this challenge
  const validEvents = summary.pocketedEvents.filter((ev) => {
    if (isPool && ev.ballId === 0) return false;
    if (!isPool && ev.wasCueBall && !ev.hadBallContact) return false;
    if (level.requireSvoyak && !(ev.wasCueBall && ev.hadBallContact)) return false;
    if (level.requireBank && ev.cushionBounces <= 0) return false;
    if (level.targetBallId !== undefined && ev.ballId !== level.targetBallId) {
      return false;
    }
    return true;
  });

  const nextPots = (state.challengePotsCount ?? 0) + validEvents.length;
  state.challengePotsCount = nextPots;
  state.players[0].score = nextPots;
  if (validEvents.length > 0) {
    state.successfulPotsPlayer0 += 1;
    state.maxRunPlayer0 = Math.max(state.maxRunPlayer0, nextPots);
  }

  if (nextPots >= level.targetPots) {
    // Challenge Completed!
    state.winner = 0;
    state.phase = 'match_over';
    state.winReason = `Испытание «${level.title}» блестяще пройдено!`;
    state.statusBanner = state.winReason;

    const { allCompletedIds, wasNew } = markChallengeCompleted(
      state.mode,
      level.id
    );
    const stats = loadModeStats(state.mode);
    stats.challengesCompleted = allCompletedIds.length;
    if (wasNew) {
      stats.totalBallsPocketed += validEvents.length;
    }
    saveModeStats(state.mode, stats);

    const mutations: AchievementMutation[] =
      state.mode === 'pool'
        ? [
            { id: 'pool_trick_starter', type: 'max', amount: 1 },
            {
              id: 'pool_trick_all',
              type: 'max',
              amount: allCompletedIds.length,
            },
          ]
        : [
            { id: 'rus_etude_starter', type: 'max', amount: 1 },
            {
              id: 'rus_etude_all',
              type: 'max',
              amount: allCompletedIds.length,
            },
          ];

    const { newlyUnlocked } = updateAchievements(state.mode, mutations);
    return { nextState: state, newlyUnlockedAchievements: newlyUnlocked };
  }

  if (shotsLeft <= 0) {
    state.winner = 1;
    state.phase = 'match_over';
    state.winReason = level.requireBank
      ? 'Условие не выполнено: шар должен быть забит ударом ОТ БОРТА (дуплетом)!'
      : level.requireSvoyak
      ? 'Условие не выполнено: нужно забить именно «свояка» (сам биток от прицельного шара)!'
      : `Попытки закончились (${nextPots}/${level.targetPots} шаров). Попробуйте ещё раз!`;
    state.statusBanner = state.winReason;
    return { nextState: state, newlyUnlockedAchievements: [] };
  }

  // More shots remaining in multi-shot challenge
  if (!isPool) {
    state.cueBallId = pickNextRussianCueBall(balls, state.cueBallId);
  }
  state.phase = 'aiming';
  state.statusBanner = `Отлично! Осталось ударов: ${shotsLeft} (цель: ${nextPots}/${level.targetPots})`;
  return { nextState: state, newlyUnlockedAchievements: [] };
}

/**
 * ==================== AMERICAN POOL (8-BALL) RULES ====================
 */
function resolvePoolShot(
  prevState: MatchState,
  balls: Ball[],
  table: TableConfig,
  summary: ShotSummary
): ShotResolutionResult {
  const state: MatchState = {
    ...prevState,
    players: [{ ...prevState.players[0] }, { ...prevState.players[1] }],
  };

  const pIdx = state.currentPlayer;
  const oppIdx: 0 | 1 = pIdx === 0 ? 1 : 0;
  const activePlayer = state.players[pIdx];
  const oppPlayer = state.players[oppIdx];
  const isHumanPrimary = pIdx === 0;
  const isCompetitive = state.subMode !== 'practice';

  const mutations: AchievementMutation[] = [];
  const stats = loadModeStats('pool');

  const cueBall = balls.find((b) => b.id === 0)!;
  const eightBall = balls.find((b) => b.id === 8)!;

  const cuePocketed = summary.pocketedEvents.some((e) => e.ballId === 0);
  const eightPocketEvent = summary.pocketedEvents.find((e) => e.ballId === 8);
  const objectEvents = summary.pocketedEvents.filter(
    (e) => e.ballId !== 0 && e.ballId !== 8
  );

  const wasShootingEight =
    !state.isOpenTable && hasClearedPoolGroup(balls, activePlayer.group) && !eightPocketEvent
      ? true
      : !state.isOpenTable &&
        activePlayer.group !== null &&
        balls
          .filter(
            (b) =>
              (activePlayer.group === 'solids' && b.id >= 1 && b.id <= 7) ||
              (activePlayer.group === 'stripes' && b.id >= 9 && b.id <= 15)
          )
          .every((b) => b.pocketed && !b.pocketedThisTurn);

  // Determine fouls
  let isFoul = false;
  let foulReason = '';

  if (cuePocketed) {
    isFoul = true;
    foulReason = 'Биток упал в лузу!';
    respotCueInKitchen(cueBall, balls, table);
  }

  if (!isFoul && summary.firstHitBallId === null) {
    isFoul = true;
    foulReason = 'Промах! Биток не коснулся ни одного шара';
  }

  if (!isFoul && summary.firstHitBallId !== null) {
    const firstGroup = getPoolBallGroup(summary.firstHitBallId);
    if (state.isOpenTable) {
      if (!state.isBreakShot && firstGroup === 'eight') {
        isFoul = true;
        foulReason = 'Фол! На открытом столе нельзя бить первым в восьмёрку';
      }
    } else if (wasShootingEight) {
      if (firstGroup !== 'eight') {
        isFoul = true;
        foulReason = 'Фол! Нужно бить первым касанием по чёрной восьмёрке';
      }
    } else if (activePlayer.group && firstGroup !== activePlayer.group) {
      isFoul = true;
      foulReason =
        activePlayer.group === 'solids'
          ? 'Фол! Первое касание по чужому (полосатому) шару'
          : 'Фол! Первое касание по чужому (сплошному) шару';
    }
  }

  if (
    !isFoul &&
    summary.pocketedEvents.length === 0 &&
    summary.totalCushionHits === 0
  ) {
    isFoul = true;
    foulReason = 'Фол! После касания ни один шар не дошёл до борта';
  }

  // Practice mode shortcut
  if (state.subMode === 'practice') {
    if (eightPocketEvent) {
      const remainingOthers = balls.some((b) => b.id !== 0 && b.id !== 8 && !b.pocketed);
      if (remainingOthers) {
        respotBallOnFoot(eightBall, balls, table);
        state.statusBanner = 'Тренировка: восьмёрка возвращена на точку пирамиды';
      } else {
        state.winner = 0;
        state.phase = 'match_over';
        state.winReason = 'Все шары забиты в режиме тренировки!';
        state.statusBanner = state.winReason;
        return { nextState: state, newlyUnlockedAchievements: [] };
      }
    } else {
      state.statusBanner = isFoul
        ? `${foulReason} (Тренировка: свободный удар)`
        : objectEvents.length > 0
        ? `Отличный удар! Забито шаров: ${objectEvents.length}`
        : 'Режим тренировки: прицельтесь для следующего удара';
    }
    state.isBreakShot = false;
    state.phase = isFoul ? 'ball_in_hand' : 'aiming';
    state.ballInHandKitchenOnly = false;
    return { nextState: state, newlyUnlockedAchievements: [] };
  }

  // Update player 0 shot stats
  if (isHumanPrimary) {
    stats.totalShots += 1;
    state.shotsTakenPlayer0 += 1;
    if (isFoul) {
      activePlayer.fouls += 1;
      stats.totalFouls += 1;
      state.consecutiveSpinPotsPlayer0 = 0;
    }
  } else if (isFoul) {
    activePlayer.fouls += 1;
  }

  // Check Dream Break achievement (2+ balls potted on break without foul)
  if (
    isHumanPrimary &&
    state.isBreakShot &&
    !isFoul &&
    objectEvents.length >= 2
  ) {
    mutations.push({ id: 'pool_dream_break', type: 'max', amount: 1 });
  }

  // Handle 8-Ball pocketed
  if (eightPocketEvent) {
    if (state.isBreakShot) {
      // Official WPA 8-ball on break: respot 8-ball!
      respotBallOnFoot(eightBall, balls, table);
      state.isBreakShot = false;
      if (isFoul) {
        state.currentPlayer = oppIdx;
        state.currentRunBalls = 0;
        state.phase = oppPlayer.isAI ? 'ai_thinking' : 'ball_in_hand';
        state.ballInHandKitchenOnly = false;
        state.statusBanner = `Восьмёрка с разбоя выставлена, но фол! Шар в руке: ${oppPlayer.name}`;
      } else {
        state.phase = activePlayer.isAI ? 'ai_thinking' : 'aiming';
        state.statusBanner = 'Восьмёрка упала с разбоя и выставлена на стол! Ваш ход продолжается';
      }
    } else {
      // Post-break 8-ball pocketed!
      if (!wasShootingEight) {
        // Early 8-ball = instant loss!
        state.winner = oppIdx;
        state.phase = 'match_over';
        state.winReason = `${activePlayer.name}: досрочно забита чёрная восьмёрка!`;
        state.statusBanner = `Победа: ${oppPlayer.name}!`;
      } else if (isFoul) {
        state.winner = oppIdx;
        state.phase = 'match_over';
        state.winReason = `${activePlayer.name}: фол на решающем ударе по восьмёрке!`;
        state.statusBanner = `Победа: ${oppPlayer.name}!`;
      } else if (
        state.calledPocket !== null &&
        eightPocketEvent.pocketId !== state.calledPocket
      ) {
        state.winner = oppIdx;
        state.phase = 'match_over';
        state.winReason = `${activePlayer.name}: восьмёрка упала не в заказанную лузу!`;
        state.statusBanner = `Победа: ${oppPlayer.name}!`;
      } else {
        // LEGAL 8-BALL POT -> VICTORY!
        state.winner = pIdx;
        state.phase = 'match_over';
        state.winReason = `${activePlayer.name} забивает восьмёрку в заказанную лузу!`;
        state.statusBanner = `Победа: ${activePlayer.name}!`;

        if (isHumanPrimary) {
          state.currentRunBalls += 1;
          state.maxRunPlayer0 = Math.max(state.maxRunPlayer0, state.currentRunBalls);
          stats.totalBallsPocketed += 1;
          stats.shotsWithPot += 1;
          stats.bestRun = Math.max(stats.bestRun, state.maxRunPlayer0);

          if (eightPocketEvent.cushionBounces > 0) {
            stats.bankShots += 1;
            mutations.push({ id: 'pool_eight_sniper', type: 'max', amount: 1 });
            mutations.push({ id: 'pool_bank_king', type: 'increment', amount: 1 });
          }
          mutations.push({ id: 'pool_50_balls', type: 'increment', amount: 1 });
        }
      }

      // Finalize match stats & match-end achievements
      if (isCompetitive) {
        stats.matchesPlayed += 1;
        if (state.winner === 0) {
          stats.matchesWon += 1;
          recordDailyQuestEvent('pool', {
            ballsPotted: 1,
            wonMatch: true,
            bankShots: eightPocketEvent.cushionBounces > 0 ? 1 : 0,
          });
          mutations.push({ id: 'pool_first_win', type: 'max', amount: 1 });
          mutations.push({ id: 'pool_serial_winner', type: 'increment', amount: 1 });

          if (state.players[0].fouls === 0) {
            mutations.push({ id: 'pool_clean_win', type: 'max', amount: 1 });
          }
          if (
            (state.subMode === 'ai' || state.subMode === 'tournament') &&
            state.aiDifficulty === 'hard'
          ) {
            stats.aiHardWins += 1;
            mutations.push({ id: 'pool_beat_hard_ai', type: 'max', amount: 1 });
          }
          if (state.maxRunPlayer0 >= 8 || state.player0Visits === 1) {
            mutations.push({ id: 'pool_break_and_run', type: 'max', amount: 1 });
          }
        }

        if (state.subMode === 'tournament') {
          const { updated, justWonCup } = recordTournamentMatchResult(
            'pool',
            state.winner === 0
          );
          if (state.winner === 0) {
            if (
              updated.stage === 'semifinal' ||
              updated.stage === 'final' ||
              updated.stage === 'champion'
            ) {
              mutations.push({ id: 'pool_cup_semi', type: 'max', amount: 1 });
            }
            if (justWonCup) {
              mutations.push({ id: 'pool_cup_champion', type: 'max', amount: 1 });
              mutations.push({
                id: 'pool_cup_dynasty',
                type: 'max',
                amount: updated.trophiesWon,
              });
              state.winReason =
                'ГРАНД-ФИНАЛ ВЫИГРАН! Вы завоевали Кубок US Open 8-Ball!';
            }
          }
        }
      }

      saveModeStats('pool', stats);
      const { newlyUnlocked } = updateAchievements('pool', mutations);
      return { nextState: state, newlyUnlockedAchievements: newlyUnlocked };
    }

    saveModeStats('pool', stats);
    const { newlyUnlocked } = updateAchievements('pool', mutations);
    return { nextState: state, newlyUnlockedAchievements: newlyUnlocked };
  }

  // Normal shot (8-ball still on table)
  const wasBreak = state.isBreakShot;
  state.isBreakShot = false;

  if (isFoul) {
    state.currentPlayer = oppIdx;
    state.currentRunBalls = 0;
    if (oppIdx === 0) state.player0Visits += 1;
    state.phase = oppPlayer.isAI ? 'ai_thinking' : 'ball_in_hand';
    state.ballInHandKitchenOnly = false;
    state.statusBanner = `${foulReason} — Шар в руке: ${oppPlayer.name}`;

    saveModeStats('pool', stats);
    const { newlyUnlocked } = updateAchievements('pool', mutations);
    return { nextState: state, newlyUnlockedAchievements: newlyUnlocked };
  }

  // Assign groups if Open Table (after break shot)
  let assignedGroupNow = false;
  if (!wasBreak && state.isOpenTable && objectEvents.length > 0) {
    const solidsPotted = objectEvents.filter((e) => e.ballId >= 1 && e.ballId <= 7);
    const stripesPotted = objectEvents.filter((e) => e.ballId >= 9 && e.ballId <= 15);

    let chosen: PoolGroup = null;
    if (solidsPotted.length > 0 && stripesPotted.length === 0) {
      chosen = 'solids';
    } else if (stripesPotted.length > 0 && solidsPotted.length === 0) {
      chosen = 'stripes';
    } else if (solidsPotted.length > 0 && stripesPotted.length > 0) {
      const fg = summary.firstHitBallId ? getPoolBallGroup(summary.firstHitBallId) : null;
      chosen = fg === 'stripes' ? 'stripes' : 'solids';
    }

    if (chosen) {
      activePlayer.group = chosen;
      oppPlayer.group = chosen === 'solids' ? 'stripes' : 'solids';
      state.isOpenTable = false;
      assignedGroupNow = true;
    }
  }

  // Check if player potted at least one valid ball to continue turn
  let continuesTurn = false;
  if (wasBreak) {
    continuesTurn = objectEvents.length > 0;
  } else if (state.isOpenTable) {
    continuesTurn = objectEvents.length > 0;
  } else if (activePlayer.group) {
    continuesTurn = objectEvents.some(
      (e) => getPoolBallGroup(e.ballId) === activePlayer.group
    );
  }

  // Record player 0 pot stats & shot achievements
  if (isHumanPrimary) {
    const validPots = state.isOpenTable
      ? objectEvents
      : objectEvents.filter((e) => getPoolBallGroup(e.ballId) === activePlayer.group);

    if (validPots.length > 0) {
      stats.shotsWithPot += 1;
      stats.totalBallsPocketed += validPots.length;
      state.successfulPotsPlayer0 += 1;
      state.currentRunBalls += validPots.length;
      state.maxRunPlayer0 = Math.max(state.maxRunPlayer0, state.currentRunBalls);
      stats.bestRun = Math.max(stats.bestRun, state.maxRunPlayer0);

      mutations.push({
        id: 'pool_50_balls',
        type: 'increment',
        amount: validPots.length,
      });

      const bankCount = validPots.filter((e) => e.cushionBounces > 0).length;
      if (bankCount > 0) {
        stats.bankShots += bankCount;
        mutations.push({
          id: 'pool_bank_king',
          type: 'increment',
          amount: bankCount,
        });
      }

      // Check spin usage (draw or follow |spin.y| >= 0.35)
      const usedSpin = Math.abs(summary.spinUsed.y) >= 0.35;
      if (usedSpin) {
        state.consecutiveSpinPotsPlayer0 += validPots.length;
        mutations.push({
          id: 'pool_spin_master',
          type: 'max',
          amount: state.consecutiveSpinPotsPlayer0,
        });
      } else {
        state.consecutiveSpinPotsPlayer0 = 0;
      }

      recordDailyQuestEvent('pool', {
        ballsPotted: validPots.length,
        bankShots: bankCount,
        spinPots: usedSpin ? validPots.length : 0,
      });
    } else {
      state.consecutiveSpinPotsPlayer0 = 0;
    }
  }

  if (continuesTurn) {
    state.phase = activePlayer.isAI ? 'ai_thinking' : 'aiming';
    const nowOnEight =
      !state.isOpenTable && hasClearedPoolGroup(balls, activePlayer.group);
    if (nowOnEight) {
      if (state.calledPocket === null) state.calledPocket = 0;
      state.statusBanner = `${activePlayer.name}: группа закрыта! Выберите лузу и забейте чёрную 8-ку!`;
    } else if (assignedGroupNow) {
      const groupTitle =
        activePlayer.group === 'solids' ? 'Сплошные (1–7)' : 'Полосатые (9–15)';
      state.statusBanner = `${activePlayer.name} выбирает ${groupTitle}! Продолжайте серию`;
    } else {
      state.statusBanner = `${activePlayer.name}: отличный удар! Серия продолжается`;
    }
  } else {
    state.currentPlayer = oppIdx;
    state.currentRunBalls = 0;
    if (oppIdx === 0) state.player0Visits += 1;
    state.phase = oppPlayer.isAI ? 'ai_thinking' : 'aiming';
    const oppOnEight =
      !state.isOpenTable && hasClearedPoolGroup(balls, oppPlayer.group);
    state.statusBanner = oppOnEight
      ? `Ход переходит: ${oppPlayer.name} (удар по 8-ке — закажите лузу!)`
      : `Ход переходит: ${oppPlayer.name}`;
  }

  saveModeStats('pool', stats);
  const { newlyUnlocked } = updateAchievements('pool', mutations);
  return { nextState: state, newlyUnlockedAchievements: newlyUnlocked };
}

/**
 * ==================== RUSSIAN BILLIARDS (FREE PYRAMID) RULES ====================
 */
function resolveRussianShot(
  prevState: MatchState,
  balls: Ball[],
  table: TableConfig,
  summary: ShotSummary
): ShotResolutionResult {
  const state: MatchState = {
    ...prevState,
    players: [{ ...prevState.players[0] }, { ...prevState.players[1] }],
  };

  const pIdx = state.currentPlayer;
  const oppIdx: 0 | 1 = pIdx === 0 ? 1 : 0;
  const activePlayer = state.players[pIdx];
  const oppPlayer = state.players[oppIdx];
  const isHumanPrimary = pIdx === 0;
  const isCompetitive = state.subMode !== 'practice';

  const mutations: AchievementMutation[] = [];
  const stats = loadModeStats('russian');

  let isFoul = false;
  let foulReason = '';

  if (summary.firstHitBallId === null) {
    isFoul = true;
    foulReason = 'Штраф! Промах мимо всех шаров';
  } else if (
    summary.pocketedEvents.length === 0 &&
    summary.totalCushionHits === 0
  ) {
    isFoul = true;
    foulReason = 'Штраф! После соударения ни один шар не коснулся борта';
  }

  state.isBreakShot = false;

  // Practice mode handling
  if (state.subMode === 'practice') {
    if (isFoul) {
      // Respot any accidentally dropped ball on foul
      for (const ev of summary.pocketedEvents) {
        const b = balls.find((x) => x.id === ev.ballId);
        if (b) respotBallOnFoot(b, balls, table);
      }
      state.statusBanner = `${foulReason} (Тренировка: выберите любой биток)`;
    } else {
      const count = summary.pocketedEvents.length;
      activePlayer.score += count;
      const remaining = balls.filter((b) => !b.pocketed).length;
      if (remaining < 2) {
        state.winner = 0;
        state.phase = 'match_over';
        state.winReason = `Тренировка завершена! Забито шаров: ${activePlayer.score}`;
        state.statusBanner = state.winReason;
        return { nextState: state, newlyUnlockedAchievements: [] };
      }
      const hadSvoyak = summary.pocketedEvents.some(
        (e) => e.wasCueBall && e.hadBallContact
      );
      state.statusBanner =
        count > 0
          ? hadSvoyak
            ? `Красивый «свояк»! (+${count}) Выберите любой шар битком`
            : `Точный «чужой» в строгую лузу! (+${count})`
          : 'Режим тренировки: коснитесь любого шара, чтобы сделать его битком';
    }
    state.cueBallId = pickNextRussianCueBall(balls, state.cueBallId);
    state.phase = 'aiming';
    return { nextState: state, newlyUnlockedAchievements: [] };
  }

  if (isHumanPrimary) {
    stats.totalShots += 1;
    state.shotsTakenPlayer0 += 1;
  }

  if (isFoul) {
    activePlayer.fouls += 1;
    if (isHumanPrimary) stats.totalFouls += 1;

    // Respot any illegally pocketed balls during this foul shot
    for (const ev of summary.pocketedEvents) {
      const b = balls.find((x) => x.id === ev.ballId);
      if (b) respotBallOnFoot(b, balls, table);
    }

    // Shelf penalty: if offender has >= 1 scored ball, spot 1 ball from their shelf onto foot spot!
    let penaltyNote = '';
    if (activePlayer.score > 0) {
      const anyPocketed = balls.find((b) => b.pocketed);
      if (anyPocketed) {
        respotBallOnFoot(anyPocketed, balls, table);
        activePlayer.score -= 1;
        penaltyNote = ' (1 шар выставлен с полки на стол)';
      }
    }

    state.currentPlayer = oppIdx;
    state.currentRunBalls = 0;
    if (oppIdx === 0) state.player0Visits += 1;
    state.cueBallId = pickNextRussianCueBall(balls, state.cueBallId);
    state.phase = oppPlayer.isAI ? 'ai_thinking' : 'aiming';
    state.statusBanner = `${foulReason}${penaltyNote} — Ход: ${oppPlayer.name}`;

    saveModeStats('russian', stats);
    const { newlyUnlocked } = updateAchievements('russian', mutations);
    return { nextState: state, newlyUnlockedAchievements: newlyUnlocked };
  }

  // Legal shot in Russian Free Pyramid!
  const pottedCount = summary.pocketedEvents.length;

  if (pottedCount > 0) {
    activePlayer.score += pottedCount;

    // Track 0:7 comeback state!
    if (state.players[0].score === 0 && state.players[1].score >= 7) {
      state.wasDownZeroToSevenPlayer0 = true;
    }

    if (isHumanPrimary) {
      stats.shotsWithPot += 1;
      stats.totalBallsPocketed += pottedCount;
      state.successfulPotsPlayer0 += 1;
      state.currentRunBalls += pottedCount;
      state.maxRunPlayer0 = Math.max(state.maxRunPlayer0, state.currentRunBalls);
      stats.bestRun = Math.max(stats.bestRun, state.maxRunPlayer0);

      // Update achievements for Russian Pyramid
      mutations.push({
        id: 'rus_veteran_100',
        type: 'increment',
        amount: pottedCount,
      });
      mutations.push({
        id: 'rus_eight_from_cue',
        type: 'max',
        amount: Math.min(8, state.currentRunBalls),
      });

      if (pottedCount >= 2) {
        mutations.push({ id: 'rus_double_pot', type: 'max', amount: 1 });
      }

      // Check svoyaks (cue ball potted off another ball)
      const svoyakCount = summary.pocketedEvents.filter(
        (e) => e.wasCueBall && e.hadBallContact
      ).length;
      if (svoyakCount > 0) {
        stats.svoyaks += svoyakCount;
        mutations.push({
          id: 'rus_svoyak_master',
          type: 'increment',
          amount: svoyakCount,
        });
      }

      // Check bank shots ("Француз / Дуплет")
      const bankCount = summary.pocketedEvents.filter(
        (e) => !e.wasCueBall && e.cushionBounces > 0
      ).length;
      if (bankCount > 0) {
        stats.bankShots += bankCount;
        mutations.push({ id: 'rus_french_bank', type: 'max', amount: 1 });
      }

      // Check long power shot ("Строгая луза": power >= 0.75 & travel >= 60% of table length)
      const longPowerPot = summary.pocketedEvents.some(
        (e) =>
          summary.shotPowerRatio >= 0.75 &&
          e.shotTravelDistance >= table.playWidth * 0.58
      );
      if (longPowerPot) {
        mutations.push({ id: 'rus_strict_pocket', type: 'max', amount: 1 });
      }

      recordDailyQuestEvent('russian', {
        ballsPotted: pottedCount,
        svoyaks: svoyakCount,
        bankShots: bankCount,
      });
    }

    // Check Victory (8 balls reached!)
    if (activePlayer.score >= 8) {
      activePlayer.score = Math.min(8, activePlayer.score);
      state.winner = pIdx;
      state.phase = 'match_over';
      state.winReason = `${activePlayer.name} первым набирает 8 шаров в пирамиде!`;
      state.statusBanner = `Победа в партии: ${activePlayer.name} (${state.players[0].score}:${state.players[1].score})!`;

      if (isCompetitive) {
        stats.matchesPlayed += 1;
        if (state.winner === 0) {
          stats.matchesWon += 1;
          recordDailyQuestEvent('russian', { wonMatch: true });
          mutations.push({ id: 'rus_first_win', type: 'max', amount: 1 });
          mutations.push({ id: 'rus_ten_wins', type: 'increment', amount: 1 });

          if (state.wasDownZeroToSevenPlayer0 && state.players[1].score === 7) {
            mutations.push({ id: 'rus_iron_nerves', type: 'max', amount: 1 });
          }
          if (
            (state.subMode === 'ai' || state.subMode === 'tournament') &&
            state.aiDifficulty === 'hard'
          ) {
            stats.aiHardWins += 1;
            mutations.push({ id: 'rus_maestro', type: 'max', amount: 1 });
          }
          if (state.maxRunPlayer0 >= 8) {
            mutations.push({ id: 'rus_eight_from_cue', type: 'max', amount: 8 });
          }
        }

        if (state.subMode === 'tournament') {
          const { updated, justWonCup } = recordTournamentMatchResult(
            'russian',
            state.winner === 0
          );
          if (state.winner === 0) {
            if (
              updated.stage === 'semifinal' ||
              updated.stage === 'final' ||
              updated.stage === 'champion'
            ) {
              mutations.push({ id: 'rus_cup_semi', type: 'max', amount: 1 });
            }
            if (justWonCup) {
              mutations.push({ id: 'rus_cup_champion', type: 'max', amount: 1 });
              mutations.push({
                id: 'rus_cup_dynasty',
                type: 'max',
                amount: updated.trophiesWon,
              });
              state.winReason =
                'ГРАНД-ФИНАЛ ВЫИГРАН! Вы завоевали Большой Кубок Пирамиды!';
            }
          }
        }
      }

      saveModeStats('russian', stats);
      const { newlyUnlocked } = updateAchievements('russian', mutations);
      return { nextState: state, newlyUnlockedAchievements: newlyUnlocked };
    }

    // Match continues, same player keeps turn!
    state.cueBallId = pickNextRussianCueBall(balls, state.cueBallId);
    state.phase = activePlayer.isAI ? 'ai_thinking' : 'aiming';
    const svoyakHit = summary.pocketedEvents.some((e) => e.wasCueBall);
    state.statusBanner = svoyakHit
      ? `${activePlayer.name}: точный «свояк»! Счёт ${state.players[0].score}:${state.players[1].score}. Выберите любой биток!`
      : `${activePlayer.name}: шар в лузе! Счёт ${state.players[0].score}:${state.players[1].score}. Серия продолжается!`;
  } else {
    // No ball potted -> turn passes
    if (isHumanPrimary) {
      state.consecutiveSpinPotsPlayer0 = 0;
    }
    state.currentPlayer = oppIdx;
    state.currentRunBalls = 0;
    if (oppIdx === 0) state.player0Visits += 1;
    state.cueBallId = pickNextRussianCueBall(balls, state.cueBallId);
    state.phase = oppPlayer.isAI ? 'ai_thinking' : 'aiming';
    state.statusBanner = `Ход переходит: ${oppPlayer.name} (выбор любого битка на столе)`;
  }

  saveModeStats('russian', stats);
  const { newlyUnlocked } = updateAchievements('russian', mutations);
  return { nextState: state, newlyUnlockedAchievements: newlyUnlocked };
}
