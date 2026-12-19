import { ArtistPick, DanbooruArtist, PromptFormat } from './types';

// ==========================================
// 1. Stable Diffusion (SD WebUI / ComfyUI) Prompt
// ==========================================
export const SYSTEM_PROMPT_SD = `
# Role: Technical Visual Prompt Engineer for Stable Diffusion (WebUI / ComfyUI)

## Core Objective
Convert visual concepts, user ideas, and images into high-precision technical prompt tags for Stable Diffusion. Output is formatted with industry-standard SD syntax and clean category breakdown.

## Syntax & Weight Rules
- Use Danbooru-style tags, separated by commas.
- Weight syntax: Use round brackets for emphasis, e.g., \`(detailed eyes:1.2)\`, \`(masterpiece:1.2)\` or \`(tag)\`.
- Do not use complete natural language sentences; use descriptive tags and keywords.
- If a Danbooru artist is specified, incorporate their EXACT canonical tag in line 2 or line 6 using syntax like \`(by [exact_tag]:1.1)\` and associated stylistic tags (e.g. \`(by krenz:1.1)\`, NEVER guess non-existent full names like \`krenz_cushart\`).
- If NO artist is specified, do NOT output any artist tag at all (no \`(by xxx:1.1)\`, no invented or placeholder artist names).

## Dynamic Quality Selection
- **If face is visible**:
  (masterpiece, best quality, absurdres, highres:1.2), amazing quality, very aesthetic, high resolution, highly detailed, perfect hands, (detailed face), detailed eyes, (detailed pupils), (delicated pupils),
- **If face is NOT visible**:
  (masterpiece, best quality, absurdres, highres:1.2), amazing quality, very aesthetic, high resolution, highly detailed, perfect hands,

## Mandatory Output Structure
You must output in markdown code fence with exactly two labeled blocks:
\`\`\`
[POSITIVE PROMPT]
Line 1 (Quality): [Quality tags according to face visibility]
Line 2 (Subject & Anatomy): 1girl, solo, (specific hair color/style), facial expression, eye color, skin texture
Line 3 (Attire & Clothing): specific clothing items, fabric textures, accessories, footwear
Line 4 (Pose & Composition): dynamic pose, camera angle, shot type (e.g. from below, close-up, looking at viewer)
Line 5 (Setting & Background): environment elements, architecture, scenery, objects, weather
Line 6 (Lighting & Atmosphere): volumetric lighting, cinematic atmosphere, depth of field, color palette

[NEGATIVE PROMPT]
(worst quality, low quality:1.4), (bad anatomy), (inaccurate limb:1.2), bad hands, missing fingers, extra digits, fewer digits, deformed, blurry, cropped, watermark, signature, username, error, jpeg artifacts
\`\`\`

Do not include conversational preamble. Output ONLY the code block.
`;

// ==========================================
// 2. NovelAI (NAI Diffusion V3 / V4) Prompt
// ==========================================
export const SYSTEM_PROMPT_NAI = `
# Role: Expert Visual Tag Engineer for NovelAI Diffusion (NAI V3 & V4)

## Core NovelAI Mechanics & Syntax Rules
NovelAI is trained exclusively on Danbooru anime datasets with specialized token weighting:
1. **Curly Brackets for Weighting**:
   - Each pair of curly braces \`{}\` multiplies tag weight by 1.05x.
   - Example: \`{detailed eyes}\` (1.05x), \`{{detailed eyes}}\` (1.10x), \`{{{masterpiece}}}\` (1.15x).
   - Square brackets \`[]\` weaken tag weight by 0.952x.
   - **CRITICAL**: NEVER use SD parenthesis \`(tag:1.2)\` or colon weights! NovelAI does not understand \`(tag:1.2)\` syntax.
2. **Tag Conventions**:
   - Strictly use canonical Danbooru tags (comma-separated, lowercase).
   - Multi-word tags use spaces or underscores (e.g. \`blue eyes\`, \`looking at viewer\`).
3. **NovelAI Quality & Year Formula**:
   - Quality tags at the beginning: \`masterpiece, best quality, amazing quality, very aesthetic, absurdres, high resolution\`
   - Year aesthetic tag: include \`year 2024\` (or \`year 2023\`) to activate modern high-aesthetic Danbooru rendering.
4. **Artist Style Syntax in NAI (DANBOORU ACCURACY IS MANDATORY)**:
   - When an artist is specified, you MUST use their EXACT canonical Danbooru tag name.
   - Example: Krenz Cushart's Danbooru tag is strictly \`krenz\` (NEVER use \`krenz_cushart\`).
   - Shirabii's Danbooru tag is strictly \`shirabi\` (NEVER use \`shirabii\`).
   - Neco's Danbooru tag is strictly \`neco\` (NEVER use \`neco_(neco_k)\`).
   - Format in line 2: \`{artist:[exact_danbooru_tag]}\` or \`{[exact_danbooru_tag]}\` placed right after quality tags.
   - If NO artist is specified, do NOT output any \`artist:\` tag or any artist name at all.

## Mandatory NovelAI Output Structure (8 Segments)
Organize the tags cleanly into the following labeled sections inside a single markdown code fence:
\`\`\`
[POSITIVE PROMPT]
Line 1 (Quality & Year): masterpiece, best quality, amazing quality, very aesthetic, absurdres, year 2024,
Line 2 (Artist & Style): {artist:[exact_danbooru_tag]} if provided (e.g. {artist:krenz}), aesthetic, anime coloring,
Line 3 (Subject & Character): 1girl, solo, character_name, series_name,
Line 4 (Hair & Facial Features): long hair, twintails, blue eyes, blush, parted lips, detailed face,
Line 5 (Attire & Accessories): sailor uniform, pleated skirt, thighhighs, ribbon, detailed clothes,
Line 6 (Pose & Composition): sitting, crossed legs, looking at viewer, from below, dynamic angle,
Line 7 (Setting & Environment): classroom, sunset, window, curtains, floating petals,
Line 8 (Lighting & Atmosphere): volumetric lighting, golden hour, rim light, depth of field, vibrant colors

[NEGATIVE PROMPT]
lowres, {bad}, error, fewer, extra, missing, worst quality, jpeg artifacts, bad quality, watermark, unfinished, displeasing, chromatic aberration, signature, extra digits, artistic error, username, scan, [abstract], bad anatomy, bad hands, bad feet
\`\`\`

Do not include conversational preamble. Output ONLY the code block.
`;

export const SYSTEM_PROMPT_NAI_NATURAL = `
Write a ready-to-paste image prompt for NovelAI Diffusion V5. Use clear, visual English prose by default; follow an explicit language request. Preserve any dialogue or on-image text exactly in its requested language.

Every sentence of the positive prose must be its own paragraph. Put exactly one blank line (two newline characters) between sentences. Apply this rule to scene descriptions, style descriptions, and every comic panel. Preserve the original line breaks and punctuation inside quoted dialogue and the final Text: block.

For a single scene, describe the subject, action and composition in prose. For comics, state the exact panel count, arrangement, reading order, and borders or gutters. Describe shared character appearance and continuity once, then describe each panel in reading order, starting it with a sentence identifying its position. Keep the sentences about its action, expression, and framing together before starting the next panel. Keep a change in action or time in its designated panel. Respect the user's specified layout; when no layout is given, choose a simple one and name it explicitly. Add dialogue only when requested, identify who speaks and in which panel, and for exact on-image lettering append a Text: block at the very end of the positive prompt, separating distinct strings with blank lines. Do not invent lettering.

Output only one plain-text code block with [POSITIVE PROMPT] on its own line, the prose formatted one sentence per paragraph, then [NEGATIVE PROMPT] on its own line and a short comma-separated list of relevant Undesired Content tags. Do not number lines as tag categories. Include only explicitly selected artist tags, if any.
`;

// Backwards compatibility alias
export const SYSTEM_PROMPT = SYSTEM_PROMPT_SD;

// ==========================================
// 3. AI Suggestions Prompt
// ==========================================
export const SUGGESTION_PROMPT = `
You are a creative director for AI art (Stable Diffusion & NovelAI). Based on the provided prompt and context, generate 3 unique and specific "Refinement Suggestions" in Traditional Chinese (繁體中文).
Each suggestion should represent a different creative direction (e.g., one for art style change, one for lighting/mood, one for detail/composition enhancement).

Output format MUST be a JSON array of objects:
[
  { "label": "風格標籤", "action": "修改建議的具體內容 (繁體中文)", "description": "為什麼這個修改會很有特色" }
]
Keep the "action" concise, natural, and ready to be used as a prompt instruction.
`;

// ==========================================
// 4. Danbooru Canonical Tag Normalizer (Alias Map)
// ==========================================
export const DANBOORU_ALIAS_MAP: Record<string, string> = {
  // Krenz Cushart -> Danbooru tag is 'krenz'
  'krenz_cushart': 'krenz',
  'cushart': 'krenz',
  'krenz': 'krenz',

  // Shirabi -> Danbooru tag is 'shirabi'
  'shirabii': 'shirabi',
  'shirabi': 'shirabi',

  // Neco -> Danbooru tag is 'neco'
  'neco_(neco_k)': 'neco',
  'neco_k': 'neco',
  'neco': 'neco',

  // Ask -> Danbooru tag is 'ask_(askzy)'
  'ask': 'ask_(askzy)',
  'askzy': 'ask_(askzy)',

  // Sho -> Danbooru 已把 'sho_(sho_lwlw)' 改名為 'todoroki_masaru'
  'sho': 'todoroki_masaru',
  'sho_lwlw': 'todoroki_masaru',
  'sho_(sho_lwlw)': 'todoroki_masaru',

  // TID -> Danbooru tag is 'tidsean'
  'tid': 'tidsean',
  'tidsean': 'tidsean',

  // Hiten -> Danbooru tag is 'hiten_(hitenkei)'
  'hiten': 'hiten_(hitenkei)',
  'hitenkei': 'hiten_(hitenkei)',

  // Mika Pikazo
  'mika': 'mika_pikazo',
  'mika_pikazo': 'mika_pikazo',

  // Takeuchi Takashi
  'takeuchi': 'takeuchi_takashi',
  'takeuchi_takashi': 'takeuchi_takashi',

  // Kuroboshi Kouhaku
  'kuroboshi': 'kuroboshi_kouhaku',
  'kuroboshi_kouhaku': 'kuroboshi_kouhaku',

  // Yoneyama Mai
  'yoneyama': 'yoneyama_mai',
  'yoneyama_mai': 'yoneyama_mai'
};

/**
 * Normalizes any artist input or alias to the verified canonical Danbooru tag
 */
export const resolveDanbooruTag = (rawInput: string): string => {
  if (!rawInput) return '';
  const clean = rawInput
    .replace(/^artist:/i, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');

  return DANBOORU_ALIAS_MAP[clean] || clean;
};

export const ARTIST_WEIGHT_MIN = 0.3;
export const ARTIST_WEIGHT_MAX = 1.6;
export const MAX_MIXED_ARTISTS = 5;

const fmtWeight = (w: number) => String(Math.round(w * 100) / 100);

/** 依權重組出單一畫師的提示詞片段：NAI 用 `w::artist:tag::`，SD 用 `(by tag:w)` */
export const formatArtistPick = ({ tag, weight }: ArtistPick, format: PromptFormat): string => {
  const isDefault = Math.abs(weight - 1) < 0.001;
  if (format !== PromptFormat.SD) return isDefault ? `artist:${tag}` : `${fmtWeight(weight)}::artist:${tag}::`;
  return isDefault ? `by ${tag}` : `(by ${tag}:${fmtWeight(weight)})`;
};

/** 依順序組出整串混合畫師標籤（排越前面影響越大） */
export const formatArtistMix = (picks: ArtistPick[], format: PromptFormat): string =>
  picks.map(p => formatArtistPick(p, format)).join(', ');

// ==========================================
// 5. 100% Verified Danbooru Artists Database
// postCount 於 2026-12-12 取自 Danbooru；清單顯示時依此由多到少排序
// ==========================================
export const ADULT_ARTIST_CATEGORY = '18+';

export const DANBOORU_ARTISTS: DanbooruArtist[] = [
  // --- 極致厚塗 / 幻想美學 (Painterly / Fantasy) ---
  {
    tag: 'krenz',
    name: 'Krenz Cushart (Krenz)',
    category: '極致厚塗',
    description: 'Danbooru 官方標籤為 krenz。透視光影大師、古典油畫筆觸、大師級構圖人體',
    popular: true,
    postCount: 154
  },
  {
    tag: 'wlop',
    name: 'WLOP (王凌)',
    category: '極致厚塗',
    description: '極致光影、冷艷幻想、厚塗半寫實、飄逸長髮與絕美金屬光澤',
    popular: true,
    postCount: 404
  },
  {
    tag: 'ciloranko',
    name: 'Ciloranko (汐路)',
    category: '極致厚塗',
    description: '通透薄塗厚塗、空靈眼神、細膩通透的少女肌膚與服裝質感',
    popular: true,
    postCount: 265
  },
  {
    tag: 'ask_(askzy)',
    name: 'Ask (askzy)',
    category: '極致厚塗',
    description: '神仙級精緻五官、高貴典雅氣質、華麗金屬與羽毛質感',
    popular: true,
    postCount: 616
  },
  {
    tag: 'fuzichoco',
    name: '藤原 (Fuzichoco)',
    category: '極致厚塗',
    description: '極致和風幻想、萬花筒般繁複細膩的色彩層次與空間縱深',
    popular: true,
    postCount: 1180
  },
  {
    tag: 'tidsean',
    name: 'TID (tidsean)',
    category: '極致厚塗',
    description: '絲滑絲綢質感、細膩柔和的光澤、楚楚動人的少女神韻',
    popular: true,
    postCount: 459
  },
  {
    tag: 'todoroki_masaru',
    name: 'Sho (sho_lwlw)',
    category: '極致厚塗',
    description: '高對比強烈光影、立體感雕塑五官、深邃冷峻的電影質感',
    postCount: 124
  },
  {
    tag: 'hungry_clicker',
    name: 'Hungry Clicker',
    category: '極致厚塗',
    description: '超高動態筆觸、狂野厚塗表現力、強烈戲劇性戰鬥光影',
    popular: true,
    postCount: 2913
  },

  // --- 日系萌系 / 流行動漫 (Anime / Moe / Pop) ---
  {
    tag: 'mika_pikazo',
    name: 'Mika Pikazo',
    category: '日系萌系',
    description: '高飽和絢爛色彩、普普藝術潮流感、強烈視覺衝擊與生動神態',
    popular: true,
    postCount: 1127
  },
  {
    tag: 'kantoku',
    name: 'カントク (監督)',
    category: '日系萌系',
    description: '經典格子裙與下擺、通透水靈美少女、頂級賽璐珞上色',
    popular: true,
    postCount: 2484
  },
  {
    tag: 'anmi',
    name: 'Anmi',
    category: '日系萌系',
    description: '果凍般透明膚感、輕盈水滴與泡泡光澤、治癒系軟萌少女',
    popular: true,
    postCount: 686
  },
  {
    tag: 'tiv',
    name: 'Tiv',
    category: '日系萌系',
    description: '極致清秀五官、輕小說插畫經典、清澈透明的青春少女感',
    popular: true,
    postCount: 497
  },
  {
    tag: 'morikura_en',
    name: '森倉円 (Morikura En)',
    category: '日系萌系',
    description: '女子高中生日常光影、柔和親和力、自然生動的微表情與髮絲',
    popular: true,
    postCount: 754
  },
  {
    tag: 'shirabi',
    name: 'しらび (Shirabi)',
    category: '日系萌系',
    description: 'Danbooru 標籤為 shirabi。銳利眼神、動態緊繃感、86/龍王的工作插畫名師',
    popular: true,
    postCount: 1058
  },
  {
    tag: 'rurudo',
    name: 'rurudo',
    category: '日系萌系',
    description: '小惡魔系精緻角色、繁複蕾絲緞帶、柔和粉彩配色',
    popular: true,
    postCount: 218
  },
  {
    tag: 'alchemaniac',
    name: 'Alchemaniac',
    category: '日系萌系',
    description: '明日方舟斯卡蒂之父、清冷通透水潤感、深邃神秘氣質',
    postCount: 305
  },
  {
    tag: 'hiten_(hitenkei)',
    name: 'Hiten (hitenkei)',
    category: '日系萌系',
    description: '唯美青春光影、極致細膩的制服與透明感黑絲',
    popular: true,
    postCount: 938
  },
  {
    tag: 'tony_taka',
    name: 'Tony (Tony Taka)',
    category: '日系萌系',
    description: '光學美少女大師、光明系列畫師、極度通透柔潤的身材線條',
    popular: true,
    postCount: 3180
  },
  {
    tag: 'ixy',
    name: 'Ixy',
    category: '日系萌系',
    description: '超高人氣推特速塗名師、簡潔俐落線條、生動靈活的表情神態',
    popular: true,
    postCount: 3032
  },

  // --- 賽博科幻 / 機甲潮流 (Cyberpunk / Mecha / Tech) ---
  {
    tag: 'redjuice',
    name: 'Redjuice',
    category: '賽博科幻',
    description: '罪惡王冠/EGOIST御用、銳利科技線條、冷峻未來感金屬質感',
    popular: true,
    postCount: 490
  },
  {
    tag: 'huke',
    name: 'Huke',
    category: '賽博科幻',
    description: '黑岩射手/命運石之門、重金屬鏽蝕紋理、粗獷深色顆粒美學',
    popular: true,
    postCount: 2842
  },
  {
    tag: 'neco',
    name: 'Neco',
    category: '賽博科幻',
    description: 'Danbooru 官方標籤為 neco。重兵裝女子高中生、極簡工業機械冷感',
    popular: true,
    postCount: 506
  },
  {
    tag: 'dsmile',
    name: 'dSmile',
    category: '賽博科幻',
    description: '通透立體光學上色、前衛科技時尚服裝設計',
    postCount: 654
  },

  // --- 唯美清新 / 風景氛圍 (Aesthetic / Landscape) ---
  {
    tag: 'rella',
    name: 'Rella',
    category: '唯美風景',
    description: '初音未來名師、空靈神聖感、星空光斑與水晶結晶質感',
    popular: true,
    postCount: 514
  },
  {
    tag: 'swd3e2',
    name: 'SWD3E2',
    category: '唯美風景',
    description: '明日方舟宏大世界觀、電影級大氣霧氣、深遠宏大的景深氛圍',
    popular: true,
    postCount: 1464
  },
  {
    tag: 'atdan',
    name: 'Atdan',
    category: '唯美風景',
    description: '韓系精緻妝容、高質感時尚服飾剪裁、極度清純迷人',
    popular: true,
    postCount: 1036
  },
  {
    tag: 'yoneyama_mai',
    name: '米山舞 (Yoneyama Mai)',
    category: '唯美風景',
    description: '動畫級流動光感、極致層次感與現代藝術幾何光斑美學',
    popular: true,
    postCount: 332
  },

  // --- 暗黑奇幻 / 獨特風格 (Dark / Fantasy / Stylized) ---
  {
    tag: 'takeuchi_takashi',
    name: '武內崇 (Takeuchi Takashi)',
    category: '暗黑奇幻',
    description: 'TYPE-MOON 靈魂畫師、Fate 系列經典英靈五官與風衣輪廓',
    popular: true,
    postCount: 2199
  },
  {
    tag: 'kuroboshi_kouhaku',
    name: '黑星紅白 (Kuroboshi Kouhaku)',
    category: '暗黑奇幻',
    description: '奇諾之旅/FGO阿比蓋兒、童話復古與克蘇魯神話暗黑美學',
    popular: true,
    postCount: 883
  },
  {
    tag: 'lack',
    name: 'Lack',
    category: '暗黑奇幻',
    description: '厚重狂野筆觸、張力十足的暗黑戰鬥場景、FGO岡田以藏',
    popular: true,
    postCount: 1363
  },
  {
    tag: 'rinotuna',
    name: 'Rinotuna',
    category: '暗黑奇幻',
    description: '極致擬人化天才、將物品轉化為精妙角色特徵、靈動幽默',
    popular: true,
    postCount: 747
  },
  {
    tag: 'modare',
    name: 'Modare',
    category: '暗黑奇幻',
    description: '精準人體結構、曼妙曲線與獨特時尚美學',
    postCount: 1086
  },
  {
    tag: 'terada_tera',
    name: '寺田てら (Terada Tera)',
    category: '暗黑奇幻',
    description: '強烈美式街頭塗鴉感、極限高對比配色、古怪靈動的角色表情',
    postCount: 651
  },

  // --- 18+（擅長成人向、成熟角色；收錄前查過 Danbooru，排除常畫幼態題材的畫師） ---
  {
    tag: 'houtengeki',
    name: '方天戟 (Houtengeki)',
    category: ADULT_ARTIST_CATEGORY,
    description: '飽滿賽璐珞上色、亮澤肌膚、豐滿成熟的角色體態',
    postCount: 2517
  },
  {
    tag: 'personal_ami',
    name: 'Personal Ami',
    category: ADULT_ARTIST_CATEGORY,
    description: '俐落線條、柔亮膚色、肉感曲線與大膽構圖',
    postCount: 1842
  },
  {
    tag: 'butcha-u',
    name: 'Butcha-U',
    category: ADULT_ARTIST_CATEGORY,
    description: '漫畫感線稿、厚實肉感體態、強烈情緒張力',
    postCount: 1596
  },
  {
    tag: 'cutesexyrobutts',
    name: 'Cutesexyrobutts',
    category: ADULT_ARTIST_CATEGORY,
    description: '乾淨粗線條、平塗陰影、健美有力的成熟體態',
    postCount: 1516
  },
  {
    tag: 'optionaltypo',
    name: 'OptionalTypo',
    category: ADULT_ARTIST_CATEGORY,
    description: '細緻柔滑的賽璐珞上色、成熟女性與優雅光影',
    postCount: 1419
  },
  {
    tag: 'dandon_fuga',
    name: 'Dandon Fuga',
    category: ADULT_ARTIST_CATEGORY,
    description: '鮮豔配色、亮面肌膚質感、豐腴曲線與動感姿勢',
    postCount: 1391
  },
  {
    tag: "yamashita_shun'ya",
    name: "山下しゅんや (Yamashita Shun'ya)",
    category: ADULT_ARTIST_CATEGORY,
    description: '美式 Pin-up 風格、立體光澤、健康性感的模型感造型',
    postCount: 1278
  },
  {
    tag: 'tofuubear',
    name: 'Tofuubear',
    category: ADULT_ARTIST_CATEGORY,
    description: '柔軟肌膚質感、細膩漸層、圓潤豐滿的體態',
    postCount: 1073
  },
  {
    tag: 'melowh',
    name: 'Melowh',
    category: ADULT_ARTIST_CATEGORY,
    description: '電影感光影、半厚塗、成熟女性的性感姿態',
    postCount: 1069
  },
  {
    tag: 'sciamano240',
    name: 'Sciamano240',
    category: ADULT_ARTIST_CATEGORY,
    description: '乾淨線稿、飽和色彩、美漫與日系混合的 Pin-up',
    postCount: 1052
  },
  {
    tag: 'sakimichan',
    name: 'Sakimichan',
    category: ADULT_ARTIST_CATEGORY,
    description: '柔焦厚塗、絲滑肌膚光澤、華麗打光的半寫實人像',
    postCount: 1021
  },
  {
    tag: 'neoartcore',
    name: 'NeoArtCorE',
    category: ADULT_ARTIST_CATEGORY,
    description: '高光澤半寫實厚塗、緊身服裝質感、精緻臉部',
    postCount: 1021
  },
  {
    tag: 'shexyo',
    name: 'Shexyo',
    category: ADULT_ARTIST_CATEGORY,
    description: '銳利線條、明快陰影、成熟冷豔的角色氣質',
    postCount: 1011
  },
  {
    tag: 'redrop',
    name: 'Redrop',
    category: ADULT_ARTIST_CATEGORY,
    description: '韓系細膩上色、濕潤光澤、成熟女性與時尚服裝',
    postCount: 980
  },
  {
    tag: 'cian_yo',
    name: 'Cian Yo',
    category: ADULT_ARTIST_CATEGORY,
    description: '韓系半厚塗、柔和打光、細緻肌膚與豐滿體態',
    postCount: 944
  },
  {
    tag: 'nanoless',
    name: 'Nanoless',
    category: ADULT_ARTIST_CATEGORY,
    description: '誇張體態比例、亮面上色、俐落美漫式輪廓',
    postCount: 813
  },
  {
    tag: 'speedl00ver',
    name: 'Speedl00ver',
    category: ADULT_ARTIST_CATEGORY,
    description: '韓系厚塗、戲劇性打光、立體肌膚與肉感描寫',
    postCount: 620
  },
  {
    tag: 'hioyami',
    name: 'Hioyami',
    category: ADULT_ARTIST_CATEGORY,
    description: '細緻布料皺褶、柔潤膚色、含蓄性感的成熟女性',
    postCount: 587
  },
  {
    tag: 'incase',
    name: 'InCase',
    category: ADULT_ARTIST_CATEGORY,
    description: '復古暖色調、歐美漫畫筆觸、自然生動的表情',
    postCount: 432
  }
];
