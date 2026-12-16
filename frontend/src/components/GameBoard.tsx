import React, { useEffect, useState } from 'react';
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

export const GameBoard: React.FC<GameBoardProps> = ({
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

  useEffect(() => {
    if (!lastEffect) return;
    if (Date.now() - lastEffect.ts > 2500) return;

    if (lastEffect.type === 'shuffle' || lastEffect.type === 'auto_shuffle') {
      setShuffling(true);
      const t = window.setTimeout(() => setShuffling(false), 450);
      return () => window.clearTimeout(t);
    }

    setEffectOverlay(lastEffect);
    const timer = window.setTimeout(() => {
      setEffectOverlay((prev) => (prev && prev.seq === lastEffect.seq ? null : prev));
    }, 360);
    return () => window.clearTimeout(timer);
  }, [lastEffect?.seq]);

  const totalR = rows + 2; // 10 (0..9)
  const totalC = cols + 2; // 14 (0..13)

  // 合并本地瞬时连线与远端推送连线（供观战与自己动画共用）
  const displayPath =
    activePath || (effectOverlay && effectOverlay.type === 'match' ? effectOverlay.path || null : null);
  const bombCells =
    effectOverlay && effectOverlay.type === 'bomb' && effectOverlay.tiles ? effectOverlay.tiles : [];

  const toSvgCoord = (r: number, c: number) => {
    // 映射到 1400 x 1000 逻辑画布（每格 100 x 100）
    const x = c * 100 + 50;
    const y = r * 100 + 50;
    return `${x},${y}`;
  };

  return (
    <div className={`llk-board-stage ${shuffling ? 'is-shuffling' : ''}`}>
      <div
        className="llk-board-grid"
        style={{
          gridTemplateColumns: `repeat(${totalC}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${totalR}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: totalR }).map((_, r) =>
          Array.from({ length: totalC }).map((__, c) => {
            const isBorder = r === 0 || r === rows + 1 || c === 0 || c === cols + 1;
            const tileType = !isBorder && grid[r] ? grid[r][c] : 0;
            const isSelected =
              selectedCell !== null && selectedCell[0] === r && selectedCell[1] === c;
            const isMismatch =
              mismatchPair !== null &&
              mismatchPair.some(([mr, mc]) => mr === r && mc === c);
            const isBombed = bombCells.some(([br, bc]) => br === r && bc === c);

            if (isBorder || tileType === 0) {
              return (
                <div key={`${r}-${c}`} className={`llk-cell-empty ${isBorder ? 'is-border' : ''}`}>
                  {isBombed && <div className="llk-bomb-burst" />}
                </div>
              );
            }

            const theme = TILE_THEMES[tileType] || TILE_THEMES[1];
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                disabled={!interactive}
                onClick={() => interactive && onTileClick(r, c)}
                aria-label={`${theme.label} (${r},${c})`}
                className={[
                  'llk-tile',
                  interactive ? 'is-interactive' : 'is-readonly',
                  isSelected ? 'is-selected' : '',
                  isMismatch ? 'is-mismatch' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={{
                  background: theme.bg,
                  borderColor: isSelected ? '#2563EB' : theme.border,
                  boxShadow: isSelected
                    ? '0 0 0 3px rgba(37, 99, 235, 0.35), 0 5px 0 #1D4ED8'
                    : `0 4px 0 ${theme.shadow}, inset 0 2px 0 rgba(255,255,255,0.85)`,
                }}
              >
                <TileIcon type={tileType} />
              </button>
            );
          })
        )}
      </div>

      {/* 闪电折线 SVG 叠层（完美支持边界外 0..rows+1 / 0..cols+1 绕行连线） */}
      {displayPath && displayPath.length >= 2 && (
        <svg
          className="llk-path-overlay"
          viewBox={`0 0 ${totalC * 100} ${totalR * 100}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polyline
            points={displayPath.map(([r, c]) => toSvgCoord(r, c)).join(' ')}
            fill="none"
            stroke="rgba(56, 189, 248, 0.45)"
            strokeWidth="22"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={displayPath.map(([r, c]) => toSvgCoord(r, c)).join(' ')}
            fill="none"
            stroke="#FACC15"
            strokeWidth="10"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {displayPath.map(([r, c], idx) => (
            <circle
              key={idx}
              cx={c * 100 + 50}
              cy={r * 100 + 50}
              r={idx === 0 || idx === displayPath.length - 1 ? 18 : 10}
              fill="#FEF08A"
              stroke="#EA580C"
              strokeWidth="4"
            />
          ))}
        </svg>
      )}
    </div>
  );
};
