export type GameMode = 'pool' | 'russian';
export type MatchSubMode =
  | 'ai'
  | 'pass_and_play'
  | 'practice'
  | 'challenge'
  | 'tournament'
  | 'blitz';
export type AIDifficulty = 'easy' | 'medium' | 'hard';
export type PoolGroup = 'solids' | 'stripes' | null;

export interface ReplayBallSnapshot {
  id: number;
  x: number;
  y: number;
  pocketed: boolean;
  rollX: number;
  rollY: number;
}

export interface Vector2 {
  x: number;
  y: number;
}

export interface Spin {
  /** Horizontal spin (english): -1 (left) to +1 (right) */
  x: number;
  /** Vertical spin: -1 (backspin / draw) to +1 (topspin / follow) */
  y: number;
}

export interface Ball {
  id: number; // 0 = cue ball in Pool (or initial dark-red cue ball in Russian), 1..15 = numbered balls
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  isStripe?: boolean;
  isCue?: boolean;
  pocketed: boolean;
  pocketedThisTurn?: boolean;
  /** Visual roll phase for realistic 3D number/stripe orientation */
  rollX: number;
  rollY: number;
  /** Track cushion bounces during current shot for bank-shot ("дуплет") detection */
  cushionBouncesThisShot: number;
  /** Track whether this ball hit another ball before entering pocket (for Russian "свояк") */
  hitOtherBallThisShot: boolean;
}

export interface PocketDropAnim {
  ballId: number;
  color: string;
  isStripe: boolean;
  pocketX: number;
  pocketY: number;
  fromX: number;
  fromY: number;
  radius: number;
  startedAt: number; // performance.now()
}

export interface FloatingCallout {
  id: string;
  text: string;
  color: string;
  x: number;
  y: number;
  startedAt: number;
}

export interface ChalkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  size: number;
}

export interface ImpactShockwave {
  id: string;
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  durationMs: number;
  startedAt: number;
  isPocketFlare?: boolean;
}

export interface Pocket {
  id: number; // 0: TL, 1: TM, 2: TR, 3: BL, 4: BM, 5: BR
  name: string;
  x: number;
  y: number;
  /** Radius within which ball center falls into the pocket */
  dropRadius: number;
  /** Visual render radius */
  visualRadius: number;
}

export interface CushionSegment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  nx: number;
  ny: number;
}

export interface JawCorner {
  x: number;
  y: number;
  radius: number;
}

export interface TableConfig {
  mode: GameMode;
  playWidth: number;
  playHeight: number;
  railWidth: number;
  ballRadius: number;
  ballMass: number;
  friction: number;
  restitutionBall: number;
  restitutionCushion: number;
  maxShotSpeed: number;
  headStringX: number;
  footSpotX: number;
  pockets: Pocket[];
  cushions: CushionSegment[];
  jaws: JawCorner[];
  clothColorPrimary: string;
  clothColorSecondary: string;
  clothCushionColor: string;
  clothLineColor: string;
  railColorPrimary: string;
  railColorSecondary: string;
  metalTrimColor: string;
}

export interface CueSkin {
  id: string;
  mode: GameMode;
  name: string;
  description: string;
  requiredAchievements: number;
  tipColor: string;
  ferruleColor: string;
  shaftStops: [string, string, string, string];
  ringColor: string;
}

export interface ClothSkin {
  id: string;
  mode: GameMode;
  name: string;
  description: string;
  requiredAchievements: number;
  primaryColor: string;
  secondaryColor: string;
  cushionColor: string;
}

export interface ModeLoadout {
  cueId: string;
  clothId: string;
}

export interface ChallengeBallPlacement {
  id: number;
  /** Normalized 0..1 of playWidth */
  nx: number;
  /** Normalized 0..1 of playHeight */
  ny: number;
  isCue?: boolean;
}

export interface ChallengeLevel {
  id: string;
  mode: GameMode;
  order: number;
  title: string;
  description: string;
  maxShots: number;
  targetPots: number;
  requireSvoyak?: boolean;
  requireBank?: boolean;
  targetBallId?: number;
  balls: ChallengeBallPlacement[];
}

export interface PocketedBallEvent {
  ballId: number;
  pocketId: number;
  wasCueBall: boolean;
  cushionBounces: number;
  hadBallContact: boolean;
  shotTravelDistance: number;
}

export interface ShotSummary {
  strikerBallId: number;
  firstHitBallId: number | null;
  totalCushionHits: number;
  pocketedEvents: PocketedBallEvent[];
  shotPowerRatio: number;
  spinUsed: Spin;
  cueStartPos: Vector2;
  firstTargetStartPos: Vector2 | null;
}

export interface PlayerInfo {
  index: 0 | 1;
  name: string;
  isAI: boolean;
  group: PoolGroup;
  score: number;
  fouls: number;
}

export type TurnPhase =
  | 'aiming'
  | 'ball_in_hand'
  | 'shooting'
  | 'ai_thinking'
  | 'match_over';

export interface MatchState {
  mode: GameMode;
  subMode: MatchSubMode;
  aiDifficulty: AIDifficulty;
  challengeId?: string;
  challengeShotsLeft?: number;
  challengePotsCount?: number;
  tournamentStageLabel?: string;
  blitzScore?: number;
  blitzCombo?: number;
  blitzRacksCleared?: number;
  blitzTimeBonusDelta?: number;
  players: [PlayerInfo, PlayerInfo];
  currentPlayer: 0 | 1;
  phase: TurnPhase;
  isBreakShot: boolean;
  isOpenTable: boolean;
  calledPocket: number | null;
  ballInHandKitchenOnly: boolean;
  cueBallId: number;
  winner: 0 | 1 | null;
  winReason: string;
  statusBanner: string;
  currentRunBalls: number;
  maxRunPlayer0: number;
  shotsTakenPlayer0: number;
  successfulPotsPlayer0: number;
  consecutiveSpinPotsPlayer0: number;
  wasDownZeroToSevenPlayer0: boolean;
  player0UninterruptedBreakAndRun: boolean;
  player0Visits: number;
}

export interface ModeStats {
  matchesPlayed: number;
  matchesWon: number;
  totalShots: number;
  shotsWithPot: number;
  totalBallsPocketed: number;
  bestRun: number;
  totalFouls: number;
  bankShots: number;
  svoyaks: number;
  aiHardWins: number;
  challengesCompleted: number;
  bestBlitzScore: number;
}

export interface Achievement {
  id: string;
  mode: GameMode;
  title: string;
  description: string;
  icon: string;
  progress: number;
  target: number;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface GlobalSettings {
  playerName: string;
  playerAvatar: string;
  soundEnabled: boolean;
  soundVolume: number;
  vibrationEnabled: boolean;
  aimSensitivity: number;
  highQualityGraphics: boolean;
  showExtendedGuideline: boolean;
  showAimMagnifier: boolean;
  forceLandscapeRotate: boolean;
}
