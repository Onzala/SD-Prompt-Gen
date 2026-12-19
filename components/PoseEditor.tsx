import { useCallback, useEffect, useRef, useState } from 'react';
import {
  PersonStanding, X, Download, Square, Sparkles, AlertCircle, FlaskConical, Info, Palette, ScanSearch, Brush, Plus,
  ImageIcon, PackageOpen, Expand, ImageUpscale, Loader2, Undo2, FolderCheck, FolderPlus, FolderOpen, Check, RefreshCw,
} from 'lucide-react';
import PoseWearLibrary from './PoseWearLibrary';
import ImageSlot from './ImageSlot';
import type { NaiImportRequest } from '../types';
import NovelAIStudio, { type NaiFormParams, type NaiRestoreRequest } from './NovelAIStudio';
import ImageViewer from './ImageViewer';
import { UPSCALE_FACTOR, estimateUpscaleAnlas, getNovelAIToken, upscaleNovelAIImage } from '../services/novelaiService';
import { useNaiQueue } from '../hooks/useNaiQueue';
import { recordNaiUpscale } from '../services/naiUsage';
import { zipSync, strToU8 } from 'fflate';
import {
  checkLocalSaveAvailable, isDirectoryPickerSupported, loadRememberedDirectory, openLocalDownloadsFolder,
  pickAutoSaveDirectory, queryDirectoryPermission, rememberDirectory, requestDirectoryPermission,
  saveGeneratedResultToDirectory, saveGeneratedResultToLocal, type DirectoryHandleWithPermission,
} from '../services/localSaveService';
import { checkLocalHistoryAvailable, loadSavedImageHistory, loadSavedNaiParams, readResultImage, resultImageDataUrl, savedImageUrl } from '../services/localHistory';
import { loadDirectoryImageHistory, loadDirectoryNaiParams } from '../services/directoryHistory';
import { preparePoseWearReference, referenceName, type SelectedPoseWearReference } from '../services/posewear';
import {
  ASPECT_RATIOS, IMAGE_MODELS, MAX_STYLE_REFS, analyzeArtStyle, fileToScaledDataUrl, generatePoseImage, restyleImage,
  type OutfitSource, type AspectRatio, type ImageSize, type PoseEditResult, type PoseSource,
} from '../services/poseEditService';

type PoseMode = 'library' | 'upload' | 'text';
type Busy = string | null;
type Engine = 'gemini' | 'novelai';

interface Props {
  hasApiKey: boolean;
  onNeedApiKey: () => void;
  showAdult: boolean;
  onShowAdultChange: (enabled: boolean) => void;
  naiImport?: NaiImportRequest | null;
  onHistoryDirectory: (dir: DirectoryHandleWithPermission | null, picked: boolean) => void;
}

type SaveStatus = 'saving' | 'saved' | 'failed' | 'unavailable';
type DirStatus = 'none' | 'needs-permission' | 'ready';

interface ResultEntry extends PoseEditResult {
  id: number;
  kind: 'pose' | 'restyle' | 'nai' | 'upscale';
  seed?: number;
  naiParams?: NaiFormParams; // NovelAI 生成當時的設定，供回填
  hasNaiParams?: boolean;
  fromDirectory?: boolean; // 線上版從授權資料夾讀回的舊圖
  saveStatus?: SaveStatus;
  savedFile?: string;
  savedTarget?: string;
  saveError?: string;
}

const kindIsBackground = (kind: ResultEntry['kind']) => kind === 'nai' || kind === 'upscale';

// 畫風參考圖：最多 3 張小縮圖
function StyleRefs({ images, onChange, disabled }: { images: string[]; onChange: (images: string[]) => void; disabled: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    try {
      const room = MAX_STYLE_REFS - images.length;
      const loaded = await Promise.all([...files].slice(0, room).map(f => fileToScaledDataUrl(f, 1536)));
      onChange([...images, ...loaded]);
    } catch (e: any) {
      setError(e.message);
    }
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {images.map((src, i) => (
          <div key={i} className="relative">
            <img src={src} alt={`畫風參考 ${i + 1}`} className="h-14 w-14 rounded-lg border border-fg/[0.06] bg-slate-900 object-cover" />
            <button type="button" disabled={disabled} onClick={() => onChange(images.filter((_, j) => j !== i))}
              className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-slate-800 text-slate-300 ring-1 ring-fg/10 hover:bg-rose-500 hover:text-white"
              aria-label={`移除畫風參考 ${i + 1}`}>
              <X size={11} />
            </button>
          </div>
        ))}
        {images.length < MAX_STYLE_REFS && (
          <label className={`grid h-14 w-14 cursor-pointer place-items-center rounded-lg border border-dashed border-fg/15 text-slate-400 hover:border-fg/30 hover:text-fg ${disabled ? 'pointer-events-none opacity-50' : ''}`}
            title="加入同角色或同畫風的其他圖">
            <input type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={disabled}
              aria-label="加入畫風參考圖" onChange={e => { void add(e.target.files); e.target.value = ''; }} />
            <Plus size={16} />
          </label>
        )}
      </div>
      {error && <p className="mt-1 text-[11px] text-rose-300">{error}</p>}
    </div>
  );
}

export default function PoseEditor({ hasApiKey, onNeedApiKey, showAdult, onShowAdultChange, naiImport, onHistoryDirectory }: Props) {
  const [characterImage, setCharacterImage] = useState<string | null>(null);
  const [styleRefs, setStyleRefs] = useState<string[]>([]);
  const [styleDescription, setStyleDescription] = useState('');
  const [autoAnalyze, setAutoAnalyze] = useState(true);
  const [mode, setMode] = useState<PoseMode>('library');
  const [libraryPose, setLibraryPose] = useState<SelectedPoseWearReference[]>([]);
  const [uploadedPose, setUploadedPose] = useState<string | null>(null);
  const [poseText, setPoseText] = useState('');
  const [extra, setExtra] = useState('');
  const [model, setModel] = useState(IMAGE_MODELS[0].id);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('auto');
  const [imageSize, setImageSize] = useState<ImageSize>('1K');
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [results, setResults] = useState<ResultEntry[]>([]);
  const [savedOffset, setSavedOffset] = useState<number | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const historyRequest = useRef(false);
  const historySource = useRef<DirectoryHandleWithPermission | null>(null);
  const pickedDir = useRef(false);
  const lastResultId = useRef(0);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [engine, setEngine] = useState<Engine>('gemini');
  useEffect(() => { if (naiImport) setEngine('novelai'); }, [naiImport?.nonce]);
  // 服裝（素材庫）
  const [outfitSel, setOutfitSel] = useState<SelectedPoseWearReference[]>([]);
  // 本機自動存檔至 GenDownloads/ 狀態（null = 偵測中、true = Vite 本機伺服器可用、false = 純靜態環境）
  const [localSaveAvailable, setLocalSaveAvailable] = useState<boolean | null>(null);
  // 瀏覽器 File System Access API 自動存檔資料夾（供線上版 GitHub Pages 使用）
  const [dirHandle, setDirHandle] = useState<DirectoryHandleWithPermission | null>(null);
  const [dirStatus, setDirStatus] = useState<DirStatus>('none');
  const dirHandleRef = useRef<DirectoryHandleWithPermission | null>(null);
  const dirStatusRef = useRef<DirStatus>('none');
  dirHandleRef.current = dirHandle;
  dirStatusRef.current = dirStatus;
  const fsPickerSupported = isDirectoryPickerSupported();
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const loading = busy !== null;
  const hasOutfit = outfitSel.length > 0;

  const loadHistoryPage = useCallback(async (offset: number) => {
    if (historyRequest.current) return;
    historyRequest.current = true;
    const dir = historySource.current;
    setSavedOffset(offset);
    setHistoryLoading(true);
    setHistoryError(false);
    try {
      const { entries, next } = dir
        ? await loadDirectoryImageHistory(dir, offset)
        : await loadSavedImageHistory(offset).then(page => ({
          ...page, entries: page.entries.map(entry => ({ ...entry, image: savedImageUrl(entry.file) })),
        }));
      if (!mountedRef.current || historySource.current !== dir) return;
      setResults(previous => {
        const ids = new Set(previous.map(result => result.id));
        const files = new Set(previous.map(result => result.savedFile));
        const restored: ResultEntry[] = entries.filter(entry => !ids.has(entry.id) && !files.has(entry.file)).map(entry => ({
          ...entry,
          fromDirectory: !!dir,
          saveStatus: 'saved',
          savedFile: entry.file,
          savedTarget: dir?.name ?? 'GenDownloads',
        }));
        return [...previous, ...restored];
      });
      setSavedOffset(next);
    } catch {
      if (mountedRef.current && historySource.current === dir) setHistoryError(true);
    } finally {
      // 讀取途中換了資料夾，就由新資料夾的讀取接手狀態
      if (historySource.current === dir) {
        historyRequest.current = false;
        if (mountedRef.current) setHistoryLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    void checkLocalHistoryAvailable().then(available => {
      if (active && available) void loadHistoryPage(0);
    });
    return () => { active = false; };
  }, [loadHistoryPage]);

  useEffect(() => {
    mountedRef.current = true;
    void checkLocalSaveAvailable().then(ok => {
      if (mountedRef.current) setLocalSaveAvailable(ok);
    });
    if (fsPickerSupported) {
      void loadRememberedDirectory().then(async handle => {
        if (!mountedRef.current || !handle) return;
        const perm = await queryDirectoryPermission(handle);
        if (!mountedRef.current) return;
        setDirHandle(handle);
        setDirStatus(perm === 'granted' ? 'ready' : 'needs-permission');
      });
    }
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, [fsPickerSupported]);

  // 線上版：資料夾可用後讀回舊圖與提示詞歷史；更換或停用時先移除上一個資料夾的舊圖
  useEffect(() => {
    if (localSaveAvailable !== false) return;
    const dir = dirStatus === 'ready' ? dirHandle : null;
    if (historySource.current === dir) return;
    historySource.current = dir;
    historyRequest.current = false;
    setResults(previous => previous.filter(entry => !entry.fromDirectory));
    setSavedOffset(null);
    setHistoryLoading(false);
    setHistoryError(false);
    onHistoryDirectory(dir, pickedDir.current);
    pickedDir.current = false;
    if (dir) void loadHistoryPage(0);
  }, [localSaveAvailable, dirHandle, dirStatus, loadHistoryPage, onHistoryDirectory]);

  const loadEntryParams = (file: string) =>
    historySource.current ? loadDirectoryNaiParams(historySource.current, file) : loadSavedNaiParams(file);

  const handlePickSaveDir = async () => {
    try {
      const handle = await pickAutoSaveDirectory();
      if (!handle || !mountedRef.current) return;
      pickedDir.current = true;
      setDirHandle(handle);
      setDirStatus('ready');
      setWarning(null);
    } catch (e: any) {
      setWarning(e?.message || '無法開啟資料夾選取視窗。');
    }
  };

  const handleRestoreSaveDir = async () => {
    if (!dirHandle) return handlePickSaveDir();
    const granted = await requestDirectoryPermission(dirHandle);
    if (!mountedRef.current) return;
    if (granted) {
      setDirStatus('ready');
      setWarning(null);
    } else {
      await handlePickSaveDir();
    }
  };

  const handleClearSaveDir = () => {
    setDirHandle(null);
    setDirStatus('none');
    void rememberDirectory(null);
  };

  const handleOpenSaveDir = async () => {
    try {
      const ok = await openLocalDownloadsFolder();
      if (!ok) setWarning('無法開啟本機 GenDownloads 資料夾。');
    } catch (e: any) {
      setWarning(e?.message || '無法開啟資料夾。');
    }
  };
  useEffect(() => {
    if (!showAdult) {
      setLibraryPose(current => current.filter(entry => !entry.reference.adult));
      setOutfitSel(current => current.filter(entry => !entry.reference.adult));
    }
  }, [showAdult]);

  const changeCharacter = (image: string | null) => {
    setCharacterImage(image);
    setStyleDescription(''); // 換了角色圖，畫風描述就要重新分析
  };

  const poseReady = mode === 'library' ? libraryPose.length > 0 : mode === 'upload' ? !!uploadedPose : !!poseText.trim();
  const canGenerate = !!characterImage && poseReady;
  const price = IMAGE_MODELS.find(m => m.id === model)?.price[imageSize];
  const active = results.find(r => r.id === activeId) ?? results[0];

  const naiQueue = useNaiQueue(msg => setWarning(prev => (prev?.split('\n').includes(msg) ? prev : prev ? `${prev}\n${msg}` : msg)));
  const enqueueNai: typeof naiQueue.enqueue = (label, task, sourceId) => {
    setError(null);
    setWarning(null);
    naiQueue.enqueue(label, task, sourceId);
  };

  // 共用：建立 AbortController、處理錯誤與狀態
  const run = async (kind: string, task: (signal: AbortSignal, warn: (msg: string) => void) => Promise<void>, needGemini = true) => {
    if (needGemini && !hasApiKey) return onNeedApiKey();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(kind);
    setError(null);
    setWarning(null);
    try {
      await task(controller.signal, msg => setWarning(prev => (prev ? `${prev}\n${msg}` : msg)));
    } catch (e: any) {
      if (!controller.signal.aborted && e.message !== 'GenerationCancelled') setError(e.message || '生成失敗');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(null);
    }
  };

  const stop = () => abortRef.current?.abort();

  const fileBase = (entry: ResultEntry) =>
    `pose-${entry.kind}-${new Date(entry.id).toISOString().replace(/[:.]/g, '-').slice(0, 19)}`;
  const imageExt = (dataUrl: string) => dataUrl.match(/^data:image\/(\w+)/)?.[1]?.replace('jpeg', 'jpg') ?? 'png';
  const entryInfoText = (entry: ResultEntry) =>
    [entry.usedModel, entry.seed != null ? `seed: ${entry.seed}` : '', entry.text ?? ''].filter(Boolean).join('\n');

  const updateEntrySaveState = (id: number, patch: Pick<ResultEntry, 'saveStatus' | 'savedFile' | 'savedTarget' | 'saveError'>) => {
    setResults(prev => prev.map(item => (item.id === id ? { ...item, ...patch } : item)));
  };

  // 生成成功後自動將圖片與參數文字存到本地資料夾（優先使用本機 Vite API，線上版則走 File System Access API）
  const autoSaveEntry = async (entry: ResultEntry, allowPermissionPrompt = false) => {
    if (!entry.image) return;
    const payload = {
      baseName: fileBase(entry),
      imageDataUrl: entry.image,
      infoText: entryInfoText(entry),
      history: {
        id: entry.id,
        usedModel: entry.usedModel,
        seed: entry.seed,
        text: entry.text,
        naiParams: entry.naiParams,
      },
    };
    const activeDir = dirHandleRef.current;
    const useDirApi = localSaveAvailable === false && !!activeDir && (dirStatusRef.current === 'ready' || allowPermissionPrompt);

    updateEntrySaveState(entry.id, { saveStatus: 'saving', saveError: undefined });

    if (useDirApi && activeDir) {
      const res = await saveGeneratedResultToDirectory(activeDir, payload, allowPermissionPrompt);
      if (!mountedRef.current) return;
      if (res.status === 'saved') {
        setDirStatus('ready');
        updateEntrySaveState(entry.id, { saveStatus: 'saved', savedFile: res.imageFile, savedTarget: res.targetName ?? activeDir.name, saveError: undefined });
      } else {
        updateEntrySaveState(entry.id, { saveStatus: 'failed', saveError: res.error || '寫入資料夾失敗' });
      }
      return;
    }

    const res = await saveGeneratedResultToLocal(payload);
    if (!mountedRef.current) return;
    if (res.status === 'saved') {
      setLocalSaveAvailable(true);
      updateEntrySaveState(entry.id, { saveStatus: 'saved', savedFile: res.imageFile, savedTarget: res.targetName ?? 'GenDownloads', saveError: undefined });
    } else if (res.status === 'unavailable') {
      setLocalSaveAvailable(false);
      // 偵測到是純靜態環境，若使用者已授權資料夾則順手改走 File System Access API
      if (dirHandleRef.current && dirStatusRef.current === 'ready') {
        const dirRes = await saveGeneratedResultToDirectory(dirHandleRef.current, payload, allowPermissionPrompt);
        if (!mountedRef.current) return;
        if (dirRes.status === 'saved') {
          updateEntrySaveState(entry.id, { saveStatus: 'saved', savedFile: dirRes.imageFile, savedTarget: dirRes.targetName ?? dirHandleRef.current.name, saveError: undefined });
        } else {
          updateEntrySaveState(entry.id, { saveStatus: 'failed', saveError: dirRes.error || '寫入資料夾失敗' });
        }
      } else {
        updateEntrySaveState(entry.id, { saveStatus: 'unavailable', saveError: undefined });
      }
    } else {
      updateEntrySaveState(entry.id, { saveStatus: 'failed', saveError: res.error || '存檔失敗' });
    }
  };

  const pushResult = (res: PoseEditResult, kind: ResultEntry['kind'], seed?: number, naiParams?: NaiFormParams) => {
    const canDirAutoSave = !!dirHandleRef.current && dirStatusRef.current === 'ready';
    const canAutoSave = !!res.image && (localSaveAvailable !== false || canDirAutoSave);
    const id = Math.max(Date.now(), lastResultId.current + 1);
    lastResultId.current = id;
    const entry: ResultEntry = {
      ...res,
      id,
      kind,
      seed,
      naiParams,
      saveStatus: res.image ? (canAutoSave ? 'saving' : 'unavailable') : undefined,
    };
    // 正在看舊圖時不要被背景完成的新圖切走
    const viewingOlder = kindIsBackground(kind) && active && results[0] && active.id !== results[0].id;
    setResults(prev => [entry, ...prev]);
    setActiveId(viewingOlder ? active.id : entry.id);
    if (canAutoSave) void autoSaveEntry(entry);
  };
  // 背景工作完成時，畫面可能已重新 render 多次，要用最新的 pushResult
  const pushResultRef = useRef(pushResult);
  pushResultRef.current = pushResult;

  const resolvePose = async (signal: AbortSignal): Promise<PoseSource> => {
    if (mode === 'library') {
      const ref = await preparePoseWearReference(libraryPose[0], signal);
      return { image: ref.image, title: ref.title, description: ref.description };
    }
    if (mode === 'upload') return { image: uploadedPose! };
    return { description: poseText.trim() };
  };

  const resolveOutfit = async (signal: AbortSignal): Promise<OutfitSource | undefined> => {
    if (!outfitSel[0]) return undefined;
    const ref = await preparePoseWearReference(outfitSel[0], signal);
    return { image: ref.image, title: referenceName(outfitSel[0].reference), description: ref.description };
  };

  const handleAnalyze = () => characterImage && run('analyze', async signal => {
    setStyleDescription(await analyzeArtStyle(characterImage, signal));
  });

  const handleGenerate = () => {
    if (!canGenerate || !characterImage) return;
    return run('generate', async signal => {
      let style = styleDescription;
      if (autoAnalyze && !style.trim()) {
        try {
          style = await analyzeArtStyle(characterImage, signal);
          setStyleDescription(style);
        } catch (e: any) {
          if (signal.aborted || e.message === 'GenerationCancelled') throw e;
          setWarning(`${e.message} 這次先不帶畫風描述生成。`);
        }
      }
      const pose = await resolvePose(signal);
      const outfit = await resolveOutfit(signal);
      const res = await generatePoseImage({
        characterImage, styleRefs, styleDescription: style, pose, outfit, extraInstruction: extra,
        model, aspectRatio, imageSize, signal,
      });
      if (!signal.aborted) pushResult({
        ...res,
        text: [
          `尺寸：${aspectRatio} · ${imageSize}`,
          `姿勢：${[pose.title, pose.description].filter(Boolean).join(' · ') || '參考圖片'}`,
          outfit && `服裝：${[outfit.title, outfit.description].filter(Boolean).join(' · ')}`,
          style.trim() && `畫風：${style.trim()}`,
          extra.trim() && `補充指示：${extra.trim()}`,
          res.text,
        ].filter(Boolean).join('\n'),
      }, 'pose');
    });
  };

  const handleRestyle = () => {
    if (!characterImage || !active?.image) return;
    const draftImage = active.image;
    return run('restyle', async signal => {
      const res = await restyleImage({
        characterImage, styleRefs, styleDescription, draftImage: await resultImageDataUrl(draftImage), keepDraftOutfit: hasOutfit, extraInstruction: extra,
        model, aspectRatio, imageSize, signal,
      });
      if (!signal.aborted) pushResult({
        ...res,
        text: [
          `尺寸：${aspectRatio} · ${imageSize}`,
          styleDescription.trim() && `畫風：${styleDescription.trim()}`,
          extra.trim() && `補充指示：${extra.trim()}`,
          res.text,
        ].filter(Boolean).join('\n'),
      }, 'restyle');
    });
  };

  // NovelAI 官方 Upscale：費用依輸入尺寸，圖載入後才知道
  const [imageSizes, setImageSizes] = useState<Record<number, { width: number; height: number }>>({});
  const activeSize = active ? imageSizes[active.id] : undefined;
  const upscaleCost = activeSize ? estimateUpscaleAnlas(activeSize.width, activeSize.height) : null;

  // 把這張圖當時的設定填回 NovelAI 表單
  const [restoreRequest, setRestoreRequest] = useState<NaiRestoreRequest | null>(null);
  const handleRestore = async (full: boolean) => {
    if (!active) return;
    try {
      const params = active.naiParams ?? (active.hasNaiParams && active.savedFile ? await loadEntryParams(active.savedFile) : undefined);
      if (!params) return;
      setEngine('novelai');
      setRestoreRequest({ params, full, nonce: Date.now() });
    } catch (error) {
      setWarning(error instanceof Error ? error.message : '無法回填 NovelAI 參數。');
    }
  };

  const upscalePending = !!active && naiQueue.jobs.some(j => j.sourceId === active.id && j.status !== 'failed');
  const handleUpscale = () => {
    if (!active?.image || !activeSize || upscaleCost == null) return;
    const { image, usedModel, text, seed, naiParams, hasNaiParams, savedFile } = active;
    if (!getNovelAIToken()) return setError('放大需要 NovelAI token，請先到 NovelAI 分頁填入 Persistent API Token。');
    enqueueNai(`放大 ${UPSCALE_FACTOR}× · ${usedModel}`, async signal => {
      const params = naiParams ?? (hasNaiParams && savedFile ? await loadEntryParams(savedFile) : undefined);
      const upscaled = await upscaleNovelAIImage({ token: getNovelAIToken(), image: await resultImageDataUrl(image), signal });
      recordNaiUpscale(upscaleCost); // 已扣 Anlas，即使這時按了停止也要記
      if (signal.aborted) return;
      const note = `Upscale ${UPSCALE_FACTOR}×（原圖 ${activeSize.width}×${activeSize.height}）`;
      pushResultRef.current({
        image: upscaled, usedModel: `${usedModel} · Upscale ${UPSCALE_FACTOR}×`, text: [text, note].filter(Boolean).join('\n'),
      }, 'upscale', seed, params);
    }, active.id);
  };

  const download = (entry: ResultEntry) => {
    if (!entry.image) return;
    const a = document.createElement('a');
    a.href = entry.image;
    a.download = entry.savedFile ?? `${fileBase(entry)}.${imageExt(entry.image)}`;
    a.click();
  };

  // 將已載入的圖片及參數文字壓成一個 zip
  const downloadAll = async () => {
    const withImage = results.filter(r => r.image);
    if (!withImage.length) return;
    const files: Record<string, Uint8Array> = {};
    const usedNames = new Set<string>();
    try {
      for (const entry of [...withImage].reverse()) {
        const rawBase = fileBase(entry);
        let base = rawBase;
        for (let n = 1; usedNames.has(base); n++) base = `${rawBase}-${n}`;
        usedNames.add(base);
        const image = await readResultImage(entry.image!);
        const extension = entry.savedFile?.split('.').pop() ?? imageExt(entry.image!);
        files[`${base}.${extension}`] = new Uint8Array(await image.arrayBuffer());
        const info = entryInfoText(entry);
        if (info) files[`${base}.txt`] = strToU8(info);
      }
      // 圖片本身已壓縮，用 level 0 只打包不再壓。
      const zipped = zipSync(files, { level: 0 });
      const url = URL.createObjectURL(new Blob([zipped as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `images-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setWarning('無法打包圖片，請確認已存檔的圖片仍在 GenDownloads。');
    }
  };
  const imageCount = results.filter(r => r.image).length;
  // 全螢幕看圖
  // 記結果 id 而不是索引：背景完成的新圖會插到最前面
  const [viewerId, setViewerId] = useState<number | null>(null);
  const viewable = results.filter(r => r.image);
  const showResultHistory = results.length > 0 || historyLoading || historyError || savedOffset !== null;
  const openViewer = (entry: ResultEntry) => {
    if (entry.image) setViewerId(entry.id);
  };
  const viewerIndex = viewable.findIndex(r => r.id === viewerId);

  const tabs: { id: PoseMode; label: string }[] = [
    { id: 'library', label: '素材庫' },
    { id: 'upload', label: '上傳圖片' },
    { id: 'text', label: '文字描述' },
  ];

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-6">
    <section className="card min-w-0 self-start overflow-x-clip" aria-labelledby="pose-edit-title">
      <div className="card-header">
        <h2 id="pose-edit-title" className="card-title">
          <PersonStanding size={15} className="text-emerald-300" />
          姿勢調整
          <span className="chip border-amber-500/30 bg-amber-500/10 text-amber-200">
            <FlaskConical size={11} /> 實驗
          </span>
        </h2>
        <span className="text-[11px] text-slate-500">直接產生圖片</span>
      </div>

      <div className="space-y-4 px-4 pb-4">
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-fg/[0.06] bg-slate-950/40 p-1" role="tablist" aria-label="生圖引擎">
          {([
            { id: 'gemini', label: 'Gemini', note: '畫風對照最好，審查嚴' },
            { id: 'novelai', label: 'NovelAI', note: 'Precise Reference，可成人內容' },
          ] as const).map(option => (
            <button key={option.id} type="button" role="tab" aria-selected={engine === option.id}
              onClick={() => { setEngine(option.id); setError(null); setWarning(null); }} disabled={loading}
              className={`rounded-lg px-3 py-1.5 text-left transition-colors ${engine === option.id
                ? 'bg-violet-500/20 text-violet-100 ring-1 ring-violet-500/40'
                : 'text-slate-400 hover:bg-fg/[0.04] hover:text-fg'}`}>
              <span className="block text-xs font-semibold">{option.label}</span>
              <span className="block text-[10px] opacity-80">{option.note}</span>
            </button>
          ))}
        </div>

        {engine === 'novelai' ? (
          <NovelAIStudio
            hasApiKey={hasApiKey}
            onNeedApiKey={onNeedApiKey}
            showAdult={showAdult}
            onShowAdultChange={onShowAdultChange}
            busy={busy}
            run={run}
            stop={stop}
            enqueue={enqueueNai}
            pendingJobs={naiQueue.pending}
            queueFull={naiQueue.isFull}
            onResult={(res, seed, params) => pushResultRef.current(res, 'nai', seed, params)}
            restoreRequest={restoreRequest}
            importRequest={naiImport}
          />
        ) : (<>
        <div>
          <div className="field-label">A · 角色圖</div>
          <ImageSlot label="角色圖" hint="要保留長相、服裝與畫風的角色" image={characterImage}
            onChange={changeCharacter} disabled={loading} />
        </div>

        {/* 畫風一致（Gemini） */}
        {engine === 'gemini' && <div className="space-y-3 rounded-xl border border-fuchsia-500/15 bg-fuchsia-500/[0.03] p-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-fuchsia-200">
            <Palette size={13} /> 畫風一致
          </div>
          <div>
            <div className="field-label">
              <span>畫風參考圖（選填，最多 {MAX_STYLE_REFS} 張）</span>
            </div>
            <StyleRefs images={styleRefs} onChange={setStyleRefs} disabled={loading} />
            <p className="mt-1 text-[11px] text-slate-500">同一個角色或同一位畫師的其他圖，越多張畫風越穩。</p>
          </div>
          <div>
            <div className="field-label">
              <span>畫風描述</span>
              <button type="button" onClick={handleAnalyze} disabled={!characterImage || loading}
                className="btn-ghost h-7 px-2 text-[11px]">
                <ScanSearch size={12} /> {busy === 'analyze' ? '分析中…' : '從角色圖分析'}
              </button>
            </div>
            <textarea className="input min-h-[84px] resize-y font-mono text-[11px] leading-relaxed" value={styleDescription}
              onChange={e => setStyleDescription(e.target.value)} disabled={loading} aria-label="畫風描述"
              placeholder="例如：- thin dark-brown line art, slightly tapered&#10;- 2-tone cel shading with hard edges, purple-tinted shadows&#10;- large glossy eyes with two white highlights" />
            <label className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-400">
              <input type="checkbox" checked={autoAnalyze} onChange={e => setAutoAnalyze(e.target.checked)} disabled={loading} />
              留空時，生成前自動分析（用文字模型，費用很低）
            </label>
          </div>
        </div>}

        <div>
          <div className="field-label">
            <span>B · 目標姿勢</span>
            <div className="flex gap-1" role="tablist" aria-label="姿勢來源">
              {tabs.map(tab => (
                <button key={tab.id} type="button" role="tab" aria-selected={mode === tab.id}
                  onClick={() => setMode(tab.id)} disabled={loading}
                  className={`rounded-md border px-2 py-0.5 text-[11px] ${mode === tab.id
                    ? 'border-violet-500/50 bg-violet-500/20 text-violet-200'
                    : 'border-fg/[0.08] text-slate-400 hover:text-fg'}`}>
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          {mode === 'library' && (
            <PoseWearLibrary
              selected={libraryPose}
              onChange={setLibraryPose}
              showAdult={showAdult}
              onShowAdultChange={onShowAdultChange}
              disabled={loading}
              groups={['姿勢']}
              label="從素材庫挑一個姿勢"
              hint="姿勢線稿、深度姿勢"
            />
          )}
          {mode === 'upload' && (
            <ImageSlot label="姿勢參考圖" hint="只會參考它的動作與鏡頭角度" image={uploadedPose}
              onChange={setUploadedPose} disabled={loading} />
          )}
          {mode === 'text' && (
            <textarea className="input min-h-[72px] resize-y" value={poseText} disabled={loading}
              onChange={e => setPoseText(e.target.value)} aria-label="姿勢描述"
              placeholder="例如：坐在椅子上翹腳，右手托腮，看向鏡頭，略為俯視的角度" />
          )}
        </div>

        <div>
          <PoseWearLibrary
            selected={outfitSel}
            onChange={setOutfitSel}
            showAdult={showAdult}
            onShowAdultChange={onShowAdultChange}
            disabled={loading}
            groups={['服裝']}
            label="C · 換穿服裝（選填）"
            hint="從素材庫挑一套服裝；不選就沿用角色圖的衣服"
          />
          {hasOutfit && engine === 'gemini' && (
            <p className="mt-1 text-[11px] text-slate-500">服裝圖會一起送給 Gemini，只取衣服的設計與顏色，以角色圖的畫風重畫。</p>
          )}
        </div>

        <div>
          <div className="field-label">額外指示（選填）</div>
          <input className="input" value={extra} onChange={e => setExtra(e.target.value)} disabled={loading}
            placeholder="例如：背景改成白色、保持全身入鏡" aria-label="額外指示" />
        </div>

        {engine === 'gemini' && <div className="grid gap-3 sm:grid-cols-3">
          <label className="min-w-0">
            <span className="field-label">圖片模型</span>
            <select className="input py-1.5 text-xs" value={model} disabled={loading} onChange={e => setModel(e.target.value)}>
              {IMAGE_MODELS.map(m => <option key={m.id} value={m.id}>{m.label}（{m.note}）</option>)}
            </select>
          </label>
          <label className="min-w-0">
            <span className="field-label">比例</span>
            <select className="input py-1.5 text-xs" value={aspectRatio} disabled={loading}
              onChange={e => setAspectRatio(e.target.value as AspectRatio)}>
              {ASPECT_RATIOS.map(r => <option key={r} value={r}>{r === 'auto' ? '自動' : r}</option>)}
            </select>
          </label>
          <label className="min-w-0">
            <span className="field-label">解析度</span>
            <select className="input py-1.5 text-xs" value={imageSize} disabled={loading}
              onChange={e => setImageSize(e.target.value as ImageSize)}>
              <option value="1K">1K</option>
              <option value="2K">2K</option>
            </select>
          </label>
        </div>}

        {engine === 'gemini' && <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
          <Info size={12} className="mt-0.5 shrink-0" />
          <span>
            圖片生成需要付費方案的 API 金鑰，每張約 US${price?.toFixed(3) ?? '—'}（官方定價），「風格校正」會再算一張。
            圖片模型的安全審查比文字嚴，暴露、暴力或看起來像未成年的角色容易被擋；被擋或空白會記進「審查統計」。輸出圖帶有 SynthID 浮水印。
          </span>
        </p>}
        </>)}
      </div>

      {engine === 'gemini' && (
        <>
        <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-end gap-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:sticky sm:inset-x-auto sm:z-20 sm:rounded-b-2xl sm:pb-3 border-t border-fg/[0.08] bg-slate-900/95 px-4 py-3 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.45)] backdrop-blur-md">
          <button type="button" onClick={loading ? stop : handleGenerate} disabled={!loading && !canGenerate}
            className={loading ? 'btn h-10 bg-rose-500/90 px-5 text-sm text-white hover:bg-rose-500' : 'btn-primary h-10 px-5 text-sm'}>
            {loading ? <Square size={14} fill="currentColor" /> : <Sparkles size={15} />}
            {loading ? '停止' : '生成姿勢圖'}
          </button>
        </div></>
      )}

    </section>

    <section className="card min-w-0 overflow-hidden lg:sticky lg:top-[4.75rem] lg:max-h-[calc(100vh-6.25rem)] lg:self-start lg:overflow-y-auto" aria-labelledby="pose-result-title">
      <div className="card-header flex-wrap">
        <h2 id="pose-result-title" className="card-title flex-wrap">
          <ImageIcon size={15} className="text-sky-300" /> 生成結果
          {localSaveAvailable && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="chip border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                title="每次生成圖片都會自動將圖片與參數文字存進專案 GenDownloads 資料夾"
              >
                <FolderCheck size={11} /> 自動存檔 GenDownloads
              </span>
              <button
                type="button"
                onClick={() => void handleOpenSaveDir()}
                className="btn-ghost h-7 px-2 text-[11px]"
                title="在檔案總管開啟 GenDownloads 資料夾"
              >
                <FolderOpen size={12} /> 打開資料夾
              </button>
            </span>
          )}
          {localSaveAvailable === false && fsPickerSupported && dirStatus === 'ready' && dirHandle && (
            <span className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => void handlePickSaveDir()}
                className="chip border-emerald-500/25 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                title={`已啟用自動存檔到本機資料夾「${dirHandle.name}」（點擊可更換資料夾）`}
              >
                <FolderCheck size={11} /> 自動存檔：{dirHandle.name}
              </button>
              <button
                type="button"
                onClick={handleClearSaveDir}
                className="rounded-full p-0.5 text-slate-400 hover:bg-fg/10 hover:text-fg"
                title="停用自動存檔資料夾"
                aria-label="停用自動存檔資料夾"
              >
                <X size={11} />
              </button>
            </span>
          )}
          {localSaveAvailable === false && fsPickerSupported && dirStatus === 'needs-permission' && dirHandle && (
            <span className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => void handleRestoreSaveDir()}
                className="chip border-amber-500/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20"
                title={`瀏覽器重開後需重新授權一次，即可讀回「${dirHandle.name}」的舊圖並繼續自動存檔`}
              >
                <FolderCheck size={11} /> 授權讀取與存檔（{dirHandle.name}）
              </button>
              <button
                type="button"
                onClick={handleClearSaveDir}
                className="rounded-full p-0.5 text-slate-400 hover:bg-fg/10 hover:text-fg"
                title="移除記憶的資料夾"
                aria-label="移除記憶的資料夾"
              >
                <X size={11} />
              </button>
            </span>
          )}
          {localSaveAvailable === false && fsPickerSupported && dirStatus === 'none' && (
            <button
              type="button"
              onClick={() => void handlePickSaveDir()}
              className="btn-ghost h-7 px-2 text-[11px]"
              title="選取本機資料夾（Chrome／Edge 支援），會讀回裡面的舊圖與提示詞歷史，之後每次生圖也自動存進該資料夾"
            >
              <FolderPlus size={12} /> 設定自動存檔資料夾
            </button>
          )}
        </h2>
        <div className="flex items-center gap-2">
          {results.length > 0 && <span className="text-[11px] text-slate-500">{results.length} 張</span>}
          {imageCount > 1 && (
            <button type="button" onClick={downloadAll} className="btn-ghost h-8" title="將已載入的圖片和參數打包成一個 zip">
              <PackageOpen size={13} /> 打包下載（{imageCount}）
            </button>
          )}
        </div>
      </div>
        <div className="space-y-3 px-4 pb-4" aria-live="polite">
          {!loading && !historyLoading && !error && !warning && naiQueue.jobs.length === 0 && results.length === 0 && (
            <div className="grid min-h-[320px] place-items-center rounded-xl border border-dashed border-fg/[0.08] text-center">
              <div className="space-y-2 px-6 text-slate-500">
                <ImageIcon size={28} className="mx-auto opacity-60" />
                <p className="text-xs">{engine === 'novelai' ? '填好 prompt 或從圖片拆解後按「生成」，結果會出現在這裡。' : '放入角色圖與姿勢，按「生成姿勢圖」後結果會出現在這裡。'}</p>
              </div>
            </div>
          )}
          {naiQueue.jobs.length > 0 && (
            <ul className="max-h-36 space-y-1.5 overflow-y-auto" aria-label="NovelAI 佇列">
              {naiQueue.jobs.map(job => (
                <li key={job.id} className="flex items-center gap-2 rounded-lg border border-fg/[0.06] bg-fg/[0.02] px-2.5 py-1.5 text-[11px]">
                  {job.status === 'running' ? <Loader2 size={13} className="shrink-0 animate-spin text-violet-300" />
                    : job.status === 'failed' ? <AlertCircle size={13} className="shrink-0 text-rose-400" />
                    : <span className="mx-[3.5px] h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />}
                  <span className={`shrink-0 ${job.status === 'failed' ? 'text-rose-300' : 'text-slate-300'}`}>
                    {{ running: '處理中', waiting: '排隊中', failed: '失敗' }[job.status]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-slate-400" title={job.label}>{job.label}</span>
                    {job.error && <span role="alert" className="block text-rose-200">{job.error}</span>}
                  </span>
                  {job.status === 'failed' && (
                    <button type="button" onClick={() => naiQueue.retry(job.id)} disabled={naiQueue.isFull}
                      className="inline-flex shrink-0 items-center gap-1 text-slate-300 underline hover:text-fg"><RefreshCw size={11} /> 重試</button>
                  )}
                  <button type="button" onClick={() => naiQueue.cancel(job.id)} className="icon-btn h-6 w-6 shrink-0 hover:text-rose-300"
                    aria-label={job.status === 'failed' ? '移除' : '取消'}
                    title={job.status === 'running' ? '取消（已送出的請求可能仍會扣 Anlas）' : job.status === 'failed' ? '移除' : '取消（尚未送出，不會扣 Anlas）'}>
                    <X size={12} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {(busy === 'generate' || busy === 'restyle') && (
            <div className="flex items-center gap-3">
              <div className="skeleton h-20 w-20 shrink-0" />
              <p role="status" className="text-xs text-slate-400">
                {busy === 'restyle' ? '正在對照角色圖校正畫風…' : '生成中，圖片模型通常需要 10–40 秒…'}
              </p>
            </div>
          )}
          {error && (
            <p role="alert" className="flex items-start gap-2 text-xs text-rose-200">
              <AlertCircle size={14} className="mt-0.5 shrink-0 text-rose-400" /> {error}
            </p>
          )}
          {warning && (
            <p className="flex items-start gap-2 whitespace-pre-line text-xs text-amber-200">
              <AlertCircle size={14} className="mt-0.5 shrink-0 text-amber-400" /> {warning}
            </p>
          )}
          <div className={showResultHistory ? 'grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_7rem] xl:grid-cols-[minmax(0,1fr)_9rem]' : undefined}>
          {active && (
            <div className="min-w-0 space-y-2">
              {active.fallbackFrom && (
                <p className="text-[11px] text-emerald-300">{active.fallbackFrom} 暫時繁忙，已改用 {active.usedModel}。</p>
              )}
              {active.notice && (
                <p role="alert" className="flex items-start gap-2 text-xs text-amber-200">
                  <AlertCircle size={14} className="mt-0.5 shrink-0 text-amber-400" /> {active.notice}
                </p>
              )}
              {active.image && (
                <figure className="space-y-2">
                  <div className={characterImage ? 'grid gap-2 sm:max-lg:grid-cols-[minmax(0,1fr)_96px]' : undefined}>
                    <button type="button" onClick={() => openViewer(active)} title="點擊放大檢視"
                      className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl">
                      <img src={active.image} alt="生成的姿勢圖"
                        onLoad={e => {
                          const { naturalWidth: width, naturalHeight: height } = e.currentTarget;
                          setImageSizes(prev => ({ ...prev, [active.id]: { width, height } }));
                        }}
                        className="max-h-[70vh] lg:max-h-[calc(100vh-16rem)] w-full rounded-xl bg-slate-950 object-contain" />
                      <span className="absolute right-2 top-2 flex items-center gap-1 rounded-lg bg-black/55 px-2 py-1 text-[11px] text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                        <Expand size={12} /> 放大
                      </span>
                    </button>
                    {characterImage && (
                      <div className="hidden w-24 sm:block">
                        <p className="mb-1 text-[10px] text-slate-500">對照：A 角色圖</p>
                        <img src={characterImage} alt="角色圖對照" className="w-full rounded-lg bg-slate-950 object-contain" />
                      </div>
                    )}
                  </div>
                  <figcaption className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>{active.kind === 'restyle' ? '風格校正 · ' : ''}{active.usedModel}</span>
                      {active.seed != null && <span>Seed {active.seed}</span>}
                      {active.saveStatus === 'saving' && (
                        <span className="text-slate-400">正在自動存檔…</span>
                      )}
                      {active.saveStatus === 'saved' && (
                        <span
                          className="inline-flex items-center gap-1 text-emerald-300"
                          title={active.savedFile ? `已存檔：${active.savedTarget ?? 'GenDownloads'}/${active.savedFile}` : `已自動存至 ${active.savedTarget ?? 'GenDownloads'}`}
                        >
                          <Check size={12} /> 已存至 {active.savedTarget ?? 'GenDownloads'}
                        </span>
                      )}
                      {active.saveStatus === 'failed' && (
                        <span className="inline-flex items-center gap-1.5 text-rose-300" title={active.saveError}>
                          <span>自動存檔失敗</span>
                          <button
                            type="button"
                            onClick={() => void autoSaveEntry(active, true)}
                            className="inline-flex items-center gap-0.5 underline hover:text-rose-200"
                          >
                            <RefreshCw size={11} /> 重試
                          </button>
                        </span>
                      )}
                    </span>
                    <span className="flex flex-wrap gap-1.5">
                      {(active.naiParams || active.hasNaiParams) && (
                        <>
                          <button type="button" onClick={() => handleRestore(false)} disabled={loading} className="btn-ghost h-8"
                            title="把這張的 prompt、負面、角色欄填回左邊，其他設定不變">
                            <Undo2 size={13} /> 回填提示詞
                          </button>
                          <button type="button" onClick={() => handleRestore(true)} disabled={loading} className="btn-ghost h-8"
                            title="連同模型、尺寸、步數、seed、參考圖等全部填回；seed 相同會畫出同一張，要變化請清空 seed">
                            <Undo2 size={13} /> 回填全部
                          </button>
                        </>
                      )}
                      {activeSize && (
                        <button type="button" onClick={handleUpscale} disabled={upscalePending || naiQueue.isFull || upscaleCost == null} className="btn-ghost h-8"
                          title={upscaleCost == null
                            ? `這張是 ${activeSize.width}×${activeSize.height}，超過 NovelAI Upscale 的輸入上限（1536×2048 的面積）`
                            : `NovelAI 官方 Upscale：${activeSize.width}×${activeSize.height} → ${activeSize.width * UPSCALE_FACTOR}×${activeSize.height * UPSCALE_FACTOR}，預估 ${upscaleCost} Anlas（Opus 也要扣）`}>
                          <ImageUpscale size={13} /> {upscalePending ? '放大排隊中…' : upscaleCost == null ? '尺寸太大，無法再放大' : `放大 ${UPSCALE_FACTOR}×（預估 ${upscaleCost} Anlas）`}
                        </button>
                      )}
                      {active.kind !== 'nai' && active.kind !== 'upscale' && (
                        <button type="button" onClick={handleRestyle} disabled={loading || !characterImage} className="btn-ghost h-8"
                          title="保留這張的姿勢與構圖，再對照角色圖重繪一次畫風（多算一張的費用）">
                          <Brush size={13} /> 風格校正
                        </button>
                      )}
                      <button type="button" onClick={() => download(active)} className="btn-ghost h-8">
                        <Download size={13} /> 下載
                      </button>
                    </span>
                  </figcaption>
                </figure>
              )}
              {active.text && <p className="whitespace-pre-wrap text-[11px] text-slate-400">{active.text}</p>}
            </div>
          )}
          {showResultHistory && (
            <aside aria-label="生圖縮圖" className="min-w-0 space-y-2 lg:sticky lg:top-2 lg:col-start-2 lg:row-start-1 lg:self-start">
              <p className="text-[11px] text-slate-500">生圖結果</p>
              {results.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto pb-1 lg:grid lg:max-h-[min(55vh,32rem)] lg:grid-cols-2 lg:overflow-x-hidden lg:overflow-y-auto lg:pr-1">
                {results.map(r => (
                  <button key={r.id} type="button" onClick={() => setActiveId(r.id)}
                    className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border lg:aspect-square lg:h-auto lg:w-full ${r.id === active?.id ? 'border-violet-400' : 'border-fg/[0.08] hover:border-fg/20'}`}
                    aria-pressed={r.id === active?.id}
                    aria-label={`檢視結果 ${new Date(r.id).toLocaleString('zh-TW')}`}>
                    {r.image
                      ? <img src={r.image} alt="" loading="lazy" className="h-full w-full object-cover" />
                      : <span className="grid h-full w-full place-items-center bg-amber-500/10 text-amber-300"><AlertCircle size={14} /></span>}
                    {r.kind === 'upscale' && <ImageUpscale size={10} className="absolute bottom-0.5 right-0.5 text-white drop-shadow" />}
                    {r.kind === 'restyle' && <Brush size={10} className="absolute bottom-0.5 right-0.5 text-white drop-shadow" />}
                  </button>
                ))}
              </div>
              )}
              {historyLoading && <p role="status" className="text-xs text-slate-400">正在載入生圖歷史…</p>}
              {historyError && <p role="alert" className="text-xs text-amber-300">無法載入{dirHandle ? `「${dirHandle.name}」` : ' GenDownloads '}的生圖歷史。</p>}
              {savedOffset !== null && !historyLoading && (
                <button type="button" className="btn-ghost h-8 lg:w-full" onClick={() => void loadHistoryPage(savedOffset)}>
                  {historyError ? '重試載入歷史' : '載入更多舊圖'}
                </button>
              )}
            </aside>
          )}
          </div>
        </div>
    </section>
    {viewerIndex >= 0 && (
      <ImageViewer
        images={viewable.map(r => r.image!)}
        index={viewerIndex}
        onIndexChange={i => { setViewerId(viewable[i].id); setActiveId(viewable[i].id); }}
        onClose={() => setViewerId(null)}
        onDownload={i => download(viewable[i])}
      />
    )}
    </div>
  );
}
