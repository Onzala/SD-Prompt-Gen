export interface LocalSavePayload {
  baseName: string;
  imageDataUrl: string;
  infoText?: string;
}

export interface LocalSaveResult {
  status: 'saved' | 'unavailable' | 'failed';
  imageFile?: string;
  textFile?: string | null;
  error?: string;
}

const isJsonResponse = (res: Response): boolean =>
  (res.headers.get('content-type') ?? '').toLowerCase().includes('application/json');

/**
 * 偵測目前是否連在本機 Vite 伺服器（支援自動存檔至 Downloads/）。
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
    };
  } catch (err: unknown) {
    return {
      status: 'failed',
      error: err instanceof Error ? err.message : '無法連線至本機存檔服務',
    };
  }
}
