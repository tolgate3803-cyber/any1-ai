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

async function fsDelete(docId) {
  if (!SYNC_ON) return false;
  try {
    const res = await fetch(docUrl(docId), { method: 'DELETE', signal: AbortSignal.timeout(10000) });
    return res.ok || res.status === 404;
  } catch (err) {
    console.warn('[store] Firestore 삭제 실패:', err.message);
    return false;
  }
}

export function kstDay(date = new Date()) {
  return new Date(date.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

const EMPTY_META = () => ({
  version: 1,
  orders: [],
  stats: { days: {}, adminHashes: {}, adminAll: [], totalViews: 0, totalVisitors: 0 },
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
  // 시작 시 통계 정리:
  //  · 관리자로 등록된 해시가 '순수 외부 손님' 통계에 남아 있으면 관리자·테스트 방문으로 소급 분리
  //  · 예전에 테스트로 접수된 주문(T20261220-001 / 테스트고객)은 삭제하고 주문번호 순번을 되돌림
  const statsRepaired = reconcileStats();
  const testCleaned = cleanupLegacyTestData();
  if (statsRepaired || testCleaned) {
    meta.updatedAt = Date.now();
    writeLocalMeta();
    if (testCleaned) {
      try { fs.unlinkSync(path.join(REPORT_DIR, 'T20261220-001.json')); } catch {}
      await fsDelete('tarot_v1_report_T20261220-001');
    }
    await fsSet(META_DOC, meta);
    console.log(`[store] 통계 정리 완료 (방문 소급 분리: ${statsRepaired ? '예' : '아니오'}, 테스트 주문 정리: ${testCleaned ? '예' : '아니오'})`);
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
  if (!meta.stats) meta.stats = { days: {}, adminHashes: {}, adminAll: [], totalViews: 0, totalVisitors: 0 };
  if (!meta.stats.days) meta.stats.days = {};
  if (!meta.stats.adminHashes) meta.stats.adminHashes = {};
  if (!Array.isArray(meta.stats.adminAll)) meta.stats.adminAll = [];
  if (!meta.stats.days[day]) meta.stats.days[day] = { views: 0, visitors: [], adminViews: 0, adminVisitors: [] };
  const dayStats = meta.stats.days[day];
  if (!Number.isFinite(dayStats.views)) dayStats.views = 0;
  if (!Array.isArray(dayStats.visitors)) dayStats.visitors = [];
  if (!Number.isFinite(dayStats.adminViews)) dayStats.adminViews = 0;
  if (!Array.isArray(dayStats.adminVisitors)) dayStats.adminVisitors = [];
  return { day, dayStats };
}

export function ipHash(ip, salt) {
  return crypto.createHash('sha256').update(`${salt}|${ip}`).digest('hex').slice(0, 24);
}

function recomputeTotals() {
  const stats = meta.stats || {};
  let views = 0;
  let visitors = 0;
  for (const day of Object.values(stats.days || {})) {
    views += Number(day?.views) || 0;
    visitors += Array.isArray(day?.visitors) ? day.visitors.length : 0;
  }
  stats.totalViews = views;
  stats.totalVisitors = visitors;
}

/** 한 해시의 '외부 손님' 방문 기록을 모든 날짜에서 관리자·테스트 방문으로 소급 이동합니다. */
function reclassifyHash(hash) {
  if (!hash || !meta.stats?.days) return false;
  let changed = false;
  for (const day of Object.values(meta.stats.days)) {
    if (!day) continue;
    if (!Array.isArray(day.visitors)) day.visitors = [];
    if (!Array.isArray(day.adminVisitors)) day.adminVisitors = [];
    if (!Number.isFinite(day.views)) day.views = 0;
    if (!Number.isFinite(day.adminViews)) day.adminViews = 0;
    const idx = day.visitors.indexOf(hash);
    if (idx === -1) continue;
    day.visitors.splice(idx, 1);
    const byHash = day.byHash && typeof day.byHash === 'object' ? day.byHash : null;
    let moved;
    if (byHash && Number.isFinite(byHash[hash])) moved = byHash[hash];
    else if (day.visitors.length === 0) moved = day.views; // 남은 방문자가 모두 관리자면 페이지뷰도 전부 관리자
    else moved = 1; // 기록이 없으면 최소 1회(첫 방문)는 이 해시의 방문으로 본다
    moved = Math.max(0, Math.min(day.views, moved));
    day.views -= moved;
    day.adminViews += moved;
    if (!day.adminVisitors.includes(hash)) day.adminVisitors.push(hash);
    changed = true;
  }
  return changed;
}

/** 시작 시 한 번: 관리자 목록(전체·날짜별)에 있는 해시를 '순수 외부 손님' 통계에서 소급 분리합니다. */
function reconcileStats() {
  if (!meta.stats) meta.stats = { days: {}, adminHashes: {}, adminAll: [], totalViews: 0, totalVisitors: 0 };
  const stats = meta.stats;
  if (!stats.days) stats.days = {};
  if (!stats.adminHashes) stats.adminHashes = {};
  if (!Array.isArray(stats.adminAll)) stats.adminAll = [];
  const before = JSON.stringify({ adminAll: stats.adminAll, adminHashes: stats.adminHashes, days: stats.days, totals: [stats.totalViews, stats.totalVisitors] });
  const all = new Set(stats.adminAll);
  for (const arr of Object.values(stats.adminHashes)) {
    if (Array.isArray(arr)) arr.forEach((h) => all.add(h));
  }
  stats.adminAll = [...all];
  for (const hash of stats.adminAll) reclassifyHash(hash);
  for (const day of Object.values(stats.days)) {
    if (!day) continue;
    if (!Array.isArray(day.visitors)) day.visitors = [];
    if (!Array.isArray(day.adminVisitors)) day.adminVisitors = [];
    if (!Number.isFinite(day.views)) day.views = 0;
    if (!Number.isFinite(day.adminViews)) day.adminViews = 0;
  }
  recomputeTotals();
  const after = JSON.stringify({ adminAll: stats.adminAll, adminHashes: stats.adminHashes, days: stats.days, totals: [stats.totalViews, stats.totalVisitors] });
  return before !== after;
}

/** 예전 테스트 주문(T20261220-001 / 테스트고객)을 찾아 삭제하고 주문번호 순번을 되돌립니다. */
function cleanupLegacyTestData() {
  if (!Array.isArray(meta.orders)) return false;
  const before = meta.orders.length;
  meta.orders = meta.orders.filter((o) => !(o && o.id === 'T20261220-001' && (o.name === '테스트고객' || o.email === 'test@example.com')));
  if (meta.orders.length === before) return false;
  if (meta.seq && meta.seq.day === '2026-12-20' && !meta.orders.some((o) => String(o.id || '').startsWith('T20261220-'))) {
    meta.seq = { day: '2026-12-20', n: 0 };
  }
  return true;
}

export function markAdminIp(hash) {
  if (!hash) return;
  const { day } = todayStats();
  const stats = meta.stats;
  let changed = false;
  const list = stats.adminHashes[day] || [];
  if (!list.includes(hash)) {
    list.push(hash);
    stats.adminHashes[day] = list.slice(-50);
    changed = true;
  }
  if (!stats.adminAll.includes(hash)) {
    stats.adminAll.push(hash);
    if (stats.adminAll.length > 500) stats.adminAll = stats.adminAll.slice(-500);
    changed = true;
  }
  // 오늘 및 지난 방문 기록에서 이 해시의 방문을 관리자·테스트 방문으로 소급 분리
  if (reclassifyHash(hash)) {
    recomputeTotals();
    changed = true;
  }
  if (changed) scheduleSave();
}

export function isAdminIp(hash) {
  if (!hash) return false;
  const stats = meta.stats || {};
  if (Array.isArray(stats.adminAll) && stats.adminAll.includes(hash)) return true;
  const { day } = todayStats();
  return (meta.stats.adminHashes[day] || []).includes(hash);
}

export function recordVisit(visitorHash) {
  const { dayStats } = todayStats();
  dayStats.views += 1;
  meta.stats.totalViews += 1;
  if (!dayStats.byHash || typeof dayStats.byHash !== 'object') dayStats.byHash = {};
  if (visitorHash) dayStats.byHash[visitorHash] = (Number(dayStats.byHash[visitorHash]) || 0) + 1;
  if (!dayStats.visitors.includes(visitorHash)) {
    dayStats.visitors.push(visitorHash);
    if (dayStats.visitors.length > 5000) dayStats.visitors = dayStats.visitors.slice(-5000);
    meta.stats.totalVisitors += 1;
  }
  scheduleSave();
  return { views: dayStats.views, visitors: dayStats.visitors.length };
}

/** 관리자·테스트 기기의 방문은 '순수 외부 손님' 통계와 따로 셉니다. */
export function recordAdminVisit(visitorHash) {
  const { dayStats } = todayStats();
  dayStats.adminViews += 1;
  if (visitorHash && !dayStats.adminVisitors.includes(visitorHash)) dayStats.adminVisitors.push(visitorHash);
  scheduleSave();
  return { adminViews: dayStats.adminViews, adminVisitors: dayStats.adminVisitors.length };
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
  const info = (d) => {
    const row = days[d] || {};
    return {
      date: d,
      visitors: Array.isArray(row.visitors) ? row.visitors.length : 0,
      views: Number(row.views) || 0,
      adminVisitors: Array.isArray(row.adminVisitors) ? row.adminVisitors.length : 0,
      adminViews: Number(row.adminViews) || 0
    };
  };
  const recent = [];
  for (let i = 6; i >= 0; i--) {
    recent.push(info(kstDay(new Date(Date.now() - i * 24 * 3600 * 1000))));
  }
  let adminTotalVisitors = 0;
  let adminTotalViews = 0;
  for (const row of Object.values(days)) {
    adminTotalVisitors += Array.isArray(row?.adminVisitors) ? row.adminVisitors.length : 0;
    adminTotalViews += Number(row?.adminViews) || 0;
  }
  return {
    today: info(today),
    yesterday: info(yesterday),
    totalVisitors: meta.stats?.totalVisitors || 0,
    totalViews: meta.stats?.totalViews || 0,
    adminTotalVisitors,
    adminTotalViews,
    recent
  };
}
