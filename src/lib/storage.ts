import {
  Achievement,
  GameMode,
  GlobalSettings,
  ModeStats,
} from '@/types/billiards';

export const STORAGE_KEYS = {
  poolStats: 'pool_stats',
  poolAchievements: 'pool_achievements',
  poolChallenges: 'pool_challenges',
  poolLoadout: 'pool_loadout',
  russianStats: 'russian_stats',
  russianAchievements: 'russian_achievements',
  russianChallenges: 'russian_challenges',
  russianLoadout: 'russian_loadout',
  globalSettings: 'billiards_global_settings',
} as const;

export const DEFAULT_SETTINGS: GlobalSettings = {
  playerName: 'Вы',
  playerAvatar: '🎱',
  soundEnabled: true,
  soundVolume: 0.85,
  vibrationEnabled: true,
  aimSensitivity: 1.0,
  highQualityGraphics: true,
  showExtendedGuideline: true,
  showAimMagnifier: true,
  forceLandscapeRotate: false,
};

export const DEFAULT_MODE_STATS: ModeStats = {
  matchesPlayed: 0,
  matchesWon: 0,
  totalShots: 0,
  shotsWithPot: 0,
  totalBallsPocketed: 0,
  bestRun: 0,
  totalFouls: 0,
  bankShots: 0,
  svoyaks: 0,
  aiHardWins: 0,
  challengesCompleted: 0,
  bestBlitzScore: 0,
};

export function createInitialPoolAchievements(): Achievement[] {
  return [
    {
      id: 'pool_first_win',
      mode: 'pool',
      title: 'Первая партия',
      description: 'Выиграть первый матч в американском пуле',
      icon: '🎱',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_dream_break',
      mode: 'pool',
      title: 'Разбой мечты',
      description: 'Забить минимум 2 шара одним ударом с начального разбоя',
      icon: '💥',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_break_and_run',
      mode: 'pool',
      title: 'С кия!',
      description: 'Собрать всю партию (8 шаров подряд за подход) без передачи хода сопернику',
      icon: '🔥',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_eight_sniper',
      mode: 'pool',
      title: 'Снайпер восьмёрки',
      description: 'Победно забить чёрный шар №8 ударом от борта (дуплетом)',
      icon: '🎯',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_clean_win',
      mode: 'pool',
      title: 'Чистая победа',
      description: 'Выиграть матч в пуле, не совершив ни одного фола',
      icon: '✨',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_beat_hard_ai',
      mode: 'pool',
      title: 'Гроза профи',
      description: 'Победить ИИ на высокой сложности в американском пуле',
      icon: '👑',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_serial_winner',
      mode: 'pool',
      title: 'Серийный игрок',
      description: 'Выиграть 10 матчей в американском пуле',
      icon: '🏆',
      progress: 0,
      target: 10,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_spin_master',
      mode: 'pool',
      title: 'Ювелирный выход',
      description: 'Забить 5 шаров подряд с активным использованием оттяжки или наката',
      icon: '🌀',
      progress: 0,
      target: 5,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_bank_king',
      mode: 'pool',
      title: 'Король дуплетов',
      description: 'Забить суммарно 5 шаров ударами от борта в пуле',
      icon: '📐',
      progress: 0,
      target: 5,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_50_balls',
      mode: 'pool',
      title: 'Звезда салуна',
      description: 'Забить 50 шаров суммарно в режиме американского пула',
      icon: '⭐',
      progress: 0,
      target: 50,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_trick_starter',
      mode: 'pool',
      title: 'Ученик трюкача',
      description: 'Пройти первое трюковое испытание в разделе Американского пула',
      icon: '🎪',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_trick_all',
      mode: 'pool',
      title: 'Абсолютный трюкач пула',
      description: 'Пройти все 5 трюковых испытаний в Американском пуле',
      icon: '🌟',
      progress: 0,
      target: 5,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_cup_semi',
      mode: 'pool',
      title: 'Полуфиналист US Open',
      description: 'Пробиться в полуфинал Кубка US Open по 8-Ball',
      icon: '🎫',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_cup_champion',
      mode: 'pool',
      title: 'Чемпион US Open',
      description: 'Выиграть Гранд-Финал и завоевать Кубок US Open 8-Ball',
      icon: '🏆',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_cup_dynasty',
      mode: 'pool',
      title: 'Легенда Кубка Пула',
      description: 'Завоевать 3 титула Кубка US Open 8-Ball',
      icon: '👑',
      progress: 0,
      target: 3,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_blitz_1000',
      mode: 'pool',
      title: 'Пул-Спринтер',
      description: 'Набрать 1000 очков за один заезд в режиме «Пул-Блиц на время»',
      icon: '⏱️',
      progress: 0,
      target: 1000,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_blitz_combo4',
      mode: 'pool',
      title: 'Комбо-машина x4',
      description: 'Достичь множителя комбо x4 в режиме «Пул-Блиц»',
      icon: '⚡',
      progress: 0,
      target: 4,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'pool_blitz_rack',
      mode: 'pool',
      title: 'Скоростная зачистка',
      description: 'Полностью очистить стол от всех 15 шаров в режиме «Пул-Блиц»',
      icon: '🚀',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
  ];
}

export function createInitialRussianAchievements(): Achievement[] {
  return [
    {
      id: 'rus_first_win',
      mode: 'russian',
      title: 'Дебют в пирамиде',
      description: 'Выиграть первую партию в русский бильярд',
      icon: '🏛️',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_svoyak_master',
      mode: 'russian',
      title: 'Мастер свояка',
      description: 'Забить 10 «свояков» (битков от соударения с другим шаром) суммарно',
      icon: '💎',
      progress: 0,
      target: 10,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_strict_pocket',
      mode: 'russian',
      title: 'Строгая луза',
      description: 'Забить шар дальним ударом через весь стол на высокой силе (>75%)',
      icon: '⚡',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_eight_from_cue',
      mode: 'russian',
      title: 'Восемь с кия',
      description: 'Сложить партию из 8 шаров за один подход без промаха',
      icon: '🔥',
      progress: 0,
      target: 8,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_french_bank',
      mode: 'russian',
      title: 'Француз / Дуплет',
      description: 'Забить шар в строгую русскую лузу ударом от борта',
      icon: '📐',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_iron_nerves',
      mode: 'russian',
      title: 'Железные нервы',
      description: 'Отыграться со счёта 0:7 и вырвать победу в партии 8:7',
      icon: '🛡️',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_maestro',
      mode: 'russian',
      title: 'Маэстро пирамиды',
      description: 'Обыграть сложного ИИ в русском бильярде',
      icon: '👑',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_veteran_100',
      mode: 'russian',
      title: 'Ветеран сукна',
      description: 'Забить суммарно 100 шаров в режиме русского бильярда',
      icon: '🎖️',
      progress: 0,
      target: 100,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_double_pot',
      mode: 'russian',
      title: 'Штаны / Дубль',
      description: 'Забить 2 или более шаров в лузы одним ударом в русском бильярде',
      icon: '⚔️',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_ten_wins',
      mode: 'russian',
      title: 'Классик бильярдной',
      description: 'Выиграть 10 партий в русский бильярд',
      icon: '🏆',
      progress: 0,
      target: 10,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_etude_starter',
      mode: 'russian',
      title: 'Знаток бильярдных этюдов',
      description: 'Решить первое испытание в разделе Русского бильярда',
      icon: '📜',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_etude_all',
      mode: 'russian',
      title: 'Гроссмейстер пирамиды',
      description: 'Пройти все 5 классических испытаний в Русском бильярде',
      icon: '🏅',
      progress: 0,
      target: 5,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_cup_semi',
      mode: 'russian',
      title: 'Полуфиналист Кубка Пирамиды',
      description: 'Выйти в полуфинал Большого Кубка по Русскому бильярду',
      icon: '🎫',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_cup_champion',
      mode: 'russian',
      title: 'Триумфатор Большого Кубка',
      description: 'Одержать победу в финале Большого Кубка Пирамиды',
      icon: '🏆',
      progress: 0,
      target: 1,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_cup_dynasty',
      mode: 'russian',
      title: 'Династия Чемпиона',
      description: 'Трижды выиграть Большой Кубок по Русскому бильярду',
      icon: '👑',
      progress: 0,
      target: 3,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_blitz_1000',
      mode: 'russian',
      title: 'Молния пирамиды',
      description: 'Набрать 1000 очков в режиме «Блиц-Пирамида на время»',
      icon: '⏱️',
      progress: 0,
      target: 1000,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_blitz_combo4',
      mode: 'russian',
      title: 'Безошибочная рука x4',
      description: 'Разогнать множитель серии до x4 в «Блиц-Пирамиде»',
      icon: '⚡',
      progress: 0,
      target: 4,
      unlocked: false,
      unlockedAt: null,
    },
    {
      id: 'rus_blitz_2500',
      mode: 'russian',
      title: 'Властелин секундомера',
      description: 'Набрать 2500 очков за одну сессию в «Блиц-Пирамиде»',
      icon: '🚀',
      progress: 0,
      target: 2500,
      unlocked: false,
      unlockedAt: null,
    },
  ];
}

function formatNowRu(): string {
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toLocaleDateString('ru-RU');
  }
}

export function loadGlobalSettings(): GlobalSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS };
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.globalSettings);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveGlobalSettings(settings: GlobalSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEYS.globalSettings, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadModeStats(mode: GameMode): ModeStats {
  if (typeof window === 'undefined') return { ...DEFAULT_MODE_STATS };
  const key = mode === 'pool' ? STORAGE_KEYS.poolStats : STORAGE_KEYS.russianStats;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { ...DEFAULT_MODE_STATS };
    return { ...DEFAULT_MODE_STATS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_MODE_STATS };
  }
}

export function saveModeStats(mode: GameMode, stats: ModeStats): void {
  if (typeof window === 'undefined') return;
  const key = mode === 'pool' ? STORAGE_KEYS.poolStats : STORAGE_KEYS.russianStats;
  try {
    localStorage.setItem(key, JSON.stringify(stats));
  } catch {
    // Ignore
  }
}

export function loadModeAchievements(mode: GameMode): Achievement[] {
  const defaults =
    mode === 'pool'
      ? createInitialPoolAchievements()
      : createInitialRussianAchievements();
  if (typeof window === 'undefined') return defaults;

  const key =
    mode === 'pool'
      ? STORAGE_KEYS.poolAchievements
      : STORAGE_KEYS.russianAchievements;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(defaults));
      return defaults;
    }
    const saved: Achievement[] = JSON.parse(raw);
    const savedMap = new Map(saved.map((a) => [a.id, a]));
    return defaults.map((def) => {
      const existing = savedMap.get(def.id);
      if (!existing) return def;
      return {
        ...def,
        progress: existing.progress ?? 0,
        unlocked: existing.unlocked ?? false,
        unlockedAt: existing.unlockedAt ?? null,
      };
    });
  } catch {
    return defaults;
  }
}

export function saveModeAchievements(mode: GameMode, list: Achievement[]): void {
  if (typeof window === 'undefined') return;
  const key =
    mode === 'pool'
      ? STORAGE_KEYS.poolAchievements
      : STORAGE_KEYS.russianAchievements;
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Ignore
  }
}

export interface AchievementMutation {
  id: string;
  type: 'increment' | 'max';
  amount: number;
}

export function updateAchievements(
  mode: GameMode,
  mutations: AchievementMutation[]
): { updated: Achievement[]; newlyUnlocked: Achievement[] } {
  const list = loadModeAchievements(mode);
  const newlyUnlocked: Achievement[] = [];

  for (const mut of mutations) {
    const item = list.find((a) => a.id === mut.id);
    if (!item) continue;

    if (item.unlocked) {
      item.progress = item.target;
      continue;
    }

    const nextProgress =
      mut.type === 'increment'
        ? Math.min(item.target, item.progress + mut.amount)
        : Math.min(item.target, Math.max(item.progress, mut.amount));

    item.progress = nextProgress;
    if (item.progress >= item.target && !item.unlocked) {
      item.unlocked = true;
      item.unlockedAt = formatNowRu();
      newlyUnlocked.push({ ...item });
    }
  }

  saveModeAchievements(mode, list);
  return { updated: list, newlyUnlocked };
}

export function resetModeData(mode: GameMode): void {
  saveModeStats(mode, { ...DEFAULT_MODE_STATS });
  const defaults =
    mode === 'pool'
      ? createInitialPoolAchievements()
      : createInitialRussianAchievements();
  saveModeAchievements(mode, defaults);
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(
        mode === 'pool' ? STORAGE_KEYS.poolChallenges : STORAGE_KEYS.russianChallenges
      );
      localStorage.removeItem(
        mode === 'pool' ? STORAGE_KEYS.poolLoadout : STORAGE_KEYS.russianLoadout
      );
      localStorage.removeItem(
        mode === 'pool' ? 'pool_tournament' : 'russian_tournament'
      );
      localStorage.removeItem(
        mode === 'pool' ? 'pool_daily_quests' : 'russian_daily_quests'
      );
      localStorage.removeItem(
        mode === 'pool' ? 'pool_bonus_xp' : 'russian_bonus_xp'
      );
    } catch {
      // Ignore
    }
  }
}

const BACKUP_STORAGE_KEYS = [
  'billiards_global_settings',
  'pool_stats',
  'pool_achievements',
  'pool_challenges',
  'pool_loadout',
  'pool_tournament',
  'pool_daily_quests',
  'pool_bonus_xp',
  'russian_stats',
  'russian_achievements',
  'russian_challenges',
  'russian_loadout',
  'russian_tournament',
  'russian_daily_quests',
  'russian_bonus_xp',
];

export function exportAllGameDataJson(): string {
  if (typeof window === 'undefined') return '{}';
  const payload: Record<string, unknown> = {
    app: 'billiards-2in1',
    exportedAt: new Date().toISOString(),
    data: {},
  };
  const dataObj = payload.data as Record<string, unknown>;
  for (const k of BACKUP_STORAGE_KEYS) {
    const val = localStorage.getItem(k);
    if (val !== null) {
      try {
        dataObj[k] = JSON.parse(val);
      } catch {
        dataObj[k] = val;
      }
    }
  }
  return JSON.stringify(payload, null, 2);
}

export function importAllGameDataJson(rawJson: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const parsed = JSON.parse(rawJson);
    const dataObj = parsed?.data;
    if (!dataObj || typeof dataObj !== 'object') return false;
    for (const k of BACKUP_STORAGE_KEYS) {
      if (k in dataObj && dataObj[k] !== undefined) {
        const v = dataObj[k];
        localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      }
    }
    return true;
  } catch {
    return false;
  }
}
