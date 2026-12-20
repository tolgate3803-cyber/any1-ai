// 오주 메시지 타로 — 카드 뽑기·미리보기·자체 해석 엔진(폴백)·스레드 홍보 글
import crypto from 'crypto';
import { DECK, DECK_BY_ID, SPREAD_POSITIONS, CATEGORIES, CATEGORY_LIST, PRODUCTS } from './tarot-cards.js';

export { DECK, DECK_BY_ID, SPREAD_POSITIONS, CATEGORIES, CATEGORY_LIST, PRODUCTS };

export function shuffle(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** count장을 뽑아 [{ id, reversed }] 로 돌려줍니다. */
export function drawMany(count = 5) {
  const n = Math.max(1, Math.min(DECK.length, Number(count) || 5));
  const picked = shuffle(DECK).slice(0, n);
  return picked.map((c) => ({ id: c.id, reversed: crypto.randomInt(0, 2) === 1 }));
}

/** 5장을 뽑아 [{ id, reversed }] 로 돌려줍니다. */
export function drawFive() {
  return drawMany(SPREAD_POSITIONS.length);
}

/** 저장용 축약 카드 배열이 올바른지 검사합니다. */
export function normalizeCardSelection(cards, count = SPREAD_POSITIONS.length) {
  if (!Array.isArray(cards)) return null;
  const out = [];
  const seen = new Set();
  for (const item of cards) {
    if (!item || typeof item !== 'object') return null;
    const id = String(item.id || '');
    if (!DECK_BY_ID[id] || seen.has(id)) return null;
    seen.add(id);
    out.push({ id, reversed: Boolean(item.reversed) });
  }
  if (out.length !== count) return null;
  return out;
}

/** 축약 카드 배열을 화면·프롬프트용 상세 카드로 펼칩니다. */
export function expandCards(cards) {
  return cards.map((c, i) => {
    const card = DECK_BY_ID[c.id];
    const pos = SPREAD_POSITIONS[i] || SPREAD_POSITIONS[SPREAD_POSITIONS.length - 1];
    const direction = c.reversed ? '역방향' : '정방향';
    return {
      index: i + 1,
      id: card.id,
      num: card.num,
      name: card.name,
      nameEn: card.nameEn,
      symbol: card.symbol,
      image: `/cards/${card.id}.webp`,
      arcana: card.arcana,
      suitName: card.suitName,
      element: card.element,
      keywords: card.keywords,
      reversed: Boolean(c.reversed),
      direction,
      meaning: c.reversed ? card.reversed : card.upright,
      advice: card.advice,
      positionKey: pos.key,
      positionLabel: pos.label,
      positionHint: pos.hint
    };
  });
}

function pick(arr, seed) {
  // 같은 입력에는 같은 문장이 나오도록 가벼운 해시 선택 (결정적)
  return arr[Math.abs(seed) % arr.length];
}

function hashSeed(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return h;
}

function withAnd(word) {
  const w = String(word || '').trim();
  if (!w) return '';
  const code = w.charCodeAt(w.length - 1);
  const hasBatchim = code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 !== 0;
  return `${w}${hasBatchim ? '과' : '와'}`;
}

/**
 * 무료 맛보기 문장 (핵심 1~2문장)
 */
export function buildPreviewMessage({ name, category, concern, cards }) {
  const c = expandCards(cards);
  const cat = CATEGORIES[category] || CATEGORIES.love;
  const first = c[0];
  const key = c[2];
  const last = c[4];
  const who = name ? `${name}님` : '당신';
  const seed = hashSeed(`${name}|${category}|${concern}|${first.id}${last.id}`);

  const openers = [
    `지금 ${who}의 자리에는 「${first.name}」${first.direction} 카드가 놓여 있습니다. ${first.keywords[0]}의 기운이 ${concern ? '그 고민 속에' : '마음속에'} 먼저 비치고 있어요.`,
    `${who} 마음의 첫 장은 「${first.name}」${first.direction}입니다. 지금은 ${withAnd(first.keywords[0])} ${first.keywords[1]} 사이에서 답을 찾고 계시네요.`
  ];
  const closers = [
    `그리고 한 달 뒤의 메시지는 「${last.name}」${last.direction} — ${last.keywords[0]} 쪽으로 흐름이 열린다고 말하고 있습니다.`,
    `마지막 장 「${last.name}」${last.direction}는 ${last.keywords[0]}의 때가 다가온다고 속삭입니다. 그 열쇠는 「${key.name}」${key.direction}(${key.keywords[0]})에 있어요.`
  ];
  const ask = `전체 편지에서는 다섯 장의 카드가 보내는 자세한 이야기와 질문 네 가지에 대한 답을 담아 드립니다.`;
  return `${pick(openers, seed)} ${pick(closers, Math.floor(seed / 7))} ${ask}`;
}

// ---------------------------------------------------------------------------
// 자체 해석 엔진 (Gemini 가용하지 않을 때 쓰는 풍부한 편지형 폴백)
// ---------------------------------------------------------------------------

function categoryOpening(category, name) {
  const who = name ? `${name}님` : '당신';
  const map = {
    reunion: `${who}께서는 다시 이어지고 싶은 마음과, 또 상처받을지 모른다는 두려움 사이에서 편지를 쓰고 계실 거예요. 헤어진 뒤의 시간은 마음이 가장 길게 늘어지는 시간이지요. 오늘 펼친 다섯 장의 카드는 그 시간 속에서 ${who}께서 놓치고 있는 것, 그리고 상대의 마음이 어느 쪽을 향하고 있는지를 조용히 비춰 주고 있습니다.`,
    love: `${who}께서는 누군가를 좋아하는 마음, 혹은 새로운 인연을 기다리는 설렘과 불안을 안고 이 편지를 열어 주셨어요. 사랑은 마음만으로는 풀리지 않는 숙제가 하나씩 있지요. 오늘 다섯 장의 카드는 지금 ${who}의 마음을 가로막고 있는 것과, 관계가 흘러갈 방향을 따뜻하게 비춰 주고 있습니다.`,
    work: `${who}께서는 일과 사업의 갈림길에서 앞날을 가늠하고 계실 거예요. 애쓴 만큼 결과가 보이지 않을 때일수록 마음은 조급해지기 마련이지요. 오늘 다섯 장의 카드는 지금의 흐름에서 어떤 기회를 붙잡아야 하는지, 무엇을 조심해야 하는지를 차분히 알려 주고 있습니다.`,
    money: `${who}께서는 돈의 흐름이 막혀 답답한 마음, 혹은 앞으로의 살림이 걱정되어 이 편지를 열어 주셨어요. 돈은 숫자이지만, 그 뒤에는 늘 ${who}의 생활과 가족과 꿈이 함께 놓여 있지요. 오늘 다섯 장의 카드는 막힌 흐름의 이유와 돈이 다시 돌기 시작하는 때를 솔직하게 보여 주고 있습니다.`,
    relation: `${who}께서는 가까운 사람과의 오해나 거리감 때문에 마음이 무거우셨을 거예요. 사람 사이의 일은 정답이 없어서 더 오래 마음에 남지요. 오늘 다섯 장의 카드는 그 사람의 속마음과, 관계의 빗장을 풀 열쇠를 조심스레 가리키고 있습니다.`
  };
  return map[category] || map.love;
}

const POSITION_LEADS = {
  now: ['첫 번째 카드는 지금 내 자리 — 현재의 상황과 마음을 보여 줍니다.', '지금 내 자리에 놓인 카드는'],
  hidden: ['두 번째 카드는 숨은 빗장 — 문제의 원인과 상대의 속마음을 비춥니다.', '겉으로 잘 보이지 않는 빗장은'],
  key: ['세 번째 카드는 흐름의 열쇠 — 지금 해야 할 일을 알려 줍니다.', '지금 흐름을 여는 열쇠는'],
  seed: ['네 번째 카드는 다가오는 씨앗 — 기회와 변화의 조짐을 보여 줍니다.', '앞으로 다가오는 씨앗은'],
  message: ['다섯 번째 카드는 한 달 뒤의 메시지 — 앞으로의 방향과 결론을 말합니다.', '마지막 카드는 한 달 뒤의 메시지입니다.']
};

function cardParagraph(card, category) {
  const dirWord = card.reversed ? '역방향으로' : '정방향으로';
  const extra = {
    reunion: card.reversed
      ? '이 카드가 뒤집혀 나온 것은 그 마음이 아직 정리되지 않았거나, 겉으로 드러내지 못하고 있음을 뜻합니다. 억지로 밀어붙이기보다 한 박자 쉬어 가라는 신호로 읽어 주세요.'
      : '이 카드가 바로 서서 나온 것은 다시 마음을 열 준비가 되어 가고 있음을 뜻합니다. 작은 계기 하나가 물꼬를 틀 수 있습니다.',
    love: card.reversed
      ? '카드가 뒤집혀 나온 것은 감정이 겉도는 부분이 있음을 보여 줍니다. 상대를 탓하기보다 내가 정말 원하는 마음이 무엇인지 먼저 들여다보세요.'
      : '카드가 바로 서서 나온 것은 마음이 한 방향으로 모이고 있음을 뜻합니다. 솔직한 표현이 관계를 한 걸음 앞으로 데려갑니다.',
    work: card.reversed
      ? '카드가 뒤집혀 나온 것은 준비가 조금 부족하거나 방향이 흐트러진 부분이 있음을 알려 줍니다. 서두르지 말고 기반을 다시 점검해 보세요.'
      : '카드가 바로 서서 나온 것은 힘을 실어 줄 흐름이 지금 열려 있음을 뜻합니다. 미루지 말고 한 가지에 집중해 보세요.',
    money: card.reversed
      ? '카드가 뒤집혀 나온 것은 새는 곳이 있거나 계획이 현실과 어긋난 부분이 있음을 보여 줍니다. 숫자를 정확히 적어 보는 것부터 시작해 보세요.'
      : '카드가 바로 서서 나온 것은 돈의 흐름이 열릴 조건이 갖춰지고 있음을 뜻합니다. 작은 수입도 소중히 챙기면 씨앗이 됩니다.',
    relation: card.reversed
      ? '카드가 뒤집혀 나온 것은 서로의 말이 엇갈려 오해가 쌓여 있음을 보여 줍니다. 먼저 내 쪽의 말투부터 점검해 보라는 신호입니다.'
      : '카드가 바로 서서 나온 것은 관계에 아직 따뜻한 온기가 남아 있음을 뜻합니다. 먼저 손을 내미는 쪽이 되어 보세요.'
  }[category] || '';
  return `「${card.name}」(${card.direction}) 카드입니다. ${card.meaning} ${extra} 이 자리에서 카드가 건네는 한마디는 "${card.advice}"입니다.`;
}

function answerForQuestion(question, card, category) {
  const q = (question || '').trim() || '지금 제게 필요한 메시지는 무엇인가요?';
  const dir = card.reversed ? '역방향' : '정방향';
  const open = pick([
    `이 질문에는 「${card.name}」${dir} 카드가 답하고 있습니다.`,
    `질문에 대한 카드의 대답은 「${card.name}」${dir}입니다.`,
    `이 물음 앞에 놓인 카드는 「${card.name}」${dir}입니다.`
  ], hashSeed(q + card.id));
  const body = card.reversed
    ? ` 카드가 뒤집혀 나왔으니 지금은 흐름이 더디거나 마음이 흔들리는 때로 읽힙니다. ${card.meaning}`
    : ` ${card.meaning}`;
  const catLine = {
    reunion: ' 그러니 연락의 시기와 말투를 재는 일보다, 먼저 내 마음이 편안해지는 순서를 지켜 가세요.',
    love: ' 자기 마음을 먼저 알아야 상대의 마음도 보입니다. 조급해하지 말고 한 걸음씩 확인해 가세요.',
    work: ' 결정을 서두르지 말고 확실한 것부터 하나씩 정리해 나가면 길이 분명해집니다.',
    money: ' 돈의 일은 감정이 아니라 기록으로 풀어야 합니다. 수입과 지출을 한 장에 정리해 보세요.',
    relation: ' 상대를 바꾸기보다 내가 할 수 있는 한 가지만 바꿔 보는 것이 관계를 움직입니다.'
  }[category] || '';
  return `${open}${body}${catLine} 카드의 조언은 "${card.advice}"입니다.`;
}

export function fallbackReport({ name, category, concern, questions, cards }) {
  const who = name ? `${name}님` : '당신';
  const cat = CATEGORIES[category] || CATEGORIES.love;
  const expanded = expandCards(cards);
  const qs = [0, 1, 2, 3].map((i) => (questions && questions[i] ? String(questions[i]).trim() : cat.questions[i]));
  const today = new Date();
  const dateLabel = `${today.getFullYear()}년 ${today.getMonth() + 1}월 ${today.getDate()}일`;

  const lines = [];
  lines.push('[인사]');
  lines.push(`To. ${who}께`);
  lines.push('');
  lines.push(`${who}, 안녕하세요. 메시지 타로의 '오주'입니다.`);
  lines.push(`${dateLabel}, ${who}의 고민을 읽고 다섯 장의 카드를 펼쳤습니다.`);
  lines.push(categoryOpening(category, name));
  if (concern) {
    lines.push('');
    lines.push(`"${concern}"`);
    lines.push('');
    lines.push(`이 이야기를 마음에 담고 카드를 한 장씩 뒤집어 보았습니다. 카드는 놀라울 만큼 ${who}의 지금을 솔직하게 비추고 있었습니다.`);
  }
  lines.push('');
  lines.push('[뽑힌 다섯 장의 카드]');
  expanded.forEach((c) => {
    lines.push(`${c.index}. ${c.positionLabel} — ${c.name} (${c.direction}) [${c.keywords.join(', ')}]`);
  });
  lines.push('');
  lines.push('[카드별 깊은 이야기]');
  expanded.forEach((c) => {
    const leadList = POSITION_LEADS[c.positionKey] || POSITION_LEADS.now;
    const lead = pick(leadList, hashSeed(c.id + c.positionKey));
    lines.push(`${c.index}. ${c.positionLabel} · ${c.name} (${c.direction})`);
    lines.push(`${lead} ${cardParagraph(c, category)}`);
    lines.push('');
  });
  lines.push('[질문에 대한 답]');
  qs.forEach((q, i) => {
    const cardForQ = expanded[Math.min(i, expanded.length - 1)];
    lines.push(`Q${i + 1}. ${q}`);
    lines.push(`A. ${answerForQuestion(q, cardForQ, category)}`);
    lines.push('');
  });
  lines.push('[앞으로의 세 가지 조언]');
  const a0 = expanded[2];
  const a1 = expanded[0];
  const a2 = expanded[4];
  lines.push(`1. ${a0.advice} — 「${a0.name}」 카드가 오늘의 열쇠로 말해 줍니다.`);
  lines.push(`2. ${a1.advice} — 지금 내 자리의 「${a1.name}」 카드가 놓치지 말라고 속삭입니다.`);
  lines.push(`3. ${a2.advice} — 한 달 뒤의 「${a2.name}」 카드를 믿고 한 걸음씩 나아가세요.`);
  lines.push('');
  lines.push('[맺음말]');
  lines.push(`${who}, 카드는 미래를 딱 잘라 말하는 것이 아니라, 지금 ${who}이 걸어갈 길에 등불을 하나 켜 주는 것입니다.`);
  lines.push(`오늘의 편지가 마음을 조금이나마 가볍게 해 드리길 바랍니다. 힘든 순간에도 ${who}의 걸음이 반드시 빛나는 때가 옵니다.`);
  lines.push('');
  lines.push('오주 메시지 타로 · 오주소프트 드림');
  return lines.join('\n');
}

export function fallbackKakaoReply({ name, category, concern, cards }) {
  const who = name ? (/님$/.test(name) ? name : `${name}님`) : '고객님';
  const cat = CATEGORIES[category] || CATEGORIES.love;
  const c = expandCards(cards);
  const bubbles = [];
  bubbles.push(`${who}, 안녕하세요~ 오주 메시지 타로입니다 🔮\n오늘 얘기해 주신 고민 잘 읽어봤어요. ${concern ? `"${concern.slice(0, 60)}"` : '마음이 답답하셨겠어요.'} 카드 5장 펼쳐서 하나씩 같이 볼게요.`);
  bubbles.push(`1번 자리, 지금 마음을 보면 「${c[0].name}」 ${c[0].direction} 카드가 나왔어요.\n${c[0].meaning}\n지금은 ${c[0].keywords.join(', ')} 흐름이 먼저 보여요.`);
  bubbles.push(`2번 자리, 숨은 빗장은 「${c[1].name}」 ${c[1].direction}예요.\n${c[1].meaning}\n겉으로 보이는 것과 속마음이 조금 다를 수 있다는 신호예요.`);
  bubbles.push(`3번 자리, 열쇠는 「${c[2].name}」 ${c[2].direction} 카드입니다.\n${c[2].meaning}\n${c[2].advice} 이게 지금 제일 중요한 한 수예요.`);
  bubbles.push(`마지막으로 「${c[4].name}」 ${c[4].direction}는 ${c[4].keywords[0]} 쪽으로 흐름이 열린다고 말해요.\n${c[4].advice}\n${cat.label}에서 ${who}의 이야기, 더 궁금한 부분 있으면 편하게 물어보세요 :)`);
  return bubbles.slice(0, 5);
}

// ---------------------------------------------------------------------------
// 스레드(Threads) 홍보 글 3종
// ---------------------------------------------------------------------------

export const THREAD_TOPICS = {
  reunion: { key: 'reunion', label: '재회운', emoji: '💭' },
  love: { key: 'love', label: '연애운', emoji: '💕' },
  money: { key: 'money', label: '금전운', emoji: '💰' },
  work: { key: 'work', label: '이직운', emoji: '💼' }
};

export function buildThreadsPosts(topicKey, siteUrl) {
  const url = (siteUrl || 'https://ojutarot.onrender.com').replace(/\/+$/, '');
  const topic = THREAD_TOPICS[topicKey] || THREAD_TOPICS.reunion;
  const posts = {
    reunion: [
      `밤마다 그 사람 이름을 검색하고 있나요? 🔮\n\n헤어진 뒤 상대의 속마음, 다시 이어질 시점과 계기를\n5장의 타로 카드가 한 통의 편지로 답해 드려요.\n\n무료 맛보기로 카드 먼저 펼쳐 보세요 → ${url}\n#재회운 #메시지타로`,
      `‘아직 끝난 게 아닐까’ 싶은 순간, 카드에게 물어보세요.\n\n재회운도 사람마다 이유가 다 달라요.\n당신의 상황에 맞춘 질문 4개와 5장의 카드 해석을\n편지처럼 정성껏 담아 드립니다.\n\n지금 무료 맛보기 가능 → ${url}`,
      `재회는 타이밍보다 ‘마음의 정리’에서 시작됩니다.\n\n상대의 진심, 갈등의 빗장, 다시 이어질 계기를\n타로 카드 5장으로 차분히 읽어 드려요.\n\n오늘 하루, 카드 한 장에 내 마음을 맡겨 보세요 → ${url}\n#재회 #타로`
    ],
    love: [
      `그 사람은 나를 어떻게 생각하고 있을까? 💕\n\n괜히 말투 하나에 밤을 새우셨다면,\n5장의 타로 카드가 상대의 마음과 관계의 흐름을\n솔직하고 다정하게 풀어 드려요.\n\n무료 맛보기로 먼저 확인해 보세요 → ${url}\n#연애운 #메시지타로`,
      `좋아할수록 조급해지는 마음, 카드에게 물어보세요.\n\n지금 내 마음을 가로막는 것,\n그리고 관계가 한 걸음 나아갈 시기까지\n질문 4개에 맞춰 편지처럼 답해 드립니다.\n\n→ ${url}`,
      `설렘과 불안 사이에서 흔들리는 연애운 ✨\n\n당신의 카드 5장을 펼치면\n지금 해야 할 말과 조심해야 할 말이 보입니다.\n\n무료 맛보기 → ${url}\n#연애 #타로카드`
    ],
    money: [
      `왜 돈이 모이지 않을까요? 💰\n\n막힌 흐름에는 꼭 이유가 있어요.\n5장의 타로 카드로 돈이 새는 자리와\n다시 들어오는 시기를 한 통의 편지로 짚어 드립니다.\n\n무료 맛보기 → ${url}\n#금전운 #메시지타로`,
      `월급은 나는데 통장은 늘 비어 있다면,\n새는 돈의 자리부터 확인해 보세요.\n\n질문 4개에 맞춘 5장 카드 해석으로\n올해 돈의 흐름을 정리해 드려요.\n\n→ ${url}`,
      `금전운은 ‘벌이’보다 ‘지키기’에서 갈립니다.\n\n지금 내게 맞는 돈 버는 방향과\n조심해야 할 지출의 신호를 카드로 읽어 드려요.\n\n→ ${url}\n#금전운 #타로`
    ],
    work: [
      `이직, 지금 해야 할까요? 💼\n\n5장의 타로 카드가 지금 일의 흐름과\n옮기기에 좋은 때, 조심할 사람을 짚어 드립니다.\n\n무료 맛보기로 카드 먼저 펼쳐 보세요 → ${url}\n#이직운 #메시지타로`,
      `일이 안 풀릴 때는 방향을 바꿔 보는 것도 방법이에요.\n\n사업운·직장운 고민을 질문 4개와\n카드 5장으로 편지처럼 정리해 드립니다.\n\n→ ${url}`,
      `새해 이직을 고민 중이라면 🔮\n\n지금 기회인지, 조금 더 기다릴 때인지\n카드가 보내는 신호를 편지로 받아 보세요.\n\n→ ${url}\n#이직 #직장운`
    ]
  };
  return (posts[topicKey] || posts.reunion).map((text, i) => ({ variant: String.fromCharCode(65 + i), topic: topic.label, text }));
}
