'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Bot,
  Users,
  Target,
  Trophy,
  BarChart3,
  BookOpen,
  Play,
  Lock,
  CheckCircle2,
  Trash2,
  Flame,
  Palette,
  Crown,
  RotateCcw,
  Timer,
  Gift,
} from 'lucide-react';
import {
  Achievement,
  AIDifficulty,
  GameMode,
  MatchSubMode,
  ModeLoadout,
  ModeStats,
} from '@/types/billiards';
import {
  loadModeAchievements,
  loadModeStats,
  resetModeData,
} from '@/lib/storage';
import {
  claimDailyQuestReward,
  DailyQuest,
  loadDailyQuests,
} from '@/lib/daily';
import { soundEngine } from '@/lib/sound';
import {
  Badge3D,
  ClothTableSwatch3D,
  Cue3DPreviewCanvas,
} from '@/components/Graphics3D';
import {
  getChallengesForMode,
  loadCompletedChallengeIds,
} from '@/lib/challenges';
import {
  getClothsForMode,
  getCuesForMode,
  loadModeLoadout,
  saveModeLoadout,
} from '@/lib/customization';
import {
  BracketMatch,
  computeModeRank,
  createFreshTournament,
  getActivePlayerTournamentMatch,
  loadTournamentState,
  TournamentState,
} from '@/lib/tournament';

interface ModeMenuViewProps {
  mode: GameMode;
  initialTab?: TabKey;
  onBackToHub: () => void;
  onStartMatch: (
    subMode: MatchSubMode,
    difficulty: AIDifficulty,
    challengeId?: string,
    tournamentMeta?: { opponentName: string; stageLabel: string }
  ) => void;
}

export type TabKey =
  | 'play'
  | 'cup'
  | 'challenges'
  | 'arsenal'
  | 'achievements'
  | 'stats'
  | 'rules';

export default function ModeMenuView({
  mode,
  initialTab = 'play',
  onBackToHub,
  onStartMatch,
}: ModeMenuViewProps) {
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<AIDifficulty>('medium');
  const [stats, setStats] = useState<ModeStats>(() => loadModeStats(mode));
  const [achievements, setAchievements] = useState<Achievement[]>(() =>
    loadModeAchievements(mode)
  );
  const [completedChallenges, setCompletedChallenges] = useState<string[]>(() =>
    loadCompletedChallengeIds(mode)
  );
  const [loadout, setLoadout] = useState<ModeLoadout>(() =>
    loadModeLoadout(mode)
  );
  const [tournament, setTournament] = useState<TournamentState>(() =>
    loadTournamentState(mode)
  );
  const [dailyQuests, setDailyQuests] = useState<DailyQuest[]>(() =>
    loadDailyQuests(mode)
  );
  const [xpTick, setXpTick] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);

  const challenges = getChallengesForMode(mode);
  const cues = getCuesForMode(mode);
  const cloths = getClothsForMode(mode);

  useEffect(() => {
    setStats(loadModeStats(mode));
    setAchievements(loadModeAchievements(mode));
    setCompletedChallenges(loadCompletedChallengeIds(mode));
    setLoadout(loadModeLoadout(mode));
    setTournament(loadTournamentState(mode));
    setDailyQuests(loadDailyQuests(mode));
  }, [mode, activeTab]);

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const isPool = mode === 'pool';
  // xpTick triggers immediate recomputation after claiming Daily Quest XP
  void xpTick;
  const rank = computeModeRank(mode, stats, tournament.trophiesWon);

  const accuracyPct =
    stats.totalShots > 0
      ? Math.round((stats.shotsWithPot / stats.totalShots) * 100)
      : 0;
  const winRatePct =
    stats.matchesPlayed > 0
      ? Math.round((stats.matchesWon / stats.matchesPlayed) * 100)
      : 0;

  const handleResetThisMode = () => {
    resetModeData(mode);
    setStats(loadModeStats(mode));
    setAchievements(loadModeAchievements(mode));
    setCompletedChallenges(loadCompletedChallengeIds(mode));
    setLoadout(loadModeLoadout(mode));
    setTournament(loadTournamentState(mode));
    setDailyQuests(loadDailyQuests(mode));
    setXpTick((n) => n + 1);
    setConfirmReset(false);
  };

  const handleClaimQuest = (questId: string) => {
    const { quests } = claimDailyQuestReward(mode, questId);
    soundEngine.playAchievementUnlock();
    setDailyQuests(quests);
    setXpTick((n) => n + 1);
  };

  const handleSelectCue = (cueId: string) => {
    const next = { ...loadout, cueId };
    setLoadout(next);
    saveModeLoadout(mode, next);
  };

  const handleSelectCloth = (clothId: string) => {
    const next = { ...loadout, clothId };
    setLoadout(next);
    saveModeLoadout(mode, next);
  };

  return (
    <div className="relative flex flex-col w-full h-full overflow-hidden bg-black text-white">
      {/* Cinematic Club Hall Backdrop (Zero GPU Blur Filter!) */}
      <img
        src={
          isPool
            ? '/assets/env-pool-arena-cinematic.jpg'
            : '/assets/env-russian-club-cinematic.jpg'
        }
        alt=""
        className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35"
      />
      <div
        className={`pointer-events-none absolute inset-0 ${
          isPool
            ? 'bg-gradient-to-b from-slate-950/88 via-[#07182f]/86 to-slate-950/96'
            : 'bg-gradient-to-b from-[#07120c]/88 via-[#0e2618]/86 to-[#140a08]/96'
        }`}
      />

      {/* HEADER — Symmetrical h-14 Bar */}
      <header className="relative z-10 shrink-0 grid grid-cols-[auto_1fr_auto] items-center gap-3 px-4 h-14 bg-slate-950/90 border-b border-white/10">
        <button
          onClick={onBackToHub}
          className="h-9 flex items-center gap-1.5 px-3 rounded-xl bg-white/10 border border-white/10 hover:bg-white/20 text-xs font-bold transition active:scale-95"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Главный Хаб</span>
          <span className="sm:hidden">Назад</span>
        </button>

        <div className="flex items-center justify-center gap-2.5 min-w-0">
          <img
            src={
              isPool
                ? '/assets/hero-pool-balls-3d.png'
                : '/assets/hero-russian-balls-3d.png'
            }
            alt={isPool ? 'Пул' : 'Русский бильярд'}
            className="w-10 h-10 rounded-xl object-cover border border-amber-300/45 shadow-md shrink-0"
          />
          <div className="truncate text-left">
            <h1 className="text-sm sm:text-base font-black tracking-tight truncate leading-tight">
              {isPool
                ? 'Американский пул (8-Ball)'
                : 'Русский бильярд (Свободная пирамида)'}
            </h1>
            <div className="text-[11px] text-amber-200/90 font-semibold truncate leading-tight mt-0.5 tabular-nums">
              {rank.badge} {rank.title} • {rank.currentXp} XP
            </div>
          </div>
        </div>

        {/* Unlocked Achievements Counter Pill */}
        <button
          onClick={() => setActiveTab('achievements')}
          className={`h-9 flex items-center gap-1.5 px-3 rounded-xl border text-xs font-extrabold tabular-nums transition ${
            isPool
              ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
              : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
          }`}
        >
          <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>
            {unlockedCount}/{achievements.length}
          </span>
        </button>
      </header>

      {/* NAVIGATION TABS — Uniform h-11 Bar & h-8 Tab Pills */}
      <div className="relative z-10 shrink-0 flex items-center justify-start sm:justify-center gap-1.5 sm:gap-2 px-4 h-11 bg-slate-950/75 border-b border-white/8 overflow-x-auto">
        {(
          [
            { id: 'play', label: 'Играть', icon: Play },
            {
              id: 'cup',
              label:
                tournament.trophiesWon > 0
                  ? `Кубок (🏆 ${tournament.trophiesWon})`
                  : 'Кубок',
              icon: Crown,
            },
            {
              id: 'challenges',
              label: `Испытания (${completedChallenges.length}/${challenges.length})`,
              icon: Flame,
            },
            { id: 'arsenal', label: 'Кии и сукно', icon: Palette },
            {
              id: 'achievements',
              label: `Ачивки (${unlockedCount}/${achievements.length})`,
              icon: Trophy,
            },
            { id: 'stats', label: 'Статистика', icon: BarChart3 },
            { id: 'rules', label: 'Правила', icon: BookOpen },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`h-8 flex items-center gap-1.5 px-3 rounded-xl text-xs font-bold whitespace-nowrap tabular-nums transition ${
                selected
                  ? isPool
                    ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/25'
                    : 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/25'
                  : 'bg-white/6 text-slate-300 border border-white/8 hover:bg-white/15'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT */}
      <main className="relative z-10 flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-5xl mx-auto">
          {/* ==================== TAB: PLAY ==================== */}
          {activeTab === 'play' && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              {/* 4 PROPORTIONAL EQUAL-HEIGHT MODE CARDS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
                {/* Card 1: VS AI */}
                <div className="rounded-3xl bg-slate-950/75 border border-white/15 p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-white/30 transition">
                  <div className="flex flex-col">
                    <div className="h-11 flex items-center justify-between mb-2.5">
                      <Badge3D
                        theme={isPool ? 'sapphire' : 'emerald'}
                        size="md"
                      >
                        <Bot className="w-5 h-5 text-white" />
                      </Badge3D>
                      <span className="h-6 px-2.5 inline-flex items-center rounded-full bg-white/10 border border-white/12 text-[10px] font-extrabold text-slate-200 uppercase">
                        1 на 1
                      </span>
                    </div>
                    <h2 className="text-base font-black leading-tight">Против ИИ</h2>
                    <p className="text-xs text-slate-300/85 mt-1.5 leading-relaxed min-h-[54px]">
                      {isPool
                        ? 'Партия по полным правилам Восьмёрки с открытым столом и заказом лузы на №8.'
                        : 'Партия до 8 шаров против ИИ, который выбирает любой биток и бьёт «свояки».'}
                    </p>

                    <div className="mt-3 h-14 flex flex-col justify-center px-2.5 rounded-2xl bg-black/45 border border-white/10">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 leading-none">
                        Сложность ИИ:
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'easy', label: 'Лёгкий' },
                            { id: 'medium', label: 'Средний' },
                            { id: 'hard', label: 'Профи' },
                          ] as const
                        ).map((d) => (
                          <button
                            key={d.id}
                            onClick={() => setSelectedDifficulty(d.id)}
                            className={`h-6 rounded-lg text-[11px] font-bold border transition ${
                              selectedDifficulty === d.id
                                ? d.id === 'hard'
                                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                                  : isPool
                                  ? 'bg-sky-400 text-slate-950 border-sky-300'
                                  : 'bg-emerald-400 text-slate-950 border-emerald-300'
                                : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                            }`}
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => onStartMatch('ai', selectedDifficulty)}
                    className={`h-10 w-full rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg active:scale-98 transition ${
                      isPool
                        ? 'bg-gradient-to-r from-sky-400 to-blue-500 text-slate-950'
                        : 'bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950'
                    }`}
                  >
                    <Play className="w-4 h-4 fill-current shrink-0" />
                    <span>Играть с ИИ</span>
                  </button>
                </div>

                {/* Card 2: Pass & Play */}
                <div className="rounded-3xl bg-slate-950/75 border border-white/15 p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-white/30 transition">
                  <div className="flex flex-col">
                    <div className="h-11 flex items-center justify-between mb-2.5">
                      <Badge3D theme="amethyst" size="md">
                        <Users className="w-5 h-5 text-white" />
                      </Badge3D>
                      <span className="h-6 px-2.5 inline-flex items-center rounded-full bg-purple-500/20 border border-purple-400/35 text-[10px] font-extrabold text-purple-200 uppercase">
                        2 игрока
                      </span>
                    </div>
                    <h2 className="text-base font-black leading-tight">На одном экране</h2>
                    <p className="text-xs text-slate-300/85 mt-1.5 leading-relaxed min-h-[54px]">
                      Играйте вдвоём с другом на одном смартфоне или планшете, передавая ход по очереди.
                    </p>
                    <div className="mt-3 h-14 flex flex-col justify-center px-3 rounded-2xl bg-black/45 border border-white/10 text-[11px] text-slate-300 leading-snug">
                      <div>• Судейство фолов и счёта</div>
                      <div>• Учёт рекордов в раздел</div>
                    </div>
                  </div>

                  <button
                    onClick={() => onStartMatch('pass_and_play', 'medium')}
                    className="h-10 w-full rounded-2xl bg-white/15 hover:bg-white/25 border border-white/15 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition active:scale-98"
                  >
                    <Users className="w-4 h-4 shrink-0" />
                    <span>Играть вдвоём</span>
                  </button>
                </div>

                {/* Card 3: Free Practice */}
                <div className="rounded-3xl bg-slate-950/75 border border-white/15 p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-white/30 transition">
                  <div className="flex flex-col">
                    <div className="h-11 flex items-center justify-between mb-2.5">
                      <Badge3D theme="platinum" size="md">
                        <Target className="w-5 h-5 text-white" />
                      </Badge3D>
                      <span className="h-6 px-2.5 inline-flex items-center rounded-full bg-white/10 border border-white/15 text-[10px] font-extrabold text-slate-200 uppercase">
                        Соло
                      </span>
                    </div>
                    <h2 className="text-base font-black leading-tight">Тренировка</h2>
                    <p className="text-xs text-slate-300/85 mt-1.5 leading-relaxed min-h-[54px]">
                      {isPool
                        ? 'Отрабатывайте разбой, выходы битком на оттяжке и накате, а также дуплеты от борта.'
                        : 'Тренируйте строгие узкие лузы, «свояки» и выбор любого шара битком без потери хода.'}
                    </p>
                    <div className="mt-3 h-14 flex flex-col justify-center px-3 rounded-2xl bg-black/45 border border-white/10 text-[11px] text-slate-300 leading-snug">
                      <div>• Отмена последнего удара ↺</div>
                      <div>• Любое число подходов</div>
                    </div>
                  </div>

                  <button
                    onClick={() => onStartMatch('practice', 'easy')}
                    className="h-10 w-full rounded-2xl bg-white/15 hover:bg-white/25 border border-white/15 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition active:scale-98"
                  >
                    <Target className="w-4 h-4 shrink-0" />
                    <span>Тренироваться</span>
                  </button>
                </div>

                {/* Card 4: Blitz Time-Attack */}
                <div className="rounded-3xl bg-gradient-to-b from-amber-500/15 via-slate-950/80 to-slate-950/90 border border-amber-400/40 p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-amber-300/65 transition">
                  <div className="flex flex-col">
                    <div className="h-11 flex items-center justify-between mb-2.5">
                      <Badge3D theme="gold" size="md">
                        <Timer className="w-5 h-5 text-white" />
                      </Badge3D>
                      <span className="h-6 px-2.5 inline-flex items-center rounded-full bg-amber-400/20 border border-amber-300/40 text-[10px] font-black text-amber-200 uppercase tabular-nums">
                        {isPool ? '90 сек' : '120 сек'}
                      </span>
                    </div>
                    <h2 className="text-base font-black leading-tight">Блиц на время</h2>
                    <p className="text-xs text-slate-300/85 mt-1.5 leading-relaxed min-h-[54px]">
                      {isPool
                        ? 'Скоростная атака! Серии до x5 комбо, +6 сек за шар и мгновенное перестроение пирамиды.'
                        : 'Скоростная пирамида! Любой биток: +8 сек за чужого и двойные очки +12 сек за «свояка»!'}
                    </p>
                    <div className="mt-3 h-14 flex items-center justify-between px-3 rounded-2xl bg-black/50 border border-amber-400/25 text-xs tabular-nums">
                      <span className="text-slate-300 font-semibold">Личный рекорд:</span>
                      <span className="font-black text-amber-300">
                        {stats.bestBlitzScore ?? 0} очк.
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => onStartMatch('blitz', 'medium')}
                    className="h-10 w-full rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg active:scale-98 transition"
                  >
                    <Timer className="w-4 h-4 shrink-0" />
                    <span>Играть Блиц</span>
                  </button>
                </div>
              </div>

              {/* DAILY QUESTS — Proportional 3-Column Equal Cards */}
              <div className="rounded-3xl bg-slate-950/80 border border-white/12 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                  <div className="flex items-center gap-2">
                    <Gift className="w-4 h-4 text-amber-300 shrink-0" />
                    <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-200">
                      Задания дня ({isPool ? 'Пул' : 'Русский бильярд'})
                    </h3>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Выполняйте задачи и забирайте бонусный XP в ранг раздела
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
                  {dailyQuests.map((q) => {
                    const pct = Math.min(
                      100,
                      Math.round((q.progress / Math.max(1, q.target)) * 100)
                    );
                    const isCompleted = q.progress >= q.target;
                    const readyToClaim = isCompleted && !q.claimed;
                    return (
                      <div
                        key={q.id}
                        className={`rounded-2xl p-3.5 border flex flex-col justify-between gap-3 transition ${
                          readyToClaim
                            ? 'bg-amber-400/15 border-amber-400/60 shadow-[0_0_15px_rgba(251,191,36,0.18)]'
                            : q.claimed
                            ? 'bg-emerald-500/10 border-emerald-500/30 opacity-90'
                            : 'bg-white/[0.04] border-white/10'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <Badge3D
                              theme={
                                q.claimed
                                  ? 'emerald'
                                  : isCompleted
                                  ? 'gold'
                                  : isPool
                                  ? 'sapphire'
                                  : 'amber'
                              }
                              size="sm"
                            >
                              <span className="text-sm leading-none">{q.icon}</span>
                            </Badge3D>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold truncate">{q.title}</div>
                              <div className="text-[11px] text-slate-300/85 leading-snug mt-0.5">
                                {q.description}
                              </div>
                            </div>
                          </div>
                          <span className="h-6 inline-flex items-center shrink-0 px-2 rounded-lg bg-black/55 border border-white/10 text-[10px] font-black text-amber-300 tabular-nums">
                            +{q.rewardXp} XP
                          </span>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[10px] font-bold text-slate-300 mb-1.5 tabular-nums">
                            <span>
                              Прогресс: {q.progress} / {q.target}
                            </span>
                            {q.claimed && (
                              <span className="text-emerald-300 flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 shrink-0" /> Получено
                              </span>
                            )}
                          </div>
                          <div className="h-2 rounded-full bg-black/60 overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className={`h-full rounded-full transition-all ${
                                isCompleted
                                  ? 'bg-gradient-to-r from-amber-300 to-emerald-400'
                                  : isPool
                                  ? 'bg-sky-400'
                                  : 'bg-emerald-400'
                              }`}
                            />
                          </div>

                          {readyToClaim && (
                            <button
                              onClick={() => handleClaimQuest(q.id)}
                              className="mt-2.5 h-8 w-full rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs transition active:scale-98"
                            >
                              Забрать +{q.rewardXp} XP
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== TAB: TOURNAMENT CUP ==================== */}
          {activeTab === 'cup' && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              {/* Cup Banner */}
              <div className="rounded-3xl bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-black/40 border border-amber-400/40 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <img
                    src={
                      isPool
                        ? '/assets/icon-trophy-pool-3d.png'
                        : '/assets/icon-trophy-russian-3d.png'
                    }
                    alt="3D Кубок"
                    className="w-16 h-16 rounded-2xl object-cover border-2 border-amber-300/60 shadow-[0_8px_24px_rgba(245,158,11,0.35)]"
                  />
                  <div>
                    <h2 className="text-base sm:text-xl font-black text-amber-200">
                      {tournament.cupTitle}
                    </h2>
                    <p className="text-xs text-slate-200/85">
                      Плей-офф на выбывание из 8 игроков • Завоёвано титулов:{' '}
                      <strong className="text-amber-300">
                        {tournament.trophiesWon}
                      </strong>
                    </p>
                  </div>
                </div>

                {/* Action CTA for current stage */}
                <div className="flex items-center gap-2">
                  {(() => {
                    const activeMatch =
                      getActivePlayerTournamentMatch(tournament);
                    if (tournament.stage === 'champion') {
                      return (
                        <button
                          onClick={() =>
                            setTournament(
                              createFreshTournament(mode, tournament.trophiesWon)
                            )
                          }
                          className="px-4 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-lg transition"
                        >
                          <RotateCcw className="w-4 h-4" /> Новый сезон Кубка
                        </button>
                      );
                    }
                    if (tournament.stage === 'eliminated') {
                      return (
                        <button
                          onClick={() =>
                            setTournament(
                              createFreshTournament(mode, tournament.trophiesWon)
                            )
                          }
                          className="px-4 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 transition"
                        >
                          <RotateCcw className="w-4 h-4" /> Начать Кубок заново
                        </button>
                      );
                    }
                    if (!activeMatch) return null;
                    const opp = activeMatch.p1.isPlayer
                      ? activeMatch.p2
                      : activeMatch.p1;
                    const stageLabel =
                      tournament.stage === 'quarterfinal'
                        ? '1/4 финала'
                        : tournament.stage === 'semifinal'
                        ? 'Полуфинал'
                        : 'Гранд-Финал';
                    return (
                      <button
                        onClick={() =>
                          onStartMatch('tournament', opp.difficulty, undefined, {
                            opponentName: `${opp.avatar} ${opp.name}`,
                            stageLabel,
                          })
                        }
                        className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg transition active:scale-95"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>
                          Играть {stageLabel} vs {opp.name}
                        </span>
                      </button>
                    );
                  })()}
                </div>
              </div>

              {/* Champion / Eliminated Status Callout */}
              {tournament.stage === 'champion' && (
                <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400/50 p-4 text-center">
                  <div className="text-lg font-black text-emerald-300">
                    🎉 ВЫ — ЧЕМПИОН КУБКА!
                  </div>
                  <p className="text-xs text-slate-200 mt-1">
                    Все три стадии плей-офф пройдены без поражений! Начните новый сезон, чтобы защитить титул.
                  </p>
                </div>
              )}

              {tournament.stage === 'eliminated' && (
                <div className="rounded-2xl bg-red-500/15 border border-red-400/40 p-4 text-center">
                  <div className="text-base font-black text-red-300">
                    Выбывание из сетки плей-офф
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    В кубковых матчах поражение завершает выступление. Нажмите «Начать Кубок заново» для нового похода за трофеем!
                  </p>
                </div>
              )}

              {/* 3-Column Symmetrical Playoff Bracket Table: 1/4 -> 1/2 -> Grand Final */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                <BracketColumn
                  title="1/4 финала"
                  matches={tournament.matches.filter(
                    (m) => m.stage === 'quarterfinal'
                  )}
                  placeholderCount={0}
                />
                <BracketColumn
                  title="Полуфинал"
                  matches={tournament.matches.filter(
                    (m) => m.stage === 'semifinal'
                  )}
                  placeholderCount={
                    2 -
                    tournament.matches.filter((m) => m.stage === 'semifinal')
                      .length
                  }
                />
                <BracketColumn
                  title="Гранд-Финал 🏆"
                  matches={tournament.matches.filter((m) => m.stage === 'final')}
                  placeholderCount={
                    1 -
                    tournament.matches.filter((m) => m.stage === 'final').length
                  }
                />
              </div>
            </motion.div>
          )}

          {/* ==================== TAB: CHALLENGES ==================== */}
          {activeTab === 'challenges' && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3"
            >
              <div>
                <h2 className="text-base sm:text-lg font-black">
                  {isPool
                    ? 'Трюковые испытания Американского пула'
                    : 'Классические бильярдные этюды Русской пирамиды'}
                </h2>
                <p className="text-xs text-slate-300/80">
                  Пройдено {completedChallenges.length} из {challenges.length} — завершение открывает специальные достижения раздела!
                </p>
              </div>

              {/*dividers/grid for Challenges*/}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch">
                {challenges.map((ch, idx) => {
                  const done = completedChallenges.includes(ch.id);
                  return (
                    <div
                      key={ch.id}
                      className={`rounded-2xl p-4 border flex flex-col justify-between gap-3.5 transition ${
                        done
                          ? 'bg-emerald-500/15 border-emerald-400/50'
                          : 'bg-slate-950/75 border-white/12 hover:border-white/25'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Badge3D
                              theme={done ? 'emerald' : isPool ? 'sapphire' : 'amber'}
                              size="sm"
                            >
                              <span className="text-xs font-black tabular-nums">
                                #{idx + 1}
                              </span>
                            </Badge3D>
                            <h3 className="text-sm font-black truncate">{ch.title}</h3>
                          </div>
                          {done ? (
                            <span className="h-6 inline-flex items-center gap-1 px-2.5 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold shrink-0">
                              <CheckCircle2 className="w-3 h-3 shrink-0" /> Пройдено
                            </span>
                          ) : (
                            <span className="h-6 inline-flex items-center px-2.5 rounded-full bg-white/10 border border-white/10 text-slate-300 text-[10px] font-bold tabular-nums shrink-0">
                              Ударов: {ch.maxShots}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-300/85 mt-2 leading-relaxed min-h-[38px]">
                          {ch.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2 min-h-[22px]">
                          {ch.requireSvoyak && (
                            <span className="h-5 inline-flex items-center px-2 rounded-md bg-amber-400/20 border border-amber-400/30 text-amber-300 text-[10px] font-bold">
                              Требуется Свояк
                            </span>
                          )}
                          {ch.requireBank && (
                            <span className="h-5 inline-flex items-center px-2 rounded-md bg-sky-400/20 border border-sky-400/30 text-sky-300 text-[10px] font-bold">
                              Дуплет от борта
                            </span>
                          )}
                          {ch.targetPots >= 2 && (
                            <span className="h-5 inline-flex items-center px-2 rounded-md bg-purple-400/20 border border-purple-400/30 text-purple-300 text-[10px] font-bold tabular-nums">
                              Цель: {ch.targetPots} шара
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        onClick={() => onStartMatch('challenge', 'medium', ch.id)}
                        className={`h-9 w-full rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition active:scale-98 ${
                          done
                            ? 'bg-white/15 hover:bg-white/25 text-white'
                            : isPool
                            ? 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                            : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                        }`}
                      >
                        <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                        <span>{done ? 'Сыграть снова' : 'Начать испытание'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* ==================== TAB: ARSENAL (CUES & CLOTHS) ==================== */}
          {activeTab === 'arsenal' && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              {/* Luxury 3D Studio Cue Showcase Banner */}
              <div className="relative overflow-hidden rounded-3xl border border-amber-400/35 bg-slate-950 p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-2xl">
                <img
                  src={
                    isPool
                      ? '/assets/cues-showcase-pool-3d.png'
                      : '/assets/cues-showcase-russian-3d.png'
                  }
                  alt="3D Мастерская киёв"
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-45"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/90 via-black/65 to-transparent" />
                <div className="relative z-10 max-w-lg">
                  <div className="text-[11px] font-black uppercase tracking-widest text-amber-300">
                    Премиальный 3D-Арсенал • {isPool ? 'Пул 8-Ball' : 'Русская Пирамида'}
                  </div>
                  <h2 className="text-lg sm:text-xl font-black mt-0.5">
                    Коллекционные кии и турнирное сукно
                  </h2>
                  <p className="text-xs text-slate-200/85 mt-1 leading-relaxed">
                    {isPool
                      ? 'Кленовые и карбоновые 3D-шафты с перламутровой инкрустацией, кожаной обмоткой и многослойной наклейкой Kamui.'
                      : 'Мастеровые 3D-кии ручной работы с классическими коронными запилами из граба, тюльпанового дерева и чёрного эбена.'}{' '}
                    Открыто наград раздела:{' '}
                    <strong className="text-amber-300 tabular-nums">{unlockedCount}</strong>
                  </p>
                </div>
              </div>

              {/* Cues Section */}
              <div>
                <h3 className="text-base font-black mb-2.5">
                  Выберите игровой 3D-кий
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-stretch">
                  {cues.map((cue) => {
                    const isUnlocked = unlockedCount >= cue.requiredAchievements;
                    const isSelected = loadout.cueId === cue.id;
                    return (
                      <div
                        key={cue.id}
                        className={`rounded-2xl p-4 border transition flex flex-col justify-between gap-3.5 ${
                          isSelected
                            ? 'bg-amber-400/15 border-amber-400 shadow-[0_10px_28px_rgba(245,158,11,0.18)]'
                            : isUnlocked
                            ? 'bg-slate-950/75 border-white/15 hover:border-white/30'
                            : 'bg-slate-950/45 border-white/8 opacity-75'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 h-6">
                            <h3 className="text-sm font-black truncate">{cue.name}</h3>
                            {isSelected ? (
                              <span className="h-5 inline-flex items-center px-2.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black shadow shrink-0">
                                Выбран
                              </span>
                            ) : !isUnlocked ? (
                              <span className="h-5 inline-flex items-center gap-1 px-2 rounded-full bg-amber-400/15 border border-amber-400/30 text-[10px] font-bold text-amber-300 tabular-nums shrink-0">
                                <Lock className="w-3 h-3 shrink-0" /> {cue.requiredAchievements} ачив.
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-slate-300/85 mt-1 min-h-[34px] leading-snug">
                            {cue.description}
                          </p>

                          <div className="mt-2.5">
                            <Cue3DPreviewCanvas cue={cue} mode={mode} />
                          </div>
                        </div>

                        <button
                          disabled={!isUnlocked || isSelected}
                          onClick={() => handleSelectCue(cue.id)}
                          className={`h-9 w-full rounded-xl text-xs font-extrabold transition ${
                            isSelected
                              ? 'bg-amber-400/20 border border-amber-400/35 text-amber-200 cursor-default'
                              : isUnlocked
                              ? 'bg-white/15 hover:bg-white/25 text-white'
                              : 'bg-white/5 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {isSelected
                            ? 'Используется в матчах'
                            : isUnlocked
                            ? 'Выбрать кий'
                            : `Нужно ещё ${
                                cue.requiredAchievements - unlockedCount
                              } ачив.`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Cloths Section — Proportional 2:1 3D Table Swatches */}
              <div>
                <h3 className="text-base font-black mb-2.5">
                  Турнирное сукно 3D-стола
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-stretch">
                  {cloths.map((cl) => {
                    const isUnlocked = unlockedCount >= cl.requiredAchievements;
                    const isSelected = loadout.clothId === cl.id;
                    return (
                      <div
                        key={cl.id}
                        className={`rounded-2xl p-4 border transition flex items-center justify-between gap-3.5 ${
                          isSelected
                            ? 'bg-amber-400/15 border-amber-400'
                            : isUnlocked
                            ? 'bg-slate-950/75 border-white/15 hover:border-white/30'
                            : 'bg-slate-950/45 border-white/8 opacity-70'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <ClothTableSwatch3D
                            primaryColor={cl.primaryColor}
                            secondaryColor={cl.secondaryColor}
                            mode={mode}
                          />
                          <div className="min-w-0">
                            <h3 className="text-sm font-black truncate leading-tight">
                              {cl.name}
                            </h3>
                            <p className="text-[11px] text-slate-300/85 line-clamp-2 mt-0.5 leading-snug">
                              {cl.description}
                            </p>
                          </div>
                        </div>

                        <button
                          disabled={!isUnlocked || isSelected}
                          onClick={() => handleSelectCloth(cl.id)}
                          className={`h-9 min-w-[92px] px-3 rounded-xl text-xs font-extrabold shrink-0 tabular-nums transition ${
                            isSelected
                              ? 'bg-amber-400 text-slate-950'
                              : isUnlocked
                              ? 'bg-white/15 hover:bg-white/25 text-white'
                              : 'bg-white/5 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          {isSelected
                            ? 'Выбрано'
                            : isUnlocked
                            ? 'Выбрать'
                            : `${cl.requiredAchievements} ачив.`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== TAB: ACHIEVEMENTS ==================== */}
          {activeTab === 'achievements' && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-black">
                    Достижения раздела:{' '}
                    {isPool ? 'Американский пул' : 'Русский бильярд'}
                  </h2>
                  <p className="text-xs text-slate-300/80 tabular-nums">
                    Независимая коллекция 3D-медалей только для этого вида бильярда (открыто{' '}
                    {unlockedCount} из {achievements.length})
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                {achievements.map((ach) => {
                  const pct = Math.min(
                    100,
                    Math.round((ach.progress / ach.target) * 100)
                  );
                  return (
                    <div
                      key={ach.id}
                      className={`rounded-2xl p-4 border transition flex items-center gap-3.5 ${
                        ach.unlocked
                          ? 'bg-gradient-to-r from-amber-500/20 to-yellow-500/10 border-amber-400/50 shadow-md'
                          : 'bg-slate-950/75 border-white/10 opacity-90'
                      }`}
                    >
                      <Badge3D
                        theme={
                          ach.unlocked
                            ? 'gold'
                            : pct > 0
                            ? isPool
                              ? 'sapphire'
                              : 'emerald'
                            : 'locked'
                        }
                        size="lg"
                        shape="shield"
                        className={!ach.unlocked && pct === 0 ? 'opacity-65 grayscale' : ''}
                      >
                        <span className="text-xl leading-none">{ach.icon}</span>
                      </Badge3D>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-black truncate">
                            {ach.title}
                          </h3>
                          {ach.unlocked ? (
                            <span className="h-5 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300 bg-emerald-500/20 border border-emerald-400/35 px-2 rounded-full shrink-0">
                              <CheckCircle2 className="w-3 h-3 shrink-0" /> Открыто
                            </span>
                          ) : (
                            <span className="h-5 inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 tabular-nums shrink-0">
                              <Lock className="w-3 h-3 shrink-0" /> {ach.progress}/
                              {ach.target}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-300/85 mt-1 leading-snug min-h-[32px]">
                          {ach.description}
                        </p>

                        <div className="mt-2 flex items-center gap-2.5">
                          <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className={`h-full rounded-full transition-all duration-500 ${
                                ach.unlocked
                                  ? 'bg-gradient-to-r from-amber-400 to-yellow-300'
                                  : isPool
                                  ? 'bg-sky-400'
                                  : 'bg-emerald-400'
                              }`}
                            />
                          </div>
                          <span className="w-10 text-right text-[10px] font-bold tabular-nums text-slate-300">
                            {pct}%
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* ==================== TAB: STATS (KPI CARDS + ANALYTICAL TABLE) ==================== */}
          {activeTab === 'stats' && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-black">
                    Аналитика и статистика:{' '}
                    {isPool ? 'Американский пул' : 'Русский бильярд'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Хранится изолированно в{' '}
                    <code className="text-amber-300">
                      {isPool ? 'pool_stats' : 'russian_stats'}
                    </code>
                  </p>
                </div>

                {!confirmReset ? (
                  <button
                    onClick={() => setConfirmReset(true)}
                    className="h-9 flex items-center gap-1.5 px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 text-red-300 text-xs font-bold transition"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" /> Сбросить раздел
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleResetThisMode}
                      className="h-9 px-3 rounded-xl bg-red-500 text-white text-xs font-black"
                    >
                      Подтвердить сброс
                    </button>
                    <button
                      onClick={() => setConfirmReset(false)}
                      className="h-9 px-3 rounded-xl bg-white/10 text-xs font-bold"
                    >
                      Отмена
                    </button>
                  </div>
                )}
              </div>

              {/* 4 Proportional Top KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-stretch">
                <StatCard label="Матчей сыграно" value={stats.matchesPlayed} />
                <StatCard
                  label="Победы (Winrate)"
                  value={`${stats.matchesWon} (${winRatePct}%)`}
                  accent
                />
                <StatCard
                  label="Лучшая серия с кия"
                  value={stats.bestRun}
                  accent
                />
                <StatCard
                  label="Рекорд в Блице"
                  value={`${stats.bestBlitzScore ?? 0} очк.`}
                  accent
                />
              </div>

              {/* Full Proportional Analytical Table */}
              <div className="rounded-2xl bg-slate-950/85 border border-white/12 overflow-hidden shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse tabular-nums">
                    <thead>
                      <tr className="bg-white/[0.04] border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="py-3 px-4 text-left font-extrabold">Показатель дисциплины</th>
                        <th className="py-3 px-4 text-right font-extrabold">Значение</th>
                        <th className="py-3 px-4 text-right font-extrabold">Доля / Прогресс</th>
                        <th className="py-3 px-4 text-left font-extrabold w-40 hidden sm:table-cell">Шкала</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8 text-slate-200">
                      {[
                        {
                          name: 'Результативность ударов (Точность)',
                          val: `${stats.shotsWithPot} / ${stats.totalShots}`,
                          pct: accuracyPct,
                        },
                        {
                          name: 'Процент побед в матчах',
                          val: `${stats.matchesWon} / ${stats.matchesPlayed}`,
                          pct: winRatePct,
                        },
                        {
                          name: 'Всего забито шаров в лузы',
                          val: `${stats.totalBallsPocketed}`,
                          pct: Math.min(100, Math.round((stats.totalBallsPocketed / 100) * 100)),
                        },
                        {
                          name: isPool
                            ? 'Забито дуплетов от борта'
                            : 'Забито «свояков» (биток от шара)',
                          val: `${isPool ? stats.bankShots : stats.svoyaks}`,
                          pct: Math.min(
                            100,
                            Math.round(
                              (((isPool ? stats.bankShots : stats.svoyaks) || 0) / 15) * 100
                            )
                          ),
                        },
                        {
                          name: 'Пройдено трюковых испытаний',
                          val: `${completedChallenges.length} / ${challenges.length}`,
                          pct: Math.round(
                            (completedChallenges.length / Math.max(1, challenges.length)) * 100
                          ),
                        },
                        {
                          name: 'Открыто достижений раздела',
                          val: `${unlockedCount} / ${achievements.length}`,
                          pct: Math.round(
                            (unlockedCount / Math.max(1, achievements.length)) * 100
                          ),
                        },
                      ].map((row) => (
                        <tr key={row.name} className="hover:bg-white/[0.03]">
                          <td className="py-2.5 px-4 font-semibold text-slate-200">
                            {row.name}
                          </td>
                          <td className="py-2.5 px-4 text-right font-black text-white">
                            {row.val}
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold text-amber-300">
                            {row.pct}%
                          </td>
                          <td className="py-2.5 px-4 hidden sm:table-cell">
                            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                              <div
                                style={{ width: `${row.pct}%` }}
                                className={`h-full rounded-full ${
                                  isPool
                                    ? 'bg-gradient-to-r from-sky-400 to-cyan-300'
                                    : 'bg-gradient-to-r from-amber-400 to-emerald-400'
                                }`}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== TAB: RULES ==================== */}
          {activeTab === 'rules' && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-3xl bg-black/35 border border-white/10 p-5 space-y-3 text-xs sm:text-sm leading-relaxed text-slate-200"
            >
              {isPool ? (
                <>
                  <h2 className="text-base sm:text-lg font-black text-sky-300">
                    Правила: Американский пул (Восьмёрка / 8-Ball)
                  </h2>
                  <ul className="list-disc pl-5 space-y-1.5">
                    <li>
                      <strong>Цель игры:</strong> после разбоя первым забить все 7 шаров своей группы (<strong>Сплошные 1–7</strong> или <strong>Полосатые 9–15</strong>), а затем легально забить чёрный шар <strong>№8</strong> в предварительно заказанную лузу.
                    </li>
                    <li>
                      <strong>Открытый стол:</strong> после разбоя стол остаётся открытым до первого забитого с игры шара — он и закрепляет за вами группу шаров.
                    </li>
                    <li>
                      <strong>Заказ лузы на 8-ку:</strong> когда ваша группа забита, коснитесь любой из 6 подсвеченных луз на столе (или кнопки в верхней панели), чтобы заказать лузу для решающего удара.
                    </li>
                    <li>
                      <strong>Фолы и «Шар в руке»:</strong> падение белого битка в лузу, первое касание чужого шара или отсутствие касания борта передают сопернику «Шар в руке» — свободное перемещение битка в любую точку стола! Досрочно забитая восьмёрка означает поражение в партии.
                    </li>
                  </ul>
                </>
              ) : (
                <>
                  <h2 className="text-base sm:text-lg font-black text-amber-300">
                    Правила: Русский бильярд (Свободная пирамида / «Американка»)
                  </h2>
                  <ul className="list-disc pl-5 space-y-1.5">
                    <li>
                      <strong>Геометрия стола:</strong> увеличенный 12-футовый стол с сукном классического зелёного цвета, крупные тяжёлые шары цвета слоновой кости и <strong>строгие узкие лузы</strong>, требующие ювелирной точности (используйте колесо микроподстройки слева!).
                    </li>
                    <li>
                      <strong>Любой шар — биток!</strong> Начальный разбой производится тёмно-красным шаром из «дома». На всех последующих ударах вы можете <strong>коснуться ЛЮБОГО шара на столе</strong>, чтобы сделать его битком!
                    </li>
                    <li>
                      <strong>Чужие и «Свояки»:</strong> засчитывается как прицельный шар («чужой»), так и сам биток («свояк»), если он упал в лузу после соударения с другим шаром!
                    </li>
                    <li>
                      <strong>Счёт и штрафы:</strong> побеждает игрок, первым забивший <strong>8 шаров</strong>. При промахе мимо всех шаров или отсутствии касания борта со счёта нарушителя списывается и выставляется на точку пирамиды 1 шар.
                    </li>
                  </ul>
                </>
              )}
            </motion.div>
          )}
        </div>
      </main>
    </div>
  );
}

function StatCard({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string | number;
  accent?: boolean;
}) {
  return (
    <div className="rounded-2xl bg-slate-950/85 border border-white/12 p-4 flex flex-col justify-between min-h-[82px] tabular-nums">
      <div className="text-[11px] text-slate-400 font-semibold leading-tight">
        {label}
      </div>
      <div
        className={`text-xl font-black mt-1.5 leading-none ${
          accent ? 'text-amber-300' : 'text-white'
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function BracketColumn({
  title,
  matches,
  placeholderCount,
}: {
  title: string;
  matches: BracketMatch[];
  placeholderCount: number;
}) {
  return (
    <div className="rounded-2xl bg-slate-950/80 border border-white/12 p-3.5 flex flex-col h-full">
      <div className="h-7 flex items-center justify-between text-xs font-black uppercase tracking-wider text-amber-300/95 border-b border-white/10 pb-2 mb-3">
        <span>{title}</span>
        <span className="text-[10px] text-slate-400 font-bold tabular-nums">
          Матчей: {matches.length + Math.max(0, placeholderCount)}
        </span>
      </div>

      <div className="flex-1 flex flex-col justify-around gap-2.5">
        {matches.map((m) => {
          const involvesPlayer = m.p1.isPlayer || m.p2.isPlayer;
          return (
            <div
              key={m.id}
              className={`rounded-xl p-2.5 border text-xs flex flex-col justify-center gap-1.5 min-h-[82px] ${
                involvesPlayer
                  ? 'bg-amber-400/12 border-amber-400/50 shadow-[0_4px_14px_rgba(245,158,11,0.12)]'
                  : 'bg-white/[0.04] border-white/10'
              }`}
            >
              {[m.p1, m.p2].map((p) => {
                const won = m.winnerId === p.id;
                const lost = m.winnerId !== null && m.winnerId !== p.id;
                return (
                  <div
                    key={p.id}
                    className={`h-7 flex items-center justify-between gap-2 px-2 rounded-lg ${
                      won
                        ? 'bg-emerald-500/20 text-emerald-200 font-extrabold border border-emerald-400/30'
                        : lost
                        ? 'opacity-45 line-through text-slate-400'
                        : p.isPlayer
                        ? 'bg-amber-400/10 text-amber-200 font-bold'
                        : 'text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-md bg-black/45 flex items-center justify-center text-xs shrink-0 leading-none">
                        {p.avatar}
                      </span>
                      <span className="truncate">{p.name}</span>
                    </div>
                    {won && (
                      <span className="w-4 h-4 rounded-full bg-emerald-400/25 text-emerald-300 flex items-center justify-center text-[10px] shrink-0">
                        ✓
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}

        {Array.from({ length: Math.max(0, placeholderCount) }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl p-2.5 border border-dashed border-white/12 bg-black/30 min-h-[82px] flex items-center justify-center text-[11px] text-slate-400 text-center"
          >
            Ожидание победителей стадии...
          </div>
        ))}
      </div>
    </div>
  );
}
