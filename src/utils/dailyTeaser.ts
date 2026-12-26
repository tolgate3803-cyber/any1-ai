/**
 * 2026-12-26: 무료 오늘의 운세 결과 맨 끝 「내 2027 정미년, 핵심 3가지는 여기까지만 열려요」 잠금 예고 카드의 개인화 문구.
 *
 * - 무료 오늘의 운세(/api/fortune/daily)가 이미 계산해 준 내 사주(일주·띠·부족한 기운)만으로
 *   결정론적으로 만듭니다. 정밀 풀이의 실제 내용을 지어내지 않고, 무엇이 잠겨 있는지만 알려 줍니다.
 * - 2027 정미년 천간 丁(정·불)이 내 일간(日干)에 들어오는 십성은 서버 manseryeokEngine의
 *   TEN_GODS_MAP[일간]['丁']과 같은 값입니다(클라이언트 번들에 만세력 라이브러리를 끌어오지 않도록
 *   이 카드에 필요한 10개 값만 옮겨 두었습니다).
 * - 공포 마케팅(사고·재앙 예고)은 쓰지 않고, 정중한 사주·명리 톤으로 생활어로 풀어 씁니다.
 */

const STEM_KR: Record<string, string> = {
  甲: '갑', 乙: '을', 丙: '병', 丁: '정', 戊: '무',
  己: '기', 庚: '경', 辛: '신', 壬: '임', 癸: '계'
};

const BRANCH_KR: Record<string, string> = {
  子: '자', 丑: '축', 寅: '인', 卯: '묘', 辰: '진', 巳: '사',
  午: '오', 未: '미', 申: '신', 酉: '유', 戌: '술', 亥: '해'
};

const BRANCH_ANIMAL: Record<string, string> = {
  子: '쥐', 丑: '소', 寅: '호랑이', 卯: '토끼', 辰: '용', 巳: '뱀',
  午: '말', 未: '양', 申: '원숭이', 酉: '닭', 戌: '개', 亥: '돼지'
};

/** 서버 manseryeokEngine TEN_GODS_MAP[일간]['丁'] — 2027 정미년의 천간 丁(정)이 내 일간에 드는 십성 */
const TEN_GOD_2027: Record<string, string> = {
  甲: '상관', 乙: '식신', 丙: '겁재', 丁: '비견',
  戊: '정인', 己: '편인', 庚: '정관', 辛: '편관',
  壬: '정재', 癸: '편재'
};

const YANG_STEMS = new Set(['甲', '丙', '戊', '庚', '壬']);

type TenGodGroup = 'wealth' | 'output' | 'career' | 'support' | 'self';

function groupOf(tenGod: string): TenGodGroup {
  if (/재/.test(tenGod)) return 'wealth';
  if (/식/.test(tenGod)) return 'output';
  if (/관/.test(tenGod)) return 'career';
  if (/인/.test(tenGod)) return 'support';
  return 'self';
}

/** 2027 정미년 지지 未(미)·양 과 내 지지(일지 또는 띠)의 관계 */
type BranchRel = 'yukhap' | 'chung' | 'samhap' | 'same' | 'plain';

function relationWith2027(branch: string): BranchRel {
  if (branch === '午') return 'yukhap'; // 午未 육합
  if (branch === '丑') return 'chung'; // 丑未 충
  if (branch === '亥' || branch === '卯') return 'samhap'; // 亥卯未 삼합
  if (branch === '未') return 'same';
  return 'plain';
}

const REL_WORD: Record<BranchRel, string> = {
  yukhap: '육합(六合)',
  chung: '충(沖)',
  samhap: '삼합(三合)',
  same: '같은 기운',
  plain: ''
};

/** 받침 유무에 따라 '으로' / '로' 조사를 고릅니다 (예: 편관으로, 겁재로). */
function roParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1);
  const hasBatchim = code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0;
  return hasBatchim ? '으로' : '로';
}

export interface DailyTeaserSource {
  /** 예: '乙丑(을축)' 또는 '乙丑' */
  dayPillar?: string;
  /** 예: '庚午' */
  yearPillar?: string;
  /** 예: '금(金)' */
  missingElement?: string;
}

export interface DailyTeaserRow {
  emoji: string;
  label: string;
  /** 읽히는 1줄 예고 (**강조** 부분은 금색 굵은 글씨로 표시) */
  teaser: string;
  /** 흐림 처리해 잠가 둘 상세 안내(무엇이 열리는지) */
  locked: string;
}

export interface DailyTeaser {
  /** 예: '신유(辛酉) 일주 · 개띠(戌)' */
  identity: string;
  /** 예: '2027 정미년 丁(정) 화 기운이 내 일간 신(辛)에 ‘편관’으로 들어와요' */
  basis: string;
  /** 예: '부족한 목(木) 기운 보충' (없으면 빈 문자열) */
  refill: string;
  rows: DailyTeaserRow[];
}

function parsePillar(raw: unknown): { stem: string; branch: string } | null {
  const m = String(raw || '').match(/([甲乙丙丁戊己庚辛壬癸])([子丑寅卯辰巳午未申酉戌亥])/);
  if (!m) return null;
  return { stem: m[1], branch: m[2] };
}

export function buildDailyTeaser(source?: DailyTeaserSource | null): DailyTeaser | null {
  if (!source) return null;
  const day = parsePillar(source.dayPillar);
  const year = parsePillar(source.yearPillar);
  if (!day || !year) return null;

  const { stem: dayStem, branch: dayBranch } = day;
  const { branch: yearBranch } = year;
  const stemKR = STEM_KR[dayStem] || dayStem;
  const dayBranchKR = BRANCH_KR[dayBranch] || dayBranch;
  const animal = BRANCH_ANIMAL[yearBranch] || '해당';
  const missing = String(source.missingElement || '').trim();
  const tenGod = TEN_GOD_2027[dayStem] || '비견';
  const group = groupOf(tenGod);
  const stemLabel = `${stemKR}(${dayStem})`;

  const yearRel = relationWith2027(yearBranch);
  const dayRel = relationWith2027(dayBranch);

  // ── 1. 재물·지출 포인트 ─────────────────────────────────────────────
  const MONEY: Record<TenGodGroup, { teaser: string; locked: string }> = {
    wealth: {
      teaser: `2027 정미년, ${stemLabel} 일간에게 **재물 기운(재성)**이 들어오는 해 — 돈이 모이는 달과 새는 달이 뚜렷이 갈립니다.`,
      locked: '돈이 모이는 달 3개월 · 새는 달 2개월, 그 달에 피해야 할 지출 항목'
    },
    output: {
      teaser: `2027 정미년, 내 재능이 결과물이 되어 **수입으로 이어지는 해** — 벌어들인 만큼 새는 달도 함께 있어요.`,
      locked: '재능이 수익으로 이어지는 달 · 돈이 새는 달과 막는 법'
    },
    career: {
      teaser: `2027 정미년, 책임과 자리가 커지는 해 — **들어오는 돈은 단단해지고, 지출을 살필 달**이 따로 있어요.`,
      locked: '수입이 단단해지는 달 · 큰 지출을 미뤄 둘 달과 기준'
    },
    support: {
      teaser: `2027 정미년, 귀인과 문서에서 도움이 오는 해 — **고정지출이 새는 달**만 막으면 한 해가 편안해요.`,
      locked: '도움이 오는 달 · 고정지출이 새는 달과 줄일 항목'
    },
    self: {
      teaser: `2027 정미년, 내 힘으로 길을 여는 해 — **같이 나누는 지출**과 혼자 모으는 달이 갈립니다.`,
      locked: '같이 쓰면 새는 달 · 혼자 모으는 달과 지키는 법'
    }
  };
  const money = MONEY[group];
  const moneyLocked = missing ? `${money.locked} · 부족한 ${missing} 기운을 채우는 달` : money.locked;

  // ── 2. 귀인·인연 포인트 ─────────────────────────────────────────────
  const PEOPLE: Record<BranchRel, { teaser: string; locked: string }> = {
    yukhap: {
      teaser: `${animal}띠(${yearBranch})와 정미년(未)은 육합(六合) — **가까이 둘 인연**이 귀인으로 와요.`,
      locked: '귀인이 되어 줄 상대의 성향 · 인연이 가까워지는 달'
    },
    chung: {
      teaser: `${animal}띠(${yearBranch})는 정미년(未)과 충(沖) — **거리 둘 인연**은 한 발 물러서고, 새로 **가까이 둘 인연**이 들어와요.`,
      locked: '거리 둘 인연의 성향 · 새 귀인이 들어오는 달과 만나는 자리'
    },
    samhap: {
      teaser: `${animal}띠(${yearBranch})는 정미년(未)과 삼합(三合) — 멀리 있어도 **귀인이 되어 주는 인연**이 있어요.`,
      locked: '귀인이 되어 줄 상대의 성향 · 인연이 이어지는 달'
    },
    same: {
      teaser: `${animal}띠(${yearBranch})는 정미년(未)과 같은 기운 — **나와 결이 같은 인연**이 힘이 되어 줘요.`,
      locked: '결이 같은 인연의 성향 · 인연이 깊어지는 달'
    },
    plain: {
      teaser: `${animal}띠(${yearBranch})는 정미년(未)과 무리 없이 지나는 해 — **가까이 둘 인연과 거리 둘 인연**이 뚜렷이 갈립니다.`,
      locked: '가까이 둘 인연의 성향 · 거리 둘 인연의 공통점과 시기'
    }
  };
  const people = PEOPLE[yearRel];
  const dayRelNote =
    dayRel !== 'plain' && dayRel !== yearRel ? ` (일지 ${dayBranch}(${dayBranchKR})도 ${REL_WORD[dayRel]})` : '';
  const peopleLocked =
    dayRel === 'chung' && yearRel !== 'chung'
      ? `${people.locked} · 일지 충(沖)이 오는 달을 조용히 넘기는 법`
      : people.locked;

  // ── 3. 꼭 피할 선택 1가지 ──────────────────────────────────────────
  // 양(陽) 일간은 하반기, 음(陰) 일간은 상반기를 조심할 결정 시기로 안내합니다(결정론적 규칙).
  const half = YANG_STEMS.has(dayStem) ? '하반기' : '상반기';
  const AVOID: Record<TenGodGroup, { lead: string; target: string }> = {
    wealth: { lead: '돈이 보여서 서두르기 쉬운 해예요.', target: '큰 지출·투자 판단' },
    output: { lead: '말과 아이디어가 빨라지는 해예요.', target: '말·계약처럼 입에서 나가는 결정' },
    career: { lead: '책임이 커지고 결정할 일이 많아지는 해예요.', target: '계약·보증·직장 관련 결정' },
    support: { lead: '생각이 깊어지는 해예요.', target: '고민만 길어지다 시기를 놓치는 결정' },
    self: { lead: '내 힘으로 밀어붙이기 쉬운 해예요.', target: '동업·공동지출·보증 선택' }
  };
  const avoid = AVOID[group];
  const avoidTeaser = `${avoid.lead} 올해와 다르게 **${half} 중 조심할 결정**이 따로 있어요.`;
  const avoidLocked = `${half}에 피해야 할 ${avoid.target} 1가지와 미뤄 두는 순서`;

  return {
    identity: `${stemKR}${dayBranchKR}(${dayStem}${dayBranch}) 일주 · ${animal}띠(${yearBranch})`,
    basis: `2027 정미년 丁(정) 화 기운이 내 일간 ${stemKR}(${dayStem})에 ‘${tenGod}’${roParticle(tenGod)} 들어와요`,
    refill: missing ? `부족한 ${missing} 기운 보충` : '',
    rows: [
      { emoji: '💰', label: '재물·지출 포인트', teaser: money.teaser, locked: moneyLocked },
      { emoji: '🤝', label: '귀인·인연 포인트', teaser: `${people.teaser}${dayRelNote}`, locked: peopleLocked },
      { emoji: '⚠️', label: '꼭 피할 선택 1가지', teaser: avoidTeaser, locked: avoidLocked }
    ]
  };
}
