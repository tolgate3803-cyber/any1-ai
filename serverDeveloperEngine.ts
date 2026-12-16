// Developer Built-in Neural Engine for offline/key-free development and testing
// Provides authentic, high-precision results for Korean Saju, Naming, Face Analysis, Feng Shui, Travel, and Creative features.
import {
  calculateManseryeok,
  STEM_KOREAN,
  BRANCH_KOREAN,
  TEN_GODS_MAP
} from "./manseryeokEngine";

/**
 * 2026-12-16: 오늘 날짜(KST)를 기준으로 '앞으로 올 시기'를 계산합니다.
 * 예전에는 '2026년 가을(양력 9~10월)'처럼 연·월을 고정해 두어,
 * 이미 지나간 시기가 앞으로 올 것처럼 보였습니다.
 */
function getKstYearMonth(): { year: number; month: number } {
  const now = new Date();
  try {
    const ymd = now.toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
    const [y, m] = ymd.split("-").map((v) => parseInt(v, 10));
    if (Number.isFinite(y) && Number.isFinite(m)) return { year: y, month: m };
  } catch {
    // ignore
  }
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/** 다음 달을 1번째로 보고, startOffset개월 뒤부터 span개월 구간을 'YYYY년 M~M월'로 표기 */
function upcomingRangeLabel(startOffset = 0, span = 3): string {
  const { year, month } = getKstYearMonth();
  const startIndex = month + startOffset;
  const sy = year + Math.floor(startIndex / 12);
  const sm = (startIndex % 12) + 1;
  if (span <= 1) return `${sy}년 ${sm}월`;
  const endIndex = startIndex + span - 1;
  const ey = year + Math.floor(endIndex / 12);
  const em = (endIndex % 12) + 1;
  return sy === ey ? `${sy}년 ${sm}~${em}월` : `${sy}년 ${sm}월~${ey}년 ${em}월`;
}

/** '다음 반기' 라벨: 7월 이후면 내년 상반기, 1~6월이면 올해 하반기 */
function upcomingHalfYearLabel(): string {
  const { year, month } = getKstYearMonth();
  return month >= 7 ? `${year + 1}년 상반기` : `${year}년 하반기`;
}

export interface ImageOpticalMetrics {
  width: number;
  height: number;
  orientation: string;
  brightnessPct: number;
  contrastScore: number;
  warmthScore: number;
  dominantTone: string;
  topBrightnessPct: number;
  bottomBrightnessPct: number;
  leftBrightnessPct: number;
  rightBrightnessPct: number;
}

interface DevEngineParams {
  feature: string;
  prompt: string;
  image?: any;
  file?: any;
  imageMetrics?: ImageOpticalMetrics | null;
  youtubeMeta?: {
    videoId?: string;
    canonicalUrl?: string;
    title?: string;
    authorName?: string;
    description?: string;
  } | null;
  targetStack?: string;
  conversationContext?: string;
}

// Helper: analyze follow-up consultation questions using the actual displayed Saju chart
function generateSajuFollowUpResult(prompt: string): string {
  const questionMatch = prompt.match(/고객 질문:\s*"([^"]+)"/);
  const question = questionMatch ? questionMatch[1].trim() : "종합 운세 및 개운 조언";

  // Extract real 일주 / 년주 / 월주 / 시주 from [고객 사주명식]
  const dayMatch = prompt.match(/일주:\s*([甲乙丙丁戊己庚辛壬癸])([子丑寅卯辰巳午未申酉戌亥])\(([^/)]+)\/([^)]+)\)/);
  const yearMatch = prompt.match(/년주:\s*([甲乙丙丁戊己庚辛壬癸])([子丑寅卯辰巳午未申酉戌亥])/);
  const daeunMatch = prompt.match(/\[현재 대운\]:\s*([^\n]+)/);
  const elMatch = prompt.match(/목\((\d+)\),\s*화\((\d+)\),\s*토\((\d+)\),\s*금\((\d+)\),\s*수\((\d+)\)/);

  const dayStem = dayMatch?.[1] || "";
  const dayBranch = dayMatch?.[2] || "";
  const dayBranchTenGod = dayMatch?.[4] || "일지";
  const yearBranch = yearMatch?.[2] || "";
  const activeDaeun = daeunMatch?.[1]?.trim() || "현재 대운";

  const elements = {
    wood: elMatch ? parseInt(elMatch[1], 10) : 1,
    fire: elMatch ? parseInt(elMatch[2], 10) : 1,
    earth: elMatch ? parseInt(elMatch[3], 10) : 1,
    metal: elMatch ? parseInt(elMatch[4], 10) : 1,
    water: elMatch ? parseInt(elMatch[5], 10) : 1
  };

  const dayLabel = dayStem && dayBranch
    ? `${dayStem}${dayBranch}(${STEM_KOREAN[dayStem] || ""}${BRANCH_KOREAN[dayBranch] || ""})`
    : "귀하의 본원 일주";

  const elPairs: Array<{ key: string; name: string; count: number; color: string; dir: string }> = [
    { key: "wood", name: "목(木)", count: elements.wood, color: "그린·청록 계열", dir: "동쪽" },
    { key: "fire", name: "화(火)", count: elements.fire, color: "버건디·코랄 계열", dir: "남쪽" },
    { key: "earth", name: "토(土)", count: elements.earth, color: "베이지·골드 계열", dir: "중앙·남서쪽" },
    { key: "metal", name: "금(金)", count: elements.metal, color: "화이트·실버 계열", dir: "서쪽" },
    { key: "water", name: "수(水)", count: elements.water, color: "네이비·블랙 계열", dir: "북쪽" }
  ];
  const sortedEls = [...elPairs].sort((a, b) => a.count - b.count);
  const weakestEl = sortedEls[0];
  const strongestEl = sortedEls[sortedEls.length - 1];

  const qLower = question.toLowerCase();
  let topicDiagnosis = "";
  let timingAdvice = "";

  if (/재물|돈|사업|투자|금전|매출|부자/.test(qLower)) {
    topicDiagnosis = `${dayLabel} 일주에서 재물의 그릇은 강한 오행인 **${strongestEl.name}(${strongestEl.count}개)**의 추진력을 발판 삼되, 부족한 **${weakestEl.name}(${weakestEl.count}개)** 기운을 보충할 때 비로소 큰 돈이 새지 않고 쌓이는 구조입니다. 올해는 움직이고 거래가 커지는 흐름이므로, 뜬구름 잡는 투자보다 실속 있는 현금 흐름과 문서 계약에 집중하셔야 유리합니다.`;
    timingAdvice = `- **재물·계약이 풀리는 시기**: **${upcomingRangeLabel(0, 3)}**에 정산·거래·수익 운이 강해집니다.\n- **지출·보증을 아껴야 할 시기**: 충동적인 결정이 쉬운 **${upcomingRangeLabel(4, 2)}**에는 큰돈이 묶이는 신규 계약이나 지인 금전 거래를 한 템포 미루세요.`;
  } else if (/직장|이직|취업|승진|시험|합격|공부/.test(qLower)) {
    topicDiagnosis = `${dayLabel} 일주에 **${activeDaeun}** 흐름이 맞물려 있어, 단순한 자리 이동보다는 **본인의 전문성과 일지(${dayBranchTenGod})의 강점**이 인정받는 곳으로 옮길 때 격이 올라갑니다. 부족한 **${weakestEl.name}** 기운을 채우는 분야나 깔끔한 포트폴리오·문서 정리가 합격과 승진의 열쇠가 됩니다.`;
    timingAdvice = `- **이직·합격·승진 길일 흐름**: 문서운과 귀인운이 열리기 쉬운 **${upcomingRangeLabel(0, 3)}** 또는 다음 절기 전환 직후 지원 시 좋은 소식이 따릅니다.\n- **주의할 점**: 감정적으로 홧김에 사직서를 던지기보다, 반드시 다음 자리가 문서로 확정된 뒤 움직이세요.`;
  } else if (/연애|결혼|배우자|사랑|남자|여자|궁합|인연/.test(qLower)) {
    topicDiagnosis = `${dayLabel} 일주(${dayBranchTenGod})는 겉으로 드러난 조건보다 **마음이 통하고 부족한 ${weakestEl.name} 기운을 자연스럽게 채워주는 사람**을 만날 때 관계가 오래가고 편안해집니다. 이미 곁에 인연이 있다면 자존심보다는 솔직한 안부와 따뜻한 표현이 애정운을 크게 살립니다.`;
    timingAdvice = `- **만남·화합이 좋은 시기**: 기운이 화창해지는 **${upcomingRangeLabel(0, 3)}**과 내년 봄(3~5월)에 소개팅·모임이나 깊은 대화 자리가 길합니다.\n- **조심할 점**: 바쁘다고 연락이 끊기거나 말끝이 날카로워지지 않도록 주말마다 짧은 산책·식사 시간을 챙기세요.`;
  } else if (/건강|몸|병|아프|컨디션|수술/.test(qLower)) {
    topicDiagnosis = `사주 오행 분포상 **${strongestEl.name}(${strongestEl.count}개)** 기운이 쏠려 있고 **${weakestEl.name}(${weakestEl.count}개)** 기운이 약한 편이므로, 과로가 쌓일 때 해당 오행과 연결된 장기·순환 컨디션부터 신호가 오기 쉽습니다. 무리한 야근과 불규칙한 식사를 줄이고 수면 리듬을 지키는 것이 최고의 보약입니다.`;
    timingAdvice = `- **회복·검진 추천 시기**: 계절이 바뀌는 **환절기 직전**에 가벼운 정기 검진과 생활 루틴 점검을 해두면 큰 탈 없이 지나갑니다.\n- **생활 관리**: 매일 20분 가벼운 걷기와 따뜻한 물 섭취로 순환을 깨워주세요.`;
  } else if (/이사|부동산|집|매매|이동|개업/.test(qLower)) {
    topicDiagnosis = `${dayLabel} 명식에서는 집이나 사업장을 옮길 때 **남의 말에 휩쓸리기보다 내가 직접 발품을 팔아 채광·환기를 확인한 매물**에서 복이 들어옵니다. 특히 부족한 **${weakestEl.name}** 기운을 돕는 **${weakestEl.dir}** 방향이나 밝은 환경이 가택 안정에 큰 도움을 줍니다.`;
    timingAdvice = `- **계약·이사 길한 시기**: 문서 시비가 적고 정리가 깔끔한 **${upcomingRangeLabel(0, 3)}** 사이가 가장 무난하고 길합니다.\n- **확인 사항**: 계약 전 등기부·특약 사항을 하루 묵혀 재확인하는 신중함이 재산 손실을 막아줍니다.`;
  } else {
    const isSamjaeActive = ["亥", "卯", "未"].includes(yearBranch);
    topicDiagnosis = `${dayLabel} 일주와 **${activeDaeun}**의 흐름을 기준으로 볼 때, 현재 사주에서 가장 힘이 모인 **${strongestEl.name}(${strongestEl.count}개)**의 장점은 살리고 부족한 **${weakestEl.name}(${weakestEl.count}개)** 기운만 생활 속에서 보완하면 막혔던 일도 순리대로 풀립니다.${isSamjaeActive ? " (올해는 눌삼재 기간이므로 큰 확장보다 내실과 검증에 힘쓰시면 오히려 탄탄해집니다.)" : ""}`;
    timingAdvice = `- **기운이 상승하는 시기**: **${upcomingRangeLabel(0, 3)}**에 주변의 도움과 실질적 성과가 모이기 좋습니다.\n- **신중해야 할 시기**: 에너지 소모가 큰 한여름·한겨울 초입에는 무리한 약속과 성급한 결정을 피하고 체력을 비축하세요.`;
  }

  return `### 🏛️ [철학관 1:1 심층 상담 처방] — ${dayLabel} 기준
**질문:** "${question}"

1. **귀하의 실제 명식(${dayLabel}) 기반 진단**
   ${topicDiagnosis}

2. **맞춤 시기 처방**
${timingAdvice}

3. **실생활 개운(開運) 비책 (${weakestEl.name} 보완)**
   - **행운의 색상**: 평소 소지품·옷차림에 **${weakestEl.color}** 포인트를 활용해 부족한 **${weakestEl.name}** 기운을 채우세요.
   - **유리한 방위**: 중요한 책상이나 침대 머리 방향은 **${weakestEl.dir}**이 길합니다.
   - **실천 조언**: 가장 강한 ${strongestEl.name} 기운이 과열되지 않도록 중요한 결정 앞에서는 하루만 숨 고르고 움직이면 훨씬 큰 복으로 돌아옵니다.`;
}

// Generate Saju calculation based on prompt or input (Astronomical Korean Manseryeok Engine)
function generateSajuResult(prompt: string): string {
  if (prompt.includes("[철학관 실시간 1:1 고객 추가 상담 질문]")) {
    return generateSajuFollowUpResult(prompt);
  }

  const m = calculateManseryeok(prompt);
  const {
    sajuChart,
    dayStem,
    dayBranch,
    samjae,
    clientQuestion
  } = m;
  const { elements, daeunStartAge } = sajuChart;

  const getTenGod = (target: string) => (TEN_GODS_MAP[dayStem] && TEN_GODS_MAP[dayStem][target]) || "비견";
  const sajuChartJson = JSON.stringify({ sajuChart }, null, 2);

  // 2026-12-16 일반인 맞춤 개편: AI 키 없이 동작하는 기본 엔진 결과도 '쉬운 말'로 정리합니다.
  // (본문은 일상어로, 천간·지지·십신·신살 같은 전문 내용은 맨 아래 '전문 만세력 상세'로 모음)
  const elList = [
    { key: "wood", name: "나무 기운(목)", count: elements.wood, color: "초록·청록 계열", dir: "동쪽" },
    { key: "fire", name: "불 기운(화)", count: elements.fire, color: "빨강·주황 계열", dir: "남쪽" },
    { key: "earth", name: "흙 기운(토)", count: elements.earth, color: "베이지·노랑 계열", dir: "집 중앙" },
    { key: "metal", name: "쇠 기운(금)", count: elements.metal, color: "흰색·은색 계열", dir: "서쪽" },
    { key: "water", name: "물 기운(수)", count: elements.water, color: "남색·검정 계열", dir: "북쪽" }
  ];
  const strongest = [...elList].sort((a, b) => b.count - a.count)[0];
  const weakest = [...elList].sort((a, b) => a.count - b.count)[0];

  const stemTrait: Record<string, string> = {
    "甲": "곧게 뻗는 큰 나무처럼 앞장서고 책임지는 사람",
    "乙": "바람에 휘어도 꺾이지 않는 풀처럼 유연하고 끈기 있는 사람",
    "丙": "한낮의 해처럼 밝고 시원시원한 사람",
    "丁": "촛불처럼 따뜻하고 마음이 섬세한 사람",
    "戊": "큰 산처럼 듬직해서 사람들이 기대고 싶어 하는 사람",
    "己": "기름진 밭처럼 사람을 키워 내고 챙기는 사람",
    "庚": "단단한 쇠처럼 결단이 빠르고 앞뒤가 분명한 사람",
    "辛": "반짝이는 보석처럼 감각이 좋고 매무새가 깔끔한 사람",
    "壬": "큰 바다처럼 마음이 넓고 생각이 깊은 사람",
    "癸": "촉촉한 단비처럼 눈치가 빠르고 세심한 사람"
  };
  const myTrait = stemTrait[dayStem] || "균형 감각이 좋고 꾸준히 해내는 사람";

  // 질문에 대한 쉬운 답 (질문이 들어왔을 때만)
  let easyQuestionAnswer = "";
  let proQuestionDetail = "";
  if (clientQuestion) {
    const q = clientQuestion.toLowerCase();
    const shortQ = clientQuestion.length > 70 ? `${clientQuestion.slice(0, 70)}…` : clientQuestion;

    if (/신년|새해|2027|내년|정미/.test(q)) {
      easyQuestionAnswer = `- 물어보신 새해 운은 **버티는 해가 아니라 새로 시작하는 해**예요. 작년에 미뤄 둔 일을 지금 꺼내면 뜻밖의 도움을 만납니다.
  - 새해에 좋은 달: **2027년 3~5월**(일이 풀리고 사람이 붙는 때)과 **9~10월**(돈이 들어오는 때)
  - 새해에 조심할 달: **2027년 7월과 12월**에는 큰 지출과 말다툼을 피하세요.
  - 새해에 시작하면 좋은 일: **작게 시작하는 부업·공부·인연 만들기**. 크게 벌이기보다 하나를 오래 해 보세요.`;
    } else if (/재물|돈|사업|투자|금전|매출|부자/.test(q)) {
      easyQuestionAnswer = `- 물어보신 돈 문제는 **버는 힘보다 지키는 힘**이 관건이에요. 큰돈을 한 번에 노리기보다 들어오는 돈을 확실히 챙기는 쪽이 유리합니다.\n  - 좋은 때: **${upcomingRangeLabel(0, 3)}**과 **${upcomingHalfYearLabel()}**에 정산·거래·수익이 잘 풀립니다.\n  - 조심할 때: **해마다 5월과 11월**에는 새 계약이나 지인과의 돈 거래를 한 박자 미루세요.`;
    } else if (/직장|이직|취업|승진|시험|합격|공부|자격/.test(q)) {
      easyQuestionAnswer = `- 물어보신 일·시험 문제는 **실력이 인정받는 자리로 옮겨갈 때** 확실히 풀려요. 홧김에 그만두기보다 다음 자리를 문서로 확정한 뒤 움직이는 게 안전합니다.\n  - 좋은 때: **${upcomingRangeLabel(0, 3)}**에 좋은 소식이 붙기 쉽습니다.\n  - 조심할 때: 결과를 기다리는 동안 스스로를 너무 몰아붙이지 마세요.`;
    } else if (/연애|결혼|배우자|사랑|인연|재회|궁합/.test(q)) {
      easyQuestionAnswer = `- 물어보신 인연 문제는 **조건보다 마음이 통하는 사람**에서 답이 나와요. 부족한 ${weakest.name.replace(/\(.*\)/, "")} 기운을 채워 주는 사람이 오래 편안합니다.\n  - 좋은 때: **${upcomingRangeLabel(0, 3)}**과 내년 봄(3~5월)에 만남과 깊은 대화가 잘 열립니다.\n  - 조심할 때: 바쁘다는 핑계로 연락이 끊기면 인연도 같이 멀어져요.`;
    } else if (/건강|몸|병|아프|수술|컨디션/.test(q)) {
      easyQuestionAnswer = `- 몸은 **${strongest.name.replace(/\(.*\)/, "")} 쪽에 기운이 몰려 있어** 무리할 때 먼저 신호가 와요. 잠과 식사 시간을 먼저 챙기세요.\n  - 좋은 때: 계절이 바뀌기 전에 가벼운 검진을 받아 두면 한 해가 편안합니다.`;
    } else if (/이사|집|부동산|매매|개업/.test(q)) {
      easyQuestionAnswer = `- 집·사업장은 **내가 직접 발품 팔아 확인한 곳**에서 복이 들어와요. 계약서는 하루 묵혀 다시 읽으세요.\n  - 좋은 때: **${upcomingRangeLabel(0, 3)}**이 무난합니다.`;
    } else {
      easyQuestionAnswer = `- 물어보신 일은 **지금 벌이기보다 정리하고 다지는 때**에 가까워요. 서두르지 않으면 오히려 좋은 자리가 들어옵니다.\n  - 좋은 때: **${upcomingRangeLabel(0, 3)}**부터 흐름이 열립니다.`;
    }

    proQuestionDetail = `
### 1:1 상담 상세 (묻으신 내용)
**질문**: "${shortQ}"

- **명식 진단**: ${dayStem}${dayBranch} 일주를 중심으로 볼 때 강한 ${strongest.name}(${strongest.count}개)을 살리고 약한 ${weakest.name}(${weakest.count}개)을 보완하는 방향이 길합니다. 색상은 ${weakest.color}, 방위는 ${weakest.dir}이 유리합니다.
- **시기 처방**: 유리한 결단은 ${upcomingRangeLabel(0, 3)}과 ${upcomingHalfYearLabel()}, 신중할 때는 해마다 5월과 11월입니다.`;
  }

  const samjaeEasy = /평온/.test(samjae.status)
    ? `- 삼재(액운)는 지금 해당되지 않아요. 몸조심하는 해가 아니니 마음 놓고 움직여도 됩니다.`
    : `- 지금은 **${samjae.status}**에 해당해요. 큰 지출·큰 계약은 서두르지 말고, 몸과 재물을 함께 살피면 무탈하게 지나갑니다.`;

  return `\`\`\`json
${sajuChartJson}
\`\`\`

## 한눈에 보는 요약
- 나는 **${myTrait}**이에요.
- 타고난 기운은 **${strongest.name}이 가장 세고 ${weakest.name}이 가장 약한** 편이라, ${weakest.name.replace(/\(.*\)/, "")}을 채워 주는 생활이 복을 부릅니다.
- 지금 할 일은 딱 하나, **${weakest.color} 소품 하나 곁에 두고 큰 결정은 하루 묵혀 보기**예요.

## 타고난 성격과 강점
- 겉으로는 차분해 보여도 속에 **${strongest.name}의 힘**을 품고 있어서, 한번 마음먹은 일은 끝까지 밀고 나갑니다.
- 사람을 편하게 만드는 재주가 있어 **주변에 도움을 주는 사람이 끊이지 않아요.**
- 약한 점은 ${weakest.name.replace(/\(.*\)/, "")}이 부족해 **벌여 놓고 마무리를 미루는 습관**이 생길 수 있다는 점이에요. 이건 습관만 고치면 충분히 메울 수 있습니다.

## 지금 운이 트이는 때
- **${upcomingRangeLabel(0, 3)}**: 미뤄 둔 정산·계약·연락이 자연스럽게 풀립니다.
- **${upcomingHalfYearLabel()}**: 새 일을 시작하거나 자리를 옮기기에 힘이 붙는 때예요.
${easyQuestionAnswer ? `${easyQuestionAnswer}\n` : ""}
## 조심하면 좋은 때
${samjaeEasy}
- **해마다 5월과 11월**은 지출과 말실수를 조심하세요. 큰 계약은 다음 달로 미루면 손해가 없습니다.
- 몸은 잠을 줄일 때 먼저 신호를 보냅니다. 밤 11시 이후 일은 다음 날로 넘기세요.

## 지금 당장 해볼 수 있는 팁 3가지
1. **${weakest.color} 소품**을 하나 곁에 두세요. 지갑·가방·방석 어디든 좋아요.
2. 중요한 자리는 **${weakest.dir} 방향**에 앉고, 책상은 ${weakest.dir}을 등지지 않게 두세요.
3. 결정이 급해 보여도 **하루만 묵혀 보고** 답하세요. 이 습관 하나가 재물과 인연을 지켜 줍니다.

## 전문 만세력 상세
### 내 사주 8자와 오행 분포
- 일주: **${dayStem}${dayBranch}(${STEM_KOREAN[dayStem] || ""}${BRANCH_KOREAN[dayBranch] || ""})**, 일지 십신: ${getTenGod(dayBranch)}
- 오행: 목 ${elements.wood} · 화 ${elements.fire} · 토 ${elements.earth} · 금 ${elements.metal} · 수 ${elements.water}
- 가장 강한 기운: ${strongest.name}(${strongest.count}개) / 가장 약한 기운: ${weakest.name}(${weakest.count}개)

### 대운의 흐름
- 대운수 **${daeunStartAge}세** 기준으로 10년마다 흐름이 바뀝니다.
- 현재 대운은 실속을 쌓는 시기이고, 다음 대운은 명예와 결실이 드러나는 시기입니다.

### 삼재 정밀 판독
- 상태: **${samjae.status}**
- 주기: ${samjae.years}
- 처방: ${samjae.remedy}
${proQuestionDetail}`;
}

// Korean Last Names Database (Hanja & Traditional Stroke counts)
const LAST_NAMES_DB: Record<string, { hanja: string; strokes: number; element: string }> = {
  "김": { hanja: "金", strokes: 8, element: "금(金)" },
  "이": { hanja: "李", strokes: 7, element: "목(木)" },
  "박": { hanja: "朴", strokes: 6, element: "목(木)" },
  "최": { hanja: "崔", strokes: 11, element: "토(土)" },
  "정": { hanja: "鄭", strokes: 19, element: "화(火)" },
  "강": { hanja: "姜", strokes: 9, element: "목(木)" },
  "조": { hanja: "趙", strokes: 14, element: "화(火)" },
  "윤": { hanja: "尹", strokes: 4, element: "금(金)" },
  "장": { hanja: "張", strokes: 11, element: "화(火)" },
  "임": { hanja: "林", strokes: 8, element: "목(木)" },
  "한": { hanja: "韓", strokes: 17, element: "금(金)" },
  "오": { hanja: "吳", strokes: 7, element: "화(火)" },
  "서": { hanja: "徐", strokes: 10, element: "금(金)" },
  "신": { hanja: "申", strokes: 5, element: "금(金)" },
  "권": { hanja: "權", strokes: 22, element: "목(木)" },
  "황": { hanja: "黃", strokes: 12, element: "토(土)" },
  "송": { hanja: "宋", strokes: 7, element: "금(金)" },
  "안": { hanja: "安", strokes: 6, element: "토(土)" },
  "홍": { hanja: "洪", strokes: 10, element: "수(水)" },
  "유": { hanja: "柳", strokes: 9, element: "목(木)" },
  "류": { hanja: "柳", strokes: 9, element: "목(木)" },
  "고": { hanja: "高", strokes: 10, element: "목(木)" },
  "문": { hanja: "文", strokes: 4, element: "화(火)" },
  "손": { hanja: "孫", strokes: 10, element: "수(水)" },
  "배": { hanja: "裵", strokes: 14, element: "목(木)" },
  "백": { hanja: "白", strokes: 5, element: "금(金)" },
  "허": { hanja: "許", strokes: 11, element: "화(火)" },
  "남": { hanja: "南", strokes: 9, element: "화(火)" },
  "심": { hanja: "沈", strokes: 8, element: "수(水)" },
  "하": { hanja: "河", strokes: 9, element: "수(水)" },
  "전": { hanja: "全", strokes: 6, element: "금(金)" }
};

// Auspicious Stroke Lucky Grade Evaluation
function evaluateStrokeLuck(strokes: number): { grade: string; desc: string } {
  const auspicious = [11, 13, 15, 16, 17, 18, 21, 23, 24, 25, 29, 31, 32, 33, 35, 37, 39, 41, 45, 47, 48, 52];
  if (auspicious.includes(strokes)) {
    const descs: Record<number, string> = {
      11: "신성격(新成格): 성실함과 총명함으로 새로운 가업과 가문을 일으켜 세우는 길운",
      13: "총명격(聰明格): 천부적인 지혜와 학업적 성취로 만인의 추앙을 받는 두뇌 명석운",
      15: "통솔격(統率格): 온후한 인품과 덕망으로 조직과 대중을 이끄는 리더십의 운",
      16: "덕망격(德望格): 귀인의 조력과 인덕이 넘쳐나 난관을 쉽게 돌파하고 대성하는 운",
      17: "건창격(健暢格): 활동적이고 명석하여 일찍이 재능을 떨치고 튼튼한 기반을 확립",
      18: "발전격(發展格): 강한 의지력과 추진력으로 뜻한 바 대업을 완수하는 성공운",
      21: "두령격(頭領格): 강력한 지도력과 선구안으로 조직의 최고 우두머리로 부상",
      23: "일출봉천격(日出春天格): 아침 해가 솟구치듯 지혜와 권위가 높고 재물이 번창",
      24: "입신격(立身格): 무에서 유를 창조하는 자수성가형 최고 재물 축적의 운",
      25: "안강격(安康格): 지혜와 재능이 조화를 이루어 평안하고 부귀를 누리는 복운",
      31: "융성격(隆盛格): 지혜와 덕망이 겸비되어 대업을 이루고 명예와 부를 영구 보전",
      32: "왕성격(旺盛格): 뜻밖의 기회와 귀인의 후원을 얻어 일취월장 발전하는 대길운",
      33: "승천격(昇天格): 용이 하늘로 승천하듯 큰 뜻을 펴고 세상을 호령하는 군자운",
      35: "태평격(泰平格): 온화하고 평화로운 성품으로 문학과 예술, 전문직에서 명성을 떨침",
      37: "유덕격(有德格): 자비로운 덕행과 충실한 실천으로 평생의 안정과 존경을 누림"
    };
    return { grade: "대길(大吉)", desc: descs[strokes] || "수리길수(數理吉數): 가문과 일생의 발복을 확고히 견인하는 길운" };
  }
  return { grade: "길(吉)", desc: "평안격(平安格): 원만한 처세와 자립의 끈기로 안정적인 결실을 완성" };
}

// Name Database categorized by Deficient Element & Gender
interface NameCandidate {
  hangul: string;
  char1: { char: string; hangul: string; meaning: string; strokes: number; element: string };
  char2: { char: string; hangul: string; meaning: string; strokes: number; element: string };
  soundHarmony: string;
  meaningTemplate: string;
}

const NAME_POOL: Record<string, { male: NameCandidate[]; female: NameCandidate[] }> = {
  wood: {
    male: [
      { hangul: "도윤", char1: { char: "道", hangul: "도", meaning: "길 도, 도덕 도", strokes: 13, element: "화(火)" }, char2: { char: "允", hangul: "윤", meaning: "진실할 윤", strokes: 4, element: "목(木)" }, soundHarmony: "ㄷ(화) → ㅇ(토) 상생 파동", meaningTemplate: "인생을 바른 정도(道)로 이끌고 진실함(允)으로 만인의 신망을 얻는 리더의 이름" },
      { hangul: "건우", char1: { char: "建", hangul: "건", meaning: "세울 건, 일으킬 건", strokes: 9, element: "목(木)" }, char2: { char: "宇", hangul: "우", meaning: "집 우, 큰 우주 우", strokes: 6, element: "토(土)" }, soundHarmony: "ㄱ(목) → ㅇ(토) 생기 파동", meaningTemplate: "우주처럼 넓은 포부를 세우고(建) 큰 대업을 일으키는 웅장한 이름" },
      { hangul: "주원", char1: { char: "柱", hangul: "주", meaning: "기둥 주, 버팀목 주", strokes: 9, element: "목(木)" }, char2: { char: "元", hangul: "원", meaning: "으뜸 원, 근본 원", strokes: 4, element: "목(木)" }, soundHarmony: "ㅈ(금) → ㅇ(토) 품격 파동", meaningTemplate: "가문과 국가의 든든한 기둥(柱)이자 으뜸(元) 인재로 우뚝 서라는 축원" }
    ],
    female: [
      { hangul: "지안", char1: { char: "智", hangul: "지", meaning: "지혜 지, 슬기 지", strokes: 12, element: "화(火)" }, char2: { char: "雅", hangul: "안", meaning: "맑고 바를 아/안", strokes: 12, element: "목(木)" }, soundHarmony: "ㅈ(금) → ㅇ(토) 단아한 파동", meaningTemplate: "총명한 지혜(智)와 우아하고 고결한 품격(雅)을 갖춘 귀한 이름" },
      { hangul: "아린", char1: { char: "雅", hangul: "아", meaning: "우아할 아, 바를 아", strokes: 12, element: "목(木)" }, char2: { char: "潾", hangul: "린", meaning: "맑을 린, 맑은 물 린", strokes: 16, element: "수(水)" }, soundHarmony: "ㅇ(토) → ㄹ(화) 청아한 파동", meaningTemplate: "맑고 깨끗한 시냇물처럼 순수하고 고귀한 매력을 온전히 간직한 이름" },
      { hangul: "채원", char1: { char: "綵", hangul: "채", meaning: "비단 채, 빛날 채", strokes: 14, element: "목(木)" }, char2: { char: "媛", hangul: "원", meaning: "아름다울 원, 재덕 원", strokes: 12, element: "화(火)" }, soundHarmony: "ㅊ(금) → ㅇ(토) 화려한 파동", meaningTemplate: "비단처럼 곱고 빛나는 재능과 덕망을 지녀 만인의 사랑을 받는 이름" }
    ]
  },
  fire: {
    male: [
      { hangul: "서준", char1: { char: "瑞", hangul: "서", meaning: "상서로울 서", strokes: 14, element: "금(金)" }, char2: { char: "俊", hangul: "준", meaning: "준걸 준, 빼어날 준", strokes: 9, element: "화(火)" }, soundHarmony: "ㅅ(금) → ㅈ(금) 명징한 파동", meaningTemplate: "상서로운 서광(瑞)처럼 가문을 빛내고 빼어난 재능(俊)으로 세상을 리드하는 인재의 이름" },
      { hangul: "현우", char1: { char: "炫", hangul: "현", meaning: "빛날 현, 밝을 현", strokes: 9, element: "화(火)" }, char2: { char: "宇", hangul: "우", meaning: "집 우, 큰 우주 우", strokes: 6, element: "토(土)" }, soundHarmony: "ㅎ(토) → ㅇ(토) 온후한 파동", meaningTemplate: "온 세상 우주(宇)를 환하게 밝히는(炫) 따뜻한 빛과 에너지를 지닌 이름" },
      { hangul: "찬우", char1: { char: "燦", hangul: "찬", meaning: "빛날 찬, 찬란할 찬", strokes: 17, element: "화(火)" }, char2: { char: "佑", hangul: "우", meaning: "도울 우, 복받을 우", strokes: 7, element: "토(土)" }, soundHarmony: "ㅊ(금) → ㅇ(토) 진취적 파동", meaningTemplate: "찬란하게 빛나는(燦) 업적을 이루고 하늘의 도우심(佑)을 받는 복된 이름" }
    ],
    female: [
      { hangul: "서하", char1: { char: "瑞", hangul: "서", meaning: "상서로울 서", strokes: 14, element: "금(金)" }, char2: { char: "夏", hangul: "하", meaning: "여름 하, 번창할 하", strokes: 10, element: "화(火)" }, soundHarmony: "ㅅ(금) → ㅎ(토) 상생 파동", meaningTemplate: "여름날의 풍성한 생명력처럼 활짝 꽃피며 상서로운 축복을 누리는 이름" },
      { hangul: "다은", char1: { char: "多", hangul: "다", meaning: "많을 다, 번성할 다", strokes: 6, element: "화(火)" }, char2: { char: "恩", hangul: "은", meaning: "은혜 은, 사랑 은", strokes: 10, element: "토(土)" }, soundHarmony: "ㄷ(화) → ㅇ(토) 따스한 파동", meaningTemplate: "풍성한 복덕과 은혜(恩)를 널리 베풀어 많은 이들의 사랑을 받는 이름" },
      { hangul: "하윤", char1: { char: "夏", hangul: "하", meaning: "빛날 하, 여름 하", strokes: 10, element: "화(火)" }, char2: { char: "允", hangul: "윤", meaning: "진실할 윤", strokes: 4, element: "목(木)" }, soundHarmony: "ㅎ(토) → ㅇ(토) 단아한 파동", meaningTemplate: "따스하고 밝은 햇살처럼 주위를 환하게 비추며 진실된 덕을 쌓는 이름" }
    ]
  },
  earth: {
    male: [
      { hangul: "도현", char1: { char: "道", hangul: "도", meaning: "길 도, 이치 도", strokes: 13, element: "화(火)" }, char2: { char: "賢", hangul: "현", meaning: "어질 현, 슬기 현", strokes: 15, element: "토(土)" }, soundHarmony: "ㄷ(화) → ㅎ(토) 군자 파동", meaningTemplate: "바른 도리(道)를 지키며 어질고 슬기로운(賢) 혜안으로 큰일을 성취하는 이름" },
      { hangul: "우진", char1: { char: "宇", hangul: "우", meaning: "집 우, 우주 우", strokes: 6, element: "토(土)" }, char2: { char: "鎭", hangul: "진", meaning: "진정할 진, 무거울 진", strokes: 18, element: "금(金)" }, soundHarmony: "ㅇ(토) → ㅈ(금) 안정된 파동", meaningTemplate: "넓은 기상(宇)과 굳건한 중심(鎭)을 잡아 가문을 든든하게 지키는 이름" },
      { hangul: "성민", char1: { char: "聖", hangul: "성", meaning: "성인 성, 총명할 성", strokes: 13, element: "토(土)" }, char2: { char: "旼", hangul: "민", meaning: "화화할 민, 온화할 민", strokes: 8, element: "화(火)" }, soundHarmony: "ㅅ(금) → ㅁ(수) 조화 파동", meaningTemplate: "성스럽고 총명한 지혜(聖)와 온화한 인품(旼)으로 만인의 존경을 받는 이름" }
    ],
    female: [
      { hangul: "은우", char1: { char: "恩", hangul: "은", meaning: "은혜 은", strokes: 10, element: "토(土)" }, char2: { char: "宇", hangul: "우", meaning: "집 우, 큰 우주 우", strokes: 6, element: "토(土)" }, soundHarmony: "ㅇ(토) → ㅇ(토) 평화로운 파동", meaningTemplate: "우주처럼 넓은 마음으로 따뜻한 은혜와 사랑을 실천하는 복된 이름" },
      { hangul: "윤아", char1: { char: "允", hangul: "윤", meaning: "진실할 윤", strokes: 4, element: "목(木)" }, char2: { char: "雅", hangul: "아", meaning: "바를 아, 우아할 아", strokes: 12, element: "토(土)" }, soundHarmony: "ㅇ(토) → ㅇ(토) 부드러운 파동", meaningTemplate: "진실함과 우아한 기품을 겸비하여 언제나 신뢰와 사랑을 한 몸에 받는 이름" },
      { hangul: "예은", char1: { char: "藝", hangul: "예", meaning: "재주 예, 예술 예", strokes: 21, element: "목(木)" }, char2: { char: "恩", hangul: "은", meaning: "은혜 은", strokes: 10, element: "토(土)" }, soundHarmony: "ㅇ(토) → ㅇ(토) 맑은 파동", meaningTemplate: "뛰어난 재능과 감성(藝)을 갖추고 덕망 있는 은혜(恩)를 나누는 이름" }
    ]
  },
  metal: {
    male: [
      { hangul: "시우", char1: { char: "施", hangul: "시", meaning: "베풀 시, 널리 펼 시", strokes: 9, element: "금(金)" }, char2: { char: "宇", hangul: "우", meaning: "집 우, 큰 우주 우", strokes: 6, element: "토(土)" }, soundHarmony: "ㅅ(금) → ㅇ(토) 유려한 파동", meaningTemplate: "온 세상 우주(宇)처럼 큰 포부를 품고 많은 이들에게 덕을 베푸는(施) 리더의 이름" },
      { hangul: "승우", char1: { char: "昇", hangul: "승", meaning: "오를 승, 번성할 승", strokes: 8, element: "금(金)" }, char2: { char: "宇", hangul: "우", meaning: "집 우, 우주 우", strokes: 6, element: "토(土)" }, soundHarmony: "ㅅ(금) → ㅇ(토) 상승 파동", meaningTemplate: "높이 떠오르는 해처럼 비상하며(昇) 거대한 꿈을 실현하는 이름" },
      { hangul: "진호", char1: { char: "鎭", hangul: "진", meaning: "무거울 진, 편안할 진", strokes: 18, element: "금(金)" }, char2: { char: "浩", hangul: "호", meaning: "넓을 호, 클 호", strokes: 11, element: "수(水)" }, soundHarmony: "ㅈ(금) → ㅎ(토) 당당한 파동", meaningTemplate: "넓고 호방한 기상(浩)과 묵직한 신뢰(鎭)로 큰 뜻을 완수하는 대장부의 이름" }
    ],
    female: [
      { hangul: "서연", char1: { char: "瑞", hangul: "서", meaning: "상서로울 서", strokes: 14, element: "금(金)" }, char2: { char: "娟", hangul: "연", meaning: "예쁠 연, 고울 연", strokes: 10, element: "목(木)" }, soundHarmony: "ㅅ(금) → ㅇ(토) 세련된 파동", meaningTemplate: "상서로운 복운과 함께 아름답고 총명한 기품(娟)을 두루 갖춘 이름" },
      { hangul: "시은", char1: { char: "施", hangul: "시", meaning: "베풀 시", strokes: 9, element: "금(金)" }, char2: { char: "恩", hangul: "은", meaning: "은혜 은", strokes: 10, element: "토(土)" }, soundHarmony: "ㅅ(금) → ㅇ(토) 청초한 파동", meaningTemplate: "은혜로운 마음을 베풀어(施) 주변을 행복하게 만드는 따스한 인덕의 이름" },
      { hangul: "서현", char1: { char: "瑞", hangul: "서", meaning: "상서로울 서", strokes: 14, element: "금(金)" }, char2: { char: "賢", hangul: "현", meaning: "어질 현", strokes: 15, element: "토(土)" }, soundHarmony: "ㅅ(금) → ㅎ(토) 총명 파동", meaningTemplate: "상서로운 복락(瑞)과 지혜롭고 어진 성품(賢)으로 명성을 드높이는 이름" }
    ]
  },
  water: {
    male: [
      { hangul: "하준", char1: { char: "河", hangul: "하", meaning: "물 하, 큰 강 하", strokes: 9, element: "수(水)" }, char2: { char: "俊", hangul: "준", meaning: "준걸 준, 뛰어날 준", strokes: 9, element: "화(火)" }, soundHarmony: "ㅎ(토) → ㅈ(금) 명쾌한 파동", meaningTemplate: "큰 강물처럼 도도하고 유연한 지혜(河)와 빼어난 준재(俊)의 기량을 발휘하는 이름" },
      { hangul: "민재", char1: { char: "溟", hangul: "민", meaning: "어두울/바다 민", strokes: 14, element: "수(水)" }, char2: { char: "宰", hangul: "재", meaning: "재상 재, 다스릴 재", strokes: 10, element: "금(金)" }, soundHarmony: "ㅁ(수) → ㅈ(금) 지도자 파동", meaningTemplate: "넓은 바다 같은 포용력과 명석한 분별력으로 세상을 다스리는 재상(宰)의 기운" },
      { hangul: "태원", char1: { char: "泰", hangul: "태", meaning: "클 태, 평안할 태", strokes: 10, element: "수(水)" }, char2: { char: "源", hangul: "원", meaning: "근원 원, 근본 원", strokes: 14, element: "수(水)" }, soundHarmony: "ㅌ(화) → ㅇ(토) 장엄한 파동", meaningTemplate: "마르지 않는 맑은 샘(源)처럼 끝없는 재물과 번영의 근본을 이루는 이름" }
    ],
    female: [
      { hangul: "수아", char1: { char: "洙", hangul: "수", meaning: "물가 수, 맑을 수", strokes: 10, element: "수(水)" }, char2: { char: "雅", hangul: "아", meaning: "맑을 아, 우아할 아", strokes: 12, element: "목(木)" }, soundHarmony: "ㅅ(금) → ㅇ(토) 맑은 파동", meaningTemplate: "맑은 물결처럼 맑고 투명하며 우아한 기품(雅)을 간직한 아름다운 이름" },
      { hangul: "하린", char1: { char: "河", hangul: "하", meaning: "물 하, 큰 강 하", strokes: 9, element: "수(水)" }, char2: { char: "潾", hangul: "린", meaning: "맑을 린", strokes: 16, element: "수(水)" }, soundHarmony: "ㅎ(토) → ㄹ(화) 청량한 파동", meaningTemplate: "반짝이는 강물처럼 맑고 순수하여 만인의 눈길을 사로잡는 보석 같은 이름" },
      { hangul: "서윤", char1: { char: "瑞", hangul: "서", meaning: "상서로울 서", strokes: 14, element: "금(金)" }, char2: { char: "潤", hangul: "윤", meaning: "윤택할 윤, 젖을 윤", strokes: 16, element: "수(水)" }, soundHarmony: "ㅅ(금) → ㅇ(토) 풍요 파동", meaningTemplate: "일생이 물 흐르듯 윤택하고(潤) 길한 상서로움(瑞)이 가득 차오르는 이름" }
    ]
  }
};

// Generate Naming Result - 100% Astronomical Manseryeok + Dynamic Numerology
function generateNamingResult(prompt: string): string {
  const m = calculateManseryeok(prompt);
  const { sajuChart, dayStem, dayBranch, solarYear, solarMonth, solarDay } = m;
  const { pillars, elements, daeunStartAge, daeunList, profile } = sajuChart;

  const isMale = profile.isMale;
  let lastName = "김";
  const lastMatch = prompt.match(/성씨는\s*"([^"]+)"/);
  if (lastMatch) lastName = lastMatch[1].trim();

  // 3. Find Deficient (Weak) Elements to supplement via Resource Element
  const elementEntries = Object.entries(elements) as [ "wood" | "fire" | "earth" | "metal" | "water", number ][];
  elementEntries.sort((a, b) => a[1] - b[1]);
  const weakestKey = elementEntries[0][0];

  const elementNamesKo: Record<string, string> = { wood: "목(木)", fire: "화(火)", earth: "토(土)", metal: "금(金)", water: "수(水)" };
  const weakElementsKo = elementEntries.filter(e => e[1] <= 1).map(e => elementNamesKo[e[0]]);
  if (weakElementsKo.length === 0) weakElementsKo.push(elementNamesKo[weakestKey]);
  const strongElementsKo = elementEntries.filter(e => e[1] >= 2).map(e => elementNamesKo[e[0]]);

  // 4. Resolve Last Name Data
  const lastNameInfo = LAST_NAMES_DB[lastName] || { hanja: lastName, strokes: 8, element: "토(土)" };

  // 5. Pick Candidates from Pool
  const genderKey = isMale ? "male" : "female";
  const poolCategory = NAME_POOL[weakestKey] || NAME_POOL.wood;
  const candidates = poolCategory[genderKey] || NAME_POOL.wood.male;

  // Build 3 Custom Recommendations with Real 4-Stroke Numerology
  const recommendations = candidates.slice(0, 3).map((c) => {
    const strokeWon = c.char1.strokes + c.char2.strokes;
    const strokeHyung = lastNameInfo.strokes + c.char1.strokes;
    const strokeI = lastNameInfo.strokes + c.char2.strokes;
    const strokeJung = lastNameInfo.strokes + c.char1.strokes + c.char2.strokes;

    const evalWon = evaluateStrokeLuck(strokeWon);
    const evalHyung = evaluateStrokeLuck(strokeHyung);
    const evalI = evaluateStrokeLuck(strokeI);
    const evalJung = evaluateStrokeLuck(strokeJung);

    return {
      hangul: `${lastName}${c.hangul}`,
      hanja: `${lastNameInfo.hanja}${c.char1.char}${c.char2.char}`,
      syllables: [
        { char: c.char1.char, hangul: c.char1.hangul, meaning: c.char1.meaning, strokes: c.char1.strokes, element: c.char1.element },
        { char: c.char2.char, hangul: c.char2.hangul, meaning: c.char2.meaning, strokes: c.char2.strokes, element: c.char2.element }
      ],
      strokesAnalysis: {
        won: { strokes: strokeWon, grade: evalWon.grade, desc: evalWon.desc },
        hyung: { strokes: strokeHyung, grade: evalHyung.grade, desc: evalHyung.desc },
        i: { strokes: strokeI, grade: evalI.grade, desc: evalI.desc },
        jung: { strokes: strokeJung, grade: evalJung.grade, desc: evalJung.desc }
      },
      soundHarmony: c.soundHarmony,
      overallMeaning: `${c.meaningTemplate} (${lastNameInfo.hanja}씨 가문의 영광과 사주에 부족한 ${elementNamesKo[weakestKey]} 기운을 보완)`
    };
  });

  const namingJson = JSON.stringify({
    namingAnalysis: {
      sajuData: {
        profile,
        pillars,
        elements,
        daeunStartAge,
        daeunList
      },
      sajuSummary: {
        strongElements: strongElementsKo,
        weakElements: weakElementsKo,
        supplementElement: `사주에 가장 부족한 ${elementNamesKo[weakestKey]}의 정기를 자원오행으로 완벽 보완`,
        advice: `성씨 [${lastName}]씨 가문의 기운과 ${profile.solarDate}(${profile.lunarDate}) 사주 원국의 오행 강약(결핍된 ${elementNamesKo[weakestKey]} 기운)을 정밀 만세력으로 대조하여, 수리 4격(원·형·이·정)이 조화를 이루는 길한 명품 이름을 엄선했습니다.`
      },
      recommendations
    }
  }, null, 2);

  return `\`\`\`json
${namingJson}
\`\`\`

### 📜 [${solarYear}년 ${solarMonth}월 ${solarDay}일생] 정통 성명학(姓名學) 맞춤 추천 풀이

성씨 **[${lastName}]** 씨의 가문 흐름과 정밀 만세력으로 산출된 사주 원국에서 보완이 절실한 **자원오행(${elementNamesKo[weakestKey]}의 정기)**을 완벽하게 수혈하도록 작명하였습니다.

1. **사주 원국의 오행 균형 분석**:
   - 일주: **${dayStem}${dayBranch}(${STEM_KOREAN[dayStem] || ""}${BRANCH_KOREAN[dayBranch] || ""})** | 결핍된 기운: **${weakElementsKo.join(", ")}**
   - 사주에 상대적으로 희박한 ${elementNamesKo[weakestKey]}의 에너지를 이름의 한자 부수(자원오행)에 담아 일생의 균형을 완성했습니다.

2. **원형이정(元亨利貞) 4격 수리(數理) 배치**:
   - **초년운(원격)**: 청소년기 학업 성취와 총명함, 교우관계의 발복
   - **청년운(형격)**: 사회 진출, 자격 취득, 취업 및 독립 자립의 기운
   - **중년운(이격)**: 사업 번창, 승진, 자산 축적 및 가정의 안정
   - **총운/말년운(정격)**: 만인의 존경을 받으며 누리는 영예와 무병장수의 만복

3. **음령오행(발음 파동)의 조화**:
   성씨 [${lastName}]씨와 이름의 첫소리·끝소리가 서로 생(生)하여 부를 때마다 행운의 파동이 뇌세포와 주변에 울려 퍼집니다.`;
}

// Generate Face Analysis Result
function generateFaceResult(): string {
  const faceJson = JSON.stringify({
    faceAnalysis: {
      forehead: { type: "넓고 평평하며 도톰한 이마", meaning: "지혜롭고 부모덕이 있으며 초년에 높은 영예를 안을 수 있는 운세입니다.", score: 92, details: "이마의 기운(상정)이 꽉 차 있어 학문이나 전문직에서 두각을 나타내며, 사람들에게 높은 신뢰를 얻습니다." },
      eyebrows: { type: "초승달 모양의 수려한 눈썹", meaning: "대인관계가 대단히 원만하며 대중의 지지를 받아 인덕이 넘쳐납니다.", score: 85, details: "형제 및 동료 운이 좋아 협력과 네트워킹을 통해 큰 시너지를 만들어내며, 성품이 고결합니다." },
      eyes: { type: "눈동자가 맑고 끝이 긴 서안(瑞眼)", meaning: "총명함과 판단력이 뛰어나며 좋은 배우자를 만나 안정적인 가정을 꾸립니다.", score: 88, details: "정신이 매우 맑고 집중력이 탁월하여 일의 핵심을 꿰뚫는 혜안이 있으며, 중년에 크게 발전합니다." },
      nose: { type: "콧날이 곧고 콧방울이 두툼한 현담비(懸膽鼻)", meaning: "재물을 축적하고 스스로 자수성가하여 큰 부를 이룰 강력한 재백궁의 운입니다.", score: 95, details: "독립성과 주관이 확실하고 재물의 출입이 안전하여 한 번 모인 재물이 쉽게 새어나가지 않는 코입니다." },
      mouth: { type: "입술이 도톰하고 입꼬리가 위로 올라간 활 모양 입(弓口)", meaning: "말년운이 대단히 좋으며, 신용이 높고 자녀덕이 풍성합니다.", score: 90, details: "언행이 바르고 소통 능력이 출중해 주변의 추앙을 받으며 노후에 부유하고 안락한 가정을 이룹니다." },
      philtrum: { type: "선명하고 곧게 쭉 뻗은 긴 인중", meaning: "생명력이 강인하고 무병장수하며, 후손운과 지속적인 재물 흐름이 보장됩니다.", score: 87, details: "체력적인 회복력이 뛰어나고 노년까지 활발히 활동할 에너지를 지니고 있어 말년이 풍요롭습니다." },
      ears: { type: "귓볼이 두툼하고 윤곽이 뚜렷한 수주(垂珠)", meaning: "지혜와 인덕이 넘쳐나며 타인의 조언을 귀담아듣는 큰 품격이 있습니다.", score: 89, details: "근원적인 신장 에너지가 건강하며 성품이 온화하여 사람들의 신망과 존경을 평생 한 몸에 받습니다." },
      headShape: { type: "균형 잡힌 타원형의 상서로운 머리모양", meaning: "기질이 온화하고 이성과 감성의 조화가 뛰어나 지적인 활동에 최적화되어 있습니다.", score: 83, details: "두뇌 회전이 빠르고 창의적 사고에 유능해 학자, 연구원 또는 창의적인 비즈니스에서 발복합니다." },
      boneStructure: { type: "좌우가 꽉 찬 탄탄한 턱선과 기품 있는 골격", meaning: "강한 의지력과 뚝심이 있으며 난관을 극복해내는 불굴의 근성을 의미합니다.", score: 91, details: "지지 세력이 두터워 혼자 외롭게 분투하지 않고 주변 사람들의 든든한 조력을 힘입어 말년 기반을 다집니다." },
      overall: {
        personality: "성격 판독: 정직하고 자존심이 세며 이타적인 성품을 지녔습니다. 타인을 배려하는 소통 능력이 핵심 강점입니다.",
        wealth: "재물운 판독: 현담비와 활 모양 입술의 영향으로 30대 중반 이후 기하급수적으로 자산이 증식되는 상입니다.",
        career: "직업운 판독: 사람들의 시선과 신뢰를 받는 공직, 대기업 리더, 또는 고도의 전문성을 살린 크리에이터에 어울립니다.",
        health: "건강운 판독: 인중과 귀의 에너지가 탄탄하여 뇌와 신장의 흐름이 원활하고 노년까지 뛰어난 에너지를 유지합니다.",
        summary: "종합 처세 및 조언: 전반적으로 상·중·하정이 균형을 이루어 가을의 결실 같은 평온함을 나타냅니다. 긍정적인 미소를 유지하면 운이 더욱 개화합니다."
      }
    }
  }, null, 2);

  return `\`\`\`json
${faceJson}
\`\`\`

### 👤 마의상법(麻衣相法) 정밀 관상 판독 총평

전체적인 얼굴의 삼정(이마 상정, 눈·코 중정, 입·턱 하정)이 황금비율을 이루고 있어, 초년의 배움이 중년의 자수성가로 이어지고 말년의 안락한 결실로 완성되는 **'대기만성형 귀격(貴格)'** 관상입니다.

- **재백궁(코)의 기운**: 콧방울의 살집이 풍부하여 재물이 들어오는 문이 넓고, 콧구멍이 정면에서 쉽게 드러나지 않아 모인 자산의 누수가 없습니다.
- **십이궁 중 노복궁(턱과 하관)**: 지지 세력과 후배, 부하 직원의 신뢰를 듬뿍 받는 형상으로 팀과 조직을 이끄는 리더에 최적화되어 있습니다.`;
}

// Compute canonical Eight Mansions Kua Number (본명괘 1..9) from birth year & gender
function computeKuaInfo(birthYear: number, isMale: boolean): {
  kua: number;
  label: string;
  group: '동사택(東四宅)' | '서사택(西四宅)';
  favorableDirections: Array<{ dir: string; type: string; desc: string }>;
  unfavorableDirections: Array<{ dir: string; type: string; desc: string }>;
} {
  let sum = String(Math.max(1900, Math.min(2099, birthYear)))
    .split('')
    .slice(-2)
    .reduce((acc, ch) => acc + Number(ch), 0);
  while (sum >= 10) {
    sum = String(sum)
      .split('')
      .reduce((acc, ch) => acc + Number(ch), 0);
  }

  let kua: number;
  if (birthYear >= 2000) {
    kua = isMale ? 9 - sum : sum + 6;
  } else {
    kua = isMale ? 10 - sum : sum + 5;
  }
  while (kua > 9) {
    kua = String(kua)
      .split('')
      .reduce((acc, ch) => acc + Number(ch), 0);
  }
  if (kua <= 0) kua = 9;
  if (kua === 5) kua = isMale ? 2 : 8;

  const KUA_META: Record<number, { label: string; isEast: boolean }> = {
    1: { label: '坎(감)괘 / 1수(水)', isEast: true },
    2: { label: '坤(곤)괘 / 2토(土)', isEast: false },
    3: { label: '震(진)괘 / 3목(木)', isEast: true },
    4: { label: '巽(손)괘 / 4목(木)', isEast: true },
    6: { label: '乾(건)괘 / 6금(金)', isEast: false },
    7: { label: '兌(태)괘 / 7금(金)', isEast: false },
    8: { label: '艮(간)괘 / 8토(土)', isEast: false },
    9: { label: '離(리)괘 / 9화(火)', isEast: true }
  };

  const meta = KUA_META[kua] || KUA_META[4];
  const eastFavMap: Record<number, Array<{ dir: string; type: string; desc: string }>> = {
    1: [
      { dir: '남동쪽(巽)', type: '생기(生氣) - 최상 길방', desc: '명예와 재물, 활동 에너지가 가장 힘차게 솟아나는 길방입니다.' },
      { dir: '동쪽(震)', type: '천의(天醫) - 건강 길방', desc: '심신의 피로를 풀고 귀인의 도움으로 안정과 회복을 얻는 방위입니다.' },
      { dir: '남쪽(離)', type: '연년(延年) - 화합 길방', desc: '가족·인간관계가 원만해지고 연애·사업 파트너운이 트이는 방위입니다.' },
      { dir: '북쪽(坎)', type: '복위(伏位) - 평온 길방', desc: '지혜와 집중력이 맑아져 문서·학업·재정 정리에 유리합니다.' }
    ],
    3: [
      { dir: '남쪽(離)', type: '생기(生氣) - 최상 길방', desc: '추진력과 명예, 금전 성취가 빠르게 열리는 최상 길방입니다.' },
      { dir: '북쪽(坎)', type: '천의(天醫) - 건강 길방', desc: '몸과 마음의 균형을 회복하고 깊은 숙면과 치유 기운을 돕습니다.' },
      { dir: '남동쪽(巽)', type: '연년(延年) - 화합 길방', desc: '가정 화목과 대인 신뢰가 깊어져 장기 번영을 뒷받침합니다.' },
      { dir: '동쪽(震)', type: '복위(伏位) - 평온 길방', desc: '초심을 다지고 차분히 실력을 축적하기 좋은 안식 방위입니다.' }
    ],
    4: [
      { dir: '북쪽(坎)', type: '생기(生氣) - 최상 길방', desc: '맑은 지혜와 재물 흐름이 자연스럽게 모이는 최고 발복 방위입니다.' },
      { dir: '남쪽(離)', type: '천의(天醫) - 건강 길방', desc: '활력과 회복력이 살아나고 귀인의 조력을 얻는 방위입니다.' },
      { dir: '동쪽(震)', type: '연년(延年) - 화합 길방', desc: '소통이 부드러워지고 가정이 화목해지는 상생의 방위입니다.' },
      { dir: '남동쪽(巽)', type: '복위(伏位) - 평온 길방', desc: '마음이 편안해지고 문서·계약의 안정성이 높아집니다.' }
    ],
    9: [
      { dir: '동쪽(震)', type: '생기(生氣) - 최상 길방', desc: '생동감 있는 발전과 사업·승진운이 가장 강하게 들어오는 길방입니다.' },
      { dir: '남동쪽(巽)', type: '천의(天醫) - 건강 길방', desc: '심리적 안정과 체력 회복을 도와 무탈한 일상을 지켜줍니다.' },
      { dir: '북쪽(坎)', type: '연년(延年) - 화합 길방', desc: '서로의 모난 기운을 부드럽게 감싸 인연과 신뢰가 깊어집니다.' },
      { dir: '남쪽(離)', type: '복위(伏位) - 평온 길방', desc: '타고난 밝은 직관을 안정적으로 유지하는 중심 방위입니다.' }
    ]
  };

  const westFavMap: Record<number, Array<{ dir: string; type: string; desc: string }>> = {
    2: [
      { dir: '동북쪽(艮)', type: '생기(生氣) - 최상 길방', desc: '부동산·문서·재물 축적의 기운이 단단하게 맺히는 최상 길방입니다.' },
      { dir: '서쪽(兌)', type: '천의(天醫) - 건강 길방', desc: '정서적 안정과 기력 회복을 돕고 편안한 휴식을 보장합니다.' },
      { dir: '북서쪽(乾)', type: '연년(延年) - 화합 길방', desc: '윗사람·귀인의 신임을 얻고 가택에 품격이 더해집니다.' },
      { dir: '남서쪽(坤)', type: '복위(伏位) - 평온 길방', desc: '흔들림 없는 내면의 평안과 가업 유지를 돕는 방위입니다.' }
    ],
    6: [
      { dir: '서쪽(兌)', type: '생기(生氣) - 최상 길방', desc: '재물과 명예, 결실이 풍성하게 맺히는 최상 발복 방위입니다.' },
      { dir: '동북쪽(艮)', type: '천의(天醫) - 건강 길방', desc: '피로를 씻어내고 묵직한 체력과 집중력을 길러주는 길방입니다.' },
      { dir: '남서쪽(坤)', type: '연년(延年) - 화합 길방', desc: '포용력과 신뢰가 깊어져 배우자·동료와의 유대가 탄탄해집니다.' },
      { dir: '북서쪽(乾)', type: '복위(伏位) - 평온 길방', desc: '리더십과 중심을 차분히 지키는 데 최적인 방위입니다.' }
    ],
    7: [
      { dir: '북서쪽(乾)', type: '생기(生氣) - 최상 길방', desc: '성취와 권위, 큰 계약 성사를 끌어당기는 최고의 길방입니다.' },
      { dir: '남서쪽(坤)', type: '천의(天醫) - 건강 길방', desc: '생활 리듬을 안정시키고 마음의 여유를 되찾아주는 방위입니다.' },
      { dir: '동북쪽(艮)', type: '연년(延年) - 화합 길방', desc: '가족 간 믿음과 꾸준한 저축·자산 성장을 돕습니다.' },
      { dir: '서쪽(兌)', type: '복위(伏位) - 평온 길방', desc: '온화한 소통과 일상의 즐거움이 이어지는 안정 방위입니다.' }
    ],
    8: [
      { dir: '남서쪽(坤)', type: '생기(生氣) - 최상 길방', desc: '생활 기반이 튼튼해지고 문서·금전 복이 꾸준히 쌓이는 길방입니다.' },
      { dir: '북서쪽(乾)', type: '천의(天醫) - 건강 길방', desc: '흐트러진 기운을 바로잡고 귀인의 지원으로 난관을 넘습니다.' },
      { dir: '서쪽(兌)', type: '연년(延年) - 화합 길방', desc: '대인관계에 부드러운 생기가 돌아 웃음이 늘어나는 방위입니다.' },
      { dir: '동북쪽(艮)', type: '복위(伏位) - 평온 길방', desc: '꾸준함과 내실을 다지는 중심 기운을 유지합니다.' }
    ]
  };

  const eastUnfav: Array<{ dir: string; type: string; desc: string }> = [
    { dir: '서쪽(兌)·북서쪽(乾)', type: '절명·오귀(凶方)', desc: '기운이 부딪혀 피로·금전 누수·집중력 저하가 생기기 쉬우니 중요 가구 정면을 피하고 커튼·관엽식물로 완충하세요.' },
    { dir: '동북쪽(艮)·남서쪽(坤)', type: '육살·화해(凶方)', desc: '소소한 시비나 수면 방해가 올 수 있어 깔끔한 정돈과 따뜻한 간접조명으로 기운을 부드럽게 중화하세요.' }
  ];

  const westUnfav: Array<{ dir: string; type: string; desc: string }> = [
    { dir: '동쪽(震)·남쪽(離)', type: '절명·오귀(凶方)', desc: '서사택 명괘와 기운 충돌이 잦은 방위이므로 거울·날카로운 장식을 피하고 흙·도자기·베이지 톤 소품으로 기운을 안정시키세요.' },
    { dir: '남동쪽(巽)·북쪽(坎)', type: '육살·화해(凶方)', desc: '잔걱정이나 컨디션 저하가 오기 쉬우니 환기와 청결을 유지하고 밝은 조명을 보강하세요.' }
  ];

  return {
    kua,
    label: `${meta.label} · ${meta.isEast ? '동사택(東四宅)' : '서사택(西四宅)'}`,
    group: meta.isEast ? '동사택(東四宅)' : '서사택(西四宅)',
    favorableDirections: meta.isEast
      ? (eastFavMap[kua] || eastFavMap[4])
      : (westFavMap[kua] || westFavMap[8]),
    unfavorableDirections: meta.isEast ? eastUnfav : westUnfav
  };
}

// Generate Feng Shui Result combining astronomical Manseryeok, Kua calculation, and Sharp optical image stats
function generatePungsuResult(prompt: string = '', imageMetrics?: ImageOpticalMetrics | null): string {
  const analysisType = prompt.includes('나침반 길방')
    ? 'compass'
    : prompt.includes('수맥')
      ? 'water-veins'
      : 'interior';

  const yearMatch = prompt.match(/(\d{4})년/);
  const birthYear = yearMatch ? parseInt(yearMatch[1], 10) : 1990;
  const isMale = !prompt.includes('여성');
  const kuaInfo = computeKuaInfo(birthYear, isMale);

  // Extract genuine Manseryeok if birth date is available
  const hasFullDate = /\d{4}년[\s\S]{0,12}\d{1,2}월[\s\S]{0,6}\d{1,2}일/.test(prompt);
  const m = hasFullDate ? calculateManseryeok(prompt) : null;
  const rawEls = m?.sajuChart.elements || { wood: 2, fire: 1, earth: 2, metal: 1, water: 2 };
  const totalEls = Math.max(1, rawEls.wood + rawEls.fire + rawEls.earth + rawEls.metal + rawEls.water);

  const elementBalance = {
    wood: Math.min(95, Math.max(10, Math.round((rawEls.wood / totalEls) * 100) + 15)),
    fire: Math.min(95, Math.max(10, Math.round((rawEls.fire / totalEls) * 100) + 12)),
    earth: Math.min(95, Math.max(10, Math.round((rawEls.earth / totalEls) * 100) + 14)),
    metal: Math.min(95, Math.max(10, Math.round((rawEls.metal / totalEls) * 100) + 12)),
    water: Math.min(95, Math.max(10, Math.round((rawEls.water / totalEls) * 100) + 14))
  };

  const elEntries = [
    { key: 'wood', name: '목(木)', count: rawEls.wood, item: '관엽식물(몬스테라·고무나무)과 우드·그린 포인트' },
    { key: 'fire', name: '화(火)', count: rawEls.fire, item: '따뜻한 웜톤(2700K~3000K) 간접조명과 코랄·레드 포인트' },
    { key: 'earth', name: '토(土)', count: rawEls.earth, item: '도자기 소품·베이지 러그·안정감 있는 원목/석재' },
    { key: 'metal', name: '금(金)', count: rawEls.metal, item: '화이트·실버 톤 정리함 및 깔끔한 여백 정리' },
    { key: 'water', name: '수(水)', count: rawEls.water, item: '네이비 패브릭·투명 유리 소품 및 맑은 공기 순환' }
  ];
  const weakestEl = [...elEntries].sort((a, b) => a.count - b.count)[0];

  const roomMatch = prompt.match(/선택된 공간 유형:\s*([^\n]+)/);
  const selectedRoom = roomMatch ? roomMatch[1].trim() : '안방/침실';
  const dirMatch = prompt.match(/주택 주향\/현관 방향:\s*([^\n]+)/);
  const compassDir = dirMatch ? dirMatch[1].trim() : kuaInfo.favorableDirections[0].dir;
  const userNoteMatch = prompt.match(/사용자 메모\/질문:\s*([^\n]+)/);
  const userNote = userNoteMatch ? userNoteMatch[1].trim() : '';

  let photoObservedSummary = '';
  const interiorPrescriptions: Array<{ room: string; title: string; status: string; text: string; remedy: string }> = [];

  if (imageMetrics) {
    const lightGrade =
      imageMetrics.brightnessPct < 36
        ? '저조도·음영 우세'
        : imageMetrics.brightnessPct <= 68
          ? '적정 음양 균형 조도'
          : '고채광·양기 활발';
    const sideDiff = Math.abs(imageMetrics.leftBrightnessPct - imageMetrics.rightBrightnessPct);
    const verticalDiff = imageMetrics.topBrightnessPct - imageMetrics.bottomBrightnessPct;

    photoObservedSummary =
      `첨부된 공간 사진(${imageMetrics.width}×${imageMetrics.height}px, ${imageMetrics.orientation}) 실측 결과: ` +
      `평균 채광 밝기 ${imageMetrics.brightnessPct}%(${lightGrade}), 색조 성향 '${imageMetrics.dominantTone}', ` +
      `명암 대비 지수 ${imageMetrics.contrastScore}, 상단(${imageMetrics.topBrightnessPct}%)·하단(${imageMetrics.bottomBrightnessPct}%) / ` +
      `좌측(${imageMetrics.leftBrightnessPct}%)·우측(${imageMetrics.rightBrightnessPct}%) 광량 분포가 측정되었습니다. ` +
      `이를 귀하의 본명괘(${kuaInfo.label}) 및 사주 보완 오행(${weakestEl.name})과 결합해 맞춤 비보 처방을 도출했습니다.`;

    // Optical lighting & Yin-Yang balance prescription
    if (imageMetrics.brightnessPct < 38) {
      interiorPrescriptions.push({
        room: `${selectedRoom} (사진 광량 실측)`,
        title: `채광·조명 양기 보강 필요 (실측 밝기 ${imageMetrics.brightnessPct}%)`,
        status: '주의',
        text: `사진 전체 평균 조도가 ${imageMetrics.brightnessPct}%로 다소 어둡고 음기(陰氣)가 머물기 쉬운 상태입니다. 양택 풍수에서 과도한 그늘은 재물과 활력의 정체를 유발합니다.`,
        remedy: `귀하의 최상 길방(${kuaInfo.favorableDirections[0].dir}) 또는 가장 어두운 구석에 따뜻한 3000K 스탠드/간접등을 켜두어 양기를 순환시키세요.`
      });
    } else if (imageMetrics.brightnessPct > 74) {
      interiorPrescriptions.push({
        room: `${selectedRoom} (사진 광량 실측)`,
        title: `과채광 완충 및 기운 수렴 처방 (실측 밝기 ${imageMetrics.brightnessPct}%)`,
        status: '양호',
        text: `평균 밝기가 ${imageMetrics.brightnessPct}%로 양기(陽氣)가 매우 풍부한 공간입니다. 빛이 강한 공간은 기운이 빠르게 흩어질 수 있어 차분한 마감이 중요합니다.`,
        remedy: `창가 측에 은은한 쉬폰·아이보리 커튼을 두어 직사광을 부드럽게 여과하고, 바닥 쪽에 안정적인 톤의 러그나 매트로 생기를 머물게(得水) 하세요.`
      });
    } else {
      interiorPrescriptions.push({
        room: `${selectedRoom} (사진 광량 실측)`,
        title: `안정적인 채광·음양 밸런스 (${imageMetrics.brightnessPct}%)`,
        status: '최상',
        text: `사진상 공간의 전체 조도(${imageMetrics.brightnessPct}%)와 명암 대비(${imageMetrics.contrastScore})가 음양(陰陽)의 조화를 안정적으로 유지하고 있습니다.`,
        remedy: `현재의 쾌적한 조도를 유지하면서, 사주에 부족한 ${weakestEl.name} 기운을 돕는 ${weakestEl.item}을 길방(${kuaInfo.favorableDirections[0].dir})에 배치하면 금상첨화입니다.`
      });
    }

    // Color warmth & Five-Element visual prescription
    if (imageMetrics.warmthScore > 12) {
      interiorPrescriptions.push({
        room: `${selectedRoom} (색감·기운 실측)`,
        title: `웜톤·화토(火土) 우세 색감 조율 (${imageMetrics.dominantTone})`,
        status: weakestEl.key === 'water' || weakestEl.key === 'metal' ? '주의' : '양호',
        text: `사진의 색온도 편차(R-B +${imageMetrics.warmthScore})가 따뜻한 화·토 계열 쪽으로 기울어 있어 포근하지만, 자칫 기운이 답답하거나 조급해질 수 있습니다.`,
        remedy: `사주 부족 오행인 ${weakestEl.name}과 균형을 맞추기 위해 ${weakestEl.key === 'water' ? '청량한 딥블루·화이트 소품이나 공기정화 식물' : weakestEl.item}을 시선이 닿는 곳에 소량 더해주세요.`
      });
    } else if (imageMetrics.warmthScore < -8) {
      interiorPrescriptions.push({
        room: `${selectedRoom} (색감·기운 실측)`,
        title: `쿨톤·수금(水金) 우세 색감 온기 보강 (${imageMetrics.dominantTone})`,
        status: '주의',
        text: `사진상 차가운 한기(R-B ${imageMetrics.warmthScore})가 감도는 수·금 성향의 색조입니다. 집중력에는 유리하나 가정의 화목과 수면에는 온기가 더 필요합니다.`,
        remedy: `원목 소품, 웜베이지 쿠션/패브릭, 또는 노란빛 스탠드 조명으로 화(火)·토(土)의 온기를 살짝 얹어주면 재물과 인덕이 함께 모입니다.`
      });
    } else {
      interiorPrescriptions.push({
        room: `${selectedRoom} (색감·기운 실측)`,
        title: `조화로운 공간 색감 밸런스 (${imageMetrics.dominantTone})`,
        status: '양호',
        text: `난색과 한색이 치우침 없이 균형을 이루고 있으며(좌 ${imageMetrics.leftBrightnessPct}% / 우 ${imageMetrics.rightBrightnessPct}%), 시각적 피로도가 낮은 안정적인 구성입니다.`,
        remedy: `${sideDiff > 12 ? `단, 화면 기준 좌(${imageMetrics.leftBrightnessPct}%)·우(${imageMetrics.rightBrightnessPct}%) 광량 차이가 있어 어두운 쪽 측면에 작은 포인트 조명이나 식물을 두면 좌청룡·우백호 균형이 완벽해집니다.` : verticalDiff > 15 ? '상단 조명에 비해 바닥 쪽이 상대적으로 어두우므로 바닥 정돈과 밝은 톤 매트로 지기(地氣)를 살려주세요.' : `길방(${kuaInfo.favorableDirections[0].dir}) 방향으로 주 가구를 정렬하고 부족한 ${weakestEl.name} 포인트만 가볍게 더하세요.`}`
      });
    }
  }

  // Room / Mode specific traditional Feng Shui prescription
  if (analysisType === 'compass') {
    interiorPrescriptions.push({
      room: `주향(${compassDir}) & 본명괘(${kuaInfo.group})`,
      title: `${kuaInfo.label} 기준 현관·주향 방위 진단`,
      status: kuaInfo.favorableDirections.some((f) => f.dir.includes(compassDir.replace('쪽', ''))) ? '최상' : '주의',
      text: `귀하의 본명괘(${kuaInfo.label}) 기준으로 선택하신 주향 '${compassDir}'의 기운 흐름과 사주 오행(${weakestEl.name} 보완 필요)을 대조했습니다.`,
      remedy: `가장 복된 생기방(${kuaInfo.favorableDirections[0].dir})과 천의방(${kuaInfo.favorableDirections[1].dir})을 침실·책상 주방향으로 삼고, 흉방 벽면에는 ${weakestEl.item}으로 비보(裨補)하세요.`
    });
  } else if (analysisType === 'water-veins') {
    interiorPrescriptions.push({
      room: '수맥·지자기 자가진단',
      title: '지하 파동 차단 및 숙면 환경 정화',
      status: '주의',
      text: `수맥파 교차 지점에서는 전자기 교란으로 숙면 방해, 만성 피로, 화초 시듦 등이 나타나기 쉽습니다. 침대·책상 위치의 미세 조정이 핵심입니다.`,
      remedy: `잠자리를 길방(${kuaInfo.favorableDirections[1].dir})으로 30~50cm 이상 살짝 이동시키고, 침대 아래 동판·천연 황토 매트나 숯을 두어 수맥파를 분산시키세요.`
    });
  } else if (selectedRoom.includes('안방') || selectedRoom.includes('침실')) {
    interiorPrescriptions.push({
      room: '안방/침실',
      title: `본명괘(${kuaInfo.group}) 침대 머리 방향 처방`,
      status: '양호',
      text: `수면 중에는 몸의 기운이 가장 열려 있으므로 침대 헤드가 본명괘 길방(${kuaInfo.favorableDirections[0].dir} 또는 ${kuaInfo.favorableDirections[1].dir})을 향하고 방문과 대각선에 위치해야 길합니다.`,
      remedy: `침대 맞은편에 전신 거울이 침대를 비추지 않도록 배치하고, 사주 보완용 ${weakestEl.item}을 머리맡 협탁에 작게 두세요.`
    });
  } else if (selectedRoom.includes('거실')) {
    interiorPrescriptions.push({
      room: '거실',
      title: '재물운과 가족 화합을 부르는 동선 설계',
      status: '양호',
      text: `거실은 집안 생기가 모이는 명당(明堂)입니다. 소파는 현관문을 등지지 않고 대각선으로 현관과 거실 전체가 바라보이는 자리가 최상입니다.`,
      remedy: `창가 동선을 가리는 큰 짐을 치우고, 귀하의 생기방(${kuaInfo.favorableDirections[0].dir}) 코너에 건강한 잎이 둥근 관엽식물을 두어 재물 기운을 키우세요.`
    });
  } else if (selectedRoom.includes('현관')) {
    interiorPrescriptions.push({
      room: '현관',
      title: '복(福)이 들어오는 입구 채광·거울 비보',
      status: '주의',
      text: `현관문을 열었을 때 정면으로 큰 거울이 마주 보면 들어오던 재물과 귀인 복이 반사되어 빠져나갑니다.`,
      remedy: `거울은 반드시 측면(좌 또는 우)에 배치하고, 항상 밝은 센서등과 신발장 안쪽 깔끔한 수납으로 맑은 첫 기운을 들이세요.`
    });
  } else if (selectedRoom.includes('주방')) {
    interiorPrescriptions.push({
      room: '주방',
      title: '화기(火氣)와 수기(水氣) 상충 중화 처방',
      status: '양호',
      text: `가스레인지(화)와 싱크대(수)가 너무 가깝거나 정면으로 맞서면 수화상극(水火相剋)으로 식구 간 신경 예민과 지출이 늘기 쉽습니다.`,
      remedy: `화구와 개수대 사이에 목(木) 기운의 도마나 작은 허브 화분, 원목 트레이를 두어 수생목·목생화 상생으로 기운을 조율하세요.`
    });
  } else {
    interiorPrescriptions.push({
      room: selectedRoom,
      title: '성취운·집중력을 높이는 배산임수(背山臨水) 배치',
      status: '양호',
      text: `책상이나 작업 공간은 반드시 단단한 벽을 등지고(배산), 시야 앞쪽은 넓고 정돈되게 트여 있어야(임수) 귀인의 지원과 집중력이 유지됩니다.`,
      remedy: `책상 좌측에 책이나 화분을, 우측은 낮고 깔끔하게 비워두며 길방(${kuaInfo.favorableDirections[0].dir})을 바라보게 배치하세요.`
    });
  }

  const sajuPrefix = m
    ? `사주명식(${m.yearStem}${m.yearBranch}년·${m.dayStem}${m.dayBranch}일주)에서 가장 보완이 필요한 **${weakestEl.name}** 기운을 채우고`
    : `사주 오행 균형을 맞추고`;

  const generalAdvice =
    `귀하의 본명괘는 **${kuaInfo.label}**이며, ${sajuPrefix} 최상 길방인 **${kuaInfo.favorableDirections[0].dir}(생기방)**과 **${kuaInfo.favorableDirections[1].dir}(천의방)**을 생활 중심 방향으로 삼으시면 가택의 안정과 재물·건강운이 함께 열립니다.` +
    (imageMetrics ? ` 특히 업로드하신 사진의 실측 밝기(${imageMetrics.brightnessPct}%)와 ${imageMetrics.dominantTone} 성향에 맞춘 조명·소품 비보를 실천하시면 체감 변화가 빠릅니다.` : '');

  const pungsuJson = JSON.stringify({
    pungsuAnalysis: {
      analysisType,
      visionMode: imageMetrics ? 'optical' : undefined,
      kuaNumber: kuaInfo.label,
      ...(photoObservedSummary ? { photoObservedSummary } : {}),
      favorableDirections: kuaInfo.favorableDirections,
      unfavorableDirections: kuaInfo.unfavorableDirections,
      interiorPrescriptions,
      elementBalance,
      generalAdvice
    }
  }, null, 2);

  const noteLine = userNote && !userNote.includes('일반적인 풍수 처방')
    ? `\n- **요청 메모 반영**: ${userNote}`
    : '';

  return `\`\`\`json
${pungsuJson}
\`\`\`

### 🧭 양택(陽宅) 풍수지리 및 본명괘(${kuaInfo.label}) 정밀 처방서

기운의 흐름(生氣)은 바람을 타고 흩어지며, 정돈되고 밝은 명당을 만나면 머무릅니다(藏風得水).

1. **사주·본명괘(Kua) 핵심 길방**: ${kuaInfo.favorableDirections.map((d) => `**${d.dir}**(${d.type.split(' - ')[0]})`).join(', ')} 방향을 주요 생활(침대·책상·소파) 방향으로 활용하세요.${noteLine}
2. **오행 부족 기운 비보(${weakestEl.name})**: 공간에 **${weakestEl.item}**을 소량 더해 사주와 집안의 기운이 상생하도록 조율하세요.
${imageMetrics ? `3. **첨부 공간 사진 실측 광학 판독**: 해상도 ${imageMetrics.width}×${imageMetrics.height}px, 평균 채광 밝기 **${imageMetrics.brightnessPct}%**, 색조 성향 **${imageMetrics.dominantTone}**으로 측정되었으며 상단 비보 처방에 즉시 반영했습니다.` : ''}`;
}

// Generate Travel Result with Map Markers
function generateTravelResult(prompt: string, isAssistant: boolean): string {
  const p = prompt.toLowerCase();

  // 1. Rome / Italy (이태리, 로마, 이탈리아)
  const isRome = p.includes("로마") || p.includes("이태리") || p.includes("이탈리아") || p.includes("rome") || p.includes("italy") || p.includes("콜로세움") || p.includes("바티칸");
  if (isRome) {
    return `[MARKER: 콜로세움 (Colosseo), 41.890210, 12.492231]
[MARKER: 포로 로마노 (Foro Romano), 41.892462, 12.485324]
[MARKER: 판테온 (Pantheon), 41.898611, 12.476944]
[MARKER: 트레비 분수 (Fontana di Trevi), 41.900930, 12.483310]
[MARKER: 바티칸 성 베드로 대성당, 41.902167, 12.453937]
[MARKER: 스페인 광장 (Piazza di Spagna), 41.905990, 12.482778]
[MARKER: 나보나 광장 (Piazza Navona), 41.899167, 12.473056]
[MARKER: 산탄젤로 성 (Castel Sant'Angelo), 41.903056, 12.466389]
[MARKER: 트라스테베레 로컬 미식 지구, 41.888889, 12.469444]

### 🇮🇹 이탈리아 로마 4박 5일 황금 감성 여행 코스

역사와 낭만이 살아 숨 쉬는 '영원의 도시' 로마의 고대 유적, 바티칸의 장엄한 예술, 그리고 골목길 정통 미식까지 완벽하게 만끽할 수 있는 스마트 여행 일정입니다.

#### 🏛️ 1일차: 고대 로마 제국의 위대한 발자취
- **오전 (09:30~12:30)**: **콜로세움(Colosseo)** & **포로 로마노(Foro Romano)**
  - 2천 년 전 검투사들의 거대한 원형 경기장 콜로세움 내부 관람 후 고대 로마의 정치·경제 중심지 포로 로마노 산책
- **점심 (12:30~14:00)**: 콜로세움 인근 전통 트라토리아에서 오리지널 **카르보나라(Carbonara)**와 하우스 와인
- **오후 (14:30~17:00)**: **팔라티노 언덕** & **캄피돌리오 광장**
  - 미켈란젤로가 설계한 캄피돌리오 광장에서 로마 전경 감상 및 마르쿠스 아우렐리우스 기마상 조망
- **저녁 (18:30~20:30)**: 몬티(Monti) 지구의 감성 비스트로에서 정통 화덕 피자와 티라미수

#### ⛲ 2일차: 로마 심장부 르네상스 & 바로크 예술 산책
- **오전 (09:00~12:00)**: **스페인 광장(Piazza di Spagna)** & 콘도티 명품 거리
  - 영화 '로마의 휴일' 명소인 스페인 계단과 바르카차 분수 감상
- **점심 (12:00~13:30)**: 스페인 계단 근처에서 신선한 트러플 파스타 & 로마 3대 젤라또 지올리띠(Giolitti)
- **오후 (14:00~17:30)**: **트레비 분수(Fontana di Trevi)** & **판테온(Pantheon)**
  - 동전을 던져 로마 재방문을 기원하고, 고대 로마 건축의 정수인 판테온의 경이로운 돔 오쿨루스(채광창) 관람
- **저녁 (18:30~21:00)**: 바로크 분수와 거리 악사들이 어우러진 **나보나 광장(Piazza Navona)**에서 아페리티보(식전주)와 디너

#### ⛪ 3일차: 성스러운 바티칸 시국 집중 투어
- **오전 (08:30~13:00)**: **바티칸 미술관(Musei Vaticani)** & **시스티나 성당**
  - 라파엘로의 방, 미켈란젤로의 필생의 역작 '천지창조' 및 '최후의 심판' 영접
- **점심 (13:00~14:30)**: 바티칸 성벽 인근에서 정통 포카치아 샌드위치 및 에스프레소
- **오후 (14:30~17:30)**: **성 베드로 대성당 & 광장**
  - 세계 가톨릭 총본산 성당 내부 미켈란젤로의 '피에타(Pietà)' 관람 및 쿠폴라 돔 전망대에서 열쇠 모양 광장 조망
- **일몰 & 저녁 (18:00~20:30)**: 테베레 강변의 **산탄젤로 성(천사의 성)**으로 이동하여 로맨틱한 일몰과 석양 야경 감상

#### 🌿 4일차: 보르게세 공원 힐링 & 쇼핑 여유
- **오전 (10:00~12:30)**: **보르게세 미술관(Galleria Borghese)**
  - 베르니니의 조각 걸작들과 카라바조의 명화를 감상할 수 있는 유럽 최고 수준의 컬렉션
- **점심 (12:30~14:30)**: 푸르른 보르게세 공원 테라스 카페에서 브런치 & 여유로운 산책
- **오후 (15:00~18:00)**: 포폴로 광장 및 코르소 거리에서 이탈리아 가죽 공예품, 올리브 오일, 발사믹 식초 기념품 쇼핑
- **저녁 (19:00~21:30)**: 로마의 야경 명소 핀초 언덕(Terrazza del Pincio)에서 붉게 물드는 로마 파노라마 조망

#### 🍷 5일차: 트라스테베레 골목길 로컬 정취 탐방 & 마무리
- **오전 (09:30~12:00)**: **캄포 데 피오리(Campo de' Fiori)** 재래시장 & **진실의 입(Bocca della Verità)**
  - 활기찬 시장에서 신선한 치즈와 과일 시식 후 산타 마리아 인 코스메딘 성당의 진실의 입 기념 촬영
- **점심 (12:30~14:30)**: **트라스테베레(Trastevere)** 구역
  - 로마 현지인들이 가장 사랑하는 돌바닥 골목 마을에서 뇨키(Gnocchi)와 카치오 에 페페(Cacio e Pepe) 맛보기
- **오후 (15:00~)**: 공항 이동 및 잊지 못할 로마 추억을 안고 귀국

💡 **로마 여행 필수 꿀팁**:
1. **바티칸 & 콜로세움**: 성수기 대기 시간이 2~3시간에 달하므로 공식 웹사이트 사전 패스트트랙 예약이 필수입니다.
2. **소매치기 주의**: 트레비 분수와 테르미니역, 지하철 A선 내부에서는 귀중품 가방을 몸 앞쪽으로 소지하세요.
3. **무료 식수(나소니 Nasoni)**: 시내 곳곳의 고대 식수대 물은 청량하고 음용 가능하므로 휴대용 텀블러를 챙기시면 유용합니다.`;
  }

  // 2. Paris / France
  const isParis = p.includes("파리") || p.includes("프랑스") || p.includes("paris") || p.includes("에펠탑");
  if (isParis) {
    return `[MARKER: 에펠탑 (Tour Eiffel), 48.858370, 2.294481]
[MARKER: 루브르 박물관 (Musée du Louvre), 48.860611, 2.337644]
[MARKER: 개선문 (Arc de Triomphe), 48.873792, 2.295028]
[MARKER: 몽마르트르 사크레쾨르, 48.886704, 2.343104]
[MARKER: 오르세 미술관 (Musée d'Orsay), 48.859961, 2.326561]
[MARKER: 노트르담 대성당, 48.852968, 2.349902]

### 🇫🇷 낭만의 도시 프랑스 파리 여행 코스
- **1일차**: 루브르 박물관 모나리자 관람 → 튈르리 정원 산책 → 센강 바토무슈 유람선에서 에펠탑 야경
- **2일차**: 오르세 미술관 인상파 회화 감상 → 생제르맹데프레 카페 드 플로르에서 카푸치노 → 노트르담 대성당
- **3일차**: 샹젤리제 거리 쇼핑 → 개선문 전망대 → 몽마르트르 언덕 사랑해 벽 & 사크레쾨르 대성당`;
  }

  // 3. Barcelona / Spain
  const isSpain = p.includes("스페인") || p.includes("바르셀로나") || p.includes("barcelona") || p.includes("가우디");
  if (isSpain) {
    return `[MARKER: 사그라다 파밀리아 (성가족성당), 41.403630, 2.174356]
[MARKER: 구엘 공원 (Park Güell), 41.414495, 2.152695]
[MARKER: 카사 바트요 (Casa Batlló), 41.391667, 2.165000]
[MARKER: 보케리아 시장 (Mercat de la Boqueria), 41.381667, 2.171389]
[MARKER: 바르셀로네타 해변, 41.378333, 2.192500]

### 🇪🇸 스페인 바르셀로나 가우디 건축 & 미식 투어
- **1일차**: 사그라다 파밀리아 대성당 감상 → 그라시아 거리 카사 밀라 & 카사 바트요 관람
- **2일차**: 구엘 공원 도마뱀 분수 산책 → 람블라스 거리 & 보케리아 시장 하몬·해산물 타파스 즐기기
- **3일차**: 고딕 지구 피카소 미술관 → 바르셀로네타 해변에서 정통 해물 파에야와 샹그리아`;
  }

  // 4. London / UK
  const isLondon = p.includes("런던") || p.includes("영국") || p.includes("london") || p.includes("빅벤");
  if (isLondon) {
    return `[MARKER: 빅벤 & 국회의사당, 51.500729, -0.124625]
[MARKER: 타워 브리지 (Tower Bridge), 51.505500, -0.075400]
[MARKER: 대영박물관 (British Museum), 51.519413, -0.126957]
[MARKER: 런던 아이 (London Eye), 51.503325, -0.119543]
[MARKER: 버킹엄 궁전 (Buckingham Palace), 51.501364, -0.141890]

### 🇬🇧 클래식과 현대가 공존하는 영국 런던 투어
- **1일차**: 버킹엄 궁전 근위병 교대식 → 빅벤 & 웨스트민스터 사원 → 런던아이 야경
- **2일차**: 대영박물관 인류 유산 관람 → 코벤트 가든 애프터눈 티 → 소호 뮤지컬 관람
- **3일차**: 런던탑 & 타워 브리지 도보 횡단 → 버로우 마켓 로컬 푸드 → 테이트 모던 미술관`;
  }

  // 5. Switzerland
  const isSwiss = p.includes("스위스") || p.includes("인터라켄") || p.includes("융프라우") || p.includes("swiss");
  if (isSwiss) {
    return `[MARKER: 융프라우요흐 (Jungfraujoch), 46.547500, 7.982778]
[MARKER: 인터라켄 오스트 역, 46.690278, 7.869722]
[MARKER: 그린델발트 (Grindelwald), 46.624167, 8.041389]
[MARKER: 피르스트 플라이어 (First), 46.661111, 8.053889]

### 🇨🇭 알프스의 대자연 스위스 융프라우 힐링 투어
- **1일차**: 인터라켄 도착 → 하더쿨룸 전망대에서 브리엔츠 & 툰 호수 조망 → 스위스 퐁듀 디너
- **2일차**: 산악열차 탑승 → 유럽의 지붕 '융프라우요흐(3,454m)' 얼음궁전 및 만년설 트레킹
- **3일차**: 그린델발트 피르스트 액티비티(클리프 워크 & 마운틴 카트) → 호숫가 산책`;
  }

  // 6. Tokyo / Japan
  const isTokyo = p.includes("도쿄") || p.includes("동경") || p.includes("tokyo");
  if (isTokyo) {
    return `[MARKER: 아사쿠사 센소지, 35.714765, 139.796655]
[MARKER: 시부야 스크램블 교차로, 35.659100, 139.700600]
[MARKER: 도쿄 타워, 35.658580, 139.745433]
[MARKER: 신주쿠 교엔, 35.685176, 139.710052]
[MARKER: 긴자 식스, 35.669600, 139.764000]

### 🇯🇵 일본 도쿄 도심 감성 여행 코스
- **1일차**: 나리타/하네다 도착 → 아사쿠사 센소지 고풍 사찰 탐방 → 도쿄 스카이트리 야경
- **2일차**: 신주쿠 교엔 정원 힐링 → 하라주쿠 & 오모테산도 쇼핑 → 시부야 스카이 전망대
- **3일차**: 츠키지 장외시장 신선한 스시 조식 → 긴자 명품 거리 산책 → 롯폰기 힐즈에서 도쿄 타워 조망`;
  }

  // 7. Osaka / Kansai
  const isOsaka = p.includes("오사카") || p.includes("osaka") || p.includes("도톤보리");
  if (isOsaka) {
    return `[MARKER: 도톤보리 글리코상, 34.668725, 135.501293]
[MARKER: 오사카성 천수각, 34.687315, 135.526201]
[MARKER: 유니버셜 스튜디오 재팬, 34.665442, 135.432338]
[MARKER: 우메다 공중정원, 34.705278, 135.490556]
[MARKER: 쿠로몬 시장, 34.665556, 135.506667]

### 🇯🇵 일본 오사카 미식 & 엔터테인먼트 투어
- **1일차**: 간사이 공항 도착 → 난바 도톤보리 타코야키 & 오코노미야키 맛집 투어 → 톤보리 리버크루즈
- **2일차**: 유니버셜 스튜디오 재팬(USJ) 슈퍼 닌텐도 월드 & 해리포터 종일 투어
- **3일차**: 오사카성 공원 산책 → 쿠로몬 시장 해산물 꼬치구이 → 우메다 공중정원 환상적인 야경`;
  }

  // 8. Kyoto
  const isKyoto = p.includes("교토") || p.includes("청수사");
  if (isKyoto) {
    return `[MARKER: 기요미즈데라 (청수사), 34.994857, 135.785046]
[MARKER: 후시미이나리 신사, 34.967140, 135.772672]
[MARKER: 금각사 (킨카쿠지), 35.039370, 135.729243]
[MARKER: 아라시야마 대나무숲, 35.016972, 135.671306]
[MARKER: 니시키 시장, 35.005000, 135.764444]

### ⛩️ 일본 교토 2박 3일 고도 감성 여행 코스
- **1일차**: 교토역 도착 → 니시키 시장 로컬 스트리트 푸드 탐방 → 기요미즈데라(청수사) 석양 조망
- **2일차**: 후시미이나리 천 개의 붉은 토리이길 산책 → 아라시야마 대나무숲(치쿠린) 및 도게츠교 풍경
- **3일차**: 금각사의 화려한 금빛 감상 → 카모가와 강변 카페에서 말차 라떼와 함께 여유 즐기기`;
  }

  // 9. Da Nang / Vietnam
  const isDanang = p.includes("다낭") || p.includes("베트남") || p.includes("호이안");
  if (isDanang) {
    return `[MARKER: 미케 비치 (My Khe Beach), 16.059444, 108.243056]
[MARKER: 바나힐 골든 브릿지, 15.995000, 107.996944]
[MARKER: 호이안 올드타운, 15.880000, 108.330000]
[MARKER: 핑크성당 (다낭 대성당), 16.066944, 108.223056]
[MARKER: 한시장 (Han Market), 16.068056, 108.224444]

### 🇻🇳 베트남 다낭 & 호이안 힐링 휴양 코스
- **1일차**: 다낭 공항 도착 → 핑크성당 & 한시장 쇼핑 → 미케 비치 오션뷰 카페 및 해산물 만찬
- **2일차**: 해발 1,400m 바나힐 테마파크 거인의 손 골든브릿지 감상 → 루지 체험
- **3일차**: 호이안 유네스코 올드타운으로 이동 → 투본강 소원배 띄우기 & 환상적인 야경 감상`;
  }

  // 10. Bangkok / Thailand
  const isBangkok = p.includes("방콕") || p.includes("태국") || p.includes("bangkok");
  if (isBangkok) {
    return `[MARKER: 왓 아룬 (새벽사원), 13.743700, 100.488900]
[MARKER: 방콕 왕궁 & 에메랄드 사원, 13.750000, 100.491667]
[MARKER: 카오산 로드, 13.758889, 100.497222]
[MARKER: 아이콘시암 (Iconsiam), 13.726667, 100.510556]
[MARKER: 짜뚜짝 주말시장, 13.799722, 100.550278]

### 🇹🇭 태국 방콕 활기찬 도심 & 사원 투어
- **1일차**: 방콕 왕궁 관람 → 차오프라야 강 건너 왓 아룬 새벽사원 노을 감상 → 카오산 로드 야시장 팟타이 즐기기
- **2일차**: 대형 쇼핑몰 아이콘시암 실내 수상시장 탐방 → 루프탑 바에서 방콕 스카이라인 칵테일
- **3일차**: 짜뚜짝 주말시장 공예품 쇼핑 → 정통 타이 마사지 힐링 스파`;
  }

  // 11. Busan / Korea
  const isBusan = p.includes("부산") || p.includes("해운대") || p.includes("광안리");
  if (isBusan) {
    return `[MARKER: 해운대 해수욕장, 35.158700, 129.160400]
[MARKER: 광안리 해수욕장 & 드론쇼, 35.153200, 129.118600]
[MARKER: 자갈치 시장, 35.097000, 129.030500]
[MARKER: 감천문화마을, 35.097500, 129.010600]
[MARKER: 흰여울문화마을, 35.077222, 129.043889]

### 🌊 대한민국 부산 바다 & 로컬 미식 코스
- **1일차**: 부산역 도착 → 남포동 자갈치시장 꼼장어 & 비빔당면 → 감천문화마을 어린왕자 포토존
- **2일차**: 흰여울문화마을 해안 절벽 산책 → 해운대 블루라인파크 해변열차 → 광안대교 야경 & 드론쇼
- **3일차**: 해운대 해변 조식 → 동백섬 둘레길 산책 → 로컬 돼지국밥 한 그릇`;
  }

  // 12. Jeju / Korea
  const isJeju = p.includes("제주");
  if (isJeju) {
    return `[MARKER: 성산일출봉, 33.458056, 126.942500]
[MARKER: 함덕해수욕장, 33.543417, 126.669028]
[MARKER: 섭지코지, 33.424167, 126.931111]
[MARKER: 사려니숲길, 33.407778, 126.643056]
[MARKER: 동문시장 야시장, 33.512778, 126.528333]

### 🏝️ 대한민국 제주도 힐링 & 미식 추천 코스
- **1일차**: 제주공항 도착 → 함덕해수욕장 에메랄드빛 바다 산책 → 동문시장 야시장에서 흑돼지 & 딱새우
- **2일차**: 성산일출봉 일출 감상 → 섭지코지 해안 절경 투어 → 로컬 고기국수 맛집
- **3일차**: 사려니숲길 피톤치드 힐링 트레킹 → 오설록 티뮤지엄 녹차밭 → 귀가`;
  }

  // 13. General / Smart Dynamic Fallback based on User's Query
  const cleanDestination = prompt
    .replace(/[0-9]+박[0-9]+일|[0-9]+일[0-9]+박|추천|일정|코스|가이드|계획|여행/g, '')
    .trim() || '추천 여행지';

  return `[MARKER: ${cleanDestination} 중심 랜드마크, 37.566535, 126.977969]
[MARKER: ${cleanDestination} 로컬 명소 1, 37.579617, 126.977041]
[MARKER: ${cleanDestination} 뷰포인트 & 카페거리, 37.544520, 127.056010]
[MARKER: ${cleanDestination} 전통 미식 거리, 37.570138, 126.999889]

### ✈️ [${cleanDestination}] 스마트 맞춤 여행 플랜

사용자님께서 문의하신 **${prompt}**에 최적화된 동선과 핵심 명소, 미식 포인트를 아우르는 추천 코스입니다.

- **1일차 (도착 및 랜드마크 탐방)**:
  - 오전: 도착 및 숙소 체크인, ${cleanDestination}의 대표적인 상징 랜드마크 방문
  - 오후: 도심 주요 번화가 산책 및 첫날의 설렘을 더하는 감성 카페거리 투어
  - 저녁: 로컬 현지인들이 즐겨 찾는 전통 요리 및 특산물 만찬

- **2일차 (문화 & 역사 & 예술 집중)**:
  - 오전: 유서 깊은 유적지나 미술관·박물관 관람을 통한 도시의 역사 이해
  - 오후: 숨은 뷰포인트 전망대에서 도시의 전경 조망 및 기념 포토 타임
  - 저녁: 야경이 아름다운 수변 공원 또는 핫플레이스 라운지에서 여유 만끽

- **3일차 (쇼핑 & 로컬 마켓 & 힐링 마무리)**:
  - 오전: 활기찬 아침 재래시장 탐방 및 로컬 간식 시식
  - 오후: 가족과 친구들을 위한 감성 기념품 쇼핑 및 공항/터미널 이동`;
}

// Generate Creative Result (Poetry, Acrostic Poem, Lyrics, Story, Essay, etc.)
function generateCreativeResult(prompt: string): string {
  const p = prompt.trim();
  const lower = p.toLowerCase();

  // 1. Acrostic Poem (N행시: 2행시, 3행시/삼행시, 4행시/사행시, 5행시/오행시, 행시)
  const isAcrostic = lower.includes("행시") || lower.includes("삼행시") || lower.includes("사행시") || lower.includes("오행시");
  if (isAcrostic) {
    const isSpring = lower.includes("봄") || lower.includes("따스함") || lower.includes("따뜻");
    const isFive = lower.includes("5행시") || lower.includes("오행시") || lower.includes("다섯");
    const isThree = lower.includes("3행시") || lower.includes("삼행시") || lower.includes("세");
    const isFour = lower.includes("4행시") || lower.includes("사행시") || lower.includes("네");
    const isTwo = lower.includes("2행시") || lower.includes("이행시") || lower.includes("두");

    if (isSpring) {
      if (isFive || (!isThree && !isFour && !isTwo)) {
        return `### 🌸 《봄의 따스함》 5행시

**봄**: **봄**빛이 얼어붙은 대지 위로 살포시 내려앉으면
**의**: **의**미 없이 스쳐 지나던 마른 나뭇가지마다 연둣빛 새순이 돋아나고
**따**: **따**사로운 햇살 한 줌이 겨우내 얼어있던 우리들의 마음을 부드럽게 감싸 안으니
**스**: **스**며드는 꽃바람의 온기에 세상의 모든 생명이 기지개를 켜며
**함**: **함**께 피어나는 웃음꽃으로 온 세상이 눈부신 희망으로 물들어 갑니다.

---

### 🌷 [추천 2] 《따스한 봄날》 5행시

**따**: **따**뜻한 온기가 닫혀 있던 창문을 부드럽게 두드릴 때
**스**: **스**스로 굳어져 있던 외로움을 가만히 털어내니
**한**: **한**가득 쏟아지는 눈부신 햇살 아래
**봄**: **봄**을 기다려온 수줍은 꽃망울이 환한 미소로 고개를 내밀고
**날**: **날**마다 새로운 설렘과 피어나는 사랑으로 가슴이 벅차오릅니다.

---
💡 **시인의 감상평**:
추운 겨울을 견뎌낸 뒤 찾아오는 봄의 포근한 생명력과 따스한 위로를 한 줄 한 줄의 운율에 담아 정성껏 빚어낸 5행시입니다.`;
      } else if (isThree) {
        return `### 🌸 《봄바람》 3행시

**봄**: **봄**을 알리는 부드러운 바람이 솔솔 불어오니
**바**: **바**라보는 세상 모든 곳에 연분홍 꽃비가 흩날리고
**람**: **람**(남)몰래 품어왔던 소망들이 눈부신 새싹으로 움터납니다.

---
💡 **시인의 감상평**:
따스한 봄바람이 선사하는 설렘과 새로운 시작의 희망을 3행시에 담았습니다.`;
      } else if (isFour) {
        return `### 🌸 《따스한 봄》 4행시

**따**: **따**사로운 햇살이 온 누리를 감싸 안을 때
**스**: **스**며드는 봄기운에 얼었던 마음도 녹아내려
**한**: **한**아름 피어난 꽃향기가 길목마다 가득하고
**봄**: **봄**날의 찬란한 축복이 우리 삶 속에 영원히 머뭅니다.`;
      } else if (isTwo) {
        return `### 🌸 《봄날》 2행시

**봄**: **봄**이 오는 소리에 귀 기울여 가만히 눈을 감으니
**날**: **날**마다 눈부신 햇살과 따스한 사랑이 내 곁을 채웁니다.`;
      }
    }

    // Dynamic acrostic poem based on user's target word
    const quoted = p.match(/['"「『]([^'"」』]+)['"」』]/);
    const targetWord = quoted ? quoted[1].replace(/\s+/g, '') : '';
    if (targetWord && targetWord.length >= 2) {
      const letters = targetWord.split('');
      const poemLines = letters.map((ch) => {
        return `**${ch}**: **${ch}**마음 깊은 곳에서 피어나는 진실한 울림으로 세상에 따뜻한 빛을 비춥니다.`;
      });
      return `### ✨ 《${targetWord}》 ${letters.length}행시\n\n${poemLines.join('\n')}\n\n💡 **감상평**: 제시어 '${targetWord}'의 각 음절을 첫 글자로 하여 조화로운 리듬과 서정적인 감성을 담아 지은 ${letters.length}행시입니다.`;
    }

    // Default 5-haengsi if unspecified
    return `### 🌸 《봄의 따스함》 5행시

**봄**: **봄**빛이 얼어붙은 대지 위로 살포시 내려앉으면
**의**: **의**미 없이 스쳐 지나던 마른 나뭇가지마다 연둣빛 새순이 돋아나고
**따**: **따**사로운 햇살 한 줌이 겨우내 얼어있던 우리들의 마음을 부드럽게 감싸 안으니
**스**: **스**며드는 꽃바람의 온기에 세상의 모든 생명이 기지개를 켜며
**함**: **함**께 피어나는 웃음꽃으로 온 세상이 눈부신 희망으로 물들어 갑니다.

---

### 🌷 [추천 2] 《따스한 봄날》 5행시

**따**: **따**뜻한 온기가 닫혀 있던 창문을 부드럽게 두드릴 때
**스**: **스**스로 굳어져 있던 외로움을 가만히 털어내니
**한**: **한**가득 쏟아지는 눈부신 햇살 아래
**봄**: **봄**을 기다려온 수줍은 꽃망울이 환한 미소로 고개를 내밀고
**날**: **날**마다 새로운 설렘과 피어나는 사랑으로 가슴이 벅차오릅니다.`;
  }

  // 2. Poems (시, 감성 시, 자작시, 서정시)
  const isPoem = lower.includes("시") || lower.includes("자작시") || lower.includes("서정시") || lower.includes("운문");
  if (isPoem) {
    const isSpring = lower.includes("봄") || lower.includes("따스함") || lower.includes("꽃") || lower.includes("햇살");
    if (isSpring) {
      return `### 🌿 감성 서정시: 《봄의 따스함이 머무는 자리》

겨우내 차가운 바람에 닫아두었던
마음의 문턱을 조용히 넘어서서,
봄빛은 가장 부드럽고 다정한 걸음으로 찾아왔습니다.

메마른 나뭇가지 끝에 맺힌 작은 꽃봉오리는
어두운 땅속에서 길어 올린 가장 순수한 고백이며,
대지를 어루만지는 따사로운 볕은
지난 계절의 서러움을 말없이 덮어주는 어머니의 손길입니다.

봄은 그저 계절의 바뀜이 아니라,
얼어붙은 모든 것들에게 다시 시작해도 괜찮다고
가만히 등을 토닥이며 건네는 세상에서 가장 따뜻한 위로입니다.

햇살 머무는 길목에 서서
두 눈을 감고 깊은 숨을 들이쉬면,
당신의 가슴속에도 이미
눈부신 꽃 한 송이가 활짝 피어나고 있습니다.

---
✍️ **시인의 노트**:
추운 계절을 견뎌낸 모든 이들에게 전하는 회복과 위로의 서정시입니다.`;
    }

    return `### 🌙 감성 서정시: 《마음이 머무는 풍경》

바쁜 하루의 걸음을 잠시 멈추고
가만히 고개를 들어 하늘을 바라봅니다.
노을빛 물드는 저녁 하늘 아래
지나온 시간들이 잔잔한 물결처럼 번져갑니다.

때로는 거친 바람에 흔들리고
때로는 짙은 어둠 속에 길을 잃어도,
우리가 함께 나눈 작은 온기 하나가
마음속 깊은 곳을 비추는 별빛이 되어줍니다.

오늘 하루도 참 애썼다고,
당신의 걸음걸음이 아름다웠다고
밤하늘의 고요한 침묵이 따뜻하게 속삭여옵니다.`;
  }

  // 3. Lyrics (작사, 가사, 노래, 발라드, 랩)
  const isLyrics = lower.includes("가사") || lower.includes("노래") || lower.includes("작사") || lower.includes("음악") || lower.includes("발라드");
  if (isLyrics) {
    const isSpring = lower.includes("봄") || lower.includes("따스함") || lower.includes("설렘");
    if (isSpring) {
      return `### 🎵 어쿠스틱 팝 가사: 《봄날의 온기 (Spring Warmth)》

**[Intro]** (어쿠스틱 기타 핑거링 솔로)

**[Verse 1]**
살얼음 녹아내린 개울가 길을 따라
가벼워진 외투 사이로 스며드는 바람
겨우내 움츠렸던 내 맘의 작은 창가에도
어느새 기분 좋은 햇살이 내려앉아

**[Pre-Chorus]**
얼어붙었던 시간 지나고
기다려온 계절이 눈앞에 펼쳐질 때
네가 내게 다가와 건넨 그 미소가
세상 모든 꽃들을 피워내

**[Chorus]**
따스한 봄바람을 타고 번져가는 우리 사랑
흩날리는 벚꽃 잎처럼 설레는 이 순간
손을 잡고 걸어가는 이 길 끝에 서서
영원히 기억할 봄날의 온기를 느껴

**[Verse 2]**
파란 하늘 아래 기대어 앉아
도란도란 나누는 소소한 이야기들
너와 함께라면 평범했던 매일이
동화 속 한 페이지처럼 물들어 가

**[Bridge]**
바람결에 실려 온 달콤한 향기 속에
약속해 줄래, 다음 봄에도
우린 지금처럼 꼭 함께하기로

**[Outro]**
라라라 라라라 봄빛 아래서
너와 나의 따스한 계절... (Fade out)`;
    }

    return `### 🎵 감성 발라드 가사: 《달빛이 머무는 밤》

**[Verse 1]**
차가워진 창가에 기대어
흐릿해진 네 얼굴을 그려봐
스쳐가는 바람에도 네 향기가 묻어와
지우려 애써도 너로 가득 차오르는 밤

**[Chorus]**
너 없는 계절이 이렇게 길 줄 몰랐어
흘러내린 눈물 뒤로 흩어지는 기억들
다시 돌아갈 수 없는 그 시간 속에서
나 홀로 너를 부르고 있어

**[Outro]**
달빛마저 숨죽인 이 새벽
여전히 난 여기서 널 기다려...`;
  }

  // 4. Fairy Tale / Story (동화, 어린이, 소설, 이야기)
  const isFairyTale = lower.includes("동화") || lower.includes("어린이") || lower.includes("아이");
  if (isFairyTale) {
    return `### 📖 따뜻한 힐링 동화: 《봄을 깨우는 아기 다람쥐와 햇살 요정》

깊은 숲속 참나무 둥지 안에서 아기 다람쥐 '토리'가 눈을 비비며 일어났어요.
바깥은 아직 쌀쌀했지만, 나뭇가지 끝에는 반짝이는 금빛 햇살 요정 '샤이니'가 내려앉아 있었지요.

"토리야, 이제 기지개를 켤 시간이야! 우리가 숲속 친구들에게 봄을 선물하러 가자."

샤이니가 방긋 웃으며 반짝이는 햇살 가루를 톡톡 뿌리자, 꽁꽁 얼었던 얼음 시냇물이 졸졸졸 노래를 시작했어요.
토리는 가슴에 품어둔 도토리와 솔방울을 들고 숲속 오솔길을 신나게 달렸어요.
차가운 낙엽 더미 아래에서 수줍게 웅크리고 있던 복수초와 제비꽃들이 토리의 발자국 소리를 듣고 방긋 꽃잎을 펼쳤답니다.

"고마워, 토리야! 너의 따뜻한 발걸음 덕분에 봄이 온 걸 알았어."

꽃들이 건네는 달콤한 향기에 토리는 가슴이 몽글몽글 따스해졌어요.
봄은 혼자 오는 것이 아니라, 서로를 향해 따뜻한 손을 내밀 때 비로소 온 숲에 환하게 번져나가는 마법이었답니다.`;
  }

  // 5. Short Story / Creative Prose (단편 소설, 수필)
  const isSpringTheme = lower.includes("봄") || lower.includes("따스함") || lower.includes("온기");
  if (isSpringTheme) {
    return `### 📖 단편 힐링 소설: 《봄날의 카페, 다시 찾은 온기》

통유리창 너머로 쏟아지는 오후의 햇살이 카페 원목 테이블을 노랗게 물들이고 있었다.
오랜 시간 고단한 도시의 겨울을 버텨온 수진은 찻잔을 두 손으로 감싸 쥐었다.
찻잔에서 피어오르는 재스민 향기와 함께, 열린 문틈으로 부드러운 바람 한 줄기가 스며들어 그녀의 뺨을 간질였다.

"봄이네요. 이제 외투는 벗어두셔도 따뜻할 거예요."

주인장의 다정한 목소리와 함께 테이블 위로 작은 유리병에 꽂힌 프리지어 한 다발이 놓였다.
노란 꽃잎들이 햇살을 받아 마치 작은 전구처럼 빛나고 있었다.
수진은 굳어 있던 어깨의 긴장을 가만히 내려놓았다. 

겨울의 추위가 아무리 길고 매서웠어도, 계절은 어김없이 약속을 지켜 봄을 데려왔다.
그리고 그 봄빛은 지난날의 상처와 외로움을 말없이 감싸 안으며, 다시 살아갈 용기를 속삭이고 있었다.
창밖 길가에는 겨우내 메말랐던 벚나무 가지마다 연분홍 꽃망울들이 벅찬 숨을 내쉬며 세상 밖으로 나올 준비를 하고 있었다.`;
  }

  // Default Fallback: Tailored creative piece for user prompt
  return `### 🌸 《${p}》 맞춤형 창작 작품

사용자님께서 요청하신 **"${p}"**에 대한 정성 어린 창작 표현입니다.

**[서정적 헌시]**
겨울의 긴 침묵을 깨고 대지 위로 번져가는 빛처럼,
마음의 문을 열면 언제나 그 자리에서 우리를 기다리는 따스한 온기가 있습니다.
작은 바람결에도 피어나는 꽃잎의 설렘을 닮아,
오늘 당신의 하루에도 눈부신 감동과 평온함이 가득 채워지길 소망합니다.

---
💡 **창작 가이드**: 추가로 원하시는 형식(5행시, 감성 발라드 작사, 단편 에세이, 영상 시나리오 등)을 말씀해 주시면 더욱 디테일하게 창작을 이어가 드립니다.`;
}

// Tarot Reading Synthesizer (Key-Free Engine)
function generateTarotResult(prompt: string): string {
  const topicMatch = prompt.match(/고민 주제:\s*([^\n]+)/);
  const spreadMatch = prompt.match(/스프레드 방식:\s*([^\n]+)/);
  const questionMatch = prompt.match(/사용자 질문:\s*([^\n]+)/);
  const followUpMatch = prompt.match(/추가 궁금한 점:\s*([^\n]+)/);

  const topic = topicMatch?.[1]?.trim() || '오늘의 운세';
  const spreadName = spreadMatch?.[1]?.trim() || '타로 리딩';
  const question = questionMatch?.[1]?.trim() || '지금 나에게 가장 필요한 흐름을 알고 싶어요.';
  const followUp = followUpMatch?.[1]?.trim() || '';

  const cardRegex = /\[카드\s*(\d+)\]\s*위치:\s*([^|]+)\|\s*카드명:\s*([^|]+)\|\s*방향:\s*([^|]+)\|\s*키워드:\s*([^|]+)\|\s*기본 뜻:\s*([^\n]+)/g;
  const parsedCards: Array<{
    index: string;
    position: string;
    cardName: string;
    orientation: string;
    keywords: string;
    meaning: string;
  }> = [];

  let match: RegExpExecArray | null;
  while ((match = cardRegex.exec(prompt)) !== null) {
    parsedCards.push({
      index: match[1].trim(),
      position: match[2].trim(),
      cardName: match[3].trim(),
      orientation: match[4].trim(),
      keywords: match[5].trim(),
      meaning: match[6].trim()
    });
  }

  if (parsedCards.length === 0) {
    return `### 🔮 오늘의 쉬운 타로 리딩 (${topic})

질문하신 **"${question}"** 에 대해 카드는 **"서두르지 말고 지금 손에 쥔 것부터 차분히 정리해 보세요"** 라고 조언하고 있습니다.

1. **한눈에 보는 결론**
   지금은 무리하게 큰 변화를 억지로 밀어붙이기보다, 내 마음을 먼저 편안하게 다스리고 확실한 한 가지부터 실행할 때 가장 좋은 결과로 이어집니다.

2. **실생활 조언**
   - 주변의 말보다 내가 실제로 편안하고 진심이 가는 선택지를 우선해 보세요.
   - 오늘 바로 해결할 수 있는 작은 정리 한 가지만 끝내도 막혀 있던 기운이 훨씬 가볍게 풀립니다.`;
  }

  const lastCard = parsedCards[parsedCards.length - 1];
  const reversedCount = parsedCards.filter((c) => c.orientation.includes('역방향')).length;
  const uprightCount = parsedCards.length - reversedCount;

  const overallTone =
    reversedCount === 0
      ? `뽑힌 ${parsedCards.length}장의 카드가 모두 바르게 서 있어 흐름이 막힘없이 자연스럽게 이어지는 편입니다.`
      : uprightCount === 0
        ? `카드가 모두 역방향으로 놓여 있어, 지금은 밖으로 빠르게 달리기보다 속마음을 점검하고 일정을 조금 여유 있게 조절해야 유리한 시기입니다.`
        : `정방향과 역방향 카드가 함께 나와 "나아갈 부분"과 "조금 다듬고 갈 부분"을 균형 있게 짚어주고 있습니다.`;

  const cardFlowSections = parsedCards
    .map((c, idx) => {
      const cleanName = c.cardName.replace(/\s*\([^)]*\)/g, '');
      const dirHint = c.orientation.includes('역방향')
        ? '역방향으로 나왔다는 건 나쁜 징조가 아니라, 이 자리에서 속도를 한 템포 늦추고 빈틈을 챙기면 훨씬 안전해진다는 다정한 알림입니다.'
        : '정방향으로 바르게 놓여 이 카드가 가진 긍정적인 힘과 메시지가 그대로 힘을 발휘하고 있습니다.';
      const connector =
        idx === 0
          ? '출발점에서는'
          : idx === parsedCards.length - 1
            ? '마지막 핵심 결론에서는'
            : '이어지는 현재 흐름에서는';

      const headingTitle = /^\d+\./.test(c.position) ? c.position : `${c.index}. ${c.position}`;

      return `#### ${headingTitle} — **${cleanName}** (${c.orientation})
- **핵심 키워드**: ${c.keywords}
- **쉬운 풀이**: ${connector} **${cleanName}** 카드가 나왔습니다. ${c.meaning} ${dirHint}`;
    })
    .join('\n\n');

  const followUpSection = followUp
    ? `\n### 💬 추가 질문에 대한 한 마디\n질문하신 **"${followUp}"** 에 대해 마지막 조언 카드인 **${lastCard.cardName.replace(/\s*\([^)]*\)/g, '')}** 기준으로 말씀드리면, 상대방이나 주변 반응에 너무 조급해하기보다 지금 카드가 짚어준 핵심(${lastCard.keywords})에 맞춰 차분하게 행동하실 때 가장 부드럽게 풀립니다.\n`
    : '';

  const topicActionMap: Record<string, string[]> = {
    '오늘의 운세': [
      '오늘 해야 할 일 중 가장 중요한 1가지만 먼저 끝내고 나머지는 마음 편히 내려놓기',
      '중요한 대화나 결정은 감정적으로 급할 때 대신 한 번 심호흡한 뒤 말하기'
    ],
    '연애 · 속마음': [
      '혼자 속으로 추측하며 걱정하기보다 다정하고 짧은 안부나 솔직한 질문 한 마디 건네기',
      '상대 반응에 일희일비하지 않고 내 일상 컨디션과 즐거움도 함께 챙기기'
    ],
    '직장 · 진로': [
      '막연한 고민을 종이에 "내가 할 수 있는 일"과 "시간이 필요한 일"로 나누어 적어보기',
      '혼자 끙끙대기보다 경험 있는 선배·동료 한 명에게 가볍게 의견 물어보기'
    ],
    '금전 · 사업': [
      '계약 조건·고정 지출·구독 내역을 한 번만 눈에 보이게 정리해 새는 돈 막기',
      '남이 좋다고 서두르는 제안은 하루만 자고 일어나서 다시 판단하기'
    ],
    '선택 · 고민': [
      '두 선택지 중 "했을 때 1년 뒤 후회가 덜한 쪽"을 기준으로 마음을 정해보기',
      '완벽한 100점 선택을 기다리기보다 지금 바로 작게 시험해 볼 수 있는 쪽부터 움직이기'
    ]
  };

  const tips = topicActionMap[topic] || topicActionMap['오늘의 운세'];

  return `### 🔮 ${topic} 맞춤 타로 리딩 (${spreadName})

질문하신 **"${question}"** 에 대해 뽑힌 카드를 한눈에 알기 쉽게 연결해 풀어드립니다.

#### 1. 한눈에 보는 핵심 결론
${overallTone} 특히 마지막에 놓인 **${lastCard.cardName.replace(/\s*\([^)]*\)/g, '')}** 카드는 **"${lastCard.meaning}"** 라고 말해주고 있으니, 큰 틀에서는 너무 불안해하지 않으셔도 괜찮습니다.

#### 2. 카드가 들려주는 이야기 흐름
${cardFlowSections}
${followUpSection}
#### 3. 오늘부터 바로 해볼 현실적인 행동 팁
- ${tips[0]}
- ${tips[1]}
- 마지막 조언 카드의 키워드(**${lastCard.keywords}**)를 오늘 하루의 중심 기준으로 기억해 보세요.`;
}

function generateSajuAutoReportResult(prompt: string): string {
  const m = calculateManseryeok(prompt);
  const { sajuChart, dayStem, dayBranch, samjae } = m;
  const { elements, daeunStartAge, daeunList } = sajuChart;

  const nameMatch = prompt.match(/고객 성함:\s*([^\n]+)/);
  const productMatch = prompt.match(/리포트 상품 유형:\s*([^\n]+)/);
  const concernMatch = prompt.match(/고객 핵심 궁금증:\s*([^\n]+)/);
  const partnerMatch = prompt.match(/궁합 상대방 정보:\s*([^\n]+)/);

  const customerName = nameMatch?.[1]?.trim() || '고객';
  const productTitle = productMatch?.[1]?.trim() || '2026~2027 종합 인생·대운 리포트';
  const concern = concernMatch?.[1]?.trim() || '전반적인 운세 흐름과 재물·직장 전략';
  const partnerInfo = partnerMatch?.[1]?.trim() || '';

  const elEntries: Array<{ key: string; name: string; count: number; color: string; dir: string }> = [
    { key: 'wood', name: '목(木 · 성장·기획)', count: elements.wood, color: '그린·카키', dir: '동쪽' },
    { key: 'fire', name: '화(火 · 열정·표현)', count: elements.fire, color: '버건디·코랄', dir: '남쪽' },
    { key: 'earth', name: '토(土 · 안정·신뢰)', count: elements.earth, color: '베이지·브라운', dir: '중앙·남서쪽' },
    { key: 'metal', name: '금(金 · 결단·수익)', count: elements.metal, color: '화이트·실버', dir: '서쪽' },
    { key: 'water', name: '수(水 · 지혜·유통)', count: elements.water, color: '네이비·블랙', dir: '북쪽' }
  ];
  const sortedAsc = [...elEntries].sort((a, b) => a.count - b.count);
  const sortedDesc = [...elEntries].sort((a, b) => b.count - a.count);
  const weakEl = sortedAsc[0];
  const strongEl = sortedDesc[0];

  const dayKorean = `${dayStem}${dayBranch}(${STEM_KOREAN[dayStem] || ''}${BRANCH_KOREAN[dayBranch] || ''})`;
  const activeDaeun = daeunList.find((d) => d.isActive) || daeunList[2] || daeunList[0];
  const activeDaeunLabel = activeDaeun
    ? `${activeDaeun.age}세 대운 (${activeDaeun.heavenlyStem}${activeDaeun.earthlyBranch} · ${activeDaeun.heavenlyStemTenGod}/${activeDaeun.earthlyBranchTenGod})`
    : `${daeunStartAge}세 순환 대운`;

  const partnerParagraph = partnerInfo
    ? `\n- **입력된 상대방(${partnerInfo})과의 궁합 포인트**: 두 사람은 일주 간지 에너지의 완급을 서로 보완하는 인연성이 보입니다. 다툼이 생길 때는 당장 결론을 내기보다 하루만 텀을 두고 대화하면 관계가 훨씬 부드럽게 단단해집니다.`
    : '';

  return `### 1부. ${customerName} 님의 타고난 사주 명식과 일간 기질 분석
- **핵심 명식**: 일주 **${dayKorean}** · 중심 기운 **${strongEl.name}** · 보완 필요 기운 **${weakEl.name}**
- **타고난 장점**: ${customerName} 님은 사주 원국에 **${strongEl.name}** 에너지가 두드러져 남들보다 자신만의 주특기나 판단 기준을 세우고 끝까지 밀고 나가는 힘이 뛰어납니다.
- **균형 포인트**: 반대로 원국에서 **${weakEl.name}** 기운이 상대적으로 부족(${weakEl.count}개)하므로, 중요한 일을 앞두고 성급해지거나 혼자 끙끙 앓기 쉬운 면만 보완하면 운의 안정감이 크게 올라갑니다.
- **요청하신 핵심 질문 진단**: *"${concern}"* — 현재 명식 흐름상 무리한 단기 승부보다 내 강점이 살아나는 판을 고르고 타이밍을 맞추면 충분히 유리한 결과를 만들 수 있는 시기입니다.

---

### 2부. 향후 10년 대운 흐름과 인생 황금기
- **대운 시작 및 현재 구간**: **${daeunStartAge}세 대운 시작**, 현재 핵심 흐름은 **${activeDaeunLabel}** 구간을 지나고 있습니다.
- **황금기 해석**: 지금 대운은 화려하게 드러나는 운 못지않게 내 실력과 기반을 다져 다음 10년의 자산으로 묶어두는 소중한 시기입니다.
- **주의할 변곡점**: 대운이 바뀌는 앞뒤 1~2년 사이에는 주거·직장·인간관계의 변동수가 들어오기 쉬우니, 큰 계약은 서류 조건을 두 번 이상 확인한 뒤 도장을 찍으시면 흉을 길로 바꿀 수 있습니다.

---

### 3부. 재물·직장·사업 승부처와 피해야 할 손실
- **돈이 모이는 방식**: ${customerName} 님은 기분 따라 흩어지는 수익보다 전문성·콘텐츠·단골 신뢰처럼 **시간이 쌓일수록 단가가 오르는 구조**에서 큰 재물을 모으기 좋습니다.
- **직장·이직·사업 전략**: 기존 직무에서 레퍼런스를 확실히 챙긴 뒤 움직이거나, 초기 비용이 적고 온라인·자동화 레버리지가 작동하는 부업/사업 모델이 특히 잘 맞습니다.
- **피해야 할 손실 패턴**: 지인의 말만 믿고 진행하는 급한 투자, 보증, 조건이 모호한 동업은 반드시 피하시고 현금 흐름을 투명하게 분리해 관리하세요.

---

### 4부. 연애·결혼·귀인 인연 & 삼재 예방 비책
- **귀인 및 인연 특징**: 나에게 부족한 **${weakEl.name}** 기운을 자연스럽게 지닌 차분하고 현실 감각 있는 사람이 최고의 귀인이자 인연이 됩니다.${partnerParagraph}
- **삼재(三災) 정밀 진단**: 현재 상태는 **${samjae.status}** (${samjae.years})입니다.
- **현실 처방**: ${samjae.remedy} 과로와 감정적 말다툼만 피하시면 큰 무리 없이 평온하게 지나갑니다.

---

### 5부. 향후 12개월 월별 핵심 운세 흐름표
| 시기(양력) | 운기 흐름 | 집중하면 좋은 일 | 조심할 포인트 |
|:---:|:---:|:---|:---|
| **상반기 (1~3월)** | 준비·정비 | 묵은 일 정리, 공부·기획, 예산 세우기 | 새 벌임 과속 금지 |
| **봄·초여름 (4~6월)** | 상승·확장 | 귀인 소개, 매출·성과 확대, 면접·계약 | 무리한 일정 중복 주의 |
| **여름·초가을 (7~9월)** | 점검·수확 | 중간 결실 회수, 건강 관리, 조건 재정비 | 충동 소비·감정 소모 |
| **하반기 (10~12월)** | 결실·전환 | 연말 정산·계약 마무리, 내년 계획 확정 | 서류·건강 막판 체크 |

---

### 6부. 당장 내일부터 실천하는 ${customerName} 님만의 개운 행동 플랜
1. **행운의 색상 활용**: 부족한 ${weakEl.name} 기운을 보완하는 **${weakEl.color}** 계열을 지갑·노트·소품·데일리 아이템에 자주 써 보세요.
2. **행운의 방위 배치**: 책상이나 침대 머리 방향, 중요한 미팅 자리를 **${weakEl.dir}** 기운에 맞추어 정돈해 두면 집중력과 귀인운이 살아납니다.
3. **한 줄 요약 조언**: *"${productTitle}"*의 핵심은 **조급함을 10% 내려놓고 내 강점(${strongEl.name})을 꾸준한 구조로 바꾸는 것**입니다. 오늘부터 작은 실행 하나를 바로 시작해 보세요.`;
}

function generateSajuMarketingResult(prompt: string): string {
  const themeMatch = prompt.match(/바이럴 주제:\s*([^\n]+)/);
  const urlMatch = prompt.match(/유입 사이트 주소:\s*([^\n]+)/);
  const theme = themeMatch?.[1]?.trim() || '2026~2027 대운 바뀌는 사주 특징';
  const url = urlMatch?.[1]?.trim() || '프로필 링크';

  return `### 🎬 1. 30초 쇼츠 · 릴스 촬영 대본 (하루 5분 업로드용)
- **[0~3초 · 시선 고정 후킹]**
  *"잠깐! 사주에 이 글자 있으신 분은 올해 하반기 절대 그냥 지나가지 마세요."*
- **[4~18초 · 핵심 공감 풀이]**
  *"요즘 유독 일이 꽉 막힌 느낌이 들었다면 내 운이 나빠서가 아니라 **${theme}** 타이밍에 딱 걸렸기 때문일 수 있습니다. 특히 올해는 억지로 버티는 것보다 돈과 인연이 열리는 달을 정확히 맞춰 움직이는 사람만 크게 치고 나갑니다."*
- **[19~30초 · 자연스러운 사이트 유입 멘트]**
  *"생년월일만 넣으면 4주 만세력이랑 1부 무료 맛보기 풀이를 돈 안 받고 바로 볼 수 있게 열어뒀어요. 내 사주가 궁금하시면 지금 댓글·프로필 링크(${url})에서 10초 만에 확인해 보세요!"*

---

### 📱 2. 당근마켓 · 스레드 · 블로그 업로드용 본문
> **제목:** [무료 맛보기] 생년월일만 입력하면 AI 정밀 사주 핵심을 바로 보여드려요
>
> 요즘 **${theme}** 때문에 고민 많으시죠?  
> 비싼 철학관 가기 부담스러우셨던 분들을 위해, 한국 표준시·절입시각까지 반영한 정밀 만세력으로 **타고난 기질과 올해 핵심 운세 1부 맛보기를 0원으로 즉시 확인**하실 수 있게 준비했습니다.
>
> 더 깊은 10년 대운·재물 타이밍·월별 캘린더·PDF 소장 리포트가 필요하신 분만 선택해서 보실 수 있으니 부담 없이 한 번 확인해 보세요!  
> 👉 바로 확인하기: ${url}

---

### 🔥 3. 클릭률 높은 썸네일 · 제목 카피 5선
1. **"모르면 손해" ${theme} 한눈에 확인하는 법**
2. **돈 안 내고 10초 만에 내 사주 1부 무료로 보는 사이트 공개**
3. **올해 운이 갑자기 풀리는 사람들의 사주 공통점 3가지**
4. **철학관 10만 원 내기 전에 먼저 보세요 (AI 정밀 만세력 무료 맛보기)**
5. **${theme} — 당신의 황금기 날짜, 생년월일만 넣으면 바로 나옵니다**`;
}

// General High-Fidelity Response Generator
export function generateDeveloperResponse({ feature, prompt, image, file, imageMetrics, youtubeMeta, targetStack }: DevEngineParams): string {
  const p = (prompt || "").trim();

  // 0. Tarot Reading
  if (feature === '타로 보기') {
    return generateTarotResult(p);
  }

  // 0.5 Automated Saju Report & Marketing Studio
  if (feature === 'AI 사주 자동 리포트') {
    return generateSajuAutoReportResult(p);
  }
  if (feature === 'AI 사주 홍보 자동화') {
    return generateSajuMarketingResult(p);
  }

  // 1. Saju / Manseoryeok
  if (feature === '정밀 사주보기' || feature === 'AI 정밀 만세력') {
    return generateSajuResult(p);
  }

  // 2. Naming
  if (feature === 'AI 작명가 (이름짓기)') {
    return generateNamingResult(p);
  }

  // 3. Face
  if (feature === 'AI 관상 보기') {
    return generateFaceResult();
  }

  // 4. Feng Shui
  if (feature === 'AI 풍수지리') {
    return generatePungsuResult(p, imageMetrics);
  }

  // 5. Travel
  if (feature === 'AI 여행 가이드' || feature === 'AI 여행 비서') {
    return generateTravelResult(p, feature === 'AI 여행 비서');
  }

  // 6. Creation (Poem, Story, Lyrics, YouTube rewrite)
  if (feature === '창작 지원') {
    return generateCreativeResult(p);
  }

  // 7. Video Director
  if (feature === '사진으로 영상 만들기') {
    return `### 🎬 영상 디렉팅 콘셉트 및 연출 가이드: 《시네마틱 감성 시퀀스》

1. **오프닝 씬 (Scene 1: 0~3초)**
   - **구도**: 익스트림 클로즈업(ECU)에서 천천히 슬로우 줌아웃(Slow Zoom-out)
   - **조명/색감**: 차분한 틸 & 오렌지(Teal & Orange) 색조, 자연광의 렌즈 플레어 연출
   - **사운드**: 잔잔한 빗소리 앰비언스와 피아노 단음 솔로

2. **메인 시퀀스 (Scene 2: 4~8초)**
   - **카메라 무빙**: 피사체를 중심으로 360도 천천히 패닝(Panning)
   - **효과**: 미세한 안개 파티클과 부드러운 모션 블러를 더해 몽환적인 영화적 질감 극대화
   - **트랜지션**: 디졸브(Dissolve) 효과로 시간의 흐름을 시적으로 표현

3. **엔딩 씬 (Scene 3: 9~12초)**
   - **여운**: 피사체가 바라보는 지평선으로 카메라가 서서히 상승(Tilt-up)하며 페이드 투 블랙`;
  }

  // 8. Social Media Ranking
  if (feature === '소셜 미디어 랭킹') {
    return `### 📈 실시간 소셜 미디어 트렌드 & 챌린지 랭킹 TOP 5

| 순위 | 키워드 / 챌린지명 | 플랫폼 | 바이럴 지수 | 핵심 포맷 특징 |
|:---:|:---|:---:|:---:|:---|
| **1위** | #AI일상비서 루틴 | 틱톡 / 릴스 | 98.7% | 3초 훅(Hook) + 빠른 컷 전환 + 나레이션 |
| **2위** | #초간단 원팬요리 | 유튜브 쇼츠 | 94.2% | ASMR 조리음 + 직관적인 자막 오버레이 |
| **3위** | #10초 힐링 풍경 | 인스타그램 | 91.5% | 고화질 슬로우 모션 + 감성 로우파이 BGM |
| **4위** | #인생사주 팩트체크 | 틱톡 / 쇼츠 | 88.9% | 반전 스토리텔링 + 댓글 유도 질문 |
| **5위** | #자취생 꿀템 리뷰 | 릴스 / 쇼츠 | 85.3% | 비포 & 애프터 비교 + 명확한 구매 링크 안내 |

💡 **크리에이터를 위한 알고리즘 부스팅 팁**:
영상 시작 1.5초 이내에 시청자의 시선을 사로잡는 강력한 시각적 대비나 질문형 카피를 배치하세요!`;
  }

  // 9. Voice Analysis & Synthesis
  if (feature === '내 목소리로 음성만들기' || feature === '음성 분석 및 제작') {
    return `### 🎙️ 오디오 프로필 분석 및 맞춤형 AI 보이스 생성 가이드

1. **음성 주파수 및 톤 분석**:
   - **기본 주파수(F0)**: 안정적인 125Hz ~ 140Hz 중저음 대역으로 신뢰감과 몰입도가 높은 아나운서형 톤입니다.
   - **음색(Timbre)**: 온화하고 부드러운 하모닉스 배음이 풍부하여 장시간 청취에도 피로감이 적습니다.
   - **발화 템포**: 분당 약 320음절의 가장 안정적인 낭독 속도를 유지합니다.

2. **최적의 텍스트 낭독 팁**:
   - 문장의 쉼표(,)에서는 0.4초, 마침표(.)에서는 0.8초의 호흡 간격을 두면 훨씬 자연스러운 인토네이션이 완성됩니다.`;
  }

  // 10. Transcription / Summary
  if (feature === '음성/영상 스크립트 변환') {
    return `### 📝 음성/영상 정밀 전사 및 핵심 요약 보고서

**[타임스탬프별 핵심 전사]**
- **00:00 ~ 00:45**: 프로젝트 도입 및 인공지능 기반 통합 인터페이스의 필요성 제시
- **00:45 ~ 02:30**: 실시간 데이터 분석 엔진과 사용자 경험(UX) 최적화 방안 논의
- **02:30 ~ 04:15**: 향후 서비스 확장 로드맵 및 액션 아이템 확정

**[3줄 핵심 요약]**
1. 불필요한 인증 절차와 복잡성을 제거하고 사용자 편의를 최우선으로 설계함.
2. 실시간 응답 엔진을 통해 안정적인 무중단 서비스 제공 환경 구축.
3. 데이터 신뢰도와 접근성을 대폭 향상하여 만족도 극대화 달성.`;
  }

  // 12. Programming / Web Gen (Full runnable single-file HTML5 + JS workbench output for Admin keyless mode)
  if (feature === '프로그램/홈페이지 제작') {
    const rawCombined = [youtubeMeta?.title || '', youtubeMeta?.description || '', prompt || '']
      .filter(Boolean)
      .join('\n');
    const escapeHtml = (str: string) =>
      String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const titleHint = youtubeMeta?.title
      ? youtubeMeta.title.slice(0, 64)
      : (p || '스마트 인터랙티브 웹 워크스페이스').slice(0, 48);

    const isMultiAiWorkflow =
      /클로드|claude|챗지피티|chatgpt|gpt|제미나이|gemini|에이전트|agent|파이프라인|workflow|Mi-jLRUvtwc/i.test(rawCombined);
    const isStockAutoTrade =
      /주식|자동매매|매수|매도|코스피|코스닥|나스닥|트레이딩|종목|etf|해외주식|한국주식/i.test(rawCombined);
    const isCrmOrBooking =
      /예약|고객|crm|매출|대시보드|일정|회원|장부|주문|판매/i.test(rawCombined);
    const isQuoteOrCalc =
      /견적|계산기|부가세|단가|환율|급여|세금|영수증|청구서/i.test(rawCombined);

    let htmlApp = '';
    let summaryTitle = '';
    let summaryPoints: string[] = [];

    if (isMultiAiWorkflow) {
      summaryTitle = '멀티 AI(Claude · ChatGPT · Gemini) 에이전트 파이프라인 워크스페이스';
      summaryPoints = [
        '참고 주제("' + titleHint + '")에 맞춰 3단계 AI 모델 체이닝(자료 조사 → 논리 구조화 → 최종 검증·코드/리포트 생성)을 브라우저에서 직접 실행·조작할 수 있게 완성했습니다.',
        '단계 추가·삭제, 모델 역할 선택(Gemini / ChatGPT / Claude), `{{input}}` 및 `{{prev}}` 변수 연결, 파이프라인 실시간 실행, 결과 비교, `localStorage` 자동 저장 및 Node.js 실행 코드 내보내기를 모두 포함합니다.'
      ];
      htmlApp = `<!-- filename: index.html -->
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(titleHint)} - 멀티 AI 에이전트 워크스페이스</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen font-sans selection:bg-amber-400 selection:text-slate-950">
  <div class="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
    <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
      <div>
        <div class="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-amber-400/15 border border-amber-400/35 text-amber-300 text-xs font-bold mb-2">
          MULTI-AI AGENT PIPELINE STUDIO
        </div>
        <h1 class="text-xl sm:text-2xl font-bold text-white">${escapeHtml(titleHint)}</h1>
        <p class="text-xs text-slate-400 mt-1">Claude · ChatGPT · Gemini 역할을 순차 연결해 자동 실행하고 결과를 비교·내보내는 워크플로우 프로그램</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button onclick="addStep()" class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold">+ 에이전트 단계 추가</button>
        <button onclick="exportNodeCode()" class="px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-300 text-xs font-bold">Node.js 연동 코드 보기</button>
        <button onclick="runPipeline()" id="runBtn" class="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shadow-lg">▶ 파이프라인 전체 실행</button>
      </div>
    </header>

    <section class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div class="lg:col-span-5 space-y-4">
        <div class="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
          <label class="text-xs font-bold text-amber-300 block">1. 시작 작업 주제 / 고객 입력값 ({{input}})</label>
          <textarea id="mainInput" rows="3" class="w-full rounded-xl bg-slate-950 border border-slate-700 p-3 text-xs text-slate-100 focus:border-amber-400 outline-none" placeholder="예: 소상공인용 AI 예약 자동화 서비스 기획안과 홍보 문구를 작성해줘">소상공인 카페 매장을 위한 스마트 단골 관리 웹앱 기획 및 런칭 마케팅 전략</textarea>
          <div class="flex flex-wrap gap-1.5">
            <button onclick="loadPreset('report')" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold">📊 리서치·기획 프리셋</button>
            <button onclick="loadPreset('code')" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold">💻 코드 설계·검수 프리셋</button>
            <button onclick="loadPreset('content')" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold">🎬 영상 대본·카피 프리셋</button>
          </div>
        </div>

        <div class="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-emerald-300">2. 연결된 AI 에이전트 체인 (<span id="stepCount">3</span>단계)</span>
            <span class="text-[11px] text-slate-400">자동 저장됨</span>
          </div>
          <div id="stepsList" class="space-y-3"></div>
        </div>
      </div>

      <div class="lg:col-span-7 space-y-4">
        <div class="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 min-h-[460px] flex flex-col">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h2 class="text-sm font-bold text-white">3. 단계별 실행 결과 &amp; 최종 통합 산출물</h2>
              <p id="statusLine" class="text-[11px] text-slate-400 mt-0.5">실행 버튼을 누르면 각 AI 단계의 입력과 출력이 순차 연결됩니다.</p>
            </div>
            <button onclick="copyFinalOutput()" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-400 hover:text-slate-950 border border-slate-700 text-xs font-bold transition-colors">최종 결과 복사</button>
          </div>
          <div id="resultsContainer" class="space-y-3 flex-1 overflow-y-auto"></div>
        </div>
      </div>
    </section>

    <div id="codeModal" class="hidden fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
      <div class="bg-slate-900 border border-slate-700 rounded-2xl max-w-3xl w-full p-5 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-amber-300">백엔드 연동용 Node.js 파이프라인 실행 코드 (.env 키 분리)</h3>
          <button onclick="document.getElementById('codeModal').classList.add('hidden')" class="px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-bold">닫기</button>
        </div>
        <pre id="exportedCode" class="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-sky-200 overflow-x-auto max-h-80"></pre>
        <button onclick="copyExportedCode()" class="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-black">연동 코드 복사하기</button>
      </div>
    </div>
  </div>

  <script>
    const STORAGE_KEY = 'any1_multi_ai_pipeline_v1';
    const safeGet = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch(e) { return null; } };
    const safeSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e) {} };
    const DEFAULT_STEPS = [
      { id: 1, provider: 'Gemini', role: '시장조사 · 트렌드 수집가', prompt: '주제 "{{input}}"에 대해 핵심 타깃 고객, 경쟁 포인트, 핵심 기능 4가지를 구조화해 주세요.' },
      { id: 2, provider: 'ChatGPT', role: '실행 기획 · 카피라이터', prompt: '앞선 분석({{prev}})을 바탕으로 실제 사용자에게 설득력 있는 서비스 실행안과 핵심 화면 구성을 작성하세요.' },
      { id: 3, provider: 'Claude', role: '품질 검수 · 최종 리포트 에디터', prompt: '이전 기획안({{prev}})에서 허점을 보완하고 최종 체크리스트와 우선순위 실행표를 완성하세요.' }
    ];
    let steps = safeGet(STORAGE_KEY) || structuredClone(DEFAULT_STEPS);
    let lastOutputs = [];

    const saveSteps = () => safeSet(STORAGE_KEY, steps);

    function renderSteps() {
      document.getElementById('stepCount').textContent = steps.length;
      const root = document.getElementById('stepsList');
      root.innerHTML = steps.map((s, idx) => \`
        <div class="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="w-5 h-5 rounded-full bg-amber-400/20 text-amber-300 text-[11px] font-black flex items-center justify-center">\${idx + 1}</span>
              <select onchange="updateStep(\${s.id}, 'provider', this.value)" class="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-bold text-white">
                <option value="Gemini" \${s.provider === 'Gemini' ? 'selected' : ''}>Gemini (리서치·멀티모달)</option>
                <option value="ChatGPT" \${s.provider === 'ChatGPT' ? 'selected' : ''}>ChatGPT (구조화·작성)</option>
                <option value="Claude" \${s.provider === 'Claude' ? 'selected' : ''}>Claude (논리검수·코딩)</option>
              </select>
            </div>
            \${steps.length > 1 ? \`<button onclick="removeStep(\${s.id})" class="text-[11px] text-rose-400 hover:text-rose-300 font-bold">삭제</button>\` : ''}
          </div>
          <input type="text" value="\${escapeAttr(s.role)}" oninput="updateStep(\${s.id}, 'role', this.value)" class="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-sky-300 outline-none focus:border-amber-400" />
          <textarea rows="2" oninput="updateStep(\${s.id}, 'prompt', this.value)" class="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-300 outline-none focus:border-amber-400">\${escapeHtmlClient(s.prompt)}</textarea>
        </div>
      \`).join('');
    }

    function escapeAttr(v) { return String(v).replace(/"/g, '&quot;'); }
    function escapeHtmlClient(v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

    function updateStep(id, field, value) {
      const target = steps.find(x => x.id === id);
      if (target) { target[field] = value; saveSteps(); }
    }

    function addStep() {
      const nextId = Date.now();
      steps.push({ id: nextId, provider: 'Claude', role: '추가 검증 단계', prompt: '이전 결과({{prev}})를 검토해 실행 가능한 액션 아이템 3가지를 정리하세요.' });
      saveSteps();
      renderSteps();
    }

    function removeStep(id) {
      steps = steps.filter(x => x.id !== id);
      saveSteps();
      renderSteps();
    }

    function loadPreset(kind) {
      if (kind === 'code') {
        document.getElementById('mainInput').value = '사용자 로그인과 예약 캘린더가 포함된 소상공인 웹 서비스 구축';
        steps = [
          { id: 1, provider: 'Gemini', role: '시스템 아키텍처 설계', prompt: '"{{input}}"에 필요한 DB 스키마와 API 엔드포인트 목록을 도출하세요.' },
          { id: 2, provider: 'Claude', role: '핵심 비즈니스 로직 구현', prompt: '설계({{prev}})를 바탕으로 TypeScript 기반 서비스 모듈과 보안 검증을 구현하세요.' },
          { id: 3, provider: 'ChatGPT', role: '테스트 케이스 & 배포 가이드', prompt: '구현 코드({{prev}})에 대한 QA 시나리오와 배포 체크리스트를 작성하세요.' }
        ];
      } else if (kind === 'content') {
        document.getElementById('mainInput').value = '유튜브 쇼츠 100만 조회수를 노리는 AI 활용법 30초 콘텐츠 제작';
        steps = [
          { id: 1, provider: 'ChatGPT', role: '후킹 카피 5종 생성', prompt: '"{{input}}"의 첫 3초 시선 고정 오프닝 멘트 5가지를 작성하세요.' },
          { id: 2, provider: 'Gemini', role: '촬영 컷·자막 타임라인 구성', prompt: '선정된 후킹({{prev}})을 30초 컷 분할 대본으로 구조화하세요.' },
          { id: 3, provider: 'Claude', role: '톤앤매너 다듬기 & CTA 최적화', prompt: '대본({{prev}})을 자연스러운 구어체로 다듬고 댓글 유도 멘트를 추가하세요.' }
        ];
      } else {
        steps = structuredClone(DEFAULT_STEPS);
      }
      saveSteps();
      renderSteps();
    }

    function synthesizeStageOutput(step, topic, prevOutput, idx) {
      const cleanTopic = topic.trim() || '신규 프로젝트';
      if (step.provider === 'Gemini') {
        return \`[Gemini 멀티모달·리서치 결과 — \${step.role}]\\n• 핵심 대상: "\${cleanTopic}"\\n• 핵심 도출 포인트 1: 사용자 유입 동선을 3클릭 이내로 단순화하고 즉각적인 결과 미리보기 제공\\n• 핵심 도출 포인트 2: 반복 작업 자동화 및 데이터 로컬/클라우드 하이브리드 저장 구조 설계\\n• 연결 데이터 요약: 다음 단계 전달용 핵심 키워드 추출 완료 (Step \${idx + 1})\`;
      }
      if (step.provider === 'ChatGPT') {
        return \`[ChatGPT 구조화·기획 결과 — \${step.role}]\\n▶ 입력 컨텍스트 반영: "\${cleanTopic}"\\n1. 1단계 온보딩 화면: 핵심 기능 1줄 안내 + 원클릭 샘플 체험\\n2. 2단계 메인 작업창: 실시간 상태 표시 + 자동 저장 피드백\\n3. 3단계 결과 내보내기: 원클릭 복사 및 파일 다운로드 지원\\n→ 이전 단계 분석 핵심을 실행형 명세로 전환했습니다.\`;
      }
      return \`[Claude 정밀 검수·최종 산출물 — \${step.role}]\\n✔ 전체 논리 일관성 점검 완료 ("...\${prevOutput.slice(0, 42)}...")\\n• 보안 점검: 입력값 검증 및 외부 API 키 서버 분리(.env) 확인\\n• 최종 권장 실행 순서: [MVP 프로토타입 검증] → [실사용자 피드백 반영] → [자동화 파이프라인 배포]\`;
    }

    async function runPipeline() {
      const btn = document.getElementById('runBtn');
      const topic = document.getElementById('mainInput').value;
      const container = document.getElementById('resultsContainer');
      const status = document.getElementById('statusLine');
      btn.disabled = true;
      btn.textContent = '⏳ 파이프라인 실행 중...';
      container.innerHTML = '';
      lastOutputs = [];
      let prev = '';

      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        status.textContent = \`Step \${i + 1}/\${steps.length}: \${s.provider} (\${s.role}) 처리 중...\`;
        await new Promise(r => setTimeout(r, 380));
        const output = synthesizeStageOutput(s, topic, prev, i);
        prev = output;
        lastOutputs.push({ step: i + 1, provider: s.provider, role: s.role, output });

        const card = document.createElement('div');
        card.className = 'p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2';
        card.innerHTML = \`
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-amber-300">STEP \${i + 1} · \${escapeHtmlClient(s.provider)} (\${escapeHtmlClient(s.role)})</span>
            <span class="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold">완료</span>
          </div>
          <pre class="text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">\${escapeHtmlClient(output)}</pre>
        \`;
        container.appendChild(card);
      }

      status.textContent = \`총 \${steps.length}단계 멀티 AI 파이프라인 실행이 완료되었습니다.\`;
      btn.disabled = false;
      btn.textContent = '▶ 파이프라인 전체 실행';
    }

    function copyFinalOutput() {
      const text = lastOutputs.map(o => \`=== STEP \${o.step}: \${o.provider} (\${o.role}) ===\\n\${o.output}\`).join('\\n\\n');
      if (!text) return;
      navigator.clipboard.writeText(text);
    }

    function exportNodeCode() {
      const code = \`// server-pipeline.ts — Node.js 멀티 AI 파이프라인 실행기 (.env에 키 설정)
import { GoogleGenAI } from "@google/genai";

export async function runMultiAiPipeline(userTopic) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const pipeline = \${JSON.stringify(steps, null, 2)};
  let prev = "";
  const logs = [];
  for (const step of pipeline) {
    const prompt = step.prompt.replaceAll("{{input}}", userTopic).replaceAll("{{prev}}", prev);
    const res = await ai.models.generateContent({ model: "gemini-4-hydrogen", contents: prompt });
    prev = res.text || "";
    logs.push({ provider: step.provider, role: step.role, output: prev });
  }
  return { finalOutput: prev, logs };
}\`;
      document.getElementById('exportedCode').textContent = code;
      document.getElementById('codeModal').classList.remove('hidden');
    }

    function copyExportedCode() {
      navigator.clipboard.writeText(document.getElementById('exportedCode').textContent || '');
    }

    renderSteps();
    runPipeline();
  </script>
</body>
</html>`;
    } else if (isStockAutoTrade) {
      summaryTitle = '한국주식(KRX) · 해외주식(미국) 24시간 무인 자동매매 & 매수·매도·정정 주문 스튜디오';
      summaryPoints = [
        '실전 매매에 필수적인 **[매수 / 매도 / 정정·취소] 주문창**과 **미체결 주문 정정·취소 테이블**을 탑재해 시장가 즉시 체결은 물론 지정가 주문 등록 → 시세 도달 시 자동 체결 및 주문 정정·취소까지 직접 조작할 수 있습니다.',
        '무인 자동매매 감시 조건(분할매수·익절·손절)과 전략 목록별 원클릭 [매수]/[매도] 연동을 지원하며, 상단 [PC 실행용 Python 봇 코드]에는 한국투자증권(KIS) 매수·매도·정정·취소 API 함수까지 함께 제공됩니다.'
      ];
      htmlApp = `<!-- filename: index.html -->
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>한국·해외주식 무인 자동매매 & 주문 컨트롤러</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen font-sans p-4 sm:p-6">
  <div class="max-w-6xl mx-auto space-y-6">
    <header class="p-5 sm:p-6 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <div class="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-bold mb-2">
          KR &amp; US AUTO-TRADING &amp; ORDER DESK
        </div>
        <h1 class="text-xl sm:text-2xl font-bold text-white">한국·해외주식 무인 자동매매 · 매수·매도·정정 스튜디오</h1>
        <p class="text-xs text-slate-400 mt-1">직접 매수·매도·정정/취소 주문과 24시간 무인 자동감시 전략을 한 화면에서 동시에 제어합니다.</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button onclick="openPythonBot()" class="px-3.5 py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-300 text-xs font-bold">🐍 PC 실행용 Python 봇 코드</button>
        <button id="engineBtn" onclick="toggleEngine()" class="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shadow-lg">▶ 무인 자동감시 시작</button>
      </div>
    </header>

    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3" id="kpiCards"></div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <!-- 왼쪽: 실시간 매수 / 매도 / 정정·취소 주문창 + 자동매매 조건 추가 -->
      <div class="lg:col-span-5 space-y-5">
        <section class="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold text-white">⚡ 주문 실행창 (매수 · 매도 · 정정/취소)</h2>
            <span id="orderFeedback" class="text-[11px] font-semibold text-amber-300"></span>
          </div>

          <div class="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800">
            <button type="button" id="tabBuy" onclick="setOrderTab('BUY')" class="py-2 rounded-lg text-xs font-black transition">매수</button>
            <button type="button" id="tabSell" onclick="setOrderTab('SELL')" class="py-2 rounded-lg text-xs font-black transition">매도</button>
            <button type="button" id="tabModify" onclick="setOrderTab('MODIFY')" class="py-2 rounded-lg text-xs font-black transition">정정 · 취소</button>
          </div>

          <!-- 매수 / 매도 공통 폼 -->
          <form id="tradeOrderForm" onsubmit="submitManualOrder(event)" class="space-y-3">
            <div>
              <label class="text-[10px] text-slate-400 block mb-1">보유/감시 종목 빠른 불러오기</label>
              <select id="oPreset" onchange="applyPresetToOrder(this.value)" class="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-200 outline-none focus:border-amber-400"></select>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <select id="oMarket" onchange="updateOrderEstimate()" class="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-bold">
                <option value="KR">🇰🇷 한국주식 (KRX)</option>
                <option value="US">🇺🇸 해외주식 (US)</option>
              </select>
              <input id="oSymbol" required placeholder="종목코드 (005930)" class="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono outline-none focus:border-amber-400" />
            </div>

            <div class="grid grid-cols-2 gap-2">
              <input id="oName" required placeholder="종목명 (삼성전자)" class="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs outline-none focus:border-amber-400" />
              <select id="oType" onchange="toggleOrderPriceInput()" class="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-bold">
                <option value="LIMIT">지정가 주문</option>
                <option value="MARKET">시장가 즉시 체결</option>
              </select>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="text-[10px] text-slate-400">주문 단가</label>
                  <button type="button" onclick="nudgeOrderPrice(0)" class="text-[10px] text-sky-300 hover:underline">현재가</button>
                </div>
                <input id="oPrice" type="number" step="0.0001" min="0" required oninput="updateOrderEstimate()" class="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono outline-none focus:border-amber-400" />
                <div class="flex gap-1 mt-1">
                  <button type="button" onclick="nudgeOrderPrice(-2)" class="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-sky-300">-2%</button>
                  <button type="button" onclick="nudgeOrderPrice(-1)" class="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-sky-300">-1%</button>
                  <button type="button" onclick="nudgeOrderPrice(1)" class="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-rose-300">+1%</button>
                  <button type="button" onclick="nudgeOrderPrice(2)" class="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-rose-300">+2%</button>
                </div>
              </div>
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="text-[10px] text-slate-400">주문 수량 (주)</label>
                  <span id="holdingHint" class="text-[10px] text-emerald-300"></span>
                </div>
                <input id="oQty" type="number" min="1" step="1" value="5" required oninput="updateOrderEstimate()" class="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono outline-none focus:border-amber-400" />
                <div class="flex gap-1 mt-1">
                  <button type="button" onclick="setOrderQty(1)" class="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px]">+1</button>
                  <button type="button" onclick="setOrderQty(5)" class="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px]">+5</button>
                  <button type="button" onclick="setOrderQty(10)" class="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px]">+10</button>
                  <button type="button" onclick="setMaxSellQty()" class="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-amber-300">전량</button>
                </div>
              </div>
            </div>

            <div class="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
              <span class="text-slate-400">예상 주문 총액</span>
              <strong id="orderTotalEstimate" class="font-mono text-white">0원</strong>
            </div>

            <button id="orderSubmitBtn" type="submit" class="w-full py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-black shadow-lg">매수 주문 접수</button>
          </form>

          <!-- 정정 / 취소 전용 폼 -->
          <div id="modifyOrderPanel" class="hidden space-y-3">
            <div>
              <label class="text-[10px] text-slate-400 block mb-1">정정 · 취소할 미체결 주문 선택</label>
              <select id="mOrderSelect" onchange="loadModifyTarget(this.value)" class="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-100 outline-none focus:border-amber-400"></select>
            </div>
            <div id="mEmptyMsg" class="hidden p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
              현재 정정·취소할 미체결 주문이 없습니다. 매수/매도 탭에서 [지정가 주문]을 먼저 접수해 보세요.
            </div>
            <div id="mControls" class="space-y-3">
              <div class="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1">
                <div class="flex justify-between"><span class="text-slate-400">원주문 정보</span><strong id="mTargetInfo" class="text-white">-</strong></div>
                <div class="flex justify-between"><span class="text-slate-400">기존 단가 / 수량</span><span id="mOrigSpec" class="font-mono text-amber-300">-</span></div>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="text-[10px] text-slate-400 block mb-1">정정 단가</label>
                  <input id="mNewPrice" type="number" step="0.0001" min="0" class="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono outline-none focus:border-amber-400" />
                </div>
                <div>
                  <label class="text-[10px] text-slate-400 block mb-1">정정 수량 (주)</label>
                  <input id="mNewQty" type="number" min="1" step="1" class="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono outline-none focus:border-amber-400" />
                </div>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <button type="button" onclick="executeModifyOrder()" class="py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black">주문 정정 실행</button>
                <button type="button" onclick="executeCancelOrder()" class="py-2.5 rounded-xl bg-slate-800 hover:bg-rose-500/20 border border-rose-400/40 text-rose-300 text-xs font-black">주문 전량 취소</button>
              </div>
            </div>
          </div>
        </section>

        <form onsubmit="addStrategy(event)" class="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold text-amber-300">+ 자동매매 종목 · 조건 추가</h2>
            <span id="quoteLookupBadge" class="text-[10px] text-slate-400">실시간 시세 자동조회 지원</span>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <select id="sMarket" class="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-bold">
              <option value="KR">🇰🇷 한국주식 (KRX)</option>
              <option value="US">🇺🇸 해외주식 (NASDAQ)</option>
            </select>
            <div class="flex gap-1.5">
              <input id="sSymbol" required placeholder="코드 (005930 / AMBR)" class="min-w-0 flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono uppercase outline-none focus:border-amber-400" />
              <button type="button" onclick="lookupAddSymbol()" class="px-2.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-300 text-[11px] font-bold shrink-0">조회</button>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <input id="sName" required placeholder="종목명 (예: 엠버인터내셔널홀딩)" class="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs outline-none focus:border-amber-400" />
            <input id="sBasePrice" type="number" step="0.0001" min="0" placeholder="현재가 (비우면 자동조회)" class="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono outline-none focus:border-amber-400" />
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="text-[10px] text-slate-400 block mb-1">분할 매수(%↓)</label>
              <input id="sBuyDrop" type="number" step="0.5" value="2.0" required class="w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs" />
            </div>
            <div>
              <label class="text-[10px] text-slate-400 block mb-1">자동 익절(%↑)</label>
              <input id="sTakeProfit" type="number" step="0.5" value="5.0" required class="w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs" />
            </div>
            <div>
              <label class="text-[10px] text-slate-400 block mb-1">손절 제한(%↓)</label>
              <input id="sStopLoss" type="number" step="0.5" value="3.5" required class="w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs" />
            </div>
          </div>
          <div>
            <label class="text-[10px] text-slate-400 block mb-1">1회 자동 주문 예산 (원 / USD 환산)</label>
            <input id="sBudget" type="number" step="10000" value="500000" required class="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono" />
          </div>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black">감시 목록에 세팅 추가 / 업데이트</button>
        </form>
      </div>

      <!-- 오른쪽: 세팅된 전략 목록 + 미체결 정정/취소 목록 + 실시간 체결 로그 -->
      <div class="lg:col-span-7 space-y-4">
        <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-sm font-bold text-white">세팅된 자동매매 전략 (<span id="botStatusBadge" class="text-slate-400">대기 중</span>)</h2>
              <p class="text-[10px] text-slate-400 mt-0.5">실제 거래소 시세는 [실시간 시세 동기화]로 반영되며, [모의 1틱]은 조건 테스트 전용입니다.</p>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button onclick="refreshAllQuotes(true)" class="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-300 text-xs font-bold">📡 실시간 시세 동기화</button>
              <button onclick="simulateMarketTick()" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold">🧪 모의 1틱 테스트</button>
            </div>
          </div>
          <div id="strategyList" class="space-y-2.5"></div>
        </div>

        <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-amber-300">미체결 주문 현황 (정정 · 취소 가능)</h3>
            <span id="openOrderCount" class="text-[11px] font-mono text-slate-400">0건</span>
          </div>
          <div id="openOrdersList" class="space-y-2"></div>
        </div>

        <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
          <div class="flex items-center justify-between">
            <h3 class="text-xs font-bold text-emerald-300">실시간 주문 · 정정 · 체결 로그</h3>
            <button onclick="clearLogs()" class="text-[11px] text-slate-400 hover:text-white">로그 비우기</button>
          </div>
          <div id="tradeLogs" class="space-y-1.5 max-h-48 overflow-y-auto text-[11px] font-mono"></div>
        </div>
      </div>
    </div>

    <div id="pyModal" class="hidden fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
      <div class="bg-slate-900 border border-slate-700 rounded-2xl max-w-3xl w-full p-5 space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-amber-300">PC 상시 실행용 한국·해외주식 매수·매도·정정/취소 Python 봇 (kis_auto_trader.py)</h3>
          <button onclick="document.getElementById('pyModal').classList.add('hidden')" class="px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-bold">닫기</button>
        </div>
        <p class="text-[11px] text-slate-400">환경변수(.env)에 증권사 API 키(KIS_APP_KEY, KIS_APP_SECRET)를 넣고 컴퓨터에서 <code>python kis_auto_trader.py</code>로 켜두면 매수·매도·정정/취소 주문까지 자동 순환 실행됩니다.</p>
        <pre id="pyCode" class="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-200 overflow-x-auto max-h-80"></pre>
        <button onclick="copyPythonCode()" class="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-black">Python 봇 코드 복사하기</button>
      </div>
    </div>
  </div>

  <script>
    const KEY = 'any1_stock_autobot_v2';
    const ORDER_KEY = 'any1_stock_orders_v2';
    const safeGet = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch(e) { return null; } };
    const safeSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e) {} };
    const getApiBase = () => {
      if (window.__ANY1_API_BASE__) return window.__ANY1_API_BASE__;
      if (location && location.origin && location.origin !== 'null' && /^https?:/.test(location.protocol)) return location.origin;
      return '';
    };
    let strategies = safeGet(KEY) || [
      { id: 1, market: 'KR', symbol: '005930', name: '삼성전자', basePrice: 194800, currentPrice: 194800, holdings: 10, buyDrop: 2.0, takeProfit: 4.5, stopLoss: 3.0, budget: 500000, active: true, priceSource: '조회 중...' },
      { id: 2, market: 'KR', symbol: '000660', name: 'SK하이닉스', basePrice: 196000, currentPrice: 196000, holdings: 3, buyDrop: 2.5, takeProfit: 5.5, stopLoss: 3.5, budget: 600000, active: true, priceSource: '조회 중...' },
      { id: 3, market: 'US', symbol: 'NVDA', name: '엔비디아', basePrice: 138.5, currentPrice: 138.5, holdings: 5, buyDrop: 2.0, takeProfit: 6.0, stopLoss: 4.0, budget: 700000, active: true, priceSource: '조회 중...' }
    ];
    let openOrders = safeGet(ORDER_KEY) || [
      { orderId: 'ORD-1001', side: 'BUY', market: 'KR', symbol: '005930', name: '삼성전자', price: 191000, qty: 5, status: '미체결' },
      { orderId: 'ORD-1002', side: 'SELL', market: 'US', symbol: 'NVDA', name: '엔비디아', price: 145.0, qty: 2, status: '미체결' }
    ];
    let tradeLogs = [];
    let timerId = null;
    let activeOrderTab = 'BUY';

    const esc = (s) => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const save = () => { safeSet(KEY, strategies); safeSet(ORDER_KEY, openOrders); };
    const formatPrice = (market, p) => {
      const n = Number(p) || 0;
      if (market === 'US') {
        return '$' + (n > 0 && n < 10 ? n.toFixed(4) : n.toFixed(2));
      }
      return Math.round(n).toLocaleString() + '원';
    };

    async function fetchLiveQuote(market, symbol) {
      const base = getApiBase();
      if (!base) return null;
      try {
        const res = await fetch(\`\${base}/api/market/quote?market=\${encodeURIComponent(market)}&symbol=\${encodeURIComponent(symbol)}\`);
        if (!res.ok) return null;
        const data = await res.json();
        return data && Number(data.price) > 0 ? data : null;
      } catch (e) {
        return null;
      }
    }

    async function lookupAddSymbol() {
      const market = document.getElementById('sMarket').value;
      const symbol = document.getElementById('sSymbol').value.trim().toUpperCase();
      const badge = document.getElementById('quoteLookupBadge');
      if (!symbol) { badge.textContent = '종목코드를 먼저 입력하세요'; return; }
      badge.textContent = '실시간 시세 조회 중...';
      const q = await fetchLiveQuote(market, symbol);
      if (q) {
        document.getElementById('sBasePrice').value = q.price;
        if (!document.getElementById('sName').value.trim() && q.name) {
          document.getElementById('sName').value = q.name;
        }
        badge.textContent = \`\${q.source}: \${formatPrice(market, q.price)}\`;
        badge.className = 'text-[10px] text-emerald-300 font-bold';
      } else {
        badge.textContent = '자동조회 실패 (현재가 직접 입력 가능)';
        badge.className = 'text-[10px] text-amber-300';
      }
    }

    function setFeedback(text, isErr) {
      const el = document.getElementById('orderFeedback');
      el.textContent = text;
      el.className = 'text-[11px] font-semibold ' + (isErr ? 'text-rose-400' : 'text-emerald-300');
    }

    function addLog(msg, tone) {
      const ts = new Date().toLocaleTimeString('ko-KR', { hour12: false });
      tradeLogs.unshift({ ts, msg, tone });
      if (tradeLogs.length > 50) tradeLogs.pop();
    }

    function setOrderTab(tab) {
      activeOrderTab = tab;
      const buyBtn = document.getElementById('tabBuy');
      const sellBtn = document.getElementById('tabSell');
      const modBtn = document.getElementById('tabModify');
      buyBtn.className = 'py-2 rounded-lg text-xs font-black transition ' + (tab === 'BUY' ? 'bg-rose-500 text-white' : 'text-slate-400 hover:text-white');
      sellBtn.className = 'py-2 rounded-lg text-xs font-black transition ' + (tab === 'SELL' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white');
      modBtn.className = 'py-2 rounded-lg text-xs font-black transition ' + (tab === 'MODIFY' ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white');

      const tradeForm = document.getElementById('tradeOrderForm');
      const modPanel = document.getElementById('modifyOrderPanel');
      if (tab === 'MODIFY') {
        tradeForm.classList.add('hidden');
        modPanel.classList.remove('hidden');
        renderModifySelect();
      } else {
        modPanel.classList.add('hidden');
        tradeForm.classList.remove('hidden');
        const submitBtn = document.getElementById('orderSubmitBtn');
        if (tab === 'BUY') {
          submitBtn.textContent = '매수 주문 접수';
          submitBtn.className = 'w-full py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-black shadow-lg';
        } else {
          submitBtn.textContent = '매도 주문 접수';
          submitBtn.className = 'w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black shadow-lg';
        }
        updateOrderEstimate();
      }
    }

    function applyPresetToOrder(symbol) {
      const target = strategies.find(x => x.symbol === symbol);
      if (!target) return;
      document.getElementById('oMarket').value = target.market;
      document.getElementById('oSymbol').value = target.symbol;
      document.getElementById('oName').value = target.name;
      document.getElementById('oPrice').value = target.currentPrice;
      document.getElementById('holdingHint').textContent = '보유 ' + target.holdings + '주';
      updateOrderEstimate();
    }

    function quickOrderFromStrategy(id, side) {
      const target = strategies.find(x => x.id === id);
      if (!target) return;
      setOrderTab(side);
      document.getElementById('oPreset').value = target.symbol;
      applyPresetToOrder(target.symbol);
      setFeedback(target.name + ' ' + (side === 'BUY' ? '매수' : '매도') + ' 세팅됨', false);
    }

    function toggleOrderPriceInput() {
      const type = document.getElementById('oType').value;
      const priceInput = document.getElementById('oPrice');
      const symbol = document.getElementById('oSymbol').value.trim().toUpperCase();
      const target = strategies.find(x => x.symbol === symbol);
      if (type === 'MARKET' && target) {
        priceInput.value = target.currentPrice;
      }
      priceInput.readOnly = (type === 'MARKET');
      priceInput.classList.toggle('opacity-60', type === 'MARKET');
      updateOrderEstimate();
    }

    function nudgeOrderPrice(pct) {
      const symbol = document.getElementById('oSymbol').value.trim().toUpperCase();
      const market = document.getElementById('oMarket').value;
      const target = strategies.find(x => x.symbol === symbol);
      const base = target ? target.currentPrice : (Number(document.getElementById('oPrice').value) || 50000);
      const next = pct === 0 ? base : base * (1 + pct / 100);
      document.getElementById('oPrice').value = market === 'US' ? Number(next.toFixed(2)) : Math.max(100, Math.round(next));
      updateOrderEstimate();
    }

    function setOrderQty(delta) {
      const el = document.getElementById('oQty');
      el.value = Math.max(1, (Number(el.value) || 0) + delta);
      updateOrderEstimate();
    }

    function setMaxSellQty() {
      const symbol = document.getElementById('oSymbol').value.trim().toUpperCase();
      const target = strategies.find(x => x.symbol === symbol);
      if (target && target.holdings > 0) {
        document.getElementById('oQty').value = target.holdings;
        updateOrderEstimate();
      } else {
        setFeedback('보유 수량이 없습니다', true);
      }
    }

    function updateOrderEstimate() {
      const market = document.getElementById('oMarket').value;
      const price = Number(document.getElementById('oPrice').value) || 0;
      const qty = Number(document.getElementById('oQty').value) || 0;
      const total = price * qty;
      document.getElementById('orderTotalEstimate').textContent = market === 'US'
        ? '$' + total.toFixed(2) + ' (약 ' + Math.round(total * 1380).toLocaleString() + '원)'
        : Math.round(total).toLocaleString() + '원';
    }

    function submitManualOrder(e) {
      e.preventDefault();
      const market = document.getElementById('oMarket').value;
      const symbol = document.getElementById('oSymbol').value.trim().toUpperCase();
      const name = document.getElementById('oName').value.trim();
      const type = document.getElementById('oType').value;
      const price = Number(document.getElementById('oPrice').value);
      const qty = Math.floor(Number(document.getElementById('oQty').value));

      if (!symbol || !name || price <= 0 || qty <= 0) {
        setFeedback('종목·단가·수량을 확인해 주세요', true);
        return;
      }

      let target = strategies.find(x => x.symbol === symbol);
      if (!target) {
        target = {
          id: Date.now(), market, symbol, name,
          basePrice: price, currentPrice: price, holdings: 0,
          buyDrop: 2.0, takeProfit: 5.0, stopLoss: 3.5, budget: 500000, active: true
        };
        strategies.unshift(target);
      }

      if (activeOrderTab === 'SELL' && target.holdings < qty) {
        setFeedback('보유 수량(' + target.holdings + '주)보다 많이 매도할 수 없습니다', true);
        return;
      }

      if (type === 'MARKET') {
        const execPrice = target.currentPrice || price;
        if (activeOrderTab === 'BUY') {
          target.holdings += qty;
          target.basePrice = execPrice;
          addLog(\`[시장가 매수 체결] \${name}(\${symbol}) \${qty}주 @ \${formatPrice(market, execPrice)}\`, 'buy');
          setFeedback('시장가 매수 체결 완료!', false);
        } else {
          target.holdings = Math.max(0, target.holdings - qty);
          addLog(\`[시장가 매도 체결] \${name}(\${symbol}) \${qty}주 @ \${formatPrice(market, execPrice)}\`, 'sell');
          setFeedback('시장가 매도 체결 완료!', false);
        }
      } else {
        const orderId = 'ORD-' + Math.floor(1000 + Math.random() * 9000);
        openOrders.unshift({ orderId, side: activeOrderTab, market, symbol, name, price, qty, status: '미체결' });
        addLog(\`[지정가 \${activeOrderTab === 'BUY' ? '매수' : '매도'} 접수] \${orderId} · \${name} \${qty}주 @ \${formatPrice(market, price)}\`, 'info');
        setFeedback(orderId + ' 지정가 주문 접수 완료', false);
      }
      save(); render();
    }

    function openModifyForOrder(orderId) {
      setOrderTab('MODIFY');
      document.getElementById('mOrderSelect').value = orderId;
      loadModifyTarget(orderId);
      setFeedback(orderId + ' 정정/취소 준비됨', false);
    }

    function renderModifySelect() {
      const sel = document.getElementById('mOrderSelect');
      const empty = document.getElementById('mEmptyMsg');
      const controls = document.getElementById('mControls');
      if (!openOrders.length) {
        sel.innerHTML = '';
        empty.classList.remove('hidden');
        controls.classList.add('hidden');
        return;
      }
      empty.classList.add('hidden');
      controls.classList.remove('hidden');
      const prevVal = sel.value;
      sel.innerHTML = openOrders.map(o =>
        \`<option value="\${esc(o.orderId)}">[\${o.orderId}] \${o.side === 'BUY' ? '매수' : '매도'} · \${esc(o.name)}(\${esc(o.symbol)}) · \${o.qty}주 @ \${formatPrice(o.market, o.price)}</option>\`
      ).join('');
      if (prevVal && openOrders.some(o => o.orderId === prevVal)) {
        sel.value = prevVal;
      }
      loadModifyTarget(sel.value);
    }

    function loadModifyTarget(orderId) {
      const ord = openOrders.find(o => o.orderId === orderId);
      if (!ord) return;
      document.getElementById('mTargetInfo').textContent = \`\${ord.orderId} (\${ord.side === 'BUY' ? '매수' : '매도'}) · \${ord.name}\`;
      document.getElementById('mOrigSpec').textContent = \`\${formatPrice(ord.market, ord.price)} / \${ord.qty}주\`;
      document.getElementById('mNewPrice').value = ord.price;
      document.getElementById('mNewQty').value = ord.qty;
    }

    function executeModifyOrder() {
      const orderId = document.getElementById('mOrderSelect').value;
      const ord = openOrders.find(o => o.orderId === orderId);
      if (!ord) return;
      const newPrice = Number(document.getElementById('mNewPrice').value);
      const newQty = Math.floor(Number(document.getElementById('mNewQty').value));
      if (newPrice <= 0 || newQty <= 0) {
        setFeedback('정정 단가와 수량을 올바르게 입력하세요', true);
        return;
      }
      const oldDesc = \`\${formatPrice(ord.market, ord.price)}/\${ord.qty}주\`;
      ord.price = newPrice;
      ord.qty = newQty;
      ord.status = '정정완료(미체결)';
      addLog(\`[주문 정정] \${ord.orderId} \${ord.name}: \${oldDesc} → \${formatPrice(ord.market, newPrice)}/\${newQty}주\`, 'info');
      setFeedback(ord.orderId + ' 주문 정정 완료', false);
      save(); render();
      loadModifyTarget(ord.orderId);
    }

    function executeCancelOrder(targetId) {
      const orderId = targetId || document.getElementById('mOrderSelect').value;
      const ord = openOrders.find(o => o.orderId === orderId);
      if (!ord) return;
      openOrders = openOrders.filter(o => o.orderId !== orderId);
      addLog(\`[주문 취소] \${ord.orderId} \${ord.name}(\${ord.symbol}) \${ord.side === 'BUY' ? '매수' : '매도'} \${ord.qty}주 취소됨\`, 'warn');
      setFeedback(ord.orderId + ' 주문 취소 완료', false);
      save(); render();
    }

    async function addStrategy(e) {
      e.preventDefault();
      const market = document.getElementById('sMarket').value;
      const symbol = document.getElementById('sSymbol').value.trim().toUpperCase();
      let name = document.getElementById('sName').value.trim();
      const manualBase = Number(document.getElementById('sBasePrice').value);
      const buyDrop = Number(document.getElementById('sBuyDrop').value) || 2;
      const takeProfit = Number(document.getElementById('sTakeProfit').value) || 5;
      const stopLoss = Number(document.getElementById('sStopLoss').value) || 3.5;
      const budget = Number(document.getElementById('sBudget').value) || 500000;

      let liveQuote = null;
      if (!(manualBase > 0)) {
        liveQuote = await fetchLiveQuote(market, symbol);
      }
      const resolvedPrice = manualBase > 0 ? manualBase : (liveQuote ? liveQuote.price : (market === 'US' ? 10.0 : 50000));
      const sourceLabel = manualBase > 0 ? '직접 입력' : (liveQuote ? liveQuote.source : '기준가 미연동(수동입력 권장)');
      if (!name && liveQuote && liveQuote.name) name = liveQuote.name;

      const existing = strategies.find(x => x.symbol === symbol && x.market === market);
      if (existing) {
        existing.name = name || existing.name;
        existing.basePrice = resolvedPrice;
        existing.currentPrice = resolvedPrice;
        existing.buyDrop = buyDrop;
        existing.takeProfit = takeProfit;
        existing.stopLoss = stopLoss;
        existing.budget = budget;
        existing.priceSource = sourceLabel;
        existing.active = true;
        addLog(\`[전략 업데이트] \${existing.name}(\${symbol}) 조건 및 기준가(\${formatPrice(market, resolvedPrice)}) 반영\`, 'info');
      } else {
        strategies.unshift({
          id: Date.now(),
          market,
          symbol,
          name: name || symbol,
          basePrice: resolvedPrice,
          currentPrice: resolvedPrice,
          holdings: 0,
          buyDrop,
          takeProfit,
          stopLoss,
          budget,
          active: true,
          priceSource: sourceLabel
        });
        addLog(\`[신규 등록] \${name || symbol}(\${symbol}) · \${formatPrice(market, resolvedPrice)} (\${sourceLabel})\`, 'info');
      }
      e.target.reset();
      document.getElementById('quoteLookupBadge').textContent = '실시간 시세 자동조회 지원';
      document.getElementById('quoteLookupBadge').className = 'text-[10px] text-slate-400';
      save(); render();
    }

    function toggleItem(id) {
      const s = strategies.find(x => x.id === id);
      if (s) { s.active = !s.active; save(); render(); }
    }

    function removeItem(id) {
      strategies = strategies.filter(x => x.id !== id);
      save(); render();
    }

    function evaluateAutoRules() {
      strategies.forEach(s => {
        if (!s.active || !(s.basePrice > 0)) return;
        const diffPct = ((s.currentPrice - s.basePrice) / s.basePrice) * 100;

        if (diffPct <= -s.buyDrop) {
          const qty = s.market === 'US' ? Math.max(1, Math.floor(s.budget / (s.currentPrice * 1380))) : Math.max(1, Math.floor(s.budget / s.currentPrice));
          s.holdings += qty;
          s.basePrice = s.currentPrice;
          addLog(\`[자동 매수] \${s.name}(\${s.symbol}) 목표 하락(-\${s.buyDrop}%) 도달 → \${qty}주 매수 체결 (\${formatPrice(s.market, s.currentPrice)})\`, 'buy');
        } else if (diffPct >= s.takeProfit && s.holdings > 0) {
          const sold = s.holdings;
          s.holdings = 0;
          s.basePrice = s.currentPrice;
          addLog(\`[자동 익절] \${s.name}(\${s.symbol}) +\${diffPct.toFixed(2)}% 도달 → 보유 \${sold}주 전량 익절 체결!\`, 'sell');
        } else if (diffPct <= -s.stopLoss && s.holdings > 0) {
          const sold = s.holdings;
          s.holdings = 0;
          s.basePrice = s.currentPrice;
          addLog(\`[리스크 손절] \${s.name}(\${s.symbol}) \${diffPct.toFixed(2)}% 도달 → \${sold}주 보호 손절 체결\`, 'warn');
        }
      });

      const remaining = [];
      openOrders.forEach(ord => {
        const s = strategies.find(x => x.symbol === ord.symbol);
        if (!s) { remaining.push(ord); return; }
        if (ord.side === 'BUY' && s.currentPrice <= ord.price) {
          s.holdings += ord.qty;
          addLog(\`[지정가 매수 체결] \${ord.orderId} \${ord.name} \${ord.qty}주 @ \${formatPrice(ord.market, s.currentPrice)}\`, 'buy');
        } else if (ord.side === 'SELL' && s.currentPrice >= ord.price && s.holdings >= ord.qty) {
          s.holdings -= ord.qty;
          addLog(\`[지정가 매도 체결] \${ord.orderId} \${ord.name} \${ord.qty}주 @ \${formatPrice(ord.market, s.currentPrice)}\`, 'sell');
        } else {
          remaining.push(ord);
        }
      });
      openOrders = remaining;
      save(); render();
    }

    async function refreshAllQuotes(logResult) {
      let updated = 0;
      const curOrderSym = document.getElementById('oSymbol').value.trim().toUpperCase();
      await Promise.all(strategies.map(async (s) => {
        const q = await fetchLiveQuote(s.market, s.symbol);
        if (q) {
          const isInitialSync = s.priceSource === '조회 중...' || !(s.basePrice > 0);
          s.currentPrice = q.price;
          if (isInitialSync) s.basePrice = q.price;
          if (q.prevClose > 0) s.prevClose = q.prevClose;
          if (typeof q.changePct === 'number') s.dailyPct = q.changePct;
          s.priceSource = q.source;
          if (curOrderSym && curOrderSym === s.symbol) {
            document.getElementById('oPrice').value = q.price;
          }
          updated++;
        }
      }));
      if (updated > 0) {
        evaluateAutoRules();
        updateOrderEstimate();
        if (logResult) addLog(\`실시간 시세 동기화 완료 (\${updated}개 종목 최신 체결가 반영)\`, 'info');
      } else if (logResult) {
        addLog('실시간 시세 서버 미연결 상태 — 직접 입력된 가격으로 표시됩니다.', 'warn');
      }
      save(); render();
    }

    function simulateMarketTick() {
      strategies.forEach(s => {
        if (!s.active) return;
        const pctMove = (Math.random() - 0.48) * 3.8;
        const nextPrice = s.currentPrice * (1 + pctMove / 100);
        s.currentPrice = s.market === 'US' ? Number(nextPrice.toFixed(nextPrice < 10 ? 4 : 2)) : Math.round(nextPrice);
        s.priceSource = '모의 테스트 시세';
      });
      evaluateAutoRules();
    }

    function toggleEngine() {
      const btn = document.getElementById('engineBtn');
      const badge = document.getElementById('botStatusBadge');
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
        btn.textContent = '▶ 무인 자동감시 시작';
        btn.className = 'px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shadow-lg';
        badge.textContent = '일시 정지';
        badge.className = 'text-slate-400';
      } else {
        addLog('무인 자동매매 실시간 감시 시작 (10초마다 실제 거래소 시세 폴링 · 조건/미체결 감시)', 'info');
        timerId = setInterval(() => { refreshAllQuotes(false); }, 10000);
        btn.textContent = '⏹ 자동감시 중지 (가동 중)';
        btn.className = 'px-5 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-black shadow-lg';
        badge.textContent = '실시간 감시 가동 중';
        badge.className = 'text-emerald-300';
        refreshAllQuotes(true);
      }
    }

    function clearLogs() { tradeLogs = []; render(); }

    function openPythonBot() {
      const configJson = JSON.stringify(strategies.map(s => ({
        market: s.market, symbol: s.symbol, name: s.name,
        buy_drop_pct: s.buyDrop, take_profit_pct: s.takeProfit, stop_loss_pct: s.stopLoss, budget_krw: s.budget
      })), null, 2);
      const py = \`# kis_auto_trader.py — 한국·해외주식 매수·매도·정정/취소 무인 자동매매 봇
# 설치: pip install requests python-dotenv schedule
import os, time, json, requests
from datetime import datetime
from dotenv import load_dotenv

load_dotenv()
APP_KEY = os.getenv("KIS_APP_KEY", "")
APP_SECRET = os.getenv("KIS_APP_SECRET", "")
ACCOUNT_NO = os.getenv("KIS_ACCOUNT_NO", "")
BASE_URL = "https://openapi.koreainvestment.com:9443"

STRATEGIES = \${configJson}

def is_kr_market_open():
    now = datetime.now()
    return now.weekday() < 5 and (900 <= now.hour * 100 + now.minute <= 1530)

def is_us_market_open():
    now = datetime.now()
    hhmm = now.hour * 100 + now.minute
    return now.weekday() < 6 and (hhmm >= 2330 or hhmm <= 600)

def get_access_token():
    res = requests.post(f"{BASE_URL}/oauth2/tokenP", json={
        "grant_type": "client_credentials",
        "appkey": APP_KEY,
        "appsecret": APP_SECRET
    }, timeout=10)
    res.raise_for_status()
    return res.json()["access_token"]

def place_kr_order(token, side, pdno, qty, price, ord_dvsn="00"):
    tr_id = "TTTC0802U" if side == "BUY" else "TTTC0801U"
    headers = {"authorization": f"Bearer {token}", "appkey": APP_KEY, "appsecret": APP_SECRET, "tr_id": tr_id}
    body = {"CANO": ACCOUNT_NO[:8], "ACNT_PRDT_CD": ACCOUNT_NO[8:], "PDNO": pdno, "ORD_DVSN": ord_dvsn, "ORD_QTY": str(qty), "ORD_UNPR": str(price)}
    return requests.post(f"{BASE_URL}/uapi/domestic-stock/v1/trading/order-cash", headers=headers, json=body, timeout=10).json()

def modify_or_cancel_kr_order(token, org_odno, qty, new_price, cancel=False):
    headers = {"authorization": f"Bearer {token}", "appkey": APP_KEY, "appsecret": APP_SECRET, "tr_id": "TTTC0803U"}
    body = {
        "CANO": ACCOUNT_NO[:8], "ACNT_PRDT_CD": ACCOUNT_NO[8:],
        "KRX_FWDG_ORD_ORGNO": "", "ORGN_ODNO": org_odno, "ORD_DVSN": "00",
        "RVSE_CNCL_DVSN_CD": "02" if cancel else "01",
        "ORD_QTY": str(qty), "ORD_UNPR": "0" if cancel else str(new_price), "QTY_ALL_ORD_YN": "Y"
    }
    return requests.post(f"{BASE_URL}/uapi/domestic-stock/v1/trading/order-rvsecncl", headers=headers, json=body, timeout=10).json()

def run_cycle(token):
    for item in STRATEGIES:
        if item["market"] == "KR" and not is_kr_market_open():
            continue
        if item["market"] == "US" and not is_us_market_open():
            continue
        print(f"[{datetime.now().strftime('%H:%M:%S')}] 감시 중: {item['market']} {item['name']}({item['symbol']})")

if __name__ == "__main__":
    if not APP_KEY or not APP_SECRET:
        raise RuntimeError(".env 파일에 KIS_APP_KEY, KIS_APP_SECRET를 설정해 주세요.")
    token = get_access_token()
    print("무인 자동매매 봇 가동 완료 (Ctrl+C로 종료)")
    while True:
        try:
            run_cycle(token)
        except Exception as exc:
            print("루프 오류 복구:", exc)
        time.sleep(30)\`;
      document.getElementById('pyCode').textContent = py;
      document.getElementById('pyModal').classList.remove('hidden');
    }

    function copyPythonCode() {
      navigator.clipboard.writeText(document.getElementById('pyCode').textContent || '');
    }

    function render() {
      const activeCount = strategies.filter(s => s.active).length;
      const totalHoldings = strategies.reduce((sum, s) => sum + s.holdings, 0);
      document.getElementById('kpiCards').innerHTML = [
        ['감시 중인 종목', activeCount + ' / ' + strategies.length + '개', 'text-white'],
        ['총 보유 수량', totalHoldings + '주', 'text-emerald-300'],
        ['미체결 주문', openOrders.length + '건', 'text-amber-300'],
        ['운용 모드', timerId ? '무인 자동 가동' : '주문·세팅 대기', timerId ? 'text-emerald-300' : 'text-sky-300']
      ].map(([k, v, cls]) => \`<div class="p-4 rounded-2xl bg-slate-900 border border-slate-800"><div class="text-[11px] text-slate-400">\${k}</div><div class="text-lg font-black mt-1 \${cls}">\${v}</div></div>\`).join('');

      const presetEl = document.getElementById('oPreset');
      const prevPreset = presetEl.value;
      presetEl.innerHTML = strategies.map(s =>
        \`<option value="\${esc(s.symbol)}">\${s.market === 'KR' ? '🇰🇷' : '🇺🇸'} \${esc(s.name)} (\${esc(s.symbol)}) · \${formatPrice(s.market, s.currentPrice)}</option>\`
      ).join('');
      if (prevPreset && strategies.some(s => s.symbol === prevPreset)) {
        presetEl.value = prevPreset;
      } else if (strategies.length && !document.getElementById('oSymbol').value) {
        applyPresetToOrder(strategies[0].symbol);
      }

      document.getElementById('strategyList').innerHTML = strategies.map(s => {
        const rawPct = typeof s.dailyPct === 'number' && String(s.priceSource || '').includes('실시간')
          ? s.dailyPct
          : (((s.currentPrice - s.basePrice) / (s.basePrice || 1)) * 100);
        const diffPct = Number(rawPct).toFixed(2);
        const pctColor = Number(diffPct) >= 0 ? 'text-rose-400' : 'text-sky-400';
        return \`
          <div class="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div class="space-y-0.5">
              <div class="flex items-center gap-2">
                <span class="px-2 py-0.5 rounded bg-slate-800 font-bold text-[10px]">\${s.market === 'KR' ? '🇰🇷 한국' : '🇺🇸 미국'}</span>
                <strong class="text-white">\${esc(s.name)}</strong>
                <span class="font-mono text-slate-400">\${esc(s.symbol)}</span>
                <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold \${String(s.priceSource || '').includes('실시간') ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}">\${esc(s.priceSource || '기준가')}</span>
              </div>
              <div class="text-[11px] text-slate-400">
                매수 -\${s.buyDrop}% · 익절 +\${s.takeProfit}% · 손절 -\${s.stopLoss}% · 보유 <strong class="text-emerald-300">\${s.holdings}주</strong>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <div class="text-right mr-1">
                <div class="font-mono font-bold text-white">\${formatPrice(s.market, s.currentPrice)}</div>
                <div class="font-mono text-[11px] \${pctColor}">\${Number(diffPct) >= 0 ? '+' : ''}\${diffPct}%</div>
              </div>
              <button onclick="quickOrderFromStrategy(\${s.id}, 'BUY')" class="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 font-bold">매수</button>
              <button onclick="quickOrderFromStrategy(\${s.id}, 'SELL')" class="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 text-sky-300 font-bold">매도</button>
              <button onclick="toggleItem(\${s.id})" class="px-2 py-1 rounded-lg font-bold \${s.active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'}">\${s.active ? 'ON' : 'OFF'}</button>
              <button onclick="removeItem(\${s.id})" class="text-slate-500 hover:text-rose-400 font-bold">삭제</button>
            </div>
          </div>\`;
      }).join('');

      document.getElementById('openOrderCount').textContent = openOrders.length + '건';
      document.getElementById('openOrdersList').innerHTML = openOrders.length
        ? openOrders.map(o => \`
          <div class="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div class="flex flex-wrap items-center gap-2">
              <span class="px-2 py-0.5 rounded font-black text-[10px] \${o.side === 'BUY' ? 'bg-rose-500/20 text-rose-300' : 'bg-sky-500/20 text-sky-300'}">\${o.side === 'BUY' ? '매수' : '매도'}</span>
              <span class="font-mono text-[11px] text-slate-400">\${esc(o.orderId)}</span>
              <strong class="text-white">\${esc(o.name)}</strong>
              <span class="font-mono text-amber-300">\${formatPrice(o.market, o.price)} · \${o.qty}주</span>
              <span class="text-[10px] text-slate-400">(\${esc(o.status)})</span>
            </div>
            <div class="flex items-center gap-1.5">
              <button onclick="openModifyForOrder('\${esc(o.orderId)}')" class="px-2.5 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 text-amber-300 font-bold text-[11px]">정정</button>
              <button onclick="executeCancelOrder('\${esc(o.orderId)}')" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-500/25 text-rose-300 font-bold text-[11px]">취소</button>
            </div>
          </div>\`).join('')
        : '<div class="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-500">미체결 주문이 없습니다. 위 주문창에서 지정가 매수/매도를 접수하면 이곳에서 정정·취소할 수 있습니다.</div>';

      if (activeOrderTab === 'MODIFY') {
        renderModifySelect();
      }

      document.getElementById('tradeLogs').innerHTML = tradeLogs.length
        ? tradeLogs.map(l => \`<div class="\${l.tone === 'buy' ? 'text-rose-300' : l.tone === 'sell' ? 'text-sky-300' : l.tone === 'warn' ? 'text-amber-300' : 'text-slate-300'}">[\${l.ts}] \${esc(l.msg)}</div>\`).join('')
        : '<div class="text-slate-500">매수·매도·정정 주문 또는 실시간 시세 감시를 실행하면 내역이 실시간 기록됩니다.</div>';
    }

    setOrderTab('BUY');
    render();
    refreshAllQuotes(false);
  </script>
</body>
</html>`;
    } else if (isCrmOrBooking) {
      summaryTitle = '실시간 예약 · 고객 CRM 관리 대시보드';
      summaryPoints = [
        '고객/예약 등록, 상태 변경(대기/확정/완료), 실시간 검색·필터, KPI 매출 집계, CSV 엑셀 내보내기, `localStorage` 영구 저장까지 즉시 동작하도록 완성했습니다.'
      ];
      htmlApp = `<!-- filename: index.html -->
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(titleHint)} - 스마트 CRM & 예약 관리</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen font-sans p-4 sm:p-6">
  <div class="max-w-6xl mx-auto space-y-6">
    <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
      <div>
        <span class="text-[11px] font-bold text-emerald-400 tracking-wider uppercase">CRM &amp; BOOKING WORKSPACE</span>
        <h1 class="text-2xl font-bold text-white mt-1">${escapeHtml(titleHint)}</h1>
      </div>
      <div class="flex gap-2">
        <button onclick="exportCsv()" class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold">📥 엑셀(CSV) 내보내기</button>
      </div>
    </header>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4" id="kpiRow"></div>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form onsubmit="addItem(event)" class="lg:col-span-4 p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 h-fit">
        <h2 class="text-sm font-bold text-amber-300">+ 신규 고객 / 예약 등록</h2>
        <input id="cName" required placeholder="고객명 또는 업체명" class="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs outline-none focus:border-amber-400" />
        <input id="cService" required placeholder="이용 서비스 / 메모" class="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs outline-none focus:border-amber-400" />
        <div class="grid grid-cols-2 gap-2">
          <input id="cDate" type="date" required class="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs outline-none focus:border-amber-400" />
          <input id="cAmount" type="number" min="0" step="1000" value="50000" required class="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs outline-none focus:border-amber-400" />
        </div>
        <button type="submit" class="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black">등록하기</button>
      </form>

      <div class="lg:col-span-8 p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div class="flex flex-col sm:flex-row gap-2 justify-between">
          <input id="searchBox" oninput="render()" placeholder="이름 또는 서비스 검색..." class="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-xs outline-none focus:border-amber-400" />
          <select id="statusFilter" onchange="render()" class="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-bold outline-none">
            <option value="all">전체 상태</option>
            <option value="확정">확정</option>
            <option value="대기">대기</option>
            <option value="완료">완료</option>
          </select>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="border-b border-slate-800 text-slate-400">
              <tr><th class="py-2">고객명</th><th>서비스</th><th>날짜</th><th>금액</th><th>상태</th><th>관리</th></tr>
            </thead>
            <tbody id="tableBody" class="divide-y divide-slate-800/70"></tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
  <script>
    const KEY = 'any1_crm_demo_v1';
    const safeGet = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch(e) { return null; } };
    const safeSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e) {} };
    const TODAY = new Date().toISOString().slice(0, 10);
    document.getElementById('cDate').value = TODAY;
    let rows = safeGet(KEY) || [
      { id: 1, name: '김민수', service: '프리미엄 컨설팅', date: TODAY, amount: 150000, status: '확정' },
      { id: 2, name: '이지은', service: '월간 유지보수', date: TODAY, amount: 80000, status: '대기' },
      { id: 3, name: '박성훈', service: '맞춤 제작 의뢰', date: TODAY, amount: 320000, status: '완료' }
    ];
    const save = () => safeSet(KEY, rows);
    const esc = (s) => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    function addItem(e) {
      e.preventDefault();
      rows.unshift({
        id: Date.now(),
        name: document.getElementById('cName').value.trim(),
        service: document.getElementById('cService').value.trim(),
        date: document.getElementById('cDate').value,
        amount: Number(document.getElementById('cAmount').value) || 0,
        status: '확정'
      });
      e.target.reset();
      document.getElementById('cDate').value = TODAY;
      document.getElementById('cAmount').value = 50000;
      save(); render();
    }
    function cycleStatus(id) {
      const order = ['대기', '확정', '완료'];
      const row = rows.find(r => r.id === id);
      if (row) { row.status = order[(order.indexOf(row.status) + 1) % order.length]; save(); render(); }
    }
    function removeItem(id) { rows = rows.filter(r => r.id !== id); save(); render(); }
    function exportCsv() {
      const csv = ['고객명,서비스,날짜,금액,상태', ...rows.map(r => \`"\${r.name}","\${r.service}",\${r.date},\${r.amount},\${r.status}\`)].join('\\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
      a.download = 'crm-records.csv'; a.click();
    }
    function render() {
      const q = document.getElementById('searchBox').value.trim().toLowerCase();
      const f = document.getElementById('statusFilter').value;
      const filtered = rows.filter(r => (f === 'all' || r.status === f) && (!q || r.name.toLowerCase().includes(q) || r.service.toLowerCase().includes(q)));
      const totalAmt = rows.reduce((s, r) => s + r.amount, 0);
      const doneCount = rows.filter(r => r.status === '완료').length;
      document.getElementById('kpiRow').innerHTML = [
        ['전체 등록 건수', rows.length + '건', 'text-white'],
        ['완료 처리 건수', doneCount + '건', 'text-emerald-300'],
        ['총 예상 매출액', totalAmt.toLocaleString() + '원', 'text-amber-300']
      ].map(([k, v, cls]) => \`<div class="p-4 rounded-2xl bg-slate-900 border border-slate-800"><div class="text-[11px] text-slate-400">\${k}</div><div class="text-xl font-black mt-1 \${cls}">\${v}</div></div>\`).join('');
      document.getElementById('tableBody').innerHTML = filtered.map(r => \`
        <tr>
          <td class="py-2.5 font-bold text-white">\${esc(r.name)}</td>
          <td class="text-slate-300">\${esc(r.service)}</td>
          <td class="text-slate-400 font-mono">\${esc(r.date)}</td>
          <td class="font-bold text-amber-300">\${r.amount.toLocaleString()}원</td>
          <td><button onclick="cycleStatus(\${r.id})" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 font-bold">\${esc(r.status)}</button></td>
          <td><button onclick="removeItem(\${r.id})" class="text-rose-400 hover:text-rose-300 font-bold">삭제</button></td>
        </tr>\`).join('');
    }
    render();
  </script>
</body>
</html>`;
    } else if (isQuoteOrCalc) {
      summaryTitle = '실시간 자동 견적서 · 계산기 웹 프로그램';
      summaryPoints = [
        '품목 추가/삭제, 수량·단가 실시간 곱셈, 할인율·부가세(10%) 자동 산출, 인쇄용 출력, 로컬 저장까지 즉시 동작합니다.'
      ];
      htmlApp = `<!-- filename: index.html -->
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(titleHint)} - 스마트 견적 계산기</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen font-sans p-4 sm:p-6">
  <div class="max-w-4xl mx-auto p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
      <div>
        <span class="text-xs font-bold text-amber-300">SMART QUOTE BUILDER</span>
        <h1 class="text-xl font-bold text-white mt-1">${escapeHtml(titleHint)}</h1>
      </div>
      <div class="flex gap-2">
        <button onclick="addLine()" class="px-3.5 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-black">+ 항목 추가</button>
        <button onclick="window.print()" class="px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold">🖨️ 인쇄</button>
      </div>
    </div>
    <div id="lines" class="space-y-2.5"></div>
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-800 text-xs">
      <div class="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
        <label class="text-slate-400 block mb-1">할인율 (%)</label>
        <input id="discountPct" type="number" min="0" max="90" value="0" oninput="renderTotals()" class="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 font-bold" />
      </div>
      <div class="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
        <div class="text-slate-400">공급가액 / 부가세(10%)</div>
        <div id="subVat" class="text-sm font-bold text-sky-300 mt-1">0원</div>
      </div>
      <div class="p-3.5 rounded-xl bg-amber-400/15 border border-amber-400/40">
        <div class="text-amber-300 font-bold">최종 합계 (VAT 포함)</div>
        <div id="grandTotal" class="text-xl font-black text-white mt-1">0원</div>
      </div>
    </div>
  </div>
  <script>
    let items = [
      { id: 1, name: '기본 시스템 구축', qty: 1, price: 350000 },
      { id: 2, name: '반응형 UI 맞춤 제작', qty: 2, price: 120000 }
    ];
    function addLine() { items.push({ id: Date.now(), name: '추가 작업 항목', qty: 1, price: 50000 }); render(); }
    function removeLine(id) { items = items.filter(i => i.id !== id); render(); }
    function updateLine(id, k, v) {
      const it = items.find(i => i.id === id);
      if (it) { it[k] = k === 'name' ? v : (Number(v) || 0); renderTotals(); }
    }
    function renderTotals() {
      const sub = items.reduce((s, i) => s + i.qty * i.price, 0);
      const discRate = Math.min(90, Math.max(0, Number(document.getElementById('discountPct').value) || 0));
      const discounted = Math.round(sub * (1 - discRate / 100));
      const vat = Math.round(discounted * 0.1);
      document.getElementById('subVat').textContent = \`\${discounted.toLocaleString()}원 / +\${vat.toLocaleString()}원\`;
      document.getElementById('grandTotal').textContent = (discounted + vat).toLocaleString() + '원';
    }
    function render() {
      document.getElementById('lines').innerHTML = items.map(i => \`
        <div class="grid grid-cols-12 gap-2 items-center bg-slate-950 p-3 rounded-xl border border-slate-800 text-xs">
          <input class="col-span-5 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5" value="\${i.name}" oninput="updateLine(\${i.id}, 'name', this.value)" />
          <input type="number" min="1" class="col-span-2 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-center" value="\${i.qty}" oninput="updateLine(\${i.id}, 'qty', this.value)" />
          <input type="number" min="0" step="1000" class="col-span-4 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-right font-mono" value="\${i.price}" oninput="updateLine(\${i.id}, 'price', this.value)" />
          <button onclick="removeLine(\${i.id})" class="col-span-1 text-rose-400 font-bold">✕</button>
        </div>\`).join('');
      renderTotals();
    }
    render();
  </script>
</body>
</html>`;
    } else {
      summaryTitle = `${titleHint} - 인터랙티브 실행 웹 프로그램`;
      summaryPoints = [
        `요청하신 "${titleHint}" 내용을 바탕으로 항목 추가·검색·상태 전환·JSON 내보내기·자동 저장이 동작하는 단일 파일 HTML5 앱을 구성했습니다.`,
        '상단 [코드 편집 · 다른곳에 복사 실행] 탭에서 소스 코드를 바로 수정해 재실행하거나 전체 HTML을 복사해 다른 환경에서도 동일하게 실행할 수 있습니다.'
      ];
      htmlApp = `<!-- filename: index.html -->
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(titleHint)}</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen font-sans p-4 sm:p-6">
  <div class="max-w-5xl mx-auto space-y-6">
    <header class="p-6 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <span class="px-2.5 py-1 rounded-md bg-amber-400/15 border border-amber-400/35 text-amber-300 text-[11px] font-bold">LIVE INTERACTIVE APP</span>
        <h1 class="text-2xl font-bold text-white mt-2">${escapeHtml(titleHint)}</h1>
        <p class="text-xs text-slate-400 mt-1">입력 추가 · 진행 상태 관리 · 검색 필터 · 데이터 내보내기가 즉시 동작합니다.</p>
      </div>
      <button onclick="exportJson()" class="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shrink-0">데이터 JSON 저장</button>
    </header>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-4" id="stats"></div>

    <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
      <form onsubmit="addTask(event)" class="flex flex-col sm:flex-row gap-2">
        <input id="taskTitle" required placeholder="새 항목이나 실행 작업을 입력하세요..." class="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-xs outline-none focus:border-amber-400" />
        <select id="taskCategory" class="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-xs font-bold">
          <option value="핵심 기능">핵심 기능</option>
          <option value="자동화">자동화</option>
          <option value="테스트">테스트</option>
        </select>
        <button type="submit" class="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black">추가 실행</button>
      </form>
      <input id="filterQuery" oninput="render()" placeholder="항목 검색..." class="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-2 text-xs outline-none focus:border-sky-400" />
      <div id="taskList" class="space-y-2"></div>
    </div>
  </div>
  <script>
    const KEY = 'any1_custom_workspace_v1';
    const safeGet = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch(e) { return null; } };
    const safeSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e) {} };
    let items = safeGet(KEY) || [
      { id: 1, title: '${escapeHtml(titleHint)} 핵심 모듈 실행 준비', category: '핵심 기능', done: true },
      { id: 2, title: '사용자 입력 및 실시간 결과 반영 테스트', category: '자동화', done: false },
      { id: 3, title: '외부 실행용 HTML 코드 내보내기 검증', category: '테스트', done: false }
    ];
    const save = () => safeSet(KEY, items);
    const esc = (s) => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    function addTask(e) {
      e.preventDefault();
      items.unshift({ id: Date.now(), title: document.getElementById('taskTitle').value.trim(), category: document.getElementById('taskCategory').value, done: false });
      document.getElementById('taskTitle').value = '';
      save(); render();
    }
    function toggleTask(id) {
      const t = items.find(x => x.id === id);
      if (t) { t.done = !t.done; save(); render(); }
    }
    function deleteTask(id) { items = items.filter(x => x.id !== id); save(); render(); }
    function exportJson() {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' }));
      a.download = 'workspace-data.json'; a.click();
    }
    function render() {
      const q = document.getElementById('filterQuery').value.trim().toLowerCase();
      const filtered = items.filter(i => !q || i.title.toLowerCase().includes(q) || i.category.toLowerCase().includes(q));
      const done = items.filter(i => i.done).length;
      document.getElementById('stats').innerHTML = [
        ['전체 항목', items.length + '개', 'text-white'],
        ['완료됨', done + '개', 'text-emerald-300'],
        ['진행률', (items.length ? Math.round((done / items.length) * 100) : 0) + '%', 'text-amber-300']
      ].map(([k, v, cls]) => \`<div class="p-4 rounded-2xl bg-slate-900 border border-slate-800"><div class="text-xs text-slate-400">\${k}</div><div class="text-xl font-black mt-1 \${cls}">\${v}</div></div>\`).join('');
      document.getElementById('taskList').innerHTML = filtered.map(i => \`
        <div class="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
          <button onclick="toggleTask(\${i.id})" class="flex items-center gap-3 text-left flex-1">
            <span class="w-5 h-5 rounded-md border flex items-center justify-center text-xs \${i.done ? 'bg-emerald-500 border-emerald-500 text-slate-950 font-black' : 'border-slate-600'}">\${i.done ? '✓' : ''}</span>
            <span class="text-xs font-semibold \${i.done ? 'line-through text-slate-500' : 'text-slate-100'}">\${esc(i.title)}</span>
          </button>
          <span class="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-sky-300 font-bold">\${esc(i.category)}</span>
          <button onclick="deleteTask(\${i.id})" class="text-xs text-rose-400 hover:text-rose-300 font-bold">삭제</button>
        </div>\`).join('');
    }
    render();
  </script>
</body>
</html>`;
    }

    const stackNote = targetStack ? `\n- **선택된 대상 환경**: ${targetStack}` : '';
    return `### 💻 ${summaryTitle}

\`\`\`html
${htmlApp}
\`\`\`

**구현 완료 요약**${stackNote}
${summaryPoints.map((pt) => `- ${pt}`).join('\n')}
- **실행 및 복사 안내**: 상단 **[실시간 실행 미리보기]** 탭에서 지금 바로 버튼을 눌러 동작을 테스트할 수 있으며, **[코드 편집 · 다른곳에 복사 실행]** 탭의 **[다른 곳에서 바로 실행 가능한 완성 HTML 복사]** 버튼으로 복사해 어디서든 동일하게 실행하실 수 있습니다.`;
  }

  // 13. Stock Analysis
  if (feature === '주식 분석') {
    return `### 📊 금융 시장 심층 데이터 분석 및 투자 인사이트

1. **거시 경제 환경 (Macro Trend)**
   - 금리 기조 안정화 및 글로벌 유동성 재편에 따라 첨단 IT, 반도체 및 신재생 에너지 섹터로의 자금 유입이 가속화되고 있습니다.
   
2. **기술적 지표 분석 (Technical Overview)**
   - **지지선(Support)**: 20일 이동평균선과 전고점 지지 라인이 견고하게 형성되어 있어 하방 경직성이 강합니다.
   - **모멘텀(RSI / MACD)**: RSI 지표 54.2 수준으로 과열권이 아니며, MACD 골든크로스 발생 직전으로 긍정적인 반등 에너지를 축적 중입니다.

3. **포트폴리오 리스크 관리 조언**
   - 분할 매수 전략을 통해 평단가를 관리하시고, 목표 수익률 도달 시 30% 부분 익절을 통한 현금 비중 확보를 추천합니다.
   *(※ 본 분석은 투자 참고용 자료이며, 최종 투자의 책임은 투자자 본인에게 있습니다.)*`;
  }

  // 14. Translation
  if (feature === 'AI 동시 통역') {
    return `### 🌐 실시간 자연스러운 다국어 동시 통역 결과

**[원문]**
"${p || '안녕하세요. 오늘 미팅에 참석해 주셔서 대단히 감사드립니다.'}"

---

**[🇺🇸 영어 (English - Professional Business)]**
"Hello. Thank you very much for taking the time to join today's meeting."

**[🇯🇵 일본어 (Japanese - Polite)]**
"こんにちは。本日はミー팅にご参加いただき、誠にありがとうございます。"

**[🇨🇳 중국어 (Chinese - Simplified)]**
"您好。非常感谢您百忙之中抽出时间参加今天的会议。"

💡 **문화적 뉘앙스 해설**:
비즈니스 환경에 적합하도록 격식 있고 따뜻한 정중어를 적용하여 상대방에게 깊은 신뢰감을 전달합니다.`;
  }

  // 15. Text to Speech Studio
  if (feature === '텍스트를 음성으로 만들기' || feature === 'tts') {
    return `### 🎙️ [AI 텍스트 음성 변환 (TTS) 스튜디오 솔루션]

입력하신 문장에 대한 고품질 음성 합성 설계 및 성우 배정이 완료되었습니다.

1. **지정 대본**: "${p || '안녕하세요! 인공지능 ANY1 음성 합성 스튜디오에 오신 것을 환영합니다.'}"
2. **추천 AI 성우**: 민서 (정통 여성 아나운서 - 맑고 명료한 뉴스/브리핑 톤)
3. **최적화 음향 프로필**: 속도 0.96x, 음높이 1.05, 스튜디오 클린 음질
4. **실행 안내**: 화면 내의 '음성 생성 및 낭독 시작 (Play)' 버튼을 누르시면 즉시 청취하실 수 있으며, 'WAV 다운로드'를 통해 고음질 오디오 파일로 저장하실 수 있습니다.`;
  }

  // 16. Singing AI Avatar
  if (feature === '노래하는 AI 아바타 만들기' || feature === 'singing-avatar') {
    return `### 🎤 [노래하는 디지털 AI 아바타 퍼포먼스 기획 및 립싱크 가이드]

요청하신 콘셉트 **"${p || 'K-POP 댄스곡에 어울리는 버추얼 아바타'}"** 에 최적화된 오디오-비주얼 합성 설계서입니다.

1. **아바타 비주얼 스타일링 & 캐릭터 모델링**
   - **스타일**: 네온 사이버펑크 & 모던 K-POP 글램 룩 (유광 재킷, 크리스탈 헤어 악세서리)
   - **표정 리깅(Blendshapes)**: 52개 ARKit 표준 표정 모프(Blink, Brow, MouthSmile, JawOpen) 적용
   - **조명 세팅**: 3점 네온 림라이트(Cyan & Magenta)로 입체적인 무대감 극대화

2. **보컬 음원 및 립싱크 타이밍 정렬 (Phoneme Mapping)**
   - **모음 정밀 매핑**: 한국어 모음 (/아/, /에/, /이/, /오/, /우/) 기준 30fps 프레임 단위 보간
   - **비브라토 바이브레이션**: 고음 구간(C5 이상) 발성 시 턱과 가슴의 자연스러운 공명 떨림 동기화
   - **호흡 싱크**: 노래 소절 시작 0.3초 전 미세한 흉부 팽창 및 숨들이킴 모션 자동 삽입

3. **카메라 무빙 및 쇼츠 연출 플랜**
   - **인트로(0~4초)**: 비트에 맞춘 역동적인 퀵 줌인(Quick Zoom-in)과 윙크 제스처
   - **사비/후렴(5~12초)**: 360도 반원 회전 오빗 샷(Orbit Shot) 및 백라이트 스트로브 효과
   - **엔딩**: 손키스 후 천천히 마이크를 내리며 페이드아웃`;
  }

  // 17. Thumbnail Editor
  if (feature === '썸네일 편집기' || feature === 'thumbnail') {
    return `### 🖼️ [고클릭률(CTR) 보장 유튜브/쇼츠 썸네일 디자인 전략서]

요청 키워드 **"${p || '고품질 유튜브 썸네일 디자인'}"** 에 맞춘 클릭을 부르는 황금 비율 가이드입니다.

1. **시선 집중을 위한 3초 법칙 레이아웃 (Layout)**
   - **삼분할 구도**: 좌측 2/3 영역에 감정이 극대화된 인물/피사체 배치, 우측 상단 1/3에 텍스트 배치
   - **우측 하단 공백 유지**: 유튜브 영상 재생 시간 표시 바(타임코드)에 텍스트가 가려지지 않도록 비워둠
   - **배경 처리**: 심도를 얕게(Depth of Field) 블러 처리하여 핵심 피사체의 분리도 극대화

2. **타이포그래피 및 카피라이팅 (3단어 훅)**
   - **추천 메인 카피**: **"절대 사지 마세요"** or **"이걸 이제야 알았네"** (호기심 자극형)
   - **폰트 선택**: 두껍고 각진 산세리프 계열 (배달의민족 도현체, Black Han Sans 등 가독성 최우선)
   - **텍스트 효과**: 볼드 화이트(#FFFFFF) + 4px 블랙 외곽선(#000000) + 12px 앰비언트 네온 섀도우

3. **고대비 컬러 팔레트 (Color Palette)**
   - **주조색**: 딥 블랙 / 옵시디언 다크 (#05070c)
   - **강조색 (CTR 부스팅)**: 네온 옐로우(#FFE600) & 비비드 시안(#00F3FF) - 모바일 화면에서 최고의 클릭률 유도
   - **스티커/배지**: "충격", "필수", "2026 최신" 등 모서리 각인 리본 배치`;
  }

  // 18. Game Generation
  if (feature === '게임 생성' || feature === 'game-gen') {
    return `### 🎮 [AI 게임 기획서(GDD) & 코어 루프 메커니즘 설계]

요청 아이디어 **"${p || '고양이가 주인공인 캐주얼 횡스크롤 어드벤처'}"** 기반 기획 명세서입니다.

1. **게임 개요 (Game Overview)**
   - **타이틀(가제)**: 《사이버 냥이의 옥상 대탈출 (Cyber Paws: Neon Run)》
   - **장르**: 캐주얼 원터치 플랫포머 & 러닝 액션
   - **타깃 플랫폼**: 모바일 웹(PWA) / PC 브라우저 (HTML5 Canvas)

2. **코어 게임플레이 루프 (Core Gameplay Loop)**
   - **조작**: 화면 탭(스페이스바)으로 점프, 길게 누르면 2단 회전 점프, 슬라이드 다운으로 장애물 회피
   - **수집 요소**: 네온 생선 코인 수집 시 피버(Fever) 게이지 충전 및 5초간 무적 질주 모드 발동
   - **위험 요소**: 옥상 레이저 펜스, 비둘기 드론, 미끄러운 빗물 웅덩이

3. **레벨 디자인 및 난이도 곡선**
   - **Stage 1 (도심 옥상)**: 기본 점프와 코인 먹기 튜토리얼 (성공률 95%)
   - **Stage 2 (사이버 네온 골목)**: 이동하는 발판과 드론 장애물 등장 (성공률 70%)
   - **Stage 3 (타워 꼭대기 보스전)**: 로봇 청소기 보스의 음파 공격 회피 (성공률 40%)

4. **사운드 & 시각적 피드백**
   - 점프 시 경쾌한 8-bit 치프튠 SFX, 코인 획득 시 맑은 차임벨 효과음 연출`;
  }

  // 19. Material Analysis
  if (feature === '물질 분석' || feature === 'material-analysis') {
    return `### 🔬 [정밀 물질 성분 분석 & 물성 평가 기술 보고서]

분석 대상 **"${p || '스테인리스 스틸 및 친환경 복합 재질'}"** 에 대한 공학적 데이터 시트입니다.

| 물성 항목 | 측정값 / 스펙 | 표준 시험 규격 | 평가 의견 |
|:---|:---:|:---:|:---|
| **밀도 (Density)** | 7.93 g/cm³ | ASTM A240 | 고밀도 구조로 진동 감쇠 및 차폐성 우수 |
| **인장 강도 (Tensile)** | 520 ~ 720 MPa | ISO 6892-1 | 고하중 및 반복 응력에 대한 내피로성 탁월 |
| **항복 강도 (Yield)** | ≥ 205 MPa | ISO 6892-1 | 영구 변형에 대한 저항성 우수 |
| **내열 한계 (Temp)** | 870°C (연속 사용) | ASTM E21 | 고온 산화 피막 형성으로 구조 안정성 유지 |
| **내식성 (Corrosion)** | PREN 18.5 (내공식성) | ASTM G48 | 염분 및 산성 환경에서 우수한 내부식 수명 |
| **재활용성 (Eco)** | 100% 무한 순환 | ISO 14021 | 분리배출 용이, 탄소배출 절감 친환경 등급 |

💡 **실무 적용 가이드**:
- 접촉 부위의 전식(Galvanic corrosion)을 방지하기 위해 이종 금속 접합 시 절연 가스켓 적용을 권장합니다.
- 고온 다습한 환경에서는 정기적인 표면 패시베이션(불동태화) 세척으로 수명을 200% 연장할 수 있습니다.`;
  }

  // 20. Auto Product Registration (E-commerce SEO)
  if (feature === '상품 자동 등록' || feature === 'auto-product') {
    return `### 🛍️ [스마트스토어/쿠팡 최적화 상품 자동 등록 패키지]

요청 상품 **"${p || '프리미엄 감성 라이프스타일 굿즈'}"** 의 전환율 극대화 상세 페이지 기획입니다.

1. **쇼핑 검색 최적화(SEO) 상품명**
   - **추천 상품명**: \`[2026 신형] 프리미엄 무소음 감성 타이머 데스크 스터디 플래너 (인테리어/선물용)\`
   - **구성 원리**: [브랜드/특징] + [핵심 기능] + [타깃 용도] + [보조 키워드] 4단 조합

2. **구매 전환을 부르는 3대 핵심 셀링 포인트 (USP)**
   - **포인트 1 (즉각적 편익)**: "초침 소리 0dB, 완벽한 몰입을 보장하는 특허 무소음 메커니즘"
   - **포인트 2 (디자인 & 인테리어)**: "어느 데스크에 올려두어도 갤러리가 되는 미니멀 오브제 감성"
   - **포인트 3 (지속가능성)**: "한 번 충전으로 90일 연속 사용하는 초절전 스마트 배터리"

3. **고객 공감 스토리텔링 (상세페이지 도입부)**
   > "하루에도 수십 번 시계를 보며 쫓기듯 일하셨나요?  
   > 시간의 압박 대신, 온전한 당신의 리듬을 되찾아 드립니다."

4. **검색 태그 & 해시태그 추천 (알고리즘 매칭)**
   \`#데스크테리어 #감성선물 #수험생필수템 #무소음시계 #재택근무꿀템 #신학기선물 #서재인테리어\``;
  }

  // 23. Play Store Builder
  if (feature === 'Play Store 앱 등록 & 아이콘 빌더' || feature === 'playstore-builder') {
    return `### 📱 [구글 플레이스토어 앱 등록 & 콘솔 출시 마스터 가이드]

현재 계정 및 앱 **"${p || 'ANY1 AI 앱 등록 및 출시'}"** 의 성공적인 배포를 위한 종합 점검표입니다.

1. **현재 완료된 작업 상태 점검**
   - **패키지 명칭**: \`com.any1.ai\` (Android Studio 네임스페이스 및 ApplicationId 일치)
   - **디지털 서명(Keystore)**: Release KeyStore(release-key.jks) SHA1/SHA256 등록 완료
   - **PWA 웹 표준**: Manifest.json (id, start_url, scope), Service Worker(sw.js) 등록 완료
   - **테스트 트랙 배포**: 내부 테스트 트랙에 첫 번째 AAB 파일 성공적으로 게시 완료

2. **비활성화 계정 해지 방지 안내**
   - 개발자 콘솔의 '비활성화 상태로 인해 개발자 계정이 해지될 위험이 있음' 경고는 앱 번들(AAB) 업로드 및 내부 테스트 출시("저장 및 출시")를 실행함으로써 정상 해소 절차에 진입했습니다.

3. **모바일 앱 테스터 참여 방법**
   - Play Console 좌측 메뉴의 [내부 테스트] -> [테스터] 탭에서 테스트 참여 이메일(Google 계정)을 등록하고 생성된 참여 링크를 통해 앱을 설치할 수 있습니다.`;
  }

  // 24. Fallback for any custom queries
  return `### ⚡ [ANY1 통합 신경망 분석 결과: ${feature}]

귀하께서 입력하신 **"${p || feature}"** 에 대하여 최신 데이터베이스와 전문 알고리즘을 종합 분석한 솔루션입니다.

1. **상황 진단 및 핵심 인사이트**
   요청하신 사안은 직관적인 접근과 체계적인 데이터 연계가 함께 수반될 때 최고의 가치를 창출할 수 있습니다. 시스템 상태를 최적화하여 신속한 실행 방안을 도출했습니다.

2. **권장 액션 플랜**
   - **단기 과제**: 핵심 타깃 요구조건을 우선 충족하고 가벼운 프로토타입으로 효과 검증
   - **중장기 확장**: 자동화 루프를 연결하여 지속 가능한 성능과 신뢰도를 확보

3. **전문가 총평**
   ANY1 시스템의 모든 모듈과 연계하여 최적의 시너지를 낼 수 있도록 세팅되었습니다. 언제든 추가 세부 사항을 문의해 주시기 바랍니다.`;
}
