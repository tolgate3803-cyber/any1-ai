import { useState, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  CreditCard,
  FileCheck2,
  FolderHeart,
  Lock,
  Loader2,
  Megaphone,
  Printer,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
  Unlock
} from 'lucide-react';
import {
  getMembershipHeaders,
  notifyTrialUpdated,
  openUpgradeCheckout
} from '../utils/membershipClient';
import { buildFeatureShareUrl, copyTextToClipboard, shareContentToKakaoOrClipboard } from '../utils/shareClient';

interface SajuAutoReportViewProps {
  onBackToDashboard?: () => void;
  customApiKey?: string;
}

type ReportProductId = 'comprehensive' | 'wealth' | 'love';

interface ReportProduct {
  id: ReportProductId;
  title: string;
  subtitle: string;
  badge: string;
  chaptersCount: number;
  highlightChapters: { title: string; teaser: string }[];
}

const REPORT_PRODUCTS: ReportProduct[] = [
  {
    id: 'comprehensive',
    title: '2026~2027 종합 인생·대운 리포트',
    subtitle: '평생 명식·10년 대운·재물·직업·삼재·월별 캘린더 총망라',
    badge: '가장 인기 · 6부 구성',
    chaptersCount: 6,
    highlightChapters: [
      { title: '2부 · 향후 10년 대운 흐름과 인생 황금기', teaser: '언제 치고 나가고 언제 지켜야 손해를 피하는지 정확한 연도와 나이 구간 분석' },
      { title: '3부 · 재물·직장·사업 터지는 타이밍', teaser: '내 사주에 돈이 들어오는 구조(정재/편재/식상)와 수익이 커지는 직업·부업 방식' },
      { title: '4부 · 귀인 인연·연애·삼재 완벽 예방책', teaser: '나를 돕는 귀인의 특징과 조심해야 할 사람·시기, 현실적인 삼재 비책' },
      { title: '5부 · 향후 12개월 월별 운세 흐름표', teaser: '달마다 좋은 날·조심할 날을 한눈에 정리한 실전 일정 가이드' },
      { title: '6부 · 나만을 위한 현실 개운 액션 플랜', teaser: '당장 내일부터 바꿀 색상·방위·습관·금전 관리 실천 리스트' }
    ]
  },
  {
    id: 'wealth',
    title: '재물·사업·이직 타이밍 집중 리포트',
    subtitle: '돈 모이는 그릇 크기, 직장 vs 사업 적성, 계약·투자 승부처',
    badge: '직장·사업가 추천 · 6부',
    chaptersCount: 6,
    highlightChapters: [
      { title: '2부 · 내 사주의 재물 그릇과 돈 새는 구멍', teaser: '돈이 모였다가 빠지는 원인과 통장 잔고를 지키는 사주적 기준' },
      { title: '3부 · 직장 유지 vs 이직·창업 적합도', teaser: '조직 생활과 독립 사업 중 어디서 크게 발복하는지 정밀 비교' },
      { title: '4부 · 대박 타이밍과 문서·계약 운', teaser: '부동산·투자·창업·이직 결단을 내리기 가장 좋은 시즌과 피할 달' },
      { title: '5부 · 월별 현금흐름 & 비즈니스 리스크', teaser: '매출·지출 관리와 동업·보증 주의 구간 안내' },
      { title: '6부 · 재물운을 키우는 공간·습관 처방', teaser: '책상 방위, 지갑·소품 컬러, 실무 파트너 유형 추천' }
    ]
  },
  {
    id: 'love',
    title: '연애·결혼·속마음 궁합 리포트',
    subtitle: '타고난 애정운·배우자 복·상대방과 오행 궁합·재회 타이밍',
    badge: '연애·궁합 특화 · 6부',
    chaptersCount: 6,
    highlightChapters: [
      { title: '2부 · 내 사주의 연애 스타일과 끌리는 인연', teaser: '내가 반복해서 만나는 사람 유형과 진짜 행복해지는 배우자 상' },
      { title: '3부 · 2인 오행·합충 정밀 궁합 풀이', teaser: '서로 부족한 기운을 채워주는지, 갈등 포인트는 무엇인지 해부' },
      { title: '4부 · 애정운 상승 시기와 만남·결혼 골든타임', teaser: '새로운 인연이 다가오거나 관계가 깊어지는 핵심 계절' },
      { title: '5부 · 다툼 줄이는 대화법 & 관계 처방', teaser: '상대방의 일간 성향에 맞춘 1:1 배려와 화해 노하우' },
      { title: '6부 · 12개월 애정 흐름 & 개운 팁', teaser: '월별 데이트·고백·중요한 약속 잡기 좋은 타이밍' }
    ]
  }
];

interface PillarInfo {
  label: string;
  heavenlyStem: string;
  heavenlyStemTenGod: string;
  earthlyBranch: string;
  earthlyBranchTenGod: string;
  hiddenStems?: string[];
}

interface PreviewData {
  customerName: string;
  productId: ReportProductId;
  sajuChart: {
    profile?: {
      solarDate?: string;
      lunarDate?: string;
      gender?: string;
    };
    pillars: PillarInfo[];
    elements: { wood: number; fire: number; earth: number; metal: number; water: number };
    daeunStartAge: number;
    daeunList: Array<{ age: number; heavenlyStem: string; earthlyBranch: string; isActive?: boolean }>;
  };
  samjae: { status: string; years: string; remedy: string };
  dayPillarKorean: string;
  missingElementKorean: string;
  strongElementKorean: string;
  freePreview: {
    headline: string;
    personalitySummary: string;
    yearHighlight: string;
  };
}

interface SavedReportRecord {
  id: string;
  createdAt: string;
  customerName: string;
  productTitle: string;
  birthSummary: string;
  dayPillarKorean: string;
  fullMarkdown: string;
}

const REPORT_ARCHIVE_KEY = 'any1_saju_auto_reports_v1';

const MARKETING_THEMES = [
  '2026~2027 대운 바뀌는 사주 특징',
  '돈이 끊이지 않고 들어오는 재물 사주 3가지',
  '삼재 기간에 절대 조심해야 할 현실 습관',
  '헤어진 사람 다시 연락 오는 연애운 타이밍',
  '지금 퇴사·이직해도 되는지 사주로 확인하는 법'
];

function safeParseJson(raw: string): any {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export default function SajuAutoReportView({
  onBackToDashboard,
  customApiKey = ''
}: SajuAutoReportViewProps) {
  const [activeTab, setActiveTab] = useState<'funnel' | 'marketing'>('funnel');

  // Step 1: Form & Product Selection
  const [productId, setProductId] = useState<ReportProductId>('comprehensive');
  const [customerName, setCustomerName] = useState<string>(() => {
    try {
      return localStorage.getItem('any1_saju_report_name') || '홍길동';
    } catch {
      return '홍길동';
    }
  });
  const [year, setYear] = useState<string>(() => localStorage.getItem('any1_saju_year') || '1992');
  const [month, setMonth] = useState<string>(() => localStorage.getItem('any1_saju_month') || '5');
  const [day, setDay] = useState<string>(() => localStorage.getItem('any1_saju_day') || '15');
  const [hourValue, setHourValue] = useState<string>(() => {
    const raw = localStorage.getItem('any1_saju_hour') || '14:00';
    return raw === 'unknown' ? 'unknown' : raw.includes(':') ? raw.split(':')[0] : raw;
  });
  const [calendar, setCalendar] = useState<'solar' | 'lunar'>(
    () => (localStorage.getItem('any1_saju_calendar') === 'lunar' ? 'lunar' : 'solar')
  );
  const [gender, setGender] = useState<'male' | 'female'>(
    () => (localStorage.getItem('any1_saju_gender') === 'female' ? 'female' : 'male')
  );
  const [concernNote, setConcernNote] = useState<string>('');

  // Optional Partner info for Love/Couple report
  const [hasPartner, setHasPartner] = useState<boolean>(false);
  const [partnerName, setPartnerName] = useState<string>('상대방');
  const [partnerYear, setPartnerYear] = useState<string>('1993');
  const [partnerMonth, setPartnerMonth] = useState<string>('8');
  const [partnerDay, setPartnerDay] = useState<string>('20');
  const [partnerGender, setPartnerGender] = useState<'male' | 'female'>('female');

  // Step 2 & 3: Preview & Full Report
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string>('');
  const [previewData, setPreviewData] = useState<PreviewData | null>(null);

  const [fullLoading, setFullLoading] = useState<boolean>(false);
  const [fullError, setFullError] = useState<string>('');
  const [fullReportMarkdown, setFullReportMarkdown] = useState<string>('');
  const [copiedReport, setCopiedReport] = useState<boolean>(false);
  const [shareFeedback, setShareFeedback] = useState<string>('');
  const [copiedShareLink, setCopiedShareLink] = useState<boolean>(false);

  // Saved Archive
  const [savedReports, setSavedReports] = useState<SavedReportRecord[]>(() => {
    try {
      const raw = localStorage.getItem(REPORT_ARCHIVE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // Tab 2: 5-Min Marketing Studio States
  const [marketingTheme, setMarketingTheme] = useState<string>(MARKETING_THEMES[0]);
  const [storeUrlInput, setStoreUrlInput] = useState<string>('https://ojust.kr');
  const [marketingLoading, setMarketingLoading] = useState<boolean>(false);
  const [marketingError, setMarketingError] = useState<string>('');
  const [marketingOutput, setMarketingOutput] = useState<string>('');
  const [copiedMarketing, setCopiedMarketing] = useState<boolean>(false);

  useEffect(() => {
    try {
      localStorage.setItem('any1_saju_report_name', customerName);
      localStorage.setItem('any1_saju_year', year);
      localStorage.setItem('any1_saju_month', month);
      localStorage.setItem('any1_saju_day', day);
      localStorage.setItem('any1_saju_hour', hourValue);
      localStorage.setItem('any1_saju_calendar', calendar);
      localStorage.setItem('any1_saju_gender', gender);
    } catch {
      // ignore storage errors
    }
  }, [customerName, year, month, day, hourValue, calendar, gender]);

  useEffect(() => {
    try {
      localStorage.setItem(REPORT_ARCHIVE_KEY, JSON.stringify(savedReports.slice(0, 12)));
    } catch {
      // ignore storage errors
    }
  }, [savedReports]);

  const selectedProduct =
    REPORT_PRODUCTS.find((p) => p.id === productId) || REPORT_PRODUCTS[0];

  const handleGenerateFreePreview = async () => {
    setPreviewLoading(true);
    setPreviewError('');
    setFullReportMarkdown('');
    setFullError('');

    try {
      const res = await fetch('/api/saju/auto-preview', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getMembershipHeaders()
        },
        body: JSON.stringify({
          customerName: customerName.trim() || '고객',
          productId,
          year: Number(year) || 1992,
          month: Number(month) || 5,
          day: Number(day) || 15,
          hour: hourValue === 'unknown' ? 12 : Number(hourValue) || 12,
          minute: 0,
          unknownHour: hourValue === 'unknown',
          isSolar: calendar === 'solar',
          isLeapMonth: false,
          isMale: gender === 'male'
        })
      });

      const raw = await res.text();
      const data = safeParseJson(raw);

      if (res.status === 402) {
        notifyTrialUpdated({ freeRemaining: 0 });
        openUpgradeCheckout('exhausted', 'AI 사주 자동 리포트');
        setPreviewError(data?.error || '전체 서비스 통합 무료 체험 2회를 모두 사용하셨습니다. 유료 이용권으로 전환해 주세요.');
        return;
      }

      if (!res.ok || !data?.success) {
        setPreviewError(data?.error || '사주 미리보기를 계산하지 못했습니다.');
        return;
      }
      if (data._trial) {
        notifyTrialUpdated(data._trial);
      }
      setPreviewData(data.preview);
    } catch (err: any) {
      setPreviewError(err?.message || '네트워크 오류가 발생했습니다.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const buildFullReportPrompt = () => {
    const cleanName = customerName.trim() || '고객';
    const timeLabel = hourValue === 'unknown' ? '시간 모름' : `${hourValue}시`;
    const calLabel = calendar === 'solar' ? '양력' : '음력';
    const genLabel = gender === 'male' ? '남성' : '여성';
    const partnerLine =
      productId === 'love' && hasPartner
        ? `\n- 궁합 상대방 정보: ${partnerName.trim() || '상대방'} (${partnerYear}년 ${partnerMonth}월 ${partnerDay}일생 ${partnerGender === 'male' ? '남성' : '여성'})`
        : '';

    return `${year}년 ${calLabel} ${month}월 ${day}일 ${timeLabel}생 ${genLabel} (${cleanName} 님)

[AI 사주 자동 리포트 발급 요청]
- 리포트 상품 유형: ${selectedProduct.title}
- 고객 성함: ${cleanName}
- 생년월일시: ${year}년 ${calLabel} ${month}월 ${day}일 ${timeLabel} (${genLabel})${partnerLine}
- 고객 핵심 궁금증: ${concernNote.trim() || '전반적인 올해~내년 흐름과 가장 신경 써야 할 재물·인간관계 전략이 궁금합니다.'}

[작성 지침]
고객에게 유료로 납품하는 프리미엄 사주 전자책 리포트처럼, 1부부터 6부까지 전문 용어를 일반인이 이해하기 쉬운 따뜻한 한국어로 풀어서 풍성하게 작성해 주세요.
1부: 타고난 사주 명식과 일간 기질 분석
2부: 향후 10년 대운 흐름과 인생 황금기
3부: 재물·직장·사업 승부처 (피해야 할 손실 포함)
4부: 연애·결혼·귀인 인연 & 삼재 예방 비책
5부: 향후 12개월 월별 운세 흐름 가이드
6부: 나만을 위한 실생활 개운 행동 플랜`;
  };

  const handleGenerateFullReport = async () => {
    if (fullLoading) return;
    setFullLoading(true);
    setFullError('');

    try {
      const effectiveKey =
        customApiKey ||
        (typeof window !== 'undefined' ? localStorage.getItem('any1_custom_gemini_api_key') || '' : '');

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getMembershipHeaders()
        },
        body: JSON.stringify({
          feature: 'AI 사주 자동 리포트',
          prompt: buildFullReportPrompt(),
          customApiKey: effectiveKey
        })
      });

      const raw = await res.text();
      const data = safeParseJson(raw);

      if (res.status === 402) {
        notifyTrialUpdated({ freeRemaining: 0 });
        openUpgradeCheckout('exhausted', selectedProduct.title);
        setFullError(
          data?.error ||
            '무료 체험 횟수를 모두 사용하셨습니다. 이용권 또는 단건 리포트 발급권을 등록하면 전체 리포트가 즉시 열립니다.'
        );
        return;
      }

      if (!res.ok || !data?.text) {
        setFullError(data?.error || '전체 프리미엄 리포트를 생성하지 못했습니다.');
        return;
      }

      if (data._trial) {
        notifyTrialUpdated(data._trial);
      }

      // Clean any optional leading JSON block if Gemini emits one
      const cleanedText = String(data.text)
        .replace(/^```json[\s\S]*?```\s*/i, '')
        .trim();

      setFullReportMarkdown(cleanedText);

      const newRecord: SavedReportRecord = {
        id: `rep_${Date.now()}`,
        createdAt: new Date().toISOString(),
        customerName: customerName.trim() || '고객',
        productTitle: selectedProduct.title,
        birthSummary: `${year}.${month}.${day} (${calendar === 'solar' ? '양' : '음'}) · ${gender === 'male' ? '남' : '여'}`,
        dayPillarKorean: previewData?.dayPillarKorean || '',
        fullMarkdown: cleanedText
      };
      setSavedReports((prev) => [newRecord, ...prev].slice(0, 12));
    } catch (err: any) {
      setFullError(err?.message || '리포트 생성 중 네트워크 오류가 발생했습니다.');
    } finally {
      setFullLoading(false);
    }
  };

  const handleCopyFullReport = async () => {
    if (!fullReportMarkdown) return;
    try {
      await navigator.clipboard.writeText(fullReportMarkdown);
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleGenerateMarketingPack = async () => {
    if (marketingLoading) return;
    setMarketingLoading(true);
    setMarketingError('');

    try {
      const effectiveKey =
        customApiKey ||
        (typeof window !== 'undefined' ? localStorage.getItem('any1_custom_gemini_api_key') || '' : '');

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getMembershipHeaders()
        },
        body: JSON.stringify({
          feature: 'AI 사주 홍보 자동화',
          prompt: `[AI 사주 홍보 마케팅 패키지 요청]
- 바이럴 주제: ${marketingTheme}
- 유입 사이트 주소: ${storeUrlInput.trim() || 'https://ojust.kr'}

위 주제로 유튜브 쇼츠/인스타 릴스 30초 대본(첫 3초 후킹 포함), 당근마켓/스레드/블로그 홍보 문구, 그리고 클릭률이 높은 썸네일 카피 5선을 작성해 주세요.`,
          customApiKey: effectiveKey
        })
      });

      const raw = await res.text();
      const data = safeParseJson(raw);

      if (res.status === 402) {
        notifyTrialUpdated({ freeRemaining: 0 });
        openUpgradeCheckout('exhausted', 'AI 사주 홍보 자동화');
        setMarketingError(data?.error || '무료 체험 횟수를 모두 사용하셨습니다.');
        return;
      }

      if (!res.ok || !data?.text) {
        setMarketingError(data?.error || '마케팅 대본을 생성하지 못했습니다.');
        return;
      }

      if (data._trial) {
        notifyTrialUpdated(data._trial);
      }

      setMarketingOutput(data.text);
    } catch (err: any) {
      setMarketingError(err?.message || '네트워크 오류가 발생했습니다.');
    } finally {
      setMarketingLoading(false);
    }
  };

  const handleCopyMarketing = async () => {
    if (!marketingOutput) return;
    try {
      await navigator.clipboard.writeText(marketingOutput);
      setCopiedMarketing(true);
      setTimeout(() => setCopiedMarketing(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleShareSajuResult = async () => {
    const shareUrl = buildFeatureShareUrl('saju-auto-report');
    const nameLabel = (previewData?.customerName || customerName || '나').trim();
    const summaryLine = previewData
      ? `${nameLabel} 님의 ${previewData.dayPillarKorean} 일주 — ${previewData.freePreview.headline}`
      : `${nameLabel} 님의 ${selectedProduct.title}`;
    const text = [
      `🔮 [Any1 AI 정밀 사주 리포트]`,
      summaryLine,
      previewData?.freePreview?.personalitySummary || '',
      `나도 생년월일로 무료 사주 확인하기 👉 ${shareUrl}`
    ]
      .filter(Boolean)
      .join('\n');

    const result = await shareContentToKakaoOrClipboard({
      title: `${nameLabel} 님의 AI 사주 풀이 | Any1 AI`,
      text,
      url: shareUrl
    });

    if (result === 'shared') {
      setShareFeedback('공유 창이 열렸습니다. 카카오톡·지인에게 바로 보내보세요!');
    } else if (result === 'copied') {
      setShareFeedback('카톡 공유 문구와 링크가 복사되었습니다! 채팅창에 붙여넣기 하세요.');
    } else if (result === 'failed') {
      setShareFeedback(`자동 복사가 안 됐어요. 아래 링크를 길게 눌러 복사해 주세요 → ${shareUrl}`);
    }
    if (result === 'shared' || result === 'copied') {
      setTimeout(() => setShareFeedback(''), 3500);
    }
  };

  const handleCopySajuShareLink = async () => {
    const shareUrl = buildFeatureShareUrl('saju-auto-report');
    const copied = await copyTextToClipboard(shareUrl);
    if (copied) {
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2500);
      setShareFeedback('링크가 복사됐어요. 카톡에 붙여넣으면 친구가 바로 열 수 있어요.');
      setTimeout(() => setShareFeedback(''), 3500);
      return;
    }
    setShareFeedback(`자동 복사가 안 됐어요. 아래 링크를 길게 눌러 복사해 주세요 → ${shareUrl}`);
  };

  const elementBars = previewData
    ? [
        { key: 'wood', label: '목(木 · 성장)', count: previewData.sajuChart.elements.wood, barClass: 'bg-emerald-400' },
        { key: 'fire', label: '화(火 · 열정)', count: previewData.sajuChart.elements.fire, barClass: 'bg-rose-400' },
        { key: 'earth', label: '토(土 · 기반)', count: previewData.sajuChart.elements.earth, barClass: 'bg-amber-400' },
        { key: 'metal', label: '금(金 · 결단)', count: previewData.sajuChart.elements.metal, barClass: 'bg-slate-200' },
        { key: 'water', label: '수(水 · 지혜)', count: previewData.sajuChart.elements.water, barClass: 'bg-sky-400' }
      ]
    : [];

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border-dark print:hidden">
        <div className="space-y-1.5">
          {onBackToDashboard && (
            <button
              type="button"
              onClick={onBackToDashboard}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-text-light/55 hover:text-neon transition-colors cursor-pointer mb-1"
            >
              <ArrowLeft size={14} />
              <span>전체 메뉴로 돌아가기</span>
            </button>
          )}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-neon/10 border border-neon/40 flex items-center justify-center text-neon shrink-0">
              <FileCheck2 size={18} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                AI 사주 자동 리포트 · 수익화 시스템
              </h1>
              <p className="text-xs text-text-light/60">
                생년월일 입력 → 통합 무료 체험(2회 한도) 맛보기 → 결제·잠금 해제 → 6부 장문 PDF 리포트 자동 납품까지 한 번에 진행합니다
              </p>
            </div>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="flex items-center gap-2 bg-[#0c0f14] p-1 rounded-xl border border-border-dark self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('funnel')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-black transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'funnel'
                ? 'bg-neon text-bg-dark'
                : 'text-text-light/65 hover:text-white'
            }`}
          >
            <BookOpen size={14} />
            <span>리포트 발급 (고객 퍼널)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('marketing')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-black transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'marketing'
                ? 'bg-neon text-bg-dark'
                : 'text-text-light/65 hover:text-white'
            }`}
          >
            <Megaphone size={14} />
            <span>하루 5분 홍보 스튜디오</span>
          </button>
        </div>
      </div>

      {activeTab === 'funnel' ? (
        <div className="space-y-6">
          {/* Step 1: Choose Report Product + Birth Info */}
          <section className="bg-[#0B1426] border border-border-dark rounded-2xl p-5 sm:p-6 space-y-5 print:hidden">
            <div>
              <h2 className="text-sm sm:text-base font-black text-white">
                1단계 · 리포트 상품 선택 및 사주 정보 입력
              </h2>
              <p className="text-xs text-text-light/55 mt-0.5">
                먼저 통합 무료 체험(전체 서비스 총 2회 한도)으로 만세력과 핵심 성향을 확인한 뒤, 원하실 때 전체 6부 리포트를 열 수 있습니다.
              </p>
            </div>

            {/* Product Selector */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {REPORT_PRODUCTS.map((product) => {
                const active = product.id === productId;
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => setProductId(product.id)}
                    className={`min-h-[96px] p-4 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                      active
                        ? 'bg-neon/10 border-neon'
                        : 'bg-bg-dark border-border-dark hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[11px] font-bold ${active ? 'text-neon' : 'text-amber-300'}`}>
                        {product.badge}
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-black text-white leading-snug">{product.title}</div>
                      <p className="text-[11px] text-text-light/60 mt-1 leading-relaxed">
                        {product.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Customer Birth Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-2 border-t border-border-dark">
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-bold text-text-light/70 mb-1">
                  이름 (또는 닉네임)
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="홍길동"
                  className="w-full min-h-[44px] bg-bg-dark border border-border-dark focus:border-neon rounded-xl px-3.5 text-sm text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-text-light/70 mb-1">출생 연도</label>
                <input
                  type="number"
                  min={1930}
                  max={2026}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="w-full min-h-[44px] bg-bg-dark border border-border-dark focus:border-neon rounded-xl px-3 text-sm text-white tabular-nums outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-text-light/70 mb-1">월 / 일</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                    aria-label="출생 월"
                    className="w-full min-h-[44px] bg-bg-dark border border-border-dark focus:border-neon rounded-xl px-2.5 text-sm text-white tabular-nums outline-none"
                  />
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={day}
                    onChange={(e) => setDay(e.target.value)}
                    aria-label="출생 일"
                    className="w-full min-h-[44px] bg-bg-dark border border-border-dark focus:border-neon rounded-xl px-2.5 text-sm text-white tabular-nums outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-text-light/70 mb-1">태어난 시</label>
                <select
                  value={hourValue}
                  onChange={(e) => setHourValue(e.target.value)}
                  className="w-full min-h-[44px] bg-bg-dark border border-border-dark focus:border-neon rounded-xl px-3 text-xs sm:text-sm text-white outline-none"
                >
                  <option value="unknown">시간 모름</option>
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={String(h)}>
                      {String(h).padStart(2, '0')}시경
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-text-light/70 mb-1">양/음력 · 성별</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCalendar((c) => (c === 'solar' ? 'lunar' : 'solar'))}
                    className="min-h-[44px] rounded-xl bg-bg-dark border border-border-dark hover:border-neon/50 text-xs font-bold text-white cursor-pointer"
                  >
                    {calendar === 'solar' ? '양력' : '음력'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGender((g) => (g === 'male' ? 'female' : 'male'))}
                    className="min-h-[44px] rounded-xl bg-bg-dark border border-border-dark hover:border-neon/50 text-xs font-bold text-white cursor-pointer"
                  >
                    {gender === 'male' ? '남성' : '여성'}
                  </button>
                </div>
              </div>
            </div>

            {/* Optional Partner Input for Love Report */}
            {productId === 'love' && (
              <div className="rounded-xl bg-bg-dark border border-border-dark p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">
                    궁합 볼 상대방 생년월일도 함께 넣을까요?
                  </span>
                  <button
                    type="button"
                    onClick={() => setHasPartner((v) => !v)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      hasPartner
                        ? 'bg-neon text-bg-dark border-neon'
                        : 'bg-[#070D19] text-text-light/70 border-border-dark'
                    }`}
                  >
                    {hasPartner ? '상대방 포함됨' : '혼자 애정운만 보기'}
                  </button>
                </div>
                {hasPartner && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <input
                      type="text"
                      value={partnerName}
                      onChange={(e) => setPartnerName(e.target.value)}
                      placeholder="상대 이름/애칭"
                      className="min-h-[42px] bg-[#070D19] border border-border-dark rounded-xl px-3 text-xs text-white outline-none"
                    />
                    <input
                      type="number"
                      value={partnerYear}
                      onChange={(e) => setPartnerYear(e.target.value)}
                      placeholder="연도"
                      className="min-h-[42px] bg-[#070D19] border border-border-dark rounded-xl px-3 text-xs text-white tabular-nums outline-none"
                    />
                    <input
                      type="number"
                      value={partnerMonth}
                      onChange={(e) => setPartnerMonth(e.target.value)}
                      placeholder="월"
                      className="min-h-[42px] bg-[#070D19] border border-border-dark rounded-xl px-3 text-xs text-white tabular-nums outline-none"
                    />
                    <input
                      type="number"
                      value={partnerDay}
                      onChange={(e) => setPartnerDay(e.target.value)}
                      placeholder="일"
                      className="min-h-[42px] bg-[#070D19] border border-border-dark rounded-xl px-3 text-xs text-white tabular-nums outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setPartnerGender((g) => (g === 'male' ? 'female' : 'male'))}
                      className="min-h-[42px] bg-[#070D19] border border-border-dark rounded-xl text-xs font-bold text-white cursor-pointer"
                    >
                      {partnerGender === 'male' ? '남성' : '여성'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Specific Question + CTA */}
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="flex-grow">
                <label className="block text-[11px] font-bold text-text-light/70 mb-1">
                  리포트에 꼭 담아줬으면 하는 고민 (선택)
                </label>
                <input
                  type="text"
                  value={concernNote}
                  onChange={(e) => setConcernNote(e.target.value)}
                  placeholder="예: 내년 상반기에 작은 가게를 내도 될지, 재물 흐름이 궁금합니다."
                  className="w-full min-h-[46px] bg-bg-dark border border-border-dark focus:border-neon rounded-xl px-4 text-sm text-white placeholder:text-text-light/30 outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleGenerateFreePreview}
                disabled={previewLoading}
                className="min-h-[46px] px-6 py-3 rounded-xl bg-neon hover:bg-[#f2d488] text-bg-dark text-xs sm:text-sm font-extrabold transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 shrink-0"
              >
                {previewLoading ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>만세력 계산 중...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={15} />
                    <span>만세력·1부 맛보기 보기</span>
                  </>
                )}
              </button>
            </div>

            {previewError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200">
                {previewError}
              </div>
            )}
          </section>

          {/* Step 2: Free Preview Hook + Paywall Teaser */}
          {previewData && !fullReportMarkdown && (
            <section className="bg-[#0B1426] border border-border-dark rounded-2xl p-5 sm:p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-border-dark">
                <div>
                  <span className="text-[11px] font-black text-emerald-300">
                    무료 체험 리포트 · 1부 공개
                  </span>
                  <h2 className="text-lg sm:text-xl font-black text-white mt-0.5">
                    {previewData.customerName} 님의 {selectedProduct.title} (1부 공개)
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-text-light/55 tabular-nums">
                    {previewData.sajuChart.profile?.solarDate}
                  </span>
                  <button
                    type="button"
                    onClick={handleShareSajuResult}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-[11px] font-black text-amber-200 transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Share2 size={13} />
                    <span>카톡·친구 공유</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopySajuShareLink}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0B1426] hover:bg-[#13213D] border border-border-dark hover:border-white/30 text-[11px] font-bold text-text-light/80 hover:text-white transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    {copiedShareLink ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                    <span>{copiedShareLink ? '링크 복사됨' : '링크 복사'}</span>
                  </button>
                </div>
              </div>

              {shareFeedback && (
                <div className="rounded-xl border border-neon/35 bg-neon/10 px-3.5 py-2.5 text-xs font-bold text-neon">
                  {shareFeedback}
                </div>
              )}

              {/* 4 Pillars Grid + 5 Elements */}
              <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-4">
                <div className="rounded-xl bg-[#070D19] border border-border-dark p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold text-text-light/70">
                    <span>정밀 만세력 4주 명식</span>
                    <span className="text-neon">{previewData.dayPillarKorean} 일주</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {previewData.sajuChart.pillars.map((pillar, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-border-dark bg-[#0B1426] p-2.5 text-center space-y-1"
                      >
                        <div className="text-[10px] font-bold text-text-light/50">{pillar.label}</div>
                        <div className="text-[10px] text-amber-300/90">{pillar.heavenlyStemTenGod}</div>
                        <div className="text-xl font-black text-white">{pillar.heavenlyStem}</div>
                        <div className="text-xl font-black text-neon">{pillar.earthlyBranch}</div>
                        <div className="text-[10px] text-sky-300/90">{pillar.earthlyBranchTenGod}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-[#070D19] border border-border-dark p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-text-light/70">
                    <span>오행(五行) 에너지 분포</span>
                    <span className="text-amber-300">보완 추천: {previewData.missingElementKorean}</span>
                  </div>
                  <div className="space-y-2">
                    {elementBars.map((el) => (
                      <div key={el.key} className="flex items-center gap-2.5 text-xs">
                        <span className="w-24 text-text-light/75 shrink-0">{el.label}</span>
                        <div className="flex-grow h-2 bg-white/5 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${el.barClass}`}
                            style={{ width: `${Math.min(100, Math.max(8, el.count * 20))}%` }}
                          />
                        </div>
                        <span className="w-6 text-right font-bold text-white tabular-nums">{el.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Free Chapter 1 */}
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-5 space-y-3">
                <div className="text-xs font-black text-neon">
                  1부 (무료 공개) · {previewData.freePreview.headline}
                </div>
                <p className="text-sm text-text-light/90 leading-relaxed">
                  {previewData.freePreview.personalitySummary}
                </p>
                <p className="text-sm text-text-light/85 leading-relaxed">
                  {previewData.freePreview.yearHighlight}
                </p>
                <div className="pt-2 border-t border-white/10 text-xs text-text-light/70 flex flex-wrap gap-x-4 gap-y-1">
                  <span>
                    <strong className="text-white">삼재 상태:</strong> {previewData.samjae.status} ({previewData.samjae.years})
                  </span>
                  <span>
                    <strong className="text-white">대운 전환 주기:</strong> {previewData.sajuChart.daeunStartAge}세 시작 (10년 주기)
                  </span>
                </div>
              </div>

              {/* Locked Chapters 2~6 Paywall Funnel */}
              <div className="rounded-2xl border border-amber-400/40 bg-bg-dark p-5 sm:p-6 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-black text-amber-300">
                      <Lock size={14} />
                      <span>2부 ~ 6부 핵심 심층 리포트 (잠금 상태)</span>
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-white mt-1">
                      {previewData.customerName} 님의 향후 10년 대운·재물 터지는 달·현실 비책이 준비되어 있습니다
                    </h3>
                  </div>
                </div>

                {/* Blurred Teasers */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {selectedProduct.highlightChapters.map((chap, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-border-dark bg-[#0B1426] p-4 space-y-2 relative overflow-hidden"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-black text-white">
                        <span>{chap.title}</span>
                        <Lock size={12} className="text-amber-300 shrink-0" />
                      </div>
                      <p className="text-xs text-text-light/70 leading-relaxed">{chap.teaser}</p>
                      <div
                        aria-hidden="true"
                        className="text-xs text-text-light/40 blur-[4px] select-none pointer-events-none pt-1"
                      >
                        {previewData.customerName} 님의 {previewData.dayPillarKorean} 일주 기준 가장 운이 열리는 시기는
                        내년 하반기 귀인 성립 구간이며, {previewData.missingElementKorean} 기운을 보완하는 방위와 색상을 적용하면
                        막혀 있던 자금과 대인 흐름이 크게 열립니다.
                      </div>
                    </div>
                  ))}
                </div>

                {/* 2026-12-25: 2027 신년운세 체험권(2,000원) — 잠금 화면에서 가장 먼저 눈에 띄는 특가 카드 */}
                <div className="relative overflow-hidden rounded-2xl border border-neon/60 bg-gradient-to-r from-[#2A2109] via-[#101B31] to-[#070D19] p-4 sm:p-5 space-y-3">
                  <span className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-neon/20 blur-2xl" />
                  <div className="relative flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-300 to-neon text-bg-dark px-2.5 py-1 text-[10px] sm:text-[11px] font-black">
                      🔥 연말·새해 한정 2,000원
                    </span>
                    <span className="text-sm sm:text-base font-black text-white">2027 신년운세 체험권</span>
                    <span className="font-mono text-base sm:text-lg font-black text-neon tabular-nums">2,000원</span>
                    <span className="text-[11px] text-text-light/50 line-through">정가 5,000원</span>
                  </div>
                  <p className="relative text-[12px] sm:text-[13px] font-black text-neon leading-relaxed break-keep">
                    2027 정미년 신년운세 정밀 풀이 1회 + 전 기능 1일 이용
                  </p>
                  <p className="relative text-[11px] sm:text-xs text-text-light/80 font-semibold leading-relaxed break-keep">
                    국민은행 <span className="font-mono text-neon">666202-01-980099</span>(김상술)로 2,000원 입금 후{' '}
                    <strong className="text-emerald-300">문자 1통(010-2459-9811) → 입금 확인 후 &lsquo;내 결제·이용권 확인&rsquo;(주문번호 조회)으로 바로 이용</strong>
                  </p>
                  <button
                    type="button"
                    onClick={() => openUpgradeCheckout('voluntary', '2027 신년운세 체험권')}
                    className="relative w-full min-h-[52px] px-4 rounded-xl bg-neon hover:bg-[#f2d488] active:scale-[0.99] text-bg-dark text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer shadow-[0_10px_28px_rgba(230,194,109,0.28)]"
                  >
                    <Unlock size={16} />
                    <span>🔥 2,000원 체험권으로 잠긴 2~6부 열기</span>
                    <ArrowRight size={15} />
                  </button>
                </div>

                {fullError && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200 leading-relaxed">
                    {fullError}
                  </div>
                )}

                {/* Conversion Buttons */}
                <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-border-dark">
                  <button
                    type="button"
                    onClick={handleGenerateFullReport}
                    disabled={fullLoading}
                    className="flex-grow min-h-[48px] px-5 py-3 rounded-xl bg-neon hover:bg-[#f2d488] text-bg-dark text-sm font-extrabold transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                  >
                    {fullLoading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>전체 6부 프리미엄 리포트 자동 작성 중...</span>
                      </>
                    ) : (
                      <>
                        <Unlock size={16} />
                        <span>전체 6부 프리미엄 리포트 잠금 해제 (즉시 생성)</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openUpgradeCheckout('voluntary', selectedProduct.title)}
                    className="min-h-[48px] px-5 py-3 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-amber-200 text-xs sm:text-sm font-black transition-colors cursor-pointer flex items-center justify-center gap-2 shrink-0"
                  >
                    <CreditCard size={15} />
                    <span>결제 · 이용권 등록 (2,000원 체험권~)</span>
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Step 3: Full Unlocked Deliverable Report + PDF Print */}
          {fullReportMarkdown && (
            <section className="saju-printable-report bg-[#0B1426] border border-neon/40 rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-border-dark">
                <div>
                  <span className="text-xs font-black text-neon">
                    발급 완료 · 정식 납품용 프리미엄 리포트
                  </span>
                  <h2 className="text-xl sm:text-2xl font-black text-white mt-1">
                    {customerName.trim() || '고객'} 님의 {selectedProduct.title}
                  </h2>
                  <p className="text-xs text-text-light/55 mt-1 tabular-nums">
                    기준 생년월일: {year}년 {calendar === 'solar' ? '양력' : '음력'} {month}월 {day}일{' '}
                    {hourValue === 'unknown' ? '시간 모름' : `${hourValue}시`} ({gender === 'male' ? '남성' : '여성'})
                    {previewData ? ` · 일주 ${previewData.dayPillarKorean}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={handleShareSajuResult}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-200 text-xs font-black transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Share2 size={14} />
                    <span>카톡·친구 공유</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Printer size={14} />
                    <span>PDF 저장 / 인쇄</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyFullReport}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-bg-dark hover:bg-white/5 border border-border-dark text-xs font-bold text-white transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    {copiedReport ? <Check size={14} className="text-neon" /> : <Copy size={14} />}
                    <span>{copiedReport ? '복사 완료' : '전체 복사'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFullReportMarkdown('')}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-bg-dark hover:bg-white/5 border border-border-dark text-xs font-bold text-text-light/75 hover:text-white transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <RotateCcw size={14} />
                    <span>새 사주 보기</span>
                  </button>
                </div>
              </div>

              {shareFeedback && (
                <div className="rounded-xl border border-neon/35 bg-neon/10 px-3.5 py-2.5 text-xs font-bold text-neon print:hidden">
                  {shareFeedback}
                </div>
              )}

              {previewData && (
                <div className="grid grid-cols-4 gap-2">
                  {previewData.sajuChart.pillars.map((pillar, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-border-dark bg-bg-dark p-3 text-center space-y-0.5"
                    >
                      <div className="text-[10px] font-bold text-text-light/50">{pillar.label}</div>
                      <div className="text-[10px] text-amber-300/90">{pillar.heavenlyStemTenGod}</div>
                      <div className="text-lg font-black text-white">{pillar.heavenlyStem}</div>
                      <div className="text-lg font-black text-neon">{pillar.earthlyBranch}</div>
                      <div className="text-[10px] text-sky-300/90">{pillar.earthlyBranchTenGod}</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="prose prose-invert max-w-none text-sm sm:text-[15px] text-text-light/90 leading-relaxed space-y-3">
                <ReactMarkdown>{fullReportMarkdown}</ReactMarkdown>
              </div>
            </section>
          )}

          {/* Saved Reports Archive */}
          {savedReports.length > 0 && (
            <section className="bg-[#0B1426] border border-border-dark rounded-2xl p-5 sm:p-6 space-y-4 print:hidden">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FolderHeart size={16} className="text-neon" />
                  <h3 className="text-sm font-black text-white">
                    발급한 사주 리포트 보관함 ({savedReports.length})
                  </h3>
                </div>
                <span className="text-[11px] text-text-light/45">누르면 추가 차감 없이 다시 열람·PDF 인쇄할 수 있습니다</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {savedReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-xl bg-[#070D19] border border-border-dark p-3.5 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerName(rep.customerName);
                        setFullReportMarkdown(rep.fullMarkdown);
                      }}
                      className="text-left min-w-0 flex-grow cursor-pointer group"
                    >
                      <div className="text-xs font-black text-white group-hover:text-neon truncate">
                        {rep.customerName} 님 · {rep.productTitle}
                      </div>
                      <div className="text-[11px] text-text-light/50 tabular-nums mt-0.5 truncate">
                        {rep.birthSummary} {rep.dayPillarKorean ? `· ${rep.dayPillarKorean}` : ''}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSavedReports((prev) => prev.filter((item) => item.id !== rep.id))
                      }
                      aria-label="보관함에서 삭제"
                      className="p-2 text-text-light/40 hover:text-rose-400 cursor-pointer shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        /* Tab 2: Operator's 5-Minute Daily Marketing & Revenue Studio */
        <div className="space-y-6">
          <section className="bg-[#0B1426] border border-border-dark rounded-2xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-black text-white">
                AI 사주 자동 수익화 4단계 구조 (영상 핵심 워크플로우)
              </h2>
              <p className="text-xs text-text-light/60 mt-1">
                명리학 1:1 수동 상담 없이, 이 사이트 하나만으로 손님 유입부터 리포트 납품까지 자동으로 돌아가는 흐름입니다.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                {
                  step: '01 · 트래픽 유입',
                  title: '쇼츠·릴스·당근 5분 업로드',
                  desc: '아래 홍보 스튜디오에서 30초 대본과 후킹 문구를 복사해 하루 1개씩 올리고 프로필 링크로 유입시킵니다.'
                },
                {
                  step: '02 · 무료 체험 훅',
                  title: '만세력 + 1부 공개 (통합 2회 체험)',
                  desc: '방문자가 생년월일을 넣으면 무료 체험 횟수 내에서 4주 차트와 1부 핵심 풀이를 보여주고, 소진 시 유료 결제로 전환합니다.'
                },
                {
                  step: '03 · 자동 결제 전환',
                  title: '2~6부 잠금 해제 & 결제',
                  desc: '무통장 계좌입금으로 이용권(5,000원 / 10,000원~)을 신청하면 주문번호가 발급됩니다. 입금 후 문자 1통(010-2459-9811)을 보내면 입금 확인 후 ‘내 결제·이용권 확인’(주문번호 조회)으로 바로 이용합니다.'
                },
                {
                  step: '04 · 무인 PDF 납품',
                  title: '6부 장문 리포트 자동 발급',
                  desc: '입금 확인 후 이용권이 활성화되면 AI가 6부 맞춤 사주 리포트를 즉시 생성하고 고객이 PDF로 바로 저장·인쇄합니다.'
                }
              ].map((card, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-[#070D19] border border-border-dark p-4 space-y-1.5"
                >
                  <div className="text-[11px] font-black text-neon">{card.step}</div>
                  <div className="text-sm font-black text-white">{card.title}</div>
                  <p className="text-xs text-text-light/65 leading-relaxed">{card.desc}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2.5 pt-2 border-t border-border-dark">
              <button
                type="button"
                onClick={() => openUpgradeCheckout('voluntary', '판매 단가 및 결제 수단 확인')}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-xs font-black text-amber-200 cursor-pointer flex items-center gap-1.5"
              >
                <CreditCard size={14} />
                <span>내 입금 계좌·결제 설정 확인하기</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('funnel')}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#070D19] hover:bg-white/10 border border-border-dark text-xs font-bold text-white cursor-pointer flex items-center gap-1.5"
              >
                <span>고객용 리포트 퍼널 미리보기</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </section>

          {/* 5-Minute Viral Script Generator */}
          <section className="bg-[#0B1426] border border-border-dark rounded-2xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-black text-white">
                하루 5분 홍보용 쇼츠 · 릴스 · 당근 대본 자동 생성기
              </h2>
              <p className="text-xs text-text-light/60 mt-0.5">
                오늘 올릴 주제를 고르면 클릭을 부르는 첫 3초 후킹 대본과 유입 문구를 바로 써드립니다.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {MARKETING_THEMES.map((theme) => (
                <button
                  key={theme}
                  type="button"
                  onClick={() => setMarketingTheme(theme)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    marketingTheme === theme
                      ? 'bg-neon text-bg-dark border-neon'
                      : 'bg-[#070D19] text-text-light/75 border-border-dark hover:text-white'
                  }`}
                >
                  {theme}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="flex-grow">
                <label className="block text-[11px] font-bold text-text-light/70 mb-1">
                  홍보할 내 사이트 주소 (대본 마지막 CTA에 자동 삽입)
                </label>
                <input
                  type="text"
                  value={storeUrlInput}
                  onChange={(e) => setStoreUrlInput(e.target.value)}
                  placeholder="https://ojust.kr"
                  className="w-full min-h-[44px] bg-[#070D19] border border-border-dark focus:border-neon rounded-xl px-4 text-xs sm:text-sm text-white outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleGenerateMarketingPack}
                disabled={marketingLoading}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-neon hover:bg-[#f2d488] text-bg-dark text-xs sm:text-sm font-extrabold transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 shrink-0"
              >
                {marketingLoading ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>홍보 대본 생성 중...</span>
                  </>
                ) : (
                  <>
                    <Megaphone size={15} />
                    <span>오늘의 5분 홍보 패키지 생성</span>
                  </>
                )}
              </button>
            </div>

            {marketingError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200">
                {marketingError}
              </div>
            )}

            {marketingOutput && (
              <div className="rounded-2xl bg-bg-dark border border-neon/35 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-border-dark">
                  <span className="text-xs font-black text-neon">
                    주제: {marketingTheme}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyMarketing}
                    className="min-h-[34px] px-3 py-1 rounded-xl bg-[#070D19] border border-border-dark hover:border-neon/50 text-xs font-bold text-white cursor-pointer flex items-center gap-1.5"
                  >
                    {copiedMarketing ? <Check size={12} className="text-neon" /> : <Copy size={12} />}
                    <span>{copiedMarketing ? '복사됨' : '대본 복사'}</span>
                  </button>
                </div>
                <div className="prose prose-invert max-w-none text-sm text-text-light/90 leading-relaxed">
                  <ReactMarkdown>{marketingOutput}</ReactMarkdown>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
