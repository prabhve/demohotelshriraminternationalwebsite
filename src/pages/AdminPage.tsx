import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  Activity,
  BedDouble,
  CalendarClock,
  ExternalLink,
  FileEdit,
  Images,
  Inbox,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { auth, db, googleProvider, signInWithPopup, signOut } from '../lib/firebase';
import { useSiteContent } from '../context/SiteContentContext';
import {
  ADMIN_AUTHORIZED_EMAIL,
  type EnquiryRecord,
  type StaffRole,
} from '../types/admin';
import { getRolePermissions, type AdminTabKey } from '../utils/rbac';
import { AdminLoginGate } from '../components/admin/AdminLoginGate';
import { MonitoringTab } from '../components/admin/MonitoringTab';
import { EnquiriesInboxTab } from '../components/admin/EnquiriesInboxTab';
import { PmsTab } from '../components/admin/PmsTab';
import { EventsTab } from '../components/admin/EventsTab';
import { CmsEditorTab } from '../components/admin/CmsEditorTab';
import { MediaGalleryTab } from '../components/admin/MediaGalleryTab';
import { StaffAuditTab } from '../components/admin/StaffAuditTab';

interface TabNavItem {
  key: AdminTabKey;
  label: string;
  shortLabel: string;
  group: 'Operations' | 'Website & Content' | 'Administration';
  icon: typeof Activity;
}

const ALL_ADMIN_TABS: TabNavItem[] = [
  {
    key: 'overview',
    label: 'Overview & Analytics',
    shortLabel: 'Overview',
    group: 'Operations',
    icon: Activity,
  },
  {
    key: 'enquiries',
    label: 'Enquiries Inbox',
    shortLabel: 'Enquiries',
    group: 'Operations',
    icon: Inbox,
  },
  {
    key: 'pms',
    label: '40-Room PMS & Folios',
    shortLabel: 'PMS Rooms',
    group: 'Operations',
    icon: BedDouble,
  },
  {
    key: 'events',
    label: 'Events Manager',
    shortLabel: 'Events',
    group: 'Operations',
    icon: CalendarClock,
  },
  {
    key: 'cms',
    label: 'Website CMS Editor',
    shortLabel: 'Website CMS',
    group: 'Website & Content',
    icon: FileEdit,
  },
  {
    key: 'media',
    label: 'Photos & Video Library',
    shortLabel: 'Media',
    group: 'Website & Content',
    icon: Images,
  },
  {
    key: 'staff_audit',
    label: 'Staff RBAC & Audit Logs',
    shortLabel: 'Staff & Audit',
    group: 'Administration',
    icon: Users,
  },
];

export default function AdminPage() {
  const {
    settings,
    cloudConnected,
    isOnline,
    lastSyncAt,
    draftSectionKeys,
  } = useSiteContent();

  // Server passcode fallback token stays strictly in React memory
  const [serverToken, setServerToken] = useState<string | null>(null);
  const [serverEmail, setServerEmail] = useState<string | null>(null);

  const [firebaseEmail, setFirebaseEmail] = useState<string | null>(null);
  const [resolvedRole, setResolvedRole] = useState<StaffRole | null>(null);
  const [firebaseNotice, setFirebaseNotice] = useState<string | null>(null);
  const [googleLinking, setGoogleLinking] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTabKey>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [prefillEnquiry, setPrefillEnquiry] = useState<EnquiryRecord | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setFirebaseEmail(null);
        setResolvedRole(null);
        return;
      }

      const signedEmail = (user.email || '').trim().toLowerCase();
      if (signedEmail === ADMIN_AUTHORIZED_EMAIL.toLowerCase() && user.emailVerified) {
        setFirebaseEmail(signedEmail);
        setResolvedRole('owner');
        setFirebaseNotice(null);
        return;
      }

      // Check active staff assignment in Firestore /admins/{uid}
      try {
        const snap = await getDoc(doc(db, 'admins', user.uid));
        if (snap.exists()) {
          const data = snap.data() as { role?: StaffRole; active?: boolean };
          if (data.active && data.role && user.emailVerified) {
            setFirebaseEmail(signedEmail);
            setResolvedRole(data.role);
            setFirebaseNotice(null);
            return;
          }
        }
      } catch {
        // Unauthorized / unlinked account
      }

      setFirebaseEmail(null);
      setResolvedRole(null);
      setFirebaseNotice(
        `Signed out ${signedEmail || 'account'}. If you are hotel staff, share your Firebase UID (${user.uid}) with the owner (${ADMIN_AUTHORIZED_EMAIL}) so your role can be activated.`
      );
      await signOut(auth);
    });
    return () => unsub();
  }, []);

  const isCloudAuthed = Boolean(firebaseEmail) && Boolean(resolvedRole);
  const isServerAuthed =
    Boolean(serverToken) && serverEmail === ADMIN_AUTHORIZED_EMAIL.toLowerCase();
  const isAuthenticated = isCloudAuthed || isServerAuthed;

  const effectiveRole: StaffRole = resolvedRole || 'owner';
  const permissions = useMemo(() => getRolePermissions(effectiveRole), [effectiveRole]);

  const visibleTabs = useMemo(
    () => ALL_ADMIN_TABS.filter((t) => permissions.allowedTabs.includes(t.key)),
    [permissions.allowedTabs]
  );

  // Keep active tab valid when switching staff roles
  useEffect(() => {
    if (!permissions.allowedTabs.includes(activeTab)) {
      setActiveTab(permissions.allowedTabs[0] || 'overview');
    }
  }, [activeTab, permissions.allowedTabs]);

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
      await signInWithPopup(auth, googleProvider);
    } catch {
      setFirebaseNotice('Google sign-in popup was closed or blocked by the browser.');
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

  const currentTabMeta =
    visibleTabs.find((t) => t.key === activeTab) || visibleTabs[0] || ALL_ADMIN_TABS[0];

  const handleSelectTab = (key: AdminTabKey) => {
    setActiveTab(key);
    setMobileMenuOpen(false);
  };

  const handleConvertEnquiryToPms = (enq: EnquiryRecord) => {
    setPrefillEnquiry(enq);
    setActiveTab('pms');
  };

  const activeEmail = firebaseEmail || serverEmail || ADMIN_AUTHORIZED_EMAIL;

  const renderSidebarNav = () => {
    const groups: TabNavItem['group'][] = ['Operations', 'Website & Content', 'Administration'];
    return groups.map((grp) => {
      const items = visibleTabs.filter((t) => t.group === grp);
      if (items.length === 0) return null;
      return (
        <div key={grp} className="space-y-1 pt-2 first:pt-0">
          <p className="px-3 text-[10px] font-medium uppercase tracking-wider text-[#D6BE96]/75">
            {grp}
          </p>
          {items.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelectTab(tab.key)}
                className={`w-full min-h-[42px] px-3.5 py-2 text-left text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#A88A5C] text-[#FCFAF6]'
                    : 'text-[#FCFAF6]/80 hover:bg-[#FCFAF6]/10 hover:text-[#FCFAF6]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </span>
                {tab.key === 'cms' && draftSectionKeys.length > 0 && (
                  <span className="px-1.5 py-0.5 bg-amber-400 text-[#202D29] text-[10px] font-bold">
                    {draftSectionKeys.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      );
    });
  };

  return (
    <div className="min-h-screen bg-[#F6F4EF] text-[#1D2421] flex flex-col lg:flex-row">
      {/* Desktop Fixed 256px Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#202D29] text-[#FCFAF6] border-r border-[#202D29]">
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
            <p className="text-[11px] text-[#D6BE96] truncate">{permissions.roleLabel}</p>
          </div>
        </div>

        <nav aria-label="Admin sections" className="flex-1 p-3 space-y-3 overflow-y-auto">
          {renderSidebarNav()}
        </nav>

        <div className="p-4 border-t border-[#FCFAF6]/10 space-y-2 text-xs">
          <p className="text-[11px] text-[#FCFAF6]/75 truncate">{activeEmail}</p>
          {permissions.canManageCms && draftSectionKeys.length > 0 && (
            <a
              href="/?preview=draft"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[38px] px-3 py-1.5 bg-amber-500/20 border border-amber-400/40 text-amber-100 inline-flex items-center justify-between"
            >
              <span>Preview Drafts ({draftSectionKeys.length})</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <Link
            to="/"
            className="w-full min-h-[38px] px-3 py-1.5 border border-[#FCFAF6]/20 text-[#FCFAF6] hover:border-[#D6BE96] inline-flex items-center justify-between"
          >
            <span>View Live Website</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full min-h-[38px] px-3 py-1.5 bg-[#FCFAF6]/10 text-[#FCFAF6] hover:bg-red-900/50 inline-flex items-center justify-between cursor-pointer"
          >
            <span>Sign Out</span>
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#202D29] text-[#FCFAF6] flex flex-col justify-between p-4 overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#FCFAF6]/10">
                <div>
                  <p className="font-display text-base text-[#FCFAF6]">Operations Console</p>
                  <p className="text-[11px] text-[#D6BE96]">{permissions.roleLabel}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close admin menu"
                  className="w-9 h-9 inline-flex items-center justify-center text-[#FCFAF6]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="space-y-3">{renderSidebarNav()}</nav>
            </div>

            <div className="pt-4 border-t border-[#FCFAF6]/10 space-y-2 text-xs">
              <Link
                to="/"
                className="w-full min-h-[40px] px-3 border border-[#FCFAF6]/20 flex items-center justify-between"
              >
                <span>View Live Website</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full min-h-[40px] px-3 bg-[#FCFAF6]/10 flex items-center justify-between cursor-pointer"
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
                {settings.name} / {permissions.roleLabel} / {currentTabMeta.shortLabel}
              </p>
              <h1 className="font-display text-lg sm:text-xl text-[#202D29] truncate">
                {currentTabMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline-block text-[11px] text-[#525852] px-2.5 py-1 bg-[#F6F4EF] border border-[#202D29]/12 tabular-nums">
              {!isOnline
                ? 'Offline'
                : isCloudAuthed
                  ? cloudConnected
                    ? `Cloud Sync Live${lastSyncAt ? ` · ${new Date(lastSyncAt).toLocaleTimeString()}` : ''}`
                    : 'Cloud Authenticated'
                  : 'Server Passcode Session'}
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
            {visibleTabs.map((tab) => {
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

        {/* Cloud Auth Upgrade Prompt for Server-Passcode-Only Session */}
        {!isCloudAuthed && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950">
            <span>
              Signed in via owner server passcode only. Connect Google Auth (
              {ADMIN_AUTHORIZED_EMAIL}) to read/write Cloud PMS bookings, enquiries, CMS drafts,
              and Firebase Storage media across devices.
            </span>
            <button
              type="button"
              disabled={googleLinking}
              onClick={() => void handleConnectCloudSync()}
              className="min-h-[36px] px-3.5 py-1.5 bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#D6BE96]" />
              <span>{googleLinking ? 'Connecting...' : 'Connect Google Cloud Auth'}</span>
            </button>
          </div>
        )}

        {firebaseNotice && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 bg-amber-50 border border-amber-200 text-xs text-amber-900">
            {firebaseNotice}
          </div>
        )}

        <div className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <MonitoringTab
              isCloudAuthed={isCloudAuthed}
              serverToken={serverToken}
              permissions={permissions}
              onNavigateTab={handleSelectTab}
            />
          )}

          {activeTab === 'enquiries' && permissions.canManageEnquiries && (
            <EnquiriesInboxTab
              isCloudAuthed={isCloudAuthed}
              actorEmail={activeEmail}
              actorRole={effectiveRole}
              permissions={permissions}
              onConvertEnquiryToPms={handleConvertEnquiryToPms}
            />
          )}

          {activeTab === 'pms' && (
            <PmsTab
              isCloudAuthed={isCloudAuthed}
              actorEmail={activeEmail}
              actorRole={effectiveRole}
              permissions={permissions}
              prefillEnquiry={prefillEnquiry}
              onClearPrefill={() => setPrefillEnquiry(null)}
            />
          )}

          {activeTab === 'events' && permissions.canManageEvents && (
            <EventsTab serverToken={serverToken} />
          )}

          {activeTab === 'cms' && permissions.canManageCms && <CmsEditorTab />}

          {activeTab === 'media' && permissions.canManageMedia && (
            <MediaGalleryTab serverToken={serverToken} />
          )}

          {activeTab === 'staff_audit' &&
            (permissions.canManageStaff || permissions.canViewAuditLogs) && (
              <StaffAuditTab
                isCloudAuthed={isCloudAuthed}
                actorEmail={activeEmail}
                actorRole={effectiveRole}
                permissions={permissions}
              />
            )}
        </div>
      </div>
    </div>
  );
}
