import type { PoseWearReference } from './services/posewear';
import type { StyleEntry } from './services/styleGallery';

export enum GeminiModel {
  FLASH_LITE_LATEST = 'gemini-flash-lite-latest',
  FLASH_3_8 = 'gemini-3.8-flash',
  PRO_3_1 = 'gemini-3.1-pro-preview',
  FLASH_LITE_3_1 = 'gemini-3.1-flash-lite',
  FLASH_LATEST = 'gemini-flash-latest'
}

export enum PromptFormat {
  SD = 'SD',   // Stable Diffusion (WebUI / ComfyUI)
  NAI = 'NAI',
  NAI_NATURAL = 'NAI_NATURAL',
}

export interface DanbooruArtist {
  tag: string;         // Danbooru tag name, e.g. "wlop"
  name: string;        // Display name in Chinese / English, e.g. "WLOP (王凌)"
  category: string;    // Category e.g. "極致厚塗", "日系萌系", "賽博科幻", "唯美風景", "暗黑奇幻"
  description: string; // Brief style description
  popular?: boolean;
  postCount?: number;  // Verified post count on Danbooru
}

// 混合畫師：tag 為 Danbooru 規範標籤，weight 為權重（1 = 原始權重）
export interface ArtistPick {
  tag: string;
  weight: number;
}

export interface PromptResponse {
  markdown: string;
  rawText: string;
}

export interface ImageAttachment {
  base64: string;
  mimeType: string;
}

export interface HistoryItem {
  id: string;
  timestamp: number;
  inputText: string;
  generatedContent: string;
  model: GeminiModel | string;
  hasImage: boolean;
  format?: PromptFormat;
  artist?: string;          // 舊版單一畫師紀錄
  artists?: ArtistPick[];   // 混合畫師
  poseWearReferences?: PoseWearReference[];
  templateIds?: string[];   // 當時套用的模板
  styles?: StyleEntry[];    // 當時套用的圖庫風格
}

export interface ModificationSuggestion {
  label: string;
  action: string;
  description: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** 從「產生 Prompt」頁送到 NovelAI 生圖頁的內容（nonce 每次送出都不同，用來觸發匯入） */
export interface NaiImportRequest {
  positive: string;
  negative: string;
  nonce: number;
  naturalLanguage?: boolean;
}
