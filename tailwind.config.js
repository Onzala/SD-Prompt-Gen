import defaultColors from 'tailwindcss/colors';
import plugin from 'tailwindcss/plugin';

// ==========================================
// 5 套深色／淺色主題系統
// 所有色票都對應到 CSS 變數，透過 <html data-theme="..."> 即時切換整站配色，
// 元件不需要額外撰寫多主題變體 class。
// ==========================================

const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

// 強調色：淺色主題把淺色調（文字用）換成深色調、深色調（底色用）換成淺色調，
// 500–700 保持不變，讓實心按鈕上的白字維持足夠對比。
const ACCENT_LIGHT_MAP = { 50: 950, 100: 900, 200: 800, 300: 700, 400: 600, 500: 500, 600: 600, 700: 700, 800: 200, 900: 100, 950: 50 };
const ACCENTS = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose'];

// 暖紙主題專用的主強調色（加深 500–700 以確保白字按鈕對比度）
const PAPER_PRIMARY = { ...defaultColors.amber, 500: '#d97706', 600: '#b45309', 700: '#92400e' };
const PAPER_SECONDARY = { ...defaultColors.orange, 500: '#ea580c', 600: '#c2410c', 700: '#9a3412' };

// 5 套主題定義（950 = 頁面底色、900 = 卡片、100 = 主要文字）
const THEME_DEFS = {
  // 1. 星夜深紫（預設深色）
  dark: {
    scheme: 'dark',
    fg: '#ffffff',
    slate: { 50: '#f6f7fb', 100: '#eceef5', 200: '#d6d9e6', 300: '#b3b8cc', 400: '#8a90a8', 500: '#686e87', 600: '#4d5269', 700: '#33374a', 800: '#22253a', 900: '#16182a', 950: '#0b0c18' },
    accentOverrides: {},
  },
  // 2. 霧白日間（預設淺色）
  light: {
    scheme: 'light',
    fg: '#11131f',
    slate: { 50: '#0e1019', 100: '#1b1e2c', 200: '#2b2f40', 300: '#41465a', 400: '#5b6176', 500: '#737990', 600: '#a9aebf', 700: '#d9dce6', 800: '#eceef4', 900: '#ffffff', 950: '#f3f4f8' },
    accentOverrides: {},
  },
  // 3. 暖紙米杏（護眼淺暖）
  paper: {
    scheme: 'light',
    fg: '#231b14',
    slate: { 50: '#17110b', 100: '#231b14', 200: '#322921', 300: '#463c32', 400: '#5f5346', 500: '#786b5c', 600: '#afa08c', 700: '#d8cbb8', 800: '#ebe2d4', 900: '#fffcf7', 950: '#f5efe6' },
    accentOverrides: { violet: PAPER_PRIMARY, indigo: PAPER_SECONDARY },
  },
  // 4. 深海青藍（深色青藍）
  ocean: {
    scheme: 'dark',
    fg: '#f0f7ff',
    slate: { 50: '#f6faff', 100: '#edf4fb', 200: '#d8e6f3', 300: '#b4cae0', 400: '#8aa6c4', 500: '#6482a1', 600: '#3b5978', 700: '#213c59', 800: '#152a42', 900: '#0d1c2e', 950: '#07111c' },
    accentOverrides: { violet: defaultColors.cyan, indigo: defaultColors.blue },
  },
  // 5. 森霧墨綠（深色翡翠）
  forest: {
    scheme: 'dark',
    fg: '#f0faf5',
    slate: { 50: '#f6faf8', 100: '#edf5f1', 200: '#d8e6df', 300: '#b5ccc2', 400: '#8ca89c', 500: '#658578', 600: '#3e6154', 700: '#244438', 800: '#172f26', 900: '#0f201a', 950: '#08130f' },
    accentOverrides: { violet: defaultColors.emerald, indigo: defaultColors.teal },
  },
};

const rgb = (hex) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};
const ref = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

const buildThemeVars = ({ scheme, fg, slate, accentOverrides }) => {
  const isLight = scheme === 'light';
  const vars = {
    '--c-fg': rgb(fg),
    colorScheme: scheme,
  };
  for (const shade of SHADES) {
    vars[`--c-slate-${shade}`] = rgb(slate[shade]);
  }
  for (const name of ACCENTS) {
    const palette = accentOverrides[name] ?? defaultColors[name];
    for (const shade of SHADES) {
      const mapped = isLight ? ACCENT_LIGHT_MAP[shade] : shade;
      vars[`--c-${name}-${shade}`] = rgb(palette[mapped]);
    }
  }
  return vars;
};

const colors = { slate: {}, fg: ref('fg') };
for (const shade of SHADES) {
  colors.slate[shade] = ref(`slate-${shade}`);
}
for (const name of ACCENTS) {
  colors[name] = {};
  for (const shade of SHADES) {
    colors[name][shade] = ref(`${name}-${shade}`);
  }
}

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './App.tsx', './index.tsx', './components/**/*.tsx', './hooks/**/*.ts'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '"Noto Sans TC"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors,
      boxShadow: {
        glow: '0 0 0 1px rgb(var(--c-violet-500) / .25), 0 8px 30px -8px rgb(var(--c-violet-500) / .45)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'pop-in': { from: { opacity: '0', transform: 'translateY(6px) scale(.98)' }, to: { opacity: '1', transform: 'none' } },
        'slide-in-right': { from: { transform: 'translateX(100%)' }, to: { transform: 'none' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: {
        'fade-in': 'fade-in .15s ease-out',
        'pop-in': 'pop-in .18s cubic-bezier(.2,.8,.2,1)',
        'slide-in-right': 'slide-in-right .22s cubic-bezier(.2,.8,.2,1)',
        shimmer: 'shimmer 1.6s infinite',
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      const baseStyles = {
        ':root': buildThemeVars(THEME_DEFS.dark),
      };
      for (const [id, def] of Object.entries(THEME_DEFS)) {
        if (id === 'dark') continue;
        baseStyles[`:root[data-theme="${id}"]`] = buildThemeVars(def);
      }
      addBase(baseStyles);
    }),
  ],
};
