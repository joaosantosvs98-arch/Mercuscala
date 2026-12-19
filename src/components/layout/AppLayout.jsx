import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { EscalaProvider, useEscala } from '@/lib/EscalaContext';
import TopBar from './TopBar';
import BottomNav from './BottomNav';
import { useRef, useEffect, useState } from 'react';

function AppLayoutInner() {
  const location = useLocation();
  const { carregar } = useEscala();
  const mainRef = useRef(null);
  const scrollMap = useRef({});
  const prevPath = useRef(location.pathname);

  // Pull-to-refresh
  const [pullProgress, setPullProgress] = useState(0);
  const [pulling, setPulling] = useState(false);
  const pullingRef = useRef(false);
  const ptStartY = useRef(null);
  const THRESHOLD = 70;

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const onTouchStart = (e) => {
      if (el.scrollTop === 0) ptStartY.current = e.touches[0].clientY;
    };
    const onTouchMove = (e) => {
      if (ptStartY.current === null) return;
      const dy = e.touches[0].clientY - ptStartY.current;
      if (dy > 0 && el.scrollTop === 0) {
        setPullProgress(Math.min(dy / THRESHOLD, 1));
        pullingRef.current = dy >= THRESHOLD;
        setPulling(dy >= THRESHOLD);
      }
    };
    const onTouchEnd = () => {
      if (pullingRef.current) carregar();
      setPullProgress(0);
      setPulling(false);
      pullingRef.current = false;
      ptStartY.current = null;
    };
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd);
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
    };
  }, [carregar]);

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    scrollMap.current[prevPath.current] = el.scrollTop;
    el.scrollTop = scrollMap.current[location.pathname] || 0;
    prevPath.current = location.pathname;
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopBar />
      {pullProgress > 0 && (
        <div className="flex justify-center items-center overflow-hidden transition-all" style={{ height: `${pullProgress * 40}px` }}>
          <div
            className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent"
            style={{ animation: pulling ? 'spin 0.6s linear infinite' : 'none', opacity: pullProgress }}
          />
        </div>
      )}
      <main
        ref={mainRef}
        className="flex-1 overflow-y-auto relative"
        style={{ paddingBottom: 'calc(92px + env(safe-area-inset-bottom))' }}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -40, opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeInOut' }}
          >
            <div className="max-w-3xl mx-auto px-4 py-5">
              <Outlet />
            </div>
          </motion.div>
        </AnimatePresence>
      </main>
      <BottomNav />
    </div>
  );
}

export default function AppLayout() {
  return (
    <EscalaProvider>
      <AppLayoutInner />
    </EscalaProvider>
  );
}