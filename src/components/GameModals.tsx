import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { formatShareSummary, PIECE_META } from '../game/engine';
import type { DailyStats, MoveRecord, PieceType } from '../game/types';
import { PieceGlyph } from './PieceGlyph';

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

function ModalShell({ open, onClose, title, children }: ModalShellProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback for browsers without native closedby="any" support (e.g., Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    onClose();
  };

  const closedByProps = { closedby: 'any' } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      {...closedByProps}
      aria-labelledby={titleId}
      className="cozy-dialog"
      onClose={handleClose}
    >
      <div className="dialog-inner">
        <div className="dialog-header">
          <h1 id={titleId} className="dialog-title">
            {title}
          </h1>
          <form method="dialog">
            <button type="submit" className="icon-close-btn" aria-label="Close dialog">
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                <path
                  d="M5 5l10 10M15 5L5 15"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </form>
        </div>
        <div className="dialog-body">{children}</div>
      </div>
    </dialog>
  );
}

export function HelpModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pieces: PieceType[] = ['N', 'R', 'B', 'K', 'Q'];

  return (
    <ModalShell open={open} onClose={onClose} title="How to play ShiftGrid">
      <p>
        Clear every dark piece off the board in as few moves as possible. Tap any
        highlighted square to move your warm orange piece.
      </p>
      <ol className="help-steps">
        <li>
          <strong>Capture to transform:</strong> Land on a target piece to remove it
          and instantly take on its movement pattern.
        </li>
        <li>
          <strong>Step freely when needed:</strong> You can also move onto any open
          highlighted dot to set up your next capture without changing pieces.
        </li>
        <li>
          <strong>Watch the stone walls:</strong> Sliding pieces stop before stone
          blocks, while the Knight leaps straight over them.
        </li>
      </ol>
      <div className="piece-guide-list">
        {pieces.map((p) => (
          <div key={p} className="piece-guide-row">
            <PieceGlyph type={p} variant="legend" className="legend-icon" />
            <div>
              <strong>{PIECE_META[p].name}</strong>
              <p className="muted-line">{PIECE_META[p].rule}</p>
            </div>
          </div>
        ))}
      </div>
    </ModalShell>
  );
}

export function StatsModal({
  open,
  onClose,
  stats,
}: {
  open: boolean;
  onClose: () => void;
  stats: DailyStats;
}) {
  const parRate =
    stats.played > 0 ? Math.round((stats.parWins / stats.played) * 100) : 0;

  return (
    <ModalShell open={open} onClose={onClose} title="Your daily record">
      <div className="stats-grid">
        <div className="stat-cell">
          <span className="stat-value">{stats.played}</span>
          <span className="stat-label">Days solved</span>
        </div>
        <div className="stat-cell">
          <span className="stat-value">{parRate}%</span>
          <span className="stat-label">Par rate</span>
        </div>
        <div className="stat-cell">
          <span className="stat-value">{stats.currentStreak}</span>
          <span className="stat-label">Current streak</span>
        </div>
        <div className="stat-cell">
          <span className="stat-value">{stats.bestStreak}</span>
          <span className="stat-label">Best streak</span>
        </div>
      </div>
      <p className="muted-line">
        Practice boards cleared: {stats.completedPracticeIds.length} of 12. Progress
        is saved locally in your browser.
      </p>
    </ModalShell>
  );
}

export function WinModal({
  open,
  onClose,
  label,
  difficulty,
  moves,
  par,
  isDaily,
  onSwitchToPractice,
  onTryAgain,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  difficulty: string;
  moves: MoveRecord[];
  par: number;
  isDaily: boolean;
  onSwitchToPractice: () => void;
  onTryAgain: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  const hitPar = moves.length <= par;
  const shareText = formatShareSummary(label, moves, par, difficulty);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={hitPar ? 'Solved in Par moves' : 'Board cleared'}
    >
      <p>
        {hitPar
          ? `Clean routing. You cleared ${label} in ${moves.length} of ${par} Par moves.`
          : `You cleared ${label} in ${moves.length} moves. Today's shortest route is ${par} moves.`}
      </p>

      <pre className="share-preview" aria-label="Shareable result summary">
        {shareText}
      </pre>

      <div className="dialog-actions">
        <button type="button" className="btn-primary" onClick={handleCopy} autoFocus>
          {copied ? 'Copied result' : 'Copy share result'}
        </button>
        {!hitPar && (
          <button type="button" className="btn-subtle" onClick={onTryAgain}>
            Replay for Par
          </button>
        )}
        {isDaily && (
          <button type="button" className="btn-subtle" onClick={onSwitchToPractice}>
            Try a practice board
          </button>
        )}
      </div>
    </ModalShell>
  );
}
