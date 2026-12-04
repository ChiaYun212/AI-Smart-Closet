import {
  BarChart3,
  LayoutGrid,
  Palette,
  Plus,
  ScanSearch,
  Shirt,
  Sparkles,
} from 'lucide-react';

export type AppPage =
  | 'dashboard'
  | 'wardrobe'
  | 'recognize'
  | 'outfits'
  | 'colors'
  | 'analysis';

interface HeaderNavProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  onQuickAdd: () => void;
}

const NAV_ITEMS: { id: AppPage; label: string; shortLabel: string }[] = [
  { id: 'dashboard', label: '總覽', shortLabel: '總覽' },
  { id: 'wardrobe', label: '我的衣櫃', shortLabel: '衣櫃' },
  { id: 'recognize', label: 'AI 辨識', shortLabel: '辨識' },
  { id: 'outfits', label: '穿搭推薦', shortLabel: '穿搭' },
  { id: 'colors', label: '色彩搭配', shortLabel: '色彩' },
  { id: 'analysis', label: '衣櫃分析', shortLabel: '分析' },
];

export function HeaderNav({
  activePage,
  onNavigate,
  onQuickAdd,
}: HeaderNavProps) {
  const renderMobileIcon = (id: AppPage) => {
    switch (id) {
      case 'dashboard':
        return <LayoutGrid className="w-4 h-4 stroke-[1.7]" />;
      case 'wardrobe':
        return <Shirt className="w-4 h-4 stroke-[1.7]" />;
      case 'recognize':
        return <ScanSearch className="w-4 h-4 stroke-[1.7]" />;
      case 'outfits':
        return <Sparkles className="w-4 h-4 stroke-[1.7]" />;
      case 'colors':
        return <Palette className="w-4 h-4 stroke-[1.7]" />;
      case 'analysis':
        return <BarChart3 className="w-4 h-4 stroke-[1.7]" />;
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-[#FAF8F5]/95 backdrop-blur-sm border-b border-[#E7E2DA]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-xl font-serif font-semibold tracking-tight text-[#23201D] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#23201D] rounded-sm"
          >
            我的數位衣櫥
          </button>

          {/* Zone 2: Single-line navigation links */}
          <nav
            aria-label="主導覽列"
            className="hidden md:flex items-center gap-6 text-sm"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-5 font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#23201D] ${
                    isActive
                      ? 'text-[#23201D]'
                      : 'text-[#6E675F] hover:text-[#23201D]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#23201D]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onQuickAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#23201D] focus-visible:ring-offset-2"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新增衣物</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom navigation (<15% viewport height) */}
      <nav
        aria-label="行動版主導覽"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FAF8F5]/95 backdrop-blur-sm border-t border-[#E7E2DA] h-14 px-1 flex items-center justify-around"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center min-w-[44px] h-11 px-1.5 rounded-md transition-colors cursor-pointer ${
                isActive
                  ? 'text-[#23201D] font-semibold'
                  : 'text-[#7A7269] hover:text-[#23201D]'
              }`}
            >
              {renderMobileIcon(item.id)}
              <span className="text-[11px] leading-tight mt-0.5 whitespace-nowrap">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
