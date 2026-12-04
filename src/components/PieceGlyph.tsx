import type { PieceType } from '../game/types';

interface PieceGlyphProps {
  type: PieceType;
  variant?: 'player' | 'target' | 'legend';
  className?: string;
}

/**
 * Custom rounded-geometry chess silhouettes crafted for a warm sunlit board aesthetic.
 * Decorative inside labeled buttons/cards (aria-hidden), keeping screen readers concise.
 */
export function PieceGlyph({ type, variant = 'target', className = '' }: PieceGlyphProps) {
  const isPlayer = variant === 'player';
  const fill = isPlayer ? '#D97736' : variant === 'legend' ? '#246A5B' : '#1E3A34';
  const accent = isPlayer ? '#FFF4E6' : '#FAF9F6';

  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={`piece-svg ${className}`.trim()}
    >
      {type === 'K' && (
        <g fill={fill} stroke={accent} strokeWidth="1.2" strokeLinejoin="round">
          <path d="M20 5v6M17 8h6" stroke={fill} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M13 18c0-4 3-6.5 7-6.5s7 2.5 7 6.5l-2.2 10H15.2L13 18Z" />
          <rect x="11" y="29" width="18" height="4.5" rx="2.2" />
        </g>
      )}
      {type === 'Q' && (
        <g fill={fill} stroke={accent} strokeWidth="1.2" strokeLinejoin="round">
          <circle cx="9.5" cy="12" r="2.2" />
          <circle cx="16" cy="9.5" r="2.2" />
          <circle cx="24" cy="9.5" r="2.2" />
          <circle cx="30.5" cy="12" r="2.2" />
          <path d="M10.5 14.5 14 27h12l3.5-12.5-5.5 5.2L20 12.5l-4 7.2-5.5-5.2Z" />
          <rect x="11" y="29" width="18" height="4.5" rx="2.2" />
        </g>
      )}
      {type === 'R' && (
        <g fill={fill} stroke={accent} strokeWidth="1.2" strokeLinejoin="round">
          <path d="M11.5 9h3.8v3.2h2.8V9h3.8v3.2h2.8V9h3.8v6.5l-2.5 2.3v10.2H14V17.8l-2.5-2.3V9Z" />
          <rect x="10.5" y="29" width="19" height="4.5" rx="2.2" />
        </g>
      )}
      {type === 'B' && (
        <g fill={fill} stroke={accent} strokeWidth="1.2" strokeLinejoin="round">
          <circle cx="20" cy="8.2" r="2.5" />
          <path d="M20 11c-4.6 3-6.4 7.5-4.6 12.2l-.8 4.8h10.8l-.8-4.8C26.4 18.5 24.6 14 20 11Z" />
          <path d="M17.5 17.5 22.2 22" stroke={accent} strokeWidth="2" strokeLinecap="round" />
          <rect x="11" y="29" width="18" height="4.5" rx="2.2" />
        </g>
      )}
      {type === 'N' && (
        <g fill={fill} stroke={accent} strokeWidth="1.2" strokeLinejoin="round">
          <path d="M14.5 28c.2-4.8 2.8-7.4 4.4-9.2-2-.2-4.6.7-6.2-.5-1.3-1-.9-3.2.5-4.7l4.2-4.4 2-2.7 2.8 1.5c3.7.7 6.8 3.9 6.8 8.8 0 4.5-2.1 7.6-2.4 11.2H14.5Z" />
          <circle cx="17.3" cy="13.2" r="1.2" fill={accent} stroke="none" />
          <rect x="11" y="29" width="18" height="4.5" rx="2.2" />
        </g>
      )}
    </svg>
  );
}

export function StoneWallGlyph() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className="wall-svg">
      <rect x="7" y="7" width="26" height="26" rx="7" fill="#C7D2CA" />
      <path
        d="M12 16h16M12 24h16M20 10v6M15 16v8M25 16v8M20 24v6"
        stroke="#EEF2EE"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
