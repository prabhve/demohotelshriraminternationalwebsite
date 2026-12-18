import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { useSiteContent } from '../context/SiteContentContext';
import type { FaqItem } from '../types/hotel';
import { PageHeader } from '../components/ui/PageHeader';
import { Reveal } from '../components/ui/Reveal';

const FAQ_CATEGORIES: ('All' | FaqItem['category'])[] = [
  'All',
  'Accommodation',
  'Booking & Policies',
  'Dining & Lounge',
  'Banquet & Events',
  'Location & Arrival',
];

export default function FaqPage() {
  const { faqItems, faqConfig, pageCopy, routeSeo } = useSiteContent();
  const availableCategories = useMemo(
    () =>
      (['All', ...faqConfig.visibleCategories] as ('All' | FaqItem['category'])[]).filter(
        (cat, idx, arr) => arr.indexOf(cat) === idx
      ),
    [faqConfig.visibleCategories]
  );
  const visibleFaqs = useMemo(
    () =>
      faqItems.filter(
        (item) => item.visible !== false && faqConfig.visibleCategories.includes(item.category)
      ),
    [faqConfig.visibleCategories, faqItems]
  );
  const [selectedCategory, setSelectedCategory] = useState<'All' | FaqItem['category']>('All');
  const [openId, setOpenId] = useState<string | null>(visibleFaqs[0]?.id ?? null);

  const filteredFaqs = useMemo(() => {
    if (selectedCategory === 'All') return visibleFaqs;
    return visibleFaqs.filter((item) => item.category === selectedCategory);
  }, [visibleFaqs, selectedCategory]);

  return (
    <>
      <PageHeader
        kicker={pageCopy.faq.headerKicker}
        title={pageCopy.faq.headerTitle}
        description={pageCopy.faq.headerDescription}
        breadcrumbs={routeSeo['/faq']?.breadcrumbs || [{ name: 'Home', path: '/' }, { name: 'FAQ', path: '/faq' }]}
      />

      <section className="sri-section-compact bg-[#FCFAF6]">
        <div className="max-w-5xl mx-auto px-[var(--sri-gutter)]">
          {/* Category Filter Tabs */}
          <div
            role="tablist"
            aria-label="Filter questions by topic"
            className="flex flex-wrap items-center gap-1.5 sm:gap-2 pb-6 sm:pb-8 border-b border-[#202D29]/12 mb-6 sm:mb-8"
          >
            {availableCategories.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(category)}
                  className={`relative min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#FCFAF6]'
                      : 'bg-[#F2EEE5] text-[#242724]/85 hover:bg-[#E6DFD1]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="faq-category-tab"
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                      className="absolute inset-0 bg-[#202D29]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{category}</span>
                </button>
              );
            })}
          </div>

          {/* Smooth Animated Accordion List */}
          <div className="divide-y divide-[#202D29]/12 border-b border-[#202D29]/12">
            {filteredFaqs.map((item) => {
              const isOpen = openId === item.id;
              return (
                <article key={item.id} className="py-4 sm:py-5">
                  <h2 className="font-display text-[17px] sm:text-xl text-[#202D29] leading-snug">
                    <button
                      type="button"
                      onClick={() => setOpenId(isOpen ? null : item.id)}
                      aria-expanded={isOpen}
                      aria-controls={`faq-panel-${item.id}`}
                      className="w-full min-h-[44px] flex items-start justify-between gap-3 sm:gap-4 text-left cursor-pointer group"
                    >
                      <span className="group-hover:text-[#8C7046] transition-colors">
                        <span className="block font-sans text-xs text-[#6F7D70] font-normal mb-1">
                          {item.category}
                        </span>
                        {item.question}
                      </span>
                      <ChevronDown
                        className={`w-5 h-5 text-[#A88A5C] shrink-0 mt-4 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </h2>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        id={`faq-panel-${item.id}`}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="pt-3 pr-2 sm:pr-8 text-sm sm:text-base text-[#525852] leading-relaxed">
                          {item.answer}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </article>
              );
            })}
          </div>

          {/* Direct Escalation */}
          <Reveal className="mt-10 sm:mt-14 bg-[#F2EEE5] border border-[#202D29]/12 p-5 sm:p-8 lg:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-5 sm:gap-6">
            <div>
              <h3 className="font-display text-xl sm:text-2xl text-[#202D29]">
                {faqConfig.escalationTitle || 'Have Another Question?'}
              </h3>
              <p className="text-sm text-[#525852] mt-1.5 leading-relaxed">
                {faqConfig.escalationDescription ||
                  'Contact hotel reception directly for current room tariffs, group stay coordination, or banquet hall enquiries.'}
              </p>
            </div>
            <Link
              to={faqConfig.escalationCtaPath || '/contact#enquiry-desk'}
              className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#202D29] text-[#FCFAF6] text-sm font-medium hover:bg-[#2F413B] transition-colors shrink-0 whitespace-nowrap group"
            >
              <span>{faqConfig.escalationCtaLabel || 'Contact Reception'}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            </Link>
          </Reveal>
        </div>
      </section>
    </>
  );
}
