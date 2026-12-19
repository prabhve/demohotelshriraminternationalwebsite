import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  History,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Undo2,
  X,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { CMS_NAV_ITEMS, type CmsPageSlug } from '../../utils/adminRoutes';
import type { RolePermissions } from '../../utils/rbac';
import type {
  AboutCopyContent,
  AccommodationContent,
  BanquetCopyContent,
  BanquetFeatureItem,
  CmsRevisionRecord,
  ContactCopyContent,
  DiningContent,
  DiningVenueItem,
  EditableSeoMap,
  EditableSiteSettings,
  ExternalTrustProfileItem,
  FacilityGroupItem,
  FaqItem,
  FaqPageConfig,
  GalleryPageConfig,
  HeroSlideshowConfig,
  HomeCopyContent,
  HomeSectionConfig,
  LandmarkItem,
  LocationContent,
  PageCopyMap,
  QuickHighlightItem,
  RoomFacilityItem,
  StayPurposeItem,
  TrustSectionConfig,
} from '../../types/admin';
import {
  AboutCmsEditor,
  BanquetCmsEditor,
  HomeCmsEditor,
} from './cms/HomeAboutBanquetEditors';
import {
  AccommodationCmsEditor,
  DiningCmsEditor,
  FacilitiesCmsEditor,
  VenueCmsEditor,
} from './cms/RoomsDiningFacilitiesEditors';
import {
  ContactCmsEditor,
  FaqCmsEditor,
  GalleryCmsEditor,
  GlobalSettingsCmsEditor,
  LocationCmsEditor,
  ReviewsTrustCmsEditor,
  SeoCmsEditor,
} from './cms/PagesTrustSeoEditors';

interface CmsEditorTabProps {
  permissions: RolePermissions;
  activePageSlug?: CmsPageSlug;
  onSelectPageSlug?: (slug: CmsPageSlug) => void;
}

export const CMS_PAGE_SECTION_KEYS: Record<CmsPageSlug, string[]> = {
  settings: [],
  home: ['heroSlideshow', 'homeCopy', 'homeSections', 'quickHighlights'],
  about: ['aboutCopy'],
  accommodation: ['pageCopy', 'accommodationContent', 'roomFacilities', 'stayPurposes'],
  dining: ['pageCopy', 'diningContent', 'diningVenues'],
  'platinum-cafe': ['diningVenues'],
  'hills-bar-lounge': ['diningVenues'],
  facilities: ['pageCopy', 'facilityGroups'],
  banquet: ['banquetCopy', 'banquetFeatures'],
  gallery: ['pageCopy', 'galleryConfig'],
  location: ['pageCopy', 'locationContent', 'nearbyLandmarks'],
  contact: ['pageCopy', 'contactContent'],
  faq: ['pageCopy', 'faqConfig', 'faqItems'],
  'reviews-trust': ['trustConfig', 'externalTrustProfiles'],
  seo: ['routeSeo'],
};

const PUBLIC_PREVIEW_ROUTE: Record<CmsPageSlug, string> = {
  settings: '/',
  home: '/',
  about: '/about',
  accommodation: '/accommodation',
  dining: '/dining',
  'platinum-cafe': '/dining',
  'hills-bar-lounge': '/dining',
  facilities: '/facilities',
  banquet: '/banquet',
  gallery: '/gallery',
  location: '/location',
  contact: '/contact',
  faq: '/faq',
  'reviews-trust': '/',
  seo: '/',
};

export function validateCmsPublishPayload(params: {
  slug: CmsPageSlug;
  editSettings: EditableSiteSettings;
  editHomeCopy: HomeCopyContent;
  editSlideshow: HeroSlideshowConfig;
  editAboutCopy: AboutCopyContent;
  editBanquetCopy: BanquetCopyContent;
  editLocation: LocationContent;
  editFaqs: FaqItem[];
  editSeo: EditableSeoMap;
}): string[] {
  const errors: string[] = [];
  const {
    slug,
    editSettings,
    editHomeCopy,
    editSlideshow,
    editAboutCopy,
    editBanquetCopy,
    editLocation,
    editFaqs,
    editSeo,
  } = params;

  if (slug === 'settings' || slug === 'contact') {
    if (!editSettings.name?.trim() || editSettings.name.trim().length < 2) {
      errors.push('Property name must be at least 2 characters.');
    }
    if (!editSettings.mobileDisplay?.trim() || editSettings.mobileDisplay.replace(/[^\d]/g, '').length < 10) {
      errors.push('Mobile display number must include at least 10 digits.');
    }
    if (!editSettings.email?.trim() || !editSettings.email.includes('@')) {
      errors.push('Valid contact email address is required.');
    }
  }

  if (slug === 'home') {
    if (!editHomeCopy.heroHeadline?.trim()) {
      errors.push('Homepage Hero Headline cannot be empty.');
    }
    const visibleSlides = editSlideshow.slides.filter((s) => s.visible !== false);
    if (visibleSlides.length === 0) {
      errors.push('At least 1 visible slide is required in Hero Slideshow.');
    }
    if (visibleSlides.some((s) => !s.src?.trim())) {
      errors.push('Every visible Hero Slide must have a valid media source.');
    }
  }

  if (slug === 'about') {
    if (!editAboutCopy.headerTitle?.trim() || !editAboutCopy.overviewHeadline?.trim()) {
      errors.push('About page header title and overview headline are required.');
    }
  }

  if (slug === 'banquet') {
    if (!editBanquetCopy.headerTitle?.trim() || !editBanquetCopy.sectionHeadline?.trim()) {
      errors.push('Banquet page title and section headline are required.');
    }
  }

  if (slug === 'location') {
    if (!Number.isFinite(editLocation.lat) || !Number.isFinite(editLocation.lng)) {
      errors.push('Valid numeric GPS latitude and longitude are required.');
    }
    if (!editLocation.displayAddress?.trim()) {
      errors.push('Location display address cannot be empty.');
    }
  }

  if (slug === 'faq') {
    const emptyFaq = editFaqs.find((f) => !f.question.trim() || !f.answer.trim());
    if (emptyFaq) {
      errors.push('All FAQ entries must have both a question and an answer.');
    }
  }

  if (slug === 'seo') {
    const missingSeo = Object.values(editSeo).find((s) => !s.title?.trim() || !s.description?.trim());
    if (missingSeo) {
      errors.push(`SEO title and meta description are required for route "${missingSeo.path}".`);
    }
  }

  return errors;
}

export function CmsEditorTab({
  permissions,
  activePageSlug,
  onSelectPageSlug,
}: CmsEditorTabProps) {
  const {
    settings,
    heroSlideshow,
    homeSections,
    homeCopy,
    aboutCopy,
    banquetCopy,
    banquetFeatures,
    accommodationContent,
    diningContent,
    galleryConfig,
    locationContent,
    contactContent,
    faqConfig,
    trustConfig,
    pageCopy,
    diningVenues,
    facilityGroups,
    roomFacilities,
    stayPurposes,
    nearbyLandmarks,
    quickHighlights,
    faqItems,
    externalTrustProfiles,
    routeSeo,
    allGalleryAssets,
    draftSectionKeys,
    cmsMeta,
    settingsMeta,
    revisions,
    isPreviewMode,
    setPreviewMode,
    saveSiteSettings,
    saveCmsSection,
    saveDraftSection,
    discardDraftSection,
    publishAllDrafts,
    rollbackToRevision,
    loadRevisionIntoDraft,
    saveGalleryAsset,
    reorderGalleryAssets,
    firebaseUser,
  } = useSiteContent();

  const [selectedSlug, setSelectedSlug] = useState<CmsPageSlug>(activePageSlug || 'settings');
  const [showRevisions, setShowRevisions] = useState(false);
  const [revisionScope, setRevisionScope] = useState<'page' | 'all'>('page');

  // Local editable drafts synchronized with context
  const [editSettings, setEditSettings] = useState<EditableSiteSettings>(settings);
  const [editSlideshow, setEditSlideshow] = useState<HeroSlideshowConfig>(heroSlideshow);
  const [editSections, setEditSections] = useState<HomeSectionConfig[]>(homeSections);
  const [editHomeCopy, setEditHomeCopy] = useState<HomeCopyContent>(homeCopy);
  const [editAboutCopy, setEditAboutCopy] = useState<AboutCopyContent>(aboutCopy);
  const [editBanquetCopy, setEditBanquetCopy] = useState<BanquetCopyContent>(banquetCopy);
  const [editBanquetFeatures, setEditBanquetFeatures] =
    useState<BanquetFeatureItem[]>(banquetFeatures);
  const [editAccommodation, setEditAccommodation] =
    useState<AccommodationContent>(accommodationContent);
  const [editDiningContent, setEditDiningContent] = useState<DiningContent>(diningContent);
  const [editGalleryConfig, setEditGalleryConfig] =
    useState<GalleryPageConfig>(galleryConfig);
  const [editLocation, setEditLocation] = useState<LocationContent>(locationContent);
  const [editContact, setEditContact] = useState<ContactCopyContent>(contactContent);
  const [editFaqConfig, setEditFaqConfig] = useState<FaqPageConfig>(faqConfig);
  const [editTrustConfig, setEditTrustConfig] = useState<TrustSectionConfig>(trustConfig);
  const [editPageCopy, setEditPageCopy] = useState<PageCopyMap>(pageCopy);
  const [editDining, setEditDining] = useState<DiningVenueItem[]>(diningVenues);
  const [editFacGroups, setEditFacGroups] = useState<FacilityGroupItem[]>(facilityGroups);
  const [editRoomFacs, setEditRoomFacs] = useState<RoomFacilityItem[]>(roomFacilities);
  const [editStayPurposes, setEditStayPurposes] = useState<StayPurposeItem[]>(stayPurposes);
  const [editLandmarks, setEditLandmarks] = useState<LandmarkItem[]>(nearbyLandmarks);
  const [editHighlights, setEditHighlights] = useState<QuickHighlightItem[]>(quickHighlights);
  const [editFaqs, setEditFaqs] = useState<FaqItem[]>(faqItems);
  const [editTrustProfiles, setEditTrustProfiles] =
    useState<ExternalTrustProfileItem[]>(externalTrustProfiles);
  const [editSeo, setEditSeo] = useState<EditableSeoMap>(routeSeo);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Modals for publish confirmation & unsaved changes warning
  const [pendingSwitchSlug, setPendingSwitchSlug] = useState<CmsPageSlug | null>(null);
  const [publishConfirmMode, setPublishConfirmMode] = useState<'single' | 'all' | null>(null);
  const [publishNote, setPublishNote] = useState('');

  useEffect(() => {
    if (activePageSlug) {
      setSelectedSlug(activePageSlug);
    }
  }, [activePageSlug]);

  const resetLocalEditsToSynced = useCallback(() => {
    setEditSettings(settings);
    setEditSlideshow(heroSlideshow);
    setEditSections(homeSections);
    setEditHomeCopy(homeCopy);
    setEditAboutCopy(aboutCopy);
    setEditBanquetCopy(banquetCopy);
    setEditBanquetFeatures(banquetFeatures);
    setEditAccommodation(accommodationContent);
    setEditDiningContent(diningContent);
    setEditGalleryConfig(galleryConfig);
    setEditLocation(locationContent);
    setEditContact(contactContent);
    setEditFaqConfig(faqConfig);
    setEditTrustConfig(trustConfig);
    setEditPageCopy(pageCopy);
    setEditDining(diningVenues);
    setEditFacGroups(facilityGroups);
    setEditRoomFacs(roomFacilities);
    setEditStayPurposes(stayPurposes);
    setEditLandmarks(nearbyLandmarks);
    setEditHighlights(quickHighlights);
    setEditFaqs(faqItems);
    setEditTrustProfiles(externalTrustProfiles);
    setEditSeo(routeSeo);
  }, [
    aboutCopy,
    accommodationContent,
    banquetCopy,
    banquetFeatures,
    contactContent,
    diningContent,
    diningVenues,
    externalTrustProfiles,
    facilityGroups,
    faqConfig,
    faqItems,
    galleryConfig,
    heroSlideshow,
    homeCopy,
    homeSections,
    locationContent,
    nearbyLandmarks,
    pageCopy,
    quickHighlights,
    roomFacilities,
    routeSeo,
    settings,
    stayPurposes,
    trustConfig,
  ]);

  useEffect(() => setEditSettings(settings), [settings]);
  useEffect(() => setEditSlideshow(heroSlideshow), [heroSlideshow]);
  useEffect(() => setEditSections(homeSections), [homeSections]);
  useEffect(() => setEditHomeCopy(homeCopy), [homeCopy]);
  useEffect(() => setEditAboutCopy(aboutCopy), [aboutCopy]);
  useEffect(() => setEditBanquetCopy(banquetCopy), [banquetCopy]);
  useEffect(() => setEditBanquetFeatures(banquetFeatures), [banquetFeatures]);
  useEffect(() => setEditAccommodation(accommodationContent), [accommodationContent]);
  useEffect(() => setEditDiningContent(diningContent), [diningContent]);
  useEffect(() => setEditGalleryConfig(galleryConfig), [galleryConfig]);
  useEffect(() => setEditLocation(locationContent), [locationContent]);
  useEffect(() => setEditContact(contactContent), [contactContent]);
  useEffect(() => setEditFaqConfig(faqConfig), [faqConfig]);
  useEffect(() => setEditTrustConfig(trustConfig), [trustConfig]);
  useEffect(() => setEditPageCopy(pageCopy), [pageCopy]);
  useEffect(() => setEditDining(diningVenues), [diningVenues]);
  useEffect(() => setEditFacGroups(facilityGroups), [facilityGroups]);
  useEffect(() => setEditRoomFacs(roomFacilities), [roomFacilities]);
  useEffect(() => setEditStayPurposes(stayPurposes), [stayPurposes]);
  useEffect(() => setEditLandmarks(nearbyLandmarks), [nearbyLandmarks]);
  useEffect(() => setEditHighlights(quickHighlights), [quickHighlights]);
  useEffect(() => setEditFaqs(faqItems), [faqItems]);
  useEffect(() => setEditTrustProfiles(externalTrustProfiles), [externalTrustProfiles]);
  useEffect(() => setEditSeo(routeSeo), [routeSeo]);

  const hasUnsavedChanges = useMemo(() => {
    switch (selectedSlug) {
      case 'settings':
        return JSON.stringify(editSettings) !== JSON.stringify(settings);
      case 'home':
        return (
          JSON.stringify(editHomeCopy) !== JSON.stringify(homeCopy) ||
          JSON.stringify(editSlideshow) !== JSON.stringify(heroSlideshow) ||
          JSON.stringify(editSections) !== JSON.stringify(homeSections) ||
          JSON.stringify(editHighlights) !== JSON.stringify(quickHighlights)
        );
      case 'about':
        return JSON.stringify(editAboutCopy) !== JSON.stringify(aboutCopy);
      case 'accommodation':
        return (
          JSON.stringify(editPageCopy.accommodation) !== JSON.stringify(pageCopy.accommodation) ||
          JSON.stringify(editAccommodation) !== JSON.stringify(accommodationContent) ||
          JSON.stringify(editRoomFacs) !== JSON.stringify(roomFacilities) ||
          JSON.stringify(editStayPurposes) !== JSON.stringify(stayPurposes)
        );
      case 'dining':
        return (
          JSON.stringify(editPageCopy.dining) !== JSON.stringify(pageCopy.dining) ||
          JSON.stringify(editDiningContent) !== JSON.stringify(diningContent) ||
          JSON.stringify(editDining) !== JSON.stringify(diningVenues)
        );
      case 'platinum-cafe':
      case 'hills-bar-lounge':
        return JSON.stringify(editDining) !== JSON.stringify(diningVenues);
      case 'facilities':
        return (
          JSON.stringify(editPageCopy.facilities) !== JSON.stringify(pageCopy.facilities) ||
          JSON.stringify(editFacGroups) !== JSON.stringify(facilityGroups)
        );
      case 'banquet':
        return (
          JSON.stringify(editBanquetCopy) !== JSON.stringify(banquetCopy) ||
          JSON.stringify(editBanquetFeatures) !== JSON.stringify(banquetFeatures)
        );
      case 'gallery':
        return (
          JSON.stringify(editPageCopy.gallery) !== JSON.stringify(pageCopy.gallery) ||
          JSON.stringify(editGalleryConfig) !== JSON.stringify(galleryConfig)
        );
      case 'location':
        return (
          JSON.stringify(editPageCopy.location) !== JSON.stringify(pageCopy.location) ||
          JSON.stringify(editLocation) !== JSON.stringify(locationContent) ||
          JSON.stringify(editLandmarks) !== JSON.stringify(nearbyLandmarks)
        );
      case 'contact':
        return (
          JSON.stringify(editPageCopy.contact) !== JSON.stringify(pageCopy.contact) ||
          JSON.stringify(editContact) !== JSON.stringify(contactContent) ||
          JSON.stringify(editSettings) !== JSON.stringify(settings)
        );
      case 'faq':
        return (
          JSON.stringify(editPageCopy.faq) !== JSON.stringify(pageCopy.faq) ||
          JSON.stringify(editFaqConfig) !== JSON.stringify(faqConfig) ||
          JSON.stringify(editFaqs) !== JSON.stringify(faqItems)
        );
      case 'reviews-trust':
        return (
          JSON.stringify(editTrustConfig) !== JSON.stringify(trustConfig) ||
          JSON.stringify(editTrustProfiles) !== JSON.stringify(externalTrustProfiles)
        );
      case 'seo':
        return JSON.stringify(editSeo) !== JSON.stringify(routeSeo);
      default:
        return false;
    }
  }, [
    aboutCopy,
    accommodationContent,
    banquetCopy,
    banquetFeatures,
    contactContent,
    diningContent,
    diningVenues,
    editAboutCopy,
    editAccommodation,
    editBanquetCopy,
    editBanquetFeatures,
    editContact,
    editDining,
    editDiningContent,
    editFacGroups,
    editFaqConfig,
    editFaqs,
    editGalleryConfig,
    editHighlights,
    editHomeCopy,
    editLandmarks,
    editLocation,
    editPageCopy,
    editRoomFacs,
    editSections,
    editSeo,
    editSettings,
    editSlideshow,
    editStayPurposes,
    editTrustConfig,
    editTrustProfiles,
    externalTrustProfiles,
    facilityGroups,
    faqConfig,
    faqItems,
    galleryConfig,
    heroSlideshow,
    homeCopy,
    homeSections,
    locationContent,
    nearbyLandmarks,
    pageCopy,
    quickHighlights,
    roomFacilities,
    routeSeo,
    selectedSlug,
    settings,
    stayPurposes,
    trustConfig,
  ]);

  // Browser navigation guard when local CMS changes are unsaved
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedChanges]);

  // Escape key closes open workflow modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingSwitchSlug(null);
        setPublishConfirmMode(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const commitPageSelect = (slug: CmsPageSlug) => {
    setSelectedSlug(slug);
    onSelectPageSlug?.(slug);
    setNotice('');
    setErrorMsg('');
  };

  const handleSelectPage = (slug: CmsPageSlug) => {
    if (slug === selectedSlug) return;
    if (hasUnsavedChanges) {
      setPendingSwitchSlug(slug);
      return;
    }
    commitPageSelect(slug);
  };

  const currentSectionKeys = useMemo(
    () => CMS_PAGE_SECTION_KEYS[selectedSlug] || [],
    [selectedSlug]
  );
  const activeDraftKeysForPage = useMemo(
    () => currentSectionKeys.filter((k) => draftSectionKeys.includes(k)),
    [currentSectionKeys, draftSectionKeys]
  );

  // Page-level metadata summary
  const activePageMeta = useMemo(() => {
    if (selectedSlug === 'settings') {
      return {
        version: 0,
        publishedAt: settingsMeta.updatedAt,
        publishedBy: settingsMeta.updatedBy,
        draftUpdatedAt: undefined,
        draftUpdatedBy: undefined,
      };
    }
    let maxVer = 0;
    let latestPubAt: string | undefined;
    let latestPubBy: string | undefined;
    let latestDraftAt: string | undefined;
    let latestDraftBy: string | undefined;

    for (const key of currentSectionKeys) {
      const m = cmsMeta[key];
      if (!m) continue;
      if (m.version > maxVer) maxVer = m.version;
      if (m.publishedAt && (!latestPubAt || m.publishedAt > latestPubAt)) {
        latestPubAt = m.publishedAt;
        latestPubBy = m.publishedBy;
      }
      if (m.draftUpdatedAt && (!latestDraftAt || m.draftUpdatedAt > latestDraftAt)) {
        latestDraftAt = m.draftUpdatedAt;
        latestDraftBy = m.draftUpdatedBy;
      }
    }
    return {
      version: maxVer,
      publishedAt: latestPubAt,
      publishedBy: latestPubBy,
      draftUpdatedAt: latestDraftAt,
      draftUpdatedBy: latestDraftBy,
    };
  }, [cmsMeta, currentSectionKeys, selectedSlug, settingsMeta]);

  const validationErrors = useMemo(
    () =>
      validateCmsPublishPayload({
        slug: selectedSlug,
        editSettings,
        editHomeCopy,
        editSlideshow,
        editAboutCopy,
        editBanquetCopy,
        editLocation,
        editFaqs,
        editSeo,
      }),
    [
      editAboutCopy,
      editBanquetCopy,
      editFaqs,
      editHomeCopy,
      editLocation,
      editSeo,
      editSettings,
      editSlideshow,
      selectedSlug,
    ]
  );

  const runAction = async (mode: 'draft' | 'publish', noteText?: string) => {
    setErrorMsg('');
    setNotice('');

    if (mode === 'publish' && !permissions.canPublishCms) {
      setErrorMsg('Your staff role does not have live publishing permissions.');
      return;
    }

    if (mode === 'publish' && validationErrors.length > 0) {
      setErrorMsg(validationErrors[0]);
      return;
    }

    setSaving(true);
    try {
      if (selectedSlug === 'settings') {
        await saveSiteSettings(editSettings);
        setNotice('Saved and published Global Hotel Settings.');
        return;
      }

      const saveFn =
        mode === 'draft'
          ? saveDraftSection
          : <T,>(k: string, p: T) =>
              saveCmsSection(k, p, noteText?.trim() ? { note: noteText.trim() } : undefined);

      if (selectedSlug === 'home') {
        await saveFn('heroSlideshow', editSlideshow);
        await saveFn('homeCopy', editHomeCopy);
        await saveFn('homeSections', editSections);
        await saveFn('quickHighlights', editHighlights);
      } else if (selectedSlug === 'about') {
        await saveFn('aboutCopy', editAboutCopy);
      } else if (selectedSlug === 'accommodation') {
        await saveFn('pageCopy', {
          ...pageCopy,
          accommodation: editPageCopy.accommodation,
        });
        await saveFn('accommodationContent', editAccommodation);
        await saveFn('roomFacilities', editRoomFacs);
        await saveFn('stayPurposes', editStayPurposes);
      } else if (selectedSlug === 'dining') {
        await saveFn('pageCopy', {
          ...pageCopy,
          dining: editPageCopy.dining,
        });
        await saveFn('diningContent', editDiningContent);
        await saveFn('diningVenues', editDining);
      } else if (selectedSlug === 'platinum-cafe' || selectedSlug === 'hills-bar-lounge') {
        await saveFn('diningVenues', editDining);
      } else if (selectedSlug === 'facilities') {
        await saveFn('pageCopy', {
          ...pageCopy,
          facilities: editPageCopy.facilities,
        });
        await saveFn('facilityGroups', editFacGroups);
      } else if (selectedSlug === 'banquet') {
        await saveFn('banquetCopy', editBanquetCopy);
        await saveFn('banquetFeatures', editBanquetFeatures);
      } else if (selectedSlug === 'gallery') {
        await saveFn('pageCopy', {
          ...pageCopy,
          gallery: editPageCopy.gallery,
        });
        await saveFn('galleryConfig', editGalleryConfig);
      } else if (selectedSlug === 'location') {
        await saveFn('pageCopy', {
          ...pageCopy,
          location: editPageCopy.location,
        });
        await saveFn('locationContent', editLocation);
        await saveFn('nearbyLandmarks', editLandmarks);
      } else if (selectedSlug === 'contact') {
        await saveFn('pageCopy', {
          ...pageCopy,
          contact: editPageCopy.contact,
        });
        await saveFn('contactContent', editContact);
        if (mode === 'publish' && permissions.canManageSettings) {
          await saveSiteSettings(editSettings);
        }
      } else if (selectedSlug === 'faq') {
        await saveFn('pageCopy', {
          ...pageCopy,
          faq: editPageCopy.faq,
        });
        await saveFn('faqConfig', editFaqConfig);
        await saveFn('faqItems', editFaqs);
      } else if (selectedSlug === 'reviews-trust') {
        await saveFn('trustConfig', editTrustConfig);
        await saveFn('externalTrustProfiles', editTrustProfiles);
        if (mode === 'publish' && permissions.canManageSettings) {
          await saveSiteSettings({
            ...editSettings,
            trustSectionVisible: editTrustConfig.visible,
            googleMapsRating: editTrustConfig.googleMapsRating,
            googleMapsReviewsLabel: editTrustConfig.googleMapsReviewsLabel,
            justdialRating: editTrustConfig.justdialRating,
          });
        }
      } else if (selectedSlug === 'seo') {
        await saveFn('routeSeo', editSeo);
      }

      setNotice(
        mode === 'draft'
          ? 'Saved unpublished draft to Firestore. Enable Draft Preview to review before going live.'
          : 'Published changes live to the website and recorded a rollback revision.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'CMS save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleDiscardCurrentDrafts = async () => {
    if (activeDraftKeysForPage.length === 0) return;
    setErrorMsg('');
    setSaving(true);
    try {
      for (const key of activeDraftKeysForPage) {
        await discardDraftSection(key);
      }
      setNotice(`Discarded ${activeDraftKeysForPage.length} unpublished cloud draft(s).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to discard draft.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmPublish = async () => {
    if (publishConfirmMode === 'all') {
      setErrorMsg('');
      setSaving(true);
      try {
        const res = await publishAllDrafts(
          publishNote.trim() || 'Published all pending CMS drafts'
        );
        setNotice(`Published ${res.count} pending draft section(s) live.`);
        setPublishConfirmMode(null);
        setPublishNote('');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Batch publish failed.');
      } finally {
        setSaving(false);
      }
      return;
    }

    if (publishConfirmMode === 'single') {
      await runAction('publish', publishNote);
      setPublishConfirmMode(null);
      setPublishNote('');
    }
  };

  const handleRollback = async (rev: CmsRevisionRecord) => {
    setErrorMsg('');
    setSaving(true);
    try {
      await rollbackToRevision(rev);
      setNotice(`Restored live website section "${rev.sectionKey}" to revision v${rev.version}.`);
      setShowRevisions(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Rollback failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadRevisionToDraft = async (rev: CmsRevisionRecord) => {
    setErrorMsg('');
    setSaving(true);
    try {
      await loadRevisionIntoDraft(rev);
      setPreviewMode(true);
      setNotice(
        `Loaded revision v${rev.version} of "${rev.sectionKey}" into Drafts with Draft Preview ON.`
      );
      setShowRevisions(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load revision into draft.');
    } finally {
      setSaving(false);
    }
  };

  const filteredRevisions = useMemo(() => {
    if (revisionScope === 'all') return revisions;
    if (currentSectionKeys.length === 0) return revisions;
    return revisions.filter((r) => currentSectionKeys.includes(r.sectionKey));
  }, [currentSectionKeys, revisionScope, revisions]);

  const activeNavMeta =
    CMS_NAV_ITEMS.find((item) => item.slug === selectedSlug) || CMS_NAV_ITEMS[0];
  const publicPreviewUrl = `${PUBLIC_PREVIEW_ROUTE[selectedSlug]}${
    isPreviewMode ? '?preview=draft' : ''
  }`;

  return (
    <div className="space-y-5">
      {!firebaseUser && (
        <div className="p-3 bg-amber-50 border border-amber-200 text-xs text-amber-950">
          Connect Google Cloud Auth above to save CMS drafts, preview unpublished edits, or publish
          live updates to Firestore.
        </div>
      )}

      {/* Top Workflow Bar */}
      <div className="bg-white border border-[#202D29]/12 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-[#202D29] tabular-nums">
            Pending Cloud Drafts: {draftSectionKeys.length}
          </span>
          {draftSectionKeys.length > 0 && permissions.canPublishCms && (
            <button
              type="button"
              onClick={() => {
                setPublishNote('');
                setPublishConfirmMode('all');
              }}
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
                ? 'bg-amber-100 border-amber-400 text-amber-950 font-medium'
                : 'border-[#202D29]/20 text-[#202D29]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{isPreviewMode ? 'Draft Preview ON' : 'Enable Draft Preview'}</span>
          </button>
          <a
            href={publicPreviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 border border-[#202D29]/20 text-xs text-[#202D29] hover:border-[#A88A5C] inline-flex items-center gap-1"
          >
            <span>{isPreviewMode ? 'Open Draft Preview' : 'View Live Page'}</span>
            <ExternalLink className="w-3 h-3" />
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
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Revisions History Drawer */}
      {showRevisions && (
        <div className="bg-white border border-[#202D29]/15 p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#202D29]/10 pb-2">
            <div>
              <h3 className="font-display text-base text-[#202D29]">
                CMS Revision History &amp; Rollback
              </h3>
              <p className="text-[11px] text-[#6F7D70]">
                Load any prior revision into Draft Preview first or restore it directly live.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex border border-[#202D29]/20">
                <button
                  type="button"
                  onClick={() => setRevisionScope('page')}
                  className={`px-2.5 py-1 text-[11px] cursor-pointer ${
                    revisionScope === 'page'
                      ? 'bg-[#202D29] text-[#FCFAF6]'
                      : 'bg-white text-[#242724]'
                  }`}
                >
                  Current Page
                </button>
                <button
                  type="button"
                  onClick={() => setRevisionScope('all')}
                  className={`px-2.5 py-1 text-[11px] cursor-pointer ${
                    revisionScope === 'all'
                      ? 'bg-[#202D29] text-[#FCFAF6]'
                      : 'bg-white text-[#242724]'
                  }`}
                >
                  All Sections ({revisions.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowRevisions(false)}
                className="px-2 py-1 text-xs text-[#6F7D70] hover:text-[#202D29] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
          {filteredRevisions.length === 0 ? (
            <p className="text-[#6F7D70]">
              No revisions found for this filter yet. Publish a CMS update to record a snapshot.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-[#202D29]/10">
              {filteredRevisions.slice(0, 40).map((rev) => (
                <div
                  key={rev.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-medium text-[#202D29]">
                      {rev.sectionKey} · v{rev.version}
                    </p>
                    <p className="text-[11px] text-[#6F7D70] tabular-nums">
                      {rev.publishedBy} · {new Date(rev.publishedAt).toLocaleString()}
                      {rev.note ? ` · ${rev.note}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleLoadRevisionToDraft(rev)}
                      disabled={saving}
                      className="px-2.5 py-1 border border-[#202D29]/20 hover:border-[#A88A5C] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Load Draft</span>
                    </button>
                    {permissions.canPublishCms && (
                      <button
                        type="button"
                        onClick={() => void handleRollback(rev)}
                        disabled={saving}
                        className="px-2.5 py-1 bg-[#202D29] text-[#FCFAF6] hover:bg-[#2F413B] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore Live</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Split Workspace: 15 Dedicated Page Selectors + Active Page Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-3 bg-white border border-[#202D29]/12 p-2 space-y-1">
          {CMS_NAV_ITEMS.map((item) => {
            const keys = CMS_PAGE_SECTION_KEYS[item.slug] || [];
            const hasDraft = keys.some((k) => draftSectionKeys.includes(k));
            const active = selectedSlug === item.slug;
            return (
              <button
                key={item.slug}
                type="button"
                onClick={() => handleSelectPage(item.slug)}
                className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center justify-between gap-2 cursor-pointer ${
                  active
                    ? 'bg-[#202D29] text-[#FCFAF6]'
                    : 'text-[#242724] hover:bg-[#F6F4EF]'
                }`}
              >
                <span className="truncate">{item.label}</span>
                <span className="flex items-center gap-1 shrink-0">
                  {active && hasUnsavedChanges && (
                    <span
                      title="Unsaved local edits"
                      className="w-2 h-2 rounded-full bg-amber-400 inline-block"
                    />
                  )}
                  {hasDraft && (
                    <span className="px-1.5 py-0.5 bg-amber-400 text-[#202D29] text-[9px] font-semibold">
                      DRAFT
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </aside>

        <div className="lg:col-span-9 bg-white border border-[#202D29]/12 p-4 sm:p-5 space-y-5 text-xs">
          {/* Header + Actions */}
          <div className="space-y-3 pb-3 border-b border-[#202D29]/10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-xl text-[#202D29]">
                    {activeNavMeta.label} Editor
                  </h2>
                  {activePageMeta.version > 0 && (
                    <span className="px-2 py-0.5 bg-[#F2EEE5] border border-[#202D29]/15 text-[11px] font-mono text-[#202D29]">
                      v{activePageMeta.version}
                    </span>
                  )}
                  {hasUnsavedChanges && (
                    <span className="px-2 py-0.5 bg-amber-100 border border-amber-300 text-[10px] font-semibold text-amber-950">
                      UNSAVED LOCAL EDITS
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#6F7D70] font-mono">{activeNavMeta.path}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {hasUnsavedChanges && (
                  <button
                    type="button"
                    onClick={() => {
                      resetLocalEditsToSynced();
                      setNotice('Reverted local unsaved edits.');
                    }}
                    disabled={saving}
                    className="px-3 h-9 border border-[#202D29]/25 text-[#525852] hover:text-[#202D29] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel Edits</span>
                  </button>
                )}
                {activeDraftKeysForPage.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleDiscardCurrentDrafts()}
                    disabled={saving}
                    className="px-3 h-9 border border-red-300 text-red-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Discard Draft</span>
                  </button>
                )}
                {selectedSlug !== 'settings' && (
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
                {permissions.canPublishCms && (
                  <button
                    type="button"
                    onClick={() => {
                      if (validationErrors.length > 0) {
                        setErrorMsg(validationErrors[0]);
                        return;
                      }
                      setPublishNote('');
                      setPublishConfirmMode('single');
                    }}
                    disabled={saving}
                    className="px-4 h-9 bg-[#202D29] text-[#FCFAF6] font-medium hover:bg-[#2F413B] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving...' : 'Publish Live'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Publishing & Version Metadata Strip */}
            <div className="p-2.5 bg-[#FCFAF6] border border-[#202D29]/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#525852]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#8C7046]" />
                  <strong>Live Status:</strong>{' '}
                  {activeDraftKeysForPage.length > 0 ? (
                    <span className="text-amber-800 font-medium">
                      Pending Draft ({activeDraftKeysForPage.join(', ')})
                    </span>
                  ) : (
                    <span className="text-emerald-800 font-medium">Live &amp; Synchronized</span>
                  )}
                </span>
                {activePageMeta.publishedAt && (
                  <span className="tabular-nums">
                    Published: {new Date(activePageMeta.publishedAt).toLocaleString()}
                    {activePageMeta.publishedBy ? ` (${activePageMeta.publishedBy})` : ''}
                  </span>
                )}
                {activePageMeta.draftUpdatedAt && (
                  <span className="tabular-nums text-amber-900">
                    Draft Saved: {new Date(activePageMeta.draftUpdatedAt).toLocaleString()}
                    {activePageMeta.draftUpdatedBy ? ` (${activePageMeta.draftUpdatedBy})` : ''}
                  </span>
                )}
              </div>
              {validationErrors.length > 0 && (
                <span className="text-red-700 font-medium">
                  {validationErrors.length} validation issue(s)
                </span>
              )}
            </div>
          </div>

          {selectedSlug === 'settings' && (
            <GlobalSettingsCmsEditor
              settings={editSettings}
              onChangeSettings={setEditSettings}
              canManageSettings={permissions.canManageSettings}
            />
          )}

          {selectedSlug === 'home' && (
            <HomeCmsEditor
              homeCopy={editHomeCopy}
              onChangeHomeCopy={setEditHomeCopy}
              slideshow={editSlideshow}
              onChangeSlideshow={setEditSlideshow}
              sections={editSections}
              onChangeSections={setEditSections}
              highlights={editHighlights}
              onChangeHighlights={setEditHighlights}
              assets={allGalleryAssets}
            />
          )}

          {selectedSlug === 'about' && (
            <AboutCmsEditor
              aboutCopy={editAboutCopy}
              onChangeAboutCopy={setEditAboutCopy}
              assets={allGalleryAssets}
            />
          )}

          {selectedSlug === 'accommodation' && (
            <AccommodationCmsEditor
              pageCopy={editPageCopy.accommodation}
              onChangePageCopy={(next) =>
                setEditPageCopy((prev) => ({ ...prev, accommodation: next }))
              }
              accommodation={editAccommodation}
              onChangeAccommodation={setEditAccommodation}
              roomFacilities={editRoomFacs}
              onChangeRoomFacilities={setEditRoomFacs}
              stayPurposes={editStayPurposes}
              onChangeStayPurposes={setEditStayPurposes}
              assets={allGalleryAssets}
            />
          )}

          {selectedSlug === 'dining' && (
            <DiningCmsEditor
              pageCopy={editPageCopy.dining}
              onChangePageCopy={(next) =>
                setEditPageCopy((prev) => ({ ...prev, dining: next }))
              }
              diningContent={editDiningContent}
              onChangeDiningContent={setEditDiningContent}
              diningVenues={editDining}
              onChangeDiningVenues={setEditDining}
              assets={allGalleryAssets}
            />
          )}

          {selectedSlug === 'platinum-cafe' && (
            <VenueCmsEditor
              venueId="platinum-cafe"
              diningVenues={editDining}
              onChangeDiningVenues={setEditDining}
              assets={allGalleryAssets}
            />
          )}

          {selectedSlug === 'hills-bar-lounge' && (
            <VenueCmsEditor
              venueId="hills-bar-lounge"
              diningVenues={editDining}
              onChangeDiningVenues={setEditDining}
              assets={allGalleryAssets}
            />
          )}

          {selectedSlug === 'facilities' && (
            <FacilitiesCmsEditor
              pageCopy={editPageCopy.facilities}
              onChangePageCopy={(next) =>
                setEditPageCopy((prev) => ({ ...prev, facilities: next }))
              }
              facilityGroups={editFacGroups}
              onChangeFacilityGroups={setEditFacGroups}
              assets={allGalleryAssets}
            />
          )}

          {selectedSlug === 'banquet' && (
            <BanquetCmsEditor
              banquetCopy={editBanquetCopy}
              onChangeBanquetCopy={setEditBanquetCopy}
              banquetFeatures={editBanquetFeatures}
              onChangeBanquetFeatures={setEditBanquetFeatures}
              assets={allGalleryAssets}
            />
          )}

          {selectedSlug === 'gallery' && (
            <GalleryCmsEditor
              pageCopy={editPageCopy.gallery}
              onChangePageCopy={(next) =>
                setEditPageCopy((prev) => ({ ...prev, gallery: next }))
              }
              galleryConfig={editGalleryConfig}
              onChangeGalleryConfig={setEditGalleryConfig}
              assets={allGalleryAssets}
              onSaveAsset={saveGalleryAsset}
              onReorderAssets={reorderGalleryAssets}
            />
          )}

          {selectedSlug === 'location' && (
            <LocationCmsEditor
              pageCopy={editPageCopy.location}
              onChangePageCopy={(next) =>
                setEditPageCopy((prev) => ({ ...prev, location: next }))
              }
              locationContent={editLocation}
              onChangeLocationContent={setEditLocation}
              landmarks={editLandmarks}
              onChangeLandmarks={setEditLandmarks}
            />
          )}

          {selectedSlug === 'contact' && (
            <ContactCmsEditor
              pageCopy={editPageCopy.contact}
              onChangePageCopy={(next) =>
                setEditPageCopy((prev) => ({ ...prev, contact: next }))
              }
              contactContent={editContact}
              onChangeContactContent={setEditContact}
              settings={editSettings}
              onChangeSettings={setEditSettings}
              canManageSettings={permissions.canManageSettings}
            />
          )}

          {selectedSlug === 'faq' && (
            <FaqCmsEditor
              pageCopy={editPageCopy.faq}
              onChangePageCopy={(next) =>
                setEditPageCopy((prev) => ({ ...prev, faq: next }))
              }
              faqConfig={editFaqConfig}
              onChangeFaqConfig={setEditFaqConfig}
              faqItems={editFaqs}
              onChangeFaqItems={setEditFaqs}
            />
          )}

          {selectedSlug === 'reviews-trust' && (
            <ReviewsTrustCmsEditor
              trustConfig={editTrustConfig}
              onChangeTrustConfig={setEditTrustConfig}
              profiles={editTrustProfiles}
              onChangeProfiles={setEditTrustProfiles}
            />
          )}

          {selectedSlug === 'seo' && (
            <SeoCmsEditor
              routeSeo={editSeo}
              onChangeRouteSeo={setEditSeo}
              assets={allGalleryAssets}
            />
          )}
        </div>
      </div>

      {/* Unsaved Changes Confirmation Modal */}
      {pendingSwitchSlug && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 sm:p-6">
          <div className="bg-white border border-[#202D29]/15 max-w-md w-full max-h-[85dvh] sm:max-h-[84vh] overflow-y-auto p-5 space-y-4 text-xs shadow-2xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-lg text-[#202D29]">Unsaved Changes</h3>
                <p className="text-[#525852] mt-1 leading-relaxed">
                  You have unsaved edits in <strong>{activeNavMeta.label}</strong>. Save a cloud
                  draft before switching pages or discard your local edits.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-[#202D29]/10">
              <button
                type="button"
                onClick={() => setPendingSwitchSlug(null)}
                className="px-3.5 h-9 border border-[#202D29]/20 cursor-pointer"
              >
                Stay Here
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingSwitchSlug;
                  resetLocalEditsToSynced();
                  setPendingSwitchSlug(null);
                  commitPageSelect(target);
                }}
                className="px-3.5 h-9 border border-red-300 text-red-800 cursor-pointer"
              >
                Discard &amp; Switch
              </button>
              {selectedSlug !== 'settings' && (
                <button
                  type="button"
                  onClick={async () => {
                    const target = pendingSwitchSlug;
                    await runAction('draft');
                    setPendingSwitchSlug(null);
                    commitPageSelect(target);
                  }}
                  disabled={saving}
                  className="px-4 h-9 bg-[#202D29] text-[#FCFAF6] font-medium cursor-pointer"
                >
                  Save Draft &amp; Switch
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Publish Confirmation Modal */}
      {publishConfirmMode && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 sm:p-6">
          <div className="bg-white border border-[#202D29]/15 max-w-md w-full max-h-[85dvh] sm:max-h-[84vh] overflow-y-auto p-5 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#202D29]/10">
              <h3 className="font-display text-lg text-[#202D29]">
                {publishConfirmMode === 'all'
                  ? `Publish All Pending Drafts (${draftSectionKeys.length})`
                  : `Confirm Publish: ${activeNavMeta.label}`}
              </h3>
              <button
                type="button"
                onClick={() => setPublishConfirmMode(null)}
                className="w-7 h-7 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10 space-y-1.5">
              <p className="text-[#202D29] font-medium">Sections Going Live</p>
              <p className="font-mono text-[11px] text-[#525852] break-words">
                {publishConfirmMode === 'all'
                  ? draftSectionKeys.join(', ')
                  : currentSectionKeys.length > 0
                    ? currentSectionKeys.join(', ')
                    : 'site_settings/hotelProfile'}
              </p>
              <p className="text-[11px] text-emerald-800">
                Pre-publish validation checks passed. A versioned rollback snapshot will be saved.
              </p>
            </div>

            <div>
              <label className="block font-medium text-[#242724] mb-1">
                Revision Note (Optional)
              </label>
              <input
                type="text"
                value={publishNote}
                onChange={(e) => setPublishNote(e.target.value)}
                placeholder="e.g. Updated seasonal tariff note & hero caption"
                maxLength={200}
                className="w-full h-9 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#202D29]/10">
              <button
                type="button"
                onClick={() => setPublishConfirmMode(null)}
                className="px-3.5 h-9 border border-[#202D29]/20 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmPublish()}
                disabled={saving}
                className="px-4 h-9 bg-[#202D29] text-[#FCFAF6] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{saving ? 'Publishing...' : 'Publish Live Now'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
