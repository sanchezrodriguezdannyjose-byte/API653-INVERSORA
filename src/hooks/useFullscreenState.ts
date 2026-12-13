import { RefObject, useCallback, useEffect, useRef, useState } from 'react';

interface UseFullscreenStateOptions {
  /** Optional external enabled guard (e.g. parent modal open state). */
  enabled?: boolean;
}

// LIFO stack of active fullscreen exit callbacks so Escape always exits the topmost layer only.
const activeFullscreenStack: Array<() => void> = [];

export function useFullscreenState<T extends HTMLElement>(
  _targetRef: RefObject<T | null>,
  options?: UseFullscreenStateOptions
) {
  const [isFullscreen, setIsFullscreen] = useState(false);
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
  }, [removeFromStack]);

  exitCallbackRef.current = exitFullscreen;

  const enterFullscreen = useCallback(() => {
    setIsFullscreen(true);
    if (!activeFullscreenStack.includes(exitCallbackRef.current)) {
      activeFullscreenStack.push(exitCallbackRef.current);
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      exitFullscreen();
    } else {
      enterFullscreen();
    }
  }, [isFullscreen, enterFullscreen, exitFullscreen]);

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
