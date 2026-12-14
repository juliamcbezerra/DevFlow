import type React from 'react';
import { ArrowBigUp, ArrowBigDown } from 'lucide-react';

interface VoteButtonsProps {
  votes: number;
  userVote?: number;
  onVote: (e: React.MouseEvent, value: 1 | -1) => void;
  size?: 'sm' | 'md';
  className?: string;
}

export function VoteButtons({
  votes,
  userVote = 0,
  onVote,
  size = 'sm',
  className = '',
}: VoteButtonsProps) {
  const isMedium = size === 'md';
  const containerSizeClass = isMedium ? 'w-14 py-4 gap-2' : 'w-12 py-3 gap-1';
  const iconSize = isMedium ? 28 : 24;
  const btnPaddingClass = isMedium ? 'p-1.5' : 'p-1';
  const scoreTextClass = isMedium ? 'text-lg' : 'text-sm';

  return (
    <div
      className={`${containerSizeClass} bg-zinc-950/30 flex flex-col items-center border-r border-zinc-800/50 shrink-0 ${className}`.trim()}
    >
      <button
        type="button"
        aria-label="Votar positivamente"
        onClick={(e) => onVote(e, 1)}
        className={`${btnPaddingClass} rounded transition-all active:scale-90 ${
          userVote === 1
            ? 'text-orange-500 bg-orange-500/10'
            : 'text-zinc-500 hover:text-orange-500 hover:bg-zinc-800/50'
        }`}
      >
        <ArrowBigUp
          size={iconSize}
          strokeWidth={2}
          className={userVote === 1 ? 'fill-orange-500/20' : ''}
        />
      </button>
      <span
        className={`font-bold ${scoreTextClass} my-1 ${
          userVote !== 0
            ? userVote === 1
              ? 'text-orange-500'
              : 'text-violet-500'
            : 'text-zinc-200'
        }`}
      >
        {votes}
      </span>
      <button
        type="button"
        aria-label="Votar negativamente"
        onClick={(e) => onVote(e, -1)}
        className={`${btnPaddingClass} rounded transition-all active:scale-90 ${
          userVote === -1
            ? 'text-violet-500 bg-violet-500/10'
            : 'text-zinc-500 hover:text-violet-500 hover:bg-zinc-800/50'
        }`}
      >
        <ArrowBigDown
          size={iconSize}
          strokeWidth={2}
          className={userVote === -1 ? 'fill-violet-500/20' : ''}
        />
      </button>
    </div>
  );
}
