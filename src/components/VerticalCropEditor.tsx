import { useId } from 'react';
import { Crop, RotateCcw } from 'lucide-react';
import { VerticalCropRange } from '../types/wardrobe';
import { normalizeCropRange } from '../utils/wardrobeLogic';

interface VerticalCropEditorProps {
  originalSrc: string;
  range: VerticalCropRange;
  reason?: string;
  disabled?: boolean;
  onChange: (nextRange: VerticalCropRange) => void;
  onApplyAuto: () => void;
  onResetFull: () => void;
}

export function VerticalCropEditor({
  originalSrc,
  range,
  reason,
  disabled = false,
  onChange,
  onApplyAuto,
  onResetFull,
}: VerticalCropEditorProps) {
  const uid = useId();
  const topInputId = `${uid}-top`;
  const bottomInputId = `${uid}-bottom`;
  const leftInputId = `${uid}-left`;
  const rightInputId = `${uid}-right`;

  const topPct = Math.round(range.top / 10);
  const bottomPct = Math.round(range.bottom / 10);
  const leftPct = Math.round((range.left ?? 0) / 10);
  const rightPct = Math.round((range.right ?? 1000) / 10);
  const isUncropped =
    range.top <= 0 &&
    range.bottom >= 1000 &&
    (range.left ?? 0) <= 0 &&
    (range.right ?? 1000) >= 1000;

  const emitRange = (patch: Partial<VerticalCropRange>) => {
    onChange(
      normalizeCropRange({
        top: range.top,
        bottom: range.bottom,
        left: range.left ?? 0,
        right: range.right ?? 1000,
        ...patch,
      })
    );
  };

  const handleTopChange = (nextTopPct: number) => {
    const clampedTop = Math.max(0, Math.min(bottomPct - 10, nextTopPct));
    emitRange({ top: clampedTop * 10 });
  };

  const handleBottomChange = (nextBottomPct: number) => {
    const clampedBottom = Math.min(100, Math.max(topPct + 10, nextBottomPct));
    emitRange({ bottom: clampedBottom * 10 });
  };

  const handleLeftChange = (nextLeftPct: number) => {
    const clampedLeft = Math.max(0, Math.min(rightPct - 10, nextLeftPct));
    emitRange({ left: clampedLeft * 10 });
  };

  const handleRightChange = (nextRightPct: number) => {
    const clampedRight = Math.min(100, Math.max(leftPct + 10, nextRightPct));
    emitRange({ right: clampedRight * 10 });
  };

  return (
    <div className="bg-[#FAF8F5] border border-[#E7E2DA] rounded-xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-[#23201D] flex items-center gap-1.5">
            <Crop className="w-3.5 h-3.5" />
            <span>手動調整裁切範圍</span>
          </p>
          {reason && <p className="text-[11px] text-[#6E675F]">{reason}</p>}
        </div>
        <span className="text-[11px] font-mono text-[#5C554E] tabular-nums">
          垂直 {topPct}%–{bottomPct}%
          {(leftPct > 0 || rightPct < 100) && ` · 水平 ${leftPct}%–${rightPct}%`}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
        {/* Visual Preview Overlay on Original Photo */}
        <div className="sm:col-span-5 flex justify-center">
          <div className="relative w-36 rounded-lg overflow-hidden border border-[#DFD8CE] bg-[#F3EFEA]">
            <img
              src={originalSrc}
              alt="原始照片裁切範圍預覽"
              referrerPolicy="no-referrer"
              className="w-full h-auto block select-none"
            />
            {range.top > 0 && (
              <div
                aria-hidden="true"
                style={{ height: `${range.top / 10}%` }}
                className="absolute inset-x-0 top-0 bg-[#23201D]/60 pointer-events-none"
              />
            )}
            {range.bottom < 1000 && (
              <div
                aria-hidden="true"
                style={{ height: `${(1000 - range.bottom) / 10}%` }}
                className="absolute inset-x-0 bottom-0 bg-[#23201D]/60 pointer-events-none"
              />
            )}
            {leftPct > 0 && (
              <div
                aria-hidden="true"
                style={{
                  top: `${topPct}%`,
                  height: `${Math.max(0, bottomPct - topPct)}%`,
                  width: `${leftPct}%`,
                }}
                className="absolute left-0 bg-[#23201D]/60 pointer-events-none"
              />
            )}
            {rightPct < 100 && (
              <div
                aria-hidden="true"
                style={{
                  top: `${topPct}%`,
                  height: `${Math.max(0, bottomPct - topPct)}%`,
                  width: `${100 - rightPct}%`,
                }}
                className="absolute right-0 bg-[#23201D]/60 pointer-events-none"
              />
            )}
            <div
              aria-hidden="true"
              style={{
                top: `${topPct}%`,
                left: `${leftPct}%`,
                width: `${Math.max(10, rightPct - leftPct)}%`,
                height: `${Math.max(10, bottomPct - topPct)}%`,
              }}
              className="absolute border-2 border-[#FAF8F5] pointer-events-none box-border"
            />
          </div>
        </div>

        {/* 4-Edge Boundary Sliders + Quick Reset */}
        <div className="sm:col-span-7 space-y-2.5">
          <div>
            <div className="flex items-center justify-between text-[11px] text-[#5C554E] mb-0.5">
              <label htmlFor={topInputId}>上邊界裁切位置</label>
              <span className="font-mono tabular-nums">{topPct}%</span>
            </div>
            <input
              id={topInputId}
              type="range"
              min={0}
              max={90}
              step={1}
              disabled={disabled}
              value={topPct}
              onChange={(e) => handleTopChange(Number(e.target.value))}
              className="w-full accent-[#23201D] cursor-pointer disabled:opacity-50"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] text-[#5C554E] mb-0.5">
              <label htmlFor={bottomInputId}>下邊界裁切位置</label>
              <span className="font-mono tabular-nums">{bottomPct}%</span>
            </div>
            <input
              id={bottomInputId}
              type="range"
              min={10}
              max={100}
              step={1}
              disabled={disabled}
              value={bottomPct}
              onChange={(e) => handleBottomChange(Number(e.target.value))}
              className="w-full accent-[#23201D] cursor-pointer disabled:opacity-50"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between text-[11px] text-[#5C554E] mb-0.5">
                <label htmlFor={leftInputId}>左邊界</label>
                <span className="font-mono tabular-nums">{leftPct}%</span>
              </div>
              <input
                id={leftInputId}
                type="range"
                min={0}
                max={90}
                step={1}
                disabled={disabled}
                value={leftPct}
                onChange={(e) => handleLeftChange(Number(e.target.value))}
                className="w-full accent-[#23201D] cursor-pointer disabled:opacity-50"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] text-[#5C554E] mb-0.5">
                <label htmlFor={rightInputId}>右邊界</label>
                <span className="font-mono tabular-nums">{rightPct}%</span>
              </div>
              <input
                id={rightInputId}
                type="range"
                min={10}
                max={100}
                step={1}
                disabled={disabled}
                value={rightPct}
                onChange={(e) => handleRightChange(Number(e.target.value))}
                className="w-full accent-[#23201D] cursor-pointer disabled:opacity-50"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={disabled}
              onClick={onApplyAuto}
              className="px-3 py-1.5 text-[11px] font-medium text-[#23201D] bg-[#FFFFFF] hover:bg-[#F3EFEA] border border-[#DFD8CE] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              套用類別自動裁切
            </button>
            <button
              type="button"
              disabled={disabled || isUncropped}
              onClick={onResetFull}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-medium text-[#5C554E] hover:text-[#23201D] bg-[#F3EFEA] hover:bg-[#E7E0D6] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3 h-3" />
              <span>保留完整原圖</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
