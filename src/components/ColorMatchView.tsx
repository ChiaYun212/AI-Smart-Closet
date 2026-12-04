import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Loader2, Palette } from 'lucide-react';
import {
  ColorMatchResponse,
  WardrobeItem,
} from '../types/wardrobe';
import { colorMatchApi } from '../utils/api';
import {
  buildOwnedColorSwatches,
  getColorHex,
  getOriginalDisplayImageUrl,
} from '../utils/wardrobeLogic';
import { GarmentImage } from './GarmentImage';

interface ColorMatchViewProps {
  items: WardrobeItem[];
}

export function ColorMatchView({ items }: ColorMatchViewProps) {
  const colorOptions = useMemo(() => buildOwnedColorSwatches(items), [items]);

  const [selectedColor, setSelectedColor] = useState(
    () => colorOptions[0]?.name ?? ''
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ColorMatchResponse | null>(null);

  const hasUserSelectedRef = useRef(false);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    if (colorOptions.length === 0) {
      hasUserSelectedRef.current = false;
      setSelectedColor('');
      return;
    }
    const stillExists = colorOptions.some((c) => c.name === selectedColor);
    if (!stillExists || (!hasUserSelectedRef.current && selectedColor !== colorOptions[0].name)) {
      if (!stillExists) {
        hasUserSelectedRef.current = false;
      }
      setSelectedColor(colorOptions[0].name);
    }
  }, [colorOptions, selectedColor]);

  const itemMap = useMemo(() => {
    const map = new Map<string, WardrobeItem>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  const handleAnalyzeColors = async () => {
    if (isSubmittingRef.current || isLoading || !selectedColor) return;
    isSubmittingRef.current = true;
    setIsLoading(true);
    setError(null);
    try {
      const response = await colorMatchApi(selectedColor);
      setResult(response);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : '色彩搭配分析失敗，請稍後重試'
      );
    } finally {
      isSubmittingRef.current = false;
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void handleAnalyzeColors();
  };

  return (
    <div className="space-y-8">
      <div className="pb-6 border-b border-[#E7E2DA]">
        <p className="text-xs tracking-widest text-[#7A7269] mb-1">
          COLOR HARMONY · AI 色彩搭配
        </p>
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#23201D]">
          以主色調規劃可成套的實穿配色
        </h1>
        <p className="text-sm text-[#5C554E] mt-1">
          選擇您想嘗試的主要顏色，AI 將只根據衣櫃現有單品，為您組合可穿出門的完整成套配色並解析色彩美學原理。
        </p>
      </div>

      {/* Color Swatch Picker */}
      <form
        onSubmit={handleSubmit}
        className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#23201D]">
              選擇主色調
            </h2>
            <p className="text-xs text-[#7A7269] mt-0.5">
              依您目前衣櫃實際擁有的單品顏色動態顯示對應色票與件數
            </p>
          </div>
          <span className="text-xs text-[#5C554E]">
            已選擇：<strong className="text-[#23201D]">{selectedColor || '尚無可選主色調'}</strong>
          </span>
        </div>

        {colorOptions.length === 0 ? (
          <div className="bg-[#FAF8F5] border border-[#E7E2DA] rounded-lg px-4 py-6 text-center text-xs text-[#7A7269]">
            目前衣櫃尚未登錄任何單品顏色，新增衣物後將自動顯示對應的主色調字卡。
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
            {colorOptions.map((swatch) => {
              const isSelected = selectedColor === swatch.name;
              return (
                <button
                  key={swatch.name}
                  type="button"
                  onClick={() => {
                    hasUserSelectedRef.current = true;
                    setSelectedColor(swatch.name);
                  }}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#23201D] bg-[#F7F4EF] ring-1 ring-[#23201D]'
                      : 'border-[#E7E2DA] bg-[#FAF8F5] hover:border-[#C9C0B5]'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full shrink-0 ${
                      swatch.border ? 'border border-[#D5CEC4]' : ''
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <span className="block text-xs font-medium text-[#23201D] truncate">
                      {swatch.name}
                    </span>
                    <span className="block text-[10px] text-[#8B7E71] tabular-nums">
                      衣櫃 {swatch.count} 件
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="pt-3 border-t border-[#F0ECE5] flex justify-end">
          <button
            type="submit"
            disabled={isLoading || colorOptions.length === 0 || !selectedColor}
            aria-busy={isLoading}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>AI 分析配色組合中...</span>
              </>
            ) : (
              <>
                <Palette className="w-4 h-4" />
                <span>生成衣櫃色彩搭配</span>
              </>
            )}
          </button>
        </div>
      </form>

      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-6 flex items-center gap-3.5 text-[#23201D]"
        >
          <Loader2 className="w-5 h-5 animate-spin shrink-0" />
          <div className="space-y-0.5">
            <p className="text-sm font-semibold">AI 正在分析配色組合……</p>
            <p className="text-xs text-[#6E675F]">
              正在以「{selectedColor}」為核心檢視衣櫃中的現有單品並規劃實穿配色方案。
            </p>
          </div>
        </div>
      )}

      {error && !isLoading && (
        <div
          role="alert"
          className="bg-[#FDF4F3] border border-[#E5B8B4] text-[#8E352E] rounded-xl p-4 text-sm flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={handleAnalyzeColors}
            className="px-3 py-1.5 text-xs font-medium bg-[#FFFFFF] border border-[#E5B8B4] hover:bg-[#FAF1F0] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            重新嘗試
          </button>
        </div>
      )}

      {result && !isLoading && (
        <section className="space-y-6">
          {!result.isPossible ? (
            <div className="bg-[#FDF8F1] border border-[#E6D3B3] rounded-xl p-5 flex items-start gap-3 text-[#7A541E]">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold">
                  目前衣櫃無法以「{selectedColor}」組成完整成套穿搭
                </h2>
                <p className="text-xs leading-relaxed">
                  {result.message ||
                    '建議改選其他現有主色調，或先新增此主色的上衣／下身單品。'}
                </p>
              </div>
            </div>
          ) : (
            result.combinations.map((combo, idx) => {
              const matchedGarments = combo.itemIds
                .map((id) => itemMap.get(id))
                .filter((g): g is WardrobeItem => Boolean(g));

              return (
                <article
                  key={`${combo.paletteName}-${idx}`}
                  className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-6 space-y-5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#F0ECE5]">
                    <div>
                      <span className="text-xs text-[#7A7269] block mb-1">
                        配色方案 0{idx + 1} · {combo.wearingOccasion}
                      </span>
                      <h2 className="text-xl font-semibold text-[#23201D]">
                        {combo.paletteName}
                      </h2>
                    </div>

                    {/* Visual Palette Strip */}
                    <div className="flex items-center gap-3">
                      {combo.colors.map((col) => (
                        <div key={col} className="flex items-center gap-1.5">
                          <span
                            className="w-5 h-5 rounded-md border border-[#D5CEC4]"
                            style={{ backgroundColor: getColorHex(col) }}
                            aria-hidden="true"
                          />
                          <span className="text-xs text-[#5C554E]">{col}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Garments forming the complete outfit */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {matchedGarments.map((garment) => {
                      const displaySrc = getOriginalDisplayImageUrl(garment);
                      return (
                        <div
                          key={garment.id}
                          className="bg-[#FAF8F5] border border-[#E7E2DA] rounded-lg overflow-hidden"
                        >
                          <div className="p-2 pb-0">
                            <GarmentImage
                              src={garment.imageUrl}
                              alt={garment.name}
                              className="w-full h-28 rounded-md border border-[#EDE8E0] p-1.5"
                              lightbox={{
                                originalSrc: displaySrc,
                                title: garment.name,
                                subtitle: `${garment.id} · ${garment.category} · ${garment.primaryColor}`,
                              }}
                            />
                          </div>
                        <div className="p-3 space-y-1">
                          <p className="text-[11px] text-[#7A7269]">
                            {garment.category} · {garment.primaryColor}
                          </p>
                          <p className="text-xs font-semibold text-[#23201D] truncate">
                            {garment.name}
                          </p>
                          <p className="text-[10px] font-mono text-[#9B9287]">
                            {garment.id}
                          </p>
                        </div>
                      </div>
                      );
                    })}
                  </div>

                  <div className="bg-[#FAF8F5] rounded-lg p-4 space-y-1">
                    <h3 className="text-xs font-semibold text-[#23201D]">
                      色彩搭配原理說明
                    </h3>
                    <p className="text-xs sm:text-sm text-[#5C554E] leading-relaxed">
                      {combo.harmonyReason}
                    </p>
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}
    </div>
  );
}
