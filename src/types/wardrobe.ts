export type GarmentCategory = string;

export type GarmentStyle = string;

export type GarmentSeason = string;

export type CustomizableFieldKey =
  | 'category'
  | 'style'
  | 'primaryColor'
  | 'season'
  | 'garmentType';

export interface CustomFieldOptions {
  category: string[];
  style: string[];
  primaryColor: string[];
  season: string[];
  garmentType: string[];
}

export type RecognitionTarget =
  | '上衣'
  | '褲子'
  | '裙子'
  | '外套'
  | '洋裝'
  | '鞋子'
  | '包包'
  | '帽子'
  | '配件'
  | '自動辨識全部物件';

export type SpecificRecognitionTarget = Exclude<
  RecognitionTarget,
  '自動辨識全部物件'
>;

export interface VerticalCropRange {
  top: number;
  bottom: number;
  left?: number;
  right?: number;
}

export interface WardrobeItem {
  id: string;
  name: string;
  category: GarmentCategory;
  primaryColor: string;
  garmentType: string;
  fit?: string;
  styles: GarmentStyle[];
  style?: GarmentStyle;
  season: GarmentSeason;
  notes?: string;
  imageUrl: string;
  originalImageUrl?: string;
  cropRange?: VerticalCropRange;
  createdAt: string;
  updatedAt: string;
}

export interface GarmentDraftInput {
  name: string;
  category: GarmentCategory;
  primaryColor: string;
  garmentType: string;
  fit?: string;
  styles: GarmentStyle[];
  style?: GarmentStyle;
  season: GarmentSeason;
  notes?: string;
  imageUrl: string;
  originalImageUrl?: string;
  cropRange?: VerticalCropRange;
}

export type RecognizableCategory = GarmentCategory | '待確認';

/** Normalized 2D bounding box in 0..1000 coordinates: [ymin, xmin, ymax, xmax] */
export type NormalizedBoundingBox = [number, number, number, number];

export interface RecognizedGarmentResult {
  found: boolean;
  targetCategory: RecognitionTarget;
  detectedCategory?: string;
  notFoundReason?: string;
  ignoredItems?: string[];
  name: string;
  category: GarmentCategory;
  primaryColor: string;
  garmentType: string;
  fit: string;
  styles: GarmentStyle[];
  season: GarmentSeason;
  description: string;
  box2d: NormalizedBoundingBox | null;
}

export interface DetectedGarmentCandidate {
  tempId: string;
  name: string;
  category: RecognizableCategory;
  categoryUncertain: boolean;
  primaryColor: string;
  garmentType: string;
  fit?: string;
  styles: GarmentStyle[];
  season: GarmentSeason;
  description: string;
  positionLabel: string;
  box2d: NormalizedBoundingBox | null;
}

export interface MultiGarmentRecognitionResponse {
  summary: string;
  items: DetectedGarmentCandidate[];
}

export interface OutfitRecommendRequest {
  occasion?: string;
  styles?: string[];
  style?: string;
  preferredColors?: string[];
  preferredColor?: string;
  customDescription?: string;
}

export interface OutfitRecommendation {
  title: string;
  itemIds: string[];
  styleJudgment?: string;
  reason: string;
  conditionMatch?: string;
  mixMatchNote?: string;
  stylingTip: string;
  isAlternative?: boolean;
}

export interface OutfitRecommendationResponse {
  isSufficient: boolean;
  insufficientReason?: string;
  styleNotice?: string;
  outfits: OutfitRecommendation[];
}

export interface ColorHarmonyRecommendation {
  paletteName: string;
  colors: string[];
  itemIds: string[];
  harmonyReason: string;
  wearingOccasion: string;
}

export interface ColorMatchResponse {
  isPossible: boolean;
  message?: string;
  combinations: ColorHarmonyRecommendation[];
}

export interface WardrobeAnalysisResponse {
  summary: string;
  strengths: string[];
  gaps: string[];
  shoppingSuggestions: {
    itemName: string;
    category: GarmentCategory;
    suggestedColor: string;
    reason: string;
  }[];
}

export const GARMENT_CATEGORIES: GarmentCategory[] = [
  '上衣',
  '褲子',
  '裙子',
  '外套',
  '洋裝',
  '鞋子',
  '包包',
  '配件',
];

export const RECOGNITION_TARGETS: RecognitionTarget[] = [
  '上衣',
  '褲子',
  '裙子',
  '外套',
  '洋裝',
  '鞋子',
  '包包',
  '帽子',
  '配件',
  '自動辨識全部物件',
];

export const GARMENT_STYLES: GarmentStyle[] = [
  '韓系',
  '日系',
  '簡約',
  '休閒',
  '街頭',
  '復古',
  '甜美',
  'Y2K',
  '美式',
  'Clean Fit',
  '正式',
  '溫柔',
];

export const GARMENT_SEASONS: GarmentSeason[] = [
  '四季皆宜',
  '春季',
  '夏季',
  '秋季',
  '冬季',
  '春夏',
  '秋冬',
  '四季',
];

export const GARMENT_TYPES_DEFAULT: string[] = [
  '短版',
  '寬鬆',
  '合身',
  '喇叭褲',
  '直筒褲',
  '寬版西裝褲',
  '亞麻襯衫',
  '圓領針織毛衣',
  'A 字中長裙',
  '連身洋裝',
  '風衣外套',
  '樂福鞋',
  '休閒球鞋',
  '斜背包',
];

export const COLOR_SWATCHES: { name: string; hex: string; border?: boolean }[] = [
  { name: '米白色', hex: '#F3EFE6', border: true },
  { name: '奶油杏', hex: '#E6D6BE', border: true },
  { name: '純白色', hex: '#FFFFFF', border: true },
  { name: '白色', hex: '#FAF9F6', border: true },
  { name: '淺灰色', hex: '#D4D2CE', border: true },
  { name: '灰色', hex: '#9A9895' },
  { name: '深灰色', hex: '#4B4B4D' },
  { name: '黑色', hex: '#1F1E1D' },
  { name: '奶茶色', hex: '#CBB299' },
  { name: '駝棕色', hex: '#B68F66' },
  { name: '深棕色', hex: '#634736' },
  { name: '牛仔藍', hex: '#5D7A99' },
  { name: '海軍藍', hex: '#28364A' },
  { name: '霧霾藍', hex: '#94A6B8' },
  { name: '鼠尾草綠', hex: '#8F9E8B' },
  { name: '酒紅色', hex: '#75333A' },
  { name: '柔粉色', hex: '#DEC2C0', border: true },
];

export const DEFAULT_CUSTOM_FIELD_OPTIONS: CustomFieldOptions = {
  category: [],
  style: [],
  primaryColor: [],
  season: [],
  garmentType: [],
};

export const OCCASION_OPTIONS = [
  '日常出門',
  '朋友散步',
  '逛街購物',
  '校園上課',
  '朋友聚餐',
  '約會',
  '週末咖啡廳',
  '正式場合',
];
