/**
 * 2026-12-16 유료 전환 개편: 고민(주제)별 '결정적 한 줄 + 블러 잠금 미리보기 + 잠금 버튼' 문구.
 *
 * 사장님이 승인한 기획안의 문구를 그대로 옮겨 두었습니다.
 * - 첫 화면에서 고른 고민(2027 신년운세 / 연애·재회·궁합 / 시험·취업·이직운 / 재물·사업운 /
 *   오늘의 운세·타로)과 AI 작명·관상 결과에 맞춰 다른 한 줄이 나옵니다.
 * - 실제 풀이 내용을 지어내지 않고, 이용권으로 열면 볼 수 있는 '항목'만 안내합니다.
 */

export type ConversionTeaserId = 'newyear' | 'love' | 'work' | 'money' | 'energy';

export interface ConversionTeaser {
  id: ConversionTeaserId;
  /** 카드 위쪽 작은 라벨 */
  badge: string;
  /** 무료 풀이 끝에 보여 주는 결정적 한 줄 (**강조** 표시 지원) */
  hook: string;
  /** 카드 제목 */
  title: string;
  /** 잠금 목차 미리보기(흐림 처리) */
  lockedLines: string[];
  /** 잠금 버튼 문구 */
  buttonLabel: string;
}

export const CONVERSION_TEASERS: Record<ConversionTeaserId, ConversionTeaser> = {
  newyear: {
    id: 'newyear',
    badge: '2027 정미년 · 월별 재물 흐름',
    hook: '2027년은 상반기보다 하반기에 큰 기회가 열리지만, **딱 두 달**은 문서·지출을 조심해야 합니다.',
    title: '🔒 2027년 돈 들어오는 달 · 피해야 할 달 심층 풀이',
    lockedLines: [
      '상반기에 열리는 기회의 종류와, 놓치지 않고 잡는 시기',
      '문서·지출을 조심해야 하는 그 두 달 (계약·보증·큰 지출)',
      '하반기에 큰돈이 들어오는 달과 그 전에 준비할 순서'
    ],
    buttonLabel: '내 사주 기준 2027년 돈 들어오는 달 · 피해야 할 달 확인하기'
  },
  love: {
    id: 'love',
    badge: '연애·재회·궁합 · 시기별 흐름',
    hook: '두 분은 끌리는 힘은 강한데, **한 가지 말투 차이** 때문에 자꾸 어긋나는 구조가 보입니다.',
    title: '🔒 상대 마음이 먼저 움직이는 시기 · 절대 피할 한 마디',
    lockedLines: [
      '상대가 먼저 마음을 여는 시기 (달 단위로)',
      '어긋남을 만드는 말투 한 마디와, 바꿔 쓰면 통하는 표현',
      '재회·새 인연이 들어오는 달과 피해야 할 타이밍'
    ],
    buttonLabel: '상대가 먼저 움직이는 시기 & 절대 피할 한 마디 보기'
  },
  work: {
    id: 'work',
    badge: '시험·취업·이직 · 시기별 흐름',
    hook: '올해는 무작정 움직이기보다 **문서운이 붙는 달**에 맞춰 한 번에 들이받는 게 유리합니다.',
    title: '🔒 합격·이직운이 가장 강하게 들어오는 달 · 준비 순서',
    lockedLines: [
      '문서운이 붙는 달 — 원서·계약·면접 마감을 잡는 시기',
      '합격·이직운이 가장 강하게 들어오는 달과 준비 순서',
      '움직이면 손해인 달 (기다려야 하는 시기)'
    ],
    buttonLabel: '내 사주에 합격·이직운이 가장 강하게 들어오는 달 보기'
  },
  money: {
    id: 'money',
    badge: '재물·사업 · 돈의 흐름',
    hook: '들어오는 돈보다 **새는 구멍** 하나만 막아도 잔고가 크게 달라지는 사주예요.',
    title: '🔒 돈 새는 시기 · 나에게 맞는 돈 버는 방식',
    lockedLines: [
      '돈이 새는 시기 — 지출·보증·동업에서 조심할 달',
      '내 사주에 맞는 돈 버는 방식 (월급·사업·부수입 중 무엇이 유리한지)',
      '들어오는 돈이 커지는 달과, 그 돈을 지키는 법'
    ],
    buttonLabel: '내 사주에서 돈 새는 시기 · 나에게 맞는 돈 버는 방식 보기'
  },
  energy: {
    id: 'energy',
    badge: '작명·관상·타로 · 기운 보완',
    hook: '지금 기운에서 부족한 한 가지가 딱 보입니다.',
    title: '🔒 부족한 기운 채우는 이름 5개 · 앞으로 3개월 변화',
    lockedLines: [
      '부족한 기운을 채우는 이름 5개 (한자 뜻풀이 포함)',
      '앞으로 3개월 운 흐름 — 좋아지는 달과 조심할 달',
      '오늘부터 해볼 수 있는 개운 행동 3가지'
    ],
    buttonLabel: '부족한 기운 채우는 이름 5개 · 앞으로 3개월 변화 보기'
  }
};

/**
 * 화면(기능)과 첫 화면에서 고른 고민에 맞는 문구를 고릅니다.
 * - 정밀 사주: 고른 고민에 따라 4가지 중 하나 (고민을 안 골랐으면 재물·사업운 문구)
 * - AI 작명·관상·타로·오늘의 운세: '부족한 기운' 문구
 */
export function resolveConversionTeaserId(
  featureId: string,
  consultationTopic?: string
): ConversionTeaserId {
  if (featureId !== 'saju') return 'energy';
  const topic = (consultationTopic || '').trim();
  if (!topic) return 'money';
  if (/신년|새해|2027|정미|내년/.test(topic)) return 'newyear';
  if (/연애|재회|궁합|결혼|인연|배우자/.test(topic)) return 'love';
  if (/시험|취업|이직|직장|합격|승진|공부|자격/.test(topic)) return 'work';
  if (/재물|사업|돈|투자|금전|부자|매출/.test(topic)) return 'money';
  return 'money';
}
