import { useRef, useState, type DragEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { useResolvedMediaSrc } from '../../hooks/useResolvedMediaSrc';
import { uploadLocalImageAsset } from '../../services/mediaResolver';
import type { GalleryAssetRecord, GalleryCategory, ImageSlotKey } from '../../types/admin';

const GALLERY_CATEGORIES: Exclude<GalleryCategory, 'All'>[] = [
  'Exterior',
  'Guest Room',
  'Platinum Cafe',
  'Hills Bar & Lounge',
  'Banquet',
  'Property Facilities',
];

const WEBSITE_SLOT_META: {
  slotKey: Exclude<ImageSlotKey, 'galleryOnly'>;
  label: string;
  usage: string;
}[] = [
  {
    slotKey: 'facadeBanner',
    label: 'Hero & Main Facade Banner',
    usage: 'Home Hero & Facade overview',
  },
  {
    slotKey: 'exteriorVertical',
    label: 'Exterior Building Portrait',
    usage: 'About & Location editorial frames',
  },
  {
    slotKey: 'gateEntrance',
    label: 'Main Gate & Arrival Portico',
    usage: 'Location & Contact arrival visual',
  },
  {
    slotKey: 'guestRoom',
    label: 'Furnished AC Guest Room',
    usage: 'Home Suites preview & Accommodation',
  },
  {
    slotKey: 'platinumCafe',
    label: 'Platinum Cafe Frontage',
    usage: 'Dining page & Home Dining section',
  },
  {
    slotKey: 'hillsBarLounge',
    label: 'Hills Bar & Lounge Interior',
    usage: 'Dining Lounge section',
  },
  {
    slotKey: 'banquetHall',
    label: 'Banquet & Conference Hall',
    usage: 'Banquet page & Home Gatherings',
  },
];

export interface MediaGalleryTabProps {
  serverToken: string | null;
}

function GalleryThumb({ src, alt }: { src: string; alt: string }) {
  const resolved = useResolvedMediaSrc(src);
  if (!resolved) {
    return (
      <div className="w-full h-full bg-[#EAE3D5] flex items-center justify-center text-[11px] text-[#6F7D70]">
        Loading...
      </div>
    );
  }
  return <img src={resolved} alt={alt} className="w-full h-full object-cover" />;
}

export function MediaGalleryTab({ serverToken }: MediaGalleryTabProps) {
  const { allGalleryAssets, images, saveGalleryAsset, removeGalleryAsset } = useSiteContent();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const slotFileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingSlotReplace, setPendingSlotReplace] = useState<Exclude<ImageSlotKey, 'galleryOnly'> | null>(
    null
  );

  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadCategory, setUploadCategory] =
    useState<Exclude<GalleryCategory, 'All'>>('Exterior');
  const [uploadSlot, setUploadSlot] = useState<ImageSlotKey>('galleryOnly');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [notice, setNotice] = useState('');

  const [categoryFilter, setCategoryFilter] = useState<GalleryCategory>('All');
  const [editingAsset, setEditingAsset] = useState<GalleryAssetRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleFilesSelected = async (
    files: FileList | null,
    forcedSlot?: ImageSlotKey
  ) => {
    if (!files || files.length === 0) return;
    setUploadError('');
    setUploading(true);
    try {
      let currentOrderBase = allGalleryAssets.length;
      const targetSlot = forcedSlot || uploadSlot;

      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const uploaded = await uploadLocalImageAsset({
          file,
          adminBearerToken: serverToken,
        });

        const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        const title =
          uploadTitle.trim() && files.length === 1
            ? uploadTitle.trim()
            : uploadTitle.trim()
              ? `${uploadTitle.trim()} (${i + 1})`
              : baseName || 'Hotel Shri Ram International Photo';

        const caption =
          uploadCaption.trim() ||
          `Uploaded hotel photograph — ${uploadCategory} at Hotel Shri Ram International, Anpara.`;

        const slotForItem: ImageSlotKey =
          targetSlot !== 'galleryOnly' && i === 0 ? targetSlot : 'galleryOnly';

        const newAsset: GalleryAssetRecord = {
          id: uploaded.mediaId || `photo-${Date.now()}-${i}`,
          src: uploaded.src,
          ...(uploaded.mediaId ? { mediaId: uploaded.mediaId } : {}),
          slotKey: slotForItem,
          title: title.slice(0, 120),
          alt: `${title} — Hotel Shri Ram International Anpara`.slice(0, 200),
          caption: caption.slice(0, 320),
          category: uploadCategory,
          width: uploaded.width,
          height: uploaded.height,
          orientation: uploaded.orientation,
          sortOrder: currentOrderBase++,
          visible: true,
        };

        await saveGalleryAsset(newAsset);
      }

      setUploadTitle('');
      setUploadCaption('');
      setNotice(
        `${files.length} photo${files.length > 1 ? 's' : ''} compressed, saved, and published to website gallery.`
      );
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to process selected image file.'
      );
    } finally {
      setUploading(false);
      setPendingSlotReplace(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (slotFileInputRef.current) slotFileInputRef.current.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    void handleFilesSelected(e.dataTransfer.files);
  };

  const handleMoveOrder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= allGalleryAssets.length) return;
    const current = allGalleryAssets[index];
    const swap = allGalleryAssets[targetIdx];
    await saveGalleryAsset({ ...current, sortOrder: targetIdx });
    await saveGalleryAsset({ ...swap, sortOrder: index });
    setNotice('Gallery display order updated.');
  };

  const handleAssignExistingSlot = async (
    slotKey: Exclude<ImageSlotKey, 'galleryOnly'>,
    assetId: string
  ) => {
    const asset = allGalleryAssets.find((item) => item.id === assetId);
    if (!asset) return;
    await saveGalleryAsset({ ...asset, slotKey, visible: true });
    setNotice(`Assigned "${asset.title}" to primary website slot.`);
  };

  const filteredAssets =
    categoryFilter === 'All'
      ? allGalleryAssets
      : allGalleryAssets.filter((item) => item.category === categoryFilter);

  return (
    <div className="space-y-8">
      {/* Hidden input for direct 1-click slot replacement */}
      <input
        ref={slotFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          if (pendingSlotReplace) {
            void handleFilesSelected(e.target.files, pendingSlotReplace);
          }
        }}
      />

      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="text-emerald-800 hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* LOCAL DEVICE UPLOADER */}
      <section className="bg-white border border-[#202D29]/12 p-5 sm:p-6 space-y-5">
        <div className="pb-4 border-b border-[#202D29]/10">
          <p className="text-xs font-medium text-[#8C7046]">Local Photo Uploader</p>
          <h2 className="font-display text-xl text-[#202D29] mt-0.5">
            Upload Hotel Photographs from Phone or Computer
          </h2>
          <p className="text-xs text-[#525852] mt-1">
            Selected images are automatically resized and optimized in your browser before publishing
            to the live website and photo gallery.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#525852] mb-1">
              Gallery Category
            </label>
            <select
              value={uploadCategory}
              onChange={(e) =>
                setUploadCategory(e.target.value as Exclude<GalleryCategory, 'All'>)
              }
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
            >
              {GALLERY_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#525852] mb-1">
              Website Placement Slot
            </label>
            <select
              value={uploadSlot}
              onChange={(e) => setUploadSlot(e.target.value as ImageSlotKey)}
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
            >
              <option value="galleryOnly">Photo Gallery Only</option>
              {WEBSITE_SLOT_META.map((slot) => (
                <option key={slot.slotKey} value={slot.slotKey}>
                  {slot.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#525852] mb-1">
              Photo Title (Optional)
            </label>
            <input
              type="text"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="e.g. Second Floor AC Suite"
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#525852] mb-1">
              Short Caption (Optional)
            </label>
            <input
              type="text"
              value={uploadCaption}
              onChange={(e) => setUploadCaption(e.target.value)}
              placeholder="Shown below lightbox preview"
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
            />
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
            dragActive
              ? 'border-[#A88A5C] bg-[#F2EEE5]'
              : 'border-[#202D29]/20 bg-[#FCFAF6]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => void handleFilesSelected(e.target.files)}
          />
          <UploadCloud className="w-8 h-8 text-[#8C7046] mx-auto mb-2.5" strokeWidth={1.6} />
          <p className="text-sm font-medium text-[#202D29]">
            Drag and drop JPEG, PNG, or WebP photos here
          </p>
          <p className="text-xs text-[#6F7D70] mt-1">
            Supports single or multi-photo upload up to 15 MB per source image.
          </p>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 min-h-[44px] px-5 py-2.5 bg-[#202D29] text-[#FCFAF6] text-xs font-medium hover:bg-[#2F413B] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
          >
            {uploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Optimizing &amp; Uploading...</span>
              </>
            ) : (
              <>
                <ImagePlus className="w-4 h-4" />
                <span>Choose Local Image Files</span>
              </>
            )}
          </button>
        </div>

        {uploadError && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-3">
            {uploadError}
          </p>
        )}
      </section>

      {/* 7 PRIMARY WEBSITE PHOTO SLOTS */}
      <section className="space-y-4">
        <div>
          <p className="text-xs font-medium text-[#8C7046]">Primary Website Sections</p>
          <h3 className="font-display text-xl text-[#202D29]">
            Assign &amp; Replace Core Page Photographs (7 Slots)
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {WEBSITE_SLOT_META.map((slot) => {
            const activeAsset = images[slot.slotKey];
            return (
              <div
                key={slot.slotKey}
                className="bg-white border border-[#202D29]/12 flex flex-col justify-between overflow-hidden"
              >
                <div>
                  <div className="aspect-[16/10] bg-[#EAE3D5] overflow-hidden">
                    <GalleryThumb src={activeAsset.src} alt={activeAsset.alt} />
                  </div>
                  <div className="p-3.5 space-y-1">
                    <p className="text-xs font-semibold text-[#202D29]">{slot.label}</p>
                    <p className="text-[11px] text-[#6F7D70]">{slot.usage}</p>
                    <p className="text-[11px] text-[#525852] truncate pt-1">
                      Active: <strong>{activeAsset.title}</strong>
                    </p>
                  </div>
                </div>

                <div className="p-3.5 pt-0 space-y-2">
                  <select
                    aria-label={`Select gallery photo for ${slot.label}`}
                    value={activeAsset.id}
                    onChange={(e) => void handleAssignExistingSlot(slot.slotKey, e.target.value)}
                    className="w-full h-9 px-2 bg-[#FCFAF6] border border-[#202D29]/15 text-xs"
                  >
                    {allGalleryAssets.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingSlotReplace(slot.slotKey);
                      slotFileInputRef.current?.click();
                    }}
                    className="w-full min-h-[38px] px-3 py-1.5 border border-[#202D29]/20 text-xs font-medium text-[#202D29] hover:border-[#A88A5C] hover:bg-[#FCFAF6] cursor-pointer"
                  >
                    Upload &amp; Replace Photo
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* FULL GALLERY LIBRARY */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#8C7046]">
              Photo Gallery Manager ({allGalleryAssets.length} Assets)
            </p>
            <h3 className="font-display text-xl text-[#202D29]">
              Show, Hide, Reorder &amp; Edit Gallery Photographs
            </h3>
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as GalleryCategory)}
            className="h-10 px-3 bg-white border border-[#202D29]/15 text-xs text-[#242724]"
          >
            <option value="All">All Categories</option>
            {GALLERY_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAssets.map((asset) => {
            const globalIndex = allGalleryAssets.findIndex((i) => i.id === asset.id);
            return (
              <div
                key={asset.id}
                className={`bg-white border flex flex-col justify-between overflow-hidden ${
                  asset.visible ? 'border-[#202D29]/12' : 'border-amber-300 opacity-75'
                }`}
              >
                <div>
                  <div className="aspect-[16/10] bg-[#EAE3D5] relative overflow-hidden">
                    <GalleryThumb src={asset.src} alt={asset.alt} />
                  </div>
                  <div className="p-4 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-display text-base text-[#202D29] leading-snug">
                        {asset.title}
                      </p>
                      <span className="text-[11px] text-[#6F7D70] shrink-0">
                        {asset.visible ? 'Visible' : 'Hidden'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#8C7046]">
                      {asset.category}
                      {asset.slotKey !== 'galleryOnly' ? ` · Slot: ${asset.slotKey}` : ''}
                    </p>
                    <p className="text-xs text-[#525852] line-clamp-2">{asset.caption}</p>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-2 border-t border-[#202D29]/10 flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      disabled={globalIndex <= 0}
                      onClick={() => void handleMoveOrder(globalIndex, -1)}
                      aria-label="Move photo earlier"
                      className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={globalIndex === -1 || globalIndex >= allGalleryAssets.length - 1}
                      onClick={() => void handleMoveOrder(globalIndex, 1)}
                      aria-label="Move photo later"
                      className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void saveGalleryAsset({ ...asset, visible: !asset.visible })
                      }
                      aria-label={asset.visible ? 'Hide from gallery' : 'Show in gallery'}
                      className="h-8 px-2.5 border border-[#202D29]/15 text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      {asset.visible ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Hide</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Show</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingAsset(asset)}
                      className="h-8 px-2.5 border border-[#202D29]/15 text-xs inline-flex items-center gap-1 hover:border-[#A88A5C] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    {confirmDeleteId === asset.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await removeGalleryAsset(asset.id);
                          setConfirmDeleteId(null);
                          setNotice(`Removed "${asset.title}" from gallery.`);
                        }}
                        className="h-8 px-2.5 bg-red-700 text-white text-xs cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(asset.id)}
                        aria-label="Delete photo"
                        className="w-8 h-8 border border-red-200 text-red-700 hover:bg-red-50 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* EDIT PHOTO MODAL */}
      {editingAsset && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#202D29]/15 max-w-lg w-full p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#202D29]/10">
              <h3 className="font-display text-xl text-[#202D29]">Edit Photograph Details</h3>
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="w-9 h-9 inline-flex items-center justify-center text-[#525852] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">Title</label>
                <input
                  type="text"
                  value={editingAsset.title}
                  onChange={(e) =>
                    setEditingAsset({ ...editingAsset, title: e.target.value })
                  }
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#525852] mb-1">
                    Category
                  </label>
                  <select
                    value={editingAsset.category}
                    onChange={(e) =>
                      setEditingAsset({
                        ...editingAsset,
                        category: e.target.value as Exclude<GalleryCategory, 'All'>,
                      })
                    }
                    className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
                  >
                    {GALLERY_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#525852] mb-1">
                    Primary Slot Assignment
                  </label>
                  <select
                    value={editingAsset.slotKey}
                    onChange={(e) =>
                      setEditingAsset({
                        ...editingAsset,
                        slotKey: e.target.value as ImageSlotKey,
                      })
                    }
                    className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
                  >
                    <option value="galleryOnly">Photo Gallery Only</option>
                    {WEBSITE_SLOT_META.map((slot) => (
                      <option key={slot.slotKey} value={slot.slotKey}>
                        {slot.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">
                  Caption (shown in Photo Gallery)
                </label>
                <textarea
                  rows={2}
                  value={editingAsset.caption}
                  onChange={(e) =>
                    setEditingAsset({ ...editingAsset, caption: e.target.value })
                  }
                  className="w-full p-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#525852] mb-1">
                  Accessibility Alt Text
                </label>
                <input
                  type="text"
                  value={editingAsset.alt}
                  onChange={(e) =>
                    setEditingAsset({ ...editingAsset, alt: e.target.value })
                  }
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#202D29]/10">
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="min-h-[40px] px-4 py-2 border border-[#202D29]/20 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await saveGalleryAsset(editingAsset);
                  setNotice(`Updated "${editingAsset.title}".`);
                  setEditingAsset(null);
                }}
                className="min-h-[40px] px-5 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
