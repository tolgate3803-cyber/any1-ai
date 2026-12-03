import { useMemo, useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  Loader2,
  Monitor,
  Play,
  RotateCcw,
  Send,
  Smartphone,
  Sparkles,
  Terminal,
  Video,
  Wand2
} from 'lucide-react';

export interface ExtractedSourceInfo {
  youtubeId?: string;
  youtubeTitle?: string;
  youtubeAuthor?: string;
  canonicalUrl?: string;
  urlCount?: number;
}

export type CodeFormatHint = 'auto' | 'html' | 'fragment' | 'react';

interface ParsedCodeFile {
  id: string;
  filename: string;
  language: string;
  code: string;
  isPreviewable: boolean;
  formatHint: CodeFormatHint;
}

interface SandboxLogEntry {
  id: number;
  level: 'log' | 'warn' | 'error';
  message: string;
}

interface WebProgramWorkbenchProps {
  response: string;
  extractedSource?: ExtractedSourceInfo | null;
  loading?: boolean;
  isDirectSandbox?: boolean;
  directFormatHint?: CodeFormatHint;
  adminKeylessMode?: boolean;
  onIterate?: (followUpPrompt: string) => void;
}

const LANG_EXT_MAP: Record<string, string> = {
  html: 'index.html',
  htm: 'index.html',
  tsx: 'App.tsx',
  ts: 'index.ts',
  typescript: 'index.ts',
  jsx: 'App.jsx',
  js: 'app.js',
  javascript: 'app.js',
  css: 'styles.css',
  python: 'main.py',
  py: 'main.py',
  json: 'package.json',
  bash: 'setup.sh',
  sh: 'setup.sh',
  sql: 'schema.sql',
  env: '.env.example'
};

export function detectCodeKind(rawCode: string, language = '', hint: CodeFormatHint = 'auto'): 'html' | 'react' | 'fragment' {
  if (hint === 'html' || hint === 'react' || hint === 'fragment') return hint;
  const trimmed = (rawCode || '').trim();
  const lang = (language || '').toLowerCase();

  if (lang === 'html' || lang === 'htm' || /<!doctype\s+html/i.test(trimmed) || (/<html[\s>]/i.test(trimmed) && /<body[\s>]/i.test(trimmed))) {
    return 'html';
  }
  if (
    lang === 'tsx' ||
    lang === 'jsx' ||
    /\bfrom\s+['"]react['"]/.test(trimmed) ||
    /\buseState\s*\(|\buseEffect\s*\(|export\s+default\s+function\s+[A-Z]|className=/.test(trimmed)
  ) {
    return 'react';
  }
  return 'fragment';
}

export function buildStandaloneHtmlPackage(
  rawCode: string,
  language = 'html',
  hint: CodeFormatHint = 'auto'
): { standaloneHtml: string; sandboxSrcDoc: string; kind: 'html' | 'react' | 'fragment' } {
  const code = (rawCode || '').trim();
  const kind = detectCodeKind(code, language, hint);
  const safeCloseScript = (s: string) => s.replace(/<\/script>/gi, '<\\/script>');

  const apiBaseOrigin =
    typeof window !== 'undefined' && window.location && window.location.origin !== 'null'
      ? window.location.origin
      : '';

  const bridgeScript = `<script>
(function(){
  window.__ANY1_API_BASE__ = ${JSON.stringify(apiBaseOrigin)};
  // Safe in-memory Storage shim when running inside an opaque-origin sandbox (no allow-same-origin)
  function installStorageShim(propName) {
    try {
      var s = window[propName];
      var testKey = '__any1_test__';
      s.setItem(testKey, '1');
      s.removeItem(testKey);
    } catch (err) {
      var mem = {};
      var memStorage = {
        getItem: function(k) { return Object.prototype.hasOwnProperty.call(mem, String(k)) ? mem[String(k)] : null; },
        setItem: function(k, v) { mem[String(k)] = String(v); },
        removeItem: function(k) { delete mem[String(k)]; },
        clear: function() { mem = {}; },
        key: function(i) { var keys = Object.keys(mem); return keys[i] || null; },
        get length() { return Object.keys(mem).length; }
      };
      try {
        Object.defineProperty(window, propName, { configurable: true, enumerable: true, value: memStorage });
      } catch (e2) {}
    }
  }
  installStorageShim('localStorage');
  installStorageShim('sessionStorage');

  function send(level, args) {
    try {
      var msg = Array.prototype.slice.call(args).map(function(a) {
        if (typeof a === 'object') {
          try { return JSON.stringify(a); } catch(e) { return String(a); }
        }
        return String(a);
      }).join(' ');
      if (level === 'warn' && msg.indexOf('cdn.tailwindcss.com should not be used in production') !== -1) {
        return;
      }
      window.parent.postMessage({ type: 'ANY1_SANDBOX_LOG', level: level, message: msg }, '*');
    } catch(e) {}
  }
  var origLog = console.log;
  var origWarn = console.warn;
  var origErr = console.error;
  console.log = function() { send('log', arguments); return origLog.apply(console, arguments); };
  console.warn = function() { send('warn', arguments); return origWarn.apply(console, arguments); };
  console.error = function() { send('error', arguments); return origErr.apply(console, arguments); };
  window.addEventListener('error', function(ev) {
    send('error', ['[Runtime Error] ' + (ev.message || 'Unknown error') + (ev.lineno ? ' (Line ' + ev.lineno + ')' : '')]);
  });
  window.addEventListener('unhandledrejection', function(ev) {
    send('error', ['[Promise Error] ' + (ev.reason && ev.reason.message ? ev.reason.message : String(ev.reason))]);
  });
})();
</script>`;

  let standaloneHtml = '';

  if (kind === 'html') {
    standaloneHtml = /<!doctype\s+html|<html[\s>]/i.test(code)
      ? code
      : `<!DOCTYPE html>\n<html lang="ko">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>Any1 Standalone App</title>\n  <script src="https://cdn.tailwindcss.com"></script>\n</head>\n<body class="bg-slate-950 text-slate-100 min-h-screen">\n${code}\n</body>\n</html>`;
  } else if (kind === 'react') {
    // Extract imported icon names from lucide-react so JSX icon tags render cleanly offline/standalone
    const lucideNames = new Set<string>();
    const lucideImportRegex = /import\s*\{([^}]+)\}\s*from\s*['"]lucide-react['"]\s*;?/g;
    let m: RegExpExecArray | null;
    while ((m = lucideImportRegex.exec(code)) !== null) {
      m[1].split(',').forEach((part) => {
        const clean = part.trim().split(/\s+as\s+/).pop()?.trim();
        if (clean && /^[A-Z][A-Za-z0-9_]*$/.test(clean)) {
          lucideNames.add(clean);
        }
      });
    }

    // Find default exported component name or fallback to App
    let rootComponent = 'App';
    const defFnMatch = code.match(/export\s+default\s+function\s+([A-Z][A-Za-z0-9_]*)/);
    const defIdMatch = code.match(/export\s+default\s+([A-Z][A-Za-z0-9_]*)\s*;?/);
    const constCompMatch = code.match(/(?:const|function)\s+([A-Z][A-Za-z0-9_]*)\s*(?::[^=]+)?=/);
    if (defFnMatch?.[1]) rootComponent = defFnMatch[1];
    else if (defIdMatch?.[1]) rootComponent = defIdMatch[1];
    else if (constCompMatch?.[1]) rootComponent = constCompMatch[1];

    const strippedCode = code
      .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"]\s*;?\s*$/gm, '')
      .replace(/^\s*import\s+['"][^'"]+['"]\s*;?\s*$/gm, '')
      .replace(/export\s+default\s+function\s+/g, 'function ')
      .replace(/export\s+default\s+[A-Z][A-Za-z0-9_]*\s*;?\s*$/gm, '')
      .replace(/\bexport\s+(?=(?:const|let|var|function|class)\b)/g, '')
      .trim();

    const iconStubs = Array.from(lucideNames)
      .map(
        (name) =>
          `const ${name} = ({ size = 16, className = '' }) => React.createElement('span', { className: 'inline-flex items-center justify-center ' + className, style: { width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.72)) }, 'aria-hidden': true }, '◆');`
      )
      .join('\n    ');

    standaloneHtml = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>React Standalone App</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
  <script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
  <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen font-sans">
  <div id="root"></div>
  <script type="text/babel" data-presets="react,typescript">
    const { useState, useEffect, useRef, useMemo, useCallback, useReducer, createContext, useContext } = React;
    ${iconStubs}

    ${safeCloseScript(strippedCode)}

    const rootEl = document.getElementById('root');
    if (typeof ${rootComponent} !== 'undefined') {
      ReactDOM.createRoot(rootEl).render(React.createElement(${rootComponent}));
    } else {
      rootEl.innerHTML = '<div style="padding:24px;color:#fbbf24;font-family:monospace;">컴포넌트를 찾을 수 없습니다. export default function App() 형태로 작성해 주세요.</div>';
    }
  </script>
</body>
</html>`;
  } else {
    // Fragment: HTML + CSS + JS, or plain JS script
    const hasHtmlTag = /<[a-zA-Z][\s\S]*>/.test(code);
    const bodyContent = hasHtmlTag
      ? code
      : `<div id="app" class="max-w-3xl mx-auto p-6 space-y-4">
  <div class="p-4 rounded-xl bg-slate-900 border border-slate-800">
    <div class="text-xs font-bold text-amber-300 mb-2">JavaScript 실행 출력</div>
    <pre id="output" class="text-sm text-emerald-300 whitespace-pre-wrap font-mono"></pre>
  </div>
</div>
<script>
  (function() {
    var outEl = document.getElementById('output');
    var origLog = console.log;
    console.log = function() {
      var line = Array.prototype.slice.call(arguments).map(function(a) {
        return typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a);
      }).join(' ');
      if (outEl) outEl.textContent += line + '\\n';
      origLog.apply(console, arguments);
    };
  })();
  ${safeCloseScript(code)}
</script>`;

    standaloneHtml = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Any1 Program Preview</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen font-sans">
${bodyContent}
</body>
</html>`;
  }

  // Inject console/error telemetry bridge ONLY into sandboxSrcDoc (keep standaloneHtml clean for external copy/download!)
  let sandboxSrcDoc = standaloneHtml;
  if (/<head[\s>]/i.test(sandboxSrcDoc)) {
    sandboxSrcDoc = sandboxSrcDoc.replace(/<head([^>]*)>/i, `<head$1>\n${bridgeScript}`);
  } else if (/<html[\s>]/i.test(sandboxSrcDoc)) {
    sandboxSrcDoc = sandboxSrcDoc.replace(/<html([^>]*)>/i, `<html$1>\n<head>${bridgeScript}</head>`);
  } else {
    sandboxSrcDoc = `${bridgeScript}\n${sandboxSrcDoc}`;
  }

  return { standaloneHtml, sandboxSrcDoc, kind };
}

function parseGeneratedArtifacts(
  markdown: string,
  directFormatHint: CodeFormatHint = 'auto'
): {
  files: ParsedCodeFile[];
  narrativeMarkdown: string;
} {
  if (!markdown) {
    return { files: [], narrativeMarkdown: '' };
  }

  const codeBlockRegex = /```([a-zA-Z0-9_.-]*)\s*\n([\s\S]*?)```/g;
  const files: ParsedCodeFile[] = [];
  const usedNames = new Map<string, number>();

  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = codeBlockRegex.exec(markdown)) !== null) {
    index += 1;
    const rawLang = (match[1] || 'txt').toLowerCase().trim();
    const rawCode = match[2].replace(/\s+$/, '');
    if (!rawCode.trim()) continue;

    const firstLine = rawCode.split('\n')[0] || '';
    const fnMatch =
      firstLine.match(/<!--\s*filename:\s*([^>\s]+)\s*-->/i) ||
      firstLine.match(/(?:\/\/|#)\s*filename:\s*([^\s]+)/i);

    let baseFilename = fnMatch?.[1]?.trim() || LANG_EXT_MAP[rawLang] || `module-${index}.${rawLang || 'txt'}`;
    if (rawLang === 'env' || baseFilename.includes('.env')) {
      baseFilename = '.env.example';
    }

    const prevCount = usedNames.get(baseFilename) || 0;
    usedNames.set(baseFilename, prevCount + 1);
    const finalFilename =
      prevCount === 0
        ? baseFilename
        : baseFilename.includes('.')
          ? baseFilename.replace(/(\.[^.]+)$/, `-${prevCount + 1}$1`)
          : `${baseFilename}-${prevCount + 1}`;

    const isPreviewable =
      rawLang === 'html' ||
      rawLang === 'htm' ||
      rawLang === 'tsx' ||
      rawLang === 'jsx' ||
      rawLang === 'js' ||
      rawLang === 'javascript' ||
      /<!doctype\s+html|<html[\s>]|<div[\s>]|export\s+default\s+function/i.test(rawCode);

    files.push({
      id: `file-${index}-${finalFilename}`,
      filename: finalFilename,
      language: rawLang || 'text',
      code: rawCode,
      isPreviewable,
      formatHint: directFormatHint
    });
  }

  const narrativeMarkdown = markdown
    .replace(codeBlockRegex, (_full, lang) => {
      const label = (lang || 'code').toUpperCase();
      return `\n> **[생성된 코드 포함: \`${label}\`]** — 상단 **[코드 편집 · 다른곳에 복사 실행]** 또는 **[실시간 실행 미리보기]** 탭에서 바로 실행 및 복사하실 수 있습니다.\n`;
    })
    .trim();

  return { files, narrativeMarkdown };
}

export default function WebProgramWorkbench({
  response,
  extractedSource,
  loading = false,
  isDirectSandbox = false,
  directFormatHint = 'auto',
  adminKeylessMode = false,
  onIterate
}: WebProgramWorkbenchProps) {
  const { files: parsedFiles, narrativeMarkdown } = useMemo(
    () => parseGeneratedArtifacts(response, directFormatHint),
    [response, directFormatHint]
  );

  const [editableCodes, setEditableCodes] = useState<Record<string, string>>({});
  const [selectedFileId, setSelectedFileId] = useState<string>(parsedFiles[0]?.id || '');
  const [activeTab, setActiveTab] = useState<'preview' | 'code' | 'guide'>('preview');
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>('desktop');
  const [previewNonce, setPreviewNonce] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedStandalone, setCopiedStandalone] = useState(false);
  const [followUpInput, setFollowUpInput] = useState('');
  const [sandboxLogs, setSandboxLogs] = useState<SandboxLogEntry[]>([]);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    const initialMap: Record<string, string> = {};
    parsedFiles.forEach((f) => {
      initialMap[f.id] = f.code;
    });
    setEditableCodes(initialMap);

    const defaultPreviewFile =
      parsedFiles.find((f) => f.isPreviewable && /<!doctype\s+html|<html/i.test(f.code)) ||
      parsedFiles.find((f) => f.isPreviewable) ||
      parsedFiles[0];

    setSelectedFileId(defaultPreviewFile?.id || parsedFiles[0]?.id || '');
    setActiveTab(defaultPreviewFile?.isPreviewable ? 'preview' : parsedFiles.length > 0 ? 'code' : 'guide');
    setSandboxLogs([]);
    setPreviewNonce((n) => n + 1);
  }, [parsedFiles]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const payload = event.data;
      if (payload && payload.type === 'ANY1_SANDBOX_LOG' && typeof payload.message === 'string') {
        const lvl = payload.level === 'error' || payload.level === 'warn' ? payload.level : 'log';
        setSandboxLogs((prev) => [
          ...prev.slice(-24),
          { id: Date.now() + Math.random(), level: lvl, message: payload.message }
        ]);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const activeFile = parsedFiles.find((f) => f.id === selectedFileId) || parsedFiles[0] || null;
  const activeCode = activeFile ? (editableCodes[activeFile.id] ?? activeFile.code) : '';

  const previewTargetFile =
    (activeFile?.isPreviewable ? activeFile : null) ||
    parsedFiles.find((f) => f.isPreviewable && /<!doctype\s+html|<html/i.test(editableCodes[f.id] ?? f.code)) ||
    parsedFiles.find((f) => f.isPreviewable) ||
    null;

  const previewCode = previewTargetFile ? (editableCodes[previewTargetFile.id] ?? previewTargetFile.code) : '';

  const compiledPreview = useMemo(() => {
    if (!previewTargetFile) return null;
    return buildStandaloneHtmlPackage(previewCode, previewTargetFile.language, previewTargetFile.formatHint);
  }, [previewTargetFile, previewCode]);

  const compiledActiveStandalone = useMemo(() => {
    if (!activeFile) return null;
    return buildStandaloneHtmlPackage(activeCode, activeFile.language, activeFile.formatHint);
  }, [activeFile, activeCode]);

  const handleCopyText = async (text: string, badgeId: string) => {
    try {
      await navigator.clipboard.writeText(text);
      if (badgeId === '__standalone__') {
        setCopiedStandalone(true);
        setTimeout(() => setCopiedStandalone(false), 2200);
      } else {
        setCopiedId(badgeId);
        setTimeout(() => setCopiedId((prev) => (prev === badgeId ? null : prev)), 2000);
      }
    } catch (err) {
      console.error('Copy failed:', err);
    }
  };

  const handleDownloadStandalone = () => {
    const html = compiledPreview?.standaloneHtml || compiledActiveStandalone?.standaloneHtml;
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'any1-program.html';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadRawFile = (file: ParsedCodeFile, code: string) => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.filename.split('/').pop() || 'program.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleIterateSubmit = () => {
    const trimmed = followUpInput.trim();
    if (!trimmed || loading || !onIterate) return;
    setFollowUpInput('');
    onIterate(trimmed);
  };

  if (!parsedFiles.length) {
    return (
      <div className="space-y-4">
        {extractedSource?.youtubeTitle && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-400/35 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-200 font-bold">
              <Video size={14} className="text-emerald-400 shrink-0" />
              <span>참고 유튜브 분석 반영됨: {extractedSource.youtubeTitle}</span>
            </div>
            {extractedSource.youtubeAuthor && (
              <span className="text-[11px] text-emerald-200/75 font-mono">{extractedSource.youtubeAuthor}</span>
            )}
          </div>
        )}
        <div className="text-text-light leading-relaxed font-medium prose prose-invert max-w-none pt-2 pr-8">
          <ReactMarkdown>{response}</ReactMarkdown>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 font-sans">
      {/* Status Banners */}
      <div className="space-y-2">
        {extractedSource?.youtubeTitle && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-400/35 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-emerald-200 font-bold min-w-0">
              <Video size={15} className="text-emerald-400 shrink-0" />
              <span className="truncate">
                참고 유튜브 영상 분석 반영: <strong className="text-white">{extractedSource.youtubeTitle}</strong>
              </span>
            </div>
            {extractedSource.youtubeAuthor && (
              <span className="text-[11px] text-emerald-300/80 font-mono shrink-0">
                채널: {extractedSource.youtubeAuthor}
              </span>
            )}
          </div>
        )}

        {adminKeylessMode && (
          <div className="px-3.5 py-2 rounded-xl bg-sky-500/10 border border-sky-400/30 flex flex-wrap items-center justify-between gap-2 text-[11px] text-sky-200">
            <span className="font-bold">⚡ 관리자 무키 테스트 엔진으로 즉시 생성 · 실행됨 (API 키 등록 없이 바로 동작 테스트 가능)</span>
          </div>
        )}
      </div>

      {/* Workbench Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#1D2B46] pr-20">
        <div className="flex flex-wrap items-center gap-2">
          {compiledPreview && (
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'preview'
                  ? 'bg-neon text-bg-dark shadow-lg'
                  : 'bg-[#0B1426] text-text-light/75 border border-[#1D2B46] hover:border-neon/50 hover:text-white'
              }`}
            >
              <Eye size={14} />
              <span>실시간 실행 미리보기</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('code')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'code'
                ? 'bg-neon text-bg-dark shadow-lg'
                : 'bg-[#0B1426] text-text-light/75 border border-[#1D2B46] hover:border-neon/50 hover:text-white'
            }`}
          >
            <Code2 size={14} />
            <span>코드 편집 · 다른곳에 복사 실행 ({parsedFiles.length})</span>
          </button>
          {!isDirectSandbox && (
            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'guide'
                  ? 'bg-neon text-bg-dark shadow-lg'
                  : 'bg-[#0B1426] text-text-light/75 border border-[#1D2B46] hover:border-neon/50 hover:text-white'
              }`}
            >
              <Sparkles size={14} />
              <span>설계 · 실행 가이드</span>
            </button>
          )}
        </div>

        {(compiledPreview || compiledActiveStandalone) && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                handleCopyText(
                  compiledPreview?.standaloneHtml || compiledActiveStandalone?.standaloneHtml || '',
                  '__standalone__'
                )
              }
              className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500 text-emerald-200 hover:text-bg-dark border border-emerald-400/50 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              {copiedStandalone ? <Check size={13} /> : <Copy size={13} />}
              <span>{copiedStandalone ? '완성 HTML 복사됨!' : '다른 곳에서 바로 실행용 HTML 복사'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadStandalone}
              className="px-3.5 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500 text-sky-300 hover:text-bg-dark border border-sky-400/40 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Download size={13} />
              <span>HTML 파일 저장</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: Sandboxed Live Preview */}
      {activeTab === 'preview' && compiledPreview && (
        <div className="border border-[#1D2B46] bg-[#0B1426] rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 bg-[#070D19] border-b border-[#1D2B46] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px] font-bold text-emerald-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>
                프로그램 직접 동작 중 ({compiledPreview.kind === 'react' ? 'React 자동 번들 실행' : 'HTML5 즉시 실행'})
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewportMode('desktop')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  viewportMode === 'desktop'
                    ? 'bg-neon/20 text-neon border border-neon/40'
                    : 'text-text-light/60 hover:text-white border border-transparent'
                }`}
              >
                <Monitor size={12} />
                <span>데스크톱</span>
              </button>
              <button
                type="button"
                onClick={() => setViewportMode('mobile')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  viewportMode === 'mobile'
                    ? 'bg-neon/20 text-neon border border-neon/40'
                    : 'text-text-light/60 hover:text-white border border-transparent'
                }`}
              >
                <Smartphone size={12} />
                <span>모바일</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSandboxLogs([]);
                  setPreviewNonce((n) => n + 1);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#0B1426] hover:bg-white/10 border border-[#1D2B46] text-[11px] font-bold text-text-light/80 flex items-center gap-1 cursor-pointer"
                title="미리보기 처음부터 다시 실행"
              >
                <RotateCcw size={12} />
                <span>다시 실행</span>
              </button>
            </div>
          </div>

          <div className="p-3 sm:p-4 bg-[#050914] flex justify-center">
            <iframe
              ref={iframeRef}
              key={previewNonce}
              title="프로그램 실시간 실행 미리보기"
              srcDoc={compiledPreview.sandboxSrcDoc}
              sandbox="allow-scripts allow-forms"
              className={`bg-white rounded-xl border border-[#1D2B46] transition-all duration-300 ${
                viewportMode === 'mobile' ? 'w-[390px] max-w-full h-[640px]' : 'w-full h-[600px]'
              }`}
            />
          </div>

          {sandboxLogs.length > 0 && (
            <div className="px-4 py-3 bg-[#070D19] border-t border-[#1D2B46] space-y-1.5 max-h-40 overflow-y-auto">
              <div className="flex items-center justify-between text-[11px] font-bold text-text-light/65">
                <span className="flex items-center gap-1.5">
                  <Terminal size={12} className="text-sky-400" /> 실행 콘솔 출력 ({sandboxLogs.length})
                </span>
                <button
                  type="button"
                  onClick={() => setSandboxLogs([])}
                  className="text-[10px] text-text-light/45 hover:text-white cursor-pointer"
                >
                  지우기
                </button>
              </div>
              {sandboxLogs.map((entry) => (
                <div
                  key={entry.id}
                  className={`text-[11px] font-mono break-all ${
                    entry.level === 'error'
                      ? 'text-rose-400'
                      : entry.level === 'warn'
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                  }`}
                >
                  [{entry.level.toUpperCase()}] {entry.message}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Editable Code Viewer & Standalone Copy */}
      {activeTab === 'code' && activeFile && (
        <div className="border border-[#1D2B46] bg-[#0B1426] rounded-2xl overflow-hidden space-y-0">
          <div className="px-3 py-2.5 bg-[#070D19] border-b border-[#1D2B46] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {parsedFiles.map((file) => (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => setSelectedFileId(file.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                    file.id === activeFile.id
                      ? 'bg-neon/20 text-neon border border-neon/45'
                      : 'bg-[#0B1426] text-text-light/65 border border-[#1D2B46] hover:text-white'
                  }`}
                >
                  <FileCode2 size={12} />
                  <span>{file.filename}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeFile.isPreviewable && (
                <button
                  type="button"
                  onClick={() => {
                    setSandboxLogs([]);
                    setPreviewNonce((n) => n + 1);
                    setActiveTab('preview');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-neon hover:bg-[#f2d488] text-bg-dark text-[11px] font-black flex items-center gap-1 transition-all cursor-pointer"
                >
                  <Play size={12} />
                  <span>수정한 코드 즉시 실행</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleCopyText(activeCode, activeFile.id)}
                className="px-3 py-1.5 rounded-lg bg-[#0B1426] hover:bg-white/10 text-text-light border border-[#1D2B46] text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer"
              >
                {copiedId === activeFile.id ? <Check size={12} /> : <Copy size={12} />}
                <span>{copiedId === activeFile.id ? '원본 복사됨' : '원본 코드만 복사'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadRawFile(activeFile, activeCode)}
                className="px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500 text-sky-300 hover:text-bg-dark border border-sky-400/35 text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer"
              >
                <Download size={12} />
                <span>파일 저장</span>
              </button>
            </div>
          </div>

          <div className="px-4 py-2 bg-[#091224] border-b border-[#1D2B46] text-[11px] text-text-light/65 flex flex-wrap items-center justify-between gap-2">
            <span>
              아래 코드를 직접 수정한 뒤 <strong className="text-neon">[수정한 코드 즉시 실행]</strong>을 누르면 바로 동작을 확인할 수 있습니다.
            </span>
            <span className="text-emerald-300/85">
              다른 곳에서 실행하려면 상단 [다른 곳에서 바로 실행용 HTML 복사]를 누른 뒤 `.html` 파일이나 CodePen에 붙여넣으세요.
            </span>
          </div>

          <textarea
            value={activeCode}
            spellCheck={false}
            onChange={(e) => {
              const nextVal = e.target.value;
              setEditableCodes((prev) => ({ ...prev, [activeFile.id]: nextVal }));
            }}
            className="w-full p-4 sm:p-5 bg-[#050914] text-[12px] leading-relaxed font-mono text-sky-100/95 outline-none min-h-[460px] resize-y border-0"
          />
        </div>
      )}

      {/* TAB 3: Narrative Guide */}
      {activeTab === 'guide' && !isDirectSandbox && (
        <div className="p-5 rounded-2xl bg-[#0B1426] border border-[#1D2B46] text-text-light leading-relaxed prose prose-invert max-w-none prose-sm">
          <ReactMarkdown>{narrativeMarkdown || response}</ReactMarkdown>
        </div>
      )}

      {/* Iterative Program Refinement Bar (when AI generator callback provided) */}
      {onIterate && !isDirectSandbox && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[#0B1426] border border-[#1D2B46] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-neon">
              <Wand2 size={14} />
              <span>생성된 프로그램 기능 추가 · 오류 수정 이어 만들기</span>
            </div>
            <span className="text-[11px] text-text-light/50">
              방금 만든 코드를 유지한 채 원하는 기능을 계속 덧붙일 수 있습니다
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              '지금 만든 프로그램에 실제 사용 가능한 샘플 데이터와 검색·필터 기능을 더 풍부하게 넣어줘',
              '모바일 화면에서도 깨지지 않게 UI 디자인과 다크모드 디테일을 더 고도화해줘',
              '입력값 검증, 오류 메시지 처리, localStorage 자동 저장/불러오기 기능을 추가해줘',
              '이 프론트엔드와 연동되는 실제 Node.js/Express 백엔드 API 코드(server.ts)도 함께 작성해줘'
            ].map((chip, idx) => (
              <button
                key={idx}
                type="button"
                disabled={loading}
                onClick={() => onIterate(chip)}
                className="px-3 py-1.5 rounded-xl bg-[#070D19] hover:bg-neon hover:text-bg-dark border border-[#1D2B46] hover:border-neon text-[11px] font-bold text-text-light/80 transition-all cursor-pointer disabled:opacity-40"
              >
                + {chip.length > 34 ? `${chip.slice(0, 34)}...` : chip}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={followUpInput}
              onChange={(e) => setFollowUpInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleIterateSubmit();
                }
              }}
              placeholder="수정하거나 추가할 기능을 입력하세요 (예: 엑셀 CSV 내보내기 버튼과 차트 기능을 추가해줘)..."
              className="flex-grow bg-[#070D19] border border-[#1D2B46] focus:border-neon px-4 py-2.5 text-xs text-text-light placeholder:text-text-light/35 outline-none rounded-xl"
            />
            <button
              type="button"
              disabled={loading || !followUpInput.trim()}
              onClick={handleIterateSubmit}
              className="px-5 py-2.5 rounded-xl bg-neon hover:bg-[#f2d488] text-bg-dark text-xs font-black flex items-center justify-center gap-1.5 transition-all disabled:opacity-40 cursor-pointer shrink-0"
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              <span>수정 반영 생성</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
