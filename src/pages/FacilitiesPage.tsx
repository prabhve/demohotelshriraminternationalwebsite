import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useSiteContent } from '../context/SiteContentContext';
import { PageHeader } from '../components/ui/PageHeader';
import { FacilityExplorer } from '../components/facilities/FacilityExplorer';
import { Reveal } from '../components/ui/Reveal';
import { EditorialLine } from '../components/motion/EditorialLine';
import { TextMaskReveal } from '../components/motion/TextMaskReveal';

export default function FacilitiesPage() {
  const { routeSeo } = useSiteContent();

  return (
    <>
      <PageHeader
        kicker="Facilities & Guest Services"
        title="Thoughtful Amenities for Every Stay"
        description="From 40 air-conditioned rooms and on-site multicuisine dining to elevator access, generator backup, parking, laundry, and travel assistance — everything is structured around practical guest comfort."
        breadcrumbs={routeSeo['/facilities']?.breadcrumbs || [{ label: 'Home', path: '/' }, { label: 'Facilities & Services', path: '/facilities' }]}
      />

      {/* Interactive Visual Facility Explorer & Complete 15-Facility Directory */}
      <section className="sri-section-compact bg-[#F2EEE5]/75">
        <div className="sri-container">
          <FacilityExplorer />
        </div>
      </section>

      {/* Conversion Strip */}
      <section className="sri-section-compact bg-[#FCFAF6] border-t border-[#202D29]/10">
        <Reveal className="sri-container flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <TextMaskReveal>
              <h2 className="font-display text-2xl sm:text-3xl text-[#202D29]">
                Need Specific Arrangements for Your Visit?
              </h2>
            </TextMaskReveal>
            <EditorialLine tone="bronze" className="max-w-20 my-3" />
            <p className="text-sm text-[#525852] leading-relaxed">
              Speak with reception about extra beds, seasonal room heaters, corporate
              group stays, laundry support, or indoor banquet hall bookings.
            </p>
          </div>
          <div className="flex flex-col min-[415px]:flex-row min-[415px]:flex-wrap gap-3 shrink-0">
            <Link
              to="/contact?type=room#enquiry-desk"
              className="w-full min-[415px]:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#202D29] text-[#FCFAF6] text-sm font-medium hover:bg-[#2F413B] transition-colors group"
            >
              <span>Enquire With Reception</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            </Link>
            <Link
              to="/banquet"
              className="w-full min-[415px]:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 border border-[#202D29]/20 text-[#202D29] text-sm font-medium hover:bg-[#F2EEE5] transition-colors"
            >
              <span>Explore Banquet Hall</span>
            </Link>
          </div>
        </Reveal>
      </section>
    </>
  );
}
