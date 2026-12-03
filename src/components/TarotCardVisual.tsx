import { TarotCardData, TarotSuit } from '../data/tarotCards';
import { getTarotCardArtwork, TAROT_CARD_BACK_IMG } from '../data/tarotArtwork';

interface TarotCardBackProps {
  indexLabel?: number;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  compact?: boolean;
}

export function TarotCardBack({
  indexLabel,
  selected = false,
  disabled = false,
  onClick,
  compact = false
}: TarotCardBackProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || selected}
      aria-label={indexLabel !== undefined ? `${indexLabel}번 타로 카드 선택` : '타로 카드 뒷면'}
      className={`group relative w-full aspect-[2/3] rounded-xl border transition-all duration-200 select-none overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C26D] ${
        selected
          ? 'border-[#E6C26D]/60 bg-[#0B1426] opacity-30 scale-95 cursor-default'
          : disabled
            ? 'border-border-dark bg-[#070D19] opacity-50 cursor-not-allowed'
            : 'border-[#E6C26D]/45 bg-[#0B1426] hover:border-[#E6C26D] hover:-translate-y-1.5 active:scale-95 cursor-pointer shadow-[0_10px_24px_rgba(0,0,0,0.55)] hover:shadow-[0_12px_28px_rgba(230,194,109,0.22)]'
      }`}
    >
      <img
        src={TAROT_CARD_BACK_IMG}
        alt={indexLabel !== undefined ? `${indexLabel}번 타로 카드 뒷면` : '타로 카드 뒷면'}
        loading="lazy"
        draggable={false}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />

      <div className="absolute inset-0 bg-gradient-to-t from-[#070D19]/70 via-transparent to-transparent pointer-events-none" />

      {!compact && indexLabel !== undefined && !selected && (
        <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[#070D19]/85 border border-[#E6C26D]/50 text-[10px] font-black text-[#E6C26D] group-hover:bg-[#E6C26D] group-hover:text-[#070D19] transition-colors tabular-nums pointer-events-none shadow-sm">
          {indexLabel}
        </span>
      )}
    </button>
  );
}

function getSuitAccent(suit: TarotSuit): {
  badgeClass: string;
  suitKo: string;
  suitSymbol: string;
} {
  switch (suit) {
    case 'wands':
      return {
        badgeClass: 'border-amber-400/50 text-amber-200 bg-amber-950/80',
        suitKo: '완드',
        suitSymbol: '🔥'
      };
    case 'cups':
      return {
        badgeClass: 'border-sky-400/50 text-sky-200 bg-sky-950/80',
        suitKo: '컵',
        suitSymbol: '💧'
      };
    case 'swords':
      return {
        badgeClass: 'border-indigo-300/50 text-indigo-100 bg-slate-900/85',
        suitKo: '소드',
        suitSymbol: '⚔️'
      };
    case 'pentacles':
      return {
        badgeClass: 'border-emerald-400/50 text-emerald-200 bg-emerald-950/80',
        suitKo: '펜타클',
        suitSymbol: '🪙'
      };
    default:
      return {
        badgeClass: 'border-[#E6C26D]/60 text-[#E6C26D] bg-[#070D19]/85',
        suitKo: '메이저',
        suitSymbol: '✦'
      };
  }
}

interface TarotCardFaceProps {
  card: TarotCardData;
  isReversed?: boolean;
  positionTitle?: string;
  size?: 'sm' | 'md';
  onClick?: () => void;
}

export function TarotCardFace({
  card,
  isReversed = false,
  positionTitle,
  size = 'md',
  onClick
}: TarotCardFaceProps) {
  const accent = getSuitAccent(card.suit);
  const artworkSrc = getTarotCardArtwork(card);
  const shortTitle = card.nameKo.replace(/\s*\([^)]*\)/g, '');

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`group w-full text-left flex flex-col rounded-xl border bg-[#0B1426] overflow-hidden transition-all shadow-[0_12px_30px_rgba(0,0,0,0.5)] ${
        isReversed ? 'border-amber-400/60' : 'border-[#E6C26D]/65'
      } ${onClick ? 'cursor-pointer hover:border-[#E6C26D] hover:-translate-y-0.5' : ''}`}
    >
      {positionTitle && (
        <div className="px-3 py-2 border-b border-border-dark bg-[#070D19] flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-text-light truncate">{positionTitle}</span>
          <span
            className={`text-[10px] font-bold shrink-0 ${
              isReversed ? 'text-amber-300' : 'text-[#E6C26D]'
            }`}
          >
            {isReversed ? '역방향 ↓' : '정방향 ↑'}
          </span>
        </div>
      )}

      <div className="relative w-full aspect-[2/3] overflow-hidden bg-[#070D19]">
        {/* Full-color Tarot Artwork (rotates 180deg when reversed so orientation is immediately visible) */}
        <img
          src={artworkSrc}
          alt={`${card.nameKo} (${card.nameEn}) 타로 카드`}
          draggable={false}
          className={`w-full h-full object-cover transition-transform duration-300 ${
            isReversed ? 'rotate-180' : 'group-hover:scale-[1.02]'
          }`}
        />

        {/* Top & Bottom subtle dark vignette for crisp badge & title readability */}
        <div className="absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#070D19]/80 via-[#070D19]/30 to-transparent pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#070D19]/95 via-[#070D19]/75 to-transparent pointer-events-none" />

        {/* Top overlay: Number / Suit Rank Badge + Orientation */}
        <div className="absolute top-2 inset-x-2 flex items-center justify-between gap-1 pointer-events-none">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-black tabular-nums backdrop-blur-sm shadow-sm ${accent.badgeClass}`}
          >
            {card.arcana === 'minor' ? `${accent.suitKo} · ${card.numberLabel}` : card.numberLabel}
          </span>

          {!positionTitle && (
            <span
              className={`px-2 py-0.5 rounded-md bg-[#070D19]/85 border text-[10px] font-bold backdrop-blur-sm ${
                isReversed
                  ? 'border-amber-400/50 text-amber-300'
                  : 'border-[#E6C26D]/50 text-[#E6C26D]'
              }`}
            >
              {isReversed ? '역방향 ↓' : '정방향 ↑'}
            </span>
          )}
        </div>

        {/* Center Minor Arcana Rank Medallion so every Minor card number/court stands out clearly */}
        {card.arcana === 'minor' && size !== 'sm' && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
            <div className="px-3 py-1 rounded-full bg-[#070D19]/75 border border-[#E6C26D]/60 backdrop-blur-sm text-center shadow-lg">
              <span className="text-xs font-black text-[#E6C26D] tracking-wide">
                {accent.suitSymbol} {card.numberLabel}
              </span>
            </div>
          </div>
        )}

        {/* Bottom overlay: Korean & English Card Name */}
        <div className="absolute bottom-0 inset-x-0 px-2.5 pb-2.5 pt-4 text-center pointer-events-none">
          <div
            className={`font-black text-white leading-tight truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] ${
              size === 'sm' ? 'text-xs' : 'text-xs sm:text-sm'
            }`}
          >
            {shortTitle}
          </div>
          <div className="text-[10px] font-medium text-[#E6C26D]/90 truncate mt-0.5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
            {card.nameEn}
          </div>
        </div>
      </div>
    </Wrapper>
  );
}
