import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {
  analyzeAutoGarmentsImage,
  analyzeGarmentImage,
  analyzeMultiGarmentsImage,
  analyzeWardrobeAndShopping,
  matchColorsInWardrobe,
  recommendOutfitsFromWardrobe,
} from './server/gemini.ts';
import {
  UPLOADS_DIR,
  addCustomFieldOption,
  createWardrobeItem,
  createWardrobeItemsBatch,
  deleteWardrobeItem,
  readCustomFieldOptions,
  readWardrobeItems,
  restoreStarterWardrobe,
  updateWardrobeItem,
} from './server/storage.ts';
import type { CustomizableFieldKey } from './src/types/wardrobe.ts';
import { normalizePreferenceList } from './src/utils/wardrobeLogic.ts';

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '25mb' }));
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err instanceof SyntaxError && 'body' in err) {
        res.status(400).json({ error: '請求格式錯誤，無法解析 JSON 資料' });
        return;
      }
      next(err);
    }
  );

  try {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
  } catch (dirErr) {
    console.warn('Could not create uploads directory at startup:', dirErr);
  }
  app.use('/uploads', express.static(UPLOADS_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Wardrobe CRUD API
  app.get('/api/wardrobe', (_req, res) => {
    try {
      const items = readWardrobeItems();
      res.json({ items });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : '讀取衣櫃資料失敗',
      });
    }
  });

  app.post('/api/wardrobe', (req, res) => {
    try {
      const item = createWardrobeItem(req.body);
      res.status(201).json({ item });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : '新增衣物失敗',
      });
    }
  });

  app.post('/api/wardrobe/batch', (req, res) => {
    try {
      const { items } = req.body ?? {};
      const created = createWardrobeItemsBatch(items);
      res.status(201).json({ items: created });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : '批次新增衣物失敗',
      });
    }
  });

  app.put('/api/wardrobe/:id', (req, res) => {
    try {
      const updated = updateWardrobeItem(req.params.id, req.body);
      if (!updated) {
        res.status(404).json({ error: '找不到指定的衣物編號' });
        return;
      }
      res.json({ item: updated });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : '更新衣物資料失敗',
      });
    }
  });

  app.delete('/api/wardrobe/:id', (req, res) => {
    try {
      const deleted = deleteWardrobeItem(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: '找不到指定的衣物編號' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : '刪除衣物失敗',
      });
    }
  });

  app.post('/api/wardrobe/restore-starter', (_req, res) => {
    try {
      const items = restoreStarterWardrobe();
      res.json({ items });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : '載入範例衣物失敗',
      });
    }
  });

  // Custom Options API
  app.get('/api/options', (_req, res) => {
    try {
      const options = readCustomFieldOptions();
      res.json({ options });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : '讀取自訂選項失敗',
      });
    }
  });

  app.post('/api/options', (req, res) => {
    try {
      const { field, value } = req.body ?? {};
      const validFields: CustomizableFieldKey[] = [
        'category',
        'style',
        'primaryColor',
        'season',
        'garmentType',
      ];
      if (!validFields.includes(field)) {
        res.status(400).json({ error: '不支援的欄位類型' });
        return;
      }
      if (typeof value !== 'string' || !value.trim()) {
        res.status(400).json({ error: '請輸入有效的選項內容' });
        return;
      }
      const options = addCustomFieldOption(field, value);
      res.status(201).json({ options, added: value.trim() });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : '新增自訂選項失敗',
      });
    }
  });

  const getAiErrorStatus = (error: unknown): number => {
    const msg = error instanceof Error ? error.message : String(error ?? '');
    if (msg.includes('503') || msg.includes('高負載')) return 503;
    if (msg.includes('429') || msg.includes('額度') || msg.includes('上限')) return 429;
    return 502;
  };

  // Gemini AI API endpoints (server-side only)
  app.post('/api/ai/analyze-garment', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body ?? {};
      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: '請提供有效服飾圖片資料' });
        return;
      }
      const result = await analyzeGarmentImage(
        imageBase64,
        typeof mimeType === 'string' ? mimeType : 'image/jpeg'
      );
      res.json({ result });
    } catch (error) {
      res.status(getAiErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'AI 服飾辨識失敗，請稍後重試',
      });
    }
  });

  app.post('/api/ai/analyze-auto', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body ?? {};
      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: '請提供有效服飾圖片資料' });
        return;
      }
      const result = await analyzeAutoGarmentsImage(
        imageBase64,
        typeof mimeType === 'string' ? mimeType : 'image/jpeg'
      );
      res.json({ result });
    } catch (error) {
      res.status(getAiErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'AI 自動辨識失敗，請稍後重試',
      });
    }
  });

  app.post('/api/ai/analyze-multi-garments', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body ?? {};
      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: '請提供有效服飾圖片資料' });
        return;
      }
      const result = await analyzeMultiGarmentsImage(
        imageBase64,
        typeof mimeType === 'string' ? mimeType : 'image/jpeg'
      );
      res.json({ result });
    } catch (error) {
      res.status(getAiErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'AI 多物件辨識失敗，請稍後重試',
      });
    }
  });

  app.post('/api/ai/recommend-outfits', async (req, res) => {
    try {
      const {
        occasion = '',
        styles,
        style = '',
        preferredColors,
        preferredColor = '',
        customDescription = '',
      } = req.body ?? {};
      const items = readWardrobeItems();
      const normalizedStyles = normalizePreferenceList(styles, style);
      const normalizedColors = normalizePreferenceList(
        preferredColors,
        preferredColor
      );
      const result = await recommendOutfitsFromWardrobe(items, {
        occasion: typeof occasion === 'string' ? occasion.trim() : '',
        styles: normalizedStyles,
        preferredColors: normalizedColors,
        customDescription:
          typeof customDescription === 'string' ? customDescription.trim() : '',
      });
      res.json({ result });
    } catch (error) {
      res.status(getAiErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'AI 穿搭推薦失敗，請稍後重試',
      });
    }
  });

  app.post('/api/ai/color-match', async (req, res) => {
    try {
      const { primaryColor } = req.body ?? {};
      if (!primaryColor || typeof primaryColor !== 'string') {
        res.status(400).json({ error: '請先選擇一個主要顏色' });
        return;
      }
      const items = readWardrobeItems();
      const result = await matchColorsInWardrobe(items, primaryColor);
      res.json({ result });
    } catch (error) {
      res.status(getAiErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'AI 色彩搭配分析失敗，請稍後重試',
      });
    }
  });

  app.post('/api/ai/analyze-wardrobe', async (_req, res) => {
    try {
      const items = readWardrobeItems();
      const result = await analyzeWardrobeAndShopping(items);
      res.json({ result });
    } catch (error) {
      res.status(getAiErrorStatus(error)).json({
        error: error instanceof Error ? error.message : 'AI 衣櫃分析失敗，請稍後重試',
      });
    }
  });

  const isProduction =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start' ||
    (!process.env.NODE_ENV && Boolean(process.env.K_SERVICE));

  if (isProduction) {
    const rootDir = import.meta.dirname ?? process.cwd();
    const distDir = path.resolve(rootDir, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
