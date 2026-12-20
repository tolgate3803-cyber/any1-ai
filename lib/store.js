// 오주 메시지 타로 — 주문·통계 저장소 (로컬 JSON + Firebase Firestore 동기화)
// Render 무료 플랜은 재배포·절전 때 서버 파일이 사라지므로, Firestore(기존 오주소프트 프로젝트의 configs 컬렉션)에
// 같은 내용을 조용히 미러링합니다. Firebase 웹 API 키는 브라우저 번들에 공개되는 값(비밀 아님)입니다.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const META_FILE = path.join(DATA_DIR, 'meta.json');
const REPORT_DIR = path.join(DATA_DIR, 'reports');

const FB_PROJECT = process.env.STATS_FIREBASE_PROJECT || 'gen-lang-client-0252291188';
const FB_DB = process.env.STATS_FIREBASE_DB || 'ai-studio-43592f94-3fb9-49c8-9989-3d96e7fb1737';
const FB_KEY = process.env.STATS_FIREBASE_KEY || 'AIzaSyA5_NFlb1fgePmDS27ZKir0Hz1IXm6W1KI';
const SYNC_ON = String(process.env.STATS_SYNC || 'on').toLowerCase() !== 'off';

const META_DOC = 'tarot_v1_meta';

function docUrl(docId) {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FB_PROJECT)}/databases/${encodeURIComponent(FB_DB)}/documents/configs/${encodeURIComponent(docId)}?key=${encodeURIComponent(FB_KEY)}`;
}

async function fsGet(docId) {
  if (!SYNC_ON) return null;
  try {
    const res = await fetch(docUrl(docId), { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GET ${res.status}`);
    const body = await res.json();
    const raw = body?.fields?.payload?.stringValue;
    if (typeof raw !== 'string') return null;
    return { payload: JSON.parse(raw), updatedAt: Number(body?.fields?.updatedAt?.integerValue || 0) || 0 };
  } catch (err) {
    console.warn('[store] Firestore 읽기 실패(로컬 파일로 계속):', err.message);
    return null;
  }
}

async function fsSet(docId, payload) {
  if (!SYNC_ON) return false;
  try {
    const serialized = JSON.stringify(payload);
    const res = await fetch(docUrl(docId), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          payload: { stringValue: serialized },
          updatedAt: { integerValue: String(Date.now()) },
          site: { stringValue: 'tarot' },
          version: { integerValue: '1' }
        }
      }),
      signal: AbortSignal.timeout(12000)
    });
    if (!res.ok) throw new Error(`PATCH ${res.status}`);
    return true;
  } catch (err) {
    console.warn('[store] Firestore 저장 실패(로컬 파일은 정상):', err.message);
    return false;
  }
}

export function kstDay(date = new Date()) {
  return new Date(date.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

const EMPTY_META = () => ({
  version: 1,
  orders: [],
  stats: { days: {}, adminHashes: {}, totalViews: 0, totalVisitors: 0 },
  ai: { day: kstDay(), calls: 0 },
  seq: { day: kstDay(), n: 0 },
  updatedAt: 0
});

let meta = EMPTY_META();
let saveTimer = null;
let flushing = null;
let dirty = false;
const reportCache = new Map();

function ensureDirs() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(REPORT_DIR, { recursive: true });
  } catch {}
}

function readLocalMeta() {
  try {
    const raw = fs.readFileSync(META_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && parsed.version === 1) return parsed;
  } catch {}
  return null;
}

function writeLocalMeta() {
  try {
    ensureDirs();
    const tmp = `${META_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(meta));
    fs.renameSync(tmp, META_FILE);
  } catch (err) {
    console.warn('[store] 로컬 메타 저장 실패:', err.message);
  }
}

function readLocalReport(id) {
  try {
    return JSON.parse(fs.readFileSync(path.join(REPORT_DIR, `${id}.json`), 'utf8'));
  } catch {
    return null;
  }
}

function writeLocalReport(id, doc) {
  try {
    ensureDirs();
    fs.writeFileSync(path.join(REPORT_DIR, `${id}.json`), JSON.stringify(doc));
  } catch (err) {
    console.warn('[store] 로컬 리포트 저장 실패:', err.message);
  }
}

export async function initStore() {
  ensureDirs();
  const local = readLocalMeta();
  if (local) meta = { ...EMPTY_META(), ...local };
  const remote = await fsGet(META_DOC);
  if (remote?.payload && (remote.updatedAt || 0) > (meta.updatedAt || 0)) {
    meta = { ...EMPTY_META(), ...remote.payload };
    console.log('[store] Firestore의 최신 주문·통계를 불러왔습니다.');
    writeLocalMeta();
  } else {
    console.log(`[store] 로컬 저장소로 시작합니다 (주문 ${meta.orders.length}건).`);
  }
  return meta;
}

export function getMeta() {
  return meta;
}

export function scheduleSave() {
  dirty = true;
  meta.updatedAt = Date.now();
  writeLocalMeta();
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void flushStore('timer');
  }, 1200);
  if (saveTimer.unref) saveTimer.unref();
}

export async function flushStore(reason = 'manual') {
  if (flushing) return flushing;
  if (!dirty && reason === 'timer') return;
  dirty = false;
  meta.updatedAt = Date.now();
  writeLocalMeta();
  flushing = (async () => {
    try {
      await fsSet(META_DOC, meta);
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

export function nextOrderId() {
  const day = kstDay();
  if (!meta.seq || meta.seq.day !== day) meta.seq = { day, n: 0 };
  meta.seq.n += 1;
  return `T${day.replace(/-/g, '')}-${String(meta.seq.n).padStart(3, '0')}`;
}

export function addOrder(order) {
  meta.orders.unshift(order);
  // 너무 오래된 꼬리는 잘라 냅니다 (주문 500건까지 보관)
  if (meta.orders.length > 500) meta.orders.length = 500;
  scheduleSave();
}

export function updateOrder(id, patch) {
  const idx = meta.orders.findIndex((o) => o.id === id);
  if (idx === -1) return null;
  meta.orders[idx] = { ...meta.orders[idx], ...patch, updatedAt: Date.now() };
  scheduleSave();
  return meta.orders[idx];
}

export function findOrder(id) {
  return meta.orders.find((o) => o.id === id) || null;
}

export async function saveReport(orderId, doc) {
  reportCache.set(orderId, doc);
  if (orderId) {
    writeLocalReport(orderId, doc);
    await fsSet(`tarot_v1_report_${orderId}`, doc);
  }
}

export async function getReport(orderId) {
  if (!orderId) return null;
  if (reportCache.has(orderId)) return reportCache.get(orderId);
  const local = readLocalReport(orderId);
  if (local) {
    reportCache.set(orderId, local);
    return local;
  }
  const remote = await fsGet(`tarot_v1_report_${orderId}`);
  if (remote?.payload) {
    reportCache.set(orderId, remote.payload);
    writeLocalReport(orderId, remote.payload);
    return remote.payload;
  }
  return null;
}

export function todayStats() {
  const day = kstDay();
  if (!meta.stats) meta.stats = { days: {}, adminHashes: {}, totalViews: 0, totalVisitors: 0 };
  if (!meta.stats.days[day]) meta.stats.days[day] = { views: 0, visitors: [] };
  if (!meta.stats.adminHashes) meta.stats.adminHashes = {};
  return { day, dayStats: meta.stats.days[day] };
}

export function ipHash(ip, salt) {
  return crypto.createHash('sha256').update(`${salt}|${ip}`).digest('hex').slice(0, 24);
}

export function markAdminIp(hash) {
  const { day } = todayStats();
  const list = meta.stats.adminHashes[day] || [];
  if (!list.includes(hash)) {
    list.push(hash);
    meta.stats.adminHashes[day] = list.slice(-50);
    scheduleSave();
  }
}

export function isAdminIp(hash) {
  const { day } = todayStats();
  return (meta.stats.adminHashes[day] || []).includes(hash);
}

export function recordVisit(visitorHash) {
  const { dayStats } = todayStats();
  dayStats.views += 1;
  meta.stats.totalViews += 1;
  if (!dayStats.visitors.includes(visitorHash)) {
    dayStats.visitors.push(visitorHash);
    if (dayStats.visitors.length > 5000) dayStats.visitors = dayStats.visitors.slice(-5000);
    meta.stats.totalVisitors += 1;
  }
  scheduleSave();
  return { views: dayStats.views, visitors: dayStats.visitors.length };
}

export function aiBudget(count = 1, limit = 200) {
  const day = kstDay();
  if (!meta.ai || meta.ai.day !== day) meta.ai = { day, calls: 0 };
  if (meta.ai.calls + count > limit) return false;
  meta.ai.calls += count;
  scheduleSave();
  return true;
}

export function aiCallsToday() {
  const day = kstDay();
  return meta.ai && meta.ai.day === day ? meta.ai.calls : 0;
}

export function visitSummary() {
  const today = kstDay();
  const days = meta.stats?.days || {};
  const yesterday = kstDay(new Date(Date.now() - 24 * 3600 * 1000));
  const recent = [];
  for (let i = 6; i >= 0; i--) {
    const d = kstDay(new Date(Date.now() - i * 24 * 3600 * 1000));
    const row = days[d] || { views: 0, visitors: [] };
    recent.push({ date: d, visitors: row.visitors.length, views: row.views });
  }
  const t = days[today] || { views: 0, visitors: [] };
  const y = days[yesterday] || { views: 0, visitors: [] };
  return {
    today: { date: today, visitors: t.visitors.length, views: t.views },
    yesterday: { date: yesterday, visitors: y.visitors.length, views: y.views },
    totalVisitors: meta.stats?.totalVisitors || 0,
    totalViews: meta.stats?.totalViews || 0,
    recent
  };
}
