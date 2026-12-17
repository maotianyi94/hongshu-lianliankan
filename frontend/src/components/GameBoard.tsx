import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TILE_THEMES, TileIcon } from './TileIcon';
import { LlkBoardBackdrop, getLlkMapTheme } from './LlkMapScene';
import { PlayerEffect } from '../types';

interface GameBoardProps {
  grid: number[][];
  rows: number;
  cols: number;
  mapId?: string;
  mapMask?: number[][];
  revealProgress?: number;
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
  mapId,
  mapMask,
  revealProgress = 0,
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

    // 绝对定位的连线 SVG 以边框内侧为原点，与网格使用同一坐标系。
    const borderX = stageEl.clientLeft;
    const borderY = stageEl.clientTop;
    setMetrics({
      stageW: sRect.width - 2 * borderX,
      stageH: sRect.height - 2 * borderY,
      padLeft: gRect.left - sRect.left - borderX,
      padTop: gRect.top - sRect.top - borderY,
      padRight: sRect.right - gRect.right - borderX,
      padBottom: sRect.bottom - gRect.bottom - borderY,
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

  const mapTheme = getLlkMapTheme(mapId);

  return (
    <div
      ref={stageRef}
      className={`llk-board-stage has-scenic-art ${isPortrait ? 'is-portrait' : 'is-landscape'} ${
        shuffling ? 'is-shuffling' : ''
      }`}
      style={
        {
          '--llk-frame-primary': mapTheme.borderPrimary,
          '--llk-frame-glow': mapTheme.glowColor,
        } as React.CSSProperties
      }
    >
      <LlkBoardBackdrop mapId={mapId} revealProgress={revealProgress} />

      <div
        ref={gridRef}
        className="llk-board-grid"
        style={{
          aspectRatio: `${vCols} / ${vRows}`,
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
              const inMask =
                mapMask && mapMask[r - 1] ? Boolean(mapMask[r - 1][c - 1]) : false;
              return (
                <div key={`${r}-${c}`} className="llk-slot-empty">
                  <div
                    className={`llk-cell-empty ${
                      inMask ? 'is-cleared-well' : 'is-waterway'
                    }`}
                  >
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
                    borderColor: isSelected ? '#38BDF8' : theme.border,
                    boxShadow: isSelected
                      ? '0 0 0 3px rgba(56, 189, 248, 0.58), 0 0 16px rgba(250, 204, 21, 0.55), 0 4px 0 #1D4ED8'
                      : isPortrait
                      ? `0 2px 0 ${theme.shadow}, 0 4px 8px rgba(2, 6, 23, 0.44)`
                      : `0 3.5px 0 ${theme.shadow}, 0 7px 13px rgba(2, 6, 23, 0.48)`,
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
            stroke="rgba(56, 189, 248, 0.55)"
            strokeWidth={isPortrait ? '11' : '15'}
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
            strokeWidth={isPortrait ? '5.5' : '7.5'}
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
            stroke="#FEF9C3"
            strokeWidth={isPortrait ? '2.2' : '3'}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {displayPath.map(([r, c], idx) => {
            const [px, py] = getPixelPoint(r, c);
            const isEnd = idx === 0 || idx === displayPath.length - 1;
            const rad = isEnd ? (isPortrait ? 7.5 : 9.5) : isPortrait ? 4.5 : 6;
            return (
              <g key={idx}>
                <circle
                  cx={px}
                  cy={py}
                  r={rad * 1.45}
                  fill="rgba(250, 204, 21, 0.34)"
                />
                <circle
                  cx={px}
                  cy={py}
                  r={rad}
                  fill="#FEF9C3"
                  stroke="#EA580C"
                  strokeWidth="2"
                />
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
};

export const GameBoard = React.memo(GameBoardInner);
