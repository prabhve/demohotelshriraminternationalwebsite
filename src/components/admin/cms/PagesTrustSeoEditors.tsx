import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Images, Plus, Star, Trash2 } from 'lucide-react';
import { MediaPickerField } from './MediaPickerField';
import type {
  ContactCopyContent,
  EditableSeoMap,
  EditableSiteSettings,
  ExternalTrustProfileItem,
  FaqItem,
  FaqPageConfig,
  GalleryAssetRecord,
  GalleryPageConfig,
  LandmarkItem,
  LocationContent,
  PageCopyConfig,
  TrustSectionConfig,
} from '../../../types/admin';
import type { GalleryCategory } from '../../../types/hotel';

const GALLERY_CATEGORIES: Exclude<GalleryCategory, 'All'>[] = [
  'Exterior',
  'Guest Room',
  'Platinum Cafe',
  'Hills Bar & Lounge',
  'Banquet',
  'Property Facilities',
];

const FAQ_CATEGORIES: FaqItem['category'][] = [
  'Accommodation',
  'Booking & Policies',
  'Dining & Lounge',
  'Banquet & Events',
  'Location & Arrival',
];

interface GlobalSettingsCmsEditorProps {
  settings: EditableSiteSettings;
  onChangeSettings: (next: EditableSiteSettings) => void;
  canManageSettings: boolean;
}

export function GlobalSettingsCmsEditor({
  settings,
  onChangeSettings,
  canManageSettings,
}: GlobalSettingsCmsEditorProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {!canManageSettings && (
        <div className="sm:col-span-2 p-3 bg-amber-50 border border-amber-200 text-xs text-amber-950">
          Core hotel identity, reception phone numbers, address, and PMS room tariff are restricted
          to the <strong>Owner</strong> role. You may still edit Short Subtitle, Tagline, and Top
          Header Announcement Bar below.
        </div>
      )}
      <div>
        <label className="block font-medium mb-1">Hotel Brand Name</label>
        <input
          type="text"
          disabled={!canManageSettings}
          value={settings.name}
          onChange={(e) => onChangeSettings({ ...settings, name: e.target.value })}
          className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 disabled:opacity-60"
        />
      </div>
      <div>
        <label className="block font-medium mb-1">Short Subtitle</label>
        <input
          type="text"
          value={settings.subtitle}
          onChange={(e) => onChangeSettings({ ...settings, subtitle: e.target.value })}
          className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
        />
      </div>
      <div>
        <label className="block font-medium mb-1">Tagline</label>
        <input
          type="text"
          value={settings.tagline}
          onChange={(e) => onChangeSettings({ ...settings, tagline: e.target.value })}
          className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
        />
      </div>
      <div>
        <label className="block font-medium mb-1">Mobile / Reception Display</label>
        <input
          type="text"
          disabled={!canManageSettings}
          value={settings.mobileDisplay}
          onChange={(e) => onChangeSettings({ ...settings, mobileDisplay: e.target.value })}
          className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 disabled:opacity-60"
        />
      </div>
      <div>
        <label className="block font-medium mb-1">WhatsApp Digits (Country Code + No)</label>
        <input
          type="text"
          disabled={!canManageSettings}
          value={settings.whatsappDigits}
          onChange={(e) => onChangeSettings({ ...settings, whatsappDigits: e.target.value })}
          className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 font-mono disabled:opacity-60"
        />
      </div>
      <div>
        <label className="block font-medium mb-1">Landline Display</label>
        <input
          type="text"
          disabled={!canManageSettings}
          value={settings.landlineDisplay}
          onChange={(e) => onChangeSettings({ ...settings, landlineDisplay: e.target.value })}
          className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 disabled:opacity-60"
        />
      </div>
      <div>
        <label className="block font-medium mb-1">Official Contact Email</label>
        <input
          type="email"
          disabled={!canManageSettings}
          value={settings.email}
          onChange={(e) => onChangeSettings({ ...settings, email: e.target.value })}
          className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 disabled:opacity-60"
        />
      </div>
      <div>
        <label className="block font-medium mb-1">Default PMS Room Tariff (₹)</label>
        <input
          type="number"
          disabled={!canManageSettings}
          value={settings.defaultRoomTariff}
          onChange={(e) =>
            onChangeSettings({
              ...settings,
              defaultRoomTariff: Number(e.target.value) || 0,
            })
          }
          className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 tabular-nums disabled:opacity-60"
        />
      </div>
      <div className="sm:col-span-2">
        <label className="block font-medium mb-1">Full Property Address</label>
        <input
          type="text"
          disabled={!canManageSettings}
          value={settings.addressFull}
          onChange={(e) => onChangeSettings({ ...settings, addressFull: e.target.value })}
          className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 disabled:opacity-60"
        />
      </div>
      <div>
        <label className="block font-medium mb-1">Check-In Time</label>
        <input
          type="text"
          disabled={!canManageSettings}
          value={settings.checkInTime}
          onChange={(e) => onChangeSettings({ ...settings, checkInTime: e.target.value })}
          className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 disabled:opacity-60"
        />
      </div>
      <div>
        <label className="block font-medium mb-1">Check-Out Time</label>
        <input
          type="text"
          disabled={!canManageSettings}
          value={settings.checkOutTime}
          onChange={(e) => onChangeSettings({ ...settings, checkOutTime: e.target.value })}
          className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 disabled:opacity-60"
        />
      </div>
      <div className="sm:col-span-2">
        <label className="block font-medium mb-1">Tariff Policy Notice</label>
        <input
          type="text"
          disabled={!canManageSettings}
          value={settings.tariffNotice}
          onChange={(e) => onChangeSettings({ ...settings, tariffNotice: e.target.value })}
          className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 disabled:opacity-60"
        />
      </div>
      <div className="sm:col-span-2 p-3.5 bg-[#FCFAF6] border border-[#202D29]/12 space-y-2">
        <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={settings.announcementEnabled}
            onChange={(e) =>
              onChangeSettings({
                ...settings,
                announcementEnabled: e.target.checked,
              })
            }
            className="w-4 h-4 accent-[#202D29]"
          />
          <span>Show Top Header Announcement Bar</span>
        </label>
        <input
          type="text"
          value={settings.announcementBanner}
          onChange={(e) =>
            onChangeSettings({ ...settings, announcementBanner: e.target.value })
          }
          placeholder="Optional notice banner across top of website..."
          className="w-full h-10 px-3 bg-white border border-[#202D29]/20"
        />
      </div>
      <div className="sm:col-span-2 p-4 bg-[#FCFAF6] border border-[#202D29]/12 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-medium text-[#202D29]">
              Automatic Enquiry Closure Lifecycle
            </p>
            <p className="text-[11px] text-[#6F7D70] mt-0.5">
              Unconverted enquiries without staff activity or an upcoming follow-up date are
              automatically closed after the configured window. Converted and manually held
              enquiries are never closed automatically.
            </p>
          </div>
          {!canManageSettings && (
            <span className="text-[11px] px-2 py-0.5 bg-amber-50 border border-amber-200 text-amber-900">
              Owner-only policy
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
            <input
              type="checkbox"
              disabled={!canManageSettings}
              checked={settings.enquiryAutoCloseEnabled ?? true}
              onChange={(e) =>
                onChangeSettings({
                  ...settings,
                  enquiryAutoCloseEnabled: e.target.checked,
                })
              }
              className="w-4 h-4 accent-[#202D29] disabled:opacity-60"
            />
            <span>Auto-close inactive unconverted enquiries</span>
          </label>
          <div>
            <label className="block text-[11px] font-medium text-[#525852] mb-1">
              Inactivity Threshold (Asia/Kolkata)
            </label>
            <select
              disabled={!canManageSettings || settings.enquiryAutoCloseEnabled === false}
              value={settings.enquiryAutoCloseDays === 2 ? 2 : 3}
              onChange={(e) =>
                onChangeSettings({
                  ...settings,
                  enquiryAutoCloseDays: Number(e.target.value) === 2 ? 2 : 3,
                })
              }
              className="w-full h-10 px-3 bg-white border border-[#202D29]/20 disabled:opacity-60"
            >
              <option value={2}>2 Days (48h Inactivity)</option>
              <option value={3}>3 Days (72h Inactivity)</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}

interface GalleryCmsEditorProps {
  pageCopy: PageCopyConfig;
  onChangePageCopy: (next: PageCopyConfig) => void;
  galleryConfig: GalleryPageConfig;
  onChangeGalleryConfig: (next: GalleryPageConfig) => void;
  assets: GalleryAssetRecord[];
  onSaveAsset: (asset: GalleryAssetRecord) => Promise<{ syncedToCloud: boolean }>;
  onReorderAssets: (orderedIds: string[]) => Promise<void>;
}

export function GalleryCmsEditor({
  pageCopy,
  onChangePageCopy,
  galleryConfig,
  onChangeGalleryConfig,
  assets,
  onSaveAsset,
  onReorderAssets,
}: GalleryCmsEditorProps) {
  const [busyAssetId, setBusyAssetId] = useState<string | null>(null);
  const [captionDrafts, setCaptionDrafts] = useState<Record<string, string>>({});

  const toggleCategory = (cat: Exclude<GalleryCategory, 'All'>) => {
    const exists = galleryConfig.visibleCategories.includes(cat);
    const next = exists
      ? galleryConfig.visibleCategories.filter((c) => c !== cat)
      : [...galleryConfig.visibleCategories, cat];
    onChangeGalleryConfig({
      ...galleryConfig,
      visibleCategories: next.length > 0 ? next : [cat],
    });
  };

  const handleMoveAsset = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= assets.length) return;
    const ids = assets.map((a) => a.id);
    const [moved] = ids.splice(idx, 1);
    ids.splice(target, 0, moved);
    setBusyAssetId(moved);
    try {
      await onReorderAssets(ids);
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleQuickSave = async (asset: GalleryAssetRecord, patch: Partial<GalleryAssetRecord>) => {
    setBusyAssetId(asset.id);
    try {
      await onSaveAsset({ ...asset, ...patch });
    } finally {
      setBusyAssetId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#202D29]/10 pb-2">
          <h3 className="font-display text-base text-[#202D29]">
            Gallery Page Header &amp; Display Preferences
          </h3>
          <Link
            to="/admin/media"
            className="px-3 py-1.5 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1.5"
          >
            <Images className="w-3.5 h-3.5" />
            <span>Open Full Media Uploader</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Header Kicker</label>
            <input
              type="text"
              value={pageCopy.headerKicker}
              onChange={(e) => onChangePageCopy({ ...pageCopy, headerKicker: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Header Title</label>
            <input
              type="text"
              value={pageCopy.headerTitle}
              onChange={(e) => onChangePageCopy({ ...pageCopy, headerTitle: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Header Description</label>
            <textarea
              rows={2}
              value={pageCopy.headerDescription}
              onChange={(e) =>
                onChangePageCopy({ ...pageCopy, headerDescription: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
        </div>

        <div className="pt-2 space-y-2">
          <p className="font-medium text-[#202D29]">Visible Public Filter Categories</p>
          <div className="flex flex-wrap gap-2">
            {GALLERY_CATEGORIES.map((cat) => {
              const checked = galleryConfig.visibleCategories.includes(cat);
              return (
                <label
                  key={cat}
                  className={`px-3 py-1.5 border text-xs inline-flex items-center gap-1.5 cursor-pointer ${
                    checked
                      ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                      : 'bg-white border-[#202D29]/20 text-[#202D29]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleCategory(cat)}
                    className="sr-only"
                  />
                  <span>{cat}</span>
                </label>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-5 pt-2">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={galleryConfig.showFeaturedFirst}
                onChange={(e) =>
                  onChangeGalleryConfig({
                    ...galleryConfig,
                    showFeaturedFirst: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[#202D29]"
              />
              <span>Pin Featured Images First</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={galleryConfig.showMediaCount}
                onChange={(e) =>
                  onChangeGalleryConfig({
                    ...galleryConfig,
                    showMediaCount: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[#202D29]"
              />
              <span>Show Media Count Summary</span>
            </label>
          </div>
        </div>
      </div>

      {/* Inline Gallery Curation */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Quick Gallery Curation, Captions, Featured &amp; Ordering ({assets.length} Items)
        </h3>
        <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
          {assets.map((asset, idx) => {
            const busy = busyAssetId === asset.id;
            const draftCaption = captionDrafts[asset.id] ?? asset.caption;
            return (
              <div
                key={asset.id}
                className="p-3 bg-white border border-[#202D29]/12 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
              >
                <div className="sm:col-span-2 flex items-center gap-2">
                  {asset.mediaType === 'video' ? (
                    <video
                      src={asset.src}
                      muted
                      className="w-16 h-12 object-cover border border-[#202D29]/15 bg-black shrink-0"
                    />
                  ) : (
                    <img
                      src={asset.src}
                      alt={asset.alt}
                      className="w-16 h-12 object-cover border border-[#202D29]/15 shrink-0"
                    />
                  )}
                </div>

                <div className="sm:col-span-5 space-y-1.5">
                  <p className="font-medium text-[#202D29] truncate">{asset.title}</p>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={draftCaption}
                      onChange={(e) =>
                        setCaptionDrafts((prev) => ({
                          ...prev,
                          [asset.id]: e.target.value,
                        }))
                      }
                      className="flex-1 h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20 text-[11px]"
                    />
                    {draftCaption !== asset.caption && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleQuickSave(asset, { caption: draftCaption })}
                        className="px-2.5 h-8 bg-[#202D29] text-[#FCFAF6] text-[11px] cursor-pointer"
                      >
                        Save
                      </button>
                    )}
                  </div>
                </div>

                <div className="sm:col-span-3 flex flex-wrap items-center gap-1.5">
                  <select
                    disabled={busy}
                    value={asset.category}
                    onChange={(e) =>
                      void handleQuickSave(asset, {
                        category: e.target.value as Exclude<GalleryCategory, 'All'>,
                      })
                    }
                    className="h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20 text-[11px]"
                  >
                    {GALLERY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void handleQuickSave(asset, { featured: !asset.featured })
                    }
                    className={`h-8 px-2 border text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                      asset.featured
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-[#FCFAF6] border-[#202D29]/15 text-[#525852]'
                    }`}
                  >
                    <Star className="w-3 h-3" />
                    <span>{asset.featured ? 'Featured' : 'Feature'}</span>
                  </button>

                  <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={asset.visible !== false}
                      onChange={(e) =>
                        void handleQuickSave(asset, { visible: e.target.checked })
                      }
                      className="w-3.5 h-3.5 accent-[#202D29]"
                    />
                    <span>Show</span>
                  </label>
                </div>

                <div className="sm:col-span-2 flex justify-end gap-1">
                  <button
                    type="button"
                    disabled={busy || idx === 0}
                    onClick={() => void handleMoveAsset(idx, -1)}
                    className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={busy || idx === assets.length - 1}
                    onClick={() => void handleMoveAsset(idx, 1)}
                    className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface LocationCmsEditorProps {
  pageCopy: PageCopyConfig;
  onChangePageCopy: (next: PageCopyConfig) => void;
  locationContent: LocationContent;
  onChangeLocationContent: (next: LocationContent) => void;
  landmarks: LandmarkItem[];
  onChangeLandmarks: (next: LandmarkItem[]) => void;
}

export function LocationCmsEditor({
  pageCopy,
  onChangePageCopy,
  locationContent,
  onChangeLocationContent,
  landmarks,
  onChangeLandmarks,
}: LocationCmsEditorProps) {
  const moveLandmark = (idx: number, dir: -1 | 1) => {
    const next = [...landmarks];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    onChangeLandmarks(next);
  };

  return (
    <div className="space-y-5">
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Location Page Header &amp; Transit Guidance
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Header Kicker</label>
            <input
              type="text"
              value={pageCopy.headerKicker}
              onChange={(e) => onChangePageCopy({ ...pageCopy, headerKicker: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Header Title</label>
            <input
              type="text"
              value={pageCopy.headerTitle}
              onChange={(e) => onChangePageCopy({ ...pageCopy, headerTitle: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Header Description</label>
            <textarea
              rows={2}
              value={pageCopy.headerDescription}
              onChange={(e) =>
                onChangePageCopy({ ...pageCopy, headerDescription: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Display Address</label>
            <input
              type="text"
              value={locationContent.displayAddress}
              onChange={(e) =>
                onChangeLocationContent({ ...locationContent, displayAddress: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Transit Help Card Title</label>
            <input
              type="text"
              value={locationContent.transitCardTitle}
              onChange={(e) =>
                onChangeLocationContent({ ...locationContent, transitCardTitle: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Default Map Zoom (10–19)</label>
            <input
              type="number"
              min={10}
              max={19}
              value={locationContent.defaultZoom}
              onChange={(e) =>
                onChangeLocationContent({
                  ...locationContent,
                  defaultZoom: Math.min(19, Math.max(10, Number(e.target.value) || 16)),
                })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Transit Card Description</label>
            <textarea
              rows={2}
              value={locationContent.transitCardDescription}
              onChange={(e) =>
                onChangeLocationContent({
                  ...locationContent,
                  transitCardDescription: e.target.value,
                })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Latitude</label>
            <input
              type="number"
              step="0.000001"
              value={locationContent.lat}
              onChange={(e) =>
                onChangeLocationContent({
                  ...locationContent,
                  lat: Number(e.target.value) || 0,
                })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Longitude</label>
            <input
              type="number"
              step="0.000001"
              value={locationContent.lng}
              onChange={(e) =>
                onChangeLocationContent({
                  ...locationContent,
                  lng: Number(e.target.value) || 0,
                })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">GPS Label</label>
            <input
              type="text"
              value={locationContent.gpsLabel}
              onChange={(e) =>
                onChangeLocationContent({ ...locationContent, gpsLabel: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Map Title (Accessibility)</label>
            <input
              type="text"
              value={locationContent.mapTitle}
              onChange={(e) =>
                onChangeLocationContent({ ...locationContent, mapTitle: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Google Maps Listing URL</label>
            <input
              type="url"
              value={locationContent.googleMapsProfileUrl}
              onChange={(e) =>
                onChangeLocationContent({
                  ...locationContent,
                  googleMapsProfileUrl: e.target.value,
                })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 font-mono text-[11px]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Google Maps Directions URL</label>
            <input
              type="url"
              value={locationContent.googleMapsDirectionsUrl}
              onChange={(e) =>
                onChangeLocationContent({
                  ...locationContent,
                  googleMapsDirectionsUrl: e.target.value,
                })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 font-mono text-[11px]"
            />
          </div>
        </div>
      </div>

      {/* Nearby Landmarks CRUD */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <div className="flex items-center justify-between border-b border-[#202D29]/10 pb-2">
          <h3 className="font-display text-base text-[#202D29]">
            Nearby Landmarks &amp; Distances ({landmarks.length})
          </h3>
          <button
            type="button"
            onClick={() =>
              onChangeLandmarks([
                ...landmarks,
                {
                  id: `lm-${Date.now()}`,
                  name: 'New Landmark',
                  category: 'Transit',
                  approximateDistance: '~1 km',
                  description: 'Distance note...',
                },
              ])
            }
            className="px-2.5 py-1 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Landmark</span>
          </button>
        </div>

        <div className="space-y-2">
          {landmarks.map((lm, idx) => (
            <div key={lm.id || idx} className="p-3 bg-white border border-[#202D29]/12 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  value={lm.name}
                  onChange={(e) =>
                    onChangeLandmarks(
                      landmarks.map((l, i) => (i === idx ? { ...l, name: e.target.value } : l))
                    )
                  }
                  className="flex-1 min-w-[160px] h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20 font-medium"
                />
                <input
                  type="text"
                  value={lm.approximateDistance}
                  onChange={(e) =>
                    onChangeLandmarks(
                      landmarks.map((l, i) =>
                        i === idx ? { ...l, approximateDistance: e.target.value } : l
                      )
                    )
                  }
                  placeholder="Distance"
                  className="w-32 h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20"
                />
                <select
                  value={lm.category}
                  onChange={(e) =>
                    onChangeLandmarks(
                      landmarks.map((l, i) =>
                        i === idx
                          ? { ...l, category: e.target.value as LandmarkItem['category'] }
                          : l
                      )
                    )
                  }
                  className="h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20"
                >
                  <option value="Neighborhood">Neighborhood</option>
                  <option value="Transit">Transit</option>
                  <option value="Power Corridor">Power Corridor</option>
                </select>
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveLandmark(idx, -1)}
                    className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === landmarks.length - 1}
                    onClick={() => moveLandmark(idx, 1)}
                    className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={landmarks.length <= 1}
                    onClick={() => onChangeLandmarks(landmarks.filter((_, i) => i !== idx))}
                    className="w-7 h-7 border border-red-200 text-red-700 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <input
                type="text"
                value={lm.description}
                onChange={(e) =>
                  onChangeLandmarks(
                    landmarks.map((l, i) =>
                      i === idx ? { ...l, description: e.target.value } : l
                    )
                  )
                }
                className="w-full h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface ContactCmsEditorProps {
  pageCopy: PageCopyConfig;
  onChangePageCopy: (next: PageCopyConfig) => void;
  contactContent: ContactCopyContent;
  onChangeContactContent: (next: ContactCopyContent) => void;
  settings: EditableSiteSettings;
  onChangeSettings: (next: EditableSiteSettings) => void;
  canManageSettings: boolean;
}

export function ContactCmsEditor({
  pageCopy,
  onChangePageCopy,
  contactContent,
  onChangeContactContent,
  settings,
  onChangeSettings,
  canManageSettings,
}: ContactCmsEditorProps) {
  return (
    <div className="space-y-5">
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Contact Page Header &amp; Desk Copy
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Header Kicker</label>
            <input
              type="text"
              value={pageCopy.headerKicker}
              onChange={(e) => onChangePageCopy({ ...pageCopy, headerKicker: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Header Title</label>
            <input
              type="text"
              value={pageCopy.headerTitle}
              onChange={(e) => onChangePageCopy({ ...pageCopy, headerTitle: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Header Description</label>
            <textarea
              rows={2}
              value={pageCopy.headerDescription}
              onChange={(e) =>
                onChangePageCopy({ ...pageCopy, headerDescription: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Form Section Kicker</label>
            <input
              type="text"
              value={contactContent.formSectionKicker}
              onChange={(e) =>
                onChangeContactContent({
                  ...contactContent,
                  formSectionKicker: e.target.value,
                })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Form Section Title</label>
            <input
              type="text"
              value={contactContent.formSectionTitle}
              onChange={(e) =>
                onChangeContactContent({
                  ...contactContent,
                  formSectionTitle: e.target.value,
                })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Form Introduction</label>
            <textarea
              rows={2}
              value={contactContent.formIntro}
              onChange={(e) =>
                onChangeContactContent({ ...contactContent, formIntro: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Tariff Policy Notice</label>
            <input
              type="text"
              value={contactContent.tariffNote}
              onChange={(e) =>
                onChangeContactContent({ ...contactContent, tariffNote: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Desk Confirmation Guidance</label>
            <input
              type="text"
              value={contactContent.confirmationGuidance}
              onChange={(e) =>
                onChangeContactContent({
                  ...contactContent,
                  confirmationGuidance: e.target.value,
                })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
        </div>
      </div>

      {/* Reception Channels (Owner Editable) */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <div className="flex items-center justify-between border-b border-[#202D29]/10 pb-2">
          <h3 className="font-display text-base text-[#202D29]">
            Direct Reception Desk Channels
          </h3>
          {!canManageSettings && (
            <span className="text-[11px] text-amber-800">Owner-only edit</span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Mobile Number</label>
            <input
              type="text"
              disabled={!canManageSettings}
              value={settings.mobileDisplay}
              onChange={(e) => onChangeSettings({ ...settings, mobileDisplay: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">WhatsApp Digits</label>
            <input
              type="text"
              disabled={!canManageSettings}
              value={settings.whatsappDigits}
              onChange={(e) => onChangeSettings({ ...settings, whatsappDigits: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 font-mono disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Landline Display</label>
            <input
              type="text"
              disabled={!canManageSettings}
              value={settings.landlineDisplay}
              onChange={(e) => onChangeSettings({ ...settings, landlineDisplay: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Reception Email</label>
            <input
              type="email"
              disabled={!canManageSettings}
              value={settings.email}
              onChange={(e) => onChangeSettings({ ...settings, email: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 disabled:opacity-60"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

interface FaqCmsEditorProps {
  pageCopy: PageCopyConfig;
  onChangePageCopy: (next: PageCopyConfig) => void;
  faqConfig: FaqPageConfig;
  onChangeFaqConfig: (next: FaqPageConfig) => void;
  faqItems: FaqItem[];
  onChangeFaqItems: (next: FaqItem[]) => void;
}

export function FaqCmsEditor({
  pageCopy,
  onChangePageCopy,
  faqConfig,
  onChangeFaqConfig,
  faqItems,
  onChangeFaqItems,
}: FaqCmsEditorProps) {
  const moveFaq = (idx: number, dir: -1 | 1) => {
    const next = [...faqItems];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    onChangeFaqItems(next);
  };

  const toggleCategory = (cat: FaqItem['category']) => {
    const exists = faqConfig.visibleCategories.includes(cat);
    const next = exists
      ? faqConfig.visibleCategories.filter((c) => c !== cat)
      : [...faqConfig.visibleCategories, cat];
    onChangeFaqConfig({
      ...faqConfig,
      visibleCategories: next.length > 0 ? next : [cat],
    });
  };

  return (
    <div className="space-y-5">
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          FAQ Header, Categories &amp; Help Strip
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Header Kicker</label>
            <input
              type="text"
              value={pageCopy.headerKicker}
              onChange={(e) => onChangePageCopy({ ...pageCopy, headerKicker: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Header Title</label>
            <input
              type="text"
              value={pageCopy.headerTitle}
              onChange={(e) => onChangePageCopy({ ...pageCopy, headerTitle: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Header Description</label>
            <textarea
              rows={2}
              value={pageCopy.headerDescription}
              onChange={(e) =>
                onChangePageCopy({ ...pageCopy, headerDescription: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Escalation Card Title</label>
            <input
              type="text"
              value={faqConfig.escalationTitle}
              onChange={(e) =>
                onChangeFaqConfig({ ...faqConfig, escalationTitle: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Escalation CTA Label</label>
            <input
              type="text"
              value={faqConfig.escalationCtaLabel}
              onChange={(e) =>
                onChangeFaqConfig({ ...faqConfig, escalationCtaLabel: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Escalation Card Description</label>
            <input
              type="text"
              value={faqConfig.escalationDescription}
              onChange={(e) =>
                onChangeFaqConfig({ ...faqConfig, escalationDescription: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
        </div>

        <div className="pt-2 space-y-2">
          <p className="font-medium text-[#202D29]">Visible FAQ Filter Categories</p>
          <div className="flex flex-wrap gap-2">
            {FAQ_CATEGORIES.map((cat) => {
              const checked = faqConfig.visibleCategories.includes(cat);
              return (
                <label
                  key={cat}
                  className={`px-3 py-1.5 border text-xs inline-flex items-center gap-1.5 cursor-pointer ${
                    checked
                      ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                      : 'bg-white border-[#202D29]/20 text-[#202D29]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleCategory(cat)}
                    className="sr-only"
                  />
                  <span>{cat}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* FAQ Items CRUD */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <div className="flex items-center justify-between border-b border-[#202D29]/10 pb-2">
          <h3 className="font-display text-base text-[#202D29]">
            Questions &amp; Answers ({faqItems.length})
          </h3>
          <button
            type="button"
            onClick={() =>
              onChangeFaqItems([
                ...faqItems,
                {
                  id: `faq-${Date.now()}`,
                  category: 'Booking & Policies',
                  question: 'New FAQ Question',
                  answer: 'Reception policy details...',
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

        {faqItems.map((faq, idx) => (
          <div key={faq.id || idx} className="p-3 bg-white border border-[#202D29]/12 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <select
                  value={faq.category}
                  onChange={(e) =>
                    onChangeFaqItems(
                      faqItems.map((f, i) =>
                        i === idx
                          ? { ...f, category: e.target.value as FaqItem['category'] }
                          : f
                      )
                    )
                  }
                  className="h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20"
                >
                  {FAQ_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={faq.visible !== false}
                    onChange={(e) =>
                      onChangeFaqItems(
                        faqItems.map((f, i) =>
                          i === idx ? { ...f, visible: e.target.checked } : f
                        )
                      )
                    }
                    className="w-3.5 h-3.5 accent-[#202D29]"
                  />
                  <span>Visible</span>
                </label>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveFaq(idx, -1)}
                  className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === faqItems.length - 1}
                  onClick={() => moveFaq(idx, 1)}
                  className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={faqItems.length <= 1}
                  onClick={() => onChangeFaqItems(faqItems.filter((_, i) => i !== idx))}
                  className="w-7 h-7 border border-red-200 text-red-700 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>

            <input
              type="text"
              value={faq.question}
              onChange={(e) =>
                onChangeFaqItems(
                  faqItems.map((f, i) => (i === idx ? { ...f, question: e.target.value } : f))
                )
              }
              className="w-full h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 font-medium"
            />
            <textarea
              rows={2}
              value={faq.answer}
              onChange={(e) =>
                onChangeFaqItems(
                  faqItems.map((f, i) => (i === idx ? { ...f, answer: e.target.value } : f))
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

interface ReviewsTrustCmsEditorProps {
  trustConfig: TrustSectionConfig;
  onChangeTrustConfig: (next: TrustSectionConfig) => void;
  profiles: ExternalTrustProfileItem[];
  onChangeProfiles: (next: ExternalTrustProfileItem[]) => void;
}

export function ReviewsTrustCmsEditor({
  trustConfig,
  onChangeTrustConfig,
  profiles,
  onChangeProfiles,
}: ReviewsTrustCmsEditorProps) {
  const moveProfile = (idx: number, dir: -1 | 1) => {
    const next = [...profiles];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    onChangeProfiles(next);
  };

  return (
    <div className="space-y-5">
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#202D29]/10 pb-2">
          <h3 className="font-display text-base text-[#202D29]">
            External Review Directories &amp; Trust Section
          </h3>
          <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={trustConfig.visible}
              onChange={(e) =>
                onChangeTrustConfig({ ...trustConfig, visible: e.target.checked })
              }
              className="w-4 h-4 accent-[#202D29]"
            />
            <span>Show Section on Website</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Section Kicker</label>
            <input
              type="text"
              value={trustConfig.kicker}
              onChange={(e) =>
                onChangeTrustConfig({ ...trustConfig, kicker: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Section Headline</label>
            <input
              type="text"
              value={trustConfig.headline}
              onChange={(e) =>
                onChangeTrustConfig({ ...trustConfig, headline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Section Attribution Disclaimer</label>
            <textarea
              rows={2}
              value={trustConfig.description}
              onChange={(e) =>
                onChangeTrustConfig({ ...trustConfig, description: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Google Maps Rating Label</label>
            <input
              type="text"
              value={trustConfig.googleMapsRating}
              onChange={(e) =>
                onChangeTrustConfig({ ...trustConfig, googleMapsRating: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Google Maps Review Count Text</label>
            <input
              type="text"
              value={trustConfig.googleMapsReviewsLabel}
              onChange={(e) =>
                onChangeTrustConfig({
                  ...trustConfig,
                  googleMapsReviewsLabel: e.target.value,
                })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Justdial Rating Label</label>
            <input
              type="text"
              value={trustConfig.justdialRating}
              onChange={(e) =>
                onChangeTrustConfig({ ...trustConfig, justdialRating: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
        </div>
      </div>

      {/* External Directory Profile Cards CRUD */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <div className="flex items-center justify-between border-b border-[#202D29]/10 pb-2">
          <h3 className="font-display text-base text-[#202D29]">
            External Directory Listings ({profiles.length})
          </h3>
          <button
            type="button"
            onClick={() =>
              onChangeProfiles([
                ...profiles,
                {
                  platform: 'Directory Listing',
                  badgeLabel: 'Verified Listing',
                  description: 'External guest review directory.',
                  url: 'https://www.google.com/maps',
                  actionLabel: 'View Profile',
                  visible: true,
                },
              ])
            }
            className="px-2.5 py-1 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Directory Card</span>
          </button>
        </div>

        {profiles.map((prof, idx) => (
          <div key={`${prof.platform}-${idx}`} className="p-3 bg-white border border-[#202D29]/12 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#202D29]/10">
              <div className="flex items-center gap-2">
                <span className="font-medium text-[#202D29]">{prof.platform}</span>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prof.visible !== false}
                    onChange={(e) =>
                      onChangeProfiles(
                        profiles.map((p, i) =>
                          i === idx ? { ...p, visible: e.target.checked } : p
                        )
                      )
                    }
                    className="w-3.5 h-3.5 accent-[#202D29]"
                  />
                  <span>Visible</span>
                </label>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveProfile(idx, -1)}
                  className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === profiles.length - 1}
                  onClick={() => moveProfile(idx, 1)}
                  className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={profiles.length <= 1}
                  onClick={() => onChangeProfiles(profiles.filter((_, i) => i !== idx))}
                  className="w-7 h-7 border border-red-200 text-red-700 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={prof.platform}
                onChange={(e) =>
                  onChangeProfiles(
                    profiles.map((p, i) =>
                      i === idx ? { ...p, platform: e.target.value } : p
                    )
                  )
                }
                placeholder="Platform name"
                className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 font-medium"
              />
              <input
                type="text"
                value={prof.badgeLabel}
                onChange={(e) =>
                  onChangeProfiles(
                    profiles.map((p, i) =>
                      i === idx ? { ...p, badgeLabel: e.target.value } : p
                    )
                  )
                }
                placeholder="Rating badge text"
                className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
              />
              <input
                type="text"
                value={prof.actionLabel}
                onChange={(e) =>
                  onChangeProfiles(
                    profiles.map((p, i) =>
                      i === idx ? { ...p, actionLabel: e.target.value } : p
                    )
                  )
                }
                placeholder="CTA label"
                className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>

            <input
              type="url"
              value={prof.url}
              onChange={(e) =>
                onChangeProfiles(
                  profiles.map((p, i) => (i === idx ? { ...p, url: e.target.value } : p))
                )
              }
              placeholder="External directory URL"
              className="w-full h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 font-mono text-[11px]"
            />

            <textarea
              rows={2}
              value={prof.description}
              onChange={(e) =>
                onChangeProfiles(
                  profiles.map((p, i) =>
                    i === idx ? { ...p, description: e.target.value } : p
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

interface SeoCmsEditorProps {
  routeSeo: EditableSeoMap;
  onChangeRouteSeo: (next: EditableSeoMap) => void;
  assets: GalleryAssetRecord[];
}

export function SeoCmsEditor({ routeSeo, onChangeRouteSeo, assets }: SeoCmsEditorProps) {
  const routes = Object.keys(routeSeo);
  const [selectedRoute, setSelectedRoute] = useState<string>(routes[0] || '/');
  const activeCfg = routeSeo[selectedRoute] || routeSeo[routes[0]];

  const updateRoute = (patch: Partial<typeof activeCfg>) => {
    onChangeRouteSeo({
      ...routeSeo,
      [selectedRoute]: {
        ...activeCfg,
        ...patch,
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 pb-2 border-b border-[#202D29]/10">
        {routes.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setSelectedRoute(r)}
            className={`px-3 py-1.5 font-mono text-xs border cursor-pointer ${
              selectedRoute === r
                ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                : 'bg-[#FCFAF6] border-[#202D29]/15 text-[#202D29]'
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      {activeCfg && (
        <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#202D29]/10 pb-2">
            <div>
              <span className="font-mono font-semibold text-[#202D29] text-sm">
                Route: {selectedRoute}
              </span>
              <p className="text-[11px] text-[#6F7D70]">
                Updates document &lt;title&gt;, meta description, canonical URL, and OpenGraph/Twitter tags dynamically.
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(activeCfg.noIndex)}
                onChange={(e) => updateRoute({ noIndex: e.target.checked })}
                className="w-4 h-4 accent-[#202D29]"
              />
              <span>noindex, nofollow</span>
            </label>
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <label className="font-medium">SEO Title Tag</label>
              <span className="text-[11px] text-[#6F7D70] tabular-nums">
                {activeCfg.title.length} chars
              </span>
            </div>
            <input
              type="text"
              value={activeCfg.title}
              onChange={(e) => updateRoute({ title: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <label className="font-medium">Meta Description</label>
              <span className="text-[11px] text-[#6F7D70] tabular-nums">
                {activeCfg.description.length} chars
              </span>
            </div>
            <textarea
              rows={3}
              value={activeCfg.description}
              onChange={(e) => updateRoute({ description: e.target.value })}
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>

          <div>
            <label className="block font-medium mb-1">Canonical URL Override (Optional)</label>
            <input
              type="url"
              value={activeCfg.canonicalUrl || ''}
              onChange={(e) =>
                updateRoute({ canonicalUrl: e.target.value || undefined })
              }
              placeholder={`https://demohotelshriraminternationalwebsit.vercel.app${selectedRoute === '/' ? '' : selectedRoute}`}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 font-mono text-[11px]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Social OG Title (Optional)</label>
              <input
                type="text"
                value={activeCfg.ogTitle || ''}
                onChange={(e) => updateRoute({ ogTitle: e.target.value || undefined })}
                placeholder="Defaults to SEO Title"
                className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">OG Image Alt Text</label>
              <input
                type="text"
                value={activeCfg.ogImageAlt || ''}
                onChange={(e) => updateRoute({ ogImageAlt: e.target.value })}
                className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">
                Social OG Description (Optional)
              </label>
              <input
                type="text"
                value={activeCfg.ogDescription || ''}
                onChange={(e) =>
                  updateRoute({ ogDescription: e.target.value || undefined })
                }
                placeholder="Defaults to Meta Description"
                className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
              />
            </div>
          </div>

          <MediaPickerField
            label="OpenGraph / Social Share Image"
            value={activeCfg.ogImage}
            onChange={(src) => updateRoute({ ogImage: src || activeCfg.ogImage })}
            assets={assets}
            emptyOptionLabel="Keep existing OG share asset path"
          />
        </div>
      )}
    </div>
  );
}
