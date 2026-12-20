import React, { useEffect, useRef, useState } from 'react';
import { ChevronUp, Play, Video, Volume2, VolumeX } from 'lucide-react';

/**
 * 첫 화면 상단 소개 영상 카드.
 * - 사장님이 직접 편집한 19초 홍보 영상(public/intro-promo.mp4)을 무음 자동 재생으로 보여 줍니다.
 * - 영상 파일은 저장·다운로드 메뉴가 뜨지 않도록 막아 두었습니다(우클릭·길게 누르기·PiP·다운로드 버튼).
 *   화면 녹화까지 막을 수는 없으므로, 일반 브라우저에서 저장되지 않는 수준의 보호입니다.
 * - 아이폰 기본 재생기에는 음소거 해제 버튼이 없어서, 소리 켜기 버튼을 따로 두었습니다.
 * - 2026-12-15: 영상 오른쪽 아래에 여성 AI 인사 영상(실사 → 웹툰, 25초 연속 재생)을
 *   작은 세로 창(PiP)으로 겹쳐 두었습니다. 소리는 항상 음소거이고, 원본 영상의 재생·소리
 *   조작을 가리지 않도록 손가락·마우스 입력은 그대로 통과시킵니다.
 */
const PROMO_SRC = '/intro-promo.mp4';
const PROMO_POSTER = '/intro-promo-poster.jpg';
// 실사 여성 AI(15초) + 웹툰 여성 AI(10초)를 540×960·30fps로 이어 붙인 파일(약 2.9MB)
const AI_HOST_SRC = '/ojust-ai-host.mp4';

export const IntroPromoVideoCard: React.FC = () => {
  const [isOpen, setIsOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 640);
  const [isPlayAllowed, setIsPlayAllowed] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const aiHostRef = useRef<HTMLVideoElement | null>(null);

  // 휴대폰 절전 모드·모션 최소화 설정이면 자동 재생하지 않고 포스터만 보여 줍니다.
  useEffect(() => {
    try {
      const nav: any = navigator;
      if (nav?.connection?.saveData) return;
      if (
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
    } catch {
      // 설정을 읽지 못하면 기본 동작(자동 재생)으로 진행
    }
    const timer = window.setTimeout(() => setIsPlayAllowed(true), 800);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!isOpen || !isPlayAllowed) return;
    const el = videoRef.current;
    if (!el) return;
    const played = el.play?.();
    if (played && typeof played.catch === 'function') {
      played.catch(() => {
        // 자동 재생이 막히면 포스터가 그대로 남습니다.
      });
    }
  }, [isOpen, isPlayAllowed]);

  // 소리 켜기/끄기를 실제 재생기에 반영합니다(아이폰·안드로이드 모두 동작).
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = isMuted;
    if (!isMuted) {
      const played = el.play?.();
      if (played && typeof played.catch === 'function') played.catch(() => {});
    }
  }, [isMuted, isOpen]);

  // 오른쪽 아래 작은 창도 원본과 같은 조건에서만 자동 재생합니다.
  useEffect(() => {
    if (!isOpen || !isPlayAllowed) return;
    const el = aiHostRef.current;
    if (!el) return;
    const played = el.play?.();
    if (played && typeof played.catch === 'function') played.catch(() => {});
  }, [isOpen, isPlayAllowed]);

  const blockContextMenu = (event: React.MouseEvent) => {
    event.preventDefault();
  };

  return (
    <section
      aria-label="ojust.kr 소개 영상"
      className="mx-auto mb-6 sm:mb-8 max-w-[820px] select-none rounded-2xl border border-neon/35 bg-[#0B1426] p-4 sm:p-5 shadow-[0_18px_45px_rgba(0,0,0,0.45)]"
      style={{ WebkitTouchCallout: 'none' }}
      onContextMenu={blockContextMenu}
    >
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-neon">
            <Video size={13} />
            <span>소개 영상</span>
          </div>
          <h2 className="mt-1 text-base sm:text-lg font-black text-white tracking-tight leading-snug">
            ojust.kr 19초 소개 영상
          </h2>
          <p className="mt-1 text-[11px] sm:text-xs text-text-light/70 leading-relaxed">
            재물운·건강운 카드부터 2027년 신년운세까지, ojust.kr에서 무료로 볼 수 있는 것을 먼저 확인해 보세요.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#111D35] hover:bg-[#162646] px-3 min-h-[36px] text-[11px] sm:text-xs font-bold text-neon border border-neon/30 hover:border-neon transition-colors cursor-pointer select-none"
          aria-expanded={isOpen}
          aria-label={isOpen ? '소개 영상 접기' : '소개 영상 보기'}
        >
          {isOpen ? (
            <>
              <ChevronUp size={14} />
              <span>접기</span>
            </>
          ) : (
            <>
              <Play size={13} className="fill-current" />
              <span>영상 보기</span>
            </>
          )}
        </button>
      </div>

      {isOpen && (
        <div className="mt-3 sm:mt-4">
          <div
            className="relative mx-auto w-full overflow-hidden rounded-xl border border-neon/20 bg-[#070D19] select-none"
            style={{ WebkitTouchCallout: 'none' }}
            onContextMenu={blockContextMenu}
          >
            <video
              ref={videoRef}
              src={PROMO_SRC}
              poster={PROMO_POSTER}
              autoPlay={isPlayAllowed}
              muted={isMuted}
              loop
              playsInline
              controls
              preload="metadata"
              controlsList="nodownload noremoteplayback"
              disablePictureInPicture
              draggable={false}
              onContextMenu={blockContextMenu}
              className="block w-full aspect-video object-cover bg-[#070D19] select-none"
            >
              브라우저가 동영상 재생을 지원하지 않습니다. 아래 '무료 사주 바로 보기'로 이용해 주세요.
            </video>

            {/* 오른쪽 아래 작은 세로 창: 여성 AI 인사 영상 (실사 → 웹툰 연속 재생) */}
            <div
              className="pointer-events-none absolute bottom-2 right-2 z-10 w-[20%] max-w-20 sm:bottom-3 sm:right-3 sm:w-24 sm:max-w-none lg:w-28"
            >
              <video
                ref={aiHostRef}
                src={AI_HOST_SRC}
                autoPlay={isPlayAllowed}
                muted
                loop
                playsInline
                preload="metadata"
                controlsList="nodownload noremoteplayback"
                disablePictureInPicture
                draggable={false}
                onContextMenu={blockContextMenu}
                aria-label="여성 AI 인사 영상"
                className="block w-full aspect-[9/16] object-cover rounded-lg sm:rounded-xl bg-[#070D19] border border-amber-400/50 shadow-[0_10px_28px_rgba(0,0,0,0.6)] select-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setIsMuted((prev) => !prev)}
              aria-label={isMuted ? '소리 켜기' : '음소거'}
              title={isMuted ? '소리 켜기' : '음소거'}
              className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1.5 rounded-lg bg-[#070D19]/85 hover:bg-neon hover:text-bg-dark px-2.5 min-h-[32px] text-[11px] font-bold text-white border border-white/20 backdrop-blur-sm transition-colors cursor-pointer select-none"
            >
              {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
              <span>{isMuted ? '소리 켜기' : '음소거'}</span>
            </button>
          </div>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-text-light/60 leading-relaxed">
            <Volume2 size={12} className="shrink-0 text-neon" />
            <span>
              소리는 기본 음소거로 재생됩니다. 영상 오른쪽 위 '소리 켜기' 버튼을 누르면 소리를 들을 수 있어요.
            </span>
          </p>
        </div>
      )}
    </section>
  );
};

export default IntroPromoVideoCard;
