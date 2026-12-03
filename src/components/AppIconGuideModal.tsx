import { useState } from 'react';
import { motion } from 'motion/react';
import { X, Smartphone, Download, CheckCircle2, Sparkles, Layers, AlertCircle } from 'lucide-react';
import AppIconStudioPanel from './AppIconStudioPanel';
import { useAppIconVersion } from '../utils/iconVersion';

interface AppIconGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  deferredPrompt?: any;
  isAdmin?: boolean;
}

export default function AppIconGuideModal({ isOpen, onClose, deferredPrompt, isAdmin }: AppIconGuideModalProps) {
  const iconVersion = useAppIconVersion();
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [installNotice, setInstallNotice] = useState('');
  const [activeTab, setActiveTab] = useState<'phone' | 'androidStudio'>('phone');

  if (!isOpen) return null;

  const handlePwaInstall = async () => {
    setInstallNotice('');
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          onClose();
        }
      } catch (e) {
        console.warn('Install prompt error:', e);
      }
    } else {
      setInstallNotice(
        '크롬 오른쪽 상단 [⋮] 메뉴 ➜ [앱 설치] 또는 Safari [공유] ➜ [홈 화면에 추가]를 선택하시면 고화질 공식 엠블럼 아이콘으로 바로 설치됩니다.'
      );
    }
  };

  const handleDownloadIcon = async (filename: string, url: string) => {
    try {
      setDownloadSuccess(true);
      const res = await fetch(url, { cache: 'no-store' });
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
      setTimeout(() => setDownloadSuccess(false), 2000);
    } catch {
      setDownloadSuccess(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-black/85 backdrop-blur-md"
      />

      {/* Modal Window */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-[#0B1426] border border-border-dark p-6 sm:p-8 rounded-2xl shadow-2xl z-10 custom-scrollbar my-auto text-text-light"
      >
        {/* Header */}
        <div className="flex justify-between items-start mb-6 pb-4 border-b border-border-dark">
          <div>
            <span className="text-[11px] text-neon uppercase tracking-widest font-bold flex items-center gap-1.5 mb-1">
              <Sparkles size={12} /> App Icon Alignment Guide
            </span>
            <h3 className="text-xl font-extrabold text-white tracking-tight flex flex-wrap items-center gap-2">
              <span>{isAdmin ? '앱 아이콘 다운로드 · 직접 교체' : '앱 아이콘 다운로드 · 설치 가이드'}</span>
              <span className="text-xs font-medium text-text-light/70 bg-[#070D19] px-2.5 py-1 rounded-lg border border-border-dark">
                {isAdmin ? 'PNG 파일 저장 & 내 그림 적용 (관리자)' : 'PNG 파일 저장 & 홈 화면 설치'}
              </span>
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-text-light/60 hover:text-neon transition-colors p-2 bg-[#070D19] hover:bg-white/10 border border-border-dark rounded-xl cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Direct Download & Admin Custom Icon Upload Studio */}
        <div className="mb-6">
          <AppIconStudioPanel isAdmin={isAdmin} />
        </div>

        {/* Visual Comparison: What Happened */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[#070D19] border border-border-dark mb-6">
          <div className="text-xs font-bold text-white mb-3 flex items-center gap-2">
            <AlertCircle size={15} className="text-amber-400" />
            왜 홈 화면에 회색 &apos;R&apos; 글자가 나왔을까요?
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Before (What happened) */}
            <div className="p-3.5 rounded-xl bg-[#0B1426] border border-red-500/30 flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-zinc-700 flex items-center justify-center font-bold text-2xl text-zinc-300 relative shrink-0 shadow-inner">
                R
                <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white p-0.5 shadow flex items-center justify-center">
                  <div className="w-3.5 h-3.5 rounded-full bg-amber-400 border border-red-500" />
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-red-400 mb-0.5">이전: 임시 북마크 바로가기</div>
                <p className="text-[11px] text-text-light/65 leading-tight">
                  구글 클라우드런 도메인(<span className="text-zinc-300">.run.app</span>)의 &apos;R&apos;을 첫 글자로 임시 생성한 일반 웹 북마크입니다.
                </p>
              </div>
            </div>

            {/* Target (What we want) */}
            <div className="p-3.5 rounded-xl bg-[#0B1426] border border-neon/35 flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-[#070D19] border border-neon/40 flex items-center justify-center relative shrink-0 overflow-hidden">
                <img src={`/icon.png?v=${iconVersion}`} alt="Any1 AI Official Icon" className="w-full h-full object-cover" />
              </div>
              <div>
                <div className="text-xs font-bold text-neon mb-0.5">목표: Any1 AI 정식 앱 아이콘</div>
                <p className="text-[11px] text-text-light/80 leading-tight">
                  크롬 딱지 없이 애플 앱스토어·구글 플레이 정식 앱처럼 고화질 공식 엠블럼으로 실행됩니다.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Selection */}
        <div className="flex flex-wrap gap-1.5 bg-[#091121] p-1.5 rounded-2xl border border-border-dark mb-6">
          <button
            onClick={() => setActiveTab('phone')}
            className={`flex-1 sm:flex-none py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'phone'
                ? 'bg-neon text-bg-dark shadow-sm'
                : 'text-text-light/60 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Smartphone size={15} />
            <span>1. 스마트폰 홈 화면 아이콘 교체</span>
          </button>
          <button
            onClick={() => setActiveTab('androidStudio')}
            className={`flex-1 sm:flex-none py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'androidStudio'
                ? 'bg-neon text-bg-dark shadow-sm'
                : 'text-text-light/60 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Layers size={15} />
            <span>2. 안드로이드 스튜디오(APK) 아이콘 교체</span>
          </button>
        </div>

        {/* Tab Content: Smartphone Home Screen */}
        {activeTab === 'phone' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#070D19] border border-border-dark space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <span className="w-5 h-5 rounded-full bg-neon/15 text-neon flex items-center justify-center text-[11px] border border-neon/35">1</span>
                스마트폰에서 기존 회색 &apos;R&apos; 아이콘 삭제
              </div>
              <p className="text-xs text-text-light/75 pl-7 leading-relaxed">
                현재 스마트폰 홈 화면에 생성된 <strong className="text-white">회색 [R] Any1 AI 아이콘</strong>을
                손가락으로 1초간 꾹 눌러 <strong className="text-red-400">[홈 화면에서 삭제]</strong>를 누릅니다.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#070D19] border border-border-dark space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <span className="w-5 h-5 rounded-full bg-neon/15 text-neon flex items-center justify-center text-[11px] border border-neon/35">2</span>
                새로고침 후 정식 고화질 [앱 설치] 진행
              </div>
              <p className="text-xs text-text-light/75 pl-7 leading-relaxed">
                고화질 전용 앱 아이콘 세트가 등록되어 있습니다.
                <strong>화면을 위에서 아래로 당겨 새로고침</strong>(또는 오른쪽 위 <strong>[⋮] 맨 위 ↻ 아이콘</strong>)한 뒤,
                아래 버튼을 누르거나 크롬 <strong>[⋮] 메뉴 ➜ [앱 설치]</strong>를 터치합니다.
              </p>
            </div>

            {/* Direct Action Box */}
            <div className="p-5 rounded-2xl bg-[#070D19] border border-neon/30 space-y-3">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-[#0B1426] border border-neon/40 overflow-hidden flex items-center justify-center shrink-0">
                    <img src={`/icon.png?v=${iconVersion}`} alt="Any1 AI" className="w-full h-full object-cover" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">정식 로고로 홈 화면에 설치</div>
                    <div className="text-[11px] text-neon/85">크롬 딱지 없는 풀스크린 독립형 앱 모드로 실행됩니다.</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handlePwaInstall}
                  className="w-full sm:w-auto px-6 py-3 bg-neon hover:bg-[#f2d488] text-bg-dark font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Smartphone size={16} />
                  <span>홈 화면에 앱 설치하기</span>
                </button>
              </div>
              {installNotice && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/35 text-xs text-amber-200 leading-relaxed">
                  {installNotice}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab Content: Android Studio APK Icon */}
        {activeTab === 'androidStudio' && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#070D19] border border-border-dark space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <span className="w-5 h-5 rounded-full bg-neon/15 text-neon flex items-center justify-center text-[11px] border border-neon/35">1</span>
                고화질 정식 앱 아이콘(PNG) 다운로드 (Google Play · Apple App Store)
              </div>
              <p className="text-xs text-text-light/75 pl-7 leading-relaxed">
                구글 플레이 콘솔(512x512) 및 애플 앱스토어 커넥트(1024x1024 투명도 제거 규격) 등록에 바로 사용할 수 있는 고해상도 PNG 아이콘을 다운로드합니다.
              </p>
              <div className="pl-7 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadIcon('icon.png', `/icon.png?v=${iconVersion}`)}
                  className="px-4 py-2 bg-[#0B1426] hover:bg-white/10 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-2 border border-border-dark cursor-pointer whitespace-nowrap"
                >
                  <Download size={14} />
                  <span>{downloadSuccess ? '다운로드 완료!' : 'icon.png (512x512 · Play Store)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadIcon('appstore-1024x1024.png', `/appstore-1024x1024.png?v=${iconVersion}`)}
                  className="px-4 py-2 bg-[#0B1426] hover:bg-white/10 text-neon font-bold text-xs rounded-xl transition-all flex items-center gap-2 border border-neon/35 cursor-pointer whitespace-nowrap"
                >
                  <Download size={14} />
                  <span>appstore-1024.png (1024x1024 · App Store)</span>
                </button>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#070D19] border border-border-dark space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <span className="w-5 h-5 rounded-full bg-neon/15 text-neon flex items-center justify-center text-[11px] border border-neon/35">2</span>
                안드로이드 스튜디오에서 1초 만에 아이콘 적용하기
              </div>
              <div className="pl-7 text-xs text-text-light/75 space-y-1.5 leading-relaxed font-mono">
                <div>1. 안드로이드 스튜디오 상단 메뉴에서 <span className="text-neon font-bold">File ➜ New ➜ Image Asset</span> 클릭</div>
                <div>2. <span className="text-white">Asset Type</span>을 <span className="text-neon font-bold">Image</span>로 선택</div>
                <div>3. <span className="text-white">Path</span>에 방금 다운로드한 <span className="text-neon">icon.png</span> 파일 지정</div>
                <div>4. 하단 <span className="text-white font-bold">[Next]</span> ➜ <span className="text-neon font-bold">[Finish]</span> 누르면 끝!</div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-3">
              <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
              <div className="text-xs text-emerald-200">
                이렇게 적용 후 AAB를 빌드하면 스마트폰에 설치할 때도 기본 안드로이드 로봇이 아닌 <strong>Any1 AI 공식 로고</strong>로 설치됩니다!
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="mt-6 pt-4 border-t border-border-dark flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-[#070D19] hover:bg-white/10 border border-border-dark text-white font-bold text-xs rounded-xl transition-all cursor-pointer"
          >
            확인 및 닫기
          </button>
        </div>
      </motion.div>
    </div>
  );
}
