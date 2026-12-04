import { FormEvent, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Loader2, Plus, RotateCcw, Sparkles } from 'lucide-react';
import {
  CustomizableFieldKey,
  OCCASION_OPTIONS,
  OutfitRecommendationResponse,
  WardrobeItem,
} from '../types/wardrobe';
import { recommendOutfitsApi } from '../utils/api';
import {
  getColorHex,
  getItemStyles,
  getOriginalDisplayImageUrl,
  hasMinimumOutfitPieces,
  mergeSelectableOptions,
} from '../utils/wardrobeLogic';
import { GarmentImage } from './GarmentImage';

interface OutfitRecommendationViewProps {
  items: WardrobeItem[];
  styleOptions: string[];
  customStyleOptions: string[];
  customColorOptions: string[];
  onAddCustomOption: (field: CustomizableFieldKey, value: string) => Promise<void>;
  onGoToRecognize: () => void;
}

const OTHER_OCCASION_KEY = '__OTHER__';
const COMMON_COLOR_PREFERENCES = ['黑色', '白色', '灰色', '米色', '棕色', '藍色'];

export function OutfitRecommendationView({
  items,
  styleOptions,
  customStyleOptions,
  customColorOptions,
  onAddCustomOption,
  onGoToRecognize,
}: OutfitRecommendationViewProps) {
  const [selectedOccasion, setSelectedOccasion] = useState<string>('');
  const [customOccasion, setCustomOccasion] = useState<string>('');
  const [selectedStyles, setSelectedStyles] = useState<string[]>([]);
  const [preferredColors, setPreferredColors] = useState<string[]>([]);
  const [customStyleDraft, setCustomStyleDraft] = useState<string>('');
  const [customColorDraft, setCustomColorDraft] = useState<string>('');
  const [customStyleError, setCustomStyleError] = useState<string | null>(null);
  const [customColorError, setCustomColorError] = useState<string | null>(null);
  const [isAddingStyle, setIsAddingStyle] = useState(false);
  const [isAddingColor, setIsAddingColor] = useState(false);
  const [customDescription, setCustomDescription] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OutfitRecommendationResponse | null>(null);
  const [lastRequestedSummary, setLastRequestedSummary] = useState<string>('');
  const [resultSummary, setResultSummary] = useState<string>('');

  const isSubmittingRef = useRef(false);
  const feedbackRef = useRef<HTMLDivElement | null>(null);

  const itemMap = useMemo(() => {
    const map = new Map<string, WardrobeItem>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  const selectableStyles = useMemo(
    () => mergeSelectableOptions(styleOptions, customStyleOptions, selectedStyles),
    [styleOptions, customStyleOptions, selectedStyles]
  );

  const selectableColors = useMemo(() => {
    const ownedColors = items.map((i) => i.primaryColor);
    return mergeSelectableOptions(
      ownedColors,
      [...customColorOptions, ...COMMON_COLOR_PREFERENCES],
      preferredColors
    );
  }, [items, customColorOptions, preferredColors]);

  const customStyleSet = useMemo(() => new Set(customStyleOptions), [customStyleOptions]);
  const customColorSet = useMemo(() => new Set(customColorOptions), [customColorOptions]);
  const selectedStyleSet = useMemo(() => new Set(selectedStyles), [selectedStyles]);
  const selectedColorSet = useMemo(() => new Set(preferredColors), [preferredColors]);

  const readiness = useMemo(() => hasMinimumOutfitPieces(items), [items]);

  const effectiveOccasion =
    selectedOccasion === OTHER_OCCASION_KEY
      ? customOccasion.trim()
      : selectedOccasion.trim();

  const activeConditionTags = useMemo(() => {
    const tags: string[] = [];
    if (effectiveOccasion) tags.push(`場合：${effectiveOccasion}`);
    if (selectedStyles.length > 0) {
      tags.push(`風格（${selectedStyles.length}）：${selectedStyles.join('、')}`);
    }
    if (preferredColors.length > 0) {
      tags.push(`顏色（${preferredColors.length}）：${preferredColors.join('、')}`);
    }
    if (customDescription.trim()) tags.push('已附額外文字需求');
    return tags;
  }, [effectiveOccasion, selectedStyles, preferredColors, customDescription]);

  const hasAnyCondition =
    Boolean(selectedOccasion) ||
    Boolean(customOccasion.trim()) ||
    selectedStyles.length > 0 ||
    preferredColors.length > 0 ||
    Boolean(customDescription.trim());

  const handleToggleOccasion = (opt: string) => {
    if (selectedOccasion === opt) {
      setSelectedOccasion('');
      if (opt === OTHER_OCCASION_KEY) setCustomOccasion('');
    } else {
      setSelectedOccasion(opt);
    }
  };

  const handleToggleStyle = (st: string) => {
    setSelectedStyles((prev) =>
      prev.includes(st) ? prev.filter((item) => item !== st) : [...prev, st]
    );
  };

  const handleToggleColor = (col: string) => {
    setPreferredColors((prev) =>
      prev.includes(col) ? prev.filter((item) => item !== col) : [...prev, col]
    );
  };

  const handleAddCustomStyle = async () => {
    if (isAddingStyle) return;
    const trimmed = customStyleDraft.trim();
    if (!trimmed) {
      setCustomStyleError('請輸入自訂風格名稱');
      return;
    }
    if (trimmed === '待確認') {
      setCustomStyleError('不可使用「待確認」作為風格名稱');
      return;
    }
    const existing = selectableStyles.find(
      (opt) => opt.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      if (!selectedStyleSet.has(existing)) {
        setSelectedStyles((prev) => [...prev, existing]);
      }
      setCustomStyleDraft('');
      setCustomStyleError(null);
      return;
    }

    setIsAddingStyle(true);
    setCustomStyleError(null);
    try {
      await onAddCustomOption('style', trimmed);
      setSelectedStyles((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
      setCustomStyleDraft('');
    } catch (err) {
      setCustomStyleError(err instanceof Error ? err.message : '新增自訂風格失敗');
    } finally {
      setIsAddingStyle(false);
    }
  };

  const handleAddCustomColor = async () => {
    if (isAddingColor) return;
    const trimmed = customColorDraft.trim();
    if (!trimmed) {
      setCustomColorError('請輸入顏色或色系名稱');
      return;
    }
    if (trimmed === '待確認') {
      setCustomColorError('不可使用「待確認」作為顏色名稱');
      return;
    }
    const existing = selectableColors.find(
      (opt) => opt.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      if (!selectedColorSet.has(existing)) {
        setPreferredColors((prev) => [...prev, existing]);
      }
      setCustomColorDraft('');
      setCustomColorError(null);
      return;
    }

    setIsAddingColor(true);
    setCustomColorError(null);
    try {
      await onAddCustomOption('primaryColor', trimmed);
      setPreferredColors((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
      setCustomColorDraft('');
    } catch (err) {
      setCustomColorError(err instanceof Error ? err.message : '新增自訂顏色失敗');
    } finally {
      setIsAddingColor(false);
    }
  };

  const handleResetAll = () => {
    setSelectedOccasion('');
    setCustomOccasion('');
    setSelectedStyles([]);
    setPreferredColors([]);
    setCustomStyleDraft('');
    setCustomColorDraft('');
    setCustomStyleError(null);
    setCustomColorError(null);
    setCustomDescription('');
  };

  const handleRecommend = async () => {
    if (isSubmittingRef.current || isGenerating) {
      return;
    }
    isSubmittingRef.current = true;
    setIsGenerating(true);
    setError(null);

    const occasionVal = effectiveOccasion;
    const stylesVal = [...selectedStyles];
    const colorsVal = [...preferredColors];
    const descVal = customDescription.trim();

    const summaryParts = [
      occasionVal,
      stylesVal.length > 0 ? stylesVal.join('＋') : '',
      colorsVal.length > 0 ? colorsVal.join('＋') : '',
    ].filter(Boolean);
    const nextSummary =
      summaryParts.length > 0
        ? summaryParts.join(' · ')
        : descVal
          ? '依文字需求規劃'
          : 'AI 自由日常搭配';
    setLastRequestedSummary(nextSummary);
    setResult(null);

    requestAnimationFrame(() => {
      feedbackRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    });

    try {
      const response = await recommendOutfitsApi({
        occasion: occasionVal,
        styles: stylesVal,
        preferredColors: colorsVal,
        customDescription: descVal,
      });
      if (!response || !Array.isArray(response.outfits)) {
        throw new Error('後端回傳的穿搭資料格式不完整，請稍後重試。');
      }
      setResultSummary(nextSummary);
      setResult(response);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '生成穿搭推薦時發生未預期錯誤，請稍後再試。'
      );
    } finally {
      isSubmittingRef.current = false;
      setIsGenerating(false);
    }
  };

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void handleRecommend();
  };

  return (
    <div className="space-y-8">
      <div className="pb-6 border-b border-[#E7E2DA]">
        <p className="text-xs tracking-widest text-[#7A7269] mb-1">
          CURATED STYLING · AI 穿搭推薦
        </p>
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#23201D]">
          依現有衣櫃單品搭配每日造型
        </h1>
        <p className="text-sm text-[#5C554E] mt-1">
          所有條件皆為選填，場合為單選，風格與顏色皆可複選或全部留白交由 AI 判斷；系統僅會從衣櫃現有的{' '}
          <span className="font-semibold text-[#23201D] tabular-nums">
            {items.length}
          </span>{' '}
          件衣物真實搭配，不足時亦會誠實說明。
        </p>
      </div>

      {/* Parameter Selection Panel (All Optional) */}
      <form
        onSubmit={handleFormSubmit}
        className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-6 space-y-6"
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 01. Occasion (Single-select, Optional) */}
          <div className="space-y-2.5" role="group" aria-label="01. 穿著場合">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#23201D]">
                01. 穿著場合
              </span>
              <span className="text-[11px] text-[#8B7E71]">單選 · 選填</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={selectedOccasion === ''}
                onClick={() => {
                  setSelectedOccasion('');
                  setCustomOccasion('');
                }}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  selectedOccasion === ''
                    ? 'bg-[#23201D] border-[#23201D] text-[#FAF8F5]'
                    : 'bg-[#F3EFEA] border-transparent text-[#5C554E] hover:text-[#23201D]'
                }`}
              >
                {selectedOccasion === '' && <Check className="w-3 h-3 shrink-0" />}
                <span>不限場合</span>
              </button>
              {OCCASION_OPTIONS.map((opt) => {
                const isSelected = selectedOccasion === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleToggleOccasion(opt)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-[#23201D] border-[#23201D] text-[#FAF8F5]'
                        : 'bg-[#F3EFEA] border-transparent text-[#5C554E] hover:text-[#23201D]'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 shrink-0" />}
                    <span>{opt}</span>
                  </button>
                );
              })}
              <button
                type="button"
                aria-pressed={selectedOccasion === OTHER_OCCASION_KEY}
                onClick={() => handleToggleOccasion(OTHER_OCCASION_KEY)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  selectedOccasion === OTHER_OCCASION_KEY
                    ? 'bg-[#23201D] border-[#23201D] text-[#FAF8F5]'
                    : 'bg-[#F3EFEA] border-transparent text-[#5C554E] hover:text-[#23201D]'
                }`}
              >
                {selectedOccasion === OTHER_OCCASION_KEY && (
                  <Check className="w-3 h-3 shrink-0" />
                )}
                <span>其他</span>
              </button>
            </div>
            {selectedOccasion === OTHER_OCCASION_KEY && (
              <input
                type="text"
                value={customOccasion}
                onChange={(e) => setCustomOccasion(e.target.value)}
                placeholder="請輸入自訂場合（例如：演唱會、看展覽）"
                aria-label="自訂穿著場合輸入"
                className="w-full px-3 py-2 text-xs bg-[#FAF8F5] border border-[#E0D9CE] rounded-lg text-[#23201D] placeholder:text-[#9B9287] focus:outline-none focus:border-[#23201D]"
              />
            )}
          </div>

          {/* 02. Style (Multi-select, Optional + Custom Style) */}
          <div className="space-y-2.5" role="group" aria-label="02. 偏好風格">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#23201D]">
                02. 偏好風格
              </span>
              <span className="text-[11px] text-[#8B7E71] tabular-nums">
                {selectedStyles.length > 0
                  ? `可複選 · 已選 ${selectedStyles.length} 項`
                  : '可複選 · 選填'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={selectedStyles.length === 0}
                onClick={() => setSelectedStyles([])}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  selectedStyles.length === 0
                    ? 'bg-[#23201D] border-[#23201D] text-[#FAF8F5]'
                    : 'bg-[#F3EFEA] border-transparent text-[#5C554E] hover:text-[#23201D]'
                }`}
              >
                {selectedStyles.length === 0 && <Check className="w-3 h-3 shrink-0" />}
                <span>不限風格</span>
              </button>
              {selectableStyles.map((st) => {
                const isSelected = selectedStyleSet.has(st);
                const isCustom = customStyleSet.has(st);
                return (
                  <button
                    key={st}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleToggleStyle(st)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-[#23201D] border-[#23201D] text-[#FAF8F5]'
                        : 'bg-[#F3EFEA] border-transparent text-[#5C554E] hover:border-[#D5CEC3] hover:text-[#23201D]'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3 shrink-0" />}
                    <span>{st}</span>
                    {isCustom && (
                      <span
                        className={`text-[10px] ${
                          isSelected ? 'text-[#D8D2C9]' : 'text-[#8B7E71]'
                        }`}
                      >
                        自訂
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="pt-1 space-y-1">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={customStyleDraft}
                  onChange={(e) => {
                    setCustomStyleDraft(e.target.value);
                    setCustomStyleError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddCustomStyle();
                    }
                  }}
                  placeholder="新增自訂風格（如：法式、學院風）"
                  aria-label="新增自訂推薦風格"
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-[#FAF8F5] border border-[#E0D9CE] rounded-lg text-[#23201D] placeholder:text-[#9B9287] focus:outline-none focus:border-[#23201D]"
                />
                <button
                  type="button"
                  disabled={isAddingStyle}
                  onClick={() => void handleAddCustomStyle()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#23201D] bg-[#F3EFEA] hover:bg-[#E7E0D6] border border-[#E0D9CE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新增風格</span>
                </button>
              </div>
              {customStyleError && (
                <p className="text-[11px] text-[#8E352E]">{customStyleError}</p>
              )}
            </div>
          </div>

          {/* 03. Preferred Colors (Multi-select, Optional + Wardrobe & Custom Colors) */}
          <div className="space-y-2.5" role="group" aria-label="03. 偏好顏色／色系">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#23201D]">
                03. 偏好顏色／色系
              </span>
              <span className="text-[11px] text-[#8B7E71] tabular-nums">
                {preferredColors.length > 0
                  ? `可複選 · 已選 ${preferredColors.length} 項`
                  : '可複選 · 選填'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={preferredColors.length === 0}
                onClick={() => setPreferredColors([])}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  preferredColors.length === 0
                    ? 'bg-[#23201D] border-[#23201D] text-[#FAF8F5]'
                    : 'bg-[#F3EFEA] border-transparent text-[#5C554E] hover:text-[#23201D]'
                }`}
              >
                {preferredColors.length === 0 && <Check className="w-3 h-3 shrink-0" />}
                <span>不限顏色</span>
              </button>
              {selectableColors.map((col) => {
                const isSelected = selectedColorSet.has(col);
                const isCustom = customColorSet.has(col);
                return (
                  <button
                    key={col}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleToggleColor(col)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-[#23201D] border-[#23201D] text-[#FAF8F5]'
                        : 'bg-[#F3EFEA] border-transparent text-[#5C554E] hover:border-[#D5CEC3] hover:text-[#23201D]'
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 border ${
                        isSelected
                          ? 'border-[#FAF8F5]/85 ring-1 ring-white/25'
                          : 'border-[#C9C0B5]'
                      }`}
                      style={{ backgroundColor: getColorHex(col) }}
                      aria-hidden="true"
                    />
                    <span>{col}</span>
                    {isCustom && (
                      <span
                        className={`text-[10px] ${
                          isSelected ? 'text-[#D8D2C9]' : 'text-[#8B7E71]'
                        }`}
                      >
                        自訂
                      </span>
                    )}
                    {isSelected && <Check className="w-3 h-3 shrink-0" />}
                  </button>
                );
              })}
            </div>
            <div className="pt-1 space-y-1">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={customColorDraft}
                  onChange={(e) => {
                    setCustomColorDraft(e.target.value);
                    setCustomColorError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddCustomColor();
                    }
                  }}
                  placeholder="自訂顏色（如：大地色系、酒紅）"
                  aria-label="新增自訂偏好顏色"
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-[#FAF8F5] border border-[#E0D9CE] rounded-lg text-[#23201D] placeholder:text-[#9B9287] focus:outline-none focus:border-[#23201D]"
                />
                <button
                  type="button"
                  disabled={isAddingColor}
                  onClick={() => void handleAddCustomColor()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#23201D] bg-[#F3EFEA] hover:bg-[#E7E0D6] border border-[#E0D9CE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新增顏色</span>
                </button>
              </div>
              {customColorError && (
                <p className="text-[11px] text-[#8E352E]">{customColorError}</p>
              )}
            </div>
          </div>
        </div>

        {/* 04. Free-text Custom Description (Optional) */}
        <div className="pt-4 border-t border-[#F0ECE5] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="outfit-custom-description"
              className="text-xs font-medium text-[#23201D]"
            >
              04. 額外穿搭需求描述（選填）
            </label>
            {hasAnyCondition && (
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1 text-[11px] text-[#7A7269] hover:text-[#23201D] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>清除全部條件</span>
              </button>
            )}
          </div>
          <textarea
            id="outfit-custom-description"
            rows={2}
            value={customDescription}
            onChange={(e) => setCustomDescription(e.target.value)}
            placeholder="例如：今天只是想跟朋友出去走走，希望穿得舒服又有一點造型感。"
            className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#FAF8F5] border border-[#E0D9CE] rounded-lg text-[#23201D] placeholder:text-[#9B9287] focus:outline-none focus:border-[#23201D] resize-y"
          />
        </div>

        <div className="pt-4 border-t border-[#F0ECE5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs text-[#6E675F] space-y-1">
            {!readiness.sufficient ? (
              <p className="text-[#8E352E]">{readiness.missingSummary}</p>
            ) : activeConditionTags.length > 0 ? (
              <p>目前條件：{activeConditionTags.join(' ・ ')}</p>
            ) : (
              <p>
                目前全部留白，將由 AI 依現有衣櫃的單品版型與氣質自由搭配最適合的日常造型。
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isGenerating}
            aria-busy={isGenerating}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>AI 正在為你搭配……</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>生成穿搭推薦</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Immediate Feedback Region (Loading / Error / Results) */}
      <div ref={feedbackRef} className="space-y-6">
        {isGenerating && (
          <div
            role="status"
            aria-live="polite"
            className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-6 flex items-center gap-3.5 text-[#23201D]"
          >
            <Loader2 className="w-5 h-5 animate-spin text-[#23201D] shrink-0" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold">AI 正在為你搭配……</p>
              <p className="text-xs text-[#6E675F]">
                正在依據「{lastRequestedSummary || 'AI 自由日常搭配'}」檢視衣櫃現有單品的版型、色彩與風格協調度，請稍候。
              </p>
            </div>
          </div>
        )}

        {/* Error Message */}
        {error && !isGenerating && (
          <div
            role="alert"
            className="bg-[#FDF4F3] border border-[#E5B8B4] text-[#8E352E] rounded-xl p-4 text-sm flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <div className="space-y-1">
                <p className="font-semibold">無法完成穿搭推薦</p>
                <p className="text-xs sm:text-sm leading-relaxed">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRecommend}
              className="px-3 py-1.5 text-xs font-medium bg-[#FFFFFF] border border-[#E5B8B4] hover:bg-[#FAF1F0] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              重新嘗試
            </button>
          </div>
        )}

        {/* Results */}
        {result && !isGenerating && (
          <section className="space-y-6">
            {!result.isSufficient && (
              <div className="bg-[#FDF8F1] border border-[#E6D3B3] rounded-xl p-5 space-y-3">
                <div className="flex items-start gap-2.5 text-[#7A541E]">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <h2 className="text-sm font-semibold">
                      目前衣櫃單品不足以完整呈現指定需求
                    </h2>
                    <p className="text-xs sm:text-sm leading-relaxed">
                      {result.insufficientReason ||
                        result.styleNotice ||
                        '建議先新增更多符合該風格或色系的基礎單品，以提升穿搭完整度。'}
                    </p>
                    {result.insufficientReason &&
                      result.styleNotice &&
                      result.styleNotice !== result.insufficientReason && (
                        <p className="text-xs text-[#8C6429] leading-relaxed">
                          {result.styleNotice}
                        </p>
                      )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onGoToRecognize}
                  className="px-4 py-2 text-xs font-medium text-[#23201D] bg-[#FFFFFF] hover:bg-[#F3EFEA] border border-[#DFD8CE] rounded-lg transition-colors cursor-pointer"
                >
                  前往 AI 服飾辨識補充衣物
                </button>
              </div>
            )}

            {result.isSufficient && result.styleNotice && result.styleNotice.trim() && (
              <div className="bg-[#FAF8F5] border border-[#E7E2DA] rounded-xl px-5 py-3.5 text-xs sm:text-sm text-[#5C554E] leading-relaxed">
                <span className="font-semibold text-[#23201D]">搭配總覽：</span>
                {result.styleNotice}
              </div>
            )}

            {result.outfits.length > 0 && (
              <div className="space-y-6">
                {result.outfits.map((outfit, index) => {
                  const matchedGarments = outfit.itemIds
                    .map((id) => itemMap.get(id))
                    .filter((item): item is WardrobeItem => Boolean(item));

                  return (
                    <article
                      key={`${outfit.title}-${index}`}
                      className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-6 space-y-5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#F0ECE5]">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-mono text-[#8B7E71]">
                              LOOK 0{index + 1} · {resultSummary || 'AI 搭配推薦'}
                            </span>
                            {outfit.isAlternative && (
                              <span className="px-2 py-0.5 text-[11px] font-medium bg-[#FDF8F1] border border-[#E6D3B3] text-[#7A541E] rounded">
                                替代搭配方案
                              </span>
                            )}
                          </div>
                          <h2 className="text-xl font-semibold text-[#23201D]">
                            {outfit.title}
                          </h2>
                        </div>
                        <span className="text-xs text-[#6E675F] tabular-nums shrink-0">
                          共使用 {matchedGarments.length} 件現有衣物
                        </span>
                      </div>

                      {/* Garment Cards inside this Look */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                        {matchedGarments.map((garment) => {
                          const garmentStyles = getItemStyles(garment);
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
                              <div className="p-3 space-y-1.5">
                                <p className="text-[11px] text-[#7A7269]">
                                  {garment.category} · {garment.primaryColor}
                                </p>
                                <p className="text-xs font-semibold text-[#23201D] truncate">
                                  {garment.name}
                                </p>
                                <div className="flex flex-wrap gap-1">
                                  {garmentStyles.map((st) => (
                                    <span
                                      key={st}
                                      className="px-1.5 py-0.5 text-[10px] bg-[#EFEAE2] text-[#5C554E] rounded"
                                    >
                                      {st}
                                    </span>
                                  ))}
                                </div>
                                <p className="text-[10px] font-mono text-[#9B9287]">
                                  {garment.id}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Persuasive Structured Styling Analysis */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                        {outfit.styleJudgment && (
                          <div className="bg-[#FAF8F5] rounded-lg p-4 space-y-1">
                            <h3 className="text-xs font-semibold text-[#23201D]">
                              整體風格判斷
                            </h3>
                            <p className="text-xs sm:text-sm text-[#5C554E] leading-relaxed">
                              {outfit.styleJudgment}
                            </p>
                          </div>
                        )}
                        {outfit.conditionMatch && (
                          <div className="bg-[#FAF8F5] rounded-lg p-4 space-y-1">
                            <h3 className="text-xs font-semibold text-[#23201D]">
                              條件與需求呼應
                            </h3>
                            <p className="text-xs sm:text-sm text-[#5C554E] leading-relaxed">
                              {outfit.conditionMatch}
                            </p>
                          </div>
                        )}
                        <div className="bg-[#FAF8F5] rounded-lg p-4 space-y-1">
                          <h3 className="text-xs font-semibold text-[#23201D]">
                            搭配理由（版型／比例／色彩協調）
                          </h3>
                          <p className="text-xs sm:text-sm text-[#5C554E] leading-relaxed">
                            {outfit.reason}
                          </p>
                        </div>
                        <div className="bg-[#FAF8F5] rounded-lg p-4 space-y-1">
                          <h3 className="text-xs font-semibold text-[#23201D]">
                            穿著細節建議
                          </h3>
                          <p className="text-xs sm:text-sm text-[#5C554E] leading-relaxed">
                            {outfit.stylingTip}
                          </p>
                        </div>
                        {outfit.mixMatchNote && outfit.mixMatchNote.trim() && (
                          <div className="md:col-span-2 bg-[#F6F2EC] rounded-lg p-4 space-y-1">
                            <h3 className="text-xs font-semibold text-[#23201D]">
                              風格混搭說明
                            </h3>
                            <p className="text-xs sm:text-sm text-[#5C554E] leading-relaxed">
                              {outfit.mixMatchNote}
                            </p>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
