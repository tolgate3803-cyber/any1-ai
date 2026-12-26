import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Landmark,
  Copy,
  Check,
  CheckCircle2,
  Clock,
  Search,
  AlertCircle,
  ShieldCheck,
  Receipt,
  RefreshCw,
  ArrowRight
} from 'lucide-react';
import { copyTextToClipboard } from '../utils/shareClient';

interface PlanInfo {
  id: 'fasttrack12' | 'vip_allpass';
  name: string;
  price: number;
}

interface PublicPaymentConfig {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  remittanceUrl: string;
  cardPaymentUrl: string;
  contactInfo: string;
  paymentNotice: string;
  tossClientKey: string;
  tossEnabled: boolean;
}

interface OrderReceipt {
  id: string;
  planId: string;
  planName: string;
  amount: number;
  appName: string;
  packageName?: string;
  depositorName: string;
  paymentMethod: 'bank_transfer' | 'remittance_link' | 'toss_pg' | 'card_link' | 'card_request';
  status: 'pending' | 'paid' | 'completed' | 'cancelled';
  createdAt: string;
  updatedAt: string;
  adminNote?: string;
}

interface PaymentCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPlanId?: 'fasttrack12' | 'vip_allpass';
  initialMode?: 'checkout' | 'lookup';
  onSuccessToast?: (msg: string) => void;
}

export default function PaymentCheckoutModal({
  isOpen,
  onClose,
  initialPlanId = 'fasttrack12',
  initialMode = 'checkout',
  onSuccessToast
}: PaymentCheckoutModalProps) {
  const [mode, setMode] = useState<'checkout' | 'lookup'>(initialMode);
  const [selectedPlanId, setSelectedPlanId] = useState<'fasttrack12' | 'vip_allpass'>(initialPlanId);
  const [plans, setPlans] = useState<PlanInfo[]>([
    { id: 'fasttrack12', name: '패스트트랙 12 (12명 전담 실기기 배정)', price: 29000 },
    { id: 'vip_allpass', name: 'VIP 올패스 보증형 (20명 여유 배정 + 반려 시 100% 보증)', price: 49000 }
  ]);
  const [config, setConfig] = useState<PublicPaymentConfig>({
    bankName: '국민은행',
    accountNumber: '666202-01-980099',
    accountHolder: '김상술',
    remittanceUrl: '',
    cardPaymentUrl: '',
    contactInfo: '010-2459-9811 / tolgate3803@gmail.com',
    paymentNotice: '입금 확인 후 10분~1시간 내로 전담 테스터 배정 안내를 이메일 및 연락처로 발송해 드립니다.',
    tossClientKey: '',
    tossEnabled: false
  });
  const [loadingConfig, setLoadingConfig] = useState(false);

  // Form states
  const [appName, setAppName] = useState('');
  const [packageName, setPackageName] = useState('');
  const [depositorName, setDepositorName] = useState('');
  const [contact, setContact] = useState('');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [createdOrder, setCreatedOrder] = useState<OrderReceipt | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [copyToast, setCopyToast] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  // Lookup states
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResults, setLookupResults] = useState<OrderReceipt[] | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setSelectedPlanId(initialPlanId);
      setFormError('');
      setCreatedOrder(null);
      setCopyToast(null);
      fetchPaymentConfig();
    }
  }, [isOpen, initialPlanId, initialMode]);

  const fetchPaymentConfig = async () => {
    setLoadingConfig(true);
    try {
      const res = await fetch('/api/payments/public-config');
      const data = await res.json();
      if (res.ok && data.success) {
        if (Array.isArray(data.plans) && data.plans.length > 0) {
          setPlans(data.plans);
        }
        if (data.config) {
          setConfig(data.config);
        }
      }
    } catch (err) {
      console.error('Failed to load payment config:', err);
    } finally {
      setLoadingConfig(false);
    }
  };

  const handleCopy = async (value: string, fieldKey: string, toastMessage?: string) => {
    if (!value) return;
    const ok = await copyTextToClipboard(value);
    setCopiedField(ok ? fieldKey : null);
    setCopyToast(
      ok
        ? { tone: 'ok', text: toastMessage || '복사 완료!' }
        : { tone: 'warn', text: '복사가 막혔어요. 계좌번호를 길게 눌러 직접 복사해 주세요.' }
    );
    window.setTimeout(() => setCopiedField(null), 3200);
    window.setTimeout(() => setCopyToast(null), ok ? 5000 : 5200);
  };

  const currentPlan = plans.find((p) => p.id === selectedPlanId) || plans[0];
  const hasBankAccount = Boolean(config.bankName && config.accountNumber);
  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!appName.trim() || !depositorName.trim() || !contact.trim() || !email.trim()) {
      setFormError('필수 입력 항목(앱 이름, 입금자명, 연락처, 이메일)을 모두 작성해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: selectedPlanId,
          appName: appName.trim(),
          packageName: packageName.trim(),
          depositorName: depositorName.trim(),
          contact: contact.trim(),
          email: email.trim(),
          paymentMethod: 'bank_transfer'
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setFormError(data.error || '주문 접수 중 오류가 발생했습니다.');
        return;
      }

      const order: OrderReceipt = data.order;

      // Save last order ID in localStorage for easy lookup later
      try {
        localStorage.setItem('any1_last_order_id', order.id);
      } catch {
        // ignore storage errors
      }

      setCreatedOrder(order);
      onSuccessToast?.(`✅ 주문(${order.id})이 접수되었습니다! 입금 안내를 확인해 주세요.`);
    } catch (err: any) {
      setFormError('서버와 통신하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setSubmitting(false);
    }
  };

  const executeLookup = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) {
      setLookupError('주문번호(ORD-...) 또는 신청 이메일을 입력해 주세요.');
      return;
    }

    setLookupLoading(true);
    setLookupError('');
    try {
      const isEmail = q.includes('@');
      const param = isEmail ? `email=${encodeURIComponent(q)}` : `orderId=${encodeURIComponent(q)}`;
      const res = await fetch(`/api/orders/lookup?${param}`);
      const data = await res.json();
      if (res.ok && data.success) {
        setLookupResults(data.orders || []);
      } else {
        setLookupError(data.error || '주문 조회에 실패했습니다.');
      }
    } catch {
      setLookupError('서버와 통신 중 오류가 발생했습니다.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeLookup(lookupQuery);
  };

  const renderStatusBadge = (status: OrderReceipt['status']) => {
    switch (status) {
      case 'paid':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-500/15 text-neon border border-neon/40">
            <CheckCircle2 size={12} /> 입금 확인 완료 · 배정 진행중
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/40">
            <ShieldCheck size={12} /> 테스터 배정 완료
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-500/15 text-red-400 border border-red-500/40">
            취소됨
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/40">
            <Clock size={12} /> 입금 확인 대기중
          </span>
        );
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/85 backdrop-blur-md"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-[#0B1426] border border-border-dark rounded-2xl shadow-2xl z-10 p-5 sm:p-7 my-auto text-text-light"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-border-dark">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-neon/15 border border-neon/40 flex items-center justify-center text-neon shrink-0">
                  <Landmark size={20} />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white">
                    패스트트랙 서비스 결제 · 신청 센터
                  </h3>
                  <p className="text-[11px] text-text-light/55">
                    주문 접수 및 실제 입금 확인 후 전담 테스터 배정 상태를 실시간으로 확인할 수 있습니다. (무통장 계좌입금만 받습니다)
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-text-light/50 hover:text-white transition-colors cursor-pointer"
                aria-label="닫기"
              >
                <X size={18} />
              </button>
            </div>

            {/* Mode Switch Tabs */}
            <div className="flex gap-2 mt-4 mb-5 border-b border-white/5 pb-3">
              <button
                type="button"
                onClick={() => setMode('checkout')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  mode === 'checkout'
                    ? 'bg-neon text-bg-dark shadow-sm'
                    : 'bg-[#070D19] text-text-light/65 hover:text-white'
                }`}
              >
                <Receipt size={14} />
                <span>결제 및 신청하기</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('lookup');
                  const savedOrderId = localStorage.getItem('any1_last_order_id');
                  if (savedOrderId && !lookupQuery) {
                    setLookupQuery(savedOrderId);
                    executeLookup(savedOrderId);
                  }
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  mode === 'lookup'
                    ? 'bg-neon text-bg-dark shadow-sm'
                    : 'bg-[#070D19] text-text-light/65 hover:text-white'
                }`}
              >
                <Search size={14} />
                <span>내 결제·신청 조회</span>
              </button>
            </div>

            {mode === 'checkout' ? (
              createdOrder ? (
                /* ================= ORDER RECEIPT VIEW ================= */
                <div className="space-y-5">
                  <div className="p-5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                        <CheckCircle2 size={16} /> 신청 및 주문이 정상 접수되었습니다
                      </span>
                      {renderStatusBadge(createdOrder.status)}
                    </div>
                    <div className="flex items-center justify-between bg-[#070D19] px-3.5 py-2.5 rounded-xl border border-border-dark mt-2">
                      <div>
                        <span className="text-[10px] text-text-light/50 block">주문번호 (조회 시 필요)</span>
                        <span className="font-mono text-sm font-black text-white">{createdOrder.id}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(createdOrder.id, 'orderId', '🧾 주문번호가 복사되었습니다.')}
                        className="px-2.5 py-1.5 bg-white/10 hover:bg-neon hover:text-bg-dark rounded text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        {copiedField === 'orderId' ? <Check size={12} /> : <Copy size={12} />}
                        <span>{copiedField === 'orderId' ? '복사됨' : '번호 복사'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Order Summary */}
                  <div className="p-4 rounded-xl bg-white/[0.02] border border-border-dark space-y-2.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-text-light/50">선택 상품</span>
                      <span className="font-bold text-white">{createdOrder.planName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-light/50">대상 앱</span>
                      <span className="font-bold text-white">
                        {createdOrder.appName}
                        {createdOrder.packageName ? ` (${createdOrder.packageName})` : ''}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-text-light/50">입금자명</span>
                      <span className="font-bold text-white">{createdOrder.depositorName}</span>
                    </div>
                    <div className="flex justify-between items-center pt-2 border-t border-white/10">
                      <span className="text-text-light/60 font-bold">결제(입금) 금액</span>
                      <span className="text-lg font-black text-neon font-mono">
                        {createdOrder.amount.toLocaleString()}원
                      </span>
                    </div>
                  </div>

                  {/* 계좌입금 안내 — 무통장 계좌입금만 받습니다 */}
                    <div className="p-5 rounded-xl bg-[#070D19] border border-neon/40 space-y-3">
                      <h4 className="text-xs font-bold text-neon flex items-center gap-1.5">
                        <Landmark size={14} /> 입금 계좌 안내
                      </h4>
                      {hasBankAccount ? (
                        <div className="space-y-2.5 bg-[#091121] p-3.5 rounded-xl border border-border-dark text-xs">
                          <div className="rounded-xl border border-neon/40 bg-[#070D19] p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-text-light/55">{config.bankName} · 예금주</span>
                              <span className="font-bold text-white">{config.accountHolder || '예금주 확인'}</span>
                            </div>
                            <span className="block font-mono font-black text-neon text-base sm:text-lg tracking-tight break-all select-all">
                              {config.accountNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy(
                                  config.accountNumber,
                                  'oneTouchAcct',
                                  '📋 계좌번호 복사 완료! 은행 앱에 붙여넣기 하세요.'
                                )
                              }
                              className="w-full min-h-[54px] px-4 rounded-xl bg-neon hover:bg-[#f2d488] active:scale-[0.99] text-bg-dark text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer shadow-[0_8px_20px_rgba(230,194,109,0.22)]"
                            >
                              {copiedField === 'oneTouchAcct' ? <Check size={18} /> : <Copy size={18} />}
                              <span>
                                {copiedField === 'oneTouchAcct'
                                  ? '복사 완료! 은행 앱에 붙여넣기'
                                  : '📋 계좌번호 원터치 복사'}
                              </span>
                            </button>
                          </div>
                          <div className="flex justify-between items-center gap-2">
                            <span className="text-text-light/50">입금 금액</span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-white tabular-nums">
                                {createdOrder.amount.toLocaleString()}원
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(
                                    String(createdOrder.amount),
                                    'amt',
                                    '💰 입금 금액이 복사되었습니다.'
                                  )
                                }
                                className="px-2 py-1 bg-white/10 hover:bg-neon hover:text-bg-dark rounded text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                {copiedField === 'amt' ? <Check size={11} /> : <Copy size={11} />}
                                <span>{copiedField === 'amt' ? '복사됨' : '금액 복사'}</span>
                              </button>
                            </div>
                          </div>
                          <div className="flex justify-between items-center gap-2">
                            <span className="text-text-light/50">입금자명</span>
                            <span className="font-bold text-white break-all">{createdOrder.depositorName}</span>
                          </div>
                          <div className="space-y-1.5 pt-2 border-t border-white/10">
                            <span className="block font-black text-white text-[11px]">입금 확인 안내</span>
                            <ol className="space-y-1 text-text-light/75 leading-relaxed list-decimal pl-4 text-[11px]">
                              <li>위 버튼으로 계좌번호를 복사해 은행 앱에서 이체합니다.</li>
                              <li>
                                입금자명은 <strong className="text-white">{createdOrder.depositorName}</strong>으로 똑같이 입력합니다.
                              </li>
                              <li>
                                문자 1통(010-2459-9811)으로 주문번호(
                                <strong className="text-white font-mono">{createdOrder.id}</strong>)와 함께 '입금 완료'를
                                알려 주세요. 입금 확인 후 &lsquo;내 결제·신청 조회&rsquo;(주문번호 조회)에서 상태를 확인할 수 있습니다.
                              </li>
                            </ol>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs text-amber-200 leading-relaxed">
                          운영자가 아직 입금 계좌 정보를 등록하지 않았습니다. 주문번호(<strong>{createdOrder.id}</strong>)를 아래 문의처로 전달해 주시면 즉시 입금 계좌를 안내해 드립니다.
                        </div>
                      )}
                      {config.paymentNotice && (
                        <p className="text-[11px] text-text-light/70 leading-relaxed">{config.paymentNotice}</p>
                      )}
                      <p className="text-[11px] text-text-light/50">
                        입금 및 배정 문의: <strong className="text-white">{config.contactInfo || 'tolgate3803@gmail.com'}</strong>
                      </p>
                    </div>

                  <p className="text-[11px] text-text-light/45 leading-relaxed">
                    신청 시{' '}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-neon/85 hover:text-neon underline underline-offset-2"
                    >
                      이용약관 및 환불 규정
                    </a>
                    에 동의한 것으로 보며, 미사용 상품은 결제일로부터 7일 이내 전액 환불, 사용 개시 후에는 환불이
                    제한됩니다. 문의: {config.contactInfo || 'tolgate3803@gmail.com'}
                  </p>

                  <div className="flex flex-wrap gap-2.5 justify-end pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setLookupQuery(createdOrder.id);
                        setMode('lookup');
                        executeLookup(createdOrder.id);
                      }}
                      className="px-4 py-2.5 bg-white/5 hover:bg-white/10 border border-border-dark rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <Search size={14} />
                      <span>입금 확인 · 신청 상태 조회하기</span>
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-5 py-2.5 bg-neon hover:bg-[#f2d488] text-bg-dark rounded-xl text-xs font-extrabold cursor-pointer"
                    >
                      확인 완료
                    </button>
                  </div>
                </div>
              ) : (
                /* ================= CHECKOUT FORM VIEW ================= */
                <form onSubmit={handleSubmitOrder} className="space-y-5">
                  {/* Plan Selector */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-text-light/80 block">1. 요금제 선택</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {plans.map((plan) => {
                        const active = selectedPlanId === plan.id;
                        return (
                          <button
                            key={plan.id}
                            type="button"
                            onClick={() => setSelectedPlanId(plan.id)}
                            className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                              active
                                ? 'bg-neon/10 border-neon'
                                : 'bg-[#070D19] border-border-dark hover:border-white/25'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <span className={`text-xs font-black ${active ? 'text-neon' : 'text-white'}`}>
                                {plan.id === 'fasttrack12' ? '패스트트랙 12' : 'VIP 올패스 보증형'}
                              </span>
                              <span className="font-mono text-sm font-black text-white">
                                {plan.price.toLocaleString()}원
                              </span>
                            </div>
                            <p className="text-[11px] text-text-light/60 leading-snug">{plan.name}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Customer & App Details */}
                  <div className="space-y-3">
                    <label className="text-xs font-bold text-text-light/80 block">2. 앱 및 신청자 정보</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-text-light/60 mb-1 font-semibold">앱 이름 *</label>
                        <input
                          type="text"
                          required
                          value={appName}
                          onChange={(e) => setAppName(e.target.value)}
                          placeholder="예: Any1 AI"
                          className="w-full bg-bg-dark border border-border-dark p-2.5 rounded-lg text-white outline-none focus:border-neon"
                        />
                      </div>
                      <div>
                        <label className="block text-text-light/60 mb-1 font-semibold">패키지명 (선택)</label>
                        <input
                          type="text"
                          value={packageName}
                          onChange={(e) => setPackageName(e.target.value)}
                          placeholder="예: com.any1.ai"
                          className="w-full bg-bg-dark border border-border-dark p-2.5 rounded-lg text-white outline-none focus:border-neon font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-text-light/60 mb-1 font-semibold">입금자명 (신청자 성함) *</label>
                        <input
                          type="text"
                          required
                          value={depositorName}
                          onChange={(e) => setDepositorName(e.target.value)}
                          placeholder="실제 입금하실 분 성함"
                          className="w-full bg-bg-dark border border-border-dark p-2.5 rounded-lg text-white outline-none focus:border-neon"
                        />
                      </div>
                      <div>
                        <label className="block text-text-light/60 mb-1 font-semibold">연락처 (휴대폰 또는 카톡 ID) *</label>
                        <input
                          type="text"
                          required
                          value={contact}
                          onChange={(e) => setContact(e.target.value)}
                          placeholder="예: 010-1234-5678"
                          className="w-full bg-bg-dark border border-border-dark p-2.5 rounded-lg text-white outline-none focus:border-neon"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-text-light/60 mb-1 font-semibold">배정 안내받을 이메일 *</label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="예: developer@gmail.com"
                          className="w-full bg-bg-dark border border-border-dark p-2.5 rounded-lg text-white outline-none focus:border-neon"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 입금 계좌 — 무통장 계좌입금만 받습니다 */}
                  <div className="space-y-2.5">
                    <label className="text-xs font-bold text-text-light/80 block">3. 입금 계좌 (무통장 계좌입금만 받습니다)</label>
                    <div className="w-full text-left p-3.5 rounded-xl border border-neon bg-neon/10 flex items-start gap-2.5">
                      <Landmark size={16} className="text-neon shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-bold text-white">무통장 입금 / 계좌이체 (수수료 0원)</div>
                        <p className="text-[11px] text-text-light/60 mt-0.5">
                          {loadingConfig
                            ? '입금 계좌 정보 확인 중...'
                            : hasBankAccount
                              ? `${config.bankName} ${config.accountNumber} (${config.accountHolder || '예금주 확인'}) · 입금 후 문자 1통(010-2459-9811) → 입금 확인 후 주문번호로 조회`
                              : `계좌 준비 중 (접수 후 문의처 ${config.contactInfo} 로 계좌 안내)`}
                        </p>
                      </div>
                    </div>
                  </div>

                  {formError && (
                    <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-300 text-xs rounded-lg flex items-start gap-2">
                      <AlertCircle size={15} className="shrink-0 mt-0.5" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <p className="text-[11px] text-text-light/45 leading-relaxed">
                    신청 시{' '}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-neon/85 hover:text-neon underline underline-offset-2"
                    >
                      이용약관 및 환불 규정
                    </a>
                    에 동의한 것으로 보며, 미사용 상품은 결제일로부터 7일 이내 전액 환불, 사용 개시 후에는 환불이
                    제한됩니다.{' '}
                    <a
                      href="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-neon/85 hover:text-neon underline underline-offset-2"
                    >
                      개인정보처리방침
                    </a>
                  </p>

                  {/* Footer CTA */}
                  <div className="pt-2 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] text-text-light/50 block">최종 결제 금액</span>
                      <span className="text-lg font-black text-neon font-mono">
                        {currentPlan.price.toLocaleString()}원
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2.5 bg-white/5 hover:bg-white/10 text-text-light text-xs font-bold rounded-lg cursor-pointer"
                      >
                        취소
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-5 py-2.5 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        {submitting ? (
                          <>
                            <RefreshCw size={14} className="animate-spin" />
                            <span>처리 중...</span>
                          </>
                        ) : (
                          <>
                            <span>{`${currentPlan.price.toLocaleString()}원 입금 신청하고 계좌 확인`}</span>
                            <ArrowRight size={14} />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </form>
              )
            ) : (
              /* ================= ORDER LOOKUP VIEW ================= */
              <div className="space-y-4">
                <form onSubmit={handleLookupSubmit} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-light/40" />
                    <input
                      type="text"
                      value={lookupQuery}
                      onChange={(e) => setLookupQuery(e.target.value)}
                      placeholder="주문번호 (예: ORD-20261115-XXXXXX) 또는 이메일 입력"
                      className="w-full bg-[#070D19] border border-border-dark pl-9 pr-3 py-2.5 rounded-xl text-xs text-white outline-none focus:border-neon"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="px-4 py-2.5 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl transition-colors cursor-pointer shrink-0 flex items-center gap-1.5"
                  >
                    {lookupLoading ? <RefreshCw size={13} className="animate-spin" /> : <Search size={13} />}
                    <span>조회</span>
                  </button>
                </form>

                {lookupError && (
                  <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-300 text-xs rounded-xl flex items-center gap-2">
                    <AlertCircle size={14} />
                    <span>{lookupError}</span>
                  </div>
                )}

                {lookupResults === null ? (
                  <div className="p-8 text-center border border-dashed border-border-dark rounded-xl text-xs text-text-light/50">
                    신청 시 발급된 <strong>주문번호</strong> 또는 입력하신 <strong>이메일 주소</strong>로 입금 확인 및 테스터 배정 상태를 조회할 수 있습니다.
                  </div>
                ) : lookupResults.length === 0 ? (
                  <div className="p-8 text-center border border-border-dark rounded-xl text-xs text-text-light/50">
                    일치하는 신청 내역이 없습니다. 주문번호 또는 이메일을 다시 확인해 주세요.
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[45vh] overflow-y-auto pr-1">
                    {lookupResults.map((order) => (
                      <div
                        key={order.id}
                        className="p-4 rounded-xl bg-[#070D19] border border-border-dark space-y-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="font-mono font-bold text-white">{order.id}</span>
                          {renderStatusBadge(order.status)}
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px] text-text-light/70">
                          <div>
                            상품: <strong className="text-white">{order.planName}</strong>
                          </div>
                          <div className="text-right font-mono font-bold text-neon">
                            {order.amount.toLocaleString()}원
                          </div>
                          <div>
                            대상 앱: <strong className="text-white">{order.appName}</strong>
                          </div>
                          <div className="text-right">입금자: {order.depositorName}</div>
                        </div>
                        {order.adminNote && (
                          <div className="p-2.5 rounded-xl bg-neon/10 border border-neon/25 text-[11px] text-neon">
                            운영자 메모: {order.adminNote}
                          </div>
                        )}
                        <div className="text-[10px] text-text-light/40">
                          접수일시: {new Date(order.createdAt).toLocaleString('ko-KR')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </motion.div>

          {/* 원터치 복사 완료 토스트 */}
          <AnimatePresence>
            {copyToast && (
              <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex justify-center px-4">
                <motion.div
                  initial={{ opacity: 0, y: 16, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 16, scale: 0.98 }}
                  role="status"
                  aria-live="polite"
                  className={`w-full max-w-sm rounded-xl border px-4 py-3 text-center text-xs font-black shadow-2xl ${
                    copyToast.tone === 'ok'
                      ? 'bg-[#132B1D] border-emerald-400/60 text-emerald-100'
                      : 'bg-[#2B1A12] border-amber-400/60 text-amber-100'
                  }`}
                >
                  {copyToast.text}
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </div>
      )}
    </AnimatePresence>
  );
}
