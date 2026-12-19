import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  Activity,
  BedDouble,
  CalendarClock,
  ChevronRight,
  ExternalLink,
  FileEdit,
  FileText,
  Images,
  Inbox,
  Loader2,
  LogOut,
  Menu,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  firebaseProjectId,
  googleProvider,
  signInWithPopup,
  signOut,
} from '../lib/firebase';
import { formatGoogleSignInError } from '../utils/authErrors';
import { useSiteContent } from '../context/SiteContentContext';
import {
  ADMIN_AUTHORIZED_EMAIL,
  type EnquiryRecord,
  type StaffRole,
} from '../types/admin';
import {
  getRolePermissions,
  isValidStaffRole,
  type AdminTabKey,
  type RolePermissions,
} from '../utils/rbac';
import {
  CMS_NAV_ITEMS,
  parseAdminRoute,
  PMS_NAV_ITEMS,
  type CmsPageSlug,
  type PmsSubViewSlug,
} from '../utils/adminRoutes';
import { AdminLoginGate } from '../components/admin/AdminLoginGate';
import { MonitoringTab } from '../components/admin/MonitoringTab';
import { EnquiriesInboxTab } from '../components/admin/EnquiriesInboxTab';
import { EnquiryToPmsModal } from '../components/admin/EnquiryToPmsModal';
import { PmsTab } from '../components/admin/PmsTab';
import { EventsTab } from '../components/admin/EventsTab';
import { CmsEditorTab } from '../components/admin/CmsEditorTab';
import { MediaGalleryTab } from '../components/admin/MediaGalleryTab';
import { StaffAuditTab } from '../components/admin/StaffAuditTab';
import { SystemSettingsTab } from '../components/admin/SystemSettingsTab';
import { getEnquiryPmsEligibility } from '../utils/enquiryClassification';

interface TabNavItem {
  key: AdminTabKey;
  slug: string;
  label: string;
  shortLabel: string;
  group: 'Command' | 'Website & Content' | 'Operations & PMS' | 'Governance & System';
  icon: typeof Activity;
}

const ALL_ADMIN_TABS: TabNavItem[] = [
  {
    key: 'overview',
    slug: 'overview',
    label: 'Overview & Monitoring',
    shortLabel: 'Overview',
    group: 'Command',
    icon: Activity,
  },
  {
    key: 'pms',
    slug: 'pms',
    label: 'PMS',
    shortLabel: 'PMS',
    group: 'Operations & PMS',
    icon: BedDouble,
  },
  {
    key: 'enquiries',
    slug: 'enquiries',
    label: 'Guest Enquiries',
    shortLabel: 'Enquiries',
    group: 'Operations & PMS',
    icon: Inbox,
  },
  {
    key: 'events',
    slug: 'events',
    label: 'Events Management',
    shortLabel: 'Events',
    group: 'Operations & PMS',
    icon: CalendarClock,
  },
  {
    key: 'cms',
    slug: 'cms',
    label: 'Website CMS',
    shortLabel: 'Website CMS',
    group: 'Website & Content',
    icon: FileEdit,
  },
  {
    key: 'media',
    slug: 'media',
    label: 'Media Library',
    shortLabel: 'Media',
    group: 'Website & Content',
    icon: Images,
  },
  {
    key: 'staff',
    slug: 'staff',
    label: 'Staff & Permissions',
    shortLabel: 'Staff',
    group: 'Governance & System',
    icon: Users,
  },
  {
    key: 'audit',
    slug: 'audit',
    label: 'Audit Logs',
    shortLabel: 'Audit Logs',
    group: 'Governance & System',
    icon: FileText,
  },
  {
    key: 'system',
    slug: 'system',
    label: 'System Settings',
    shortLabel: 'System',
    group: 'Governance & System',
    icon: Settings,
  },
];

function isPmsSubViewPermitted(slug: PmsSubViewSlug, permissions: RolePermissions): boolean {
  switch (slug) {
    case 'rooms':
      return permissions.canViewRooms;
    case 'housekeeping':
      return permissions.canManageHousekeeping || permissions.canViewRooms;
    case 'bookings':
    case 'guests':
    case 'check-in':
    case 'check-out':
      return permissions.canManageBookings;
    case 'payments':
      return permissions.canManagePayments;
    case 'reports':
      return permissions.canViewFinancials;
    default:
      return false;
  }
}

export default function AdminPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const {
    settings,
    cloudConnected,
    isOnline,
    lastSyncAt,
    syncError,
    draftSectionKeys,
  } = useSiteContent();

  // Server passcode session state (token stays in React memory + HttpOnly cookie on server)
  const [serverToken, setServerToken] = useState<string | null>(null);
  const [serverCookieAuthed, setServerCookieAuthed] = useState(false);
  const [serverEmail, setServerEmail] = useState<string | null>(null);
  const [serverRole, setServerRole] = useState<StaffRole | null>(null);

  // Firebase Cloud auth state
  const [firebaseEmail, setFirebaseEmail] = useState<string | null>(null);
  const [resolvedRole, setResolvedRole] = useState<StaffRole | null>(null);
  const [firebaseNotice, setFirebaseNotice] = useState<string | null>(null);
  const [googleLinking, setGoogleLinking] = useState(false);

  // Readiness gates prevent login-screen flicker during browser refresh
  const [firebaseChecking, setFirebaseChecking] = useState(true);
  const [serverChecking, setServerChecking] = useState(true);

  const [activeTab, setActiveTab] = useState<AdminTabKey>('overview');
  const [activeCmsSlug, setActiveCmsSlug] = useState<CmsPageSlug>('settings');
  const [activePmsSlug, setActivePmsSlug] = useState<PmsSubViewSlug>('rooms');
  const [cmsNavExpanded, setCmsNavExpanded] = useState(false);
  const [pmsNavExpanded, setPmsNavExpanded] = useState(false);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [prefillEnquiry, setPrefillEnquiry] = useState<EnquiryRecord | null>(null);
  const [conversionModalEnquiry, setConversionModalEnquiry] = useState<EnquiryRecord | null>(null);
  const [jumpToPmsBookingId, setJumpToPmsBookingId] = useState<string | null>(null);

  // Verify persistent HttpOnly server session on mount / browser refresh
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/admin/session', {
          method: 'GET',
          credentials: 'same-origin',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            authenticated?: boolean;
            email?: string;
            role?: string;
          };
          if (data.ok && data.authenticated && data.email && isValidStaffRole(data.role)) {
            setServerCookieAuthed(true);
            setServerEmail(data.email);
            setServerRole(data.role);
          }
        }
      } catch {
        // Server session endpoint optional when purely offline
      } finally {
        if (active) setServerChecking(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Track Firebase authentication & validate role server-side + against Firestore /admins/{uid}
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      try {
        if (!user) {
          setFirebaseEmail(null);
          setResolvedRole(null);
          return;
        }

        const signedEmail = (user.email || '').trim().toLowerCase();
        if (!user.emailVerified || !signedEmail) {
          setFirebaseEmail(null);
          setResolvedRole(null);
          setFirebaseNotice(
            `Signed out ${signedEmail || 'account'}: verified email address is required for admin access.`
          );
          await signOut(auth);
          return;
        }

        // 1. Validate ID token and authoritative staff role on server first
        let serverRejected = false;
        let serverRejectMsg = '';
        try {
          const idToken = await user.getIdToken();
          const sessionRes = await fetch('/api/admin/session', {
            method: 'GET',
            credentials: 'same-origin',
            headers: {
              Authorization: `Bearer ${idToken}`,
              'X-Requested-With': 'XMLHttpRequest',
            },
          });
          if (sessionRes.ok) {
            const payload = (await sessionRes.json()) as {
              ok?: boolean;
              role?: string;
              email?: string;
            };
            if (payload.ok && isValidStaffRole(payload.role)) {
              setFirebaseEmail(payload.email || signedEmail);
              setResolvedRole(payload.role);
              setFirebaseNotice(null);
              return;
            }
          } else if (sessionRes.status === 403 || sessionRes.status === 401) {
            const errBody = (await sessionRes.json().catch(() => null)) as {
              error?: string;
            } | null;
            serverRejected = true;
            serverRejectMsg =
              errBody?.error ||
              `Account ${signedEmail} is not authorized as active hotel staff.`;
          }
        } catch {
          // Transient API unavailability falls through cleanly to Firestore verification below
        }

        if (serverRejected) {
          setFirebaseEmail(null);
          setResolvedRole(null);
          setFirebaseNotice(
            `${serverRejectMsg} Share your Firebase UID (${user.uid}) with the owner (${ADMIN_AUTHORIZED_EMAIL}) so your role can be activated.`
          );
          await signOut(auth);
          return;
        }

        // 2. Fallback / primary Firestore verification
        if (signedEmail === ADMIN_AUTHORIZED_EMAIL.toLowerCase()) {
          setFirebaseEmail(signedEmail);
          setResolvedRole('owner');
          setFirebaseNotice(null);
          return;
        }

        try {
          const snap = await getDoc(doc(db, 'admins', user.uid));
          if (snap.exists()) {
            const data = snap.data() as { role?: StaffRole; active?: boolean };
            if (data.active && isValidStaffRole(data.role)) {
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
          `Signed out ${signedEmail}. If you are hotel staff, share your Firebase UID (${user.uid}) with the owner (${ADMIN_AUTHORIZED_EMAIL}) so your role can be activated.`
        );
        await signOut(auth);
      } finally {
        setFirebaseChecking(false);
      }
    });
    return () => unsub();
  }, []);

  const isCloudAuthed = Boolean(firebaseEmail) && Boolean(resolvedRole);
  const isServerAuthed =
    (Boolean(serverToken) || serverCookieAuthed) &&
    serverEmail === ADMIN_AUTHORIZED_EMAIL.toLowerCase() &&
    isValidStaffRole(serverRole);
  const isAuthenticated = isCloudAuthed || isServerAuthed;

  // Never fall back to 'owner' unless actually authenticated as owner
  const effectiveRole: StaffRole | null = isCloudAuthed
    ? resolvedRole
    : isServerAuthed
      ? serverRole
      : null;

  const permissions = useMemo(() => getRolePermissions(effectiveRole), [effectiveRole]);

  const visibleTabs = useMemo(
    () => ALL_ADMIN_TABS.filter((t) => permissions.allowedTabs.includes(t.key)),
    [permissions.allowedTabs]
  );

  const visiblePmsItems = useMemo(
    () => PMS_NAV_ITEMS.filter((item) => isPmsSubViewPermitted(item.slug, permissions)),
    [permissions]
  );

  // Sync URL sub-route with activeTab / sub-slug and detect unauthorized direct-route attempts
  const routeCheck = useMemo(() => parseAdminRoute(location.pathname), [location.pathname]);

  const routeDenied = Boolean(
    isAuthenticated &&
      effectiveRole &&
      ((routeCheck.requestedTab && !permissions.allowedTabs.includes(routeCheck.requestedTab)) ||
        (routeCheck.requestedTab === 'pms' &&
          !isPmsSubViewPermitted(routeCheck.pmsSubViewSlug, permissions)) ||
        Boolean(routeCheck.unrecognizedSlug))
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    if (routeCheck.requestedTab && permissions.allowedTabs.includes(routeCheck.requestedTab)) {
      setActiveTab(routeCheck.requestedTab);
      if (routeCheck.requestedTab === 'cms') {
        setActiveCmsSlug(routeCheck.cmsPageSlug);
        setCmsNavExpanded(true);
      } else if (routeCheck.requestedTab === 'pms') {
        if (isPmsSubViewPermitted(routeCheck.pmsSubViewSlug, permissions)) {
          setActivePmsSlug(routeCheck.pmsSubViewSlug);
        } else {
          setActivePmsSlug(permissions.isHousekeepingOnly ? 'housekeeping' : 'rooms');
        }
        setPmsNavExpanded(true);
      }
    } else if (!permissions.allowedTabs.includes(activeTab)) {
      setActiveTab(permissions.allowedTabs[0] || 'overview');
    }
  }, [activeTab, isAuthenticated, permissions, routeCheck]);

  const handleSignOut = async () => {
    const activeToken = serverToken;
    setServerToken(null);
    setServerCookieAuthed(false);
    setServerEmail(null);
    setServerRole(null);
    setFirebaseEmail(null);
    setResolvedRole(null);

    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
        },
      });
    } catch {
      // Continue clearing local Firebase state
    }

    if (auth.currentUser) {
      await signOut(auth);
    }
    navigate('/admin', { replace: true });
  };

  const handleConnectCloudSync = async () => {
    if (googleLinking) return;
    setGoogleLinking(true);
    setFirebaseNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const formatted = formatGoogleSignInError(err, {
        hostname: typeof window !== 'undefined' ? window.location.hostname : '',
        projectId: firebaseProjectId,
      });
      setFirebaseNotice(
        formatted.code ? `${formatted.message} (${formatted.code})` : formatted.message
      );
    } finally {
      setGoogleLinking(false);
    }
  };

  if (firebaseChecking || serverChecking) {
    return (
      <div className="min-h-screen bg-[#F6F4EF] text-[#1D2421] flex flex-col items-center justify-center p-6">
        <div className="bg-white border border-[#202D29]/12 px-8 py-7 text-center space-y-3 shadow-[0_12px_36px_rgba(32,45,41,0.06)]">
          <Loader2 className="w-6 h-6 animate-spin text-[#8C7046] mx-auto" />
          <p className="font-display text-lg text-[#202D29]">Verifying Staff Session</p>
          <p className="text-xs text-[#6F7D70]">
            Checking encrypted authentication state and role permissions...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !effectiveRole) {
    return (
      <AdminLoginGate
        firebaseNotice={firebaseNotice}
        onServerAuthenticated={(token, email) => {
          setServerToken(token);
          setServerCookieAuthed(true);
          setServerEmail(email);
          setServerRole('owner');
        }}
      />
    );
  }

  const currentTabMeta =
    visibleTabs.find((t) => t.key === activeTab) || visibleTabs[0] || ALL_ADMIN_TABS[0];

  const handleSelectTab = (key: AdminTabKey) => {
    if (!permissions.allowedTabs.includes(key)) return;
    setActiveTab(key);
    setMobileMenuOpen(false);
    if (key === 'cms') {
      setCmsNavExpanded(true);
      navigate(`/admin/cms/${activeCmsSlug}`);
      return;
    }
    if (key === 'pms') {
      setPmsNavExpanded(true);
      const nextPmsSlug = isPmsSubViewPermitted(activePmsSlug, permissions)
        ? activePmsSlug
        : permissions.isHousekeepingOnly
          ? 'housekeeping'
          : 'rooms';
      setActivePmsSlug(nextPmsSlug);
      navigate(`/admin/pms/${nextPmsSlug}`);
      return;
    }
    const meta = ALL_ADMIN_TABS.find((t) => t.key === key);
    navigate(meta ? `/admin/${meta.slug}` : '/admin/overview', { replace: false });
  };

  const handleSelectCmsPage = (slug: CmsPageSlug) => {
    if (!permissions.canManageCms) return;
    setActiveTab('cms');
    setActiveCmsSlug(slug);
    setCmsNavExpanded(true);
    setMobileMenuOpen(false);
    navigate(`/admin/cms/${slug}`);
  };

  const handleSelectPmsSubView = (slug: PmsSubViewSlug) => {
    if (!isPmsSubViewPermitted(slug, permissions)) return;
    setActiveTab('pms');
    setActivePmsSlug(slug);
    setPmsNavExpanded(true);
    setMobileMenuOpen(false);
    navigate(`/admin/pms/${slug}`);
  };

  const handleConvertEnquiryToPms = (enq: EnquiryRecord) => {
    if (!permissions.canManageBookings) return;
    const eligibility = getEnquiryPmsEligibility(enq);
    if (!eligibility.eligible) {
      setFirebaseNotice(eligibility.reason);
      return;
    }
    setFirebaseNotice(null);
    setConversionModalEnquiry(enq);
  };

  const handleOpenPmsBooking = (bookingId: string) => {
    if (!permissions.canManageBookings || !bookingId) return;
    setJumpToPmsBookingId(bookingId);
    setActiveTab('pms');
    setActivePmsSlug('bookings');
    navigate('/admin/pms/bookings');
  };

  const activeEmail = firebaseEmail || serverEmail || ADMIN_AUTHORIZED_EMAIL;

  const activeCmsItem = CMS_NAV_ITEMS.find((item) => item.slug === activeCmsSlug);
  const activePmsItem = PMS_NAV_ITEMS.find((item) => item.slug === activePmsSlug);

  const pageHeadingTitle = routeDenied
    ? 'Access Restricted'
    : activeTab === 'cms' && activeCmsItem
      ? `${activeCmsItem.label} — Website CMS`
      : activeTab === 'pms' && activePmsItem
        ? `${activePmsItem.label} — PMS`
        : currentTabMeta.label;

  const renderSidebarNav = () => {
    const groups: TabNavItem['group'][] = [
      'Command',
      'Operations & PMS',
      'Website & Content',
      'Governance & System',
    ];
    return groups.map((grp) => {
      const items = visibleTabs.filter((t) => t.group === grp);
      if (items.length === 0) return null;
      return (
        <div key={grp} className="space-y-1 pt-3 first:pt-0">
          <p className="px-3 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#D6BE96]/70">
            {grp}
          </p>
          {items.map((tab) => {
            const Icon = tab.icon;
            const active = !routeDenied && activeTab === tab.key;
            const isCmsParent = tab.key === 'cms';
            const isPmsParent = tab.key === 'pms';
            const hasDropdown = isCmsParent || isPmsParent;
            const isExpanded = isCmsParent ? cmsNavExpanded : pmsNavExpanded;

            return (
              <div key={tab.key} className="space-y-0.5">
                <div
                  className={`w-full min-h-[40px] flex items-center justify-between transition-colors ${
                    active
                      ? 'bg-[#A88A5C] text-[#FCFAF6] shadow-sm'
                      : 'text-[#FCFAF6]/82 hover:bg-[#FCFAF6]/8 hover:text-[#FCFAF6]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectTab(tab.key)}
                    className="flex-1 min-w-0 min-h-[40px] pl-3.5 pr-2 py-2 text-left text-xs font-medium flex items-center gap-2.5 cursor-pointer"
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>

                  {isCmsParent && draftSectionKeys.length > 0 && (
                    <span
                      title={`${draftSectionKeys.length} pending draft(s)`}
                      className="px-1.5 py-0.5 bg-amber-400 text-[#202D29] text-[10px] font-bold leading-none tabular-nums shrink-0"
                    >
                      {draftSectionKeys.length}
                    </span>
                  )}

                  {hasDropdown && (
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${tab.label} submenu`}
                      title={isExpanded ? `Collapse ${tab.label}` : `Expand ${tab.label}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isCmsParent) {
                          setCmsNavExpanded((prev) => !prev);
                        } else if (isPmsParent) {
                          setPmsNavExpanded((prev) => !prev);
                        }
                      }}
                      className={`w-9 min-h-[40px] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'hover:bg-black/10 text-[#FCFAF6]'
                          : 'hover:bg-[#FCFAF6]/10 text-[#FCFAF6]/70 hover:text-[#FCFAF6]'
                      }`}
                    >
                      <ChevronRight
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          isExpanded ? 'rotate-90' : ''
                        }`}
                      />
                    </button>
                  )}
                </div>

                {isCmsParent && cmsNavExpanded && (
                  <div className="pl-3 pr-1 py-1 space-y-0.5 border-l border-[#A88A5C]/40 ml-5">
                    {CMS_NAV_ITEMS.map((sub) => {
                      const subActive = active && activeCmsSlug === sub.slug;
                      return (
                        <button
                          key={sub.slug}
                          type="button"
                          onClick={() => handleSelectCmsPage(sub.slug)}
                          className={`w-full py-1.5 px-2.5 text-left text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            subActive
                              ? 'bg-[#FCFAF6]/15 text-[#FCFAF6] font-medium'
                              : 'text-[#FCFAF6]/70 hover:text-[#FCFAF6] hover:bg-[#FCFAF6]/6'
                          }`}
                        >
                          <span className="truncate">{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {isPmsParent && pmsNavExpanded && (
                  <div className="pl-3 pr-1 py-1 space-y-0.5 border-l border-[#A88A5C]/40 ml-5">
                    {visiblePmsItems.map((sub) => {
                      const subActive = active && activePmsSlug === sub.slug;
                      return (
                        <button
                          key={sub.slug}
                          type="button"
                          onClick={() => handleSelectPmsSubView(sub.slug)}
                          className={`w-full py-1.5 px-2.5 text-left text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            subActive
                              ? 'bg-[#FCFAF6]/15 text-[#FCFAF6] font-medium'
                              : 'text-[#FCFAF6]/70 hover:text-[#FCFAF6] hover:bg-[#FCFAF6]/6'
                          }`}
                        >
                          <span className="truncate">{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      );
    });
  };

  return (
    <div className="min-h-screen bg-[#F6F4EF] text-[#1D2421] flex flex-col lg:flex-row">
      {/* Desktop Fixed 272px Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-68 lg:shrink-0 bg-[#202D29] text-[#FCFAF6] border-r border-[#202D29] lg:sticky lg:top-0 lg:h-screen">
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

        <nav aria-label="Admin sections" className="flex-1 p-3 space-y-2 overflow-y-auto sri-sidebar-scroll">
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
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#202D29] text-[#FCFAF6] flex flex-col justify-between p-4 overflow-y-auto sri-sidebar-scroll">
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#FCFAF6]/10">
                <div>
                  <p className="font-display text-base text-[#FCFAF6]">Admin Console</p>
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
              <nav aria-label="Mobile admin sections" className="space-y-3">
                {renderSidebarNav()}
              </nav>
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
              <nav
                aria-label="Breadcrumb"
                className="text-[11px] text-[#6F7D70] flex items-center gap-1.5 truncate"
              >
                <button
                  type="button"
                  onClick={() => handleSelectTab('overview')}
                  className="hover:text-[#202D29] cursor-pointer"
                >
                  Admin
                </button>
                <span>/</span>
                {routeDenied ? (
                  <span className="text-red-700 font-medium">Access Restricted</span>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSelectTab(currentTabMeta.key)}
                      className="hover:text-[#202D29] cursor-pointer"
                    >
                      {currentTabMeta.label}
                    </button>
                    {activeTab === 'cms' && activeCmsItem && (
                      <>
                        <span>/</span>
                        <span className="text-[#202D29] font-medium truncate">
                          {activeCmsItem.label}
                        </span>
                      </>
                    )}
                    {activeTab === 'pms' && activePmsItem && (
                      <>
                        <span>/</span>
                        <span className="text-[#202D29] font-medium truncate">
                          {activePmsItem.label}
                        </span>
                      </>
                    )}
                  </>
                )}
              </nav>
              <h1 className="font-display text-lg sm:text-xl text-[#202D29] truncate">
                {pageHeadingTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 border tabular-nums ${
                !isOnline || syncError
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : isCloudAuthed && cloudConnected
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-[#F6F4EF] border-[#202D29]/12 text-[#525852]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  !isOnline || syncError
                    ? 'bg-red-600'
                    : isCloudAuthed && cloudConnected
                      ? 'bg-emerald-600'
                      : 'bg-amber-600'
                }`}
              />
              <span className="hidden md:inline">
                {!isOnline
                  ? 'Offline — Reconnecting'
                  : syncError
                    ? 'Sync Interrupted'
                    : isCloudAuthed
                      ? cloudConnected
                        ? `Cloud Sync Live${lastSyncAt ? ` · ${new Date(lastSyncAt).toLocaleTimeString()}` : ''}`
                        : 'Cloud Authenticated'
                      : 'Server Passcode Session'}
              </span>
              <span className="md:hidden">
                {!isOnline ? 'Offline' : isCloudAuthed && cloudConnected ? 'Live' : 'Session'}
              </span>
            </span>
            <Link
              to="/"
              className="min-h-[38px] px-3 py-1.5 border border-[#202D29]/20 text-xs font-medium text-[#202D29] hover:border-[#A88A5C] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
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
              const active = !routeDenied && activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => handleSelectTab(tab.key)}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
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

        {/* Mobile Sub-Route Quick Strip for Website CMS / PMS */}
        {!routeDenied && activeTab === 'cms' && (
          <div className="lg:hidden bg-[#FCFAF6] border-b border-[#202D29]/10 px-4 py-2 overflow-x-auto">
            <div className="flex items-center gap-1.5 min-w-max">
              {CMS_NAV_ITEMS.map((sub) => (
                <button
                  key={sub.slug}
                  type="button"
                  onClick={() => handleSelectCmsPage(sub.slug)}
                  className={`px-2.5 py-1 text-[11px] border whitespace-nowrap shrink-0 ${
                    activeCmsSlug === sub.slug
                      ? 'bg-[#A88A5C] text-[#FCFAF6] border-[#A88A5C]'
                      : 'bg-white text-[#202D29] border-[#202D29]/15'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {!routeDenied && activeTab === 'pms' && (
          <div className="lg:hidden bg-[#FCFAF6] border-b border-[#202D29]/10 px-4 py-2 overflow-x-auto">
            <div className="flex items-center gap-1.5 min-w-max">
              {visiblePmsItems.map((sub) => (
                <button
                  key={sub.slug}
                  type="button"
                  onClick={() => handleSelectPmsSubView(sub.slug)}
                  className={`px-2.5 py-1 text-[11px] border whitespace-nowrap shrink-0 ${
                    activePmsSlug === sub.slug
                      ? 'bg-[#A88A5C] text-[#FCFAF6] border-[#A88A5C]'
                      : 'bg-white text-[#202D29] border-[#202D29]/15'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          </div>
        )}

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

        {(!isOnline || syncError) && (
          <div
            role="status"
            className="bg-red-50 border-b border-red-200 px-4 sm:px-6 py-2.5 text-xs text-red-900 flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              {!isOnline
                ? 'Browser offline detected: realtime cloud listeners will resume automatically once connectivity returns.'
                : `Cloud sync notice: ${syncError}`}
            </span>
          </div>
        )}

        {firebaseNotice && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 bg-amber-50 border border-amber-200 text-xs text-amber-900">
            {firebaseNotice}
          </div>
        )}

        <div className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {routeDenied ? (
            <div className="bg-white border border-red-200 p-6 sm:p-8 max-w-xl mx-auto my-6 space-y-4 text-xs">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 bg-red-50 border border-red-200 text-red-700 inline-flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-display text-xl text-[#202D29]">
                    Unauthorized Route for {permissions.roleLabel}
                  </h2>
                  <p className="mt-1 text-[#525852] leading-relaxed">
                    Your assigned role (<strong>{effectiveRole}</strong>) does not have
                    permission to open <code>{location.pathname}</code>. Protected operations and
                    database rules enforce strict least-privilege access.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleSelectTab(permissions.allowedTabs[0] || 'overview')}
                className="px-4 min-h-[40px] bg-[#202D29] text-[#FCFAF6] font-medium cursor-pointer"
              >
                Return to Permitted Workspace
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <MonitoringTab
                  isCloudAuthed={isCloudAuthed}
                  serverToken={serverToken}
                  permissions={permissions}
                  onNavigateTab={handleSelectTab}
                />
              )}

              {activeTab === 'cms' && permissions.canManageCms && (
                <CmsEditorTab
                  permissions={permissions}
                  activePageSlug={activeCmsSlug}
                  onSelectPageSlug={handleSelectCmsPage}
                />
              )}

              {activeTab === 'media' && permissions.canManageMedia && (
                <MediaGalleryTab serverToken={serverToken} />
              )}

              {activeTab === 'events' && permissions.canManageEvents && (
                <EventsTab serverToken={serverToken} />
              )}

              {activeTab === 'enquiries' && permissions.canManageEnquiries && (
                <EnquiriesInboxTab
                  isCloudAuthed={isCloudAuthed}
                  actorEmail={activeEmail}
                  actorRole={effectiveRole}
                  permissions={permissions}
                  onConvertEnquiryToPms={handleConvertEnquiryToPms}
                  onOpenPmsBooking={handleOpenPmsBooking}
                />
              )}

              {activeTab === 'pms' && permissions.canViewRooms && (
                <PmsTab
                  isCloudAuthed={isCloudAuthed}
                  actorEmail={activeEmail}
                  actorRole={effectiveRole}
                  permissions={permissions}
                  prefillEnquiry={prefillEnquiry}
                  onClearPrefill={() => setPrefillEnquiry(null)}
                  initialOpenBookingId={jumpToPmsBookingId}
                  onClearInitialBooking={() => setJumpToPmsBookingId(null)}
                  activeSubView={activePmsSlug}
                  onChangeSubView={handleSelectPmsSubView}
                  onConnectGoogleAuth={handleConnectCloudSync}
                />
              )}

              {activeTab === 'staff' && permissions.canManageStaff && (
                <StaffAuditTab
                  isCloudAuthed={isCloudAuthed}
                  actorEmail={activeEmail}
                  actorRole={effectiveRole}
                  permissions={permissions}
                  mode="staff"
                />
              )}

              {activeTab === 'audit' && permissions.canViewAuditLogs && (
                <StaffAuditTab
                  isCloudAuthed={isCloudAuthed}
                  actorEmail={activeEmail}
                  actorRole={effectiveRole}
                  permissions={permissions}
                  mode="audit"
                />
              )}

              {activeTab === 'system' && permissions.canManageSystem && (
                <SystemSettingsTab
                  isCloudAuthed={isCloudAuthed}
                  actorEmail={activeEmail}
                  actorRole={effectiveRole}
                  serverToken={serverToken}
                  permissions={permissions}
                />
              )}
            </>
          )}
        </div>
      </div>

      {/* Stable Admin-level conversion modal: opens immediately over the inbox with zero tab switch */}
      {permissions.canManageBookings && conversionModalEnquiry && (
        <EnquiryToPmsModal
          enquiry={conversionModalEnquiry}
          isCloudAuthed={isCloudAuthed}
          actorEmail={activeEmail}
          actorRole={effectiveRole}
          onClose={() => setConversionModalEnquiry(null)}
          onOpenPmsBooking={handleOpenPmsBooking}
        />
      )}
    </div>
  );
}
