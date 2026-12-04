import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search } from 'lucide-react';
import { getColorHex } from '../utils/wardrobeLogic';

interface CustomOptionComboboxProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  options: string[];
  customOptions?: string[];
  placeholder?: string;
  disabled?: boolean;
  showColorDot?: boolean;
  includeUncertainOption?: boolean;
  highlightWarning?: boolean;
  compact?: boolean;
  triggerBgClass?: string;
  onChange: (value: string) => void;
  onAddCustomOption: (value: string) => Promise<void> | void;
}

export function CustomOptionCombobox({
  id,
  ariaLabel,
  value,
  options,
  customOptions = [],
  placeholder = '請選擇或新增',
  disabled = false,
  showColorDot = false,
  includeUncertainOption = false,
  highlightWarning = false,
  compact = false,
  triggerBgClass = 'bg-[#FFFFFF]',
  onChange,
  onAddCustomOption,
}: CustomOptionComboboxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const customInputRef = useRef<HTMLInputElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddingCustom, setIsAddingCustom] = useState(false);
  const [customDraft, setCustomDraft] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);
  const [isSubmittingCustom, setIsSubmittingCustom] = useState(false);

  const customSet = useMemo(() => new Set(customOptions), [customOptions]);

  const allDisplayOptions = useMemo(() => {
    const trimmedVal = value?.trim();
    const base =
      trimmedVal &&
      trimmedVal !== '待確認' &&
      !options.includes(trimmedVal)
        ? [...options, trimmedVal]
        : options;
    return base;
  }, [options, value]);

  const filteredOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allDisplayOptions;
    return allDisplayOptions.filter((opt) => opt.toLowerCase().includes(q));
  }, [allDisplayOptions, searchQuery]);

  const trimmedQuery = searchQuery.trim();
  const hasExactMatch = useMemo(() => {
    if (!trimmedQuery) return true;
    return allDisplayOptions.some(
      (opt) => opt.toLowerCase() === trimmedQuery.toLowerCase()
    );
  }, [allDisplayOptions, trimmedQuery]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setIsAddingCustom(false);
        setCustomDraft('');
        setCustomError(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        setIsAddingCustom(false);
        setCustomError(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && !isAddingCustom) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [isOpen, isAddingCustom]);

  useEffect(() => {
    if (isOpen && isAddingCustom) {
      requestAnimationFrame(() => customInputRef.current?.focus());
    }
  }, [isOpen, isAddingCustom]);

  const handleOpenToggle = () => {
    if (disabled) return;
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        setSearchQuery('');
        setIsAddingCustom(false);
        setCustomDraft('');
        setCustomError(null);
      }
      return next;
    });
  };

  const handleSelectOption = (optionValue: string) => {
    onChange(optionValue);
    setIsOpen(false);
    setSearchQuery('');
    setIsAddingCustom(false);
    setCustomDraft('');
    setCustomError(null);
  };

  const commitCustomValue = async (rawValue: string) => {
    if (isSubmittingCustom) return;
    const trimmed = rawValue.trim();
    if (!trimmed) {
      setCustomError('請輸入自訂選項名稱');
      return;
    }
    if (trimmed === '待確認') {
      setCustomError('無法將「待確認」設為自訂選項');
      return;
    }

    const existing = allDisplayOptions.find(
      (opt) => opt.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) {
      handleSelectOption(existing);
      return;
    }

    setIsSubmittingCustom(true);
    setCustomError(null);
    try {
      await onAddCustomOption(trimmed);
      onChange(trimmed);
      setIsOpen(false);
      setSearchQuery('');
      setIsAddingCustom(false);
      setCustomDraft('');
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : '新增自訂選項失敗');
    } finally {
      setIsSubmittingCustom(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={handleOpenToggle}
        className={`w-full flex items-center justify-between gap-2 border rounded-lg text-left transition-colors focus:outline-none focus:border-[#23201D] disabled:opacity-60 cursor-pointer ${triggerBgClass} ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2.5 text-sm'
        } ${
          highlightWarning
            ? 'border-[#C98A3A] text-[#9A5B13]'
            : 'border-[#DFD8CE] text-[#23201D]'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {showColorDot && value && value !== '待確認' && (
            <span
              className="w-3.5 h-3.5 rounded-full border border-[#D5CEC4] shrink-0"
              style={{ backgroundColor: getColorHex(value) }}
              aria-hidden="true"
            />
          )}
          <span className={value ? 'truncate' : 'text-[#8B7E71] truncate'}>
            {value === '待確認' ? '待確認（請選擇）' : value || placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#7A7269] shrink-0 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1.5 z-50 bg-[#FFFFFF] border border-[#DFD8CE] rounded-xl shadow-lg overflow-hidden">
          {/* Search Bar */}
          <div className="p-2 border-b border-[#F0ECE5] bg-[#FCFBF9]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8B7E71] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCustomError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (trimmedQuery && !hasExactMatch) {
                      commitCustomValue(trimmedQuery);
                    } else if (filteredOptions.length === 1) {
                      handleSelectOption(filteredOptions[0]);
                    }
                  }
                }}
                placeholder="搜尋或直接輸入..."
                aria-label={`${ariaLabel || '選項'}搜尋`}
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[#FFFFFF] border border-[#E7E2DA] rounded-lg focus:outline-none focus:border-[#23201D]"
              />
            </div>
          </div>

          {/* Options List */}
          <div
            role="listbox"
            aria-label={ariaLabel}
            className="max-h-48 overflow-y-auto py-1"
          >
            {includeUncertainOption && !trimmedQuery && (
              <button
                type="button"
                role="option"
                aria-selected={value === '待確認'}
                onClick={() => handleSelectOption('待確認')}
                className={`w-full px-3 py-2 text-xs text-left flex items-center justify-between hover:bg-[#FAF8F5] cursor-pointer ${
                  value === '待確認'
                    ? 'bg-[#FAF8F5] font-medium text-[#9A5B13]'
                    : 'text-[#9A5B13]'
                }`}
              >
                <span>待確認（請選擇）</span>
                {value === '待確認' && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            )}

            {filteredOptions.map((opt) => {
              const isSelected = opt === value;
              const isCustom = customSet.has(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelectOption(opt)}
                  className={`w-full px-3 py-2 text-xs text-left flex items-center justify-between gap-2 hover:bg-[#FAF8F5] transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#F5F2EC] font-semibold text-[#23201D]'
                      : 'text-[#23201D]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {showColorDot && (
                      <span
                        className="w-3 h-3 rounded-full border border-[#D5CEC4] shrink-0"
                        style={{ backgroundColor: getColorHex(opt) }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate">{opt}</span>
                    {isCustom && (
                      <span className="text-[10px] text-[#7A7269] shrink-0">
                        自訂
                      </span>
                    )}
                  </span>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-[#23201D] shrink-0" />
                  )}
                </button>
              );
            })}

            {trimmedQuery && !hasExactMatch && (
              <button
                type="button"
                onClick={() => commitCustomValue(trimmedQuery)}
                disabled={isSubmittingCustom}
                className="w-full px-3 py-2 text-xs text-left flex items-center gap-1.5 text-[#23201D] font-medium bg-[#FAF8F5] hover:bg-[#EFEAE2] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>新增並選取「{trimmedQuery}」</span>
              </button>
            )}

            {filteredOptions.length === 0 && !trimmedQuery && (
              <p className="px-3 py-2.5 text-xs text-[#8B7E71] text-center">
                尚無可選項目，請於下方新增
              </p>
            )}
          </div>

          {/* Footer: ＋新增自訂選項 */}
          <div className="p-2 border-t border-[#EFEAE2] bg-[#FAF8F5]">
            {isAddingCustom ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input
                    ref={customInputRef}
                    type="text"
                    value={customDraft}
                    onChange={(e) => {
                      setCustomDraft(e.target.value);
                      setCustomError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitCustomValue(customDraft);
                      }
                    }}
                    placeholder="輸入自訂選項名稱..."
                    aria-label="輸入自訂選項名稱"
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[#FFFFFF] border border-[#DFD8CE] rounded-lg focus:outline-none focus:border-[#23201D]"
                  />
                  <button
                    type="button"
                    disabled={isSubmittingCustom}
                    onClick={() => commitCustomValue(customDraft)}
                    className="px-2.5 py-1.5 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] disabled:opacity-50 rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    確認
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingCustom(false);
                      setCustomDraft('');
                      setCustomError(null);
                    }}
                    className="px-2 py-1.5 text-xs text-[#6E675F] hover:text-[#23201D] rounded-lg cursor-pointer"
                  >
                    取消
                  </button>
                </div>
                {customError && (
                  <p className="text-[11px] text-[#8E352E] px-1">
                    {customError}
                  </p>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsAddingCustom(true);
                  setCustomDraft(trimmedQuery && !hasExactMatch ? trimmedQuery : '');
                  setCustomError(null);
                }}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#23201D] hover:bg-[#EFEAE2] rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>新增自訂選項</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
