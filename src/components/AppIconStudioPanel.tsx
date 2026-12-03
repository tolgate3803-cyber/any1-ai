import React, { useRef, useState } from 'react';
import {
  Download,
  ImagePlus,
  Check,
  RotateCcw,
  Lock,
  Loader2,
  AlertCircle,
  Eye,
  EyeOff,
  CheckCircle2
} from 'lucide-react';
import { getStoredAdminToken, setStoredAdminToken } from '../utils/membershipClient';
import { bumpAppIconVersion, useAppIconVersion } from '../utils/iconVersion';

interface AppIconStudioPanelProps {
  compact?: boolean;
  isAdmin?: boolean;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const blobUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1500);
}

async function convertFileToSquare512DataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('이미지 파일을 읽을 수 없습니다.'));
      el.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('브라우저 캔버스 초기화에 실패했습니다.');
    }

    const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = Math.max(0, ((img.naturalWidth || img.width) - minSide) / 2);
    const sy = Math.max(0, ((img.naturalHeight || img.height) - minSide) / 2);

    ctx.clearRect(0, 0, 512, 512);
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 512, 512);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export default function AppIconStudioPanel({ compact = false }: AppIconStudioPanelProps) {
  const iconVersion = useAppIconVersion();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [downloadingKey, setDownloadingKey] = useState<'512' | '1024' | 'custom' | null>(null);
  const [downloadedKey, setDownloadedKey] = useState<'512' | '1024' | 'custom' | null>(null);

  const [customDataUrl, setCustomDataUrl] = useState<string>('');
  const [customFileName, setCustomFileName] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pendingAction, setPendingAction] = useState<'apply' | 'restore' | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleDownloadCurrent = async (size: '512' | '1024') => {
    setFeedback(null);
    setDownloadingKey(size);
    const filename = size === '1024' ? 'any1-app-icon-1024.png' : 'any1-app-icon-512.png';
    try {
      const res = await fetch(`/api/download/app-icon?size=${size}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('아이콘 파일을 받지 못했습니다.');
      const blob = await res.blob();
      triggerBlobDownload(blob, filename);
      setDownloadedKey(size);
      window.setTimeout(() => setDownloadedKey(null), 2200);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || '아이콘 다운로드 중 오류가 발생했습니다.'
      });
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFeedback(null);
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      setFeedback({ type: 'error', text: 'PNG, JPG, WEBP, GIF 그림 파일만 넣을 수 있습니다.' });
      return;
    }

    try {
      const normalized512 = await convertFileToSquare512DataUrl(file);
      setCustomDataUrl(normalized512);
      setCustomFileName(file.name);
      setShowAuthPrompt(false);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || '선택한 이미지를 변환하지 못했습니다.'
      });
    }
  };

  const handleDownloadCustom = async () => {
    if (!customDataUrl) return;
    setDownloadingKey('custom');
    try {
      const res = await fetch(customDataUrl);
      const blob = await res.blob();
      triggerBlobDownload(blob, 'custom-app-icon-512.png');
      setDownloadedKey('custom');
      window.setTimeout(() => setDownloadedKey(null), 2200);
    } catch {
      setFeedback({ type: 'error', text: '변환된 이미지 다운로드에 실패했습니다.' });
    } finally {
      setDownloadingKey(null);
    }
  };

  const openAdminPrompt = async (action: 'apply' | 'restore') => {
    setPendingAction(action);
    try {
      const res = await fetch('/api/admin/auth-status');
      const data = await res.json();
      setNeedsAdminSetup(Boolean(data?.needsSetup));
    } catch {
      setNeedsAdminSetup(false);
    }
    setShowAuthPrompt(true);
  };

  const submitServerIconUpdate = async (action: 'apply' | 'restore', explicitToken?: string) => {
    if (action === 'apply' && !customDataUrl) return;
    const token = explicitToken ?? getStoredAdminToken();
    if (!token) {
      await openAdminPrompt(action);
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/app-icon', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(
          action === 'restore'
            ? { restoreDefault: true }
            : { imageDataUrl: customDataUrl }
        )
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setStoredAdminToken(null);
        await openAdminPrompt(action);
        setFeedback({
          type: 'error',
          text: data?.error || '관리자 비밀번호를 입력해 주시면 사이트 전체 아이콘이 저장됩니다.'
        });
        return;
      }
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || '아이콘 저장에 실패했습니다.');
      }

      if (data.version) {
        bumpAppIconVersion(String(data.version));
      }
      setShowAuthPrompt(false);
      setAdminPassword('');
      setPendingAction(null);
      if (action === 'restore') {
        setCustomDataUrl('');
        setCustomFileName('');
      }
      setFeedback({
        type: 'success',
        text: data.message || '새 아이콘이 앱과 웹사이트 전체에 저장 적용되었습니다!'
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || '아이콘 저장 중 오류가 발생했습니다.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAuthAndApply = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwd = adminPassword.trim();
    if (!pwd) return;

    setSaving(true);
    setFeedback(null);
    try {
      const endpoint = needsAdminSetup ? '/api/admin/setup-password' : '/api/admin/verify';
      const payload = needsAdminSetup ? { newPassword: pwd } : { password: pwd };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.token) {
        throw new Error(data?.error || '관리자 인증에 실패했습니다.');
      }

      setStoredAdminToken(data.token);
      setNeedsAdminSetup(false);
      await submitServerIconUpdate(pendingAction || 'apply', data.token);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || '관리자 확인 중 오류가 발생했습니다.'
      });
      setSaving(false);
    }
  };

  return (
    <div className={`space-y-3.5 ${compact ? '' : 'text-sm'}`}>
      {/* 1. Direct Download Card */}
      <div className="p-4 rounded-xl bg-[#070D19] border border-neon/35 space-y-3">
        <div className="flex items-center gap-3.5">
          <img
            src={`/icon.png?v=${iconVersion}`}
            alt="현재 앱 아이콘"
            className="w-16 h-16 rounded-2xl border border-neon/50 shadow-[0_8px_22px_rgba(230,194,109,0.22)] object-cover shrink-0 bg-[#0B1426]"
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold text-neon mb-0.5">
              1. 이 아이콘 파일 바로 받기 (붙여넣기·저장용)
            </div>
            <p className="text-[11px] text-text-light/80 leading-relaxed">
              아래 버튼을 눌러 그림 파일(PNG)을 받은 뒤, 원하는 아이콘 칸에 그대로 넣어서 저장하세요.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={downloadingKey !== null}
            onClick={() => handleDownloadCurrent('512')}
            className="w-full py-2.5 px-3.5 rounded-xl bg-neon hover:bg-[#f2d488] text-bg-dark font-extrabold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {downloadingKey === '512' ? (
              <Loader2 size={14} className="animate-spin" />
            ) : downloadedKey === '512' ? (
              <Check size={14} />
            ) : (
              <Download size={14} />
            )}
            <span>{downloadedKey === '512' ? '저장 완료! (512px PNG)' : '앱 아이콘 다운로드 (512px)'}</span>
          </button>

          <button
            type="button"
            disabled={downloadingKey !== null}
            onClick={() => handleDownloadCurrent('1024')}
            className="w-full py-2.5 px-3.5 rounded-xl bg-[#0B1426] hover:bg-white/10 border border-neon/40 text-neon font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {downloadingKey === '1024' ? (
              <Loader2 size={14} className="animate-spin" />
            ) : downloadedKey === '1024' ? (
              <Check size={14} />
            ) : (
              <Download size={14} />
            )}
            <span>{downloadedKey === '1024' ? '저장 완료! (1024px)' : '고화질 1024px 다운로드'}</span>
          </button>
        </div>
      </div>

      {/* 2. Upload / Replace with Own Picture */}
      <div className="p-4 rounded-xl bg-[#070D19] border border-border-dark space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold text-white">
              2. 다른 그림으로 아이콘 직접 바꾸기
            </div>
            <p className="text-[11px] text-text-light/70 mt-0.5">
              내 폰·PC에 있는 그림을 고르면 정사각 아이콘(512px)으로 맞춰 바로 받거나 앱 아이콘으로 저장(관리자 인증)할 수 있습니다.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => submitServerIconUpdate('restore')}
            title="기본 정식 아이콘으로 되돌리기"
            className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#0B1426] hover:bg-white/10 border border-border-dark text-[11px] text-text-light/75 hover:text-neon font-semibold flex items-center gap-1 cursor-pointer transition-colors"
          >
            <RotateCcw size={12} />
            <span>기본 복원</span>
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full py-2.5 px-4 rounded-xl border border-dashed border-neon/45 bg-[#0B1426] hover:bg-neon/10 text-neon font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          <ImagePlus size={15} />
          <span>{customDataUrl ? `다른 그림 고르기 (${customFileName})` : '내 갤러리 / PC에서 그림 선택하기'}</span>
        </button>

        {customDataUrl && (
          <div className="p-3 rounded-xl bg-[#0B1426] border border-neon/30 space-y-3">
            <div className="flex items-center gap-3">
              <img
                src={customDataUrl}
                alt="선택한 새 아이콘 미리보기"
                className="w-14 h-14 rounded-2xl border border-neon/50 object-cover shrink-0 bg-[#070D19]"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-white truncate">
                  {customFileName || '선택한 아이콘'}
                </div>
                <div className="text-[11px] text-emerald-300 mt-0.5">
                  512×512 정사각 아이콘 규격으로 자동 맞춤 완료
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={downloadingKey !== null}
                onClick={handleDownloadCustom}
                className="py-2.5 px-3 rounded-xl bg-[#070D19] hover:bg-white/10 border border-border-dark text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                {downloadedKey === 'custom' ? <Check size={14} className="text-emerald-400" /> : <Download size={14} />}
                <span>{downloadedKey === 'custom' ? 'PNG 저장됨!' : '이 그림 PNG로 받기'}</span>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => submitServerIconUpdate('apply')}
                className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#070D19] font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                <span>{saving ? '저장 중...' : '앱 기본 아이콘으로 저장'}</span>
              </button>
            </div>
          </div>
        )}

        {showAuthPrompt && (
          <form
            onSubmit={handleAuthAndApply}
            className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/35 space-y-2.5"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Lock size={13} />
              <span>
                {needsAdminSetup
                  ? '최초 1회 관리자 비밀번호(6자 이상)를 설정하면 사이트 아이콘이 저장됩니다.'
                  : '웹·앱 기본 아이콘 변경을 위해 관리자 비밀번호를 입력해 주세요.'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder={needsAdminSetup ? '새 관리자 비밀번호 (6자 이상)' : '관리자 비밀번호 입력'}
                  className="w-full px-3 py-2 pr-9 rounded-lg bg-[#070D19] border border-border-dark text-xs text-white focus:outline-none focus:border-neon"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-light/50 hover:text-white cursor-pointer"
                  aria-label="비밀번호 보기 전환"
                >
                  {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              <button
                type="submit"
                disabled={saving || !adminPassword.trim()}
                className="px-3.5 py-2 rounded-lg bg-neon hover:bg-[#f2d488] text-bg-dark font-extrabold text-xs cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {saving ? '적용 중...' : '확인 후 저장'}
              </button>
            </div>
          </form>
        )}
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs flex items-start gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/15 border border-emerald-400/35 text-emerald-200'
              : 'bg-red-500/15 border border-red-400/35 text-red-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={15} className="shrink-0 mt-0.5 text-emerald-400" />
          ) : (
            <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-400" />
          )}
          <span className="leading-relaxed">{feedback.text}</span>
        </div>
      )}
    </div>
  );
}
