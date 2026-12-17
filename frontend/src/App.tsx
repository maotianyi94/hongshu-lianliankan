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
} from './api';
import {
  LeaderboardEntry,
  LobbyState,
  TableDetailState,
  UserProfile,
} from './types';
import { LobbyView } from './components/LobbyView';
import { RoomView } from './components/RoomView';
import { sound } from './sound';

const FUN_NICKNAMES = [
  '快乐小红薯',
  '闪电连击王',
  '摸鱼小天才',
  '决战到天亮',
  '紫禁清盘手',
  '暴走炸弹人',
  '冰晶消除师',
  '连连看宗师',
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
  leaderboard: LeaderboardEntry[];
  table: TableDetailState | null;
}

interface SyncResponse {
  ok: boolean;
  serverTime: number;
  me: UserProfile;
  lobby: LobbyState;
  table: TableDetailState | null;
}

interface SitResponse {
  ok: boolean;
  joinedAs: 'player' | 'spectator';
  blockedReason?: 'full' | 'playing';
  seatIndex?: number;
  notice?: string | null;
  table: TableDetailState;
  error?: string;
}

interface ToastItem {
  id: number;
  msg: string;
  type: 'info' | 'warn' | 'success';
}

function updateUrlTableParam(tableId: number | null) {
  const url = new URL(window.location.href);
  if (tableId != null) {
    url.searchParams.set('table', String(tableId));
  } else {
    url.searchParams.delete('table');
  }
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}

export function App() {
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [me, setMe] = useState<UserProfile | null>(null);
  const [lobby, setLobby] = useState<LobbyState | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [activeTable, setActiveTable] = useState<TableDetailState | null>(null);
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
  const wsRef = useRef<WebSocket | null>(null);
  const lastResultUidRef = useRef<string | null>(null);
  const pendingUrlTableRef = useRef<number | null>(null);

  activeTableIdRef.current = activeTable ? activeTable.id : null;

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

  // 单调版本号保护：丢弃晚到的旧 /sync 或旧快照响应，防止高速连点时盘面被回滚
  const applyTableSnapshot = useCallback((incoming: TableDetailState) => {
    setActiveTable((prev) => {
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

  const enterUrlTable = useCallback(
    async (targetId: number) => {
      try {
        const sitRes = await apiPost<SitResponse>(`tables/${targetId}/sit`, {});
        if (sitRes.ok) {
          setActiveTable(sitRes.table);
          updateClockOffset(sitRes.table.serverTime);
          updateUrlTableParam(sitRes.table.id);
          if (sitRes.notice) {
            setEntryNotice(sitRes.notice);
            pushToast(sitRes.notice, 'warn');
          }
        }
      } catch (err) {
        pushToast(err instanceof Error ? err.message : '进入指定牌桌失败', 'warn');
      }
    },
    [pushToast, updateClockOffset]
  );

  // 初始化加载 + 首次进入弹出昵称设置框 + URL ?table=N 深链入桌处理
  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        const params = new URLSearchParams(window.location.search);
        const rawTableParam = params.get('table');
        const boot = await apiGet<BootstrapResponse>('bootstrap');
        if (cancelled) return;

        setMe(boot.me);
        setLobby(boot.lobby);
        setLeaderboard(boot.leaderboard);
        updateClockOffset(boot.lobby.serverTime);

        const hasSavedName = Boolean(getSavedNickname()) || Boolean(boot.me.hasCustomName);
        if (boot.me.hasCustomName && !getSavedNickname()) {
          saveNicknameLocally(boot.me.name);
        }

        let validUrlTable: number | null = null;
        if (rawTableParam) {
          const targetId = Number(rawTableParam);
          if (!Number.isInteger(targetId) || targetId < 1 || targetId > boot.lobby.tables.length) {
            pushToast(`URL 指定的桌号 (${rawTableParam}) 不存在，已为您进入大厅`, 'warn');
            updateUrlTableParam(null);
          } else {
            validUrlTable = targetId;
          }
        }

        if (!hasSavedName) {
          setIsFirstEntry(true);
          setNicknameDraft(pickRandomNickname());
          setShowNicknameModal(true);
          pendingUrlTableRef.current = validUrlTable;
        } else if (validUrlTable != null) {
          await enterUrlTable(validUrlTable);
        } else if (boot.table) {
          setActiveTable(boot.table);
          updateClockOffset(boot.table.serverTime);
          updateUrlTableParam(boot.table.id);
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

  // WebSocket 实时通道 + HTTP 同步双保险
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
          if (activeTableIdRef.current != null) {
            ws.send(
              JSON.stringify({
                type: 'watch_table',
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
            if (pkt.type === 'table_snapshot' && pkt.table) {
              if (activeTableIdRef.current === pkt.table.id) {
                applyTableSnapshot(pkt.table);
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
    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, [loading, authError, updateClockOffset]);

  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'watch_table',
          tableId: activeTable ? activeTable.id : null,
        })
      );
    }
  }, [activeTable?.id]);

  useEffect(() => {
    if (loading || authError) return;

    const intervalMs = wsConnected
      ? 3200
      : activeTable?.status === 'playing'
      ? 380
      : activeTable
      ? 900
      : 2000;

    let inFlight = false;
    const timer = window.setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const tId = activeTableIdRef.current;
        const query = tId != null ? `sync?tableId=${tId}` : 'sync';
        const res = await apiGet<SyncResponse>(query);
        updateClockOffset(res.serverTime);
        setMe(res.me);
        setLobby(res.lobby);
        if (tId != null && res.table && activeTableIdRef.current === res.table.id) {
          applyTableSnapshot(res.table);
        }
      } catch {
        // ignore
      } finally {
        inFlight = false;
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [loading, authError, wsConnected, activeTable?.id, activeTable?.status, updateClockOffset]);

  useEffect(() => {
    const uid = activeTable?.lastResult?.matchUid || null;
    if (uid && uid !== lastResultUidRef.current) {
      lastResultUidRef.current = uid;
      apiGet<SyncResponse>(`sync?tableId=${activeTable!.id}`)
        .then((res) => {
          setMe(res.me);
          setLobby(res.lobby);
        })
        .catch(() => {});
      refreshLeaderboard();
    }
  }, [activeTable?.lastResult?.matchUid, activeTable, refreshLeaderboard]);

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

      if (pendingUrlTableRef.current != null) {
        const target = pendingUrlTableRef.current;
        pendingUrlTableRef.current = null;
        await enterUrlTable(target);
      } else {
        const syncRes = await apiGet<SyncResponse>(
          activeTable ? `sync?tableId=${activeTable.id}` : 'sync'
        );
        setLobby(syncRes.lobby);
        if (syncRes.table) setActiveTable(syncRes.table);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '设置昵称失败', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const handleSitSeat = async (tableId: number, seatIndex: number | null) => {
    setBusy(true);
    try {
      const body = seatIndex != null ? { seatIndex } : {};
      const res = await apiPost<SitResponse>(`tables/${tableId}/sit`, body);
      setActiveTable(res.table);
      updateClockOffset(res.table.serverTime);
      updateUrlTableParam(res.table.id);
      if (res.notice) {
        setEntryNotice(res.notice);
        pushToast(res.notice, 'warn');
      } else {
        setEntryNotice(null);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '入座失败', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const handleSpectate = async (tableId: number) => {
    setBusy(true);
    try {
      const res = await apiPost<{ ok: boolean; table: TableDetailState }>(
        `tables/${tableId}/spectate`,
        {}
      );
      setActiveTable(res.table);
      updateClockOffset(res.table.serverTime);
      updateUrlTableParam(res.table.id);
      setEntryNotice(null);
      pushToast(`已进入 ${res.table.name} 观战席`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '进入观战失败', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickJoin = async () => {
    setBusy(true);
    try {
      const res = await apiPost<SitResponse>('tables/quick-join', {});
      setActiveTable(res.table);
      updateClockOffset(res.table.serverTime);
      updateUrlTableParam(res.table.id);
      if (res.notice) {
        setEntryNotice(res.notice);
        pushToast(res.notice, 'warn');
      } else {
        setEntryNotice(null);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '快速入座失败', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (!activeTable) return;
    const leavingId = activeTable.id;
    try {
      await apiPost(`tables/${leavingId}/leave`, {});
    } catch {
      // ignore
    }
    setActiveTable(null);
    setEntryNotice(null);
    updateUrlTableParam(null);
    refreshLeaderboard();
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
          <h2>正在进入 红薯游戏大厅 · 欢乐连连看...</h2>
          <p>正在同步牌桌大厅与玩家战绩档案</p>
        </div>
      </div>
    );
  }

  if (authError || !me || !lobby) {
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

  return (
    <div className={`app-shell ${activeTable ? 'is-room-mode' : ''}`}>
      {!activeTable && (
        <header className="qq-navbar">
          <div className="qq-brand">
            <div className="qq-logo-box">
              <Gamepad2 size={22} />
            </div>
            <div className="qq-brand-text">
              <h1>
                <span className="hide-xs">红薯游戏大厅 · 欢乐连连看</span>
                <span className="show-xs">红薯大厅</span>
              </h1>
              <span className="qq-brand-sub">红薯游戏大厅经典联机对战版</span>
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
              title={muted ? '当前已静音，点击开启音效' : '点击静音'}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>

            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="nav-icon-btn"
              aria-label="玩法与等级说明"
              title="玩法规则与等级头衔表"
            >
              <HelpCircle size={18} />
            </button>
          </div>
        </header>
      )}

      <main className={`app-main ${activeTable ? 'is-room-mode' : ''}`}>
        {activeTable ? (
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
            onSitSeat={(seatIdx) => handleSitSeat(activeTable.id, seatIdx)}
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
            me={me}
            lobby={lobby}
            leaderboard={leaderboard}
            busy={busy}
            onSitSeat={handleSitSeat}
            onSpectate={handleSpectate}
            onQuickJoin={handleQuickJoin}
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

      {/* 公网玩家昵称入场 / 改名弹窗 */}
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
                  ? '取一个响亮的游戏昵称即可开玩！系统已为你生成专属浏览器存档凭证，获胜积分与等级自动永久保存。'
                  : '修改昵称后，您现有的积分、胜场与等级头衔将完整保留。'}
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
                  title="随机生成一个趣味昵称"
                >
                  <Dices size={16} />
                  <span>随机</span>
                </button>
              </div>
              <button type="submit" disabled={busy} className="btn-arcade btn-primary btn-enter-hall">
                {isFirstEntry
                  ? pendingUrlTableRef.current
                    ? `进入 ${String(pendingUrlTableRef.current).padStart(2, '0')} 号桌`
                    : '立即进入游戏大厅'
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
              <h2>连连看规则与等级晋升表</h2>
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
                <h3>核心对战规则</h3>
                <ul>
                  <li>
                    <strong>入座与开局：</strong>大厅共 12 张经典圆桌，每桌最多 6 人。在座全部玩家点击【准备】即刻开局（1~6人均可开局）。
                  </li>
                  <li>
                    <strong>URL 直达与满桌观战：</strong>通过链接参数 <code>?table=桌号</code> 可直接进入指定牌桌；若牌桌已满（6/6）或正在激战中，系统会提示不可加入并自动进入<strong>实时观战席</strong>。
                  </li>
                  <li>
                    <strong>两折消除：</strong>点击两个相同图案的方块，若它们之间的连线拐弯不超过 2 次（最多 3 条直线段，可绕行棋盘外侧边缘）即可消除。
                  </li>
                  <li>
                    <strong>60秒生死倒计时：</strong>开局倒计时 60 秒，每次成功消除一对（含炸弹消除）自动重置回 60 秒；若连续 60 秒未消除任何一对则直接判负淘汰！
                  </li>
                  <li>
                    <strong>道具系统：</strong>每局开始自动赠送 <strong>2 个炸弹</strong>（快捷键 1，直接炸除一对并重置 60 秒）与 <strong>1 个乱序</strong>（快捷键 2，重新随机排列剩余方块）。
                  </li>
                </ul>
              </section>

              <section>
                <h3>积分与等级头衔表</h3>
                <p className="guide-sub">
                  多人局获胜奖励 <strong>100 基础分 + 对手人数/连击/极速奖励</strong>；单人局通关奖励 <strong>60 基础分 + 连击/极速奖励</strong>。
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
