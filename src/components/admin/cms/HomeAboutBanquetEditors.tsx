import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { MediaPickerField } from './MediaPickerField';
import type {
  AboutCopyContent,
  BanquetCopyContent,
  BanquetFeatureItem,
  GalleryAssetRecord,
  HeroSlideConfig,
  HeroSlideshowConfig,
  HomeCopyContent,
  HomeSectionConfig,
  QuickHighlightItem,
} from '../../../types/admin';

interface HomeCmsEditorProps {
  homeCopy: HomeCopyContent;
  onChangeHomeCopy: (next: HomeCopyContent) => void;
  slideshow: HeroSlideshowConfig;
  onChangeSlideshow: (next: HeroSlideshowConfig) => void;
  sections: HomeSectionConfig[];
  onChangeSections: (next: HomeSectionConfig[]) => void;
  highlights: QuickHighlightItem[];
  onChangeHighlights: (next: QuickHighlightItem[]) => void;
  assets: GalleryAssetRecord[];
}

export function HomeCmsEditor({
  homeCopy,
  onChangeHomeCopy,
  slideshow,
  onChangeSlideshow,
  sections,
  onChangeSections,
  highlights,
  onChangeHighlights,
  assets,
}: HomeCmsEditorProps) {
  const visibleSlides = useMemo(
    () => slideshow.slides.filter((s) => s.visible !== false),
    [slideshow.slides]
  );
  const [previewIdx, setPreviewIdx] = useState(0);
  const [previewPlaying, setPreviewPlaying] = useState(false);

  useEffect(() => {
    if (previewIdx >= visibleSlides.length) {
      setPreviewIdx(0);
    }
  }, [previewIdx, visibleSlides.length]);

  useEffect(() => {
    if (!previewPlaying || visibleSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setPreviewIdx((prev) => (prev + 1) % visibleSlides.length);
    }, Math.max(2500, slideshow.durationMs || 6500));
    return () => window.clearInterval(timer);
  }, [previewPlaying, slideshow.durationMs, visibleSlides.length]);

  const activePreviewSlide = visibleSlides[previewIdx] || slideshow.slides[0];

  const addSlide = () => {
    const fallbackAsset = assets[0];
    const nextSlide: HeroSlideConfig = {
      id: `slide-${Date.now()}`,
      mediaType: fallbackAsset?.mediaType || 'image',
      src: fallbackAsset?.src || '/assets/hotel/exterior/hotel-facade-banner.jpg',
      alt: fallbackAsset?.alt || 'Hotel Shri Ram International, Anpara',
      label: 'New Showcase Slide',
      caption: 'Hospitality along National Highway 75 at Auri More, Anpara.',
      ctaLabel: 'Book Your Stay',
      ctaPath: '/contact',
      objectPosition: '50% 45%',
      visible: true,
      sortOrder: slideshow.slides.length,
      width: fallbackAsset?.width || 1280,
      height: fallbackAsset?.height || 720,
    };
    onChangeSlideshow({ ...slideshow, slides: [...slideshow.slides, nextSlide] });
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const next = [...slideshow.slides];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    onChangeSlideshow({
      ...slideshow,
      slides: next.map((s, i) => ({ ...s, sortOrder: i })),
    });
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const next = [...sections];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    onChangeSections(next.map((s, i) => ({ ...s, order: i })));
  };

  const moveHighlight = (idx: number, dir: -1 | 1) => {
    const next = [...highlights];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    onChangeHighlights(next);
  };

  return (
    <div className="space-y-6">
      {/* 1. Hero Section Copy & CTAs */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Hero Headline &amp; Primary Actions
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Hero Kicker</label>
            <input
              type="text"
              value={homeCopy.heroKicker}
              onChange={(e) => onChangeHomeCopy({ ...homeCopy, heroKicker: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Secondary Tagline Phrase</label>
            <input
              type="text"
              value={homeCopy.heroSecondaryPhrase}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, heroSecondaryPhrase: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Hero Headline</label>
            <input
              type="text"
              value={homeCopy.heroHeadline}
              onChange={(e) => onChangeHomeCopy({ ...homeCopy, heroHeadline: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Hero Subtitle / Description</label>
            <textarea
              rows={2}
              value={homeCopy.heroDescription}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, heroDescription: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Primary CTA Label</label>
            <input
              type="text"
              value={homeCopy.heroPrimaryCtaLabel}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, heroPrimaryCtaLabel: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Primary CTA Path</label>
            <input
              type="text"
              value={homeCopy.heroPrimaryCtaPath}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, heroPrimaryCtaPath: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Secondary CTA Label</label>
            <input
              type="text"
              value={homeCopy.heroSecondaryCtaLabel}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, heroSecondaryCtaLabel: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
        </div>
      </div>

      {/* 2. Hero Slideshow (Photos + Background Videos) */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#202D29]/10 pb-2">
          <h3 className="font-display text-base text-[#202D29]">
            Hero Slideshow (Photos &amp; Background Videos)
          </h3>
          <button
            type="button"
            onClick={addSlide}
            className="px-3 py-1.5 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Slide</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-white border border-[#202D29]/10">
          <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={slideshow.autoPlay}
              onChange={(e) => onChangeSlideshow({ ...slideshow, autoPlay: e.target.checked })}
              className="w-4 h-4 accent-[#202D29]"
            />
            <span>Auto-Rotate Slideshow</span>
          </label>
          <div>
            <label className="block text-[11px] text-[#6F7D70] mb-1">Interval (ms)</label>
            <input
              type="number"
              min={2500}
              max={20000}
              step={500}
              value={slideshow.durationMs}
              onChange={(e) =>
                onChangeSlideshow({
                  ...slideshow,
                  durationMs: Math.max(2500, Number(e.target.value) || 6500),
                })
              }
              className="w-full h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#6F7D70] mb-1">Transition Style</label>
            <select
              value={slideshow.transition}
              onChange={(e) =>
                onChangeSlideshow({
                  ...slideshow,
                  transition: e.target.value as HeroSlideshowConfig['transition'],
                })
              }
              className="w-full h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
            >
              <option value="crossfade">Smooth Crossfade</option>
              <option value="zoom">Subtle Ken Burns Zoom</option>
              <option value="slide">Directional Transition</option>
            </select>
          </div>
        </div>

        {/* Interactive Slideshow Preview */}
        {activePreviewSlide && (
          <div className="bg-[#16201D] border border-[#202D29]/20 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#202D29] text-[#FCFAF6] text-[11px]">
              <span className="font-medium text-[#D6BE96]">
                Slideshow Live Preview ({visibleSlides.length} visible slide
                {visibleSlides.length === 1 ? '' : 's'} · {slideshow.transition})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setPreviewIdx((prev) =>
                      visibleSlides.length > 0
                        ? (prev - 1 + visibleSlides.length) % visibleSlides.length
                        : 0
                    )
                  }
                  disabled={visibleSlides.length <= 1}
                  className="w-7 h-7 border border-[#FCFAF6]/20 inline-flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  aria-label="Previous preview slide"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPlaying((p) => !p)}
                  disabled={visibleSlides.length <= 1}
                  className="px-2.5 h-7 border border-[#FCFAF6]/20 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  {previewPlaying ? (
                    <>
                      <Pause className="w-3 h-3" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3" />
                      <span>Test Auto-Play</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPreviewIdx((prev) =>
                      visibleSlides.length > 0 ? (prev + 1) % visibleSlides.length : 0
                    )
                  }
                  disabled={visibleSlides.length <= 1}
                  className="w-7 h-7 border border-[#FCFAF6]/20 inline-flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  aria-label="Next preview slide"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="relative aspect-[16/7] min-h-[180px] bg-[#16201D] overflow-hidden">
              {activePreviewSlide.mediaType === 'video' ? (
                <video
                  src={activePreviewSlide.src}
                  muted
                  autoPlay
                  loop
                  playsInline
                  className="w-full h-full object-cover opacity-80"
                />
              ) : (
                <img
                  src={activePreviewSlide.src}
                  alt={activePreviewSlide.alt || activePreviewSlide.label}
                  style={{ objectPosition: activePreviewSlide.objectPosition || '50% 45%' }}
                  className="w-full h-full object-cover opacity-80"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#16201D]/90 via-[#16201D]/35 to-transparent flex flex-col justify-end p-4 text-[#FCFAF6]">
                <p className="text-[10px] uppercase tracking-wider text-[#D6BE96]">
                  {homeCopy.heroKicker} · Slide {previewIdx + 1} / {Math.max(1, visibleSlides.length)}
                </p>
                <p className="font-display text-base sm:text-lg text-[#FCFAF6] line-clamp-1 mt-0.5">
                  {activePreviewSlide.label || homeCopy.heroHeadline}
                </p>
                <p className="text-[11px] text-[#FCFAF6]/80 line-clamp-1">
                  {activePreviewSlide.caption || homeCopy.heroDescription}
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {slideshow.slides.map((slide, idx) => (
            <div key={slide.id} className="p-3.5 bg-white border border-[#202D29]/12 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#202D29]/10">
                <div className="flex items-center gap-3">
                  <span className="font-mono font-semibold text-[#202D29]">Slide #{idx + 1}</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={slide.visible}
                      onChange={(e) =>
                        onChangeSlideshow({
                          ...slideshow,
                          slides: slideshow.slides.map((s) =>
                            s.id === slide.id ? { ...s, visible: e.target.checked } : s
                          ),
                        })
                      }
                      className="w-3.5 h-3.5 accent-[#202D29]"
                    />
                    <span>Visible</span>
                  </label>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveSlide(idx, -1)}
                    disabled={idx === 0}
                    className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSlide(idx, 1)}
                    disabled={idx === slideshow.slides.length - 1}
                    className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={slideshow.slides.length <= 1}
                    onClick={() =>
                      onChangeSlideshow({
                        ...slideshow,
                        slides: slideshow.slides.filter((s) => s.id !== slide.id),
                      })
                    }
                    className="w-7 h-7 border border-red-200 text-red-700 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#6F7D70] mb-1">Media Type</label>
                  <select
                    value={slide.mediaType}
                    onChange={(e) =>
                      onChangeSlideshow({
                        ...slideshow,
                        slides: slideshow.slides.map((s) =>
                          s.id === slide.id
                            ? { ...s, mediaType: e.target.value as 'image' | 'video' }
                            : s
                        ),
                      })
                    }
                    className="w-full h-9 px-2 bg-[#FCFAF6] border border-[#202D29]/20"
                  >
                    <option value="image">Image</option>
                    <option value="video">Background Video</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#6F7D70] mb-1">Short Tab Label</label>
                  <input
                    type="text"
                    value={slide.label}
                    onChange={(e) =>
                      onChangeSlideshow({
                        ...slideshow,
                        slides: slideshow.slides.map((s) =>
                          s.id === slide.id ? { ...s, label: e.target.value } : s
                        ),
                      })
                    }
                    className="w-full h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#6F7D70] mb-1">Focal Position</label>
                  <input
                    type="text"
                    value={slide.objectPosition}
                    onChange={(e) =>
                      onChangeSlideshow({
                        ...slideshow,
                        slides: slideshow.slides.map((s) =>
                          s.id === slide.id ? { ...s, objectPosition: e.target.value } : s
                        ),
                      })
                    }
                    className="w-full h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 font-mono"
                  />
                </div>
              </div>

              <MediaPickerField
                label="Slide Image / Video Source"
                value={slide.src}
                allowVideo
                assets={assets}
                emptyOptionLabel="Select photo or video from Media Library..."
                onChange={(src) => {
                  const matched = assets.find((a) => a.src === src);
                  onChangeSlideshow({
                    ...slideshow,
                    slides: slideshow.slides.map((s) =>
                      s.id === slide.id
                        ? {
                            ...s,
                            src: src || s.src,
                            mediaType: matched?.mediaType || s.mediaType,
                            alt: matched?.alt || s.alt,
                          }
                        : s
                    ),
                  });
                }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#6F7D70] mb-1">Slide Caption</label>
                  <input
                    type="text"
                    value={slide.caption}
                    onChange={(e) =>
                      onChangeSlideshow({
                        ...slideshow,
                        slides: slideshow.slides.map((s) =>
                          s.id === slide.id ? { ...s, caption: e.target.value } : s
                        ),
                      })
                    }
                    className="w-full h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#6F7D70] mb-1">CTA Label</label>
                  <input
                    type="text"
                    value={slide.ctaLabel || ''}
                    onChange={(e) =>
                      onChangeSlideshow({
                        ...slideshow,
                        slides: slideshow.slides.map((s) =>
                          s.id === slide.id ? { ...s, ctaLabel: e.target.value } : s
                        ),
                      })
                    }
                    className="w-full h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#6F7D70] mb-1">CTA Path</label>
                  <input
                    type="text"
                    value={slide.ctaPath || ''}
                    onChange={(e) =>
                      onChangeSlideshow({
                        ...slideshow,
                        slides: slideshow.slides.map((s) =>
                          s.id === slide.id ? { ...s, ctaPath: e.target.value } : s
                        ),
                      })
                    }
                    className="w-full h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 font-mono"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Quick Highlights Strip */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <div className="flex items-center justify-between border-b border-[#202D29]/10 pb-2">
          <h3 className="font-display text-base text-[#202D29]">
            Homepage Highlights Strip ({highlights.length})
          </h3>
          <button
            type="button"
            onClick={() =>
              onChangeHighlights([...highlights, { label: 'Highlight', detail: 'Summary detail' }])
            }
            className="px-2.5 py-1 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Highlight</span>
          </button>
        </div>
        <div className="space-y-2">
          {highlights.map((hl, idx) => (
            <div
              key={idx}
              className="p-2.5 bg-white border border-[#202D29]/12 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
            >
              <input
                type="text"
                value={hl.label}
                onChange={(e) =>
                  onChangeHighlights(
                    highlights.map((h, i) => (i === idx ? { ...h, label: e.target.value } : h))
                  )
                }
                placeholder="Label"
                className="sm:col-span-4 h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 font-medium"
              />
              <input
                type="text"
                value={hl.detail}
                onChange={(e) =>
                  onChangeHighlights(
                    highlights.map((h, i) => (i === idx ? { ...h, detail: e.target.value } : h))
                  )
                }
                placeholder="Detail"
                className="sm:col-span-6 h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
              />
              <div className="sm:col-span-2 flex justify-end gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveHighlight(idx, -1)}
                  className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === highlights.length - 1}
                  onClick={() => moveHighlight(idx, 1)}
                  className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={highlights.length <= 1}
                  onClick={() => onChangeHighlights(highlights.filter((_, i) => i !== idx))}
                  className="w-7 h-7 border border-red-200 text-red-700 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Introduction & Section Previews Copy */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-4">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Introduction, Previews &amp; Footer Reception CTA
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Intro Kicker</label>
            <input
              type="text"
              value={homeCopy.introKicker}
              onChange={(e) => onChangeHomeCopy({ ...homeCopy, introKicker: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Intro Headline</label>
            <input
              type="text"
              value={homeCopy.introHeadline}
              onChange={(e) => onChangeHomeCopy({ ...homeCopy, introHeadline: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Intro Paragraph 1</label>
            <textarea
              rows={2}
              value={homeCopy.introPara1}
              onChange={(e) => onChangeHomeCopy({ ...homeCopy, introPara1: e.target.value })}
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Intro Paragraph 2</label>
            <textarea
              rows={2}
              value={homeCopy.introPara2}
              onChange={(e) => onChangeHomeCopy({ ...homeCopy, introPara2: e.target.value })}
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <MediaPickerField
              label="Introduction Image"
              value={homeCopy.introImageSrc || ''}
              onChange={(src) => onChangeHomeCopy({ ...homeCopy, introImageSrc: src })}
              assets={assets}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Introduction Image Caption</label>
            <input
              type="text"
              value={homeCopy.introImageCaption || ''}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, introImageCaption: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>

          {/* Room Explorer & Dining Previews */}
          <div>
            <label className="block font-medium mb-1">Room Highlights Kicker</label>
            <input
              type="text"
              value={homeCopy.roomExplorerKicker || ''}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, roomExplorerKicker: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Room Highlights Headline</label>
            <input
              type="text"
              value={homeCopy.roomExplorerHeadline || ''}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, roomExplorerHeadline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Dining Preview Kicker</label>
            <input
              type="text"
              value={homeCopy.diningKicker || ''}
              onChange={(e) => onChangeHomeCopy({ ...homeCopy, diningKicker: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Dining Preview Headline</label>
            <input
              type="text"
              value={homeCopy.diningHeadline || ''}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, diningHeadline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>

          {/* Facilities Preview */}
          <div>
            <label className="block font-medium mb-1">Facilities Preview Kicker</label>
            <input
              type="text"
              value={homeCopy.facilitiesKicker || ''}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, facilitiesKicker: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Facilities Preview Headline</label>
            <input
              type="text"
              value={homeCopy.facilitiesHeadline || ''}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, facilitiesHeadline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Facilities Preview Description</label>
            <input
              type="text"
              value={homeCopy.facilitiesDescription || ''}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, facilitiesDescription: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>

          {/* Banquet Banner */}
          <div>
            <label className="block font-medium mb-1">Banquet Banner Kicker</label>
            <input
              type="text"
              value={homeCopy.banquetKicker}
              onChange={(e) => onChangeHomeCopy({ ...homeCopy, banquetKicker: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Banquet Banner Headline</label>
            <input
              type="text"
              value={homeCopy.banquetHeadline}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, banquetHeadline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Banquet Banner Description</label>
            <textarea
              rows={2}
              value={homeCopy.banquetDescription}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, banquetDescription: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <MediaPickerField
              label="Banquet Banner Photo"
              value={homeCopy.banquetImageSrc || ''}
              onChange={(src) => onChangeHomeCopy({ ...homeCopy, banquetImageSrc: src })}
              assets={assets}
            />
          </div>

          {/* Gallery Preview */}
          <div>
            <label className="block font-medium mb-1">Gallery Preview Kicker</label>
            <input
              type="text"
              value={homeCopy.galleryKicker || ''}
              onChange={(e) => onChangeHomeCopy({ ...homeCopy, galleryKicker: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Gallery Preview Headline</label>
            <input
              type="text"
              value={homeCopy.galleryHeadline || ''}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, galleryHeadline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Gallery Preview Description</label>
            <input
              type="text"
              value={homeCopy.galleryDescription || ''}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, galleryDescription: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>

          {/* Location Preview */}
          <div>
            <label className="block font-medium mb-1">Location Section Kicker</label>
            <input
              type="text"
              value={homeCopy.locationKicker}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, locationKicker: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Location Section Headline</label>
            <input
              type="text"
              value={homeCopy.locationHeadline}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, locationHeadline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <MediaPickerField
              label="Location Section Photo"
              value={homeCopy.locationImageSrc || ''}
              onChange={(src) => onChangeHomeCopy({ ...homeCopy, locationImageSrc: src })}
              assets={assets}
            />
          </div>

          {/* FAQ Preview */}
          <div>
            <label className="block font-medium mb-1">FAQ Preview Kicker</label>
            <input
              type="text"
              value={homeCopy.faqKicker || ''}
              onChange={(e) => onChangeHomeCopy({ ...homeCopy, faqKicker: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">FAQ Preview Headline</label>
            <input
              type="text"
              value={homeCopy.faqHeadline || ''}
              onChange={(e) => onChangeHomeCopy({ ...homeCopy, faqHeadline: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>

          {/* Footer CTA Banner */}
          <div>
            <label className="block font-medium mb-1">Footer CTA Kicker</label>
            <input
              type="text"
              value={homeCopy.footerCtaKicker || ''}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, footerCtaKicker: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Footer CTA Headline</label>
            <input
              type="text"
              value={homeCopy.footerCtaHeadline || ''}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, footerCtaHeadline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Footer CTA Description</label>
            <input
              type="text"
              value={homeCopy.footerCtaDescription || ''}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, footerCtaDescription: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Footer Primary CTA Label</label>
            <input
              type="text"
              value={homeCopy.footerCtaPrimaryLabel || ''}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, footerCtaPrimaryLabel: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Footer Primary CTA Path</label>
            <input
              type="text"
              value={homeCopy.footerCtaPrimaryPath || ''}
              onChange={(e) =>
                onChangeHomeCopy({ ...homeCopy, footerCtaPrimaryPath: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 font-mono"
            />
          </div>
        </div>
      </div>

      {/* 5. Home Section Order & Visibility (13 Sections) */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-2.5">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Homepage Section Order &amp; Visibility ({sections.length} Sections)
        </h3>
        {sections.map((sec, idx) => (
          <div
            key={sec.id}
            className="p-3 bg-white border border-[#202D29]/12 flex items-center justify-between gap-3"
          >
            <label className="inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={sec.visible}
                onChange={(e) =>
                  onChangeSections(
                    sections.map((s) =>
                      s.id === sec.id ? { ...s, visible: e.target.checked } : s
                    )
                  )
                }
                className="w-4 h-4 accent-[#202D29]"
              />
              <span className="font-medium text-[#202D29]">{sec.label}</span>
              <span className="font-mono text-[10px] text-[#6F7D70]">({sec.id})</span>
            </label>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => moveSection(idx, -1)}
                disabled={idx === 0}
                className="w-8 h-8 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveSection(idx, 1)}
                disabled={idx === sections.length - 1}
                className="w-8 h-8 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface AboutCmsEditorProps {
  aboutCopy: AboutCopyContent;
  onChangeAboutCopy: (next: AboutCopyContent) => void;
  assets: GalleryAssetRecord[];
}

export function AboutCmsEditor({
  aboutCopy,
  onChangeAboutCopy,
  assets,
}: AboutCmsEditorProps) {
  const highlights = aboutCopy.highlights || [
    { title: aboutCopy.highlight1Title, description: aboutCopy.highlight1Desc },
    { title: aboutCopy.highlight2Title, description: aboutCopy.highlight2Desc },
  ];

  const syncHighlights = (nextList: { title: string; description: string }[]) => {
    onChangeAboutCopy({
      ...aboutCopy,
      highlights: nextList,
      highlight1Title: nextList[0]?.title || aboutCopy.highlight1Title,
      highlight1Desc: nextList[0]?.description || aboutCopy.highlight1Desc,
      highlight2Title: nextList[1]?.title || aboutCopy.highlight2Title,
      highlight2Desc: nextList[1]?.description || aboutCopy.highlight2Desc,
    });
  };

  return (
    <div className="space-y-5">
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Page Header &amp; Hotel Overview
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Header Kicker</label>
            <input
              type="text"
              value={aboutCopy.headerKicker}
              onChange={(e) => onChangeAboutCopy({ ...aboutCopy, headerKicker: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Header Title</label>
            <input
              type="text"
              value={aboutCopy.headerTitle}
              onChange={(e) => onChangeAboutCopy({ ...aboutCopy, headerTitle: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Header Description</label>
            <textarea
              rows={2}
              value={aboutCopy.headerDescription}
              onChange={(e) =>
                onChangeAboutCopy({ ...aboutCopy, headerDescription: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>

          <div>
            <label className="block font-medium mb-1">Overview Kicker</label>
            <input
              type="text"
              value={aboutCopy.overviewKicker}
              onChange={(e) =>
                onChangeAboutCopy({ ...aboutCopy, overviewKicker: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Overview Headline</label>
            <input
              type="text"
              value={aboutCopy.overviewHeadline}
              onChange={(e) =>
                onChangeAboutCopy({ ...aboutCopy, overviewHeadline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Overview Paragraph 1</label>
            <textarea
              rows={2}
              value={aboutCopy.overviewPara1}
              onChange={(e) => onChangeAboutCopy({ ...aboutCopy, overviewPara1: e.target.value })}
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Overview Paragraph 2</label>
            <textarea
              rows={2}
              value={aboutCopy.overviewPara2}
              onChange={(e) => onChangeAboutCopy({ ...aboutCopy, overviewPara2: e.target.value })}
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
        </div>
      </div>

      {/* Layout & Images */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Section Layouts &amp; Property Images
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Overview Layout</label>
            <select
              value={aboutCopy.layout || 'image-left'}
              onChange={(e) =>
                onChangeAboutCopy({
                  ...aboutCopy,
                  layout: e.target.value as 'image-left' | 'image-right',
                })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            >
              <option value="image-left">Photo Left · Story Right</option>
              <option value="image-right">Story Left · Photo Right</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Connectivity Layout</label>
            <select
              value={aboutCopy.connectivityLayout || 'image-right'}
              onChange={(e) =>
                onChangeAboutCopy({
                  ...aboutCopy,
                  connectivityLayout: e.target.value as 'image-left' | 'image-right',
                })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            >
              <option value="image-right">Text Left · Photo Right</option>
              <option value="image-left">Photo Left · Text Right</option>
            </select>
          </div>
        </div>

        <MediaPickerField
          label="Primary About Photo"
          value={aboutCopy.primaryImageSrc || ''}
          onChange={(src) => onChangeAboutCopy({ ...aboutCopy, primaryImageSrc: src })}
          assets={assets}
        />

        <div>
          <label className="block font-medium mb-1">Primary Photo Caption</label>
          <input
            type="text"
            value={aboutCopy.primaryImageCaption || ''}
            onChange={(e) =>
              onChangeAboutCopy({ ...aboutCopy, primaryImageCaption: e.target.value })
            }
            className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
          />
        </div>

        <MediaPickerField
          label="Secondary Connectivity Photo"
          value={aboutCopy.secondaryImageSrc || ''}
          onChange={(src) => onChangeAboutCopy({ ...aboutCopy, secondaryImageSrc: src })}
          assets={assets}
        />
      </div>

      {/* Highlights Cards */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <div className="flex items-center justify-between border-b border-[#202D29]/10 pb-2">
          <h3 className="font-display text-base text-[#202D29]">
            Highlight Cards ({highlights.length})
          </h3>
          <button
            type="button"
            onClick={() =>
              syncHighlights([
                ...highlights,
                { title: 'New Property Highlight', description: 'Describe property feature...' },
              ])
            }
            className="px-2.5 py-1 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Card</span>
          </button>
        </div>

        {highlights.map((card, idx) => (
          <div key={idx} className="p-3 bg-white border border-[#202D29]/12 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={card.title}
                onChange={(e) =>
                  syncHighlights(
                    highlights.map((c, i) => (i === idx ? { ...c, title: e.target.value } : c))
                  )
                }
                className="flex-1 h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 font-medium"
              />
              <button
                type="button"
                disabled={highlights.length <= 1}
                onClick={() => syncHighlights(highlights.filter((_, i) => i !== idx))}
                className="w-8 h-8 border border-red-200 text-red-700 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <textarea
              rows={2}
              value={card.description}
              onChange={(e) =>
                syncHighlights(
                  highlights.map((c, i) =>
                    i === idx ? { ...c, description: e.target.value } : c
                  )
                )
              }
              className="w-full p-2 bg-[#FCFAF6] border border-[#202D29]/20"
            />
          </div>
        ))}
      </div>

      {/* Connectivity Section */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Arrival &amp; Regional Orientation Copy
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Connectivity Kicker</label>
            <input
              type="text"
              value={aboutCopy.connectivityKicker}
              onChange={(e) =>
                onChangeAboutCopy({ ...aboutCopy, connectivityKicker: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Connectivity Headline</label>
            <input
              type="text"
              value={aboutCopy.connectivityHeadline}
              onChange={(e) =>
                onChangeAboutCopy({ ...aboutCopy, connectivityHeadline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Connectivity Paragraph</label>
            <textarea
              rows={2}
              value={aboutCopy.connectivityPara1}
              onChange={(e) =>
                onChangeAboutCopy({ ...aboutCopy, connectivityPara1: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

interface BanquetCmsEditorProps {
  banquetCopy: BanquetCopyContent;
  onChangeBanquetCopy: (next: BanquetCopyContent) => void;
  banquetFeatures: BanquetFeatureItem[];
  onChangeBanquetFeatures: (next: BanquetFeatureItem[]) => void;
  assets: GalleryAssetRecord[];
}

export function BanquetCmsEditor({
  banquetCopy,
  onChangeBanquetCopy,
  banquetFeatures,
  onChangeBanquetFeatures,
  assets,
}: BanquetCmsEditorProps) {
  const moveFeature = (idx: number, dir: -1 | 1) => {
    const next = [...banquetFeatures];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    onChangeBanquetFeatures(next);
  };

  return (
    <div className="space-y-5">
      <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/12 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[#525852]">
          Manage public event schedules &amp; upcoming property announcements separately in Events Management.
        </span>
        <Link
          to="/admin/events"
          className="px-3 py-1.5 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1.5"
        >
          <CalendarClock className="w-3.5 h-3.5" />
          <span>Open Events Management</span>
        </Link>
      </div>

      {/* Header & Hall Overview + Banner */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Banquet Page Banner, Hall Information &amp; CTA
        </h3>

        <MediaPickerField
          label="Banquet Hall Banner Image"
          value={banquetCopy.bannerImageSrc || ''}
          onChange={(src) => onChangeBanquetCopy({ ...banquetCopy, bannerImageSrc: src })}
          assets={assets}
        />

        <div>
          <label className="block font-medium mb-1">Banner Photo Caption</label>
          <input
            type="text"
            value={banquetCopy.bannerCaption || ''}
            onChange={(e) =>
              onChangeBanquetCopy({ ...banquetCopy, bannerCaption: e.target.value })
            }
            className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Header Kicker</label>
            <input
              type="text"
              value={banquetCopy.headerKicker}
              onChange={(e) =>
                onChangeBanquetCopy({ ...banquetCopy, headerKicker: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Header Title</label>
            <input
              type="text"
              value={banquetCopy.headerTitle}
              onChange={(e) =>
                onChangeBanquetCopy({ ...banquetCopy, headerTitle: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Header Description</label>
            <textarea
              rows={2}
              value={banquetCopy.headerDescription}
              onChange={(e) =>
                onChangeBanquetCopy({ ...banquetCopy, headerDescription: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Hall Section Kicker</label>
            <input
              type="text"
              value={banquetCopy.sectionKicker}
              onChange={(e) =>
                onChangeBanquetCopy({ ...banquetCopy, sectionKicker: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Hall Section Headline</label>
            <input
              type="text"
              value={banquetCopy.sectionHeadline}
              onChange={(e) =>
                onChangeBanquetCopy({ ...banquetCopy, sectionHeadline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Hall Overview Description</label>
            <textarea
              rows={2}
              value={banquetCopy.sectionDescription}
              onChange={(e) =>
                onChangeBanquetCopy({ ...banquetCopy, sectionDescription: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Hall Capacity &amp; Seating Policy Note</label>
            <input
              type="text"
              value={banquetCopy.hallCapacityNote || ''}
              onChange={(e) =>
                onChangeBanquetCopy({ ...banquetCopy, hallCapacityNote: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">CTA Button Label</label>
            <input
              type="text"
              value={banquetCopy.ctaLabel || ''}
              onChange={(e) => onChangeBanquetCopy({ ...banquetCopy, ctaLabel: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">CTA Target Anchor / Route</label>
            <input
              type="text"
              value={banquetCopy.ctaPath || ''}
              onChange={(e) => onChangeBanquetCopy({ ...banquetCopy, ctaPath: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 font-mono"
            />
          </div>
        </div>
      </div>

      {/* Suitable Occasions */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-2">
        <label className="block font-medium text-[#202D29]">
          Suitable Event Occasions (one per line)
        </label>
        <textarea
          rows={5}
          value={banquetCopy.occasions.join('\n')}
          onChange={(e) =>
            onChangeBanquetCopy({
              ...banquetCopy,
              occasions: e.target.value.split('\n').filter(Boolean),
            })
          }
          className="w-full p-2.5 bg-white border border-[#202D29]/20"
        />
      </div>

      {/* Hall Features CRUD */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <div className="flex items-center justify-between border-b border-[#202D29]/10 pb-2">
          <h3 className="font-display text-base text-[#202D29]">
            Event Hall Features ({banquetFeatures.length})
          </h3>
          <button
            type="button"
            onClick={() =>
              onChangeBanquetFeatures([
                ...banquetFeatures,
                { title: 'New Hall Feature', description: 'Describe hall provision...' },
              ])
            }
            className="px-2.5 py-1 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Feature</span>
          </button>
        </div>

        {banquetFeatures.map((feat, idx) => (
          <div key={idx} className="p-3 bg-white border border-[#202D29]/12 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={feat.title}
                onChange={(e) =>
                  onChangeBanquetFeatures(
                    banquetFeatures.map((f, i) =>
                      i === idx ? { ...f, title: e.target.value } : f
                    )
                  )
                }
                className="flex-1 h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 font-medium"
              />
              <div className="flex gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveFeature(idx, -1)}
                  className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === banquetFeatures.length - 1}
                  onClick={() => moveFeature(idx, 1)}
                  className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={banquetFeatures.length <= 1}
                  onClick={() =>
                    onChangeBanquetFeatures(banquetFeatures.filter((_, i) => i !== idx))
                  }
                  className="w-7 h-7 border border-red-200 text-red-700 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
            <textarea
              rows={2}
              value={feat.description}
              onChange={(e) =>
                onChangeBanquetFeatures(
                  banquetFeatures.map((f, i) =>
                    i === idx ? { ...f, description: e.target.value } : f
                  )
                )
              }
              className="w-full p-2 bg-[#FCFAF6] border border-[#202D29]/20"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
