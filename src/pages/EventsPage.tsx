import { useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Calendar, Film, MapPin, Users } from 'lucide-react';
import { useSiteContent } from '../context/SiteContentContext';
import { PageHeader } from '../components/ui/PageHeader';
import { HotelImage } from '../components/ui/HotelImage';
import { Reveal } from '../components/ui/Reveal';
import { EditorialLine } from '../components/motion/EditorialLine';
import { BanquetEnquiryForm } from '../components/forms';

export default function EventsPage() {
  const { slug } = useParams<{ slug?: string }>();
  const { publishedEvents, settings } = useSiteContent();

  const activeEvents = useMemo(
    () => publishedEvents.filter((ev) => ev.status === 'published'),
    [publishedEvents]
  );

  const selectedEvent = useMemo(() => {
    if (!slug) return null;
    return activeEvents.find((ev) => ev.slug === slug || ev.id === slug) || null;
  }, [activeEvents, slug]);

  useEffect(() => {
    if (!selectedEvent) return;
    document.title =
      selectedEvent.seoTitle?.trim() || `${selectedEvent.title} | ${settings.name}`;
    const desc =
      selectedEvent.seoDescription?.trim() ||
      selectedEvent.description.slice(0, 160);
    const metaDesc = document.head.querySelector('meta[name="description"]');
    if (metaDesc && desc) {
      metaDesc.setAttribute('content', desc);
    }
  }, [selectedEvent, settings.name]);

  if (slug && !selectedEvent) {
    return (
      <>
        <PageHeader
          kicker="Hotel Gatherings & Events"
          title="Event Not Available"
          description="This event announcement may have concluded or been archived by hotel management."
          breadcrumbs={[
            { name: 'Home', path: '/' },
            { name: 'Events', path: '/events' },
          ]}
        />
        <section className="sri-section bg-[#FCFAF6]">
          <div className="sri-container max-w-2xl text-center space-y-5">
            <p className="text-sm text-[#525852]">
              Explore upcoming hotel events or submit a private banquet or conference enquiry
              directly with our reception team.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                to="/events"
                className="min-h-[44px] px-6 py-2.5 bg-[#202D29] text-[#FCFAF6] text-sm font-medium inline-flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>All Events</span>
              </Link>
              <Link
                to="/banquet"
                className="min-h-[44px] px-6 py-2.5 border border-[#202D29]/20 text-[#202D29] text-sm font-medium inline-flex items-center gap-2"
              >
                <span>Banquet &amp; Hall Enquiry</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>
      </>
    );
  }

  if (selectedEvent) {
    return (
      <>
        <PageHeader
          kicker={selectedEvent.category || 'Featured Event'}
          title={selectedEvent.title}
          description={selectedEvent.description}
          breadcrumbs={[
            { name: 'Home', path: '/' },
            { name: 'Events', path: '/events' },
            { name: selectedEvent.title, path: `/events/${selectedEvent.slug}` },
          ]}
        />

        <section className="sri-section bg-[#FCFAF6]">
          <div className="sri-container space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-7 space-y-6">
                {selectedEvent.bannerImage && (
                  <div className="aspect-[16/10] bg-[#E6DFD1] border border-[#202D29]/12 overflow-hidden">
                    <HotelImage
                      src={selectedEvent.bannerImage}
                      alt={selectedEvent.title}
                      containerClassName="w-full h-full"
                      className="w-full h-full object-cover"
                      priority
                    />
                  </div>
                )}

                {selectedEvent.videoUrl && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#8C7046] inline-flex items-center gap-1.5 uppercase tracking-wider">
                      <Film className="w-3.5 h-3.5" />
                      <span>Event Video</span>
                    </p>
                    <video
                      src={selectedEvent.videoUrl}
                      controls
                      playsInline
                      preload="metadata"
                      className="w-full max-h-[420px] bg-black border border-[#202D29]/15"
                    />
                  </div>
                )}

                {selectedEvent.galleryImages.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="font-display text-2xl text-[#202D29]">Event Gallery</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {selectedEvent.galleryImages.map((imgUrl, idx) => (
                        <div
                          key={`${imgUrl}-${idx}`}
                          className="aspect-[4/3] bg-[#F2EEE5] border border-[#202D29]/12 overflow-hidden"
                        >
                          <HotelImage
                            src={imgUrl}
                            alt={`${selectedEvent.title} photograph ${idx + 1}`}
                            containerClassName="w-full h-full"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-24">
                <div className="bg-[#F2EEE5] border border-[#202D29]/12 p-5 sm:p-6 space-y-4">
                  <h2 className="font-display text-xl text-[#202D29]">Event Details</h2>
                  <EditorialLine tone="bronze" className="max-w-16" />

                  <dl className="space-y-3 text-sm">
                    <div className="flex items-start gap-2.5">
                      <Calendar className="w-4 h-4 text-[#8C7046] shrink-0 mt-0.5" />
                      <div>
                        <dt className="text-xs text-[#6F7D70]">Date &amp; Time</dt>
                        <dd className="font-medium text-[#202D29] tabular-nums">
                          {selectedEvent.eventDate || 'Upcoming'}
                          {selectedEvent.eventTime ? ` · ${selectedEvent.eventTime}` : ''}
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-[#8C7046] shrink-0 mt-0.5" />
                      <div>
                        <dt className="text-xs text-[#6F7D70]">Venue</dt>
                        <dd className="font-medium text-[#202D29]">
                          {selectedEvent.location || 'Indoor AC Banquet Hall'}
                        </dd>
                      </div>
                    </div>

                    {selectedEvent.expectedGuestCount && (
                      <div className="flex items-start gap-2.5">
                        <Users className="w-4 h-4 text-[#8C7046] shrink-0 mt-0.5" />
                        <div>
                          <dt className="text-xs text-[#6F7D70]">Expected Capacity</dt>
                          <dd className="font-medium text-[#202D29]">
                            {selectedEvent.expectedGuestCount}
                          </dd>
                        </div>
                      </div>
                    )}
                  </dl>

                  {selectedEvent.requirements && (
                    <div className="pt-3 border-t border-[#202D29]/12 text-xs text-[#525852] leading-relaxed">
                      <p className="font-medium text-[#202D29] mb-1">Arrangements &amp; Notes</p>
                      <p>{selectedEvent.requirements}</p>
                    </div>
                  )}

                  <div className="pt-2 flex flex-wrap gap-2.5">
                    <a
                      href="#event-enquiry"
                      className="min-h-[44px] px-5 py-2.5 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#2F413B]"
                    >
                      <span>{selectedEvent.ctaLabel || 'Enquire for This Event'}</span>
                      <ArrowRight className="w-4 h-4 text-[#D6BE96]" />
                    </a>
                    <Link
                      to="/events"
                      className="min-h-[44px] px-4 py-2.5 border border-[#202D29]/20 text-xs font-medium text-[#202D29] inline-flex items-center gap-1.5"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>All Events</span>
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            <div
              id="event-enquiry"
              className="scroll-mt-24 pt-6 border-t border-[#202D29]/12 max-w-4xl"
            >
              <Reveal className="mb-6">
                <p className="font-accent italic text-lg text-[#8C7046]">Event Reservations</p>
                <h2 className="sri-section-title font-display text-[#202D29]">
                  Enquire About {selectedEvent.title}
                </h2>
              </Reveal>
              <div className="bg-white border border-[#202D29]/12 p-4 sm:p-8">
                <BanquetEnquiryForm idPrefix="event-detail" />
              </div>
            </div>
          </div>
        </section>
      </>
    );
  }

  const listedEvents = activeEvents.filter(
    (ev) => !ev.placements?.length || ev.placements.includes('events_listing') || ev.placements.includes('banquet') || ev.placements.includes('homepage')
  );

  return (
    <>
      <PageHeader
        kicker="Hospitality & Gatherings"
        title="Events & Celebrations"
        description="Official hotel gatherings, corporate showcases, seasonal dining programs, and banquet announcements at Hotel Shri Ram International, Anpara."
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Events', path: '/events' },
        ]}
      />

      <section className="sri-section bg-[#FCFAF6]">
        <div className="sri-container space-y-10">
          {listedEvents.length === 0 ? (
            <div className="bg-[#F2EEE5] border border-[#202D29]/12 p-8 sm:p-10 text-center max-w-2xl mx-auto space-y-4">
              <p className="font-accent italic text-lg text-[#8C7046]">
                Plan Your Upcoming Event
              </p>
              <h2 className="font-display text-2xl sm:text-3xl text-[#202D29]">
                No Public Ticketed Events Listed Right Now
              </h2>
              <p className="text-sm text-[#525852] leading-relaxed">
                Our indoor air-conditioned banquet &amp; conference hall is available year-round
                for private family celebrations, wedding functions, community gatherings, and
                corporate meetings in Anpara.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  to="/banquet"
                  className="min-h-[44px] px-6 py-2.5 bg-[#202D29] text-[#FCFAF6] text-sm font-medium inline-flex items-center gap-2"
                >
                  <span>Explore Banquet Hall</span>
                  <ArrowRight className="w-4 h-4 text-[#D6BE96]" />
                </Link>
                <Link
                  to="/contact"
                  className="min-h-[44px] px-6 py-2.5 border border-[#202D29]/20 text-[#202D29] text-sm font-medium inline-flex items-center gap-2"
                >
                  <span>Contact Reception</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {listedEvents.map((ev) => (
                <article
                  key={ev.id}
                  className="bg-[#F2EEE5]/60 border border-[#202D29]/12 flex flex-col justify-between overflow-hidden"
                >
                  {ev.bannerImage && (
                    <Link
                      to={`/events/${ev.slug}`}
                      className="block aspect-[16/10] bg-[#E6DFD1] overflow-hidden"
                    >
                      <HotelImage
                        src={ev.bannerImage}
                        alt={ev.title}
                        containerClassName="w-full h-full"
                        className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-500"
                      />
                    </Link>
                  )}
                  <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#8C7046] tabular-nums">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {ev.eventDate || 'Upcoming'}
                          {ev.eventTime ? ` · ${ev.eventTime}` : ''}
                        </span>
                      </div>
                      <h2 className="font-display text-xl text-[#202D29] mt-1.5">
                        <Link to={`/events/${ev.slug}`} className="hover:text-[#8C7046]">
                          {ev.title}
                        </Link>
                      </h2>
                      <p className="text-sm text-[#525852] mt-2 leading-relaxed line-clamp-3">
                        {ev.description}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-[#202D29]/10 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#6F7D70] truncate">
                        {ev.location || 'Banquet Hall'}
                      </span>
                      <Link
                        to={`/events/${ev.slug}`}
                        className="inline-flex items-center gap-1 font-medium text-[#202D29] hover:text-[#8C7046] shrink-0"
                      >
                        <span>View Event</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
