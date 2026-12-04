import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const GRID_SIZE = 5;
const PIECE_TYPES = ['K', 'N', 'R', 'B', 'Q'];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function coordKey(row, col) {
  return `${row},${col}`;
}

function isInside(row, col) {
  return row >= 0 && row < GRID_SIZE && col >= 0 && col < GRID_SIZE;
}

function getLegalMoves(from, pieceType, activeTargets, walls) {
  const wallSet = new Set(walls.map((w) => coordKey(w.row, w.col)));
  const targetSet = new Set(activeTargets.map((t) => coordKey(t.row, t.col)));
  const moves = [];

  if (pieceType === 'K') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const r = from.row + dr;
        const c = from.col + dc;
        if (isInside(r, c) && !wallSet.has(coordKey(r, c))) moves.push({ row: r, col: c });
      }
    }
    return moves;
  }

  if (pieceType === 'N') {
    const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (const [dr, dc] of jumps) {
      const r = from.row + dr;
      const c = from.col + dc;
      if (isInside(r, c) && !wallSet.has(coordKey(r, c))) moves.push({ row: r, col: c });
    }
    return moves;
  }

  const dirs = [];
  if (pieceType === 'R' || pieceType === 'Q') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
  if (pieceType === 'B' || pieceType === 'Q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);

  for (const [dr, dc] of dirs) {
    let r = from.row + dr;
    let c = from.col + dc;
    while (isInside(r, c)) {
      const key = coordKey(r, c);
      if (wallSet.has(key)) break;
      moves.push({ row: r, col: c });
      if (targetSet.has(key)) break;
      r += dr;
      c += dc;
    }
  }
  return moves;
}

function solveBFS(puzzle) {
  const targetByPos = new Map();
  puzzle.targets.forEach((t, idx) => targetByPos.set(t.row * GRID_SIZE + t.col, idx));
  const fullMask = (1 << puzzle.targets.length) - 1;
  const queue = [{ row: puzzle.start.row, col: puzzle.start.col, type: puzzle.start.type, mask: fullMask, parent: -1 }];
  const visited = new Set([`${puzzle.start.row},${puzzle.start.col},${puzzle.start.type},${fullMask}`]);

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head];
    const active = [];
    for (let i = 0; i < puzzle.targets.length; i++) {
      if ((cur.mask & (1 << i)) !== 0) active.push(puzzle.targets[i]);
    }
    const legal = getLegalMoves({ row: cur.row, col: cur.col }, cur.type, active, puzzle.walls);
    for (const next of legal) {
      const tIdx = targetByPos.get(next.row * GRID_SIZE + next.col);
      const isCapture = tIdx !== undefined && (cur.mask & (1 << tIdx)) !== 0;
      const nextMask = isCapture ? cur.mask & ~(1 << tIdx) : cur.mask;
      const nextType = isCapture ? puzzle.targets[tIdx].type : cur.type;
      const state = { row: next.row, col: next.col, type: nextType, mask: nextMask, parent: head };

      if (nextMask === 0) {
        const path = [];
        let trace = state;
        while (trace && trace.parent !== -1) {
          path.push({ row: trace.row, col: trace.col });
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
      if (queue.length > 35000) return null;
    }
    head++;
  }
  return null;
}

/**
 * Checks whether a naive greedy capture-nearest-first player misses Par,
 * ensuring puzzles feel clever rather than automatic.
 */
function isTrivialGreedy(puzzle, par) {
  let row = puzzle.start.row;
  let col = puzzle.start.col;
  let type = puzzle.start.type;
  let remaining = [...puzzle.targets];
  let steps = 0;

  while (remaining.length > 0 && steps <= par) {
    const legal = getLegalMoves({ row, col }, type, remaining, puzzle.walls);
    const captureMoves = legal.filter((m) => remaining.some((t) => t.row === m.row && t.col === m.col));
    if (captureMoves.length !== 1) return false; // requires real choice
    const chosen = captureMoves[0];
    const hitIdx = remaining.findIndex((t) => t.row === chosen.row && t.col === chosen.col);
    type = remaining[hitIdx].type;
    remaining.splice(hitIdx, 1);
    row = chosen.row;
    col = chosen.col;
    steps++;
  }
  return remaining.length === 0 && steps === par;
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function generatePuzzle(id, difficulty, seedOffset) {
  const rng = mulberry32(id * 2654435761 + seedOffset);
  const targetCount = difficulty === 'Gentle' ? 4 : difficulty === 'Clever' ? 5 : 6;
  const wallCount = difficulty === 'Gentle' ? (rng() < 0.5 ? 1 : 2) : difficulty === 'Clever' ? 2 : 3;
  const minPar = targetCount;
  const maxPar = difficulty === 'Gentle' ? targetCount : targetCount + 2;

  for (let attempt = 0; attempt < 600; attempt++) {
    const used = new Set();
    const takeFree = () => {
      for (let k = 0; k < 50; k++) {
        const r = Math.floor(rng() * GRID_SIZE);
        const c = Math.floor(rng() * GRID_SIZE);
        const key = coordKey(r, c);
        if (!used.has(key)) {
          used.add(key);
          return { row: r, col: c };
        }
      }
      return null;
    };

    const startPos = takeFree();
    const startTypes = difficulty === 'Gentle' ? ['N', 'R', 'B'] : ['K', 'N', 'R', 'B'];
    const start = { ...startPos, type: pick(rng, startTypes) };

    const targets = [];
    for (let i = 0; i < targetCount; i++) {
      const pos = takeFree();
      // Keep Queens sparse so puzzles stay tactical
      const pool = i === targetCount - 1 && rng() < 0.35 ? ['Q', 'N', 'R', 'B'] : ['K', 'N', 'R', 'B'];
      targets.push({ id: i + 1, ...pos, type: pick(rng, pool) });
    }

    const walls = [];
    for (let i = 0; i < wallCount; i++) {
      walls.push(takeFree());
    }

    // Require at least 2 distinct piece types across targets so morphing matters
    const distinct = new Set(targets.map((t) => t.type));
    if (distinct.size < 2) continue;

    const candidate = { id, difficulty, start, targets, walls };
    const solved = solveBFS(candidate);
    if (!solved) continue;
    if (solved.par < minPar || solved.par > maxPar) continue;
    if (difficulty !== 'Gentle' && isTrivialGreedy(candidate, solved.par)) continue;

    return {
      ...candidate,
      par: solved.par,
      hintFirstMove: solved.path[0],
    };
  }
  return null;
}

const daily = [];
const diffs = ['Gentle', 'Clever', 'Gentle', 'Clever', 'Tricky', 'Clever', 'Tricky'];
for (let i = 1; i <= 120; i++) {
  const diff = diffs[(i - 1) % diffs.length];
  let p = null;
  for (let offset = 1; offset <= 20 && !p; offset++) {
    p = generatePuzzle(i, diff, offset * 997);
  }
  if (!p) throw new Error(`Failed to generate daily puzzle ${i}`);
  daily.push(p);
}

const practice = [];
const practiceDiffs = [
  'Gentle', 'Gentle', 'Gentle', 'Gentle',
  'Clever', 'Clever', 'Clever', 'Clever',
  'Tricky', 'Tricky', 'Tricky', 'Tricky',
];
for (let i = 0; i < practiceDiffs.length; i++) {
  let p = null;
  for (let offset = 1; offset <= 25 && !p; offset++) {
    p = generatePuzzle(1001 + i, practiceDiffs[i], 70000 + offset * 7919);
  }
  if (!p) throw new Error(`Failed to generate practice puzzle ${i + 1}`);
  practice.push(p);
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const outPath = resolve(__dirname, '../src/game/puzzles.ts');
mkdirSync(dirname(outPath), { recursive: true });

const content = `// Auto-generated by scripts/generate-puzzles.mjs — every puzzle is BFS-verified solvable with exact Par.
import type { PuzzleDef } from './types';

export const DAILY_PUZZLES: PuzzleDef[] = ${JSON.stringify(daily)};

export const PRACTICE_PUZZLES: PuzzleDef[] = ${JSON.stringify(practice)};
`;

writeFileSync(outPath, content, 'utf8');
console.log(`Generated ${daily.length} daily puzzles and ${practice.length} practice puzzles at ${outPath}`);
