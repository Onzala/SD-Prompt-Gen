import React, { useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import Popover from './Popover';
import { THEMES, type Theme } from '../hooks/useTheme';

interface ThemePickerProps {
  theme: Theme;
  onChange: (theme: Theme) => void;
}

/**
 * 頂部工具列的介面主題色選擇器：點擊開啟色票彈出選單，支援 5 種深／淺配色即時切換。
 */
const ThemePicker: React.FC<ThemePickerProps> = ({ theme, onChange }) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const current = THEMES.find(t => t.id === theme) ?? THEMES[0];

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(v => !v)}
        className="btn-ghost h-9 gap-1.5 px-2.5"
        title={`介面配色：${current.label}（點擊切換）`}
        aria-label={`介面配色：${current.label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span
          className="relative grid h-4 w-4 place-items-center rounded-full border border-fg/20 shadow-sm"
          style={{ backgroundColor: current.swatch[0] }}
          aria-hidden="true"
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: current.swatch[2] }}
          />
        </span>
        <span className="hidden text-xs lg:inline">{current.label}</span>
      </button>

      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={triggerRef}
        minWidth={228}
        label="選擇介面配色"
      >
        <div className="flex items-center gap-1.5 border-b border-fg/[0.06] px-3 py-2 text-[11px] font-medium text-slate-400">
          <Palette size={12} className="text-violet-300" />
          <span>介面配色（{THEMES.length} 種）</span>
        </div>
        <div className="space-y-0.5 p-1.5" role="listbox" aria-label="介面配色列表">
          {THEMES.map(item => {
            const active = item.id === theme;
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(item.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'bg-violet-500/15 text-violet-100 ring-1 ring-violet-500/35'
                    : 'text-slate-200 hover:bg-fg/[0.05]'
                }`}
              >
                {/* 雙層預覽色球：底色＋卡片斜切＋主強調圓點 */}
                <span
                  className="relative flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full border border-fg/15"
                  style={{
                    background: `linear-gradient(135deg, ${item.swatch[0]} 50%, ${item.swatch[1]} 50%)`,
                  }}
                  aria-hidden="true"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full ring-1 ring-black/20"
                    style={{ backgroundColor: item.swatch[2] }}
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-xs font-medium leading-tight">
                    <span>{item.label}</span>
                    <span className="rounded bg-fg/[0.06] px-1 py-0.5 text-[9px] font-normal text-slate-400">
                      {item.scheme === 'dark' ? '深色' : '淺色'}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] text-slate-400">
                    {item.description}
                  </span>
                </span>
                {active && <Check size={14} className="shrink-0 text-violet-300" />}
              </button>
            );
          })}
        </div>
      </Popover>
    </>
  );
};

export default ThemePicker;
