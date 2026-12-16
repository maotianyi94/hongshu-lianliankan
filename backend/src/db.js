'use strict';

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { computeLevelInfo } = require('./levels');

/**
 * 公网版持久化存储层：
 * - 若配置了 DATABASE_URL 环境变量（如 Render / Railway 云端 PostgreSQL），优先写入 PostgreSQL
 * - 否则自动持久化到本地 backend/data/store.json，免数据库配置开箱即用，重启不丢积分与等级
 */
const DATA_DIR = process.env.DATA_DIR || path.resolve(__dirname, '..', 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

let pool = null;
let schemaReady = false;
let localStore = { users: {}, matches: [] };
let storeLoaded = false;

function ensureLocalStore() {
  if (storeLoaded) return;
  storeLoaded = true;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
      if (raw && typeof raw === 'object') {
        localStore.users = raw.users || {};
        localStore.matches = Array.isArray(raw.matches) ? raw.matches : [];
      }
    }
  } catch (err) {
    console.warn('[db] load store.json warning:', err.message);
  }
}

function saveLocalStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(localStore, null, 2), 'utf8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.warn('[db] save store.json warning:', err.message);
  }
}

function getPool() {
  if (pool) return pool;
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) return null;

  pool = new Pool({
    connectionString: dbUrl,
    ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  pool.on('error', (err) => {
    console.error('[db] unexpected pool error:', err.message);
  });

  return pool;
}

async function ensureSchema() {
  const activePool = getPool();
  if (!activePool) {
    ensureLocalStore();
    return;
  }
  if (schemaReady) return;

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS llk_users (
      sso_id TEXT PRIMARY KEY,
      email TEXT NOT NULL DEFAULT '',
      nickname TEXT NOT NULL,
      points INTEGER NOT NULL DEFAULT 0,
      level INTEGER NOT NULL DEFAULT 1,
      wins INTEGER NOT NULL DEFAULT 0,
      losses INTEGER NOT NULL DEFAULT 0,
      games_played INTEGER NOT NULL DEFAULT 0,
      best_combo INTEGER NOT NULL DEFAULT 0,
      fastest_win_sec INTEGER,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await activePool.query(`
    CREATE INDEX IF NOT EXISTS idx_llk_users_points
    ON llk_users (points DESC, wins DESC);
  `);

  await activePool.query(`
    CREATE TABLE IF NOT EXISTS llk_matches (
      match_uid TEXT PRIMARY KEY,
      table_id INTEGER NOT NULL,
      map_id TEXT NOT NULL,
      winner_sso_id TEXT,
      winner_name TEXT,
      player_count INTEGER NOT NULL DEFAULT 1,
      duration_sec INTEGER NOT NULL DEFAULT 0,
      summary_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  schemaReady = true;
}

function formatUserProfile(row) {
  const levelInfo = computeLevelInfo(row.points);
  return {
    userId: row.sso_id,
    email: row.email || '',
    name: row.nickname || '红薯玩家',
    points: Number(row.points) || 0,
    level: levelInfo.level,
    title: levelInfo.title,
    badgeColor: levelInfo.badgeColor,
    currentMin: levelInfo.currentMin,
    nextMin: levelInfo.nextMin,
    nextTitle: levelInfo.nextTitle,
    progressPct: levelInfo.progressPct,
    pointsToNext: levelInfo.pointsToNext,
    wins: Number(row.wins) || 0,
    losses: Number(row.losses) || 0,
    gamesPlayed: Number(row.games_played) || 0,
    bestCombo: Number(row.best_combo) || 0,
    fastestWinSec: row.fastest_win_sec != null ? Number(row.fastest_win_sec) : null,
    hasCustomName: Boolean(row.has_custom_name || (row.nickname && !row.nickname.startsWith('玩家_'))),
  };
}

/**
 * 获取或自动创建玩家档案（若客户端传了明确新昵称则更新，否则保留已有昵称）
 */
async function upsertUser(playerIdentity, explicitNicknameUpdate = false) {
  const playerId = String(playerIdentity.userId);
  const incomingName = String(playerIdentity.name || '').trim().slice(0, 18);

  const activePool = getPool();
  if (activePool) {
    await ensureSchema();
    const existingRes = await activePool.query('SELECT * FROM llk_users WHERE sso_id = $1', [playerId]);
    if (existingRes.rows[0]) {
      if (explicitNicknameUpdate && incomingName) {
        const upd = await activePool.query(
          'UPDATE llk_users SET nickname = $2, updated_at = NOW() WHERE sso_id = $1 RETURNING *',
          [playerId, incomingName]
        );
        return formatUserProfile(upd.rows[0]);
      }
      return formatUserProfile(existingRes.rows[0]);
    }

    const finalName = incomingName || `玩家_${playerId.slice(-4)}`;
    const res = await activePool.query(
      `
      INSERT INTO llk_users (sso_id, email, nickname, updated_at)
      VALUES ($1, '', $2, NOW())
      ON CONFLICT (sso_id) DO UPDATE SET updated_at = NOW()
      RETURNING *
      `,
      [playerId, finalName]
    );
    return formatUserProfile(res.rows[0]);
  }

  ensureLocalStore();
  const existing = localStore.users[playerId];
  if (existing) {
    if (explicitNicknameUpdate && incomingName) {
      existing.nickname = incomingName;
      existing.has_custom_name = true;
      saveLocalStore();
    } else if (incomingName && !existing.has_custom_name && existing.nickname.startsWith('玩家_')) {
      existing.nickname = incomingName;
      existing.has_custom_name = true;
      saveLocalStore();
    }
    return formatUserProfile(existing);
  }

  const hasCustom = Boolean(incomingName);
  const fresh = {
    sso_id: playerId,
    email: '',
    nickname: incomingName || `玩家_${playerId.slice(-4)}`,
    has_custom_name: hasCustom,
    points: 0,
    level: 1,
    wins: 0,
    losses: 0,
    games_played: 0,
    best_combo: 0,
    fastest_win_sec: null,
  };
  localStore.users[playerId] = fresh;
  saveLocalStore();
  return formatUserProfile(fresh);
}

async function getUserProfile(playerId) {
  const key = String(playerId);
  const activePool = getPool();
  if (activePool) {
    await ensureSchema();
    const res = await activePool.query('SELECT * FROM llk_users WHERE sso_id = $1', [key]);
    return res.rows[0] ? formatUserProfile(res.rows[0]) : null;
  }
  ensureLocalStore();
  const row = localStore.users[key];
  return row ? formatUserProfile(row) : null;
}

async function settleMatchInDb({
  matchUid,
  tableId,
  mapId,
  winnerUserId,
  winnerName,
  durationSec,
  participants,
}) {
  const activePool = getPool();
  const updatedProfiles = new Map();

  if (activePool) {
    await ensureSchema();
    const client = await activePool.connect();
    try {
      await client.query('BEGIN');
      for (const p of participants) {
        const curRes = await client.query(
          `
          INSERT INTO llk_users (sso_id, email, nickname, updated_at)
          VALUES ($1, '', $2, NOW())
          ON CONFLICT (sso_id) DO UPDATE SET updated_at = NOW()
          RETURNING *
          `,
          [String(p.userId), String(p.name)]
        );
        const row = curRes.rows[0];
        const prevLevelInfo = computeLevelInfo(row.points);
        const newPoints = (Number(row.points) || 0) + (Number(p.pointsEarned) || 0);
        const newLevelInfo = computeLevelInfo(newPoints);
        const newWins = (Number(row.wins) || 0) + (p.isWinner ? 1 : 0);
        const newLosses = (Number(row.losses) || 0) + (p.isWinner ? 0 : 1);
        const newGames = (Number(row.games_played) || 0) + 1;
        const newBestCombo = Math.max(Number(row.best_combo) || 0, Number(p.maxCombo) || 0);
        let newFastest = row.fastest_win_sec != null ? Number(row.fastest_win_sec) : null;
        if (p.isWinner && durationSec > 0) {
          newFastest = newFastest == null ? durationSec : Math.min(newFastest, durationSec);
        }

        const updRes = await client.query(
          `
          UPDATE llk_users
          SET points = $2,
              level = $3,
              wins = $4,
              losses = $5,
              games_played = $6,
              best_combo = $7,
              fastest_win_sec = $8,
              updated_at = NOW()
          WHERE sso_id = $1
          RETURNING *
          `,
          [
            String(p.userId),
            newPoints,
            newLevelInfo.level,
            newWins,
            newLosses,
            newGames,
            newBestCombo,
            newFastest,
          ]
        );
        const formatted = formatUserProfile(updRes.rows[0]);
        updatedProfiles.set(String(p.userId), {
          profile: formatted,
          prevLevel: prevLevelInfo.level,
          newLevel: newLevelInfo.level,
          leveledUp: newLevelInfo.level > prevLevelInfo.level,
        });
      }

      await client.query(
        `
        INSERT INTO llk_matches (
          match_uid, table_id, map_id, winner_sso_id, winner_name,
          player_count, duration_sec, summary_json
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
        ON CONFLICT (match_uid) DO NOTHING
        `,
        [
          matchUid,
          tableId,
          mapId,
          winnerUserId || null,
          winnerName || null,
          participants.length,
          durationSec,
          JSON.stringify(participants),
        ]
      );

      await client.query('COMMIT');
      return updatedProfiles;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  ensureLocalStore();
  for (const p of participants) {
    const key = String(p.userId);
    if (!localStore.users[key]) {
      localStore.users[key] = {
        sso_id: key,
        email: '',
        nickname: String(p.name),
        has_custom_name: true,
        points: 0,
        level: 1,
        wins: 0,
        losses: 0,
        games_played: 0,
        best_combo: 0,
        fastest_win_sec: null,
      };
    }
    const row = localStore.users[key];
    const prevLevelInfo = computeLevelInfo(row.points);
    row.points += Number(p.pointsEarned) || 0;
    const newLevelInfo = computeLevelInfo(row.points);
    row.level = newLevelInfo.level;
    row.wins += p.isWinner ? 1 : 0;
    row.losses += p.isWinner ? 0 : 1;
    row.games_played += 1;
    row.best_combo = Math.max(row.best_combo, Number(p.maxCombo) || 0);
    if (p.isWinner && durationSec > 0) {
      row.fastest_win_sec =
        row.fastest_win_sec == null ? durationSec : Math.min(row.fastest_win_sec, durationSec);
    }
    updatedProfiles.set(key, {
      profile: formatUserProfile(row),
      prevLevel: prevLevelInfo.level,
      newLevel: newLevelInfo.level,
      leveledUp: newLevelInfo.level > prevLevelInfo.level,
    });
  }
  localStore.matches.unshift({
    matchUid,
    tableId,
    mapId,
    winnerUserId,
    winnerName,
    playerCount: participants.length,
    durationSec,
    createdAt: Date.now(),
  });
  if (localStore.matches.length > 80) localStore.matches.length = 80;
  saveLocalStore();
  return updatedProfiles;
}

async function getLeaderboard(limit = 15) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 15));
  const activePool = getPool();
  if (activePool) {
    await ensureSchema();
    const res = await activePool.query(
      `
      SELECT * FROM llk_users
      ORDER BY points DESC, wins DESC, updated_at ASC
      LIMIT $1
      `,
      [safeLimit]
    );
    return res.rows.map((r, idx) => ({
      rank: idx + 1,
      ...formatUserProfile(r),
    }));
  }

  ensureLocalStore();
  return Object.values(localStore.users)
    .sort((a, b) => b.points - a.points || b.wins - a.wins)
    .slice(0, safeLimit)
    .map((r, idx) => ({
      rank: idx + 1,
      ...formatUserProfile(r),
    }));
}

module.exports = {
  ensureSchema,
  upsertUser,
  getUserProfile,
  settleMatchInDb,
  getLeaderboard,
};
