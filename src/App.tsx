import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import Sidebar from './components/Sidebar';
import FeatureCard from './components/FeatureCard';
import FeatureDetail from './components/FeatureDetail';
import AdminDashboard from './components/AdminDashboard';
import PlayStoreAssetDownloadCenter from './components/PlayStoreAssetDownloadCenter';
import TesterMatchHub from './components/TesterMatchHub';
import AppIconGuideModal from './components/AppIconGuideModal';
import AndroidBuildSyncGuideModal from './components/AndroidBuildSyncGuideModal';
import DailyFortuneView from './components/DailyFortuneView';
import TarotView from './components/TarotView';
import SajuAutoReportView from './components/SajuAutoReportView';
import AdBillboard from './components/AdBillboard';
import SiteMembershipCheckoutModal from './components/SiteMembershipCheckoutModal';
import HeroVideoModal, { HeroVideoData } from './components/HeroVideoModal';
import IntroPromoVideoCard from './components/IntroPromoVideoCard';
import { PWAInstallButton, OfflineIndicator } from './components/PWAInstallButton';
import sajuHeroShowcaseImg from './assets/images/saju_hero_showcase_1795837135613.jpg';
import tarotEditorialImg from './assets/images/tarot_editorial_color_1795960594765.jpg';
import { FEATURES, SIDEBAR_ITEMS } from './types';
import {
  fetchMembershipStatus,
  getMembershipHeaders,
  notifyMembershipChanged,
  setStoredAdminToken,
  setStoredMembershipOrderId,
  TrialStatus
} from './utils/membershipClient';
import { useAppIconVersion } from './utils/iconVersion';
import {
  Key,
  Shield,
  X,
  Eye,
  EyeOff,
  CheckCircle,
  AlertCircle,
  Cpu,
  Search,
  Sun,
  Sparkles,
  Home,
  Lock,
  Unlock,
  CreditCard,
  Crown,
  Volume2,
  VolumeX,
  Edit3,
  FileCheck2,
  Menu,
  Image as ImageIcon,
  Layers,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Mic2,
  Gift,
  Landmark,
  BookOpen,
  Copy,
  Check
} from 'lucide-react';

/**
 * 첫 화면 시즌 후킹 배너(2027 정미년 신년운세)에 표시할 D-day.
 * 달력상 새해(2027-01-01)까지 남은 날을 보여 주고, 새해가 지나면 다른 문구를 씁니다.
 */
function getNewYearDdayLabel(): string {
  const target = new Date('2027-01-01T00:00:00+09:00').getTime();
  const days = Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
  return days > 0 ? `D-${days}` : '신년운세 업데이트';
}

/**
 * 2026-12-12: 사장님이 직접 편집한 19초 소개 영상을 첫 화면 상단 카드(IntroPromoVideoCard)로 올리면서,
 * 예전 기본 홍보영상(/promo-any1-16x9.mp4)은 같은 화면에서 두 번 재생되지 않도록 대표 영상 칸에서 내렸습니다.
 * 관리자 화면에서 다른 영상·이미지를 올리면 올린 그대로 다시 보입니다.
 */
const RETIRED_HERO_MEDIA_URLS = new Set(['/promo-any1-16x9.mp4']);

function normalizeHeroVideo(video: HeroVideoData): HeroVideoData {
  if (video?.mediaUrl && RETIRED_HERO_MEDIA_URLS.has(video.mediaUrl)) {
    return { mediaType: 'none', mediaUrl: '', title: '' };
  }
  return video;
}

const CATEGORY_TABS = [
  { id: 'all', label: '전체' },
  { id: 'fortune', label: '사주·운세·궁합' },
  { id: 'media', label: '음성·요약·글쓰기' },
  { id: 'travel', label: '여행' },
  { id: 'business', label: '웹·개발' }
];

const VALID_VIEW_IDS = new Set([
  'dashboard',
  'daily-fortune',
  'tarot',
  'saju-auto-report',
  'admin-dashboard',
  'ad-board',
  'tester-hub',
  ...FEATURES.map((f) => f.id)
]);

/**
 * 검색·공유로 들어오는 경로형 주소(/saju, /today …)를 앱 화면으로 잇습니다.
 * 서버는 이 경로에 정적 랜딩 페이지를 보내지만, 이미 설치된 앱(PWA)이나
 * 이전 방문의 서비스워커 캐시가 앱 껍데기를 먼저 보여 주는 경우에도
 * 해당 기능 화면이 바로 열리게 합니다.
 */
const LANDING_PATH_TARGETS: Record<
  string,
  { viewId: string; tab?: 'compat'; query: string }
> = {
  '/saju': { viewId: 'saju', query: '/?feature=saju' },
  '/today': { viewId: 'daily-fortune', query: '/?feature=daily-fortune' },
  '/compat': {
    viewId: 'daily-fortune',
    tab: 'compat',
    query: '/?feature=daily-fortune&tab=compat'
  },
  '/tarot': { viewId: 'tarot', query: '/?feature=tarot' },
  '/2027': { viewId: 'saju', query: '/?feature=saju' }
};

function getLandingPathTarget(): { viewId: string; tab?: 'compat'; query: string } | null {
  if (typeof window === 'undefined') return null;
  const normalized = (window.location.pathname || '/').replace(/\/+$/, '').toLowerCase();
  return LANDING_PATH_TARGETS[normalized] || null;
}

function getInitialViewId(): string {
  if (typeof window === 'undefined') return 'dashboard';
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === 'true' || params.get('admin') === '1') {
      return 'admin-dashboard';
    }
    const queryFeature = (params.get('feature') || params.get('view') || '').trim();
    if (queryFeature && VALID_VIEW_IDS.has(queryFeature)) {
      return queryFeature;
    }
    const landingTarget = getLandingPathTarget();
    if (landingTarget && VALID_VIEW_IDS.has(landingTarget.viewId)) {
      return landingTarget.viewId;
    }
    const hashId = window.location.hash.replace(/^#/, '').trim();
    if (hashId === 'admin') {
      return 'admin-dashboard';
    }
    if (hashId === 'daily-fortune-compat' || hashId === 'compat') {
      return 'daily-fortune';
    }
    if (hashId && VALID_VIEW_IDS.has(hashId)) {
      return hashId;
    }
  } catch {
    // ignore URL read errors
  }
  return 'dashboard';
}

/** 공유 링크(?feature=daily-fortune&tab=compat)로 들어오면 궁합 탭을 바로 엽니다. */
function getInitialDailyTab(): 'daily' | 'compat' {
  if (typeof window === 'undefined') return 'daily';
  try {
    const params = new URLSearchParams(window.location.search);
    const tab = (params.get('tab') || '').trim().toLowerCase();
    if (tab === 'compat' || tab === 'compatibility' || tab === '궁합') {
      return 'compat';
    }
    if (getLandingPathTarget()?.tab === 'compat') {
      return 'compat';
    }
    const hashId = window.location.hash.replace(/^#/, '').trim();
    if (hashId === 'daily-fortune-compat' || hashId === 'compat') {
      return 'compat';
    }
  } catch {
    // ignore URL read errors
  }
  return 'daily';
}

/** 지인 공유 링크로 들어온 방문인지 확인합니다(?ref=share). */
function getShareEntryRef(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const candidate = ((params.get('ref') || params.get('utm_source') || '') as string)
      .trim()
      .toLowerCase();
    if (['share', 'kakao', 'kakaotalk', 'friend', '지인'].includes(candidate)) {
      return candidate;
    }
  } catch {
    // ignore URL read errors
  }
  return '';
}

/** 
 * 이 브라우저가 관리자·점검용인지 판별합니다(방문 통계에서 고객 수를 부풀리지 않게).
 * - #admin 화면(관리자 대시보드)을 열면 localStorage에 표시가 남아 계속 유지됩니다.
 */
const isInternalBrowser = (): boolean => {
  try {
    if (localStorage.getItem('any1_admin_device') === '1') return true;
  } catch {
    /* ignore */
  }
  try {
    const hash = (window.location.hash || '').replace(/^#\/?/, '').toLowerCase();
    if (hash.startsWith('admin')) return true;
    const params = new URLSearchParams(window.location.search);
    const adminParam = (params.get('admin') || '').toLowerCase();
    if (adminParam === '1' || adminParam === 'true') return true;
  } catch {
    /* ignore */
  }
  return false;
};

export default function App() {
  const iconVersion = useAppIconVersion();
  const [initialViewId] = useState<string>(() => getInitialViewId());
  const [activeId, setActiveId] = useState<string>(initialViewId);
  const [navHistory, setNavHistory] = useState<string[]>([initialViewId]);
  const [navIndex, setNavIndex] = useState<number>(0);
  const navStateRef = useRef<{ stack: string[]; index: number }>({
    stack: [initialViewId],
    index: 0
  });
  const modalHistoryPushedRef = useRef(false);
  const mainRef = useRef<HTMLElement | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);
  const [isIconGuideOpen, setIsIconGuideOpen] = useState(false);
  const [isBuildSyncGuideOpen, setIsBuildSyncGuideOpen] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentBanner, setPaymentBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isTesterHubUnlocked, setIsTesterHubUnlocked] = useState(false);
  const [isAdBoardUnlocked, setIsAdBoardUnlocked] = useState(false);
  const [verifiedAdminPassword, setVerifiedAdminPassword] = useState('');
  const [pendingLockTarget, setPendingLockTarget] = useState<'tester-hub' | 'ad-board' | null>(null);
  const [lockPasswordInput, setLockPasswordInput] = useState('');
  const [lockNeedsSetup, setLockNeedsSetup] = useState(false);
  const [lockAuthError, setLockAuthError] = useState('');
  const [lockAuthLoading, setLockAuthLoading] = useState(false);
  const [showLockPassword, setShowLockPassword] = useState(false);
  const [isSiteCheckoutOpen, setIsSiteCheckoutOpen] = useState(false);
  const [siteCheckoutInitialMode, setSiteCheckoutInitialMode] = useState<'checkout' | 'lookup' | 'admin'>('checkout');
  const [depositInfo, setDepositInfo] = useState({
    bankName: '농협',
    accountHolder: '김상술',
    accountNumber: '356-0508-3482-03',
    contactInfo: '010-2459-9811 / tolgate3803@gmail.com'
  });
  const [accountCopied, setAccountCopied] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<'exhausted' | 'voluntary' | null>(null);
  const [upgradeFeatureTitle, setUpgradeFeatureTitle] = useState<string | undefined>(undefined);
  const [trialStatus, setTrialStatus] = useState<TrialStatus>({
    hasWebDevPass: false,
    freeTrialLimit: 2,
    freeUsed: 0,
    freeRemaining: 2,
    membership: null
  });
  const [heroVideo, setHeroVideo] = useState<HeroVideoData>({
    mediaType: 'none',
    mediaUrl: '',
    title: ''
  });
  const [isHeroVideoModalOpen, setIsHeroVideoModalOpen] = useState(false);
  const [heroVideoMuted, setHeroVideoMuted] = useState(true);
  const [heroVideoError, setHeroVideoError] = useState(false);
  // 첫 화면 대표 영상(약 4.5MB)은 글자·버튼이 먼저 뜬 뒤에 재생해 첫 로딩을 가볍게 합니다.
  const [isHeroMediaAllowed, setIsHeroMediaAllowed] = useState(false);
  const [isTarotPreviewActive, setIsTarotPreviewActive] = useState(false);
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);
  const [activePromoScene, setActivePromoScene] = useState<0 | 1 | 2>(0);
  const [dailyFortuneTab, setDailyFortuneTab] = useState<'daily' | 'compat'>(() => getInitialDailyTab());
  const [shareEntryRef] = useState<string>(() => getShareEntryRef());
  const [isShareWelcomeClosed, setIsShareWelcomeClosed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const anyModalOpen = Boolean(
    isMobileMenuOpen ||
      isAuthModalOpen ||
      isAssetModalOpen ||
      isIconGuideOpen ||
      isBuildSyncGuideOpen ||
      pendingLockTarget ||
      isSiteCheckoutOpen ||
      isHeroVideoModalOpen
  );
  const anyModalOpenRef = useRef(anyModalOpen);
  anyModalOpenRef.current = anyModalOpen;

  const closeAllModals = useCallback(() => {
    setIsMobileMenuOpen(false);
    setIsAuthModalOpen(false);
    setIsAssetModalOpen(false);
    setIsIconGuideOpen(false);
    setIsBuildSyncGuideOpen(false);
    setPendingLockTarget(null);
    setIsSiteCheckoutOpen(false);
    setUpgradeReason(null);
    setUpgradeFeatureTitle(undefined);
    setIsHeroVideoModalOpen(false);
  }, []);

  // 경로형 주소(/saju 등)로 앱이 열린 경우, 새로고침·재방문에도 같은 화면이 유지되도록
  // 주소를 앱이 이해하는 ?feature= 형식으로 바꿔 둡니다.
  useEffect(() => {
    const target = getLandingPathTarget();
    if (!target) return;
    try {
      window.history.replaceState(
        window.history.state,
        '',
        `${target.query}${window.location.hash || ''}`
      );
    } catch {
      // 주소를 바꾸지 못해도 화면은 그대로 동작합니다.
    }
  }, []);

  // 대표 영상 자동 재생 지연: 네트워크 절약 모드·모션 최소화 설정이면 재생하지 않고 포스터만 보여줍니다.
  useEffect(() => {
    try {
      const nav: any = navigator;
      if (nav?.connection?.saveData) return;
      if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }
    } catch {
      // 설정을 읽지 못하면 기본 동작(지연 재생)으로 진행
    }
    const timer = window.setTimeout(() => setIsHeroMediaAllowed(true), 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!isHeroMediaAllowed) return;
    const el = heroVideoRef.current;
    if (!el) return;
    const played = el.play?.();
    if (played && typeof played.catch === 'function') {
      played.catch(() => {
        // 자동 재생이 막히면 포스터가 그대로 남습니다.
      });
    }
  }, [isHeroMediaAllowed, heroVideo.mediaUrl]);

  const scrollMainToTop = useCallback(() => {
    try {
      mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // ignore scroll errors
    }
  }, []);

  const buildHistoryUrl = (viewId: string) => {
    const base = window.location.pathname + window.location.search;
    return viewId === 'dashboard' ? base : `${base}#${viewId}`;
  };

  const navigateTo = useCallback(
    (nextId: string) => {
      if (!VALID_VIEW_IDS.has(nextId)) return;
      const { stack, index } = navStateRef.current;
      const currentId = stack[index];
      if (currentId === nextId) {
        if (modalHistoryPushedRef.current) {
          modalHistoryPushedRef.current = false;
          try {
            if (window.history.state?.any1Modal) {
              window.history.replaceState(
                { any1Nav: true, idx: index, activeId: currentId },
                '',
                buildHistoryUrl(currentId)
              );
            }
          } catch {
            // ignore history replace errors
          }
        }
        scrollMainToTop();
        return;
      }

      const trimmed = stack.slice(0, index + 1);
      const nextStack = [...trimmed, nextId];
      const nextIndex = nextStack.length - 1;
      navStateRef.current = { stack: nextStack, index: nextIndex };
      setNavHistory(nextStack);
      setNavIndex(nextIndex);
      setActiveId(nextId);

      try {
        const stateObj = { any1Nav: true, idx: nextIndex, activeId: nextId };
        const nextUrl = buildHistoryUrl(nextId);
        if (modalHistoryPushedRef.current || window.history.state?.any1Modal) {
          modalHistoryPushedRef.current = false;
          window.history.replaceState(stateObj, '', nextUrl);
        } else {
          window.history.pushState(stateObj, '', nextUrl);
        }
      } catch {
        // ignore history API errors
      }
      scrollMainToTop();
    },
    [scrollMainToTop]
  );

  const handleGoBack = useCallback(() => {
    const { stack, index } = navStateRef.current;
    if (index <= 0) return;
    const nextIndex = index - 1;
    const targetId = stack[nextIndex];
    navStateRef.current = { stack, index: nextIndex };
    setNavIndex(nextIndex);
    setActiveId(targetId);
    scrollMainToTop();
    try {
      if (window.history.state?.any1Nav || window.history.state?.any1Modal) {
        window.history.back();
      }
    } catch {
      // ignore history back errors
    }
  }, [scrollMainToTop]);

  const handleGoForward = useCallback(() => {
    const { stack, index } = navStateRef.current;
    if (index >= stack.length - 1) return;
    const nextIndex = index + 1;
    const targetId = stack[nextIndex];
    navStateRef.current = { stack, index: nextIndex };
    setNavIndex(nextIndex);
    setActiveId(targetId);
    scrollMainToTop();
    try {
      window.history.forward();
    } catch {
      // ignore history forward errors
    }
  }, [scrollMainToTop]);

  const canGoBack = navIndex > 0;
  const canGoForward = navIndex < navHistory.length - 1;

  // Sync open drawers/modals with browser history so mobile hardware Back closes overlays first
  useEffect(() => {
    if (anyModalOpen) {
      if (!modalHistoryPushedRef.current) {
        modalHistoryPushedRef.current = true;
        try {
          const { stack, index } = navStateRef.current;
          window.history.pushState(
            { any1Modal: true, baseIdx: index, baseId: stack[index] || 'dashboard' },
            ''
          );
        } catch {
          // ignore history push errors
        }
      }
    } else if (modalHistoryPushedRef.current) {
      modalHistoryPushedRef.current = false;
      try {
        if (window.history.state?.any1Modal) {
          window.history.back();
        }
      } catch {
        // ignore history back errors
      }
    }
  }, [anyModalOpen]);

  // Listen to browser / mobile hardware Back & Forward (popstate)
  useEffect(() => {
    try {
      if (!window.history.state?.any1Nav && !window.history.state?.any1Modal) {
        const { stack, index } = navStateRef.current;
        const currentId = stack[index] || 'dashboard';
        window.history.replaceState(
          { any1Nav: true, idx: index, activeId: currentId },
          '',
          buildHistoryUrl(currentId)
        );
      }
    } catch {
      // ignore history replace errors
    }

    const handlePopState = (event: PopStateEvent) => {
      if (anyModalOpenRef.current) {
        modalHistoryPushedRef.current = false;
        closeAllModals();
        return;
      }

      const state = event.state;
      if (state?.any1Nav && typeof state.idx === 'number') {
        const { stack } = navStateRef.current;
        if (state.idx >= 0 && state.idx < stack.length) {
          const targetId = stack[state.idx];
          navStateRef.current = { stack, index: state.idx };
          setNavIndex(state.idx);
          setActiveId(targetId);
          scrollMainToTop();
          return;
        }
        if (typeof state.activeId === 'string' && VALID_VIEW_IDS.has(state.activeId)) {
          const nextStack = [state.activeId];
          navStateRef.current = { stack: nextStack, index: 0 };
          setNavHistory(nextStack);
          setNavIndex(0);
          setActiveId(state.activeId);
          scrollMainToTop();
          return;
        }
      }

      const hashId = window.location.hash.replace(/^#/, '').trim();
      const fallbackId = hashId && VALID_VIEW_IDS.has(hashId) ? hashId : 'dashboard';
      const { stack, index } = navStateRef.current;
      if (index > 0 && stack[index - 1] === fallbackId) {
        const nextIndex = index - 1;
        navStateRef.current = { stack, index: nextIndex };
        setNavIndex(nextIndex);
        setActiveId(fallbackId);
        scrollMainToTop();
      } else if (stack[index] !== fallbackId) {
        const nextStack = [...stack.slice(0, index + 1), fallbackId];
        const nextIndex = nextStack.length - 1;
        navStateRef.current = { stack: nextStack, index: nextIndex };
        setNavHistory(nextStack);
        setNavIndex(nextIndex);
        setActiveId(fallbackId);
        scrollMainToTop();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [closeAllModals, scrollMainToTop]);

  useEffect(() => {
    let active = true;
    fetch('/api/hero-video')
      .then((res) => res.json())
      .then((data) => {
        if (active && data?.success && data.video) {
          setHeroVideo(normalizeHeroVideo(data.video));
          setHeroVideoError(false);
        }
      })
      .catch(() => {
        // Silent fallback
      });
    return () => {
      active = false;
    };
  }, []);

  // Sync visitor trial quota & active paid membership with server
  useEffect(() => {
    let active = true;
    const syncMembership = async () => {
      const next = await fetchMembershipStatus();
      if (active && next) {
        setTrialStatus(next);
      }
    };
    void syncMembership();

    const onTrial = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      setTrialStatus((prev) => ({
        ...prev,
        isAdmin: detail.isAdmin ?? prev.isAdmin,
        hasWebDevPass: detail.hasWebDevPass ?? prev.hasWebDevPass,
        freeTrialLimit: detail.freeTrialLimit ?? prev.freeTrialLimit,
        freeUsed: detail.freeUsed ?? prev.freeUsed,
        freeRemaining: detail.freeRemaining ?? prev.freeRemaining
      }));
    };
    const onMembership = () => {
      void syncMembership();
    };
    const onOpenUpgrade = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      setUpgradeReason(detail.reason === 'exhausted' ? 'exhausted' : 'voluntary');
      setUpgradeFeatureTitle(detail.featureTitle);
      setSiteCheckoutInitialMode(detail.reason === 'admin' ? 'admin' : 'checkout');
      setIsSiteCheckoutOpen(true);
    };

    window.addEventListener('any1:trial-updated', onTrial);
    window.addEventListener('any1:membership-changed', onMembership);
    window.addEventListener('any1:open-upgrade', onOpenUpgrade);
    return () => {
      active = false;
      window.removeEventListener('any1:trial-updated', onTrial);
      window.removeEventListener('any1:membership-changed', onMembership);
      window.removeEventListener('any1:open-upgrade', onOpenUpgrade);
    };
  }, []);

  // Catch PWA beforeinstallprompt event for 1-click install
  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);
  
  const isValidGeminiKeyFormat = (val: string) => /^AIza[0-9A-Za-z_-]{20,}$/.test(val.trim());

  // Load initial API key from localStorage (clean up non-AIza placeholders if accidentally saved)
  const [savedApiKey, setSavedApiKey] = useState(() => {
    const stored = localStorage.getItem('any1_custom_gemini_api_key') || '';
    if (stored && !/^AIza[0-9A-Za-z_-]{20,}$/.test(stored.trim())) {
      localStorage.removeItem('any1_custom_gemini_api_key');
      return '';
    }
    return stored.trim();
  });
  
  const [inputApiKey, setInputApiKey] = useState(savedApiKey);
  const [showKey, setShowKey] = useState(false);
  const [apiKeyError, setApiKeyError] = useState('');
  const [adminAiKeyConfigured, setAdminAiKeyConfigured] = useState(false);
  const [adminAiKeyMasked, setAdminAiKeyMasked] = useState('');
  const [adminAiKeySaving, setAdminAiKeySaving] = useState(false);

  // Keep input synchronized if saved key changes
  useEffect(() => {
    setInputApiKey(savedApiKey);
    setApiKeyError('');
  }, [savedApiKey]);

  useEffect(() => {
    if (!trialStatus.isAdmin) {
      setAdminAiKeyConfigured(false);
      setAdminAiKeyMasked('');
      return;
    }
    fetch('/api/admin/ai-config', { headers: getMembershipHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success) {
          setAdminAiKeyConfigured(Boolean(d.configured));
          setAdminAiKeyMasked(d.maskedKey || '');
        }
      })
      .catch(() => {});
  }, [trialStatus.isAdmin]);

  // 1. Initial visitor tracking trigger (once per session, hidden from customers)
  useEffect(() => {
    const hasLogged = sessionStorage.getItem('any1_session_logged');
    if (hasLogged) return;

    const getOrCreateVisitorId = () => {
      try {
        let vid = localStorage.getItem('any1_visitor_id');
        if (!vid || vid.length < 6) {
          vid =
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? crypto.randomUUID()
              : `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
          localStorage.setItem('any1_visitor_id', vid);
        }
        return vid;
      } catch {
        return '';
      }
    };

    const logVisit = async () => {
      try {
        await fetch('/api/admin/track-visit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            visitorId: getOrCreateVisitorId(),
            isSiteEntry: true,
            userAgent: navigator.userAgent,
            referrer: document.referrer || 'Direct',
            featureAccess: 'Dashboard Home (최초 방문)',
            isInternal: isInternalBrowser()
          })
        });
        sessionStorage.setItem('any1_session_logged', 'true');
      } catch (err) {
        // Silent catch to prevent console errors
      }
    };

    const timer = setTimeout(logVisit, 1000);
    return () => clearTimeout(timer);
  }, []);

  // Secret Admin Access via URL (?admin=true or ?admin=1) or hotkey (Ctrl+Shift+A) + Toss PG redirect handling
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);

      const tossStatus = params.get('tossStatus');
      if (tossStatus === 'success') {
        const paymentKey = params.get('paymentKey');
        const orderId = params.get('orderId');
        const amount = params.get('amount');
        const { stack, index } = navStateRef.current;
        const curr = stack[index] || 'dashboard';
        window.history.replaceState(
          { any1Nav: true, idx: index, activeId: curr },
          document.title,
          window.location.pathname + window.location.hash
        );

        if (paymentKey && orderId && amount) {
          fetch('/api/payments/toss-confirm', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paymentKey, orderId, amount: Number(amount) })
          })
            .then((r) => r.json().then((d) => ({ ok: r.ok, data: d })))
            .then(({ ok, data }) => {
              if (ok && data.success) {
                setStoredMembershipOrderId(orderId);
                notifyMembershipChanged();
                setPaymentBanner({
                  type: 'success',
                  message: `카드/PG 결제가 최종 승인되어 유료 이용권이 즉시 활성화되었습니다! (주문번호: ${orderId})`
                });
              } else {
                setPaymentBanner({
                  type: 'error',
                  message: data.error || 'PG 결제 승인 확인 중 오류가 발생했습니다.'
                });
              }
            })
            .catch(() => {
              setPaymentBanner({
                type: 'error',
                message: 'PG 결제 승인 서버 통신 중 오류가 발생했습니다.'
              });
            });
        }
      } else if (tossStatus === 'fail') {
        const failMsg = params.get('message') || '결제가 취소되었거나 실패했습니다.';
        const { stack, index } = navStateRef.current;
        const curr = stack[index] || 'dashboard';
        window.history.replaceState(
          { any1Nav: true, idx: index, activeId: curr },
          document.title,
          window.location.pathname + window.location.hash
        );
        setPaymentBanner({ type: 'error', message: failMsg });
      }
    } catch (e) {
      // Ignore if not supported
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.altKey) && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
        e.preventDefault();
        const { stack, index } = navStateRef.current;
        const current = stack[index] || 'dashboard';
        navigateTo(current === 'admin-dashboard' ? 'dashboard' : 'admin-dashboard');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigateTo]);

  // 2. Active feature tracking trigger on navigation
  useEffect(() => {
    if (activeId && activeId !== 'dashboard' && activeId !== 'admin-dashboard') {
      const activeF = FEATURES.find(f => f.id === activeId);
      if (activeF) {
        let visitorId = '';
        try {
          visitorId = localStorage.getItem('any1_visitor_id') || '';
        } catch {
          visitorId = '';
        }
        fetch('/api/admin/track-visit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            visitorId,
            isSiteEntry: false,
            featureAccess: `${activeF.title} (기능 화면 진입)`,
            referrer: 'Sidebar Navigation',
            isInternal: isInternalBrowser()
          })
        }).catch(err => console.warn(err));
      }
    }
  }, [activeId]);

  // Public deposit account shown in the footer bar (falls back to the defaults above)
  useEffect(() => {
    fetch('/api/payment-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const config = data?.paymentConfig;
        if (!config) return;
        setDepositInfo((prev) => ({
          bankName: config.bankName || prev.bankName,
          accountHolder: config.accountHolder || prev.accountHolder,
          accountNumber: config.accountNumber || prev.accountNumber,
          contactInfo: config.contactInfo || prev.contactInfo
        }));
      })
      .catch(() => {});
  }, []);

  const handleCopyAccount = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(depositInfo.accountNumber);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = depositInfo.accountNumber;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setAccountCopied(true);
      window.setTimeout(() => setAccountCopied(false), 2000);
    } catch {
      setAccountCopied(false);
    }
  };

  const openDepositCheckout = (mode: 'checkout' | 'lookup') => {
    setSiteCheckoutInitialMode(mode);
    setUpgradeReason(null);
    setUpgradeFeatureTitle(undefined);
    setIsSiteCheckoutOpen(true);
  };

  const activeFeature = FEATURES.find(f => f.id === activeId);

  const handleSaveKey = async () => {
    if (!trialStatus.isAdmin) return;
    const trimmed = inputApiKey.trim();
    if (trimmed && !isValidGeminiKeyFormat(trimmed)) {
      setApiKeyError('유효한 Gemini API 키는 "AIza"로 시작하는 25자 이상 문자열입니다.');
      return;
    }
    setAdminAiKeySaving(true);
    setApiKeyError('');
    try {
      const res = await fetch('/api/admin/ai-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getMembershipHeaders()
        },
        body: JSON.stringify({ apiKey: trimmed })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setApiKeyError(data?.error || '관리자 API 키 저장 중 오류가 발생했습니다.');
        return;
      }
      setAdminAiKeyConfigured(Boolean(data.configured));
      setAdminAiKeyMasked(data.maskedKey || '');
      if (trimmed) {
        localStorage.setItem('any1_custom_gemini_api_key', trimmed);
        setSavedApiKey(trimmed);
      } else {
        localStorage.removeItem('any1_custom_gemini_api_key');
        setSavedApiKey('');
      }
      setIsAuthModalOpen(false);
    } catch {
      setApiKeyError('서버와 통신하지 못했습니다.');
    } finally {
      setAdminAiKeySaving(false);
    }
  };

  const handleClearKey = async () => {
    if (!trialStatus.isAdmin) return;
    setAdminAiKeySaving(true);
    try {
      await fetch('/api/admin/ai-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getMembershipHeaders()
        },
        body: JSON.stringify({ apiKey: '' })
      });
    } catch {
      // ignore
    } finally {
      setAdminAiKeySaving(false);
    }
    localStorage.removeItem('any1_custom_gemini_api_key');
    setSavedApiKey('');
    setInputApiKey('');
    setAdminAiKeyConfigured(false);
    setAdminAiKeyMasked('');
    setApiKeyError('');
    setIsAuthModalOpen(false);
  };

  const handleOpenProtectedSection = async (target: 'tester-hub' | 'ad-board') => {
    if (target === 'tester-hub' && isTesterHubUnlocked) {
      navigateTo('tester-hub');
      return;
    }
    if (target === 'ad-board' && isAdBoardUnlocked) {
      navigateTo('ad-board');
      return;
    }
    setLockPasswordInput('');
    setLockAuthError('');
    setLockNeedsSetup(false);
    setShowLockPassword(false);
    setPendingLockTarget(target);
    try {
      const res = await fetch('/api/admin/auth-status');
      const data = await res.json();
      if (res.ok && data.needsSetup) {
        setLockNeedsSetup(true);
      }
    } catch {
      // ignore probe errors
    }
  };

  const handleVerifyProtectedPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingLockTarget) return;
    if (!lockPasswordInput.trim()) {
      setLockAuthError('비밀번호를 입력해 주세요.');
      return;
    }
    if (lockNeedsSetup && lockPasswordInput.trim().length < 6) {
      setLockAuthError('보안을 위해 최소 6자 이상의 비밀번호를 등록해 주세요.');
      return;
    }
    setLockAuthLoading(true);
    setLockAuthError('');
    try {
      const endpoint = lockNeedsSetup ? '/api/admin/setup-password' : '/api/admin/verify';
      const payload = lockNeedsSetup
        ? { newPassword: lockPasswordInput.trim() }
        : { password: lockPasswordInput };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const target = pendingLockTarget;
        if (data.token) {
          setStoredAdminToken(data.token);
        }
        setVerifiedAdminPassword(lockNeedsSetup ? lockPasswordInput.trim() : lockPasswordInput);
        setLockNeedsSetup(false);
        if (target === 'ad-board') {
          setIsAdBoardUnlocked(true);
        } else {
          setIsTesterHubUnlocked(true);
        }
        setPendingLockTarget(null);
        setLockPasswordInput('');
        navigateTo(target);
      } else {
        if (data.needsSetup) setLockNeedsSetup(true);
        setLockAuthError(data.error || '비밀번호가 일치하지 않습니다.');
      }
    } catch {
      setLockAuthError('서버와 통신하지 못했습니다.');
    } finally {
      setLockAuthLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-bg-dark font-sans text-text-light selection:bg-neon selection:text-bg-dark">
      <Sidebar activeId={activeId} onSelect={navigateTo} />

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.2 }}
              className="relative w-72 max-w-[82vw] h-full bg-[#060B16] border-r border-border-dark flex flex-col p-6 z-10 overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <img src={`/icon-192.png?v=${iconVersion}`} className="w-9 h-9 rounded-xl border border-neon/40 object-cover" alt="ANY1 AI" />
                  <span className="text-base font-extrabold tracking-tight text-white">ANY1 AI</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-2 text-text-light/60 hover:text-white cursor-pointer"
                  aria-label="메뉴 닫기"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="mb-4">
                <PWAInstallButton deferredPrompt={deferredPrompt} />
              </div>
              <nav className="space-y-1 flex-grow">
                {SIDEBAR_ITEMS.map((item) => {
                  const isActive = activeId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        navigateTo(item.id);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-neon text-bg-dark font-bold'
                          : 'text-text-light/75 hover:text-neon hover:bg-white/[0.04]'
                      }`}
                    >
                      <item.icon size={15} className="shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="pt-4 mt-4 border-t border-border-dark flex flex-col gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <a
                    href="/privacy.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-text-light/55 hover:text-neon underline"
                  >
                    개인정보처리방침
                  </a>
                  <span className="text-text-light/20">|</span>
                  <a
                    href="/terms.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-text-light/55 hover:text-neon underline"
                  >
                    이용약관 · 환불안내
                  </a>
                </div>
                <span className="text-text-light/35 text-[10px]">문의: tolgate3803@gmail.com</span>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
      
      <main ref={mainRef} className="flex-grow flex flex-col min-h-screen overflow-y-auto">
        {/* Header */}
        <header className="h-16 border-b border-border-dark bg-[#070D19]/95 backdrop-blur-md sticky top-0 z-20 flex items-center justify-between px-3 sm:px-8 lg:px-10 gap-2">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden p-2 text-text-light/80 hover:text-neon border border-border-dark rounded-lg cursor-pointer shrink-0"
              aria-label="전체 메뉴 열기"
            >
              <Menu size={16} />
            </button>
            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className="flex items-center gap-1.5 sm:gap-2 text-sm sm:text-base font-extrabold tracking-tight text-white hover:text-neon transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <img
                src={`/icon-192.png?v=${iconVersion}`}
                alt="ANY1 AI"
                className="lg:hidden w-7 h-7 rounded-lg border border-neon/40 object-cover shrink-0"
              />
              <span>ANY1 AI</span>
            </button>

            {/* Universal Back & Forward Buttons on Every Page */}
            <div
              className={`${activeId === 'dashboard' ? 'hidden sm:flex' : 'flex'} items-center gap-1 ml-0.5 sm:ml-1 shrink-0`}
              role="group"
              aria-label="이전·다음 페이지 이동"
            >
              <button
                type="button"
                onClick={handleGoBack}
                disabled={!canGoBack}
                title="뒤로가기 (이전 화면)"
                aria-label="뒤로가기"
                className={`p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-colors shrink-0 ${
                  canGoBack
                    ? 'bg-[#0D172B] hover:bg-[#13213D] text-white hover:text-neon border-border-dark hover:border-neon/50 cursor-pointer'
                    : 'bg-[#09101E] text-text-light/25 border-border-dark/60 cursor-not-allowed'
                }`}
              >
                <ChevronLeft size={15} />
                <span className="hidden xl:inline">뒤로</span>
              </button>
              <button
                type="button"
                onClick={handleGoForward}
                disabled={!canGoForward}
                title="앞으로가기 (다음 화면)"
                aria-label="앞으로가기"
                className={`hidden sm:flex p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border text-xs font-semibold items-center gap-1 transition-colors shrink-0 ${
                  canGoForward
                    ? 'bg-[#0D172B] hover:bg-[#13213D] text-white hover:text-neon border-border-dark hover:border-neon/50 cursor-pointer'
                    : 'bg-[#09101E] text-text-light/25 border-border-dark/60 cursor-not-allowed'
                }`}
              >
                <span className="hidden xl:inline">앞으로</span>
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          <div className="flex gap-2 text-xs font-semibold items-center shrink-0 min-w-0">
            {activeId !== 'dashboard' && (
              <button
                type="button"
                onClick={() => navigateTo('dashboard')}
                className="px-2.5 sm:px-3 py-2 text-text-light/85 hover:text-neon bg-[#0D172B] border border-border-dark hover:border-neon/45 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Home size={13} />
                <span className="hidden sm:inline">홈</span>
              </button>
            )}
            <PWAInstallButton deferredPrompt={deferredPrompt} isAdmin={Boolean(trialStatus.isAdmin)} />
            <button
              type="button"
              onClick={() => {
                setDailyFortuneTab('daily');
                navigateTo('daily-fortune');
              }}
              className="hidden md:flex px-3 py-2 bg-[#0D172B] hover:bg-[#13213D] text-neon border border-neon/35 rounded-lg transition-colors items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sun size={13} />
              <span>오늘의 운세</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setUpgradeReason('voluntary');
                setUpgradeFeatureTitle(undefined);
                setSiteCheckoutInitialMode(
                  trialStatus.isAdmin
                    ? 'admin'
                    : trialStatus.membership?.active
                      ? 'lookup'
                      : 'checkout'
                );
                setIsSiteCheckoutOpen(true);
              }}
              className={`px-3 sm:px-3.5 py-2 border rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 font-bold ${
                trialStatus.isAdmin
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-400/45'
                  : trialStatus.membership?.active
                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/40'
                    : 'bg-neon hover:bg-[#f2d488] text-bg-dark border-neon'
              }`}
            >
              {trialStatus.isAdmin ? (
                <Shield size={13} />
              ) : trialStatus.membership?.active ? (
                <Crown size={13} />
              ) : (
                <CreditCard size={13} />
              )}
              <span className="hidden sm:inline">
                {trialStatus.isAdmin
                  ? '관리자 프리 (무제한)'
                  : trialStatus.membership?.active
                    ? '이용권 활성 중'
                    : `이용권 결제 · 무료 ${trialStatus.freeRemaining}회`}
              </span>
              <span className="sm:hidden">
                {trialStatus.isAdmin
                  ? '관리자'
                  : trialStatus.membership?.active
                    ? '이용권'
                    : `무료 ${trialStatus.freeRemaining}회`}
              </span>
            </button>
            {trialStatus.isAdmin && activeId !== 'admin-dashboard' && (
              <button
                type="button"
                onClick={() => navigateTo('admin-dashboard')}
                className="hidden sm:flex px-3 py-2 bg-[#0D172B] hover:bg-[#13213D] text-neon border border-neon/35 rounded-lg transition-colors items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Shield size={13} />
                <span>관리자 콘솔</span>
              </button>
            )}
          </div>
        </header>
 
        {/* Payment Redirect Result Banner */}
        {paymentBanner && (
          <div
            className={`mx-6 mt-4 px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
              paymentBanner.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                : 'bg-red-500/15 border-red-500/40 text-red-200'
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              {paymentBanner.type === 'success' ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
              <span>{paymentBanner.message}</span>
            </div>
            <button
              onClick={() => setPaymentBanner(null)}
              className="text-white/60 hover:text-white cursor-pointer"
              aria-label="배너 닫기"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* 지인 공유 링크(?ref=share)로 들어온 방문자 환영 안내 */}
        {shareEntryRef && !isShareWelcomeClosed && (
          <div className="mx-4 sm:mx-6 mt-4 rounded-xl border border-neon/35 bg-gradient-to-r from-neon/15 via-amber-400/[0.08] to-transparent px-3.5 py-3 flex items-start sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-neon/15 border border-neon/40 flex items-center justify-center text-neon shrink-0">
                <Gift size={15} />
              </span>
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs sm:text-[13px] font-black text-white">지인이 보낸 링크로 오셨어요!</p>
                <p className="text-[11px] sm:text-xs text-text-light/75 leading-relaxed">
                  회원가입·결제 없이 생년월일만 넣으면 <strong className="text-neon">오늘의 운세</strong>와{' '}
                  <strong className="text-neon">2인 궁합</strong>을 바로 무료로 볼 수 있어요.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {activeId !== 'daily-fortune' && (
                <button
                  type="button"
                  onClick={() => navigateTo('daily-fortune')}
                  className="min-h-[34px] px-3 rounded-lg bg-neon hover:bg-[#f2d488] text-bg-dark text-[11px] font-extrabold transition-colors flex items-center gap-1 cursor-pointer"
                >
                  무료로 보기
                  <ArrowRight size={12} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsShareWelcomeClosed(true)}
                className="p-1.5 text-text-light/50 hover:text-white cursor-pointer"
                aria-label="공유 안내 닫기"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Content Area */}
        <div className="flex-grow flex flex-col">
          <AnimatePresence mode="wait">
            {activeId === 'dashboard' ? (
              <motion.div
                key="dashboard"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col flex-1"
              >
                {/* Hero Section: Deep Navy & Champagne Gold Editorial Split */}
                <section className="navy-gold-hero px-6 sm:px-10 py-8 sm:py-12 border-b border-border-dark">
                  {/* 2027 정미년 신년운세 시즌 후킹 배너 (첫 화면 최상단) */}
                  <div className="max-w-7xl mx-auto mb-6 sm:mb-8">
                    <button
                      type="button"
                      onClick={() => navigateTo('saju')}
                      className="group relative w-full overflow-hidden rounded-2xl border border-neon/55 bg-gradient-to-r from-[#2A2109] via-[#162034] to-[#0B1426] px-4 sm:px-6 py-3.5 sm:py-4 text-left transition-all hover:border-neon hover:shadow-[0_10px_30px_rgba(230,194,109,0.18)] cursor-pointer"
                    >
                      <span className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-neon/20 blur-2xl" />
                      <span className="relative flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
                        <span className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 rounded-full bg-neon text-bg-dark px-2.5 py-1 text-[10px] sm:text-[11px] font-black tracking-tight shrink-0">
                            <Sparkles size={11} /> 2027 정미년
                          </span>
                          <span className="text-[13px] sm:text-base font-black text-white leading-snug">
                            2027년 신년운세, 지금 미리 보기
                          </span>
                          <span className="inline-flex items-center rounded-md border border-neon/40 bg-neon/10 px-1.5 py-0.5 text-[10px] sm:text-[11px] font-black text-neon tabular-nums">
                            {getNewYearDdayLabel()}
                          </span>
                        </span>
                        <span className="text-[11px] sm:text-xs text-text-light/75 leading-relaxed sm:flex-1">
                          내 사주에 새해 세운이 어떻게 들어오는지, 생년월일만 넣으면 무료로 바로 확인할 수 있어요.
                        </span>
                        <span className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-neon group-hover:bg-[#f2d488] text-bg-dark px-4 min-h-[42px] text-xs sm:text-[13px] font-extrabold shrink-0 transition-colors">
                          무료 사주 바로 보기
                          <ArrowRight size={14} />
                        </span>
                      </span>
                    </button>
                  </div>

                  {/* 첫 화면 상단: 사장님이 직접 편집한 ojust.kr 소개 영상(19초) */}
                  <IntroPromoVideoCard />

                  <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                    {/* Left Column: Headline, Value Copy & Action Controls */}
                    <div className="lg:col-span-7 flex flex-col justify-between gap-6">
                      <div className="space-y-5">
                        <p className="text-xs sm:text-[13px] font-semibold text-neon tracking-wide">
                          천문 만세력 정밀 사주 · AI 타로 리딩 · 프리미엄 라이프 스튜디오
                        </p>

                        <h1
                          className="font-serif font-bold text-white leading-[1.18] tracking-tight"
                          style={{
                            fontSize: 'clamp(2rem, 3.8vw, 3.25rem)',
                            textWrap: 'balance'
                          }}
                        >
                          타고난 사주와 오늘의 흐름,
                          <br />
                          <span className="text-neon">가장 우아하고 정확하게</span>
                        </h1>

                        <p className="text-text-light/75 text-sm sm:text-base max-w-xl leading-relaxed">
                          한국 표준시 기반 정통 만세력과 사주 분석부터 직관 타로 카드, 6부 장문 PDF 사주 리포트, AI 성우 낭독까지 한 곳에서 바로 경험해 보세요.
                        </p>

                        {/* Primary & Secondary Action Row */}
                        <div className="flex flex-wrap gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => navigateTo('saju')}
                            className="min-h-[44px] px-6 py-3 bg-neon hover:bg-[#f2d488] text-bg-dark font-extrabold text-xs sm:text-sm rounded-xl transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 shadow-[0_8px_24px_rgba(230,194,109,0.22)]"
                          >
                            <Sparkles size={15} />
                            <span>내 정밀 사주 바로 보기</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDailyFortuneTab('daily');
                              navigateTo('daily-fortune');
                            }}
                            className="min-h-[44px] px-5 py-3 bg-[#0D172B] hover:bg-[#13213D] text-white border border-border-dark hover:border-neon/50 font-bold text-xs sm:text-sm rounded-xl transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Sun size={15} className="text-neon" />
                            <span>오늘의 운세 &amp; 궁합 (무료)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => navigateTo('saju-auto-report')}
                            className="min-h-[44px] px-5 py-3 bg-[#0D172B] hover:bg-[#13213D] text-neon border border-neon/40 hover:border-neon font-bold text-xs sm:text-sm rounded-xl transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <FileCheck2 size={15} />
                            <span>AI 사주 자동 리포트 (PDF)</span>
                          </button>
                        </div>

                        {/* Secondary Account & Payment Links */}
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setUpgradeReason('voluntary');
                              setUpgradeFeatureTitle(undefined);
                              setSiteCheckoutInitialMode('checkout');
                              setIsSiteCheckoutOpen(true);
                            }}
                            className="min-h-[40px] px-4 py-2 bg-[#111D35] hover:bg-[#162646] text-neon border border-neon/30 font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <CreditCard size={13} />
                            <span>유료 이용권 · 카드/계좌결제</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setUpgradeReason(null);
                              setUpgradeFeatureTitle(undefined);
                              setSiteCheckoutInitialMode('lookup');
                              setIsSiteCheckoutOpen(true);
                            }}
                            className="min-h-[40px] px-4 py-2 bg-[#0D172B] hover:bg-[#13213D] text-text-light/85 border border-border-dark font-semibold text-xs rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Search size={13} className="text-neon" />
                            <span>결제 · 이용권 조회</span>
                          </button>
                          {trialStatus.isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setUpgradeReason('voluntary');
                                setUpgradeFeatureTitle(undefined);
                                setSiteCheckoutInitialMode('admin');
                                setIsSiteCheckoutOpen(true);
                              }}
                              className="min-h-[40px] px-4 py-2 bg-[#0D172B] hover:bg-[#13213D] text-emerald-300 border border-emerald-500/30 font-semibold text-xs rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <Shield size={13} />
                              <span>관리자 프리 적용 중</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Bottom Left: Clean 4-Pillar Saju Monitor Strip (Inspired by YouTube Studio Aesthetic) */}
                      <div className="space-y-3 pt-2">
                        <div className="bg-[#0B1426] border border-border-dark rounded-xl p-4 sm:p-5">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <span className="text-xs font-bold text-white">
                              정밀 사주팔자 · 4주 8자 실시간 분석 예시
                            </span>
                            <button
                              type="button"
                              onClick={() => navigateTo('saju-auto-report')}
                              className="text-xs font-semibold text-neon hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <span>내 사주표 뽑아보기</span>
                              <ArrowRight size={13} />
                            </button>
                          </div>
                          <div className="grid grid-cols-4 gap-2 sm:gap-3 text-center">
                            {[
                              { label: '시주 (時柱)', stem: '壬', branch: '寅', kr: '임인' },
                              { label: '일주 (日柱)', stem: '庚', branch: '戌', kr: '경술' },
                              { label: '월주 (月柱)', stem: '己', branch: '亥', kr: '기해' },
                              { label: '년주 (年柱)', stem: '丙', branch: '午', kr: '병오' }
                            ].map((pillar) => (
                              <button
                                key={pillar.label}
                                type="button"
                                onClick={() => navigateTo('saju')}
                                className="bg-[#070D19] hover:bg-[#101C35] border border-border-dark hover:border-neon/60 rounded-lg py-2.5 px-2 transition-colors cursor-pointer"
                              >
                                <div className="text-[10px] font-medium text-text-light/55 mb-1">
                                  {pillar.label}
                                </div>
                                <div className="font-serif text-lg sm:text-xl font-bold text-neon leading-tight">
                                  {pillar.stem}{pillar.branch}
                                </div>
                                <div className="text-[11px] text-text-light/70 mt-0.5 tabular-nums">
                                  {pillar.kr}
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>

                        <p className="text-xs text-text-light/60 leading-relaxed">
                          <span className="text-emerald-300 font-semibold">상시 무료</span> 오늘의 운세·궁합
                          <span className="mx-1.5 text-text-light/25">·</span>
                          <span className="text-emerald-300 font-semibold">무료(일 5회)</span> 글쓰기·여행
                          <span className="mx-1.5 text-text-light/25">·</span>
                          <span className="text-neon font-semibold">통합 2회 무료</span> 사주·타로·작명·관상·AI 성우
                          <span className="mx-1.5 text-text-light/25">·</span>
                          <span className="text-amber-300 font-semibold">5만 원 전용</span> 웹 제작 도우미
                          {trialStatus.isAdmin ? (
                            <span className="text-emerald-300 font-semibold ml-2">
                              (관리자 무제한 적용 중)
                            </span>
                          ) : (
                            !trialStatus.membership?.active && (
                              <span className="text-white font-semibold ml-2 tabular-nums">
                                (남은 무료 체험 {trialStatus.freeRemaining}/{trialStatus.freeTrialLimit}회)
                              </span>
                            )
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Right Column: Replaceable 16:9 Showcase Image/Video + Tarot Editorial Card */}
                    <div className="lg:col-span-5 flex flex-col justify-between gap-4">
                      {/* 1. Replaceable Main Visual Showcase Space */}
                      <div className="relative w-full aspect-video rounded-2xl border border-neon/35 bg-[#0B1426] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.55)] group">
                        {heroVideo.mediaUrl && !heroVideoError ? (
                          (() => {
                            const ytMatch = heroVideo.mediaUrl.match(
                              /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/i
                            );
                            const ytId = ytMatch?.[1] || null;
                            if (ytId) {
                              return (
                                <iframe
                                  key={heroVideo.mediaUrl}
                                  src={`https://www.youtube.com/embed/${ytId}?autoplay=1&mute=1&loop=1&playlist=${ytId}&playsinline=1&rel=0`}
                                  title={heroVideo.title || 'ANY1 AI 대표 미디어'}
                                  className="w-full h-full"
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                  allowFullScreen
                                />
                              );
                            }
                            if (heroVideo.mediaType === 'image') {
                              return (
                                <img
                                  key={heroVideo.mediaUrl}
                                  src={heroVideo.mediaUrl}
                                  alt={heroVideo.title || 'ANY1 AI 사주 타로 대표 이미지'}
                                  referrerPolicy="no-referrer"
                                  onError={() => setHeroVideoError(true)}
                                  className="w-full h-full object-cover"
                                />
                              );
                            }
                            // 첫 프레임을 포스터로 먼저 보여 주고, 영상 데이터는 뒤에 받습니다.
                            return (
                              <video
                                key={heroVideo.mediaUrl}
                                ref={heroVideoRef}
                                src={heroVideo.mediaUrl}
                                poster={
                                  heroVideo.mediaUrl === '/promo-any1-16x9.mp4'
                                    ? '/promo-any1-16x9-poster.jpg'
                                    : undefined
                                }
                                autoPlay={isHeroMediaAllowed}
                                loop
                                muted={heroVideoMuted}
                                playsInline
                                preload="none"
                                onLoadedData={() => setHeroVideoError(false)}
                                onError={() => setHeroVideoError(true)}
                                onTimeUpdate={(e) => {
                                  const v = e.currentTarget;
                                  if (!v.duration || Number.isNaN(v.duration)) return;
                                  const ratio = v.currentTime / v.duration;
                                  const nextScene: 0 | 1 | 2 =
                                    ratio < 0.333 ? 0 : ratio < 0.667 ? 1 : 2;
                                  setActivePromoScene((prev) => (prev === nextScene ? prev : nextScene));
                                }}
                                className="w-full h-full object-cover"
                              />
                            );
                          })()
                        ) : (
                          <img
                            src={sajuHeroShowcaseImg}
                            alt="ANY1 AI 정밀 만세력 및 천문 나침반 쇼케이스"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                          />
                        )}

                        {/* Interactive Video Click Hotspot matching the visible promo slide */}
                        {heroVideo.mediaUrl && !heroVideoError && heroVideo.mediaType === 'video' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (activePromoScene === 1) {
                                setDailyFortuneTab('compat');
                                navigateTo('daily-fortune');
                              } else if (activePromoScene === 2) {
                                navigateTo('tts');
                              } else {
                                navigateTo('saju');
                              }
                            }}
                            aria-label={
                              activePromoScene === 1
                                ? '우리 궁합 카톡 공유 카드 바로가기'
                                : activePromoScene === 2
                                  ? 'AI 보이스 스튜디오 바로가기'
                                  : '무료로 지금 바로 정밀 사주 보기'
                            }
                            className="absolute inset-0 z-[5] cursor-pointer bg-transparent focus:outline-none"
                          />
                        )}

                        {/* Scrim & Bottom Editorial Caption for Images; dynamic scene CTA for Video */}
                        {heroVideo.mediaUrl && !heroVideoError && heroVideo.mediaType === 'video' ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (activePromoScene === 1) {
                                setDailyFortuneTab('compat');
                                navigateTo('daily-fortune');
                              } else if (activePromoScene === 2) {
                                navigateTo('tts');
                              } else {
                                navigateTo('saju');
                              }
                            }}
                            className="absolute bottom-3 right-3 px-3.5 py-2 bg-neon/95 hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl shadow-lg transition-colors cursor-pointer whitespace-nowrap z-10 flex items-center gap-1"
                          >
                            <span>
                              {activePromoScene === 1
                                ? '카톡 공유 카드'
                                : activePromoScene === 2
                                  ? 'AI 보이스 시작'
                                  : '무료로 지금 바로 보기'}
                            </span>
                            <ArrowRight size={12} />
                          </button>
                        ) : heroVideo.mediaType !== 'youtube' && (
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#050A14]/95 via-[#050A14]/55 to-transparent px-4 sm:px-5 pt-10 pb-4 flex items-end justify-between gap-3 pointer-events-none">
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold text-neon truncate">
                                {heroVideo.title || '천문 만세력 & AI 사주 분석 스튜디오'}
                              </div>
                              <div className="text-xs sm:text-sm font-bold text-white truncate mt-0.5">
                                생년월일시 입력으로 10초 만에 6부 종합 리포트 확인
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => navigateTo('saju')}
                              className="pointer-events-auto px-3.5 py-2 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              사주 시작
                            </button>
                          </div>
                        )}

                        {/* Mute Toggle when custom video */}
                        {heroVideo.mediaUrl && !heroVideoError && heroVideo.mediaType === 'video' && (
                          <button
                            type="button"
                            onClick={() => setHeroVideoMuted((prev) => !prev)}
                            title={heroVideoMuted ? '소리 켜기' : '음소거'}
                            aria-label={heroVideoMuted ? '소리 켜기' : '음소거'}
                            className="absolute top-3 left-3 p-2 rounded-lg bg-[#070D19]/80 hover:bg-neon hover:text-bg-dark text-white border border-white/15 backdrop-blur-sm transition-colors cursor-pointer z-10"
                          >
                            {heroVideoMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                          </button>
                        )}

                        {/* Admin 1-Click Image/Video Swap Trigger (only shown when signed in as Admin) */}
                        {trialStatus.isAdmin && (
                          <button
                            type="button"
                            onClick={() => setIsHeroVideoModalOpen(true)}
                            title="대표 이미지·영상 교체 (관리자 전용)"
                            aria-label="대표 이미지·영상 교체"
                            className="absolute top-3 right-3 px-3 py-1.5 rounded-lg bg-[#070D19]/85 hover:bg-neon hover:text-bg-dark text-white/90 border border-white/15 backdrop-blur-sm text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer z-10"
                          >
                            {verifiedAdminPassword ? <Edit3 size={12} /> : <ImageIcon size={12} className="text-neon" />}
                            <span>이미지·영상 교체</span>
                          </button>
                        )}
                      </div>

                      {/* 1-B. Interactive Promo Quick-Action Strip (Free View / Kakao Share Card / AI Voice) */}
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => navigateTo('saju')}
                          className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-[11px] sm:text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                            activePromoScene === 0
                              ? 'bg-neon text-bg-dark border-neon shadow-[0_6px_18px_rgba(230,194,109,0.25)]'
                              : 'bg-[#0B1426] hover:bg-[#111E38] text-white border-border-dark hover:border-neon/50'
                          }`}
                        >
                          <Sparkles size={13} className="shrink-0" />
                          <span className="truncate">무료로 지금 바로 보기</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDailyFortuneTab('compat');
                            navigateTo('daily-fortune');
                          }}
                          className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-[11px] sm:text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                            activePromoScene === 1
                              ? 'bg-[#FEE500] text-[#191919] border-[#FEE500] shadow-[0_6px_18px_rgba(254,229,0,0.22)]'
                              : 'bg-[#0B1426] hover:bg-[#111E38] text-[#FEE500] border-[#FEE500]/35 hover:border-[#FEE500]'
                          }`}
                        >
                          <MessageCircle size={13} className="shrink-0" />
                          <span className="truncate">카톡 공유 카드</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigateTo('tts')}
                          className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-[11px] sm:text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                            activePromoScene === 2
                              ? 'bg-neon text-bg-dark border-neon shadow-[0_6px_18px_rgba(230,194,109,0.25)]'
                              : 'bg-[#0B1426] hover:bg-[#111E38] text-neon border-neon/35 hover:border-neon'
                          }`}
                        >
                          <Mic2 size={13} className="shrink-0" />
                          <span className="truncate">AI 보이스</span>
                        </button>
                      </div>

                      {/* 2. Tarot Spotlight Editorial Card (Animated Tarot Showcase Video) */}
                      <button
                        type="button"
                        onClick={() => navigateTo('tarot')}
                        onMouseEnter={() => setIsTarotPreviewActive(true)}
                        onFocus={() => setIsTarotPreviewActive(true)}
                        className="w-full bg-[#0B1426] hover:bg-[#101C35] border border-border-dark hover:border-neon/65 rounded-2xl p-3.5 sm:p-4 flex items-center gap-4 text-left transition-all group cursor-pointer"
                      >
                        <div className="w-32 sm:w-40 aspect-video rounded-xl overflow-hidden border border-neon/25 bg-[#070D19] shrink-0">
                          {/* 약 5.7MB 영상: 첫 화면에서는 포스터만 보여 주고, 마우스를 올리거나 포커스할 때만 받아 옵니다. */}
                          <video
                            src={isTarotPreviewActive ? '/tarot-showcase.mp4' : undefined}
                            poster={tarotEditorialImg}
                            autoPlay={isTarotPreviewActive}
                            loop
                            muted
                            playsInline
                            preload="none"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                        <div className="min-w-0 flex-grow space-y-1">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-neon">
                            <Layers size={12} />
                            <span>직관 타로 · 78장 아카이브</span>
                          </div>
                          <h2 className="text-sm sm:text-base font-bold text-white group-hover:text-neon transition-colors truncate">
                            오늘의 타로 카드 직접 뽑기
                          </h2>
                          <p className="text-xs text-text-light/65 line-clamp-2 leading-relaxed">
                            연애·속마음·이직·금전 고민을 떠올리고 카드를 뽑아 쉬운 현대어로 바로 풀이받으세요.
                          </p>
                        </div>
                        <ArrowRight size={16} className="text-neon shrink-0 group-hover:translate-x-0.5 transition-transform" />
                      </button>
                    </div>
                  </div>
                </section>

                {/* Category Filter and Quick Search Controls */}
                <div className="px-6 sm:px-10 py-5 border-b border-border-dark bg-[#091121] flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
                  {/* Category Filter Tabs */}
                  <div className="flex flex-wrap gap-2 items-center">
                    {CATEGORY_TABS.map((tab) => {
                      const count = tab.id === 'all' 
                        ? FEATURES.length 
                        : FEATURES.filter(f => f.category === tab.id).length;
                      const isActive = selectedCategory === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSelectedCategory(tab.id)}
                          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center gap-2 border cursor-pointer whitespace-nowrap shrink-0 ${
                            isActive
                              ? 'bg-neon text-bg-dark border-neon font-bold'
                              : 'bg-[#0D172B] text-text-light/70 border-border-dark hover:border-neon/45 hover:text-white'
                          }`}
                        >
                          <span>{tab.label}</span>
                          <span className={`text-[11px] font-mono tabular-nums ${
                            isActive ? 'text-bg-dark/80' : 'text-text-light/45'
                          }`}>
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Search Bar */}
                  <div className="relative min-w-[240px] max-w-xs">
                    <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-light/40" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="사주, 타로, 음성 기능 검색..."
                      className="w-full bg-[#070D19] border border-border-dark pl-9 pr-8 py-2 text-xs text-text-light placeholder:text-text-light/35 outline-none focus:border-neon rounded-lg"
                    />
                    {searchQuery && (
                      <button 
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-text-light/45 hover:text-neon cursor-pointer"
                        aria-label="검색어 지우기"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {/* Feature Cards Grid */}
                {(() => {
                  const filtered = FEATURES.filter(feature => {
                    const matchesCat = 
                      selectedCategory === 'all' 
                        ? true 
                        : feature.category === selectedCategory;

                    const matchesSearch = 
                      searchQuery.trim() === ''
                        ? true
                        : (
                            feature.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            feature.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            feature.suggestions.some(s => s.toLowerCase().includes(searchQuery.toLowerCase()))
                          );

                    return matchesCat && matchesSearch;
                  });

                  if (filtered.length === 0) {
                    return (
                      <div className="p-16 text-center border-b border-border-dark">
                        <p className="text-text-light/55 text-sm mb-4">
                          검색어 "{searchQuery}"에 해당하는 기능이 없습니다.
                        </p>
                        <button
                          type="button"
                          onClick={() => { setSelectedCategory('all'); setSearchQuery(''); }}
                          className="px-4 py-2 bg-neon text-bg-dark text-xs font-bold rounded-lg hover:bg-[#f2d488] transition-colors cursor-pointer"
                        >
                          전체 기능 보기
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className="px-6 sm:px-10 py-8 border-b border-border-dark">
                      <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                        {filtered.map((feature) => (
                          <FeatureCard 
                            key={feature.id}
                            feature={feature} 
                            onClick={(id) => navigateTo(id)} 
                          />
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Deposit Account Bar */}
                <div className="mt-auto border-t border-border-dark bg-[#0B1426] px-6 sm:px-10 py-5">
                  <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-10">
                    <div className="min-w-0 lg:flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-neon whitespace-nowrap">
                          <Landmark size={13} /> 무통장 입금 계좌
                        </span>
                        <span className="text-xs sm:text-sm font-extrabold text-neon tabular-nums break-all">
                          {depositInfo.bankName} (예금주: {depositInfo.accountHolder}) {depositInfo.accountNumber}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyAccount}
                        className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border-dark bg-[#070D19] hover:border-neon/50 hover:text-neon text-[11px] font-bold text-text-light/75 transition-colors cursor-pointer"
                        aria-label="입금 계좌번호 복사"
                      >
                        {accountCopied ? <Check size={12} className="text-neon" /> : <Copy size={12} />}
                        <span>{accountCopied ? '복사됨' : '계좌 복사'}</span>
                      </button>
                    </div>
                    <div className="min-w-0 lg:flex-1 flex flex-col sm:flex-row sm:items-center lg:justify-end gap-3">
                      <span className="text-[11px] sm:text-xs text-text-light/60">
                        입금 문의: <span className="text-text-light/85 font-semibold break-all">{depositInfo.contactInfo}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => openDepositCheckout('checkout')}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        이용권 신청 · 입금 확인 <ArrowRight size={12} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* 사주 공부 추천 링크 (쿠팡 파트너스) */}
                <div className="border-t border-border-dark bg-[#060B16] px-6 sm:px-10 py-4">
                  <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center gap-2 lg:gap-5 text-[11px] sm:text-xs">
                    <span className="flex items-center gap-1.5 font-bold text-text-light/70 whitespace-nowrap">
                      <BookOpen size={13} className="text-neon" /> 사주 공부에 도움되는 책
                    </span>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <a href="https://link.coupang.com/a/jnLxkAmYCW" target="_blank" rel="noopener noreferrer nofollow sponsored" className="text-neon/85 hover:text-neon underline underline-offset-4 transition-colors">보기 쉬운 사주 만세력</a>
                      <span className="text-text-light/20">·</span>
                      <a href="https://link.coupang.com/a/jnLzojv3Qr" target="_blank" rel="noopener noreferrer nofollow sponsored" className="text-neon/85 hover:text-neon underline underline-offset-4 transition-colors">혼자 시작하는 사주명리 공부</a>
                      <span className="text-text-light/20">·</span>
                      <a href="https://link.coupang.com/a/jnLBuXdCSW" target="_blank" rel="noopener noreferrer nofollow sponsored" className="text-neon/85 hover:text-neon underline underline-offset-4 transition-colors">2027 위클리 다이어리</a>
                    </div>
                    <span className="text-text-light/40 lg:ml-auto">이 링크는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.</span>
                  </div>
                </div>

                {/* Quiet Footer */}
                <footer className="py-6 border-t border-border-dark flex flex-col sm:flex-row items-center justify-between gap-4 px-6 sm:px-10 text-xs text-text-light/45 bg-[#060B16]">
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-text-light/70">ANY1 AI</span>
                    <span>&copy; 2026 All rights reserved.</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                    <a 
                      href="/privacy.html" 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="text-neon/85 hover:text-neon underline underline-offset-4 transition-colors"
                    >
                      개인정보처리방침
                    </a>
                    <span className="text-text-light/20">|</span>
                    <a
                      href="/terms.html"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-neon/85 hover:text-neon underline underline-offset-4 transition-colors"
                    >
                      이용약관 · 환불안내
                    </a>
                    <span className="text-text-light/20">|</span>
                    <span>문의: tolgate3803@gmail.com</span>
                  </div>
                </footer>
              </motion.div>
            ) : activeId === 'ad-board' ? (
              <motion.div
                key="ad-board"
                initial={{ opacity: 0, scale: 0.99 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.01 }}
                className="p-6 sm:p-10 flex-grow"
              >
                {isAdBoardUnlocked ? (
                  <div className="space-y-4">
                    <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
                      <span className="text-[11px] font-bold text-neon flex items-center gap-1.5">
                        <Unlock size={12} />
                        <span>관리자 전용 비공개 페이지</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAdBoardUnlocked(false);
                          navigateTo('dashboard');
                        }}
                        className="px-3 py-1.5 text-[11px] font-bold text-text-light/70 hover:text-neon border border-border-dark hover:border-neon/40 rounded-lg flex items-center gap-1.5 cursor-pointer"
                      >
                        <Lock size={11} />
                        <span>다시 잠그기</span>
                      </button>
                    </div>
                    <AdBillboard
                      mode="page"
                      adminPassword={verifiedAdminPassword}
                      onBackToDashboard={() => navigateTo('dashboard')}
                    />
                  </div>
                ) : (
                  <div className="max-w-md mx-auto my-auto p-6 w-full">
                    <div className="bg-[#0B1426] border border-border-dark rounded-2xl p-6 text-center space-y-4">
                      <div className="w-12 h-12 rounded-xl bg-neon/10 border border-neon/40 flex items-center justify-center text-neon mx-auto">
                        <Lock size={20} />
                      </div>
                      <h2 className="text-base font-black text-white">관리자 전용 비공개 페이지입니다</h2>
                      <p className="text-xs text-text-light/60">
                        비밀번호를 입력해야 광고판 · 홍보 영상 관리 페이지를 열람할 수 있습니다.
                      </p>
                      <div className="flex gap-2 justify-center pt-1">
                        <button
                          type="button"
                          onClick={() => navigateTo('dashboard')}
                          className="px-4 py-2 border border-border-dark text-xs font-bold text-text-light/70 hover:text-white rounded-lg cursor-pointer"
                        >
                          홈으로 돌아가기
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenProtectedSection('ad-board')}
                          className="px-4 py-2 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl cursor-pointer transition-colors"
                        >
                          비밀번호 입력하기
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            ) : activeId === 'daily-fortune' ? (
              <motion.div
                key="daily-fortune"
                initial={{ opacity: 0, scale: 0.99 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.01 }}
                className="p-6 sm:p-10 flex-grow"
              >
                <DailyFortuneView
                  onOpenFullSaju={() => navigateTo('saju')}
                  initialTab={dailyFortuneTab}
                />
              </motion.div>
            ) : activeId === 'tarot' ? (
              <motion.div
                key="tarot"
                initial={{ opacity: 0, scale: 0.99 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.01 }}
                className="p-6 sm:p-10 flex-grow"
              >
                <TarotView
                  onBackToDashboard={() => navigateTo('dashboard')}
                  customApiKey={trialStatus.isAdmin ? savedApiKey : ''}
                />
              </motion.div>
            ) : activeId === 'saju-auto-report' ? (
              <motion.div
                key="saju-auto-report"
                initial={{ opacity: 0, scale: 0.99 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.01 }}
                className="p-6 sm:p-10 flex-grow"
              >
                <SajuAutoReportView
                  onBackToDashboard={() => navigateTo('dashboard')}
                  customApiKey={trialStatus.isAdmin ? savedApiKey : ''}
                />
              </motion.div>
            ) : activeId === 'tester-hub' ? (
              <motion.div
                key="tester-hub"
                initial={{ opacity: 0, scale: 0.99 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.01 }}
                className="flex-grow flex flex-col"
              >
                {isTesterHubUnlocked ? (
                  <>
                    <div className="px-6 sm:px-10 pt-4 flex items-center justify-between gap-3">
                      <span className="text-[11px] font-bold text-neon flex items-center gap-1.5">
                        <Unlock size={12} />
                        <span>관리자 전용 비공개 페이지</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsTesterHubUnlocked(false);
                          navigateTo('dashboard');
                        }}
                        className="px-3 py-1.5 text-[11px] font-bold text-text-light/70 hover:text-neon border border-border-dark hover:border-neon/40 rounded-lg flex items-center gap-1.5 cursor-pointer"
                      >
                        <Lock size={11} />
                        <span>다시 잠그기</span>
                      </button>
                    </div>
                    <TesterMatchHub
                      onBackToDashboard={() => navigateTo('dashboard')}
                      onOpenBuildSyncGuide={() => setIsBuildSyncGuideOpen(true)}
                    />
                  </>
                ) : (
                  <div className="max-w-md mx-auto my-auto p-6 w-full">
                    <div className="bg-[#0B1426] border border-border-dark rounded-2xl p-6 text-center space-y-4">
                      <div className="w-12 h-12 rounded-xl bg-neon/10 border border-neon/40 flex items-center justify-center text-neon mx-auto">
                        <Lock size={20} />
                      </div>
                      <h2 className="text-base font-black text-white">관리자 전용 비공개 페이지입니다</h2>
                      <p className="text-xs text-text-light/60">
                        비밀번호를 입력해야 테스터 매칭 마이페이지(품앗이)를 열람할 수 있습니다.
                      </p>
                      <div className="flex gap-2 justify-center pt-1">
                        <button
                          type="button"
                          onClick={() => navigateTo('dashboard')}
                          className="px-4 py-2 border border-border-dark text-xs font-bold text-text-light/70 hover:text-white rounded-lg cursor-pointer"
                        >
                          홈으로 돌아가기
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenProtectedSection('tester-hub')}
                          className="px-4 py-2 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl cursor-pointer transition-colors"
                        >
                          비밀번호 입력하기
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            ) : activeId === 'admin-dashboard' ? (
              <motion.div
                key="admin"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.02 }}
                className="p-6 md:p-10 flex-grow"
              >
                <AdminDashboard
                  onBack={() => navigateTo('dashboard')}
                  onOpenIconGuide={() => setIsIconGuideOpen(true)}
                  onOpenBuildSync={() => setIsBuildSyncGuideOpen(true)}
                  onOpenAssets={() => setIsAssetModalOpen(true)}
                  onOpenAiKeyModal={() => setIsAuthModalOpen(true)}
                  onOpenTesterHub={() => {
                    setIsTesterHubUnlocked(true);
                    navigateTo('tester-hub');
                  }}
                  onOpenHeroVideo={(verifiedPass) => {
                    if (verifiedPass) setVerifiedAdminPassword(verifiedPass);
                    setIsHeroVideoModalOpen(true);
                  }}
                />
              </motion.div>
            ) : (
              <motion.div
                key="detail"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.02 }}
                className="p-10 flex-grow"
              >
                {activeFeature && (
                  <FeatureDetail 
                    featureId={activeFeature.id}
                    title={activeFeature.title}
                    description={activeFeature.description}
                    suggestions={activeFeature.suggestions}
                    customApiKey={trialStatus.isAdmin ? savedApiKey : ''}
                    onApiKeyChange={(key) => {
                      if (!trialStatus.isAdmin) return;
                      const trimmed = (key || '').trim();
                      if (trimmed && isValidGeminiKeyFormat(trimmed)) {
                        localStorage.setItem('any1_custom_gemini_api_key', trimmed);
                        setSavedApiKey(trimmed);
                      } else {
                        localStorage.removeItem('any1_custom_gemini_api_key');
                        setSavedApiKey('');
                      }
                    }}
                  />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Authorize Settings Modal */}
      <AnimatePresence>
        {isAuthModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAuthModalOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-md"
            />

            {/* Modal Box */}
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-lg bg-[#0B1426] border border-border-dark p-6 sm:p-7 rounded-2xl shadow-2xl z-10 font-sans"
            >
              <div className="flex justify-between items-start mb-6">
                <div>
                  <span className="text-[11px] text-neon uppercase tracking-widest font-bold flex items-center gap-1.5 mb-1">
                    <Shield size={12} /> 관리자 전용 AI 엔진 설정
                  </span>
                  <h3 className="text-lg font-extrabold text-white tracking-tight">
                    {trialStatus.isAdmin ? '서버 Gemini API 키 관리 (관리자 전용)' : '관리자 인증이 필요합니다'}
                  </h3>
                </div>
                <button 
                  onClick={() => setIsAuthModalOpen(false)}
                  className="text-text-light/50 hover:text-neon transition-colors p-1.5 rounded-lg hover:bg-white/5 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {!trialStatus.isAdmin ? (
                <div className="space-y-5 font-sans">
                  <div className="p-5 border border-amber-400/30 bg-amber-400/5 rounded-xl text-center space-y-3">
                    <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-300 mx-auto">
                      <Lock size={20} />
                    </div>
                    <h4 className="text-sm font-black text-white">
                      API 키 설정은 관리자만 접근할 수 있습니다
                    </h4>
                    <p className="text-xs text-text-light/70 leading-relaxed">
                      일반 방문자는 개인 API 키를 등록하거나 결제를 우회할 수 없습니다. 관리자 비밀번호 인증 후 서버 AI 키를 등록하면 모든 유료·체험 이용자에게 자동으로 적용됩니다.
                    </p>
                  </div>
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => setIsAuthModalOpen(false)}
                      className="flex-1 py-3 border border-border-dark text-text-light/70 hover:text-white text-xs font-bold rounded-lg cursor-pointer"
                    >
                      닫기
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAuthModalOpen(false);
                        setUpgradeReason('voluntary');
                        setUpgradeFeatureTitle(undefined);
                        setSiteCheckoutInitialMode('admin');
                        setIsSiteCheckoutOpen(true);
                      }}
                      className="flex-1 py-3 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Shield size={14} />
                      <span>관리자 비밀번호 인증</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Status Indicator */}
                  <div className="mb-6 p-4 border border-border-dark bg-[#070D19] rounded-xl text-xs space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-text-light/55 font-bold">현재 연결 상태</span>
                      {adminAiKeyConfigured || savedApiKey ? (
                        <span className="text-[11px] px-2.5 py-0.5 bg-neon/15 border border-neon/30 text-neon font-bold rounded-lg flex items-center gap-1">
                          <Cpu size={11} /> 관리자 서버 키 활성화됨 {adminAiKeyMasked ? `(${adminAiKeyMasked})` : ''}
                        </span>
                      ) : (
                        <span className="text-[11px] px-2.5 py-0.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold rounded-lg flex items-center gap-1">
                          <CheckCircle size={11} /> 기본 AI 서비스 가동 중
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-text-light/70 leading-relaxed">
                      관리자 계정으로 인증되었습니다. 아래에 서버용 Gemini API 키를 저장하시면 방문자 브라우저에 키를 노출하지 않고도 전체 유료·체험 고객에게 실시간 Gemini AI가 작동합니다.
                    </p>
                  </div>

                  {/* Input section */}
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-text-light/70 flex items-center justify-between">
                        <span>Admin Server Gemini API Key</span>
                        <a 
                          href="https://aistudio.google.com/app/apikey" 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="text-neon hover:underline text-[11px]"
                        >
                          Google AI Studio에서 키 발급 ↗
                        </a>
                      </label>
                      <div className="relative">
                        <input
                          type={showKey ? 'text' : 'password'}
                          value={inputApiKey}
                          onChange={(e) => {
                            setInputApiKey(e.target.value);
                            if (apiKeyError) setApiKeyError('');
                          }}
                          placeholder="AIzaSy... (관리자 전용 서버 보관)"
                          className="w-full bg-[#070D19] border border-border-dark px-4 py-3 text-xs text-white placeholder:text-text-light/25 outline-none focus:border-neon font-mono rounded-xl pr-12"
                        />
                        <button
                          type="button"
                          onClick={() => setShowKey(!showKey)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-text-light/35 hover:text-neon transition-colors cursor-pointer"
                        >
                          {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                      {apiKeyError && (
                        <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                          {apiKeyError}
                        </div>
                      )}
                    </div>

                    <div className="p-3.5 border border-emerald-500/25 bg-emerald-500/[0.05] text-[11px] text-emerald-200/85 leading-relaxed rounded-xl space-y-1">
                      <div className="font-bold flex items-center gap-1.5 text-xs">
                        <Shield size={12} className="shrink-0" /> 관리자 전용 서버 보안 보관 안내
                      </div>
                      <p>
                        저장된 키는 서버 내부 설정에만 안전하게 보관되며 일반 방문자에게 절대 노출되지 않습니다. 방문자는 전체 서비스 통합 무료 2회 체험 후 유료 이용권 결제를 통해서만 이용할 수 있습니다.
                      </p>
                    </div>

                    {/* Buttons */}
                    <div className="flex gap-3 pt-2">
                      {(savedApiKey || adminAiKeyConfigured) && (
                        <button
                          type="button"
                          disabled={adminAiKeySaving}
                          onClick={handleClearKey}
                          className="flex-1 py-3 border border-red-500/25 text-red-400 hover:bg-red-500/10 text-xs font-bold transition-all rounded-xl cursor-pointer disabled:opacity-50"
                        >
                          키 초기화
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={adminAiKeySaving}
                        onClick={handleSaveKey}
                        className="flex-1 py-3 bg-neon text-bg-dark hover:bg-[#f2d488] text-xs font-extrabold transition-all rounded-xl cursor-pointer disabled:opacity-50"
                      >
                        {adminAiKeySaving ? '저장 중...' : '저장하고 활성화'}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Play Store Assets Download Modal */}
      <AnimatePresence>
        {isAssetModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
            {/* Backdrop */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAssetModalOpen(false)}
              className="fixed inset-0 bg-black/85 backdrop-blur-md"
            />

            {/* Modal Box */}
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-[#0B1426] border border-border-dark p-6 sm:p-8 rounded-2xl shadow-2xl z-10 custom-scrollbar my-auto"
            >
              <div className="flex justify-between items-start mb-6 pb-4 border-b border-border-dark">
                <div>
                  <span className="text-[11px] text-neon uppercase tracking-widest font-bold flex items-center gap-1.5 mb-1">
                    <Shield size={12} /> Google Play Console Asset Package
                  </span>
                  <h3 className="text-xl font-extrabold text-white tracking-tight">
                    구글 플레이 스토어 필수 그래픽 에셋 다운로드 센터
                  </h3>
                </div>
                <button 
                  onClick={() => setIsAssetModalOpen(false)}
                  className="text-text-light/50 hover:text-neon transition-colors p-2 bg-white/5 hover:bg-white/10 rounded-lg"
                >
                  <X size={20} />
                </button>
              </div>

              <PlayStoreAssetDownloadCenter onClose={() => setIsAssetModalOpen(false)} isModal={true} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* App Icon Alignment Guide Modal */}
      <AppIconGuideModal
        isOpen={isIconGuideOpen}
        onClose={() => setIsIconGuideOpen(false)}
        deferredPrompt={deferredPrompt}
        isAdmin={Boolean(trialStatus.isAdmin)}
      />

      {/* Android Studio & Play Console Build Sync Guide Modal */}
      <AndroidBuildSyncGuideModal
        isOpen={isBuildSyncGuideOpen}
        onClose={() => setIsBuildSyncGuideOpen(false)}
      />

      {/* Hidden Private Section Password Modal (광고판 / 품앗이) */}
      <AnimatePresence>
        {pendingLockTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPendingLockTarget(null)}
              className="fixed inset-0 bg-black/80 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="relative w-full max-w-sm bg-[#0B1426] border border-border-dark p-6 rounded-2xl shadow-2xl z-10 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-neon/10 border border-neon/40 flex items-center justify-center text-neon shrink-0">
                    <Lock size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-white">
                      {lockNeedsSetup ? '관리자 초기 비밀번호 등록' : '비공개 관리자 인증'}
                    </h3>
                    <p className="text-[11px] text-text-light/55 mt-0.5">
                      {lockNeedsSetup
                        ? '서버 초기화로 등록된 비밀번호가 없습니다. 사용할 새 비밀번호(6자 이상)를 등록하세요.'
                        : pendingLockTarget === 'ad-board'
                          ? '광고판 · 홍보 영상 관리 입장 비밀번호 입력'
                          : '테스터 매칭 마이페이지(품앗이) 입장 비밀번호 입력'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingLockTarget(null)}
                  className="text-text-light/50 hover:text-white p-1 rounded-lg cursor-pointer"
                  aria-label="닫기"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleVerifyProtectedPassword} className="space-y-4">
                <div className="relative">
                  <input
                    type={showLockPassword ? 'text' : 'password'}
                    autoFocus
                    value={lockPasswordInput}
                    onChange={(e) => setLockPasswordInput(e.target.value)}
                    placeholder={lockNeedsSetup ? '새 관리자 비밀번호 입력 (6자 이상)' : '관리자 비밀번호 입력'}
                    className="w-full bg-[#070D19] border border-border-dark focus:border-neon px-3.5 py-2.5 pr-10 text-sm text-white rounded-xl outline-none font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLockPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-light/50 hover:text-neon cursor-pointer"
                    aria-label="비밀번호 표시 전환"
                  >
                    {showLockPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>

                {lockAuthError && (
                  <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
                    <AlertCircle size={14} className="shrink-0" />
                    <span>{lockAuthError}</span>
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingLockTarget(null)}
                    className="flex-1 py-2.5 border border-border-dark text-xs font-bold text-text-light/70 hover:text-white rounded-lg cursor-pointer"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={lockAuthLoading}
                    className="flex-1 py-2.5 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Unlock size={13} />
                    <span>{lockAuthLoading ? '확인 중...' : '입장하기'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Site Visitor Paid Membership Checkout Modal */}
      <SiteMembershipCheckoutModal
        isOpen={isSiteCheckoutOpen}
        onClose={() => {
          setIsSiteCheckoutOpen(false);
          setUpgradeReason(null);
          setUpgradeFeatureTitle(undefined);
        }}
        initialMode={siteCheckoutInitialMode}
        upgradeReason={upgradeReason}
        upgradeFeatureTitle={upgradeFeatureTitle}
      />

      {/* Hero Video Showcase Editor Modal */}
      <HeroVideoModal
        isOpen={isHeroVideoModalOpen}
        onClose={() => setIsHeroVideoModalOpen(false)}
        currentVideo={heroVideo}
        initialAdminPassword={verifiedAdminPassword}
        onSaved={(nextVideo, verifiedPass) => {
          setHeroVideo(nextVideo);
          setHeroVideoError(false);
          if (verifiedPass) setVerifiedAdminPassword(verifiedPass);
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
