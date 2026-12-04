import { useEffect, useRef, useState } from 'react';
import { Crop, Upload, X } from 'lucide-react';
import {
  COLOR_SWATCHES,
  CustomFieldOptions,
  CustomizableFieldKey,
  GarmentCategory,
  GarmentDraftInput,
  GarmentSeason,
  GarmentStyle,
  VerticalCropRange,
  WardrobeItem,
} from '../types/wardrobe';
import {
  cropImageByVerticalRange,
  getImageDimensionsFromSrc,
  readOriginalImageFileToDataUrl,
} from '../utils/imageUtils';
import {
  computeCategoryVerticalCrop,
  getItemStyles,
  getOriginalDisplayImageUrl,
  normalizeCropRange,
  validateGarmentInput,
} from '../utils/wardrobeLogic';
import { CustomOptionCombobox } from './CustomOptionCombobox';
import { GarmentImage } from './GarmentImage';
import { MultiStyleSelector } from './MultiStyleSelector';
import { VerticalCropEditor } from './VerticalCropEditor';

interface GarmentFormModalProps {
  isOpen: boolean;
  editingItem: WardrobeItem | null;
  mergedOptions: CustomFieldOptions;
  customOptions: CustomFieldOptions;
  onAddCustomOption: (field: CustomizableFieldKey, value: string) => Promise<void>;
  onClose: () => void;
  onSubmit: (input: GarmentDraftInput, existingId?: string) => Promise<void>;
}

export function GarmentFormModal({
  isOpen,
  editingItem,
  mergedOptions,
  customOptions,
  onAddCustomOption,
  onClose,
  onSubmit,
}: GarmentFormModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<GarmentCategory>('上衣');
  const [primaryColor, setPrimaryColor] = useState('米白色');
  const [garmentType, setGarmentType] = useState('');
  const [styles, setStyles] = useState<GarmentStyle[]>(['韓系']);
  const [season, setSeason] = useState<GarmentSeason>('四季皆宜');
  const [notes, setNotes] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [originalImageUrl, setOriginalImageUrl] = useState('');
  const [imageDims, setImageDims] = useState<{ width: number; height: number } | null>(null);
  const [cropRange, setCropRange] = useState<VerticalCropRange>({ top: 0, bottom: 1000 });
  const [cropReason, setCropReason] = useState('');
  const [hasCustomCrop, setHasCustomCrop] = useState(false);
  const [isNewPhotoUploaded, setIsNewPhotoUploaded] = useState(false);
  const [showCropEditor, setShowCropEditor] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const isSubmittingRef = useRef(false);
  const cropRequestIdRef = useRef(0);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    cropRequestIdRef.current += 1;
    setShowCropEditor(false);

    if (editingItem) {
      setName(editingItem.name);
      setCategory(editingItem.category);
      setPrimaryColor(editingItem.primaryColor);
      setGarmentType(editingItem.garmentType);
      const itemStyles = getItemStyles(editingItem);
      setStyles(itemStyles.length > 0 ? itemStyles : ['簡約']);
      setSeason(editingItem.season || '四季皆宜');
      setNotes(editingItem.notes ?? '');
      const fullImg = getOriginalDisplayImageUrl(editingItem);
      setImageUrl(editingItem.imageUrl);
      setOriginalImageUrl(fullImg);
      setIsNewPhotoUploaded(false);
      if (editingItem.cropRange) {
        const normalized = normalizeCropRange(editingItem.cropRange);
        setCropRange(normalized);
        setHasCustomCrop(true);
        const isCropped =
          normalized.top > 0 ||
          normalized.bottom < 1000 ||
          (normalized.left ?? 0) > 0 ||
          (normalized.right ?? 1000) < 1000;
        setCropReason(
          isCropped
            ? '目前已套用裁切預覽，原始完整照片已另外保存'
            : '目前保留完整原始照片'
        );
      } else {
        setCropRange({ top: 0, bottom: 1000 });
        setHasCustomCrop(false);
        setCropReason(
          editingItem.imageUrl !== fullImg
            ? '目前已套用預覽裁切，原始完整照片已另外保存'
            : '目前保留完整原始照片（可手動調整裁切範圍）'
        );
      }
      getImageDimensionsFromSrc(fullImg)
        .then((dims) => {
          if (!cancelled) setImageDims(dims);
        })
        .catch(() => {
          if (!cancelled) setImageDims(null);
        });
    } else {
      setName('');
      setCategory('上衣');
      setPrimaryColor('米白色');
      setGarmentType('');
      setStyles(['韓系']);
      setSeason('四季皆宜');
      setNotes('');
      setImageUrl('');
      setOriginalImageUrl('');
      setImageDims(null);
      setCropRange({ top: 0, bottom: 1000 });
      setCropReason('');
      setHasCustomCrop(false);
      setIsNewPhotoUploaded(false);
    }
    setErrors([]);
    return () => {
      cancelled = true;
    };
  }, [isOpen, editingItem]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const applyCropFromOriginal = async (
    origSrc: string,
    nextRange: VerticalCropRange,
    reasonText: string,
    customFlag: boolean
  ) => {
    const reqId = ++cropRequestIdRef.current;
    setCropRange(nextRange);
    setCropReason(reasonText);
    setHasCustomCrop(customFlag);
    const cropped = await cropImageByVerticalRange(origSrc, nextRange);
    if (cropRequestIdRef.current === reqId) {
      setImageUrl(cropped);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    try {
      const { dataUrl, width, height } = await readOriginalImageFileToDataUrl(file);
      setOriginalImageUrl(dataUrl);
      setImageDims({ width, height });
      setIsNewPhotoUploaded(true);
      const autoCrop = computeCategoryVerticalCrop({
        category,
        imageWidth: width,
        imageHeight: height,
      });
      await applyCropFromOriginal(
        dataUrl,
        normalizeCropRange(autoCrop),
        autoCrop.reason,
        false
      );
      setErrors([]);
    } catch (err) {
      setErrors([err instanceof Error ? err.message : '圖片處理失敗']);
    }
  };

  const handleCategoryChange = (nextCategory: GarmentCategory) => {
    setCategory(nextCategory);
    if (
      originalImageUrl &&
      imageDims &&
      !hasCustomCrop &&
      (isNewPhotoUploaded || !editingItem)
    ) {
      const autoCrop = computeCategoryVerticalCrop({
        category: nextCategory,
        imageWidth: imageDims.width,
        imageHeight: imageDims.height,
      });
      void applyCropFromOriginal(
        originalImageUrl,
        normalizeCropRange(autoCrop),
        autoCrop.reason,
        false
      );
    }
  };

  const handleApplyAutoCrop = () => {
    if (!originalImageUrl) return;
    const autoCrop = computeCategoryVerticalCrop({
      category,
      imageWidth: imageDims?.width,
      imageHeight: imageDims?.height,
    });
    void applyCropFromOriginal(
      originalImageUrl,
      normalizeCropRange(autoCrop),
      autoCrop.reason,
      false
    );
  };

  const handleResetFullOriginal = () => {
    if (!originalImageUrl) return;
    void applyCropFromOriginal(
      originalImageUrl,
      { top: 0, bottom: 1000 },
      '已恢復完整原始照片（不做裁切）',
      true
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || isSaving) return;
    const draft: GarmentDraftInput = {
      name: name.trim(),
      category: category.trim(),
      primaryColor: primaryColor.trim(),
      garmentType: garmentType.trim(),
      styles,
      season: season.trim() || '四季皆宜',
      notes: notes.trim(),
      imageUrl,
      originalImageUrl: originalImageUrl || imageUrl,
      cropRange,
    };
    const validationErrors = validateGarmentInput(draft);
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    isSubmittingRef.current = true;
    setIsSaving(true);
    setErrors([]);
    try {
      await onSubmit(draft, editingItem?.id);
      onClose();
    } catch (err) {
      setErrors([err instanceof Error ? err.message : '儲存衣物失敗']);
    } finally {
      isSubmittingRef.current = false;
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="garment-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#23201D]/45 backdrop-blur-xs p-4 overflow-y-auto"
    >
      <div className="bg-[#FAF8F5] border border-[#E7E2DA] rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="sticky top-0 z-10 bg-[#FAF8F5] border-b border-[#E7E2DA] px-6 py-4 flex items-center justify-between">
          <div>
            <h2
              id="garment-modal-title"
              className="text-lg font-semibold text-[#23201D]"
            >
              {editingItem ? `編輯衣物 · ${editingItem.id}` : '手動新增衣物'}
            </h2>
            <p className="text-xs text-[#7A7269] mt-0.5">
              可選擇預設選項或於選單內自由新增自訂分類，確認後永久保存於個人衣櫃
            </p>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="關閉視窗"
            className="p-2 text-[#6E675F] hover:text-[#23201D] disabled:opacity-40 rounded-lg hover:bg-[#EFEAE2] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {errors.length > 0 && (
            <div className="bg-[#FDF4F3] border border-[#E5B8B4] text-[#8E352E] rounded-xl p-3.5 text-xs space-y-1">
              {errors.map((err, idx) => (
                <p key={`${idx}-${err}`}>{err}</p>
              ))}
            </div>
          )}

          {/* Photo Upload + Simple Vertical Crop Preview */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
              <div className="sm:col-span-5 h-44 rounded-xl overflow-hidden border border-[#E7E2DA] bg-[#F5F2EC] flex items-center justify-center">
                {imageUrl ? (
                  <GarmentImage
                    src={imageUrl}
                    alt={name || '服飾預覽'}
                    className="w-full h-full p-2"
                    lightbox={{
                      originalSrc: originalImageUrl || imageUrl,
                      title: name || '服飾原始照片預覽',
                    }}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-[#8B7E71] p-4 text-center">
                    <Upload className="w-6 h-6 mb-2 opacity-70" />
                    <span className="text-xs">尚未上傳照片</span>
                  </div>
                )}
              </div>

              <div className="sm:col-span-7 space-y-2.5">
                <label
                  htmlFor="modal-photo-upload"
                  className="block text-xs font-medium text-[#23201D]"
                >
                  服飾照片（卡片預覽與原圖雙存）{' '}
                  <span className="text-[#9E473E]">*</span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="modal-photo-upload"
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#23201D] bg-[#FFFFFF] hover:bg-[#F3EFEA] border border-[#DFD8CE] rounded-lg cursor-pointer transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{imageUrl ? '更換服飾照片' : '選擇照片檔案'}</span>
                  </label>
                  {originalImageUrl && (
                    <button
                      type="button"
                      onClick={() => setShowCropEditor((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#23201D] bg-[#F3EFEA] hover:bg-[#E7E0D6] border border-[#DFD8CE] rounded-lg cursor-pointer transition-colors"
                    >
                      <Crop className="w-3.5 h-3.5" />
                      <span>{showCropEditor ? '收合裁切調整' : '調整裁切範圍'}</span>
                    </button>
                  )}
                </div>
                <input
                  id="modal-photo-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                <p className="text-xs text-[#7A7269] leading-relaxed">
                  {cropReason ||
                    '系統會另行完整保留您的原始照片，並依單品類別進行簡單上下裁切作為卡片預覽（不重繪、不去背）。'}
                </p>
              </div>
            </div>

            {showCropEditor && originalImageUrl && (
              <VerticalCropEditor
                originalSrc={originalImageUrl}
                range={cropRange}
                reason={cropReason}
                disabled={isSaving}
                onChange={(nextRange) => {
                  void applyCropFromOriginal(
                    originalImageUrl,
                    nextRange,
                    '已手動調整上下裁切範圍（原始完整照片仍另行保存）',
                    true
                  );
                }}
                onApplyAuto={handleApplyAutoCrop}
                onResetFull={handleResetFullOriginal}
              />
            )}
          </div>

          {/* Core Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="garment-name-input"
                className="block text-xs font-medium text-[#23201D] mb-1.5"
              >
                衣物名稱 <span className="text-[#9E473E]">*</span>
              </label>
              <input
                id="garment-name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：寬鬆米白亞麻襯衫"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FFFFFF] border border-[#DFD8CE] rounded-lg focus:outline-none focus:border-[#23201D]"
              />
            </div>

            <div>
              <label
                htmlFor="garment-type-select"
                className="block text-xs font-medium text-[#23201D] mb-1.5"
              >
                服飾款式 <span className="text-[#9E473E]">*</span>
              </label>
              <CustomOptionCombobox
                id="garment-type-select"
                ariaLabel="服飾款式"
                value={garmentType}
                options={mergedOptions.garmentType}
                customOptions={customOptions.garmentType}
                placeholder="選擇或新增款式（如：喇叭褲、短版）"
                onChange={setGarmentType}
                onAddCustomOption={(val) =>
                  onAddCustomOption('garmentType', val)
                }
              />
            </div>

            <div>
              <label
                htmlFor="garment-category-select"
                className="block text-xs font-medium text-[#23201D] mb-1.5"
              >
                服飾類別 <span className="text-[#9E473E]">*</span>
              </label>
              <CustomOptionCombobox
                id="garment-category-select"
                ariaLabel="服飾類別"
                value={category}
                options={mergedOptions.category}
                customOptions={customOptions.category}
                placeholder="選擇主分類或新增細分類"
                onChange={handleCategoryChange}
                onAddCustomOption={(val) => onAddCustomOption('category', val)}
              />
            </div>

            <div>
              <label
                htmlFor="garment-color-select"
                className="block text-xs font-medium text-[#23201D] mb-1.5"
              >
                主要顏色 <span className="text-[#9E473E]">*</span>
              </label>
              <CustomOptionCombobox
                id="garment-color-select"
                ariaLabel="主要顏色"
                value={primaryColor}
                options={mergedOptions.primaryColor}
                customOptions={customOptions.primaryColor}
                placeholder="選擇或新增顏色（如：灰紫色）"
                showColorDot
                onChange={setPrimaryColor}
                onAddCustomOption={(val) =>
                  onAddCustomOption('primaryColor', val)
                }
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {COLOR_SWATCHES.slice(0, 10).map((swatch) => (
                  <button
                    key={swatch.name}
                    type="button"
                    onClick={() => setPrimaryColor(swatch.name)}
                    title={swatch.name}
                    aria-label={`選擇顏色 ${swatch.name}`}
                    className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${
                      primaryColor === swatch.name
                        ? 'ring-2 ring-[#23201D] ring-offset-1 scale-110'
                        : ''
                    } ${swatch.border ? 'border border-[#D5CEC4]' : ''}`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="garment-season-select"
                className="block text-xs font-medium text-[#23201D] mb-1.5"
              >
                適合季節
              </label>
              <CustomOptionCombobox
                id="garment-season-select"
                ariaLabel="適合季節"
                value={season}
                options={mergedOptions.season}
                customOptions={customOptions.season}
                placeholder="選擇或新增季節"
                onChange={setSeason}
                onAddCustomOption={(val) => onAddCustomOption('season', val)}
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="garment-style-select"
                className="block text-xs font-medium text-[#23201D] mb-1.5"
              >
                風格定位（可複選） <span className="text-[#9E473E]">*</span>
              </label>
              <MultiStyleSelector
                id="garment-style-select"
                ariaLabel="風格定位"
                value={styles}
                options={mergedOptions.style}
                customOptions={customOptions.style}
                onChange={setStyles}
                onAddCustomOption={(val) => onAddCustomOption('style', val)}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="garment-notes-input"
              className="block text-xs font-medium text-[#23201D] mb-1.5"
            >
              材質與穿搭備註
            </label>
            <textarea
              id="garment-notes-input"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="記錄版型鬆緊度、材質特性或常搭單品..."
              className="w-full px-3.5 py-2 text-sm bg-[#FFFFFF] border border-[#DFD8CE] rounded-lg focus:outline-none focus:border-[#23201D]"
            />
          </div>

          <div className="pt-2 border-t border-[#E7E2DA] flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#5C554E] hover:text-[#23201D] disabled:opacity-40 bg-[#F3EFEA] hover:bg-[#E7E0D6] rounded-lg transition-colors cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {isSaving
                ? '儲存中...'
                : editingItem
                  ? '儲存變更'
                  : '確認加入衣櫃'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
