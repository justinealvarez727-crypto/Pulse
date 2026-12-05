import { useEffect, useState } from 'react';
import { Sheet, IconBtn, cx } from '@/components/ui';
import { useGallery } from '@/store/gallery';
import { shortDate } from '@/lib/date';
import type { OP } from '@/components/Overlays';

/** Full-screen progress-photo viewer: previous/next (buttons, arrow keys or swipe), tap the photo to zoom, delete. */
export function PhotoView({ p, close }: OP) {
  const { photos, remove } = useGallery();
  const [i, setI] = useState(Math.max(0, photos.findIndex((x) => x.id === p.id))); const [zoom, setZoom] = useState(false); const [ask, setAsk] = useState(false);
  const ph = photos[i];
  const go = (d: number) => { setI((v) => Math.min(photos.length - 1, Math.max(0, v + d))); setZoom(false); setAsk(false); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); });
  useEffect(() => { if (!photos.length) close(); }, [photos.length, close]);
  if (!ph) return null;
  let x0 = 0;
  return (
    <Sheet variant="full" dark onClose={close} caption={`Photo ${i + 1} of ${photos.length}`} title={shortDate(ph.date)}
      footer={ask ? <div className="flex gap-2 pb-1"><button className="min-h-[48px] flex-1 rounded-full border border-white/20 font-semibold" onClick={() => setAsk(false)}>Keep it</button><button className="min-h-[48px] flex-1 rounded-full bg-red-500 font-semibold text-night" onClick={() => { remove(ph.id); setI((v) => Math.max(0, v - 1)); setAsk(false); }}>Delete photo</button></div>
        : <div className="flex items-center justify-between gap-2 pb-1"><IconBtn n="left" label="Previous photo" onClick={() => go(-1)} className={cx(i === 0 && 'opacity-30')} /><button className="min-h-[44px] rounded-full px-4 text-sm font-semibold text-red-300" onClick={() => setAsk(true)}>Delete</button><IconBtn n="right" label="Next photo" onClick={() => go(1)} className={cx(i === photos.length - 1 && 'opacity-30')} /></div>}>
      <div className={cx('flex min-h-[60vh] items-center justify-center', zoom ? 'overflow-auto' : 'overflow-hidden')} onTouchStart={(e) => { x0 = e.touches[0].clientX; }} onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - x0; if (!zoom && Math.abs(dx) > 60) go(dx < 0 ? 1 : -1); }}>
        <button onClick={() => setZoom(!zoom)} aria-label={zoom ? 'Zoom out' : 'Zoom in'} className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-400">
          <img src={ph.src} alt={`Progress photo ${shortDate(ph.date)}, full size`} className={cx('rounded-3xl object-contain', zoom ? 'max-w-none' : 'max-h-[68vh] max-w-full')} style={zoom ? { width: '180%' } : undefined} />
        </button>
      </div>
    </Sheet>
  );
}
