import './llkVisuals.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Bomb,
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
  Shuffle,
  Sparkles,
  UserPlus,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import {
  ChatMessage,
  DEFAULT_QUICK_PHRASES,
  GamePlayerView,
  MapDef,
  MatchResultSummary,
  SeatInfo,
  TableDetailState,
  UserProfile,
} from '../types';
import { findClientLinkPath } from '../clientPathfinder';
import { GameBoard } from './GameBoard';
import { BombPropArt, ChibiAvatar, ShufflePropArt } from './ArcadeArt';
import {
  LlkBoardBackdrop,
  LlkMapCardPreview,
  LlkRoomAmbientBackdrop,
  getLlkMapTheme,
} from './LlkMapScene';
import { sound } from '../sound';
import { buildTableShareUrl } from '../api';

interface RoomViewProps {
  me: UserProfile;
  table: TableDetailState;
  maps: MapDef[];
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
  onMatchPair: (r1: number, c1: number, r2: number, c2: number) => Promise<void>;
  onUseBomb: () => Promise<void>;
  onUseShuffle: () => Promise<void>;
  onSendChat: (text: string) => void;
  onToast: (msg: string, type?: 'info' | 'warn' | 'success') => void;
}

/**
 * 经典 QQ 游戏大厅段位勋章（星 / 月 / 日 / 皇冠 矢量徽标）
 */
const RankEmblem: React.FC<{ level: number }> = ({ level }) => {
  if (level >= 10) {
    return (
      <svg className="qq-rank-svg is-crown" viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M2 12.5L1.2 4.8L5.2 7.6L8 3.2L10.8 7.6L14.8 4.8L14 12.5H2Z"
          fill="#FACC15"
          stroke="#CA8A04"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (level >= 7) {
    return (
      <svg className="qq-rank-svg is-sun" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="4.2" fill="#FB923C" stroke="#FDE047" strokeWidth="1.3" />
        <path
          d="M8 1.2V2.8M8 13.2V14.8M1.2 8H2.8M13.2 8H14.8M3.2 3.2L4.3 4.3M11.7 11.7L12.8 12.8M12.8 3.2L11.7 4.3M4.3 11.7L3.2 12.8"
          stroke="#FDE047"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (level >= 4) {
    return (
      <svg className="qq-rank-svg is-moon" viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M11.8 10.9A5.4 5.4 0 0 1 6.1 2.4A5.6 5.6 0 1 0 13.6 10.2A4.8 4.8 0 0 1 11.8 10.9Z"
          fill="#38BDF8"
          stroke="#BAE6FD"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg className="qq-rank-svg is-star" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M8 1.6L9.9 5.5L14.2 6.1L11.1 9.1L11.8 13.4L8 11.4L4.2 13.4L4.9 9.1L1.8 6.1L6.1 5.5L8 1.6Z"
        fill="#FDE047"
        stroke="#EAB308"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const RoomView: React.FC<RoomViewProps> = ({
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
  onMatchPair,
  onUseBomb,
  onUseShuffle,
  onSendChat,
  onToast,
}) => {
  const [selectedCell, setSelectedCell] = useState<[number, number] | null>(null);
  const [mismatchPair, setMismatchPair] = useState<[number, number][] | null>(null);
  const [localPath, setLocalPath] = useState<[number, number][] | null>(null);
  const [optimisticCleared, setOptimisticCleared] = useState<Set<string>>(new Set());
  const [spectateTargetId, setSpectateTargetId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now() + serverClockOffset);
  const [dismissedResultUid, setDismissedResultUid] = useState<string | null>(null);
  const [showMapModal, setShowMapModal] = useState<boolean>(false);

  const lastMatchUidRef = useRef<string | null>(null);
  const celebratedResultRef = useRef<string | null>(null);
  const lastChatIdRef = useRef<number | null>(null);

  // 同步可变 Ref：保证毫秒级极速双指/连点在 React 下一次渲染提交前就能同步读取最新选格与清格状态
  const selectedCellRef = useRef<[number, number] | null>(null);
  const optimisticClearedRef = useRef<Set<string>>(new Set());
  const serverGridRef = useRef<number[][] | null>(null);
  const isActivelyPlayingRef = useRef<boolean>(false);
  const comboRef = useRef<number>(0);
  const matchQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pathTimerRef = useRef<number | null>(null);
  const mismatchTimerRef = useRef<number | null>(null);

  const updateSelectedCell = useCallback((next: [number, number] | null) => {
    selectedCellRef.current = next;
    setSelectedCell(next);
  }, []);

  const tableChats = table.chats || [];

  // 收到新对话消息时播放清脆提示音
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

  // 计算过去 5.5 秒内每位玩家的最新席位对话气泡
  const recentBubbleByUser = useMemo(() => {
    const map: Record<string, ChatMessage> = {};
    for (const msg of tableChats) {
      if (nowTick - msg.ts <= 5500) {
        map[msg.userId] = msg;
      }
    }
    return map;
  }, [tableChats, nowTick]);

  const latestBarrageChat = useMemo(() => {
    if (tableChats.length === 0) return null;
    const newest = tableChats[tableChats.length - 1];
    return nowTick - newest.ts <= 4800 ? newest : null;
  }, [tableChats, nowTick]);

  // 低频 1000ms 时钟仅用于聊天气泡过期与席位秒数概览，不触发高频棋盘重渲染
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTick(Date.now() + serverClockOffset);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [serverClockOffset]);

  // 进入新牌桌或状态切换（等待 <-> 开局）时自动收起选图弹窗并回到顶部
  useEffect(() => {
    if (table.status === 'playing') {
      setShowMapModal(false);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [table.id, table.status]);

  // 开局时清空选格状态并播放开局音效
  useEffect(() => {
    const curUid = table.game?.matchUid || null;
    if (curUid && curUid !== lastMatchUidRef.current) {
      lastMatchUidRef.current = curUid;
      updateSelectedCell(null);
      setLocalPath(null);
      optimisticClearedRef.current = new Set();
      setOptimisticCleared(new Set());
      sound.playGameStart();
    }
    if (!curUid) {
      lastMatchUidRef.current = null;
    }
  }, [table.game?.matchUid, updateSelectedCell]);

  // 收到服务端棋盘更新后清理已落地的乐观消除坐标
  useEffect(() => {
    if (!table.game) return;
    const myGp = table.game.players[me.userId];
    if (!myGp || !myGp.grid) return;
    const curSet = optimisticClearedRef.current;
    if (curSet.size === 0) return;
    const next = new Set<string>();
    curSet.forEach((key) => {
      const [r, c] = key.split(',').map(Number);
      if (myGp.grid && myGp.grid[r] && myGp.grid[r][c] !== 0) {
        next.add(key);
      }
    });
    if (next.size !== curSet.size) {
      optimisticClearedRef.current = next;
      setOptimisticCleared(next);
    }
  }, [table.version, table.game, me.userId]);

  // 结算音效（胜利 / 升级 / 失败）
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

  // 键盘快捷键：1 或 B 放炸弹，2 或 R 乱序洗牌
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (table.status !== 'playing' || !table.game) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const myGp = table.game.players[me.userId];
      if (!myGp || myGp.status !== 'playing') return;

      if (e.key === '1' || e.key.toLowerCase() === 'b') {
        e.preventDefault();
        if (myGp.bombs > 0) handleBombClick();
      } else if (e.key === '2' || e.key.toLowerCase() === 'r') {
        e.preventDefault();
        if (myGp.shuffles > 0) handleShuffleClick();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const myGamePlayer = table.game ? table.game.players[me.userId] || null : null;
  const isActivelyPlaying = Boolean(myGamePlayer && myGamePlayer.status === 'playing');

  // 选择主棋盘聚焦的玩家（自己在玩时锁定自己；观战或已淘汰时可点击任意席位自由切换！）
  const allGamePlayers = useMemo(() => {
    if (!table.game) return [];
    return Object.values(table.game.players).sort((a, b) => a.seatIndex - b.seatIndex);
  }, [table.game]);

  // 按剩余方块数实时计算名次 #1..#6
  const rankByUserId = useMemo(() => {
    const map: Record<string, number> = {};
    if (!table.game) return map;
    const sorted = Object.values(table.game.players).sort((a, b) => {
      if (a.status === 'eliminated' && b.status !== 'eliminated') return 1;
      if (a.status !== 'eliminated' && b.status === 'eliminated') return -1;
      return a.remainingTiles - b.remainingTiles;
    });
    sorted.forEach((gp, i) => {
      map[gp.userId] = i + 1;
    });
    return map;
  }, [table.game]);

  // 按座位号索引参赛玩家，确保 1~6 号席位固定不乱跳
  const gamePlayerBySeat = useMemo(() => {
    const map: Record<number, GamePlayerView> = {};
    allGamePlayers.forEach((gp) => {
      map[gp.seatIndex] = gp;
    });
    return map;
  }, [allGamePlayers]);

  useEffect(() => {
    if (!table.game) {
      setSpectateTargetId(null);
      return;
    }
    if (isActivelyPlaying) {
      setSpectateTargetId(me.userId);
      return;
    }
    if (!spectateTargetId || !table.game.players[spectateTargetId]) {
      const alive = allGamePlayers.find((p) => p.status === 'playing');
      setSpectateTargetId((alive || allGamePlayers[0])?.userId || null);
    }
  }, [table.game, isActivelyPlaying, me.userId, allGamePlayers, spectateTargetId]);

  const focusedPlayer =
    table.game && spectateTargetId && table.game.players[spectateTargetId]
      ? table.game.players[spectateTargetId]
      : myGamePlayer || allGamePlayers[0] || null;

  // 合成带乐观消除的本地棋盘
  const displayGrid = useMemo(() => {
    if (!focusedPlayer || !focusedPlayer.grid) return null;
    if (focusedPlayer.userId !== me.userId || optimisticCleared.size === 0) {
      return focusedPlayer.grid;
    }
    return focusedPlayer.grid.map((row, r) =>
      row.map((cell, c) => (optimisticCleared.has(`${r},${c}`) ? 0 : cell))
    );
  }, [focusedPlayer, me.userId, optimisticCleared]);

  // 保持同步 Ref 与最新服务端盘面一致
  serverGridRef.current = myGamePlayer?.grid || null;
  isActivelyPlayingRef.current = isActivelyPlaying;
  comboRef.current = myGamePlayer?.combo || 0;

  const handleTileClick = useCallback(
    (r: number, c: number) => {
      const baseGrid = serverGridRef.current;
      if (!isActivelyPlayingRef.current || !baseGrid) return;

      const cleared = optimisticClearedRef.current;
      const getLiveTile = (rr: number, cc: number): number => {
        if (cleared.has(`${rr},${cc}`)) return 0;
        return baseGrid[rr]?.[cc] || 0;
      };

      const clickedType = getLiveTile(r, c);
      if (!clickedType) return;

      const curSelected = selectedCellRef.current;
      if (!curSelected) {
        updateSelectedCell([r, c]);
        sound.playSelect();
        return;
      }

      const [sr, sc] = curSelected;
      if (sr === r && sc === c) {
        updateSelectedCell(null);
        return;
      }

      const prevType = getLiveTile(sr, sc);
      if (!prevType || prevType !== clickedType) {
        updateSelectedCell([r, c]);
        sound.playSelect();
        return;
      }

      const liveGrid =
        cleared.size === 0
          ? baseGrid
          : baseGrid.map((row, rr) =>
              row.map((cell, cc) => (cleared.has(`${rr},${cc}`) ? 0 : cell))
            );

      const path = findClientLinkPath(liveGrid, sr, sc, r, c);
      if (!path) {
        sound.playMismatch();
        updateSelectedCell([r, c]);
        setMismatchPair([
          [sr, sc],
          [r, c],
        ]);
        if (mismatchTimerRef.current) window.clearTimeout(mismatchTimerRef.current);
        mismatchTimerRef.current = window.setTimeout(() => setMismatchPair(null), 240);
        return;
      }

      updateSelectedCell(null);
      const nextCleared = new Set(cleared);
      nextCleared.add(`${sr},${sc}`);
      nextCleared.add(`${r},${c}`);
      optimisticClearedRef.current = nextCleared;
      setOptimisticCleared(nextCleared);

      setLocalPath(path);
      comboRef.current += 1;
      sound.playMatch(comboRef.current);
      if (pathTimerRef.current) window.clearTimeout(pathTimerRef.current);
      pathTimerRef.current = window.setTimeout(() => setLocalPath(null), 250);

      matchQueueRef.current = matchQueueRef.current.then(async () => {
        try {
          await onMatchPair(sr, sc, r, c);
        } catch {
          const rollback = new Set(optimisticClearedRef.current);
          rollback.delete(`${sr},${sc}`);
          rollback.delete(`${r},${c}`);
          optimisticClearedRef.current = rollback;
          setOptimisticCleared(rollback);
        }
      });
    },
    [onMatchPair, updateSelectedCell]
  );

  const handleBombClick = async () => {
    if (!isActivelyPlaying) return;
    updateSelectedCell(null);
    sound.playBomb();
    await onUseBomb();
  };

  const handleShuffleClick = async () => {
    if (!isActivelyPlaying) return;
    updateSelectedCell(null);
    optimisticClearedRef.current = new Set();
    setOptimisticCleared(new Set());
    sound.playShuffle();
    await onUseShuffle();
  };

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
    const shareUrl = buildTableShareUrl(table.id);
    try {
      await navigator.clipboard.writeText(shareUrl);
      onToast(`已复制 ${table.name} 邀请链接，发给好友即可直达本桌！`, 'success');
    } catch {
      onToast(`本桌链接：${shareUrl}`, 'info');
    }
  };

  const currentMap = useMemo(
    () => maps.find((m) => m.id === table.mapId) || maps[0] || null,
    [maps, table.mapId]
  );

  const readyCount = useMemo(
    () => table.seats.filter((s): s is SeatInfo => Boolean(s && s.ready)).length,
    [table.seats]
  );

  const mySeat = table.mySeatIndex >= 0 ? table.seats[table.mySeatIndex] : null;
  const isWaiting = table.status === 'waiting';
  const canChangeMap = isWaiting && table.myRole === 'player';

  const isRecentResult =
    table.lastResult !== null && Math.abs(nowTick - table.lastResult.finishedAt) < 15000;
  const showResultModal =
    isWaiting &&
    isRecentResult &&
    table.lastResult !== null &&
    dismissedResultUid !== table.lastResult.matchUid;

  const paddedTableNo = String(table.id).padStart(2, '0');
  const mapTheme = getLlkMapTheme(table.mapId);
  const revealProgress =
    !isWaiting && table.game && focusedPlayer
      ? Math.max(
          0,
          Math.min(1, 1 - focusedPlayer.remainingTiles / Math.max(2, table.game.totalTiles))
        )
      : 0;

  return (
    <div className="qq-room-window">
      <LlkRoomAmbientBackdrop mapId={table.mapId} />
      {/* ==================== 1. 经典 QQ 游戏房间一体化标题栏 ==================== */}
      <header className="qq-room-titlebar">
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
            <span className="qq-room-emblem">
              <Gamepad2 size={16} />
            </span>
            <h1 className="qq-room-heading">
              <span className="hide-xs">欢乐连连看 · </span>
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

        {/* 中部：当前地图胶囊（等待阶段可点击打开选图弹窗） */}
        <div className="qq-titlebar-center">
          {isWaiting ? (
            <button
              type="button"
              onClick={() => setShowMapModal(true)}
              className="qq-map-capsule is-clickable"
              title="点击浏览或更换 16 张内置特色地图"
            >
              <MapPin size={13} />
              <span className="qq-map-capsule-name">{table.mapName}</span>
              <span className="qq-map-capsule-meta hide-xs">
                {table.totalPairs}对 · {currentMap?.difficulty || table.mapDifficulty}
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
              <span className="qq-map-capsule-meta hide-xs">{table.totalPairs}对 · 激战中</span>
            </div>
          )}
        </div>

        {/* 右侧：房间快捷工具按钮组 */}
        <div className="qq-titlebar-right">
          <span
            className={`qq-net-dot ${wsConnected ? 'is-ws' : 'is-sync'}`}
            title={wsConnected ? 'WebSocket 实时长连接在线' : 'HTTP 实时同步在线'}
          >
            <Wifi size={13} />
            <span className="hide-xs">联机</span>
          </span>

          <button
            type="button"
            onClick={copyShareUrl}
            className="qq-win-btn"
            title={`复制本桌邀请直达链接 (?table=${table.id})`}
          >
            <Copy size={14} />
            <span className="hide-xs">邀请好友</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="qq-win-icon-btn"
            aria-label={muted ? '开启音效' : '关闭音效'}
            title={muted ? '当前已静音，点击开启音效' : '点击静音'}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>

          <button
            type="button"
            onClick={onOpenGuide}
            className="qq-win-icon-btn"
            aria-label="规则与等级说明"
            title="玩法规则与等级晋升表"
          >
            <HelpCircle size={16} />
          </button>
        </div>
      </header>

      {/* 满桌 / 激战中自动转观战的提示横幅 */}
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

      {/* ==================== 2. 经典左主舞台 + 右聊天侧栏双区布局 ==================== */}
      <div className="qq-room-body">
        {/* ---------- 左侧核心牌桌竞技舞台 ---------- */}
        <section className="qq-arena-zone" aria-label="连连看牌桌舞台">
          {/* 顶部一体式水晶倒计时槽（Waiting 与 Playing 保持同一空间骨架） */}
          <div className="qq-time-strip">
            {table.status === 'playing' && table.game ? (
              <>
                <CountdownBanner
                  deadlineAt={focusedPlayer?.deadlineAt || 0}
                  status={focusedPlayer?.status || 'eliminated'}
                  isSelf={focusedPlayer?.userId === me.userId}
                  playerName={focusedPlayer?.name || ''}
                  playWarningSound={isActivelyPlaying && focusedPlayer?.userId === me.userId}
                  serverClockOffset={serverClockOffset}
                />
                <div className="qq-hud-counters">
                  {focusedPlayer && focusedPlayer.combo >= 2 && (
                    <span className="qq-combo-pill">
                      <Flame size={13} />
                      <span>连击 ×{focusedPlayer.combo}</span>
                    </span>
                  )}
                  <span className="qq-remain-pill">
                    <span className="hide-xs">剩余 </span>
                    <strong>{focusedPlayer?.remainingTiles ?? 0}</strong>
                    <em>/{table.game.totalTiles}</em>
                  </span>
                </div>
              </>
            ) : (
              <div className="qq-time-standby">
                <div className="qq-time-label">
                  <Clock size={14} />
                  <span>TIME 60.0s</span>
                  <em className="hide-xs">· 每次消除重置 60 秒倒计时</em>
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

          {/* 中央深蓝水晶棋盘框（Waiting 展示真实地形预览+准备控制台；Playing 展示实时对战棋盘） */}
          <div className={`qq-board-shell ${isWaiting ? 'is-waiting' : 'is-playing'}`}>
            {/* 观战或已出局玩家的视角切换条 */}
            {!isWaiting && table.game && !isActivelyPlaying && (
              <div className="qq-camera-strip">
                <span className="qq-camera-hint">
                  <Eye size={13} />
                  <span>
                    {myGamePlayer?.status === 'eliminated' ? '您已出局 · 观战视角：' : '观战视角：'}
                  </span>
                </span>
                <div className="qq-camera-pills">
                  {allGamePlayers.map((gp) => (
                    <button
                      key={gp.userId}
                      type="button"
                      onClick={() => setSpectateTargetId(gp.userId)}
                      className={`qq-camera-pill ${
                        focusedPlayer?.userId === gp.userId ? 'is-active' : ''
                      }`}
                    >
                      <span>
                        {gp.seatIndex + 1}号 {gp.name}
                      </span>
                      <em>{gp.status === 'eliminated' ? '淘汰' : `${gp.remainingTiles}块`}</em>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 死局悬浮提醒 */}
            {!isWaiting && isActivelyPlaying && myGamePlayer?.deadlocked && (
              <div className="qq-deadlock-toast">
                <Sparkles size={15} />
                <span>当前盘面无路可连！请立即点击下方【乱序】或【炸弹】破局</span>
              </div>
            )}

            {/* 对局实时轻弹幕（不拦截任何棋盘点击） */}
            {!isWaiting && latestBarrageChat && (
              <div key={latestBarrageChat.id} className="qq-board-barrage" role="status">
                <MessageCircle size={13} />
                <strong>{latestBarrageChat.name}：</strong>
                <span>{latestBarrageChat.text}</span>
              </div>
            )}

            {isWaiting ? (
              <div
                className="qq-waiting-stage has-scenic-art"
                style={
                  {
                    '--llk-frame-primary': mapTheme.borderPrimary,
                    '--llk-frame-glow': mapTheme.glowColor,
                  } as React.CSSProperties
                }
              >
                <LlkBoardBackdrop mapId={table.mapId} revealProgress={0.45} />
                {/* 8x12 选定地图水晶地形底盘预览 */}
                <div className="qq-mask-board" aria-hidden="true">
                  {(currentMap?.mask || []).map((row, rIdx) =>
                    row.map((cell, cIdx) => (
                      <div
                        key={`${rIdx}-${cIdx}`}
                        className={`qq-mask-slot ${cell ? 'is-tile' : 'is-void'}`}
                      >
                        <span className="qq-mask-crystal" />
                      </div>
                    ))
                  )}
                </div>

                {/* 居中经典 QQ 连连看准备控制台 */}
                <div className="qq-ready-OverlayWrap">
                  <div className="qq-ready-dialog">
                    <div className="qq-ready-map-head">
                      <div className="qq-ready-map-info">
                        <span className="qq-ready-kicker">本局对战地图</span>
                        <div className="qq-ready-map-title">
                          <h2>{table.mapName}</h2>
                          <span className="llk-realm-pill">{mapTheme.realmName}</span>
                          <span className="qq-ready-stars">
                            {currentMap?.difficulty || table.mapDifficulty}
                          </span>
                          <span className="qq-ready-pairs">{table.totalPairs} 对方块</span>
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
                          <span>{canChangeMap ? `更换地图 (${maps.length})` : '预览全部地图'}</span>
                        </button>
                        {canChangeMap && (
                          <button
                            type="button"
                            onClick={handleRandomMap}
                            className="qq-console-btn"
                            title="从 16 张特色地图中随机抽取一张"
                          >
                            <Dices size={14} />
                            <span>随机</span>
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
                        <em>全员准备自动发牌（1人可练手，2~6人同台竞速）</em>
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
                          <span>席位已满 · 正在观战等待开局</span>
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
              </div>
            ) : (
              table.game &&
              displayGrid && (
                <GameBoard
                  grid={displayGrid}
                  rows={table.game.rows}
                  cols={table.game.cols}
                  mapId={table.game.mapId}
                  mapMask={currentMap?.mask}
                  revealProgress={revealProgress}
                  interactive={isActivelyPlaying && focusedPlayer?.userId === me.userId}
                  selectedCell={selectedCell}
                  mismatchPair={mismatchPair}
                  activePath={focusedPlayer?.userId === me.userId ? localPath : null}
                  lastEffect={focusedPlayer?.lastEffect || null}
                  onTileClick={handleTileClick}
                />
              )
            )}
          </div>

          {/* 棋盘正下方：经典水晶道具槽与快捷喊话腰带 */}
          <div className="qq-prop-belt">
            <div className="qq-prop-slots">
              <button
                type="button"
                disabled={isWaiting || !isActivelyPlaying || (myGamePlayer?.bombs || 0) <= 0}
                onClick={handleBombClick}
                className={`qq-prop-slot is-bomb ${isWaiting ? 'is-preview' : ''}`}
                title="自动炸除一对相同方块并重置 60 秒倒计时（快捷键 1 或 B）"
              >
                <span className="qq-prop-icon is-art-icon">
                  <BombPropArt size={28} />
                </span>
                <span className="qq-prop-meta">
                  <strong>
                    炸弹{' '}
                    <em>
                      {isWaiting ? '开局送×2' : `×${focusedPlayer?.bombs ?? 0}`}
                    </em>
                  </strong>
                  <small className="hide-xs">消除一对 [键1]</small>
                </span>
              </button>

              <button
                type="button"
                disabled={isWaiting || !isActivelyPlaying || (myGamePlayer?.shuffles || 0) <= 0}
                onClick={handleShuffleClick}
                className={`qq-prop-slot is-shuffle ${isWaiting ? 'is-preview' : ''}`}
                title="随机重排剩余全部方块（快捷键 2 或 R）"
              >
                <span className="qq-prop-icon is-art-icon">
                  <ShufflePropArt size={28} />
                </span>
                <span className="qq-prop-meta">
                  <strong>
                    乱序{' '}
                    <em>
                      {isWaiting ? '开局送×1' : `×${focusedPlayer?.shuffles ?? 0}`}
                    </em>
                  </strong>
                  <small className="hide-xs">重排棋盘 [键2]</small>
                </span>
              </button>
            </div>

            {/* 桌面端显示操作提示；手机对战时提供不离屏的一键快捷喊话胶囊 */}
            <div className="qq-belt-right">
              <span className="qq-belt-hint hide-xs">
                两折内连线即可消除 · 获胜赢取积分晋升头衔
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

          {/* 底部 6 人一体式经典席位舱（Waiting 入座准备 === Playing 实时 8x12 缩略盘面） */}
          <div className="qq-booths-grid" aria-label="本桌6人席位与实时战况">
            {Array.from({ length: table.maxSeats || 6 }).map((_, idx) => {
              const seat = table.seats[idx] || null;
              const gp = !isWaiting ? gamePlayerBySeat[idx] || null : null;
              const occupantId = gp?.userId || seat?.userId || null;
              const bubble = occupantId ? recentBubbleByUser[occupantId] : undefined;
              const isMe = occupantId === me.userId;

              // 对局阶段：展示参赛选手的实时 8x12 缩略棋盘与剩余块数
              if (!isWaiting) {
                if (gp) {
                  const rank = rankByUserId[gp.userId] || idx + 1;
                  const pRemSec =
                    gp.status === 'playing'
                      ? Math.max(0, (gp.deadlineAt - nowTick) / 1000)
                      : 0;
                  const isFocused = focusedPlayer?.userId === gp.userId;

                  return (
                    <div
                      key={idx}
                      onClick={() => !isActivelyPlaying && setSpectateTargetId(gp.userId)}
                      className={[
                        'qq-player-booth is-playing-booth',
                        isMe ? 'is-me' : '',
                        isFocused && !isActivelyPlaying ? 'is-camera-focus' : '',
                        gp.status === 'eliminated' ? 'is-eliminated' : '',
                        !isActivelyPlaying ? 'is-clickable' : '',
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
                        <span className={`qq-booth-rank rank-${rank}`}>#{rank}</span>
                      </div>

                      <div className="qq-booth-miniboard" aria-hidden="true">
                        {gp.miniGrid.map((row, rIdx) => (
                          <div key={rIdx} className="qq-mini-row">
                            {row.map((occupied, cIdx) => (
                              <span
                                key={cIdx}
                                className={`qq-mini-dot ${
                                  occupied ? 'is-on' : 'is-off'
                                }`}
                              />
                            ))}
                          </div>
                        ))}
                      </div>

                      <div className="qq-booth-foot">
                        <span
                          className={
                            gp.status === 'eliminated' ? 'qq-state-out' : 'qq-state-rem'
                          }
                        >
                          {gp.status === 'eliminated' ? '已淘汰' : `剩${gp.remainingTiles}块`}
                        </span>
                        <span
                          className={`qq-booth-timer ${
                            gp.status === 'playing' && pRemSec <= 10 ? 'is-urgent' : ''
                          }`}
                        >
                          {gp.status === 'playing' ? `${pRemSec.toFixed(0)}s` : '出局'}
                        </span>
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

              // 等待阶段：已入座玩家席位舱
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
                      <span className="qq-booth-lv">
                        <RankEmblem level={seat.level} />
                        <em>Lv.{seat.level}</em>
                      </span>
                    </div>

                    <div className="qq-booth-user">
                      <ChibiAvatar seed={seat.userId} seatIndex={idx} size={32} />
                      <div className="qq-booth-userinfo">
                        <strong className="qq-booth-username">{seat.name}</strong>
                        <span className="qq-booth-title">{seat.title}</span>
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

              // 等待阶段：空座位点击直接入座
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSitSeat(idx)}
                  className="qq-player-booth is-empty-seat"
                >
                  <div className="qq-booth-head">
                    <span className="qq-booth-seatno">{idx + 1}号</span>
                    <span className="qq-booth-vacant-lbl">空位</span>
                  </div>
                  <div className="qq-empty-seat-cta">
                    <UserPlus size={16} />
                    <span>点击入座</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* ---------- 右侧经典房间信息与互动聊天栏 ---------- */}
        <aside className="qq-sidebar-zone" aria-label="玩家档案与房间聊天">
          {/* 顶部个人战绩与观战席概览 */}
          <div className="qq-my-card">
            <div className="qq-my-card-row">
              <ChibiAvatar seed={me.userId} seatIndex={table.mySeatIndex >= 0 ? table.mySeatIndex : undefined} size={42} />
              <div className="qq-my-meta">
                <div className="qq-my-name-line">
                  <strong>{me.name}</strong>
                  {onEditNickname && (
                    <button
                      type="button"
                      onClick={onEditNickname}
                      className="qq-edit-nick-btn"
                      title="修改玩家昵称"
                      aria-label="修改昵称"
                    >
                      <Edit3 size={12} />
                    </button>
                  )}
                </div>
                <div className="qq-my-rank-line">
                  <span className="qq-my-lvl-pill" style={{ background: me.badgeColor }}>
                    <RankEmblem level={me.level} />
                    <span>
                      Lv.{me.level} {me.title}
                    </span>
                  </span>
                  <span className="qq-my-pts">{me.points} 分</span>
                </div>
              </div>
            </div>

            <div className="qq-my-xp-track" title={`升级进度 ${me.progressPct}%`}>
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

          {/* 一体化经典 QQ 房间聊天窗（融合简明系统播报 + 玩家气泡 + 快捷喊话） */}
          <UnifiedRoomChat
            meId={me.userId}
            table={table}
            onSendChat={onSendChat}
          />
        </aside>
      </div>

      {/* ==================== 3. 16 张特色地图选择弹窗 ==================== */}
      {showMapModal && (
        <MapPickerModal
          maps={maps}
          selectedMapId={table.mapId}
          canSelect={canChangeMap}
          onSelect={(mapId) => {
            onSelectMap(mapId);
            setShowMapModal(false);
          }}
          onRandom={() => {
            handleRandomMap();
            setShowMapModal(false);
          }}
          onClose={() => setShowMapModal(false)}
        />
      )}

      {/* ==================== 4. 对局结算与积分升级弹窗 ==================== */}
      {showResultModal && table.lastResult && (
        <ResultModal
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
 * 一体化经典 QQ 游戏房间聊天面板（无需繁琐 Tab 切换，系统简讯与玩家互动按时间流自然呈现）
 */
const UnifiedRoomChat: React.FC<{
  meId: string;
  table: TableDetailState;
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

    const recentLogs = (table.logs || []).slice(-8);
    for (const log of recentLogs) {
      items.push({
        type: 'log',
        key: `log-${log.id}`,
        ts: log.ts,
        kind: log.kind,
        text: log.text,
      });
    }

    for (const msg of table.chats || []) {
      items.push({
        type: 'chat',
        key: `chat-${msg.id}`,
        ts: msg.ts,
        msg,
      });
    }

    items.sort((a, b) => a.ts - b.ts);
    return items;
  }, [table.logs, table.chats]);

  // 严格仅滚动聊天框内部 scrollTop，绝不拉动外层页面视口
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
          <span>房间互动聊天</span>
        </div>
        <span className="qq-chat-count">{(table.chats || []).length} 条发言</span>
      </div>

      <div ref={chatBoxRef} className="qq-chat-stream">
        {feedItems.length === 0 ? (
          <p className="qq-chat-empty">
            欢迎来到 {table.name}！点击下方快捷语或输入文字与同桌好友互动吧。
          </p>
        ) : (
          feedItems.map((item) => {
            if (item.type === 'log') {
              return (
                <div key={item.key} className={`qq-sys-line kind-${item.kind}`}>
                  <span className="qq-sys-tag">系统</span>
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
        <label htmlFor="room-chat-input" className="sr-only">
          发送房间对话
        </label>
        <input
          id="room-chat-input"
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

/**
 * 16 张特色地图可视化选择弹窗（从房间主画面收纳进清爽弹窗，彻底告别满屏卡片堆叠）
 */
const MapPickerModal: React.FC<{
  maps: MapDef[];
  selectedMapId: string;
  canSelect: boolean;
  onSelect: (mapId: string) => void;
  onRandom: () => void;
  onClose: () => void;
}> = ({ maps, selectedMapId, canSelect, onSelect, onRandom, onClose }) => {
  const [filter, setFilter] = useState<'all' | 'easy' | 'medium' | 'hard'>('all');

  const filteredMaps = useMemo(
    () => maps.filter((m) => filter === 'all' || m.category === filter),
    [maps, filter]
  );

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="选择对战地图">
      <div className="qq-map-modal">
        <div className="qq-map-modal-head">
          <div>
            <h2>选择连连看对战地图（共 {maps.length} 张）</h2>
            <p>
              {canSelect
                ? '点击任意地图即可切换本桌地形，或使用随机抽图'
                : '观战模式下仅可浏览地图列表（入座后可自由切换）'}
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

        <div className="qq-map-modal-toolbar">
          <div className="qq-map-filters">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`qq-map-filter-btn ${filter === 'all' ? 'is-active' : ''}`}
            >
              全部 ({maps.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('easy')}
              className={`qq-map-filter-btn ${filter === 'easy' ? 'is-active' : ''}`}
            >
              入门 ★
            </button>
            <button
              type="button"
              onClick={() => setFilter('medium')}
              className={`qq-map-filter-btn ${filter === 'medium' ? 'is-active' : ''}`}
            >
              进阶 ★★
            </button>
            <button
              type="button"
              onClick={() => setFilter('hard')}
              className={`qq-map-filter-btn ${filter === 'hard' ? 'is-active' : ''}`}
            >
              高手 ★★★+
            </button>
          </div>

          {canSelect && (
            <button type="button" onClick={onRandom} className="btn-arcade btn-outline btn-sm-random">
              <Dices size={15} />
              <span>随机选图</span>
            </button>
          )}
        </div>

        <div className="qq-map-modal-grid">
          {filteredMaps.map((m) => {
            const isSelected = m.id === selectedMapId;
            return (
              <button
                key={m.id}
                type="button"
                disabled={!canSelect}
                onClick={() => canSelect && onSelect(m.id)}
                className={[
                  'qq-map-card',
                  'has-scenic-card',
                  isSelected ? 'is-selected' : '',
                  !canSelect ? 'is-readonly' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <LlkMapCardPreview mapId={m.id} mask={m.mask} />
                <div className="qq-map-card-info">
                  <div className="qq-map-card-top">
                    <strong>{m.name}</strong>
                    <span className="qq-map-card-diff">{m.difficulty}</span>
                  </div>
                  <span className="qq-map-card-pairs">
                    {m.totalPairs} 对方块 {isSelected ? '· 当前使用' : ''}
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

const ResultModal: React.FC<{
  meId: string;
  result: MatchResultSummary;
  canReadyAgain: boolean;
  onClose: () => void;
  onReadyAgain: () => void;
}> = ({ meId, result, canReadyAgain, onClose, onReadyAgain }) => {
  const myRow = result.standings.find((s) => s.userId === meId);
  const iWon = result.winnerUserId === meId;

  const reasonLabel =
    result.reason === 'cleared'
      ? '率先清空全部方块夺冠！'
      : result.reason === 'last_survivor'
      ? '对手均超时出局，绝境存活获胜！'
      : '连续60秒未消除一对方块，超时判负';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="对局结算">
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
              ? '恭喜获胜！大吉大利'
              : result.winnerName
              ? `本局冠军：${result.winnerName}`
              : '挑战失败 · 超时未消除'}
          </h2>
          <p>
            地图【{result.mapName}】 · 用时 {result.durationSec} 秒 · {reasonLabel}
          </p>
        </div>

        {myRow && myRow.leveledUp && (
          <div className="levelup-celebration">
            <Sparkles size={20} />
            <div>
              <strong>恭喜晋升新等级！</strong>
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
                <th>玩家</th>
                <th>结果</th>
                <th>消除/连击</th>
                <th>获胜积分</th>
                <th>当前等级</th>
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
                      ? '获胜'
                      : s.status === 'eliminated'
                      ? '60s超时淘汰'
                      : `剩${s.remainingTiles}块`}
                  </td>
                  <td>
                    {s.matchedPairs}对 / {s.maxCombo}连击
                  </td>
                  <td className={s.pointsEarned > 0 ? 'pts-gain' : ''}>
                    {s.pointsEarned > 0 ? `+${s.pointsEarned}` : '0'}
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

/**
 * 独立 100ms 倒计时进度槽（React.memo 隔离渲染，不触发主棋盘或席位重绘）
 */
const CountdownBanner: React.FC<{
  deadlineAt: number;
  status: 'playing' | 'won' | 'eliminated';
  isSelf: boolean;
  playerName: string;
  playWarningSound: boolean;
  serverClockOffset: number;
}> = React.memo(({ deadlineAt, status, isSelf, playerName, playWarningSound, serverClockOffset }) => {
  const [tickNow, setTickNow] = useState<number>(() => Date.now() + serverClockOffset);
  const lastWarnSecRef = useRef<number | null>(null);

  useEffect(() => {
    setTickNow(Date.now() + serverClockOffset);
    if (status !== 'playing') return;
    const t = window.setInterval(() => {
      setTickNow(Date.now() + serverClockOffset);
    }, 100);
    return () => window.clearInterval(t);
  }, [deadlineAt, status, serverClockOffset]);

  const remainingMs = status === 'playing' ? Math.max(0, deadlineAt - tickNow) : 0;
  const remainingSec = remainingMs / 1000;
  const countdownPct = Math.min(100, Math.max(0, (remainingMs / 60000) * 100));

  useEffect(() => {
    if (!playWarningSound || status !== 'playing') return;
    const ceilSec = Math.ceil(remainingSec);
    if (ceilSec >= 1 && ceilSec <= 10 && lastWarnSecRef.current !== ceilSec) {
      lastWarnSecRef.current = ceilSec;
      sound.playTickWarning();
    }
  }, [remainingSec, playWarningSound, status]);

  const urgencyClass =
    remainingSec <= 8 && status === 'playing'
      ? 'is-critical'
      : remainingSec <= 15 && status === 'playing'
      ? 'is-warning'
      : '';

  return (
    <div className={`qq-time-live ${urgencyClass}`}>
      <div className="qq-time-label">
        <Clock size={14} />
        <span className="hide-xs">{isSelf ? 'TIME' : playerName}</span>
        <span className="show-xs">{isSelf ? '限时' : playerName}</span>
      </div>
      <div className="qq-time-tube">
        <div className="qq-time-fill" style={{ width: `${countdownPct}%` }} />
      </div>
      <div className="qq-time-digits">
        {status === 'eliminated' ? '淘汰' : `${remainingSec.toFixed(1)}s`}
      </div>
    </div>
  );
});
