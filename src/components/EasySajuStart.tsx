import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Sparkles, Clock, User, Heart, Moon, ShieldCheck } from 'lucide-react';

/**
 * 2026-12-16: 첫 화면을 일반인 눈높이로 바꾼 '간편 시작' 카드.
 *
 * 사장님이 유튜브 사주 프로그램 사례를 보고 "내 것은 일반인들이 보기에 너무 어려워서
 * 이것처럼 쉽게 만들어야 될 것 같다"고 하셔서,
 *   ① 고민(주제) 하나 고르기 → ② 이름·생년월일시 넣기 → 결과 바로 보기
 * 두 단계로 정리했습니다. 2026-12-17에는 첫 화면 맨 위 메인을 소개 영상·히어로 배너로
 * 되돌리고, 이 간편 시작 카드는 그 바로 아래에 이어지도록 했습니다.
 *
 * 입력값은 사이트의 기존 저장 키(any1_saju_*)에 그대로 적어 두기 때문에
 * 정밀 사주 화면(FeatureDetail)·오늘의 운세 화면과 생년월일시가 자동으로 이어집니다.
 */

export type EasyTopicId = 'newyear' | 'love' | 'work' | 'money' | 'today';

type EasyTopic = {
  id: EasyTopicId;
  emoji: string;
  label: string;
  /** 사주 풀이로 보낼 때 함께 전달할 상담 주제 */
  topic?: string;
  /** 상담 주제에 맞춰 AI에게 건넬 실제 질문 */
  question?: string;
};

export const EASY_TOPICS: EasyTopic[] = [
  {
    id: 'newyear',
    emoji: '🌅',
    label: '2027 신년운세',
    topic: '2027년 신년운세',
    question:
      '2027년(정미년) 새해에 내 사주에 들어오는 운이 어떤지 알려주세요. 새해에 특히 좋은 달과 조심할 달, 새해에 시작하면 좋은 일을 쉬운 말로 알려주세요.'
  },
  {
    id: 'love',
    emoji: '💘',
    label: '연애·재회·궁합',
    topic: '연애·재회·궁합',
    question:
      '연애와 인연(재회·궁합 포함)이 궁금합니다. 좋은 인연이 들어오는 시기, 연애할 때 조심할 점, 상대에게 어떻게 다가가면 좋을지 쉬운 말로 알려주세요.'
  },
  {
    id: 'work',
    emoji: '📝',
    label: '시험·취업·이직운',
    topic: '시험·취업·이직운',
    question:
      '시험·취업·이직운이 궁금합니다. 합격이나 좋은 자리를 잡을 수 있는 시기, 준비할 때 유리한 점, 조심해야 할 시기를 쉬운 말로 알려주세요.'
  },
  {
    id: 'money',
    emoji: '💰',
    label: '재물·사업운',
    topic: '재물·사업운',
    question:
      '재물과 사업운이 궁금합니다. 돈이 들어오는 시기와 새는 시기, 사업이나 투자를 시작해도 좋은 때와 조심할 때를 쉬운 말로 알려주세요.'
  },
  {
    id: 'today',
    emoji: '🔮',
    label: '오늘의 운세·타로'
  }
];

/** 태어난 시간 선택지 — 사이트의 12지시(時辰) 기준을 일상 말로 풀어 씁니다. */
const HOUR_OPTIONS: { label: string; value: string }[] = [
  { label: '시간 모름 (그래도 볼 수 있어요)', value: 'unknown' },
  { label: '밤 12시쯤 (자시)', value: '00:30' },
  { label: '새벽 2시쯤 (축시)', value: '02:30' },
  { label: '새벽 4시쯤 (인시)', value: '04:00' },
  { label: '아침 6시쯤 (묘시)', value: '06:30' },
  { label: '아침 8시쯤 (진시)', value: '08:30' },
  { label: '오전 10시쯤 (사시)', value: '10:30' },
  { label: '낮 12시쯤 (오시)', value: '12:30' },
  { label: '오후 2시쯤 (미시)', value: '14:30' },
  { label: '오후 4시쯤 (신시)', value: '16:30' },
  { label: '저녁 6시쯤 (유시)', value: '18:30' },
  { label: '저녁 8시쯤 (술시)', value: '20:30' },
  { label: '밤 10시쯤 (해시)', value: '22:30' }
];

type Props = {
  /** 선택된 고민 주제 (부모가 관리하면 배너 등에서도 함께 바꿀 수 있습니다) */
  topicId?: EasyTopicId;
  onTopicChange?: (topicId: EasyTopicId) => void;
  /** 사주 풀이 화면으로 넘길 때 (주제 id 전달) */
  onStartSaju: (topicId: EasyTopicId) => void;
  /** 오늘의 운세·궁합 화면으로 넘길 때 */
  onOpenToday: () => void;
  /** 타로 화면으로 넘길 때 */
  onOpenTarot: () => void;
  /** 남은 무료 체험 횟수 (없으면 표시하지 않음) */
  freeRemaining?: number | null;
  isMembershipActive?: boolean;
};

export const EasySajuStart: React.FC<Props> = ({
  topicId: controlledTopicId,
  onTopicChange,
  onStartSaju,
  onOpenToday,
  onOpenTarot,
  freeRemaining = null,
  isMembershipActive = false
}) => {
  const [internalTopicId, setInternalTopicId] = useState<EasyTopicId>('newyear');
  const topicId = controlledTopicId ?? internalTopicId;
  const setTopicId = onTopicChange ?? setInternalTopicId;

  const [name, setName] = useState(() => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem('any1_saju_name') || '';
  });
  const [year, setYear] = useState(() => {
    if (typeof window === 'undefined') return '1990';
    return localStorage.getItem('any1_saju_year') || '1990';
  });
  const [month, setMonth] = useState(() => {
    if (typeof window === 'undefined') return '1';
    return localStorage.getItem('any1_saju_month') || '1';
  });
  const [day, setDay] = useState(() => {
    if (typeof window === 'undefined') return '1';
    return localStorage.getItem('any1_saju_day') || '1';
  });
  const [hour, setHour] = useState(() => {
    if (typeof window === 'undefined') return '12:30';
    const saved = localStorage.getItem('any1_saju_hour');
    return saved || '12:30';
  });
  const [calendar, setCalendar] = useState<'solar' | 'lunar'>(() => {
    if (typeof window === 'undefined') return 'solar';
    return localStorage.getItem('any1_saju_calendar') === 'lunar' ? 'lunar' : 'solar';
  });
  const [gender, setGender] = useState<'male' | 'female'>(() => {
    if (typeof window === 'undefined') return 'male';
    return localStorage.getItem('any1_saju_gender') === 'female' ? 'female' : 'male';
  });

  const [isExampleBirth] = useState(() => typeof window === 'undefined' || !localStorage.getItem('any1_saju_year'));
  const years = useMemo(() => Array.from({ length: 97 }, (_, i) => 2026 - i), []);
  const selectedTopic = EASY_TOPICS.find((t) => t.id === topicId) || EASY_TOPICS[0];
  const isTodayFlow = topicId === 'today';

  const saveBirthInfo = () => {
    if (typeof window === 'undefined') return;
    localStorage.setItem('any1_saju_name', name.trim());
    localStorage.setItem('any1_saju_year', year);
    localStorage.setItem('any1_saju_month', month);
    localStorage.setItem('any1_saju_day', day);
    localStorage.setItem('any1_saju_hour', hour);
    localStorage.setItem('any1_saju_calendar', calendar);
    localStorage.setItem('any1_saju_leap', 'false');
    localStorage.setItem('any1_saju_gender', gender);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveBirthInfo();

    if (isTodayFlow) {
      onOpenToday();
      return;
    }

    localStorage.setItem('any1_saju_consultationTopic', selectedTopic.topic || '');
    localStorage.setItem('any1_saju_clientQuestion', selectedTopic.question || '');
    onStartSaju(topicId);
  };

  const selectClass =
    'w-full min-h-[48px] appearance-none rounded-xl border border-[#1D2B46] bg-[#070D19] px-3 text-sm font-bold text-text-light outline-none focus:border-neon cursor-pointer';
  const labelClass = 'mb-1.5 block text-[11px] font-black uppercase tracking-wider text-neon';

  return (
    <section
      id="easy-start"
      aria-label="간편 사주 시작"
      className="mx-auto w-full max-w-3xl rounded-3xl border border-neon/30 bg-[#0B1426]/95 p-5 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
    >
      {/* 제목 */}
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-300">
          <Check size={12} /> 회원가입·결제 없이 · 보통 1분 정도
        </span>
        <h2 className="mt-3 font-serif text-[1.6rem] sm:text-4xl font-bold leading-[1.22] tracking-tight text-white">
          지금 걱정되는 것,
          <br className="sm:hidden" /> <span className="text-neon">하나만</span> 골라 주세요
        </h2>
        <p className="mx-auto mt-2.5 max-w-xl text-[13px] sm:text-[15px] leading-relaxed text-text-light/75">
          어려운 한자 없이, <strong className="text-white">쉬운 말로</strong> 알려드려요.
          <br className="hidden sm:block" />
          <span className="sm:hidden"> </span>생년월일만 넣으면 바로 볼 수 있어요.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        {/* ① 고민 선택 */}
        <div>
          <div className="mb-2.5 flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-neon text-[12px] font-black text-bg-dark">
              1
            </span>
            <span className="text-sm font-black text-white">어떤 게 궁금하세요?</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {EASY_TOPICS.map((topic) => {
              const isSelected = topic.id === topicId;
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => setTopicId(topic.id)}
                  aria-pressed={isSelected}
                  className={`flex min-h-[54px] items-center gap-2 rounded-2xl border px-3 py-2 text-left text-[12.5px] sm:text-[13px] font-extrabold leading-snug transition-all cursor-pointer ${
                    isSelected
                      ? 'border-neon bg-neon text-bg-dark shadow-[0_8px_22px_rgba(230,194,109,0.25)]'
                      : 'border-[#1D2B46] bg-[#070D19] text-text-light/80 hover:border-neon/55 hover:text-white'
                  }`}
                >
                  <span className="text-base leading-none">{topic.emoji}</span>
                  <span className="min-w-0">{topic.label}</span>
                  {isSelected && <Check size={14} className="ml-auto shrink-0" />}
                </button>
              );
            })}
          </div>
          {isTodayFlow && (
            <p className="mt-2 flex items-start gap-1.5 rounded-xl border border-neon/25 bg-neon/[0.07] px-3 py-2 text-[11.5px] leading-relaxed text-text-light/80">
              <Moon size={13} className="mt-0.5 shrink-0 text-neon" />
              <span>
                오늘의 운세와 궁합은 <strong className="text-white">횟수 차감 없이 무료</strong>예요.
                타로 카드는 아래 &lsquo;타로 보기&rsquo;에서 바로 뽑을 수 있어요.
              </span>
            </p>
          )}
        </div>

        {/* ② 이름·생년월일시 */}
        <div>
          <div className="mb-2.5 flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-neon text-[12px] font-black text-bg-dark">
              2
            </span>
            <span className="text-sm font-black text-white">생년월일만 알려 주세요</span>
            <span className="text-[11px] font-semibold text-text-light/45">이름은 안 써도 돼요</span>
          </div>

          {isExampleBirth && (
            <p className="mb-2.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-[12px] font-bold text-amber-200">
              아래 생년월일은 예시입니다. 본인 생년월일로 바꿔 주세요.
            </p>
          )}
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
            {/* 이름 */}
            <div className="col-span-3 sm:col-span-1">
              <label className="mb-1.5 flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-neon">
                <User size={11} /> 이름 (선택)
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={12}
                placeholder="예: 김상술"
                className="w-full min-h-[48px] rounded-xl border border-[#1D2B46] bg-[#070D19] px-3 text-sm font-bold text-text-light placeholder:text-text-light/30 outline-none focus:border-neon"
              />
            </div>

            {/* 생년월일 */}
            <div>
              <label className={labelClass}>태어난 해</label>
              <select value={year} onChange={(e) => setYear(e.target.value)} className={selectClass}>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}년
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>태어난 달</label>
              <select value={month} onChange={(e) => setMonth(e.target.value)} className={selectClass}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {m}월
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>태어난 날</label>
              <select value={day} onChange={(e) => setDay(e.target.value)} className={selectClass}>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {d}일
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {/* 시간 */}
            <div className="sm:col-span-2">
              <label className="mb-1.5 flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-neon">
                <Clock size={11} /> 태어난 시간
              </label>
              <select value={hour} onChange={(e) => setHour(e.target.value)} className={selectClass}>
                {HOUR_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* 성별 */}
            <div>
              <label className={labelClass}>성별</label>
              <div className="flex gap-2">
                {(
                  [
                    { value: 'male', label: '남성' },
                    { value: 'female', label: '여성' }
                  ] as const
                ).map((g) => (
                  <button
                    key={g.value}
                    type="button"
                    onClick={() => setGender(g.value)}
                    aria-pressed={gender === g.value}
                    className={`min-h-[48px] flex-1 rounded-xl border text-sm font-extrabold transition-colors cursor-pointer ${
                      gender === g.value
                        ? 'border-neon bg-neon/15 text-neon'
                        : 'border-[#1D2B46] bg-[#070D19] text-text-light/60 hover:text-white'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 양력/음력 */}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-text-light/55">달력</span>
            {(
              [
                { value: 'solar', label: '양력 (보통 이거예요)' },
                { value: 'lunar', label: '음력' }
              ] as const
            ).map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setCalendar(c.value)}
                aria-pressed={calendar === c.value}
                className={`min-h-[36px] rounded-lg border px-3 text-[11.5px] font-bold transition-colors cursor-pointer ${
                  calendar === c.value
                    ? 'border-neon/60 bg-neon/15 text-neon'
                    : 'border-[#1D2B46] bg-[#070D19] text-text-light/55 hover:text-white'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* 결과 보기 */}
        <div className="space-y-2.5">
          <button
            type="submit"
            className="group flex w-full min-h-[58px] items-center justify-center gap-2 rounded-2xl bg-neon text-[15px] sm:text-base font-black text-bg-dark shadow-[0_12px_30px_rgba(230,194,109,0.3)] transition-all hover:bg-[#f2d488] active:scale-[0.995] cursor-pointer"
          >
            <Sparkles size={18} />
            <span>{isTodayFlow ? '오늘의 운세 무료로 보기' : '내 사주 바로 보기'}</span>
            <ArrowRight size={17} className="transition-transform group-hover:translate-x-0.5" />
          </button>
          <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-[11.5px] font-semibold text-text-light/55">
            <span className="text-emerald-300">결제 없이 무료</span>
            <span className="text-text-light/25">·</span>
            <span>
              {isMembershipActive
                ? '이용권 이용 중 (횟수 제한 없음)'
                : freeRemaining === null
                  ? '통합 무료 체험 제공'
                  : `통합 무료 체험 ${freeRemaining}회 남음`}
            </span>
            <span className="text-text-light/25">·</span>
            <span>보통 1분 정도 걸려요</span>
          </p>
          {isTodayFlow && (
            <button
              type="button"
              onClick={onOpenTarot}
              className="mx-auto flex min-h-[40px] items-center gap-1.5 rounded-xl border border-neon/35 bg-[#111D35] px-4 text-[12px] font-bold text-neon transition-colors hover:border-neon cursor-pointer"
            >
              <Heart size={13} /> 타로 카드 바로 뽑기
            </button>
          )}
        </div>
      </form>

      {/* 안내 한 줄 */}
      <p className="mt-5 flex items-start justify-center gap-1.5 border-t border-[#1D2B46] pt-4 text-center text-[11px] leading-relaxed text-text-light/50">
        <ShieldCheck size={12} className="mt-0.5 shrink-0 text-emerald-400/80" />
        <span>이름·생년월일시는 이 기기에만 저장돼요. 회원가입 없이 바로 볼 수 있어요.</span>
      </p>
    </section>
  );
};

export default EasySajuStart;
