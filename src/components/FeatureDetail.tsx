import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Send, Loader2, Trash2, Lightbulb, Camera, Upload, X, Map as MapIcon, File as FileIcon, Image as ImageIcon, Play, Square, Volume2, Settings, Info, Sparkles, Mic2, Download, Save, Search, FileUp, Plus, Check, Copy, Video, AlertCircle, Key, Shield, CheckCircle, HelpCircle, Cpu, RefreshCw, Crown, Code2, Globe, Share2, MessageCircle, ChevronDown } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import {
  fetchMembershipStatus,
  getMembershipHeaders,
  notifyTrialUpdated,
  openUpgradeCheckout,
  TrialStatus
} from '../utils/membershipClient';
import { buildFeatureShareUrl, copyTextToClipboard, shareContentToKakaoOrClipboard } from '../utils/shareClient';
import SajuChart from './SajuChart';
import MapViewer from './MapViewer';
import FaceAnalysisView from './FaceAnalysisView';
import NamingView from './NamingView';
import MyVoiceCloneView from './MyVoiceCloneView';
import PungsuView from './PungsuView';
import TextToSpeechView from './TextToSpeechView';
import PlayStorePackagingGuide from './PlayStorePackagingGuide';
import PlayStoreAssetDownloadCenter from './PlayStoreAssetDownloadCenter';
import WebProgramWorkbench, {
  buildStandaloneHtmlPackage,
  CodeFormatHint,
  ExtractedSourceInfo
} from './WebProgramWorkbench';
import PaidDeepDiveTeaser from './PaidDeepDiveTeaser';

const cleanBoilerplate = (text: string) => {
  if (!text) return text;
  return text
    .replace(/원광만세력\s+정통\s+산출\s+기준에\s+따라\s+귀하의\s+사주명식\s*을\s+정밀하게\s+산출하였습니다\.?\s*/g, '')
    .replace(/원광만세력\s+정통\s+산출\s+기준에\s+따라\s+귀하의\s+사주명조\s*를\s+정밀하게\s+산출하였습니다\.?\s*/g, '')
    .replace(/원광만세력\s+정통\s+산출\s+기준에\s+따라\s+귀하의\s+사주를\s+정밀하게\s+분석하였습니다\.?\s*/g, '')
    .trim();
};

const parseJsonSafe = async (res: Response): Promise<any> => {
  const raw = await res.text();
  if (!raw || !raw.trim()) {
    throw new Error(`서버에서 빈 응답을 반환했습니다 (HTTP ${res.status}). 잠시 후 다시 시도해 주세요.`);
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith('<')) {
    throw new Error(
      res.status === 413
        ? '업로드한 사진 또는 파일 용량이 너무 큽니다. 더 작은 사진으로 다시 시도해 주세요.'
        : `서버가 일시 재시작 중이거나 응답 형식이 전환되었습니다 (HTTP ${res.status}). 잠시 후 다시 시도해 주세요.`
    );
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`서버 응답을 해석하지 못했습니다 (HTTP ${res.status}). 잠시 후 다시 시도해 주세요.`);
  }
};

interface FeatureDetailProps {
  featureId: string;
  title: string;
  description: string;
  suggestions?: string[];
  customApiKey?: string;
  onApiKeyChange?: (key: string) => void;
  /** 2026-12-16 일반인 맞춤 개편: 첫 화면에서 '내 사주 바로 보기'를 누르면 바로 분석을 시작합니다. */
  easyStartToken?: number;
}

export interface FileData {
  data: string;
  mimeType: string;
  name: string;
}

export const HEAVENLY_STEMS = [
  { char: '甲', name: '갑' },
  { char: '乙', name: '을' },
  { char: '丙', name: '병' },
  { char: '丁', name: '정' },
  { char: '戊', name: '무' },
  { char: '己', name: '기' },
  { char: '庚', name: '경' },
  { char: '辛', name: '신' },
  { char: '壬', name: '임' },
  { char: '癸', name: '계' },
];

export const EARTHLY_BRANCHES = [
  { char: '子', name: '자' },
  { char: '丑', name: '축' },
  { char: '寅', name: '인' },
  { char: '卯', name: '묘' },
  { char: '辰', name: '진' },
  { char: '巳', name: '사' },
  { char: '午', name: '오' },
  { char: '未', name: '미' },
  { char: '申', name: '신' },
  { char: '酉', name: '유' },
  { char: '戌', name: '술' },
  { char: '亥', name: '해' },
];

export default function FeatureDetail({ featureId, title, description, suggestions = [], customApiKey, onApiKeyChange, easyStartToken }: FeatureDetailProps) {
  const [prompt, setPrompt] = useState('');
  const [response, setResponse] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  useEffect(() => {
    if (!loading) { setLoadingStep(0); return; }
    const timer = window.setInterval(() => setLoadingStep((s) => Math.min(s + 1, 2)), 12000);
    return () => window.clearInterval(timer);
  }, [loading]);
  const [isQuotaError, setIsQuotaError] = useState(false);
  const [isApiKeyError, setIsApiKeyError] = useState(false);
  const [embedKeyInput, setEmbedKeyInput] = useState('');
  const [sajuData, setSajuData] = useState<any>(null);
  const [faceData, setFaceData] = useState<any>(null);
  const [namingData, setNamingData] = useState<any>(null);
  const [pungsuData, setPungsuData] = useState<any>(null);
  const [lastName, setLastName] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_lastName') || '김';
    }
    return '김';
  });
  const [namingWishes, setNamingWishes] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_namingWishes') || '부귀영화와 지혜를 얻는 이름';
    }
    return '부귀영화와 지혜를 얻는 이름';
  });
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<FileData | null>(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [mapMarkers, setMapMarkers] = useState<Array<{ lat: number; lng: number; title: string }>>([]);
  const [mapCenter, setMapCenter] = useState({ lat: 37.5665, lng: 126.9780 });

  // Play Store Builder specific states
  const [brandText, setBrandText] = useState('ANY1 AI');
  const [iconBgType, setIconBgType] = useState('dark-gradient');
  const [iconGlowColor, setIconGlowColor] = useState('cyan-lime');
  const [showGrid, setShowGrid] = useState(true);
  const [showTechLines, setShowTechLines] = useState(true);
  const [glowIntensity, setGlowIntensity] = useState(18);
  const [copied, setCopied] = useState(false);
  const [textCopied, setTextCopied] = useState(false);
  const [textShared, setTextShared] = useState(false);
  const [resultLinkCopied, setResultLinkCopied] = useState(false);
  const [resultShareNotice, setResultShareNotice] = useState<string | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [webReferenceUrl, setWebReferenceUrl] = useState('');
  const [webTargetStack, setWebTargetStack] = useState('즉시 실행 웹앱 (HTML 올인원 + 인터랙티브 UI)');
  const [webExtractedSource, setWebExtractedSource] = useState<ExtractedSourceInfo | null>(null);
  const [webAdminKeylessMode, setWebAdminKeylessMode] = useState(false);
  const [webWorkspaceMode, setWebWorkspaceMode] = useState<'ai' | 'direct'>('ai');
  const [directCodeInput, setDirectCodeInput] = useState(`<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>바로 실행 미니 웹앱</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-white min-h-screen flex items-center justify-center p-6">
  <div class="max-w-md w-full p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
    <h1 class="text-xl font-bold text-amber-300">⚡ 실시간 실행 테스트</h1>
    <p class="text-xs text-slate-300">이곳에 HTML, CSS, JavaScript 또는 React 코드를 붙여넣고 실행하면 바로 동작합니다.</p>
    <div class="flex items-center gap-3">
      <button onclick="updateCount(1)" class="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-black">+1 증가</button>
      <button onclick="updateCount(-1)" class="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold">-1 감소</button>
      <span id="counter" class="text-2xl font-black text-emerald-300 ml-auto">0</span>
    </div>
  </div>
  <script>
    let count = 0;
    function updateCount(delta) {
      count += delta;
      document.getElementById('counter').textContent = count;
    }
  </script>
</body>
</html>`);
  const [directCodeFormat, setDirectCodeFormat] = useState<CodeFormatHint>('auto');
  const [directSandboxActive, setDirectSandboxActive] = useState(false);
  const [directCopied, setDirectCopied] = useState(false);
  const [trialStatus, setTrialStatus] = useState<TrialStatus>({
    freeTrialLimit: 2,
    freeUsed: 0,
    freeRemaining: 2,
    membership: null
  });

  useEffect(() => {
    let active = true;
    const syncStatus = async () => {
      const next = await fetchMembershipStatus();
      if (active && next) {
        setTrialStatus(next);
      }
    };
    void syncStatus();

    const onTrial = (ev: Event) => {
      const detail = (ev as CustomEvent).detail || {};
      setTrialStatus((prev) => ({
        ...prev,
        isAdmin: detail.isAdmin ?? prev.isAdmin,
        hasWebDevPass: detail.hasWebDevPass ?? prev.hasWebDevPass,
        freeTrialLimit: detail.freeTrialLimit ?? prev.freeTrialLimit,
        freeUsed: detail.freeUsed ?? prev.freeUsed,
        freeRemaining: detail.freeRemaining ?? prev.freeRemaining
      }));
    };
    const onMembership = () => {
      void syncStatus();
    };
    window.addEventListener('any1:trial-updated', onTrial);
    window.addEventListener('any1:membership-changed', onMembership);
    return () => {
      active = false;
      window.removeEventListener('any1:trial-updated', onTrial);
      window.removeEventListener('any1:membership-changed', onMembership);
    };
  }, []);
  
  const getYouTubeId = (url: string): string | null => {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=|shorts\/)([^#\&\?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
  };
  
  const ytId = getYouTubeId(youtubeUrl);
  const iconCanvasRef = useRef<HTMLCanvasElement>(null);
  const outputBoxRef = useRef<HTMLDivElement>(null);

  // Saju specific states with localStorage cache to persist inputs across tab switches
  const [year, setYear] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_year') || '1990';
    }
    return '1990';
  });
  const [month, setMonth] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_month') || '1';
    }
    return '1';
  });
  const [day, setDay] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_day') || '1';
    }
    return '1';
  });
  const [hour, setHour] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('any1_saju_hour');
      if (!saved) return '12:00';
      if (saved === 'unknown') return 'unknown';
      if (/^\d{1,2}$/.test(saved)) return `${saved.padStart(2, '0')}:00`;
      return saved;
    }
    return '12:00';
  });
  const [calendar, setCalendar] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_calendar') || 'solar';
    }
    return 'solar';
  });
  const [isLeapMonth, setIsLeapMonth] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_leap') === 'true';
    }
    return false;
  });
  const [gender, setGender] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_gender') || 'male';
    }
    return 'male';
  });
  const [showSajuInputPanel, setShowSajuInputPanel] = useState(false);
  /** 2026-12-16: 첫 화면 간편 시작에서 받은 이름(선택). 결과 인사말과 풀이에 씁니다. */
  const [sajuName] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_name') || '';
    }
    return '';
  });
  /** 전문 만세력(천간·지지·십신·신살·사주 8자 표)은 접어 두고, 필요할 때만 펼칩니다. */
  const [isSajuProOpen, setIsSajuProOpen] = useState(false);

  // Direct Saju input states
  const [sajuInputMode, setSajuInputMode] = useState<'date' | 'direct'>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem('any1_saju_inputMode') as 'date' | 'direct') || 'date';
    }
    return 'date';
  });
  const [directYearStem, setDirectYearStem] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_directYearStem') || '庚';
    }
    return '庚';
  });
  const [directYearBranch, setDirectYearBranch] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_directYearBranch') || '子';
    }
    return '子';
  });
  const [directMonthStem, setDirectMonthStem] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_directMonthStem') || '壬';
    }
    return '壬';
  });
  const [directMonthBranch, setDirectMonthBranch] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_directMonthBranch') || '午';
    }
    return '午';
  });
  const [directDayStem, setDirectDayStem] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_directDayStem') || '壬';
    }
    return '壬';
  });
  const [directDayBranch, setDirectDayBranch] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_directDayBranch') || '戌';
    }
    return '戌';
  });
  const [directHourStem, setDirectHourStem] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_directHourStem') || '乙';
    }
    return '乙';
  });
  const [directHourBranch, setDirectHourBranch] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_directHourBranch') || '巳';
    }
    return '巳';
  });
  const [directBirthYear, setDirectBirthYear] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_directBirthYear') || '1990';
    }
    return '1990';
  });

  // Saju Philosophy Hall Consultation States
  const [sajuConsultationTopic, setSajuConsultationTopic] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_consultationTopic') || '';
    }
    return '';
  });
  const [sajuClientQuestion, setSajuClientQuestion] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('any1_saju_clientQuestion') || '';
    }
    return '';
  });
  const [sajuFollowUpQuestion, setSajuFollowUpQuestion] = useState('');
  const [sajuConsultationHistory, setSajuConsultationHistory] = useState<Array<{ question: string; answer: string; timestamp: string }>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem('any1_saju_consultation_history');
        return stored ? JSON.parse(stored) : [];
      } catch (e) {
        return [];
      }
    }
    return [];
  });
  const [sajuConsulting, setSajuConsulting] = useState(false);
  const [consultationCopiedIndex, setConsultationCopiedIndex] = useState<number | null>(null);

  // Feng Shui specific states
  const [pungsuType, setPungsuType] = useState<'interior' | 'compass' | 'water-veins'>('interior');
  const [pungsuRoom, setPungsuRoom] = useState('bedroom');
  const [pungsuNotes, setPungsuNotes] = useState('');
  const [pungsuCompassDir, setPungsuCompassDir] = useState('남동쪽');
  const [pungsuWaterChecks, setPungsuWaterChecks] = useState<boolean[]>([false, false, false, false]);
  const [analyzedPungsuImage, setAnalyzedPungsuImage] = useState<string | null>(null);
  const [isDraggingPungsuPhoto, setIsDraggingPungsuPhoto] = useState(false);

  // Voice specific states
  const [voiceText, setVoiceText] = useState(`숨 가쁜 하루의 끝에서, 우리는 잠시 멈춰 서서, 고요함을 찾습니다.

이곳은 자연의 품 안에서, 혹은 우리 마음 깊은 곳에서 발견하는 치유의 공간입니다.

따스한 햇살이 스며들고, 부드러운 바람이 속삭이는 곳.

때로는 잊고 지냈던 우리 안의 빛을 마주하고, 때로는 상처받았던 마음을 조용히 보듬어 주는 이야기.

이제, 당신의 영혼을 위한 가장 편안한 여정을 시작합니다.`);
  const [voicePitch, setVoicePitch] = useState(0.85); // Default to low-medium soft female pitch
  const [voiceRate, setVoiceRate] = useState(0.75);  // Default to slow, calm pace
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('');
  const [voicePreset, setVoicePreset] = useState('healing'); // 'healing', 'meditation', 'news', 'assistant'
  const voiceCanvasRef = useRef<HTMLCanvasElement>(null);

  // Clean Voice and Cloned Voice States
  const [isCleanVoiceEnabled, setIsCleanVoiceEnabled] = useState(true);
  const [clonedVoiceText, setClonedVoiceText] = useState('안녕하세요! 복제된 제 목소리로 낭독하는 중입니다. 고음질 스마트 보호 필터와 배경 명상 음향이 결합되어 갈라짐 없이 한결 더 깨끗하고 편안하게 느껴지실 거예요.');
  const [isPlayingClonedVoice, setIsPlayingClonedVoice] = useState(false);

  // Background Ambient Sound Refs
  const ambientOscillatorsRef = useRef<OscillatorNode[]>([]);
  const ambientGainRef = useRef<GainNode | null>(null);
  const ambientCtxRef = useRef<AudioContext | null>(null);

  const startAmbientDrone = () => {
    try {
      // Ensure any previous ambient sounds are completely stopped first
      stopAmbientDrone();

      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioContextClass();
      ambientCtxRef.current = ctx;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.04, ctx.currentTime + 1.2); // smooth fade-in
      ambientGainRef.current = gain;

      // Deep, low-pass filter to make it a warm, comfortable sound bed
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(150, ctx.currentTime);

      // Stereo widening delay path
      const delay = ctx.createDelay();
      delay.delayTime.setValueAtTime(0.38, ctx.currentTime);
      const delayGain = ctx.createGain();
      delayGain.gain.setValueAtTime(0.25, ctx.currentTime);

      // Harmonious frequencies (136.1Hz is OM/earth year cosmic healing frequency)
      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(136.1, ctx.currentTime);
      
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(136.6, ctx.currentTime); // subtle detune for warm movement
      
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      
      filter.connect(delay);
      delay.connect(delayGain);
      delayGain.connect(gain);
      
      gain.connect(ctx.destination);
      
      osc1.start();
      osc2.start();
      
      ambientOscillatorsRef.current = [osc1, osc2];
    } catch (e) {
      console.error("Failed to start ambient drone:", e);
    }
  };

  const stopAmbientDrone = () => {
    if (ambientGainRef.current && ambientCtxRef.current) {
      const ctx = ambientCtxRef.current;
      const gain = ambientGainRef.current;
      try {
        gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4); // smooth fade-out
        const oscs = [...ambientOscillatorsRef.current];
        setTimeout(() => {
          oscs.forEach(osc => {
            try { osc.stop(); } catch (err) {}
          });
          try { ctx.close(); } catch (err) {}
        }, 500);
      } catch (err) {
        ambientOscillatorsRef.current.forEach(osc => {
          try { osc.stop(); } catch (e) {}
        });
      }
    }
    ambientCtxRef.current = null;
    ambientGainRef.current = null;
    ambientOscillatorsRef.current = [];
  };

  // Microphone, Upload & Web Audio States
  const [isRecording, setIsRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedURL, setRecordedURL] = useState<string | null>(null);
  const [activeInputSource, setActiveInputSource] = useState<'mic' | 'upload'>('mic');
  const [clonedVoiceName, setClonedVoiceName] = useState('내 보이스 모델 (Uncalibrated)');
  const [isTrainingClone, setIsTrainingClone] = useState(false);
  const [trainingProgress, setTrainingProgress] = useState(0);
  const [isCloned, setIsCloned] = useState(false);
  
  // Custom uploaded audio/video files
  const [uploadedAudioURL, setUploadedAudioURL] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState('');
  
  // Active filter for playing recorded/uploaded audio
  const [activeFilter, setActiveFilter] = useState<'none' | 'healing' | 'meditation' | 'radio'>('healing');
  const [isPlayingFilteredAudio, setIsPlayingFilteredAudio] = useState(false);
  const [isEchoEnabled, setIsEchoEnabled] = useState(false); // Default to FALSE to eliminate any howling/feedback by default!
  
  // Custom Voice Profile Interface
  interface ClonedVoiceProfile {
    id: string; // Serial number (e.g. "1", "2")
    name: string; // Voice profile name
    pitch: number;
    rate: number;
    filterType: 'healing' | 'meditation' | 'radio' | 'none';
    audioDataUrl: string; // Base64 voice print data
    createdAt: string;
  }
  
  const [savedProfiles, setSavedProfiles] = useState<ClonedVoiceProfile[]>([]);
  const [profileSearchQuery, setProfileSearchQuery] = useState('');
  const [newProfileName, setNewProfileName] = useState('내 목소리 모델 v1');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('info');

  // Load saved profiles from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem('any1_cloned_voice_profiles');
      if (stored) {
        setSavedProfiles(JSON.parse(stored));
      }
    } catch (e) {
      console.error('Failed to load saved voice profiles:', e);
    }
  }, []);

  // Sync Saju / Naming inputs to localStorage
  useEffect(() => {
    localStorage.setItem('any1_saju_year', year);
    localStorage.setItem('any1_saju_month', month);
    localStorage.setItem('any1_saju_day', day);
    localStorage.setItem('any1_saju_hour', hour);
    localStorage.setItem('any1_saju_calendar', calendar);
    localStorage.setItem('any1_saju_leap', String(calendar === 'lunar' && isLeapMonth));
    localStorage.setItem('any1_saju_gender', gender);
    localStorage.setItem('any1_saju_lastName', lastName);
    localStorage.setItem('any1_saju_namingWishes', namingWishes);
    localStorage.setItem('any1_saju_inputMode', sajuInputMode);
    localStorage.setItem('any1_saju_directYearStem', directYearStem);
    localStorage.setItem('any1_saju_directYearBranch', directYearBranch);
    localStorage.setItem('any1_saju_directMonthStem', directMonthStem);
    localStorage.setItem('any1_saju_directMonthBranch', directMonthBranch);
    localStorage.setItem('any1_saju_directDayStem', directDayStem);
    localStorage.setItem('any1_saju_directDayBranch', directDayBranch);
    localStorage.setItem('any1_saju_directHourStem', directHourStem);
    localStorage.setItem('any1_saju_directHourBranch', directHourBranch);
    localStorage.setItem('any1_saju_directBirthYear', directBirthYear);

    if (sajuInputMode === 'date') {
      try {
        const unknownHour = hour === 'unknown';
        let hNum = 12;
        let mNum = 0;
        if (!unknownHour) {
          if (hour.includes(':')) {
            const [hh, mm] = hour.split(':');
            hNum = Math.min(23, Math.max(0, parseInt(hh, 10) || 0));
            mNum = Math.min(59, Math.max(0, parseInt(mm, 10) || 0));
          } else {
            hNum = Math.min(23, Math.max(0, parseInt(hour, 10) || 12));
          }
        }
        localStorage.setItem(
          'any1_saved_birth_profile',
          JSON.stringify({
            year: parseInt(year, 10) || 1990,
            month: parseInt(month, 10) || 1,
            day: parseInt(day, 10) || 1,
            hour: hNum,
            minute: mNum,
            unknownHour,
            isSolar: calendar !== 'lunar',
            isLeapMonth: calendar === 'lunar' && isLeapMonth,
            isMale: gender !== 'female',
          })
        );
      } catch {}
    }
  }, [
    year, month, day, hour, calendar, isLeapMonth, gender, lastName, namingWishes,
    sajuInputMode, directYearStem, directYearBranch, directMonthStem,
    directMonthBranch, directDayStem, directDayBranch, directHourStem, directHourBranch, directBirthYear
  ]);

  useEffect(() => {
    setShowSajuInputPanel(false);
    setSelectedImage(null);
    setSelectedFile(null);
    setAnalyzedPungsuImage(null);
    stopCamera();
  }, [featureId]);

  // Load results state depending on current featureId and current inputs
  useEffect(() => {
    const calKey = calendar === 'lunar' && isLeapMonth ? 'lunar-leap' : calendar;
    const currentKey = sajuInputMode === 'direct'
      ? `direct-${directBirthYear}-${directYearStem}${directYearBranch}-${directMonthStem}${directMonthBranch}-${directDayStem}${directDayBranch}-${directHourStem}${directHourBranch}-${gender}`
      : `${year}-${month}-${day}-${hour}-${calKey}-${gender}`;
    const namingKey = `${year}-${month}-${day}-${hour}-${calKey}-${gender}-${lastName}`;
    const storedSajuKey = sessionStorage.getItem('any1_saju_key');

    if (featureId === 'saju') {
      const storedSajuData = sessionStorage.getItem('any1_saju_data');
      const storedResponse = sessionStorage.getItem('any1_saju_response');
      if (storedSajuData && storedSajuKey === currentKey) {
        try {
          setSajuData(JSON.parse(storedSajuData));
        } catch (e) {}
      } else {
        setSajuData(null);
      }
      if (storedResponse && storedSajuKey === currentKey) {
        setResponse(cleanBoilerplate(storedResponse));
      } else {
        setResponse('');
      }
    } else if (featureId === 'naming') {
      const storedNamingData = sessionStorage.getItem('any1_naming_data');
      const storedResponse = sessionStorage.getItem('any1_naming_response');
      const storedNamingKey = sessionStorage.getItem('any1_naming_key');
      if (storedNamingData && storedNamingKey === namingKey) {
        try {
          setNamingData(JSON.parse(storedNamingData));
        } catch (e) {}
      } else {
        setNamingData(null);
      }
      if (storedResponse && storedNamingKey === namingKey) {
        setResponse(cleanBoilerplate(storedResponse));
      } else {
        setResponse('');
      }
    } else if (featureId === 'pungsu') {
      const storedPungsuData = sessionStorage.getItem('any1_pungsu_data');
      const storedResponse = sessionStorage.getItem('any1_pungsu_response');
      const storedPungsuKey = sessionStorage.getItem('any1_pungsu_key');
      if (storedPungsuData && storedPungsuKey === currentKey) {
        try {
          setPungsuData(JSON.parse(storedPungsuData));
        } catch (e) {}
      } else {
        setPungsuData(null);
      }
      if (storedResponse && storedPungsuKey === currentKey) {
        setResponse(storedResponse);
      } else {
        setResponse('');
      }
    } else {
      setSajuData(null);
      setNamingData(null);
      setPungsuData(null);
      setResponse('');
    }
  }, [
    featureId, year, month, day, hour, calendar, isLeapMonth, gender, sajuInputMode,
    directYearStem, directYearBranch, directMonthStem, directMonthBranch,
    directDayStem, directDayBranch, directHourStem, directHourBranch, directBirthYear
  ]);

  // Save helper
  const saveProfilesToStorage = (profiles: ClonedVoiceProfile[]) => {
    try {
      localStorage.setItem('any1_cloned_voice_profiles', JSON.stringify(profiles));
      setSavedProfiles(profiles);
    } catch (e) {
      console.error('Failed to save voice profiles:', e);
    }
  };

  const showToast = (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  };
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const clonedVoiceAudioContextRef = useRef<AudioContext | null>(null);
  const clonedVoiceAudioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const voiceUploadRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const updateVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        const koVoices = voices.filter(v => v.lang.startsWith('ko') || v.lang.includes('KR'));
        setAvailableVoices(koVoices.length > 0 ? koVoices : voices);
        if (koVoices.length > 0 && !selectedVoiceURI) {
          setSelectedVoiceURI(koVoices[0].voiceURI);
        } else if (voices.length > 0 && !selectedVoiceURI) {
          setSelectedVoiceURI(voices[0].voiceURI);
        }
      };

      updateVoices();
      window.speechSynthesis.onvoiceschanged = updateVoices;
    }
  }, [selectedVoiceURI]);

  useEffect(() => {
    let animationId: number;
    const canvas = voiceCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let phase = 0;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const width = canvas.width;
      const height = canvas.height;
      
      // Horizontal baseline
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();

      ctx.strokeStyle = isPlayingVoice ? '#bef264' : 'rgba(163, 230, 53, 0.2)';
      ctx.lineWidth = 2;
      ctx.beginPath();

      if (isPlayingVoice) {
        for (let x = 0; x < width; x++) {
          const relativeX = x / width;
          const ampMod = Math.sin(relativeX * Math.PI);
          const y = height / 2 + 
            Math.sin(relativeX * 12 + phase) * 20 * ampMod + 
            Math.cos(relativeX * 6 - phase * 1.5) * 10 * ampMod;
          
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        phase += 0.15;
      } else {
        for (let x = 0; x < width; x++) {
          const relativeX = x / width;
          const ampMod = Math.sin(relativeX * Math.PI);
          const y = height / 2 + Math.sin(relativeX * 4 + phase) * 1.5 * ampMod;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        phase += 0.02;
      }
      ctx.stroke();

      animationId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [isPlayingVoice]);

  const applyVoicePreset = (preset: string) => {
    setVoicePreset(preset);
    
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const voices = window.speechSynthesis.getVoices();
      const koVoices = voices.filter(v => v.lang.startsWith('ko') || v.lang.includes('KR'));
      
      if (koVoices.length > 0) {
        if (preset === 'meditation') {
          // Find deep male voice for "심야 명상 안내"
          const maleVoice = koVoices.find(v => 
            v.name.includes('Minjun') || 
            v.name.includes('민준') || 
            v.name.includes('Sehyun') || 
            v.name.includes('세현') || 
            v.name.includes('Jinho') || 
            v.name.includes('진호') || 
            v.name.toLowerCase().includes('male')
          );
          if (maleVoice) {
            setSelectedVoiceURI(maleVoice.voiceURI);
          } else {
            setSelectedVoiceURI(koVoices[0].voiceURI);
          }
        } else {
          // Find clear female voice for other presets
          const femaleVoice = koVoices.find(v => 
            v.name.includes('Heami') || 
            v.name.includes('혜미') || 
            v.name.includes('Yuna') || 
            v.name.includes('유나') || 
            v.name.toLowerCase().includes('female')
          );
          if (femaleVoice) {
            setSelectedVoiceURI(femaleVoice.voiceURI);
          } else {
            setSelectedVoiceURI(koVoices[0].voiceURI);
          }
        }
      }
    }

    if (preset === 'healing') {
      setVoicePitch(0.95);
      setVoiceRate(0.80);
      setVoiceText(`숨 가쁜 하루의 끝에서, 우리는 잠시 멈춰 서서, 고요함을 찾습니다.

이곳은 자연의 품 안에서, 혹은 우리 마음 깊은 곳에서 발견하는 치유의 공간입니다.

따스한 햇살이 스며들고, 부드러운 바람이 속삭이는 곳.

때로는 잊고 지냈던 우리 안의 빛을 마주하고, 때로는 상처받았던 마음을 조용히 보듬어 주는 이야기.

이제, 당신의 영혼을 위한 가장 편안한 여정을 시작합니다.`);
    } else if (preset === 'meditation') {
      setVoicePitch(0.95);
      setVoiceRate(0.75);
      setVoiceText(`깊은 숨을 들이마시고, 천천히 내쉽니다.
당신의 모든 걱정과 무거운 마음을 이곳에 내려놓으세요.
이 순간, 오직 당신만을 위한 평온이 깃듭니다.`);
    } else if (preset === 'news') {
      setVoicePitch(1.0);
      setVoiceRate(1.0);
      setVoiceText(`오늘의 주요 소식을 전해드립니다. AI 음성 분석 기술이 한층 더 정밀해지며 사용자 맞춤형 음색 제어가 실시간으로 제공됩니다.`);
    } else if (preset === 'assistant') {
      setVoicePitch(1.05);
      setVoiceRate(1.1);
      setVoiceText(`안녕하세요! 무엇을 도와드릴까요? 오늘 하루도 기분 좋은 일만 가득하시길 바랍니다.`);
    }
  };

  const handlePlayVoice = () => {
    if (isPlayingVoice) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setIsPlayingVoice(false);
      stopAmbientDrone();
      return;
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      alert("이 브라우저는 음성 합성을 지원하지 않습니다.");
      return;
    }

    window.speechSynthesis.cancel();
    if (isPlayingClonedVoice) {
      setIsPlayingClonedVoice(false);
    }
    if (isPlayingFilteredAudio) {
      stopFilteredAudio();
    }
    stopAmbientDrone();

    const utterance = new SpeechSynthesisUtterance(voiceText);
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find(v => v.voiceURI === selectedVoiceURI) || voices.find(v => v.lang.startsWith('ko'));
    
    if (voice) {
      utterance.voice = voice;
    }

    // Dynamic pitch/rate clamping to prevent voice cracking on basic browser speech engines
    let finalPitch = voicePitch;
    let finalRate = voiceRate;

    if (isCleanVoiceEnabled) {
      // Clamping pitch to prevent sound cracking/robot noise entirely
      if (finalPitch < 0.95) finalPitch = 0.98; 
      if (finalRate < 0.75) finalRate = 0.78;   // Clamping minimum rate to keep voice flowing smoothly
    }

    utterance.pitch = finalPitch;
    utterance.rate = finalRate;

    utterance.onstart = () => {
      setIsPlayingVoice(true);
      if (isCleanVoiceEnabled) {
        startAmbientDrone(); // Play gorgeous healing ambient background pad to mask any robotic artifacts!
      }
    };
    
    const handleEnd = () => {
      setIsPlayingVoice(false);
      stopAmbientDrone();
    };

    utterance.onend = handleEnd;
    utterance.onerror = handleEnd;

    window.speechSynthesis.speak(utterance);
  };

  const handleRestoreOriginalVoice = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlayingVoice(false);
    setIsPlayingClonedVoice(false);
    stopAmbientDrone();
    stopClonedVoicePlayback();
    if (isPlayingFilteredAudio) {
      stopFilteredAudio();
    }
    
    setVoicePitch(1.0);
    setVoiceRate(1.0);
    setVoicePreset('custom');
    setIsCleanVoiceEnabled(false);
    
    console.log("Original voice parameters fully restored (Standard 1.0x).");
  };

  const stopClonedVoicePlayback = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlayingClonedVoice(false);
    stopAmbientDrone();
    if (clonedVoiceAudioSourceRef.current) {
      try {
        clonedVoiceAudioSourceRef.current.stop();
      } catch (e) {}
      clonedVoiceAudioSourceRef.current = null;
    }
    if (clonedVoiceAudioContextRef.current) {
      try {
        clonedVoiceAudioContextRef.current.close();
      } catch (e) {}
      clonedVoiceAudioContextRef.current = null;
    }
  };

  const handlePlayClonedVoice = async () => {
    if (isPlayingClonedVoice) {
      stopClonedVoicePlayback();
      return;
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      alert("이 브라우저는 음성 합성을 지원하지 않습니다.");
      return;
    }

    window.speechSynthesis.cancel();
    if (isPlayingVoice) {
      setIsPlayingVoice(false);
    }
    if (isPlayingFilteredAudio) {
      stopFilteredAudio();
    }
    stopAmbientDrone();

    const utterance = new SpeechSynthesisUtterance(clonedVoiceText);
    const voices = window.speechSynthesis.getVoices();
    
    // Choose selected voice or default korean voice
    const voice = voices.find(v => v.voiceURI === selectedVoiceURI) || voices.find(v => v.lang.startsWith('ko'));
    
    if (voice) {
      utterance.voice = voice;
    }

    // Since it's the CLONED voice reader, we optimize it specifically for a beautiful, rich, slightly deep healing tone
    // We target extremely comfortable, warm, non-cracking speed and pitch values matching the loaded profile!
    let finalPitch = voicePitch;
    let finalRate = voiceRate;

    if (isCleanVoiceEnabled) {
      if (finalPitch < 0.95) finalPitch = 0.98; 
      if (finalRate < 0.75) finalRate = 0.78;
    }

    utterance.pitch = finalPitch;
    utterance.rate = finalRate;

    // Hook word boundaries to trigger micro-grains of the user's authentic vocal timbre
    utterance.onboundary = (event) => {
      if (event.name === 'word') {
        playVoiceGrain();
      }
    };

    // Start playing the decoded recorded/uploaded audio as the "cloned sound wave" with real-time vocal filter overlay!
    const sourceUrl = recordedURL || uploadedAudioURL;
    if (sourceUrl && isCloned) {
      try {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        const audioCtx = new AudioContextClass();
        clonedVoiceAudioContextRef.current = audioCtx;

        const response = await fetch(sourceUrl);
        const arrayBuffer = await response.arrayBuffer();
        const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

        const sourceNode = audioCtx.createBufferSource();
        sourceNode.buffer = audioBuffer;
        sourceNode.loop = true; // loop to match text length
        clonedVoiceAudioSourceRef.current = sourceNode;

        // Sound shaping network: We design an ambient warm formant-boosting bandpass/lowpass filter
        // that wraps the voice in beautiful 3D resonance, replicating a high-end studio recording.
        const lowpass = audioCtx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 1800; // soft and warm, removes harsh high-frequency noise

        const peaking = audioCtx.createBiquadFilter();
        peaking.type = 'peaking';
        peaking.frequency.value = 350; // human warmth resonant frequency boost
        peaking.gain.value = 8.0;

        // Custom volume envelope to blend nicely with the TTS SpeechSynthesis
        const blendGain = audioCtx.createGain();
        blendGain.gain.value = 0.65; // Balanced timbre presence

        sourceNode.connect(lowpass);
        lowpass.connect(peaking);
        peaking.connect(blendGain);
        blendGain.connect(audioCtx.destination);

        // Play the custom voice resonance simultaneously!
        sourceNode.start(0);
      } catch (err) {
        console.warn('Failed to start real-time custom voice overlay:', err);
      }
    }

    utterance.onstart = () => {
      setIsPlayingClonedVoice(true);
      startAmbientDrone(); // background OM drone
    };

    const handleEnd = () => {
      stopClonedVoicePlayback();
    };

    utterance.onend = handleEnd;
    utterance.onerror = handleEnd;

    window.speechSynthesis.speak(utterance);
  };

  const handleUseClonedVoiceForTTS = () => {
    setSelectedVoiceURI('cloned-voice');
    setTimeout(() => {
      const element = document.getElementById('cloned-voice-card-section');
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        element.classList.add('ring-2', 'ring-neon');
        setTimeout(() => {
          element.classList.remove('ring-2', 'ring-neon');
        }, 1500);
      } else {
        const fallback = document.getElementById('voice-synthesis-section');
        if (fallback) {
          fallback.scrollIntoView({ behavior: 'smooth', block: 'center' });
          fallback.classList.add('ring-2', 'ring-neon');
          setTimeout(() => {
            fallback.classList.remove('ring-2', 'ring-neon');
          }, 1500);
        }
      }
    }, 100);
  };

  // Start recording user's voice
  const handleStartRecording = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
      alert('마이크 접근을 지원하지 않는 브라우저입니다.');
      return;
    }
    
    // Cancel any current synthetic playback or filtered audio
    if (isPlayingVoice) {
      window.speechSynthesis.cancel();
      setIsPlayingVoice(false);
    }
    if (isPlayingFilteredAudio) {
      stopFilteredAudio();
    }
    
    // Reset previous uploads and clone state to avoid collisions
    setUploadedAudioURL(null);
    setUploadedFileName('');
    setIsCloned(false);
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };
      
      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
        setRecordedBlob(blob);
        setRecordedURL(URL.createObjectURL(blob));
        setClonedVoiceName('내 목소리 모델 (학습 가능)');
      };
      
      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error('마이크 연결 실패:', err);
      alert('마이크 연결에 실패했습니다. 마이크 사용 권한을 허용해 주세요!');
    }
  };

  // Stop recording
  const handleStopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
      setIsRecording(false);
    }
  };

  // Play a tiny micro-grain play from the user's actual voice recording
  const playVoiceGrain = async () => {
    const sourceUrl = recordedURL || uploadedAudioURL;
    if (!sourceUrl || !clonedVoiceAudioContextRef.current) return;
    
    try {
      const audioCtx = clonedVoiceAudioContextRef.current;
      
      const response = await fetch(sourceUrl);
      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      
      const grainSource = audioCtx.createBufferSource();
      grainSource.buffer = audioBuffer;
      
      // Randomly offset the start of the grain within the voice recording
      const duration = audioBuffer.duration;
      const startTime = Math.random() * Math.max(0, duration - 0.4);
      
      const gainNode = audioCtx.createGain();
      gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.5, audioCtx.currentTime + 0.05);
      gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
      
      const bandpass = audioCtx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 1000;
      bandpass.Q.value = 1.0;
      
      grainSource.connect(bandpass);
      bandpass.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      
      grainSource.start(0, startTime, 0.4);
    } catch (e) {
      console.warn('Grain playback failed:', e);
    }
  };

  // Complete training and save voice profile persistently
  const completeVoiceTraining = async (audioUrl: string) => {
    try {
      const response = await fetch(audioUrl);
      const blob = await response.blob();
      
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64data = reader.result as string;
        
        const calculatedPitch = voicePitch || 1.0;
        const calculatedRate = voiceRate || 0.8;
        
        const nextId = (savedProfiles.length > 0 
          ? Math.max(...savedProfiles.map(p => parseInt(p.id) || 0)) + 1 
          : 1).toString();
          
        const profileName = newProfileName.trim() || (uploadedFileName ? `${uploadedFileName.substring(0, 12)} 복제 모델` : `내 목소리 모델 v${nextId}`);
        
        const newProfile: ClonedVoiceProfile = {
          id: nextId,
          name: profileName,
          pitch: calculatedPitch,
          rate: calculatedRate,
          filterType: activeFilter,
          audioDataUrl: base64data,
          createdAt: new Date().toLocaleDateString('ko-KR') + ' ' + new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }),
        };
        
        const updated = [...savedProfiles, newProfile];
        saveProfilesToStorage(updated);
        
        // Auto load it!
        loadVoiceProfile(newProfile);
        showToast(`'${profileName}' 목소리 복제 완료! 순번 #${nextId}번으로 라이브러리에 안전하게 저장되었습니다.`, 'success');
      };
      reader.readAsDataURL(blob);
    } catch (err) {
      console.error('Error saving trained voice:', err);
      showToast('목소리 추출 및 프로필 저장 중 오류가 발생했습니다.', 'error');
    }
  };

  // Load selected voice profile
  const loadVoiceProfile = (profile: ClonedVoiceProfile) => {
    setIsCloned(true);
    setClonedVoiceName(profile.name);
    setVoicePitch(profile.pitch);
    setVoiceRate(profile.rate);
    setActiveFilter(profile.filterType);
    
    // Set the source URLs to the loaded profile's audio base64 data
    setRecordedURL(profile.audioDataUrl);
    setUploadedAudioURL(null); // Clear active upload
    setUploadedFileName(profile.name);
    
    showToast(`목소리 모델 [${profile.name}] (순번 #${profile.id}) 불러오기 완료!`, 'success');
  };

  const handleSearchAndLoadProfile = () => {
    if (!profileSearchQuery.trim()) {
      showToast('불러올 목소리의 순번(#)이나 이름을 입력해 주세요.', 'info');
      return;
    }

    const query = profileSearchQuery.trim().toLowerCase();
    const matched = savedProfiles.find(p => p.id === query || p.name.toLowerCase().includes(query));
    
    if (matched) {
      loadVoiceProfile(matched);
      setProfileSearchQuery('');
    } else {
      showToast(`'${profileSearchQuery}'에 일치하는 목소리 프로필이 존재하지 않습니다.`, 'error');
    }
  };

  // Simulated Voice Clone Trainer
  const handleTrainVoiceModel = (sourceType?: 'mic' | 'upload') => {
    const audioUrl = sourceType === 'mic' ? recordedURL : sourceType === 'upload' ? uploadedAudioURL : (recordedURL || uploadedAudioURL);
    if (!audioUrl) {
      alert('분석하거나 복제할 오디오를 준비해 주세요. 마이크로 녹음하거나 비디오/오디오 파일을 업로드하시면 됩니다!');
      return;
    }
    
    setIsTrainingClone(true);
    setTrainingProgress(0);
    
    const interval = setInterval(() => {
      setTrainingProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setIsTrainingClone(false);
          setIsCloned(true);
          
          completeVoiceTraining(audioUrl);
          setSelectedVoiceURI('cloned-voice'); // Automatically select cloned voice on completion!
          return 100;
        }
        return prev + 10;
      });
    }, 120);
  };

  // Custom audio/video upload handler for extraction
  const handleVoiceUploadChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFileName(file.name);
    const fileURL = URL.createObjectURL(file);
    setUploadedAudioURL(fileURL);
    
    // Suggest profile name based on file name
    const cleanName = file.name.replace(/\.[^/.]+$/, "");
    setNewProfileName(cleanName.substring(0, 16) + ' 모델');
    
    // Clear previous mic recording and reset cloned status to ensure a fresh training session
    setRecordedURL(null);
    setRecordedBlob(null);
    setIsCloned(false); // require training
  };

  // Play audio with active filters (Web Audio API with native HTML5 fallback)
  const playFilteredAudio = async (audioUrl: string) => {
    if (isPlayingFilteredAudio) {
      stopFilteredAudio();
      return;
    }
    
    try {
      setIsPlayingFilteredAudio(true);
      
      // Set up Web Audio API nodes via fetch to decode buffer (avoids howling/dual playbacks)
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioContextClass();
      audioContextRef.current = audioCtx;
      
      const response = await fetch(audioUrl);
      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await audioCtx.decodeAudioBuffer(arrayBuffer);
      
      const source = audioCtx.createBufferSource();
      source.buffer = audioBuffer;
      audioSourceRef.current = source;
      
      let lastNode: AudioNode = source;
      
      if (activeFilter === 'healing') {
        const lowpass = audioCtx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 2200; // smooth warmth
        
        const peaking = audioCtx.createBiquadFilter();
        peaking.type = 'peaking';
        peaking.frequency.value = 350; // cozy resonant frequency
        peaking.gain.value = 7.0; // +7dB boost
        
        lastNode.connect(lowpass);
        lowpass.connect(peaking);
        
        if (isEchoEnabled) {
          const delay = audioCtx.createDelay();
          delay.delayTime.value = 0.22;
          
          const feedback = audioCtx.createGain();
          feedback.gain.value = 0.25;
          
          const dryWet = audioCtx.createGain();
          dryWet.gain.value = 0.45;
          
          delay.connect(feedback);
          feedback.connect(delay);
          
          peaking.connect(audioCtx.destination);
          peaking.connect(delay);
          delay.connect(dryWet);
          dryWet.connect(audioCtx.destination);
        } else {
          peaking.connect(audioCtx.destination);
        }
        
      } else if (activeFilter === 'meditation') {
        source.playbackRate.value = 0.85; // slower, relaxing, deep
        
        const lowpass = audioCtx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 1400; // dark, meditative
        
        const peaking = audioCtx.createBiquadFilter();
        peaking.type = 'peaking';
        peaking.frequency.value = 180; // deep sub-bass boost
        peaking.gain.value = 9.0;
        
        lastNode.connect(lowpass);
        lowpass.connect(peaking);
        
        if (isEchoEnabled) {
          const delay = audioCtx.createDelay();
          delay.delayTime.value = 0.4;
          
          const feedback = audioCtx.createGain();
          feedback.gain.value = 0.35;
          
          const dryWet = audioCtx.createGain();
          dryWet.gain.value = 0.5;
          
          delay.connect(feedback);
          feedback.connect(delay);
          
          peaking.connect(audioCtx.destination);
          peaking.connect(delay);
          delay.connect(dryWet);
          dryWet.connect(audioCtx.destination);
        } else {
          peaking.connect(audioCtx.destination);
        }
        
      } else if (activeFilter === 'radio') {
        const highpass = audioCtx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.value = 450;
        
        const lowpass = audioCtx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 3200;
        
        lastNode.connect(highpass);
        highpass.connect(lowpass);
        lowpass.connect(audioCtx.destination);
      } else {
        lastNode.connect(audioCtx.destination);
      }
      
      source.onended = () => {
        setIsPlayingFilteredAudio(false);
      };
      
      source.start(0);
    } catch (err) {
      console.warn('Web Audio buffer playback failed, falling back to direct play:', err);
      // Absolute bulletproof fallback: Play via standard Audio element!
      try {
        const simpleAudio = new Audio(audioUrl);
        (window as any).currentFilteredAudio = simpleAudio;
        simpleAudio.onended = () => setIsPlayingFilteredAudio(false);
        simpleAudio.onerror = () => setIsPlayingFilteredAudio(false);
        await simpleAudio.play();
      } catch (fallbackErr) {
        console.error('All playbacks failed:', fallbackErr);
        setIsPlayingFilteredAudio(false);
      }
    }
  };

  const stopFilteredAudio = () => {
    if ((window as any).currentFilteredAudio) {
      try {
        (window as any).currentFilteredAudio.pause();
        (window as any).currentFilteredAudio = null;
      } catch (e) {}
    }
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
      } catch (e) {}
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch (e) {}
    }
    setIsPlayingFilteredAudio(false);
  };

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const faceCameraInputRef = useRef<HTMLInputElement>(null);
  const pungsuCameraInputRef = useRef<HTMLInputElement>(null);
  const pungsuGalleryInputRef = useRef<HTMLInputElement>(null);
  const genericFileInputRef = useRef<HTMLInputElement>(null);
  const [cameraFacingMode, setCameraFacingMode] = useState<'user' | 'environment'>('user');
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const isTravelCategory = featureId === 'travel-guide' || featureId === 'travel-assistant';

  const isMobileOrTouchDevice = () =>
    typeof navigator !== 'undefined' &&
    (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
      navigator.maxTouchPoints > 1);

  const startCamera = async (facing: 'user' | 'environment' = 'user') => {
    setCameraError(null);
    setIsCameraReady(false);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (featureId === 'pungsu' && pungsuCameraInputRef.current) {
        pungsuCameraInputRef.current.click();
        return;
      }
      if (featureId === 'face' && faceCameraInputRef.current) {
        faceCameraInputRef.current.click();
        return;
      }
      setCameraError("이 브라우저에서는 실시간 카메라를 지원하지 않습니다. '사진 불러오기'를 이용해 주세요.");
      setIsCameraActive(true);
      return;
    }
    try {
      setCameraFacingMode(facing);
      setIsCameraActive(true);
    } catch (err: any) {
      console.error("Camera access error:", err);
      setCameraError("카메라를 시작할 수 없습니다. 기본 카메라 앱이나 사진 업로드를 이용해 주세요.");
      setIsCameraActive(true);
    }
  };

  const handleFaceTakePhotoClick = () => {
    if (isMobileOrTouchDevice() && faceCameraInputRef.current) {
      faceCameraInputRef.current.click();
      return;
    }
    void startCamera('user');
  };

  const handlePungsuTakePhotoClick = () => {
    if (isMobileOrTouchDevice() && pungsuCameraInputRef.current) {
      pungsuCameraInputRef.current.click();
      return;
    }
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      void startCamera('environment');
    } else if (pungsuCameraInputRef.current) {
      pungsuCameraInputRef.current.click();
    }
  };

  useEffect(() => {
    let currentStream: MediaStream | null = null;
    let cancelled = false;
    let readyTimeout: ReturnType<typeof setTimeout> | null = null;

    const setupCamera = async () => {
      if (!isCameraActive) {
        setIsCameraReady(false);
        setCameraError(null);
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError("현재 환경에서는 실시간 카메라 접근이 제한되어 있습니다. 아래 '기본 카메라 앱으로 찍기'를 이용해 주세요.");
        return;
      }
      if (videoRef.current && !videoRef.current.srcObject) {
        try {
          setCameraError(null);
          setIsCameraReady(false);
          currentStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: cameraFacingMode } },
            audio: false
          });
          if (cancelled) {
            currentStream.getTracks().forEach(track => track.stop());
            return;
          }
          const videoEl = videoRef.current;
          if (videoEl) {
            const markReady = () => {
              if (!cancelled && videoEl.videoWidth > 0) {
                setIsCameraReady(true);
                setCameraError(null);
                if (readyTimeout) clearTimeout(readyTimeout);
              }
            };
            videoEl.onloadedmetadata = () => {
              void videoEl.play().catch(() => {});
              markReady();
            };
            videoEl.oncanplay = markReady;
            videoEl.onplaying = markReady;
            videoEl.srcObject = currentStream;
            await videoEl.play().catch(() => {});
            markReady();

            readyTimeout = setTimeout(() => {
              if (!cancelled && (!videoRef.current || videoRef.current.videoWidth === 0)) {
                setCameraError("실시간 카메라 화면이 열리지 않았습니다. 아래 '기본 카메라 앱으로 찍기' 버튼을 눌러 촬영해 주세요.");
              }
            }, 3000);
          }
        } catch (err: any) {
          console.error("Failed to get stream in effect:", err);
          if (!cancelled) {
            setIsCameraReady(false);
            setCameraError("브라우저 카메라 권한이 없거나 제한된 화면입니다. 아래 '기본 카메라 앱으로 찍기' 또는 '사진 불러오기'를 이용해 주세요.");
          }
        }
      }
    };

    setupCamera();

    return () => {
      cancelled = true;
      if (readyTimeout) clearTimeout(readyTimeout);
      if (currentStream) {
        currentStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [isCameraActive, cameraFacingMode, featureId]);

  // Real-time canvas drawing engine for 512x512 Play Store App Icon with 3D Globe & Orbit Lines
  useEffect(() => {
    if (featureId === 'playstore-builder' && iconCanvasRef.current) {
      const canvas = iconCanvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // 1. Draw Background (Solid or Gradient)
      ctx.clearRect(0, 0, 512, 512);
      if (iconBgType === 'pure-black') {
        ctx.fillStyle = '#050505';
        ctx.fillRect(0, 0, 512, 512);
      } else if (iconBgType === 'dark-gradient') {
        const grad = ctx.createRadialGradient(256, 256, 50, 256, 256, 320);
        grad.addColorStop(0, '#10141b');
        grad.addColorStop(0.5, '#070a0e');
        grad.addColorStop(1, '#020304');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 512);
      } else {
        // Tech Blue-gray Cyber gradient
        const grad = ctx.createLinearGradient(0, 0, 0, 512);
        grad.addColorStop(0, '#0a0d13');
        grad.addColorStop(0.5, '#040508');
        grad.addColorStop(1, '#0e121a');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 512);
      }

      // 2. Draw Subtle Digital Matrix Grid Lines
      if (showGrid) {
        ctx.strokeStyle = 'rgba(0, 243, 255, 0.04)';
        ctx.lineWidth = 1;
        // Horizontal lines
        for (let i = 32; i < 512; i += 32) {
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(512, i);
          ctx.stroke();
        }
        // Vertical lines
        for (let i = 32; i < 512; i += 32) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, 512);
          ctx.stroke();
        }
      }

      // 3. Draw Tech Concentric HUD Circles & Corner Tick Marks
      if (showTechLines) {
        // Center Target Crosshair
        ctx.strokeStyle = 'rgba(0, 243, 255, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(256, 40); ctx.lineTo(256, 472);
        ctx.moveTo(40, 256); ctx.lineTo(472, 256);
        ctx.stroke();

        // Outer concentric circle
        ctx.strokeStyle = 'rgba(0, 243, 255, 0.1)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(256, 256, 230, 0, Math.PI * 2);
        ctx.stroke();

        // Middle dashed HUD circle
        ctx.strokeStyle = 'rgba(163, 230, 53, 0.12)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([6, 10]);
        ctx.beginPath();
        ctx.arc(256, 256, 200, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]); // Reset line dash

        // Corner futuristic frames (HUD Style)
        ctx.strokeStyle = 'rgba(0, 243, 255, 0.25)';
        ctx.lineWidth = 3;
        const cornerSize = 25;
        const padding = 35;
        // Top Left
        ctx.beginPath();
        ctx.moveTo(padding, padding + cornerSize);
        ctx.lineTo(padding, padding);
        ctx.lineTo(padding + cornerSize, padding);
        ctx.stroke();
        // Top Right
        ctx.beginPath();
        ctx.moveTo(512 - padding, padding + cornerSize);
        ctx.lineTo(512 - padding, padding);
        ctx.lineTo(512 - padding - cornerSize, padding);
        ctx.stroke();
        // Bottom Left
        ctx.beginPath();
        ctx.moveTo(padding, 512 - padding - cornerSize);
        ctx.lineTo(padding, 512 - padding);
        ctx.lineTo(padding + cornerSize, 512 - padding);
        ctx.stroke();
        // Bottom Right
        ctx.beginPath();
        ctx.moveTo(512 - padding, 512 - padding - cornerSize);
        ctx.lineTo(512 - padding, 512 - padding);
        ctx.lineTo(512 - padding - cornerSize, 512 - padding);
        ctx.stroke();
      }

      // Determine Neon Colors Based on Selected Theme
      const primaryColor = iconGlowColor === 'lime' ? '#a3e635' : '#00f3ff';
      const secondaryColor = iconGlowColor === 'cyan' ? '#00f3ff' : '#a3e635';

      // 4. Draw Magnificent 3D Cyber Globe (지구본)
      const globeRadius = 140;
      const cx = 256;
      const cy = 256;

      // Base globe sphere body with subtle radial gradient fill (glassy/deep effect)
      const globeBodyGrad = ctx.createRadialGradient(cx - 30, cy - 30, 10, cx, cy, globeRadius);
      globeBodyGrad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
      globeBodyGrad.addColorStop(0.8, 'rgba(2, 6, 23, 0.9)');
      globeBodyGrad.addColorStop(1, 'rgba(0, 0, 0, 0.95)');
      ctx.fillStyle = globeBodyGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, globeRadius, 0, Math.PI * 2);
      ctx.fill();

      // Soft glow backing for the sphere
      ctx.shadowColor = primaryColor;
      ctx.shadowBlur = glowIntensity * 1.2;
      ctx.strokeStyle = primaryColor === '#a3e635' ? 'rgba(163, 230, 53, 0.4)' : 'rgba(0, 243, 255, 0.4)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, globeRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0; // Reset shadow

      // Draw wireframe latitude and longitude lines CLIPPED to the globe circle
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, globeRadius, 0, Math.PI * 2);
      ctx.clip();

      // Draw Latitude Lines (Horizontal Curves)
      ctx.lineWidth = 1.2;
      const latAngles = [30, 60, -30, -60];
      latAngles.forEach((angle) => {
        const rad = (angle * Math.PI) / 180;
        const yOffset = globeRadius * Math.sin(rad);
        const rx = globeRadius * Math.cos(rad);
        const ry = rx * 0.22; // flattened ellipse factor

        ctx.strokeStyle = angle > 0 ? 'rgba(0, 243, 255, 0.18)' : 'rgba(163, 230, 53, 0.18)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + yOffset, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Draw Equator Line
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, globeRadius, globeRadius * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Draw Longitude Lines (Vertical Curves)
      ctx.lineWidth = 1.2;
      const longScales = [0.3, 0.6, 0.85];
      longScales.forEach((scale) => {
        ctx.strokeStyle = 'rgba(0, 243, 255, 0.18)';
        ctx.beginPath();
        ctx.ellipse(cx, cy, globeRadius * scale, globeRadius, 0, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Central Prime Meridian Line
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.beginPath();
      ctx.moveTo(cx, cy - globeRadius);
      ctx.lineTo(cx, cy + globeRadius);
      ctx.stroke();

      ctx.restore(); // Exit sphere clipping

      // 5. Draw Glowing Curved Orbital Rings (라운드 곡선 궤도)
      // Orbit Ring 1 (Tilted Negative)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-22 * Math.PI / 180);
      
      const ringGrad1 = ctx.createLinearGradient(-190, 0, 190, 0);
      ringGrad1.addColorStop(0, 'rgba(0, 243, 255, 0.1)');
      ringGrad1.addColorStop(0.5, '#00f3ff');
      ringGrad1.addColorStop(1, 'rgba(163, 230, 53, 0.1)');
      
      ctx.shadowColor = '#00f3ff';
      ctx.shadowBlur = glowIntensity * 0.8;
      ctx.strokeStyle = ringGrad1;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, globeRadius * 1.35, globeRadius * 0.38, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Satellite node on Ring 1
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(globeRadius * 1.15, -globeRadius * 0.18, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Orbit Ring 2 (Tilted Positive - Inverse theme)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(35 * Math.PI / 180);

      const ringGrad2 = ctx.createLinearGradient(-180, 0, 180, 0);
      ringGrad2.addColorStop(0, 'rgba(163, 230, 53, 0.1)');
      ringGrad2.addColorStop(0.5, '#a3e635');
      ringGrad2.addColorStop(1, 'rgba(0, 243, 255, 0.1)');

      ctx.shadowColor = '#a3e635';
      ctx.shadowBlur = glowIntensity * 0.8;
      ctx.strokeStyle = ringGrad2;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, globeRadius * 1.25, globeRadius * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Satellite node on Ring 2
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-globeRadius * 0.8, -globeRadius * 0.24, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 6. Draw Gradient Brand Text (e.g., ANY1 AI)
      ctx.shadowBlur = glowIntensity * 1.6;
      ctx.shadowColor = primaryColor;

      const textLen = brandText.length;
      const fontSize = textLen <= 4 ? 76 : textLen <= 7 ? 62 : 44;
      ctx.font = `italic 950 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Create a gorgeous gradient for the text
      const textGrad = ctx.createLinearGradient(120, 0, 390, 0);
      if (iconGlowColor === 'lime') {
        textGrad.addColorStop(0, '#bef264');
        textGrad.addColorStop(1, '#a3e635');
      } else if (iconGlowColor === 'cyan') {
        textGrad.addColorStop(0, '#22d3ee');
        textGrad.addColorStop(1, '#00f3ff');
      } else {
        // Hybrid Cyan-Lime
        textGrad.addColorStop(0, '#00f3ff');
        textGrad.addColorStop(0.5, '#ffffff');
        textGrad.addColorStop(1, '#a3e635');
      }

      // Draw a subtle dark backing plate under the text so it pops perfectly over the complex globe wires
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(5, 7, 12, 0.82)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1;
      
      const textY = 250;
      const textHeight = fontSize * 1.2;
      ctx.beginPath();
      ctx.roundRect(50, textY - textHeight/2, 412, textHeight, 16);
      ctx.fill();
      ctx.stroke();

      // Draw the neon text glow & text fill
      ctx.shadowBlur = glowIntensity * 1.8;
      ctx.shadowColor = primaryColor;
      ctx.fillStyle = textGrad;
      ctx.fillText(brandText.toUpperCase(), 256, textY);

      // Draw thick professional black outline around text to enhance readability
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#05070c';
      ctx.lineWidth = 4;
      ctx.strokeText(brandText.toUpperCase(), 256, textY);

      // Re-fill the text so the outline is strictly outside
      ctx.fillStyle = textGrad;
      ctx.fillText(brandText.toUpperCase(), 256, textY);

      // 7. Subtitle Info & Status Indicator
      ctx.shadowBlur = glowIntensity * 0.8;
      ctx.shadowColor = secondaryColor;
      ctx.font = '900 13px system-ui, monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('N E U R A L  A I  N E X U S', 256, 335);

      // Inner Core Status Pulse Dot
      ctx.shadowBlur = 10;
      ctx.shadowColor = '#00f3ff';
      ctx.fillStyle = '#00f3ff';
      ctx.beginPath();
      ctx.arc(256, 365, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Reset shadows
      ctx.shadowBlur = 0;
    }
  }, [brandText, iconBgType, iconGlowColor, showGrid, showTechLines, glowIntensity, featureId]);

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setIsCameraReady(false);
    setCameraError(null);
    setIsCameraActive(false);
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
      setCameraError("카메라 화면이 아직 준비되지 않았습니다. 아래 '기본 카메라 앱으로 찍기'를 눌러 바로 촬영해 주세요.");
      return;
    }
    const canvas = canvasRef.current || document.createElement('canvas');
    const rawW = video.videoWidth;
    const rawH = video.videoHeight;
    const maxSide = 1280;
    const scale = Math.min(1, maxSide / Math.max(rawW, rawH));
    canvas.width = Math.max(1, Math.round(rawW * scale));
    canvas.height = Math.max(1, Math.round(rawH * scale));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.save();
      if (cameraFacingMode === 'user') {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.restore();
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setSelectedImage(dataUrl);
      setSelectedFile(null);
      stopCamera();
    }
  };

  const compressImageFileToDataUrl = (file: File, maxDimension = 1280, quality = 0.85): Promise<string> => {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const maxSide = Math.max(img.width, img.height);
          const scale = maxSide > maxDimension ? maxDimension / maxSide : 1;
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            throw new Error('Canvas context unavailable');
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          URL.revokeObjectURL(objectUrl);
          resolve(dataUrl);
        } catch (err) {
          URL.revokeObjectURL(objectUrl);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            resolve(reader.result);
          } else {
            reject(new Error('이미지 파일을 읽지 못했습니다.'));
          }
        };
        reader.onerror = () => reject(new Error('이미지 파일을 읽지 못했습니다.'));
        reader.readAsDataURL(file);
      };
      img.src = objectUrl;
    });
  };

  const processSelectedImageFile = async (file: File) => {
    if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name)) {
      alert("이미지 파일(JPG, PNG, WEBP 등)만 업로드할 수 있습니다.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      alert("이미지 용량이 너무 큽니다. 25MB 이하의 사진을 사용해 주세요.");
      return;
    }
    try {
      const compressedDataUrl = await compressImageFileToDataUrl(file);
      setSelectedImage(compressedDataUrl);
      setSelectedFile(null);
      stopCamera();
    } catch (err: any) {
      alert(err?.message || "사진을 불러오는 중 오류가 발생했습니다.");
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processSelectedImageFile(file);
    }
    e.target.value = '';
  };

  const handleGenericFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        alert("파일 크기가 너무 큽니다. 10MB 이하의 파일을 사용해주세요.");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = (reader.result as string).split(',')[1];
        setSelectedFile({
          data: base64,
          mimeType: file.type,
          name: file.name
        });
        setSelectedImage(null); // Clear image if file is selected
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e?: React.FormEvent, customPrompt?: string, isWebIteration = false) => {
    e?.preventDefault();
    
    let finalPrompt = '';
    const calLabel = calendar === 'solar' ? '양력' : (isLeapMonth ? '음력 윤달' : '음력');
    if (featureId === 'saju' && !customPrompt) {
      if (sajuInputMode === 'direct') {
        finalPrompt = `사주명식 직접 입력: [년주: ${directYearStem}${directYearBranch}, 월주: ${directMonthStem}${directMonthBranch}, 일주: ${directDayStem}${directDayBranch}, 시주: ${directHourStem}${directHourBranch}], 출생년도: ${directBirthYear}년, 성별: ${gender === 'male' ? '남성' : '여성'}의 사주를 분석해주세요.`;
      } else {
        const timeDisplay = hour === 'unknown' ? '시간모름' : (hour.includes(':') ? `${hour.split(':')[0]}시 ${hour.split(':')[1]}분` : `${hour}시`);
        const namePrefix = sajuName.trim() ? `[고객 이름]: ${sajuName.trim()}님 (부르실 때 '${sajuName.trim()}님'이라고 불러 주세요)\n` : '';
        finalPrompt = `${namePrefix}${year}년 ${month}월 ${day}일 ${timeDisplay}생, ${calLabel}, ${gender === 'male' ? '남성' : '여성'}의 사주를 분석해주세요.`;
      }

      if (sajuClientQuestion.trim() || sajuConsultationTopic) {
        finalPrompt += `\n\n[🏛️ 철학관 1:1 맞춤 고객 상담 질의]\n- 상담 핵심 분야: ${sajuConsultationTopic || '고객 지정 맞춤 고민'}\n- 고객의 구체적인 상담 질문: "${sajuClientQuestion.trim() || sajuConsultationTopic}"\n\n위 질문에 대한 답을 가장 먼저, 쉬운 말로 짧고 분명하게 알려 주세요.`;
      }

      // 2026-12-16 일반인 맞춤 개편: 결과 본문 형식을 '쉬운 말 우선'으로 고정합니다.
      // (프롬프트 맨 끝에 두어 모델이 이 형식을 가장 강하게 따르게 합니다)
      finalPrompt += `\n\n[출력 형식 — 반드시 이대로]\n아래 제목 6개를 이 순서대로, 글자 그대로 사용해서 본문을 쓰세요.\n## 한눈에 보는 요약\n## 타고난 성격과 강점\n## 지금 운이 트이는 때\n## 조심하면 좋은 때\n## 지금 당장 해볼 수 있는 팁 3가지\n## 전문 만세력 상세\n\n[말투 — 꼭 지킬 것]\n'전문 만세력 상세' 앞의 다섯 부분에서는 천간·지지·십신·신살·격국·용신·대운·세운 같은 한자·명리 용어를 쓰지 말고, 60대 어르신도 바로 알아듣는 짧은 일상어로 쓰세요. 말투는 "~예요/~어요"로 하고, 시기는 '몇 년 몇 월'처럼 구체적으로 적으세요. '전문 만세력 상세' 안에서만 전문 용어를 써도 됩니다.`;
    } else if (featureId === 'naming' && !customPrompt) {
      const timeDisplay = hour === 'unknown' ? '시간모름' : (hour.includes(':') ? `${hour.split(':')[0]}시 ${hour.split(':')[1]}분` : `${hour}시`);
      finalPrompt = `${year}년 ${month}월 ${day}일 ${timeDisplay}생, ${calLabel}, ${gender === 'male' ? '남성' : '여성'}의 사주에 맞는 최고의 명품 추천 이름을 지어주세요. 성씨는 "${lastName}" 이며, 희망하는 이름 스타일이나 축복 내용은 "${namingWishes}" 입니다.`;
    } else {
      const basePrompt = customPrompt || prompt;
      if (featureId === 'creation' && youtubeUrl.trim()) {
        finalPrompt = `[참고 유튜브 동영상 링크: ${youtubeUrl}]\n\n위 유튜브 동영상의 내용을 분석하고 참고하여, 다음 요청에 맞춰 새로운 글/이야기를 창작해 주세요:\n${basePrompt || '이 동영상의 내용을 바탕으로 독창적이고 흥미로운 이야기를 작성해 주세요.'}`;
      } else if (featureId === 'web-gen' && !basePrompt.trim() && webReferenceUrl.trim()) {
        finalPrompt = `참고 링크(${webReferenceUrl.trim()})의 핵심 기능과 워크플로우를 실제로 동작하는 완성형 프로그램 코드로 제작해 주세요.`;
      } else {
        finalPrompt = basePrompt;
      }
    }

    if (!finalPrompt.trim() && !selectedImage && !selectedFile && !loading) return;

    if (featureId === 'web-gen' && !trialStatus.isAdmin && !trialStatus.hasWebDevPass) {
      openUpgradeCheckout('exhausted', title);
      setResponse(
        '프로그램·웹 제작 도우미는 무료 체험 없이 50,000원 이상 이용권(웹·개발 전용 패스 또는 1년 VIP 연간 이용권) 결제 후 바로 이용하실 수 있습니다.'
      );
      return;
    }

    const previousWebResponse = isWebIteration && featureId === 'web-gen' ? response : '';
    setLoading(true);
    setResponse('');
    setIsQuotaError(false);
    setIsApiKeyError(false);
    setWebExtractedSource(null);
    setWebAdminKeylessMode(false);
    setDirectSandboxActive(false);
    setSajuData(null);
    setFaceData(null);
    setNamingData(null);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getMembershipHeaders()
        },
        body: JSON.stringify({ 
          prompt: finalPrompt || (featureId === 'face'
            ? '이미지의 얼굴 관상을 정밀하게 분석하여 운세를 풀이해 주세요.'
            : featureId === 'pungsu'
              ? '첨부한 공간 사진을 풍수지리 관점에서 정밀하게 분석하여 공간 길흉과 비보 처방을 내려주세요.'
              : ''), 
          feature: title,
          image: selectedImage,
          file: selectedFile,
          customApiKey: customApiKey,
          ...(featureId === 'web-gen'
            ? {
                referenceUrl: webReferenceUrl.trim() || undefined,
                targetStack: webTargetStack,
                conversationContext: previousWebResponse || undefined
              }
            : {})
        }),
      });

      if (res.status === 402) {
        const errData = await parseJsonSafe(res).catch(() => ({}));
        if (errData?.code === 'FREE_TRIAL_EXHAUSTED' || errData?.code === 'DAILY_IP_FREE_LIMIT_REACHED') {
          notifyTrialUpdated({ freeRemaining: 0 });
        }
        openUpgradeCheckout('exhausted', title);
        setResponse(
          errData.error ||
            '전체 서비스 통합 무료 체험 2회를 모두 사용하셨습니다. 상단 또는 팝업의 [이용권 결제]에서 유료 이용권으로 전환하시면 무제한 이용하실 수 있습니다.'
        );
        return;
      }

      const data = await parseJsonSafe(res);

      if (!res.ok) {
        if (data?.code === 'AI_KEY_REQUIRED' || data?.code === 'AI_API_KEY_INVALID') {
          setIsApiKeyError(true);
        } else if (data?.code === 'AI_QUOTA_EXCEEDED') {
          setIsQuotaError(true);
        }
        throw new Error(data?.error || `서버 오류 (${res.status})`);
      }

      if (data._trial) {
        notifyTrialUpdated(data._trial);
      }
      if (data.extractedSource) {
        setWebExtractedSource(data.extractedSource);
      }
      setWebAdminKeylessMode(Boolean(data.adminKeylessMode));
      const rawText = data.text || '';

      
      // Extract map markers if travel related
      if (isTravelCategory) {
        const markerRegex = /\[MARKER:\s*(.*?),\s*(.*?),\s*(.*?)\]/g;
        let match;
        const newMarkers = [];
        while ((match = markerRegex.exec(rawText)) !== null) {
          const lat = parseFloat(match[2].trim());
          const lng = parseFloat(match[3].trim());
          if (!isNaN(lat) && !isNaN(lng)) {
            newMarkers.push({
              title: match[1].trim(),
              lat,
              lng
            });
          }
        }
        if (newMarkers.length > 0) {
          setMapMarkers(newMarkers);
          setMapCenter({ lat: newMarkers[0].lat, lng: newMarkers[0].lng });
        }
      }

      if (featureId === 'saju') {
        const jsonMatch = rawText.match(/```json\s*([\s\S]*?)\s*```/);
        const calKey = calendar === 'lunar' && isLeapMonth ? 'lunar-leap' : calendar;
        const currentKey = sajuInputMode === 'direct'
          ? `direct-${directBirthYear}-${directYearStem}${directYearBranch}-${directMonthStem}${directMonthBranch}-${directDayStem}${directDayBranch}-${directHourStem}${directHourBranch}-${gender}`
          : `${year}-${month}-${day}-${hour}-${calKey}-${gender}`;
        setShowSajuInputPanel(false);
        if (jsonMatch) {
          try {
            const parsed = JSON.parse(jsonMatch[1]);
            if (parsed.sajuChart) {
              setSajuData(parsed.sajuChart);
              sessionStorage.setItem('any1_saju_data', JSON.stringify(parsed.sajuChart));
              sessionStorage.setItem('any1_saju_key', currentKey);
              const cleanText = cleanBoilerplate(rawText.replace(/```json\s*[\s\S]*?\s*```/, '').trim());
              setResponse(cleanText);
              sessionStorage.setItem('any1_saju_response', cleanText);
            } else {
              const cleanedRaw = cleanBoilerplate(rawText);
              setResponse(cleanedRaw);
              sessionStorage.setItem('any1_saju_response', cleanedRaw);
              sessionStorage.setItem('any1_saju_key', currentKey);
            }
          } catch (e) {
            const cleanedRaw = cleanBoilerplate(rawText);
            setResponse(cleanedRaw);
            sessionStorage.setItem('any1_saju_response', cleanedRaw);
            sessionStorage.setItem('any1_saju_key', currentKey);
          }
        } else {
          const cleanedRaw = cleanBoilerplate(rawText);
          setResponse(cleanedRaw);
          sessionStorage.setItem('any1_saju_response', cleanedRaw);
          sessionStorage.setItem('any1_saju_key', currentKey);
        }
      } else if (featureId === 'face') {
        const jsonMatch = rawText.match(/```json\s*([\s\S]*?)\s*```/);
        if (jsonMatch) {
          try {
            const parsed = JSON.parse(jsonMatch[1]);
            if (parsed.faceAnalysis) {
              setFaceData(parsed.faceAnalysis);
              setResponse(rawText.replace(/```json\s*[\s\S]*?\s*```/, '').trim());
            } else {
              setResponse(rawText);
            }
          } catch (e) {
            setResponse(rawText);
          }
        } else {
          setResponse(rawText);
        }
      } else if (featureId === 'naming') {
        const jsonMatch = rawText.match(/```json\s*([\s\S]*?)\s*```/);
        const calKey = calendar === 'lunar' && isLeapMonth ? 'lunar-leap' : calendar;
        const namingKey = `${year}-${month}-${day}-${hour}-${calKey}-${gender}-${lastName}`;
        if (jsonMatch) {
          try {
            const parsed = JSON.parse(jsonMatch[1]);
            if (parsed.namingAnalysis) {
              setNamingData(parsed.namingAnalysis);
              sessionStorage.setItem('any1_naming_data', JSON.stringify(parsed.namingAnalysis));
              sessionStorage.setItem('any1_naming_key', namingKey);

              // Also sync Saju cache if sajuData is returned in the naming response
              if (parsed.namingAnalysis.sajuData) {
                const sajuKey = `${year}-${month}-${day}-${hour}-${calKey}-${gender}`;
                sessionStorage.setItem('any1_saju_data', JSON.stringify(parsed.namingAnalysis.sajuData));
                sessionStorage.setItem('any1_saju_key', sajuKey);
              }

              const cleanText = cleanBoilerplate(rawText.replace(/```json\s*[\s\S]*?\s*```/, '').trim());
              setResponse(cleanText);
              sessionStorage.setItem('any1_naming_response', cleanText);
            } else {
              const cleanedRaw = cleanBoilerplate(rawText);
              setResponse(cleanedRaw);
              sessionStorage.setItem('any1_naming_response', cleanedRaw);
              sessionStorage.setItem('any1_naming_key', namingKey);
            }
          } catch (e) {
            const cleanedRaw = cleanBoilerplate(rawText);
            setResponse(cleanedRaw);
            sessionStorage.setItem('any1_naming_response', cleanedRaw);
            sessionStorage.setItem('any1_naming_key', namingKey);
          }
        } else {
          const cleanedRaw = cleanBoilerplate(rawText);
          setResponse(cleanedRaw);
          sessionStorage.setItem('any1_naming_response', cleanedRaw);
          sessionStorage.setItem('any1_naming_key', namingKey);
        }
      } else if (featureId === 'pungsu') {
        const jsonMatch = rawText.match(/```json\s*([\s\S]*?)\s*```/);
        const currentKey = `${year}-${month}-${day}-${hour}-${calendar}-${gender}`;
        if (data.sajuChart) {
          sessionStorage.setItem('any1_saju_data', JSON.stringify(data.sajuChart));
          sessionStorage.setItem('any1_saju_key', currentKey);
        }
        setAnalyzedPungsuImage(selectedImage || null);
        if (jsonMatch) {
          try {
            const parsed = JSON.parse(jsonMatch[1]);
            if (parsed.pungsuAnalysis) {
              setPungsuData(parsed.pungsuAnalysis);
              sessionStorage.setItem('any1_pungsu_data', JSON.stringify(parsed.pungsuAnalysis));
              sessionStorage.setItem('any1_pungsu_key', currentKey);
              const cleanText = rawText.replace(/```json\s*[\s\S]*?\s*```/, '').trim();
              setResponse(cleanText);
              sessionStorage.setItem('any1_pungsu_response', cleanText);
            } else {
              setResponse(rawText);
              sessionStorage.setItem('any1_pungsu_response', rawText);
              sessionStorage.setItem('any1_pungsu_key', currentKey);
            }
          } catch (e) {
            setResponse(rawText);
            sessionStorage.setItem('any1_pungsu_response', rawText);
            sessionStorage.setItem('any1_pungsu_key', currentKey);
          }
        } else {
          setResponse(rawText);
          sessionStorage.setItem('any1_pungsu_response', rawText);
          sessionStorage.setItem('any1_pungsu_key', currentKey);
        }
      } else if (isTravelCategory) {
        // Strip [MARKER: ...] tags so they only appear on the map and do not clutter the chat response
        const cleanTravelText = rawText
          .replace(/\[MARKER:\s*[^,\]]+,\s*[^,\]]+,\s*[^\]]+\]/g, '')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
        setResponse(cleanTravelText);
      } else {
        setResponse(rawText);
      }
    } catch (err: any) {
      console.error("Submit error:", err);
      const errMsg = err.message || '';
      if (
        errMsg.toLowerCase().includes('quota') ||
        errMsg.toLowerCase().includes('exhausted') ||
        errMsg.toLowerCase().includes('limit') ||
        errMsg.toLowerCase().includes('429') ||
        errMsg.toLowerCase().includes('resource_exhausted')
      ) {
        setIsQuotaError(true);
      } else if (
        errMsg.includes('API') ||
        errMsg.includes('키') ||
        errMsg.toLowerCase().includes('api_key') ||
        errMsg.toLowerCase().includes('403') ||
        errMsg.toLowerCase().includes('400') ||
        errMsg.toLowerCase().includes('permission') ||
        errMsg.toLowerCase().includes('api key not valid')
      ) {
        setIsApiKeyError(true);
      }
      setResponse(`오류가 발생했습니다: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  /**
   * 2026-12-16 일반인 맞춤 개편: 첫 화면에서 '내 사주 바로 보기'를 누르고 들어오면
   * 생년월일시를 다시 누르게 하지 않고, 이 화면이 열리자마자 분석을 한 번 시작합니다.
   * easyStartToken 값이 바뀔 때마다 한 번씩만 실행됩니다.
   */
  const easyAutoRunTokenRef = useRef<number>(0);
  useEffect(() => {
    if (featureId !== 'saju') return;
    if (!easyStartToken || easyAutoRunTokenRef.current === easyStartToken) return;
    easyAutoRunTokenRef.current = easyStartToken;
    const timer = window.setTimeout(() => {
      void handleSubmit();
    }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [featureId, easyStartToken]);

  const handleSajuFollowUpSubmit = async (questionText?: string) => {
    const q = (questionText || sajuFollowUpQuestion).trim();
    if (!q || sajuConsulting) return;

    setSajuConsulting(true);
    try {
      let sajuContext = '';
      if (sajuData) {
        const pillarsSummary = sajuData.pillars?.map((p: any) => `${p.label}: ${p.heavenlyStem}${p.earthlyBranch}(${p.heavenlyStemTenGod}/${p.earthlyBranchTenGod})`).join(', ');
        const activeDaeun = sajuData.daeunList?.find((d: any) => d.isActive);
        const daeunInfo = activeDaeun ? `${activeDaeun.age}세 대운(${activeDaeun.heavenlyStem}${activeDaeun.earthlyBranch})` : '';
        const profileLine = sajuData.profile?.solarDate
          ? `[고객 생년월일]: ${sajuData.profile.solarDate} / ${sajuData.profile.lunarDate || ''} / ${sajuData.profile.isMale ? '남성' : '여성'}\n`
          : '';
        sajuContext = `${profileLine}[고객 사주명식]: ${pillarsSummary}\n[오행 구성]: 목(${sajuData.elements?.wood || 0}), 화(${sajuData.elements?.fire || 0}), 토(${sajuData.elements?.earth || 0}), 금(${sajuData.elements?.metal || 0}), 수(${sajuData.elements?.water || 0})${daeunInfo ? `\n[현재 대운]: ${daeunInfo}` : ''}\n\n`;
      }

      const promptPayload = `${sajuContext}[철학관 실시간 1:1 고객 추가 상담 질문]\n고객 질문: "${q}"\n\n대한민국 최고 권위 철학관의 수석 역학 상담가로서, 고객의 위 사주명조와 현재 대운·세운의 기운을 바탕으로 고객의 질문에 대해 친절하고 명쾌하게 1:1 맞춤 카운슬링을 제공해 주십시오. (기본 성격 원론 풀이는 생략하고, 질문에 대한 구체적인 시기(월/년), 유리한 선택, 피해야 할 흉한 시기, 실생활 개운 행동 비책을 명확히 전달해 주세요.)`;

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getMembershipHeaders()
        },
        body: JSON.stringify({
          prompt: promptPayload,
          feature: 'AI 정밀 만세력',
          customApiKey: customApiKey
        })
      });

      if (res.status === 402) {
        const errData = await parseJsonSafe(res).catch(() => ({}));
        if (errData?.code === 'FREE_TRIAL_EXHAUSTED' || errData?.code === 'DAILY_IP_FREE_LIMIT_REACHED') {
          notifyTrialUpdated({ freeRemaining: 0 });
        }
        openUpgradeCheckout('exhausted', '정밀 사주 1:1 추가 상담');
        throw new Error(errData.error || '전체 서비스 통합 무료 체험 2회를 모두 사용하셨습니다. 유료 이용권으로 전환해 주세요.');
      }

      const data = await parseJsonSafe(res);

      if (!res.ok) {
        throw new Error(data?.error || `상담 응답 생성 실패 (${res.status})`);
      }

      if (data._trial) {
        notifyTrialUpdated(data._trial);
      }
      const rawAnswer = data.text || '';
      const cleanAnswer = cleanBoilerplate(rawAnswer.replace(/```json\s*[\s\S]*?\s*```/, '').trim());

      const newHistoryItem = {
        question: q,
        answer: cleanAnswer,
        timestamp: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
      };

      const updatedHistory = [...sajuConsultationHistory, newHistoryItem];
      setSajuConsultationHistory(updatedHistory);
      sessionStorage.setItem('any1_saju_consultation_history', JSON.stringify(updatedHistory));
      setSajuFollowUpQuestion('');
    } catch (err: any) {
      console.error('Saju follow-up consultation error:', err);
      alert(`상담 중 오류가 발생했습니다: ${err.message}`);
    } finally {
      setSajuConsulting(false);
    }
  };

  const handleSuggestionClick = (suggestion: string) => {
    setPrompt(suggestion);
    handleSubmit(undefined, suggestion);
  };

  /**
   * 결과 화면 공유 문구: 결과 요약(사주 네 기둥·한 줄 요약) + 무료 체험 링크.
   * 링크에는 항상 ref=share 가 붙어 지인을 통해 들어온 방문을 구분합니다.
   */
  const buildResultShareMessage = () => {
    const shareUrl = buildFeatureShareUrl(featureId);
    const plainSnippet = (response || '')
      .replace(/```[\s\S]*?```/g, '')
      .replace(/[#>*_`]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 130);
    const pillarLine =
      Array.isArray(sajuData?.pillars) && sajuData.pillars.length > 0
        ? `내 사주 네 기둥: ${sajuData.pillars
            .map((p: any) =>
              `${String(p?.label || '').replace(/\s*\(.*\)\s*/g, '')} ${p?.heavenlyStem || ''}${p?.earthlyBranch || ''}`.trim()
            )
            .join(' · ')}`
        : '';
    const headline = featureId === 'saju' ? '내 2027 신년운세 미리 봤어요' : `[Any1 AI · ${title}]`;
    return [
      `✨ [Any1 AI] ${headline}`,
      pillarLine,
      plainSnippet ? `${plainSnippet}...` : description,
      `👉 너도 회원가입·결제 없이 무료로 보기: ${shareUrl}`
    ]
      .filter(Boolean)
      .join('\n');
  };

  /** 결과 공유 패널: 카톡·문자 공유(가능하면 OS 공유창, 막히면 문구 복사) */
  const handleShareResultPanel = async () => {
    const shareUrl = buildFeatureShareUrl(featureId);
    const outcome = await shareContentToKakaoOrClipboard({
      title: `${title} | Any1 AI`,
      text: buildResultShareMessage(),
      url: shareUrl
    });
    if (outcome === 'shared') {
      setResultShareNotice('공유 창을 열었어요. 카카오톡에서 보낼 친구를 고르면 끝!');
    } else if (outcome === 'copied') {
      setResultShareNotice('공유 문구와 링크를 복사했어요. 카톡 채팅창에 붙여넣기만 하면 됩니다.');
    } else if (outcome === 'cancelled') {
      setResultShareNotice('공유 창을 닫으셨어요. 문구를 복사하려면 아래 “내 사주 결과 링크 복사” 버튼을 눌러 주세요.');
    } else {
      setResultShareNotice('자동 복사가 막혀 있어요. 아래 "내 사주 결과 링크 복사" 버튼을 눌러 주세요.');
    }
  };

  /** '내 2027 운세·궁합 보내기': 신년운세 링크와 무료 궁합 링크를 함께 보냅니다. */
  const handleShareNewYearCompat = async () => {
    const sajuUrl = buildFeatureShareUrl('saju');
    const compatUrl = buildFeatureShareUrl('daily-fortune', { tab: 'compat' });
    const text = [
      '✨ [Any1 AI] 내 2027 신년운세·궁합 미리 봤어요',
      '2027년 돈 들어오는 달·조심할 달까지 무료로 볼 수 있어요.',
      `👉 내 2027 운세 무료로 보기: ${sajuUrl}`,
      `👉 우리 궁합 무료로 보기: ${compatUrl}`
    ].join('\n');
    const outcome = await shareContentToKakaoOrClipboard({
      title: 'Any1 AI · 2027 신년운세 & 무료 궁합',
      text,
      url: sajuUrl
    });
    if (outcome === 'shared') {
      setResultShareNotice('공유 창을 열었어요. 카카오톡에서 친구·가족을 고르면 끝!');
    } else if (outcome === 'copied') {
      setResultShareNotice('2027 운세·궁합 링크를 복사했어요. 카톡 채팅창에 붙여넣기만 하면 됩니다.');
    } else if (outcome === 'cancelled') {
      setResultShareNotice('공유 창을 닫으셨어요. 아래 “내 사주 결과 링크 복사” 버튼으로도 보낼 수 있어요.');
    } else {
      setResultShareNotice('자동 복사가 막혀 있어요. 아래 “내 사주 결과 링크 복사” 버튼을 눌러 주세요.');
    }
  };

  /** 결과 링크만 복사 (카톡 인앱 브라우저에서도 예전 방식으로 재시도) */
  const handleCopyResultLink = async () => {
    const shareUrl = buildFeatureShareUrl(featureId);
    const copiedOk = await copyTextToClipboard(shareUrl);
    setResultLinkCopied(copiedOk);
    setResultShareNotice(
      copiedOk
        ? '결과 링크를 복사했어요. 친구가 누르면 자기 생년월일만 넣고 무료로 볼 수 있습니다.'
        : '자동 복사가 막혀 있어요. 주소창의 링크를 길게 눌러 복사해 주세요.'
    );
    if (copiedOk) {
      setTimeout(() => setResultLinkCopied(false), 2500);
    }
  };

  /**
   * 2026-12-16 일반인 맞춤 개편:
   * 사주 결과를 '쉬운 말 본문'과 '전문 만세력 상세'로 나눕니다.
   * 서버 프롬프트가 본문 마지막에 '## 전문 만세력 상세' 제목을 붙여 주기 때문에,
   * 그 지점을 기준으로 잘라 전문 부분은 접이식 안에 넣습니다.
   */
  const sajuResultParts = (() => {
    if (featureId !== 'saju' || !response) return { easy: '', pro: '' };
    const marker = response.match(/^[ \t]*(?:#{1,4}[ \t]*)?전문[ \t]*만세력[ \t]*상세.*$/m);
    if (!marker || marker.index === undefined) return { easy: response, pro: '' };
    const easy = response.slice(0, marker.index).replace(/\n?\s*(?:---|\*\*\*)\s*$/, '').trim();
    const pro = response
      .slice(marker.index + marker[0].length)
      .replace(/^[ \t]*(?:#{1,4}[ \t]*)?전문[ \t]*만세력[ \t]*상세.*$/m, '')
      .trim();
    return { easy: easy || response, pro };
  })();

  const renderApiKeyBanner = () => {
    if (!trialStatus.isAdmin) return null;
    return (
      <div className="mb-8 border border-[#1D2B46] bg-[#0B1426] p-6 font-sans rounded-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 w-1 h-full bg-neon" />
        
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div className="space-y-1 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-neon">NEXUS QUOTA CONTROL</span>
              {customApiKey ? (
                <span className="text-[10px] px-2.5 py-0.5 bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 font-bold tracking-wider rounded-md flex items-center gap-1">
                  <Cpu size={10} /> 개인 전용 회선 활성화됨
                </span>
              ) : (
                <span className="text-[10px] px-2.5 py-0.5 bg-sky-500/15 border border-sky-400/35 text-sky-300 font-bold tracking-wider rounded-md flex items-center gap-1">
                  <HelpCircle size={10} /> 공용 서버 한도 공유 중
                </span>
              )}
            </div>
            <h4 className="text-[14px] font-bold text-white tracking-tight">
              {customApiKey ? "나만의 독립된 무제한 무료 API 한도 동작 중" : "처음부터 다른 방문자와 분리된 100% 무료 전용 한도 확보하기"}
            </h4>
            <p className="text-[11px] text-text-light/55 leading-relaxed max-w-3xl">
              {customApiKey ? (
                "축하합니다! 현재 다른 방문자들의 동시 테스트로 인한 한도 초과 오류와 상관없이, 본인의 전용 구글 한도로 쾌적하고 가장 신속하게 테스트하고 있습니다."
              ) : (
                "다수의 방문자가 동시에 테스트할 경우 서버의 일일 공용 한도가 조기 소진되어 분석이 전체 중단될 수 있습니다. 구글 계정으로 10초 만에 완전히 무료인 나만의 독립 API Key를 연동하시면, 처음부터 사이트 중단 걱정 없이 독점적인 최고 속도로 자유롭게 테스트하실 수 있습니다."
              )}
            </p>
          </div>

          <div className="w-full lg:w-auto shrink-0 space-y-2.5">
            {!customApiKey ? (
              <div className="flex flex-col sm:flex-row gap-2">
                <a 
                  href="https://aistudio.google.com/app/apikey" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 bg-[#070D19] border border-[#1D2B46] hover:border-neon/60 hover:text-neon text-[11px] font-bold text-center transition-all flex items-center justify-center gap-1.5 rounded-xl"
                >
                  <Key size={12} /> 무료 API Key 발급 (10초 소요) ↗
                </a>
                <div className="flex gap-2 flex-1">
                  <input
                    type="password"
                    value={embedKeyInput}
                    onChange={(e) => setEmbedKeyInput(e.target.value)}
                    placeholder="AIzaSy..."
                    className="bg-[#070D19] border border-[#1D2B46] px-3 py-2 text-xs text-text-light placeholder:text-text-light/25 outline-none focus:border-neon font-mono rounded-xl min-w-[150px] flex-grow"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = embedKeyInput.trim();
                      if (trimmed && onApiKeyChange) {
                        onApiKeyChange(trimmed);
                        setEmbedKeyInput('');
                      } else {
                        alert('올바른 API Key를 입력해 주세요 (AIzaSy로 시작하는 키)');
                      }
                    }}
                    className="px-4 py-2 bg-neon hover:bg-[#f2d488] text-bg-dark text-[11px] font-bold transition-all rounded-xl shrink-0 cursor-pointer"
                  >
                    연동 및 즉시 독립
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (onApiKeyChange) {
                    onApiKeyChange('');
                  }
                }}
                className="w-full lg:w-auto px-5 py-2.5 border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 text-[11px] font-bold transition-all rounded-xl cursor-pointer"
              >
                개인 전용 회선 해제 (공용 서버 복귀)
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const isWebDevFeature = featureId === 'web-gen';
  const isLightFreeFeature =
    featureId === 'creation' ||
    featureId === 'travel-guide' ||
    featureId === 'travel-assistant';

  const renderFreemiumStatusBar = () => {
    if (trialStatus.isAdmin) {
      return (
        <div className="mb-8 px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-400/45 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
            <Shield size={15} />
            <span>관리자 무제한 프리 패스 적용 중 · 결제·횟수 제한 없이 전 기능 무료 이용</span>
          </div>
          <span className="text-[11px] font-mono text-emerald-200/85">ADMIN FREE PASS</span>
        </div>
      );
    }
    if (isWebDevFeature && !trialStatus.hasWebDevPass) {
      return (
        <div className="mb-8 px-4 py-3.5 rounded-xl bg-amber-500/10 border border-amber-400/45 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-amber-200 font-bold">
            <Crown size={15} className="text-amber-300 shrink-0" />
            <span>
              프로그램·웹 제작 도우미는 무료 체험 없이 <strong className="text-white">50,000원 이상 이용권(웹·개발 전용 패스 또는 1년 VIP)</strong> 결제 후 즉시 이용 가능합니다.
            </span>
          </div>
          <button
            type="button"
            onClick={() => openUpgradeCheckout('exhausted', title)}
            className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-bg-dark text-xs font-black transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Crown size={12} />
            <span>50,000원 결제하기</span>
          </button>
        </div>
      );
    }
    if (trialStatus.membership?.active) {
      return (
        <div className="mb-8 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
            <Crown size={15} />
            <span>{trialStatus.membership.planName} 활성화됨 · 무제한 이용 중</span>
          </div>
          <span className="text-[11px] font-mono text-emerald-200/80">
            주문번호: {trialStatus.membership.orderId}
          </span>
        </div>
      );
    }
    if (isLightFreeFeature) {
      return (
        <div className="mb-8 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-emerald-200 font-semibold">
            <Cpu size={14} className="text-emerald-400 shrink-0" />
            <span>
              무료 개방 카테고리 · 사주·타로 2회 체험을 차감하지 않고 <strong className="text-white">하루 5회까지 무료 이용</strong> 가능합니다.
            </span>
          </div>
          <button
            type="button"
            onClick={() => openUpgradeCheckout('voluntary', title)}
            className="px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-emerald-400 text-emerald-300 hover:text-bg-dark border border-emerald-500/40 text-xs font-black transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Crown size={12} />
            <span>유료 무제한 전환</span>
          </button>
        </div>
      );
    }
    return (
      <div className="mb-8 px-4 py-3 rounded-xl bg-white/[0.02] border border-amber-400/30 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-text-light/85">
          <Cpu size={14} className={trialStatus.freeRemaining > 0 ? 'text-neon' : 'text-amber-400'} />
          {trialStatus.freeRemaining > 0 ? (
            <span>
              전체 통합 무료 체험{' '}
              <strong className="text-neon">
                {trialStatus.freeRemaining} / {trialStatus.freeTrialLimit}회
              </strong>{' '}
              남음 · 체험 후 유료 이용권으로 무제한 전환 가능
            </span>
          ) : (
            <span className="text-amber-300 font-bold">
              전체 통합 무료 체험 {trialStatus.freeTrialLimit}회를 모두 사용하셨습니다. 유료 이용권으로 전환하면 바로 무제한 이용 가능합니다.
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              openUpgradeCheckout(trialStatus.freeRemaining > 0 ? 'voluntary' : 'exhausted', title)
            }
            className="px-3.5 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400 text-amber-200 hover:text-bg-dark border border-amber-400/50 text-xs font-black transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Crown size={12} />
            <span>{trialStatus.freeRemaining > 0 ? '유료 이용권 전환하기' : '유료 이용권 결제·인증'}</span>
          </button>
        </div>
      </div>
    );
  };

  if (featureId === 'tts') {
    return (
      <div className="max-w-5xl mx-auto py-8 font-sans">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 border-l-4 border-neon pl-5"
        >
          <span className="text-[11px] tracking-[0.22em] font-bold text-neon uppercase mb-2 block">ANY1 AI STUDIO</span>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-3 text-white">{title}</h1>
          <p className="text-text-light/65 text-sm leading-relaxed max-w-2xl">{description}</p>
        </motion.div>

        {renderFreemiumStatusBar()}
        
        <TextToSpeechView />
      </div>
    );
  }

  if (featureId === 'voice-analysis') {
    return (
      <div className="max-w-5xl mx-auto py-8 font-sans">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 border-l-4 border-neon pl-5"
        >
          <span className="text-[11px] tracking-[0.22em] font-bold text-neon uppercase mb-2 block">ANY1 AI STUDIO</span>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-3 text-white">{title}</h1>
          <p className="text-text-light/65 text-sm leading-relaxed max-w-2xl">{description}</p>
        </motion.div>

        {renderFreemiumStatusBar()}
        
        <MyVoiceCloneView />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto py-8 font-sans">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6 border-l-4 border-neon pl-5"
      >
        <span className="text-[11px] tracking-[0.22em] font-bold text-neon uppercase mb-2 block">ANY1 AI STUDIO</span>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-3 text-white">{title}</h1>
        <p className="text-text-light/65 text-sm leading-relaxed max-w-2xl">{description}</p>
      </motion.div>

      {renderFreemiumStatusBar()}

      {featureId === 'web-gen' && (
        <div className="mb-8 space-y-5">
          {/* Top Mode Switcher: AI Code Builder vs Direct Code Paste & Run */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-2 rounded-2xl bg-[#0B1426] border border-[#1D2B46]">
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setWebWorkspaceMode('ai')}
                className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  webWorkspaceMode === 'ai'
                    ? 'bg-neon text-bg-dark shadow-lg'
                    : 'bg-[#070D19] text-text-light/75 border border-[#1D2B46] hover:border-neon/50 hover:text-white'
                }`}
              >
                <Sparkles size={14} />
                <span>AI로 프로그램 자동 제작</span>
              </button>
              <button
                type="button"
                onClick={() => setWebWorkspaceMode('direct')}
                className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  webWorkspaceMode === 'direct'
                    ? 'bg-emerald-400 text-bg-dark shadow-lg'
                    : 'bg-[#070D19] text-text-light/75 border border-[#1D2B46] hover:border-emerald-400/50 hover:text-white'
                }`}
              >
                <Play size={14} />
                <span>직접 코드 붙여넣기 · 즉시 실행</span>
              </button>
            </div>
            <span className="text-[11px] text-text-light/55 px-2 hidden md:inline">
              {webWorkspaceMode === 'direct'
                ? 'HTML · CSS · JS · React 코드를 붙여넣고 즉시 실행한 뒤 다른 곳용 완성 HTML로 복사하세요'
                : '관리자는 API 키 등록 없이도 즉시 코드 생성·테스트가 가능합니다'}
            </span>
          </div>

          {/* Direct Code Paste & Live Execution Playground */}
          {webWorkspaceMode === 'direct' && (
            <div className="p-5 sm:p-6 rounded-2xl bg-[#0B1426] border border-emerald-500/35 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-emerald-300 flex items-center gap-2">
                    <Code2 size={16} />
                    <span>직접 코드 입력 · 즉시 동작 테스트 (Sandbox Runner)</span>
                  </h3>
                  <p className="text-[11px] text-text-light/65 mt-1">
                    HTML, CSS+JS 조각, React JSX/TSX 코드를 넣고 <strong className="text-white">[코드 즉시 실행]</strong>을 누르면 바로 동작하는 화면이 실행됩니다.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'auto' as CodeFormatHint, label: '자동 감지' },
                    { id: 'html' as CodeFormatHint, label: 'HTML 전체' },
                    { id: 'fragment' as CodeFormatHint, label: 'HTML/JS 조각' },
                    { id: 'react' as CodeFormatHint, label: 'React JSX/TSX' }
                  ].map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => setDirectCodeFormat(fmt.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        directCodeFormat === fmt.id
                          ? 'bg-emerald-400 text-bg-dark border-emerald-400'
                          : 'bg-[#070D19] text-text-light/70 border-[#1D2B46] hover:text-white'
                      }`}
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDirectCodeFormat('html');
                    setDirectCodeInput(`<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>즉시 실행 할일 & 타이머 앱</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-white min-h-screen p-6 font-sans">
  <div class="max-w-lg mx-auto p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
    <h1 class="text-lg font-bold text-amber-300">✅ 실시간 작동 체크리스트 앱</h1>
    <form onsubmit="addTodo(event)" class="flex gap-2">
      <input id="todoIn" required placeholder="할 일을 입력하세요..." class="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs outline-none" />
      <button class="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-black">추가</button>
    </form>
    <ul id="list" class="space-y-2 text-xs"></ul>
  </div>
  <script>
    let todos = ['직접 코드 실행 테스트', '완성 HTML 복사해 다른 곳에 실행하기'];
    function render() {
      document.getElementById('list').innerHTML = todos.map((t, i) =>
        '<li class="flex justify-between items-center p-2.5 rounded-xl bg-slate-950 border border-slate-800"><span>' + t + '</span><button onclick="todos.splice(' + i + ',1);render()" class="text-rose-400 font-bold">삭제</button></li>'
      ).join('');
    }
    function addTodo(e) { e.preventDefault(); todos.unshift(document.getElementById('todoIn').value); e.target.reset(); render(); }
    render();
  </script>
</body>
</html>`);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#070D19] border border-[#1D2B46] hover:border-emerald-400/50 text-[11px] font-bold text-text-light/80 cursor-pointer"
                >
                  HTML 웹앱 샘플 불러오기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDirectCodeFormat('react');
                    setDirectCodeInput(`import React, { useState } from 'react';

export default function App() {
  const [items, setItems] = useState([
    { id: 1, title: '매출 정산 자동화', amount: 120000 },
    { id: 2, title: '디자인 리뉴얼', amount: 85000 }
  ]);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('50000');

  const addItem = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setItems([{ id: Date.now(), title, amount: Number(amount) || 0 }, ...items]);
    setTitle('');
  };

  const total = items.reduce((acc, cur) => acc + cur.amount, 0);

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6">
      <div className="max-w-lg mx-auto p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex justify-between items-center">
          <h1 className="text-lg font-bold text-emerald-300">⚛️ React 즉시 실행 계산기</h1>
          <span className="text-sm font-black text-amber-300">합계 {total.toLocaleString()}원</span>
        </div>
        <form onSubmit={addItem} className="flex gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="항목명" className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs" />
          <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-28 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs" />
          <button type="submit" className="px-4 py-2 bg-emerald-400 text-slate-950 rounded-xl text-xs font-black">추가</button>
        </form>
        <div className="space-y-2">
          {items.map((it) => (
            <div key={it.id} className="flex justify-between p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
              <span>{it.title}</span>
              <span className="font-bold text-amber-300">{it.amount.toLocaleString()}원</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}`);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#070D19] border border-[#1D2B46] hover:border-emerald-400/50 text-[11px] font-bold text-text-light/80 cursor-pointer"
                >
                  React JSX 샘플 불러오기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDirectCodeInput('');
                    setDirectSandboxActive(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#070D19] border border-red-500/30 text-[11px] font-bold text-red-300 hover:bg-red-500/15 cursor-pointer"
                >
                  입력창 비우기
                </button>
              </div>

              <textarea
                value={directCodeInput}
                spellCheck={false}
                onChange={(e) => setDirectCodeInput(e.target.value)}
                rows={12}
                placeholder="여기에 실행할 HTML, CSS+JavaScript 또는 React JSX/TSX 코드를 붙여넣으세요..."
                className="w-full rounded-xl bg-[#050914] border border-[#1D2B46] focus:border-emerald-400 p-4 text-xs font-mono text-sky-100 leading-relaxed outline-none resize-y"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] text-text-light/60">
                  ※ 복사 버튼은 React/JS 조각도 외부 브라우저·CodePen에서 바로 열리는 독립 HTML 문서로 변환해 복사합니다.
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={!directCodeInput.trim()}
                    onClick={async () => {
                      const lang = directCodeFormat === 'react' ? 'tsx' : 'html';
                      const { standaloneHtml } = buildStandaloneHtmlPackage(directCodeInput, lang, directCodeFormat);
                      try {
                        await navigator.clipboard.writeText(standaloneHtml);
                        setDirectCopied(true);
                        setTimeout(() => setDirectCopied(false), 2200);
                      } catch (err) {
                        console.error('Copy failed:', err);
                      }
                    }}
                    className="px-4 py-2.5 rounded-xl bg-[#070D19] hover:bg-white/10 border border-[#1D2B46] text-xs font-bold text-text-light flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    {directCopied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                    <span>{directCopied ? '외부 실행용 HTML 복사 완료!' : '다른 곳에서 바로 실행용 HTML 복사'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!directCodeInput.trim()}
                    onClick={() => {
                      if (!trialStatus.isAdmin && !trialStatus.hasWebDevPass) {
                        openUpgradeCheckout('exhausted', title);
                        return;
                      }
                      const langTag = directCodeFormat === 'react' ? 'tsx' : 'html';
                      setDirectSandboxActive(true);
                      setIsApiKeyError(false);
                      setIsQuotaError(false);
                      setWebExtractedSource(null);
                      setWebAdminKeylessMode(false);
                      setResponse(`\`\`\`${langTag}\n${directCodeInput.trim()}\n\`\`\``);
                      setTimeout(() => {
                        outputBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 80);
                    }}
                    className="px-6 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-bg-dark text-xs font-black flex items-center gap-1.5 shadow-lg cursor-pointer disabled:opacity-40"
                  >
                    <Play size={14} />
                    <span>코드 즉시 실행하기 ▶</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {featureId === 'playstore-builder' ? (
        <div className="space-y-10 mb-12">
          {/* Complete 4 Asset Package & Free Privacy Policy Download Center */}
          <PlayStoreAssetDownloadCenter />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left Column: Icon Creator */}
            <div className="lg:col-span-7 flex flex-col gap-6">
              <div className="p-8 border border-[#1D2B46] bg-[#0B1426] rounded-2xl flex flex-col items-center">
                <span className="text-[11px] font-bold tracking-wider uppercase text-neon mb-4 self-start">512 x 512 Realtime Preview</span>
              
              <div className="relative p-4 bg-[#070D19] border border-[#1D2B46] rounded-2xl mb-6 shadow-xl">
                <canvas 
                  ref={iconCanvasRef} 
                  width={512} 
                  height={512} 
                  className="w-[280px] h-[280px] md:w-[320px] md:h-[320px] bg-[#050810] border border-[#1D2B46] rounded-2xl"
                />
                <div className="absolute top-3 right-3 px-2.5 py-0.5 bg-neon text-bg-dark text-[9px] font-bold tracking-wider rounded-md uppercase">512px HD</div>
              </div>

              {/* Controls */}
              <div className="w-full space-y-5">
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-text-light/40 block mb-2 font-bold">Brand Text (1-6 Letters)</label>
                  <input 
                    type="text" 
                    value={brandText} 
                    onChange={(e) => setBrandText(e.target.value.substring(0, 6))}
                    className="w-full bg-bg-dark border border-border-dark p-3 text-white font-mono font-bold uppercase tracking-widest text-sm focus:border-neon outline-none"
                    placeholder="ANY1"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-widest text-text-light/40 block mb-2 font-bold">Background Style</label>
                    <div className="flex gap-2">
                      {[
                        { id: 'dark-gradient', name: 'Obsidian' },
                        { id: 'pure-black', name: 'Deep Black' },
                        { id: 'tech-pattern', name: 'Cyber Blue' }
                      ].map(bg => (
                        <button
                          key={bg.id}
                          type="button"
                          onClick={() => setIconBgType(bg.id)}
                          className={`flex-1 py-2.5 text-[9px] font-black uppercase tracking-widest border transition-all ${
                            iconBgType === bg.id ? 'bg-neon text-bg-dark border-neon' : 'text-text-light/40 border-border-dark hover:border-neon/50'
                          }`}
                        >
                          {bg.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[9px] font-black uppercase tracking-widest text-text-light/40 block mb-2 font-bold">Neon Theme</label>
                    <div className="flex gap-2">
                      {[
                        { id: 'cyan-lime', name: 'Hybrid' },
                        { id: 'cyan', name: 'Cyan' },
                        { id: 'lime', name: 'Lime' }
                      ].map(color => (
                        <button
                          key={color.id}
                          type="button"
                          onClick={() => setIconGlowColor(color.id)}
                          className={`flex-1 py-2.5 text-[9px] font-black uppercase tracking-widest border transition-all ${
                            iconGlowColor === color.id ? 'bg-neon text-bg-dark border-neon' : 'text-text-light/40 border-border-dark hover:border-neon/50'
                          }`}
                        >
                          {color.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Toggles */}
                <div className="grid grid-cols-2 gap-4 pt-1">
                  <button 
                    type="button"
                    onClick={() => setShowGrid(!showGrid)}
                    className={`py-2 px-4 border text-[9px] font-black uppercase tracking-widest transition-all flex items-center justify-between ${
                      showGrid ? 'border-neon/40 text-neon bg-neon/5' : 'border-border-dark text-text-light/30'
                    }`}
                  >
                    <span>Matrix Grid</span>
                    <span>{showGrid ? 'ON' : 'OFF'}</span>
                  </button>
                  <button 
                    type="button"
                    onClick={() => setShowTechLines(!showTechLines)}
                    className={`py-2 px-4 border text-[9px] font-black uppercase tracking-widest transition-all flex items-center justify-between ${
                      showTechLines ? 'border-neon/40 text-neon bg-neon/5' : 'border-border-dark text-text-light/30'
                    }`}
                  >
                    <span>HUD Guides</span>
                    <span>{showTechLines ? 'ON' : 'OFF'}</span>
                  </button>
                </div>

                {/* Glow slider */}
                <div className="pt-2">
                  <div className="flex justify-between text-[9px] font-black uppercase tracking-widest text-text-light/40 mb-1.5">
                    <span>Neon Glow Intensity</span>
                    <span className="text-neon">{glowIntensity}px</span>
                  </div>
                  <input 
                    type="range" 
                    min="5" 
                    max="35" 
                    value={glowIntensity}
                    onChange={(e) => setGlowIntensity(parseInt(e.target.value))}
                    className="w-full accent-neon cursor-pointer h-1 bg-border-dark"
                  />
                </div>

                {/* Download trigger */}
                <button
                  type="button"
                  onClick={() => {
                    if (iconCanvasRef.current) {
                      const link = document.createElement('a');
                      link.download = `${brandText.toLowerCase()}_ai_playstore_icon.png`;
                      link.href = iconCanvasRef.current.toDataURL('image/png');
                      link.click();
                    }
                  }}
                  className="w-full py-4 rounded-xl bg-neon text-bg-dark font-bold tracking-wider text-xs hover:bg-[#f2d488] transition-all cursor-pointer active:scale-[0.98]"
                >
                  Download 512x512 PNG Icon
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Deployment Hub */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            {/* Domain Copy Box */}
            <div className="p-8 border border-[#1D2B46] bg-[#0B1426] rounded-2xl">
              <span className="text-[11px] font-bold tracking-wider uppercase text-neon mb-3 block">Connected Web App URL</span>
              <p className="text-xs text-text-light/55 mb-5 leading-relaxed">구글 플레이스토어 앱(Webview / TWA) 패키징 시 앱 시작 주소(Start URL)에 연동할 전용 웹 주소입니다.</p>
              
              <div className="flex gap-2 bg-[#070D19] border border-[#1D2B46] rounded-xl p-3 items-center">
                <span className="font-mono text-xs text-text-light/85 truncate flex-1 select-all">
                  {typeof window !== 'undefined' ? window.location.origin : 'https://ojust.kr'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const url = typeof window !== 'undefined' ? window.location.origin : 'https://ojust.kr';
                    navigator.clipboard.writeText(url);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className={`px-4 py-1.5 rounded-lg text-[10px] font-bold transition-all shrink-0 cursor-pointer ${
                    copied ? 'bg-neon text-bg-dark' : 'bg-[#0B1426] border border-[#1D2B46] hover:border-neon/50 text-white'
                  }`}
                >
                  {copied ? 'Copied! ⚡' : 'Copy'}
                </button>
              </div>
            </div>

            {/* Step-by-Step Play Store Release Guide & Keystore Generator */}
            <div className="p-6 md:p-8 border border-[#1D2B46] bg-[#0B1426] rounded-2xl flex-grow">
              <PlayStorePackagingGuide />
            </div>

          </div>
        </div>
      </div>
      ) : (
        <>
          {/* Voice Analysis & Studio Form */}
          {featureId === 'voice-analysis' && (
            <>
              <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-10 grid grid-cols-1 lg:grid-cols-12 gap-8"
            >
              {/* Left Column: Voice Synthesis Controls */}
              <div className="lg:col-span-7 flex flex-col gap-6">
                <div id="voice-synthesis-section" className="p-8 border border-[#1D2B46] bg-[#0B1426] rounded-2xl flex flex-col transition-all duration-300">
                  <div className="flex justify-between items-center mb-6">
                    <span className="text-[11px] font-bold tracking-wider uppercase text-neon">AI VOICE ENGINE & WAVEFORM</span>
                    <span className="px-2.5 py-0.5 bg-neon text-bg-dark text-[9px] font-bold tracking-wider rounded-md uppercase">
                      {isPlayingVoice ? 'Synthesizing...' : 'Live Ready'}
                    </span>
                  </div>

                  {/* Waveform Visualization Canvas */}
                  <div className="relative p-6 bg-[#070D19] border border-[#1D2B46] rounded-2xl mb-6 flex flex-col items-center">
                    <canvas 
                      ref={voiceCanvasRef} 
                      width={600} 
                      height={120} 
                      className="w-full h-[120px] bg-[#050A14] rounded-xl border border-[#1D2B46]/60"
                    />
                    <div className="absolute top-3 right-3 flex items-center gap-2 text-[9px] font-bold text-text-light/40">
                      <Mic2 size={10} className={isPlayingVoice ? "text-neon" : ""} />
                      <span>REALTIME WEB SPEECH ENGINE</span>
                    </div>
                  </div>

                  {/* Custom System Voice Selection */}
                  <div className="space-y-4 mb-6">
                    <div>
                      <label className="text-[9px] font-black uppercase tracking-widest text-text-light/40 block mb-2 font-bold">Available Voices on Your Device (브라우저 지원 성우)</label>
                      <div className="relative">
                        <select 
                          value={selectedVoiceURI} 
                          onChange={(e) => setSelectedVoiceURI(e.target.value)}
                          className="w-full bg-bg-dark border border-border-dark p-3 pr-10 text-text-light font-bold text-xs focus:border-neon outline-none appearance-none"
                        >
                          {isCloned && (
                            <option value="cloned-voice">
                              ✨ {clonedVoiceName} (AI 복제 성우 - 실시간 힐링 필터 자동적용됨)
                            </option>
                          )}
                          {availableVoices.length > 0 ? (
                            availableVoices.map(voice => (
                              <option key={voice.voiceURI} value={voice.voiceURI}>
                                {voice.name} ({voice.lang}) {voice.localService ? '[Local]' : ''}
                              </option>
                            ))
                          ) : (
                            <option value="">No SpeechSynthesis Voices Found (기본 한국어 성우 자동 매칭)</option>
                          )}
                        </select>
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-text-light/40">
                          <Settings size={14} />
                        </div>
                      </div>
                    </div>

                    {/* Presets Grid */}
                    <div>
                      <label className="text-[9px] font-black uppercase tracking-widest text-text-light/40 block mb-2 font-bold">AI Voice Tone Presets (성우 톤 프리셋)</label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                          { id: 'healing', label: '힐링 다큐멘터리', desc: '중저음의 부드러운 여성' },
                          { id: 'meditation', label: '심야 명상 안내', desc: '깊은 울림의 중저음 남성' },
                          { id: 'news', label: '뉴스 아나운서', desc: '단정하고 지적인 여성' },
                          { id: 'assistant', label: '경쾌한 AI 비서', desc: '밝고 에너제틱한 비서' },
                        ].map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => applyVoicePreset(preset.id)}
                            className={`p-3 border text-left transition-all flex flex-col justify-between h-[74px] ${
                              voicePreset === preset.id 
                                ? 'border-neon bg-neon/10 text-neon' 
                                : 'border-border-dark bg-white/5 hover:border-neon/40 text-text-light/80'
                            }`}
                          >
                            <span className="text-[10px] font-black uppercase tracking-wide truncate block">{preset.label}</span>
                            <span className="text-[8px] text-text-light/40 block leading-tight">{preset.desc}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Micro parameters */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                      <div className="p-4 bg-white/5 border border-white/5 space-y-2">
                        <div className="flex justify-between items-center text-[9px] font-black uppercase tracking-widest text-text-light/40">
                          <span>Pitch / Frequency (음높이)</span>
                          <span className="text-neon">{voicePitch.toFixed(2)}x</span>
                        </div>
                        <input 
                          type="range" 
                          min="0.5" 
                          max="1.5" 
                          step="0.05"
                          value={voicePitch}
                          onChange={(e) => {
                            setVoicePitch(parseFloat(e.target.value));
                            setVoicePreset('custom');
                          }}
                          className="w-full accent-neon cursor-pointer h-1 bg-white/10"
                        />
                        <div className="flex justify-between text-[8px] text-text-light/30">
                          <span>Deep Low (중저음)</span>
                          <span>High Pitch (고음)</span>
                        </div>
                      </div>

                      <div className="p-4 bg-white/5 border border-white/5 space-y-2">
                        <div className="flex justify-between items-center text-[9px] font-black uppercase tracking-widest text-text-light/40">
                          <span>Speaking Speed / Rate (말하기 속도)</span>
                          <span className="text-neon">{voiceRate.toFixed(2)}x</span>
                        </div>
                        <input 
                          type="range" 
                          min="0.5" 
                          max="1.5" 
                          step="0.05"
                          value={voiceRate}
                          onChange={(e) => {
                            setVoiceRate(parseFloat(e.target.value));
                            setVoicePreset('custom');
                          }}
                          className="w-full accent-neon cursor-pointer h-1 bg-white/10"
                        />
                        <div className="flex justify-between text-[8px] text-text-light/30">
                          <span>Slow (차분함)</span>
                          <span>Fast (경쾌함)</span>
                        </div>
                      </div>
                    </div>

                    {/* Clean Voice Guard Toggle */}
                    <div className="p-3 bg-neon/10 border border-neon/20 rounded flex items-center justify-between gap-4 mt-4">
                      <div className="space-y-0.5">
                        <span className="text-[10px] font-black text-neon block">🛡️ 초고음질 스마트 보호 필터 (권장)</span>
                        <p className="text-[8px] text-text-light/70 font-semibold leading-relaxed">
                          피치/속도가 너무 낮아질 때 발생하는 브라우저 고유의 지직거림·음성 갈라짐을 완벽 방지하고, 136.1Hz 아늑한 명상 배경 음향(OM Drone)을 감미롭게 배합해 송출합니다.
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer shrink-0">
                        <input 
                          type="checkbox" 
                          checked={isCleanVoiceEnabled} 
                          onChange={(e) => setIsCleanVoiceEnabled(e.target.checked)}
                          className="sr-only peer"
                        />
                        <div className="w-8 h-4.5 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-neon"></div>
                      </label>
                    </div>
                  </div>

                  {/* Play Controls */}
                  <div className="flex gap-4">
                    <button
                      type="button"
                      onClick={handlePlayVoice}
                      className="flex-1 py-4 rounded-xl bg-neon text-bg-dark font-bold tracking-wider text-xs hover:bg-[#f2d488] transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isPlayingVoice ? (
                        <>
                          <Square size={14} fill="currentColor" />
                          Stop Playback
                        </>
                      ) : (
                        <>
                          <Play size={14} fill="currentColor" />
                          Listen Voice (음성 테스트하기)
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column: Audio Engineering & Guide */}
              <div className="lg:col-span-5 flex flex-col gap-6">
                <div className="p-8 border border-[#1D2B46] bg-[#0B1426] rounded-2xl flex flex-col h-full">
                  <span className="text-[11px] font-bold tracking-wider uppercase text-neon mb-4 block">Script Editor (대본 및 엔지니어링 가이드)</span>
                  
                  <textarea
                    value={voiceText}
                    onChange={(e) => setVoiceText(e.target.value)}
                    className="w-full bg-[#070D19] border border-[#1D2B46] rounded-xl p-4 text-xs font-medium text-text-light leading-relaxed h-[180px] focus:border-neon outline-none font-sans mb-4 resize-none"
                    placeholder="여기에 나레이션 스크립트를 입력하세요..."
                  />

                  {/* AI Cloned Voice Usage Guide Notice */}
                  {isCloned && (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="p-4 bg-neon/10 border border-neon/30 rounded-xl space-y-2 mb-4"
                    >
                      <div className="flex items-center gap-2 text-[11px] font-bold tracking-wider text-neon">
                        <Sparkles size={12} className="text-neon" />
                        <span>복제된 목소리로 다른 대본 읽는 방법</span>
                      </div>
                      <p className="text-[11px] text-text-light/85 leading-relaxed">
                        성공적으로 목소리 복제가 완료되었습니다! 복제된 목소리로 새로운 텍스트를 읽히시려면 아래 순서대로 실행해 주세요:
                      </p>
                      <ol className="text-[11px] text-text-light/80 space-y-1 pl-4 list-decimal leading-relaxed">
                        <li>좌측 <span className="text-neon font-bold">브라우저 지원 성우</span> 선택창에서 <span className="text-white font-bold">&quot;✨ {clonedVoiceName}&quot;</span> 옵션이 선택되어 있는지 확인합니다. (완료 시 자동 선택됨)</li>
                        <li>위의 <span className="text-neon font-bold">Script Editor (대본 입력창)</span>에 읽히고 싶은 새로운 한글 텍스트를 자유롭게 입력해 주세요.</li>
                        <li>좌측 하단의 <span className="text-neon font-bold">Listen Voice (음성 테스트하기)</span> 버튼을 클릭하면, 복제된 목소리 톤과 속도로 새로운 대본을 낭독해 드립니다!</li>
                      </ol>
                    </motion.div>
                  )}

                  {/* Audio Engineering Instructions */}
                  <div className="p-4 bg-[#070D19] border border-[#1D2B46] rounded-xl space-y-3 mb-4 overflow-y-auto max-h-[140px] scrollbar-thin">
                    <div className="flex items-center gap-2 text-[11px] font-bold text-neon">
                      <Info size={12} />
                      <span>중저음 부드러운 목소리 연출 가이드</span>
                    </div>
                    <ul className="text-[11px] text-text-light/70 space-y-1.5 leading-relaxed list-disc list-inside">
                      <li><strong className="text-neon">Pitch:</strong> 힐링 톤을 위해 <span className="text-neon tabular-nums">0.8x - 0.9x</span> 범위로 낮추는 것을 추천합니다.</li>
                      <li><strong className="text-neon">Speed:</strong> 다큐멘터리 연출은 <span className="text-neon tabular-nums">0.75x</span> 전후로 차분하게 설정해야 여운이 깊어집니다.</li>
                      <li><strong className="text-neon">전문 제작 방법:</strong> 상용 AI 제작(Typecast, ElevenLabs 등) 활용 시 <strong className="text-white">성우 프리셋 &apos;다큐멘터리/힐링&apos;</strong>을 선택하고, 세부 속도를 <strong className="text-white">-15%</strong> 감속 조정하십시오.</li>
                    </ul>
                  </div>

                  {/* Cracked Voice Troubleshooting Advice */}
                  <div className="p-4 bg-red-500/10 border border-red-500/25 rounded-xl space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[11px] font-bold text-red-300">
                        <Sparkles size={12} className="text-red-400" />
                        <span>Q. 목소리가 뚝뚝 끊기거나 갈라지나요?</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleRestoreOriginalVoice}
                        className="px-2.5 py-1.5 bg-red-500/20 hover:bg-red-500/35 text-red-200 border border-red-500/35 text-[10px] font-bold rounded-lg transition-all cursor-pointer"
                      >
                        원음 복원 (Standard 1.0x)
                      </button>
                    </div>
                    <p className="text-[11px] text-text-light/75 leading-relaxed">
                      <strong className="text-white block mb-1">원인과 즉각적인 해결책:</strong>
                      1. <strong className="text-red-300">브라우저 내장 엔진의 한계:</strong> 웹 표준 재생기(Web Speech API)는 음높이(Pitch)나 속도를 기본값(<span className="text-white">1.0x</span>) 미만으로 크게 낮출 경우, 고성능 AI 보정 필터가 없어 음역대가 지직거리거나 갈라지는 기계음 현상이 자연스럽게 발생합니다.
                      <br />
                      2. <strong className="text-white">가장 쉬운 해결책:</strong> 우측 상단의 <strong className="text-red-300">&apos;원음 복원&apos;</strong> 버튼을 누르고 <strong className="text-neon">1.0x 표준 배율</strong>로 재생해 보세요. 갈라짐 없이 매우 깨끗하고 유연한 음색을 확인하실 수 있습니다.
                      <br />
                      3. <strong className="text-white">고품질 성우 추천:</strong> 브라우저로 <strong className="text-white">Microsoft Edge</strong>를 사용하시면 목록에서 <strong className="text-neon">Natural(온라인 자연어 성우)</strong>을 선택하여 피치 조절 시에도 전혀 갈라짐 없는 초고품질 오디오를 들으실 수 있습니다.
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* AI Custom Voice Cloning & Video Audio Transformation Studio */}
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="mb-10 p-8 border border-[#1D2B46] bg-[#0B1426] rounded-2xl flex flex-col gap-8"
            >
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-2 h-2 bg-neon rounded-full" />
                  <span className="text-[11px] font-bold tracking-wider uppercase text-neon">ANY1 AI CUSTOM VOICE CLONE & TRANSFORM STUDIO</span>
                </div>
                <h3 className="text-xl font-bold tracking-tight text-white mb-2">커스텀 보이스 복제 및 오디오 변환 스튜디오</h3>
                <p className="text-xs text-text-light/60 leading-relaxed max-w-4xl">
                  일레븐렙스(ElevenLabs) 같은 유료 외부 사이트에 갈 필요 없이, 본 어플리케이션 내에서 마이크로 자신의 목소리를 직접 녹음하여 AI 힐링 보이스로 복제·학습하거나, 소리가 좋은 외부 동영상/오디오 파일을 올려 실시간으로 음성을 추출하고 따뜻한 공간감 필터를 입혀 감상할 수 있습니다.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Section A: Record & Clone My Voice */}
                <div className="p-6 border border-[#1D2B46] bg-[#070D19] rounded-2xl space-y-6">
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-bold text-neon">1. 내 목소리 마이크 녹음 및 실시간 복제 학습</span>
                    <span className={`px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded-md ${
                      isRecording ? 'bg-red-500 text-white' : 'bg-[#0B1426] border border-[#1D2B46] text-text-light/60'
                    }`}>
                      {isRecording ? 'Recording Live...' : 'Mic Ready'}
                    </span>
                  </div>

                  {/* Calibration text card */}
                  <div className="p-4 bg-[#0B1426] border border-[#1D2B46] rounded-xl space-y-2">
                    <span className="text-[10px] font-bold text-text-light/55 block">목소리 분석용 교정 대본 (읽어보세요)</span>
                    <p className="text-xs text-neon leading-relaxed font-semibold">
                      &quot;숨 가쁜 하루의 끝에서, 우리는 잠시 멈춰 서서, 고요함을 찾습니다. 자연의 품 안에서 발견하는 따뜻한 치유의 시간입니다.&quot;
                    </p>
                  </div>

                  {/* Recording buttons */}
                  <div className="flex gap-4">
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={handleStartRecording}
                        className="flex-1 py-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-200 border border-red-500/40 font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Mic2 size={13} className="text-red-400" />
                        마이크 녹음 시작
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleStopRecording}
                        className="flex-1 py-3 rounded-xl bg-red-600 text-white font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Square size={10} fill="currentColor" />
                        녹음 완료 및 분석
                      </button>
                    )}

                    {recordedURL && (
                      <button
                        type="button"
                        onClick={() => playFilteredAudio(recordedURL)}
                        className={`px-4 py-3 rounded-xl border font-bold text-xs transition-all flex items-center gap-2 cursor-pointer ${
                          isPlayingFilteredAudio && activeFilter === 'none'
                            ? 'bg-neon text-bg-dark border-neon'
                            : 'border-[#1D2B46] bg-[#0B1426] text-text-light/80 hover:border-neon/60'
                        }`}
                      >
                        {isPlayingFilteredAudio ? <Square size={10} /> : <Play size={10} />}
                        원본 확인
                      </button>
                    )}
                  </div>

                  {/* Voice training station */}
                  {recordedURL && (
                    <div className="p-4 border border-neon/25 bg-neon/5 rounded-xl space-y-4">
                      <div className="flex justify-between items-center">
                        <span className="text-[10px] font-bold text-neon">AI Voice Model Generation (목소리 복제 신경망 학습)</span>
                        <span className="text-[11px] font-bold text-white">{clonedVoiceName}</span>
                      </div>

                      {isTrainingClone ? (
                        <div className="space-y-2">
                          <div className="h-1.5 w-full bg-[#0B1426] rounded-full overflow-hidden">
                            <div 
                              className="h-full bg-neon transition-all duration-150" 
                              style={{ width: `${trainingProgress}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-[9px] font-bold text-text-light/55">
                            <span>
                              {trainingProgress < 30 && '주파수 음향 구조 매핑 중...'}
                              {trainingProgress >= 30 && trainingProgress < 60 && '공명 포먼트 및 배음 모델링...'}
                              {trainingProgress >= 60 && trainingProgress < 90 && '중저음 대역 극대화 필터 훈련...'}
                              {trainingProgress >= 90 && '힐링 보이스 가중치 결합 중...'}
                            </span>
                            <span className="text-neon tabular-nums">{trainingProgress}%</span>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-text-light/55 block">
                              복제 성우 이름/프로필 명칭 설정 (Trained Profile Name)
                            </label>
                            <input 
                              type="text" 
                              value={newProfileName}
                              onChange={(e) => setNewProfileName(e.target.value)}
                              className="w-full bg-[#0B1426] border border-[#1D2B46] rounded-xl p-2.5 text-xs font-bold text-text-light focus:border-neon outline-none"
                              placeholder="예: 영희의 나른한 보이스, 엄마 목소리 v1"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleTrainVoiceModel('mic')}
                            className="w-full py-2.5 rounded-xl bg-neon text-bg-dark font-bold text-xs hover:bg-[#f2d488] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Sparkles size={12} />
                            내 목소리로 AI 복제 모델 생성 및 영구 보관하기
                          </button>
                        </div>
                      )}

                      {/* Filtered listening once trained */}
                      {isCloned && (
                        <div className="pt-3 border-t border-neon/15 space-y-3">
                          {/* Jump to synthesis button */}
                          <div className="p-3 bg-neon/10 border border-neon/25 rounded-xl space-y-2">
                            <p className="text-[11px] text-text-light/90 leading-relaxed font-semibold">
                              내 목소리 학습 성공! 이제 아래 버튼을 클릭하여 원하는 아무 문장이나 복제된 목소리로 낭독시켜 볼 수 있습니다.
                            </p>
                            <button
                              type="button"
                              onClick={handleUseClonedVoiceForTTS}
                              className="w-full py-2.5 rounded-xl bg-neon text-bg-dark font-bold text-xs hover:bg-[#f2d488] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Sparkles size={12} />
                              복제 목소리로 원하는 문장 낭독시켜 보기 (바로가기 ⚡)
                            </button>
                          </div>

                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold text-white/75 block">복제 완료 · 힐링 음향 필터 적용 청취</span>
                            <div className="flex gap-2">
                              {['healing', 'meditation', 'radio'].map((f) => (
                                <button
                                  key={f}
                                  type="button"
                                  onClick={() => setActiveFilter(f as any)}
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                                    activeFilter === f 
                                      ? 'border-neon text-neon bg-neon/10' 
                                      : 'border-[#1D2B46] text-text-light/55 hover:text-white'
                                  }`}
                                >
                                  {f === 'healing' && '힐링 다큐'}
                                  {f === 'meditation' && '깊은 명상'}
                                  {f === 'radio' && '라디오'}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Echo / Howling Control Toggle */}
                          <div className="flex items-center justify-between p-2.5 bg-[#0B1426] border border-[#1D2B46] rounded-xl">
                            <span className="text-[10px] font-bold text-text-light/75 flex items-center gap-1.5">
                              메아리(하울링) 제거 및 깨끗한 원음 필터
                            </span>
                            <label className="relative inline-flex items-center cursor-pointer">
                              <input 
                                type="checkbox" 
                                checked={!isEchoEnabled} 
                                onChange={(e) => setIsEchoEnabled(!e.target.checked)}
                                className="sr-only peer"
                              />
                              <div className="w-8 h-4.5 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-neon"></div>
                              <span className="ml-2 text-[9px] font-bold text-neon">
                                {!isEchoEnabled ? '제거 완료(추천)' : '메아리 적용'}
                              </span>
                            </label>
                          </div>

                          <button
                            type="button"
                            onClick={() => playFilteredAudio(recordedURL!)}
                            className="w-full py-2.5 rounded-xl bg-neon text-bg-dark font-bold text-xs hover:bg-[#f2d488] transition-all flex items-center justify-center gap-2 cursor-pointer"
                          >
                            {isPlayingFilteredAudio ? (
                              <>
                                <Square size={10} fill="currentColor" />
                                음성 변환 중지
                              </>
                            ) : (
                              <>
                                <Volume2 size={12} />
                                AI 복제 힐링 음색으로 재생하기 (실시간 오디오 필터링)
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Section B: Upload Audio/Video & Extract Voice */}
                <div className="p-6 border border-[#1D2B46] bg-[#070D19] rounded-2xl space-y-6 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-black uppercase tracking-wider text-neon font-bold">2. 외부 동영상 및 오디오 파일 보이스 가공 및 AI 복제</span>
                      <span className="px-2 py-0.5 bg-neon/10 text-neon text-[8px] font-black uppercase tracking-wider rounded">
                        Voice Extractor & Cloner
                      </span>
                    </div>

                    <p className="text-[10px] text-text-light/50 leading-relaxed font-medium">
                      소리가 마음에 드는 유튜브 소장 영상(MP4, WebM)이나 음원(MP3, WAV, M4A) 파일을 업로드하면, 영상 속 음색을 추출하여 깨끗하고 풍부한 힐링 다큐멘터리 음색으로 실시간 보정하거나, AI 목소리로 정밀하게 학습/복제할 수 있습니다.
                    </p>

                    {/* Upload Field */}
                    <div 
                      onClick={() => voiceUploadRef.current?.click()}
                      className="border border-dashed border-border-dark bg-white/[0.01] hover:border-neon hover:bg-neon/5 transition-all p-6 text-center cursor-pointer flex flex-col items-center justify-center gap-3 group rounded"
                    >
                      <Upload size={24} className="text-text-light/30 group-hover:text-neon transition-colors" />
                      <div className="space-y-1">
                        <span className="text-[10px] font-black uppercase tracking-widest block text-text-light/60 group-hover:text-white">
                          {uploadedFileName ? '파일 변경하기' : '미디어 파일 드래그 또는 클릭'}
                        </span>
                        <span className="text-[8px] text-text-light/30 block">Supports MP4, WebM, MP3, WAV, M4A</span>
                      </div>
                      <input 
                        ref={voiceUploadRef}
                        type="file" 
                        accept="audio/*,video/*" 
                        onChange={handleVoiceUploadChange}
                        className="hidden" 
                      />
                    </div>

                    {uploadedFileName && (
                      <div className="p-3 bg-neon/5 border border-neon/10 rounded flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 text-text-light/80">
                          <FileIcon size={12} className="text-neon" />
                          <span className="font-bold truncate max-w-[180px]">{uploadedFileName}</span>
                        </div>
                        <button 
                          type="button" 
                          onClick={() => {
                            setUploadedFileName('');
                            setUploadedAudioURL(null);
                            setIsCloned(false);
                          }}
                          className="text-text-light/40 hover:text-red-400 transition-colors"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    )}
                  </div>

                  {uploadedAudioURL && (
                    <div className="space-y-4 pt-4 border-t border-white/5">
                      {/* Explicit AI voice training/cloning block inside the uploaded container so the user has an explicit button! */}
                      <div className="p-4 border border-neon/20 bg-neon/5 rounded space-y-4">
                        <div className="flex justify-between items-center">
                          <span className="text-[9px] font-black uppercase tracking-widest text-neon font-bold">AI Voice Model Trainer (목소리 모델 생성 및 추출기)</span>
                          <span className="text-[9px] font-bold text-white/80">{uploadedFileName ? '대기 중' : ''}</span>
                        </div>

                        {isTrainingClone ? (
                          <div className="space-y-2">
                            <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-neon transition-all duration-150" 
                                style={{ width: `${trainingProgress}%` }}
                              />
                            </div>
                            <div className="flex justify-between text-[8px] font-bold text-text-light/50">
                              <span>
                                {trainingProgress < 30 && '업로드 파일 소리 데이터 분석 중...'}
                                {trainingProgress >= 30 && trainingProgress < 60 && '배음 주파수 및 보이스 톤 추출...'}
                                {trainingProgress >= 60 && trainingProgress < 90 && '인공 신경망 음향 주파수 합성 학습...'}
                                {trainingProgress >= 90 && '힐링 보이스 가중치 결합 및 완성!'}
                              </span>
                              <span className="text-neon">{trainingProgress}%</span>
                            </div>
                          </div>
                        ) : !isCloned ? (
                          <div className="space-y-3">
                            <div className="space-y-1">
                              <label className="text-[8px] font-black uppercase tracking-widest text-text-light/40 block">
                                복제 성우 이름/프로필 명칭 설정 (Trained Profile Name)
                              </label>
                              <input 
                                type="text" 
                                value={newProfileName}
                                onChange={(e) => setNewProfileName(e.target.value)}
                                className="w-full bg-bg-dark border border-white/10 p-2 text-[10px] font-bold text-text-light focus:border-neon outline-none"
                                placeholder="예: 업로드 파일 복제 성우"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleTrainVoiceModel('upload')}
                              className="w-full py-3 rounded-xl bg-neon text-bg-dark font-bold text-xs hover:bg-[#f2d488] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Sparkles size={12} />
                              이 파일에서 AI 힐링 목소리 모델 추출 및 영구 저장하기 (클릭!)
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-3 text-xs">
                            <p className="text-neon font-bold text-[11px] flex items-center gap-1">
                              <span>AI 힐링 목소리 복제 완료</span>
                            </p>
                            <p className="text-[11px] text-text-light/85 leading-relaxed">
                              성공적으로 목소리를 학습하였습니다! 아래 버튼을 누르면 <span className="text-white font-bold">&quot;✨ {clonedVoiceName}&quot;</span> 성우가 자동으로 선택되며, 대본 입력기 및 낭독 공간으로 바로 이동합니다.
                            </p>
                            <button
                              type="button"
                              onClick={handleUseClonedVoiceForTTS}
                              className="w-full py-2.5 rounded-xl bg-neon text-bg-dark font-bold text-xs hover:bg-[#f2d488] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Sparkles size={12} />
                              복제된 목소리로 원하는 문장 낭독시켜 보기 (바로가기 ⚡)
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Filter selection for uploaded file */}
                      <div className="space-y-2">
                        <span className="text-[10px] font-bold text-text-light/55 block">오디오 변환 필터 선택 (Filter Presets)</span>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { id: 'healing', name: '힐링 다큐', desc: '중저음 배음 부스트' },
                            { id: 'meditation', name: '깊은 명상', desc: '서브베이스 및 에코' },
                            { id: 'radio', name: '레트로 라디오', desc: '밴드패스 빈티지' }
                          ].map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => {
                                setActiveFilter(f.id as any);
                                if (isPlayingFilteredAudio) {
                                  stopFilteredAudio();
                                }
                              }}
                              className={`p-2.5 rounded-xl text-left border transition-all flex flex-col justify-between h-[56px] cursor-pointer ${
                                activeFilter === f.id 
                                  ? 'border-neon bg-neon/10 text-neon' 
                                  : 'border-[#1D2B46] bg-[#0B1426] text-text-light/65 hover:border-neon/40'
                              }`}
                            >
                              <span className="text-[10px] font-bold block">{f.name}</span>
                              <span className="text-[8px] text-text-light/45 block leading-none">{f.desc}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Echo / Howling Control Toggle */}
                      <div className="flex items-center justify-between p-2.5 bg-[#0B1426] border border-[#1D2B46] rounded-xl">
                        <span className="text-[10px] font-bold text-text-light/75 flex items-center gap-1.5">
                          메아리(하울링) 제거 및 깨끗한 원음 필터
                        </span>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={!isEchoEnabled} 
                            onChange={(e) => setIsEchoEnabled(!e.target.checked)}
                            className="sr-only peer"
                          />
                          <div className="w-8 h-4.5 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-neon"></div>
                          <span className="ml-2 text-[9px] font-bold text-neon">
                            {!isEchoEnabled ? '제거 완료(추천)' : '메아리 적용'}
                          </span>
                        </label>
                      </div>

                      {/* Play transformed file */}
                      <button
                        type="button"
                        onClick={() => playFilteredAudio(uploadedAudioURL)}
                        className="w-full py-3.5 rounded-xl bg-neon text-bg-dark font-bold text-xs hover:bg-[#f2d488] transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {isPlayingFilteredAudio ? (
                          <>
                            <Square size={12} fill="currentColor" />
                            변환 음성 정지 (Stop Filtered)
                          </>
                        ) : (
                          <>
                            <Volume2 size={12} />
                            AI 필터 적용 오디오 실시간 재생 (Play Transformed)
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>

            {/* AI Cloned Voice Premium Reader Card (AI 복제 성우 전용 낭독 카드) */}
            <motion.div
              id="cloned-voice-card-section"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className={`mb-10 p-8 border rounded-2xl ${
                isCloned ? 'border-neon/60 bg-[#0B1426]' : 'border-[#1D2B46] bg-[#0B1426]'
              } transition-all duration-300`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <div className={`w-2 h-2 rounded-full ${isCloned ? 'bg-emerald-400' : 'bg-white/25'}`} />
                    <span className="text-[11px] font-bold tracking-wider uppercase text-neon">
                      {isCloned ? 'PREMIUM AI CLONED VOICE TEXT-TO-SPEECH' : 'AI CLONED VOICE TTS ENGINE'}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold tracking-tight text-white">
                    AI 복제 성우 전용 한글 낭독기 (Custom Voice TTS Card)
                  </h3>
                  <p className="text-xs text-text-light/60 leading-relaxed mt-1">
                    자신의 목소리로 학습된 특수 AI 성우 모델을 사용하여 임의의 한글 텍스트를 아늑하고 깊은 울림의 낭독으로 들어볼 수 있는 고유 플레이어 카드입니다.
                  </p>
                </div>
                {isCloned && (
                  <button
                    type="button"
                    onClick={handleUseClonedVoiceForTTS}
                    className="px-4 py-2 rounded-xl bg-neon text-bg-dark text-[11px] font-bold self-start md:self-center hover:bg-[#f2d488] transition-all flex items-center gap-1.5 cursor-pointer"
                    title="클릭 시 아래 낭독기 대본 입력창으로 화면을 스크롤하고 집중 연동합니다."
                  >
                    복제 보이스 연동 완료 (낭독기 이동 ⚡)
                  </button>
                )}
              </div>

              {!isCloned ? (
                <div className="p-8 border border-[#1D2B46] bg-[#070D19] text-center rounded-2xl space-y-4">
                  <div className="w-12 h-12 rounded-full bg-[#0B1426] border border-[#1D2B46] flex items-center justify-center mx-auto text-neon">
                    <Sparkles size={20} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-white">AI 복제 성우 기능이 대기 중입니다.</p>
                    <p className="text-xs text-text-light/60 max-w-xl mx-auto leading-relaxed">
                      위의 <strong className="text-neon">1. 내 목소리 마이크 녹음 및 실시간 복제 학습</strong> 단계를 통해 마이크 녹음 후 학습 버튼을 클릭해 주세요. 완료되면 복제된 목소리로 무엇이든 읽힐 수 있는 전용 카드 컨트롤러가 즉시 활성화됩니다!
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const element = document.getElementById('voice-synthesis-section');
                      if (element) {
                        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }
                    }}
                    className="px-6 py-2.5 rounded-xl bg-[#0B1426] hover:bg-neon hover:text-bg-dark border border-[#1D2B46] hover:border-neon text-xs font-bold transition-all cursor-pointer"
                  >
                    마이크 녹음 위치로 이동하기 (바로가기 ⚡)
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  {/* Script Input Column */}
                  <div className="lg:col-span-7 flex flex-col gap-4">
                    <div className="space-y-2">
                      <label className="text-[11px] font-bold text-text-light/65 block">
                        복제 성우 전용 낭독 대본 입력기 (Custom Cloned Script)
                      </label>
                      <textarea
                        value={clonedVoiceText}
                        onChange={(e) => setClonedVoiceText(e.target.value)}
                        className="w-full bg-[#070D19] border border-[#1D2B46] p-4 text-xs font-semibold text-text-light leading-relaxed h-[150px] focus:border-neon outline-none font-sans resize-none rounded-xl"
                        placeholder="복제된 목소리로 읽게 하고 싶은 한글 문장을 여기에 자유롭게 적어보세요..."
                      />
                    </div>

                    {/* Quality Badges */}
                    <div className="flex flex-wrap gap-2">
                      <span className="px-2.5 py-1 bg-neon/10 border border-neon/30 rounded-lg text-[10px] font-bold text-neon flex items-center gap-1">
                        스마트 음질 갈라짐 방지 필터 가동 중
                      </span>
                      <span className="px-2.5 py-1 bg-[#070D19] border border-[#1D2B46] rounded-lg text-[10px] font-bold text-text-light/70 flex items-center gap-1">
                        136.1Hz OM 명상 음향 자동 동시출력
                      </span>
                      <span className="px-2.5 py-1 bg-[#070D19] border border-[#1D2B46] rounded-lg text-[10px] font-bold text-text-light/70 flex items-center gap-1">
                        {clonedVoiceName}
                      </span>
                    </div>
                  </div>

                  {/* Audio Playback Controls Column */}
                  <div className="lg:col-span-5 flex flex-col justify-between p-6 bg-[#070D19] border border-[#1D2B46] rounded-2xl">
                    <div className="space-y-4">
                      <div className="flex items-center gap-2 text-[11px] font-bold text-neon uppercase tracking-wider">
                        <Volume2 size={14} className="text-neon" />
                        <span>AI CLONED VOICE PLAYER STATIONS</span>
                      </div>
                      <p className="text-xs text-text-light/65 leading-relaxed">
                        녹음·학습한 내 목소리에 우아한 오디오 필터를 직접 씌워 재생하거나, 임의로 기재한 새 대본을 초고음질 스마트 TTS 엔진으로 편안히 낭독합니다.
                      </p>
                    </div>

                    <div className="space-y-3 pt-6 border-t border-[#1D2B46]">
                      {/* Button 1: Original Recorded/Uploaded Voice with AI Studio filters */}
                      {(recordedURL || uploadedAudioURL) && (
                        <button
                          type="button"
                          onClick={() => playFilteredAudio(recordedURL || uploadedAudioURL || '')}
                          className={`w-full py-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-2 cursor-pointer ${
                            isPlayingFilteredAudio 
                              ? 'bg-red-500/20 text-red-200 border-red-500/40' 
                              : 'bg-[#0B1426] text-text-light hover:border-neon/50 border-[#1D2B46]'
                          }`}
                        >
                          {isPlayingFilteredAudio ? (
                            <>
                              <Square size={12} fill="currentColor" className="text-red-400" />
                              실제 복제 목소리 재생 중지
                            </>
                          ) : (
                            <>
                              <Volume2 size={12} className="text-neon" />
                              내 실제 복제 목소리 듣기 (AI 힐링 필터 적용 ⚡)
                            </>
                          )}
                        </button>
                      )}

                      {/* Button 2: TTS Custom Script Synthesis with clamped pitch */}
                      <button
                        type="button"
                        onClick={handlePlayClonedVoice}
                        className="w-full py-4 rounded-xl bg-neon text-bg-dark font-bold text-xs hover:bg-[#f2d488] transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {isPlayingClonedVoice ? (
                          <>
                            <Square size={12} fill="currentColor" />
                            대본 낭독 중지 (Stop Script Reader)
                          </>
                        ) : (
                          <>
                            <Sparkles size={12} />
                            입력한 대본 한글 낭독시키기 (Listen Script TTS 🔊)
                          </>
                        )}
                      </button>

                      <p className="text-[10px] text-text-light/40 leading-normal text-center">
                        ※ 플레이백 완료 전까지 브라우저 창을 유지해 주시기 바랍니다.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* AI Voice Profile Storage & Library (AI 복제 성우 영구 보관소) */}
              <div className="mt-8 pt-8 border-t border-white/10 space-y-6 text-left">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div className="space-y-1">
                    <span className="text-[10px] font-black tracking-widest uppercase text-neon block font-bold">
                      📁 AI VOICE PROFILES LIBRARY (AI 복제 성우 보관함)
                    </span>
                    <p className="text-[10px] text-text-light/50 font-medium leading-relaxed">
                      학습·구축된 나만의 복제 성우 목록입니다. 파일로 로컬 저장하거나 순번/명칭으로 언제든 불러와 낭독기로 즉시 사용할 수 있습니다.
                    </p>
                  </div>
                  
                  {/* File Import Button */}
                  <div className="shrink-0">
                    <input 
                      type="file" 
                      id="voice-file-import" 
                      accept=".voice" 
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        
                        const reader = new FileReader();
                        reader.onload = (event) => {
                          try {
                            const imported = JSON.parse(event.target?.result as string);
                            if (imported && imported.audioDataUrl && imported.name) {
                              const nextId = (savedProfiles.length > 0 
                                ? Math.max(...savedProfiles.map(p => parseInt(p.id) || 0)) + 1 
                                : 1).toString();
                                
                              const newProfile: ClonedVoiceProfile = {
                                id: nextId,
                                name: imported.name,
                                pitch: imported.pitch || 1.0,
                                rate: imported.rate || 0.8,
                                filterType: imported.filterType || 'healing',
                                audioDataUrl: imported.audioDataUrl,
                                createdAt: new Date().toLocaleDateString('ko-KR') + ' ' + new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }),
                              };
                              
                              const updated = [...savedProfiles, newProfile];
                              saveProfilesToStorage(updated);
                              loadVoiceProfile(newProfile);
                              showToast(`'${imported.name}' 목소리 프로필 가져오기 완료! 순번 #${nextId}번으로 등록되었습니다.`, 'success');
                            } else {
                              showToast('유효하지 않은 .voice 파일 양식입니다.', 'error');
                            }
                          } catch (err) {
                            showToast('파일 분석 중 오류가 발생했습니다. 올바른 .voice 파일인지 확인해 주세요.', 'error');
                          }
                        };
                        reader.readAsText(file);
                      }}
                      className="hidden" 
                    />
                    <button
                      type="button"
                      onClick={() => document.getElementById('voice-file-import')?.click()}
                      className="px-4 py-2 bg-white/5 border border-white/10 hover:border-neon hover:text-neon text-[9px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileUp size={11} />
                      .voice 파일 열기 (보이스 가져오기)
                    </button>
                  </div>
                </div>

                {/* Toast Message Display inside Card */}
                {toastMessage && (
                  <motion.div 
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`p-3 border text-[10px] font-bold flex items-center justify-between ${
                      toastType === 'success' 
                        ? 'bg-neon/15 border-neon/30 text-neon' 
                        : toastType === 'error' 
                        ? 'bg-red-500/15 border-red-500/30 text-red-200' 
                        : 'bg-white/5 border-white/10 text-white'
                    }`}
                  >
                    <span>{toastMessage}</span>
                    <button type="button" onClick={() => setToastMessage(null)} className="text-[9px] hover:text-white uppercase font-black tracking-tight">[닫기]</button>
                  </motion.div>
                )}

                {/* Direct Command / Search bar to load */}
                <div className="p-4 bg-[#070D19] border border-[#1D2B46] rounded-xl flex flex-col md:flex-row items-stretch md:items-center gap-3">
                  <span className="text-[11px] font-bold text-text-light/70 whitespace-nowrap flex items-center gap-1.5">
                    <Search size={12} className="text-neon" />
                    순번(#) 또는 이름으로 즉시 로딩:
                  </span>
                  <div className="flex-1 flex gap-2">
                    <input 
                      type="text" 
                      value={profileSearchQuery}
                      onChange={(e) => setProfileSearchQuery(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') handleSearchAndLoadProfile(); }}
                      placeholder="예: 1 또는 엄마 목소리 v1"
                      className="flex-1 bg-[#0B1426] border border-[#1D2B46] rounded-xl px-3 py-2 text-xs text-text-light font-bold focus:border-neon outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSearchAndLoadProfile}
                      className="px-4 py-2 rounded-xl bg-neon text-bg-dark font-bold text-xs hover:bg-[#f2d488] transition-all cursor-pointer"
                    >
                      불러오기
                    </button>
                  </div>
                </div>

                {/* Saved list table/grid */}
                {savedProfiles.length === 0 ? (
                  <div className="p-6 border border-[#1D2B46] rounded-xl text-center bg-[#070D19]">
                    <span className="text-xs text-text-light/50 block font-bold">저장된 복제 성우 프로필이 아직 없습니다.</span>
                    <span className="text-[11px] text-text-light/35 block mt-1">상단의 AI 학습 모델 생성을 클릭하여 첫 복제 성우를 보관함에 등록하세요.</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {savedProfiles.map((p) => {
                      const isActive = isCloned && clonedVoiceName === p.name;
                      return (
                        <div 
                          key={p.id}
                          className={`p-4 border rounded-2xl transition-all flex flex-col justify-between gap-3 ${
                            isActive 
                              ? 'border-neon bg-neon/10' 
                              : 'border-[#1D2B46] bg-[#070D19] hover:border-neon/40'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex justify-between items-center">
                              <span className="px-2 py-0.5 bg-[#0B1426] border border-[#1D2B46] text-white text-[9px] font-bold rounded-md tabular-nums">
                                순번 #{p.id}
                              </span>
                              <span className="text-[10px] text-text-light/45 tabular-nums">
                                {p.createdAt}
                              </span>
                            </div>
                            <h4 className="text-xs font-bold text-white tracking-tight flex items-center gap-1.5">
                              {isActive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                              {p.name}
                            </h4>
                            <div className="flex flex-wrap gap-1">
                              <span className="px-2 py-0.5 bg-[#0B1426] border border-[#1D2B46] rounded-md text-text-light/70 text-[9px] font-bold tabular-nums">
                                Pitch {p.pitch.toFixed(2)}x
                              </span>
                              <span className="px-2 py-0.5 bg-[#0B1426] border border-[#1D2B46] rounded-md text-text-light/70 text-[9px] font-bold tabular-nums">
                                Rate {p.rate.toFixed(2)}x
                              </span>
                              <span className="px-2 py-0.5 bg-[#0B1426] border border-[#1D2B46] rounded-md text-text-light/70 text-[9px] font-bold">
                                {p.filterType === 'healing' ? '힐링 다큐' : p.filterType === 'meditation' ? '깊은 명상' : p.filterType === 'radio' ? '레트로 라디오' : '필터 없음'}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-2 border-t border-[#1D2B46]">
                            <button
                              type="button"
                              onClick={() => loadVoiceProfile(p)}
                              className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                                isActive 
                                  ? 'bg-neon text-bg-dark hover:bg-[#f2d488]' 
                                  : 'bg-[#0B1426] border border-[#1D2B46] hover:bg-neon hover:text-bg-dark hover:border-neon text-white'
                              }`}
                            >
                              사용하기
                            </button>
                            
                            {/* File Save/Download Button */}
                            <button
                              type="button"
                              title="보이스 프로필 파일로 다운로드 (.voice)"
                              onClick={() => {
                                try {
                                  const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' });
                                  const url = URL.createObjectURL(blob);
                                  const link = document.createElement('a');
                                  link.href = url;
                                  
                                  // Clean file name
                                  const safeName = p.name.replace(/[^a-z0-9ㄱ-ㅎㅏ-ㅣ가-힣]/gi, '_').toLowerCase();
                                  link.download = `${safeName}.voice`;
                                  document.body.appendChild(link);
                                  link.click();
                                  document.body.removeChild(link);
                                  URL.revokeObjectURL(url);
                                  showToast(`'${p.name}' 모델이 파일(${safeName}.voice)로 안전하게 다운로드되었습니다.`, 'success');
                                } catch (err) {
                                  showToast('파일 저장에 실패했습니다.', 'error');
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#0B1426] hover:border-neon/50 border border-[#1D2B46] text-white transition-all cursor-pointer flex items-center justify-center"
                            >
                              <Download size={11} />
                            </button>

                            <button
                              type="button"
                              title="보관함에서 삭제"
                              onClick={() => {
                                if (confirm(`'${p.name}' 목소리 프로필을 보관함에서 삭제하시겠습니까?`)) {
                                  const filtered = savedProfiles.filter(item => item.id !== p.id);
                                  saveProfilesToStorage(filtered);
                                  showToast('보이스 프로필이 영구 삭제되었습니다.', 'info');
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/25 border border-red-500/25 text-red-200 text-[10px] font-bold transition-all cursor-pointer flex items-center justify-center"
                            >
                              삭제
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}

        {/* Saju Input Form */}
        {featureId === 'saju' && (!response || showSajuInputPanel) && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-10 p-6 sm:p-8 border border-[#1D2B46] bg-[#0B1426] rounded-2xl"
        >
          {response && showSajuInputPanel && (
            <div className="mb-6 flex items-center justify-between gap-4 pb-4 border-b border-[#1D2B46]">
              <span className="text-xs font-bold text-neon">
                생년월일시 다시 입력 (아래에서 수정 후 분석 버튼을 누르면 새 사주로 계산됩니다)
              </span>
              <button
                type="button"
                onClick={() => setShowSajuInputPanel(false)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#070D19] border border-[#1D2B46] text-text-light/75 hover:text-white hover:border-neon/50 cursor-pointer"
              >
                입력창 접기
              </button>
            </div>
          )}
          {/* Input Mode Toggle */}
          <div className="flex bg-[#091121] border border-[#1D2B46] rounded-xl p-1 gap-1 mb-8">
            {(['date', 'direct'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setSajuInputMode(mode)}
                className={`flex-1 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  sajuInputMode === mode ? 'bg-neon text-bg-dark shadow-sm' : 'text-text-light/60 hover:text-white'
                }`}
              >
                {mode === 'date' ? '생년월일시 입력' : '사주명식 직접 입력'}
              </button>
            ))}
          </div>

          {sajuInputMode === 'date' ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neon">Year</label>
                  <select 
                    value={year} 
                    onChange={(e) => setYear(e.target.value)}
                    className="w-full bg-bg-dark border border-border-dark p-3 text-text-light font-bold text-sm focus:border-neon outline-none"
                  >
                    {Array.from({ length: 107 }, (_, i) => 2026 - i).map(y => (
                      <option key={y} value={y.toString()}>{y}년</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neon">Month</label>
                  <select 
                    value={month} 
                    onChange={(e) => setMonth(e.target.value)}
                    className="w-full bg-bg-dark border border-border-dark p-3 text-text-light font-bold text-sm focus:border-neon outline-none"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                      <option key={m} value={m.toString()}>{m}월</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neon">Day</label>
                  <select 
                    value={day} 
                    onChange={(e) => setDay(e.target.value)}
                    className="w-full bg-bg-dark border border-border-dark p-3 text-text-light font-bold text-sm focus:border-neon outline-none"
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map(d => (
                      <option key={d} value={d.toString()}>{d}일</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neon">Time (태어난 시간)</label>
                  <select 
                    value={hour} 
                    onChange={(e) => setHour(e.target.value)}
                    className="w-full bg-bg-dark border border-border-dark p-3 text-text-light font-bold text-sm focus:border-neon outline-none"
                  >
                    <option value="unknown">시간 모름 (三柱)</option>
                    <option value="04:00">인시 (寅時 03:30 ~ 05:29) - 추천</option>
                    {Array.from({ length: 144 }, (_, i) => {
                      const h = Math.floor(i / 6);
                      const m = (i % 6) * 10;
                      const timeStr = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
                      return <option key={timeStr} value={timeStr}>{timeStr}</option>;
                    })}
                  </select>
                </div>
              </div>

              {/* 12-Branch (12지시) Quick Selection Buttons (원광만세력 표준 12지시) */}
              <div className="mb-8 p-4 bg-white/[0.015] border border-white/5 rounded-lg space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-neon flex items-center gap-1.5 font-bold">
                    <span>🏛️ 원광만세력 표준 12지시(十二時辰) 빠른 선택</span>
                    <span className="text-[9px] text-text-light/40 font-normal">(진태양시 -30분 자동 환산 적용)</span>
                  </span>
                  <span className="text-[9px] text-amber-400 font-bold">현재 선택: {hour}</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12 gap-1.5">
                  {[
                    { label: "자시(子)", time: "00:30", range: "23:30~01:29" },
                    { label: "축시(丑)", time: "02:30", range: "01:30~03:29" },
                    { label: "인시(寅)", time: "04:00", range: "03:30~05:29" },
                    { label: "묘시(卯)", time: "06:30", range: "05:30~07:29" },
                    { label: "진시(辰)", time: "08:30", range: "07:30~09:29" },
                    { label: "사시(巳)", time: "10:30", range: "09:30~11:29" },
                    { label: "오시(午)", time: "12:30", range: "11:30~13:29" },
                    { label: "미시(未)", time: "14:30", range: "13:30~15:29" },
                    { label: "신시(申)", time: "16:30", range: "15:30~17:29" },
                    { label: "유시(酉)", time: "18:30", range: "17:30~19:29" },
                    { label: "술시(戌)", time: "20:30", range: "19:30~21:29" },
                    { label: "해시(亥)", time: "22:30", range: "21:30~23:29" }
                  ].map((branch) => {
                    const isSelected = hour === branch.time || (branch.label.includes("인") && (hour === "04:00" || hour === "04:30" || hour === "03:30" || hour === "05:00"));
                    return (
                      <button
                        key={branch.label}
                        type="button"
                        onClick={() => {
                          setHour(branch.time);
                          localStorage.setItem('any1_saju_hour', branch.time);
                        }}
                        className={`p-2 text-center border rounded-xl transition-all text-xs font-bold cursor-pointer ${
                          isSelected 
                            ? 'bg-neon text-bg-dark border-neon shadow-sm' 
                            : 'bg-[#070D19] border-[#1D2B46] text-text-light/70 hover:border-neon/50 hover:text-white'
                        }`}
                      >
                        <div className="font-bold text-[11px]">{branch.label}</div>
                        <div className="text-[9px] opacity-65 tracking-tight truncate tabular-nums">{branch.range}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-8">
                <div className="space-y-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neon block">Calendar Type</span>
                  <div className="flex flex-wrap items-center gap-3">
                    {['solar', 'lunar'].map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => {
                          setCalendar(type);
                          if (type === 'solar') setIsLeapMonth(false);
                        }}
                        className={`px-6 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          calendar === type ? 'bg-neon text-bg-dark border-neon' : 'bg-[#070D19] text-text-light/60 border-[#1D2B46] hover:border-neon/50'
                        }`}
                      >
                        {type === 'solar' ? '양력' : '음력'}
                      </button>
                    ))}
                    <label
                      className={`flex items-center gap-2 text-xs font-bold select-none ${
                        calendar === 'lunar' ? 'text-text-light/80 cursor-pointer' : 'text-text-light/25 cursor-not-allowed'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={calendar === 'lunar' && isLeapMonth}
                        disabled={calendar !== 'lunar'}
                        onChange={(e) => setIsLeapMonth(e.target.checked)}
                        className="accent-neon w-4 h-4"
                      />
                      <span>윤달</span>
                    </label>
                  </div>
                </div>

                <div className="space-y-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neon block">Gender</span>
                  <div className="flex gap-3">
                    {['male', 'female'].map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setGender(type)}
                        className={`px-6 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          gender === type ? 'bg-neon text-bg-dark border-neon' : 'bg-[#070D19] text-text-light/60 border-[#1D2B46] hover:border-neon/50'
                        }`}
                      >
                        {type === 'male' ? '남성' : '여성'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 border-b border-[#1D2B46]">
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-neon block">출생 연도 (Daeun 산출용)</label>
                  <select 
                    value={directBirthYear} 
                    onChange={(e) => setDirectBirthYear(e.target.value)}
                    className="w-full bg-[#070D19] border border-[#1D2B46] rounded-xl p-3 text-text-light font-bold text-sm focus:border-neon outline-none"
                  >
                    {Array.from({ length: 101 }, (_, i) => 2026 - i).map(y => (
                      <option key={y} value={y.toString()}>{y}년</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <span className="text-[11px] font-bold text-neon block">Gender (성별)</span>
                  <div className="flex bg-[#091121] border border-[#1D2B46] rounded-xl p-1 gap-1 h-[46px]">
                    {['male', 'female'].map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setGender(type)}
                        className={`flex-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          gender === type ? 'bg-neon text-bg-dark' : 'text-text-light/60 hover:text-white'
                        }`}
                      >
                        {type === 'male' ? '남성' : '여성'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
                {/* 시주 */}
                <div className="space-y-3 p-4 bg-[#070D19] border border-[#1D2B46] rounded-2xl">
                  <span className="text-xs font-bold text-neon block border-b border-[#1D2B46] pb-1.5 text-center">시주 (Hour Pillar)</span>
                  <div className="space-y-2">
                    <label className="text-[10px] text-text-light/55 font-bold block">천간</label>
                    <select
                      value={directHourStem}
                      onChange={(e) => setDirectHourStem(e.target.value)}
                      className="w-full bg-[#0B1426] border border-[#1D2B46] rounded-xl p-2 text-text-light font-bold text-xs focus:border-neon outline-none"
                    >
                      {['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'].map(stem => (
                        <option key={stem} value={stem}>{stem} ({
                          stem === '甲' ? '갑' : stem === '乙' ? '을' : stem === '丙' ? '병' : stem === '丁' ? '정' : stem === '戊' ? '무' : stem === '己' ? '기' : stem === '庚' ? '경' : stem === '辛' ? '신' : stem === '壬' ? '임' : '계'
                        })</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] text-text-light/55 font-bold block">지지</label>
                    <select
                      value={directHourBranch}
                      onChange={(e) => setDirectHourBranch(e.target.value)}
                      className="w-full bg-[#0B1426] border border-[#1D2B46] rounded-xl p-2 text-text-light font-bold text-xs focus:border-neon outline-none"
                    >
                      {['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'].map(branch => (
                        <option key={branch} value={branch}>{branch} ({
                          branch === '子' ? '자' : branch === '丑' ? '축' : branch === '寅' ? '인' : branch === '卯' ? '묘' : branch === '辰' ? '진' : branch === '巳' ? '사' : branch === '午' ? '오' : branch === '未' ? '미' : branch === '申' ? '신' : branch === '酉' ? '유' : branch === '戌' ? '술' : '해'
                        })</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 일주 */}
                <div className="space-y-3 p-4 bg-[#070D19] border border-[#1D2B46] rounded-2xl">
                  <span className="text-xs font-bold text-neon block border-b border-[#1D2B46] pb-1.5 text-center">일주 (Day Pillar)</span>
                  <div className="space-y-2">
                    <label className="text-[10px] text-text-light/55 font-bold block">천간</label>
                    <select
                      value={directDayStem}
                      onChange={(e) => setDirectDayStem(e.target.value)}
                      className="w-full bg-[#0B1426] border border-[#1D2B46] rounded-xl p-2 text-text-light font-bold text-xs focus:border-neon outline-none"
                    >
                      {['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'].map(stem => (
                        <option key={stem} value={stem}>{stem} ({
                          stem === '甲' ? '갑' : stem === '乙' ? '을' : stem === '丙' ? '병' : stem === '丁' ? '정' : stem === '戊' ? '무' : stem === '己' ? '기' : stem === '庚' ? '경' : stem === '辛' ? '신' : stem === '壬' ? '임' : '계'
                        })</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] text-text-light/55 font-bold block">지지</label>
                    <select
                      value={directDayBranch}
                      onChange={(e) => setDirectDayBranch(e.target.value)}
                      className="w-full bg-[#0B1426] border border-[#1D2B46] rounded-xl p-2 text-text-light font-bold text-xs focus:border-neon outline-none"
                    >
                      {['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'].map(branch => (
                        <option key={branch} value={branch}>{branch} ({
                          branch === '子' ? '자' : branch === '丑' ? '축' : branch === '寅' ? '인' : branch === '卯' ? '묘' : branch === '辰' ? '진' : branch === '巳' ? '사' : branch === '午' ? '오' : branch === '未' ? '미' : branch === '申' ? '신' : branch === '酉' ? '유' : branch === '戌' ? '술' : '해'
                        })</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 월주 */}
                <div className="space-y-3 p-4 bg-[#070D19] border border-[#1D2B46] rounded-2xl">
                  <span className="text-xs font-bold text-neon block border-b border-[#1D2B46] pb-1.5 text-center">월주 (Month Pillar)</span>
                  <div className="space-y-2">
                    <label className="text-[10px] text-text-light/55 font-bold block">천간</label>
                    <select
                      value={directMonthStem}
                      onChange={(e) => setDirectMonthStem(e.target.value)}
                      className="w-full bg-[#0B1426] border border-[#1D2B46] rounded-xl p-2 text-text-light font-bold text-xs focus:border-neon outline-none"
                    >
                      {['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'].map(stem => (
                        <option key={stem} value={stem}>{stem} ({
                          stem === '甲' ? '갑' : stem === '乙' ? '을' : stem === '丙' ? '병' : stem === '丁' ? '정' : stem === '戊' ? '무' : stem === '己' ? '기' : stem === '庚' ? '경' : stem === '辛' ? '신' : stem === '壬' ? '임' : '계'
                        })</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] text-text-light/55 font-bold block">지지</label>
                    <select
                      value={directMonthBranch}
                      onChange={(e) => setDirectMonthBranch(e.target.value)}
                      className="w-full bg-[#0B1426] border border-[#1D2B46] rounded-xl p-2 text-text-light font-bold text-xs focus:border-neon outline-none"
                    >
                      {['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'].map(branch => (
                        <option key={branch} value={branch}>{branch} ({
                          branch === '子' ? '자' : branch === '丑' ? '축' : branch === '寅' ? '인' : branch === '卯' ? '묘' : branch === '辰' ? '진' : branch === '巳' ? '사' : branch === '午' ? '오' : branch === '未' ? '미' : branch === '申' ? '신' : branch === '酉' ? '유' : branch === '戌' ? '술' : '해'
                        })</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 년주 */}
                <div className="space-y-3 p-4 bg-[#070D19] border border-[#1D2B46] rounded-2xl">
                  <span className="text-xs font-bold text-neon block border-b border-[#1D2B46] pb-1.5 text-center">년주 (Year Pillar)</span>
                  <div className="space-y-2">
                    <label className="text-[10px] text-text-light/55 font-bold block">천간</label>
                    <select
                      value={directYearStem}
                      onChange={(e) => setDirectYearStem(e.target.value)}
                      className="w-full bg-[#0B1426] border border-[#1D2B46] rounded-xl p-2 text-text-light font-bold text-xs focus:border-neon outline-none"
                    >
                      {['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'].map(stem => (
                        <option key={stem} value={stem}>{stem} ({
                          stem === '甲' ? '갑' : stem === '乙' ? '을' : stem === '丙' ? '병' : stem === '丁' ? '정' : stem === '戊' ? '무' : stem === '己' ? '기' : stem === '庚' ? '경' : stem === '辛' ? '신' : stem === '壬' ? '임' : '계'
                        })</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] text-text-light/55 font-bold block">지지</label>
                    <select
                      value={directYearBranch}
                      onChange={(e) => setDirectYearBranch(e.target.value)}
                      className="w-full bg-[#0B1426] border border-[#1D2B46] rounded-xl p-2 text-text-light font-bold text-xs focus:border-neon outline-none"
                    >
                      {['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'].map(branch => (
                        <option key={branch} value={branch}>{branch} ({
                          branch === '子' ? '자' : branch === '丑' ? '축' : branch === '寅' ? '인' : branch === '卯' ? '묘' : branch === '辰' ? '진' : branch === '巳' ? '사' : branch === '午' ? '오' : branch === '未' ? '미' : branch === '申' ? '신' : branch === '酉' ? '유' : branch === '戌' ? '술' : '해'
                        })</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 철학관 1:1 고객 맞춤 상담 고민 패널 */}
          <div className="mt-8 pt-6 border-t border-[#1D2B46] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-neon" />
                <span className="text-xs font-bold text-neon flex items-center gap-1.5">
                  철학관 고객 1:1 맞춤 상담 고민 설정 (선택 사항)
                </span>
              </div>
              <span className="text-[11px] text-text-light/55">
                ※ 고민을 선택하거나 적어주시면, 만세력 풀이와 함께 실전 역학 상담가의 핀포인트 처방이 함께 제공됩니다.
              </span>
            </div>

            {/* Quick Topic Chips */}
            <div className="flex flex-wrap gap-2">
              {[
                { label: '💼 이직·직장운', prompt: '올해 이직이나 승진 기회가 있을까요? 직장 변동에 가장 유리한 달은 언제인가요?' },
                { label: '💰 사업·재물운', prompt: '사업을 시작하거나 투자를 진행해도 괜찮을까요? 재물운이 크게 열리는 시기는 언제인가요?' },
                { label: '❤️ 연애·결혼운', prompt: '좋은 인연은 언제 찾아오며, 배우자 성향과 만남 시기는 언제가 길한가요?' },
                { label: '🏠 이사·문서운', prompt: '올해 집을 계약하거나 이사하기에 좋은 방향과 시기는 언제인가요?' },
                { label: '🎓 시험·합격운', prompt: '공무원/자격증 시험이나 목표하는 곳에 합격할 수 있는 기운이 있나요?' },
                { label: '🏥 건강·체질운', prompt: '사주상 특별히 주의해야 할 장기나 질병, 조심해야 할 사고 시기는 언제인가요?' },
                { label: '⚡ 삼재·액운예방', prompt: '현재 삼재나 흉살, 관재구설수를 피하고 액땜하는 개운 처방은 무엇인가요?' },
              ].map((chip) => {
                const isSelected = sajuConsultationTopic === chip.label;
                return (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        setSajuConsultationTopic('');
                        setSajuClientQuestion('');
                        localStorage.removeItem('any1_saju_consultationTopic');
                        localStorage.removeItem('any1_saju_clientQuestion');
                      } else {
                        setSajuConsultationTopic(chip.label);
                        setSajuClientQuestion(chip.prompt);
                        localStorage.setItem('any1_saju_consultationTopic', chip.label);
                        localStorage.setItem('any1_saju_clientQuestion', chip.prompt);
                      }
                    }}
                    className={`px-3.5 py-1.5 text-[11px] font-bold rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-neon text-bg-dark border-neon'
                        : 'bg-[#070D19] border-[#1D2B46] text-text-light/75 hover:text-white hover:border-neon/50'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {/* Client Question Textarea */}
            <div className="space-y-1.5">
              <textarea
                value={sajuClientQuestion}
                onChange={(e) => {
                  setSajuClientQuestion(e.target.value);
                  localStorage.setItem('any1_saju_clientQuestion', e.target.value);
                }}
                placeholder="고객이 상담 시 묻는 구체적인 질문을 자유롭게 입력하세요 (예: 10월에 직장 이직을 제안받았는데 가도 될까요?, 동업으로 식당을 차리려는데 길한가요? 등)..."
                rows={2}
                className="w-full bg-[#070D19] border border-[#1D2B46] focus:border-neon p-3.5 text-xs text-text-light placeholder-text-light/35 outline-none rounded-xl font-sans resize-none"
              />
            </div>
          </div>

          <button
            onClick={() => handleSubmit()}
            disabled={loading}
            className="w-full mt-10 py-4 rounded-xl bg-neon text-bg-dark font-bold tracking-wider text-sm hover:bg-[#f2d488] transition-all disabled:opacity-20 cursor-pointer"
          >
            {loading ? 'Processing...' : 'Generate Saju Analysis'}
          </button>
        </motion.div>
      )}

      {/* Naming Input Form */}
      {featureId === 'naming' && !namingData && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-10 p-6 sm:p-8 border border-[#1D2B46] bg-[#0B1426] rounded-2xl"
        >
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neon block">Birth Year (출생 연도)</label>
              <select 
                value={year} 
                onChange={(e) => setYear(e.target.value)}
                className="w-full bg-bg-dark border border-border-dark p-3 text-text-light font-bold text-sm focus:border-neon outline-none"
              >
                {Array.from({ length: 101 }, (_, i) => 2026 - i).map(y => (
                  <option key={y} value={y}>{y}년</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neon block">Month (출생 월)</label>
              <select 
                value={month} 
                onChange={(e) => setMonth(e.target.value)}
                className="w-full bg-bg-dark border border-border-dark p-3 text-text-light font-bold text-sm focus:border-neon outline-none"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                  <option key={m} value={m}>{m}월</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neon block">Day (출생 일)</label>
              <select 
                value={day} 
                onChange={(e) => setDay(e.target.value)}
                className="w-full bg-bg-dark border border-border-dark p-3 text-text-light font-bold text-sm focus:border-neon outline-none"
              >
                {Array.from({ length: 31 }, (_, i) => i + 1).map(d => (
                  <option key={d} value={d}>{d}일</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neon block">Time (태어난 시간)</label>
              <select 
                value={hour} 
                onChange={(e) => setHour(e.target.value)}
                className="w-full bg-bg-dark border border-border-dark p-3 text-text-light font-bold text-sm focus:border-neon outline-none"
              >
                <option value="unknown">모름</option>
                {Array.from({ length: 144 }, (_, i) => {
                  const h = Math.floor(i / 6);
                  const m = (i % 6) * 10;
                  const timeStr = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
                  return <option key={timeStr} value={timeStr}>{timeStr}</option>;
                })}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
            <div className="space-y-4">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-neon block">Calendar Type (달력)</span>
              <div className="flex flex-wrap items-center gap-4">
                {['solar', 'lunar'].map((type) => (
                  <button
                    key={type}
                    onClick={() => {
                      setCalendar(type);
                      if (type === 'solar') setIsLeapMonth(false);
                    }}
                    className={`flex-1 py-3 text-[10px] font-black uppercase tracking-widest border transition-all ${
                      calendar === type ? 'bg-neon text-bg-dark border-neon' : 'text-text-light/40 border-border-dark hover:border-neon/50'
                    }`}
                  >
                    {type === 'solar' ? '양력' : '음력'}
                  </button>
                ))}
                <label
                  className={`flex items-center gap-2 text-xs font-bold select-none ${
                    calendar === 'lunar' ? 'text-text-light/80 cursor-pointer' : 'text-text-light/25 cursor-not-allowed'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={calendar === 'lunar' && isLeapMonth}
                    disabled={calendar !== 'lunar'}
                    onChange={(e) => setIsLeapMonth(e.target.checked)}
                    className="accent-neon w-4 h-4"
                  />
                  <span>윤달</span>
                </label>
              </div>
            </div>

            <div className="space-y-4">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-neon block">Gender (성별)</span>
              <div className="flex gap-4">
                {['male', 'female'].map((type) => (
                  <button
                    key={type}
                    onClick={() => setGender(type)}
                    className={`flex-1 py-3 text-[10px] font-black uppercase tracking-widest border transition-all ${
                      gender === type ? 'bg-neon text-bg-dark border-neon' : 'text-text-light/40 border-border-dark hover:border-neon/50'
                    }`}
                  >
                    {type === 'male' ? '남성' : '여성'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div className="space-y-2 md:col-span-1">
              <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neon block">Last Name (성씨 - 한글 입력)</label>
              <input 
                type="text" 
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="예: 김"
                className="w-full bg-bg-dark border border-border-dark p-3 text-text-light font-bold text-sm focus:border-neon outline-none"
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neon block">Preferred Style & Wishes (희망 스타일 및 소원)</label>
              <input 
                type="text" 
                value={namingWishes}
                onChange={(e) => setNamingWishes(e.target.value)}
                placeholder="예: 부유하고 성공적인 인생, 글로벌하고 세련된 어감"
                className="w-full bg-bg-dark border border-border-dark p-3 text-text-light font-bold text-sm focus:border-neon outline-none"
              />
            </div>
          </div>

          <button
            onClick={() => handleSubmit()}
            disabled={loading}
            className="w-full mt-4 py-4 rounded-xl bg-neon text-bg-dark font-bold tracking-wider text-sm hover:bg-[#f2d488] transition-all disabled:opacity-20 cursor-pointer"
          >
            {loading ? 'Processing...' : 'Generate Recommended Names'}
          </button>
        </motion.div>
      )}

      {/* AI Feng Shui Input Form */}
      {featureId === 'pungsu' && !response && !pungsuData && (
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 p-6 md:p-8 border border-[#1D2B46] bg-[#0B1426] rounded-2xl"
        >
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8 border-b border-[#1D2B46] pb-6">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-neon block mb-1">AI MASTER FENG SHUI</span>
              <h3 className="text-lg font-bold text-white tracking-tight">AI 풍수지리 처방 진단</h3>
            </div>
            <div className="flex bg-[#091121] border border-[#1D2B46] rounded-xl p-1 gap-1">
              {(['interior', 'compass', 'water-veins'] as const).map((type) => (
                <button
                  key={type}
                  onClick={() => setPungsuType(type)}
                  className={`px-4 py-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    pungsuType === type ? 'bg-neon text-bg-dark shadow-sm' : 'text-text-light/60 hover:text-white'
                  }`}
                >
                  {type === 'interior' ? '인테리어 진단' : type === 'compass' ? '나침반 분석' : '수맥 자가진단'}
                </button>
              ))}
            </div>
          </div>

          {/* Space Photo Capture & Upload Box for AI Feng Shui */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingPungsuPhoto(true);
            }}
            onDragLeave={() => setIsDraggingPungsuPhoto(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingPungsuPhoto(false);
              const droppedFile = e.dataTransfer.files?.[0];
              if (droppedFile) {
                void processSelectedImageFile(droppedFile);
              }
            }}
            className={`mb-8 p-5 md:p-6 border-2 border-dashed rounded-2xl transition-all ${
              isDraggingPungsuPhoto
                ? 'border-neon bg-neon/10'
                : selectedImage
                  ? 'border-neon/60 bg-[#070D19]'
                  : 'border-[#1D2B46] bg-[#070D19] hover:border-neon/50'
            }`}
          >
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4 pb-3 border-b border-[#1D2B46]">
              <div className="flex items-center gap-2">
                <Camera size={16} className="text-neon shrink-0" />
                <span className="text-xs md:text-sm font-bold tracking-tight text-white">
                  공간 사진 바로 찍기 · 찍은 사진 넣기
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-md bg-neon/10 border border-neon/30 text-neon text-[10px] font-bold">
                {selectedImage ? '✓ 사진 첨부됨 · AI 비전 분석 준비' : '카메라 촬영 & 앨범 불러오기 지원'}
              </span>
            </div>

            {selectedImage ? (
              <div className="space-y-4">
                <div className="relative w-full h-56 sm:h-64 bg-[#050A14] border border-[#1D2B46] rounded-xl overflow-hidden flex items-center justify-center">
                  <img
                    src={selectedImage}
                    alt="풍수 분석할 공간 사진"
                    className="w-full h-full object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedImage(null)}
                    title="첨부한 사진 삭제"
                    className="absolute top-3 right-3 p-2 bg-[#070D19]/85 hover:bg-red-500 text-white border border-[#1D2B46] rounded-full transition-colors cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[11px] text-text-light/70">
                    사진 속 가구 배치·문·창문·거울·조명·색감을 AI가 직접 보고 풍수지리로 분석합니다.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handlePungsuTakePhotoClick}
                      className="px-3.5 py-2 rounded-xl bg-[#0B1426] hover:bg-neon hover:text-bg-dark border border-[#1D2B46] hover:border-neon text-[11px] font-bold text-white transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera size={13} />
                      다시 찍기
                    </button>
                    <button
                      type="button"
                      onClick={() => pungsuGalleryInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-xl bg-[#0B1426] hover:bg-neon hover:text-bg-dark border border-[#1D2B46] hover:border-neon text-[11px] font-bold text-white transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <ImageIcon size={13} />
                      다른 사진 넣기
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedImage(null)}
                      className="px-3.5 py-2 rounded-xl bg-red-500/10 hover:bg-red-500 text-red-300 hover:text-white border border-red-500/30 text-[11px] font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 size={13} />
                      사진 빼기
                    </button>
                  </div>
                </div>
              </div>
            ) : isCameraActive ? (
              <div className="space-y-4">
                <div className="relative w-full h-64 sm:h-72 bg-[#050A14] border border-neon/40 rounded-xl overflow-hidden">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-cover ${cameraFacingMode === 'user' ? '-scale-x-100' : ''}`}
                  />
                  <div className="absolute inset-4 border border-neon/35 rounded-lg pointer-events-none" />
                  {(!isCameraReady || cameraError) && (
                    <div className="absolute inset-0 bg-[#070D19]/90 flex flex-col items-center justify-center p-5 text-center gap-3">
                      <p className="text-xs text-white/85 leading-relaxed max-w-xs">
                        {cameraError || '실시간 카메라를 연결하고 있습니다...'}
                      </p>
                      <button
                        type="button"
                        onClick={() => pungsuCameraInputRef.current?.click()}
                        className="px-4 py-2.5 rounded-xl bg-neon text-bg-dark font-bold text-xs cursor-pointer hover:bg-[#f2d488] transition-colors"
                      >
                        📷 기본 카메라 앱으로 찍기
                      </button>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={capturePhoto}
                    className="px-5 py-3 rounded-xl bg-neon hover:bg-[#f2d488] text-bg-dark font-bold text-xs flex items-center gap-2 transition-all cursor-pointer"
                  >
                    <Camera size={15} />
                    지금 사진 촬영하기
                  </button>
                  <button
                    type="button"
                    onClick={() => pungsuCameraInputRef.current?.click()}
                    className="px-4 py-3 rounded-xl bg-[#0B1426] border border-[#1D2B46] hover:border-neon/50 text-white font-bold text-xs transition-all cursor-pointer"
                  >
                    기본 카메라로 찍기
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="px-4 py-3 rounded-xl bg-[#0B1426] border border-[#1D2B46] hover:bg-red-500 text-white font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <X size={14} />
                    취소
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-text-light/70 leading-relaxed">
                  방, 침대, 거실, 현관, 책상, 사무실, 건물 외관 등 분석하고 싶은 공간을{' '}
                  <strong className="text-white">카메라로 바로 찍거나 찍어둔 사진을 넣어주세요.</strong>{' '}
                  글로 일일이 설명하지 않아도 AI가 사진 속 배치를 보고 바로 풍수지리 처방을 내려드립니다.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={handlePungsuTakePhotoClick}
                    className="p-4 rounded-xl border border-neon/40 bg-neon/10 hover:bg-neon hover:text-bg-dark text-neon transition-all flex items-center justify-center gap-3 group cursor-pointer"
                  >
                    <Camera size={20} className="shrink-0" />
                    <div className="text-left">
                      <div className="text-xs font-bold">지금 바로 사진 찍기</div>
                      <div className="text-[10px] opacity-80">카메라 실행 후 즉시 공간 촬영</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => pungsuGalleryInputRef.current?.click()}
                    className="p-4 rounded-xl border border-[#1D2B46] bg-[#0B1426] hover:border-neon hover:bg-neon/10 text-white transition-all flex items-center justify-center gap-3 group cursor-pointer"
                  >
                    <ImageIcon size={20} className="text-neon shrink-0" />
                    <div className="text-left">
                      <div className="text-xs font-bold">찍은 사진 바로 넣기</div>
                      <div className="text-[10px] text-text-light/60">앨범 · 갤러리 · 파일에서 선택</div>
                    </div>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] text-text-light/55">
                  <span className="font-bold text-text-light/75">추천 촬영 예시:</span>
                  {['침대·안방 전경', '거실 소파·창문', '현관·거울·신발장', '책상·사무실 배치', '건물·매장 입구'].map((tag) => (
                    <span key={tag} className="px-2.5 py-0.5 rounded-md bg-[#0B1426] border border-[#1D2B46]">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <input
              ref={pungsuCameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleImageUpload}
              className="hidden"
            />
            <input
              ref={pungsuGalleryInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {/* Saju Birth Info Input Block for AI Feng Shui */}
          <div className="mb-8 p-6 bg-[#070D19] border border-[#1D2B46] rounded-2xl space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pb-3 border-b border-[#1D2B46]">
              <div className="flex items-center gap-2">
                <Sparkles size={14} className="text-neon" />
                <span className="text-xs font-bold text-white">
                  분석 대상자 사주 정보 (정밀 만세력 자동 연계)
                </span>
              </div>
              {sessionStorage.getItem('any1_saju_data') ? (
                <span className="px-2.5 py-0.5 bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-bold rounded-md">
                  정밀 만세력 연동됨
                </span>
              ) : (
                <span className="text-[10px] text-text-light/45 font-bold">
                  * 정밀 만세력 분석 후 오시면 자동 연동되어 100% 일치합니다.
                </span>
              )}
            </div>

            {/* If Synced, Show exact Pillars as a badge list */}
            {(() => {
              const storedSaju = sessionStorage.getItem('any1_saju_data');
              if (storedSaju) {
                try {
                  const parsed = JSON.parse(storedSaju);
                  if (parsed && Array.isArray(parsed.pillars)) {
                    return (
                      <div className="p-3 bg-[#0B1426] border border-[#1D2B46] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="text-[11px] font-bold text-text-light/60">현재 연동된 명식:</span>
                          <div className="flex gap-2 flex-wrap">
                            {parsed.pillars.map((p: any, i: number) => (
                              <span key={i} className="px-2.5 py-0.5 bg-[#070D19] border border-[#1D2B46] text-[10px] font-bold text-neon rounded-md">
                                {p.label || p.pillar}: {p.heavenlyStem}{p.earthlyBranch}
                              </span>
                            ))}
                          </div>
                        </div>
                        <span className="text-[10px] text-neon/80 font-bold">
                          * 이 사주 명조가 풍수지리 처방에 100% 일치 연동되어 적용됩니다.
                        </span>
                      </div>
                    );
                  }
                } catch (e) {
                  return null;
                }
              }
              return null;
            })()}

            {/* Birth Inputs */}
            <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
              <div>
                <label className="text-[9px] font-black uppercase text-text-light/50 tracking-wider block mb-1.5">출생년도</label>
                <select 
                  value={year} 
                  onChange={(e) => setYear(e.target.value)}
                  className="w-full bg-bg-dark border border-border-dark p-2 text-text-light font-bold text-xs focus:border-neon outline-none"
                >
                  {Array.from({ length: 101 }, (_, i) => 2026 - i).map(y => (
                    <option key={y} value={y.toString()}>{y}년</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[9px] font-black uppercase text-text-light/50 tracking-wider block mb-1.5">출생월</label>
                <select 
                  value={month} 
                  onChange={(e) => setMonth(e.target.value)}
                  className="w-full bg-bg-dark border border-border-dark p-2 text-text-light font-bold text-xs focus:border-neon outline-none"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                    <option key={m} value={m.toString()}>{m}월</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[9px] font-black uppercase text-text-light/50 tracking-wider block mb-1.5">출생일</label>
                <select 
                  value={day} 
                  onChange={(e) => setDay(e.target.value)}
                  className="w-full bg-bg-dark border border-border-dark p-2 text-text-light font-bold text-xs focus:border-neon outline-none"
                >
                  {Array.from({ length: 31 }, (_, i) => i + 1).map(d => (
                    <option key={d} value={d.toString()}>{d}일</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[9px] font-black uppercase text-text-light/50 tracking-wider block mb-1.5">태어난 시간</label>
                <select 
                  value={hour} 
                  onChange={(e) => setHour(e.target.value)}
                  className="w-full bg-bg-dark border border-border-dark p-2 text-text-light font-bold text-xs focus:border-neon outline-none"
                >
                  <option value="unknown">모름</option>
                  {Array.from({ length: 144 }, (_, i) => {
                    const h = Math.floor(i / 6);
                    const m = (i % 6) * 10;
                    const timeStr = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
                    return <option key={timeStr} value={timeStr}>{timeStr}</option>;
                  })}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-text-light/60 block mb-1.5">달력 구분</label>
                <div className="flex bg-[#091121] border border-[#1D2B46] rounded-xl p-0.5 gap-0.5 h-[36px]">
                  {['solar', 'lunar'].map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setCalendar(type)}
                      className={`flex-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        calendar === type ? 'bg-neon text-bg-dark' : 'text-text-light/55 hover:text-white'
                      }`}
                    >
                      {type === 'solar' ? '양력' : '음력'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold text-text-light/60 block mb-1.5">성별 구분</label>
                <div className="flex bg-[#091121] border border-[#1D2B46] rounded-xl p-0.5 gap-0.5 h-[36px]">
                  {['male', 'female'].map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setGender(type)}
                      className={`flex-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        gender === type ? 'bg-neon text-bg-dark' : 'text-text-light/55 hover:text-white'
                      }`}
                    >
                      {type === 'male' ? '남성' : '여성'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <AnimatePresence mode="wait">
            {pungsuType === 'interior' && (
              <motion.div
                key="interior_inputs"
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                className="space-y-6"
              >
                <div>
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-neon block mb-3">대상 공간 (Room Type)</span>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    {[
                      { id: 'bedroom', label: '안방/침실' },
                      { id: 'living', label: '거실' },
                      { id: 'entrance', label: '현관' },
                      { id: 'kitchen', label: '주방' },
                      { id: 'office', label: '공부방/사무실' }
                    ].map((room) => (
                      <button
                        key={room.id}
                        onClick={() => setPungsuRoom(room.id)}
                        className={`py-3 text-[11px] font-bold border transition-all ${
                          pungsuRoom === room.id 
                            ? 'bg-neon/10 text-neon border-neon' 
                            : 'text-text-light/40 border-border-dark hover:border-white/20'
                        }`}
                      >
                        {room.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neon block mb-2">
                    현재 가구 배치 상태 및 고민 사항 (Interior Details)
                  </label>
                  <textarea
                    rows={4}
                    value={pungsuNotes}
                    onChange={(e) => setPungsuNotes(e.target.value)}
                    placeholder="예: 안방 문을 열자마자 침대 머리가 보입니다. 침대 헤드가 화장실 쪽 벽에 붙어있는데 괜찮을까요? 재물운을 높이기 위한 침대와 거울 추천 배치도 알고 싶어요."
                    className="w-full bg-bg-dark border border-border-dark p-4 text-text-light font-bold text-xs focus:border-neon outline-none resize-none leading-relaxed"
                  />
                </div>
              </motion.div>
            )}

            {pungsuType === 'compass' && (
              <motion.div
                key="compass_inputs"
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                className="space-y-6"
              >
                <div>
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neon block mb-2">현재 현관/침대 방위 (Facing Direction)</label>
                  <select
                    value={pungsuCompassDir}
                    onChange={(e) => setPungsuCompassDir(e.target.value)}
                    className="w-full bg-bg-dark border border-border-dark p-3 text-text-light font-bold text-xs focus:border-neon outline-none"
                  >
                    {['남동쪽', '남쪽', '남서쪽', '서쪽', '북서쪽', '북쪽', '북동쪽', '동쪽'].map((dir) => (
                      <option key={dir} value={dir}>{dir}</option>
                    ))}
                  </select>
                </div>
              </motion.div>
            )}

            {pungsuType === 'water-veins' && (
              <motion.div
                key="water_inputs"
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                className="space-y-6"
              >
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-neon block">수맥 및 부정 지기 체크리스트 (Virtual Geopathic Stress Check)</span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    "아침에 잠에서 깨어나도 찌푸려지고 몸이 무거우며 개운치 않음",
                    "원인 불명의 두통이나 불면증, 예민해짐이 반복됨",
                    "방 바닥이나 벽지에 이유를 알 수 없는 미세 균열이 자주 생김",
                    "실내 화초가 이유 없이 기운을 잃고 자꾸 시들어 말라감"
                  ].map((symptom, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        const next = [...pungsuWaterChecks];
                        next[idx] = !next[idx];
                        setPungsuWaterChecks(next);
                      }}
                      className={`p-4 rounded-xl border text-left flex items-start gap-3 transition-all cursor-pointer ${
                        pungsuWaterChecks[idx] 
                          ? 'bg-neon/10 text-neon border-neon' 
                          : 'bg-[#070D19] text-text-light/65 border-[#1D2B46] hover:border-neon/40'
                      }`}
                    >
                      <div className={`w-4.5 h-4.5 rounded-md border shrink-0 mt-0.5 flex items-center justify-center ${pungsuWaterChecks[idx] ? 'border-neon bg-neon text-bg-dark' : 'border-[#1D2B46]'}`}>
                        {pungsuWaterChecks[idx] && <Check size={12} strokeWidth={3} />}
                      </div>
                      <span className="text-xs font-medium leading-relaxed">{symptom}</span>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <button
            type="button"
            onClick={async () => {
              const currentKey = `${year}-${month}-${day}-${hour}-${calendar}-${gender}`;
              const storedKey = sessionStorage.getItem('any1_saju_key');
              
              let sajuInfoStr = "";
              let latestSajuData = null;

              if (storedKey === currentKey) {
                const storedSaju = sessionStorage.getItem('any1_saju_data');
                if (storedSaju) {
                  try {
                    latestSajuData = JSON.parse(storedSaju);
                  } catch (e) {
                    console.error("Error parsing stored saju", e);
                  }
                }
              }

              // Format sajuInfoStr if already synced
              if (latestSajuData && Array.isArray(latestSajuData.pillars)) {
                sajuInfoStr = `\n[사용자 정밀 만세력 사주 명조 정보 (반드시 일치시킬 것)]:\n` + 
                  latestSajuData.pillars.map((p: any) => `- ${p.label || p.pillar || '기둥'}: ${p.heavenlyStem}${p.earthlyBranch} (${p.heavenlyStemTenGod}/${p.earthlyBranchTenGod})`).join('\n');
              }

              const timeDisplay = hour === 'unknown' ? '시간모름' : (hour.includes(':') ? `${hour.split(':')[0]}시 ${hour.split(':')[1]}분` : `${hour}시`);
              const birthDetailsStr = `\n[사용자 상세 생년월일시 정보]: ${year}년 ${month}월 ${day}일 ${timeDisplay}생 (${calendar === 'solar' ? '양력' : '음력'}, ${gender === 'male' ? '남성' : '여성'})\n`;
              const photoInstruction = selectedImage
                ? `\n[첨부 공간 사진 안내]: 사용자가 직접 촬영/업로드한 공간 사진이 첨부되어 있습니다. 사진 속에 실제로 보이는 공간 구조, 가구·침대·책상·소파·문·창문·거울 위치, 채광·조명, 색감, 소품 및 정리 상태를 최우선으로 관찰하여 사진 기반 맞춤 풍수지리 진단을 내려주세요.\n`
                : '';

              let customPrompt = "";
              if (pungsuType === 'interior') {
                const roomMap: Record<string, string> = {
                  bedroom: '안방/침실',
                  living: '거실',
                  entrance: '현관',
                  kitchen: '주방',
                  office: '공부방/사무실'
                };
                customPrompt = `[분석 유형: 가구 배치 및 인테리어 진단]\n선택된 공간 유형: ${roomMap[pungsuRoom] || pungsuRoom}\n사용자 메모/질문: ${pungsuNotes || (selectedImage ? "첨부된 사진 속 공간의 실제 배치와 기운 흐름을 보고 길흉 진단과 구체적인 개선 방법을 알려주세요." : "현재 배치 상태와 흐름에 따른 일반적인 풍수 처방을 내려주세요.")}${photoInstruction}${birthDetailsStr}${sajuInfoStr}\n*주의: 위 상세 정보와 사주 명조를 기준으로 인테리어 배치에 따른 사주-풍수 맞춤 솔루션을 주시고, 정밀 만세력과 100% 동일한 명조로 일치시켜 설명하세요.*`;
              } else if (pungsuType === 'compass') {
                customPrompt = `[분석 유형: 나침반 길방 및 본명괘 분석]\n사용자 정보: ${year}년생, 성별: ${gender === 'male' ? '남성' : '여성'}\n주택 주향/현관 방향: ${pungsuCompassDir}${photoInstruction}${birthDetailsStr}${sajuInfoStr}\n본명괘를 정확하게 연산하여 그에 따른 길방(생기, 천의, 연년)과 흉방(절명, 육살)을 분석하고 공간 가이드를 작성해주세요. *주의: 사주 명조를 언급할 때 위 [사용자 정밀 만세력 사주 명조 정보] 및 생년월일시 기준 만세력과 완벽히 일치시켜 설명하세요.*`;
              } else {
                const checkedSymptoms = [
                  pungsuWaterChecks[0] ? "잠에서 깬 후에도 피로가 가시지 않음" : null,
                  pungsuWaterChecks[1] ? "두통/불면증 증상 있음" : null,
                  pungsuWaterChecks[2] ? "벽지/바닥 미세 균열 자주 발견" : null,
                  pungsuWaterChecks[3] ? "화초가 기운을 잃고 자꾸 시듦" : null,
                ].filter(Boolean);
                customPrompt = `[분석 유형: 수맥 및 지기 가상 자가진단]\n발견된 증상:\n${checkedSymptoms.length > 0 ? checkedSymptoms.join('\n') : '없음'}${photoInstruction}\n현재 공간에서 감지되는 수맥 및 지기 상태를 진단 분석하고, 기운을 정화하며 중화할 수 있는 강력한 풍수 처방과 비보 기법을 알려주세요.\n${birthDetailsStr}${sajuInfoStr}\n*주의: 분석 및 설명 시 사용자의 정확한 만세력 사주 명식을 일치시켜 활용해 주세요.*`;
              }

              setResponse('');
              handleSubmit(undefined, customPrompt);
            }}
            disabled={loading}
            className="w-full mt-8 py-4 rounded-xl bg-neon text-bg-dark font-bold tracking-wider text-sm hover:bg-[#f2d488] transition-all disabled:opacity-20 cursor-pointer flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                {selectedImage ? 'AI가 사진 속 공간과 풍수 기운을 정밀 분석 중...' : 'AI 풍수지리 기운 분석 중...'}
              </>
            ) : selectedImage ? (
              <>
                <Camera size={16} />
                첨부한 사진으로 AI 풍수지리 분석하기
              </>
            ) : (
              '☯️ AI 풍수지리 맞춤 처방 받기'
            )}
          </button>
        </motion.div>
      )}

      {/* Face Reading Input Form */}
      {featureId === 'face' && !response && !faceData && (
        <div className="mb-10 flex flex-col items-center">
          <AnimatePresence mode="wait">
            <motion.div 
              key={isCameraActive ? 'camera' : selectedImage ? 'image' : 'empty'}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-md aspect-square bg-[#0B1426] border border-[#1D2B46] rounded-2xl overflow-hidden group shadow-xl"
            >
              {selectedImage ? (
                <>
                  <img src={selectedImage} alt="Face" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-neon/10 mix-blend-overlay pointer-events-none" />
                  <button 
                    type="button"
                    onClick={() => setSelectedImage(null)}
                    className="absolute top-4 right-4 p-2.5 bg-[#070D19]/85 text-white border border-[#1D2B46] rounded-full opacity-95 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity backdrop-blur-sm cursor-pointer"
                    aria-label="사진 지우기"
                  >
                    <X size={16} />
                  </button>
                </>
              ) : isCameraActive ? (
                <>
                  <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover -scale-x-100" />
                  <div className="absolute inset-0 border-2 border-neon/30 pointer-events-none">
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-64 border border-neon/50 rounded-[30%] opacity-25" />
                  </div>
                  {(!isCameraReady || cameraError) && (
                    <div className="absolute inset-0 bg-[#070D19]/90 flex flex-col items-center justify-center p-6 text-center gap-3 z-10">
                      <p className="text-xs text-white/90 leading-relaxed max-w-xs">
                        {cameraError || '실시간 카메라를 연결하고 있습니다...'}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => faceCameraInputRef.current?.click()}
                          className="px-4 py-2.5 rounded-xl bg-neon text-bg-dark font-bold text-xs cursor-pointer hover:bg-[#f2d488] transition-colors"
                        >
                          📷 기본 카메라 앱으로 찍기
                        </button>
                        <button
                          type="button"
                          onClick={() => imageInputRef.current?.click()}
                          className="px-4 py-2.5 rounded-xl bg-[#0B1426] border border-[#1D2B46] text-white font-bold text-xs cursor-pointer hover:border-neon/50 transition-colors"
                        >
                          사진 불러오기
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex gap-3 items-center z-20">
                    <button 
                      type="button"
                      onClick={capturePhoto}
                      title="사진 촬영"
                      className="w-16 h-16 bg-white rounded-full border-4 border-white/25 active:scale-90 transition-transform shadow-lg cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => faceCameraInputRef.current?.click()}
                      className="px-3.5 py-2 bg-[#070D19]/85 border border-[#1D2B46] text-white text-[11px] font-bold rounded-full backdrop-blur-sm hover:border-neon hover:text-neon transition-colors whitespace-nowrap cursor-pointer"
                    >
                      기본 카메라
                    </button>
                    <button 
                      type="button"
                      onClick={stopCamera}
                      className="p-3 bg-red-500/85 text-white rounded-full backdrop-blur-sm hover:bg-red-500 transition-colors cursor-pointer"
                      aria-label="카메라 닫기"
                    >
                      <X size={20} />
                    </button>
                  </div>
                </>
              ) : (
                <div className="h-full flex flex-col items-center justify-center gap-6 p-8 bg-[#0B1426]">
                  <div className="grid grid-cols-2 gap-4 w-full h-full">
                    <button 
                      type="button"
                      onClick={handleFaceTakePhotoClick}
                      className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-[#1D2B46] bg-[#070D19] hover:border-neon hover:bg-neon/10 transition-all group/btn cursor-pointer"
                    >
                      <div className="p-4 rounded-full bg-[#0B1426] border border-[#1D2B46] group-hover/btn:border-neon/50 transition-colors">
                        <Camera size={30} className="text-neon" />
                      </div>
                      <div className="text-center">
                        <span className="block text-xs font-bold text-white">셀카 바로 찍기</span>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-text-light/50 mt-1">Camera Scan</span>
                      </div>
                    </button>
                    <button 
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-[#1D2B46] bg-[#070D19] hover:border-neon hover:bg-neon/10 transition-all group/btn cursor-pointer"
                    >
                      <div className="p-4 rounded-full bg-[#0B1426] border border-[#1D2B46] group-hover/btn:border-neon/50 transition-colors">
                        <Upload size={30} className="text-neon" />
                      </div>
                      <div className="text-center">
                        <span className="block text-xs font-bold text-white">사진 불러오기</span>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-text-light/50 mt-1">Album / File</span>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
          <input 
            type="file" 
            ref={faceCameraInputRef} 
            onChange={handleImageUpload} 
            accept="image/*" 
            capture="user"
            className="hidden" 
          />
          <input 
            type="file" 
            ref={imageInputRef} 
            onChange={handleImageUpload} 
            accept="image/*" 
            className="hidden" 
          />
          <canvas ref={canvasRef} className="hidden" />
          
          {selectedImage && !loading && (
            <motion.button 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={() => handleSubmit()}
              className="mt-8 px-12 py-4 rounded-xl bg-neon text-bg-dark font-bold tracking-wider text-sm hover:bg-[#f2d488] transition-all active:scale-95 cursor-pointer"
            >
              Begin Face Reading
            </motion.button>
          )}
        </div>
      )}

      {/* Travel Guide Helper */}
      {isTravelCategory && !response && !loading && (
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="mb-8 p-8 bg-[#0B1426] border border-[#1D2B46] rounded-2xl relative overflow-hidden group"
        >
          <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
            <Send size={100} className="rotate-12 text-neon" />
          </div>
          
          <div className="relative z-10">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-3 bg-neon text-bg-dark rounded-xl">
                <Lightbulb size={22} />
              </div>
              <div>
                <h3 className="text-lg font-bold tracking-tight text-neon">AI 여행 맞춤 가이드</h3>
                <p className="text-[11px] text-text-light/50 uppercase tracking-wider">Personalized Travel Planning</p>
              </div>
            </div>
            
            <div className="space-y-6">
              <p className="text-sm text-text-light leading-relaxed font-medium">
                원하시는 여행의 모습을 <span className="text-neon font-bold">텍스트로 상세히</span> 들려주세요. 
                아래의 정보를 포함할수록 더욱 완벽한 계획을 세워드릴 수 있습니다.
              </p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { label: "어디로?", detail: "일본 교토, 제주도 동부, 유럽 한 달 살기 등" },
                  { label: "언제, 얼마동안?", detail: "5월 중순 출발, 2박 3일 또는 일주일 일정" },
                  { label: "어떤 취향인가요?", detail: "조용한 카페, 로컬 맛집, 액티비티 위주 등" },
                  { label: "누구와 함께?", detail: "부모님과 함께, 아이와 함께, 연인과 첫 여행" },
                  { label: "예산 및 특별 요청", detail: "가성비 숙소 위주, 걷는 코스는 적게 등" }
                ].map((item, i) => (
                  <div key={i} className="p-4 bg-[#070D19] border border-[#1D2B46] rounded-xl hover:border-neon/40 transition-all duration-300">
                    <div className="text-xs font-bold text-neon mb-1.5 flex items-center gap-2">
                      <div className="w-1.5 h-1.5 bg-neon rounded-full" />
                      {item.label}
                    </div>
                    <div className="text-xs text-text-light/75 leading-snug">{item.detail}</div>
                  </div>
                ))}
              </div>

              <div className="pt-6 border-t border-[#1D2B46]">
                <div className="text-xs font-bold text-text-light/55 mb-3 flex items-center gap-2">
                  <Lightbulb size={13} className="text-neon" />
                  질문 가이드 및 예시 (클릭하여 자동 입력)
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {[
                    "일본 교토로 2박 3일 동안 부모님과 함께하는 힐링 여행 코스 짜줘. 너무 많이 걷지 않는 코스였으면 좋겠어.",
                    "제주도 동부권으로 아이들과 함께 가기 좋은 체험 위주 3박 4일 일정 추천해줘.",
                    "부산 영도 주변으로 혼자 가는 1박 2일 맛집 & 카페 투어 계획해줘."
                  ].map((example, i) => (
                    <button
                      key={i}
                      onClick={() => setPrompt(example)}
                      className="text-left p-4 bg-[#070D19] border border-[#1D2B46] rounded-xl text-xs text-text-light/70 hover:bg-neon/10 hover:border-neon/40 hover:text-white transition-all flex items-start gap-3 group/btn cursor-pointer"
                    >
                      <span className="text-neon/50 group-hover/btn:text-neon transition-colors mt-0.5">•</span>
                      <span className="flex-1">&quot;{example}&quot;</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* Suggestions Section */}
      {suggestions.length > 0 && !response && !loading && !(featureId === 'web-gen' && webWorkspaceMode === 'direct') && (
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-4">
            <Lightbulb size={14} className="text-neon" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-text-light/65">Quick Suggestions</span>
          </div>
          <div className="flex flex-wrap gap-3">
            {suggestions.map((suggestion, idx) => (
              <button
                key={idx}
                onClick={() => handleSuggestionClick(suggestion)}
                className="px-4 py-2 rounded-xl bg-[#0B1426] border border-[#1D2B46] text-xs text-text-light/75 font-bold hover:border-neon hover:text-neon transition-all cursor-pointer"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      )}

      <div ref={outputBoxRef} className="bg-[#0B1426] border border-[#1D2B46] rounded-2xl min-h-[400px] flex flex-col mb-10 relative">
        <div className="absolute top-0 right-0 p-4 flex gap-4 z-10">
          {(response || selectedImage || selectedFile || sajuData || faceData || namingData || pungsuData || youtubeUrl || webReferenceUrl) && (
            <button 
              onClick={() => { 
                setResponse(''); 
                setPrompt(''); 
                setSelectedImage(null); 
                setSelectedFile(null); 
                setAnalyzedPungsuImage(null);
                setMapMarkers([]); 
                setSajuData(null); 
                setFaceData(null); 
                setNamingData(null); 
                setPungsuData(null);
                setYoutubeUrl('');
                setWebReferenceUrl('');
                setWebExtractedSource(null);
                if (featureId === 'saju') {
                  localStorage.removeItem('any1_saju_data');
                  localStorage.removeItem('any1_saju_response');
                  sessionStorage.removeItem('any1_saju_data');
                  sessionStorage.removeItem('any1_saju_response');
                  sessionStorage.removeItem('any1_saju_consultation_history');
                  setSajuConsultationHistory([]);
                  setSajuClientQuestion('');
                  setSajuConsultationTopic('');
                  setSajuFollowUpQuestion('');
                } else if (featureId === 'naming') {
                  localStorage.removeItem('any1_naming_data');
                  localStorage.removeItem('any1_naming_response');
                  sessionStorage.removeItem('any1_naming_data');
                  sessionStorage.removeItem('any1_naming_response');
                } else if (featureId === 'pungsu') {
                  localStorage.removeItem('any1_pungsu_data');
                  localStorage.removeItem('any1_pungsu_response');
                  sessionStorage.removeItem('any1_pungsu_data');
                  sessionStorage.removeItem('any1_pungsu_response');
                }
              }}
              className="text-[11px] font-bold text-text-light/40 hover:text-red-400 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 size={12} />
              Reset
            </button>
          )}
          <div className="flex gap-1 items-center">
            <div className="w-1.5 h-1.5 rounded-full bg-neon/25" />
            <div className="w-1.5 h-1.5 rounded-full bg-neon/50" />
            <div className="w-1.5 h-1.5 rounded-full bg-neon" />
          </div>
        </div>
        
        <div className="p-6 sm:p-10 flex-grow">
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center space-y-4">
              <Loader2 className="animate-spin text-neon" size={32} />
              {['사주 원국을 계산 중입니다', '2027년 월별 흐름을 분석 중입니다', '결과를 정리 중입니다'].map((label, i) => (
                <span key={label} className={`text-sm font-bold ${i === loadingStep ? 'text-neon' : 'text-text-light/40'}`}>{i < loadingStep ? '✓ ' : ''}{label}</span>
              ))}
              <span className="text-xs text-text-light/60">보통 1분 정도 걸립니다. 이 화면을 닫지 마세요.</span>
            </div>
          ) : (
            <div className="prose prose-invert max-w-none prose-sm md:prose-base">
              {isTravelCategory && (mapMarkers.length > 0 || response) && (
                <MapViewer center={mapCenter} markers={mapMarkers} />
              )}
              {featureId === 'saju' && (sajuData || response) && (
                <div className="mb-6 flex flex-wrap items-center justify-between gap-4 p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    <span className="text-xs font-bold text-text-light/90">
                      {sajuName.trim() ? `${sajuName.trim()}님의 생년월일시:` : '현재 분석된 생년월일시:'}{' '}
                      <strong className="text-neon">
                        {sajuInputMode === 'direct'
                          ? `${directYearStem}${directYearBranch}년 ${directMonthStem}${directMonthBranch}월 ${directDayStem}${directDayBranch}일 ${directHourStem}${directHourBranch}시 (${gender === 'male' ? '남성' : '여성'})`
                          : `${year}년 ${month}월 ${day}일 ${hour === 'unknown' ? '시간 모름' : hour} (${calendar === 'solar' ? '양력' : isLeapMonth ? '음력 윤달' : '음력'} · ${gender === 'male' ? '남성' : '여성'})`}
                      </strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleShareResultPanel}
                      className="min-h-[44px] px-4 py-2.5 bg-[#FEE500] hover:bg-[#f5dc00] text-[#191919] text-xs font-black rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-[0_6px_18px_rgba(254,229,0,0.2)]"
                    >
                      <MessageCircle size={14} />
                      <span>친구·가족에게 카톡 공유</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSajuInputPanel((prev) => !prev);
                        if (typeof window !== 'undefined') {
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      }}
                      className="px-4 py-2 min-h-[44px] bg-neon text-bg-dark hover:bg-[#f2d488] text-xs font-bold transition-all flex items-center gap-1.5 rounded-xl cursor-pointer"
                    >
                      <RefreshCw size={13} />
                      {showSajuInputPanel ? '생년월일시 입력창 닫기' : '생년월일시 다시 입력하기'}
                    </button>
                  </div>
                </div>
              )}
              {faceData && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="mb-10"
                >
                  <FaceAnalysisView data={faceData} />
                </motion.div>
              )}
              {namingData && (
                <>
                  <div className="mb-6 flex flex-wrap items-center justify-between gap-4 p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                      <span className="text-xs font-bold text-text-light/90">
                        현재 추천 완료: <strong className="text-neon">{year}년 {month}월 {day}일 ({calendar === 'solar' ? '양력' : '음력'} {gender === 'male' ? '남성' : '여성'}) [{lastName}]씨</strong> 작명 결과
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNamingData(null);
                        setResponse('');
                        sessionStorage.removeItem('any1_naming_data');
                        sessionStorage.removeItem('any1_naming_response');
                      }}
                      className="px-4 py-2 bg-neon text-bg-dark hover:bg-[#f2d488] text-xs font-bold transition-all flex items-center gap-1.5 rounded-xl cursor-pointer"
                    >
                      <RefreshCw size={13} />
                      다른 사람 사주로 새이름 추천받기 (입력창 열기)
                    </button>
                  </div>
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="mb-10"
                  >
                    <NamingView data={namingData} />
                  </motion.div>
                </>
              )}
              {pungsuData && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="mb-10"
                >
                  <PungsuView data={pungsuData} analyzedImage={analyzedPungsuImage} />
                </motion.div>
              )}
              {response && (
                <div className="relative group/response border border-[#1D2B46] bg-[#070D19] p-6 mt-6 rounded-2xl">
                  {isApiKeyError && trialStatus.isAdmin && (
                    <div className="mb-6 p-6 border border-red-500/40 bg-red-500/10 rounded-2xl font-sans text-xs space-y-4">
                      {/* Alert Header */}
                      <div className="flex items-start gap-3">
                        <AlertCircle className="text-red-400 shrink-0 mt-0.5" size={20} />
                        <div className="space-y-1">
                          <h4 className="text-[13px] font-bold text-red-400">
                            [관리자 전용] Gemini API 키 연동 확인이 필요합니다
                          </h4>
                          <p className="text-text-light/80 leading-relaxed text-[11px]">
                            관리자용 Gemini API Key가 만료되었거나 설정되지 않았습니다. 아래에 새 키를 입력하시면 즉시 정상 작동합니다.
                          </p>
                        </div>
                      </div>

                      {/* Quick 1-minute Guide */}
                      <div className="p-4 border border-[#1D2B46] bg-[#0B1426] rounded-xl space-y-2 text-[11px] text-text-light/75">
                        <p className="font-bold text-white flex items-center gap-1.5">
                          <Key size={13} className="text-neon" /> 관리자 Gemini API 키 발급 방법:
                        </p>
                        <ol className="list-decimal pl-5 space-y-1 leading-relaxed">
                          <li>
                            <a 
                              href="https://aistudio.google.com/app/apikey" 
                              target="_blank" 
                              rel="noreferrer"
                              className="text-neon underline hover:text-[#f2d488] font-bold"
                            >
                              Google AI Studio 공식 키 발급 페이지 바로가기 (새창 열기 ↗)
                            </a>
                          </li>
                          <li>구글 계정으로 로그인 후 상단의 파란색 <strong className="text-white">&quot;Create API key&quot; (새 키 만들기)</strong> 버튼 클릭</li>
                          <li>생성된 <code className="text-neon bg-neon/15 px-1.5 py-0.5 rounded font-mono">AIzaSy...</code> 키를 복사하여 아래에 붙여넣고 버튼을 누르면 끝!</li>
                        </ol>
                      </div>

                      {/* Quick Activation Form */}
                      <div className="p-4 border border-neon/30 bg-[#0B1426] rounded-xl space-y-2.5">
                        <span className="text-[11px] font-bold text-neon flex items-center gap-1.5">
                          <Key size={12} /> 관리자 Gemini API Key 입력
                        </span>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="password"
                            placeholder="AIzaSy... 로 시작하는 API 키를 붙여넣으세요"
                            value={embedKeyInput}
                            onChange={(e) => setEmbedKeyInput(e.target.value)}
                            className="flex-grow bg-[#070D19] border border-[#1D2B46] p-2.5 text-xs text-text-light rounded-xl focus:border-neon outline-none font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = embedKeyInput.trim();
                              if (/^AIza[0-9A-Za-z_-]{20,}$/.test(trimmed)) {
                                localStorage.setItem('any1_custom_gemini_api_key', trimmed);
                                if (onApiKeyChange) onApiKeyChange(trimmed);
                                setIsApiKeyError(false);
                                setTimeout(() => {
                                  handleSubmit(undefined, prompt);
                                }, 100);
                              } else {
                                setIsApiKeyError(false);
                                setResponse('');
                                handleSubmit(undefined, prompt);
                              }
                            }}
                            className="px-6 py-2.5 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-bold transition-all rounded-xl shrink-0 cursor-pointer"
                          >
                            키 등록 및 즉시 실행 ⚡
                          </button>
                          {featureId === 'pungsu' && selectedImage ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedImage(null);
                                setIsApiKeyError(false);
                                setIsQuotaError(false);
                                setResponse('');
                              }}
                              className="px-4 py-2.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500 hover:text-bg-dark text-xs font-bold transition-all rounded-xl shrink-0 cursor-pointer"
                            >
                              사진 빼고 사주·풍수만 분석하기
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setIsApiKeyError(false);
                                setIsQuotaError(false);
                                handleSubmit(undefined, prompt);
                              }}
                              className="px-4 py-2.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500 hover:text-bg-dark text-xs font-bold transition-all rounded-xl shrink-0 cursor-pointer"
                            >
                              키 없이 개발자 모드로 즉시 실행 ⚡
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {isQuotaError && (
                    <div className="mb-6 p-6 border border-amber-500/35 bg-amber-500/10 rounded-2xl font-sans text-xs space-y-4">
                      {/* Alert Header */}
                      <div className="flex items-start gap-3">
                        <AlertCircle className="text-amber-400 shrink-0 mt-0.5" size={18} />
                        <div className="space-y-1">
                          <h4 className="text-[13px] font-bold text-amber-300">
                            [안내] 무료 일일/분당 사용 한도 초과
                          </h4>
                          <p className="text-text-light/75 leading-relaxed text-[11px]">
                            현재 공유 서버 키의 무료 처리 한도에 도달하였습니다. 일시적인 제한 없이 24시간 안정적이고 강력한 AI 분석을 누리시려면 개인 Gemini API Key를 연동해 주십시오.
                          </p>
                        </div>
                      </div>

                      {/* Pricing Bento Grid */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
                        <div className="p-4 border border-[#1D2B46] bg-[#0B1426] rounded-xl space-y-2.5">
                          <span className="text-[11px] font-bold text-neon flex items-center gap-1.5">
                            <Cpu size={12} className="text-neon" /> 무료 미디어 분석 및 데이터 한도
                          </span>
                          <ul className="space-y-2 text-[11px] text-text-light/65 leading-relaxed list-disc list-inside">
                            <li><strong>최대 20 GB</strong> 용량까지 파일(이미지/동영상/오디오 등) 무료 업로드 및 일시 보관(최대 48시간)과 전용 분석 처리가 완벽히 무료로 제공됩니다.</li>
                            <li>20 GB 용량 초과 시, 추가 1 GB당 단 <strong>약 $0.075 ~ $0.15 (약 100~200원)</strong> 수준의 초저가 데이터 전송 및 입력 토큰 비용만 소액 청구되므로 기가바이트(GB) 단위의 분석도 대단히 경제적입니다.</li>
                          </ul>
                        </div>

                        <div className="p-4 border border-[#1D2B46] bg-[#0B1426] rounded-xl space-y-2.5">
                          <span className="text-[11px] font-bold text-sky-400 flex items-center gap-1.5">
                            <Shield size={12} className="text-sky-400" /> 텍스트 입력/출력 종량제 요금
                          </span>
                          <ul className="space-y-2 text-[11px] text-text-light/65 leading-relaxed list-disc list-inside">
                            <li><strong>텍스트 입력 (Input)</strong>: 100만 토큰당 단 <strong>$0.075 (약 100원)</strong> (한글 기준 약 75만 자의 거대한 텍스트 분석 가능)</li>
                            <li><strong>텍스트 출력 (Output)</strong>: 100만 토큰당 <strong>$0.30 (약 400원)</strong> (한글 약 25만 자 내외의 장문 도출 가능)</li>
                            <li>입력하신 개인 키는 절대 서버 데이터베이스에 저장되지 않고 브라우저 안전 저장소(<code className="bg-[#070D19] px-1 py-0.5 rounded font-mono text-[10px]">localStorage</code>)에만 안전하게 보관됩니다.</li>
                          </ul>
                        </div>
                      </div>

                      {/* Quick Activation Form */}
                      <div className="p-4 border border-neon/25 bg-[#0B1426] rounded-xl space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                          <span className="text-[11px] font-bold text-neon flex items-center gap-1.5">
                            <Key size={12} /> 개인 API Key 간편 연동 및 즉시 재수행
                          </span>
                          <a 
                            href="https://aistudio.google.com/app/apikey" 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-neon/80 hover:text-neon underline text-[11px]"
                          >
                            구글 AI Studio에서 API 키 무료 발급 받기 ↗
                          </a>
                        </div>
                        
                        <div className="flex gap-2">
                          <input
                            type="password"
                            value={embedKeyInput}
                            onChange={(e) => setEmbedKeyInput(e.target.value)}
                            placeholder="개인 Gemini API Key를 입력하세요 (AIzaSy...)"
                            className="flex-grow bg-[#070D19] border border-[#1D2B46] px-4 py-2.5 text-xs text-text-light placeholder:text-text-light/30 outline-none focus:border-neon font-mono rounded-xl"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = embedKeyInput.trim();
                              if (trimmed && onApiKeyChange) {
                                onApiKeyChange(trimmed);
                                setIsQuotaError(false);
                                // Auto trigger resubmit
                                setTimeout(() => {
                                  handleSubmit(new Event('submit') as any);
                                }, 100);
                              } else {
                                alert('올바른 API Key를 입력해 주세요.');
                              }
                            }}
                            className="px-5 py-2.5 bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-bold transition-all rounded-xl shrink-0 cursor-pointer"
                          >
                            등록 및 즉시 재수행
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {featureId !== 'web-gen' && (
                    <div className="flex flex-wrap justify-end items-center gap-1.5 mb-3">
                      <button
                        type="button"
                        onClick={async () => {
                          const shareUrl = buildFeatureShareUrl(featureId);
                          const plainSnippet = response
                            .replace(/```[\s\S]*?```/g, '')
                            .replace(/[#>*_`]/g, '')
                            .replace(/\s+/g, ' ')
                            .trim()
                            .slice(0, 140);
                          const text = [
                            `✨ [Any1 AI · ${title}]`,
                            plainSnippet ? `${plainSnippet}...` : description,
                            `나도 직접 확인해 보기 👉 ${shareUrl}`
                          ].join('\n');
                          const outcome = await shareContentToKakaoOrClipboard({
                            title: `${title} | Any1 AI`,
                            text,
                            url: shareUrl
                          });
                          if (outcome === 'shared' || outcome === 'copied') {
                            setTextShared(true);
                            setTimeout(() => setTextShared(false), 2500);
                          }
                        }}
                        className="px-3.5 py-2 min-h-[36px] bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-[11px] font-bold text-amber-200 transition-all flex items-center gap-1.5 cursor-pointer rounded-lg"
                      >
                        {textShared ? <Check size={11} /> : <Share2 size={11} />}
                        {textShared ? '공유 준비 완료!' : '카톡 공유'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(response);
                            setTextCopied(true);
                            setTimeout(() => setTextCopied(false), 2000);
                          } catch (err) {
                            console.error("Failed to copy response text!", err);
                          }
                        }}
                        className="px-3.5 py-2 min-h-[36px] bg-[#0B1426] hover:bg-neon border border-[#1D2B46] hover:border-neon text-[11px] font-bold text-text-light hover:text-bg-dark transition-all flex items-center gap-1.5 cursor-pointer rounded-lg"
                      >
                        {textCopied ? <Check size={11} /> : <Copy size={11} />}
                        {textCopied ? '복사 완료' : '설명 복사'}
                      </button>
                    </div>
                  )}
                  {featureId === 'web-gen' ? (
                    <div className="pt-2">
                      <WebProgramWorkbench
                        response={response}
                        extractedSource={webExtractedSource}
                        loading={loading}
                        isDirectSandbox={directSandboxActive}
                        directFormatHint={directSandboxActive ? directCodeFormat : 'auto'}
                        adminKeylessMode={webAdminKeylessMode}
                        onIterate={(followUpPrompt) => handleSubmit(undefined, followUpPrompt, true)}
                      />
                    </div>
                  ) : featureId === 'saju' ? (
                    <div className="pt-1 space-y-6">
                      {/* 쉬운 말 풀이 (기본으로 보이는 본문) */}
                      <div className="markdown-body text-[14.5px] leading-relaxed text-text-light/90">
                        <ReactMarkdown>{sajuResultParts.easy}</ReactMarkdown>
                      </div>

                      {/* 전문 만세력 상세 + 사주 8자 표 (필요한 분만 펼치기) */}
                      {(Boolean(sajuResultParts.pro) || Boolean(sajuData)) && (
                        <div className="overflow-hidden rounded-2xl border border-[#1D2B46] bg-[#070D19]">
                          <button
                            type="button"
                            onClick={() => setIsSajuProOpen((prev) => !prev)}
                            aria-expanded={isSajuProOpen}
                            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.03] cursor-pointer"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <Info size={15} className="shrink-0 text-neon" />
                              <span className="min-w-0">
                                <span className="block text-[12.5px] font-bold text-white">
                                  {isSajuProOpen ? '전문 만세력 접기' : '전문 만세력 펼치기'}
                                </span>
                                <span className="block text-[11px] text-text-light/55 leading-relaxed">
                                  천간·지지·십신·신살과 내 사주 8자 표를 자세히 봅니다 (안 봐도 괜찮아요)
                                </span>
                              </span>
                            </span>
                            <ChevronDown
                              size={16}
                              className={`shrink-0 text-neon transition-transform ${isSajuProOpen ? 'rotate-180' : ''}`}
                            />
                          </button>

                          {isSajuProOpen && (
                            <div className="space-y-5 border-t border-[#1D2B46] px-4 py-5 sm:px-5">
                              {sajuData && (
                                <div className="overflow-x-auto">
                                  <SajuChart data={sajuData} />
                                </div>
                              )}
                              {sajuResultParts.pro && (
                                <div className="markdown-body markdown-body--pro text-[13px] leading-relaxed text-text-light/80">
                                  <ReactMarkdown>{sajuResultParts.pro}</ReactMarkdown>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-text-light leading-relaxed font-medium prose prose-invert max-w-none pt-1">
                      <ReactMarkdown>{response}</ReactMarkdown>
                    </div>
                  )}
                </div>
              )}

              {/* 사주 결과 공유 강화 패널 (카톡 공유 · 2027 운세·궁합 보내기 · 링크 복사) */}
              {featureId === 'saju' && (sajuData || response) && (
                <div className="relative mb-10 overflow-hidden rounded-2xl border-2 border-[#FEE500]/45 bg-gradient-to-br from-[#2A2109] via-[#16213A] to-[#0D172B] p-5 sm:p-7 shadow-[0_14px_38px_rgba(0,0,0,0.4)]">
                  <span className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-[#FEE500]/15 blur-3xl" />
                  <div className="relative space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEE500] text-[#191919] px-3 py-1 text-[11px] font-black">
                        <Share2 size={12} /> 입소문 공유
                      </span>
                      <span className="text-[10px] sm:text-[11px] font-bold text-[#FEE500]">
                        친구도 무료로 볼 수 있어요
                      </span>
                    </div>

                    <div className="flex items-start gap-3">
                      <span className="w-11 h-11 rounded-2xl bg-[#FEE500]/15 border border-[#FEE500]/45 flex items-center justify-center shrink-0">
                        <MessageCircle size={20} className="text-[#FEE500]" />
                      </span>
                      <div className="space-y-1 min-w-0">
                        <h4 className="text-base sm:text-xl font-black text-white leading-snug">
                          친구·가족에게 카톡으로 공유하기
                        </h4>
                        <p className="text-[11px] sm:text-xs text-text-light/85 leading-relaxed">
                          내 2027 운세·궁합을 보내 보세요. 링크를 받은 친구는{' '}
                          <strong className="text-[#FEE500]">회원가입·결제 없이</strong> 자기 생년월일만 넣고 바로
                          무료로 볼 수 있어요. 버튼을 누르면 결과 요약과 ojust.kr 링크가 카톡·문자로 전해집니다.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={handleShareResultPanel}
                        className="w-full min-h-[56px] px-4 py-3 rounded-xl bg-[#FEE500] hover:bg-[#f5dc00] active:scale-[0.99] text-[#191919] text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer shadow-[0_8px_20px_rgba(254,229,0,0.2)]"
                      >
                        <MessageCircle size={18} />
                        <span>친구·가족에게 카톡으로 공유하기</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleShareNewYearCompat}
                        className="w-full min-h-[56px] px-4 py-3 rounded-xl bg-neon/15 hover:bg-neon text-neon hover:text-bg-dark border border-neon/60 text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Sparkles size={18} />
                        <span>내 2027 운세·궁합 보내기</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyResultLink}
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/20 text-xs font-bold text-text-light hover:text-white transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {resultLinkCopied ? <Check size={15} /> : <Copy size={15} />}
                      <span>{resultLinkCopied ? '링크 복사 완료!' : '내 사주 결과 링크 복사'}</span>
                    </button>

                    {resultShareNotice && (
                      <p className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3.5 py-2.5 text-[11px] sm:text-xs font-bold text-emerald-300 leading-relaxed">
                        {resultShareNotice}
                      </p>
                    )}

                    <p className="text-[10px] sm:text-[11px] text-text-light/60 leading-relaxed">
                      링크로 들어온 친구는 회원가입·결제 없이 자기 생년월일만 넣고 무료로 사주·오늘의 운세·궁합을 볼 수
                      있어요.
                    </p>
                  </div>
                </div>
              )}

              {/* 철학관 1:1 심층 상담실 (Q&A Desk) */}
              {featureId === 'saju' && sajuData && (
                <div className="mt-8 border border-[#1D2B46] bg-[#070D19] p-6 rounded-2xl space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1D2B46] pb-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 bg-neon rounded-full" />
                        <h4 className="text-sm font-bold text-white flex items-center gap-2">
                          철학관 실시간 1:1 심층 상담 데스크
                        </h4>
                        <span className="text-[10px] px-2.5 py-0.5 bg-neon/15 text-neon font-bold border border-neon/30 rounded-md">
                          명식 연동 맞춤 문답
                        </span>
                      </div>
                      <p className="text-xs text-text-light/65">
                        고객이 상담 중 추가로 묻는 특정 사안(이직 타이밍, 특정 월의 매매/투자, 연애/결혼 인연 등)을 입력하시면, 이미 도출된 사주원국 및 대운·세운과 즉시 연계하여 핀포인트 처방을 내려드립니다.
                      </p>
                    </div>
                  </div>

                  {/* Quick Follow-up Question Chips */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-neon block">
                      자주 묻는 철학관 단골 상담 질문 (클릭 시 즉시 상담):
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {[
                        '올해 하반기 금전운과 가장 유리한 투자/매매 시기는?',
                        '직장 이직이나 부서 이동에 가장 길한 달(월)은 언제인가요?',
                        '배우자 인연은 어떤 띠나 성향의 사람이 가장 길한가요?',
                        '올해 조심해야 할 달(월운)과 피해야 할 선택은 무엇인가요?',
                        '시험/자격증 합격운과 승진운이 올해 강하게 들어오나요?',
                        '나의 사주에 행운을 부르는 개운법(행운의 색상, 방위, 숫자)은?'
                      ].map((quickQ, qIdx) => (
                        <button
                          key={qIdx}
                          type="button"
                          onClick={() => {
                            setSajuFollowUpQuestion(quickQ);
                            handleSajuFollowUpSubmit(quickQ);
                          }}
                          disabled={sajuConsulting}
                          className="px-3.5 py-1.5 bg-[#0B1426] hover:bg-neon hover:text-bg-dark border border-[#1D2B46] hover:border-neon text-[11px] font-bold text-text-light/85 transition-all rounded-xl cursor-pointer disabled:opacity-40"
                        >
                          💬 {quickQ}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Follow-up Question Input Form */}
                  <div className="flex flex-col sm:flex-row gap-2 pt-2">
                    <input
                      type="text"
                      value={sajuFollowUpQuestion}
                      onChange={(e) => setSajuFollowUpQuestion(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSajuFollowUpSubmit();
                        }
                      }}
                      placeholder="고객의 추가 질문을 입력하세요 (예: 올해 11월에 가게를 계약해도 될까요?)..."
                      className="flex-grow bg-[#0B1426] border border-[#1D2B46] focus:border-neon p-3 text-xs text-text-light placeholder:text-text-light/35 outline-none rounded-xl font-sans"
                    />
                    <button
                      type="button"
                      onClick={() => handleSajuFollowUpSubmit()}
                      disabled={!sajuFollowUpQuestion.trim() || sajuConsulting}
                      className="px-6 py-3 bg-neon hover:bg-[#f2d488] text-bg-dark font-bold text-xs transition-all rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-30 shrink-0"
                    >
                      {sajuConsulting ? (
                        <>
                          <Loader2 size={13} className="animate-spin" />
                          역학 심층 분석 중...
                        </>
                      ) : (
                        <>
                          <Sparkles size={13} />
                          상담 답변 도출 ⚡
                        </>
                      )}
                    </button>
                  </div>

                  {/* Consultation History Records */}
                  {sajuConsultationHistory.length > 0 && (
                    <div className="space-y-4 pt-4 border-t border-[#1D2B46]">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neon flex items-center gap-1.5">
                          철학관 맞춤 상담 처방전 기록 ({sajuConsultationHistory.length}건)
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSajuConsultationHistory([]);
                            sessionStorage.removeItem('any1_saju_consultation_history');
                          }}
                          className="text-[11px] text-text-light/45 hover:text-red-400 font-bold cursor-pointer"
                        >
                          상담 기록 초기화
                        </button>
                      </div>

                      <div className="space-y-3">
                        {sajuConsultationHistory.map((item, hIdx) => (
                          <div
                            key={hIdx}
                            className="p-5 border border-[#1D2B46] bg-[#0B1426] rounded-2xl space-y-3 relative group"
                          >
                            <div className="flex items-start justify-between gap-3 border-b border-[#1D2B46] pb-2.5">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 bg-neon text-bg-dark font-bold text-[10px] rounded-md tabular-nums">
                                  Q{hIdx + 1}
                                </span>
                                <h5 className="text-xs font-bold text-white">
                                  {item.question}
                                </h5>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[10px] text-text-light/45 font-mono tabular-nums">
                                  {item.timestamp}
                                </span>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await navigator.clipboard.writeText(`[철학관 고객 상담 기록]\n질문: ${item.question}\n\n[상담 처방]:\n${item.answer}`);
                                      setConsultationCopiedIndex(hIdx);
                                      setTimeout(() => setConsultationCopiedIndex(null), 2000);
                                    } catch (e) {}
                                  }}
                                  className="px-2.5 py-1 bg-[#070D19] hover:bg-neon hover:text-bg-dark border border-[#1D2B46] hover:border-neon text-[10px] font-bold text-text-light transition-all rounded-lg flex items-center gap-1 cursor-pointer"
                                >
                                  {consultationCopiedIndex === hIdx ? <Check size={10} /> : <Copy size={10} />}
                                  {consultationCopiedIndex === hIdx ? '복사됨' : '고객 전달용 복사'}
                                </button>
                              </div>
                            </div>

                            <div className="text-xs text-text-light/90 leading-relaxed font-sans prose prose-invert max-w-none pt-1">
                              <ReactMarkdown>{item.answer}</ReactMarkdown>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 무료 사주·신년운세·작명·관상 결과 맨 아래: 유료 전환 미리보기(티저)
                  - 첫 화면에서 고른 고민(신년운세·연애·시험·재물)에 맞는 한 줄과 잠금 버튼이 나옵니다.
                  - 이용권 활성 고객·관리자에게는 잠금 카드를 보여 주지 않습니다. */}
              {(featureId === 'saju' || featureId === 'naming' || featureId === 'face') &&
                (sajuData || namingData || faceData || response) &&
                !trialStatus.isAdmin &&
                !trialStatus.membership?.active && (
                  <PaidDeepDiveTeaser
                    featureId={featureId}
                    consultationTopic={sajuConsultationTopic}
                    featureLabel={
                      featureId === 'naming'
                        ? 'AI 작명 · 부족한 기운 채우는 이름 5개'
                        : featureId === 'face'
                          ? 'AI 관상 · 부족한 기운과 3개월 변화'
                          : undefined
                    }
                  />
                )}

              {(sajuData || namingData || pungsuData) && (
                <div className="mt-10 pt-6 border-t border-[#1D2B46] flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
                  <div className="text-xs text-text-light/55 leading-relaxed">
                    * 추출된 결과는 현재 브라우저 세션 동안만 임시 저장되며, 앱을 완전히 나갔다가 다시 들어오거나 새로고침하면 안전하게 정리됩니다. (입력하신 태어난 정보는 간편하게 유지됩니다.)
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setResponse('');
                      setSajuData(null);
                      setNamingData(null);
                      setPungsuData(null);
                      setAnalyzedPungsuImage(null);
                      setPrompt('');
                      localStorage.removeItem('any1_saju_data');
                      localStorage.removeItem('any1_saju_response');
                      sessionStorage.removeItem('any1_saju_data');
                      sessionStorage.removeItem('any1_saju_response');
                      localStorage.removeItem('any1_naming_data');
                      localStorage.removeItem('any1_naming_response');
                      sessionStorage.removeItem('any1_naming_data');
                      sessionStorage.removeItem('any1_naming_response');
                      localStorage.removeItem('any1_pungsu_data');
                      localStorage.removeItem('any1_pungsu_response');
                      sessionStorage.removeItem('any1_pungsu_data');
                      sessionStorage.removeItem('any1_pungsu_response');
                    }}
                    className="px-6 py-3 rounded-xl bg-neon text-bg-dark hover:bg-[#f2d488] text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shrink-0"
                  >
                    <Trash2 size={13} />
                    {featureId === 'saju' ? '새로운 사주 분석하기 (입력 수정)' : featureId === 'naming' ? '새이름 추천받기 (입력 수정)' : '새로운 풍수 진단하기 (입력 수정)'}
                  </button>
                </div>
              )}
              {!response && !sajuData && !faceData && !namingData && !pungsuData && !selectedImage && !selectedFile && featureId !== 'face' && featureId !== 'naming' && featureId !== 'pungsu' && (
                <div className="h-full flex flex-col items-center justify-center space-y-4 opacity-30">
                  <div className="w-12 h-12 border border-text-light/50 rounded-full flex items-center justify-center">
                    <div className="w-2 h-2 bg-neon rounded-full" />
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.35em]">Waiting for input stream</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {!(featureId === 'web-gen' && webWorkspaceMode === 'direct') && (
        <form onSubmit={handleSubmit} className="relative group">
        <div className="absolute -inset-0.5 bg-neon opacity-0 group-focus-within:opacity-10 transition-opacity blur-sm pointer-events-none" />
        
        {/* Upload Previews */}
        <div className="flex gap-4 mb-2">
          {selectedImage && (
            <div className="relative w-20 h-20 border border-neon/50 rounded-xl overflow-hidden">
              <img src={selectedImage} alt="Preview" className="w-full h-full object-cover" />
              <button 
                type="button"
                onClick={() => setSelectedImage(null)}
                className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 cursor-pointer"
              >
                <X size={10} />
              </button>
            </div>
          )}
          {selectedFile && (
            <div className="relative p-3 border border-neon/50 bg-[#0B1426] rounded-xl flex items-center gap-2">
              <FileIcon size={16} className="text-neon" />
              <span className="text-[11px] text-text-light/70 truncate max-w-[120px]">{selectedFile.name}</span>
              <button 
                type="button"
                onClick={() => setSelectedFile(null)}
                className="ml-2 text-red-400 cursor-pointer"
              >
                <X size={12} />
              </button>
            </div>
          )}
        </div>

        {featureId === 'creation' && (
          <div className="mb-4 bg-[#0B1426] border border-[#1D2B46] p-4 rounded-2xl relative z-10">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-neon flex items-center gap-1.5">
                <Video size={13} /> 유튜브 공유 주소 연동 (유튜브 기반 창작)
              </span>
              {ytId && (
                <span className="text-[10px] px-2 py-0.5 bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 font-bold rounded-md">
                  ✓ LINKED SUCCESS
                </span>
              )}
            </div>
            
            <div className="flex gap-2">
              <input
                type="text"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="유튜브 공유 주소 입력 (예: https://youtu.be/...)"
                className="flex-grow bg-[#070D19] border border-[#1D2B46] px-4 py-2.5 text-xs text-text-light placeholder:text-text-light/30 outline-none focus:border-neon font-mono rounded-xl"
              />
              {youtubeUrl && (
                <button
                  type="button"
                  onClick={() => setYoutubeUrl('')}
                  className="px-3.5 py-2.5 border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 text-xs font-bold transition-all rounded-xl shrink-0 cursor-pointer"
                >
                  지우기
                </button>
              )}
            </div>

            {ytId && (
              <div className="mt-4 border border-[#1D2B46] bg-[#070D19] rounded-xl overflow-hidden">
                <div className="p-2.5 border-b border-[#1D2B46] bg-[#0B1426] flex justify-between items-center text-[10px] text-text-light/55">
                  <span className="font-mono text-neon">YouTube Player Preview</span>
                  <span className="font-mono text-[10px]">Video ID: {ytId}</span>
                </div>
                <div className="relative pb-[56.25%] h-0 bg-black">
                  <iframe
                    className="absolute top-0 left-0 w-full h-full"
                    src={`https://www.youtube.com/embed/${ytId}`}
                    title="YouTube video player"
                    frameBorder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="no-referrer"
                    allowFullScreen
                  />
                </div>
              </div>
            )}
            
            <p className="text-[11px] text-text-light/45 mt-2 leading-relaxed">
              위 주소창에 유튜브 동영상 링크를 기입하시면, AI 어시스턴트가 영상의 맥락과 주제를 연동 분석하여 다른 이야기를 연계 창작하거나, 대본을 기반으로 소설, 시, 가사 등을 다양하게 저술합니다.
            </p>
          </div>
        )}

        {featureId === 'web-gen' && (
          <div className="mb-4 bg-[#0B1426] border border-[#1D2B46] p-4 sm:p-5 rounded-2xl relative z-10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-neon flex items-center gap-1.5">
                <Code2 size={14} /> 프로그램 · 웹 제작 스튜디오 설정
              </span>
              <span className="text-[11px] text-emerald-300/85 font-semibold">
                완결형 실행 코드 + 실시간 브라우저 미리보기 지원
              </span>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-text-light/70 block">제작 목표 환경 선택</span>
              <div className="flex flex-wrap gap-2">
                {[
                  '즉시 실행 웹앱 (HTML 올인원 + 인터랙티브 UI)',
                  'React + TypeScript (컴포넌트 + 즉시 미리보기 HTML)',
                  '풀스택 Node.js / Express + 프론트엔드',
                  'Python 자동화 / 데이터 처리 프로그램'
                ].map((stackOption) => (
                  <button
                    key={stackOption}
                    type="button"
                    onClick={() => setWebTargetStack(stackOption)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      webTargetStack === stackOption
                        ? 'bg-neon text-bg-dark border-neon'
                        : 'bg-[#070D19] text-text-light/75 border-[#1D2B46] hover:border-neon/45 hover:text-white'
                    }`}
                  >
                    {stackOption}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-text-light/70 flex items-center gap-1.5">
                  <Globe size={12} className="text-sky-400" /> 참고 유튜브 영상 또는 웹사이트 URL (선택 — 본문에 직접 붙여넣어도 자동 인식)
                </span>
                {getYouTubeId(webReferenceUrl || prompt) && (
                  <span className="text-[10px] px-2 py-0.5 bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 font-bold rounded-md">
                    ✓ 유튜브 영상 자동 분석 대기 중
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={webReferenceUrl}
                  onChange={(e) => setWebReferenceUrl(e.target.value)}
                  placeholder="https://youtu.be/... 또는 참고 서비스 URL 입력"
                  className="flex-grow bg-[#070D19] border border-[#1D2B46] px-4 py-2.5 text-xs text-text-light placeholder:text-text-light/30 outline-none focus:border-neon font-mono rounded-xl"
                />
                {webReferenceUrl && (
                  <button
                    type="button"
                    onClick={() => setWebReferenceUrl('')}
                    className="px-3 py-2 border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 text-xs font-bold rounded-xl shrink-0 cursor-pointer"
                  >
                    지우기
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-text-light/70 block">빠른 제작 템플릿 (클릭 시 입력란에 적용)</span>
              <div className="flex flex-wrap gap-2">
                {[
                  {
                    label: '🤖 멀티 AI 에이전트 연동 워크스페이스',
                    text: 'Claude, ChatGPT, Gemini 역할을 단계별로 연결해 하나의 질문으로 비교·검증·최종 보고서까지 만들어주는 멀티 AI 에이전트 워크플로우 웹앱을 완전한 코드로 제작해줘.'
                  },
                  {
                    label: '📅 예약 · 고객 CRM 대시보드',
                    text: '소상공인·병원·매장용 고객 예약 관리, 매출 통계 차트, 검색·필터 및 CSV 내보내기까지 실제 동작하는 반응형 관리 웹앱을 만들어줘.'
                  },
                  {
                    label: '🧾 자동 견적서 · 계산기 웹앱',
                    text: '항목별 단가·할인·부가세를 실시간 계산하고 인쇄용 견적서를 바로 PDF/프린트로 출력할 수 있는 업무용 견적 웹 프로그램을 만들어줘.'
                  }
                ].map((tpl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPrompt(tpl.text)}
                    className="px-3 py-1.5 rounded-xl bg-[#070D19] border border-[#1D2B46] hover:border-neon/50 text-[11px] font-bold text-text-light/75 hover:text-neon transition-all cursor-pointer"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Free Trial & Paid Membership Status Bar */}
        {trialStatus.isAdmin ? (
          <div className="flex justify-end mb-2.5">
            <span className="text-[11px] text-emerald-300 font-bold flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/40 select-none">
              <Shield size={12} className="text-emerald-300" />
              <span>관리자 무제한 프리 패스 적용 중 (결제·횟수 제한 없음)</span>
            </span>
          </div>
        ) : isWebDevFeature && !trialStatus.hasWebDevPass ? (
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-400/45">
            <span className="text-[11px] text-amber-200 font-bold flex items-center gap-1.5">
              <Crown size={12} className="text-amber-300 shrink-0" />
              <span>
                프로그램·웹 제작 도우미는 무료 체험 없이 <strong className="text-white">50,000원 전용 이용권(또는 1년 VIP)</strong> 결제 후 이용 가능합니다.
              </span>
            </span>
            <button
              type="button"
              onClick={() => openUpgradeCheckout('exhausted', title)}
              className="text-[11px] font-black px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-bg-dark transition-colors flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Crown size={11} />
              <span>50,000원 결제하기</span>
            </button>
          </div>
        ) : trialStatus.membership?.active ? (
          <div className="flex justify-end mb-2.5">
            <span className="text-[11px] text-emerald-300 font-bold flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 select-none">
              <Crown size={12} className="text-emerald-300" />
              <span>{trialStatus.membership.planName} 이용 중 (무제한)</span>
            </span>
          </div>
        ) : isLightFreeFeature ? (
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35">
            <span className="text-[11px] text-emerald-200 font-semibold flex items-center gap-1.5">
              <Cpu size={12} className="text-emerald-400 shrink-0" />
              <span>
                무료 개방 카테고리 · 사주 횟수 차감 없이 <strong className="text-white">하루 5회 무료 이용</strong> 가능
              </span>
            </span>
            <button
              type="button"
              onClick={() => openUpgradeCheckout('voluntary', title)}
              className="text-[11px] font-bold px-3 py-1 rounded-lg bg-white/5 hover:bg-emerald-400 text-emerald-300 hover:text-bg-dark border border-emerald-500/40 transition-colors flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Crown size={11} />
              <span>유료 무제한 전환</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 px-4 py-2.5 rounded-xl bg-[#0B1426] border border-[#1D2B46]">
            <span className="text-[11px] text-text-light/75 flex items-center gap-1.5">
              <Cpu size={12} className={trialStatus.freeRemaining > 0 ? 'text-neon' : 'text-amber-400'} />
              {trialStatus.freeRemaining > 0 ? (
                <span>
                  전체 통합 무료 체험{' '}
                  <strong className="text-neon tabular-nums">
                    {trialStatus.freeRemaining} / {trialStatus.freeTrialLimit}회
                  </strong>{' '}
                  남음
                </span>
              ) : (
                <span className="text-amber-300 font-bold">
                  전체 통합 무료 체험 {trialStatus.freeTrialLimit}회 사용 완료 — 유료 이용권으로 무제한 전환 가능
                </span>
              )}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  openUpgradeCheckout(trialStatus.freeRemaining > 0 ? 'voluntary' : 'exhausted', title)
                }
                className="text-[11px] font-bold px-3 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400 text-amber-300 hover:text-bg-dark border border-amber-400/40 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Crown size={11} />
                <span>{trialStatus.freeRemaining > 0 ? '유료 이용권 전환' : '지금 유료 전환하기'}</span>
              </button>
            </div>
          </div>
        )}

        <div className="relative">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={isTravelCategory
              ? "여행지, 일정, 취향 등을 자세히 입력해 주세요. (예: 교토 2박 3일 부모님과 힐링 여행)" 
              : `${title}에 요청할 내용을 입력해 주세요...`}
            className="w-full bg-[#0B1426] border border-[#1D2B46] rounded-2xl px-6 py-5 pr-40 focus:outline-none focus:border-neon text-text-light font-sans text-sm min-h-[140px] transition-all placeholder:text-text-light/30"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
          />
          
          {/* Universal Action Buttons */}
          <div className="absolute right-5 bottom-5 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              title="Upload Image"
              className="p-3 rounded-xl text-text-light/50 hover:text-neon bg-[#070D19] border border-[#1D2B46] hover:border-neon/40 transition-all cursor-pointer"
            >
              <ImageIcon size={18} />
            </button>
            <button
              type="button"
              onClick={() => genericFileInputRef.current?.click()}
              title="Upload File"
              className="p-3 rounded-xl text-text-light/50 hover:text-neon bg-[#070D19] border border-[#1D2B46] hover:border-neon/40 transition-all cursor-pointer"
            >
              <FileIcon size={18} />
            </button>
            <div className="w-px h-6 bg-[#1D2B46] mx-1" />
            <button
              type="submit"
              disabled={loading || (!prompt.trim() && !selectedImage && !selectedFile && !youtubeUrl.trim() && !webReferenceUrl.trim())}
              className="p-4 rounded-xl bg-neon text-bg-dark hover:bg-[#f2d488] disabled:opacity-20 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              {loading ? <Loader2 className="animate-spin" size={20} /> : <Send size={20} />}
            </button>
          </div>
        </div>

        {/* Hidden Inputs */}
        <input 
          type="file" 
          ref={imageInputRef} 
          onChange={handleImageUpload} 
          accept="image/*" 
          className="hidden" 
        />
        <input 
          type="file" 
          ref={genericFileInputRef} 
          onChange={handleGenericFileUpload} 
          className="hidden" 
        />
      </form>
      )}
        </>
      )}
    </div>
  );
}
