import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Image as ImageIcon,
  Upload,
  Link2,
  X,
  Check,
  AlertCircle,
  Lock,
  Unlock,
  RotateCcw,
  RefreshCw,
  Eye,
  EyeOff
} from 'lucide-react';
import { getStoredAdminToken, setStoredAdminToken } from '../utils/membershipClient';

export interface HeroVideoData {
  mediaType: 'image' | 'video' | 'youtube' | 'none';
  mediaUrl: string;
  title: string;
  updatedAt?: string;
  missingMedia?: boolean;
}

interface HeroVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentVideo: HeroVideoData;
  initialAdminPassword?: string;
  onSaved: (nextVideo: HeroVideoData, verifiedPassword?: string) => void;
}

function extractYoutubeIdClient(url: string): string | null {
  const match = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/i
  );
  return match?.[1] || null;
}

function isImagePath(url: string): boolean {
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  return /\.(jpg|jpeg|png|webp|gif|avif)$/i.test(clean);
}

export default function HeroVideoModal({
  isOpen,
  onClose,
  currentVideo,
  initialAdminPassword = '',
  onSaved
}: HeroVideoModalProps) {
  const [adminPassword, setAdminPassword] = useState(initialAdminPassword);
  const [sessionToken, setSessionToken] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [mediaUrl, setMediaUrl] = useState(currentVideo.mediaUrl || '');
  const [mediaTypeHint, setMediaTypeHint] = useState<'image' | 'video' | 'youtube' | undefined>(
    currentVideo.mediaType === 'none' ? undefined : currentVideo.mediaType
  );
  const [title, setTitle] = useState(currentVideo.title || '');

  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parseJsonSafe = async (res: Response) => {
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      return { error: `서버 응답 오류 (${res.status})` };
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setMediaUrl(currentVideo.mediaUrl || '');
    setMediaTypeHint(currentVideo.mediaType === 'none' ? undefined : currentVideo.mediaType);
    setTitle(currentVideo.title || '');
    setFeedback(null);
    setSessionToken('');

    let active = true;
    fetch('/api/admin/auth-status')
      .then((r) => r.json())
      .then((data) => {
        if (active) setNeedsSetup(Boolean(data?.needsSetup));
      })
      .catch(() => {
        // ignore probe error
      });

    const existingToken = getStoredAdminToken();
    if (initialAdminPassword) {
      setAdminPassword(initialAdminPassword);
      setVerifying(true);
      fetch('/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: initialAdminPassword })
      })
        .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
        .then(({ ok, d }) => {
          if (!active) return;
          if (ok && d?.success) {
            setIsVerified(true);
            setSessionToken(d.token || '');
            if (d.token) setStoredAdminToken(d.token);
          } else {
            setIsVerified(false);
          }
        })
        .catch(() => {
          if (active) setIsVerified(false);
        })
        .finally(() => {
          if (active) setVerifying(false);
        });
    } else if (existingToken) {
      setVerifying(true);
      fetch('/api/membership/status', {
        headers: { Authorization: `Bearer ${existingToken}` }
      })
        .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
        .then(({ ok, d }) => {
          if (!active) return;
          if (ok && d?.isAdmin) {
            setIsVerified(true);
            setSessionToken(existingToken);
          } else {
            setStoredAdminToken(null);
            setIsVerified(false);
          }
        })
        .catch(() => {
          if (active) setIsVerified(false);
        })
        .finally(() => {
          if (active) setVerifying(false);
        });
    } else {
      setAdminPassword('');
      setIsVerified(false);
    }

    return () => {
      active = false;
    };
  }, [isOpen, currentVideo.mediaUrl, currentVideo.mediaType, currentVideo.title, initialAdminPassword]);

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmed = adminPassword.trim();
    if (!trimmed) {
      setFeedback({
        type: 'error',
        text: needsSetup
          ? '등록할 초기 관리자 비밀번호(6자 이상)를 입력해 주세요.'
          : '관리자 비밀번호를 입력해 주세요.'
      });
      return;
    }
    if (needsSetup && trimmed.length < 6) {
      setFeedback({ type: 'error', text: '보안을 위해 비밀번호는 최소 6자 이상으로 입력해 주세요.' });
      return;
    }

    setVerifying(true);
    try {
      const endpoint = needsSetup ? '/api/admin/setup-password' : '/api/admin/verify';
      const body = needsSetup ? { newPassword: trimmed } : { password: trimmed };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await parseJsonSafe(res);
      if (res.ok && data.success) {
        setNeedsSetup(false);
        setIsVerified(true);
        setSessionToken(data.token || '');
        if (data.token) setStoredAdminToken(data.token);
        setFeedback(null);
      } else {
        if (data.needsSetup) setNeedsSetup(true);
        if (res.status === 409) setNeedsSetup(false);
        setIsVerified(false);
        setFeedback({ type: 'error', text: data.error || '비밀번호가 일치하지 않습니다.' });
      }
    } catch {
      setFeedback({ type: 'error', text: '서버와 통신 중 오류가 발생했습니다.' });
    } finally {
      setVerifying(false);
    }
  };

  const buildAuthHeaders = (extra: Record<string, string> = {}): Record<string, string> => {
    const headers: Record<string, string> = { ...extra };
    if (sessionToken) {
      headers['Authorization'] = `Bearer ${sessionToken}`;
    }
    return headers;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isVerified) return;

    if (file.size > 200 * 1024 * 1024) {
      setFeedback({ type: 'error', text: '파일 크기는 최대 200MB까지 업로드할 수 있습니다.' });
      return;
    }

    const isImageFile = file.type.startsWith('image/') || isImagePath(file.name);
    setUploading(true);
    setUploadPercent(2);
    setUploadStatusText(isImageFile ? '이미지 업로드 준비 중...' : '동영상 업로드 준비 중...');
    setFeedback(null);

    try {
      const CHUNK_SIZE = 1.5 * 1024 * 1024;
      const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
      const uploadId = `hv_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;

      for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
        const start = chunkIndex * CHUNK_SIZE;
        const end = Math.min(file.size, start + CHUNK_SIZE);
        const slice = file.slice(start, end);

        const pct = Math.min(95, Math.round(((chunkIndex + 1) / totalChunks) * 90));
        setUploadPercent(pct);
        setUploadStatusText(`파일 전송 중... ${pct}%`);

        const chunkRes = await fetch('/api/admin/ads/upload-chunk', {
          method: 'POST',
          headers: buildAuthHeaders({
            'Content-Type': 'application/octet-stream',
            'x-admin-password': adminPassword,
            'x-upload-id': uploadId,
            'x-chunk-index': String(chunkIndex)
          }),
          body: slice
        });
        const chunkData = await parseJsonSafe(chunkRes);
        if (!chunkRes.ok || !chunkData.success) {
          throw new Error(chunkData.error || `업로드 실패 (${chunkRes.status})`);
        }
      }

      setUploadPercent(97);
      setUploadStatusText(isImageFile ? '이미지 등록 마무리 중...' : '브라우저 재생 최적화 중...');

      const completeRes = await fetch('/api/admin/ads/upload-complete', {
        method: 'POST',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          password: adminPassword,
          uploadId,
          fileName: file.name || (isImageFile ? 'hero_image.jpg' : 'hero_video.mp4'),
          fileType: file.type || '',
          totalChunks,
          fitMode: isImageFile ? 'original' : 'blur'
        })
      });
      const completeData = await parseJsonSafe(completeRes);
      if (!completeRes.ok || !completeData.success) {
        throw new Error(completeData.error || '파일 처리에 실패했습니다.');
      }

      setMediaUrl(completeData.url);
      setMediaTypeHint(completeData.mediaType === 'image' || isImageFile ? 'image' : 'video');
      setUploadPercent(100);
      setFeedback({
        type: 'success',
        text: `"${file.name}" 파일이 준비되었습니다. 아래 [메인 화면에 저장] 버튼을 누르면 즉시 반영됩니다.`
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || '파일 업로드 중 오류가 발생했습니다.'
      });
    } finally {
      setUploading(false);
      setUploadStatusText('');
      setUploadPercent(0);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isVerified) return;
    setFeedback(null);

    const trimmedUrl = mediaUrl.trim();
    if (!trimmedUrl) {
      setFeedback({ type: 'error', text: '이미지 또는 동영상 파일을 올리거나 주소(URL)를 입력해 주세요.' });
      return;
    }

    const ytId = extractYoutubeIdClient(trimmedUrl);
    const resolvedType: 'image' | 'video' | 'youtube' = ytId
      ? 'youtube'
      : isImagePath(trimmedUrl) || mediaTypeHint === 'image'
        ? 'image'
        : 'video';

    setSaving(true);
    try {
      const res = await fetch('/api/admin/hero-video', {
        method: 'POST',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          password: adminPassword,
          mediaUrl: trimmedUrl,
          mediaType: resolvedType,
          title: title.trim()
        })
      });
      const data = await parseJsonSafe(res);
      if (!res.ok || !data.success) {
        if (res.status === 401) setIsVerified(false);
        setFeedback({ type: 'error', text: data.error || '저장에 실패했습니다.' });
        return;
      }
      onSaved(data.video, adminPassword);
      onClose();
    } catch {
      setFeedback({ type: 'error', text: '서버와 통신 중 오류가 발생했습니다.' });
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreDefault = async () => {
    if (!isVerified) return;
    setFeedback(null);

    setSaving(true);
    try {
      const res = await fetch('/api/admin/hero-video', {
        method: 'POST',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          password: adminPassword,
          mediaUrl: '',
          title: ''
        })
      });
      const data = await parseJsonSafe(res);
      if (!res.ok || !data.success) {
        if (res.status === 401) setIsVerified(false);
        setFeedback({ type: 'error', text: data.error || '기본 이미지 복원에 실패했습니다.' });
        return;
      }
      onSaved(data.video, adminPassword);
      onClose();
    } catch {
      setFeedback({ type: 'error', text: '서버와 통신 중 오류가 발생했습니다.' });
    } finally {
      setSaving(false);
    }
  };

  const trimmedPreview = mediaUrl.trim();
  const previewYtId = extractYoutubeIdClient(trimmedPreview);
  const previewIsImage = !previewYtId && (isImagePath(trimmedPreview) || mediaTypeHint === 'image');

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-md"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="relative w-full max-w-md bg-[#0B1426] border border-border-dark p-6 rounded-2xl shadow-2xl z-10 space-y-5 my-auto"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border-dark pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-neon/10 border border-neon/40 flex items-center justify-center text-neon shrink-0">
                  {isVerified ? <ImageIcon size={18} /> : <Lock size={18} />}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {isVerified ? '메인 대표 이미지 · 영상 교체' : '관리자 인증 필요'}
                  </h3>
                  <p className="text-[11px] text-text-light/55 mt-0.5">
                    {isVerified
                      ? '첫 화면 오른쪽 대표 이미지 공간을 내 사진이나 영상으로 자유롭게 교체할 수 있습니다.'
                      : '아무나 바꿀 수 없도록 관리자 비밀번호 확인 후에만 변경할 수 있습니다.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-text-light/50 hover:text-white p-1 rounded-lg cursor-pointer"
                aria-label="닫기"
              >
                <X size={16} />
              </button>
            </div>

            {!isVerified ? (
              <form onSubmit={handleVerifySubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-text-light/75 flex items-center gap-1.5">
                    <Lock size={12} className="text-neon" />
                    <span>{needsSetup ? '초기 관리자 비밀번호 등록 (6자 이상)' : '관리자 비밀번호 입력'}</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoFocus
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder={needsSetup ? '새 관리자 비밀번호 입력 (6자 이상)' : '관리자 비밀번호를 입력하세요'}
                      className="w-full bg-[#070D19] border border-border-dark focus:border-neon px-3.5 py-2.5 pr-10 text-xs text-white rounded-lg outline-none font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-text-light/50 hover:text-neon cursor-pointer"
                      aria-label="비밀번호 표시 전환"
                    >
                      {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>

                {feedback && (
                  <div className="p-3 rounded-lg text-xs flex items-start gap-2 border bg-red-500/10 border-red-500/30 text-red-300">
                    <AlertCircle size={14} className="shrink-0 mt-0.5" />
                    <span>{feedback.text}</span>
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 py-2.5 border border-border-dark text-xs font-bold text-text-light/70 hover:text-white rounded-xl cursor-pointer"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={verifying}
                    className="flex-1 py-2.5 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {verifying ? (
                      <>
                        <RefreshCw size={13} className="animate-spin" />
                        <span>확인 중...</span>
                      </>
                    ) : (
                      <>
                        <Unlock size={13} />
                        <span>인증하고 변경하기</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSave} className="space-y-4">
                <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-bold">
                    <Unlock size={12} />
                    관리자 인증 완료
                  </span>
                  <span className="text-[10px] text-emerald-300/75">이미지 · 동영상 모두 지원</span>
                </div>

                {/* Upload image or video from phone/PC */}
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-text-light/75 block">
                    1) 내 기기에서 이미지 또는 동영상 올리기 (JPG·PNG·MP4)
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm,.jpg,.jpeg,.png,.webp,.mp4,.mov,.webm"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-3 px-4 bg-[#070D19] hover:bg-neon/10 border border-dashed border-neon/45 hover:border-neon text-xs font-bold text-neon rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {uploading ? (
                      <>
                        <RefreshCw size={14} className="animate-spin" />
                        <span>{uploadStatusText || `업로드 중... ${uploadPercent}%`}</span>
                      </>
                    ) : (
                      <>
                        <Upload size={14} />
                        <span>스마트폰 · PC에서 이미지 또는 영상 선택</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Or paste Image / Video / YouTube URL */}
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-text-light/75 flex items-center gap-1.5">
                    <Link2 size={12} className="text-neon" />
                    <span>2) 또는 이미지 · 유튜브 · 기본 제작 영상 선택</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMediaUrl('/promo-any1-16x9.mp4');
                        setMediaTypeHint('video');
                      }}
                      className={`px-3 py-2 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer truncate ${
                        mediaUrl.trim() === '/promo-any1-16x9.mp4'
                          ? 'bg-neon/15 border-neon text-neon'
                          : 'bg-[#070D19] border-border-dark text-text-light/75 hover:text-white'
                      }`}
                    >
                      종합 운세·사주 홍보 영상
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMediaUrl('/tarot-showcase.mp4');
                        setMediaTypeHint('video');
                      }}
                      className={`px-3 py-2 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer truncate ${
                        mediaUrl.trim() === '/tarot-showcase.mp4'
                          ? 'bg-neon/15 border-neon text-neon'
                          : 'bg-[#070D19] border-border-dark text-text-light/75 hover:text-white'
                      }`}
                    >
                      타로카드 3D 쇼케이스 영상
                    </button>
                  </div>
                  <input
                    type="text"
                    value={mediaUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMediaUrl(val);
                      setMediaTypeHint(isImagePath(val) ? 'image' : undefined);
                    }}
                    placeholder="https://.../image.jpg 또는 유튜브 링크"
                    className="w-full bg-[#070D19] border border-border-dark focus:border-neon px-3.5 py-2.5 text-xs text-white rounded-lg outline-none font-mono"
                  />
                </div>

                {/* Optional short label */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-text-light/75 block">
                    하단 짧은 캡션 문구 (선택 · 60자 이내)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="예: 2026 신년 정밀 사주 & 타로 상담소"
                    className="w-full bg-[#070D19] border border-border-dark focus:border-neon px-3.5 py-2 text-xs text-white rounded-lg outline-none"
                  />
                </div>

                {/* 16:9 live preview */}
                {trimmedPreview && (
                  <div className="space-y-2 p-3 rounded-xl bg-[#070D19] border border-border-dark">
                    <div className="w-full aspect-video rounded-lg overflow-hidden bg-black border border-white/10">
                      {previewYtId ? (
                        <iframe
                          src={`https://www.youtube.com/embed/${previewYtId}?mute=1&playsinline=1`}
                          title="미리보기"
                          className="w-full h-full"
                        />
                      ) : previewIsImage ? (
                        <img
                          src={trimmedPreview}
                          alt="미리보기 이미지"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <video
                          src={trimmedPreview}
                          muted
                          autoPlay
                          loop
                          playsInline
                          className="w-full h-full object-contain bg-black"
                        />
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] text-text-light/65 truncate font-mono">{trimmedPreview}</div>
                      {!previewYtId && !previewIsImage && (
                        <a
                          href={trimmedPreview}
                          download="any1-promo-16x9.mp4"
                          className="text-[11px] font-bold text-neon hover:text-white underline underline-offset-2 shrink-0"
                        >
                          16:9 영상 다운로드
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {feedback && (
                  <div
                    className={`p-3 rounded-lg text-xs flex items-start gap-2 border ${
                      feedback.type === 'success'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-red-500/10 border-red-500/30 text-red-300'
                    }`}
                  >
                    {feedback.type === 'success' ? (
                      <Check size={14} className="shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle size={14} className="shrink-0 mt-0.5" />
                    )}
                    <span>{feedback.text}</span>
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  {currentVideo.mediaUrl && (
                    <button
                      type="button"
                      disabled={saving || uploading}
                      onClick={handleRestoreDefault}
                      className="px-3.5 py-2.5 border border-border-dark bg-white/5 hover:bg-white/10 text-text-light/85 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw size={13} />
                      <span>기본 AI 이미지</span>
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={saving || uploading}
                    className="flex-1 py-2.5 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-extrabold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {saving ? (
                      <>
                        <RefreshCw size={13} className="animate-spin" />
                        <span>저장 중...</span>
                      </>
                    ) : (
                      <>
                        <Check size={13} />
                        <span>메인 화면에 저장</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
