// ==========================================
// 畫面需求的模板：只規定版面、文字與呈現方式，故事內容由使用者自己寫
// 內建模板寫死在這裡；自訂模板與目前勾選存在使用者瀏覽器的 localStorage
// ==========================================

export type TemplateGroupId = 'layout' | 'order' | 'border' | 'text' | 'camera' | 'color' | 'other';

export interface PromptTemplate {
  id: string;
  group: TemplateGroupId;
  label: string;
  /** 給使用者看的說明 */
  description: string;
  /** 實際交給 Gemini 的指示 */
  instruction: string;
  /** 選了這個版面時，輸入框提示使用者怎麼寫 */
  hint?: string;
  /** 同組可複選時，與其他選項互斥（例如「不要文字」） */
  exclusive?: boolean;
  custom?: boolean;
}

export const TEMPLATE_GROUPS: { id: TemplateGroupId; label: string; multi?: boolean }[] = [
  { id: 'layout', label: '版面' },
  { id: 'order', label: '閱讀順序' },
  { id: 'border', label: '格線' },
  { id: 'text', label: '文字與音效', multi: true },
  { id: 'camera', label: '鏡頭' },
  { id: 'color', label: '色彩' },
  { id: 'other', label: '其他', multi: true },
];

export const BUILTIN_TEMPLATES: PromptTemplate[] = [
  // 版面
  { id: 'layout-single', group: 'layout', label: '單張插畫', description: '一個完整畫面，不分格', hint: '描述一個畫面：誰、在哪裡、做什麼、什麼表情。',
    instruction: 'A single full-frame illustration. No panels, no panel borders.' },
  { id: 'layout-2-main-side', group: 'layout', label: '兩格：主畫面＋側欄（4:1）', description: '左邊大格是主畫面，右邊窄格放角色設定或輔助畫面',
    hint: '右格：角色的外觀、服裝、表情。\n左格：同一個角色正在做什麼、在哪裡。',
    instruction: 'Exactly two panels side by side, split by one vertical divider. The LEFT panel is about four times wider than the RIGHT panel (4:1) and is the main scene. The narrow RIGHT panel is a character design or supporting view of the same character. Keep the character identical in both panels.' },
  { id: 'layout-2-horizontal', group: 'layout', label: '兩格：左右均分', description: '左右各一半', hint: '左格：…\n右格：…',
    instruction: 'Exactly two panels of equal width, side by side.' },
  { id: 'layout-2-vertical', group: 'layout', label: '兩格：上下', description: '上下各一半', hint: '上格：…\n下格：…',
    instruction: 'Exactly two panels of equal height, stacked vertically (top and bottom).' },
  { id: 'layout-3-vertical', group: 'layout', label: '三格：直排', description: '由上到下三格，適合起承轉', hint: '第 1 格：…\n第 2 格：…\n第 3 格：…',
    instruction: 'Exactly three panels of similar height, stacked vertically.' },
  { id: 'layout-3-main', group: 'layout', label: '三格：上大下二', description: '上面一個大格，下面兩個小格', hint: '大格：…\n下方兩格：…',
    instruction: 'Exactly three panels: one large panel across the full width on top, and two smaller panels side by side below it.' },
  { id: 'layout-4koma', group: 'layout', label: '四格漫畫', description: '直排四格，起承轉合', hint: '起：…\n承：…\n轉：…\n合：…',
    instruction: 'A four-panel strip (4koma): exactly four equal panels stacked vertically, structured as setup, development, twist and conclusion.' },
  { id: 'layout-4-grid', group: 'layout', label: '四格：田字', description: '2×2 等大四格', hint: '依閱讀順序寫四格的內容。',
    instruction: 'Exactly four equal panels in a 2x2 grid.' },
  { id: 'layout-reference', group: 'layout', label: '角色三視圖', description: '正面、側面、背面的角色設定', hint: '描述角色的髮型、五官、體型、服裝與配件。',
    instruction: 'A character reference sheet showing the same character full body in front, side and back views, aligned at the same scale on a plain background, with consistent design in every view.' },
  { id: 'layout-expressions', group: 'layout', label: '表情集', description: '同一角色的六種表情', hint: '描述角色外觀，以及想要的六種表情。',
    instruction: 'An expression sheet: the same character in six equal head-and-shoulders panels arranged 3x2, each with a clearly different expression, plain background.' },

  // 閱讀順序
  { id: 'order-rtl', group: 'order', label: '由右至左', description: '日式漫畫順序', instruction: 'Reading order is right to left (Japanese manga order), then top to bottom. Describe the panels in this order.' },
  { id: 'order-ltr', group: 'order', label: '由左至右', description: '西式順序', instruction: 'Reading order is left to right, then top to bottom. Describe the panels in this order.' },

  // 格線
  { id: 'border-thin', group: 'border', label: '細邊界', description: '格與格之間留細縫', instruction: 'Separate the panels with thin, clean gutters.' },
  { id: 'border-black', group: 'border', label: '黑框線', description: '每格有明顯黑色邊框', instruction: 'Give every panel a clear solid black border with white gutters.' },
  { id: 'border-diagonal', group: 'border', label: '斜切', description: '斜線分格，動感較強', instruction: 'Separate the panels with diagonal dividers for a dynamic look, keeping the panel count unchanged.' },
  { id: 'border-none', group: 'border', label: '無框線', description: '格與格自然相接', instruction: 'No panel borders or gutters; the panels blend softly at their edges.' },

  // 文字與音效
  { id: 'text-sfx-ja', group: 'text', label: '日文狀聲詞', description: '手繪風日文音效字', instruction: 'Include hand-drawn Japanese onomatopoeia (sound effects) that match each action. Choose the exact strings yourself, state where each one is drawn, and list them in the Text: block. This is an explicit request for lettering.' },
  { id: 'text-sfx-zh', group: 'text', label: '中文狀聲詞', description: '手繪風中文音效字', instruction: 'Include hand-drawn Traditional Chinese onomatopoeia (sound effects) that match each action. Choose the exact strings yourself, state where each one is drawn, and list them in the Text: block. This is an explicit request for lettering.' },
  { id: 'text-dialogue', group: 'text', label: '對白框', description: '只放你寫的台詞', instruction: 'Put the dialogue written by the user into speech bubbles, verbatim, stating the speaker and panel of each. Do not add dialogue the user did not write.' },
  { id: 'text-narration', group: 'text', label: '旁白框', description: '把你寫的旁白放進方框', instruction: 'Put the narration written by the user into rectangular caption boxes, verbatim. Do not add narration the user did not write.' },
  { id: 'text-none', group: 'text', label: '不要文字', description: '畫面上沒有任何文字', exclusive: true, instruction: 'No text, lettering, speech bubbles or sound effects anywhere. Add text, speech bubble and sound effects to the negative prompt.' },

  // 鏡頭
  { id: 'camera-closeup', group: 'camera', label: '臉部特寫', description: '頭到肩', instruction: 'Frame the main scene as a close-up of the face.' },
  { id: 'camera-cowboy', group: 'camera', label: '膝上景', description: '頭到大腿', instruction: 'Frame the main scene as a cowboy shot, from the head to mid-thigh.' },
  { id: 'camera-full', group: 'camera', label: '全身', description: '完整身體入鏡', instruction: 'Frame the main scene as a full-body shot with the whole figure visible.' },
  { id: 'camera-wide', group: 'camera', label: '遠景', description: '人物小、場景大', instruction: 'Frame the main scene as a wide shot where the environment dominates.' },
  { id: 'camera-above', group: 'camera', label: '俯視', description: '由上往下看', instruction: 'View the main scene from above.' },
  { id: 'camera-below', group: 'camera', label: '仰視', description: '由下往上看', instruction: 'View the main scene from below.' },

  // 色彩
  { id: 'color-full', group: 'color', label: '全彩', description: '完整上色', instruction: 'Full color.' },
  { id: 'color-mono', group: 'color', label: '黑白網點', description: '日式漫畫黑白稿', instruction: 'Black-and-white manga with ink lines and screentone shading.' },
  { id: 'color-spot', group: 'color', label: '黑白＋重點色', description: '黑白畫面只保留一個顏色', instruction: 'Monochrome with a single accent color on the focal element (spot color).' },
];

const CUSTOM_STORAGE = 'sd_prompt_templates_custom';
const SELECTED_STORAGE = 'sd_prompt_templates_selected';

const readArray = (key: string): unknown[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 無痕模式等情況可能無法寫入 */
  }
};

export const loadCustomTemplates = (): PromptTemplate[] =>
  (readArray(CUSTOM_STORAGE) as Partial<PromptTemplate>[])
    .filter(t => t && typeof t.id === 'string' && typeof t.label === 'string' && typeof t.instruction === 'string'
      && TEMPLATE_GROUPS.some(g => g.id === t.group))
    .map(t => ({ id: t.id!, group: t.group!, label: t.label!, instruction: t.instruction!, description: t.instruction!, custom: true }));

export const saveCustomTemplates = (templates: PromptTemplate[]) =>
  write(CUSTOM_STORAGE, templates.map(({ id, group, label, instruction }) => ({ id, group, label, instruction })));

export const loadSelectedTemplateIds = (): string[] =>
  readArray(SELECTED_STORAGE).filter((id): id is string => typeof id === 'string');
export const saveSelectedTemplateIds = (ids: string[]) => write(SELECTED_STORAGE, ids);

/** 勾選／取消一個模板：單選組會取代同組的其他選項 */
export const toggleTemplate = (selected: string[], template: PromptTemplate, all: PromptTemplate[]): string[] => {
  if (selected.includes(template.id)) return selected.filter(id => id !== template.id);
  const multi = TEMPLATE_GROUPS.find(g => g.id === template.group)?.multi;
  const kept = selected.filter(id => {
    const other = all.find(t => t.id === id);
    if (!other || other.group !== template.group) return true;
    return !!multi && !template.exclusive && !other.exclusive;
  });
  return [...kept, template.id];
};

/** 依分組順序取出目前勾選的模板（已刪除的自訂模板會自動略過） */
export const resolveTemplates = (selected: string[], all: PromptTemplate[]): PromptTemplate[] =>
  TEMPLATE_GROUPS.flatMap(g => all.filter(t => t.group === g.id && selected.includes(t.id)));
