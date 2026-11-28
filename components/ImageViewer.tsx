import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ZoomIn, ZoomOut, Maximize2, ChevronLeft, ChevronRight, Download } from 'lucide-react';

interface ImageViewerProps {
  images: string[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  onDownload?: (index: number) => void;
}

const MIN_SCALE = 0.1;
const MAX_SCALE = 8;

/**
 * 全螢幕看圖：滾輪縮放（以游標為中心）、拖曳平移、雙擊在「符合視窗」與「原始大小」間切換，
 * 左右鍵切換圖片、Esc 關閉；手機可雙指縮放。
 */
const ImageViewer: React.FC<ImageViewerProps> = ({ images, index, onIndexChange, onClose, onDownload }) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [fitScale, setFitScale] = useState(1);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; scale: number } | null>(null);

  const src = images[index];

  // 依視窗大小算出「符合視窗」的比例
  const fit = useCallback(() => {
    const img = imgRef.current;
    const stage = stageRef.current;
    if (!img || !stage || !img.naturalWidth) return;
    const s = Math.min(stage.clientWidth / img.naturalWidth, stage.clientHeight / img.naturalHeight, 1);
    setFitScale(s);
    setScale(s);
    setOffset({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [fit]);

  // 用 ref 保存最新值，連續滾動時每一下都以前一次的結果為基準
  const view = useRef({ scale: 1, offset: { x: 0, y: 0 } });
  view.current = { scale, offset };

  // next 可傳數字，或傳「由目前比例算出新比例」的函式
  const zoomAt = useCallback((next: number | ((current: number) => number), cx = 0, cy = 0) => {
    const { scale: prev, offset: o } = view.current;
    const target = typeof next === 'function' ? next(prev) : next;
    const clamped = Math.min(MAX_SCALE, Math.max(MIN_SCALE, target));
    const ratio = clamped / prev;
    // 以 (cx, cy)（相對畫面中心）為基準縮放
    const nextOffset = { x: cx - (cx - o.x) * ratio, y: cy - (cy - o.y) * ratio };
    view.current = { scale: clamped, offset: nextOffset };
    setScale(clamped);
    setOffset(nextOffset);
  }, []);

  const toggleZoom = (cx = 0, cy = 0) => {
    if (Math.abs(scale - fitScale) < 0.01 && fitScale < 1) zoomAt(1, cx, cy);
    else fit();
  };

  // 鍵盤
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && index > 0) onIndexChange(index - 1);
      else if (e.key === 'ArrowRight' && index < images.length - 1) onIndexChange(index + 1);
      else if (e.key === '+' || e.key === '=') zoomAt(scale * 1.25);
      else if (e.key === '-') zoomAt(scale / 1.25);
      else if (e.key === '0') fit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, images.length, onClose, onIndexChange, scale, zoomAt, fit]);

  // 開啟時鎖住背景捲動
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  const relToCenter = (clientX: number, clientY: number) => {
    const r = stageRef.current!.getBoundingClientRect();
    return { x: clientX - r.left - r.width / 2, y: clientY - r.top - r.height / 2 };
  };

  const onWheel = (e: React.WheelEvent) => {
    const { x, y } = relToCenter(e.clientX, e.clientY);
    zoomAt(s => s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), x, y);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale };
      drag.current = null;
    } else {
      drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = relToCenter((a.x + b.x) / 2, (a.y + b.y) / 2);
      zoomAt(pinch.current.scale * (dist / pinch.current.dist), mid.x, mid.y);
    } else if (drag.current) {
      setOffset({ x: drag.current.ox + e.clientX - drag.current.x, y: drag.current.oy + e.clientY - drag.current.y });
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) drag.current = null;
  };

  const percent = Math.round(scale * 100);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex animate-fade-in flex-col bg-black/90" role="dialog" aria-modal="true" aria-label="檢視圖片">
      {/* 工具列 */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 text-white/80">
        <span className="text-xs tabular-nums">{images.length > 1 ? `${index + 1} / ${images.length}` : ''}</span>
        <div className="flex items-center gap-1">
          <button type="button" className="rounded-lg p-2 hover:bg-white/10" onClick={() => zoomAt(scale / 1.25)} aria-label="縮小" title="縮小（-）"><ZoomOut size={18} /></button>
          <button type="button" className="min-w-[3.5rem] rounded-lg px-2 py-1 text-xs tabular-nums hover:bg-white/10" onClick={() => toggleZoom()} title="符合視窗／原始大小（雙擊圖片也可以）">{percent}%</button>
          <button type="button" className="rounded-lg p-2 hover:bg-white/10" onClick={() => zoomAt(scale * 1.25)} aria-label="放大" title="放大（+）"><ZoomIn size={18} /></button>
          <button type="button" className="rounded-lg p-2 hover:bg-white/10" onClick={fit} aria-label="符合視窗" title="符合視窗（0）"><Maximize2 size={17} /></button>
          {onDownload && (
            <button type="button" className="rounded-lg p-2 hover:bg-white/10" onClick={() => onDownload(index)} aria-label="下載" title="下載"><Download size={17} /></button>
          )}
          <button type="button" className="ml-1 rounded-lg p-2 hover:bg-white/10" onClick={onClose} aria-label="關閉" title="關閉（Esc）"><X size={20} /></button>
        </div>
      </div>

      {/* 畫布 */}
      <div
        ref={stageRef}
        className="relative flex-1 touch-none select-none overflow-hidden"
        style={{ cursor: drag.current ? 'grabbing' : 'grab' }}
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={e => { const p = relToCenter(e.clientX, e.clientY); toggleZoom(p.x, p.y); }}
      >
        <img
          ref={imgRef}
          key={src}
          src={src}
          alt=""
          draggable={false}
          onLoad={fit}
          className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
          style={{ transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px) scale(${scale})`, transformOrigin: 'center' }}
        />

        {images.length > 1 && index > 0 && (
          <button type="button" onPointerDown={e => e.stopPropagation()} onClick={() => onIndexChange(index - 1)}
            className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white/80 hover:bg-black/70" aria-label="上一張">
            <ChevronLeft size={22} />
          </button>
        )}
        {images.length > 1 && index < images.length - 1 && (
          <button type="button" onPointerDown={e => e.stopPropagation()} onClick={() => onIndexChange(index + 1)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white/80 hover:bg-black/70" aria-label="下一張">
            <ChevronRight size={22} />
          </button>
        )}
      </div>

      <p className="py-1.5 text-center text-[11px] text-white/40">滾輪或雙指縮放 · 拖曳移動 · 雙擊切換原始大小 · ← → 換圖 · Esc 關閉</p>
    </div>,
    document.body,
  );
};

export default ImageViewer;
