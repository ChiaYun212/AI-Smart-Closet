import { useState } from 'react';
import { AlertCircle, ArrowRight, Plus, ScanSearch, Sparkles } from 'lucide-react';
import {
  GarmentCategory,
  WardrobeItem,
} from '../types/wardrobe';
import {
  computeWardrobeStats,
  getItemStyles,
  getOriginalDisplayImageUrl,
} from '../utils/wardrobeLogic';
import { GarmentImage } from './GarmentImage';
import { AppPage } from './HeaderNav';

interface DashboardViewProps {
  items: WardrobeItem[];
  isLoading: boolean;
  categories: string[];
  onNavigate: (page: AppPage) => void;
  onSelectCategory: (category: GarmentCategory) => void;
  onOpenManualAdd: () => void;
  onEditItem: (item: WardrobeItem) => void;
  onRestoreStarter: () => Promise<void>;
}

export function DashboardView({
  items,
  isLoading,
  categories,
  onNavigate,
  onSelectCategory,
  onOpenManualAdd,
  onEditItem,
  onRestoreStarter,
}: DashboardViewProps) {
  const stats = computeWardrobeStats(items);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const handleRestore = async () => {
    if (isRestoring) return;
    setIsRestoring(true);
    setRestoreError(null);
    try {
      await onRestoreStarter();
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : '載入範例衣物失敗，請稍後重試'
      );
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="space-y-12">
      {/* Editorial Hero Strip */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end pb-10 border-b border-[#E7E2DA]">
        <div className="lg:col-span-7 space-y-4">
          <p className="text-xs tracking-widest text-[#7A7269]">
            個人智慧衣櫥 · DAILY WARDROBE ARCHIVE
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#23201D] leading-snug text-balance">
            整理每一件常穿單品，讓日常穿搭更從容有型
          </h1>
          <p className="text-sm sm:text-base text-[#5C554E] leading-relaxed max-w-2xl">
            透過 AI 圖像辨識快速建立個人衣物檔案，並依實際擁有的服飾生成場合穿搭與色彩搭配建議。
          </p>
        </div>

        <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col xl:flex-row lg:items-end xl:items-end justify-between gap-6 bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-6">
          <div>
            <span className="text-xs text-[#7A7269] block mb-1">衣櫃衣物總數</span>
            <div className="flex items-baseline gap-2">
              <span
                data-testid="dashboard-total-count"
                className="text-4xl sm:text-5xl font-serif font-semibold text-[#23201D] tabular-nums"
              >
                {isLoading ? '—' : stats.totalCount}
              </span>
              <span className="text-sm text-[#6E675F]">件單品</span>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('recognize')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanSearch className="w-3.5 h-3.5" />
              <span>AI 辨識新增</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('outfits')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-[#23201D] bg-[#F3EFEA] hover:bg-[#E8E1D8] border border-[#DFD8CE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>穿搭推薦</span>
            </button>
          </div>
        </div>
      </section>

      {/* Category Distribution Row */}
      <section aria-labelledby="category-overview-heading" className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2
              id="category-overview-heading"
              className="text-lg font-semibold text-[#23201D]"
            >
              各類服飾數量統計
            </h2>
            <p className="text-xs text-[#7A7269] mt-0.5">
              點擊任一類別即可直接篩選瀏覽對應單品
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('analysis')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#5C554E] hover:text-[#23201D] transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>查看完整分析</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => onSelectCategory(category)}
              className="group text-left bg-[#FFFFFF] hover:bg-[#F7F4EF] border border-[#E7E2DA] rounded-xl p-4 transition-all duration-150 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#23201D]"
            >
              <span className="text-xs text-[#7A7269] block">{category}</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span
                  data-testid={`dashboard-cat-${category}`}
                  className="text-2xl font-semibold text-[#23201D] tabular-nums leading-none"
                >
                  {stats.categoryCounts[category] ?? 0}
                </span>
                <span className="text-xs text-[#9B9287] group-hover:text-[#23201D] transition-colors">
                  件
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Additions Section */}
      <section aria-labelledby="recent-garments-heading" className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2
              id="recent-garments-heading"
              className="text-lg font-semibold text-[#23201D]"
            >
              最近新增的衣物
            </h2>
            <p className="text-xs text-[#7A7269] mt-0.5">
              依建檔時間顯示最新收藏的四件單品
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenManualAdd}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#5C554E] hover:text-[#23201D] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>手動新增</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('wardrobe')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#23201D] hover:underline whitespace-nowrap cursor-pointer"
            >
              <span>瀏覽全部衣櫃</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl overflow-hidden animate-pulse"
              >
                <div className="h-32 m-2.5 mb-0 rounded-lg bg-[#EFEAE2]" />
                <div className="p-3.5 space-y-2">
                  <div className="h-3 w-24 bg-[#EFEAE2] rounded" />
                  <div className="h-4 w-36 bg-[#EFEAE2] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : stats.recentItems.length === 0 ? (
          <div className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-10 text-center space-y-4">
            <p className="text-sm text-[#5C554E]">
              目前衣櫃尚未登錄任何衣物，您可以立即上傳服飾照片讓 AI 自動建檔，或載入範例衣物體驗。
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('recognize')}
                className="px-4 py-2 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] rounded-lg transition-colors cursor-pointer"
              >
                使用 AI 服飾辨識新增
              </button>
              <button
                type="button"
                disabled={isRestoring}
                onClick={handleRestore}
                className="px-4 py-2 text-xs font-medium text-[#23201D] bg-[#F3EFEA] hover:bg-[#E7E0D6] disabled:opacity-50 border border-[#DFD8CE] rounded-lg transition-colors cursor-pointer"
              >
                {isRestoring ? '載入中...' : '載入韓系範例衣物'}
              </button>
            </div>
            {restoreError && (
              <p
                role="alert"
                className="inline-flex items-center gap-1.5 text-xs text-[#8E352E] pt-1"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{restoreError}</span>
              </p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {stats.recentItems.map((item) => {
              const displaySrc = getOriginalDisplayImageUrl(item);
              return (
                <article
                  key={item.id}
                  className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl overflow-hidden flex flex-col justify-between transition-all duration-150 hover:border-[#C9C0B5]"
                >
                  <div className="p-2.5 pb-0">
                    <GarmentImage
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-full h-32 rounded-lg border border-[#EFEAE2] p-1.5"
                      lightbox={{
                        originalSrc: displaySrc,
                        title: item.name,
                        subtitle: `${item.id} · ${item.category} · ${item.primaryColor}`,
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onEditItem(item)}
                    aria-label={`編輯 ${item.name}`}
                    className="w-full text-left p-3.5 space-y-1 hover:bg-[#FAF8F5] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#23201D]"
                  >
                    <div className="flex items-center gap-1.5 text-xs text-[#7A7269] truncate">
                      <span className="shrink-0">{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0">{item.primaryColor}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{getItemStyles(item).join(' / ')}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#23201D] truncate">
                      {item.name}
                    </h3>
                    <p className="text-[11px] font-mono text-[#9B9287]">
                      {item.id}
                    </p>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
