'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Settings,
  Trophy,
  ChevronRight,
  Volume2,
  Vibrate,
  Sliders,
  Sparkles,
  Maximize2,
  Smartphone,
  X,
  User,
  Download,
  Upload,
  Search,
} from 'lucide-react';
import { GameMode, GlobalSettings } from '@/types/billiards';
import {
  exportAllGameDataJson,
  importAllGameDataJson,
  loadGlobalSettings,
  loadModeAchievements,
  loadModeStats,
} from '@/lib/storage';
import {
  computeModeRank,
  loadTournamentState,
  RankInfo,
} from '@/lib/tournament';
import { Badge3D } from '@/components/Graphics3D';

interface MainHubViewProps {
  settings: GlobalSettings;
  onUpdateSettings: (next: GlobalSettings) => void;
  onSelectMode: (mode: GameMode) => void;
}

const AVATAR_OPTIONS = ['🎱', '👑', '🦅', '🦁', '⚡', '🎯', '🐯', '💎'];

export default function MainHubView({
  settings,
  onUpdateSettings,
  onSelectMode,
}: MainHubViewProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [poolSummary, setPoolSummary] = useState<{
    wins: number;
    matches: number;
    unlocked: number;
    totalAch: number;
    trophies: number;
    rank: RankInfo | null;
  }>({
    wins: 0,
    matches: 0,
    unlocked: 0,
    totalAch: 18,
    trophies: 0,
    rank: null,
  });
  const [rusSummary, setRusSummary] = useState<{
    wins: number;
    matches: number;
    unlocked: number;
    totalAch: number;
    trophies: number;
    rank: RankInfo | null;
  }>({
    wins: 0,
    matches: 0,
    unlocked: 0,
    totalAch: 18,
    trophies: 0,
    rank: null,
  });

  const refreshSummaries = useCallback(() => {
    const pStats = loadModeStats('pool');
    const pAch = loadModeAchievements('pool');
    const pCup = loadTournamentState('pool');
    setPoolSummary({
      wins: pStats.matchesWon,
      matches: pStats.matchesPlayed,
      unlocked: pAch.filter((a) => a.unlocked).length,
      totalAch: pAch.length,
      trophies: pCup.trophiesWon,
      rank: computeModeRank('pool', pStats, pCup.trophiesWon),
    });

    const rStats = loadModeStats('russian');
    const rAch = loadModeAchievements('russian');
    const rCup = loadTournamentState('russian');
    setRusSummary({
      wins: rStats.matchesWon,
      matches: rStats.matchesPlayed,
      unlocked: rAch.filter((a) => a.unlocked).length,
      totalAch: rAch.length,
      trophies: rCup.trophiesWon,
      rank: computeModeRank('russian', rStats, rCup.trophiesWon),
    });
  }, []);

  useEffect(() => {
    refreshSummaries();
  }, [refreshSummaries]);

  const handleExportSave = () => {
    const json = exportAllGameDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `billiards-2in1-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice('Резервная копия успешно сохранена в файл .json!');
  };

  const handleImportSave = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importAllGameDataJson(String(reader.result ?? ''));
      if (ok) {
        setBackupNotice('Сохранения обоих разделов успешно восстановлены!');
        onUpdateSettings(loadGlobalSettings());
        refreshSummaries();
      } else {
        setBackupNotice('Ошибка: файл не является корректным сохранением Бильярда 2-в-1.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleRequestFullscreenLandscape = async () => {
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      const scr = screen as Screen & {
        orientation?: { lock?: (mode: string) => Promise<void> };
      };
      if (scr.orientation?.lock) {
        await scr.orientation.lock('landscape');
      }
    } catch {
      // Fallback: toggle CSS 90deg landscape helper
      onUpdateSettings({
        ...settings,
        forceLandscapeRotate: !settings.forceLandscapeRotate,
      });
    }
  };

  return (
    <div
      style={{
        background:
          'radial-gradient(circle at 18% 18%, rgba(14,165,233,0.14) 0%, transparent 45%), radial-gradient(circle at 82% 82%, rgba(16,185,129,0.14) 0%, transparent 45%), linear-gradient(135deg, #060913 0%, #0d1726 52%, #0a1610 100%)',
      }}
      className="relative flex flex-col w-full h-full overflow-y-auto text-white select-none"
    >
      {/* TOP BAR — Uniform h-16 Header & h-10 Action Buttons */}
      <header className="relative z-10 shrink-0 flex items-center justify-between gap-3 px-4 sm:px-8 h-16 border-b border-white/10 bg-slate-950/85">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/android-chrome-512x512.png"
            alt="Бильярд 2-в-1"
            className="w-11 h-11 rounded-2xl object-cover border border-amber-400/60 shadow-[0_4px_14px_rgba(245,158,11,0.3)] shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-base sm:text-xl font-black tracking-tight flex items-center gap-2 leading-tight">
              <span className="truncate">БИЛЬЯРД 2-в-1</span>
              <span className="hidden sm:inline-flex items-center h-5 text-[10px] font-extrabold uppercase px-2.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 shrink-0">
                3D Pro Physics
              </span>
            </h1>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              Два независимых бильярда • Раздельная статистика, ранги и турниры
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => {
              setBackupNotice(null);
              setShowProfile(true);
            }}
            className="h-10 flex items-center gap-2 px-3 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-xs font-extrabold text-amber-200 transition active:scale-95"
            title="Профиль игрока и резервное копирование сохранений"
          >
            <span className="text-sm leading-none">{settings.playerAvatar || '🎱'}</span>
            <span className="max-w-[92px] truncate">
              {settings.playerName || 'Вы'}
            </span>
          </button>

          <button
            onClick={() =>
              onUpdateSettings({
                ...settings,
                forceLandscapeRotate: !settings.forceLandscapeRotate,
              })
            }
            className={`h-10 flex items-center gap-1.5 px-3 rounded-xl text-xs font-bold border transition active:scale-95 ${
              settings.forceLandscapeRotate
                ? 'bg-amber-400/25 border-amber-400 text-amber-200'
                : 'bg-white/10 border-white/10 text-slate-200 hover:bg-white/20'
            }`}
            title="Повернуть интерфейс горизонтально на вертикальном экране"
          >
            <Smartphone className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline">Поворот 90°</span>
          </button>

          <button
            onClick={handleRequestFullscreenLandscape}
            className="hidden sm:flex w-10 h-10 items-center justify-center rounded-xl bg-white/10 border border-white/10 hover:bg-white/20 text-xs font-bold transition active:scale-95"
            title="Полный экран (Landscape)"
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => setShowSettings(true)}
            className="h-10 flex items-center gap-1.5 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold transition active:scale-95"
          >
            <Settings className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="hidden sm:inline">Настройки</span>
          </button>
        </div>
      </header>

      {/* MAIN TWO GAME MODE CARDS + PROPORTIONAL SUMMARY TABLE */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center p-4 sm:p-6 gap-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 max-w-5xl w-full items-stretch">
          {/* ==================== CARD 1: AMERICAN POOL ==================== */}
          <motion.button
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => onSelectMode('pool')}
            className="group text-left relative overflow-hidden rounded-3xl p-5 sm:p-6 bg-slate-950 border-2 border-sky-400/45 hover:border-sky-300 shadow-[0_18px_44px_rgba(2,132,199,0.26)] flex flex-col justify-between min-h-[304px] transition"
          >
            <img
              src="/assets/hero-pool-balls-3d.png"
              alt="Американский пул 3D"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-55 group-hover:scale-105 group-hover:opacity-65 transition duration-500"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050b16] via-[#071a33]/82 to-[#071a33]/38" />

            {/* Card Header Row (Exact h-12) */}
            <div className="relative z-10 flex items-center justify-between gap-3 h-12">
              <div className="h-7 inline-flex items-center gap-1.5 px-3 rounded-full bg-sky-500/25 border border-sky-300/45 text-sky-100 text-[11px] font-extrabold uppercase tracking-wider">
                <span>Раздел 1</span>
                <span>•</span>
                <span>8-Ball Pool 3D</span>
              </div>
              <img
                src="/assets/icon-trophy-pool-3d.png"
                alt="Кубок Пула"
                className="w-12 h-12 rounded-2xl object-cover border border-sky-300/45 shadow-[0_6px_16px_rgba(0,0,0,0.65)] shrink-0"
              />
            </div>

            {/* Card Body */}
            <div className="relative z-10 mt-6 flex-1 flex flex-col justify-end">
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white group-hover:text-sky-200 transition leading-tight">
                Американский пул
              </h2>
              <p className="text-xs sm:text-sm text-sky-100/90 mt-1.5 leading-relaxed min-h-[56px]">
                Турнирный стол 2:1 с широкими лузами, сплошные и полосатые 3D-шары, «шар в руке» при фоле и решающий удар по чёрной восьмёрке в заказанную лузу.
              </p>

              {poolSummary.rank && (
                <div className="mt-3.5 h-14 px-3 rounded-2xl bg-slate-950/80 border border-sky-300/25 flex items-center gap-3">
                  <Badge3D theme="sapphire" size="sm" shape="circle">
                    <span className="text-sm leading-none">{poolSummary.rank.badge}</span>
                  </Badge3D>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between text-xs leading-none">
                      <span className="font-extrabold text-sky-200 truncate">
                        {poolSummary.rank.title}
                      </span>
                      <span className="text-[11px] font-bold text-slate-200 tabular-nums">
                        {poolSummary.rank.currentXp} XP
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-white/15 overflow-hidden">
                      <div
                        style={{ width: `${poolSummary.rank.progressPct}%` }}
                        className="h-full bg-gradient-to-r from-sky-400 to-cyan-300"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Card Footer Row (Aligned Pills + CTA) */}
            <div className="relative z-10 mt-4 pt-3.5 border-t border-white/15 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                <div className="h-8 flex items-center gap-1.5 px-2.5 rounded-xl bg-slate-950/80 border border-white/15">
                  <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="font-bold text-amber-200">
                    {poolSummary.unlocked}/{poolSummary.totalAch}
                  </span>
                </div>
                <div className="h-8 flex items-center px-2.5 rounded-xl bg-slate-950/80 border border-white/15 text-slate-100 font-semibold">
                  Побед: {poolSummary.wins}
                </div>
                <div className="h-8 flex items-center px-2.5 rounded-xl bg-amber-400/20 border border-amber-400/45 text-amber-200 font-bold">
                  🏆 {poolSummary.trophies}
                </div>
              </div>

              <span className="h-9 inline-flex items-center gap-1 px-4 rounded-xl bg-gradient-to-b from-sky-300 to-sky-500 text-slate-950 font-black text-xs shadow-[0_4px_14px_rgba(56,189,248,0.4)] group-hover:brightness-110 transition shrink-0">
                <span>Играть</span>
                <ChevronRight className="w-4 h-4" />
              </span>
            </div>
          </motion.button>

          {/* ==================== CARD 2: RUSSIAN BILLIARDS ==================== */}
          <motion.button
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => onSelectMode('russian')}
            className="group text-left relative overflow-hidden rounded-3xl p-5 sm:p-6 bg-[#07150d] border-2 border-amber-400/45 hover:border-amber-300 shadow-[0_18px_44px_rgba(16,185,129,0.24)] flex flex-col justify-between min-h-[304px] transition"
          >
            <img
              src="/assets/hero-russian-balls-3d.png"
              alt="Русский бильярд 3D"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-55 group-hover:scale-105 group-hover:opacity-65 transition duration-500"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06110b] via-[#0a2617]/82 to-[#140a07]/38" />

            {/* Card Header Row (Exact h-12) */}
            <div className="relative z-10 flex items-center justify-between gap-3 h-12">
              <div className="h-7 inline-flex items-center gap-1.5 px-3 rounded-full bg-amber-400/25 border border-amber-300/45 text-amber-100 text-[11px] font-extrabold uppercase tracking-wider">
                <span>Раздел 2</span>
                <span>•</span>
                <span>Свободная пирамида 3D</span>
              </div>
              <img
                src="/assets/icon-trophy-russian-3d.png"
                alt="Кубок Пирамиды"
                className="w-12 h-12 rounded-2xl object-cover border border-amber-300/45 shadow-[0_6px_16px_rgba(0,0,0,0.65)] shrink-0"
              />
            </div>

            {/* Card Body */}
            <div className="relative z-10 mt-6 flex-1 flex flex-col justify-end">
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white group-hover:text-amber-200 transition leading-tight">
                Русский бильярд
              </h2>
              <p className="text-xs sm:text-sm text-emerald-50/90 mt-1.5 leading-relaxed min-h-[56px]">
                Красное дерево, зелёное сукно, тяжёлые шары слоновой кости и строгие узкие лузы. Бейте ЛЮБЫМ шаром — в зачёт идут и «чужие», и «свояки» до 8 шаров!
              </p>

              {rusSummary.rank && (
                <div className="mt-3.5 h-14 px-3 rounded-2xl bg-slate-950/80 border border-amber-300/25 flex items-center gap-3">
                  <Badge3D theme="emerald" size="sm" shape="circle">
                    <span className="text-sm leading-none">{rusSummary.rank.badge}</span>
                  </Badge3D>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between text-xs leading-none">
                      <span className="font-extrabold text-amber-200 truncate">
                        {rusSummary.rank.title}
                      </span>
                      <span className="text-[11px] font-bold text-slate-200 tabular-nums">
                        {rusSummary.rank.currentXp} XP
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-white/15 overflow-hidden">
                      <div
                        style={{ width: `${rusSummary.rank.progressPct}%` }}
                        className="h-full bg-gradient-to-r from-amber-400 to-emerald-400"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Card Footer Row (Aligned Pills + CTA) */}
            <div className="relative z-10 mt-4 pt-3.5 border-t border-white/15 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                <div className="h-8 flex items-center gap-1.5 px-2.5 rounded-xl bg-slate-950/80 border border-white/15">
                  <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="font-bold text-amber-200">
                    {rusSummary.unlocked}/{rusSummary.totalAch}
                  </span>
                </div>
                <div className="h-8 flex items-center px-2.5 rounded-xl bg-slate-950/80 border border-white/15 text-slate-100 font-semibold">
                  Побед: {rusSummary.wins}
                </div>
                <div className="h-8 flex items-center px-2.5 rounded-xl bg-amber-400/20 border border-amber-400/45 text-amber-200 font-bold">
                  🏆 {rusSummary.trophies}
                </div>
              </div>

              <span className="h-9 inline-flex items-center gap-1 px-4 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 font-black text-xs shadow-[0_4px_14px_rgba(251,191,36,0.4)] group-hover:brightness-110 transition shrink-0">
                <span>Играть</span>
                <ChevronRight className="w-4 h-4" />
              </span>
            </div>
          </motion.button>
        </div>

        {/* PROPORTIONAL DISCIPLINE COMPARISON & PROGRESS TABLE */}
        <div className="max-w-5xl w-full rounded-2xl bg-slate-950/85 border border-white/12 overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse tabular-nums">
              <thead>
                <tr className="bg-white/[0.04] border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-4 text-left font-extrabold">Параметр / Регламент</th>
                  <th className="py-2.5 px-4 text-center font-extrabold text-sky-300">🎱 Американский пул (8-Ball)</th>
                  <th className="py-2.5 px-4 text-center font-extrabold text-amber-300">👑 Русский бильярд (Пирамида)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-slate-200">
                <tr className="hover:bg-white/[0.02]">
                  <td className="py-2 px-4 font-semibold text-slate-300">Геометрия шаров и луз</td>
                  <td className="py-2 px-4 text-center">Ø 57.2 мм • Широкие приёмистые лузы</td>
                  <td className="py-2 px-4 text-center">Ø 68.0 мм • Строгие узкие губы луз</td>
                </tr>
                <tr className="hover:bg-white/[0.02]">
                  <td className="py-2 px-4 font-semibold text-slate-300">Правило битка и победы</td>
                  <td className="py-2 px-4 text-center">Своя группа (1–7 / 9–15) + №8 на заказ</td>
                  <td className="py-2 px-4 text-center">Любой шар — биток («чужие» и «свояки» до 8)</td>
                </tr>
                <tr className="hover:bg-white/[0.02]">
                  <td className="py-2 px-4 font-semibold text-slate-300">Ваш прогресс (Матчи / Победы / Кубки)</td>
                  <td className="py-2 px-4 text-center font-bold text-sky-200">
                    {poolSummary.matches} матчей • {poolSummary.wins} побед • 🏆 {poolSummary.trophies}
                  </td>
                  <td className="py-2 px-4 text-center font-bold text-amber-200">
                    {rusSummary.matches} матчей • {rusSummary.wins} побед • 🏆 {rusSummary.trophies}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* GLOBAL SETTINGS MODAL */}
      <AnimatePresence>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setShowSettings(false)}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-white/15 rounded-3xl p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black flex items-center gap-2">
                  <Settings className="w-5 h-5 text-amber-400" /> Общие настройки
                </h2>
                <button
                  onClick={() => setShowSettings(false)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-sm">
                {/* Sound Toggle & Volume */}
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-bold">
                      <Volume2 className="w-4 h-4 text-emerald-400" /> Звуковые эффекты
                    </span>
                    <button
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          soundEnabled: !settings.soundEnabled,
                        })
                      }
                      className={`px-3 py-1 rounded-xl text-xs font-black ${
                        settings.soundEnabled
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-white/10 text-slate-400'
                      }`}
                    >
                      {settings.soundEnabled ? 'ВКЛ' : 'ВЫКЛ'}
                    </button>
                  </div>

                  {settings.soundEnabled && (
                    <div className="flex items-center gap-3 pt-1">
                      <span className="text-xs text-slate-400 w-24">Громкость</span>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={settings.soundVolume}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            soundVolume: parseFloat(e.target.value),
                          })
                        }
                        className="flex-1 accent-amber-400"
                      />
                      <span className="text-xs font-bold w-10 text-right">
                        {Math.round(settings.soundVolume * 100)}%
                      </span>
                    </div>
                  )}
                </div>

                {/* Vibration */}
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between">
                  <span className="flex items-center gap-2 font-bold">
                    <Vibrate className="w-4 h-4 text-sky-400" /> Вибрация при ударе
                  </span>
                  <button
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        vibrationEnabled: !settings.vibrationEnabled,
                      })
                    }
                    className={`px-3 py-1 rounded-xl text-xs font-black ${
                      settings.vibrationEnabled
                        ? 'bg-sky-400 text-slate-950'
                        : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    {settings.vibrationEnabled ? 'ВКЛ' : 'ВЫКЛ'}
                  </button>
                </div>

                {/* Aim Sensitivity */}
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-bold">
                      <Sliders className="w-4 h-4 text-amber-400" /> Чувствительность прицела
                    </span>
                    <span className="text-xs font-bold text-amber-300">
                      {settings.aimSensitivity.toFixed(1)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={1.8}
                    step={0.1}
                    value={settings.aimSensitivity}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        aimSensitivity: parseFloat(e.target.value),
                      })
                    }
                    className="w-full accent-amber-400"
                  />
                </div>

                {/* Sniper Aim Magnifier 2.8x */}
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between">
                  <span className="flex items-center gap-2 font-bold">
                    <Search className="w-4 h-4 text-sky-300" /> Прицельная лупа 2.8x (Зум)
                  </span>
                  <button
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        showAimMagnifier: !settings.showAimMagnifier,
                      })
                    }
                    className={`px-3 py-1 rounded-xl text-xs font-black ${
                      settings.showAimMagnifier
                        ? 'bg-sky-400 text-slate-950'
                        : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    {settings.showAimMagnifier ? 'ВКЛ' : 'ВЫКЛ'}
                  </button>
                </div>

                {/* Graphics Quality */}
                <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between">
                  <span className="flex items-center gap-2 font-bold">
                    <Sparkles className="w-4 h-4 text-purple-400" /> Высокая графика (3D блики и тени)
                  </span>
                  <button
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        highQualityGraphics: !settings.highQualityGraphics,
                      })
                    }
                    className={`px-3 py-1 rounded-xl text-xs font-black ${
                      settings.highQualityGraphics
                        ? 'bg-purple-400 text-slate-950'
                        : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    {settings.highQualityGraphics ? 'ВЫСОКАЯ' : 'БАЗОВАЯ'}
                  </button>
                </div>
              </div>

              <button
                onClick={() => setShowSettings(false)}
                className="w-full py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm transition"
              >
                Сохранить и закрыть
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* PLAYER PROFILE & SAVE BACKUP MODAL */}
      <AnimatePresence>
        {showProfile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setShowProfile(false)}
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-amber-400/30 rounded-3xl p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black flex items-center gap-2">
                  <User className="w-5 h-5 text-amber-400" /> Профиль и Сохранения
                </h2>
                <button
                  onClick={() => setShowProfile(false)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Player Name & Avatar */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-400 mb-1">
                    Имя игрока (в матчах и сетке Кубков):
                  </label>
                  <input
                    type="text"
                    maxLength={18}
                    value={settings.playerName}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        playerName: e.target.value,
                      })
                    }
                    placeholder="Введите имя..."
                    className="w-full px-3.5 py-2 rounded-xl bg-black/50 border border-white/15 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <div className="text-xs font-bold text-slate-400 mb-1.5">
                    Эмблема профиля:
                  </div>
                  <div className="grid grid-cols-8 gap-1.5">
                    {AVATAR_OPTIONS.map((av) => (
                      <button
                        key={av}
                        onClick={() =>
                          onUpdateSettings({ ...settings, playerAvatar: av })
                        }
                        className={`h-9 rounded-xl text-lg flex items-center justify-center border transition ${
                          settings.playerAvatar === av
                            ? 'bg-amber-400/25 border-amber-400 scale-105'
                            : 'bg-white/5 border-white/10 hover:bg-white/15'
                        }`}
                      >
                        {av}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Portable JSON Save Export / Import */}
              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  Резервная копия прогресса (.json)
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Экспортируйте все достижения, ранги, кубки и кии обоих разделов (`pool_*` и `russian_*`) в файл или перенесите прогресс на другое устройство.
                </p>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={handleExportSave}
                    className="py-2.5 px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-bold text-xs flex items-center justify-center gap-1.5 transition"
                  >
                    <Download className="w-4 h-4" /> Скачать .json
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="py-2.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-bold text-xs flex items-center justify-center gap-1.5 transition"
                  >
                    <Upload className="w-4 h-4" /> Загрузить .json
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportSave}
                    className="hidden"
                  />
                </div>

                {backupNotice && (
                  <div className="p-2.5 rounded-xl bg-amber-400/15 border border-amber-400/30 text-xs font-bold text-amber-200 text-center">
                    {backupNotice}
                  </div>
                )}
              </div>

              <button
                onClick={() => setShowProfile(false)}
                className="w-full py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm transition"
              >
                Готово
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
