import type { Coord, MoveRecord, PieceType, PuzzleDef, TargetPiece } from './types';

export const GRID_SIZE = 5;

export const PIECE_META: Record<
  PieceType,
  { name: string; rule: string; symbol: string }
> = {
  K: {
    name: 'King',
    rule: 'Steps 1 square in any direction',
    symbol: '♔',
  },
  N: {
    name: 'Knight',
    rule: 'Leaps in an L-shape, jumping over walls and pieces',
    symbol: '♘',
  },
  R: {
    name: 'Rook',
    rule: 'Slides straight up, down, left, or right until blocked',
    symbol: '♖',
  },
  B: {
    name: 'Bishop',
    rule: 'Slides diagonally until blocked',
    symbol: '♗',
  },
  Q: {
    name: 'Queen',
    rule: 'Slides straight or diagonally until blocked',
    symbol: '♕',
  },
};

export function coordKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function isInsideBoard(row: number, col: number): boolean {
  return row >= 0 && row < GRID_SIZE && col >= 0 && col < GRID_SIZE;
}

export function getLegalMoves(
  from: Coord,
  pieceType: PieceType,
  targets: readonly TargetPiece[],
  walls: readonly Coord[],
): Coord[] {
  const wallSet = new Set(walls.map((w) => coordKey(w.row, w.col)));
  const targetSet = new Set(targets.map((t) => coordKey(t.row, t.col)));
  const moves: Coord[] = [];

  if (pieceType === 'K') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const r = from.row + dr;
        const c = from.col + dc;
        if (isInsideBoard(r, c) && !wallSet.has(coordKey(r, c))) {
          moves.push({ row: r, col: c });
        }
      }
    }
    return moves;
  }

  if (pieceType === 'N') {
    const jumps = [
      [-2, -1],
      [-2, 1],
      [-1, -2],
      [-1, 2],
      [1, -2],
      [1, 2],
      [2, -1],
      [2, 1],
    ];
    for (const [dr, dc] of jumps) {
      const r = from.row + dr;
      const c = from.col + dc;
      if (isInsideBoard(r, c) && !wallSet.has(coordKey(r, c))) {
        moves.push({ row: r, col: c });
      }
    }
    return moves;
  }

  const dirs: Array<[number, number]> = [];
  if (pieceType === 'R' || pieceType === 'Q') {
    dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
  }
  if (pieceType === 'B' || pieceType === 'Q') {
    dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  }

  for (const [dr, dc] of dirs) {
    let r = from.row + dr;
    let c = from.col + dc;
    while (isInsideBoard(r, c)) {
      const key = coordKey(r, c);
      if (wallSet.has(key)) break;
      moves.push({ row: r, col: c });
      // Sliding pieces stop on target pieces rather than passing through them
      if (targetSet.has(key)) break;
      r += dr;
      c += dc;
    }
  }

  return moves;
}

export interface SolverSolution {
  par: number;
  path: Array<{ row: number; col: number; pieceAfter: PieceType; captured: boolean }>;
}

/**
 * Finds the exact shortest solution (Par moves) via Breadth-First Search.
 * State space on a 5x5 board with <=7 targets is tiny (<= 25 * 5 * 128 = 16,000 states),
 * solving deterministically in <2ms.
 */
export function solvePuzzleBFS(puzzle: Omit<PuzzleDef, 'par' | 'hintFirstMove'>): SolverSolution | null {
  const targetByPos = new Map<number, number>();
  puzzle.targets.forEach((t, idx) => {
    targetByPos.set(t.row * GRID_SIZE + t.col, idx);
  });

  const fullMask = (1 << puzzle.targets.length) - 1;
  if (fullMask === 0) return { par: 0, path: [] };

  interface State {
    row: number;
    col: number;
    type: PieceType;
    mask: number;
    parent: number;
    captured: boolean;
  }

  const queue: State[] = [
    {
      row: puzzle.start.row,
      col: puzzle.start.col,
      type: puzzle.start.type,
      mask: fullMask,
      parent: -1,
      captured: false,
    },
  ];
  const visited = new Set<string>([
    `${puzzle.start.row},${puzzle.start.col},${puzzle.start.type},${fullMask}`,
  ]);

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head];
    const activeTargets: TargetPiece[] = [];
    for (let i = 0; i < puzzle.targets.length; i++) {
      if ((cur.mask & (1 << i)) !== 0) {
        activeTargets.push(puzzle.targets[i]);
      }
    }

    const legal = getLegalMoves({ row: cur.row, col: cur.col }, cur.type, activeTargets, puzzle.walls);
    for (const next of legal) {
      const tIdx = targetByPos.get(next.row * GRID_SIZE + next.col);
      const isCapture = tIdx !== undefined && (cur.mask & (1 << tIdx)) !== 0;
      const nextMask = isCapture ? cur.mask & ~(1 << tIdx) : cur.mask;
      const nextType = isCapture ? puzzle.targets[tIdx].type : cur.type;

      const nodeIndex = queue.length;
      const state: State = {
        row: next.row,
        col: next.col,
        type: nextType,
        mask: nextMask,
        parent: head,
        captured: isCapture,
      };

      if (nextMask === 0) {
        const path: SolverSolution['path'] = [];
        let trace: State | undefined = state;
        while (trace && trace.parent !== -1) {
          path.push({
            row: trace.row,
            col: trace.col,
            pieceAfter: trace.type,
            captured: trace.captured,
          });
          trace = queue[trace.parent];
        }
        path.reverse();
        return { par: path.length, path };
      }

      const key = `${next.row},${next.col},${nextType},${nextMask}`;
      if (!visited.has(key)) {
        visited.add(key);
        queue.push(state);
      }
      if (nodeIndex > 45000) return null;
    }
    head++;
  }

  return null;
}

export function formatShareSummary(
  label: string,
  moves: MoveRecord[],
  par: number,
  difficulty: string,
): string {
  const isPar = moves.length <= par;
  const badge = isPar ? ' ★' : '';
  const gridRow = moves.map((m) => (m.capturedTargetId !== null ? '🟩' : '⬜')).join('');
  const chainPieces = moves
    .filter((m) => m.capturedTargetId !== null)
    .map((m) => PIECE_META[m.pieceAfter].symbol);
  const startSymbol = moves.length > 0 ? PIECE_META[moves[0].pieceBefore].symbol : '';
  const chainLine = chainPieces.length > 0 ? `${startSymbol} → ${chainPieces.join(' → ')}` : '';
  return `ShiftGrid ${label} (${difficulty})\nSolved in ${moves.length}/${par} moves${badge}\n${gridRow}\n${chainLine}`.trim();
}
