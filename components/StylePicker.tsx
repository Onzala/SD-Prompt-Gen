import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight, Maximize2, Search, SwatchBook, X } from 'lucide-react';
import {
  MAX_STYLES, STYLE_GALLERY_REPO, STYLE_GALLERY_URL, loadStyleCatalog, sectionLabel, type StyleEntry,
} from '../services/styleGallery';

interface Props {
  selected: StyleEntry[];
  onChange: (styles: StyleEntry[]) => void;
  disabled?: boolean;
}

const SELECTED = '__selected';

export default function StylePicker({ selected, onChange, disabled }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<StyleEntry[] | null>(null);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [section, setSection] = useState('');
  const [detailName, setDetailName] = useState<string | null>(null);

  const load = () => {
    setError(false);
    loadStyleCatalog().then(setItems, () => setError(true));
  };
  const open = () => { setIsOpen(true); if (!items) load(); };
  const close = () => { setIsOpen(false); setDetailName(null); };

  const sections = useMemo(() => [...new Set((items ?? []).map(s => s.section))], [items]);
  const isOn = (s: StyleEntry) => selected.some(x => x.name === s.name);
  const full = selected.length >= MAX_STYLES;
  const toggle = (s: StyleEntry) => {
    if (isOn(s)) onChange(selected.filter(x => x.name !== s.name));
    else if (!full) onChange([...selected, s]);
  };

  const filtered = useMemo(() => {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const base = section === SELECTED ? selected : (items ?? []).filter(s => !section || s.section === section);
    if (!terms.length) return base;
    const hit = base.filter(s => {
      const text = `${s.name} ${sectionLabel(s.section)} ${s.prompt}`.toLowerCase();
      return terms.every(t => text.includes(t));
    });
    // 名稱符合的排前面
    const byName = (s: StyleEntry) => (terms.every(t => s.name.toLowerCase().includes(t)) ? 0 : 1);
    return [...hit].sort((a, b) => byName(a) - byName(b));
  }, [items, section, query, selected]);

  const detailIndex = filtered.findIndex(s => s.name === detailName);
  const detail = detailIndex >= 0 ? filtered[detailIndex] : null;
  const move = (step: number) =>
    setDetailName(filtered[(detailIndex + step + filtered.length) % filtered.length]?.name ?? null);

  // Esc 先關大圖再關選單；大圖可用左右鍵切換
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (detail) setDetailName(null);
        else close();
      } else if (detail && e.key === 'ArrowLeft') move(-1);
      else if (detail && e.key === 'ArrowRight') move(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const tabClass = (on: boolean) => `rounded-md border px-2 py-1 text-[11px] ${on
    ? 'border-violet-500/50 bg-violet-500/20 text-violet-200' : 'border-fg/[0.08] text-slate-400 hover:text-fg'}`;

  return (
    <div>
      <div className="field-label">
        <span>風格圖庫</span>
        {selected.length > 0 && <span className="text-violet-300">已選 {selected.length}／{MAX_STYLES}</span>}
      </div>
      <button type="button" disabled={disabled} onClick={open} aria-haspopup="dialog"
        className="flex h-11 w-full items-center gap-2.5 rounded-xl border border-fg/[0.08] bg-slate-950/50 px-3 text-left transition-all hover:border-fg/15 hover:bg-fg/[0.03] disabled:cursor-not-allowed disabled:opacity-50">
        <SwatchBook size={16} className="shrink-0 text-violet-400" />
        <span className="min-w-0 flex-1 truncate text-sm text-slate-400">看圖挑選風格</span>
        <ChevronRight size={16} className="shrink-0 text-slate-400" />
      </button>

      {selected.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {selected.map(s => (
            <div key={s.name} className="flex max-w-full items-center gap-2 rounded-lg border border-violet-500/30 bg-violet-500/10 py-1 pl-1 pr-2" title={s.prompt}>
              <img src={s.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-10 w-10 shrink-0 rounded object-cover" />
              <span className="min-w-0 truncate text-xs text-violet-200">{s.name}</span>
              <button type="button" disabled={disabled} onClick={() => toggle(s)} aria-label={`移除風格 ${s.name}`}
                className="shrink-0 rounded-full p-0.5 text-slate-400 hover:text-fg disabled:opacity-40"><X size={13} /></button>
            </div>
          ))}
        </div>
      )}

      {isOpen && createPortal(
        <div className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-black/60 p-2 backdrop-blur-sm sm:items-center sm:p-4"
          onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
          <div role="dialog" aria-modal="true" aria-label="風格圖庫"
            className="relative flex h-[90vh] w-full max-w-5xl animate-pop-in flex-col overflow-hidden rounded-2xl border border-fg/[0.08] bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-fg/[0.06] px-4 py-3">
              <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-100">
                <SwatchBook size={16} className="shrink-0 text-violet-400" />
                <span className="shrink-0">風格圖庫</span>
                <span className="truncate text-[11px] font-normal text-slate-500">已選 {selected.length}／{MAX_STYLES}，先選的為主</span>
              </h3>
              <span className="flex shrink-0 gap-2">
                {selected.length > 0 && <button type="button" className="btn-ghost h-8 px-3" onClick={() => onChange([])}>清除</button>}
                <button type="button" onClick={close} className="btn-primary h-8 px-4">完成</button>
              </span>
            </div>

            <div className="space-y-2 border-b border-fg/[0.06] px-4 py-3">
              <label className="relative block">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input type="search" className="input py-1.5 pl-8 text-xs" value={query} onChange={e => setQuery(e.target.value)}
                  placeholder="搜尋英文名稱或描述，例如 watercolor" aria-label="搜尋風格" />
              </label>
              <div className="flex flex-wrap gap-1" role="group" aria-label="風格分類">
                {['', ...sections].map(id => (
                  <button key={id} type="button" aria-pressed={section === id} className={tabClass(section === id)} onClick={() => setSection(id)}>
                    {id ? sectionLabel(id) : '全部'}
                  </button>
                ))}
                <button type="button" aria-pressed={section === SELECTED} className={tabClass(section === SELECTED)} onClick={() => setSection(SELECTED)}>
                  已選 {selected.length}
                </button>
                {items && <span role="status" className="ml-auto self-center text-[11px] text-slate-500">{filtered.length} 種</span>}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {error && <button type="button" onClick={load} className="text-xs text-amber-300 underline">圖庫載入失敗，重試</button>}
              {!items && !error && <p role="status" className="text-xs text-slate-400">正在讀取圖庫…</p>}
              {items && filtered.length === 0 && <p className="py-8 text-center text-xs text-slate-500">沒有符合的風格</p>}
              <div key={`${section}/${query}`} className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-5">
                {filtered.map(s => {
                  const on = isOn(s);
                  const order = selected.findIndex(x => x.name === s.name) + 1;
                  return (
                    <div key={s.name} className={`relative overflow-hidden rounded-lg border ${on ? 'border-violet-400 ring-2 ring-violet-500/60' : 'border-fg/[0.08] hover:border-fg/25'}`}>
                      <button type="button" role="checkbox" aria-checked={on} aria-label={s.name} disabled={!on && full}
                        onClick={() => toggle(s)} title={!on && full ? `最多選 ${MAX_STYLES} 種` : s.name}
                        className="block w-full text-left disabled:cursor-not-allowed disabled:opacity-40">
                        <img src={s.thumb} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="aspect-square w-full bg-slate-950 object-cover" />
                        <span className="block truncate px-2 py-1.5 text-[11px] text-slate-200">{s.name}</span>
                      </button>
                      {on && <span className="pointer-events-none absolute left-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-violet-500 text-[11px] font-semibold text-white">{order}</span>}
                      <button type="button" onClick={() => setDetailName(s.name)} aria-label={`放大 ${s.name}`}
                        className="absolute right-1.5 top-1.5 rounded-md bg-black/60 p-1.5 text-white hover:bg-black/80"><Maximize2 size={12} /></button>
                    </div>
                  );
                })}
              </div>
              <p className="mt-4 text-[11px] text-slate-500">
                圖片與風格詞來自 <a href={STYLE_GALLERY_URL} target="_blank" rel="noreferrer" className="underline">Clio Style Library</a>
                （風格詞：u/Dear-Spend-2865）· <a href={STYLE_GALLERY_REPO} target="_blank" rel="noreferrer" className="underline">作者與授權</a>
                。預覽圖由 KREA 2 生成，其他模型的效果會有差異。
              </p>
            </div>

            {detail && (
              <div role="dialog" aria-label={`風格 ${detail.name}`} className="absolute inset-0 z-10 flex flex-col bg-slate-900">
                <div className="flex items-center justify-between gap-2 border-b border-fg/[0.06] px-4 py-3">
                  <span className="min-w-0 truncate text-sm font-semibold text-slate-100">
                    {detail.name}
                    <span className="ml-2 text-[11px] font-normal text-slate-500">{sectionLabel(detail.section)} · {detailIndex + 1}／{filtered.length}</span>
                  </span>
                  <button type="button" onClick={() => setDetailName(null)} className="icon-btn h-8 w-8 shrink-0" aria-label="返回圖庫"><X size={16} /></button>
                </div>
                <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-4 md:grid-cols-2">
                  <img src={detail.thumb} alt={detail.name} referrerPolicy="no-referrer" className="aspect-square w-full rounded-xl bg-slate-950 object-cover" />
                  <p className="text-xs leading-relaxed text-slate-300">{detail.prompt}</p>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-fg/[0.06] px-4 py-3">
                  <button type="button" className="btn-ghost h-9 px-3" onClick={() => move(-1)} aria-label="上一個風格"><ChevronLeft size={15} /></button>
                  <button type="button" className="btn-primary h-9 px-5" disabled={!isOn(detail) && full} onClick={() => toggle(detail)}>
                    {isOn(detail) ? <><Check size={14} /> 取消套用</> : full ? `最多選 ${MAX_STYLES} 種` : '套用這個風格'}
                  </button>
                  <button type="button" className="btn-ghost h-9 px-3" onClick={() => move(1)} aria-label="下一個風格"><ChevronRight size={15} /></button>
                </div>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
