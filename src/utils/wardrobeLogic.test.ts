import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessWardrobeForRequest,
  buildMergedFieldOptions,
  buildOwnedColorSwatches,
  colorMatchesPreference,
  colorMatchesPreferences,
  computeBoxIoU,
  computeCategoryVerticalCrop,
  computePixelCropRect,
  computeWardrobeStats,
  deduplicateDetectedObjects,
  filterWardrobeItems,
  generateUniqueGarmentId,
  getColorHex,
  getItemStyles,
  getOriginalDisplayImageUrl,
  hasMinimumOutfitPieces,
  isCompleteOutfitPieces,
  mergeSelectableOptions,
  normalizeBoundingBox,
  normalizeCropRange,
  normalizePreferenceList,
  normalizeStyleList,
  sanitizeColorCombinations,
  sanitizeRecommendedOutfits,
  selectOnlyCandidateInList,
  validateGarmentInput,
  validateMultiSelectedCandidates,
} from './wardrobeLogic';
import {
  DetectedGarmentCandidate,
  WardrobeItem,
} from '../types/wardrobe';

const SAMPLE_ITEMS: WardrobeItem[] = [
  {
    id: 'WRD-1001',
    name: '寬鬆亞麻短袖襯衫',
    category: '上衣',
    primaryColor: '米白色',
    garmentType: '亞麻襯衫',
    styles: ['韓系', '休閒'],
    season: '春夏',
    imageUrl: '/src/assets/images/top1.jpg',
    createdAt: '2026-11-10T10:00:00.000Z',
    updatedAt: '2026-11-10T10:00:00.000Z',
  },
  {
    id: 'WRD-1002',
    name: '雙摺寬版西裝長褲',
    category: '褲子',
    primaryColor: '奶油杏',
    garmentType: '寬版西裝褲',
    styles: ['簡約', '韓系'],
    season: '四季',
    imageUrl: '/src/assets/images/bottom1.jpg',
    createdAt: '2026-11-12T10:00:00.000Z',
    updatedAt: '2026-11-12T10:00:00.000Z',
  },
  {
    id: 'WRD-1003',
    name: '喀什米爾圓領針織衫',
    category: '上衣',
    primaryColor: '深灰色',
    garmentType: '針織上衣',
    styles: ['簡約'],
    season: '秋冬',
    imageUrl: '/src/assets/images/top2.jpg',
    createdAt: '2026-11-14T10:00:00.000Z',
    updatedAt: '2026-11-14T10:00:00.000Z',
  },
];

test('computeWardrobeStats computes accurate totals, category counts, and recent ordering', () => {
  const stats = computeWardrobeStats(SAMPLE_ITEMS);
  assert.equal(stats.totalCount, 3);
  assert.equal(stats.categoryCounts['上衣'], 2);
  assert.equal(stats.categoryCounts['褲子'], 1);
  assert.equal(stats.categoryCounts['裙子'], 0);
  assert.equal(stats.mostPopulatedCategories[0].category, '上衣');
  assert.equal(stats.recentItems[0].id, 'WRD-1003');
  assert.equal(stats.recentItems[2].id, 'WRD-1001');
});

test('filterWardrobeItems filters by search query, category, color, and style', () => {
  assert.equal(filterWardrobeItems(SAMPLE_ITEMS, { category: '上衣' }).length, 2);
  assert.equal(filterWardrobeItems(SAMPLE_ITEMS, { color: '奶油杏' }).length, 1);
  assert.equal(filterWardrobeItems(SAMPLE_ITEMS, { style: '簡約' }).length, 2);
  assert.equal(filterWardrobeItems(SAMPLE_ITEMS, { search: '亞麻' }).length, 1);
  assert.equal(filterWardrobeItems(SAMPLE_ITEMS, { search: 'WRD-1002' }).length, 1);
  assert.equal(
    filterWardrobeItems(SAMPLE_ITEMS, { category: '上衣', search: '不存在' }).length,
    0
  );
});

test('generateUniqueGarmentId generates collision-free sequential WRD IDs', () => {
  assert.equal(generateUniqueGarmentId([]), 'WRD-1001');
  assert.equal(generateUniqueGarmentId(['WRD-1001', 'WRD-1003']), 'WRD-1004');
});

test('validateGarmentInput rejects missing required fields with Traditional Chinese messages', () => {
  const errors = validateGarmentInput({ name: '', category: '上衣' });
  assert.ok(errors.includes('請輸入衣物名稱'));
  assert.ok(errors.includes('請選擇或輸入主要顏色'));
  assert.ok(errors.includes('請至少選擇一種服飾風格'));
  assert.ok(errors.includes('請上傳服飾照片'));
  assert.equal(
    validateGarmentInput({
      name: '亞麻襯衫',
      category: '上衣',
      primaryColor: '米白色',
      garmentType: '襯衫',
      styles: ['簡約', '休閒', '韓系'],
      season: '春夏',
      imageUrl: '/uploads/test.jpg',
    }).length,
    0
  );
});

test('hasMinimumOutfitPieces honestly detects missing tops or bottoms', () => {
  assert.equal(hasMinimumOutfitPieces(SAMPLE_ITEMS).sufficient, true);
  assert.equal(hasMinimumOutfitPieces([SAMPLE_ITEMS[0]]).sufficient, false);
  assert.match(hasMinimumOutfitPieces([SAMPLE_ITEMS[0]]).missingSummary, /下身/);
});

test('sanitizeRecommendedOutfits strips hallucinated IDs and empty outfits', () => {
  const cleaned = sanitizeRecommendedOutfits(
    [
      {
        title: '韓系日常',
        itemIds: ['WRD-1001', 'WRD-9999', 'WRD-1002'],
        reason: '色系協調',
        stylingTip: '紮入褲腰',
      },
      {
        title: '無效穿搭',
        itemIds: ['WRD-8888'],
        reason: '無效',
        stylingTip: '無',
      },
    ],
    SAMPLE_ITEMS
  );
  assert.equal(cleaned.length, 1);
  assert.deepEqual(cleaned[0].itemIds, ['WRD-1001', 'WRD-1002']);

  const cleanedColors = sanitizeColorCombinations(
    [{ itemIds: ['WRD-1001', 'WRD-9999'] }],
    SAMPLE_ITEMS
  );
  assert.deepEqual(cleanedColors[0].itemIds, ['WRD-1001']);
});

test('normalizeBoundingBox and computePixelCropRect accurately map distinct boxes without collision', () => {
  assert.equal(normalizeBoundingBox([0, 0, 5, 5]), null);
  const topLeftBox = normalizeBoundingBox([50, 100, 480, 460]);
  const bottomRightBox = normalizeBoundingBox([600, 550, 920, 900]);
  assert.deepEqual(topLeftBox, [50, 100, 480, 460]);
  assert.deepEqual(bottomRightBox, [600, 550, 920, 900]);

  const rect1 = computePixelCropRect(topLeftBox!, 1000, 800, 0.04);
  const rect2 = computePixelCropRect(bottomRightBox!, 1000, 800, 0.04);
  assert.ok(rect1.sx < rect2.sx);
  assert.ok(rect1.sy < rect2.sy);
  assert.equal(computeBoxIoU(topLeftBox!, bottomRightBox!), 0);
});

test('deduplicateDetectedObjects drops whole-outfit catch-all boxes and high-overlap duplicates', () => {
  const candidates: DetectedGarmentCandidate[] = [
    {
      tempId: '1',
      name: '整套韓系穿搭組合',
      category: '上衣',
      categoryUncertain: false,
      primaryColor: '米白色',
      garmentType: '套裝',
      styles: ['韓系'],
      season: '四季',
      description: '整套',
      positionLabel: '整張圖片',
      box2d: [10, 10, 990, 990],
    },
    {
      tempId: '2',
      name: '米白亞麻襯衫',
      category: '上衣',
      categoryUncertain: false,
      primaryColor: '米白色',
      garmentType: '襯衫',
      styles: ['韓系', '簡約'],
      season: '春夏',
      description: '上衣',
      positionLabel: '左上方',
      box2d: [50, 100, 450, 450],
    },
    {
      tempId: '3',
      name: '米白長袖襯衫',
      category: '上衣',
      categoryUncertain: false,
      primaryColor: '米白色',
      garmentType: '襯衫',
      styles: ['韓系'],
      season: '春夏',
      description: '重複偵測',
      positionLabel: '左上方',
      box2d: [55, 105, 445, 448],
    },
    {
      tempId: '4',
      name: '駝色西裝長褲',
      category: '褲子',
      categoryUncertain: false,
      primaryColor: '奶油杏',
      garmentType: '西裝長褲',
      styles: ['韓系'],
      season: '四季',
      description: '下身',
      positionLabel: '左下方',
      box2d: [500, 100, 920, 480],
    },
  ];

  const deduped = deduplicateDetectedObjects(candidates);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].tempId, 'OBJ-1');
  assert.equal(deduped[0].name, '米白亞麻襯衫');
  assert.equal(deduped[1].tempId, 'OBJ-2');
  assert.equal(deduped[1].name, '駝色西裝長褲');
});

test('deduplicateDetectedObjects preserves full-body cropped vest + flare pants + shoes and single-item full frame', () => {
  const fullBodyOutfit: DetectedGarmentCandidate[] = [
    {
      tempId: '1',
      name: '紫灰色短版背心',
      category: '上衣',
      categoryUncertain: false,
      primaryColor: '深灰色',
      garmentType: '短版背心',
      styles: ['韓系', 'Y2K'],
      season: '春夏',
      description: '貼身羅紋短版背心',
      positionLabel: '上半身中央',
      box2d: [180, 380, 410, 620],
    },
    {
      tempId: '2',
      name: '黑色高腰喇叭褲',
      category: '褲子',
      categoryUncertain: false,
      primaryColor: '黑色',
      garmentType: '喇叭褲',
      styles: ['韓系', '復古'],
      season: '四季',
      description: '高腰修身微喇長褲',
      positionLabel: '下半身',
      box2d: [400, 350, 880, 650],
    },
    {
      tempId: '3',
      name: '黑色尖頭鞋',
      category: '鞋子',
      categoryUncertain: false,
      primaryColor: '黑色',
      garmentType: '尖頭鞋',
      styles: ['韓系', '正式'],
      season: '四季',
      description: '簡約低跟黑鞋',
      positionLabel: '畫面底部足部',
      box2d: [860, 370, 960, 630],
    },
  ];

  const keptFullBody = deduplicateDetectedObjects(fullBodyOutfit);
  assert.equal(keptFullBody.length, 3);
  assert.deepEqual(
    keptFullBody.map((i) => i.category),
    ['上衣', '褲子', '鞋子']
  );

  // Single garment filling >85% of frame is NOT dropped when candidates.length === 1
  const singleLargeItem = deduplicateDetectedObjects([
    {
      ...fullBodyOutfit[0],
      box2d: [30, 40, 970, 960],
    },
  ]);
  assert.equal(singleLargeItem.length, 1);
});

test('selectOnlyCandidateInList selects only the target unsaved item while keeping saved items untouched', () => {
  const list = [
    { tempId: 'OBJ-1', selected: true, savedGarmentId: null },
    { tempId: 'OBJ-2', selected: true, savedGarmentId: null },
    { tempId: 'OBJ-3', selected: false, savedGarmentId: 'WRD-1010' },
  ];
  const next = selectOnlyCandidateInList(list, 'OBJ-2');
  assert.equal(next[0].selected, false);
  assert.equal(next[1].selected, true);
  assert.equal(next[2].selected, false);
  assert.equal(next[2].savedGarmentId, 'WRD-1010');
});

test('validateMultiSelectedCandidates blocks empty selection and unconfirmed 待確認 categories', () => {
  const emptyErr = validateMultiSelectedCandidates([
    {
      selected: false,
      name: '米白襯衫',
      category: '上衣',
      primaryColor: '米白色',
      garmentType: '襯衫',
      styles: ['韓系'],
      imageUrl: 'data:image/jpeg;base64,abc',
    },
  ]);
  assert.deepEqual(emptyErr, ['請至少勾選一件要加入衣櫃的單品']);

  const uncertainErr = validateMultiSelectedCandidates([
    {
      selected: true,
      name: '未知單品',
      category: '待確認',
      primaryColor: '黑色',
      garmentType: '配件',
      styles: ['簡約'],
      imageUrl: 'data:image/jpeg;base64,abc',
    },
  ]);
  assert.ok(uncertainErr.some((e) => e.includes('待確認')));
});

test('mergeSelectableOptions and buildMergedFieldOptions preserve defaults and append unique custom values', () => {
  const merged = mergeSelectableOptions(
    ['韓系', '簡約'],
    ['日系', '韓系', '待確認', '  '],
    ['Clean Fit', '日系']
  );
  assert.deepEqual(merged, ['韓系', '簡約', '日系', 'Clean Fit']);

  const allMerged = buildMergedFieldOptions(
    {
      category: ['針織細分類'],
      style: ['日系'],
      primaryColor: ['灰紫色'],
      season: ['梅雨季'],
      garmentType: ['短版針織開襟衫'],
    },
    [
      ...SAMPLE_ITEMS,
      {
        id: 'WRD-1004',
        name: '灰紫短版開襟衫',
        category: '針織細分類',
        primaryColor: '灰紫色',
        garmentType: '短版針織開襟衫',
        styles: ['日系', '簡約', '休閒', '復古'],
        season: '春季',
        imageUrl: '/uploads/cardigan.jpg',
        createdAt: '2026-11-16T10:00:00.000Z',
        updatedAt: '2026-11-16T10:00:00.000Z',
      },
    ]
  );

  assert.ok(allMerged.style.includes('日系'));
  assert.ok(allMerged.style.includes('韓系'));
  assert.ok(allMerged.primaryColor.includes('灰紫色'));
  assert.ok(allMerged.category.includes('針織細分類'));
  assert.ok(allMerged.category.includes('上衣'));
  assert.ok(allMerged.season.includes('梅雨季'));
  assert.ok(allMerged.garmentType.includes('短版針織開襟衫'));
});

test('custom options and multi-select styles integrate with legacy migration, stats, and search/filtering', () => {
  assert.equal(getColorHex('灰紫色'), '#8E8296');
  assert.equal(getColorHex('奶茶色'), '#CBB299');

  // Legacy single style migration check
  assert.deepEqual(normalizeStyleList(undefined, '韓系'), ['韓系']);
  assert.deepEqual(
    getItemStyles({ styles: undefined as unknown as string[], style: '溫柔' }),
    ['溫柔']
  );
  assert.deepEqual(
    normalizeStyleList(['簡約', '休閒', '韓系', '簡約']),
    ['簡約', '休閒', '韓系']
  );

  assert.equal(
    validateGarmentInput({
      name: '日系格紋百褶裙',
      category: '百褶裙細分類',
      primaryColor: '灰紫色',
      garmentType: '喇叭褲',
      styles: ['日系', '簡約', '休閒', '復古'],
      season: '春季',
      imageUrl: '/uploads/custom.jpg',
    }).length,
    0
  );

  const customItem: WardrobeItem = {
    id: 'WRD-1009',
    name: '日系灰紫短版罩衫',
    category: '針織細分類',
    primaryColor: '灰紫色',
    garmentType: '短版開襟衫',
    styles: ['日系', '簡約', '休閒', '韓系'],
    season: '春季',
    imageUrl: '/uploads/custom.jpg',
    createdAt: '2026-11-18T10:00:00.000Z',
    updatedAt: '2026-11-18T10:00:00.000Z',
  };
  const legacySingleItem = {
    id: 'WRD-1010',
    name: '舊版單一風格洋裝',
    category: '洋裝',
    primaryColor: '黑色',
    garmentType: '連身洋裝',
    style: '正式',
    season: '四季',
    imageUrl: '/uploads/legacy.jpg',
    createdAt: '2026-11-19T10:00:00.000Z',
    updatedAt: '2026-11-19T10:00:00.000Z',
  } as unknown as WardrobeItem;

  const combined = [...SAMPLE_ITEMS, customItem, legacySingleItem];
  const stats = computeWardrobeStats(combined);
  assert.equal(stats.totalCount, 5);
  assert.equal(stats.categoryCounts['針織細分類'], 1);

  assert.equal(filterWardrobeItems(combined, { style: '日系' }).length, 1);
  assert.equal(filterWardrobeItems(combined, { style: '休閒' }).length, 2);
  assert.equal(filterWardrobeItems(combined, { style: '正式' }).length, 1);
  assert.equal(filterWardrobeItems(combined, { color: '灰紫色' }).length, 1);
  assert.equal(filterWardrobeItems(combined, { search: '春季' }).length, 1);
});

test('colorMatchesPreference handles broad color families and exact shades', () => {
  assert.equal(colorMatchesPreference('牛仔藍', '藍色系'), true);
  assert.equal(colorMatchesPreference('海軍藍', '藍色系'), true);
  assert.equal(colorMatchesPreference('霧霾藍', '藍色'), true);
  assert.equal(colorMatchesPreference('米白色', '藍色系'), false);
  assert.equal(colorMatchesPreference('奶油杏', '大地色系'), true);
  assert.equal(colorMatchesPreference('駝棕色', '大地色'), true);
  assert.equal(colorMatchesPreference('黑色', ''), true);
});

test('assessWardrobeForRequest honestly flags missing street style vs stocked street/Japanese+blue items', () => {
  const starterLikeWardrobe: WardrobeItem[] = [
    ...SAMPLE_ITEMS,
    {
      id: 'WRD-1004',
      name: '光澤緞面 A 字中長裙',
      category: '裙子',
      primaryColor: '米白色',
      garmentType: 'A 字中長裙',
      styles: ['溫柔'],
      season: '春夏',
      imageUrl: '/src/assets/images/skirt.jpg',
      createdAt: '2026-11-15T10:00:00.000Z',
      updatedAt: '2026-11-15T10:00:00.000Z',
    },
    {
      id: 'WRD-1006',
      name: '極簡小牛皮便士樂福鞋',
      category: '鞋子',
      primaryColor: '黑色',
      garmentType: '樂福鞋',
      styles: ['簡約'],
      season: '四季',
      imageUrl: '/src/assets/images/shoes.jpg',
      createdAt: '2026-11-16T10:00:00.000Z',
      updatedAt: '2026-11-16T10:00:00.000Z',
    },
  ];

  // Starter wardrobe lacks streetwear completely
  const noStreet = assessWardrobeForRequest(starterLikeWardrobe, {
    style: '街頭',
  });
  assert.equal(noStreet.hasStyleSupport, false);
  assert.equal(noStreet.matchingStyleItemIds.length, 0);

  // Add streetwear + Japanese blue items
  const enriched: WardrobeItem[] = [
    ...starterLikeWardrobe,
    {
      id: 'WRD-2001',
      name: '重磅水洗落肩 Oversized 印花帽T',
      category: '上衣',
      primaryColor: '深灰色',
      garmentType: '連帽衛衣',
      fit: '寬鬆',
      styles: ['街頭', '休閒'],
      season: '秋冬',
      imageUrl: '/uploads/hoodie.jpg',
      createdAt: '2026-11-18T10:00:00.000Z',
      updatedAt: '2026-11-18T10:00:00.000Z',
    },
    {
      id: 'WRD-2002',
      name: '多口袋日系工裝寬褲',
      category: '褲子',
      primaryColor: '牛仔藍',
      garmentType: '工裝寬褲',
      fit: '寬鬆',
      styles: ['日系', '街頭'],
      season: '四季',
      imageUrl: '/uploads/cargo.jpg',
      createdAt: '2026-11-18T10:00:00.000Z',
      updatedAt: '2026-11-18T10:00:00.000Z',
    },
  ];

  const withStreet = assessWardrobeForRequest(enriched, { style: '街頭' });
  assert.equal(withStreet.hasStyleSupport, true);
  assert.deepEqual(withStreet.exactStyleItemIds, ['WRD-2001', 'WRD-2002']);

  const jpBlue = assessWardrobeForRequest(enriched, {
    style: '日系',
    preferredColor: '藍色系',
  });
  assert.equal(jpBlue.hasStyleSupport, true);
  assert.equal(jpBlue.hasColorSupport, true);
  assert.ok(jpBlue.matchingColorItemIds.includes('WRD-2002'));
});

test('sanitizeRecommendedOutfits preserves structured fields and allows 1-piece dress looks', () => {
  const withDress: WardrobeItem[] = [
    ...SAMPLE_ITEMS,
    {
      id: 'WRD-1011',
      name: '日系亞麻連身洋裝',
      category: '洋裝',
      primaryColor: '米白色',
      garmentType: '連身洋裝',
      styles: ['日系', '簡約'],
      season: '春夏',
      imageUrl: '/uploads/dress.jpg',
      createdAt: '2026-11-19T10:00:00.000Z',
      updatedAt: '2026-11-19T10:00:00.000Z',
    },
  ];
  const cleaned = sanitizeRecommendedOutfits(
    [
      {
        title: '輕鬆亞麻洋裝日常',
        itemIds: ['WRD-1011'],
        styleJudgment: '簡約日系',
        reason: '單件連身洋裝剪裁寬鬆透氣',
        conditionMatch: '符合輕鬆散步需求',
        mixMatchNote: '',
        stylingTip: '搭配編織包或平底鞋即可出門',
        isAlternative: false,
      },
      {
        title: '無效單件上衣',
        itemIds: ['WRD-1001'],
        reason: '只有上衣缺少下身',
        stylingTip: '無',
      },
    ],
    withDress
  );
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].styleJudgment, '簡約日系');
  assert.equal(cleaned[0].conditionMatch, '符合輕鬆散步需求');
  assert.equal(cleaned[0].isAlternative, false);
});

test('isCompleteOutfitPieces rejects incomplete top+shoes without bottom while allowing dresses and custom categories', () => {
  const shoesItem: WardrobeItem = {
    id: 'WRD-1020',
    name: '黑色樂福鞋',
    category: '鞋子',
    primaryColor: '黑色',
    garmentType: '樂福鞋',
    styles: ['簡約'],
    season: '四季',
    imageUrl: '/uploads/shoes.jpg',
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
  };
  const dressItem: WardrobeItem = {
    id: 'WRD-1021',
    name: '亞麻連身洋裝',
    category: '洋裝',
    primaryColor: '米白色',
    garmentType: '連身洋裝',
    styles: ['韓系'],
    season: '春夏',
    imageUrl: '/uploads/dress.jpg',
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
  };

  assert.equal(isCompleteOutfitPieces([SAMPLE_ITEMS[0], shoesItem]), false);
  assert.equal(isCompleteOutfitPieces([SAMPLE_ITEMS[0], SAMPLE_ITEMS[1]]), true);
  assert.equal(isCompleteOutfitPieces([dressItem]), true);
  assert.equal(isCompleteOutfitPieces([dressItem, shoesItem]), true);

  // Non-string values in validateGarmentInput should return validation messages, not throw
  const badTypes = validateGarmentInput({
    name: 123 as unknown as string,
    category: null as unknown as string,
    primaryColor: {} as unknown as string,
    garmentType: [] as unknown as string,
    styles: ['韓系'],
    imageUrl: 456 as unknown as string,
  });
  assert.equal(badTypes.length, 5);
});

test('getOriginalDisplayImageUrl prefers originalImageUrl when present and falls back to imageUrl', () => {
  assert.equal(
    getOriginalDisplayImageUrl({
      imageUrl: '/uploads/WRD-1007-cropped.jpg',
      originalImageUrl: '/uploads/WRD-1007-orig.jpg',
    }),
    '/uploads/WRD-1007-orig.jpg'
  );
  assert.equal(
    getOriginalDisplayImageUrl({
      imageUrl: '/uploads/WRD-1008.jpg',
      originalImageUrl: '   ',
    }),
    '/uploads/WRD-1008.jpg'
  );
  assert.equal(
    getOriginalDisplayImageUrl({
      imageUrl: '/src/assets/images/top1.jpg',
    }),
    '/src/assets/images/top1.jpg'
  );
});

test('computeCategoryVerticalCrop keeps waist-down half-body for pants, focuses closely on shoes+ankles, and avoids wrong crops when uncertain', () => {
  // With AI box2d on full-body outfit photo: pants [322, 344, 880, 645]
  const pantsWithBox = computeCategoryVerticalCrop({
    category: '褲子',
    box2d: [322, 344, 880, 645],
    imageWidth: 611,
    imageHeight: 900,
  });
  assert.equal(pantsWithBox.applied, true);
  assert.equal(pantsWithBox.top, 297);
  assert.equal(pantsWithBox.bottom, 1000); // Keeps full bottom including legs, feet & shoes
  assert.equal(pantsWithBox.left, undefined);

  // Top keeps shoulders-to-waist area
  const topWithBox = computeCategoryVerticalCrop({
    category: '上衣',
    box2d: [80, 344, 322, 642],
    imageWidth: 611,
    imageHeight: 900,
  });
  assert.equal(topWithBox.applied, true);
  assert.ok(topWithBox.top <= 40);
  assert.ok(topWithBox.bottom >= 370 && topWithBox.bottom <= 420);

  // Skirt keeps full skirt and legs down to bottom
  const skirtWithBox = computeCategoryVerticalCrop({
    category: '裙子',
    box2d: [340, 340, 720, 660],
    imageWidth: 611,
    imageHeight: 900,
  });
  assert.equal(skirtWithBox.applied, true);
  assert.equal(skirtWithBox.top, 315);
  assert.equal(skirtWithBox.bottom, 1000);

  // Shoes in full-body photo: focuses closely on shoes + ankles (removes upper body, waist, and most of legs)
  const shoesWithBox = computeCategoryVerticalCrop({
    category: '鞋子',
    box2d: [890, 390, 995, 760],
    imageWidth: 611,
    imageHeight: 900,
  });
  assert.equal(shoesWithBox.applied, true);
  assert.ok(shoesWithBox.top >= 780 && shoesWithBox.top <= 830);
  assert.equal(shoesWithBox.bottom, 1000);
  assert.ok((shoesWithBox.left ?? 0) >= 200 && (shoesWithBox.right ?? 1000) <= 950);

  // Close-up product photo of shoes preserves full original photo
  const closeupShoes = computeCategoryVerticalCrop({
    category: '鞋子',
    box2d: [220, 150, 810, 860],
    imageWidth: 1200,
    imageHeight: 896,
  });
  assert.equal(closeupShoes.applied, false);
  assert.equal(closeupShoes.top, 0);
  assert.equal(closeupShoes.bottom, 1000);

  // Bag with clear box2d in full-body photo focuses around bag; without box2d keeps full original
  const bagWithBox = computeCategoryVerticalCrop({
    category: '包包',
    box2d: [420, 200, 680, 440],
    imageWidth: 611,
    imageHeight: 900,
  });
  assert.equal(bagWithBox.applied, true);
  assert.ok(bagWithBox.top >= 300 && bagWithBox.bottom <= 800);

  const manualBag = computeCategoryVerticalCrop({
    category: '包包',
    imageWidth: 611,
    imageHeight: 900,
  });
  assert.equal(manualBag.applied, false);

  // Manual upload on vertical portrait photo (no box2d)
  const manualPortraitPants = computeCategoryVerticalCrop({
    category: '褲子',
    imageWidth: 611,
    imageHeight: 900,
  });
  assert.equal(manualPortraitPants.applied, true);
  assert.equal(manualPortraitPants.top, 300);
  assert.equal(manualPortraitPants.bottom, 1000);

  const manualPortraitShoes = computeCategoryVerticalCrop({
    category: '鞋子',
    imageWidth: 611,
    imageHeight: 900,
  });
  assert.equal(manualPortraitShoes.applied, true);
  assert.equal(manualPortraitShoes.top, 800);
  assert.equal(manualPortraitShoes.bottom, 1000);

  // Non-portrait landscape flatlay without box2d cannot infer upper-body crop -> keeps original
  const landscapeUnknown = computeCategoryVerticalCrop({
    category: '褲子',
    imageWidth: 1200,
    imageHeight: 896,
  });
  assert.equal(landscapeUnknown.applied, false);
  assert.equal(landscapeUnknown.top, 0);
  assert.equal(landscapeUnknown.bottom, 1000);

  // Small jewelry / accessories keep original photo even with box2d
  const accessoryCrop = computeCategoryVerticalCrop({
    category: '配件',
    box2d: [78, 424, 114, 576],
    imageWidth: 611,
    imageHeight: 900,
  });
  assert.equal(accessoryCrop.applied, false);
  assert.equal(accessoryCrop.top, 0);
  assert.equal(accessoryCrop.bottom, 1000);

  // normalizeCropRange clamps bounds & enforces at least 10% span, preserving horizontal bounds only when narrower than 0..1000
  assert.deepEqual(normalizeCropRange({ top: 950, bottom: 960 }), {
    top: 900,
    bottom: 1000,
  });
  assert.deepEqual(
    normalizeCropRange({ top: 800, bottom: 1000, left: 250, right: 880 }),
    { top: 800, bottom: 1000, left: 250, right: 880 }
  );
  assert.deepEqual(
    normalizeCropRange({ top: 300, bottom: 1000, left: 0, right: 1000 }),
    { top: 300, bottom: 1000 }
  );
});

test('buildOwnedColorSwatches dynamically builds swatches strictly from actual wardrobe items without zero-count defaults', () => {
  // Empty wardrobe yields zero swatches (never pre-populates COLOR_SWATCHES with 0 counts)
  assert.deepEqual(buildOwnedColorSwatches([]), []);

  const initial = buildOwnedColorSwatches(SAMPLE_ITEMS);
  assert.deepEqual(
    initial.map((s) => [s.name, s.count]),
    [
      ['奶油杏', 1],
      ['深灰色', 1],
      ['米白色', 1],
    ]
  );
  assert.equal(
    initial.some((s) => s.count === 0),
    false
  );

  // Adding a custom color creates its swatch immediately
  const withCustomColor: WardrobeItem[] = [
    ...SAMPLE_ITEMS,
    {
      ...SAMPLE_ITEMS[0],
      id: 'WRD-9001',
      primaryColor: '灰紫色',
    },
  ];
  const afterAdd = buildOwnedColorSwatches(withCustomColor);
  assert.ok(afterAdd.some((s) => s.name === '灰紫色' && s.count === 1));

  // Changing color or deleting items recalculates counts and removes emptied colors
  const modified = withCustomColor
    .filter((i) => i.id !== 'WRD-1003') // removes 深灰色
    .map((i) => (i.id === 'WRD-1002' ? { ...i, primaryColor: '米白色' } : i)); // 奶油杏 -> 米白色
  const afterModify = buildOwnedColorSwatches(modified);
  assert.equal(
    afterModify.some((s) => s.name === '深灰色' || s.name === '奶油杏'),
    false
  );
  assert.equal(afterModify.find((s) => s.name === '米白色')?.count, 2);
});

test('multi-select style blending and multi-select color preferences assess wardrobe accurately', () => {
  assert.deepEqual(
    normalizePreferenceList(['韓系', '簡約', '韓系'], '休閒'),
    ['韓系', '簡約', '休閒']
  );

  // Multi-select colors match any selected color family without requiring a single item to match all colors
  assert.equal(colorMatchesPreferences('米白色', ['黑色', '白色']), true);
  assert.equal(colorMatchesPreferences('黑色', ['黑色', '白色']), true);
  assert.equal(colorMatchesPreferences('駝棕色', ['黑色', '白色']), false);
  assert.equal(colorMatchesPreferences('駝棕色', []), true);

  const testWardrobe: WardrobeItem[] = [
    ...SAMPLE_ITEMS,
    {
      id: 'WRD-1007',
      name: '黑色高腰喇叭牛仔褲',
      category: '褲子',
      primaryColor: '黑色',
      garmentType: '喇叭褲',
      styles: ['韓系', '復古', '街頭'],
      season: '四季皆宜',
      imageUrl: '/uploads/flare.jpg',
      createdAt: '2026-11-24T07:30:25.053Z',
      updatedAt: '2026-11-24T07:30:25.053Z',
    },
    {
      id: 'WRD-1008',
      name: '黑色漆皮樂福鞋',
      category: '鞋子',
      primaryColor: '黑色',
      garmentType: '樂福鞋',
      styles: ['韓系', '簡約', '學院風'],
      season: '四季皆宜',
      imageUrl: '/uploads/loafers.jpg',
      createdAt: '2026-11-24T07:30:25.053Z',
      updatedAt: '2026-12-03T08:11:45.288Z',
    },
  ];

  // 1. Multi-style + multi-color: 韓系 + 簡約, 黑色 + 白色
  const krMinBw = assessWardrobeForRequest(testWardrobe, {
    occasion: '朋友聚餐',
    styles: ['韓系', '簡約'],
    preferredColors: ['黑色', '白色'],
  });
  assert.equal(krMinBw.hasStyleSupport, true);
  assert.equal(krMinBw.hasColorSupport, true);
  assert.ok(krMinBw.matchingColorItemIds.includes('WRD-1001')); // 米白色 matches 白色
  assert.ok(krMinBw.matchingColorItemIds.includes('WRD-1007')); // 黑色 matches 黑色

  // 2. Multi-style blend: 日系 + 休閒 + 復古 (with no color preference)
  const jpCasRet = assessWardrobeForRequest(testWardrobe, {
    styles: ['日系', '休閒', '復古'],
    preferredColors: [],
  });
  assert.equal(jpCasRet.hasStyleSupport, true);
  assert.equal(jpCasRet.hasColorSupport, true);
  assert.ok(jpCasRet.matchingStyleItemIds.includes('WRD-1001')); // 亞麻 (日系 trait) + 休閒 tag
  assert.ok(jpCasRet.matchingStyleItemIds.includes('WRD-1007')); // 復古 tag

  // 3. All blank conditions
  const allBlank = assessWardrobeForRequest(testWardrobe, {});
  assert.equal(allBlank.hasStyleSupport, true);
  assert.equal(allBlank.hasColorSupport, true);
  assert.equal(allBlank.styleSupportNote, '');
  assert.equal(allBlank.colorSupportNote, '');
});






