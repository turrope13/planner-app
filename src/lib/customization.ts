import {
  ClothSkin,
  CueSkin,
  GameMode,
  ModeLoadout,
} from '@/types/billiards';

export const POOL_CUES: CueSkin[] = [
  {
    id: 'pool_cue_maple',
    mode: 'pool',
    name: 'Классический клён',
    description: 'Канадский клён с тёмным турняком и синим мелом Master',
    requiredAchievements: 0,
    tipColor: '#0284c7',
    ferruleColor: '#f8fafc',
    shaftStops: ['#fef3c7', '#d97706', '#1e293b', '#0f172a'],
    ringColor: '#e2e8f0',
  },
  {
    id: 'pool_cue_carbon',
    mode: 'pool',
    name: 'Карбон Pro-Shaft',
    description: 'Спортивный карбоновый шафт низкого отклонения',
    requiredAchievements: 1,
    tipColor: '#38bdf8',
    ferruleColor: '#334155',
    shaftStops: ['#475569', '#1e293b', '#0f172a', '#020617'],
    ringColor: '#38bdf8',
  },
  {
    id: 'pool_cue_cyber',
    mode: 'pool',
    name: 'Неоновый Сапфир',
    description: 'Турнирный кий с кобальтовой инкрустацией',
    requiredAchievements: 3,
    tipColor: '#06b6d4',
    ferruleColor: '#e0f2fe',
    shaftStops: ['#e0f2fe', '#0284c7', '#1e1b4b', '#090d16'],
    ringColor: '#22d3ee',
  },
  {
    id: 'pool_cue_gold',
    mode: 'pool',
    name: 'Золотой Чемпион WPA',
    description: 'Эксклюзивный кий с золотыми кольцами за мастерство в пуле',
    requiredAchievements: 6,
    tipColor: '#2563eb',
    ferruleColor: '#ffffff',
    shaftStops: ['#fef9c3', '#eab308', '#451a03', '#1c0a00'],
    ringColor: '#facc15',
  },
];

export const POOL_CLOTHS: ClothSkin[] = [
  {
    id: 'pool_cloth_blue',
    mode: 'pool',
    name: 'Турнирный Simonis Blue',
    description: 'Официальный лазурно-синий цвет мировых турниров 8-Ball',
    requiredAchievements: 0,
    primaryColor: '#1171b0',
    secondaryColor: '#0a4c7a',
    cushionColor: '#09436b',
  },
  {
    id: 'pool_cloth_emerald',
    mode: 'pool',
    name: 'Американский Паб',
    description: 'Тёплое изумрудно-зелёное сукно классических бильярдных США',
    requiredAchievements: 2,
    primaryColor: '#15803d',
    secondaryColor: '#0f5328',
    cushionColor: '#0c4521',
  },
  {
    id: 'pool_cloth_slate',
    mode: 'pool',
    name: 'Графитовый Нуар',
    description: 'Контрастное антрацитово-серое сукно современного клуба',
    requiredAchievements: 4,
    primaryColor: '#334155',
    secondaryColor: '#1e293b',
    cushionColor: '#0f172a',
  },
  {
    id: 'pool_cloth_royal',
    mode: 'pool',
    name: 'Королевский Аметист',
    description: 'Премиальное фиолетово-индиговое сукно финальных матчей',
    requiredAchievements: 7,
    primaryColor: '#4c1d95',
    secondaryColor: '#2e1065',
    cushionColor: '#240b52',
  },
];

export const RUSSIAN_CUES: CueSkin[] = [
  {
    id: 'rus_cue_hornbeam',
    mode: 'russian',
    name: 'Классический граб',
    description: 'Цельный тяжёлый кий для плотного удара по 68-мм шарам',
    requiredAchievements: 0,
    tipColor: '#0284c7',
    ferruleColor: '#fef3c7',
    shaftStops: ['#fde68a', '#f59e0b', '#29150e', '#140a07'],
    ringColor: '#fbbf24',
  },
  {
    id: 'rus_cue_vienna',
    mode: 'russian',
    name: 'Мастерский «Венский запил»',
    description: 'Ручная работа из кавказского граба и палисандра',
    requiredAchievements: 1,
    tipColor: '#0369a1',
    ferruleColor: '#fffbeb',
    shaftStops: ['#fef3c7', '#b45309', '#450a0a', '#1f0505'],
    ringColor: '#f59e0b',
  },
  {
    id: 'rus_cue_ebony',
    mode: 'russian',
    name: 'Чёрный эбен и падук',
    description: 'Плотный эбеновый турняк с идеальным балансом для «свояков»',
    requiredAchievements: 3,
    tipColor: '#0ea5e9',
    ferruleColor: '#f8fafc',
    shaftStops: ['#fde68a', '#991b1b', '#171717', '#0a0a0a'],
    ringColor: '#ef4444',
  },
  {
    id: 'rus_cue_imperial',
    mode: 'russian',
    name: 'Императорский с золотом',
    description: 'Коллекционный двусоставной кий чемпиона пирамиды',
    requiredAchievements: 6,
    tipColor: '#1d4ed8',
    ferruleColor: '#ffffff',
    shaftStops: ['#fef9c3', '#d97706', '#2e1065', '#0f0524'],
    ringColor: '#fde047',
  },
];

export const RUSSIAN_CLOTHS: ClothSkin[] = [
  {
    id: 'rus_cloth_classic',
    mode: 'russian',
    name: 'Классический Изумруд',
    description: 'Традиционное насыщенно-зелёное сукно русской бильярдной',
    requiredAchievements: 0,
    primaryColor: '#157a3c',
    secondaryColor: '#0c4f26',
    cushionColor: '#0a4220',
  },
  {
    id: 'rus_cloth_olive',
    mode: 'russian',
    name: 'Оливковый Турнирный',
    description: 'Мягкий жёлто-зелёный оттенок телевизионных кубков мира',
    requiredAchievements: 2,
    primaryColor: '#3f7d20',
    secondaryColor: '#295414',
    cushionColor: '#21450f',
  },
  {
    id: 'rus_cloth_burgundy',
    mode: 'russian',
    name: 'Кабинетный Бордо',
    description: 'Благородное винно-бордовое сукно старинного особняка',
    requiredAchievements: 4,
    primaryColor: '#7f1d1d',
    secondaryColor: '#4c0519',
    cushionColor: '#3b0413',
  },
  {
    id: 'rus_cloth_malachite',
    mode: 'russian',
    name: 'Уральский Малахит VIP',
    description: 'Глубокое бирюзово-малахитовое сукно высшего класса',
    requiredAchievements: 7,
    primaryColor: '#0f766e',
    secondaryColor: '#115e59',
    cushionColor: '#0d4a46',
  },
];

const LOADOUT_KEYS = {
  pool: 'pool_loadout',
  russian: 'russian_loadout',
} as const;

export function getCuesForMode(mode: GameMode): CueSkin[] {
  return mode === 'pool' ? POOL_CUES : RUSSIAN_CUES;
}

export function getClothsForMode(mode: GameMode): ClothSkin[] {
  return mode === 'pool' ? POOL_CLOTHS : RUSSIAN_CLOTHS;
}

export function loadModeLoadout(mode: GameMode): ModeLoadout {
  const cues = getCuesForMode(mode);
  const cloths = getClothsForMode(mode);
  const fallback: ModeLoadout = {
    cueId: cues[0].id,
    clothId: cloths[0].id,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(LOADOUT_KEYS[mode]);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      cueId: cues.some((c) => c.id === parsed.cueId) ? parsed.cueId : fallback.cueId,
      clothId: cloths.some((c) => c.id === parsed.clothId)
        ? parsed.clothId
        : fallback.clothId,
    };
  } catch {
    return fallback;
  }
}

export function saveModeLoadout(mode: GameMode, loadout: ModeLoadout): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOADOUT_KEYS[mode], JSON.stringify(loadout));
  } catch {
    // Ignore
  }
}

export function getActiveCueSkin(mode: GameMode): CueSkin {
  const loadout = loadModeLoadout(mode);
  const cues = getCuesForMode(mode);
  return cues.find((c) => c.id === loadout.cueId) ?? cues[0];
}

export function getActiveClothSkin(mode: GameMode): ClothSkin {
  const loadout = loadModeLoadout(mode);
  const cloths = getClothsForMode(mode);
  return cloths.find((c) => c.id === loadout.clothId) ?? cloths[0];
}
