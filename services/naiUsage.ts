// ==========================================
// NovelAI 用量紀錄（只存在使用者自己的瀏覽器 localStorage）
// 依「日期 × 模型」累計，不存提示詞與圖片；Anlas 都是估算值
// ==========================================

export interface NaiUsageCounts {
  images: number;
  upscales: number;     // 官方 Upscale 的次數（不算在生圖張數內）
  freeImages: number;   // 生圖部分符合 Opus 免費條件的張數
  anlas: number;        // 預估實際扣的 Anlas（依生圖當下選的方案）
  noOpusAnlas: number;  // 同樣的圖若沒有 Opus，預估要扣的 Anlas
}

export interface NaiUsageRecord {
  model: string;
  free: boolean;
  anlas: number;
  noOpusAnlas: number;
}

/** days['2026-11-30']['V5 Full'] = 當天該模型的累計 */
type UsageDays = Record<string, Record<string, NaiUsageCounts>>;

const DAYS_STORAGE = 'sd_prompt_nai_usage';
const START_STORAGE = 'sd_prompt_nai_usage_start';
export const DEFAULT_PERIOD_START = '2026-11-30';
export const PERIOD_DAYS = 30; // NovelAI 付款後 30 天續約
const DAY_MS = 86_400_000;

const emptyCounts = (): NaiUsageCounts => ({ images: 0, upscales: 0, freeImages: 0, anlas: 0, noOpusAnlas: 0 });

const addCounts = (target: NaiUsageCounts, source: NaiUsageCounts) => {
  target.images += source.images;
  target.upscales = (target.upscales ?? 0) + (source.upscales ?? 0); // 舊紀錄沒有這個欄位
  target.freeImages += source.freeImages;
  target.anlas += source.anlas;
  target.noOpusAnlas += source.noOpusAnlas;
};

/** 本地時區的 YYYY-MM-DD */
export const localDateKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// 日期運算一律以 UTC 計，避免時區與日光節約造成的誤差
const toDayNumber = (key: string) => Math.floor(Date.parse(`${key}T00:00:00Z`) / DAY_MS);
const fromDayNumber = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);

const loadDays = (): UsageDays => {
  try {
    const parsed = JSON.parse(localStorage.getItem(DAYS_STORAGE) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const addToDay = (model: string, add: NaiUsageCounts, date: string) => {
  const days = loadDays();
  const day = (days[date] ??= {});
  const counts = (day[model] ??= emptyCounts());
  addCounts(counts, add);
  try {
    localStorage.setItem(DAYS_STORAGE, JSON.stringify(days));
  } catch {
    /* 無痕模式或空間不足時不影響生圖 */
  }
};

export const recordNaiUsage = (record: NaiUsageRecord, date = localDateKey()) =>
  addToDay(record.model, {
    images: 1, upscales: 0, freeImages: record.free ? 1 : 0, anlas: record.anlas, noOpusAnlas: record.noOpusAnlas,
  }, date);

/** Upscale 沒有 Opus 免費額度，所以有沒有 Opus 都是同樣的 Anlas */
export const recordNaiUpscale = (anlas: number, date = localDateKey()) =>
  addToDay('Upscale 2×', { ...emptyCounts(), upscales: 1, anlas, noOpusAnlas: anlas }, date);

export const clearNaiUsage = () => {
  try {
    localStorage.removeItem(DAYS_STORAGE);
  } catch {
    /* ignore */
  }
};

export const getPeriodStart = (): string => {
  try {
    const saved = localStorage.getItem(START_STORAGE);
    return saved && !Number.isNaN(toDayNumber(saved)) ? saved : DEFAULT_PERIOD_START;
  } catch {
    return DEFAULT_PERIOD_START;
  }
};

export const setPeriodStart = (key: string) => {
  try {
    localStorage.setItem(START_STORAGE, key);
  } catch {
    /* ignore */
  }
};

export interface NaiUsagePeriod {
  from: string;
  to: string;       // 最後一天（含）
  renewal: string;  // 續約日 = 下一期第一天
  daysLeft: number; // 距離續約日的天數
}

/** 今天所在的期數（訂閱起算日那期為 0） */
export const currentPeriodIndex = (start: string, today = localDateKey()) =>
  Math.floor((toDayNumber(today) - toDayNumber(start)) / PERIOD_DAYS);

export const getPeriod = (start: string, index: number, today = localDateKey()): NaiUsagePeriod => {
  const first = toDayNumber(start) + index * PERIOD_DAYS;
  return {
    from: fromDayNumber(first),
    to: fromDayNumber(first + PERIOD_DAYS - 1),
    renewal: fromDayNumber(first + PERIOD_DAYS),
    daysLeft: first + PERIOD_DAYS - toDayNumber(today),
  };
};

export interface NaiUsageSummary {
  total: NaiUsageCounts;
  models: (NaiUsageCounts & { model: string })[];
  days: (NaiUsageCounts & { date: string })[];
}

export const summarizeNaiUsage = (from: string, to: string): NaiUsageSummary => {
  const total = emptyCounts();
  const models = new Map<string, NaiUsageCounts>();
  const days: NaiUsageSummary['days'] = [];
  for (const [date, byModel] of Object.entries(loadDays())) {
    if (date < from || date > to) continue;
    const day = { date, ...emptyCounts() };
    for (const [model, counts] of Object.entries(byModel)) {
      addCounts(day, counts);
      addCounts(total, counts);
      if (!models.has(model)) models.set(model, emptyCounts());
      addCounts(models.get(model)!, counts);
    }
    days.push(day);
  }
  return {
    total,
    models: [...models].map(([model, counts]) => ({ model, ...counts })).sort((a, b) => b.images - a.images),
    days: days.sort((a, b) => b.date.localeCompare(a.date)),
  };
};
