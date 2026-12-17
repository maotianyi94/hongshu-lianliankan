import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Bomb,
  Bot,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Crown,
  Dices,
  Edit3,
  Eye,
  Flame,
  Gamepad2,
  Grid,
  HelpCircle,
  MapPin,
  MessageCircle,
  Send,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
  Volume2,
  VolumeX,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import {
  ChatMessage,
  DEFAULT_QUICK_PHRASES,
  QqtActiveGameView,
  QqtDirection,
  QqtMapDef,
  QqtMatchResultSummary,
  QqtPlayerView,
  QqtTableDetailState,
  SeatInfo,
  UserProfile,
} from '../types';
import { sound } from '../sound';
import { buildTableShareUrl } from '../api';

interface QqtInputPayload {
  dir?: QqtDirection | null;
  x?: number;
  y?: number;
  placeBomb?: boolean;
  useNeedle?: boolean;
}

interface QqtRoomViewProps {
  me: UserProfile;
  table: QqtTableDetailState;
  maps: QqtMapDef[];
  serverClockOffset: number;
  entryNotice: string | null;
  muted: boolean;
  wsConnected: boolean;
  onToggleSound: () => void;
  onOpenGuide: () => void;
  onEditNickname?: () => void;
  onDismissNotice: () => void;
  onLeave: () => void;
  onSitSeat: (seatIndex: number | null) => void;
  onToggleReady: (explicitReady?: boolean) => void;
  onSelectMap: (mapId: string) => void;
  onAddBot: (seatIndex: number | null) => void;
  onRemoveBot: (seatIndex: number) => void;
  onSendInput: (payload: QqtInputPayload, preferWs?: boolean) => void;
  onSendChat: (text: string) => void;
  onToast: (msg: string, type?: 'info' | 'warn' | 'success') => void;
}

interface ThemeColors {
  floorA: string;
  floorB: string;
  wallTop: string;
  wallSide: string;
  softTop: string;
  softSide: string;
  softAccent: string;
  chestTop: string;
  chestRibbon: string;
}

const QQT_THEMES: Record<string, ThemeColors> = {
  baozi: {
    floorA: '#F5EFE6',
    floorB: '#E8DFD1',
    wallTop: '#475569',
    wallSide: '#1E293B',
    softTop: '#FDE68A',
    softSide: '#D97706',
    softAccent: '#FFFFFF',
    chestTop: '#FB7185',
    chestRibbon: '#FEF08A',
  },
  candy: {
    floorA: '#FFF1F2',
    floorB: '#FFE4E6',
    wallTop: '#78350F',
    wallSide: '#451A03',
    softTop: '#F9A8D4',
    softSide: '#DB2777',
    softAccent: '#FFFFFF',
    chestTop: '#38BDF8',
    chestRibbon: '#FDE047',
  },
  snow: {
    floorA: '#EFF6FF',
    floorB: '#DBEAFE',
    wallTop: '#38BDF8',
    wallSide: '#0369A1',
    softTop: '#BAE6FD',
    softSide: '#0284C7',
    softAccent: '#FFFFFF',
    chestTop: '#A855F7',
    chestRibbon: '#FDE047',
  },
  pirate: {
    floorA: '#FEF3C7',
    floorB: '#FDE68A',
    wallTop: '#334155',
    wallSide: '#0F172A',
    softTop: '#D97706',
    softSide: '#92400E',
    softAccent: '#FDE047',
    chestTop: '#EF4444',
    chestRibbon: '#FACC15',
  },
  arena: {
    floorA: '#F8FAFC',
    floorB: '#E2E8F0',
    wallTop: '#3B82F6',
    wallSide: '#1E3A8A',
    softTop: '#FDBA74',
    softSide: '#EA580C',
    softAccent: '#FFF7ED',
    chestTop: '#E11D48',
    chestRibbon: '#FDE047',
  },
  factory: {
    floorA: '#E2E8F0',
    floorB: '#CBD5E1',
    wallTop: '#475569',
    wallSide: '#0F172A',
    softTop: '#94A3B8',
    softSide: '#475569',
    softAccent: '#38BDF8',
    chestTop: '#F59E0B',
    chestRibbon: '#FEF08A',
  },
  desert: {
    floorA: '#FEF9C3',
    floorB: '#FEF08A',
    wallTop: '#B45309',
    wallSide: '#78350F',
    softTop: '#FBBF24',
    softSide: '#D97706',
    softAccent: '#FEF3C7',
    chestTop: '#8B5CF6',
    chestRibbon: '#FDE047',
  },
  forest: {
    floorA: '#ECFDF5',
    floorB: '#D1FAE5',
    wallTop: '#166534',
    wallSide: '#052E16',
    softTop: '#4ADE80',
    softSide: '#16A34A',
    softAccent: '#DCFCE7',
    chestTop: '#F43F5E',
    chestRibbon: '#FDE047',
  },
};

const DIR_VECTORS: Record<QqtDirection, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

function isCellBlockedClient(
  game: QqtActiveGameView,
  userId: string,
  r: number,
  c: number
): boolean {
  if (r < 0 || r >= game.rows || c < 0 || c >= game.cols) return true;
  if (game.grid[r]?.[c] !== 0) return true;
  const b = game.bubbles.find((it) => it.r === r && it.c === c);
  if (b && !b.passIds.includes(userId)) return true;
  return false;
}

function advanceClientPrediction(
  game: QqtActiveGameView,
  player: QqtPlayerView,
  pos: { x: number; y: number },
  dir: QqtDirection,
  dtSec: number
) {
  if (player.state === 'dead') return;
  const speed = player.state === 'trapped' ? 0.78 : 3.7 + (player.speedLevel - 1) * 0.44;
  const step = speed * dtSec;
  const [dx, dy] = DIR_VECTORS[dir];
  const radius = 0.34;
  const slideSpeed = step * 0.92;

  if (dx !== 0) {
    const nextX = Math.max(radius, Math.min(game.cols - radius, pos.x + dx * step));
    const checkCol = dx > 0 ? Math.floor(nextX + radius) : Math.floor(nextX - radius);
    const topRow = Math.floor(pos.y - radius + 0.001);
    const botRow = Math.floor(pos.y + radius - 0.001);
    const topBlocked = isCellBlockedClient(game, player.userId, topRow, checkCol);
    const botBlocked = isCellBlockedClient(game, player.userId, botRow, checkCol);
    if (!topBlocked && !botBlocked) {
      pos.x = nextX;
    } else {
      pos.x = dx > 0 ? checkCol - radius - 0.001 : checkCol + 1 + radius + 0.001;
      if (topBlocked && !botBlocked) {
        pos.y += Math.min(slideSpeed, Math.max(0, botRow + 0.5 - pos.y));
      } else if (botBlocked && !topBlocked) {
        pos.y -= Math.min(slideSpeed, Math.max(0, pos.y - (topRow + 0.5)));
      }
    }
  } else if (dy !== 0) {
    const nextY = Math.max(radius, Math.min(game.rows - radius, pos.y + dy * step));
    const checkRow = dy > 0 ? Math.floor(nextY + radius) : Math.floor(nextY - radius);
    const leftCol = Math.floor(pos.x - radius + 0.001);
    const rightCol = Math.floor(pos.x + radius - 0.001);
    const leftBlocked = isCellBlockedClient(game, player.userId, checkRow, leftCol);
    const rightBlocked = isCellBlockedClient(game, player.userId, checkRow, rightCol);
    if (!leftBlocked && !rightBlocked) {
      pos.y = nextY;
    } else {
      pos.y = dy > 0 ? checkRow - radius - 0.001 : checkRow + 1 + radius + 0.001;
      if (leftBlocked && !rightBlocked) {
        pos.x += Math.min(slideSpeed, Math.max(0, rightCol + 0.5 - pos.x));
      } else if (rightBlocked && !leftBlocked) {
        pos.x -= Math.min(slideSpeed, Math.max(0, pos.x - (leftCol + 0.5)));
      }
    }
  }
}

export const QqtRoomView: React.FC<QqtRoomViewProps> = ({
  me,
  table,
  maps,
  serverClockOffset,
  entryNotice,
  muted,
  wsConnected,
  onToggleSound,
  onOpenGuide,
  onEditNickname,
  onDismissNotice,
  onLeave,
  onSitSeat,
  onToggleReady,
  onSelectMap,
  onAddBot,
  onRemoveBot,
  onSendInput,
  onSendChat,
  onToast,
}) => {
  const [nowTick, setNowTick] = useState<number>(() => Date.now() + serverClockOffset);
  const [dismissedResultUid, setDismissedResultUid] = useState<string | null>(null);
  const [showMapModal, setShowMapModal] = useState<boolean>(false);
  const [activeTouchDir, setActiveTouchDir] = useState<QqtDirection | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<QqtActiveGameView | null>(table.game);
  const pressedDirsRef = useRef<QqtDirection[]>([]);
  const touchDirRef = useRef<QqtDirection | null>(null);
  const localPosRef = useRef<{ x: number; y: number; facing: QqtDirection } | null>(null);
  const renderPosMapRef = useRef<Record<string, { x: number; y: number }>>({});
  const lastMatchUidRef = useRef<string | null>(null);
  const celebratedResultRef = useRef<string | null>(null);
  const lastChatIdRef = useRef<number | null>(null);
  const sfxTrackRef = useRef<{
    flameCount: number;
    myItems: number;
    myState: string;
    totalKos: number;
  }>({ flameCount: 0, myItems: 0, myState: 'normal', totalKos: 0 });

  gameRef.current = table.game;
  const tableChats = table.chats || [];

  // 1000ms 时钟用于倒计时秒数与聊天气泡超时
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTick(Date.now() + serverClockOffset);
    }, 500);
    return () => window.clearInterval(timer);
  }, [serverClockOffset]);

  // 收到新聊天播放清脆提示音
  useEffect(() => {
    const newest = tableChats.length > 0 ? tableChats[tableChats.length - 1] : null;
    if (!newest) return;
    if (lastChatIdRef.current === null) {
      lastChatIdRef.current = newest.id;
      return;
    }
    if (newest.id > lastChatIdRef.current) {
      lastChatIdRef.current = newest.id;
      sound.playChat();
    }
  }, [tableChats]);

  const recentBubbleByUser = useMemo(() => {
    const map: Record<string, ChatMessage> = {};
    for (const msg of tableChats) {
      if (nowTick - msg.ts <= 5500) {
        map[msg.userId] = msg;
      }
    }
    return map;
  }, [tableChats, nowTick]);

  const recentBubbleRef = useRef<Record<string, ChatMessage>>({});
  recentBubbleRef.current = recentBubbleByUser;

  // 开局初始化本地预测坐标与开局音效
  useEffect(() => {
    const curUid = table.game?.matchUid || null;
    if (curUid && curUid !== lastMatchUidRef.current) {
      lastMatchUidRef.current = curUid;
      setShowMapModal(false);
      pressedDirsRef.current = [];
      touchDirRef.current = null;
      setActiveTouchDir(null);
      renderPosMapRef.current = {};
      const myGp = table.game?.players[me.userId];
      if (myGp) {
        localPosRef.current = { x: myGp.x, y: myGp.y, facing: myGp.facing || 'down' };
      } else {
        localPosRef.current = null;
      }
      sfxTrackRef.current = { flameCount: 0, myItems: 0, myState: 'normal', totalKos: 0 };
      sound.playGameStart();
    }
    if (!curUid) {
      lastMatchUidRef.current = null;
      localPosRef.current = null;
    }
  }, [table.game?.matchUid, table.game, me.userId]);

  // 服务端坐标偏差过大时平滑纠偏，同时触发糖泡爆炸/吃道具/被困/踩爆音效
  useEffect(() => {
    const g = table.game;
    if (!g) return;
    const myGp = g.players[me.userId];
    if (myGp) {
      if (!localPosRef.current) {
        localPosRef.current = { x: myGp.x, y: myGp.y, facing: myGp.facing };
      } else {
        const dist = Math.hypot(myGp.x - localPosRef.current.x, myGp.y - localPosRef.current.y);
        if (dist > 1.25 || myGp.state !== 'normal') {
          localPosRef.current.x = myGp.x;
          localPosRef.current.y = myGp.y;
        }
      }

      const picked = (myGp.maxBubbles - 1) + (myGp.power - 1) + (myGp.speedLevel - 1);
      if (picked > sfxTrackRef.current.myItems) {
        sound.playPickupItem();
      }
      sfxTrackRef.current.myItems = picked;

      if (myGp.state === 'trapped' && sfxTrackRef.current.myState === 'normal') {
        sound.playTrapped();
      }
      sfxTrackRef.current.myState = myGp.state;
    }

    if (g.flames.length > sfxTrackRef.current.flameCount && g.flames.length > 0) {
      sound.playBubbleExplode();
    }
    sfxTrackRef.current.flameCount = g.flames.length;

    const totalKos = Object.values(g.players).reduce((s, p) => s + p.kos, 0);
    if (totalKos > sfxTrackRef.current.totalKos) {
      sound.playPopKo();
    }
    sfxTrackRef.current.totalKos = totalKos;
  }, [table.version, table.game, me.userId]);

  // 结算音效
  useEffect(() => {
    const res = table.lastResult;
    if (!res || celebratedResultRef.current === res.matchUid) return;
    celebratedResultRef.current = res.matchUid;
    const myStanding = res.standings.find((s) => s.userId === me.userId);
    if (myStanding?.leveledUp) {
      sound.playLevelUp();
    } else if (res.winnerUserId === me.userId) {
      sound.playVictory();
    } else if (myStanding) {
      sound.playDefeat();
    }
  }, [table.lastResult, me.userId]);

  const myGamePlayer = table.game ? table.game.players[me.userId] || null : null;
  const isActivelyPlaying = Boolean(myGamePlayer && myGamePlayer.state !== 'dead');

  const triggerPlaceBubble = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    const myGp = g.players[me.userId];
    if (!myGp || myGp.state !== 'normal') return;
    sound.playPlaceBubble();
    const pos = localPosRef.current || { x: myGp.x, y: myGp.y };
    onSendInput(
      {
        x: Number(pos.x.toFixed(3)),
        y: Number(pos.y.toFixed(3)),
        placeBomb: true,
      },
      false
    );
  }, [me.userId, onSendInput]);

  const triggerUseNeedle = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    const myGp = g.players[me.userId];
    if (!myGp || myGp.state !== 'trapped' || myGp.needles <= 0) return;
    sound.playPopKo();
    onSendInput({ useNeedle: true }, false);
  }, [me.userId, onSendInput]);

  // 键盘控制：WASD / 方向键移动，空格 / J 放糖泡，1 / E 使用救命针
  useEffect(() => {
    const keyToDir = (key: string): QqtDirection | null => {
      const k = key.toLowerCase();
      if (k === 'arrowup' || k === 'w') return 'up';
      if (k === 'arrowdown' || k === 's') return 'down';
      if (k === 'arrowleft' || k === 'a') return 'left';
      if (k === 'arrowright' || k === 'd') return 'right';
      return null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (table.status !== 'playing') return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const d = keyToDir(e.key);
      if (d) {
        e.preventDefault();
        const arr = pressedDirsRef.current;
        if (!arr.includes(d)) {
          arr.push(d);
        }
        return;
      }

      if (e.key === ' ' || e.code === 'Space' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        if (!e.repeat) triggerPlaceBubble();
      } else if (e.key === '1' || e.key.toLowerCase() === 'e') {
        e.preventDefault();
        if (!e.repeat) triggerUseNeedle();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const d = keyToDir(e.key);
      if (d) {
        pressedDirsRef.current = pressedDirsRef.current.filter((x) => x !== d);
      }
    };

    const onBlur = () => {
      pressedDirsRef.current = [];
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [table.status, triggerPlaceBubble, triggerUseNeedle]);

  // 高频输入同步循环（移动时每 60ms 同步一次坐标与方向，松开方向键立即发送停止帧）
  useEffect(() => {
    if (table.status !== 'playing' || !isActivelyPlaying) return;
    let lastSentDir: QqtDirection | null = null;
    let lastSentX = -1;
    let lastSentY = -1;

    const interval = window.setInterval(() => {
      const curDir =
        touchDirRef.current ||
        pressedDirsRef.current[pressedDirsRef.current.length - 1] ||
        null;
      const pos = localPosRef.current;
      if (!pos) return;

      const moved = Math.hypot(pos.x - lastSentX, pos.y - lastSentY) > 0.04;
      if (curDir !== lastSentDir || (curDir && moved)) {
        lastSentDir = curDir;
        lastSentX = pos.x;
        lastSentY = pos.y;
        onSendInput(
          {
            dir: curDir,
            x: Number(pos.x.toFixed(3)),
            y: Number(pos.y.toFixed(3)),
          },
          true
        );
      }
    }, wsConnected ? 55 : 105);

    return () => window.clearInterval(interval);
  }, [table.status, isActivelyPlaying, wsConnected, onSendInput]);

  const currentMap = useMemo(
    () => maps.find((m) => m.id === table.mapId) || maps[0] || null,
    [maps, table.mapId]
  );

  // ==================== 60 FPS 高清 Canvas 渲染引擎（支持 Waiting 地形预览 & Playing 实时激战） ====================
  useEffect(() => {
    let rafId = 0;
    let lastFrameTs = performance.now();

    const drawFrame = (nowPerf: number) => {
      const dtSec = Math.min(0.06, Math.max(0.001, (nowPerf - lastFrameTs) / 1000));
      lastFrameTs = nowPerf;

      const canvas = canvasRef.current;
      if (canvas) {
        const g = gameRef.current;
        const curDir =
          touchDirRef.current ||
          pressedDirsRef.current[pressedDirsRef.current.length - 1] ||
          null;

        if (g && localPosRef.current) {
          const myGp = g.players[me.userId];
          if (myGp && myGp.state !== 'dead' && curDir) {
            localPosRef.current.facing = curDir;
            advanceClientPrediction(g, myGp, localPosRef.current, curDir, dtSec);
          }
        }

        renderQqtCanvas(
          canvas,
          g,
          currentMap,
          me.userId,
          localPosRef.current,
          renderPosMapRef.current,
          recentBubbleRef.current,
          Date.now() + serverClockOffset,
          dtSec
        );
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [currentMap, me.userId, serverClockOffset]);

  const handleRandomMap = () => {
    if (table.myRole !== 'player' || maps.length === 0) return;
    const candidates = maps.filter((m) => m.id !== table.mapId);
    const pick = candidates[Math.floor(Math.random() * candidates.length)] || maps[0];
    if (pick) {
      onSelectMap(pick.id);
      onToast(`已随机切换地图：${pick.name}`, 'info');
    }
  };

  const copyShareUrl = async () => {
    const shareUrl = buildTableShareUrl(table.id, 'qqt');
    try {
      await navigator.clipboard.writeText(shareUrl);
      onToast(`已复制红薯堂 ${table.name} 邀请链接，发给好友直达本桌！`, 'success');
    } catch {
      onToast(`本桌链接：${shareUrl}`, 'info');
    }
  };

  const setTouchDirection = (d: QqtDirection | null) => {
    touchDirRef.current = d;
    setActiveTouchDir(d);
  };

  const isWaiting = table.status === 'waiting';
  const canChangeMap = isWaiting && table.myRole === 'player';
  const mySeat = table.mySeatIndex >= 0 ? table.seats[table.mySeatIndex] : null;
  const readyCount = useMemo(
    () => table.seats.filter((s): s is SeatInfo => Boolean(s && s.ready)).length,
    [table.seats]
  );

  const gamePlayersBySeat = useMemo(() => {
    const map: Record<number, QqtPlayerView> = {};
    if (table.game) {
      Object.values(table.game.players).forEach((p) => {
        map[p.seatIndex] = p;
      });
    }
    return map;
  }, [table.game]);

  const aliveCount = useMemo(() => {
    if (!table.game) return 0;
    return Object.values(table.game.players).filter((p) => p.state !== 'dead').length;
  }, [table.game]);

  const matchRemSec = table.game
    ? Math.max(0, Math.ceil((table.game.endsAt - nowTick) / 1000))
    : 150;
  const matchPct = Math.min(100, Math.max(0, (matchRemSec / 150) * 100));
  const mm = String(Math.floor(matchRemSec / 60)).padStart(2, '0');
  const ss = String(matchRemSec % 60).padStart(2, '0');

  const isRecentResult =
    table.lastResult !== null && Math.abs(nowTick - table.lastResult.finishedAt) < 16000;
  const showResultModal =
    isWaiting &&
    isRecentResult &&
    table.lastResult !== null &&
    dismissedResultUid !== table.lastResult.matchUid;

  const paddedTableNo = String(table.id).padStart(2, '0');

  return (
    <div className="qq-room-window is-qqt-room">
      {/* ==================== 1. 红薯堂顶部一体化金属水晶标题栏 ==================== */}
      <header className="qq-room-titlebar is-qqt-titlebar">
        <div className="qq-titlebar-left">
          <button
            type="button"
            onClick={onLeave}
            className="qq-win-btn qq-btn-back"
            title="离开本桌返回红薯游戏大厅"
          >
            <ArrowLeft size={15} />
            <span className="hide-xs">返回大厅</span>
            <span className="show-xs">大厅</span>
          </button>

          <div className="qq-room-brand">
            <span className="qq-room-emblem is-qqt-emblem">
              <Bomb size={16} />
            </span>
            <h1 className="qq-room-heading">
              <span className="hide-xs">红薯堂 · </span>
              <span>{paddedTableNo}号桌</span>
            </h1>
            {table.myRole === 'player' ? (
              <span className="qq-role-tag is-player">{table.mySeatIndex + 1}号席</span>
            ) : (
              <span className="qq-role-tag is-spectator">
                <Eye size={12} />
                <span>观战({table.spectators.length})</span>
              </span>
            )}
          </div>
        </div>

        <div className="qq-titlebar-center">
          {isWaiting ? (
            <button
              type="button"
              onClick={() => setShowMapModal(true)}
              className="qq-map-capsule is-clickable"
              title="点击切换红薯堂 8 张经典主题地图"
            >
              <MapPin size={13} />
              <span className="qq-map-capsule-name">{table.mapName}</span>
              <span className="qq-map-capsule-meta hide-xs">
                {currentMap?.difficulty || table.mapDifficulty}
              </span>
              <span className="qq-map-capsule-action">
                {canChangeMap ? '换图' : '地图'}
                <ChevronDown size={13} />
              </span>
            </button>
          ) : (
            <div className="qq-map-capsule is-locked">
              <MapPin size={13} />
              <span className="qq-map-capsule-name">{table.mapName}</span>
              <span className="qq-map-capsule-meta hide-xs">糖泡激战中</span>
            </div>
          )}
        </div>

        <div className="qq-titlebar-right">
          <span className="qq-net-dot">
            <Wifi size={13} />
            <span className="hide-xs">联机</span>
          </span>

          <button
            type="button"
            onClick={copyShareUrl}
            className="qq-win-btn"
            title={`复制本桌直达链接 (?game=qqt&table=${table.id})`}
          >
            <Copy size={14} />
            <span className="hide-xs">邀请好友</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="qq-win-icon-btn"
            aria-label={muted ? '开启音效' : '关闭音效'}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>

          <button
            type="button"
            onClick={onOpenGuide}
            className="qq-win-icon-btn"
            aria-label="规则与等级说明"
          >
            <HelpCircle size={16} />
          </button>
        </div>
      </header>

      {entryNotice && (
        <div className="qq-entry-alert" role="alert">
          <div className="qq-entry-alert-text">
            <AlertTriangle size={16} />
            <span>{entryNotice}</span>
          </div>
          <button type="button" onClick={onDismissNotice} className="qq-entry-alert-btn">
            知道了
          </button>
        </div>
      )}

      {/* ==================== 2. 左主竞技场 + 右聊天互动栏 ==================== */}
      <div className="qq-room-body">
        <section className="qq-arena-zone is-qqt-arena-zone" aria-label="红薯堂对战竞技场">
          {/* 顶部时间与实时人物属性槽 */}
          <div className="qq-time-strip">
            {!isWaiting && table.game ? (
              <>
                <div className={`qq-time-live ${matchRemSec <= 38 ? 'is-critical' : ''}`}>
                  <div className="qq-time-label">
                    <Clock size={14} />
                    <span className="hide-xs">{matchRemSec <= 38 ? '决胜缩圈' : '剩余时间'}</span>
                  </div>
                  <div className="qq-time-tube">
                    <div className="qq-time-fill" style={{ width: `${matchPct}%` }} />
                  </div>
                  <div className="qq-time-digits">
                    {mm}:{ss}
                  </div>
                </div>

                <div className="qq-hud-counters">
                  {myGamePlayer && (
                    <>
                      <span className="qqt-stat-pill is-bubble" title="糖泡数量上限">
                        泡 <strong>{myGamePlayer.maxBubbles}</strong>
                      </span>
                      <span className="qqt-stat-pill is-power" title="糖泡十字爆炸威力">
                        威 <strong>{myGamePlayer.power}</strong>
                      </span>
                      <span className="qqt-stat-pill is-speed hide-xs" title="溜冰鞋移动速度等级">
                        速 <strong>Lv.{myGamePlayer.speedLevel}</strong>
                      </span>
                      <span className="qqt-stat-pill is-ko hide-xs" title="本局击败人数">
                        击败 <strong>{myGamePlayer.kos}</strong>
                      </span>
                    </>
                  )}
                  <span className="qq-remain-pill">
                    <span className="hide-xs">存活 </span>
                    <strong>{aliveCount}</strong>
                    <em>/{table.game.participantCount}</em>
                  </span>
                </div>
              </>
            ) : (
              <div className="qq-time-standby">
                <div className="qq-time-label">
                  <Gamepad2 size={14} />
                  <span>红薯堂 13×11 经典竞技场</span>
                  <em className="hide-xs">· 炸箱捡糖泡/药水/溜冰鞋 · 踩破对手困泡即击败</em>
                </div>
                <div className="qq-time-tube">
                  <div className="qq-time-fill is-standby" />
                </div>
                <div className="qq-standby-stat">
                  已准备 <strong>{readyCount}</strong>/{table.seatedCount} 人
                </div>
              </div>
            )}
          </div>

          {/* 中央 13x11 60FPS 高清糖泡竞技场 Canvas + 等待态居中准备面板 */}
          <div className={`qq-board-shell qqt-canvas-shell ${isWaiting ? 'is-waiting' : 'is-playing'}`}>
            {/* 被困在糖泡中时的醒目自救闪烁提示 */}
            {!isWaiting && myGamePlayer?.state === 'trapped' && (
              <div className="qqt-trapped-banner">
                <Sparkles size={15} />
                <span>
                  {myGamePlayer.needles > 0
                    ? '你被困在糖泡里了！快按键盘 [1] / [E] 或点击下方【救命针】戳破自救！'
                    : '你被困在糖泡里了！快慢慢挪开躲避对手踩破！'}
                </span>
              </div>
            )}

            <div className="qqt-stage-frame">
              <canvas
                ref={canvasRef}
                width={780}
                height={660}
                className="qqt-arena-canvas"
              />

              {isWaiting && (
                <div className="qq-ready-OverlayWrap is-qqt-overlay">
                  <div className="qq-ready-dialog is-qqt-dialog">
                    <div className="qq-ready-map-head">
                      <div className="qq-ready-map-info">
                        <span className="qq-ready-kicker">红薯堂经典主题地图</span>
                        <div className="qq-ready-map-title">
                          <h2>{table.mapName}</h2>
                          <span className="qq-ready-stars">
                            {currentMap?.difficulty || table.mapDifficulty}
                          </span>
                        </div>
                        <p className="qq-ready-desc">
                          {currentMap?.description || table.mapDescription}
                        </p>
                      </div>

                      <div className="qq-ready-map-btns">
                        <button
                          type="button"
                          onClick={() => setShowMapModal(true)}
                          className="qq-console-btn"
                        >
                          <Grid size={14} />
                          <span>{canChangeMap ? `更换地图 (${maps.length})` : '查看地图'}</span>
                        </button>
                        {canChangeMap && (
                          <button
                            type="button"
                            onClick={handleRandomMap}
                            className="qq-console-btn"
                          >
                            <Dices size={14} />
                            <span>随机地图</span>
                          </button>
                        )}
                        {canChangeMap && !table.isFull && (
                          <button
                            type="button"
                            onClick={() => onAddBot(null)}
                            className="qq-console-btn is-bot-btn"
                            title="添加一个智能 AI 糖泡机器人陪练"
                          >
                            <Bot size={14} />
                            <span>+ 添加AI陪练</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="qq-ready-divider" />

                    <div className="qq-ready-action-row">
                      <div className="qq-ready-status-text">
                        <span>
                          在座 <strong>{table.seatedCount}</strong>/{table.maxSeats} 人 · 已准备{' '}
                          <strong>{readyCount}</strong> 人
                        </span>
                        <em>
                          2~6人真人联机混战；若仅 1 人准备，系统自动召唤 2 名 AI 糖泡对手开局！
                        </em>
                      </div>

                      {mySeat ? (
                        <button
                          type="button"
                          onClick={() => {
                            sound.playReady();
                            onToggleReady();
                          }}
                          className={`qq-giant-ready-btn ${
                            mySeat.ready ? 'is-cancel' : 'is-ready-go'
                          }`}
                        >
                          {mySeat.ready ? '取消准备' : '准 备'}
                        </button>
                      ) : table.isFull ? (
                        <div className="qq-full-watch-badge">
                          <Eye size={15} />
                          <span>满桌 · 观战等待开局</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSitSeat(null)}
                          className="qq-giant-ready-btn is-sit-now"
                        >
                          立即入座
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 移动端专属虚拟十字方向键 + 放糖泡 & 救命针街机手柄（仅手机对战时展开） */}
          {!isWaiting && isActivelyPlaying && (
            <div className="qqt-mobile-gamepad show-xs-flex" aria-label="手机虚拟操控手柄">
              <div
                className="qqt-dpad"
                onPointerLeave={() => setTouchDirection(null)}
                onPointerCancel={() => setTouchDirection(null)}
              >
                <button
                  type="button"
                  aria-label="向上移动"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setTouchDirection('up');
                  }}
                  onPointerUp={() => setTouchDirection(null)}
                  className={`qqt-dpad-btn dir-up ${activeTouchDir === 'up' ? 'is-pressed' : ''}`}
                >
                  <ArrowUp size={20} />
                </button>
                <button
                  type="button"
                  aria-label="向左移动"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setTouchDirection('left');
                  }}
                  onPointerUp={() => setTouchDirection(null)}
                  className={`qqt-dpad-btn dir-left ${activeTouchDir === 'left' ? 'is-pressed' : ''}`}
                >
                  <ArrowLeft size={20} />
                </button>
                <div className="qqt-dpad-center" />
                <button
                  type="button"
                  aria-label="向右移动"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setTouchDirection('right');
                  }}
                  onPointerUp={() => setTouchDirection(null)}
                  className={`qqt-dpad-btn dir-right ${activeTouchDir === 'right' ? 'is-pressed' : ''}`}
                >
                  <ArrowRight size={20} />
                </button>
                <button
                  type="button"
                  aria-label="向下移动"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setTouchDirection('down');
                  }}
                  onPointerUp={() => setTouchDirection(null)}
                  className={`qqt-dpad-btn dir-down ${activeTouchDir === 'down' ? 'is-pressed' : ''}`}
                >
                  <ArrowDown size={20} />
                </button>
              </div>

              <div className="qqt-action-pad">
                <button
                  type="button"
                  disabled={myGamePlayer?.state !== 'trapped' || (myGamePlayer?.needles || 0) <= 0}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    triggerUseNeedle();
                  }}
                  className={`qqt-touch-needle ${
                    myGamePlayer?.state === 'trapped' && (myGamePlayer?.needles || 0) > 0
                      ? 'is-urgent-pulse'
                      : ''
                  }`}
                >
                  <Shield size={16} />
                  <span>救命针 ×{myGamePlayer?.needles ?? 0}</span>
                </button>

                <button
                  type="button"
                  disabled={myGamePlayer?.state !== 'normal'}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    triggerPlaceBubble();
                  }}
                  className="qqt-touch-bomb"
                >
                  <Bomb size={24} />
                  <strong>放糖泡</strong>
                </button>
              </div>
            </div>
          )}

          {/* 棋盘下方：糖泡 & 救命针道具腰带与键位指引 */}
          <div className="qq-prop-belt">
            <div className="qq-prop-slots">
              <button
                type="button"
                disabled={isWaiting || myGamePlayer?.state !== 'normal'}
                onClick={triggerPlaceBubble}
                className={`qq-prop-slot is-bomb ${isWaiting ? 'is-preview' : ''}`}
                title="在脚下放置糖泡（空格键 / J）"
              >
                <span className="qq-prop-icon">
                  <Bomb size={17} />
                </span>
                <span className="qq-prop-meta">
                  <strong>
                    放糖泡{' '}
                    <em>
                      {isWaiting
                        ? '上限可升至7'
                        : `${myGamePlayer?.activeBubbles ?? 0}/${myGamePlayer?.maxBubbles ?? 1}`}
                    </em>
                  </strong>
                  <small className="hide-xs">十字水柱 [空格键]</small>
                </span>
              </button>

              <button
                type="button"
                disabled={
                  isWaiting ||
                  myGamePlayer?.state !== 'trapped' ||
                  (myGamePlayer?.needles || 0) <= 0
                }
                onClick={triggerUseNeedle}
                className={`qq-prop-slot is-shuffle ${isWaiting ? 'is-preview' : ''} ${
                  !isWaiting &&
                  myGamePlayer?.state === 'trapped' &&
                  (myGamePlayer?.needles || 0) > 0
                    ? 'is-needle-ready'
                    : ''
                }`}
                title="被困在糖泡里时戳破糖泡瞬间自救（快捷键 1 或 E）"
              >
                <span className="qq-prop-icon">
                  <Zap size={17} />
                </span>
                <span className="qq-prop-meta">
                  <strong>
                    救命针{' '}
                    <em>
                      {isWaiting ? '开局送×1' : `×${myGamePlayer?.needles ?? 0}`}
                    </em>
                  </strong>
                  <small className="hide-xs">困泡自救 [键1 / E]</small>
                </span>
              </button>
            </div>

            <div className="qq-belt-right">
              <span className="qq-belt-hint hide-xs">
                方向键 / WASD 走位 · 空格放糖泡 · 碰触被困对手直接踩破淘汰！
              </span>
              <div className="qq-mobile-quick-shouts show-xs-flex">
                {DEFAULT_QUICK_PHRASES.slice(0, 3).map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => onSendChat(phrase)}
                    className="qq-mini-shout-btn"
                  >
                    {phrase.replace(/[！!]/g, '')}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 底部 6 人一体式席位舱（Waiting 入座/加AI === Playing 实时神装属性与击败数） */}
          <div className="qq-booths-grid" aria-label="本桌6人席位与实时战况">
            {Array.from({ length: table.maxSeats || 6 }).map((_, idx) => {
              const seat = table.seats[idx] || null;
              const gp = !isWaiting ? gamePlayersBySeat[idx] || null : null;
              const occupantId = gp?.userId || seat?.userId || null;
              const bubble = occupantId ? recentBubbleByUser[occupantId] : undefined;
              const isMe = occupantId === me.userId;

              if (!isWaiting) {
                if (gp) {
                  return (
                    <div
                      key={idx}
                      className={[
                        'qq-player-booth is-playing-booth',
                        isMe ? 'is-me' : '',
                        gp.state === 'dead' ? 'is-eliminated' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {bubble && (
                        <div key={bubble.id} className="qq-booth-bubble" role="status">
                          {bubble.text}
                        </div>
                      )}

                      <div className="qq-booth-head">
                        <span className="qq-booth-seatno">{idx + 1}号</span>
                        <span className="qq-booth-name">{gp.name}</span>
                        <span
                          className="qqt-role-dot"
                          style={{ background: gp.roleColor }}
                          aria-hidden="true"
                        />
                      </div>

                      <div className="qqt-booth-gear">
                        <span>泡{gp.maxBubbles}</span>
                        <span>威{gp.power}</span>
                        <span>速{gp.speedLevel}</span>
                        <span>针{gp.needles}</span>
                      </div>

                      <div className="qq-booth-foot">
                        <span
                          className={
                            gp.state === 'dead'
                              ? 'qq-state-out'
                              : gp.state === 'trapped'
                              ? 'qqt-state-trapped'
                              : 'qq-state-rem'
                          }
                        >
                          {gp.state === 'dead'
                            ? '已出局'
                            : gp.state === 'trapped'
                            ? '被困糖泡!'
                            : '激战中'}
                        </span>
                        <span className="qq-booth-timer">击败 {gp.kos}</span>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={idx} className="qq-player-booth is-vacant-playing">
                    <div className="qq-booth-head">
                      <span className="qq-booth-seatno">{idx + 1}号</span>
                      <span className="qq-booth-vacant-lbl">空席</span>
                    </div>
                    <div className="qq-booth-vacant-body">未入座</div>
                  </div>
                );
              }

              if (seat) {
                return (
                  <div
                    key={idx}
                    className={[
                      'qq-player-booth is-occupied',
                      seat.ready ? 'is-ready' : '',
                      isMe ? 'is-me' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {bubble && (
                      <div key={bubble.id} className="qq-booth-bubble" role="status">
                        {bubble.text}
                      </div>
                    )}

                    <div className="qq-booth-head">
                      <span className="qq-booth-seatno">
                        {idx + 1}号{isMe ? '·我' : ''}
                      </span>
                      {seat.isBot && canChangeMap ? (
                        <button
                          type="button"
                          onClick={() => onRemoveBot(idx)}
                          className="qqt-remove-bot-btn"
                          title="移除该 AI 陪练"
                        >
                          <Trash2 size={11} />
                          <span>移除</span>
                        </button>
                      ) : (
                        <span className="qq-booth-lv">
                          <em>Lv.{seat.level}</em>
                        </span>
                      )}
                    </div>

                    <div className="qq-booth-user">
                      <div
                        className="qq-booth-avatar"
                        style={{ background: seat.badgeColor }}
                      >
                        {seat.isBot ? <Bot size={15} /> : seat.name.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="qq-booth-userinfo">
                        <strong className="qq-booth-username">{seat.name}</strong>
                        <span className="qq-booth-title">
                          {seat.isBot ? '智能糖泡陪练' : seat.title}
                        </span>
                      </div>
                    </div>

                    <div
                      className={`qq-booth-ready-bar ${
                        seat.ready ? 'is-yes' : 'is-wait'
                      }`}
                    >
                      {seat.ready ? (
                        <>
                          <Check size={12} strokeWidth={3} />
                          <span>已准备</span>
                        </>
                      ) : (
                        <span>等待准备</span>
                      )}
                    </div>
                  </div>
                );
              }

              return (
                <div key={idx} className="qq-player-booth is-empty-seat qqt-empty-booth">
                  <div className="qq-booth-head">
                    <span className="qq-booth-seatno">{idx + 1}号</span>
                    {canChangeMap ? (
                      <button
                        type="button"
                        onClick={() => onAddBot(idx)}
                        className="qqt-add-bot-mini"
                        title="在此座位放入 AI 机器人陪练"
                      >
                        +AI
                      </button>
                    ) : (
                      <span className="qq-booth-vacant-lbl">空位</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSitSeat(idx)}
                    className="qqt-empty-sit-trigger"
                  >
                    <UserPlus size={15} />
                    <span>点击入座</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* ---------- 右侧玩家档案与一体化房间聊天栏 ---------- */}
        <aside className="qq-sidebar-zone" aria-label="玩家档案与房间聊天">
          <div className="qq-my-card">
            <div className="qq-my-card-row">
              <div className="qq-my-avatar" style={{ background: me.badgeColor }}>
                {me.name.slice(0, 1).toUpperCase()}
              </div>
              <div className="qq-my-meta">
                <div className="qq-my-name-line">
                  <strong>{me.name}</strong>
                  {onEditNickname && (
                    <button
                      type="button"
                      onClick={onEditNickname}
                      className="qq-edit-nick-btn"
                      title="修改玩家昵称"
                    >
                      <Edit3 size={12} />
                    </button>
                  )}
                </div>
                <div className="qq-my-rank-line">
                  <span className="qq-my-lvl-pill" style={{ background: me.badgeColor }}>
                    <span>
                      Lv.{me.level} {me.title}
                    </span>
                  </span>
                  <span className="qq-my-pts">{me.points} 分</span>
                </div>
              </div>
            </div>

            <div className="qq-my-xp-track">
              <div className="qq-my-xp-fill" style={{ width: `${me.progressPct}%` }} />
            </div>

            <div className="qq-spectator-line">
              <span className="qq-spec-label">
                <Eye size={12} />
                <span>观战席 ({table.spectators.length})：</span>
              </span>
              {table.spectators.length === 0 ? (
                <span className="qq-spec-empty">暂无旁观</span>
              ) : (
                <div className="qq-spec-list">
                  {table.spectators.map((sp) => (
                    <span key={sp.userId} className="qq-spec-chip">
                      {sp.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <QqtUnifiedChat meId={me.userId} table={table} onSendChat={onSendChat} />
        </aside>
      </div>

      {/* ==================== 3. 8 张红薯堂主题地图选择弹窗 ==================== */}
      {showMapModal && (
        <QqtMapPickerModal
          maps={maps}
          selectedMapId={table.mapId}
          canSelect={canChangeMap}
          onSelect={(id) => {
            onSelectMap(id);
            setShowMapModal(false);
          }}
          onRandom={() => {
            handleRandomMap();
            setShowMapModal(false);
          }}
          onClose={() => setShowMapModal(false)}
        />
      )}

      {/* ==================== 4. 红薯堂对局结算与升级弹窗 ==================== */}
      {showResultModal && table.lastResult && (
        <QqtResultModal
          meId={me.userId}
          result={table.lastResult}
          canReadyAgain={table.myRole === 'player'}
          onClose={() => setDismissedResultUid(table.lastResult!.matchUid)}
          onReadyAgain={() => {
            setDismissedResultUid(table.lastResult!.matchUid);
            sound.playReady();
            onToggleReady(true);
          }}
        />
      )}
    </div>
  );
};

/**
 * 60 FPS 高清 Q 版糖泡竞技场 Canvas 绘制函数
 */
function renderQqtCanvas(
  canvas: HTMLCanvasElement,
  game: QqtActiveGameView | null,
  previewMap: QqtMapDef | null,
  meId: string,
  localPos: { x: number; y: number; facing: QqtDirection } | null,
  renderPosMap: Record<string, { x: number; y: number }>,
  recentBubbles: Record<string, ChatMessage>,
  nowMs: number,
  dtSec: number
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const rows = game?.rows || previewMap?.rows || 11;
  const cols = game?.cols || previewMap?.cols || 13;
  const themeKey = game?.theme || previewMap?.theme || 'baozi';
  const theme = QQT_THEMES[themeKey] || QQT_THEMES.baozi;
  const grid = game?.grid || previewMap?.layout || [];

  const W = canvas.width;
  const H = canvas.height;
  const cellW = W / cols;
  const cellH = H / rows;

  ctx.clearRect(0, 0, W, H);

  // 1. 棋盘格主题地板
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? theme.floorA : theme.floorB;
      ctx.fillRect(c * cellW, r * cellH, cellW + 0.5, cellH + 0.5);
    }
  }

  // 2. 硬墙 / 软砖蒸笼糖果盒 / 宝藏彩箱 / 缩圈铁块
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const tile = grid[r]?.[c] || 0;
      if (tile === 0) continue;

      const x = c * cellW;
      const y = r * cellH;
      const pad = 3;
      const bw = cellW - pad * 2;
      const bh = cellH - pad * 2;

      if (tile === 1 || tile === 9) {
        // 不可摧毁立体硬墙（或 9=决胜缩圈警戒铁块）
        ctx.fillStyle = tile === 9 ? '#0F172A' : theme.wallSide;
        roundRect(ctx, x + pad, y + pad + 4, bw, bh - 2, 9);
        ctx.fill();

        ctx.fillStyle = tile === 9 ? '#DC2626' : theme.wallTop;
        roundRect(ctx, x + pad, y + pad - 1, bw, bh - 5, 9);
        ctx.fill();

        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        roundRect(ctx, x + pad + 4, y + pad + 3, bw - 8, 6, 3);
        ctx.fill();

        if (tile === 9) {
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(x + pad + 8, y + pad + 8);
          ctx.lineTo(x + pad + bw - 8, y + pad + bh - 12);
          ctx.moveTo(x + pad + bw - 8, y + pad + 8);
          ctx.lineTo(x + pad + 8, y + pad + bh - 12);
          ctx.stroke();
        }
      } else if (tile === 2) {
        // 可炸毁主题软砖（包子蒸笼 / 糖果盒）
        ctx.fillStyle = theme.softSide;
        roundRect(ctx, x + pad + 1, y + pad + 4, bw - 2, bh - 3, 10);
        ctx.fill();

        ctx.fillStyle = theme.softTop;
        roundRect(ctx, x + pad + 1, y + pad, bw - 2, bh - 6, 10);
        ctx.fill();

        // 顶部可爱高光纹理（小包子/糖果圆点）
        ctx.fillStyle = theme.softAccent;
        const cx = x + cellW * 0.5;
        const cy = y + cellH * 0.44;
        ctx.beginPath();
        ctx.arc(cx - 8, cy + 3, 4.5, 0, Math.PI * 2);
        ctx.arc(cx + 8, cy + 3, 4.5, 0, Math.PI * 2);
        ctx.arc(cx, cy - 5, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (tile === 3) {
        // 高爆率宝藏礼盒（十字彩带）
        ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
        roundRect(ctx, x + pad + 1, y + pad + 5, bw - 2, bh - 3, 10);
        ctx.fill();

        ctx.fillStyle = theme.chestTop;
        roundRect(ctx, x + pad + 1, y + pad, bw - 2, bh - 5, 10);
        ctx.fill();

        ctx.fillStyle = theme.chestRibbon;
        ctx.fillRect(x + cellW * 0.5 - 4, y + pad, 8, bh - 5);
        ctx.fillRect(x + pad + 1, y + cellH * 0.46 - 4, bw - 2, 8);
      }
    }
  }

  if (!game) return;

  // 3. 地面掉落的经典 QQ堂 道具（悬浮上下轻晃）
  const bobOffset = Math.sin(nowMs / 210) * 3.2;
  const itemMeta: Record<string, { bg: string; border: string; label: string }> = {
    bubble: { bg: '#0EA5E9', border: '#BAE6FD', label: '+泡' },
    power: { bg: '#F97316', border: '#FED7AA', label: '+威' },
    speed: { bg: '#10B981', border: '#A7F3D0', label: '+速' },
    maxpower: { bg: '#9333EA', border: '#E9D5FF', label: '满威' },
    needle: { bg: '#E11D48', border: '#FECDD3', label: '救针' },
    shield: { bg: '#EAB308', border: '#FEF08A', label: '护盾' },
  };

  for (const it of game.items) {
    const cx = (it.c + 0.5) * cellW;
    const cy = (it.r + 0.5) * cellH + bobOffset;
    const meta = itemMeta[it.type] || itemMeta.bubble;

    // 地面投影
    ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
    ctx.beginPath();
    ctx.ellipse(cx, (it.r + 0.78) * cellH, cellW * 0.24, cellH * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();

    // 发光道具圆章
    ctx.fillStyle = meta.bg;
    ctx.strokeStyle = meta.border;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(cellW, cellH) * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.label, cx, cy + 0.5);
  }

  // 4. 十字爆炸糖浆水柱（Flames）
  for (const f of game.flames) {
    const rem = Math.max(0, (f.expiresAt - nowMs) / 480);
    const fx = f.c * cellW;
    const fy = f.r * cellH;
    ctx.save();
    ctx.globalAlpha = Math.min(1, rem * 1.35);

    ctx.fillStyle = f.color || '#38BDF8';
    roundRect(ctx, fx + 3, fy + 3, cellW - 6, cellH - 6, 12);
    ctx.fill();

    ctx.fillStyle = '#FEF08A';
    roundRect(ctx, fx + 10, fy + 10, cellW - 20, cellH - 20, 9);
    ctx.fill();
    ctx.restore();
  }

  // 5. 呼吸跳动中的晶莹糖泡（Bubbles）
  for (const b of game.bubbles) {
    const cx = (b.c + 0.5) * cellW;
    const cy = (b.r + 0.5) * cellH;
    const timeToBoom = b.explodeAt - nowMs;
    const pulseSpeed = timeToBoom < 650 ? 55 : 135;
    const scale = 1 + Math.sin(nowMs / pulseSpeed) * 0.085;
    const rad = Math.min(cellW, cellH) * 0.38 * scale;

    // 底部阴影
    ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + rad * 0.82, rad * 0.82, rad * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    // 糖泡果冻主体
    const grad = ctx.createRadialGradient(
      cx - rad * 0.3,
      cy - rad * 0.35,
      rad * 0.1,
      cx,
      cy,
      rad
    );
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.32, timeToBoom < 500 && Math.floor(nowMs / 90) % 2 === 0 ? '#FEF08A' : '#7DD3FC');
    grad.addColorStop(1, b.color || '#0284C7');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 高光月牙点
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.arc(cx - rad * 0.34, cy - rad * 0.34, rad * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Q 版糖泡角色（按 y 坐标从后往前绘制以呈现立体遮挡关系）
  const playersList = Object.values(game.players)
    .filter((p) => p.state !== 'dead')
    .sort((a, b) => a.y - b.y);

  for (const p of playersList) {
    let rx = p.x;
    let ry = p.y;
    let facing = p.facing || 'down';

    if (p.userId === meId && localPos && p.state !== 'dead') {
      rx = localPos.x;
      ry = localPos.y;
      facing = localPos.facing;
    } else {
      const prev = renderPosMap[p.userId];
      if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 2.2) {
        renderPosMap[p.userId] = { x: p.x, y: p.y };
      } else {
        const alpha = Math.min(1, dtSec * 16);
        prev.x += (p.x - prev.x) * alpha;
        prev.y += (p.y - prev.y) * alpha;
      }
      rx = renderPosMap[p.userId].x;
      ry = renderPosMap[p.userId].y;
    }

    const px = rx * cellW;
    const py = ry * cellH;
    const bodyR = Math.min(cellW, cellH) * 0.32;

    // 脚底投影
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(px, py + bodyR * 0.85, bodyR * 0.85, bodyR * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();

    // 出生/道具无敌护盾金圈
    if (nowMs < p.shieldUntil) {
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(px, py - 2, bodyR * 1.28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Q版圆润角色身体与帽子
    ctx.fillStyle = p.roleColor;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(px, py - 2, bodyR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 头顶可爱糖果呆毛小圆球
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(px, py - bodyR - 4, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // 面部与灵动眼睛（朝向移动方向）
    const eyeShiftX = facing === 'left' ? -4 : facing === 'right' ? 4 : 0;
    const eyeShiftY = facing === 'up' ? -4 : facing === 'down' ? 2 : 0;

    if (facing !== 'up') {
      ctx.fillStyle = '#FFF7ED';
      ctx.beginPath();
      ctx.ellipse(px + eyeShiftX * 0.6, py + 1 + eyeShiftY * 0.5, bodyR * 0.62, bodyR * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0F172A';
      if (p.state === 'trapped') {
        // 被困时惊慌 X_X / O_O 表情
        ctx.font = '900 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('><', px + eyeShiftX * 0.6, py + 1);
      } else {
        ctx.beginPath();
        ctx.arc(px - 4.5 + eyeShiftX, py + eyeShiftY, 2.3, 0, Math.PI * 2);
        ctx.arc(px + 4.5 + eyeShiftX, py + eyeShiftY, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 若处于“困在巨型糖泡里”状态：绘制晃动的半透明大水泡包裹住角色！
    if (p.state === 'trapped') {
      const wobbleX = 1 + Math.sin(nowMs / 85) * 0.07;
      const wobbleY = 1 - Math.sin(nowMs / 85) * 0.07;
      const trapR = bodyR * 1.48;
      const remRatio = Math.max(0, Math.min(1, (p.trappedUntil - nowMs) / 4500));

      ctx.save();
      ctx.translate(px, py - 2);
      ctx.scale(wobbleX, wobbleY);

      ctx.fillStyle = 'rgba(56, 189, 248, 0.44)';
      ctx.strokeStyle = remRatio < 0.3 ? '#FB7185' : '#E0F2FE';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, trapR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.beginPath();
      ctx.arc(-trapR * 0.35, -trapR * 0.35, trapR * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 头顶玩家昵称名牌（自己带金色“我”高亮标识）
    const isMe = p.userId === meId;
    const labelText = isMe ? `★ ${p.name}` : p.name;
    ctx.font = '800 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    const textW = Math.min(110, ctx.measureText(labelText).width + 12);
    const tagY = py - bodyR - 22;

    ctx.fillStyle = isMe ? 'rgba(250, 204, 21, 0.94)' : 'rgba(15, 23, 42, 0.76)';
    roundRect(ctx, px - textW / 2, tagY - 8, textW, 16, 8);
    ctx.fill();

    ctx.fillStyle = isMe ? '#451A03' : '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText.slice(0, 9), px, tagY);

    // 角色头顶实时聊天气泡
    const chatMsg = recentBubbles[p.userId];
    if (chatMsg) {
      const bubbleTxt = chatMsg.text.slice(0, 14);
      ctx.font = '800 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      const bw = ctx.measureText(bubbleTxt).width + 16;
      const by = tagY - 22;
      ctx.fillStyle = '#FFFFFF';
      roundRect(ctx, px - bw / 2, by - 10, bw, 20, 9);
      ctx.fill();
      ctx.strokeStyle = '#2563EB';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.fillText(bubbleTxt, px, by);
    }
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

const QqtUnifiedChat: React.FC<{
  meId: string;
  table: QqtTableDetailState;
  onSendChat: (text: string) => void;
}> = ({ meId, table, onSendChat }) => {
  const [text, setText] = useState('');
  const [showMorePhrases, setShowMorePhrases] = useState(false);
  const chatBoxRef = useRef<HTMLDivElement | null>(null);

  const feedItems = useMemo(() => {
    const items: Array<
      | { type: 'log'; key: string; ts: number; kind: string; text: string }
      | { type: 'chat'; key: string; ts: number; msg: ChatMessage }
    > = [];
    for (const log of (table.logs || []).slice(-10)) {
      items.push({ type: 'log', key: `log-${log.id}`, ts: log.ts, kind: log.kind, text: log.text });
    }
    for (const msg of table.chats || []) {
      items.push({ type: 'chat', key: `chat-${msg.id}`, ts: msg.ts, msg });
    }
    items.sort((a, b) => a.ts - b.ts);
    return items;
  }, [table.logs, table.chats]);

  useEffect(() => {
    if (chatBoxRef.current) {
      chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight;
    }
  }, [feedItems.length]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    onSendChat(clean);
    setText('');
  };

  const visiblePhrases = showMorePhrases
    ? DEFAULT_QUICK_PHRASES
    : DEFAULT_QUICK_PHRASES.slice(0, 3);

  return (
    <div className="qq-chat-card">
      <div className="qq-chat-head">
        <div className="qq-chat-head-title">
          <MessageCircle size={14} />
          <span>红薯堂战况与聊天</span>
        </div>
        <span className="qq-chat-count">{(table.chats || []).length} 条发言</span>
      </div>

      <div ref={chatBoxRef} className="qq-chat-stream">
        {feedItems.length === 0 ? (
          <p className="qq-chat-empty">
            欢迎来到红薯堂 {table.name}！支持真人联机或一键添加 AI 陪练开战。
          </p>
        ) : (
          feedItems.map((item) => {
            if (item.type === 'log') {
              return (
                <div key={item.key} className={`qq-sys-line kind-${item.kind}`}>
                  <span className="qq-sys-tag">战报</span>
                  <span>{item.text}</span>
                </div>
              );
            }
            const { msg } = item;
            const isMe = msg.userId === meId;
            return (
              <div key={item.key} className={`qq-msg-item ${isMe ? 'is-mine' : ''}`}>
                <div className="qq-msg-meta">
                  <span className="qq-msg-lvl" style={{ background: msg.badgeColor }}>
                    Lv.{msg.level}
                  </span>
                  <strong className="qq-msg-sender">{msg.name}</strong>
                  {msg.role === 'spectator' ? (
                    <em className="qq-msg-seat is-spec">观战</em>
                  ) : msg.seatIndex != null ? (
                    <em className="qq-msg-seat">{msg.seatIndex + 1}号</em>
                  ) : null}
                </div>
                <div className="qq-msg-bubble">{msg.text}</div>
              </div>
            );
          })
        )}
      </div>

      <div className="qq-quick-bar">
        <div className="qq-quick-chips">
          {visiblePhrases.map((phrase, idx) => (
            <button
              key={phrase}
              type="button"
              onClick={() => onSendChat(phrase)}
              className={`qq-phrase-chip ${idx < 3 ? 'is-featured' : ''}`}
            >
              {phrase}
            </button>
          ))}
          {DEFAULT_QUICK_PHRASES.length > 3 && (
            <button
              type="button"
              onClick={() => setShowMorePhrases((v) => !v)}
              className="qq-phrase-more"
            >
              {showMorePhrases ? '收起' : '更多'}
            </button>
          )}
        </div>
      </div>

      <form className="qq-chat-form" onSubmit={submit}>
        <label htmlFor="qqt-chat-input" className="sr-only">
          发送房间对话
        </label>
        <input
          id="qqt-chat-input"
          type="text"
          maxLength={80}
          placeholder="输入聊天内容，回车发送..."
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="qq-chat-send-btn">
          <Send size={13} />
          <span>发送</span>
        </button>
      </form>
    </div>
  );
};

const QqtMapPickerModal: React.FC<{
  maps: QqtMapDef[];
  selectedMapId: string;
  canSelect: boolean;
  onSelect: (mapId: string) => void;
  onRandom: () => void;
  onClose: () => void;
}> = ({ maps, selectedMapId, canSelect, onSelect, onRandom, onClose }) => {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择红薯堂地图">
      <div className="qq-map-modal">
        <div className="qq-map-modal-head">
          <div>
            <h2>选择红薯堂对战地图（共 {maps.length} 大经典主题）</h2>
            <p>
              {canSelect
                ? '包含包子铺、糖果屋、冰雪城、海盗湾等经典地形，点击即可切换'
                : '观战模式下仅可浏览地图'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="qq-modal-close"
            aria-label="关闭选图窗口"
          >
            <X size={18} />
          </button>
        </div>

        {canSelect && (
          <div className="qq-map-modal-toolbar">
            <span className="qqt-modal-tip">深色格为硬墙，彩色格为可炸碎掉落道具的箱笼</span>
            <button type="button" onClick={onRandom} className="btn-arcade btn-outline btn-sm-random">
              <Dices size={15} />
              <span>随机选图</span>
            </button>
          </div>
        )}

        <div className="qq-map-modal-grid">
          {maps.map((m) => {
            const isSelected = m.id === selectedMapId;
            return (
              <button
                key={m.id}
                type="button"
                disabled={!canSelect}
                onClick={() => canSelect && onSelect(m.id)}
                className={[
                  'qq-map-card',
                  isSelected ? 'is-selected' : '',
                  !canSelect ? 'is-readonly' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <div className="map-mini-preview" aria-hidden="true">
                  {m.layout.map((row, rIdx) => (
                    <div key={rIdx} className="map-mini-row">
                      {row.map((cell, cIdx) => (
                        <span
                          key={cIdx}
                          className={`map-mini-dot ${
                            cell === 1
                              ? 'is-wall'
                              : cell === 3
                              ? 'is-chest'
                              : cell === 2
                              ? 'is-on'
                              : 'is-off'
                          }`}
                        />
                      ))}
                    </div>
                  ))}
                </div>
                <div className="qq-map-card-info">
                  <div className="qq-map-card-top">
                    <strong>{m.name}</strong>
                    <span className="qq-map-card-diff">{m.difficulty}</span>
                  </div>
                  <span className="qq-map-card-pairs">
                    {m.softBlocks} 个道具箱笼 {isSelected ? '· 当前使用' : ''}
                  </span>
                  <p>{m.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const QqtResultModal: React.FC<{
  meId: string;
  result: QqtMatchResultSummary;
  canReadyAgain: boolean;
  onClose: () => void;
  onReadyAgain: () => void;
}> = ({ meId, result, canReadyAgain, onClose, onReadyAgain }) => {
  const myRow = result.standings.find((s) => s.userId === meId);
  const iWon = result.winnerUserId === meId;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="红薯堂对局结算">
      <div className="result-modal">
        <div
          className={`result-banner ${
            iWon ? 'is-victory' : result.winnerUserId ? 'is-finish' : 'is-fail'
          }`}
        >
          <div className="result-icon-circle">
            {iWon ? <Crown size={30} /> : <Award size={30} />}
          </div>
          <h2>
            {iWon
              ? '糖泡之王！大获全胜'
              : result.winnerName
              ? `本局胜者：${result.winnerName}`
              : '平局收场 · 同归于尽'}
          </h2>
          <p>
            地图【{result.mapName}】 · 激战 {result.durationSec} 秒
          </p>
        </div>

        {myRow && myRow.leveledUp && (
          <div className="levelup-celebration">
            <Sparkles size={20} />
            <div>
              <strong>恭喜晋升新大厅等级！</strong>
              <span>
                Lv.{myRow.prevLevel} → Lv.{myRow.newLevel}【{myRow.newTitle}】
              </span>
            </div>
          </div>
        )}

        <div className="standings-table-wrap">
          <table className="standings-table">
            <thead>
              <tr>
                <th>名次</th>
                <th>选手</th>
                <th>战果</th>
                <th>击败 / 破箱</th>
                <th>获得积分</th>
                <th>等级头衔</th>
              </tr>
            </thead>
            <tbody>
              {result.standings.map((s) => (
                <tr key={s.userId} className={s.userId === meId ? 'is-me' : ''}>
                  <td>#{s.rank}</td>
                  <td>
                    <strong>{s.name}</strong>
                  </td>
                  <td>
                    {s.isWinner
                      ? '存活夺冠'
                      : s.eliminatedReason || '被糖泡淘汰'}
                  </td>
                  <td>
                    {s.kos} 击败 / {s.blocksBroken} 箱
                  </td>
                  <td className={s.pointsEarned > 0 ? 'pts-gain' : ''}>
                    {s.isBot ? 'AI' : s.pointsEarned > 0 ? `+${s.pointsEarned}` : '0'}
                  </td>
                  <td>
                    <span className="mini-lvl-pill" style={{ background: s.badgeColor }}>
                      Lv.{s.newLevel} {s.newTitle}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="result-actions">
          <button type="button" onClick={onClose} className="btn-arcade btn-secondary">
            查看牌桌
          </button>
          {canReadyAgain && (
            <button type="button" onClick={onReadyAgain} className="btn-arcade btn-primary">
              再来一局（直接准备）
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
