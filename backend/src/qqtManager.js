'use strict';

const {
  QQT_ROWS,
  QQT_COLS,
  SPAWN_POINTS,
  QQT_MAPS,
  getQqtMapById,
  createArenaGrid,
  getPublicQqtMaps,
} = require('./qqtMaps');
const { LEVELS } = require('./levels');
const db = require('./db');

const TABLE_COUNT = 12;
const SEATS_PER_TABLE = 6;
const MATCH_DURATION_MS = 150 * 1000; // 单局 2分30秒
const SUDDEN_DEATH_LEFT_MS = 38 * 1000; // 最后 38 秒触发外围缩圈
const BUBBLE_FUSE_MS = 2500; // 糖泡 2.5 秒引爆
const FLAME_VISIBLE_MS = 480; // 水柱特效持续 480ms
const FLAME_LETHAL_MS = 320; // 水柱判定伤害窗口 320ms
const TRAPPED_DURATION_MS = 4500; // 困在糖泡中 4.5 秒（可被踩破或用针自救）
const SPECTATOR_TTL_MS = 15 * 1000;
const ROOM_HEARTBEAT_TTL_MS = 15 * 1000;

const ROLE_COLORS = [
  '#F43F5E', // 1号 绯红糖泡师
  '#3B82F6', // 2号 冰蓝糖泡师
  '#F59E0B', // 3号 琥珀糖泡师
  '#10B981', // 4号 翡翠糖泡师
  '#A855F7', // 5号 紫晶糖泡师
  '#EC4899', // 6号 樱粉糖泡师
];

const AI_BOT_PROFILES = [
  { name: '糖泡小霸王[AI]', level: 4, title: '眼疾手快', badgeColor: '#14B8A6' },
  { name: '包子铺掌柜[AI]', level: 5, title: '炉火纯青', badgeColor: '#6366F1' },
  { name: '冰晶飞毛腿[AI]', level: 3, title: '略有小成', badgeColor: '#10B981' },
  { name: '紫药水狂魔[AI]', level: 6, title: '出神入化', badgeColor: '#8B5CF6' },
  { name: '溜冰鞋猎手[AI]', level: 4, title: '眼疾手快', badgeColor: '#0EA5E9' },
];

// 生成从外圈向内螺旋收缩的缩圈坐标序列（保留中心 5x5 决战区）
function buildSpiralCollapseCells() {
  const result = [];
  const visited = Array.from({ length: QQT_ROWS }, () => Array(QQT_COLS).fill(false));
  let top = 0;
  let bottom = QQT_ROWS - 1;
  let left = 0;
  let right = QQT_COLS - 1;

  while (top <= bottom && left <= right) {
    if (bottom - top < 4 && right - left < 6) break;
    for (let c = left; c <= right; c += 1) {
      if (!visited[top][c]) {
        visited[top][c] = true;
        result.push([top, c]);
      }
    }
    top += 1;
    for (let r = top; r <= bottom; r += 1) {
      if (!visited[r][right]) {
        visited[r][right] = true;
        result.push([r, right]);
      }
    }
    right -= 1;
    if (top <= bottom) {
      for (let c = right; c >= left; c -= 1) {
        if (!visited[bottom][c]) {
          visited[bottom][c] = true;
          result.push([bottom, c]);
        }
      }
      bottom -= 1;
    }
    if (left <= right) {
      for (let r = bottom; r >= top; r -= 1) {
        if (!visited[r][left]) {
          visited[r][left] = true;
          result.push([r, left]);
        }
      }
      left += 1;
    }
  }
  return result;
}

const SPIRAL_CELLS = buildSpiralCollapseCells();

function rollPowerupItem(tileType) {
  const chance = tileType === 3 ? 0.8 : 0.5;
  if (Math.random() > chance) return null;

  const roll = Math.random();
  if (tileType === 3) {
    if (roll < 0.24) return 'bubble';
    if (roll < 0.48) return 'power';
    if (roll < 0.68) return 'speed';
    if (roll < 0.8) return 'maxpower';
    if (roll < 0.91) return 'needle';
    return 'shield';
  }
  if (roll < 0.34) return 'bubble';
  if (roll < 0.66) return 'power';
  if (roll < 0.89) return 'speed';
  if (roll < 0.94) return 'needle';
  if (roll < 0.97) return 'maxpower';
  return 'shield';
}

const DIR_VEC = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

class QqtRoomManager {
  constructor() {
    this.tables = new Map();
    this.userPresence = new Map();
    this.listeners = new Set();
    this.globalVersion = 1;
    this.botSeq = 1;

    for (let id = 1; id <= TABLE_COUNT; id += 1) {
      const defaultMap = QQT_MAPS[(id - 1) % QQT_MAPS.length];
      this.tables.set(id, {
        id,
        gameType: 'qqt',
        name: `${String(id).padStart(2, '0')}号桌`,
        status: 'waiting',
        mapId: defaultMap.id,
        seats: Array(SEATS_PER_TABLE).fill(null),
        spectators: new Map(),
        game: null,
        lastResult: null,
        logs: [],
        chats: [],
        chatSeq: 0,
        version: 1,
        eventSeq: 0,
      });
    }

    this.lastTickAt = Date.now();
    this.tickTimer = setInterval(() => {
      const now = Date.now();
      const dtSec = Math.min(0.12, Math.max(0.01, (now - this.lastTickAt) / 1000));
      this.lastTickAt = now;
      this.tick(now, dtSec).catch((err) => {
        console.error('[qqtManager] tick error:', err);
      });
    }, 50);
    if (this.tickTimer.unref) this.tickTimer.unref();
  }

  onBroadcast(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emitEvent(type, payload) {
    this.globalVersion += 1;
    const msg = {
      type,
      gameType: 'qqt',
      ts: Date.now(),
      version: this.globalVersion,
      ...payload,
    };
    for (const fn of this.listeners) {
      try {
        fn(msg);
      } catch (err) {
        console.error('[qqtManager] listener error:', err);
      }
    }
  }

  bumpTable(table, eventType = 'qqt_table_updated', extra = {}) {
    table.version += 1;
    this.emitEvent(eventType, { tableId: table.id, tableVersion: table.version, ...extra });
  }

  addTableLog(table, text, kind = 'info') {
    table.eventSeq += 1;
    table.logs.push({
      id: table.eventSeq,
      ts: Date.now(),
      kind,
      text,
    });
    if (table.logs.length > 30) {
      table.logs.splice(0, table.logs.length - 30);
    }
  }

  touchUser(profile) {
    if (!profile || !profile.userId) return;
    const uid = String(profile.userId);
    const prev = this.userPresence.get(uid) || {};
    this.userPresence.set(uid, {
      ...prev,
      userId: uid,
      name: profile.name,
      lastSeenAt: Date.now(),
    });

    for (const table of this.tables.values()) {
      for (const seat of table.seats) {
        if (seat && !seat.isBot && seat.userId === uid) {
          seat.name = profile.name;
          seat.points = profile.points;
          seat.level = profile.level;
          seat.title = profile.title;
          seat.badgeColor = profile.badgeColor;
          seat.wins = profile.wins;
        }
      }
      if (table.spectators.has(uid)) {
        const sp = table.spectators.get(uid);
        sp.name = profile.name;
        sp.level = profile.level;
        sp.title = profile.title;
        sp.badgeColor = profile.badgeColor;
      }
    }
  }

  touchTablePresence(userId, tableId, tabId = null) {
    if (!userId || tableId == null) return;
    const uid = String(userId);
    const table = this.tables.get(Number(tableId));
    if (!table) return;
    const now = Date.now();
    const cleanTab = tabId ? String(tabId) : null;

    for (const seat of table.seats) {
      if (seat && !seat.isBot && seat.userId === uid) {
        seat.lastRoomSeenAt = now;
        if (cleanTab) seat.tabId = cleanTab;
      }
    }
    if (table.spectators.has(uid)) {
      const sp = table.spectators.get(uid);
      sp.lastRoomSeenAt = now;
      if (cleanTab) sp.tabId = cleanTab;
    }
  }

  shouldEvictPresence(entry, now, options = {}) {
    if (!entry || entry.isBot) return false;
    const { onlyTabId = null, ifStaleMs = null, requireStaleMs = null } = options;
    const lastSeen = entry.lastRoomSeenAt || entry.joinedAt || 0;
    const age = now - lastSeen;

    if (requireStaleMs != null && age < requireStaleMs) {
      return false;
    }
    if (onlyTabId && entry.tabId && entry.tabId !== String(onlyTabId)) {
      if (ifStaleMs != null && age >= ifStaleMs) {
        return true;
      }
      return false;
    }
    return true;
  }

  tryAutoStartWaitingIfReady(table) {
    if (table.status !== 'waiting') return false;
    const seatedList = table.seats.filter(Boolean);
    const humanList = seatedList.filter((s) => !s.isBot);
    if (seatedList.length >= 2 && humanList.length >= 1 && seatedList.every((s) => s.ready)) {
      this.startMatch(table);
      return true;
    }
    return false;
  }

  async leaveAllForUser(userId, options = {}) {
    if (!userId) return { ok: true, removed: false };
    const uid = String(userId);
    const now = Date.now();
    let anyRemoved = false;

    for (const table of this.tables.values()) {
      let changed = false;
      let gameTransitioned = false;

      if (table.spectators.has(uid)) {
        const sp = table.spectators.get(uid);
        if (this.shouldEvictPresence(sp, now, options)) {
          table.spectators.delete(uid);
          changed = true;
          anyRemoved = true;
        }
      }

      for (let i = 0; i < SEATS_PER_TABLE; i += 1) {
        const seat = table.seats[i];
        if (seat && !seat.isBot && seat.userId === uid && this.shouldEvictPresence(seat, now, options)) {
          table.seats[i] = null;
          changed = true;
          anyRemoved = true;

          if (table.status === 'playing' && table.game) {
            const gp = table.game.players[uid];
            if (gp && gp.state !== 'dead') {
              gp.state = 'dead';
              gp.eliminatedAt = now;
              gp.eliminatedReason = '中途退出房间';
              this.addTableLog(table, `${seat.name} 退出了房间，视为淘汰`, 'warn');
            }
            const prevStatus = table.status;
            await this.checkGameCompletion(table, now);
            if (prevStatus !== table.status) {
              gameTransitioned = true;
            }
          } else {
            this.addTableLog(table, `${seat.name} 离开了房间`);
            this.cleanupBotsIfNoHumans(table);
            if (this.tryAutoStartWaitingIfReady(table)) {
              gameTransitioned = true;
            }
          }
        }
      }

      if (changed && !gameTransitioned) {
        this.bumpTable(table, 'qqt_player_left');
      }
    }

    return { ok: true, removed: anyRemoved };
  }

  findUserLocation(userId) {
    const uid = String(userId);
    for (const table of this.tables.values()) {
      for (let idx = 0; idx < SEATS_PER_TABLE; idx += 1) {
        const seat = table.seats[idx];
        if (seat && !seat.isBot && seat.userId === uid) {
          return { gameType: 'qqt', tableId: table.id, role: 'player', seatIndex: idx };
        }
      }
      if (table.spectators.has(uid)) {
        return { gameType: 'qqt', tableId: table.id, role: 'spectator', seatIndex: null };
      }
    }
    return null;
  }

  cleanupBotsIfNoHumans(table) {
    if (table.status !== 'waiting') return;
    const hasHuman = table.seats.some((s) => s && !s.isBot);
    if (!hasHuman) {
      for (let i = 0; i < SEATS_PER_TABLE; i += 1) {
        if (table.seats[i]?.isBot) {
          table.seats[i] = null;
        }
      }
    }
  }

  async leaveCurrentTablesExcept(userId, keepTableId = null) {
    const uid = String(userId);
    for (const table of this.tables.values()) {
      if (keepTableId != null && table.id === keepTableId) continue;
      let changed = false;
      for (let i = 0; i < SEATS_PER_TABLE; i += 1) {
        if (table.seats[i] && table.seats[i].userId === uid) {
          await this.leaveTable({ userId: uid, name: table.seats[i].name }, table.id);
          changed = true;
        }
      }
      if (!changed && table.spectators.has(uid)) {
        table.spectators.delete(uid);
        this.bumpTable(table, 'qqt_spectator_left');
      }
    }
  }

  async sitAtTable(profile, tableId, requestedSeat = null, tabId = null) {
    const table = this.tables.get(Number(tableId));
    if (!table) throw new Error('指定的红薯堂牌桌不存在');
    this.touchUser(profile);
    await this.leaveCurrentTablesExcept(profile.userId, table.id);

    const uid = String(profile.userId);
    const now = Date.now();
    const cleanTab = tabId ? String(tabId) : null;
    const existingSeatIdx = table.seats.findIndex((s) => s && s.userId === uid);
    if (existingSeatIdx >= 0) {
      table.seats[existingSeatIdx].lastRoomSeenAt = now;
      if (cleanTab) table.seats[existingSeatIdx].tabId = cleanTab;

      if (
        table.status === 'waiting' &&
        requestedSeat != null &&
        Number.isInteger(requestedSeat) &&
        requestedSeat >= 0 &&
        requestedSeat < SEATS_PER_TABLE &&
        !table.seats[requestedSeat]
      ) {
        const old = table.seats[existingSeatIdx];
        table.seats[existingSeatIdx] = null;
        old.seatIndex = requestedSeat;
        old.ready = false;
        old.lastRoomSeenAt = now;
        if (cleanTab) old.tabId = cleanTab;
        table.seats[requestedSeat] = old;
        this.addTableLog(table, `${profile.name} 换到了 ${requestedSeat + 1} 号座位`);
        this.bumpTable(table, 'qqt_seat_changed');
      }
      return {
        ok: true,
        joinedAs: 'player',
        seatIndex: table.seats.findIndex((s) => s && s.userId === uid),
        notice: null,
        table: this.serializeTableForUser(table, uid),
      };
    }

    if (table.status === 'playing') {
      table.spectators.set(uid, {
        userId: uid,
        name: profile.name,
        level: profile.level,
        title: profile.title,
        badgeColor: profile.badgeColor,
        joinedAt: now,
        lastRoomSeenAt: now,
        tabId: cleanTab,
      });
      this.bumpTable(table, 'qqt_spectator_joined');
      return {
        ok: true,
        joinedAs: 'spectator',
        blockedReason: 'playing',
        notice: `${table.name} 正在激战中，暂时不可入座，已为您自动切换至实时观战席！`,
        table: this.serializeTableForUser(table, uid),
      };
    }

    let targetSeat = -1;
    if (
      requestedSeat != null &&
      Number.isInteger(requestedSeat) &&
      requestedSeat >= 0 &&
      requestedSeat < SEATS_PER_TABLE &&
      !table.seats[requestedSeat]
    ) {
      targetSeat = requestedSeat;
    } else {
      targetSeat = table.seats.findIndex((s) => s === null);
    }

    if (targetSeat < 0) {
      table.spectators.set(uid, {
        userId: uid,
        name: profile.name,
        level: profile.level,
        title: profile.title,
        badgeColor: profile.badgeColor,
        joinedAt: now,
        lastRoomSeenAt: now,
        tabId: cleanTab,
      });
      this.bumpTable(table, 'qqt_spectator_joined');
      return {
        ok: true,
        joinedAs: 'spectator',
        blockedReason: 'full',
        notice: `${table.name} 座位已满（6/6）不可加入，已为您进入观战席！`,
        table: this.serializeTableForUser(table, uid),
      };
    }

    table.spectators.delete(uid);
    table.seats[targetSeat] = {
      seatIndex: targetSeat,
      userId: uid,
      name: profile.name,
      points: profile.points,
      level: profile.level,
      title: profile.title,
      badgeColor: profile.badgeColor,
      wins: profile.wins || 0,
      ready: false,
      isBot: false,
      joinedAt: now,
      lastRoomSeenAt: now,
      tabId: cleanTab,
    };
    this.addTableLog(table, `${profile.name} 坐下了 ${targetSeat + 1} 号座位`);
    this.bumpTable(table, 'qqt_player_sat');

    return {
      ok: true,
      joinedAs: 'player',
      seatIndex: targetSeat,
      notice: null,
      table: this.serializeTableForUser(table, uid),
    };
  }

  async spectateTable(profile, tableId, tabId = null) {
    const table = this.tables.get(Number(tableId));
    if (!table) throw new Error('指定的红薯堂牌桌不存在');
    this.touchUser(profile);
    await this.leaveCurrentTablesExcept(profile.userId, table.id);

    const uid = String(profile.userId);
    const now = Date.now();
    const cleanTab = tabId ? String(tabId) : null;
    const seatIdx = table.seats.findIndex((s) => s && s.userId === uid);
    if (seatIdx >= 0 && table.status === 'waiting') {
      table.seats[seatIdx] = null;
      this.cleanupBotsIfNoHumans(table);
    }
    if (seatIdx < 0 || table.status === 'waiting') {
      table.spectators.set(uid, {
        userId: uid,
        name: profile.name,
        level: profile.level,
        title: profile.title,
        badgeColor: profile.badgeColor,
        joinedAt: now,
        lastRoomSeenAt: now,
        tabId: cleanTab,
      });
      if (!this.tryAutoStartWaitingIfReady(table)) {
        this.bumpTable(table, 'qqt_spectator_joined');
      }
    }
    return {
      ok: true,
      table: this.serializeTableForUser(table, uid),
    };
  }

  async quickJoin(profile, tabId = null) {
    this.touchUser(profile);
    // 优先加入已有真人等待的牌桌，其次空桌
    let candidate = null;
    for (const t of this.tables.values()) {
      if (t.status !== 'waiting') continue;
      const seated = t.seats.filter(Boolean).length;
      if (seated >= SEATS_PER_TABLE) continue;
      const humanCount = t.seats.filter((s) => s && !s.isBot).length;
      if (humanCount > 0) {
        candidate = t;
        break;
      }
      if (!candidate) candidate = t;
    }
    if (!candidate) {
      candidate = this.tables.get(1);
    }
    return this.sitAtTable(profile, candidate.id, null, tabId);
  }

  async leaveTable(profile, tableId, tabId = null) {
    const uid = String(profile.userId);
    await this.leaveAllForUser(uid, tabId ? { onlyTabId: tabId, ifStaleMs: 4000 } : {});

    const table = this.tables.get(Number(tableId));
    if (!table) return { ok: true };

    let changed = false;
    const seatIdx = table.seats.findIndex((s) => s && s.userId === uid);
    if (seatIdx >= 0) {
      const leavingSeat = table.seats[seatIdx];
      table.seats[seatIdx] = null;
      changed = true;

      if (table.status === 'playing' && table.game) {
        const gp = table.game.players[uid];
        if (gp && gp.state !== 'dead') {
          gp.state = 'dead';
          gp.eliminatedAt = Date.now();
          gp.eliminatedReason = '中途离开牌桌';
          this.addTableLog(table, `${leavingSeat.name} 离开牌桌，视为淘汰`, 'warn');
          await this.checkGameCompletion(table, Date.now());
        }
      } else {
        this.addTableLog(table, `${leavingSeat.name} 离开了座位`);
        this.cleanupBotsIfNoHumans(table);
        this.tryAutoStartWaitingIfReady(table);
      }
    }

    if (table.spectators.has(uid)) {
      table.spectators.delete(uid);
      changed = true;
    }

    if (changed) {
      this.bumpTable(table, 'qqt_player_left');
    }
    return { ok: true };
  }

  addBot(profile, tableId, requestedSeat = null) {
    const table = this.tables.get(Number(tableId));
    if (!table) throw new Error('牌桌不存在');
    if (table.status !== 'waiting') throw new Error('对局已开始，无法添加AI陪练');

    const uid = String(profile.userId);
    this.touchTablePresence(uid, table.id);
    const isSeated = table.seats.some((s) => s && s.userId === uid);
    if (!isSeated) throw new Error('请先入座后再添加AI陪练');

    let targetSeat = -1;
    if (
      requestedSeat != null &&
      Number.isInteger(requestedSeat) &&
      requestedSeat >= 0 &&
      requestedSeat < SEATS_PER_TABLE &&
      !table.seats[requestedSeat]
    ) {
      targetSeat = requestedSeat;
    } else {
      targetSeat = table.seats.findIndex((s) => s === null);
    }

    if (targetSeat < 0) throw new Error('当前牌桌已满（6/6）');

    const usedNames = new Set(table.seats.filter(Boolean).map((s) => s.name));
    const tpl =
      AI_BOT_PROFILES.find((b) => !usedNames.has(b.name)) ||
      AI_BOT_PROFILES[this.botSeq % AI_BOT_PROFILES.length];
    const botId = `qqt_bot_${table.id}_${targetSeat}_${this.botSeq++}`;

    table.seats[targetSeat] = {
      seatIndex: targetSeat,
      userId: botId,
      name: tpl.name,
      points: 500,
      level: tpl.level,
      title: tpl.title,
      badgeColor: tpl.badgeColor,
      wins: 8,
      ready: true,
      isBot: true,
      autoSpawned: false,
      joinedAt: Date.now(),
    };

    this.addTableLog(table, `${profile.name} 邀请了 ${tpl.name} 入座 ${targetSeat + 1} 号位`);
    this.bumpTable(table, 'qqt_bot_added');
    return {
      ok: true,
      table: this.serializeTableForUser(table, uid),
    };
  }

  removeBot(profile, tableId, seatIndex) {
    const table = this.tables.get(Number(tableId));
    if (!table) throw new Error('牌桌不存在');
    if (table.status !== 'waiting') throw new Error('对局中无法移除AI');

    const uid = String(profile.userId);
    this.touchTablePresence(uid, table.id);
    const isSeated = table.seats.some((s) => s && s.userId === uid);
    if (!isSeated) throw new Error('仅在座玩家可管理AI席位');

    const seat = table.seats[Number(seatIndex)];
    if (!seat || !seat.isBot) throw new Error('该座位不是AI陪练');

    table.seats[Number(seatIndex)] = null;
    this.addTableLog(table, `已移除 ${seat.name}`);
    this.bumpTable(table, 'qqt_bot_removed');
    return {
      ok: true,
      table: this.serializeTableForUser(table, uid),
    };
  }

  selectMap(profile, tableId, mapId) {
    const table = this.tables.get(Number(tableId));
    if (!table) throw new Error('牌桌不存在');
    if (table.status !== 'waiting') throw new Error('对局中不可切换地图');
    const uid = String(profile.userId);
    this.touchTablePresence(uid, table.id);
    if (!table.seats.some((s) => s && s.userId === uid)) {
      throw new Error('仅在座玩家可切换地图');
    }
    const nextMap = getQqtMapById(mapId);
    table.mapId = nextMap.id;
    this.addTableLog(table, `${profile.name} 将地图切换为【${nextMap.name}】`);
    this.bumpTable(table, 'qqt_map_changed');
    return {
      ok: true,
      table: this.serializeTableForUser(table, uid),
    };
  }

  async toggleReady(profile, tableId, explicitReady = null) {
    const table = this.tables.get(Number(tableId));
    if (!table) throw new Error('牌桌不存在');
    if (table.status !== 'waiting') throw new Error('对局已经开始');
    const uid = String(profile.userId);
    this.touchTablePresence(uid, table.id);
    const seat = table.seats.find((s) => s && s.userId === uid);
    if (!seat) throw new Error('请先坐下再准备');

    seat.ready = typeof explicitReady === 'boolean' ? explicitReady : !seat.ready;
    this.addTableLog(table, `${seat.name} ${seat.ready ? '已准备' : '取消了准备'}`);

    const seatedList = table.seats.filter(Boolean);
    const humanList = seatedList.filter((s) => !s.isBot);
    const allReady = humanList.length >= 1 && seatedList.every((s) => s.ready);

    if (allReady) {
      // 若仅 1 名真人且未手动添加任何 AI 陪练，自动补充 2 名临时 AI 糖泡对手，确保单人也能畅快开战！
      if (seatedList.length === 1) {
        let added = 0;
        for (let i = 0; i < SEATS_PER_TABLE && added < 2; i += 1) {
          if (!table.seats[i]) {
            const tpl = AI_BOT_PROFILES[(this.botSeq + added) % AI_BOT_PROFILES.length];
            table.seats[i] = {
              seatIndex: i,
              userId: `qqt_autobot_${table.id}_${i}_${this.botSeq++}`,
              name: tpl.name,
              points: 450,
              level: tpl.level,
              title: tpl.title,
              badgeColor: tpl.badgeColor,
              wins: 5,
              ready: true,
              isBot: true,
              autoSpawned: true,
              joinedAt: Date.now(),
            };
            added += 1;
          }
        }
      }
      this.startMatch(table);
    } else {
      this.bumpTable(table, 'qqt_ready_changed');
    }

    return {
      ok: true,
      table: this.serializeTableForUser(table, uid),
    };
  }

  sendQuickChat(profile, tableId, rawText) {
    const table = this.tables.get(Number(tableId));
    if (!table) throw new Error('牌桌不存在');
    this.touchUser(profile);
    const clean = String(rawText || '').trim().slice(0, 80);
    if (!clean) throw new Error('消息不能为空');

    const uid = String(profile.userId);
    this.touchTablePresence(uid, table.id);
    const seatIdx = table.seats.findIndex((s) => s && s.userId === uid);
    table.chatSeq += 1;
    const msg = {
      id: table.chatSeq,
      ts: Date.now(),
      userId: uid,
      name: profile.name,
      level: profile.level,
      title: profile.title,
      badgeColor: profile.badgeColor,
      role: seatIdx >= 0 ? 'player' : 'spectator',
      seatIndex: seatIdx >= 0 ? seatIdx : null,
      tableId: table.id,
      text: clean,
    };
    table.chats.push(msg);
    if (table.chats.length > 40) {
      table.chats.splice(0, table.chats.length - 40);
    }
    this.bumpTable(table, 'qqt_chat_sent');
    return {
      ok: true,
      table: this.serializeTableForUser(table, uid),
    };
  }

  startMatch(table) {
    const now = Date.now();
    const mapDef = getQqtMapById(table.mapId);
    const grid = createArenaGrid(mapDef);
    const matchUid = `qqt_${table.id}_${now}_${Math.random().toString(36).slice(2, 7)}`;

    const players = {};
    const seatedPlayers = table.seats.filter(Boolean);

    for (const seat of seatedPlayers) {
      const sp = SPAWN_POINTS[seat.seatIndex % SPAWN_POINTS.length];
      players[seat.userId] = {
        userId: seat.userId,
        name: seat.name,
        level: seat.level,
        title: seat.title,
        badgeColor: seat.badgeColor,
        roleColor: ROLE_COLORS[seat.seatIndex % ROLE_COLORS.length],
        seatIndex: seat.seatIndex,
        isBot: Boolean(seat.isBot),
        x: sp.c + 0.5,
        y: sp.r + 0.5,
        dir: null,
        facing: sp.r === 0 ? 'down' : 'up',
        state: 'normal', // 'normal' | 'trapped' | 'dead'
        trappedAt: 0,
        trappedUntil: 0,
        trappedBy: null,
        eliminatedAt: 0,
        eliminatedReason: null,
        maxBubbles: 1,
        activeBubbles: 0,
        power: 1,
        speedLevel: 1,
        needles: 1, // 开局赠送 1 根救命针
        shieldUntil: now + 2400, // 开局 2.4s 出生保护罩
        kos: 0,
        itemsPicked: 0,
        blocksBroken: 0,
        aiNextThinkAt: now + 350 + Math.floor(Math.random() * 250),
        aiTargetCell: null,
      };
    }

    table.status = 'playing';
    table.game = {
      matchUid,
      mapId: mapDef.id,
      mapName: mapDef.name,
      theme: mapDef.theme,
      rows: QQT_ROWS,
      cols: QQT_COLS,
      startedAt: now,
      endsAt: now + MATCH_DURATION_MS,
      participantCount: seatedPlayers.length,
      grid,
      bubbles: [],
      flames: [],
      items: [],
      bubbleSeq: 1,
      itemSeq: 1,
      collapseIdx: 0,
      nextCollapseAt: now + (MATCH_DURATION_MS - SUDDEN_DEATH_LEFT_MS),
      settling: false,
      players,
    };

    this.addTableLog(
      table,
      `红薯堂开战！地图【${mapDef.name}】（${seatedPlayers.length}人混战），开局赠送 1 根救命针！`,
      'start'
    );
    this.bumpTable(table, 'qqt_game_started');
  }

  isCellBlockedForPlayer(game, player, r, c) {
    if (r < 0 || r >= QQT_ROWS || c < 0 || c >= QQT_COLS) return true;
    const tile = game.grid[r][c];
    if (tile !== 0) return true;
    const bubble = game.bubbles.find((b) => b.r === r && b.c === c);
    if (bubble && !bubble.passIds.includes(player.userId)) {
      return true;
    }
    return false;
  }

  getPlayerSpeed(player) {
    if (player.state === 'trapped') return 0.78;
    if (player.state !== 'normal') return 0;
    return 3.7 + (player.speedLevel - 1) * 0.44;
  }

  /**
   * 带经典 QQ堂 自动滑拐角辅助的平滑网格碰撞移动
   */
  movePlayerWithSlide(game, player, dir, dtSec) {
    if (!dir || !DIR_VEC[dir] || player.state === 'dead') return;
    player.facing = dir;
    const speed = this.getPlayerSpeed(player);
    const step = speed * dtSec;
    const [dx, dy] = DIR_VEC[dir];
    const radius = 0.34;
    const slideSpeed = step * 0.92;

    if (dx !== 0) {
      const nextX = Math.max(radius, Math.min(QQT_COLS - radius, player.x + dx * step));
      const checkCol = dx > 0 ? Math.floor(nextX + radius) : Math.floor(nextX - radius);
      const topRow = Math.floor(player.y - radius + 0.001);
      const botRow = Math.floor(player.y + radius - 0.001);

      const topBlocked = this.isCellBlockedForPlayer(game, player, topRow, checkCol);
      const botBlocked = this.isCellBlockedForPlayer(game, player, botRow, checkCol);

      if (!topBlocked && !botBlocked) {
        player.x = nextX;
      } else {
        // 贴墙吸附 + 单侧被挡时自动向通畅格中心丝滑拐弯
        player.x = dx > 0 ? checkCol - radius - 0.001 : checkCol + 1 + radius + 0.001;
        if (topBlocked && !botBlocked) {
          const targetY = botRow + 0.5;
          player.y += Math.min(slideSpeed, Math.max(0, targetY - player.y));
        } else if (botBlocked && !topBlocked) {
          const targetY = topRow + 0.5;
          player.y -= Math.min(slideSpeed, Math.max(0, player.y - targetY));
        }
      }
    } else if (dy !== 0) {
      const nextY = Math.max(radius, Math.min(QQT_ROWS - radius, player.y + dy * step));
      const checkRow = dy > 0 ? Math.floor(nextY + radius) : Math.floor(nextY - radius);
      const leftCol = Math.floor(player.x - radius + 0.001);
      const rightCol = Math.floor(player.x + radius - 0.001);

      const leftBlocked = this.isCellBlockedForPlayer(game, player, checkRow, leftCol);
      const rightBlocked = this.isCellBlockedForPlayer(game, player, checkRow, rightCol);

      if (!leftBlocked && !rightBlocked) {
        player.y = nextY;
      } else {
        player.y = dy > 0 ? checkRow - radius - 0.001 : checkRow + 1 + radius + 0.001;
        if (leftBlocked && !rightBlocked) {
          const targetX = rightCol + 0.5;
          player.x += Math.min(slideSpeed, Math.max(0, targetX - player.x));
        } else if (rightBlocked && !leftBlocked) {
          const targetX = leftCol + 0.5;
          player.x -= Math.min(slideSpeed, Math.max(0, player.x - targetX));
        }
      }
    }

    this.refreshBubblePassIds(game, player);
  }

  refreshBubblePassIds(game, player) {
    const radius = 0.34;
    for (const b of game.bubbles) {
      const idx = b.passIds.indexOf(player.userId);
      if (idx >= 0) {
        const overlaps =
          player.x + radius > b.c &&
          player.x - radius < b.c + 1 &&
          player.y + radius > b.r &&
          player.y - radius < b.r + 1;
        if (!overlaps) {
          b.passIds.splice(idx, 1);
        }
      }
    }
  }

  placeSugarBubble(table, player, now) {
    const game = table.game;
    if (!game || !player || player.state !== 'normal') return false;

    const liveOwned = game.bubbles.filter((b) => b.ownerId === player.userId).length;
    player.activeBubbles = liveOwned;
    if (liveOwned >= player.maxBubbles) return false;

    const r = Math.max(0, Math.min(QQT_ROWS - 1, Math.floor(player.y)));
    const c = Math.max(0, Math.min(QQT_COLS - 1, Math.floor(player.x)));
    if (game.grid[r][c] !== 0) return false;
    if (game.bubbles.some((b) => b.r === r && b.c === c)) return false;

    // 当前踩在该格上的所有玩家均可先走出该糖泡
    const passIds = [];
    const radius = 0.36;
    for (const p of Object.values(game.players)) {
      if (p.state === 'dead') continue;
      const overlaps =
        p.x + radius > c && p.x - radius < c + 1 && p.y + radius > r && p.y - radius < r + 1;
      if (overlaps) passIds.push(p.userId);
    }

    game.bubbles.push({
      id: game.bubbleSeq++,
      r,
      c,
      ownerId: player.userId,
      color: player.roleColor,
      power: player.power,
      placedAt: now,
      explodeAt: now + BUBBLE_FUSE_MS,
      passIds,
    });
    player.activeBubbles = liveOwned + 1;
    return true;
  }

  useRescueNeedle(table, player, now) {
    const game = table.game;
    if (!game || !player) return false;
    if (player.state !== 'trapped' || player.needles <= 0) return false;

    player.needles -= 1;
    player.state = 'normal';
    player.trappedAt = 0;
    player.trappedUntil = 0;
    player.trappedBy = null;
    player.shieldUntil = now + 1500;
    this.addTableLog(table, `${player.name} 使用【救命针】戳破糖泡极限自救！`, 'start');
    return true;
  }

  handlePlayerInput(profile, tableId, payload = {}) {
    const table = this.tables.get(Number(tableId));
    if (!table || table.status !== 'playing' || !table.game) {
      return { ok: false };
    }
    const uid = String(profile.userId);
    this.touchTablePresence(uid, table.id);
    const player = table.game.players[uid];
    if (!player || player.isBot || player.state === 'dead') {
      return { ok: false };
    }

    const now = Date.now();
    if ('dir' in payload) {
      const d = payload.dir;
      player.dir = d && DIR_VEC[d] ? d : null;
      if (player.dir) player.facing = player.dir;
    }

    // 校验并融合客户端平滑预测坐标（防穿墙与超速校验，兼顾 HTTP/WS 零延迟拐弯手感）
    if (Number.isFinite(payload.x) && Number.isFinite(payload.y)) {
      const cx = Number(payload.x);
      const cy = Number(payload.y);
      const dist = Math.hypot(cx - player.x, cy - player.y);
      const maxTolerance = player.state === 'trapped' ? 0.45 : 1.35;
      const tr = Math.floor(cy);
      const tc = Math.floor(cx);
      if (
        dist <= maxTolerance &&
        cx >= 0.32 &&
        cx <= QQT_COLS - 0.32 &&
        cy >= 0.32 &&
        cy <= QQT_ROWS - 0.32 &&
        !this.isCellBlockedForPlayer(table.game, player, tr, tc)
      ) {
        player.x = cx;
        player.y = cy;
        this.refreshBubblePassIds(table.game, player);
      }
    }

    let acted = false;
    if (payload.placeBomb) {
      acted = this.placeSugarBubble(table, player, now) || acted;
    }
    if (payload.useNeedle) {
      acted = this.useRescueNeedle(table, player, now) || acted;
    }

    if (acted) {
      this.bumpTable(table, 'qqt_action');
    }
    return {
      ok: true,
      table: this.serializeTableForUser(table, uid),
    };
  }

  detonateBubblesChain(table, initialBubbles, now) {
    const game = table.game;
    const queue = [...initialBubbles];
    const explodedIds = new Set(queue.map((b) => b.id));
    const cratesToBreak = new Map(); // "r,c" -> { r, c, tileType, ownerId }

    while (queue.length > 0) {
      const b = queue.shift();
      const owner = game.players[b.ownerId];
      if (owner) {
        owner.activeBubbles = Math.max(0, owner.activeBubbles - 1);
      }

      this.spawnFlameCell(game, b.r, b.c, b.ownerId, b.color, now);

      const dirs = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];

      for (const [dr, dc] of dirs) {
        for (let step = 1; step <= b.power; step += 1) {
          const nr = b.r + dr * step;
          const nc = b.c + dc * step;
          if (nr < 0 || nr >= QQT_ROWS || nc < 0 || nc >= QQT_COLS) break;

          const tile = game.grid[nr][nc];
          if (tile === 1 || tile === 9) {
            break; // 硬墙阻挡水柱
          }

          // 检查是否引爆路径上的其他糖泡（经典连锁爆炸！）
          const otherBubble = game.bubbles.find(
            (ob) => ob.r === nr && ob.c === nc && !explodedIds.has(ob.id)
          );
          if (otherBubble) {
            explodedIds.add(otherBubble.id);
            queue.push(otherBubble);
          }

          if (tile === 2 || tile === 3) {
            const key = `${nr},${nc}`;
            if (!cratesToBreak.has(key)) {
              cratesToBreak.set(key, { r: nr, c: nc, tileType: tile, ownerId: b.ownerId });
            }
            this.spawnFlameCell(game, nr, nc, b.ownerId, b.color, now);
            break; // 软砖吸收本次方向剩余水柱
          }

          this.spawnFlameCell(game, nr, nc, b.ownerId, b.color, now);
        }
      }
    }

    // 移除所有已引爆的糖泡
    game.bubbles = game.bubbles.filter((b) => !explodedIds.has(b.id));
    for (const p of Object.values(game.players)) {
      p.activeBubbles = game.bubbles.filter((b) => b.ownerId === p.userId).length;
    }

    // 结算软砖销毁与道具掉落
    for (const crate of cratesToBreak.values()) {
      game.grid[crate.r][crate.c] = 0;
      const breaker = game.players[crate.ownerId];
      if (breaker) breaker.blocksBroken += 1;

      const droppedType = rollPowerupItem(crate.tileType);
      if (droppedType) {
        game.items = game.items.filter((it) => !(it.r === crate.r && it.c === crate.c));
        game.items.push({
          id: game.itemSeq++,
          r: crate.r,
          c: crate.c,
          type: droppedType,
          spawnedAt: now,
        });
      }
    }
  }

  spawnFlameCell(game, r, c, ownerId, color, now) {
    // 炸毁地面上已存在超过 450ms 的旧道具（刚从箱子炸出的新道具受保护不被同次爆炸销毁）
    game.items = game.items.filter(
      (it) => !(it.r === r && it.c === c && now - it.spawnedAt > 450)
    );

    const existing = game.flames.find((f) => f.r === r && f.c === c);
    if (existing) {
      existing.ownerId = ownerId;
      existing.color = color;
      existing.lethalUntil = now + FLAME_LETHAL_MS;
      existing.expiresAt = now + FLAME_VISIBLE_MS;
    } else {
      game.flames.push({
        r,
        c,
        ownerId,
        color,
        lethalUntil: now + FLAME_LETHAL_MS,
        expiresAt: now + FLAME_VISIBLE_MS,
      });
    }
  }

  /**
   * 智能 AI 糖泡机器人决策（危险区预测 + 安全逃生校验 + 追击踩泡 + 捡道具发育）
   */
  buildDangerMatrix(game, now, extraBubble = null) {
    const danger = Array.from({ length: QQT_ROWS }, () => Array(QQT_COLS).fill(false));

    for (const f of game.flames) {
      if (now < f.lethalUntil) {
        danger[f.r][f.c] = true;
      }
    }

    const allBubbles = extraBubble ? [...game.bubbles, extraBubble] : game.bubbles;
    for (const b of allBubbles) {
      danger[b.r][b.c] = true;
      const dirs = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (const [dr, dc] of dirs) {
        for (let s = 1; s <= b.power; s += 1) {
          const nr = b.r + dr * s;
          const nc = b.c + dc * s;
          if (nr < 0 || nr >= QQT_ROWS || nc < 0 || nc >= QQT_COLS) break;
          const t = game.grid[nr][nc];
          if (t === 1 || t === 9) break;
          danger[nr][nc] = true;
          if (t === 2 || t === 3) break;
        }
      }
    }
    return danger;
  }

  canBotEscapeIfBombPlaced(game, bot, r, c, now) {
    const hypothetical = { r, c, power: bot.power };
    const danger = this.buildDangerMatrix(game, now, hypothetical);
    const visited = Array.from({ length: QQT_ROWS }, () => Array(QQT_COLS).fill(false));
    const q = [[r, c, 0]];
    visited[r][c] = true;

    while (q.length > 0) {
      const [cr, cc, dist] = q.shift();
      if (!danger[cr][cc] && dist > 0) {
        return true;
      }
      if (dist >= 6) continue;
      for (const [dr, dc] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const nr = cr + dr;
        const nc = cc + dc;
        if (nr < 0 || nr >= QQT_ROWS || nc < 0 || nc >= QQT_COLS) continue;
        if (visited[nr][nc]) continue;
        if (game.grid[nr][nc] !== 0) continue;
        if (game.bubbles.some((b) => b.r === nr && b.c === nc)) continue;
        visited[nr][nc] = true;
        q.push([nr, nc, dist + 1]);
      }
    }
    return false;
  }

  updateBotBrain(table, bot, now) {
    const game = table.game;
    if (bot.state === 'dead') return;

    // 若被困在糖泡且持有救命针，反应 650ms 后果断自救！
    if (bot.state === 'trapped') {
      if (bot.needles > 0 && now - bot.trappedAt >= 650) {
        this.useRescueNeedle(table, bot, now);
      }
      return;
    }

    // 已经选定相邻目标格时，先精确走到该格中心，防止在拐角卡住
    if (bot.aiTargetCell) {
      const [tr, tc] = bot.aiTargetCell;
      const tx = tc + 0.5;
      const ty = tr + 0.5;
      const dx = tx - bot.x;
      const dy = ty - bot.y;
      if (Math.hypot(dx, dy) <= 0.14 || this.isCellBlockedForPlayer(game, bot, tr, tc)) {
        bot.x = Math.hypot(dx, dy) <= 0.14 ? tx : bot.x;
        bot.y = Math.hypot(dx, dy) <= 0.14 ? ty : bot.y;
        bot.aiTargetCell = null;
        bot.dir = null;
      } else if (Math.abs(dx) >= Math.abs(dy)) {
        bot.dir = dx > 0 ? 'right' : 'left';
        return;
      } else {
        bot.dir = dy > 0 ? 'down' : 'up';
        return;
      }
    }

    if (now < bot.aiNextThinkAt) return;
    bot.aiNextThinkAt = now + 110;

    const br = Math.max(0, Math.min(QQT_ROWS - 1, Math.floor(bot.y)));
    const bc = Math.max(0, Math.min(QQT_COLS - 1, Math.floor(bot.x)));
    const danger = this.buildDangerMatrix(game, now, null);

    const stepOptions = [
      { dir: 'up', dr: -1, dc: 0 },
      { dir: 'down', dr: 1, dc: 0 },
      { dir: 'left', dr: 0, dc: -1 },
      { dir: 'right', dr: 0, dc: 1 },
    ];

    // 1. 当前格处于爆炸危险区：BFS 寻找最近安全格逃生
    if (danger[br][bc]) {
      const visited = Array.from({ length: QQT_ROWS }, () => Array(QQT_COLS).fill(false));
      const queue = [];
      visited[br][bc] = true;

      for (const opt of stepOptions) {
        const nr = br + opt.dr;
        const nc = bc + opt.dc;
        if (!this.isCellBlockedForPlayer(game, bot, nr, nc)) {
          visited[nr][nc] = true;
          queue.push({ r: nr, c: nc, firstCell: [nr, nc], firstDir: opt.dir, dist: 1 });
        }
      }

      while (queue.length > 0) {
        const cur = queue.shift();
        if (!danger[cur.r][cur.c]) {
          bot.aiTargetCell = cur.firstCell;
          bot.dir = cur.firstDir;
          return;
        }
        if (cur.dist >= 8) continue;
        for (const opt of stepOptions) {
          const nr = cur.r + opt.dr;
          const nc = cur.c + opt.dc;
          if (nr < 0 || nr >= QQT_ROWS || nc < 0 || nc >= QQT_COLS) continue;
          if (visited[nr][nc]) continue;
          if (this.isCellBlockedForPlayer(game, bot, nr, nc)) continue;
          visited[nr][nc] = true;
          queue.push({
            r: nr,
            c: nc,
            firstCell: cur.firstCell,
            firstDir: cur.firstDir,
            dist: cur.dist + 1,
          });
        }
      }
      return;
    }

    // 2. 当前处于安全格：判断是否贴近被困对手、软砖或活人对手，满足安全逃生条件则放糖泡！
    const rivals = Object.values(game.players).filter(
      (p) => p.userId !== bot.userId && p.state !== 'dead'
    );

    const nearCrate = stepOptions.some((opt) => {
      const nr = br + opt.dr;
      const nc = bc + opt.dc;
      return nr >= 0 && nr < QQT_ROWS && nc >= 0 && nc < QQT_COLS && (game.grid[nr][nc] === 2 || game.grid[nr][nc] === 3);
    });

    const nearNormalRival = rivals.some(
      (rv) =>
        rv.state === 'normal' &&
        ((Math.floor(rv.y) === br && Math.abs(Math.floor(rv.x) - bc) <= bot.power) ||
          (Math.floor(rv.x) === bc && Math.abs(Math.floor(rv.y) - br) <= bot.power))
    );

    if ((nearNormalRival || nearCrate) && bot.activeBubbles < bot.maxBubbles) {
      if (this.canBotEscapeIfBombPlaced(game, bot, br, bc, now)) {
        this.placeSugarBubble(table, bot, now);
        return;
      }
    }

    // 3. BFS 寻路：优先冲过去踩爆被困糖泡对手 > 拾取地面道具 > 靠近对手或软砖
    const trappedCells = new Set(
      rivals.filter((r) => r.state === 'trapped').map((r) => `${Math.floor(r.y)},${Math.floor(r.x)}`)
    );
    const itemCells = new Set(game.items.map((it) => `${it.r},${it.c}`));
    const rivalCells = new Set(rivals.map((r) => `${Math.floor(r.y)},${Math.floor(r.x)}`));

    const visited = Array.from({ length: QQT_ROWS }, () => Array(QQT_COLS).fill(false));
    visited[br][bc] = true;
    const queue = [];

    const shuffledOpts = stepOptions.slice().sort(() => Math.random() - 0.5);
    for (const opt of shuffledOpts) {
      const nr = br + opt.dr;
      const nc = bc + opt.dc;
      if (!this.isCellBlockedForPlayer(game, bot, nr, nc) && !danger[nr][nc]) {
        visited[nr][nc] = true;
        queue.push({ r: nr, c: nc, firstCell: [nr, nc], firstDir: opt.dir, dist: 1 });
      }
    }

    let fallbackMove = queue[0] || null;

    while (queue.length > 0) {
      const cur = queue.shift();
      const key = `${cur.r},${cur.c}`;
      if (trappedCells.has(key) || itemCells.has(key)) {
        bot.aiTargetCell = cur.firstCell;
        bot.dir = cur.firstDir;
        return;
      }
      const touchesCrate = stepOptions.some((o) => {
        const ar = cur.r + o.dr;
        const ac = cur.c + o.dc;
        return ar >= 0 && ar < QQT_ROWS && ac >= 0 && ac < QQT_COLS && (game.grid[ar][ac] === 2 || game.grid[ar][ac] === 3);
      });
      if (touchesCrate || rivalCells.has(key)) {
        if (!fallbackMove || cur.dist <= 4) {
          bot.aiTargetCell = cur.firstCell;
          bot.dir = cur.firstDir;
          return;
        }
      }

      if (cur.dist >= 10) continue;
      for (const opt of shuffledOpts) {
        const nr = cur.r + opt.dr;
        const nc = cur.c + opt.dc;
        if (nr < 0 || nr >= QQT_ROWS || nc < 0 || nc >= QQT_COLS) continue;
        if (visited[nr][nc] || danger[nr][nc]) continue;
        if (this.isCellBlockedForPlayer(game, bot, nr, nc)) continue;
        visited[nr][nc] = true;
        queue.push({
          r: nr,
          c: nc,
          firstCell: cur.firstCell,
          firstDir: cur.firstDir,
          dist: cur.dist + 1,
        });
      }
    }

    if (fallbackMove) {
      bot.aiTargetCell = fallbackMove.firstCell;
      bot.dir = fallbackMove.firstDir;
    } else {
      bot.dir = null;
    }
  }

  async tick(now, dtSec) {
    // 1. 清理已退出房间或断线的观众与真人座位（基于房间级心跳，不受大厅轮询影响）
    for (const table of this.tables.values()) {
      for (const [uid, sp] of table.spectators.entries()) {
        const lastRoomSeen = sp.lastRoomSeenAt || sp.joinedAt || 0;
        if (now - lastRoomSeen > SPECTATOR_TTL_MS) {
          table.spectators.delete(uid);
          this.bumpTable(table, 'qqt_spectator_timeout');
        }
      }
      if (table.status === 'waiting') {
        let removedHuman = false;
        for (let i = 0; i < SEATS_PER_TABLE; i += 1) {
          const seat = table.seats[i];
          if (seat && !seat.isBot) {
            const lastRoomSeen = seat.lastRoomSeenAt || seat.joinedAt || 0;
            if (now - lastRoomSeen > ROOM_HEARTBEAT_TTL_MS) {
              table.seats[i] = null;
              this.addTableLog(table, `${seat.name} 已离开房间，自动释放座位`);
              removedHuman = true;
            }
          }
        }
        if (removedHuman) {
          this.cleanupBotsIfNoHumans(table);
          if (!this.tryAutoStartWaitingIfReady(table)) {
            this.bumpTable(table, 'qqt_seat_timeout');
          }
        }
      } else if (table.status === 'playing' && table.game && !table.game.settling) {
        let removedPlayingHuman = false;
        for (let i = 0; i < SEATS_PER_TABLE; i += 1) {
          const seat = table.seats[i];
          if (seat && !seat.isBot) {
            const lastRoomSeen = seat.lastRoomSeenAt || seat.joinedAt || 0;
            if (now - lastRoomSeen > ROOM_HEARTBEAT_TTL_MS) {
              table.seats[i] = null;
              removedPlayingHuman = true;
              const gp = table.game.players[seat.userId];
              if (gp && gp.state !== 'dead') {
                gp.state = 'dead';
                gp.eliminatedAt = now;
                gp.eliminatedReason = '离线退出房间';
              }
              this.addTableLog(table, `${seat.name} 已离线，自动释放房间座位`, 'warn');
            }
          }
        }
        if (removedPlayingHuman) {
          await this.checkGameCompletion(table, now);
          if (table.status === 'playing') {
            this.bumpTable(table, 'qqt_player_left');
          }
        }
      }
    }

    // 2. 推进所有对局中的红薯堂 20Hz 物理与糖泡爆炸帧
    for (const table of this.tables.values()) {
      if (table.status !== 'playing' || !table.game || table.game.settling) continue;
      await this.tickActiveGame(table, now, dtSec);
    }
  }

  async tickActiveGame(table, now, dtSec) {
    const game = table.game;

    // 清理过期火焰
    game.flames = game.flames.filter((f) => now < f.expiresAt);

    // 推进 AI 思考 + 全体角色平滑位移
    for (const p of Object.values(game.players)) {
      if (p.state === 'dead') continue;
      if (p.isBot) {
        this.updateBotBrain(table, p, now);
      }
      if (p.dir) {
        this.movePlayerWithSlide(game, p, p.dir, dtSec);
      }
    }

    // 引爆到期的糖泡（含连锁爆炸）
    const dueBubbles = game.bubbles.filter((b) => now >= b.explodeAt);
    if (dueBubbles.length > 0) {
      this.detonateBubblesChain(table, dueBubbles, now);
    }

    // 决胜时刻外圈螺旋缩圈
    if (now >= game.nextCollapseAt && game.collapseIdx < SPIRAL_CELLS.length) {
      const [cr, cc] = SPIRAL_CELLS[game.collapseIdx++];
      game.nextCollapseAt = now + 750;
      game.grid[cr][cc] = 9;
      game.items = game.items.filter((it) => !(it.r === cr && it.c === cc));
      const crushedBubbles = game.bubbles.filter((b) => b.r === cr && b.c === cc);
      if (crushedBubbles.length > 0) {
        this.detonateBubblesChain(table, crushedBubbles, now);
      }
      for (const p of Object.values(game.players)) {
        if (p.state !== 'dead' && Math.floor(p.y) === cr && Math.floor(p.x) === cc) {
          p.state = 'dead';
          p.eliminatedAt = now;
          p.eliminatedReason = '被决胜缩圈碾压淘汰';
          this.addTableLog(table, `${p.name} 被决胜缩圈淘汰！`, 'timeout');
        }
      }
    }

    // 拾取地面道具
    for (const p of Object.values(game.players)) {
      if (p.state !== 'normal') continue;
      for (let i = game.items.length - 1; i >= 0; i -= 1) {
        const it = game.items[i];
        if (Math.hypot(p.x - (it.c + 0.5), p.y - (it.r + 0.5)) <= 0.56) {
          game.items.splice(i, 1);
          p.itemsPicked += 1;
          if (it.type === 'bubble') p.maxBubbles = Math.min(7, p.maxBubbles + 1);
          else if (it.type === 'power') p.power = Math.min(7, p.power + 1);
          else if (it.type === 'speed') p.speedLevel = Math.min(6, p.speedLevel + 1);
          else if (it.type === 'maxpower') p.power = 7;
          else if (it.type === 'needle') p.needles = Math.min(3, p.needles + 1);
          else if (it.type === 'shield') p.shieldUntil = now + 6000;
        }
      }
    }

    // 火焰命中 -> 困在巨大糖泡里！
    for (const p of Object.values(game.players)) {
      if (p.state !== 'normal') continue;
      if (now < p.shieldUntil) continue;
      const pr = Math.floor(p.y);
      const pc = Math.floor(p.x);
      const hitFlame = game.flames.find(
        (f) => now < f.lethalUntil && f.r === pr && f.c === pc
      );
      if (hitFlame) {
        p.state = 'trapped';
        p.trappedAt = now;
        p.trappedUntil = now + TRAPPED_DURATION_MS;
        p.trappedBy = hitFlame.ownerId;
        const attacker = game.players[hitFlame.ownerId];
        if (attacker && attacker.userId !== p.userId) {
          this.addTableLog(table, `${p.name} 被 ${attacker.name} 的糖泡困住了！`, 'warn');
        } else {
          this.addTableLog(table, `${p.name} 不慎被糖泡困住了！`, 'warn');
        }
      }
    }

    // 踩破被困糖泡 & 困泡超时自爆结算
    const normalPlayers = Object.values(game.players).filter((p) => p.state === 'normal');
    for (const p of Object.values(game.players)) {
      if (p.state !== 'trapped') continue;

      const stomper = normalPlayers.find(
        (other) =>
          other.userId !== p.userId && Math.hypot(other.x - p.x, other.y - p.y) <= 0.64
      );
      if (stomper) {
        p.state = 'dead';
        p.eliminatedAt = now;
        p.eliminatedReason = `被 ${stomper.name} 踩破糖泡淘汰`;
        stomper.kos += 1;
        this.addTableLog(table, `${stomper.name} 踩破了 ${p.name} 的糖泡，完成击败！`, 'win');
        continue;
      }

      if (now >= p.trappedUntil) {
        p.state = 'dead';
        p.eliminatedAt = now;
        const trapper = p.trappedBy ? game.players[p.trappedBy] : null;
        if (trapper && trapper.userId !== p.userId) {
          trapper.kos += 1;
          p.eliminatedReason = `被 ${trapper.name} 的糖泡炸飞`;
          this.addTableLog(table, `${p.name} 糖泡破裂，${trapper.name} 斩获击败！`, 'win');
        } else {
          p.eliminatedReason = '被糖泡炸飞淘汰';
          this.addTableLog(table, `${p.name} 的糖泡破裂出局！`, 'timeout');
        }
      }
    }

    await this.checkGameCompletion(table, now);

    // 正在对局时推送轻量高频帧快照给订阅本桌的客户端
    if (table.status === 'playing') {
      table.version += 1;
      this.emitEvent('qqt_tick', { tableId: table.id, tableVersion: table.version });
    }
  }

  async checkGameCompletion(table, now = Date.now()) {
    const game = table.game;
    if (!game || game.settling) return;

    const allPlayers = Object.values(game.players);
    const survivors = allPlayers.filter((p) => p.state !== 'dead');
    const timeUp = now >= game.endsAt;

    if (survivors.length > 1 && !timeUp) return;

    game.settling = true;
    const durationSec = Math.max(1, Math.round((now - game.startedAt) / 1000));

    let winner = null;
    let reason = 'last_survivor';

    if (survivors.length === 1) {
      winner = survivors[0];
      reason = 'last_survivor';
    } else if (survivors.length > 1) {
      // 时间到：按存活优先 + 击败数 KOs + 拾取道具数决出胜者
      const rankedSurvivors = survivors
        .slice()
        .sort((a, b) => b.kos - a.kos || b.itemsPicked - a.itemsPicked);
      winner = rankedSurvivors[0];
      reason = 'time_judge';
    } else {
      reason = 'draw';
    }

    const sortedAll = allPlayers.slice().sort((a, b) => {
      if (winner && a.userId === winner.userId) return -1;
      if (winner && b.userId === winner.userId) return 1;
      if (a.state !== 'dead' && b.state === 'dead') return -1;
      if (a.state === 'dead' && b.state !== 'dead') return 1;
      return b.eliminatedAt - a.eliminatedAt || b.kos - a.kos;
    });

    const draftStandings = sortedAll.map((p, idx) => {
      const isWin = Boolean(winner && p.userId === winner.userId);
      const winPts = isWin
        ? 100 + Math.max(0, allPlayers.length - 1) * 20 + p.kos * 25
        : p.kos * 15;
      return {
        rank: idx + 1,
        userId: p.userId,
        name: p.name,
        seatIndex: p.seatIndex,
        isBot: p.isBot,
        isWinner: isWin,
        status: isWin ? 'won' : p.state === 'dead' ? 'eliminated' : 'finished',
        eliminatedReason: p.eliminatedReason,
        kos: p.kos,
        blocksBroken: p.blocksBroken,
        itemsPicked: p.itemsPicked,
        pointsEarned: p.isBot ? 0 : winPts,
        maxCombo: p.kos,
        level: p.level,
        title: p.title,
        badgeColor: p.badgeColor,
      };
    });

    // 仅为真人玩家写入数据库积分与胜场，不让 AI 混入排行榜
    const humanParticipants = draftStandings.filter((s) => !s.isBot);
    let dbUpdates = new Map();
    if (humanParticipants.length > 0) {
      try {
        dbUpdates = await db.settleMatchInDb({
          matchUid: game.matchUid,
          tableId: table.id,
          mapId: `qqt:${game.mapId}`,
          winnerUserId: winner && !winner.isBot ? winner.userId : null,
          winnerName: winner ? winner.name : null,
          durationSec,
          participants: humanParticipants,
        });
      } catch (err) {
        console.error('[qqtManager] settleMatchInDb warning:', err.message);
      }
    }

    const standings = draftStandings.map((s) => {
      const upd = dbUpdates.get(String(s.userId));
      return {
        rank: s.rank,
        userId: s.userId,
        name: s.name,
        seatIndex: s.seatIndex,
        isBot: s.isBot,
        isWinner: s.isWinner,
        status: s.status,
        eliminatedReason: s.eliminatedReason,
        kos: s.kos,
        blocksBroken: s.blocksBroken,
        itemsPicked: s.itemsPicked,
        pointsEarned: s.pointsEarned,
        totalPoints: upd ? upd.profile.points : 0,
        prevLevel: upd ? upd.prevLevel : s.level,
        newLevel: upd ? upd.newLevel : s.level,
        newTitle: upd ? upd.profile.title : s.title,
        badgeColor: upd ? upd.profile.badgeColor : s.badgeColor,
        leveledUp: upd ? upd.leveledUp : false,
      };
    });

    // 重置牌桌为等待状态，清理单人自动临时生成的 AI 与已离线的真人空占席位，保留玩家主动添加的 AI
    for (let i = 0; i < SEATS_PER_TABLE; i += 1) {
      const seat = table.seats[i];
      if (!seat) continue;
      if (seat.isBot && seat.autoSpawned) {
        table.seats[i] = null;
      } else if (seat.isBot) {
        seat.ready = true;
      } else if (now - (seat.lastRoomSeenAt || seat.joinedAt || 0) > ROOM_HEARTBEAT_TTL_MS) {
        table.seats[i] = null;
      } else {
        seat.ready = false;
        const upd = dbUpdates.get(String(seat.userId));
        if (upd) {
          seat.points = upd.profile.points;
          seat.level = upd.profile.level;
          seat.title = upd.profile.title;
          seat.badgeColor = upd.profile.badgeColor;
          seat.wins = upd.profile.wins;
        }
      }
    }
    this.cleanupBotsIfNoHumans(table);

    table.status = 'waiting';
    table.game = null;
    table.lastResult = {
      matchUid: game.matchUid,
      finishedAt: now,
      durationSec,
      mapId: game.mapId,
      mapName: game.mapName,
      reason,
      winnerUserId: winner ? winner.userId : null,
      winnerName: winner ? winner.name : null,
      standings,
    };

    if (winner) {
      const winRow = standings.find((s) => s.userId === winner.userId);
      const ptsTip = winRow && winRow.pointsEarned > 0 ? `（+${winRow.pointsEarned} 积分）` : '';
      this.addTableLog(table, `本局结束！恭喜 ${winner.name} 赢得红薯堂胜利${ptsTip}！`, 'win');
    } else {
      this.addTableLog(table, '本局结束！双方同归于尽平局收场！', 'info');
    }

    this.bumpTable(table, 'qqt_game_finished');
  }

  serializeLobby() {
    const tables = [];
    for (const table of this.tables.values()) {
      const mapDef = getQqtMapById(table.mapId);
      const seatedCount = table.seats.filter(Boolean).length;
      tables.push({
        id: table.id,
        gameType: 'qqt',
        name: table.name,
        status: table.status,
        mapId: mapDef.id,
        mapName: mapDef.name,
        totalPairs: mapDef.softBlocks || 48,
        seatedCount,
        maxSeats: SEATS_PER_TABLE,
        isFull: seatedCount >= SEATS_PER_TABLE,
        spectatorCount: table.spectators.size,
        version: table.version,
        seats: table.seats.map((s) =>
          s
            ? {
                seatIndex: s.seatIndex,
                userId: s.userId,
                name: s.name,
                points: s.points,
                level: s.level,
                title: s.title,
                badgeColor: s.badgeColor,
                wins: s.wins || 0,
                ready: s.ready,
                isBot: Boolean(s.isBot),
              }
            : null
        ),
      });
    }

    return {
      serverTime: Date.now(),
      version: this.globalVersion,
      maps: getPublicQqtMaps(),
      levels: LEVELS,
      tables,
    };
  }

  serializeTableForUser(table, userId) {
    const uid = String(userId || '');
    const mapDef = getQqtMapById(table.mapId);
    const mySeatIndex = table.seats.findIndex((s) => s && s.userId === uid);
    const isSpectator = table.spectators.has(uid);
    const seatedCount = table.seats.filter(Boolean).length;

    let gameView = null;
    if (table.status === 'playing' && table.game) {
      const g = table.game;
      const players = {};
      for (const [pid, p] of Object.entries(g.players)) {
        players[pid] = {
          userId: p.userId,
          name: p.name,
          level: p.level,
          title: p.title,
          badgeColor: p.badgeColor,
          roleColor: p.roleColor,
          seatIndex: p.seatIndex,
          isBot: p.isBot,
          x: Number(p.x.toFixed(3)),
          y: Number(p.y.toFixed(3)),
          dir: p.dir,
          facing: p.facing,
          state: p.state,
          trappedUntil: p.trappedUntil,
          eliminatedReason: p.eliminatedReason,
          maxBubbles: p.maxBubbles,
          activeBubbles: p.activeBubbles,
          power: p.power,
          speedLevel: p.speedLevel,
          needles: p.needles,
          shieldUntil: p.shieldUntil,
          kos: p.kos,
        };
      }
      gameView = {
        matchUid: g.matchUid,
        mapId: g.mapId,
        mapName: g.mapName,
        theme: g.theme,
        rows: g.rows,
        cols: g.cols,
        startedAt: g.startedAt,
        endsAt: g.endsAt,
        participantCount: g.participantCount,
        grid: g.grid,
        bubbles: g.bubbles.map((b) => ({
          id: b.id,
          r: b.r,
          c: b.c,
          ownerId: b.ownerId,
          color: b.color,
          power: b.power,
          explodeAt: b.explodeAt,
          passIds: b.passIds,
        })),
        flames: g.flames.map((f) => ({
          r: f.r,
          c: f.c,
          color: f.color,
          expiresAt: f.expiresAt,
        })),
        items: g.items,
        players,
      };
    }

    return {
      serverTime: Date.now(),
      id: table.id,
      gameType: 'qqt',
      name: table.name,
      status: table.status,
      version: table.version,
      mapId: mapDef.id,
      mapName: mapDef.name,
      mapTheme: mapDef.theme,
      mapDifficulty: mapDef.difficulty,
      mapDescription: mapDef.description,
      seatedCount,
      maxSeats: SEATS_PER_TABLE,
      isFull: seatedCount >= SEATS_PER_TABLE,
      myRole: mySeatIndex >= 0 ? 'player' : isSpectator ? 'spectator' : 'visitor',
      mySeatIndex,
      seats: table.seats.map((s) =>
        s
          ? {
              seatIndex: s.seatIndex,
              userId: s.userId,
              name: s.name,
              points: s.points,
              level: s.level,
              title: s.title,
              badgeColor: s.badgeColor,
              wins: s.wins || 0,
              ready: s.ready,
              isBot: Boolean(s.isBot),
            }
          : null
      ),
      spectators: Array.from(table.spectators.values()),
      logs: table.logs,
      chats: table.chats,
      game: gameView,
      lastResult: table.lastResult,
    };
  }
}

module.exports = new QqtRoomManager();
