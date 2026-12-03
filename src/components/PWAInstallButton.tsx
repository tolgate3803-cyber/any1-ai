import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Smartphone, Share, PlusSquare, X, WifiOff, ExternalLink, ChevronDown } from 'lucide-react';
import AppIconStudioPanel from './AppIconStudioPanel';
import { useAppIconVersion } from '../utils/iconVersion';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall(externalDeferredPrompt?: any) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    externalDeferredPrompt || null
  );
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [inIframe, setInIframe] = useState(false);
  const [isDevHost, setIsDevHost] = useState(false);

  useEffect(() => {
    if (externalDeferredPrompt) {
      setDeferredPrompt(externalDeferredPrompt);
    }
  }, [externalDeferredPrompt]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const insideIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();
    setInIframe(insideIframe);
    const devHost = window.location.hostname.startsWith('ais-dev-');
    setIsDevHost(devHost);

    const fromAndroidApp = document.referrer?.startsWith('android-app://') || false;
    const matchesStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    const isTrueStandalone = matchesStandalone && !insideIframe && !fromAndroidApp && !devHost;
    setIsInstalled(isTrueStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (outcome === 'accepted') {
        setIsInstalled(true);
        return true;
      }
      return false;
    } catch {
      setDeferredPrompt(null);
      return false;
    }
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    inIframe,
    isDevHost,
    install
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500/95 px-3.5 py-2 text-xs font-bold text-[#070D19] shadow-xl">
      <WifiOff size={14} />
      <span>오프라인 모드 — 저장된 앱 화면을 사용 중입니다</span>
    </div>
  );
};

interface PWAInstallButtonProps {
  deferredPrompt?: any;
  compact?: boolean;
  isAdmin?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  deferredPrompt,
  compact = false,
  isAdmin = false
}) => {
  const iconVersion = useAppIconVersion();
  const { isInstallable, isInstalled, isIOS, inIframe, isDevHost, install } =
    usePWAInstall(deferredPrompt);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showBrowserGuide, setShowBrowserGuide] = useState(false);

  if (isInstalled && !isAdmin) {
    return null;
  }

  const publicAppUrl =
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-')
      ? window.location.href.replace('ais-dev-', 'ais-pre-')
      : typeof window !== 'undefined'
        ? window.location.href
        : '/';

  const handleClick = () => {
    setShowGuideModal(true);
  };

  const guideModal =
    showGuideModal && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
            onClick={() => setShowGuideModal(false)}
          >
            <div
              className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-[#0B1426] border border-neon/40 p-5 sm:p-6 shadow-2xl text-text-light space-y-4 my-auto custom-scrollbar"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={`/pwa-192x192.png?v=${iconVersion}`}
                    alt="ANY1 AI 앱 아이콘"
                    className="w-12 h-12 rounded-2xl border border-neon/40 shrink-0 object-cover bg-[#070D19]"
                  />
                  <div>
                  <h3 className="text-base font-black text-white">앱 아이콘 다운로드 · 직접 교체</h3>
                    <p className="text-[11px] text-text-light/70">
                      아이콘을 바로 받아 원하는 곳에 붙여넣거나, 내 그림으로 자유롭게 바꿀 수 있습니다.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  className="p-1.5 rounded-lg bg-[#070D19] text-text-light/60 hover:text-white cursor-pointer"
                  aria-label="닫기"
                >
                  <X size={16} />
                </button>
              </div>

              <AppIconStudioPanel compact isAdmin={isAdmin} />

              {isInstallable && !inIframe && !isDevHost && !isInstalled && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await install();
                    if (ok) setShowGuideModal(false);
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#070D19] font-extrabold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Smartphone size={14} />
                  <span>지금 홈 화면에 바로 설치하기</span>
                </button>
              )}

              <div className="rounded-xl border border-border-dark bg-[#070D19] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowBrowserGuide((prev) => !prev)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-bold text-text-light/85 hover:text-neon cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <Smartphone size={13} className="text-neon" />
                    크롬 / Safari 홈 화면 설치 안내 보기
                  </span>
                  <ChevronDown
                    size={14}
                    className={`transition-transform ${showBrowserGuide ? 'rotate-180' : ''}`}
                  />
                </button>

                {showBrowserGuide && (
                  <div className="px-4 pb-4 pt-1 space-y-3 border-t border-border-dark">
                    {(inIframe || isDevHost) && (
                      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/35 space-y-2 text-xs text-amber-100 leading-relaxed">
                        <div className="font-bold text-amber-300">
                          개발 미리보기(ais-dev)에서는 앱 자동 설치가 제한됩니다
                        </div>
                        <p className="text-[11px] text-amber-100/85">
                          오른쪽 위 공유/배포 후 아래 공개 주소(ais-pre)를 정식 Chrome으로 열어 설치하면 공식 아이콘으로 설치됩니다.
                        </p>
                        <a
                          href={publicAppUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#070D19] font-extrabold text-xs transition-colors"
                        >
                          <ExternalLink size={14} />
                          <span>공개 서비스 주소(ais-pre)로 열기</span>
                        </a>
                      </div>
                    )}

                    {isIOS ? (
                      <div className="space-y-2 text-xs text-text-light/85 leading-relaxed">
                        <p className="flex items-start gap-2">
                          <Share size={14} className="text-neon shrink-0 mt-0.5" />
                          <span>
                            1. Safari 도구모음의 <strong>공유(Share)</strong> 아이콘을 누르세요.
                          </span>
                        </p>
                        <p className="flex items-start gap-2">
                          <PlusSquare size={14} className="text-neon shrink-0 mt-0.5" />
                          <span>
                            2. 아래로 내려 <strong>홈 화면에 추가</strong> → <strong>추가</strong>를 누르세요.
                          </span>
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2 text-xs text-text-light/85 leading-relaxed">
                        <p>
                          1. 인앱 창([×] 닫기 표시)이라면 오른쪽 위 <strong>[⋮] → [Chrome에서 열기]</strong>로 여세요.
                        </p>
                        <p>
                          2. 정식 Chrome에서 <strong>[⋮] → [앱 설치]</strong> 또는 <strong>[홈 화면에 추가]</strong>를 누르면 설치됩니다.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold cursor-pointer transition-colors"
                >
                  닫기
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-2 text-xs' : 'px-2.5 sm:px-3 py-2 text-xs'
        }`}
        title="앱 아이콘 다운로드 · 변경 및 앱 설치"
      >
        <Download size={13} className="shrink-0" />
        <span>{isInstalled ? '앱 아이콘' : '앱 설치·아이콘'}</span>
      </button>

      {guideModal}
    </>
  );
};
