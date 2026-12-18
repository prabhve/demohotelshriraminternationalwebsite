import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  History,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import type {
  AboutCopyContent,
  BanquetCopyContent,
  CmsRevisionRecord,
  DiningVenueItem,
  EditableSeoMap,
  EditableSiteSettings,
  ExternalTrustProfileItem,
  FacilityGroupItem,
  FaqItem,
  HeroSlideConfig,
  HeroSlideshowConfig,
  HomeCopyContent,
  HomeSectionConfig,
  LandmarkItem,
  PageCopyMap,
  QuickHighlightItem,
  RoomFacilityItem,
} from '../../types/admin';

type CmsModuleKey =
  | 'settings'
  | 'heroSlideshow'
  | 'homeSections'
  | 'homeCopy'
  | 'aboutCopy'
  | 'banquetCopy'
  | 'pageCopy'
  | 'diningVenues'
  | 'facilities'
  | 'landmarks_highlights'
  | 'faq_trust'
  | 'routeSeo';

const CMS_MODULES: { key: CmsModuleKey; label: string; sectionKey?: string }[] = [
  { key: 'settings', label: 'Hotel Profile, Contacts & Banner' },
  { key: 'heroSlideshow', label: 'Hero Slideshow (Photos & Videos)', sectionKey: 'heroSlideshow' },
  { key: 'homeSections', label: 'Homepage Section Order & Visibility', sectionKey: 'homeSections' },
  { key: 'homeCopy', label: 'Homepage Headlines & CTAs', sectionKey: 'homeCopy' },
  { key: 'aboutCopy', label: 'About Page Copy', sectionKey: 'aboutCopy' },
  { key: 'banquetCopy', label: 'Banquet Hall Copy & Occasions', sectionKey: 'banquetCopy' },
  { key: 'pageCopy', label: 'All Subpages Headers & CTAs', sectionKey: 'pageCopy' },
  { key: 'diningVenues', label: 'Dining Venues & Lounges', sectionKey: 'diningVenues' },
  { key: 'facilities', label: 'Room & Property Facilities', sectionKey: 'facilityGroups' },
  { key: 'landmarks_highlights', label: 'Landmarks & Highlights', sectionKey: 'nearbyLandmarks' },
  { key: 'faq_trust', label: 'FAQs & Review Profiles', sectionKey: 'faqItems' },
  { key: 'routeSeo', label: 'SEO Titles & Meta Tags', sectionKey: 'routeSeo' },
];

export function CmsEditorTab() {
  const {
    settings,
    heroSlideshow,
    homeSections,
    homeCopy,
    aboutCopy,
    banquetCopy,
    pageCopy,
    diningVenues,
    facilityGroups,
    roomFacilities,
    nearbyLandmarks,
    quickHighlights,
    faqItems,
    externalTrustProfiles,
    routeSeo,
    allGalleryAssets,
    draftSectionKeys,
    revisions,
    isPreviewMode,
    setPreviewMode,
    saveSiteSettings,
    saveCmsSection,
    saveDraftSection,
    discardDraftSection,
    publishAllDrafts,
    rollbackToRevision,
    firebaseUser,
  } = useSiteContent();

  const [activeModule, setActiveModule] = useState<CmsModuleKey>('heroSlideshow');
  const [showRevisions, setShowRevisions] = useState(false);

  // Local editable drafts synchronized with context
  const [editSettings, setEditSettings] = useState<EditableSiteSettings>(settings);
  const [editSlideshow, setEditSlideshow] = useState<HeroSlideshowConfig>(heroSlideshow);
  const [editSections, setEditSections] = useState<HomeSectionConfig[]>(homeSections);
  const [editHomeCopy, setEditHomeCopy] = useState<HomeCopyContent>(homeCopy);
  const [editAboutCopy, setEditAboutCopy] = useState<AboutCopyContent>(aboutCopy);
  const [editBanquetCopy, setEditBanquetCopy] = useState<BanquetCopyContent>(banquetCopy);
  const [editPageCopy, setEditPageCopy] = useState<PageCopyMap>(pageCopy);
  const [editDining, setEditDining] = useState<DiningVenueItem[]>(diningVenues);
  const [editFacGroups, setEditFacGroups] = useState<FacilityGroupItem[]>(facilityGroups);
  const [editRoomFacs, setEditRoomFacs] = useState<RoomFacilityItem[]>(roomFacilities);
  const [editLandmarks, setEditLandmarks] = useState<LandmarkItem[]>(nearbyLandmarks);
  const [editHighlights, setEditHighlights] = useState<QuickHighlightItem[]>(quickHighlights);
  const [editFaqs, setEditFaqs] = useState<FaqItem[]>(faqItems);
  const [editTrust, setEditTrust] = useState<ExternalTrustProfileItem[]>(externalTrustProfiles);
  const [editSeo, setEditSeo] = useState<EditableSeoMap>(routeSeo);

  const [activePageKey, setActivePageKey] = useState<keyof PageCopyMap>('accommodation');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => setEditSettings(settings), [settings]);
  useEffect(() => setEditSlideshow(heroSlideshow), [heroSlideshow]);
  useEffect(() => setEditSections(homeSections), [homeSections]);
  useEffect(() => setEditHomeCopy(homeCopy), [homeCopy]);
  useEffect(() => setEditAboutCopy(aboutCopy), [aboutCopy]);
  useEffect(() => setEditBanquetCopy(banquetCopy), [banquetCopy]);
  useEffect(() => setEditPageCopy(pageCopy), [pageCopy]);
  useEffect(() => setEditDining(diningVenues), [diningVenues]);
  useEffect(() => setEditFacGroups(facilityGroups), [facilityGroups]);
  useEffect(() => setEditRoomFacs(roomFacilities), [roomFacilities]);
  useEffect(() => setEditLandmarks(nearbyLandmarks), [nearbyLandmarks]);
  useEffect(() => setEditHighlights(quickHighlights), [quickHighlights]);
  useEffect(() => setEditFaqs(faqItems), [faqItems]);
  useEffect(() => setEditTrust(externalTrustProfiles), [externalTrustProfiles]);
  useEffect(() => setEditSeo(routeSeo), [routeSeo]);

  const currentSectionKey = CMS_MODULES.find((m) => m.key === activeModule)?.sectionKey;

  const runAction = async (mode: 'draft' | 'publish') => {
    setErrorMsg('');
    setNotice('');
    setSaving(true);
    try {
      if (activeModule === 'settings') {
        await saveSiteSettings(editSettings);
        setNotice('Saved and published Global Hotel Profile & Contacts.');
        return;
      }

      const saveFn = mode === 'draft' ? saveDraftSection : saveCmsSection;
      if (activeModule === 'heroSlideshow') {
        await saveFn('heroSlideshow', editSlideshow);
      } else if (activeModule === 'homeSections') {
        await saveFn('homeSections', editSections);
      } else if (activeModule === 'homeCopy') {
        await saveFn('homeCopy', editHomeCopy);
      } else if (activeModule === 'aboutCopy') {
        await saveFn('aboutCopy', editAboutCopy);
      } else if (activeModule === 'banquetCopy') {
        await saveFn('banquetCopy', editBanquetCopy);
      } else if (activeModule === 'pageCopy') {
        await saveFn('pageCopy', editPageCopy);
      } else if (activeModule === 'diningVenues') {
        await saveFn('diningVenues', editDining);
      } else if (activeModule === 'facilities') {
        await saveFn('facilityGroups', editFacGroups);
        await saveFn('roomFacilities', editRoomFacs);
      } else if (activeModule === 'landmarks_highlights') {
        await saveFn('nearbyLandmarks', editLandmarks);
        await saveFn('quickHighlights', editHighlights);
      } else if (activeModule === 'faq_trust') {
        await saveFn('faqItems', editFaqs);
        await saveFn('externalTrustProfiles', editTrust);
        if (mode === 'publish') {
          await saveSiteSettings(editSettings);
        }
      } else if (activeModule === 'routeSeo') {
        await saveFn('routeSeo', editSeo);
      }

      setNotice(
        mode === 'draft'
          ? 'Saved unpublished draft. Toggle Preview Drafts or open /?preview=draft to review.'
          : 'Published changes live to the hotel website and saved a rollback revision.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'CMS save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardCurrentDraft = async () => {
    if (!currentSectionKey) return;
    setErrorMsg('');
    try {
      await discardDraftSection(currentSectionKey);
      setNotice(`Discarded draft for ${currentSectionKey}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to discard draft.');
    }
  };

  const handlePublishAll = async () => {
    setErrorMsg('');
    setSaving(true);
    try {
      const res = await publishAllDrafts('Published all pending CMS drafts');
      setNotice(`Published ${res.count} pending draft section(s) live.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Batch publish failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleRollback = async (rev: CmsRevisionRecord) => {
    setErrorMsg('');
    setSaving(true);
    try {
      await rollbackToRevision(rev);
      setNotice(`Restored ${rev.sectionKey} to revision v${rev.version}.`);
      setShowRevisions(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Rollback failed.');
    } finally {
      setSaving(false);
    }
  };

  const addHeroSlide = () => {
    const fallbackAsset = allGalleryAssets[0];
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
      sortOrder: editSlideshow.slides.length,
      width: fallbackAsset?.width || 1280,
      height: fallbackAsset?.height || 720,
    };
    setEditSlideshow((prev) => ({ ...prev, slides: [...prev.slides, nextSlide] }));
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const next = [...editSlideshow.slides];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setEditSlideshow((prev) => ({
      ...prev,
      slides: next.map((s, i) => ({ ...s, sortOrder: i })),
    }));
  };

  const moveHomeSection = (idx: number, dir: -1 | 1) => {
    const next = [...editSections];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setEditSections(next.map((s, i) => ({ ...s, order: i })));
  };

  return (
    <div className="space-y-5">
      {!firebaseUser && (
        <div className="p-3 bg-amber-50 border border-amber-200 text-xs text-amber-950">
          Connect Google Admin Sign-In above to save CMS drafts, preview unpublished edits, or
          publish live updates.
        </div>
      )}

      {/* Sticky Workflow Action Bar */}
      <div className="bg-white border border-[#202D29]/12 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-[#202D29]">
            Pending Drafts: {draftSectionKeys.length}
          </span>
          {draftSectionKeys.length > 0 && (
            <button
              type="button"
              onClick={() => void handlePublishAll()}
              disabled={saving}
              className="px-3 py-1.5 bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Publish All Drafts</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setPreviewMode(!isPreviewMode)}
            className={`px-3 py-1.5 border text-xs inline-flex items-center gap-1.5 cursor-pointer ${
              isPreviewMode
                ? 'bg-amber-100 border-amber-400 text-amber-950'
                : 'border-[#202D29]/20 text-[#202D29]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{isPreviewMode ? 'Draft Preview ON' : 'Enable Draft Preview'}</span>
          </button>
          <a
            href="/?preview=draft"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 border border-[#202D29]/20 text-xs text-[#202D29] hover:border-[#A88A5C]"
          >
            Open Draft Site ↗
          </a>
        </div>

        <button
          type="button"
          onClick={() => setShowRevisions((p) => !p)}
          className="px-3 py-1.5 border border-[#202D29]/20 text-xs text-[#202D29] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <History className="w-3.5 h-3.5" />
          <span>Revisions ({revisions.length})</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">{errorMsg}</div>
      )}
      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Revisions History Panel */}
      {showRevisions && (
        <div className="bg-white border border-[#202D29]/15 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between border-b border-[#202D29]/10 pb-2">
            <h3 className="font-display text-base text-[#202D29]">
              CMS Revision History &amp; 1-Click Rollback
            </h3>
            <button
              type="button"
              onClick={() => setShowRevisions(false)}
              className="text-xs text-[#6F7D70] cursor-pointer"
            >
              Close
            </button>
          </div>
          {revisions.length === 0 ? (
            <p className="text-[#6F7D70]">Publish a CMS update to start recording revisions.</p>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-[#202D29]/10">
              {revisions.slice(0, 25).map((rev) => (
                <div key={rev.id} className="py-2 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-[#202D29]">
                      {rev.sectionKey} · v{rev.version}
                    </p>
                    <p className="text-[11px] text-[#6F7D70] tabular-nums">
                      {rev.publishedBy} · {new Date(rev.publishedAt).toLocaleString()}
                      {rev.note ? ` · ${rev.note}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRollback(rev)}
                    disabled={saving}
                    className="px-2.5 py-1 border border-[#202D29]/20 hover:border-[#A88A5C] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Restore</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Split: Left Section Selector + Right Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-3 bg-white border border-[#202D29]/12 p-2 space-y-1">
          {CMS_MODULES.map((mod) => {
            const hasDraft = mod.sectionKey && draftSectionKeys.includes(mod.sectionKey);
            const active = activeModule === mod.key;
            return (
              <button
                key={mod.key}
                type="button"
                onClick={() => {
                  setActiveModule(mod.key);
                  setNotice('');
                  setErrorMsg('');
                }}
                className={`w-full px-3 py-2.5 text-left text-xs font-medium flex items-center justify-between gap-2 cursor-pointer ${
                  active
                    ? 'bg-[#202D29] text-[#FCFAF6]'
                    : 'text-[#242724] hover:bg-[#F6F4EF]'
                }`}
              >
                <span className="truncate">{mod.label}</span>
                {hasDraft && (
                  <span className="px-1.5 py-0.5 bg-amber-400 text-[#202D29] text-[9px] font-semibold">
                    DRAFT
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        <div className="lg:col-span-9 bg-white border border-[#202D29]/12 p-5 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#202D29]/10">
            <h2 className="font-display text-xl text-[#202D29]">
              {CMS_MODULES.find((m) => m.key === activeModule)?.label}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {currentSectionKey && draftSectionKeys.includes(currentSectionKey) && (
                <button
                  type="button"
                  onClick={() => void handleDiscardCurrentDraft()}
                  className="px-3 h-9 border border-red-300 text-red-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Discard Draft</span>
                </button>
              )}
              {activeModule !== 'settings' && (
                <button
                  type="button"
                  onClick={() => void runAction('draft')}
                  disabled={saving}
                  className="px-3.5 h-9 border border-[#202D29]/25 text-[#202D29] hover:border-[#A88A5C] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Draft</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void runAction('publish')}
                disabled={saving}
                className="px-4 h-9 bg-[#202D29] text-[#FCFAF6] font-medium hover:bg-[#2F413B] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Publish Live'}</span>
              </button>
            </div>
          </div>

          {/* 1. GLOBAL SETTINGS */}
          {activeModule === 'settings' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium mb-1">Hotel Brand Name</label>
                <input
                  type="text"
                  value={editSettings.name}
                  onChange={(e) => setEditSettings((s) => ({ ...s, name: e.target.value }))}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Short Subtitle</label>
                <input
                  type="text"
                  value={editSettings.subtitle}
                  onChange={(e) => setEditSettings((s) => ({ ...s, subtitle: e.target.value }))}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Mobile / Reception Display</label>
                <input
                  type="text"
                  value={editSettings.mobileDisplay}
                  onChange={(e) =>
                    setEditSettings((s) => ({ ...s, mobileDisplay: e.target.value }))
                  }
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">WhatsApp Digits (Country Code + No)</label>
                <input
                  type="text"
                  value={editSettings.whatsappDigits}
                  onChange={(e) =>
                    setEditSettings((s) => ({ ...s, whatsappDigits: e.target.value }))
                  }
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Landline Display</label>
                <input
                  type="text"
                  value={editSettings.landlineDisplay}
                  onChange={(e) =>
                    setEditSettings((s) => ({ ...s, landlineDisplay: e.target.value }))
                  }
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Official Contact Email</label>
                <input
                  type="email"
                  value={editSettings.email}
                  onChange={(e) => setEditSettings((s) => ({ ...s, email: e.target.value }))}
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium mb-1">Full Property Address</label>
                <input
                  type="text"
                  value={editSettings.addressFull}
                  onChange={(e) =>
                    setEditSettings((s) => ({ ...s, addressFull: e.target.value }))
                  }
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Check-In Time</label>
                <input
                  type="text"
                  value={editSettings.checkInTime}
                  onChange={(e) =>
                    setEditSettings((s) => ({ ...s, checkInTime: e.target.value }))
                  }
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Check-Out Time</label>
                <input
                  type="text"
                  value={editSettings.checkOutTime}
                  onChange={(e) =>
                    setEditSettings((s) => ({ ...s, checkOutTime: e.target.value }))
                  }
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Default PMS Room Tariff (₹)</label>
                <input
                  type="number"
                  value={editSettings.defaultRoomTariff}
                  onChange={(e) =>
                    setEditSettings((s) => ({
                      ...s,
                      defaultRoomTariff: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Tariff Notice</label>
                <input
                  type="text"
                  value={editSettings.tariffNotice}
                  onChange={(e) =>
                    setEditSettings((s) => ({ ...s, tariffNotice: e.target.value }))
                  }
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div className="sm:col-span-2 p-3.5 bg-[#FCFAF6] border border-[#202D29]/12 space-y-2">
                <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editSettings.announcementEnabled}
                    onChange={(e) =>
                      setEditSettings((s) => ({
                        ...s,
                        announcementEnabled: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-[#202D29]"
                  />
                  <span>Show Top Header Announcement Bar</span>
                </label>
                <input
                  type="text"
                  value={editSettings.announcementBanner}
                  onChange={(e) =>
                    setEditSettings((s) => ({ ...s, announcementBanner: e.target.value }))
                  }
                  placeholder="Optional notice banner across top of website..."
                  className="w-full h-10 px-3 bg-white border border-[#202D29]/20"
                />
              </div>
            </div>
          )}

          {/* 2. HERO SLIDESHOW EDITOR */}
          {activeModule === 'heroSlideshow' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-[#FCFAF6] border border-[#202D29]/10">
                <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editSlideshow.autoPlay}
                    onChange={(e) =>
                      setEditSlideshow((prev) => ({ ...prev, autoPlay: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#202D29]"
                  />
                  <span>Auto-Rotate Slideshow</span>
                </label>

                <div>
                  <label className="block text-[11px] text-[#6F7D70] mb-1">
                    Slide Interval (ms)
                  </label>
                  <input
                    type="number"
                    min={2500}
                    max={20000}
                    step={500}
                    value={editSlideshow.durationMs}
                    onChange={(e) =>
                      setEditSlideshow((prev) => ({
                        ...prev,
                        durationMs: Math.max(2500, Number(e.target.value) || 6500),
                      }))
                    }
                    className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[#6F7D70] mb-1">
                    Transition Style
                  </label>
                  <select
                    value={editSlideshow.transition}
                    onChange={(e) =>
                      setEditSlideshow((prev) => ({
                        ...prev,
                        transition: e.target.value as HeroSlideshowConfig['transition'],
                      }))
                    }
                    className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
                  >
                    <option value="crossfade">Smooth Crossfade</option>
                    <option value="zoom">Subtle Ken Burns Zoom</option>
                    <option value="slide">Directional Transition</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-between items-center">
                <p className="font-medium text-[#202D29]">
                  Hero Slides ({editSlideshow.slides.length})
                </p>
                <button
                  type="button"
                  onClick={addHeroSlide}
                  className="px-3 py-1.5 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Slide</span>
                </button>
              </div>

              <div className="space-y-3">
                {editSlideshow.slides.map((slide, idx) => (
                  <div
                    key={slide.id}
                    className="p-4 border border-[#202D29]/15 bg-[#FCFAF6] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#202D29]/10">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[#202D29]">
                          Slide #{idx + 1}
                        </span>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={slide.visible}
                            onChange={(e) =>
                              setEditSlideshow((prev) => ({
                                ...prev,
                                slides: prev.slides.map((s) =>
                                  s.id === slide.id ? { ...s, visible: e.target.checked } : s
                                ),
                              }))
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
                          disabled={idx === editSlideshow.slides.length - 1}
                          className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditSlideshow((prev) => ({
                              ...prev,
                              slides: prev.slides.filter((s) => s.id !== slide.id),
                            }))
                          }
                          disabled={editSlideshow.slides.length <= 1}
                          className="w-7 h-7 border border-red-200 text-red-700 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] text-[#6F7D70] mb-1">
                          Media Type
                        </label>
                        <select
                          value={slide.mediaType}
                          onChange={(e) =>
                            setEditSlideshow((prev) => ({
                              ...prev,
                              slides: prev.slides.map((s) =>
                                s.id === slide.id
                                  ? { ...s, mediaType: e.target.value as 'image' | 'video' }
                                  : s
                              ),
                            }))
                          }
                          className="w-full h-9 px-2 bg-white border border-[#202D29]/20"
                        >
                          <option value="image">Image</option>
                          <option value="video">Video</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] text-[#6F7D70] mb-1">
                          Pick From Media Library
                        </label>
                        <select
                          value={slide.src}
                          onChange={(e) => {
                            const asset = allGalleryAssets.find((a) => a.src === e.target.value);
                            setEditSlideshow((prev) => ({
                              ...prev,
                              slides: prev.slides.map((s) =>
                                s.id === slide.id
                                  ? {
                                      ...s,
                                      src: e.target.value,
                                      mediaType: asset?.mediaType || s.mediaType,
                                      alt: asset?.alt || s.alt,
                                    }
                                  : s
                              ),
                            }));
                          }}
                          className="w-full h-9 px-2 bg-white border border-[#202D29]/20"
                        >
                          {allGalleryAssets.map((a) => (
                            <option key={a.id} value={a.src}>
                              [{a.mediaType === 'video' ? 'VIDEO' : 'PHOTO'}] {a.title}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] text-[#6F7D70] mb-1">
                          Short Label
                        </label>
                        <input
                          type="text"
                          value={slide.label}
                          onChange={(e) =>
                            setEditSlideshow((prev) => ({
                              ...prev,
                              slides: prev.slides.map((s) =>
                                s.id === slide.id ? { ...s, label: e.target.value } : s
                              ),
                            }))
                          }
                          className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] text-[#6F7D70] mb-1">CTA Label</label>
                        <input
                          type="text"
                          value={slide.ctaLabel || ''}
                          onChange={(e) =>
                            setEditSlideshow((prev) => ({
                              ...prev,
                              slides: prev.slides.map((s) =>
                                s.id === slide.id ? { ...s, ctaLabel: e.target.value } : s
                              ),
                            }))
                          }
                          className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] text-[#6F7D70] mb-1">CTA Path</label>
                        <input
                          type="text"
                          value={slide.ctaPath || ''}
                          onChange={(e) =>
                            setEditSlideshow((prev) => ({
                              ...prev,
                              slides: prev.slides.map((s) =>
                                s.id === slide.id ? { ...s, ctaPath: e.target.value } : s
                              ),
                            }))
                          }
                          className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 font-mono"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] text-[#6F7D70] mb-1">Caption</label>
                        <input
                          type="text"
                          value={slide.caption}
                          onChange={(e) =>
                            setEditSlideshow((prev) => ({
                              ...prev,
                              slides: prev.slides.map((s) =>
                                s.id === slide.id ? { ...s, caption: e.target.value } : s
                              ),
                            }))
                          }
                          className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] text-[#6F7D70] mb-1">
                          Focal Position
                        </label>
                        <input
                          type="text"
                          value={slide.objectPosition}
                          onChange={(e) =>
                            setEditSlideshow((prev) => ({
                              ...prev,
                              slides: prev.slides.map((s) =>
                                s.id === slide.id ? { ...s, objectPosition: e.target.value } : s
                              ),
                            }))
                          }
                          className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. HOME SECTION ORDER & VISIBILITY */}
          {activeModule === 'homeSections' && (
            <div className="space-y-2.5">
              <p className="text-[#6F7D70]">
                Toggle sections on/off or reorder how sections stack on the public Homepage.
              </p>
              {editSections.map((sec, idx) => (
                <div
                  key={sec.id}
                  className="p-3 border border-[#202D29]/12 bg-[#FCFAF6] flex items-center justify-between gap-3"
                >
                  <label className="inline-flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sec.visible}
                      onChange={(e) =>
                        setEditSections((prev) =>
                          prev.map((s) =>
                            s.id === sec.id ? { ...s, visible: e.target.checked } : s
                          )
                        )
                      }
                      className="w-4 h-4 accent-[#202D29]"
                    />
                    <span className="font-medium text-[#202D29]">{sec.label}</span>
                  </label>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveHomeSection(idx, -1)}
                      disabled={idx === 0}
                      className="w-8 h-8 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveHomeSection(idx, 1)}
                      disabled={idx === editSections.length - 1}
                      className="w-8 h-8 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 4. HOME COPY */}
          {activeModule === 'homeCopy' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {Object.entries(editHomeCopy).map(([field, val]) => (
                <div
                  key={field}
                  className={
                    String(val || '').length > 80 ? 'sm:col-span-2' : undefined
                  }
                >
                  <label className="block font-medium text-[#242724] mb-1">{field}</label>
                  {String(val || '').length > 80 ? (
                    <textarea
                      rows={3}
                      value={String(val || '')}
                      onChange={(e) =>
                        setEditHomeCopy((prev) => ({ ...prev, [field]: e.target.value }))
                      }
                      className="w-full p-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                    />
                  ) : (
                    <input
                      type="text"
                      value={String(val || '')}
                      onChange={(e) =>
                        setEditHomeCopy((prev) => ({ ...prev, [field]: e.target.value }))
                      }
                      className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 5. ABOUT COPY */}
          {activeModule === 'aboutCopy' && (
            <div className="space-y-3">
              {Object.entries(editAboutCopy).map(([field, val]) => (
                <div key={field}>
                  <label className="block font-medium mb-1">{field}</label>
                  {String(val).length > 80 ? (
                    <textarea
                      rows={3}
                      value={String(val)}
                      onChange={(e) =>
                        setEditAboutCopy((prev) => ({ ...prev, [field]: e.target.value }))
                      }
                      className="w-full p-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                    />
                  ) : (
                    <input
                      type="text"
                      value={String(val)}
                      onChange={(e) =>
                        setEditAboutCopy((prev) => ({ ...prev, [field]: e.target.value }))
                      }
                      className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 6. BANQUET COPY */}
          {activeModule === 'banquetCopy' && (
            <div className="space-y-3">
              {(['headerKicker', 'headerTitle', 'headerDescription', 'sectionKicker', 'sectionHeadline', 'sectionDescription'] as const).map(
                (field) => (
                  <div key={field}>
                    <label className="block font-medium mb-1">{field}</label>
                    <textarea
                      rows={2}
                      value={editBanquetCopy[field]}
                      onChange={(e) =>
                        setEditBanquetCopy((prev) => ({ ...prev, [field]: e.target.value }))
                      }
                      className="w-full p-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                    />
                  </div>
                )
              )}
              <div>
                <label className="block font-medium mb-1">
                  Supported Event Occasions (one per line)
                </label>
                <textarea
                  rows={5}
                  value={editBanquetCopy.occasions.join('\n')}
                  onChange={(e) =>
                    setEditBanquetCopy((prev) => ({
                      ...prev,
                      occasions: e.target.value.split('\n').filter(Boolean),
                    }))
                  }
                  className="w-full p-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
            </div>
          )}

          {/* 7. SUBPAGES HEADER & SECTION COPY */}
          {activeModule === 'pageCopy' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(editPageCopy) as (keyof PageCopyMap)[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setActivePageKey(k)}
                    className={`px-3 py-1.5 border capitalize cursor-pointer ${
                      activePageKey === k
                        ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                        : 'bg-[#FCFAF6] border-[#202D29]/15'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    'headerKicker',
                    'headerTitle',
                    'headerDescription',
                    'sectionKicker',
                    'sectionHeadline',
                    'sectionDescription',
                    'ctaLabel',
                    'ctaPath',
                  ] as const
                ).map((field) => (
                  <div
                    key={field}
                    className={
                      field.includes('Description') ? 'sm:col-span-2' : undefined
                    }
                  >
                    <label className="block font-medium mb-1">{field}</label>
                    <input
                      type="text"
                      value={editPageCopy[activePageKey]?.[field] || ''}
                      onChange={(e) =>
                        setEditPageCopy((prev) => ({
                          ...prev,
                          [activePageKey]: {
                            ...prev[activePageKey],
                            [field]: e.target.value,
                          },
                        }))
                      }
                      className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. DINING VENUES */}
          {activeModule === 'diningVenues' && (
            <div className="space-y-4">
              {editDining.map((venue, idx) => (
                <div
                  key={venue.id}
                  className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#202D29]">
                      {venue.index}. {venue.name}
                    </span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={venue.visible !== false}
                        onChange={(e) =>
                          setEditDining((prev) =>
                            prev.map((v, i) =>
                              i === idx ? { ...v, visible: e.target.checked } : v
                            )
                          )
                        }
                        className="w-4 h-4 accent-[#202D29]"
                      />
                      <span>Show on Website</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={venue.name}
                      onChange={(e) =>
                        setEditDining((prev) =>
                          prev.map((v, i) => (i === idx ? { ...v, name: e.target.value } : v))
                        )
                      }
                      className="h-9 px-2.5 bg-white border border-[#202D29]/20"
                    />
                    <input
                      type="text"
                      value={venue.subtitle}
                      onChange={(e) =>
                        setEditDining((prev) =>
                          prev.map((v, i) =>
                            i === idx ? { ...v, subtitle: e.target.value } : v
                          )
                        )
                      }
                      className="h-9 px-2.5 bg-white border border-[#202D29]/20"
                    />
                    <textarea
                      rows={2}
                      value={venue.description}
                      onChange={(e) =>
                        setEditDining((prev) =>
                          prev.map((v, i) =>
                            i === idx ? { ...v, description: e.target.value } : v
                          )
                        )
                      }
                      className="sm:col-span-2 p-2.5 bg-white border border-[#202D29]/20"
                    />
                    <select
                      value={venue.customMediaSrc || ''}
                      onChange={(e) =>
                        setEditDining((prev) =>
                          prev.map((v, i) =>
                            i === idx
                              ? { ...v, customMediaSrc: e.target.value || undefined }
                              : v
                          )
                        )
                      }
                      className="sm:col-span-2 h-9 px-2.5 bg-white border border-[#202D29]/20"
                    >
                      <option value="">Default Slot Photo ({venue.imageSlotKey || 'Text card'})</option>
                      {allGalleryAssets
                        .filter((a) => a.mediaType !== 'video')
                        .map((a) => (
                          <option key={a.id} value={a.src}>
                            Custom Photo: {a.title}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 9. FACILITIES */}
          {activeModule === 'facilities' && (
            <div className="space-y-4">
              {editFacGroups.map((grp, idx) => (
                <div
                  key={grp.index}
                  className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#202D29]">
                      {grp.index}. {grp.title}
                    </span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={grp.visible !== false}
                        onChange={(e) =>
                          setEditFacGroups((prev) =>
                            prev.map((g, i) =>
                              i === idx ? { ...g, visible: e.target.checked } : g
                            )
                          )
                        }
                        className="w-4 h-4 accent-[#202D29]"
                      />
                      <span>Visible</span>
                    </label>
                  </div>
                  <input
                    type="text"
                    value={grp.title}
                    onChange={(e) =>
                      setEditFacGroups((prev) =>
                        prev.map((g, i) => (i === idx ? { ...g, title: e.target.value } : g))
                      )
                    }
                    className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
                  />
                  <textarea
                    rows={2}
                    value={grp.summary}
                    onChange={(e) =>
                      setEditFacGroups((prev) =>
                        prev.map((g, i) => (i === idx ? { ...g, summary: e.target.value } : g))
                      )
                    }
                    className="w-full p-2 bg-white border border-[#202D29]/20"
                  />
                </div>
              ))}

              <div className="pt-2 border-t border-[#202D29]/10">
                <p className="font-semibold text-[#202D29] mb-2">Room Amenity Highlights</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {editRoomFacs.map((rf, idx) => (
                    <div key={idx} className="p-2.5 bg-[#FCFAF6] border border-[#202D29]/10 space-y-1">
                      <input
                        type="text"
                        value={rf.name}
                        onChange={(e) =>
                          setEditRoomFacs((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r))
                          )
                        }
                        className="w-full h-8 px-2 bg-white border border-[#202D29]/20 font-medium"
                      />
                      <input
                        type="text"
                        value={rf.note}
                        onChange={(e) =>
                          setEditRoomFacs((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, note: e.target.value } : r))
                          )
                        }
                        className="w-full h-8 px-2 bg-white border border-[#202D29]/20"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 10. LANDMARKS & HIGHLIGHTS */}
          {activeModule === 'landmarks_highlights' && (
            <div className="space-y-4">
              <div>
                <p className="font-semibold text-[#202D29] mb-2">Homepage Highlights Strip</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {editHighlights.map((hl, idx) => (
                    <div key={idx} className="p-3 bg-[#FCFAF6] border border-[#202D29]/10 space-y-1.5">
                      <input
                        type="text"
                        value={hl.label}
                        onChange={(e) =>
                          setEditHighlights((prev) =>
                            prev.map((h, i) => (i === idx ? { ...h, label: e.target.value } : h))
                          )
                        }
                        className="w-full h-8 px-2 bg-white border border-[#202D29]/20 font-medium"
                      />
                      <input
                        type="text"
                        value={hl.detail}
                        onChange={(e) =>
                          setEditHighlights((prev) =>
                            prev.map((h, i) => (i === idx ? { ...h, detail: e.target.value } : h))
                          )
                        }
                        className="w-full h-8 px-2 bg-white border border-[#202D29]/20"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="font-semibold text-[#202D29] mb-2">Nearby Landmarks &amp; Distances</p>
                <div className="space-y-2">
                  {editLandmarks.map((lm, idx) => (
                    <div
                      key={lm.id || idx}
                      className="p-3 bg-[#FCFAF6] border border-[#202D29]/10 grid grid-cols-1 sm:grid-cols-3 gap-2"
                    >
                      <input
                        type="text"
                        value={lm.name}
                        onChange={(e) =>
                          setEditLandmarks((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, name: e.target.value } : l))
                          )
                        }
                        className="h-8 px-2 bg-white border border-[#202D29]/20 font-medium"
                      />
                      <input
                        type="text"
                        value={lm.approximateDistance}
                        onChange={(e) =>
                          setEditLandmarks((prev) =>
                            prev.map((l, i) =>
                              i === idx ? { ...l, approximateDistance: e.target.value } : l
                            )
                          )
                        }
                        className="h-8 px-2 bg-white border border-[#202D29]/20"
                      />
                      <input
                        type="text"
                        value={lm.description}
                        onChange={(e) =>
                          setEditLandmarks((prev) =>
                            prev.map((l, i) =>
                              i === idx ? { ...l, description: e.target.value } : l
                            )
                          )
                        }
                        className="h-8 px-2 bg-white border border-[#202D29]/20"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 11. FAQS & EXTERNAL TRUST PROFILES */}
          {activeModule === 'faq_trust' && (
            <div className="space-y-5">
              <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/12 flex items-center justify-between">
                <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editSettings.trustSectionVisible !== false}
                    onChange={(e) =>
                      setEditSettings((s) => ({
                        ...s,
                        trustSectionVisible: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-[#202D29]"
                  />
                  <span>Show Verified External Review Directories Section</span>
                </label>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-[#202D29]">FAQs ({editFaqs.length})</p>
                  <button
                    type="button"
                    onClick={() =>
                      setEditFaqs((prev) => [
                        ...prev,
                        {
                          id: `faq-${Date.now()}`,
                          category: 'Booking & Policies',
                          question: 'New FAQ Question',
                          answer: 'Reception guidance...',
                          visible: true,
                        },
                      ])
                    }
                    className="px-2.5 py-1 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add FAQ</span>
                  </button>
                </div>

                {editFaqs.map((faq, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-[#FCFAF6] border border-[#202D29]/10 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={faq.visible !== false}
                          onChange={(e) =>
                            setEditFaqs((prev) =>
                              prev.map((f, i) =>
                                i === idx ? { ...f, visible: e.target.checked } : f
                              )
                            )
                          }
                          className="w-3.5 h-3.5 accent-[#202D29]"
                        />
                        <span>Visible</span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setEditFaqs((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-red-700 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      type="text"
                      value={faq.question}
                      onChange={(e) =>
                        setEditFaqs((prev) =>
                          prev.map((f, i) =>
                            i === idx ? { ...f, question: e.target.value } : f
                          )
                        )
                      }
                      className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 font-medium"
                    />
                    <textarea
                      rows={2}
                      value={faq.answer}
                      onChange={(e) =>
                        setEditFaqs((prev) =>
                          prev.map((f, i) =>
                            i === idx ? { ...f, answer: e.target.value } : f
                          )
                        )
                      }
                      className="w-full p-2 bg-white border border-[#202D29]/20"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 12. ROUTE SEO METADATA */}
          {activeModule === 'routeSeo' && (
            <div className="space-y-4">
              {Object.entries(editSeo).map(([routePath, cfg]) => (
                <div
                  key={routePath}
                  className="p-4 bg-[#FCFAF6] border border-[#202D29]/12 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-[#202D29]">{routePath}</span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(cfg.noIndex)}
                        onChange={(e) =>
                          setEditSeo((prev) => ({
                            ...prev,
                            [routePath]: { ...prev[routePath], noIndex: e.target.checked },
                          }))
                        }
                        className="w-3.5 h-3.5 accent-[#202D29]"
                      />
                      <span>noindex</span>
                    </label>
                  </div>
                  <input
                    type="text"
                    value={cfg.title}
                    onChange={(e) =>
                      setEditSeo((prev) => ({
                        ...prev,
                        [routePath]: { ...prev[routePath], title: e.target.value },
                      }))
                    }
                    className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
                  />
                  <textarea
                    rows={2}
                    value={cfg.description}
                    onChange={(e) =>
                      setEditSeo((prev) => ({
                        ...prev,
                        [routePath]: { ...prev[routePath], description: e.target.value },
                      }))
                    }
                    className="w-full p-2 bg-white border border-[#202D29]/20"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
