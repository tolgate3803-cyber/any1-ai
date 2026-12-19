import { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { 
  Shield, 
  Lock, 
  Unlock, 
  RefreshCw, 
  Trash2, 
  Globe, 
  Activity, 
  Clock, 
  Search, 
  Terminal, 
  UserCheck, 
  Server, 
  AlertTriangle, 
  FileCode,
  MapPin,
  Compass,
  Cpu,
  Monitor,
  Key,
  Check,
  CreditCard,
  Landmark,
  Wallet,
  CheckCircle2,
  XCircle,
  Info,
  Smartphone,
  Layers,
  Package,
  Megaphone,
  Users,
  Calendar
} from 'lucide-react';
import AdManagerPanel from './AdManagerPanel';
import { getStoredAdminToken, setStoredAdminToken } from '../utils/membershipClient';

interface VisitLog {
  id: string;
  timestamp: string;
  ip: string;
  country: string;
  regionName: string;
  city: string;
  userAgent: string;
  referrer: string;
  featureAccess: string;
  /** 관리자·점검(사장님·사과·#admin 화면·점검 프로그램) 접속인지 */
  isInternal?: boolean;
}

interface AdminOrderRecord {
  id: string;
  planId: string;
  planName: string;
  amount: number;
  appName: string;
  packageName: string;
  depositorName: string;
  contact: string;
  email: string;
  paymentMethod: 'bank_transfer' | 'remittance_link' | 'toss_pg' | 'card_link' | 'card_request';
  status: 'pending' | 'paid' | 'completed' | 'cancelled';
  createdAt: string;
  updatedAt: string;
  adminNote?: string;
  paymentKey?: string;
}

interface AdminPaymentConfig {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  remittanceUrl: string;
  cardPaymentUrl: string;
  contactInfo: string;
  paymentNotice: string;
  tossClientKey: string;
  tossSecretKey: string;
}

interface PaymentStats {
  totalConfirmedRevenue: number;
  pendingCount: number;
  paidCount: number;
  totalCount: number;
}

interface VisitorPeriodStats {
  uniqueVisitors: number;
  visits: number;
  hits: number;
  /** 순수 외부 고객 (2026-12-12부터) */
  customer?: { uniqueVisitors: number; visits: number; hits: number };
  /** 관리자·점검 (2026-12-12부터) */
  internal?: { uniqueVisitors: number; visits: number; hits: number };
}

interface VisitorSummary {
  dateKey: string;
  today: VisitorPeriodStats;
  /** 어제 하루치 (2026-12-12 추가) */
  yesterday?: VisitorPeriodStats;
  /** 오늘 순수 외부 고객 중 첫 방문 신규 고객 수 (2026-12-17 추가) */
  todayNewVisitors?: number;
  /** 어제 순수 외부 고객 중 첫 방문 신규 고객 수 */
  yesterdayNewVisitors?: number;
  newVisitors?: { today: number; yesterday: number };
  week: VisitorPeriodStats;
  month: VisitorPeriodStats;
  year: VisitorPeriodStats;
  allTimeVisits: number;
  allTimeHits: number;
  /** 이 시점부터 고객/관리자 분리 집계 */
  splitStartedAt?: string | null;
  recentDays: Array<{
    dateKey: string;
    label: string;
    uniqueVisitors: number;
    visits: number;
    customerVisitors?: number;
    internalVisitors?: number;
  }>;
}

interface AdminDashboardProps {
  onBack?: () => void;
  onOpenIconGuide?: () => void;
  onOpenBuildSync?: () => void;
  onOpenAssets?: () => void;
  onOpenAiKeyModal?: () => void;
  onOpenTesterHub?: () => void;
}

/** GET /api/admin/usage — 실시간 서버 메모리(RAM)·트래픽(대역폭) 사용량 */
interface ServerUsageSnapshot {
  ok: boolean;
  site: string;
  serverTime: string;
  memory: {
    rssMB: number;
    heapUsedMB: number;
    heapTotalMB: number;
    limitMB: number;
    usedPercent: number;
    heapPercent: number;
    uptimeSeconds: number;
  };
  traffic: {
    todayKey: string;
    monthKey: string;
    todayBytes: number;
    todayMB: number;
    monthBytes: number;
    monthMB: number;
    monthGB: number;
    limitMB: number;
    limitGB: number;
    usedPercent: number;
    trackingStartedAt: string;
    monthTrackingStartedAt?: string | null;
    lastSyncAt?: string | null;
    storageEnabled?: boolean;
  };
}

const formatUsageMB = (mb: number): string => {
  if (!Number.isFinite(mb)) return '-';
  if (mb >= 100) return Math.round(mb).toLocaleString('ko-KR');
  return (Math.round(mb * 10) / 10).toLocaleString('ko-KR');
};

/** 전송 바이트를 MB로 표시 — 1MB 미만도 0으로 뭉개지지 않게 소수 둘째 자리까지 보여 줍니다. */
const formatTrafficMB = (bytes: number): string => {
  const mb = bytes / (1024 * 1024);
  if (!Number.isFinite(mb) || mb <= 0) return '0';
  if (mb < 1) return mb.toFixed(2);
  if (mb < 100) return (Math.round(mb * 10) / 10).toLocaleString('ko-KR');
  return Math.round(mb).toLocaleString('ko-KR');
};

const formatUptime = (seconds: number): string => {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}시간 ${m}분`;
  if (m > 0) return `${m}분 ${s % 60}초`;
  return `${s}초`;
};

const formatKstDateTime = (iso?: string | null): string => {
  if (!iso) return '-';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '-';
  return new Date(t).toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const usageBarClass = (pct: number): string => {
  if (pct >= 85) return 'bg-red-500';
  if (pct >= 60) return 'bg-amber-400';
  return 'bg-emerald-400';
};

export default function AdminDashboard({
  onBack,
  onOpenIconGuide,
  onOpenBuildSync,
  onOpenAssets,
  onOpenAiKeyModal,
  onOpenTesterHub
}: AdminDashboardProps = {}) {
  const [password, setPassword] = useState('');
  const [adminToken, setAdminToken] = useState('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [lockedByEnv, setLockedByEnv] = useState(false);
  const [checkingAuthStatus, setCheckingAuthStatus] = useState(true);
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [error, setError] = useState('');
  const [logs, setLogs] = useState<VisitLog[]>([]);
  const [visitorSummary, setVisitorSummary] = useState<VisitorSummary | null>(null);
  /** 실시간 서버 메모리·트래픽 사용량 (#admin 카드) */
  const [serverUsage, setServerUsage] = useState<ServerUsageSnapshot | null>(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState('');
  /** 이 브라우저를 관리자·점검으로 셀지 (켜 두면 고객 숫자에서 빠집니다) */
  const [deviceInternal, setDeviceInternal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const refreshTimer = useRef<NodeJS.Timeout | null>(null);

  // Admin Console active section tab
  const [adminTab, setAdminTab] = useState<'traffic' | 'payments' | 'quota' | 'ads'>('traffic');

  // AI Quota & Budget Guardrail states
  const [quotaConfig, setQuotaConfig] = useState({
    dailyIpFreeLimit: 2,
    dailyMemberLimit: 30,
    dailyGlobalAiLimit: 300
  });
  const [quotaUsage, setQuotaUsage] = useState({
    dateKey: '',
    globalCount: 0,
    uniqueIpCount: 0,
    activeMemberCount: 0
  });
  const [savingQuota, setSavingQuota] = useState(false);
  const [quotaStatusMsg, setQuotaStatusMsg] = useState<{ success?: boolean; text?: string }>({});

  // Payment & order management states
  const [orders, setOrders] = useState<AdminOrderRecord[]>([]);
  const [paymentStats, setPaymentStats] = useState<PaymentStats>({
    totalConfirmedRevenue: 0,
    pendingCount: 0,
    paidCount: 0,
    totalCount: 0
  });
  const [paymentConfig, setPaymentConfig] = useState<AdminPaymentConfig>({
    bankName: '국민은행',
    accountNumber: '666202-01-980099',
    accountHolder: '김상술',
    remittanceUrl: '',
    cardPaymentUrl: '',
    contactInfo: '010-2459-9811 / tolgate3803@gmail.com',
    paymentNotice: '입금·결제 확인 후 이용권 승인 및 안내 메일/연락을 빠르게 보내드립니다.',
    tossClientKey: '',
    tossSecretKey: ''
  });
  const [showTossKeys, setShowTossKeys] = useState(false);
  const [savingPaymentCfg, setSavingPaymentCfg] = useState(false);
  const [paymentCfgMessage, setPaymentCfgMessage] = useState<{ success?: boolean; text?: string }>({});
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | 'pending' | 'paid' | 'completed' | 'cancelled'>('all');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [orderNotesDraft, setOrderNotesDraft] = useState<Record<string, string>>({});

  // New admin password update states
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [isChanging, setIsChanging] = useState(false);
  const [changeStatus, setChangeStatus] = useState<{ success?: boolean; message?: string; error?: string }>({});

  /**
   * #admin 화면을 연 브라우저는 기본으로 '관리자·점검'으로 표시해 고객 숫자에서 뻐니다.
   * (화면에서 직접 끄면 '0'으로 남겨 다시 켜기 전까지 손님으로 집계됩니다.)
   */
  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem('any1_admin_device');
    } catch {
      stored = null;
    }
    if (stored === '0') {
      setDeviceInternal(false);
      return;
    }
    try {
      window.localStorage.setItem('any1_admin_device', '1');
    } catch {
      /* ignore */
    }
    setDeviceInternal(true);
  }, []);

  const toggleDeviceInternal = () => {
    const next = !deviceInternal;
    try {
      window.localStorage.setItem('any1_admin_device', next ? '1' : '0');
    } catch {
      /* ignore */
    }
    setDeviceInternal(next);
  };

  const buildAuthHeaders = (tokenOverride?: string): Record<string, string> => {
    const activeToken = tokenOverride ?? adminToken;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (activeToken) {
      headers['Authorization'] = `Bearer ${activeToken}`;
    } else if (password) {
      headers['x-admin-password'] = password;
    }
    return headers;
  };

  // Check server auth configuration status (never reads or stores plaintext password in localStorage)
  const refreshAuthStatus = async () => {
    setCheckingAuthStatus(true);
    try {
      const res = await fetch('/api/admin/auth-status');
      const data = await res.json();
      if (res.ok) {
        setNeedsSetup(Boolean(data.needsSetup));
        setLockedByEnv(Boolean(data.lockedByEnv));
      }
    } catch {
      // ignore network probe errors
    } finally {
      setCheckingAuthStatus(false);
    }
  };

  useEffect(() => {
    try {
      localStorage.removeItem('any1_admin_password');
    } catch {
      // ignore storage errors
    }

    const existingToken = getStoredAdminToken();
    if (existingToken) {
      setCheckingAuthStatus(true);
      fetch('/api/admin/visits', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${existingToken}`
        },
        body: JSON.stringify({})
      })
        .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
        .then(({ ok, data }) => {
          if (ok && data?.success) {
            setAdminToken(existingToken);
            setLockedByEnv(Boolean(data.lockedByEnv));
            setNeedsSetup(false);
            setIsAuthorized(true);
            setLogs(data.visits || []);
            if (data.visitorSummary) setVisitorSummary(data.visitorSummary);
            void fetchOrders('', true, existingToken);
            void fetchQuotaConfig(existingToken);
          } else {
            setStoredAdminToken(null);
            void refreshAuthStatus();
          }
        })
        .catch(() => {
          void refreshAuthStatus();
        })
        .finally(() => {
          setCheckingAuthStatus(false);
        });
      return;
    }

    void refreshAuthStatus();
  }, []);

  // Handle auto-refresh
  useEffect(() => {
    if (isAuthorized && autoRefresh) {
      refreshTimer.current = setInterval(() => {
        fetchLogs(password, true);
        fetchOrders(password, true);
        fetchServerUsage();
      }, 5000); // refresh every 5s
    } else {
      if (refreshTimer.current) {
        clearInterval(refreshTimer.current);
      }
    }
    return () => {
      if (refreshTimer.current) {
        clearInterval(refreshTimer.current);
      }
    };
  }, [isAuthorized, autoRefresh, password, adminToken]);

  const verifyPassword = async (passToVerify: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/visits', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ password: passToVerify })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const nextToken = data.token || '';
        setAdminToken(nextToken);
        if (nextToken) setStoredAdminToken(nextToken);
        setLockedByEnv(Boolean(data.lockedByEnv));
        setNeedsSetup(false);
        setIsAuthorized(true);
        setLogs(data.visits);
        if (data.visitorSummary) setVisitorSummary(data.visitorSummary);
        fetchOrders(passToVerify, true, nextToken);
        fetchQuotaConfig(nextToken);
      } else {
        if (data.needsSetup) {
          setNeedsSetup(true);
        }
        setError(data.error || '비밀번호가 올바르지 않습니다.');
        setIsAuthorized(false);
      }
    } catch (err) {
      setError('서버와 통신하는 데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleInitialSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = password.trim();
    if (trimmed.length < 6) {
      setError('보안을 위해 비밀번호는 최소 6자 이상으로 입력해 주세요.');
      return;
    }
    if (trimmed !== setupConfirmPassword.trim()) {
      setError('입력하신 두 비밀번호가 서로 일치하지 않습니다.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/setup-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: trimmed })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const nextToken = data.token || '';
        setAdminToken(nextToken);
        if (nextToken) setStoredAdminToken(nextToken);
        setNeedsSetup(false);
        setLockedByEnv(false);
        setSetupConfirmPassword('');
        await fetchLogs(trimmed, true, nextToken);
        await fetchOrders(trimmed, true, nextToken);
        await fetchQuotaConfig(nextToken);
        setIsAuthorized(true);
      } else {
        if (res.status === 409) {
          setNeedsSetup(false);
        }
        setError(data.error || '초기 비밀번호 설정에 실패했습니다.');
      }
    } catch {
      setError('서버와 통신하는 데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const fetchLogs = async (pass: string, quiet = false, tokenOverride?: string) => {
    if (!quiet) setLoading(true);
    try {
      const res = await fetch('/api/admin/visits', {
        method: 'POST',
        headers: buildAuthHeaders(tokenOverride),
        body: JSON.stringify({ password: pass })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setLogs(data.visits);
        if (data.visitorSummary) setVisitorSummary(data.visitorSummary);
        if (data.token && !adminToken) {
          setAdminToken(data.token);
          setStoredAdminToken(data.token);
        }
      }
    } catch (err) {
      console.error("Failed to fetch logs:", err);
    } finally {
      if (!quiet) setLoading(false);
    }
  };

  const fetchOrders = async (pass: string, quiet = false, tokenOverride?: string) => {
    try {
      const res = await fetch('/api/admin/orders', {
        method: 'POST',
        headers: buildAuthHeaders(tokenOverride),
        body: JSON.stringify({ password: pass })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOrders(data.orders || []);
        if (data.stats) setPaymentStats(data.stats);
        if (!quiet && data.paymentConfig) {
          setPaymentConfig(data.paymentConfig);
        } else if (data.paymentConfig) {
          setPaymentConfig((prev) => ({
            ...data.paymentConfig,
            bankName: prev.bankName || data.paymentConfig.bankName,
            accountNumber: prev.accountNumber || data.paymentConfig.accountNumber,
            accountHolder: prev.accountHolder || data.paymentConfig.accountHolder,
            remittanceUrl: prev.remittanceUrl || data.paymentConfig.remittanceUrl,
            cardPaymentUrl: prev.cardPaymentUrl || data.paymentConfig.cardPaymentUrl || '',
            contactInfo: prev.contactInfo || data.paymentConfig.contactInfo,
            paymentNotice: prev.paymentNotice || data.paymentConfig.paymentNotice
          }));
        }
      }
    } catch (err) {
      console.error("Failed to fetch admin orders:", err);
    }
  };

  const fetchQuotaConfig = async (tokenOverride?: string) => {
    try {
      const res = await fetch('/api/admin/quota-config', {
        headers: buildAuthHeaders(tokenOverride)
      });
      const data = await res.json();
      if (res.ok && data?.success) {
        if (data.config) setQuotaConfig(data.config);
        if (data.usage) setQuotaUsage(data.usage);
      }
    } catch (err) {
      console.error("Failed to fetch quota config:", err);
    }
  };

  const fetchServerUsage = async (tokenOverride?: string) => {
    setUsageLoading(true);
    try {
      const res = await fetch('/api/admin/usage', {
        headers: buildAuthHeaders(tokenOverride),
        cache: 'no-store'
      });
      const data = await res.json();
      if (res.ok && data?.ok) {
        setServerUsage(data);
        setUsageError('');
      } else {
        setUsageError(data?.error || '사용량을 불러오지 못했습니다.');
      }
    } catch (err) {
      console.error('Failed to fetch server usage:', err);
      setUsageError('서버 사용량을 불러오지 못했습니다.');
    } finally {
      setUsageLoading(false);
    }
  };

  // 로그인되면 실시간 서버 메모리·트래픽 사용량을 바로 불러옵니다 (새로고침·5초 자동 갱신 때도 함께 갱신)
  useEffect(() => {
    if (isAuthorized) {
      void fetchServerUsage();
    }
  }, [isAuthorized]);

  const handleSaveQuotaConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingQuota(true);
    setQuotaStatusMsg({});
    try {
      const res = await fetch('/api/admin/quota-config', {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify(quotaConfig)
      });
      const data = await res.json();
      if (res.ok && data?.success) {
        if (data.config) setQuotaConfig(data.config);
        if (data.usage) setQuotaUsage(data.usage);
        setQuotaStatusMsg({
          success: true,
          text: '요금 폭탄 방지 안전 상한선이 서버에 즉시 적용되었습니다.'
        });
      } else {
        setQuotaStatusMsg({
          success: false,
          text: data?.error || '상한선 저장에 실패했습니다.'
        });
      }
    } catch {
      setQuotaStatusMsg({
        success: false,
        text: '서버 통신 중 오류가 발생했습니다.'
      });
    } finally {
      setSavingQuota(false);
    }
  };

  const handleSavePaymentConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPaymentCfg(true);
    setPaymentCfgMessage({});
    try {
      const res = await fetch('/api/admin/payment-config', {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          password,
          config: paymentConfig
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.paymentConfig) setPaymentConfig(data.paymentConfig);
        setPaymentCfgMessage({
          success: true,
          text: '정산 계좌 및 결제 설정이 저장되어 고객 결제창에 즉시 반영되었습니다!'
        });
      } else {
        setPaymentCfgMessage({
          success: false,
          text: data.error || '결제 설정 저장에 실패했습니다.'
        });
      }
    } catch {
      setPaymentCfgMessage({
        success: false,
        text: '서버와 통신 중 오류가 발생했습니다.'
      });
    } finally {
      setSavingPaymentCfg(false);
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    status: AdminOrderRecord['status']
  ) => {
    setUpdatingOrderId(orderId);
    try {
      const adminNote = orderNotesDraft[orderId];
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          password,
          status,
          ...(typeof adminNote === 'string' ? { adminNote } : {})
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        await fetchOrders(password, true);
      }
    } catch (err) {
      console.error('Failed to update order status:', err);
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyPassword(password);
  };

  const handleLogout = () => {
    const activeToken = adminToken || getStoredAdminToken();
    if (activeToken) {
      fetch('/api/admin/logout', {
        method: 'POST',
        headers: buildAuthHeaders(activeToken)
      }).catch(() => {
        // ignore logout error
      });
    }
    setStoredAdminToken(null);
    setIsAuthorized(false);
    setAdminToken('');
    setPassword('');
    setLogs([]);
    void refreshAuthStatus();
  };

  const generateRandomPassword = () => {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
    let generated = '';
    for (let i = 0; i < 12; i++) {
      generated += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewAdminPassword(generated);
    setChangeStatus({});
  };

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminPassword || newAdminPassword.trim().length < 6) {
      setChangeStatus({ error: '보안을 위해 새 비밀번호는 최소 6자 이상이어야 합니다.' });
      return;
    }
    
    setIsChanging(true);
    setChangeStatus({});
    
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify({
          currentPassword: password,
          newPassword: newAdminPassword.trim()
        })
      });
      
      const data = await res.json();
      if (res.ok && data.success) {
        setChangeStatus({ success: true, message: '보안 비밀번호가 암호화되어 성공적으로 변경 및 반영되었습니다!' });
        const updatedPass = newAdminPassword.trim();
        setPassword(updatedPass);
        if (data.token) {
          setAdminToken(data.token);
          setStoredAdminToken(data.token);
        }
        setNewAdminPassword('');
      } else {
        setChangeStatus({ error: data.error || '비밀번호 변경 중 오류가 발생했습니다.' });
      }
    } catch (err) {
      setChangeStatus({ error: '서버와 통신하는 중 오류가 발생했습니다.' });
    } finally {
      setIsChanging(false);
    }
  };

  // Filter logs based on search term
  const filteredLogs = logs.filter(log => {
    const term = searchTerm.toLowerCase();
    return (
      log.ip?.toLowerCase().includes(term) ||
      log.country?.toLowerCase().includes(term) ||
      log.regionName?.toLowerCase().includes(term) ||
      log.city?.toLowerCase().includes(term) ||
      log.featureAccess?.toLowerCase().includes(term) ||
      log.userAgent?.toLowerCase().includes(term)
    );
  });

  // Calculate stats
  const totalVisits = logs.length;
  // 분리 시작일 이전 날짜(어제 등)는 나눠 둔 값이 없어 '합산'으로 표시합니다.
  const splitDateKey = visitorSummary?.splitStartedAt
    ? new Date(visitorSummary.splitStartedAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' })
    : '';
  const yesterdayKey = visitorSummary?.dateKey
    ? new Date(new Date(`${visitorSummary.dateKey}T00:00:00Z`).getTime() - 86400000)
        .toISOString()
        .slice(0, 10)
    : '';
  const yesterdayPreSplit = Boolean(splitDateKey && yesterdayKey && yesterdayKey < splitDateKey);

  const uniqueIps = new Set(logs.map(l => l.ip)).size;
  
  // Unique countries and regions
  const uniqueCountries = new Set(logs.filter(l => l.country && l.country !== 'Unknown' && l.country !== 'API Node').map(l => l.country)).size;
  const uniqueRegions = new Set(logs.filter(l => l.regionName && l.regionName !== 'Unknown' && l.regionName !== 'Engine Core').map(l => l.regionName)).size;

  // Feature usage count
  const featureStats: Record<string, number> = {};
  logs.forEach(log => {
    const f = log.featureAccess || 'Unknown';
    featureStats[f] = (featureStats[f] || 0) + 1;
  });
  const sortedFeatures = Object.entries(featureStats)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const formatTime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      return date.toLocaleString('ko-KR', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch (e) {
      return isoString;
    }
  };

  // "대한민국 (서울특별시)" — city is appended only when it adds detail
  const formatVisitPlace = (log: VisitLog) => {
    const country = log.country && log.country !== 'Unknown' ? log.country : '';
    if (!country) return '지오 분리 중...';
    const region = log.regionName && log.regionName !== 'Unknown' ? log.regionName : '';
    const city = log.city && log.city !== 'Unknown' ? log.city : '';
    const parts: string[] = [];
    if (region) parts.push(region);
    if (city && city !== region && !region.startsWith(city) && !city.startsWith(region)) {
      parts.push(city);
    }
    return parts.length > 0 ? `${country} (${parts.join(' · ')})` : country;
  };

  if (!isAuthorized) {
    return (
      <div className="max-w-md mx-auto py-20 font-sans">
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-[#0B1426] border border-border-dark p-8 rounded-2xl shadow-2xl relative"
        >
          <div className="flex flex-col items-center text-center mb-8">
            <div className="w-16 h-16 border border-neon/40 bg-neon/10 flex items-center justify-center rounded-2xl mb-4">
              <Lock size={26} className="text-neon" />
            </div>
            <span className="text-[11px] text-neon uppercase tracking-[0.2em] font-bold mb-1.5">
              {needsSetup ? 'First-Run Admin Setup' : 'Restricted Area'}
            </span>
            <h2 className="text-2xl font-extrabold text-white tracking-tight">
              {needsSetup ? '관리자 초기 비밀번호 등록' : '개발자 제어 콘솔'}
            </h2>
            <p className="text-xs text-text-light/60 mt-2 leading-relaxed">
              {checkingAuthStatus
                ? '서버 보안 상태를 확인하고 있습니다...'
                : needsSetup
                  ? '현재 서버에 저장된 비밀번호가 없습니다(재배포 또는 서버 초기화 직후 포함). 사용하실 새 관리자 비밀번호를 지금 등록해 주세요.'
                  : '실시간 접속 분석, 결제 계좌 및 시스템 로그 조회를 위해 관리자 비밀번호를 입력해 주십시오.'}
            </p>
          </div>

          {needsSetup ? (
            <form onSubmit={handleInitialSetupSubmit} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11.5px] text-amber-200 leading-relaxed">
                서버가 재시작/재배포되면 임시 파일 비밀번호가 초기화될 수 있습니다. 지금 비밀번호를 등록한 뒤, <strong>Render 환경변수 또는 AI Studio Secrets에 <code className="text-amber-300 font-mono">ADMIN_PASSWORD</code></strong>를 설정하면 영구 고정됩니다.
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-text-light/65 font-semibold block">
                  새 관리자 비밀번호 (6자 이상)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="사용할 비밀번호 입력 (6자 이상)"
                  className="w-full bg-[#070D19] border border-border-dark px-4 py-3 text-sm text-white outline-none focus:border-neon font-mono text-center tracking-widest rounded-xl transition-all"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-text-light/65 font-semibold block">
                  비밀번호 다시 확인
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={setupConfirmPassword}
                  onChange={(e) => setSetupConfirmPassword(e.target.value)}
                  placeholder="동일한 비밀번호 한 번 더 입력"
                  className="w-full bg-[#070D19] border border-border-dark px-4 py-3 text-sm text-white outline-none focus:border-neon font-mono text-center tracking-widest rounded-xl transition-all"
                />
              </div>

              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/25 text-red-300 text-xs flex items-start gap-2 rounded-xl">
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold transition-all rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    등록 확인 중...
                  </>
                ) : (
                  <>
                    <Key size={14} />
                    비밀번호 등록하고 콘솔 열기
                  </>
                )}
              </button>

              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="w-full py-2.5 text-xs text-text-light/55 hover:text-white transition-colors border border-transparent hover:border-border-dark rounded-xl cursor-pointer"
                >
                  ← 일반 대시보드로 돌아가기
                </button>
              )}
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-5">
              <div className="space-y-2">
                <label className="text-xs text-text-light/65 font-semibold block">
                  관리자 접근 비밀번호
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="관리자 비밀번호를 입력하세요"
                  className="w-full bg-[#070D19] border border-border-dark px-4 py-3 text-sm text-white outline-none focus:border-neon font-mono text-center tracking-widest rounded-xl transition-all"
                />
              </div>

              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/25 text-red-300 text-xs flex items-start gap-2 rounded-xl">
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || checkingAuthStatus}
                className="w-full py-3.5 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold transition-all rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    인증 확인 중...
                  </>
                ) : (
                  <>
                    <Unlock size={14} />
                    관리자 콘솔 열기
                  </>
                )}
              </button>

              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="w-full py-2.5 text-xs text-text-light/55 hover:text-white transition-colors border border-transparent hover:border-border-dark rounded-xl cursor-pointer"
                >
                  ← 일반 대시보드로 돌아가기
                </button>
              )}
            </form>
          )}

          <div className="mt-8 text-center border-t border-white/5 pt-4">
            <p className="text-[11px] text-text-light/40 leading-relaxed">
              모든 관리자 인증은 서버에서 암호화 해시(scrypt) 및 시도 제한으로 보호됩니다.<br />
              {lockedByEnv
                ? '현재 ADMIN_PASSWORD 서버 환경변수로 영구 보호 중입니다.'
                : '재배포 후에도 유지하려면 Render/AI Studio 환경변수에 ADMIN_PASSWORD를 등록하세요.'}
            </p>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans max-w-7xl mx-auto py-4">
      {/* Admin Title & Bar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-border-dark pb-6">
        <div>
          <div className="flex items-center gap-3 mb-1.5">
            <span className="text-[11px] text-neon font-bold tracking-widest uppercase inline-flex items-center gap-1.5">
              <Shield size={12} /> SYSTEM OPERATIONS COMMAND CENTER
            </span>
            {onBack && (
              <button
                onClick={onBack}
                className="px-2.5 py-0.5 text-[11px] border border-neon/35 text-neon hover:bg-neon hover:text-bg-dark rounded-lg font-bold transition-all cursor-pointer"
              >
                ← 나가기
              </button>
            )}
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            실시간 트래픽 &amp; 관제 대시보드
          </h2>
        </div>

        <div className="flex flex-wrap gap-2 items-center w-full md:w-auto">
          <div className="flex items-center gap-2 bg-[#0B1426] border border-border-dark px-3.5 py-2 rounded-xl text-xs">
            <input
              type="checkbox"
              id="auto-refresh"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="accent-neon w-3.5 h-3.5"
            />
            <label htmlFor="auto-refresh" className="text-xs text-text-light/75 font-semibold cursor-pointer select-none">
              실시간 자동 갱신 (5초)
            </label>
          </div>

          <button
            onClick={() => {
              fetchLogs(password);
              fetchOrders(password);
              fetchServerUsage();
            }}
            disabled={loading}
            className="px-4 py-2 bg-[#0B1426] border border-border-dark hover:border-neon/60 text-xs font-bold text-text-light hover:text-neon transition-all flex items-center gap-1.5 rounded-xl cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            새로고침
          </button>

          <button
            onClick={handleLogout}
            className="px-4 py-2 bg-[#0B1426] border border-red-500/25 text-red-400 hover:bg-red-500/10 text-xs font-bold transition-all rounded-xl cursor-pointer"
          >
            콘솔 잠금
          </button>
        </div>
      </div>

      {/* Primary Segmented Tabs + Quick Actions */}
      <div className="space-y-3">
        <div className="inline-flex flex-wrap gap-1.5 bg-[#091121] p-1.5 rounded-2xl border border-border-dark w-full lg:w-auto">
          <button
            type="button"
            onClick={() => setAdminTab('traffic')}
            className={`px-4 py-2.5 text-xs font-bold rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
              adminTab === 'traffic'
                ? 'bg-neon text-bg-dark shadow-sm'
                : 'text-text-light/65 hover:text-white hover:bg-[#0B1426]'
            }`}
          >
            <Activity size={14} />
            <span>트래픽 &amp; 보안 관제</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAdminTab('payments');
              fetchOrders(password, false);
            }}
            className={`px-4 py-2.5 text-xs font-bold rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
              adminTab === 'payments'
                ? 'bg-neon text-bg-dark shadow-sm'
                : 'text-text-light/65 hover:text-white hover:bg-[#0B1426]'
            }`}
          >
            <CreditCard size={14} />
            <span>결제·정산 &amp; 계좌</span>
            {paymentStats.pendingCount > 0 && (
              <span
                className={`px-1.5 py-0.5 text-[10px] rounded-lg font-mono tabular-nums ${
                  adminTab === 'payments'
                    ? 'bg-bg-dark text-neon'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                }`}
              >
                대기 {paymentStats.pendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setAdminTab('quota');
              void fetchQuotaConfig();
            }}
            className={`px-4 py-2.5 text-xs font-bold rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
              adminTab === 'quota'
                ? 'bg-neon text-bg-dark shadow-sm'
                : 'text-text-light/65 hover:text-white hover:bg-[#0B1426]'
            }`}
          >
            <Shield size={14} />
            <span>AI 요금 방어</span>
            <span
              className={`px-1.5 py-0.5 text-[10px] rounded-lg font-mono tabular-nums ${
                adminTab === 'quota'
                  ? 'bg-bg-dark text-neon'
                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
              }`}
            >
              {quotaUsage.globalCount}/{quotaConfig.dailyGlobalAiLimit || '∞'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAdminTab('ads')}
            className={`px-4 py-2.5 text-xs font-bold rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
              adminTab === 'ads'
                ? 'bg-neon text-bg-dark shadow-sm'
                : 'text-text-light/65 hover:text-white hover:bg-[#0B1426]'
            }`}
          >
            <Megaphone size={14} />
            <span>광고판 · 영상</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {onOpenAiKeyModal && (
            <button
              type="button"
              onClick={onOpenAiKeyModal}
              className="px-3.5 py-2 text-xs font-bold bg-[#0B1426] hover:bg-[#101D36] text-neon border border-border-dark hover:border-neon/50 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Key size={13} />
              <span>AI 키 설정</span>
            </button>
          )}

          {onOpenTesterHub && (
            <button
              type="button"
              onClick={onOpenTesterHub}
              className="px-3.5 py-2 text-xs font-bold bg-[#0B1426] hover:bg-[#101D36] text-text-light border border-border-dark hover:border-neon/50 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <UserCheck size={13} />
              <span>테스터 품앗이</span>
            </button>
          )}

          {onOpenIconGuide && (
            <button
              type="button"
              onClick={onOpenIconGuide}
              className="px-3.5 py-2 text-xs font-bold bg-[#0B1426] hover:bg-[#101D36] text-amber-300 border border-border-dark hover:border-amber-400/50 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Smartphone size={13} />
              <span>아이콘 가이드</span>
            </button>
          )}

          {onOpenBuildSync && (
            <button
              type="button"
              onClick={onOpenBuildSync}
              className="px-3.5 py-2 text-xs font-bold bg-[#0B1426] hover:bg-[#101D36] text-sky-300 border border-border-dark hover:border-sky-400/50 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Layers size={13} />
              <span>빌드 동기화</span>
            </button>
          )}

          {onOpenAssets && (
            <button
              type="button"
              onClick={onOpenAssets}
              className="px-3.5 py-2 text-xs font-bold bg-[#0B1426] hover:bg-[#101D36] text-emerald-300 border border-border-dark hover:border-emerald-400/50 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Package size={13} />
              <span>스토어 에셋</span>
            </button>
          )}
        </div>
      </div>

      {adminTab === 'ads' ? (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#0B1426] border border-neon/25 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-text-light/85">
              <span className="font-bold text-neon">관리자 전용 광고판 관리</span> · 여기서 홍보 영상을 올리거나 수정/숨기기 하면 메인 화면 광고판에 즉시 반영됩니다.
            </div>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-2 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                메인 화면에서 바로 확인하기
              </button>
            )}
          </div>
          <AdManagerPanel adminPassword={password} />
        </div>
      ) : adminTab === 'quota' ? (
        <div className="space-y-6 font-sans">
          {/* Today's live quota usage summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#0B1426] border border-border-dark p-5 sm:p-6 rounded-2xl">
              <span className="text-[11px] text-neon uppercase tracking-wider font-bold block mb-1.5">
                TODAY GLOBAL AI CALLS ({quotaUsage.dateKey || 'KST'})
              </span>
              <h3 className="text-3xl font-black text-white font-mono tabular-nums">
                {quotaUsage.globalCount}{' '}
                <span className="text-sm font-normal text-text-light/50 font-sans">
                  / {quotaConfig.dailyGlobalAiLimit > 0 ? `${quotaConfig.dailyGlobalAiLimit}회` : '무제한'}
                </span>
              </h3>
              <p className="text-xs text-text-light/55 mt-2">
                오늘 사이트 전체 비관리자 AI 호출 합계 (자정 KST 자동 초기화)
              </p>
            </div>

            <div className="bg-[#0B1426] border border-border-dark p-5 sm:p-6 rounded-2xl">
              <span className="text-[11px] text-blue-400 uppercase tracking-wider font-bold block mb-1.5">
                TODAY FREE TRIAL IPS
              </span>
              <h3 className="text-3xl font-black text-white font-mono tabular-nums">
                {quotaUsage.uniqueIpCount} <span className="text-sm font-normal text-text-light/50 font-sans">개 네트워크</span>
              </h3>
              <p className="text-xs text-text-light/55 mt-2">
                IP당 사이트 전체 무료 상한: {quotaConfig.dailyIpFreeLimit > 0 ? `${quotaConfig.dailyIpFreeLimit}회` : '무제한'}
              </p>
            </div>

            <div className="bg-[#0B1426] border border-border-dark p-5 sm:p-6 rounded-2xl">
              <span className="text-[11px] text-emerald-400 uppercase tracking-wider font-bold block mb-1.5">
                TODAY ACTIVE PAID MEMBERS
              </span>
              <h3 className="text-3xl font-black text-white font-mono tabular-nums">
                {quotaUsage.activeMemberCount} <span className="text-sm font-normal text-text-light/50 font-sans">명 이용</span>
              </h3>
              <p className="text-xs text-text-light/55 mt-2">
                유료 회원 1일 안전 상한: {quotaConfig.dailyMemberLimit > 0 ? `${quotaConfig.dailyMemberLimit}회` : '무제한'}
              </p>
            </div>
          </div>

          {/* 3-Layer Budget Safety Form */}
          <form
            onSubmit={handleSaveQuotaConfig}
            className="bg-[#0B1426] border border-border-dark p-6 rounded-2xl space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/5 pb-4">
              <div>
                <h4 className="text-sm font-black text-white flex items-center gap-2">
                  <Shield size={16} className="text-neon" />
                  <span>요금 폭탄 방지 3중 안전 상한선 설정</span>
                </h4>
                <p className="text-xs text-text-light/55 mt-1">
                  시크릿 창 반복, 사이트 재방문 악용, 결제 공유, 일일 API 예산 초과를 서버에서 자동 차단합니다. (관리자 본인 계정은 모든 한도에서 제외됩니다. <code className="text-neon">0</code> 입력 시 해당 항목 해제)
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setQuotaConfig({
                    dailyIpFreeLimit: 2,
                    dailyMemberLimit: 30,
                    dailyGlobalAiLimit: 300
                  })
                }
                className="px-3.5 py-2 border border-border-dark hover:border-neon text-xs font-bold text-text-light/80 hover:text-neon rounded-xl cursor-pointer shrink-0 transition-colors"
              >
                추천 기본값(2 / 30 / 300) 채우기
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bg-[#070D19] border border-border-dark p-4 rounded-xl space-y-2">
                <label className="block text-xs font-bold text-blue-300">
                  1. 같은 IP 사이트 전체 무료 상한 (누적)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={quotaConfig.dailyIpFreeLimit}
                  onChange={(e) =>
                    setQuotaConfig((prev) => ({
                      ...prev,
                      dailyIpFreeLimit: Math.max(0, Number(e.target.value) || 0)
                    }))
                  }
                  className="w-full min-h-[44px] bg-[#0B1426] border border-border-dark focus:border-neon px-3.5 text-base font-mono font-bold text-white outline-none rounded-xl"
                />
                <p className="text-[11px] text-text-light/55 leading-relaxed">
                  같은 네트워크(IP)에서는 날짜가 바뀌거나 사이트를 다시 열어도 누적 {quotaConfig.dailyIpFreeLimit > 0 ? `${quotaConfig.dailyIpFreeLimit}회` : '무제한'}까지만 무료 체험이 허용되며, 이후 시크릿 창이나 재방문에도 유료 결제로 안내됩니다.
                </p>
              </div>

              <div className="bg-[#070D19] border border-border-dark p-4 rounded-xl space-y-2">
                <label className="block text-xs font-bold text-emerald-300">
                  2. 유료 회원 1일 안전 상한 (주문번호당)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={quotaConfig.dailyMemberLimit}
                  onChange={(e) =>
                    setQuotaConfig((prev) => ({
                      ...prev,
                      dailyMemberLimit: Math.max(0, Number(e.target.value) || 0)
                    }))
                  }
                  className="w-full min-h-[44px] bg-[#0B1426] border border-border-dark focus:border-neon px-3.5 text-base font-mono font-bold text-white outline-none rounded-xl"
                />
                <p className="text-[11px] text-text-light/55 leading-relaxed">
                  유료 회원이 가족·지인 사주를 여러 개 보는 것은 넉넉히 허용하고, 이용권 번호를 인터넷에 공유해 수백 번 돌리는 것만 막습니다.
                </p>
              </div>

              <div className="bg-[#070D19] border border-border-dark p-4 rounded-xl space-y-2">
                <label className="block text-xs font-bold text-neon">
                  3. 사이트 전체 일일 AI 요금 방어 상한
                </label>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={quotaConfig.dailyGlobalAiLimit}
                  onChange={(e) =>
                    setQuotaConfig((prev) => ({
                      ...prev,
                      dailyGlobalAiLimit: Math.max(0, Number(e.target.value) || 0)
                    }))
                  }
                  className="w-full min-h-[44px] bg-[#0B1426] border border-border-dark focus:border-neon px-3.5 text-base font-mono font-bold text-white outline-none rounded-xl"
                />
                <p className="text-[11px] text-text-light/55 leading-relaxed">
                  하루 동안 사이트 전체에서 허용할 최대 AI 호출 횟수입니다. 도달 시 자정(KST)까지 추가 API 과금을 자동 정지합니다.
                </p>
              </div>
            </div>

            {quotaStatusMsg.text && (
              <div
                className={`p-3.5 rounded-xl text-xs flex items-center gap-2 border ${
                  quotaStatusMsg.success
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/35 text-rose-300'
                }`}
              >
                {quotaStatusMsg.success ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                <span>{quotaStatusMsg.text}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => void fetchQuotaConfig()}
                className="px-4 py-2.5 border border-border-dark hover:border-neon text-xs font-bold text-text-light/80 hover:text-neon rounded-xl cursor-pointer flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw size={13} />
                <span>사용량 새로고침</span>
              </button>
              <button
                type="submit"
                disabled={savingQuota}
                className="px-6 py-2.5 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl cursor-pointer disabled:opacity-50 flex items-center gap-2 transition-colors"
              >
                <Check size={14} />
                <span>{savingQuota ? '저장 중...' : '안전 상한선 저장 및 즉시 적용'}</span>
              </button>
            </div>
          </form>
        </div>
      ) : adminTab === 'payments' ? (
        <div className="space-y-6 font-sans">
          {/* Payment Stats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#0B1426] border border-border-dark p-5 sm:p-6 rounded-2xl relative overflow-hidden">
              <div className="absolute top-3 right-3 opacity-[0.06] text-neon pointer-events-none">
                <Wallet size={56} />
              </div>
              <span className="text-[11px] text-neon uppercase tracking-wider font-bold block mb-1.5">
                CONFIRMED REVENUE
              </span>
              <h3 className="text-2xl font-black text-white font-mono tabular-nums">
                {paymentStats.totalConfirmedRevenue.toLocaleString()}{' '}
                <span className="text-xs font-normal text-text-light/45 font-sans">원</span>
              </h3>
              <p className="text-xs text-text-light/50 mt-2">입금 확인·배정 완료된 누적 매출</p>
            </div>

            <div className="bg-[#0B1426] border border-border-dark p-5 sm:p-6 rounded-2xl relative overflow-hidden">
              <div className="absolute top-3 right-3 opacity-[0.06] text-amber-400 pointer-events-none">
                <Clock size={56} />
              </div>
              <span className="text-[11px] text-amber-400 uppercase tracking-wider font-bold block mb-1.5">
                PENDING ORDERS
              </span>
              <h3 className="text-2xl font-black text-amber-300 font-mono tabular-nums">
                {paymentStats.pendingCount} <span className="text-xs font-normal text-text-light/45 font-sans">건</span>
              </h3>
              <p className="text-xs text-text-light/50 mt-2">입금 확인이 필요한 신규 신청 건</p>
            </div>

            <div className="bg-[#0B1426] border border-border-dark p-5 sm:p-6 rounded-2xl relative overflow-hidden">
              <div className="absolute top-3 right-3 opacity-[0.06] text-emerald-400 pointer-events-none">
                <CheckCircle2 size={56} />
              </div>
              <span className="text-[11px] text-emerald-400 uppercase tracking-wider font-bold block mb-1.5">
                PAID / COMPLETED
              </span>
              <h3 className="text-2xl font-black text-emerald-400 font-mono tabular-nums">
                {paymentStats.paidCount} <span className="text-xs font-normal text-text-light/45 font-sans">건</span>
              </h3>
              <p className="text-xs text-text-light/50 mt-2">입금 확인 및 이용권·배정 완료 건</p>
            </div>

            <div className="bg-[#0B1426] border border-border-dark p-5 sm:p-6 rounded-2xl relative overflow-hidden">
              <div className="absolute top-3 right-3 opacity-[0.06] text-blue-400 pointer-events-none">
                <Landmark size={56} />
              </div>
              <span className="text-[11px] text-blue-400 uppercase tracking-wider font-bold block mb-1.5">
                SETTLEMENT ACCOUNT
              </span>
              <h3 className="text-sm font-bold text-white truncate mt-1">
                {paymentConfig.bankName && paymentConfig.accountNumber
                  ? `${paymentConfig.bankName} ${paymentConfig.accountNumber}`
                  : '미등록 (아래에서 설정)'}
              </h3>
              <p className="text-xs text-text-light/50 mt-2">
                {paymentConfig.tossClientKey && paymentConfig.tossSecretKey
                  ? '토스페이먼츠 PG 키 연동됨'
                  : '무통장 계좌 / 간편송금 대기 모드'}
              </p>
            </div>
          </div>

          {/* Settlement & Bank Account Settings Form */}
          <div className="bg-[#0B1426] border border-border-dark p-6 rounded-2xl space-y-5">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 border border-neon/40 bg-neon/10 flex items-center justify-center rounded-xl shrink-0">
                  <Landmark size={18} className="text-neon" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">
                    실제 입금받을 계좌 · 송금링크 · PG 결제 설정
                  </h4>
                  <p className="text-xs text-text-light/55 mt-0.5">
                    여기에 본인 은행 계좌나 토스/카카오페이 송금 링크, 카드 PG 키를 저장하면 방문자가 유료 이용권 결제 시 즉시 카드결제 또는 계좌입금을 진행할 수 있습니다.
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={handleSavePaymentConfig} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block text-text-light/70 font-bold mb-1.5">입금 은행명</label>
                  <input
                    type="text"
                    value={paymentConfig.bankName}
                    onChange={(e) => setPaymentConfig({ ...paymentConfig, bankName: e.target.value })}
                    placeholder="예: 카카오뱅크, 국민은행, 토스뱅크"
                    className="w-full bg-[#070D19] border border-border-dark px-3.5 py-2.5 text-white rounded-xl outline-none focus:border-neon"
                  />
                </div>
                <div>
                  <label className="block text-text-light/70 font-bold mb-1.5">입금 계좌번호</label>
                  <input
                    type="text"
                    value={paymentConfig.accountNumber}
                    onChange={(e) => setPaymentConfig({ ...paymentConfig, accountNumber: e.target.value })}
                    placeholder="예: 3333-01-1234567"
                    className="w-full bg-[#070D19] border border-border-dark px-3.5 py-2.5 text-white rounded-xl outline-none focus:border-neon font-mono"
                  />
                </div>
                <div>
                  <label className="block text-text-light/70 font-bold mb-1.5">예금주명</label>
                  <input
                    type="text"
                    value={paymentConfig.accountHolder}
                    onChange={(e) => setPaymentConfig({ ...paymentConfig, accountHolder: e.target.value })}
                    placeholder="예: 홍길동 (또는 오로라크라운)"
                    className="w-full bg-[#070D19] border border-border-dark px-3.5 py-2.5 text-white rounded-xl outline-none focus:border-neon"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block text-text-light/70 font-bold mb-1.5">
                    카드결제 링크 URL (페이앱·결제선생·토스링크 등 · 선택)
                  </label>
                  <input
                    type="url"
                    value={paymentConfig.cardPaymentUrl || ''}
                    onChange={(e) => setPaymentConfig({ ...paymentConfig, cardPaymentUrl: e.target.value })}
                    placeholder="예: https://... (입력 시 카드결제 즉시 연결)"
                    className="w-full bg-[#070D19] border border-border-dark px-3.5 py-2.5 text-white rounded-xl outline-none focus:border-neon font-mono"
                  />
                </div>
                <div>
                  <label className="block text-text-light/70 font-bold mb-1.5">
                    토스·카카오페이 간편 송금 링크 (선택)
                  </label>
                  <input
                    type="url"
                    value={paymentConfig.remittanceUrl}
                    onChange={(e) => setPaymentConfig({ ...paymentConfig, remittanceUrl: e.target.value })}
                    placeholder="예: https://toss.me/내아이디 또는 https://qr.kakaopay.com/..."
                    className="w-full bg-[#070D19] border border-border-dark px-3.5 py-2.5 text-white rounded-xl outline-none focus:border-neon font-mono"
                  />
                </div>
                <div>
                  <label className="block text-text-light/70 font-bold mb-1.5">고객 문의 연락처 / 이메일</label>
                  <input
                    type="text"
                    value={paymentConfig.contactInfo}
                    onChange={(e) => setPaymentConfig({ ...paymentConfig, contactInfo: e.target.value })}
                    placeholder="예: 010-2459-9811 / tolgate3803@gmail.com"
                    className="w-full bg-[#070D19] border border-border-dark px-3.5 py-2.5 text-white rounded-xl outline-none focus:border-neon"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="block text-text-light/70 font-bold mb-1.5">결제 완료/접수 후 안내 문구</label>
                <input
                  type="text"
                  value={paymentConfig.paymentNotice}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, paymentNotice: e.target.value })}
                  className="w-full bg-[#070D19] border border-border-dark px-3.5 py-2.5 text-white rounded-xl outline-none focus:border-neon"
                />
              </div>

              {/* Optional PG API Keys */}
              <div className="border border-white/10 rounded-xl p-4 bg-[#070D19]">
                <button
                  type="button"
                  onClick={() => setShowTossKeys(!showTossKeys)}
                  className="w-full flex items-center justify-between text-xs font-bold text-neon cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <CreditCard size={14} />
                    <span>[선택] 토스페이먼츠 PG 카드 자동결제 키 연동 (사업자 가입 완료 시)</span>
                  </span>
                  <span>{showTossKeys ? '접기 ▲' : '설정 열기 ▼'}</span>
                </button>

                {showTossKeys && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 text-xs">
                    <div>
                      <label className="block text-text-light/70 font-bold mb-1.5">Toss Client Key</label>
                      <input
                        type="text"
                        value={paymentConfig.tossClientKey}
                        onChange={(e) => setPaymentConfig({ ...paymentConfig, tossClientKey: e.target.value })}
                        placeholder="test_ck_... 또는 live_ck_..."
                        className="w-full bg-[#0B1426] border border-border-dark px-3.5 py-2.5 text-white rounded-xl outline-none focus:border-neon font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-text-light/70 font-bold mb-1.5">
                        Toss Secret Key (서버 전용 보안 보관)
                      </label>
                      <input
                        type="password"
                        value={paymentConfig.tossSecretKey}
                        onChange={(e) => setPaymentConfig({ ...paymentConfig, tossSecretKey: e.target.value })}
                        placeholder="test_sk_... 또는 live_sk_..."
                        className="w-full bg-[#0B1426] border border-border-dark px-3.5 py-2.5 text-white rounded-xl outline-none focus:border-neon font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/25 text-xs text-blue-200 flex items-start gap-2.5 leading-relaxed">
                <Info size={16} className="shrink-0 mt-0.5 text-blue-300" />
                <div>
                  <strong>웹 결제 vs 구글 플레이 앱 결제 안내:</strong> 웹사이트(웹 브라우저)에서 ANY1 AI 유료 이용권 또는 서비스 상품을 판매할 때는 위의 계좌이체·간편송금·토스페이먼츠로 바로 정산받으실 수 있습니다. 단, 구글 플레이 스토어에서 다운받은 <strong>안드로이드 앱 내부에서 앱 자체 디지털 기능/구독을 판매</strong>하실 때는 구글 정책상 Google Play Billing(인앱 결제)을 사용해야 합니다.
                </div>
              </div>

              {paymentCfgMessage.text && (
                <div
                  className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
                    paymentCfgMessage.success
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-red-500/10 border-red-500/30 text-red-300'
                  }`}
                >
                  {paymentCfgMessage.success ? <Check size={14} /> : <AlertTriangle size={14} />}
                  <span>{paymentCfgMessage.text}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingPaymentCfg}
                  className="px-6 py-2.5 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl transition-all flex items-center gap-2 cursor-pointer"
                >
                  {savingPaymentCfg ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>저장 중...</span>
                    </>
                  ) : (
                    <>
                      <Check size={14} />
                      <span>입금 계좌 및 결제 설정 저장하기</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Orders Management Table */}
          <div className="bg-[#0B1426] border border-border-dark rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 pb-3 border-b border-white/10">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <CreditCard size={15} className="text-neon" />
                <span>결제 · 신청 주문 관리 ({orders.length}건)</span>
              </h4>

              <div className="flex flex-wrap gap-2 w-full md:w-auto">
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value as any)}
                  className="bg-[#070D19] border border-border-dark px-3 py-1.5 text-xs text-white rounded-xl outline-none focus:border-neon"
                >
                  <option value="all">전체 상태</option>
                  <option value="pending">입금 확인 대기</option>
                  <option value="paid">입금 확인 완료</option>
                  <option value="completed">승인/배정 완료</option>
                  <option value="cancelled">취소됨</option>
                </select>
                <div className="relative flex-1 md:w-64">
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="주문번호, 입금자, 앱명, 이메일 검색"
                    className="w-full bg-[#070D19] border border-border-dark pl-8 pr-3 py-1.5 text-xs text-white rounded-xl outline-none focus:border-neon"
                  />
                  <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-light/40" />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-text-light/80 border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] font-bold text-text-light/45 bg-white/[0.02]">
                    <th className="py-3 px-3">주문번호 / 접수일</th>
                    <th className="py-3 px-3">상품 / 금액</th>
                    <th className="py-3 px-3">앱 / 신청자(입금자)</th>
                    <th className="py-3 px-3">상태</th>
                    <th className="py-3 px-3">메모 및 입금 확인 처리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {orders
                    .filter((o) => {
                      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
                      const q = orderSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        o.id.toLowerCase().includes(q) ||
                        o.appName.toLowerCase().includes(q) ||
                        o.depositorName.toLowerCase().includes(q) ||
                        o.email.toLowerCase().includes(q) ||
                        o.contact.toLowerCase().includes(q)
                      );
                    })
                    .map((order) => (
                      <tr key={order.id} className="hover:bg-white/[0.02] align-top">
                        <td className="py-3 px-3 font-mono text-[11px]">
                          <div className="font-bold text-white">{order.id}</div>
                          <div className="text-[10px] text-text-light/45 mt-0.5">
                            {new Date(order.createdAt).toLocaleString('ko-KR')}
                          </div>
                          <div className="text-[10px] text-sky-300/90 mt-0.5 font-sans">
                            {order.paymentMethod === 'toss_pg'
                              ? '토스PG 카드'
                              : order.paymentMethod === 'card_link'
                                ? '카드결제 링크'
                                : order.paymentMethod === 'card_request'
                                  ? '카드결제 링크 요청'
                                  : order.paymentMethod === 'remittance_link'
                                    ? '간편송금 링크'
                                    : '무통장입금'}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-white">
                            {order.planName || (order.planId === 'vip_allpass' ? 'VIP 올패스' : '패스트트랙 12')}
                          </div>
                          <div className="font-mono tabular-nums font-black text-neon mt-0.5">
                            {order.amount.toLocaleString()}원
                          </div>
                        </td>
                        <td className="py-3 px-3 space-y-0.5">
                          <div className="font-bold text-white">
                            {order.appName}{' '}
                            {order.packageName && (
                              <span className="font-mono text-[10px] text-text-light/50">
                                ({order.planId?.startsWith('any1_') ? `메모: ${order.packageName}` : order.packageName})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px]">
                            입금자: <strong className="text-amber-200">{order.depositorName}</strong>
                          </div>
                          <div className="text-[10px] text-text-light/60">
                            {order.contact} / {order.email}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {order.status === 'pending' && (
                            <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                              입금 대기중
                            </span>
                          )}
                          {order.status === 'paid' && (
                            <span className="px-2.5 py-0.5 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[10px] font-bold">
                              입금 확인됨
                            </span>
                          )}
                          {order.status === 'completed' && (
                            <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                              승인 완료
                            </span>
                          )}
                          {order.status === 'cancelled' && (
                            <span className="px-2.5 py-0.5 rounded-lg bg-red-500/15 text-red-300 border border-red-500/30 text-[10px] font-bold">
                              취소됨
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 space-y-2 min-w-[230px]">
                          <input
                            type="text"
                            value={orderNotesDraft[order.id] ?? order.adminNote ?? ''}
                            onChange={(e) =>
                              setOrderNotesDraft((prev) => ({ ...prev, [order.id]: e.target.value }))
                            }
                            placeholder="고객에게 보여줄 안내 메모 입력..."
                            className="w-full bg-[#070D19] border border-border-dark px-3 py-1.5 text-[11px] text-white rounded-lg outline-none focus:border-neon"
                          />
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              disabled={updatingOrderId === order.id}
                              onClick={() => handleUpdateOrderStatus(order.id, 'paid')}
                              className="px-2.5 py-1 bg-neon/15 hover:bg-neon hover:text-bg-dark text-neon border border-neon/40 rounded-lg text-[10px] font-bold cursor-pointer transition-colors"
                            >
                              입금 확인
                            </button>
                            <button
                              type="button"
                              disabled={updatingOrderId === order.id}
                              onClick={() => handleUpdateOrderStatus(order.id, 'completed')}
                              className="px-2.5 py-1 bg-emerald-500/15 hover:bg-emerald-500 hover:text-bg-dark text-emerald-300 border border-emerald-500/40 rounded-lg text-[10px] font-bold cursor-pointer transition-colors"
                            >
                              승인 완료
                            </button>
                            <button
                              type="button"
                              disabled={updatingOrderId === order.id}
                              onClick={() => handleUpdateOrderStatus(order.id, 'cancelled')}
                              className="px-2.5 py-1 bg-red-500/15 hover:bg-red-500/30 text-red-300 border border-red-500/30 rounded-lg text-[10px] font-bold cursor-pointer transition-colors flex items-center gap-0.5"
                            >
                              <XCircle size={10} />
                              <span>취소</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}

                  {orders.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-text-light/40">
                        아직 접수된 유료 결제/신청 주문이 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <>
      {/* Admin-Only Period Visitor Counter (Hidden from customers) */}
      <div className="bg-[#0B1426] border border-neon/30 rounded-2xl p-5 sm:p-6 space-y-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-3.5">
          <div>
            <span className="text-[11px] font-bold text-neon tracking-wider uppercase flex items-center gap-1.5">
              <Users size={13} /> 순수 외부 고객 방문 카운터 (관리자·점검 제외)
            </span>
            <p className="text-xs text-text-light/55 mt-1">
              사장님·사과·#admin 화면·자동 점검 접속을 뺀, 실제로 찾아온 손님 숫자입니다.
              {visitorSummary?.splitStartedAt ? ' (분리 이전 날짜는 합산으로 남겨 둡니다)' : ''}
            </p>
          </div>
          {visitorSummary && (
            <div className="text-right shrink-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#070D19] border border-border-dark text-[11px] text-text-light/75 font-mono tabular-nums">
                <Calendar size={12} className="text-neon" />
                누적 방문 {visitorSummary.allTimeVisits.toLocaleString()}회
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
          <div className="bg-[#070D19] border border-neon/35 p-4 sm:p-5 rounded-xl">
            <span className="text-[11px] text-neon font-bold block mb-1">오늘 고객</span>
            <div className="flex items-baseline gap-1 flex-wrap">
              <span className="text-2xl sm:text-3xl font-black text-white font-mono tabular-nums">
                {(visitorSummary?.today.customer?.uniqueVisitors ?? 0).toLocaleString()}
              </span>
              <span
                className="text-base sm:text-lg font-black text-neon font-mono tabular-nums"
                title="괄호 안은 오늘 처음 방문한 신규 고객"
              >
                ({(visitorSummary?.todayNewVisitors ?? visitorSummary?.newVisitors?.today ?? 0).toLocaleString()})
              </span>
              <span className="text-xs text-text-light/60 font-semibold">명</span>
            </div>
            <p className="text-[11px] text-text-light/45 mt-1.5 font-mono tabular-nums">
              접속 {(visitorSummary?.today.customer?.visits ?? 0).toLocaleString()}회 ({visitorSummary?.dateKey || 'KST'})
              <span className="block font-sans text-[11px] text-text-light/55">괄호 ( ) 안은 첫 방문 신규 고객</span>
            </p>
          </div>

          <div className="bg-[#070D19] border border-white/10 p-4 sm:p-5 rounded-xl">
            <span className="flex flex-wrap items-center gap-1 text-[11px] text-text-light/70 font-bold mb-1">
              어제 고객
              {yesterdayPreSplit ? (
                <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9.5px] font-bold text-text-light/60">
                  분리 전 합산
                </span>
              ) : null}
            </span>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl sm:text-3xl font-black text-white font-mono tabular-nums">
                {(visitorSummary?.yesterday?.customer?.uniqueVisitors ?? 0).toLocaleString()}
              </span>
              <span className="text-xs text-text-light/60 font-semibold">명</span>
            </div>
            <p className="text-[11px] text-text-light/45 mt-1.5 font-mono tabular-nums">
              접속 {(visitorSummary?.yesterday?.customer?.visits ?? 0).toLocaleString()}회
            </p>
          </div>

          <div className="bg-[#070D19] border border-emerald-500/30 p-4 sm:p-5 rounded-xl">
            <span className="text-[11px] text-emerald-300 font-bold block mb-1">고객 최근 7일</span>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl sm:text-3xl font-black text-white font-mono tabular-nums">
                {(visitorSummary?.week.customer?.uniqueVisitors ?? 0).toLocaleString()}
              </span>
              <span className="text-xs text-text-light/60 font-semibold">명</span>
            </div>
            <p className="text-[11px] text-text-light/45 mt-1.5 font-mono tabular-nums">
              접속 {(visitorSummary?.week.customer?.visits ?? 0).toLocaleString()}회
            </p>
          </div>

          <div className="bg-[#070D19] border border-blue-400/30 p-4 sm:p-5 rounded-xl">
            <span className="text-[11px] text-blue-300 font-bold block mb-1">고객 최근 30일</span>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl sm:text-3xl font-black text-white font-mono tabular-nums">
                {(visitorSummary?.month.customer?.uniqueVisitors ?? 0).toLocaleString()}
              </span>
              <span className="text-xs text-text-light/60 font-semibold">명</span>
            </div>
            <p className="text-[11px] text-text-light/45 mt-1.5 font-mono tabular-nums">
              접속 {(visitorSummary?.month.customer?.visits ?? 0).toLocaleString()}회
            </p>
          </div>

          <div className="bg-[#070D19] border border-purple-400/30 p-4 sm:p-5 rounded-xl">
            <span className="text-[11px] text-purple-300 font-bold block mb-1">고객 최근 365일</span>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl sm:text-3xl font-black text-white font-mono tabular-nums">
                {(visitorSummary?.year.customer?.uniqueVisitors ?? 0).toLocaleString()}
              </span>
              <span className="text-xs text-text-light/60 font-semibold">명</span>
            </div>
            <p className="text-[11px] text-text-light/45 mt-1.5 font-mono tabular-nums">
              접속 {(visitorSummary?.year.customer?.visits ?? 0).toLocaleString()}회
            </p>
          </div>
        </div>

        {/* 관리자·점검 접속 — 고객 숫자에서 뺀 값 */}
        <div className="rounded-xl border border-white/10 bg-[#070D19]/70 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11.5px] font-bold text-text-light/70">
              🛠 관리자·점검 접속 <span className="text-text-light/40">(사장님·사과·자동 점검 — 위 고객 숫자에서 뺀 값)</span>
            </span>
            <button
              type="button"
              onClick={toggleDeviceInternal}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                deviceInternal
                  ? 'border-neon/50 bg-neon/15 text-neon'
                  : 'border-border-dark bg-transparent text-text-light/50'
              }`}
            >
              {deviceInternal ? '✓ 이 브라우저 = 관리자 기기' : '이 브라우저 = 손님으로 셈'}
            </button>
          </div>
          <div className="mt-2 grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
            {([
              { label: '오늘', value: visitorSummary?.today.internal },
              { label: '어제', value: visitorSummary?.yesterday?.internal },
              { label: '7일', value: visitorSummary?.week.internal },
              { label: '30일', value: visitorSummary?.month.internal },
              { label: '365일', value: visitorSummary?.year.internal },
            ]).map((item) => (
              <div key={item.label} className="rounded-lg border border-white/5 bg-[#0B1426] px-2 py-2">
                <p className="text-[10.5px] text-text-light/45 font-semibold">{item.label}</p>
                <p className="text-sm font-bold text-white/85 font-mono tabular-nums">
                  {(item.value?.uniqueVisitors ?? 0).toLocaleString()}명
                </p>
                <p className="text-[10px] text-text-light/35 font-mono tabular-nums">
                  {(item.value?.visits ?? 0).toLocaleString()}회
                </p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-text-light/35">
            #admin에 로그인한 브라우저와 점검용 프로그램은 여기로 셉니다. 관리자 화면에서 한 번 켜 두면 이 브라우저는
            계속 관리자·점검으로 계산되어 고객 숫자를 부풀리지 않습니다.
          </p>
        </div>

        {visitorSummary?.recentDays && visitorSummary.recentDays.length > 0 && (
          <div className="pt-2 border-t border-white/5">
            <div className="text-[11px] text-text-light/55 font-semibold mb-2.5">
              최근 7일 일별 방문자 추이 (순수 고객, 명)
            </div>
            <div className="grid grid-cols-7 gap-2 items-end h-20">
              {(() => {
                const customerOf = (d: { customerVisitors?: number; uniqueVisitors: number }) =>
                  typeof d.customerVisitors === 'number' ? d.customerVisitors : d.uniqueVisitors;
                const maxVal = Math.max(
                  1,
                  ...visitorSummary.recentDays.map((d) => customerOf(d))
                );
                return visitorSummary.recentDays.map((day, idx) => {
                  const customerCount = customerOf(day);
                  const internalCount = day.internalVisitors ?? 0;
                  const pct = Math.max(8, Math.round((customerCount / maxVal) * 100));
                  const isToday = idx === visitorSummary.recentDays.length - 1;
                  return (
                    <div
                      key={day.dateKey}
                      className="flex flex-col items-center gap-1 h-full justify-end"
                      title={`${day.dateKey}: 고객 ${customerCount}명 · 관리자·점검 ${internalCount}명 (접속 ${day.visits}회)`}
                    >
                      <span className="text-[10px] font-mono tabular-nums text-text-light/75">
                        {customerCount}
                      </span>
                      <div className="w-full max-w-[36px] bg-white/5 rounded-t-md h-10 flex items-end overflow-hidden">
                        <div
                          className={`w-full rounded-t-md transition-all ${
                            isToday ? 'bg-neon' : 'bg-emerald-400/70'
                          }`}
                          style={{ height: `${customerCount > 0 ? pct : 6}%` }}
                        />
                      </div>
                      <span
                        className={`text-[10px] font-mono tabular-nums ${
                          isToday ? 'text-neon font-bold' : 'text-text-light/45'
                        }`}
                      >
                        {day.label}
                      </span>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}
      </div>

      {/* Stats Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0B1426] border border-border-dark p-5 sm:p-6 rounded-2xl relative overflow-hidden">
          <div className="absolute top-3 right-3 opacity-[0.06] text-neon pointer-events-none">
            <Activity size={54} />
          </div>
          <span className="text-[11px] text-neon uppercase tracking-wider font-bold block mb-1.5">TOTAL HITS</span>
          <h3 className="text-3xl font-black text-white font-mono tabular-nums">{totalVisits} <span className="text-xs font-normal text-text-light/45 font-sans">회</span></h3>
          <p className="text-xs text-text-light/50 mt-2">누적 페이지 뷰 및 분석 API 호출 수</p>
        </div>

        <div className="bg-[#0B1426] border border-border-dark p-5 sm:p-6 rounded-2xl relative overflow-hidden">
          <div className="absolute top-3 right-3 opacity-[0.06] text-blue-400 pointer-events-none">
            <Monitor size={54} />
          </div>
          <span className="text-[11px] text-blue-400 uppercase tracking-wider font-bold block mb-1.5">UNIQUE IPS</span>
          <h3 className="text-3xl font-black text-white font-mono tabular-nums">{uniqueIps} <span className="text-xs font-normal text-text-light/45 font-sans">개</span></h3>
          <p className="text-xs text-text-light/50 mt-2">중복을 제외한 고유 방문자 회선 수</p>
        </div>

        <div className="bg-[#0B1426] border border-border-dark p-5 sm:p-6 rounded-2xl relative overflow-hidden">
          <div className="absolute top-3 right-3 opacity-[0.06] text-purple-400 pointer-events-none">
            <Globe size={54} />
          </div>
          <span className="text-[11px] text-purple-400 uppercase tracking-wider font-bold block mb-1.5">COUNTRIES / REGIONS</span>
          <h3 className="text-3xl font-black text-white font-mono tabular-nums">{uniqueCountries} <span className="text-xs text-text-light/45">/ {uniqueRegions}</span></h3>
          <p className="text-xs text-text-light/50 mt-2">국가별 및 도시/지역별 인입 다양성</p>
        </div>

        <div className="bg-[#0B1426] border border-border-dark p-5 sm:p-6 rounded-2xl relative overflow-hidden">
          <div className="absolute top-3 right-3 opacity-[0.06] text-emerald-400 pointer-events-none">
            <Cpu size={54} />
          </div>
          <span className="text-[11px] text-neon uppercase tracking-wider font-bold block mb-1.5">SYSTEM STATE</span>
          <h3 className="text-3xl font-black text-emerald-400 font-mono">ACTIVE <span className="text-xs font-normal text-emerald-400/70">ONLINE</span></h3>
          <p className="text-xs text-text-light/50 mt-2">엔진 및 트래픽 실시간 수집 정상 동작 중</p>
        </div>
      </div>

      {/* 📡 실시간 서버 메모리 · 트래픽 사용량 (Render 무료 플랜 512MB / 월 5GB 기준) */}
      <div className="bg-[#0B1426] border border-border-dark p-5 sm:p-6 rounded-2xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/5 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 border border-neon/40 bg-neon/10 flex items-center justify-center rounded-xl shrink-0">
              <Server size={18} className="text-neon" />
            </div>
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-white">
                📡 실시간 서버 메모리 · 트래픽 사용량
              </h4>
              <p className="text-[11px] text-text-light/50 mt-0.5">
                Render 무료 플랜(메모리 512MB · 대역폭 월 5GB) 기준
                {serverUsage ? ` · ${formatKstDateTime(serverUsage.serverTime)} 갱신` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void fetchServerUsage()}
            disabled={usageLoading}
            className="px-3.5 py-2 bg-[#070D19] border border-border-dark hover:border-neon/60 text-[11px] font-bold text-text-light hover:text-neon transition-all flex items-center gap-1.5 rounded-xl cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw size={12} className={usageLoading ? 'animate-spin' : ''} />
            사용량 새로고침
          </button>
        </div>

        {!serverUsage ? (
          <p className="text-xs text-text-light/50 py-3 text-center">
            {usageError || '서버 사용량을 불러오는 중입니다...'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 현재 서버 메모리(RAM) */}
            <div className="bg-[#070D19] border border-border-dark rounded-xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Cpu size={13} className="text-neon" /> 현재 메모리(RAM)
                </span>
                <span className="text-xs font-mono tabular-nums font-bold text-white">
                  {formatUsageMB(serverUsage.memory.rssMB)} MB / {serverUsage.memory.limitMB} MB ({serverUsage.memory.usedPercent}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-white/5 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${usageBarClass(serverUsage.memory.usedPercent)}`}
                  style={{ width: `${Math.min(100, serverUsage.memory.usedPercent)}%` }}
                />
              </div>
              <p className="text-[11px] text-text-light/50 font-mono tabular-nums">
                heap {formatUsageMB(serverUsage.memory.heapUsedMB)} / {formatUsageMB(serverUsage.memory.heapTotalMB)} MB · 서버 가동 {formatUptime(serverUsage.memory.uptimeSeconds)}
              </p>
            </div>

            {/* 이번 달 서버 트래픽(측정치) */}
            <div className="bg-[#070D19] border border-border-dark rounded-xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Globe size={13} className="text-neon" /> 이번 달 서버 트래픽(측정치)
                </span>
                <span className="text-xs font-mono tabular-nums font-bold text-white">
                  {formatTrafficMB(serverUsage.traffic.monthBytes)} MB / {serverUsage.traffic.limitMB.toLocaleString()} MB ({serverUsage.traffic.limitGB}GB, {serverUsage.traffic.usedPercent}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-white/5 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${usageBarClass(serverUsage.traffic.usedPercent)}`}
                  style={{ width: `${Math.min(100, serverUsage.traffic.usedPercent)}%` }}
                />
              </div>
              <p className="text-[11px] text-text-light/50">
                오늘 트래픽{' '}
                <span className="font-mono tabular-nums text-text-light/75">{formatTrafficMB(serverUsage.traffic.todayBytes)} MB</span>
                {' '}· 측정 시작{' '}
                <span className="text-text-light/75">
                  {formatKstDateTime(serverUsage.traffic.monthTrackingStartedAt || serverUsage.traffic.trackingStartedAt)}
                </span>
              </p>
              <p className="text-[10.5px] text-text-light/40 leading-relaxed">
                측정 시작일부터 지금까지 서버가 내보낸 양입니다(서버 재시작·재배포 후에도 이어짐). Render 대시보드 공식 청구와 소폭 차이가 있을 수 있음.
              </p>
            </div>
          </div>
        )}
        {usageError && serverUsage ? (
          <p className="text-[11px] text-amber-300/80">{usageError}</p>
        ) : null}
      </div>

      {/* Admin Password Management Card */}
      <div className="bg-[#0B1426] border border-border-dark p-6 rounded-2xl space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-white/5 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 border border-neon/40 bg-neon/10 flex items-center justify-center rounded-xl shrink-0">
              <Key size={18} className="text-neon" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">
                관리자 보안 비밀번호 설정 &amp; 영구 고정 안내
              </h4>
              <p className="text-xs text-text-light/55 mt-0.5">
                {lockedByEnv
                  ? '현재 서버 환경변수(ADMIN_PASSWORD)로 영구 잠금되어 있어 서버 재시작·재배포 시에도 비밀번호가 유지됩니다.'
                  : '비밀번호는 서버에 암호화(scrypt) 저장됩니다. Render 재배포 시에도 초기화되지 않게 하려면 Render 환경변수(Environment) 또는 AI Studio Secrets에 ADMIN_PASSWORD를 등록하세요.'}
              </p>
            </div>
          </div>
          
          <div className="text-right whitespace-nowrap">
            <span
              className={`text-[11px] font-bold border px-3 py-1 rounded-xl ${
                lockedByEnv
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-neon/15 text-neon border-neon/30'
              }`}
            >
              {lockedByEnv ? '환경변수 영구 잠금: ACTIVE' : '암호화 파일 보호 + 5회 오류 잠금'}
            </span>
          </div>
        </div>

        {lockedByEnv ? (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-200 leading-relaxed">
            현재 <code className="bg-[#070D19] px-1.5 py-0.5 rounded font-mono text-emerald-300">ADMIN_PASSWORD</code> 환경변수가 적용 중입니다. 비밀번호를 바꾸시려면 <strong>Render 대시보드 → Environment</strong> 또는 <strong>AI Studio → Secrets</strong>에서 <code className="text-emerald-300 font-mono">ADMIN_PASSWORD</code> 값을 변경한 뒤 저장해 주세요.
          </div>
        ) : (
          <form onSubmit={handlePasswordChangeSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-5 items-end">
            <div className="md:col-span-8 space-y-2">
              <label className="text-xs text-text-light/60 font-semibold block">
                새로운 관리자 비밀번호 입력 (6자 이상) 또는 자동 생성
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={newAdminPassword}
                    onChange={(e) => {
                      setNewAdminPassword(e.target.value);
                      setChangeStatus({});
                    }}
                    placeholder="새로운 비밀번호(6자 이상) 입력 또는 '임의 생성' 클릭"
                    className="w-full bg-[#070D19] border border-border-dark px-4 py-2.5 text-xs text-white outline-none focus:border-neon font-mono rounded-xl transition-all"
                  />
                  {newAdminPassword && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(newAdminPassword);
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neon hover:text-white cursor-pointer"
                      title="복사하기"
                    >
                      복사
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={generateRandomPassword}
                  className="px-4 py-2.5 bg-[#070D19] hover:bg-[#101D36] border border-border-dark hover:border-neon/60 text-xs font-bold text-text-light hover:text-neon transition-all rounded-xl cursor-pointer whitespace-nowrap"
                >
                  임의 생성
                </button>
              </div>
            </div>

            <div className="md:col-span-4">
              <button
                type="submit"
                disabled={isChanging}
                className="w-full py-2.5 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold transition-all rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isChanging ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    비밀번호 저장 중...
                  </>
                ) : (
                  <>
                    <Check size={13} />
                    새 비밀번호 적용하기
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {changeStatus.error && (
          <motion.div 
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-3 bg-red-500/10 border border-red-500/25 text-red-300 text-xs flex items-start gap-2 rounded-xl"
          >
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            <span>{changeStatus.error}</span>
          </motion.div>
        )}

        {changeStatus.success && (
          <motion.div 
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-3 bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs flex items-start gap-2 rounded-xl"
          >
            <Check size={14} className="shrink-0 mt-0.5" />
            <span>{changeStatus.message} <strong>(Render 무료 플랜에서도 유지하려면 Render 환경변수에 ADMIN_PASSWORD를 함께 등록하세요.)</strong></span>
          </motion.div>
        )}
      </div>

      {/* Analytics & Search Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Most Clicked Features */}
        <div className="bg-[#0B1426] border border-border-dark p-5 sm:p-6 rounded-2xl space-y-4">
          <div className="border-b border-white/5 pb-3">
            <h4 className="text-xs font-bold text-neon flex items-center gap-1.5">
              <Compass size={14} /> 인기 기능 분석 순위
            </h4>
          </div>
          {sortedFeatures.length === 0 ? (
            <p className="text-xs text-text-light/35 italic py-6 text-center">수집된 분석 요청 기록이 아직 없습니다.</p>
          ) : (
            <div className="space-y-3.5">
              {sortedFeatures.map(([feature, count], idx) => {
                const maxCount = sortedFeatures[0][1];
                const pct = maxCount > 0 ? (count / maxCount) * 100 : 0;
                return (
                  <div key={feature} className="space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-text-light/80 truncate max-w-[200px] font-semibold">
                        {idx + 1}. {feature}
                      </span>
                      <span className="text-neon font-bold font-mono tabular-nums">{count}회</span>
                    </div>
                    <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-neon transition-all duration-500 rounded-full" 
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Browser & Referrer Insights */}
        <div className="bg-[#0B1426] border border-border-dark p-5 sm:p-6 rounded-2xl space-y-4 lg:col-span-2">
          <div className="border-b border-white/5 pb-3">
            <h4 className="text-xs font-bold text-blue-400 flex items-center gap-1.5">
              <Terminal size={14} /> 실시간 런타임 환경 &amp; 유입 출처
            </h4>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <span className="text-[11px] text-text-light/50 font-bold block">최근 유입 Referrers</span>
              <ul className="space-y-2 text-xs">
                {logs.slice(0, 5).map((log, idx) => (
                  <li key={idx} className="flex justify-between items-center bg-[#070D19] px-3 py-2 border border-border-dark/60 rounded-xl">
                    <span className="text-text-light/75 truncate max-w-[200px]">{log.referrer || 'Direct'}</span>
                    <span className="text-[10px] text-text-light/40 font-mono tabular-nums">{formatTime(log.timestamp).split(' ')[3]}</span>
                  </li>
                ))}
                {logs.length === 0 && (
                  <li className="text-xs text-text-light/35 italic">인입 기록 없음</li>
                )}
              </ul>
            </div>

            <div className="space-y-3">
              <span className="text-[11px] text-text-light/50 font-bold block">마지막 인입 환경 (UserAgent)</span>
              <ul className="space-y-2 text-xs">
                {logs.slice(0, 5).map((log, idx) => (
                  <li key={idx} className="flex gap-2 items-center bg-[#070D19] px-3 py-2 border border-border-dark/60 rounded-xl">
                    <Monitor size={12} className="text-neon shrink-0" />
                    <span className="text-text-light/75 truncate font-mono text-[10px]">{log.userAgent}</span>
                  </li>
                ))}
                {logs.length === 0 && (
                  <li className="text-xs text-text-light/35 italic">인입 기록 없음</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Main Logs Feed */}
      <div className="bg-[#0B1426] border border-border-dark rounded-2xl overflow-hidden space-y-4 p-5 sm:p-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-3 border-b border-white/5">
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <Activity className="text-neon" size={15} />
            실시간 방문 및 분석 히스토리 피드
          </h4>

          {/* Search bar */}
          <div className="relative w-full md:w-72">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="IP, 국가, 도시, 기능으로 검색..."
              className="w-full bg-[#070D19] border border-border-dark focus:border-neon pl-9 pr-3 py-2 text-xs text-white placeholder:text-text-light/30 outline-none rounded-xl"
            />
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-light/40" />
          </div>
        </div>

        {/* Live log entries */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-text-light/75 border-collapse">
            <thead>
              <tr className="border-b border-white/5 text-[11px] font-bold text-text-light/45 bg-white/[0.02]">
                <th className="py-3 px-4">접속 시간</th>
                <th className="py-3 px-4">네트워크 주소 (IP)</th>
                <th className="py-3 px-4">위치 (국가/도시)</th>
                <th className="py-3 px-4">이동 / 활성 이벤트</th>
                <th className="py-3 px-4 max-w-[200px] truncate">유입 소스 및 환경</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredLogs.map((log) => {
                const isApiCall = log.featureAccess.includes('분석 요청 수행');
                return (
                  <tr key={log.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-4 font-mono tabular-nums text-[11px] text-text-light/55 flex items-center gap-1.5 whitespace-nowrap">
                      <Clock size={11} className="text-text-light/35" />
                      {formatTime(log.timestamp)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[11px] font-bold text-text-light/85">
                      {log.ip}
                    </td>
                    <td className="py-3 px-4">
                      {log.country === 'API Node' ? (
                        <span className="text-[10px] px-2 py-0.5 bg-neon/15 text-neon font-bold font-mono border border-neon/25 rounded-lg">
                          API CORE
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-[11px] text-text-light/75">
                          <MapPin size={11} className="text-blue-400" />
                          {formatVisitPlace(log)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold rounded-lg ${
                        isApiCall 
                          ? 'bg-neon/15 text-neon border border-neon/25' 
                          : 'bg-[#070D19] text-text-light/80 border border-border-dark'
                      }`}>
                        {isApiCall ? <Cpu size={10} /> : <Compass size={10} />}
                        {log.featureAccess}
                      </span>
                      {log.isInternal ? (
                        <span className="ml-1 inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold rounded-md bg-white/10 text-text-light/70 border border-white/10">
                          관리자·점검
                        </span>
                      ) : null}
                    </td>
                    <td className="py-3 px-4 max-w-[200px] truncate text-[10px] text-text-light/45 font-mono">
                      Ref: {log.referrer} | {log.userAgent}
                    </td>
                  </tr>
                );
              })}

              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-text-light/35 italic">
                    조회 조건에 만족하는 로그 이력이 존재하지 않습니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
