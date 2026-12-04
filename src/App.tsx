import { useCallback, useEffect, useMemo, useState } from 'react';
import { AiRecognitionView } from './components/AiRecognitionView';
import { ColorMatchView } from './components/ColorMatchView';
import { DashboardView } from './components/DashboardView';
import { GarmentFormModal } from './components/GarmentFormModal';
import { AppPage, HeaderNav } from './components/HeaderNav';
import { OutfitRecommendationView } from './components/OutfitRecommendationView';
import { WardrobeAnalysisView } from './components/WardrobeAnalysisView';
import { WardrobeView } from './components/WardrobeView';
import {
  CustomFieldOptions,
  CustomizableFieldKey,
  DEFAULT_CUSTOM_FIELD_OPTIONS,
  GarmentCategory,
  GarmentDraftInput,
  WardrobeItem,
} from './types/wardrobe';
import {
  addCustomOptionApi,
  addWardrobeBatchApi,
  addWardrobeItemApi,
  deleteWardrobeItemApi,
  fetchCustomOptionsApi,
  fetchWardrobe,
  restoreStarterWardrobeApi,
  updateWardrobeItemApi,
} from './utils/api';
import { buildMergedFieldOptions } from './utils/wardrobeLogic';

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const [items, setItems] = useState<WardrobeItem[]>([]);
  const [customOptions, setCustomOptions] = useState<CustomFieldOptions>(
    DEFAULT_CUSTOM_FIELD_OPTIONS
  );
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Wardrobe category filter shared so Dashboard category click jumps directly to filtered Wardrobe
  const [wardrobeCategoryFilter, setWardrobeCategoryFilter] = useState<
    GarmentCategory | '全部'
  >('全部');

  // Add / Edit modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WardrobeItem | null>(null);

  const mergedOptions = useMemo(
    () => buildMergedFieldOptions(customOptions, items),
    [customOptions, items]
  );

  const loadItems = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [loadedItems, loadedOptions] = await Promise.all([
        fetchWardrobe(),
        fetchCustomOptionsApi().catch(() => DEFAULT_CUSTOM_FIELD_OPTIONS),
      ]);
      setItems(loadedItems);
      setCustomOptions(loadedOptions);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : '無法載入衣櫃資料，請稍後重試'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const refreshCustomOptions = useCallback(async () => {
    try {
      const latest = await fetchCustomOptionsApi();
      setCustomOptions(latest);
    } catch {
      // Keep current options on transient failure
    }
  }, []);

  const handleAddCustomOption = useCallback(
    async (field: CustomizableFieldKey, value: string) => {
      const updated = await addCustomOptionApi(field, value);
      setCustomOptions(updated);
    },
    []
  );

  const handleAddGarment = async (
    draft: GarmentDraftInput
  ): Promise<WardrobeItem> => {
    const created = await addWardrobeItemApi(draft);
    setItems((prev) => [created, ...prev]);
    await refreshCustomOptions();
    return created;
  };

  const handleAddGarmentsBatch = async (
    drafts: GarmentDraftInput[]
  ): Promise<WardrobeItem[]> => {
    const created = await addWardrobeBatchApi(drafts);
    setItems((prev) => [...created.slice().reverse(), ...prev]);
    await refreshCustomOptions();
    return created;
  };

  const handleModalSubmit = async (
    draft: GarmentDraftInput,
    existingId?: string
  ) => {
    if (existingId) {
      const updated = await updateWardrobeItemApi(existingId, draft);
      setItems((prev) =>
        prev.map((item) => (item.id === existingId ? updated : item))
      );
      await refreshCustomOptions();
    } else {
      await handleAddGarment(draft);
    }
  };

  const handleDeleteItem = async (id: string) => {
    await deleteWardrobeItemApi(id);
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleRestoreStarter = async () => {
    const restored = await restoreStarterWardrobeApi();
    setItems(restored);
    await refreshCustomOptions();
  };

  const handleOpenManualAdd = () => {
    setEditingItem(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: WardrobeItem) => {
    setEditingItem(item);
    setIsModalOpen(true);
  };

  const handleDashboardSelectCategory = (category: GarmentCategory) => {
    setWardrobeCategoryFilter(category);
    setActivePage('wardrobe');
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#23201D] flex flex-col">
      <HeaderNav
        activePage={activePage}
        onNavigate={setActivePage}
        onQuickAdd={handleOpenManualAdd}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-24 md:pb-14">
        {loadError && (
          <div className="mb-6 bg-[#FDF4F3] border border-[#E5B8B4] text-[#8E352E] rounded-xl p-4 flex items-center justify-between gap-4 text-sm">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={loadItems}
              className="px-3 py-1.5 text-xs font-medium bg-[#FFFFFF] border border-[#E5B8B4] rounded-lg cursor-pointer"
            >
              重新載入
            </button>
          </div>
        )}

        {activePage === 'dashboard' && (
          <DashboardView
            items={items}
            isLoading={isLoading}
            categories={mergedOptions.category}
            onNavigate={setActivePage}
            onSelectCategory={handleDashboardSelectCategory}
            onOpenManualAdd={handleOpenManualAdd}
            onEditItem={handleOpenEdit}
            onRestoreStarter={handleRestoreStarter}
          />
        )}

        {activePage === 'wardrobe' && (
          <WardrobeView
            items={items}
            isLoading={isLoading}
            categoryOptions={mergedOptions.category}
            styleOptions={mergedOptions.style}
            selectedCategory={wardrobeCategoryFilter}
            onCategoryChange={setWardrobeCategoryFilter}
            onOpenManualAdd={handleOpenManualAdd}
            onOpenAiRecognize={() => setActivePage('recognize')}
            onEditItem={handleOpenEdit}
            onDeleteItem={handleDeleteItem}
            onRestoreStarter={handleRestoreStarter}
          />
        )}

        {activePage === 'recognize' && (
          <AiRecognitionView
            mergedOptions={mergedOptions}
            customOptions={customOptions}
            onAddCustomOption={handleAddCustomOption}
            onAddGarment={handleAddGarment}
            onAddGarmentsBatch={handleAddGarmentsBatch}
            onGoToWardrobe={() => setActivePage('wardrobe')}
          />
        )}

        {activePage === 'outfits' && (
          <OutfitRecommendationView
            items={items}
            styleOptions={mergedOptions.style}
            customStyleOptions={customOptions.style}
            customColorOptions={customOptions.primaryColor}
            onAddCustomOption={handleAddCustomOption}
            onGoToRecognize={() => setActivePage('recognize')}
          />
        )}

        {activePage === 'colors' && <ColorMatchView items={items} />}

        {activePage === 'analysis' && <WardrobeAnalysisView items={items} />}
      </main>

      <footer className="hidden md:block border-t border-[#E7E2DA] bg-[#FAF8F5]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex items-center justify-between text-xs text-[#8B7E71]">
          <span>衣櫥手札 · 個人智慧服飾管理與 AI 造型助手</span>
          <span className="tabular-nums">共保存 {items.length} 件單品</span>
        </div>
      </footer>

      <GarmentFormModal
        isOpen={isModalOpen}
        editingItem={editingItem}
        mergedOptions={mergedOptions}
        customOptions={customOptions}
        onAddCustomOption={handleAddCustomOption}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleModalSubmit}
      />
    </div>
  );
}
