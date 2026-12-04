import { describe, expect, it } from 'vitest';
import {
  coordKey,
  formatShareSummary,
  getLegalMoves,
  GRID_SIZE,
  isInsideBoard,
  solvePuzzleBFS,
} from './engine';
import { DAILY_PUZZLES, PRACTICE_PUZZLES } from './puzzles';

describe('ShiftGrid engine & verified puzzle bank', () => {
  it('enforces wall blocking for Rook and leaping for Knight', () => {
    const walls = [{ row: 2, col: 1 }];
    const targets = [{ id: 1, row: 2, col: 3, type: 'N' as const }];

    // Rook at (2,0) is blocked by wall at (2,1) and cannot reach (2,2) or target at (2,3)
    const rookMoves = getLegalMoves({ row: 2, col: 0 }, 'R', targets, walls);
    expect(rookMoves.some((m) => m.row === 2 && m.col === 3)).toBe(false);
    expect(rookMoves.some((m) => m.row === 2 && m.col === 1)).toBe(false);

    // Knight at (2,0) leaps over wall at (2,1) to (1,2) and (3,2)
    const knightMoves = getLegalMoves({ row: 2, col: 0 }, 'N', targets, walls);
    expect(knightMoves.some((m) => m.row === 1 && m.col === 2)).toBe(true);
    expect(knightMoves.some((m) => m.row === 3 && m.col === 2)).toBe(true);
  });

  it('prevents sliding pieces from passing through uncaptured targets', () => {
    const targets = [
      { id: 1, row: 0, col: 2, type: 'K' as const },
      { id: 2, row: 0, col: 4, type: 'B' as const },
    ];
    const rookMoves = getLegalMoves({ row: 0, col: 0 }, 'R', targets, []);
    expect(rookMoves.some((m) => m.row === 0 && m.col === 2)).toBe(true);
    expect(rookMoves.some((m) => m.row === 0 && m.col === 3)).toBe(false);
    expect(rookMoves.some((m) => m.row === 0 && m.col === 4)).toBe(false);
  });

  it('verifies every daily and practice puzzle is solvable in exact Par moves', () => {
    const all = [...DAILY_PUZZLES, ...PRACTICE_PUZZLES];
    expect(DAILY_PUZZLES.length).toBeGreaterThanOrEqual(120);
    expect(PRACTICE_PUZZLES).toHaveLength(12);

    for (const puzzle of all) {
      const seen = new Set<string>();
      expect(isInsideBoard(puzzle.start.row, puzzle.start.col)).toBe(true);
      seen.add(coordKey(puzzle.start.row, puzzle.start.col));

      for (const t of puzzle.targets) {
        expect(isInsideBoard(t.row, t.col)).toBe(true);
        const k = coordKey(t.row, t.col);
        expect(seen.has(k)).toBe(false);
        seen.add(k);
      }
      for (const w of puzzle.walls) {
        expect(isInsideBoard(w.row, w.col)).toBe(true);
        const k = coordKey(w.row, w.col);
        expect(seen.has(k)).toBe(false);
        seen.add(k);
      }

      const solved = solvePuzzleBFS(puzzle);
      expect(solved).not.toBeNull();
      expect(solved!.par).toBe(puzzle.par);

      const startMoves = getLegalMoves(
        puzzle.start,
        puzzle.start.type,
        puzzle.targets,
        puzzle.walls,
      );
      expect(
        startMoves.some(
          (m) => m.row === puzzle.hintFirstMove.row && m.col === puzzle.hintFirstMove.col,
        ),
      ).toBe(true);
      expect(puzzle.hintFirstMove.row).toBeLessThan(GRID_SIZE);
    }
  });

  it('formats crisp share summaries with Par badge', () => {
    const text = formatShareSummary(
      'Daily #1',
      [
        {
          from: { row: 0, col: 0 },
          to: { row: 1, col: 2 },
          pieceBefore: 'N',
          pieceAfter: 'R',
          capturedTargetId: 1,
        },
        {
          from: { row: 1, col: 2 },
          to: { row: 4, col: 2 },
          pieceBefore: 'R',
          pieceAfter: 'B',
          capturedTargetId: 2,
        },
      ],
      2,
      'Gentle',
    );
    expect(text).toContain('Solved in 2/2 moves ★');
    expect(text).toContain('🟩🟩');
    expect(text).toContain('♘ → ♖ → ♗');
  });
});
