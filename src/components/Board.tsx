import { useCallback, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { coordKey, GRID_SIZE, PIECE_META } from '../game/engine';
import type { Coord, PieceType, TargetPiece } from '../game/types';
import { PieceGlyph, StoneWallGlyph } from './PieceGlyph';

interface BoardProps {
  playerPos: Coord;
  playerType: PieceType;
  targets: readonly TargetPiece[];
  walls: readonly Coord[];
  legalMoves: readonly Coord[];
  hintSquare: Coord | null;
  solved: boolean;
  onMove: (to: Coord) => void;
}

export function Board({
  playerPos,
  playerType,
  targets,
  walls,
  legalMoves,
  hintSquare,
  solved,
  onMove,
}: BoardProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [focusedCell, setFocusedCell] = useState<Coord>(playerPos);

  const wallSet = new Set(walls.map((w) => coordKey(w.row, w.col)));
  const legalSet = new Set(legalMoves.map((m) => coordKey(m.row, m.col)));
  const targetByKey = new Map(targets.map((t) => [coordKey(t.row, t.col), t]));

  const findSpatialCandidate = useCallback(
    (currentEl: HTMLElement, key: string): HTMLElement | null => {
      const container = gridRef.current;
      if (!container) return null;

      const candidates = Array.from(
        container.querySelectorAll<HTMLElement>('[role="gridcell"]'),
      ).filter((el) => {
        if (el === currentEl) return false;
        if (typeof el.checkVisibility === 'function') {
          return el.checkVisibility();
        }
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });

      const cur = currentEl.getBoundingClientRect();
      const curCenterX = cur.left + cur.width / 2;
      const curCenterY = cur.top + cur.height / 2;
      const tolerance = 2;

      const directional = candidates
        .map((el) => ({ el, rect: el.getBoundingClientRect() }))
        .filter(({ rect }) => {
          if (key === 'ArrowRight') return rect.left >= cur.right - tolerance;
          if (key === 'ArrowLeft') return rect.right <= cur.left + tolerance;
          if (key === 'ArrowDown') return rect.top >= cur.bottom - tolerance;
          if (key === 'ArrowUp') return rect.bottom <= cur.top + tolerance;
          return false;
        });

      if (directional.length === 0) return null;

      const scored = directional.map(({ el, rect }) => {
        const candCenterX = rect.left + rect.width / 2;
        const candCenterY = rect.top + rect.height / 2;
        const isHorizontal = key === 'ArrowLeft' || key === 'ArrowRight';

        const gap = isHorizontal
          ? key === 'ArrowRight'
            ? rect.left - cur.right
            : cur.left - rect.right
          : key === 'ArrowDown'
            ? rect.top - cur.bottom
            : cur.top - rect.bottom;

        const overlaps = isHorizontal
          ? Math.min(cur.bottom, rect.bottom) - Math.max(cur.top, rect.top) > 0
          : Math.min(cur.right, rect.right) - Math.max(cur.left, rect.left) > 0;

        const perpOffset = isHorizontal
          ? Math.abs(candCenterY - curCenterY)
          : Math.abs(candCenterX - curCenterX);

        return { el, overlaps, gap: Math.max(0, gap), perpOffset };
      });

      const aligned = scored.filter((s) => s.overlaps);
      if (aligned.length > 0) {
        aligned.sort((a, b) => a.gap - b.gap || a.perpOffset - b.perpOffset);
        return aligned[0].el;
      }

      scored.sort(
        (a, b) => a.gap + 2 * a.perpOffset - (b.gap + 2 * b.perpOffset),
      );
      return scored[0].el;
    },
    [],
  );

  const handleGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.defaultPrevented
    ) {
      return;
    }

    if (
      event.key !== 'ArrowUp' &&
      event.key !== 'ArrowDown' &&
      event.key !== 'ArrowLeft' &&
      event.key !== 'ArrowRight'
    ) {
      return;
    }

    const active = event.target as HTMLElement | null;
    if (!active || active.getAttribute('role') !== 'gridcell') return;

    const nextEl = findSpatialCandidate(active, event.key);
    if (!nextEl) {
      // Preserve native viewport scroll when pressing past grid boundary
      return;
    }

    event.preventDefault();
    const r = Number(nextEl.dataset.row);
    const c = Number(nextEl.dataset.col);
    setFocusedCell({ row: r, col: c });
    nextEl.focus();
    nextEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  return (
    <div
      ref={gridRef}
      role="grid"
      aria-label="ShiftGrid 5 by 5 puzzle board"
      className="board-grid"
      onKeyDown={handleGridKeyDown}
    >
      {Array.from({ length: GRID_SIZE }, (_, row) => (
        <div key={row} role="row" className="board-row">
          {Array.from({ length: GRID_SIZE }, (_, col) => {
            const key = coordKey(row, col);
            const isPlayer = playerPos.row === row && playerPos.col === col;
            const target = targetByKey.get(key);
            const isWall = wallSet.has(key);
            const isLegal = !solved && legalSet.has(key);
            const isCapture = isLegal && Boolean(target);
            const isHint =
              !solved &&
              hintSquare !== null &&
              hintSquare.row === row &&
              hintSquare.col === col;
            const isAlt = (row + col) % 2 === 1;
            const isRoving = focusedCell.row === row && focusedCell.col === col;

            let label = `Row ${row + 1}, column ${col + 1}.`;
            if (isPlayer) {
              label += ` Your ${PIECE_META[playerType].name}. Active piece.`;
            } else if (target) {
              label += ` ${PIECE_META[target.type].name} target.`;
              if (isCapture) label += ' Legal capture move.';
            } else if (isWall) {
              label += ' Stone wall.';
            } else if (isLegal) {
              label += ' Empty square. Legal move.';
            } else {
              label += ' Empty square.';
            }
            if (isHint) {
              label += ' Suggested hint move.';
            }

            const classes = [
              'tile',
              isAlt ? 'tile-alt' : 'tile-light',
              isPlayer ? 'tile-player' : '',
              isWall ? 'tile-wall' : '',
              isLegal && !target ? 'tile-legal-empty' : '',
              isCapture ? 'tile-legal-capture' : '',
              isHint ? 'tile-hint' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <button
                key={key}
                type="button"
                role="gridcell"
                data-row={row}
                data-col={col}
                tabIndex={isRoving ? 0 : -1}
                aria-label={label}
                aria-disabled={!isLegal && !isPlayer ? true : undefined}
                className={classes}
                onFocus={() => setFocusedCell({ row, col })}
                onClick={() => {
                  if (isLegal) {
                    setFocusedCell({ row, col });
                    onMove({ row, col });
                  }
                }}
              >
                {isPlayer && <PieceGlyph type={playerType} variant="player" />}
                {!isPlayer && target && <PieceGlyph type={target.type} variant="target" />}
                {isWall && <StoneWallGlyph />}
                {isLegal && !target && <span className="move-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
