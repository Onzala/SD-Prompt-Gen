import { useRef, useState } from 'react';
import { Check, Copy, LayoutTemplate, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import Popover from './Popover';
import { TEMPLATE_GROUPS, resolveTemplates, toggleTemplate, type PromptTemplate, type TemplateGroupId } from '../services/promptTemplates';

interface Props {
  templates: PromptTemplate[];
  selected: string[];
  onSelectedChange: (ids: string[]) => void;
  onCustomChange: (custom: PromptTemplate[]) => void;
  disabled?: boolean;
}

interface Draft {
  id: string | null; // null = 新增
  group: TemplateGroupId;
  label: string;
  instruction: string;
}

export default function TemplatePicker({ templates, selected, onSelectedChange, onCustomChange, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<TemplateGroupId | 'all'>('all');
  const keyword = query.trim().toLowerCase();
  const matches = (t: PromptTemplate) => !keyword || `${t.label} ${t.description}`.toLowerCase().includes(keyword);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const active = resolveTemplates(selected, templates);
  const custom = templates.filter(t => t.custom);

  const close = () => { setOpen(false); setDraft(null); setQuery(''); };

  const saveDraft = () => {
    if (!draft || !draft.label.trim() || !draft.instruction.trim()) return;
    const template: PromptTemplate = {
      id: draft.id ?? `custom-${Date.now()}`, group: draft.group, label: draft.label.trim(),
      instruction: draft.instruction.trim(), description: draft.instruction.trim(), custom: true,
    };
    const next = draft.id ? custom.map(t => (t.id === draft.id ? template : t)) : [...custom, template];
    onCustomChange(next);
    // 新增的直接勾選；編輯時若換了組，重新套用單選規則
    const all = [...templates.filter(t => !t.custom), ...next];
    if (!draft.id || selected.includes(draft.id)) {
      onSelectedChange(toggleTemplate(selected.filter(id => id !== template.id), template, all));
    }
    setDraft(null);
  };

  const remove = (template: PromptTemplate) => {
    if (!window.confirm(`確定要刪除自訂模板「${template.label}」嗎？`)) return;
    onCustomChange(custom.filter(t => t.id !== template.id));
    onSelectedChange(selected.filter(id => id !== template.id));
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button ref={anchorRef} type="button" disabled={disabled} onClick={() => (open ? close() : setOpen(true))}
        aria-haspopup="dialog" aria-expanded={open} className="btn-ghost h-8 px-2.5 text-xs">
        <LayoutTemplate size={13} className="text-violet-300" /> 套用模板{active.length > 0 && `（${active.length}）`}
      </button>
      {active.map(t => (
        <span key={t.id} className="chip border-violet-500/30 bg-violet-500/10 text-violet-200" title={t.description}>
          {t.label}
          <button type="button" disabled={disabled} onClick={() => onSelectedChange(selected.filter(id => id !== t.id))}
            className="-mr-0.5 rounded-full p-0.5 hover:bg-fg/10" aria-label={`移除模板 ${t.label}`}>
            <X size={11} />
          </button>
        </span>
      ))}

      <Popover open={open} onClose={close} anchorRef={anchorRef} minWidth={460} maxHeight={600} label="選擇模板">
        {draft ? (
          <div className="space-y-3 overflow-y-auto p-3">
            <p className="text-xs font-semibold text-slate-100">{draft.id ? '編輯自訂模板' : '新增自訂模板'}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="min-w-0">
                <span className="field-label">名稱</span>
                <input className="input text-xs" value={draft.label} maxLength={30} autoFocus
                  onChange={e => setDraft({ ...draft, label: e.target.value })} placeholder="例如：兩格 3:2" />
              </label>
              <label className="min-w-0">
                <span className="field-label">分類</span>
                <select className="input text-xs" value={draft.group}
                  onChange={e => setDraft({ ...draft, group: e.target.value as TemplateGroupId })}>
                  {TEMPLATE_GROUPS.map(g => <option key={g.id} value={g.id}>{g.label}{g.multi ? '（可複選）' : ''}</option>)}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="field-label">內容（中文、英文都可以）</span>
              <textarea className="input min-h-[110px] resize-y text-xs leading-relaxed" value={draft.instruction}
                onChange={e => setDraft({ ...draft, instruction: e.target.value })}
                placeholder="例如：兩格漫畫，左右排列，左格寬度是右格的 1.5 倍，左右之間保留細邊界。" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost h-8 px-3" onClick={() => setDraft(null)}>取消</button>
              <button type="button" className="btn-primary h-8 px-3" disabled={!draft.label.trim() || !draft.instruction.trim()} onClick={saveDraft}>儲存</button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 border-b border-fg/[0.06] px-3 py-2">
              <span className="text-[11px] text-slate-500">模板管版面與呈現，故事寫在畫面需求</span>
              <span className="flex shrink-0 gap-1">
                {active.length > 0 && <button type="button" className="btn-ghost h-7 px-2 text-[11px]" onClick={() => onSelectedChange([])}>全部清除</button>}
                <button type="button" className="btn-ghost h-7 px-2 text-[11px]" onClick={() => setDraft({ id: null, group: groupFilter === 'all' ? 'layout' : groupFilter, label: '', instruction: '' })}>
                  <Plus size={12} /> 自訂
                </button>
              </span>
            </div>
            <div className="space-y-2 border-b border-fg/[0.06] px-3 py-2">
              <label className="relative block">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input className="input py-1.5 pl-8 text-xs" value={query} onChange={e => setQuery(e.target.value)} placeholder="搜尋模板" aria-label="搜尋模板" />
              </label>
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="模板分類">
                {[{ id: 'all' as const, label: '全部' }, ...TEMPLATE_GROUPS.filter(g => templates.some(t => t.group === g.id))].map(g => {
                  const count = g.id === 'all' ? 0 : active.filter(t => t.group === g.id).length;
                  return (
                    <button key={g.id} type="button" role="radio" aria-checked={groupFilter === g.id} onClick={() => setGroupFilter(g.id)}
                      className={`rounded-md border px-1.5 py-0.5 text-[11px] ${groupFilter === g.id
                        ? 'border-violet-500/50 bg-violet-500/20 text-violet-200' : 'border-fg/[0.08] text-slate-400 hover:text-fg'}`}>
                      {g.label}{count > 0 && <span className="ml-1 text-violet-300">{count}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="min-h-[160px] space-y-3 overflow-y-auto p-3">
              {!templates.some(t => (groupFilter === 'all' || t.group === groupFilter) && matches(t)) && (
                <p className="py-6 text-center text-xs text-slate-500">沒有符合的模板</p>
              )}
              {TEMPLATE_GROUPS.map(group => {
                if (groupFilter !== 'all' && groupFilter !== group.id) return null;
                const items = templates.filter(t => t.group === group.id && matches(t));
                if (!items.length) return null;
                return (
                  <div key={group.id} role="group" aria-label={group.label}>
                    <div className="mb-1 text-[11px] font-medium text-slate-400">
                      {group.label}<span className="ml-1.5 font-normal text-slate-500">{group.multi ? '可複選' : group.slot ? '擇一（與其他版面類互斥）' : '擇一'}</span>
                    </div>
                    <div className="grid gap-1 sm:grid-cols-2">
                      {items.map(t => {
                        const on = selected.includes(t.id);
                        return (
                          <div key={t.id} className={`group flex items-start rounded-lg border ${on ? 'border-violet-500/50 bg-violet-500/10' : 'border-fg/[0.06] hover:bg-fg/[0.04]'}`}>
                            <button type="button" role="checkbox" aria-checked={on} onClick={() => onSelectedChange(toggleTemplate(selected, t, templates))}
                              className="flex min-w-0 flex-1 items-start gap-2 px-2 py-1.5 text-left">
                              <span className={`mt-0.5 grid h-3.5 w-3.5 shrink-0 place-items-center rounded border ${on ? 'border-violet-400 bg-violet-500 text-white' : 'border-fg/20'}`}>
                                {on && <Check size={10} strokeWidth={3} />}
                              </span>
                              <span className="min-w-0">
                                <span className="block text-xs text-slate-200">{t.label}</span>
                                <span className="line-clamp-2 text-[10px] leading-snug text-slate-500">{t.description}</span>
                              </span>
                            </button>
                            <span className="flex shrink-0 p-1 text-slate-500">
                              {t.custom ? (
                                <>
                                  <button type="button" className="rounded p-1 hover:bg-fg/10 hover:text-fg" aria-label={`編輯 ${t.label}`}
                                    onClick={() => setDraft({ id: t.id, group: t.group, label: t.label, instruction: t.instruction })}><Pencil size={11} /></button>
                                  <button type="button" className="rounded p-1 hover:bg-rose-500/10 hover:text-rose-300" aria-label={`刪除 ${t.label}`}
                                    onClick={() => remove(t)}><Trash2 size={11} /></button>
                                </>
                              ) : (
                                <button type="button" className="rounded p-1 hover:bg-fg/10 hover:text-fg" aria-label={`以 ${t.label} 建立自訂模板`} title="複製成自訂模板再修改"
                                  onClick={() => setDraft({ id: null, group: t.group, label: `${t.label}（自訂）`, instruction: t.instruction })}><Copy size={11} /></button>
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Popover>
    </div>
  );
}
