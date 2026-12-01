// 風格圖庫：目錄與縮圖即時讀取自 Clio Style Library，不複製進本專案
const BASE = 'https://lumenastrum.github.io/clio-style-preview/';
export const STYLE_GALLERY_URL = `${BASE}gallery/`;
export const STYLE_GALLERY_REPO = 'https://github.com/lumenastrum/clio-style-preview#credits';
export const MAX_STYLES = 3;

export interface StyleEntry {
  name: string;
  prompt: string;
  section: string;
  thumb: string;
}

export type StyleDetail = 'short' | 'full';

const SECTION_LABELS: Record<string, string> = {
  Anime: '動漫', Cartoon: '卡通', Comics: '漫畫', Drawing: '素描插畫', Photography: '攝影', Design: '設計',
  '3D Render': '3D／立體', 'Digital Painting': '數位繪畫', 'Cover Art': '封面藝術', Painting: '繪畫',
};
export const sectionLabel = (section: string) => SECTION_LABELS[section] ?? section;

const isStyle = (s: any): s is StyleEntry =>
  !!s && ['name', 'prompt', 'section', 'thumb'].every(k => typeof s[k] === 'string');

const fetchJson = async (path: string) => {
  const res = await fetch(BASE + path, { referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error(`風格圖庫讀取失敗（${res.status}）`);
  return res.json();
};

let catalog: Promise<StyleEntry[]> | undefined;
export const loadStyleCatalog = () => {
  catalog ??= Promise.all([fetchJson('styles.json'), fetchJson('gallery/manifest.json')]).then(([styles, manifest]) => {
    // 縮圖檔名會替換特殊字元，所以要查 manifest
    const thumbs = new Map<string, string>();
    for (const section of Object.values<any>(manifest.sections ?? {})) {
      for (const img of section.images ?? []) {
        if (!thumbs.has(img.style)) thumbs.set(img.style, `${BASE}gallery/${encodeURI(img.thumb || img.file)}`);
      }
    }
    return (styles as any[]).map(s => ({ ...s, thumb: thumbs.get(s.name) ?? '' })).filter(isStyle);
  }).catch(err => {
    catalog = undefined; // 失敗後可重試
    throw err;
  });
  return catalog;
};

export const loadSelectedStyles = (key: string): StyleEntry[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter(isStyle).slice(0, MAX_STYLES) : [];
  } catch {
    return [];
  }
};

export const saveSelectedStyles = (key: string, styles: StyleEntry[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(styles));
  } catch {
    /* 無痕模式等情況可能無法寫入 */
  }
};

// 精簡：只取開頭約 160 字，在逗號或句號處截斷
const shorten = (text: string) => {
  if (text.length <= 160) return text;
  const head = text.slice(0, 160);
  const cut = Math.max(head.lastIndexOf(', '), head.lastIndexOf('. '));
  return head.slice(0, cut > 60 ? cut : head.lastIndexOf(' '));
};

/** 加到 NovelAI 基本 prompt 的風格文字；移除會被當成權重或分隔語法的符號 */
export const stylesToPrompt = (styles: StyleEntry[], detail: StyleDetail) =>
  styles.map(s => `Style: ${s.name}: ${detail === 'short' ? shorten(s.prompt.trim()) : s.prompt.trim()}`
    .replace(/::+/g, ':').replace(/[{}[\]|]/g, ' ').replace(/\bText:/g, 'Text').replace(/[\s.,]+$/, '')).join('. ');
