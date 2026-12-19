// ==========================================
// 線上版（GitHub Pages）沒有本機伺服器，改用瀏覽器授權的資料夾讀回歷史紀錄
// 檔案格式與 vite.config.ts 的本機存檔相同，兩邊可共用同一個 GenDownloads
// ==========================================

import type { HistoryItem } from '../types';
import type { NaiFormParams } from '../components/NovelAIStudio';
import { MAX_PROMPT_HISTORY, type ImageHistoryMetadata, type SavedImageHistory } from './localHistory';
import type { DirectoryHandleWithPermission } from './localSaveService';

const HISTORY_IMAGE_RE = /^pose-(pose|restyle|nai|upscale)-(\d{4}-\d{2}-\d{2}T\d{2})-(\d{2})-(\d{2})(?:-\d+)?\.(png|jpg|webp)$/i;
const PROMPT_HISTORY_FILE = 'prompt-history.json';
const PAGE_SIZE = 40;

const baseOf = (file: string) => file.slice(0, file.lastIndexOf('.'));

/** 檔案不存在時回傳 null，其他錯誤照常拋出 */
const readText = async (dir: FileSystemDirectoryHandle, name: string): Promise<string | null> => {
  try {
    return await (await (await dir.getFileHandle(name)).getFile()).text();
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') return null;
    throw error;
  }
};

interface RankedImage { file: string; kind: SavedImageHistory['kind']; legacyId: number }

const listImages = async (dir: FileSystemDirectoryHandle): Promise<RankedImage[]> => {
  const found: { file: string; kind: SavedImageHistory['kind']; time: number }[] = [];
  const iterable = dir as unknown as { keys: () => AsyncIterable<string> };
  for await (const file of iterable.keys()) {
    const match = file.match(HISTORY_IMAGE_RE);
    if (!match) continue;
    const time = Date.parse(`${match[2]}:${match[3]}:${match[4]}Z`);
    if (Number.isFinite(time)) found.push({ file, kind: match[1].toLowerCase() as SavedImageHistory['kind'], time });
  }
  found.sort((a, b) => b.time - a.time || b.file.localeCompare(a.file, undefined, { numeric: true }));
  let previousTime = 0;
  let sameSecond = 0;
  return found.map(({ file, kind, time }) => {
    sameSecond = time === previousTime ? sameSecond + 1 : 1;
    previousTime = time;
    return { file, kind, legacyId: time + sameSecond / 2048 };
  });
};

const readImageEntry = async (dir: FileSystemDirectoryHandle, { file, kind, legacyId }: RankedImage) => {
  const image = URL.createObjectURL(await (await dir.getFileHandle(file)).getFile());
  const raw = await readText(dir, `${baseOf(file)}.json`);
  if (raw) {
    try {
      const data = JSON.parse(raw) as Omit<ImageHistoryMetadata, 'naiParams'> & { hasNaiParams?: boolean };
      if (Number.isFinite(data?.id) && typeof data.usedModel === 'string') {
        const { id, usedModel, seed, text, hasNaiParams } = data;
        return { id, usedModel, seed, text, hasNaiParams, file, kind, image };
      }
    } catch { /* 結構化紀錄壞掉時改讀同名文字檔 */ }
  }
  const lines = ((await readText(dir, `${baseOf(file)}.txt`)) ?? '').trim().split(/\r?\n/);
  const usedModel = lines.shift() || '已存檔圖片';
  const seed = lines[0]?.match(/^seed:\s*(\d+)$/);
  if (seed) lines.shift();
  return { file, kind, image, id: legacyId, usedModel, seed: seed ? Number(seed[1]) : undefined, text: lines.join('\n') };
};

export async function loadDirectoryImageHistory(dir: FileSystemDirectoryHandle, offset: number): Promise<{
  entries: (SavedImageHistory & { image: string })[];
  next: number | null;
}> {
  const images = await listImages(dir);
  const page = await Promise.allSettled(images.slice(offset, offset + PAGE_SIZE).map(item => readImageEntry(dir, item)));
  return {
    // 單張讀取失敗（例如剛好被刪掉）不影響其他張
    entries: page.flatMap(result => (result.status === 'fulfilled' ? [result.value] : [])),
    next: offset + PAGE_SIZE < images.length ? offset + PAGE_SIZE : null,
  };
}

export async function loadDirectoryNaiParams(dir: FileSystemDirectoryHandle, file: string): Promise<NaiFormParams> {
  const raw = await readText(dir, `${baseOf(file)}.params.json`);
  if (!raw) throw new Error('無法讀取這張圖片的 NovelAI 參數。');
  return JSON.parse(raw) as NaiFormParams;
}

const isPromptHistoryEntry = (entry: HistoryItem | undefined): entry is HistoryItem =>
  !!entry && typeof entry.id === 'string' && Number.isFinite(entry.timestamp) &&
  typeof entry.inputText === 'string' && typeof entry.generatedContent === 'string';

/**
 * 把瀏覽器與資料夾的提示詞歷史合併，需要時寫回資料夾。
 * synced 是上次同步後兩邊都有的 id：之後只剩一邊有，代表另一邊刪除了；不在 synced 裡的才是新增。
 */
export async function syncDirectoryPromptHistory(
  dir: DirectoryHandleWithPermission,
  local: HistoryItem[],
  synced: ReadonlySet<string>,
): Promise<HistoryItem[]> {
  const raw = await readText(dir, PROMPT_HISTORY_FILE);
  // 檔案損毀時 JSON.parse 會拋錯，避免用不完整的資料覆蓋它
  const parsed: unknown = raw ? JSON.parse(raw) : [];
  if (!Array.isArray(parsed)) throw new Error('prompt-history.json 格式不正確');
  const disk = (parsed as HistoryItem[]).filter(isPromptHistoryEntry);
  const known = raw ? synced : new Set<string>(); // 檔案不存在就當作第一次同步
  const localIds = new Set(local.map(entry => entry.id));
  const diskIds = new Set(disk.map(entry => entry.id));
  const merged = [
    ...local.filter(entry => diskIds.has(entry.id) || !known.has(entry.id)),
    ...disk.filter(entry => !localIds.has(entry.id) && !known.has(entry.id)),
  ].sort((a, b) => b.timestamp - a.timestamp).slice(0, MAX_PROMPT_HISTORY);

  if (!raw || merged.length !== disk.length || merged.some(entry => !diskIds.has(entry.id))) {
    const handle = await dir.getFileHandle(PROMPT_HISTORY_FILE, { create: true });
    const writable = await handle.createWritable(); // 寫到暫存檔，close 時才取代原檔
    try {
      await writable.write(JSON.stringify(merged, null, 2));
      await writable.close();
    } catch (error) {
      await writable.abort().catch(() => {});
      throw error;
    }
  }
  return merged;
}
