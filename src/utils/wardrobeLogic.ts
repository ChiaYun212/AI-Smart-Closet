import {
  COLOR_SWATCHES,
  GARMENT_CATEGORIES,
  GARMENT_SEASONS,
  GARMENT_STYLES,
  GARMENT_TYPES_DEFAULT,
} from '../types/wardrobe.ts';
import type {
  CustomFieldOptions,
  DetectedGarmentCandidate,
  GarmentCategory,
  GarmentDraftInput,
  NormalizedBoundingBox,
  OutfitRecommendation,
  VerticalCropRange,
  WardrobeItem,
} from '../types/wardrobe.ts';

export interface WardrobeStats {
  totalCount: number;
  categoryCounts: Record<GarmentCategory, number>;
  colorCounts: { color: string; count: number; hex: string }[];
  styleCounts: { style: string; count: number }[];
  mostPopulatedCategories: { category: GarmentCategory; count: number }[];
  leastPopulatedCategories: { category: GarmentCategory; count: number }[];
  recentItems: WardrobeItem[];
}

export interface WardrobeFilterCriteria {
  search?: string;
  category?: GarmentCategory | '全部';
  color?: string | '全部';
  style?: string | '全部';
}

export function getColorHex(colorName: string): string {
  const match = COLOR_SWATCHES.find((c) => c.name === colorName);
  if (match) return match.hex;
  if (colorName.includes('灰') && colorName.includes('紫')) return '#8E8296';
  if (colorName.includes('紫')) return '#947CA3';
  if (colorName.includes('奶茶')) return '#CBB299';
  if (colorName.includes('白')) return '#F5F3EE';
  if (colorName.includes('杏') || colorName.includes('卡其') || colorName.includes('奶')) return '#E3D3BA';
  if (colorName.includes('駝') || colorName.includes('棕') || colorName.includes('咖')) return '#A6805B';
  if (colorName.includes('灰')) return '#8C8B88';
  if (colorName.includes('黑')) return '#22201E';
  if (colorName.includes('藍')) return '#5C7794';
  if (colorName.includes('綠')) return '#8A9B85';
  if (colorName.includes('紅') || colorName.includes('酒')) return '#7C3A3F';
  if (colorName.includes('粉')) return '#DEC2C0';
  return '#B7AEA3';
}

export function normalizeStyleList(
  stylesInput?: unknown,
  legacyStyle?: unknown
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const pushRaw = (val: unknown) => {
    if (typeof val !== 'string') return;
    const trimmed = val.trim();
    if (!trimmed || trimmed === '待確認' || seen.has(trimmed)) return;
    seen.add(trimmed);
    result.push(trimmed);
  };

  if (Array.isArray(stylesInput)) {
    for (const entry of stylesInput) {
      pushRaw(entry);
    }
  } else if (typeof stylesInput === 'string') {
    for (const part of stylesInput.split(/[、,，/]+/)) {
      pushRaw(part);
    }
  }

  if (typeof legacyStyle === 'string') {
    for (const part of legacyStyle.split(/[、,，/]+/)) {
      pushRaw(part);
    }
  }

  return result;
}

export function getItemStyles(
  item: Pick<Partial<WardrobeItem>, 'styles' | 'style'>
): string[] {
  return normalizeStyleList(item.styles, item.style);
}

export interface OwnedColorSwatch {
  name: string;
  count: number;
  hex: string;
  border: boolean;
}

export function buildOwnedColorSwatches(
  items: WardrobeItem[]
): OwnedColorSwatch[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const colorName = (item.primaryColor ?? '').trim();
    if (!colorName) continue;
    counts.set(colorName, (counts.get(colorName) ?? 0) + 1);
  }

  const swatchMeta = new Map(COLOR_SWATCHES.map((s) => [s.name, s]));

  return Array.from(counts.entries())
    .filter(([, count]) => count > 0)
    .map(([name, count]) => {
      const matched = swatchMeta.get(name);
      return {
        name,
        count,
        hex: matched?.hex ?? getColorHex(name),
        border: matched ? Boolean(matched.border) : /白|杏|粉|淺/.test(name),
      };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function getOriginalDisplayImageUrl(
  item: Pick<WardrobeItem, 'imageUrl' | 'originalImageUrl'>
): string {
  const orig = item.originalImageUrl?.trim();
  return orig || item.imageUrl;
}

export function computeWardrobeStats(items: WardrobeItem[]): WardrobeStats {
  const categoryCounts: Record<GarmentCategory, number> = {};
  for (const cat of GARMENT_CATEGORIES) {
    categoryCounts[cat] = 0;
  }

  const colorMap = new Map<string, number>();
  const styleMap = new Map<string, number>();

  for (const item of items) {
    const cat = item.category?.trim();
    if (cat) {
      categoryCounts[cat] = (categoryCounts[cat] ?? 0) + 1;
    }
    if (item.primaryColor) {
      colorMap.set(item.primaryColor, (colorMap.get(item.primaryColor) ?? 0) + 1);
    }
    for (const st of getItemStyles(item)) {
      styleMap.set(st, (styleMap.get(st) ?? 0) + 1);
    }
  }

  const colorCounts = Array.from(colorMap.entries())
    .map(([color, count]) => ({
      color,
      count,
      hex: getColorHex(color),
    }))
    .sort((a, b) => b.count - a.count || a.color.localeCompare(b.color));

  const styleCounts = Array.from(styleMap.entries())
    .map(([style, count]) => ({ style, count }))
    .sort((a, b) => b.count - a.count || a.style.localeCompare(b.style));

  const categoryEntries = Object.entries(categoryCounts).map(
    ([category, count]) => ({
      category,
      count,
    })
  );

  const maxCount = items.length > 0 ? Math.max(...categoryEntries.map((c) => c.count)) : 0;
  const minCount = items.length > 0 ? Math.min(...categoryEntries.map((c) => c.count)) : 0;

  const mostPopulatedCategories =
    items.length > 0 ? categoryEntries.filter((c) => c.count === maxCount) : [];
  const leastPopulatedCategories =
    items.length > 0 ? categoryEntries.filter((c) => c.count === minCount) : [];

  const recentItems = [...items]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 4);

  return {
    totalCount: items.length,
    categoryCounts,
    colorCounts,
    styleCounts,
    mostPopulatedCategories,
    leastPopulatedCategories,
    recentItems,
  };
}

export function filterWardrobeItems(
  items: WardrobeItem[],
  criteria: WardrobeFilterCriteria
): WardrobeItem[] {
  const query = (criteria.search ?? '').trim().toLowerCase();
  const category = criteria.category ?? '全部';
  const color = criteria.color ?? '全部';
  const style = criteria.style ?? '全部';

  return items.filter((item) => {
    const itemStyles = getItemStyles(item);
    if (category !== '全部' && item.category !== category) return false;
    if (color !== '全部' && item.primaryColor !== color) return false;
    if (style !== '全部' && !itemStyles.includes(style)) return false;

    if (query.length > 0) {
      const haystack = [
        item.id,
        item.name,
        item.category,
        item.primaryColor,
        item.garmentType,
        item.fit ?? '',
        ...itemStyles,
        item.season ?? '',
        item.notes ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

export function generateUniqueGarmentId(existingIds: string[]): string {
  const used = new Set(existingIds);
  let maxNumber = 1000;
  for (const id of existingIds) {
    const match = /^WRD-(\d+)$/.exec(id);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (n > maxNumber) maxNumber = n;
    }
  }
  let candidate = `WRD-${maxNumber + 1}`;
  let counter = maxNumber + 1;
  while (used.has(candidate)) {
    counter += 1;
    candidate = `WRD-${counter}`;
  }
  return candidate;
}

export function validateGarmentInput(input: Partial<GarmentDraftInput>): string[] {
  const errors: string[] = [];
  if (typeof input.name !== 'string' || !input.name.trim()) {
    errors.push('請輸入衣物名稱');
  }
  if (
    typeof input.category !== 'string' ||
    !input.category.trim() ||
    input.category.trim() === '待確認'
  ) {
    errors.push('請選擇正確的服飾類別');
  }
  if (typeof input.primaryColor !== 'string' || !input.primaryColor.trim()) {
    errors.push('請選擇或輸入主要顏色');
  }
  if (typeof input.garmentType !== 'string' || !input.garmentType.trim()) {
    errors.push('請輸入服飾款式');
  }
  if (normalizeStyleList(input.styles, input.style).length === 0) {
    errors.push('請至少選擇一種服飾風格');
  }
  if (typeof input.imageUrl !== 'string' || !input.imageUrl.trim()) {
    errors.push('請上傳服飾照片');
  }
  return errors;
}

export function hasMinimumOutfitPieces(items: WardrobeItem[]): {
  sufficient: boolean;
  missingSummary: string;
} {
  const hasDress = items.some(
    (i) => i.category === '洋裝' || i.garmentType.includes('洋裝')
  );
  if (hasDress) {
    return { sufficient: true, missingSummary: '' };
  }
  const hasTop = items.some((i) => i.category === '上衣');
  const hasBottom = items.some((i) => i.category === '褲子' || i.category === '裙子');
  if (hasTop && hasBottom) {
    return { sufficient: true, missingSummary: '' };
  }
  const missing: string[] = [];
  if (!hasTop) missing.push('上衣');
  if (!hasBottom) missing.push('下身（褲子或裙子）');
  return {
    sufficient: false,
    missingSummary: `目前衣櫃缺少${missing.join('與')}，無法組成完整的上下身穿搭。`,
  };
}

const COLOR_FAMILY_SYNONYMS: Array<{
  familyKeywords: string[];
  matchTokens: string[];
}> = [
  {
    familyKeywords: ['藍', '丹寧', '靛'],
    matchTokens: ['藍', '丹寧', '牛仔', '靛'],
  },
  {
    familyKeywords: ['黑'],
    matchTokens: ['黑', '墨', '炭'],
  },
  {
    familyKeywords: ['白', '米白'],
    matchTokens: ['白', '米白', '象牙', '雪白'],
  },
  {
    familyKeywords: ['灰'],
    matchTokens: ['灰', '銀', '鐵灰', '炭灰'],
  },
  {
    familyKeywords: ['大地', '卡其', '駝', '棕', '咖', '奶茶', '杏'],
    matchTokens: ['大地', '卡其', '駝', '棕', '咖', '奶茶', '奶油杏', '杏', '焦糖', '摩卡', '亞麻'],
  },
  {
    familyKeywords: ['綠', '軍綠', '墨綠', '鼠尾草'],
    matchTokens: ['綠', '橄欖', '軍綠', '鼠尾草', '薄荷'],
  },
  {
    familyKeywords: ['紅', '酒紅', '磚紅'],
    matchTokens: ['紅', '酒紅', '勃艮第', '磚紅', '珊瑚'],
  },
  {
    familyKeywords: ['粉', '玫瑰'],
    matchTokens: ['粉', '玫瑰', '蜜桃', '裸粉'],
  },
  {
    familyKeywords: ['紫', '灰紫', '薰衣草'],
    matchTokens: ['紫', '芋', '薰衣草', '藕'],
  },
  {
    familyKeywords: ['黃', '鵝黃', '芥末'],
    matchTokens: ['黃', '鵝黃', '奶油黃', '芥末'],
  },
];

export function colorMatchesPreference(
  itemColor: string,
  preferredColor: string
): boolean {
  const pref = preferredColor.trim();
  const item = itemColor.trim();
  if (!pref) return true;
  if (!item) return false;
  if (item.includes(pref) || pref.includes(item)) return true;

  if (pref.includes('黑白灰') || pref.includes('無彩色')) {
    return /黑|白|灰/.test(item);
  }

  for (const family of COLOR_FAMILY_SYNONYMS) {
    if (family.familyKeywords.some((k) => pref.includes(k))) {
      if (family.matchTokens.some((t) => item.includes(t))) {
        return true;
      }
    }
  }

  const normalizedPref = pref.replace(/(色系|系|色)$/g, '').trim();
  const normalizedItem = item.replace(/(色系|系|色)$/g, '').trim();
  if (
    normalizedPref.length > 0 &&
    (normalizedItem.includes(normalizedPref) ||
      normalizedPref.includes(normalizedItem))
  ) {
    return true;
  }

  return false;
}

export function normalizePreferenceList(
  valuesInput?: unknown,
  legacySingle?: unknown
): string[] {
  return normalizeStyleList(valuesInput, legacySingle);
}

export function colorMatchesPreferences(
  itemColor: string,
  preferredColors: string[]
): boolean {
  const normalized = normalizePreferenceList(preferredColors);
  if (normalized.length === 0) return true;
  return normalized.some((pref) => colorMatchesPreference(itemColor, pref));
}

const STYLE_TRAIT_RULES: Record<
  string,
  { positive: RegExp; negative?: RegExp }
> = {
  街頭: {
    positive:
      /街頭|street|oversize|寬鬆t|寬鬆上衣|寬鬆帽t|寬鬆衛衣|寬鬆外套|寬大|落肩|帽t|連帽|衛衣|大學t|印花|塗鴉|工裝|工作褲|降落傘|寬褲|球鞋|運動鞋|老爹鞋|帆布鞋|滑板|棒球帽|漁夫帽|飛行夾克|皮衣|丹寧|牛仔|尼龍|斜背|機能/i,
    negative: /亞麻|棉麻|緞面|絲質|雪紡|樂福鞋|西裝|風衣|針織|淑女|優雅|名媛|高跟|小香風/i,
  },
  日系: {
    positive:
      /日系|亞麻|棉麻|寬鬆|廓形|層次|罩衫|百褶|原色|牛仔|丹寧|大地|卡其|軍綠|工裝|帆布|文青|森系|寬褲|直筒|針織開襟/i,
  },
  韓系: {
    positive:
      /韓系|寬鬆|微寬|西裝褲|雙摺|針織|襯衫|風衣|樂福|小香|溫柔|奶油|燕麥|短版|喇叭褲|a字/i,
  },
  簡約: {
    positive:
      /簡約|極簡|素面|clean|針織|襯衫|西裝褲|直筒|風衣|樂福|圓領|基本款|素色/i,
  },
  休閒: {
    positive:
      /休閒|棉|t恤|帽t|衛衣|亞麻|牛仔|丹寧|寬鬆|球鞋|帆布|漁夫帽|棒球帽|針織/i,
  },
  復古: {
    positive:
      /復古|vintage|格紋|燈芯絨|喇叭|高腰|水洗|丹寧|皮帶|樂福|絨面|法式|古著/i,
  },
  甜美: {
    positive:
      /甜美|蝴蝶結|荷葉|蕾絲|雪紡|柔粉|粉|百褶|蓬袖|娃娃|馬卡龍|少女|碎花|溫柔|a字/i,
  },
  Y2K: {
    positive:
      /y2k|短版|露腰|低腰|喇叭|金屬|亮面|工裝|辣妹|貼身|羅紋背心/i,
  },
  美式: {
    positive:
      /美式|美式復古|大學t|帽t|棒球|牛仔|丹寧|寬鬆|球鞋|衛衣|皮衣|工裝/i,
  },
  'Clean Fit': {
    positive:
      /clean|素面|俐落|合身|微寬|短版|直筒|西裝褲|襯衫|素t|皮帶|皮革/i,
  },
  正式: {
    positive:
      /正式|商務|西裝|襯衫|風衣|大衣|樂福|牛津|尖頭|鉛筆裙|緞面|通勤/i,
    negative: /帽t|破洞|塗鴉|夾腳拖|運動褲/i,
  },
  溫柔: {
    positive:
      /溫柔|緞面|雪紡|針織|開襟|a字|長裙|柔粉|奶油|米白|奶茶|法式|優雅/i,
  },
};

export interface WardrobeRequestAssessment {
  totalItems: number;
  requestedStyle: string;
  requestedStyles: string[];
  requestedColor: string;
  requestedColors: string[];
  exactStyleItemIds: string[];
  traitStyleItemIds: string[];
  matchingStyleItemIds: string[];
  matchingColorItemIds: string[];
  hasStyleSupport: boolean;
  hasColorSupport: boolean;
  styleSupportNote: string;
  colorSupportNote: string;
}

export function evaluateItemStyleMatch(
  item: WardrobeItem,
  targetStyle: string
): { exactTag: boolean; traitMatch: boolean; antiMatch: boolean } {
  const style = targetStyle.trim();
  if (!style) {
    return { exactTag: false, traitMatch: false, antiMatch: false };
  }
  const itemStyles = getItemStyles(item);
  const exactTag = itemStyles.some(
    (s) =>
      s === style ||
      s.toLowerCase() === style.toLowerCase() ||
      (style === '簡約' && s === '極簡')
  );
  if (exactTag) {
    return { exactTag: true, traitMatch: false, antiMatch: false };
  }

  const rule = STYLE_TRAIT_RULES[style];
  const descriptor = [
    item.name,
    item.garmentType,
    item.fit ?? '',
    item.notes ?? '',
    item.category,
  ].join(' ');

  if (!rule) {
    const looseMatch =
      descriptor.toLowerCase().includes(style.toLowerCase()) ||
      itemStyles.some((s) => s.includes(style) || style.includes(s));
    return { exactTag: false, traitMatch: looseMatch, antiMatch: false };
  }

  const antiMatch = rule.negative ? rule.negative.test(descriptor) : false;
  const traitMatch = !antiMatch && rule.positive.test(descriptor);
  return { exactTag: false, traitMatch, antiMatch };
}

export function assessWardrobeForRequest(
  items: WardrobeItem[],
  params: {
    occasion?: string;
    styles?: string[];
    style?: string;
    preferredColors?: string[];
    preferredColor?: string;
    customDescription?: string;
  }
): WardrobeRequestAssessment {
  const requestedStyles = normalizePreferenceList(params.styles, params.style);
  const requestedColors = normalizePreferenceList(
    params.preferredColors,
    params.preferredColor
  );
  const requestedStyle = requestedStyles.join('、');
  const requestedColor = requestedColors.join('、');

  const exactSet = new Set<string>();
  const traitSet = new Set<string>();
  const matchedStylesList: string[] = [];
  const missingStylesList: string[] = [];

  if (requestedStyles.length > 0) {
    for (const targetStyle of requestedStyles) {
      let styleHasMatch = false;
      for (const item of items) {
        const m = evaluateItemStyleMatch(item, targetStyle);
        if (m.exactTag) {
          exactSet.add(item.id);
          styleHasMatch = true;
        } else if (m.traitMatch) {
          traitSet.add(item.id);
          styleHasMatch = true;
        }
      }
      if (styleHasMatch) {
        matchedStylesList.push(targetStyle);
      } else {
        missingStylesList.push(targetStyle);
      }
    }
  }

  const exactStyleItemIds = Array.from(exactSet);
  const traitStyleItemIds = Array.from(traitSet).filter((id) => !exactSet.has(id));
  const matchingStyleItemIds = Array.from(
    new Set([...exactStyleItemIds, ...traitStyleItemIds])
  );

  // Check whether matching style items include at least one core apparel piece
  // (top / bottom / dress / outerwear) rather than only accessories
  const matchingCoreCount = items.filter((item) => {
    if (!matchingStyleItemIds.includes(item.id)) return false;
    return (
      item.category === '上衣' ||
      item.category === '褲子' ||
      item.category === '裙子' ||
      item.category === '洋裝' ||
      item.category === '外套'
    );
  }).length;

  const hasStyleSupport =
    requestedStyles.length === 0 ||
    (matchingStyleItemIds.length >= 2 && matchingCoreCount >= 1) ||
    (exactStyleItemIds.length >= 1 && matchingCoreCount >= 1);

  const matchingColorItemIds =
    requestedColors.length > 0
      ? items
          .filter((i) => colorMatchesPreferences(i.primaryColor, requestedColors))
          .map((i) => i.id)
      : items.map((i) => i.id);

  const hasColorSupport =
    requestedColors.length === 0 || matchingColorItemIds.length >= 1;

  let styleSupportNote = '';
  if (requestedStyles.length > 0) {
    if (matchingStyleItemIds.length === 0) {
      styleSupportNote = `目前衣櫃中沒有任何明確標記為「${requestedStyle}」或具備對應風格核心特徵的衣物，無法強行組成符合需求的穿搭。`;
    } else if (!hasStyleSupport) {
      styleSupportNote = `目前衣櫃中僅有極少數單品帶有「${requestedStyle}」元素（${matchingStyleItemIds.join('、')}），尚不足以支撐完整的風格搭配。`;
    } else if (missingStylesList.length > 0) {
      styleSupportNote = `衣櫃中找到 ${matchingStyleItemIds.length} 件符合「${matchedStylesList.join('、')}」調性的單品（${matchingStyleItemIds.join('、')}）；另「${missingStylesList.join('、')}」目前缺少明確單品，建議優先以現有風格為主軸柔和融合。`;
    } else {
      styleSupportNote = `衣櫃中找到 ${matchingStyleItemIds.length} 件可融合「${requestedStyle}」調性的單品（標籤完全吻合：${exactStyleItemIds.join('、') || '無'}；剪裁／屬性相符：${traitStyleItemIds.join('、') || '無'}）。`;
    }
  }

  let colorSupportNote = '';
  if (requestedColors.length > 0) {
    if (matchingColorItemIds.length === 0) {
      colorSupportNote = `目前衣櫃中沒有符合「${requestedColor}」色系的單品。`;
    } else {
      const matchedColorNames = requestedColors.filter((c) =>
        items.some((item) => colorMatchesPreference(item.primaryColor, c))
      );
      colorSupportNote = `衣櫃中有 ${matchingColorItemIds.length} 件符合所選色系（${matchedColorNames.join('、')}）的單品（${matchingColorItemIds.join('、')}）。`;
    }
  }

  return {
    totalItems: items.length,
    requestedStyle,
    requestedStyles,
    requestedColor,
    requestedColors,
    exactStyleItemIds,
    traitStyleItemIds,
    matchingStyleItemIds,
    matchingColorItemIds,
    hasStyleSupport,
    hasColorSupport,
    styleSupportNote,
    colorSupportNote,
  };
}

export function isCompleteOutfitPieces(chosen: WardrobeItem[]): boolean {
  if (chosen.length === 0) return false;
  const hasDress = chosen.some(
    (i) => i.category === '洋裝' || i.garmentType.includes('洋裝')
  );
  if (hasDress) return true;
  const hasTop = chosen.some((i) => i.category === '上衣');
  const hasBottom = chosen.some(
    (i) => i.category === '褲子' || i.category === '裙子'
  );
  if (hasTop && hasBottom) return true;

  // Allow custom sub-categories (outside standard core categories) when paired as 2+ distinct pieces
  const standardCategories = new Set<string>(GARMENT_CATEGORIES);
  const hasCustomApparel = chosen.some((i) => !standardCategories.has(i.category));
  return hasCustomApparel && chosen.length >= 2;
}

export function sanitizeRecommendedOutfits(
  outfits: OutfitRecommendation[],
  items: WardrobeItem[]
): OutfitRecommendation[] {
  const itemById = new Map(items.map((i) => [i.id, i]));
  return outfits
    .map((outfit) => {
      const validIds = Array.from(
        new Set(
          (Array.isArray(outfit.itemIds) ? outfit.itemIds : []).filter((id) =>
            itemById.has(id)
          )
        )
      );
      return {
        ...outfit,
        title: String(outfit.title || '').trim() || '日常穿搭推薦',
        itemIds: validIds,
        styleJudgment:
          typeof outfit.styleJudgment === 'string'
            ? outfit.styleJudgment.trim()
            : undefined,
        reason: String(outfit.reason || '').trim(),
        conditionMatch:
          typeof outfit.conditionMatch === 'string'
            ? outfit.conditionMatch.trim()
            : undefined,
        mixMatchNote:
          typeof outfit.mixMatchNote === 'string'
            ? outfit.mixMatchNote.trim()
            : undefined,
        stylingTip: String(outfit.stylingTip || '').trim(),
        isAlternative: Boolean(outfit.isAlternative),
      };
    })
    .filter((outfit) => {
      const chosen = outfit.itemIds
        .map((id) => itemById.get(id))
        .filter((i): i is WardrobeItem => Boolean(i));
      return isCompleteOutfitPieces(chosen);
    });
}

export function sanitizeColorCombinations<T extends { itemIds: string[] }>(
  combinations: T[],
  items: WardrobeItem[]
): T[] {
  const validIds = new Set(items.map((i) => i.id));
  return combinations
    .map((combo) => ({
      ...combo,
      itemIds: Array.from(new Set(combo.itemIds.filter((id) => validIds.has(id)))),
    }))
    .filter((combo) => combo.itemIds.length >= 1);
}

export function normalizeBoundingBox(
  raw: unknown
): NormalizedBoundingBox | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const nums = raw.map((n) => Number(n));
  if (nums.some((n) => !Number.isFinite(n))) return null;

  const ymin = Math.max(0, Math.min(1000, nums[0]));
  const xmin = Math.max(0, Math.min(1000, nums[1]));
  const ymax = Math.max(0, Math.min(1000, nums[2]));
  const xmax = Math.max(0, Math.min(1000, nums[3]));

  if (ymax - ymin < 15 || xmax - xmin < 15) return null;
  return [Math.round(ymin), Math.round(xmin), Math.round(ymax), Math.round(xmax)];
}

export function computeBoxIoU(
  boxA: NormalizedBoundingBox,
  boxB: NormalizedBoundingBox
): number {
  const interYmin = Math.max(boxA[0], boxB[0]);
  const interXmin = Math.max(boxA[1], boxB[1]);
  const interYmax = Math.min(boxA[2], boxB[2]);
  const interXmax = Math.min(boxA[3], boxB[3]);

  const interH = Math.max(0, interYmax - interYmin);
  const interW = Math.max(0, interXmax - interXmin);
  const interArea = interH * interW;
  if (interArea === 0) return 0;

  const areaA = (boxA[2] - boxA[0]) * (boxA[3] - boxA[1]);
  const areaB = (boxB[2] - boxB[0]) * (boxB[3] - boxB[1]);
  const unionArea = areaA + areaB - interArea;
  return unionArea > 0 ? interArea / unionArea : 0;
}

export function computePixelCropRect(
  box: NormalizedBoundingBox,
  imageWidth: number,
  imageHeight: number,
  paddingRatio = 0.04
): { sx: number; sy: number; sw: number; sh: number } {
  const [ymin, xmin, ymax, xmax] = box;
  const rawX = (xmin / 1000) * imageWidth;
  const rawY = (ymin / 1000) * imageHeight;
  const rawW = ((xmax - xmin) / 1000) * imageWidth;
  const rawH = ((ymax - ymin) / 1000) * imageHeight;

  const padX = rawW * paddingRatio;
  const padY = rawH * paddingRatio;

  const sx = Math.max(0, Math.floor(rawX - padX));
  const sy = Math.max(0, Math.floor(rawY - padY));
  const ex = Math.min(imageWidth, Math.ceil(rawX + rawW + padX));
  const ey = Math.min(imageHeight, Math.ceil(rawY + rawH + padY));

  return {
    sx,
    sy,
    sw: Math.max(1, ex - sx),
    sh: Math.max(1, ey - sy),
  };
}

export interface CategoryVerticalCropResult extends VerticalCropRange {
  applied: boolean;
  reason: string;
}

export function normalizeCropRange(
  raw: Partial<VerticalCropRange> | null | undefined
): VerticalCropRange {
  const rawTop = Number(raw?.top);
  const rawBottom = Number(raw?.bottom);
  let top = Number.isFinite(rawTop) ? Math.round(rawTop) : 0;
  let bottom = Number.isFinite(rawBottom) ? Math.round(rawBottom) : 1000;
  top = Math.max(0, Math.min(900, top));
  bottom = Math.max(100, Math.min(1000, bottom));
  if (bottom - top < 100) {
    if (top + 100 <= 1000) {
      bottom = top + 100;
    } else {
      top = Math.max(0, bottom - 100);
    }
  }

  const hasHorizontal = raw?.left !== undefined || raw?.right !== undefined;
  if (!hasHorizontal) {
    return { top, bottom };
  }

  const rawLeft = Number(raw?.left);
  const rawRight = Number(raw?.right);
  let left = Number.isFinite(rawLeft) ? Math.round(rawLeft) : 0;
  let right = Number.isFinite(rawRight) ? Math.round(rawRight) : 1000;
  left = Math.max(0, Math.min(900, left));
  right = Math.max(100, Math.min(1000, right));
  if (right - left < 100) {
    if (left + 100 <= 1000) {
      right = left + 100;
    } else {
      left = Math.max(0, right - 100);
    }
  }

  if (left <= 0 && right >= 1000) {
    return { top, bottom };
  }

  return { top, bottom, left, right };
}

function expandSpanBounds(
  start: number,
  end: number,
  minSpan: number
): [number, number] {
  let s = Math.max(0, Math.min(1000, Math.round(start)));
  let e = Math.max(0, Math.min(1000, Math.round(end)));
  if (e < s) [s, e] = [e, s];
  if (e - s >= minSpan) return [s, e];
  const deficit = minSpan - (e - s);
  const shiftLeft = Math.min(s, Math.floor(deficit / 2));
  s -= shiftLeft;
  e = Math.min(1000, e + (deficit - shiftLeft));
  if (e - s < minSpan) {
    s = Math.max(0, e - minSpan);
  }
  return [s, e];
}

export function computeCategoryVerticalCrop(params: {
  category: string;
  box2d?: NormalizedBoundingBox | null;
  imageWidth?: number;
  imageHeight?: number;
}): CategoryVerticalCropResult {
  const cat = (params.category ?? '').trim();
  const box = params.box2d ?? null;

  const isDress = cat === '洋裝' || /洋裝|連身/.test(cat);
  const isPants = cat === '褲子' || /褲|jeans|trouser|pant/i.test(cat);
  const isSkirt = !isDress && (cat === '裙子' || /裙|skirt/i.test(cat));
  const isShoes =
    cat === '鞋子' || /鞋|靴|shoe|boot|loafer|sneaker/i.test(cat);
  const isTop =
    cat === '上衣' ||
    cat === '外套' ||
    /上衣|襯衫|針織|背心|毛衣|衛衣|外套|大衣|夾克|罩衫/.test(cat);
  const isBagOrHat =
    cat === '包包' || cat === '帽子' || /包|帽|bag|tote|hat|cap/i.test(cat);
  const isUncertainOrSmallAccessory =
    !cat ||
    cat === '待確認' ||
    cat === '配件' ||
    (!isBagOrHat && /飾|眼鏡|墨鏡|皮帶|腰帶|圍巾|項鍊|耳環/.test(cat));

  if (isUncertainOrSmallAccessory) {
    return {
      top: 0,
      bottom: 1000,
      applied: false,
      reason: '此類別保留完整原始照片，不做裁切',
    };
  }

  // Case 1: AI bounding box available — anchor crop per garment category
  if (box) {
    const [ymin, xmin, ymax, xmax] = box;
    const spanH = Math.max(30, ymax - ymin);
    const spanW = Math.max(40, xmax - xmin);

    if (ymin <= 85 && ymax >= 910 && xmin <= 120 && xmax >= 880) {
      return {
        top: 0,
        bottom: 1000,
        applied: false,
        reason: '單品已涵蓋主要畫面，保留完整原圖',
      };
    }

    if (isPants) {
      if (ymin < 110) {
        return {
          top: 0,
          bottom: 1000,
          applied: false,
          reason: '原圖上方無須裁除之上半身畫面，保留完整原圖',
        };
      }
      const top = Math.max(0, Math.min(800, ymin - 25));
      return {
        top,
        bottom: 1000,
        applied: top > 0,
        reason: '裁除腰部以上，保留完整褲子、雙腿與鞋子畫面',
      };
    }

    if (isSkirt) {
      if (ymin < 110) {
        return {
          top: 0,
          bottom: 1000,
          applied: false,
          reason: '原圖上方無須裁除之上半身畫面，保留完整原圖',
        };
      }
      const top = Math.max(0, Math.min(800, ymin - 25));
      return {
        top,
        bottom: 1000,
        applied: top > 0,
        reason: '裁除腰部以上，保留完整裙身與腿部畫面',
      };
    }

    if (isTop) {
      const top = ymin <= 95 ? 0 : Math.max(0, ymin - 40);
      const bottom = ymax >= 900 ? 1000 : Math.min(1000, ymax + 70);
      const needsHorizontalFocus =
        spanW < 420 && (xmin > 180 || xmax < 820);
      const [left, right] = needsHorizontalFocus
        ? expandSpanBounds(xmin - 120, xmax + 120, 420)
        : [0, 1000];
      const useHorizontal = left > 40 || right < 960;

      if (bottom - top >= 180 && (top > 20 || bottom < 900 || useHorizontal)) {
        return {
          top,
          bottom,
          ...(useHorizontal ? { left, right } : {}),
          applied: true,
          reason: '保留肩膀至腰部附近之上衣畫面',
        };
      }
      return {
        top: 0,
        bottom: 1000,
        applied: false,
        reason: '單品已佔主要畫面，保留完整原圖',
      };
    }

    if (isShoes) {
      // If shoes already fill most of a close-up product photo, preserve full original
      if ((ymin <= 300 && spanH >= 360) || (spanH >= 420 && spanW >= 500)) {
        return {
          top: 0,
          bottom: 1000,
          applied: false,
          reason: '鞋子已佔主要畫面，保留完整原圖',
        };
      }

      const rawTop = Math.max(0, ymin - Math.max(65, Math.round(spanH * 0.8)));
      const rawBottom =
        ymax >= 935
          ? 1000
          : Math.min(1000, ymax + Math.max(25, Math.round(spanH * 0.3)));
      const [top, bottom] = expandSpanBounds(rawTop, rawBottom, 150);

      const padW = Math.max(85, Math.round(spanW * 0.35));
      const [rawLeft, rawRight] = expandSpanBounds(
        xmin - padW,
        xmax + padW,
        340
      );
      const useHorizontal = rawLeft > 40 || rawRight < 960;

      if (top >= 150 || bottom <= 850 || useHorizontal) {
        return {
          top,
          bottom,
          ...(useHorizontal ? { left: rawLeft, right: rawRight } : {}),
          applied: true,
          reason: '聚焦保留鞋子及必要腳踝與足部範圍',
        };
      }
      return {
        top: 0,
        bottom: 1000,
        applied: false,
        reason: '無法精準區分鞋子與背景，保留完整原圖',
      };
    }

    if (isDress) {
      if (ymin < 100) {
        return {
          top: 0,
          bottom: 1000,
          applied: false,
          reason: '保留完整原始照片',
        };
      }
      const top = Math.max(0, ymin - 35);
      return {
        top,
        bottom: 1000,
        applied: top > 0,
        reason: '裁除頭部上方，保留完整洋裝與腿部畫面',
      };
    }

    if (isBagOrHat) {
      if (spanH >= 100 && spanW >= 100 && (spanH < 700 || spanW < 700)) {
        const padH = Math.max(65, Math.round(spanH * 0.28));
        const padW = Math.max(75, Math.round(spanW * 0.28));
        const [top, bottom] = expandSpanBounds(ymin - padH, ymax + padH, 280);
        const [left, right] = expandSpanBounds(xmin - padW, xmax + padW, 280);
        const useHorizontal = left > 40 || right < 960;
        if (top > 40 || bottom < 960 || useHorizontal) {
          return {
            top,
            bottom,
            ...(useHorizontal ? { left, right } : {}),
            applied: true,
            reason: `依偵測位置保留完整${cat}及周圍留白`,
          };
        }
      }
      return {
        top: 0,
        bottom: 1000,
        applied: false,
        reason: '此類別保留完整原始照片，不做裁切',
      };
    }

    return {
      top: 0,
      bottom: 1000,
      applied: false,
      reason: '無法判斷適當裁切位置，保留完整原始照片',
    };
  }

  // Case 2: No bounding box (manual upload/edit) — only auto-crop clear vertical portrait outfit photos
  const w = Number(params.imageWidth);
  const h = Number(params.imageHeight);
  const isPortraitOutfit =
    Number.isFinite(w) && Number.isFinite(h) && w > 0 && h / w >= 1.2;

  if (!isPortraitOutfit || isBagOrHat) {
    return {
      top: 0,
      bottom: 1000,
      applied: false,
      reason: '無法確定適當的裁切位置，保留完整原始照片（可手動調整）',
    };
  }

  if (isPants) {
    return {
      top: 300,
      bottom: 1000,
      applied: true,
      reason: '依直式穿搭比例裁除腰部以上，保留褲子、雙腿與鞋子畫面',
    };
  }
  if (isSkirt) {
    return {
      top: 300,
      bottom: 1000,
      applied: true,
      reason: '依直式穿搭比例裁除腰部以上，保留裙身與雙腿畫面',
    };
  }
  if (isTop) {
    return {
      top: 80,
      bottom: 520,
      applied: true,
      reason: '依直式穿搭比例保留肩膀至腰部附近畫面',
    };
  }
  if (isShoes) {
    return {
      top: 800,
      bottom: 1000,
      applied: true,
      reason: '依直式穿搭比例裁除上半身與腿部，保留鞋子及腳踝範圍',
    };
  }
  if (isDress) {
    return {
      top: 90,
      bottom: 1000,
      applied: true,
      reason: '依直式穿搭比例裁除頭部上方，保留完整洋裝畫面',
    };
  }

  return {
    top: 0,
    bottom: 1000,
    applied: false,
    reason: '無法判斷此類別裁切位置，保留完整原始照片',
  };
}

export function deduplicateDetectedObjects(
  candidates: DetectedGarmentCandidate[]
): DetectedGarmentCandidate[] {
  const withoutWholeOutfit = candidates.filter((item) => {
    const isWholeOutfitLabel =
      /整套|全套|全身穿搭|套裝組合/.test(item.name) ||
      /整套|全套|套裝/.test(item.garmentType);
    if (isWholeOutfitLabel && candidates.length > 1) {
      return false;
    }
    if (item.box2d && candidates.length > 1) {
      const area =
        ((item.box2d[2] - item.box2d[0]) * (item.box2d[3] - item.box2d[1])) /
        1_000_000;
      // Drop catch-all full-frame bounding box when multiple individual objects exist
      if (area > 0.85) return false;
    }
    return true;
  });

  const accepted: DetectedGarmentCandidate[] = [];
  for (const candidate of withoutWholeOutfit) {
    const isDuplicate = accepted.some((existing) => {
      if (candidate.box2d && existing.box2d) {
        const iou = computeBoxIoU(candidate.box2d, existing.box2d);
        if (iou >= 0.72) return true;
        if (
          iou >= 0.5 &&
          (existing.category === candidate.category ||
            existing.name.trim() === candidate.name.trim())
        ) {
          return true;
        }
      } else if (
        existing.name.trim() === candidate.name.trim() &&
        existing.category === candidate.category &&
        existing.positionLabel === candidate.positionLabel
      ) {
        return true;
      }
      return false;
    });

    if (!isDuplicate) {
      accepted.push(candidate);
    }
  }

  return accepted.map((item, idx) => ({
    ...item,
    tempId: `OBJ-${idx + 1}`,
  }));
}

export function validateMultiSelectedCandidates(
  candidates: Array<
    Pick<
      DetectedGarmentCandidate,
      'name' | 'category' | 'primaryColor' | 'garmentType' | 'styles'
    > & { style?: string; selected: boolean; imageUrl: string }
  >
): string[] {
  const selected = candidates.filter((c) => c.selected);
  if (selected.length === 0) {
    return ['請至少勾選一件要加入衣櫃的單品'];
  }

  const errors: string[] = [];
  selected.forEach((item, index) => {
    const label =
      (typeof item.name === 'string' ? item.name.trim() : '') ||
      `第 ${index + 1} 項`;
    if (typeof item.name !== 'string' || !item.name.trim()) {
      errors.push(`請填寫「${label}」的物件名稱`);
    }
    if (
      typeof item.category !== 'string' ||
      !item.category.trim() ||
      item.category.trim() === '待確認'
    ) {
      errors.push(
        `「${label}」類別尚未確認（目前為待確認），請選擇正確的服飾類別後再加入`
      );
    }
    if (typeof item.primaryColor !== 'string' || !item.primaryColor.trim()) {
      errors.push(`請填寫「${label}」的主要顏色`);
    }
    if (typeof item.garmentType !== 'string' || !item.garmentType.trim()) {
      errors.push(`請填寫「${label}」的款式`);
    }
    if (normalizeStyleList(item.styles, item.style).length === 0) {
      errors.push(`請至少選擇「${label}」的一種風格`);
    }
    if (typeof item.imageUrl !== 'string' || !item.imageUrl.trim()) {
      errors.push(`「${label}」缺少對應圖片`);
    }
  });

  return errors;
}

export function selectOnlyCandidateInList<
  T extends { tempId: string; selected: boolean; savedGarmentId?: string | null },
>(candidates: T[], targetTempId: string): T[] {
  return candidates.map((item) => {
    if (item.savedGarmentId) return item;
    return {
      ...item,
      selected: item.tempId === targetTempId,
    };
  });
}

export function mergeSelectableOptions(
  defaults: string[],
  custom: string[],
  usedInItems: string[] = []
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const list of [defaults, custom, usedInItems]) {
    for (const raw of list) {
      const trimmed = typeof raw === 'string' ? raw.trim() : '';
      if (!trimmed || trimmed === '待確認' || seen.has(trimmed)) continue;
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

export function buildMergedFieldOptions(
  custom: CustomFieldOptions,
  items: WardrobeItem[]
): CustomFieldOptions {
  return {
    category: mergeSelectableOptions(
      GARMENT_CATEGORIES,
      custom.category,
      items.map((i) => i.category)
    ),
    style: mergeSelectableOptions(
      GARMENT_STYLES,
      custom.style,
      items.flatMap((i) => getItemStyles(i))
    ),
    primaryColor: mergeSelectableOptions(
      COLOR_SWATCHES.map((s) => s.name),
      custom.primaryColor,
      items.map((i) => i.primaryColor)
    ),
    season: mergeSelectableOptions(
      GARMENT_SEASONS,
      custom.season,
      items.map((i) => i.season)
    ),
    garmentType: mergeSelectableOptions(
      GARMENT_TYPES_DEFAULT,
      custom.garmentType,
      items.map((i) => i.garmentType)
    ),
  };
}


