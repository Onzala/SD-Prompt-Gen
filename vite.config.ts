import { spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { MAX_PROMPT_HISTORY, type ImageHistoryMetadata, type PromptHistoryChange, type SavedImageHistory } from './services/localHistory';
import type { HistoryItem } from './types';

// 單次自動存檔請求上限（50 MB，足以容納高解析度 PNG base64）
const MAX_BODY_BYTES = 50 * 1024 * 1024;
const ALLOWED_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i;
const HISTORY_IMAGE_RE = /^pose-(pose|restyle|nai|upscale)-(\d{4}-\d{2}-\d{2}T\d{2})-(\d{2})-(\d{2})(?:-\d+)?\.(png|jpg|webp)$/i;
const PAGE_SIZE = 40;

const isLocalHistoryRequest = (req: IncomingMessage): boolean => {
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) return false;
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers.host ?? '')) return false;
  if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}` && req.headers.origin !== `https://${req.headers.host}`) return false;
  return !req.headers['sec-fetch-site'] || ['same-origin', 'none'].includes(req.headers['sec-fetch-site']);
};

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

async function readHistoryText(file: string): Promise<string> {
  try {
    const info = await fs.lstat(file);
    return info.isFile() ? await fs.readFile(file, 'utf8') : '';
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return '';
  }
}

const isPromptHistoryEntry = (entry: HistoryItem | undefined): entry is HistoryItem =>
  !!entry && typeof entry.id === 'string' && Number.isFinite(entry.timestamp) &&
  typeof entry.inputText === 'string' && typeof entry.generatedContent === 'string';

async function loadImageHistory(dir: string, offset: number) {
  const files = await fs.readdir(dir, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const candidates = files.flatMap(file => {
    const match = file.isFile() && file.name.match(HISTORY_IMAGE_RE);
    if (!match) return [];
    const [, kind, hour, minute, second] = match;
    const time = Date.parse(`${hour}:${minute}:${second}Z`);
    return Number.isFinite(time) ? [{ file: file.name, kind: kind as SavedImageHistory['kind'], time }] : [];
  }).sort((a, b) => b.time - a.time || b.file.localeCompare(a.file, undefined, { numeric: true }));
  let previousTime = 0;
  let sameSecond = 0;
  const ranked = candidates.map(candidate => {
    sameSecond = candidate.time === previousTime ? sameSecond + 1 : 1;
    previousTime = candidate.time;
    return { ...candidate, legacyId: candidate.time + sameSecond / 2048 };
  });
  const entries = await Promise.all(ranked.slice(offset, offset + PAGE_SIZE).map(async ({ file, kind, legacyId }): Promise<SavedImageHistory> => {
    const base = path.join(dir, file.slice(0, file.lastIndexOf('.')));
    const raw = await readHistoryText(`${base}.json`);
    if (raw) {
      try {
        const data = JSON.parse(raw) as Omit<ImageHistoryMetadata, 'naiParams'> & { hasNaiParams?: boolean };
        if (Number.isFinite(data?.id) && typeof data.usedModel === 'string') {
          const { id, usedModel, seed, text, hasNaiParams } = data;
          return { id, usedModel, seed, text, hasNaiParams, file, kind };
        }
      } catch { /* Use the accompanying text file if the structured record is unreadable. */ }
    }
    const lines = (await readHistoryText(`${base}.txt`)).trim().split(/\r?\n/);
    const usedModel = lines.shift() || '已存檔圖片';
    const seed = lines[0]?.match(/^seed:\s*(\d+)$/);
    if (seed) lines.shift();
    return { file, kind, id: legacyId, usedModel, seed: seed ? Number(seed[1]) : undefined, text: lines.join('\n') };
  }));
  return { entries, next: offset + PAGE_SIZE < candidates.length ? offset + PAGE_SIZE : null };
}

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
    let promptWrites = Promise.resolve();
    let imageWrites = Promise.resolve();

    middlewares.use((req, res, next) => {
      const urlPath = (req.url ?? '').split('?')[0];
      let decodedPath: string;
      try {
        decodedPath = decodeURIComponent(urlPath).replace(/\\/g, '/');
      } catch {
        sendJson(res, 400, { ok: false });
        return;
      }
      if (/(?:^|\/)(?:GenDownloads|Downloads)(?:\/|$)/i.test(decodedPath)) {
        sendJson(res, 403, { ok: false });
        return;
      }
      const promptRoute = '/api/local-save/prompt-history';
      const imageRoute = '/api/local-save/image-history';
      if (urlPath === promptRoute || urlPath === imageRoute || urlPath.startsWith(`${imageRoute}/`)) {
        if (!isLocalHistoryRequest(req)) {
          sendJson(res, 403, { ok: false });
          return;
        }
        const handleHistory = async () => {
          if (urlPath === promptRoute && req.method === 'POST') {
            const change = await readJsonBody(req) as PromptHistoryChange;
            const write = promptWrites.then(async () => {
              const file = path.join(downloadsDir, 'prompt-history.json');
              const raw = await readHistoryText(file);
              const rows = raw ? JSON.parse(raw) as HistoryItem[] : [];
              let entries: HistoryItem[];
              if (change?.action === 'initialize' && Array.isArray(change.entries)) {
                if (raw) return rows;
                entries = change.entries.filter(isPromptHistoryEntry);
                // Establish the file even when empty so a cleared history is never migrated again.
              } else if (change?.action === 'add' && isPromptHistoryEntry(change.entry)) {
                entries = [change.entry, ...rows.filter(row => row.id !== change.entry.id)];
              } else if (change?.action === 'delete' && typeof change.id === 'string') {
                entries = rows.filter(row => row.id !== change.id);
              } else if (change?.action === 'clear') {
                entries = [];
              } else {
                throw Object.assign(new Error('無效的歷史紀錄操作'), { statusCode: 400 });
              }
              entries = entries.slice(0, MAX_PROMPT_HISTORY);
              await fs.mkdir(downloadsDir, { recursive: true });
              const temp = `${file}.${process.pid}.tmp`;
              await fs.writeFile(temp, JSON.stringify(entries, null, 2));
              await fs.rename(temp, file);
              return entries;
            });
            promptWrites = write.then(() => {}, () => {});
            sendJson(res, 200, { entries: await write });
          } else if (urlPath === imageRoute && req.method === 'GET') {
            const offset = Number(new URL(req.url!, 'http://localhost').searchParams.get('offset') ?? 0);
            if (!Number.isSafeInteger(offset) || offset < 0) {
              sendJson(res, 400, { ok: false });
              return;
            }
            sendJson(res, 200, await loadImageHistory(downloadsDir, offset));
          } else if (req.method === 'GET' && urlPath.startsWith(`${imageRoute}/`)) {
            const [mode, file, extra] = urlPath.slice(imageRoute.length + 1).split('/');
            if (extra !== undefined || !file || (mode !== 'file' && mode !== 'params')) {
              sendJson(res, 404, { ok: false });
              return;
            }
            const match = file.match(HISTORY_IMAGE_RE);
            const location = match && path.join(downloadsDir, file);
            if (!location || !match || !(await fs.lstat(location).catch(() => null))?.isFile()) {
              sendJson(res, 404, { ok: false });
              return;
            }
            if (mode === 'params') {
              const raw = await readHistoryText(location.slice(0, location.lastIndexOf('.')) + '.params.json');
              const params = raw ? JSON.parse(raw) : undefined;
              sendJson(res, params ? 200 : 404, { params });
              return;
            }
            res.setHeader('Content-Type', match[5] === 'jpg' ? 'image/jpeg' : `image/${match[5]}`);
            res.setHeader('Cache-Control', 'private, no-store');
            const stream = createReadStream(location);
            stream.on('error', () => res.destroy());
            res.on('close', () => stream.destroy());
            stream.pipe(res);
          } else {
            sendJson(res, 405, { ok: false });
          }
        };
        void handleHistory().catch(error => sendJson(res, error.statusCode ?? 500, { ok: false, error: '本機歷史紀錄讀寫失敗' }));
        return;
      }

      if (urlPath === '/api/local-save/status' && req.method === 'GET') {
        sendJson(res, 200, { ok: true, dir: 'GenDownloads', history: isLocalHistoryRequest(req) });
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
            history?: ImageHistoryMetadata;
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

          const write = imageWrites.then(async () => {
            await fs.mkdir(downloadsDir, { recursive: true });
            const uniqueBase = await resolveUniqueBase(downloadsDir, safeBase, ext, infoText.length > 0);
            const imageFile = `${uniqueBase}.${ext}`;
            const imagePath = path.resolve(downloadsDir, imageFile);
            if (!imagePath.startsWith(downloadsDir + path.sep)) {
              sendJson(res, 400, { ok: false, error: '非法的檔案路徑' });
              return;
            }
            const textFile = infoText ? `${uniqueBase}.txt` : null;
            if (textFile) await fs.writeFile(path.join(downloadsDir, textFile), infoText, 'utf8');
            if (isLocalHistoryRequest(req) && body.history && HISTORY_IMAGE_RE.test(imageFile)) {
              const { id, usedModel, seed, text, naiParams } = body.history;
              if (naiParams) await fs.writeFile(path.join(downloadsDir, `${uniqueBase}.params.json`), JSON.stringify(naiParams));
              await fs.writeFile(path.join(downloadsDir, `${uniqueBase}.json`), JSON.stringify({
                id, usedModel, seed, text, hasNaiParams: !!naiParams,
              }));
            }
            const temporaryImage = `${imagePath}.${process.pid}.tmp`;
            await fs.writeFile(temporaryImage, imgBuffer);
            await fs.rename(temporaryImage, imagePath);
            sendJson(res, 200, { ok: true, imageFile, textFile });
          });
          imageWrites = write.catch(() => {});
          await write;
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
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/GenDownloads/**', '**/Downloads/**'] },
  },
});
