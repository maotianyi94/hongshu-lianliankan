'use strict';

const { ROWS, COLS, TILE_TYPES_COUNT, getMapById } = require('./maps');

/**
 * grid 结构为 (ROWS + 2) x (COLS + 2)，其中：
 * - 外圈 r=0, r=ROWS+1, c=0, c=COLS+1 恒为 0（允许边界外连线）
 * - 内部 r=1..ROWS, c=1..COLS 为实际棋盘坐标（0 表示空，1..18 表示图案类型）
 */

function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * 检查同行或同列两点之间（不含端点）是否全为空格 0
 */
function isClearSegment(grid, r1, c1, r2, c2) {
  if (r1 === r2) {
    const minC = Math.min(c1, c2);
    const maxC = Math.max(c1, c2);
    for (let c = minC + 1; c < maxC; c += 1) {
      if (grid[r1][c] !== 0) return false;
    }
    return true;
  }
  if (c1 === c2) {
    const minR = Math.min(r1, r2);
    const maxR = Math.max(r1, r2);
    for (let r = minR + 1; r < maxR; r += 1) {
      if (grid[r][c1] !== 0) return false;
    }
    return true;
  }
  return false;
}

function pathLength(points) {
  let dist = 0;
  for (let i = 1; i < points.length; i += 1) {
    dist += Math.abs(points[i][0] - points[i - 1][0]) + Math.abs(points[i][1] - points[i - 1][1]);
  }
  return dist;
}

/**
 * 查找最多 2 次拐弯（3 段直线）以内的连通折线路径
 * 返回折点坐标数组 [[r1,c1], ..., [r2,c2]]，不可连通则返回 null
 */
function findLinkPath(grid, r1, c1, r2, c2) {
  if (
    !Number.isInteger(r1) || !Number.isInteger(c1) ||
    !Number.isInteger(r2) || !Number.isInteger(c2)
  ) {
    return null;
  }
  if (r1 < 1 || r1 > ROWS || c1 < 1 || c1 > COLS) return null;
  if (r2 < 1 || r2 > ROWS || c2 < 1 || c2 > COLS) return null;
  if (r1 === r2 && c1 === c2) return null;

  const t1 = grid[r1][c1];
  const t2 = grid[r2][c2];
  if (!t1 || t1 !== t2) return null;

  // 0 折（同一直线）
  if ((r1 === r2 || c1 === c2) && isClearSegment(grid, r1, c1, r2, c2)) {
    return [[r1, c1], [r2, c2]];
  }

  // 1 折（L 型拐角）
  if (grid[r1][c2] === 0 && isClearSegment(grid, r1, c1, r1, c2) && isClearSegment(grid, r1, c2, r2, c2)) {
    return [[r1, c1], [r1, c2], [r2, c2]];
  }
  if (grid[r2][c1] === 0 && isClearSegment(grid, r1, c1, r2, c1) && isClearSegment(grid, r2, c1, r2, c2)) {
    return [[r1, c1], [r2, c1], [r2, c2]];
  }

  // 2 折（扫描所有中转行 r 或中转列 c，选取最短路径）
  let bestPath = null;
  let bestDist = Infinity;

  for (let r = 0; r <= ROWS + 1; r += 1) {
    if (r === r1 || r === r2) continue;
    if (grid[r][c1] === 0 && grid[r][c2] === 0) {
      if (
        isClearSegment(grid, r1, c1, r, c1) &&
        isClearSegment(grid, r, c1, r, c2) &&
        isClearSegment(grid, r, c2, r2, c2)
      ) {
        const candidate = [[r1, c1], [r, c1], [r, c2], [r2, c2]];
        const d = pathLength(candidate);
        if (d < bestDist) {
          bestDist = d;
          bestPath = candidate;
        }
      }
    }
  }

  for (let c = 0; c <= COLS + 1; c += 1) {
    if (c === c1 || c === c2) continue;
    if (grid[r1][c] === 0 && grid[r2][c] === 0) {
      if (
        isClearSegment(grid, r1, c1, r1, c) &&
        isClearSegment(grid, r1, c, r2, c) &&
        isClearSegment(grid, r2, c, r2, c2)
      ) {
        const candidate = [[r1, c1], [r1, c], [r2, c], [r2, c2]];
        const d = pathLength(candidate);
        if (d < bestDist) {
          bestDist = d;
          bestPath = candidate;
        }
      }
    }
  }

  return bestPath;
}

/**
 * 查找当前盘面任意一对可合法连线消除的方块
 */
function findAnyValidPair(grid) {
  const byType = new Map();
  for (let r = 1; r <= ROWS; r += 1) {
    for (let c = 1; c <= COLS; c += 1) {
      const t = grid[r][c];
      if (t > 0) {
        if (!byType.has(t)) byType.set(t, []);
        byType.get(t).push([r, c]);
      }
    }
  }

  for (const [tileType, coords] of byType.entries()) {
    for (let i = 0; i < coords.length; i += 1) {
      for (let j = i + 1; j < coords.length; j += 1) {
        const [r1, c1] = coords[i];
        const [r2, c2] = coords[j];
        const path = findLinkPath(grid, r1, c1, r2, c2);
        if (path) {
          return { r1, c1, r2, c2, tileType, path };
        }
      }
    }
  }
  return null;
}

/**
 * 炸弹道具选对：优先炸毁当前可连线的一对；若死局则直接炸毁任意一对相同图案方块
 */
function findBombPair(grid) {
  const valid = findAnyValidPair(grid);
  if (valid) {
    return { r1: valid.r1, c1: valid.c1, r2: valid.r2, c2: valid.c2, tileType: valid.tileType };
  }
  const byType = new Map();
  for (let r = 1; r <= ROWS; r += 1) {
    for (let c = 1; c <= COLS; c += 1) {
      const t = grid[r][c];
      if (t > 0) {
        if (!byType.has(t)) byType.set(t, []);
        byType.get(t).push([r, c]);
        if (byType.get(t).length >= 2) {
          const list = byType.get(t);
          return {
            r1: list[0][0],
            c1: list[0][1],
            r2: list[1][0],
            c2: list[1][1],
            tileType: t,
          };
        }
      }
    }
  }
  return null;
}

/**
 * 乱序道具：将棋盘上所有剩余未消除方块位置重排，尽可能保证重排后至少存在一对可消解
 */
function shuffleRemainingTiles(grid) {
  const coords = [];
  const values = [];
  for (let r = 1; r <= ROWS; r += 1) {
    for (let c = 1; c <= COLS; c += 1) {
      if (grid[r][c] > 0) {
        coords.push([r, c]);
        values.push(grid[r][c]);
      }
    }
  }
  if (values.length <= 2) return grid;

  for (let attempt = 0; attempt < 30; attempt += 1) {
    shuffleArray(values);
    for (let i = 0; i < coords.length; i += 1) {
      const [r, c] = coords[i];
      grid[r][c] = values[i];
    }
    if (findAnyValidPair(grid)) {
      return grid;
    }
  }
  return grid;
}

/**
 * 根据地图 ID 生成保证初始有解的棋盘
 */
function generateBoard(mapId) {
  const map = getMapById(mapId);
  const coords = [];
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      if (map.mask[r][c]) {
        coords.push([r + 1, c + 1]);
      }
    }
  }

  const totalPairs = coords.length / 2;
  // 选取本局使用的图案池（14~18种），成对放入确保所有方块严格配对
  const palette = [];
  for (let t = 1; t <= TILE_TYPES_COUNT; t += 1) palette.push(t);
  shuffleArray(palette);

  const values = [];
  for (let p = 0; p < totalPairs; p += 1) {
    const tileType = palette[p % TILE_TYPES_COUNT];
    values.push(tileType, tileType);
  }

  const grid = Array.from({ length: ROWS + 2 }, () => Array(COLS + 2).fill(0));
  for (let attempt = 0; attempt < 40; attempt += 1) {
    shuffleArray(values);
    for (let i = 0; i < coords.length; i += 1) {
      const [r, c] = coords[i];
      grid[r][c] = values[i];
    }
    if (findAnyValidPair(grid)) {
      break;
    }
  }

  return {
    map,
    grid,
    totalTiles: coords.length,
    totalPairs,
  };
}

/**
 * 生成对手缩略盘面掩码（仅暴露哪些格子还有方块 1/0，既能实时展示进度又防偷看花色作弊）
 */
function extractOccupancyGrid(grid) {
  const mini = [];
  for (let r = 1; r <= ROWS; r += 1) {
    const row = [];
    for (let c = 1; c <= COLS; c += 1) {
      row.push(grid[r][c] > 0 ? 1 : 0);
    }
    mini.push(row);
  }
  return mini;
}

module.exports = {
  ROWS,
  COLS,
  cloneGrid,
  findLinkPath,
  findAnyValidPair,
  findBombPair,
  shuffleRemainingTiles,
  generateBoard,
  extractOccupancyGrid,
};
