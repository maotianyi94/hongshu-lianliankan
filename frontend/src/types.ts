export type GameKind = 'llk' | 'qqt';

export interface UserProfile {
  userId: string;
  email: string;
  name: string;
  points: number;
  level: number;
  title: string;
  badgeColor: string;
  currentMin: number;
  nextMin: number | null;
  nextTitle: string | null;
  progressPct: number;
  pointsToNext: number;
  wins: number;
  losses: number;
  gamesPlayed: number;
  bestCombo: number;
  fastestWinSec: number | null;
  hasCustomName?: boolean;
}

export interface LevelDef {
  level: number;
  title: string;
  minPoints: number;
  badgeColor: string;
}

export interface MapDef {
  id: string;
  name: string;
  category?: 'easy' | 'medium' | 'hard';
  difficulty: string;
  description: string;
  totalTiles: number;
  totalPairs: number;
  mask: number[][];
}

export interface SeatInfo {
  seatIndex: number;
  userId: string;
  name: string;
  points: number;
  level: number;
  title: string;
  badgeColor: string;
  wins?: number;
  ready: boolean;
  isBot?: boolean;
}

export interface LobbyTableSummary {
  id: number;
  gameType?: GameKind;
  name: string;
  status: 'waiting' | 'playing';
  mapId: string;
  mapName: string;
  totalPairs: number;
  seatedCount: number;
  maxSeats: number;
  isFull: boolean;
  spectatorCount: number;
  version: number;
  seats: (SeatInfo | null)[];
}

export const DEFAULT_QUICK_PHRASES = [
  '不要走，决战到天亮！',
  '爱我你怕了吗',
  '一起摸鱼',
  '快点吧，我等得花儿都谢了！',
  '这波手速无敌，承让！',
] as const;

export interface ChatMessage {
  id: number;
  ts: number;
  userId: string;
  name: string;
  level: number;
  title?: string;
  badgeColor: string;
  role?: 'player' | 'spectator';
  seatIndex?: number | null;
  tableId?: number | null;
  text: string;
}

export interface LobbyState {
  serverTime: number;
  version: number;
  maps: MapDef[];
  levels: LevelDef[];
  tables: LobbyTableSummary[];
  chats?: ChatMessage[];
}

export interface PlayerEffect {
  seq: number;
  type: 'match' | 'bomb' | 'shuffle' | 'auto_shuffle';
  path?: [number, number][];
  tiles?: [number, number][];
  tileType?: number;
  combo?: number;
  ts: number;
}

export interface GamePlayerView {
  userId: string;
  name: string;
  level: number;
  title: string;
  badgeColor: string;
  seatIndex: number;
  remainingTiles: number;
  matchedPairs: number;
  bombs: number;
  shuffles: number;
  deadlineAt: number;
  combo: number;
  maxCombo: number;
  status: 'playing' | 'won' | 'eliminated';
  eliminatedReason: string | null;
  deadlocked: boolean;
  lastEffect: PlayerEffect | null;
  grid: number[][] | null;
  miniGrid: number[][];
}

export interface ActiveGameView {
  matchUid: string;
  mapId: string;
  mapName: string;
  rows: number;
  cols: number;
  totalTiles: number;
  totalPairs: number;
  startedAt: number;
  participantCount: number;
  canSeeAllFullGrids: boolean;
  players: Record<string, GamePlayerView>;
}

export interface StandingEntry {
  rank: number;
  userId: string;
  name: string;
  seatIndex: number;
  isWinner: boolean;
  status: 'won' | 'eliminated' | 'finished';
  eliminatedReason: string | null;
  remainingTiles: number;
  matchedPairs: number;
  maxCombo: number;
  pointsEarned: number;
  totalPoints: number;
  prevLevel: number;
  newLevel: number;
  newTitle: string;
  badgeColor: string;
  leveledUp: boolean;
}

export interface MatchResultSummary {
  matchUid: string;
  finishedAt: number;
  durationSec: number;
  mapId: string;
  mapName: string;
  reason: 'cleared' | 'last_survivor' | 'timeout' | 'all_timeout';
  winnerUserId: string | null;
  winnerName: string | null;
  standings: StandingEntry[];
}

export interface TableLogEntry {
  id: number;
  ts: number;
  kind: string;
  text: string;
}

export interface SpectatorInfo {
  userId: string;
  name: string;
  level: number;
  title: string;
  badgeColor: string;
  joinedAt: number;
}

export interface TableDetailState {
  serverTime: number;
  id: number;
  name: string;
  status: 'waiting' | 'playing';
  version: number;
  mapId: string;
  mapName: string;
  mapDifficulty: string;
  mapDescription: string;
  totalPairs: number;
  seatedCount: number;
  maxSeats: number;
  isFull: boolean;
  myRole: 'player' | 'spectator' | 'visitor';
  mySeatIndex: number;
  seats: (SeatInfo | null)[];
  spectators: SpectatorInfo[];
  logs: TableLogEntry[];
  chats?: ChatMessage[];
  game: ActiveGameView | null;
  lastResult: MatchResultSummary | null;
}

/* ==================== 游戏 2：红薯堂（致敬经典 QQ堂）类型定义 ==================== */
export type QqtDirection = 'up' | 'down' | 'left' | 'right';
export type QqtItemType = 'bubble' | 'power' | 'speed' | 'maxpower' | 'needle' | 'shield';

export interface QqtMapDef {
  id: string;
  name: string;
  theme: string;
  category: 'easy' | 'medium' | 'hard';
  difficulty: string;
  description: string;
  rows: number;
  cols: number;
  softBlocks: number;
  layout: number[][];
}

export interface QqtLobbyState {
  serverTime: number;
  version: number;
  maps: QqtMapDef[];
  levels: LevelDef[];
  tables: LobbyTableSummary[];
}

export interface QqtBubbleView {
  id: number;
  r: number;
  c: number;
  ownerId: string;
  color: string;
  power: number;
  explodeAt: number;
  passIds: string[];
}

export interface QqtFlameView {
  r: number;
  c: number;
  color: string;
  expiresAt: number;
}

export interface QqtItemView {
  id: number;
  r: number;
  c: number;
  type: QqtItemType;
  spawnedAt: number;
}

export interface QqtPlayerView {
  userId: string;
  name: string;
  level: number;
  title: string;
  badgeColor: string;
  roleColor: string;
  seatIndex: number;
  isBot: boolean;
  x: number;
  y: number;
  dir: QqtDirection | null;
  facing: QqtDirection;
  state: 'normal' | 'trapped' | 'dead';
  trappedUntil: number;
  eliminatedReason: string | null;
  maxBubbles: number;
  activeBubbles: number;
  power: number;
  speedLevel: number;
  needles: number;
  shieldUntil: number;
  kos: number;
}

export interface QqtActiveGameView {
  matchUid: string;
  mapId: string;
  mapName: string;
  theme: string;
  rows: number;
  cols: number;
  startedAt: number;
  endsAt: number;
  participantCount: number;
  grid: number[][];
  bubbles: QqtBubbleView[];
  flames: QqtFlameView[];
  items: QqtItemView[];
  players: Record<string, QqtPlayerView>;
}

export interface QqtStandingEntry {
  rank: number;
  userId: string;
  name: string;
  seatIndex: number;
  isBot: boolean;
  isWinner: boolean;
  status: 'won' | 'eliminated' | 'finished';
  eliminatedReason: string | null;
  kos: number;
  blocksBroken: number;
  itemsPicked: number;
  pointsEarned: number;
  totalPoints: number;
  prevLevel: number;
  newLevel: number;
  newTitle: string;
  badgeColor: string;
  leveledUp: boolean;
}

export interface QqtMatchResultSummary {
  matchUid: string;
  finishedAt: number;
  durationSec: number;
  mapId: string;
  mapName: string;
  reason: string;
  winnerUserId: string | null;
  winnerName: string | null;
  standings: QqtStandingEntry[];
}

export interface QqtTableDetailState {
  serverTime: number;
  id: number;
  gameType: 'qqt';
  name: string;
  status: 'waiting' | 'playing';
  version: number;
  mapId: string;
  mapName: string;
  mapTheme: string;
  mapDifficulty: string;
  mapDescription: string;
  seatedCount: number;
  maxSeats: number;
  isFull: boolean;
  myRole: 'player' | 'spectator' | 'visitor';
  mySeatIndex: number;
  seats: (SeatInfo | null)[];
  spectators: SpectatorInfo[];
  logs: TableLogEntry[];
  chats?: ChatMessage[];
  game: QqtActiveGameView | null;
  lastResult: QqtMatchResultSummary | null;
}

export interface LeaderboardEntry extends UserProfile {
  rank: number;
}
