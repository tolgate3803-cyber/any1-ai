import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  Coins,
  HeartHandshake,
  HeartPulse,
  Lock,
  ShieldCheck
} from 'lucide-react';
import { fetchMembershipStatus, openUpgradeCheckout } from '../utils/membershipClient';
import { buildDailyTeaser, type DailyTeaserSource, type DailyTeaserRow } from '../utils/dailyTeaser';

/**
 * 무료 오늘의 운세 결과 맨 끝에 붙는 「2027 신년운세 체험권 2,000원」 카드.
 * - 2026-12-26: 무료 오늘의 운세 결과를 다 읽은 직후, 내 사주(일주·띠·부족한 기운)로 계산한
 *   '2027 정미년 핵심 예고 잠금 카드 3칸'을 보여 주고 '2,000원으로 잠금 해제하기' 버튼으로 바로 연결합니다.
 *   (dailySaju 가 없으면 예전의 간단한 2,000원 배너로 보여 줍니다.)
 * - 버튼을 누르면 기존 SiteMembershipCheckoutModal 이 any1_2027_trial(2,000원) 선택 상태로 바로 열립니다.
 * - 이용권 사용 중·관리자에게는 스스로 숨겨집니다.
 * - 가격은 딱 떨어지는 2,000원만 사용합니다(1,900원 등 단수 가격 금지).
 * - 공포 마케팅(사고·재앙 예고)은 쓰지 않고, 어떤 항목이 잠겨 있는지만 정중하게 안내합니다.
 * - 입금 후 절차는 통일안: 입금 신청 → 국민은행 입금 → 문자 1통(010-2459-9811) →
 *   입금 확인 후 &lsquo;내 결제·이용권 확인&rsquo;(주문번호 조회)으로 바로 이용.
 */

interface Trial2027BannerProps {
  /** 결제창 상단 안내에 쓸 기능 이름 */
  featureLabel?: string;
  /** 이용권 사용 중·관리자면 스스로 숨깁니다 */
  autoHideForMembers?: boolean;
  /** 무료 오늘의 운세 응답의 userSaju — 있으면 '핵심 예고 잠금 카드'로 개인화해 보여 줍니다 */
  dailySaju?: DailyTeaserSource | null;
  className?: string;
}

const BENEFIT_CHIPS = [
  { icon: Coins, label: '재물운' },
  { icon: HeartPulse, label: '건강운' },
  { icon: HeartHandshake, label: '인연운' },
  { icon: CalendarDays, label: '월별 흐름' }
];

const TRIAL_PLAN_ID = 'any1_2027_trial';

/** **강조** 표시를 금색 굵은 글씨로 바꿔 줍니다. */
function renderHook(text: string) {
  return text.split('**').map((part, index) =>
    index % 2 === 1 ? (
      <strong key={index} className="text-neon font-black">
        {part}
      </strong>
    ) : (
      <span key={index}>{part}</span>
    )
  );
}

function LockedPreviewRow({ row }: { row: DailyTeaserRow }) {
  return (
    <li className="rounded-xl border border-neon/25 bg-[#070D19]/85 p-3 sm:p-3.5">
      <div className="flex items-start gap-2.5">
        <span className="text-lg leading-none mt-0.5 shrink-0" aria-hidden="true">
          {row.emoji}
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-black text-neon/90 tracking-wide">{row.label}</span>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-text-light/50 shrink-0">
              <Lock size={10} /> 잠김
            </span>
          </div>
          <p className="text-[12.5px] sm:text-[13.5px] font-bold text-white leading-relaxed break-keep">
            {renderHook(row.teaser)}
          </p>
          <div className="relative mt-1 overflow-hidden rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
            <p
              className="text-[11px] font-semibold text-text-light/80 blur-[3px] select-none pr-2 break-keep"
              aria-hidden="true"
            >
              {row.locked}
            </p>
            <span className="absolute inset-0 flex items-center justify-center bg-[#070D19]/35">
              <span className="inline-flex items-center gap-1 rounded-md border border-neon/45 bg-[#0B1426]/90 px-2 py-0.5 text-[10px] font-black text-neon shadow">
                <Lock size={10} /> 상세 풀이 잠금
              </span>
            </span>
          </div>
        </div>
      </div>
    </li>
  );
}

export default function Trial2027Banner({
  featureLabel = '2027 신년운세 체험권',
  autoHideForMembers = true,
  dailySaju = null,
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

  const teaser = buildDailyTeaser(dailySaju);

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
      data-teaser-locked={teaser ? 'true' : 'false'}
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

        {teaser ? (
          <>
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 text-[10.5px] sm:text-xs font-black text-neon tracking-wide">
                <Lock size={11} className="shrink-0" /> 무료 오늘의 운세는 여기까지 · 내 사주 기준
              </span>
              <h3 className="text-[18px] sm:text-2xl font-black text-white leading-snug break-keep">
                내 2027 정미년, 핵심 3가지는 여기까지만 열려요
              </h3>
              <p className="text-[11px] sm:text-xs font-semibold text-text-light/70 leading-relaxed break-keep">
                {teaser.identity}
                <br className="sm:hidden" />
                <span className="hidden sm:inline"> · </span>
                {teaser.basis}
                {teaser.refill && (
                  <span className="inline-block">
                    <span className="text-text-light/40">{' · '}</span>
                    {teaser.refill}
                  </span>
                )}
              </p>
            </div>

            {/* 개인화 핵심 예고 잠금 카드 3칸 */}
            <ul className="space-y-2" aria-label="2027 정미년 핵심 예고 잠금 3가지">
              {teaser.rows.map((row) => (
                <LockedPreviewRow key={row.label} row={row} />
              ))}
            </ul>
          </>
        ) : (
          <h3 className="text-[17px] sm:text-2xl font-black text-white leading-snug break-keep">
            오늘 운세가 맞으셨다면, 내 2027년 1년 운세는 어떨까요?
          </h3>
        )}

        {/* 2026-12-26: 실제로 받는 혜택을 한눈에 — 정밀 풀이 1회 + 전 기능 1일 이용 */}
        <div className="rounded-xl border border-neon/50 bg-[#070D19]/85 px-3 py-2.5 text-center">
          <p className="text-[13px] sm:text-[15px] font-black text-neon leading-snug break-keep">
            2027 정미년 신년운세 정밀 풀이 1회 + 전 기능 1일 이용
          </p>
          <p className="mt-1 text-[11px] sm:text-xs font-semibold text-text-light/75 leading-relaxed break-keep">
            잠긴 3가지의 구체적인 달·성향·대응법까지 한눈에!{' '}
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
          {pressed ? <Check size={17} className="shrink-0" /> : <Lock size={17} className="shrink-0" />}
          {pressed ? (
            <span className="text-[14px] sm:text-base">결제창을 여는 중…</span>
          ) : (
            <span className="text-[15px] sm:text-base">2,000원으로 잠금 해제하기</span>
          )}
          <ArrowRight size={17} className="shrink-0" />
        </button>

        <p className="flex items-start justify-center gap-1.5 text-[10px] sm:text-[11px] text-text-light/60 font-semibold leading-relaxed text-center break-keep">
          <ShieldCheck size={11} className="mt-0.5 shrink-0 text-emerald-400/70" />
          <span>
            입금 신청 → 국민은행 666202-01-980099 김상술(계좌번호 원터치 복사) 입금 → 문자 1통(010-2459-9811) →
            입금 확인 후 &lsquo;내 결제·이용권 확인&rsquo;(주문번호 조회)으로 바로 이용
          </span>
        </p>
      </div>
    </section>
  );
}
