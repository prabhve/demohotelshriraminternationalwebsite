import { useMemo, useState, type ChangeEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import {
  deleteManagedStorageAsset,
  uploadMediaAsset,
} from '../../services/mediaResolver';
import type {
  GalleryAssetRecord,
  GalleryCategory,
  ImageSlotKey,
  MediaLibraryCategory,
} from '../../types/admin';
import { HotelImage } from '../ui/HotelImage';

const CORE_SLOTS: { key: ImageSlotKey; label: string; whereUsed: string }[] = [
  { key: 'facadeBanner', label: 'Hero & Exterior Facade Banner', whereUsed: 'Home Hero & SEO Banners' },
  { key: 'exteriorVertical', label: 'Exterior Elevation (Vertical)', whereUsed: 'About & Overview Section' },
  { key: 'gateEntrance', label: 'Gate & Portico Entrance', whereUsed: 'Home Arrival, Location & Facilities' },
  { key: 'guestRoom', label: 'Furnished AC Double Room', whereUsed: 'Accommodation Showcase & Home' },
  { key: 'platinumCafe', label: 'Platinum Cafe Entrance', whereUsed: 'Dining & Lounge Card' },
  { key: 'hillsBarLounge', label: 'Hills Bar & Lounge', whereUsed: 'Dining & Lounge Card' },
  { key: 'banquetHall', label: 'Banquet & Conference Hall', whereUsed: 'Banquet Page & Home Banner' },
  { key: 'galleryOnly', label: 'Gallery / Slideshow / Events Library', whereUsed: 'Gallery, Hero Slideshow & Events' },
];

const GALLERY_CATEGORIES: Exclude<GalleryCategory, 'All'>[] = [
  'Exterior',
  'Guest Room',
  'Platinum Cafe',
  'Hills Bar & Lounge',
  'Banquet',
  'Property Facilities',
];

const LIBRARY_CATEGORIES: MediaLibraryCategory[] = [
  'Hotel Exterior',
  'Entrance',
  'Guest Rooms',
  'Dining',
  'Platinum Cafe',
  'Hills Bar & Lounge',
  'Banquet Hall',
  'Facilities',
  'Events',
  'Gallery',
  'Homepage Hero',
  'Website Banners',
  'Videos',
  'Other',
];

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'N/A';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MediaGalleryTab({ serverToken }: { serverToken: string | null }) {
  const {
    allGalleryAssets,
    saveGalleryAsset,
    reorderGalleryAssets,
    removeGalleryAsset,
    firebaseUser,
  } = useSiteContent();

  const [mediaFilter, setMediaFilter] = useState<'all' | 'image' | 'video'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Upload state
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] =
    useState<Exclude<GalleryCategory, 'All'>>('Guest Room');
  const [uploadLibCategory, setUploadLibCategory] =
    useState<MediaLibraryCategory>('Guest Rooms');
  const [uploadSlot, setUploadSlot] = useState<ImageSlotKey>('galleryOnly');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);

  // Edit drawer & notifications
  const [editingAsset, setEditingAsset] = useState<GalleryAssetRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const filteredAssets = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allGalleryAssets.filter((item) => {
      if (mediaFilter !== 'all' && (item.mediaType || 'image') !== mediaFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.caption.toLowerCase().includes(q) ||
        (item.libraryCategory || '').toLowerCase().includes(q) ||
        item.slotKey.toLowerCase().includes(q)
      );
    });
  }, [allGalleryAssets, categoryFilter, mediaFilter, searchTerm]);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setUploadProgress(0);
    setErrorMsg('');
    setNotice('');

    try {
      const res = await uploadMediaAsset({
        file,
        adminBearerToken: serverToken,
        onProgress: (pct) => setUploadProgress(pct),
      });

      const title =
        uploadTitle.trim() ||
        file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 80) ||
        'Hotel Media Asset';

      const newAsset: GalleryAssetRecord = {
        id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        mediaType: res.mediaType,
        src: res.src,
        mediaId: res.mediaId,
        storagePath: res.storagePath,
        slotKey: res.mediaType === 'video' ? 'galleryOnly' : uploadSlot,
        libraryCategory: res.mediaType === 'video' ? 'Videos' : uploadLibCategory,
        alt: `${title} at Hotel Shri Ram International, Anpara`,
        title,
        caption: `${title} · Hotel Shri Ram International, Anpara`,
        category: uploadCategory,
        width: res.width,
        height: res.height,
        byteSize: res.byteSize,
        durationSec: res.durationSec,
        orientation: res.orientation,
        featured: false,
        sortOrder: allGalleryAssets.length,
        visible: true,
      };

      await saveGalleryAsset(newAsset);
      setUploadTitle('');
      setNotice(
        `Uploaded ${res.mediaType === 'video' ? 'video' : 'image'} "${title}" (${res.storageTier.replace('_', ' ')}).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  const handleAssignSlot = async (asset: GalleryAssetRecord, nextSlot: ImageSlotKey) => {
    setErrorMsg('');
    try {
      await saveGalleryAsset({ ...asset, slotKey: nextSlot });
      setNotice(`Assigned "${asset.title}" to ${nextSlot}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update slot assignment.');
    }
  };

  const handleToggleVisibility = async (asset: GalleryAssetRecord) => {
    setErrorMsg('');
    try {
      await saveGalleryAsset({ ...asset, visible: !asset.visible });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update visibility.');
    }
  };

  const handleMove = async (indexInAll: number, dir: -1 | 1) => {
    const targetIdx = indexInAll + dir;
    if (targetIdx < 0 || targetIdx >= allGalleryAssets.length) return;
    const ids = allGalleryAssets.map((a) => a.id);
    const [moved] = ids.splice(indexInAll, 1);
    ids.splice(targetIdx, 0, moved);
    try {
      await reorderGalleryAssets(ids);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reorder gallery.');
    }
  };

  const handleDeleteAsset = async (asset: GalleryAssetRecord) => {
    setErrorMsg('');
    try {
      if (asset.storagePath) {
        await deleteManagedStorageAsset(asset.storagePath);
      }
      await removeGalleryAsset(asset.id);
      setConfirmDeleteId(null);
      if (editingAsset?.id === asset.id) setEditingAsset(null);
      setNotice(`Deleted "${asset.title}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete media asset.');
    }
  };

  const handleCopySrc = async (asset: GalleryAssetRecord) => {
    try {
      await navigator.clipboard.writeText(asset.src);
      setCopiedId(asset.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSaveDetails = async () => {
    if (!editingAsset) return;
    setErrorMsg('');
    try {
      await saveGalleryAsset(editingAsset);
      setNotice(`Updated media details for "${editingAsset.title}".`);
      setEditingAsset(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save asset metadata.');
    }
  };

  return (
    <div className="space-y-6">
      {!firebaseUser && (
        <div className="p-3 bg-amber-50 border border-amber-200 text-xs text-amber-950">
          Connect Google Admin Sign-In above to upload videos (MP4/WebM/MOV) or persist large
          photos in Firebase Storage across all devices.
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">{errorMsg}</div>
      )}
      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Upload Box */}
      <div className="bg-white border border-[#202D29]/12 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#202D29]/10 pb-3">
          <div>
            <h2 className="font-display text-lg text-[#202D29]">
              Local Photo &amp; Video Uploader
            </h2>
            <p className="text-xs text-[#6F7D70]">
              Images auto-optimize to WebP/JPEG (up to 20 MB). Videos support MP4, WebM, and MOV
              (up to 40 MB).
            </p>
          </div>
          {uploadProgress !== null && (
            <span className="font-mono text-xs font-medium text-[#202D29] tabular-nums">
              Uploading: {uploadProgress}%
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-medium text-[#242724] mb-1">Media Title</label>
            <input
              type="text"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="e.g. Second Floor Corridor / Lobby"
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
            />
          </div>

          <div>
            <label className="block font-medium text-[#242724] mb-1">Gallery Filter Tag</label>
            <select
              value={uploadCategory}
              onChange={(e) =>
                setUploadCategory(e.target.value as Exclude<GalleryCategory, 'All'>)
              }
              className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
            >
              {GALLERY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-[#242724] mb-1">Library Category</label>
            <select
              value={uploadLibCategory}
              onChange={(e) => setUploadLibCategory(e.target.value as MediaLibraryCategory)}
              className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
            >
              {LIBRARY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-[#242724] mb-1">
              Assign Website Slot (Photos)
            </label>
            <select
              value={uploadSlot}
              onChange={(e) => setUploadSlot(e.target.value as ImageSlotKey)}
              className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
            >
              {CORE_SLOTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex flex-col sm:flex-row items-center justify-center gap-3 p-5 border border-dashed border-[#A88A5C] bg-[#FCFAF6] hover:bg-[#F2EEE5] transition-colors cursor-pointer text-xs text-[#202D29]">
          <Upload className="w-5 h-5 text-[#8C7046]" />
          <span className="font-medium">
            {uploading
              ? 'Uploading to Firebase Storage...'
              : 'Choose Photo or Video from Computer / Mobile Device'}
          </span>
          <input
            type="file"
            accept="image/*,video/mp4,video/webm,video/quicktime"
            disabled={uploading}
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
          />
        </label>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-[#202D29]/12 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-[#6F7D70] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search title, caption, slot..."
              className="w-full h-9 pl-8 pr-3 bg-[#FCFAF6] border border-[#202D29]/20"
            />
          </div>

          <div className="inline-flex border border-[#202D29]/20">
            {(['all', 'image', 'video'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setMediaFilter(kind)}
                className={`px-3 h-9 text-xs cursor-pointer ${
                  mediaFilter === kind
                    ? 'bg-[#202D29] text-[#FCFAF6]'
                    : 'bg-white text-[#242724]'
                }`}
              >
                {kind === 'all' ? 'All Media' : kind === 'image' ? 'Photos' : 'Videos'}
              </button>
            ))}
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
          >
            <option value="all">All Categories</option>
            {GALLERY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <span className="text-[#6F7D70] tabular-nums">
          {filteredAssets.length} / {allGalleryAssets.length} assets
        </span>
      </div>

      {/* Assets Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredAssets.map((asset) => {
          const idxAll = allGalleryAssets.findIndex((a) => a.id === asset.id);
          const isVideo = asset.mediaType === 'video';
          return (
            <div
              key={asset.id}
              className={`bg-white border ${
                asset.visible ? 'border-[#202D29]/12' : 'border-amber-300 opacity-80'
              } flex flex-col`}
            >
              <div className="aspect-[16/10] bg-[#1D2421] relative overflow-hidden">
                {isVideo ? (
                  <video
                    src={asset.src}
                    controls
                    preload="metadata"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <HotelImage
                    src={asset.src}
                    alt={asset.alt}
                    containerClassName="w-full h-full"
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute top-2 left-2 px-2 py-0.5 bg-[#202D29]/85 text-[#FCFAF6] text-[10px] inline-flex items-center gap-1">
                  {isVideo ? <Film className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                  <span>{asset.category}</span>
                </div>
                {!asset.visible && (
                  <div className="absolute top-2 right-2 px-2 py-0.5 bg-amber-900/90 text-white text-[10px]">
                    Hidden
                  </div>
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between space-y-3 text-xs">
                <div>
                  <p className="font-medium text-[#202D29] truncate">{asset.title}</p>
                  <p className="text-[11px] text-[#6F7D70] mt-0.5 tabular-nums">
                    {asset.width}×{asset.height}
                    {asset.byteSize ? ` · ${formatBytes(asset.byteSize)}` : ''}
                    {asset.durationSec ? ` · ${asset.durationSec}s` : ''}
                  </p>
                  {asset.libraryCategory && (
                    <p className="text-[11px] text-[#8C7046] mt-0.5">{asset.libraryCategory}</p>
                  )}
                </div>

                {!isVideo && (
                  <div>
                    <label className="block text-[10px] text-[#6F7D70] mb-1">
                      Website Slot Assignment
                    </label>
                    <select
                      value={asset.slotKey}
                      onChange={(e) =>
                        void handleAssignSlot(asset, e.target.value as ImageSlotKey)
                      }
                      className="w-full h-9 px-2 bg-[#FCFAF6] border border-[#202D29]/20 text-[11px]"
                    >
                      {CORE_SLOTS.map((s) => (
                        <option key={s.key} value={s.key}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-[#202D29]/10">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleMove(idxAll, -1)}
                      disabled={idxAll <= 0}
                      title="Move up"
                      className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMove(idxAll, 1)}
                      disabled={idxAll >= allGalleryAssets.length - 1}
                      title="Move down"
                      className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleVisibility(asset)}
                      title={asset.visible ? 'Hide from public gallery' : 'Show in public gallery'}
                      className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
                    >
                      {asset.visible ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopySrc(asset)}
                      title="Copy asset URL / reference"
                      className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingAsset({ ...asset })}
                      title="Edit details"
                      className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {confirmDeleteId === asset.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDeleteAsset(asset)}
                        className="px-2 py-1 bg-red-700 text-white text-[10px] cursor-pointer"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 border border-[#202D29]/20 text-[10px] cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(asset.id)}
                      aria-label={`Delete ${asset.title}`}
                      className="w-8 h-8 border border-[#202D29]/15 text-[#6F7D70] hover:text-red-700 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {copiedId === asset.id && (
                  <p className="text-[10px] text-emerald-700">Copied URL to clipboard.</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit Asset Metadata Modal */}
      {editingAsset && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#202D29]/15 max-w-lg w-full p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#202D29]/10">
              <h3 className="font-display text-lg text-[#202D29]">Edit Media Metadata</h3>
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-medium mb-1">Title</label>
                <input
                  type="text"
                  value={editingAsset.title}
                  onChange={(e) =>
                    setEditingAsset((prev) => (prev ? { ...prev, title: e.target.value } : null))
                  }
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Gallery Category</label>
                  <select
                    value={editingAsset.category}
                    onChange={(e) =>
                      setEditingAsset((prev) =>
                        prev
                          ? {
                              ...prev,
                              category: e.target.value as Exclude<GalleryCategory, 'All'>,
                            }
                          : null
                      )
                    }
                    className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                  >
                    {GALLERY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium mb-1">Library Folder</label>
                  <select
                    value={editingAsset.libraryCategory || 'Gallery'}
                    onChange={(e) =>
                      setEditingAsset((prev) =>
                        prev
                          ? { ...prev, libraryCategory: e.target.value as MediaLibraryCategory }
                          : null
                      )
                    }
                    className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                  >
                    {LIBRARY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">Alt Text (Accessibility &amp; SEO)</label>
                <input
                  type="text"
                  value={editingAsset.alt}
                  onChange={(e) =>
                    setEditingAsset((prev) => (prev ? { ...prev, alt: e.target.value } : null))
                  }
                  className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>

              <div>
                <label className="block font-medium mb-1">Caption</label>
                <textarea
                  rows={2}
                  value={editingAsset.caption}
                  onChange={(e) =>
                    setEditingAsset((prev) => (prev ? { ...prev, caption: e.target.value } : null))
                  }
                  className="w-full p-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingAsset.featured)}
                  onChange={(e) =>
                    setEditingAsset((prev) =>
                      prev ? { ...prev, featured: e.target.checked } : null
                    )
                  }
                  className="w-4 h-4 accent-[#202D29]"
                />
                <span>Mark as Featured Highlight</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#202D29]/10">
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="px-4 h-10 border border-[#202D29]/20 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveDetails()}
                className="px-4 h-10 bg-[#202D29] text-[#FCFAF6] font-medium cursor-pointer"
              >
                Save Metadata
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
