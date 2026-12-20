// 오주 메시지 타로 — 서버 (Express)
import express from 'express';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import {
  CATEGORY_LIST, CATEGORIES, PRODUCTS, SPREAD_POSITIONS, DECK_BY_ID,
  drawFive, drawMany, normalizeCardSelection, expandCards, buildPreviewMessage,
  fallbackReport, fallbackKakaoReply, buildThreadsPosts, THREAD_TOPICS
} from './lib/tarot-engine.js';
import { generateReportWithGemini, generateKakaoWithGemini, geminiConfigured } from './lib/gemini.js';
import { buildLetterPdf } from './lib/pdf.js';
import {
  initStore, getMeta, flushStore, nextOrderId, addOrder, updateOrder, findOrder,
  saveReport, getReport, recordVisit, recordAdminVisit, visitSummary, aiBudget, aiCallsToday,
  kstDay, ipHash, markAdminIp, isAdminIp, todayStats
} from './lib/store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;

const BRAND = {
  name: '오주 메시지 타로',
  company: '오주소프트',
  tagline: '다섯 장의 카드가 보내는 한 통의 편지',
  phone1: '1811-1992',
  phone2: '010-2459-9811',
  bank: { name: '국민은행', account: '666202-01-980099', holder: '김상술' },
  depositorTag: '(타로입금)',
  disclaimer: '본 서비스는 참고와 위로를 위한 타로 해석이며, 실제 결과와 다를 수 있습니다. 중요한 결정은 본인의 판단으로 신중히 하시기 바랍니다.'
};

const ORDER_STATUS = ['입금대기', '입금확인', '제작중', '발송완료', '취소'];

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '300kb' }));

// ---------------------------------------------------------------------------
// 공통 도우미
// ---------------------------------------------------------------------------
function clientIp(req) {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xff || req.socket?.remoteAddress || 'unknown';
}

function visitorSalt() {
  const base = process.env.ADMIN_PANEL_PASSWORD || process.env.ADMIN_PASSWORD || 'oju-tarot-local';
  return `oju-tarot-visit-v1:${base}`;
}

function visitorHash(req) {
  return ipHash(clientIp(req), visitorSalt());
}

// 관리자 로그인 시 심어 두는 식별 쿠키(방문 집계에서 관리자·테스트로 분류하기 위한 용도)
const ADMIN_COOKIE = 'oju_tarot_admin';
function readCookie(req, name) {
  const parts = String(req.headers.cookie || '').split(';');
  for (const part of parts) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    if (part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return part.slice(i + 1).trim(); }
    }
  }
  return '';
}
function isHttps(req) {
  return Boolean(req.secure) || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
}
function adminCookieHeader(req, token, maxAgeSec) {
  return `${ADMIN_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${isHttps(req) ? '; Secure' : ''}`;
}

const BOT_UA = /(bot|crawler|spider|crawl|slurp|bingpreview|facebookexternalhit|kakaotalk-scrap|yeti|daum|naver|curl|wget|python-requests|headless|lighthouse|pagespeed|pingdom|uptime|monitor|axios|node-fetch|go-http-client|okhttp|scrapy|google-inspectiontool|mediapartners)/i;
function isBot(req) {
  return BOT_UA.test(String(req.headers['user-agent'] || ''));
}

// 간단한 메모리 레이트 리미터
const rateBuckets = new Map();
function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const b = rateBuckets.get(key);
  if (!b || b.resetAt < now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  b.count += 1;
  return b.count <= limit;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of rateBuckets) if (b.resetAt < now) rateBuckets.delete(k);
}, 10 * 60 * 1000).unref?.();

// ---------------------------------------------------------------------------
// 관리자 인증 (비밀번호는 환경변수, 토큰은 HMAC 서명)
// ---------------------------------------------------------------------------
function adminPassword() {
  return String(process.env.ADMIN_PANEL_PASSWORD || process.env.ADMIN_PASSWORD || '').trim();
}

function signToken(expMs) {
  const key = crypto.createHash('sha256').update(`oju-tarot-admin-token:${adminPassword()}`).digest();
  const payload = String(expMs);
  const sig = crypto.createHmac('sha256', key).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!adminPassword() || !token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const exp = Number(payload);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const key = crypto.createHash('sha256').update(`oju-tarot-admin-token:${adminPassword()}`).digest();
  const expected = crypto.createHmac('sha256', key).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function requireAdmin(req, res, next) {
  const token = String(req.headers['x-admin-token'] || '').trim();
  if (!verifyToken(token)) {
    return res.status(401).json({ ok: false, error: '관리자 로그인이 필요합니다.' });
  }
  next();
}

const loginFails = new Map(); // ip -> { count, until }

// ---------------------------------------------------------------------------
// 공개 API
// ---------------------------------------------------------------------------
app.get('/api/health', (req, res) => {
  res.json({ ok: true, status: 'healthy', service: 'oju-message-tarot', time: new Date().toISOString(), gemini: geminiConfigured() });
});

app.get('/api/config', (req, res) => {
  res.json({
    ok: true,
    brand: BRAND,
    categories: CATEGORY_LIST.map((c) => ({ key: c.key, label: c.label, emoji: c.emoji, questions: c.questions })),
    products: Object.values(PRODUCTS),
    positions: SPREAD_POSITIONS,
    statuses: ORDER_STATUS,
    siteUrl: (process.env.SITE_URL || '').trim() || ''
  });
});

app.post('/api/visit', (req, res) => {
  try {
    if (isBot(req)) return res.json({ ok: true, counted: false });
    const hash = visitorHash(req);
    const token = String(req.headers['x-admin-token'] || '').trim();
    const cookieToken = readCookie(req, ADMIN_COOKIE);
    // 관리자 토큰(헤더/쿠키)이 있는 기기 → 관리자·테스트 방문으로 따로 집계
    if (verifyToken(token) || verifyToken(cookieToken)) {
      markAdminIp(hash);
      const r = recordAdminVisit(hash);
      return res.json({ ok: true, counted: false, admin: true, today: r });
    }
    // 이미 관리자로 등록된 IP 해시 → 소급 분리된 뒤로는 관리자·테스트 방문으로만 집계
    if (isAdminIp(hash)) {
      const r = recordAdminVisit(hash);
      return res.json({ ok: true, counted: false, admin: true, today: r });
    }
    const r = recordVisit(hash);
    return res.json({ ok: true, counted: true, today: r });
  } catch (err) {
    console.warn('[visit] error:', err.message);
    return res.json({ ok: true, counted: false });
  }
});

app.post('/api/preview', (req, res) => {
  try {
    const ip = clientIp(req);
    if (!rateLimit(`preview:${ip}`, 60, 24 * 3600 * 1000)) {
      return res.status(429).json({ ok: false, error: '오늘 무료 맛보기를 너무 많이 보셨어요. 내일 다시 시도해 주세요.' });
    }
    const name = String(req.body?.name || '').trim().slice(0, 30);
    const category = CATEGORIES[req.body?.category] ? req.body.category : 'love';
    const concern = String(req.body?.concern || '').trim().slice(0, 1000);
    const cards = drawFive();
    const expanded = expandCards(cards);
    const message = buildPreviewMessage({ name, category, concern, cards });
    res.json({ ok: true, cards: expanded, cardsCompact: cards, message, category });
  } catch (err) {
    console.error('[preview] error', err);
    res.status(500).json({ ok: false, error: '무료 맛보기를 만드는 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' });
  }
});

function cleanQuestions(questions, category) {
  const cat = CATEGORIES[category] || CATEGORIES.love;
  const out = [];
  for (let i = 0; i < 4; i++) {
    const q = String((questions && questions[i]) || '').trim().slice(0, 200);
    out.push(q || cat.questions[i]);
  }
  return out;
}

app.post('/api/orders', (req, res) => {
  try {
    const ip = clientIp(req);
    if (!rateLimit(`order:${ip}`, 10, 24 * 3600 * 1000)) {
      return res.status(429).json({ ok: false, error: '오늘 주문 접수 한도를 넘었어요. 문의 전화로 연락 주세요: 1811-1992' });
    }
    const name = String(req.body?.name || '').trim().slice(0, 30);
    const email = String(req.body?.email || '').trim().slice(0, 120);
    const phone = String(req.body?.phone || '').trim().slice(0, 30);
    const category = CATEGORIES[req.body?.category] ? req.body.category : null;
    const concern = String(req.body?.concern || '').trim().slice(0, 1000);
    const productKey = PRODUCTS[req.body?.product] ? req.body.product : null;

    if (!name) return res.status(400).json({ ok: false, error: '이름을 적어 주세요.' });
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ ok: false, error: '이메일 주소를 정확히 적어 주세요.' });
    if (!category) return res.status(400).json({ ok: false, error: '고민 분류를 골라 주세요.' });
    if (concern.length < 5) return res.status(400).json({ ok: false, error: '고민 상황을 조금만 더 자세히 적어 주세요.' });
    if (!productKey) return res.status(400).json({ ok: false, error: '신청할 상품을 골라 주세요.' });

    const questions = cleanQuestions(req.body?.questions, category);
    let cards = normalizeCardSelection(req.body?.cardsCompact || req.body?.cards, 5);
    let previewMessage = String(req.body?.previewMessage || '').trim().slice(0, 400);
    if (!cards) {
      cards = drawFive();
      previewMessage = buildPreviewMessage({ name, category, concern, cards });
    }
    const expanded = expandCards(cards);
    const product = PRODUCTS[productKey];
    const orderId = nextOrderId();
    const order = {
      id: orderId,
      createdAt: Date.now(),
      createdAtLabel: new Date(Date.now() + 9 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 16),
      name, email, phone, category, concern, questions,
      cards, previewMessage,
      product: productKey, productLabel: product.label, amount: product.price,
      status: '입금대기',
      paidAt: null, reportReadyAt: null, sentAt: null, source: null, model: null, chars: 0
    };
    addOrder(order);
    res.json({
      ok: true,
      orderId,
      order: {
        id: order.id, name, product: productKey, productLabel: product.label, amount: product.price,
        status: order.status, createdAtLabel: order.createdAtLabel, cards: expanded, previewMessage
      },
      payment: {
        bank: BRAND.bank,
        amount: product.price,
        amountText: `${product.price.toLocaleString('ko-KR')}원`,
        depositorGuide: `입금자명 뒤에 ${BRAND.depositorTag}을 붙여 주세요. 예: ${name}${BRAND.depositorTag}`,
        contact: `${BRAND.phone1} · ${BRAND.phone2}`
      }
    });
  } catch (err) {
    console.error('[orders] error', err);
    res.status(500).json({ ok: false, error: '주문 접수 중 문제가 생겼어요. 잠시 후 다시 시도하거나 1811-1992로 연락 주세요.' });
  }
});

app.post('/api/order-status', (req, res) => {
  try {
    const ip = clientIp(req);
    if (!rateLimit(`ostatus:${ip}`, 60, 3600 * 1000)) return res.status(429).json({ ok: false, error: '잠시 후 다시 시도해 주세요.' });
    const id = String(req.body?.orderId || '').trim().toUpperCase();
    const name = String(req.body?.name || '').trim();
    const order = findOrder(id);
    if (!order || (order.name !== name)) return res.status(404).json({ ok: false, error: '주문번호와 이름이 일치하는 주문을 찾지 못했어요.' });
    res.json({
      ok: true,
      order: {
        id: order.id, name: order.name, productLabel: order.productLabel, amount: order.amount,
        status: order.status, createdAtLabel: order.createdAtLabel, sentAt: order.sentAt
      }
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: '조회 중 문제가 생겼어요.' });
  }
});

// ---------------------------------------------------------------------------
// 관리자 API
// ---------------------------------------------------------------------------
app.post('/api/admin/login', (req, res) => {
  const ip = clientIp(req);
  const fail = loginFails.get(ip);
  if (fail && fail.until > Date.now()) {
    return res.status(429).json({ ok: false, error: '비밀번호를 여러 번 틀렸어요. 10분 뒤에 다시 시도해 주세요.' });
  }
  if (!adminPassword()) {
    return res.status(503).json({ ok: false, error: '관리자 비밀번호가 아직 설정되지 않았습니다. (환경변수 ADMIN_PANEL_PASSWORD)' });
  }
  const candidate = String(req.body?.password || '');
  const a = Buffer.from(crypto.createHash('sha256').update(candidate).digest('hex'));
  const b = Buffer.from(crypto.createHash('sha256').update(adminPassword()).digest('hex'));
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
    loginFails.delete(ip);
    // 이 기기의 IP 해시를 관리자 목록에 등록하고, 오늘·지난 방문 기록에서도 소급 분리합니다.
    markAdminIp(visitorHash(req));
    const exp = Date.now() + 12 * 3600 * 1000;
    const token = signToken(exp);
    res.setHeader('Set-Cookie', adminCookieHeader(req, token, 12 * 3600));
    return res.json({ ok: true, token, expiresAt: exp });
  }
  const prev = loginFails.get(ip) || { count: 0, until: 0 };
  prev.count += 1;
  if (prev.count >= 8) prev.until = Date.now() + 10 * 60 * 1000;
  loginFails.set(ip, prev);
  res.status(401).json({ ok: false, error: '비밀번호가 맞지 않습니다.' });
});

app.post('/api/admin/logout', (req, res) => {
  res.setHeader('Set-Cookie', adminCookieHeader(req, '', 0));
  res.json({ ok: true });
});

app.get('/api/admin/verify', requireAdmin, (req, res) => res.json({ ok: true }));

app.get('/api/admin/overview', requireAdmin, (req, res) => {
  const meta = getMeta();
  const today = kstDay();
  // test: true 로 표시된 테스트 주문은 실제 손님 통계에서 제외합니다.
  const realOrders = meta.orders.filter((o) => !o.test);
  const todaysOrders = realOrders.filter((o) => kstDay(new Date(o.createdAt)) === today);
  const statusCounts = {};
  for (const s of ORDER_STATUS) statusCounts[s] = 0;
  for (const o of realOrders) statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
  const paidTotal = realOrders.filter((o) => o.status !== '입금대기' && o.status !== '취소').reduce((s, o) => s + (o.amount || 0), 0);
  res.json({
    ok: true,
    brand: BRAND,
    statuses: ORDER_STATUS,
    stats: {
      visits: visitSummary(),
      orders: {
        total: realOrders.length,
        today: todaysOrders.length,
        statusCounts,
        paidTotal,
        pendingCount: statusCounts['입금대기'] || 0
      },
      aiCallsToday: aiCallsToday(),
      geminiConfigured: geminiConfigured()
    },
    orders: meta.orders.map((o) => ({
      id: o.id, createdAt: o.createdAt, createdAtLabel: o.createdAtLabel, name: o.name, email: o.email, phone: o.phone,
      category: o.category, product: o.product, productLabel: o.productLabel, amount: o.amount, status: o.status,
      concernPreview: String(o.concern || '').slice(0, 60), paidAt: o.paidAt, reportReadyAt: o.reportReadyAt, sentAt: o.sentAt,
      source: o.source, model: o.model, chars: o.chars || 0, test: Boolean(o.test)
    }))
  });
});

app.get('/api/admin/orders/:id', requireAdmin, async (req, res) => {
  const order = findOrder(req.params.id);
  if (!order) return res.status(404).json({ ok: false, error: '주문을 찾을 수 없습니다.' });
  const reportDoc = await getReport(order.id);
  res.json({ ok: true, order, cards: expandCards(order.cards || drawFive()), report: reportDoc || null });
});

app.patch('/api/admin/orders/:id', requireAdmin, (req, res) => {
  const order = findOrder(req.params.id);
  if (!order) return res.status(404).json({ ok: false, error: '주문을 찾을 수 없습니다.' });
  const patch = {};
  if (req.body?.status && ORDER_STATUS.includes(req.body.status)) {
    patch.status = req.body.status;
    if (req.body.status === '입금확인' && !order.paidAt) patch.paidAt = Date.now();
    if (req.body.status === '발송완료' && !order.sentAt) patch.sentAt = Date.now();
  }
  if (typeof req.body?.adminMemo === 'string') patch.adminMemo = req.body.adminMemo.slice(0, 1000);
  const updated = updateOrder(order.id, patch);
  res.json({ ok: true, order: updated });
});

app.post('/api/admin/generate-report', requireAdmin, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 30);
    const category = CATEGORIES[req.body?.category] ? req.body.category : 'love';
    const concern = String(req.body?.concern || '').trim().slice(0, 1000);
    const questions = cleanQuestions(req.body?.questions, category);
    const orderId = req.body?.orderId && findOrder(String(req.body.orderId)) ? String(req.body.orderId) : null;

    let cards = normalizeCardSelection(req.body?.cards, 5);
    if (!cards) {
      const existingOrder = orderId ? findOrder(orderId) : null;
      cards = normalizeCardSelection(existingOrder?.cards, 5);
    }
    if (!cards) cards = drawFive();
    const expanded = expandCards(cards);

    let result = null;
    let source = 'fallback';
    let model = null;
    let report = null;

    if (geminiConfigured() && aiBudget(1, 200)) {
      try {
        const g = await generateReportWithGemini({ name, category, concern, questions, cards, expanded });
        report = g.report;
        model = g.model;
        source = 'gemini';
      } catch (err) {
        console.warn('[generate-report] Gemini 실패 → 자체 해석 엔진 사용:', err.message);
      }
    }
    if (!report) {
      report = fallbackReport({ name, category, concern, questions, cards });
    }
    result = { report, source, model };

    if (orderId) {
      await saveReport(orderId, { report: result.report, source: result.source, model: result.model, generatedAt: Date.now() });
      updateOrder(orderId, {
        cards, reportReadyAt: Date.now(), source: result.source, model: result.model, chars: result.report.length,
        status: ['입금대기', '입금확인', '제작중'].includes(findOrder(orderId)?.status) ? '제작중' : findOrder(orderId)?.status
      });
    }

    res.json({
      ok: true,
      orderId,
      name, category, concern, questions,
      cardsCompact: cards,
      cards: expanded,
      report: result.report,
      source: result.source,
      model: result.model,
      chars: result.report.length
    });
  } catch (err) {
    console.error('[generate-report] error', err);
    res.status(500).json({ ok: false, error: '리포트를 만드는 중 문제가 생겼어요: ' + err.message });
  }
});

app.post('/api/admin/save-report', requireAdmin, async (req, res) => {
  try {
    const orderId = String(req.body?.orderId || '').trim();
    const report = String(req.body?.report || '').trim();
    if (!report) return res.status(400).json({ ok: false, error: '저장할 리포트 내용이 없습니다.' });
    if (orderId) {
      const order = findOrder(orderId);
      if (!order) return res.status(404).json({ ok: false, error: '주문을 찾을 수 없습니다.' });
      const prev = (await getReport(orderId)) || {};
      await saveReport(orderId, { ...prev, report, editedAt: Date.now() });
      updateOrder(orderId, { chars: report.length, reportReadyAt: order.reportReadyAt || Date.now() });
    }
    res.json({ ok: true, chars: report.length });
  } catch (err) {
    res.status(500).json({ ok: false, error: '저장 중 문제가 생겼어요.' });
  }
});

app.post('/api/admin/pdf', requireAdmin, async (req, res) => {
  try {
    const orderId = req.body?.orderId ? String(req.body.orderId) : null;
    const order = orderId ? findOrder(orderId) : null;
    const name = String(req.body?.name || order?.name || '고객').trim().slice(0, 30);
    const category = CATEGORIES[req.body?.category] ? req.body.category : (order?.category || 'love');
    let report = String(req.body?.report || '').trim();
    let cardsCompact = normalizeCardSelection(req.body?.cards, 5) || normalizeCardSelection(req.body?.cardsCompact, 5) || order?.cards || null;
    if (!report && orderId) {
      const doc = await getReport(orderId);
      report = doc?.report || '';
    }
    if (!report) return res.status(400).json({ ok: false, error: '먼저 리포트를 만들어 주세요.' });
    if (!cardsCompact) cardsCompact = drawFive();
    const cards = expandCards(cardsCompact);

    const pdf = await buildLetterPdf({ name, category, report, cards, orderId: orderId || undefined });
    const safeName = name.replace(/[^\w가-힣-]/g, '') || '고객';
    const fname = `메시지타로_${safeName}_${kstDay().replace(/-/g, '')}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="tarot-letter.pdf"; filename*=UTF-8''${encodeURIComponent(fname)}`);
    res.setHeader('Content-Length', pdf.length);
    res.setHeader('Cache-Control', 'no-store');
    res.end(pdf);
  } catch (err) {
    console.error('[pdf] error', err);
    res.status(500).json({ ok: false, error: 'PDF를 만드는 중 문제가 생겼어요: ' + err.message });
  }
});

app.post('/api/admin/kakao-reply', requireAdmin, async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 30);
    const category = CATEGORIES[req.body?.category] ? req.body.category : 'love';
    const concern = String(req.body?.concern || '').trim().slice(0, 1000);
    let cards = normalizeCardSelection(req.body?.cards, 5);
    if (!cards) cards = drawFive();
    const expanded = expandCards(cards);

    let bubbles = null;
    let source = 'fallback';
    let model = null;
    if (geminiConfigured() && aiBudget(1, 200)) {
      try {
        const g = await generateKakaoWithGemini({ name, category, concern, cards, expanded });
        bubbles = g.bubbles;
        model = g.model;
        source = 'gemini';
      } catch (err) {
        console.warn('[kakao-reply] Gemini 실패 → 자체 해석 엔진 사용:', err.message);
      }
    }
    if (!bubbles) {
      bubbles = fallbackKakaoReply({ name, category, concern, cards });
    }
    res.json({ ok: true, cardsCompact: cards, cards: expanded, bubbles, source, model });
  } catch (err) {
    console.error('[kakao-reply] error', err);
    res.status(500).json({ ok: false, error: '답변을 만드는 중 문제가 생겼어요.' });
  }
});

app.post('/api/admin/threads', requireAdmin, (req, res) => {
  const topic = THREAD_TOPICS[req.body?.topic] ? req.body.topic : 'reunion';
  const siteUrl = String(req.body?.siteUrl || process.env.SITE_URL || '').trim() || `${req.protocol}://${req.get('host')}`;
  res.json({ ok: true, topic, siteUrl, posts: buildThreadsPosts(topic, siteUrl), topics: Object.values(THREAD_TOPICS) });
});

app.post('/api/admin/draw', requireAdmin, (req, res) => {
  const count = Math.max(5, Math.min(12, Number(req.body?.count) || 12));
  const cards = drawMany(count).map((c) => {
    const card = DECK_BY_ID[c.id];
    return {
      id: c.id, reversed: c.reversed, name: card.name, nameEn: card.nameEn, symbol: card.symbol,
      image: `/cards/${card.id}.webp`,
      arcana: card.arcana, suitName: card.suitName, num: card.num, keywords: card.keywords,
      direction: c.reversed ? '역방향' : '정방향'
    };
  });
  res.json({ ok: true, cards });
});

app.post('/api/admin/order-lookup', requireAdmin, async (req, res) => {
  const order = findOrder(String(req.body?.orderId || '').trim().toUpperCase());
  if (!order) return res.status(404).json({ ok: false, error: '주문을 찾을 수 없습니다.' });
  const reportDoc = await getReport(order.id);
  res.json({ ok: true, order, report: reportDoc || null });
});

// 그 밖의 API 경로는 404 JSON
app.use('/api', (req, res) => res.status(404).json({ ok: false, error: 'not_found' }));

// ---------------------------------------------------------------------------
// 정적 파일 + SPA
// ---------------------------------------------------------------------------
const PUBLIC_DIR = path.join(__dirname, 'public');
app.use(express.static(PUBLIC_DIR, {
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
    else if (filePath.endsWith('.css') || filePath.endsWith('.js')) res.setHeader('Cache-Control', 'public, max-age=300');
    else res.setHeader('Cache-Control', 'public, max-age=86400');
  }
}));
app.get('*', (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// ---------------------------------------------------------------------------
// 시작
// ---------------------------------------------------------------------------
async function start() {
  await initStore();
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[oju-message-tarot] http://0.0.0.0:${PORT} 에서 시작했습니다. (Gemini: ${geminiConfigured() ? '연결됨' : '키 없음 → 자체 해석 엔진'})`);
  });

  let closing = false;
  const shutdown = (sig) => {
    if (closing) return;
    closing = true;
    console.log(`[oju-message-tarot] ${sig} — 저장 후 종료합니다.`);
    const done = () => process.exit(0);
    flushStore('shutdown').then(done, done);
    setTimeout(done, 6000).unref?.();
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
  void server;
}

start().catch((err) => {
  console.error('서버 시작 실패:', err);
  process.exit(1);
});
