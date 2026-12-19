import type { HistoryItem } from '../types';
import type { NaiFormParams } from '../components/NovelAIStudio';

/** 提示詞歷史保留筆數（vite.config.ts 的本機存檔也用同一個上限） */
export const MAX_PROMPT_HISTORY = 200;

export type PromptHistoryChange =
  | { action: 'initialize'; entries: HistoryItem[] }
  | { action: 'add'; entry: HistoryItem }
  | { action: 'delete'; id: string }
  | { action: 'clear' };

export interface ImageHistoryMetadata {
  id: number;
  usedModel: string;
  seed?: number;
  text?: string;
  naiParams?: NaiFormParams;
}

export interface SavedImageHistory extends Omit<ImageHistoryMetadata, 'naiParams'> {
  file: string;
  kind: 'pose' | 'restyle' | 'nai' | 'upscale';
  hasNaiParams?: boolean;
}

let availability: Promise<boolean> | undefined;

export function checkLocalHistoryAvailable(): Promise<boolean> {
  availability ??= fetch(new URL('api/local-save/status', window.location.href), { cache: 'no-store' })
    .then(async response => response.ok && response.headers.get('content-type')?.includes('application/json') &&
      (await response.json()).history === true)
    .then(Boolean)
    .catch(() => false);
  return availability;
}

export async function updateLocalPromptHistory(change: PromptHistoryChange): Promise<HistoryItem[] | null> {
  const response = await fetch(new URL('api/local-save/prompt-history', window.location.href), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
  });
  if (response.status === 404 || response.status === 405 || !response.headers.get('content-type')?.includes('application/json')) return null;
  if (!response.ok) throw new Error('GenDownloads 的提示詞歷史無法儲存。');
  return (await response.json()).entries as HistoryItem[];
}

export async function loadSavedImageHistory(offset: number): Promise<{ entries: SavedImageHistory[]; next: number | null }> {
  const url = new URL('api/local-save/image-history', window.location.href);
  url.searchParams.set('offset', String(offset));
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error('GenDownloads 的生圖歷史無法載入。');
  return response.json();
}

export const savedImageUrl = (file: string) =>
  new URL(`api/local-save/image-history/file/${encodeURIComponent(file)}`, window.location.href).href;

export async function loadSavedNaiParams(file: string): Promise<NaiFormParams> {
  const response = await fetch(new URL(`api/local-save/image-history/params/${encodeURIComponent(file)}`, window.location.href));
  if (!response.ok) throw new Error('無法讀取這張圖片的 NovelAI 參數。');
  return (await response.json()).params;
}

export async function readResultImage(image: string): Promise<Blob> {
  const response = await fetch(image);
  if (!response.ok) throw new Error('無法讀取結果圖片。');
  return response.blob();
}

export async function resultImageDataUrl(image: string): Promise<string> {
  if (image.startsWith('data:')) return image;
  const blob = await readResultImage(image);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
