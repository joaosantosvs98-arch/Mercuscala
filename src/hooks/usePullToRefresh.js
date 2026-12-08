import { useEffect, useRef, useState } from 'react';
export default function usePullToRefresh(onRefresh) {
  const [pulling, setPulling] = useState(false);
  const [progress, setProgress] = useState(0);
  const startY = useRef(null);
  const THRESHOLD = 70;
  useEffect(() => {
    const el = document.querySelector('#scroll-container') || document.documentElement;
    const onTouchStart = (e) => {
      if (window.scrollY === 0) startY.current = e.touches[0].clientY;
    };
    const onTouchMove = (e) => {
      if (startY.current === null) return;
      const dy = e.touches[0].clientY - startY.current;
      if (dy > 0 && window.scrollY === 0) {
        setProgress(Math.min(dy / THRESHOLD, 1));
        setPulling(dy >= THRESHOLD);
      }
    };
    const onTouchEnd = () => {
      if (pulling) onRefresh();
      setProgress(0);
      setPulling(false);
      startY.current = null;
    };
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd);
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [pulling, onRefresh]);
  return { pulling, progress };
}
