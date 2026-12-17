/**
 * 红薯游戏大厅（欢乐连连看 + 红薯堂）公网独立版后端服务
 *
 * - 免企业 SSO：基于浏览器持久化 X-Player-Token + 玩家自定义昵称即可进入联机
 * - 支持 WebSocket + HTTP 双通道实时状态同步（兼容 Cloudflare Tunnel / Render / Railway / Nginx 反代）
 */
'use strict';

const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const Koa = require('koa');
const Router = require('@koa/router');
const bodyParser = require('koa-bodyparser');
const serve = require('koa-static');
const { WebSocketServer } = require('ws');

const db = require('./db');
const roomManager = require('./roomManager');
const qqtManager = require('./qqtManager');
const { getPublicMaps } = require('./maps');
const { getPublicQqtMaps } = require('./qqtMaps');
const { LEVELS } = require('./levels');

const PORT = parseInt(process.env.PORT || process.env.APP_PORT || '3090', 10);
const HOST = '0.0.0.0';

const FRONTEND_DIST = path.resolve(__dirname, '..', '..', 'frontend', 'dist');
const INDEX_HTML = path.join(FRONTEND_DIST, 'index.html');

function sanitizeToken(raw) {
  const clean = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  if (clean.length >= 6) return clean;
  return null;
}

function hashTokenToUserId(token) {
  return 'pub_' + crypto.createHash('sha256').update(token).digest('hex').slice(0, 16);
}

function parsePublicPlayer(headers, queryUrl = '') {
  let rawToken = headers['x-player-token'];
  let rawName = '';

  if (headers['x-player-name']) {
    try {
      rawName = decodeURIComponent(String(headers['x-player-name'])).trim().slice(0, 18);
    } catch {
      rawName = '';
    }
  }

  if (!rawToken && queryUrl) {
    try {
      const u = new URL(queryUrl, 'http://localhost');
      rawToken = u.searchParams.get('token') || '';
      if (!rawName && u.searchParams.get('name')) {
        rawName = String(u.searchParams.get('name')).trim().slice(0, 18);
      }
    } catch {
      // ignore
    }
  }

  const token = sanitizeToken(rawToken);
  if (!token) return null;

  return {
    userId: hashTokenToUserId(token),
    name: rawName,
    email: '',
  };
}

async function requireProfile(ctx) {
  const player = parsePublicPlayer(ctx.headers, ctx.url);
  if (!player) {
    ctx.throw(401, 'missing player token');
  }
  const profile = await db.upsertUser(player, false);
  roomManager.touchUser(profile);
  qqtManager.touchUser(profile);
  return profile;
}

function extractTabId(ctx) {
  const raw =
    ctx.headers['x-client-tab'] ||
    ctx.query.tabId ||
    (ctx.request && ctx.request.body && ctx.request.body.tabId) ||
    '';
  const clean = String(raw)
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 48);
  return clean || null;
}

function extractUrlParam(queryUrl, key) {
  if (!queryUrl) return null;
  try {
    const u = new URL(queryUrl, 'http://localhost');
    const clean = String(u.searchParams.get(key) || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 48);
    return clean || null;
  } catch {
    return null;
  }
}

async function leaveLlkIfPresent(profile, tabId = null) {
  await roomManager.leaveAllForUser(
    profile.userId,
    tabId ? { onlyTabId: tabId, ifStaleMs: 4000 } : {}
  );
}

async function leaveQqtIfPresent(profile, tabId = null) {
  await qqtManager.leaveAllForUser(
    profile.userId,
    tabId ? { onlyTabId: tabId, ifStaleMs: 4000 } : {}
  );
}

const app = new Koa();
const router = new Router();

app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    const status = err.status || err.statusCode || 500;
    ctx.status = status;
    ctx.body = {
      ok: false,
      error: err.message || 'server error',
    };
  }
});

router.get('/health', (ctx) => {
  ctx.body = { ok: true };
});

router.get('/api/health', (ctx) => {
  ctx.body = { ok: true, service: 'hongshu-lianliankan-public' };
});

router.post('/api/auth/nickname', async (ctx) => {
  const player = parsePublicPlayer(ctx.headers, ctx.url);
  if (!player) ctx.throw(401, 'missing player token');
  const nickname = String((ctx.request.body && ctx.request.body.nickname) || '')
    .trim()
    .slice(0, 18);
  if (!nickname) {
    ctx.status = 400;
    ctx.body = { ok: false, error: '请输入 1~18 个字符的昵称' };
    return;
  }
  const profile = await db.upsertUser({ userId: player.userId, name: nickname }, true);
  roomManager.touchUser(profile);
  qqtManager.touchUser(profile);
  ctx.body = { ok: true, me: profile };
});

router.get('/api/whoami', async (ctx) => {
  const profile = await requireProfile(ctx);
  const location =
    qqtManager.findUserLocation(profile.userId) || roomManager.findUserLocation(profile.userId);
  ctx.body = {
    ok: true,
    me: profile,
    location,
    maps: getPublicMaps(),
    qqtMaps: getPublicQqtMaps(),
    levels: LEVELS,
  };
});

router.get('/api/bootstrap', async (ctx) => {
  const profile = await requireProfile(ctx);
  const tabId = extractTabId(ctx);
  const leaderboard = await db.getLeaderboard(15);
  const requestedGame = ctx.query.game === 'qqt' ? 'qqt' : 'llk';
  const requestedTableId = ctx.query.tableId ? Number(ctx.query.tableId) : null;

  let activeTable = null;
  let activeQqtTable = null;

  if (requestedGame === 'qqt' && requestedTableId && qqtManager.tables.has(requestedTableId)) {
    qqtManager.touchTablePresence(profile.userId, requestedTableId, tabId);
    activeQqtTable = qqtManager.serializeTableForUser(
      qqtManager.tables.get(requestedTableId),
      profile.userId
    );
  } else if (requestedTableId && roomManager.tables.has(requestedTableId)) {
    roomManager.touchTablePresence(profile.userId, requestedTableId, tabId);
    activeTable = roomManager.serializeTableForUser(
      roomManager.tables.get(requestedTableId),
      profile.userId
    );
  } else {
    // 进入大厅根地址（无指定桌号）时，清理当前标签页或已失联的残留占座，不再把已退房玩家强行拉回旧房间
    const evictOpts = tabId ? { onlyTabId: tabId, ifStaleMs: 3500 } : { ifStaleMs: 3500 };
    await roomManager.leaveAllForUser(profile.userId, evictOpts);
    await qqtManager.leaveAllForUser(profile.userId, evictOpts);
  }

  ctx.body = {
    ok: true,
    me: profile,
    lobby: roomManager.serializeLobby(),
    qqtLobby: qqtManager.serializeLobby(),
    leaderboard,
    table: activeTable,
    qqtTable: activeQqtTable,
  };
});

router.get('/api/sync', async (ctx) => {
  const profile = await requireProfile(ctx);
  const tabId = extractTabId(ctx);
  const game = ctx.query.game === 'qqt' ? 'qqt' : 'llk';
  const tableId = ctx.query.tableId ? Number(ctx.query.tableId) : null;

  let tableData = null;
  let qqtTableData = null;

  if (game === 'qqt' && tableId && qqtManager.tables.has(tableId)) {
    qqtManager.touchTablePresence(profile.userId, tableId, tabId);
    qqtTableData = qqtManager.serializeTableForUser(qqtManager.tables.get(tableId), profile.userId);
  } else if (tableId && roomManager.tables.has(tableId)) {
    roomManager.touchTablePresence(profile.userId, tableId, tabId);
    tableData = roomManager.serializeTableForUser(roomManager.tables.get(tableId), profile.userId);
  } else if (ctx.query.scene === 'lobby') {
    const evictOpts = tabId ? { onlyTabId: tabId, ifStaleMs: 4500 } : {};
    await roomManager.leaveAllForUser(profile.userId, evictOpts);
    await qqtManager.leaveAllForUser(profile.userId, evictOpts);
  }

  ctx.body = {
    ok: true,
    serverTime: Date.now(),
    me: profile,
    lobby: roomManager.serializeLobby(),
    qqtLobby: qqtManager.serializeLobby(),
    table: tableData,
    qqtTable: qqtTableData,
  };
});

router.post('/api/leave-all', async (ctx) => {
  const profile = await requireProfile(ctx);
  const tabId = extractTabId(ctx);
  const opts = tabId ? { onlyTabId: tabId, ifStaleMs: 4000 } : {};
  await roomManager.leaveAllForUser(profile.userId, opts);
  await qqtManager.leaveAllForUser(profile.userId, opts);
  ctx.body = {
    ok: true,
    lobby: roomManager.serializeLobby(),
    qqtLobby: qqtManager.serializeLobby(),
  };
});

router.get('/api/leaderboard', async (ctx) => {
  await requireProfile(ctx);
  const leaderboard = await db.getLeaderboard(20);
  ctx.body = { ok: true, leaderboard };
});

router.post('/api/lobby/chat', async (ctx) => {
  const profile = await requireProfile(ctx);
  const text = ctx.request.body && ctx.request.body.text;
  ctx.body = roomManager.sendLobbyChat(profile, text);
});

/* ==================== 游戏 1：欢乐连连看 接口 ==================== */
router.post('/api/tables/quick-join', async (ctx) => {
  const profile = await requireProfile(ctx);
  const tabId = extractTabId(ctx);
  await leaveQqtIfPresent(profile, tabId);
  ctx.body = await roomManager.quickJoin(profile, tabId);
});

router.post('/api/tables/:id/sit', async (ctx) => {
  const profile = await requireProfile(ctx);
  const tabId = extractTabId(ctx);
  await leaveQqtIfPresent(profile, tabId);
  const seatIndex =
    ctx.request.body && ctx.request.body.seatIndex !== undefined
      ? ctx.request.body.seatIndex
      : null;
  ctx.body = await roomManager.sitAtTable(profile, Number(ctx.params.id), seatIndex, tabId);
});

router.post('/api/tables/:id/spectate', async (ctx) => {
  const profile = await requireProfile(ctx);
  const tabId = extractTabId(ctx);
  await leaveQqtIfPresent(profile, tabId);
  ctx.body = await roomManager.spectateTable(profile, Number(ctx.params.id), tabId);
});

router.post('/api/tables/:id/leave', async (ctx) => {
  const profile = await requireProfile(ctx);
  const tabId = extractTabId(ctx);
  await roomManager.leaveTable(profile, Number(ctx.params.id), tabId);
  ctx.body = {
    ok: true,
    lobby: roomManager.serializeLobby(),
    qqtLobby: qqtManager.serializeLobby(),
  };
});

router.post('/api/tables/:id/map', async (ctx) => {
  const profile = await requireProfile(ctx);
  const mapId = ctx.request.body && ctx.request.body.mapId;
  ctx.body = roomManager.selectMap(profile, Number(ctx.params.id), mapId);
});

router.post('/api/tables/:id/ready', async (ctx) => {
  const profile = await requireProfile(ctx);
  const ready =
    ctx.request.body && typeof ctx.request.body.ready === 'boolean'
      ? ctx.request.body.ready
      : null;
  ctx.body = await roomManager.toggleReady(profile, Number(ctx.params.id), ready);
});

router.post('/api/tables/:id/chat', async (ctx) => {
  const profile = await requireProfile(ctx);
  const text = ctx.request.body && ctx.request.body.text;
  ctx.body = roomManager.sendQuickChat(profile, Number(ctx.params.id), text);
});

router.post('/api/tables/:id/match', async (ctx) => {
  const profile = await requireProfile(ctx);
  const { r1, c1, r2, c2 } = ctx.request.body || {};
  ctx.body = await roomManager.matchPair(
    profile,
    Number(ctx.params.id),
    Number(r1),
    Number(c1),
    Number(r2),
    Number(c2)
  );
});

router.post('/api/tables/:id/bomb', async (ctx) => {
  const profile = await requireProfile(ctx);
  ctx.body = await roomManager.useBomb(profile, Number(ctx.params.id));
});

router.post('/api/tables/:id/shuffle', async (ctx) => {
  const profile = await requireProfile(ctx);
  ctx.body = await roomManager.useShuffle(profile, Number(ctx.params.id));
});

/* ==================== 游戏 2：红薯堂（致敬 QQ堂）接口 ==================== */
router.post('/api/qqt/tables/quick-join', async (ctx) => {
  const profile = await requireProfile(ctx);
  const tabId = extractTabId(ctx);
  await leaveLlkIfPresent(profile, tabId);
  ctx.body = await qqtManager.quickJoin(profile, tabId);
});

router.post('/api/qqt/tables/:id/sit', async (ctx) => {
  const profile = await requireProfile(ctx);
  const tabId = extractTabId(ctx);
  await leaveLlkIfPresent(profile, tabId);
  const seatIndex =
    ctx.request.body && ctx.request.body.seatIndex !== undefined
      ? ctx.request.body.seatIndex
      : null;
  ctx.body = await qqtManager.sitAtTable(profile, Number(ctx.params.id), seatIndex, tabId);
});

router.post('/api/qqt/tables/:id/spectate', async (ctx) => {
  const profile = await requireProfile(ctx);
  const tabId = extractTabId(ctx);
  await leaveLlkIfPresent(profile, tabId);
  ctx.body = await qqtManager.spectateTable(profile, Number(ctx.params.id), tabId);
});

router.post('/api/qqt/tables/:id/leave', async (ctx) => {
  const profile = await requireProfile(ctx);
  const tabId = extractTabId(ctx);
  await qqtManager.leaveTable(profile, Number(ctx.params.id), tabId);
  ctx.body = {
    ok: true,
    lobby: roomManager.serializeLobby(),
    qqtLobby: qqtManager.serializeLobby(),
  };
});

router.post('/api/qqt/tables/:id/map', async (ctx) => {
  const profile = await requireProfile(ctx);
  const mapId = ctx.request.body && ctx.request.body.mapId;
  ctx.body = qqtManager.selectMap(profile, Number(ctx.params.id), mapId);
});

router.post('/api/qqt/tables/:id/ready', async (ctx) => {
  const profile = await requireProfile(ctx);
  const ready =
    ctx.request.body && typeof ctx.request.body.ready === 'boolean'
      ? ctx.request.body.ready
      : null;
  ctx.body = await qqtManager.toggleReady(profile, Number(ctx.params.id), ready);
});

router.post('/api/qqt/tables/:id/chat', async (ctx) => {
  const profile = await requireProfile(ctx);
  const text = ctx.request.body && ctx.request.body.text;
  ctx.body = qqtManager.sendQuickChat(profile, Number(ctx.params.id), text);
});

router.post('/api/qqt/tables/:id/bot/add', async (ctx) => {
  const profile = await requireProfile(ctx);
  const seatIndex =
    ctx.request.body && ctx.request.body.seatIndex !== undefined
      ? ctx.request.body.seatIndex
      : null;
  ctx.body = qqtManager.addBot(profile, Number(ctx.params.id), seatIndex);
});

router.post('/api/qqt/tables/:id/bot/remove', async (ctx) => {
  const profile = await requireProfile(ctx);
  const seatIndex = ctx.request.body && ctx.request.body.seatIndex;
  ctx.body = qqtManager.removeBot(profile, Number(ctx.params.id), seatIndex);
});

router.post('/api/qqt/tables/:id/input', async (ctx) => {
  const profile = await requireProfile(ctx);
  ctx.body = qqtManager.handlePlayerInput(profile, Number(ctx.params.id), ctx.request.body || {});
});

app.use(bodyParser());
app.use(router.routes()).use(router.allowedMethods());

if (fs.existsSync(FRONTEND_DIST)) {
  app.use(serve(FRONTEND_DIST));
  app.use(async (ctx, next) => {
    await next();
    if (ctx.status === 404 && fs.existsSync(INDEX_HTML) && !ctx.path.startsWith('/api/')) {
      ctx.type = 'html';
      ctx.body = fs.createReadStream(INDEX_HTML);
    }
  });
}

const server = http.createServer(app.callback());

const wss = new WebSocketServer({ noServer: true });
const wsClients = new Set();

server.on('upgrade', (req, socket, head) => {
  if (!req.url || !req.url.includes('/api/ws')) {
    socket.destroy();
    return;
  }
  const player = parsePublicPlayer(req.headers, req.url);
  if (!player) {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.publicPlayer = player;
    ws.tabId = extractUrlParam(req.url, 'tabId');
    ws.watchingGame = 'llk';
    ws.watchingTableId = null;
    wss.emit('connection', ws, req);
  });
});

wss.on('connection', async (ws) => {
  wsClients.add(ws);
  try {
    const profile = await db.upsertUser(ws.publicPlayer, false);
    roomManager.touchUser(profile);
    qqtManager.touchUser(profile);
    ws.send(
      JSON.stringify({
        type: 'connected',
        serverTime: Date.now(),
        me: profile,
        lobby: roomManager.serializeLobby(),
        qqtLobby: qqtManager.serializeLobby(),
      })
    );
  } catch (err) {
    console.error('[ws] init error:', err.message);
  }

  ws.on('message', async (raw) => {
    try {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'watch_table') {
        ws.watchingGame = msg.game === 'qqt' ? 'qqt' : 'llk';
        ws.watchingTableId = msg.tableId ? Number(msg.tableId) : null;
        if (ws.watchingGame === 'qqt') {
          if (ws.watchingTableId && qqtManager.tables.has(ws.watchingTableId)) {
            qqtManager.touchTablePresence(ws.publicPlayer.userId, ws.watchingTableId, ws.tabId);
            const table = qqtManager.tables.get(ws.watchingTableId);
            ws.send(
              JSON.stringify({
                type: 'qqt_table_snapshot',
                table: qqtManager.serializeTableForUser(table, ws.publicPlayer.userId),
              })
            );
          }
        } else if (ws.watchingTableId && roomManager.tables.has(ws.watchingTableId)) {
          roomManager.touchTablePresence(ws.publicPlayer.userId, ws.watchingTableId, ws.tabId);
          const table = roomManager.tables.get(ws.watchingTableId);
          ws.send(
            JSON.stringify({
              type: 'table_snapshot',
              table: roomManager.serializeTableForUser(table, ws.publicPlayer.userId),
            })
          );
        }
      } else if (msg.type === 'leave_room') {
        ws.watchingTableId = null;
        const opts = ws.tabId ? { onlyTabId: ws.tabId, ifStaleMs: 4000 } : {};
        await roomManager.leaveAllForUser(ws.publicPlayer.userId, opts);
        await qqtManager.leaveAllForUser(ws.publicPlayer.userId, opts);
        ws.send(
          JSON.stringify({
            type: 'left_room_ack',
            serverTime: Date.now(),
            lobby: roomManager.serializeLobby(),
            qqtLobby: qqtManager.serializeLobby(),
          })
        );
      } else if (msg.type === 'qqt_input' && msg.tableId) {
        qqtManager.touchTablePresence(ws.publicPlayer.userId, Number(msg.tableId), ws.tabId);
        qqtManager.handlePlayerInput(
          { userId: ws.publicPlayer.userId, name: ws.publicPlayer.name },
          Number(msg.tableId),
          msg
        );
      } else if (msg.type === 'ping') {
        const profile = await db.upsertUser(ws.publicPlayer, false);
        roomManager.touchUser(profile);
        qqtManager.touchUser(profile);
        if (ws.watchingTableId) {
          if (ws.watchingGame === 'qqt') {
            qqtManager.touchTablePresence(ws.publicPlayer.userId, ws.watchingTableId, ws.tabId);
          } else {
            roomManager.touchTablePresence(ws.publicPlayer.userId, ws.watchingTableId, ws.tabId);
          }
        }
        ws.send(JSON.stringify({ type: 'pong', serverTime: Date.now() }));
      }
    } catch {
      // ignore
    }
  });

  ws.on('close', () => {
    wsClients.delete(ws);
    const uid = ws.publicPlayer && ws.publicPlayer.userId;
    const closedTabId = ws.tabId;
    if (!uid) return;
    const timer = setTimeout(() => {
      let hasActiveRoomSocket = false;
      for (const client of wsClients) {
        if (
          client.readyState === 1 &&
          client.publicPlayer &&
          client.publicPlayer.userId === uid &&
          (!closedTabId || client.tabId === closedTabId) &&
          client.watchingTableId != null
        ) {
          hasActiveRoomSocket = true;
          break;
        }
      }
      if (!hasActiveRoomSocket) {
        const evictOpts = {
          onlyTabId: closedTabId,
          requireStaleMs: 2200,
        };
        roomManager.leaveAllForUser(uid, evictOpts).catch(() => {});
        qqtManager.leaveAllForUser(uid, evictOpts).catch(() => {});
      }
    }, 2500);
    if (timer.unref) timer.unref();
  });
});

roomManager.onBroadcast((evt) => {
  if (wsClients.size === 0) return;
  const lobbyPayload = JSON.stringify({
    type: 'lobby_updated',
    eventType: evt.type,
    tableId: evt.tableId,
    lobby: roomManager.serializeLobby(),
  });

  const changedTable = evt.tableId ? roomManager.tables.get(Number(evt.tableId)) : null;

  for (const ws of wsClients) {
    if (ws.readyState !== 1) continue;
    try {
      ws.send(lobbyPayload);
      if (changedTable && ws.watchingGame === 'llk' && ws.watchingTableId === changedTable.id) {
        ws.send(
          JSON.stringify({
            type: 'table_snapshot',
            eventType: evt.type,
            table: roomManager.serializeTableForUser(changedTable, ws.publicPlayer.userId),
          })
        );
      }
    } catch {
      // ignore
    }
  }
});

qqtManager.onBroadcast((evt) => {
  if (wsClients.size === 0) return;
  const changedTable = evt.tableId ? qqtManager.tables.get(Number(evt.tableId)) : null;
  const isHighFreqTick = evt.type === 'qqt_tick';
  const lobbyPayload = isHighFreqTick
    ? null
    : JSON.stringify({
        type: 'qqt_lobby_updated',
        eventType: evt.type,
        tableId: evt.tableId,
        qqtLobby: qqtManager.serializeLobby(),
      });

  for (const ws of wsClients) {
    if (ws.readyState !== 1) continue;
    try {
      if (lobbyPayload) {
        ws.send(lobbyPayload);
      }
      if (changedTable && ws.watchingGame === 'qqt' && ws.watchingTableId === changedTable.id) {
        ws.send(
          JSON.stringify({
            type: 'qqt_table_snapshot',
            eventType: evt.type,
            table: qqtManager.serializeTableForUser(changedTable, ws.publicPlayer.userId),
          })
        );
      }
    } catch {
      // ignore
    }
  }
});

db.ensureSchema()
  .catch((err) => {
    console.warn('[db] startup ensureSchema warning:', err.message);
  })
  .finally(() => {
    server.listen(PORT, HOST, () => {
      console.log(`[hongshu-lianliankan-public] listening on http://${HOST}:${PORT}`);
    });
  });
