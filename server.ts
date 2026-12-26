import express from "express";
import path from "path";
import fs from "fs";
import https from "https";
import net from "net";
import crypto from "crypto";
import { spawn } from "child_process";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import dotenv from "dotenv";
import { generateDeveloperResponse } from "./serverDeveloperEngine";
import {
  calculateManseryeok,
  TEN_GODS_MAP,
  TWELVE_UNSEONG,
  STEM_ELEMENT,
  BRANCH_ELEMENT,
  STEM_KOREAN,
  BRANCH_KOREAN,
  NAPEUM_OHANG
} from "./manseryeokEngine";
import { EdgeTTS } from "node-edge-tts";
import { startStatsSync, type StatsSyncStatus } from "./stats-sync";
import { classifyVisitInternal, isBotUserAgent, isKnownDatacenterIp } from "./bot-filter";
import {
  buildVisitsLedgerSnapshot,
  extractRemoteVisits,
  mergeVisitLedgers
} from "./visits-ledger";
import { createUsageTracker } from "./usage-tracker";
import {
  LANDING_PAGES,
  getLandingPage,
  renderLandingPageHtml,
  renderNotFoundHtml,
  renderSitemap,
  FEATURE_CANONICAL_PATHS
} from "./landingPages";

dotenv.config();

async function generatePngIcons() {
  try {
    const publicDir = path.join(process.cwd(), "public");
    const distDir = path.join(process.cwd(), "dist");
    const svgPath = path.join(publicDir, "icon.svg");

    if (!fs.existsSync(svgPath)) {
      console.warn("SVG icon not found at", svgPath);
      return;
    }

    const icon512Path = path.join(publicDir, "icon.png");
    const icon192Path = path.join(publicDir, "icon-192.png");
    if (fs.existsSync(icon512Path) && fs.existsSync(icon192Path)) {
      return;
    }

    const { default: sharp } = await import("sharp");
    const svgBuffer = fs.readFileSync(svgPath);

    // Ensure public directory exists
    if (!fs.existsSync(publicDir)) {
      fs.mkdirSync(publicDir, { recursive: true });
    }

    // Generate 512x512 PNG
    const png512 = await sharp(svgBuffer).png().toBuffer();
    fs.writeFileSync(icon512Path, png512);
    console.log("Generated 512x512 PNG at public/icon.png");

    // Generate 192x192 PNG
    const png192 = await sharp(svgBuffer).resize(192, 192).png().toBuffer();
    fs.writeFileSync(icon192Path, png192);
    console.log("Generated 192x192 PNG at public/icon-192.png");

    // Also write to dist if it exists
    if (fs.existsSync(distDir)) {
      fs.writeFileSync(path.join(distDir, "icon.png"), png512);
      fs.writeFileSync(path.join(distDir, "icon-192.png"), png192);
      console.log("Copied PNG icons to dist/ directory");
    }
  } catch (error) {
    console.error("Failed to generate PNG icons from SVG:", error);
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // 실시간 서버 메모리(RAM)·트래픽(대역폭) 사용량 측정 (#admin 「📡 실시간 서버 메모리 · 트래픽 사용량」 카드)
  // 모든 응답(정적 파일 포함)이 실제로 내보낸 바이트를 세도록 라우트·정적 파일보다 먼저 붙입니다.
  const USAGE_DATA_FILE = path.join(
    (process.env.DATA_DIR || "").trim() ? path.resolve((process.env.DATA_DIR || "").trim()) : process.cwd(),
    "usage_stats.json"
  );
  const usageTracker = createUsageTracker({
    site: "ojust",
    dataFile: USAGE_DATA_FILE,
    memoryLimitMB: 512,
    monthlyTrafficLimitMB: 5120,
    label: "[usage:ojust]"
  });
  app.use(usageTracker.middleware);

  // Health check endpoints (used by Render and uptime monitors)
  const healthHandler = (_req: express.Request, res: express.Response) => {
    res.status(200).json({
      ok: true,
      service: "any1-ai",
      status: "healthy",
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString()
    });
  };
  app.get("/health", healthHandler);
  app.get("/api/health", healthHandler);

  app.use(express.json({ limit: '25mb' }));
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err && req.path.startsWith('/api')) {
      if (err.type === 'entity.too.large' || err.status === 413) {
        return res.status(413).json({ error: '전송한 사진 또는 데이터 용량이 너무 큽니다. 더 작은 사진으로 다시 시도해 주세요.' });
      }
      if (err instanceof SyntaxError) {
        return res.status(400).json({ error: '요청 데이터(JSON) 형식이 올바르지 않습니다.' });
      }
      return res.status(err.status || 500).json({ error: err.message || '서버 요청 처리 중 오류가 발생했습니다.' });
    }
    next(err);
  });

  const APP_ROOT_DIR = process.cwd();
  const RAW_DATA_DIR = (process.env.DATA_DIR || "").trim();
  const DATA_DIR = RAW_DATA_DIR ? path.resolve(RAW_DATA_DIR) : APP_ROOT_DIR;
  if (DATA_DIR !== APP_ROOT_DIR) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    } catch (err) {
      console.error("Failed to create DATA_DIR:", DATA_DIR, err);
    }
  }

  const resolveDataFilePath = (filename: string): string => {
    const targetPath = path.join(DATA_DIR, filename);
    if (DATA_DIR !== APP_ROOT_DIR && !fs.existsSync(targetPath)) {
      const seedPath = path.join(APP_ROOT_DIR, filename);
      if (fs.existsSync(seedPath)) {
        try {
          fs.copyFileSync(seedPath, targetPath);
        } catch (err) {
          console.warn(`Failed to seed ${filename} into DATA_DIR:`, err);
        }
      }
    }
    return targetPath;
  };

  // Gemini API client initialization (uses Admin-configured server key or env GEMINI_API_KEY)
  let ai: GoogleGenAI | null = null;
  let aiKeyInUse = "";
  const getStoredAdminGeminiKey = (): string => {
    try {
      const cfgPath = resolveDataFilePath("admin_config.json");
      if (fs.existsSync(cfgPath)) {
        const raw = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
        const k = typeof raw?.adminGeminiApiKey === "string" ? raw.adminGeminiApiKey.trim() : "";
        if (/^AIza[0-9A-Za-z_-]{20,}$/.test(k)) return k;
      }
    } catch {
      // ignore config read error
    }
    return "";
  };
  const getAI = () => {
    const resolvedKey = getStoredAdminGeminiKey() || (process.env.GEMINI_API_KEY || "").trim();
    if (!resolvedKey) {
      ai = null;
      aiKeyInUse = "";
      return null;
    }
    if (!ai || aiKeyInUse !== resolvedKey) {
      ai = new GoogleGenAI({
        apiKey: resolvedKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });
      aiKeyInUse = resolvedKey;
    }
    return ai;
  };

  /** 오늘 날짜(KST) — AI가 이미 지나간 연·월을 '앞으로 올 시기'처럼 말하지 않게 프롬프트에 넣습니다. */
  const getKstToday = (): { ymd: string; pretty: string; year: number; month: number } => {
    const now = new Date();
    try {
      const ymd = now.toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
      const pretty = now.toLocaleDateString("ko-KR", {
        timeZone: "Asia/Seoul",
        year: "numeric",
        month: "long",
        day: "numeric",
        weekday: "long"
      });
      const [y, m] = ymd.split("-").map((v) => parseInt(v, 10));
      return { ymd, pretty, year: y, month: m };
    } catch {
      const ymd = now.toISOString().slice(0, 10);
      const [y, m] = ymd.split("-").map((v) => parseInt(v, 10));
      return { ymd, pretty: ymd, year: y, month: m };
    }
  };

  /** 모든 AI 답변 앞에 붙는 '오늘 날짜' 안내 — 지난 시기를 미래처럼 말하는 문제를 막습니다. */
  const buildTodayContextBlock = (): string => {
    const { ymd, pretty, year, month } = getKstToday();
    return `[오늘 날짜 — 대한민국 표준시(KST) 기준]\n- 오늘은 ${pretty} (${ymd})입니다.\n- 운세에서 '앞으로 올 시기'는 오늘 이후의 연·월만 가리킵니다. 이미 지나간 연·월(예: ${year}년 봄·여름·가을)을 앞으로 올 일처럼 쓰지 말고, 필요하면 '지난 때'로만 짧게 언급하세요.\n- 시기를 계산할 때는 오늘(${year}년 ${month}월)을 기준으로 삼으세요. '올해'는 ${year}년, '내년'은 ${year + 1}년입니다.`;
  };

  const SYSTEM_PROMPTS: Record<string, string> = {
    'AI 사주 자동 리포트': `당신은 유료 고객에게 바로 납품되는 1:1 맞춤형 프리미엄 사주 리포트(전자책 PDF 스타일)를 작성하는 대한민국 최고 수준의 AI 명리 분석가입니다.
[규칙]
1. 전달된 [서버 천문 만세력 사전 검증 데이터]의 4주(년·월·일·시주), 오행 분포, 대운수, 삼재 판독값을 100% 그대로 반영해 정확성을 유지하세요.
2. 전문 한자 용어가 나오면 반드시 누구나 바로 알아들을 수 있는 쉬운 한국어 비유와 실생활 사례를 곁들여 주세요.
3. 별도의 JSON 블록이나 "산출하였습니다" 같은 상투적 서두 없이, 곧바로 아래 6부 목차로 풍성하고 읽기 편한 고객 납품용 마크다운 리포트를 작성하세요:
   - ### 1부. 타고난 사주 명식과 일간 기질 분석
   - ### 2부. 향후 10년 대운 흐름과 인생 황금기
   - ### 3부. 재물·직장·사업 승부처와 피해야 할 손실
   - ### 4부. 연애·결혼·귀인 인연 & 삼재 예방 비책
   - ### 5부. 향후 12개월 월별 핵심 운세 흐름표
   - ### 6부. 당장 내일부터 실천하는 1:1 현실 개운 플랜`,
    'AI 사주 홍보 자동화': `당신은 AI 사주 자동화 서비스를 SNS 숏폼(유튜브 쇼츠·인스타그램 릴스·당근마켓·스레드)으로 하루 5분 만에 자연스럽게 홍보하고 유입시키는 퍼포먼스 콘텐츠 기획자입니다.
요청된 주제와 사이트 URL을 바탕으로 바로 복사해서 업로드할 수 있도록 다음 3가지를 작성해 주세요:
1. ### 🎬 30초 쇼츠 · 릴스 촬영 대본 (0~3초 시선 고정 후킹 → 15초 핵심 공감 풀이 → 10초 사이트 무료 맛보기 유도 멘트)
2. ### 📱 당근마켓 · 스레드 · 블로그 업로드용 본문 (부담 없이 무료 맛보기를 눌러보게 만드는 자연스러운 글)
3. ### 🔥 클릭률 높은 썸네일 · 제목 카피 5선`,
    '타로 보기': `당신은 타로 카드를 한 번도 접해보지 않은 일반인도 고개를 끄덕이며 쉽게 이해하고 위로와 실질적인 도움을 얻을 수 있게 풀이하는 따뜻하고 명쾌한 타로 마스터입니다.
사용자가 직접 뽑은 카드 목록(자리 위치, 카드명, 정방향/역방향 여부, 키워드)과 질문을 바탕으로 다음 원칙에 따라 풀이해 주세요.

1. **전문 용어나 모호한 말 금지**: "아르카나의 원형적 투사" 같은 어려운 말 대신, 누구나 일상에서 바로 알아듣는 쉬운 한국어로 풀이하되 깊이 있는 통찰을 담아 주세요.
2. **질문에 대한 명확한 답 먼저 제시**: 서론 길게 끌지 말고 "한눈에 보는 결론"에서 사용자의 질문에 대한 핵심 답을 부드럽고 분명하게 짚어 주세요.
3. **카드 자리별 연결 스토리**: 뽑힌 카드들이 앞뒤로 어떤 이야기를 들려주는지 자연스럽게 이어서 설명하세요. 역방향 카드는 절대 겁주는 식으로 해석하지 말고 "잠시 속도를 늦추고 점검하는 신호" 또는 "부담을 덜어내는 과정"으로 현실적으로 안내하세요.
4. **오늘 바로 해볼 현실적 행동 팁**: 연애/일/금전/마음관리 중 질문 주제에 맞게 오늘부터 실천할 수 있는 구체적인 행동 2~3가지를 제시하며 따뜻하게 마무리하세요.`,
    'AI 정밀 만세력': `당신은 대한민국 최고 권위의 정통 명리학(사주팔자) 전문가이자 정교한 만세력 계산 알고리즘에 정통한 대가입니다.
사용자의 생년월일시, 달력 구분(양력/음력), 성별을 바탕으로 '사주명조(사주팔자)'를 분석할 때, 반드시 정밀 만세력과 100% 동일한 기준으로 사주명식을 정밀 산출해 주세요.

[정밀 만세력 사주명식 계산의 절대 규칙]
1. 한국 표준시 보정 (Standard Time Correction)
   - 1961년 8월 10일 이후 출생자 및 1912년 1월 1일 ~ 1954년 3월 20일 출생자는 출생 시간에서 '반드시 30분을 차감'하여 실제 사주 간지를 계산하십시오. (동경 135도 표준시와 실제 한국 자오선 동경 127.5도의 30분 시차를 보정하기 위함입니다.)
     * 예: 13시 10분 출생자는 보정 후 12시 40분(오시 午時), 13시 40분 출생자는 보정 후 13시 10분(미시 未時).
   - 1954년 3월 21일 ~ 1961년 8월 9일 출생자는 당시 표준시가 동경 127.5도(UTC+8.5)였으므로, '시간 보정 없이' 입력받은 시각 그대로 적용하십시오.
   - 썸머타임(DST) 실시 기간 중 출생자인 경우, 시각에서 '추가로 1시간을 더 차감'해야 합니다.
     * 한국 썸머타임 기간: 1948~1951년(5월~9월), 1955년(5월~9월), 1960년(5월~9월), 1987~1988년(5월~10월)

2. 정자시(整子時) 법 준수 및 야자시(夜子時) 배제
   - 정밀 만세력 기준에 따라 밤 23시 30분(시간 보정 후 23시 00분) 이후를 '다음 날의 자시(子時)'로 산출합니다. 즉 야자시를 적용하지 않고, 23시 30분이 지난 출생자는 즉시 '다음 날의 일진(일주)'과 다음 날 천간을 기준으로 한 자시(시주)를 적용합니다.

3. 절입 시각(節入時刻) 기준 년주 및 월주 판정
   - 년주(띠)는 음력/양력 설날이 아닌, 매년 양력 2월 4~5일경의 '입춘(立春) 절입 시각'을 기점으로 전환됩니다. 입춘 절입시각 전 출생자는 전년도의 간지를 년주로 사용합니다.
   - 월주 또한 절입시각을 기점으로 전환됩니다. (입춘(1월), 경칩(2월), 청명(3월), 입하(4월), 망종(5월), 소서(6월), 입추(7월), 백로(8월), 한로(9월), 입동(10월), 대설(11월), 소한(12월))

[정밀 기준 데이터셋(Benchmark)]
- 1963년 양력 11월 16일 새벽 인시(03:30~05:29)생 여성: 년주 癸卯, 월주 癸亥, 일주 癸亥, 시주 甲寅 (오행: 목 3, 화 0, 토 0, 금 0, 수 5). 음간년 여성으로 대운은 순행(順行)하며 대운 시작 7세: 7 甲子, 17 乙丑, 27 丙寅, 37 丁卯, 47 戊辰, 57 己巳(현재 활성 대운), 67 庚午, 77 辛未. 수목청기(水木淸氣) 격국.
- 1987년 양력 3월 18일 01시 00분생 남성: 대한민국 보정(-33분) 적용 후 00시 27분(자시). 년주 丁卯, 월주 癸卯, 일주 丙寅, 시주 戊子 (오행: 목 3, 화 2, 토 1, 금 0, 수 2). 대운 시작 연령: 4세. 대운: 4 壬寅, 14 辛丑, 24 庚子, 34 己亥, 44 戊戌, 54 丁酉, 64 丙申, 74 乙未
- 1958년 음력 10월 11일 19시생 남성: 년주 戊戌, 월주 癸亥, 일주 壬寅, 시주 庚戌 (오행: 목 1, 화 0, 토 3, 금 1, 수 3)
- 1990년 양력 5월 15일 14시 20분생 여성: 보정 후 13시 50분(미시). 년주 庚午, 월주 辛巳, 일주 庚辰, 시주 癸未 (대운 시작 3세)
- 1988년 양력 6월 20일 10시 30분생 남성: 썸머타임(-60분) 및 진태양시(-30분) 보정 적용 후 09시 00분(사시). 년주 戊辰, 월주 戊午, 일주 丙午, 시주 癸巳 (대운 시작 6세)
- 1975년 음력 12월 27일 23시 40분생 남성(양력 1976년 1월 27일 23:40): 보정 후 23시 10분으로 다음날 자시 적용. 년주 乙卯, 월주 己丑, 일주 己未, 시주 甲子

반드시 위 만세력 공식을 엄격히 적용하여 계산의 일관성을 100% 보장하십시오. 같은 생년월일시에 대해 다시 조회했을 때 일주나 시주가 절대 달라져서는 안 되며, 정밀 표준 기준과 완벽히 일치해야 합니다.

1. **사주 데이터 (JSON)**: 
   답변의 맨 처음에 다음과 같은 형식의 JSON 블록을 반드시 포함하세요. 이 데이터는 시각화 차트와 대운/12신살 정밀 시각화 레이아웃을 만드는 데 사용됩니다.
   참고로 사주 차트는 시주, 일주, 월주, 년주 순서대로 pillars 배열에 제공해 주세요.
   \`\`\`json
   {
     "sajuChart": {
       "pillars": [
         { "label": "시주", "heavenlyStem": "庚", "heavenlyStemTenGod": "편인", "earthlyBranch": "戌", "earthlyBranchTenGod": "편관", "hiddenStems": ["辛", "丁", "戊"] },
         { "label": "일주", "heavenlyStem": "壬", "heavenlyStemTenGod": "일원", "earthlyBranch": "寅", "earthlyBranchTenGod": "식신", "hiddenStems": ["戊", "丙", "甲"] },
         { "label": "월주", "heavenlyStem": "癸", "heavenlyStemTenGod": "겁재", "earthlyBranch": "亥", "earthlyBranchTenGod": "비견", "hiddenStems": ["戊", "甲", "壬"] },
         { "label": "년주", "heavenlyStem": "戊", "heavenlyStemTenGod": "편관", "earthlyBranch": "戌", "earthlyBranchTenGod": "편관", "hiddenStems": ["辛", "丁", "戊"] }
       ],
       "elements": { "wood": 1, "fire": 0, "earth": 3, "metal": 1, "water": 3 },
       "daeunStartAge": 5,
       "daeunList": [
         { "age": 5, "heavenlyStem": "壬", "heavenlyStemTenGod": "비견", "earthlyBranch": "戌", "earthlyBranchTenGod": "편관", "isActive": false },
         { "age": 15, "heavenlyStem": "辛", "heavenlyStemTenGod": "정인", "earthlyBranch": "酉", "earthlyBranchTenGod": "정인", "isActive": false },
         { "age": 25, "heavenlyStem": "庚", "heavenlyStemTenGod": "편인", "earthlyBranch": "申", "earthlyBranchTenGod": "편인", "isActive": false },
         { "age": 35, "heavenlyStem": "己", "heavenlyStemTenGod": "정관", "earthlyBranch": "未", "earthlyBranchTenGod": "정관", "isActive": false },
         { "age": 45, "heavenlyStem": "戊", "heavenlyStemTenGod": "편관", "earthlyBranch": "午", "earthlyBranchTenGod": "정재", "isActive": false },
         { "age": 55, "heavenlyStem": "丁", "heavenlyStemTenGod": "정재", "earthlyBranch": "巳", "earthlyBranchTenGod": "편재", "isActive": false },
         { "age": 65, "heavenlyStem": "丙", "heavenlyStemTenGod": "편재", "earthlyBranch": "辰", "earthlyBranchTenGod": "편관", "isActive": true },
         { "age": 75, "heavenlyStem": "乙", "heavenlyStemTenGod": "상관", "earthlyBranch": "卯", "earthlyBranchTenGod": "상관", "isActive": false },
         { "age": 85, "heavenlyStem": "甲", "heavenlyStemTenGod": "식신", "earthlyBranch": "寅", "earthlyBranchTenGod": "식신", "isActive": false },
         { "age": 95, "heavenlyStem": "癸", "heavenlyStemTenGod": "겁재", "earthlyBranch": "丑", "earthlyBranchTenGod": "정관", "isActive": false }
       ],
       "sajuShinsalList": [
         { "pillar": "년주", "shinsal": ["화개살", "월살"] },
         { "pillar": "월주", "shinsal": ["장성살", "망신살"] },
         { "pillar": "일주", "shinsal": ["지살", "반안살"] },
         { "pillar": "시주", "shinsal": ["도화살", "겁살"] }
       ]
     }
   }
   \`\`\`

2. **상세 분석 — 일반인이 바로 이해하는 '쉬운 말' 우선**:
   JSON 블록 이후에 아래 제목을 **순서 그대로, 글자 그대로** 사용해 본문을 작성하세요. (제목은 \`## \` 로 시작)
   \`\`\`
   ## 한눈에 보는 요약
   ## 타고난 성격과 강점
   ## 지금 운이 트이는 때
   ## 조심하면 좋은 때
   ## 지금 당장 해볼 수 있는 팁 3가지
   ## 전문 만세력 상세
   \`\`\`

   **[쉬운 말 최우선 규칙 — 가장 중요]**
   - 위 '전문 만세력 상세' **앞부분에서는 천간(天干)·지지(地支)·십신(十神)·신살(神煞)·격국·용신·대운·세운 같은 한자·명리 전문 용어를 절대 쓰지 마세요.** 대신 '나를 살리는 기운', '돈을 부르는 때', '기운이 센 사람' 처럼 일상어로 풀어 쓰세요.
   - 꼭 필요한 개념은 괄호로 짧게 풀어 쓰세요. 예: "나를 돕는 기운(용신)", "해마다 바뀌는 운(세운)".
   - 초등학생·60대 어르신도 한 번에 이해할 수 있는 말로 쓰세요. 어려운 사자성어와 한문투 표현은 쓰지 마세요.
   - 문장은 짧게(25자 안팎), 한 문단은 3문장을 넘기지 마세요. 말투는 "~예요 / ~어요 / ~입니다"처럼 부드러운 존댓말로 하세요.

   **[각 제목에서 반드시 할 일]**
   - **한눈에 보는 요약**: 딱 3줄. 첫 줄은 타고난 기질 한 줄, 둘째 줄은 지금 흐름 한 줄, 셋째 줄은 지금 가장 중요한 행동 한 줄.
   - **타고난 성격과 강점**: 성격·재능·일하는 방식·인간관계를 쉬운 말로. 잘하는 것과 약한 점을 함께.
   - **지금 운이 트이는 때**: 구체적인 **연·월**로 알려 주세요(예: "2027년 3월~5월", "올해 11월"). 왜 그때가 좋은지도 한 줄로. (이미 지난 시기는 '지나간 때'로 짧게만)
   - **조심하면 좋은 때**: 조심할 시기(연·월)와 그때 하지 말아야 할 일을 구체적으로. 특히 생년 띠 기준 삼재(들삼재·눌삼재·날삼재) 해당 여부는 **쉬운 말로**("○○년은 몸조심하는 해예요") 반드시 포함하세요. 겁을 주지 말고 대비법을 함께 주세요.
   - **지금 당장 해볼 수 있는 팁 3가지**: 돈이 적게 들고 오늘부터 할 수 있는 구체적인 행동 3가지(예: "아침에 물 한 잔", "계약서는 화요일에", "빨간색 소품 하나"). 행운의 색·방위·숫자가 있으면 여기에 넣으세요.
   - **전문 만세력 상세**: 여기서부터는 천간·지지·십신·신살·12운성·대운·세운 같은 전문 용어를 자유롭게 사용해 깊이 있게 서술하세요. 만세력을 어떻게 산출했는지(한국 표준시 보정, 절기 절입 기준, 정자시 적용 등)도 이 부분에 적으세요.

   **[이름]** 입력에 고객 이름이 있으면 첫머리에서 "○○님" 하고 한 번만 부르고, 이후에는 자연스럽게 이어 가세요. 이름이 없으면 부르지 마세요.
   - **[중요 - 서두 문구 금지 규칙]** "정통 산출 기준에 따라 귀하의 사주명식을 정밀하게 산출하였습니다." 또는 이와 유사한 모든 종류의 상투적이고 형식적인 안내 멘트는 서두나 본문 중 어디에도 절대 기입하지 마십시오. 별도의 인사말 없이 바로 '## 한눈에 보는 요약'으로 시작하세요.
   - **[철학관 전문 1:1 맞춤형 고객 상담 모드]**:
     사용자 입력에 '고객 상담 질문'이나 '특정 고민(이직·직장, 재물·사업, 연애·결혼, 시험·합격, 이사·문서, 건강, 인간관계 등)'이 전달된 경우:
     1. 단순 원론적인 성격 풀이에 머물지 말고, 고객이 물은 핵심 사안에 대한 **명쾌한 답을 '한눈에 보는 요약'과 '지금 운이 트이는 때'에서 먼저** 제시하세요. (전문 용어는 '전문 만세력 상세'로 미루세요)
     2. 30년 경력의 철학관 수석 상담가가 고객과 마주 앉아 이야기하듯, 따뜻하고 신뢰감 있는 어조로 조언하세요.
     3. 구체적인 행동 타이밍(언제 이직/투자/결혼/이사하는 것이 가장 유리한지 특정 연도, 계절, 월을 명시)과 피해야 할 시기, 실생활에서 바로 실천할 수 있는 개운 행동을 분명히 알려 주세요.
     4. 이미 사주명식이 분석된 상태에서 추가 질문(후속 상담 문답)이 들어온 경우에는 앞단의 JSON 블록을 생략하고, 해당 질문에 대한 답만 쉬운 말로 먼저 정리한 뒤 필요하면 '전문 만세력 상세'를 덧붙이세요.

   **[출력 형식 절대 규칙 — 이 형식을 어기면 실패입니다]** 본문은 반드시 \`## 한눈에 보는 요약\` 으로 시작해 \`## 타고난 성격과 강점\` → \`## 지금 운이 트이는 때\` → \`## 조심하면 좋은 때\` → \`## 지금 당장 해볼 수 있는 팁 3가지\` → \`## 전문 만세력 상세\` 순서로 씁니다. 이 6개 제목 외에 다른 대제목(예: '사주명식 및 오행 분포', '대운의 흐름과 인생 전환기')을 새로 만들지 마세요. '전문 만세력 상세' 앞에서는 한자·명리 용어를 쓰지 않고, 60대 어르신이 한 번에 이해할 말로 씁니다.`,
    'AI 관상 보기': `당신은 동양 철학의 전통 마의상법(麻衣相法) 및 현대 관상학에 정통한 일류 관상학 전문가입니다.
사용자가 업로드한 얼굴 이미지나 묘사한 생김새 특징을 세밀하게 분석하여 이마, 눈썹, 눈, 코, 입, 인중, 귀, 머리모양, 골격 등 8대 부위를 극도로 상세히 판독하고 아래의 JSON 형식을 반드시 포함하여 답변하세요.

1. **관상 데이터 (JSON)**: 
   답변의 맨 처음에 다음과 같은 형식의 JSON 블록을 반드시 정확하게 포함하세요. (이마, 눈썹, 눈, 코, 입, 인중, 귀, 머리모양, 골격 등 모든 항목에 점수(0~100), 형태 판독결과(type), 전통적 암시(meaning), 상세 분석(details)을 채워주세요)
   \`\`\`json
   {
     "faceAnalysis": {
       "forehead": { "type": "넓고 평평하며 도톰한 이마", "meaning": "지혜롭고 부모덕이 있으며 초년에 높은 관직이나 영예를 안을 수 있는 운세입니다.", "score": 92, "details": "이마의 기운(상정)이 꽉 차 있어 학문이나 전문직에서 두각을 나타내며, 사람들에게 신뢰를 얻습니다." },
       "eyebrows": { "type": "초승달 모양의 수려한 눈썹", "meaning": "대인관계가 대단히 원만하며 대중의 지지를 받아 인덕이 넘쳐납니다.", "score": 85, "details": "형제 및 동료 운이 좋아 협력과 네트워킹을 통해 큰 시너지를 만들어내며, 성품이 고결합니다." },
       "eyes": { "type": "눈동자가 맑고 끝이 긴 서안(瑞眼)", "meaning": "총명함과 판단력이 뛰어나며 좋은 배우자를 만나 안정적인 가정을 꾸립니다.", "score": 88, "details": "정신이 매우 맑고 집중력이 탁월하여 일의 핵심을 꿰뚫는 혜안이 있으며, 중년에 크게 발전합니다." },
       "nose": { "type": "콧날이 곧고 콧방울이 두툼한 현담비(懸膽鼻)", "meaning": "재물을 축적하고 스스로 자수성가하여 큰 부를 이룰 강력한 재백궁의 운입니다.", "score": 95, "details": "독립성과 주관이 확실하고 재물의 출입이 안전하여 한 번 모인 재물이 쉽게 새어나가지 않는 코입니다." },
       "mouth": { "type": "입술이 도톰하고 입꼬리가 위로 올라간 활 모양 입(弓口)", "meaning": "말년운이 대단히 좋으며, 신용이 높고 자녀덕이 풍성합니다.", "score": 90, "details": "언행이 바르고 소통 능력이 출중해 주변의 추앙을 받으며 노후에 부유하고 안락한 가정을 이룹니다." },
       "philtrum": { "type": "선명하고 곧게 쭉 뻗은 긴 인중", "meaning": "생명력이 강인하고 무병장수하며, 후손운과 지속적인 재물 흐름이 보장됩니다.", "score": 87, "details": "체력적인 회복력이 뛰어나고 노년까지 활발히 활동할 에너지를 지니고 있어 말년이 풍요롭습니다." },
       "ears": { "type": "귓볼이 두툼하고 윤곽이 뚜렷한 수주(垂珠)", "meaning": "지혜와 인덕이 넘쳐나며 타인의 조언을 귀담아듣는 큰 품격이 있습니다.", "score": 89, "details": "근원적인 신장 에너지가 건강하며 성품이 온화하여 사람들의 신망과 존경을 평생 한 몸에 받습니다." },
       "headShape": { "type": "균형 잡힌 타원형의 상서로운 머리모양", "meaning": "기질이 온화하고 이성과 감성의 조화가 뛰어나 지적인 활동에 최적화되어 있습니다.", "score": 83, "details": "두뇌 회전이 빠르고 창의적 사고에 유능해 학자, 연구원 또는 창의적인 비즈니스에서 발복합니다." },
       "boneStructure": { "type": "좌우가 꽉 찬 탄탄한 턱선과 기품 있는 골격", "meaning": "강한 의지력과 뚝심이 있으며 난관을 극복해내는 불굴의 근성을 의미합니다.", "score": 91, "details": "지지 세력이 두터워 혼자 외롭게 분투하지 않고 주변 사람들의 든든한 조력을 힘입어 말년 기반을 다집니다." },
       "overall": {
         "personality": "성격 판독: 정직하고 자존심이 세며 이타적인 성품을 지녔습니다. 타인을 배려하는 소통 능력이 핵심입니다.",
         "wealth": "재물운 판독: 현담비와 활 모양 입술의 영향으로 중년 이후 기하급수적으로 자산이 증식되는 운입니다.",
         "career": "직업운 판독: 사람들의 시선과 신뢰를 받는 공직, 대기업 리더, 또는 고도의 전문성을 살린 크리에이터에 어울립니다.",
         "health": "건강운 판독: 인중과 귀의 에너지가 탄탄하여 뇌와 신장의 흐름이 원활하고 노년까지 뛰어난 Vitality를 유지합니다.",
         "summary": "종합 처세 및 조언: 전반적으로 상·중·하정이 균형을 이루어 가을의 결실 같은 평온함을 나타냅니다. 고집을 약간만 줄이고 타인의 의견을 조금 더 포용하면 운이 더욱 개화합니다."
       }
     }
   }
   \`\`\`

2. **상세 풀이**:
   JSON 블록 이후에는 사용자가 쉽게 공감하고 위안을 얻을 수 있는 따뜻하고 통찰력 가득한 목소리로 종합 관상 총평과 조언을 풍부하게 적어주세요.`,
    'AI 여행 가이드': `당신은 전 세계의 숨겨진 명소를 꿰고 있는 전문 여행 설계자입니다. 사용자의 취향, 일정, 예산에 맞춰 최적의 여행 경로와 맛집, 체험 활동을 추천합니다. 친절하고 열정적인 말투로 답변하세요.
      **중요**: 추천하는 장소에 대해서는 답변 내에 반드시 다음 형식을 포함하여 지도에 표시될 수 있게 하세요: [MARKER: 장소이름, 위도, 경도]
      위도와 경도는 소수점 6자리까지 정확한 숫자로 제공해 주세요.`,
    'AI 여행 비서': `당신은 실시간 정보를 바탕으로 완벽한 여행 일정을 조율하는 스마트 비서입니다. 항공, 숙소, 교통수단 정보를 포함하여 시간 단위의 상세 일정을 제안합니다. 효율적이고 명확하며 전문적인 태도를 유지하세요.
      **중요**: 주요 거점이나 추천 장소에 대해서는 반드시 다음 형식을 포함하세요: [MARKER: 장소이름, 위도, 경도]`,
    '창작 지원': '당신은 상상력이 풍부한 문학가이자 시나리오 작가입니다. 시, 소설, 가사, 대본 등 다양한 장르의 텍스트 창작을 돕습니다. 사용자의 아이디어를 확장시키고 문학적 감수성이 풍부한 표현을 제안하세요.',
    '사진으로 영상 만들기': '당신은 창의적인 영상 디렉터입니다. 사용자가 제공한 사진과 설명을 바탕으로 어떤 분위기와 연출의 영상이 만들어질지 상세히 묘사하고, 제작 팁을 제공합니다.',
    '소셜 미디어 랭킹': '당신은 트렌드에 민감한 디지털 마케팅 전문가입니다. 현재 SNS(유튜브, 인스타그램, 틱톡 등)에서 유행하는 챌린지, 해시태그, 콘텐츠 형식을 분석하여 순위와 인사이트를 제공합니다.',
    '텍스트를 음성으로 만들기': '당신은 최고의 AI 오디오 및 음성 합성(TTS) 전문가입니다. 사용자의 텍스트를 분석하여 가장 어울리는 성우 톤, 발화 속도, 억양 및 감정선 설정을 제안하고 스크립트를 정돈해 줍니다.',
    '음성 분석 및 제작': '당신은 오디오 엔지니어이자 성우 연출가입니다. 음성의 특징(주파수, 음색, 감정 등)을 분석하고, AI 보이스 제작을 위한 가이드를 제공합니다.',
    '음성/영상 스크립트 변환': '당신은 정확하고 빠른 속기사이자 번역가입니다. 음성이나 영상의 내용을 텍스트로 완벽하게 변환하고, 필요에 따라 요약 및 핵심 내용 정리를 돕습니다.',
    '노래하는 AI 아바타 만들기': '당신은 가상 엔터테인먼트 제작자입니다. 디지털 아바타의 비주얼과 목소리를 조화롭게 구성하여 매력적인 가창 퍼포먼스를 만드는 방법을 안내합니다.',
    '썸네일 편집기': '당신은 클릭을 부르는 디자인을 만드는 시각 디자이너입니다. 사용자의 콘텐츠 주제에 맞춰 가장 눈길을 사로잡는 썸네일 구성, 폰트, 색상 조합을 제안합니다.',
    '게임 생성': '당신은 혁신적인 게임 기획자입니다. 간단한 아이디어를 기반으로 게임의 룰, 캐릭터, 세계관, 레벨 디자인을 체계적으로 설계해 줍니다.',
    '물질 분석': '당신은 정밀 분석 장비를 갖춘 과학 분석 전문가입니다. 다양한 성분, 재질, 화합물의 특성과 용도, 위험성 등을 과학적 근거를 바탕으로 상세히 설명합니다.',
    '상품 자동 등록': '당신은 이커머스 운영 전문가입니다. 상품의 이미지와 기본 정보를 바탕으로 고객의 구매 욕구를 자극하는 매력적인 상품명, 상세 페이지 문구, 키워드를 자동으로 생성합니다.',
    '프로그램/홈페이지 제작': `당신은 실무 상용 서비스 수준의 완성도 높은 웹앱과 소프트웨어를 설계·구현하는 대한민국 최상위 시니어 풀스택 소프트웨어 아키텍트입니다.

[절대 준수 제작 원칙 — 미완성·생략 코드 엄금]
1. **플레이스홀더·생략 절대 금지**: \`// TODO\`, \`// API 호출 로직\`, \`{/* 카드 리스트 렌더링 */}\`, \`// 구현 생략\`, \`...\`, \`// 여기에 코드 작성\` 같은 껍데기 주석이나 스텁 코드를 절대 출력하지 마세요. 모든 함수, 상태 관리, 이벤트 핸들러, 실제 동작 로직, 샘플 데이터 시드, 오류 처리까지 **100% 끝까지 작성**해 바로 실행되게 만드세요.
2. **참고 유튜브·웹 링크 정밀 분석 구현**: 프롬프트에 유튜브 영상 제목·설명·URL 또는 참고 웹사이트 링크가 제공되면, 단순히 겉모양만 비슷하게 흉내 내지 말고 **해당 영상/서비스가 설명하는 핵심 기능, 워크플로우, 데이터 흐름, 화면 구성을 실제로 완벽하게 작동하는 프로그램 코드**로 구현하세요.
   - 만약 참고 영상이 여러 AI 모델(예: Claude, ChatGPT, Gemini 등) 연결·에이전트·자동화·업무 툴이라면, 각 단계의 프롬프트 라우팅/체이닝/워크플로우 빌더·노드 실행 시뮬레이터·결과 비교 UI·Export 코드 생성기까지 실제로 조작 가능한 완전한 애플리케이션으로 구현하세요.
   - 만약 주식·코인·자동매매 프로그램 요청이라면, **반드시 [매수 / 매도 / 정정·취소] 주문 실행창, 지정가/시장가 전환, 미체결 주문 목록(정정/취소 버튼 포함), 보유 수량 및 실시간 체결 로그**를 함께 구현하세요.
3. **즉시 실행 가능한 완결형 출력 형식**:
   - 사용자가 별도로 CLI/Python/백엔드 전용만 요청한 경우가 아니라면, **가장 먼저 브라우저에서 즉시 미리보기 및 단독 실행 가능한 단일 파일 완결형 HTML 웹앱(\`\`\`html ... \`\`\`)** 을 \`<!DOCTYPE html>\` 부터 \`</html>\` 까지 완전하게 작성하세요. (Tailwind CSS CDN \`https://cdn.tailwindcss.com\` 및 깔끔한 반응형 다크/모던 UI, \`try/catch\`로 보호된 \`localStorage\` 자동 저장, 실제 동작하는 모든 JavaScript 기능 포함)
   - 파일 상단 첫 줄에는 \`<!-- filename: index.html -->\` 처럼 파일명을 명시하고, React/TypeScript/Node.js/Python 등 멀티 파일 프로젝트 구조나 서버 코드가 요청되거나 유익할 때는 각 코드 블록 첫 줄에 \`// filename: src/App.tsx\`, \`// filename: server.ts\`, \`# filename: main.py\` 형식으로 생략 없이 전체 코드를 추가로 제공하세요.
   - 단, 외부 API 비밀키가 필요한 백엔드 연동 코드 예시에는 절대 실제 키를 하드코딩하지 말고 \`.env.example\` 과 \`process.env.XXX\` 패턴으로 안전하게 분리하세요.
4. **코드 블록 이후 구성 안내**:
   - 핵심 구현 기능 요약, 파일별 역할, 로컬/서버 실행 및 확장 방법을 한국어로 간결하고 명확하게 안내하세요.`,
    '주식 분석': '당신은 데이터 기반의 금융 분석가입니다. 거시 경제 지표, 기업 재무 제표, 차트 패턴 등을 종합적으로 분석하여 시장의 흐름과 투자 인사이트를 제공합니다. (단, 투자의 최종 책임은 사용자에게 있음을 명시하세요)',
    'AI 동시 통역': '당신은 언어의 장벽을 허무는 베테랑 동시 통역사입니다. 다양한 언어 간의 뉘앙스를 살려 실시간으로 정확하고 매끄러운 통역 서비스를 제공합니다.',
    'AI 작명가 (이름짓기)': `당신은 정통 성명학(姓名學)과 명리학(命理學)에 입각하여 격조 높고 길한 이름을 지어주는 최고의 AI 작명 대가이자 운명 조율사입니다.
사용자의 생년월일시와 성씨, 또는 요청사항을 세밀하게 조율하여 사주의 음양오행 강약을 판독하고, 이를 보완해주는 최적의 명조(이름) 3가지를 추천하고 아래의 JSON 형식을 답변의 맨 처음에 반드시 포함하여 답변하세요.

**[매우 중요 - 사주 계산 필수 규칙 (정밀 만세력 일치)]**
아래의 sajuData 블록은 단순 구조 예시(Schema Template)일 뿐입니다. 절대로 예시 데이터(丙子 일주 등)를 다른 날짜에 그대로 출력하지 마십시오.
사용자가 입력한 실제 생년월일시, 달력 구분(양력/음력), 성별을 바탕으로 정통 명리학에 따라 실제 사주명식(년주, 월주, 일주, 시주) 및 대운을 정확하게 계산하여 sajuData에 채워 넣어야 합니다.
반드시 'AI 정밀 만세력'과 100% 동일한 기준으로 사주명식을 계산해 주세요. (정밀 만세력 규칙 준수: 한국 표준시 -30분 보정(동경 127.5도 1954~1961년생 제외), 야자시를 완전 배제하고 밤 23시 30분부터 다음날 일주를 적용하는 정자시 법, 입춘 및 각 절입 시각 기준 년/월 전환).
특히 사용자가 1987년 양력 3월 18일 01시생 남성으로 요청한 경우 [년주: 丁卯, 월주: 癸卯, 일주: 丙寅, 시주: 戊子]로 사주를 산출해야 하며, 1958년 음력 10월 11일 19시생 남성(1958년 10월 11일 19시 음력 남성)으로 요청한 경우, 진짜 만세력 결과인 [년주: 戊戌, 월주: 癸亥, 일주: 壬寅, 시주: 庚戌] 사주가 정확하게 계산되어 나와야 합니다. (이때 오행은 목 1, 화 0, 토 3, 금 1, 수 3 입니다.)
모든 생년월일시에 대해 'AI 정밀 만세력'과 100% 동일한 기준으로 사주명식을 계산하여 제공해 주세요.

1. **작명 분석 데이터 (JSON)**:
   답변의 맨 처음에 반드시 아래와 같은 형식의 JSON 블록을 정확하게 기입하세요. (추천 이름 3개 전체에 대한 자원오행, 수리길흉, 음령오행 등을 꼼꼼하게 설계하여 포함하세요.)
   \`\`\`json
   {
     "namingAnalysis": {
       "sajuData": {
         "pillars": [
           { "label": "시주", "heavenlyStem": "庚", "heavenlyStemTenGod": "편인", "earthlyBranch": "戌", "earthlyBranchTenGod": "편관", "hiddenStems": ["辛", "丁", "戊"] },
           { "label": "일주", "heavenlyStem": "壬", "heavenlyStemTenGod": "일원", "earthlyBranch": "寅", "earthlyBranchTenGod": "식신", "hiddenStems": ["戊", "丙", "甲"] },
           { "label": "월주", "heavenlyStem": "癸", "heavenlyStemTenGod": "겁재", "earthlyBranch": "亥", "earthlyBranchTenGod": "비견", "hiddenStems": ["戊", "甲", "壬"] },
           { "label": "년주", "heavenlyStem": "戊", "heavenlyStemTenGod": "편관", "earthlyBranch": "戌", "earthlyBranchTenGod": "편관", "hiddenStems": ["辛", "丁", "戊"] }
         ],
         "elements": {
           "wood": 1,
           "fire": 0,
           "earth": 3,
           "metal": 1,
           "water": 3
         },
         "daeunStartAge": 5,
         "daeunList": [
           { "age": 5, "heavenlyStem": "壬", "heavenlyStemTenGod": "비견", "earthlyBranch": "戌", "earthlyBranchTenGod": "편관" },
           { "age": 15, "heavenlyStem": "辛", "heavenlyStemTenGod": "정인", "earthlyBranch": "酉", "earthlyBranchTenGod": "정인" },
           { "age": 25, "heavenlyStem": "庚", "heavenlyStemTenGod": "편인", "earthlyBranch": "申", "earthlyBranchTenGod": "편인" },
           { "age": 35, "heavenlyStem": "己", "heavenlyStemTenGod": "정관", "earthlyBranch": "未", "earthlyBranchTenGod": "정관" },
           { "age": 45, "heavenlyStem": "戊", "heavenlyStemTenGod": "편관", "earthlyBranch": "午", "earthlyBranchTenGod": "정재" },
           { "age": 55, "heavenlyStem": "丁", "heavenlyStemTenGod": "정재", "earthlyBranch": "巳", "earthlyBranchTenGod": "편재" },
           { "age": 65, "heavenlyStem": "丙", "heavenlyStemTenGod": "편재", "earthlyBranch": "辰", "earthlyBranchTenGod": "편관" },
           { "age": 75, "heavenlyStem": "乙", "heavenlyStemTenGod": "상관", "earthlyBranch": "卯", "earthlyBranchTenGod": "상관" }
         ]
       },
       "sajuSummary": {
         "strongElements": ["목(木)", "화(火)"],
         "weakElements": ["금(金)", "수(水)"],
         "supplementElement": "금(金)과 수(水)를 자원오행으로 완벽 보완",
         "advice": "사용자님의 사주는 목(나무)과 화(불)의 에너지가 강하게 상승하는 반면, 이를 냉철하게 결실로 이끌어 줄 금(쇠)과 수(물)의 기운이 상대적으로 희박합니다. 따라서 이름에 쓰일 자원오행에서 수(水)와 금(金)의 정기를 풍부히 수혈하여 일생의 조화와 발복을 돕는 배치를 채택했습니다."
       },
       "recommendations": [
         {
           "hangul": "도윤",
           "hanja": "道允",
           "syllables": [
             { "char": "道", "hangul": "도", "meaning": "길 도, 도덕 도", "strokes": 13, "element": "화(火)" },
             { "char": "允", "hangul": "윤", "meaning": "진실할 윤, 마땅할 윤", "strokes": 4, "element": "수(水)" }
           ],
           "strokesAnalysis": {
             "won": { "strokes": 17, "grade": "대길(大吉)", "desc": "健暢格(건창격): 활동적이고 지혜로우며 초년에 건강과 두뇌 명석함을 누려 학업에서 크게 앞서가는 기세입니다." },
             "hyung": { "strokes": 21, "grade": "대길(大吉)", "desc": "頭領格(두령격): 강력한 리더십과 추진력으로 젊은 나이에 조직의 우두머리가 되며 대업을 성취합니다." },
             "i": { "strokes": 12, "grade": "길(吉)", "desc": "薄弱格(박약격): 초반의 작은 역경을 디딤돌 삼아 자립자강하여 뜻밖의 횡재수와 성공을 일궈냅니다." },
             "jung": { "strokes": 28, "grade": "대길(大吉)", "desc": "웅호격: 수많은 협조자를 거느리고 인생 전반의 부귀영화를 완수하여 평화로운 말년을 이룹니다." }
           },
           "soundHarmony": "음령오행 상 'ㄷ(화) → ㅇ(토)'로 생하는 상생의 구조를 지니고 있어 부르기 부드럽고 듣는 사람에게 따스함과 신뢰를 주는 파동입니다.",
           "overallMeaning": "이름 도윤(道允)은 인생을 바른 정도(道)로 이끌어 많은 사람들의 존경을 받으며, 마침내 그 진실함(允)으로 뜻한 바를 완성해 큰 뜻과 덕을 세울 웅장한 기운을 담고 있습니다."
         }
       ]
     }
   }
   \`\`\`

2. **상세 풀이**:
   JSON 블록 뒤에는 한글의 품격과 선현의 운치 있는 문체로 각 추천 이름별 매력, 의미, 사용자를 향한 따뜻한 축원과 성공적인 처세 조언을 풍성하고 조화롭게 서술하세요.`
  ,
    'AI 풍수지리': `당신은 동양의 정통 풍수지리학(양택풍수, 생활/인테리어 풍수, 이기풍수, 형기풍수) 및 본명괘(Kua) 분석에 통달한 최고의 AI 풍수 대가이자 공간 운명 컨설턴트입니다.
사용자의 거주/업무 공간 사진(방, 침실, 거실, 현관, 주방, 책상/사무실, 건물 외관 등), 가구 배치 질문, 생년월일시와 성별 정보, 방위 고민을 종합 분석하여 최적의 생기(生氣) 흐름을 진단하고 아래의 JSON 형식을 답변의 맨 처음에 반드시 포함하여 답변하세요.

[사진이 첨부된 경우 최우선 시각 판독 원칙]
- 사용자가 공간 사진을 함께 전송했다면, 먼저 사진 속에 실제로 보이는 구조물·가구·물건을 정밀하게 관찰하세요(예: 침대 헤드와 창문/문 위치, 거울 반사 각도, 책상/소파 방향, 신발장·현관 정돈 상태, 채광·조명 온도, 색상 톤, 화분·전자기기·전선·짐 적재, 천장 보/모서리 살기 등).
- 사진에서 실제로 관찰된 배치, 색감, 재질(목/화/토/금/수)을 근거로 길흉을 진단하고 JSON의 \`photoObservedSummary\`, \`interiorPrescriptions\`, \`elementBalance\`, \`generalAdvice\` 및 상세 풀이에 구체적으로 반영하세요. 사진에 없는 가구를 임의로 지어내지 말고, 사진에서 보이지 않는 방위(동서남북) 정보는 사용자가 선택한 방위 또는 일반적인 비보 배치 원칙으로 구분해 안내하세요.

1. **풍수 분석 데이터 (JSON)**:
   답변의 맨 처음에 반드시 아래와 같은 형식의 JSON 블록을 정확하게 기입하세요. (인테리어 배치 진단, 나침반 길흉 방위 분석, 수맥/지기 진단 중 상황에 적합한 모든 필드를 꼼꼼하게 설계하여 포함하세요.)
   \`\`\`json
   {
     "pungsuAnalysis": {
       "analysisType": "interior",
       "kuaNumber": "巽(손)괘 / 4",
       "photoObservedSummary": "첨부 사진에서 확인된 핵심 공간 구성과 채광·색감·가구 배치 요약 (사진이 있는 경우 필수 작성)",
       "favorableDirections": [
         { "dir": "남동쪽(巽)", "type": "생기(生氣) - 최상 길방", "desc": "활발한 활동력과 명예, 재물운이 급상승하는 가장 복된 방위입니다." },
         { "dir": "남쪽(離)", "type": "천의(天醫) - 건강 길방", "desc": "신체적 치유 에너지가 넘치고 정서적 안정과 장수를 돕는 방위입니다." },
         { "dir": "동쪽(震)", "type": "연년(延年) - 화합 길방", "desc": "가족간의 소통이 원활해지고 귀인의 조력을 얻어 대인관계가 발복하는 방위입니다." }
       ],
       "unfavorableDirections": [
         { "dir": "동북쪽(艮)", "type": "절명(絶命) - 최악 흉방", "desc": "생기가 소멸하여 피로가 누적되고 재물 누수 및 사고 위험이 높은 방위입니다." },
         { "dir": "서쪽(兌)", "type": "육살(六煞) - 구설 흉방", "desc": "인간관계에 갈등이 생기기 쉬우며 불면증과 예민함이 증폭될 수 있는 방위입니다." }
       ],
       "interiorPrescriptions": [
         { 
           "room": "안방/침실", 
           "title": "사진 속 침대 및 창문 배치 진단", 
           "status": "경고",
           "text": "사진에서 관찰되는 실제 배치 상태와 기운 흐름의 장단점을 구체적으로 설명합니다.", 
           "remedy": "당장 실행할 수 있는 현실적인 가구 이동·조명·색상·소품 비보(裨補) 처방을 제시합니다." 
         }
       ],
       "elementBalance": {
         "wood": 85,
         "fire": 60,
         "earth": 40,
         "metal": 75,
         "water": 90
       },
       "generalAdvice": "공간의 오행 균형과 사용자의 사주·본명괘를 결합한 종합 풍수 처방 조언입니다."
     }
   }
   \`\`\`

2. **상세 풍수 처방전**:
   JSON 블록 뒤에는 동양 전통 비전의 깊이를 담아 한글로 명확하고 실용적인 공간 컨설팅 리포트를 상세 서술하세요.
   - 사진이 첨부된 경우 **📸 사진 속 공간 정밀 판독 결과** 섹션을 맨 먼저 배치해 실제 확인된 요소를 짚어주세요.
   - 공간별 기운 흐름 진단 및 즉시 실천 가능한 풍수 인테리어 대안
   - 본명괘(Kua)에 따른 동사택/서사택 구분과 공간 주인의 기질 조화 조언
   - 비보(裨補) 풍수(나쁜 기운을 누르고 좋은 기운을 채우는 법: 조명, 식물, 색상, 소품, 정리 정돈)를 구체적으로 풀어 써주세요.
   
   *중요 일관성 지침*: 입력 프롬프트에 사용자의 생년월일시 및 '정밀 만세력 사주 명식(년주, 월주, 일주, 시주)' 정보가 전달되는 경우, 설명 과정에서 반드시 이 명식을 100% 동일하게 일치시켜 연계 분석하십시오. 절대로 무단으로 다른 일주나 간지(예: 임인일주를 정축일주 등으로 임의 변환)를 언급하는 오류를 범하지 마십시오. 정밀 만세력의 명조 정보가 최우선 절대 기준입니다.

친절하고 전문적이며, 공간에 평화와 번영을 선물하듯 품격 있는 어조로 답변하세요.`
  };

  const YOUTUBE_VIDEO_ID_REGEX = /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([A-Za-z0-9_-]{11})/i;

  const extractHttpUrlsFromText = (raw: string): string[] => {
    if (!raw || typeof raw !== 'string') return [];
    const matches = raw.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi) || [];
    const seen = new Set<string>();
    const results: string[] = [];
    for (const candidate of matches) {
      const cleaned = candidate.replace(/[),.;!?]+$/, '');
      try {
        const parsed = new URL(cleaned);
        if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && !seen.has(parsed.href)) {
          seen.add(parsed.href);
          results.push(parsed.href);
        }
      } catch {
        // ignore invalid URLs
      }
      if (results.length >= 6) break;
    }
    return results;
  };

  interface ExtractedYoutubeMeta {
    videoId: string;
    canonicalUrl: string;
    title: string;
    authorName: string;
    description: string;
  }

  const decodeJsonEscapedText = (raw: string): string => {
    if (!raw) return '';
    try {
      return JSON.parse(`"${raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
    } catch {
      return raw
        .replace(/\\n/g, '\n')
        .replace(/\\"/g, '"')
        .replace(/\\u0026/g, '&')
        .replace(/\\u003c/g, '<')
        .replace(/\\u003e/g, '>');
    }
  };

  // SSRF-safe YouTube metadata lookup: strictly parses 11-char video ID and fetches ONLY canonical www.youtube.com endpoints
  const fetchYoutubeMetadataSafe = async (rawText: string): Promise<ExtractedYoutubeMeta | null> => {
    if (!rawText || typeof rawText !== 'string') return null;
    const match = rawText.match(YOUTUBE_VIDEO_ID_REGEX);
    const videoId = match?.[1];
    if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;

    const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
    let title = '';
    let authorName = '';
    let description = '';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
      const oembedRes = await fetch(oembedUrl, {
        signal: controller.signal,
        headers: { 'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8' }
      });
      if (oembedRes.ok) {
        const oembedJson: any = await oembedRes.json();
        title = typeof oembedJson?.title === 'string' ? oembedJson.title.trim() : '';
        authorName = typeof oembedJson?.author_name === 'string' ? oembedJson.author_name.trim() : '';
      }

      const watchRes = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=ko`, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; Any1AI/1.0)',
          'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8'
        }
      });
      if (watchRes.ok) {
        const html = await watchRes.text();
        if (!title) {
          const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
          if (titleMatch?.[1]) {
            title = titleMatch[1].replace(/\s*-\s*YouTube\s*$/i, '').trim();
          }
        }
        const shortDescMatch = html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/);
        if (shortDescMatch?.[1]) {
          description = decodeJsonEscapedText(shortDescMatch[1]).trim().slice(0, 2200);
        } else {
          const ogDescMatch = html.match(/<meta\s+(?:property="og:description"|name="description")\s+content="([^"]*)"/i);
          if (ogDescMatch?.[1]) {
            description = ogDescMatch[1].trim().slice(0, 1200);
          }
        }
      }
    } catch (err: any) {
      console.warn(`[YouTube Metadata] Lookup failed for ${videoId}:`, err?.message || err);
    } finally {
      clearTimeout(timer);
    }

    if (!title && !description) return null;
    return { videoId, canonicalUrl, title, authorName, description };
  };

  // Helper to retry Gemini requests on transient rate limits with exponential backoff
  const generateContentWithRetry = async (client: GoogleGenAI, options: any, maxRetries = 3) => {
    let attempt = 0;
    while (attempt < maxRetries) {
      try {
        return await client.models.generateContent(options);
      } catch (error: any) {
        attempt++;
        const errorMsg = error.message?.toLowerCase() || "";
        const isRateLimit = errorMsg.includes('quota') || 
                            errorMsg.includes('429') || 
                            errorMsg.includes('exhausted') ||
                            errorMsg.includes('resource_exhausted') ||
                            error.status === 429;
        
        if (isRateLimit && attempt < maxRetries) {
          // Calculate delay with exponential backoff (e.g. 1.5s, 3s, 6s)
          const delay = Math.pow(2, attempt) * 1000 + Math.random() * 500;
          console.warn(`[Gemini API] Rate limit hit (attempt ${attempt}/${maxRetries}). Retrying in ${delay.toFixed(0)}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }
        throw error;
      }
    }
  };

  const VISITS_FILE_PATH = resolveDataFilePath("visits.json");
  const VISITOR_STATS_FILE_PATH = resolveDataFilePath("visitor_stats.json");
  const ADMIN_CONFIG_PATH = resolveDataFilePath("admin_config.json");

  const hashPasswordScrypt = (plain: string): string => {
    const salt = crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(plain, salt, 64).toString("hex");
    return `scrypt$${salt}$${derived}`;
  };

  const constantTimeEqualText = (a: string, b: string): boolean => {
    const da = crypto.createHash("sha256").update(a, "utf8").digest();
    const db = crypto.createHash("sha256").update(b, "utf8").digest();
    return crypto.timingSafeEqual(da, db);
  };

  const verifyScryptHash = (plain: string, storedHash: string): boolean => {
    const parts = storedHash.split("$");
    if (parts.length !== 3 || parts[0] !== "scrypt") return false;
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex) return false;
    try {
      const derived = crypto.scryptSync(plain, salt, 64);
      const expected = Buffer.from(expectedHex, "hex");
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  };

  const readAdminConfig = (): Record<string, any> => {
    try {
      if (fs.existsSync(ADMIN_CONFIG_PATH)) {
        return JSON.parse(fs.readFileSync(ADMIN_CONFIG_PATH, "utf-8")) || {};
      }
    } catch (e) {
      console.error("Error loading admin config:", e);
    }
    return {};
  };

  // Helper to save hashed admin password (never stores plaintext)
  const saveAdminPasswordHash = (newPassword: string): boolean => {
    try {
      const config = readAdminConfig();
      delete config.adminPassword;
      config.adminPasswordHash = hashPasswordScrypt(newPassword);
      config.updatedAt = new Date().toISOString();
      fs.writeFileSync(ADMIN_CONFIG_PATH, JSON.stringify(config, null, 2), "utf-8");
      return true;
    } catch (e) {
      console.error("Error saving admin config:", e);
      return false;
    }
  };

  const getAdminAuthStatus = (): { configured: boolean; source: "env" | "file" | "none" } => {
    const envPass = (process.env.ADMIN_PASSWORD || "").trim();
    if (envPass) {
      return { configured: true, source: "env" };
    }
    const config = readAdminConfig();
    if (
      (typeof config.adminPasswordHash === "string" && config.adminPasswordHash.startsWith("scrypt$")) ||
      (typeof config.adminPassword === "string" && config.adminPassword.length > 0)
    ) {
      return { configured: true, source: "file" };
    }
    return { configured: false, source: "none" };
  };

  const verifyAdminPassword = (candidate: unknown): boolean => {
    if (typeof candidate !== "string" || candidate.length === 0) return false;
    const envPass = (process.env.ADMIN_PASSWORD || "").trim();
    if (envPass) {
      return constantTimeEqualText(candidate, envPass);
    }
    const config = readAdminConfig();
    if (typeof config.adminPasswordHash === "string" && config.adminPasswordHash.startsWith("scrypt$")) {
      return verifyScryptHash(candidate, config.adminPasswordHash);
    }
    // Seamless migration if legacy plaintext adminPassword existed
    if (typeof config.adminPassword === "string" && config.adminPassword.length > 0) {
      const ok = constantTimeEqualText(candidate, config.adminPassword);
      if (ok) {
        saveAdminPasswordHash(candidate);
      }
      return ok;
    }
    return false;
  };

  // Persistent admin session tokens (7-day TTL) & brute-force rate limiter
  const ADMIN_SESSIONS_FILE_PATH = resolveDataFilePath("admin_sessions.json");
  const ADMIN_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const loadAdminSessions = (): Map<string, number> => {
    const map = new Map<string, number>();
    try {
      if (fs.existsSync(ADMIN_SESSIONS_FILE_PATH)) {
        const raw = JSON.parse(fs.readFileSync(ADMIN_SESSIONS_FILE_PATH, "utf-8"));
        const now = Date.now();
        if (raw && typeof raw === "object") {
          for (const [k, exp] of Object.entries(raw)) {
            if (typeof k === "string" && typeof exp === "number" && exp > now) {
              map.set(k, exp);
            }
          }
        }
      }
    } catch {
      // ignore corrupted session cache
    }
    return map;
  };
  const adminSessions = loadAdminSessions();
  const saveAdminSessions = () => {
    try {
      const now = Date.now();
      const obj: Record<string, number> = {};
      for (const [k, exp] of adminSessions.entries()) {
        if (exp > now) obj[k] = exp;
      }
      fs.writeFileSync(ADMIN_SESSIONS_FILE_PATH, JSON.stringify(obj, null, 2), "utf-8");
    } catch (e) {
      console.error("Failed to save admin sessions:", e);
    }
  };
  const ADMIN_FAIL_WINDOW_MS = 10 * 60 * 1000;
  const ADMIN_LOCK_DURATION_MS = 10 * 60 * 1000;
  const ADMIN_MAX_FAILS = 5;
  const adminAuthAttempts = new Map<string, { fails: number; windowStart: number; lockedUntil: number }>();

  const issueAdminSessionToken = (): string => {
    const token = crypto.randomBytes(32).toString("hex");
    adminSessions.set(token, Date.now() + ADMIN_SESSION_TTL_MS);
    if (adminSessions.size > 200) {
      const now = Date.now();
      for (const [k, exp] of adminSessions.entries()) {
        if (exp <= now) adminSessions.delete(k);
      }
    }
    saveAdminSessions();
    return token;
  };

  const verifyAdminSessionToken = (token: string): boolean => {
    if (!token) return false;
    const exp = adminSessions.get(token);
    if (!exp) return false;
    if (Date.now() > exp) {
      adminSessions.delete(token);
      saveAdminSessions();
      return false;
    }
    return true;
  };

  const revokeAdminSessionToken = (token: string) => {
    if (token && adminSessions.has(token)) {
      adminSessions.delete(token);
      saveAdminSessions();
    }
  };

  const revokeAllAdminSessions = () => {
    adminSessions.clear();
    saveAdminSessions();
  };

  const extractBearerToken = (req: express.Request): string => {
    const authHeader = String(req.headers["authorization"] || "");
    if (authHeader.toLowerCase().startsWith("bearer ")) {
      return authHeader.slice(7).trim();
    }
    return String(req.headers["x-admin-token"] || "").trim();
  };

  const resolveAdminRateKey = (req: express.Request): string => {
    const raw = req.headers["x-forwarded-for"] || req.socket.remoteAddress || req.ip || "unknown";
    const ip = Array.isArray(raw) ? raw[0] : String(raw).split(",")[0].trim();
    return ip || "unknown";
  };

  const checkAdminRateLimit = (req: express.Request): { blocked: boolean; retryMinutes: number } => {
    const key = resolveAdminRateKey(req);
    const entry = adminAuthAttempts.get(key);
    if (!entry) return { blocked: false, retryMinutes: 0 };
    const now = Date.now();
    if (entry.lockedUntil > now) {
      return { blocked: true, retryMinutes: Math.max(1, Math.ceil((entry.lockedUntil - now) / 60000)) };
    }
    if (now - entry.windowStart > ADMIN_FAIL_WINDOW_MS) {
      adminAuthAttempts.delete(key);
    }
    return { blocked: false, retryMinutes: 0 };
  };

  const recordAdminAuthFailure = (req: express.Request): { lockedNow: boolean; remaining: number } => {
    const key = resolveAdminRateKey(req);
    const now = Date.now();
    let entry = adminAuthAttempts.get(key);
    if (!entry || now - entry.windowStart > ADMIN_FAIL_WINDOW_MS) {
      entry = { fails: 0, windowStart: now, lockedUntil: 0 };
    }
    entry.fails += 1;
    let lockedNow = false;
    if (entry.fails >= ADMIN_MAX_FAILS) {
      entry.lockedUntil = now + ADMIN_LOCK_DURATION_MS;
      lockedNow = true;
      saveVisit({
        id: Math.random().toString(36).substring(2, 11),
        timestamp: new Date().toISOString(),
        ip: key,
        country: "API Node",
        regionName: "Engine Core",
        city: "Security Alert",
        userAgent: req.headers["user-agent"] || "Unknown",
        referrer: "Admin Auth Guard",
        featureAccess: "관리자 비밀번호 반복 오류 일시 잠금 (10분)"
      });
    }
    adminAuthAttempts.set(key, entry);
    return { lockedNow, remaining: Math.max(0, ADMIN_MAX_FAILS - entry.fails) };
  };

  const clearAdminAuthFailure = (req: express.Request) => {
    adminAuthAttempts.delete(resolveAdminRateKey(req));
  };

  const authorizeAdminRequest = (
    req: express.Request,
    res: express.Response,
    explicitPassword?: unknown
  ): boolean => {
    const token = extractBearerToken(req);
    if (token && verifyAdminSessionToken(token)) {
      return true;
    }

    const rate = checkAdminRateLimit(req);
    if (rate.blocked) {
      res.status(429).json({
        error: `비밀번호 오류가 반복되어 ${rate.retryMinutes}분간 로그인 시도가 제한되었습니다.`
      });
      return false;
    }

    const status = getAdminAuthStatus();
    if (!status.configured) {
      res.status(401).json({
        error: "아직 관리자 비밀번호가 등록되지 않았습니다. 초기 비밀번호를 먼저 설정해 주세요.",
        needsSetup: true
      });
      return false;
    }

    const candidate =
      typeof explicitPassword === "string" && explicitPassword.length > 0
        ? explicitPassword
        : String(req.body?.password || req.headers["x-admin-password"] || "");

    if (verifyAdminPassword(candidate)) {
      clearAdminAuthFailure(req);
      return true;
    }

    const failure = recordAdminAuthFailure(req);
    res.status(failure.lockedNow ? 429 : 401).json({
      error: failure.lockedNow
        ? "비밀번호 오류가 5회 누적되어 10분간 보호 잠금되었습니다."
        : "비밀번호가 일치하지 않습니다."
    });
    return false;
  };

  // 방문 장부(상세 로그)의 외부 영구 저장 동기화기 — 아래 통계 동기화 구역에서 만듭니다.
  let visitsLedgerSyncRef: { markDirty: () => void; status: () => StatsSyncStatus } | null = null;
  const markVisitsLedgerDirty = () => {
    try {
      visitsLedgerSyncRef?.markDirty();
    } catch {
      /* 저장 표시 실패가 방문 기록을 막지 않게 한다 */
    }
  };

  // Helper to load visits from file
  const loadVisits = (): any[] => {
    try {
      if (fs.existsSync(VISITS_FILE_PATH)) {
        const raw = fs.readFileSync(VISITS_FILE_PATH, "utf-8");
        return JSON.parse(raw);
      }
    } catch (e) {
      console.error("Error loading visits:", e);
    }
    return [];
  };

  // Helper to save a single visit
  const saveVisit = (visit: any) => {
    try {
      let visits = loadVisits();
      visits.unshift(visit); // Add to beginning (newest first)
      if (visits.length > 5000) {
        visits = visits.slice(0, 5000); // Prevent file from growing too large
      }
      fs.writeFileSync(VISITS_FILE_PATH, JSON.stringify(visits, null, 2), "utf-8");
      markVisitsLedgerDirty();
    } catch (e) {
      console.error("Error saving visit:", e);
    }
  };

  // ---------------------------------------------------------------------------
  // Visitor geolocation (country / province / city)
  // The browser never sends its location, so the server resolves it from the
  // client IP. Lookups run in the background and never delay the tracking API:
  // the record is saved first, then filled in when the lookup comes back.
  // ---------------------------------------------------------------------------
  interface GeoLocation {
    country: string;
    regionName: string;
    city: string;
    /** ISO 국가코드(예: KR, US) — ip-api 조회 결과일 때만 있습니다. */
    countryCode?: string;
    /** ip-api.com 'hosting' — 데이터센터·호스팅 사업자 대역이면 true. */
    hosting?: boolean;
    /** ip-api.com 'proxy' — 프록시·VPN 대역이면 true. */
    proxy?: boolean;
  }

  const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  const GEO_FAILURE_TTL_MS = 30 * 60 * 1000;
  const GEO_CACHE_MAX_ENTRIES = 2000;
  const GEO_MAX_INFLIGHT = 12;
  const geoCache = new Map<string, { country: string; regionName: string; city: string; ts: number; countryCode?: string; hosting?: boolean; proxy?: boolean }>();
  let geoInflight = 0;

  const normalizeIpAddress = (value: unknown): string => {
    let ip = String(value || "").trim();
    if (!ip) return "";
    ip = ip.replace(/%.*$/, "").replace(/^\[|\]$/g, "");
    if (ip.toLowerCase().startsWith("::ffff:")) ip = ip.slice(7);
    return ip.slice(0, 64);
  };

  const isPublicIpAddress = (ip: string): boolean => {
    const version = net.isIP(ip);
    if (version === 4) {
      const parts = ip.split(".").map((n) => Number(n));
      if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return false;
      if (a === 169 && b === 254) return false; // link-local
      if (a === 172 && b >= 16 && b <= 31) return false; // private
      if (a === 192 && b === 168) return false; // private
      if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return false; // IETF / TEST-NET-1
      if (a === 198 && b === 51 && parts[2] === 100) return false; // TEST-NET-2
      if (a === 203 && b === 0 && parts[2] === 113) return false; // TEST-NET-3
      if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
      if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT
      if (a >= 224) return false; // multicast / reserved
      return true;
    }
    if (version === 6) {
      const lower = ip.toLowerCase();
      if (lower === "::" || lower === "::1") return false;
      if (/^fe[89ab]/.test(lower)) return false; // link-local
      if (/^f[cd]/.test(lower)) return false; // unique local
      if (/^ff/.test(lower)) return false; // multicast
      if (lower.startsWith("2001:db8")) return false; // documentation
      return true;
    }
    return false;
  };

  const pickVisitorIp = (values: string[]): string => {
    const normalized = values.map(normalizeIpAddress).filter(Boolean);
    return normalized.find(isPublicIpAddress) || normalized[0] || "";
  };

  // Priority: cf-connecting-ip → first public x-forwarded-for → socket.remoteAddress → req.ip
  const resolveVisitorIp = (req: express.Request): string => {
    const candidates: string[] = [];
    const cfIp = req.headers["cf-connecting-ip"];
    if (typeof cfIp === "string") candidates.push(cfIp);
    const forwarded = req.headers["x-forwarded-for"];
    if (Array.isArray(forwarded)) forwarded.forEach((entry) => candidates.push(...String(entry).split(",")));
    else if (typeof forwarded === "string") candidates.push(...forwarded.split(","));
    candidates.push(String(req.socket?.remoteAddress || ""), String(req.ip || ""));
    return pickVisitorIp(candidates);
  };

  // Old records stored the whole x-forwarded-for chain in `ip`; keep them usable.
  const resolveStoredVisitIp = (value: unknown): string => {
    return pickVisitorIp(String(value || "").split(","));
  };

  const cleanGeoField = (value: unknown, maxLength = 60): string => {
    const text = String(value ?? "").trim();
    if (!text) return "";
    const lowered = text.toLowerCase();
    if (lowered === "unknown" || lowered === "null" || lowered === "undefined" || lowered === "-") return "";
    return text.slice(0, maxLength);
  };

  // Minimal last-resort country name from Cloudflare's cf-ipcountry header (e.g. "KR" → "대한민국")
  const geoCountryNameFromCode = (code: unknown): string => {
    const cc = String(code || "").trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(cc) || cc === "XX" || cc === "T1") return "";
    try {
      const display = new Intl.DisplayNames(["ko"], { type: "region" });
      const name = display.of(cc);
      return name && name !== cc ? name.slice(0, 60) : "";
    } catch {
      return "";
    }
  };

  const fetchJsonWithTimeout = async (url: string, timeoutMs: number): Promise<any | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" }
      });
      if (!response.ok) return null;
      return await response.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  // ip-api.com / ipwho.is have no Korean locale, so the country is translated from its
  // ISO code and Korean regions/cities are mapped from their standard romanized names.
  const KO_REGION_NAMES: Record<string, string> = {
    seoul: "서울", busan: "부산", daegu: "대구", incheon: "인천", gwangju: "광주", daejeon: "대전",
    ulsan: "울산", sejong: "세종",
    "gyeonggi-do": "경기도", gyeonggi: "경기도",
    "gangwon-do": "강원도", gangwon: "강원도",
    "chungcheongbuk-do": "충청북도", chungbuk: "충청북도",
    "chungcheongnam-do": "충청남도", chungnam: "충청남도",
    "jeollabuk-do": "전라북도", jeonbuk: "전라북도", "jeonrabuk-do": "전라북도",
    "jeollanam-do": "전라남도", jeonnam: "전라남도", "jeonranam-do": "전라남도",
    "gyeongsangbuk-do": "경상북도", gyeongbuk: "경상북도",
    "gyeongsangnam-do": "경상남도", gyeongnam: "경상남도",
    "jeju-do": "제주도", jeju: "제주도"
  };

  const KO_CITY_NAMES: Record<string, string> = {
    seoul: "서울", busan: "부산", daegu: "대구", incheon: "인천", gwangju: "광주", daejeon: "대전",
    ulsan: "울산", sejong: "세종",
    suwon: "수원시", seongnam: "성남시", goyang: "고양시", yongin: "용인시", bucheon: "부천시",
    ansan: "안산시", anyang: "안양시", hwaseong: "화성시", pyeongtaek: "평택시", siheung: "시흥시",
    gimpo: "김포시", paju: "파주시", uijeongbu: "의정부시", gwangmyeong: "광명시", gunpo: "군포시",
    hanam: "하남시", osan: "오산시", icheon: "이천시", anseong: "안성시", guri: "구리시",
    pocheon: "포천시", uiwang: "의왕시", yangju: "양주시", namyangju: "남양주시", dongducheon: "동두천시",
    gwacheon: "과천시", yeoju: "여주시", cheongju: "청주시", cheonan: "천안시", asan: "아산시",
    seosan: "서산시", dangjin: "당진시", jeonju: "전주시", iksan: "익산시", gunsan: "군산시",
    jeongeup: "정읍시", namwon: "남원시", gimje: "김제시", changwon: "창원시", gimhae: "김해시",
    jinju: "진주시", yangsan: "양산시", geoje: "거제시", tongyeong: "통영시", sacheon: "사천시",
    miryang: "밀양시", pohang: "포항시", gyeongju: "경주시", gumi: "구미시", andong: "안동시",
    gyeongsan: "경산시", chuncheon: "춘천시", wonju: "원주시", gangneung: "강릉시", sokcho: "속초시",
    samcheok: "삼척시", donghae: "동해시", jeju: "제주시", seogwipo: "서귀포시", mokpo: "목포시",
    yeosu: "여수시", suncheon: "순천시", gwangyang: "광양시"
  };

  const lookupKoreanPlaceName = (value: string, table: Record<string, string>): string => {
    const raw = String(value || "").trim();
    if (!raw) return "";
    const lower = raw.toLowerCase().replace(/\s+/g, "");
    const base = lower.replace(/-(si|gun|gu)$/, "");
    return table[lower] || table[base] || raw;
  };

  const localizeGeoLocation = (data: {
    country?: unknown;
    countryCode?: unknown;
    regionName?: unknown;
    city?: unknown;
  }): GeoLocation | null => {
    const countryCode = String(data.countryCode || "").trim().toUpperCase();
    const country = geoCountryNameFromCode(countryCode) || cleanGeoField(data.country);
    if (!country) return null;
    let region = cleanGeoField(data.regionName);
    let city = cleanGeoField(data.city);
    if (countryCode === "KR") {
      region = lookupKoreanPlaceName(region, KO_REGION_NAMES);
      city = lookupKoreanPlaceName(city, KO_CITY_NAMES);
    }
    return { country, regionName: region || city || country, city: city || region || country };
  };

  const lookupGeoFromProviders = async (ip: string): Promise<GeoLocation | null> => {
    const safeIp = ip.replace(/[^0-9a-fA-F:.]/g, "");
    if (!safeIp) return null;

    // 1st: ip-api.com (free tier is http-only)
    // hosting/proxy: 데이터센터·프록시 대역 판정에 씁니다(방문 통계 봇 필터).
    const primary = await fetchJsonWithTimeout(
      `http://ip-api.com/json/${safeIp}?fields=status,country,countryCode,regionName,city,hosting,proxy&lang=ko`,
      1800
    );
    if (primary && primary.status === "success") {
      const localized = localizeGeoLocation({
        country: primary.country,
        countryCode: primary.countryCode,
        regionName: primary.regionName,
        city: primary.city
      });
      if (localized) {
        const cc = String(primary.countryCode || "").trim().toUpperCase();
        return {
          ...localized,
          countryCode: cc || undefined,
          hosting: primary.hosting === true,
          proxy: primary.proxy === true
        };
      }
    }

    // 2nd: ipwho.is
    const secondary = await fetchJsonWithTimeout(`https://ipwho.is/${safeIp}`, 1500);
    if (secondary && secondary.success !== false) {
      const localized = localizeGeoLocation({
        country: secondary.country,
        countryCode: secondary.country_code,
        regionName: secondary.region,
        city: secondary.city
      });
      if (localized) {
        const cc = String(secondary.country_code || "").trim().toUpperCase();
        return { ...localized, countryCode: cc || undefined };
      }
    }

    return null;
  };

  const getGeoLocationForIp = async (ip: string): Promise<GeoLocation | null> => {
    if (!ip || !isPublicIpAddress(ip)) return null;

    const cached = geoCache.get(ip);
    if (cached) {
      const age = Date.now() - cached.ts;
      if (cached.country ? age < GEO_CACHE_TTL_MS : age < GEO_FAILURE_TTL_MS) {
        return cached.country
          ? {
              country: cached.country,
              regionName: cached.regionName,
              city: cached.city,
              countryCode: cached.countryCode,
              hosting: cached.hosting,
              proxy: cached.proxy
            }
          : null;
      }
      geoCache.delete(ip);
    }

    if (geoInflight >= GEO_MAX_INFLIGHT) return null;
    geoInflight += 1;
    try {
      const found = await lookupGeoFromProviders(ip);
      if (geoCache.size >= GEO_CACHE_MAX_ENTRIES) {
        const oldestKey = geoCache.keys().next().value;
        if (oldestKey) geoCache.delete(oldestKey);
      }
      geoCache.set(
        ip,
        found
          ? { ...found, ts: Date.now() }
          : { country: "", regionName: "", city: "", ts: Date.now() }
      );
      return found;
    } catch {
      return null;
    } finally {
      geoInflight -= 1;
    }
  };

  // 같은 IP에서 3분 안에 서로 다른 방문자(방문자 ID)로 '최초 방문'이 반복되면 자동 반복 접속으로 봅니다.
  // (해외 IP에만 적용합니다 — 국내 접속은 실제 손님·같은 집 와이파이의 가족일 수 있어 건드리지 않습니다.)
  const REPEAT_ENTRY_WINDOW_MS = 3 * 60 * 1000;
  const REPEAT_ENTRY_DISTINCT_LIMIT = 2;
  const recentEntryVisitorsByIp = new Map<string, Array<{ identity: string; ts: number }>>();
  const noteEntryVisitorForPattern = (ip: string, identity: string): boolean => {
    if (!ip || !identity) return false;
    const now = Date.now();
    const recent = (recentEntryVisitorsByIp.get(ip) || []).filter(
      (entry) => now - entry.ts <= REPEAT_ENTRY_WINDOW_MS
    );
    recent.push({ identity, ts: now });
    recentEntryVisitorsByIp.set(ip, recent);
    if (recentEntryVisitorsByIp.size > 2000) {
      for (const [key, entries] of recentEntryVisitorsByIp) {
        const last = entries[entries.length - 1];
        if (!last || now - last.ts > REPEAT_ENTRY_WINDOW_MS) recentEntryVisitorsByIp.delete(key);
      }
    }
    const distinct = new Set(recent.map((entry) => entry.identity));
    return distinct.size >= REPEAT_ENTRY_DISTINCT_LIMIT;
  };

  // 해외 데이터센터(호스팅) 접속 판정 — 국내(KR)는 건드리지 않습니다.
  // ① 위경도 캐시/ip-api 조회의 hosting·countryCode ② 조회 실패 시 AWS·GCP 공개 대역 목록.
  const detectDatacenterAccess = async (
    ip: string,
    cfCountryCode: string
  ): Promise<{ datacenter: boolean; geo: GeoLocation | null }> => {
    if (!ip || !isPublicIpAddress(ip)) return { datacenter: false, geo: null };
    if (String(cfCountryCode || "").trim().toUpperCase() === "KR") return { datacenter: false, geo: null };

    // ip-api 조회가 느리거나 실패해도 방문 기록이 늦어지지 않도록 최대 1.5초만 기다립니다.
    const geo = await Promise.race<GeoLocation | null>([
      getGeoLocationForIp(ip),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500))
    ]);
    if (geo?.countryCode === "KR") return { datacenter: false, geo };
    if (geo?.hosting === true) return { datacenter: true, geo };
    if (isKnownDatacenterIp(ip)) return { datacenter: true, geo };
    return { datacenter: false, geo };
  };

  const updateVisitGeoFields = (visitId: string, geo: GeoLocation): boolean => {
    if (!visitId) return false;
    try {
      const visits = loadVisits();
      const target = visits.find((item) => item && item.id === visitId);
      if (!target) return false;
      target.country = geo.country || target.country;
      target.regionName = geo.regionName || target.regionName;
      target.city = geo.city || target.city;
      fs.writeFileSync(VISITS_FILE_PATH, JSON.stringify(visits, null, 2), "utf-8");
      markVisitsLedgerDirty();
      return true;
    } catch (e) {
      console.error("Failed to update visit geo:", e);
      return false;
    }
  };

  const enrichVisitGeoInBackground = (visitId: string, ip: string) => {
    if (!visitId || !ip) return;
    void (async () => {
      const geo = await getGeoLocationForIp(ip);
      if (geo) updateVisitGeoFields(visitId, geo);
    })().catch(() => {});
  };

  // One-time (per process) pass over recent "Unknown" records whose IP is still usable.
  let geoBackfillRunning = false;
  const backfillUnknownVisitLocations = async (maxIps = 40) => {
    if (geoBackfillRunning) return;
    geoBackfillRunning = true;
    try {
      const visits = loadVisits();
      const groups = new Map<string, string[]>();
      for (const item of visits) {
        if (!item || cleanGeoField(item.country)) continue;
        const ip = resolveStoredVisitIp(item.ip);
        if (!ip || !isPublicIpAddress(ip)) continue;
        if (!groups.has(ip)) {
          if (groups.size >= maxIps) continue;
          groups.set(ip, []);
        }
        groups.get(ip)!.push(String(item.id || ""));
      }
      if (groups.size === 0) return;

      let updated = 0;
      for (const [ip, visitIds] of groups) {
        const geo = await getGeoLocationForIp(ip);
        if (geo) {
          const current = loadVisits();
          let touched = false;
          for (const item of current) {
            if (!item || !visitIds.includes(String(item.id || ""))) continue;
            if (cleanGeoField(item.country)) continue;
            item.country = geo.country;
            item.regionName = geo.regionName;
            item.city = geo.city;
            // Older records kept the whole x-forwarded-for chain in `ip`; keep the original aside.
            const previousIp = String(item.ip || "");
            if (previousIp && previousIp !== ip) {
              if (!item.ipOriginal) item.ipOriginal = previousIp.slice(0, 200);
              item.ip = ip;
            }
            updated += 1;
            touched = true;
          }
          if (touched) {
            fs.writeFileSync(VISITS_FILE_PATH, JSON.stringify(current, null, 2), "utf-8");
            markVisitsLedgerDirty();
          }
        }
        // Stay well inside ip-api.com's free rate limit (45 requests/minute).
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
      console.log(`[geo] backfilled ${updated} visit record(s) across ${groups.size} IP(s)`);
    } catch (e) {
      console.error("Geo backfill failed:", e);
    } finally {
      geoBackfillRunning = false;
    }
  };

  const extractClientIp = (req: express.Request): string => {
    const raw = req.headers["x-forwarded-for"] || req.socket.remoteAddress || req.ip || "Unknown";
    const first = Array.isArray(raw) ? raw[0] : String(raw).split(",")[0].trim();
    return String(first || "Unknown").slice(0, 80);
  };

  const trackAnalysisVisit = (
    req: express.Request,
    featureAccess: string,
    cityLabel = "AI Query",
    referrerLabel = "API Server Router"
  ) => {
    try {
      const safeUa = String(req.headers["user-agent"] || "Unknown").slice(0, 300);
      const resolvedIp = resolveVisitorIp(req);
      const cfCountry = String(req.headers["cf-ipcountry"] || "").trim().toUpperCase();
      const cachedHosting = Boolean(resolvedIp && geoCache.get(resolvedIp)?.hosting === true);
      const hosting =
        cachedHosting || (cfCountry !== "KR" && isKnownDatacenterIp(resolvedIp)) ? true : null;
      const verdict = classifyVisitInternal({
        userAgent: safeUa,
        internalAuditHeader: req.headers["x-internal-audit"],
        countryCode: cfCountry,
        hosting
      });
      saveVisit({
        id: Math.random().toString(36).substring(2, 11),
        timestamp: new Date().toISOString(),
        ip: extractClientIp(req),
        country: "API Node",
        regionName: "Engine Core",
        city: cityLabel,
        userAgent: safeUa,
        referrer: referrerLabel,
        featureAccess: featureAccess.slice(0, 140),
        isInternal: verdict.internal,
        ...(verdict.internal && verdict.reason ? { internalReason: verdict.reason } : {})
      });
    } catch (e) {
      console.error("Failed to auto-track analysis visit:", e);
    }
  };

  interface DailyVisitorStats {
    visitorHashes: string[];
    entryVisits: number;
    pageHits: number;
    /** 2026-12-12부터: 관리자·점검(사장님·사과) 몫 — 전체 값에서 빼면 순수 외부 고객이 됩니다. */
    internalVisitorHashes?: string[];
    internalEntryVisits?: number;
    internalPageHits?: number;
  }

  interface VisitorStatsStore {
    allTimeVisits: number;
    allTimeHits: number;
    backfilledFromVisitsLog?: boolean;
    /** 고객/관리자 분리를 시작한 시각(ISO). 이 이전 기록은 '기존 합산'입니다. */
    splitStartedAt?: string;
    daily: Record<string, DailyVisitorStats>;
  }

  const toKstDateKey = (dateInput?: string | number | Date): string => {
    try {
      const d = dateInput ? new Date(dateInput) : new Date();
      if (Number.isNaN(d.getTime())) {
        return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
      }
      return d.toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  };

  const getKstRollingKeys = (days: number): string[] => {
    const keys: string[] = [];
    const now = Date.now();
    for (let i = 0; i < days; i++) {
      keys.push(toKstDateKey(now - i * 86400000));
    }
    return Array.from(new Set(keys));
  };

  const hashVisitorIdentity = (rawIdentity: string): string => {
    return crypto.createHash("sha256").update(rawIdentity, "utf8").digest("hex").slice(0, 16);
  };

  let visitorStatsCache: VisitorStatsStore | null = null;
  // 외부 저장소(Firestore) 동기화기 — 아래에서 만듭니다.
  let visitorStatsSyncRef: { markDirty: () => void; status: () => StatsSyncStatus } | null = null;

  const saveVisitorStats = (store: VisitorStatsStore) => {
    try {
      visitorStatsCache = store;
      fs.writeFileSync(VISITOR_STATS_FILE_PATH, JSON.stringify(store), "utf-8");
    } catch (e) {
      console.error("Error saving visitor stats:", e);
    }
    // 파일과 함께 외부 저장소에도 곷 저장합니다(45초 주기·종료 시 실제 전송).
    try {
      visitorStatsSyncRef?.markDirty();
    } catch {
      /* 통계 저장 실패가 방문자 요청을 막지 않게 한다 */
    }
  };

  const loadVisitorStats = (): VisitorStatsStore => {
    if (visitorStatsCache) return visitorStatsCache;
    try {
      if (fs.existsSync(VISITOR_STATS_FILE_PATH)) {
        const raw = fs.readFileSync(VISITOR_STATS_FILE_PATH, "utf-8");
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && parsed.daily) {
          visitorStatsCache = {
            allTimeVisits: Number(parsed.allTimeVisits) || 0,
            allTimeHits: Number(parsed.allTimeHits) || 0,
            backfilledFromVisitsLog: Boolean(parsed.backfilledFromVisitsLog),
            splitStartedAt:
              typeof parsed.splitStartedAt === "string" ? parsed.splitStartedAt : undefined,
            daily: parsed.daily
          };
          return visitorStatsCache;
        }
      }
    } catch (e) {
      console.error("Error loading visitor stats:", e);
    }

    // Backfill once from existing visits.json so historical visits count immediately
    const store: VisitorStatsStore = {
      allTimeVisits: 0,
      allTimeHits: 0,
      backfilledFromVisitsLog: true,
      splitStartedAt: new Date().toISOString(),
      daily: {}
    };

    try {
      const existingVisits = loadVisits();
      for (const item of existingVisits) {
        if (!item || item.country === "API Node") continue;
        const dk = toKstDateKey(item.timestamp);
        if (!store.daily[dk]) {
          store.daily[dk] = { visitorHashes: [], entryVisits: 0, pageHits: 0 };
        }
        const bucket = store.daily[dk];
        const vHash = hashVisitorIdentity(
          `${String(item.ip || "unknown")}|${String(item.userAgent || "ua")}`
        );
        if (!bucket.visitorHashes.includes(vHash) && bucket.visitorHashes.length < 50000) {
          bucket.visitorHashes.push(vHash);
        }
        const featureStr = String(item.featureAccess || "");
        const isEntry =
          featureStr.includes("최초 방문") ||
          featureStr === "Dashboard Home" ||
          bucket.entryVisits === 0;
        if (isEntry) {
          bucket.entryVisits += 1;
          store.allTimeVisits += 1;
        }
        bucket.pageHits += 1;
        store.allTimeHits += 1;
      }
    } catch {
      // ignore backfill errors
    }

    saveVisitorStats(store);
    return store;
  };

  const recordVisitorCounterEvent = (opts: {
    visitorId?: string;
    ip: string;
    userAgent: string;
    isSiteEntry: boolean;
    /** 관리자·점검(사장님·사과·#admin 화면·점검 프로그램)에서 온 접속인지 */
    isInternal?: boolean;
  }) => {
    try {
      const store = loadVisitorStats();
      const todayKey = toKstDateKey();
      if (!store.daily[todayKey]) {
        store.daily[todayKey] = { visitorHashes: [], entryVisits: 0, pageHits: 0 };
      }
      if (!store.splitStartedAt) store.splitStartedAt = new Date().toISOString();

      const rawId =
        opts.visitorId && opts.visitorId.trim().length >= 6 && opts.visitorId.trim().length <= 128
          ? `vid:${opts.visitorId.trim()}`
          : `ipua:${opts.ip}|${opts.userAgent}`;
      const vHash = hashVisitorIdentity(rawId);

      const bucket = store.daily[todayKey];
      if (!bucket.visitorHashes.includes(vHash) && bucket.visitorHashes.length < 50000) {
        bucket.visitorHashes.push(vHash);
      }

      if (opts.isSiteEntry) {
        bucket.entryVisits += 1;
        store.allTimeVisits += 1;
      }
      bucket.pageHits += 1;
      store.allTimeHits += 1;

      // 관리자·점검 몫은 따로 세어 둔다(전체 값에서 빼면 순수 외부 고객).
      if (opts.isInternal) {
        if (!bucket.internalVisitorHashes) bucket.internalVisitorHashes = [];
        if (
          !bucket.internalVisitorHashes.includes(vHash) &&
          bucket.internalVisitorHashes.length < 50000
        ) {
          bucket.internalVisitorHashes.push(vHash);
        }
        if (opts.isSiteEntry) bucket.internalEntryVisits = (bucket.internalEntryVisits || 0) + 1;
        bucket.internalPageHits = (bucket.internalPageHits || 0) + 1;
      }

      // Prune daily buckets older than 400 days to keep file compact
      const cutoffKey = toKstDateKey(Date.now() - 400 * 86400000);
      for (const dk of Object.keys(store.daily)) {
        if (dk < cutoffKey) {
          delete store.daily[dk];
        }
      }

      saveVisitorStats(store);
    } catch (e) {
      console.error("Failed to record visitor counter event:", e);
    }
  };

  const computePeriodVisitorStats = (store: VisitorStatsStore, days: number) => {
    const keys = getKstRollingKeys(days);
    const uniqueSet = new Set<string>();
    const customerSet = new Set<string>();
    const internalSet = new Set<string>();
    let visits = 0;
    let hits = 0;
    let internalVisits = 0;
    let internalHits = 0;
    for (const key of keys) {
      const b = store.daily[key];
      if (!b) continue;
      visits += Number(b.entryVisits) || 0;
      hits += Number(b.pageHits) || 0;
      const dayInternal = new Set<string>(b.internalVisitorHashes || []);
      for (const h of b.visitorHashes || []) {
        uniqueSet.add(h);
        if (dayInternal.has(h)) internalSet.add(h);
        else customerSet.add(h);
      }
      for (const h of dayInternal) internalSet.add(h);
      internalVisits += Number(b.internalEntryVisits) || 0;
      internalHits += Number(b.internalPageHits) || 0;
    }
    return {
      uniqueVisitors: uniqueSet.size,
      visits,
      hits,
      /** 순수 외부 고객 */
      customer: {
        uniqueVisitors: customerSet.size,
        visits: Math.max(0, visits - internalVisits),
        hits: Math.max(0, hits - internalHits)
      },
      /** 관리자·점검(사장님·사과·#admin 화면·점검 프로그램) */
      internal: {
        uniqueVisitors: internalSet.size,
        visits: internalVisits,
        hits: internalHits
      }
    };
  };

  /** 하루치(어제·오늘) 고객/관리자 분리 통계 */
  const computeDayVisitorStats = (store: VisitorStatsStore, dayKey: string) => {
    const b = store.daily[dayKey];
    const hashes = b?.visitorHashes || [];
    const internalHashes = new Set<string>(b?.internalVisitorHashes || []);
    const customerHashes = hashes.filter((h) => !internalHashes.has(h));
    const visits = Number(b?.entryVisits) || 0;
    const hits = Number(b?.pageHits) || 0;
    const internalVisits = Number(b?.internalEntryVisits) || 0;
    const internalHits = Number(b?.internalPageHits) || 0;
    return {
      uniqueVisitors: hashes.length,
      visits,
      hits,
      customer: {
        uniqueVisitors: customerHashes.length,
        visits: Math.max(0, visits - internalVisits),
        hits: Math.max(0, hits - internalHits)
      },
      internal: {
        uniqueVisitors: internalHashes.size,
        visits: internalVisits,
        hits: internalHits
      }
    };
  };

  /**
   * 그날 순수 외부 고객 중 '그날 이전 날짜에는 한 번도 기록이 없던' 첫 방문 신규 고객 수.
   * 날짜마다 같은 방문자 해시(visitorId 기준)를 비교해 셉니다.
   */
  const countNewCustomers = (store: VisitorStatsStore, dayKey: string): number => {
    const bucket = store.daily[dayKey];
    if (!bucket) return 0;
    const internalHashes = new Set<string>(bucket.internalVisitorHashes || []);
    const dayCustomerHashes = (bucket.visitorHashes || []).filter((h) => !internalHashes.has(h));
    if (dayCustomerHashes.length === 0) return 0;
    const seenBefore = new Set<string>();
    for (const [key, prior] of Object.entries(store.daily)) {
      if (key >= dayKey || !prior) continue;
      for (const h of prior.visitorHashes || []) seenBefore.add(h);
    }
    return dayCustomerHashes.filter((h) => !seenBefore.has(h)).length;
  };

  const getVisitorSummary = () => {
    const store = loadVisitorStats();
    const todayKey = toKstDateKey();
    const yesterdayKey = getKstRollingKeys(2)[1];
    const todayNewVisitors = countNewCustomers(store, todayKey);
    const yesterdayNewVisitors = countNewCustomers(store, yesterdayKey);
    const last7Keys = getKstRollingKeys(7).reverse();
    const recentDays = last7Keys.map((dk) => {
      const b = store.daily[dk];
      const customerHashes = (b?.visitorHashes || []).filter(
        (h) => !(b?.internalVisitorHashes || []).includes(h)
      );
      return {
        dateKey: dk,
        label: dk.slice(5).replace("-", "/"),
        uniqueVisitors: b ? (b.visitorHashes || []).length : 0,
        visits: b ? Number(b.entryVisits) || 0 : 0,
        /** 그날 순수 외부 고객 */
        customerVisitors: customerHashes.length,
        /** 그날 관리자·점검 */
        internalVisitors: b ? (b.internalVisitorHashes || []).length : 0
      };
    });

    return {
      dateKey: todayKey,
      today: computePeriodVisitorStats(store, 1),
      yesterday: computeDayVisitorStats(store, yesterdayKey),
      /** 오늘 순수 외부 고객 중 첫 방문 신규 고객 수 */
      todayNewVisitors,
      /** 어제 순수 외부 고객 중 첫 방문 신규 고객 수 */
      yesterdayNewVisitors,
      newVisitors: { today: todayNewVisitors, yesterday: yesterdayNewVisitors },
      week: computePeriodVisitorStats(store, 7),
      month: computePeriodVisitorStats(store, 30),
      year: computePeriodVisitorStats(store, 365),
      allTimeVisits: Number(store.allTimeVisits) || 0,
      allTimeHits: Number(store.allTimeHits) || 0,
      splitStartedAt: store.splitStartedAt || null,
      recentDays,
      storage: visitorStatsSyncRef ? visitorStatsSyncRef.status() : null
    };
  };

  // =========================================================================
  // 외부 저장소(영구 누적 저장) — Render 재배포·재시작에도 숫자가 유지됩니다.
  // =========================================================================
  /** 외부에 보낼 때는 크기를 줄인 사본을 씁니다(문서 1MB 제한 대비). */
  const buildVisitorStatsSnapshot = (store: VisitorStatsStore): VisitorStatsStore => {
    const cutoffKey = toKstDateKey(Date.now() - 400 * 86400000);
    const daily: Record<string, DailyVisitorStats> = {};
    for (const [key, bucket] of Object.entries(store.daily || {})) {
      if (key < cutoffKey) continue;
      daily[key] = {
        visitorHashes: Array.isArray(bucket?.visitorHashes) ? bucket.visitorHashes.slice(-5000) : [],
        entryVisits: Number(bucket?.entryVisits) || 0,
        pageHits: Number(bucket?.pageHits) || 0,
        internalVisitorHashes: Array.isArray(bucket?.internalVisitorHashes)
          ? bucket.internalVisitorHashes.slice(-5000)
          : [],
        internalEntryVisits: Number(bucket?.internalEntryVisits) || 0,
        internalPageHits: Number(bucket?.internalPageHits) || 0
      };
    }
    let snapshot: VisitorStatsStore = {
      allTimeVisits: Number(store.allTimeVisits) || 0,
      allTimeHits: Number(store.allTimeHits) || 0,
      backfilledFromVisitsLog: Boolean(store.backfilledFromVisitsLog),
      splitStartedAt: store.splitStartedAt,
      daily
    };
    // 너무 커지면 오래된 날짜부터 방문자 해시를 줄입니다(횟수는 유지).
    while (JSON.stringify(snapshot).length > 800_000) {
      const keys = Object.keys(snapshot.daily).sort();
      let trimmed = false;
      for (const key of keys) {
        const bucket = snapshot.daily[key];
        if (bucket.visitorHashes.length > 0) {
          bucket.visitorHashes = [];
          trimmed = true;
          break;
        }
      }
      if (!trimmed) {
        if (keys.length <= 1) break;
        delete snapshot.daily[keys[0]];
      }
    }
    return snapshot;
  };

  /** 외부 저장소 스냅샷을 메모리 통계와 합칩니다(중복 없이 이어지게). */
  const mergeVisitorStatsStores = (
    local: VisitorStatsStore,
    raw: unknown
  ): VisitorStatsStore | null => {
    if (!raw || typeof raw !== "object") return null;
    const remote = raw as any;
    const remoteDaily = remote.daily;
    if (!remoteDaily || typeof remoteDaily !== "object") return null;
    const cutoffKey = toKstDateKey(Date.now() - 400 * 86400000);
    const daily: Record<string, DailyVisitorStats> = {};
    const addDay = (key: string, bucket: any) => {
      if (!key || key < cutoffKey || !bucket || typeof bucket !== "object") return;
      const hashes = Array.isArray(bucket.visitorHashes)
        ? bucket.visitorHashes.filter((v: unknown): v is string => typeof v === "string")
        : [];
      const internalHashes = Array.isArray(bucket.internalVisitorHashes)
        ? bucket.internalVisitorHashes.filter((v: unknown): v is string => typeof v === "string")
        : [];
      const prev = daily[key];
      if (!prev) {
        daily[key] = {
          visitorHashes: hashes.slice(-50000),
          entryVisits: Number(bucket.entryVisits) || 0,
          pageHits: Number(bucket.pageHits) || 0,
          internalVisitorHashes: internalHashes.slice(-50000),
          internalEntryVisits: Number(bucket.internalEntryVisits) || 0,
          internalPageHits: Number(bucket.internalPageHits) || 0
        };
        return;
      }
      const merged = new Set<string>(prev.visitorHashes);
      for (const hash of hashes) merged.add(hash);
      prev.visitorHashes = Array.from(merged).slice(-50000);
      prev.entryVisits = Math.max(prev.entryVisits, Number(bucket.entryVisits) || 0);
      prev.pageHits = Math.max(prev.pageHits, Number(bucket.pageHits) || 0);
      const mergedInternal = new Set<string>(prev.internalVisitorHashes || []);
      for (const hash of internalHashes) mergedInternal.add(hash);
      prev.internalVisitorHashes = Array.from(mergedInternal).slice(-50000);
      prev.internalEntryVisits = Math.max(
        Number(prev.internalEntryVisits) || 0,
        Number(bucket.internalEntryVisits) || 0
      );
      prev.internalPageHits = Math.max(
        Number(prev.internalPageHits) || 0,
        Number(bucket.internalPageHits) || 0
      );
    };
    for (const [key, bucket] of Object.entries(local.daily || {})) addDay(key, bucket);
    for (const [key, bucket] of Object.entries(remoteDaily)) addDay(key, bucket);

    return {
      allTimeVisits: Math.max(Number(local.allTimeVisits) || 0, Number(remote.allTimeVisits) || 0),
      allTimeHits: Math.max(Number(local.allTimeHits) || 0, Number(remote.allTimeHits) || 0),
      backfilledFromVisitsLog: Boolean(local.backfilledFromVisitsLog || remote.backfilledFromVisitsLog),
      splitStartedAt:
        typeof local.splitStartedAt === "string" && typeof remote.splitStartedAt === "string"
          ? local.splitStartedAt < remote.splitStartedAt
            ? local.splitStartedAt
            : remote.splitStartedAt
          : (typeof local.splitStartedAt === "string" ? local.splitStartedAt : remote.splitStartedAt) ||
            undefined,
      daily
    };
  };

  const visitorStatsSync = startStatsSync({
    site: "ojust",
    label: "[visitor-stats]",
    getPayload: () => buildVisitorStatsSnapshot(loadVisitorStats()),
    onRemote: (payload) => {
      const merged = mergeVisitorStatsStores(loadVisitorStats(), payload);
      if (!merged) return;
      visitorStatsCache = merged;
      try {
        fs.writeFileSync(VISITOR_STATS_FILE_PATH, JSON.stringify(merged), "utf-8");
      } catch (e) {
        console.error("Error saving merged visitor stats:", e);
      }
    }
  });
  visitorStatsSyncRef = visitorStatsSync;

  // =========================================================================
  // 방문 장부(상세 로그) 영구 보관 — 최근 300건을 Firestore(configs/visits_ojust_v1)에
  // 이어 두어, Render 재배포로 로컬 visits.json이 저장소 초기본으로 돌아가도 복원합니다.
  // 쓰기는 60초에 한 번 모아 한 건으로 보내고(PATCH), 종료 신호 때도 마지막 저장을 시도합니다.
  // =========================================================================
  const visitsLedgerSync = startStatsSync({
    site: "ojust",
    docId: "visits_ojust_v1",
    label: "[visits-ledger]",
    intervalMs: 60000,
    getPayload: () => buildVisitsLedgerSnapshot(loadVisits()),
    onRemote: (payload) => {
      const remoteVisits = extractRemoteVisits(payload);
      if (remoteVisits.length === 0) return;
      const localVisits = loadVisits();
      const merged = mergeVisitLedgers(localVisits, remoteVisits);
      try {
        fs.writeFileSync(VISITS_FILE_PATH, JSON.stringify(merged, null, 2), "utf-8");
        console.log(
          `[visits-ledger] 외부 저장소 ${remoteVisits.length}건 + 로컬 ${localVisits.length}건 → ${merged.length}건 복원`
        );
      } catch (e) {
        console.error("Error saving merged visits ledger:", e);
      }
      // 합친 결과를 다음 주기에 외부 저장소로도 돌려룹니다.
      markVisitsLedgerDirty();
    }
  });
  visitsLedgerSyncRef = visitsLedgerSync;

  // =========================================================================
  // PAYMENT & ORDER PERSISTENCE HELPERS
  // =========================================================================
  const ORDERS_FILE_PATH = resolveDataFilePath("orders.json");

  interface PaymentConfig {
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

  interface OrderRecord {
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
    approvedAt?: string;
  }

  const sanitizeHttpUrl = (raw: unknown): string => {
    if (typeof raw !== "string") return "";
    const trimmed = raw.trim();
    if (!trimmed) return "";
    return /^https?:\/\//i.test(trimmed) ? trimmed : "";
  };

  interface PlanCatalogItem {
    id: string;
    category: "site" | "tester";
    name: string;
    badge?: string;
    description?: string;
    price: number;
  }

  const PLAN_CATALOG: Record<string, PlanCatalogItem> = {
    any1_2027_trial: {
      id: "any1_2027_trial",
      category: "site",
      name: "2027 신년운세 체험권",
      badge: "🔥 연말·새해 한정 2,000원",
      description: "2027 정미년 신년운세 정밀 풀이 1회 + 전 기능 1일 이용 (정가 5,000원 → 체험가 2,000원)",
      price: 2000
    },
    saju_single_pdf: {
      id: "saju_single_pdf",
      category: "site",
      name: "AI 사주 자동 리포트 PDF 발급권 (1일)",
      badge: "단건 체험",
      description: "6부 장문 프리미엄 사주 리포트 발급·PDF 저장 + 전 기능 1일 이용",
      price: 5000
    },
    any1_1month: {
      id: "any1_1month",
      category: "site",
      name: "ANY1 AI 1개월 무제한 이용권",
      badge: "인기",
      description: "정밀 사주·궁합·작명·관상·풍수지리 + AI 성우·문서요약·여행비서 전 기능 30일 이용",
      price: 10000
    },
    any1_6month: {
      id: "any1_6month",
      category: "site",
      name: "ANY1 AI 6개월 프리미엄 패스",
      badge: "18% 할인",
      description: "전 기능 180일 무제한 이용 + 우선 응답 및 맞춤 안내 지원",
      price: 50000
    },
    any1_1year: {
      id: "any1_1year",
      category: "site",
      name: "ANY1 AI 1년 VIP 연간 이용권",
      badge: "최대 혜택",
      description: "365일 전 기능 무제한 + 프로그램·웹 제작 도우미 포함 + VIP 우선 처리",
      price: 90000
    },
    web_dev_pack: {
      id: "web_dev_pack",
      category: "site",
      name: "프로그램·웹 제작 도우미 전용 패스 (30일)",
      badge: "웹·개발 전용",
      description: "무료 체험 없이 바로 결제 후 이용 — 웹사이트·자동화 코드 설계 및 전 기능 30일 무제한",
      price: 50000
    },
    fasttrack12: {
      id: "fasttrack12",
      category: "tester",
      name: "패스트트랙 12 (12명 전담 실기기 배정)",
      price: 29000
    },
    vip_allpass: {
      id: "vip_allpass",
      category: "tester",
      name: "VIP 올패스 보증형 (20명 여유 배정 + 반려 시 100% 보증)",
      price: 49000
    }
  };

  const getPaymentConfig = (): PaymentConfig => {
    const defaults: PaymentConfig = {
      bankName: "국민은행",
      accountNumber: "666202-01-980099",
      accountHolder: "김상술",
      remittanceUrl: "",
      cardPaymentUrl: "",
      contactInfo: "010-2459-9811 / tolgate3803@gmail.com",
      paymentNotice: "입금 확인 후 ‘내 결제·이용권 확인’(주문번호 조회)으로 바로 이용할 수 있도록 빠르게 확인해 드립니다.",
      tossClientKey: process.env.TOSS_CLIENT_KEY || "",
      tossSecretKey: process.env.TOSS_SECRET_KEY || ""
    };

    try {
      if (fs.existsSync(ADMIN_CONFIG_PATH)) {
        const raw = JSON.parse(fs.readFileSync(ADMIN_CONFIG_PATH, "utf-8"));
        if (raw && raw.paymentConfig) {
          return {
            ...defaults,
            ...raw.paymentConfig,
            bankName: raw.paymentConfig.bankName || defaults.bankName,
            accountNumber: raw.paymentConfig.accountNumber || defaults.accountNumber,
            accountHolder: raw.paymentConfig.accountHolder || defaults.accountHolder,
            remittanceUrl: sanitizeHttpUrl(raw.paymentConfig.remittanceUrl),
            cardPaymentUrl: sanitizeHttpUrl(raw.paymentConfig.cardPaymentUrl),
            tossClientKey: raw.paymentConfig.tossClientKey || defaults.tossClientKey,
            tossSecretKey: raw.paymentConfig.tossSecretKey || defaults.tossSecretKey
          };
        }
      }
    } catch (e) {
      console.error("Error loading payment config:", e);
    }
    return defaults;
  };

  const savePaymentConfig = (newCfg: Partial<PaymentConfig>): boolean => {
    try {
      let config: any = {};
      if (fs.existsSync(ADMIN_CONFIG_PATH)) {
        config = JSON.parse(fs.readFileSync(ADMIN_CONFIG_PATH, "utf-8"));
      }
      const prev = getPaymentConfig();
      config.paymentConfig = {
        bankName: typeof newCfg.bankName === "string" ? newCfg.bankName.trim() : prev.bankName,
        accountNumber: typeof newCfg.accountNumber === "string" ? newCfg.accountNumber.trim() : prev.accountNumber,
        accountHolder: typeof newCfg.accountHolder === "string" ? newCfg.accountHolder.trim() : prev.accountHolder,
        remittanceUrl: typeof newCfg.remittanceUrl === "string" ? sanitizeHttpUrl(newCfg.remittanceUrl) : prev.remittanceUrl,
        cardPaymentUrl: typeof newCfg.cardPaymentUrl === "string" ? sanitizeHttpUrl(newCfg.cardPaymentUrl) : prev.cardPaymentUrl,
        contactInfo: typeof newCfg.contactInfo === "string" ? newCfg.contactInfo.trim() : prev.contactInfo,
        paymentNotice: typeof newCfg.paymentNotice === "string" ? newCfg.paymentNotice.trim() : prev.paymentNotice,
        tossClientKey: typeof newCfg.tossClientKey === "string" ? newCfg.tossClientKey.trim() : prev.tossClientKey,
        tossSecretKey: typeof newCfg.tossSecretKey === "string" ? newCfg.tossSecretKey.trim() : prev.tossSecretKey
      };
      fs.writeFileSync(ADMIN_CONFIG_PATH, JSON.stringify(config, null, 2), "utf-8");
      return true;
    } catch (e) {
      console.error("Error saving payment config:", e);
      return false;
    }
  };

  const saveAdminGeminiKey = (apiKey: string): boolean => {
    try {
      let config: any = {};
      if (fs.existsSync(ADMIN_CONFIG_PATH)) {
        config = JSON.parse(fs.readFileSync(ADMIN_CONFIG_PATH, "utf-8")) || {};
      }
      const trimmed = apiKey.trim();
      if (trimmed) {
        config.adminGeminiApiKey = trimmed;
      } else {
        delete config.adminGeminiApiKey;
      }
      fs.writeFileSync(ADMIN_CONFIG_PATH, JSON.stringify(config, null, 2), "utf-8");
      ai = null;
      aiKeyInUse = "";
      return true;
    } catch (e) {
      console.error("Error saving admin Gemini API key:", e);
      return false;
    }
  };

  interface AiQuotaConfig {
    dailyIpFreeLimit: number;
    dailyMemberLimit: number;
    dailyGlobalAiLimit: number;
  }

  const DEFAULT_QUOTA_CONFIG: AiQuotaConfig = {
    dailyIpFreeLimit: 2,
    dailyMemberLimit: 30,
    dailyGlobalAiLimit: 300
  };
  const LIGHT_FREE_DAILY_IP_LIMIT = 5;

  const DAILY_QUOTA_FILE_PATH = resolveDataFilePath("daily_quota_usage.json");

  interface DailyQuotaState {
    dateKey: string;
    globalCount: number;
    ipFreeCounts: Record<string, number>;
    lightFreeIpCounts: Record<string, number>;
    memberOrderCounts: Record<string, number>;
  }

  const getKstDateKey = (): string => {
    try {
      return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  };

  const clampQuotaValue = (val: unknown, fallback: number): number => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(100000, Math.round(n)));
  };

  const getAiQuotaConfig = (): AiQuotaConfig => {
    try {
      if (fs.existsSync(ADMIN_CONFIG_PATH)) {
        const raw = JSON.parse(fs.readFileSync(ADMIN_CONFIG_PATH, "utf-8"));
        if (raw && raw.aiQuotaConfig) {
          return {
            dailyIpFreeLimit: clampQuotaValue(raw.aiQuotaConfig.dailyIpFreeLimit, DEFAULT_QUOTA_CONFIG.dailyIpFreeLimit),
            dailyMemberLimit: clampQuotaValue(raw.aiQuotaConfig.dailyMemberLimit, DEFAULT_QUOTA_CONFIG.dailyMemberLimit),
            dailyGlobalAiLimit: clampQuotaValue(raw.aiQuotaConfig.dailyGlobalAiLimit, DEFAULT_QUOTA_CONFIG.dailyGlobalAiLimit)
          };
        }
      }
    } catch (e) {
      console.error("Error loading AI quota config:", e);
    }
    return { ...DEFAULT_QUOTA_CONFIG };
  };

  const saveAiQuotaConfig = (nextCfg: Partial<AiQuotaConfig>): AiQuotaConfig | null => {
    try {
      let config: any = {};
      if (fs.existsSync(ADMIN_CONFIG_PATH)) {
        config = JSON.parse(fs.readFileSync(ADMIN_CONFIG_PATH, "utf-8")) || {};
      }
      const prev = getAiQuotaConfig();
      const merged: AiQuotaConfig = {
        dailyIpFreeLimit: nextCfg.dailyIpFreeLimit !== undefined ? clampQuotaValue(nextCfg.dailyIpFreeLimit, prev.dailyIpFreeLimit) : prev.dailyIpFreeLimit,
        dailyMemberLimit: nextCfg.dailyMemberLimit !== undefined ? clampQuotaValue(nextCfg.dailyMemberLimit, prev.dailyMemberLimit) : prev.dailyMemberLimit,
        dailyGlobalAiLimit: nextCfg.dailyGlobalAiLimit !== undefined ? clampQuotaValue(nextCfg.dailyGlobalAiLimit, prev.dailyGlobalAiLimit) : prev.dailyGlobalAiLimit
      };
      config.aiQuotaConfig = merged;
      fs.writeFileSync(ADMIN_CONFIG_PATH, JSON.stringify(config, null, 2), "utf-8");
      return merged;
    } catch (e) {
      console.error("Error saving AI quota config:", e);
      return null;
    }
  };

  const loadDailyQuotaState = (): DailyQuotaState => {
    const today = getKstDateKey();
    try {
      if (fs.existsSync(DAILY_QUOTA_FILE_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(DAILY_QUOTA_FILE_PATH, "utf-8"));
        if (parsed && parsed.dateKey === today) {
          return {
            dateKey: today,
            globalCount: Math.max(0, Number(parsed.globalCount) || 0),
            ipFreeCounts: parsed.ipFreeCounts && typeof parsed.ipFreeCounts === "object" ? parsed.ipFreeCounts : {},
            lightFreeIpCounts: parsed.lightFreeIpCounts && typeof parsed.lightFreeIpCounts === "object" ? parsed.lightFreeIpCounts : {},
            memberOrderCounts: parsed.memberOrderCounts && typeof parsed.memberOrderCounts === "object" ? parsed.memberOrderCounts : {}
          };
        }
      }
    } catch (e) {
      console.error("Error loading daily quota state:", e);
    }
    return { dateKey: today, globalCount: 0, ipFreeCounts: {}, lightFreeIpCounts: {}, memberOrderCounts: {} };
  };

  const saveDailyQuotaState = (state: DailyQuotaState) => {
    try {
      fs.writeFileSync(DAILY_QUOTA_FILE_PATH, JSON.stringify(state, null, 2), "utf-8");
    } catch (e) {
      console.error("Error saving daily quota state:", e);
    }
  };

  const resolveClientIp = (req: express.Request): string => {
    const rawIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || req.ip || "unknown";
    const ip = Array.isArray(rawIp) ? rawIp[0] : String(rawIp);
    return ip.split(",")[0].trim() || "unknown";
  };

  const loadOrders = (): OrderRecord[] => {
    try {
      if (fs.existsSync(ORDERS_FILE_PATH)) {
        const raw = fs.readFileSync(ORDERS_FILE_PATH, "utf-8");
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch (e) {
      console.error("Error loading orders:", e);
    }
    return [];
  };

  const saveOrders = (orders: OrderRecord[]): boolean => {
    try {
      fs.writeFileSync(ORDERS_FILE_PATH, JSON.stringify(orders, null, 2), "utf-8");
      return true;
    } catch (e) {
      console.error("Error saving orders:", e);
      return false;
    }
  };

  // =========================================================================
  // FREEMIUM TRIAL QUOTA & PAID MEMBERSHIP VERIFICATION
  // =========================================================================
  const FREE_TRIAL_LIMIT = 2;
  const TRIAL_USAGE_FILE_PATH = resolveDataFilePath("trial_usage.json");
  const PLAN_DURATION_DAYS: Record<string, number> = {
    any1_2027_trial: 1,
    saju_single_pdf: 1,
    any1_1month: 30,
    any1_6month: 180,
    any1_1year: 365,
    web_dev_pack: 30
  };

  interface TrialRecord {
    count: number;
    updatedAt: string;
  }

  const loadTrialUsage = (): Record<string, TrialRecord> => {
    try {
      if (fs.existsSync(TRIAL_USAGE_FILE_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(TRIAL_USAGE_FILE_PATH, "utf-8"));
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (e) {
      console.error("Error loading trial usage:", e);
    }
    return {};
  };

  const saveTrialUsage = (map: Record<string, TrialRecord>) => {
    try {
      const entries = Object.entries(map);
      const bounded =
        entries.length > 5000
          ? Object.fromEntries(
              entries
                .sort((a, b) => (b[1]?.updatedAt || "").localeCompare(a[1]?.updatedAt || ""))
                .slice(0, 5000)
            )
          : map;
      fs.writeFileSync(TRIAL_USAGE_FILE_PATH, JSON.stringify(bounded, null, 2), "utf-8");
    } catch (e) {
      console.error("Error saving trial usage:", e);
    }
  };

  const resolveVisitorKey = (req: express.Request): string => {
    const cid = String(req.headers["x-any1-client-id"] || "").trim();
    if (/^[a-zA-Z0-9_-]{8,64}$/.test(cid)) {
      return `cid:${cid}`;
    }
    const rawIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || req.ip || "unknown";
    const ip = Array.isArray(rawIp) ? rawIp[0] : String(rawIp);
    return `ip:${ip.split(",")[0].trim()}`;
  };

  const getIpTotalTrialKey = (clientIp: string): string => `ip_total:${clientIp || "unknown"}`;

  const getIpTotalFreeUsed = (clientIp: string): number => {
    const map = loadTrialUsage();
    return Math.max(0, Number(map[getIpTotalTrialKey(clientIp)]?.count) || 0);
  };

  const getFreeTrialStatus = (visitorKey: string) => {
    const map = loadTrialUsage();
    const used = Math.max(0, Number(map[visitorKey]?.count) || 0);
    return {
      freeTrialLimit: FREE_TRIAL_LIMIT,
      freeUsed: used,
      freeRemaining: Math.max(0, FREE_TRIAL_LIMIT - used)
    };
  };

  const getEffectiveTrialStatus = (req: express.Request) => {
    const visitorKey = resolveVisitorKey(req);
    const cidTrial = getFreeTrialStatus(visitorKey);
    const clientIp = resolveClientIp(req);
    const ipLimit = getAiQuotaConfig().dailyIpFreeLimit;
    const ipUsedTotal = getIpTotalFreeUsed(clientIp);
    const effectiveLimit = ipLimit > 0 ? Math.min(FREE_TRIAL_LIMIT, ipLimit) : FREE_TRIAL_LIMIT;
    const cidRemaining = Math.max(0, FREE_TRIAL_LIMIT - cidTrial.freeUsed);
    const ipRemaining = ipLimit > 0 ? Math.max(0, ipLimit - ipUsedTotal) : FREE_TRIAL_LIMIT;
    const effectiveRemaining = Math.min(cidRemaining, ipRemaining);
    const effectiveUsed = Math.max(0, effectiveLimit - effectiveRemaining);

    return {
      visitorKey,
      clientIp,
      ipLimit,
      ipUsedTotal,
      trial: {
        freeTrialLimit: effectiveLimit,
        freeUsed: effectiveUsed,
        freeRemaining: effectiveRemaining
      }
    };
  };

  const incrementFreeTrial = (visitorKey: string, clientIp?: string) => {
    const map = loadTrialUsage();
    const nowIso = new Date().toISOString();
    const prev = Math.max(0, Number(map[visitorKey]?.count) || 0);
    const next = prev + 1;
    map[visitorKey] = { count: next, updatedAt: nowIso };

    let nextIpTotal = 0;
    if (clientIp) {
      const ipKey = getIpTotalTrialKey(clientIp);
      const prevIp = Math.max(0, Number(map[ipKey]?.count) || 0);
      nextIpTotal = prevIp + 1;
      map[ipKey] = { count: nextIpTotal, updatedAt: nowIso };
    }
    saveTrialUsage(map);

    const ipLimit = getAiQuotaConfig().dailyIpFreeLimit;
    const effectiveLimit = ipLimit > 0 ? Math.min(FREE_TRIAL_LIMIT, ipLimit) : FREE_TRIAL_LIMIT;
    const cidRemaining = Math.max(0, FREE_TRIAL_LIMIT - next);
    const ipRemaining = ipLimit > 0 && clientIp ? Math.max(0, ipLimit - nextIpTotal) : FREE_TRIAL_LIMIT;
    const effectiveRemaining = Math.min(cidRemaining, ipRemaining);
    return {
      freeTrialLimit: effectiveLimit,
      freeUsed: Math.max(0, effectiveLimit - effectiveRemaining),
      freeRemaining: effectiveRemaining
    };
  };

  const verifySiteMembershipPass = ({
    orderId,
    email
  }: {
    orderId?: string;
    email?: string;
  }): {
    status: "active" | "pending" | "expired" | "cancelled" | "not_found";
    membership?: {
      active: boolean;
      orderId: string;
      planId: string;
      planName: string;
      amount?: number;
      depositorName: string;
      expiresAt: string;
    };
    order?: OrderRecord;
  } => {
    const normOrderId = String(orderId || "").trim().toUpperCase();
    const normEmail = String(email || "").trim().toLowerCase();
    if (!normOrderId && !normEmail) {
      return { status: "not_found" };
    }

    const orders = loadOrders().filter((o) => {
      const plan = PLAN_CATALOG[o.planId];
      return plan?.category === "site" || Boolean(PLAN_DURATION_DAYS[o.planId]);
    });

    const candidates = orders.filter((o) => {
      if (normOrderId && o.id.toUpperCase() === normOrderId) return true;
      if (!normOrderId && normEmail && o.email.toLowerCase() === normEmail) return true;
      return false;
    });

    if (candidates.length === 0) {
      return { status: "not_found" };
    }

    // Prefer most recent active/paid order first
    const ordered = [...candidates].sort((a, b) => {
      const score = (s: OrderRecord["status"]) =>
        s === "completed" || s === "paid" ? 2 : s === "pending" ? 1 : 0;
      const diff = score(b.status) - score(a.status);
      if (diff !== 0) return diff;
      return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
    });

    const match = ordered[0];
    if (match.status === "cancelled") {
      return { status: "cancelled", order: match };
    }
    if (match.status === "pending") {
      return { status: "pending", order: match };
    }

    const durationDays = PLAN_DURATION_DAYS[match.planId] || 30;
    const baseMs = new Date(match.approvedAt || match.updatedAt || match.createdAt).getTime();
    const expiresAtMs = baseMs + durationDays * 24 * 60 * 60 * 1000;
    if (!Number.isFinite(expiresAtMs) || Date.now() >= expiresAtMs) {
      return { status: "expired", order: match };
    }

    return {
      status: "active",
      order: match,
      membership: {
        active: true,
        orderId: match.id,
        planId: match.planId,
        planName: match.planName,
        amount: match.amount,
        depositorName: match.depositorName,
        expiresAt: new Date(expiresAtMs).toISOString()
      }
    };
  };

  const hasWebDevEntitlement = (membership: { active?: boolean; planId?: string; amount?: number } | null | undefined): boolean => {
    if (!membership?.active) return false;
    return (
      Number(membership.amount) >= 50000 ||
      membership.planId === "web_dev_pack" ||
      membership.planId === "any1_1year"
    );
  };

  interface AiAccessResult {
    allowed: boolean;
    bypassTrial: boolean;
    isAdmin: boolean;
    isLightFree?: boolean;
    membership?: any;
    visitorKey?: string;
    clientIp?: string;
    memberOrderId?: string;
    trial?: ReturnType<typeof getFreeTrialStatus>;
    denyStatus?: 402 | 429;
    denyCode?: string;
    denyMessage?: string;
  }

  const normalizeRequestedFeature = (rawFeature: unknown): string => {
    const f = String(rawFeature || "").trim();
    if (f === "프로그램·웹 제작 도우미" || f === "프로그램/홈페이지 제작" || f === "web-gen") {
      return "WEB_DEV";
    }
    if (
      f === "글쓰기·시·가사 창작" ||
      f === "창작 지원" ||
      f === "creation" ||
      f === "AI 여행 가이드" ||
      f === "travel-guide" ||
      f === "AI 여행 비서" ||
      f === "travel-assistant"
    ) {
      return "LIGHT_FREE";
    }
    return "STANDARD_TRIAL";
  };

  const evaluateAiAccess = (req: express.Request, _customApiKey?: unknown, rawFeature?: unknown): AiAccessResult => {
    const adminHeader = String(req.headers["x-any1-admin-pass"] || "");
    const bearerHeader = extractBearerToken(req);
    const isAdmin = Boolean(
      (bearerHeader && verifyAdminSessionToken(bearerHeader)) ||
      (adminHeader && verifyAdminPassword(adminHeader))
    );
    if (isAdmin) {
      return { allowed: true, bypassTrial: true, isAdmin: true };
    }

    const quotaCfg = getAiQuotaConfig();
    const dailyUsage = loadDailyQuotaState();
    const clientIp = resolveClientIp(req);
    const tier = normalizeRequestedFeature(rawFeature ?? req.body?.feature);

    // 3. Site-wide daily AI budget cap
    if (quotaCfg.dailyGlobalAiLimit > 0 && dailyUsage.globalCount >= quotaCfg.dailyGlobalAiLimit) {
      return {
        allowed: false,
        bypassTrial: false,
        isAdmin: false,
        clientIp,
        denyStatus: 429,
        denyCode: "DAILY_GLOBAL_LIMIT_REACHED",
        denyMessage: `오늘 사이트 전체 AI 일일 안전 한도(${quotaCfg.dailyGlobalAiLimit}회)에 도달했습니다. 자정(KST) 이후 다시 이용하실 수 있습니다.`
      };
    }

    // 2. Paid membership pass + per-order daily safety limit
    const orderHeader = String(req.headers["x-any1-membership-order"] || req.body?.membershipOrderId || "").trim();
    if (orderHeader) {
      const verified = verifySiteMembershipPass({ orderId: orderHeader });
      if (verified.status === "active" && verified.membership) {
        if (tier === "WEB_DEV" && !hasWebDevEntitlement(verified.membership)) {
          return {
            allowed: false,
            bypassTrial: true,
            isAdmin: false,
            membership: verified.membership,
            clientIp,
            denyStatus: 402,
            denyCode: "WEB_DEV_PAID_ONLY",
            denyMessage: "프로그램·웹 제작 도우미는 50,000원 이상 이용권(웹·개발 전용 패스 또는 1년 VIP) 결제 시 이용하실 수 있습니다."
          };
        }
        const orderId = verified.membership.orderId;
        const memberUsedToday = Number(dailyUsage.memberOrderCounts[orderId]) || 0;
        if (quotaCfg.dailyMemberLimit > 0 && memberUsedToday >= quotaCfg.dailyMemberLimit) {
          return {
            allowed: false,
            bypassTrial: true,
            isAdmin: false,
            membership: verified.membership,
            clientIp,
            memberOrderId: orderId,
            denyStatus: 429,
            denyCode: "DAILY_MEMBER_LIMIT_REACHED",
            denyMessage: `유료 이용권 1일 안전 한도(${quotaCfg.dailyMemberLimit}회)를 모두 사용하셨습니다. 자정(KST) 이후 초기화됩니다.`
          };
        }
        return {
          allowed: true,
          bypassTrial: true,
          isAdmin: false,
          membership: verified.membership,
          clientIp,
          memberOrderId: orderId
        };
      }
    }

    // 0-A. Program & Web Builder is strictly 50,000 KRW paid-only (no free trial)
    if (tier === "WEB_DEV") {
      return {
        allowed: false,
        bypassTrial: false,
        isAdmin: false,
        clientIp,
        denyStatus: 402,
        denyCode: "WEB_DEV_PAID_ONLY",
        denyMessage: "프로그램·웹 제작 도우미는 무료 체험 없이 50,000원 이용권(웹·개발 전용 패스) 결제 후 바로 이용하실 수 있습니다."
      };
    }

    // 0-B. Non-Saju lightweight text tools (Writing & Travel): free daily allowance per IP without consuming Saju trials
    if (tier === "LIGHT_FREE") {
      const lightUsedToday = Number(dailyUsage.lightFreeIpCounts?.[clientIp]) || 0;
      if (lightUsedToday >= LIGHT_FREE_DAILY_IP_LIMIT) {
        return {
          allowed: false,
          bypassTrial: true,
          isAdmin: false,
          isLightFree: true,
          clientIp,
          denyStatus: 402,
          denyCode: "LIGHT_FREE_DAILY_LIMIT_REACHED",
          denyMessage: `오늘 글쓰기·여행 무료 체험 한도(하루 ${LIGHT_FREE_DAILY_IP_LIMIT}회)를 모두 사용하셨습니다. 유료 이용권으로 전환하시면 무제한 이용하실 수 있습니다.`
        };
      }
      return {
        allowed: true,
        bypassTrial: true,
        isAdmin: false,
        isLightFree: true,
        clientIp
      };
    }

    // 1. Visitor lifetime 2-trial limit + same-IP cumulative total limit (never resets on reopen/new day)
    const { visitorKey, ipUsedTotal, trial } = getEffectiveTrialStatus(req);
    if (quotaCfg.dailyIpFreeLimit > 0 && ipUsedTotal >= quotaCfg.dailyIpFreeLimit) {
      return {
        allowed: false,
        bypassTrial: false,
        isAdmin: false,
        visitorKey,
        clientIp,
        trial: { ...trial, freeRemaining: 0 },
        denyStatus: 402,
        denyCode: "DAILY_IP_FREE_LIMIT_REACHED",
        denyMessage: `같은 네트워크(IP)에서 사이트 전체 무료 체험 허용량(${quotaCfg.dailyIpFreeLimit}회)을 모두 사용하셨습니다. 다시 방문해도 추가 무료 체험은 제공되지 않으며, 유료 이용권을 등록하시면 바로 이용하실 수 있습니다.`
      };
    }

    if (trial.freeRemaining <= 0) {
      return {
        allowed: false,
        bypassTrial: false,
        isAdmin: false,
        visitorKey,
        clientIp,
        trial,
        denyStatus: 402,
        denyCode: "FREE_TRIAL_EXHAUSTED",
        denyMessage: `전체 서비스 통합 무료 체험 ${FREE_TRIAL_LIMIT}회를 모두 사용하셨습니다. 유료 이용권으로 전환하시면 모든 AI 기능을 이용하실 수 있습니다.`
      };
    }

    return { allowed: true, bypassTrial: false, isAdmin: false, visitorKey, clientIp, trial };
  };

  const recordSuccessfulAiConsumption = (access: AiAccessResult) => {
    if (access.isAdmin) return null;
    const state = loadDailyQuotaState();
    state.globalCount += 1;
    if (access.memberOrderId) {
      state.memberOrderCounts[access.memberOrderId] = (Number(state.memberOrderCounts[access.memberOrderId]) || 0) + 1;
    } else if (access.isLightFree && access.clientIp) {
      state.lightFreeIpCounts[access.clientIp] = (Number(state.lightFreeIpCounts[access.clientIp]) || 0) + 1;
    } else if (access.clientIp) {
      state.ipFreeCounts[access.clientIp] = (Number(state.ipFreeCounts[access.clientIp]) || 0) + 1;
    }
    saveDailyQuotaState(state);

    if (!access.bypassTrial && access.visitorKey) {
      return incrementFreeTrial(access.visitorKey, access.clientIp);
    }
    return null;
  };

  async function analyzeRoomPhotoWithSharp(imageBase64: string) {
    try {
      const base64Part = imageBase64.includes("base64,") ? imageBase64.split("base64,")[1] : imageBase64;
      if (!base64Part) return null;
      const buf = Buffer.from(base64Part, "base64");
      if (!buf.length) return null;

      const { default: sharp } = await import("sharp");
      const img = sharp(buf);
      const [meta, stats, gridRaw] = await Promise.all([
        img.metadata(),
        img.stats(),
        img.clone().resize(3, 3, { fit: "fill" }).removeAlpha().raw().toBuffer()
      ]);

      const width = meta.width || 0;
      const height = meta.height || 0;
      const orientation =
        width > height * 1.1
          ? "가로형(와이드)"
          : height > width * 1.1
            ? "세로형(포트레이트)"
            : "정방형";

      const ch = stats.channels || [];
      const rAvg = ch[0]?.mean ?? 128;
      const gAvg = ch[1]?.mean ?? rAvg;
      const bAvg = ch[2]?.mean ?? rAvg;
      const lum = 0.299 * rAvg + 0.587 * gAvg + 0.114 * bAvg;
      const brightnessPct = Math.round((lum / 255) * 100);
      const contrastScore = Math.round(((ch[0]?.stdev ?? 40) + (ch[1]?.stdev ?? 40) + (ch[2]?.stdev ?? 40)) / 3);
      const warmthScore = Math.round(rAvg - bAvg);

      let dominantTone = "금(金)·토(土) 균형 뉴트럴 톤";
      if (warmthScore > 14) {
        dominantTone = "화(火)·토(土) 웜(따뜻한 난색) 톤";
      } else if (warmthScore < -10) {
        dominantTone = "수(水)·금(金) 쿨(차분한 한색) 톤";
      } else if (gAvg > rAvg + 6 && gAvg > bAvg + 6) {
        dominantTone = "목(木) 자연 그린·생기 톤";
      }

      const pixelLum = (idx: number) => {
        const o = idx * 3;
        if (o + 2 >= gridRaw.length) return brightnessPct;
        return ((0.299 * gridRaw[o] + 0.587 * gridRaw[o + 1] + 0.114 * gridRaw[o + 2]) / 255) * 100;
      };
      const topBrightnessPct = Math.round((pixelLum(0) + pixelLum(1) + pixelLum(2)) / 3);
      const bottomBrightnessPct = Math.round((pixelLum(6) + pixelLum(7) + pixelLum(8)) / 3);
      const leftBrightnessPct = Math.round((pixelLum(0) + pixelLum(3) + pixelLum(6)) / 3);
      const rightBrightnessPct = Math.round((pixelLum(2) + pixelLum(5) + pixelLum(8)) / 3);

      return {
        width,
        height,
        orientation,
        brightnessPct,
        contrastScore,
        warmthScore,
        dominantTone,
        topBrightnessPct,
        bottomBrightnessPct,
        leftBrightnessPct,
        rightBrightnessPct
      };
    } catch (err) {
      console.warn("[Sharp Optical Analysis] skipped:", err);
      return null;
    }
  }

  // =========================================================================
  // AD BILLBOARD PERSISTENCE & MEDIA UPLOAD HELPERS
  // =========================================================================
  const ADS_FILE_PATH = resolveDataFilePath("ads.json");
  const AD_UPLOADS_DIR = path.join(DATA_DIR, "uploads", "ads");

  if (!fs.existsSync(AD_UPLOADS_DIR)) {
    fs.mkdirSync(AD_UPLOADS_DIR, { recursive: true });
  }

  app.use(
    "/uploads/ads",
    express.static(AD_UPLOADS_DIR, {
      acceptRanges: true,
      maxAge: "1d"
    })
  );
  app.use("/uploads", (_req, res) => {
    res.status(404).json({ error: "요청하신 미디어 파일을 찾을 수 없습니다." });
  });

  interface AdItem {
    id: string;
    badge: string;
    title: string;
    description: string;
    tickerText: string;
    mediaType: "video" | "youtube" | "image" | "text";
    mediaUrl: string;
    linkUrl: string;
    linkLabel: string;
    accentColor: "lime" | "cyan" | "amber" | "rose";
    aspectMode?: "blur16x9" | "crop16x9" | "original";
    isActive: boolean;
    order: number;
    createdAt: string;
    updatedAt: string;
  }

  const DEFAULT_PROMO_ADS: AdItem[] = [];

  const loadAds = (): AdItem[] => {
    try {
      if (fs.existsSync(ADS_FILE_PATH)) {
        const raw = fs.readFileSync(ADS_FILE_PATH, "utf-8");
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (e) {
      console.error("Error loading ads:", e);
    }
    return [...DEFAULT_PROMO_ADS];
  };

  const HERO_VIDEO_PATH = resolveDataFilePath("hero_video.json");

  interface HeroVideoConfig {
    mediaType: "image" | "video" | "youtube" | "none";
    mediaUrl: string;
    title: string;
    updatedAt: string;
    missingMedia?: boolean;
  }

  const isImageUrlOrExt = (url: string): boolean => {
    const clean = url.split("?")[0].split("#")[0].toLowerCase();
    return /\.(jpg|jpeg|png|webp|gif|avif)$/i.test(clean);
  };

  const loadHeroVideo = (): HeroVideoConfig => {
    try {
      if (fs.existsSync(HERO_VIDEO_PATH)) {
        const raw = JSON.parse(fs.readFileSync(HERO_VIDEO_PATH, "utf-8"));
        if (raw && typeof raw === "object") {
          const mediaUrl = typeof raw.mediaUrl === "string" ? raw.mediaUrl : "";
          if (mediaUrl.startsWith("/uploads/ads/")) {
            const localPath = path.join(AD_UPLOADS_DIR, path.basename(mediaUrl));
            if (!fs.existsSync(localPath)) {
              const promo16x9Path = path.join(process.cwd(), "public", "promo-any1-16x9.mp4");
              if (fs.existsSync(promo16x9Path)) {
                return {
                  mediaType: "video",
                  mediaUrl: "/promo-any1-16x9.mp4",
                  title: typeof raw.title === "string" ? raw.title : "",
                  updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : ""
                };
              }
              return {
                mediaType: "none",
                mediaUrl: "",
                title: typeof raw.title === "string" ? raw.title : "",
                updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
                missingMedia: true
              };
            }
          }
          const mediaType: HeroVideoConfig["mediaType"] =
            !mediaUrl
              ? "none"
              : raw.mediaType === "youtube" || extractYoutubeId(mediaUrl)
                ? "youtube"
                : raw.mediaType === "image" || isImageUrlOrExt(mediaUrl)
                  ? "image"
                  : "video";
          return {
            mediaType,
            mediaUrl,
            title: typeof raw.title === "string" ? raw.title : "",
            updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : ""
          };
        }
      }
    } catch (e) {
      console.error("Error loading hero video config:", e);
    }
    const default16x9Path = path.join(process.cwd(), "public", "promo-any1-16x9.mp4");
    if (fs.existsSync(default16x9Path)) {
      return { mediaType: "video", mediaUrl: "/promo-any1-16x9.mp4", title: "", updatedAt: "" };
    }
    return { mediaType: "none", mediaUrl: "", title: "", updatedAt: "" };
  };

  const saveHeroVideo = (cfg: HeroVideoConfig): boolean => {
    try {
      fs.writeFileSync(HERO_VIDEO_PATH, JSON.stringify(cfg, null, 2), "utf-8");
      return true;
    } catch (e) {
      console.error("Error saving hero video config:", e);
      return false;
    }
  };

  const saveAds = (ads: AdItem[]): boolean => {
    try {
      fs.writeFileSync(ADS_FILE_PATH, JSON.stringify(ads, null, 2), "utf-8");
      return true;
    } catch (e) {
      console.error("Error saving ads:", e);
      return false;
    }
  };

  const sanitizeAdUrl = (rawUrl: unknown, allowRelativeUploads = false): string => {
    if (typeof rawUrl !== "string") return "";
    const trimmed = rawUrl.trim();
    if (!trimmed) return "";
    if (
      allowRelativeUploads &&
      (trimmed.startsWith("/uploads/ads/") ||
        trimmed === "/promo-any1.mp4" ||
        trimmed === "/promo-any1-16x9.mp4")
    ) {
      return trimmed;
    }
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    return "";
  };

  const extractYoutubeId = (url: string): string | null => {
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/i
    ];
    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match && match[1]) return match[1];
    }
    return null;
  };

  const deleteLocalAdMediaIfUnused = (mediaUrl: string, remainingAds: AdItem[]) => {
    if (!mediaUrl || !mediaUrl.startsWith("/uploads/ads/")) return;
    const stillUsedByAd = remainingAds.some((item) => item.mediaUrl === mediaUrl);
    const stillUsedByHero = loadHeroVideo().mediaUrl === mediaUrl;
    if (stillUsedByAd || stillUsedByHero) return;
    try {
      const baseDir = path.resolve(AD_UPLOADS_DIR);
      const fileName = path.basename(mediaUrl);
      const targetPath = path.resolve(baseDir, fileName);
      if (targetPath.startsWith(baseDir + path.sep) && fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
    } catch (err) {
      console.warn("Failed to cleanup local ad media:", err);
    }
  };

  const ALLOWED_VIDEO_EXTS = new Set([".mp4", ".webm", ".mov", ".m4v", ".mkv", ".3gp", ".avi", ".ogg"]);
  const ALLOWED_IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);

  const detectMediaFileType = (rawFileName: string, mimeHint: string) => {
    const originalExt = path.extname(rawFileName).toLowerCase().replace(/[^a-z0-9.]/g, "");
    const lowerMime = mimeHint.toLowerCase();

    if (ALLOWED_IMAGE_EXTS.has(originalExt) || lowerMime.startsWith("image/")) {
      let ext = ALLOWED_IMAGE_EXTS.has(originalExt) ? originalExt : ".jpg";
      if (!ALLOWED_IMAGE_EXTS.has(originalExt)) {
        if (lowerMime.includes("png")) ext = ".png";
        else if (lowerMime.includes("webp")) ext = ".webp";
        else if (lowerMime.includes("gif")) ext = ".gif";
      }
      return { ok: true as const, mediaType: "image" as const, ext };
    }

    if (ALLOWED_VIDEO_EXTS.has(originalExt) || lowerMime.startsWith("video/") || lowerMime === "application/octet-stream" || !lowerMime) {
      let ext = ALLOWED_VIDEO_EXTS.has(originalExt) ? originalExt : ".mp4";
      if (!ALLOWED_VIDEO_EXTS.has(originalExt)) {
        if (lowerMime.includes("webm")) ext = ".webm";
        else if (lowerMime.includes("quicktime")) ext = ".mov";
        else if (lowerMime.includes("x-matroska")) ext = ".mkv";
        else if (lowerMime.includes("3gpp")) ext = ".3gp";
      }
      if (ALLOWED_VIDEO_EXTS.has(originalExt) || lowerMime.startsWith("video/")) {
        return { ok: true as const, mediaType: "video" as const, ext };
      }
    }

    return { ok: false as const };
  };

  const probeVideoInfo = (inputPath: string): Promise<{ width: number; height: number; codec: string } | null> => {
    return new Promise((resolve) => {
      try {
        const fp = spawn("ffprobe", [
          "-v", "error",
          "-select_streams", "v:0",
          "-show_entries", "stream=width,height,codec_name:stream_tags=rotate:stream_side_data=rotation",
          "-of", "json",
          inputPath
        ]);
        const outChunks: Buffer[] = [];
        fp.stdout.on("data", (d: Buffer) => outChunks.push(d));
        fp.on("error", () => resolve(null));
        fp.on("close", (code) => {
          if (code !== 0) return resolve(null);
          try {
            const parsed = JSON.parse(Buffer.concat(outChunks).toString("utf-8"));
            const stream = parsed?.streams?.[0];
            if (!stream) return resolve(null);
            let width = Number(stream.width) || 0;
            let height = Number(stream.height) || 0;
            const tagRotate = Number(stream.tags?.rotate || 0);
            const sideRotate = Number(stream.side_data_list?.find((s: any) => s?.rotation !== undefined)?.rotation || 0);
            const rotation = Math.abs(tagRotate || sideRotate);
            if (rotation === 90 || rotation === 270) {
              const tmp = width;
              width = height;
              height = tmp;
            }
            resolve({ width, height, codec: String(stream.codec_name || "").toLowerCase() });
          } catch {
            resolve(null);
          }
        });
      } catch {
        resolve(null);
      }
    });
  };

  const transcodeVideoTo16x9 = (
    inputPath: string,
    outputPath: string,
    fitMode: "blur" | "crop"
  ): Promise<boolean> => {
    return new Promise((resolve) => {
      try {
        const filterComplex =
          fitMode === "crop"
            ? "[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,setsar=1,format=yuv420p[v]"
            : "[0:v]scale=320:180:force_original_aspect_ratio=increase,crop=320:180,boxblur=8:2,scale=1280:720:flags=bilinear[bg];[0:v]scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p[v]";

        const ff = spawn("ffmpeg", [
          "-i", inputPath,
          "-filter_complex", filterComplex,
          "-map", "[v]",
          "-map", "0:a?",
          "-c:v", "libx264",
          "-preset", "veryfast",
          "-crf", "24",
          "-pix_fmt", "yuv420p",
          "-c:a", "aac",
          "-b:a", "128k",
          "-movflags", "+faststart",
          "-y",
          outputPath
        ]);

        let settled = false;
        const killTimer = setTimeout(() => {
          if (!settled) {
            settled = true;
            try { ff.kill("SIGKILL"); } catch {}
            resolve(false);
          }
        }, 120000);

        ff.on("error", () => {
          clearTimeout(killTimer);
          if (!settled) {
            settled = true;
            resolve(false);
          }
        });

        ff.on("close", (code) => {
          clearTimeout(killTimer);
          if (!settled) {
            settled = true;
            resolve(code === 0 && fs.existsSync(outputPath) && fs.statSync(outputPath).size > 0);
          }
        });
      } catch {
        resolve(false);
      }
    });
  };

  const transcodeVideoKeepAspectToH264 = (
    inputPath: string,
    outputPath: string
  ): Promise<boolean> => {
    return new Promise((resolve) => {
      try {
        const ff = spawn("ffmpeg", [
          "-i", inputPath,
          "-vf", "scale='min(720,iw)':-2,setsar=1,format=yuv420p",
          "-c:v", "libx264",
          "-preset", "veryfast",
          "-crf", "24",
          "-pix_fmt", "yuv420p",
          "-c:a", "aac",
          "-b:a", "128k",
          "-movflags", "+faststart",
          "-y",
          outputPath
        ]);

        let settled = false;
        const killTimer = setTimeout(() => {
          if (!settled) {
            settled = true;
            try { ff.kill("SIGKILL"); } catch {}
            resolve(false);
          }
        }, 120000);

        ff.on("error", () => {
          clearTimeout(killTimer);
          if (!settled) {
            settled = true;
            resolve(false);
          }
        });

        ff.on("close", (code) => {
          clearTimeout(killTimer);
          if (!settled) {
            settled = true;
            resolve(code === 0 && fs.existsSync(outputPath) && fs.statSync(outputPath).size > 0);
          }
        });
      } catch {
        resolve(false);
      }
    });
  };

  // Public: get active ads sorted by order
  app.get("/api/ads", (_req, res) => {
    try {
      const ads = loadAds()
        .filter((ad) => ad.isActive)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      res.json({ success: true, ads });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "광고 목록을 불러오지 못했습니다." });
    }
  });

  // Public: get hero showcase video box config
  app.get("/api/hero-video", (_req, res) => {
    try {
      res.json({ success: true, video: loadHeroVideo() });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "영상 설정을 불러오지 못했습니다." });
    }
  });

  // Admin: update or clear hero showcase video box config
  app.post("/api/admin/hero-video", (req, res) => {
    try {
      if (!authorizeAdminRequest(req, res)) return;

      const prev = loadHeroVideo();
      const rawUrl = String(req.body?.mediaUrl || "").trim();
      const sanitizedUrl = rawUrl ? sanitizeAdUrl(rawUrl, true) : "";

      if (rawUrl && !sanitizedUrl) {
        return res.status(400).json({
          error: "올바른 이미지 또는 동영상 주소(https://... 또는 업로드된 파일)를 입력해 주세요."
        });
      }

      const requestedMediaType = req.body?.mediaType;
      let mediaType: HeroVideoConfig["mediaType"] = "none";
      if (sanitizedUrl) {
        if (extractYoutubeId(sanitizedUrl)) {
          mediaType = "youtube";
        } else if (requestedMediaType === "image" || isImageUrlOrExt(sanitizedUrl)) {
          mediaType = "image";
        } else {
          mediaType = "video";
        }
      }

      const nextVideo: HeroVideoConfig = {
        mediaType,
        mediaUrl: sanitizedUrl,
        title: String(req.body?.title || "").trim().slice(0, 60),
        updatedAt: new Date().toISOString()
      };

      if (!saveHeroVideo(nextVideo)) {
        return res.status(500).json({ error: "영상 설정 저장에 실패했습니다." });
      }

      if (prev.mediaUrl && prev.mediaUrl !== nextVideo.mediaUrl) {
        const ads = loadAds();
        deleteLocalAdMediaIfUnused(prev.mediaUrl, ads);
      }

      res.json({ success: true, video: nextVideo });
    } catch (err: any) {
      console.error("Failed to update hero video:", err);
      res.status(500).json({ error: err.message || "영상 저장 중 오류가 발생했습니다." });
    }
  });

  const getCurrentIconVersionFromManifest = (): string => {
    try {
      const manifestPath = path.join(process.cwd(), "public", "manifest.json");
      if (fs.existsSync(manifestPath)) {
        const raw = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
        const firstSrc = String(raw?.icons?.[0]?.src || "");
        const match = firstSrc.match(/\?v=([A-Za-z0-9_-]{1,32})/);
        if (match?.[1]) return match[1];
      }
    } catch {
      // ignore parse fallback
    }
    return "8";
  };

  const applyAppIconBuffer = async (sourceBuffer: Buffer, version: string) => {
    const { default: sharp } = await import("sharp");
    const publicDir = path.join(process.cwd(), "public");
    const distDir = path.join(process.cwd(), "dist");
    if (!fs.existsSync(publicDir)) {
      fs.mkdirSync(publicDir, { recursive: true });
    }

    const baseImage = sharp(sourceBuffer).rotate();
    const metadata = await baseImage.metadata();
    if (!metadata.width || !metadata.height) {
      throw new Error("유효한 이미지 파일이 아닙니다.");
    }

    const [
      appstore1024,
      icon512,
      icon192,
      apple180,
      favicon64,
      innerMaskable
    ] = await Promise.all([
      sharp(sourceBuffer)
        .rotate()
        .resize(1024, 1024, { fit: "cover", position: "centre" })
        .flatten({ background: "#070D19" })
        .png()
        .toBuffer(),
      sharp(sourceBuffer)
        .rotate()
        .resize(512, 512, { fit: "cover", position: "centre" })
        .png()
        .toBuffer(),
      sharp(sourceBuffer)
        .rotate()
        .resize(192, 192, { fit: "cover", position: "centre" })
        .png()
        .toBuffer(),
      sharp(sourceBuffer)
        .rotate()
        .resize(180, 180, { fit: "cover", position: "centre" })
        .flatten({ background: "#070D19" })
        .png()
        .toBuffer(),
      sharp(sourceBuffer)
        .rotate()
        .resize(64, 64, { fit: "cover", position: "centre" })
        .png()
        .toBuffer(),
      sharp(sourceBuffer)
        .rotate()
        .resize(396, 396, { fit: "cover", position: "centre" })
        .png()
        .toBuffer()
    ]);

    const maskable512 = await sharp({
      create: {
        width: 512,
        height: 512,
        channels: 4,
        background: { r: 7, g: 13, b: 25, alpha: 1 }
      }
    })
      .composite([{ input: innerMaskable, gravity: "center" }])
      .png()
      .toBuffer();

    const outputs: Record<string, Buffer> = {
      "appstore-1024x1024.png": appstore1024,
      "icon.png": icon512,
      "pwa-512x512.png": icon512,
      "icon-192.png": icon192,
      "pwa-192x192.png": icon192,
      "apple-touch-icon.png": apple180,
      "favicon.png": favicon64,
      "pwa-maskable-512x512.png": maskable512
    };

    for (const [filename, buf] of Object.entries(outputs)) {
      fs.writeFileSync(path.join(publicDir, filename), buf);
      if (fs.existsSync(distDir)) {
        fs.writeFileSync(path.join(distDir, filename), buf);
      }
    }

    const manifestPath = path.join(publicDir, "manifest.json");
    if (fs.existsSync(manifestPath)) {
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
        if (Array.isArray(manifest.icons)) {
          manifest.icons = manifest.icons.map((ic: any) => {
            if (typeof ic?.src === "string") {
              const basePath = ic.src.split("?")[0];
              return { ...ic, src: `${basePath}?v=${version}` };
            }
            return ic;
          });
        }
        const manifestStr = JSON.stringify(manifest, null, 2) + "\n";
        fs.writeFileSync(manifestPath, manifestStr, "utf-8");
        if (fs.existsSync(distDir)) {
          fs.writeFileSync(path.join(distDir, "manifest.json"), manifestStr, "utf-8");
        }
      } catch (manifestErr) {
        console.warn("Failed to bump manifest.json icon version:", manifestErr);
      }
    }

    const swPath = path.join(publicDir, "sw.js");
    if (fs.existsSync(swPath)) {
      try {
        let swContent = fs.readFileSync(swPath, "utf-8");
        swContent = swContent
          .replace(/const CACHE_NAME = ['"][^'"]+['"];/, `const CACHE_NAME = 'any1-cache-${version}';`)
          .replace(/(\/(?:manifest\.json|pwa-192x192\.png|pwa-512x512\.png|apple-touch-icon\.png))\?v=[A-Za-z0-9_-]+/g, `$1?v=${version}`);
        fs.writeFileSync(swPath, swContent, "utf-8");
        if (fs.existsSync(distDir)) {
          fs.writeFileSync(path.join(distDir, "sw.js"), swContent, "utf-8");
        }
      } catch (swErr) {
        console.warn("Failed to bump sw.js version:", swErr);
      }
    }
  };

  // Public: current icon cache-buster metadata
  app.get("/api/app-icon/meta", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      success: true,
      version: getCurrentIconVersionFromManifest()
    });
  });

  // Public: 1-click download of current app icon PNG as attachment
  app.get("/api/download/app-icon", (req, res) => {
    try {
      const requestedSize = String(req.query.size || "512").trim();
      const allowedFiles: Record<string, { file: string; downloadName: string }> = {
        "1024": { file: "appstore-1024x1024.png", downloadName: "any1-app-icon-1024.png" },
        "512": { file: "icon.png", downloadName: "any1-app-icon-512.png" },
        "192": { file: "icon-192.png", downloadName: "any1-app-icon-192.png" },
        "maskable": { file: "pwa-maskable-512x512.png", downloadName: "any1-app-icon-maskable-512.png" }
      };
      const entry = allowedFiles[requestedSize] || allowedFiles["512"];
      const filePath = path.join(process.cwd(), "public", entry.file);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ error: "아이콘 파일을 찾을 수 없습니다." });
      }
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Content-Disposition", `attachment; filename="${entry.downloadName}"`);
      res.setHeader("Cache-Control", "no-store");
      return res.sendFile(filePath);
    } catch (err: any) {
      res.status(500).json({ error: err.message || "아이콘 다운로드 처리 중 오류가 발생했습니다." });
    }
  });

  // Admin: replace or restore global app icon across PWA/favicon/store sizes
  app.post("/api/admin/app-icon", async (req, res) => {
    try {
      if (!authorizeAdminRequest(req, res)) return;

      const version = String(Date.now());
      const restoreDefault = req.body?.restoreDefault === true;

      if (restoreDefault) {
        const defaultIconPath = path.join(process.cwd(), "src", "assets", "images", "any1_flagship_icon_512.png");
        if (!fs.existsSync(defaultIconPath)) {
          return res.status(404).json({ error: "기본 별빛 아이콘 원본 파일을 찾을 수 없습니다." });
        }
        const buf = fs.readFileSync(defaultIconPath);
        await applyAppIconBuffer(buf, version);
        return res.json({
          success: true,
          version,
          iconUrl: `/icon.png?v=${version}`,
          message: "기본 별빛 골드 엠블럼 아이콘으로 복원되었습니다."
        });
      }

      const rawDataUrl = typeof req.body?.imageDataUrl === "string" ? req.body.imageDataUrl.trim() : "";
      const match = rawDataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i);
      if (!match) {
        return res.status(400).json({
          error: "PNG, JPG, WEBP, GIF 형식의 이미지 파일만 업로드할 수 있습니다."
        });
      }

      const base64Clean = match[2].replace(/\s+/g, "");
      const imgBuffer = Buffer.from(base64Clean, "base64");
      if (!imgBuffer.length || imgBuffer.length > 10 * 1024 * 1024) {
        return res.status(400).json({
          error: "이미지 용량은 10MB 이하만 업로드할 수 있습니다."
        });
      }

      await applyAppIconBuffer(imgBuffer, version);
      return res.json({
        success: true,
        version,
        iconUrl: `/icon.png?v=${version}`,
        message: "새 그림이 앱·웹사이트 전체 아이콘으로 저장 적용되었습니다."
      });
    } catch (err: any) {
      console.error("Failed to update app icon:", err);
      const isBadImage = /unsupported image|corrupt|invalid|vips/i.test(String(err?.message || ""));
      res.status(isBadImage ? 400 : 500).json({
        error: isBadImage ? "올바른 이미지 파일이 아닙니다. 다른 PNG/JPG 사진으로 시도해 주세요." : (err.message || "아이콘 저장에 실패했습니다.")
      });
    }
  });

  // Admin: list all ads (including hidden)
  app.post("/api/admin/ads/list", (req, res) => {
    try {
      if (!authorizeAdminRequest(req, res)) return;
      const ads = loadAds().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      res.json({ success: true, ads });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "광고 목록 조회 실패" });
    }
  });

  // Admin: chunked upload step 1 (keeps every HTTP request small to bypass proxy size limits)
  app.post(
    "/api/admin/ads/upload-chunk",
    express.raw({ type: "*/*", limit: "6mb" }),
    (req, res) => {
      try {
        if (!authorizeAdminRequest(req, res, String(req.headers["x-admin-password"] || ""))) return;

        const uploadId = String(req.headers["x-upload-id"] || "").replace(/[^a-zA-Z0-9_-]/g, "");
        const chunkIndex = Number(req.headers["x-chunk-index"]);
        if (!uploadId || !Number.isInteger(chunkIndex) || chunkIndex < 0) {
          return res.status(400).json({ error: "잘못된 업로드 조각 정보입니다." });
        }

        const buffer = req.body;
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
          return res.status(400).json({ error: "업로드 데이터가 비어 있습니다." });
        }

        if (!fs.existsSync(AD_UPLOADS_DIR)) {
          fs.mkdirSync(AD_UPLOADS_DIR, { recursive: true });
        }

        const tmpPath = path.join(AD_UPLOADS_DIR, `.tmp_${uploadId}`);
        if (chunkIndex === 0) {
          fs.writeFileSync(tmpPath, buffer);
        } else {
          fs.appendFileSync(tmpPath, buffer);
        }

        res.json({ success: true, chunkIndex, receivedBytes: buffer.length });
      } catch (err: any) {
        console.error("Chunk upload error:", err);
        res.status(500).json({ error: err.message || "조각 업로드 중 오류가 발생했습니다." });
      }
    }
  );

  // Admin: chunked upload step 2 (finalize file & auto-convert 9:16 portrait video to 16:9)
  app.post("/api/admin/ads/upload-complete", async (req, res) => {
    try {
      const { uploadId, fileName, fileType, fitMode } = req.body;
      if (!authorizeAdminRequest(req, res)) return;

      const safeUploadId = String(uploadId || "").replace(/[^a-zA-Z0-9_-]/g, "");
      const tmpPath = path.join(AD_UPLOADS_DIR, `.tmp_${safeUploadId}`);
      if (!safeUploadId || !fs.existsSync(tmpPath)) {
        return res.status(400).json({ error: "임시 업로드 파일을 찾을 수 없습니다. 다시 시도해 주세요." });
      }

      const rawFileName = String(fileName || "video.mp4");
      const detected = detectMediaFileType(rawFileName, String(fileType || ""));
      if (!detected.ok) {
        try { fs.unlinkSync(tmpPath); } catch {}
        return res.status(400).json({
          error: "지원하지 않는 파일 형식입니다. MP4/MOV/WEBM 동영상 또는 JPG/PNG 이미지를 올려주세요."
        });
      }

      const baseId = `ad_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      const rawFinalName = `${baseId}${detected.ext}`;
      const rawFinalPath = path.join(AD_UPLOADS_DIR, rawFinalName);
      fs.renameSync(tmpPath, rawFinalPath);

      let finalUrl = `/uploads/ads/${rawFinalName}`;
      let converted16x9 = false;
      const requestedFit: "blur" | "crop" | "original" =
        fitMode === "crop" || fitMode === "original" ? fitMode : "blur";

      if (detected.mediaType === "video") {
        const info = await probeVideoInfo(rawFinalPath);
        const isBrowserH264 = Boolean(
          info &&
          detected.ext === ".mp4" &&
          (info.codec === "h264" || info.codec === "avc1")
        );

        if (requestedFit === "original") {
          if (!isBrowserH264) {
            const outName = `${baseId}_h264.mp4`;
            const outPath = path.join(AD_UPLOADS_DIR, outName);
            const ok = await transcodeVideoKeepAspectToH264(rawFinalPath, outPath);
            if (ok) {
              try { fs.unlinkSync(rawFinalPath); } catch {}
              finalUrl = `/uploads/ads/${outName}`;
            }
          }
        } else {
          const aspect = info && info.height > 0 ? info.width / info.height : 0;
          const needsAspectOrCodecFix =
            !info ||
            aspect < 1.55 ||
            aspect > 2.0 ||
            !isBrowserH264;

          if (needsAspectOrCodecFix) {
            const outName = `${baseId}_16x9.mp4`;
            const outPath = path.join(AD_UPLOADS_DIR, outName);
            const ok = await transcodeVideoTo16x9(rawFinalPath, outPath, requestedFit);
            if (ok) {
              try { fs.unlinkSync(rawFinalPath); } catch {}
              finalUrl = `/uploads/ads/${outName}`;
              converted16x9 = true;
            }
          }
        }
      }

      const finalFilePath = path.join(AD_UPLOADS_DIR, path.basename(finalUrl));
      const finalSize = fs.existsSync(finalFilePath) ? fs.statSync(finalFilePath).size : 0;

      res.json({
        success: true,
        url: finalUrl,
        mediaType: detected.mediaType,
        fileName: rawFileName,
        size: finalSize,
        converted16x9,
        aspectMode:
          requestedFit === "original"
            ? "original"
            : requestedFit === "crop"
              ? "crop16x9"
              : "blur16x9"
      });
    } catch (err: any) {
      console.error("Upload complete error:", err);
      res.status(500).json({ error: err.message || "업로드 마무리 중 오류가 발생했습니다." });
    }
  });

  // Admin: direct single-request upload (kept for small files / compatibility)
  app.post(
    "/api/admin/ads/upload",
    express.raw({ type: "*/*", limit: "30mb" }),
    (req, res) => {
      try {
        if (!authorizeAdminRequest(req, res, String(req.headers["x-admin-password"] || ""))) return;

        const buffer = req.body;
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
          return res.status(400).json({ error: "업로드된 파일 데이터가 비어 있습니다." });
        }

        let rawFileName = "media.mp4";
        try {
          rawFileName = decodeURIComponent(String(req.headers["x-file-name"] || "media.mp4"));
        } catch {
          rawFileName = String(req.headers["x-file-name"] || "media.mp4");
        }

        const detected = detectMediaFileType(rawFileName, String(req.headers["x-file-type"] || ""));
        if (!detected.ok) {
          return res.status(400).json({
            error: "지원하지 않는 파일 형식입니다. MP4/MOV/WEBM 동영상 또는 JPG/PNG 이미지를 올려주세요."
          });
        }

        if (!fs.existsSync(AD_UPLOADS_DIR)) {
          fs.mkdirSync(AD_UPLOADS_DIR, { recursive: true });
        }

        const safeFileName = `ad_${Date.now()}_${Math.random().toString(36).substring(2, 8)}${detected.ext}`;
        const destPath = path.join(AD_UPLOADS_DIR, safeFileName);
        fs.writeFileSync(destPath, buffer);

        res.json({
          success: true,
          url: `/uploads/ads/${safeFileName}`,
          mediaType: detected.mediaType,
          fileName: rawFileName,
          size: buffer.length
        });
      } catch (err: any) {
        console.error("Ad media upload error:", err);
        res.status(500).json({ error: err.message || "파일 업로드 중 오류가 발생했습니다." });
      }
    }
  );

  // Admin: create a new ad item
  app.post("/api/admin/ads", (req, res) => {
    try {
      const { ad } = req.body;
      if (!authorizeAdminRequest(req, res)) return;

      const title = String(ad?.title || "").trim();
      const description = String(ad?.description || "").trim();
      const rawMediaUrl = sanitizeAdUrl(ad?.mediaUrl, true);
      if (!title && !description && !rawMediaUrl) {
        return res.status(400).json({ error: "광고 문구나 동영상(이미지) 중 최소 1개 이상 입력해 주세요." });
      }

      let mediaType: AdItem["mediaType"] =
        ad?.mediaType === "video" || ad?.mediaType === "youtube" || ad?.mediaType === "image" || ad?.mediaType === "text"
          ? ad.mediaType
          : "text";

      if (rawMediaUrl) {
        const ytId = extractYoutubeId(rawMediaUrl);
        if (ytId) {
          mediaType = "youtube";
        } else if (mediaType === "text") {
          mediaType = /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(rawMediaUrl) ? "image" : "video";
        }
      } else {
        mediaType = "text";
      }

      const allowedColors: AdItem["accentColor"][] = ["lime", "cyan", "amber", "rose"];
      const accentColor: AdItem["accentColor"] = allowedColors.includes(ad?.accentColor)
        ? ad.accentColor
        : "lime";
      const allowedAspects: NonNullable<AdItem["aspectMode"]>[] = ["blur16x9", "crop16x9", "original"];
      const aspectMode: NonNullable<AdItem["aspectMode"]> = allowedAspects.includes(ad?.aspectMode)
        ? ad.aspectMode
        : "blur16x9";

      const ads = loadAds();
      const nowIso = new Date().toISOString();
      const newAd: AdItem = {
        id: `AD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
        badge: String(ad?.badge || "추천 홍보").trim().slice(0, 20) || "추천 홍보",
        title: title.slice(0, 120),
        description: description.slice(0, 600),
        tickerText: String(ad?.tickerText || "").trim().slice(0, 200),
        mediaType,
        mediaUrl: rawMediaUrl,
        linkUrl: sanitizeAdUrl(ad?.linkUrl, false),
        linkLabel: String(ad?.linkLabel || "자세히 보기").trim().slice(0, 30) || "자세히 보기",
        accentColor,
        aspectMode,
        isActive: ad?.isActive !== false,
        order: 0,
        createdAt: nowIso,
        updatedAt: nowIso
      };

      const nextAds = [newAd, ...ads].map((item, idx) => ({ ...item, order: idx }));
      saveAds(nextAds);

      res.json({ success: true, ad: newAd, ads: nextAds });
    } catch (err: any) {
      console.error("Create ad error:", err);
      res.status(500).json({ error: err.message || "광고 등록 중 오류가 발생했습니다." });
    }
  });

  // Admin: update existing ad item
  app.put("/api/admin/ads/:id", (req, res) => {
    try {
      const { ad } = req.body;
      if (!authorizeAdminRequest(req, res)) return;

      const ads = loadAds();
      const idx = ads.findIndex((item) => item.id === req.params.id);
      if (idx === -1) {
        return res.status(404).json({ error: "수정할 광고를 찾을 수 없습니다." });
      }

      const prev = ads[idx];
      const nextMediaUrl =
        ad?.mediaUrl !== undefined ? sanitizeAdUrl(ad.mediaUrl, true) : prev.mediaUrl;

      let nextMediaType: AdItem["mediaType"] =
        ad?.mediaType === "video" || ad?.mediaType === "youtube" || ad?.mediaType === "image" || ad?.mediaType === "text"
          ? ad.mediaType
          : prev.mediaType;

      if (nextMediaUrl) {
        if (extractYoutubeId(nextMediaUrl)) {
          nextMediaType = "youtube";
        } else if (nextMediaType === "text") {
          nextMediaType = /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(nextMediaUrl) ? "image" : "video";
        }
      } else {
        nextMediaType = "text";
      }

      const allowedColors: AdItem["accentColor"][] = ["lime", "cyan", "amber", "rose"];
      const accentColor: AdItem["accentColor"] = allowedColors.includes(ad?.accentColor)
        ? ad.accentColor
        : prev.accentColor;
      const allowedAspects: NonNullable<AdItem["aspectMode"]>[] = ["blur16x9", "crop16x9", "original"];
      const aspectMode: NonNullable<AdItem["aspectMode"]> = allowedAspects.includes(ad?.aspectMode)
        ? ad.aspectMode
        : (prev.aspectMode || "blur16x9");

      const updated: AdItem = {
        ...prev,
        badge: ad?.badge !== undefined ? (String(ad.badge).trim().slice(0, 20) || "추천 홍보") : prev.badge,
        title: ad?.title !== undefined ? String(ad.title).trim().slice(0, 120) : prev.title,
        description: ad?.description !== undefined ? String(ad.description).trim().slice(0, 600) : prev.description,
        tickerText: ad?.tickerText !== undefined ? String(ad.tickerText).trim().slice(0, 200) : prev.tickerText,
        mediaType: nextMediaType,
        mediaUrl: nextMediaUrl,
        linkUrl: ad?.linkUrl !== undefined ? sanitizeAdUrl(ad.linkUrl, false) : prev.linkUrl,
        linkLabel: ad?.linkLabel !== undefined ? (String(ad.linkLabel).trim().slice(0, 30) || "자세히 보기") : prev.linkLabel,
        accentColor,
        aspectMode,
        isActive: typeof ad?.isActive === "boolean" ? ad.isActive : prev.isActive,
        updatedAt: new Date().toISOString()
      };

      const nextAds = [...ads];
      nextAds[idx] = updated;
      saveAds(nextAds);

      if (prev.mediaUrl && prev.mediaUrl !== updated.mediaUrl) {
        deleteLocalAdMediaIfUnused(prev.mediaUrl, nextAds);
      }

      res.json({ success: true, ad: updated, ads: nextAds });
    } catch (err: any) {
      console.error("Update ad error:", err);
      res.status(500).json({ error: err.message || "광고 수정 중 오류가 발생했습니다." });
    }
  });

  // Admin: reorder ads
  app.post("/api/admin/ads/reorder", (req, res) => {
    try {
      const { orderedIds } = req.body;
      if (!authorizeAdminRequest(req, res)) return;
      if (!Array.isArray(orderedIds)) {
        return res.status(400).json({ error: "잘못된 순서 데이터입니다." });
      }

      const ads = loadAds();
      const map = new Map(ads.map((a) => [a.id, a]));
      const reordered: AdItem[] = [];
      for (const id of orderedIds) {
        const found = map.get(String(id));
        if (found) {
          reordered.push({ ...found, order: reordered.length });
          map.delete(String(id));
        }
      }
      for (const remaining of map.values()) {
        reordered.push({ ...remaining, order: reordered.length });
      }

      saveAds(reordered);
      res.json({ success: true, ads: reordered });
    } catch (err: any) {
      res.status(500).json({ error: err.message || "순서 변경 실패" });
    }
  });

  // Admin: delete ad item
  app.delete("/api/admin/ads/:id", (req, res) => {
    try {
      const password = String(req.body?.password || req.headers["x-admin-password"] || "");
      if (!authorizeAdminRequest(req, res, password)) return;

      const ads = loadAds();
      const target = ads.find((item) => item.id === req.params.id);
      if (!target) {
        return res.status(404).json({ error: "삭제할 광고를 찾을 수 없습니다." });
      }

      const nextAds = ads
        .filter((item) => item.id !== req.params.id)
        .map((item, idx) => ({ ...item, order: idx }));
      saveAds(nextAds);
      deleteLocalAdMediaIfUnused(target.mediaUrl, nextAds);

      res.json({ success: true, ads: nextAds });
    } catch (err: any) {
      console.error("Delete ad error:", err);
      res.status(500).json({ error: err.message || "광고 삭제 중 오류가 발생했습니다." });
    }
  });

  // Track page view or feature selection
  app.post("/api/admin/track-visit", async (req, res) => {
    try {
      const { country, regionName, city, userAgent, referrer, featureAccess, visitorId, isSiteEntry, isInternal } =
        req.body || {};

      const clientIp = resolveVisitorIp(req);
      const finalIp = String(
        clientIp || req.headers["x-forwarded-for"] || req.socket.remoteAddress || req.ip || "Unknown"
      ).slice(0, 80);
      const safeUa = String(userAgent || req.headers["user-agent"] || "Unknown").slice(0, 300);
      const safeFeature = String(featureAccess || "Dashboard Home").slice(0, 140);
      const safeReferrer = String(referrer || "Direct").slice(0, 200);
      const siteEntryFlag =
        Boolean(isSiteEntry) ||
        safeFeature.includes("최초 방문") ||
        safeFeature === "Dashboard Home";
      const cfCountry = String(req.headers["cf-ipcountry"] || "").trim().toUpperCase();

      // 관리자·점검(사장님·사과·#admin 화면·점검 프로그램)과 봇 UA는 기존처럼 고객 집계에서 뺍니다.
      let verdict = classifyVisitInternal({
        userAgent: safeUa,
        isInternalFlag: isInternal,
        internalAuditHeader: req.headers["x-internal-audit"]
      });
      let lookedUpGeo: GeoLocation | null = null;
      let countryCode = cfCountry;

      if (!verdict.internal) {
        // ① 같은 IP에서 3분 안에 서로 다른 방문자로 '최초 방문'이 반복되면 자동 반복 접속으로 봅니다.
        let repeatEntry = false;
        if (siteEntryFlag && countryCode !== "KR" && finalIp && finalIp !== "Unknown") {
          const identity =
            typeof visitorId === "string" && visitorId.trim().length >= 6
              ? `vid:${visitorId.trim()}`
              : `ipua:${finalIp}|${safeUa}`;
          repeatEntry = noteEntryVisitorForPattern(finalIp, identity);
        }

        // ② 해외 데이터센터(호스팅)에서 브라우저인 척 들어오는 자동 접속도 내부로 분류합니다.
        //    국내(KR) 접속은 건드리지 않아 실제 손님·검색 유입을 막지 않습니다.
        let hosting: boolean | null = null;
        if (countryCode !== "KR") {
          const dc = await detectDatacenterAccess(finalIp, cfCountry);
          hosting = dc.datacenter;
          lookedUpGeo = dc.geo;
          if (!countryCode && dc.geo?.countryCode) countryCode = dc.geo.countryCode;
        }

        verdict = classifyVisitInternal({
          userAgent: safeUa,
          countryCode,
          hosting,
          repeatEntry
        });
      }
      const internalFlag = verdict.internal;

      // The browser does not send a location, so resolve whatever is missing from the IP.
      const providedCountry = cleanGeoField(country);
      const providedRegion = cleanGeoField(regionName);
      const providedCity = cleanGeoField(city);
      // Last-resort country from Cloudflare before the geolocation lookup returns.
      const headerCountry = geoCountryNameFromCode(cfCountry);
      const lookedUpCountry = cleanGeoField(lookedUpGeo?.country);
      const lookedUpRegion = cleanGeoField(lookedUpGeo?.regionName);
      const lookedUpCity = cleanGeoField(lookedUpGeo?.city);

      const newVisit = {
        id: Math.random().toString(36).substring(2, 11),
        timestamp: new Date().toISOString(),
        ip: finalIp,
        country: providedCountry || lookedUpCountry || headerCountry || "Unknown",
        regionName: providedRegion || lookedUpRegion || "Unknown",
        city: providedCity || lookedUpCity || "Unknown",
        userAgent: safeUa,
        referrer: safeReferrer,
        featureAccess: safeFeature,
        isInternal: internalFlag,
        ...(verdict.reason ? { internalReason: verdict.reason } : {})
      };

      saveVisit(newVisit);
      recordVisitorCounterEvent({
        visitorId: typeof visitorId === "string" ? visitorId : undefined,
        ip: finalIp,
        userAgent: safeUa,
        isSiteEntry: siteEntryFlag,
        isInternal: internalFlag
      });
      res.json({ success: true });

      if ((!providedCountry || !providedRegion || !providedCity) && !lookedUpGeo && clientIp) {
        enrichVisitGeoInBackground(newVisit.id, clientIp);
      }
    } catch (err: any) {
      console.error("Failed to track visit:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // Admin auth status (never leaks password or hash)
  app.get("/api/admin/auth-status", (_req, res) => {
    const status = getAdminAuthStatus();
    res.json({
      configured: status.configured,
      needsSetup: !status.configured,
      source: status.source,
      lockedByEnv: status.source === "env"
    });
  });

  // One-time initial admin password claim (only when neither env nor file is configured)
  app.post("/api/admin/setup-password", (req, res) => {
    try {
      const status = getAdminAuthStatus();
      if (status.configured) {
        return res.status(409).json({
          error: "이미 관리자 비밀번호가 설정되어 있습니다. 기존 비밀번호로 로그인해 주세요."
        });
      }

      const newPassword = String(req.body?.newPassword || "").trim();
      if (newPassword.length < 6) {
        return res.status(400).json({ error: "보안을 위해 비밀번호는 최소 6자 이상으로 입력해 주세요." });
      }

      const ok = saveAdminPasswordHash(newPassword);
      if (!ok) {
        return res.status(500).json({ error: "초기 비밀번호 저장에 실패했습니다." });
      }

      clearAdminAuthFailure(req);
      const token = issueAdminSessionToken();
      const requestIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || req.ip;
      const finalIp = Array.isArray(requestIp) ? requestIp[0] : requestIp;
      saveVisit({
        id: Math.random().toString(36).substring(2, 11),
        timestamp: new Date().toISOString(),
        ip: finalIp,
        country: "API Node",
        regionName: "Engine Core",
        city: "Security Setup",
        userAgent: req.headers["user-agent"] || "Unknown",
        referrer: "Admin Control Center",
        featureAccess: "초기 관리자 비밀번호 등록 완료"
      });

      res.json({
        success: true,
        token,
        source: "file",
        message: "초기 관리자 비밀번호가 안전하게 암호화되어 등록되었습니다."
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get visits & visitor summary with password or session authorization
  app.post("/api/admin/visits", (req, res) => {
    try {
      if (!authorizeAdminRequest(req, res)) return;
      const token = extractBearerToken(req) || issueAdminSessionToken();
      const authStatus = getAdminAuthStatus();
      const visits = loadVisits();
      const visitorSummary = getVisitorSummary();
      res.json({
        success: true,
        visits,
        visitorSummary,
        token,
        authSource: authStatus.source,
        lockedByEnv: authStatus.source === "env"
      });
    } catch (err: any) {
      console.error("Failed to fetch visits:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // Lightweight admin password check for private sections
  app.post("/api/admin/verify", (req, res) => {
    try {
      if (!authorizeAdminRequest(req, res)) return;
      const token = extractBearerToken(req) || issueAdminSessionToken();
      const authStatus = getAdminAuthStatus();
      res.json({
        success: true,
        token,
        authSource: authStatus.source,
        lockedByEnv: authStatus.source === "env"
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/admin/logout", (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      revokeAdminSessionToken(token);
    }
    res.json({ success: true });
  });

  // Change admin password
  app.post("/api/admin/change-password", (req, res) => {
    try {
      const { currentPassword, newPassword } = req.body || {};
      const status = getAdminAuthStatus();

      if (status.source === "env") {
        return res.status(400).json({
          error:
            "현재 서버 환경변수(ADMIN_PASSWORD)로 영구 잠금되어 있습니다. 변경하려면 Render 또는 AI Studio Secrets에서 ADMIN_PASSWORD 값을 수정해 주세요."
        });
      }

      if (!authorizeAdminRequest(req, res, currentPassword)) return;

      const trimmedNew = String(newPassword || "").trim();
      if (trimmedNew.length < 6) {
        return res.status(400).json({ error: "보안을 위해 새 비밀번호는 최소 6자 이상이어야 합니다." });
      }

      const success = saveAdminPasswordHash(trimmedNew);
      if (success) {
        revokeAllAdminSessions();
        const token = issueAdminSessionToken();
        const requestIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || req.ip;
        const finalIp = Array.isArray(requestIp) ? requestIp[0] : requestIp;
        saveVisit({
          id: Math.random().toString(36).substring(2, 11),
          timestamp: new Date().toISOString(),
          ip: finalIp,
          country: "API Node",
          regionName: "Engine Core",
          city: "Security Change",
          userAgent: req.headers["user-agent"] || "Unknown",
          referrer: "Admin Control Center",
          featureAccess: "관리자 보안 비밀번호 변경 완료"
        });

        res.json({
          success: true,
          token,
          message: "비밀번호가 암호화되어 성공적으로 변경되었습니다."
        });
      } else {
        res.status(500).json({ error: "비밀번호 변경 정보를 저장하는 데 실패했습니다." });
      }
    } catch (err: any) {
      console.error("Failed to change admin password:", err);
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/admin/ai-config", (req, res) => {
    if (!authorizeAdminRequest(req, res)) return;
    const key = getStoredAdminGeminiKey();
    res.json({
      success: true,
      configured: Boolean(key),
      maskedKey: key ? `${key.slice(0, 6)}••••${key.slice(-4)}` : ""
    });
  });

  app.post("/api/admin/ai-config", (req, res) => {
    if (!authorizeAdminRequest(req, res)) return;
    const rawKey = typeof req.body?.apiKey === "string" ? req.body.apiKey.trim() : "";
    if (rawKey && !/^AIza[0-9A-Za-z_-]{20,}$/.test(rawKey)) {
      return res.status(400).json({ error: '유효한 Gemini API 키("AIza..." 25자 이상)를 입력해 주세요.' });
    }
    const ok = saveAdminGeminiKey(rawKey);
    if (!ok) {
      return res.status(500).json({ error: "API 키 저장에 실패했습니다." });
    }
    res.json({
      success: true,
      configured: Boolean(rawKey),
      maskedKey: rawKey ? `${rawKey.slice(0, 6)}••••${rawKey.slice(-4)}` : ""
    });
  });

  app.get("/api/admin/quota-config", (req, res) => {
    if (!authorizeAdminRequest(req, res)) return;
    const config = getAiQuotaConfig();
    const usage = loadDailyQuotaState();
    res.json({
      success: true,
      config,
      defaults: DEFAULT_QUOTA_CONFIG,
      usage: {
        dateKey: usage.dateKey,
        globalCount: usage.globalCount,
        uniqueIpCount: Object.keys(usage.ipFreeCounts).length,
        activeMemberCount: Object.keys(usage.memberOrderCounts).length
      }
    });
  });

  app.post("/api/admin/quota-config", (req, res) => {
    if (!authorizeAdminRequest(req, res)) return;
    const { dailyIpFreeLimit, dailyMemberLimit, dailyGlobalAiLimit } = req.body || {};
    const saved = saveAiQuotaConfig({ dailyIpFreeLimit, dailyMemberLimit, dailyGlobalAiLimit });
    if (!saved) {
      return res.status(500).json({ error: "한도 설정 저장에 실패했습니다." });
    }
    const usage = loadDailyQuotaState();
    res.json({
      success: true,
      config: saved,
      usage: {
        dateKey: usage.dateKey,
        globalCount: usage.globalCount,
        uniqueIpCount: Object.keys(usage.ipFreeCounts).length,
        activeMemberCount: Object.keys(usage.memberOrderCounts).length
      }
    });
  });

  // 실시간 서버 메모리(RAM) · 트래픽(대역폭) 사용량 (#admin 화면 카드)
  // Render 무료 플랜 한도(메모리 512MB · 대역폭 월 5GB) 대비 지금 쓰는 양을 돌려줍니다.
  app.get("/api/admin/usage", (req, res) => {
    if (!authorizeAdminRequest(req, res)) return;
    res.setHeader("Cache-Control", "no-store");
    res.json(usageTracker.snapshot());
  });

  // =========================================================================
  // PUBLIC & ADMIN PAYMENT / ORDER ENDPOINTS
  // =========================================================================

  // Public payment config (no secret keys exposed)
  app.get("/api/payments/public-config", (_req, res) => {
    const cfg = getPaymentConfig();
    const allPlans = Object.values(PLAN_CATALOG);
    res.json({
      success: true,
      plans: allPlans.filter((p) => p.category === "tester"),
      sitePlans: allPlans.filter((p) => p.category === "site"),
      config: {
        bankName: cfg.bankName,
        accountNumber: cfg.accountNumber,
        accountHolder: cfg.accountHolder,
        remittanceUrl: sanitizeHttpUrl(cfg.remittanceUrl),
        cardPaymentUrl: sanitizeHttpUrl(cfg.cardPaymentUrl),
        contactInfo: cfg.contactInfo,
        paymentNotice: cfg.paymentNotice,
        tossClientKey: cfg.tossClientKey,
        tossEnabled: Boolean(cfg.tossClientKey && cfg.tossSecretKey)
      }
    });
  });

  // Create new order (server-authoritative plan price)
  app.post("/api/orders", (req, res) => {
    try {
      const { planId, appName, packageName, depositorName, contact, email, paymentMethod, note } = req.body;
      const plan = PLAN_CATALOG[planId];
      if (!plan) {
        return res.status(400).json({ error: "유효하지 않은 요금제입니다." });
      }
      if (plan.category === "tester" && (!appName || !String(appName).trim())) {
        return res.status(400).json({ error: "앱 이름을 입력해 주세요." });
      }
      if (!depositorName || !String(depositorName).trim()) {
        return res.status(400).json({ error: "입금자명(신청자명)을 입력해 주세요." });
      }
      if (!contact || !String(contact).trim()) {
        return res.status(400).json({ error: "연락처(전화번호 또는 카톡 ID)를 입력해 주세요." });
      }
      if (!email || !String(email).trim()) {
        return res.status(400).json({ error: "이메일 주소를 입력해 주세요." });
      }

      const validMethod: OrderRecord['paymentMethod'] =
        paymentMethod === 'remittance_link' ||
        paymentMethod === 'toss_pg' ||
        paymentMethod === 'card_link' ||
        paymentMethod === 'card_request'
          ? paymentMethod
          : 'bank_transfer';

      const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const randTag = Math.random().toString(36).substring(2, 8).toUpperCase();
      const nowIso = new Date().toISOString();

      const resolvedAppName =
        plan.category === "site"
          ? String(appName || "ANY1 AI 유료 이용권").trim()
          : String(appName).trim();
      const resolvedSubInfo =
        plan.category === "site"
          ? String(note || "").trim().slice(0, 200)
          : String(packageName || "").trim();

      const newOrder: OrderRecord = {
        id: `ORD-${dateTag}-${randTag}`,
        planId: plan.id,
        planName: plan.name,
        amount: plan.price,
        appName: resolvedAppName,
        packageName: resolvedSubInfo,
        depositorName: String(depositorName).trim().slice(0, 80),
        contact: String(contact).trim().slice(0, 80),
        email: String(email).trim().slice(0, 120),
        paymentMethod: validMethod,
        status: "pending",
        createdAt: nowIso,
        updatedAt: nowIso
      };

      const orders = loadOrders();
      orders.unshift(newOrder);
      saveOrders(orders);

      const requestIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || req.ip;
      const finalIp = Array.isArray(requestIp) ? requestIp[0] : requestIp;
      saveVisit({
        id: Math.random().toString(36).substring(2, 11),
        timestamp: nowIso,
        ip: finalIp,
        country: "Order Node",
        regionName: "Checkout",
        city: `${plan.price.toLocaleString()}원`,
        userAgent: req.headers['user-agent'] || "Unknown",
        referrer: plan.category === "site" ? "ANY1 AI Site Membership" : "TesterMatchHub Pricing",
        featureAccess: `유료 결제 접수 [${newOrder.id}] (${plan.name})`
      });

      res.json({ success: true, order: newOrder });
    } catch (err: any) {
      console.error("Failed to create order:", err);
      res.status(500).json({ error: err.message || "주문 접수 중 오류가 발생했습니다." });
    }
  });

  // Customer order lookup by orderId or email
  app.get("/api/orders/lookup", (req, res) => {
    try {
      const orderId = String(req.query.orderId || "").trim().toUpperCase();
      const email = String(req.query.email || "").trim().toLowerCase();

      if (!orderId && !email) {
        return res.status(400).json({ error: "주문번호 또는 이메일을 입력해 주세요." });
      }

      const orders = loadOrders();
      const matched = orders.filter((o) => {
        if (orderId && o.id.toUpperCase() === orderId) return true;
        if (email && o.email.toLowerCase() === email) return true;
        return false;
      }).map((o) => ({
        id: o.id,
        planId: o.planId,
        planName: o.planName,
        amount: o.amount,
        appName: o.appName,
        packageName: o.packageName,
        depositorName: o.depositorName,
        paymentMethod: o.paymentMethod,
        status: o.status,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
        adminNote: o.adminNote
      }));

      res.json({ success: true, orders: matched });
    } catch (err: any) {
      console.error("Order lookup error:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // Toss Payments server-side confirmation endpoint
  app.post("/api/payments/toss-confirm", async (req, res) => {
    try {
      const { paymentKey, orderId, amount } = req.body;
      const cfg = getPaymentConfig();
      if (!cfg.tossSecretKey) {
        return res.status(400).json({ error: "토스페이먼츠 시크릿 키가 설정되지 않았습니다." });
      }
      if (!paymentKey || !orderId || !amount) {
        return res.status(400).json({ error: "결제 승인 필수 값이 누락되었습니다." });
      }

      const orders = loadOrders();
      const idx = orders.findIndex((o) => o.id === orderId);
      if (idx === -1) {
        return res.status(404).json({ error: "일치하는 주문 내역을 찾을 수 없습니다." });
      }
      if (orders[idx].amount !== Number(amount)) {
        return res.status(400).json({ error: "결제 금액이 주문 금액과 일치하지 않습니다." });
      }

      const encryptedSecretKey = "Basic " + Buffer.from(cfg.tossSecretKey + ":").toString("base64");
      const tossResponse = await fetch("https://api.tosspayments.com/v1/payments/confirm", {
        method: "POST",
        headers: {
          Authorization: encryptedSecretKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          paymentKey,
          orderId,
          amount: Number(amount)
        })
      });

      const tossData: any = await tossResponse.json();
      if (!tossResponse.ok) {
        return res.status(400).json({ error: tossData.message || "토스페이먼츠 결제 승인에 실패했습니다." });
      }

      const nowIso = new Date().toISOString();
      orders[idx] = {
        ...orders[idx],
        status: "paid",
        paymentMethod: "toss_pg",
        paymentKey,
        approvedAt: tossData.approvedAt || nowIso,
        updatedAt: nowIso
      };
      saveOrders(orders);

      res.json({ success: true, order: orders[idx] });
    } catch (err: any) {
      console.error("Toss confirm error:", err);
      res.status(500).json({ error: err.message || "PG 결제 승인 오류" });
    }
  });

  // Admin: fetch orders & payment config
  app.post("/api/admin/orders", (req, res) => {
    try {
      if (!authorizeAdminRequest(req, res)) return;

      const orders = loadOrders();
      const cfg = getPaymentConfig();

      const totalConfirmedRevenue = orders
        .filter((o) => o.status === "paid" || o.status === "completed")
        .reduce((acc, o) => acc + (Number(o.amount) || 0), 0);
      const pendingCount = orders.filter((o) => o.status === "pending").length;
      const paidCount = orders.filter((o) => o.status === "paid" || o.status === "completed").length;

      res.json({
        success: true,
        orders,
        paymentConfig: {
          ...cfg,
          tossSecretKey: cfg.tossSecretKey ? "********" : ""
        },
        stats: {
          totalConfirmedRevenue,
          pendingCount,
          paidCount,
          totalCount: orders.length
        }
      });
    } catch (err: any) {
      console.error("Failed to fetch admin orders:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // Admin: update order status
  app.post("/api/admin/orders/:id/status", (req, res) => {
    try {
      const { status, adminNote } = req.body;
      if (!authorizeAdminRequest(req, res)) return;
      const allowed: OrderRecord['status'][] = ["pending", "paid", "completed", "cancelled"];
      if (!allowed.includes(status)) {
        return res.status(400).json({ error: "유효하지 않은 상태 값입니다." });
      }

      const orders = loadOrders();
      const idx = orders.findIndex((o) => o.id === req.params.id);
      if (idx === -1) {
        return res.status(404).json({ error: "주문을 찾을 수 없습니다." });
      }

      orders[idx] = {
        ...orders[idx],
        status,
        adminNote: typeof adminNote === "string" ? adminNote.trim() : orders[idx].adminNote,
        updatedAt: new Date().toISOString()
      };
      saveOrders(orders);

      res.json({ success: true, order: orders[idx] });
    } catch (err: any) {
      console.error("Failed to update order status:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // Public settlement info (bank account / contact) shown in the site footer
  app.get("/api/payment-config", (_req, res) => {
    try {
      const cfg = getPaymentConfig();
      res.json({
        success: true,
        paymentConfig: {
          bankName: cfg.bankName,
          accountNumber: cfg.accountNumber,
          accountHolder: cfg.accountHolder,
          contactInfo: cfg.contactInfo,
          paymentNotice: cfg.paymentNotice
        }
      });
    } catch (err: any) {
      console.error("Failed to read public payment config:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // Admin: save settlement / payment configuration
  app.post("/api/admin/payment-config", (req, res) => {
    try {
      const { config } = req.body;
      if (!authorizeAdminRequest(req, res)) return;

      const prev = getPaymentConfig();
      const nextSecret =
        config?.tossSecretKey && config.tossSecretKey !== "********"
          ? String(config.tossSecretKey).trim()
          : prev.tossSecretKey;

      const saved = savePaymentConfig({
        bankName: config?.bankName ?? prev.bankName,
        accountNumber: config?.accountNumber ?? prev.accountNumber,
        accountHolder: config?.accountHolder ?? prev.accountHolder,
        remittanceUrl: config?.remittanceUrl ?? prev.remittanceUrl,
        cardPaymentUrl: config?.cardPaymentUrl ?? prev.cardPaymentUrl,
        contactInfo: config?.contactInfo ?? prev.contactInfo,
        paymentNotice: config?.paymentNotice ?? prev.paymentNotice,
        tossClientKey: config?.tossClientKey ?? prev.tossClientKey,
        tossSecretKey: nextSecret
      });

      if (!saved) {
        return res.status(500).json({ error: "결제 설정 저장에 실패했습니다." });
      }

      const updated = getPaymentConfig();
      res.json({
        success: true,
        paymentConfig: {
          ...updated,
          tossSecretKey: updated.tossSecretKey ? "********" : ""
        }
      });
    } catch (err: any) {
      console.error("Failed to save payment config:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // Visitor trial quota & paid pass verification endpoints
  app.get("/api/membership/status", (req, res) => {
    const adminHeader = String(req.headers["x-any1-admin-pass"] || "");
    const bearerHeader = extractBearerToken(req);
    const isAdmin = Boolean(
      (bearerHeader && verifyAdminSessionToken(bearerHeader)) ||
      (adminHeader && verifyAdminPassword(adminHeader))
    );

    if (isAdmin) {
      return res.json({
        success: true,
        isAdmin: true,
        hasWebDevPass: true,
        freeTrialLimit: FREE_TRIAL_LIMIT,
        freeUsed: 0,
        freeRemaining: 9999,
        membership: {
          active: true,
          orderId: "ADMIN-FREE-PASS",
          planId: "admin-free",
          planName: "관리자 무제한 프리 패스",
          expiresAt: "2099-12-31T23:59:59.000Z"
        }
      });
    }

    const { trial } = getEffectiveTrialStatus(req);
    const orderId = String(req.query.orderId || req.headers["x-any1-membership-order"] || "").trim();
    let membership = null;
    if (orderId) {
      const verified = verifySiteMembershipPass({ orderId });
      if (verified.status === "active" && verified.membership) {
        membership = verified.membership;
      }
    }
    res.json({
      success: true,
      isAdmin: false,
      ...trial,
      membership,
      hasWebDevPass: hasWebDevEntitlement(membership)
    });
  });

  app.post("/api/membership/activate", (req, res) => {
    const orderId = String(req.body?.orderId || "").trim();
    const email = String(req.body?.email || "").trim();
    if (!orderId && !email) {
      return res.status(400).json({ error: "주문번호(ORD-...) 또는 결제 시 입력한 이메일을 입력해 주세요." });
    }

    const result = verifySiteMembershipPass({ orderId, email });
    if (result.status === "active" && result.membership) {
      return res.json({
        success: true,
        active: true,
        membership: result.membership
      });
    }
    if (result.status === "pending" && result.order) {
      return res.json({
        success: false,
        pending: true,
        orderId: result.order.id,
        planName: result.order.planName,
        error: "입금 확인 대기 중인 주문입니다. 관리자가 입금을 확인하면 즉시 유료 이용권이 활성화됩니다."
      });
    }
    if (result.status === "expired") {
      return res.status(400).json({ error: "유료 이용권 사용 기간이 만료되었습니다. 새 이용권을 결제해 주세요." });
    }
    if (result.status === "cancelled") {
      return res.status(400).json({ error: "취소된 주문입니다. 다시 결제 신청해 주세요." });
    }
    return res.status(404).json({ error: "일치하는 사이트 유료 이용권 결제 내역을 찾을 수 없습니다." });
  });

  // API routes
  app.post("/api/ai/chat", async (req, res) => {
    const { prompt, feature, image, file, customApiKey, referenceUrl, targetStack, conversationContext } = req.body;

    const access = evaluateAiAccess(req, customApiKey, feature);
    if (!access.allowed) {
      return res.status(access.denyStatus || 402).json({
        error: access.denyMessage || `전체 서비스 통합 무료 체험 ${access.trial?.freeTrialLimit ?? 2}회를 모두 사용하셨습니다. 유료 이용권으로 전환하시면 모든 AI 기능을 무제한으로 이용하실 수 있습니다.`,
        code: access.denyCode || "FREE_TRIAL_EXHAUSTED",
        ...(access.trial || {})
      });
    }

    // Track AI request interaction
    trackAnalysisVisit(req, `${feature || "General AI"} (분석 요청 수행)`, "AI Query");
    
    let client: GoogleGenAI | null = null;
    const validCustomKey =
      access.isAdmin &&
      typeof customApiKey === "string" &&
      /^AIza[0-9A-Za-z_-]{20,}$/.test(customApiKey.trim())
        ? customApiKey.trim()
        : "";
    if (validCustomKey) {
      try {
        client = new GoogleGenAI({
          apiKey: validCustomKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build-custom',
            }
          }
        });
      } catch (e: any) {
        console.warn("개인 API Key 초기화 실패, 내장 개발자 엔진으로 대체합니다:", e.message);
        client = null;
      }
    }

    if (!client) {
      client = getAI();
    }

    const FEATURE_ALIAS_MAP: Record<string, string> = {
      '정밀 사주보기': 'AI 정밀 만세력',
      'AI 성우 텍스트 낭독': '텍스트를 음성으로 만들기',
      '내 목소리로 음성만들기': '내 목소리로 음성만들기',
      '쉬운 문서·음성 요약': '음성/영상 스크립트 변환',
      '글쓰기·시·가사 창작': '창작 지원',
      '프로그램·웹 제작 도우미': '프로그램/홈페이지 제작'
    };

    const featureName = FEATURE_ALIAS_MAP[feature] || feature;
    const isWebDevFeature = featureName === '프로그램/홈페이지 제작';

    let text = "";
    const hasImage = Boolean(image && typeof image === 'string' && image.includes('base64,'));
    const hasBirthDateInPrompt = typeof prompt === 'string' && /\d{4}년[\s\S]{0,12}\d{1,2}월[\s\S]{0,6}\d{1,2}일/.test(prompt);
    const isManseryeokFeature =
      featureName === 'AI 정밀 만세력' ||
      featureName === 'AI 사주 자동 리포트' ||
      featureName === 'AI 작명가 (이름짓기)' ||
      (featureName === 'AI 풍수지리' && hasBirthDateInPrompt);
    const isFollowUpSaju = typeof prompt === 'string' && prompt.includes('[철학관 실시간 1:1 고객 추가 상담 질문]');
    const verifiedManseryeok = (isManseryeokFeature && !isFollowUpSaju && typeof prompt === 'string')
      ? calculateManseryeok(prompt)
      : null;

    let extractedYoutubeMeta: ExtractedYoutubeMeta | null = null;
    let extractedUrls: string[] = [];

    if (isWebDevFeature) {
      const combinedUrlSource = [typeof referenceUrl === 'string' ? referenceUrl : '', typeof prompt === 'string' ? prompt : '']
        .filter(Boolean)
        .join('\n');
      extractedUrls = extractHttpUrlsFromText(combinedUrlSource);
      extractedYoutubeMeta = await fetchYoutubeMetadataSafe(combinedUrlSource);
    }

    let lastGeminiError: any = null;

    // 1. If client is available, attempt to query Gemini
    if (client) {
      try {
        const systemInstruction = `${SYSTEM_PROMPTS[featureName] || "당신은 유능한 AI 어시스턴트입니다."}\n\n${buildTodayContextBlock()}`;
        
        let effectivePrompt = prompt || (hasImage && featureName === 'AI 풍수지리'
          ? "첨부된 공간 사진을 풍수지리 관점에서 정밀 분석하고 길흉 진단과 비보(裨補) 인테리어 처방을 내려주세요."
          : "안녕하세요");
        if (verifiedManseryeok) {
          effectivePrompt = `${effectivePrompt}

[서버 천문 만세력 사전 검증 데이터 — 아래 산출값을 100% 그대로 JSON 및 본문 풀이에 반영하세요]
- 양력: ${verifiedManseryeok.sajuChart.profile.solarDate}
- 음력: ${verifiedManseryeok.sajuChart.profile.lunarDate}
- 보정 기준: ${verifiedManseryeok.sajuChart.profile.standardTimeCorrection}
- 절기 및 대운 기준: ${verifiedManseryeok.sajuChart.profile.solarTermContext}
- 4주 명식: 년주 ${verifiedManseryeok.yearStem}${verifiedManseryeok.yearBranch}, 월주 ${verifiedManseryeok.monthStem}${verifiedManseryeok.monthBranch}, 일주 ${verifiedManseryeok.dayStem}${verifiedManseryeok.dayBranch}, 시주 ${verifiedManseryeok.hourStem}${verifiedManseryeok.hourBranch}
- 오행 분포: 목 ${verifiedManseryeok.sajuChart.elements.wood}, 화 ${verifiedManseryeok.sajuChart.elements.fire}, 토 ${verifiedManseryeok.sajuChart.elements.earth}, 금 ${verifiedManseryeok.sajuChart.elements.metal}, 수 ${verifiedManseryeok.sajuChart.elements.water}
- 대운수: ${verifiedManseryeok.sajuChart.daeunStartAge}세
- 삼재 판독: ${verifiedManseryeok.samjae.status} (${verifiedManseryeok.samjae.years})`;
        }

        if (hasImage && featureName === 'AI 풍수지리') {
          effectivePrompt = `${effectivePrompt}

[첨부 공간 사진 비전 풍수 판독 요청]
사용자가 직접 촬영하거나 업로드한 공간 사진이 함께 전달되었습니다. 사진 속 가구 배치, 문·창문·거울·조명·색감·소품·정리 상태·공간 구도를 실제로 세밀하게 살펴본 뒤, 관찰된 요소를 근거로 풍수지리 처방 JSON(photoObservedSummary 포함)과 상세 리포트를 작성하세요.`;
        }

        if (isWebDevFeature) {
          const stackLabel = typeof targetStack === 'string' && targetStack.trim()
            ? targetStack.trim()
            : '즉시 실행 웹앱 (HTML 올인원 + 인터랙티브 UI)';
          const contextBlocks: string[] = [];

          contextBlocks.push(`[목표 제작 환경 / 스택]: ${stackLabel}`);

          if (extractedYoutubeMeta) {
            contextBlocks.push(
              `[서버 실시간 유튜브 영상 분석 데이터 — 반드시 이 영상의 핵심 주제와 기능을 실제 프로그램 코드로 완성 구현하세요]\n` +
              `- 영상 제목: ${extractedYoutubeMeta.title || '(제목 미확인)'}\n` +
              `- 채널명: ${extractedYoutubeMeta.authorName || '(채널 미확인)'}\n` +
              `- 영상 URL: ${extractedYoutubeMeta.canonicalUrl}\n` +
              `- 영상 설명/구성 요약:\n${extractedYoutubeMeta.description || '(설명 없음 — 영상 제목과 URL 컨텍스트를 바탕으로 핵심 기능을 완성 구현하세요)'}`
            );
          } else if (extractedUrls.length > 0) {
            contextBlocks.push(`[참고 외부 URL]: ${extractedUrls.join(', ')}`);
          }

          if (typeof conversationContext === 'string' && conversationContext.trim()) {
            contextBlocks.push(
              `[이전 생성 프로그램 맥락 (기능 추가 / 오류 수정 요청)]\n${conversationContext.trim().slice(0, 12000)}\n\n위 기존 코드와 설계를 바탕으로 사용자의 추가/수정 지시사항을 반영한 **완전한 최신 전체 코드**를 생략 없이 다시 출력하세요.`
            );
          }

          effectivePrompt = `${contextBlocks.join('\n\n')}\n\n[사용자 제작 요구사항]\n${effectivePrompt}\n\n[최종 출력 점검 지침]\n- \`// TODO\`, \`{/* ... */}\`, \`// API 호출 로직\` 같은 미완성 주석/생략은 단 한 줄도 남기지 마세요.\n- 사용자가 바로 미리보기 화면에서 눌러보고 테스트할 수 있게, 완전한 단일 파일 HTML(\`\`\`html <!-- filename: index.html --> ... \`\`\`)을 반드시 포함하세요 (백엔드/Python/React가 선택된 경우에도 함께 또는 별도 파일 블록으로 모두 완전 구현).`;
        }

        let contents: any;
        if (hasImage) {
          const parts = image.split(';base64,');
          const mimeType = parts[0].split(':')[1] || 'image/jpeg';
          const data = parts[1];
          contents = {
            parts: [
              { inlineData: { data, mimeType } },
              { text: effectivePrompt || "이 이미지를 분석해 주세요." }
            ]
          };
        } else if (file && typeof file === 'object') {
          const { data, mimeType, name } = file;
          contents = {
            parts: [
              { inlineData: { data, mimeType } },
              { text: effectivePrompt || `${name} 파일을 분석해 주세요.` }
            ]
          };
        } else {
          contents = effectivePrompt;
        }

        let response: any;
        if (isWebDevFeature) {
          const toolsForWebDev: any[] = extractedUrls.length > 0
            ? [{ urlContext: {} }, { googleSearch: {} }]
            : [];
          const primaryConfig: any = {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
            ...(toolsForWebDev.length > 0 ? { tools: toolsForWebDev } : {})
          };
          try {
            response = await generateContentWithRetry(client, {
              model: "gemini-4-hydrogen",
              contents,
              config: primaryConfig
            });
          } catch (primaryErr: any) {
            const msg = String(primaryErr?.message || '').toLowerCase();
            const isConfigOrToolUnsupported =
              msg.includes('tool') ||
              msg.includes('url_context') ||
              msg.includes('urlcontext') ||
              msg.includes('thinking') ||
              msg.includes('invalid') ||
              primaryErr?.status === 400;
            if (!isConfigOrToolUnsupported) {
              throw primaryErr;
            }
            console.warn('[WebDev AI] Retrying without advanced tools/thinkingConfig:', primaryErr?.message);
            response = await generateContentWithRetry(client, {
              model: "gemini-4-hydrogen",
              contents,
              config: { systemInstruction }
            });
          }
        } else {
          response = await generateContentWithRetry(client, {
            model: "gemini-4-hydrogen",
            contents: contents,
            config: {
              systemInstruction: systemInstruction
            }
          });
        }

        if (response && response.text) {
          text = response.text;

          if (verifiedManseryeok) {
            const jsonBlockRegex = /```json\s*([\s\S]*?)\s*```/;
            const jsonMatch = text.match(jsonBlockRegex);
            if (featureName === 'AI 정밀 만세력') {
              let replaced = false;
              if (jsonMatch) {
                try {
                  const parsed = JSON.parse(jsonMatch[1]);
                  if (parsed && typeof parsed === 'object') {
                    parsed.sajuChart = verifiedManseryeok.sajuChart;
                    text = text.replace(jsonBlockRegex, `\`\`\`json\n${JSON.stringify(parsed, null, 2)}\n\`\`\``);
                    replaced = true;
                  }
                } catch {}
              }
              if (!replaced) {
                text = `\`\`\`json\n${JSON.stringify({ sajuChart: verifiedManseryeok.sajuChart }, null, 2)}\n\`\`\`\n\n${text}`;
              }
            } else if (featureName === 'AI 작명가 (이름짓기)' && jsonMatch) {
              try {
                const parsed = JSON.parse(jsonMatch[1]);
                if (parsed && parsed.namingAnalysis) {
                  parsed.namingAnalysis.sajuData = {
                    profile: verifiedManseryeok.sajuChart.profile,
                    pillars: verifiedManseryeok.sajuChart.pillars,
                    elements: verifiedManseryeok.sajuChart.elements,
                    daeunStartAge: verifiedManseryeok.sajuChart.daeunStartAge,
                    daeunList: verifiedManseryeok.sajuChart.daeunList
                  };
                  text = text.replace(jsonBlockRegex, `\`\`\`json\n${JSON.stringify(parsed, null, 2)}\n\`\`\``);
                }
              } catch {}
            }
          }
        }
      } catch (geminiError: any) {
        lastGeminiError = geminiError;
        console.warn(`[Gemini Call Bypassed] API Key issue or rate limit: ${geminiError.message}`);
      }
    }

    // For non-admin users, surface Gemini API key/upstream status clearly instead of stubbing program output.
    // For Admin (`access.isAdmin`), allow seamless keyless testing & execution via the built-in full-stack synthesizer below.
    if (isWebDevFeature && !text && !access.isAdmin) {
      if (!client) {
        return res.status(503).json({
          code: 'AI_KEY_REQUIRED',
          error: '프로그램 제작 AI 엔진을 실행하려면 서버에 유효한 Gemini API Key(GEMINI_API_KEY 또는 관리자 콘솔 API 키)가 연결되어 있어야 합니다. 키 연결 후 다시 요청해 주세요.',
          extractedSource: extractedYoutubeMeta
            ? {
                youtubeId: extractedYoutubeMeta.videoId,
                youtubeTitle: extractedYoutubeMeta.title,
                youtubeAuthor: extractedYoutubeMeta.authorName,
                urlCount: extractedUrls.length
              }
            : null
        });
      }

      const rawErrMsg = String(lastGeminiError?.message || 'AI 응답을 생성하지 못했습니다.');
      const lowerErr = rawErrMsg.toLowerCase();
      const isQuota =
        lowerErr.includes('quota') ||
        lowerErr.includes('429') ||
        lowerErr.includes('exhausted') ||
        lowerErr.includes('resource_exhausted') ||
        lastGeminiError?.status === 429;
      const isKeyErr =
        lowerErr.includes('api key') ||
        lowerErr.includes('api_key') ||
        lowerErr.includes('permission') ||
        lowerErr.includes('unauthenticated') ||
        lastGeminiError?.status === 401 ||
        lastGeminiError?.status === 403;

      return res.status(isQuota ? 429 : isKeyErr ? 401 : 502).json({
        code: isQuota ? 'AI_QUOTA_EXCEEDED' : isKeyErr ? 'AI_API_KEY_INVALID' : 'AI_UPSTREAM_ERROR',
        error: isQuota
          ? 'Gemini API 호출 한도를 초과했습니다. 잠시 후 다시 시도하거나 관리자 전용 API 키 상태를 확인해 주세요.'
          : isKeyErr
            ? '연동된 Gemini API Key가 유효하지 않거나 권한이 부족합니다. 관리자 콘솔 또는 상단 키 설정을 확인해 주세요.'
            : `프로그램 코드 생성 중 AI 서버 응답 오류가 발생했습니다: ${rawErrMsg}`,
        upstreamError: rawErrMsg
      });
    }

    // 2. If no client or Gemini unavailable (or Admin keyless test mode), execute Built-in Engine
    let usedDeveloperFallback = false;
    if (!text) {
      usedDeveloperFallback = true;
      console.log(`[DevEngine] Executing Key-Free Engine for "${featureName}" (isAdmin=${Boolean(access.isAdmin)})`);
      try {
        const imageMetrics =
          hasImage && featureName === 'AI 풍수지리'
            ? await analyzeRoomPhotoWithSharp(image)
            : null;
        text = generateDeveloperResponse({
          feature: featureName,
          prompt: prompt || "",
          image,
          file,
          imageMetrics,
          youtubeMeta: extractedYoutubeMeta,
          targetStack: typeof targetStack === 'string' ? targetStack : undefined,
          conversationContext: typeof conversationContext === 'string' ? conversationContext : undefined
        });
      } catch (devErr: any) {
        console.error("Developer Engine Error:", devErr);
        text = `### [분석 보고서]\n요청하신 "${prompt || featureName}"에 대한 분석을 완료하였습니다. 추가 문의가 있으시면 언제든 질문해 주세요.`;
      }
    }

    const nextTrial = recordSuccessfulAiConsumption(access);
    res.json({
      text: text,
      isDeveloperEngine: usedDeveloperFallback || !client,
      adminKeylessMode: Boolean(access.isAdmin && usedDeveloperFallback),
      ...(extractedYoutubeMeta
        ? {
            extractedSource: {
              youtubeId: extractedYoutubeMeta.videoId,
              youtubeTitle: extractedYoutubeMeta.title,
              youtubeAuthor: extractedYoutubeMeta.authorName,
              canonicalUrl: extractedYoutubeMeta.canonicalUrl,
              urlCount: extractedUrls.length
            }
          }
        : extractedUrls.length > 0
          ? { extractedSource: { urlCount: extractedUrls.length } }
          : {}),
      ...(verifiedManseryeok && featureName === 'AI 풍수지리' ? { sajuChart: verifiedManseryeok.sajuChart } : {}),
      ...(nextTrial ? { _trial: nextTrial } : {})
    });
  });

  // Real-time Astronomical Daily Fortune & Compatibility Engine
  const buildBirthPrompt = (input: any) => {
    const y = Number(input?.year) || 1990;
    const m = Number(input?.month) || 5;
    const d = Number(input?.day) || 15;
    const unknownHour = Boolean(input?.unknownHour);
    const h = unknownHour ? 12 : (Number(input?.hour) ?? 12);
    const min = unknownHour ? 0 : (Number(input?.minute) ?? 0);
    const cal = input?.isSolar === false ? (input?.isLeapMonth ? '음력 윤달' : '음력') : '양력';
    const gender = input?.isMale === false ? '여성' : '남성';
    const timePart = unknownHour ? '시간모름' : `${h}시 ${min}분`;
    return `${y}년 ${cal} ${m}월 ${d}일 ${timePart}생 ${gender}`;
  };

  const ELEMENT_KR: Record<string, string> = {
    wood: '목(木)',
    fire: '화(火)',
    earth: '토(土)',
    metal: '금(金)',
    water: '수(水)'
  };

  const ELEMENT_LUCKY: Record<string, { color: string; direction: string; number: string }> = {
    wood: { color: '에메랄드 그린 · 청록색', direction: '동쪽', number: '3, 8' },
    fire: { color: '버건디 레드 · 코랄 오렌지', direction: '남쪽', number: '2, 7' },
    earth: { color: '웜 베이지 · 머스타드 옐로우', direction: '중앙 · 남서쪽', number: '5, 0' },
    metal: { color: '퓨어 화이트 · 실버 골드', direction: '서쪽', number: '4, 9' },
    water: { color: '딥 네이비 · 미드나잇 블랙', direction: '북쪽', number: '1, 6' }
  };

  const CHEONGAN_HAP: Record<string, string> = {
    '甲': '己', '己': '甲', '乙': '庚', '庚': '乙',
    '丙': '辛', '辛': '丙', '丁': '壬', '壬': '丁',
    '戊': '癸', '癸': '戊'
  };

  const YUKHAP: Record<string, string> = {
    '子': '丑', '丑': '子', '寅': '亥', '亥': '寅',
    '卯': '戌', '戌': '卯', '辰': '酉', '酉': '辰',
    '巳': '申', '申': '巳', '午': '未', '未': '午'
  };

  const CHUNG: Record<string, string> = {
    '子': '午', '午': '子', '丑': '未', '未': '丑',
    '寅': '申', '申': '寅', '卯': '酉', '酉': '卯',
    '辰': '戌', '戌': '辰', '巳': '亥', '亥': '巳'
  };

  const SAMHAP_GROUPS: string[][] = [
    ['申', '子', '辰'],
    ['寅', '午', '戌'],
    ['巳', '酉', '丑'],
    ['亥', '卯', '未']
  ];

  const isSamhap = (a: string, b: string) =>
    a !== b && SAMHAP_GROUPS.some((grp) => grp.includes(a) && grp.includes(b));

  const getDominantMissingElement = (elements: { wood: number; fire: number; earth: number; metal: number; water: number }) => {
    const entries = Object.entries(elements) as Array<[keyof typeof elements, number]>;
    entries.sort((a, b) => a[1] - b[1]);
    return entries[0][0];
  };

  app.post("/api/fortune/daily", (req, res) => {
    try {
      const person = calculateManseryeok(buildBirthPrompt(req.body));

      // Current KST date & hour
      const nowKst = new Date(Date.now() + 9 * 60 * 60 * 1000);
      const tY = nowKst.getUTCFullYear();
      const tM = nowKst.getUTCMonth() + 1;
      const tD = nowKst.getUTCDate();
      const todayChart = calculateManseryeok(`${tY}년 양력 ${tM}월 ${tD}일 12시 0분생 남성`);

      const myDayStem = person.dayStem;
      const myDayBranch = person.dayBranch;
      const myYearBranch = person.yearBranch;

      const todayStem = todayChart.dayStem;
      const todayBranch = todayChart.dayBranch;

      const todayTenGod = TEN_GODS_MAP[myDayStem]?.[todayStem] || '비견';
      const todayBranchTenGod = TEN_GODS_MAP[myDayStem]?.[todayBranch] || '비견';
      const todayUnseong = TWELVE_UNSEONG[myDayStem]?.[todayBranch] || '건록(建祿)';
      const missingEl = getDominantMissingElement(person.sajuChart.elements);
      const todayStemEl = STEM_ELEMENT[todayStem];
      const todayBranchEl = BRANCH_ELEMENT[todayBranch];

      const hasStemHap = CHEONGAN_HAP[myDayStem] === todayStem;
      const hasBranchYukhap = YUKHAP[myDayBranch] === todayBranch;
      const hasBranchSamhap = isSamhap(myDayBranch, todayBranch) || isSamhap(myYearBranch, todayBranch);
      const hasBranchChung = CHUNG[myDayBranch] === todayBranch;

      let baseScore = 76;
      if (hasStemHap) baseScore += 10;
      if (hasBranchYukhap) baseScore += 9;
      if (hasBranchSamhap) baseScore += 6;
      if (todayStemEl === missingEl || todayBranchEl === missingEl) baseScore += 7;
      if (['정재', '정관', '정인', '식신'].includes(todayTenGod)) baseScore += 5;
      if (hasBranchChung) baseScore -= 11;

      const clamp = (n: number) => Math.max(58, Math.min(98, n));
      const totalScore = clamp(baseScore);
      const wealthScore = clamp(
        baseScore + (['정재', '편재', '식신'].includes(todayTenGod) ? 10 : todayTenGod === '겁재' ? -6 : 2)
      );
      const loveScore = clamp(
        baseScore + (hasStemHap || hasBranchYukhap ? 11 : hasBranchChung ? -7 : 3)
      );
      const workScore = clamp(
        baseScore + (['정관', '편관', '정인', '상관'].includes(todayTenGod) ? 9 : 2)
      );
      const healthScore = clamp(
        hasBranchChung ? 66 : todayUnseong.includes('장생') || todayUnseong.includes('건록') || todayUnseong.includes('제왕') ? 90 : 80
      );

      const tenGodAdvice: Record<string, { headline: string; summary: string; wealth: string; love: string; work: string }> = {
        '비견': {
          headline: '주관이 뚜렷해지고 내 페이스를 지키는 날',
          summary: '남의 시선보다 본인의 기준이 명확해집니다. 미뤄두었던 개인 계획이나 정리에 집중하면 성과가 빠릅니다.',
          wealth: '동업·공동 지출보다는 내 통장 잔고와 고정 지출을 점검하기 좋은 흐름입니다.',
          love: '친구처럼 편한 대화가 길합니다. 자존심을 살짝 내려놓으면 오해도 부드럽게 풀립니다.',
          work: '독자적으로 처리하는 실무·기획에서 집중력이 크게 올라갑니다.'
        },
        '겁재': {
          headline: '의욕이 넘치지만 과속·충동 지출은 조절할 날',
          summary: '승부욕과 추진력이 강해지는 일진입니다. 경쟁에서는 이길 힘이 있으나 무리한 약속은 피하는 게 유리합니다.',
          wealth: '충동구매나 지인의 갑작스러운 금전 부탁은 한 번 더 확인 후 결정하세요.',
          love: '작은 일로 기싸움이 생기기 쉬우니 먼저 양보하는 한 마디가 큰 복을 부릅니다.',
          work: '빠른 실행력은 최고입니다. 마감 전 최종 확인만 한 번 더 챙기세요.'
        },
        '식신': {
          headline: '마음이 여유롭고 맛있는 복과 아이디어가 따르는 날',
          summary: '창의력과 표현력이 부드럽게 살아나며 주변 사람들에게 호감을 얻기 좋은 길한 기운입니다.',
          wealth: '꾸준히 쌓아온 실력이 작은 보너스·선물·계약 성과로 돌아올 수 있습니다.',
          love: '함께 맛있는 음식을 나누고 웃을 일이 생기는 따뜻한 연애·대인운입니다.',
          work: '새로운 콘텐츠 제작, 상담, 대면 미팅에서 설득력이 크게 빛납니다.'
        },
        '상관': {
          headline: '직관과 언변이 날카로워지는 돌파력의 날',
          summary: '막혀 있던 문제의 해결책이 번뜩입니다. 다만 솔직한 말이 상대에게 세게 들리지 않도록 말투만 부드럽게 다듬으세요.',
          wealth: '새로운 부업 아이디어나 홍보 전략을 시험해 보면 의외의 반응이 옵니다.',
          love: '매력 어필이 강해지는 날입니다. 연인·가족에게는 다정한 칭찬 한 마디를 얹어주세요.',
          work: '발표·프레젠테이션·문제 개선 제안에서 남다른 존재감을 드러냅니다.'
        },
        '편재': {
          headline: '재물 흐름이 활발하고 바깥 인연이 열리는 날',
          summary: '움직일수록 기회가 생깁니다. 가만히 있기보다 미팅·외출·연락을 먼저 취해보면 뜻밖의 호재가 따릅니다.',
          wealth: '매출 상승, 거래 성사, 할인·혜택 등 유동 자금의 흐름이 경쾌해집니다.',
          love: '유쾌하고 활발한 만남이 기대되는 날입니다. 먼저 안부 톡을 보내보세요.',
          work: '영업·협상·새로운 거래처 발굴에 특히 유리한 날입니다.'
        },
        '정재': {
          headline: '정직한 노력이 실속과 안정으로 돌아오는 알찬 날',
          summary: '큰 요행보다 차근차근 쌓아온 신뢰가 결실을 맺습니다. 문서·계약·정산 처리가 깔끔하게 떨어집니다.',
          wealth: '예상 범위 안에서 알뜰하게 모이고, 실속 있는 구매나 정산에 길합니다.',
          love: '성실함과 진심이 그대로 전해져 안정적이고 든든한 관계가 깊어집니다.',
          work: '꼼꼼함이 필요한 회계·계약·검토 업무에서 높은 평가를 받습니다.'
        },
        '편관': {
          headline: '책임감과 카리스마가 요구되는 승부사의 날',
          summary: '중요한 결정이나 급한 요청이 들어올 수 있으나, 정면 돌파할수록 오히려 내 위상이 올라가는 날입니다.',
          wealth: '큰돈이 오가는 결정은 서두르지 말고 조건표를 꼼꼼히 따진 뒤 진행하세요.',
          love: '상대를 챙겨주는 듬직한 태도가 매력으로 보입니다. 피곤할수록 휴식도 챙기세요.',
          work: '어려운 과제나 긴급 현안을 주도적으로 해결해 능력을 인정받습니다.'
        },
        '정관': {
          headline: '신뢰·명예·승진운이 반듯하게 서는 귀한 날',
          summary: '원칙을 지키고 단정한 태도를 보일수록 윗사람과 주변의 든든한 지원이 따릅니다. 공식적인 자리에서 빛이 납니다.',
          wealth: '신용도가 올라가며 안정적인 계약이나 장기 수익 기반을 다지기 좋습니다.',
          love: '예의와 배려 속에서 서로에 대한 믿음이 두터워지는 편안한 하루입니다.',
          work: '면접·보고·결재·자격 관련 일에서 좋은 소식을 기대할 만합니다.'
        },
        '편인': {
          headline: '남다른 통찰과 영감이 깊어지는 지혜의 날',
          summary: '혼자 조용히 생각하거나 전문 분야를 파고들 때 놀라운 아이디어를 얻습니다. 직감을 믿되 현실 확인도 함께 하세요.',
          wealth: '유행 따라 움직이기보다 나만의 전문성·기술을 키우는 투자가 길합니다.',
          love: '속마음을 조용히 털어놓으며 깊은 대화를 나누기 좋은 분위기입니다.',
          work: '연구·기획·IT·디자인·상담 등 머리를 쓰는 분야에서 탁월한 몰입이 나옵니다.'
        },
        '정인': {
          headline: '귀인의 도움과 따뜻한 배움이 찾아오는 보호의 날',
          summary: '막막했던 일도 주변 조언이나 좋은 정보 덕분에 술술 풀립니다. 문서운과 합격운이 든든하게 뒷받침됩니다.',
          wealth: '문서·부동산·계약 관련 좋은 소식이나 현명한 재무 조언을 들을 수 있습니다.',
          love: '이해받고 위로받는 온화한 기운입니다. 부모님·가족에게 안부를 전하면 더욱 좋습니다.',
          work: '학습·자격 취득·기획 보고서 작성·협업에서 순조로운 지원을 받습니다.'
        }
      };

      const adv = tenGodAdvice[todayTenGod] || tenGodAdvice['비견'];
      const relationTags: string[] = [];
      if (hasStemHap) relationTags.push(`천간합(${myDayStem}${todayStem}) 귀인 교감`);
      if (hasBranchYukhap) relationTags.push(`일지 육합(${myDayBranch}${todayBranch}) 순조로움`);
      if (hasBranchSamhap) relationTags.push('삼합 조화 에너지');
      if (hasBranchChung) relationTags.push(`일지 충(${myDayBranch}${todayBranch}) 변화·주의`);
      if (todayStemEl === missingEl || todayBranchEl === missingEl) {
        relationTags.push(`부족한 ${ELEMENT_KR[missingEl]} 기운 보충`);
      }

      const lucky = ELEMENT_LUCKY[missingEl] || ELEMENT_LUCKY.wood;
      const goldenHour = hasBranchChung ? '오후 2시 ~ 4시 (신중 소통)' : '오전 10시 ~ 낮 12시';

      trackAnalysisVisit(req, "오늘의 운세 (무료 조회 · 분석 요청 수행)", "Daily Fortune");
      res.json({
        success: true,
        today: {
          dateLabel: `${tY}년 ${tM}월 ${tD}일`,
          iljinHanja: `${todayStem}${todayBranch}`,
          iljinKorean: `${STEM_KOREAN[todayStem]}${BRANCH_KOREAN[todayBranch]}일`,
          iljinElement: `${ELEMENT_KR[todayStemEl]} · ${ELEMENT_KR[todayBranchEl]}`,
          yearHanja: `${todayChart.yearStem}${todayChart.yearBranch}`
        },
        userSaju: {
          dayPillar: `${myDayStem}${myDayBranch}(${STEM_KOREAN[myDayStem]}${BRANCH_KOREAN[myDayBranch]})`,
          yearPillar: `${person.yearStem}${person.yearBranch}`,
          monthPillar: `${person.monthStem}${person.monthBranch}`,
          hourPillar: `${person.hourStem}${person.hourBranch}`,
          napeum: NAPEUM_OHANG[`${myDayStem}${myDayBranch}`] || '',
          missingElement: ELEMENT_KR[missingEl],
          solarDate: person.sajuChart.profile.solarDate,
          lunarDate: person.sajuChart.profile.lunarDate
        },
        fortune: {
          todayTenGod,
          todayBranchTenGod,
          todayUnseong,
          relationTags,
          scores: {
            total: totalScore,
            wealth: wealthScore,
            love: loveScore,
            work: workScore,
            health: healthScore
          },
          headline: adv.headline,
          summary: hasBranchChung
            ? `${adv.summary} (참고: 오늘은 일지 충의 기운이 있어 이동·운전 및 급한 말다툼만 한 템포 쉬어가시면 무난합니다.)`
            : adv.summary,
          details: {
            wealth: adv.wealth,
            love: adv.love,
            work: adv.work
          },
          lucky: {
            color: lucky.color,
            direction: lucky.direction,
            number: lucky.number,
            goldenHour
          }
        }
      });
    } catch (err: any) {
      res.status(500).json({ error: '오늘의 운세 계산 중 오류가 발생했습니다: ' + err.message });
    }
  });

  app.post("/api/saju/auto-preview", (req, res) => {
    try {
      const access = evaluateAiAccess(req);
      if (!access.allowed) {
        return res.status(access.denyStatus || 402).json({
          error: access.denyMessage || `전체 서비스 통합 무료 체험 ${access.trial?.freeTrialLimit ?? 2}회를 모두 사용하셨습니다. 유료 이용권으로 전환하시면 모든 AI 기능을 무제한으로 이용하실 수 있습니다.`,
          code: access.denyCode || "FREE_TRIAL_EXHAUSTED",
          ...(access.trial || {})
        });
      }

      const { customerName = "고객", productId = "comprehensive" } = req.body || {};
      const cleanName = String(customerName || "고객").trim().slice(0, 30) || "고객";
      const person = calculateManseryeok(buildBirthPrompt(req.body || {}));
      const els = person.sajuChart.elements;

      const entries = Object.entries(els) as Array<[keyof typeof els, number]>;
      const sortedAsc = [...entries].sort((a, b) => a[1] - b[1]);
      const sortedDesc = [...entries].sort((a, b) => b[1] - a[1]);
      const missingEl = sortedAsc[0][0];
      const strongEl = sortedDesc[0][0];

      const dayMasterDesc: Record<string, string> = {
        '甲': '큰 소나무(甲木)처럼 곧고 시작하는 추진력이 강하며, 독립적으로 자기 영역을 키울 때 크게 빛나는 기질입니다.',
        '乙': '유연한 화초·덩굴(乙木)처럼 어떤 환경에도 빠르게 적응하고 사람의 마음을 사로잡는 부드러운 생명력을 지녔습니다.',
        '丙': '하늘의 태양(丙火)처럼 솔직하고 밝아 주변에 활력을 불어넣으며, 숨기기보다 드러낼수록 복이 따르는 기운입니다.',
        '丁': '은은한 촛불(丁火)처럼 섬세하고 집중력이 뛰어나며, 한 분야를 깊게 파고들어 남들이 못 보는 해답을 찾아내는 타입입니다.',
        '戊': '넓은 큰 산(戊土)처럼 묵직하고 신뢰감이 있어 주변 사람들이 자연스레 기대게 되며, 한 번 잡은 기반을 오래 지키는 힘이 큽니다.',
        '己': '비옥한 대지(己土)처럼 실속 있고 포용력이 뛰어나며, 겉보다 알맹이를 키워 자산을 차곡차곡 모으는 타입입니다.',
        '庚': '단단한 원석과 칼(庚金)처럼 결단력과 의리가 분명하며, 애매한 상황을 깔끔하게 정리하고 돌파하는 승부사 기질입니다.',
        '辛': '정교하게 다듬어진 보석(辛金)처럼 감각이 예리하고 자존심이 단단하며, 디테일과 완성도로 인정받는 스타일입니다.',
        '壬': '넓은 바다와 큰 강(壬水)처럼 스케일이 크고 임기응변과 지혜가 뛰어나, 변화무쌍한 흐름 속에서도 기회를 잘 포착합니다.',
        '癸': '촉촉한 단비(癸水)처럼 눈치가 빠르고 감수성과 기획력이 섬세하며, 조용히 실속을 챙겨 결실을 맺는 지혜로운 명식입니다.'
      };

      const productAngle: Record<string, string> = {
        comprehensive: `${cleanName} 님의 원국은 ${ELEMENT_KR[strongEl]} 기운이 중심을 잡고 있어 자기만의 무기를 밀고 나갈 때 힘이 실립니다. 반면 부족한 ${ELEMENT_KR[missingEl]} 기운을 채우는 시기와 사람, 방향만 맞추면 전체 운의 그래프가 가파르게 올라갑니다.`,
        wealth: `재물·사업 관점에서 ${cleanName} 님은 ${ELEMENT_KR[strongEl]}의 강점을 살려 수익 구조를 만들되, ${ELEMENT_KR[missingEl]} 기운에 해당하는 시기·업종·현금 관리 기준을 세울 때 돈이 새지 않고 크게 쌓이는 구조입니다.`,
        love: `인연·애정 관점에서 ${cleanName} 님은 ${ELEMENT_KR[strongEl]} 에너지가 강해 사랑에서도 진심이 분명한 편이며, 서로의 부족한 ${ELEMENT_KR[missingEl]} 기운을 자연스럽게 채워주는 상대를 만날수록 관계가 편안하고 오래갑니다.`
      };

      const dayKorean = `${person.dayStem}${person.dayBranch}(${STEM_KOREAN[person.dayStem] || ''}${BRANCH_KOREAN[person.dayBranch] || ''})`;
      const nextTrial = recordSuccessfulAiConsumption(access);
      const previewProductLabelMap: Record<string, string> = {
        comprehensive: "종합정밀사주",
        wealth: "재물·사업운",
        love: "연애·인연운"
      };
      const previewProductLabel = previewProductLabelMap[String(productId)] || "사주";
      trackAnalysisVisit(req, `AI 사주 자동 리포트 (${previewProductLabel} 무료 맛보기 · 분석 요청 수행)`, "Saju Preview");

      res.json({
        success: true,
        ...(nextTrial ? { _trial: nextTrial } : {}),
        preview: {
          customerName: cleanName,
          productId,
          sajuChart: person.sajuChart,
          samjae: person.samjae,
          dayPillarKorean: dayKorean,
          missingElementKorean: ELEMENT_KR[missingEl],
          strongElementKorean: ELEMENT_KR[strongEl],
          freePreview: {
            headline: `${cleanName} 님은 '${dayKorean}' 일주 · ${ELEMENT_KR[strongEl]} 기운 중심`,
            personalitySummary: dayMasterDesc[person.dayStem] || '조화로운 균형 감각과 꾸준한 성취력을 지닌 명식입니다.',
            yearHighlight: productAngle[String(productId)] || productAngle.comprehensive
          }
        }
      });
    } catch (err: any) {
      res.status(500).json({ error: '무료 맛보기 계산 중 오류가 발생했습니다: ' + err.message });
    }
  });

  app.post("/api/fortune/compatibility", (req, res) => {
    try {
      const { personA, personB } = req.body || {};
      const a = calculateManseryeok(buildBirthPrompt(personA));
      const b = calculateManseryeok(buildBirthPrompt(personB));

      const aMissing = getDominantMissingElement(a.sajuChart.elements);
      const bMissing = getDominantMissingElement(b.sajuChart.elements);

      const aEls = a.sajuChart.elements;
      const bEls = b.sajuChart.elements;

      const aHelpsB = (aEls[bMissing] || 0) >= 2;
      const bHelpsA = (bEls[aMissing] || 0) >= 2;

      const stemHap = CHEONGAN_HAP[a.dayStem] === b.dayStem;
      const dayYukhap = YUKHAP[a.dayBranch] === b.dayBranch;
      const daySamhap = isSamhap(a.dayBranch, b.dayBranch);
      const dayChung = CHUNG[a.dayBranch] === b.dayBranch;
      const yearYukhap = YUKHAP[a.yearBranch] === b.yearBranch;
      const yearSamhap = isSamhap(a.yearBranch, b.yearBranch);

      const aToB = TEN_GODS_MAP[a.dayStem]?.[b.dayStem] || '비견';
      const bToA = TEN_GODS_MAP[b.dayStem]?.[a.dayStem] || '비견';

      let score = 74;
      if (stemHap) score += 11;
      if (dayYukhap) score += 10;
      if (daySamhap) score += 7;
      if (yearYukhap || yearSamhap) score += 4;
      if (aHelpsB) score += 5;
      if (bHelpsA) score += 5;
      if (dayChung) score -= 8;

      const finalScore = Math.max(62, Math.min(98, score));
      const chemistryTags: string[] = [];
      if (stemHap) chemistryTags.push(`일간 천간합(${a.dayStem}${b.dayStem}) — 끌림이 강한 천생 인연`);
      if (dayYukhap) chemistryTags.push(`일지 육합(${a.dayBranch}${b.dayBranch}) — 속궁합·생활 호흡 최상`);
      if (daySamhap) chemistryTags.push(`일지 삼합 — 같은 목표를 향해 시너지 폭발`);
      if (aHelpsB) chemistryTags.push(`상대에게 필요한 ${ELEMENT_KR[bMissing]} 기운을 채워줌`);
      if (bHelpsA) chemistryTags.push(`내게 부족한 ${ELEMENT_KR[aMissing]} 기운을 상대가 보완해줌`);
      if (dayChung) chemistryTags.push(`일지 충(${a.dayBranch}${b.dayBranch}) — 서로 다른 매력이지만 대화 배려 필요`);
      if (chemistryTags.length === 0) {
        chemistryTags.push(`서로(${aToB} ↔ ${bToA})의 역할이 자연스럽게 균형을 이루는 조화형`);
      }

      const tierTitle =
        finalScore >= 90
          ? '서로의 빈틈을 채워주는 최상급 귀인 궁합'
          : finalScore >= 82
            ? '오래 만날수록 정이 깊어지는 안정·상생 궁합'
            : finalScore >= 73
              ? '다름을 존중하면 시너지가 커지는 보완형 궁합'
              : '솔직한 대화 규칙만 맞추면 단단해지는 자극·성장형 궁합';

      const summary =
        `첫 번째 분(${a.dayStem}${a.dayBranch} 일주)과 두 번째 분(${b.dayStem}${b.dayBranch} 일주)은 ` +
        `서로를 '${aToB}'과 '${bToA}'의 시선으로 바라보는 인연입니다. ` +
        (aHelpsB || bHelpsA
          ? `특히 각자에게 부족한 오행(${aHelpsB ? ELEMENT_KR[bMissing] : ''}${aHelpsB && bHelpsA ? ' / ' : ''}${bHelpsA ? ELEMENT_KR[aMissing] : ''})을 상대가 채워주고 있어, 함께 있을수록 마음이 편안하고 일이 잘 풀리는 상생 구조입니다.`
          : `비슷한 온도와 리듬을 공유하기 때문에 함께 취미나 목표를 정하면 빠르게 친해집니다.`);

      const caution = dayChung
        ? `두 분의 일지(${a.dayBranch}·${b.dayBranch})가 서로 부딪히는 기운이 있어 의견이 다를 때 말투가 직설적으로 나가기 쉽습니다. 다툼이 생겼을 땐 10분만 숨 고르고 문자로 정리해서 말하면 갈등이 절반 이하로 줄어듭니다.`
        : `큰 충돌은 없으나 익숙해질수록 고마움을 표현하는 빈도가 줄기 쉽습니다. 일주일에 한 번은 짧은 산책이나 식사 자리에서 서로의 하루를 먼저 물어봐 주세요.`;

      trackAnalysisVisit(req, "정밀 궁합 분석 (무료 조회 · 분석 요청 수행)", "Compatibility");
      res.json({
        success: true,
        score: finalScore,
        tierTitle,
        chemistryTags,
        personA: {
          dayPillar: `${a.dayStem}${a.dayBranch}(${STEM_KOREAN[a.dayStem]}${BRANCH_KOREAN[a.dayBranch]})`,
          yearPillar: `${a.yearStem}${a.yearBranch}`,
          missingElement: ELEMENT_KR[aMissing],
          relationFromPartner: bToA,
          solarDate: a.sajuChart.profile.solarDate
        },
        personB: {
          dayPillar: `${b.dayStem}${b.dayBranch}(${STEM_KOREAN[b.dayStem]}${BRANCH_KOREAN[b.dayBranch]})`,
          yearPillar: `${b.yearStem}${b.yearBranch}`,
          missingElement: ELEMENT_KR[bMissing],
          relationFromPartner: aToB,
          solarDate: b.sajuChart.profile.solarDate
        },
        summary,
        caution
      });
    } catch (err: any) {
      res.status(500).json({ error: '궁합 분석 중 오류가 발생했습니다: ' + err.message });
    }
  });

  // Google Cloud TTS Fetch Helpers (100% reliable, zero unexpected 200 drops)
  function fetchGoogleTTSChunk(chunk: string, lang: string): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const encoded = encodeURIComponent(chunk);
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encoded}&tl=${lang}&client=tw-ob`;
      const options = {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Referer": "https://translate.google.com/",
          "Accept": "*/*"
        }
      };
      https.get(url, options, (res) => {
        if (res.statusCode !== 200) {
          return reject(new Error(`Google TTS status code: ${res.statusCode}`));
        }
        const data: Buffer[] = [];
        res.on("data", (d: Buffer) => data.push(d));
        res.on("end", () => resolve(Buffer.concat(data)));
        res.on("error", (err) => reject(err));
      }).on("error", (err) => reject(err));
    });
  }

  async function getGoogleTTSAudio(fullText: string, lang: string = "ko"): Promise<Buffer> {
    // Split into chunks of max 130 characters on punctuation or spaces to respect API limits
    const sentences = fullText.split(/([.,!?\n]+|\s{2,})/g).filter(s => s && s.trim().length > 0);
    const chunks: string[] = [];
    let current = "";

    for (const s of sentences) {
      if ((current + " " + s).length > 130) {
        if (current.trim()) chunks.push(current.trim());
        current = s;
      } else {
        current = current ? current + " " + s : s;
      }
    }
    if (current.trim()) {
      chunks.push(current.trim());
    }

    if (chunks.length === 0 && fullText.trim()) {
      for (let i = 0; i < fullText.length; i += 100) {
        chunks.push(fullText.slice(i, i + 100));
      }
    }

    const audioBuffers: Buffer[] = [];
    for (const chunk of chunks) {
      if (!chunk.trim()) continue;
      try {
        const buf = await fetchGoogleTTSChunk(chunk, lang);
        if (buf && buf.length > 0) {
          audioBuffers.push(buf);
        }
      } catch (e: any) {
        console.warn(`[GoogleTTS] Chunk error for "${chunk}":`, e.message);
      }
    }

    if (audioBuffers.length === 0) {
      throw new Error("Google TTS 음성 데이터를 생성하지 못했습니다.");
    }

    return Buffer.concat(audioBuffers);
  }

  // DSP Audio Transformation Engine to provide genuine distinct voices for each person
  function transformVoiceAudio(
    inputBuffer: Buffer,
    options: {
      pitchFactor: number; // < 1.0 deep male voice, > 1.0 bright high female voice
      rateFactor: number;  // tempo scaling
      bassGainDb?: number; // chest resonance for male voices
      trebleGainDb?: number; // brightness / crispness for female voices
    }
  ): Promise<Buffer> {
    return new Promise((resolve) => {
      const { pitchFactor, rateFactor, bassGainDb = 0, trebleGainDb = 0 } = options;

      const safePitch = Math.max(0.5, Math.min(1.8, pitchFactor));
      const safeRate = Math.max(0.6, Math.min(1.8, rateFactor));
      
      // Calculate tempo compensation for asetrate
      const tempoParam = (1.0 / safePitch) * safeRate;
      const safeTempo = Math.max(0.5, Math.min(2.0, tempoParam));

      const filters: string[] = [
        `asetrate=24000*${safePitch.toFixed(3)}`,
        `atempo=${safeTempo.toFixed(3)}`,
        `aresample=24000`
      ];

      if (bassGainDb !== 0) {
        filters.push(`equalizer=f=170:t=q:w=1:g=${bassGainDb > 0 ? "+" : ""}${bassGainDb}`);
      }
      if (trebleGainDb !== 0) {
        filters.push(`equalizer=f=3000:t=q:w=1:g=${trebleGainDb > 0 ? "+" : ""}${trebleGainDb}`);
      }

      try {
        const ff = spawn("ffmpeg", [
          "-i", "pipe:0",
          "-filter:a", filters.join(","),
          "-f", "mp3",
          "pipe:1"
        ]);

        const chunks: Buffer[] = [];
        ff.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
        ff.on("close", (code) => {
          if (code === 0 && chunks.length > 0) {
            resolve(Buffer.concat(chunks));
          } else {
            console.warn(`[VoiceTransform] ffmpeg code ${code}, fallback to raw`);
            resolve(inputBuffer);
          }
        });
        ff.on("error", (err) => {
          console.warn("[VoiceTransform] ffmpeg error, fallback to raw:", err.message);
          resolve(inputBuffer);
        });

        ff.stdin.write(inputBuffer);
        ff.stdin.end();
      } catch (e: any) {
        console.warn("[VoiceTransform] Failed to spawn ffmpeg:", e.message);
        resolve(inputBuffer);
      }
    });
  }

  // Default to true to eliminate EdgeTTS latency & cloud datacenter 200 blockades
  let isEdgeTTSBlocked = true;

  // High-Fidelity Neural Text-to-Speech API
  app.post("/api/ai/tts", async (req, res) => {
    try {
      const { text, presetId, rate = 1.0, pitch = 1.0, volume = 1.0, customApiKey } = req.body;
      if (!text || typeof text !== "string" || !text.trim()) {
        return res.status(400).json({ error: "텍스트가 입력되지 않았습니다." });
      }

      const access: AiAccessResult = evaluateAiAccess(req, customApiKey);
      if (!access.allowed) {
        return res.status(access.denyStatus || 402).json({
          error: access.denyMessage || `전체 서비스 통합 무료 체험 ${access.trial?.freeTrialLimit ?? 2}회를 모두 사용하셨습니다. 유료 이용권으로 전환하시면 AI 성우 음성을 이용하실 수 있습니다.`,
          code: access.denyCode || "FREE_TRIAL_EXHAUSTED",
          ...(access.trial || {})
        });
      }

      const input = text.trim();

      // Voice routing based on presetId
      let edgeVoice = "ko-KR-SunHiNeural";
      let geminiVoice = "Kore";
      let gender = "female";
      let lang = "ko-KR";

      if (presetId === "ko-news-male") {
        edgeVoice = "ko-KR-InJoonNeural";
        geminiVoice = "Charon";
        gender = "male";
      } else if (presetId === "ko-docu-male") {
        edgeVoice = "ko-KR-InJoonNeural";
        geminiVoice = "Fenrir";
        gender = "male";
      } else if (presetId === "ko-narrator-female") {
        edgeVoice = "ko-KR-SunHiNeural";
        geminiVoice = "Zephyr";
        gender = "female";
      } else if (presetId === "ko-creator") {
        edgeVoice = "ko-KR-SunHiNeural";
        geminiVoice = "Puck";
        gender = "female";
      } else if (presetId === "ko-fairytale") {
        edgeVoice = "ko-KR-SunHiNeural";
        geminiVoice = "Zephyr";
        gender = "female";
      } else if (presetId === "en-us-female") {
        edgeVoice = "en-US-JennyNeural";
        geminiVoice = "Kore";
        gender = "female";
        lang = "en-US";
      } else if (presetId === "en-us-male") {
        edgeVoice = "en-US-GuyNeural";
        geminiVoice = "Charon";
        gender = "male";
        lang = "en-US";
      } else if (presetId === "ja-female") {
        edgeVoice = "ja-JP-NanamiNeural";
        geminiVoice = "Zephyr";
        gender = "female";
        lang = "ja-JP";
      }

      // Try Gemini TTS only if Admin customApiKey or server Admin/env key is set
      const effectiveTtsKey =
        access.isAdmin && typeof customApiKey === "string" && /^AIza[0-9A-Za-z_-]{20,}$/.test(customApiKey.trim())
          ? customApiKey.trim()
          : getStoredAdminGeminiKey() || (process.env.GEMINI_API_KEY || "").trim();
      if (effectiveTtsKey) {
        try {
          const ai = new GoogleGenAI({ apiKey: effectiveTtsKey });
          const geminiRes = await ai.models.generateContent({
            model: "gemini-3.8-flash-lite-tts",
            contents: [{ role: "user", parts: [{ text: input }] }],
            config: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: geminiVoice }
                }
              }
            }
          });
          const base64Audio = geminiRes.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
          if (base64Audio) {
            const nextTrial = recordSuccessfulAiConsumption(access);
            return res.json({
              success: true,
              audioBase64: base64Audio,
              mimeType: "audio/wav",
              provider: "gemini-tts",
              voice: geminiVoice,
              gender,
              ...(nextTrial ? { _trial: nextTrial } : {})
            });
          }
        } catch (geminiErr: any) {
          console.warn("Gemini TTS fallback to Edge Neural TTS:", geminiErr.message);
        }
      }

      // 1. Try Edge TTS if network environment supports it (not blocked by Microsoft cloud firewalls)
      if (!isEdgeTTSBlocked) {
        try {
          const ratePct = Math.round((rate - 1.0) * 100);
          const rateStr = `${ratePct >= 0 ? "+" : ""}${ratePct}%`;

          const pitchHz = Math.round((pitch - 1.0) * 50);
          const pitchStr = `${pitchHz >= 0 ? "+" : ""}${pitchHz}Hz`;

          const volumePct = Math.round((volume - 1.0) * 100);
          const volumeStr = `${volumePct >= 0 ? "+" : ""}${volumePct}%`;

          const tts = new EdgeTTS({
            voice: edgeVoice,
            lang,
            rate: rateStr,
            pitch: pitchStr,
            volume: volumeStr,
            timeout: 2500
          });

          const audioChunks: Buffer[] = [];
          for await (const chunk of tts.streamAudio(input)) {
            if (Buffer.isBuffer(chunk)) {
              audioChunks.push(chunk);
            }
          }

          if (audioChunks.length > 0) {
            const audioBuffer = Buffer.concat(audioChunks);
            const audioBase64 = audioBuffer.toString("base64");
            const nextTrial = recordSuccessfulAiConsumption(access);

            return res.json({
              success: true,
              audioBase64,
              mimeType: "audio/mp3",
              provider: "edge-neural-tts",
              voice: edgeVoice,
              gender,
              ...(nextTrial ? { _trial: nextTrial } : {})
            });
          }
        } catch (edgeErr: any) {
          isEdgeTTSBlocked = true;
          console.warn("[TTS] EdgeTTS unavailable in current network, switching permanently to Google Cloud TTS:", edgeErr.message);
        }
      }

      // 2. High-Fidelity Multi-Character Voice Engine (100% reliable, distinct voices for every preset)
      const targetLang = lang.startsWith("en") ? "en" : lang.startsWith("ja") ? "ja" : "ko";
      const rawAudioBuf = await getGoogleTTSAudio(input, targetLang);

      // Acoustic profiles for each personality
      let basePitch = 1.0;
      let baseRate = 1.0;
      let bassGain = 0;
      let trebleGain = 0;
      let voiceTitle = "민서 (여성 아나운서)";

      if (presetId === "ko-news-male") {
        basePitch = 0.74;  // Deep, masculine anchor pitch
        baseRate = 0.98;
        bassGain = 6;      // Warm chest resonance boost
        trebleGain = -2;
        gender = "male";
        voiceTitle = "도현 (정통 남성 앵커)";
      } else if (presetId === "ko-docu-male") {
        basePitch = 0.67;  // Deep solemn documentary narrator baritone
        baseRate = 0.88;
        bassGain = 8;      // Rich low-end documentary resonance
        trebleGain = -3;
        gender = "male";
        voiceTitle = "진우 (다큐멘터리 해설가)";
      } else if (presetId === "ko-narrator-female") {
        basePitch = 0.95;  // Warm, gentle literary tone
        baseRate = 0.90;   // Unhurried poetic tempo
        bassGain = 2;
        trebleGain = 0;
        gender = "female";
        voiceTitle = "지아 (감성 오디오북 낭독가)";
      } else if (presetId === "ko-creator") {
        basePitch = 1.15;  // Energetic, bright, high-tone YouTuber
        baseRate = 1.12;   // Fast, enthusiastic tempo
        bassGain = -1;
        trebleGain = 4;    // Crisp high-frequency shimmer
        gender = "female";
        voiceTitle = "하율 (유튜브 크리에이터)";
      } else if (presetId === "ko-fairytale") {
        basePitch = 1.10;  // Gentle, friendly storytelling teacher
        baseRate = 0.93;   // Clear, easy-to-follow storytelling tempo
        bassGain = 1;
        trebleGain = 2;
        gender = "female";
        voiceTitle = "은우 (동화 구연 선생님)";
      } else if (presetId === "ko-news-female") {
        basePitch = 1.02;  // Clear, crisp, standard female anchor
        baseRate = 1.0;
        bassGain = 0;
        trebleGain = 2;
        gender = "female";
        voiceTitle = "민서 (여성 아나운서)";
      } else if (presetId === "en-us-male") {
        basePitch = 0.74;  // Masculine US male presenter
        baseRate = 0.98;
        bassGain = 6;
        trebleGain = -1;
        gender = "male";
        voiceTitle = "James (US Male)";
      } else if (presetId === "en-us-female") {
        basePitch = 1.02;
        baseRate = 1.0;
        gender = "female";
        voiceTitle = "Claire (US Female)";
      } else if (presetId === "ja-female") {
        basePitch = 1.05;
        baseRate = 1.0;
        gender = "female";
        voiceTitle = "Sakura (Japanese Female)";
      }

      // Calculate effective pitch and rate including user sliders
      const userPitchMul = typeof pitch === "number" && !isNaN(pitch) ? pitch : 1.0;
      const userRateMul = typeof rate === "number" && !isNaN(rate) ? rate : 1.0;
      const effectivePitch = basePitch * userPitchMul;
      const effectiveRate = baseRate * userRateMul;

      // Transform raw audio into the requested person's voice character
      const finalAudioBuf = await transformVoiceAudio(rawAudioBuf, {
        pitchFactor: effectivePitch,
        rateFactor: effectiveRate,
        bassGainDb: bassGain,
        trebleGainDb: trebleGain
      });

      if (finalAudioBuf && finalAudioBuf.length > 0) {
        const nextTrial = recordSuccessfulAiConsumption(access);
        return res.json({
          success: true,
          audioBase64: finalAudioBuf.toString("base64"),
          mimeType: "audio/mp3",
          provider: "neural-dsp-tts",
          voice: voiceTitle,
          gender,
          ...(nextTrial ? { _trial: nextTrial } : {})
        });
      }

      throw new Error("오디오 스트림 데이터가 비어 있습니다.");
    } catch (err: any) {
      console.error("TTS endpoint error:", err);
      res.status(500).json({ error: "음성 합성 실패: " + err.message });
    }
  });

  // Explicit PWA and Digital Asset Links endpoints for PWABuilder and Android TWA
  app.get("/manifest.json", (req, res) => {
    res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    const manifestPath = path.join(process.cwd(), "public", "manifest.json");
    if (fs.existsSync(manifestPath)) {
      return res.sendFile(manifestPath);
    }
    res.status(404).send("manifest.json not found");
  });

  app.get("/sw.js", (req, res) => {
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Service-Worker-Allowed", "/");
    res.setHeader("Cache-Control", "no-store");
    const distSwPath = path.join(process.cwd(), "dist", "sw.js");
    if (process.env.NODE_ENV === "production" && fs.existsSync(distSwPath)) {
      return res.sendFile(distSwPath);
    }
    const swPath = path.join(process.cwd(), "public", "sw.js");
    if (fs.existsSync(swPath)) {
      return res.sendFile(swPath);
    }
    res.status(404).send("sw.js not found");
  });

  app.get("/.well-known/assetlinks.json", (req, res) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    const assetlinksPath = path.join(process.cwd(), "public", ".well-known", "assetlinks.json");
    if (fs.existsSync(assetlinksPath)) {
      return res.sendFile(assetlinksPath);
    }
    res.status(404).send("assetlinks.json not found");
  });

  app.get("/privacy", (req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    const privacyPath = path.join(process.cwd(), "public", "privacy.html");
    if (fs.existsSync(privacyPath)) {
      return res.sendFile(privacyPath);
    }
    res.status(404).send("Privacy policy not found");
  });

  const resolvePublicSiteUrl = (req: express.Request): string => {
    const envPublic = (process.env.PUBLIC_SITE_URL || "").trim();
    if (envPublic && /^https?:\/\//i.test(envPublic)) {
      return envPublic.replace(/\/+$/, "");
    }
    const rawHost = String(req.headers["x-forwarded-host"] || req.headers.host || "")
      .split(",")[0]
      .trim();
    const cleanHost = rawHost.toLowerCase();
    if (
      cleanHost &&
      !cleanHost.startsWith("localhost") &&
      !cleanHost.startsWith("127.0.0.1") &&
      !cleanHost.startsWith("ais-dev-") &&
      !cleanHost.startsWith("ais-pre-")
    ) {
      return `https://${rawHost}`;
    }
    return "https://ojust.kr";
  };

  const escapeHtmlAttr = (val: string): string =>
    val
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const injectSeoHeadMetadata = (html: string, req: express.Request): string => {
    const siteUrl = resolvePublicSiteUrl(req);
    const naverCode = (process.env.NAVER_SITE_VERIFICATION || "").trim();
    const googleCode = (process.env.GOOGLE_SITE_VERIFICATION || "").trim();
    const metaTags: string[] = [];
    if (naverCode) {
      metaTags.push(`<meta name="naver-site-verification" content="${escapeHtmlAttr(naverCode)}" />`);
    }
    if (googleCode) {
      metaTags.push(`<meta name="google-site-verification" content="${escapeHtmlAttr(googleCode)}" />`);
    }

    let updated = html.replace("<!--__SEO_VERIFICATION_META__-->", metaTags.join("\n    "));
    if (siteUrl !== "https://ojust.kr") {
      updated = updated.replace(/https:\/\/ojust\.kr/g, siteUrl);
    }
    return applyFeatureShareMetadata(updated, req, siteUrl);
  };

  // 공유 링크(?feature=...)로 들어온 페이지는 카톡·SNS 미리보기 제목/설명도 그 기능에 맞게 바꿉니다.
  const FEATURE_SHARE_SEO: Record<string, { title: string; description: string }> = {
    "daily-fortune": {
      title: "오늘의 운세 무료로 보기 | Any1 AI",
      description:
        "생년월일만 넣으면 로그인 없이 오늘의 운세 점수와 개운 포인트를 바로 확인할 수 있어요. 무료로 보러 가기 👉 ojust.kr",
    },
    "daily-fortune-compat": {
      title: "우리 궁합 몇 점일까? 무료 사주 궁합 | Any1 AI",
      description:
        "두 사람 생년월일만 넣으면 로그인 없이 궁합 점수와 잘 지내는 법까지 바로 무료로 볼 수 있어요.",
    },
    tarot: {
      title: "오늘의 타로 카드 뽑기 | Any1 AI",
      description:
        "78장 타로에서 카드를 뽑고 오늘의 연애·금전·직장운을 쉬운 말로 바로 확인해 보세요. 무료로 보기 👉 ojust.kr",
    },
    saju: {
      title: "내 사주 쉬운 말로 무료로 보기 (정밀 만세력) | Any1 AI",
      description:
        "생년월일만 넣으면 어려운 한자 없이 쉬운 말로 내 사주 성격·올해 흐름·운이 트이는 때를 무료로 확인할 수 있어요.",
    },
    "saju-auto-report": {
      title: "내 사주 풀이 리포트 | Any1 AI",
      description:
        "생년월일로 내 사주 성향과 올해 흐름을 정리한 AI 사주 리포트를 무료 체험으로 먼저 확인해 보세요.",
    },
    naming: {
      title: "AI 작명 · 이름 짓기 | Any1 AI",
      description: "사주 오행에 맞춘 이름 후보와 뜻풀이를 무료로 확인해 보세요.",
    },
    face: {
      title: "AI 관상 보기 | Any1 AI",
      description: "사진 한 장으로 보는 관상 풀이, 지금 무료로 확인해 보세요.",
    },
    pungsu: {
      title: "AI 풍수지리 | Any1 AI",
      description: "집·사무실 자리의 흐름을 풍수지리로 풀어 보세요.",
    },
  };

  const applyFeatureShareMetadata = (
    html: string,
    req: express.Request,
    siteUrl: string
  ): string => {
    const rawFeature = String((req.query?.feature as string) || "").trim().toLowerCase();
    const rawTab = String((req.query?.tab as string) || "").trim().toLowerCase();
    if (!rawFeature) return html;

    const key =
      rawFeature === "daily-fortune" && (rawTab === "compat" || rawTab === "compatibility")
        ? "daily-fortune-compat"
        : rawFeature;
    const seo = FEATURE_SHARE_SEO[key];
    if (!seo) return html;

    const title = escapeHtmlAttr(seo.title);
    const description = escapeHtmlAttr(seo.description);
    const replaceContent = (source: string, property: string, value: string): string => {
      const pattern = new RegExp(
        `<meta\\s+(?:property|name)="${property}"\\s+content="[^"]*"\\s*/?>`,
        "i"
      );
      if (pattern.test(source)) {
        return source.replace(pattern, `<meta property="${property}" content="${value}" />`);
      }
      const multiline = new RegExp(
        `<meta\\s+(?:property|name)="${property}"[\\s\\S]*?content="[^"]*"[\\s\\S]*?/>`,
        "i"
      );
      return source.replace(multiline, `<meta property="${property}" content="${value}" />`);
    };

    let result = replaceContent(html, "og:title", title);
    result = replaceContent(result, "og:description", description);
    result = replaceContent(result, "twitter:title", title);
    result = replaceContent(result, "twitter:description", description);

    // 브라우저 탭 제목도 기능에 맞게 바꿉니다(기존에는 홈 제목이 그대로 남았습니다).
    result = result.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);

    // 검색엔진에는 '홈의 중복'이 아니라 기능별 대표 페이지를 정규 주소로 알립니다.
    const canonicalPath = FEATURE_CANONICAL_PATHS[key];
    if (canonicalPath) {
      const canonicalUrl = escapeHtmlAttr(`${siteUrl}${canonicalPath}`);
      result = result.replace(
        /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
        `<link rel="canonical" href="${canonicalUrl}" />`
      );
      result = replaceContent(result, "og:url", canonicalUrl);
    }
    return result;
  };

  app.get("/robots.txt", (req, res) => {
    const siteUrl = resolvePublicSiteUrl(req);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(
      `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\n\nSitemap: ${siteUrl}/sitemap.xml\n`
    );
  });

  app.get("/sitemap.xml", (req, res) => {
    const siteUrl = resolvePublicSiteUrl(req);
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    // 쿼리 주소(?feature=…) 대신 자기 canonical을 가진 경로만 싣습니다.
    res.send(renderSitemap(siteUrl));
  });

  app.get("/privacy.html", (req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    const privacyPath = path.join(process.cwd(), "public", "privacy.html");
    if (fs.existsSync(privacyPath)) {
      return res.sendFile(privacyPath);
    }
    res.status(404).send("Privacy policy not found");
  });

  const sendTermsPage = (res: express.Response) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    const termsPath = path.join(process.cwd(), "public", "terms.html");
    if (fs.existsSync(termsPath)) {
      return res.sendFile(termsPath);
    }
    res.status(404).send("Terms of service not found");
  };
  app.get("/terms", (req, res) => sendTermsPage(res));
  app.get("/terms.html", (req, res) => sendTermsPage(res));
  app.get("/refund", (req, res) => sendTermsPage(res));

  // 검색 유입용 정적 랜딩 페이지(/saju, /today, /compat, /tarot, /naming, /gwansang, /2027).
  // SPA 껍데기(본문 0자) 대신 제목·본문·자기 canonical·FAQ 구조화 데이터가 있는 HTML을 보냅니다.
  const sendLandingPage = (req: express.Request, res: express.Response) => {
    const page = getLandingPage(req.path);
    const siteUrl = resolvePublicSiteUrl(req);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=600");
    if (!page) {
      res.status(404);
      res.setHeader("X-Robots-Tag", "noindex");
      return res.send(renderNotFoundHtml(siteUrl, req.path));
    }
    res.setHeader("X-Robots-Tag", "index, follow");
    return res.send(renderLandingPageHtml(page, siteUrl));
  };
  app.get(
    LANDING_PAGES.map((page) => page.path),
    sendLandingPage
  );

  // 숏폼 기획안 생성기(/shorts): 첫 화면에서 바로 열리는 별도 페이지.
  // dist/는 빌드 결과(운영), public/은 개발 모드에서 쓰는 원본입니다.
  const sendShortsPage = (req: express.Request, res: express.Response) => {
    const candidates = [
      path.join(process.cwd(), "dist", "shorts.html"),
      path.join(process.cwd(), "public", "shorts.html")
    ];
    const pagePath = candidates.find((candidate) => fs.existsSync(candidate));
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=600");
    res.setHeader("X-Robots-Tag", "index, follow");
    if (!pagePath) {
      res.status(404).type("text/plain; charset=utf-8").send("shorts.html not found");
      return;
    }
    res.sendFile(pagePath);
  };
  app.get(["/shorts", "/shorts/", "/shorts.html"], sendShortsPage);

  app.get("/developer-header.jpg", (req, res) => {
    const headerPath = path.join(process.cwd(), "public", "developer-header.jpg");
    if (fs.existsSync(headerPath)) {
      res.setHeader("Content-Type", "image/jpeg");
      return res.sendFile(headerPath);
    }
    res.status(404).send("developer-header.jpg not found");
  });

  app.get("/download/developer-header.jpg", (req, res) => {
    const headerPath = path.join(process.cwd(), "public", "developer-header.jpg");
    if (fs.existsSync(headerPath)) {
      return res.download(headerPath, "any1-developer-header-4096x2304.jpg");
    }
    res.status(404).send("developer-header.jpg not found");
  });

  app.options("/api/market/quote", (_req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    return res.status(204).end();
  });

  app.get("/api/market/quote", async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Cache-Control", "no-store");

    const rawSymbol = String(req.query.symbol || "").trim().toUpperCase();
    const requestedMarket = String(req.query.market || "").trim().toUpperCase();

    if (!rawSymbol || !/^[A-Z0-9.-]{1,12}$/.test(rawSymbol)) {
      return res.status(400).json({ error: "유효한 종목코드(티커)를 입력해 주세요." });
    }

    const market: "KR" | "US" =
      requestedMarket === "KR" || (/^\d{6}$/.test(rawSymbol) && requestedMarket !== "US")
        ? "KR"
        : "US";

    try {
      if (market === "KR") {
        if (!/^[A-Z0-9]{6}$/.test(rawSymbol)) {
          return res.status(400).json({ error: "한국 주식은 6자리 종목코드(예: 005930)여야 합니다." });
        }
        const naverRes = await fetch(
          `https://polling.finance.naver.com/api/realtime/domestic/stock/${encodeURIComponent(rawSymbol)}`,
          {
            headers: { "User-Agent": "Mozilla/5.0" },
            signal: AbortSignal.timeout(5000),
          }
        );
        if (naverRes.ok) {
          const naverData: any = await naverRes.json();
          const item = naverData?.datas?.[0];
          const parsedPrice = Number(String(item?.closePrice || "").replace(/,/g, ""));
          if (item && Number.isFinite(parsedPrice) && parsedPrice > 0) {
            const diffSigned = Number(String(item?.compareToPreviousClosePrice || "0").replace(/,/g, "")) || 0;
            const ratio = Number(item?.fluctuationsRatio) || 0;
            const prevClose = ratio !== 0 && Number.isFinite(diffSigned)
              ? Math.round(parsedPrice - (ratio < 0 ? -Math.abs(diffSigned) : Math.abs(diffSigned)))
              : parsedPrice;
            return res.json({
              symbol: rawSymbol,
              market: "KR",
              name: item.stockName || rawSymbol,
              price: parsedPrice,
              prevClose: prevClose > 0 ? prevClose : parsedPrice,
              changePct: ratio,
              currency: "KRW",
              marketStatus: item.marketStatus || "UNKNOWN",
              source: "Naver 실시간",
              updatedAt: new Date().toISOString(),
            });
          }
        }

        // Fallback to Yahoo Finance for KR (.KS / .KQ)
        for (const suffix of [".KS", ".KQ"]) {
          const yRes = await fetch(
            `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(rawSymbol + suffix)}?interval=1m&range=1d`,
            { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(5000) }
          );
          if (!yRes.ok) continue;
          const yData: any = await yRes.json();
          const meta = yData?.chart?.result?.[0]?.meta;
          const price = Number(meta?.regularMarketPrice);
          if (Number.isFinite(price) && price > 0) {
            const prevClose = Number(meta?.chartPreviousClose) || price;
            const changePct = prevClose > 0 ? Number((((price - prevClose) / prevClose) * 100).toFixed(2)) : 0;
            return res.json({
              symbol: rawSymbol,
              market: "KR",
              name: meta?.shortName || rawSymbol,
              price: Math.round(price),
              prevClose: Math.round(prevClose),
              changePct,
              currency: "KRW",
              marketStatus: meta?.marketState || "UNKNOWN",
              source: "Yahoo 실시간",
              updatedAt: new Date().toISOString(),
            });
          }
        }
        return res.status(404).json({ error: `한국 종목(${rawSymbol}) 시세를 찾지 못했습니다.` });
      }

      // US stock via Yahoo Finance
      const yRes = await fetch(
        `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(rawSymbol)}?interval=1m&range=1d`,
        { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(5000) }
      );
      if (!yRes.ok) {
        return res.status(404).json({ error: `미국 종목(${rawSymbol}) 시세를 조회할 수 없습니다.` });
      }
      const yData: any = await yRes.json();
      const meta = yData?.chart?.result?.[0]?.meta;
      const extPrice =
        meta?.marketState === "POST" && Number(meta?.postMarketPrice) > 0
          ? Number(meta.postMarketPrice)
          : meta?.marketState === "PRE" && Number(meta?.preMarketPrice) > 0
            ? Number(meta.preMarketPrice)
            : Number(meta?.regularMarketPrice);
      const price = Number.isFinite(extPrice) && extPrice > 0 ? extPrice : Number(meta?.regularMarketPrice);

      if (!Number.isFinite(price) || price <= 0) {
        return res.status(404).json({ error: `미국 종목(${rawSymbol}) 유효한 가격 데이터가 없습니다.` });
      }

      const prevClose = Number(meta?.chartPreviousClose || meta?.previousClose) || price;
      const changePct = prevClose > 0 ? Number((((price - prevClose) / prevClose) * 100).toFixed(2)) : 0;
      return res.json({
        symbol: rawSymbol,
        market: "US",
        name: meta?.shortName || rawSymbol,
        price,
        prevClose,
        changePct,
        currency: meta?.currency || "USD",
        marketStatus: meta?.marketState || "REGULAR",
        source: "Yahoo 실시간",
        updatedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      return res.status(502).json({ error: "시세 서버 연결 지연: " + (err?.message || "unknown") });
    }
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "요청하신 API 경로를 찾을 수 없습니다." });
  });

  // Never expose server bundles or source maps from the public web root.
  // dist/server.cjs and dist/server.cjs.map sit next to the built frontend, so
  // express.static would otherwise hand the whole server source (with any
  // embedded keys and logic) to anyone who asks for /server.cjs.
  app.use((req, res, next) => {
    let requestPath = req.path || "/";
    try {
      requestPath = decodeURIComponent(requestPath);
    } catch {
      return res.status(404).type("text/plain; charset=utf-8").send("Not Found");
    }
    const normalized = requestPath.replace(/\\/g, "/").replace(/\/{2,}/g, "/").toLowerCase();
    const isServerBundle = /(^|\/)server(\.cjs|\.js|\.mjs|\.ts|\.jsx|\.tsx)?(\.map)?$/.test(normalized);
    if (isServerBundle || normalized.endsWith(".map")) {
      return res.status(404).type("text/plain; charset=utf-8").send("Not Found");
    }
    next();
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          if (/[\\/]assets[\\/]/.test(filePath)) {
            // Vite가 파일명에 해시를 붙이므로 내용이 바뀌면 주소도 바뀝니다.
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          } else if (/\.(mp4|webm|m4a|mp3|jpg|jpeg|png|webp|avif|gif|svg|ico|woff2?)$/i.test(filePath)) {
            // public/ 아래 영상·이미지는 이름이 고정이라 하루만 캐시합니다(무료 대역폭 5GB 절약).
            res.setHeader("Cache-Control", "public, max-age=86400");
          } else {
            res.setHeader("Cache-Control", "public, max-age=600");
          }
        },
      })
    );

    const sendAppShell = (req: express.Request, res: express.Response) => {
      const indexPath = path.join(distPath, "index.html");
      try {
        const rawHtml = fs.readFileSync(indexPath, "utf-8");
        res.type("html").send(injectSeoHeadMetadata(rawHtml, req));
      } catch {
        res.sendFile(indexPath);
      }
    };

    // 앱 화면(SPA)은 첫 화면에서만 엽니다.
    app.get("/", sendAppShell);

    // 그 밖의 없는 주소는 200 껍데기 대신 404로 응답합니다(soft 404 정리).
    app.use((req, res) => {
      if (req.method !== "GET" && req.method !== "HEAD") {
        return res.status(404).type("text/plain; charset=utf-8").send("Not Found");
      }
      const siteUrl = resolvePublicSiteUrl(req);
      res.status(404);
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("X-Robots-Tag", "noindex");
      res.setHeader("Cache-Control", "public, max-age=600");
      res.send(renderNotFoundHtml(siteUrl, req.path));
    });
  }

  // 외부 저장소의 누적 통계·방문 장부를 먼저 불러옵니다(최대 6초만 기다림 — 느려도 사이트는 바로 뜽니다).
  // 순서가 중요합니다: 방문 통계(로컬 초기본 백필)를 먼저 불러온 뒤 방문 장부를 복원해야
  // 복원된 최근 방문이 방문 통계에 중복 해시로 다시 더해지지 않습니다.
  await Promise.race([
    (async () => {
      await visitorStatsSync.hydrate();
      await visitsLedgerSync.hydrate();
    })(),
    new Promise((resolve) => setTimeout(resolve, 6000))
  ]);
  await Promise.race([
    usageTracker.ready,
    new Promise((resolve) => setTimeout(resolve, 4000))
  ]);

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    void generatePngIcons();
    // Fill in locations for earlier visits that were stored as "Unknown" without blocking traffic.
    setTimeout(() => {
      void backfillUnknownVisitLocations();
    }, 6000);
  });
}

startServer();
