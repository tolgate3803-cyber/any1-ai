import { ArrowRight } from 'lucide-react';
import { Feature } from '../types';

interface FeatureCardProps {
  feature: Feature;
  onClick: (id: string) => void;
}

export default function FeatureCard({ feature, onClick }: FeatureCardProps) {
  const isAlwaysFree = feature.id === 'daily-fortune';
  const isLightFree =
    feature.id === 'creation' ||
    feature.id === 'travel-guide' ||
    feature.id === 'travel-assistant';
  const isWebDevPaidOnly = feature.id === 'web-gen';

  const topLabel = isAlwaysFree
    ? '상시 무료 · FREE'
    : isLightFree
      ? '무료 개방 (일 5회) · FREE'
      : isWebDevPaidOnly
        ? '유료 전용 (50,000원) · VIP'
        : '통합 무료 2회 · PRO';

  const topColorClass =
    isAlwaysFree || isLightFree
      ? 'text-emerald-400'
      : isWebDevPaidOnly
        ? 'text-amber-300'
        : 'text-neon';

  const footerLabel = isAlwaysFree
    ? '누구나 바로 무료 이용'
    : isLightFree
      ? '사주 횟수 차감 없이 무료 이용'
      : isWebDevPaidOnly
        ? '5만 원 이용권 결제 후 즉시 이용'
        : '무료 체험 후 이용권 전환';

  return (
    <button
      type="button"
      onClick={() => onClick(feature.id)}
      className="bg-[#0B1426] hover:bg-[#101D36] p-5 sm:p-6 border border-border-dark hover:border-neon/55 rounded-2xl transition-all duration-150 text-left group flex flex-col h-full cursor-pointer relative overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon"
    >
      {/* Subtle watermark icon matching command card aesthetic */}
      <div className="absolute top-4 right-4 text-neon opacity-[0.06] group-hover:opacity-[0.12] transition-opacity pointer-events-none">
        <feature.icon size={44} strokeWidth={1.5} />
      </div>

      <div className="flex items-center justify-between gap-2 mb-4 relative z-10">
        <span className={`text-[11px] font-bold tracking-wide whitespace-nowrap ${topColorClass}`}>
          {topLabel}
        </span>
      </div>

      <div className="flex items-center gap-2.5 mb-2.5 relative z-10">
        <div className="w-8 h-8 rounded-lg bg-[#070D19] border border-border-dark group-hover:border-neon/45 flex items-center justify-center text-neon shrink-0 transition-colors">
          <feature.icon size={16} strokeWidth={1.8} />
        </div>
        <h3 className="text-[16px] sm:text-[17px] font-extrabold tracking-tight text-white group-hover:text-neon transition-colors leading-snug">
          {feature.title}
        </h3>
      </div>

      <p className="text-text-light/65 text-[13px] leading-relaxed flex-grow relative z-10">
        {feature.description}
      </p>

      <div className="mt-5 pt-3.5 border-t border-border-dark/80 flex items-center justify-between gap-2 text-xs font-semibold relative z-10">
        <span className="text-text-light/55 group-hover:text-text-light/90 transition-colors truncate">
          {footerLabel}
        </span>
        <ArrowRight
          size={14}
          className="text-neon/70 group-hover:text-neon -translate-x-0.5 group-hover:translate-x-0 transition-all shrink-0"
        />
      </div>
    </button>
  );
}
