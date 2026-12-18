import { useState, type ChangeEvent } from 'react';
import {
  Calendar,
  CheckCircle2,
  Eye,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { uploadMediaAsset } from '../../services/mediaResolver';
import type { EventPlacement, EventRecord, EventStatus } from '../../types/admin';

const PLACEMENT_OPTIONS: { key: EventPlacement; label: string }[] = [
  { key: 'homepage', label: 'Homepage Events Section' },
  { key: 'banquet', label: 'Banquet & Gatherings Page' },
  { key: 'events_listing', label: 'General Events Showcase' },
  { key: 'gallery', label: 'Gallery Page Highlight' },
  { key: 'announcement', label: 'Top Header Announcement Bar' },
];

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

function emptyEvent(): EventRecord {
  const id = `evt-${Date.now()}`;
  return {
    id,
    slug: `event-${Date.now()}`,
    title: '',
    description: '',
    eventDate: new Date().toISOString().slice(0, 10),
    eventTime: '18:00 onwards',
    location: 'Indoor AC Banquet & Conference Hall',
    category: 'Special Event',
    bannerImage: '/assets/hotel/banquet/banquet-conference-hall.jpg',
    galleryImages: [],
    videoUrl: '',
    ctaLabel: 'Enquire About This Event',
    ctaPath: '/contact',
    expectedGuestCount: '',
    requirements: '',
    status: 'draft',
    placements: ['homepage', 'banquet'],
    publishStartAt: '',
    publishEndAt: '',
    seoTitle: '',
    seoDescription: '',
  };
}

export function EventsTab({ serverToken }: { serverToken: string | null }) {
  const { events, allGalleryAssets, saveEvent, deleteEvent, images } = useSiteContent();

  const [editing, setEditing] = useState<EventRecord>(() => emptyEvent());
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleBannerUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setErrorMsg('');
    try {
      const result = await uploadMediaAsset({
        file,
        adminBearerToken: serverToken,
      });
      if (result.mediaType === 'video') {
        setEditing((prev) => ({ ...prev, videoUrl: result.src }));
        setNotice('Uploaded event video clip.');
      } else {
        setEditing((prev) => ({ ...prev, bannerImage: result.src }));
        setNotice('Uploaded event banner image.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const togglePlacement = (placement: EventPlacement) => {
    setEditing((prev) => {
      const exists = prev.placements.includes(placement);
      return {
        ...prev,
        placements: exists
          ? prev.placements.filter((p) => p !== placement)
          : [...prev.placements, placement],
      };
    });
  };

  const toggleGalleryImage = (src: string) => {
    setEditing((prev) => {
      const exists = prev.galleryImages.includes(src);
      return {
        ...prev,
        galleryImages: exists
          ? prev.galleryImages.filter((s) => s !== src)
          : [...prev.galleryImages, src],
      };
    });
  };

  const handleSave = async () => {
    setErrorMsg('');
    setNotice('');
    if (editing.title.trim().length < 2) {
      setErrorMsg('Event title must be at least 2 characters.');
      return;
    }
    const cleanSlug = slugify(editing.slug || editing.title) || editing.id;
    setSaving(true);
    try {
      await saveEvent({
        ...editing,
        slug: cleanSlug,
        bannerImage: editing.bannerImage || images.banquetHall.src,
      });
      setNotice(`Saved event "${editing.title}" (${editing.status}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save event.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg('');
    try {
      await deleteEvent(id);
      setConfirmDeleteId(null);
      if (editing.id === id) {
        setEditing(emptyEvent());
      }
      setNotice('Event removed from cloud.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete event.');
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left List */}
      <div className="xl:col-span-4 bg-white border border-[#202D29]/12 p-4 space-y-3">
        <div className="flex items-center justify-between pb-3 border-b border-[#202D29]/10">
          <div>
            <h2 className="font-display text-lg text-[#202D29]">Hotel Events</h2>
            <p className="text-[11px] text-[#6F7D70] tabular-nums">{events.length} total</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditing(emptyEvent());
              setNotice('');
              setErrorMsg('');
            }}
            className="px-3 py-1.5 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Event</span>
          </button>
        </div>

        {events.length === 0 ? (
          <p className="text-xs text-[#6F7D70] py-6 text-center">
            No events created yet. Click &ldquo;New Event&rdquo; to publish festive dinners,
            conferences, or banquet packages.
          </p>
        ) : (
          <div className="space-y-2">
            {events.map((evt) => (
              <div
                key={evt.id}
                className={`p-3 border transition-colors ${
                  editing.id === evt.id
                    ? 'border-[#A88A5C] bg-[#F2EEE5]/70'
                    : 'border-[#202D29]/12 bg-[#FCFAF6]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(evt)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <p className="text-xs font-semibold text-[#202D29] truncate">{evt.title}</p>
                    <p className="text-[11px] text-[#6F7D70] mt-0.5 tabular-nums">
                      {evt.eventDate} · {evt.status.toUpperCase()}
                    </p>
                    <p className="text-[11px] text-[#8C7046] truncate mt-0.5">
                      {evt.placements.join(', ') || 'No placements'}
                    </p>
                  </button>

                  {confirmDeleteId === evt.id ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleDelete(evt.id)}
                        className="px-2 py-1 bg-red-700 text-white text-[10px] cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 border border-[#202D29]/20 text-[10px] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(evt.id)}
                      aria-label={`Delete ${evt.title}`}
                      className="p-1.5 text-[#6F7D70] hover:text-red-700 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right Editor Form */}
      <div className="xl:col-span-8 bg-white border border-[#202D29]/12 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#202D29]/10">
          <div>
            <p className="text-xs text-[#8C7046] font-mono">{editing.id}</p>
            <h2 className="font-display text-xl text-[#202D29]">
              {editing.title || 'Create / Edit Event'}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="min-h-[42px] px-4 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium hover:bg-[#2F413B] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving Event...' : 'Save & Sync Event'}</span>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-medium text-[#242724] mb-1">Event Title *</label>
            <input
              type="text"
              value={editing.title}
              onChange={(e) => {
                const title = e.target.value;
                setEditing((prev) => ({
                  ...prev,
                  title,
                  slug: prev.slug.startsWith('event-') ? slugify(title) || prev.slug : prev.slug,
                }));
              }}
              placeholder="e.g. Winter Corporate Meet & Banquet Showcase"
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
            />
          </div>

          <div>
            <label className="block font-medium text-[#242724] mb-1">URL Slug</label>
            <input
              type="text"
              value={editing.slug}
              onChange={(e) => setEditing((prev) => ({ ...prev, slug: e.target.value }))}
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 font-mono"
            />
          </div>

          <div>
            <label className="block font-medium text-[#242724] mb-1">Publication Status</label>
            <select
              value={editing.status}
              onChange={(e) =>
                setEditing((prev) => ({ ...prev, status: e.target.value as EventStatus }))
              }
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
            >
              <option value="draft">Draft (Hidden from Public)</option>
              <option value="scheduled">Scheduled</option>
              <option value="published">Published Live on Website</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-[#242724] mb-1">Category</label>
            <input
              type="text"
              value={editing.category}
              onChange={(e) => setEditing((prev) => ({ ...prev, category: e.target.value }))}
              placeholder="Banquet Package / Festive Dining / Conference"
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
            />
          </div>

          <div>
            <label className="block font-medium text-[#242724] mb-1">Event Date</label>
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-[#6F7D70] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="date"
                value={editing.eventDate}
                onChange={(e) => setEditing((prev) => ({ ...prev, eventDate: e.target.value }))}
                className="w-full h-10 pl-8 pr-3 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-[#242724] mb-1">Time &amp; Schedule</label>
            <input
              type="text"
              value={editing.eventTime}
              onChange={(e) => setEditing((prev) => ({ ...prev, eventTime: e.target.value }))}
              placeholder="e.g. 6:30 PM onwards"
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
            />
          </div>

          <div>
            <label className="block font-medium text-[#242724] mb-1">Location / Venue</label>
            <input
              type="text"
              value={editing.location}
              onChange={(e) => setEditing((prev) => ({ ...prev, location: e.target.value }))}
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
            />
          </div>

          <div>
            <label className="block font-medium text-[#242724] mb-1">Expected Guest Count</label>
            <input
              type="text"
              value={editing.expectedGuestCount || ''}
              onChange={(e) =>
                setEditing((prev) => ({ ...prev, expectedGuestCount: e.target.value }))
              }
              placeholder="e.g. 80–150 Guests"
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
            />
          </div>
        </div>

        <div className="text-xs">
          <label className="block font-medium text-[#242724] mb-1">Event Description</label>
          <textarea
            rows={4}
            value={editing.description}
            onChange={(e) => setEditing((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Describe catering, hall arrangements, inclusions, or special timing..."
            className="w-full p-3 bg-[#FCFAF6] border border-[#202D29]/20"
          />
        </div>

        {/* Website Placement Controls */}
        <div className="p-4 bg-[#FCFAF6] border border-[#202D29]/12 space-y-2.5 text-xs">
          <p className="font-medium text-[#202D29]">Where Should This Event Appear?</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PLACEMENT_OPTIONS.map((opt) => (
              <label key={opt.key} className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.placements.includes(opt.key)}
                  onChange={() => togglePlacement(opt.key)}
                  className="w-4 h-4 accent-[#202D29]"
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Media Selection & Upload */}
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="font-medium text-[#242724]">Banner Photo / Video Clip</label>
            <label className="px-3 py-1.5 border border-[#202D29]/25 bg-[#FCFAF6] hover:border-[#A88A5C] inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Uploading...' : 'Upload Photo or Video'}</span>
              <input
                type="file"
                accept="image/*,video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={(e) => void handleBannerUpload(e)}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[#6F7D70] mb-1">
                Select Existing Media Asset for Banner
              </label>
              <select
                value={editing.bannerImage}
                onChange={(e) => setEditing((prev) => ({ ...prev, bannerImage: e.target.value }))}
                className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
              >
                {allGalleryAssets
                  .filter((a) => a.mediaType !== 'video')
                  .map((a) => (
                    <option key={a.id} value={a.src}>
                      {a.title} ({a.category})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#6F7D70] mb-1">
                Optional Video URL
              </label>
              <input
                type="text"
                value={editing.videoUrl || ''}
                onChange={(e) => setEditing((prev) => ({ ...prev, videoUrl: e.target.value }))}
                placeholder="Uploaded video URL or MP4 path"
                className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>
          </div>

          <div>
            <p className="text-[11px] text-[#6F7D70] mb-1.5">
              Optional Event Gallery Photos ({editing.galleryImages.length} selected)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {allGalleryAssets
                .filter((a) => a.mediaType !== 'video')
                .slice(0, 12)
                .map((asset) => {
                  const chosen = editing.galleryImages.includes(asset.src);
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => toggleGalleryImage(asset.src)}
                      className={`px-2.5 py-1 border text-[11px] cursor-pointer ${
                        chosen
                          ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                          : 'bg-[#FCFAF6] text-[#242724] border-[#202D29]/15'
                      }`}
                    >
                      {asset.title}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>

        {/* CTA & SEO */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-[#202D29]/10">
          <div>
            <label className="block font-medium text-[#242724] mb-1">CTA Button Label</label>
            <input
              type="text"
              value={editing.ctaLabel}
              onChange={(e) => setEditing((prev) => ({ ...prev, ctaLabel: e.target.value }))}
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium text-[#242724] mb-1">CTA Target Route</label>
            <input
              type="text"
              value={editing.ctaPath}
              onChange={(e) => setEditing((prev) => ({ ...prev, ctaPath: e.target.value }))}
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-[#242724] mb-1">SEO Title Override</label>
            <input
              type="text"
              value={editing.seoTitle || ''}
              onChange={(e) => setEditing((prev) => ({ ...prev, seoTitle: e.target.value }))}
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium text-[#242724] mb-1">
              SEO Description Override
            </label>
            <input
              type="text"
              value={editing.seoDescription || ''}
              onChange={(e) =>
                setEditing((prev) => ({ ...prev, seoDescription: e.target.value }))
              }
              className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 text-[11px] text-[#6F7D70]">
          <span className="inline-flex items-center gap-1">
            <Eye className="w-3.5 h-3.5" />
            <span>
              Published events appear automatically on selected website sections in real time.
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
