import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Pencil, Plus, RotateCcw, ScanSearch, Search, Trash2, X } from 'lucide-react';
import {
  GarmentCategory,
  WardrobeItem,
} from '../types/wardrobe';
import {
  filterWardrobeItems,
  getColorHex,
  getItemStyles,
  getOriginalDisplayImageUrl,
} from '../utils/wardrobeLogic';
import { GarmentImage } from './GarmentImage';

interface WardrobeViewProps {
  items: WardrobeItem[];
  isLoading: boolean;
  categoryOptions: string[];
  styleOptions: string[];
  selectedCategory: GarmentCategory | '全部';
  onCategoryChange: (category: GarmentCategory | '全部') => void;
  onOpenManualAdd: () => void;
  onOpenAiRecognize: () => void;
  onEditItem: (item: WardrobeItem) => void;
  onDeleteItem: (id: string) => Promise<void>;
  onRestoreStarter: () => Promise<void>;
}

export function WardrobeView({
  items,
  isLoading,
  categoryOptions,
  styleOptions,
  selectedCategory,
  onCategoryChange,
  onOpenManualAdd,
  onOpenAiRecognize,
  onEditItem,
  onDeleteItem,
  onRestoreStarter,
}: WardrobeViewProps) {
  const [search, setSearch] = useState('');
  const [selectedColor, setSelectedColor] = useState<string>('全部');
  const [selectedStyle, setSelectedStyle] = useState<string>('全部');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const availableColors = useMemo(() => {
    const set = new Set(items.map((i) => i.primaryColor).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  // Reset stale filter selections if the last matching item/option was deleted or edited
  useEffect(() => {
    if (selectedColor !== '全部' && !availableColors.includes(selectedColor)) {
      setSelectedColor('全部');
    }
  }, [availableColors, selectedColor]);

  useEffect(() => {
    if (selectedStyle !== '全部' && !styleOptions.includes(selectedStyle)) {
      setSelectedStyle('全部');
    }
  }, [styleOptions, selectedStyle]);

  useEffect(() => {
    if (
      selectedCategory !== '全部' &&
      !categoryOptions.includes(selectedCategory)
    ) {
      onCategoryChange('全部');
    }
  }, [categoryOptions, selectedCategory, onCategoryChange]);

  const filteredItems = useMemo(
    () =>
      filterWardrobeItems(items, {
        search,
        category: selectedCategory,
        color: selectedColor,
        style: selectedStyle,
      }),
    [items, search, selectedCategory, selectedColor, selectedStyle]
  );

  const hasActiveFilters =
    search.trim() !== '' ||
    selectedCategory !== '全部' ||
    selectedColor !== '全部' ||
    selectedStyle !== '全部';

  const resetFilters = () => {
    setSearch('');
    onCategoryChange('全部');
    setSelectedColor('全部');
    setSelectedStyle('全部');
  };

  const handleConfirmDelete = async (id: string) => {
    if (deletingId) return;
    setDeletingId(id);
    setActionError(null);
    try {
      await onDeleteItem(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : '刪除衣物失敗，請稍後重試'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleRestoreStarter = async () => {
    if (isRestoring) return;
    setIsRestoring(true);
    setActionError(null);
    try {
      await onRestoreStarter();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : '載入範例衣物失敗，請稍後重試'
      );
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E7E2DA]">
        <div>
          <p className="text-xs tracking-widest text-[#7A7269] mb-1">
            PERSONAL CLOSET · 我的衣櫃
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#23201D]">
            個人服飾收藏清單
          </h1>
          <p className="text-sm text-[#5C554E] mt-1">
            共登錄{' '}
            <span className="font-semibold text-[#23201D] tabular-nums">
              {items.length}
            </span>{' '}
            件衣物，可依類別、顏色與風格快速檢索與編輯
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenAiRecognize}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#23201D] bg-[#F3EFEA] hover:bg-[#E7E0D6] border border-[#DFD8CE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <ScanSearch className="w-3.5 h-3.5" />
            <span>AI 拍照辨識新增</span>
          </button>
          <button
            type="button"
            onClick={onOpenManualAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>手動新增衣物</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="space-y-4 bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8B7E71] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="搜尋衣物"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜尋衣物名稱、款式、編號 (如 WRD-1001) 或備註..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#FAF8F5] border border-[#DFD8CE] rounded-lg focus:outline-none focus:border-[#23201D]"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5">
            <select
              aria-label="依顏色篩選"
              value={selectedColor}
              onChange={(e) => setSelectedColor(e.target.value)}
              className="px-3.5 py-2.5 text-sm bg-[#FAF8F5] border border-[#DFD8CE] rounded-lg focus:outline-none focus:border-[#23201D]"
            >
              <option value="全部">全部顏色</option>
              {availableColors.map((color) => (
                <option key={color} value={color}>
                  {color}
                </option>
              ))}
            </select>

            <select
              aria-label="依風格篩選"
              value={selectedStyle}
              onChange={(e) => setSelectedStyle(e.target.value)}
              className="px-3.5 py-2.5 text-sm bg-[#FAF8F5] border border-[#DFD8CE] rounded-lg focus:outline-none focus:border-[#23201D]"
            >
              <option value="全部">全部風格</option>
              {styleOptions.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-[#5C554E] hover:text-[#23201D] bg-[#F3EFEA] hover:bg-[#E7E0D6] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>清除篩選</span>
              </button>
            )}
          </div>
        </div>

        {/* Category Segmented Tabs */}
        <div
          role="tablist"
          aria-label="服飾類別篩選"
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {(['全部', ...categoryOptions] as const).map((category) => {
            const isActive = selectedCategory === category;
            return (
              <button
                key={category}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => onCategoryChange(category)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#23201D] text-[#FAF8F5]'
                    : 'bg-[#F3EFEA] text-[#5C554E] hover:text-[#23201D] hover:bg-[#EAE3DA]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="bg-[#FDF4F3] border border-[#E5B8B4] text-[#8E352E] rounded-xl p-4 text-xs sm:text-sm flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            aria-label="關閉錯誤提示"
            onClick={() => setActionError(null)}
            className="p-1 rounded hover:bg-[#FAF1F0] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Results Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl overflow-hidden animate-pulse"
            >
              <div className="h-40 m-3 mb-0 rounded-lg bg-[#EFEAE2]" />
              <div className="p-4 pt-3.5 space-y-2.5">
                <div className="h-3 w-28 bg-[#EFEAE2] rounded" />
                <div className="h-5 w-44 bg-[#EFEAE2] rounded" />
                <div className="h-3 w-20 bg-[#EFEAE2] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-12 text-center space-y-4">
          <h2 className="text-base font-semibold text-[#23201D]">
            您的衣櫃目前沒有任何衣物
          </h2>
          <p className="text-sm text-[#6E675F] max-w-md mx-auto">
            上傳衣物照片讓 AI 自動辨識建檔，或載入系統內建的韓系基礎示範單品開始體驗。
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenAiRecognize}
              className="px-4 py-2 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] rounded-lg transition-colors cursor-pointer"
            >
              AI 服飾辨識上傳
            </button>
            <button
              type="button"
              disabled={isRestoring}
              onClick={handleRestoreStarter}
              className="px-4 py-2 text-xs font-medium text-[#23201D] bg-[#F3EFEA] hover:bg-[#E7E0D6] disabled:opacity-50 border border-[#DFD8CE] rounded-lg transition-colors cursor-pointer"
            >
              {isRestoring ? '載入中...' : '載入範例衣物'}
            </button>
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-12 text-center space-y-3">
          <h2 className="text-base font-semibold text-[#23201D]">
            找不到符合篩選條件的衣物
          </h2>
          <p className="text-sm text-[#6E675F]">
            請嘗試調整搜尋關鍵字、類別、顏色或風格篩選條件。
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-2 px-4 py-2 text-xs font-medium text-[#23201D] bg-[#F3EFEA] hover:bg-[#E7E0D6] border border-[#DFD8CE] rounded-lg transition-colors cursor-pointer"
          >
            重設所有篩選條件
          </button>
        </div>
      ) : (
        <div
          data-testid="wardrobe-grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {filteredItems.map((item) => {
            const isConfirming = confirmDeleteId === item.id;
            const colorHex = getColorHex(item.primaryColor);
            const itemStyles = getItemStyles(item);
            const displaySrc = getOriginalDisplayImageUrl(item);
            return (
              <article
                key={item.id}
                data-testid={`wardrobe-card-${item.id}`}
                className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl overflow-hidden flex flex-col justify-between transition-all duration-150 hover:border-[#C9C0B5]"
              >
                <div>
                  <div className="p-3 pb-0">
                    <GarmentImage
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-full h-40 rounded-lg border border-[#EFEAE2] p-2"
                      lightbox={{
                        originalSrc: displaySrc,
                        title: item.name,
                        subtitle: `${item.id} · ${item.category} · ${item.primaryColor}`,
                      }}
                    />
                  </div>
                  <div className="p-4 pt-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#7A7269]">
                      <div className="flex items-center gap-1.5 truncate">
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="inline-block w-2.5 h-2.5 rounded-full border border-[#D5CEC4]"
                            style={{ backgroundColor: colorHex }}
                            aria-hidden="true"
                          />
                          {item.primaryColor}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-[#9B9287] shrink-0">
                        {item.id}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-[#23201D] leading-snug">
                      {item.name}
                    </h3>

                    <p className="text-xs text-[#6E675F]">
                      款式：{item.garmentType}
                      {item.season ? ` · ${item.season}` : ''}
                    </p>

                    {itemStyles.length > 0 && (
                      <div
                        data-testid={`card-styles-${item.id}`}
                        className="flex flex-wrap gap-1.5 pt-0.5"
                      >
                        {itemStyles.map((st) => (
                          <span
                            key={st}
                            className="px-2 py-0.5 text-[11px] font-medium bg-[#F3EFEA] border border-[#E7E2DA] text-[#3A3530] rounded-md"
                          >
                            {st}
                          </span>
                        ))}
                      </div>
                    )}

                    {item.notes && (
                      <p className="text-xs text-[#8B7E71] leading-relaxed line-clamp-2 pt-0.5">
                        {item.notes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-[#F0ECE5] bg-[#FCFBF9] flex items-center justify-between gap-2">
                  {isConfirming ? (
                    <div className="w-full flex items-center justify-between gap-2">
                      <span className="text-xs text-[#8E352E] font-medium">
                        確定永久刪除？
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 text-xs text-[#5C554E] hover:text-[#23201D] bg-[#F3EFEA] rounded-md cursor-pointer"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => handleConfirmDelete(item.id)}
                          aria-label={`確認刪除 ${item.name}`}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-[#8E352E] hover:bg-[#732822] disabled:opacity-50 rounded-md cursor-pointer"
                        >
                          {deletingId === item.id ? '刪除中...' : '確認刪除'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditItem(item)}
                        aria-label={`編輯 ${item.name}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#23201D] hover:bg-[#F0ECE5] rounded-md transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>編輯</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`刪除 ${item.name}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#7A7269] hover:text-[#8E352E] hover:bg-[#FDF4F3] rounded-md transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>刪除</span>
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
