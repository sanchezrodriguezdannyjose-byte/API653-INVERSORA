import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';

interface Point {
  x: number;
  y: number;
}

interface TouchInteractiveViewerProps {
  children: React.ReactNode;
  minScale?: number;
  maxScale?: number;
  hintText?: string;
  onPrev?: () => void;
  onNext?: () => void;
  prevLabel?: string;
  nextLabel?: string;
  counterLabel?: string;
  resetKey?: string | number;
  allowInteractiveChildren?: boolean;
}

function getDistance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function getMidpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function TouchInteractiveViewer({
  children,
  minScale = 1,
  maxScale = 4,
  hintText = 'Pellizca o toca dos veces para zoom · Arrastra para mover',
  onPrev,
  onNext,
  prevLabel = 'Anterior',
  nextLabel = 'Siguiente',
  counterLabel,
  resetKey,
  allowInteractiveChildren = false,
}: TouchInteractiveViewerProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef<Map<number, Point>>(new Map());
  const gestureRef = useRef<{
    startDist: number;
    startScale: number;
    startPanX: number;
    startPanY: number;
    startMid: Point;
    lastTapTime: number;
    lastTapPos: Point;
    moved: boolean;
    pointerDownPos: Point;
  }>({
    startDist: 0,
    startScale: 1,
    startPanX: 0,
    startPanY: 0,
    startMid: { x: 0, y: 0 },
    lastTapTime: 0,
    lastTapPos: { x: 0, y: 0 },
    moved: false,
    pointerDownPos: { x: 0, y: 0 },
  });

  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  const clampScale = useCallback(
    (next: number) => Math.min(maxScale, Math.max(minScale, next)),
    [maxScale, minScale]
  );

  const clampPan = useCallback((nextX: number, nextY: number, currentScale: number): Point => {
    if (currentScale <= 1.01) return { x: 0, y: 0 };
    const stage = stageRef.current;
    if (!stage) return { x: nextX, y: nextY };
    const maxX = ((stage.clientWidth || 600) * (currentScale - 1)) / 2 + 48;
    const maxY = ((stage.clientHeight || 400) * (currentScale - 1)) / 2 + 48;
    return {
      x: Math.min(maxX, Math.max(-maxX, nextX)),
      y: Math.min(maxY, Math.max(-maxY, nextY)),
    };
  }, []);

  const applyZoomAtPoint = useCallback(
    (targetScale: number, clientX: number, clientY: number) => {
      const stage = stageRef.current;
      const nextScale = clampScale(targetScale);
      setHasInteracted(true);
      if (!stage || nextScale <= 1.01) {
        setScale(1);
        setPan({ x: 0, y: 0 });
        return;
      }
      const rect = stage.getBoundingClientRect();
      const cx = clientX - (rect.left + rect.width / 2);
      const cy = clientY - (rect.top + rect.height / 2);

      setScale((prevScale) => {
        const factor = nextScale / prevScale;
        setPan((prevPan) => {
          const rawX = cx - (cx - prevPan.x) * factor;
          const rawY = cy - (cy - prevPan.y) * factor;
          return clampPan(rawX, rawY, nextScale);
        });
        return nextScale;
      });
    },
    [clampPan, clampScale]
  );

  const resetView = useCallback(() => {
    setScale(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const stepZoom = useCallback(
    (delta: number) => {
      setHasInteracted(true);
      setScale((prev) => {
        const next = clampScale(Math.round((prev + delta) * 100) / 100);
        setPan((p) => clampPan(p.x, p.y, next));
        return next;
      });
    },
    [clampPan, clampScale]
  );

  const setPresetZoom = useCallback(
    (preset: number) => {
      setHasInteracted(true);
      const next = clampScale(preset);
      setScale(next);
      setPan((p) => clampPan(p.x, p.y, next));
    },
    [clampPan, clampScale]
  );

  useEffect(() => {
    resetView();
  }, [resetKey, resetView]);

  // Native non-passive wheel listener for smooth desktop/trackpad zoom without scrolling page
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const zoomStep = e.deltaY < 0 ? 0.22 : -0.22;
      const next = clampScale(scale + zoomStep);
      applyZoomAtPoint(next, e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [applyZoomAtPoint, clampScale, scale]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Allow tapping clickable SVG zones when scale === 1 and not dragging
    const target = e.target as HTMLElement | SVGElement | null;
    if (allowInteractiveChildren && target && target.closest('button')) return;

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = Array.from<Point>(pointersRef.current.values());
    if (!allowInteractiveChildren || pts.length >= 2 || scale > 1.01) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if capture unsupported
      }
    }
    if (pts.length === 1) {
      gestureRef.current.startPanX = pan.x;
      gestureRef.current.startPanY = pan.y;
      gestureRef.current.startScale = scale;
      gestureRef.current.startMid = pts[0];
      gestureRef.current.pointerDownPos = pts[0];
      gestureRef.current.moved = false;
      setIsDragging(scale > 1.01);
    } else if (pts.length === 2) {
      gestureRef.current.startDist = Math.max(10, getDistance(pts[0], pts[1]));
      gestureRef.current.startScale = scale;
      gestureRef.current.startPanX = pan.x;
      gestureRef.current.startPanY = pan.y;
      gestureRef.current.startMid = getMidpoint(pts[0], pts[1]);
      gestureRef.current.moved = true;
      setIsDragging(true);
      setHasInteracted(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = Array.from<Point>(pointersRef.current.values());
    const stage = stageRef.current;

    if (pts.length === 1) {
      const p = pts[0];
      const dx = p.x - gestureRef.current.startMid.x;
      const dy = p.y - gestureRef.current.startMid.y;
      if (Math.hypot(p.x - gestureRef.current.pointerDownPos.x, p.y - gestureRef.current.pointerDownPos.y) > 8) {
        gestureRef.current.moved = true;
      }
      if (scale > 1.01) {
        setHasInteracted(true);
        setPan(clampPan(gestureRef.current.startPanX + dx, gestureRef.current.startPanY + dy, scale));
      }
    } else if (pts.length === 2 && stage) {
      const dist = Math.max(10, getDistance(pts[0], pts[1]));
      const mid = getMidpoint(pts[0], pts[1]);
      const ratio = dist / Math.max(10, gestureRef.current.startDist);
      const nextScale = clampScale(gestureRef.current.startScale * ratio);

      const rect = stage.getBoundingClientRect();
      const startCx = gestureRef.current.startMid.x - (rect.left + rect.width / 2);
      const startCy = gestureRef.current.startMid.y - (rect.top + rect.height / 2);
      const curCx = mid.x - (rect.left + rect.width / 2);
      const curCy = mid.y - (rect.top + rect.height / 2);
      const factor = nextScale / gestureRef.current.startScale;

      const rawX = curCx - (startCx - gestureRef.current.startPanX) * factor;
      const rawY = curCy - (startCy - gestureRef.current.startPanY) * factor;

      setScale(nextScale);
      setPan(clampPan(rawX, rawY, nextScale));
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const hadSinglePointer = pointersRef.current.size === 1;
    const wasTap = hadSinglePointer && !gestureRef.current.moved;
    pointersRef.current.delete(e.pointerId);

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (wasTap && e.type === 'pointerup') {
      const now = Date.now();
      const dt = now - gestureRef.current.lastTapTime;
      const dist = Math.hypot(
        e.clientX - gestureRef.current.lastTapPos.x,
        e.clientY - gestureRef.current.lastTapPos.y
      );
      if (dt < 300 && dist < 32) {
        // Double-tap toggles zoom
        gestureRef.current.lastTapTime = 0;
        if (scale > 1.2) {
          resetView();
        } else {
          applyZoomAtPoint(2.2, e.clientX, e.clientY);
        }
      } else {
        gestureRef.current.lastTapTime = now;
        gestureRef.current.lastTapPos = { x: e.clientX, y: e.clientY };
      }
    }

    // Handle quick horizontal swipe to switch diagrams when at 1x fit
    if (
      hadSinglePointer &&
      scale <= 1.02 &&
      e.type === 'pointerup' &&
      (onPrev || onNext)
    ) {
      const swipeDx = e.clientX - gestureRef.current.pointerDownPos.x;
      const swipeDy = Math.abs(e.clientY - gestureRef.current.pointerDownPos.y);
      if (Math.abs(swipeDx) > 70 && swipeDy < 60) {
        if (swipeDx < 0 && onNext) onNext();
        if (swipeDx > 0 && onPrev) onPrev();
      }
    }

    const remaining = Array.from<Point>(pointersRef.current.values());
    if (remaining.length === 1) {
      gestureRef.current.startMid = remaining[0];
      gestureRef.current.startPanX = pan.x;
      gestureRef.current.startPanY = pan.y;
      gestureRef.current.startScale = scale;
    } else if (remaining.length === 0) {
      setIsDragging(false);
    }
  };

  const zoomPercent = Math.round(scale * 100);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Gesture Stage */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        style={{ touchAction: 'none' }}
        className={`relative flex min-h-0 flex-1 select-none items-center justify-center overflow-hidden bg-slate-50/40 p-2 sm:p-4 ${
          scale > 1.01 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
        }`}
      >
        <div
          ref={contentRef}
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`,
            transformOrigin: 'center center',
            transition: isDragging ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
            willChange: 'transform',
          }}
          className="flex h-full w-full items-center justify-center"
        >
          {children}
        </div>

        {/* Subtle gesture hint that fades after first interaction */}
        {!hasInteracted && (
          <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 whitespace-nowrap rounded-full border border-slate-200/90 bg-white/95 px-3 py-1 text-[11px] font-medium text-slate-600 shadow-xs backdrop-blur-xs">
            {hintText}
          </div>
        )}
      </div>

      {/* Ergonomic Touch Control Dock (>=44px targets) */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-2.5 py-2 sm:px-4">
        <div className="flex items-center gap-1.5">
          {onPrev && (
            <button
              type="button"
              onClick={onPrev}
              aria-label={prevLabel}
              className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 active:scale-[0.98] hover:bg-slate-100"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">{prevLabel}</span>
            </button>
          )}
          {counterLabel && (
            <span className="px-1 font-mono text-xs font-semibold tabular-nums text-slate-600">
              {counterLabel}
            </span>
          )}
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              aria-label={nextLabel}
              className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 active:scale-[0.98] hover:bg-slate-100"
            >
              <span className="hidden sm:inline">{nextLabel}</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-1 items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => stepZoom(-0.35)}
            disabled={scale <= minScale + 0.01}
            aria-label="Alejar"
            className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-800 active:scale-[0.98] hover:bg-slate-100 disabled:opacity-35"
          >
            <ZoomOut className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={resetView}
            className="inline-flex min-h-[42px] min-w-[66px] items-center justify-center rounded-lg border border-slate-300 bg-slate-900 px-2.5 font-mono text-xs font-bold tabular-nums text-white active:scale-[0.98] hover:bg-slate-800"
          >
            {zoomPercent <= 102 ? 'Ajustar' : `${zoomPercent}%`}
          </button>

          <button
            type="button"
            onClick={() => stepZoom(0.35)}
            disabled={scale >= maxScale - 0.01}
            aria-label="Acercar"
            className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-800 active:scale-[0.98] hover:bg-slate-100 disabled:opacity-35"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          <div className="hidden items-center gap-1 sm:flex">
            {[1.5, 2, 3].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setPresetZoom(preset)}
                className={`min-h-[42px] rounded-lg border px-2.5 font-mono text-xs font-semibold tabular-nums transition-colors ${
                  Math.abs(scale - preset) < 0.12
                    ? 'border-sky-700 bg-sky-700 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {preset}×
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={resetView}
            disabled={scale <= 1.01 && pan.x === 0 && pan.y === 0}
            aria-label="Restablecer vista"
            className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 active:scale-[0.98] hover:bg-slate-100 disabled:opacity-35"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
