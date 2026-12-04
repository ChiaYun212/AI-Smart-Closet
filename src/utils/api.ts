import {
  ColorMatchResponse,
  CustomFieldOptions,
  CustomizableFieldKey,
  GarmentDraftInput,
  MultiGarmentRecognitionResponse,
  OutfitRecommendationResponse,
  OutfitRecommendRequest,
  RecognizedGarmentResult,
  WardrobeAnalysisResponse,
  WardrobeItem,
} from '../types/wardrobe';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 90_000);
  try {
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      signal: init?.signal ?? controller.signal,
      ...init,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload?.error || `請求失敗 (${response.status})`);
    }
    return payload as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('連線逾時，AI 處理時間過長，請稍後再試一次。');
    }
    if (err instanceof TypeError) {
      throw new Error('無法連線至後端伺服器，請確認網路或服務狀態後重試。');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchWardrobe(): Promise<WardrobeItem[]> {
  const data = await requestJson<{ items: WardrobeItem[] }>('/api/wardrobe');
  return data.items;
}

export async function addWardrobeItemApi(
  input: GarmentDraftInput
): Promise<WardrobeItem> {
  const data = await requestJson<{ item: WardrobeItem }>('/api/wardrobe', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.item;
}

export async function addWardrobeBatchApi(
  items: GarmentDraftInput[]
): Promise<WardrobeItem[]> {
  const data = await requestJson<{ items: WardrobeItem[] }>(
    '/api/wardrobe/batch',
    {
      method: 'POST',
      body: JSON.stringify({ items }),
    }
  );
  return data.items;
}

export async function updateWardrobeItemApi(
  id: string,
  patch: Partial<GarmentDraftInput>
): Promise<WardrobeItem> {
  const data = await requestJson<{ item: WardrobeItem }>(
    `/api/wardrobe/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(patch),
    }
  );
  return data.item;
}

export async function deleteWardrobeItemApi(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/wardrobe/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function restoreStarterWardrobeApi(): Promise<WardrobeItem[]> {
  const data = await requestJson<{ items: WardrobeItem[] }>(
    '/api/wardrobe/restore-starter',
    { method: 'POST' }
  );
  return data.items;
}

export async function fetchCustomOptionsApi(): Promise<CustomFieldOptions> {
  const data = await requestJson<{ options: CustomFieldOptions }>('/api/options');
  return data.options;
}

export async function addCustomOptionApi(
  field: CustomizableFieldKey,
  value: string
): Promise<CustomFieldOptions> {
  const data = await requestJson<{ options: CustomFieldOptions }>('/api/options', {
    method: 'POST',
    body: JSON.stringify({ field, value }),
  });
  return data.options;
}

export async function analyzeGarmentApi(
  imageBase64: string,
  mimeType: string
): Promise<RecognizedGarmentResult> {
  const data = await requestJson<{ result: RecognizedGarmentResult }>(
    '/api/ai/analyze-garment',
    {
      method: 'POST',
      body: JSON.stringify({ imageBase64, mimeType }),
    }
  );
  return data.result;
}

export async function analyzeAutoGarmentsApi(
  imageBase64: string,
  mimeType: string
): Promise<MultiGarmentRecognitionResponse> {
  const data = await requestJson<{ result: MultiGarmentRecognitionResponse }>(
    '/api/ai/analyze-auto',
    {
      method: 'POST',
      body: JSON.stringify({ imageBase64, mimeType }),
    }
  );
  return data.result;
}

export async function analyzeMultiGarmentsApi(
  imageBase64: string,
  mimeType: string
): Promise<MultiGarmentRecognitionResponse> {
  const data = await requestJson<{ result: MultiGarmentRecognitionResponse }>(
    '/api/ai/analyze-multi-garments',
    {
      method: 'POST',
      body: JSON.stringify({ imageBase64, mimeType }),
    }
  );
  return data.result;
}

export async function recommendOutfitsApi(
  params: OutfitRecommendRequest
): Promise<OutfitRecommendationResponse> {
  const data = await requestJson<{ result: OutfitRecommendationResponse }>(
    '/api/ai/recommend-outfits',
    {
      method: 'POST',
      body: JSON.stringify(params),
    }
  );
  return data.result;
}

export async function colorMatchApi(
  primaryColor: string
): Promise<ColorMatchResponse> {
  const data = await requestJson<{ result: ColorMatchResponse }>(
    '/api/ai/color-match',
    {
      method: 'POST',
      body: JSON.stringify({ primaryColor }),
    }
  );
  return data.result;
}

export async function analyzeWardrobeApi(): Promise<WardrobeAnalysisResponse> {
  const data = await requestJson<{ result: WardrobeAnalysisResponse }>(
    '/api/ai/analyze-wardrobe',
    { method: 'POST' }
  );
  return data.result;
}
