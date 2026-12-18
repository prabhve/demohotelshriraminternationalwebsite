import { useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Eye,
  Film,
  MapPin,
  Plus,
  Save,
  Send,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { uploadMediaAsset } from '../../services/mediaResolver';
import type { EventPlacement, EventRecord, EventStatus } from '../../types/admin';
import { MediaPickerField } from './cms/MediaPickerField';

const PLACEMENT_OPTIONS: { key: EventPlacement; label: string }[] = [
  { key: 'homepage', label: 'Homepage Events Section' },
  { key: 'banquet', label: 'Banquet & Gatherings Page' },
  { key: 'events_listing', label: 'Public Events Listing (/events)' },
  { key: 'gallery', label: 'Gallery Page Highlight' },
  { key: 'announcement', label: 'Promotional Header Announcement Bar' },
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
    ctaPath: '/banquet#banquet-enquiry',
    expectedGuestCount: '',
    requirements: '',
    status: 'draft',
    placements: ['homepage', 'banquet', 'events_listing'],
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
  const [previewOpen, setPreviewOpen] = useState(false);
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

  const handleSave = async (overrideStatus?: EventStatus) => {
    setErrorMsg('');
    setNotice('');
    if (editing.title.trim().length < 2) {
      setErrorMsg('Event title must be at least 2 characters.');
      return;
    }
    const cleanSlug = slugify(editing.slug || editing.title) || editing.id;
    const nextStatus = overrideStatus || editing.status;
    const payload: EventRecord = {
      ...editing,
      slug: cleanSlug,
      status: nextStatus,
      bannerImage: editing.bannerImage || images.banquetHall.src,
    };

    setSaving(true);
    try {
      await saveEvent(payload);
      setEditing(payload);
      setNotice(`Saved event "${payload.title}" (${payload.status}).`);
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

  const imageAssets = allGalleryAssets.filter((a) => a.mediaType !== 'video');

  return (
    <div className="space-y-4">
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
        <div className="xl:col-span-8 bg-white border border-[#202D29]/12 p-4 sm:p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#202D29]/10">
            <div className="min-w-0">
              <p className="text-xs text-[#8C7046] font-mono truncate">{editing.id}</p>
              <h2 className="font-display text-xl text-[#202D29] truncate">
                {editing.title || 'Create / Edit Event'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="min-h-[40px] px-3 py-1.5 border border-[#202D29]/20 text-xs font-medium text-[#202D29] hover:border-[#A88A5C] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Page</span>
              </button>

              {editing.status === 'published' ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave('draft')}
                  className="min-h-[40px] px-3 py-1.5 border border-amber-300 bg-amber-50 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
                >
                  Unpublish
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave('published')}
                  className="min-h-[40px] px-3.5 py-1.5 bg-emerald-800 text-white text-xs font-medium hover:bg-emerald-900 disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Publish Live</span>
                </button>
              )}

              {editing.status !== 'archived' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave('archived')}
                  className="min-h-[40px] px-3 py-1.5 border border-[#202D29]/20 text-xs text-[#525852] hover:bg-[#F2EEE5] disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                className="min-h-[40px] px-4 py-1.5 bg-[#202D29] text-[#FCFAF6] text-xs font-medium hover:bg-[#2F413B] disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Event'}</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">
              {errorMsg}
            </div>
          )}
          {notice && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{notice}</span>
              </span>
              {editing.status === 'published' && editing.slug && (
                <Link
                  to={`/events/${editing.slug}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 font-medium underline"
                >
                  <span>Open /events/{editing.slug}</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              )}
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
              <label className="block font-medium text-[#242724] mb-1">
                URL Slug <span className="text-[#6F7D70] font-normal">(/events/slug)</span>
              </label>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-[#242724] mb-1">Event Description</label>
              <textarea
                rows={4}
                value={editing.description}
                onChange={(e) => setEditing((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Describe catering, hall arrangements, inclusions, or special timing..."
                className="w-full p-3 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>

            <div>
              <label className="block font-medium text-[#242724] mb-1">
                Event Requirements &amp; Setup Notes
              </label>
              <textarea
                rows={4}
                value={editing.requirements || ''}
                onChange={(e) =>
                  setEditing((prev) => ({ ...prev, requirements: e.target.value }))
                }
                placeholder="Stage AV equipment, buffet counters, seating style, parking coordination..."
                className="w-full p-3 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>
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
              <label className="font-medium text-[#242724]">
                Event Banner &amp; Video (Media Library)
              </label>
              <label className="px-3 py-1.5 border border-[#202D29]/25 bg-[#FCFAF6] hover:border-[#A88A5C] inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : 'Direct Upload Photo / Video'}</span>
                <input
                  type="file"
                  accept="image/*,video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={(e) => void handleBannerUpload(e)}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <MediaPickerField
                label="Event Banner Image"
                value={editing.bannerImage}
                onChange={(src) => setEditing((prev) => ({ ...prev, bannerImage: src }))}
                assets={allGalleryAssets}
                emptyOptionLabel="Use Banquet Hall Default"
              />
              <MediaPickerField
                label="Optional Event Video"
                value={editing.videoUrl || ''}
                onChange={(src) => setEditing((prev) => ({ ...prev, videoUrl: src }))}
                assets={allGalleryAssets}
                allowVideo
                emptyOptionLabel="No video clip"
                placeholder="MP4/WebM path or Media Library video"
              />
            </div>

            <div>
              <p className="text-[11px] font-medium text-[#6F7D70] mb-2">
                Event Gallery Photos ({editing.galleryImages.length} selected from Media Library)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {imageAssets.slice(0, 18).map((asset) => {
                  const chosen = editing.galleryImages.includes(asset.src);
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => toggleGalleryImage(asset.src)}
                      className={`text-left border transition-all overflow-hidden cursor-pointer ${
                        chosen
                          ? 'border-[#202D29] ring-2 ring-[#A88A5C]'
                          : 'border-[#202D29]/15 opacity-80 hover:opacity-100'
                      }`}
                    >
                      <div className="aspect-[4/3] bg-[#F2EEE5] overflow-hidden">
                        <img
                          src={asset.src}
                          alt={asset.alt}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <p className="px-1.5 py-1 text-[10px] truncate bg-white text-[#202D29]">
                        {chosen ? '✓ ' : ''}
                        {asset.title}
                      </p>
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

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[11px] text-[#6F7D70]">
            <span className="inline-flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" />
              <span>
                Published events sync in real time to `/events/{editing.slug || editing.id}` and
                selected public placements.
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Event Preview Modal */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Event Page Preview"
        >
          <div className="bg-[#FCFAF6] border border-[#202D29]/20 max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-[#202D29] text-[#FCFAF6] px-5 py-3 flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#D6BE96]">
                  Public Page Preview · /events/{slugify(editing.slug || editing.title) || editing.id}
                </p>
                <p className="font-display text-base truncate">
                  {editing.title || 'Untitled Event'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-1.5 hover:bg-white/10 cursor-pointer"
                aria-label="Close event preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {editing.bannerImage && (
                <div className="aspect-[16/8] bg-[#E6DFD1] overflow-hidden border border-[#202D29]/12">
                  <img
                    src={editing.bannerImage}
                    alt={editing.title || 'Event banner'}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="space-y-2">
                <span className="inline-block px-2.5 py-0.5 bg-[#F2EEE5] border border-[#A88A5C]/40 text-[11px] uppercase tracking-wider text-[#8C7046]">
                  {editing.category || 'Special Event'} · {editing.status.toUpperCase()}
                </span>
                <h3 className="font-display text-2xl text-[#202D29]">
                  {editing.title || 'Event Title Placeholder'}
                </h3>
                <div className="flex flex-wrap gap-4 text-xs text-[#525852] pt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#8C7046]" />
                    {editing.eventDate} {editing.eventTime ? `· ${editing.eventTime}` : ''}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#8C7046]" />
                    {editing.location || 'Hotel Banquet Hall'}
                  </span>
                  {editing.expectedGuestCount && (
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#8C7046]" />
                      {editing.expectedGuestCount}
                    </span>
                  )}
                </div>
              </div>

              <p className="text-sm text-[#242724] leading-relaxed whitespace-pre-line">
                {editing.description || 'Event overview description will appear here.'}
              </p>

              {editing.requirements && (
                <div className="p-3.5 bg-[#F2EEE5] border border-[#202D29]/12 text-xs text-[#525852]">
                  <p className="font-semibold text-[#202D29] mb-1">Requirements &amp; Notes</p>
                  <p>{editing.requirements}</p>
                </div>
              )}

              {editing.videoUrl && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[#202D29] inline-flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5 text-[#8C7046]" />
                    <span>Event Video Preview</span>
                  </p>
                  <video
                    src={editing.videoUrl}
                    controls
                    playsInline
                    className="w-full max-h-64 bg-black border border-[#202D29]/15"
                  />
                </div>
              )}

              {editing.galleryImages.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#202D29]">
                    Event Photo Gallery ({editing.galleryImages.length})
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {editing.galleryImages.map((imgUrl) => (
                      <img
                        key={imgUrl}
                        src={imgUrl}
                        alt="Event gallery"
                        className="aspect-[4/3] w-full object-cover border border-[#202D29]/12"
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3 bg-white border border-[#202D29]/12 text-[11px] text-[#525852] space-y-1">
                <p>
                  <strong>SEO Title:</strong>{' '}
                  {editing.seoTitle || `${editing.title || 'Event'} | Hotel Shri Ram International`}
                </p>
                <p>
                  <strong>SEO Description:</strong>{' '}
                  {editing.seoDescription || editing.description.slice(0, 150) || 'Auto-derived'}
                </p>
                <p>
                  <strong>CTA Button:</strong> {editing.ctaLabel || 'Enquire'} →{' '}
                  <code>{editing.ctaPath || '/banquet'}</code>
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
