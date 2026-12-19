import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ADULT_ARTIST_CATEGORY, DANBOORU_ARTISTS, resolveDanbooruTag, formatArtistPick, formatArtistMix,
  ARTIST_WEIGHT_MIN, ARTIST_WEIGHT_MAX, MAX_MIXED_ARTISTS,
} from '../constants';
import { ArtistPick, DanbooruArtist, PromptFormat } from '../types';
import { Palette, Search, X, Check, Globe, Sparkles, ExternalLink, ShieldCheck, ChevronDown, ArrowUp, Copy, History } from 'lucide-react';
import Popover from './Popover';

interface ArtistSelectorProps {
  selectedArtists: ArtistPick[]; // 依順序排列，越前面影響越大
  onArtistsChange: (picks: ArtistPick[]) => void;
  format: PromptFormat;
  disabled: boolean;
}

const CATEGORIES = ['全部', '極致厚塗', '日系萌系', '賽博科幻', '唯美風景', '暗黑奇幻', ADULT_ARTIST_CATEGORY];

// 常用畫師：記住用過的畫師組合（含權重），最近用的排前面
const RECENT_TAB = '常用';
const RECENT_STORAGE = 'sd_prompt_recent_artists';
const MAX_RECENT = 10;

const groupKey = (picks: ArtistPick[]) => picks.map(p => p.tag.toLowerCase()).sort().join('|');

const loadRecent = (): ArtistPick[][] => {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_STORAGE) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved
      .filter((group): group is ArtistPick[] => Array.isArray(group) && group.length > 0 &&
        group.every(p => typeof p?.tag === 'string' && Number.isFinite(p.weight)))
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
};

const lookupArtist = (tag: string): DanbooruArtist => {
  const canonicalTag = resolveDanbooruTag(tag);
  return DANBOORU_ARTISTS.find(a => a.tag.toLowerCase() === canonicalTag.toLowerCase()) ?? {
    tag: canonicalTag,
    name: canonicalTag,
    category: 'Danbooru 畫師',
    description: '自訂/檢索之 Danbooru 官方標籤',
  };
};

const ArtistSelector: React.FC<ArtistSelectorProps> = ({
  selectedArtists,
  onArtistsChange,
  format,
  disabled
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('全部');
  const [customTagInput, setCustomTagInput] = useState('');
  const [liveResults, setLiveResults] = useState<{ name: string; post_count: number }[]>([]);
  const [isSearchingOnline, setIsSearchingOnline] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);

  const [recent, setRecent] = useState<ArtistPick[][]>(loadRecent);
  useEffect(() => {
    try {
      localStorage.setItem(RECENT_STORAGE, JSON.stringify(recent));
    } catch { /* 無痕模式等情況可能無法寫入 */ }
  }, [recent]);
  // 關閉面板或開始生成時才記錄，避免把挑選途中的組合也存進去；相同畫師只留最新的權重
  const wasOpen = useRef(false);
  const wasDisabled = useRef(disabled);
  useEffect(() => {
    const finished = (wasOpen.current && !isOpen) || (!wasDisabled.current && disabled);
    wasOpen.current = isOpen;
    wasDisabled.current = disabled;
    if (!finished || !selectedArtists.length) return;
    const key = groupKey(selectedArtists);
    setRecent(list => [selectedArtists, ...list.filter(group => groupKey(group) !== key)].slice(0, MAX_RECENT));
  }, [isOpen, disabled, selectedArtists]);
  const selectedKey = groupKey(selectedArtists);

  // 推薦名單：依風格分類與搜尋篩選，再依 Danbooru 作品數由多到少排序
  const filteredArtists = useMemo(() => {
    return DANBOORU_ARTISTS.filter(artist => {
      const q = searchQuery.trim().toLowerCase();
      // 「全部」平常不列出 18+，搜尋時才一併比對
      const matchesCategory = selectedCategory === '全部'
        ? artist.category !== ADULT_ARTIST_CATEGORY || !!q
        : artist.category === selectedCategory;
      const matchesQuery = !q || 
        artist.name.toLowerCase().includes(q) ||
        artist.tag.toLowerCase().includes(q) ||
        artist.description.toLowerCase().includes(q);
      return matchesCategory && matchesQuery;
    }).sort((a, b) => (b.postCount ?? 0) - (a.postCount ?? 0));
  }, [searchQuery, selectedCategory]);

  const filteredRecent = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q
      ? recent.filter(group => group.some(p => p.tag.toLowerCase().includes(q) || lookupArtist(p.tag).name.toLowerCase().includes(q)))
      : recent;
  }, [recent, searchQuery]);

  // Live search directly querying Danbooru Category 1 (Artist) ordered by post count
  useEffect(() => {
    const rawQ = searchQuery.trim().toLowerCase();
    if (!rawQ || rawQ.length < 2) {
      setLiveResults([]);
      setIsSearchingOnline(false);
      return;
    }

    // Also resolve aliases for query if applicable (e.g. krenz_cushart -> krenz)
    const normalizedQ = resolveDanbooruTag(rawQ);

    const timer = setTimeout(async () => {
      setIsSearchingOnline(true);
      try {
        const queryTerm = normalizedQ || rawQ;
        const url = `https://danbooru.donmai.us/tags.json?search[category]=1&search[order]=count&search[name_matches]=*${encodeURIComponent(queryTerm)}*&limit=15`;
        const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            setLiveResults(data.map((item: any) => ({
              name: item.name,
              post_count: item.post_count || 0
            })));
          }
        }
      } catch (err) {
        // Fallback to local database if browser blocks cross-origin fetch
        setLiveResults([]);
      } finally {
        setIsSearchingOnline(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const [copied, setCopied] = useState(false);
  const selectedInfos = useMemo(() => selectedArtists.map(p => lookupArtist(p.tag)), [selectedArtists]);
  const isPicked = (tag: string) => selectedArtists.some(p => p.tag.toLowerCase() === resolveDanbooruTag(tag).toLowerCase());
  const isFull = selectedArtists.length >= MAX_MIXED_ARTISTS;
  const mixSyntax = formatArtistMix(selectedArtists, format);

  // 點擊切換：已選則移除，未選則加入（上限 MAX_MIXED_ARTISTS 位）
  const handleSelectArtist = (rawTag: string) => {
    const canonical = resolveDanbooruTag(rawTag);
    if (!canonical) return;
    if (isPicked(canonical)) {
      onArtistsChange(selectedArtists.filter(p => p.tag.toLowerCase() !== canonical.toLowerCase()));
      return;
    }
    if (isFull) return;
    onArtistsChange([...selectedArtists, { tag: canonical, weight: 1 }]);
  };

  const updateWeight = (index: number, weight: number) => {
    if (!Number.isFinite(weight)) return;
    const clamped = Math.min(ARTIST_WEIGHT_MAX, Math.max(ARTIST_WEIGHT_MIN, Math.round(weight * 100) / 100));
    onArtistsChange(selectedArtists.map((p, i) => (i === index ? { ...p, weight: clamped } : p)));
  };

  const moveUp = (index: number) => {
    if (index <= 0) return;
    const next = [...selectedArtists];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    onArtistsChange(next);
  };

  const removeAt = (index: number) => onArtistsChange(selectedArtists.filter((_, i) => i !== index));

  const copyMix = async () => {
    try {
      await navigator.clipboard.writeText(mixSyntax);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch { /* 剪貼簿不可用時略過 */ }
  };

  const handleApplyCustom = () => {
    if (!customTagInput.trim()) return;
    const canonical = resolveDanbooruTag(customTagInput.trim());
    if (!isPicked(canonical)) handleSelectArtist(canonical); // 手動輸入只加入，不切換移除
    setCustomTagInput('');
  };


  return (
    <>
      {/* 精簡觸發列：點擊開啟懸浮面板 */}
      <div
        ref={triggerRef}
        className={`flex h-11 w-full items-center gap-2.5 rounded-xl border px-3 transition-all ${
          isOpen
            ? 'border-fuchsia-500/60 bg-slate-900 ring-2 ring-fuchsia-500/20'
            : selectedArtists.length
              ? 'border-fuchsia-500/40 bg-fuchsia-500/[0.06] hover:border-fuchsia-500/60'
              : 'border-fg/[0.08] bg-slate-950/50 hover:border-fg/15 hover:bg-fg/[0.03]'
        } ${disabled ? 'opacity-50' : ''}`}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={() => setIsOpen(!isOpen)}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch text-left disabled:cursor-not-allowed"
        >
          <Palette size={16} className={`shrink-0 ${selectedArtists.length ? 'text-fuchsia-400' : 'text-slate-400'}`} />
          {selectedArtists.length === 1 ? (
            <>
              <span className="min-w-0 truncate text-sm font-medium text-slate-100">{selectedInfos[0].name}</span>
              <span className="hidden shrink-0 items-center gap-1 rounded border border-fuchsia-500/30 bg-fuchsia-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-fuchsia-300 sm:flex">
                <ShieldCheck size={11} className="text-emerald-400" />
                {formatArtistPick(selectedArtists[0], format)}
              </span>
            </>
          ) : selectedArtists.length > 1 ? (
            <>
              <span className="shrink-0 rounded bg-fuchsia-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-fuchsia-300">
                混合 {selectedArtists.length} 位
              </span>
              <span className="min-w-0 truncate text-sm font-medium text-slate-100">
                {selectedInfos.map(a => a.name).join(' ＋ ')}
              </span>
            </>
          ) : (
            <span className="min-w-0 truncate text-sm text-slate-400">不指定（預設原創風格）</span>
          )}
          <span className="flex-1" />
        </button>
        {selectedArtists.length > 0 && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onArtistsChange([])}
            className="shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-fg/[0.06] hover:text-rose-400"
            title="清除指定畫師"
            aria-label="清除指定畫師"
          >
            <X size={15} />
          </button>
        )}
        <ChevronDown size={16} className={`pointer-events-none shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-180 text-fuchsia-400' : ''}`} />
      </div>

      {/* 已選畫師：調整順序與權重 */}
      {selectedArtists.length > 0 && (
        <div className={`mt-2 space-y-1.5 rounded-xl border border-fuchsia-500/20 bg-fuchsia-500/[0.04] p-2.5 ${disabled ? 'pointer-events-none opacity-50' : ''}`}>
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>{selectedArtists.length > 1 ? '混合畫師權重（排越前面影響越大）' : '畫師權重（再加入其他畫師即可混合風格）'}</span>
            <button
              type="button"
              onClick={() => onArtistsChange(selectedArtists.map(p => ({ ...p, weight: 1 })))}
              className="rounded px-1.5 py-0.5 text-[11px] text-slate-400 hover:bg-fg/[0.06] hover:text-fuchsia-300"
            >
              權重歸 1
            </button>
          </div>
          {selectedArtists.map((pick, index) => (
            <div key={pick.tag} className="flex items-center gap-2">
              {selectedArtists.length > 1 && (
                <button
                  type="button"
                  onClick={() => moveUp(index)}
                  disabled={index === 0}
                  className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-fg/[0.06] hover:text-fuchsia-300 disabled:opacity-30 disabled:hover:bg-transparent"
                  title="往前移（提高影響力）"
                  aria-label={`將 ${pick.tag} 往前移`}
                >
                  <ArrowUp size={13} />
                </button>
              )}
              <span className="w-24 shrink-0 truncate font-mono text-xs text-fuchsia-300" title={selectedInfos[index]?.name}>
                {pick.tag}
              </span>
              <input
                type="range"
                min={ARTIST_WEIGHT_MIN}
                max={ARTIST_WEIGHT_MAX}
                step={0.05}
                value={pick.weight}
                onChange={e => updateWeight(index, Number(e.target.value))}
                className="min-w-0 flex-1 accent-fuchsia-500"
                aria-label={`${pick.tag} 權重`}
              />
              <input
                type="number"
                min={ARTIST_WEIGHT_MIN}
                max={ARTIST_WEIGHT_MAX}
                step={0.05}
                value={pick.weight}
                onChange={e => e.target.value !== '' && updateWeight(index, Number(e.target.value))}
                className="w-14 shrink-0 rounded-md border border-fg/[0.08] bg-slate-950/50 px-1.5 py-0.5 text-right font-mono text-xs text-slate-200 focus:border-fuchsia-500 focus:outline-none"
                aria-label={`${pick.tag} 權重數值`}
              />
              <button
                type="button"
                onClick={() => removeAt(index)}
                className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-fg/[0.06] hover:text-rose-400"
                aria-label={`移除 ${pick.tag}`}
              >
                <X size={13} />
              </button>
            </div>
          ))}
          <div className="flex items-center gap-1.5 border-t border-fg/[0.06] pt-1.5">
            <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-fuchsia-300">{mixSyntax}</code>
            <button
              type="button"
              onClick={copyMix}
              className="shrink-0 rounded p-1 text-slate-400 hover:bg-fg/[0.06] hover:text-fuchsia-300"
              title="複製畫師語法"
              aria-label="複製畫師語法"
            >
              {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
            </button>
          </div>
        </div>
      )}

      <Popover open={isOpen} onClose={() => setIsOpen(false)} anchorRef={triggerRef} minWidth={440} maxHeight={560} label="選擇畫師風格">
        <div className="flex min-h-0 flex-1 flex-col p-3 [&>*:not(.min-h-0)]:shrink-0">
          {/* Header & Verification Info */}
          <div className="flex items-center justify-between pb-2 border-b border-fg/[0.06]">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
              <Globe size={14} className="text-fuchsia-400" />
              Danbooru 官方畫師標籤庫
            </div>
            <div className="text-[11px] text-slate-400 flex items-center gap-1 font-mono">
              當前語法: <span className="text-fuchsia-400 font-bold">{format !== PromptFormat.SD ? 'NAI w::artist:...::' : 'SD (by ...:w)'}</span>
            </div>
          </div>

          {/* 混合畫師說明 */}
          <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-fuchsia-500/20 bg-fuchsia-500/[0.06] px-2.5 py-1.5 text-[11px] text-fuchsia-200">
            <span>可點選多位畫師混合風格（最多 {MAX_MIXED_ARTISTS} 位），再點一次即移除；權重在欄位下方調整。</span>
            <span className="shrink-0 font-mono font-semibold">{selectedArtists.length}/{MAX_MIXED_ARTISTS}</span>
          </div>

          {/* Search bar */}
          <div className="my-2 relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜尋 Danbooru 標籤或畫師名稱 (例如: krenz, wlop, shirabi, 監督)..."
              className="w-full bg-slate-800/80 border border-fg/[0.08] rounded-lg pl-9 pr-8 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-fuchsia-500 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Category Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 pb-2">
            {[RECENT_TAB, ...CATEGORIES].map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`text-[11px] px-2.5 py-1 rounded-full whitespace-nowrap transition-colors ${
                  selectedCategory === cat
                    ? 'bg-fuchsia-600 text-white font-medium shadow-sm'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
                }`}
              >
                {cat === RECENT_TAB ? <span className="flex items-center gap-1"><History size={11} />{cat}（{recent.length}）</span> : cat}
              </button>
            ))}
          </div>

          {/* Reset button if selected */}
          {selectedArtists.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onArtistsChange([]);
                setIsOpen(false);
              }}
              className="w-full mb-2 py-1.5 px-3 rounded-lg border border-dashed border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 text-xs flex items-center justify-center gap-1.5 transition-colors"
            >
              <X size={14} /> 清除全部畫師 (回復預設原創)
            </button>
          )}

          {/* Artist list scroll area */}
          <div className="min-h-0 flex-1 overflow-y-auto space-y-1.5 pr-1">
            {/* Live Danbooru search results if queried and has matches */}
            {searchQuery && liveResults.length > 0 && (
              <div className="mb-2 p-2 rounded-lg bg-fuchsia-950/30 border border-fuchsia-500/30">
                <div className="text-[10px] text-fuchsia-300 font-semibold mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <Globe size={11} className="text-fuchsia-400" /> Danbooru 即時檢索結果 (依作品數排序)
                  </span>
                  <span className="text-[10px] text-slate-500">點擊加入／移除官方 Tag</span>
                </div>
                <div className="space-y-1">
                  {liveResults.map((lr) => {
                    const isSelected = isPicked(lr.name);
                    return (
                      <button
                        key={lr.name}
                        type="button"
                        onClick={() => handleSelectArtist(lr.name)}
                        className={`w-full text-left p-2 rounded-lg border transition-all flex items-center justify-between text-xs ${
                          isSelected
                            ? 'bg-fuchsia-600/30 border-fuchsia-500 text-fg font-bold'
                            : 'bg-slate-800/80 hover:bg-slate-800 border-fg/[0.08] hover:border-fuchsia-500/40 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-fuchsia-300 font-semibold">{lr.name}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 border border-fg/[0.08]">
                            {lr.post_count} 篇作品
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-fuchsia-400">
                          {isSelected ? <Check size={13} /> : isFull ? '已達上限' : '加入'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 常用畫師：點一下套用整組 */}
            {selectedCategory === RECENT_TAB && (
              <>
                <div className="px-1 text-[10px] text-slate-500">最近用過的畫師組合（最多 {MAX_RECENT} 組），點一下套用整組與權重</div>
                {filteredRecent.map(group => {
                  const key = groupKey(group);
                  const isCurrent = key === selectedKey;
                  return (
                    <div
                      key={key}
                      className={`flex items-center gap-1 rounded-lg border pr-2 transition-all ${
                        isCurrent
                          ? 'border-fuchsia-500 bg-fuchsia-600/20'
                          : 'border-fg/[0.06] bg-slate-800/50 hover:border-slate-600 hover:bg-slate-800'
                      }`}
                    >
                      <button type="button" onClick={() => onArtistsChange(group)} aria-pressed={isCurrent} className="min-w-0 flex-1 p-2.5 text-left">
                        <span className="block text-xs font-semibold text-slate-100">{group.map(p => lookupArtist(p.tag).name).join(' ＋ ')}</span>
                        <span className="mt-1 block break-all font-mono text-[11px] text-fuchsia-300">{formatArtistMix(group, format)}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRecent(list => list.filter(item => groupKey(item) !== key))}
                        className="shrink-0 rounded p-1 text-slate-400 hover:bg-fg/[0.06] hover:text-rose-400"
                        title="從常用移除"
                        aria-label={`從常用移除 ${group.map(p => p.tag).join('、')}`}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  );
                })}
                {filteredRecent.length === 0 && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    {recent.length ? '常用裡沒有符合的畫師' : '還沒有紀錄，選過的畫師會自動出現在這裡'}
                  </p>
                )}
              </>
            )}

            {/* Curated 100% verified artist list */}
            {filteredArtists.length > 0 && (
              <div className="px-1 text-[10px] text-slate-500">推薦名單（依 Danbooru 作品數由多到少）</div>
            )}
            {filteredArtists.map(artist => {
              const isSelected = isPicked(artist.tag);
              return (
                <div
                  key={artist.tag}
                  className={`w-full p-2.5 rounded-lg border transition-all flex items-start justify-between gap-2 ${
                    isSelected
                      ? 'bg-fuchsia-600/20 border-fuchsia-500 text-fg'
                      : 'bg-slate-800/50 hover:bg-slate-800 border-fg/[0.06] hover:border-slate-600 text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectArtist(artist.tag)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-xs text-slate-100">
                        {artist.name}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border border-fuchsia-500/30 font-mono text-fuchsia-300 font-bold shrink-0">
                        tag: {artist.tag}
                      </span>
                      {artist.postCount !== undefined && (
                        <span className="text-[10px] text-slate-400 font-mono">
                          ({artist.postCount.toLocaleString()} 篇)
                        </span>
                      )}
                      <span className="text-[10px] text-slate-500">
                        {artist.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                      {artist.description}
                    </p>
                  </button>

                  <div className="flex flex-col items-end gap-1.5 shrink-0 pt-0.5">
                    <button
                      type="button"
                      onClick={() => handleSelectArtist(artist.tag)}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                        isSelected 
                          ? 'bg-fuchsia-600 text-white' 
                          : 'bg-slate-700 hover:bg-fuchsia-600 hover:text-white text-slate-300'
                      }`}
                    >
                      {isSelected ? '已選定' : isFull ? '已達上限' : '加入'}
                    </button>
                    <a
                      href={`https://danbooru.donmai.us/posts?tags=${encodeURIComponent(artist.tag)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] text-slate-500 hover:text-fuchsia-300 flex items-center gap-0.5"
                      title="前往 Danbooru 檢視作品"
                    >
                      Danbooru ↗
                    </a>
                  </div>
                </div>
              );
            })}

            {selectedCategory !== RECENT_TAB && filteredArtists.length === 0 && liveResults.length === 0 && (
              <div className="text-center py-6 text-slate-500 text-xs">
                {isSearchingOnline ? (
                  <div className="flex items-center justify-center gap-2 text-fuchsia-400">
                    <Sparkles size={14} className="animate-spin" />
                    正在從 Danbooru 官方資料庫比對標籤...
                  </div>
                ) : (
                  <div>
                    <p>推薦庫中未找到符合的畫師</p>
                    <p className="text-[11px] text-slate-600 mt-1">
                      可直接在下方「手動輸入 Danbooru 標籤」套用任意標籤
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Custom Tag Input Bottom Bar */}
          <div className="pt-2.5 mt-2 border-t border-fg/[0.06]">
            <div className="text-[10px] font-medium text-slate-400 mb-1 flex items-center justify-between">
              <span>手動指定 Danbooru 畫師標籤 (系統將自動規範化):</span>
              <a
                href="https://danbooru.donmai.us/artists"
                target="_blank"
                rel="noreferrer"
                className="text-fuchsia-400 hover:underline flex items-center gap-0.5 text-[10px]"
              >
                瀏覽 Danbooru 畫師庫 <ExternalLink size={10} />
              </a>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={customTagInput}
                onChange={(e) => setCustomTagInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleApplyCustom()}
                placeholder="例如輸入 krenz 或 krenz_cushart"
                className="flex-1 bg-slate-800 border border-fg/[0.08] rounded-lg px-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-fuchsia-500 font-mono"
              />
              <button
                type="button"
                onClick={handleApplyCustom}
                disabled={!customTagInput.trim() || isFull}
                className="px-3 py-1.5 bg-fuchsia-600 hover:bg-fuchsia-500 disabled:bg-slate-800 disabled:text-slate-600 text-white rounded-lg text-xs font-semibold transition-colors shrink-0"
              >
                加入標籤
              </button>
            </div>
          </div>
        </div>
      </Popover>
    </>
  );
};

export default ArtistSelector;
