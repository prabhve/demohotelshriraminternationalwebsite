import { lazy, Suspense } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import HomePage from '../pages/HomePage';

const AboutPage = lazy(() => import('../pages/AboutPage'));
const AccommodationPage = lazy(() => import('../pages/AccommodationPage'));
const DiningPage = lazy(() => import('../pages/DiningPage'));
const BanquetPage = lazy(() => import('../pages/BanquetPage'));
const FacilitiesPage = lazy(() => import('../pages/FacilitiesPage'));
const GalleryPage = lazy(() => import('../pages/GalleryPage'));
const LocationPage = lazy(() => import('../pages/LocationPage'));
const ContactPage = lazy(() => import('../pages/ContactPage'));
const FaqPage = lazy(() => import('../pages/FaqPage'));

function RouteLoader() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center bg-[#FCFAF6] pt-24">
      <div className="text-center space-y-2">
        <div className="w-8 h-8 border-2 border-[#202D29]/20 border-t-[#A88A5C] rounded-full animate-spin mx-auto" />
        <p className="text-xs text-[#6F7D70] tracking-wide">Loading page...</p>
      </div>
    </div>
  );
}

function NotFoundPage() {
  return (
    <section className="min-h-[70vh] flex items-center justify-center bg-[#FCFAF6] pt-28 pb-20 px-5">
      <div className="max-w-lg text-center space-y-5">
        <p className="font-accent italic text-xl text-[#8C7046]">Page Not Found</p>
        <h1 className="font-display text-4xl text-[#202D29]">
          This Page Could Not Be Located
        </h1>
        <p className="text-sm sm:text-base text-[#525852] leading-relaxed">
          The address you requested is unavailable. Return to the Hotel Shri Ram
          International homepage or explore accommodation and contact details.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="px-6 py-3 bg-[#202D29] text-[#FCFAF6] text-sm font-medium hover:bg-[#2F413B] transition-colors"
          >
            Return Home
          </Link>
          <Link
            to="/contact"
            className="px-6 py-3 border border-[#202D29]/20 text-[#202D29] text-sm font-medium hover:bg-[#F2EEE5] transition-colors"
          >
            Contact Reception
          </Link>
        </div>
      </div>
    </section>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/accommodation" element={<AccommodationPage />} />
        <Route path="/dining" element={<DiningPage />} />
        <Route path="/banquet" element={<BanquetPage />} />
        <Route path="/facilities" element={<FacilitiesPage />} />
        <Route path="/gallery" element={<GalleryPage />} />
        <Route path="/location" element={<LocationPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
