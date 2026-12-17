import React, { useMemo, useState } from 'react';
import {
  Bomb,
  Check,
  Crown,
  Eye,
  Flame,
  Grid,
  Link2,
  MessageCircle,
  Play,
  Send,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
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

interface LobbyViewProps {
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

const SEAT_LABELS = ['1号位', '2号位', '3号位', '4号位', '5号位', '6号位'];

/**
 * 环绕圆桌的单个圆形座椅节点（6个钟点方位：12点、2点、4点、6点、8点、10点）
 */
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
        <div className="round-seat-stool" style={{ background: seat.badgeColor }}>
          <span className="round-seat-initial">{seat.name.slice(0, 1).toUpperCase()}</span>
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
          : `点击坐下 ${table.name} ${SEAT_LABELS[seatIndex]}`
      }
    >
      <div className="round-seat-stool">
        <UserPlus size={15} />
      </div>
      <span className="round-seat-label">{locked ? '对局中' : SEAT_LABELS[seatIndex]}</span>
    </button>
  );
};

export const LobbyView: React.FC<LobbyViewProps> = ({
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
      {/* 经典红薯游戏大厅 · 顶部双游戏频道目录切换台（跨全栏展示） */}
      <div className="hall-game-channels" role="tablist" aria-label="选择游戏频道">
        <button
          type="button"
          role="tab"
          aria-selected={activeGame === 'llk'}
          onClick={() => onSelectGame('llk')}
          className={`game-channel-card is-llk ${activeGame === 'llk' ? 'is-active' : ''}`}
        >
          <div className="game-channel-icon icon-llk" aria-hidden="true">
            <Grid size={24} />
          </div>
          <div className="game-channel-info">
            <div className="game-channel-title-row">
              <strong>欢乐连连看</strong>
              <span className="game-channel-pill">
                {lobby.tables.length} 桌 · {llkSeatedTotal} 人在桌
              </span>
            </div>
            <p>16 张特色水晶地图 · 60秒生死连击 · 炸弹乱序同台竞速</p>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeGame === 'qqt'}
          onClick={() => onSelectGame('qqt')}
          className={`game-channel-card is-qqt ${activeGame === 'qqt' ? 'is-active' : ''}`}
        >
          <div className="game-channel-icon icon-qqt" aria-hidden="true">
            <Bomb size={24} />
          </div>
          <div className="game-channel-info">
            <div className="game-channel-title-row">
              <strong>红薯堂</strong>
              <span className="game-new-tag">火爆新游</span>
              <span className="game-channel-pill">
                {qqtLobby.tables.length} 桌 · {qqtSeatedTotal} 人在桌
              </span>
            </div>
            <p>经典 QQ堂 糖泡大乱斗 · 炸箱捡药水溜冰鞋 · 困泡踩破 &amp; AI陪练</p>
          </div>
        </button>
      </div>

      {/* 移动端专属顶部分栏切换器（桌面端自动隐藏，双栏并排展示） */}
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
          <span>实时喊话 ({lobbyChats.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('rank')}
          className={`mobile-seg-btn ${mobileTab === 'rank' ? 'is-active' : ''}`}
        >
          <Trophy size={15} />
          <span>战绩榜单</span>
        </button>
      </div>

      {/* 左侧主大厅 6 人圆桌区 */}
      <section className={`hall-main ${mobileTab !== 'tables' ? 'is-mobile-hidden' : ''}`}>
        <div className={`hall-toolbar ${isQqt ? 'is-qqt-toolbar' : ''}`}>
          <div className="hall-toolbar-left">
            <button
              type="button"
              disabled={busy}
              onClick={onQuickJoin}
              className="btn-arcade btn-primary"
            >
              <Play size={17} />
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
              placeholder="输入桌号 1-12"
              value={jumpInput}
              onChange={(e) => setJumpInput(e.target.value)}
              className="hall-jump-input"
            />
            <button type="submit" disabled={busy} className="btn-arcade btn-secondary">
              直达牌桌
            </button>
          </form>
        </div>

        {/* 12 张 6 人经典圆桌网格 */}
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
                        <Eye size={13} />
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
                        ? `已满 ${table.maxSeats}/${table.maxSeats}`
                        : `等待中 ${table.seatedCount}/${table.maxSeats}`}
                    </span>
                  </div>
                </header>

                {/* 经典 QQ 游戏大厅 6 座环绕圆桌 */}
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
                      ry="90"
                      fill="none"
                      stroke={isQqt ? '#FECDD3' : '#BFDBFE'}
                      strokeWidth="1.8"
                      strokeDasharray="5 5"
                    />
                    <line
                      x1="160"
                      y1="41"
                      x2="160"
                      y2="223"
                      stroke={isQqt ? '#FFE4E6' : '#DBEAFE'}
                      strokeWidth="2"
                    />
                    <line
                      x1="53"
                      y1="86"
                      x2="267"
                      y2="178"
                      stroke={isQqt ? '#FFE4E6' : '#DBEAFE'}
                      strokeWidth="2"
                    />
                    <line
                      x1="267"
                      y1="86"
                      x2="53"
                      y2="178"
                      stroke={isQqt ? '#FFE4E6' : '#DBEAFE'}
                      strokeWidth="2"
                    />
                  </svg>

                  {/* 中央立体圆桌桌面 */}
                  <div
                    className={`qq-round-disc ${isQqt ? 'is-qqt-disc' : ''} ${
                      table.status === 'playing' ? 'is-playing' : ''
                    }`}
                  >
                    <div className="qq-round-disc-inner">
                      {isQqt ? (
                        <Bomb size={18} className="qq-table-icon" />
                      ) : (
                        <Swords size={18} className="qq-table-icon" />
                      )}
                      <strong className="qq-disc-map">{table.mapName}</strong>
                      <span className="qq-disc-meta">
                        {table.status === 'playing'
                          ? '激战对局中'
                          : isQqt
                          ? `糖泡战 · ${table.seatedCount}/${table.maxSeats}人`
                          : `${table.totalPairs}对 · ${table.seatedCount}/${table.maxSeats}人`}
                      </span>
                    </div>
                  </div>

                  {/* 6 个环绕圆凳座位 */}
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
                      <span>{table.isFull ? '满桌 · 去观战' : '对局中 · 观战'}</span>
                    </button>
                  )}

                  {!isLockedOrFull && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSpectate(table.id)}
                      className="table-btn table-btn-ghost"
                      title="以观战者身份进入该桌"
                    >
                      <Eye size={14} />
                      <span>观战</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => copyTableUrl(table.id)}
                    className="table-btn table-btn-ghost"
                    title="复制该桌专属URL链接"
                  >
                    <Link2 size={14} />
                  </button>
                </footer>
              </article>
            );
          })}
        </div>
      </section>

      {/* 右侧个人成长档案、实时喊话与全服积分榜 */}
      <aside className={`hall-sidebar ${mobileTab === 'tables' ? 'is-mobile-hidden' : ''}`}>
        <div className={`profile-card ${mobileTab === 'chat' ? 'is-mobile-hidden' : ''}`}>
          <div className="profile-card-top">
            <div className="profile-avatar-lg" style={{ background: me.badgeColor }}>
              {me.name.slice(0, 1).toUpperCase()}
            </div>
            <div className="profile-title-col">
              <div className="profile-name-row">
                <h2 className="profile-name">{me.name}</h2>
                <span className="level-badge" style={{ background: me.badgeColor }}>
                  Lv.{me.level} {me.title}
                </span>
              </div>
              <p className="profile-points-line">
                当前积分：<strong>{me.points}</strong>
                {me.nextTitle
                  ? ` · 距 Lv.${me.level + 1}【${me.nextTitle}】差 ${me.pointsToNext} 分`
                  : ' · 已达最高神级'}
              </p>
            </div>
          </div>

          <div className="xp-bar-track" aria-label="等级升级进度">
            <div className="xp-bar-fill" style={{ width: `${me.progressPct}%` }} />
          </div>

          <div className="profile-stats-grid">
            <div className="stat-box">
              <span className="stat-val">{me.wins}</span>
              <span className="stat-lbl">获胜场次</span>
            </div>
            <div className="stat-box">
              <span className="stat-val">{winRate}</span>
              <span className="stat-lbl">总胜率</span>
            </div>
            <div className="stat-box">
              <span className="stat-val">{me.bestCombo}</span>
              <span className="stat-lbl">最高连击/击败</span>
            </div>
            <div className="stat-box">
              <span className="stat-val">
                {me.fastestWinSec != null ? `${me.fastestWinSec}s` : '--'}
              </span>
              <span className="stat-lbl">最快获胜</span>
            </div>
          </div>

          <div className="rules-mini-card">
            <div className="rules-mini-title">
              <Sparkles size={15} />
              <span>{isQqt ? '红薯堂（QQ堂）玩法速览' : '欢乐连连看玩法速览'}</span>
            </div>
            {isQqt ? (
              <ul className="rules-mini-list">
                <li>
                  <strong>操作：</strong>方向键/WASD 走位，<strong>空格键</strong>放糖泡，<strong>1/E</strong> 用救命针自救（手机带虚拟摇杆）
                </li>
                <li>
                  <strong>困泡与踩破：</strong>被糖浆波及会困在巨型糖泡里，<strong>对手走过去碰触即可踩破击败</strong>！
                </li>
                <li>
                  <strong>经典道具：</strong>炸碎包子笼/礼盒随机掉落 <strong>糖泡(+数量)、药水(+威力)、溜冰鞋(+移速)、紫药水、救命针</strong>
                </li>
                <li>
                  <strong>联机与AI：</strong>支持 2~6 人真人联机，也可一键添加 <strong>AI机器人陪练</strong>，单人准备即刻开战！
                </li>
              </ul>
            ) : (
              <ul className="rules-mini-list">
                <li>
                  圆桌最多 <strong>6人同台</strong>，在座全部准备即开局（1~6人）
                </li>
                <li>
                  内置 <strong>{lobby.maps.length} 张特色地图</strong>，支持一键随机抽图
                </li>
                <li>
                  开局自动赠送 <strong>2个炸弹 + 1个乱序</strong> 道具
                </li>
                <li>
                  <strong>60秒倒计时</strong>内必须消除一对，获胜赢积分升级
                </li>
              </ul>
            )}
          </div>
        </div>

        {/* 大厅公共实时对话面板 */}
        <div className={`lobby-chat-card ${mobileTab === 'rank' ? 'is-mobile-hidden' : ''}`}>
          <div className="leaderboard-header">
            <MessageCircle size={18} className="chat-title-icon" />
            <h3>大厅实时喊话</h3>
          </div>

          <div ref={lobbyChatBoxRef} className="chat-messages-box lobby-chat-scroll">
            {lobbyChats.length === 0 ? (
              <p className="chat-empty-hint">点击下方快捷语或输入文字，招呼大家上桌开战吧！</p>
            ) : (
              lobbyChats.map((msg) => {
                const isMe = msg.userId === me.userId;
                return (
                  <div key={msg.id} className={`chat-bubble-row ${isMe ? 'is-mine' : ''}`}>
                    <div className="chat-bubble-meta">
                      <span
                        className="chat-mini-lvl"
                        style={{ background: msg.badgeColor }}
                      >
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
            <span className="quick-phrases-label">快捷对话：</span>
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
              placeholder="输入对话，回车发送..."
              value={lobbyChatText}
              onChange={(e) => setLobbyChatText(e.target.value)}
            />
            <button type="submit" className="btn-arcade btn-chat-send" aria-label="发送大厅消息">
              <Send size={14} />
              <span>发送</span>
            </button>
          </form>
        </div>

        <div className={`leaderboard-card ${mobileTab === 'chat' ? 'is-mobile-hidden' : ''}`}>
          <div className="leaderboard-header">
            <Trophy size={18} className="trophy-icon" />
            <h3>红薯大厅积分风云榜</h3>
          </div>
          {leaderboard.length === 0 ? (
            <p className="leaderboard-empty">虚位以待，快去赢下第一局登上榜首！</p>
          ) : (
            <ul className="leaderboard-list">
              {leaderboard.map((item) => (
                <li
                  key={item.userId}
                  className={`leaderboard-row ${item.userId === me.userId ? 'is-me' : ''}`}
                >
                  <span className={`rank-num rank-${item.rank}`}>
                    {item.rank <= 3 ? <Crown size={14} /> : item.rank}
                  </span>
                  <div className="lb-user-info">
                    <span className="lb-name">{item.name}</span>
                    <span className="lb-level" style={{ color: item.badgeColor }}>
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
