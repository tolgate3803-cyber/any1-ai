/**
 * 검색 유입용 정적 랜딩 페이지 (/saju, /today, /compat, /tarot, /naming, /gwansang, /2027)
 *
 * 기존 앱은 SPA 한 장이라 검색봇이 읽을 본문이 0자였습니다. 이 모듈은
 * 검색봇과 첫 방문자 모두에게 읽을 수 있는 한국어 본문·고유 제목·자기 자신을
 * 가리키는 canonical·FAQPage 구조화 데이터를 담은 HTML을 만들어 줍니다.
 *
 * 일반 사용자가 열면 본문을 읽고 바로 체험 버튼(?feature=...)으로 앱에 들어갑니다.
 * (서버는 이 HTML을 그대로 응답하며, React 앱은 이 경로에서 로드하지 않습니다.)
 */

export type LandingFaq = { q: string; a: string };

export type LandingExample = {
  caption: string;
  head: string[];
  rows: string[][];
};

export type LandingSection = {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  example?: LandingExample;
  note?: string;
};

export type LandingPage = {
  /** 요청 경로 (예: /saju) */
  path: string;
  /** 메뉴에 쓰는 짧은 이름 */
  navLabel: string;
  /** 페이지 주제 한 줄 */
  eyebrow: string;
  /** <title> */
  title: string;
  /** meta description */
  description: string;
  keywords: string;
  h1: string;
  lede: string;
  badges: string[];
  ctaHref: string;
  ctaLabel: string;
  ctaHint: string;
  secondaryCta?: { href: string; label: string };
  sections: LandingSection[];
  faq: LandingFaq[];
  related: Array<{ path: string; label: string; note: string }>;
  /** 마지막 CTA 블록 제목·설명 (페이지에 맞게 바꿀 때만 지정) */
  closing?: { heading: string; body: string };
};

const CTA_SAJU = "/?feature=saju";
const CTA_TODAY = "/?feature=daily-fortune";
const CTA_COMPAT = "/?feature=daily-fortune&tab=compat";
const CTA_TAROT = "/?feature=tarot";
const CTA_AUTO_REPORT = "/?feature=saju-auto-report";
const CTA_NAMING = "/?feature=naming";
const CTA_GWANSANG = "/?feature=face";

const RELATED_ALL = [
  { path: "/saju", label: "정밀 사주·만세력", note: "4주 팔자와 대운·세운" },
  { path: "/today", label: "오늘의 운세", note: "매일 바뀌는 하루 흐름" },
  { path: "/compat", label: "2인 궁합", note: "두 사람의 점수와 처방" },
  { path: "/tarot", label: "타로 카드", note: "78장에서 직접 뽑기" },
  { path: "/naming", label: "AI 작명", note: "사주 오행으로 짓는 이름" },
  { path: "/gwansang", label: "AI 관상", note: "얼굴 사진으로 보는 관상" },
  { path: "/2027", label: "2027 신년운세", note: "정미년 새해 흐름 미리 보기" }
];

const relatedFor = (path: string) => RELATED_ALL.filter((item) => item.path !== path);

export const LANDING_PAGES: LandingPage[] = [
  {
    path: "/saju",
    navLabel: "정밀 사주",
    eyebrow: "정밀 만세력 · 사주팔자",
    title: "정밀 만세력 사주팔자 무료로 보기 (4주·대운·세운) | Any1 AI",
    description:
      "생년월일시만 넣으면 한국 표준시 이력과 절입시각을 반영한 정밀 만세력으로 내 사주 4주와 오행, 대운·세운 흐름을 정리해 드립니다. 회원가입 없이 ojust.kr에서 바로 확인하세요.",
    keywords:
      "무료 사주, 정밀 만세력, 사주팔자, 만세력 보는 법, 사주 4주, 대운, 세운, 오행, ojust.kr",
    h1: "정밀 만세력으로 내 사주팔자 4주 보기",
    lede:
      "태어난 연·월·일·시를 넣으면 년주·월주·일주·시주 네 기둥과 오행의 균형, 대운과 세운의 흐름을 한 화면에 정리해 드립니다. 앱 설치도, 회원가입도 필요 없습니다.",
    badges: ["한국 표준시·서머타임 반영", "가입 없이 확인", "휴대폰에서 바로", "재미·참고용"],
    ctaHref: CTA_SAJU,
    ctaLabel: "무료로 내 사주 4주 보기",
    ctaHint: "생년월일시만 넣으면 바로 나옵니다",
    secondaryCta: { href: CTA_AUTO_REPORT, label: "긴 리포트(PDF) 형태로 보기" },
    sections: [
      {
        id: "what-is-manseryeok",
        heading: "만세력은 무엇이고 왜 시간까지 따지나요",
        paragraphs: [
          "만세력(萬歲曆)은 해마다 달라지는 간지(干支)와 절기(節氣)를 날짜별로 정리해 둔 역법입니다. 사주에서 쓰는 년·월·일·시의 여덟 글자를 여기서 뽑습니다.",
          "같은 날 태어나도 태어난 시각과 절입시각(절기가 바뀌는 바로 그 순간)에 따라 월주와 시주가 달라집니다. 그래서 만세력은 단순한 날짜 표가 아니라 시간 표에 가깝습니다."
        ],
        bullets: [
          "년주(年柱)는 뿌리 - 집안·환경·어린 시절의 바탕",
          "월주(月柱)는 줄기 - 부모·직장·사회에서 쓰는 힘",
          "일주(日柱)는 나 - 일간은 나 자신, 일지는 가장 가까운 인연",
          "시주(時柱)는 열매 - 자녀·후반기·마무리"
        ]
      },
      {
        id: "sample-chart",
        heading: "예시로 보는 4주 표",
        paragraphs: [
          "아래는 앱에서 실제로 계산되는 예시입니다. 같은 방식으로 내 생년월일시를 넣으면 그 자리에 내 기둥이 들어갑니다."
        ],
        example: {
          caption: "예시 · 1990년 5월 15일 14시(양력) 남성 기준",
          head: ["구분", "년주", "월주", "일주", "시주"],
          rows: [
            ["간지", "경오(庚午)", "신사(辛巳)", "경진(庚辰)", "계미(癸未)"],
            ["한글", "경오", "신사", "경진", "계미"],
            ["오행", "금·화", "금·화", "금·토", "수·토"]
          ]
        },
        note:
          "이 예시의 오행 분포는 목 0 · 화 2 · 토 2 · 금 3 · 수 1입니다. 목(木)이 비어 있어 그 기운을 채우는 색·방향·활동을 함께 안내합니다."
      },
      {
        id: "standard-time",
        heading: "표준시와 서머타임을 반영해야 정확합니다",
        paragraphs: [
          "사주는 해와 달의 위치로 시간을 정합니다. 한국은 시대에 따라 표준시가 바뀌었고, 1948~1960년과 1987~1988년에는 서머타임(여름 시간)이 시행되었습니다. 이 이력을 반영하지 않으면 시주나 일주가 한 칸씩 밀릴 수 있습니다.",
          "Any1 AI는 한국 표준시 이력과 절입시각, 출생지 경도에 따른 시차를 계산해 4주를 세웁니다. 양력·음력, 윤달, 태어난 시각을 모르는 경우도 그대로 선택할 수 있습니다."
        ]
      },
      {
        id: "daeun-seun",
        heading: "대운과 세운은 어떻게 다른가요",
        paragraphs: [
          "대운(大運)은 10년 단위로 바뀌는 큰 흐름이고, 세운(歲運)은 해마다 바뀌는 그해의 기운입니다. 대운이 배경이라면 세운은 그 위로 지나가는 날씨라고 생각하면 쉽습니다.",
          "정밀 사주 화면에서는 대운 카드를 눌러 그 대운 안의 10년치 세운 표를 펼쳐 볼 수 있습니다. 이직·이사·계약처럼 되돌리기 어려운 결정은 세운이 바뀌는 시점과 겹쳐 놓고 보면 판단에 도움이 됩니다."
        ]
      },
      {
        id: "how-to",
        heading: "무료로 보는 방법",
        paragraphs: [
          "주소창에 ojust.kr을 입력하고 위의 체험 버튼을 누르면 바로 사주 화면이 열립니다. 생년월일을 넣고 시각을 모르면 '모름'을 고르면 됩니다."
        ],
        bullets: [
          "첫 화면에서 '정밀 사주 바로 보기' 누르기",
          "양력·음력과 생년월일시 입력 (시각 모르면 '모름' 선택)",
          "4주 팔자와 오행 막대, 오늘의 흐름 확인",
          "대운 카드를 눌러 10년 세운 표까지 펼쳐 보기"
        ],
        note:
          "정밀 사주보기는 전체 서비스 통합 무료 체험 2회까지 쓸 수 있고, 이후에는 이용권으로 이어집니다. 오늘의 운세와 2인 궁합은 횟수 제한 없이 무료입니다."
      }
    ],
    faq: [
      {
        q: "사주를 보려면 회원가입이나 결제를 해야 하나요?",
        a: "회원가입 없이 생년월일시만 넣으면 바로 볼 수 있습니다. 정밀 사주보기는 통합 무료 체험 2회까지 제공되고, 그 뒤에는 이용권이 필요합니다. 오늘의 운세와 2인 궁합은 횟수 제한 없이 무료입니다."
      },
      {
        q: "태어난 시각을 모르면 어떻게 하나요?",
        a: "'모름'을 선택하면 시주를 비워 두고 년·월·일 세 기둥으로 풀이합니다. 시주가 빠지면 자녀·후반기 관련 해석의 정밀도는 낮아지지만 성향과 대운 흐름은 그대로 볼 수 있습니다."
      },
      {
        q: "음력 생일도 입력할 수 있나요?",
        a: "됩니다. 양력과 음력을 고를 수 있고 윤달도 따로 표시할 수 있습니다. 음력으로 넣으면 만세력이 양력으로 환산해 4주를 세웁니다."
      },
      {
        q: "만세력마다 결과가 다르게 나오는 이유는 무엇인가요?",
        a: "서머타임과 표준시 이력을 반영했는지, 절입시각을 어느 순간으로 보는지, 출생지 경도 보정을 했는지에 따라 월주나 시주가 달라질 수 있기 때문입니다. Any1 AI는 한국 표준시 이력과 절입시각을 기준으로 계산합니다."
      },
      {
        q: "사주 결과를 실제 생활에 어떻게 쓰면 좋나요?",
        a: "타고난 성향과 리듬을 이해하고 큰 결정의 시기를 가늠보는 참고자료로 쓰는 것이 좋습니다. 재미와 참고용으로 보고, 의료·법률·투자 같은 전문 판단을 대신하지는 않습니다."
      },
      {
        q: "휴대폰에서도 볼 수 있나요?",
        a: "네. 같은 주소를 휴대폰 브라우저로 열면 되고, 홈 화면에 추가해 두면 앱처럼 한 번에 열 수 있습니다."
      }
    ],
    related: relatedFor("/saju")
  },

  {
    path: "/today",
    navLabel: "오늘의 운세",
    eyebrow: "오늘의 운세 · 일진",
    title: "오늘의 운세 무료로 보기 (생년월일만 넣으면 바로) | Any1 AI",
    description:
      "오늘의 일진과 내 일주를 비교해 종합 점수, 재물·애정·건강·직장운과 개운 포인트를 정리해 드립니다. 가입 없이 매일 무료로 ojust.kr에서 확인하세요.",
    keywords: "오늘의 운세, 무료 오늘의 운세, 일진, 띠별 운세, 데일리 운세, ojust.kr",
    h1: "오늘의 운세, 무료로 바로 보기",
    lede:
      "오늘 날짜의 일진과 내 사주를 견주어 하루의 흐름을 정리해 드립니다. 한 번 생년월일을 저장해 두면 다음부터는 열자마자 오늘 운세가 보입니다.",
    badges: ["횟수 제한 없는 무료", "가입 없이", "매일 새로 계산", "재미·참고용"],
    ctaHref: CTA_TODAY,
    ctaLabel: "오늘 내 운세 보기",
    ctaHint: "오늘 날짜 기준으로 바로 계산합니다",
    secondaryCta: { href: CTA_COMPAT, label: "오늘은 우리 궁합도 볼까요" },
    sections: [
      {
        id: "what",
        heading: "오늘의 운세는 무엇을 보나요",
        paragraphs: [
          "오늘은 {{TODAY_KR}}입니다. 오늘의 운세는 그날의 일진(日辰)과 내 일주가 어떤 관계를 맺는지로 풀어냅니다. 같은 사람이라도 날마다 일진이 바뀌기 때문에 결과도 매일 달라집니다.",
          "띠별 운세처럼 열두 갈래로 뭉뚱그리지 않고, 내 사주의 일간·일지를 기준으로 계산하기 때문에 같은 날에도 사람마다 점수와 조언이 다릅니다."
        ],
        bullets: [
          "오늘 종합 점수 0~100점과 한 줄 총평",
          "오늘의 일진 간지와 십성(정인·편재 등) 해석",
          "재물·애정·건강·직장 네 갈래 세부 운",
          "오늘 챙기면 좋은 색·장소·행동 같은 개운 포인트"
        ]
      },
      {
        id: "screen",
        heading: "화면에서 이렇게 보여 드립니다",
        paragraphs: [
          "결과 화면에는 오늘 날짜의 간지, 내 사주 4주, 종합 점수, 항목별 점수와 조언이 함께 나옵니다. 아래 표는 화면에 담기는 내용을 정리한 것입니다."
        ],
        example: {
          caption: "결과 화면 구성 (값은 사람과 날짜에 따라 달라집니다)",
          head: ["항목", "보여 드리는 내용"],
          rows: [
            ["오늘의 일진", "오늘 날짜의 간지와 십성, 오늘 점수를 좌우하는 관계"],
            ["내 4주 팔자", "저장한 생년월일시 기준 년·월·일·시 기둥"],
            ["종합 운세", "0~100점 숫자와 하루를 요약한 한 줄 총평"],
            ["세부 운", "재물·애정·건강·직장 네 항목의 점수와 짧은 조언"],
            ["개운 포인트", "오늘의 기운을 살리는 색, 방향, 행동 한 가지"]
          ]
        }
      },
      {
        id: "how-to-read",
        heading: "점수보다 함께 보면 좋은 것",
        paragraphs: [
          "점수는 그날의 기운을 한눈에 보려고 만든 요약값입니다. 숫자가 낮은 날은 '나쁜 날'이라기보다 기운이 흩어지기 쉬운 날에 가깝습니다. 그런 날은 새 일을 크게 벌이기보다 정리와 확인에 시간을 쓰면 손해가 적습니다.",
          "반대로 점수가 높은 날은 미뤄 둔 연락이나 제안을 꺼내기 좋습니다. 다만 어떤 날이든 중요한 결정은 하루의 점수만으로 정하지 말고 실제 조건과 일정을 함께 보세요."
        ]
      },
      {
        id: "everyday",
        heading: "매일 같은 시간에 보는 습관",
        paragraphs: [
          "오늘의 운세는 하루 한 번, 아침에 보는 것이 가장 쓸모가 있습니다. 그날의 일정과 겹쳐 보면 '오후 약속은 조금 여유 있게' 같은 작은 조정이 자연스럽게 나옵니다.",
          "생년월일을 한 번 저장해 두면 다음 방문부터는 입력 없이 오늘 운세가 먼저 보입니다. 다른 사람 운세를 볼 때만 생년월일을 바꿔 넣으면 됩니다."
        ]
      }
    ],
    faq: [
      {
        q: "오늘의 운세는 정말 무료인가요?",
        a: "네. 오늘의 운세와 2인 궁합은 횟수 제한 없이 무료입니다. 유료 이용권은 사주 자동 리포트처럼 긴 문서를 만드는 기능에만 쓰입니다."
      },
      {
        q: "생년월일만 있으면 되나요? 태어난 시각은요?",
        a: "생년월일만으로도 볼 수 있습니다. 시각을 모르면 '모름'을 고르세요. 시각까지 넣으면 시주가 더해져 하루 흐름을 조금 더 세밀하게 봅니다."
      },
      {
        q: "운세는 언제 바뀌나요?",
        a: "날짜가 바뀌면 일진이 바뀌므로 매일 새로 계산됩니다. 그래서 어제 본 점수와 오늘 점수는 다를 수 있습니다."
      },
      {
        q: "띠별 운세와 무엇이 다른가요?",
        a: "띠별 운세는 태어난 해 하나로 열두 갈래만 나눕니다. 이 서비스는 태어난 연·월·일·시로 만든 내 사주와 그날 일진의 관계를 보기 때문에 같은 띠라도 사람마다 결과가 다릅니다."
      },
      {
        q: "지인에게 보내면 상대도 바로 볼 수 있나요?",
        a: "네. 카톡으로 링크나 결과 카드를 보내면 받은 사람은 가입 없이 자기 생년월일을 넣고 바로 볼 수 있습니다. 받은 화면에 다른 사람 생년월일이 채워져 있으면 예시라는 안내가 함께 표시됩니다."
      },
      {
        q: "입력한 생년월일은 어디에 저장되나요?",
        a: "생년월일은 다음 방문 때 다시 쓰기 위해 내 브라우저(기기)에만 저장됩니다. 자세한 내용은 개인정보처리방침에서 확인할 수 있습니다."
      }
    ],
    related: relatedFor("/today")
  },

  {
    path: "/compat",
    navLabel: "2인 궁합",
    eyebrow: "2인 사주 궁합",
    title: "무료 사주 궁합 보기 (2인 궁합 점수·카톡 카드) | Any1 AI",
    description:
      "두 사람 생년월일만 넣으면 일주와 오행 상생·상극으로 궁합 점수와 잘 지내는 법을 정리해 드립니다. 가입 없이 무료로 보고 카톡 카드로 보낼 수 있습니다.",
    keywords: "무료 궁합, 사주 궁합, 2인 궁합, 궁합 점수, 커플 궁합, 카톡 공유 카드, ojust.kr",
    h1: "두 사람 사주로 보는 2인 궁합",
    lede:
      "두 사람의 일주와 오행이 서로를 채워 주는지, 부딪히는 지점은 어디인지 계산해 점수와 생활 처방으로 정리합니다. 결과는 이미지 카드로 만들어 카톡에 바로 보낼 수 있습니다.",
    badges: ["횟수 제한 없는 무료", "가입 없이", "카톡 카드 전송", "재미·참고용"],
    ctaHref: CTA_COMPAT,
    ctaLabel: "우리 궁합 점수 보기",
    ctaHint: "두 사람 생년월일만 있으면 됩니다",
    secondaryCta: { href: CTA_TODAY, label: "오늘의 운세도 함께 보기" },
    sections: [
      {
        id: "what",
        heading: "궁합은 무엇을 계산하나요",
        paragraphs: [
          "두 사람의 일주(日柱)를 중심으로 천간합과 일지의 육합·삼합·충을 살피고, 각자에게 부족한 오행을 상대가 채워 주는지 봅니다. 여기에 년주 관계까지 더해 점수를 냅니다.",
          "쉽게 말해 '서로 끌리는가', '생활 리듬이 맞는가', '부족한 기운을 채워 주는가'를 숫자와 문장으로 정리하는 것입니다."
        ],
        bullets: [
          "일간의 천간합 - 첫눈에 끌리는 인연인지",
          "일지의 육합·삼합 - 생활 호흡과 방향이 맞는지",
          "일지의 충 - 부딪히기 쉬운 지점과 대화 요령",
          "오행 보완 - 상대가 나에게 없는 기운을 채워 주는지"
        ]
      },
      {
        id: "score",
        heading: "점수 구간은 이렇게 읽습니다",
        paragraphs: [
          "궁합 점수는 62점에서 98점 사이로 계산됩니다. 점수가 낮게 나와도 '헤어져야 한다'는 뜻이 아니라, 다름을 조율하면 더 단단해지는 관계라는 뜻으로 보시면 됩니다."
        ],
        example: {
          caption: "점수 구간별 안내 (앱 화면의 문구와 같습니다)",
          head: ["점수", "해석"],
          rows: [
            ["90점 이상", "서로의 빈틈을 채워주는 최상급 귀인 궁합"],
            ["82~89점", "오래 만날수록 정이 깊어지는 안정·상생 궁합"],
            ["73~81점", "다름을 존중하면 시너지가 커지는 보완형 궁합"],
            ["72점 이하", "솔직한 대화 규칙만 맞추면 단단해지는 자극·성장형 궁합"]
          ]
        },
        note:
          "예시 두 사람(1990년 5월 15일 14시 · 1992년 8월 20일 시각 모름)은 74점, 보완형 궁합으로 나옵니다."
      },
      {
        id: "share-card",
        heading: "결과 카드를 카톡으로 보내면 생기는 일",
        paragraphs: [
          "결과 화면에서 '카카오톡 공유하기'를 누르면 점수와 두 사람의 일주, 한 줄 해설이 담긴 세로형 이미지 카드가 만들어집니다. 휴대폰에서는 이미지가 그대로 카톡 대화에 올라가고, 컴퓨터에서는 파일로 저장됩니다.",
          "카드 아래에는 ojust.kr 주소와 QR 코드가 함께 들어 있습니다. 친구가 그 이미지를 다시 다른 사람에게 보내도 주소가 사라지지 않아, 받은 사람이 카메라로 QR을 비추면 ojust.kr이 열리고 거기서 바로 자기 궁합을 볼 수 있습니다."
        ]
      },
      {
        id: "same-birthday",
        heading: "지인이 보낸 링크로 들어왔을 때",
        paragraphs: [
          "공유 링크로 들어오면 화면 위에 '지인이 보낸 링크로 오셨어요' 안내가 뜨고, 처음 방문이라면 점수는 예시 생년월일로 계산된 값입니다. 내 궁합이 아니니 한 번 더 확인해 주세요.",
          "그래서 궁합 탭에는 예시 생년월일이 채워져 있다는 안내가 따로 표시됩니다. 두 사람 생년월일을 넣고 분석 버튼을 누르면 그 순간부터 내 궁합으로 바뀝니다."
        ]
      }
    ],
    faq: [
      {
        q: "궁합은 정말 무료인가요?",
        a: "네. 2인 사주 궁합은 횟수 제한 없이 무료입니다. 로그인이나 결제 없이 두 사람 생년월일만 넣으면 됩니다."
      },
      {
        q: "상대방도 이 서비스에 가입해야 하나요?",
        a: "아니요. 한 사람이 두 사람의 생년월일만 넣으면 결과가 나옵니다. 카톡으로 링크를 보내면 받은 사람은 자기 기준으로 다시 계산해 볼 수 있습니다."
      },
      {
        q: "점수가 낮게 나오면 안 좋은 인연인가요?",
        a: "궁합 점수는 관계의 좋고 나쁨을 판정하는 성적표가 아닙니다. 서로 어떤 점이 다르고 무엇으로 그 차이를 메울 수 있는지 알려 주는 참고값으로 보세요."
      },
      {
        q: "결과 이미지는 어떻게 저장하나요?",
        a: "결과 화면의 '카카오톡 공유하기' 또는 '결과 카드 이미지 저장' 버튼을 누르면 PNG 이미지가 만들어집니다. 휴대폰은 공유 창이, 컴퓨터는 파일 저장이 실행됩니다."
      },
      {
        q: "생년월일을 모르는 상대와도 볼 수 있나요?",
        a: "태어난 시각을 모르면 '모름'으로 두고 볼 수 있습니다. 다만 시주가 빠지므로 후반기·생활 리듬에 대한 해석은 조금 거칠어집니다."
      },
      {
        q: "궁합 결과가 실제 관계와 다르게 느껴지면요?",
        a: "사주는 지금까지의 습관과 기질을 설명하는 전통적인 틀입니다. 실제 관계는 대화와 약속으로 만들어 가는 것이므로, 결과는 재미와 참고용으로만 활용해 주세요."
      }
    ],
    related: relatedFor("/compat")
  },

  {
    path: "/tarot",
    navLabel: "타로",
    eyebrow: "타로 카드 · 78장",
    title: "오늘의 타로 카드 무료로 뽑기 (78장 해석) | Any1 AI",
    description:
      "78장 타로에서 카드를 직접 뽑고 연애·속마음·이직·금전 고민을 쉬운 말로 풀이받아 보세요. 정·역방향과 1장·3장 배열을 지원하며 가입 없이 무료로 볼 수 있습니다.",
    keywords: "무료 타로, 오늘의 타로, 타로 카드 뽑기, 78장 타로, 연애 타로, 속마음 타로, ojust.kr",
    h1: "78장 타로에서 오늘의 카드 뽑기",
    lede:
      "질문을 떠올리고 카드를 직접 고르면, 카드의 뜻을 지금 상황에 맞춰 쉬운 말로 풀어 드립니다. 어려운 상징 대신 오늘 바로 해볼 수 있는 행동까지 정리합니다.",
    badges: ["78장 풀덱", "정·역방향", "1장·3장 배열", "재미·참고용"],
    ctaHref: CTA_TAROT,
    ctaLabel: "타로 카드 뽑으러 가기",
    ctaHint: "질문만 정하면 바로 시작합니다",
    secondaryCta: { href: CTA_TODAY, label: "오늘의 운세도 함께 보기" },
    sections: [
      {
        id: "deck",
        heading: "78장은 어떻게 구성되어 있나요",
        paragraphs: [
          "타로 한 벌은 메이저 아르카나 22장과 마이너 아르카나 56장으로 이루어집니다. 마이너는 다시 완드(불)·컵(물)·소드(바람)·펜타클(땅) 네 무리로 나뉘고, 무리마다 14장씩 들어 있습니다.",
          "메이저 아르카나는 인생의 큰 국면을, 마이너 아르카나는 일상의 구체적인 사건과 감정을 보여 준다고 봅니다. 처음이라면 큰 흐름을 짚어 주는 메이저 22장만으로 시작해도 충분합니다."
        ]
      },
      {
        id: "draw",
        heading: "카드를 뽑는 순서",
        paragraphs: [
          "타로는 질문이 구체적일수록 답이 또렷해집니다. '올해 운세'보다 '이번 주 안에 그 사람에게 연락해도 될까'처럼 기간과 대상을 정해 주세요."
        ],
        bullets: [
          "1단계 - 오늘의 주제(연애·일·돈·선택)를 고르고 질문을 적습니다",
          "2단계 - 덱(입문용 22장 또는 정통 78장)과 정·역방향 사용 여부를 정합니다",
          "3단계 - 마음속으로 질문을 되새기며 카드를 뽑습니다",
          "4단계 - 카드의 뜻과 지금 상황에 맞춘 조언을 읽습니다"
        ]
      },
      {
        id: "sample-cards",
        heading: "카드 세 장으로 보는 해석 예시",
        paragraphs: [
          "같은 카드라도 질문과 배열 위치에 따라 읽는 법이 달라집니다. 아래는 앱에 들어 있는 카드의 기본 뜻을 요약한 것입니다."
        ],
        example: {
          caption: "메이저 아르카나 기본 뜻 예시",
          head: ["카드", "정방향", "역방향"],
          rows: [
            ["광대 (더 풀)", "새로운 시작, 가벼운 도전", "성급한 출발, 준비 부족"],
            ["연인", "선택과 관계, 마음이 가는 쪽", "우유부단, 조건만 따지는 선택"],
            ["죽음 (새로운 변화)", "끝과 재시작, 정리", "미련과 지연, 변화 거부"]
          ]
        }
      },
      {
        id: "reversed",
        heading: "정방향과 역방향은 어떻게 다른가요",
        paragraphs: [
          "역방향은 '나쁜 카드'가 아니라 같은 뜻이 안쪽으로 향하거나 늦어지는 상태로 봅니다. 예를 들어 광대가 역방향이면 시작하지 말라는 뜻이 아니라, 신발 끈을 다시 묶고 출발하라는 신호에 가깝습니다.",
          "처음에는 정방향만으로 보는 편이 해석이 흔들리지 않습니다. 익숙해지면 역방향을 켜서 카드의 결을 더 세밀하게 읽어 보세요."
        ]
      },
      {
        id: "how-to",
        heading: "무료로 보는 방법과 활용 팁",
        paragraphs: [
          "첫 화면에서 '타로 보기'를 누르면 주제를 고르는 화면이 나옵니다. 가입 없이 오늘 하루 몇 번이든 볼 수 있습니다.",
          "타로는 같은 질문을 하루에 여러 번 반복하면 답이 흐려집니다. 하루에 한 번, 결정을 앞둔 시점에 한 번 정도가 가장 도움이 됩니다."
        ],
        note:
          "타로 보기는 전체 서비스 통합 무료 체험 2회까지 제공되고, 이후에는 이용권으로 이어집니다. 오늘의 운세와 2인 궁합은 횟수 제한 없이 무료입니다."
      }
    ],
    faq: [
      {
        q: "타로는 무료인가요?",
        a: "전체 서비스 통합 무료 체험 2회까지 무료로 볼 수 있고, 그 뒤에는 이용권이 필요합니다. 오늘의 운세와 2인 궁합은 횟수 제한 없이 무료입니다."
      },
      {
        q: "카드는 제가 직접 뽑나요?",
        a: "네. 화면에 펼쳐진 카드 중에서 직접 고릅니다. 고른 카드와 배열 위치를 기준으로 해석이 만들어집니다."
      },
      {
        q: "78장과 22장 중 무엇을 고르면 좋나요?",
        a: "처음이라면 메이저 22장으로 시작하는 편이 해석이 명확합니다. 일상의 구체적인 사건까지 보고 싶다면 정통 78장을 고르세요."
      },
      {
        q: "질문은 어떻게 적어야 하나요?",
        a: "기간과 대상을 넣어 구체적으로 적을수록 좋습니다. '올해 운세'보다 '이번 달 안에 이직 서류를 내도 될까'처럼 물어보세요."
      },
      {
        q: "역방향 카드가 나오면 나쁜 건가요?",
        a: "아닙니다. 같은 뜻이 안쪽으로 향하거나 때를 기다리는 상태로 읽습니다. 조심할 지점을 미리 알려 주는 신호로 보시면 됩니다."
      },
      {
        q: "타로 결과를 결정에 그대로 써도 되나요?",
        a: "타로는 생각을 정리하는 도구입니다. 재미와 참고용으로 보고, 돈이나 계약처럼 되돌리기 어려운 결정은 실제 조건과 전문가 조언을 함께 확인해 주세요."
      }
    ],
    related: relatedFor("/tarot")
  },

  {
    path: "/naming",
    navLabel: "AI 작명",
    eyebrow: "성명학 · 사주 오행 작명",
    title: "AI 작명 무료로 이름 짓기 (사주 오행·성명학 이름 3개) | Any1 AI",
    description:
      "성씨와 생년월일시만 넣으면 사주에서 부족한 기운을 채우는 한자 이름 3개와 글자 뜻, 자원오행·수리 4격·음령오행까지 정리해 드립니다. 회원가입 없이 ojust.kr에서 무료 체험으로 확인하세요.",
    keywords:
      "AI 작명, 무료 작명, 이름 짓기, 신생아 이름, 개명, 성명학, 자원오행, 수리 사격, 음령오행, 사주 작명, ojust.kr",
    h1: "사주에 맞는 이름, AI 작명가로 짓기",
    lede:
      "성씨와 생년월일시를 넣으면 사주에서 비어 있는 기운을 채우는 글자를 골라 이름 후보 세 개를 만들어 드립니다. 한자 뜻과 획수, 부르는 소리의 오행까지 한 화면에 정리합니다.",
    badges: ["추천 이름 3개", "자원오행·수리·음령오행", "가입 없이", "재미·참고용"],
    ctaHref: CTA_NAMING,
    ctaLabel: "AI 작명가로 이름 짓기",
    ctaHint: "성씨와 생년월일시만 있으면 됩니다",
    secondaryCta: { href: CTA_SAJU, label: "내 사주 4주부터 먼저 보기" },
    sections: [
      {
        id: "what",
        heading: "작명은 무엇을 맞추는 일인가요",
        paragraphs: [
          "성명학에서는 이름을 셋으로 나누어 봅니다. 사주에서 부족한 기운을 이름의 글자가 채워 주는지(자원오행), 성씨와 이름의 획수를 더한 수리가 길한지(수리 사격), 부르는 소리의 오행이 사주와 부딪히지 않는지(음령오행)입니다.",
          "여기에 성씨와 이어 불렀을 때의 어감, 이름에 담긴 뜻, 읽고 쓰기 편한지를 함께 봅니다. 한 가지 기준만 좋다고 좋은 이름이 되지는 않습니다. 사주에 맞아도 부르기 어려우면 오래 쓰기 힘들고, 소리가 좋아도 사주와 어긋나면 이름의 뜻이 살지 않습니다."
        ],
        bullets: [
          "자원오행 - 글자가 본래 지닌 뜻의 오행(예: 水·氵는 물)으로 사주의 빈 기운을 채웁니다",
          "수리 사격 - 획수를 더해 원격·형격·이격·정격 네 격의 길흉을 봅니다",
          "음령오행 - 첫소리(ㄱ·ㅋ은 목, ㄴ·ㄷ·ㄹ은 화 …)를 오행으로 나누어 소리의 조화를 봅니다",
          "뜻과 어감 - 이름에 담긴 뜻, 성씨와 이어 부를 때의 소리, 쓰기 편함"
        ]
      },
      {
        id: "order",
        heading: "넣는 것과 순서",
        paragraphs: [
          "작명은 사주를 먼저 세우고 그다음 글자를 고르는 순서로 진행됩니다. 앱도 같은 순서로 묻습니다."
        ],
        bullets: [
          "1단계 - 생년월일과 달력 구분(양력·음력)을 넣습니다. 음력 윤달이면 윤달도 표시합니다",
          "2단계 - 태어난 시각을 넣습니다. 모르면 '모름'을 고릅니다",
          "3단계 - 성별과 성씨(한글)를 적습니다. 성씨는 획수 계산에 그대로 쓰입니다",
          "4단계 - 담고 싶은 소망이나 이름 스타일을 한 줄 적습니다 (예: 부유하고 성공적인 인생, 세련된 어감)",
          "5단계 - 추천 이름 세 개를 받고 글자별 오행·획수·소리를 견줘 고릅니다"
        ],
        note:
          "사주 4주는 '정밀 만세력'과 같은 기준(한국 표준시 이력·절입시각)으로 계산합니다. 그래서 같은 생년월일시라면 사주 페이지에서 본 4주와 작명 결과의 4주가 같습니다."
      },
      {
        id: "result",
        heading: "결과 화면에 담기는 것",
        paragraphs: [
          "추천 이름 세 개를 먼저 보여 드리고, 이름을 고르면 그 이름의 글자별 분석이 이어집니다. 화면 구성은 아래와 같습니다."
        ],
        example: {
          caption: "작명 결과 화면 구성 (값은 사람과 이름에 따라 달라집니다)",
          head: ["항목", "보여 드리는 내용"],
          rows: [
            ["사주 요약", "내 4주 팔자와 오행 분포, 강한 기운과 부족한 기운, 채워 줄 오행"],
            ["추천 이름 3개", "한글 이름과 한자, 글자마다의 뜻과 획수"],
            ["자원오행", "글자마다 지닌 오행과 사주의 빈 기운을 채우는지"],
            ["수리 4격", "원격(초년)·형격(청년)·이격(장년)·정격(말년)의 획수와 길흉"],
            ["음령오행", "성과 이름을 이어 불렀을 때 소리의 오행 조화"],
            ["종합 해독", "이름에 담긴 뜻과 축원, 이름을 고를 때의 조언"]
          ]
        },
        note:
          "화면 아래 '인증서 전체복사'를 누르면 추천 이름과 분석이 글자로 복사됩니다. 카톡이나 메모에 붙여 넣어 가족과 함께 볼 수 있습니다."
      },
      {
        id: "situations",
        heading: "이럴 때 씁니다",
        paragraphs: [
          "태어난 아이의 이름을 정할 때가 가장 많지만, 이미 쓰는 이름을 다시 견줘 볼 때도 씁니다."
        ],
        bullets: [
          "신생아 이름 - 출생신고 전에 후보 세 개를 받아 가족과 비교합니다",
          "둘째·셋째 이름 - 형제 이름과 어감이 겹치지 않는지 함께 봅니다",
          "개명 검토 - 새 이름 후보를 받아 마음에 드는지 먼저 확인합니다",
          "이름 후보 좁히기 - 마음에 두던 이름이 사주와 소리에서 어떤지 확인합니다"
        ],
        note:
          "개명은 가족과 상의하고, 실제 개명은 법원의 개명 허가와 기관별 변경 신고 절차를 확인해 진행하세요."
      },
      {
        id: "free",
        heading: "무료로 볼 수 있는 범위",
        paragraphs: [
          "AI 작명가는 전체 서비스 통합 무료 체험 2회 안에서 쓸 수 있습니다. 회원가입과 카드 등록 없이 바로 시작하고, 두 번을 다 쓰면 이용권을 등록해야 이어집니다.",
          "사주 4주만 먼저 확인하고 싶다면 정밀 사주보기도 같은 무료 체험 안에서 볼 수 있고, 오늘의 운세와 2인 궁합은 횟수 제한 없이 무료입니다."
        ],
        note:
          "무료 체험은 기기와 네트워크를 기준으로 셉니다. 이미 두 번을 쓰셨다면 작명 화면에 이용권 안내가 먼저 나옵니다."
      }
    ],
    faq: [
      {
        q: "AI 작명은 무료인가요?",
        a: "전체 서비스 통합 무료 체험 2회 안에서 쓸 수 있습니다. 회원가입과 카드 등록 없이 시작하고, 두 번을 다 쓰면 이용권이 필요합니다. 오늘의 운세와 2인 궁합은 횟수 제한 없이 무료입니다."
      },
      {
        q: "태어난 시각을 모르면 이름을 못 짓나요?",
        a: "아니요. '모름'을 고르면 년·월·일 세 기둥으로 사주를 세우고 이름을 추천합니다. 다만 시주가 빠지면 후반기 운과 자녀 관련 해석의 정밀도는 낮아집니다."
      },
      {
        q: "추천 이름이 마음에 들지 않으면 어떻게 하나요?",
        a: "희망 스타일·소원 입력란을 바꾸어 다시 요청하면 다른 후보를 만들어 드립니다. 다만 다시 요청하면 무료 체험 횟수가 한 번 더 줄어드니, 담고 싶은 것을 구체적으로 적어 주시는 편이 좋습니다."
      },
      {
        q: "한자를 몰라도 고를 수 있나요?",
        a: "네. 이름마다 한글 음과 한자, 글자 뜻과 획수를 함께 보여 드리므로 한자를 몰라도 뜻을 읽고 고를 수 있습니다."
      },
      {
        q: "이름의 좋고 나쁨은 무엇으로 정하나요?",
        a: "사주에서 부족한 오행을 글자가 채워 주는지, 획수 수리가 길한지, 부르는 소리의 오행이 성씨와 조화로운지를 함께 봅니다. 여기에 뜻과 부르기 편함을 더합니다. 어느 하나만 좋다고 좋은 이름이 되지는 않습니다."
      },
      {
        q: "입력한 생년월일과 성씨는 저장되나요?",
        a: "생년월일과 성씨는 다음 방문 때 다시 입력하지 않도록 내 브라우저(기기)에만 저장됩니다. 서버에 쌓아 두지 않으며, 자세한 내용은 개인정보처리방침에서 확인할 수 있습니다."
      },
      {
        q: "결과를 가족에게 보낼 수 있나요?",
        a: "결과 화면의 '인증서 전체복사'를 누르면 추천 이름과 분석이 글자로 복사됩니다. 카톡이나 문자에 붙여 넣어 보내면 받은 사람도 그대로 읽을 수 있습니다."
      }
    ],
    related: relatedFor("/naming"),
    closing: {
      heading: "지금 내 사주로 이름을 지어 보세요",
      body: "성씨와 생년월일시만 있으면 됩니다. 결과는 인증서 형태로 복사해 가족에게 그대로 보낼 수 있습니다."
    }
  },

  {
    path: "/gwansang",
    navLabel: "AI 관상",
    eyebrow: "관상 · 얼굴 풀이",
    title: "AI 관상 보기 무료 (얼굴 사진으로 이목구비·삼정 풀이) | Any1 AI",
    description:
      "얼굴 사진 한 장을 올리면 이마·눈썹·눈·코·입·인중·귀와 골격을 부위별로 풀고, 삼정(초·중·말년)과 성격·재물·직업·건강운을 정리해 드립니다. 가입 없이 ojust.kr에서 무료 체험으로 확인하세요.",
    keywords:
      "AI 관상, 무료 관상, 관상 보기, 얼굴 관상, 이목구비 관상, 삼정, 재백궁, 재물운 관상, ojust.kr",
    h1: "얼굴 사진으로 보는 AI 관상",
    lede:
      "사진 한 장을 올리면 이마부터 턱까지 부위별로 전통 관상의 해석을 정리해 드립니다. 부위마다 점수를 매기고, 성격·재물·직업·건강 네 갈래 총평을 한 화면에 보여 드립니다.",
    badges: ["부위별 상세", "삼정·오관", "사진 한 장", "재미·참고용"],
    ctaHref: CTA_GWANSANG,
    ctaLabel: "내 관상 보기",
    ctaHint: "얼굴이 나온 사진 한 장이면 됩니다",
    secondaryCta: { href: CTA_NAMING, label: "이름 풀이도 함께 보기" },
    sections: [
      {
        id: "what",
        heading: "관상은 무엇을 보나요",
        paragraphs: [
          "관상은 얼굴 생김새에서 타고난 성향과 살아온 방식을 읽는 동양의 오랜 풀이법입니다. 마의상법 같은 전통 문헌에서는 얼굴을 세 구역(삼정)과 다섯 관(오관)으로 나누어 봅니다.",
          "삼정은 이마부터 눈썹까지(상정·초년), 눈썹부터 코끝까지(중정·중년), 인중부터 턱끝까지(하정·말년)입니다. 오관은 눈썹·눈·코·입·귀를 말하고, 여기에 이마와 인중, 골격을 더해 봅니다."
        ],
        bullets: [
          "상정(上停) - 이마: 지성과 학업, 부모·윗사람의 도움",
          "중정(中停) - 눈썹·눈·코: 의지와 주관, 사회 활동, 재물",
          "하정(下停) - 입·인중·턱: 말과 신용, 건강, 자녀와 말년",
          "오관·십이궁 - 부위마다 붙은 이름과 보는 항목이 따로 있습니다"
        ]
      },
      {
        id: "parts",
        heading: "부위별로 보는 것",
        paragraphs: [
          "앱은 아래 부위를 하나씩 따로 풀고, 부위마다 100점 기준 점수를 함께 보여 드립니다. 점수는 그 부위의 생김새가 전통 해석에서 얼마나 고르게 잡혔는지를 나타내는 요약값입니다."
        ],
        example: {
          caption: "부위별 관상에서 보는 것",
          head: ["부위", "전통 이름", "보는 것"],
          rows: [
            ["이마", "상정(上停)", "초년운, 지성, 관록, 부모덕"],
            ["눈썹", "보수궁(保壽宮)", "대인관계, 형제덕, 지혜, 감성"],
            ["눈", "감찰궁(監察官)", "정신과 총명함, 배우자운"],
            ["코", "재백궁(財帛宮)", "재물운, 주관, 자존심, 중년운"],
            ["입", "출납궁(出納官)", "말년운, 소통, 신용, 자녀덕"],
            ["인중", "수명선", "건강과 수명, 후손운, 재물의 흐름"],
            ["귀", "채청관(採聽官)", "지혜, 인품, 장수, 근원적인 건강"],
            ["머리모양", "-", "기질과 재능의 성격, 전체적인 기조"],
            ["골격·턱", "-", "의지력, 인내심, 말년을 받쳐 주는 힘"]
          ]
        }
      },
      {
        id: "how",
        heading: "사진 한 장으로 보는 순서",
        paragraphs: [
          "휴대폰이면 그 자리에서 셀카를 찍고, 컴퓨터면 앨범에서 사진을 고르면 됩니다. 정면·무표정·밝은 곳에서 찍은 사진이 가장 잘 읽힙니다."
        ],
        bullets: [
          "1단계 - '셀카 바로 찍기' 또는 '사진 불러오기'로 얼굴이 나온 사진을 올립니다",
          "2단계 - 풀이를 누르면 이목구비를 부위별로 나누어 해석합니다",
          "3단계 - 결과 화면에서 부위별 상세, 삼정(초·중·말년), 종합 운세 판독 세 탭을 오가며 봅니다",
          "4단계 - 부위를 누르면 그 부위의 해석과 점수, 조언이 이어집니다"
        ],
        note:
          "사진은 관상 풀이를 만드는 요청에만 쓰고 사이트에 쌓아 두지 않습니다. 자세한 처리 기준은 개인정보처리방침을 참고해 주세요."
      },
      {
        id: "result",
        heading: "결과 화면 구성",
        paragraphs: ["결과는 크게 세 갈래로 나옵니다."],
        example: {
          caption: "관상 결과 화면 구성 (값은 사람과 사진에 따라 달라집니다)",
          head: ["탭", "보여 드리는 내용"],
          rows: [
            ["부위별 상세 분석", "이마·눈썹·눈·코·입·인중·귀·머리모양·골격 아홉 곳의 해석과 점수"],
            ["삼정 해독", "상정(초년)·중정(중년)·하정(말년) 구역별 기운과 등급"],
            ["종합 운세 판독", "성격, 재물운, 직업운, 건강운 네 갈래와 한 줄 총평"]
          ]
        },
        note:
          "같은 얼굴이라도 사진의 빛과 각도에 따라 점수가 달라질 수 있습니다. 한 장의 결과보다 여러 각도에서 찍은 사진으로 두세 번 견줘 보시면 차이를 이해하기 쉽습니다."
      },
      {
        id: "photo-tips",
        heading: "사진을 찍을 때 이렇게",
        paragraphs: [
          "관상은 빛과 각도에 따라 다르게 보입니다. 같은 얼굴이라도 그림자가 지면 코나 광대가 달라 보입니다."
        ],
        bullets: [
          "정면을 보고 턱을 살짝 당긴 자세",
          "무표정이나 아주 약한 미소 - 크게 웃으면 눈과 입 모양이 달라집니다",
          "창가처럼 빛이 얼굴에 고르게 드는 곳 - 역광은 피합니다",
          "앞머리는 올리고 안경·마스크·모자는 벗습니다",
          "필터와 보정은 끄고 원본 그대로"
        ]
      },
      {
        id: "free",
        heading: "무료로 볼 수 있는 범위",
        paragraphs: [
          "AI 관상 보기는 전체 서비스 통합 무료 체험 2회 안에서 쓸 수 있습니다. 회원가입과 카드 등록 없이 바로 시작하고, 두 번을 다 쓰면 이용권을 등록해야 이어집니다.",
          "관상은 재미와 참고용으로 보시고, 사람을 판단하거나 건강을 진단하는 데 쓰지는 마세요. 몸이 불편하면 병원 진료를 먼저 받으시는 것이 맞습니다."
        ],
        note:
          "무료 체험은 기기와 네트워크를 기준으로 셉니다. 같은 무료 체험을 AI 작명가나 정밀 사주보기에 먼저 쓰셨다면 남은 횟수 안에서 볼 수 있습니다."
      }
    ],
    faq: [
      {
        q: "AI 관상은 무료인가요?",
        a: "전체 서비스 통합 무료 체험 2회 안에서 쓸 수 있습니다. 회원가입과 카드 등록 없이 시작하고, 두 번을 다 쓰면 이용권이 필요합니다. 오늘의 운세와 2인 궁합은 횟수 제한 없이 무료입니다."
      },
      {
        q: "사진 없이 글로만 물어도 되나요?",
        a: "얼굴 사진을 올리면 이목구비를 부위별로 나눈 정밀 풀이가 나옵니다. 사진 없이 관상에 대한 일반적인 이야기를 글로 묻는 것도 되지만, 그때는 내 얼굴에 맞춘 풀이는 아닙니다."
      },
      {
        q: "얼굴 사진은 어디에 저장되나요?",
        a: "사진은 관상 풀이를 만드는 요청에만 쓰고 사이트에 갤러리처럼 쌓아 두지 않습니다. 처리 기준은 개인정보처리방침에서 확인할 수 있습니다."
      },
      {
        q: "점수가 낮게 나오면 나쁜 얼굴인가요?",
        a: "아닙니다. 점수는 부위별 생김새를 한눈에 비교하려고 만든 요약값입니다. 관상에서는 한 부위가 약하면 다른 부위가 채워 주는 식으로 함께 봅니다. 낮은 점수는 '이런 점을 조심하면 좋다'는 안내로 읽으시면 됩니다."
      },
      {
        q: "관상과 사주는 어떻게 다른가요?",
        a: "사주는 태어난 연·월·일·시로 세우는 틀이고, 관상은 지금 얼굴에 드러난 생김새를 봅니다. 타고난 바탕은 사주로, 지금의 인상과 습관은 관상으로 보는 셈이라 함께 보면 서로를 설명해 줍니다."
      },
      {
        q: "결과를 다시 볼 수 있나요?",
        a: "관상 결과는 화면을 닫으면 사라집니다. 다시 보려면 같은 사진으로 한 번 더 요청해야 하며, 이때 무료 체험 횟수가 한 번 줄어듭니다. 꼭 남기고 싶은 내용은 화면을 캡처해 두세요."
      }
    ],
    related: relatedFor("/gwansang"),
    closing: {
      heading: "지금 내 얼굴로 관상을 보세요",
      body: "얼굴이 나온 사진 한 장이면 됩니다. 휴대폰이면 그 자리에서 셀카로 찍어 바로 볼 수 있습니다."
    }
  },

  {
    path: "/2027",
    navLabel: "2027 신년운세",
    eyebrow: "2027 신년운세 · 정미년",
    title: "2027년 신년운세 무료로 미리 보기 (정미년 붉은 양의 해) | Any1 AI",
    description:
      "2027년은 정미년(丁未年), 붉은 양의 해입니다. 내 사주에 2027년 세운이 어떻게 들어오는지 생년월일만으로 미리 확인하고, 새해 준비 항목을 정리해 보세요.",
    keywords:
      "2027년 운세, 2027 신년운세, 정미년, 붉은 양, 2027 띠별 운세, 세운, 신년운세 무료, ojust.kr",
    h1: "2027년 신년운세, 미리 확인하는 법",
    lede:
      "2026년 병오년이 저물고 2027년 정미년이 다가옵니다. 내 사주에 새해의 세운이 어떻게 들어오는지 미리 계산해 두면, 연초에 몰리는 결정을 조금 더 차분하게 정할 수 있습니다.",
    badges: ["정미년(丁未年)", "세운 기준", "가입 없이", "재미·참고용"],
    ctaHref: CTA_SAJU,
    ctaLabel: "2027년 내 세운 보기",
    ctaHint: "생년월일만 넣으면 새해 흐름이 나옵니다",
    secondaryCta: { href: CTA_AUTO_REPORT, label: "2026~2027 리포트로 보기" },
    sections: [
      {
        id: "year-2027",
        heading: "2027년은 정미년, 붉은 양의 해",
        paragraphs: [
          "2027년의 간지는 정미(丁未)입니다. 천간의 정(丁)은 음의 불, 붉은색을 뜻하고 지지의 미(未)는 양(羊)입니다. 그래서 2027년을 '붉은 양의 해'라고 부릅니다.",
          "달력으로는 1월 1일부터 2027년이지만, 사주에서는 입춘(2027년 2월 4일)부터 새해의 기운이 시작됩니다. 그래서 1월 초에 사주를 보면 아직 2026년 병오년의 세운으로 계산됩니다."
        ]
      },
      {
        id: "how",
        heading: "신년운세는 무엇으로 보나요",
        paragraphs: [
          "신년운세는 새해의 세운(歲運)이 내 사주의 일간·일지와 어떤 관계를 맺는지로 봅니다. 여기에 현재 지나고 있는 대운(大運)을 겹쳐 보면 '올해가 큰 흐름에서 어디쯤인지'가 보입니다.",
          "세운은 해마다 바뀌고 대운은 10년마다 바뀝니다. 그래서 같은 해라도 사람마다, 심지어 같은 해에 태어난 사람이라도 생일과 시각에 따라 결과가 달라집니다."
        ],
        bullets: [
          "내 일간과 2027년 정(丁)의 관계 - 재물·직업·관계 중 어디에 힘이 실리는지",
          "내 일지와 미(未)의 관계 - 합이면 순조, 충이면 조정이 필요한 지점",
          "현재 대운과의 겹침 - 큰 흐름의 어느 구간에 있는지",
          "삼재·역마 같은 전통적인 주의 신호 확인"
        ]
      },
      {
        id: "checklist",
        heading: "2027년을 앞두고 미리 정리해 둘 것",
        paragraphs: [
          "신년운세는 '무슨 일이 일어난다'를 맞히는 것보다, 새해에 무엇을 준비할지 정하는 데 쓰는 편이 실용적입니다. 아래 네 가지를 미리 적어 두면 연초에 시간을 아낄 수 있습니다."
        ],
        example: {
          caption: "2027년 준비 체크리스트",
          head: ["분야", "미리 정해 둘 것"],
          rows: [
            ["돈", "올해 늘릴 수입원 한 가지와 줄일 지출 한 가지"],
            ["일", "새로 시작할 일과 정리할 일을 각각 하나씩"],
            ["관계", "연락이 끊긴 사람에게 먼저 건넬 인사 한 번"],
            ["건강", "무리하기 쉬운 달을 피해 잡아 둘 휴식 일정"]
          ]
        }
      },
      {
        id: "when",
        heading: "언제 보면 좋을까요",
        paragraphs: [
          "12월은 신년운세 검색이 가장 몰리는 때입니다. 미리 봐 두면 연말 정리와 새해 계획을 함께 세울 수 있습니다. 오늘 기준으로 달력상 2027년 1월 1일까지 {{DDAY_NEWYEAR}}, 사주 기준 새해인 입춘(2027년 2월 4일)까지 {{DDAY_IPCHUN}} 남았습니다.",
          "정확한 새해 기운은 입춘(2027년 2월 4일)을 기준으로 바뀌므로, 12월에 본 결과와 2027년 2월 이후에 본 결과의 세운은 다를 수 있습니다. 두 번 다 확인해 보면 흐름이 더 분명해집니다."
        ],
        note:
          "2027년 신년운세는 정밀 사주 화면의 세운 표와 AI 사주 자동 리포트에서 확인할 수 있습니다. 정밀 사주는 통합 무료 체험 2회까지 무료입니다."
      }
    ],
    faq: [
      {
        q: "2027년은 무슨 띠인가요?",
        a: "2027년은 정미년(丁未年)으로 양(羊)띠 해입니다. 천간 정(丁)이 붉은색을 뜻해 '붉은 양의 해'라고도 부릅니다."
      },
      {
        q: "신년운세는 1월 1일부터 2027년인가요?",
        a: "달력으로는 1월 1일이 맞지만 사주에서는 입춘(2027년 2월 4일)부터 새해 기운이 시작됩니다. 그래서 1월 초에 보면 아직 2026년 병오년 세운으로 계산됩니다."
      },
      {
        q: "2027년 운세는 무료로 볼 수 있나요?",
        a: "정밀 사주 화면에서 2027년 세운을 볼 수 있고, 통합 무료 체험 2회까지 무료입니다. 오늘의 운세와 2인 궁합은 횟수 제한 없이 무료입니다."
      },
      {
        q: "세운과 대운은 무엇이 다른가요?",
        a: "대운은 10년 단위로 바뀌는 큰 흐름이고, 세운은 해마다 바뀌는 그해의 기운입니다. 대운이 배경이라면 세운은 그 위로 지나가는 날씨에 가깝습니다."
      },
      {
        q: "띠별 신년운세와 무엇이 다른가요?",
        a: "띠별 운세는 태어난 해 하나로 열두 갈래만 나눕니다. 이 서비스는 생년월일시로 만든 내 사주 전체와 2027년 세운의 관계를 보기 때문에 같은 띠라도 결과가 다릅니다."
      },
      {
        q: "2027년 운세로 큰 결정을 해도 될까요?",
        a: "운세는 판단을 돕는 참고자료입니다. 투자·계약·이직 같은 결정은 실제 조건과 일정을 함께 검토하고, 재미와 참고용으로 활용해 주세요."
      }
    ],
    related: relatedFor("/2027")
  }
];

export const LANDING_PATHS = LANDING_PAGES.map((page) => page.path);

export function getLandingPage(requestPath: string): LandingPage | undefined {
  const normalized = normalizeLandingPath(requestPath);
  return LANDING_PAGES.find((page) => page.path === normalized);
}

export function normalizeLandingPath(requestPath: string): string {
  const raw = String(requestPath || "/").split("?")[0].split("#")[0];
  const trimmed = raw.replace(/\/+$/, "");
  return (trimmed || "/").toLowerCase();
}

/* ------------------------------------------------------------------ */
/* 렌더링                                                              */
/* ------------------------------------------------------------------ */

const esc = (value: string): string =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function toKstClock(now: Date): Date {
  return new Date(now.getTime() + KST_OFFSET_MS);
}

function kstDateParts(now: Date): { year: number; month: number; day: number; weekday: string } {
  const kst = toKstClock(now);
  const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
  return {
    year: kst.getUTCFullYear(),
    month: kst.getUTCMonth() + 1,
    day: kst.getUTCDate(),
    weekday: weekdays[kst.getUTCDay()]
  };
}

/** 오늘(KST) 자정 기준으로 target까지 남은 일수 */
function daysUntil(target: { year: number; month: number; day: number }, now: Date): number {
  const kst = toKstClock(now);
  const todayUtc = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate());
  const targetUtc = Date.UTC(target.year, target.month - 1, target.day);
  return Math.round((targetUtc - todayUtc) / DAY_MS);
}

function applyTokens(text: string, now: Date): string {
  if (!text || text.indexOf("{{") === -1) return text;
  const { year, month, day, weekday } = kstDateParts(now);
  const todayLabel = `${year}년 ${month}월 ${day}일 ${weekday}요일`;
  const ddayNewYear = Math.max(0, daysUntil({ year: 2027, month: 1, day: 1 }, now));
  const ddayIpchun = Math.max(0, daysUntil({ year: 2027, month: 2, day: 4 }, now));
  return text
    .replace(/\{\{TODAY_KR\}\}/g, todayLabel)
    .replace(/\{\{DDAY_NEWYEAR\}\}/g, `D-${ddayNewYear}`)
    .replace(/\{\{DDAY_IPCHUN\}\}/g, `D-${ddayIpchun}`);
}

const BASE_CSS = `
:root{
  --bg:#070D19;--bg-soft:#0B1426;--panel:#0E1A33;--line:#1E2B45;
  --gold:#E6C26D;--gold-soft:rgba(230,194,109,.35);--pink:#F9A8D4;
  --text:#E9F0FA;--muted:#A7B6CC;--muted-2:#8496B0;
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{
  margin:0;color:var(--text);font-size:16px;line-height:1.8;word-break:keep-all;
  font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Helvetica Neue",Arial,sans-serif;
  background:
    radial-gradient(1100px 520px at 50% -10%,rgba(230,194,109,.13),transparent 62%),
    radial-gradient(800px 420px at 92% 12%,rgba(249,168,212,.07),transparent 60%),
    var(--bg);
}
a{color:var(--gold);text-decoration:none}
a:hover{text-decoration:underline}
.wrap{max-width:820px;margin:0 auto;padding:0 20px}
.site-header{
  position:sticky;top:0;z-index:20;backdrop-filter:blur(10px);
  background:rgba(7,13,25,.82);border-bottom:1px solid var(--line);
}
.site-header .bar{max-width:1040px;margin:0 auto;padding:12px 20px;display:flex;align-items:center;gap:14px}
.brand{display:flex;align-items:center;gap:9px;font-weight:900;color:#fff;letter-spacing:-.02em;font-size:16px}
.brand .mark{width:26px;height:26px;border-radius:9px;background:linear-gradient(140deg,#E6C26D,#B9873A);color:#101828;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:900}
.brand .dim{color:var(--muted-2);font-weight:700;font-size:12px}
.site-nav{display:flex;gap:14px;margin-left:auto;font-size:13px;font-weight:700;color:var(--muted)}
.site-nav a{color:var(--muted)}
.site-nav a:hover{color:var(--gold);text-decoration:none}
.site-nav a.on{color:var(--gold)}
.header-cta{display:inline-flex;align-items:center;gap:6px;background:var(--gold);color:#101828 !important;font-weight:900;font-size:13px;padding:9px 14px;border-radius:10px;white-space:nowrap}
.header-cta:hover{background:#f3d68c;text-decoration:none}
.hero{padding:38px 0 10px}
.eyebrow{display:inline-block;margin:0 0 14px;padding:6px 12px;border-radius:999px;border:1px solid var(--gold-soft);background:rgba(230,194,109,.09);color:var(--gold);font-size:12px;font-weight:800;letter-spacing:.02em}
h1{margin:0 0 16px;font-size:clamp(27px,5.2vw,40px);line-height:1.32;letter-spacing:-.03em;font-weight:900;color:#fff}
.lede{margin:0;color:#C7D4E6;font-size:clamp(15px,2.4vw,17px)}
.badges{list-style:none;display:flex;flex-wrap:wrap;gap:8px;margin:20px 0 0;padding:0}
.badges li{font-size:12px;font-weight:700;color:#D7E2F2;background:var(--bg-soft);border:1px solid var(--line);border-radius:999px;padding:6px 12px}
.cta-card{
  margin:26px 0 10px;padding:20px;border-radius:16px;border:1px solid var(--gold-soft);
  background:linear-gradient(135deg,rgba(230,194,109,.14),rgba(14,26,51,.7) 55%,rgba(7,13,25,.9));
}
.btn{
  display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;
  background:var(--gold);color:#101828;font-weight:900;font-size:16px;
  padding:15px 20px;border-radius:12px;border:0;cursor:pointer;
}
.btn:hover{background:#f3d68c;text-decoration:none}
.cta-hint{margin:10px 0 0;font-size:12.5px;color:var(--muted);text-align:center;font-weight:700}
.cta-sub{display:inline-block;margin-top:12px;font-size:13px;font-weight:800}
.updated{margin:16px 0 0;font-size:12px;color:var(--muted-2);font-weight:700}
main section.block{padding:30px 0;border-top:1px solid var(--line)}
main section.block:first-of-type{border-top:0}
h2{margin:0 0 14px;font-size:clamp(19px,3.4vw,23px);line-height:1.4;letter-spacing:-.02em;font-weight:900;color:#fff;padding-left:13px;border-left:4px solid var(--gold);border-radius:2px}
.block p{margin:0 0 14px;color:#C7D4E6}
.block p:last-child{margin-bottom:0}
ul.ticks{list-style:none;margin:4px 0 16px;padding:0}
ul.ticks li{position:relative;margin:0 0 9px;padding-left:22px;color:#C7D4E6}
ul.ticks li::before{content:"";position:absolute;left:2px;top:11px;width:7px;height:7px;border-radius:2px;background:var(--gold);transform:rotate(45deg)}
.table-wrap{margin:16px 0 10px;overflow-x:auto;border:1px solid var(--line);border-radius:14px;background:var(--bg-soft)}
table{width:100%;border-collapse:collapse;font-size:14px;min-width:460px}
caption{caption-side:top;text-align:left;padding:12px 14px 0;font-size:12.5px;color:var(--muted-2);font-weight:700}
th,td{padding:11px 14px;text-align:left;border-bottom:1px solid var(--line);vertical-align:top}
th{background:var(--panel);color:var(--gold);font-weight:800;font-size:13px;white-space:nowrap}
td{color:#D3DEEC}
tr:last-child td{border-bottom:0}
.note{margin:14px 0 0;padding:12px 14px;border-radius:12px;border:1px solid rgba(230,194,109,.28);background:rgba(230,194,109,.07);color:#DCE5F2;font-size:13.5px}
.faq-list{margin:6px 0 0;display:grid;gap:10px}
details{border:1px solid var(--line);border-radius:12px;background:var(--bg-soft);padding:2px 2px}
summary{cursor:pointer;list-style:none;padding:14px 16px;font-weight:800;font-size:15px;color:#fff;display:flex;gap:10px;align-items:flex-start}
summary::-webkit-details-marker{display:none}
summary::before{content:"Q";flex:0 0 auto;width:20px;height:20px;border-radius:6px;background:rgba(230,194,109,.16);color:var(--gold);font-size:12px;font-weight:900;display:flex;align-items:center;justify-content:center;margin-top:2px}
details[open] summary{border-bottom:1px solid var(--line)}
details p{margin:0;padding:13px 16px 15px 46px;color:#C7D4E6;font-size:14.5px}
.related{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:8px 0 0}
.related a{display:block;padding:14px;border:1px solid var(--line);border-radius:12px;background:var(--bg-soft)}
.related a:hover{border-color:var(--gold-soft);text-decoration:none}
.related strong{display:block;color:#fff;font-size:14.5px}
.related span{display:block;color:var(--muted-2);font-size:12.5px;margin-top:2px}
.site-footer{border-top:1px solid var(--line);margin-top:30px;padding:26px 0 40px;background:rgba(7,13,25,.6)}
.site-footer p{margin:0 0 8px;font-size:12.5px;color:var(--muted-2);line-height:1.7}
.site-footer a{font-weight:700}
.footer-links{display:flex;flex-wrap:wrap;gap:14px;margin:14px 0 0;font-size:12.5px}
@media (max-width:720px){
  .site-nav{display:none}
  .related{grid-template-columns:1fr}
  .cta-card{padding:16px}
  details p{padding-left:16px}
}
@media (min-width:721px) and (max-width:960px){
  .brand .dim{display:none}
  .site-nav{gap:10px;font-size:12px}
  .header-cta{padding:8px 11px;font-size:12px}
}
@media (prefers-reduced-motion:reduce){*{transition:none !important;animation:none !important}}
`;

function renderJsonLd(page: LandingPage, canonical: string, siteUrl: string, now: Date): string {
  const title = applyTokens(page.title, now);
  const description = applyTokens(page.description, now);
  const payload = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: `${siteUrl}/`,
        name: "Any1 AI",
        alternateName: "애니원 AI 사주 만세력",
        inLanguage: "ko-KR",
        publisher: { "@id": `${siteUrl}/#organization` }
      },
      {
        "@type": "Organization",
        "@id": `${siteUrl}/#organization`,
        name: "Any1 AI",
        url: `${siteUrl}/`,
        logo: `${siteUrl}/pwa-512x512.png`,
        email: "tolgate3803@gmail.com"
      },
      {
        "@type": "WebApplication",
        "@id": `${siteUrl}/#app`,
        name: "Any1 AI",
        url: `${siteUrl}/`,
        applicationCategory: "LifestyleApplication",
        operatingSystem: "Web, Android",
        inLanguage: "ko",
        description:
          "한국 표준시 기반 정밀 만세력 사주, 오늘의 운세, 2인 궁합, 타로와 AI 작명·관상을 무료로 볼 수 있는 웹 플랫폼입니다.",
        offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" }
      },
      {
        "@type": "WebPage",
        "@id": `${canonical}#webpage`,
        url: canonical,
        name: title,
        description,
        inLanguage: "ko-KR",
        isPartOf: { "@id": `${siteUrl}/#website` },
        primaryImageOfPage: { "@type": "ImageObject", url: `${siteUrl}/og-banner-2027.jpg?v=20261213` },
        about: { "@id": `${siteUrl}/#app` },
        breadcrumb: { "@id": `${canonical}#breadcrumb` }
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "홈", item: `${siteUrl}/` },
          { "@type": "ListItem", position: 2, name: page.navLabel, item: canonical }
        ]
      },
      {
        "@type": "FAQPage",
        "@id": `${canonical}#faq`,
        mainEntity: page.faq.map((item) => ({
          "@type": "Question",
          name: applyTokens(item.q, now),
          acceptedAnswer: { "@type": "Answer", text: applyTokens(item.a, now) }
        }))
      }
    ]
  };
  return JSON.stringify(payload).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

function renderHead(page: LandingPage, canonical: string, siteUrl: string, now: Date, noindex: boolean): string {
  const title = esc(applyTokens(page.title, now));
  const description = esc(applyTokens(page.description, now));
  const image = `${siteUrl}/og-banner-2027.jpg?v=20261213`;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<title>${title}</title>
<meta name="description" content="${description}" />
<meta name="keywords" content="${esc(page.keywords)}" />
<meta name="robots" content="${noindex ? "noindex, follow" : "index, follow, max-image-preview:large, max-snippet:-1"}" />
<meta name="theme-color" content="#070D19" />
<link rel="canonical" href="${esc(canonical)}" />
<link rel="alternate" hreflang="ko-KR" href="${esc(canonical)}" />
<meta property="og:type" content="article" />
<meta property="og:locale" content="ko_KR" />
<meta property="og:site_name" content="Any1 AI" />
<meta property="og:url" content="${esc(canonical)}" />
<meta property="og:title" content="${title}" />
<meta property="og:description" content="${description}" />
<meta property="og:image" content="${esc(image)}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="2027 신년운세 무료 AI 사주 · ojust.kr" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${title}" />
<meta name="twitter:description" content="${description}" />
<meta name="twitter:image" content="${esc(image)}" />
<link rel="icon" type="image/png" sizes="512x512" href="/pwa-512x512.png?v=8" />
<link rel="icon" type="image/png" sizes="192x192" href="/pwa-192x192.png?v=8" />
<link rel="shortcut icon" href="/favicon.png?v=8" />
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=8" />
<script type="application/ld+json">
${noindex ? "" : renderJsonLd(page, canonical, siteUrl, now)}
</script>
<style>${BASE_CSS}</style>
</head>`;
}

function renderHeader(page: LandingPage, now: Date): string {
  const nav = LANDING_PAGES.map(
    (item) =>
      `<a href="${esc(item.path)}"${item.path === page.path ? ' class="on"' : ""}>${esc(item.navLabel)}</a>`
  ).join("");
  return `<header class="site-header">
  <div class="bar">
    <a class="brand" href="/"><span class="mark">A1</span>ANY1 AI<span class="dim">ojust.kr</span></a>
    <nav class="site-nav" aria-label="주요 페이지">${nav}</nav>
    <a class="header-cta" href="${esc(page.ctaHref)}">무료로 보기</a>
  </div>
</header>`;
}

function renderFooter(page: LandingPage, now: Date): string {
  const links = LANDING_PAGES.filter((item) => item.path !== page.path)
    .map((item) => `<a href="${esc(item.path)}">${esc(item.navLabel)}</a>`)
    .join("");
  return `<footer class="site-footer">
  <div class="wrap">
    <p><strong style="color:#C7D4E6">Any1 AI (ojust.kr)</strong> · 한국 표준시 기반 만세력 사주·오늘의 운세·2인 궁합·타로·AI 작명·관상</p>
    <p>이 페이지의 풀이는 전통 만세력·사주와 관상 이론을 바탕으로 한 <strong>재미와 참고용</strong> 정보이며, 의료·법률·투자 등 전문적인 판단을 대신하지 않습니다.</p>
    <p>문의: tolgate3803@gmail.com</p>
    <div class="footer-links">
      <a href="/">홈</a>
      ${links}
      <a href="/privacy.html">개인정보처리방침</a>
      <a href="/terms.html">이용약관·환불안내</a>
    </div>
    <p style="margin-top:16px">업데이트: ${esc(applyTokens("{{TODAY_KR}}", now))}</p>
  </div>
</footer>`;
}

function renderExample(example: LandingExample, now: Date): string {
  const head = example.head.map((cell) => `<th scope="col">${esc(cell)}</th>`).join("");
  const rows = example.rows
    .map((row) => {
      const cells = row
        .map((cell, index) =>
          index === 0 ? `<th scope="row">${esc(cell)}</th>` : `<td>${esc(cell)}</td>`
        )
        .join("");
      return `<tr>${cells}</tr>`;
    })
    .join("");
  return `<div class="table-wrap">
  <table>
    <caption>${esc(applyTokens(example.caption, now))}</caption>
    <thead><tr>${head}</tr></thead>
    <tbody>${rows}</tbody>
  </table>
</div>`;
}

/** 검색 유입용 랜딩 페이지 HTML을 만듭니다. */
export function renderLandingPageHtml(page: LandingPage, siteUrl: string, now: Date = new Date()): string {
  const base = siteUrl.replace(/\/+$/, "");
  const canonical = `${base}${page.path}`;

  const sections = page.sections
    .map((section) => {
      const paragraphs = section.paragraphs.map((text) => `<p>${esc(applyTokens(text, now))}</p>`).join("");
      const bullets = section.bullets?.length
        ? `<ul class="ticks">${section.bullets
            .map((item) => `<li>${esc(applyTokens(item, now))}</li>`)
            .join("")}</ul>`
        : "";
      const example = section.example ? renderExample(section.example, now) : "";
      const note = section.note ? `<p class="note">${esc(applyTokens(section.note, now))}</p>` : "";
      return `<section class="block" id="${esc(section.id)}">
  <h2>${esc(applyTokens(section.heading, now))}</h2>
  ${paragraphs}
  ${bullets}
  ${example}
  ${note}
</section>`;
    })
    .join("\n");

  const faq = page.faq
    .map(
      (item) => `<details>
  <summary>${esc(applyTokens(item.q, now))}</summary>
  <p>${esc(applyTokens(item.a, now))}</p>
</details>`
    )
    .join("\n");

  const related = page.related
    .map(
      (item) =>
        `<a href="${esc(item.path)}"><strong>${esc(item.label)}</strong><span>${esc(item.note)}</span></a>`
    )
    .join("\n");

  const secondary = page.secondaryCta
    ? `<div><a class="cta-sub" href="${esc(page.secondaryCta.href)}">${esc(page.secondaryCta.label)} →</a></div>`
    : "";

  const badges = page.badges.map((badge) => `<li>${esc(badge)}</li>`).join("");

  return `${renderHead(page, canonical, base, now, false)}
<body>
${renderHeader(page, now)}
<main class="wrap">
  <section class="hero">
    <p class="eyebrow">${esc(page.eyebrow)}</p>
    <h1>${esc(applyTokens(page.h1, now))}</h1>
    <p class="lede">${esc(applyTokens(page.lede, now))}</p>
    <ul class="badges">${badges}</ul>
    <div class="cta-card">
      <a class="btn" href="${esc(page.ctaHref)}">${esc(page.ctaLabel)}</a>
      <p class="cta-hint">${esc(page.ctaHint)}</p>
      ${secondary}
    </div>
    <p class="updated">업데이트 ${esc(applyTokens("{{TODAY_KR}}", now))} · 회원가입 없이 무료로 시작</p>
  </section>
${sections}
  <section class="block" id="faq">
    <h2>자주 묻는 질문</h2>
    <div class="faq-list">
${faq}
    </div>
  </section>
  <section class="block" id="cta">
    <h2>${esc(applyTokens(page.closing?.heading ?? "지금 내 사주로 바로 확인해 보세요", now))}</h2>
    <p>${esc(applyTokens(page.closing?.body ?? "생년월일만 넣으면 됩니다. 휴대폰에서 지금 바로 열 수 있고, 결과는 카톡으로 보낼 수도 있습니다.", now))}</p>
    <div class="cta-card">
      <a class="btn" href="${esc(page.ctaHref)}">${esc(page.ctaLabel)}</a>
      <p class="cta-hint">${esc(page.ctaHint)}</p>
    </div>
  </section>
  <section class="block" id="related">
    <h2>함께 보면 좋은 페이지</h2>
    <div class="related">
${related}
    </div>
  </section>
</main>
${renderFooter(page, now)}
</body>
</html>`;
}

/** 없는 주소(404) 응답용 페이지. 검색엔진에는 noindex로 알립니다. */
export function renderNotFoundHtml(siteUrl: string, requestedPath: string, now: Date = new Date()): string {
  const base = siteUrl.replace(/\/+$/, "");
  const safePath = requestedPath.length > 120 ? `${requestedPath.slice(0, 120)}…` : requestedPath;
  const page: LandingPage = {
    path: "/404",
    navLabel: "페이지 안내",
    eyebrow: "404",
    title: "페이지를 찾을 수 없습니다 | Any1 AI",
    description: "요청하신 주소의 페이지가 없습니다. Any1 AI의 사주·운세·궁합·타로 페이지로 이동해 주세요.",
    keywords: "Any1 AI, ojust.kr",
    h1: "페이지를 찾을 수 없습니다",
    lede: "주소가 바뀌었거나 잘못 입력되었습니다. 아래에서 원하시는 페이지로 바로 이동하세요.",
    badges: [],
    ctaHref: "/",
    ctaLabel: "홈으로 가기",
    ctaHint: "ojust.kr 첫 화면으로 이동합니다",
    sections: [],
    faq: [],
    related: LANDING_PAGES.map((item) => ({
      path: item.path,
      label: item.navLabel,
      note: item.eyebrow
    }))
  };

  const related = page.related
    .map(
      (item) =>
        `<a href="${esc(item.path)}"><strong>${esc(item.label)}</strong><span>${esc(item.note)}</span></a>`
    )
    .join("\n");

  return `${renderHead(page, `${base}/404`, base, now, true)}
<body>
${renderHeader(page, now)}
<main class="wrap">
  <section class="hero">
    <p class="eyebrow">404 · 페이지 없음</p>
    <h1>페이지를 찾을 수 없습니다</h1>
    <p class="lede">요청하신 주소(<code style="color:#E6C26D">${esc(safePath)}</code>)에 해당하는 페이지가 없습니다. 아래에서 원하시는 페이지로 이동해 주세요.</p>
    <div class="cta-card">
      <a class="btn" href="/">홈으로 가기</a>
      <p class="cta-hint">ojust.kr 첫 화면으로 이동합니다</p>
    </div>
  </section>
  <section class="block" id="related">
    <h2>이런 페이지는 어떠세요</h2>
    <div class="related">
${related}
    </div>
  </section>
</main>
${renderFooter(page, now)}
</body>
</html>`;
}

export function renderSitemap(siteUrl: string, now: Date = new Date()): string {
  const base = siteUrl.replace(/\/+$/, "");
  const today = toKstClock(now).toISOString().slice(0, 10);
  const entries: Array<{ loc: string; changefreq: string; priority: string }> = [
    { loc: `${base}/`, changefreq: "daily", priority: "1.0" },
    { loc: `${base}/today`, changefreq: "daily", priority: "0.9" },
    { loc: `${base}/saju`, changefreq: "weekly", priority: "0.9" },
    { loc: `${base}/2027`, changefreq: "weekly", priority: "0.9" },
    { loc: `${base}/compat`, changefreq: "weekly", priority: "0.85" },
    { loc: `${base}/tarot`, changefreq: "weekly", priority: "0.85" },
    { loc: `${base}/naming`, changefreq: "weekly", priority: "0.85" },
    { loc: `${base}/gwansang`, changefreq: "weekly", priority: "0.85" },
    { loc: `${base}/shorts`, changefreq: "weekly", priority: "0.8" },
    { loc: `${base}/privacy`, changefreq: "monthly", priority: "0.4" },
    { loc: `${base}/terms.html`, changefreq: "monthly", priority: "0.4" }
  ];
  const urlNodes = entries
    .map(
      (entry) =>
        `  <url>\n    <loc>${esc(entry.loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlNodes}\n</urlset>\n`;
}

/** ?feature=… 쿼리 주소가 가리켜야 할 대표(정규) 경로 */
export const FEATURE_CANONICAL_PATHS: Record<string, string> = {
  "daily-fortune": "/today",
  "daily-fortune-compat": "/compat",
  saju: "/saju",
  tarot: "/tarot",
  naming: "/naming",
  face: "/gwansang"
};
