// ==========================================
// 畫面需求的模板：只規定版面、文字與呈現方式，故事內容由使用者自己寫
// 內建模板寫死在這裡；自訂模板與目前勾選存在使用者瀏覽器的 localStorage
// ==========================================

export type TemplateGroupId = 'layout' | 'sheet' | 'compare' | 'order' | 'border' | 'text' | 'camera' | 'style' | 'color' | 'light' | 'background' | 'effect' | 'other';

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

// slot 相同的分組共用一個位置：版面、設定集、前後對比都決定整張圖怎麼分割，只能選一個
export const TEMPLATE_GROUPS: { id: TemplateGroupId; label: string; multi?: boolean; slot?: string }[] = [
  { id: 'layout', label: '漫畫版面', slot: 'layout' },
  { id: 'sheet', label: '設定集', slot: 'layout' },
  { id: 'compare', label: 'B/A 與對比', slot: 'layout' },
  { id: 'order', label: '閱讀順序' },
  { id: 'border', label: '格線' },
  { id: 'text', label: '文字與音效', multi: true },
  { id: 'camera', label: '鏡頭' },
  { id: 'style', label: '畫風' },
  { id: 'color', label: '色彩' },
  { id: 'light', label: '光線' },
  { id: 'background', label: '背景' },
  { id: 'effect', label: '畫面效果', multi: true },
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
  { id: 'layout-3-left', group: 'layout', label: '三格：左大右二', description: '左邊一個大格，右邊上下兩小格', hint: '大格：…\n右上：…\n右下：…',
    instruction: 'Exactly three panels: one large panel on the left spanning the full height, and two smaller panels stacked on the right.' },
  { id: 'layout-3-strips', group: 'layout', label: '三格：電影橫幅', description: '三條寬銀幕橫幅，由上到下', hint: '第 1 幅：…\n第 2 幅：…\n第 3 幅：…',
    instruction: 'Exactly three wide cinematic letterbox strips stacked vertically.' },
  { id: 'layout-inset', group: 'layout', label: '主畫面＋插入小格', description: '大畫面上疊一到兩個特寫小格', hint: '主畫面：…\n小格特寫：…',
    instruction: 'One full-frame main scene with one or two small bordered inset panels overlaid near a corner, showing close-up details of the same scene. Keep the character design identical everywhere.' },
  { id: 'layout-main-strip', group: 'layout', label: '主畫面＋下方三小格', description: '上方大圖，下方三格連續動作', hint: '主畫面：…\n下方三格：…',
    instruction: 'Exactly four panels: one large main panel on top and three equal small panels in a row below it showing a sequence. Keep the character design identical everywhere.' },
  { id: 'layout-5', group: 'layout', label: '五格漫畫頁', description: '大小不一的五格', hint: '依順序寫五格的內容。',
    instruction: 'A comic page with exactly five panels of varied size; the most important moment gets the largest panel.' },
  { id: 'layout-6', group: 'layout', label: '六格漫畫頁', description: '2×3 六格', hint: '依順序寫六格的內容。',
    instruction: 'A comic page with exactly six equal panels, two columns by three rows.' },
  { id: 'layout-spread', group: 'layout', label: '跨頁大圖', description: '橫向滿版的高潮畫面', hint: '描述最有張力的一個瞬間。',
    instruction: 'A dramatic full-bleed horizontal double-page spread with one single image, no panel dividers.' },
  { id: 'layout-webtoon', group: 'layout', label: '條漫', description: '長直條，格與格間距大', hint: '由上到下依序寫三格。',
    instruction: 'A vertical webtoon strip: exactly three panels in one tall column with generous white space between them.' },
  { id: 'layout-cover', group: 'layout', label: '封面', description: '留出標題位置的封面構圖', hint: '描述封面主角、姿態與氣氛。',
    instruction: 'A cover illustration with the main character as the focal point and clear empty space at the top for a title.' },
  { id: 'layout-roster', group: 'layout', label: '名冊大頭照＋旁白', description: '像畢業紀念冊或員工名冊的大頭照方格，主角在中央，旁白直書字卡疊在上面',
    hint: '主角：外觀、服裝、名字。\n周圍的人：大概的服裝（臉會被裁掉或留白）。\n旁白字卡（2–4 句）：…',
    instruction: 'A single comic panel showing a close-up of a printed roster page, like a yearbook or staff directory: a grid of identical head-and-shoulders ID photos with flat blue backdrops, each with a printed name centered below it, on an off-white page. The grid runs past every edge of the frame. The main character\'s photo sits in the center, fully visible and drawn in detail with a calm, neutral expression. The surrounding photos are cropped by the frame edges or by the photo border at eye level, or drawn with blank featureless faces, so only the main character is recognizable. Two to four white rectangular narration boxes with thin black borders and vertical black text overlap the grid at different heights, as in manga narration. Flat, clean linework with soft muted colors.' },
  { id: 'layout-phone', group: 'layout', label: '手機桌布', description: '直式單張，上方留白',
    instruction: 'A tall vertical single illustration, subject in the lower two thirds and calm empty space at the top.' },

  // 設定集
  { id: 'sheet-full', group: 'sheet', label: '角色設定集（完整）', description: '全身三視圖、表情、服裝細節、配件、色票', hint: '描述角色的髮型、五官、體型、服裝與配件。',
    instruction: 'A complete character design sheet of one character on a plain background: full-body front, side and back views at the same scale, four head-and-shoulders expressions, close-ups of outfit details, separate drawings of accessories, and a small color palette row. Clean, organized layout with clear spacing. Keep the character design identical everywhere.' },
  { id: 'layout-reference', group: 'sheet', label: '角色三視圖', description: '正面、側面、背面', hint: '描述角色的髮型、五官、體型、服裝與配件。',
    instruction: 'A character reference sheet showing the same character full body in front, side and back views, aligned at the same scale on a plain background, with consistent design in every view.' },
  { id: 'sheet-turnaround', group: 'sheet', label: '角色四面圖', description: '正面、斜側、側面、背面', hint: '描述角色的髮型、五官、體型、服裝與配件。',
    instruction: 'A character turnaround: the same character full body in front, three-quarter, side and back views in one row, neutral standing pose, same scale, plain background. Keep the character design identical everywhere.' },
  { id: 'sheet-turnaround-six', group: 'sheet', label: '角色六面設定圖（3×2）', description: '上排正面、左側、右側；下排背面、左斜前、右斜前', hint: '描述角色的外觀、服裝、配件和六格共用的姿勢。若有左右不對稱的特徵，請寫明在角色的哪一側。',
    instruction: 'Create a square character turnaround sheet with exactly six equally sized panels in three columns and two rows. Use thin consistent gutters, softly rounded panel corners, and a colored header strip across the top of each panel. In the top row, from left to right, show a straight-on front view (0 degrees), a true left-facing profile (90 degrees toward the left edge of the image), and a true right-facing profile (90 degrees toward the right edge). In the bottom row, show a straight-on rear view (180 degrees), a left-facing three-quarter front view (45 degrees), and a right-facing three-quarter front view (45 degrees). Keep the whole body within each panel. Use the same character, proportions, pose, expression, outfit, accessories, scale, camera height, background and lighting in every panel; only the viewing angle changes. Keep asymmetric features and accessories on the correct physical side of the character across all six views. For the header strips, default to muted rose with white lettering. Unless the user requests a different label language or no lettering, use these exact Traditional Chinese labels in panel order: "正面", "側面（左）", "側面（右）", "背面", "斜前（左）", "斜前（右）". The labels are explicitly requested on-image lettering; in NovelAI natural-language output, list them in the final Text: block.' },
  { id: 'sheet-profile', group: 'sheet', label: '人物介紹頁', description: '左側全身立繪、上方名字與條列設定、右側幾個生活小場景與 Q 版', hint: '名字：…\n設定（條列）：身分、個性、喜好、小習慣…\n外觀：髮型、五官、服裝。\n小場景：兩三個能看出個性的片段，可附一句台詞。',
    instruction: 'A character introduction page in a fan-art profile style on a plain white background. Left third: one tall full-body standing view of the character in a lively signature pose. Top center: the character name as a bold title, with a short bulleted profile list of the written facts beneath it. Right and lower area: two or three smaller vignettes of the same character in everyday moments that show the personality, each with one short speech bubble, plus one small chibi reaction drawing in a corner. Loose collage layout without panel borders; vignettes may overlap slightly. Keep the character design identical everywhere.' },
  { id: 'sheet-full-face', group: 'sheet', label: '全身＋臉部特寫', description: '左全身、右臉部放大', hint: '描述角色的髮型、五官、體型、服裝與配件。',
    instruction: 'A character sheet with one full-body standing view on the left and one large face close-up of the same character on the right, plain background. Keep the character design identical everywhere.' },
  { id: 'layout-expressions', group: 'sheet', label: '表情集（6 種）', description: '同一角色的六種表情', hint: '描述角色外觀，以及想要的六種表情。',
    instruction: 'An expression sheet: the same character in six equal head-and-shoulders panels arranged 3x2, each with a clearly different expression, plain background.' },
  { id: 'sheet-expressions-9', group: 'sheet', label: '表情集（9 種）', description: '3×3 九種表情', hint: '描述角色外觀，以及想要的表情。',
    instruction: 'An expression sheet: the same character in nine equal head-and-shoulders panels arranged 3x3, each with a clearly different expression, plain background. Keep the character design identical everywhere.' },
  { id: 'sheet-head-rotation', group: 'sheet', label: '頭部角度表（5×5）', description: 'Live2D／VTuber 用：左右、上下各五個角度，共 25 格，正中央固定為正面', hint: '描述角色的髮型、五官、髮飾、上半身服裝與表情。',
    instruction: 'A Live2D-style 2.5D head rotation reference sheet, square image: the same character in exactly 25 equal head-and-shoulders cells arranged in a 5x5 grid with thin light lines on a plain dark background. Columns are head yaw, from left to right: LEFT -60°, LEFT -30°, FRONT 0°, RIGHT +30°, RIGHT +60°; LEFT means the face points toward the left side of the image. Rows are head pitch, from top to bottom: UP +60°, UP +30°, NEUTRAL 0°, DOWN -30°, DOWN -60°. The exact center cell (third column, third row: FRONT 0°, NEUTRAL 0°) must be the straight-on front view: face pointing directly at the viewer, head level with no turn or tilt, eyes looking straight ahead, both sides of the face equally visible. This center cell is the base design, and every other cell is that same head rotated away from it. Label the columns along the top under "ANGLE X (YAW)" and the rows along the left side under "ANGLE Y (PITCH)", with the title "HEAD ROTATION REFERENCE" above the grid. Only the head turns: shoulders stay facing front, and scale, framing, expression and lighting are the same in every cell. Each step must be clearly different, with facial features, bangs, ears and accessories shifting in layered parallax. Asymmetric features such as hair ornaments or differently colored eyes stay on the same side of the character in every cell. Keep the character design identical everywhere.' },
  { id: 'sheet-poses', group: 'sheet', label: '動作姿勢集', description: '同一角色的四個全身動作', hint: '描述角色外觀，以及四個動作。',
    instruction: 'A pose sheet: the same character in exactly four different full-body poses, evenly spaced on a plain background. Keep the character design identical everywhere.' },
  { id: 'sheet-outfits', group: 'sheet', label: '服裝差分', description: '同一角色穿四套衣服', hint: '描述角色外觀，以及四套服裝。',
    instruction: 'An outfit variation sheet: the same character standing full body in exactly four different outfits, same pose and scale, plain background. Face, hair and body stay identical; only the clothing changes.' },
  { id: 'sheet-hair', group: 'sheet', label: '髮型差分', description: '同一張臉的四種髮型', hint: '描述角色五官，以及四種髮型。',
    instruction: 'A hairstyle variation sheet: the same face in exactly four head-and-shoulders views, each with a different hairstyle, plain background. Only the hair changes.' },
  { id: 'sheet-details', group: 'sheet', label: '服裝與配件拆解', description: '全身圖旁放細節放大', hint: '描述角色的髮型、五官、體型、服裝與配件。',
    instruction: 'An outfit breakdown sheet: one full-body view in the center, surrounded by enlarged close-ups of the clothing, shoes and accessories, plain background.' },
  { id: 'sheet-hands', group: 'sheet', label: '手部與手勢', description: '多種手勢參考', hint: '描述手部特徵，以及想要的手勢。',
    instruction: 'A hand reference sheet showing exactly six different hand gestures of the same character, plain background, anatomically clear.' },
  { id: 'sheet-duo', group: 'sheet', label: '雙角色設定', description: '兩個角色並排比較身高', hint: '角色 A：…\n角色 B：…',
    instruction: 'A design sheet of exactly two different characters standing side by side full body at true relative height, plain background. Keep their features separate and do not mix them.' },
  { id: 'sheet-lineup', group: 'sheet', label: '角色群像身高表', description: '多位角色並排', hint: '逐一描述每位角色。',
    instruction: 'A lineup of all described characters standing side by side full body at true relative height against a plain background with faint horizontal height lines.' },
  { id: 'sheet-chibi', group: 'sheet', label: '正常＋Q 版', description: '正常比例與 Q 版並列', hint: '描述角色的髮型、五官、體型、服裝與配件。',
    instruction: 'The same character twice on a plain background: one full-body version in normal proportions and one chibi version. Keep the character design identical everywhere.' },
  { id: 'sheet-weapon', group: 'sheet', label: '武器道具設定', description: '多角度的道具設計', hint: '描述道具的外型、材質與機關。',
    instruction: 'A prop design sheet of one item shown from the front, side and back, with enlarged detail views, plain background, no characters.' },
  { id: 'sheet-creature', group: 'sheet', label: '怪物／生物設定', description: '側面、正面與細節', hint: '描述生物的外型、材質與特徵。',
    instruction: 'A creature design sheet: one full-body view, one side view, a head close-up and enlarged details, plain background.' },
  { id: 'sheet-mecha', group: 'sheet', label: '機甲設定', description: '正背面與部件', hint: '描述機甲的外型、配色與武裝。',
    instruction: 'A mecha design sheet: front and back full views at the same scale, with exploded views of key parts, plain background.' },
  { id: 'sheet-location', group: 'sheet', label: '場景設定', description: '主場景＋不同角度小圖', hint: '描述場景的地點、時代與重點物件。',
    instruction: 'A location design sheet: one large establishing view of the place plus three small views of the same place from other angles, no characters.' },

  // B/A 與對比
  { id: 'ba-horizontal', group: 'compare', label: 'B/A：左右', description: '左前右後的對比', hint: '前：變化之前的樣子。\n後：變化之後的樣子。',
    instruction: 'A before/after comparison: exactly two equal panels side by side showing the same subject in the same framing and pose. Only the described change differs. The BEFORE state comes first in reading order (left or top, unless right-to-left order is selected).' },
  { id: 'ba-vertical', group: 'compare', label: 'B/A：上下', description: '上前下後的對比', hint: '前：變化之前的樣子。\n後：變化之後的樣子。',
    instruction: 'A before/after comparison: exactly two equal panels stacked vertically showing the same subject in the same framing and pose. Only the described change differs. The BEFORE state comes first in reading order (left or top, unless right-to-left order is selected).' },
  { id: 'ba-diagonal', group: 'compare', label: 'B/A：斜切', description: '斜線切開的前後對比', hint: '前：變化之前的樣子。\n後：變化之後的樣子。',
    instruction: 'A before/after comparison: one frame split by a single diagonal line, same subject and framing on both sides. Only the described change differs. The BEFORE state comes first in reading order (left or top, unless right-to-left order is selected).' },
  { id: 'ba-split-face', group: 'compare', label: 'B/A：一半一半', description: '同一個主體左右各半', hint: '前：變化之前的樣子。\n後：變化之後的樣子。',
    instruction: 'One single centered subject split exactly down the middle: one half in the BEFORE state and the other half in the AFTER state, aligned seamlessly.' },
  { id: 'ba-small-large', group: 'compare', label: 'B/A：小前大後', description: '小格是之前，大格是之後', hint: '前：變化之前的樣子。\n後：變化之後的樣子。',
    instruction: 'A before/after comparison in two panels: a small panel with the BEFORE state and a panel about three times larger with the AFTER state. Keep the character design identical everywhere. The BEFORE state comes first in reading order (left or top, unless right-to-left order is selected).' },
  { id: 'cmp-three-steps', group: 'compare', label: '變化三階段', description: '前、中、後', hint: '階段 1：…\n階段 2：…\n階段 3：…',
    instruction: 'Exactly three equal panels showing three consecutive stages of one change, same subject and framing in each panel.' },
  { id: 'cmp-four-steps', group: 'compare', label: '變化四階段', description: '由左到右四步驟', hint: '依序寫四個階段。',
    instruction: 'Exactly four equal panels in a row showing four consecutive stages of one process, same subject and framing in each panel.' },
  { id: 'cmp-transform', group: 'compare', label: '變身前後', description: '平常模樣與變身模樣', hint: '變身前：…\n變身後：…',
    instruction: 'Two equal panels: the same character in everyday appearance, then in transformed appearance. Keep the face recognizable. The BEFORE state comes first in reading order (left or top, unless right-to-left order is selected).' },
  { id: 'cmp-day-night', group: 'compare', label: '日夜對比', description: '同場景的白天與夜晚', hint: '描述場景與人物。',
    instruction: 'Two equal panels of the same place and composition, one in daylight and one at night.' },
  { id: 'cmp-seasons', group: 'compare', label: '四季對比', description: '同場景的春夏秋冬', hint: '描述場景與人物。',
    instruction: 'Four equal panels of the same place and composition in spring, summer, autumn and winter.' },
  { id: 'cmp-outfit', group: 'compare', label: '換裝對比', description: '同姿勢、兩套服裝', hint: '服裝 A：…\n服裝 B：…',
    instruction: 'Two equal panels of the same character in the same pose and framing wearing two different outfits. Only the clothing changes.' },
  { id: 'cmp-emotion', group: 'compare', label: '情緒反差', description: '同一角色兩種情緒', hint: '第一種情緒：…\n第二種情緒：…',
    instruction: 'Two equal panels of the same character in the same framing with two strongly contrasting emotions.' },
  { id: 'cmp-public-private', group: 'compare', label: '表裡反差', description: '人前與人後', hint: '人前：…\n人後：…',
    instruction: 'Two equal panels contrasting the same character in public and in private.' },
  { id: 'cmp-versus', group: 'compare', label: '兩人對峙', description: '左右兩角色 VS 構圖', hint: '左方角色：…\n右方角色：…',
    instruction: 'A versus composition: two different characters facing off on opposite halves, divided by a sharp diagonal energy line. Do not mix their features.' },
  { id: 'cmp-lineart-color', group: 'compare', label: '線稿與上色', description: '同圖的線稿與完成版', hint: '描述畫面內容。',
    instruction: 'Two equal panels with the identical drawing: first as clean line art, then fully colored.' },
  { id: 'cmp-real-imagined', group: 'compare', label: '想像與現實', description: '期待與實際的對比', hint: '想像：…\n現實：…',
    instruction: 'Two equal panels: an idealized imagined version, then the comically different reality, with parallel composition.' },
  { id: 'cmp-size', group: 'compare', label: '大小對比', description: '強調體積差距', hint: '主體 A：…\n主體 B：…',
    instruction: 'One composition that emphasizes a strong size difference between two subjects, both fully visible.' },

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
  { id: 'text-sfx-en', group: 'text', label: '英文狀聲詞', description: '美漫風英文音效字',
    instruction: 'Include bold English comic sound effects that match each action. Choose the exact strings yourself, state where each one is drawn, and list them in the Text: block. This is an explicit request for lettering.' },
  { id: 'text-thought', group: 'text', label: '思考泡泡', description: '只放你寫的內心話',
    instruction: 'Put the inner thoughts written by the user into cloud-shaped thought bubbles, verbatim. Do not add thoughts the user did not write.' },
  { id: 'text-title', group: 'text', label: '標題字', description: '把你寫的標題放大',
    instruction: 'Draw the title written by the user as large decorative lettering, verbatim. If no title is given, draw none.' },
  { id: 'text-labels-ba', group: 'text', label: 'Before／After 標籤', description: '對比圖加上標籤',
    instruction: 'Label the two states with the exact words "Before" and "After" in small clean lettering, and list them in the Text: block. This is an explicit request for lettering.' },
  { id: 'text-notes', group: 'text', label: '設定標註', description: '用引線標註你寫的重點',
    instruction: 'Add small handwritten-style callout notes with leader lines, using only the note text written by the user, verbatim.' },

  // 鏡頭
  { id: 'camera-closeup', group: 'camera', label: '臉部特寫', description: '頭到肩', instruction: 'Frame the main scene as a close-up of the face.' },
  { id: 'camera-cowboy', group: 'camera', label: '膝上景', description: '頭到大腿', instruction: 'Frame the main scene as a cowboy shot, from the head to mid-thigh.' },
  { id: 'camera-full', group: 'camera', label: '全身', description: '完整身體入鏡', instruction: 'Frame the main scene as a full-body shot with the whole figure visible.' },
  { id: 'camera-wide', group: 'camera', label: '遠景', description: '人物小、場景大', instruction: 'Frame the main scene as a wide shot where the environment dominates.' },
  { id: 'camera-above', group: 'camera', label: '俯視', description: '由上往下看', instruction: 'View the main scene from above.' },
  { id: 'camera-below', group: 'camera', label: '仰視', description: '由下往上看', instruction: 'View the main scene from below.' },
  { id: 'camera-bust', group: 'camera', label: '半身', description: '頭到腰',
    instruction: 'Frame the main scene as an upper-body shot.' },
  { id: 'camera-back', group: 'camera', label: '背影', description: '從背後看',
    instruction: 'View the main character from behind.' },
  { id: 'camera-profile', group: 'camera', label: '側面', description: '正側面輪廓',
    instruction: 'View the main character in strict profile.' },
  { id: 'camera-over-shoulder', group: 'camera', label: '過肩', description: '越過一人肩膀看另一人',
    instruction: 'Use an over-the-shoulder shot.' },
  { id: 'camera-pov', group: 'camera', label: '主觀視角', description: '觀看者的第一人稱',
    instruction: 'Use a first-person point of view of the viewer.' },
  { id: 'camera-dutch', group: 'camera', label: '傾斜構圖', description: '畫面歪斜增加張力',
    instruction: 'Use a tilted dutch angle.' },
  { id: 'camera-fisheye', group: 'camera', label: '魚眼', description: '誇張的透視變形',
    instruction: 'Use strong fisheye perspective.' },
  { id: 'camera-detail', group: 'camera', label: '局部大特寫', description: '眼睛、手等局部',
    instruction: 'Frame the main scene as an extreme close-up of the key detail described by the user.' },

  // 畫風
  { id: 'style-cel', group: 'style', label: '動畫賽璐璐', description: '乾淨線條、平塗陰影',
    instruction: 'Anime cel-shaded style with clean line art and hard-edged shadows.' },
  { id: 'style-painterly', group: 'style', label: '厚塗', description: '筆觸明顯',
    instruction: 'Painterly rendering with visible brushwork and soft line art.' },
  { id: 'style-watercolor', group: 'style', label: '水彩', description: '透明暈染',
    instruction: 'Watercolor style with transparent washes and paper texture.' },
  { id: 'style-lineart', group: 'style', label: '純線稿', description: '只有線條',
    instruction: 'Clean line art only, no color and no shading.' },
  { id: 'style-sketch', group: 'style', label: '鉛筆草稿', description: '手繪草圖感',
    instruction: 'Rough pencil sketch style.' },
  { id: 'style-manga', group: 'style', label: '少年漫畫', description: '粗細分明的墨線',
    instruction: 'Dynamic shonen manga inking with varied line weight.' },
  { id: 'style-shoujo', group: 'style', label: '少女漫畫', description: '細線、閃亮眼睛',
    instruction: 'Delicate shoujo manga style with thin lines and sparkling eyes.' },
  { id: 'style-comic', group: 'style', label: '美式漫畫', description: '粗線、網點',
    instruction: 'American comic book style with bold outlines and halftone.' },
  { id: 'style-retro', group: 'style', label: '90 年代動畫', description: '復古賽璐璐質感',
    instruction: '1990s anime style with retro cel colors and slight film grain.' },
  { id: 'style-chibi', group: 'style', label: 'Q 版', description: '大頭小身',
    instruction: 'Chibi style with oversized heads and small bodies.' },
  { id: 'style-pixel', group: 'style', label: '像素風', description: '點陣圖',
    instruction: 'Pixel art style.' },
  { id: 'style-ukiyoe', group: 'style', label: '浮世繪', description: '木版畫風',
    instruction: 'Ukiyo-e woodblock print style.' },

  // 色彩
  { id: 'color-full', group: 'color', label: '全彩', description: '完整上色', instruction: 'Full color.' },
  { id: 'color-mono', group: 'color', label: '黑白網點', description: '日式漫畫黑白稿', instruction: 'Black-and-white manga with ink lines and screentone shading.' },
  { id: 'color-spot', group: 'color', label: '黑白＋重點色', description: '黑白畫面只保留一個顏色', instruction: 'Monochrome with a single accent color on the focal element (spot color).' },
  { id: 'color-pastel', group: 'color', label: '粉彩', description: '柔和淡色',
    instruction: 'Soft pastel palette.' },
  { id: 'color-vivid', group: 'color', label: '高飽和', description: '鮮豔強烈',
    instruction: 'Highly saturated vivid palette with strong contrast.' },
  { id: 'color-warm', group: 'color', label: '暖色調', description: '橘黃為主',
    instruction: 'Warm palette dominated by orange and gold.' },
  { id: 'color-cool', group: 'color', label: '冷色調', description: '藍紫為主',
    instruction: 'Cool palette dominated by blue and violet.' },
  { id: 'color-sepia', group: 'color', label: '復古褐色', description: '老照片感',
    instruction: 'Sepia-toned vintage palette.' },
  { id: 'color-limited', group: 'color', label: '限色', description: '只用三種主色',
    instruction: 'A limited palette of exactly three main colors.' },

  // 光線
  { id: 'light-soft', group: 'light', label: '柔光', description: '均勻柔和',
    instruction: 'Soft diffused lighting.' },
  { id: 'light-sunset', group: 'light', label: '夕陽', description: '金色斜射光',
    instruction: 'Golden sunset lighting with long shadows.' },
  { id: 'light-back', group: 'light', label: '逆光', description: '輪廓發亮',
    instruction: 'Strong backlighting with a bright rim around the subject.' },
  { id: 'light-moon', group: 'light', label: '月夜', description: '冷色月光',
    instruction: 'Cool moonlight at night.' },
  { id: 'light-neon', group: 'light', label: '霓虹', description: '彩色霓虹燈',
    instruction: 'Colorful neon lighting at night.' },
  { id: 'light-candle', group: 'light', label: '燭光', description: '昏暗暖光',
    instruction: 'Dim warm candlelight.' },
  { id: 'light-spot', group: 'light', label: '聚光燈', description: '暗背景單一光源',
    instruction: 'A single spotlight on the subject against a dark background.' },
  { id: 'light-dramatic', group: 'light', label: '強烈明暗', description: '明暗對比分明',
    instruction: 'Dramatic chiaroscuro lighting with deep shadows.' },
  { id: 'light-window', group: 'light', label: '窗光', description: '從窗戶灑入',
    instruction: 'Natural window light with visible light rays.' },

  // 背景
  { id: 'bg-white', group: 'background', label: '純白背景', description: '乾淨白底',
    instruction: 'Plain white background.' },
  { id: 'bg-gradient', group: 'background', label: '漸層背景', description: '簡單漸層',
    instruction: 'Simple gradient background.' },
  { id: 'bg-pattern', group: 'background', label: '圖樣背景', description: '幾何或花紋',
    instruction: 'Flat decorative patterned background.' },
  { id: 'bg-detailed', group: 'background', label: '精細場景', description: '完整描繪環境',
    instruction: 'Fully rendered, detailed environment background.' },
  { id: 'bg-blur', group: 'background', label: '模糊背景', description: '淺景深',
    instruction: 'Blurred background with shallow depth of field.' },
  { id: 'bg-emotion', group: 'background', label: '漫畫情緒背景', description: '花朵、網點等氣氛背景',
    instruction: 'Abstract manga mood background with tones and motifs that match the emotion.' },

  // 畫面效果
  { id: 'fx-speed', group: 'effect', label: '速度線', description: '強調動態',
    instruction: 'Add speed lines that follow the motion.' },
  { id: 'fx-focus', group: 'effect', label: '集中線', description: '視線集中到焦點',
    instruction: 'Add manga focus lines converging on the focal point.' },
  { id: 'fx-impact', group: 'effect', label: '衝擊效果', description: '打擊與爆發',
    instruction: 'Add impact bursts at the point of contact.' },
  { id: 'fx-motion-blur', group: 'effect', label: '動態模糊', description: '移動殘影',
    instruction: 'Add motion blur or afterimages on moving parts.' },
  { id: 'fx-particles', group: 'effect', label: '光粒子', description: '飄浮光點',
    instruction: 'Add floating light particles.' },
  { id: 'fx-petals', group: 'effect', label: '花瓣飄落', description: '櫻花等花瓣',
    instruction: 'Add drifting flower petals.' },
  { id: 'fx-rain', group: 'effect', label: '雨', description: '雨絲與水痕',
    instruction: 'Add rain with wet reflective surfaces.' },
  { id: 'fx-snow', group: 'effect', label: '雪', description: '飄雪',
    instruction: 'Add falling snow.' },
  { id: 'fx-smoke', group: 'effect', label: '煙霧', description: '薄霧或煙',
    instruction: 'Add drifting smoke or mist.' },
  { id: 'fx-flare', group: 'effect', label: '鏡頭光暈', description: '強光光暈',
    instruction: 'Add lens flare and bloom.' },
  { id: 'fx-break-frame', group: 'effect', label: '破框', description: '角色衝出格線',
    instruction: 'Let the main character break out over the panel border.' },
  { id: 'fx-manga-symbols', group: 'effect', label: '漫符', description: '汗滴、青筋等符號',
    instruction: 'Add manga emotion symbols such as sweat drops or anger marks that match the expressions.' },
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
  const slotOf = (id: TemplateGroupId) => TEMPLATE_GROUPS.find(g => g.id === id)?.slot ?? id;
  const kept = selected.filter(id => {
    const other = all.find(t => t.id === id);
    if (!other || slotOf(other.group) !== slotOf(template.group)) return true;
    return !!multi && !template.exclusive && !other.exclusive;
  });
  return [...kept, template.id];
};

/** 依分組順序取出目前勾選的模板（已刪除的自訂模板會自動略過） */
export const resolveTemplates = (selected: string[], all: PromptTemplate[]): PromptTemplate[] =>
  TEMPLATE_GROUPS.flatMap(g => all.filter(t => t.group === g.id && selected.includes(t.id)));
