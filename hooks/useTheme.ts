import { useCallback, useEffect, useState } from 'react';

export type Theme = 'dark' | 'light' | 'paper' | 'ocean' | 'forest';

export interface ThemeMeta {
  id: Theme;
  label: string;
  description: string;
  scheme: 'dark' | 'light';
  /** 瀏覽器頂部狀態列背景色 */
  themeColor: string;
  /** 選單色球預覽：[背景色, 卡片色, 主強調色] */
  swatch: readonly [string, string, string];
}

export const THEMES: readonly ThemeMeta[] = [
  {
    id: 'dark',
    label: '星夜深紫',
    description: '深色紫夜（預設）',
    scheme: 'dark',
    themeColor: '#0b0c18',
    swatch: ['#0b0c18', '#16182a', '#8b5cf6'],
  },
  {
    id: 'light',
    label: '霧白日間',
    description: '明亮霧白',
    scheme: 'light',
    themeColor: '#f3f4f8',
    swatch: ['#f3f4f8', '#ffffff', '#7c3aed'],
  },
  {
    id: 'paper',
    label: '暖紙米杏',
    description: '護眼淺暖色調',
    scheme: 'light',
    themeColor: '#f5efe6',
    swatch: ['#f5efe6', '#fffcf7', '#b45309'],
  },
  {
    id: 'ocean',
    label: '深海青藍',
    description: '沉靜深海青藍',
    scheme: 'dark',
    themeColor: '#07111c',
    swatch: ['#07111c', '#0d1c2e', '#06b6d4'],
  },
  {
    id: 'forest',
    label: '森霧墨綠',
    description: '低疲勞翡翠墨綠',
    scheme: 'dark',
    themeColor: '#08130f',
    swatch: ['#08130f', '#0f201a', '#10b981'],
  },
] as const;

const THEME_MAP = new Map<Theme, ThemeMeta>(THEMES.map(t => [t.id, t]));
const isValidTheme = (v: unknown): v is Theme => typeof v === 'string' && THEME_MAP.has(v as Theme);

// 與 index.html 開頭的內嵌腳本使用同一個 key，避免載入時先閃一下深色
const STORAGE_KEY = 'sd_prompt_theme';

const readInitialTheme = (): Theme => {
  const fromDom = document.documentElement.dataset.theme;
  if (isValidTheme(fromDom)) return fromDom;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
};

export const useTheme = () => {
  const [theme, setThemeState] = useState<Theme>(readInitialTheme);

  useEffect(() => {
    const meta = THEME_MAP.get(theme) ?? THEMES[0];
    document.documentElement.dataset.theme = meta.id;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', meta.themeColor);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    if (!isValidTheme(next)) return;
    setThemeState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* 無痕模式等情況可能無法寫入 */
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const idx = THEMES.findIndex(t => t.id === theme);
    const next = THEMES[(idx + 1) % THEMES.length].id;
    setTheme(next);
  }, [theme, setTheme]);

  return { theme, setTheme, toggleTheme };
};
