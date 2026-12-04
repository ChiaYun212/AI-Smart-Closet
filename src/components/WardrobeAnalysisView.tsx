import { useMemo, useRef, useState } from 'react';
import { AlertCircle, BarChart3, Loader2 } from 'lucide-react';
import {
  WardrobeAnalysisResponse,
  WardrobeItem,
} from '../types/wardrobe';
import { analyzeWardrobeApi } from '../utils/api';
import { computeWardrobeStats } from '../utils/wardrobeLogic';

interface WardrobeAnalysisViewProps {
  items: WardrobeItem[];
}

export function WardrobeAnalysisView({ items }: WardrobeAnalysisViewProps) {
  const stats = useMemo(() => computeWardrobeStats(items), [items]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<WardrobeAnalysisResponse | null>(null);
  const isAnalyzingRef = useRef(false);

  const handleRunAnalysis = async () => {
    if (isAnalyzingRef.current || isAnalyzing) return;
    isAnalyzingRef.current = true;
    setIsAnalyzing(true);
    setError(null);
    try {
      const response = await analyzeWardrobeApi();
      setAnalysis(response);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : '衣櫃分析生成失敗，請稍後重試'
      );
    } finally {
      isAnalyzingRef.current = false;
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E7E2DA]">
        <div>
          <p className="text-xs tracking-widest text-[#7A7269] mb-1">
            WARDROBE ANALYTICS · 衣櫃分析與購物建議
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#23201D]">
            衣物結構統計與採購補充診斷
          </h1>
          <p className="text-sm text-[#5C554E] mt-1">
            即時統計衣櫃各類別與顏色分佈，並以現有真實庫存為依據提出不重複購買的精準建議。
          </p>
        </div>

        <button
          type="button"
          disabled={isAnalyzing}
          onClick={handleRunAnalysis}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium text-[#FAF8F5] bg-[#23201D] hover:bg-[#3A3530] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>AI 診斷分析中...</span>
            </>
          ) : (
            <>
              <BarChart3 className="w-4 h-4" />
              <span>生成 AI 購物補充建議</span>
            </>
          )}
        </button>
      </div>

      {/* Category & Color Quantitative Grids */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category Breakdown */}
        <section className="lg:col-span-7 bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-6 space-y-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-[#23201D]">
              服飾類別數量分佈
            </h2>
            <span className="text-xs text-[#7A7269] tabular-nums">
              總計 {stats.totalCount} 件
            </span>
          </div>

          <div className="space-y-3.5">
            {Object.keys(stats.categoryCounts).map((category) => {
              const count = stats.categoryCounts[category] ?? 0;
              const pct =
                stats.totalCount > 0
                  ? Math.round((count / stats.totalCount) * 100)
                  : 0;
              return (
                <div key={category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#23201D]">
                      {category}
                    </span>
                    <span className="text-[#6E675F] tabular-nums">
                      {count} 件（{pct}%）
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#F3EFEA] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#23201D] rounded-full transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {stats.totalCount > 0 && (
            <div className="pt-4 border-t border-[#F0ECE5] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <span className="text-[#7A7269] block">
                  目前較多的類別
                </span>
                <span className="font-semibold text-[#23201D] text-sm">
                  {stats.mostPopulatedCategories
                    .map((c) => `${c.category}（${c.count} 件）`)
                    .join('、')}
                </span>
              </div>
              <div className="space-y-1">
                <span className="text-[#7A7269] block">
                  目前較少或尚缺類別
                </span>
                <span className="font-semibold text-[#23201D] text-sm">
                  {stats.leastPopulatedCategories
                    .map((c) => `${c.category}（${c.count} 件）`)
                    .join('、')}
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Color Breakdown */}
        <section className="lg:col-span-5 bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-6 space-y-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-[#23201D]">
              色彩分佈統計
            </h2>
            <span className="text-xs text-[#7A7269] tabular-nums">
              {stats.colorCounts.length} 種色系
            </span>
          </div>

          {stats.colorCounts.length === 0 ? (
            <p className="text-xs text-[#7A7269] py-8 text-center">
              尚無衣物顏色資料
            </p>
          ) : (
            <div className="divide-y divide-[#F0ECE5]">
              {stats.colorCounts.map((entry) => {
                const pct =
                  stats.totalCount > 0
                    ? Math.round((entry.count / stats.totalCount) * 100)
                    : 0;
                return (
                  <div
                    key={entry.color}
                    className="py-2.5 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-[#D5CEC4]"
                        style={{ backgroundColor: entry.hex }}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-[#23201D]">
                        {entry.color}
                      </span>
                    </div>
                    <span className="text-[#6E675F] tabular-nums">
                      {entry.count} 件 · {pct}%
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {isAnalyzing && (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-6 flex items-center gap-3.5 text-[#23201D]"
        >
          <Loader2 className="w-5 h-5 animate-spin shrink-0" />
          <div className="space-y-0.5">
            <p className="text-sm font-semibold">AI 正在診斷衣櫃結構……</p>
            <p className="text-xs text-[#6E675F]">
              正在盤點各類別單品與色彩分佈，為您整理優勢與務實採購補充建議。
            </p>
          </div>
        </div>
      )}

      {error && !isAnalyzing && (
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
            onClick={handleRunAnalysis}
            className="px-3 py-1.5 text-xs font-medium bg-[#FFFFFF] border border-[#E5B8B4] hover:bg-[#FAF1F0] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            重新嘗試
          </button>
        </div>
      )}

      {/* AI Grounded Analysis Results */}
      {analysis && !isAnalyzing && (
        <section className="bg-[#FFFFFF] border border-[#E7E2DA] rounded-xl p-6 space-y-6">
          <div className="space-y-2 pb-4 border-b border-[#F0ECE5]">
            <h2 className="text-lg font-semibold text-[#23201D]">
              AI 衣櫃診斷總評
            </h2>
            <p className="text-sm text-[#5C554E] leading-relaxed">
              {analysis.summary}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#23201D]">
                現有衣櫃優勢
              </h3>
              {analysis.strengths.length === 0 ? (
                <p className="text-xs text-[#7A7269]">尚無優勢項目</p>
              ) : (
                <ul className="space-y-2 text-xs sm:text-sm text-[#5C554E] list-disc pl-4">
                  {analysis.strengths.map((s, idx) => (
                    <li key={`${idx}-${s}`}>{s}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[#23201D]">
                實際觀察到的缺口
              </h3>
              {analysis.gaps.length === 0 ? (
                <p className="text-xs text-[#7A7269]">目前配置均衡</p>
              ) : (
                <ul className="space-y-2 text-xs sm:text-sm text-[#5C554E] list-disc pl-4">
                  {analysis.gaps.map((g, idx) => (
                    <li key={`${idx}-${g}`}>{g}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="space-y-4 pt-2 border-t border-[#F0ECE5]">
            <h3 className="text-sm font-semibold text-[#23201D]">
              務實購物補充建議
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {analysis.shoppingSuggestions.map((sug, idx) => (
                <div
                  key={`${sug.itemName}-${idx}`}
                  className="bg-[#FAF8F5] border border-[#E7E2DA] rounded-xl p-4 space-y-1.5"
                >
                  <div className="text-xs text-[#7A7269]">
                    {sug.category} · 建議色系：{sug.suggestedColor}
                  </div>
                  <h4 className="text-sm font-semibold text-[#23201D]">
                    {sug.itemName}
                  </h4>
                  <p className="text-xs text-[#5C554E] leading-relaxed">
                    {sug.reason}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
