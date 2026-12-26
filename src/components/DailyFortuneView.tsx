import { useState, useEffect, useCallback } from 'react';
import {
  Sun,
  Heart,
  Sparkles,
  Compass,
  Clock,
  Palette,
  ArrowRight,
  RefreshCw,
  UserCheck,
  Crown,
  Share2,
  Download,
  Copy,
  Check,
  MessageCircle
} from 'lucide-react';
import { openUpgradeCheckout } from '../utils/membershipClient';
import PaidDeepDiveTeaser from './PaidDeepDiveTeaser';
import Trial2027Banner from './Trial2027Banner';
import { buildFeatureShareUrl, copyTextToClipboard, shareContentToKakaoOrClipboard } from '../utils/shareClient';
import { drawShareCardQr, SHARE_CARD_SITE_LABEL } from '../utils/shareCardQr';

interface BirthInput {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  unknownHour: boolean;
  isSolar: boolean;
  isLeapMonth: boolean;
  isMale: boolean;
}

interface DailyFortuneViewProps {
  onOpenFullSaju?: () => void;
  initialTab?: 'daily' | 'compat';
}

const STORAGE_KEY = 'any1_saved_birth_profile';

const DEFAULT_BIRTH: BirthInput = {
  year: 1990,
  month: 5,
  day: 15,
  hour: 14,
  minute: 0,
  unknownHour: false,
  isSolar: true,
  isLeapMonth: false,
  isMale: true
};

const DEFAULT_PARTNER: BirthInput = {
  year: 1992,
  month: 8,
  day: 20,
  hour: 10,
  minute: 0,
  unknownHour: true,
  isSolar: true,
  isLeapMonth: false,
  isMale: false
};

function parseSajuHourString(rawHour: string | null): { unknownHour: boolean; hour: number; minute: number } {
  if (!rawHour) return { unknownHour: false, hour: 12, minute: 0 };
  if (rawHour === 'unknown') return { unknownHour: true, hour: 12, minute: 0 };
  if (rawHour.includes(':')) {
    const [hStr, mStr] = rawHour.split(':');
    return {
      unknownHour: false,
      hour: Math.min(23, Math.max(0, parseInt(hStr, 10) || 0)),
      minute: Math.min(59, Math.max(0, parseInt(mStr, 10) || 0))
    };
  }
  return {
    unknownHour: false,
    hour: Math.min(23, Math.max(0, parseInt(rawHour, 10) || 12)),
    minute: 0
  };
}

function formatSajuHourString(b: BirthInput): string {
  if (b.unknownHour) return 'unknown';
  const snappedMin = Math.floor(b.minute / 10) * 10;
  return `${String(b.hour).padStart(2, '0')}:${String(snappedMin).padStart(2, '0')}`;
}

function loadSyncedBirth(): BirthInput {
  try {
    // Prefer any1_saju_* if present so Daily Fortune and Full Saju are always 100% identical
    const sajuY = localStorage.getItem('any1_saju_year');
    const sajuM = localStorage.getItem('any1_saju_month');
    const sajuD = localStorage.getItem('any1_saju_day');
    if (sajuY && sajuM && sajuD) {
      const hInfo = parseSajuHourString(localStorage.getItem('any1_saju_hour'));
      const cal = localStorage.getItem('any1_saju_calendar') || 'solar';
      const gen = localStorage.getItem('any1_saju_gender') || 'male';
      const leap = localStorage.getItem('any1_saju_leap') === 'true';
      return {
        year: parseInt(sajuY, 10) || 1990,
        month: parseInt(sajuM, 10) || 1,
        day: parseInt(sajuD, 10) || 1,
        hour: hInfo.hour,
        minute: hInfo.minute,
        unknownHour: hInfo.unknownHour,
        isSolar: cal !== 'lunar',
        isLeapMonth: cal === 'lunar' && leap,
        isMale: gen !== 'female'
      };
    }

    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return { ...DEFAULT_BIRTH, ...JSON.parse(saved) };
  } catch {}
  return DEFAULT_BIRTH;
}

function hasSavedBirthProfile(): boolean {
  try {
    if (localStorage.getItem(STORAGE_KEY)) return true;
    return Boolean(
      localStorage.getItem('any1_saju_year') &&
        localStorage.getItem('any1_saju_month') &&
        localStorage.getItem('any1_saju_day')
    );
  } catch {
    return false;
  }
}

function syncBirthToStorage(b: BirthInput) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(b));
    localStorage.setItem('any1_saju_year', String(b.year));
    localStorage.setItem('any1_saju_month', String(b.month));
    localStorage.setItem('any1_saju_day', String(b.day));
    localStorage.setItem('any1_saju_hour', formatSajuHourString(b));
    localStorage.setItem('any1_saju_calendar', b.isSolar ? 'solar' : 'lunar');
    localStorage.setItem('any1_saju_leap', String(!b.isSolar && b.isLeapMonth));
    localStorage.setItem('any1_saju_gender', b.isMale ? 'male' : 'female');
    localStorage.setItem('any1_saju_inputMode', 'date');
  } catch {}
}

const TIME_OPTIONS = Array.from({ length: 144 }, (_, i) => {
  const h = Math.floor(i / 6);
  const m = (i % 6) * 10;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
});

interface BirthSelectCardProps {
  label: string;
  value: BirthInput;
  onChange: (next: BirthInput) => void;
}

function BirthSelectCard({ label, value, onChange }: BirthSelectCardProps) {
  const selectedTimeValue = formatSajuHourString(value);

  return (
    <div className="bg-bg-dark/80 border border-border-dark rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-black text-neon tracking-wider">{label}</span>
        <div className="flex items-center gap-1.5 bg-white/5 p-1 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => onChange({ ...value, isMale: true })}
            className={`px-3 py-1 text-[11px] font-bold rounded cursor-pointer transition-colors ${
              value.isMale ? 'bg-neon text-bg-dark' : 'text-text-light/50 hover:text-white'
            }`}
          >
            남성
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...value, isMale: false })}
            className={`px-3 py-1 text-[11px] font-bold rounded cursor-pointer transition-colors ${
              !value.isMale ? 'bg-neon text-bg-dark' : 'text-text-light/50 hover:text-white'
            }`}
          >
            여성
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-[10px] text-text-light/50 font-bold mb-1">출생년도</label>
          <select
            value={value.year}
            onChange={(e) => onChange({ ...value, year: parseInt(e.target.value, 10) })}
            className="w-full bg-[#070D19] border border-border-dark px-3 py-2.5 rounded-xl text-sm text-white font-bold outline-none focus:border-neon"
          >
            {Array.from({ length: 107 }, (_, i) => 2026 - i).map((y) => (
              <option key={y} value={y}>{y}년</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] text-text-light/50 font-bold mb-1">월</label>
          <select
            value={value.month}
            onChange={(e) => onChange({ ...value, month: parseInt(e.target.value, 10) })}
            className="w-full bg-[#070D19] border border-border-dark px-3 py-2.5 rounded-xl text-sm text-white font-bold outline-none focus:border-neon"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>{m}월</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] text-text-light/50 font-bold mb-1">일</label>
          <select
            value={value.day}
            onChange={(e) => onChange({ ...value, day: parseInt(e.target.value, 10) })}
            className="w-full bg-[#070D19] border border-border-dark px-3 py-2.5 rounded-xl text-sm text-white font-bold outline-none focus:border-neon"
          >
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>{d}일</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] text-text-light/50 font-bold mb-1">태어난 시간</label>
          <select
            value={selectedTimeValue}
            onChange={(e) => {
              const v = e.target.value;
              if (v === 'unknown') {
                onChange({ ...value, unknownHour: true });
              } else {
                const [hStr, mStr] = v.split(':');
                onChange({
                  ...value,
                  unknownHour: false,
                  hour: parseInt(hStr, 10),
                  minute: parseInt(mStr, 10)
                });
              }
            }}
            className="w-full bg-[#070D19] border border-border-dark px-3 py-2.5 rounded-xl text-sm text-white font-bold outline-none focus:border-neon"
          >
            <option value="unknown">시간 모름 (三柱)</option>
            {TIME_OPTIONS.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <div className="flex items-center gap-1.5 bg-white/5 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => onChange({ ...value, isSolar: true, isLeapMonth: false })}
            className={`px-3 py-1 text-[11px] font-bold rounded cursor-pointer ${
              value.isSolar ? 'bg-neon text-bg-dark' : 'text-text-light/50 hover:text-white'
            }`}
          >
            양력
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...value, isSolar: false })}
            className={`px-3 py-1 text-[11px] font-bold rounded cursor-pointer ${
              !value.isSolar ? 'bg-neon text-bg-dark' : 'text-text-light/50 hover:text-white'
            }`}
          >
            음력
          </button>
        </div>

        {!value.isSolar && (
          <label className="flex items-center gap-1.5 text-xs text-text-light/80 cursor-pointer">
            <input
              type="checkbox"
              checked={value.isLeapMonth}
              onChange={(e) => onChange({ ...value, isLeapMonth: e.target.checked })}
              className="accent-neon"
            />
            윤달
          </label>
        )}
      </div>
    </div>
  );
}

export default function DailyFortuneView({
  onOpenFullSaju,
  initialTab = 'daily'
}: DailyFortuneViewProps) {
  const [activeTab, setActiveTab] = useState<'daily' | 'compat'>(initialTab);
  const [birth, setBirth] = useState<BirthInput>(() => loadSyncedBirth());
  const [partner, setPartner] = useState<BirthInput>(DEFAULT_PARTNER);
  // 생년월일을 저장한 적 없는 방문자(처음 온 지인 등)에게는 예시 기준임을 알려줍니다.
  const [isSampleProfile, setIsSampleProfile] = useState<boolean>(() => !hasSavedBirthProfile());

  const [dailyData, setDailyData] = useState<any>(null);
  const [compatData, setCompatData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [shareNotice, setShareNotice] = useState('');
  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState('');
  const [sharingCard, setSharingCard] = useState(false);

  // 상대방 생년월일이 아직 예시값 그대로인지 확인합니다(지인이 공유 링크로 들어온 경우 혼동 방지).
  const isExamplePartner =
    partner.year === DEFAULT_PARTNER.year &&
    partner.month === DEFAULT_PARTNER.month &&
    partner.day === DEFAULT_PARTNER.day &&
    partner.hour === DEFAULT_PARTNER.hour &&
    partner.minute === DEFAULT_PARTNER.minute &&
    partner.unknownHour === DEFAULT_PARTNER.unknownHour;

  const fetchDailyFortune = async (target: BirthInput, saveProfile = true) => {
    setLoading(true);
    setError('');
    try {
      if (saveProfile) {
        syncBirthToStorage(target);
        setIsSampleProfile(false);
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 2500);
      }
      const res = await fetch('/api/fortune/daily', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(target)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || '운세 조회 실패');
      }
      setDailyData(data);
    } catch (err: any) {
      setError(err.message || '오늘의 운세를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const fetchCompatibility = useCallback(async (fromUser = false) => {
    if (fromUser) setIsSampleProfile(false);
    syncBirthToStorage(birth);
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/fortune/compatibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personA: birth, personB: partner })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || '궁합 조회 실패');
      }
      setCompatData(data);
    } catch (err: any) {
      setError(err.message || '궁합 분석을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [birth, partner]);

  useEffect(() => {
    fetchDailyFortune(birth, false);
    if (initialTab === 'compat') {
      fetchCompatibility();
    }
  }, []);

  useEffect(() => {
    setActiveTab(initialTab);
    if (initialTab === 'compat' && !compatData) {
      fetchCompatibility();
    }
  }, [initialTab]);

  const showShareFeedback = (msg: string) => {
    setShareNotice(msg);
    setTimeout(() => setShareNotice(''), 4000);
  };

  // 공유 링크는 앱이 바로 열 수 있는 기능 링크(?feature=...)를 쓰고, ref=share 로 지인 유입을 구분합니다.
  const dailyShareUrl = buildFeatureShareUrl('daily-fortune');
  const compatShareUrl = buildFeatureShareUrl('daily-fortune', { tab: 'compat' });

  const shortenText = (raw: string, maxLength = 90) => {
    const clean = String(raw || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLength) return clean;
    const cut = clean.slice(0, maxLength);
    const sentenceEnd = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    if (sentenceEnd > 30) return cut.slice(0, sentenceEnd + 1).trim();
    return `${cut.trim()}…`;
  };

  const buildCompatShareText = (data: any) => {
    const tags = Array.isArray(data.chemistryTags)
      ? data.chemistryTags.slice(0, 3).map((t: string) => `#${t.replace(/\s+/g, '')}`).join(' ')
      : '';
    const summary = shortenText(data.summary, 110);
    return [
      `💛 [Any1 AI 사주 궁합] 우리 궁합 ${data.score}점 (${data.tierTitle})`,
      `• ${data.personA.dayPillar} ♥ ${data.personB.dayPillar}`,
      tags,
      summary,
      `👉 로그인 없이 무료로 우리 궁합 보기: ${compatShareUrl}`
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleCopyShareLink = async (url: string) => {
    const copied = await copyTextToClipboard(url);
    if (copied) {
      setCopiedLink(url);
      setTimeout(() => setCopiedLink(''), 2500);
      showShareFeedback('링크가 복사됐어요. 카톡 채팅창에 붙여넣으면 친구가 바로 열 수 있어요.');
      return;
    }
    showShareFeedback(`자동 복사가 안 됐어요. 아래 주소를 길게 눌러 복사해 주세요 → ${url}`);
  };

  const renderCompatCardBlob = async (data: any): Promise<Blob | null> => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 1140;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      // Background gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 900, 1140);
      bgGrad.addColorStop(0, '#070D19');
      bgGrad.addColorStop(0.55, '#0D1830');
      bgGrad.addColorStop(1, '#070D19');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 900, 1140);

      // Gold double frame
      ctx.strokeStyle = 'rgba(230, 194, 109, 0.75)';
      ctx.lineWidth = 4;
      ctx.strokeRect(36, 36, 828, 1068);
      ctx.strokeStyle = 'rgba(230, 194, 109, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(52, 52, 796, 1036);

      // Top brand badge
      ctx.fillStyle = '#E6C26D';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ANY1 AI · 천문 만세력 2인 사주 궁합', 450, 106);

      ctx.fillStyle = '#F9A8D4';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText('우리 궁합, 몇 점일까?', 450, 160);

      // Score circle glow
      ctx.beginPath();
      ctx.arc(450, 320, 120, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(244, 114, 182, 0.12)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(230, 194, 109, 0.8)';
      ctx.stroke();

      ctx.fillStyle = '#E6C26D';
      ctx.font = '900 104px sans-serif';
      ctx.fillText(`${data.score}점`, 450, 346);

      ctx.fillStyle = '#FFFFFF';
      let tierFontSize = 32;
      ctx.font = `bold ${tierFontSize}px sans-serif`;
      const tierText = String(data.tierTitle || '');
      while (tierFontSize > 18 && ctx.measureText(tierText).width > 740) {
        tierFontSize -= 2;
        ctx.font = `bold ${tierFontSize}px sans-serif`;
      }
      ctx.fillText(tierText, 450, 494);

      // Two pillar boxes
      const drawPillarBox = (x: number, title: string, pillar: string, sub: string) => {
        ctx.fillStyle = 'rgba(11, 20, 38, 0.9)';
        ctx.fillRect(x, 528, 360, 122);
        ctx.strokeStyle = 'rgba(230, 194, 109, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, 528, 360, 122);

        ctx.fillStyle = '#E6C26D';
        ctx.font = 'bold 19px sans-serif';
        ctx.fillText(title, x + 180, 565);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 29px sans-serif';
        ctx.fillText(pillar, x + 180, 606);

        ctx.fillStyle = 'rgba(226, 232, 240, 0.7)';
        ctx.font = '16px sans-serif';
        ctx.fillText(sub, x + 180, 636);
      };

      drawPillarBox(72, '첫 번째 분 일주', data.personA.dayPillar, data.personA.solarDate);
      drawPillarBox(468, '두 번째 분 일주', data.personB.dayPillar, data.personB.solarDate);

      // Chemistry tags (첫 번째 태그 한 줄만, 넘치면 말줄임 대신 잘라서 표시)
      const tagSource = Array.isArray(data.chemistryTags) ? data.chemistryTags : [];
      let tagsText = tagSource.length ? `♥ ${tagSource[0]}` : '';
      ctx.font = 'bold 22px sans-serif';
      while (tagsText && ctx.measureText(tagsText).width > 740) {
        tagsText = `${tagsText.slice(0, -2)}…`;
      }
      ctx.fillStyle = '#F9A8D4';
      ctx.fillText(tagsText, 450, 682);

      // Wrapped summary
      ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
      ctx.font = '23px sans-serif';
      const summary = String(data.summary || '');
      const maxWidth = 740;
      const lines: string[] = [];
      let currentLine = '';
      for (const char of summary) {
        const test = currentLine + char;
        if (ctx.measureText(test).width > maxWidth) {
          lines.push(currentLine);
          currentLine = char;
        } else {
          currentLine = test;
        }
      }
      if (currentLine) lines.push(currentLine);
      lines.slice(0, 4).forEach((line, idx) => {
        ctx.fillText(line, 450, 730 + idx * 34);
      });

      // Divider above the traffic bar
      ctx.strokeStyle = 'rgba(230, 194, 109, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(84, 878);
      ctx.lineTo(816, 878);
      ctx.stroke();

      // Address + QR bar: image forward에 대비한 유입 장치
      drawShareCardQr(ctx, 84, 902, 152);

      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.font = 'bold 19px sans-serif';
      ctx.fillText('휴대폰 카메라로 QR을 비추면 바로 열려요', 262, 932);

      ctx.fillStyle = '#E6C26D';
      ctx.font = '900 46px sans-serif';
      ctx.fillText(SHARE_CARD_SITE_LABEL, 262, 984);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText('로그인 없이 무료로 우리 궁합 다시 보기', 262, 1018);

      ctx.fillStyle = 'rgba(230, 194, 109, 0.65)';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText('카카오톡 공유 결과 카드 · ANY1 AI', 262, 1058);

      ctx.textAlign = 'center';
      return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    } catch {
      return null;
    }
  };

  const handleDownloadCompatCard = async () => {
    if (!compatData) return;
    setSharingCard(true);
    try {
      const blob = await renderCompatCardBlob(compatData);
      if (!blob) {
        showShareFeedback('결과 카드 이미지 생성에 실패했습니다.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ANY1_궁합결과카드_${compatData.score}점.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showShareFeedback(`궁합 결과 카드(${compatData.score}점) 이미지가 저장되었습니다!`);
    } finally {
      setSharingCard(false);
    }
  };

  const handleCopyCompatText = async () => {
    if (!compatData) return;
    const text = buildCompatShareText(compatData);
    const copied = await copyTextToClipboard(text);
    if (!copied) {
      showShareFeedback('자동 복사가 안 됐어요. 아래 링크를 길게 눌러 복사해 주세요 → ' + compatShareUrl);
      return;
    }
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2500);
    showShareFeedback('궁합 결과 문구와 링크가 복사됐어요! 카톡 채팅창에 붙여넣기 하세요.');
  };

  const handleKakaoShareCompat = async () => {
    if (!compatData) return;
    setSharingCard(true);
    const shareText = buildCompatShareText(compatData);
    try {
      const blob = await renderCompatCardBlob(compatData);
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        if (blob) {
          const file = new File([blob], `ANY1_궁합결과카드_${compatData.score}점.png`, {
            type: 'image/png'
          });
          const canShareFiles =
            typeof (navigator as any).canShare === 'function' &&
            (navigator as any).canShare({ files: [file] });
          if (canShareFiles) {
            await navigator.share({
              title: `우리 궁합 ${compatData.score}점 · ${compatData.tierTitle}`,
              text: shareText,
              files: [file]
            });
            showShareFeedback('공유 창이 열렸습니다. 카카오톡을 선택해 카드를 보내보세요!');
            return;
          }
        }
        await navigator.share({
          title: `우리 궁합 ${compatData.score}점 · ${compatData.tierTitle}`,
          text: shareText,
          url: compatShareUrl
        });
        showShareFeedback('공유 창이 열렸습니다. 카카오톡을 선택해 결과를 보내보세요!');
        return;
      }

      // Desktop / iframe fallback: copy text + download PNG card
      await copyTextToClipboard(shareText);
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ANY1_궁합결과카드_${compatData.score}점.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }
      showShareFeedback(
        '공유 문구 복사 + 결과 카드 이미지(PNG) 저장 완료! 카카오톡 채팅창에 바로 올려 공유하세요.'
      );
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        const copied = await copyTextToClipboard(shareText);
        showShareFeedback(
          copied
            ? '카톡 공유 문구가 복사되었습니다! 카카오톡에 붙여넣기 하세요.'
            : `자동 복사가 안 됐어요. 아래 링크를 길게 눌러 복사해 주세요 → ${compatShareUrl}`
        );
      }
    } finally {
      setSharingCard(false);
    }
  };

  const handleShareDailyFortune = async () => {
    if (!dailyData) return;
    const total = dailyData.fortune?.scores?.total;
    const text = [
      `✨ [Any1 AI 오늘의 운세] ${dailyData.today.dateLabel}`,
      `종합 ${total}점 · ${dailyData.fortune.headline}`,
      shortenText(dailyData.fortune.summary, 100),
      `👉 로그인 없이 무료로 내 오늘의 운세 보기: ${dailyShareUrl}`
    ]
      .filter(Boolean)
      .join('\n');

    const outcome = await shareContentToKakaoOrClipboard({
      title: `오늘의 운세 ${total}점 | Any1 AI`,
      text,
      url: dailyShareUrl
    });

    if (outcome === 'shared') {
      showShareFeedback('공유 창이 열렸어요. 카카오톡에서 보낼 친구를 고르면 끝!');
    } else if (outcome === 'copied') {
      showShareFeedback('운세 문구와 링크가 복사됐어요! 카톡 채팅창에 붙여넣기 하세요.');
    } else if (outcome === 'failed') {
      showShareFeedback(`자동 복사가 안 됐어요. 아래 링크를 길게 눌러 복사해 주세요 → ${dailyShareUrl}`);
    }
  };

  const handleJumpToFullSaju = () => {
    syncBirthToStorage(birth);
    sessionStorage.removeItem('any1_saju_data');
    sessionStorage.removeItem('any1_saju_response');
    sessionStorage.removeItem('any1_saju_key');
    onOpenFullSaju?.();
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border-dark pb-6">
        <div>
          <span className="text-[11px] font-bold text-neon tracking-widest uppercase block mb-1">
            DAILY SAJU &amp; COMPATIBILITY
          </span>
          <h2 className="text-2xl sm:text-3xl font-black text-white">
            오늘의 운세 &amp; 2인 사주 궁합
          </h2>
          <p className="text-xs sm:text-sm text-text-light/60 mt-1">
            정밀 사주보기와 동일한 천문 만세력으로 사주팔자와 오늘의 운세를 계산합니다.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-[#091121] border border-border-dark p-1.5 rounded-2xl self-start shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('daily')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'daily'
                ? 'bg-neon text-bg-dark shadow-sm'
                : 'text-text-light/65 hover:text-white hover:bg-[#0B1426]'
            }`}
          >
            <Sun size={14} className="shrink-0" />
            <span>오늘의 내 운세</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('compat');
              if (!compatData) fetchCompatibility();
            }}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'compat'
                ? 'bg-neon text-bg-dark shadow-sm'
                : 'text-text-light/65 hover:text-white hover:bg-[#0B1426]'
            }`}
          >
            <Heart size={14} className="shrink-0" />
            <span>2인 사주 궁합</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-bold">
          {error}
        </div>
      )}

      {activeTab === 'daily' ? (
        <div className="space-y-6">
          {/* Input Card */}
          <div className="bg-[#0B1426] border border-border-dark rounded-2xl p-5 sm:p-6 space-y-4">
            <BirthSelectCard
              label="내 생년월일시 (정밀 사주보기와 자동 연동)"
              value={birth}
              onChange={(next) => {
                setBirth(next);
                syncBirthToStorage(next);
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-text-light/55 flex items-center gap-2">
                {savedNotice && (
                  <span className="text-emerald-400 font-bold flex items-center gap-1">
                    <UserCheck size={14} /> 저장 완료! 정밀 사주보기에도 동일하게 반영됩니다.
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => fetchDailyFortune(birth, true)}
                disabled={loading}
                className="px-6 py-3 bg-neon hover:bg-[#f2d488] text-bg-dark font-extrabold text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                내 정보 저장 &amp; 오늘 운세 보기
              </button>
            </div>
          </div>

          {/* Daily Result */}
          {dailyData && (
            <div className="space-y-5">
              {isSampleProfile && (
                <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-[11px] sm:text-xs font-bold text-amber-200 leading-relaxed">
                  지금은 예시 생년월일({birth.year}년 {birth.month}월 {birth.day}일) 기준으로 보여드리고 있어요.
                  위에서 <span className="text-white">내 생년월일</span>을 넣고 ‘내 정보 저장 &amp; 오늘 운세 보기’를 누르면 바로 내 운세로 바뀝니다.
                </div>
              )}
              {/* My Exact 4 Pillars Verification Bar (Matches Full Saju 100%) */}
              <div className="bg-[#0B1426] border border-border-dark rounded-2xl p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-bold text-white">내 사주명식 4주 팔자 확인</span>
                  <span className="text-[11px] text-text-light/60 font-mono">
                    {dailyData.userSaju.solarDate} / {dailyData.userSaju.lunarDate}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2 text-center">
                  {[
                    { title: '시주', val: dailyData.userSaju.hourPillar },
                    { title: '일주 (나)', val: dailyData.userSaju.dayPillar, highlight: true },
                    { title: '월주', val: dailyData.userSaju.monthPillar },
                    { title: '년주', val: dailyData.userSaju.yearPillar }
                  ].map((p) => (
                    <div
                      key={p.title}
                      className={`p-2.5 rounded-xl border ${
                        p.highlight
                          ? 'bg-neon/10 border-neon/40 text-neon'
                          : 'bg-[#070D19] border-border-dark text-white'
                      }`}
                    >
                      <span className="text-[10px] text-text-light/55 block mb-0.5">{p.title}</span>
                      <span className="text-sm sm:text-base font-extrabold">{p.val}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Top Today Iljin Summary */}
              <div className="bg-[#0B1426] border border-neon/35 rounded-2xl p-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className="px-2.5 py-1 rounded-lg bg-neon/15 text-neon border border-neon/30 text-[11px] font-bold">
                        {dailyData.today.dateLabel} · {dailyData.today.iljinHanja} ({dailyData.today.iljinKorean})
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-[#070D19] border border-border-dark text-text-light/75 text-[11px] font-semibold">
                        오늘의 십성: {dailyData.fortune.todayTenGod} · {dailyData.fortune.todayUnseong}
                      </span>
                    </div>
                    <h3 className="text-xl sm:text-2xl font-extrabold text-white">
                      {dailyData.fortune.headline}
                    </h3>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 bg-[#070D19] border border-neon/35 px-5 py-3 rounded-2xl">
                    <div className="text-right">
                      <span className="text-[10px] text-text-light/55 block">오늘 종합 운세</span>
                      <span className="text-3xl font-black text-neon font-mono tabular-nums">
                        {dailyData.fortune.scores.total}
                        <span className="text-sm text-text-light/50 ml-0.5 font-sans">점</span>
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-text-light/85 leading-relaxed pt-4">
                  {dailyData.fortune.summary}
                </p>

                {dailyData.fortune.relationTags?.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-4">
                    {dailyData.fortune.relationTags.map((tag: string, i: number) => (
                      <span
                        key={i}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-neon/10 border border-neon/30 text-neon font-bold"
                      >
                        ✦ {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Score Bars */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: '재물운', score: dailyData.fortune.scores.wealth, color: 'bg-amber-400' },
                  { label: '애정·대인운', score: dailyData.fortune.scores.love, color: 'bg-pink-400' },
                  { label: '직장·학업운', score: dailyData.fortune.scores.work, color: 'bg-sky-400' },
                  { label: '컨디션·건강', score: dailyData.fortune.scores.health, color: 'bg-emerald-400' }
                ].map((item) => (
                  <div key={item.label} className="bg-[#0B1426] border border-border-dark rounded-2xl p-4">
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="text-text-light/75 font-bold">{item.label}</span>
                      <span className="text-white font-black font-mono tabular-nums">{item.score}점</span>
                    </div>
                    <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
                      <div className={`h-full ${item.color} rounded-full`} style={{ width: `${item.score}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Detail Advice & Lucky Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#0B1426] border border-border-dark rounded-2xl p-5 space-y-3">
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <Sparkles size={15} className="text-neon" /> 영역별 오늘의 행동 가이드
                  </h4>
                  <div className="space-y-2.5 text-xs text-text-light/80 leading-relaxed">
                    <p><strong className="text-amber-300">💰 재물:</strong> {dailyData.fortune.details.wealth}</p>
                    <p><strong className="text-pink-300">💬 애정·대인:</strong> {dailyData.fortune.details.love}</p>
                    <p><strong className="text-sky-300">💼 일·학업:</strong> {dailyData.fortune.details.work}</p>
                  </div>
                </div>

                <div className="bg-[#0B1426] border border-border-dark rounded-2xl p-5 space-y-3">
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <Compass size={15} className="text-emerald-400" /> 내 사주({dailyData.userSaju.dayPillar}) 개운 포인트
                  </h4>
                  <div className="grid grid-cols-1 gap-2 text-xs text-text-light/80">
                    <div className="flex items-center gap-2 bg-[#070D19] p-2.5 rounded-xl border border-border-dark/80">
                      <Palette size={14} className="text-neon shrink-0" />
                      <span>행운의 색상: <strong className="text-white">{dailyData.fortune.lucky.color}</strong></span>
                    </div>
                    <div className="flex items-center gap-2 bg-[#070D19] p-2.5 rounded-xl border border-border-dark/80">
                      <Compass size={14} className="text-emerald-400 shrink-0" />
                      <span>행운의 방위 / 숫자: <strong className="text-white">{dailyData.fortune.lucky.direction} · {dailyData.fortune.lucky.number}</strong></span>
                    </div>
                    <div className="flex items-center gap-2 bg-[#070D19] p-2.5 rounded-xl border border-border-dark/80">
                      <Clock size={14} className="text-amber-300 shrink-0" />
                      <span>오늘의 골든타임: <strong className="text-white">{dailyData.fortune.lucky.goldenHour}</strong></span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleShareDailyFortune}
                  className="px-4 py-2.5 rounded-xl bg-[#FEE500] hover:bg-[#f5dc00] text-[#191919] text-xs font-extrabold transition-all flex items-center gap-2 cursor-pointer shadow-sm min-h-[44px]"
                >
                  <MessageCircle size={14} />
                  <span>오늘의 운세 카톡 공유</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyShareLink(dailyShareUrl)}
                  className="px-4 py-2.5 rounded-xl bg-[#0B1426] border border-border-dark hover:border-white/30 text-white text-xs font-bold transition-all flex items-center gap-2 cursor-pointer min-h-[44px]"
                >
                  {copiedLink === dailyShareUrl ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                  <span>{copiedLink === dailyShareUrl ? '링크 복사됨' : '링크 복사'}</span>
                </button>
                {onOpenFullSaju && (
                  <button
                    type="button"
                    onClick={handleJumpToFullSaju}
                    className="px-4 py-2.5 rounded-xl border border-neon/40 text-neon hover:bg-neon hover:text-bg-dark text-xs font-extrabold transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <span>내 평생 100년 대운·삼재까지 정밀 사주보기로 이어서 보기</span>
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
              {shareNotice && activeTab === 'daily' && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/35 text-emerald-300 text-xs font-bold text-right">
                  {shareNotice}
                </div>
              )}

              {/* 2026-12-26: 무료 오늘의 운세 결과를 다 읽은 맨 끝 — 내 사주(일주·띠·부족한 기운)로 계산한
                  '2027 정미년 핵심 예고 잠금 카드 3칸' + 2,000원으로 잠금 해제하기 버튼
                  (버튼 클릭 시 SiteMembershipCheckoutModal 이 any1_2027_trial 선택 상태로 바로 열림) */}
              <Trial2027Banner featureLabel="2027 신년운세 체험권" dailySaju={dailyData.userSaju} />
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {(isSampleProfile || isExamplePartner) && (
            <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-[11px] sm:text-xs font-bold text-amber-200 leading-relaxed">
              {isExamplePartner
                ? '두 번째 사람(상대방) 생년월일이 예시(1992년 8월 20일)로 채워져 있어요. 아래에 상대방 생년월일을 넣고 다시 분석하면 우리 궁합으로 바뀝니다.'
                : '지금 보이는 궁합은 예시 생년월일로 계산한 결과예요. 아래에 두 사람 생년월일을 넣고 분석하면 우리 궁합으로 바뀝니다.'}{' '}
              <span className="text-amber-100/80">
                지인이 보낸 링크로 들어오셨다면 특히 확인해 주세요.
              </span>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <BirthSelectCard
              label="첫 번째 사람 (나)"
              value={birth}
              onChange={(next) => {
                setBirth(next);
                syncBirthToStorage(next);
              }}
            />
            <BirthSelectCard
              label="두 번째 사람 (상대방)"
              value={partner}
              onChange={setPartner}
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => fetchCompatibility(true)}
              disabled={loading}
              className="px-6 py-3 bg-neon hover:bg-[#f2d488] text-bg-dark font-extrabold text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Heart size={14} />
              두 사람 사주 궁합 분석하기
            </button>
          </div>

          {compatData && (
            <div className="space-y-5">
            <div className="bg-[#0B1426] border border-neon/35 rounded-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
                <div>
                  <span className="text-[11px] font-bold text-pink-300 block mb-1">
                    사주 오행·일주 정밀 궁합
                  </span>
                  <h3 className="text-xl sm:text-2xl font-black text-white">
                    {compatData.tierTitle}
                  </h3>
                </div>
                <div className="bg-[#070D19] border border-pink-400/40 px-5 py-3 rounded-2xl text-right shrink-0">
                  <span className="text-[10px] text-text-light/50 block">궁합 점수</span>
                  <span className="text-3xl font-black text-pink-300 font-mono tabular-nums">
                    {compatData.score}
                    <span className="text-sm text-text-light/50 ml-0.5">점</span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-[#070D19] border border-border-dark p-4 rounded-xl space-y-1">
                  <span className="text-neon font-bold block">첫 번째 분 일주: {compatData.personA.dayPillar}</span>
                  <span className="text-text-light/60 block">{compatData.personA.solarDate}</span>
                  <span className="text-text-light/80 block">보충하면 좋은 오행: {compatData.personA.missingElement}</span>
                </div>
                <div className="bg-[#070D19] border border-border-dark p-4 rounded-xl space-y-1">
                  <span className="text-pink-300 font-bold block">두 번째 분 일주: {compatData.personB.dayPillar}</span>
                  <span className="text-text-light/60 block">{compatData.personB.solarDate}</span>
                  <span className="text-text-light/80 block">보충하면 좋은 오행: {compatData.personB.missingElement}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {compatData.chemistryTags?.map((tag: string, i: number) => (
                  <span
                    key={i}
                    className="text-[11px] px-2.5 py-1 rounded-md bg-pink-500/10 border border-pink-400/30 text-pink-200 font-bold"
                  >
                    ♥ {tag}
                  </span>
                ))}
              </div>

              <div className="space-y-3 text-sm text-text-light/85 leading-relaxed">
                <p>{compatData.summary}</p>
                <p className="text-xs text-amber-200/90 bg-amber-500/10 border border-amber-500/20 p-3.5 rounded-xl">
                  💡 <strong>오래 잘 지내는 처방:</strong> {compatData.caution}
                </p>
              </div>

              {/* Interactive KakaoTalk Shareable Result Card */}
              <div className="rounded-2xl border border-[#E6C26D]/45 bg-gradient-to-br from-[#070D19] via-[#0E1A33] to-[#070D19] p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-pink-500/15 border border-pink-400/40 flex flex-col items-center justify-center shrink-0">
                      <span className="text-sm font-black text-[#E6C26D] tabular-nums leading-none">
                        {compatData.score}점
                      </span>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold text-[#E6C26D] flex items-center gap-1.5">
                        <Share2 size={12} />
                        <span>카톡 공유용 궁합 결과 카드</span>
                      </div>
                      <h4 className="text-sm sm:text-base font-black text-white mt-0.5">
                        {compatData.tierTitle} · {compatData.personA.dayPillar} ♥ {compatData.personB.dayPillar}
                      </h4>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-pink-200/90 bg-pink-500/10 border border-pink-400/30 px-3 py-1 rounded-lg self-start sm:self-center">
                    이미지 카드 + 카톡 전송 지원
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleKakaoShareCompat}
                    disabled={sharingCard}
                    className="flex-1 min-w-[190px] min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FEE500] hover:bg-[#f5dc00] text-[#191919] text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-60"
                  >
                    <MessageCircle size={16} />
                    <span>카카오톡 공유하기 ({compatData.score}점 카드)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCompatCard}
                    disabled={sharingCard}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0B1426] hover:bg-[#13213D] border border-[#E6C26D]/45 text-[#E6C26D] text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Download size={14} />
                    <span>결과 카드 이미지 저장</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyShareLink(compatShareUrl)}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0B1426] hover:bg-[#13213D] border border-border-dark hover:border-white/30 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedLink === compatShareUrl ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                    <span>{copiedLink === compatShareUrl ? '링크 복사됨' : '링크 복사'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyCompatText}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0B1426] hover:bg-[#13213D] border border-border-dark hover:border-white/30 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedText ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                    <span>{copiedText ? '문구 복사됨' : '공유 문구 복사'}</span>
                  </button>
                </div>

                {shareNotice && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/35 text-emerald-300 text-xs font-bold leading-relaxed">
                    {shareNotice}
                  </div>
                )}
              </div>
            </div>
            </div>
          )}
        </div>
      )}

      {/* 궁합 탭과, 오늘의 운세 결과가 아직 없을 때만 보여 주는 부족한 기운 유료 심층 풀이 잠금 미리보기.
          2026-12-26: 오늘의 운세 결과가 있으면 그 맨 끝의 Trial2027Banner(개인화 핵심 예고 잠금 카드)가
          같은 2,000원 체험권 역할을 하므로, 같은 2,000원 카드가 아래에 또 쌓이지 않게 여기서는 숨깁니다.
          - 이용권 사용 중·관리자에게는 카드가 스스로 숨겨집니다. */}
      {(activeTab !== 'daily' || !dailyData) && (
        <>
          <PaidDeepDiveTeaser variant="energy" autoHideForMembers featureLabel="오늘의 운세 & 궁합" />

          {/* Freemium to Paid Conversion Banner */}
          <div className="bg-gradient-to-r from-amber-500/10 via-neon/5 to-transparent border border-amber-400/35 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-black text-amber-300">
                <Crown size={15} />
                <span>오늘의 운세·궁합은 무상 기본 기능으로 언제나 무료입니다</span>
              </div>
              <p className="text-xs text-text-light/70 leading-relaxed">
                더 깊은 <strong>평생 정밀 사주 · AI 작명 · 관상 · 풍수 · AI 성우 낭독</strong> 기능은 전체 서비스 통합 2회 무료 체험 후 유료 이용권으로 무제한 전환할 수 있습니다.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openUpgradeCheckout('voluntary', '오늘의 운세 & 궁합')}
              className="px-4 py-2.5 bg-amber-400/20 hover:bg-amber-400 text-amber-200 hover:text-bg-dark border border-amber-400/50 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Crown size={14} />
              <span>유료 이용권 전환하기</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
