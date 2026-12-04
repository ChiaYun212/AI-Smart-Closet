import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Crop,
  Loader2,
  RotateCcw,
  ScanSearch,
  Upload,
} from 'lucide-react';
import {
  COLOR_SWATCHES,
  CustomFieldOptions,
  CustomizableFieldKey,
  DetectedGarmentCandidate,
  GarmentCategory,
  GarmentDraftInput,
  VerticalCropRange,
  WardrobeItem,
} from '../types/wardrobe';
import { analyzeAutoGarmentsApi } from '../utils/api';
import {
  cropImageByVerticalRange,
  getImageDimensionsFromSrc,
  readOriginalImageFileToDataUrl,
} from '../utils/imageUtils';
import {
  computeCategoryVerticalCrop,
  normalizeCropRange,
  selectOnlyCandidateInList,
  validateGarmentInput,
  validateMultiSelectedCandidates,
} from '../utils/wardrobeLogic';
import { CustomOptionCombobox } from './CustomOptionCombobox';
import { GarmentImage } from './GarmentImage';
import { MultiStyleSelector } from './MultiStyleSelector';
import { VerticalCropEditor } from './VerticalCropEditor';

interface AiRecognitionViewProps {
  mergedOptions: CustomFieldOptions;
  customOptions: CustomFieldOptions;
  onAddCustomOption: (
    field: CustomizableFieldKey,
    value: string
  ) => Promise<void>;
  onAddGarment: (input: GarmentDraftInput) => Promise<WardrobeItem>;
  onAddGarmentsBatch: (inputs: GarmentDraftInput[]) => Promise<WardrobeItem[]>;
  onGoToWardrobe: () => void;
}

interface EditableDetectedCandidate extends DetectedGarmentCandidate {
  selected: boolean;
  savedGarmentId: string | null;
  croppedPreviewUrl: string;
  cropRange: VerticalCropRange;
  cropReason: string;
  hasCustomCrop: boolean;
  showCropEditor: boolean;
}

export function AiRecognitionView({
  mergedOptions,
  customOptions,
  onAddCustomOption,
  onAddGarment,
  onAddGarmentsBatch,
  onGoToWardrobe,
}: AiRecognitionViewProps) {
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [imageDims, setImageDims] = useState<{ width: number; height: number } | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [detectionSummary, setDetectionSummary] = useState('');
  const [candidates, setCandidates] = useState<EditableDetectedCandidate[]>([]);
  const [activeTempId, setActiveTempId] = useState<string | null>(null);
  const [saveErrors, setSaveErrors] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [savedItems, setSavedItems] = useState<WardrobeItem[]>([]);

  const analyzeRequestIdRef = useRef(0);
  const isSavingRef = useRef(false);

  const handleFileSelect = async (file: File | undefined) => {
    if (!file) return;
    analyzeRequestIdRef.current += 1;
    setIsAnalyzing(false);
    setAnalyzeError(null);
    setSaveErrors([]);
    setSavedItems([]);
    setHasAnalyzed(false);
    setDetectionSummary('');
    setCandidates([]);
    setActiveTempId(null);

    try {
      const original = await readOriginalImageFileToDataUrl(file);
      setImageDataUrl(original.dataUrl);
      setMimeType(original.mimeType);
      setImageDims({ width: original.width, height: original.height });
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : '圖片讀取失敗');
    }
  };

  const handleAnalyzeAuto = async () => {
    if (isAnalyzing) return;
    if (!imageDataUrl) {
      setAnalyzeError('請先選擇或拖曳一張服飾或穿搭照片。');
      return;
    }

    const requestId = ++analyzeRequestIdRef.current;
    setIsAnalyzing(true);
    setAnalyzeError(null);
    setSaveErrors([]);
    setSavedItems([]);
    setCandidates([]);
    setActiveTempId(null);

    try {
      const dims =
        imageDims ??
        (await getImageDimensionsFromSrc(imageDataUrl).catch(() => null));
      const response = await analyzeAutoGarmentsApi(imageDataUrl, mimeType);
      if (analyzeRequestIdRef.current !== requestId) return;

      const candidateList: EditableDetectedCandidate[] = await Promise.all(
        response.items.map(async (item) => {
          const autoCrop = computeCategoryVerticalCrop({
            category: item.category,
            box2d: item.box2d,
            imageWidth: dims?.width,
            imageHeight: dims?.height,
          });
          const range = normalizeCropRange(autoCrop);
          const croppedPreviewUrl = await cropImageByVerticalRange(
            imageDataUrl,
            range
          );
          return {
            ...item,
            selected: true,
            savedGarmentId: null,
            croppedPreviewUrl,
            cropRange: range,
            cropReason: autoCrop.reason,
            hasCustomCrop: false,
            showCropEditor: false,
          };
        })
      );

      if (analyzeRequestIdRef.current !== requestId) return;

      setDetectionSummary(response.summary);
      setCandidates(candidateList);
      setHasAnalyzed(true);
      if (candidateList.length > 0) {
        setActiveTempId(candidateList[0].tempId);
      }
    } catch (err) {
      if (analyzeRequestIdRef.current !== requestId) return;
      setAnalyzeError(
        err instanceof Error ? err.message : 'AI 自動辨識服務暫時無法使用'
      );
    } finally {
      if (analyzeRequestIdRef.current === requestId) {
        setIsAnalyzing(false);
      }
    }
  };

  const updateCandidate = (
    tempId: string,
    patch: Partial<EditableDetectedCandidate>
  ) => {
    setCandidates((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, ...patch } : item))
    );
    setSaveErrors([]);
  };

  const updateCandidateCrop = async (
    tempId: string,
    nextRange: VerticalCropRange,
    reason: string,
    customFlag: boolean
  ) => {
    const preview = await cropImageByVerticalRange(imageDataUrl, nextRange);
    setCandidates((prev) =>
      prev.map((item) =>
        item.tempId === tempId
          ? {
              ...item,
              cropRange: nextRange,
              cropReason: reason,
              hasCustomCrop: customFlag,
              croppedPreviewUrl: preview,
            }
          : item
      )
    );
  };

  const handleCandidateCategoryChange = (
    cand: EditableDetectedCandidate,
    nextCategory: string
  ) => {
    updateCandidate(cand.tempId, {
      category: nextCategory,
      categoryUncertain: nextCategory === '待確認',
    });
    if (!cand.hasCustomCrop && imageDataUrl) {
      const autoCrop = computeCategoryVerticalCrop({
        category: nextCategory,
        box2d: cand.box2d,
        imageWidth: imageDims?.width,
        imageHeight: imageDims?.height,
      });
      void updateCandidateCrop(
        cand.tempId,
        normalizeCropRange(autoCrop),
        autoCrop.reason,
        false
      );
    }
  };

  const handleToggleAllCandidates = (checked: boolean) => {
    setCandidates((prev) =>
      prev.map((item) =>
        item.savedGarmentId ? item : { ...item, selected: checked }
      )
    );
    setSaveErrors([]);
  };

  const handleSelectOnlyCandidate = (targetTempId: string) => {
    setCandidates((prev) => selectOnlyCandidateInList(prev, targetTempId));
    setActiveTempId(targetTempId);
    setSaveErrors([]);
  };

  const unsavedSelectedCandidates = useMemo(
    () => candidates.filter((c) => c.selected && !c.savedGarmentId),
    [candidates]
  );

  // Streamlined 1-item confirmation (no forced checkbox step)
  const handleConfirmSaveSingleDetected = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingRef.current || isSaving) return;
    const target = candidates[0];
    if (!target || target.savedGarmentId) return;

    if (target.category === '待確認') {
      setSaveErrors(['「' + (target.name || '辨識單品') + '」類別尚未確認（目前為待確認），請先選擇正確的服飾類別再加入衣櫃。']);
      return;
    }

    const draft: GarmentDraftInput = {
      name: target.name.trim(),
      category: target.category as GarmentCategory,
      primaryColor: target.primaryColor.trim(),
      garmentType: target.garmentType.trim(),
      styles: target.styles,
      season: target.season,
      notes: target.description.trim(),
      imageUrl: target.croppedPreviewUrl || imageDataUrl,
      originalImageUrl: imageDataUrl,
      cropRange: target.cropRange,
    };

    const validation = validateGarmentInput(draft);
    if (validation.length > 0) {
      setSaveErrors(validation);
      return;
    }

    isSavingRef.current = true;
    setIsSaving(true);
    setSaveErrors([]);
    try {
      const created = await onAddGarment(draft);
      setCandidates((prev) =>
        prev.map((item) =>
          item.tempId === target.tempId
            ? { ...item, savedGarmentId: created.id, selected: false }
            : item
        )
      );
      setSavedItems((prev) => [...prev, created]);
    } catch (err) {
      setSaveErrors([err instanceof Error ? err.message : '加入衣櫃失敗']);
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  };

  // Multi-item selective batch confirmation
  const handleConfirmSaveMulti = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingRef.current || isSaving) return;
    const unsavedOnly = candidates
      .filter((c) => !c.savedGarmentId)
      .map((c) => ({
        ...c,
        imageUrl: c.croppedPreviewUrl || imageDataUrl,
      }));

    const validationErrors = validateMultiSelectedCandidates(unsavedOnly);
    if (validationErrors.length > 0) {
      setSaveErrors(validationErrors);
      return;
    }

    const draftsToSave: GarmentDraftInput[] = unsavedSelectedCandidates.map(
      (c) => ({
        name: c.name.trim(),
        category: c.category as GarmentCategory,
        primaryColor: c.primaryColor.trim(),
        garmentType: c.garmentType.trim(),
        styles: c.styles,
        season: c.season,
        notes: `${c.description}${c.positionLabel ? `（原圖位置：${c.positionLabel}）` : ''}`.trim(),
        imageUrl: c.croppedPreviewUrl || imageDataUrl,
        originalImageUrl: imageDataUrl,
        cropRange: c.cropRange,
      })
    );

    isSavingRef.current = true;
    setIsSaving(true);
    setSaveErrors([]);
    try {
      const createdList = await onAddGarmentsBatch(draftsToSave);
      const savedIdsByTempId = new Map<string, string>();
      unsavedSelectedCandidates.forEach((cand, idx) => {
        if (createdList[idx]) {
          savedIdsByTempId.set(cand.tempId, createdList[idx].id);
        }
      });

      setCandidates((prev) =>
        prev.map((item) => {
          const assignedId = savedIdsByTempId.get(item.tempId);
          return assignedId
            ? { ...item, savedGarmentId: assignedId, selected: false }
            : item;
        })
      );
      setSavedItems((prev) => [...prev, ...createdList]);
    } catch (err) {
      setSaveErrors([
        err instanceof Error ? err.message : '批次加入衣櫃失敗',
      ]);
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    analyzeRequestIdRef.current += 1;
    setIsAnalyzing(false);
    setImageDataUrl('');
    setHasAnalyzed(false);
    setDetectionSummary('');
    setCandidates([]);
    setActiveTempId(null);
    setAnalyzeError(null);
    setSaveErrors([]);
    setSavedItems([]);
  };

  const singleCandidate = candidates.length === 1 ? candidates[0] : null;
  const isSingleSaved = Boolean(singleCandidate?.savedGarmentId);

  return (
    <div className="space-y-8">
      {/* Unified Header */}
      <div className="pb-6 border-b border-[#E7E2DA]">
        <p className="text-xs tracking-widest text-[#7A7269] mb-1">
          GEMINI VISION STUDIO · AI 自動辨識
        </p>
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#23201D]">
          AI 自動辨識服飾與穿搭單品
        </h1>
        <p className="text-sm text-[#5C554E] mt-1 max-w-3xl">
          無需手動切換模式，無論上傳單件服飾、模特兒全身照或平拍多單品圖，系統皆會自動掃描並拆解出每一件衣物、鞋履與配件，完整保留原始照片並供您個別編輯確認加入衣櫃。
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Upload & Natural-Aspect Preview with Interactive Bounding Boxes */}
        <section className="lg:col-span-5 bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-6 space-y-5 lg:sticky lg:top-24">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#23201D]">
              01. 上傳服飾或穿搭照片
            </h2>
            {imageDataUrl && (
              <button
                type="button"
                onClick={handleReset}
                className="text-xs text-[#7A7269] hover:text-[#23201D] underline cursor-pointer"
              >
                清除照片
              </button>
            )}
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFileSelect(e.dataTransfer.files?.[0]);
            }}
            className="w-full rounded-xl border border-dashed border-[#C9C0B5] bg-[#FAF8F5] overflow-hidden"
          >
            {imageDataUrl ? (
              /* Natural aspect container so percentage bounding boxes align 1:1 */
              <div className="relative w-full bg-[#F3EFEA]">
                <img
                  src={imageDataUrl}
                  alt="待辨識原始照片預覽"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto block select-none"
                />
                {candidates.map((cand, index) => {
                  if (!cand.box2d) return null;
                  const [ymin, xmin, ymax, xmax] = cand.box2d;
                  const isFocused = activeTempId === cand.tempId;
                  const isChecked =
                    cand.selected || Boolean(cand.savedGarmentId);
                  return (
                    <button
                      key={cand.tempId}
                      type="button"
                      onClick={() => setActiveTempId(cand.tempId)}
                      aria-label={`標示區域 ${index + 1}：${cand.name}`}
                      style={{
                        top: `${ymin / 10}%`,
                        left: `${xmin / 10}%`,
                        width: `${(xmax - xmin) / 10}%`,
                        height: `${(ymax - ymin) / 10}%`,
                      }}
                      className={`absolute transition-all cursor-pointer focus-visible:outline-none ${
                        isFocused
                          ? 'border-2 border-[#23201D] bg-[#23201D]/10 z-20'
                          : isChecked
                            ? 'border-[1.5px] border-[#23201D]/80 bg-transparent hover:bg-[#23201D]/5 z-10'
                            : 'border-[1.5px] border-dashed border-[#8B7E71]/80 bg-[#FAF8F5]/20 z-10'
                      }`}
                    >
                      <span
                        className={`absolute -top-0.5 -left-0.5 px-1.5 py-0.5 text-[10px] font-medium leading-none rounded-br-sm whitespace-nowrap ${
                          isFocused || isChecked
                            ? 'bg-[#23201D] text-[#FAF8F5]'
                            : 'bg-[#8B7E71] text-[#FAF8F5]'
                        }`}
                      >
                        {String(index + 1).padStart(2, '0')} {cand.category}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <label
                htmlFor="ai-garment-file-input"
                className="aspect-[4/3] w-full flex flex-col items-center justify-center p-6 text-center cursor-pointer hover:bg-[#F3EFEA] transition-colors"
              >
                <Upload className="w-7 h-7 text-[#8B7E71] mb-3 stroke-[1.5]" />
                <span className="text-sm font-medium text-[#23201D]">
                  點擊選擇或拖曳服飾／穿搭照片至此
                </span>
                <span className="text-xs text-[#7A7269] mt-1.5 max-w-xs leading-relaxed">
                  自動適用單件商品、模特兒全身照、多人穿搭與平拍多件照片
                </span>
              </label>
            )}
          </div>

          <input
            id="ai-garment-file-input"
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.currentTarget.value = '';
              handleFileSelect(file);
            }}
            className="sr-only"
          />

          {analyzeError && (
            <div className="bg-[#FDF4F3] border border-[#E5B8B4] text-[#8E352E] rounded-lg p-3.5 text-xs leading-relaxed">
              {analyzeError}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <label
              htmlFor="ai-garment-file-input"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-[#23201D] bg-[#F3EFEA] hover:bg-[#E7E0D6] border border-[#DFD8CE] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{imageDataUrl ? '更換照片' : '選擇圖片'}</span>
            </label>

            <button
              type="button"
              disabled={!imageDataUrl || isAnalyzing}
              onClick={handleAnalyzeAuto}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>AI 自動辨識中...</span>
                </>
              ) : hasAnalyzed ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>重新辨識此照片</span>
                </>
              ) : (
                <>
                  <ScanSearch className="w-3.5 h-3.5" />
                  <span>開始 AI 自動辨識</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Right Column: Dynamic Presentation (Idle / Loading / 0 / 1 / N items) */}
        <section className="lg:col-span-7 bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#23201D]">
                02. 自動辨識結果與確認加入
              </h2>
              {hasAnalyzed && candidates.length === 1 && !isSingleSaved && (
                <p className="text-xs text-[#7A7269] mt-0.5">
                  已自動辨識出 1 件單品 · 可直接調整欄位並加入衣櫃
                </p>
              )}
              {hasAnalyzed && candidates.length >= 2 && (
                <p className="text-xs text-[#7A7269] mt-0.5 tabular-nums">
                  共辨識出 {candidates.length} 件獨立物件 · 已勾選{' '}
                  {unsavedSelectedCandidates.length} 件待加入
                </p>
              )}
            </div>

            {hasAnalyzed && candidates.length >= 2 && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleAllCandidates(true)}
                  className="px-3 py-1.5 text-xs font-medium text-[#23201D] bg-[#F3EFEA] hover:bg-[#E7E0D6] rounded-lg transition-colors cursor-pointer"
                >
                  全選
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleAllCandidates(false)}
                  className="px-3 py-1.5 text-xs font-medium text-[#5C554E] bg-[#F3EFEA] hover:bg-[#E7E0D6] rounded-lg transition-colors cursor-pointer"
                >
                  取消全選
                </button>
              </div>
            )}
          </div>

          {savedItems.length > 0 && (
            <div className="bg-[#F4F7F3] border border-[#C9D8C5] rounded-xl p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-[#2F5233]">
                <Check className="w-4 h-4 shrink-0" />
                <h3 className="text-sm font-semibold">
                  已成功加入 {savedItems.length} 件單品至衣櫃！
                </h3>
              </div>
              <p className="text-xs text-[#435545] leading-relaxed">
                已建立編號：
                {savedItems
                  .map((item) => `${item.name}（${item.id}）`)
                  .join('、')}
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onGoToWardrobe}
                  className="px-3.5 py-1.5 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] rounded-lg transition-colors cursor-pointer"
                >
                  前往我的衣櫃查看
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-3.5 py-1.5 text-xs font-medium text-[#23201D] bg-[#FFFFFF] hover:bg-[#F3EFEA] border border-[#DFD8CE] rounded-lg transition-colors cursor-pointer"
                >
                  繼續上傳下一張照片
                </button>
              </div>
            </div>
          )}

          {isAnalyzing ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="w-7 h-7 text-[#23201D] animate-spin mx-auto" />
              <p className="text-sm font-medium text-[#23201D]">
                Gemini 正在自動掃描照片中的所有服飾與配件...
              </p>
              <p className="text-xs text-[#7A7269]">
                會依序辨識上衣、褲裙、外套、鞋履、包袋與飾品並標示各單品於原圖中的位置
              </p>
            </div>
          ) : !hasAnalyzed ? (
            <div className="py-12 px-4 text-center space-y-3 bg-[#FAF8F5] rounded-xl border border-[#EFEAE2]">
              <p className="text-sm font-medium text-[#23201D]">
                等待上傳並啟動 AI 自動辨識
              </p>
              <p className="text-xs text-[#6E675F] max-w-md mx-auto leading-relaxed">
                上傳照片後點擊「開始 AI 自動辨識」。若照片只有一件衣物，將直接顯示該單品確認表單；若包含多件穿搭單品（如背心、長褲、鞋子、包包或配件），系統將逐一列出並讓您自由挑選加入。
              </p>
            </div>
          ) : candidates.length === 0 ? (
            <div
              data-testid="empty-detection-notice"
              className="py-12 px-5 text-center space-y-3 bg-[#FAF8F5] rounded-xl border border-[#EFEAE2]"
            >
              <p className="text-sm font-medium text-[#23201D]">
                找不到可辨識的服飾或配件物件
              </p>
              <p className="text-xs text-[#5C554E] max-w-md mx-auto leading-relaxed">
                {detectionSummary ||
                  '此照片中未偵測到清晰的服飾、鞋子、包袋或穿戴配件。請確認光線充足且物件未被過度遮擋，或更換其他照片重試。'}
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleAnalyzeAuto}
                  className="px-3.5 py-2 text-xs font-medium text-[#23201D] bg-[#FFFFFF] hover:bg-[#F3EFEA] border border-[#DFD8CE] rounded-lg transition-colors cursor-pointer"
                >
                  重新辨識此照片
                </button>
                <label
                  htmlFor="ai-garment-file-input"
                  className="px-3.5 py-2 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] rounded-lg transition-colors cursor-pointer"
                >
                  更換其他照片
                </label>
              </div>
            </div>
          ) : singleCandidate ? (
            /* Single detected item: streamlined form with NO forced checkbox workflow */
            isSingleSaved ? null : (
              <form
                onSubmit={handleConfirmSaveSingleDetected}
                data-testid="single-detected-form"
                className="space-y-5"
              >
                {detectionSummary && (
                  <div className="bg-[#FAF8F5] border border-[#E7E2DA] rounded-lg p-3.5 text-xs text-[#5C554E] leading-relaxed">
                    <span className="font-medium text-[#23201D]">
                      AI 辨識摘要：
                    </span>
                    {detectionSummary}
                  </div>
                )}

                {saveErrors.length > 0 && (
                  <div className="bg-[#FDF4F3] border border-[#E5B8B4] text-[#8E352E] rounded-lg p-3.5 text-xs space-y-1">
                    {saveErrors.map((err, idx) => (
                      <p key={`${idx}-${err}`}>{err}</p>
                    ))}
                  </div>
                )}

                <div className="space-y-3 p-4 rounded-xl bg-[#FAF8F5] border border-[#E7E2DA]">
                  <div className="flex flex-col sm:flex-row gap-4 items-start">
                    <div className="w-full sm:w-28 shrink-0 flex justify-center sm:justify-start">
                      <GarmentImage
                        src={singleCandidate.croppedPreviewUrl || imageDataUrl}
                        alt={`${singleCandidate.name} 卡片預覽`}
                        className="w-28 h-32 rounded-lg border border-[#E7E2DA] p-1.5"
                        lightbox={{
                          originalSrc: imageDataUrl,
                          title: singleCandidate.name || '原始上傳照片',
                          subtitle: singleCandidate.positionLabel
                            ? `原圖位置：${singleCandidate.positionLabel}`
                            : undefined,
                        }}
                      />
                    </div>

                    <div className="flex-1 text-xs text-[#5C554E] space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-[#23201D]">
                          偵測位置：{singleCandidate.positionLabel}
                        </span>
                        {singleCandidate.category === '待確認' && (
                          <span className="inline-flex items-center gap-1 font-medium text-[#9A5B13]">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>類別待確認，請先選擇分類</span>
                          </span>
                        )}
                      </div>
                      <p className="leading-relaxed">
                        {singleCandidate.cropReason}。原始完整照片會另行保存，點擊預覽縮圖即可查看完整原圖。
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          updateCandidate(singleCandidate.tempId, {
                            showCropEditor: !singleCandidate.showCropEditor,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-[#23201D] bg-[#FFFFFF] hover:bg-[#F3EFEA] border border-[#DFD8CE] rounded-lg transition-colors cursor-pointer"
                      >
                        <Crop className="w-3 h-3" />
                        <span>
                          {singleCandidate.showCropEditor
                            ? '收合裁切調整'
                            : '調整裁切範圍'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {singleCandidate.showCropEditor && (
                    <VerticalCropEditor
                      originalSrc={imageDataUrl}
                      range={singleCandidate.cropRange}
                      reason={singleCandidate.cropReason}
                      disabled={isSaving}
                      onChange={(nextRange) => {
                        void updateCandidateCrop(
                          singleCandidate.tempId,
                          nextRange,
                          '已手動調整上下裁切範圍（原圖另行保存）',
                          true
                        );
                      }}
                      onApplyAuto={() => {
                        const autoCrop = computeCategoryVerticalCrop({
                          category: singleCandidate.category,
                          box2d: singleCandidate.box2d,
                          imageWidth: imageDims?.width,
                          imageHeight: imageDims?.height,
                        });
                        void updateCandidateCrop(
                          singleCandidate.tempId,
                          normalizeCropRange(autoCrop),
                          autoCrop.reason,
                          false
                        );
                      }}
                      onResetFull={() => {
                        void updateCandidateCrop(
                          singleCandidate.tempId,
                          { top: 0, bottom: 1000 },
                          '已恢復完整原始照片（不做裁切）',
                          true
                        );
                      }}
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="auto-single-name"
                      className="block text-xs font-medium text-[#23201D] mb-1.5"
                    >
                      建議單品名稱 <span className="text-[#9E473E]">*</span>
                    </label>
                    <input
                      id="auto-single-name"
                      type="text"
                      value={singleCandidate.name}
                      onChange={(e) =>
                        updateCandidate(singleCandidate.tempId, {
                          name: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2 text-sm bg-[#FAF8F5] border border-[#DFD8CE] rounded-lg focus:outline-none focus:border-[#23201D]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auto-single-type"
                      className="block text-xs font-medium text-[#23201D] mb-1.5"
                    >
                      服飾款式 <span className="text-[#9E473E]">*</span>
                    </label>
                    <CustomOptionCombobox
                      id="auto-single-type"
                      ariaLabel="服飾款式"
                      value={singleCandidate.garmentType}
                      options={mergedOptions.garmentType}
                      customOptions={customOptions.garmentType}
                      triggerBgClass="bg-[#FAF8F5]"
                      placeholder="選擇或新增款式"
                      onChange={(val) =>
                        updateCandidate(singleCandidate.tempId, {
                          garmentType: val,
                        })
                      }
                      onAddCustomOption={(val) =>
                        onAddCustomOption('garmentType', val)
                      }
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auto-single-category"
                      className="block text-xs font-medium text-[#23201D] mb-1.5"
                    >
                      服飾類別 <span className="text-[#9E473E]">*</span>
                    </label>
                    <CustomOptionCombobox
                      id="auto-single-category"
                      ariaLabel="服飾類別"
                      value={singleCandidate.category}
                      options={mergedOptions.category}
                      customOptions={customOptions.category}
                      triggerBgClass="bg-[#FAF8F5]"
                      includeUncertainOption
                      highlightWarning={singleCandidate.category === '待確認'}
                      placeholder="選擇主分類或新增細分類"
                      onChange={(val) =>
                        handleCandidateCategoryChange(singleCandidate, val)
                      }
                      onAddCustomOption={(val) =>
                        onAddCustomOption('category', val)
                      }
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auto-single-color"
                      className="block text-xs font-medium text-[#23201D] mb-1.5"
                    >
                      主要顏色 <span className="text-[#9E473E]">*</span>
                    </label>
                    <CustomOptionCombobox
                      id="auto-single-color"
                      ariaLabel="主要顏色"
                      value={singleCandidate.primaryColor}
                      options={mergedOptions.primaryColor}
                      customOptions={customOptions.primaryColor}
                      triggerBgClass="bg-[#FAF8F5]"
                      showColorDot
                      placeholder="選擇或新增顏色"
                      onChange={(val) =>
                        updateCandidate(singleCandidate.tempId, {
                          primaryColor: val,
                        })
                      }
                      onAddCustomOption={(val) =>
                        onAddCustomOption('primaryColor', val)
                      }
                    />
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {COLOR_SWATCHES.slice(0, 10).map((swatch) => (
                        <button
                          key={swatch.name}
                          type="button"
                          onClick={() =>
                            updateCandidate(singleCandidate.tempId, {
                              primaryColor: swatch.name,
                            })
                          }
                          title={swatch.name}
                          aria-label={`選擇顏色 ${swatch.name}`}
                          className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${
                            singleCandidate.primaryColor === swatch.name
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
                      htmlFor="auto-single-season"
                      className="block text-xs font-medium text-[#23201D] mb-1.5"
                    >
                      適合季節
                    </label>
                    <CustomOptionCombobox
                      id="auto-single-season"
                      ariaLabel="適合季節"
                      value={singleCandidate.season}
                      options={mergedOptions.season}
                      customOptions={customOptions.season}
                      triggerBgClass="bg-[#FAF8F5]"
                      placeholder="選擇或新增季節"
                      onChange={(val) =>
                        updateCandidate(singleCandidate.tempId, {
                          season: val,
                        })
                      }
                      onAddCustomOption={(val) =>
                        onAddCustomOption('season', val)
                      }
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="auto-single-style"
                      className="block text-xs font-medium text-[#23201D] mb-1.5"
                    >
                      風格定位（AI 建議多重風格，可增減）{' '}
                      <span className="text-[#9E473E]">*</span>
                    </label>
                    <MultiStyleSelector
                      id="auto-single-style"
                      ariaLabel="風格定位"
                      value={singleCandidate.styles}
                      options={mergedOptions.style}
                      customOptions={customOptions.style}
                      onChange={(nextStyles) =>
                        updateCandidate(singleCandidate.tempId, {
                          styles: nextStyles,
                        })
                      }
                      onAddCustomOption={(val) =>
                        onAddCustomOption('style', val)
                      }
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auto-single-notes"
                    className="block text-xs font-medium text-[#23201D] mb-1.5"
                  >
                    細節與穿搭備註
                  </label>
                  <textarea
                    id="auto-single-notes"
                    rows={3}
                    value={singleCandidate.description}
                    onChange={(e) =>
                      updateCandidate(singleCandidate.tempId, {
                        description: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF8F5] border border-[#DFD8CE] rounded-lg focus:outline-none focus:border-[#23201D]"
                  />
                </div>

                <div className="pt-2 border-t border-[#E7E2DA] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="px-4 py-2 text-xs font-medium text-[#5C554E] bg-[#F3EFEA] hover:bg-[#E7E0D6] rounded-lg transition-colors cursor-pointer"
                  >
                    捨棄並重來
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2.5 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    {isSaving ? '儲存中...' : '確認加入衣櫃'}
                  </button>
                </div>
              </form>
            )
          ) : (
            /* Multiple detected items: checklist + individual crops + selective add */
            <form
              onSubmit={handleConfirmSaveMulti}
              data-testid="multi-detected-form"
              className="space-y-4"
            >
              {detectionSummary && (
                <div className="bg-[#FAF8F5] border border-[#E7E2DA] rounded-lg p-3.5 text-xs text-[#5C554E] leading-relaxed">
                  {detectionSummary}
                </div>
              )}

              {saveErrors.length > 0 && (
                <div className="bg-[#FDF4F3] border border-[#E5B8B4] text-[#8E352E] rounded-lg p-3.5 text-xs space-y-1">
                  {saveErrors.map((err, idx) => (
                    <p key={`${idx}-${err}`}>{err}</p>
                  ))}
                </div>
              )}

              <div className="space-y-4">
                {candidates.map((item, idx) => {
                  const isFocused = activeTempId === item.tempId;
                  const isSaved = Boolean(item.savedGarmentId);

                  return (
                    <div
                      key={item.tempId}
                      data-testid={`detected-item-card-${idx}`}
                      onMouseEnter={() => setActiveTempId(item.tempId)}
                      className={`rounded-xl border p-4 transition-colors space-y-3.5 ${
                        isSaved
                          ? 'bg-[#F7FAF6] border-[#C9D8C5]'
                          : isFocused
                            ? 'bg-[#FFFFFF] border-[#23201D]'
                            : item.selected
                              ? 'bg-[#FFFFFF] border-[#E7E2DA]'
                              : 'bg-[#FAF8F5] border-[#E7E2DA] opacity-75'
                      }`}
                    >
                      {/* Top Selection Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#F0ECE5]">
                        <label className="inline-flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            disabled={isSaved}
                            onChange={(e) =>
                              updateCandidate(item.tempId, {
                                selected: e.target.checked,
                              })
                            }
                            aria-label={`選取加入 ${item.name}`}
                            className="w-4 h-4 accent-[#23201D] rounded cursor-pointer"
                          />
                          <span className="font-mono text-xs font-semibold text-[#23201D]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="text-xs text-[#6E675F]">
                            原圖位置：{item.positionLabel}
                          </span>
                        </label>

                        <div className="flex items-center gap-2">
                          {item.category === '待確認' && !isSaved && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#9A5B13]">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>類別待確認，請選擇分類</span>
                            </span>
                          )}
                          {!isSaved && (
                            <button
                              type="button"
                              onClick={() =>
                                handleSelectOnlyCandidate(item.tempId)
                              }
                              className="px-2.5 py-1 text-[11px] font-medium text-[#23201D] bg-[#F3EFEA] hover:bg-[#E7E0D6] rounded-md transition-colors cursor-pointer"
                            >
                              僅選這件
                            </button>
                          )}
                          {isSaved && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2F5233] font-mono">
                              <Check className="w-3.5 h-3.5" />
                              <span>已加入 {item.savedGarmentId}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Cropped Card Preview Thumbnail + Individual Editable Form */}
                      <div className="flex flex-col sm:flex-row gap-4 items-start">
                        <div className="w-full sm:w-28 shrink-0 flex flex-col items-center sm:items-start gap-1.5">
                          <GarmentImage
                            src={item.croppedPreviewUrl || imageDataUrl}
                            alt={`${item.name} 卡片預覽`}
                            className="w-28 h-32 rounded-lg border border-[#E7E2DA] p-1.5"
                            lightbox={{
                              originalSrc: imageDataUrl,
                              title: item.name || `物件 ${idx + 1}`,
                              subtitle: `原圖位置：${item.positionLabel}`,
                            }}
                          />
                          {!isSaved && (
                            <button
                              type="button"
                              onClick={() =>
                                updateCandidate(item.tempId, {
                                  showCropEditor: !item.showCropEditor,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#5C554E] hover:text-[#23201D] bg-[#F3EFEA] hover:bg-[#E7E0D6] rounded-md transition-colors cursor-pointer"
                            >
                              <Crop className="w-3 h-3" />
                              <span>
                                {item.showCropEditor ? '收合裁切' : '調整裁切'}
                              </span>
                            </button>
                          )}
                        </div>

                        <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="sm:col-span-2 text-[11px] text-[#6E675F] bg-[#FAF8F5] border border-[#EFEAE2] rounded-lg px-3 py-1.5">
                            預覽裁切：{item.cropReason}（垂直{' '}
                            {Math.round(item.cropRange.top / 10)}%–
                            {Math.round(item.cropRange.bottom / 10)}%
                            {((item.cropRange.left ?? 0) > 0 ||
                              (item.cropRange.right ?? 1000) < 1000) &&
                              ` · 水平 ${Math.round((item.cropRange.left ?? 0) / 10)}%–${Math.round((item.cropRange.right ?? 1000) / 10)}%`}
                            ，完整原圖另行保存）
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-[#6E675F] mb-1">
                              物件名稱
                            </label>
                            <input
                              type="text"
                              disabled={isSaved}
                              value={item.name}
                              aria-label={`第 ${idx + 1} 項物件名稱`}
                              onChange={(e) =>
                                updateCandidate(item.tempId, {
                                  name: e.target.value,
                                })
                              }
                              className="w-full px-3 py-1.5 text-xs bg-[#FAF8F5] border border-[#DFD8CE] rounded-lg focus:outline-none focus:border-[#23201D] disabled:opacity-60"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-[#6E675F] mb-1">
                              服飾類別
                            </label>
                            <CustomOptionCombobox
                              compact
                              disabled={isSaved}
                              ariaLabel={`第 ${idx + 1} 項服飾類別`}
                              value={item.category}
                              options={mergedOptions.category}
                              customOptions={customOptions.category}
                              triggerBgClass="bg-[#FAF8F5]"
                              includeUncertainOption
                              highlightWarning={item.category === '待確認'}
                              placeholder="選擇類別"
                              onChange={(val) =>
                                handleCandidateCategoryChange(item, val)
                              }
                              onAddCustomOption={(val) =>
                                onAddCustomOption('category', val)
                              }
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-[#6E675F] mb-1">
                              主要顏色
                            </label>
                            <CustomOptionCombobox
                              compact
                              disabled={isSaved}
                              ariaLabel={`第 ${idx + 1} 項主要顏色`}
                              value={item.primaryColor}
                              options={mergedOptions.primaryColor}
                              customOptions={customOptions.primaryColor}
                              triggerBgClass="bg-[#FAF8F5]"
                              showColorDot
                              placeholder="選擇或新增顏色"
                              onChange={(val) =>
                                updateCandidate(item.tempId, {
                                  primaryColor: val,
                                })
                              }
                              onAddCustomOption={(val) =>
                                onAddCustomOption('primaryColor', val)
                              }
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-[#6E675F] mb-1">
                              款式
                            </label>
                            <CustomOptionCombobox
                              compact
                              disabled={isSaved}
                              ariaLabel={`第 ${idx + 1} 項款式`}
                              value={item.garmentType}
                              options={mergedOptions.garmentType}
                              customOptions={customOptions.garmentType}
                              triggerBgClass="bg-[#FAF8F5]"
                              placeholder="選擇或新增款式"
                              onChange={(val) =>
                                updateCandidate(item.tempId, {
                                  garmentType: val,
                                })
                              }
                              onAddCustomOption={(val) =>
                                onAddCustomOption('garmentType', val)
                              }
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-[#6E675F] mb-1">
                              適合季節
                            </label>
                            <CustomOptionCombobox
                              compact
                              disabled={isSaved}
                              ariaLabel={`第 ${idx + 1} 項適合季節`}
                              value={item.season}
                              options={mergedOptions.season}
                              customOptions={customOptions.season}
                              triggerBgClass="bg-[#FAF8F5]"
                              placeholder="選擇或新增季節"
                              onChange={(val) =>
                                updateCandidate(item.tempId, {
                                  season: val,
                                })
                              }
                              onAddCustomOption={(val) =>
                                onAddCustomOption('season', val)
                              }
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-[#6E675F] mb-1">
                              風格（可複選與自訂）
                            </label>
                            <MultiStyleSelector
                              compact
                              disabled={isSaved}
                              ariaLabel={`第 ${idx + 1} 項風格`}
                              value={item.styles}
                              options={mergedOptions.style}
                              customOptions={customOptions.style}
                              onChange={(nextStyles) =>
                                updateCandidate(item.tempId, {
                                  styles: nextStyles,
                                })
                              }
                              onAddCustomOption={(val) =>
                                onAddCustomOption('style', val)
                              }
                            />
                          </div>
                        </div>
                      </div>

                      {item.showCropEditor && !isSaved && (
                        <VerticalCropEditor
                          originalSrc={imageDataUrl}
                          range={item.cropRange}
                          reason={item.cropReason}
                          disabled={isSaving}
                          onChange={(nextRange) => {
                            void updateCandidateCrop(
                              item.tempId,
                              nextRange,
                              '已手動調整上下裁切範圍（原圖另行保存）',
                              true
                            );
                          }}
                          onApplyAuto={() => {
                            const autoCrop = computeCategoryVerticalCrop({
                              category: item.category,
                              box2d: item.box2d,
                              imageWidth: imageDims?.width,
                              imageHeight: imageDims?.height,
                            });
                            void updateCandidateCrop(
                              item.tempId,
                              normalizeCropRange(autoCrop),
                              autoCrop.reason,
                              false
                            );
                          }}
                          onResetFull={() => {
                            void updateCandidateCrop(
                              item.tempId,
                              { top: 0, bottom: 1000 },
                              '已恢復完整原始照片（不做裁切）',
                              true
                            );
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Confirm Save Bar */}
              <div className="pt-3 border-t border-[#E7E2DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-xs text-[#6E675F]">
                  將為每件勾選物件建立獨立衣物編號，並完整保留原始上傳照片
                </span>
                <button
                  type="submit"
                  disabled={isSaving || unsavedSelectedCandidates.length === 0}
                  className="px-5 py-2.5 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isSaving
                    ? '加入衣櫃中...'
                    : `確認加入已勾選衣物（${unsavedSelectedCandidates.length} 件）`}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
