import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Bomb,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Dices,
  Eye,
  Flame,
  MapPin,
  MessageCircle,
  MessageSquare,
  Send,
  Shuffle,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import {
  ChatMessage,
  DEFAULT_QUICK_PHRASES,
  MapDef,
  MatchResultSummary,
  TableDetailState,
  UserProfile,
} from '../types';
import { findClientLinkPath } from '../clientPathfinder';
import { GameBoard } from './GameBoard';
import { sound } from '../sound';
import { buildTableShareUrl } from '../api';

interface RoomViewProps {
  me: UserProfile;
  table: TableDetailState;
  maps: MapDef[];
  serverClockOffset: number;
  entryNotice: string | null;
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

// 快捷对话从 types.ts 的 DEFAULT_QUICK_PHRASES 统一引入

export const RoomView: React.FC<RoomViewProps> = ({
  me,
  table,
  maps,
  serverClockOffset,
  entryNotice,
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
  const [mapFilter, setMapFilter] = useState<'all' | 'easy' | 'medium' | 'hard'>('all');
  const [mobileWaitTab, setMobileWaitTab] = useState<'chat' | 'maps'>('chat');
  const [mobileBattleTab, setMobileBattleTab] = useState<'chat' | 'rivals'>('chat');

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

  // 计算过去 5.5 秒内每位玩家的最新头顶气泡对话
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

  // 低频 1000ms 时钟仅用于聊天气泡过期与侧栏对手概览秒数，不触发高频棋盘重渲染
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTick(Date.now() + serverClockOffset);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [serverClockOffset]);

  // 进入新牌桌或状态切换（等待 <-> 开局）时自动回到页面顶部，确保手机首屏完整展示座位或棋盘
  useEffect(() => {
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

  // 选择主棋盘聚焦的玩家（自己在玩时锁定自己；观战或已淘汰时可自由切换任意在场玩家！）
  const allGamePlayers = useMemo(() => {
    if (!table.game) return [];
    return Object.values(table.game.players).sort((a, b) => a.seatIndex - b.seatIndex);
  }, [table.game]);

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
        // 点击了不同花色：零延迟同步切换选中目标
        updateSelectedCell([r, c]);
        sound.playSelect();
        return;
      }

      // 构建即时盘面快照（包含尚未重渲染的刚消除格）进行两折连通校验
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

      // 合法消除！同步更新 Ref 状态机（支持 5ms 级极速连续点击下一对！）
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

      // 按点击先后严格串行发送消除请求，避免高并发网络乱序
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

  const copyShareUrl = async () => {
    const shareUrl = buildTableShareUrl(table.id);
    try {
      await navigator.clipboard.writeText(shareUrl);
      onToast(`已复制 ${table.name} 邀请链接，发给好友即可直达本桌！`, 'success');
    } catch {
      onToast(`本桌链接：${shareUrl}`, 'info');
    }
  };

  const mySeat = table.mySeatIndex >= 0 ? table.seats[table.mySeatIndex] : null;
  const isRecentResult =
    table.lastResult !== null &&
    Math.abs(nowTick - table.lastResult.finishedAt) < 15000;
  const showResultModal =
    table.status === 'waiting' &&
    isRecentResult &&
    table.lastResult !== null &&
    dismissedResultUid !== table.lastResult.matchUid;

  return (
    <div className="room-container">
      {/* 满桌 / 对局中无法入座时的醒目观战提示条 */}
      {entryNotice && (
        <div className="room-notice-banner" role="alert">
          <div className="room-notice-left">
            <AlertTriangle size={18} />
            <span>{entryNotice}</span>
          </div>
          <button type="button" onClick={onDismissNotice} className="room-notice-close">
            知道了
          </button>
        </div>
      )}

      {/* 房间顶栏 */}
      <header className={`room-topbar ${table.status === 'playing' ? 'is-playing-compact' : ''}`}>
        <div className="room-topbar-left">
          <button type="button" onClick={onLeave} className="btn-arcade btn-secondary btn-leave-room">
            <ArrowLeft size={16} />
            <span className="hide-xs">返回大厅</span>
            <span className="show-xs">大厅</span>
          </button>
          <div className="room-title-block">
            <h2>{table.name}</h2>
            <span className="room-map-pill">
              <MapPin size={13} />
              {table.mapName}
              <span className="hide-xs"> ({table.totalPairs}对)</span>
            </span>
            {table.myRole === 'player' ? (
              <span className="role-pill role-player">
                <span className="hide-xs">参赛席 · </span>
                {table.mySeatIndex + 1}号位
              </span>
            ) : (
              <span className="role-pill role-spectator">
                <Eye size={13} />
                观战 ({table.spectators.length})
              </span>
            )}
          </div>
        </div>

        <button type="button" onClick={copyShareUrl} className="btn-arcade btn-outline btn-copy-table">
          <Copy size={15} />
          <span className="hide-xs">复制本桌链接 (?table={table.id})</span>
          <span className="show-xs">邀请</span>
        </button>
      </header>

      {/* ==================== 状态 A：等待准备阶段 ==================== */}
      {table.status === 'waiting' && (
        <div className="waiting-stage">
          <div className="waiting-main-col">
            {/* 4 个大座位卡 */}
            <div className="waiting-seats-grid">
              {table.seats.map((seat, idx) => {
                if (seat) {
                  const isMe = seat.userId === me.userId;
                  const activeBubble = recentBubbleByUser[seat.userId];
                  return (
                    <div
                      key={idx}
                      className={`seat-card is-occupied ${seat.ready ? 'is-ready' : ''} ${
                        isMe ? 'is-me' : ''
                      }`}
                    >
                      {activeBubble && (
                        <div key={activeBubble.id} className="seat-speech-bubble" role="status">
                          {activeBubble.text}
                        </div>
                      )}
                      <div className="seat-card-num">{idx + 1}号座位 {isMe && '· 我'}</div>
                      <div className="seat-card-body">
                        <div className="seat-avatar" style={{ background: seat.badgeColor }}>
                          {seat.name.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="seat-info">
                          <div className="seat-name">{seat.name}</div>
                          <div className="seat-rank">
                            <span
                              className="seat-lvl-tag"
                              style={{ background: seat.badgeColor }}
                            >
                              Lv.{seat.level} {seat.title}
                            </span>
                            <span className="seat-pts">{seat.points} 积分</span>
                          </div>
                        </div>
                      </div>
                      <div className={`seat-ready-flag ${seat.ready ? 'ready-yes' : 'ready-no'}`}>
                        {seat.ready ? (
                          <>
                            <CheckCircle2 size={15} />
                            <span>已准备</span>
                          </>
                        ) : (
                          <span>等待准备...</span>
                        )}
                      </div>
                    </div>
                  );
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onSitSeat(idx)}
                    className="seat-card is-empty"
                  >
                    <div className="seat-card-num">{idx + 1}号座位 · 空位</div>
                    <div className="seat-empty-center">
                      <UserPlus size={24} />
                      <span>点击坐下此座位</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 准备按钮与开局赠送道具栏 */}
            <div className="ready-control-bar">
              <div className="loadout-preview">
                <span className="loadout-title">开局自动赠送道具：</span>
                <span className="loadout-chip chip-bomb">
                  <Bomb size={15} /> 炸弹 ×2（消除一对+重置60s）
                </span>
                <span className="loadout-chip chip-shuffle">
                  <Shuffle size={15} /> 乱序 ×1（重排棋盘）
                </span>
              </div>

              {mySeat ? (
                <button
                  type="button"
                  onClick={() => {
                    sound.playReady();
                    onToggleReady();
                  }}
                  className={`btn-ready-giant ${mySeat.ready ? 'is-cancel' : 'is-go'}`}
                >
                  {mySeat.ready ? '已准备（点击取消）' : '准备！（全部准备立即开局）'}
                </button>
              ) : table.isFull ? (
                <div className="spectator-full-pill">
                  <Eye size={16} />
                  <span>
                    当前本桌 {table.maxSeats}/{table.maxSeats} 已满不可加入，您正在观战席等待开局直播
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onSitSeat(null)}
                  className="btn-ready-giant is-go"
                >
                  有空位！点击立即入座参战
                </button>
              )}
            </div>

            {/* 移动端等待阶段切换器：房间对话 vs 16张地图选择 */}
            <div className="mobile-section-tabs mobile-room-subtabs">
              <button
                type="button"
                onClick={() => setMobileWaitTab('chat')}
                className={`mobile-seg-btn ${mobileWaitTab === 'chat' ? 'is-active' : ''}`}
              >
                <MessageCircle size={15} />
                <span>房间对话 ({tableChats.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileWaitTab('maps')}
                className={`mobile-seg-btn ${mobileWaitTab === 'maps' ? 'is-active' : ''}`}
              >
                <MapPin size={15} />
                <span>切换地图 · {table.mapName}</span>
              </button>
            </div>

            {/* 16 张内置地图可视化选择器（支持难度筛选与随机抽图） */}
            <div className={`map-picker-panel ${mobileWaitTab !== 'maps' ? 'is-mobile-hidden' : ''}`}>
              <div className="map-picker-header">
                <div>
                  <h3>选择对战地图（共 {maps.length} 张特色地形）</h3>
                  <span>
                    {table.myRole === 'player'
                      ? '在座玩家可在开局前点击切换地图，或一键随机抽图'
                      : '观战模式下仅可预览当前选定地图'}
                  </span>
                </div>

                <div className="map-picker-controls">
                  <div className="hall-filter-group">
                    <button
                      type="button"
                      onClick={() => setMapFilter('all')}
                      className={`filter-pill ${mapFilter === 'all' ? 'is-active' : ''}`}
                    >
                      全部 ({maps.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapFilter('easy')}
                      className={`filter-pill ${mapFilter === 'easy' ? 'is-active' : ''}`}
                    >
                      入门 ★
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapFilter('medium')}
                      className={`filter-pill ${mapFilter === 'medium' ? 'is-active' : ''}`}
                    >
                      进阶 ★★
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapFilter('hard')}
                      className={`filter-pill ${mapFilter === 'hard' ? 'is-active' : ''}`}
                    >
                      高手 ★★★+
                    </button>
                  </div>

                  {table.myRole === 'player' && (
                    <button
                      type="button"
                      onClick={() => {
                        const candidates = maps.filter((m) => m.id !== table.mapId);
                        const pick =
                          candidates[Math.floor(Math.random() * candidates.length)] || maps[0];
                        if (pick) onSelectMap(pick.id);
                      }}
                      className="btn-arcade btn-outline btn-random-map"
                    >
                      <Dices size={15} />
                      <span>随机地图</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="map-cards-grid">
                {maps
                  .filter((m) => mapFilter === 'all' || m.category === mapFilter)
                  .map((m) => {
                  const selected = m.id === table.mapId;
                  const canSelect = table.myRole === 'player';
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!canSelect}
                      onClick={() => canSelect && onSelectMap(m.id)}
                      className={`map-option-card ${selected ? 'is-selected' : ''} ${
                        !canSelect ? 'is-disabled' : ''
                      }`}
                    >
                      <div className="map-mini-preview" aria-hidden="true">
                        {m.mask.map((row, rIdx) => (
                          <div key={rIdx} className="map-mini-row">
                            {row.map((cell, cIdx) => (
                              <span
                                key={cIdx}
                                className={`map-mini-dot ${cell ? 'is-on' : 'is-off'}`}
                              />
                            ))}
                          </div>
                        ))}
                      </div>
                      <div className="map-option-meta">
                        <div className="map-option-top">
                          <strong>{m.name}</strong>
                          <span className="map-diff">{m.difficulty}</span>
                        </div>
                        <span className="map-pairs">{m.totalPairs} 对方块</span>
                        <p className="map-desc">{m.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 右侧房间互动与观战席 */}
          <aside className={`room-side-col ${mobileWaitTab !== 'chat' ? 'is-mobile-hidden' : ''}`}>
            <SpectatorAndChatBox
              meId={me.userId}
              table={table}
              onSendChat={onSendChat}
            />
          </aside>
        </div>
      )}

      {/* ==================== 状态 B：实时联机激战 / 观战阶段 ==================== */}
      {table.status === 'playing' && table.game && (
        <div className="battle-stage">
          <div className="battle-main-col">
            {/* 观战者 / 已完赛玩家视角切换栏 */}
            {!isActivelyPlaying && (
              <div className="spectator-camera-bar">
                <div className="camera-label">
                  <Eye size={16} />
                  <span>
                    {myGamePlayer?.status === 'eliminated'
                      ? '您已超时出局 · 正在观战剩余对手：'
                      : '实时观战视角切换：'}
                  </span>
                </div>
                <div className="camera-tabs">
                  {allGamePlayers.map((gp) => (
                    <button
                      key={gp.userId}
                      type="button"
                      onClick={() => setSpectateTargetId(gp.userId)}
                      className={`camera-tab ${
                        focusedPlayer?.userId === gp.userId ? 'is-active' : ''
                      }`}
                    >
                      <span>
                        {gp.seatIndex + 1}号 {gp.name}
                      </span>
                      <em>
                        {gp.status === 'eliminated'
                          ? '已淘汰'
                          : `剩${gp.remainingTiles}块`}
                      </em>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 60秒生死消除倒计时条（独立子组件高频刷新，不触发棋盘重绘） */}
            <CountdownBanner
              deadlineAt={focusedPlayer?.deadlineAt || 0}
              status={focusedPlayer?.status || 'eliminated'}
              isSelf={focusedPlayer?.userId === me.userId}
              playerName={focusedPlayer?.name || ''}
              playWarningSound={isActivelyPlaying && focusedPlayer?.userId === me.userId}
              serverClockOffset={serverClockOffset}
            />

            {/* 道具栏 & 连击状态栏 */}
            <div className="props-hud-bar">
              <div className="props-left">
                <button
                  type="button"
                  disabled={!isActivelyPlaying || (myGamePlayer?.bombs || 0) <= 0}
                  onClick={handleBombClick}
                  className="prop-btn prop-bomb"
                  title="自动炸毁一对相同方块并重置60秒倒计时（快捷键 1 或 B）"
                >
                  <Bomb size={18} />
                  <div className="prop-btn-text">
                    <strong>炸弹 ×{focusedPlayer?.bombs ?? 0}</strong>
                    <span className="hide-xs">炸除一对 [键1]</span>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!isActivelyPlaying || (myGamePlayer?.shuffles || 0) <= 0}
                  onClick={handleShuffleClick}
                  className="prop-btn prop-shuffle"
                  title="随机打乱剩余所有方块位置（快捷键 2 或 R）"
                >
                  <Shuffle size={18} />
                  <div className="prop-btn-text">
                    <strong>乱序 ×{focusedPlayer?.shuffles ?? 0}</strong>
                    <span className="hide-xs">重排盘面 [键2]</span>
                  </div>
                </button>
              </div>

              <div className="props-right">
                {focusedPlayer && focusedPlayer.combo >= 2 && (
                  <div className="combo-badge">
                    <Flame size={15} />
                    <span>×{focusedPlayer.combo}</span>
                  </div>
                )}
                <div className="remaining-pill">
                  <span className="hide-xs">剩余方块：</span>
                  <span className="show-xs">剩 </span>
                  <strong>{focusedPlayer?.remainingTiles ?? 0}</strong>/{table.game.totalTiles}
                </div>
              </div>
            </div>

            {/* 移动端同桌对手实时进度速览横条 */}
            {allGamePlayers.length > 1 && (
              <div className="mobile-rivals-ticker">
                {allGamePlayers
                  .slice()
                  .sort((a, b) => a.remainingTiles - b.remainingTiles)
                  .map((gp, idx) => (
                    <button
                      key={gp.userId}
                      type="button"
                      disabled={isActivelyPlaying}
                      onClick={() => !isActivelyPlaying && setSpectateTargetId(gp.userId)}
                      className={`ticker-pill ${gp.userId === me.userId ? 'is-me' : ''} ${
                        gp.status === 'eliminated' ? 'is-out' : ''
                      }`}
                    >
                      <span className="ticker-rank">#{idx + 1}</span>
                      <span className="ticker-name">{gp.name}</span>
                      <strong>
                        {gp.status === 'eliminated' ? '淘汰' : `${gp.remainingTiles}块`}
                      </strong>
                    </button>
                  ))}
              </div>
            )}

            {/* 死局智能提醒 */}
            {isActivelyPlaying && myGamePlayer?.deadlocked && (
              <div className="deadlock-alert">
                <Sparkles size={16} />
                <span>当前盘面已无路可连！请立即使用上方【乱序】或【炸弹】道具破局！</span>
              </div>
            )}

            {/* 对局中实时悬浮对话弹幕提示（不遮挡也不拦截棋盘点击） */}
            {latestBarrageChat && (
              <div key={latestBarrageChat.id} className="battle-chat-barrage" role="status">
                <MessageCircle size={15} />
                <strong>{latestBarrageChat.name}：</strong>
                <span>{latestBarrageChat.text}</span>
              </div>
            )}

            {/* 主连连看水晶棋盘 */}
            {displayGrid && (
              <GameBoard
                grid={displayGrid}
                rows={table.game.rows}
                cols={table.game.cols}
                interactive={isActivelyPlaying && focusedPlayer?.userId === me.userId}
                selectedCell={selectedCell}
                mismatchPair={mismatchPair}
                activePath={focusedPlayer?.userId === me.userId ? localPath : null}
                lastEffect={focusedPlayer?.lastEffect || null}
                onTileClick={handleTileClick}
              />
            )}
            {/* 移动端对战下方分栏：快捷对话 vs 同桌缩略盘面 */}
            <div className="mobile-section-tabs mobile-room-subtabs">
              <button
                type="button"
                onClick={() => setMobileBattleTab('chat')}
                className={`mobile-seg-btn ${mobileBattleTab === 'chat' ? 'is-active' : ''}`}
              >
                <MessageCircle size={15} />
                <span>快捷喊话 & 对话 ({tableChats.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileBattleTab('rivals')}
                className={`mobile-seg-btn ${mobileBattleTab === 'rivals' ? 'is-active' : ''}`}
              >
                <Crown size={15} />
                <span>对手盘面 ({allGamePlayers.length}人)</span>
              </button>
            </div>
          </div>

          {/* 右侧同桌实时竞速缩略盘面 + 战况播报 */}
          <aside className="room-side-col">
            <div className={`rivals-panel ${mobileBattleTab !== 'rivals' ? 'is-mobile-hidden' : ''}`}>
              <h3 className="side-panel-title">同桌实时战况 ({allGamePlayers.length}人)</h3>
              <div className="rivals-list">
                {allGamePlayers
                  .slice()
                  .sort((a, b) => a.remainingTiles - b.remainingTiles)
                  .map((gp, idx) => {
                    const pRemSec =
                      gp.status === 'playing'
                        ? Math.max(0, (gp.deadlineAt - nowTick) / 1000)
                        : 0;
                    const isMe = gp.userId === me.userId;
                    return (
                      <div
                        key={gp.userId}
                        onClick={() => !isActivelyPlaying && setSpectateTargetId(gp.userId)}
                        className={[
                          'rival-card',
                          isMe ? 'is-me' : '',
                          gp.status === 'eliminated' ? 'is-eliminated' : '',
                          !isActivelyPlaying ? 'is-clickable' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        <div className="rival-card-top">
                          <div className="rival-name-wrap">
                            <span className="rival-rank-badge">#{idx + 1}</span>
                            <span className="rival-name">
                              {gp.name} {isMe ? '(我)' : ''}
                            </span>
                            <span className="rival-lvl">Lv.{gp.level}</span>
                          </div>
                          <span
                            className={`rival-state ${
                              gp.status === 'eliminated' ? 'state-out' : 'state-alive'
                            }`}
                          >
                            {gp.status === 'eliminated'
                              ? '超时淘汰'
                              : `剩 ${gp.remainingTiles} 块`}
                          </span>
                        </div>

                        {recentBubbleByUser[gp.userId] && (
                          <div className="rival-speech-bubble">
                            “{recentBubbleByUser[gp.userId].text}”
                          </div>
                        )}

                        {/* 8 x 12 实时缩略棋盘点阵 */}
                        <div className="rival-miniboard" aria-hidden="true">
                          {gp.miniGrid.map((row, rIdx) => (
                            <div key={rIdx} className="rival-mini-row">
                              {row.map((occupied, cIdx) => (
                                <span
                                  key={cIdx}
                                  className={`rival-mini-cell ${
                                    occupied ? 'is-filled' : 'is-cleared'
                                  }`}
                                />
                              ))}
                            </div>
                          ))}
                        </div>

                        <div className="rival-card-foot">
                          <span>
                            道具：炸弹×{gp.bombs} / 乱序×{gp.shuffles}
                          </span>
                          <span className={pRemSec <= 10 && gp.status === 'playing' ? 'text-danger' : ''}>
                            {gp.status === 'playing' ? `限时 ${pRemSec.toFixed(0)}s` : gp.eliminatedReason}
                          </span>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            <div className={mobileBattleTab !== 'chat' ? 'is-mobile-hidden' : ''}>
              <SpectatorAndChatBox meId={me.userId} table={table} onSendChat={onSendChat} />
            </div>
          </aside>
        </div>
      )}

      {/* ==================== 结算与积分升级弹窗 ==================== */}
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

const SpectatorAndChatBox: React.FC<{
  meId: string;
  table: TableDetailState;
  onSendChat: (text: string) => void;
}> = ({ meId, table, onSendChat }) => {
  const [text, setText] = useState('');
  const [activeTab, setActiveTab] = useState<'chat' | 'logs'>('chat');
  const chatBoxRef = useRef<HTMLDivElement | null>(null);
  const chats = table.chats || [];

  useEffect(() => {
    if (chats.length > 0) {
      setActiveTab('chat');
    }
  }, [chats.length]);

  // 仅滚动聊天容器内部，绝不拉动外层页面导致手机棋盘滚出视口
  useEffect(() => {
    if (activeTab === 'chat' && chatBoxRef.current) {
      chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight;
    }
  }, [chats.length, activeTab]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    onSendChat(clean);
    setText('');
  };

  return (
    <div className="chat-panel">
      <div className="spectators-strip">
        <div className="spectators-strip-title">
          <Eye size={14} />
          <span>观战席 ({table.spectators.length})</span>
        </div>
        {table.spectators.length === 0 ? (
          <span className="spectators-none">暂无观战玩家</span>
        ) : (
          <div className="spectators-tags">
            {table.spectators.map((sp) => (
              <span key={sp.userId} className="spectator-tag">
                {sp.name} (Lv.{sp.level})
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="chat-tabs-header">
        <button
          type="button"
          onClick={() => setActiveTab('chat')}
          className={`chat-tab-btn ${activeTab === 'chat' ? 'is-active' : ''}`}
        >
          <MessageCircle size={14} />
          <span>房间对话 ({chats.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`chat-tab-btn ${activeTab === 'logs' ? 'is-active' : ''}`}
        >
          <MessageSquare size={14} />
          <span>战局播报 ({table.logs.length})</span>
        </button>
      </div>

      {activeTab === 'chat' ? (
        <div ref={chatBoxRef} className="chat-messages-box">
          {chats.length === 0 ? (
            <p className="chat-empty-hint">
              还没有人发言，点击下方快捷对话或输入文字互动吧！
            </p>
          ) : (
            chats.map((msg) => {
              const isMe = msg.userId === meId;
              return (
                <div key={msg.id} className={`chat-bubble-row ${isMe ? 'is-mine' : ''}`}>
                  <div className="chat-bubble-meta">
                    <span className="chat-mini-lvl" style={{ background: msg.badgeColor }}>
                      Lv.{msg.level}
                    </span>
                    <strong className="chat-sender-name">{msg.name}</strong>
                    {msg.role === 'spectator' ? (
                      <span className="chat-role-tag is-spec">观战</span>
                    ) : msg.seatIndex != null ? (
                      <span className="chat-role-tag">{msg.seatIndex + 1}号位</span>
                    ) : null}
                  </div>
                  <div className="chat-bubble-content">{msg.text}</div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="logs-scroll">
          {table.logs.length === 0 ? (
            <p className="log-empty">欢迎来到 {table.name}，准备就绪即可开战！</p>
          ) : (
            table.logs
              .slice()
              .reverse()
              .map((log) => (
                <div key={log.id} className={`log-item log-${log.kind}`}>
                  {log.text}
                </div>
              ))
          )}
        </div>
      )}

      <div className="quick-phrases-box">
        <span className="quick-phrases-label">快捷发送：</span>
        <div className="quick-chat-chips">
          {DEFAULT_QUICK_PHRASES.map((phrase, idx) => (
            <button
              key={phrase}
              type="button"
              onClick={() => onSendChat(phrase)}
              className={`quick-chip ${idx < 3 ? 'is-highlight' : ''}`}
            >
              {phrase}
            </button>
          ))}
        </div>
      </div>

      <form className="chat-input-row" onSubmit={submit}>
        <label htmlFor="room-chat-input" className="sr-only">
          发送房间对话
        </label>
        <input
          id="room-chat-input"
          type="text"
          maxLength={80}
          placeholder="输入对话内容，按回车发送..."
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn-arcade btn-chat-send">
          <Send size={14} />
          <span>发送</span>
        </button>
      </form>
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
        <div className={`result-banner ${iWon ? 'is-victory' : result.winnerUserId ? 'is-finish' : 'is-fail'}`}>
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

        {/* 升级庆典提示 */}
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

const CountdownBanner: React.FC<{
  deadlineAt: number;
  status: 'playing' | 'won' | 'eliminated';
  isSelf: boolean;
  playerName: string;
  playWarningSound: boolean;
  serverClockOffset: number;
}> = React.memo(
  ({ deadlineAt, status, isSelf, playerName, playWarningSound, serverClockOffset }) => {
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

    return (
      <div
        className={[
          'countdown-banner',
          remainingSec <= 8 && status === 'playing'
            ? 'is-critical'
            : remainingSec <= 15 && status === 'playing'
            ? 'is-warning'
            : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="countdown-top-row">
          <div className="countdown-label">
            <Clock size={17} />
            <span className="hide-xs">
              {isSelf ? '我的消除倒计时' : `${playerName} 的消除倒计时`}
              （60s内未消除一对即失败，每次消除自动重置）
            </span>
            <span className="show-xs">
              {isSelf ? '消除限时' : `${playerName}限时`}（消除即重置60s）
            </span>
          </div>
          <div className="countdown-digits">
            {status === 'eliminated' ? '已超时淘汰' : `${remainingSec.toFixed(1)}s`}
          </div>
        </div>
        <div className="countdown-bar-bg">
          <div className="countdown-bar-fill" style={{ width: `${countdownPct}%` }} />
        </div>
      </div>
    );
  }
);
