'use strict';

const { MAPS, ROWS, COLS, getMapById, getPublicMaps } = require('./maps');
const {
  cloneGrid,
  findLinkPath,
  findAnyValidPair,
  findBombPair,
  shuffleRemainingTiles,
  generateBoard,
  extractOccupancyGrid,
} = require('./gameEngine');
const { calculateWinPoints, LEVELS } = require('./levels');
const db = require('./db');

const TABLE_COUNT = 12;
const SEATS_PER_TABLE = 6;
const COUNTDOWN_MS = 60 * 1000; // 60s 未消除一对即判负
const COMBO_WINDOW_MS = 3500;
const SPECTATOR_TTL_MS = 15 * 1000;
const ROOM_HEARTBEAT_TTL_MS = 15 * 1000;

class RoomManager {
  constructor() {
    this.tables = new Map();
    this.userPresence = new Map(); // userId -> { lastSeenAt, tableId, role }
    this.listeners = new Set(); // (event) => void
    this.globalVersion = 1;
    this.lobbyChats = [];
    this.chatSeq = 0;

    for (let id = 1; id <= TABLE_COUNT; id += 1) {
      const defaultMap = MAPS[(id - 1) % MAPS.length];
      this.tables.set(id, {
        id,
        name: `${String(id).padStart(2, '0')}号桌`,
        status: 'waiting', // 'waiting' | 'playing'
        mapId: defaultMap.id,
        seats: Array(SEATS_PER_TABLE).fill(null),
        spectators: new Map(), // userId -> { userId, name, level, title, badgeColor, joinedAt }
        game: null,
        lastResult: null,
        logs: [],
        chats: [],
        version: 1,
        eventSeq: 0,
      });
    }

    this.tickTimer = setInterval(() => {
      this.tick().catch((err) => {
        console.error('[roomManager] tick error:', err);
      });
    }, 250);
    if (this.tickTimer.unref) this.tickTimer.unref();
  }

  onBroadcast(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emitEvent(type, payload) {
    this.globalVersion += 1;
    const msg = { type, ts: Date.now(), version: this.globalVersion, ...payload };
    for (const fn of this.listeners) {
      try {
        fn(msg);
      } catch (err) {
        console.error('[roomManager] broadcast listener error:', err);
      }
    }
  }

  bumpTable(table, eventType = 'table_updated', extra = {}) {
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

    // 同步刷新在座或观战中的等级头衔快照
    for (const table of this.tables.values()) {
      for (const seat of table.seats) {
        if (seat && seat.userId === uid) {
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
      if (seat && seat.userId === uid) {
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
    if (!entry) return false;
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

  async leaveAllForUser(userId, options = {}) {
    if (!userId) return { ok: true, removed: false };
    const uid = String(userId);
    const now = Date.now();
    let anyRemoved = false;

    for (const table of this.tables.values()) {
      let changed = false;
      let gameEnded = false;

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
        if (seat && seat.userId === uid && this.shouldEvictPresence(seat, now, options)) {
          table.seats[i] = null;
          changed = true;
          anyRemoved = true;

          if (table.status === 'playing' && table.game && table.game.players[uid]) {
            const gp = table.game.players[uid];
            if (gp.status === 'playing') {
              gp.status = 'eliminated';
              gp.eliminatedReason = '中途退出房间';
              gp.eliminatedAt = now;
              this.addTableLog(table, `${seat.name} 退出了房间，视为弃权淘汰`, 'warn');
            }
            gameEnded = (await this.checkGameCompletion(table)) || gameEnded;
          } else {
            this.addTableLog(table, `${seat.name} 离开了房间`, 'info');
            const started = await this.tryAutoStartIfAllReady(table);
            if (started) {
              gameEnded = true;
            }
          }
        }
      }

      if (changed && !gameEnded) {
        this.bumpTable(table, 'player_left');
      }
    }

    return { ok: true, removed: anyRemoved };
  }

  findUserLocation(userId) {
    const uid = String(userId);
    for (const table of this.tables.values()) {
      for (let idx = 0; idx < SEATS_PER_TABLE; idx += 1) {
        const seat = table.seats[idx];
        if (seat && seat.userId === uid) {
          return { tableId: table.id, role: 'player', seatIndex: idx };
        }
      }
      if (table.spectators.has(uid)) {
        return { tableId: table.id, role: 'spectator', seatIndex: null };
      }
    }
    return null;
  }

  /**
   * 离开其它桌的等待座位或观战席（若正在其它桌对局中，则先判离场弃权）
   */
  async detachFromOtherTables(userId, exceptTableId = null) {
    const uid = String(userId);
    for (const table of this.tables.values()) {
      if (exceptTableId != null && table.id === Number(exceptTableId)) continue;

      let changed = false;
      if (table.spectators.delete(uid)) {
        changed = true;
      }

      for (let i = 0; i < SEATS_PER_TABLE; i += 1) {
        const seat = table.seats[i];
        if (seat && seat.userId === uid) {
          if (table.status === 'playing' && table.game && table.game.players[uid]) {
            const gp = table.game.players[uid];
            if (gp.status === 'playing') {
              gp.status = 'eliminated';
              gp.eliminatedReason = '中途离桌弃权';
              gp.eliminatedAt = Date.now();
              this.addTableLog(table, `${seat.name} 离开牌桌，视为弃权淘汰`, 'warn');
            }
            table.seats[i] = null;
            changed = true;
            await this.checkGameCompletion(table);
          } else {
            table.seats[i] = null;
            this.addTableLog(table, `${seat.name} 离开了座位`, 'info');
            changed = true;
            await this.tryAutoStartIfAllReady(table);
          }
        }
      }

      if (changed) {
        this.bumpTable(table);
      }
    }
  }

  /**
   * 坐下或通过 URL 指定进入某桌：
   * - 若本人已在该桌座位上：直接恢复座位视角
   * - 若桌子正在游戏中：不可加入座位，提示并自动转为观战
   * - 若桌子 4 个座位已满：不可加入座位，提示并自动转为观战
   * - 否则坐入指定空位或第一个空位
   */
  async sitAtTable(profile, tableId, preferredSeatIndex = null, tabId = null) {
    const tId = Number(tableId);
    const table = this.tables.get(tId);
    if (!table) {
      return { ok: false, error: `未找到 ${tableId} 号桌（有效桌号 1~${TABLE_COUNT}）` };
    }

    this.touchUser(profile);
    const uid = String(profile.userId);
    const now = Date.now();
    const cleanTab = tabId ? String(tabId) : null;
    await this.detachFromOtherTables(uid, tId);

    // 检查是否已经坐在本桌
    for (let i = 0; i < SEATS_PER_TABLE; i += 1) {
      if (table.seats[i] && table.seats[i].userId === uid) {
        table.spectators.delete(uid);
        table.seats[i].lastRoomSeenAt = now;
        if (cleanTab) table.seats[i].tabId = cleanTab;

        if (
          table.status === 'waiting' &&
          preferredSeatIndex != null &&
          Number.isInteger(Number(preferredSeatIndex)) &&
          Number(preferredSeatIndex) >= 0 &&
          Number(preferredSeatIndex) < SEATS_PER_TABLE &&
          table.seats[Number(preferredSeatIndex)] === null
        ) {
          const nextIdx = Number(preferredSeatIndex);
          const moved = table.seats[i];
          table.seats[i] = null;
          moved.ready = false;
          table.seats[nextIdx] = moved;
          this.addTableLog(table, `${profile.name} 换到了 ${nextIdx + 1} 号座位`, 'info');
          this.bumpTable(table);
          return {
            ok: true,
            joinedAs: 'player',
            alreadySeated: true,
            seatIndex: nextIdx,
            notice: null,
            table: this.serializeTableForUser(table, uid),
          };
        }

        return {
          ok: true,
          joinedAs: 'player',
          alreadySeated: true,
          seatIndex: i,
          notice: null,
          table: this.serializeTableForUser(table, uid),
        };
      }
    }

    // 正在对局中 -> 提示不可中途入座，自动进入观战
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
      this.addTableLog(table, `${profile.name} 进入观战席`, 'info');
      this.bumpTable(table);
      return {
        ok: true,
        joinedAs: 'spectator',
        blockedReason: 'playing',
        notice: `${table.name}正在对局激战中，暂时不可入座，已为您切换至观战模式！`,
        table: this.serializeTableForUser(table, uid),
      };
    }

    // 查找空位
    let targetSeat = -1;
    if (
      preferredSeatIndex != null &&
      Number.isInteger(Number(preferredSeatIndex)) &&
      Number(preferredSeatIndex) >= 0 &&
      Number(preferredSeatIndex) < SEATS_PER_TABLE &&
      table.seats[Number(preferredSeatIndex)] === null
    ) {
      targetSeat = Number(preferredSeatIndex);
    } else {
      for (let i = 0; i < SEATS_PER_TABLE; i += 1) {
        if (table.seats[i] === null) {
          targetSeat = i;
          break;
        }
      }
    }

    // 座位已满 (6/6) -> 提示不可加入，但自动进入观战模式
    if (targetSeat === -1) {
      const wasSpectating = table.spectators.has(uid);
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
      if (!wasSpectating) {
        this.addTableLog(table, `${profile.name} 进入观战席（满桌观战）`, 'info');
      }
      this.bumpTable(table);
      return {
        ok: true,
        joinedAs: 'spectator',
        blockedReason: 'full',
        notice: `${table.name}座位已满（${SEATS_PER_TABLE}/${SEATS_PER_TABLE}），不可加入对局，已为您切换至观战席！`,
        table: this.serializeTableForUser(table, uid),
      };
    }

    // 成功坐下
    table.spectators.delete(uid);
    table.seats[targetSeat] = {
      userId: uid,
      email: profile.email || '',
      name: profile.name,
      points: profile.points,
      level: profile.level,
      title: profile.title,
      badgeColor: profile.badgeColor,
      wins: profile.wins,
      ready: false,
      joinedAt: now,
      lastRoomSeenAt: now,
      tabId: cleanTab,
    };
    this.addTableLog(table, `${profile.name} 坐下了 ${targetSeat + 1} 号座位`, 'info');
    this.bumpTable(table);

    return {
      ok: true,
      joinedAs: 'player',
      seatIndex: targetSeat,
      notice: null,
      table: this.serializeTableForUser(table, uid),
    };
  }

  /**
   * 主动进入观战模式
   */
  async spectateTable(profile, tableId, tabId = null) {
    const tId = Number(tableId);
    const table = this.tables.get(tId);
    if (!table) {
      return { ok: false, error: `未找到 ${tableId} 号桌` };
    }

    this.touchUser(profile);
    const uid = String(profile.userId);
    const now = Date.now();
    const cleanTab = tabId ? String(tabId) : null;
    await this.detachFromOtherTables(uid, tId);

    // 如果原本在当前桌等待座位上，先起身转入观战
    for (let i = 0; i < SEATS_PER_TABLE; i += 1) {
      if (table.seats[i] && table.seats[i].userId === uid) {
        if (table.status === 'playing') {
          return { ok: false, error: '对局进行中无法切换为观战，请先完成本局或离桌' };
        }
        table.seats[i] = null;
      }
    }

    const wasSpectating = table.spectators.has(uid);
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
    if (!wasSpectating) {
      this.addTableLog(table, `${profile.name} 进入了观战席`, 'info');
    }
    await this.tryAutoStartIfAllReady(table);
    this.bumpTable(table);

    return {
      ok: true,
      joinedAs: 'spectator',
      table: this.serializeTableForUser(table, uid),
    };
  }

  /**
   * 离开当前桌子返回大厅（同时清理该用户所有残留席位）
   */
  async leaveTable(profile, tableId, tabId = null) {
    const uid = String(profile.userId);
    await this.leaveAllForUser(uid, tabId ? { onlyTabId: tabId, ifStaleMs: 4000 } : {});
    if (tableId != null && this.tables.has(Number(tableId))) {
      const table = this.tables.get(Number(tableId));
      let changed = false;
      if (table.spectators.delete(uid)) changed = true;
      for (let i = 0; i < SEATS_PER_TABLE; i += 1) {
        const seat = table.seats[i];
        if (seat && seat.userId === uid) {
          table.seats[i] = null;
          changed = true;
          if (table.status === 'playing' && table.game && table.game.players[uid]) {
            const gp = table.game.players[uid];
            if (gp.status === 'playing') {
              gp.status = 'eliminated';
              gp.eliminatedReason = '中途退出房间';
              gp.eliminatedAt = Date.now();
            }
            await this.checkGameCompletion(table);
          } else {
            await this.tryAutoStartIfAllReady(table);
          }
        }
      }
      if (changed) this.bumpTable(table, 'player_left');
    }
    return { ok: true };
  }

  /**
   * 快速加入：优先匹配已有等待玩家且未满的桌子，其次空桌
   */
  async quickJoin(profile, tabId = null) {
    let bestWithPlayers = null;
    let firstEmpty = null;

    for (const table of this.tables.values()) {
      if (table.status !== 'waiting') continue;
      const seatedCount = table.seats.filter(Boolean).length;
      if (seatedCount >= SEATS_PER_TABLE) continue;
      if (seatedCount > 0 && !bestWithPlayers) {
        bestWithPlayers = table;
        break;
      }
      if (seatedCount === 0 && !firstEmpty) {
        firstEmpty = table;
      }
    }

    const chosen = bestWithPlayers || firstEmpty || this.tables.get(1);
    return this.sitAtTable(profile, chosen.id, null, tabId);
  }

  /**
   * 切换地图（仅等待状态且在座玩家可操作）
   */
  selectMap(profile, tableId, mapId) {
    const table = this.tables.get(Number(tableId));
    if (!table) return { ok: false, error: '桌子不存在' };
    if (table.status !== 'waiting') return { ok: false, error: '对局进行中不可更换地图' };

    const uid = String(profile.userId);
    this.touchTablePresence(uid, table.id);
    const seat = table.seats.find((s) => s && s.userId === uid);
    if (!seat) return { ok: false, error: '只有入座玩家可以选择地图' };

    const map = getMapById(mapId);
    if (table.mapId !== map.id) {
      table.mapId = map.id;
      for (const s of table.seats) {
        if (s && s.userId !== uid && s.ready) {
          s.ready = false;
        }
      }
      this.addTableLog(table, `${seat.name} 将本桌地图切换为【${map.name}】（${map.totalPairs}对）`, 'info');
      this.bumpTable(table);
    }

    return { ok: true, table: this.serializeTableForUser(table, uid) };
  }

  /**
   * 准备 / 取消准备：当桌上所有在座玩家均准备（≥1人）时立即开始游戏
   */
  async toggleReady(profile, tableId, explicitReady = null) {
    const table = this.tables.get(Number(tableId));
    if (!table) return { ok: false, error: '桌子不存在' };
    if (table.status !== 'waiting') return { ok: false, error: '游戏已经开始' };

    this.touchUser(profile);
    const uid = String(profile.userId);
    this.touchTablePresence(uid, table.id);
    const seat = table.seats.find((s) => s && s.userId === uid);
    if (!seat) return { ok: false, error: '您不在座位上，请先点击空位入座' };

    seat.ready = explicitReady != null ? Boolean(explicitReady) : !seat.ready;
    this.addTableLog(table, `${seat.name} ${seat.ready ? '已准备' : '取消了准备'}`, 'info');

    const started = await this.tryAutoStartIfAllReady(table);
    if (!started) {
      this.bumpTable(table);
    }

    return {
      ok: true,
      started,
      table: this.serializeTableForUser(table, uid),
    };
  }

  async tryAutoStartIfAllReady(table) {
    if (table.status !== 'waiting') return false;
    const seated = table.seats.filter(Boolean);
    if (seated.length === 0) return false;
    const allReady = seated.every((s) => s.ready === true);
    if (!allReady) return false;

    this.startGame(table);
    return true;
  }

  /**
   * 正式开局：生成同种子初始棋盘，每人赠送 2 个炸弹 + 1 个乱序，开启 60s 消除倒计时
   */
  startGame(table) {
    const now = Date.now();
    const boardData = generateBoard(table.mapId);
    const seated = table.seats
      .map((s, seatIndex) => (s ? { ...s, seatIndex } : null))
      .filter(Boolean);

    const players = {};
    for (const s of seated) {
      players[s.userId] = {
        userId: s.userId,
        email: s.email || '',
        name: s.name,
        level: s.level,
        title: s.title,
        badgeColor: s.badgeColor,
        seatIndex: s.seatIndex,
        grid: cloneGrid(boardData.grid),
        remainingTiles: boardData.totalTiles,
        matchedPairs: 0,
        bombs: 2, // 开局自动赠送 2 个炸弹
        shuffles: 1, // 开局自动赠送 1 个乱序
        deadlineAt: now + COUNTDOWN_MS, // 60s 消除倒计时
        combo: 0,
        maxCombo: 0,
        lastMatchAt: 0,
        status: 'playing', // 'playing' | 'won' | 'eliminated'
        eliminatedReason: null,
        eliminatedAt: null,
        finishDurationMs: null,
        deadlocked: false,
        lastEffect: null,
      };
    }

    // 开局后重置座位 ready 标记供下一局使用
    for (const s of table.seats) {
      if (s) s.ready = false;
    }

    table.status = 'playing';
    table.lastResult = null;
    table.game = {
      matchUid: `match_${table.id}_${now}_${Math.random().toString(36).slice(2, 7)}`,
      mapId: boardData.map.id,
      mapName: boardData.map.name,
      totalTiles: boardData.totalTiles,
      totalPairs: boardData.totalPairs,
      startedAt: now,
      participantCount: seated.length,
      players,
    };

    this.addTableLog(
      table,
      `对局开始！地图【${boardData.map.name}】（共 ${boardData.totalPairs} 对），已发放 2 个炸弹 + 1 个乱序，60秒内必须消除一对！`,
      'start'
    );
    this.bumpTable(table, 'game_started');
  }

  /**
   * 玩家手动连线消除一对
   */
  async matchPair(profile, tableId, r1, c1, r2, c2) {
    const table = this.tables.get(Number(tableId));
    if (!table || table.status !== 'playing' || !table.game) {
      return { ok: false, error: '当前不在对局中' };
    }

    this.touchUser(profile);
    const uid = String(profile.userId);
    this.touchTablePresence(uid, table.id);
    const gp = table.game.players[uid];
    if (!gp) return { ok: false, error: '您不是本局参赛玩家' };
    if (gp.status !== 'playing') return { ok: false, error: '您已结束本局操作' };

    const now = Date.now();
    if (now >= gp.deadlineAt) {
      await this.tick();
      return { ok: false, error: '已超过60秒未消除，超时判负' };
    }

    const path = findLinkPath(gp.grid, Number(r1), Number(c1), Number(r2), Number(c2));
    if (!path) {
      return { ok: false, error: '无法在两次拐弯内连通消除' };
    }

    const tileType = gp.grid[r1][c1];
    gp.grid[r1][c1] = 0;
    gp.grid[r2][c2] = 0;
    gp.remainingTiles = Math.max(0, gp.remainingTiles - 2);
    gp.matchedPairs += 1;

    // 成功消除一对，重置 60 秒倒计时！
    gp.deadlineAt = now + COUNTDOWN_MS;

    // 连击计算
    if (gp.lastMatchAt > 0 && now - gp.lastMatchAt <= COMBO_WINDOW_MS) {
      gp.combo += 1;
    } else {
      gp.combo = 1;
    }
    gp.maxCombo = Math.max(gp.maxCombo, gp.combo);
    gp.lastMatchAt = now;

    table.eventSeq += 1;
    gp.lastEffect = {
      seq: table.eventSeq,
      type: 'match',
      path,
      tiles: [[Number(r1), Number(c1)], [Number(r2), Number(c2)]],
      tileType,
      combo: gp.combo,
      ts: now,
    };

    if (gp.combo >= 5 && gp.combo % 3 === 2) {
      this.addTableLog(table, `${gp.name} 打出 ${gp.combo} 连击！剩余 ${gp.remainingTiles} 块`, 'combo');
    }

    // 检查是否全部消完获胜
    if (gp.remainingTiles === 0) {
      gp.status = 'won';
      gp.finishDurationMs = now - table.game.startedAt;
      await this.finishGame(table, uid, 'cleared');
      return {
        ok: true,
        path,
        combo: gp.combo,
        won: true,
        table: this.serializeTableForUser(table, uid),
      };
    }

    this.handlePostMoveDeadlock(table, gp);
    this.bumpTable(table, 'player_progress', { actorId: uid, effect: gp.lastEffect });

    return {
      ok: true,
      path,
      combo: gp.combo,
      won: false,
      table: this.serializeTableForUser(table, uid),
    };
  }

  /**
   * 使用炸弹道具：自动消除一对相同方块，并重置 60 秒倒计时
   */
  async useBomb(profile, tableId) {
    const table = this.tables.get(Number(tableId));
    if (!table || table.status !== 'playing' || !table.game) {
      return { ok: false, error: '当前不在对局中' };
    }

    this.touchUser(profile);
    const uid = String(profile.userId);
    this.touchTablePresence(uid, table.id);
    const gp = table.game.players[uid];
    if (!gp || gp.status !== 'playing') return { ok: false, error: '当前无法使用道具' };
    if (gp.bombs <= 0) return { ok: false, error: '炸弹道具已用完' };

    const now = Date.now();
    if (now >= gp.deadlineAt) {
      await this.tick();
      return { ok: false, error: '已超时淘汰' };
    }

    const pair = findBombPair(gp.grid);
    if (!pair) return { ok: false, error: '棋盘无可消除方块' };

    gp.bombs -= 1;
    gp.grid[pair.r1][pair.c1] = 0;
    gp.grid[pair.r2][pair.c2] = 0;
    gp.remainingTiles = Math.max(0, gp.remainingTiles - 2);
    gp.matchedPairs += 1;

    // 炸弹消除一对同样重置 60 秒消除倒计时
    gp.deadlineAt = now + COUNTDOWN_MS;

    if (gp.lastMatchAt > 0 && now - gp.lastMatchAt <= COMBO_WINDOW_MS) {
      gp.combo += 1;
    } else {
      gp.combo = 1;
    }
    gp.maxCombo = Math.max(gp.maxCombo, gp.combo);
    gp.lastMatchAt = now;

    table.eventSeq += 1;
    gp.lastEffect = {
      seq: table.eventSeq,
      type: 'bomb',
      tiles: [[pair.r1, pair.c1], [pair.r2, pair.c2]],
      tileType: pair.tileType,
      combo: gp.combo,
      ts: now,
    };

    this.addTableLog(table, `${gp.name} 使用了【炸弹】爆破一对！剩余 ${gp.remainingTiles} 块`, 'item');

    if (gp.remainingTiles === 0) {
      gp.status = 'won';
      gp.finishDurationMs = now - table.game.startedAt;
      await this.finishGame(table, uid, 'cleared');
      return {
        ok: true,
        effect: gp.lastEffect,
        won: true,
        table: this.serializeTableForUser(table, uid),
      };
    }

    this.handlePostMoveDeadlock(table, gp);
    this.bumpTable(table, 'player_progress', { actorId: uid, effect: gp.lastEffect });

    return {
      ok: true,
      effect: gp.lastEffect,
      won: false,
      table: this.serializeTableForUser(table, uid),
    };
  }

  /**
   * 使用乱序道具：重新随机打乱当前玩家剩余方块布局
   */
  async useShuffle(profile, tableId) {
    const table = this.tables.get(Number(tableId));
    if (!table || table.status !== 'playing' || !table.game) {
      return { ok: false, error: '当前不在对局中' };
    }

    this.touchUser(profile);
    const uid = String(profile.userId);
    this.touchTablePresence(uid, table.id);
    const gp = table.game.players[uid];
    if (!gp || gp.status !== 'playing') return { ok: false, error: '当前无法使用道具' };
    if (gp.shuffles <= 0) return { ok: false, error: '乱序道具已用完' };

    const now = Date.now();
    if (now >= gp.deadlineAt) {
      await this.tick();
      return { ok: false, error: '已超时淘汰' };
    }

    gp.shuffles -= 1;
    shuffleRemainingTiles(gp.grid);
    gp.deadlocked = !findAnyValidPair(gp.grid);

    table.eventSeq += 1;
    gp.lastEffect = {
      seq: table.eventSeq,
      type: 'shuffle',
      ts: now,
    };

    this.addTableLog(table, `${gp.name} 使用了【乱序】重新洗牌！`, 'item');
    this.bumpTable(table, 'player_progress', { actorId: uid, effect: gp.lastEffect });

    return {
      ok: true,
      effect: gp.lastEffect,
      table: this.serializeTableForUser(table, uid),
    };
  }

  /**
   * 房间对话发送（支持自由输入文本与快捷默认对话）
   */
  sendQuickChat(profile, tableId, text) {
    const table = this.tables.get(Number(tableId));
    if (!table) return { ok: false, error: '桌子不存在' };
    const clean = String(text || '').trim().slice(0, 80);
    if (!clean) return { ok: false, error: '消息不能为空' };

    this.touchUser(profile);
    const uid = String(profile.userId);
    this.touchTablePresence(uid, table.id);
    const seatIdx = table.seats.findIndex((s) => s && s.userId === uid);
    const role = seatIdx !== -1 ? 'player' : 'spectator';

    this.chatSeq += 1;
    const chatItem = {
      id: this.chatSeq,
      ts: Date.now(),
      userId: uid,
      name: profile.name,
      level: profile.level,
      title: profile.title,
      badgeColor: profile.badgeColor,
      role,
      seatIndex: seatIdx !== -1 ? seatIdx : null,
      text: clean,
    };

    table.chats.push(chatItem);
    if (table.chats.length > 50) {
      table.chats.splice(0, table.chats.length - 50);
    }

    this.bumpTable(table, 'chat', { chat: chatItem });
    return {
      ok: true,
      chat: chatItem,
      table: this.serializeTableForUser(table, uid),
    };
  }

  /**
   * 大厅公共聊天发送
   */
  sendLobbyChat(profile, text) {
    const clean = String(text || '').trim().slice(0, 80);
    if (!clean) return { ok: false, error: '消息不能为空' };

    this.touchUser(profile);
    const uid = String(profile.userId);
    const loc = this.findUserLocation(uid);

    this.chatSeq += 1;
    const chatItem = {
      id: this.chatSeq,
      ts: Date.now(),
      userId: uid,
      name: profile.name,
      level: profile.level,
      title: profile.title,
      badgeColor: profile.badgeColor,
      tableId: loc ? loc.tableId : null,
      text: clean,
    };

    this.lobbyChats.push(chatItem);
    if (this.lobbyChats.length > 50) {
      this.lobbyChats.splice(0, this.lobbyChats.length - 50);
    }

    this.emitEvent('lobby_chat', { chat: chatItem });
    return {
      ok: true,
      chat: chatItem,
      lobby: this.serializeLobby(),
    };
  }

  /**
   * 检测自然死局：若有道具则标记提示玩家使用乱序/炸弹；若道具全空则系统自动救济洗牌一次防卡死
   */
  handlePostMoveDeadlock(table, gp) {
    const hasMove = Boolean(findAnyValidPair(gp.grid));
    if (hasMove) {
      gp.deadlocked = false;
      return;
    }
    if (gp.shuffles > 0 || gp.bombs > 0) {
      gp.deadlocked = true;
    } else {
      shuffleRemainingTiles(gp.grid);
      gp.deadlocked = !findAnyValidPair(gp.grid);
      table.eventSeq += 1;
      gp.lastEffect = {
        seq: table.eventSeq,
        type: 'auto_shuffle',
        ts: Date.now(),
      };
      this.addTableLog(table, `${gp.name} 盘面无解且道具耗尽，触发系统自动重排`, 'info');
    }
  }

  /**
   * 服务端定时巡检：
   * 1) 检查所有对局中玩家的 60s 消除超时与房间断线退出
   * 2) 清理已退出房间或断线的观战者与等待席空占座位（不再被大厅轮询续命）
   */
  async tick() {
    const now = Date.now();

    for (const table of this.tables.values()) {
      let spectatorCleaned = false;
      for (const [uid, sp] of table.spectators.entries()) {
        const lastRoomSeen = sp.lastRoomSeenAt || sp.joinedAt || 0;
        if (now - lastRoomSeen > SPECTATOR_TTL_MS) {
          table.spectators.delete(uid);
          spectatorCleaned = true;
        }
      }

      if (table.status === 'playing' && table.game) {
        let stateChanged = spectatorCleaned;

        for (let i = 0; i < SEATS_PER_TABLE; i += 1) {
          const seat = table.seats[i];
          if (!seat) continue;
          const lastRoomSeen = seat.lastRoomSeenAt || seat.joinedAt || 0;
          if (now - lastRoomSeen > ROOM_HEARTBEAT_TTL_MS) {
            table.seats[i] = null;
            stateChanged = true;
            const gp = table.game.players[seat.userId];
            if (gp && gp.status === 'playing') {
              gp.status = 'eliminated';
              gp.eliminatedReason = '离线退出房间';
              gp.eliminatedAt = now;
            }
            this.addTableLog(table, `${seat.name} 已离线，自动释放房间座位`, 'warn');
          }
        }

        for (const gp of Object.values(table.game.players)) {
          if (gp.status === 'playing' && now >= gp.deadlineAt) {
            gp.status = 'eliminated';
            gp.eliminatedReason = '连续60秒未消除一对，超时失败';
            gp.eliminatedAt = now;
            stateChanged = true;
            this.addTableLog(table, `${gp.name} 连续60秒未消除一对方块，超时判负！`, 'timeout');
          }
        }
        if (stateChanged) {
          const ended = await this.checkGameCompletion(table);
          if (!ended) {
            this.bumpTable(table, 'player_eliminated');
          }
        }
      } else if (table.status === 'waiting') {
        let cleaned = spectatorCleaned;
        for (let i = 0; i < SEATS_PER_TABLE; i += 1) {
          const seat = table.seats[i];
          if (seat) {
            const lastRoomSeen = seat.lastRoomSeenAt || seat.joinedAt || 0;
            if (now - lastRoomSeen > ROOM_HEARTBEAT_TTL_MS) {
              table.seats[i] = null;
              this.addTableLog(table, `${seat.name} 已离开房间，自动释放座位`, 'info');
              cleaned = true;
            }
          }
        }
        if (cleaned) {
          const started = await this.tryAutoStartIfAllReady(table);
          if (!started) {
            this.bumpTable(table);
          }
        }
      }
    }
  }

  async checkGameCompletion(table) {
    if (table.status !== 'playing' || !table.game) return false;
    const allPlayers = Object.values(table.game.players);
    const alive = allPlayers.filter((p) => p.status === 'playing');

    if (table.game.participantCount === 1) {
      if (alive.length === 0) {
        await this.finishGame(table, null, 'timeout');
        return true;
      }
      return false;
    }

    // 多人对战：若只剩最后 1 人存活（其余人全部 60s 超时或弃权），该存活玩家直接获胜！
    if (alive.length === 1) {
      const survivor = alive[0];
      survivor.status = 'won';
      survivor.finishDurationMs = Date.now() - table.game.startedAt;
      await this.finishGame(table, survivor.userId, 'last_survivor');
      return true;
    }

    if (alive.length === 0) {
      await this.finishGame(table, null, 'all_timeout');
      return true;
    }

    return false;
  }

  /**
   * 对局结束与积分等级持久化结算
   */
  async finishGame(table, winnerUserId, reason) {
    if (!table.game) return;
    const game = table.game;
    const now = Date.now();
    const durationSec = Math.max(1, Math.round((now - game.startedAt) / 1000));
    const playerList = Object.values(game.players);

    // 排序名次：获胜者第 1，其余按剩余方块升序 -> 消除对数降序 -> 最高连击降序
    const sorted = playerList.slice().sort((a, b) => {
      if (a.userId === winnerUserId) return -1;
      if (b.userId === winnerUserId) return 1;
      if (a.status !== b.status) {
        if (a.status === 'playing') return -1;
        if (b.status === 'playing') return 1;
      }
      if (a.remainingTiles !== b.remainingTiles) return a.remainingTiles - b.remainingTiles;
      if (b.matchedPairs !== a.matchedPairs) return b.matchedPairs - a.matchedPairs;
      return b.maxCombo - a.maxCombo;
    });

    const participants = sorted.map((p, idx) => {
      const isWinner = winnerUserId != null && p.userId === winnerUserId;
      const pointsEarned = isWinner
        ? calculateWinPoints({
            playerCount: game.participantCount,
            maxCombo: p.maxCombo,
            durationSec,
          })
        : 0;
      return {
        rank: idx + 1,
        userId: p.userId,
        email: p.email,
        name: p.name,
        seatIndex: p.seatIndex,
        isWinner,
        status: isWinner ? 'won' : p.status === 'eliminated' ? 'eliminated' : 'finished',
        eliminatedReason: p.eliminatedReason,
        remainingTiles: p.remainingTiles,
        matchedPairs: p.matchedPairs,
        maxCombo: p.maxCombo,
        pointsEarned,
      };
    });

    const winnerEntry = participants.find((p) => p.isWinner) || null;
    let settledMap = new Map();
    try {
      settledMap = await db.settleMatchInDb({
        matchUid: game.matchUid,
        tableId: table.id,
        mapId: game.mapId,
        winnerUserId: winnerEntry ? winnerEntry.userId : null,
        winnerName: winnerEntry ? winnerEntry.name : null,
        durationSec,
        participants,
      });
    } catch (err) {
      console.error('[roomManager] settleMatchInDb error:', err);
    }

    // 合并最新积分等级与是否升级
    const enrichedStandings = participants.map((p) => {
      const dbUpdate = settledMap.get(String(p.userId));
      if (dbUpdate) {
        // 同步更新仍在座位上的玩家信息
        for (const seat of table.seats) {
          if (seat && seat.userId === p.userId) {
            seat.points = dbUpdate.profile.points;
            seat.level = dbUpdate.profile.level;
            seat.title = dbUpdate.profile.title;
            seat.badgeColor = dbUpdate.profile.badgeColor;
            seat.wins = dbUpdate.profile.wins;
          }
        }
        return {
          ...p,
          totalPoints: dbUpdate.profile.points,
          prevLevel: dbUpdate.prevLevel,
          newLevel: dbUpdate.newLevel,
          newTitle: dbUpdate.profile.title,
          badgeColor: dbUpdate.profile.badgeColor,
          leveledUp: dbUpdate.leveledUp,
        };
      }
      return {
        ...p,
        totalPoints: 0,
        prevLevel: 1,
        newLevel: 1,
        newTitle: LEVELS[0].title,
        badgeColor: LEVELS[0].badgeColor,
        leveledUp: false,
      };
    });

    table.lastResult = {
      matchUid: game.matchUid,
      finishedAt: now,
      durationSec,
      mapId: game.mapId,
      mapName: game.mapName,
      reason, // 'cleared' | 'last_survivor' | 'timeout' | 'all_timeout'
      winnerUserId: winnerEntry ? winnerEntry.userId : null,
      winnerName: winnerEntry ? winnerEntry.name : null,
      standings: enrichedStandings,
    };

    if (winnerEntry) {
      const winInfo = enrichedStandings.find((s) => s.userId === winnerEntry.userId);
      const lvlMsg = winInfo && winInfo.leveledUp ? `，并晋升至 Lv.${winInfo.newLevel}【${winInfo.newTitle}】！` : '！';
      this.addTableLog(
        table,
        `对局结束！恭喜 ${winnerEntry.name} 获胜（+${winnerEntry.pointsEarned} 积分）${lvlMsg}`,
        'win'
      );
    } else {
      this.addTableLog(table, '对局结束！60秒内未完成消除，挑战失败。', 'timeout');
    }

    // 结算回到等待态前，清理已断线超过房间心跳阈值的空占座位
    for (let i = 0; i < SEATS_PER_TABLE; i += 1) {
      const seat = table.seats[i];
      if (seat && now - (seat.lastRoomSeenAt || seat.joinedAt || 0) > ROOM_HEARTBEAT_TTL_MS) {
        table.seats[i] = null;
      }
    }

    table.status = 'waiting';
    table.game = null;
    this.bumpTable(table, 'game_finished', { result: table.lastResult });
  }

  /**
   * 大厅概览列表序列化
   */
  serializeLobby() {
    const tables = [];
    for (const table of this.tables.values()) {
      const map = getMapById(table.mapId);
      const seatedCount = table.seats.filter(Boolean).length;
      tables.push({
        id: table.id,
        name: table.name,
        status: table.status,
        mapId: map.id,
        mapName: map.name,
        totalPairs: map.totalPairs,
        seatedCount,
        maxSeats: SEATS_PER_TABLE,
        isFull: seatedCount >= SEATS_PER_TABLE,
        spectatorCount: table.spectators.size,
        version: table.version,
        seats: table.seats.map((s, idx) =>
          s
            ? {
                seatIndex: idx,
                userId: s.userId,
                name: s.name,
                level: s.level,
                title: s.title,
                badgeColor: s.badgeColor,
                points: s.points,
                ready: s.ready,
              }
            : null
        ),
      });
    }
    return {
      serverTime: Date.now(),
      version: this.globalVersion,
      maps: getPublicMaps(),
      levels: LEVELS,
      tables,
      chats: this.lobbyChats,
    };
  }

  /**
   * 单桌详情序列化。对战和观战均可查看真实花色，操作仍按请求者的 userId 校验。
   */
  serializeTableForUser(table, viewerUserId) {
    const uid = String(viewerUserId || '');
    const map = getMapById(table.mapId);
    const seatedCount = table.seats.filter(Boolean).length;
    const mySeatIndex = table.seats.findIndex((s) => s && s.userId === uid);
    const isSpectator = mySeatIndex === -1 && table.spectators.has(uid);

    let gameView = null;
    if (table.status === 'playing' && table.game) {
      const playersView = {};
      for (const [pId, gp] of Object.entries(table.game.players)) {
        playersView[pId] = {
          userId: gp.userId,
          name: gp.name,
          level: gp.level,
          title: gp.title,
          badgeColor: gp.badgeColor,
          seatIndex: gp.seatIndex,
          remainingTiles: gp.remainingTiles,
          matchedPairs: gp.matchedPairs,
          bombs: gp.bombs,
          shuffles: gp.shuffles,
          deadlineAt: gp.deadlineAt,
          combo: gp.combo,
          maxCombo: gp.maxCombo,
          status: gp.status,
          eliminatedReason: gp.eliminatedReason,
          deadlocked: pId === uid ? gp.deadlocked : false,
          lastEffect: gp.lastEffect,
          grid: gp.grid,
          miniGrid: extractOccupancyGrid(gp.grid),
        };
      }

      gameView = {
        matchUid: table.game.matchUid,
        mapId: table.game.mapId,
        mapName: table.game.mapName,
        rows: ROWS,
        cols: COLS,
        totalTiles: table.game.totalTiles,
        totalPairs: table.game.totalPairs,
        startedAt: table.game.startedAt,
        participantCount: table.game.participantCount,
        canSeeAllFullGrids: true,
        players: playersView,
      };
    }

    return {
      serverTime: Date.now(),
      id: table.id,
      name: table.name,
      status: table.status,
      version: table.version,
      mapId: map.id,
      mapName: map.name,
      mapDifficulty: map.difficulty,
      mapDescription: map.description,
      totalPairs: map.totalPairs,
      seatedCount,
      maxSeats: SEATS_PER_TABLE,
      isFull: seatedCount >= SEATS_PER_TABLE,
      myRole: mySeatIndex !== -1 ? 'player' : isSpectator ? 'spectator' : 'visitor',
      mySeatIndex,
      seats: table.seats.map((s, idx) =>
        s
          ? {
              seatIndex: idx,
              userId: s.userId,
              name: s.name,
              points: s.points,
              level: s.level,
              title: s.title,
              badgeColor: s.badgeColor,
              wins: s.wins,
              ready: s.ready,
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

module.exports = new RoomManager();
