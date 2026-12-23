import { useEffect, useState } from 'react';
import type { TouchControlsMode } from '../storage/persistence';

export interface ViewportTouchInfo {
  isTouchDevice: boolean;
  showTouchControls: boolean;
  isCompactViewport: boolean;
  isPortrait: boolean;
  width: number;
  height: number;
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const hasMatch = typeof window.matchMedia === 'function';
  const coarse = hasMatch && window.matchMedia('(pointer: coarse)').matches;
  const noHover = hasMatch && window.matchMedia('(hover: none)').matches;
  // Touchscreen Windows laptops report maxTouchPoints > 0 with (pointer: fine); only treat primary-touch
  // or narrow touch tablets/phones (<1024px) as touch devices in 'auto' mode!
  if (coarse && noHover) return true;
  if (coarse && window.innerWidth < 1024) return true;
  return (navigator.maxTouchPoints ?? 0) > 0 && window.innerWidth < 1024 && noHover;
}

export function useTouchControls(mode: TouchControlsMode): ViewportTouchInfo {
  const [size, setSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
    isTouch: detectTouchDevice(),
  }));

  useEffect(() => {
    const update = () => {
      setSize({
        width: window.innerWidth,
        height: window.innerHeight,
        isTouch: detectTouchDevice(),
      });
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  const showTouchControls = mode === 'on' ? true : mode === 'off' ? false : size.isTouch;
  const isCompactViewport = size.height < 560 || size.width < 960;
  const isPortrait = size.height > size.width && size.width < 760;

  return {
    isTouchDevice: size.isTouch,
    showTouchControls,
    isCompactViewport,
    isPortrait,
    width: size.width,
    height: size.height,
  };
}
