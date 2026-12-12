import { SIDEBAR_ITEMS } from '../types';
import { useAppIconVersion } from '../utils/iconVersion';

interface SidebarProps {
  activeId: string;
  onSelect: (id: string) => void;
}

export default function Sidebar({ activeId, onSelect }: SidebarProps) {
  const iconVersion = useAppIconVersion();

  return (
    <aside className="hidden lg:flex w-64 h-screen bg-[#060B16] border-r border-border-dark flex-col overflow-y-auto sticky top-0 shrink-0">
      <div className="p-6">
        <button
          type="button"
          onClick={() => onSelect('dashboard')}
          className="flex items-center gap-3 mb-9 text-left cursor-pointer group"
        >
          <img
            src={`/icon-192.png?v=${iconVersion}`}
            className="w-10 h-10 rounded-xl border border-neon/40 shadow-[0_6px_18px_rgba(230,194,109,0.16)] shrink-0 object-cover"
            alt="ANY1 AI"
          />
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] font-semibold text-neon/90 leading-none mb-1 whitespace-nowrap">
              사주 · 타로 AI 스튜디오
            </span>
            <h1 className="text-lg font-extrabold tracking-tight text-white leading-none group-hover:text-neon transition-colors whitespace-nowrap">
              ANY1 AI
            </h1>
          </div>
        </button>

        <nav className="space-y-1">
          {SIDEBAR_ITEMS.map((item) => {
            const isActive = activeId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-neon text-bg-dark font-bold'
                    : 'text-text-light/70 hover:text-neon hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <item.icon size={15} className="shrink-0" />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto p-6 border-t border-border-dark flex flex-col gap-2 text-[11px]">
        <a
          href="/shorts"
          className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-neon/35 text-neon text-xs font-bold hover:bg-white/[0.04] transition-colors mb-1"
        >
          <span>🎬 숏폼 기획안 생성기</span>
        </a>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <a
            href="/privacy.html"
            target="_blank"
            rel="noopener noreferrer"
            className="text-text-light/55 hover:text-neon underline underline-offset-2 transition-colors"
          >
            개인정보처리방침
          </a>
          <span className="text-text-light/20">|</span>
          <a
            href="/terms.html"
            target="_blank"
            rel="noopener noreferrer"
            className="text-text-light/55 hover:text-neon underline underline-offset-2 transition-colors"
          >
            이용약관 · 환불안내
          </a>
        </div>
        <span className="text-text-light/35 text-[10px]">문의: tolgate3803@gmail.com</span>
      </div>
    </aside>
  );
}
