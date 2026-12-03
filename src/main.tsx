import { Component, ErrorInfo, ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || '화면을 표시하는 중 일시적인 오류가 발생했습니다.'
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ANY1 AI AppErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#070D19] text-slate-100 flex items-center justify-center p-6 font-sans">
          <div className="max-w-md w-full bg-[#0B1426] border border-[#E6C26D]/40 rounded-2xl p-6 space-y-4 text-center shadow-2xl">
            <div className="text-xs font-extrabold tracking-widest uppercase text-[#E6C26D]">
              ANY1 AI RECOVERY
            </div>
            <h1 className="text-lg font-black text-white">
              일시적인 화면 오류가 발생했습니다
            </h1>
            <p className="text-xs text-slate-300/80 leading-relaxed">
              저장 공간 부족이나 브라우저 일시 오류로 화면이 멈췄습니다. 아래 버튼을 누르면 안전하게 복구됩니다.
            </p>
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('any1_tts_saved_clips');
                  } catch {
                    // ignore
                  }
                  this.setState({ hasError: false, errorMessage: '' });
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#E6C26D] hover:bg-[#f2d488] text-[#070D19] text-xs font-extrabold cursor-pointer transition-colors"
              >
                다시 시도하기
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('any1_tts_saved_clips');
                  } catch {
                    // ignore
                  }
                  window.location.hash = '';
                  window.location.reload();
                }}
                className="flex-1 py-2.5 px-4 rounded-xl border border-white/15 bg-[#070D19] hover:border-[#E6C26D]/50 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                홈으로 새로고침
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);

registerSW({ immediate: true });
