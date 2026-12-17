import './llkVisuals.css';
import React, { useMemo, useState } from 'react';
import {
  Check,
  Crown,
  Eye,
  Flame,
  Link2,
  MessageCircle,
  Play,
  Plus,
  Send,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import {
  DEFAULT_QUICK_PHRASES,
  GameKind,
  LeaderboardEntry,
  LobbyState,
  LobbyTableSummary,
  QqtLobbyState,
  SeatInfo,
  UserProfile,
} from '../types';
import { buildTableShareUrl } from '../api';
import {
  ChibiAvatar,
  LlkChannelArt,
  QqtChannelArt,
  SugarBubbleArt,
} from './ArcadeArt';
import { LlkRoomAmbientBackdrop, LlkTabletopDiorama } from './LlkMapScene';

interface LobbyViewProps {
  onRace: () => void;
  activeGame: GameKind;
  onSelectGame: (game: GameKind) => void;
  me: UserProfile;
  lobby: LobbyState;
  qqtLobby: QqtLobbyState;
  leaderboard: LeaderboardEntry[];
  busy: boolean;
  onSitSeat: (tableId: number, seatIndex: number | null) => void;
  onSpectate: (tableId: number) => void;
  onQuickJoin: () => void;
  onSendLobbyChat: (text: string) => void;
  onToast: (msg: string, type?: 'info' | 'warn' | 'success') => void;
}

const SEAT_LABELS = ['1号席', '2号席', '3号席', '4号席', '5号席', '6号席'];

const RoundSeatSlot: React.FC<{
  table: LobbyTableSummary;
  seatIndex: number;
  seat: SeatInfo | null;
  meId: string;
  onSit: () => void;
}> = ({ table, seatIndex, seat, meId, onSit }) => {
  if (seat) {
    const isMe = seat.userId === meId;
    return (
      <button
        type="button"
        onClick={onSit}
        className={`round-seat pos-${seatIndex} is-occupied ${isMe ? 'is-me' : ''} ${
          seat.ready ? 'is-ready' : ''
        }`}
        title={`${SEAT_LABELS[seatIndex]}：${seat.name} (Lv.${seat.level} ${seat.title})${
          table.status === 'playing' ? ' · 激战中' : seat.ready ? ' · 已准备' : ' · 等待准备'
        }`}
      >
        <div className="round-seat-stool is-avatar-stool">
          <ChibiAvatar
            seed={seat.userId}
            seatIndex={seatIndex}
            isBot={Boolean(seat.isBot)}
            size={42}
          />
          {table.status === 'playing' ? (
            <span className="round-seat-badge badge-playing" aria-label="对局中">
              <Flame size={10} />
            </span>
          ) : seat.ready ? (
            <span className="round-seat-badge badge-ready" aria-label="已准备">
              <Check size={10} strokeWidth={3} />
            </span>
          ) : (
            <span className="round-seat-badge badge-lvl">L{seat.level}</span>
          )}
        </div>
        <span className="round-seat-label">{seat.name}</span>
      </button>
    );
  }

  const locked = table.status === 'playing';
  return (
    <button
      type="button"
      onClick={onSit}
      className={`round-seat pos-${seatIndex} is-empty ${locked ? 'is-locked' : ''}`}
      title={
        locked
          ? `${table.name}正在对局中，点击进入观战`
          : `点击入座 ${table.name} ${SEAT_LABELS[seatIndex]}`
      }
    >
      <div className="round-seat-stool">
        <Plus size={15} strokeWidth={2.6} />
      </div>
      <span className="round-seat-label">{locked ? '观战' : SEAT_LABELS[seatIndex]}</span>
    </button>
  );
};

export const LobbyView: React.FC<LobbyViewProps> = ({
  onRace,
  activeGame,
  onSelectGame,
  me,
  lobby,
  qqtLobby,
  leaderboard,
  busy,
  onSitSeat,
  onSpectate,
  onQuickJoin,
  onSendLobbyChat,
  onToast,
}) => {
  const [filter, setFilter] = useState<'all' | 'waiting' | 'playing'>('all');
  const [jumpInput, setJumpInput] = useState('');
  const [lobbyChatText, setLobbyChatText] = useState('');
  const [mobileTab, setMobileTab] = useState<'tables' | 'chat' | 'rank'>('tables');
  const lobbyChatBoxRef = React.useRef<HTMLDivElement | null>(null);
  const lobbyChats = lobby.chats || [];

  const isQqt = activeGame === 'qqt';
  const currentTables = isQqt ? qqtLobby.tables : lobby.tables;

  const llkSeatedTotal = useMemo(
    () => lobby.tables.reduce((acc, t) => acc + t.seatedCount, 0),
    [lobby.tables]
  );
  const qqtSeatedTotal = useMemo(
    () => qqtLobby.tables.reduce((acc, t) => acc + t.seatedCount, 0),
    [qqtLobby.tables]
  );

  React.useEffect(() => {
    const el = lobbyChatBoxRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [lobbyChats.length]);

  const submitLobbyChat = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = lobbyChatText.trim();
    if (!clean) return;
    onSendLobbyChat(clean);
    setLobbyChatText('');
  };

  const filteredTables = currentTables.filter((t) => {
    if (filter === 'waiting') return t.status === 'waiting';
    if (filter === 'playing') return t.status === 'playing';
    return true;
  });

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(jumpInput.trim());
    if (!Number.isInteger(num) || num < 1 || num > currentTables.length) {
      onToast(`请输入有效桌号 1 ~ ${currentTables.length}`, 'warn');
      return;
    }
    onSitSeat(num, null);
  };

  const copyTableUrl = async (tableId: number) => {
    const shareUrl = buildTableShareUrl(tableId, activeGame);
    try {
      await navigator.clipboard.writeText(shareUrl);
      onToast(
        `已复制【${isQqt ? '红薯堂' : '欢乐连连看'}】${String(tableId).padStart(2, '0')}号桌直达链接！`,
        'success'
      );
    } catch {
      onToast(`本桌链接：${shareUrl}`, 'info');
    }
  };

  const winRate =
    me.gamesPlayed > 0 ? `${Math.round((me.wins / me.gamesPlayed) * 100)}%` : '0%';

  return (
    <div className="hall-layout">
      {!isQqt && <LlkRoomAmbientBackdrop mapId="classic" />}
      {/* 大厅游戏入口 */}
      <div className="hall-game-channels" role="group" aria-label="选择游戏频道">
        <button
          type="button"
          aria-pressed={activeGame === 'llk'}
          onClick={() => onSelectGame('llk')}
          className={`game-channel-card is-llk ${activeGame === 'llk' ? 'is-active' : ''}`}
        >
          <div className="game-channel-art">
            <LlkChannelArt />
          </div>
          <div className="game-channel-info">
            <div className="game-channel-title-row">
              <strong>欢乐连连看</strong>
              <span className="game-channel-pill">
                {lobby.tables.length} 桌 · {llkSeatedTotal} 人在线
              </span>
            </div>
            <p>16 张水晶地形 · 60秒生死连击 · 炸弹乱序同台竞速</p>
          </div>
        </button>

        <button
          type="button"
          aria-pressed={activeGame === 'qqt'}
          onClick={() => onSelectGame('qqt')}
          className={`game-channel-card is-qqt ${activeGame === 'qqt' ? 'is-active' : ''}`}
        >
          <div className="game-channel-art">
            <QqtChannelArt />
          </div>
          <div className="game-channel-info">
            <div className="game-channel-title-row">
              <strong>红薯堂</strong>
              <span className="game-new-tag">2.5D 糖泡战</span>
              <span className="game-channel-pill">
                {qqtLobby.tables.length} 桌 · {qqtSeatedTotal} 人在线
              </span>
            </div>
            <p>致敬经典 QQ堂 · 包子铺/糖果屋8大立体地图 · 困泡踩破 &amp; AI陪练</p>
          </div>
        </button>
        <button type="button" className="game-channel-card is-rush" onClick={onRace} disabled={busy}>
          <div className="game-channel-art">
            <svg width="58" height="58" viewBox="0 0 68 68" aria-hidden="true">
              <rect x="3" y="4" width="62" height="60" rx="18" fill="#1645ac" stroke="#45eaff" strokeWidth="2"/>
              <path fill="#ffdc34" d="M6 31h26L60 9 37 42 9 55l13-16z"/>
              <g transform="rotate(-12 34 36)">
                <path fill="#0e1941" d="M12 39h46v11q0 6-6 6h-4v-6H22v6h-5q-5 0-5-6z"/>
                <path fill="#ff284b" stroke="#ffb4a3" strokeWidth="2" d="M10 47v-9l6-6 6-11q12-4 26 0l5 11 6 6v9z"/>
                <path fill="#122b65" d="M20 32l5-9h20l4 9zM22 47l4-6h17l4 6z"/>
                <path fill="#fff" d="M13 36l12 2-2 3-9-1zM56 36l-12 2 2 3 9-1zM32 33h5v7h-5z"/>
              </g>
            </svg>
          </div>
          <div className="game-channel-info">
            <div className="game-channel-title-row">
              <strong>红薯飞车</strong><span className="game-new-tag">3D 竞速</span>
            </div>
            <p>晴湾环线 · 漂移集气 · 氮气冲刺 · 单人挑战 5 位 AI</p>
          </div>
        </button>
      </div>

      {/* 移动端分栏切换 */}
      <div className="mobile-section-tabs" role="tablist" aria-label="大厅视图切换">
        <button
          type="button"
          onClick={() => setMobileTab('tables')}
          className={`mobile-seg-btn ${mobileTab === 'tables' ? 'is-active' : ''}`}
        >
          <Swords size={15} />
          <span>{isQqt ? '红薯堂圆桌' : '连连看圆桌'}</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('chat')}
          className={`mobile-seg-btn ${mobileTab === 'chat' ? 'is-active' : ''}`}
        >
          <MessageCircle size={15} />
          <span>大厅聊天 ({lobbyChats.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('rank')}
          className={`mobile-seg-btn ${mobileTab === 'rank' ? 'is-active' : ''}`}
        >
          <Trophy size={15} />
          <span>风云榜单</span>
        </button>
      </div>

      {/* 左侧主大厅 12 张 6 人立体牌桌区 */}
      <section className={`hall-main ${mobileTab !== 'tables' ? 'is-mobile-hidden' : ''}`}>
        <div className={`hall-toolbar ${isQqt ? 'is-qqt-toolbar' : ''}`}>
          <div className="hall-toolbar-left">
            <button
              type="button"
              disabled={busy}
              onClick={onQuickJoin}
              className="btn-arcade btn-primary"
            >
              <Play size={16} />
              <span>{isQqt ? '快速进入红薯堂' : '快速入座连连看'}</span>
            </button>

            <div className="hall-filter-group" role="tablist" aria-label="牌桌筛选">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`filter-pill ${filter === 'all' ? 'is-active' : ''}`}
              >
                全部 ({currentTables.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('waiting')}
                className={`filter-pill ${filter === 'waiting' ? 'is-active' : ''}`}
              >
                等待中 ({currentTables.filter((t) => t.status === 'waiting').length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('playing')}
                className={`filter-pill ${filter === 'playing' ? 'is-active' : ''}`}
              >
                激战中 ({currentTables.filter((t) => t.status === 'playing').length})
              </button>
            </div>
          </div>

          <form className="hall-jump-form" onSubmit={handleJump}>
            <label htmlFor="jump-table-input" className="sr-only">
              输入桌号直达
            </label>
            <input
              id="jump-table-input"
              type="number"
              min={1}
              max={currentTables.length}
              placeholder="桌号 1-12"
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              className="hall-jump-input"
            />
            <button type="submit" disabled={busy} className="btn-arcade btn-secondary">
              直达牌桌
            </button>
          </form>
        </div>

        <div className="hall-tables-grid">
          {filteredTables.map((table) => {
            const isLockedOrFull = table.isFull || table.status === 'playing';
            return (
              <article
                key={`${activeGame}-${table.id}`}
                className={[
                  'table-card',
                  isQqt ? 'is-qqt-card' : '',
                  table.status === 'playing' ? 'is-playing' : '',
                  table.isFull ? 'is-full' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <header className="table-card-header">
                  <div className="table-title-wrap">
                    <span className="table-number-badge">{table.name}</span>
                    <span className="table-map-chip">{table.mapName}</span>
                  </div>
                  <div className="table-status-wrap">
                    {table.spectatorCount > 0 && (
                      <span className="spectator-count-pill" title="当前观战人数">
                        <Eye size={12} />
                        {table.spectatorCount}
                      </span>
                    )}
                    <span
                      className={`status-pill ${
                        table.status === 'playing'
                          ? 'status-playing'
                          : table.isFull
                          ? 'status-full'
                          : 'status-waiting'
                      }`}
                    >
                      {table.status === 'playing'
                        ? '激战中'
                        : table.isFull
                        ? `满席 ${table.maxSeats}/${table.maxSeats}`
                        : `等待 ${table.seatedCount}/${table.maxSeats}`}
                    </span>
                  </div>
                </header>

                <div className={`qq-round-arena ${isQqt ? 'is-qqt-arena' : ''}`}>
                  <svg
                    className="qq-round-spokes"
                    viewBox="0 0 320 264"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <ellipse
                      cx="160"
                      cy="132"
                      rx="108"
                      ry="88"
                      fill="none"
                      stroke={isQqt ? 'rgba(251, 113, 133, 0.25)' : 'rgba(96, 165, 250, 0.25)'}
                      strokeWidth="1.6"
                      strokeDasharray="4 5"
                    />
                    <circle
                      cx="160"
                      cy="132"
                      r="64"
                      fill={isQqt ? 'rgba(225, 29, 72, 0.08)' : 'rgba(37, 99, 235, 0.1)'}
                    />
                  </svg>

                  {isQqt ? (
                    <div
                      className={`qq-round-disc is-qqt-disc ${
                        table.status === 'playing' ? 'is-playing' : ''
                      }`}
                    >
                      <div className="qq-round-disc-inner">
                        <div className="qq-disc-art">
                          <SugarBubbleArt size={24} />
                        </div>
                        <strong className="qq-disc-map">{table.mapName}</strong>
                        <span className="qq-disc-meta">
                          {table.status === 'playing'
                            ? '实时激战中'
                            : `${table.seatedCount}/${table.maxSeats} 人入座`}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <LlkTabletopDiorama
                      mapId={table.mapId}
                      mapName={table.mapName}
                      status={table.status}
                      seatedCount={table.seatedCount}
                      maxSeats={table.maxSeats}
                    />
                  )}

                  {table.seats.map((seat, idx) => (
                    <RoundSeatSlot
                      key={idx}
                      table={table}
                      seatIndex={idx}
                      seat={seat}
                      meId={me.userId}
                      onSit={() => onSitSeat(table.id, idx)}
                    />
                  ))}
                </div>

                <footer className="table-card-footer">
                  {!isLockedOrFull ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSitSeat(table.id, null)}
                      className={`table-btn table-btn-join ${isQqt ? 'is-qqt-join' : ''}`}
                    >
                      <Users size={14} />
                      <span>入座参战</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSpectate(table.id)}
                      className="table-btn table-btn-spectate-primary"
                    >
                      <Eye size={14} />
                      <span>{table.isFull ? '满桌 · 观战' : '激战 · 观战'}</span>
                    </button>
                  )}

                  {!isLockedOrFull && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSpectate(table.id)}
                      className="table-btn table-btn-ghost"
                    >
                      <Eye size={14} />
                      <span>观战</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => copyTableUrl(table.id)}
                    className="table-btn table-btn-ghost"
                    title="复制该桌专属直达链接"
                  >
                    <Link2 size={14} />
                  </button>
                </footer>
              </article>
            );
          })}
        </div>
      </section>

      {/* 右侧个人 Q 版英雄档案、大厅聊天与积分风云榜 */}
      <aside className={`hall-sidebar ${mobileTab === 'tables' ? 'is-mobile-hidden' : ''}`}>
        <div className={`profile-card ${mobileTab === 'chat' ? 'is-mobile-hidden' : ''}`}>
          <div className="profile-card-top">
            <ChibiAvatar seed={me.userId} size={56} className="profile-chibi-frame" />
            <div className="profile-title-col">
              <div className="profile-name-row">
                <h2 className="profile-name">{me.name}</h2>
                <span className="level-badge" style={{ background: me.badgeColor }}>
                  Lv.{me.level} {me.title}
                </span>
              </div>
              <p className="profile-points-line">
                积分 <strong>{me.points}</strong>
                {me.nextTitle
                  ? ` · 距【${me.nextTitle}】差 ${me.pointsToNext} 分`
                  : ' · 已登顶最高神级'}
              </p>
            </div>
          </div>

          <div className="xp-bar-track" aria-label="等级升级进度">
            <div className="xp-bar-fill" style={{ width: `${me.progressPct}%` }} />
          </div>

          <div className="profile-stats-grid">
            <div className="stat-box">
              <span className="stat-val">{me.wins}</span>
              <span className="stat-lbl">胜场</span>
            </div>
            <div className="stat-box">
              <span className="stat-val">{winRate}</span>
              <span className="stat-lbl">胜率</span>
            </div>
            <div className="stat-box">
              <span className="stat-val">{me.bestCombo}</span>
              <span className="stat-lbl">最高连击</span>
            </div>
            <div className="stat-box">
              <span className="stat-val">
                {me.fastestWinSec != null ? `${me.fastestWinSec}s` : '--'}
              </span>
              <span className="stat-lbl">最快纪录</span>
            </div>
          </div>

          <div className="rules-mini-card">
            <div className="rules-mini-title">
              <Sparkles size={14} />
              <span>{isQqt ? '《红薯堂》核心操作与规则' : '《欢乐连连看》核心规则'}</span>
            </div>
            {isQqt ? (
              <ul className="rules-mini-list">
                <li>
                  <strong>走位放泡：</strong><code>WASD/方向键</code> 移动，<code>空格</code> 放糖泡，<code>1/E</code> 救命针自救
                </li>
                <li>
                  <strong>困泡踩破：</strong>水柱命中会困在巨型糖泡里，<strong>对手走过去碰触即可踩破击败</strong>
                </li>
                <li>
                  <strong>道具发育：</strong>炸开蒸笼/蛋糕/木桶掉落 <strong>糖泡、威力药水、溜冰鞋、救命针</strong>
                </li>
                <li>
                  <strong>联机 &amp; AI：</strong>支持 2~6 人真人联机，也可一键添加智能 AI 机器人陪练
                </li>
              </ul>
            ) : (
              <ul className="rules-mini-list">
                <li>
                  <strong>圆桌开战：</strong>每桌最多 6 人，在座全部准备即刻发牌开局
                </li>
                <li>
                  <strong>特色地形：</strong>内置 {lobby.maps.length} 张水晶地图，支持筛选与随机抽图
                </li>
                <li>
                  <strong>免费道具：</strong>开局自动获赠 <strong>炸弹 ×2</strong> 与 <strong>乱序 ×1</strong>
                </li>
                <li>
                  <strong>60秒限时：</strong>每次消除自动重置 60 秒倒计时，获胜赢积分晋升段位
                </li>
              </ul>
            )}
          </div>
        </div>

        <div className={`lobby-chat-card ${mobileTab === 'rank' ? 'is-mobile-hidden' : ''}`}>
          <div className="leaderboard-header">
            <MessageCircle size={17} className="chat-title-icon" />
            <h3>大厅实时聊天</h3>
          </div>

          <div ref={lobbyChatBoxRef} className="chat-messages-box lobby-chat-scroll">
            {lobbyChats.length === 0 ? (
              <p className="chat-empty-hint">点击下方快捷语或输入文字，招呼伙伴上桌切磋吧！</p>
            ) : (
              lobbyChats.map((msg) => {
                const isMe = msg.userId === me.userId;
                return (
                  <div key={msg.id} className={`chat-bubble-row ${isMe ? 'is-mine' : ''}`}>
                    <div className="chat-bubble-meta">
                      <span className="chat-mini-lvl" style={{ background: msg.badgeColor }}>
                        Lv.{msg.level}
                      </span>
                      <strong className="chat-sender-name">{msg.name}</strong>
                      {msg.tableId && <span className="chat-table-tag">{msg.tableId}号桌</span>}
                    </div>
                    <div className="chat-bubble-content">{msg.text}</div>
                  </div>
                );
              })
            )}
          </div>

          <div className="quick-phrases-box">
            <div className="quick-chat-chips">
              {DEFAULT_QUICK_PHRASES.slice(0, 3).map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => onSendLobbyChat(phrase)}
                  className="quick-chip is-highlight"
                >
                  {phrase}
                </button>
              ))}
            </div>
          </div>

          <form className="chat-input-row" onSubmit={submitLobbyChat}>
            <label htmlFor="lobby-chat-input" className="sr-only">
              发送大厅对话
            </label>
            <input
              id="lobby-chat-input"
              type="text"
              maxLength={80}
              placeholder="输入聊天内容，回车发送..."
              value={lobbyChatText}
              onChange={(e) => setLobbyChatText(e.target.value)}
            />
            <button type="submit" className="btn-arcade btn-chat-send">
              <Send size={13} />
              <span>发送</span>
            </button>
          </form>
        </div>

        <div className={`leaderboard-card ${mobileTab === 'chat' ? 'is-mobile-hidden' : ''}`}>
          <div className="leaderboard-header">
            <Trophy size={17} className="trophy-icon" />
            <h3>红薯大厅积分风云榜</h3>
          </div>
          {leaderboard.length === 0 ? (
            <p className="leaderboard-empty">虚位以待，快去赢下首胜登顶风云榜！</p>
          ) : (
            <ul className="leaderboard-list">
              {leaderboard.map((item) => (
                <li
                  key={item.userId}
                  className={`leaderboard-row ${item.userId === me.userId ? 'is-me' : ''}`}
                >
                  <span className={`rank-num rank-${item.rank}`}>
                    {item.rank <= 3 ? <Crown size={13} /> : item.rank}
                  </span>
                  <ChibiAvatar seed={item.userId} size={32} />
                  <div className="lb-user-info">
                    <span className="lb-name">{item.name}</span>
                    <span className="lb-level">
                      Lv.{item.level} {item.title}
                    </span>
                  </div>
                  <div className="lb-score-col">
                    <strong>{item.points} 分</strong>
                    <span>{item.wins} 胜</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
};
