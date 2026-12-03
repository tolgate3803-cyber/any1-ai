import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Compass, 
  Map, 
  Sparkles, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  HelpCircle, 
  Info, 
  RotateCw, 
  ArrowUp,
  Layout,
  Home,
  Sliders,
  ShieldCheck,
  Copy,
  Check
} from 'lucide-react';

export interface DirectionItem {
  dir: string;
  type: string;
  desc: string;
}

export interface PrescriptionItem {
  room: string;
  title: string;
  status: '최상' | '양호' | '주의' | '경고' | string;
  text: string;
  remedy: string;
}

export interface PungsuAnalysisData {
  analysisType: 'interior' | 'compass' | 'water-veins' | string;
  visionMode?: string;
  kuaNumber?: string;
  photoObservedSummary?: string;
  favorableDirections?: DirectionItem[];
  unfavorableDirections?: DirectionItem[];
  interiorPrescriptions?: PrescriptionItem[];
  elementBalance?: {
    wood?: number;
    fire?: number;
    earth?: number;
    metal?: number;
    water?: number;
    [key: string]: number | undefined;
  };
  generalAdvice: string;
}

interface PungsuViewProps {
  data: PungsuAnalysisData;
  analyzedImage?: string | null;
}

export default function PungsuView({ data, analyzedImage }: PungsuViewProps) {
  const [activeTab, setActiveTab] = useState<'compass' | 'prescriptions' | 'elements'>(() =>
    (analyzedImage || data.photoObservedSummary || (data.analysisType === 'interior' && data.interiorPrescriptions?.length))
      ? 'prescriptions'
      : 'compass'
  );
  const [rotationAngle, setRotationAngle] = useState(0);
  const [adviceCopied, setAdviceCopied] = useState(false);
  const [directionsCopied, setDirectionsCopied] = useState(false);
  const [prescriptionsCopied, setPrescriptionsCopied] = useState(false);
  const [fullReportCopied, setFullReportCopied] = useState(false);

  const copyDirections = async () => {
    let text = "천명에 따른 길방(吉方) 및 피해야 할 흉방(凶方) 분석 결과:\n\n";
    if (data.favorableDirections) {
      text += "[길방 (Favorable)]\n";
      data.favorableDirections.forEach(item => {
        text += `- 방위: ${item.dir} (${item.type})\n  설명: ${item.desc}\n`;
      });
      text += "\n";
    }
    if (data.unfavorableDirections) {
      text += "[흉방 (Unfavorable)]\n";
      data.unfavorableDirections.forEach(item => {
        text += `- 방위: ${item.dir} (${item.type})\n  설명: ${item.desc}\n`;
      });
    }
    try {
      await navigator.clipboard.writeText(text);
      setDirectionsCopied(true);
      setTimeout(() => setDirectionsCopied(false), 2000);
    } catch (err) {
      console.error(err);
    }
  };

  const copyPrescriptions = async () => {
    let text = "공간 배치 및 비보 처방 결과:\n\n";
    if (data.interiorPrescriptions) {
      data.interiorPrescriptions.forEach((item, idx) => {
        text += `[${idx + 1}] 공간: ${item.room}\n- 상태: ${item.status}\n- 제목: ${item.title}\n- 설명: ${item.text}\n- AI 풍수 비보 처방: ${item.remedy}\n\n`;
      });
    }
    try {
      await navigator.clipboard.writeText(text);
      setPrescriptionsCopied(true);
      setTimeout(() => setPrescriptionsCopied(false), 2000);
    } catch (err) {
      console.error(err);
    }
  };

  const copyFullReport = async () => {
    let text = `☯️ AI 명가 풍수지리 처방서 ☯️\n\n`;
    if (data.kuaNumber) {
      text += `본명괘 (本命卦): ${data.kuaNumber}\n\n`;
    }
    text += `===============================\n`;
    text += `1. 천명에 따른 길방(吉方) 및 피해야 할 흉방(凶方)\n`;
    text += `===============================\n`;
    if (data.favorableDirections) {
      text += `[길방 (Favorable)]\n`;
      data.favorableDirections.forEach(item => {
        text += `- ${item.dir} (${item.type}): ${item.desc}\n`;
      });
    }
    if (data.unfavorableDirections) {
      text += `\n[흉방 (Unfavorable)]\n`;
      data.unfavorableDirections.forEach(item => {
        text += `- ${item.dir} (${item.type}): ${item.desc}\n`;
      });
    }
    text += `\n\n===============================\n`;
    text += `2. 공간 배치 및 비보 처방\n`;
    text += `===============================\n`;
    if (data.interiorPrescriptions) {
      data.interiorPrescriptions.forEach(item => {
        text += `[${item.room}] ${item.title} (상태: ${item.status})\n- 진단: ${item.text}\n- 풍수 처방: ${item.remedy}\n\n`;
      });
    }
    text += `===============================\n`;
    text += `3. AI 풍수 마스터 종합 처세 조언\n`;
    text += `===============================\n`;
    text += `${data.generalAdvice}\n`;
    
    try {
      await navigator.clipboard.writeText(text);
      setFullReportCopied(true);
      setTimeout(() => setFullReportCopied(false), 2000);
    } catch (err) {
      console.error(err);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case '최상':
        return <CheckCircle2 size={16} className="text-neon" />;
      case '양호':
        return <CheckCircle2 size={16} className="text-emerald-400" />;
      case '주의':
        return <AlertTriangle size={16} className="text-amber-400" />;
      case '경고':
        return <XCircle size={16} className="text-red-500" />;
      default:
        return <HelpCircle size={16} className="text-text-light/40" />;
    }
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case '최상':
        return 'bg-neon/10 border-neon/30 text-neon';
      case '양호':
        return 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400';
      case '주의':
        return 'bg-amber-500/10 border-amber-500/20 text-amber-400';
      case '경고':
        return 'bg-red-500/10 border-red-500/20 text-red-400';
      default:
        return 'bg-white/5 border-white/10 text-text-light/60';
    }
  };

  const getElementColor = (el: string) => {
    switch (el) {
      case 'wood': return 'bg-emerald-500';
      case 'fire': return 'bg-red-500';
      case 'earth': return 'bg-amber-600';
      case 'metal': return 'bg-slate-300';
      case 'water': return 'bg-sky-500';
      default: return 'bg-neon';
    }
  };

  const getElementNameKorean = (el: string) => {
    switch (el) {
      case 'wood': return '목 (木) - 성정과 활력';
      case 'fire': return '화 (火) - 열정과 승진';
      case 'earth': return '토 (土) - 안정과 부동산';
      case 'metal': return '금 (金) - 결단과 재물축적';
      case 'water': return '수 (水) - 지혜와 유통';
      default: return el;
    }
  };

  const rotateCompass = () => {
    setRotationAngle(prev => prev + 45);
  };

  // Cardinal directions layout for compass (degree from Top (North))
  const compassDirections = [
    { name: '북 (子)', angle: 0, isGood: true, label: 'North' },
    { name: '동북 (艮)', angle: 45, isGood: false, label: 'Northeast' },
    { name: '동 (震)', angle: 90, isGood: true, label: 'East' },
    { name: '남동 (巽)', angle: 135, isGood: true, label: 'Southeast' },
    { name: '남 (離)', angle: 180, isGood: true, label: 'South' },
    { name: '남서 (坤)', angle: 225, isGood: false, label: 'Southwest' },
    { name: '서 (兌)', angle: 270, isGood: false, label: 'West' },
    { name: '북서 (乾)', angle: 315, isGood: false, label: 'Northwest' }
  ];

  return (
    <div id="pungsu_view_root" className="w-full bg-[#0B1426] border border-border-dark p-6 md:p-8 rounded-2xl shadow-xl">
      {/* Top Header Banner */}
      <div className="relative mb-8 p-6 rounded-2xl border border-neon/25 bg-[#070D19]">
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-widest text-neon">AI Feng Shui & Spatial Alignment</span>
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-white">
              AI 명가 <span className="text-neon">풍수지리 처방서</span>
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={copyFullReport}
              className="px-4 py-2 bg-neon hover:bg-[#f2d488] text-bg-dark font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer rounded-xl"
              title="전체 처방 결과 텍스트 복사"
            >
              {fullReportCopied ? <Check size={13} /> : <Copy size={13} />}
              {fullReportCopied ? '전체 복사 완료' : '전체 처방 복사'}
            </button>
            {data.kuaNumber && (
              <div className="px-4 py-2 bg-[#0B1426] border border-neon/25 text-xs font-bold text-neon flex items-center gap-2 rounded-xl">
                <Compass size={14} />
                본명괘 (本命卦): <span className="font-extrabold text-white">{data.kuaNumber}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {(analyzedImage || data.photoObservedSummary) && (
        <div className="mb-8 p-4 md:p-5 rounded-2xl border border-neon/25 bg-[#070D19] flex flex-col sm:flex-row gap-4 items-start sm:items-center">
          {analyzedImage && (
            <div className="w-full sm:w-36 h-28 bg-[#0B1426] border border-border-dark rounded-xl shrink-0 overflow-hidden flex items-center justify-center">
              <img
                src={analyzedImage}
                alt="분석된 공간 사진"
                className="w-full h-full object-contain"
              />
            </div>
          )}
          <div className="flex-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-lg bg-neon/15 border border-neon/35 text-neon text-[11px] font-bold">
                {data.visionMode === 'optical'
                  ? '📸 공간 사진 실측 채광·오행 풍수 판독 완료'
                  : '📸 공간 사진 AI 비전 판독 완료'}
              </span>
            </div>
            {data.photoObservedSummary ? (
              <p className="text-xs text-text-light/85 leading-relaxed font-medium">
                {data.photoObservedSummary}
              </p>
            ) : (
              <p className="text-xs text-text-light/65 leading-relaxed">
                첨부하신 공간 사진의 배치·채광·색감과 본명괘(Kua) 사주를 결합하여 맞춤 풍수 처방을 도출했습니다.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-[#091121] p-1.5 rounded-2xl border border-border-dark mb-8">
        <button
          onClick={() => setActiveTab('compass')}
          className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            activeTab === 'compass' 
              ? 'bg-neon text-bg-dark shadow-sm' 
              : 'text-text-light/60 hover:text-white hover:bg-white/[0.04]'
          }`}
        >
          <Compass size={14} />
          공간 길방 분석 (나침반)
        </button>
        <button
          onClick={() => setActiveTab('prescriptions')}
          className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            activeTab === 'prescriptions' 
              ? 'bg-neon text-bg-dark shadow-sm' 
              : 'text-text-light/60 hover:text-white hover:bg-white/[0.04]'
          }`}
        >
          <Home size={14} />
          공간 배치 및 비보 처방
        </button>
        <button
          onClick={() => setActiveTab('elements')}
          className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            activeTab === 'elements' 
              ? 'bg-neon text-bg-dark shadow-sm' 
              : 'text-text-light/60 hover:text-white hover:bg-white/[0.04]'
          }`}
        >
          <Sliders size={14} />
          오행 기운 분석
        </button>
      </div>

      {/* Content Block */}
      <div className="min-h-[300px]">
        <AnimatePresence mode="wait">
          {activeTab === 'compass' && (
            <motion.div
              key="compass_tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
            >
              {/* Compass Interactive UI */}
              <div className="lg:col-span-5 flex flex-col items-center justify-center py-6">
                <div className="relative w-64 h-64 md:w-72 md:h-72 rounded-full border border-border-dark bg-[#070D19] flex items-center justify-center p-4 shadow-lg">
                  {/* Rotating Compass Outer Rim */}
                  <motion.div
                    animate={{ rotate: rotationAngle }}
                    transition={{ type: 'spring', damping: 15 }}
                    className="absolute inset-2 rounded-full border-4 border-double border-white/15 flex items-center justify-center"
                  >
                    {/* Tick Marks */}
                    {Array.from({ length: 24 }).map((_, i) => (
                      <div
                        key={i}
                        className="absolute w-[1px] h-3 bg-white/15"
                        style={{ transform: `rotate(${i * 15}deg) translateY(-130px)` }}
                      />
                    ))}

                    {/* Cardinal Letters */}
                    {compassDirections.map((dir, idx) => {
                      const angle = dir.angle;
                      const isFavorable = data.favorableDirections?.some(f => f.dir.includes(dir.name.substring(0, 1)));
                      const isUnfavorable = data.unfavorableDirections?.some(u => u.dir.includes(dir.name.substring(0, 1)));

                      let textClass = 'text-text-light/40';
                      if (isFavorable) {
                        textClass = 'text-neon font-extrabold';
                      } else if (isUnfavorable) {
                        textClass = 'text-red-400 font-bold';
                      }

                      return (
                        <div
                          key={idx}
                          className="absolute flex flex-col items-center justify-center"
                          style={{ transform: `rotate(${angle}deg) translateY(-100px) rotate(${-angle}deg)` }}
                        >
                          <span className={`text-[10px] md:text-xs tracking-tight ${textClass}`}>
                            {dir.name}
                          </span>
                        </div>
                      );
                    })}

                    {/* Inner Compass Star */}
                    <div className="w-16 h-16 rounded-full border border-border-dark flex items-center justify-center bg-[#0B1426]">
                      <div className="w-3 h-3 bg-neon rounded-full" />
                    </div>
                  </motion.div>

                  {/* Static Needle */}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="relative w-4 h-full flex flex-col items-center justify-between py-8">
                      {/* Red magnetic north needle point */}
                      <ArrowUp className="text-red-500" size={24} />
                      <div className="w-1 h-32 bg-gradient-to-b from-red-500 to-white/10" />
                    </div>
                  </div>
                </div>

                <button
                  onClick={rotateCompass}
                  className="mt-6 px-4 py-2 rounded-xl border border-neon/30 hover:border-neon bg-neon/10 hover:bg-neon/15 text-neon font-bold text-xs flex items-center gap-2 transition-all cursor-pointer"
                >
                  <RotateCw size={13} />
                  나침반 회전하기
                </button>
              </div>

              {/* Directional Analysis Details */}
              <div className="lg:col-span-7 space-y-6">
                <div>
                  <div className="flex justify-between items-center mb-3 border-b border-border-dark pb-2.5">
                    <h3 className="text-xs font-bold text-neon flex items-center gap-2">
                      <ShieldCheck size={14} />
                      천명에 따른 길방(吉方) 및 피해야 할 흉방(凶方)
                    </h3>
                    <button
                      type="button"
                      onClick={copyDirections}
                      className="px-3 py-1 bg-[#070D19] hover:bg-neon hover:text-bg-dark border border-border-dark hover:border-neon text-[11px] font-bold text-text-light transition-all flex items-center gap-1 cursor-pointer rounded-lg"
                      title="방위 분석 결과 복사"
                    >
                      {directionsCopied ? <Check size={11} /> : <Copy size={11} />}
                      {directionsCopied ? '복사됨' : '복사'}
                    </button>
                  </div>
                  <div className="space-y-3">
                    {/* Favorable Directions */}
                    {data.favorableDirections && data.favorableDirections.map((item, idx) => (
                      <div key={`fav-${idx}`} className="p-4 rounded-xl bg-[#070D19] border border-neon/20 flex items-start gap-3">
                        <div className="w-6 h-6 rounded-full bg-neon/10 border border-neon/25 flex items-center justify-center text-neon text-[11px] font-bold shrink-0 mt-0.5">
                          吉
                        </div>
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-bold text-white">{item.dir}</span>
                            <span className="text-[10px] font-bold text-neon px-2 py-0.5 rounded-md bg-neon/10">{item.type}</span>
                          </div>
                          <p className="text-xs text-text-light/70 leading-relaxed font-medium">{item.desc}</p>
                        </div>
                      </div>
                    ))}

                    {/* Unfavorable Directions */}
                    {data.unfavorableDirections && data.unfavorableDirections.map((item, idx) => (
                      <div key={`unfav-${idx}`} className="p-4 rounded-xl bg-[#070D19] border border-red-500/20 flex items-start gap-3">
                        <div className="w-6 h-6 rounded-full bg-red-500/10 border border-red-500/25 flex items-center justify-center text-red-400 text-[11px] font-bold shrink-0 mt-0.5">
                          凶
                        </div>
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-bold text-white">{item.dir}</span>
                            <span className="text-[10px] font-bold text-red-400 px-2 py-0.5 rounded-md bg-red-500/10">{item.type}</span>
                          </div>
                          <p className="text-xs text-text-light/70 leading-relaxed font-medium">{item.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'prescriptions' && (
            <motion.div
              key="prescriptions_tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <div className="flex justify-between items-center border-b border-border-dark pb-2.5">
                <h3 className="text-xs font-bold text-neon flex items-center gap-2">
                  <Home size={14} />
                  공간 배치 및 맞춤형 비보 처방 결과
                </h3>
                <button
                  type="button"
                  onClick={copyPrescriptions}
                  className="px-3 py-1 bg-[#070D19] hover:bg-neon hover:text-bg-dark border border-border-dark hover:border-neon text-[11px] font-bold text-text-light transition-all flex items-center gap-1 cursor-pointer rounded-lg"
                  title="처방 리스트 전체 복사"
                >
                  {prescriptionsCopied ? <Check size={11} /> : <Copy size={11} />}
                  {prescriptionsCopied ? '복사됨' : '복사'}
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {data.interiorPrescriptions && data.interiorPrescriptions.map((item, idx) => (
                  <div key={idx} className="p-6 rounded-2xl border border-border-dark bg-[#070D19] flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-4 border-b border-border-dark pb-3">
                        <span className="text-xs font-bold text-text-light/60">
                          [{item.room}]
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-lg border text-[10px] font-bold ${getStatusBadgeClass(item.status)} flex items-center gap-1`}>
                          {getStatusIcon(item.status)}
                          {item.status}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-white mb-2">{item.title}</h4>
                      <p className="text-xs text-text-light/65 leading-relaxed font-medium mb-4">{item.text}</p>
                    </div>
                    <div className="mt-4 p-4 rounded-xl bg-[#0B1426] border border-neon/20">
                      <div className="text-[11px] font-bold text-neon mb-1.5 flex items-center gap-1.5">
                        <Sparkles size={11} />
                        AI 풍수 비보(裨補) 처방
                      </div>
                      <p className="text-xs text-text-light/85 leading-relaxed font-semibold">{item.remedy}</p>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {activeTab === 'elements' && (
            <motion.div
              key="elements_tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              {data.elementBalance && (
                <div className="p-6 rounded-2xl border border-border-dark bg-[#070D19]">
                  <h3 className="text-xs font-bold text-neon mb-6 flex items-center gap-2">
                    <Sliders size={14} />
                    공간 오행 에너지 밸런스 지수
                  </h3>
                  <div className="space-y-5">
                    {Object.entries(data.elementBalance).map(([key, val]) => {
                      if (typeof val !== 'number') return null;
                      return (
                        <div key={key} className="space-y-1.5">
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-text-light/85 font-bold">{getElementNameKorean(key)}</span>
                            <span className="font-mono tabular-nums font-bold text-white">{val}%</span>
                          </div>
                          <div className="h-2.5 w-full bg-[#0B1426] border border-border-dark rounded-full overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${val}%` }}
                              transition={{ duration: 1, ease: 'easeOut' }}
                              className={`h-full rounded-full ${getElementColor(key)}`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* General Advice Banner */}
      <div className="mt-8 p-6 rounded-2xl border border-border-dark bg-[#070D19] relative group/advice">
        <div className="absolute top-4 right-4 z-10 opacity-75 group-hover/advice:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(data.generalAdvice);
                setAdviceCopied(true);
                setTimeout(() => setAdviceCopied(false), 2000);
              } catch (err) {
                console.error("Failed to copy advice!", err);
              }
            }}
            className="px-2.5 py-1 bg-[#0B1426] hover:bg-neon border border-border-dark hover:border-neon text-[11px] font-bold text-text-light hover:text-bg-dark transition-all flex items-center gap-1 cursor-pointer rounded-lg"
            title="조언 복사하기"
          >
            {adviceCopied ? <Check size={11} /> : <Copy size={11} />}
            {adviceCopied ? '복사됨' : '복사'}
          </button>
        </div>
        <h3 className="text-xs font-bold text-neon mb-3 flex items-center gap-2">
          <Info size={14} />
          AI 풍수 마스터 종합 처세 조언
        </h3>
        <p className="text-xs text-text-light/80 leading-relaxed font-medium pr-16">
          {data.generalAdvice}
        </p>
      </div>
    </div>
  );
}
