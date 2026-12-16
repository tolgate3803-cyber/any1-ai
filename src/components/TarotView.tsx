import { useState, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Download,
  Film,
  HelpCircle,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Wand2
} from 'lucide-react';
import {
  ALL_TAROT_CARDS,
  MAJOR_ARCANA,
  TAROT_SPREADS,
  TAROT_SUIT_GUIDE,
  TAROT_TOPICS,
  TarotCardData,
  TarotSpreadOption,
  TarotSuit,
  TarotTopicOption
} from '../data/tarotCards';
import { TarotCardBack, TarotCardFace } from './TarotCardVisual';
import { getTarotCardArtwork } from '../data/tarotArtwork';
import {
  getMembershipHeaders,
  notifyTrialUpdated,
  openUpgradeCheckout
} from '../utils/membershipClient';
import { buildFeatureShareUrl, copyTextToClipboard, shareContentToKakaoOrClipboard } from '../utils/shareClient';
import PaidDeepDiveTeaser from './PaidDeepDiveTeaser';

interface TarotViewProps {
  onBackToDashboard?: () => void;
  customApiKey?: string;
}

interface DrawnCardItem {
  slotIndex: number;
  positionTitle: string;
  positionHint: string;
  card: TarotCardData;
  isReversed: boolean;
}

interface DeckTableCard {
  tableIdx: number;
  card: TarotCardData;
  isReversed: boolean;
}

function safeParseJson(raw: string): any {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function shuffleArray<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildShuffledTable(deckMode: 'major' | 'full', allowReversed: boolean): DeckTableCard[] {
  const pool = deckMode === 'major' ? MAJOR_ARCANA : ALL_TAROT_CARDS;
  const shuffled = shuffleArray(pool);
  const tableCards = deckMode === 'major' ? shuffled : shuffled.slice(0, 24);
  return tableCards.map((card, idx) => ({
    tableIdx: idx,
    card,
    isReversed: allowReversed ? Math.random() < 0.35 : false
  }));
}

export default function TarotView({ onBackToDashboard, customApiKey = '' }: TarotViewProps) {
  const [activeTab, setActiveTab] = useState<'reading' | 'guide'>('reading');
  const [showShowcaseVideo, setShowShowcaseVideo] = useState<boolean>(false);

  // Step 1: Reading Configuration
  const [topicId, setTopicId] = useState<TarotTopicOption['id']>('today');
  const [question, setQuestion] = useState('');
  const [spreadId, setSpreadId] = useState<TarotSpreadOption['id']>('three');
  const [deckMode, setDeckMode] = useState<'major' | 'full'>('major');
  const [allowReversed, setAllowReversed] = useState<boolean>(true);

  // Step 2: Deck Table & Drawn Cards
  const [tableCards, setTableCards] = useState<DeckTableCard[]>(() =>
    buildShuffledTable('major', true)
  );
  const [pickedTableIndices, setPickedTableIndices] = useState<number[]>([]);
  const [drawnCards, setDrawnCards] = useState<DrawnCardItem[]>([]);
  const [activeCardIdx, setActiveCardIdx] = useState<number>(0);

  // Step 3: AI Comprehensive Synthesis
  const [aiReading, setAiReading] = useState<string>('');
  const [isAiLoading, setIsAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string>('');
  const [copiedReading, setCopiedReading] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [followUpInput, setFollowUpInput] = useState<string>('');
  const [shareFeedback, setShareFeedback] = useState<string>('');

  // Guide / Encyclopedia State
  const [guideSuitFilter, setGuideSuitFilter] = useState<'all' | TarotSuit>('all');
  const [guideSearch, setGuideSearch] = useState<string>('');
  const [selectedGuideCard, setSelectedGuideCard] = useState<TarotCardData | null>(MAJOR_ARCANA[0]);
  const [guideShowReversed, setGuideShowReversed] = useState<boolean>(false);

  const selectedTopic = useMemo(
    () => TAROT_TOPICS.find((t) => t.id === topicId) || TAROT_TOPICS[0],
    [topicId]
  );

  const selectedSpread = useMemo(
    () => TAROT_SPREADS.find((s) => s.id === spreadId) || TAROT_SPREADS[1],
    [spreadId]
  );

  const remainingPicks = Math.max(0, selectedSpread.cardCount - drawnCards.length);
  const allPicked = drawnCards.length >= selectedSpread.cardCount;

  const resetAndReshuffle = (
    nextDeckMode: 'major' | 'full' = deckMode,
    nextAllowReversed: boolean = allowReversed
  ) => {
    setTableCards(buildShuffledTable(nextDeckMode, nextAllowReversed));
    setPickedTableIndices([]);
    setDrawnCards([]);
    setActiveCardIdx(0);
    setAiReading('');
    setAiError('');
  };

  const handleChangeSpread = (nextSpreadId: TarotSpreadOption['id']) => {
    if (nextSpreadId === spreadId) return;
    setSpreadId(nextSpreadId);
    setTableCards(buildShuffledTable(deckMode, allowReversed));
    setPickedTableIndices([]);
    setDrawnCards([]);
    setActiveCardIdx(0);
    setAiReading('');
    setAiError('');
  };

  const handleChangeDeckMode = (nextMode: 'major' | 'full') => {
    if (nextMode === deckMode) return;
    setDeckMode(nextMode);
    resetAndReshuffle(nextMode, allowReversed);
  };

  const handleToggleReversed = (nextVal: boolean) => {
    setAllowReversed(nextVal);
    resetAndReshuffle(deckMode, nextVal);
  };

  const handlePickTableCard = (tableIdx: number) => {
    if (allPicked || pickedTableIndices.includes(tableIdx)) return;
    const target = tableCards.find((c) => c.tableIdx === tableIdx);
    if (!target) return;

    const slotIndex = drawnCards.length;
    const pos = selectedSpread.positions[slotIndex] || {
      title: `${slotIndex + 1}번째 카드`,
      hint: '핵심 메시지'
    };

    const nextDrawn: DrawnCardItem = {
      slotIndex,
      positionTitle: pos.title,
      positionHint: pos.hint,
      card: target.card,
      isReversed: target.isReversed
    };

    setPickedTableIndices((prev) => [...prev, tableIdx]);
    setDrawnCards((prev) => [...prev, nextDrawn]);
    setActiveCardIdx(slotIndex);
    setAiReading('');
    setAiError('');
  };

  const handleAutoPickRemaining = () => {
    if (allPicked) return;
    const available = tableCards.filter((c) => !pickedTableIndices.includes(c.tableIdx));
    const chosen = shuffleArray(available).slice(0, remainingPicks);
    if (chosen.length === 0) return;

    const appended: DrawnCardItem[] = chosen.map((item, offset) => {
      const slotIndex = drawnCards.length + offset;
      const pos = selectedSpread.positions[slotIndex] || {
        title: `${slotIndex + 1}번째 카드`,
        hint: '핵심 메시지'
      };
      return {
        slotIndex,
        positionTitle: pos.title,
        positionHint: pos.hint,
        card: item.card,
        isReversed: item.isReversed
      };
    });

    setPickedTableIndices((prev) => [...prev, ...chosen.map((c) => c.tableIdx)]);
    setDrawnCards((prev) => [...prev, ...appended]);
    setActiveCardIdx(0);
    setAiReading('');
    setAiError('');
  };

  const buildReadingPrompt = (extraQuestion?: string) => {
    const cleanQuestion = (question || '').trim() || selectedTopic.examples[0];
    const cardSummaryLines = drawnCards
      .map((item, idx) => {
        const orientation = item.isReversed ? '역방향' : '정방향';
        const keywords = (item.isReversed
          ? item.card.reversedKeywords
          : item.card.uprightKeywords
        ).join(', ');
        const easySummary = item.isReversed
          ? item.card.easyOneLinerReversed
          : item.card.easyOneLinerUpright;
        return `[카드 ${idx + 1}] 위치: ${item.positionTitle} (${item.positionHint}) | 카드명: ${item.card.nameKo} (${item.card.nameEn}) | 방향: ${orientation} | 키워드: ${keywords} | 기본 뜻: ${easySummary}`;
      })
      .join('\n');

    return `[타로 상담 요청 정보]
- 고민 주제: ${selectedTopic.label}
- 스프레드 방식: ${selectedSpread.name}
- 사용자 질문: ${cleanQuestion}
${extraQuestion ? `- 추가 궁금한 점: ${extraQuestion}\n` : ''}- 덱 구성: ${deckMode === 'major' ? '메이저 아르카나 22장' : '전체 정통 타로 78장'}

[뽑힌 카드 목록]
${cardSummaryLines}

[작성 요청]
타로를 한 번도 안 본 일반인도 고개를 끄덕이며 쉽게 이해할 수 있도록, 어려운 전문 용어 없이 따뜻하고 현실적인 말로 풀이해 주세요.
1) 전체 흐름을 한눈에 이해할 수 있는 핵심 결론
2) 각 카드 자리(${drawnCards.map((d) => d.positionTitle).join(' → ')})가 서로 어떻게 연결되는지 쉬운 이야기 풀이
3) 오늘부터 바로 해볼 수 있는 현실적인 행동 조언`;
  };

  const handleRequestAiReading = async (extraFollowUp?: string) => {
    if (!allPicked || isAiLoading) return;
    setIsAiLoading(true);
    setAiError('');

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
          feature: '타로 보기',
          prompt: buildReadingPrompt(extraFollowUp),
          customApiKey: effectiveKey
        })
      });

      const raw = await res.text();
      const data = safeParseJson(raw);

      if (res.status === 402) {
        notifyTrialUpdated({ freeRemaining: 0 });
        openUpgradeCheckout('exhausted', '타로 보기');
        setAiError(
          data?.error ||
            '무료 체험 횟수를 모두 사용하셨습니다. 이용권 등록 후 무제한 종합 리딩을 이용하실 수 있습니다.'
        );
        return;
      }

      if (!res.ok || !data?.text) {
        setAiError(data?.error || '종합 타로 리딩을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
        return;
      }

      if (data._trial) {
        notifyTrialUpdated(data._trial);
      }

      setAiReading(data.text);
      if (extraFollowUp) {
        setFollowUpInput('');
      }
    } catch (err: any) {
      setAiError(err?.message || '네트워크 통신 중 오류가 발생했습니다.');
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleCopyReading = async () => {
    if (!aiReading) return;
    try {
      await navigator.clipboard.writeText(aiReading);
      setCopiedReading(true);
      setTimeout(() => setCopiedReading(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleShareTarot = async () => {
    if (drawnCards.length === 0) return;
    const shareUrl = buildFeatureShareUrl('tarot');
    const cleanQ = (question || '').trim() || selectedTopic.examples[0];
    const cardsLine = drawnCards
      .map((d) => `${d.positionTitle}: ${d.card.nameKo}${d.isReversed ? '(역)' : '(정)'}`)
      .join(' / ');
    const leadOneLiner = activeDrawnCard
      ? activeDrawnCard.isReversed
        ? activeDrawnCard.card.easyOneLinerReversed
        : activeDrawnCard.card.easyOneLinerUpright
      : '';
    const text = [
      `🃏 [Any1 AI 쉬운 타로 결과]`,
      `질문: ${cleanQ}`,
      `뽑힌 카드: ${cardsLine}`,
      leadOneLiner ? `핵심 한줄: ${leadOneLiner}` : '',
      `나도 타로 카드 뽑아보기 👉 ${shareUrl}`
    ]
      .filter(Boolean)
      .join('\n');

    const result = await shareContentToKakaoOrClipboard({
      title: `Any1 AI 타로 결과 | ${selectedTopic.label}`,
      text,
      url: shareUrl
    });

    if (result === 'shared') {
      setShareFeedback('공유 창이 열렸습니다. 카카오톡·지인에게 보내보세요!');
    } else if (result === 'copied') {
      setShareFeedback('타로 결과 문구와 링크가 복사됐어요! 카카오톡에 붙여넣기 하세요.');
    } else if (result === 'failed') {
      setShareFeedback(`자동 복사가 안 됐어요. 아래 링크를 길게 눌러 복사해 주세요 → ${shareUrl}`);
    }
    if (result === 'shared' || result === 'copied') {
      setTimeout(() => setShareFeedback(''), 3500);
    }
  };

  const handleCopyTarotLink = async () => {
    const shareUrl = buildFeatureShareUrl('tarot');
    const copied = await copyTextToClipboard(shareUrl);
    if (copied) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
      setShareFeedback('타로 링크가 복사됐어요. 카톡에 붙여넣으면 친구가 바로 열 수 있어요.');
      setTimeout(() => setShareFeedback(''), 3500);
      return;
    }
    setShareFeedback(`자동 복사가 안 됐어요. 아래 링크를 길게 눌러 복사해 주세요 → ${shareUrl}`);
  };

  const filteredGuideCards = useMemo(() => {
    const q = guideSearch.trim().toLowerCase();
    return ALL_TAROT_CARDS.filter((card) => {
      const matchesSuit = guideSuitFilter === 'all' ? true : card.suit === guideSuitFilter;
      if (!matchesSuit) return false;
      if (!q) return true;
      return (
        card.nameKo.toLowerCase().includes(q) ||
        card.nameEn.toLowerCase().includes(q) ||
        card.uprightKeywords.some((k) => k.toLowerCase().includes(q)) ||
        card.easyOneLinerUpright.toLowerCase().includes(q)
      );
    });
  }, [guideSuitFilter, guideSearch]);

  const activeDrawnCard = drawnCards[activeCardIdx] || drawnCards[0] || null;

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* Top Header & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border-dark">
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
              <Layers size={18} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                쉬운 타로 보기
              </h1>
              <p className="text-xs text-text-light/60">
                어려운 용어 없이, 누구나 직접 카드를 뽑고 바로 뜻을 읽을 수 있는 타로 상담실
              </p>
            </div>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-2 bg-[#0c0f14] p-1 rounded-xl border border-border-dark self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('reading')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-black transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'reading'
                ? 'bg-neon text-bg-dark'
                : 'text-text-light/65 hover:text-white'
            }`}
          >
            <Sparkles size={14} />
            <span>카드 뽑기</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-black transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'guide'
                ? 'bg-neon text-bg-dark'
                : 'text-text-light/65 hover:text-white'
            }`}
          >
            <BookOpen size={14} />
            <span>카드 도감 · 쉬운 안내</span>
          </button>
        </div>
      </div>

      {/* Tarot Card Showcase Video Bar & Expandable HD Player */}
      <div className="bg-[#0B1426] border border-border-dark rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-neon/10 border border-neon/35 flex items-center justify-center text-neon shrink-0">
              <Film size={16} />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-white truncate">
                타로카드 3D 쇼케이스 영상 (HD · 15초)
              </div>
              <div className="text-[11px] text-text-light/55 truncate">
                풀컬러 메이저 아르카나 3D 플립 · 천체 링 · 사운드 포함
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowShowcaseVideo((prev) => !prev)}
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Play size={13} />
              <span>{showShowcaseVideo ? '영상 접기' : '영상 감상하기'}</span>
            </button>
            <a
              href="/tarot-showcase.mp4"
              download="ANY1_타로카드_영상.mp4"
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#070D19] hover:bg-[#111E38] border border-border-dark hover:border-neon/50 text-xs font-bold text-text-light/85 hover:text-neon transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download size={13} />
              <span>MP4 저장</span>
            </a>
          </div>
        </div>
        {showShowcaseVideo && (
          <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-border-dark/60">
            <div className="w-full aspect-video rounded-xl overflow-hidden bg-black border border-neon/25 mt-2">
              <video
                src="/tarot-showcase.mp4"
                controls
                autoPlay
                loop
                playsInline
                className="w-full h-full object-contain bg-black"
              />
            </div>
          </div>
        )}
      </div>

      {activeTab === 'reading' ? (
        <div className="space-y-6">
          {/* Step 1: Topic, Question, Spread */}
          <section className="bg-[#0B1426] border border-border-dark rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-black text-white">
                  1단계 · 오늘 어떤 고민을 물어볼까요?
                </h2>
                <p className="text-xs text-text-light/55 mt-0.5">
                  주제를 고르고 마음속 질문을 적거나 예시 문장을 눌러 바로 선택해 보세요.
                </p>
              </div>
              <span className="text-[11px] font-bold text-neon/90 tabular-nums shrink-0">
                {deckMode === 'major' ? '입문용 22장 덱' : '정통 78장 풀덱'} ·{' '}
                {allowReversed ? '정·역방향 포함' : '정방향만'}
              </span>
            </div>

            {/* Topic Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {TAROT_TOPICS.map((topic) => {
                const active = topic.id === topicId;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => setTopicId(topic.id)}
                    className={`min-h-[48px] px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-neon/15 border-neon text-white'
                        : 'bg-bg-dark border-border-dark text-text-light/70 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <div className={`text-xs font-black ${active ? 'text-neon' : 'text-white'}`}>
                      {topic.label}
                    </div>
                    <div className="text-[10px] text-text-light/50 mt-0.5 truncate">
                      {topic.shortDesc}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Question Input + Example Chips */}
            <div className="space-y-2.5">
              <label htmlFor="tarot-question-input" className="block text-xs font-bold text-text-light/80">
                궁금한 질문 적기 (비워두시면 선택한 주제로 자동 풀이해 드립니다)
              </label>
              <input
                id="tarot-question-input"
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={`예) ${selectedTopic.examples[0]}`}
                className="w-full min-h-[46px] bg-bg-dark border border-border-dark focus:border-neon rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-text-light/30 outline-none transition-colors"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {selectedTopic.examples.map((ex, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setQuestion(ex)}
                    className="min-h-[34px] px-3 py-1.5 rounded-lg bg-white/[0.03] hover:bg-neon/10 border border-border-dark hover:border-neon/40 text-[11px] text-text-light/75 hover:text-neon text-left transition-colors cursor-pointer"
                  >
                    “{ex}”
                  </button>
                ))}
              </div>
            </div>

            {/* Spread Selection */}
            <div className="space-y-2.5 pt-2 border-t border-border-dark">
              <div className="text-xs font-bold text-text-light/80">카드 뽑는 방식 고르기</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {TAROT_SPREADS.map((spread) => {
                  const active = spread.id === spreadId;
                  return (
                    <button
                      key={spread.id}
                      type="button"
                      onClick={() => handleChangeSpread(spread.id)}
                      className={`min-h-[64px] p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${
                        active
                          ? 'bg-neon/10 border-neon'
                          : 'bg-bg-dark border-border-dark hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-black ${active ? 'text-neon' : 'text-white'}`}>
                          {spread.name}
                        </span>
                        <span className="text-[10px] font-bold text-text-light/55 tabular-nums shrink-0">
                          {spread.cardCount}장
                        </span>
                      </div>
                      <p className="text-[11px] text-text-light/60 leading-snug">
                        {spread.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Beginner Options Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border-dark">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-text-light/60 mr-1">카드 구성:</span>
                <button
                  type="button"
                  onClick={() => handleChangeDeckMode('major')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    deckMode === 'major'
                      ? 'bg-white text-bg-dark border-white'
                      : 'bg-bg-dark text-text-light/70 border-border-dark hover:text-white'
                  }`}
                >
                  메이저 22장 (입문 추천)
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeDeckMode('full')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    deckMode === 'full'
                      ? 'bg-white text-bg-dark border-white'
                      : 'bg-bg-dark text-text-light/70 border-border-dark hover:text-white'
                  }`}
                >
                  정통 풀덱 78장
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-text-light/60 mr-1">방향 설정:</span>
                <button
                  type="button"
                  onClick={() => handleToggleReversed(true)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    allowReversed
                      ? 'bg-amber-300/15 text-amber-200 border-amber-300/50'
                      : 'bg-bg-dark text-text-light/65 border-border-dark hover:text-white'
                  }`}
                >
                  정·역방향 함께 보기
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleReversed(false)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    !allowReversed
                      ? 'bg-neon/15 text-neon border-neon/50'
                      : 'bg-bg-dark text-text-light/65 border-border-dark hover:text-white'
                  }`}
                >
                  정방향만 쉽게 보기
                </button>
              </div>
            </div>
          </section>

          {/* Step 2: Interactive Deck Pick */}
          <section className="bg-[#0B1426] border border-border-dark rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-black text-white">
                  2단계 · 질문을 떠올리며 카드를 직접 뽑아보세요
                </h2>
                <p className="text-xs text-text-light/60 mt-0.5 tabular-nums">
                  {allPicked
                    ? `${selectedSpread.cardCount}장을 모두 뽑았습니다. 아래에서 쉬운 카드 풀이와 AI 종합 리딩을 확인하세요.`
                    : `뒷면 카드 중 끌리는 카드를 ${remainingPicks}장 더 눌러 주세요 (${drawnCards.length}/${selectedSpread.cardCount} 선택됨)`}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!allPicked && (
                  <button
                    type="button"
                    onClick={handleAutoPickRemaining}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Wand2 size={14} />
                    <span>나머지 자동 뽑기</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => resetAndReshuffle()}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-bg-dark hover:bg-white/5 border border-border-dark hover:border-neon/50 text-xs font-bold text-text-light transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <RefreshCw size={14} />
                  <span>{allPicked ? '새로 섞어서 다시 뽑기' : '카드 다시 섞기'}</span>
                </button>
              </div>
            </div>

            {/* Face-down Spread Grid */}
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-11 gap-2 sm:gap-2.5">
              {tableCards.map((item, idx) => (
                <TarotCardBack
                  key={`${item.card.id}-${idx}`}
                  indexLabel={idx + 1}
                  selected={pickedTableIndices.includes(item.tableIdx)}
                  disabled={allPicked}
                  onClick={() => handlePickTableCard(item.tableIdx)}
                />
              ))}
            </div>

            {/* Drawn Slots Strip */}
            <div className="pt-4 border-t border-border-dark">
              <div className="text-xs font-bold text-text-light/75 mb-3">
                뽑힌 카드 자리 ({drawnCards.length}/{selectedSpread.cardCount})
              </div>
              <div
                className={`grid gap-3 ${
                  selectedSpread.cardCount === 1
                    ? 'grid-cols-1 max-w-[210px]'
                    : 'grid-cols-1 sm:grid-cols-3'
                }`}
              >
                {selectedSpread.positions.map((pos, idx) => {
                  const drawn = drawnCards[idx];
                  if (!drawn) {
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-dashed border-border-dark bg-bg-dark/60 p-4 flex flex-col items-center justify-center text-center min-h-[220px]"
                      >
                        <div className="w-8 h-8 rounded-full border border-border-dark flex items-center justify-center text-xs font-bold text-text-light/40 tabular-nums mb-2">
                          {idx + 1}
                        </div>
                        <div className="text-xs font-bold text-text-light/70">{pos.title}</div>
                        <div className="text-[11px] text-text-light/40 mt-1">{pos.hint}</div>
                      </div>
                    );
                  }

                  const isFocused = activeCardIdx === idx;
                  return (
                    <div
                      key={drawn.card.id + '-' + idx}
                      className={`rounded-xl p-1 transition-colors ${
                        isFocused ? 'ring-2 ring-neon' : ''
                      }`}
                    >
                      <TarotCardFace
                        card={drawn.card}
                        isReversed={drawn.isReversed}
                        positionTitle={drawn.positionTitle}
                        onClick={() => setActiveCardIdx(idx)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Step 3: Plain-Language Card Explanation + AI Synthesis */}
          {drawnCards.length > 0 && (
            <section className="space-y-5">
              {/* Immediate Plain-Language Card Encyclopedia Breakdown */}
              <div className="bg-[#0B1426] border border-border-dark rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border-dark">
                  <div>
                    <h2 className="text-sm sm:text-base font-black text-white">
                      3단계 · 뽑힌 카드 쉬운 뜻 바로 보기
                    </h2>
                    <p className="text-xs text-text-light/60 mt-0.5">
                      카드를 누르면 각 자리의 핵심 의미와 연애·금전·직장 조언을 한눈에 볼 수 있습니다.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleShareTarot}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-xs font-black text-amber-200 transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      <Share2 size={13} />
                      <span>카톡·친구 공유</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyTarotLink}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-bg-dark border border-border-dark hover:border-white/30 text-xs font-bold text-text-light/80 hover:text-white transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      {copiedLink ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                      <span>{copiedLink ? '링크 복사됨' : '링크 복사'}</span>
                    </button>
                    {drawnCards.length > 1 && (
                      <div className="flex flex-wrap gap-1.5">
                        {drawnCards.map((item, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setActiveCardIdx(idx)}
                            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                              activeCardIdx === idx
                                ? 'bg-neon text-bg-dark border-neon'
                                : 'bg-bg-dark text-text-light/75 border-border-dark hover:text-white'
                            }`}
                          >
                            {item.positionTitle}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {shareFeedback && (
                  <div className="rounded-xl border border-neon/35 bg-neon/10 px-3.5 py-2.5 text-xs font-bold text-neon">
                    {shareFeedback}
                  </div>
                )}

                {activeDrawnCard && (
                  <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-5 items-start">
                    <div className="max-w-[200px] mx-auto md:mx-0 w-full">
                      <TarotCardFace
                        card={activeDrawnCard.card}
                        isReversed={activeDrawnCard.isReversed}
                        positionTitle={activeDrawnCard.positionTitle}
                      />
                    </div>

                    <div className="space-y-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-text-light/60">
                          <span className="font-bold text-neon">{activeDrawnCard.positionTitle}</span>
                          <span>·</span>
                          <span>{activeDrawnCard.card.elementKo}</span>
                          <span>·</span>
                          <span
                            className={`font-bold ${
                              activeDrawnCard.isReversed ? 'text-amber-300' : 'text-emerald-300'
                            }`}
                          >
                            {activeDrawnCard.isReversed
                              ? '역방향 (잠시 점검·속도 조절 신호)'
                              : '정방향 (카드 기운이 자연스럽게 흐르는 상태)'}
                          </span>
                        </div>
                        <h3 className="text-lg sm:text-xl font-black text-white mt-1">
                          {activeDrawnCard.card.nameKo}{' '}
                          <span className="text-xs font-medium text-text-light/45">
                            {activeDrawnCard.card.nameEn}
                          </span>
                        </h3>
                      </div>

                      {/* Plain One-Liner Box */}
                      <div className="rounded-xl bg-white/[0.04] border border-white/10 p-4">
                        <div className="text-[11px] font-bold text-neon mb-1">
                          한눈에 보는 쉬운 결론
                        </div>
                        <p className="text-sm sm:text-base font-bold text-white leading-relaxed">
                          {activeDrawnCard.isReversed
                            ? activeDrawnCard.card.easyOneLinerReversed
                            : activeDrawnCard.card.easyOneLinerUpright}
                        </p>
                      </div>

                      {/* Keywords */}
                      <div className="text-xs text-text-light/75">
                        <span className="font-bold text-text-light/50 mr-2">핵심 키워드:</span>
                        <span className="font-semibold text-white">
                          {(activeDrawnCard.isReversed
                            ? activeDrawnCard.card.reversedKeywords
                            : activeDrawnCard.card.uprightKeywords
                          ).join(' · ')}
                        </span>
                      </div>

                      {/* Symbol Hint & Meaning */}
                      <div className="space-y-2 text-xs sm:text-sm text-text-light/85 leading-relaxed">
                        <p className="text-text-light/60 text-xs">
                          <strong className="text-text-light/85">카드 그림 이야기:</strong>{' '}
                          {activeDrawnCard.card.symbolHint}
                        </p>
                        <p>
                          {activeDrawnCard.isReversed
                            ? activeDrawnCard.card.reversedMeaning
                            : activeDrawnCard.card.uprightMeaning}
                        </p>
                      </div>

                      {/* Category Advice Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                        <div className="rounded-xl bg-bg-dark border border-border-dark p-3">
                          <div className="text-[11px] font-black text-rose-300 mb-1">연애 · 관계</div>
                          <p className="text-xs text-text-light/75 leading-relaxed">
                            {activeDrawnCard.card.loveAdvice}
                          </p>
                        </div>
                        <div className="rounded-xl bg-bg-dark border border-border-dark p-3">
                          <div className="text-[11px] font-black text-amber-300 mb-1">금전 · 계약</div>
                          <p className="text-xs text-text-light/75 leading-relaxed">
                            {activeDrawnCard.card.moneyAdvice}
                          </p>
                        </div>
                        <div className="rounded-xl bg-bg-dark border border-border-dark p-3">
                          <div className="text-[11px] font-black text-sky-300 mb-1">직장 · 할 일</div>
                          <p className="text-xs text-text-light/75 leading-relaxed">
                            {activeDrawnCard.card.workAdvice}
                          </p>
                        </div>
                      </div>

                      {/* Today's Action Tip */}
                      <div className="rounded-xl bg-neon/5 border border-neon/25 p-3.5 text-xs text-text-light/90">
                        <span className="font-black text-neon mr-2">오늘 바로 해볼 작은 행동:</span>
                        <span>{activeDrawnCard.card.todayAction}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* AI Integrated Narrative Synthesis */}
              <div className="bg-[#0B1426] border border-neon/35 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-white">
                      뽑은 카드를 질문에 맞춰 하나로 연결한 AI 종합 리딩
                    </h3>
                    <p className="text-xs text-text-light/60 mt-0.5">
                      내 질문과 {selectedSpread.cardCount}장의 카드 조합을 이어서 알기 쉽게 풀이해 드립니다.
                    </p>
                  </div>

                  {allPicked && !aiReading && (
                    <button
                      type="button"
                      onClick={() => handleRequestAiReading()}
                      disabled={isAiLoading}
                      className="min-h-[46px] px-5 py-2.5 rounded-xl bg-neon hover:bg-[#f2d488] text-bg-dark text-xs sm:text-sm font-extrabold transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 shrink-0"
                    >
                      {isAiLoading ? (
                        <>
                          <Loader2 size={15} className="animate-spin" />
                          <span>카드 연결 해석 작성 중...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles size={15} />
                          <span>AI 종합 리딩 받기</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {!allPicked && (
                  <p className="text-xs text-amber-300/90">
                    위에서 카드 {remainingPicks}장을 더 뽑으면 내 질문에 맞춘 AI 종합 리딩을 받으실 수 있습니다.
                  </p>
                )}

                {aiError && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200 leading-relaxed">
                    {aiError}
                  </div>
                )}

                {aiReading && (
                  <div className="space-y-4 pt-2 border-t border-border-dark">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-neon">
                        질문: {(question || '').trim() || selectedTopic.examples[0]}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleShareTarot}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-[11px] font-black text-amber-200 transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <Share2 size={12} />
                          <span>카톡 공유</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCopyReading}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-bg-dark border border-border-dark hover:border-neon/40 text-[11px] font-bold text-text-light/80 hover:text-neon transition-colors cursor-pointer flex items-center gap-1"
                        >
                          {copiedReading ? <Check size={12} /> : <Copy size={12} />}
                          <span>{copiedReading ? '복사됨' : '결과 복사'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestAiReading()}
                          disabled={isAiLoading}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-bg-dark border border-border-dark hover:border-neon/40 text-[11px] font-bold text-text-light/80 hover:text-neon transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <RotateCcw size={12} />
                          <span>다시 풀이</span>
                        </button>
                      </div>
                    </div>

                    <div className="prose prose-invert max-w-none text-sm text-text-light/90 leading-relaxed space-y-2">
                      <ReactMarkdown>{aiReading}</ReactMarkdown>
                    </div>

                    {/* Follow-up Question */}
                    <div className="pt-4 border-t border-border-dark flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={followUpInput}
                        onChange={(e) => setFollowUpInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && followUpInput.trim()) {
                            handleRequestAiReading(followUpInput.trim());
                          }
                        }}
                        placeholder="방금 뽑은 카드 기준으로 더 궁금한 점을 물어보세요 (예: 언제쯤 연락하는 게 좋을까요?)"
                        className="flex-grow min-h-[44px] bg-bg-dark border border-border-dark focus:border-neon rounded-xl px-4 py-2 text-xs sm:text-sm text-white placeholder:text-text-light/30 outline-none"
                      />
                      <button
                        type="button"
                        disabled={isAiLoading || !followUpInput.trim()}
                        onClick={() => handleRequestAiReading(followUpInput.trim())}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-neon text-bg-dark text-xs font-black transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                      >
                        {isAiLoading ? '답변 작성 중...' : '추가 질문하기'}
                      </button>
                    </div>
                  </div>
                )}

                {/* 뽑은 카드 풀이 맨 아래: 부족한 기운을 채우는 유료 심층 풀이 잠금 미리보기
                    - 이용권 사용 중·관리자에게는 카드가 스스로 숨겨집니다. */}
                {allPicked && (
                  <PaidDeepDiveTeaser variant="energy" autoHideForMembers featureLabel="타로 보기" />
                )}
              </div>
            </section>
          )}
        </div>
      ) : (
        /* Tab 2: Beginner Guide & Full 78-Card Encyclopedia */
        <div className="space-y-6">
          {/* Beginner 1-Minute Guide */}
          <section className="bg-[#0B1426] border border-border-dark rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2">
              <HelpCircle size={18} className="text-neon shrink-0" />
              <h2 className="text-base font-black text-white">
                타로가 처음이신가요? 1분 만에 보는 쉬운 안내
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-xl bg-bg-dark border border-border-dark p-4 space-y-1.5">
                <div className="text-xs font-black text-neon">1. 타로는 점을 치기보다 거울이에요</div>
                <p className="text-xs text-text-light/75 leading-relaxed">
                  "무조건 이렇게 된다"고 겁주는 도구가 아니라, 지금 내 상황과 마음의 흐름을 그림으로 비춰 보고 더 좋은 선택을 찾도록 도와주는 카드입니다.
                </p>
              </div>
              <div className="rounded-xl bg-bg-dark border border-border-dark p-4 space-y-1.5">
                <div className="text-xs font-black text-amber-300">2. 역방향이 나와도 무섭지 않아요</div>
                <p className="text-xs text-text-light/75 leading-relaxed">
                  카드가 거꾸로(역방향) 나오면 무조건 흉한 게 아니라 "속도를 조금 늦추고 빠진 걸 한 번 점검해 보자" 또는 "곧 안 좋은 흐름이 풀린다"는 신호입니다.
                </p>
              </div>
              <div className="rounded-xl bg-bg-dark border border-border-dark p-4 space-y-1.5">
                <div className="text-xs font-black text-emerald-300">3. 질문은 구체적일수록 잘 맞아요</div>
                <p className="text-xs text-text-light/75 leading-relaxed">
                  "내 미래 어때?"보다 "이번 달 이직 준비를 시작해도 괜찮을까요?"처럼 시기나 대상을 좁혀 질문하면 카드 뜻이 훨씬 또렷하게 읽힙니다.
                </p>
              </div>
            </div>

            {/* 5 Suit Meanings */}
            <div className="space-y-2.5 pt-2 border-t border-border-dark">
              <h3 className="text-xs font-black text-text-light/85">
                타로 카드 5가지 종류 한눈에 구분하기
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {TAROT_SUIT_GUIDE.map((item) => (
                  <div
                    key={item.suit}
                    className="rounded-xl bg-bg-dark border border-border-dark p-3.5 space-y-1.5"
                  >
                    <div className="text-xs font-black text-white">{item.name}</div>
                    <div className="text-[11px] font-bold text-neon">{item.element}</div>
                    <p className="text-[11px] text-text-light/65 leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Searchable 78-Card Encyclopedia */}
          <section className="bg-[#0B1426] border border-border-dark rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-white">
                  타로 카드 전체 도감 (78장 쉬운 해설)
                </h2>
                <p className="text-xs text-text-light/60 mt-0.5">
                  카드를 누르면 정방향·역방향 의미와 실생활 조언을 자세히 보실 수 있습니다.
                </p>
              </div>

              <div className="relative min-w-[230px]">
                <Search
                  size={14}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-light/35"
                />
                <input
                  type="text"
                  value={guideSearch}
                  onChange={(e) => setGuideSearch(e.target.value)}
                  placeholder="카드 이름이나 키워드 검색 (예: 태양, 사랑)"
                  className="w-full min-h-[42px] bg-bg-dark border border-border-dark focus:border-neon rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-text-light/30 outline-none"
                />
              </div>
            </div>

            {/* Suit Filters */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all', label: '전체 78장' },
                { id: 'major', label: '메이저 22장' },
                { id: 'wands', label: '완드 · 불 (14)' },
                { id: 'cups', label: '컵 · 물 (14)' },
                { id: 'swords', label: '소드 · 바람 (14)' },
                { id: 'pentacles', label: '펜타클 · 땅 (14)' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGuideSuitFilter(tab.id as 'all' | TarotSuit)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    guideSuitFilter === tab.id
                      ? 'bg-neon text-bg-dark border-neon'
                      : 'bg-bg-dark text-text-light/70 border-border-dark hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Selected Card Spotlight */}
            {selectedGuideCard && (
              <div className="rounded-2xl bg-bg-dark border border-neon/35 p-5 grid grid-cols-1 md:grid-cols-[180px_1fr] gap-5 items-start">
                <div className="max-w-[180px] mx-auto md:mx-0 w-full space-y-2">
                  <TarotCardFace card={selectedGuideCard} isReversed={guideShowReversed} />
                  <button
                    type="button"
                    onClick={() => setGuideShowReversed((prev) => !prev)}
                    className="w-full min-h-[38px] rounded-lg border border-border-dark hover:border-neon/50 text-xs font-bold text-text-light/80 hover:text-neon transition-colors cursor-pointer"
                  >
                    {guideShowReversed ? '정방향 뜻 보기 ↑' : '역방향 뜻 보기 ↓'}
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-text-light/60">
                    <span className="font-bold text-neon">{selectedGuideCard.elementKo}</span>
                    <span>·</span>
                    <span>
                      {guideShowReversed ? '역방향 해설 보는 중' : '정방향 해설 보는 중'}
                    </span>
                  </div>
                  <h3 className="text-lg font-black text-white">
                    {selectedGuideCard.nameKo}{' '}
                    <span className="text-xs font-normal text-text-light/45">
                      {selectedGuideCard.nameEn}
                    </span>
                  </h3>
                  <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3.5 text-sm font-bold text-white">
                    {guideShowReversed
                      ? selectedGuideCard.easyOneLinerReversed
                      : selectedGuideCard.easyOneLinerUpright}
                  </div>
                  <p className="text-xs sm:text-sm text-text-light/85 leading-relaxed">
                    {guideShowReversed
                      ? selectedGuideCard.reversedMeaning
                      : selectedGuideCard.uprightMeaning}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
                    <div className="rounded-xl bg-[#0B1426] border border-border-dark p-3">
                      <span className="block font-black text-rose-300 mb-1">연애</span>
                      <span className="text-text-light/75">{selectedGuideCard.loveAdvice}</span>
                    </div>
                    <div className="rounded-xl bg-[#0B1426] border border-border-dark p-3">
                      <span className="block font-black text-amber-300 mb-1">금전</span>
                      <span className="text-text-light/75">{selectedGuideCard.moneyAdvice}</span>
                    </div>
                    <div className="rounded-xl bg-[#0B1426] border border-border-dark p-3">
                      <span className="block font-black text-sky-300 mb-1">직장</span>
                      <span className="text-text-light/75">{selectedGuideCard.workAdvice}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Cards Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
              {filteredGuideCards.map((card) => {
                const isSelected = selectedGuideCard?.id === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setSelectedGuideCard(card)}
                    className={`min-h-[92px] p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                      isSelected
                        ? 'bg-neon/15 border-neon'
                        : 'bg-bg-dark border-border-dark hover:border-white/30'
                    }`}
                  >
                    <img
                      src={getTarotCardArtwork(card)}
                      alt={card.nameKo}
                      loading="lazy"
                      draggable={false}
                      className="w-10 aspect-[2/3] rounded-md object-cover border border-[#E6C26D]/40 shrink-0"
                    />
                    <div className="min-w-0 flex-1 flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-text-light/50 tabular-nums">
                        <span>{card.numberLabel}</span>
                        <span className={card.arcana === 'major' ? 'text-neon' : 'text-text-light/45'}>
                          {card.arcana === 'major' ? '메이저' : card.elementKo.split('·')[0].trim()}
                        </span>
                      </div>
                      <div className="text-xs font-black text-white mt-1 leading-snug truncate">
                        {card.nameKo}
                      </div>
                      <div className="text-[10px] text-text-light/50 truncate mt-0.5">
                        {card.uprightKeywords.slice(0, 2).join(' · ')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
