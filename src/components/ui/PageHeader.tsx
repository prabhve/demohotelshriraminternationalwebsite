import { Link } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'motion/react';
import { ChevronRight } from 'lucide-react';
import type { BreadcrumbItem } from '../../types/hotel';
import { TextMaskReveal } from '../motion/TextMaskReveal';
import { EditorialLine } from '../motion/EditorialLine';
import { useEffectiveReducedMotion } from '../../hooks/useEffectiveReducedMotion';

interface PageHeaderProps {
  kicker: string;
  title: string;
  description: string;
  breadcrumbs: BreadcrumbItem[];
}

export function PageHeader({
  kicker,
  title,
  description,
  breadcrumbs,
}: PageHeaderProps) {
  const reduceMotion = useEffectiveReducedMotion();
  // Window scroll tracking prevents Motion target ref hydration errors across Suspense page mounts
  const { scrollY } = useScroll();
  const contentY = useTransform(scrollY, [0, 380], ['0%', '14%']);
  const contentOpacity = useTransform(scrollY, [0, 360], [1, 0.72]);

  return (
    <section
      className="relative overflow-hidden bg-[#202D29] text-[#FCFAF6] pt-24 pb-12 min-[415px]:pt-28 min-[415px]:pb-14 md:pt-32 md:pb-18 border-b border-[#FCFAF6]/10"
    >
      {/* Subtle architectural gradient depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#2B3D37]/40 via-transparent to-[#16201D]/65"
      />

      <motion.div
        style={reduceMotion ? undefined : { y: contentY, opacity: contentOpacity }}
        className={`relative z-10 sri-container ${reduceMotion ? '' : 'will-change-transform'}`}
      >
        <motion.nav
          aria-label="Breadcrumb"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="mb-5 sm:mb-7"
        >
          <ol className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs text-[#FCFAF6]/70">
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <li key={crumb.path} className="inline-flex items-center gap-1.5 sm:gap-2">
                  {idx > 0 && (
                    <ChevronRight
                      className="w-3.5 h-3.5 text-[#A88A5C] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  {isLast ? (
                    <span
                      className="text-[#FCFAF6] font-medium"
                      aria-current="page"
                    >
                      {crumb.name}
                    </span>
                  ) : (
                    <Link
                      to={crumb.path}
                      className="hover:text-[#FCFAF6] transition-colors"
                    >
                      {crumb.name}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </motion.nav>

        <div className="max-w-3xl">
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="font-accent italic text-base sm:text-lg md:text-xl text-[#D6BE96] mb-2.5 sm:mb-3"
          >
            {kicker}
          </motion.p>

          <TextMaskReveal immediate delay={0.1}>
            <h1 className="font-display sri-page-title font-medium text-[#FCFAF6]">
              {title}
            </h1>
          </TextMaskReveal>

          <EditorialLine tone="bronze" delay={0.22} className="max-w-28 mt-5 sm:mt-6" />

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.58, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="mt-4 sm:mt-5 text-sm min-[360px]:text-[15px] md:text-lg text-[#FCFAF6]/82 leading-relaxed max-w-2xl"
          >
            {description}
          </motion.p>
        </div>
      </motion.div>
    </section>
  );
}
