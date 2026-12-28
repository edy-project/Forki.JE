import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  Maximize2,
  Move,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  computeContainZoom,
  computeInteractiveCropGeometry,
  exportCroppedPhotoDataUrl,
  FORKI_CROP_BG_OPTIONS,
  FORKI_CROP_MAX_ZOOM,
  FORKI_CROP_MIN_ZOOM,
  FORKI_PHOTO_ASPECT,
  FORKI_PHOTO_FOCUS_Y,
  getDefaultInteractiveCropState,
  type InteractiveCropState,
  type QuarterTurn,
} from '../lib/imageCompress';

interface ForkiPhotoCropModalProps {
  sourceDataUrl: string;
  title?: string;
  maxChars: number;
  targetWidth?: number;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void;
}

const FRAME_WIDTH = 264;
const FRAME_HEIGHT = Math.round(FRAME_WIDTH / FORKI_PHOTO_ASPECT); // 330px (exact 4:5)

function clampZoom(value: number): number {
  return Math.max(FORKI_CROP_MIN_ZOOM, Math.min(FORKI_CROP_MAX_ZOOM, Number(value.toFixed(2))));
}

export const ForkiPhotoCropModal: React.FC<ForkiPhotoCropModalProps> = ({
  sourceDataUrl,
  title = 'Atur Posisi & Ukuran Foto Kartu',
  maxChars,
  targetWidth = 520,
  onCancel,
  onConfirm,
}) => {
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [state, setState] = useState<InteractiveCropState>(() => ({
    ...getDefaultInteractiveCropState(FORKI_PHOTO_FOCUS_Y),
    backgroundColor: '#FFFFFF',
  }));
  const [zoomInput, setZoomInput] = useState('100');
  const [saving, setSaving] = useState(false);

  const frameRef = useRef<HTMLDivElement | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);
  const resizeRef = useRef<{
    pointerId: number;
    centerX: number;
    centerY: number;
    startDist: number;
    startZoom: number;
  } | null>(null);

  useEffect(() => {
    setLoadError(null);
    setNaturalSize(null);
    setState({
      ...getDefaultInteractiveCropState(FORKI_PHOTO_FOCUS_Y),
      backgroundColor: '#FFFFFF',
    });
    const img = new Image();
    img.onload = () => setNaturalSize({ w: img.width, h: img.height });
    img.onerror = () => setLoadError('Foto gagal dimuat untuk diatur.');
    img.src = sourceDataUrl;
  }, [sourceDataUrl]);

  useEffect(() => {
    setZoomInput(String(Math.round(state.zoom * 100)));
  }, [state.zoom]);

  const geom = useMemo(() => {
    if (!naturalSize) return null;
    return computeInteractiveCropGeometry(
      naturalSize.w,
      naturalSize.h,
      FRAME_WIDTH,
      FRAME_HEIGHT,
      state
    );
  }, [naturalSize, state]);

  const hasVisibleGap = Boolean(
    geom && (geom.drawW < FRAME_WIDTH - 0.5 || geom.drawH < FRAME_HEIGHT - 0.5)
  );

  const updateZoom = (nextZoom: number) => {
    setState((prev) => ({
      ...prev,
      zoom: clampZoom(nextZoom),
    }));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!geom) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = { startDist: Math.max(10, dist), startZoom: state.zoom };
      dragRef.current = null;
      return;
    }

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffsetX: geom.clampedOffsetX,
      startOffsetY: geom.clampedOffsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      updateZoom(pinchRef.current.startZoom * (dist / pinchRef.current.startDist));
      return;
    }

    if (!dragRef.current || dragRef.current.pointerId !== e.pointerId || !geom) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const nextOffsetX =
      geom.maxShiftX > 0 ? dragRef.current.startOffsetX + dx / geom.maxShiftX : 0;
    const nextOffsetY =
      geom.maxShiftY > 0 ? dragRef.current.startOffsetY + dy / geom.maxShiftY : 0;

    setState((prev) => ({
      ...prev,
      offsetX: Math.max(-1, Math.min(1, nextOffsetX)),
      offsetY: Math.max(-1, Math.min(1, nextOffsetY)),
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      dragRef.current = null;
    }
  };

  const handleCornerResizeDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!geom || !frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2 + geom.shiftX;
    const centerY = rect.top + rect.height / 2 + geom.shiftY;
    const startDist = Math.max(12, Math.hypot(e.clientX - centerX, e.clientY - centerY));
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeRef.current = {
      pointerId: e.pointerId,
      centerX,
      centerY,
      startDist,
      startZoom: state.zoom,
    };
  };

  const handleCornerResizeMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const r = resizeRef.current;
    if (!r || r.pointerId !== e.pointerId) return;
    const dist = Math.hypot(e.clientX - r.centerX, e.clientY - r.centerY);
    updateZoom(r.startZoom * (dist / r.startDist));
  };

  const handleCornerResizeUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (resizeRef.current && resizeRef.current.pointerId === e.pointerId) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      resizeRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.07 : 0.93;
    updateZoom(state.zoom * factor);
  };

  const handleRotate = () => {
    setState((prev) => {
      const nextRot = ((prev.rotation + 90) % 360) as QuarterTurn;
      return {
        ...prev,
        rotation: nextRot,
        offsetX: 0,
        offsetY: getDefaultInteractiveCropState(FORKI_PHOTO_FOCUS_Y).offsetY,
      };
    });
  };

  const handleFitAll = () => {
    if (!naturalSize) return;
    const containZoom = computeContainZoom(
      naturalSize.w,
      naturalSize.h,
      FRAME_WIDTH,
      FRAME_HEIGHT,
      state.rotation
    );
    setState((prev) => ({
      ...prev,
      zoom: Number(containZoom.toFixed(2)),
      offsetX: 0,
      offsetY: 0,
    }));
  };

  const handleAutoReset = () => {
    setState((prev) => ({
      ...getDefaultInteractiveCropState(FORKI_PHOTO_FOCUS_Y),
      backgroundColor: prev.backgroundColor || '#FFFFFF',
    }));
  };

  const commitZoomInput = () => {
    const parsed = Number.parseFloat(zoomInput);
    if (Number.isFinite(parsed)) {
      updateZoom(parsed / 100);
    } else {
      setZoomInput(String(Math.round(state.zoom * 100)));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setLoadError(null);
    try {
      const cropped = await exportCroppedPhotoDataUrl(sourceDataUrl, state, {
        targetAspect: FORKI_PHOTO_ASPECT,
        targetWidth,
        maxChars,
      });
      onConfirm(cropped);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal menyimpan potongan foto.');
    } finally {
      setSaving(false);
    }
  };

  const bgColor = state.backgroundColor || '#FFFFFF';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-[2px]"
    >
      <div className="max-h-[94vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#7D0606]" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">{title}</h3>
              <p className="text-[11px] text-slate-500">
                Perbesar, perkecil bebas (25%–500%), geser, atau putar agar pas di kartu (4:5).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup pengaturan foto"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Exact 4:5 card photo viewport */}
        <div className="mt-4 flex flex-col items-center gap-2.5">
          <div className="rounded-[28px] bg-[#7E0100] p-[9px] shadow-md select-none">
            <div
              ref={frameRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
              className="relative overflow-hidden rounded-[20px] cursor-grab active:cursor-grabbing touch-none"
              style={{ width: FRAME_WIDTH, height: FRAME_HEIGHT, backgroundColor: bgColor }}
            >
              {naturalSize && geom ? (
                <>
                  <img
                    src={sourceDataUrl}
                    alt="Pratinjau potongan foto kartu"
                    draggable={false}
                    style={{
                      position: 'absolute',
                      left: '50%',
                      top: '50%',
                      width: `${naturalSize.w * geom.scale}px`,
                      height: `${naturalSize.h * geom.scale}px`,
                      maxWidth: 'none',
                      maxHeight: 'none',
                      transform: `translate(-50%, -50%) translate(${geom.shiftX}px, ${geom.shiftY}px) rotate(${state.rotation}deg)`,
                      transformOrigin: 'center center',
                      userSelect: 'none',
                      pointerEvents: 'none',
                    }}
                  />

                  {/* Visible dashed bounds & draggable corner resize handles when shrunk inside frame */}
                  {hasVisibleGap && (
                    <div
                      className="pointer-events-none absolute border border-dashed border-sky-500/90"
                      style={{
                        left: '50%',
                        top: '50%',
                        width: `${geom.drawW}px`,
                        height: `${geom.drawH}px`,
                        transform: `translate(-50%, -50%) translate(${geom.shiftX}px, ${geom.shiftY}px)`,
                      }}
                    >
                      {[
                        { pos: '-top-2 -left-2 cursor-nwse-resize', label: 'Tarik sudut kiri atas' },
                        { pos: '-top-2 -right-2 cursor-nesw-resize', label: 'Tarik sudut kanan atas' },
                        { pos: '-bottom-2 -left-2 cursor-nesw-resize', label: 'Tarik sudut kiri bawah' },
                        { pos: '-bottom-2 -right-2 cursor-nwse-resize', label: 'Tarik sudut kanan bawah' },
                      ].map((corner) => (
                        <button
                          key={corner.pos}
                          type="button"
                          aria-label={corner.label}
                          onPointerDown={handleCornerResizeDown}
                          onPointerMove={handleCornerResizeMove}
                          onPointerUp={handleCornerResizeUp}
                          onPointerCancel={handleCornerResizeUp}
                          className={`pointer-events-auto absolute h-4 w-4 rounded-full border-2 border-white bg-[#1E3A5F] shadow-sm touch-none ${corner.pos}`}
                        />
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex h-full w-full items-center justify-center text-slate-400">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>
              )}

              {/* Subtle rule-of-thirds & face guide overlay */}
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute left-1/3 top-0 bottom-0 border-l border-white/25" />
                <div className="absolute left-2/3 top-0 bottom-0 border-l border-white/25" />
                <div className="absolute top-1/3 left-0 right-0 border-t border-white/25" />
                <div className="absolute top-2/3 left-0 right-0 border-t border-white/25" />
                <div
                  className="absolute left-1/2 top-[13%] h-[46%] w-[52%] -translate-x-1/2 rounded-full border border-dashed border-white/60"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>

          <p className="inline-flex items-center gap-1.5 text-center text-[11px] font-medium text-slate-500">
            <Move className="h-3.5 w-3.5 shrink-0 text-[#1E3A5F]" aria-hidden="true" />
            Seret untuk geser, scroll / cubit 2 jari untuk zoom, atau tarik titik sudut saat diperkecil
          </p>
        </div>

        {/* Free Zoom, Rotation, Fit & Background controls */}
        <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="forki-photo-zoom" className="text-xs font-semibold text-slate-700">
              Ukuran / Zoom Foto
            </label>
            <div className="inline-flex items-center gap-1">
              <input
                type="number"
                aria-label="Persentase ukuran foto"
                min={Math.round(FORKI_CROP_MIN_ZOOM * 100)}
                max={Math.round(FORKI_CROP_MAX_ZOOM * 100)}
                step={5}
                value={zoomInput}
                onChange={(e) => setZoomInput(e.target.value)}
                onBlur={commitZoomInput}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitZoomInput();
                  }
                }}
                className="h-7 w-16 rounded-md border border-slate-300 bg-white px-2 text-right font-mono text-xs font-bold text-[#1E3A5F] tabular-nums focus:border-[#7D0606] focus:outline-none"
              />
              <span className="font-mono text-xs font-bold text-slate-500">%</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => updateZoom(state.zoom - 0.1)}
              aria-label="Perkecil foto"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <input
              id="forki-photo-zoom"
              type="range"
              min={FORKI_CROP_MIN_ZOOM}
              max={FORKI_CROP_MAX_ZOOM}
              step={0.01}
              value={state.zoom}
              onChange={(e) => updateZoom(Number.parseFloat(e.target.value) || 1)}
              className="h-2 flex-1 cursor-pointer accent-[#7D0606]"
            />
            <button
              type="button"
              onClick={() => updateZoom(state.zoom + 0.1)}
              aria-label="Perbesar foto"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleFitAll}
              disabled={!naturalSize}
              className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <Maximize2 className="h-3.5 w-3.5 text-[#1E3A5F]" aria-hidden="true" />
              Muat Utuh
            </button>
            <button
              type="button"
              onClick={handleAutoReset}
              className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              Pas Penuh
            </button>
            <button
              type="button"
              onClick={handleRotate}
              className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCw className="h-3.5 w-3.5 text-[#1E3A5F]" aria-hidden="true" />
              Putar {state.rotation}°
            </button>
          </div>

          {/* Background fill color shown if photo is shrunk inside the frame */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5">
            <span className="text-[11px] font-semibold text-slate-600">
              Latar bingkai (saat diperkecil)
            </span>
            <div className="flex items-center gap-1.5">
              {FORKI_CROP_BG_OPTIONS.map((opt) => {
                const active = bgColor.toUpperCase() === opt.hex.toUpperCase();
                return (
                  <button
                    key={opt.hex}
                    type="button"
                    onClick={() => setState((prev) => ({ ...prev, backgroundColor: opt.hex }))}
                    title={opt.label}
                    aria-label={`Warna latar ${opt.label}`}
                    aria-pressed={active}
                    className={`inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[10px] font-semibold transition ${
                      active
                        ? 'border-[#7D0606] bg-white text-slate-900 ring-1 ring-[#7D0606]'
                        : 'border-slate-300 bg-white/80 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-slate-300"
                      style={{ backgroundColor: opt.hex }}
                      aria-hidden="true"
                    />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {loadError && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {loadError}
          </p>
        )}

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || !naturalSize}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#7D0606] px-4 text-xs font-semibold text-white hover:bg-[#5C0404] disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Simpan &amp; Pasang Foto
          </button>
        </div>
      </div>
    </div>
  );
};
