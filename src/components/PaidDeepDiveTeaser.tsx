import { Lock, Sparkles, ArrowRight, Copy, Check } from 'lucide-react';
import { useState } from 'react';
import { openUpgradeCheckout } from '../utils/membershipClient';

/**
 * 무료 사주·신년운세 결과 맨 아래에 붙는 유료 전환 미리보기(티저) 카드.
 * - 잠긴 목차 3줄은 흐림 처리해 "무엇을 더 볼 수 있는지"만 보여 줍니다.
 * - 누르면 결제·이용권 센터(계좌 원터치 복사 포함)가 열립니다.
 * - 실제 풀이 내용을 지어내지 않고, 이용권으로 이어서 볼 수 있는 항목만 안내합니다.
 */

interface PaidDeepDiveTeaserProps {
  /** 결제창 상단 안내에 쓸 기능 이름 */
  featureLabel?: string;
  className?: string;
}

const LOCKED_LINES = [
  '상반기 — 재물이 트이는 달, 들어오는 돈의 종류와 시기',
  '하반기 — 계약·보증·큰 지출을 미뤄야 할 조심할 달',
  '월별 현금 흐름 갈림길 + 내 일간에 맞는 개운 행동'
];

export default function PaidDeepDiveTeaser({
  featureLabel = '2027년 돈 들어오는 달 · 조심할 달 심층 풀이',
  className = ''
}: PaidDeepDiveTeaserProps) {
  const [pressed, setPressed] = useState(false);

  const handleOpen = () => {
    setPressed(true);
    window.setTimeout(() => setPressed(false), 1500);
    openUpgradeCheckout('voluntary', featureLabel);
  };

  return (
    <section
      className={`mt-8 relative overflow-hidden rounded-2xl border border-neon/55 bg-gradient-to-br from-[#2A2109] via-[#101B31] to-[#070D19] p-5 sm:p-7 shadow-[0_16px_40px_rgba(0,0,0,0.35)] ${className}`}
      aria-label="2027년 심층 풀이 잠금 미리보기"
    >
      <span className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full bg-neon/20 blur-3xl" />
      <span className="pointer-events-none absolute -left-12 bottom-0 h-32 w-32 rounded-full bg-sky-500/10 blur-3xl" />

      <div className="relative space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-neon text-bg-dark px-3 py-1 text-[11px] font-black">
            <Lock size={12} /> 이용권 전용 심층 풀이
          </span>
          <span className="text-[10px] sm:text-[11px] font-bold text-neon/85">
            2027 정미년 · 월별 재물 흐름
          </span>
        </div>

        <div className="space-y-1.5">
          <h4 className="text-base sm:text-xl font-black text-white leading-snug">
            🔒 2027년 돈 들어오는 달 · 조심할 달 심층 풀이
          </h4>
          <p className="text-[11px] sm:text-xs text-text-light/75 leading-relaxed">
            위 무료 풀이는 큰 흐름까지입니다. 이용권을 열면 아래 월별 심층 파트와 정밀 사주·1:1 상담을 무제한으로 이어서 볼 수 있어요.
          </p>
        </div>

        {/* 잠긴 목차 미리보기 (흐림 + 자물쇠) */}
        <div className="relative rounded-xl border border-white/10 bg-[#070D19]/85 p-3.5 sm:p-4 space-y-2.5">
          {LOCKED_LINES.map((line) => (
            <div key={line} className="flex items-start gap-2">
              <Sparkles size={12} className="shrink-0 mt-0.5 text-neon/70" />
              <span
                className="text-[11px] sm:text-xs font-semibold text-text-light/85 blur-[3.5px] select-none"
                aria-hidden="true"
              >
                {line}
              </span>
            </div>
          ))}
          <div className="absolute inset-0 flex items-center justify-center px-3">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-neon/45 bg-[#0B1426]/90 px-3 py-1.5 text-[10px] sm:text-[11px] font-black text-neon shadow-lg">
              <Lock size={11} /> 잠긴 미리보기 · 이용권을 열면 전체 공개
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpen}
          className="w-full min-h-[54px] px-4 rounded-2xl bg-neon hover:bg-[#f2d488] active:scale-[0.99] text-bg-dark text-sm sm:text-base font-black transition-all flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_28px_rgba(230,194,109,0.28)]"
        >
          {pressed ? <Check size={18} /> : <Lock size={17} />}
          <span>{pressed ? '결제·이용권 센터를 여는 중…' : '지금 잠금 해제하고 바로 열기'}</span>
          <ArrowRight size={17} />
        </button>

        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[10px] sm:text-[11px] text-text-light/65">
          <span className="font-bold text-neon">1개월 이용권 9,900원</span>
          <span className="text-text-light/25">·</span>
          <span className="inline-flex items-center gap-1">
            <Copy size={11} /> 계좌번호 원터치 복사
          </span>
          <span className="text-text-light/25">·</span>
          <span>카드결제 / 무통장 입금</span>
        </div>

        <p className="text-[10px] text-text-light/45 leading-relaxed text-center">
          결제·입금 확인 후 이용권이 활성화되면 무료 체험 횟수와 상관없이 전 기능을 이용할 수 있습니다.
        </p>
      </div>
    </section>
  );
}
