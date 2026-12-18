import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { MediaPickerField } from './MediaPickerField';
import type {
  AccommodationContent,
  DiningContent,
  DiningVenueItem,
  FacilityGroupItem,
  GalleryAssetRecord,
  PageCopyConfig,
  RoomFacilityItem,
  StayPurposeItem,
} from '../../../types/admin';

const ROOM_AMENITY_ICONS = [
  'BedDouble',
  'Snowflake',
  'Flame',
  'Bath',
  'Sparkles',
  'Shirt',
  'Tv',
  'PhoneCall',
  'Droplets',
  'Wifi',
  'UtensilsCrossed',
];

const FACILITY_GROUP_ICONS = [
  'Snowflake',
  'UtensilsCrossed',
  'Building',
  'ConciergeBell',
  'BedDouble',
  'Car',
  'Compass',
  'Wifi',
  'Zap',
];

interface AccommodationCmsEditorProps {
  pageCopy: PageCopyConfig;
  onChangePageCopy: (next: PageCopyConfig) => void;
  accommodation: AccommodationContent;
  onChangeAccommodation: (next: AccommodationContent) => void;
  roomFacilities: RoomFacilityItem[];
  onChangeRoomFacilities: (next: RoomFacilityItem[]) => void;
  stayPurposes: StayPurposeItem[];
  onChangeStayPurposes: (next: StayPurposeItem[]) => void;
  assets: GalleryAssetRecord[];
}

export function AccommodationCmsEditor({
  pageCopy,
  onChangePageCopy,
  accommodation,
  onChangeAccommodation,
  roomFacilities,
  onChangeRoomFacilities,
  stayPurposes,
  onChangeStayPurposes,
  assets,
}: AccommodationCmsEditorProps) {
  const moveFacility = (idx: number, dir: -1 | 1) => {
    const next = [...roomFacilities];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    onChangeRoomFacilities(next);
  };

  return (
    <div className="space-y-5">
      {/* Page Header Copy */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Accommodation Page Header &amp; Summary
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
        </div>
      </div>

      {/* Room Category, Occupancy, Extra Bed & Images */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Verified Room Category, Occupancy, Extra Bed &amp; Photo
        </h3>

        <MediaPickerField
          label="Featured Room Photograph"
          value={accommodation.roomImageSrc || ''}
          onChange={(src) => onChangeAccommodation({ ...accommodation, roomImageSrc: src })}
          assets={assets}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Category Badge Label</label>
            <input
              type="text"
              value={accommodation.badgeLabel}
              onChange={(e) =>
                onChangeAccommodation({ ...accommodation, badgeLabel: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Room Category Title</label>
            <input
              type="text"
              value={accommodation.roomCategoryTitle}
              onChange={(e) =>
                onChangeAccommodation({ ...accommodation, roomCategoryTitle: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Room Description</label>
            <textarea
              rows={3}
              value={accommodation.roomDescription}
              onChange={(e) =>
                onChangeAccommodation({ ...accommodation, roomDescription: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Occupancy Summary Line</label>
            <input
              type="text"
              value={accommodation.occupancySummary}
              onChange={(e) =>
                onChangeAccommodation({ ...accommodation, occupancySummary: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Extra Bed Policy Note</label>
            <input
              type="text"
              value={accommodation.extraBedNote}
              onChange={(e) =>
                onChangeAccommodation({ ...accommodation, extraBedNote: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Tariff Display Label</label>
            <input
              type="text"
              value={accommodation.tariffLabel}
              onChange={(e) =>
                onChangeAccommodation({ ...accommodation, tariffLabel: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Booking CTA Label</label>
            <input
              type="text"
              value={accommodation.primaryCtaLabel}
              onChange={(e) =>
                onChangeAccommodation({ ...accommodation, primaryCtaLabel: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Booking CTA Path</label>
            <input
              type="text"
              value={accommodation.primaryCtaPath}
              onChange={(e) =>
                onChangeAccommodation({ ...accommodation, primaryCtaPath: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Amenity Explorer Kicker</label>
            <input
              type="text"
              value={accommodation.explorerKicker}
              onChange={(e) =>
                onChangeAccommodation({ ...accommodation, explorerKicker: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Amenity Explorer Headline</label>
            <input
              type="text"
              value={accommodation.explorerHeadline}
              onChange={(e) =>
                onChangeAccommodation({ ...accommodation, explorerHeadline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
        </div>
      </div>

      {/* Room Amenities CRUD */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <div className="flex items-center justify-between border-b border-[#202D29]/10 pb-2">
          <h3 className="font-display text-base text-[#202D29]">
            In-Room Amenities ({roomFacilities.length})
          </h3>
          <button
            type="button"
            onClick={() =>
              onChangeRoomFacilities([
                ...roomFacilities,
                {
                  name: 'New Room Amenity',
                  note: 'Amenity note...',
                  category: 'Essentials & Service',
                  iconName: 'Sparkles',
                },
              ])
            }
            className="px-2.5 py-1 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Amenity</span>
          </button>
        </div>

        <div className="space-y-2">
          {roomFacilities.map((rf, idx) => (
            <div key={idx} className="p-3 bg-white border border-[#202D29]/12 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  value={rf.name}
                  onChange={(e) =>
                    onChangeRoomFacilities(
                      roomFacilities.map((item, i) =>
                        i === idx ? { ...item, name: e.target.value } : item
                      )
                    )
                  }
                  className="flex-1 min-w-[160px] h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20 font-medium"
                />
                <select
                  value={rf.category || 'Essentials & Service'}
                  onChange={(e) =>
                    onChangeRoomFacilities(
                      roomFacilities.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              category: e.target.value as RoomFacilityItem['category'],
                            }
                          : item
                      )
                    )
                  }
                  className="h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20"
                >
                  <option value="Sleep & Climate">Sleep &amp; Climate</option>
                  <option value="Bath & Care">Bath &amp; Care</option>
                  <option value="Essentials & Service">Essentials &amp; Service</option>
                </select>
                <select
                  value={rf.iconName || 'Sparkles'}
                  onChange={(e) =>
                    onChangeRoomFacilities(
                      roomFacilities.map((item, i) =>
                        i === idx ? { ...item, iconName: e.target.value } : item
                      )
                    )
                  }
                  className="h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20 font-mono text-[11px]"
                >
                  {ROOM_AMENITY_ICONS.map((icon) => (
                    <option key={icon} value={icon}>
                      {icon}
                    </option>
                  ))}
                </select>
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveFacility(idx, -1)}
                    className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === roomFacilities.length - 1}
                    onClick={() => moveFacility(idx, 1)}
                    className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={roomFacilities.length <= 1}
                    onClick={() =>
                      onChangeRoomFacilities(roomFacilities.filter((_, i) => i !== idx))
                    }
                    className="w-7 h-7 border border-red-200 text-red-700 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <input
                type="text"
                value={rf.note}
                onChange={(e) =>
                  onChangeRoomFacilities(
                    roomFacilities.map((item, i) =>
                      i === idx ? { ...item, note: e.target.value } : item
                    )
                  )
                }
                className="w-full h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Stay Purposes */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Guest Stay Profiles ({stayPurposes.length})
        </h3>
        {stayPurposes.map((sp, idx) => (
          <div key={`${sp.purpose}-${idx}`} className="p-3 bg-white border border-[#202D29]/12 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={sp.purpose}
                onChange={(e) =>
                  onChangeStayPurposes(
                    stayPurposes.map((item, i) =>
                      i === idx
                        ? { ...item, purpose: e.target.value as StayPurposeItem['purpose'] }
                        : item
                    )
                  )
                }
                className="h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20 font-medium"
              >
                <option value="Individual Stay">Individual Stay</option>
                <option value="Business / Corporate Visit">Business / Corporate Visit</option>
                <option value="Family Stay">Family Stay</option>
                <option value="Group Stay">Group Stay</option>
              </select>
              <select
                value={sp.enquiryType}
                onChange={(e) =>
                  onChangeStayPurposes(
                    stayPurposes.map((item, i) =>
                      i === idx
                        ? { ...item, enquiryType: e.target.value as StayPurposeItem['enquiryType'] }
                        : item
                    )
                  )
                }
                className="h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20"
              >
                <option value="Room Reservation">Room Reservation</option>
                <option value="Business / Corporate Stay">Business / Corporate Stay</option>
                <option value="Family Stay">Family Stay</option>
                <option value="Group Stay">Group Stay</option>
              </select>
            </div>
            <input
              type="text"
              value={sp.summary}
              onChange={(e) =>
                onChangeStayPurposes(
                  stayPurposes.map((item, i) =>
                    i === idx ? { ...item, summary: e.target.value } : item
                  )
                )
              }
              className="w-full h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

interface DiningCmsEditorProps {
  pageCopy: PageCopyConfig;
  onChangePageCopy: (next: PageCopyConfig) => void;
  diningContent: DiningContent;
  onChangeDiningContent: (next: DiningContent) => void;
  diningVenues: DiningVenueItem[];
  onChangeDiningVenues: (next: DiningVenueItem[]) => void;
  assets: GalleryAssetRecord[];
}

export function DiningCmsEditor({
  pageCopy,
  onChangePageCopy,
  diningContent,
  onChangeDiningContent,
  diningVenues,
  onChangeDiningVenues,
  assets,
}: DiningCmsEditorProps) {
  const restaurant = diningVenues.find((v) => v.id === 'multicuisine-restaurant');

  const updateRestaurant = (patch: Partial<DiningVenueItem>) => {
    onChangeDiningVenues(
      diningVenues.map((v) => (v.id === 'multicuisine-restaurant' ? { ...v, ...patch } : v))
    );
  };

  return (
    <div className="space-y-5">
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Dining Page Header &amp; Showcase Heading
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
            <label className="block font-medium mb-1">Showcase Kicker</label>
            <input
              type="text"
              value={diningContent.showcaseKicker}
              onChange={(e) =>
                onChangeDiningContent({ ...diningContent, showcaseKicker: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Showcase Headline</label>
            <input
              type="text"
              value={diningContent.showcaseHeadline}
              onChange={(e) =>
                onChangeDiningContent({ ...diningContent, showcaseHeadline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
        </div>
      </div>

      {/* Main Multicuisine Restaurant */}
      {restaurant && (
        <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
          <div className="flex items-center justify-between border-b border-[#202D29]/10 pb-2">
            <h3 className="font-display text-base text-[#202D29]">
              In-House Multicuisine Restaurant
            </h3>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={restaurant.visible !== false}
                onChange={(e) => updateRestaurant({ visible: e.target.checked })}
                className="w-4 h-4 accent-[#202D29]"
              />
              <span>Visible</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Restaurant Title</label>
              <input
                type="text"
                value={restaurant.name}
                onChange={(e) => updateRestaurant({ name: e.target.value })}
                className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Subtitle</label>
              <input
                type="text"
                value={restaurant.subtitle}
                onChange={(e) => updateRestaurant({ subtitle: e.target.value })}
                className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">Restaurant Description</label>
              <textarea
                rows={2}
                value={restaurant.description}
                onChange={(e) => updateRestaurant({ description: e.target.value })}
                className="w-full p-2.5 bg-white border border-[#202D29]/20"
              />
            </div>
            <div className="sm:col-span-2">
              <MediaPickerField
                label="Restaurant Photograph (Optional)"
                value={restaurant.customMediaSrc || ''}
                onChange={(src) => updateRestaurant({ customMediaSrc: src || undefined })}
                assets={assets}
                emptyOptionLabel="Editorial layout card (no photo slot assigned)"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium mb-1">Highlights (one per line)</label>
              <textarea
                rows={4}
                value={restaurant.highlights.join('\n')}
                onChange={(e) =>
                  updateRestaurant({
                    highlights: e.target.value.split('\n').filter(Boolean),
                  })
                }
                className="w-full p-2.5 bg-white border border-[#202D29]/20"
              />
            </div>
          </div>
        </div>
      )}

      {/* Cuisine Details & Room Service */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Cuisine Details &amp; Room Service Policy
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Cuisine Section Kicker</label>
            <input
              type="text"
              value={diningContent.cuisineSubtitle}
              onChange={(e) =>
                onChangeDiningContent({ ...diningContent, cuisineSubtitle: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Cuisine Section Title</label>
            <input
              type="text"
              value={diningContent.cuisineTitle}
              onChange={(e) =>
                onChangeDiningContent({ ...diningContent, cuisineTitle: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Cuisine Overview</label>
            <textarea
              rows={2}
              value={diningContent.cuisineDescription}
              onChange={(e) =>
                onChangeDiningContent({ ...diningContent, cuisineDescription: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Room Service Badge</label>
            <input
              type="text"
              value={diningContent.roomServiceBadge}
              onChange={(e) =>
                onChangeDiningContent({ ...diningContent, roomServiceBadge: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Room Service Guidance</label>
            <input
              type="text"
              value={diningContent.roomServiceNote}
              onChange={(e) =>
                onChangeDiningContent({ ...diningContent, roomServiceNote: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between">
            <p className="font-medium text-[#202D29]">Cuisine Offerings ({diningContent.cuisines.length})</p>
            <button
              type="button"
              onClick={() =>
                onChangeDiningContent({
                  ...diningContent,
                  cuisines: [
                    ...diningContent.cuisines,
                    { name: 'Regional Cuisine', note: 'Freshly prepared to order...' },
                  ],
                })
              }
              className="px-2.5 py-1 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add Cuisine</span>
            </button>
          </div>
          {diningContent.cuisines.map((c, idx) => (
            <div key={idx} className="p-2.5 bg-white border border-[#202D29]/12 space-y-1.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={c.name}
                  onChange={(e) =>
                    onChangeDiningContent({
                      ...diningContent,
                      cuisines: diningContent.cuisines.map((item, i) =>
                        i === idx ? { ...item, name: e.target.value } : item
                      ),
                    })
                  }
                  className="flex-1 h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20 font-medium"
                />
                <button
                  type="button"
                  disabled={diningContent.cuisines.length <= 1}
                  onClick={() =>
                    onChangeDiningContent({
                      ...diningContent,
                      cuisines: diningContent.cuisines.filter((_, i) => i !== idx),
                    })
                  }
                  className="w-8 h-8 border border-red-200 text-red-700 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                value={c.note}
                onChange={(e) =>
                  onChangeDiningContent({
                    ...diningContent,
                    cuisines: diningContent.cuisines.map((item, i) =>
                      i === idx ? { ...item, note: e.target.value } : item
                    ),
                  })
                }
                className="w-full h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Culinary Enquiry Banner */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Bottom Culinary Enquiry Copy
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Enquiry Kicker</label>
            <input
              type="text"
              value={diningContent.enquiryKicker}
              onChange={(e) =>
                onChangeDiningContent({ ...diningContent, enquiryKicker: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Enquiry Headline</label>
            <input
              type="text"
              value={diningContent.enquiryHeadline}
              onChange={(e) =>
                onChangeDiningContent({ ...diningContent, enquiryHeadline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Enquiry Description</label>
            <textarea
              rows={2}
              value={diningContent.enquiryDescription}
              onChange={(e) =>
                onChangeDiningContent({ ...diningContent, enquiryDescription: e.target.value })
              }
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

interface VenueCmsEditorProps {
  venueId: 'platinum-cafe' | 'hills-bar-lounge';
  diningVenues: DiningVenueItem[];
  onChangeDiningVenues: (next: DiningVenueItem[]) => void;
  assets: GalleryAssetRecord[];
}

export function VenueCmsEditor({
  venueId,
  diningVenues,
  onChangeDiningVenues,
  assets,
}: VenueCmsEditorProps) {
  const venue = diningVenues.find((v) => v.id === venueId);
  if (!venue) {
    return (
      <div className="p-4 bg-amber-50 border border-amber-200 text-xs">
        Venue configuration ({venueId}) not found.
      </div>
    );
  }

  const updateVenue = (patch: Partial<DiningVenueItem>) => {
    onChangeDiningVenues(
      diningVenues.map((v) => (v.id === venueId ? { ...v, ...patch } : v))
    );
  };

  return (
    <div className="space-y-5">
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#202D29]/10 pb-2">
          <h3 className="font-display text-base text-[#202D29]">
            {venue.name} — Dedicated Content &amp; Media Editor
          </h3>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={venue.visible !== false}
              onChange={(e) => updateVenue({ visible: e.target.checked })}
              className="w-4 h-4 accent-[#202D29]"
            />
            <span>Visible on Dining &amp; Home Pages</span>
          </label>
        </div>

        <MediaPickerField
          label={`${venue.name} Photograph`}
          value={venue.customMediaSrc || ''}
          onChange={(src) => updateVenue({ customMediaSrc: src || undefined })}
          assets={assets}
          emptyOptionLabel={`Use built-in property slot (${venue.imageSlotKey || 'default'})`}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium mb-1">Venue Title</label>
            <input
              type="text"
              value={venue.name}
              onChange={(e) => updateVenue({ name: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Subtitle / Venue Kicker</label>
            <input
              type="text"
              value={venue.subtitle}
              onChange={(e) => updateVenue({ subtitle: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Description</label>
            <textarea
              rows={3}
              value={venue.description}
              onChange={(e) => updateVenue({ description: e.target.value })}
              className="w-full p-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Enquiry Button CTA Label</label>
            <input
              type="text"
              value={venue.ctaLabel || ''}
              onChange={(e) => updateVenue({ ctaLabel: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="font-medium text-[#202D29]">
              Highlights ({venue.highlights.length})
            </label>
            <button
              type="button"
              onClick={() =>
                updateVenue({ highlights: [...venue.highlights, 'New highlight bullet'] })
              }
              className="px-2.5 py-1 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add Highlight</span>
            </button>
          </div>
          <div className="space-y-2">
            {venue.highlights.map((item, idx) => (
              <div key={idx} className="flex gap-2">
                <input
                  type="text"
                  value={item}
                  onChange={(e) =>
                    updateVenue({
                      highlights: venue.highlights.map((h, i) =>
                        i === idx ? e.target.value : h
                      ),
                    })
                  }
                  className="flex-1 h-9 px-2.5 bg-white border border-[#202D29]/20"
                />
                <button
                  type="button"
                  disabled={venue.highlights.length <= 1}
                  onClick={() =>
                    updateVenue({
                      highlights: venue.highlights.filter((_, i) => i !== idx),
                    })
                  }
                  className="w-9 h-9 border border-red-200 text-red-700 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

interface FacilitiesCmsEditorProps {
  pageCopy: PageCopyConfig;
  onChangePageCopy: (next: PageCopyConfig) => void;
  facilityGroups: FacilityGroupItem[];
  onChangeFacilityGroups: (next: FacilityGroupItem[]) => void;
  assets: GalleryAssetRecord[];
}

export function FacilitiesCmsEditor({
  pageCopy,
  onChangePageCopy,
  facilityGroups,
  onChangeFacilityGroups,
  assets,
}: FacilitiesCmsEditorProps) {
  const moveGroup = (idx: number, dir: -1 | 1) => {
    const next = [...facilityGroups];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    onChangeFacilityGroups(
      next.map((g, i) => ({ ...g, index: String(i + 1).padStart(2, '0') }))
    );
  };

  return (
    <div className="space-y-5">
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <h3 className="font-display text-base text-[#202D29] border-b border-[#202D29]/10 pb-2">
          Facilities Page Header &amp; CTA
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
            <label className="block font-medium mb-1">Directory Section Kicker</label>
            <input
              type="text"
              value={pageCopy.sectionKicker}
              onChange={(e) => onChangePageCopy({ ...pageCopy, sectionKicker: e.target.value })}
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Directory Section Headline</label>
            <input
              type="text"
              value={pageCopy.sectionHeadline}
              onChange={(e) =>
                onChangePageCopy({ ...pageCopy, sectionHeadline: e.target.value })
              }
              className="w-full h-9 px-2.5 bg-white border border-[#202D29]/20"
            />
          </div>
        </div>
      </div>

      {/* Facility Groups CRUD */}
      <div className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3">
        <div className="flex items-center justify-between border-b border-[#202D29]/10 pb-2">
          <h3 className="font-display text-base text-[#202D29]">
            Property Facility Groups ({facilityGroups.length})
          </h3>
          <button
            type="button"
            onClick={() =>
              onChangeFacilityGroups([
                ...facilityGroups,
                {
                  index: String(facilityGroups.length + 1).padStart(2, '0'),
                  title: 'New Facility Group',
                  subtitle: 'Guest Property Services',
                  summary: 'Describe group facilities...',
                  items: [
                    { name: 'Included amenity 1', detail: 'Guest service and facility support.' },
                  ],
                  iconName: 'Building',
                  imageSlot: 'facadeBanner',
                  visible: true,
                },
              ])
            }
            className="px-2.5 py-1 bg-[#202D29] text-[#FCFAF6] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add Group</span>
          </button>
        </div>

        {facilityGroups.map((grp, idx) => (
          <div key={`${grp.index}-${idx}`} className="p-3.5 bg-white border border-[#202D29]/12 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#202D29]/10">
              <div className="flex items-center gap-3">
                <span className="font-mono font-semibold text-[#202D29]">
                  {grp.index}. {grp.title}
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={grp.visible !== false}
                    onChange={(e) =>
                      onChangeFacilityGroups(
                        facilityGroups.map((g, i) =>
                          i === idx ? { ...g, visible: e.target.checked } : g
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
                  onClick={() => moveGroup(idx, -1)}
                  className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === facilityGroups.length - 1}
                  onClick={() => moveGroup(idx, 1)}
                  className="w-7 h-7 border border-[#202D29]/20 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={facilityGroups.length <= 1}
                  onClick={() =>
                    onChangeFacilityGroups(
                      facilityGroups
                        .filter((_, i) => i !== idx)
                        .map((g, i) => ({ ...g, index: String(i + 1).padStart(2, '0') }))
                    )
                  }
                  className="w-7 h-7 border border-red-200 text-red-700 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#6F7D70] mb-1">Group Title</label>
                <input
                  type="text"
                  value={grp.title}
                  onChange={(e) =>
                    onChangeFacilityGroups(
                      facilityGroups.map((g, i) =>
                        i === idx ? { ...g, title: e.target.value } : g
                      )
                    )
                  }
                  className="w-full h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#6F7D70] mb-1">Spotlight Subtitle</label>
                <input
                  type="text"
                  value={grp.subtitle || ''}
                  onChange={(e) =>
                    onChangeFacilityGroups(
                      facilityGroups.map((g, i) =>
                        i === idx ? { ...g, subtitle: e.target.value } : g
                      )
                    )
                  }
                  className="w-full h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#6F7D70] mb-1">Group Icon</label>
                <select
                  value={grp.iconName || 'Building'}
                  onChange={(e) =>
                    onChangeFacilityGroups(
                      facilityGroups.map((g, i) =>
                        i === idx ? { ...g, iconName: e.target.value } : g
                      )
                    )
                  }
                  className="w-full h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 font-mono text-[11px]"
                >
                  {FACILITY_GROUP_ICONS.map((icon) => (
                    <option key={icon} value={icon}>
                      {icon}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <textarea
              rows={2}
              value={grp.summary}
              onChange={(e) =>
                onChangeFacilityGroups(
                  facilityGroups.map((g, i) =>
                    i === idx ? { ...g, summary: e.target.value } : g
                  )
                )
              }
              className="w-full p-2 bg-[#FCFAF6] border border-[#202D29]/20"
            />

            <MediaPickerField
              label="Spotlight Group Photo (Optional)"
              value={grp.imageSrc || ''}
              onChange={(src) =>
                onChangeFacilityGroups(
                  facilityGroups.map((g, i) =>
                    i === idx ? { ...g, imageSrc: src || undefined } : g
                  )
                )
              }
              assets={assets}
              emptyOptionLabel={`Use built-in slot (${grp.imageSlot || 'facadeBanner'})`}
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] text-[#6F7D70]">
                  Included Items ({grp.items.length})
                </label>
                <button
                  type="button"
                  onClick={() =>
                    onChangeFacilityGroups(
                      facilityGroups.map((g, i) =>
                        i === idx
                          ? {
                              ...g,
                              items: [
                                ...g.items,
                                { name: 'New Facility Item', detail: 'Guest support detail.' },
                              ],
                            }
                          : g
                      )
                    )
                  }
                  className="px-2 py-0.5 border border-[#202D29]/20 bg-[#FCFAF6] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Item</span>
                </button>
              </div>
              <div className="space-y-1.5">
                {grp.items.map((item, itemIdx) => (
                  <div
                    key={`${grp.index}-item-${itemIdx}`}
                    className="grid grid-cols-1 sm:grid-cols-[1fr_1.5fr_auto] gap-1.5 items-center"
                  >
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) =>
                        onChangeFacilityGroups(
                          facilityGroups.map((g, i) =>
                            i === idx
                              ? {
                                  ...g,
                                  items: g.items.map((entry, j) =>
                                    j === itemIdx ? { ...entry, name: e.target.value } : entry
                                  ),
                                }
                              : g
                          )
                        )
                      }
                      placeholder="Facility name"
                      className="h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20 font-medium"
                    />
                    <input
                      type="text"
                      value={item.detail}
                      onChange={(e) =>
                        onChangeFacilityGroups(
                          facilityGroups.map((g, i) =>
                            i === idx
                              ? {
                                  ...g,
                                  items: g.items.map((entry, j) =>
                                    j === itemIdx ? { ...entry, detail: e.target.value } : entry
                                  ),
                                }
                              : g
                          )
                        )
                      }
                      placeholder="Detail"
                      className="h-8 px-2 bg-[#FCFAF6] border border-[#202D29]/20"
                    />
                    <button
                      type="button"
                      disabled={grp.items.length <= 1}
                      onClick={() =>
                        onChangeFacilityGroups(
                          facilityGroups.map((g, i) =>
                            i === idx
                              ? { ...g, items: g.items.filter((_, j) => j !== itemIdx) }
                              : g
                          )
                        )
                      }
                      className="w-8 h-8 border border-red-200 text-red-700 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
