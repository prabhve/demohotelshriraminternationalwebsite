import { useEffect, useState } from 'react';
import { Check, Loader2, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import type {
  AboutCopyContent,
  BanquetCopyContent,
  BanquetFeatureItem,
  DiningVenueItem,
  EditableSeoMap,
  EditableSiteSettings,
  ExternalTrustProfileItem,
  FacilityGroupItem,
  FaqItem,
  HomeCopyContent,
  LandmarkItem,
  QuickHighlightItem,
  StayPurposeItem,
} from '../../types/admin';

type CmsSubTab =
  | 'settings'
  | 'home'
  | 'about-banquet'
  | 'dining-facilities'
  | 'landmarks-trust'
  | 'faq-seo';

const SUB_TABS: { id: CmsSubTab; label: string }[] = [
  { id: 'settings', label: 'Property & Contact' },
  { id: 'home', label: 'Home & Highlights' },
  { id: 'about-banquet', label: 'About & Banquet' },
  { id: 'dining-facilities', label: 'Dining & Facilities' },
  { id: 'landmarks-trust', label: 'Landmarks & Trust' },
  { id: 'faq-seo', label: 'FAQs & SEO' },
];

export function CmsEditorTab() {
  const {
    settings,
    homeCopy,
    aboutCopy,
    banquetCopy,
    quickHighlights,
    stayPurposes,
    diningVenues,
    banquetEventTypes,
    banquetFeatures,
    facilityGroups,
    nearbyLandmarks,
    externalTrustProfiles,
    faqItems,
    routeSeo,
    saveSiteSettings,
    saveCmsSection,
    resetLocalOverrides,
  } = useSiteContent();

  const [subTab, setSubTab] = useState<CmsSubTab>('settings');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Editable draft copies synced whenever live content refreshes
  const [settingsDraft, setSettingsDraft] = useState<EditableSiteSettings>(settings);
  const [homeDraft, setHomeDraft] = useState<HomeCopyContent>(homeCopy);
  const [highlightsDraft, setHighlightsDraft] = useState<QuickHighlightItem[]>(quickHighlights);
  const [aboutDraft, setAboutDraft] = useState<AboutCopyContent>(aboutCopy);
  const [banquetDraft, setBanquetDraft] = useState<BanquetCopyContent>(banquetCopy);
  const [eventTypesDraft, setEventTypesDraft] = useState<string[]>(banquetEventTypes);
  const [banquetFeaturesDraft, setBanquetFeaturesDraft] =
    useState<BanquetFeatureItem[]>(banquetFeatures);
  const [diningDraft, setDiningDraft] = useState<DiningVenueItem[]>(diningVenues);
  const [stayPurposesDraft, setStayPurposesDraft] = useState<StayPurposeItem[]>(stayPurposes);
  const [facilityGroupsDraft, setFacilityGroupsDraft] =
    useState<FacilityGroupItem[]>(facilityGroups);
  const [landmarksDraft, setLandmarksDraft] = useState<LandmarkItem[]>(nearbyLandmarks);
  const [trustDraft, setTrustDraft] =
    useState<ExternalTrustProfileItem[]>(externalTrustProfiles);
  const [faqsDraft, setFaqsDraft] = useState<FaqItem[]>(faqItems);
  const [seoDraft, setSeoDraft] = useState<EditableSeoMap>(routeSeo);
  const [selectedSeoRoute, setSelectedSeoRoute] = useState<string>('/');

  useEffect(() => setSettingsDraft(settings), [settings]);
  useEffect(() => setHomeDraft(homeCopy), [homeCopy]);
  useEffect(() => setHighlightsDraft(quickHighlights), [quickHighlights]);
  useEffect(() => setAboutDraft(aboutCopy), [aboutCopy]);
  useEffect(() => setBanquetDraft(banquetCopy), [banquetCopy]);
  useEffect(() => setEventTypesDraft(banquetEventTypes), [banquetEventTypes]);
  useEffect(() => setBanquetFeaturesDraft(banquetFeatures), [banquetFeatures]);
  useEffect(() => setDiningDraft(diningVenues), [diningVenues]);
  useEffect(() => setStayPurposesDraft(stayPurposes), [stayPurposes]);
  useEffect(() => setFacilityGroupsDraft(facilityGroups), [facilityGroups]);
  useEffect(() => setLandmarksDraft(nearbyLandmarks), [nearbyLandmarks]);
  useEffect(() => setTrustDraft(externalTrustProfiles), [externalTrustProfiles]);
  useEffect(() => setFaqsDraft(faqItems), [faqItems]);
  useEffect(() => setSeoDraft(routeSeo), [routeSeo]);

  const runSave = async (label: string, fn: () => Promise<{ syncedToCloud: boolean }>) => {
    setSavingKey(label);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const result = await fn();
      setStatusMsg(
        result.syncedToCloud
          ? `${label} saved to Cloud Database and updated live.`
          : `${label} saved in browser preview. Sign in with Google to publish globally.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : `Unable to save ${label}. Verify Cloud authorization.`
      );
    } finally {
      setSavingKey(null);
    }
  };

  const seoRoutes = Object.keys(seoDraft);
  const activeSeo = seoDraft[selectedSeoRoute] || seoDraft['/'];

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#202D29]/12">
        <div
          role="tablist"
          aria-label="Website CMS sections"
          className="flex flex-wrap items-center gap-1.5"
        >
          {SUB_TABS.map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(t.id)}
                className={`min-h-[40px] px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#202D29] text-[#FCFAF6]'
                    : 'bg-white border border-[#202D29]/12 text-[#242724] hover:border-[#A88A5C]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            resetLocalOverrides();
            setStatusMsg('Local browser preview overrides cleared.');
          }}
          className="min-h-[40px] px-3 py-2 border border-[#202D29]/15 bg-white text-xs text-[#525852] hover:text-[#202D29] hover:border-[#202D29]/30 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Local Preview</span>
        </button>
      </div>

      {statusMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">
          {errorMsg}
        </div>
      )}

      {/* 1. PROPERTY & CONTACT SETTINGS */}
      {subTab === 'settings' && (
        <div className="bg-white border border-[#202D29]/12 p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#202D29]/10">
            <div>
              <h2 className="font-display text-xl text-[#202D29]">
                Hotel Profile, Contact &amp; Policies
              </h2>
              <p className="text-xs text-[#525852] mt-0.5">
                Updates header, footer, WhatsApp routing numbers, check-in timings, and tariff defaults across every page.
              </p>
            </div>
            <button
              type="button"
              disabled={savingKey !== null}
              onClick={() => void runSave('Hotel Settings', () => saveSiteSettings(settingsDraft))}
              className="min-h-[42px] px-4 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium hover:bg-[#2F413B] inline-flex items-center gap-2 cursor-pointer"
            >
              {savingKey === 'Hotel Settings' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Save Settings</span>
            </button>
          </div>

          {/* Announcement Banner */}
          <div className="p-4 bg-[#F6F4EF] border border-[#202D29]/10 space-y-3">
            <label className="flex items-center gap-2.5 text-xs font-medium text-[#202D29] cursor-pointer">
              <input
                type="checkbox"
                checked={settingsDraft.announcementEnabled}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, announcementEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-[#202D29]"
              />
              <span>Show Top Announcement Bar across website pages</span>
            </label>
            <input
              type="text"
              value={settingsDraft.announcementBanner}
              onChange={(e) =>
                setSettingsDraft({ ...settingsDraft, announcementBanner: e.target.value })
              }
              placeholder="e.g. Corporate & Group Tariff Desk Open 24 Hours · Call +91 95986 14567"
              className="w-full h-10 px-3 bg-white border border-[#202D29]/20 text-sm text-[#242724]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <FieldInput
              label="Hotel Name"
              value={settingsDraft.name}
              onChange={(v) => setSettingsDraft({ ...settingsDraft, name: v })}
            />
            <FieldInput
              label="Subtitle"
              value={settingsDraft.subtitle}
              onChange={(v) => setSettingsDraft({ ...settingsDraft, subtitle: v })}
            />
            <FieldInput
              label="Tagline"
              value={settingsDraft.tagline}
              onChange={(v) => setSettingsDraft({ ...settingsDraft, tagline: v })}
            />
            <FieldInput
              label="Mobile Display"
              value={settingsDraft.mobileDisplay}
              onChange={(v) => setSettingsDraft({ ...settingsDraft, mobileDisplay: v })}
            />
            <FieldInput
              label="WhatsApp Digits (with 91)"
              value={settingsDraft.whatsappDigits}
              onChange={(v) => setSettingsDraft({ ...settingsDraft, whatsappDigits: v })}
            />
            <FieldInput
              label="Landline Display"
              value={settingsDraft.landlineDisplay}
              onChange={(v) => setSettingsDraft({ ...settingsDraft, landlineDisplay: v })}
            />
            <FieldInput
              label="Contact Email"
              value={settingsDraft.email}
              onChange={(v) => setSettingsDraft({ ...settingsDraft, email: v })}
            />
            <FieldInput
              label="Check-in Time"
              value={settingsDraft.checkInTime}
              onChange={(v) => setSettingsDraft({ ...settingsDraft, checkInTime: v })}
            />
            <FieldInput
              label="Check-out Time"
              value={settingsDraft.checkOutTime}
              onChange={(v) => setSettingsDraft({ ...settingsDraft, checkOutTime: v })}
            />
            <FieldInput
              label="Total Rooms"
              type="number"
              value={String(settingsDraft.totalRooms)}
              onChange={(v) =>
                setSettingsDraft({ ...settingsDraft, totalRooms: Math.max(1, Number(v) || 40) })
              }
            />
            <FieldInput
              label="Default Room Tariff (INR)"
              type="number"
              value={String(settingsDraft.defaultRoomTariff)}
              onChange={(v) =>
                setSettingsDraft({
                  ...settingsDraft,
                  defaultRoomTariff: Math.max(0, Number(v) || 0),
                })
              }
            />
            <FieldInput
              label="Room Category Label"
              value={settingsDraft.roomCategory}
              onChange={(v) => setSettingsDraft({ ...settingsDraft, roomCategory: v })}
            />
            <FieldInput
              label="Google Rating"
              value={settingsDraft.googleMapsRating}
              onChange={(v) => setSettingsDraft({ ...settingsDraft, googleMapsRating: v })}
            />
            <FieldInput
              label="Google Reviews Label"
              value={settingsDraft.googleMapsReviewsLabel}
              onChange={(v) =>
                setSettingsDraft({ ...settingsDraft, googleMapsReviewsLabel: v })
              }
            />
            <FieldInput
              label="Justdial Rating"
              value={settingsDraft.justdialRating}
              onChange={(v) => setSettingsDraft({ ...settingsDraft, justdialRating: v })}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FieldInput
              label="Full Address"
              value={settingsDraft.addressFull}
              onChange={(v) => setSettingsDraft({ ...settingsDraft, addressFull: v })}
            />
            <FieldInput
              label="Tariff Policy Notice"
              value={settingsDraft.tariffNotice}
              onChange={(v) => setSettingsDraft({ ...settingsDraft, tariffNotice: v })}
            />
          </div>
        </div>
      )}

      {/* 2. HOME COPY & HIGHLIGHTS */}
      {subTab === 'home' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#202D29]/12 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#202D29]/10">
              <h2 className="font-display text-xl text-[#202D29]">Homepage Copy &amp; Hero</h2>
              <button
                type="button"
                disabled={savingKey !== null}
                onClick={() =>
                  void runSave('Homepage Copy', () => saveCmsSection('homeCopy', homeDraft))
                }
                className="min-h-[42px] px-4 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium hover:bg-[#2F413B] inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Homepage Copy</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FieldInput
                label="Hero Kicker"
                value={homeDraft.heroKicker}
                onChange={(v) => setHomeDraft({ ...homeDraft, heroKicker: v })}
              />
              <FieldInput
                label="Hero Headline"
                value={homeDraft.heroHeadline}
                onChange={(v) => setHomeDraft({ ...homeDraft, heroHeadline: v })}
              />
              <FieldInput
                label="Hero Secondary Phrase"
                value={homeDraft.heroSecondaryPhrase}
                onChange={(v) => setHomeDraft({ ...homeDraft, heroSecondaryPhrase: v })}
              />
              <FieldInput
                label="Intro Section Headline"
                value={homeDraft.introHeadline}
                onChange={(v) => setHomeDraft({ ...homeDraft, introHeadline: v })}
              />
            </div>

            <FieldTextarea
              label="Hero Description"
              value={homeDraft.heroDescription}
              onChange={(v) => setHomeDraft({ ...homeDraft, heroDescription: v })}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FieldTextarea
                label="Intro Paragraph 1"
                value={homeDraft.introPara1}
                onChange={(v) => setHomeDraft({ ...homeDraft, introPara1: v })}
              />
              <FieldTextarea
                label="Intro Paragraph 2"
                value={homeDraft.introPara2}
                onChange={(v) => setHomeDraft({ ...homeDraft, introPara2: v })}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FieldInput
                label="Banquet Section Headline"
                value={homeDraft.banquetHeadline}
                onChange={(v) => setHomeDraft({ ...homeDraft, banquetHeadline: v })}
              />
              <FieldInput
                label="Location Section Headline"
                value={homeDraft.locationHeadline}
                onChange={(v) => setHomeDraft({ ...homeDraft, locationHeadline: v })}
              />
            </div>
            <FieldTextarea
              label="Banquet Section Description"
              value={homeDraft.banquetDescription}
              onChange={(v) => setHomeDraft({ ...homeDraft, banquetDescription: v })}
            />
          </div>

          <div className="bg-white border border-[#202D29]/12 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#202D29]/10">
              <h2 className="font-display text-xl text-[#202D29]">Homepage Highlight Strip</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setHighlightsDraft([...highlightsDraft, { label: 'New Feature', detail: 'Detail text' }])
                  }
                  className="min-h-[40px] px-3 py-2 border border-[#202D29]/20 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Highlight</span>
                </button>
                <button
                  type="button"
                  disabled={savingKey !== null}
                  onClick={() =>
                    void runSave('Quick Highlights', () =>
                      saveCmsSection('quickHighlights', highlightsDraft)
                    )
                  }
                  className="min-h-[40px] px-4 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Highlights</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {highlightsDraft.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-[#F6F4EF] border border-[#202D29]/10 flex items-start gap-2"
                >
                  <div className="flex-1 grid grid-cols-1 gap-2">
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) =>
                        setHighlightsDraft(
                          highlightsDraft.map((h, i) =>
                            i === idx ? { ...h, label: e.target.value } : h
                          )
                        )
                      }
                      className="h-9 px-2.5 bg-white border border-[#202D29]/15 text-sm font-medium"
                    />
                    <input
                      type="text"
                      value={item.detail}
                      onChange={(e) =>
                        setHighlightsDraft(
                          highlightsDraft.map((h, i) =>
                            i === idx ? { ...h, detail: e.target.value } : h
                          )
                        )
                      }
                      className="h-9 px-2.5 bg-white border border-[#202D29]/15 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    aria-label="Remove highlight"
                    onClick={() =>
                      setHighlightsDraft(highlightsDraft.filter((_, i) => i !== idx))
                    }
                    className="w-9 h-9 inline-flex items-center justify-center text-red-700 hover:bg-red-50 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. ABOUT & BANQUET */}
      {subTab === 'about-banquet' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#202D29]/12 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#202D29]/10">
              <h2 className="font-display text-xl text-[#202D29]">About Page Copy</h2>
              <button
                type="button"
                onClick={() => void runSave('About Copy', () => saveCmsSection('aboutCopy', aboutDraft))}
                className="min-h-[40px] px-4 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save About Page</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FieldInput
                label="Header Title"
                value={aboutDraft.headerTitle}
                onChange={(v) => setAboutDraft({ ...aboutDraft, headerTitle: v })}
              />
              <FieldInput
                label="Overview Headline"
                value={aboutDraft.overviewHeadline}
                onChange={(v) => setAboutDraft({ ...aboutDraft, overviewHeadline: v })}
              />
            </div>
            <FieldTextarea
              label="Header Description"
              value={aboutDraft.headerDescription}
              onChange={(v) => setAboutDraft({ ...aboutDraft, headerDescription: v })}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FieldTextarea
                label="Overview Paragraph 1"
                value={aboutDraft.overviewPara1}
                onChange={(v) => setAboutDraft({ ...aboutDraft, overviewPara1: v })}
              />
              <FieldTextarea
                label="Overview Paragraph 2"
                value={aboutDraft.overviewPara2}
                onChange={(v) => setAboutDraft({ ...aboutDraft, overviewPara2: v })}
              />
            </div>
          </div>

          <div className="bg-white border border-[#202D29]/12 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#202D29]/10">
              <h2 className="font-display text-xl text-[#202D29]">Banquet &amp; Events Copy</h2>
              <button
                type="button"
                onClick={async () => {
                  await runSave('Banquet Content', async () => {
                    const res1 = await saveCmsSection('banquetCopy', banquetDraft);
                    await saveCmsSection('banquetEventTypes', eventTypesDraft);
                    await saveCmsSection('banquetFeatures', banquetFeaturesDraft);
                    return res1;
                  });
                }}
                className="min-h-[40px] px-4 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Banquet Page</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FieldInput
                label="Banquet Header Title"
                value={banquetDraft.headerTitle}
                onChange={(v) => setBanquetDraft({ ...banquetDraft, headerTitle: v })}
              />
              <FieldInput
                label="Banquet Section Headline"
                value={banquetDraft.sectionHeadline}
                onChange={(v) => setBanquetDraft({ ...banquetDraft, sectionHeadline: v })}
              />
            </div>
            <FieldTextarea
              label="Banquet Section Description"
              value={banquetDraft.sectionDescription}
              onChange={(v) => setBanquetDraft({ ...banquetDraft, sectionDescription: v })}
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FieldTextarea
                label="Suitable Occasions (one per line)"
                value={banquetDraft.occasions.join('\n')}
                onChange={(v) =>
                  setBanquetDraft({
                    ...banquetDraft,
                    occasions: v.split('\n').map((s) => s.trim()).filter(Boolean),
                  })
                }
              />
              <FieldTextarea
                label="Enquiry Form Event Types (one per line)"
                value={eventTypesDraft.join('\n')}
                onChange={(v) =>
                  setEventTypesDraft(v.split('\n').map((s) => s.trim()).filter(Boolean))
                }
              />
            </div>
          </div>
        </div>
      )}

      {/* 4. DINING & FACILITIES */}
      {subTab === 'dining-facilities' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#202D29]/12 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#202D29]/10">
              <h2 className="font-display text-xl text-[#202D29]">Dining Venues</h2>
              <button
                type="button"
                onClick={() =>
                  void runSave('Dining Venues', () => saveCmsSection('diningVenues', diningDraft))
                }
                className="min-h-[40px] px-4 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Dining Venues</span>
              </button>
            </div>
            <div className="space-y-4">
              {diningDraft.map((venue, idx) => (
                <div
                  key={venue.id}
                  className="p-4 bg-[#F6F4EF] border border-[#202D29]/10 space-y-3"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <FieldInput
                      label={`Venue ${idx + 1} Name`}
                      value={venue.name}
                      onChange={(v) =>
                        setDiningDraft(
                          diningDraft.map((d, i) => (i === idx ? { ...d, name: v } : d))
                        )
                      }
                    />
                    <FieldInput
                      label="Subtitle"
                      value={venue.subtitle}
                      onChange={(v) =>
                        setDiningDraft(
                          diningDraft.map((d, i) => (i === idx ? { ...d, subtitle: v } : d))
                        )
                      }
                    />
                  </div>
                  <FieldTextarea
                    label="Description"
                    value={venue.description}
                    onChange={(v) =>
                      setDiningDraft(
                        diningDraft.map((d, i) => (i === idx ? { ...d, description: v } : d))
                      )
                    }
                  />
                  <FieldTextarea
                    label="Highlights (one per line)"
                    value={venue.highlights.join('\n')}
                    onChange={(v) =>
                      setDiningDraft(
                        diningDraft.map((d, i) =>
                          i === idx
                            ? { ...d, highlights: v.split('\n').map((s) => s.trim()).filter(Boolean) }
                            : d
                        )
                      )
                    }
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#202D29]/12 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#202D29]/10">
              <h2 className="font-display text-xl text-[#202D29]">
                Stay Purposes &amp; Facility Groups
              </h2>
              <button
                type="button"
                onClick={async () => {
                  await runSave('Facilities & Stay Purposes', async () => {
                    const r = await saveCmsSection('facilityGroups', facilityGroupsDraft);
                    await saveCmsSection('stayPurposes', stayPurposesDraft);
                    return r;
                  });
                }}
                className="min-h-[40px] px-4 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Facilities</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {stayPurposesDraft.map((sp, idx) => (
                <div key={sp.purpose} className="p-4 bg-[#F6F4EF] border border-[#202D29]/10 space-y-2">
                  <p className="text-xs font-semibold text-[#202D29]">{sp.purpose}</p>
                  <FieldTextarea
                    label="Summary"
                    value={sp.summary}
                    onChange={(v) =>
                      setStayPurposesDraft(
                        stayPurposesDraft.map((s, i) => (i === idx ? { ...s, summary: v } : s))
                      )
                    }
                  />
                </div>
              ))}
            </div>
            <div className="space-y-3 pt-3 border-t border-[#202D29]/10">
              {facilityGroupsDraft.map((fg, idx) => (
                <div key={fg.index} className="p-4 bg-[#F6F4EF] border border-[#202D29]/10 space-y-2">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <FieldInput
                      label={`Facility Group ${fg.index} Title`}
                      value={fg.title}
                      onChange={(v) =>
                        setFacilityGroupsDraft(
                          facilityGroupsDraft.map((g, i) => (i === idx ? { ...g, title: v } : g))
                        )
                      }
                    />
                    <FieldInput
                      label="Summary"
                      value={fg.summary}
                      onChange={(v) =>
                        setFacilityGroupsDraft(
                          facilityGroupsDraft.map((g, i) => (i === idx ? { ...g, summary: v } : g))
                        )
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. LANDMARKS & TRUST PROFILES */}
      {subTab === 'landmarks-trust' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#202D29]/12 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#202D29]/10">
              <h2 className="font-display text-xl text-[#202D29]">Nearby Landmarks</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setLandmarksDraft([
                      ...landmarksDraft,
                      {
                        id: `lm-${Date.now()}`,
                        name: 'New Landmark',
                        category: 'Connectivity',
                        approximateDistance: 'Approx. 2 km',
                        description: 'Details about transit or proximity.',
                      },
                    ])
                  }
                  className="min-h-[40px] px-3 py-2 border border-[#202D29]/20 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Landmark</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void runSave('Nearby Landmarks', () =>
                      saveCmsSection('nearbyLandmarks', landmarksDraft)
                    )
                  }
                  className="min-h-[40px] px-4 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Landmarks</span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {landmarksDraft.map((lm, idx) => (
                <div key={lm.id} className="p-4 bg-[#F6F4EF] border border-[#202D29]/10 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <FieldInput
                      label="Name"
                      value={lm.name}
                      onChange={(v) =>
                        setLandmarksDraft(
                          landmarksDraft.map((item, i) => (i === idx ? { ...item, name: v } : item))
                        )
                      }
                    />
                    <FieldInput
                      label="Distance"
                      value={lm.approximateDistance}
                      onChange={(v) =>
                        setLandmarksDraft(
                          landmarksDraft.map((item, i) =>
                            i === idx ? { ...item, approximateDistance: v } : item
                          )
                        )
                      }
                    />
                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <FieldInput
                          label="Category"
                          value={lm.category}
                          onChange={(v) =>
                            setLandmarksDraft(
                              landmarksDraft.map((item, i) =>
                                i === idx ? { ...item, category: v } : item
                              )
                            )
                          }
                        />
                      </div>
                      <button
                        type="button"
                        aria-label="Delete landmark"
                        onClick={() =>
                          setLandmarksDraft(landmarksDraft.filter((_, i) => i !== idx))
                        }
                        className="h-10 w-10 inline-flex items-center justify-center text-red-700 border border-red-200 bg-white hover:bg-red-50 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <FieldInput
                    label="Description"
                    value={lm.description}
                    onChange={(v) =>
                      setLandmarksDraft(
                        landmarksDraft.map((item, i) =>
                          i === idx ? { ...item, description: v } : item
                        )
                      )
                    }
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#202D29]/12 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#202D29]/10">
              <h2 className="font-display text-xl text-[#202D29]">External Trust Profiles</h2>
              <button
                type="button"
                onClick={() =>
                  void runSave('Trust Profiles', () =>
                    saveCmsSection('externalTrustProfiles', trustDraft)
                  )
                }
                className="min-h-[40px] px-4 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Trust Profiles</span>
              </button>
            </div>
            <div className="space-y-3">
              {trustDraft.map((tp, idx) => (
                <div key={tp.platform} className="p-4 bg-[#F6F4EF] border border-[#202D29]/10 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <FieldInput
                      label="Platform"
                      value={tp.platform}
                      onChange={(v) =>
                        setTrustDraft(
                          trustDraft.map((t, i) => (i === idx ? { ...t, platform: v } : t))
                        )
                      }
                    />
                    <FieldInput
                      label="Rating / Label"
                      value={tp.badgeLabel}
                      onChange={(v) =>
                        setTrustDraft(
                          trustDraft.map((t, i) => (i === idx ? { ...t, badgeLabel: v } : t))
                        )
                      }
                    />
                    <FieldInput
                      label="Profile URL"
                      value={tp.url}
                      onChange={(v) =>
                        setTrustDraft(
                          trustDraft.map((t, i) => (i === idx ? { ...t, url: v } : t))
                        )
                      }
                    />
                  </div>
                  <FieldInput
                    label="Description"
                    value={tp.description}
                    onChange={(v) =>
                      setTrustDraft(
                        trustDraft.map((t, i) => (i === idx ? { ...t, description: v } : t))
                      )
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. FAQs & ROUTE SEO */}
      {subTab === 'faq-seo' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#202D29]/12 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#202D29]/10">
              <h2 className="font-display text-xl text-[#202D29]">Frequently Asked Questions</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setFaqsDraft([
                      ...faqsDraft,
                      {
                        id: `faq-${Date.now()}`,
                        category: 'Accommodation',
                        question: 'New guest question?',
                        answer: 'Clear, factual answer from hotel reception.',
                      },
                    ])
                  }
                  className="min-h-[40px] px-3 py-2 border border-[#202D29]/20 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add FAQ</span>
                </button>
                <button
                  type="button"
                  onClick={() => void runSave('FAQs', () => saveCmsSection('faqItems', faqsDraft))}
                  className="min-h-[40px] px-4 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save FAQs</span>
                </button>
              </div>
            </div>
            <div className="space-y-3">
              {faqsDraft.map((faq, idx) => (
                <div key={faq.id} className="p-4 bg-[#F6F4EF] border border-[#202D29]/10 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <select
                      value={faq.category}
                      onChange={(e) =>
                        setFaqsDraft(
                          faqsDraft.map((f, i) =>
                            i === idx
                              ? { ...f, category: e.target.value as FaqItem['category'] }
                              : f
                          )
                        )
                      }
                      className="h-9 px-2.5 bg-white border border-[#202D29]/15 text-xs"
                    >
                      <option value="Accommodation">Accommodation</option>
                      <option value="Booking & Policies">Booking &amp; Policies</option>
                      <option value="Dining & Lounge">Dining &amp; Lounge</option>
                      <option value="Banquet & Events">Banquet &amp; Events</option>
                      <option value="Location & Arrival">Location &amp; Arrival</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setFaqsDraft(faqsDraft.filter((_, i) => i !== idx))}
                      className="min-h-[34px] px-2.5 text-xs text-red-700 border border-red-200 bg-white hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                  <FieldInput
                    label="Question"
                    value={faq.question}
                    onChange={(v) =>
                      setFaqsDraft(
                        faqsDraft.map((f, i) => (i === idx ? { ...f, question: v } : f))
                      )
                    }
                  />
                  <FieldTextarea
                    label="Answer"
                    value={faq.answer}
                    onChange={(v) =>
                      setFaqsDraft(
                        faqsDraft.map((f, i) => (i === idx ? { ...f, answer: v } : f))
                      )
                    }
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#202D29]/12 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#202D29]/10">
              <h2 className="font-display text-xl text-[#202D29]">Per-Route SEO &amp; Meta Tags</h2>
              <button
                type="button"
                onClick={() => void runSave('SEO Metadata', () => saveCmsSection('routeSeo', seoDraft))}
                className="min-h-[40px] px-4 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save SEO Metadata</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {seoRoutes.map((routeKey) => (
                <button
                  key={routeKey}
                  type="button"
                  onClick={() => setSelectedSeoRoute(routeKey)}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-mono cursor-pointer ${
                    selectedSeoRoute === routeKey
                      ? 'bg-[#202D29] text-[#FCFAF6]'
                      : 'bg-[#F6F4EF] text-[#242724] hover:bg-[#E6DFD1]'
                  }`}
                >
                  {routeKey}
                </button>
              ))}
            </div>
            {activeSeo && (
              <div className="space-y-3 pt-2">
                <FieldInput
                  label="Document Title"
                  value={activeSeo.title}
                  onChange={(v) =>
                    setSeoDraft({
                      ...seoDraft,
                      [selectedSeoRoute]: { ...activeSeo, title: v },
                    })
                  }
                />
                <FieldTextarea
                  label="Meta Description"
                  value={activeSeo.description}
                  onChange={(v) =>
                    setSeoDraft({
                      ...seoDraft,
                      [selectedSeoRoute]: { ...activeSeo, description: v },
                    })
                  }
                />
                <FieldInput
                  label="OpenGraph Image Path"
                  value={activeSeo.ogImage}
                  onChange={(v) =>
                    setSeoDraft({
                      ...seoDraft,
                      [selectedSeoRoute]: { ...activeSeo, ogImage: v },
                    })
                  }
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function FieldInput({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  type?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-[#525852] mb-1">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none"
      />
    </div>
  );
}

function FieldTextarea({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-[#525852] mb-1">{label}</label>
      <textarea
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full p-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm text-[#242724] focus:border-[#A88A5C] focus:outline-none resize-y"
      />
    </div>
  );
}
