import { AIDifficulty, GameMode, ModeStats } from '@/types/billiards';
import { loadBonusXp } from '@/lib/daily';
import { loadGlobalSettings } from '@/lib/storage';

export interface RankInfo {
  level: number;
  title: string;
  badge: string;
  currentXp: number;
  minXp: number;
  nextXp: number;
  progressPct: number;
}

const POOL_RANKS = [
  { minXp: 0, title: 'Новичок салуна', badge: '🥉' },
  { minXp: 150, title: 'Игрок клубной лиги', badge: '🥈' },
  { minXp: 450, title: 'Снайпер восьмёрки', badge: '🥇' },
  { minXp: 950, title: 'Мастер US Open', badge: '💎' },
  { minXp: 1800, title: 'Легенда Лас-Вегаса', badge: '👑' },
];

const RUSSIAN_RANKS = [
  { minXp: 0, title: 'Дебютант бильярдной', badge: '🥉' },
  { minXp: 150, title: 'Знаток «Американки»', badge: '🥈' },
  { minXp: 450, title: 'Кандидат в мастера', badge: '🥇' },
  { minXp: 950, title: 'Мастер спорта', badge: '💎' },
  { minXp: 1800, title: 'Абсолютный гроссмейстер', badge: '👑' },
];

export function computeModeRank(
  mode: GameMode,
  stats: ModeStats,
  trophiesWon: number
): RankInfo {
  const bonusXp = loadBonusXp(mode);
  // Deterministic XP derived strictly from this mode's stats + trophies + daily quests!
  const xp =
    stats.totalBallsPocketed * 6 +
    stats.matchesWon * 45 +
    stats.aiHardWins * 40 +
    stats.challengesCompleted * 50 +
    Math.floor((stats.bestBlitzScore ?? 0) / 20) +
    (mode === 'pool' ? stats.bankShots * 15 : stats.svoyaks * 15) +
    trophiesWon * 150 +
    bonusXp;

  const ladder = mode === 'pool' ? POOL_RANKS : RUSSIAN_RANKS;
  let idx = 0;
  for (let i = 0; i < ladder.length; i++) {
    if (xp >= ladder[i].minXp) idx = i;
  }

  const currentTier = ladder[idx];
  const nextTier = ladder[idx + 1] ?? null;

  if (!nextTier) {
    return {
      level: idx + 1,
      title: currentTier.title,
      badge: currentTier.badge,
      currentXp: xp,
      minXp: currentTier.minXp,
      nextXp: currentTier.minXp,
      progressPct: 100,
    };
  }

  const span = nextTier.minXp - currentTier.minXp;
  const pct = Math.min(
    100,
    Math.max(0, Math.round(((xp - currentTier.minXp) / span) * 100))
  );

  return {
    level: idx + 1,
    title: currentTier.title,
    badge: currentTier.badge,
    currentXp: xp,
    minXp: currentTier.minXp,
    nextXp: nextTier.minXp,
    progressPct: pct,
  };
}

export type TournamentStage = 'quarterfinal' | 'semifinal' | 'final' | 'champion' | 'eliminated';

export interface TournamentParticipant {
  id: string;
  name: string;
  avatar: string;
  title: string;
  difficulty: AIDifficulty;
  isPlayer?: boolean;
}

export interface BracketMatch {
  id: string;
  stage: 'quarterfinal' | 'semifinal' | 'final';
  p1: TournamentParticipant;
  p2: TournamentParticipant;
  winnerId: string | null;
}

export interface TournamentState {
  mode: GameMode;
  cupTitle: string;
  stage: TournamentStage;
  matches: BracketMatch[];
  trophiesWon: number;
}

const POOL_AI_POOL: TournamentParticipant[] = [
  { id: 'p_ai_1', name: 'Джейк Миллер', avatar: '🤠', title: 'Чемпион штата', difficulty: 'easy' },
  { id: 'p_ai_2', name: 'Томми Брукс', avatar: '🕶️', title: 'Игрок Чикаго', difficulty: 'easy' },
  { id: 'p_ai_3', name: 'Карлос Вега', avatar: '🔥', title: 'Мастер резки', difficulty: 'medium' },
  { id: 'p_ai_4', name: 'Райан О’Коннор', avatar: '🍀', title: 'Дублинский тактик', difficulty: 'medium' },
  { id: 'p_ai_5', name: 'Кендзи Сато', avatar: '⚡', title: 'Токийский снайпер', difficulty: 'medium' },
  { id: 'p_ai_6', name: 'Елена Новак', avatar: '💎', title: 'Звезда Евротура', difficulty: 'hard' },
  { id: 'p_ai_7', name: 'Минг «Акула» Чен', avatar: '🦈', title: 'Чемпион мира 8-Ball', difficulty: 'hard' },
];

const RUSSIAN_AI_POOL: TournamentParticipant[] = [
  { id: 'r_ai_1', name: 'Артём Волков', avatar: '🎯', title: 'Призёр области', difficulty: 'easy' },
  { id: 'r_ai_2', name: 'Илья Морозов', avatar: '❄️', title: 'Сибирская школа', difficulty: 'easy' },
  { id: 'r_ai_3', name: 'Давид Саркисян', avatar: '📐', title: 'Виртуоз дуплетов', difficulty: 'medium' },
  { id: 'r_ai_4', name: 'Тимур Ибрагимов', avatar: '⚡', title: 'Мастер свояка', difficulty: 'medium' },
  { id: 'r_ai_5', name: 'Сергей Крылов', avatar: '🏛️', title: 'Московский клуб', difficulty: 'medium' },
  { id: 'r_ai_6', name: 'Алексей Соколов', avatar: '🦅', title: 'Финалист Кубка', difficulty: 'hard' },
  { id: 'r_ai_7', name: 'Евгений «Маэстро» Громов', avatar: '👑', title: 'Легенда пирамиды', difficulty: 'hard' },
];

const TOURNAMENT_KEYS = {
  pool: 'pool_tournament',
  russian: 'russian_tournament',
} as const;

export function createFreshTournament(
  mode: GameMode,
  existingTrophies: number = 0
): TournamentState {
  const gs = loadGlobalSettings();
  const player: TournamentParticipant = {
    id: 'player_0',
    name: gs.playerName?.trim() || 'Вы',
    avatar: gs.playerAvatar || (mode === 'pool' ? '🎱' : '🏆'),
    title: 'Претендент',
    difficulty: 'medium',
    isPlayer: true,
  };

  const roster = mode === 'pool' ? POOL_AI_POOL : RUSSIAN_AI_POOL;

  // Quarterfinals:
  // QF1: Player vs Easy AI (roster[0])
  // QF2: Medium AI (roster[2]) vs Easy AI (roster[1])
  // QF3: Medium AI (roster[3]) vs Medium AI (roster[4])
  // QF4: Hard Boss (roster[6]) vs Hard AI (roster[5])
  const qfMatches: BracketMatch[] = [
    { id: 'qf_1', stage: 'quarterfinal', p1: player, p2: roster[0], winnerId: null },
    { id: 'qf_2', stage: 'quarterfinal', p1: roster[2], p2: roster[1], winnerId: null },
    { id: 'qf_3', stage: 'quarterfinal', p1: roster[3], p2: roster[4], winnerId: null },
    { id: 'qf_4', stage: 'quarterfinal', p1: roster[6], p2: roster[5], winnerId: null },
  ];

  const state: TournamentState = {
    mode,
    cupTitle:
      mode === 'pool'
        ? 'Кубок US Open 8-Ball'
        : 'Большой Кубок Пирамиды',
    stage: 'quarterfinal',
    matches: qfMatches,
    trophiesWon: existingTrophies,
  };

  saveTournamentState(state);
  return state;
}

export function loadTournamentState(mode: GameMode): TournamentState {
  if (typeof window === 'undefined') return createFreshTournament(mode, 0);
  try {
    const raw = localStorage.getItem(TOURNAMENT_KEYS[mode]);
    if (!raw) return createFreshTournament(mode, 0);
    const parsed: TournamentState = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.matches)) {
      return createFreshTournament(mode, 0);
    }
    return parsed;
  } catch {
    return createFreshTournament(mode, 0);
  }
}

export function saveTournamentState(state: TournamentState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TOURNAMENT_KEYS[state.mode], JSON.stringify(state));
  } catch {
    // Ignore
  }
}

export function getActivePlayerTournamentMatch(
  state: TournamentState
): BracketMatch | null {
  if (state.stage === 'champion' || state.stage === 'eliminated') return null;
  return (
    state.matches.find(
      (m) =>
        m.stage === state.stage &&
        (m.p1.isPlayer || m.p2.isPlayer) &&
        m.winnerId === null
    ) ?? null
  );
}

function pickSimulatedAIWinner(m: BracketMatch): TournamentParticipant {
  const rankDiff = { easy: 1, medium: 2, hard: 4 };
  const w1 = rankDiff[m.p1.difficulty];
  const w2 = rankDiff[m.p2.difficulty];
  return Math.random() * (w1 + w2) < w1 ? m.p1 : m.p2;
}

/**
 * Advances the tournament bracket after the player finishes their current stage match.
 */
export function recordTournamentMatchResult(
  mode: GameMode,
  playerWon: boolean
): { updated: TournamentState; justWonCup: boolean } {
  const cur = loadTournamentState(mode);
  const matches = cur.matches.map((m) => ({ ...m }));

  const currentStage = cur.stage;
  if (currentStage === 'champion' || currentStage === 'eliminated') {
    return { updated: cur, justWonCup: false };
  }

  // Resolve all matches of currentStage
  const stageWinners: TournamentParticipant[] = [];
  for (const m of matches) {
    if (m.stage !== currentStage) continue;
    if (m.p1.isPlayer || m.p2.isPlayer) {
      const playerObj = m.p1.isPlayer ? m.p1 : m.p2;
      const aiObj = m.p1.isPlayer ? m.p2 : m.p1;
      const winner = playerWon ? playerObj : aiObj;
      m.winnerId = winner.id;
      stageWinners.push(winner);
    } else {
      const winner = pickSimulatedAIWinner(m);
      m.winnerId = winner.id;
      stageWinners.push(winner);
    }
  }

  if (!playerWon) {
    const eliminatedState: TournamentState = {
      ...cur,
      stage: 'eliminated',
      matches,
    };
    saveTournamentState(eliminatedState);
    return { updated: eliminatedState, justWonCup: false };
  }

  if (currentStage === 'quarterfinal') {
    // Create Semifinals from the 4 QF winners
    const sf1: BracketMatch = {
      id: 'sf_1',
      stage: 'semifinal',
      p1: stageWinners[0],
      p2: stageWinners[1],
      winnerId: null,
    };
    // Ensure semi opponent is at least 'medium' difficulty
    if (!sf1.p2.isPlayer) sf1.p2 = { ...sf1.p2, difficulty: 'medium' };

    const sf2: BracketMatch = {
      id: 'sf_2',
      stage: 'semifinal',
      p1: stageWinners[2],
      p2: stageWinners[3],
      winnerId: null,
    };

    const nextState: TournamentState = {
      ...cur,
      stage: 'semifinal',
      matches: [...matches, sf1, sf2],
    };
    saveTournamentState(nextState);
    return { updated: nextState, justWonCup: false };
  }

  if (currentStage === 'semifinal') {
    // Create Grand Final!
    const finalMatch: BracketMatch = {
      id: 'final_1',
      stage: 'final',
      p1: stageWinners[0],
      p2: { ...stageWinners[1], difficulty: 'hard' },
      winnerId: null,
    };
    const nextState: TournamentState = {
      ...cur,
      stage: 'final',
      matches: [...matches, finalMatch],
    };
    saveTournamentState(nextState);
    return { updated: nextState, justWonCup: false };
  }

  // Player won the Grand Final!
  const championState: TournamentState = {
    ...cur,
    stage: 'champion',
    matches,
    trophiesWon: (cur.trophiesWon ?? 0) + 1,
  };
  saveTournamentState(championState);
  return { updated: championState, justWonCup: true };
}
