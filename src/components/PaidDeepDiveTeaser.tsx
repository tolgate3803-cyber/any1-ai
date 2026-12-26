import { Lock, Sparkles, ArrowRight, Copy, Check, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchMembershipStatus, openUpgradeCheckout } from '../utils/membershipClient';
import { copyTextToClipboard } from '../utils/shareClient';
import {
  CONVERSION_TEASERS,
  resolveConversionTeaserId,
  type ConversionTeaserId
} from '../data/conversionTeasers';

/**
 * 무료 사주·신년운세·작명·관상·타로 결과 맨 아래에 붙는 유료 전환 미리보기(티저) 카드.
 * - 고른 고민에 딱 맞는 '결정적 한 줄'을 먼저 보여 주고,
 * - 그 아래 잠긴 목차 3줄을 흐림(블러) 처리해 "무엇을 더 볼 수 있는지"만 보여 줍니다.
 * - 잠금 버튼을 누르면 기존 이용권 결제(계좌 원터치 복사 포함) 창이 열립니다.
 * - 실제 풀이 내용을 지어내지 않고, 이용권으로 이어서 볼 수 있는 항목만 안내합니다.
 */

interface PaidDeepDiveTeaserProps {
  /** 보여 줄 문구(고민/기능별). 없으면 화면·고민 기록으로 자동 선택합니다. */
  variant?: ConversionTeaserId;
  /** 자동 선택에 쓰는 기능 id (saju·naming·face…) */
  featureId?: string;
  /** 자동 선택에 쓰는 고민 기록 (예: '2027년 신년운세') */
  consultationTopic?: string;
  /** 결제창 상단 안내에 쓸 기능 이름 */
  featureLabel?: string;
  /** 이용권 사용 중·관리자면 스스로 숨깁니다 (부모가 상태를 모르는 화면용) */
  autoHideForMembers?: boolean;
  className?: string;
}

/** **강조** 표시를 굵은 글씨로 바꿔 줍니다. */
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

export default function PaidDeepDiveTeaser({
  variant,
  featureId,
  consultationTopic,
  featureLabel,
  autoHideForMembers = false,
  className = ''
}: PaidDeepDiveTeaserProps) {
  const [pressed, setPressed] = useState(false);
  const [hiddenForMember, setHiddenForMember] = useState(false);
  const [account, setAccount] = useState({
    bankName: '국민은행',
    accountNumber: '666202-01-980099',
    accountHolder: '김상술'
  });
  const [copiedAcct, setCopiedAcct] = useState(false);

  const teaser = CONVERSION_TEASERS[
    variant || resolveConversionTeaserId(featureId || 'saju', consultationTopic)
  ];

  // 입금 계좌는 서버 공개 설정(/api/payment-config)에서 읽어 최신 계좌를 그대로 보여 줍니다.
  useEffect(() => {
    let active = true;
    fetch('/api/payment-config')
      .then((r) => r.json())
      .then((d) => {
        const cfg = d?.paymentConfig;
        if (!active || !cfg) return;
        setAccount({
          bankName: cfg.bankName || '국민은행',
          accountNumber: cfg.accountNumber || '666202-01-980099',
          accountHolder: cfg.accountHolder || '김상술'
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleCopyAcct = async () => {
    const ok = await copyTextToClipboard(account.accountNumber);
    if (!ok) return;
    setCopiedAcct(true);
    window.setTimeout(() => setCopiedAcct(false), 2200);
  };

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
    openUpgradeCheckout('voluntary', featureLabel || teaser.title.replace('🔒 ', ''));
  };

  return (
    <section
      id="paid-lock-teaser"
      data-teaser-variant={teaser.id}
      className={`mt-8 relative overflow-hidden rounded-2xl border border-neon/55 bg-gradient-to-br from-[#2A2109] via-[#101B31] to-[#070D19] p-5 sm:p-7 shadow-[0_16px_40px_rgba(0,0,0,0.35)] ${className}`}
      aria-label={`${teaser.title} 잠금 미리보기`}
    >
      <span className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full bg-neon/20 blur-3xl" />
      <span className="pointer-events-none absolute -left-12 bottom-0 h-32 w-32 rounded-full bg-sky-500/10 blur-3xl" />

      <div className="relative space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {/* 2026-12-25: 2027 신년운세 체험권(2,000원) 배지 — 잠금 화면에서 가장 먼저 보이게 */}
          <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 to-neon text-bg-dark px-3 py-1 text-[11px] sm:text-xs font-black shadow-[0_4px_16px_rgba(230,194,109,0.35)]">
            🔥 연말·새해 한정 2,000원
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-neon/15 border border-neon/50 text-neon px-3 py-1 text-[11px] font-black">
            <Lock size={12} /> 이용권 전용 심층 풀이
          </span>
          <span className="text-[10px] sm:text-[11px] font-bold text-neon/85">{teaser.badge}</span>
        </div>

        {/* 2027 신년운세 체험권 한눈 카드: 계좌 복사 → 입금 → 문자 1통 → 입금 확인 후 주문번호 조회로 바로 이용
            2026-12-26: 실제 혜택(정밀 풀이 1회 + 전 기능 1일 이용)을 명시하고 입금 후 절차를 통일했습니다. */}
        <div className="rounded-xl border border-neon/55 bg-gradient-to-r from-[#2A2109] via-[#101B31] to-[#070D19] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm sm:text-base font-black text-white">2027 신년운세 체험권</span>
            <span className="font-mono text-base sm:text-lg font-black text-neon tabular-nums">2,000원</span>
            <span className="text-[11px] text-text-light/50 line-through">정가 5,000원</span>
          </div>
          <p className="text-[12px] sm:text-[13px] font-black text-neon leading-snug break-keep">
            2027 정미년 신년운세 정밀 풀이 1회 + 전 기능 1일 이용
          </p>
          <p className="text-[11px] sm:text-xs text-text-light/80 font-semibold leading-relaxed break-keep">
            계좌 복사 → 2,000원 입금 →{' '}
            <strong className="text-emerald-300">문자 1통(010-2459-9811) → 입금 확인 후 &lsquo;내 결제·이용권 확인&rsquo;(주문번호 조회)으로 바로 이용</strong>
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <span className="flex-1 rounded-lg bg-[#070D19] border border-border-dark px-3 py-2 text-[11px] sm:text-xs font-mono font-bold text-neon break-all select-all text-center sm:text-left">
              {account.bankName} {account.accountNumber} ({account.accountHolder})
            </span>
            <button
              type="button"
              onClick={() => void handleCopyAcct()}
              className="min-h-[44px] px-3 rounded-lg bg-neon hover:bg-[#f2d488] text-bg-dark text-[11px] sm:text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              {copiedAcct ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedAcct ? '복사 완료! 은행 앱에 붙여넣기' : '📋 계좌번호 원터치 복사'}</span>
            </button>
          </div>
        </div>

        {/* 결정적 한 줄 — 무료 풀이의 마지막 문장처럼 보이게 */}
        <div className="rounded-xl border-l-4 border-neon bg-white/[0.04] px-3.5 py-3">
          <p className="text-[13px] sm:text-[15px] font-bold leading-relaxed text-white">
            {renderHook(teaser.hook)}
          </p>
        </div>

        <div className="space-y-1.5">
          <h4 className="text-base sm:text-xl font-black text-white leading-snug">{teaser.title}</h4>
          <p className="text-[11px] sm:text-xs text-text-light/75 leading-relaxed">
            위 무료 풀이는 큰 흐름까지입니다. 이용권을 열면 아래 흐리게 가려 둔 부분과 정밀 사주·1:1
            상담을 무제한으로 이어서 볼 수 있어요.
          </p>
        </div>

        {/* 잠긴 목차 미리보기 (흐림 + 자물쇠) */}
        <div className="relative rounded-xl border border-white/10 bg-[#070D19]/85 p-3.5 sm:p-4 space-y-2.5">
          {teaser.lockedLines.map((line) => (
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
          className="w-full min-h-[56px] px-4 rounded-2xl bg-neon hover:bg-[#f2d488] active:scale-[0.99] text-bg-dark text-[13px] sm:text-[15px] font-black leading-snug transition-all flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_28px_rgba(230,194,109,0.28)]"
        >
          {pressed ? <Check size={18} className="shrink-0" /> : <Lock size={17} className="shrink-0" />}
          <span>
            {pressed ? '결제·이용권 센터를 여는 중…' : `🔒 2,000원으로 ${teaser.buttonLabel}`}
          </span>
          <ArrowRight size={17} className="shrink-0" />
        </button>

        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[10px] sm:text-[11px] text-text-light/65">
          <span className="font-bold text-neon">🔥 신년운세 체험권 2,000원</span>
          <span className="text-text-light/25">·</span>
          <span className="font-bold text-neon">1개월 이용권 10,000원</span>
          <span className="text-text-light/25">·</span>
          <span className="inline-flex items-center gap-1">
            <Copy size={11} /> 계좌번호 원터치 복사
          </span>
          <span className="text-text-light/25">·</span>
          <span>무통장 계좌입금</span>
        </div>

        <p className="flex items-start justify-center gap-1.5 text-[10px] text-text-light/45 leading-relaxed text-center">
          <ShieldCheck size={11} className="mt-0.5 shrink-0 text-emerald-400/70" />
          <span>계좌 복사 → 입금 → 문자 1통(010-2459-9811) → 입금 확인 후 &lsquo;내 결제·이용권 확인&rsquo;(주문번호 조회)으로 바로 이용 · 결제·입금 확인 후 무료 체험 횟수와 상관없이 전 기능을 이용할 수 있습니다.</span>
        </p>
      </div>
    </section>
  );
}
