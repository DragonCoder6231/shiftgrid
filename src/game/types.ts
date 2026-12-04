export type PieceType = 'K' | 'N' | 'R' | 'B' | 'Q';

export type Difficulty = 'Gentle' | 'Clever' | 'Tricky';

export interface Coord {
  row: number;
  col: number;
}

export interface TargetPiece extends Coord {
  id: number;
  type: PieceType;
}

export interface PuzzleDef {
  id: number;
  date?: string;
  difficulty: Difficulty;
  par: number;
  start: {
    row: number;
    col: number;
    type: PieceType;
  };
  targets: TargetPiece[];
  walls: Coord[];
  hintFirstMove: Coord;
}

export interface MoveRecord {
  from: Coord;
  to: Coord;
  pieceBefore: PieceType;
  pieceAfter: PieceType;
  capturedTargetId: number | null;
}

export interface DailyStats {
  played: number;
  parWins: number;
  currentStreak: number;
  bestStreak: number;
  lastPlayedDate: string | null;
  completedDays: Record<string, { moves: number; par: number }>;
  completedPracticeIds: number[];
}
