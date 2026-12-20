// 오주 메시지 타로 — Gemini REST 호출과 프롬프트
import { CATEGORIES } from './tarot-engine.js';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
// 지금 무료 키에서 실제로 응답하는 모델부터 순서대로 시도합니다.
const MODEL_CHAIN = ['gemini-2.5-flash', 'gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-4-hydrogen'];
const MODEL_COOLDOWN_MS = 5 * 60 * 1000;
const modelCooldown = new Map(); // model -> until timestamp

export function geminiConfigured() {
  return Boolean((process.env.GEMINI_API_KEY || '').trim());
}

function pickModels() {
  const now = Date.now();
  const ready = MODEL_CHAIN.filter((m) => (modelCooldown.get(m) || 0) < now);
  return ready.length ? ready : MODEL_CHAIN;
}

function markCooldown(model) {
  modelCooldown.set(model, Date.now() + MODEL_COOLDOWN_MS);
}

async function callGemini({ system, prompt, maxOutputTokens = 4096, temperature = 0.85, timeoutMs = 28000 }) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) throw new Error('no_gemini_key');
  let lastErr = null;

  for (const model of pickModels()) {
    const url = `${API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body = {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature, maxOutputTokens, topP: 0.95 }
    };
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        console.warn(`[gemini] ${model} HTTP ${res.status} ${detail.slice(0, 140)}`);
        if (res.status === 503 || res.status === 429 || res.status === 500 || res.status === 404) markCooldown(model);
        lastErr = new Error(`gemini_${res.status}`);
        continue;
      }
      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const text = parts.map((p) => p?.text || '').join('').trim();
      if (!text) {
        console.warn(`[gemini] ${model} empty response (finishReason=${data?.candidates?.[0]?.finishReason})`);
        lastErr = new Error('gemini_empty');
        continue;
      }
      return { text, model };
    } catch (err) {
      console.warn(`[gemini] ${model} failed: ${err?.name === 'TimeoutError' ? 'timeout' : err?.message}`);
      lastErr = err;
      if (err?.name === 'TimeoutError') markCooldown(model);
    }
  }
  throw lastErr || new Error('gemini_unavailable');
}

export function normalizeReportText(raw) {
  let text = String(raw || '').replace(/\r\n/g, '\n');
  text = text.replace(/^```[a-zA-Z]*\s*\n?/gm, '').replace(/^```\s*$/gm, '');
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/^#{1,6}\s*/gm, '');
  // 【제목】 또는 ## 제목 → [제목]
  text = text.replace(/^[ \t]*【\s*(.+?)\s*】[ \t]*$/gm, '[$1]');
  // 첫머리 인사말 등을 [인사] 섹션으로 보정
  const known = ['인사', '뽑힌 다섯 장의 카드', '카드별 깊은 이야기', '질문에 대한 답', '앞으로의 세 가지 조언', '맺음말'];
  if (!/^\[인사\]/m.test(text)) {
    const idx = text.indexOf('[');
    if (idx > 0) text = `[인사]\n${text.slice(0, idx).trim()}\n\n${text.slice(idx)}`;
    else if (idx !== 0) text = `[인사]\n${text}`;
  }
  // 알려진 섹션 이름이 아닌 [ ] 제목이 heading 처럼 쓰였다면 그대로 두되, 빈 줄 정리
  text = text.replace(/\n{3,}/g, '\n\n').trim();
  void known;
  return text;
}

function cardLines(cards) {
  return cards
    .map((c) => `${c.index}. [${c.positionLabel}] (${c.positionHint}) — ${c.name} (${c.direction}) · 키워드: ${c.keywords.join(', ')}\n   정방향 의미: ${c.upright}\n   역방향 의미: ${c.reversed}\n   한 줄 조언: ${c.advice}`)
    .join('\n');
}

/**
 * AI가 가끔 카드 이름을 바꿔 쓰기 때문에, 우리가 뽑은 5장 기준으로
 * [뽑힌 다섯 장의 카드] 목록과 [카드별 깊은 이야기] 소제목을 정확히 고정합니다.
 */
export function enforceCanonicalCards(report, expanded) {
  const canonicalLine = (c) => `${c.index}. ${c.positionLabel} — ${c.name} (${c.direction})`;
  const canonicalHead = (c) => `${c.index}. ${c.positionLabel} · ${c.name} (${c.direction})`;
  const lines = String(report || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let section = '';
  let inCardList = false;
  let cardListWritten = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    const sec = trimmed.match(/^\[(.+?)\]$/);
    if (sec) {
      // 이전 카드 목록 섹션이 비어 있었다면 여기서 채워 넣기
      if (inCardList && !cardListWritten) {
        expanded.forEach((c) => out.push(canonicalLine(c)));
        out.push('');
      }
      section = sec[1];
      inCardList = section.includes('뽑힌') || section === '카드 목록';
      cardListWritten = false;
      out.push(raw);
      continue;
    }
    if (inCardList) {
      if (!trimmed) continue;
      if (!cardListWritten) {
        expanded.forEach((c) => out.push(canonicalLine(c)));
        out.push('');
        cardListWritten = true;
      }
      continue;
    }
    if (section.includes('카드별')) {
      const m = trimmed.match(/^(\d)\s*[.)]\s*/);
      if (m) {
        const c = expanded[Number(m[1]) - 1];
        if (c) { out.push(canonicalHead(c)); continue; }
      }
    }
    out.push(raw);
  }
  if (inCardList && !cardListWritten) {
    expanded.forEach((c) => out.push(canonicalLine(c)));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export async function generateReportWithGemini({ name, category, concern, questions, cards, expanded }) {
  const cat = CATEGORIES[category] || CATEGORIES.love;
  const who = name || '고객님';
  const system = [
    "너는 '오주 메시지 타로'의 타로 상담가 '오주'입니다.",
    '너는 지금 내담자에게 보내는 편지형 타로 리포트를 한국어로 작성합니다.',
    '규칙:',
    '1. 반드시 한국어 존댓말(~해요, ~습니다)로, 따뜻하고 차분하고 신뢰감 있는 편지체로 씁니다.',
    '2. 내담자의 이름을 자연스럽게 부릅니다.',
    '3. 아래 대괄호 제목을 정확히 이 순서와 표기로 사용합니다. 제목 앞뒤에는 다른 기호(##, ** 등)를 쓰지 않습니다:',
    '   [인사]',
    '   [뽑힌 다섯 장의 카드]',
    '   [카드별 깊은 이야기]',
    '   [질문에 대한 답]',
    '   [앞으로의 세 가지 조언]',
    '   [맺음말]',
    '4. [뽑힌 다섯 장의 카드]에는 "1. 위치 — 카드명 (정방향/역방향)" 형식으로 5장을 적습니다.',
    '5. [카드별 깊은 이야기]에는 "1. 위치 · 카드명 (정방향/역방향)" 소제목 아래 각 카드마다 3~4문장으로 구체적으로 풀이합니다.',
    '6. [질문에 대한 답]에는 "Q1. 질문" 다음 줄에 "A. 답변" 형식으로 질문 4개에 각각 답합니다. 답변은 각 2~3문장으로, 카드의 의미와 연결해 씁니다.',
    '7. [앞으로의 세 가지 조언]에는 실행할 수 있는 구체적인 조언 3가지를 "1. ..." 형식으로 적습니다.',
    '8. [맺음말]은 위로와 격려로 마무리하고, 마지막 줄에 "오주 메시지 타로 · 오주소프트 드림"을 넣습니다.',
    '9. 분량은 전체 1,800자 이상으로 충분히 길고 풍부하게 씁니다.',
    '10. 단정적인 예언("100% 재회합니다", "반드시 돈을 법니다"), 공포 조장, 의료·법률·투자에 대한 단정은 하지 않습니다. 타로는 참고와 위로를 위한 해석임을 자연스럽게 전합니다.',
    '11. 내담자의 고민과 질문 내용을 직접 언급하며 개인화합니다.'
  ].join('\n');

  const prompt = [
    `내담자 이름: ${who}`,
    `고민 분류: ${cat.label} (${cat.emoji})`,
    `고민 상황: ${concern || '(따로 적지 않음 — 분류에 맞춰 일반적으로 풀어 주세요)'}`,
    '',
    '내담자가 적은 질문 4개:',
    questions.map((q, i) => `Q${i + 1}. ${q}`).join('\n'),
    '',
    '오늘 뽑힌 다섯 장의 카드 (이 카드와 방향을 반드시 그대로 사용):',
    cardLines(expanded),
    '',
    `위 내용으로 ${who}께 드리는 [인사]부터 [맺음말]까지 편지형 타로 리포트를 작성해 주세요.`
  ].join('\n');

  const { text, model } = await callGemini({ system, prompt, maxOutputTokens: 4096, temperature: 0.85, timeoutMs: 30000 });
  let report = normalizeReportText(text);
  if (report.length < 600) throw new Error('gemini_report_too_short');
  report = enforceCanonicalCards(report, expanded);
  return { report, model, source: 'gemini' };
}

export async function generateKakaoWithGemini({ name, category, concern, cards, expanded }) {
  const cat = CATEGORIES[category] || CATEGORIES.love;
  const who = name || '고객님';
  const system = [
    '너는 카카오톡으로 실시간 타로 상담을 하는 상담가입니다.',
    '답변은 카톡 말풍선 4개 또는 5개로 나누어 보낼 수 있게 작성합니다.',
    '각 말풍선은 2~3문장, 160자 이내로 짧고 다정한 존댓말(~요/~세요)로 씁니다.',
    '말풍선과 말풍선 사이에는 한 줄에 정확히 --- 만 씁니다.',
    '번호, 제목, 마크다운, 이모지 남발은 쓰지 않습니다(이모지는 1~2개만).',
    '첫 말풍선은 인사와 공감, 가운데는 카드 5장의 핵심 해석, 마지막은 구체적인 조언과 가벼운 질문으로 끝냅니다.',
    '단정적인 예언이나 공포 조장은 하지 않습니다.'
  ].join('\n');
  const prompt = [
    `고객 이름: ${who}`,
    `고민 분류: ${cat.label}`,
    `고객 고민: ${concern || '(내용 없음)'}`,
    '',
    '뽑힌 카드 5장:',
    expanded.map((c) => `${c.index}. ${c.positionLabel} — ${c.name} (${c.direction}) · ${c.meaning}`).join('\n'),
    '',
    '위 상담 내용으로 카톡으로 보낼 말풍선 4~5개를 만들어 주세요. 말풍선 사이는 --- 로 구분해 주세요.'
  ].join('\n');
  const { text, model } = await callGemini({ system, prompt, maxOutputTokens: 1400, temperature: 0.9, timeoutMs: 25000 });
  const bubbles = text
    .replace(/\r\n/g, '\n')
    .replace(/```[a-zA-Z]*\s*\n?/g, '')
    .split(/\n\s*-{3,}\s*\n/)
    .map((b) => b.replace(/^\s*(말풍선\s*\d+[:.)]?\s*|\d+\)\s*)/, '').trim())
    .filter(Boolean);
  if (bubbles.length < 3) throw new Error('gemini_kakao_too_short');
  return { bubbles: bubbles.slice(0, 5), model, source: 'gemini' };
}
