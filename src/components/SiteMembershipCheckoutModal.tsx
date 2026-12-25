import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  CreditCard,
  Landmark,
  ExternalLink,
  Copy,
  Check,
  CheckCircle2,
  Clock,
  Search,
  AlertCircle,
  ShieldCheck,
  Receipt,
  RefreshCw,
  ArrowRight,
  Crown,
  Lock,
  Eye,
  EyeOff,
  Phone,
  UserCheck,
  Shield,
  LogOut
} from 'lucide-react';
import {
  fetchMembershipStatus,
  getMembershipHeaders,
  getStoredAdminToken,
  getStoredMembershipOrderId,
  notifyMembershipChanged,
  setStoredAdminToken,
  setStoredMembershipOrderId
} from '../utils/membershipClient';
import { copyTextToClipboard } from '../utils/shareClient';

interface SitePlanInfo {
  id: string;
  name: string;
  badge?: string;
  description?: string;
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

interface SiteMembershipCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'checkout' | 'lookup' | 'admin';
  upgradeReason?: 'exhausted' | 'voluntary' | null;
  upgradeFeatureTitle?: string;
  /** 열자마자 선택해 둘 요금제 id (예: any1_2027_trial) */
  initialPlanId?: string;
}

const DEFAULT_SITE_PLANS: SitePlanInfo[] = [
  {
    id: 'any1_2027_trial',
    name: '2027 신년운세 체험권',
    badge: '🔥 연말·새해 한정 2,000원',
    description: '2027 정미년 신년운세 정밀 풀이 1회 체험 + 전 기능 1일 이용 (정가 5,000원 → 체험가 2,000원)',
    price: 2000
  },
  {
    id: 'saju_single_pdf',
    name: 'AI 사주 자동 리포트 PDF 발급권 (1일)',
    badge: '단건 체험',
    description: '6부 장문 프리미엄 사주 리포트 발급·PDF 저장 + 전 기능 1일 이용',
    price: 5000
  },
  {
    id: 'any1_1month',
    name: 'ANY1 AI 1개월 무제한 이용권',
    badge: '인기',
    description: '정밀 사주·궁합·작명·관상·풍수지리 + AI 성우·문서요약 30일 이용 (웹 제작 도우미 제외)',
    price: 10000
  },
  {
    id: 'web_dev_pack',
    name: '프로그램·웹 제작 도우미 전용 패스 (30일)',
    badge: '웹·개발 전용',
    description: '무료 체험 없는 고성능 풀스택 코드 생성·웹 제작 도우미 + 사이트 전 기능 30일 무제한',
    price: 50000
  },
  {
    id: 'any1_6month',
    name: 'ANY1 AI 6개월 프리미엄 패스',
    badge: '18% 할인',
    description: '전 기능 180일 무제한 이용 + 우선 응답 및 맞춤 안내 지원 (웹 제작 도우미 제외)',
    price: 50000
  },
  {
    id: 'any1_1year',
    name: 'ANY1 AI 1년 VIP 연간 이용권',
    badge: '최대 혜택',
    description: '365일 프로그램·웹 제작 도우미 포함 사이트 전 기능 무제한 + VIP 우선 처리',
    price: 90000
  }
];

const loadTossPaymentsScript = (): Promise<void> => {
  return new Promise((resolve, reject) => {
    if (window.TossPayments) {
      resolve();
      return;
    }
    const existing = document.querySelector('script[src="https://js.tosspayments.com/v1/payment"]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('토스페이먼츠 SDK 로드 실패')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://js.tosspayments.com/v1/payment';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('토스페이먼츠 결제창을 불러오지 못했습니다.'));
    document.head.appendChild(script);
  });
};

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

export default function SiteMembershipCheckoutModal({
  isOpen,
  onClose,
  initialMode = 'checkout',
  upgradeReason = null,
  upgradeFeatureTitle,
  initialPlanId
}: SiteMembershipCheckoutModalProps) {
  const [mode, setMode] = useState<'checkout' | 'lookup' | 'admin'>(initialMode);
  const [plans, setPlans] = useState<SitePlanInfo[]>(DEFAULT_SITE_PLANS);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('any1_2027_trial');
  const [config, setConfig] = useState<PublicPaymentConfig>({
    bankName: '국민은행',
    accountNumber: '666202-01-980099',
    accountHolder: '김상술',
    remittanceUrl: '',
    cardPaymentUrl: '',
    contactInfo: '010-2459-9811 / tolgate3803@gmail.com',
    paymentNotice: '입금·결제 확인 후 이용권 승인 및 안내 메일/연락을 빠르게 보내드립니다.',
    tossClientKey: '',
    tossEnabled: false
  });
  const [loadingConfig, setLoadingConfig] = useState(false);

  // Checkout form fields
  const [depositorName, setDepositorName] = useState('');
  const [contact, setContact] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<
    'bank_transfer' | 'remittance_link' | 'toss_pg' | 'card_link' | 'card_request'
  >('bank_transfer');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [createdOrder, setCreatedOrder] = useState<OrderReceipt | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [copyToast, setCopyToast] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  // Admin quick recipient info editor states (password-verified on server)
  const [isEditingRecipient, setIsEditingRecipient] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [editBankName, setEditBankName] = useState('국민은행');
  const [editAccountNumber, setEditAccountNumber] = useState('666202-01-980099');
  const [editAccountHolder, setEditAccountHolder] = useState('김상술');
  const [editContactInfo, setEditContactInfo] = useState('');
  const [editRemittanceUrl, setEditRemittanceUrl] = useState('');
  const [editCardPaymentUrl, setEditCardPaymentUrl] = useState('');
  const [editTossClientKey, setEditTossClientKey] = useState('');
  const [editTossSecretKey, setEditTossSecretKey] = useState('');
  const [savingRecipient, setSavingRecipient] = useState(false);
  const [recipientNotice, setRecipientNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Order lookup & pass activation states
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResults, setLookupResults] = useState<OrderReceipt[] | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [activationMessage, setActivationMessage] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);
  const [activeOrderId, setActiveOrderId] = useState<string>(() => getStoredMembershipOrderId());

  // Admin free pass states
  const [isAdminActive, setIsAdminActive] = useState<boolean>(() => Boolean(getStoredAdminToken()));
  const [adminNeedsSetup, setAdminNeedsSetup] = useState(false);
  const [adminFreePassInput, setAdminFreePassInput] = useState('');
  const [showAdminFreePass, setShowAdminFreePass] = useState(false);
  const [adminAuthLoading, setAdminAuthLoading] = useState(false);
  const [adminAuthMessage, setAdminAuthMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      if (upgradeFeatureTitle?.includes('웹 제작')) {
        setSelectedPlanId('web_dev_pack');
      } else if (initialPlanId && plans.some((p) => p.id === initialPlanId)) {
        // 2026-12-26: 무료 운세 결과 아래 배너처럼 지정한 요금제(any1_2027_trial 2,000원 등)를 바로 선택
        setSelectedPlanId(initialPlanId);
      } else {
        // 2026-12-25: 첫 결제 문턱을 낮춘 '2027 신년운세 체험권(2,000원)'을 기본 선택
        setSelectedPlanId('any1_2027_trial');
      }
      setFormError('');
      setCreatedOrder(null);
      setIsEditingRecipient(false);
      setRecipientNotice(null);
      setCopyToast(null);
      setActivationMessage(null);
      setActiveOrderId(getStoredMembershipOrderId());
      setAdminPasswordInput('');
      setEditTossSecretKey('');
      setAdminFreePassInput('');
      setAdminAuthMessage(null);
      setIsAdminActive(Boolean(getStoredAdminToken()));
      void fetchPaymentConfig();
      fetch('/api/admin/auth-status')
        .then((r) => r.json())
        .then((d) => setAdminNeedsSetup(Boolean(d?.needsSetup)))
        .catch(() => {});
      void fetchMembershipStatus().then((st) => {
        if (st) {
          setIsAdminActive(Boolean(st.isAdmin));
        }
      });
    }
  }, [isOpen, initialMode, upgradeFeatureTitle, initialPlanId]);

  // 서버가 내려준 요금 목록에 선택한 요금제가 없으면(구버전 캐시 등) 첫 요금제로 안전하게 되돌립니다.
  useEffect(() => {
    if (plans.length > 0 && !plans.some((p) => p.id === selectedPlanId)) {
      setSelectedPlanId(plans[0].id);
    }
  }, [plans, selectedPlanId]);

  const fetchPaymentConfig = async () => {
    setLoadingConfig(true);
    try {
      const res = await fetch('/api/payments/public-config');
      const data = await res.json();
      if (res.ok && data.success) {
        if (Array.isArray(data.sitePlans) && data.sitePlans.length > 0) {
          setPlans(data.sitePlans);
        }
        if (data.config) {
          setConfig(data.config);
          setEditBankName(data.config.bankName || '국민은행');
          setEditAccountNumber(data.config.accountNumber || '666202-01-980099');
          setEditAccountHolder(data.config.accountHolder || '김상술');
          setEditContactInfo(data.config.contactInfo || '010-2459-9811 / tolgate3803@gmail.com');
          setEditRemittanceUrl(data.config.remittanceUrl || '');
          setEditCardPaymentUrl(data.config.cardPaymentUrl || '');
          setEditTossClientKey(data.config.tossClientKey || '');
          if (data.config.tossEnabled) {
            setPaymentMethod('toss_pg');
          } else if (isSafeHttpUrl(data.config.cardPaymentUrl || '')) {
            setPaymentMethod((prev) => (prev === 'toss_pg' ? 'card_link' : prev));
          } else {
            setPaymentMethod((prev) => (prev === 'toss_pg' || prev === 'card_link' ? 'bank_transfer' : prev));
          }
        }
      }
    } catch {
      // keep defaults
    } finally {
      setLoadingConfig(false);
    }
  };

  const handleSaveRecipientInfo = async () => {
    setRecipientNotice(null);
    const adminToken = getStoredAdminToken();
    if (!adminToken && !adminPasswordInput.trim()) {
      setRecipientNotice({ type: 'error', text: '관리자 비밀번호를 입력해 주세요.' });
      return;
    }
    if (!editBankName.trim() || !editAccountNumber.trim() || !editAccountHolder.trim()) {
      setRecipientNotice({
        type: 'error',
        text: '입금받을 은행명, 계좌번호, 예금주명을 모두 입력해 주세요.'
      });
      return;
    }
    if (editRemittanceUrl.trim() && !isSafeHttpUrl(editRemittanceUrl)) {
      setRecipientNotice({
        type: 'error',
        text: '간편 송금 링크는 https:// 또는 http:// 로 시작해야 합니다.'
      });
      return;
    }
    if (editCardPaymentUrl.trim() && !isSafeHttpUrl(editCardPaymentUrl)) {
      setRecipientNotice({
        type: 'error',
        text: '카드결제 링크는 https:// 또는 http:// 로 시작해야 합니다.'
      });
      return;
    }

    setSavingRecipient(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
      }
      const res = await fetch('/api/admin/payment-config', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          password: adminPasswordInput,
          config: {
            bankName: editBankName.trim(),
            accountNumber: editAccountNumber.trim(),
            accountHolder: editAccountHolder.trim(),
            contactInfo: editContactInfo.trim() || '010-2459-9811 / tolgate3803@gmail.com',
            remittanceUrl: editRemittanceUrl.trim(),
            cardPaymentUrl: editCardPaymentUrl.trim(),
            tossClientKey: editTossClientKey.trim(),
            ...(editTossSecretKey.trim() ? { tossSecretKey: editTossSecretKey.trim() } : {})
          }
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setRecipientNotice({
          type: 'error',
          text: data.error || '저장에 실패했습니다. 관리자 비밀번호를 확인해 주세요.'
        });
        return;
      }

      setAdminPasswordInput('');
      setEditTossSecretKey('');
      setIsEditingRecipient(false);
      await fetchPaymentConfig();
      setRecipientNotice({
        type: 'success',
        text: '입금 계좌 및 카드결제 설정이 저장되어 결제창에 즉시 반영되었습니다.'
      });
    } catch {
      setRecipientNotice({ type: 'error', text: '서버 통신 중 오류가 발생했습니다.' });
    } finally {
      setSavingRecipient(false);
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
  const safeRemittanceUrl = isSafeHttpUrl(config.remittanceUrl) ? config.remittanceUrl.trim() : '';
  const safeCardPaymentUrl = isSafeHttpUrl(config.cardPaymentUrl) ? config.cardPaymentUrl.trim() : '';
  const preferredCardMethod: 'toss_pg' | 'card_link' | 'card_request' = config.tossEnabled
    ? 'toss_pg'
    : safeCardPaymentUrl
      ? 'card_link'
      : 'card_request';
  const isCardSelected =
    paymentMethod === 'toss_pg' || paymentMethod === 'card_link' || paymentMethod === 'card_request';

  const handleLaunchTossForOrder = async (order: OrderReceipt) => {
    if (!config.tossEnabled || !config.tossClientKey) return;
    setFormError('');
    try {
      await loadTossPaymentsScript();
      if (window.TossPayments) {
        const tossPayments = window.TossPayments(config.tossClientKey);
        await tossPayments.requestPayment('카드', {
          amount: order.amount,
          orderId: order.id,
          orderName: order.planName,
          customerName: order.depositorName,
          customerEmail: email.trim() || undefined,
          successUrl: `${window.location.origin}/?tossStatus=success`,
          failUrl: `${window.location.origin}/?tossStatus=fail`
        });
      }
    } catch (pgErr: any) {
      setFormError(
        pgErr?.message ||
          '카드 결제창 호출이 취소되었거나 차단되었습니다. 아래 버튼으로 다시 시도하거나 계좌입금을 이용해 주세요.'
      );
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!depositorName.trim() || !contact.trim() || !email.trim()) {
      setFormError('입금자(결제자) 성함, 연락처, 이메일을 모두 입력해 주세요.');
      return;
    }

    if (paymentMethod === 'remittance_link' && !safeRemittanceUrl) {
      setFormError('간편 송금 링크가 아직 등록되지 않았습니다. 무통장 계좌입금을 선택해 주세요.');
      return;
    }

    const effectiveMethod = isCardSelected ? preferredCardMethod : paymentMethod;

    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: selectedPlanId,
          appName: 'ANY1 AI 유료 이용권',
          depositorName: depositorName.trim(),
          contact: contact.trim(),
          email: email.trim(),
          note: note.trim(),
          paymentMethod: effectiveMethod
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setFormError(data.error || '결제 신청 처리 중 오류가 발생했습니다.');
        return;
      }

      const order: OrderReceipt = data.order;
      try {
        localStorage.setItem('any1_last_order_id', order.id);
      } catch {
        // ignore storage errors
      }

      if (effectiveMethod === 'toss_pg' && config.tossEnabled && config.tossClientKey) {
        try {
          await loadTossPaymentsScript();
          if (window.TossPayments) {
            const tossPayments = window.TossPayments(config.tossClientKey);
            await tossPayments.requestPayment('카드', {
              amount: order.amount,
              orderId: order.id,
              orderName: order.planName,
              customerName: order.depositorName,
              customerEmail: email.trim(),
              successUrl: `${window.location.origin}/?tossStatus=success`,
              failUrl: `${window.location.origin}/?tossStatus=fail`
            });
            return;
          }
        } catch (pgErr: any) {
          setFormError(
            pgErr?.message ||
              '카드 결제창 호출이 취소되었거나 차단되었습니다. 아래 생성된 주문번호로 다시 결제를 시도하거나 계좌입금을 진행해 주세요.'
          );
          setCreatedOrder(order);
          return;
        }
      }

      setCreatedOrder(order);
    } catch {
      setFormError('서버와 통신하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setSubmitting(false);
    }
  };

  const executeLookup = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) {
      setLookupError('주문번호(ORD-...) 또는 결제 시 입력한 이메일을 입력해 주세요.');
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
        setLookupError(data.error || '결제 조회에 실패했습니다.');
      }
    } catch {
      setLookupError('서버와 통신 중 오류가 발생했습니다.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleActivateMembership = async (orderIdOrEmail: string, isEmail = false) => {
    setActivatingId(orderIdOrEmail);
    setActivationMessage(null);
    try {
      const res = await fetch('/api/membership/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isEmail ? { email: orderIdOrEmail } : { orderId: orderIdOrEmail })
      });
      const data = await res.json();
      if (res.ok && data.success && data.membership?.active) {
        setStoredMembershipOrderId(data.membership.orderId);
        setActiveOrderId(data.membership.orderId);
        notifyMembershipChanged();
        const expText = data.membership.expiresAt
          ? new Date(data.membership.expiresAt).toLocaleDateString('ko-KR')
          : '';
        setActivationMessage({
          type: 'success',
          text: `${data.membership.planName}이(가) 이 브라우저에 적용되었습니다!${expText ? ` (이용 만료일: ${expText})` : ''}`
        });
      } else if (data.pending) {
        setActivationMessage({
          type: 'info',
          text: data.error || '아직 입금 확인 대기 중입니다. 관리자가 입금을 확인하면 바로 활성화됩니다.'
        });
      } else {
        setActivationMessage({
          type: 'error',
          text: data.error || '유료 이용권을 활성화할 수 없습니다.'
        });
      }
    } catch {
      setActivationMessage({ type: 'error', text: '서버 통신 중 오류가 발생했습니다.' });
    } finally {
      setActivatingId(null);
    }
  };

  const renderStatusBadge = (status: OrderReceipt['status']) => {
    switch (status) {
      case 'paid':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-500/15 text-neon border border-neon/40">
            <CheckCircle2 size={12} /> 결제 확인 완료 · 유료 이용 가능
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/40">
            <ShieldCheck size={12} /> 이용권 승인 완료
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

  const handleActivateAdminFree = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = adminFreePassInput.trim();
    if (!trimmed) {
      setAdminAuthMessage({
        type: 'error',
        text: adminNeedsSetup
          ? '초기 관리자 비밀번호(6자 이상)를 입력해 주세요.'
          : '관리자 비밀번호를 입력해 주세요.'
      });
      return;
    }
    if (adminNeedsSetup && trimmed.length < 6) {
      setAdminAuthMessage({
        type: 'error',
        text: '보안을 위해 최소 6자 이상의 비밀번호를 등록해 주세요.'
      });
      return;
    }

    setAdminAuthLoading(true);
    setAdminAuthMessage(null);
    try {
      const endpoint = adminNeedsSetup ? '/api/admin/setup-password' : '/api/admin/verify';
      const body = adminNeedsSetup ? { newPassword: trimmed } : { password: trimmed };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const raw = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error(`서버 응답 오류 (${res.status})`);
      }
      if (res.ok && data.success && data.token) {
        setStoredAdminToken(data.token);
        setIsAdminActive(true);
        setAdminNeedsSetup(false);
        setAdminFreePassInput('');
        setAdminAuthMessage({
          type: 'success',
          text: '관리자 인증이 완료되었습니다! 이제 결제 없이 모든 AI 기능을 무제한 무료로 이용할 수 있습니다.'
        });
      } else {
        if (data.needsSetup) setAdminNeedsSetup(true);
        if (res.status === 409) setAdminNeedsSetup(false);
        setAdminAuthMessage({
          type: 'error',
          text: data.error || '관리자 비밀번호가 일치하지 않습니다.'
        });
      }
    } catch (err: any) {
      setAdminAuthMessage({
        type: 'error',
        text: err?.message || '서버 통신 중 오류가 발생했습니다.'
      });
    } finally {
      setAdminAuthLoading(false);
    }
  };

  const handleDeactivateAdminFree = async () => {
    setAdminAuthLoading(true);
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: getMembershipHeaders()
      }).catch(() => {});
    } finally {
      setStoredAdminToken(null);
      setIsAdminActive(false);
      setAdminAuthLoading(false);
      setAdminAuthMessage({
        type: 'success',
        text: '관리자 프리 모드가 해제되어 일반 방문자 모드로 전환되었습니다.'
      });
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
                  <Crown size={20} />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white">
                    ANY1 AI 유료 이용권 결제 센터
                  </h3>
                  <p className="text-[11px] text-text-light/60 mt-0.5">
                    무통장 계좌입금으로 원하는 이용권을 신청할 수 있습니다. 1. 요금 선택 2. 아래 계좌로 입금 3. 입금자명을 적어 신청하면 확인 후 이용권이 열립니다.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-text-light/50 hover:text-white transition-colors cursor-pointer"
                aria-label="닫기"
              >
                <X size={18} />
              </button>
            </div>

            {/* 가치 비교 + 안심 문구 (2026-12-16 유료 전환 개편)
                - 기존 가격·이용권 구조는 그대로 두고, 결제창 맨 위에서 왜 이 가격인지·입금 후 언제 열리는지만 안내합니다. */}
            {mode === 'checkout' && (
              <div className="mt-4 rounded-xl border border-neon/40 bg-gradient-to-r from-neon/[0.14] via-[#0B1426] to-transparent p-3.5 space-y-2.5">
                {/* 2026-12-25: 2027 신년운세 체험권(2,000원) 첫 결제 유도 배지 */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-neon text-bg-dark px-2.5 py-1 text-[10px] sm:text-[11px] font-black">
                    🔥 연말·새해 한정 2,000원
                  </span>
                  <span className="text-xs sm:text-sm font-black text-white">2027 신년운세 체험권</span>
                  <span className="text-[11px] text-text-light/50 line-through">정가 5,000원</span>
                </div>
                <p className="text-[11px] sm:text-xs font-bold text-white leading-relaxed">
                  철학원 한 번 가면{' '}
                  <span className="text-text-light/60 line-through decoration-text-light/40">5만~10만 원</span>{' '}
                  <span className="text-neon mx-1">→</span>
                  <strong className="text-neon">2,000원</strong>으로 2027년 신년운세 먼저 확인하기
                </p>
                {/* 모바일 한눈 배치: 계좌 복사 버튼 + 문자 1통 안내 */}
                {hasBankAccount && (
                  <div className="rounded-xl border border-neon/40 bg-[#070D19] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] text-text-light/60">
                        {config.bankName} · {config.accountHolder || '김상술'}
                      </span>
                      <span className="font-mono font-black text-neon text-sm sm:text-base break-all select-all">
                        {config.accountNumber}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          config.accountNumber,
                          'topAcct',
                          '📋 계좌번호 복사 완료! 은행 앱에 붙여넣기 하세요.'
                        )
                      }
                      className="w-full min-h-[48px] px-3 rounded-xl bg-neon hover:bg-[#f2d488] active:scale-[0.99] text-bg-dark text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedField === 'topAcct' ? <Check size={16} /> : <Copy size={16} />}
                      <span>{copiedField === 'topAcct' ? '복사 완료! 은행 앱에 붙여넣기' : '📋 계좌번호 원터치 복사'}</span>
                    </button>
                    <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-center text-[11px] sm:text-xs font-black text-emerald-200 leading-relaxed">
                      입금 후 문자 1통이면 바로 오픈{' '}
                      <span className="text-white whitespace-nowrap">(010-2459-9811)</span>
                    </p>
                  </div>
                )}
                <p className="flex items-start gap-1.5 text-[11px] text-emerald-300/90 font-semibold leading-relaxed">
                  <ShieldCheck size={13} className="mt-0.5 shrink-0" />
                  <span>
                    계좌 복사 후 입금자명을 <strong className="text-emerald-200">'성함(사주입금)'</strong>처럼 적어
                    입금하시면 확인 즉시 열립니다 · 문의 010-2459-9811
                  </span>
                </p>
              </div>
            )}

            {/* Exhausted Trial / Paid-Only Conversion Banner */}
            {upgradeReason === 'exhausted' && (
              <div className="mt-4 p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/45 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                <div className="space-y-0.5">
                  <div className="font-black text-amber-300">
                    {upgradeFeatureTitle?.includes('웹 제작')
                      ? '프로그램·웹 제작 도우미는 50,000원 이상 전용 이용권 결제 후 이용할 수 있습니다'
                      : `전체 서비스 통합 무료 체험 2회를 모두 사용하셨습니다${upgradeFeatureTitle ? ` (${upgradeFeatureTitle})` : ''}`}
                  </div>
                  <p className="text-[11px] text-amber-100/85">
                    {upgradeFeatureTitle?.includes('웹 제작')
                      ? '무료 체험 없이 웹·개발 전용 패스(50,000원) 또는 1년 VIP 연간 이용권(90,000원) 결제 후 즉시 이용 가능합니다.'
                      : '아래에서 계좌입금으로 유료 전환하거나, 이미 입금하셨다면 주문번호로 바로 활성화하세요.'}
                  </p>
                </div>
                {mode !== 'lookup' && (
                  <button
                    type="button"
                    onClick={() => setMode('lookup')}
                    className="px-3 py-1.5 bg-[#070D19] hover:bg-[#091121] border border-amber-300/40 text-amber-200 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    기존 결제 인증 →
                  </button>
                )}
              </div>
            )}

            {/* Tabs */}
            <div className="flex flex-wrap gap-2 mt-4 mb-5 border-b border-white/5 pb-3">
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
                <span>계좌입금 신청하기</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('lookup');
                  try {
                    const savedOrderId = localStorage.getItem('any1_last_order_id');
                    if (savedOrderId && !lookupQuery) {
                      setLookupQuery(savedOrderId);
                      void executeLookup(savedOrderId);
                    }
                  } catch {
                    // ignore
                  }
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  mode === 'lookup'
                    ? 'bg-neon text-bg-dark shadow-sm'
                    : 'bg-[#070D19] text-text-light/65 hover:text-white'
                }`}
              >
                <Search size={14} />
                <span>내 결제 · 이용권 확인</span>
              </button>
              {(isAdminActive || mode === 'admin') && (
                <button
                  type="button"
                  onClick={() => setMode('admin')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    mode === 'admin'
                      ? 'bg-emerald-400 text-bg-dark shadow-sm'
                      : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/25'
                  }`}
                >
                  <Shield size={14} />
                  <span>관리자 프리 적용 중</span>
                </button>
              )}
            </div>

            {mode === 'checkout' ? (
              createdOrder ? (
                /* ================= ORDER RECEIPT VIEW ================= */
                <div className="space-y-5">
                  <div className="p-5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                        <CheckCircle2 size={16} /> 유료 이용권 결제 신청이 접수되었습니다
                      </span>
                      {renderStatusBadge(createdOrder.status)}
                    </div>
                    <div className="flex items-center justify-between bg-[#070D19] px-3.5 py-2.5 rounded-xl border border-border-dark mt-2">
                      <div>
                        <span className="text-[10px] text-text-light/50 block">주문번호 (결제 확인 시 필요)</span>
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

                  {/* Summary */}
                  <div className="p-4 rounded-xl bg-white/[0.02] border border-border-dark space-y-2.5 text-xs">
                    <div className="flex justify-between gap-4">
                      <span className="text-text-light/50 shrink-0">선택 이용권</span>
                      <span className="font-bold text-white text-right">{createdOrder.planName}</span>
                    </div>
                    <div className="flex justify-between items-center gap-4">
                      <span className="text-text-light/50 shrink-0">입금자명 (통장 표시)</span>
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-white break-all text-right">
                          {createdOrder.depositorName}
                          <span className="text-amber-300">(사주입금)</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              `${createdOrder.depositorName}(사주입금)`,
                              'depositorName',
                              '💳 입금자명이 복사되었습니다. 통장 표시에 그대로 적어 주세요.'
                            )
                          }
                          className="px-2 py-1 bg-white/10 hover:bg-neon hover:text-bg-dark rounded text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                        >
                          {copiedField === 'depositorName' ? <Check size={11} /> : <Copy size={11} />}
                          <span>{copiedField === 'depositorName' ? '복사됨' : '이름 복사'}</span>
                        </button>
                      </span>
                    </div>
                    <div className="flex justify-between items-center pt-2 border-t border-white/10">
                      <span className="text-text-light/60 font-bold">결제(입금) 금액</span>
                      <span className="text-lg font-black text-neon font-mono tabular-nums">
                        {createdOrder.amount.toLocaleString()}원
                      </span>
                    </div>
                  </div>

                  {/* Payment Instructions */}
                  {createdOrder.paymentMethod === 'card_link' && safeCardPaymentUrl ? (
                    <div className="p-5 rounded-xl bg-[#070D19] border border-neon/40 space-y-3">
                      <h4 className="text-xs font-bold text-neon flex items-center gap-1.5">
                        <CreditCard size={14} /> 신용·체크카드 결제 진행하기
                      </h4>
                      <p className="text-xs text-text-light/80 leading-relaxed">
                        아래 버튼을 눌러 카드 결제 페이지에서 <strong>{createdOrder.amount.toLocaleString()}원</strong>을 결제해 주세요. 결제자 성함은{' '}
                        <strong className="text-white">{createdOrder.depositorName}</strong>으로 입력하시면 빠르게 확인·승인됩니다.
                      </p>
                      <a
                        href={safeCardPaymentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-3 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl flex items-center justify-center gap-2 transition-colors"
                      >
                        <CreditCard size={14} />
                        <span>신용·체크카드 결제창 열기 ({createdOrder.amount.toLocaleString()}원)</span>
                        <ExternalLink size={14} />
                      </a>
                    </div>
                  ) : createdOrder.paymentMethod === 'card_request' ? (
                    <div className="p-5 rounded-xl bg-[#070D19] border border-neon/40 space-y-3">
                      <h4 className="text-xs font-bold text-neon flex items-center gap-1.5">
                        <CreditCard size={14} /> 신용·체크카드 결제 링크 발송 요청 접수됨
                      </h4>
                      <p className="text-xs text-text-light/80 leading-relaxed">
                        남겨주신 연락처·이메일로 <strong>{createdOrder.amount.toLocaleString()}원</strong> 카드결제 링크를 빠르게 보내드립니다.
                        바로 이용권을 열고 싶으시면 아래 <strong>{config.bankName}</strong> 계좌로 입금 후 연락 주셔도 즉시 활성화됩니다.
                      </p>
                      {hasBankAccount && (
                        <div className="space-y-2 bg-[#091121] p-3.5 rounded-xl border border-border-dark text-xs">
                          <div className="flex justify-between items-center">
                            <span className="text-text-light/50">은행 / 예금주</span>
                            <span className="font-bold text-white">
                              {config.bankName} {config.accountHolder ? `· ${config.accountHolder}` : ''}
                            </span>
                          </div>
                          <div className="space-y-1.5">
                            <div className="flex justify-between items-center gap-2">
                              <span className="text-text-light/50">계좌번호</span>
                              <span className="font-mono font-black text-sm text-neon break-all select-all">
                                {config.accountNumber}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy(
                                  config.accountNumber,
                                  'acctCardFallback',
                                  '📋 계좌번호 복사 완료! 은행 앱에 붙여넣기 하세요.'
                                )
                              }
                              className="w-full min-h-[48px] px-3 rounded-xl bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              {copiedField === 'acctCardFallback' ? <Check size={15} /> : <Copy size={15} />}
                              <span>{copiedField === 'acctCardFallback' ? '복사 완료!' : '📋 계좌번호 원터치 복사'}</span>
                            </button>
                          </div>
                          <p className="rounded-lg border border-amber-400/50 bg-amber-400/10 px-3 py-2 text-center text-[11px] font-bold text-amber-200 leading-relaxed">
                            입금자명은 <span className="text-white">{createdOrder.depositorName}(사주입금)</span>으로 적어 주세요
                          </p>
                        </div>
                      )}
                      <p className="text-[11px] text-text-light/55">
                        카드결제 링크 요청 및 문의: <strong className="text-white">{config.contactInfo || '010-2459-9811 / tolgate3803@gmail.com'}</strong>
                      </p>
                    </div>
                  ) : createdOrder.paymentMethod === 'toss_pg' && config.tossEnabled ? (
                    <div className="p-5 rounded-xl bg-[#070D19] border border-neon/40 space-y-3">
                      <h4 className="text-xs font-bold text-neon flex items-center gap-1.5">
                        <CreditCard size={14} /> 토스페이먼츠 카드결제 계속하기
                      </h4>
                      <p className="text-xs text-text-light/80 leading-relaxed">
                        카드 결제창이 닫혔다면 아래 버튼을 눌러 <strong>{createdOrder.amount.toLocaleString()}원</strong> 카드결제를 다시 진행할 수 있습니다.
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleLaunchTossForOrder(createdOrder)}
                        className="w-full py-3 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <CreditCard size={14} />
                        <span>카드결제창 다시 열기 ({createdOrder.amount.toLocaleString()}원)</span>
                      </button>
                    </div>
                  ) : createdOrder.paymentMethod === 'remittance_link' && safeRemittanceUrl ? (
                    <div className="p-5 rounded-xl bg-[#070D19] border border-neon/40 space-y-3">
                      <h4 className="text-xs font-bold text-neon flex items-center gap-1.5">
                        <ExternalLink size={14} /> 간편 송금 링크로 즉시 입금하기
                      </h4>
                      <p className="text-xs text-text-light/80 leading-relaxed">
                        아래 버튼을 눌러 송금 화면에서 <strong>{createdOrder.amount.toLocaleString()}원</strong>을 입금해 주세요. 입금자명은{' '}
                        <strong className="text-white">{createdOrder.depositorName}(사주입금)</strong>으로 맞춰주시면 빠르게 확인됩니다.
                      </p>
                      <a
                        href={safeRemittanceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-3 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl flex items-center justify-center gap-2 transition-colors"
                      >
                        <span>간편 송금 페이지 열기 ({createdOrder.amount.toLocaleString()}원)</span>
                        <ExternalLink size={14} />
                      </a>
                    </div>
                  ) : (
                    <div className="p-5 rounded-xl bg-[#070D19] border border-neon/40 space-y-3">
                      <h4 className="text-xs font-bold text-neon flex items-center gap-1.5">
                        <Landmark size={14} /> 계좌입금 안내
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
                            <p className="text-[11px] sm:text-xs text-emerald-300 font-black leading-relaxed text-center pt-0.5">
                              입금 후 문자 1통이면 바로 오픈 (010-2459-9811)
                            </p>
                            <p className="text-[10.5px] text-text-light/60 font-semibold leading-relaxed text-center">
                              복사 → 은행 앱에 붙여넣기 → 입금. 확인 즉시 열립니다
                            </p>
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
                            <span className="text-text-light/50">입금자명 (통장 표시)</span>
                            <span className="font-bold text-white break-all text-right">
                              {createdOrder.depositorName}
                              <span className="text-amber-300">(사주입금)</span>
                            </span>
                          </div>
                          <div className="space-y-1.5 pt-2 border-t border-white/10">
                            <span className="block font-black text-white text-[11px]">입금 확인 안내</span>
                            <ol className="space-y-1 text-text-light/75 leading-relaxed list-decimal pl-4 text-[11px]">
                              <li>위 버튼으로 계좌번호를 복사해 은행 앱에서 이체합니다.</li>
                              <li>
                                입금자명은 <strong className="text-white">{createdOrder.depositorName}(사주입금)</strong>으로 입력합니다.
                                (성함 옆에 <strong className="text-amber-200">(사주입금)</strong>을 붙여 주세요 · 예: 김영란(사주입금))
                              </li>
                              <li>
                                아래 연락처로 주문번호(
                                <strong className="text-white font-mono">{createdOrder.id}</strong>)와 함께 '입금 완료'를
                                알려 주세요. 확인되는 대로 이용권을 열어 드립니다.
                              </li>
                            </ol>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs text-amber-200 leading-relaxed">
                          관리자가 입금 계좌를 최종 등록 중입니다. 주문번호(<strong>{createdOrder.id}</strong>)를 아래 문의처로 보내주시면 즉시 계좌를 안내해 드립니다.
                        </div>
                      )}
                      {config.paymentNotice && (
                        <p className="text-[11px] text-text-light/70 leading-relaxed">{config.paymentNotice}</p>
                      )}
                      <p className="text-[11px] text-text-light/55">
                        입금 확인 및 이용 문의: <strong className="text-white">{config.contactInfo || 'tolgate3803@gmail.com'}</strong>
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2.5 justify-end pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setLookupQuery(createdOrder.id);
                        setMode('lookup');
                        void executeLookup(createdOrder.id);
                      }}
                      className="px-4 py-2.5 bg-white/5 hover:bg-white/10 border border-border-dark rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <Search size={14} />
                      <span>결제 상태 확인하기</span>
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-5 py-2.5 bg-neon hover:bg-[#f2d488] text-bg-dark rounded-xl text-xs font-extrabold cursor-pointer transition-colors"
                    >
                      확인 완료
                    </button>
                  </div>
                </div>
              ) : (
                /* ================= CHECKOUT FORM VIEW ================= */
                <form onSubmit={handleSubmitOrder} className="space-y-5">
                  {/* Step 1: Plan Selector */}
                  <div className="space-y-2.5">
                    <label className="text-xs font-bold text-text-light/85 block">1. 유료 이용권 선택</label>
                    <div className="grid grid-cols-1 gap-2.5">
                      {plans.map((plan) => {
                        const active = selectedPlanId === plan.id;
                        const isTrialPlan = plan.id === 'any1_2027_trial';
                        return (
                          <button
                            key={plan.id}
                            type="button"
                            onClick={() => setSelectedPlanId(plan.id)}
                            className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                              active
                                ? 'bg-neon/10 border-neon ring-1 ring-neon/40'
                                : isTrialPlan
                                  ? 'bg-gradient-to-r from-[#2A2109] to-[#070D19] border-neon/55 hover:border-neon'
                                  : 'bg-[#070D19] border-border-dark hover:border-white/25'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className={`text-xs sm:text-sm font-black truncate ${active ? 'text-neon' : 'text-white'}`}>
                                  {plan.name}
                                </span>
                                {plan.badge && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-neon/15 text-neon border border-neon/30 shrink-0">
                                    {plan.badge}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-sm sm:text-base font-black text-white tabular-nums shrink-0">
                                {plan.price.toLocaleString()}원
                              </span>
                            </div>
                            {plan.description && (
                              <p className="text-[11px] text-text-light/60 mt-1 leading-snug">{plan.description}</p>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 2: Applicant Info */}
                  <div className="space-y-3">
                    <label className="text-xs font-bold text-text-light/85 block">2. 결제자 / 입금자 정보</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-text-light/65 mb-1 font-semibold">성함 (입금자명) *</label>
                        <input
                          type="text"
                          required
                          value={depositorName}
                          onChange={(e) => setDepositorName(e.target.value)}
                          placeholder="실제 입금/결제하실 성함"
                          className="w-full bg-bg-dark border border-border-dark p-2.5 rounded-lg text-white outline-none focus:border-neon"
                        />
                      </div>
                      <div>
                        <label className="block text-text-light/65 mb-1 font-semibold">연락처 (휴대폰 또는 카톡 ID) *</label>
                        <input
                          type="text"
                          required
                          value={contact}
                          onChange={(e) => setContact(e.target.value)}
                          placeholder="예: 010-1234-5678"
                          className="w-full bg-bg-dark border border-border-dark p-2.5 rounded-lg text-white outline-none focus:border-neon"
                        />
                      </div>
                      <div>
                        <label className="block text-text-light/65 mb-1 font-semibold">영수증·안내받을 이메일 *</label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="예: user@gmail.com"
                          className="w-full bg-bg-dark border border-border-dark p-2.5 rounded-lg text-white outline-none focus:border-neon"
                        />
                      </div>
                      <div>
                        <label className="block text-text-light/65 mb-1 font-semibold">요청사항 / 메모 (선택)</label>
                        <input
                          type="text"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="예: 주로 이용할 기능이나 문의 내용"
                          className="w-full bg-bg-dark border border-border-dark p-2.5 rounded-lg text-white outline-none focus:border-neon"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Step 3: Payment Method */}
                  <div className="space-y-2.5">
                    <label className="text-xs font-bold text-text-light/85 block">3. 결제 방식 선택</label>
                    <div className="space-y-2">
                      {/* 카드결제는 운영자 결정으로 제공하지 않습니다 (입금 형식 유지) */}
                      {false && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod(preferredCardMethod)}
                        className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-start justify-between gap-3 cursor-pointer ${
                          isCardSelected
                            ? 'bg-neon/10 border-neon'
                            : 'bg-[#070D19] border-border-dark hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <CreditCard size={16} className="text-sky-400 shrink-0 mt-0.5" />
                          <div>
                            <div className="text-xs font-bold text-white flex items-center gap-2 flex-wrap">
                              <span>신용·체크카드 결제 (국내외 카드 · 간편결제)</span>
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                                  config.tossEnabled
                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                                    : safeCardPaymentUrl
                                      ? 'bg-sky-500/15 text-sky-300 border border-sky-500/35'
                                      : 'bg-neon/15 text-neon border border-neon/30'
                                }`}
                              >
                                {config.tossEnabled
                                  ? 'PG 즉시 승인'
                                  : safeCardPaymentUrl
                                    ? '카드링크 연동됨'
                                    : '결제링크 신청 가능'}
                              </span>
                            </div>
                            <p className="text-[11px] text-text-light/65 mt-0.5 leading-relaxed">
                              {config.tossEnabled
                                ? '국내외 신용·체크카드 및 삼성페이·토스·카카오페이로 즉시 결제하고 바로 이용권이 활성화됩니다.'
                                : safeCardPaymentUrl
                                  ? '전용 카드결제 페이지로 연결되어 신용·체크카드로 안전하게 결제하실 수 있습니다.'
                                  : '신청을 남기시면 입력하신 휴대폰·이메일로 카드결제 링크를 즉시 보내드립니다. (관리자 연동 시 바로 카드창 오픈)'}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                            isCardSelected ? 'border-neon bg-neon' : 'border-white/30'
                          }`}
                        >
                          {isCardSelected && <span className="w-1.5 h-1.5 rounded-full bg-bg-dark" />}
                        </span>
                      </button>
                      )}

                      {/* Bank Transfer */}
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('bank_transfer')}
                        className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-start justify-between gap-3 cursor-pointer ${
                          paymentMethod === 'bank_transfer'
                            ? 'bg-neon/10 border-neon'
                            : 'bg-white/[0.02] border-border-dark hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <Landmark size={16} className="text-neon shrink-0 mt-0.5" />
                          <div>
                            <div className="text-xs font-bold text-white">무통장 계좌입금 (수수료 0원)</div>
                            <p className="text-[11px] text-text-light/60 mt-0.5">
                              {loadingConfig
                                ? '입금 계좌 정보 확인 중...'
                                : hasBankAccount
                                  ? `${config.bankName} ${config.accountNumber} (${config.accountHolder || '예금주 확인'}) · 입금자명: 이름(사주입금)`
                                  : `신청 접수 후 안내 계좌 또는 문의처(${config.contactInfo})를 통해 바로 입금`}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                            paymentMethod === 'bank_transfer' ? 'border-neon bg-neon' : 'border-white/30'
                          }`}
                        >
                          {paymentMethod === 'bank_transfer' && <span className="w-1.5 h-1.5 rounded-full bg-bg-dark" />}
                        </span>
                      </button>

                      {/* Remittance Link (if configured) */}
                      {safeRemittanceUrl && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('remittance_link')}
                          className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-start justify-between gap-3 cursor-pointer ${
                            paymentMethod === 'remittance_link'
                              ? 'bg-neon/10 border-neon'
                              : 'bg-white/[0.02] border-border-dark hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <ExternalLink size={16} className="text-sky-300 shrink-0 mt-0.5" />
                            <div>
                              <div className="text-xs font-bold text-white">토스·카카오페이 간편 송금 링크</div>
                              <p className="text-[11px] text-text-light/60 mt-0.5">
                                신청 후 송금 링크 버튼을 눌러 스마트폰에서 바로 송금합니다.
                              </p>
                            </div>
                          </div>
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                              paymentMethod === 'remittance_link' ? 'border-neon bg-neon' : 'border-white/30'
                            }`}
                          >
                            {paymentMethod === 'remittance_link' && (
                              <span className="w-1.5 h-1.5 rounded-full bg-bg-dark" />
                            )}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Prominent Recipient (Seller) & Deposit Account Info Box */}
                    <div className="mt-3 p-4 rounded-xl bg-[#070D19] border border-neon/35 space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-black text-neon flex items-center gap-1.5">
                          <UserCheck size={14} />
                          <span>입금받을 사람 (판매자) · 계좌 정보</span>
                        </span>
                        {isAdminActive && (
                          <button
                            type="button"
                            onClick={() => {
                              setRecipientNotice(null);
                              setIsEditingRecipient((prev) => !prev);
                            }}
                            className="text-[11px] font-bold px-2.5 py-1 rounded-md border border-white/15 bg-white/5 hover:border-neon/50 hover:text-neon text-text-light/80 transition-colors flex items-center gap-1 cursor-pointer"
                          >
                            <Lock size={11} />
                            <span>{isEditingRecipient ? '입력창 닫기' : hasBankAccount ? '관리자 정보 수정' : '내 입금계좌 등록하기'}</span>
                          </button>
                        )}
                      </div>

                      {recipientNotice && (
                        <div
                          className={`p-2.5 rounded-lg text-[11px] flex items-center gap-2 border ${
                            recipientNotice.type === 'success'
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                              : 'bg-red-500/15 border-red-500/40 text-red-200'
                          }`}
                        >
                          {recipientNotice.type === 'success' ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                          <span>{recipientNotice.text}</span>
                        </div>
                      )}

                      {hasBankAccount ? (
                        <div className="space-y-2.5">
                          <div className="rounded-xl border border-neon/35 bg-[#091121] p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-text-light/55">입금 은행 · 예금주 (받는 분)</span>
                              <span className="font-bold text-white">
                                {config.bankName}
                                {config.accountHolder ? ` · ${config.accountHolder}` : ''}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-text-light/50 block mb-1">입금 계좌번호</span>
                              <span className="block font-mono font-black text-neon text-base sm:text-lg tracking-tight break-all select-all">
                                {config.accountNumber}
                              </span>
                            </div>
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
                            <p className="text-[10px] text-text-light/55 text-center leading-relaxed">
                              버튼 한 번이면 계좌번호가 복사됩니다. 복사한 뒤 은행 앱에서 이체하세요.
                            </p>
                            <div className="rounded-xl border border-amber-400/55 bg-amber-400/10 px-3 py-2.5 text-center leading-relaxed">
                              <span className="block text-[11.5px] font-black text-amber-200">
                                입금자명(통장 표시)은 이름 옆에 <span className="text-white">(사주입금)</span>을 꼭 붙여 주세요
                              </span>
                              <span className="block mt-0.5 text-[11px] font-bold text-amber-100/85">
                                예: {depositorName.trim() ? `${depositorName.trim()}(사주입금)` : '김영란(사주입금)'}
                              </span>
                            </div>
                          </div>

                          <div className="rounded-xl border border-border-dark bg-[#070D19] p-3.5 space-y-2 text-[11px]">
                            <span className="block font-black text-white">입금 확인 안내</span>
                            <ol className="space-y-1 text-text-light/75 leading-relaxed list-decimal pl-4">
                              <li>위 버튼으로 계좌번호를 복사한 뒤 은행 앱에서 이체합니다.</li>
                              <li>
                                입금하실 때 입금자명(통장 표시)은 신청한 성함 옆에{' '}
                                <strong className="text-amber-200">(사주입금)</strong>을 함께 적어 주세요. (예:{' '}
                                <strong className="text-white">
                                  {depositorName.trim() || '김영란'}(사주입금)
                                </strong>
                                )
                              </li>
                              <li>
                                아래 연락처로 <strong className="text-white">입금 완료</strong>를 알려 주시면 더 빨리
                                확인됩니다.
                              </li>
                            </ol>
                            <div className="flex items-center justify-between gap-2 flex-wrap pt-1.5 border-t border-white/10">
                              <span className="text-text-light/60 flex items-center gap-1.5">
                                <Phone size={12} className="text-neon shrink-0" /> 입금 확인 · 문의
                              </span>
                              <strong className="text-white break-all">
                                {config.contactInfo || '010-2459-9811 / tolgate3803@gmail.com'}
                              </strong>
                            </div>
                            <p className="text-[10px] text-text-light/50 leading-relaxed">
                              입금 확인 후 이용권이 활성화됩니다. 아래 신청자 정보를 채우고 [신청]을 누르면 주문번호가
                              발급됩니다.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-[11px] text-amber-200 space-y-2">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-bold">아직 입금받을 은행 · 계좌번호 · 예금주가 등록되지 않았습니다.</span>
                            <span className="text-white/90">
                              연락처: {config.contactInfo || '010-2459-9811 / tolgate3803@gmail.com'}
                            </span>
                          </div>
                          {isAdminActive && !isEditingRecipient && (
                            <p className="text-amber-100/80 leading-relaxed">
                              관리자 계정이 확인되었습니다. 오른쪽 위 <strong>[내 입금계좌 등록하기]</strong> 버튼을 눌러 본인 계좌번호·예금주·카드결제 키를 바로 등록하실 수 있습니다.
                            </p>
                          )}
                        </div>
                      )}

                      {/* Inline Password-Protected Admin Recipient Setup */}
                      {isEditingRecipient && (
                        <div className="p-3.5 rounded-xl bg-[#091121] border border-neon/40 space-y-3 text-xs">
                          <div className="text-[11px] font-black text-neon flex items-center gap-1.5">
                            <Lock size={12} />
                            <span>관리자 전용 — 입금받을 내 정보 &amp; 카드결제 설정</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {!getStoredAdminToken() && (
                              <div className="sm:col-span-2">
                                <label className="block text-[11px] text-text-light/70 mb-1 font-semibold">
                                  관리자 비밀번호 *
                                </label>
                                <div className="relative">
                                  <input
                                    type={showAdminPassword ? 'text' : 'password'}
                                    value={adminPasswordInput}
                                    onChange={(e) => setAdminPasswordInput(e.target.value)}
                                    placeholder="관리자 비밀번호 입력"
                                    className="w-full bg-bg-dark border border-border-dark px-3 py-2 pr-9 rounded-lg text-white outline-none focus:border-neon font-mono"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowAdminPassword((p) => !p)}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-light/50 hover:text-neon cursor-pointer"
                                    aria-label="비밀번호 표시 전환"
                                  >
                                    {showAdminPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                                  </button>
                                </div>
                              </div>
                            )}
                            <div>
                              <label className="block text-[11px] text-text-light/70 mb-1 font-semibold">
                                입금 은행명 *
                              </label>
                              <input
                                type="text"
                                value={editBankName}
                                onChange={(e) => setEditBankName(e.target.value)}
                                placeholder="예: 국민은행, 카카오뱅크, 토스뱅크"
                                className="w-full bg-bg-dark border border-border-dark px-3 py-2 rounded-lg text-white outline-none focus:border-neon"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-text-light/70 mb-1 font-semibold">
                                예금주명 (입금받을 분) *
                              </label>
                              <input
                                type="text"
                                value={editAccountHolder}
                                onChange={(e) => setEditAccountHolder(e.target.value)}
                                placeholder="본인 성함 입력"
                                className="w-full bg-bg-dark border border-border-dark px-3 py-2 rounded-lg text-white outline-none focus:border-neon"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] text-text-light/70 mb-1 font-semibold">
                                계좌번호 *
                              </label>
                              <input
                                type="text"
                                value={editAccountNumber}
                                onChange={(e) => setEditAccountNumber(e.target.value)}
                                placeholder="예: 666202-01-980099"
                                className="w-full bg-bg-dark border border-border-dark px-3 py-2 rounded-lg text-white outline-none focus:border-neon font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-text-light/70 mb-1 font-semibold">
                                판매자 연락처 · 이메일
                              </label>
                              <input
                                type="text"
                                value={editContactInfo}
                                onChange={(e) => setEditContactInfo(e.target.value)}
                                placeholder="010-2459-9811 / tolgate3803@gmail.com"
                                className="w-full bg-bg-dark border border-border-dark px-3 py-2 rounded-lg text-white outline-none focus:border-neon"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-text-light/70 mb-1 font-semibold">
                                간편 송금 링크 (선택)
                              </label>
                              <input
                                type="url"
                                value={editRemittanceUrl}
                                onChange={(e) => setEditRemittanceUrl(e.target.value)}
                                placeholder="https://toss.me/..."
                                className="w-full bg-bg-dark border border-border-dark px-3 py-2 rounded-lg text-white outline-none focus:border-neon font-mono"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[11px] text-text-light/70 mb-1 font-semibold">
                                카드결제 링크 URL (페이앱 · 결제선생 · 토스링크 등 · 선택)
                              </label>
                              <input
                                type="url"
                                value={editCardPaymentUrl}
                                onChange={(e) => setEditCardPaymentUrl(e.target.value)}
                                placeholder="https://... (입력 시 카드결제 버튼 클릭하면 바로 카드 결제창으로 연결)"
                                className="w-full bg-bg-dark border border-border-dark px-3 py-2 rounded-lg text-white outline-none focus:border-neon font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-text-light/70 mb-1 font-semibold">
                                토스페이먼츠 Client Key (선택)
                              </label>
                              <input
                                type="text"
                                value={editTossClientKey}
                                onChange={(e) => setEditTossClientKey(e.target.value)}
                                placeholder="카드결제 PG 사용 시 입력"
                                className="w-full bg-bg-dark border border-border-dark px-3 py-2 rounded-lg text-white outline-none focus:border-neon font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-text-light/70 mb-1 font-semibold">
                                토스페이먼츠 Secret Key (선택)
                              </label>
                              <input
                                type="password"
                                value={editTossSecretKey}
                                onChange={(e) => setEditTossSecretKey(e.target.value)}
                                placeholder="서버 보안 저장 (변경 시만 입력)"
                                className="w-full bg-bg-dark border border-border-dark px-3 py-2 rounded-lg text-white outline-none focus:border-neon font-mono"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setIsEditingRecipient(false)}
                              className="px-3 py-1.5 bg-white/5 hover:bg-white/10 text-text-light/70 rounded-lg font-bold cursor-pointer"
                            >
                              취소
                            </button>
                            <button
                              type="button"
                              disabled={savingRecipient}
                              onClick={() => void handleSaveRecipientInfo()}
                              className="px-4 py-1.5 bg-neon hover:bg-[#f2d488] text-bg-dark font-extrabold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                            >
                              {savingRecipient ? <RefreshCw size={12} className="animate-spin" /> : <Check size={12} />}
                              <span>{savingRecipient ? '저장 중...' : '저장하고 결제창에 반영'}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {formError && (
                    <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-300 text-xs rounded-lg flex items-start gap-2">
                      <AlertCircle size={15} className="shrink-0 mt-0.5" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <p className="text-[11px] text-text-light/45 leading-relaxed">
                    결제를 신청하면{' '}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-neon/85 hover:text-neon underline underline-offset-2"
                    >
                      이용약관 및 환불 규정
                    </a>
                    에 동의한 것으로 보며, 미사용 이용권은 결제일로부터 7일 이내 전액 환불, 사용 개시 후에는 디지털 콘텐츠
                    특성상 환불이 제한됩니다. 결제·환불 문의: tolgate3803@gmail.com
                  </p>

                  {/* Footer Submit */}
                  <div className="pt-2 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] text-text-light/50 block">최종 결제 금액</span>
                      <span className="text-lg font-black text-neon font-mono tabular-nums">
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
                        className="px-5 py-2.5 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        {submitting ? (
                          <>
                            <RefreshCw size={14} className="animate-spin" />
                            <span>처리 중...</span>
                          </>
                        ) : (
                          <>
                            <span>
                              {isCardSelected
                                ? preferredCardMethod === 'toss_pg' || preferredCardMethod === 'card_link'
                                  ? `${currentPlan.price.toLocaleString()}원 카드결제 진행`
                                  : `${currentPlan.price.toLocaleString()}원 카드결제 링크 요청`
                                : paymentMethod === 'remittance_link'
                                  ? `${currentPlan.price.toLocaleString()}원 간편 송금 신청`
                                  : `${currentPlan.price.toLocaleString()}원 신청 및 계좌 확인`}
                            </span>
                            <ArrowRight size={14} />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </form>
              )
            ) : mode === 'lookup' ? (
              /* ================= ORDER LOOKUP VIEW ================= */
              <div className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void executeLookup(lookupQuery);
                  }}
                  className="flex gap-2"
                >
                  <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-light/40" />
                    <input
                      type="text"
                      value={lookupQuery}
                      onChange={(e) => setLookupQuery(e.target.value)}
                      placeholder="주문번호 (예: ORD-20261121-XXXXXX) 또는 이메일 입력"
                      className="w-full bg-bg-dark border border-border-dark pl-9 pr-3 py-2.5 rounded-lg text-xs text-white outline-none focus:border-neon"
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
                  <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-300 text-xs rounded-lg flex items-center gap-2">
                    <AlertCircle size={14} />
                    <span>{lookupError}</span>
                  </div>
                )}

                {activationMessage && (
                  <div
                    className={`p-3 rounded-lg text-xs flex items-center gap-2 border ${
                      activationMessage.type === 'success'
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                        : activationMessage.type === 'info'
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                          : 'bg-red-500/15 border-red-500/40 text-red-200'
                    }`}
                  >
                    {activationMessage.type === 'success' ? (
                      <CheckCircle2 size={15} className="shrink-0" />
                    ) : activationMessage.type === 'info' ? (
                      <Clock size={15} className="shrink-0" />
                    ) : (
                      <AlertCircle size={15} className="shrink-0" />
                    )}
                    <span>{activationMessage.text}</span>
                  </div>
                )}

                {lookupResults === null ? (
                  <div className="p-8 text-center border border-dashed border-border-dark rounded-xl text-xs text-text-light/55">
                    결제 시 발급된 <strong>주문번호</strong> 또는 입력하신 <strong>이메일 주소</strong>로 결제 상태 조회 및 유료 이용권 즉시 적용이 가능합니다.
                  </div>
                ) : lookupResults.length === 0 ? (
                  <div className="p-8 text-center border border-border-dark rounded-xl text-xs text-text-light/55">
                    일치하는 결제 내역이 없습니다. 주문번호 또는 이메일을 다시 확인해 주세요.
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[45vh] overflow-y-auto pr-1">
                    {lookupResults.map((order) => {
                      const canActivate =
                        (order.status === 'paid' || order.status === 'completed') &&
                        order.planId?.startsWith('any1_');
                      const isCurrentActive = activeOrderId === order.id;

                      return (
                        <div
                          key={order.id}
                          className="p-4 rounded-xl bg-white/[0.02] border border-border-dark space-y-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <span className="font-mono font-bold text-white">{order.id}</span>
                            {renderStatusBadge(order.status)}
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[11px] text-text-light/70">
                            <div>
                              상품: <strong className="text-white">{order.planName}</strong>
                            </div>
                            <div className="text-right font-mono font-bold text-neon tabular-nums">
                              {order.amount.toLocaleString()}원
                            </div>
                            <div>
                              입금자: <strong className="text-white">{order.depositorName}</strong>
                            </div>
                            <div className="text-right">
                              {order.paymentMethod === 'toss_pg'
                                ? '카드결제 (PG)'
                                : order.paymentMethod === 'card_link'
                                  ? '카드결제 (링크)'
                                  : order.paymentMethod === 'card_request'
                                    ? '카드결제 링크 요청'
                                    : order.paymentMethod === 'remittance_link'
                                      ? '간편 송금'
                                      : '무통장 계좌입금'}
                            </div>
                          </div>
                          {order.adminNote && (
                            <div className="p-2.5 rounded-xl bg-neon/10 border border-neon/25 text-[11px] text-neon">
                              관리자 안내: {order.adminNote}
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                            <span className="text-[10px] text-text-light/40">
                              접수일시: {new Date(order.createdAt).toLocaleString('ko-KR')}
                            </span>
                            {canActivate && (
                              <button
                                type="button"
                                disabled={activatingId === order.id}
                                onClick={() => void handleActivateMembership(order.id)}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-black transition-colors flex items-center gap-1.5 cursor-pointer ${
                                  isCurrentActive
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                    : 'bg-neon hover:bg-[#f2d488] text-bg-dark'
                                }`}
                              >
                                <Crown size={12} />
                                <span>
                                  {activatingId === order.id
                                    ? '적용 중...'
                                    : isCurrentActive
                                      ? '현재 이 브라우저에 적용 중'
                                      : '이 브라우저에 유료 이용권 적용하기'}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* ================= ADMIN FREE PASS VIEW ================= */
              <div className="space-y-4">
                {isAdminActive ? (
                  <div className="p-5 rounded-xl bg-emerald-500/12 border border-emerald-400/45 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-emerald-300 shrink-0">
                          <ShieldCheck size={20} />
                        </div>
                        <div>
                          <div className="text-sm font-black text-emerald-300">
                            관리자 무제한 프리 패스 적용 중
                          </div>
                          <p className="text-xs text-emerald-100/80 mt-0.5 leading-relaxed">
                            현재 브라우저는 관리자 인증 세션이 유지되어 무료 2회 제한이나 결제 요구 없이 모든 AI 기능을 무제한으로 사용할 수 있습니다.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#070D19] border border-border-dark text-[11px] text-text-light/75 space-y-1">
                      <div>• 정밀 사주·궁합·작명·관상·풍수지리·AI 성우·문서요약·여행비서 전 기능 무제한 통과</div>
                      <div>• 관리자 대시보드 / 광고판 / 품앗이 / 히어로 영상 관리자 인증과 자동 연동 (7일 유지)</div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 bg-emerald-400 hover:bg-emerald-300 text-bg-dark text-xs font-black rounded-lg transition-colors cursor-pointer"
                      >
                        바로 AI 기능 사용하기
                      </button>
                      <button
                        type="button"
                        disabled={adminAuthLoading}
                        onClick={() => void handleDeactivateAdminFree()}
                        className="px-3.5 py-2 bg-white/5 hover:bg-red-500/15 text-text-light/70 hover:text-red-300 border border-white/15 hover:border-red-500/40 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <LogOut size={13} />
                        <span>일반 방문자 모드로 전환 (해제)</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleActivateAdminFree} className="p-5 rounded-xl bg-white/[0.02] border border-border-dark space-y-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
                        <Lock size={18} />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-white">
                          {adminNeedsSetup ? '관리자 비밀번호 최초 등록 및 프리 활성화' : '관리자 무제한 프리 인증'}
                        </h4>
                        <p className="text-[11px] text-text-light/65 mt-0.5 leading-relaxed">
                          {adminNeedsSetup
                            ? '아직 등록된 관리자 비밀번호가 없습니다. 사용할 비밀번호(6자 이상)를 등록하면 즉시 관리자 무제한 프리 모드가 활성화됩니다.'
                            : '관리자 비밀번호를 입력하시면 이 브라우저에서 모든 AI 기능을 결제 및 횟수 차감 없이 무료·무제한으로 이용하실 수 있습니다.'}
                        </p>
                      </div>
                    </div>

                    <div className="relative">
                      <input
                        type={showAdminFreePass ? 'text' : 'password'}
                        value={adminFreePassInput}
                        onChange={(e) => setAdminFreePassInput(e.target.value)}
                        placeholder={adminNeedsSetup ? '새 관리자 비밀번호 입력 (6자 이상)' : '관리자 비밀번호 입력'}
                        className="w-full bg-bg-dark border border-border-dark focus:border-emerald-400 px-3.5 py-2.5 pr-10 rounded-lg text-sm text-white outline-none font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminFreePass((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-text-light/50 hover:text-emerald-300 cursor-pointer"
                        aria-label="비밀번호 보기 전환"
                      >
                        {showAdminFreePass ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>

                    {adminAuthMessage && (
                      <div
                        className={`p-3 rounded-lg text-xs flex items-center gap-2 border ${
                          adminAuthMessage.type === 'success'
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                            : 'bg-red-500/15 border-red-500/40 text-red-200'
                        }`}
                      >
                        {adminAuthMessage.type === 'success' ? (
                          <CheckCircle2 size={14} className="shrink-0" />
                        ) : (
                          <AlertCircle size={14} className="shrink-0" />
                        )}
                        <span>{adminAuthMessage.text}</span>
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 bg-white/5 hover:bg-white/10 text-text-light/70 text-xs font-bold rounded-lg cursor-pointer"
                      >
                        닫기
                      </button>
                      <button
                        type="submit"
                        disabled={adminAuthLoading}
                        className="px-5 py-2 bg-emerald-400 hover:bg-emerald-300 text-bg-dark text-xs font-black rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Shield size={14} />
                        <span>{adminAuthLoading ? '인증 중...' : '관리자 프리 활성화'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </motion.div>

          {/* 원터치 복사 완료 토스트 (모바일에서도 잘 보이는 화면 하단 고정) */}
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
