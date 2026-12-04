import {
  Ball,
  ChallengeLevel,
  GameMode,
  TableConfig,
} from '@/types/billiards';

const POOL_BALL_COLORS: Record<number, { color: string; stripe: boolean }> = {
  0: { color: '#fcfcfc', stripe: false },
  1: { color: '#f5b800', stripe: false },
  2: { color: '#1756d4', stripe: false },
  3: { color: '#dc2626', stripe: false },
  4: { color: '#6d28d9', stripe: false },
  5: { color: '#ea580c', stripe: false },
  6: { color: '#15803d', stripe: false },
  7: { color: '#7f1d1d', stripe: false },
  8: { color: '#171717', stripe: false },
  9: { color: '#f5b800', stripe: true },
  10: { color: '#1756d4', stripe: true },
};

export const POOL_CHALLENGES: ChallengeLevel[] = [
  {
    id: 'pool_ch_1',
    mode: 'pool',
    order: 1,
    title: '1. Прямой удар снайпера',
    description: 'Забейте жёлтый шар №1 в правую верхнюю угловую лузу с одного удара без падения битка.',
    maxShots: 1,
    targetPots: 1,
    balls: [
      { id: 0, nx: 0.28, ny: 0.62, isCue: true },
      { id: 1, nx: 0.68, ny: 0.26 },
    ],
  },
  {
    id: 'pool_ch_2',
    mode: 'pool',
    order: 2,
    title: '2. Тонкая резка вдоль борта',
    description: 'Срежьте синий шар №2 вдоль верхнего борта точно в угловую лузу с одного удара.',
    maxShots: 1,
    targetPots: 1,
    balls: [
      { id: 0, nx: 0.30, ny: 0.36, isCue: true },
      { id: 2, nx: 0.64, ny: 0.09 },
    ],
  },
  {
    id: 'pool_ch_3',
    mode: 'pool',
    order: 3,
    title: '3. Выход на восьмёрку с оттяжкой',
    description: 'Забейте шар №3 в среднюю лузу на оттяжке, чтобы вывести биток под решающий шар №8 (даётся 2 удара).',
    maxShots: 2,
    targetPots: 2,
    balls: [
      { id: 0, nx: 0.50, ny: 0.42, isCue: true },
      { id: 3, nx: 0.50, ny: 0.18 },
      { id: 8, nx: 0.76, ny: 0.72 },
    ],
  },
  {
    id: 'pool_ch_4',
    mode: 'pool',
    order: 4,
    title: '4. Классический дуплет',
    description: 'Забейте оранжевый шар №5 ударом ОТ БОРТА (дуплетом) в среднюю или угловую лузу.',
    maxShots: 1,
    targetPots: 1,
    requireBank: true,
    balls: [
      { id: 0, nx: 0.44, ny: 0.68, isCue: true },
      { id: 5, nx: 0.50, ny: 0.28 },
    ],
  },
  {
    id: 'pool_ch_5',
    mode: 'pool',
    order: 5,
    title: '5. Решающая комбинация в 8-ку',
    description: 'Сыграйте комбинацию через полосатый шар №9, чтобы с одного удара отправить чёрную восьмёрку в угол!',
    maxShots: 1,
    targetPots: 1,
    targetBallId: 8,
    balls: [
      { id: 0, nx: 0.26, ny: 0.54, isCue: true },
      { id: 9, nx: 0.66, ny: 0.28 },
      { id: 8, nx: 0.89, ny: 0.11 },
    ],
  },
];

export const RUSSIAN_CHALLENGES: ChallengeLevel[] = [
  {
    id: 'rus_ch_1',
    mode: 'russian',
    order: 1,
    title: '1. Строгий «чужой» через стол',
    description: 'Точно наведитесь колесом микроподстройки и уложите белый шар №1 в строгую угловую лузу.',
    maxShots: 1,
    targetPots: 1,
    balls: [
      { id: 0, nx: 0.24, ny: 0.66, isCue: true },
      { id: 1, nx: 0.68, ny: 0.27 },
    ],
  },
  {
    id: 'rus_ch_2',
    mode: 'russian',
    order: 2,
    title: '2. Классический «свояк» в угол',
    description: 'Забейте «свояка» — отправьте сам биток в угловую лузу отскоком от прицельного шара №2!',
    maxShots: 1,
    targetPots: 1,
    requireSvoyak: true,
    balls: [
      { id: 0, nx: 0.56, ny: 0.52, isCue: true },
      { id: 2, nx: 0.78, ny: 0.27 },
    ],
  },
  {
    id: 'rus_ch_3',
    mode: 'russian',
    order: 3,
    title: '3. Скатка «свояка» в среднюю',
    description: 'Мягким ударом скатите выбранный биток от шара №4 точно в строгую среднюю лузу.',
    maxShots: 1,
    targetPots: 1,
    requireSvoyak: true,
    balls: [
      { id: 0, nx: 0.34, ny: 0.38, isCue: true },
      { id: 4, nx: 0.47, ny: 0.17 },
    ],
  },
  {
    id: 'rus_ch_4',
    mode: 'russian',
    order: 4,
    title: '4. «Француз» — дуплет от борта',
    description: 'Забейте шар в русскую лузу отскоком от противоположного длинного борта.',
    maxShots: 1,
    targetPots: 1,
    requireBank: true,
    balls: [
      { id: 0, nx: 0.46, ny: 0.70, isCue: true },
      { id: 7, nx: 0.50, ny: 0.28 },
    ],
  },
  {
    id: 'rus_ch_5',
    mode: 'russian',
    order: 5,
    title: '5. «Штаны» — два шара одним ударом',
    description: 'Забейте сразу 2 шара за один удар (чужой + свояк или карамболь по второму шару в губках лузы)!',
    maxShots: 1,
    targetPots: 2,
    balls: [
      { id: 0, nx: 0.54, ny: 0.50, isCue: true },
      { id: 10, nx: 0.82, ny: 0.20 },
      { id: 11, nx: 0.93, ny: 0.89 },
    ],
  },
];

const CHALLENGE_KEYS = {
  pool: 'pool_challenges',
  russian: 'russian_challenges',
} as const;

export function getChallengesForMode(mode: GameMode): ChallengeLevel[] {
  return mode === 'pool' ? POOL_CHALLENGES : RUSSIAN_CHALLENGES;
}

export function loadCompletedChallengeIds(mode: GameMode): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CHALLENGE_KEYS[mode]);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function markChallengeCompleted(
  mode: GameMode,
  challengeId: string
): { allCompletedIds: string[]; wasNew: boolean } {
  const current = loadCompletedChallengeIds(mode);
  if (current.includes(challengeId)) {
    return { allCompletedIds: current, wasNew: false };
  }
  const next = [...current, challengeId];
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CHALLENGE_KEYS[mode], JSON.stringify(next));
    } catch {
      // Ignore
    }
  }
  return { allCompletedIds: next, wasNew: true };
}

export function createChallengeBalls(
  level: ChallengeLevel,
  table: TableConfig
): Ball[] {
  const r = table.ballRadius;
  return level.balls.map((spec) => {
    const isPool = table.mode === 'pool';
    const meta = POOL_BALL_COLORS[spec.id] ?? { color: '#f5b800', stripe: false };
    const color = isPool
      ? meta.color
      : spec.id === 0
      ? '#8f1426'
      : '#f5efe0';

    return {
      id: spec.id,
      x: spec.nx * table.playWidth,
      y: spec.ny * table.playHeight,
      vx: 0,
      vy: 0,
      radius: r,
      color,
      isStripe: isPool ? meta.stripe : false,
      isCue: Boolean(spec.isCue),
      pocketed: false,
      rollX: 0,
      rollY: 0,
      cushionBouncesThisShot: 0,
      hitOtherBallThisShot: false,
    };
  });
}
