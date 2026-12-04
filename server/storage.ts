import fs from 'fs';
import path from 'path';
import {
  COLOR_SWATCHES,
  DEFAULT_CUSTOM_FIELD_OPTIONS,
  GARMENT_CATEGORIES,
  GARMENT_SEASONS,
  GARMENT_STYLES,
  GARMENT_TYPES_DEFAULT,
} from '../src/types/wardrobe.ts';
import type {
  CustomFieldOptions,
  CustomizableFieldKey,
  GarmentDraftInput,
  WardrobeItem,
} from '../src/types/wardrobe.ts';
import {
  generateUniqueGarmentId,
  normalizeCropRange,
  normalizeStyleList,
  validateGarmentInput,
} from '../src/utils/wardrobeLogic.ts';

const ROOT_DIR = import.meta.dirname
  ? path.resolve(import.meta.dirname, '..')
  : process.cwd();
const REPO_DATA_DIR = path.resolve(ROOT_DIR, 'data');

function resolveWritableDataDir(): string {
  try {
    if (!fs.existsSync(REPO_DATA_DIR)) {
      fs.mkdirSync(REPO_DATA_DIR, { recursive: true });
    }
    fs.accessSync(REPO_DATA_DIR, fs.constants.W_OK);
    return REPO_DATA_DIR;
  } catch {
    const tmpDataDir = path.resolve('/tmp', 'wardrobe-data');
    if (!fs.existsSync(tmpDataDir)) {
      fs.mkdirSync(tmpDataDir, { recursive: true });
    }
    if (fs.existsSync(REPO_DATA_DIR)) {
      try {
        fs.cpSync(REPO_DATA_DIR, tmpDataDir, { recursive: true, force: false });
      } catch {
        // Ignore seed copy failures
      }
    }
    return tmpDataDir;
  }
}

const DATA_DIR = resolveWritableDataDir();
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const WARDROBE_FILE = path.join(DATA_DIR, 'wardrobe.json');
const CUSTOM_OPTIONS_FILE = path.join(DATA_DIR, 'custom-options.json');

export const STARTER_WARDROBE: WardrobeItem[] = [
  {
    id: 'WRD-1001',
    name: '寬鬆亞麻短袖襯衫',
    category: '上衣',
    primaryColor: '米白色',
    garmentType: '亞麻短袖襯衫',
    styles: ['韓系', '休閒'],
    season: '春夏',
    notes: '透氣親膚亞麻材質，適合單穿或作為微寬鬆外搭。',
    imageUrl: '/src/assets/images/garment_ivory_linen_shirt_1795139898528.jpg',
    createdAt: '2026-11-12T09:00:00.000Z',
    updatedAt: '2026-11-12T09:00:00.000Z',
  },
  {
    id: 'WRD-1002',
    name: '喀什米爾圓領針織衫',
    category: '上衣',
    primaryColor: '深灰色',
    garmentType: '圓領針織毛衣',
    styles: ['簡約', 'Clean Fit'],
    season: '秋冬',
    notes: '細緻柔順針織面料，單穿俐落，疊穿襯衫領口更有層次。',
    imageUrl: '/src/assets/images/garment_charcoal_knit_sweater_1795139898227.jpg',
    createdAt: '2026-11-13T10:30:00.000Z',
    updatedAt: '2026-11-13T10:30:00.000Z',
  },
  {
    id: 'WRD-1003',
    name: '雙摺寬版西裝長褲',
    category: '褲子',
    primaryColor: '奶油杏',
    garmentType: '高腰西裝寬褲',
    styles: ['韓系', '簡約'],
    season: '四季',
    notes: '垂墜感佳的雙打摺剪裁，修飾腿部線條且極易搭配。',
    imageUrl: '/src/assets/images/garment_beige_wide_trousers_1795139898369.jpg',
    createdAt: '2026-11-14T11:15:00.000Z',
    updatedAt: '2026-11-14T11:15:00.000Z',
  },
  {
    id: 'WRD-1004',
    name: '光澤緞面 A 字中長裙',
    category: '裙子',
    primaryColor: '米白色',
    garmentType: '緞面 A 字長裙',
    styles: ['溫柔', '韓系'],
    season: '四季',
    notes: '柔和珍珠微光澤裙身，適合約會、聚餐或優雅通勤穿搭。',
    imageUrl: '/src/assets/images/garment_cream_midi_skirt_1795139898835.jpg',
    createdAt: '2026-11-15T14:20:00.000Z',
    updatedAt: '2026-11-15T14:20:00.000Z',
  },
  {
    id: 'WRD-1005',
    name: '經典駝色羊毛風衣外套',
    category: '外套',
    primaryColor: '駝棕色',
    garmentType: '雙排釦長版風衣',
    styles: ['正式', '韓系'],
    season: '秋冬',
    notes: '附同色腰帶，披上即展現韓劇感俐落氣場。',
    imageUrl: '/src/assets/images/garment_camel_trench_coat_1795139897666.jpg',
    createdAt: '2026-11-16T16:40:00.000Z',
    updatedAt: '2026-11-16T16:40:00.000Z',
  },
  {
    id: 'WRD-1006',
    name: '極簡小牛皮便士樂福鞋',
    category: '鞋子',
    primaryColor: '黑色',
    garmentType: '皮革樂福鞋',
    styles: ['簡約', '正式'],
    season: '四季',
    notes: '低調霧面牛皮鞋身，搭配西裝褲與長裙皆能收斂整體造型。',
    imageUrl: '/src/assets/images/garment_black_leather_loafers_1795139897881.jpg',
    createdAt: '2026-11-17T08:45:00.000Z',
    updatedAt: '2026-11-17T08:45:00.000Z',
  },
];

function ensureStorageReady(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  if (!fs.existsSync(WARDROBE_FILE)) {
    fs.writeFileSync(WARDROBE_FILE, JSON.stringify(STARTER_WARDROBE, null, 2), 'utf-8');
  }
  if (!fs.existsSync(CUSTOM_OPTIONS_FILE)) {
    fs.writeFileSync(
      CUSTOM_OPTIONS_FILE,
      JSON.stringify(DEFAULT_CUSTOM_FIELD_OPTIONS, null, 2),
      'utf-8'
    );
  }
}

const DEFAULT_SETS: Record<CustomizableFieldKey, Set<string>> = {
  category: new Set(GARMENT_CATEGORIES),
  style: new Set(GARMENT_STYLES),
  primaryColor: new Set(COLOR_SWATCHES.map((c) => c.name)),
  season: new Set(GARMENT_SEASONS),
  garmentType: new Set(GARMENT_TYPES_DEFAULT),
};

export function readCustomFieldOptions(): CustomFieldOptions {
  ensureStorageReady();
  try {
    const raw = fs.readFileSync(CUSTOM_OPTIONS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<CustomFieldOptions>;
    const normalizeList = (arr: unknown): string[] =>
      Array.isArray(arr)
        ? Array.from(
            new Set(
              arr
                .map((v) => String(v ?? '').trim())
                .filter((v) => v.length > 0 && v !== '待確認')
            )
          )
        : [];
    return {
      category: normalizeList(parsed.category),
      style: normalizeList(parsed.style),
      primaryColor: normalizeList(parsed.primaryColor),
      season: normalizeList(parsed.season),
      garmentType: normalizeList(parsed.garmentType),
    };
  } catch {
    return {
      category: [],
      style: [],
      primaryColor: [],
      season: [],
      garmentType: [],
    };
  }
}

function writeCustomFieldOptions(options: CustomFieldOptions): void {
  ensureStorageReady();
  fs.writeFileSync(CUSTOM_OPTIONS_FILE, JSON.stringify(options, null, 2), 'utf-8');
}

export function addCustomFieldOption(
  field: CustomizableFieldKey,
  value: string
): CustomFieldOptions {
  const trimmed = value.trim();
  if (!trimmed || trimmed === '待確認') {
    throw new Error('請輸入有效的自訂選項名稱');
  }
  const current = readCustomFieldOptions();
  if (!DEFAULT_SETS[field].has(trimmed) && !current[field].includes(trimmed)) {
    current[field] = [...current[field], trimmed];
    writeCustomFieldOptions(current);
  }
  return current;
}

function ensureCustomOptionsRecorded(
  entries: Array<{
    category?: string;
    styles?: string[];
    style?: string;
    primaryColor?: string;
    season?: string;
    garmentType?: string;
  }>
): void {
  const current = readCustomFieldOptions();
  let changed = false;
  const scalarFields: Array<Exclude<CustomizableFieldKey, 'style'>> = [
    'category',
    'primaryColor',
    'season',
    'garmentType',
  ];
  for (const entry of entries) {
    for (const field of scalarFields) {
      const val = String(entry[field] ?? '').trim();
      if (
        val &&
        val !== '待確認' &&
        !DEFAULT_SETS[field].has(val) &&
        !current[field].includes(val)
      ) {
        current[field] = [...current[field], val];
        changed = true;
      }
    }
    for (const st of normalizeStyleList(entry.styles, entry.style)) {
      if (!DEFAULT_SETS.style.has(st) && !current.style.includes(st)) {
        current.style = [...current.style, st];
        changed = true;
      }
    }
  }
  if (changed) {
    writeCustomFieldOptions(current);
  }
}

function saveDataUrlImageIfNeeded(imageUrl: string, id: string): string {
  const match = /^data:(image\/(jpeg|jpg|png|webp|gif|bmp|avif));base64,(.+)$/i.exec(imageUrl.trim());
  if (!match) {
    return imageUrl;
  }
  ensureStorageReady();
  const extRaw = match[2].toLowerCase();
  const ext = extRaw === 'jpeg' ? 'jpg' : extRaw;
  const base64Data = match[3];
  const fileName = `${id}-${Date.now()}.${ext}`;
  const filePath = path.join(UPLOADS_DIR, fileName);
  fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));
  return `/uploads/${fileName}`;
}

function removeUploadedFileIfOwned(imageUrl: string | undefined): void {
  if (!imageUrl || !imageUrl.startsWith('/uploads/')) return;
  const fileName = path.basename(imageUrl);
  const filePath = path.join(UPLOADS_DIR, fileName);
  if (fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // Ignore cleanup errors
    }
  }
}

export function normalizeStoredWardrobeItem(raw: unknown): WardrobeItem {
  const obj = (raw ?? {}) as Partial<WardrobeItem> & { style?: string };
  const styles = normalizeStyleList(obj.styles, obj.style);
  const { style: _legacyStyle, ...rest } = obj;
  return {
    ...(rest as Omit<WardrobeItem, 'styles' | 'style'>),
    styles: styles.length > 0 ? styles : ['簡約'],
    cropRange: obj.cropRange ? normalizeCropRange(obj.cropRange) : undefined,
  };
}

export function readWardrobeItems(): WardrobeItem[] {
  ensureStorageReady();
  try {
    const raw = fs.readFileSync(WARDROBE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map((item) => normalizeStoredWardrobeItem(item))
      : [];
  } catch {
    return [];
  }
}

function writeWardrobeItems(items: WardrobeItem[]): void {
  ensureStorageReady();
  fs.writeFileSync(WARDROBE_FILE, JSON.stringify(items, null, 2), 'utf-8');
}

export function createWardrobeItem(input: GarmentDraftInput): WardrobeItem {
  const errors = validateGarmentInput(input);
  if (errors.length > 0) {
    throw new Error(errors.join('、'));
  }

  const items = readWardrobeItems();
  const id = generateUniqueGarmentId(items.map((i) => i.id));
  const now = new Date().toISOString();
  const persistedImageUrl = saveDataUrlImageIfNeeded(input.imageUrl, id);
  let persistedOriginalUrl: string | undefined;
  if (input.originalImageUrl && input.originalImageUrl.trim()) {
    if (input.originalImageUrl.trim() === input.imageUrl.trim()) {
      persistedOriginalUrl = persistedImageUrl;
    } else {
      persistedOriginalUrl = saveDataUrlImageIfNeeded(
        input.originalImageUrl,
        `${id}-orig`
      );
    }
  }

  const normalizedStyles = normalizeStyleList(input.styles, input.style);
  const newItem: WardrobeItem = {
    id,
    name: input.name.trim(),
    category: input.category,
    primaryColor: input.primaryColor.trim(),
    garmentType: input.garmentType.trim(),
    fit: input.fit?.trim() || undefined,
    styles: normalizedStyles,
    season: input.season || '四季皆宜',
    notes: input.notes?.trim() ?? '',
    imageUrl: persistedImageUrl,
    originalImageUrl: persistedOriginalUrl,
    cropRange: input.cropRange ? normalizeCropRange(input.cropRange) : undefined,
    createdAt: now,
    updatedAt: now,
  };

  const next = [newItem, ...items];
  writeWardrobeItems(next);
  ensureCustomOptionsRecorded([newItem]);
  return newItem;
}

export function updateWardrobeItem(
  id: string,
  patch: Partial<GarmentDraftInput>
): WardrobeItem | null {
  const items = readWardrobeItems();
  const idx = items.findIndex((i) => i.id === id);
  if (idx === -1) return null;

  const existing = items[idx];
  const mergedStyles =
    patch.styles !== undefined || patch.style !== undefined
      ? normalizeStyleList(patch.styles, patch.style)
      : existing.styles;

  const merged: GarmentDraftInput = {
    name: patch.name ?? existing.name,
    category: patch.category ?? existing.category,
    primaryColor: patch.primaryColor ?? existing.primaryColor,
    garmentType: patch.garmentType ?? existing.garmentType,
    fit: patch.fit !== undefined ? patch.fit : existing.fit,
    styles: mergedStyles,
    season: patch.season ?? existing.season,
    notes: patch.notes !== undefined ? patch.notes : existing.notes,
    imageUrl: patch.imageUrl ?? existing.imageUrl,
    originalImageUrl:
      patch.originalImageUrl !== undefined
        ? patch.originalImageUrl
        : existing.originalImageUrl,
  };

  const errors = validateGarmentInput(merged);
  if (errors.length > 0) {
    throw new Error(errors.join('、'));
  }

  let nextImageUrl = merged.imageUrl;
  if (merged.imageUrl.startsWith('data:image/')) {
    nextImageUrl = saveDataUrlImageIfNeeded(merged.imageUrl, id);
    if (
      existing.imageUrl !== nextImageUrl &&
      existing.imageUrl !== existing.originalImageUrl
    ) {
      removeUploadedFileIfOwned(existing.imageUrl);
    }
  }

  let nextOriginalUrl = merged.originalImageUrl;
  if (nextOriginalUrl && nextOriginalUrl.startsWith('data:image/')) {
    nextOriginalUrl = saveDataUrlImageIfNeeded(nextOriginalUrl, `${id}-orig`);
    if (existing.originalImageUrl && existing.originalImageUrl !== nextOriginalUrl) {
      removeUploadedFileIfOwned(existing.originalImageUrl);
    }
  }

  const updated: WardrobeItem = {
    ...existing,
    name: merged.name.trim(),
    category: merged.category,
    primaryColor: merged.primaryColor.trim(),
    garmentType: merged.garmentType.trim(),
    fit: merged.fit?.trim() || undefined,
    styles: merged.styles,
    season: merged.season,
    notes: merged.notes?.trim() ?? '',
    imageUrl: nextImageUrl,
    originalImageUrl: nextOriginalUrl,
    cropRange:
      patch.cropRange !== undefined
        ? patch.cropRange
          ? normalizeCropRange(patch.cropRange)
          : undefined
        : existing.cropRange,
    updatedAt: new Date().toISOString(),
  };

  items[idx] = updated;
  writeWardrobeItems(items);
  ensureCustomOptionsRecorded([updated]);
  return updated;
}

export function deleteWardrobeItem(id: string): boolean {
  const items = readWardrobeItems();
  const target = items.find((i) => i.id === id);
  if (!target) return false;
  const next = items.filter((i) => i.id !== id);
  writeWardrobeItems(next);
  removeUploadedFileIfOwned(target.imageUrl);
  if (target.originalImageUrl && target.originalImageUrl !== target.imageUrl) {
    removeUploadedFileIfOwned(target.originalImageUrl);
  }
  return true;
}

export function restoreStarterWardrobe(): WardrobeItem[] {
  const existing = readWardrobeItems();
  const existingIds = new Set(existing.map((i) => i.id));
  const toAppend = STARTER_WARDROBE.filter((item) => !existingIds.has(item.id));
  const merged = [...existing, ...toAppend];
  writeWardrobeItems(merged);
  return merged;
}

export function createWardrobeItemsBatch(
  inputs: GarmentDraftInput[]
): WardrobeItem[] {
  if (!Array.isArray(inputs) || inputs.length === 0) {
    throw new Error('請至少提供一件衣物資料');
  }
  const allErrors: string[] = [];
  inputs.forEach((input, idx) => {
    const errs = validateGarmentInput(input);
    if (errs.length > 0) {
      allErrors.push(`第 ${idx + 1} 項：${errs.join('、')}`);
    }
  });
  if (allErrors.length > 0) {
    throw new Error(allErrors.join('；'));
  }

  const existing = readWardrobeItems();
  const usedIds = existing.map((i) => i.id);
  const created: WardrobeItem[] = [];
  const now = new Date().toISOString();

  for (const input of inputs) {
    const id = generateUniqueGarmentId([...usedIds, ...created.map((c) => c.id)]);
    const persistedImageUrl = saveDataUrlImageIfNeeded(input.imageUrl, id);
    let persistedOriginalUrl: string | undefined;
    if (input.originalImageUrl && input.originalImageUrl.trim()) {
      if (input.originalImageUrl.trim() === input.imageUrl.trim()) {
        persistedOriginalUrl = persistedImageUrl;
      } else {
        persistedOriginalUrl = saveDataUrlImageIfNeeded(
          input.originalImageUrl,
          `${id}-orig`
        );
      }
    }
    created.push({
      id,
      name: input.name.trim(),
      category: input.category,
      primaryColor: input.primaryColor.trim(),
      garmentType: input.garmentType.trim(),
      fit: input.fit?.trim() || undefined,
      styles: normalizeStyleList(input.styles, input.style),
      season: input.season || '四季皆宜',
      notes: input.notes?.trim() ?? '',
      imageUrl: persistedImageUrl,
      originalImageUrl: persistedOriginalUrl,
      cropRange: input.cropRange ? normalizeCropRange(input.cropRange) : undefined,
      createdAt: now,
      updatedAt: now,
    });
  }

  const next = [...created.slice().reverse(), ...existing];
  writeWardrobeItems(next);
  ensureCustomOptionsRecorded(created);
  return created;
}
