import { useMemo, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';

interface MultiStyleSelectorProps {
  id?: string;
  ariaLabel?: string;
  value: string[];
  options: string[];
  customOptions?: string[];
  disabled?: boolean;
  compact?: boolean;
  onChange: (nextStyles: string[]) => void;
  onAddCustomOption: (value: string) => Promise<void> | void;
}

export function MultiStyleSelector({
  id,
  ariaLabel = '風格定位',
  value,
  options,
  customOptions = [],
  disabled = false,
  compact = false,
  onChange,
  onAddCustomOption,
}: MultiStyleSelectorProps) {
  const [customDraft, setCustomDraft] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const customSet = useMemo(() => new Set(customOptions), [customOptions]);
  const selectedSet = useMemo(() => new Set(value), [value]);

  const allDisplayOptions = useMemo(() => {
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const raw of [...options, ...value]) {
      const trimmed = raw.trim();
      if (!trimmed || trimmed === '待確認' || seen.has(trimmed)) continue;
      seen.add(trimmed);
      merged.push(trimmed);
    }
    return merged;
  }, [options, value]);

  const handleToggle = (styleName: string) => {
    if (disabled) return;
    if (selectedSet.has(styleName)) {
      onChange(value.filter((item) => item !== styleName));
    } else {
      onChange([...value, styleName]);
    }
  };

  const handleRemove = (styleName: string) => {
    if (disabled) return;
    onChange(value.filter((item) => item !== styleName));
  };

  const handleAddCustom = async () => {
    if (disabled || isSubmitting) return;
    const trimmed = customDraft.trim();
    if (!trimmed) {
      setCustomError('請輸入自訂風格名稱');
      return;
    }
    if (trimmed === '待確認') {
      setCustomError('無法將「待確認」設為風格標籤');
      return;
    }

    const existing = allDisplayOptions.find(
      (opt) => opt.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      if (!selectedSet.has(existing)) {
        onChange([...value, existing]);
      }
      setCustomDraft('');
      setCustomError(null);
      return;
    }

    setIsSubmitting(true);
    setCustomError(null);
    try {
      await onAddCustomOption(trimmed);
      if (!selectedSet.has(trimmed)) {
        onChange([...value, trimmed]);
      }
      setCustomDraft('');
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : '新增自訂風格失敗');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      id={id}
      role="group"
      aria-label={ariaLabel}
      className={`rounded-xl border border-[#DFD8CE] bg-[#FFFFFF] space-y-3 ${
        compact ? 'p-3' : 'p-3.5'
      } ${disabled ? 'opacity-65' : ''}`}
    >
      {/* Selected Tags Strip */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#7A7269]">
          <span>已選擇風格（可自由複選多項）</span>
          <span className="tabular-nums">已選 {value.length} 項</span>
        </div>

        <div
          data-testid="selected-styles-list"
          className="flex flex-wrap gap-1.5 min-h-[28px] items-center"
        >
          {value.length === 0 ? (
            <span className="text-xs text-[#8B7E71]">
              尚未選擇風格，請點擊下方標籤或新增自訂風格
            </span>
          ) : (
            value.map((st) => (
              <span
                key={st}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#23201D] text-[#FAF8F5] rounded-md"
              >
                <span>{st}</span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => handleRemove(st)}
                    aria-label={`移除風格 ${st}`}
                    className="p-0.5 text-[#D8D2C9] hover:text-white rounded transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))
          )}
        </div>
      </div>

      {/* Selectable Preset + Custom Style Tags */}
      <div className="pt-2.5 border-t border-[#F0ECE5] space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {allDisplayOptions.map((opt) => {
            const isSelected = selectedSet.has(opt);
            const isCustom = customSet.has(opt);
            return (
              <button
                key={opt}
                type="button"
                disabled={disabled}
                aria-pressed={isSelected}
                onClick={() => handleToggle(opt)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-[#EFEAE2] border-[#23201D] text-[#23201D] font-semibold'
                    : 'bg-[#FAF8F5] border-[#E7E2DA] text-[#5C554E] hover:border-[#C9C0B5] hover:text-[#23201D]'
                }`}
              >
                {isSelected && <Check className="w-3 h-3 shrink-0" />}
                <span>{opt}</span>
                {isCustom && (
                  <span className="text-[10px] text-[#8B7E71]">自訂</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Inline Custom Style Creation */}
        {!disabled && (
          <div className="pt-1.5 space-y-1">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customDraft}
                onChange={(e) => {
                  setCustomDraft(e.target.value);
                  setCustomError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustom();
                  }
                }}
                placeholder="輸入自訂風格並與其他風格複選（如：日系）..."
                aria-label="輸入自訂風格名稱"
                className={`flex-1 min-w-0 px-3 bg-[#FAF8F5] border border-[#DFD8CE] rounded-lg focus:outline-none focus:border-[#23201D] ${
                  compact ? 'py-1.5 text-xs' : 'py-2 text-xs'
                }`}
              />
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleAddCustom}
                className={`inline-flex items-center gap-1 px-3 font-medium text-[#23201D] bg-[#F3EFEA] hover:bg-[#E7E0D6] border border-[#DFD8CE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                  compact ? 'py-1.5 text-xs' : 'py-2 text-xs'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>新增自訂風格</span>
              </button>
            </div>
            {customError && (
              <p className="text-[11px] text-[#8E352E]">{customError}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
