import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  GARMENT_CATEGORIES,
  GARMENT_SEASONS,
  GARMENT_STYLES,
} from '../src/types/wardrobe.ts';
import type {
  ColorMatchResponse,
  DetectedGarmentCandidate,
  GarmentCategory,
  GarmentSeason,
  GarmentStyle,
  MultiGarmentRecognitionResponse,
  OutfitRecommendationResponse,
  OutfitRecommendRequest,
  RecognizableCategory,
  RecognizedGarmentResult,
  WardrobeAnalysisResponse,
  WardrobeItem,
} from '../src/types/wardrobe.ts';
import {
  assessWardrobeForRequest,
  computeWardrobeStats,
  deduplicateDetectedObjects,
  getItemStyles,
  hasMinimumOutfitPieces,
  isCompleteOutfitPieces,
  normalizeBoundingBox,
  normalizePreferenceList,
  normalizeStyleList,
  sanitizeColorCombinations,
  sanitizeRecommendedOutfits,
} from '../src/utils/wardrobeLogic.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      '尚未設定有效的 GEMINI_API_KEY，請確認環境變數設定後再使用 AI 功能。'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTimeoutError(err: unknown): boolean {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    name === 'TimeoutError' ||
    name === 'AbortError' ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('aborted') ||
    msg.toLowerCase().includes('timeout')
  );
}

function isRetryableGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    isTimeoutError(err) ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('"code":429') ||
    msg.includes('"code":503') ||
    msg.includes('"code":500') ||
    /\b(429|503|502|504)\b/.test(msg) ||
    msg.includes('ECONNRESET') ||
    msg.includes('fetch failed')
  );
}

function isQuotaExceededError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('"code":429') ||
    /\b429\b/.test(msg)
  );
}

function isServiceUnavailableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('"code":503') ||
    /\b503\b/.test(msg)
  );
}

function formatGeminiError(err: unknown): Error {
  if (isQuotaExceededError(err)) {
    return new Error(
      'Gemini API 目前已達免費方案每日呼叫上限（429），請稍後再試，或於設定面板切換已啟用計費的 API 金鑰。'
    );
  }
  if (isServiceUnavailableError(err)) {
    return new Error(
      'Gemini AI 服務目前正值尖峰高負載（503 暫時無法連線），請稍候幾秒後再點擊重試。'
    );
  }
  if (isTimeoutError(err)) {
    return new Error(
      'AI 回應時間過長（連線逾時），請點擊重試再試一次。'
    );
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return new Error(
      'Gemini API 金鑰權限不足或無效，請於 Settings > Secrets 確認您的 API 金鑰設定。'
    );
  }
  if (msg.startsWith('{') && msg.includes('"error"')) {
    try {
      const parsed = JSON.parse(msg);
      const innerMsg = parsed?.error?.message;
      if (typeof innerMsg === 'string' && innerMsg.trim()) {
        return new Error(`AI 服務暫時異常：${innerMsg}`);
      }
    } catch {
      // fall through
    }
  }
  return err instanceof Error ? err : new Error(msg || 'AI 服務暫時無法使用');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callModelWithRetry(
  ai: GoogleGenAI,
  model: string,
  params: Omit<Parameters<typeof ai.models.generateContent>[0], 'model'>,
  maxAttempts: number,
  perAttemptTimeoutMs = 18_000
) {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          const timeoutErr = new Error(`Gemini request timeout after ${perAttemptTimeoutMs}ms`);
          timeoutErr.name = 'TimeoutError';
          reject(timeoutErr);
        }, perAttemptTimeoutMs);
      });

      const generatePromise = ai.models.generateContent({
        model,
        ...params,
        config: {
          ...(params.config ?? {}),
          httpOptions: {
            ...(params.config?.httpOptions ?? {}),
            timeout: perAttemptTimeoutMs,
          },
          abortSignal: controller.signal,
        },
      });

      // Prevent unhandled rejection if aborted request settles after timeoutPromise wins
      generatePromise.catch(() => {});

      return await Promise.race([generatePromise, timeoutPromise]);
    } catch (err) {
      lastErr = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[Gemini] model=${model} attempt=${attempt}/${maxAttempts} failed:`,
        errMsg.slice(0, 220)
      );
      // 429 daily quota errors or timeouts won't benefit from staying on primary model
      if (isQuotaExceededError(err) || isTimeoutError(err)) {
        throw err;
      }
      if (!isRetryableGeminiError(err) || attempt === maxAttempts) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 350);
      await sleep(Math.min(2000, 600 * attempt) + jitter);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastErr;
}

function extractStatusCode(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const match = /"code"\s*:\s*(\d{3})/.exec(msg);
  if (match) return match[1];
  if (msg.includes('RESOURCE_EXHAUSTED')) return '429';
  if (msg.includes('UNAVAILABLE')) return '503';
  if (msg.includes('NOT_FOUND')) return '404';
  if (msg.includes('INVALID_ARGUMENT')) return '400';
  return 'ERR';
}

async function generateContentWithFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<typeof ai.models.generateContent>[0], 'model'>
) {
  try {
    return await callModelWithRetry(ai, 'gemini-4-hydrogen', params, 2, 18_000);
  } catch (primaryErr) {
    const primaryCode = extractStatusCode(primaryErr);
    if (!isRetryableGeminiError(primaryErr)) {
      throw formatGeminiError(primaryErr);
    }
    console.warn(
      '[Gemini] Switching to fallback model gemini-3.1-flash-lite:',
      primaryErr instanceof Error ? primaryErr.message.slice(0, 180) : primaryErr
    );
    // For fallback model gemini-3.1-flash-lite, drop thinkingConfig so high-demand spikes resolve faster
    const fallbackConfig = params.config
      ? (() => {
          const { thinkingConfig: _omit, ...rest } = params.config;
          return rest;
        })()
      : undefined;
    const fallbackParams = fallbackConfig
      ? { ...params, config: fallbackConfig }
      : params;
    try {
      return await callModelWithRetry(
        ai,
        'gemini-3.1-flash-lite',
        fallbackParams,
        2,
        18_000
      );
    } catch (fallbackErr) {
      const fallbackCode = extractStatusCode(fallbackErr);
      if (primaryCode === '429' && fallbackCode === '503') {
        throw new Error(
          'Gemini 主要模型今日免費額度已達上限（429），備援模型目前正值高負載尖峰（503），請稍候幾秒後點擊「重新嘗試」，或於 Settings > Secrets 檢查 API 金鑰額度。'
        );
      }
      throw formatGeminiError(fallbackErr);
    }
  }
}

function parseGeminiJson<T>(rawText: string | undefined, fallbackValue: T): T {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return fallbackValue;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new Error('AI 回傳格式異常，請重新點擊一次按鈕再試。');
  }
}

function normalizeCategory(raw: string): GarmentCategory {
  if (GARMENT_CATEGORIES.includes(raw as GarmentCategory)) {
    return raw as GarmentCategory;
  }
  if (raw.includes('洋裝') || raw.includes('連身')) return '洋裝';
  if (raw.includes('褲')) return '褲子';
  if (raw.includes('裙')) return '裙子';
  if (raw.includes('外套') || raw.includes('大衣') || raw.includes('夾克')) return '外套';
  if (raw.includes('鞋') || raw.includes('靴')) return '鞋子';
  if (raw.includes('包')) return '包包';
  if (raw.includes('帽') || raw.includes('飾')) return '配件';
  return '上衣';
}

function normalizeStyle(raw: string): GarmentStyle {
  const trimmed = raw.trim();
  if (GARMENT_STYLES.includes(trimmed as GarmentStyle)) {
    return trimmed as GarmentStyle;
  }
  if (trimmed.includes('韓')) return '韓系';
  if (trimmed.includes('日')) return '日系';
  if (trimmed.includes('復古')) return '復古';
  if (trimmed.toUpperCase().includes('Y2K')) return 'Y2K';
  if (trimmed.includes('美式')) return '美式';
  if (trimmed.toLowerCase().includes('clean')) return 'Clean Fit';
  if (trimmed.includes('休閒')) return '休閒';
  if (trimmed.includes('街頭')) return '街頭';
  if (trimmed.includes('正式')) return '正式';
  if (trimmed.includes('溫柔') || trimmed.includes('優雅')) return '溫柔';
  if (trimmed.includes('簡約') || trimmed.includes('極簡')) return '簡約';
  return trimmed || '簡約';
}

function normalizeStyles(rawStyles: unknown, legacyStyle?: unknown): GarmentStyle[] {
  const parsed = normalizeStyleList(rawStyles, legacyStyle).map((s) => normalizeStyle(s));
  const deduped = Array.from(new Set(parsed.filter(Boolean)));
  return deduped.length > 0 ? deduped : ['簡約'];
}

function normalizeSeason(raw: string): GarmentSeason {
  if (GARMENT_SEASONS.includes(raw as GarmentSeason)) {
    return raw as GarmentSeason;
  }
  if (raw.includes('夏') && raw.includes('春')) return '春夏';
  if (raw.includes('冬') && raw.includes('秋')) return '秋冬';
  if (raw.includes('春')) return '春季';
  if (raw.includes('夏')) return '夏季';
  if (raw.includes('秋')) return '秋季';
  if (raw.includes('冬')) return '冬季';
  return raw.trim() || '四季';
}

export async function analyzeGarmentImage(
  imageBase64: string,
  mimeType: string
): Promise<RecognizedGarmentResult> {
  const ai = getAiClient();
  const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');

  const prompt = `請你以專業韓系服飾造型師與服裝編輯的角度，仔細辨識這張照片中的主要單品服飾或鞋包配件，並用繁體中文回傳結構化分析結果。
欄位規定：
1. name: 簡潔有質感的繁體中文單品名稱（例如「微寬鬆米白亞麻襯衫」、「高腰雙摺奶油西裝褲」）。
2. category: 建議從以下八類擇一：「上衣」、「褲子」、「裙子」、「外套」、「洋裝」、「鞋子」、「包包」、「配件」。
3. primaryColor: 最主要顏色（例如「米白色」、「奶油杏」、「白色」、「灰色」、「深灰色」、「黑色」、「奶茶色」、「駝棕色」、「牛仔藍」、「灰紫色」等精準中文色彩名稱）。
4. garmentType: 具體款式名稱（例如「亞麻襯衫」、「短版針織衫」、「寬版西裝褲」、「喇叭褲」、「直筒褲」、「A字中長裙」、「風衣外套」、「樂福鞋」）。
5. styles: 陣列，建議 1 至 3 個這件衣物適合的風格定位（例如 ["簡約", "休閒", "韓系"]，可參考「韓系」、「日系」、「簡約」、「休閒」、「街頭」、「復古」、「Y2K」、「美式」、「Clean Fit」、「正式」、「溫柔」）。
6. season: 建議從「四季皆宜」、「春季」、「夏季」、「秋季」、「冬季」、「春夏」、「秋冬」擇一。
7. description: 一到兩句精準的材質、剪裁與搭配觀察（繁體中文）。`;

  const response = await generateContentWithFallback(ai, {
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: mimeType || 'image/jpeg',
            data: cleanBase64,
          },
        },
        { text: prompt },
      ],
    },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        '你是專業的服飾圖像辨識與時尚編目系統，只輸出符合 JSON Schema 的繁體中文分析結果。',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          category: { type: Type.STRING },
          primaryColor: { type: Type.STRING },
          garmentType: { type: Type.STRING },
          styles: { type: Type.ARRAY, items: { type: Type.STRING } },
          season: { type: Type.STRING },
          description: { type: Type.STRING },
        },
        required: [
          'name',
          'category',
          'primaryColor',
          'garmentType',
          'styles',
          'season',
          'description',
        ],
      },
    },
  });

  const parsed = parseGeminiJson<Record<string, unknown>>(response.text, {});
  const category = normalizeCategory(String(parsed.category || '上衣'));
  return {
    found: true,
    targetCategory: '自動辨識全部物件',
    name: String(parsed.name || '未命名單品'),
    category,
    primaryColor: String(parsed.primaryColor || '米白色'),
    garmentType: String(parsed.garmentType || '日常單品'),
    fit: '適中',
    styles: normalizeStyles(parsed.styles, parsed.style),
    season: normalizeSeason(String(parsed.season || '四季皆宜')),
    description: String(parsed.description || '已完成圖像辨識，請確認欄位內容。'),
    box2d: null,
  };
}

export async function recommendOutfitsFromWardrobe(
  items: WardrobeItem[],
  params: OutfitRecommendRequest
): Promise<OutfitRecommendationResponse> {
  const occasion = (params.occasion ?? '').trim();
  const styles = normalizePreferenceList(params.styles, params.style);
  const preferredColors = normalizePreferenceList(
    params.preferredColors,
    params.preferredColor
  );
  const styleText = styles.join('、');
  const colorText = preferredColors.join('、');
  const customDescription = (params.customDescription ?? '').trim();

  if (items.length === 0) {
    return {
      isSufficient: false,
      insufficientReason:
        '目前衣櫃尚無任何衣物，請先新增或透過 AI 辨識上傳衣物後，再產生穿搭推薦。',
      outfits: [],
    };
  }

  const readiness = hasMinimumOutfitPieces(items);
  if (!readiness.sufficient) {
    return {
      isSufficient: false,
      insufficientReason: `${readiness.missingSummary} 請先補齊至少一件上衣與一件下身單品（褲子或裙子），以確保推薦的穿搭可實際穿著。`,
      outfits: [],
    };
  }

  const assessment = assessWardrobeForRequest(items, {
    occasion,
    styles,
    preferredColors,
    customDescription,
  });

  const ai = getAiClient();
  const compactWardrobe = items.map((i) => ({
    id: i.id,
    name: i.name,
    category: i.category,
    primaryColor: i.primaryColor,
    garmentType: i.garmentType,
    fit: i.fit || '未註明',
    styles: getItemStyles(i),
    season: i.season,
    notes: i.notes || '',
  }));

  const hasAnyConstraint = Boolean(
    occasion || styles.length > 0 || preferredColors.length > 0 || customDescription
  );

  const styleLine =
    styles.length === 0
      ? '未指定（請依現有衣櫃強項與單品本身氣質進行最協調的搭配）'
      : styles.length === 1
        ? `${styles[0]}（單一指定風格）`
        : `${styleText}（複選融合：希望整體穿搭自然融合這 ${styles.length} 種風格調性，不需要每件單品同時帶有全部標籤）`;

  const colorLine =
    preferredColors.length === 0
      ? '未指定（維持整套色彩協調即可）'
      : preferredColors.length === 1
        ? `${preferredColors[0]}（優先納入此色系並維持整體配色和諧）`
        : `${colorText}（複選偏好：請優先從這些色系中挑選彼此協調的單品，不需強迫所有顏色同時出現在同一套中）`;

  const prompt = `你是一位具備深厚服裝美學與造型實戰經驗的個人穿搭顧問。請「嚴格只從以下使用者實際擁有的衣櫃清單」中挑選單品，為使用者規劃真正耐看、合理且符合條件的穿搭方案。

使用者這次指定的穿搭條件（全部皆為選填，未填寫代表由你自主發揮）：
- 主要穿著場合（單選）：${occasion || '未指定（請依現有單品特性安排實穿、自然的日常造型）'}
- 偏好風格（可複選，共 ${styles.length} 項）：${styleLine}
- 偏好顏色／色系（可複選，共 ${preferredColors.length} 項）：${colorLine}
- 額外文字需求描述：${customDescription || '未填寫'}
${
  !hasAnyConstraint
    ? '\n【自由推薦模式】：使用者完全未限制條件，請以現有衣櫃中最實穿、質感最好的組合為基礎，推薦 2 至 3 套不同氛圍或層次的日常實穿穿搭。'
    : ''
}

系統前置衣櫃庫存檢查摘要（客觀事實參考）：
- 衣櫃總單品數：${items.length}
${assessment.styleSupportNote ? `- 風格匹配檢查：${assessment.styleSupportNote}` : ''}
${assessment.colorSupportNote ? `- 色系匹配檢查：${assessment.colorSupportNote}` : ''}

實際衣櫃清單（JSON，請完整讀取每件衣物的 styles、category、garmentType、fit、primaryColor、season、notes）：
${JSON.stringify(compactWardrobe, null, 2)}

核心造型與誠實規範（必須嚴格遵守）：
1. 【真實單品限制】：每套穿搭的 itemIds 只能填入上方 JSON 中真實存在的 "id"，絕對不可捏造或推薦衣櫃中不存在的單品。每套必須是可實際穿出門的完整搭配（至少包含上身「上衣」＋下身「褲子或裙子」，或是「洋裝」，可視季節與造型加入外套、鞋子、包包、配件）。
2. 【多選風格融合與單品深層判斷】：
   - 若使用者選擇 1 種風格，該風格必須是整套穿搭的核心判斷基準；若使用者選擇多種風格（例如「${styleText || '無'}」），請理解為「希望整套造型自然融合這些風格特色」（例如以韓系襯衫或西裝褲搭簡約單品、或日系亞麻材質結合休閒復古廓形），而不是要求每件單品都必須同時標註所有風格標籤！
   - 請綜合評估每件單品的 styles 多選標籤、category（種類）、primaryColor（顏色）、fit（版型鬆緊）、garmentType（款式）、notes（設計細節）與整體輪廓。
   - 風格特徵參考：
     * 「街頭」：優先考量寬鬆／Oversized 上衣、連帽／衛衣／印花上衣、工裝褲／寬褲／水洗丹寧褲、街頭外套、球鞋／運動鞋；不可強行拿緞面長裙與正式風衣硬湊成純街頭穿搭。
     * 「日系」：重自然材質（棉麻／亞麻／丹寧）、寬鬆廓形、層次疊穿、大地或清爽中性色。
     * 「韓系」：講究俐落垂墜或柔和廓形、西裝寬褲／喇叭褲／長裙比例、低飽和奶油大地或黑白灰配色、襯衫與針織單品。
     * 「簡約／Clean Fit」：強調版型乾淨、素面質感、色彩克制與全身比例平衡。
     * 「休閒／復古／甜美／Y2K／美式／正式／溫柔」亦同理依真實服飾特徵判斷。
3. 【多選顏色搭配與整體協調優先】：
   - 若使用者同時選擇多種偏好顏色（例如「${colorText || '無'}」），請優先從符合這些色系的單品中挑選相互呼應的組合，不需要強制把所有選取的顏色全部塞進同一套穿搭裡（例如選「黑色＋白色」時，可呈現黑配白對比，或以黑＋米白／奶油色為主並搭小面積中性點綴）。
   - 絕不可以為了硬湊所選顏色或風格標籤而犧牲整套穿搭的色彩平衡與視覺協調性。
4. 【整體造型六維檢查】：定案每一套穿搭前，必須逐一檢視：
   (a) 整體風格或跨風格融合是否自然不違和
   (b) 上衣與下身款式是否互搭
   (c) 版型、寬窄與身形比例是否協調（例如上寬下挺或高腰延伸比例）
   (d) 整體色彩配比是否和諧耐看
   (e) 鞋子與配件若加入，是否與服裝調性統一
   (f) 是否切合使用者的場合、風格、顏色與「額外文字需求描述」
5. 【品質不足時誠實告知，嚴禁降格硬湊】：
   - 若目前衣櫃缺少符合指定風格、指定色系或文字需求的關鍵單品，**絕對不可以**把不適合的組合包裝成完美符合！
   - 請誠實將 isSufficient 設為 false，並在 insufficientReason 與 styleNotice 中清楚說明衣櫃缺少哪些關鍵單品。
   - 在 isSufficient 為 false 的情況下，你可以選擇回傳 outfits: []，或僅提供 1 至 2 套「最接近的替代搭配方案」，但必須明確將該套的 isAlternative 設為 true，並在 styleJudgment 與 conditionMatch 中坦誠說明這是「替代方案」與差距所在。
   - 若目前衣櫃只夠配出 1 套真正高品質且不勉強的穿搭，就只推薦 1 套，絕不為了湊滿 2 至 3 套而降低標準。
6. 【說服力結構輸出】：每套穿搭皆須提供具體不空泛的分析：
   - title：簡潔有質感的穿搭名稱
   - styleJudgment：整體風格判斷（若為複選融合請說明如何融合呈現；若為替代方案須誠實標註說明）
   - reason：為什麼這些衣物適合搭配（明確點出單品名稱、版型比例、材質與色彩協調性）
   - conditionMatch：如何符合使用者這次的場合、風格、色調或文字描述（若全留白則說明為何適合日常實穿）
   - mixMatchNote：若有進行跨風格融合或混搭（例如日系休閒融入復古元素），請具體說明融合邏輯；若為單一純粹風格或無需混搭則說明風格統一性或留空字串
   - stylingTip：實用的穿著細節建議（如紮衣角、捲袖口、扣子留幾顆、配色重點）
   - isAlternative：boolean，僅當因衣櫃缺少對應風格／色系單品而改推「替代方案」時設為 true，其餘設為 false。`;

  const response = await generateContentWithFallback(ai, {
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        '你是重視版型比例、風格真實度與實穿品質的個人造型師。嚴格只使用衣櫃 JSON 中真實存在的單品 ID，禁止虛構衣物；當使用者複選多種風格或顏色時，應追求整體融合與協調性而非強迫每件單品涵蓋所有條件；當衣櫃單品不足以符合指定條件時必須誠實回報 isSufficient=false。所有輸出皆使用繁體中文。',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          isSufficient: { type: Type.BOOLEAN },
          insufficientReason: { type: Type.STRING },
          styleNotice: { type: Type.STRING },
          outfits: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                itemIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                styleJudgment: { type: Type.STRING },
                reason: { type: Type.STRING },
                conditionMatch: { type: Type.STRING },
                mixMatchNote: { type: Type.STRING },
                stylingTip: { type: Type.STRING },
                isAlternative: { type: Type.BOOLEAN },
              },
              required: [
                'title',
                'itemIds',
                'styleJudgment',
                'reason',
                'conditionMatch',
                'stylingTip',
                'isAlternative',
              ],
            },
          },
        },
        required: ['isSufficient', 'outfits'],
      },
    },
  });

  const parsed = parseGeminiJson<OutfitRecommendationResponse>(response.text, {
    isSufficient: false,
    outfits: [],
  });
  let sanitized = sanitizeRecommendedOutfits(parsed.outfits ?? [], items);

  const styleLacking = Boolean(styles.length > 0 && !assessment.hasStyleSupport);
  const colorLacking = Boolean(
    preferredColors.length > 0 && !assessment.hasColorSupport
  );

  if (styleLacking || colorLacking) {
    const gapMessages: string[] = [];
    if (styleLacking && assessment.styleSupportNote) {
      gapMessages.push(assessment.styleSupportNote);
    }
    if (colorLacking && assessment.colorSupportNote) {
      gapMessages.push(assessment.colorSupportNote);
    }
    const aiReason = (parsed.insufficientReason || parsed.styleNotice || '').trim();
    const combinedNotice = aiReason || gapMessages.join(' ');

    sanitized = sanitized.slice(0, 2).map((outfit) => ({
      ...outfit,
      isAlternative: true,
    }));

    return {
      isSufficient: false,
      insufficientReason: combinedNotice,
      styleNotice: (parsed.styleNotice || '').trim() || gapMessages.join(' '),
      outfits: sanitized,
    };
  }

  if (sanitized.length === 0) {
    return {
      isSufficient: false,
      insufficientReason:
        parsed.insufficientReason ||
        '目前衣櫃中的現有單品不足以組成符合這次需求的完整高品質穿搭，建議補充相關單品後再試。',
      styleNotice: parsed.styleNotice,
      outfits: [],
    };
  }

  return {
    isSufficient: Boolean(parsed.isSufficient) && sanitized.length > 0,
    insufficientReason: parsed.insufficientReason,
    styleNotice: parsed.styleNotice,
    outfits: sanitized.slice(0, 3),
  };
}

export async function matchColorsInWardrobe(
  items: WardrobeItem[],
  primaryColor: string
): Promise<ColorMatchResponse> {
  if (items.length === 0) {
    return {
      isPossible: false,
      message: '衣櫃中尚無衣物，無法進行色彩搭配分析。請先加入衣物。',
      combinations: [],
    };
  }

  const readiness = hasMinimumOutfitPieces(items);
  if (!readiness.sufficient) {
    return {
      isPossible: false,
      message: `${readiness.missingSummary} 色彩搭配需要至少一組可成套的上下身單品，請先補充衣物。`,
      combinations: [],
    };
  }

  const ai = getAiClient();
  const compactWardrobe = items.map((i) => ({
    id: i.id,
    name: i.name,
    category: i.category,
    primaryColor: i.primaryColor,
    garmentType: i.garmentType,
    styles: getItemStyles(i),
  }));

  const prompt = `你是一位專精韓系色彩美學的服裝色彩顧問。使用者選擇了主色調「${primaryColor}」，請根據使用者「實際衣櫃中的現有衣物」，規劃 2 至 3 組能真正穿出門的完整成套色彩搭配方案。

實際衣櫃清單（JSON）：
${JSON.stringify(compactWardrobe, null, 2)}

嚴格規則：
1. 每組色彩搭配的 itemIds 必須「完全來自」上述衣櫃清單，而且該組合必須能真正搭成一套完整的衣服（至少包含上衣 + 褲子或裙子，或是洋裝，並可加入外套/鞋子/配件）。
2. 優先挑選包含或圍繞「${primaryColor}」的單品進行延伸配色；如果衣櫃中完全沒有「${primaryColor}」或相似色系的單品，或現有單品無法以此色為核心搭成一套完整衣服，請誠實將 isPossible 設為 false，並在 message 說明原因（例如目前衣櫃缺少該色系上衣或下身）。
3. 每個推薦組合必須說明：
   - paletteName: 配色主題名稱（例如「燕麥奶油同色層次」、「炭灰與象牙白冷暖平衡」）
   - colors: 此組合實際用到的顏色名稱陣列
   - itemIds: 實際衣櫃單品 ID 陣列（必須真實存在且可成套）
   - harmonyReason: 色彩學上的搭配理由（例如明度對比、冷暖調和、面積比例 60:30:10）
   - wearingOccasion: 適合穿著的情境`;

  const response = await generateContentWithFallback(ai, {
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        '僅能使用使用者現有衣櫃中的單品 ID 構成完整成套配色，禁止推薦未擁有的衣物。請使用繁體中文。',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          isPossible: { type: Type.BOOLEAN },
          message: { type: Type.STRING },
          combinations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                paletteName: { type: Type.STRING },
                colors: { type: Type.ARRAY, items: { type: Type.STRING } },
                itemIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                harmonyReason: { type: Type.STRING },
                wearingOccasion: { type: Type.STRING },
              },
              required: [
                'paletteName',
                'colors',
                'itemIds',
                'harmonyReason',
                'wearingOccasion',
              ],
            },
          },
        },
        required: ['isPossible', 'combinations'],
      },
    },
  });

  const parsed = parseGeminiJson<ColorMatchResponse>(response.text, {
    isPossible: false,
    combinations: [],
  });
  const sanitized = sanitizeColorCombinations(parsed.combinations ?? [], items).filter((c) => {
    const chosen = items.filter((item) => c.itemIds.includes(item.id));
    return isCompleteOutfitPieces(chosen);
  });

  if (sanitized.length === 0) {
    return {
      isPossible: false,
      message:
        parsed.message ||
        `目前衣櫃中尚無法以「${primaryColor}」為核心組成完整的一套上下身穿搭，建議可挑選衣櫃現有色系或先補充該色單品。`,
      combinations: [],
    };
  }

  return {
    isPossible: Boolean(parsed.isPossible) && sanitized.length > 0,
    message: parsed.message,
    combinations: sanitized.slice(0, 3),
  };
}

export async function analyzeWardrobeAndShopping(
  items: WardrobeItem[]
): Promise<WardrobeAnalysisResponse> {
  const stats = computeWardrobeStats(items);
  if (items.length === 0) {
    return {
      summary: '目前衣櫃內沒有任何衣物，建議先建立基礎上衣與下身單品，才能進行更精準的結構分析。',
      strengths: [],
      gaps: ['尚無上衣、下身與鞋履基礎配置'],
      shoppingSuggestions: [
        {
          itemName: '素面米白或純白棉質襯衫／T 恤',
          category: '上衣',
          suggestedColor: '米白色',
          reason: '作為膠囊衣櫃最百搭的基礎上身單品，可銜接多種風格。',
        },
        {
          itemName: '直筒或微寬版西裝長褲',
          category: '褲子',
          suggestedColor: '黑色',
          reason: '建立日常與正式場合通用的下身核心單品。',
        },
      ],
    };
  }

  const ai = getAiClient();
  const compactItems = items.map((i) => ({
    id: i.id,
    name: i.name,
    category: i.category,
    primaryColor: i.primaryColor,
    styles: getItemStyles(i),
    season: i.season,
  }));

  const prompt = `請依據以下使用者「真實衣櫃統計數據與完整衣物清單」，撰寫客觀且精準的衣櫃結構分析與購物補充建議（繁體中文）。

衣櫃統計：
- 總件數：${stats.totalCount}
- 各類別數量：${JSON.stringify(stats.categoryCounts)}
- 顏色分佈：${JSON.stringify(stats.colorCounts.map((c) => ({ color: c.color, count: c.count })))}
- 較多類別：${stats.mostPopulatedCategories.map((c) => `${c.category}(${c.count})`).join('、')}
- 較少類別：${stats.leastPopulatedCategories.map((c) => `${c.category}(${c.count})`).join('、')}

完整衣物清單：
${JSON.stringify(compactItems, null, 2)}

嚴格規定：
1. 「不要憑空假設使用者缺少某種服飾」！建議補充的項目必須真實反映上方統計中數量為 0 或明顯偏少的類別／顏色／季節缺口。
2. 如果使用者已經擁有該類別與色系的單品（例如已經有米白色上衣），請在 strengths 中肯定這項基礎，切勿在 shoppingSuggestions 建議重複購買相似款式。
3. shoppingSuggestions 提供 2 至 4 項最能提升現有衣物穿搭組合倍數的補充單品，category 建議屬於「上衣」、「褲子」、「裙子」、「外套」、「洋裝」、「鞋子」、「包包」、「配件」。`;

  const response = await generateContentWithFallback(ai, {
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        '你是務實且精準的膠囊衣櫃顧問，只依據真實庫存數據提出購物建議，絕不捏造不存在的缺口。',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          gaps: { type: Type.ARRAY, items: { type: Type.STRING } },
          shoppingSuggestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                itemName: { type: Type.STRING },
                category: { type: Type.STRING },
                suggestedColor: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
              required: ['itemName', 'category', 'suggestedColor', 'reason'],
            },
          },
        },
        required: ['summary', 'strengths', 'gaps', 'shoppingSuggestions'],
      },
    },
  });

  const parsed = parseGeminiJson<WardrobeAnalysisResponse>(response.text, {
    summary: '',
    strengths: [],
    gaps: [],
    shoppingSuggestions: [],
  });
  return {
    summary: String(parsed.summary || ''),
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
    gaps: Array.isArray(parsed.gaps) ? parsed.gaps : [],
    shoppingSuggestions: Array.isArray(parsed.shoppingSuggestions)
      ? parsed.shoppingSuggestions.map((s) => ({
          itemName: String(s.itemName || ''),
          category: normalizeCategory(String(s.category || '配件')),
          suggestedColor: String(s.suggestedColor || ''),
          reason: String(s.reason || ''),
        }))
      : [],
  };
}

function normalizeRecognizableCategory(
  raw: string,
  uncertainFlag: boolean
): { category: RecognizableCategory; uncertain: boolean } {
  if (uncertainFlag || raw === '待確認' || raw.includes('不確定')) {
    return { category: '待確認', uncertain: true };
  }
  if (GARMENT_CATEGORIES.includes(raw as GarmentCategory)) {
    return { category: raw as GarmentCategory, uncertain: false };
  }
  if (raw.includes('洋裝') || raw.includes('連身')) {
    return { category: '洋裝', uncertain: false };
  }
  if (raw.includes('褲')) return { category: '褲子', uncertain: false };
  if (raw.includes('裙')) {
    return { category: '裙子', uncertain: false };
  }
  if (
    raw.includes('外套') ||
    raw.includes('大衣') ||
    raw.includes('夾克') ||
    raw.includes('開襟') ||
    raw.includes('西裝外')
  ) {
    return { category: '外套', uncertain: false };
  }
  if (
    raw.includes('鞋') ||
    raw.includes('靴') ||
    raw.includes('涼鞋') ||
    raw.includes('拖鞋')
  ) {
    return { category: '鞋子', uncertain: false };
  }
  if (raw.includes('包')) {
    return { category: '包包', uncertain: false };
  }
  if (
    raw.includes('帽') ||
    raw.includes('飾') ||
    raw.includes('眼鏡') ||
    raw.includes('墨鏡') ||
    raw.includes('皮帶') ||
    raw.includes('腰帶') ||
    raw.includes('領巾') ||
    raw.includes('圍巾') ||
    raw.includes('耳環') ||
    raw.includes('項鍊') ||
    raw.includes('手錶') ||
    raw.includes('配件')
  ) {
    return { category: '配件', uncertain: false };
  }
  if (
    raw.includes('衣') ||
    raw.includes('襯衫') ||
    raw.includes('毛衣') ||
    raw.includes('T恤') ||
    raw.includes('背心') ||
    raw.includes('針織') ||
    raw.includes('衛衣') ||
    raw.includes('罩衫')
  ) {
    return { category: '上衣', uncertain: false };
  }
  return { category: '待確認', uncertain: true };
}

export async function analyzeAutoGarmentsImage(
  imageBase64: string,
  mimeType: string
): Promise<MultiGarmentRecognitionResponse> {
  const ai = getAiClient();
  const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');

  const prompt = `請你以專業時尚視覺分析師與韓系衣櫥編目師的角度，對這張圖片執行「全畫面自動服飾與配件掃描」。
無論這張照片是：
- 單件服飾或單件配件商品照
- 模特兒全身穿搭照或半身穿搭照
- 多人穿搭合照
- 平拍多件衣物與配件組合照

請遵循以下「由上到下、逐區盤點」的偵測流程，找出畫面中所有實際可見且獨立的穿戴單品：
1. 頭部與臉部配件：帽子（棒球帽、漁夫帽、貝雷帽等）、太陽眼鏡／眼鏡、耳環、項鍊、髮飾。
2. 上半身：外套／大衣／西裝外套／開襟衫（如有外搭請與內搭上衣分開標示）、上衣（T 恤、襯衫、針織衫、短版背心、小可愛等），或連身洋裝（若為連身洋裝／連身裙，category 應填「洋裝」，並在 name 與 garmentType 清楚標明「洋裝」）。
3. 包袋與腰間配件：肩背包、斜背包、手提包、托特包、皮帶／腰帶、絲巾／圍巾。
4. 下半身：長褲、喇叭褲、寬褲、牛仔褲、西裝褲、短褲（category 填「褲子」），或半身裙、長裙、短裙（category 填「裙子」）。
5. 足部鞋履：運動鞋、球鞋、皮鞋、樂福鞋、高跟鞋、靴子、涼鞋（左右腳成對鞋子請合併為 1 項物件，category 填「鞋子」；請務必檢查畫面最下方，即使鞋履位於褲管下方或為深色鞋款也絕對不可遺漏！）。

關鍵防錯與誠實規則（極重要）：
- 若照片中是全身穿搭（例如同時穿著背心＋喇叭褲＋鞋子，或上衣＋牛仔褲＋球鞋＋包包＋帽子），絕對不可只回傳上衣或將整套穿搭合併成單一項目，必須逐一拆解成各自獨立的物件！
- 反之，若照片中確實只有「1 件」單品（例如單件襯衫平拍照），就只回傳該「1 件」真實單品，絕對不可為了湊數而虛構不存在的物品！
- 若照片中完全找不到任何可辨識的服飾、鞋履、包袋或穿戴配件（例如純風景、食物或無法辨識），請回傳空陣列 items: []，並在 summary 誠實說明原因。
- 同一件物理物件不可重複偵測兩次。
- 若某物件因遮擋、模糊或截斷而真的無法確定所屬類別，請將 category 設為「待確認」並把 isCategoryUncertain 設為 true。

每個偵測到的物件必須包含：
- name: 精準繁體中文單品名稱（含色系與版型，例如「紫灰色短版羅紋背心」、「黑色高腰喇叭長褲」、「黑色尖頭跟鞋」）。
- category: 建議填入「上衣」、「褲子」、「裙子」、「外套」、「洋裝」、「鞋子」、「包包」、「配件」或「待確認」。
- isCategoryUncertain: boolean，僅在無法確定類別時設為 true。
- primaryColor: 精準繁體中文主色（如「灰紫色」、「黑色」、「米白色」、「奶油杏」、「牛仔藍」、「奶茶色」等）。
- garmentType: 具體款式（如「短版背心」、「喇叭褲」、「直筒褲」、「尖頭鞋」、「斜背包」、「棒球帽」、「洋裝」）。
- styles: 陣列，自動建議 1 至 3 個這件衣物適合的風格標籤（例如 ["簡約", "休閒", "韓系"] 或 ["日系", "復古"]；常見選項包含「韓系」、「日系」、「簡約」、「休閒」、「街頭」、「復古」、「Y2K」、「美式」、「Clean Fit」、「正式」、「溫柔」）。
- season: 建議為「四季皆宜」、「春季」、「夏季」、「秋季」、「冬季」、「春夏」、「秋冬」之一。
- description: 一句簡短材質、版型剪裁或細節觀察。
- positionLabel: 物件在原圖中的位置（例如「上半身中央」、「下半身」、「畫面底部足部」、「左上方」、「右肩側」）。
- box_2d: 該物件在原圖中的精準 2D bounding box 座標陣列 [ymin, xmin, ymax, xmax]（0 到 1000 的整數，緊貼該物件邊界，確保裁切能精準對齊該單品本身）。`;

  const response = await generateContentWithFallback(ai, {
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: mimeType || 'image/jpeg',
            data: cleanBase64,
          },
        },
        { text: prompt },
      ],
    },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        '你是高精度服飾視覺偵測與衣櫥編目系統。請自動偵測圖片中所有真實存在的獨立服飾、鞋履與配件，嚴格輸出符合 JSON Schema 的繁體中文結果。禁止遺漏下身褲裙與鞋子，禁止將整套穿搭合併為單項，也禁止虛構照片中不存在的物件。',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                category: { type: Type.STRING },
                isCategoryUncertain: { type: Type.BOOLEAN },
                primaryColor: { type: Type.STRING },
                garmentType: { type: Type.STRING },
                styles: { type: Type.ARRAY, items: { type: Type.STRING } },
                season: { type: Type.STRING },
                description: { type: Type.STRING },
                positionLabel: { type: Type.STRING },
                box_2d: {
                  type: Type.ARRAY,
                  items: { type: Type.INTEGER },
                },
              },
              required: [
                'name',
                'category',
                'isCategoryUncertain',
                'primaryColor',
                'garmentType',
                'styles',
                'season',
                'description',
                'positionLabel',
                'box_2d',
              ],
            },
          },
        },
        required: ['summary', 'items'],
      },
    },
  });

  const parsed = parseGeminiJson<{
    summary?: string;
    items?: Array<{
      name?: string;
      category?: string;
      isCategoryUncertain?: boolean;
      primaryColor?: string;
      garmentType?: string;
      styles?: unknown;
      style?: string;
      season?: string;
      description?: string;
      positionLabel?: string;
      box_2d?: unknown;
    }>;
  }>(response.text, {});

  const rawItems: DetectedGarmentCandidate[] = (Array.isArray(parsed.items) ? parsed.items : []).map(
    (entry, index) => {
      const catInfo = normalizeRecognizableCategory(
        String(entry.category || ''),
        Boolean(entry.isCategoryUncertain)
      );
      return {
        tempId: `OBJ-${index + 1}`,
        name: String(entry.name || `辨識單品 ${index + 1}`),
        category: catInfo.category,
        categoryUncertain: catInfo.uncertain,
        primaryColor: String(entry.primaryColor || '米白色'),
        garmentType: String(entry.garmentType || '日常單品'),
        styles: normalizeStyles(entry.styles, entry.style),
        season: normalizeSeason(String(entry.season || '四季皆宜')),
        description: String(entry.description || ''),
        positionLabel: String(entry.positionLabel || '畫面中'),
        box2d: normalizeBoundingBox(entry.box_2d),
      };
    }
  );

  const dedupedItems = deduplicateDetectedObjects(rawItems);

  const fallbackSummary =
    dedupedItems.length === 0
      ? '圖片中未能偵測到明確可辨識的服飾或穿戴配件。'
      : dedupedItems.length === 1
        ? `已自動辨識出 1 件單品：${dedupedItems[0].name}，可直接確認並加入衣櫃。`
        : `已自動偵測到 ${dedupedItems.length} 件獨立服飾與配件單品，您可個別編輯並勾選欲加入衣櫃的項目。`;

  return {
    summary: String(parsed.summary || fallbackSummary),
    items: dedupedItems,
  };
}

export async function analyzeMultiGarmentsImage(
  imageBase64: string,
  mimeType: string
): Promise<MultiGarmentRecognitionResponse> {
  return analyzeAutoGarmentsImage(imageBase64, mimeType);
}
