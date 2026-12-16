const ROWS = 8;
const COLS = 12;

function isClearSegment(
  grid: number[][],
  r1: number,
  c1: number,
  r2: number,
  c2: number
): boolean {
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

function pathLength(points: [number, number][]): number {
  let dist = 0;
  for (let i = 1; i < points.length; i += 1) {
    dist += Math.abs(points[i][0] - points[i - 1][0]) + Math.abs(points[i][1] - points[i - 1][1]);
  }
  return dist;
}

/**
 * 前端零延迟预校验两折路径，保证点击消除瞬间渲染闪电连线
 */
export function findClientLinkPath(
  grid: number[][],
  r1: number,
  c1: number,
  r2: number,
  c2: number
): [number, number][] | null {
  if (!grid || !grid[r1] || !grid[r2]) return null;
  if (r1 < 1 || r1 > ROWS || c1 < 1 || c1 > COLS) return null;
  if (r2 < 1 || r2 > ROWS || c2 < 1 || c2 > COLS) return null;
  if (r1 === r2 && c1 === c2) return null;

  const t1 = grid[r1][c1];
  const t2 = grid[r2][c2];
  if (!t1 || t1 !== t2) return null;

  if ((r1 === r2 || c1 === c2) && isClearSegment(grid, r1, c1, r2, c2)) {
    return [
      [r1, c1],
      [r2, c2],
    ];
  }

  if (
    grid[r1][c2] === 0 &&
    isClearSegment(grid, r1, c1, r1, c2) &&
    isClearSegment(grid, r1, c2, r2, c2)
  ) {
    return [
      [r1, c1],
      [r1, c2],
      [r2, c2],
    ];
  }

  if (
    grid[r2][c1] === 0 &&
    isClearSegment(grid, r1, c1, r2, c1) &&
    isClearSegment(grid, r2, c1, r2, c2)
  ) {
    return [
      [r1, c1],
      [r2, c1],
      [r2, c2],
    ];
  }

  let bestPath: [number, number][] | null = null;
  let bestDist = Infinity;

  for (let r = 0; r <= ROWS + 1; r += 1) {
    if (r === r1 || r === r2) continue;
    if (grid[r][c1] === 0 && grid[r][c2] === 0) {
      if (
        isClearSegment(grid, r1, c1, r, c1) &&
        isClearSegment(grid, r, c1, r, c2) &&
        isClearSegment(grid, r, c2, r2, c2)
      ) {
        const candidate: [number, number][] = [
          [r1, c1],
          [r, c1],
          [r, c2],
          [r2, c2],
        ];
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
        const candidate: [number, number][] = [
          [r1, c1],
          [r1, c],
          [r2, c],
          [r2, c2],
        ];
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
