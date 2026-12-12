import { RefObject, useCallback, useEffect, useRef, useState } from 'react';

interface UseFullscreenStateOptions {
  /** Optional external enabled guard (e.g. parent modal open state). */
  enabled?: boolean;
}

// LIFO stack of active fullscreen exit callbacks so Escape always exits the topmost layer only.
const activeFullscreenStack: Array<() => void> = [];

export function useFullscreenState<T extends HTMLElement>(
  targetRef: RefObject<T | null>,
  options?: UseFullscreenStateOptions
) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const ownsNativeFullscreenRef = useRef(false);
  const exitCallbackRef = useRef<() => void>(() => {});

  const removeFromStack = useCallback(() => {
    const idx = activeFullscreenStack.lastIndexOf(exitCallbackRef.current);
    if (idx !== -1) {
      activeFullscreenStack.splice(idx, 1);
    }
  }, []);

  const exitFullscreen = useCallback(() => {
    setIsFullscreen(false);
    removeFromStack();
    if (
      ownsNativeFullscreenRef.current &&
      typeof document !== 'undefined' &&
      document.fullscreenElement === targetRef.current
    ) {
      ownsNativeFullscreenRef.current = false;
      void document.exitFullscreen?.().catch(() => {});
    } else {
      ownsNativeFullscreenRef.current = false;
    }
  }, [removeFromStack, targetRef]);

  exitCallbackRef.current = exitFullscreen;

  const enterFullscreen = useCallback(() => {
    setIsFullscreen(true);
    if (!activeFullscreenStack.includes(exitCallbackRef.current)) {
      activeFullscreenStack.push(exitCallbackRef.current);
    }
    const el = targetRef.current;
    if (
      el &&
      typeof document !== 'undefined' &&
      document.fullscreenEnabled &&
      !document.fullscreenElement &&
      typeof el.requestFullscreen === 'function'
    ) {
      el.requestFullscreen()
        .then(() => {
          ownsNativeFullscreenRef.current = true;
        })
        .catch(() => {
          ownsNativeFullscreenRef.current = false;
        });
    }
  }, [targetRef]);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      exitFullscreen();
    } else {
      enterFullscreen();
    }
  }, [isFullscreen, enterFullscreen, exitFullscreen]);

  // Sync if user exits native browser fullscreen (e.g. Esc or OS gesture)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFullscreenChange = () => {
      if (ownsNativeFullscreenRef.current && !document.fullscreenElement) {
        ownsNativeFullscreenRef.current = false;
        setIsFullscreen(false);
        removeFromStack();
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [removeFromStack]);

  // Capture-phase Escape handler: only the topmost fullscreen layer intercepts Escape
  useEffect(() => {
    if (!isFullscreen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const top = activeFullscreenStack[activeFullscreenStack.length - 1];
      if (top !== exitCallbackRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      exitFullscreen();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isFullscreen, exitFullscreen]);

  // Reset if parent explicitly disables or unmounts while active
  useEffect(() => {
    if (options?.enabled === false && isFullscreen) {
      exitFullscreen();
    }
  }, [options?.enabled, isFullscreen, exitFullscreen]);

  useEffect(() => {
    return () => {
      removeFromStack();
    };
  }, [removeFromStack]);

  return {
    isFullscreen,
    enterFullscreen,
    exitFullscreen,
    toggleFullscreen,
    setIsFullscreen,
  };
}
