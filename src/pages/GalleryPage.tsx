import { Suspense, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Expand, Film } from 'lucide-react';
import { useSiteContent } from '../context/SiteContentContext';
import { trackMonitoringEvent } from '../services/monitoringService';
import type { GalleryCategory } from '../types/hotel';
import { PageHeader } from '../components/ui/PageHeader';
import { HotelImage } from '../components/ui/HotelImage';
import { TiltCard } from '../components/interactions/TiltCard';
import { lazyWithRetry } from '../utils/lazyWithRetry';

const GalleryLightbox = lazyWithRetry(() =>
  import('../components/gallery/GalleryLightbox').then((m) => ({
    default: m.GalleryLightbox,
  }))
);

const CATEGORIES: GalleryCategory[] = [
  'All',
  'Exterior',
  'Guest Room',
  'Platinum Cafe',
  'Hills Bar & Lounge',
  'Banquet',
  'Property Facilities',
];

export default function GalleryPage() {
  const { galleryItems, pageCopy, routeSeo } = useSiteContent();
  const [selectedCategory, setSelectedCategory] = useState<GalleryCategory>('All');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const visibleItems = useMemo(() => {
    if (selectedCategory === 'All') return galleryItems;
    return galleryItems.filter((item) => item.category === selectedCategory);
  }, [galleryItems, selectedCategory]);

  return (
    <>
      <PageHeader
        kicker={pageCopy.gallery.headerKicker}
        title={pageCopy.gallery.headerTitle}
        description={pageCopy.gallery.headerDescription}
        breadcrumbs={routeSeo['/gallery']?.breadcrumbs || [{ name: 'Home', path: '/' }, { name: 'Photo Gallery', path: '/gallery' }]}
      />

      <section className="sri-section-compact bg-[#FCFAF6]">
        <div className="sri-container">
          {/* Interactive Category Filter Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 sm:pb-8 border-b border-[#202D29]/12 mb-8 sm:mb-10">
            <div
              role="tablist"
              aria-label="Filter gallery by category"
              className="flex flex-wrap items-center gap-1.5 sm:gap-2"
            >
              {CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                const count =
                  category === 'All'
                    ? galleryItems.length
                    : galleryItems.filter((i) => i.category === category).length;

                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSelectedCategory(category);
                      setLightboxIndex(null);
                    }}
                    className={`relative min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-[#FCFAF6]'
                        : 'bg-[#F2EEE5] text-[#242724]/85 hover:bg-[#E6DFD1] hover:text-[#202D29]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="gallery-category-tab"
                        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                        className="absolute inset-0 bg-[#202D29]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">
                      {category}{' '}
                      <span className="opacity-70 tabular-nums">({count})</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="text-xs text-[#6F7D70] shrink-0">
              Showing {visibleItems.length} authentic property{' '}
              {visibleItems.length === 1 ? 'photograph' : 'photographs'}
            </p>
          </div>

          {/* Editorial Responsive Grid with 3D Tilt & Smooth Category Transitions */}
          <AnimatePresence mode="wait">
            <motion.div
              key={selectedCategory}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch"
            >
              {visibleItems.map((item, idx) => {
                const spanClass =
                  selectedCategory !== 'All'
                    ? 'lg:col-span-6'
                    : idx === 0 || idx === 2
                      ? 'lg:col-span-7'
                      : idx === 1 || idx === 3
                        ? 'lg:col-span-5'
                        : 'lg:col-span-4';

                const aspectClass =
                  selectedCategory !== 'All'
                    ? item.orientation === 'portrait'
                      ? 'aspect-[7/8] max-h-[520px]'
                      : 'aspect-[4/3] sm:aspect-[16/11]'
                    : idx <= 3
                      ? 'aspect-[4/3] sm:aspect-[16/11] lg:aspect-auto lg:h-[340px] xl:h-[380px]'
                      : 'aspect-[4/3] sm:aspect-[16/11] lg:aspect-auto lg:h-[330px] xl:h-[360px]';

                return (
                  <div key={item.id} className={`${spanClass} h-full`}>
                    <TiltCard maxTilt={3.2} className="h-full">
                      <figure className="group h-full flex flex-col bg-[#F2EEE5]/50 border border-[#202D29]/12 hover:border-[#A88A5C]/45 transition-colors overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            setLightboxIndex(idx);
                            void trackMonitoringEvent('gallery_open', '/gallery', item.title);
                          }}
                          className="block w-full text-left relative cursor-pointer focus-visible:outline-offset-[-2px]"
                          aria-label={`Open fullscreen view of ${item.title}`}
                        >
                          {item.mediaType === 'video' ? (
                            <div className={`${aspectClass} bg-[#16201D] relative overflow-hidden`}>
                              <video
                                src={item.src}
                                muted
                                playsInline
                                preload="metadata"
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#16201D]/85 text-[#D6BE96] text-[11px] font-medium border border-[#FCFAF6]/20">
                                <Film className="w-3.5 h-3.5" />
                                <span>Video</span>
                              </span>
                            </div>
                          ) : (
                            <HotelImage
                              src={item.src}
                              alt={item.alt}
                              width={item.width}
                              height={item.height}
                              sizes="(max-width: 479px) 100vw, (max-width: 1023px) 50vw, 55vw"
                              containerClassName={aspectClass}
                              className={`w-full h-full object-cover ${
                                item.orientation !== 'landscape' ? 'object-top' : 'object-center'
                              } transition-transform duration-700 ease-out group-hover:scale-[1.04]`}
                            />
                          )}
                          <span className="absolute top-3 right-3 w-11 h-11 inline-flex items-center justify-center bg-[#202D29]/85 text-[#FCFAF6] border border-[#FCFAF6]/15 opacity-95 group-hover:opacity-100 group-hover:bg-[#A88A5C] transition-all duration-200">
                            <Expand className="w-4 h-4" />
                          </span>
                        </button>

                        <figcaption className="flex-1 p-4 sm:p-5 border-t border-[#202D29]/10">
                          <p className="text-xs text-[#8C7046]">{item.category}</p>
                          <h2 className="font-display text-lg sm:text-xl text-[#202D29] mt-1">
                            {item.title}
                          </h2>
                          <p className="text-xs sm:text-sm text-[#525852] mt-1.5 leading-relaxed">
                            {item.caption}
                          </p>
                        </figcaption>
                      </figure>
                    </TiltCard>
                  </div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      <AnimatePresence>
        {lightboxIndex !== null && (
          <Suspense fallback={null}>
            <GalleryLightbox
              items={visibleItems}
              activeIndex={lightboxIndex}
              onClose={() => setLightboxIndex(null)}
              onNavigate={(next) => setLightboxIndex(next)}
            />
          </Suspense>
        )}
      </AnimatePresence>
    </>
  );
}
