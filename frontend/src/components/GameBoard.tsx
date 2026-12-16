import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TILE_THEMES, TileIcon } from './TileIcon';
import { PlayerEffect } from '../types';

interface GameBoardProps {
  grid: number[][];
  rows: number;
  cols: number;
  interactive: boolean;
  selectedCell: [number, number] | null;
  mismatchPair: [number, number][] | null;
  activePath: [number, number][] | null;
  lastEffect: PlayerEffect | null;
  onTileClick: (r: number, c: number) => void;
}

interface StageMetrics {
  stageW: number;
  stageH: number;
  padLeft: number;
  padTop: number;
  padRight: number;
  padBottom: number;
  gridW: number;
  gridH: number;
}

const GameBoardInner: React.FC<GameBoardProps> = ({
  grid,
  rows,
  cols,
  interactive,
  selectedCell,
  mismatchPair,
  activePath,
  lastEffect,
  onTileClick,
}) => {
  const [effectOverlay, setEffectOverlay] = useState<PlayerEffect | null>(null);
  const [shuffling, setShuffling] = useState(false);
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 680 : false
  );
  const [metrics, setMetrics] = useState<StageMetrics | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const checkViewport = () => {
      setIsPortrait(window.innerWidth < 680);
    };
    window.addEventListener('resize', checkViewport);
    window.addEventListener('orientationchange', checkViewport);
    return () => {
      window.removeEventListener('resize', checkViewport);
      window.removeEventListener('orientationchange', checkViewport);
    };
  }, []);

  const measureBoard = useCallback(() => {
    const stageEl = stageRef.current;
    const gridEl = gridRef.current;
    if (!stageEl || !gridEl) return;

    const sRect = stageEl.getBoundingClientRect();
    const gRect = gridEl.getBoundingClientRect();
    if (sRect.width <= 0 || gRect.width <= 0) return;

    setMetrics({
      stageW: sRect.width,
      stageH: sRect.height,
      padLeft: gRect.left - sRect.left,
      padTop: gRect.top - sRect.top,
      padRight: sRect.right - gRect.right,
      padBottom: sRect.bottom - gRect.bottom,
      gridW: gRect.width,
      gridH: gRect.height,
    });
  }, []);

  useLayoutEffect(() => {
    measureBoard();
    const stageEl = stageRef.current;
    if (!stageEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureBoard());
    ro.observe(stageEl);
    return () => ro.disconnect();
  }, [measureBoard, isPortrait, rows, cols]);

  useEffect(() => {
    if (!lastEffect) return;
    if (Date.now() - lastEffect.ts > 2500) return;

    if (lastEffect.type === 'shuffle' || lastEffect.type === 'auto_shuffle') {
      setShuffling(true);
      const t = window.setTimeout(() => setShuffling(false), 420);
      return () => window.clearTimeout(t);
    }

    setEffectOverlay(lastEffect);
    const timer = window.setTimeout(() => {
      setEffectOverlay((prev) => (prev && prev.seq === lastEffect.seq ? null : prev));
    }, 340);
    return () => window.clearTimeout(timer);
  }, [lastEffect?.seq]);

  const vRows = isPortrait ? cols : rows;
  const vCols = isPortrait ? rows : cols;

  const toLogical = (vr: number, vc: number): [number, number] =>
    isPortrait ? [vc, vr] : [vr, vc];

  const toVisual = (r: number, c: number): [number, number] =>
    isPortrait ? [c, r] : [r, c];

  const displayPath =
    activePath || (effectOverlay && effectOverlay.type === 'match' ? effectOverlay.path || null : null);
  const bombCells =
    effectOverlay && effectOverlay.type === 'bomb' && effectOverlay.tiles ? effectOverlay.tiles : [];

  // grid gap 设为 0（间距由槽位内边距承载，消灭缝隙死区），故每格槽位宽高严格等于 gridW/vCols 与 gridH/vRows
  const getPixelPoint = (r: number, c: number): [number, number] => {
    const [vr, vc] = toVisual(r, c);
    if (!metrics) {
      return [vc * 40 + 20, vr * 40 + 20];
    }
    const { stageW, stageH, padLeft, padTop, padRight, padBottom, gridW, gridH } = metrics;
    const slotW = gridW / vCols;
    const slotH = gridH / vRows;

    let x: number;
    if (vc <= 0) {
      x = Math.max(5, padLeft * 0.5);
    } else if (vc >= vCols + 1) {
      x = stageW - Math.max(5, padRight * 0.5);
    } else {
      x = padLeft + (vc - 0.5) * slotW;
    }

    let y: number;
    if (vr <= 0) {
      y = Math.max(5, padTop * 0.5);
    } else if (vr >= vRows + 1) {
      y = stageH - Math.max(5, padBottom * 0.5);
    } else {
      y = padTop + (vr - 0.5) * slotH;
    }

    return [x, y];
  };

  return (
    <div
      ref={stageRef}
      className={`llk-board-stage ${isPortrait ? 'is-portrait' : 'is-landscape'} ${
        shuffling ? 'is-shuffling' : ''
      }`}
    >
      <div
        ref={gridRef}
        className="llk-board-grid"
        style={{
          gridTemplateColumns: `repeat(${vCols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${vRows}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: vRows }).map((_, vrIdx) =>
          Array.from({ length: vCols }).map((__, vcIdx) => {
            const vr = vrIdx + 1;
            const vc = vcIdx + 1;
            const [r, c] = toLogical(vr, vc);
            const tileType = grid[r] ? grid[r][c] : 0;
            const isSelected =
              selectedCell !== null && selectedCell[0] === r && selectedCell[1] === c;
            const isMismatch =
              mismatchPair !== null &&
              mismatchPair.some(([mr, mc]) => mr === r && mc === c);
            const isBombed = bombCells.some(([br, bc]) => br === r && bc === c);

            if (tileType === 0) {
              return (
                <div key={`${r}-${c}`} className="llk-slot-empty">
                  <div className="llk-cell-empty">
                    {isBombed && <div className="llk-bomb-burst" />}
                  </div>
                </div>
              );
            }

            const theme = TILE_THEMES[tileType] || TILE_THEMES[1];
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                disabled={!interactive}
                onPointerDown={(e) => {
                  if (!interactive) return;
                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                  e.preventDefault();
                  onTileClick(r, c);
                }}
                onKeyDown={(e) => {
                  if (!interactive) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onTileClick(r, c);
                  }
                }}
                aria-label={`${theme.label} (${r},${c})`}
                className={[
                  'llk-tile-slot',
                  interactive ? 'is-interactive' : 'is-readonly',
                  isSelected ? 'is-selected' : '',
                  isMismatch ? 'is-mismatch' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <span
                  className="llk-tile-face"
                  style={{
                    background: theme.bg,
                    borderColor: isSelected ? '#2563EB' : theme.border,
                    boxShadow: isSelected
                      ? '0 0 0 3px rgba(37, 99, 235, 0.42), 0 4px 0 #1D4ED8'
                      : `0 3px 0 ${theme.shadow}, inset 0 1.5px 0 rgba(255,255,255,0.88)`,
                  }}
                >
                  <TileIcon type={tileType} />
                </span>
              </button>
            );
          })
        )}
      </div>

      {displayPath && displayPath.length >= 2 && metrics && (
        <svg
          className="llk-path-overlay"
          viewBox={`0 0 ${metrics.stageW} ${metrics.stageH}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polyline
            points={displayPath
              .map(([r, c]) => {
                const [px, py] = getPixelPoint(r, c);
                return `${px.toFixed(1)},${py.toFixed(1)}`;
              })
              .join(' ')}
            fill="none"
            stroke="rgba(56, 189, 248, 0.45)"
            strokeWidth={isPortrait ? '9' : '12'}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={displayPath
              .map(([r, c]) => {
                const [px, py] = getPixelPoint(r, c);
                return `${px.toFixed(1)},${py.toFixed(1)}`;
              })
              .join(' ')}
            fill="none"
            stroke="#FACC15"
            strokeWidth={isPortrait ? '4.5' : '6'}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {displayPath.map(([r, c], idx) => {
            const [px, py] = getPixelPoint(r, c);
            const isEnd = idx === 0 || idx === displayPath.length - 1;
            return (
              <circle
                key={idx}
                cx={px}
                cy={py}
                r={isEnd ? (isPortrait ? 6.5 : 8.5) : isPortrait ? 4 : 5.5}
                fill="#FEF08A"
                stroke="#EA580C"
                strokeWidth="2"
              />
            );
          })}
        </svg>
      )}
    </div>
  );
};

export const GameBoard = React.memo(GameBoardInner);
