'use client';

import React, { useEffect, useState } from 'react';
import {
  AIDifficulty,
  GameMode,
  GlobalSettings,
  MatchSubMode,
} from '@/types/billiards';
import {
  DEFAULT_SETTINGS,
  loadGlobalSettings,
  saveGlobalSettings,
} from '@/lib/storage';
import { soundEngine } from '@/lib/sound';
import MainHubView from '@/components/MainHubView';
import ModeMenuView, { TabKey } from '@/components/ModeMenuView';
import GameMatchView from '@/components/GameMatchView';

type ScreenRoute =
  | { view: 'hub' }
  | { view: 'mode_menu'; mode: GameMode; initialTab?: TabKey }
  | {
      view: 'match';
      mode: GameMode;
      subMode: MatchSubMode;
      difficulty: AIDifficulty;
      challengeId?: string;
      tournamentMeta?: { opponentName: string; stageLabel: string };
    };

export default function BilliardsApp() {
  const [route, setRoute] = useState<ScreenRoute>({ view: 'hub' });
  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_SETTINGS);
  const [isPortraitViewport, setIsPortraitViewport] = useState(false);

  useEffect(() => {
    const loaded = loadGlobalSettings();
    setSettings(loaded);
    soundEngine.updateSettings(loaded);

    const checkViewport = () => {
      setIsPortraitViewport(window.innerHeight > window.innerWidth);
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  const handleUpdateSettings = (next: GlobalSettings) => {
    setSettings(next);
    saveGlobalSettings(next);
    soundEngine.updateSettings(next);
  };

  const isRotated90 = settings.forceLandscapeRotate && isPortraitViewport;

  return (
    <div className="fixed inset-0 bg-black overflow-hidden">
      <div
        style={
          isRotated90
            ? {
                position: 'fixed',
                top: '50%',
                left: '50%',
                width: '100dvh',
                height: '100dvw',
                transform: 'translate(-50%, -50%) rotate(90deg)',
                transformOrigin: 'center center',
              }
            : {
                width: '100%',
                height: '100%',
              }
        }
        className="safe-area-container"
      >
        {route.view === 'hub' && (
          <MainHubView
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onSelectMode={(mode) => setRoute({ view: 'mode_menu', mode })}
          />
        )}

        {route.view === 'mode_menu' && (
          <ModeMenuView
            key={`${route.mode}-${route.initialTab ?? 'play'}`}
            mode={route.mode}
            initialTab={route.initialTab}
            onBackToHub={() => setRoute({ view: 'hub' })}
            onStartMatch={(subMode, difficulty, challengeId, tournamentMeta) =>
              setRoute({
                view: 'match',
                mode: route.mode,
                subMode,
                difficulty,
                challengeId,
                tournamentMeta,
              })
            }
          />
        )}

        {route.view === 'match' && (
          <GameMatchView
            mode={route.mode}
            subMode={route.subMode}
            aiDifficulty={route.difficulty}
            challengeId={route.challengeId}
            onSelectChallenge={(nextChallengeId) =>
              setRoute({
                ...route,
                challengeId: nextChallengeId,
              })
            }
            tournamentMeta={route.tournamentMeta}
            onReturnToTournament={() =>
              setRoute({
                view: 'mode_menu',
                mode: route.mode,
                initialTab: 'cup',
              })
            }
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            isRotated90={isRotated90}
            onExitToModeMenu={() =>
              setRoute({ view: 'mode_menu', mode: route.mode })
            }
            onExitToMainHub={() => setRoute({ view: 'hub' })}
          />
        )}
      </div>
    </div>
  );
}
