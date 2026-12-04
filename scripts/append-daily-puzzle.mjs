import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const GRID_SIZE = 5;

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

function isTrivialGreedy(puzzle, par) {
  let row = puzzle.start.row;
  let col = puzzle.start.col;
  let type = puzzle.start.type;
  let remaining = [...puzzle.targets];
  let steps = 0;

  while (remaining.length > 0 && steps <= par) {
    const legal = getLegalMoves({ row, col }, type, remaining, puzzle.walls);
    const captureMoves = legal.filter((m) => remaining.some((t) => t.row === m.row && t.col === m.col));
    if (captureMoves.length !== 1) return false;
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

function boardSignature(p) {
  const s = `${p.start.row},${p.start.col}:${p.start.type}`;
  const t = p.targets
    .map((x) => `${x.row},${x.col}:${x.type}`)
    .sort()
    .join('|');
  const w = p.walls
    .map((x) => `${x.row},${x.col}`)
    .sort()
    .join('|');
  return `${s}#${t}#${w}`;
}

function generateUniquePuzzle(id, difficulty, existingSignatures, seedBase) {
  const rng = mulberry32(id * 2654435761 + seedBase);
  const targetCount = difficulty === 'Gentle' ? 4 : difficulty === 'Clever' ? 5 : 6;
  const wallCount = difficulty === 'Gentle' ? (rng() < 0.5 ? 1 : 2) : difficulty === 'Clever' ? 2 : 3;
  const minPar = targetCount;
  const maxPar = difficulty === 'Gentle' ? targetCount : targetCount + 2;

  for (let attempt = 0; attempt < 800; attempt++) {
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
      const pool = i === targetCount - 1 && rng() < 0.35 ? ['Q', 'N', 'R', 'B'] : ['K', 'N', 'R', 'B'];
      targets.push({ id: i + 1, ...pos, type: pick(rng, pool) });
    }

    const walls = [];
    for (let i = 0; i < wallCount; i++) {
      walls.push(takeFree());
    }

    if (new Set(targets.map((t) => t.type)).size < 2) continue;

    const candidate = { id, difficulty, start, targets, walls };
    if (existingSignatures.has(boardSignature(candidate))) continue;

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

const __dirname = dirname(fileURLToPath(import.meta.url));
const puzzlesPath = resolve(__dirname, '../src/game/puzzles.ts');
const source = readFileSync(puzzlesPath, 'utf8');

const dailyMatch = source.match(/export const DAILY_PUZZLES: PuzzleDef\[] = (\[[\s\S]*?\]);/);
const practiceMatch = source.match(/export const PRACTICE_PUZZLES: PuzzleDef\[] = (\[[\s\S]*?\]);/);
if (!dailyMatch || !practiceMatch) {
  throw new Error('Could not parse DAILY_PUZZLES or PRACTICE_PUZZLES from src/game/puzzles.ts');
}

const daily = JSON.parse(dailyMatch[1]);
const practice = JSON.parse(practiceMatch[1]);

const existingSigs = new Set(daily.map(boardSignature));
const targetDate =
  process.env.PUZZLE_DATE ||
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const alreadyForDate = daily.find((p) => p.date === targetDate);
if (alreadyForDate) {
  console.log(`Daily puzzle for ${targetDate} already exists (#${alreadyForDate.id}). Skipping append.`);
  process.exit(0);
}

const nextId = daily.length > 0 ? Math.max(...daily.map((p) => p.id)) + 1 : 1;
const diffs = ['Gentle', 'Clever', 'Gentle', 'Clever', 'Tricky', 'Clever', 'Tricky'];
const nextDiff = diffs[(nextId - 1) % diffs.length];

const timeSeed = Math.floor(Date.now() / 1000) % 1000000;
let fresh = null;
for (let offset = 1; offset <= 30 && !fresh; offset++) {
  fresh = generateUniquePuzzle(nextId, nextDiff, existingSigs, timeSeed + offset * 4999);
}
if (!fresh) {
  throw new Error(`Failed to generate unique daily puzzle #${nextId}`);
}

daily.push({ ...fresh, date: targetDate });

const updated = `// Auto-generated by scripts/generate-puzzles.mjs and appended daily by scripts/append-daily-puzzle.mjs.
import type { PuzzleDef } from './types';

export const DAILY_PUZZLES: PuzzleDef[] = ${JSON.stringify(daily)};

export const PRACTICE_PUZZLES: PuzzleDef[] = ${JSON.stringify(practice)};
`;

writeFileSync(puzzlesPath, updated, 'utf8');
console.log(`Appended Daily Puzzle #${fresh.id} (${fresh.difficulty}, Par ${fresh.par}). Total daily puzzles: ${daily.length}`);
