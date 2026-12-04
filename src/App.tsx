import { useEffect, useMemo, useState } from 'react';
import { Board } from './components/Board';
import { HelpModal, StatsModal, WinModal } from './components/GameModals';
import { PieceGlyph } from './components/PieceGlyph';
import {
  ensureTemporalSupport,
  formatReadableDate,
  getDailyPuzzleForDate,
  getTodayLocalISO,
} from './game/date';
import { getLegalMoves, PIECE_META } from './game/engine';
import { PRACTICE_PUZZLES } from './game/puzzles';
import {
  loadStats,
  recordDailyCompletion,
  recordPracticeCompletion,
} from './game/storage';
import type { Coord, DailyStats, MoveRecord, PieceType, PuzzleDef, TargetPiece } from './game/types';

type Mode = 'daily' | 'practice';

interface BoardState {
  playerPos: Coord;
  playerType: PieceType;
  targets: TargetPiece[];
  history: MoveRecord[];
}

function initialBoardState(puzzle: PuzzleDef): BoardState {
  return {
    playerPos: { row: puzzle.start.row, col: puzzle.start.col },
    playerType: puzzle.start.type,
    targets: puzzle.targets.map((t) => ({ ...t })),
    history: [],
  };
}

export default function App() {
  const [todayISO, setTodayISO] = useState<string>(() => getTodayLocalISO());
  const [mode, setMode] = useState<Mode>('daily');
  const [practiceIdx, setPracticeIdx] = useState<number>(0);

  useEffect(() => {
    void ensureTemporalSupport().then(() => {
      setTodayISO(getTodayLocalISO());
    });
  }, []);

  const dailyInfo = useMemo(() => getDailyPuzzleForDate(todayISO), [todayISO]);
  const activePuzzle = mode === 'daily' ? dailyInfo.puzzle : PRACTICE_PUZZLES[practiceIdx];
  const puzzleLabel =
    mode === 'daily' ? `Daily #${dailyInfo.dayNumber}` : `Practice #${practiceIdx + 1}`;

  const [boardState, setBoardState] = useState<BoardState>(() =>
    initialBoardState(activePuzzle),
  );
  const [stats, setStats] = useState<DailyStats>(() => loadStats());
  const [hintSquare, setHintSquare] = useState<Coord | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [winOpen, setWinOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  // Reset board cleanly whenever switching puzzles
  useEffect(() => {
    setBoardState(initialBoardState(activePuzzle));
    setHintSquare(null);
    setWinOpen(false);
  }, [activePuzzle]);

  const solved = boardState.targets.length === 0;
  const legalMoves = useMemo(
    () =>
      getLegalMoves(
        boardState.playerPos,
        boardState.playerType,
        boardState.targets,
        activePuzzle.walls,
      ),
    [boardState.playerPos, boardState.playerType, boardState.targets, activePuzzle.walls],
  );

  const handleMove = (to: Coord) => {
    if (solved) return;
    const hitIdx = boardState.targets.findIndex(
      (t) => t.row === to.row && t.col === to.col,
    );
    const captured = hitIdx >= 0 ? boardState.targets[hitIdx] : null;
    const nextTargets =
      captured !== null
        ? boardState.targets.filter((_, i) => i !== hitIdx)
        : boardState.targets;
    const nextType = captured ? captured.type : boardState.playerType;

    const record: MoveRecord = {
      from: boardState.playerPos,
      to,
      pieceBefore: boardState.playerType,
      pieceAfter: nextType,
      capturedTargetId: captured ? captured.id : null,
    };

    const nextHistory = [...boardState.history, record];
    setBoardState({
      playerPos: to,
      playerType: nextType,
      targets: nextTargets,
      history: nextHistory,
    });
    setHintSquare(null);

    if (nextTargets.length === 0) {
      setAnnouncement(
        `Board cleared in ${nextHistory.length} moves. Par is ${activePuzzle.par}.`,
      );
      if (mode === 'daily') {
        setStats((prev) =>
          recordDailyCompletion(prev, todayISO, nextHistory.length, activePuzzle.par),
        );
      } else {
        setStats((prev) => recordPracticeCompletion(prev, activePuzzle.id));
      }
      setWinOpen(true);
    } else if (captured) {
      setAnnouncement(
        `Captured ${PIECE_META[captured.type].name}. You now move as a ${PIECE_META[nextType].name}. ${nextTargets.length} remaining.`,
      );
    } else {
      setAnnouncement(
        `Moved ${PIECE_META[nextType].name} to row ${to.row + 1} column ${to.col + 1}.`,
      );
    }
  };

  const handleUndo = () => {
    if (boardState.history.length === 0) return;
    const last = boardState.history[boardState.history.length - 1];
    let restoredTargets = boardState.targets;
    if (last.capturedTargetId !== null) {
      const originalTarget = activePuzzle.targets.find(
        (t) => t.id === last.capturedTargetId,
      );
      if (originalTarget) {
        restoredTargets = [...boardState.targets, originalTarget];
      }
    }
    setBoardState({
      playerPos: last.from,
      playerType: last.pieceBefore,
      targets: restoredTargets,
      history: boardState.history.slice(0, -1),
    });
    setHintSquare(null);
    setWinOpen(false);
    setAnnouncement(`Undid move. Back as ${PIECE_META[last.pieceBefore].name}.`);
  };

  const handleReset = () => {
    setBoardState(initialBoardState(activePuzzle));
    setHintSquare(null);
    setWinOpen(false);
    setAnnouncement('Board reset to starting position.');
  };

  const handleHint = () => {
    if (solved) return;
    if (boardState.history.length === 0) {
      setHintSquare(activePuzzle.hintFirstMove);
      setAnnouncement(
        `Hint highlighted: row ${activePuzzle.hintFirstMove.row + 1}, column ${activePuzzle.hintFirstMove.col + 1}.`,
      );
      return;
    }
    // Highlight the first available capture move if one exists, otherwise reset advice
    const captureMove = legalMoves.find((m) =>
      boardState.targets.some((t) => t.row === m.row && t.col === m.col),
    );
    if (captureMove) {
      setHintSquare(captureMove);
      setAnnouncement(
        `Capture move highlighted at row ${captureMove.row + 1}, column ${captureMove.col + 1}.`,
      );
    } else {
      setAnnouncement('No direct capture from here. Try repositioning or Reset for the Par start.');
    }
  };

  const piecesLegend: PieceType[] = ['N', 'R', 'B', 'K', 'Q'];

  return (
    <>
      <a href="#main-board" className="skip-link visually-hidden">
        Skip to puzzle board
      </a>

      <header className="site-header">
        <div className="header-inner">
          <span className="brand-wordmark">ShiftGrid</span>

          <nav className="header-nav" aria-label="Game navigation">
            <div className="mode-switch" role="radiogroup" aria-label="Puzzle mode">
              <label className="mode-option">
                <input
                  type="radio"
                  name="puzzle-mode"
                  value="daily"
                  checked={mode === 'daily'}
                  onChange={() => setMode('daily')}
                />
                <span>Daily</span>
              </label>
              <label className="mode-option">
                <input
                  type="radio"
                  name="puzzle-mode"
                  value="practice"
                  checked={mode === 'practice'}
                  onChange={() => setMode('practice')}
                />
                <span>Practice</span>
              </label>
            </div>

            <button
              type="button"
              className="nav-link-btn"
              onClick={() => setHelpOpen(true)}
            >
              Rules
            </button>
            <button
              type="button"
              className="nav-link-btn"
              onClick={() => setStatsOpen(true)}
            >
              Stats
            </button>
          </nav>
        </div>
      </header>

      <main id="main-board" tabIndex={-1} className="workspace">
        <div className="stage-layout">
          <div className="board-top">
            <div>
              <h1 className="puzzle-heading">{puzzleLabel}</h1>
              <p className="puzzle-meta">
                {mode === 'daily' ? `${formatReadableDate(todayISO)}, ` : ''}
                {activePuzzle.difficulty}
              </p>
            </div>

            <div className="move-readout">
              <p className="move-count">Moves {boardState.history.length}</p>
              <p className="par-sub">Par {activePuzzle.par}</p>
            </div>
          </div>

          {mode === 'practice' && (
            <div className="practice-bar">
              <label htmlFor="practice-picker" className="practice-label">
                Choose board
              </label>
              <select
                id="practice-picker"
                className="practice-select"
                value={practiceIdx}
                onChange={(e) => setPracticeIdx(Number(e.target.value))}
              >
                {PRACTICE_PUZZLES.map((p, idx) => {
                  const done = stats.completedPracticeIds.includes(p.id);
                  return (
                    <option key={p.id} value={idx}>
                      Board #{idx + 1} ({p.difficulty}, Par {p.par})
                      {done ? ' (Solved)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div className="board-frame">
            <Board
              playerPos={boardState.playerPos}
              playerType={boardState.playerType}
              targets={boardState.targets}
              walls={activePuzzle.walls}
              legalMoves={legalMoves}
              hintSquare={hintSquare}
              solved={solved}
              onMove={handleMove}
            />
          </div>

          <div className="status-strip" aria-label="Current piece guide">
            <PieceGlyph
              type={boardState.playerType}
              variant="player"
              className="strip-icon"
            />
            <div className="strip-copy">
              <p className="strip-title">
                {solved
                  ? `Cleared in ${boardState.history.length} moves`
                  : `Moving as ${PIECE_META[boardState.playerType].name}`}
              </p>
              <p className="strip-rule">
                {solved
                  ? 'Every target piece has been captured.'
                  : PIECE_META[boardState.playerType].rule}
              </p>
            </div>
            <span className="strip-remaining">
              {boardState.targets.length} left
            </span>
          </div>

          <div className="action-row">
            <div className="secondary-actions">
              <button
                type="button"
                className="btn-subtle"
                aria-disabled={boardState.history.length === 0 ? true : undefined}
                onClick={() => {
                  if (boardState.history.length > 0) handleUndo();
                }}
              >
                Undo
              </button>
              <button
                type="button"
                className="btn-subtle"
                aria-disabled={boardState.history.length === 0 ? true : undefined}
                onClick={() => {
                  if (boardState.history.length > 0) handleReset();
                }}
              >
                Reset
              </button>
              {!solved && (
                <button type="button" className="btn-subtle" onClick={handleHint}>
                  Hint
                </button>
              )}
            </div>

            {solved && (
              <button
                type="button"
                className="btn-primary"
                onClick={() => setWinOpen(true)}
              >
                Share result
              </button>
            )}
          </div>
        </div>

        <section className="guide-section" aria-labelledby="guide-title">
          <h2 id="guide-title" className="guide-heading">
            Become every piece you capture
          </h2>
          <p className="guide-intro">
            You do not need chess experience to play. Tapping your orange piece highlights
            every legal square on the board. Capture a dark piece to absorb its movement,
            or step onto an open dot to line up your next jump.
          </p>
          <div className="guide-grid">
            {piecesLegend.map((piece) => (
              <div key={piece} className="guide-item">
                <PieceGlyph type={piece} variant="legend" className="legend-icon" />
                <div>
                  <h3 className="guide-item-title">{PIECE_META[piece].name}</h3>
                  <p className="guide-item-rule">{PIECE_META[piece].rule}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="visually-hidden" aria-live="polite" aria-atomic="true">
          {announcement}
        </div>
      </main>

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      <StatsModal open={statsOpen} onClose={() => setStatsOpen(false)} stats={stats} />
      <WinModal
        open={winOpen}
        onClose={() => setWinOpen(false)}
        label={puzzleLabel}
        difficulty={activePuzzle.difficulty}
        moves={boardState.history}
        par={activePuzzle.par}
        isDaily={mode === 'daily'}
        onSwitchToPractice={() => {
          setWinOpen(false);
          setMode('practice');
        }}
        onTryAgain={handleReset}
      />
    </>
  );
}
