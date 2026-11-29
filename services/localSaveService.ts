export interface LocalSavePayload {
  baseName: string;
  imageDataUrl: string;
  infoText?: string;
}

export interface LocalSaveResult {
  status: 'saved' | 'unavailable' | 'failed';
  imageFile?: string;
  textFile?: string | null;
  targetName?: string;
  error?: string;
}

type PermissionState = 'granted' | 'denied' | 'prompt';

export interface DirectoryHandleWithPermission extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
}

interface WindowWithDirectoryPicker extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos' | FileSystemHandle;
  }) => Promise<DirectoryHandleWithPermission>;
  showOpenFilePicker?: (options?: {
    id?: string;
    multiple?: boolean;
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos' | FileSystemHandle;
  }) => Promise<FileSystemFileHandle[]>;
}

const IMAGE_DATA_URL_RE = /^data:(image\/(png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i;
const FS_DB_NAME = 'sd_prompt_gen_fs';
const FS_STORE_NAME = 'handles';
const FS_DIR_KEY = 'auto_save_dir';

const isJsonResponse = (res: Response): boolean =>
  (res.headers.get('content-type') ?? '').toLowerCase().includes('application/json');

const sanitizeBaseName = (raw: string): string => {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^[_-]+|[_-]+$/g, '').slice(0, 120);
  return cleaned || `image-${Date.now()}`;
};

/**
 * 偵測目前是否連在本機 Vite 伺服器（支援免授權自動存檔至 Downloads/）。
 * 在 GitHub Pages 等純靜態環境下會優雅降級並回傳 false。
 */
export async function checkLocalSaveAvailable(): Promise<boolean> {
  try {
    const res = await fetch(new URL('api/local-save/status', window.location.href), {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok || !isJsonResponse(res)) return false;
    const data = await res.json() as { ok?: boolean };
    return data?.ok === true;
  } catch {
    return false;
  }
}

/**
 * 將剛生成的圖片與參數文字透過本機 Vite middleware 直接寫入專案 Downloads/ 資料夾。
 */
export async function saveGeneratedResultToLocal(payload: LocalSavePayload): Promise<LocalSaveResult> {
  try {
    const res = await fetch(new URL('api/local-save', window.location.href), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    // 純靜態網站（例如 GitHub Pages）無此 API，會回 404/405 或非 JSON 內容
    if (res.status === 404 || res.status === 405 || !isJsonResponse(res)) {
      return { status: 'unavailable' };
    }

    const data = await res.json() as {
      ok?: boolean;
      imageFile?: string;
      textFile?: string | null;
      error?: string;
    };

    if (!res.ok || !data?.ok) {
      return { status: 'failed', error: data?.error || `HTTP ${res.status}` };
    }

    return {
      status: 'saved',
      imageFile: data.imageFile,
      textFile: data.textFile ?? null,
      targetName: 'Downloads',
    };
  } catch (err: unknown) {
    return {
      status: 'failed',
      error: err instanceof Error ? err.message : '無法連線至本機存檔服務',
    };
  }
}

/**
 * 透過本機 Vite 伺服器開啟專案 Downloads 資料夾（Windows 檔案總管／macOS Finder／Linux 檔案管理員）。
 */
export async function openLocalDownloadsFolder(): Promise<boolean> {
  try {
    const res = await fetch(new URL('api/local-save/open', window.location.href), {
      method: 'POST',
    });
    if (!res.ok || !isJsonResponse(res)) return false;
    const data = await res.json() as { ok?: boolean };
    return data?.ok === true;
  } catch {
    return false;
  }
}

/**
 * 線上版：透過瀏覽器原生系統視窗直接開啟到使用者已選定的本機資料夾（顯示內含圖片與 .txt）。
 */
export async function openDirectoryInSystemDialog(dir: DirectoryHandleWithPermission): Promise<void> {
  const win = window as WindowWithDirectoryPicker;
  try {
    if (typeof win.showOpenFilePicker === 'function') {
      await win.showOpenFilePicker({
        id: 'sd-prompt-gen-browse',
        multiple: true,
        startIn: dir,
      });
    } else if (typeof win.showDirectoryPicker === 'function') {
      await win.showDirectoryPicker({
        id: 'sd-prompt-gen-browse',
        mode: 'read',
        startIn: dir,
      });
    }
  } catch (err: unknown) {
    // 關閉／取消視窗屬於正常操作
    if (err instanceof DOMException && err.name === 'AbortError') return;
    throw err;
  }
}

// ==========================================
// 瀏覽器 File System Access API（供線上版 GitHub Pages 自動存進使用者選取的資料夾）
// ==========================================

export const isDirectoryPickerSupported = (): boolean =>
  typeof window !== 'undefined' && typeof (window as WindowWithDirectoryPicker).showDirectoryPicker === 'function';

const openHandleDb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(FS_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(FS_STORE_NAME)) {
        req.result.createObjectStore(FS_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

export async function loadRememberedDirectory(): Promise<DirectoryHandleWithPermission | null> {
  if (!isDirectoryPickerSupported() || typeof indexedDB === 'undefined') return null;
  try {
    const db = await openHandleDb();
    return await new Promise<DirectoryHandleWithPermission | null>((resolve, reject) => {
      const tx = db.transaction(FS_STORE_NAME, 'readonly');
      const req = tx.objectStore(FS_STORE_NAME).get(FS_DIR_KEY);
      req.onsuccess = () => resolve((req.result as DirectoryHandleWithPermission | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function rememberDirectory(handle: DirectoryHandleWithPermission | null): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FS_STORE_NAME, 'readwrite');
      const store = tx.objectStore(FS_STORE_NAME);
      if (handle) store.put(handle, FS_DIR_KEY);
      else store.delete(FS_DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* 無痕模式或瀏覽器停用 IndexedDB 時忽略持久化 */
  }
}

export async function queryDirectoryPermission(handle: DirectoryHandleWithPermission): Promise<PermissionState> {
  try {
    if (typeof handle.queryPermission === 'function') {
      return await handle.queryPermission({ mode: 'readwrite' });
    }
    return 'granted';
  } catch {
    return 'denied';
  }
}

export async function requestDirectoryPermission(handle: DirectoryHandleWithPermission): Promise<boolean> {
  try {
    if (typeof handle.requestPermission === 'function') {
      return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * 跳出系統資料夾選取視窗；使用者按取消時回傳 null。
 */
export async function pickAutoSaveDirectory(): Promise<DirectoryHandleWithPermission | null> {
  const picker = (window as WindowWithDirectoryPicker).showDirectoryPicker;
  if (typeof picker !== 'function') return null;
  try {
    const handle = await picker({
      id: 'sd-prompt-gen-downloads',
      mode: 'readwrite',
      startIn: 'downloads',
    });
    const granted = (await queryDirectoryPermission(handle)) === 'granted'
      || await requestDirectoryPermission(handle);
    if (!granted) return null;
    await rememberDirectory(handle);
    return handle;
  } catch (err: unknown) {
    // 使用者主動取消選取不算錯誤
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    throw err;
  }
}

const fileExistsInDir = async (dir: FileSystemDirectoryHandle, name: string): Promise<boolean> => {
  try {
    await dir.getFileHandle(name);
    return true;
  } catch {
    return false;
  }
};

const resolveUniqueDirBase = async (
  dir: FileSystemDirectoryHandle,
  base: string,
  ext: string,
  hasText: boolean,
): Promise<string> => {
  for (let i = 0; i < 1000; i++) {
    const candidate = i === 0 ? base : `${base}-${i}`;
    const imgExists = await fileExistsInDir(dir, `${candidate}.${ext}`);
    const txtExists = hasText && await fileExistsInDir(dir, `${candidate}.txt`);
    if (!imgExists && !txtExists) return candidate;
  }
  return `${base}-${Date.now()}`;
};

const writeBlobToDir = async (dir: FileSystemDirectoryHandle, fileName: string, blob: Blob): Promise<void> => {
  const fileHandle = await dir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  try {
    await writable.write(blob);
    await writable.close();
  } catch (err) {
    await writable.abort().catch(() => {});
    throw err;
  }
};

/**
 * 透過瀏覽器 File System Access API 將圖片與參數文字直接寫入使用者授權的資料夾。
 */
export async function saveGeneratedResultToDirectory(
  dir: DirectoryHandleWithPermission,
  payload: LocalSavePayload,
  allowPermissionPrompt = false,
): Promise<LocalSaveResult> {
  try {
    let perm = await queryDirectoryPermission(dir);
    if (perm !== 'granted' && allowPermissionPrompt) {
      perm = (await requestDirectoryPermission(dir)) ? 'granted' : 'denied';
    }
    if (perm !== 'granted') {
      return { status: 'failed', error: '尚未授權寫入資料夾，請點擊上方「恢復自動存檔」或重試' };
    }

    const match = payload.imageDataUrl.match(IMAGE_DATA_URL_RE);
    if (!match) return { status: 'failed', error: '不支援的圖片格式' };

    const mime = match[1].toLowerCase();
    const ext = match[2].toLowerCase() === 'jpeg' ? 'jpg' : match[2].toLowerCase();
    const bin = atob(match[3].replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (bytes.length === 0) return { status: 'failed', error: '圖片內容為空' };

    const infoText = (payload.infoText ?? '').trim();
    const safeBase = sanitizeBaseName(payload.baseName);
    const uniqueBase = await resolveUniqueDirBase(dir, safeBase, ext, infoText.length > 0);

    const imageFile = `${uniqueBase}.${ext}`;
    await writeBlobToDir(dir, imageFile, new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }));

    let textFile: string | null = null;
    if (infoText) {
      textFile = `${uniqueBase}.txt`;
      await writeBlobToDir(dir, textFile, new Blob([infoText], { type: 'text/plain;charset=utf-8' }));
    }

    return {
      status: 'saved',
      imageFile,
      textFile,
      targetName: dir.name,
    };
  } catch (err: unknown) {
    return {
      status: 'failed',
      error: err instanceof Error ? err.message : '寫入本機資料夾失敗',
    };
  }
}
