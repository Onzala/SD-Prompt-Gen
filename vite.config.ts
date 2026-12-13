import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// 單次自動存檔請求上限（50 MB，足以容納高解析度 PNG base64）
const MAX_BODY_BYTES = 50 * 1024 * 1024;
const ALLOWED_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i;

const sendJson = (res: ServerResponse, status: number, body: Record<string, unknown>) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
};

const readJsonBody = (req: IncomingMessage): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        settled = true;
        reject(Object.assign(new Error('圖片資料超過上限（50 MB）'), { statusCode: 413 }));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error('無效的 JSON 格式'), { statusCode: 400 }));
      }
    });

    req.on('error', err => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });

const sanitizeBaseName = (raw: unknown): string => {
  const cleaned = typeof raw === 'string'
    ? raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^[_-]+|[_-]+$/g, '').slice(0, 120)
    : '';
  return cleaned || `image-${Date.now()}`;
};

const fileExists = async (filePath: string): Promise<boolean> => {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
};

// 避免同一秒內連拍覆蓋舊檔，自動加上 -1、-2 後綴
const resolveUniqueBase = async (dir: string, base: string, ext: string, hasText: boolean): Promise<string> => {
  for (let i = 0; i < 1000; i++) {
    const candidate = i === 0 ? base : `${base}-${i}`;
    const imgExists = await fileExists(path.join(dir, `${candidate}.${ext}`));
    const txtExists = hasText && await fileExists(path.join(dir, `${candidate}.txt`));
    if (!imgExists && !txtExists) return candidate;
  }
  return `${base}-${Date.now()}`;
};

/**
 * 本機自動存檔外掛：在 npm run dev / npm run preview 時提供 /api/local-save，
 * 將生成的圖片與參數文字直接寫入專案根目錄的 GenDownloads 資料夾（已被 .gitignore 排除）。
 */
const localAutoSavePlugin = (): Plugin => {
  const attachMiddleware = (
    middlewares: { use: (handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void },
    projectRoot: string,
  ) => {
    const downloadsDir = path.resolve(projectRoot, 'GenDownloads');

    middlewares.use((req, res, next) => {
      const urlPath = (req.url ?? '').split('?')[0];

      if (urlPath === '/api/local-save/status' && req.method === 'GET') {
        sendJson(res, 200, { ok: true, dir: 'GenDownloads' });
        return;
      }

      if (urlPath === '/api/local-save/open' && req.method === 'POST') {
        void (async () => {
          try {
            await fs.mkdir(downloadsDir, { recursive: true });
            const cmd = process.platform === 'win32'
              ? 'explorer.exe'
              : process.platform === 'darwin'
                ? 'open'
                : 'xdg-open';
            const child = spawn(cmd, [downloadsDir], { detached: true, stdio: 'ignore' });
            child.unref();
            sendJson(res, 200, { ok: true });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : '無法開啟資料夾';
            sendJson(res, 500, { ok: false, error: message });
          }
        })();
        return;
      }

      if (urlPath !== '/api/local-save') {
        next();
        return;
      }

      if (req.method !== 'POST') {
        sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
        return;
      }

      void (async () => {
        try {
          const body = await readJsonBody(req) as {
            baseName?: unknown;
            imageDataUrl?: unknown;
            infoText?: unknown;
          };

          if (typeof body.imageDataUrl !== 'string') {
            sendJson(res, 400, { ok: false, error: '缺少有效的圖片資料' });
            return;
          }

          const match = body.imageDataUrl.match(ALLOWED_IMAGE_RE);
          if (!match) {
            sendJson(res, 400, { ok: false, error: '不支援的圖片格式' });
            return;
          }

          const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
          const imgBuffer = Buffer.from(match[2], 'base64');
          if (imgBuffer.length === 0) {
            sendJson(res, 400, { ok: false, error: '圖片內容為空' });
            return;
          }

          const infoText = typeof body.infoText === 'string' ? body.infoText.trim() : '';
          const safeBase = sanitizeBaseName(body.baseName);

          await fs.mkdir(downloadsDir, { recursive: true });
          const uniqueBase = await resolveUniqueBase(downloadsDir, safeBase, ext, infoText.length > 0);

          const imageFile = `${uniqueBase}.${ext}`;
          const imagePath = path.resolve(downloadsDir, imageFile);
          // 路徑安全防護：確保最終寫入位置嚴格位於 GenDownloads 資料夾內
          if (!imagePath.startsWith(downloadsDir + path.sep)) {
            sendJson(res, 400, { ok: false, error: '非法的檔案路徑' });
            return;
          }

          await fs.writeFile(imagePath, imgBuffer);

          let textFile: string | null = null;
          if (infoText) {
            textFile = `${uniqueBase}.txt`;
            const textPath = path.resolve(downloadsDir, textFile);
            if (!textPath.startsWith(downloadsDir + path.sep)) {
              sendJson(res, 400, { ok: false, error: '非法的文字檔路徑' });
              return;
            }
            await fs.writeFile(textPath, infoText, 'utf8');
          }

          sendJson(res, 200, { ok: true, imageFile, textFile });
        } catch (err: unknown) {
          const status = typeof (err as { statusCode?: unknown })?.statusCode === 'number'
            ? (err as { statusCode: number }).statusCode
            : 500;
          const message = err instanceof Error ? err.message : '本機存檔失敗';
          sendJson(res, status, { ok: false, error: message });
        }
      })();
    });
  };

  return {
    name: 'local-auto-save-downloads',
    configureServer(server) {
      attachMiddleware(server.middlewares, server.config.root);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares, server.config.root);
    },
  };
};

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), localAutoSavePlugin()],
  // 相對路徑，讓 GitHub Pages 子路徑（/SD-Prompt-Gen/）也能正確載入資源
  base: './',
  server: {
    host: true,
  },
});
