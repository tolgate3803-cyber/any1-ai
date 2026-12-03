export type TarotArcana = 'major' | 'minor';
export type TarotSuit = 'major' | 'wands' | 'cups' | 'swords' | 'pentacles';

export interface TarotCardData {
  id: string;
  numberLabel: string;
  arcana: TarotArcana;
  suit: TarotSuit;
  nameKo: string;
  nameEn: string;
  elementKo: string;
  symbolHint: string;
  uprightKeywords: [string, string, string];
  reversedKeywords: [string, string, string];
  easyOneLinerUpright: string;
  easyOneLinerReversed: string;
  uprightMeaning: string;
  reversedMeaning: string;
  loveAdvice: string;
  moneyAdvice: string;
  workAdvice: string;
  todayAction: string;
}

export interface TarotSpreadOption {
  id: 'one' | 'three' | 'love3' | 'choice3';
  name: string;
  badge: string;
  cardCount: number;
  summary: string;
  positions: { title: string; hint: string }[];
}

export interface TarotTopicOption {
  id: 'today' | 'love' | 'work' | 'money' | 'choice';
  label: string;
  shortDesc: string;
  examples: string[];
}

export const TAROT_TOPICS: TarotTopicOption[] = [
  {
    id: 'today',
    label: '오늘의 운세',
    shortDesc: '오늘 하루 기운과 조심할 점',
    examples: [
      '오늘 하루 내가 가장 신경 쓰면 좋은 포인트는 무엇일까요?',
      '이번 주 전체적인 흐름과 기분 좋은 소식이 있을까요?',
      '오늘 나에게 꼭 필요한 한 마디 조언을 들려주세요.'
    ]
  },
  {
    id: 'love',
    label: '연애 · 속마음',
    shortDesc: '썸·연인·재회·대인관계',
    examples: [
      '지금 호감이 있는 상대는 나를 어떻게 생각하고 있을까요?',
      '요즘 연락이 뜸한 그 사람과의 관계, 앞으로 어떻게 될까요?',
      '좋은 인연을 만나기 위해 내가 바꾸면 좋을 태도는 무엇일까요?'
    ]
  },
  {
    id: 'work',
    label: '직장 · 진로',
    shortDesc: '이직·취업·시험·업무',
    examples: [
      '지금 다니는 직장을 계속 다닐지, 이직을 준비할지 고민이에요.',
      '준비하고 있는 시험이나 프로젝트가 좋은 결과로 이어질까요?',
      '직장 동료나 상사와의 관계를 편하게 푸는 방법이 있을까요?'
    ]
  },
  {
    id: 'money',
    label: '금전 · 사업',
    shortDesc: '수입·계약·지출 관리',
    examples: [
      '이번 달 금전 흐름은 어떻고 지출에서 조심할 부분이 있을까요?',
      '준비 중인 작은 부업이나 장사를 시작해도 괜찮은 타이밍일까요?',
      '미뤄둔 계약이나 금전 거래를 진행해도 무리가 없을까요?'
    ]
  },
  {
    id: 'choice',
    label: '선택 · 고민',
    shortDesc: '두 가지 길 중 결정하기',
    examples: [
      '지금 고민 중인 A안과 B안 중 어느 쪽이 나에게 더 잘 맞을까요?',
      '당장 결정을 내려야 할지, 조금 더 기다렸다가 움직여야 할까요?',
      '마음이 복잡할 때 가장 먼저 정리해야 할 우선순위는 무엇일까요?'
    ]
  }
];

export const TAROT_SPREADS: TarotSpreadOption[] = [
  {
    id: 'one',
    name: '원카드 · 핵심 1장',
    badge: '초보 추천 · 1장',
    cardCount: 1,
    summary: '가장 빠르고 직관적으로 핵심 답만 콕 집어 봅니다.',
    positions: [
      { title: '오늘의 핵심 메시지', hint: '지금 질문에 대한 가장 직접적인 답과 조언' }
    ]
  },
  {
    id: 'three',
    name: '쓰리카드 · 흐름 3장',
    badge: '가장 인기 · 3장',
    cardCount: 3,
    summary: '지금까지 흘러온 배경부터 현재 상태, 앞으로 나아갈 방향을 차례로 봅니다.',
    positions: [
      { title: '1. 지나온 배경', hint: '이 상황이 만들어지게 된 최근의 원인' },
      { title: '2. 지금 내 모습', hint: '현재 중심 에너지와 내가 마주한 핵심' },
      { title: '3. 앞으로의 조언', hint: '곧 다가올 흐름과 현명한 대처 방법' }
    ]
  },
  {
    id: 'love3',
    name: '관계 · 속마음 3장',
    badge: '연애·인간관계 · 3장',
    cardCount: 3,
    summary: '나와 상대방의 마음 상태, 그리고 두 사람 사이의 앞으로 흐름을 살펴봅니다.',
    positions: [
      { title: '1. 나의 마음', hint: '내가 진짜로 바라고 느끼는 속마음' },
      { title: '2. 상대의 마음', hint: '상대방이 현재 나를 바라보는 시선과 감정' },
      { title: '3. 관계의 방향', hint: '두 사람 사이가 앞으로 나아갈 모습과 팁' }
    ]
  },
  {
    id: 'choice3',
    name: '양자택일 · 선택 3장',
    badge: '결정 고민 · 3장',
    cardCount: 3,
    summary: '두 가지 선택지 중 고민될 때 각각의 결과와 추천 방향을 비교해 봅니다.',
    positions: [
      { title: '1. A 선택의 흐름', hint: '첫 번째 선택을 했을 때 예상되는 분위기' },
      { title: '2. B 선택의 흐름', hint: '두 번째 선택을 했을 때 예상되는 분위기' },
      { title: '3. 최종 조언 카드', hint: '결정할 때 꼭 기억하면 좋은 중심 기준' }
    ]
  }
];

export const TAROT_SUIT_GUIDE = [
  {
    suit: 'major' as TarotSuit,
    name: '메이저 아르카나 (22장)',
    element: '인생의 큰 전환점',
    metaphor: '굵직한 인생의 이정표',
    desc: '광대(0번)부터 세계(21번)까지 인생에서 중요한 결정, 큰 마음의 변화, 운명적인 계기를 보여줍니다. 입문자라면 22장만으로도 충분히 깊고 정확한 리딩이 가능합니다.'
  },
  {
    suit: 'wands' as TarotSuit,
    name: '완드 · 나무 지팡이 (14장)',
    element: '불(Fire) · 열정과 행동',
    metaphor: '새로운 일, 추진력, 도전 정신',
    desc: '일이든 사랑이든 "직접 움직이고 부딪혀 보는 에너지"를 뜻합니다. 사업, 창업, 운동, 의욕이 넘치는 상태를 주로 나타냅니다.'
  },
  {
    suit: 'cups' as TarotSuit,
    name: '컵 · 물의 성배 (14장)',
    element: '물(Water) · 감정과 사랑',
    metaphor: '마음, 연애, 위로, 인간관계',
    desc: '사람 사이의 정, 설렘, 서운함, 예술적 감수성처럼 눈에는 보이지 않지만 마음으로 느끼는 감정 이야기를 담고 있습니다.'
  },
  {
    suit: 'swords' as TarotSuit,
    name: '소드 · 날카로운 검 (14장)',
    element: '바람(Air) · 생각과 결정',
    metaphor: '고민, 판단력, 말과 계약, 진실',
    desc: '머리로 곰곰이 따져보는 일, 결단, 스트레스나 걱정, 명확한 대화와 서류 계약을 뜻합니다. 감정에 휘둘리지 않고 냉정하게 정리할 때 자주 나옵니다.'
  },
  {
    suit: 'pentacles' as TarotSuit,
    name: '펜타클 · 황금 동전 (14장)',
    element: '땅(Earth) · 현실과 돈',
    metaphor: '재물, 직장, 건강, 눈에 보이는 결실',
    desc: '통장 잔고, 급여, 부동산, 꾸준한 노력으로 쌓아 올린 실속 있는 결과를 뜻합니다. 현실적이고 안정적인 조언이 필요할 때 등장합니다.'
  }
];

export const MAJOR_ARCANA: TarotCardData[] = [
  {
    id: 'major-0',
    numberLabel: '0',
    arcana: 'major',
    suit: 'major',
    nameKo: '광대 (더 풀)',
    nameEn: 'The Fool',
    elementKo: '바람 · 자유로운 첫걸음',
    symbolHint: '절벽 끝에서도 하늘을 보며 가볍게 발을 내딛는 순수한 여행자',
    uprightKeywords: ['새로운 시작', '가벼운 도전', '설레는 가능성'],
    reversedKeywords: ['성급한 출발', '준비 부족', '현실 점검 필요'],
    easyOneLinerUpright: '겁먹지 말고 가볍게 첫걸음을 떼어 보세요. 생각보다 길이 열립니다.',
    easyOneLinerReversed: '무턱대고 뛰어들기 전에 빠뜨린 약속이나 안전장치만 한 번 더 챙기세요.',
    uprightMeaning:
      '백지처럼 무엇이든 새로 그려 나갈 수 있는 출발점입니다. 남들의 눈치나 과거의 실패에 매여 있지 말고 호기심을 따라 움직여 보세요. 완벽하게 준비되지 않았더라도 시작하는 과정에서 답이 자연스럽게 따라옵니다.',
    reversedMeaning:
      '마음이 앞서 세부 계획을 놓쳤거나, 반대로 실패가 두려워 제자리에서 망설이고 있는 상태입니다. 모험을 포기하라는 뜻이 아니라 신발 끈을 단단히 묶고 출발하라는 다정한 신호입니다.',
    loveAdvice: '계산 없이 솔직하고 가벼운 대화가 상대를 웃게 만듭니다. 새 만남에 열려 있는 시기입니다.',
    moneyAdvice: '충동 소비는 줄이되, 새로운 수입원이나 소액 공부에는 투자해 볼 만합니다.',
    workAdvice: '처음 해보는 일이나 낯선 프로젝트라도 배우겠다는 마음으로 참여하면 뜻밖의 기회를 얻습니다.',
    todayAction: '평소 가보지 않았던 길이나 새로운 카페에서 기분 전환을 해보세요.'
  },
  {
    id: 'major-1',
    numberLabel: 'I',
    arcana: 'major',
    suit: 'major',
    nameKo: '마법사',
    nameEn: 'The Magician',
    elementKo: '수성 · 재주와 실현력',
    symbolHint: '책상 위에 불·물·바람·땅 네 가지 도구를 모두 갖춘 능력자',
    uprightKeywords: ['실력 발휘', '말과 설득', '계획 실행'],
    reversedKeywords: ['말만 앞섬', '자신감 저하', '집중 분산'],
    easyOneLinerUpright: '이미 필요한 도구는 다 갖고 있습니다. 머릿속 아이디어를 바로 실행해 보세요.',
    easyOneLinerReversed: '할 수 있는데 눈치만 보거나 겉포장에 힘을 빼고 있을 수 있어요. 핵심 한 가지만 잡으세요.',
    uprightMeaning:
      '생각만 하던 일을 현실로 만들어 내는 힘이 아주 강해진 시기입니다. 말재주, 센스, 손재주 등 내가 가진 장점이 빛을 발합니다. 누군가를 설득하거나 면접·프레젠테이션을 하기에 더없이 좋은 카드입니다.',
    reversedMeaning:
      '재능은 충분한데 스스로 의심하거나, 반대로 허세·과장된 말로 신뢰를 잃을 수 있습니다. 화려하게 보이려 애쓰기보다 진심을 담은 작은 실행 한 번이 훨씬 큰 힘을 냅니다.',
    loveAdvice: '먼저 다정한 연락을 건네고 대화를 이끌어 보세요. 센스 있는 한마디가 분위기를 바꿉니다.',
    moneyAdvice: '내 특기나 재능을 살려 부수입을 만들기 좋은 흐름입니다. 조건을 꼼꼼히 따져 협상하세요.',
    workAdvice: '회의나 면접에서 내 아이디어를 또박또박 제안하면 주목받습니다.',
    todayAction: '미뤄두었던 연락이나 작은 작업 하나를 10분만 투자해 바로 시작해 보세요.'
  },
  {
    id: 'major-2',
    numberLabel: 'II',
    arcana: 'major',
    suit: 'major',
    nameKo: '고위 여사제',
    nameEn: 'The High Priestess',
    elementKo: '달 · 직관과 차분한 지혜',
    symbolHint: '조용한 성전 기둥 사이에서 두루마리를 쥐고 내면을 읽는 현자',
    uprightKeywords: ['직관의 정확함', '조용한 관찰', '비밀 유지'],
    reversedKeywords: ['감정 숨김', '소문 주의', '내면 혼란'],
    easyOneLinerUpright: '당장 나서기보다 한 걸음 물러나 조용히 지켜보면 정답이 보입니다.',
    easyOneLinerReversed: '속마음을 꾹 눌러 답답하거나 주변 말에 흔들리고 있어요. 혼자 조용히 쉬는 시간이 필요합니다.',
    uprightMeaning:
      '겉으로 시끄럽게 움직이기보다 마음의 소리와 직관을 믿어야 하는 때입니다. 이상하게 "느낌이 온다" 싶은 감각이 꽤 정확합니다. 아직 공개할 때가 아니니 계획은 혼자 차분히 다듬어 두세요.',
    reversedMeaning:
      '스스로의 감정을 억누르다 스트레스가 쌓였거나, 겉치레·소문에 휘둘려 판단이 흐려질 수 있습니다. 남의 기준이 아니라 "내가 진짜 편안한가"를 먼저 물어보세요.',
    loveAdvice: '서두르지 말고 상대의 말과 행동을 천천히 지켜보세요. 속마음을 너무 빨리 다 드러내지 않는 편이 유리합니다.',
    moneyAdvice: '남이 좋다고 하는 투자 이야기는 보류하고 통장과 계약서를 혼자 조용히 점검하세요.',
    workAdvice: '조용히 공부하거나 자료를 모으는 시간이 큰 밑거름이 됩니다.',
    todayAction: '스마트폰을 잠시 내려놓고 15분만 조용히 산책하거나 메모장에 속마음을 적어보세요.'
  },
  {
    id: 'major-3',
    numberLabel: 'III',
    arcana: 'major',
    suit: 'major',
    nameKo: '여황제',
    nameEn: 'The Empress',
    elementKo: '금성 · 풍요와 따뜻함',
    symbolHint: '황금빛 밀밭과 숲속에서 여유롭게 풍요를 누리는 다정한 어머니',
    uprightKeywords: ['풍요와 여유', '따뜻한 매력', '결실과 돌봄'],
    reversedKeywords: ['과잉 걱정', '게으름 경계', '자기 돌봄 부족'],
    easyOneLinerUpright: '마음과 현실 모두 넉넉해지는 기운입니다. 맛있는 것 먹고 나 자신을 아껴주세요.',
    easyOneLinerReversed: '남 챙기느라 정작 내 몸과 마음이 지쳤거나, 너무 느슨해져 흐름이 멈춘 상태입니다.',
    uprightMeaning:
      '사랑받고 보살핌을 받으며, 공들여 온 일이 풍성하게 자라나는 아름다운 카드입니다. 인간관계가 부드럽게 풀리고 일상의 소소한 즐거움이 늘어납니다. 창의적인 작업이나 외모·공간 가꾸기에도 매우 좋습니다.',
    reversedMeaning:
      '지나친 간섭이나 과소비, 또는 스스로를 돌보지 못해 기운이 빠진 모습입니다. 남에게 쏟던 정성의 절반만 오늘 나 자신에게 돌려주면 금세 균형이 돌아옵니다.',
    loveAdvice: '포근하고 다정한 태도가 사랑을 깊게 만듭니다. 데이트나 따뜻한 식사 한 끼가 큰 행복을 줍니다.',
    moneyAdvice: '들어오는 흐름이 나쁘지 않지만 기분파 소비만 조심하면 여유가 쌓입니다.',
    workAdvice: '부드러운 소통과 배려 덕분에 팀 분위기나 고객 반응이 좋아집니다.',
    todayAction: '제철 음식이나 따뜻한 차를 챙겨 먹고 나를 위한 작은 선물을 해보세요.'
  },
  {
    id: 'major-4',
    numberLabel: 'IV',
    arcana: 'major',
    suit: 'major',
    nameKo: '황제',
    nameEn: 'The Emperor',
    elementKo: '불 · 질서와 책임감',
    symbolHint: '단단한 돌 왕좌에 앉아 흔들리지 않고 나라를 지키는 리더',
    uprightKeywords: ['흔들리지 않는 기준', '책임감', '안정적 기반'],
    reversedKeywords: ['고집과 통제', '융통성 부족', '권위 충돌'],
    easyOneLinerUpright: '감정에 흔들리지 말고 원칙과 계획대로 밀고 나가면 든든한 자리를 잡습니다.',
    easyOneLinerReversed: '내 방식만 옳다고 고집하면 주변이 지칩니다. 한 번쯤 상대의 말도 들어주세요.',
    uprightMeaning:
      '질서, 규칙, 책임감, 그리고 현실적인 성취를 뜻합니다. 흐트러진 생활이나 일을 바로잡고 주도권을 쥐기에 좋은 시기입니다. 윗사람이나 든든한 전문가의 도움을 받기에도 유리합니다.',
    reversedMeaning:
      '완벽주의와 고집 때문에 스스로를 몰아붙이거나, 반대로 중심을 잡지 못해 우유부단해진 상태입니다. 힘으로 누르기보다 한 걸음 양보하는 유연함이 진짜 강함입니다.',
    loveAdvice: '든든하고 한결같은 태도가 믿음을 줍니다. 다만 지시하거나 따지는 말투는 피하세요.',
    moneyAdvice: '예산과 규칙을 세워 지출을 관리하면 재정이 탄탄하게 잡힙니다.',
    workAdvice: '책임 있는 역할을 맡기 좋고, 체계적인 일정 관리가 큰 성과로 이어집니다.',
    todayAction: '오늘 해야 할 일 3가지를 종이에 적어 우선순위대로 하나씩 끝내보세요.'
  },
  {
    id: 'major-5',
    numberLabel: 'V',
    arcana: 'major',
    suit: 'major',
    nameKo: '교황',
    nameEn: 'The Hierophant',
    elementKo: '땅 · 신뢰와 바른 길',
    symbolHint: '오래된 전통과 지혜를 제자들에게 자상하게 가르쳐 주는 스승',
    uprightKeywords: ['신뢰와 약속', '조언자의 도움', '정석적인 길'],
    reversedKeywords: ['틀 깨기 필요', '고리타분함', '형식주의'],
    easyOneLinerUpright: '편법보다 정석대로, 혼자 고민하기보다 경험 많은 사람에게 조언을 구하세요.',
    easyOneLinerReversed: '남들 시선이나 오래된 고정관념에 갇혀 답답할 수 있어요. 나만의 방식을 찾아도 괜찮습니다.',
    uprightMeaning:
      '정직한 약속, 결혼·계약 같은 공식적인 인연, 그리고 믿을 수 있는 스승이나 선배의 도움을 뜻합니다. 남들이 다 가는 안전한 길과 기본기를 지키는 것이 결국 가장 빠른 길임을 알려줍니다.',
    reversedMeaning:
      '지나치게 규칙이나 "원래 다 그래"라는 말에 얽매여 답답함을 느끼고 있습니다. 불합리한 관습은 내려놓고 지금 내 상황에 맞는 새로운 기준을 세울 때입니다.',
    loveAdvice: '진지하고 성실한 만남, 가족이나 지인에게 소개할 수 있는 믿음직한 관계로 이어집니다.',
    moneyAdvice: '검증된 금융 상품, 세금·계약 규정을 꼼꼼히 따르는 정공법이 안전합니다.',
    workAdvice: '자격증 공부, 선배의 멘토링, 공식 절차를 따르는 협업에서 좋은 결과가 나옵니다.',
    todayAction: '믿고 의지할 수 있는 선배나 친구에게 가벼운 안부 인사와 함께 조언을 청해보세요.'
  },
  {
    id: 'major-6',
    numberLabel: 'VI',
    arcana: 'major',
    suit: 'major',
    nameKo: '연인',
    nameEn: 'The Lovers',
    elementKo: '바람 · 사랑과 진심의 선택',
    symbolHint: '서로를 마주 보며 마음이 통하고 중요한 선택 앞에 선 두 사람',
    uprightKeywords: ['마음의 끌림', '조화로운 합', '진심 어린 선택'],
    reversedKeywords: ['결정의 갈등', '마음 어긋남', '유혹 경계'],
    easyOneLinerUpright: '서로 마음이 통하는 기운입니다. 머리가 아니라 진짜 내 마음이 끌리는 쪽을 고르세요.',
    easyOneLinerReversed: '이것도 좋고 저것도 아까워 망설이고 있나요? 애매한 태도가 관계를 피곤하게 만듭니다.',
    uprightMeaning:
      '깊은 애정과 환상의 파트너십, 그리고 내 가치관에 맞는 중요한 결정을 뜻합니다. 연애뿐 아니라 일에서도 마음이 잘 맞는 동료·고객을 만날 수 있습니다. 진심이 통하는 하루입니다.',
    reversedMeaning:
      '선택지 사이에서 마음이 흔들리거나, 상대와 기대하는 바가 조금 어긋난 상태입니다. 눈치를 보며 억지로 맞추기보다 내가 진짜 원하는 게 무엇인지 솔직하게 정리해야 합니다.',
    loveAdvice: '설렘과 교감이 커집니다. 솔직하게 호감을 표현할수록 관계가 깊어집니다.',
    moneyAdvice: '공동 투자나 동업은 서로의 조건을 명확히 글로 확인하고 진행해야 탈이 없습니다.',
    workAdvice: '협업과 팀워크가 빛을 발하며, 내가 좋아해서 하는 일에서 성과가 잘 납니다.',
    todayAction: '소중한 사람에게 진심이 담긴 짧은 고마움이나 칭찬 한 마디를 건네보세요.'
  },
  {
    id: 'major-7',
    numberLabel: 'VII',
    arcana: 'major',
    suit: 'major',
    nameKo: '전차',
    nameEn: 'The Chariot',
    elementKo: '물 · 돌파력과 승리',
    symbolHint: '흑백 스핑크스를 한 방향으로 몰고 앞으로 힘차게 달리는 전사',
    uprightKeywords: ['목표 돌파', '강한 추진력', '빠른 진전'],
    reversedKeywords: ['과속 조심', '방향 혼선', '감정 기복'],
    easyOneLinerUpright: '주저하지 말고 정면 돌파하세요. 지금의 추진력이라면 원하는 목표에 닿습니다.',
    easyOneLinerReversed: '바쁘기만 하고 방향이 어긋났거나 마음이 너무 급합니다. 잠시 속도를 줄이고 핸들을 바로 잡으세요.',
    uprightMeaning:
      '망설임이 끝나고 거침없이 앞으로 나아가는 역동적인 카드입니다. 경쟁이 있는 시험·취업·프로젝트에서 승부수를 띄우기에 좋습니다. 상반된 상황도 내 의지로 하나로 묶어 끌고 갈 수 있습니다.',
    reversedMeaning:
      '무리하게 속도를 내다 지치거나, 감정 조절이 안 돼 갈피를 잃기 쉬운 상태입니다. 잠깐 브레이크를 밟고 목적지가 맞는지 확인하는 시간이 필요합니다.',
    loveAdvice: '적극적인 대시가 통하는 시기지만, 상대의 속도도 함께 살펴 주어야 부담이 되지 않습니다.',
    moneyAdvice: '목표를 정해 단기 집중으로 모으거나 미수금을 정리하기 좋습니다. 충동 매매는 금물!',
    workAdvice: '마감, 출장, 승진 경쟁 등에서 강한 집중력으로 좋은 성적을 거둡니다.',
    todayAction: '망설이던 일 한 가지를 정해 오늘 안에 확실한 첫 행동으로 옮겨보세요.'
  },
  {
    id: 'major-8',
    numberLabel: 'VIII',
    arcana: 'major',
    suit: 'major',
    nameKo: '힘 (내면의 용기)',
    nameEn: 'Strength',
    elementKo: '불 · 부드러운 강인함',
    symbolHint: '사나운 사자를 억지가 아니라 따뜻한 손길로 다독여 잠재우는 여인',
    uprightKeywords: ['부드러운 끈기', '마음의 여유', '인내와 승리'],
    reversedKeywords: ['체력 방전', '자신감 하락', '욱하는 감정'],
    easyOneLinerUpright: '세게 맞서기보다 부드럽고 차분한 태도가 결국 어려운 상황을 이겨냅니다.',
    easyOneLinerReversed: '몸과 마음이 지쳐 스스로를 자책하고 있을 수 있어요. 무리하지 말고 쉼호흡부터 하세요.',
    uprightMeaning:
      '겉으로 드러나는 힘보다 훨씬 강한 "내면의 여유와 끈기"를 뜻합니다. 까다로운 사람이나 힘든 일도 차분하게 다독이며 결국 내 편으로 만들어 냅니다. 스스로를 믿고 꾸준히 버텨온 보상이 다가옵니다.',
    reversedMeaning:
      '최근 너무 애쓰느라 체력이나 멘탈이 소진되었을 가능성이 큽니다. 약해진 게 아니라 잠깐 충전이 필요한 것뿐이니 완벽하게 해내려는 부담을 내려놓으세요.',
    loveAdvice: '잔소리나 서운함 표현보다 따뜻한 이해 한 번이 상대를 크게 변화시킵니다.',
    moneyAdvice: '단기 대박보다 꾸준한 관리와 인내가 결국 큰 자산을 지켜줍니다.',
    workAdvice: '까다로운 고객이나 난관도 침착함과 성실함으로 무사히 넘길 수 있습니다.',
    todayAction: '거울 속 나에게 "오늘도 충분히 잘 버티고 있어"라고 말해주고 일찍 쉬세요.'
  },
  {
    id: 'major-9',
    numberLabel: 'IX',
    arcana: 'major',
    suit: 'major',
    nameKo: '은둔자',
    nameEn: 'The Hermit',
    elementKo: '땅 · 성찰과 깊은 답',
    symbolHint: '어두운 산길에서 작은 등불 하나를 비추며 조용히 길을 찾는 현자',
    uprightKeywords: ['혼자만의 정리', '깊은 깨달음', '신중함'],
    reversedKeywords: ['외로움 과다', '고립 경계', '지나친 고민'],
    easyOneLinerUpright: '시끄러운 모임보다 혼자 조용히 생각을 정리할 때 가장 현명한 답이 나옵니다.',
    easyOneLinerReversed: '생각이 꼬리에 꼬리를 물어 혼자 동굴로 들어가고 있진 않나요? 가벼운 햇볕과 대화가 필요합니다.',
    uprightMeaning:
      '잠시 세상 속도를 멈추고 "나는 무엇을 원하고 어디로 가고 싶은가" 돌아보는 소중한 시간입니다. 겉으로 화려해 보이지 않아도 내실이 단단하게 여물고 있습니다. 신중하게 준비한 일이 빛을 발합니다.',
    reversedMeaning:
      '혼자 있는 시간이 길어져 외롭거나, 쓸데없는 걱정만 반복하게 됩니다. 믿을 수 있는 사람 한 명에게라도 속마음을 살짝 털어놓으면 훨씬 가벼워집니다.',
    loveAdvice: '서로에게 작은 개인 시간과 여백을 주면 오히려 관계가 더 깊고 오래갑니다.',
    moneyAdvice: '남 따라 소비하거나 투자하지 말고 나만의 지출 목록을 조용히 점검하세요.',
    workAdvice: '연구, 글쓰기, 기획, 공부처럼 혼자 깊이 몰입하는 일에서 최고 효율이 납니다.',
    todayAction: '조용한 밤이나 아침에 따뜻한 물 한 잔 마시며 내 진짜 소망을 3줄만 적어보세요.'
  },
  {
    id: 'major-10',
    numberLabel: 'X',
    arcana: 'major',
    suit: 'major',
    nameKo: '운명의 수레바퀴',
    nameEn: 'Wheel of Fortune',
    elementKo: '목성 · 전환점과 기회',
    symbolHint: '계절처럼 돌고 돌아 새로운 국면을 열어주는 커다란 수레바퀴',
    uprightKeywords: ['좋은 타이밍', '뜻밖의 전환', '흐름의 상승'],
    reversedKeywords: ['예상 밖 변수', '무리한 변화 금물', '잠시 대기'],
    easyOneLinerUpright: '물줄기가 좋은 쪽으로 바뀌고 있습니다. 우연처럼 찾아오는 기회를 놓치지 마세요.',
    easyOneLinerReversed: '일정이 꼬이거나 계획대로 안 풀려도 "잠시 숨 고르는 구간"일 뿐, 곧 다시 돌아갑니다.',
    uprightMeaning:
      '오랫동안 답답했던 일이 뜻밖의 계기나 우연한 만남으로 풀리기 시작합니다. 내가 다 통제하려 들기보다 변화의 바람에 자연스럽게 올라타는 유연함이 큰 행운을 부릅니다.',
    reversedMeaning:
      '예기치 못한 일정 변경이나 소소한 변수에 당황할 수 있습니다. 억지로 바퀴를 돌리려 힘쓰기보다 지금은 변화의 파도가 지나갈 때까지 현상 유지를 하는 편이 현명합니다.',
    loveAdvice: '우연한 연락이나 뜻밖의 만남에서 인연의 실마리가 풀릴 수 있습니다.',
    moneyAdvice: '흐름 변화가 빠르니 여유 자금을 챙기고 작은 행운은 감사히 받으세요.',
    workAdvice: '부서 이동, 새 프로젝트, 이직 제안 같은 변화가 오면 긍정적으로 살펴보세요.',
    todayAction: '평소와 다른 작은 선택 하나(안 타던 노선, 안 읽던 책 등)로 새로운 운을 맞이해 보세요.'
  },
  {
    id: 'major-11',
    numberLabel: 'XI',
    arcana: 'major',
    suit: 'major',
    nameKo: '정의',
    nameEn: 'Justice',
    elementKo: '바람 · 공정함과 균형',
    symbolHint: '한 손에는 칼을, 다른 한 손에는 기울지 않는 저울을 든 심판관',
    uprightKeywords: ['공정한 결과', '명확한 정리', '책임과 균형'],
    reversedKeywords: ['불균형', '서류·조건 누락', '감정적 판단'],
    easyOneLinerUpright: '뿌린 대로 정직하게 돌아옵니다. 감정 빼고 객관적으로 따져볼수록 유리합니다.',
    easyOneLinerReversed: '계약이나 약속에서 나만 손해 보고 있지 않은지 조건을 한 번 더 꼼꼼히 확인하세요.',
    uprightMeaning:
      '법률, 계약, 시험, 평가처럼 옳고 그름과 수치가 분명하게 갈리는 일에서 정당한 결과를 얻는 카드입니다. 그동안 성실히 해온 만큼 보상을 받고, 애매했던 관계나 일도 깔끔하게 선이 그어집니다.',
    reversedMeaning:
      '한쪽에만 무게가 기울었거나, 내 잘못은 덮고 상대 탓만 하고 있을 수 있습니다. 서류 사인 전 작은 글씨까지 다시 확인하고, 공정한 균형을 되찾아야 합니다.',
    loveAdvice: '서로 주고받는 배려의 균형이 중요합니다. 서운한 점은 감정 싸움 대신 차분히 말로 푸세요.',
    moneyAdvice: '계약서, 영수증, 세금, 정산 내역을 명확히 정리할수록 돈이 셉니다.',
    workAdvice: '공정한 평가와 심사를 통과하기 좋습니다. 근거 자료를 탄탄히 준비하세요.',
    todayAction: '미뤄둔 정리·청구·서류 확인 한 건을 깔끔하게 마무리해 보세요.'
  },
  {
    id: 'major-12',
    numberLabel: 'XII',
    arcana: 'major',
    suit: 'major',
    nameKo: '매달린 사람',
    nameEn: 'The Hanged Man',
    elementKo: '물 · 관점 전환과 기다림',
    symbolHint: '거꾸로 매달려 있지만 표정은 평온하게 세상을 새 시각으로 보는 사람',
    uprightKeywords: ['관점 바꾸기', '의미 있는 멈춤', '기다림의 지혜'],
    reversedKeywords: ['헛된 고집', '답보 상태', '억지 희생'],
    easyOneLinerUpright: '억지로 밀어붙이지 말고 잠시 멈춰 "다른 각도"에서 바라보면 길이 보입니다.',
    easyOneLinerReversed: '해결되지 않는 일에 괜한 시간과 감정을 낭비하고 있지 않은지 돌아볼 때입니다.',
    uprightMeaning:
      '지금 당장은 속도가 느리고 답답해 보여도, 이 멈춤은 헛된 시간이 아닙니다. 평소와 정반대 입장에서 생각해 보면 "아, 이래서 그랬구나!" 하는 큰 깨달음이 찾아옵니다. 조금만 더 여유를 갖고 기다려 보세요.',
    reversedMeaning:
      '아무 보람도 없는 일이나 관계에 억지로 나를 맞추며 버티고 있을 수 있습니다. 무의미한 희생은 멈추고 이제 땅에 발을 디딜 차례입니다.',
    loveAdvice: '상대 입장에서 한 번만 더 생각해 보면 오해가 눈 녹듯 풀립니다.',
    moneyAdvice: '묶여 있는 돈이나 투자는 당장 손대기보다 상황이 익을 때까지 기다리는 편이 낫습니다.',
    workAdvice: '막힌 아이디어는 잠시 내려놓고 전혀 다른 분야를 참고할 때 기발한 해법이 나옵니다.',
    todayAction: '고민되는 문제를 "만약 내 친한 친구 일이라면 뭐라고 조언할까?"로 바꿔 생각해 보세요.'
  },
  {
    id: 'major-13',
    numberLabel: 'XIII',
    arcana: 'major',
    suit: 'major',
    nameKo: '죽음 (새로운 변화)',
    nameEn: 'Death',
    elementKo: '물 · 끝맺음과 새 아침',
    symbolHint: '낡은 것이 저무는 지평선 너머로 황금빛 새벽 해가 떠오르는 장면',
    uprightKeywords: ['낡은 것 정리', '완전한 전환', '새 출발'],
    reversedKeywords: ['미련과 정체', '변화 거부', '더딘 정리'],
    easyOneLinerUpright: '무서운 카드가 아니에요! 다 쓴 껍질을 벗고 완전히 새로운 시즌이 시작된다는 길조입니다.',
    easyOneLinerReversed: '이미 끝난 인연이나 습관에 미련을 두어 새 좋은 기운이 들어올 자리가 좁아진 상태입니다.',
    uprightMeaning:
      '타로에서 "죽음"은 불행이 아니라 "한 챕터의 깔끔한 종료와 새 시대의 시작"을 뜻합니다. 나를 지치게 하던 습관, 오래된 환경, 끝내야 할 일을 과감히 정리하면 그 빈자리에 훨씬 신선하고 건강한 복이 들어옵니다.',
    reversedMeaning:
      '변해야 한다는 걸 알면서도 익숙함 때문에 발을 못 떼고 있습니다. 작은 물건 하나라도 버리고 정리하기 시작하면 막혀 있던 운이 놀라울 만큼 가볍게 트입니다.',
    loveAdvice: '과거의 상처나 어중간한 썸을 정리해야 진짜 나에게 맞는 새로운 사랑이 찾아옵니다.',
    moneyAdvice: '새는 고정 지출, 안 쓰는 구독 서비스, 적자 구조를 과감히 끊어내세요.',
    workAdvice: '오래된 방식이나 맞지 않는 자리를 떠나 새 분야로 옮기기 좋은 변화의 시점입니다.',
    todayAction: '서랍이나 휴대폰 사진첩에서 더 이상 필요 없는 것 5가지를 비워보세요.'
  },
  {
    id: 'major-14',
    numberLabel: 'XIV',
    arcana: 'major',
    suit: 'major',
    nameKo: '절제',
    nameEn: 'Temperance',
    elementKo: '불 · 조화와 치유',
    symbolHint: '두 컵의 물을 한 방울도 흘리지 않고 차분히 섞어 균형을 맞추는 천사',
    uprightKeywords: ['안정과 균형', '원만한 화해', '차근차근 회복'],
    reversedKeywords: ['생활 리듬 깨짐', '극단적 선택', '성급함'],
    easyOneLinerUpright: '무리가 없고 편안하게 잘 섞이는 흐름입니다. 서두르지 않고 꾸준히 가면 딱 맞게 풀립니다.',
    easyOneLinerReversed: '일과 휴식, 소비와 저축 한쪽으로 너무 치우쳤어요. 생활 리듬부터 차분히 맞추세요.',
    uprightMeaning:
      '극단으로 치우치지 않는 중용, 몸과 마음의 치유, 서로 다른 두 사람이 잘 맞춰가는 조화를 의미합니다. 급격한 변화보다 물 흐르듯 자연스러운 회복과 안정이 찾아옵니다.',
    reversedMeaning:
      '수면, 식사, 감정 기복, 지출 중 한 곳이 과열되어 피로가 쌓였습니다. "조금 모자란 듯 적당히" 멈추는 연습이 당장 필요합니다.',
    loveAdvice: '편안하고 대화가 잘 통하는 안정적인 관계로 무르익습니다. 화해하기 아주 좋은 날입니다.',
    moneyAdvice: '수입과 지출을 알맞게 조절하여 안정적으로 잔고를 불려가는 시기입니다.',
    workAdvice: '서로 다른 부서나 의견 사이를 부드럽게 조율해 큰 인정을 받습니다.',
    todayAction: '자극적인 음식이나 밤샘 대신 물 충분히 마시고 일찍 잠자리에 드세요.'
  },
  {
    id: 'major-15',
    numberLabel: 'XV',
    arcana: 'major',
    suit: 'major',
    nameKo: '악마 (집착과 유혹)',
    nameEn: 'The Devil',
    elementKo: '땅 · 욕망과 묶임 점검',
    symbolHint: '느슨한 사슬에 스스로 묶여 있지만 원하면 언제든 풀고 나올 수 있는 모습',
    uprightKeywords: ['강한 끌림', '유혹과 습관', '현실적 욕심'],
    reversedKeywords: ['속박에서 해방', '나쁜 습관 끊기', '정신 차림'],
    easyOneLinerUpright: '매력은 강하지만 집착이나 나쁜 습관(과소비·야식·미련)에 끌려다니고 있진 않은지 살피세요.',
    easyOneLinerReversed: '드디어 나를 얽매던 스트레스나 안 좋은 관계에서 벗어날 열쇠를 쥐었습니다!',
    uprightMeaning:
      '돈, 사랑, 성공, 혹은 일상의 소소한 중독처럼 "끊고 싶은데 자꾸 끌리는 것"을 보여줍니다. 나쁜 것만은 아니어서 열정과 매력이 강할 때도 나오지만, 내가 주도권을 잃고 끌려다니면 피곤해집니다. 사슬은 사실 헐거우니 원하면 멈출 수 있습니다.',
    reversedMeaning:
      '어두운 터널 끝에서 정신이 번쩍 들며 해방되는 아주 긍정적인 신호입니다. 불편한 관계, 빚, 나쁜 습관을 끊어낼 용기가 생깁니다.',
    loveAdvice: '강렬한 끌림이 있지만 집착이나 질투는 관계를 무겁게 합니다. 서로 숨 쉴 틈을 주세요.',
    moneyAdvice: '"지금 안 사면 안 될 것 같은" 충동 결제와 과한 욕심만 피하면 큰 돈을 지킵니다.',
    workAdvice: '보상이나 야망이 커지는 만큼 과로·번아웃이 오지 않게 퇴근 선을 지키세요.',
    todayAction: '내가 습관처럼 붙잡고 있던 스마트폰이나 군것질 중 하나만 오늘 과감히 쉬어보세요.'
  },
  {
    id: 'major-16',
    numberLabel: 'XVI',
    arcana: 'major',
    suit: 'major',
    nameKo: '탑 (갑작스러운 깨달음)',
    nameEn: 'The Tower',
    elementKo: '화성 · 속 시원한 재정비',
    symbolHint: '불안정하게 쌓인 낡은 탑에 번개가 쳐서 잘못된 기초를 드러내는 모습',
    uprightKeywords: ['예상 밖 변화', '거짓·거품 제거', '새 판 짜기'],
    reversedKeywords: ['작은 충격으로 방어', '변화 지연', '불안감 관리'],
    easyOneLinerUpright: '놀랄 만한 변수나 솔직한 진실이 드러나지만, 결국 부실한 껍질이 무너지고 더 튼튼히 다시 세우는 계기가 됩니다.',
    easyOneLinerReversed: '큰 사고는 비껴가지만 불편한 진실을 애써 외면하고 있을 수 있어요. 미리 고치면 가볍게 넘어갑니다.',
    uprightMeaning:
      '갑작스러운 일정 취소, 깜짝 소식, 혹은 오랫동안 참아온 감정이 터지는 사건을 뜻합니다. 당황스러울 수 있지만 원래 불안정하던 부분이 정리되고 진짜 튼튼한 토대 위에 다시 세울 수 있는 기회이기도 합니다.',
    reversedMeaning:
      '다행히 정면 충돌은 피하거나 피해가 훨씬 작게 지나갑니다. 문제가 커지기 전에 내가 먼저 솔직하게 수정하고 정비하면 전화위복이 됩니다.',
    loveAdvice: '숨겨둔 서운함이 터질 수 있으나, 솔직히 털어놓고 나면 오히려 속이 시원해집니다.',
    moneyAdvice: '위험한 투자나 보증은 즉시 빼고 안전한 현금 위주로 방어해야 할 때입니다.',
    workAdvice: '계획이 갑자기 바뀌더라도 당황하지 말고 백업 플랜으로 빠르게 전환하세요.',
    todayAction: '불편하지만 미뤄둔 점검(차량·건강·비밀번호·계약) 한 가지를 미리 챙기세요.'
  },
  {
    id: 'major-17',
    numberLabel: 'XVII',
    arcana: 'major',
    suit: 'major',
    nameKo: '별',
    nameEn: 'The Star',
    elementKo: '물병자리 · 희망과 치유',
    symbolHint: '맑은 밤하늘 아래 반짝이는 별빛을 받으며 물을 붓는 희망의 여인',
    uprightKeywords: ['맑은 희망', '마음의 치유', '좋은 소식'],
    reversedKeywords: ['기대감 실망', '자신감 일시 저하', '꿈 점검'],
    easyOneLinerUpright: '지친 마음이 환하게 위로받고, 멀리 보이던 희망이 현실로 다가오는 아주 기분 좋은 카드입니다.',
    easyOneLinerReversed: '조금 지쳐 의욕이 떨어졌을 뿐이에요. 별은 여전히 떠 있으니 목표 눈높이만 편하게 조절하세요.',
    uprightMeaning:
      '비 온 뒤 맑게 갠 하늘처럼, 걱정과 불안을 씻어내는 치유와 영감의 카드입니다. 지금 꾸고 있는 꿈이나 계획이 맞는 방향이니 조급해하지 말고 믿고 걸어가셔도 좋습니다. 사람들에게 좋은 인상을 남기기도 쉽습니다.',
    reversedMeaning:
      '결과가 당장 눈에 안 보여 살짝 기운이 빠진 상태입니다. 큰 꿈을 포기하지 말고 오늘 당장 이룰 수 있는 작은 목표로 쪼개면 다시 설렘이 돌아옵니다.',
    loveAdvice: '진심이 통하고 서로의 미래를 따뜻하게 그릴 수 있는 이상적인 흐름입니다.',
    moneyAdvice: '당장 큰돈보다 장기적인 계획과 내 재능을 알리는 일이 서서히 수익으로 돌아옵니다.',
    workAdvice: '디자인·기획·상담·봉사처럼 사람에게 빛을 주는 일에서 좋은 평가를 받습니다.',
    todayAction: '잠들기 전 밤하늘이나 창밖을 바라보며 앞으로 이루어질 기분 좋은 일 하나를 떠올려 보세요.'
  },
  {
    id: 'major-18',
    numberLabel: 'XVIII',
    arcana: 'major',
    suit: 'major',
    nameKo: '달',
    nameEn: 'The Moon',
    elementKo: '물 · 막연한 불안과 상처 치유',
    symbolHint: '안개 낀 달빛 아래 작은 오솔길이 이어지고 있어 한 걸음씩 조심히 걷는 밤',
    uprightKeywords: ['막연한 걱정', '숨겨진 진실', '감수성 풍부'],
    reversedKeywords: ['오해 풀림', '안개 걷힘', '진실 확인'],
    easyOneLinerUpright: '실제보다 걱정이 커 보이는 밤안개 상태입니다. 추측으로 혼자 불안해하지 말고 사실만 확인하세요.',
    easyOneLinerReversed: '답답하던 오해와 불안이 서서히 걷히며 진실이 선명해지고 있습니다.',
    uprightMeaning:
      '앞길이 아직 안개에 가려져 있어 머릿속에서 불필요한 상상과 걱정이 커질 수 있는 때입니다. 하지만 두려워할 일이라기보다 "아직 정보가 다 나오지 않았다"는 뜻이니 섣부른 결론을 내리지 마세요.',
    reversedMeaning:
      '혼란스러웠던 감정이 정리되고 숨겨졌던 사정이 하나씩 드러납니다. 이제 사실에 근거해 안심하고 움직여도 됩니다.',
    loveAdvice: '"혹시 나를 싫어하나?" 같은 혼자만의 추측을 멈추고 부드럽게 직접 물어보세요.',
    moneyAdvice: '조건이 애매하고 불투명한 거래는 안개가 걷힐 때까지 보류하는 게 안전합니다.',
    workAdvice: '창작·예술적 감성은 최고조이지만, 실무 계약이나 일정은 두 번 이상 재확인하세요.',
    todayAction: '머릿속 걱정 중 "실제로 일어난 사실"과 "내 상상"을 노트에 반으로 나눠 적어보세요.'
  },
  {
    id: 'major-19',
    numberLabel: 'XIX',
    arcana: 'major',
    suit: 'major',
    nameKo: '태양',
    nameEn: 'The Sun',
    elementKo: '태양 · 기쁨과 확실한 성공',
    symbolHint: '구름 한 점 없는 파란 하늘 아래 밝게 웃는 아이와 찬란한 황금빛 태양',
    uprightKeywords: ['최고의 기쁨', '확실한 성공', '건강과 활력'],
    reversedKeywords: ['기쁨의 지연', '약간의 허세', '컨디션 조절'],
    easyOneLinerUpright: '타로 78장 중 가장 밝고 행복한 길조! 걱정하던 일이 환하게 풀리고 웃을 일이 생깁니다.',
    easyOneLinerReversed: '성공은 맞지만 기대치를 너무 높였거나 피곤해서 기쁨을 덜 느끼는 상태예요. 충분히 잘했습니다!',
    uprightMeaning:
      '어두운 그림자가 모두 걷히고 진실, 건강, 합격, 축하할 만한 성공이 찾아오는 최고의 카드입니다. 어린아이처럼 순수하고 당당하게 나아가면 주변 사람들도 자연스럽게 당신을 응원하고 따릅니다.',
    reversedMeaning:
      '큰 흉은 전혀 없으며 다만 결과물이 생각보다 조금 늦게 오거나 체력이 살짝 달릴 수 있습니다. 작은 성과라도 크게 축하해 주세요.',
    loveAdvice: '서로 숨김없이 따뜻하고 유쾌한 시간을 보내며 사랑이 활짝 피어납니다.',
    moneyAdvice: '수입 증가, 보너스, 계약 성사 등 밝고 기분 좋은 금전 소식이 기대됩니다.',
    workAdvice: '시험 합격, 승진, 칭찬, 인기 상승처럼 눈에 보이는 빛나는 성취가 따릅니다.',
    todayAction: '아침 햇볕을 10분 이상 쬐며 기분 좋게 하루를 시작해 보세요.'
  },
  {
    id: 'major-20',
    numberLabel: 'XX',
    arcana: 'major',
    suit: 'major',
    nameKo: '심판 (부활과 소식)',
    nameEn: 'Judgement',
    elementKo: '불 · 반가운 소식과 도약',
    symbolHint: '하늘의 나팔 소리를 듣고 잠들어 있던 가능성이 다시 깨어나는 장면',
    uprightKeywords: ['반가운 연락', '노력의 결실', '인생의 부름'],
    reversedKeywords: ['후회와 망설임', '기회 놓침 주의', '자기 용서'],
    easyOneLinerUpright: '기다리던 합격·연락·재회 소식이 들려오거나, 과거 노력이 마침내 보상받는 때입니다.',
    easyOneLinerReversed: '지나간 실수를 자꾸 자책하느라 눈앞에 온 새 기회를 못 보고 있을 수 있어요.',
    uprightMeaning:
      '그동안 뿌려둔 씨앗에 대한 결과를 듣게 되는 시점입니다. 잊고 있던 인연에게서 연락이 오거나, 한동안 멈췄던 일이 다시 살아나 크게 도약합니다. 과거를 발판 삼아 한 단계 더 성장하는 카드입니다.',
    reversedMeaning:
      '지나간 일에 대한 아쉬움으로 결정을 미루고 있습니다. "그때 그럴 걸" 하는 후회는 오늘까지만 하고 지금 손에 쥔 기회에 집중하세요.',
    loveAdvice: '끊겼던 연락이 다시 이어지거나, 진지한 대화를 통해 관계가 새롭게 시작됩니다.',
    moneyAdvice: '밀렸던 정산, 환급, 과거에 투자해 둔 가치에서 보상이 돌아옵니다.',
    workAdvice: '합격 통보, 스카우트 제안, 오랫동안 준비한 일의 공식 평가가 좋습니다.',
    todayAction: '고마웠지만 연락이 뜸했던 사람에게 짧은 안부 메시지를 먼저 보내보세요.'
  },
  {
    id: 'major-21',
    numberLabel: 'XXI',
    arcana: 'major',
    suit: 'major',
    nameKo: '세계',
    nameEn: 'The World',
    elementKo: '땅 · 완성와 다음 무대',
    symbolHint: '월계수 화환 한가운데서 모든 경험을 완성하고 춤추듯 자유로운 모습',
    uprightKeywords: ['아름다운 완성', '목표 달성', '더 넓은 세상'],
    reversedKeywords: ['마무리 1% 부족', '끝맺음 필요', '다음을 위한 정비'],
    easyOneLinerUpright: '축하합니다! 긴 여정이 멋지게 완성되고 이제 더 크고 넓은 다음 단계로 넘어갑니다.',
    easyOneLinerReversed: '거의 다 왔는데 마지막 마무리 1%가 남았습니다. 끝까지 꼼꼼히 매듭지으면 완성됩니다.',
    uprightMeaning:
      '타로 여정의 마지막이자 가장 조화로운 완성 카드입니다. 해내려던 일이 마침내 한 단락을 잘 맺고 보람과 성취감을 누립니다. 해외, 여행, 온라인처럼 더 넓은 무대로 뻗어 나가기에도 최고의 타이밍입니다.',
    reversedMeaning:
      '95%까지 훌륭하게 해놓고 마지막 정리나 마감이 남아 살짝 미완성 느낌일 수 있습니다. 급하게 새 일을 벌이기보다 지금 일의 마침표를 예쁘게 찍는 데 집중하세요.',
    loveAdvice: '서로 있는 그대로를 존중하며 깊고 편안한 동반자적 행복을 느낍니다.',
    moneyAdvice: '하나의 재무 목표가 깔끔하게 달성되고 안정된 순환 구조가 완성됩니다.',
    workAdvice: '프로젝트 완수, 졸업·이직 성공, 글로벌·온라인 영역 확장 운이 좋습니다.',
    todayAction: '지금까지 내가 해온 노력들을 스스로 칭찬해 주고 작은 축하 시간을 가져보세요.'
  }
];

interface RankTemplate {
  rankKey: string;
  numberLabel: string;
  titleSuffixKo: string;
  titleSuffixEn: string;
  themeUpright: string;
  themeReversed: string;
  kwUp: [string, string];
  kwRev: [string, string];
}

const MINOR_RANKS: RankTemplate[] = [
  {
    rankKey: 'ace',
    numberLabel: 'A',
    titleSuffixKo: '에이스 (1)',
    titleSuffixEn: 'Ace',
    themeUpright: '가장 순수하고 강렬한 첫 씨앗이 손에 쥐어졌습니다. 새로운 기회와 반가운 출발선입니다.',
    themeReversed: '새 시작의 문턱에서 타이밍을 조금 더 재고 있거나 준비가 덜 된 상태입니다.',
    kwUp: ['새로운 기회', '강력한 시작'],
    kwRev: ['시작 지연', '방향 재점검']
  },
  {
    rankKey: '2',
    numberLabel: '2',
    titleSuffixKo: '2',
    titleSuffixEn: 'Two',
    themeUpright: '두 가지 사이에서 균형을 맞추거나 서로 마주 보고 협력·선택을 조율하는 단계입니다.',
    themeReversed: '둘 사이가 살짝 어긋나거나 결정을 내리지 못해 저울질만 길어지는 모습입니다.',
    kwUp: ['균형과 조율', '1:1 교감'],
    kwRev: ['망설임', '균형 흔들림']
  },
  {
    rankKey: '3',
    numberLabel: '3',
    titleSuffixKo: '3',
    titleSuffixEn: 'Three',
    themeUpright: '초기 노력이 눈에 띄는 첫 성장으로 이어지고, 주변 사람들과의 협업이 확장됩니다.',
    themeReversed: '혼자 떠안느라 협업이 삐걱이거나 첫 성과가 예상보다 조금 더디게 나타납니다.',
    kwUp: ['첫 성장', '협업 시너지'],
    kwRev: ['소통 엇갈림', '속도 조절']
  },
  {
    rankKey: '4',
    numberLabel: '4',
    titleSuffixKo: '4',
    titleSuffixEn: 'Four',
    themeUpright: '안정적인 휴식, 기반 다지기, 그리고 지금까지 모은 것을 안전하게 지켜내는 흐름입니다.',
    themeReversed: '안정에 안주해 답답해지거나, 반대로 쉬지 못해 마음의 평화가 흔들리는 상태입니다.',
    kwUp: ['안정과 휴식', '기반 지키기'],
    kwRev: ['정체 답답함', '불안 해소 필요']
  },
  {
    rankKey: '5',
    numberLabel: '5',
    titleSuffixKo: '5',
    titleSuffixEn: 'Five',
    themeUpright: '작은 갈등이나 변화·경쟁이 있지만 이를 통해 더 단단하게 배우고 넘어서는 과정입니다.',
    themeReversed: '불필요한 다툼과 소모전을 끝내고 이제 갈등을 수습하여 평온을 되찾아 갑니다.',
    kwUp: ['성장통', '변화 적응'],
    kwRev: ['갈등 수습', '마음 회복']
  },
  {
    rankKey: '6',
    numberLabel: '6',
    titleSuffixKo: '6',
    titleSuffixEn: 'Six',
    themeUpright: '어려운 고비를 지나 조화와 도움, 기분 좋은 인정과 주고받음이 원활해집니다.',
    themeReversed: '과거에 매이거나 받는 것·주는 것의 균형이 깨져 살짝 서운함이 남을 수 있습니다.',
    kwUp: ['조화와 보상', '따뜻한 도움'],
    kwRev: ['대가 불균형', '과거 미련']
  },
  {
    rankKey: '7',
    numberLabel: '7',
    titleSuffixKo: '7',
    titleSuffixEn: 'Seven',
    themeUpright: '지금까지 쌓아온 것을 지키기 위해 나만의 전략과 뚝심으로 한 번 더 점검하는 때입니다.',
    themeReversed: '의욕이 잠시 꺾이거나 너무 많은 선택지 앞에서 집중력이 흩어지기 쉽습니다.',
    kwUp: ['뚝심 유지', '전략적 선택'],
    kwRev: ['집중력 분산', '포기 경계']
  },
  {
    rankKey: '8',
    numberLabel: '8',
    titleSuffixKo: '8',
    titleSuffixEn: 'Eight',
    themeUpright: '빠른 전개, 성실한 숙련, 혹은 더 나은 단계로 옮겨가기 위해 과감히 움직이는 기세입니다.',
    themeReversed: '바쁘게 움직였는데 실속이 적거나, 스스로 만든 제한에 갇혀 발이 묶인 느낌입니다.',
    kwUp: ['빠른 발전', '성실한 몰입'],
    kwRev: ['과속 주의', '답답함 탈출']
  },
  {
    rankKey: '9',
    numberLabel: '9',
    titleSuffixKo: '9',
    titleSuffixEn: 'Nine',
    themeUpright: '목표가 눈앞에 다가와 혼자서도 든든하게 결실을 맛보는 성숙하고 풍족한 단계입니다.',
    themeReversed: '겉은 멀쩡해 보여도 속으로는 걱정이 많거나 완벽하려는 피로감이 쌓여 있습니다.',
    kwUp: ['풍성한 결실', '혼자서도 든든'],
    kwRev: ['속마음 피로', '완벽주의 내려놓기']
  },
  {
    rankKey: '10',
    numberLabel: '10',
    titleSuffixKo: '10',
    titleSuffixEn: 'Ten',
    themeUpright: '한 주기의 끝과 완성! 짐을 나누거나 가족·공동체와 함께 성과를 누리는 마감 단계입니다.',
    themeReversed: '혼자 너무 많은 책임을 짊어졌거나, 다음 단계로 넘어가기 전 정리가 필요합니다.',
    kwUp: ['단계 완성', '큰 성취'],
    kwRev: ['과부하 경계', '부담 나누기']
  },
  {
    rankKey: 'page',
    numberLabel: '시종',
    titleSuffixKo: '시종 (메신저)',
    titleSuffixEn: 'Page',
    themeUpright: '호기심 어린 눈빛, 설레는 새 소식, 배우기 시작한 초심자의 풋풋하고 긍정적인 에너지입니다.',
    themeReversed: '마음만 앞서고 아직 서툴거나 소식이 조금 늦게 도착하는 상태입니다.',
    kwUp: ['반가운 소식', '설레는 배움'],
    kwRev: ['미숙함 점검', '소식 지연']
  },
  {
    rankKey: 'knight',
    numberLabel: '기사',
    titleSuffixKo: '기사 (행동가)',
    titleSuffixEn: 'Knight',
    themeUpright: '망설임 없이 곧장 달려 나가는 추진력과 변화의 바람을 몰고 오는 행동파 에너지입니다.',
    themeReversed: '조급하게 서두르다 실수하거나, 반대로 움직여야 할 때 발이 떨어지지 않는 상태입니다.',
    kwUp: ['빠른 행동', '적극 추진'],
    kwRev: ['성급함 조심', '방향 재확인']
  },
  {
    rankKey: 'queen',
    numberLabel: '여왕',
    titleSuffixKo: '여왕 (내면의 고수)',
    titleSuffixEn: 'Queen',
    themeUpright: '따뜻하고 섬세한 여유로 주변을 감싸 안으면서도 내 중심을 우아하게 지키는 성숙한 모습입니다.',
    themeReversed: '남 눈치를 너무 보거나 감정이 예민해져 자기 돌봄이 먼저 필요한 상태입니다.',
    kwUp: ['성숙한 여유', '배려와 매력'],
    kwRev: ['예민함 주의', '내 마음 먼저']
  },
  {
    rankKey: 'king',
    numberLabel: '왕',
    titleSuffixKo: '왕 (숙련된 리더)',
    titleSuffixEn: 'King',
    themeUpright: '풍부한 경험과 흔들리지 않는 노련함으로 판 전체를 이끌고 든든하게 책임지는 최고의 실력자입니다.',
    themeReversed: '경험을 믿고 너무 고집을 부리거나 리더의 무게감 때문에 스트레스를 받고 있습니다.',
    kwUp: ['든든한 리더십', '노련한 해결'],
    kwRev: ['고집 내려놓기', '권위 점검']
  }
];

interface SuitMeta {
  suit: 'wands' | 'cups' | 'swords' | 'pentacles';
  nameKo: string;
  nameEn: string;
  elementKo: string;
  domainWord: string;
  symbolMetaphor: string;
  loveTone: string;
  moneyTone: string;
  workTone: string;
  actionTone: string;
}

const SUIT_META: SuitMeta[] = [
  {
    suit: 'wands',
    nameKo: '완드',
    nameEn: 'Wands',
    elementKo: '불 · 열정과 추진력',
    domainWord: '행동·도전·일',
    symbolMetaphor: '새싹이 돋아난 활기찬 나무 지팡이',
    loveTone: '솔직하게 먼저 표현하고 함께 액티비티를 즐기면 사이가 뜨겁게 가까워집니다.',
    moneyTone: '새로운 수입 아이디어나 활동적인 일에서 돈이 도는 흐름입니다. 성급한 지출만 피하세요.',
    workTone: '열정과 실행력이 빛나는 때입니다. 주도적으로 아이디어를 밀어붙이면 인정받습니다.',
    actionTone: '생각만 하던 일을 오늘 5분이라도 직접 몸으로 움직여 시작해 보세요.'
  },
  {
    suit: 'cups',
    nameKo: '컵',
    nameEn: 'Cups',
    elementKo: '물 · 감정과 진심',
    domainWord: '마음·연애·인간관계',
    symbolMetaphor: '마음의 정과 위로를 담아 건네는 황금 성배',
    loveTone: '마음이 오가고 다정한 공감이 깊어지는 흐름입니다. 진심을 따뜻하게 전해보세요.',
    moneyTone: '인간관계를 통한 정보나 기분 좋은 보상이 들어오지만, 감정적 선물 지출은 조절하세요.',
    workTone: '사람과 소통하고 배려하는 협업, 상담, 서비스, 감성 기획에서 좋은 호응을 얻습니다.',
    actionTone: '마음에 떠오른 고마운 사람에게 따뜻한 안부 한 줄을 보내보세요.'
  },
  {
    suit: 'swords',
    nameKo: '소드',
    nameEn: 'Swords',
    elementKo: '바람 · 생각과 결단',
    domainWord: '판단·대화·문제해결',
    symbolMetaphor: '복잡한 구름을 가르고 진실을 비추는 맑은 검',
    loveTone: '애매하게 넘기기보다 서로 오해 없는 차분한 대화가 관계를 깔끔하게 풀어줍니다.',
    moneyTone: '숫자와 조건을 냉정하게 계산하고 불필요한 지출을 딱 끊어내면 재정이 살아납니다.',
    workTone: '분석력, 문서 정리, 논리적인 설득, 명확한 결단이 큰 성과를 만들어 줍니다.',
    actionTone: '머릿속 복잡한 고민을 종이에 3줄로 정리해 가장 핵심 문제부터 결정해 보세요.'
  },
  {
    suit: 'pentacles',
    nameKo: '펜타클',
    nameEn: 'Pentacles',
    elementKo: '땅 · 현실과 실속',
    domainWord: '돈·직장·건강·결과',
    symbolMetaphor: '차곡차곡 쌓여 단단한 결실을 맺는 황금 동전',
    loveTone: '화려한 말보다 소소한 약속을 지키는 한결같은 믿음이 사랑을 든든하게 만듭니다.',
    moneyTone: '실속 있고 꾸준한 수익과 자산 관리에 매우 유리한 현실 감각이 살아납니다.',
    workTone: '성실하게 쌓아온 실무 능력과 꼼꼼함이 확실한 보상과 신뢰로 돌아옵니다.',
    actionTone: '오늘 지출 내역을 가볍게 확인하거나 내 몸을 챙기는 건강한 루틴 하나를 실행하세요.'
  }
];

function buildMinorArcana(): TarotCardData[] {
  const cards: TarotCardData[] = [];
  for (const meta of SUIT_META) {
    for (const rank of MINOR_RANKS) {
      const isSwordTension = meta.suit === 'swords' && ['5', '8', '9', '10'].includes(rank.rankKey);
      const isCupLoss = meta.suit === 'cups' && ['5', '8'].includes(rank.rankKey);
      const isPentaclePinch = meta.suit === 'pentacles' && rank.rankKey === '5';

      let easyOneLinerUpright = `${meta.domainWord} 분야에서 '${rank.kwUp[0]}' 기운이 찾아왔습니다. ${rank.themeUpright}`;
      let easyOneLinerReversed = `${meta.domainWord} 흐름이 '${rank.kwRev[0]}' 상태입니다. ${rank.themeReversed}`;

      if (isSwordTension) {
        easyOneLinerUpright = `생각과 걱정이 많아 마음이 무겁지만, 사실 곧 끝이 보이고 정리될 고민이니 너무 겁먹지 마세요.`;
        easyOneLinerReversed = `길고 답답했던 생각의 터널에서 이제 서서히 벗어나 숨통이 트이기 시작하는 신호입니다.`;
      } else if (isCupLoss) {
        easyOneLinerUpright = `아쉬운 마음에만 시선을 두지 마세요. 아직 내 뒤에 남아 있는 소중한 기회와 인연이 기다립니다.`;
        easyOneLinerReversed = `서운했던 감정이 가라앉고, 지금 내 곁에 있는 좋은 사람들을 다시 발견하게 됩니다.`;
      } else if (isPentaclePinch) {
        easyOneLinerUpright = `현실적으로 빠듯하게 느껴질 수 있지만 혼자 끙끙 앓지 마세요. 바로 곁에 도움을 구할 곳이 있습니다.`;
        easyOneLinerReversed = `어려웠던 자금이나 컨디션 고비를 넘기고 서서히 회복의 빛이 비치기 시작합니다.`;
      }

      cards.push({
        id: `${meta.suit}-${rank.rankKey}`,
        numberLabel: rank.numberLabel,
        arcana: 'minor',
        suit: meta.suit,
        nameKo: `${meta.nameKo} ${rank.titleSuffixKo}`,
        nameEn: `${rank.titleSuffixEn} of ${meta.nameEn}`,
        elementKo: meta.elementKo,
        symbolHint: `${meta.symbolMetaphor} — ${rank.kwUp[0]}의 흐름`,
        uprightKeywords: [rank.kwUp[0], rank.kwUp[1], meta.domainWord.split('·')[0]],
        reversedKeywords: [rank.kwRev[0], rank.kwRev[1], '점검 필요'],
        easyOneLinerUpright,
        easyOneLinerReversed,
        uprightMeaning: `${meta.nameKo}(${meta.elementKo}) 기운이 '${rank.titleSuffixKo}' 단계로 나타났습니다. ${rank.themeUpright} 일상에서는 ${meta.domainWord} 영역에서 차분하게 중심을 잡고 한 걸음씩 실행할 때 가장 좋은 결과로 연결됩니다.`,
        reversedMeaning: `${meta.nameKo} ${rank.titleSuffixKo} 카드가 반대로 놓였을 때는 에너지가 밖으로 뻗기보다 안에서 잠시 막히거나 점검을 요구하는 신호입니다. ${rank.themeReversed} 무리해서 밀어붙이기보다 속도를 조절해 빈틈을 채워 주세요.`,
        loveAdvice: meta.loveTone,
        moneyAdvice: meta.moneyTone,
        workAdvice: meta.workTone,
        todayAction: meta.actionTone
      });
    }
  }
  return cards;
}

export const MINOR_ARCANA: TarotCardData[] = buildMinorArcana();
export const ALL_TAROT_CARDS: TarotCardData[] = [...MAJOR_ARCANA, ...MINOR_ARCANA];
