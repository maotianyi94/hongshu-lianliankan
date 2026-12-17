import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dices,
  Edit3,
  Gamepad2,
  HelpCircle,
  RefreshCw,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import {
  apiGet,
  apiPost,
  buildWsUrl,
  getSavedNickname,
  saveNicknameLocally,
  sendLeaveBeacon,
} from './api';
import {
  GameKind,
  LeaderboardEntry,
  LobbyState,
  QqtDirection,
  QqtLobbyState,
  QqtTableDetailState,
  TableDetailState,
  UserProfile,
} from './types';
import { LobbyView } from './components/LobbyView';
import { RoomView } from './components/RoomView';
import { QqtRoomView } from './components/QqtRoomView';
import { sound } from './sound';

const RaceRoom = React.lazy(() => import('./race/RaceRoom'));
const raceUrl = () => location.hash === '#rush';

const FUN_NICKNAMES = [
  '快乐小红薯',
  '糖泡小霸王',
  '闪电连击王',
  '摸鱼小天才',
  '包子铺掌柜',
  '紫禁清盘手',
  '暴走炸弹人',
  '冰晶飞毛腿',
  '好运锦鲤薯',
  '手速天花板',
];

function pickRandomNickname(): string {
  const base = FUN_NICKNAMES[Math.floor(Math.random() * FUN_NICKNAMES.length)];
  const num = Math.floor(10 + Math.random() * 89);
  return `${base}${num}`;
}

interface BootstrapResponse {
  ok: boolean;
  me: UserProfile;
  lobby: LobbyState;
  qqtLobby: QqtLobbyState;
  leaderboard: LeaderboardEntry[];
  table: TableDetailState | null;
  qqtTable: QqtTableDetailState | null;
}

interface SyncResponse {
  ok: boolean;
  serverTime: number;
  me: UserProfile;
  lobby: LobbyState;
  qqtLobby: QqtLobbyState;
  table: TableDetailState | null;
  qqtTable: QqtTableDetailState | null;
}

interface SitResponse<T> {
  ok: boolean;
  joinedAs: 'player' | 'spectator';
  blockedReason?: 'full' | 'playing';
  seatIndex?: number;
  notice?: string | null;
  table: T;
  error?: string;
}

interface ToastItem {
  id: number;
  msg: string;
  type: 'info' | 'warn' | 'success';
}

function updateUrlGameAndTable(game: GameKind, tableId: number | null, pushHistory = false) {
  const url = new URL(window.location.href);
  if (game === 'qqt') {
    url.searchParams.set('game', 'qqt');
  } else {
    url.searchParams.delete('game');
  }
  if (tableId != null) {
    url.searchParams.set('table', String(tableId));
  } else {
    url.searchParams.delete('table');
  }
  const nextHref = `${url.pathname}${url.search}${url.hash}`;
  const stateObj = { scene: tableId != null ? 'room' : 'lobby', game, tableId };
  if (pushHistory) {
    window.history.pushState(stateObj, '', nextHref);
  } else {
    window.history.replaceState(stateObj, '', nextHref);
  }
}

function stripUserFromLlkLobby(prev: LobbyState | null, userId?: string): LobbyState | null {
  if (!prev || !userId) return prev;
  return {
    ...prev,
    tables: prev.tables.map((t) => {
      const hadMe = t.seats.some((s) => s && s.userId === userId);
      if (!hadMe) return t;
      const nextSeats = t.seats.map((s) => (s && s.userId === userId ? null : s));
      const seatedCount = nextSeats.filter(Boolean).length;
      return {
        ...t,
        seats: nextSeats,
        seatedCount,
        isFull: seatedCount >= t.maxSeats,
      };
    }),
  };
}

function stripUserFromQqtLobby(prev: QqtLobbyState | null, userId?: string): QqtLobbyState | null {
  if (!prev || !userId) return prev;
  return {
    ...prev,
    tables: prev.tables.map((t) => {
      const hadMe = t.seats.some((s) => s && s.userId === userId);
      if (!hadMe) return t;
      let nextSeats = t.seats.map((s) => (s && s.userId === userId ? null : s));
      if (t.status === 'waiting' && !nextSeats.some((s) => s && !s.isBot)) {
        nextSeats = nextSeats.map((s) => (s?.isBot ? null : s));
      }
      const seatedCount = nextSeats.filter(Boolean).length;
      return {
        ...t,
        seats: nextSeats,
        seatedCount,
        isFull: seatedCount >= t.maxSeats,
      };
    }),
  };
}

export function App() {
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [racing, setRacing] = useState(raceUrl);
  useEffect(() => {
    const route = () => setRacing(raceUrl());
    window.addEventListener('hashchange', route);
    return () => window.removeEventListener('hashchange', route);
  }, []);
  const exitRace = () => {
    if (history.state?.scene === 'rush') history.back();
    else {
      history.replaceState(history.state, '', location.pathname + location.search);
      setRacing(false);
    }
  };

  const [activeGame, setActiveGame] = useState<GameKind>(() => {
    const p = new URLSearchParams(window.location.search);
    return p.get('game') === 'qqt' ? 'qqt' : 'llk';
  });
  const [me, setMe] = useState<UserProfile | null>(null);
  const [lobby, setLobby] = useState<LobbyState | null>(null);
  const [qqtLobby, setQqtLobby] = useState<QqtLobbyState | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [activeTable, setActiveTable] = useState<TableDetailState | null>(null);
  const [activeQqtTable, setActiveQqtTable] = useState<QqtTableDetailState | null>(null);
  const [entryNotice, setEntryNotice] = useState<string | null>(null);
  const [serverClockOffset, setServerClockOffset] = useState(0);
  const [wsConnected, setWsConnected] = useState(false);
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showNicknameModal, setShowNicknameModal] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');
  const [isFirstEntry, setIsFirstEntry] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const activeTableIdRef = useRef<number | null>(null);
  const activeQqtTableIdRef = useRef<number | null>(null);
  const meRef = useRef<UserProfile | null>(null);
  const leaveEpochRef = useRef(0);
  const wsRef = useRef<WebSocket | null>(null);
  const lastResultUidRef = useRef<string | null>(null);
  const pendingUrlTargetRef = useRef<{ game: GameKind; tableId: number } | null>(null);

  activeTableIdRef.current = activeTable ? activeTable.id : null;
  activeQqtTableIdRef.current = activeQqtTable ? activeQqtTable.id : null;
  meRef.current = me;

  const pushToast = useCallback(
    (msg: string, type: 'info' | 'warn' | 'success' = 'info') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, msg, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 2600);
    },
    []
  );

  const updateClockOffset = useCallback((serverTime?: number) => {
    if (serverTime && Number.isFinite(serverTime)) {
      setServerClockOffset(serverTime - Date.now());
    }
  }, []);

  const applyTableSnapshot = useCallback((incoming: TableDetailState) => {
    setActiveTable((prev) => {
      if (!prev || prev.id !== incoming.id) return incoming;
      if (incoming.version < prev.version) return prev;
      return incoming;
    });
  }, []);

  const applyQqtTableSnapshot = useCallback((incoming: QqtTableDetailState) => {
    setActiveQqtTable((prev) => {
      if (!prev || prev.id !== incoming.id) return incoming;
      if (incoming.version < prev.version) return prev;
      return incoming;
    });
  }, []);

  const refreshLeaderboard = useCallback(async () => {
    try {
      const res = await apiGet<{ ok: boolean; leaderboard: LeaderboardEntry[] }>('leaderboard');
      setLeaderboard(res.leaderboard);
    } catch {
      // ignore
    }
  }, []);

  const exitRoomImmediately = useCallback(
    (targetGame: GameKind, opts?: { fromPopState?: boolean }) => {
      leaveEpochRef.current += 1;
      const epoch = leaveEpochRef.current;
      activeTableIdRef.current = null;
      activeQqtTableIdRef.current = null;
      setActiveTable(null);
      setActiveQqtTable(null);
      setEntryNotice(null);

      const myUid = meRef.current?.userId;
      if (myUid) {
        setLobby((prev) => stripUserFromLlkLobby(prev, myUid));
        setQqtLobby((prev) => stripUserFromQqtLobby(prev, myUid));
      }

      if (!opts?.fromPopState) {
        updateUrlGameAndTable(targetGame, null, false);
      }

      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'leave_room' }));
        } catch {
          // ignore
        }
      }

      apiPost<{ ok: boolean; lobby?: LobbyState; qqtLobby?: QqtLobbyState }>(
        'leave-all',
        {},
        true
      )
        .then((res) => {
          if (leaveEpochRef.current !== epoch) return;
          if (res.lobby) {
            setLobby(res.lobby);
            updateClockOffset(res.lobby.serverTime);
          }
          if (res.qqtLobby) {
            setQqtLobby(res.qqtLobby);
            updateClockOffset(res.qqtLobby.serverTime);
          }
        })
        .catch(() => {
          sendLeaveBeacon();
        });

      refreshLeaderboard();
    },
    [refreshLeaderboard, updateClockOffset]
  );

  // 监听浏览器后退键 / 手机侧滑返回（popstate）与关闭页面 / 刷新卸载信标（pagehide / beforeunload）
  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const tableParam = params.get('table');
      if (!tableParam && (activeTableIdRef.current != null || activeQqtTableIdRef.current != null)) {
        const game: GameKind =
          activeQqtTableIdRef.current != null || params.get('game') === 'qqt' ? 'qqt' : 'llk';
        setActiveGame(game);
        exitRoomImmediately(game, { fromPopState: true });
      }
    };

    const onPageUnload = () => {
      if (activeTableIdRef.current != null || activeQqtTableIdRef.current != null) {
        sendLeaveBeacon();
      }
    };

    window.addEventListener('popstate', onPopState);
    window.addEventListener('pagehide', onPageUnload);
    window.addEventListener('beforeunload', onPageUnload);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('pagehide', onPageUnload);
      window.removeEventListener('beforeunload', onPageUnload);
    };
  }, [exitRoomImmediately]);

  const enterUrlTable = useCallback(
    async (game: GameKind, targetId: number) => {
      try {
        if (game === 'qqt') {
          const sitRes = await apiPost<SitResponse<QqtTableDetailState>>(
            `qqt/tables/${targetId}/sit`,
            {}
          );
          if (sitRes.ok) {
            setActiveGame('qqt');
            setActiveTable(null);
            setActiveQqtTable(sitRes.table);
            updateClockOffset(sitRes.table.serverTime);
            updateUrlGameAndTable('qqt', sitRes.table.id);
            if (sitRes.notice) {
              setEntryNotice(sitRes.notice);
              pushToast(sitRes.notice, 'warn');
            }
          }
        } else {
          const sitRes = await apiPost<SitResponse<TableDetailState>>(
            `tables/${targetId}/sit`,
            {}
          );
          if (sitRes.ok) {
            setActiveGame('llk');
            setActiveQqtTable(null);
            setActiveTable(sitRes.table);
            updateClockOffset(sitRes.table.serverTime);
            updateUrlGameAndTable('llk', sitRes.table.id);
            if (sitRes.notice) {
              setEntryNotice(sitRes.notice);
              pushToast(sitRes.notice, 'warn');
            }
          }
        }
      } catch (err) {
        pushToast(err instanceof Error ? err.message : '进入指定牌桌失败', 'warn');
      }
    },
    [pushToast, updateClockOffset]
  );

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const params = new URLSearchParams(window.location.search);
        const urlGame: GameKind = params.get('game') === 'qqt' ? 'qqt' : 'llk';
        const rawTableParam = params.get('table');
        const boot = await apiGet<BootstrapResponse>('bootstrap');
        if (cancelled) return;

        setMe(boot.me);
        setLobby(boot.lobby);
        setQqtLobby(boot.qqtLobby);
        setLeaderboard(boot.leaderboard);
        updateClockOffset(boot.lobby.serverTime);

        const hasSavedName = Boolean(getSavedNickname()) || Boolean(boot.me.hasCustomName);
        if (boot.me.hasCustomName && !getSavedNickname()) {
          saveNicknameLocally(boot.me.name);
        }

        const maxTables =
          urlGame === 'qqt' ? boot.qqtLobby.tables.length : boot.lobby.tables.length;
        let validUrlTable: number | null = null;
        if (rawTableParam) {
          const targetId = Number(rawTableParam);
          if (!Number.isInteger(targetId) || targetId < 1 || targetId > maxTables) {
            pushToast(`URL 指定的桌号 (${rawTableParam}) 不存在，已为您进入大厅`, 'warn');
            updateUrlGameAndTable(urlGame, null);
          } else {
            validUrlTable = targetId;
          }
        }

        if (!hasSavedName) {
          setIsFirstEntry(true);
          setNicknameDraft(pickRandomNickname());
          setShowNicknameModal(true);
          if (validUrlTable != null) {
            pendingUrlTargetRef.current = { game: urlGame, tableId: validUrlTable };
          }
        } else if (validUrlTable != null) {
          await enterUrlTable(urlGame, validUrlTable);
        } else if (boot.qqtTable) {
          setActiveGame('qqt');
          setActiveQqtTable(boot.qqtTable);
          updateClockOffset(boot.qqtTable.serverTime);
          updateUrlGameAndTable('qqt', boot.qqtTable.id);
        } else if (boot.table) {
          setActiveGame('llk');
          setActiveTable(boot.table);
          updateClockOffset(boot.table.serverTime);
          updateUrlGameAndTable('llk', boot.table.id);
        }
      } catch (err) {
        if (cancelled) return;
        setAuthError(err instanceof Error ? err.message : '加载游戏大厅失败');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, [enterUrlTable, pushToast, updateClockOffset]);

  // WebSocket 实时通道（同时推送连连看与红薯堂 20Hz 状态帧）
  useEffect(() => {
    if (loading || authError) return;
    let disposed = false;
    let reconnectTimer: number | null = null;
    let failCount = 0;

    function connect() {
      if (disposed) return;
      try {
        const ws = new WebSocket(buildWsUrl());
        wsRef.current = ws;

        ws.onopen = () => {
          failCount = 0;
          setWsConnected(true);
          if (activeQqtTableIdRef.current != null) {
            ws.send(
              JSON.stringify({
                type: 'watch_table',
                game: 'qqt',
                tableId: activeQqtTableIdRef.current,
              })
            );
          } else if (activeTableIdRef.current != null) {
            ws.send(
              JSON.stringify({
                type: 'watch_table',
                game: 'llk',
                tableId: activeTableIdRef.current,
              })
            );
          }
        };

        ws.onmessage = (ev) => {
          try {
            const pkt = JSON.parse(String(ev.data));
            if (pkt.serverTime) updateClockOffset(pkt.serverTime);
            if (pkt.me) setMe(pkt.me);
            if (pkt.lobby) {
              setLobby(pkt.lobby);
              updateClockOffset(pkt.lobby.serverTime);
            }
            if (pkt.qqtLobby) {
              setQqtLobby(pkt.qqtLobby);
              updateClockOffset(pkt.qqtLobby.serverTime);
            }
            if (pkt.type === 'table_snapshot' && pkt.table) {
              if (activeTableIdRef.current === pkt.table.id) {
                applyTableSnapshot(pkt.table);
                updateClockOffset(pkt.table.serverTime);
              }
            } else if (pkt.type === 'qqt_table_snapshot' && pkt.table) {
              if (activeQqtTableIdRef.current === pkt.table.id) {
                applyQqtTableSnapshot(pkt.table);
                updateClockOffset(pkt.table.serverTime);
              }
            }
          } catch {
            // ignore
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          wsRef.current = null;
          failCount += 1;
          if (!disposed && failCount <= 6) {
            const delay = Math.min(10000, 1500 * failCount);
            reconnectTimer = window.setTimeout(connect, delay);
          }
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        setWsConnected(false);
      }
    }

    connect();
    const pingTimer = window.setInterval(() => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'ping' }));
        } catch {
          // ignore
        }
      }
    }, 8000);

    return () => {
      disposed = true;
      window.clearInterval(pingTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, [loading, authError, applyTableSnapshot, applyQqtTableSnapshot, updateClockOffset]);

  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      if (activeQqtTable) {
        ws.send(
          JSON.stringify({
            type: 'watch_table',
            game: 'qqt',
            tableId: activeQqtTable.id,
          })
        );
      } else {
        ws.send(
          JSON.stringify({
            type: 'watch_table',
            game: 'llk',
            tableId: activeTable ? activeTable.id : null,
          })
        );
      }
    }
  }, [activeTable?.id, activeQqtTable?.id]);

  // HTTP 状态同步双保险（无 WS 时红薯堂对局 140ms 极速同步，连连看 380ms 同步）
  useEffect(() => {
    if (loading || authError) return;

    const intervalMs = wsConnected
      ? 3200
      : activeQqtTable?.status === 'playing'
      ? 140
      : activeTable?.status === 'playing'
      ? 380
      : activeTable || activeQqtTable
      ? 900
      : 2000;

    let inFlight = false;
    const timer = window.setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      const reqEpoch = leaveEpochRef.current;
      try {
        const qId = activeQqtTableIdRef.current;
        const lId = activeTableIdRef.current;
        const query =
          qId != null
            ? `sync?game=qqt&tableId=${qId}`
            : lId != null
            ? `sync?game=llk&tableId=${lId}`
            : 'sync?scene=lobby';
        const res = await apiGet<SyncResponse>(query);
        if (reqEpoch !== leaveEpochRef.current) return;
        updateClockOffset(res.serverTime);
        setMe(res.me);
        setLobby(res.lobby);
        if (res.qqtLobby) setQqtLobby(res.qqtLobby);
        if (qId != null && res.qqtTable && activeQqtTableIdRef.current === res.qqtTable.id) {
          applyQqtTableSnapshot(res.qqtTable);
        }
        if (lId != null && res.table && activeTableIdRef.current === res.table.id) {
          applyTableSnapshot(res.table);
        }
      } catch {
        // ignore
      } finally {
        inFlight = false;
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [
    loading,
    authError,
    wsConnected,
    activeTable?.id,
    activeTable?.status,
    activeQqtTable?.id,
    activeQqtTable?.status,
    applyTableSnapshot,
    applyQqtTableSnapshot,
    updateClockOffset,
  ]);

  // 单局结算后立即同步积分与风云榜
  const latestFinishedUid =
    activeQqtTable?.lastResult?.matchUid || activeTable?.lastResult?.matchUid || null;
  useEffect(() => {
    if (latestFinishedUid && latestFinishedUid !== lastResultUidRef.current) {
      lastResultUidRef.current = latestFinishedUid;
      apiGet<SyncResponse>('sync')
        .then((res) => {
          setMe(res.me);
          setLobby(res.lobby);
          if (res.qqtLobby) setQqtLobby(res.qqtLobby);
        })
        .catch(() => {});
      refreshLeaderboard();
    }
  }, [latestFinishedUid, refreshLeaderboard]);

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nicknameDraft.trim().slice(0, 18);
    if (!clean) {
      pushToast('请输入 1~18 个字符的玩家昵称', 'warn');
      return;
    }
    setBusy(true);
    try {
      saveNicknameLocally(clean);
      const res = await apiPost<{ ok: boolean; me: UserProfile }>('auth/nickname', {
        nickname: clean,
      });
      setMe(res.me);
      setShowNicknameModal(false);
      setIsFirstEntry(false);
      pushToast(`欢迎你，${res.me.name}！`, 'success');
      refreshLeaderboard();

      if (pendingUrlTargetRef.current != null) {
        const target = pendingUrlTargetRef.current;
        pendingUrlTargetRef.current = null;
        await enterUrlTable(target.game, target.tableId);
      } else {
        const syncRes = await apiGet<SyncResponse>('sync');
        setLobby(syncRes.lobby);
        if (syncRes.qqtLobby) setQqtLobby(syncRes.qqtLobby);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '设置昵称失败', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectGameChannel = (game: GameKind) => {
    setActiveGame(game);
    updateUrlGameAndTable(game, null);
  };

  /* ==================== 通用大厅入座 / 观战 / 快进（根据 activeGame 路由） ==================== */
  const handleHallSitSeat = async (tableId: number, seatIndex: number | null) => {
    setBusy(true);
    try {
      leaveEpochRef.current += 1;
      const pushHist = activeTableIdRef.current == null && activeQqtTableIdRef.current == null;
      const body = seatIndex != null ? { seatIndex } : {};
      if (activeGame === 'qqt') {
        const res = await apiPost<SitResponse<QqtTableDetailState>>(
          `qqt/tables/${tableId}/sit`,
          body
        );
        setActiveTable(null);
        setActiveQqtTable(res.table);
        updateClockOffset(res.table.serverTime);
        updateUrlGameAndTable('qqt', res.table.id, pushHist);
        setEntryNotice(res.notice || null);
        if (res.notice) pushToast(res.notice, 'warn');
      } else {
        const res = await apiPost<SitResponse<TableDetailState>>(`tables/${tableId}/sit`, body);
        setActiveQqtTable(null);
        setActiveTable(res.table);
        updateClockOffset(res.table.serverTime);
        updateUrlGameAndTable('llk', res.table.id, pushHist);
        setEntryNotice(res.notice || null);
        if (res.notice) pushToast(res.notice, 'warn');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '入座失败', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const handleHallSpectate = async (tableId: number) => {
    setBusy(true);
    try {
      leaveEpochRef.current += 1;
      const pushHist = activeTableIdRef.current == null && activeQqtTableIdRef.current == null;
      if (activeGame === 'qqt') {
        const res = await apiPost<{ ok: boolean; table: QqtTableDetailState }>(
          `qqt/tables/${tableId}/spectate`,
          {}
        );
        setActiveTable(null);
        setActiveQqtTable(res.table);
        updateClockOffset(res.table.serverTime);
        updateUrlGameAndTable('qqt', res.table.id, pushHist);
        setEntryNotice(null);
        pushToast(`已进入红薯堂 ${res.table.name} 观战席`, 'info');
      } else {
        const res = await apiPost<{ ok: boolean; table: TableDetailState }>(
          `tables/${tableId}/spectate`,
          {}
        );
        setActiveQqtTable(null);
        setActiveTable(res.table);
        updateClockOffset(res.table.serverTime);
        updateUrlGameAndTable('llk', res.table.id, pushHist);
        setEntryNotice(null);
        pushToast(`已进入连连看 ${res.table.name} 观战席`, 'info');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '进入观战失败', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const handleHallQuickJoin = async () => {
    setBusy(true);
    try {
      leaveEpochRef.current += 1;
      const pushHist = activeTableIdRef.current == null && activeQqtTableIdRef.current == null;
      if (activeGame === 'qqt') {
        const res = await apiPost<SitResponse<QqtTableDetailState>>('qqt/tables/quick-join', {});
        setActiveTable(null);
        setActiveQqtTable(res.table);
        updateClockOffset(res.table.serverTime);
        updateUrlGameAndTable('qqt', res.table.id, pushHist);
        setEntryNotice(res.notice || null);
        if (res.notice) pushToast(res.notice, 'warn');
      } else {
        const res = await apiPost<SitResponse<TableDetailState>>('tables/quick-join', {});
        setActiveQqtTable(null);
        setActiveTable(res.table);
        updateClockOffset(res.table.serverTime);
        updateUrlGameAndTable('llk', res.table.id, pushHist);
        setEntryNotice(res.notice || null);
        if (res.notice) pushToast(res.notice, 'warn');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '快速入座失败', 'warn');
    } finally {
      setBusy(false);
    }
  };

  /* ==================== 连连看房间操作 ==================== */
  const handleLeaveRoom = () => {
    if (!activeTable && activeTableIdRef.current == null) return;
    exitRoomImmediately('llk');
  };

  const handleToggleReady = async (explicitReady?: boolean) => {
    if (!activeTable) return;
    try {
      const body = typeof explicitReady === 'boolean' ? { ready: explicitReady } : {};
      const res = await apiPost<{ ok: boolean; table: TableDetailState }>(
        `tables/${activeTable.id}/ready`,
        body
      );
      setActiveTable(res.table);
      updateClockOffset(res.table.serverTime);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '准备状态切换失败', 'warn');
    }
  };

  const handleSelectMap = async (mapId: string) => {
    if (!activeTable) return;
    try {
      const res = await apiPost<{ ok: boolean; table: TableDetailState }>(
        `tables/${activeTable.id}/map`,
        { mapId }
      );
      setActiveTable(res.table);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '切换地图失败', 'warn');
    }
  };

  const handleMatchPair = useCallback(
    async (r1: number, c1: number, r2: number, c2: number) => {
      const tId = activeTableIdRef.current;
      if (tId == null) return;
      const res = await apiPost<{ ok: boolean; table: TableDetailState }>(
        `tables/${tId}/match`,
        { r1, c1, r2, c2 }
      );
      applyTableSnapshot(res.table);
      updateClockOffset(res.table.serverTime);
    },
    [applyTableSnapshot, updateClockOffset]
  );

  const handleUseBomb = async () => {
    if (!activeTable) return;
    try {
      const res = await apiPost<{ ok: boolean; table: TableDetailState }>(
        `tables/${activeTable.id}/bomb`,
        {}
      );
      setActiveTable(res.table);
      updateClockOffset(res.table.serverTime);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '炸弹使用失败', 'warn');
    }
  };

  const handleUseShuffle = async () => {
    if (!activeTable) return;
    try {
      const res = await apiPost<{ ok: boolean; table: TableDetailState }>(
        `tables/${activeTable.id}/shuffle`,
        {}
      );
      setActiveTable(res.table);
      updateClockOffset(res.table.serverTime);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '乱序使用失败', 'warn');
    }
  };

  const handleSendChat = async (text: string) => {
    if (!activeTable) return;
    try {
      const res = await apiPost<{ ok: boolean; table?: TableDetailState }>(
        `tables/${activeTable.id}/chat`,
        { text }
      );
      if (res.table) {
        setActiveTable(res.table);
        updateClockOffset(res.table.serverTime);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '发送对话失败', 'warn');
    }
  };

  /* ==================== 红薯堂房间操作 ==================== */
  const handleLeaveQqtRoom = () => {
    if (!activeQqtTable && activeQqtTableIdRef.current == null) return;
    exitRoomImmediately('qqt');
  };

  const handleQqtSitSeat = async (seatIdx: number | null) => {
    if (!activeQqtTable) return;
    try {
      const body = seatIdx != null ? { seatIndex: seatIdx } : {};
      const res = await apiPost<SitResponse<QqtTableDetailState>>(
        `qqt/tables/${activeQqtTable.id}/sit`,
        body
      );
      setActiveQqtTable(res.table);
      updateClockOffset(res.table.serverTime);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '入座失败', 'warn');
    }
  };

  const handleQqtToggleReady = async (explicitReady?: boolean) => {
    if (!activeQqtTable) return;
    try {
      const body = typeof explicitReady === 'boolean' ? { ready: explicitReady } : {};
      const res = await apiPost<{ ok: boolean; table: QqtTableDetailState }>(
        `qqt/tables/${activeQqtTable.id}/ready`,
        body
      );
      setActiveQqtTable(res.table);
      updateClockOffset(res.table.serverTime);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '准备切换失败', 'warn');
    }
  };

  const handleQqtSelectMap = async (mapId: string) => {
    if (!activeQqtTable) return;
    try {
      const res = await apiPost<{ ok: boolean; table: QqtTableDetailState }>(
        `qqt/tables/${activeQqtTable.id}/map`,
        { mapId }
      );
      setActiveQqtTable(res.table);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '切换地图失败', 'warn');
    }
  };

  const handleQqtAddBot = async (seatIdx: number | null) => {
    if (!activeQqtTable) return;
    try {
      const body = seatIdx != null ? { seatIndex: seatIdx } : {};
      const res = await apiPost<{ ok: boolean; table: QqtTableDetailState }>(
        `qqt/tables/${activeQqtTable.id}/bot/add`,
        body
      );
      setActiveQqtTable(res.table);
      pushToast('已添加智能 AI 糖泡陪练', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '添加AI失败', 'warn');
    }
  };

  const handleQqtRemoveBot = async (seatIdx: number) => {
    if (!activeQqtTable) return;
    try {
      const res = await apiPost<{ ok: boolean; table: QqtTableDetailState }>(
        `qqt/tables/${activeQqtTable.id}/bot/remove`,
        { seatIndex: seatIdx }
      );
      setActiveQqtTable(res.table);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '移除AI失败', 'warn');
    }
  };

  const handleQqtSendInput = useCallback(
    (
      payload: {
        dir?: QqtDirection | null;
        x?: number;
        y?: number;
        placeBomb?: boolean;
        useNeedle?: boolean;
      },
      preferWs = true
    ) => {
      const tId = activeQqtTableIdRef.current;
      if (tId == null) return;
      const ws = wsRef.current;
      if (preferWs && ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'qqt_input', tableId: tId, ...payload }));
        return;
      }
      apiPost<{ ok: boolean; table?: QqtTableDetailState }>(
        `qqt/tables/${tId}/input`,
        payload as Record<string, unknown>
      )
        .then((res) => {
          if (res.table) {
            applyQqtTableSnapshot(res.table);
            updateClockOffset(res.table.serverTime);
          }
        })
        .catch(() => {});
    },
    [applyQqtTableSnapshot, updateClockOffset]
  );

  const handleQqtSendChat = async (text: string) => {
    if (!activeQqtTable) return;
    try {
      const res = await apiPost<{ ok: boolean; table?: QqtTableDetailState }>(
        `qqt/tables/${activeQqtTable.id}/chat`,
        { text }
      );
      if (res.table) {
        setActiveQqtTable(res.table);
        updateClockOffset(res.table.serverTime);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '发送对话失败', 'warn');
    }
  };

  const handleSendLobbyChat = async (text: string) => {
    try {
      const res = await apiPost<{ ok: boolean; lobby?: LobbyState }>('lobby/chat', { text });
      sound.playChat();
      if (res.lobby) {
        setLobby(res.lobby);
        updateClockOffset(res.lobby.serverTime);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '发送大厅消息失败', 'warn');
    }
  };

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    sound.setMuted(next);
  };

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-card">
          <RefreshCw size={28} className="spin-icon" />
          <h2>正在进入 红薯游戏大厅...</h2>
          <p>正在加载红薯游戏大厅</p>
        </div>
      </div>
    );
  }

  if (authError || !me || !lobby || !qqtLobby) {
    return (
      <div className="loading-screen">
        <div className="loading-card is-error">
          <h2>无法连接游戏大厅</h2>
          <p>{authError || '大厅数据初始化异常'}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-arcade btn-primary"
          >
            重新加载
          </button>
        </div>
      </div>
    );
  }

  const inRace = racing && !isFirstEntry && !activeTable && !activeQqtTable;
  const inAnyRoom = Boolean(activeTable || activeQqtTable || inRace);

  return (
    <div className={`app-shell ${inAnyRoom ? 'is-room-mode' : ''}`}>
      {!inAnyRoom && (
        <header className="qq-navbar">
          <div className="qq-brand">
            <div className="qq-logo-box">
              <Gamepad2 size={22} />
            </div>
            <div className="qq-brand-text">
              <h1>
                <span className="hide-xs">红薯游戏大厅</span>
                <span className="show-xs">红薯大厅</span>
              </h1>
              <span className="qq-brand-sub">欢乐连连看 · 红薯堂 · 红薯飞车</span>
            </div>
          </div>

          <div className="qq-nav-right">
            <div className="nav-player-pill">
              <span className="nav-lvl-chip" style={{ background: me.badgeColor }}>
                Lv.{me.level}
                <span className="hide-xs"> {me.title}</span>
              </span>
              <span className="nav-player-name">{me.name}</span>
              <button
                type="button"
                onClick={() => {
                  setNicknameDraft(me.name);
                  setIsFirstEntry(false);
                  setShowNicknameModal(true);
                }}
                className="nav-edit-name-btn"
                title="修改玩家昵称（积分与等级自动保留）"
                aria-label="修改昵称"
              >
                <Edit3 size={13} />
              </button>
              <span className="nav-player-pts">{me.points} 积分</span>
            </div>

            <span
              className={`nav-conn-chip ${wsConnected ? 'is-ws' : 'is-http'}`}
              title={wsConnected ? 'WebSocket 实时长连接在线' : 'HTTP 高速实时同步在线'}
            >
              <Wifi size={14} />
              <span>联机在线</span>
            </span>

            <button
              type="button"
              onClick={toggleSound}
              className="nav-icon-btn"
              aria-label={muted ? '开启音效' : '关闭音效'}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>

            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="nav-icon-btn"
              aria-label="玩法与等级说明"
            >
              <HelpCircle size={18} />
            </button>
          </div>
        </header>
      )}

      <main className={`app-main ${inAnyRoom ? 'is-room-mode' : ''}`}>
        {inRace ? (
          <React.Suspense fallback={<button onClick={exitRace}>正在加载赛道 · 返回大厅</button>}>
            <RaceRoom userId={me.userId} muted={muted} onSound={toggleSound} onExit={exitRace}/>
          </React.Suspense>
        ) : activeQqtTable ? (
          <QqtRoomView
            me={me}
            table={activeQqtTable}
            maps={qqtLobby.maps}
            serverClockOffset={serverClockOffset}
            entryNotice={entryNotice}
            muted={muted}
            wsConnected={wsConnected}
            onToggleSound={toggleSound}
            onOpenGuide={() => setShowGuide(true)}
            onEditNickname={() => {
              setNicknameDraft(me.name);
              setIsFirstEntry(false);
              setShowNicknameModal(true);
            }}
            onDismissNotice={() => setEntryNotice(null)}
            onLeave={handleLeaveQqtRoom}
            onSitSeat={handleQqtSitSeat}
            onToggleReady={handleQqtToggleReady}
            onSelectMap={handleQqtSelectMap}
            onAddBot={handleQqtAddBot}
            onRemoveBot={handleQqtRemoveBot}
            onSendInput={handleQqtSendInput}
            onSendChat={handleQqtSendChat}
            onToast={pushToast}
          />
        ) : activeTable ? (
          <RoomView
            me={me}
            table={activeTable}
            maps={lobby.maps}
            serverClockOffset={serverClockOffset}
            entryNotice={entryNotice}
            muted={muted}
            wsConnected={wsConnected}
            onToggleSound={toggleSound}
            onOpenGuide={() => setShowGuide(true)}
            onEditNickname={() => {
              setNicknameDraft(me.name);
              setIsFirstEntry(false);
              setShowNicknameModal(true);
            }}
            onDismissNotice={() => setEntryNotice(null)}
            onLeave={handleLeaveRoom}
            onSitSeat={(seatIdx) => handleHallSitSeat(activeTable.id, seatIdx)}
            onToggleReady={handleToggleReady}
            onSelectMap={handleSelectMap}
            onMatchPair={handleMatchPair}
            onUseBomb={handleUseBomb}
            onUseShuffle={handleUseShuffle}
            onSendChat={handleSendChat}
            onToast={pushToast}
          />
        ) : (
          <LobbyView
            activeGame={activeGame}
            onSelectGame={handleSelectGameChannel}
            onRace={() => {
              history.pushState({ scene: 'rush' }, '', '#rush');
              setRacing(true);
            }}
            me={me}
            lobby={lobby}
            qqtLobby={qqtLobby}
            leaderboard={leaderboard}
            busy={busy}
            onSitSeat={handleHallSitSeat}
            onSpectate={handleHallSpectate}
            onQuickJoin={handleHallQuickJoin}
            onSendLobbyChat={handleSendLobbyChat}
            onToast={pushToast}
          />
        )}
      </main>

      {toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast-item toast-${t.type}`}>
              {t.msg}
            </div>
          ))}
        </div>
      )}

      {showNicknameModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="设置玩家昵称">
          <div className="nickname-modal">
            <div className="nickname-modal-head">
              <h2>{isFirstEntry ? '欢迎来到红薯游戏大厅' : '修改玩家昵称'}</h2>
              {!isFirstEntry && (
                <button
                  type="button"
                  onClick={() => setShowNicknameModal(false)}
                  className="nav-icon-btn"
                  aria-label="关闭"
                >
                  <X size={18} />
                </button>
              )}
            </div>
            <form className="nickname-modal-body" onSubmit={handleSaveNickname}>
              <p className="nickname-tip">
                {isFirstEntry
                  ? '取一个响亮的游戏昵称即可畅玩《欢乐连连看》《红薯堂》和《红薯飞车》！'
                  : '修改昵称后，您现有的积分、胜场与大厅等级头衔将完整保留。'}
              </p>
              <div className="nickname-input-group">
                <label htmlFor="player-nickname-input" className="sr-only">
                  玩家昵称
                </label>
                <input
                  id="player-nickname-input"
                  type="text"
                  maxLength={18}
                  autoFocus
                  placeholder="输入你的游戏昵称 (1~18字)"
                  value={nicknameDraft}
                  onChange={(e) => setNicknameDraft(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setNicknameDraft(pickRandomNickname())}
                  className="btn-arcade btn-outline"
                >
                  <Dices size={16} />
                  <span>随机</span>
                </button>
              </div>
              <button type="submit" disabled={busy} className="btn-arcade btn-primary btn-enter-hall">
                {isFirstEntry
                  ? pendingUrlTargetRef.current
                    ? `进入 ${String(pendingUrlTargetRef.current.tableId).padStart(2, '0')} 号桌`
                    : '立即进入红薯游戏大厅'
                  : '保存新昵称'}
              </button>
            </form>
          </div>
        </div>
      )}

      {showGuide && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="规则与等级表">
          <div className="guide-modal">
            <div className="guide-modal-head">
              <h2>红薯游戏大厅 · 玩法规则与等级晋升表</h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="nav-icon-btn"
                aria-label="关闭弹窗"
              >
                <X size={18} />
              </button>
            </div>
            <div className="guide-modal-body">
              <section>
                <h3>《红薯堂》（致敬经典 QQ堂）核心玩法</h3>
                <ul>
                  <li>
                    <strong>走位与放糖泡：</strong>电脑端用 <code>方向键</code> 或 <code>WASD</code> 移动，<code>空格键</code> 放置糖泡，<code>1</code> 或 <code>E</code> 使用救命针；手机端内置左侧十字方向键与右侧放泡大按钮。
                  </li>
                  <li>
                    <strong>困泡与踩破击败：</strong>被糖泡十字水柱炸中不会直接出局，而是会<strong>困在巨型晃动糖泡里 4.5 秒</strong>！对手走过来碰触即可<strong>直接踩破糖泡完成击败</strong>；若持有<strong>救命针</strong>，可一键戳破糖泡极限自救！
                  </li>
                  <li>
                    <strong>炸箱发育神装：</strong>炸碎包子笼与礼盒随机掉落 <strong>糖泡(+数量)、药水(+威力)、溜冰鞋(+移速)、紫魔药水(满威力)、救命针、无敌护盾</strong>。
                  </li>
                  <li>
                    <strong>真人联机 &amp; AI陪练：</strong>支持 2~6 人真人联机，也可在房间一键添加智能 AI 机器人陪练；单人直接点击【准备】也会自动召唤 2 名 AI 对手即刻开局。
                  </li>
                </ul>
              </section>

              <section>
                <h3>《欢乐连连看》核心玩法</h3>
                <ul>
                  <li>
                    <strong>两折消除 &amp; 60秒生死时速：</strong>连接拐弯不超过 2 次的相同图案即可消除并重置 60 秒倒计时；连续 60 秒未消除一对直接超时淘汰。
                  </li>
                  <li>
                    <strong>开局赠送道具：</strong>每局自动发放 <strong>2 个炸弹</strong>（键 1，直接炸除一对）与 <strong>1 个乱序</strong>（键 2，重排剩余方块）。
                  </li>
                </ul>
              </section>

              <section>
                <h3>《红薯飞车》单人竞速</h3>
                <p>自动加速，方向键转向，下键刹车。转向时按住 Shift 漂移集气，松开小喷。集满按空格喷射，驶过蓝色箭头可加速。手机使用屏幕按键。两圈冲线，最佳成绩保存在本浏览器，不计大厅积分。</p>
              </section>
              <section>
                <h3>联机积分与等级头衔表</h3>
                <p className="guide-sub">
                  《欢乐连连看》和《红薯堂》共享同一套红薯游戏大厅积分与段位档案，获胜及击败对手均可赢取积分晋升头衔！
                </p>
                <div className="levels-grid">
                  {lobby.levels.map((lv) => (
                    <div
                      key={lv.level}
                      className={`level-rule-chip ${me.level === lv.level ? 'is-current' : ''}`}
                    >
                      <span className="lvl-dot" style={{ background: lv.badgeColor }}>
                        Lv.{lv.level}
                      </span>
                      <strong>{lv.title}</strong>
                      <em>{lv.minPoints} 分</em>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
