import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BarChart3, ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react';
import {
  clearNaiUsage, currentPeriodIndex, getPeriod, getPeriodStart, setPeriodStart, summarizeNaiUsage,
} from '../services/naiUsage';
import { useEscape } from '../hooks/useEscape';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const num = (n: number) => n.toLocaleString('zh-TW');
const TH = 'px-2 py-1.5 text-right font-medium first:pl-0 first:text-left last:pr-0';
const TD = 'px-2 py-1.5 text-right tabular-nums first:pl-0 first:text-left last:pr-0';

export default function NaiUsageModal({ isOpen, onClose }: Props) {
  const [start, setStart] = useState(getPeriodStart);
  const [index, setIndex] = useState(() => currentPeriodIndex(getPeriodStart()));
  const [version, setVersion] = useState(0);
  useEscape(isOpen, onClose);

  // 每次開啟都回到今天所在的那一期，並重新讀取
  useEffect(() => {
    if (!isOpen) return;
    setIndex(currentPeriodIndex(getPeriodStart()));
    setVersion(v => v + 1);
  }, [isOpen]);

  const current = currentPeriodIndex(start);
  const period = getPeriod(start, index);
  const usage = useMemo(() => summarizeNaiUsage(period.from, period.to), [period.from, period.to, version]);

  if (!isOpen) return null;

  const changeStart = (value: string) => {
    if (!value) return;
    setStart(value);
    setPeriodStart(value);
    setIndex(currentPeriodIndex(value));
  };

  const cards = [
    { label: '生圖張數', value: num(usage.total.images), note: `有生圖的天數：${usage.days.filter(d => d.images > 0).length} 天${usage.total.upscales ? `，另放大 ${num(usage.total.upscales)} 次` : ''}` },
    { label: 'Opus 免費張數', value: num(usage.total.freeImages), note: '符合免費條件的張數' },
    { label: '預估 Anlas', value: num(usage.total.anlas), note: '依當時選的方案估算' },
    { label: '沒有 Opus 的話', value: num(usage.total.noOpusAnlas), note: '同樣的圖與放大預估要花的 Anlas' },
  ];

  return createPortal(
    <div className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="NovelAI 用量紀錄" onClick={e => e.stopPropagation()}
        className="card flex max-h-[90vh] w-full max-w-2xl animate-pop-in flex-col bg-slate-900 shadow-2xl">
        <div className="card-header border-b border-fg/[0.06]">
          <h2 className="card-title"><BarChart3 size={15} className="text-violet-300" /> NovelAI 用量紀錄</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-fg" aria-label="關閉"><X size={18} /></button>
        </div>

        <div className="space-y-4 overflow-y-auto p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button type="button" className="icon-btn h-8 w-8" onClick={() => setIndex(i => i - 1)} aria-label="上一期"><ChevronLeft size={15} /></button>
              <div className="text-center">
                <div className="text-sm font-semibold tabular-nums text-slate-100">{period.from} ～ {period.to}</div>
                <div className="text-[11px] text-slate-500">
                  續約日 {period.renewal}
                  {index === current && <span className="text-amber-300">（還有 {period.daysLeft} 天）</span>}
                </div>
              </div>
              <button type="button" className="icon-btn h-8 w-8 disabled:opacity-30" disabled={index >= current} onClick={() => setIndex(i => i + 1)} aria-label="下一期"><ChevronRight size={15} /></button>
            </div>
            <label className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-slate-400">
              訂閱起算日
              <input type="date" value={start} onChange={e => changeStart(e.target.value)} className="input w-auto py-1 text-xs" />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {cards.map(card => (
              <div key={card.label} className="rounded-xl border border-fg/[0.06] bg-fg/[0.02] p-3">
                <div className="text-[11px] text-slate-400">{card.label}</div>
                <div className="mt-0.5 text-xl font-semibold tabular-nums text-slate-100">{card.value}</div>
                <div className="text-[10px] leading-snug text-slate-500">{card.note}</div>
              </div>
            ))}
          </div>

          {usage.total.images + usage.total.upscales === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">這一期還沒有紀錄。每次 NovelAI 生圖或放大成功都會自動記錄。</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-xs text-slate-300">
                  <thead className="border-b border-fg/[0.08] text-slate-500">
                    <tr><th className={TH}>模型</th><th className={TH}>張數</th><th className={TH}>放大</th><th className={TH}>免費</th><th className={TH}>預估 Anlas</th><th className={TH}>沒有 Opus</th></tr>
                  </thead>
                  <tbody>
                    {usage.models.map(row => (
                      <tr key={row.model} className="border-b border-fg/[0.05]">
                        <td className={TD}>{row.model}</td><td className={TD}>{num(row.images)}</td><td className={TD}>{num(row.upscales)}</td><td className={TD}>{num(row.freeImages)}</td>
                        <td className={TD}>{num(row.anlas)}</td><td className={TD}>{num(row.noOpusAnlas)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <details>
                <summary className="cursor-pointer text-xs text-slate-400 hover:text-fg">每日明細</summary>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full whitespace-nowrap text-xs text-slate-300">
                    <thead className="border-b border-fg/[0.08] text-slate-500">
                      <tr><th className={TH}>日期</th><th className={TH}>張數</th><th className={TH}>放大</th><th className={TH}>免費</th><th className={TH}>預估 Anlas</th><th className={TH}>沒有 Opus</th></tr>
                    </thead>
                    <tbody>
                      {usage.days.map(row => (
                        <tr key={row.date} className="border-b border-fg/[0.05]">
                          <td className={TD}>{row.date}</td><td className={TD}>{num(row.images)}</td><td className={TD}>{num(row.upscales)}</td><td className={TD}>{num(row.freeImages)}</td>
                          <td className={TD}>{num(row.anlas)}</td><td className={TD}>{num(row.noOpusAnlas)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}

          <div className="flex items-end justify-between gap-3 border-t border-fg/[0.06] pt-3">
            <p className="text-[11px] leading-relaxed text-slate-500">
              只記錄這個瀏覽器從這個 APP 成功生成或放大的圖，清除網站資料就會消失。每期以 30 天計，Anlas 是估算值；
              V5 超過 Opus 用量上限後會實際扣 Anlas，這裡無法得知，仍算成免費。
            </p>
            <button type="button" className="btn-ghost h-8 shrink-0 hover:border-rose-500/40 hover:text-rose-300"
              onClick={() => {
                if (!window.confirm('確定要清除所有期數的 NovelAI 用量紀錄嗎？清除後無法復原。')) return;
                clearNaiUsage();
                setVersion(v => v + 1);
              }}>
              <Trash2 size={12} /> 清除全部
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
