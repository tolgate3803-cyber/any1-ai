import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  Coins,
  HeartHandshake,
  HeartPulse,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { fetchMembershipStatus, openUpgradeCheckout } from '../utils/membershipClient';

/**
 * 무료 오늘의 운세 결과 카드 바로 아래에 붙는 「2027 신년운세 체험권 2,000원」 배너.
 * - 무료 오늘의 운세(횟수 제한 없음)만 보고 나가는 방문자에게 결과를 다 본 직후 첫 결제 문턱을 보여 줍니다.
 * - 버튼을 누르면 기존 SiteMembershipCheckoutModal 이 any1_2027_trial(2,000원) 선택 상태로 바로 열립니다.
 * - 이용권 사용 중·관리자에게는 스스로 숨겨집니다.
 * - 가격은 딱 떨어지는 2,000원만 사용합니다(1,900원 등 단수 가격 금지).
 * - 2026-12-26: 혜택(2027 정미년 신년운세 정밀 풀이 1회 + 전 기능 1일 이용)을 배너 안에 명시하고,
 *   입금 후 절차를 ‘계좌입금 → 문자 1통(010-2459-9811) → 입금 확인 후 내 결제·이용권 확인(주문번호 조회)으로 바로 이용’
 *   흐름으로 통일했습니다.
 */

interface Trial2027BannerProps {
  /** 결제창 상단 안내에 쓸 기능 이름 */
  featureLabel?: string;
  /** 이용권 사용 중·관리자면 스스로 숨깁니다 */
  autoHideForMembers?: boolean;
  className?: string;
}

const BENEFIT_CHIPS = [
  { icon: Coins, label: '재물운' },
  { icon: HeartPulse, label: '건강운' },
  { icon: HeartHandshake, label: '인연운' },
  { icon: CalendarDays, label: '월별 흐름' }
];

const TRIAL_PLAN_ID = 'any1_2027_trial';

export default function Trial2027Banner({
  featureLabel = '2027 신년운세 체험권',
  autoHideForMembers = true,
  className = ''
}: Trial2027BannerProps) {
  const [pressed, setPressed] = useState(false);
  const [hiddenForMember, setHiddenForMember] = useState(false);

  useEffect(() => {
    if (!autoHideForMembers) return;
    let active = true;
    void fetchMembershipStatus().then((status) => {
      if (!active || !status) return;
      if (status.isAdmin || status.membership?.active) setHiddenForMember(true);
    });
    return () => {
      active = false;
    };
  }, [autoHideForMembers]);

  if (hiddenForMember) return null;

  const handleOpen = () => {
    setPressed(true);
    window.setTimeout(() => setPressed(false), 1500);
    openUpgradeCheckout('voluntary', featureLabel, TRIAL_PLAN_ID);
  };

  return (
    <section
      id="trial-2027-banner"
      data-trial-plan={TRIAL_PLAN_ID}
      aria-label="2027 신년운세 체험권 2,000원"
      className={`relative isolate overflow-hidden rounded-2xl border-2 border-neon/70 bg-gradient-to-br from-[#33270B] via-[#162034] to-[#070D19] p-4 sm:p-6 shadow-[0_18px_44px_rgba(0,0,0,0.5)] ${className}`}
    >
      <span className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full bg-neon/25 blur-3xl" />
      <span className="pointer-events-none absolute -bottom-16 -left-10 h-36 w-36 rounded-full bg-amber-400/10 blur-3xl" />

      <div className="relative space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 to-neon text-bg-dark px-2.5 py-1 text-[10.5px] sm:text-xs font-black whitespace-nowrap shadow-[0_4px_16px_rgba(230,194,109,0.35)]">
            🔥 연말·새해 한정 2,000원
          </span>
          <span className="inline-flex items-baseline gap-1 whitespace-nowrap shrink-0">
            <span className="font-mono text-base sm:text-xl font-black text-neon tabular-nums">2,000원</span>
            <span className="text-[10px] sm:text-[11px] text-text-light/50 line-through">정가 5,000원</span>
          </span>
        </div>

        <h3 className="text-[17px] sm:text-2xl font-black text-white leading-snug break-keep">
          오늘 운세가 맞으셨다면, 내 2027년 1년 운세는 어떨까요?
        </h3>

        {/* 2026-12-26: 실제로 받는 혜택을 한눈에 — 정밀 풀이 1회 + 전 기능 1일 이용 */}
        <div className="rounded-xl border border-neon/50 bg-[#070D19]/85 px-3 py-2.5 text-center">
          <p className="text-[13px] sm:text-[15px] font-black text-neon leading-snug break-keep">
            2027 정미년 신년운세 정밀 풀이 1회 + 전 기능 1일 이용
          </p>
          <p className="mt-1 text-[11px] sm:text-xs font-semibold text-text-light/75 leading-relaxed break-keep">
            재물·건강·인연·월별 흐름까지 한눈에!{' '}
            <span className="text-white font-bold">2027 신년운세 체험권</span> (정가 5,000원)
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {BENEFIT_CHIPS.map((chip) => (
            <span
              key={chip.label}
              className="inline-flex items-center gap-1 rounded-lg bg-neon/10 border border-neon/30 text-neon px-2 py-1 text-[11px] font-bold"
            >
              <chip.icon size={12} className="shrink-0" />
              <span>{chip.label}</span>
            </span>
          ))}
        </div>

        <button
          type="button"
          onClick={handleOpen}
          className="w-full min-h-[56px] px-3 rounded-2xl bg-neon hover:bg-[#f2d488] active:scale-[0.99] text-bg-dark font-black transition-all flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_28px_rgba(230,194,109,0.32)]"
        >
          {pressed ? <Check size={17} className="shrink-0" /> : <Sparkles size={16} className="shrink-0" />}
          {pressed ? (
            <span className="text-[14px] sm:text-base">결제창을 여는 중…</span>
          ) : (
            <span className="flex flex-col items-center leading-tight">
              <span className="text-[11px] sm:text-xs font-bold opacity-75">2,000원으로</span>{' '}
              <span className="text-[15px] sm:text-base">내 2027년 운세 바로 보기</span>
            </span>
          )}
          <ArrowRight size={17} className="shrink-0" />
        </button>

        <p className="flex items-start justify-center gap-1.5 text-[10px] sm:text-[11px] text-text-light/60 font-semibold leading-relaxed text-center break-keep">
          <ShieldCheck size={11} className="mt-0.5 shrink-0 text-emerald-400/70" />
          <span>
            계좌번호 원터치 복사(국민은행 666202-01-980099 김상술) → 2,000원 입금 → 문자 1통(010-2459-9811) →
            입금 확인 후 &lsquo;내 결제·이용권 확인&rsquo;(주문번호 조회)으로 바로 이용
          </span>
        </p>
      </div>
    </section>
  );
}
