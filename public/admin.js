// 오주 메시지 타로 — 관리자 화면 (#admin)
import { escapeHtml, copyText, showToast, tarotCardHtml } from './app.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const TOKEN_KEY = 'oju_tarot_admin_token';
let token = '';
try { token = localStorage.getItem(TOKEN_KEY) || ''; } catch {}

const state = {
  built: false,
  tab: 'orders',
  overview: null,
  detail: null,          // { order, report }
  maker: {
    orderId: null,
    cards: [],            // expanded
    cardsCompact: [],     // [{id, reversed}]
    source: '', model: '', chars: 0,
    generating: false
  },
  kakao: {
    pool: [],             // 12 expanded cards
    picked: [],           // pool 인덱스 (최대 5)
    bubbles: [],
    source: '',
    loading: false
  },
  threads: {
    topic: 'reunion',
    posts: [],
    siteUrl: ''
  },
  categories: [
    { key: 'reunion', label: '재회운', emoji: '💭' },
    { key: 'love', label: '연애운', emoji: '💕' },
    { key: 'work', label: '직장·사업운', emoji: '💼' },
    { key: 'money', label: '금전운', emoji: '💰' },
    { key: 'relation', label: '인간관계', emoji: '🤝' }
  ],
  statuses: ['입금대기', '입금확인', '제작중', '발송완료', '취소'],
  brand: null
};

const CAT_LABEL = (key) => (state.categories.find((c) => c.key === key) || { label: key }).label;
const catLabel = CAT_LABEL;

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------
async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (token) headers['x-admin-token'] = token;
  let body = options.body;
  if (body && typeof body === 'object' && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const res = await fetch(path, { ...options, headers, body });
  if (res.status === 401) {
    setToken('');
    renderLogin('관리자 로그인이 만료되었습니다. 다시 로그인해 주세요.');
    throw new Error('로그인이 필요합니다.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) throw new Error(data.error || `요청 실패 (${res.status})`);
  return data;
}

function setToken(t) {
  token = t || '';
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {}
  if (!token) state.built = false;
}

// ---------------------------------------------------------------------------
// 로그인
// ---------------------------------------------------------------------------
function renderLogin(message = '') {
  const root = $('#adminApp');
  if (!root) return;
  root.hidden = false;
  root.innerHTML = `
    <div class="adm-top">
      <div class="adm-title">🔮 오주 메시지 타로 <small>관리자</small></div>
      <div class="adm-top-actions"><a class="btn btn-ghost btn-sm" href="#top">← 사이트로</a></div>
    </div>
    <div class="adm-login">
      <div style="font-size:34px;">🔐</div>
      <h1>관리자 로그인</h1>
      <p>오주 메시지 타로 관리자 콘솔입니다.<br />비밀번호를 입력해 주세요.</p>
      <form id="admLoginForm">
        <div class="field">
          <span class="label">관리자 비밀번호</span>
          <input id="admPassword" type="password" autocomplete="current-password" placeholder="비밀번호" />
        </div>
        <button type="submit" class="btn btn-gold btn-big">로그인</button>
      </form>
      <div class="err" id="admLoginErr">${escapeHtml(message)}</div>
    </div>`;
  const form = $('#admLoginForm');
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const pw = $('#admPassword').value;
    const errEl = $('#admLoginErr');
    errEl.textContent = '';
    if (!pw) { errEl.textContent = '비밀번호를 입력해 주세요.'; return; }
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true; btn.textContent = '확인 중…';
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: pw })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || '로그인에 실패했습니다.');
      setToken(data.token);
      await buildAdminShell();
    } catch (e) {
      errEl.textContent = e.message || '로그인에 실패했습니다.';
      btn.disabled = false; btn.textContent = '로그인';
    }
  });
  setTimeout(() => { const f = $('#admPassword'); if (f) f.focus(); }, 60);
}

// ---------------------------------------------------------------------------
// 관리자 셸
// ---------------------------------------------------------------------------
function catOptions(selected) {
  return state.categories.map((c) => `<option value="${c.key}" ${c.key === selected ? 'selected' : ''}>${escapeHtml(c.emoji + ' ' + c.label)}</option>`).join('');
}

async function buildAdminShell() {
  const root = $('#adminApp');
  root.hidden = false;
  root.innerHTML = `
    <div class="adm-top">
      <div class="adm-title">🔮 오주 메시지 타로 <small>관리자 콘솔</small></div>
      <div class="adm-top-actions">
        <a class="btn btn-ghost btn-sm" href="#top">← 사이트로</a>
        <button class="btn btn-ghost btn-sm" data-action="refresh">🔄 새로고침</button>
        <button class="btn btn-ghost btn-sm" data-action="logout">로그아웃</button>
      </div>
    </div>
    <div class="adm-wrap">
      <div class="adm-tabs" id="admTabs">
        <button class="adm-tab active" data-tab="orders">📥 주문 관리</button>
        <button class="adm-tab" data-tab="maker">✉️ 메시지 타로 제작기</button>
        <button class="adm-tab" data-tab="kakao">💬 카톡 상담 보조기</button>
        <button class="adm-tab" data-tab="threads">🧵 스레드 홍보 글</button>
        <button class="adm-tab" data-tab="visitors">📊 방문자·통계</button>
      </div>

      <!-- ============ 주문 관리 ============ -->
      <section id="tab-orders" class="adm-tabpane">
        <div class="stat-grid" id="ordersStatGrid"></div>
        <div class="adm-panel">
          <div class="adm-row" style="margin-bottom:6px;">
            <h2 style="margin:0;">📥 주문 목록</h2>
            <div class="spacer"></div>
            <span class="saved-badge" id="admAiBadge">AI</span>
          </div>
          <p class="hint">주문 행을 누르면 고민 내용·질문을 볼 수 있고, [제작기로 불러오기]로 바로 편지를 만들 수 있어요. 상태 칸에서 입금 확인·제작 중·발송 완료를 바꿀 수 있습니다.</p>
          <div class="table-wrap">
            <table class="adm-table" id="ordersTable">
              <thead>
                <tr><th>주문번호</th><th>접수</th><th>이름</th><th>연락처</th><th>분류</th><th>상품</th><th>금액</th><th>상태</th><th>제작</th></tr>
              </thead>
              <tbody id="ordersTbody"></tbody>
            </table>
          </div>
        </div>
        <div class="adm-panel" id="orderDetailPanel" hidden></div>
      </section>

      <!-- ============ 메시지 타로 제작기 ============ -->
      <section id="tab-maker" class="adm-tabpane" hidden>
        <div class="adm-grid-2">
          <div class="adm-panel">
            <h2>① 주문 불러오기 / 직접 입력</h2>
            <p class="hint">들어온 주문을 누르면 이름·고민·질문·카드가 자동으로 채워집니다. 주문 없이 직접 입력해도 됩니다.</p>
            <div class="order-pick" id="makerOrderList"></div>
            <div class="adm-row" style="margin-top:10px;">
              <button class="btn btn-ghost btn-sm" data-action="maker-clear">✏️ 직접 입력으로 새로 시작</button>
              <span class="saved-badge" id="makerLoadedBadge">직접 입력</span>
            </div>
            <div class="adm-grid-2" style="grid-template-columns:1fr 1fr;">
              <div><label class="adm-label">내담자 이름</label><input id="mkName" type="text" maxlength="30" placeholder="예) 홍길동" /></div>
              <div><label class="adm-label">고민 분류</label><select id="mkCategory">${catOptions('reunion')}</select></div>
            </div>
            <div class="adm-grid-2" style="grid-template-columns:1fr 1fr;">
              <div><label class="adm-label">이메일 (발송용)</label><input id="mkEmail" type="email" maxlength="120" placeholder="고객 이메일" /></div>
              <div><label class="adm-label">연락처</label><input id="mkPhone" type="text" maxlength="30" /></div>
            </div>
            <label class="adm-label">고민 상황</label>
            <textarea id="mkConcern" rows="4" maxlength="1000" placeholder="고객의 고민 상황"></textarea>
            <label class="adm-label">카드에게 물어볼 질문 4개</label>
            <div id="mkQuestions" class="q-grid"></div>
            <div class="adm-row" style="margin-top:14px;">
              <span class="adm-label" style="margin:0;">오늘의 카드 5장</span>
              <div class="spacer"></div>
              <button class="btn btn-ghost btn-sm" data-action="maker-redraw">🎲 카드 다시 뽑기</button>
            </div>
            <div id="mkCards" class="card-row" style="margin-top:8px;"></div>
          </div>

          <div class="adm-panel">
            <h2>② 메시지 타로 제작하기</h2>
            <p class="hint">5장 카드 뽑기 → 편지형 장문 리포트 생성(Gemini AI, 오류 시 자체 해석 엔진) → A4 편지형 PDF.</p>
            <button class="btn btn-gold btn-big" id="btnGenerate" data-action="maker-generate">✨ 메시지 타로 제작하기</button>
            <div id="makerGenStatus" style="margin-top:12px;"></div>
            <div id="makerResult" hidden>
              <div class="adm-row" style="margin:12px 0 6px;">
                <span class="saved-badge" id="mkSourceBadge"></span>
                <span class="saved-badge" id="mkCharsBadge"></span>
              </div>
              <label class="adm-label">편지 내용 (자유롭게 수정할 수 있어요)</label>
              <textarea id="mkReport" class="report-box" placeholder="생성된 편지가 여기에 표시됩니다."></textarea>
              <div class="adm-row" style="margin-top:10px;">
                <button class="btn btn-gold btn-sm" data-action="maker-pdf">📄 A4 편지형 PDF 다운로드</button>
                <button class="btn btn-line btn-sm" data-action="maker-save">💾 리포트 저장</button>
                <button class="btn btn-line btn-sm" data-action="maker-to-mail">📧 발송 문구 만들기</button>
              </div>
            </div>
          </div>
        </div>

        <div class="adm-panel" id="mailPanel">
          <h2>③ 내담자에게 발송하기</h2>
          <p class="hint">제목·본문을 원클릭으로 복사해 보내시거나 [메일 앱 열기]로 메일 앱을 띄울 수 있어요. PDF는 위 [A4 편지형 PDF 다운로드]로 받아 첨부해 주세요.</p>
          <label class="adm-label">받는 사람 이메일</label>
          <input id="mailTo" type="email" placeholder="고객 이메일" />
          <label class="adm-label">메일 제목</label>
          <div class="adm-row">
            <input id="mailSubject" type="text" style="flex:1;min-width:200px;" />
            <button class="btn btn-line btn-sm" data-action="copy-subject">제목 복사</button>
          </div>
          <label class="adm-label">메일 본문</label>
          <textarea id="mailBody" rows="9" placeholder="[발송 문구 만들기]를 누르면 편지 내용으로 채워집니다."></textarea>
          <div class="adm-row" style="margin-top:10px;">
            <button class="btn btn-line btn-sm" data-action="copy-body">본문 복사</button>
            <a class="btn btn-line btn-sm" id="mailtoLink" href="#">메일 앱 열기</a>
            <div class="spacer"></div>
            <button class="btn btn-gold btn-sm" data-action="mark-sent">✅ 발송 완료로 기록</button>
          </div>
        </div>
      </section>

      <!-- ============ 카톡 상담 보조기 ============ -->
      <section id="tab-kakao" class="adm-tabpane" hidden>
        <div class="adm-panel">
          <h2>💬 실시간 카톡 상담 보조기</h2>
          <p class="hint">고객 고민을 붙여넣고 카드 5장을 펼치면, 카톡으로 끊어 보내기 좋은 말풍선 답변(3~5개)을 만들어 드립니다. 말풍선마다 원터치 복사가 돼요.</p>
          <div class="adm-grid-2">
            <div>
              <div class="adm-grid-2" style="grid-template-columns:1fr 1fr;">
                <div><label class="adm-label">고객 이름 (선택)</label><input id="kkName" type="text" maxlength="30" placeholder="예) 민수님" /></div>
                <div><label class="adm-label">고민 분류</label><select id="kkCategory">${catOptions('reunion')}</select></div>
              </div>
              <label class="adm-label">고객 고민 붙여넣기</label>
              <textarea id="kkConcern" rows="5" maxlength="1000" placeholder="고객이 카톡으로 보내온 고민을 그대로 붙여넣으세요."></textarea>
              <div class="adm-row" style="margin-top:10px;">
                <button class="btn btn-line btn-sm" data-action="kk-auto">🎴 5장 자동으로 펼치기</button>
                <button class="btn btn-ghost btn-sm" data-action="kk-shuffle">🃏 12장 중 직접 고르기</button>
                <button class="btn btn-ghost btn-sm" data-action="kk-reset">초기화</button>
              </div>
              <p class="hint" id="kkPickHint" style="margin-top:10px;">카드를 펼치면 여기에 12장의 카드가 뒤집힌 채로 놓입니다. 그중 5장을 직접 골라 뒤집어 보세요.</p>
              <div id="kkPool" class="adm-card-picker" style="margin-top:8px;"></div>
              <div id="kkSlots" class="card-row" style="margin-top:12px;"></div>
            </div>
            <div>
              <button class="btn btn-gold btn-big" data-action="kk-generate">💬 답변 말풍선 만들기</button>
              <div id="kkStatus" style="margin-top:12px;"></div>
              <div id="kkBubbles" class="bubble-list" style="margin-top:12px;"></div>
              <div class="adm-row" style="margin-top:10px;" id="kkAllRow" hidden>
                <button class="btn btn-line btn-sm" data-action="kk-copy-all">전체 복사</button>
                <span class="saved-badge" id="kkSourceBadge"></span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- ============ 스레드 홍보 글 ============ -->
      <section id="tab-threads" class="adm-tabpane" hidden>
        <div class="adm-panel">
          <h2>🧵 스레드(Threads) 홍보 글 생성기</h2>
          <p class="hint">주제를 고르면 클릭을 부르는 3~4줄 스레드 홍보 글 3종과 사이트 링크를 만들어 드려요.</p>
          <div class="adm-row">
            <div class="chips" id="thTopics"></div>
            <div class="spacer"></div>
            <button class="btn btn-gold btn-sm" data-action="th-generate">✨ 홍보 글 3종 만들기</button>
          </div>
          <label class="adm-label">넣을 사이트 주소</label>
          <input id="thSiteUrl" type="text" />
          <div class="post-list" id="thPosts" style="margin-top:12px;"></div>
        </div>
      </section>

      <!-- ============ 방문자·통계 ============ -->
      <section id="tab-visitors" class="adm-tabpane" hidden>
        <div class="stat-grid" id="visitorStatGrid"></div>
        <div class="adm-panel">
          <h2>📊 최근 7일 방문자 (관리자·테스트 제외)</h2>
          <p class="hint">관리자로 로그인한 기기·쿠키와 검색봇은 '순수 외부 손님'에서 빼고 '관리자·테스트 방문'으로 따로 셉니다. 관리자 로그인 시 그 기기의 이전 방문 기록도 소급해서 관리자 쪽으로 옮깁니다. 방문자 IP는 해시로만 집계하고 원문은 저장하지 않습니다.</p>
          <div class="table-wrap"><table class="adm-table" id="visitorTable"></table></div>
        </div>
        <div class="adm-panel">
          <h2>📦 주문·매출 요약</h2>
          <div class="table-wrap"><table class="adm-table" id="orderSummaryTable" style="min-width:420px;"></table></div>
        </div>
      </section>
    </div>`;

  state.built = true;
  state.tab = 'orders';

  // 탭 전환
  $$('#admTabs .adm-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // 이벤트 위임
  root.addEventListener('click', onAdminClick);
  root.addEventListener('change', onAdminChange);
  root.addEventListener('input', onAdminInput);

  // 질문 4개 · 카톡 슬롯 · 스레드 주제 · 초기값
  renderMakerQuestions(['', '', '', '']);
  renderKakaoSlots();
  renderThreadTopics();
  try { $('#thSiteUrl').value = localStorage.getItem('oju_tarot_site_url') || 'https://ojutarot.onrender.com'; } catch {}
  updateMailtoLink();
  renderThreadsPosts();

  await loadOverview();
}

function switchTab(tab) {
  state.tab = tab;
  $$('#admTabs .adm-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  ['orders', 'maker', 'kakao', 'threads', 'visitors'].forEach((t) => {
    const el = $(`#tab-${t}`);
    if (el) el.hidden = t !== tab;
  });
  if (tab === 'threads' && !state.threads.posts.length) generateThreads();
  if (tab === 'visitors') renderVisitorStats();
  if (tab === 'orders') renderOrdersTable();
}

function onAdminClick(ev) {
  const actionEl = ev.target.closest('[data-action]');
  if (actionEl) {
    const action = actionEl.dataset.action;
    const handler = ACTIONS[action];
    if (handler) {
      ev.preventDefault();
      handler(actionEl, ev);
      return;
    }
  }
  // 주문 테이블 행 클릭
  const row = ev.target.closest('#ordersTbody tr[data-order-id]');
  if (row && !ev.target.closest('select') && !ev.target.closest('button')) {
    openOrderDetail(row.dataset.orderId);
    return;
  }
  // 카톡 카드 풀 클릭
  const poolCard = ev.target.closest('#kkPool [data-pool-index]');
  if (poolCard) { pickKakaoCard(Number(poolCard.dataset.poolIndex)); return; }
  // 카톡 선택된 슬롯 클릭 → 되돌리기
  const slotCard = ev.target.closest('#kkSlots [data-slot-index]');
  if (slotCard) { unpickKakaoCard(Number(slotCard.dataset.slotIndex)); return; }
}

function onAdminChange(ev) {
  const sel = ev.target.closest('#ordersTbody select[data-status-order]');
  if (sel) {
    changeOrderStatus(sel.dataset.statusOrder, sel.value);
    return;
  }
  const detailSel = ev.target.closest('#orderDetailPanel select[data-detail-status]');
  if (detailSel) {
    changeOrderStatus(detailSel.dataset.detailStatus, detailSel.value).then(() => openOrderDetail(detailSel.dataset.detailStatus));
    return;
  }
  if (ev.target.id === 'thSiteUrl') {
    try { localStorage.setItem('oju_tarot_site_url', ev.target.value.trim()); } catch {}
  }
}

function onAdminInput(ev) {
  if (['mailTo', 'mailSubject', 'mailBody'].includes(ev.target.id)) updateMailtoLink();
}

const ACTIONS = {
  logout: () => { setToken(''); fetch('/api/admin/logout', { method: 'POST' }).catch(() => {}); renderLogin('로그아웃되었습니다.'); },
  refresh: async () => { await loadOverview(); showToast('새로고침했어요'); },

  'maker-clear': async () => {
    state.maker.orderId = null;
    state.maker.source = ''; state.maker.model = ''; state.maker.chars = 0;
    const nameEl = $('#mkName'); if (nameEl) nameEl.value = '';
    const em = $('#mkEmail'); if (em) em.value = '';
    const ph = $('#mkPhone'); if (ph) ph.value = '';
    const c = $('#mkConcern'); if (c) c.value = '';
    $('#mkCategory').value = state.categories[0].key;
    renderMakerQuestions(state.categories[0].questions);
    $('#makerLoadedBadge').textContent = '직접 입력';
    $('#makerResult').hidden = true;
    $('#makerGenStatus').innerHTML = '';
    $('#mkReport').value = '';
    await redrawMakerCards();
  },
  'maker-redraw': async () => { await redrawMakerCards(); },
  'maker-generate': () => generateMakerReport(),
  'maker-pdf': () => downloadMakerPdf(),
  'maker-save': () => saveMakerReport(),
  'maker-to-mail': () => fillMailFromMaker(true),

  'copy-subject': () => copyText($('#mailSubject').value, '메일 제목을 복사했어요!'),
  'copy-body': () => copyText($('#mailBody').value, '메일 본문을 복사했어요!'),
  'mark-sent': () => markOrderSent(),

  'kk-auto': () => autoPickKakao(),
  'kk-shuffle': () => shuffleKakaoPool(),
  'kk-reset': () => resetKakao(),
  'kk-generate': () => generateKakaoReply(),
  'kk-copy-all': () => copyText(state.kakao.bubbles.join('\n\n'), '말풍선 전체를 복사했어요!'),

  'th-generate': () => generateThreads(),

  'detail-to-maker': () => detailToMaker(),
  'detail-pdf': () => detailPdf(),
  'detail-mail': () => detailMail()
};

// ---------------------------------------------------------------------------
// 개요 · 주문
// ---------------------------------------------------------------------------
async function loadOverview() {
  try {
    const data = await api('/api/admin/overview');
    state.overview = data;
    if (data.brand) state.brand = data.brand;
    if (Array.isArray(data.statuses) && data.statuses.length) state.statuses = data.statuses;
    renderOrdersStats();
    renderOrdersTable();
    renderMakerOrderList();
    renderVisitorStats();
    const aiBadge = $('#admAiBadge');
    if (aiBadge) aiBadge.textContent = `Gemini ${data.stats.geminiConfigured ? '연결됨' : '없음(자체 엔진)'} · 오늘 AI 호출 ${data.stats.aiCallsToday}회`;
  } catch (e) {
    showToast(e.message);
  }
}

function renderOrdersStats() {
  const grid = $('#ordersStatGrid');
  if (!grid || !state.overview) return;
  const s = state.overview.stats;
  const v = s.visits;
  const tv = v.today;
  const av = { visitors: tv.adminVisitors || 0, views: tv.adminViews || 0 };
  grid.innerHTML = `
    <div class="stat-card main"><div class="s-label">오늘 순수 외부 손님</div><div class="s-value">${tv.visitors}명</div><div class="s-sub">순수 페이지뷰 ${tv.views}회 · 어제 ${v.yesterday.visitors}명</div><div class="s-admin">관리자·테스트 방문 ${av.visitors}명 · ${av.views}회 (제외)</div></div>
    <div class="stat-card"><div class="s-label">오늘 주문</div><div class="s-value">${s.orders.today}건</div><div class="s-sub">누적 주문 ${s.orders.total}건</div></div>
    <div class="stat-card"><div class="s-label">입금대기</div><div class="s-value">${s.orders.pendingCount}건</div><div class="s-sub">입금 확인을 기다리는 주문</div></div>
    <div class="stat-card"><div class="s-label">누적 주문 금액 (취소·대기 제외)</div><div class="s-value">${Number(s.orders.paidTotal || 0).toLocaleString('ko-KR')}원</div><div class="s-sub">입금확인·제작중·발송완료 합계</div></div>`;
}

function renderOrdersTable() {
  const tbody = $('#ordersTbody');
  if (!tbody || !state.overview) return;
  const orders = state.overview.orders || [];
  if (!orders.length) {
    tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:26px;">아직 들어온 주문이 없습니다. 주문이 접수되면 여기에 표시됩니다.</td></tr>`;
    return;
  }
  tbody.innerHTML = orders.map((o) => {
    const made = o.reportReadyAt ? `완료${o.source === 'gemini' ? ' · AI' : o.source === 'fallback' ? ' · 자체' : ''}` : '—';
    return `<tr class="clickable" data-order-id="${escapeHtml(o.id)}">
      <td><b>${escapeHtml(o.id)}</b>${o.test ? ' <small>(테스트)</small>' : ''}</td>
      <td>${escapeHtml(o.createdAtLabel || '')}</td>
      <td>${escapeHtml(o.name)}</td>
      <td>${escapeHtml(o.email || '')}${o.phone ? `<br><small>${escapeHtml(o.phone)}</small>` : ''}</td>
      <td>${escapeHtml(catLabel(o.category))}</td>
      <td>${escapeHtml(o.productLabel || '')}</td>
      <td>${Number(o.amount || 0).toLocaleString('ko-KR')}원</td>
      <td><select data-status-order="${escapeHtml(o.id)}">${state.statuses.map((s) => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
      <td>${escapeHtml(made)}${o.chars ? `<br><small>${o.chars}자</small>` : ''}${o.status === '발송완료' ? '<br><small style="color:var(--ok)">발송완료</small>' : ''}</td>
    </tr>`;
  }).join('');
}

async function changeOrderStatus(id, status) {
  try {
    await api(`/api/admin/orders/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status } });
    showToast(`${id} → ${status}`);
    await loadOverview();
    if (state.detail?.order?.id === id) openOrderDetail(id);
  } catch (e) {
    showToast(e.message);
    await loadOverview();
  }
}

async function openOrderDetail(id) {
  try {
    const data = await api(`/api/admin/orders/${encodeURIComponent(id)}`);
    state.detail = data;
    const o = data.order;
    const panel = $('#orderDetailPanel');
    panel.hidden = false;
    const qs = (o.questions || []).map((q, i) => `<div>Q${i + 1}. ${escapeHtml(q)}</div>`).join('');
    panel.innerHTML = `
      <div class="adm-row" style="margin-bottom:8px;">
        <h2 style="margin:0;">주문 상세 · ${escapeHtml(o.id)}</h2>
        <div class="spacer"></div>
        <span class="status-pill s-${escapeHtml(o.status)}">${escapeHtml(o.status)}</span>
      </div>
      <div class="adm-order-detail">
        <dl>
          <dt>이름</dt><dd><b>${escapeHtml(o.name)}</b></dd>
          <dt>이메일</dt><dd>${escapeHtml(o.email || '—')}</dd>
          <dt>연락처</dt><dd>${escapeHtml(o.phone || '—')}</dd>
          <dt>고민 분류</dt><dd>${escapeHtml(catLabel(o.category))}</dd>
          <dt>상품</dt><dd>${escapeHtml(o.productLabel || '')} (${Number(o.amount || 0).toLocaleString('ko-KR')}원)</dd>
          <dt>상태</dt><dd><select data-detail-status="${escapeHtml(o.id)}">${state.statuses.map((s) => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select></dd>
          <dt>접수</dt><dd>${escapeHtml(o.createdAtLabel || '')}</dd>
          <dt>고민 상황</dt><dd style="white-space:pre-wrap;">${escapeHtml(o.concern || '—')}</dd>
          <dt>질문 4개</dt><dd>${qs || '—'}</dd>
          <dt>무료 맛보기</dt><dd>${escapeHtml(o.previewMessage || '—')}</dd>
          <dt>리포트</dt><dd>${data.report ? `있음 · ${data.report.report?.length || 0}자 (${data.report.source === 'gemini' ? 'Gemini AI' : '자체 해석 엔진'})` : '아직 없음'}</dd>
        </dl>
        <div class="adm-row" style="margin-top:12px;">
          <button class="btn btn-gold btn-sm" data-action="detail-to-maker">✉️ 제작기로 불러오기</button>
          ${data.report ? `<button class="btn btn-line btn-sm" data-action="detail-pdf">📄 PDF 다운로드</button>` : ''}
          <button class="btn btn-line btn-sm" data-action="detail-mail">📧 발송 문구 만들기</button>
        </div>
      </div>`;
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (e) {
    showToast(e.message);
  }
}

async function detailToMaker() {
  const d = state.detail;
  if (!d) return;
  const o = d.order;
  state.maker.orderId = o.id;
  state.maker.cards = d.cards || [];
  state.maker.cardsCompact = (o.cards || []).map((c) => ({ id: c.id, reversed: !!c.reversed }));
  fillMakerFields({
    name: o.name, email: o.email, phone: o.phone, category: o.category,
    concern: o.concern, questions: o.questions
  });
  $('#makerLoadedBadge').textContent = `불러온 주문: ${o.id} (${o.name})`;
  renderMakerCards();
  if (d.report?.report) {
    setMakerReport(d.report.report, d.report.source || o.source || '', o.model || d.report.model || '', d.report.report.length);
    fillMailFromMaker(false);
  } else {
    $('#makerResult').hidden = true;
    $('#mkReport').value = '';
    $('#makerGenStatus').innerHTML = '';
    fillMailFromMaker(false, true);
  }
  switchTab('maker');
  $('#tab-maker').scrollIntoView({ behavior: 'smooth', block: 'start' });
  showToast(`${o.id} 주문을 제작기로 불러왔어요`);
}

async function detailPdf() {
  const d = state.detail;
  if (!d?.report?.report) return;
  await requestPdf({
    orderId: d.order.id, name: d.order.name, category: d.order.category,
    report: d.report.report, cards: d.order.cards
  });
}

function detailMail() {
  const d = state.detail;
  if (!d) return;
  state.maker.orderId = d.order.id;
  fillMakerFields({ name: d.order.name, email: d.order.email, phone: d.order.phone, category: d.order.category, concern: d.order.concern, questions: d.order.questions });
  if (d.report?.report) {
    $('#mkReport').value = d.report.report;
  }
  fillMailFromMaker(true);
  switchTab('maker');
  setTimeout(() => $('#mailPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
  showToast('발송 문구를 준비했어요');
}

// ---------------------------------------------------------------------------
// 제작기 (PDF 자판기)
// ---------------------------------------------------------------------------
function renderMakerOrderList() {
  const wrap = $('#makerOrderList');
  if (!wrap || !state.overview) return;
  const orders = state.overview.orders || [];
  if (!orders.length) {
    wrap.innerHTML = `<div style="padding:16px;color:var(--muted);font-size:13.5px;text-align:center;">아직 주문이 없습니다. 아래 [직접 입력으로 새로 시작]을 눌러 바로 만들어 볼 수 있어요.</div>`;
    return;
  }
  wrap.innerHTML = orders.slice(0, 40).map((o) => `
    <button type="button" class="order-pick-item ${state.maker.orderId === o.id ? 'active' : ''}" data-load-order="${escapeHtml(o.id)}">
      <div class="op-top"><span>${escapeHtml(o.name)} · ${escapeHtml(catLabel(o.category))}</span><span class="status-pill s-${escapeHtml(o.status)}">${escapeHtml(o.status)}</span></div>
      <div class="op-sub">${escapeHtml(o.id)} · ${escapeHtml(o.createdAtLabel || '')} · ${escapeHtml(o.productLabel || '')}${o.reportReadyAt ? ' · 제작완료' : ''}</div>
    </button>`).join('');
  $$('[data-load-order]', wrap).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.loadOrder;
      try {
        const data = await api(`/api/admin/orders/${encodeURIComponent(id)}`);
        state.detail = data;
        await detailToMaker();
      } catch (e) { showToast(e.message); }
    });
  });
}

function renderMakerQuestions(values) {
  const wrap = $('#mkQuestions');
  if (!wrap) return;
  wrap.innerHTML = [0, 1, 2, 3].map((i) => `
    <div class="q-row">
      <span class="q-tag">Q${i + 1}</span>
      <input type="text" maxlength="200" data-mkq="${i}" value="${escapeHtml(values?.[i] || '')}" placeholder="질문 ${i + 1}" />
    </div>`).join('');
}

function fillMakerFields({ name, email, phone, category, concern, questions }) {
  if ($('#mkName')) $('#mkName').value = name || '';
  if ($('#mkEmail')) $('#mkEmail').value = email || '';
  if ($('#mkPhone')) $('#mkPhone').value = phone || '';
  if ($('#mkCategory')) $('#mkCategory').value = category || state.categories[0].key;
  if ($('#mkConcern')) $('#mkConcern').value = concern || '';
  renderMakerQuestions(questions || []);
}

function makerQuestions() {
  return $$('#mkQuestions input').map((i) => i.value.trim());
}

function renderMakerCards() {
  const wrap = $('#mkCards');
  if (!wrap) return;
  if (!state.maker.cards?.length) {
    wrap.innerHTML = `<div style="grid-column:1/-1;padding:12px;color:var(--muted);font-size:13px;">카드가 아직 없습니다. [카드 다시 뽑기]를 누르거나 [메시지 타로 제작하기]를 누르면 5장을 뽑습니다.</div>`;
    return;
  }
  wrap.innerHTML = state.maker.cards.map((c) => tarotCardHtml(c)).join('');
}

async function redrawMakerCards() {
  try {
    const data = await api('/api/admin/draw', { method: 'POST', body: { count: 5 } });
    state.maker.cards = data.cards.map((c, i) => ({
      ...c, index: i + 1,
      positionLabel: ['지금 내 자리', '숨은 빗장', '흐름의 열쇠', '다가오는 씨앗', '한 달 뒤의 메시지'][i],
      positionHint: ['현재 상황과 마음', '문제의 원인과 상대의 속마음', '지금 해야 할 일', '기회와 변화의 조짐', '앞으로의 방향과 결론'][i]
    }));
    state.maker.cardsCompact = data.cards.map((c) => ({ id: c.id, reversed: !!c.reversed }));
    renderMakerCards();
  } catch (e) { showToast(e.message); }
}

function setMakerReport(report, source, model, chars) {
  $('#makerResult').hidden = false;
  $('#mkReport').value = report;
  state.maker.source = source;
  state.maker.model = model || '';
  state.maker.chars = chars || report.length;
  const sb = $('#mkSourceBadge');
  sb.textContent = source === 'gemini' ? `Gemini AI${model ? ' · ' + model : ''}` : '자체 해석 엔진 (폴백)';
  sb.className = 'saved-badge ' + (source === 'gemini' ? 'gemini' : 'fallback');
  $('#mkCharsBadge').textContent = `${state.maker.chars.toLocaleString('ko-KR')}자`;
}

async function generateMakerReport() {
  if (state.maker.generating) return;
  const name = $('#mkName').value.trim();
  const category = $('#mkCategory').value;
  const concern = $('#mkConcern').value.trim();
  if (!name) { showToast('내담자 이름을 먼저 적어 주세요'); $('#mkName').focus(); return; }
  const questions = makerQuestions();

  state.maker.generating = true;
  const btn = $('#btnGenerate');
  btn.disabled = true;
  btn.textContent = '카드를 펼치고 편지를 쓰는 중…';
  $('#makerGenStatus').innerHTML = `<div class="ai-loading"><span class="dots"><i></i><i></i><i></i></span> 카드를 펼치고 편지를 쓰는 중입니다… (AI 작성 시 20초 정도 걸릴 수 있어요)</div>`;
  try {
    const data = await api('/api/admin/generate-report', {
      method: 'POST',
      body: {
        orderId: state.maker.orderId || null,
        name, category, concern, questions,
        cards: state.maker.cardsCompact?.length === 5 ? state.maker.cardsCompact : null
      }
    });
    state.maker.cards = data.cards;
    state.maker.cardsCompact = data.cardsCompact;
    renderMakerCards();
    setMakerReport(data.report, data.source, data.model, data.chars);
    $('#makerGenStatus').innerHTML = `<div class="hint" style="margin:0;">✅ 리포트가 완성되었습니다. (${data.source === 'gemini' ? 'Gemini AI' : '자체 해석 엔진'}, ${Number(data.chars).toLocaleString('ko-KR')}자) 내용을 다듬은 뒤 PDF로 받아 보세요.</div>`;
    fillMailFromMaker(false);
    loadOverview();
  } catch (e) {
    $('#makerGenStatus').innerHTML = `<p class="form-msg" style="margin:0;">${escapeHtml(e.message)}</p>`;
  } finally {
    state.maker.generating = false;
    btn.disabled = false;
    btn.textContent = '✨ 메시지 타로 제작하기';
  }
}

function makerMailParts() {
  const name = $('#mkName').value.trim() || '고객';
  const report = ($('#mkReport')?.value || '').trim();
  const subject = `[오주 메시지 타로] ${name}님께 드리는 메시지 타로 편지`;
  const body = report
    ? `${name}님, 안녕하세요.\n오주 메시지 타로입니다.\n\n고민해 주신 내용에 대해 오늘 뽑힌 다섯 장의 카드로 편지를 써 드렸습니다.\n아래 편지를 천천히 읽어 보세요. (편지형 PDF 파일도 함께 보내 드립니다.)\n\n────────────────────\n\n${report}\n\n────────────────────\n문의: 1811-1992 · 010-2459-9811\n오주 메시지 타로 · 오주소프트`
    : `${name}님, 안녕하세요.\n오주 메시지 타로입니다.\n\n`;
  return { subject, body };
}

function fillMailFromMaker(showToastMsg = true, emptyOnly = false) {
  const parts = makerMailParts();
  const subj = $('#mailSubject');
  const body = $('#mailBody');
  const to = $('#mailTo');
  if (!subj || !body) return;
  if (emptyOnly) {
    if (to && !to.value) to.value = $('#mkEmail')?.value.trim() || '';
    return;
  }
  if (to) to.value = $('#mkEmail')?.value.trim() || to.value || '';
  subj.value = parts.subject;
  body.value = parts.body;
  updateMailtoLink();
  if (showToastMsg) {
    showToast('발송 문구를 만들었어요');
    $('#mailPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function updateMailtoLink() {
  const a = $('#mailtoLink');
  if (!a) return;
  const to = $('#mailTo')?.value.trim() || '';
  const subject = $('#mailSubject')?.value || '';
  const body = $('#mailBody')?.value || '';
  a.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  a.classList.toggle('btn-gold', false);
}

async function saveMakerReport(silent = false) {
  const report = ($('#mkReport')?.value || '').trim();
  if (!report) { showToast('저장할 리포트가 없습니다'); return false; }
  if (!state.maker.orderId) {
    showToast('주문과 연결된 리포트만 저장됩니다. (직접 입력은 PDF로만 받을 수 있어요)');
    return false;
  }
  try {
    await api('/api/admin/save-report', { method: 'POST', body: { orderId: state.maker.orderId, report } });
    if (!silent) showToast('리포트를 저장했어요');
    await loadOverview();
    return true;
  } catch (e) {
    showToast(e.message);
    return false;
  }
}

async function requestPdf({ orderId, name, category, report, cards }) {
  try {
    showToast('PDF를 만드는 중…');
    const res = await fetch('/api/admin/pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': token },
      body: JSON.stringify({ orderId: orderId || null, name, category, report, cards })
    });
    if (res.status === 401) { setToken(''); renderLogin('로그인이 만료되었습니다.'); return; }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'PDF 생성에 실패했어요.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, '');
    const safeName = (name || '고객').replace(/[^\w가-힣-]/g, '') || '고객';
    a.href = url;
    a.download = `메시지타로_${safeName}_${today}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast('PDF를 다운로드했어요');
  } catch (e) {
    showToast(e.message || 'PDF 생성 중 문제가 생겼어요');
  }
}

function downloadMakerPdf() {
  const report = ($('#mkReport')?.value || '').trim();
  if (!report) { showToast('먼저 [메시지 타로 제작하기]로 리포트를 만들어 주세요'); return; }
  requestPdf({
    orderId: state.maker.orderId,
    name: $('#mkName').value.trim() || '고객',
    category: $('#mkCategory').value,
    report,
    cards: state.maker.cardsCompact
  });
}

async function markOrderSent() {
  if (!state.maker.orderId) { showToast('주문과 연결된 경우에만 발송 완료로 기록할 수 있어요'); return; }
  const saved = await saveMakerReport(true);
  if (!saved && ($('#mkReport')?.value || '').trim()) return;
  try {
    await api(`/api/admin/orders/${encodeURIComponent(state.maker.orderId)}`, { method: 'PATCH', body: { status: '발송완료' } });
    showToast('발송 완료로 기록했어요 ✅');
    await loadOverview();
    if (state.detail?.order?.id === state.maker.orderId) openOrderDetail(state.maker.orderId);
  } catch (e) { showToast(e.message); }
}

// ---------------------------------------------------------------------------
// 카톡 상담 보조기
// ---------------------------------------------------------------------------
function renderKakaoPool() {
  const wrap = $('#kkPool');
  if (!wrap) return;
  const { pool, picked } = state.kakao;
  if (!pool.length) {
    wrap.innerHTML = '';
    $('#kkPickHint') && ($('#kkPickHint').textContent = '카드를 펼치면 여기에 12장의 카드가 뒤집힌 채로 놓입니다. 그중 5장을 직접 골라 뒤집어 보세요.');
    return;
  }
  wrap.innerHTML = pool.map((c, i) => {
    const used = picked.includes(i);
    if (used) {
      const order = picked.indexOf(i) + 1;
      return `<div class="pick-slot filled card-back picked" data-pool-index="${i}" title="눌러서 되돌리기" aria-label="카드 ${i + 1} 선택됨 ${order}번"><span class="slot-check">✓</span><span class="slot-label">선택됨 ${order}번</span></div>`;
    }
    return `<button type="button" class="pick-slot card-back" data-pool-index="${i}" title="눌러서 고르기" aria-label="뒤집힌 카드 ${i + 1} 고르기">
      <span class="slot-label">카드 ${i + 1}</span>
    </button>`;
  }).join('');
  const hint = $('#kkPickHint');
  if (hint) hint.textContent = `12장 중 ${picked.length}/5장을 골랐습니다. 뒤집힌 카드를 다시 누르면 되돌릴 수 있어요.`;
}

function renderKakaoSlots() {
  const wrap = $('#kkSlots');
  if (!wrap) return;
  const labels = ['지금 내 자리', '숨은 빗장', '흐름의 열쇠', '다가오는 씨앗', '한 달 뒤의 메시지'];
  const hints = ['현재 상황과 마음', '원인과 속마음', '해야 할 일', '기회의 조짐', '앞으로의 방향'];
  const cards = state.kakao.picked.map((idx) => state.kakao.pool[idx]);
  wrap.innerHTML = [0, 1, 2, 3, 4].map((i) => {
    const c = cards[i];
    if (!c) {
      return `<div class="tarot-wrap"><div class="tarot-pos">${i + 1}. ${labels[i]}<small>${hints[i]}</small></div>
        <div class="pick-slot card-back empty"><span class="slot-label">카드를 고르세요</span></div></div>`;
    }
    return tarotCardHtml({
      ...c, index: i + 1, positionLabel: labels[i], positionHint: hints[i]
    }).replace('class="tarot-card', `data-slot-index="${i}" title="눌러서 되돌리기" class="tarot-card`);
  }).join('');
}

async function fetchKakaoPool(count = 12) {
  const data = await api('/api/admin/draw', { method: 'POST', body: { count } });
  state.kakao.pool = data.cards;
  state.kakao.picked = [];
  state.kakao.bubbles = [];
  state.kakao.source = '';
  $('#kkBubbles').innerHTML = '';
  $('#kkAllRow').hidden = true;
  $('#kkStatus').innerHTML = '';
}

async function shuffleKakaoPool() {
  try {
    await fetchKakaoPool(12);
    renderKakaoPool();
    renderKakaoSlots();
    showToast('12장을 뒤집어 놓았어요. 5장을 골라 보세요');
  } catch (e) { showToast(e.message); }
}

async function autoPickKakao() {
  try {
    if (state.kakao.pool.length !== 12) await fetchKakaoPool(12);
    state.kakao.picked = [0, 1, 2, 3, 4];
    renderKakaoPool();
    renderKakaoSlots();
    showToast('5장을 펼쳤어요');
  } catch (e) { showToast(e.message); }
}

function pickKakaoCard(poolIdx) {
  if (!state.kakao.pool[poolIdx]) return;
  const already = state.kakao.picked.indexOf(poolIdx);
  if (already !== -1) { state.kakao.picked.splice(already, 1); }
  else {
    if (state.kakao.picked.length >= 5) { showToast('5장까지만 고를 수 있어요. 하나를 눌러 되돌린 뒤 고르세요'); return; }
    state.kakao.picked.push(poolIdx);
  }
  renderKakaoPool();
  renderKakaoSlots();
}

function unpickKakaoCard(slotIdx) {
  state.kakao.picked.splice(slotIdx, 1);
  renderKakaoPool();
  renderKakaoSlots();
}

function resetKakao() {
  state.kakao.pool = [];
  state.kakao.picked = [];
  state.kakao.bubbles = [];
  renderKakaoPool();
  renderKakaoSlots();
  $('#kkBubbles').innerHTML = '';
  $('#kkAllRow').hidden = true;
  $('#kkStatus').innerHTML = '';
  $('#kkPickHint').textContent = '카드를 펼치면 여기에 12장의 카드가 뒤집힌 채로 놓입니다. 그중 5장을 직접 골라 뒤집어 보세요.';
}

async function generateKakaoReply() {
  if (state.kakao.loading) return;
  const concern = $('#kkConcern').value.trim();
  const name = $('#kkName').value.trim();
  const category = $('#kkCategory').value;
  if (!concern) { showToast('고객 고민을 먼저 붙여넣어 주세요'); $('#kkConcern').focus(); return; }
  if (state.kakao.picked.length !== 5) {
    showToast('카드가 5장 선택되지 않아 자동으로 5장을 뽑았어요');
    await autoPickKakao();
  }
  const cards = state.kakao.picked.map((i) => ({ id: state.kakao.pool[i].id, reversed: !!state.kakao.pool[i].reversed }));
  state.kakao.loading = true;
  $('#kkStatus').innerHTML = `<div class="ai-loading"><span class="dots"><i></i><i></i><i></i></span> 카톡 답변 말풍선을 만드는 중…</div>`;
  $('#kkBubbles').innerHTML = '';
  $('#kkAllRow').hidden = true;
  try {
    const data = await api('/api/admin/kakao-reply', { method: 'POST', body: { name, category, concern, cards } });
    state.kakao.bubbles = data.bubbles;
    state.kakao.source = data.source;
    $('#kkStatus').innerHTML = `<div class="hint" style="margin:0;">✅ 말풍선 ${data.bubbles.length}개가 준비되었습니다. (${data.source === 'gemini' ? 'Gemini AI' : '자체 해석 엔진'})</div>`;
    $('#kkBubbles').innerHTML = data.bubbles.map((b, i) => `
      <div class="bubble-row">
        <div class="bubble">${escapeHtml(b)}</div>
        <button type="button" class="copy-btn" data-copy-bubble="${i}">복사</button>
      </div>`).join('');
    $$('[data-copy-bubble]', $('#kkBubbles')).forEach((btn) => {
      btn.addEventListener('click', () => copyText(data.bubbles[Number(btn.dataset.copyBubble)], `${Number(btn.dataset.copyBubble) + 1}번 말풍선을 복사했어요!`));
    });
    $('#kkAllRow').hidden = false;
    $('#kkSourceBadge').textContent = data.source === 'gemini' ? `Gemini AI${data.model ? ' · ' + data.model : ''}` : '자체 해석 엔진';
    loadOverview();
  } catch (e) {
    $('#kkStatus').innerHTML = `<p class="form-msg" style="margin:0;">${escapeHtml(e.message)}</p>`;
  } finally {
    state.kakao.loading = false;
  }
}

// ---------------------------------------------------------------------------
// 스레드 홍보 글
// ---------------------------------------------------------------------------
function renderThreadTopics() {
  const wrap = $('#thTopics');
  if (!wrap) return;
  const topics = [
    { key: 'reunion', label: '재회운', emoji: '💭' },
    { key: 'love', label: '연애운', emoji: '💕' },
    { key: 'money', label: '금전운', emoji: '💰' },
    { key: 'work', label: '이직운', emoji: '💼' }
  ];
  wrap.innerHTML = topics.map((t) => `<button type="button" class="chip ${t.key === state.threads.topic ? 'active' : ''}" data-th-topic="${t.key}">${t.emoji} ${t.label}</button>`).join('');
  $$('[data-th-topic]', wrap).forEach((btn) => {
    btn.addEventListener('click', () => {
      state.threads.topic = btn.dataset.thTopic;
      renderThreadTopics();
      generateThreads();
    });
  });
}

async function generateThreads() {
  try {
    const siteUrl = ($('#thSiteUrl')?.value || '').trim() || location.origin;
    const data = await api('/api/admin/threads', { method: 'POST', body: { topic: state.threads.topic, siteUrl } });
    state.threads.posts = data.posts;
    renderThreadsPosts();
  } catch (e) {
    showToast(e.message);
  }
}

function renderThreadsPosts() {
  const wrap = $('#thPosts');
  if (!wrap) return;
  if (!state.threads.posts.length) {
    wrap.innerHTML = `<p class="hint">주제를 고르고 [홍보 글 3종 만들기]를 눌러 주세요.</p>`;
    return;
  }
  wrap.innerHTML = state.threads.posts.map((p, i) => `
    <div class="post-card">
      <div class="p-head">
        <span>홍보 글 ${p.variant} · ${escapeHtml(p.topic)}</span>
        <button type="button" class="copy-btn" data-copy-post="${i}">복사</button>
      </div>
      <div class="p-body">${escapeHtml(p.text)}</div>
    </div>`).join('');
  $$('[data-copy-post]', wrap).forEach((btn) => {
    btn.addEventListener('click', () => copyText(state.threads.posts[Number(btn.dataset.copyPost)].text, '스레드 홍보 글을 복사했어요!'));
  });
}

// ---------------------------------------------------------------------------
// 방문자·통계
// ---------------------------------------------------------------------------
function renderVisitorStats() {
  if (!state.overview) return;
  const s = state.overview.stats;
  const v = s.visits;
  const vsGrid = $('#visitorStatGrid');
  if (vsGrid) {
    const t = v.today;
    const y = v.yesterday;
    vsGrid.innerHTML = `
      <div class="stat-card main"><div class="s-label">오늘 순수 외부 손님</div><div class="s-value">${t.visitors}명</div><div class="s-sub">${escapeHtml(t.date)} · 순수 페이지뷰 ${t.views}회</div><div class="s-admin">관리자·테스트 방문 ${t.adminVisitors || 0}명 · ${t.adminViews || 0}회 (제외됨)</div></div>
      <div class="stat-card"><div class="s-label">오늘 순수 페이지뷰</div><div class="s-value">${t.views}회</div><div class="s-sub">관리자·테스트·봇 제외</div><div class="s-admin">관리자·테스트 페이지뷰 ${t.adminViews || 0}회 별도</div></div>
      <div class="stat-card"><div class="s-label">어제 순수 외부 손님</div><div class="s-value">${y.visitors}명</div><div class="s-sub">${escapeHtml(y.date)} · 순수 페이지뷰 ${y.views}회</div><div class="s-admin">관리자·테스트 방문 ${y.adminVisitors || 0}명 · ${y.adminViews || 0}회</div></div>
      <div class="stat-card"><div class="s-label">누적 순수 외부 손님</div><div class="s-value">${v.totalVisitors}명</div><div class="s-sub">누적 순수 페이지뷰 ${v.totalViews}회</div><div class="s-admin">관리자·테스트 누적 ${v.adminTotalVisitors || 0}명 · ${v.adminTotalViews || 0}회</div></div>`;
  }
  const vt = $('#visitorTable');
  if (vt) {
    const rows = [...v.recent].reverse();
    vt.innerHTML = `<thead><tr><th>날짜</th><th>순수 외부 손님</th><th>순수 페이지뷰</th><th class="th-admin">관리자·테스트</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${escapeHtml(r.date)}${r.date === v.today.date ? ' <small>(오늘)</small>' : ''}</td><td><b>${r.visitors}명</b></td><td>${r.views}회</td><td class="td-admin"><small>${r.adminVisitors || 0}명 · ${r.adminViews || 0}회</small></td></tr>`).join('')}</tbody>`;
  }
  const os = $('#orderSummaryTable');
  if (os) {
    const c = s.orders.statusCounts || {};
    os.innerHTML = `<thead><tr><th>상태</th><th>건수</th></tr></thead>
      <tbody>${state.statuses.map((st) => `<tr><td><span class="status-pill s-${escapeHtml(st)}">${escapeHtml(st)}</span></td><td>${c[st] || 0}건</td></tr>`).join('')}
      <tr><td><b>누적 주문 금액 (대기·취소 제외)</b></td><td><b>${Number(s.orders.paidTotal || 0).toLocaleString('ko-KR')}원</b></td></tr>
      <tr><td>오늘 AI 호출</td><td>${s.aiCallsToday}회 / 상한 200회</td></tr></tbody>`;
  }
}

// ---------------------------------------------------------------------------
// 부팅
// ---------------------------------------------------------------------------
async function bootAdmin() {
  const root = $('#adminApp');
  if (!root) return;
  if (!token) { renderLogin(); return; }
  if (state.built) { await loadOverview(); return; }
  try {
    const res = await fetch('/api/admin/verify', { headers: { 'x-admin-token': token } });
    if (!res.ok) { setToken(''); renderLogin(); return; }
  } catch {
    renderLogin('서버와 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
    return;
  }
  await buildAdminShell();
}

window.addEventListener('oju:show-admin', () => { void bootAdmin(); });
document.addEventListener('DOMContentLoaded', () => {
  if (location.hash === '#admin' || location.hash.startsWith('#admin/')) void bootAdmin();
});
