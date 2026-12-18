import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Activity,
  BedDouble,
  ExternalLink,
  FileEdit,
  Images,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import { auth, googleProvider, signInWithPopup, signOut } from '../lib/firebase';
import { useSiteContent } from '../context/SiteContentContext';
import { ADMIN_AUTHORIZED_EMAIL, type EnquiryRecord } from '../types/admin';
import { AdminLoginGate } from '../components/admin/AdminLoginGate';
import { MonitoringTab } from '../components/admin/MonitoringTab';
import { PmsTab } from '../components/admin/PmsTab';
import { CmsEditorTab } from '../components/admin/CmsEditorTab';
import { MediaGalleryTab } from '../components/admin/MediaGalleryTab';

type AdminTabKey = 'monitoring' | 'pms' | 'cms' | 'media';

const ADMIN_TABS: { key: AdminTabKey; label: string; shortLabel: string; icon: typeof Activity }[] = [
  { key: 'monitoring', label: 'Overview & Monitoring', shortLabel: 'Monitoring', icon: Activity },
  { key: 'pms', label: 'PMS Rooms & Bookings', shortLabel: 'PMS & Rooms', icon: BedDouble },
  { key: 'cms', label: 'Website CMS Editor', shortLabel: 'Website CMS', icon: FileEdit },
  { key: 'media', label: 'Photos & Uploader', shortLabel: 'Photos', icon: Images },
];

export default function AdminPage() {
  const { settings, cloudConnected } = useSiteContent();

  // Server session token stays strictly in React memory (never persisted in localStorage)
  const [serverToken, setServerToken] = useState<string | null>(null);
  const [serverEmail, setServerEmail] = useState<string | null>(null);

  const [firebaseEmail, setFirebaseEmail] = useState<string | null>(null);
  const [firebaseNotice, setFirebaseNotice] = useState<string | null>(null);
  const [googleLinking, setGoogleLinking] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTabKey>('monitoring');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [prefillEnquiry, setPrefillEnquiry] = useState<EnquiryRecord | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) {
        setFirebaseEmail(null);
        return;
      }
      const signedEmail = user.email?.toLowerCase() || '';
      if (signedEmail === ADMIN_AUTHORIZED_EMAIL) {
        setFirebaseEmail(signedEmail);
        setFirebaseNotice(null);
      } else {
        setFirebaseEmail(null);
        setFirebaseNotice(
          `Signed out ${signedEmail || 'unauthorized account'}. Only ${ADMIN_AUTHORIZED_EMAIL} can manage this portal.`
        );
        void signOut(auth);
      }
    });
    return () => unsub();
  }, []);

  const isCloudAuthed = firebaseEmail === ADMIN_AUTHORIZED_EMAIL;
  const isServerAuthed = Boolean(serverToken) && serverEmail === ADMIN_AUTHORIZED_EMAIL;
  const isAuthenticated = isCloudAuthed || isServerAuthed;

  const handleSignOut = async () => {
    setServerToken(null);
    setServerEmail(null);
    if (auth.currentUser) {
      await signOut(auth);
    }
  };

  const handleConnectCloudSync = async () => {
    if (googleLinking) return;
    setGoogleLinking(true);
    setFirebaseNotice(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const signedEmail = cred.user.email?.toLowerCase() || '';
      if (signedEmail !== ADMIN_AUTHORIZED_EMAIL) {
        await signOut(auth);
        setFirebaseNotice(
          `Signed in as ${signedEmail || 'unknown account'}. Only ${ADMIN_AUTHORIZED_EMAIL} can connect Cloud Sync.`
        );
      }
    } catch {
      setFirebaseNotice('Google sign-in window closed or blocked by browser.');
    } finally {
      setGoogleLinking(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <AdminLoginGate
        firebaseNotice={firebaseNotice}
        onServerAuthenticated={(token, email) => {
          setServerToken(token);
          setServerEmail(email);
        }}
      />
    );
  }

  const currentTabMeta = ADMIN_TABS.find((t) => t.key === activeTab) || ADMIN_TABS[0];

  const handleSelectTab = (key: AdminTabKey) => {
    setActiveTab(key);
    setMobileMenuOpen(false);
  };

  const handleConvertEnquiryToPms = (enq: EnquiryRecord) => {
    setPrefillEnquiry(enq);
    setActiveTab('pms');
  };

  return (
    <div className="min-h-screen bg-[#F6F4EF] text-[#1D2421] flex flex-col lg:flex-row">
      {/* Desktop Fixed 240px Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 bg-[#202D29] text-[#FCFAF6] border-r border-[#202D29]">
        <div className="p-5 border-b border-[#FCFAF6]/10 flex items-center gap-3">
          <img
            src={settings.brandLogo}
            alt="Hotel Monogram"
            className="w-9 h-9 rounded-sm shrink-0"
          />
          <div className="min-w-0">
            <p className="font-display text-base text-[#FCFAF6] truncate">
              {settings.shortName}
            </p>
            <p className="text-[11px] text-[#D6BE96] truncate">Admin Console</p>
          </div>
        </div>

        <nav aria-label="Admin sections" className="flex-1 p-3 space-y-1">
          {ADMIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelectTab(tab.key)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 text-left text-xs font-medium flex items-center gap-3 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#A88A5C] text-[#FCFAF6]'
                    : 'text-[#FCFAF6]/80 hover:bg-[#FCFAF6]/10 hover:text-[#FCFAF6]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#FCFAF6]/10 space-y-2.5 text-xs">
          <p className="text-[11px] text-[#FCFAF6]/65 truncate">
            {firebaseEmail || serverEmail}
          </p>
          <Link
            to="/"
            className="w-full min-h-[40px] px-3 py-2 border border-[#FCFAF6]/20 text-[#FCFAF6] hover:border-[#D6BE96] inline-flex items-center justify-between"
          >
            <span>View Live Website</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full min-h-[40px] px-3 py-2 bg-[#FCFAF6]/10 text-[#FCFAF6] hover:bg-red-900/50 inline-flex items-center justify-between cursor-pointer"
          >
            <span>Sign Out</span>
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>

      {/* Mobile Slide-over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] bg-[#202D29] text-[#FCFAF6] flex flex-col justify-between p-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#FCFAF6]/10">
                <p className="font-display text-base text-[#FCFAF6]">Admin Portal</p>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close admin menu"
                  className="w-9 h-9 inline-flex items-center justify-center text-[#FCFAF6]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {ADMIN_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => handleSelectTab(tab.key)}
                      className={`w-full min-h-[44px] px-3.5 py-2.5 text-left text-xs font-medium flex items-center gap-3 ${
                        active ? 'bg-[#A88A5C] text-[#FCFAF6]' : 'text-[#FCFAF6]/80'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="pt-4 border-t border-[#FCFAF6]/10 space-y-2 text-xs">
              <Link
                to="/"
                className="w-full min-h-[42px] px-3 border border-[#FCFAF6]/20 flex items-center justify-between"
              >
                <span>View Live Website</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full min-h-[42px] px-3 bg-[#FCFAF6]/10 flex items-center justify-between cursor-pointer"
              >
                <span>Sign Out</span>
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Breadcrumb & Status Bar */}
        <header className="bg-white border-b border-[#202D29]/12 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open admin navigation"
              className="lg:hidden w-10 h-10 border border-[#202D29]/15 inline-flex items-center justify-center text-[#202D29] shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] text-[#6F7D70] truncate">
                {settings.name} / Admin / {currentTabMeta.shortLabel}
              </p>
              <h1 className="font-display text-lg sm:text-xl text-[#202D29] truncate">
                {currentTabMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-block text-xs text-[#525852] px-2.5 py-1 bg-[#F6F4EF] border border-[#202D29]/12">
              {isCloudAuthed
                ? cloudConnected
                  ? 'Cloud Sync Active'
                  : 'Cloud Authenticated'
                : 'Local + Server Session'}
            </span>
            <Link
              to="/"
              className="min-h-[38px] px-3 py-1.5 border border-[#202D29]/20 text-xs font-medium text-[#202D29] hover:border-[#A88A5C] inline-flex items-center gap-1.5"
            >
              <span className="hidden sm:inline">Live Site</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              aria-label="Sign out"
              className="lg:hidden min-h-[38px] px-2.5 border border-[#202D29]/20 text-xs text-[#202D29] inline-flex items-center justify-center"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Mobile Quick Tab Switcher */}
        <div className="lg:hidden bg-white border-b border-[#202D29]/10 px-4 py-2 overflow-x-auto">
          <div className="flex items-center gap-1.5 min-w-max">
            {ADMIN_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => handleSelectTab(tab.key)}
                  className={`min-h-[38px] px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#202D29] text-[#FCFAF6]'
                      : 'bg-[#F6F4EF] text-[#242724]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Cloud Sync Activation Notice if signed in via password only */}
        {!isCloudAuthed && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950">
            <span>
              You are signed in via password. Changes currently save in this browser/server session.
              Connect Google Sign-In ({ADMIN_AUTHORIZED_EMAIL}) to sync live updates across all visitors
              &amp; devices.
            </span>
            <button
              type="button"
              disabled={googleLinking}
              onClick={() => void handleConnectCloudSync()}
              className="min-h-[36px] px-3.5 py-1.5 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#D6BE96]" />
              <span>{googleLinking ? 'Connecting...' : 'Connect Cloud Sync (Google)'}</span>
            </button>
          </div>
        )}

        {firebaseNotice && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 bg-amber-50 border border-amber-200 text-xs text-amber-900">
            {firebaseNotice}
          </div>
        )}

        <div className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {activeTab === 'monitoring' && (
            <MonitoringTab
              isCloudAuthed={isCloudAuthed}
              serverToken={serverToken}
              onConvertEnquiryToPms={handleConvertEnquiryToPms}
            />
          )}
          {activeTab === 'pms' && (
            <PmsTab
              isCloudAuthed={isCloudAuthed}
              prefillEnquiry={prefillEnquiry}
              onClearPrefill={() => setPrefillEnquiry(null)}
            />
          )}
          {activeTab === 'cms' && <CmsEditorTab />}
          {activeTab === 'media' && <MediaGalleryTab serverToken={serverToken} />}
        </div>
      </div>
    </div>
  );
}
