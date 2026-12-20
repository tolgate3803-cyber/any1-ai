// 오주 메시지 타로 — 고객 화면 스크립트 + 공용 UI 도우미

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const state = {
  config: null,
  category: 'reunion',
  product: 'pdf',
  preview: null, // { cards, cardsCompact, message }
  previewLoading: false,
  submitting: false
};

const FALLBACK_ACCOUNT = '666202-01-980099';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let toastTimer = null;
export function showToast(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
}

export async function copyText(text, okMessage = '복사했어요!') {
  const value = String(text ?? '');
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
    } else {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showToast(okMessage);
    return true;
  } catch (err) {
    console.warn('copy failed', err);
    showToast('복사가 안 되었어요. 길게 눌러 선택해 복사해 주세요.');
    return false;
  }
}

// 카드 ID → 번들된 정통 라이더-웨이트(RWS) 카드 일러스트 경로
const CARD_IMAGE_VERSION = 'rws1';
export function cardImagePath(card) {
  const id = String(card?.id || '');
  return /^[a-z0-9-]+$/i.test(id) ? `/cards/${id}.webp?v=${CARD_IMAGE_VERSION}` : '';
}

export function tarotCardHtml(card, opts = {}) {
  const suitClass = card.arcana === 'major' ? 'major' : (card.suitName === '완드' ? 'wands' : card.suitName === '컵' ? 'cups' : card.suitName === '소드' ? 'swords' : 'pentacles');
  const showPos = opts.showPosition !== false;
  const pos = card.positionLabel ? `<div class="tarot-pos">${card.index}. ${escapeHtml(card.positionLabel)}<small>${escapeHtml(card.positionHint || '')}</small></div>` : '';
  const img = cardImagePath(card);
  const name = escapeHtml(card.name || '');
  const dirLabel = card.reversed ? '▼ 역방향' : '▲ 정방향';
  const dirWord = card.direction || (card.reversed ? '역방향' : '정방향');
  const tip = `${card.name || ''} (${dirWord})${(card.keywords && card.keywords.length) ? ' — ' + card.keywords.join(', ') : ''}`;
  return `
    <div class="tarot-wrap" title="${escapeHtml(tip)}">
      ${showPos ? pos : ''}
      <div class="tarot-card ${suitClass} ${card.reversed ? 'rv' : ''}">
        <div class="t-frame">
          ${img ? `<img class="t-img" src="${img}" alt="${name} 타로 카드 (${dirWord})" width="300" height="527" loading="lazy" decoding="async" draggable="false" />` : ''}
        </div>
      </div>
      <div class="tarot-caption">
        <span class="t-name">${name}</span>
        <span class="t-dir ${card.reversed ? 'rv' : 'up'}">${dirLabel}</span>
      </div>
    </div>`;
}

window.OjuUI = { escapeHtml, copyText, showToast, tarotCardHtml, cardImagePath };

// ---------------------------------------------------------------------------
// 고객 화면
// ---------------------------------------------------------------------------
async function loadConfig() {
  const res = await fetch('/api/config');
  const data = await res.json();
  if (!data.ok) throw new Error('config load failed');
  state.config = data;
  if (data.brand?.disclaimer) {
    const d = $('#disclaimerText');
    if (d) d.textContent = data.brand.disclaimer;
  }
  state.category = data.categories[0]?.key || 'reunion';
  renderCategoryChips();
  renderQuestions(true);
  renderProductCards();
  renderProductOptions();
}

function renderCategoryChips() {
  const wrap = $('#categoryChips');
  if (!wrap || !state.config) return;
  wrap.innerHTML = state.config.categories.map((c) => (
    `<button type="button" class="chip ${c.key === state.category ? 'active' : ''}" data-cat="${c.key}" role="radio" aria-checked="${c.key === state.category}">${escapeHtml(c.emoji)} ${escapeHtml(c.label)}</button>`
  )).join('');
  $$('.chip', wrap).forEach((btn) => {
    btn.addEventListener('click', () => {
      state.category = btn.dataset.cat;
      $$('.chip', wrap).forEach((b) => {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-checked', b === btn ? 'true' : 'false');
      });
      renderQuestions(true);
    });
  });
}

function renderQuestions(reset = false) {
  const wrap = $('#questionInputs');
  if (!wrap || !state.config) return;
  const cat = state.config.categories.find((c) => c.key === state.category) || state.config.categories[0];
  const existing = $$('input', wrap).map((i) => i.value);
  wrap.innerHTML = cat.questions.map((q, i) => `
    <div class="q-row">
      <span class="q-tag">Q${i + 1}</span>
      <input type="text" maxlength="200" data-q="${i}" value="${escapeHtml(reset ? q : (existing[i] || q))}" aria-label="질문 ${i + 1}" />
    </div>`).join('');
}

function renderProductCards() {
  const wrap = $('#productCards');
  if (!wrap || !state.config) return;
  const emoji = { pdf: '📜', kakao: '💬' };
  const bullets = {
    pdf: ['5장의 카드 자세한 해석', '질문 4개에 대한 맞춤 답변', '앞으로의 조언 3가지', 'A4 편지형 PDF 이메일 발송'],
    kakao: ['실시간 카톡으로 카드 5장 풀이', '입금 확인 후 시간 약속', '궁금한 점 바로 질문', '상담 내용 요약 정리']
  };
  wrap.innerHTML = state.config.products.map((p) => `
    <div class="product-card">
      <span class="p-emoji">${emoji[p.key] || '🔮'}</span>
      <h3>${escapeHtml(p.label)}</h3>
      <div class="p-price">${escapeHtml(p.priceText)}</div>
      <p>${escapeHtml(p.desc)}</p>
      <ul>${(bullets[p.key] || []).map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
    </div>`).join('');
}

function renderProductOptions() {
  const wrap = $('#productOptions');
  if (!wrap || !state.config) return;
  wrap.innerHTML = state.config.products.map((p) => `
    <label class="product-opt ${p.key === state.product ? 'active' : ''}" data-p="${p.key}">
      <input type="radio" name="product" value="${p.key}" ${p.key === state.product ? 'checked' : ''} />
      <div class="po-title">${p.key === 'pdf' ? '📜' : '💬'} ${escapeHtml(p.label)}</div>
      <div class="po-price">${escapeHtml(p.priceText)}</div>
      <div class="po-desc">${escapeHtml(p.desc)}</div>
    </label>`).join('');
  $$('.product-opt', wrap).forEach((el) => {
    el.addEventListener('click', () => {
      state.product = el.dataset.p;
      $$('.product-opt', wrap).forEach((x) => x.classList.toggle('active', x === el));
    });
  });
}

function showFormMessage(msg) {
  const el = $('#formMessage');
  if (!el) return;
  if (!msg) { el.hidden = true; el.textContent = ''; return; }
  el.textContent = msg;
  el.hidden = false;
}

function collectForm() {
  return {
    name: $('#fName').value.trim(),
    email: $('#fEmail').value.trim(),
    phone: $('#fPhone').value.trim(),
    category: state.category,
    concern: $('#fConcern').value.trim(),
    questions: $$('#questionInputs input').map((i) => i.value.trim()).filter(Boolean)
  };
}

function validateBeforePreview(form) {
  if (!form.name) return '이름을 적어 주세요.';
  if (!form.category) return '고민 분류를 골라 주세요.';
  if (form.concern.length < 5) return '고민 상황을 조금만 더 자세히 적어 주세요. (5자 이상)';
  return '';
}

async function handlePreview() {
  if (state.previewLoading) return;
  showFormMessage('');
  const form = collectForm();
  const err = validateBeforePreview(form);
  if (err) { showFormMessage(err); return; }

  const btn = $('#btnPreview');
  state.previewLoading = true;
  btn.disabled = true;
  const original = btn.innerHTML;
  btn.innerHTML = '카드를 섞는 중… <span class="dots">✦</span>';
  try {
    const res = await fetch('/api/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: form.name, category: form.category, concern: form.concern })
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '미리보기를 불러오지 못했어요.');
    state.preview = { cards: data.cards, cardsCompact: data.cardsCompact, message: data.message, category: data.category };
    renderPreview();
    $('#orderResult').hidden = true;
    $('#previewPanel').hidden = false;
    $('#previewPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    showFormMessage(e.message || '잠시 후 다시 시도해 주세요.');
  } finally {
    state.previewLoading = false;
    btn.disabled = false;
    btn.innerHTML = original;
  }
}

function renderPreview() {
  const p = state.preview;
  if (!p) return;
  const cardsEl = $('#previewCards');
  cardsEl.innerHTML = p.cards.map((c) => tarotCardHtml(c)).join('');
  // 카드 하나씩 뒤집히는 느낌
  $$('.tarot-card', cardsEl).forEach((el, i) => {
    el.style.opacity = '0';
    el.style.transform = 'rotateY(90deg)';
    setTimeout(() => {
      el.style.transition = 'transform 0.45s ease, opacity 0.3s ease';
      el.style.opacity = '1';
      el.style.transform = 'rotateY(0deg)';
    }, 90 * i + 60);
  });
  $('#previewMessage').textContent = p.message;
  renderProductOptions();
}

function buildOrderResult(data) {
  const { order, payment } = data;
  const bank = payment.bank;
  const el = $('#orderResult');
  el.innerHTML = `
    <h3>✅ 주문이 접수되었습니다</h3>
    <p style="margin:0 0 10px;color:var(--text-dim);font-size:14.5px;">아래 금액을 입금해 주시면 확인 후 제작을 시작합니다.</p>
    <div class="order-id" id="resOrderId">${escapeHtml(order.id)}</div>

    <div class="pay-box">
      <div class="pay-row">
        <span class="k">신청 상품</span>
        <span class="v">${escapeHtml(order.productLabel)}</span>
      </div>
      <div class="pay-row">
        <span class="k">입금 금액</span>
        <span class="v big">${escapeHtml(payment.amountText)}</span>
      </div>
      <div class="pay-row">
        <span class="k">입금 계좌</span>
        <span class="v big">${escapeHtml(bank.name)} ${escapeHtml(bank.account)}</span>
        <button type="button" class="copy-btn" data-copy="${escapeHtml(bank.account)}">계좌번호 복사</button>
      </div>
      <div class="pay-row">
        <span class="k">예금주</span>
        <span class="v">${escapeHtml(bank.holder)}</span>
      </div>
      <div class="pay-row">
        <span class="k">주문번호</span>
        <span class="v">${escapeHtml(order.id)}</span>
        <button type="button" class="copy-btn" data-copy="${escapeHtml(order.id)}">주문번호 복사</button>
      </div>
    </div>

    <p class="depositor-note">💡 <b>입금자명 안내</b> — ${escapeHtml(payment.depositorGuide)}<br />예금주 이름과 다른 이름으로 입금하시면 확인이 늦어질 수 있어요.</p>

    <ol class="next-steps">
      <li>${escapeHtml(bank.name)} <b>${escapeHtml(bank.account)}</b>(예금주 ${escapeHtml(bank.holder)})로 <b>${escapeHtml(payment.amountText)}</b>를 입금합니다.</li>
      <li>입금자명 뒤에 <b>${escapeHtml((state.config?.brand?.depositorTag) || '(타로입금)')}</b>을 붙여 주세요. 예: <b>${escapeHtml(order.name)}${escapeHtml((state.config?.brand?.depositorTag) || '(타로입금)')}</b></li>
      <li>입금 확인 후 <b>${order.product === 'kakao' ? '카톡·문자로 상담 시간을 정해' : '하루 안에 편지 PDF를 이메일로'}</b> 보내 드립니다.</li>
      <li>문의: <a href="tel:18111992" style="color:var(--gold)">${escapeHtml(payment.contact)}</a></li>
    </ol>
    <div class="adm-row" style="margin-top:14px;">
      <button type="button" class="btn btn-line btn-sm" id="btnCopyGuide">입금 안내 전체 복사</button>
    </div>
  `;
  el.hidden = false;
  $$('[data-copy]', el).forEach((b) => b.addEventListener('click', () => copyText(b.dataset.copy, '복사했어요!')));
  $('#btnCopyGuide').addEventListener('click', () => {
    const txt = `[오주 메시지 타로] 주문번호 ${order.id}\n상품: ${order.productLabel}\n입금금액: ${payment.amountText}\n입금계좌: ${bank.name} ${bank.account} (예금주 ${bank.holder})\n입금자명: ${order.name}${(state.config?.brand?.depositorTag) || '(타로입금)'}\n문의: ${payment.contact}`;
    copyText(txt, '입금 안내를 복사했어요!');
  });
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function handleOrder() {
  if (state.submitting) return;
  showFormMessage('');
  const form = collectForm();
  if (!state.preview) { showFormMessage('먼저 무료 맛보기로 카드를 뽑아 주세요.'); return; }
  if (!form.name) { showFormMessage('이름을 적어 주세요.'); return; }
  if (!form.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) { showFormMessage('이메일 주소를 정확히 적어 주세요. (편지 PDF를 받을 곳)'); return; }

  const btn = $('#btnOrder');
  state.submitting = true;
  btn.disabled = true;
  const original = btn.innerHTML;
  btn.innerHTML = '주문 접수 중…';
  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        product: state.product,
        cardsCompact: state.preview.cardsCompact,
        previewMessage: state.preview.message
      })
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '주문 접수에 실패했어요.');
    buildOrderResult(data);
    try { localStorage.setItem('oju_tarot_last_order', JSON.stringify({ id: data.order.id, name: form.name })); } catch {}
  } catch (e) {
    showFormMessage(e.message || '주문 접수 중 문제가 생겼어요. 1811-1992로 연락 주세요.');
  } finally {
    state.submitting = false;
    btn.disabled = false;
    btn.innerHTML = original;
  }
}

async function handleStatusCheck() {
  const orderId = $('#sOrderId').value.trim();
  const name = $('#sName').value.trim();
  const out = $('#statusResult');
  out.hidden = false;
  out.classList.remove('err');
  if (!orderId || !name) {
    out.classList.add('err');
    out.textContent = '주문번호와 이름을 모두 적어 주세요.';
    return;
  }
  out.textContent = '조회 중…';
  try {
    const res = await fetch('/api/order-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, name })
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '조회에 실패했어요.');
    const o = data.order;
    out.innerHTML = `<b>${escapeHtml(o.id)}</b> · ${escapeHtml(o.name)}님 · ${escapeHtml(o.productLabel)} (${Number(o.amount).toLocaleString('ko-KR')}원)<br />
      현재 상태: <b style="color:var(--gold)">${escapeHtml(o.status)}</b> <span style="color:var(--muted);font-size:13px;">(접수 ${escapeHtml(o.createdAtLabel || '')})</span>`;
  } catch (e) {
    out.classList.add('err');
    out.textContent = e.message || '조회 중 문제가 생겼어요.';
  }
}

function bindCustomerEvents() {
  $('#btnPreview')?.addEventListener('click', handlePreview);
  $('#btnOrder')?.addEventListener('click', handleOrder);
  $('#btnStatus')?.addEventListener('click', handleStatusCheck);
  $('#barCopyAccount')?.addEventListener('click', () => copyText(state.config?.brand?.bank?.account || FALLBACK_ACCOUNT, '계좌번호를 복사했어요!'));
  // 고민 입력 후 카테고리 질문 자동 세팅은 분류 선택 시 이미 동작.
  // 주문번호가 저장돼 있으면 조회 칸에 미리 채워 둡니다.
  try {
    const last = JSON.parse(localStorage.getItem('oju_tarot_last_order') || 'null');
    if (last?.id) {
      const a = $('#sOrderId'); const b = $('#sName');
      if (a) a.value = last.id;
      if (b) b.value = last.name || '';
    }
  } catch {}
}

// ---------------------------------------------------------------------------
// 화면 전환 (#admin) 및 방문 집계
// ---------------------------------------------------------------------------
function handleRoute() {
  const isAdmin = location.hash === '#admin' || location.hash.startsWith('#admin/');
  const customer = $('#customerApp');
  const admin = $('#adminApp');
  if (!customer || !admin) return;
  customer.hidden = isAdmin;
  admin.hidden = !isAdmin;
  if (isAdmin) {
    window.dispatchEvent(new CustomEvent('oju:show-admin'));
    window.scrollTo(0, 0);
  }
}

async function trackVisit() {
  try {
    await fetch('/api/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      keepalive: true
    });
  } catch {}
}

async function initCustomer() {
  bindCustomerEvents();
  try {
    await loadConfig();
  } catch (e) {
    console.warn('config error', e);
  }
  trackVisit();
}

window.addEventListener('hashchange', handleRoute);
document.addEventListener('DOMContentLoaded', () => {
  handleRoute();
  initCustomer();
});
