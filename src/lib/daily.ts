import { GameMode } from '@/types/billiards';

export interface DailyQuest {
  id: string;
  mode: GameMode;
  title: string;
  description: string;
  icon: string;
  progress: number;
  target: number;
  rewardXp: number;
  claimed: boolean;
}

interface DailyState {
  dateKey: string; // YYYY-MM-DD
  quests: DailyQuest[];
}

const DAILY_KEYS = {
  pool: 'pool_daily_quests',
  russian: 'russian_daily_quests',
} as const;

const BONUS_XP_KEYS = {
  pool: 'pool_bonus_xp',
  russian: 'russian_bonus_xp',
} as const;

function todayDateKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function buildDailyQuestsForMode(mode: GameMode, dateKey: string): DailyQuest[] {
  // Deterministic daily seed from dateKey so quests feel fresh every day
  const dayNum =
    parseInt(dateKey.replace(/-/g, ''), 10) % 3;

  if (mode === 'pool') {
    const thirdQuest: DailyQuest =
      dayNum === 0
        ? {
            id: 'pool_d_bank',
            mode: 'pool',
            title: 'Мастер борта',
            description: 'Забить хотя бы 1 шар дуплетом (от борта) в пуле',
            icon: '📐',
            progress: 0,
            target: 1,
            rewardXp: 90,
            claimed: false,
          }
        : dayNum === 1
        ? {
            id: 'pool_d_spin',
            mode: 'pool',
            title: 'Контроль винта',
            description: 'Забить 3 шара с использованием оттяжки или наката',
            icon: '🌀',
            progress: 0,
            target: 3,
            rewardXp: 85,
            claimed: false,
          }
        : {
            id: 'pool_d_blitz',
            mode: 'pool',
            title: 'Спринтер сукна',
            description: 'Набрать 500 очков в режиме «Пул-Блиц на время»',
            icon: '⏱️',
            progress: 0,
            target: 500,
            rewardXp: 95,
            claimed: false,
          };

    return [
      {
        id: 'pool_d_pots',
        mode: 'pool',
        title: 'Разминка у стола',
        description: 'Забить 8 шаров в любых матчах Американского пула',
        icon: '🎱',
        progress: 0,
        target: 8,
        rewardXp: 65,
        claimed: false,
      },
      {
        id: 'pool_d_win',
        mode: 'pool',
        title: 'Победная восьмёрка',
        description: 'Выиграть 1 матч в Американском пуле',
        icon: '🏆',
        progress: 0,
        target: 1,
        rewardXp: 100,
        claimed: false,
      },
      thirdQuest,
    ];
  }

  // Russian Billiards independent daily quests
  const thirdRusQuest: DailyQuest =
    dayNum === 0
      ? {
          id: 'rus_d_svoyak',
          mode: 'russian',
          title: 'Охота за свояком',
          description: 'Забить 2 «свояка» в Русском бильярде',
          icon: '💎',
          progress: 0,
          target: 2,
          rewardXp: 95,
          claimed: false,
        }
      : dayNum === 1
      ? {
          id: 'rus_d_bank',
          mode: 'russian',
          title: 'Русский дуплет',
          description: 'Забить 1 шар от борта в строгую лузу',
          icon: '📐',
          progress: 0,
          target: 1,
          rewardXp: 100,
          claimed: false,
        }
      : {
          id: 'rus_d_blitz',
          mode: 'russian',
          title: 'Скоростная пирамида',
          description: 'Набрать 500 очков в режиме «Блиц-Пирамида»',
          icon: '⏱️',
          progress: 0,
          target: 500,
          rewardXp: 95,
          claimed: false,
        };

  return [
    {
      id: 'rus_d_pots',
      mode: 'russian',
      title: 'Точная рука',
      description: 'Уложить 8 шаров в лузы в Русском бильярде',
      icon: '🏛️',
      progress: 0,
      target: 8,
      rewardXp: 70,
      claimed: false,
    },
    {
      id: 'rus_d_win',
      mode: 'russian',
      title: 'Победа в пирамиде',
      description: 'Выиграть 1 партию в Русский бильярд',
      icon: '🏆',
      progress: 0,
      target: 1,
      rewardXp: 100,
      claimed: false,
    },
    thirdRusQuest,
  ];
}

export function loadDailyQuests(mode: GameMode): DailyQuest[] {
  const key = todayDateKey();
  const fresh = buildDailyQuestsForMode(mode, key);
  if (typeof window === 'undefined') return fresh;

  try {
    const raw = localStorage.getItem(DAILY_KEYS[mode]);
    if (!raw) {
      const initial: DailyState = { dateKey: key, quests: fresh };
      localStorage.setItem(DAILY_KEYS[mode], JSON.stringify(initial));
      return fresh;
    }
    const parsed: DailyState = JSON.parse(raw);
    if (parsed.dateKey !== key || !Array.isArray(parsed.quests)) {
      const reset: DailyState = { dateKey: key, quests: fresh };
      localStorage.setItem(DAILY_KEYS[mode], JSON.stringify(reset));
      return fresh;
    }
    return parsed.quests;
  } catch {
    return fresh;
  }
}

export function recordDailyQuestEvent(
  mode: GameMode,
  events: {
    ballsPotted?: number;
    wonMatch?: boolean;
    bankShots?: number;
    spinPots?: number;
    svoyaks?: number;
    blitzScore?: number;
  }
): void {
  if (typeof window === 'undefined') return;
  const key = todayDateKey();
  const quests = loadDailyQuests(mode);

  for (const q of quests) {
    if (q.id.endsWith('_d_pots') && events.ballsPotted) {
      q.progress = Math.min(q.target, q.progress + events.ballsPotted);
    }
    if (q.id.endsWith('_d_win') && events.wonMatch) {
      q.progress = Math.min(q.target, q.progress + 1);
    }
    if (q.id.endsWith('_d_bank') && events.bankShots) {
      q.progress = Math.min(q.target, q.progress + events.bankShots);
    }
    if (q.id === 'pool_d_spin' && events.spinPots) {
      q.progress = Math.min(q.target, q.progress + events.spinPots);
    }
    if (q.id === 'rus_d_svoyak' && events.svoyaks) {
      q.progress = Math.min(q.target, q.progress + events.svoyaks);
    }
    if (q.id.endsWith('_d_blitz') && events.blitzScore) {
      q.progress = Math.min(q.target, Math.max(q.progress, events.blitzScore));
    }
  }

  try {
    localStorage.setItem(
      DAILY_KEYS[mode],
      JSON.stringify({ dateKey: key, quests })
    );
  } catch {
    // Ignore
  }
}

export function loadBonusXp(mode: GameMode): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(BONUS_XP_KEYS[mode]);
    return raw ? parseInt(raw, 10) || 0 : 0;
  } catch {
    return 0;
  }
}

export function claimDailyQuestReward(
  mode: GameMode,
  questId: string
): { quests: DailyQuest[]; bonusXp: number } {
  const quests = loadDailyQuests(mode);
  let bonus = loadBonusXp(mode);

  for (const q of quests) {
    if (q.id === questId && q.progress >= q.target && !q.claimed) {
      q.claimed = true;
      bonus += q.rewardXp;
    }
  }

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(
        DAILY_KEYS[mode],
        JSON.stringify({ dateKey: todayDateKey(), quests })
      );
      localStorage.setItem(BONUS_XP_KEYS[mode], String(bonus));
    } catch {
      // Ignore
    }
  }

  return { quests, bonusXp: bonus };
}
