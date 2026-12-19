import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Activity,
  AlertTriangle,
  BedDouble,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Eye,
  Inbox,
  Monitor,
  PhoneCall,
  RefreshCw,
  Server,
  Smartphone,
  Sparkles,
  Tablet,
} from 'lucide-react';
import { auth, db } from '../../lib/firebase';
import { useSiteContent } from '../../context/SiteContentContext';
import {
  buildCanonical40Rooms,
  computeFinancialAnalytics,
  getHoldExpiryState,
  getKolkataDateParts,
  getRoomOperationalSnapshot,
} from '../../services/pmsService';
import {
  getEnquiryDisplayBadge,
  isEnquiryClosed,
  isEnquiryConverted,
  normalizeEnquiryRecord,
} from '../../services/enquiryLifecycle';
import type { RolePermissions, AdminTabKey } from '../../utils/rbac';
import type {
  AuditLogRecord,
  EnquiryRecord,
  MonitoringEventRecord,
  PmsBookingRecord,
  PmsRoomRecord,
} from '../../types/admin';

interface MonitoringTabProps {
  isCloudAuthed: boolean;
  serverToken: string | null;
  permissions: RolePermissions;
  onNavigateTab: (tab: AdminTabKey) => void;
}

interface HealthSnapshot {
  ok?: boolean;
  runtime?: string;
  nodeVersion?: string;
  emailConfigured?: boolean;
  smtpConfigured?: boolean;
  ephemeralFilesystem?: boolean;
  hasEnvPasscode?: boolean;
  timestamp?: string;
}

function toIsoDate(raw: unknown): string {
  if (!raw) return new Date().toISOString();
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'object' && raw !== null && 'toDate' in raw) {
    return (raw as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export function MonitoringTab({
  isCloudAuthed,
  serverToken,
  permissions,
  onNavigateTab,
}: MonitoringTabProps) {
  const { settings, events: siteEvents, isOnline, lastSyncAt } = useSiteContent();

  const [telemetry, setTelemetry] = useState<MonitoringEventRecord[]>([]);
  const [rooms, setRooms] = useState<PmsRoomRecord[]>(() =>
    buildCanonical40Rooms(settings.defaultRoomTariff)
  );
  const [bookings, setBookings] = useState<PmsBookingRecord[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [recentAudits, setRecentAudits] = useState<AuditLogRecord[]>([]);
  const [health, setHealth] = useState<HealthSnapshot | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const [kolkataTickMs, setKolkataTickMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setKolkataTickMs(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const loadHealth = async () => {
    setHealthLoading(true);
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (auth.currentUser) {
        try {
          const idToken = await auth.currentUser.getIdToken();
          headers.Authorization = `Bearer ${idToken}`;
        } catch {
          if (serverToken) headers.Authorization = `Bearer ${serverToken}`;
        }
      } else if (serverToken) {
        headers.Authorization = `Bearer ${serverToken}`;
      }
      const res = await fetch('/api/admin/health', {
        credentials: 'same-origin',
        headers,
      });
      if (res.ok) {
        const json = (await res.json()) as HealthSnapshot;
        setHealth(json);
      }
    } catch {
      // Optional node health endpoint
    } finally {
      setHealthLoading(false);
    }
  };

  useEffect(() => {
    void loadHealth();
  }, [serverToken, isCloudAuthed]);

  // Staff-readable subscriptions: monitoring_events & (if permitted) pms_rooms
  useEffect(() => {
    if (!isCloudAuthed) return;

    const unsubTelemetry = onSnapshot(
      query(collection(db, 'monitoring_events'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        const list: MonitoringEventRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          list.push({
            id: docSnap.id,
            eventType: (d.eventType as MonitoringEventRecord['eventType']) || 'page_view',
            path: String(d.path || '/'),
            label: String(d.label || ''),
            viewportClass: (d.viewportClass as MonitoringEventRecord['viewportClass']) || 'desktop',
            createdAt: toIsoDate(d.createdAt),
          });
        });
        setTelemetry(list);
      },
      () => {}
    );

    let unsubRooms = () => {};
    if (permissions.canViewRooms) {
      unsubRooms = onSnapshot(
        query(collection(db, 'pms_rooms'), limit(60)),
        (snap) => {
          if (snap.empty) {
            setRooms(buildCanonical40Rooms(settings.defaultRoomTariff));
            return;
          }
          const list: PmsRoomRecord[] = [];
          snap.forEach((docSnap) => {
            list.push({ id: docSnap.id, ...(docSnap.data() as Omit<PmsRoomRecord, 'id'>) });
          });
          list.sort((a, b) =>
            String(a.roomNumber || '').localeCompare(String(b.roomNumber || ''), undefined, {
              numeric: true,
            })
          );
          setRooms(list);
        },
        () => {}
      );
    } else {
      setRooms([]);
    }

    return () => {
      unsubTelemetry();
      unsubRooms();
    };
  }, [isCloudAuthed, permissions.canViewRooms, settings.defaultRoomTariff]);

  // Reception/Manager/Owner only subscriptions: pms_bookings & enquiries
  useEffect(() => {
    if (!isCloudAuthed || !permissions.canManageBookings) {
      setBookings([]);
      setEnquiries([]);
      return;
    }

    const unsubBookings = onSnapshot(
      query(collection(db, 'pms_bookings'), limit(250)),
      (snap) => {
        const list: PmsBookingRecord[] = [];
        snap.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...(docSnap.data() as Omit<PmsBookingRecord, 'id'>) });
        });
        setBookings(list);
      },
      () => {}
    );

    const unsubEnq = onSnapshot(
      query(collection(db, 'enquiries'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        const list: EnquiryRecord[] = [];
        snap.forEach((docSnap) => {
          list.push(normalizeEnquiryRecord(docSnap.id, docSnap.data() as Record<string, unknown>));
        });
        setEnquiries(list);
      },
      () => {}
    );

    let unsubAudit = () => {};
    if (permissions.canViewAuditLogs) {
      unsubAudit = onSnapshot(
        query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(8)),
        (snap) => {
          const list: AuditLogRecord[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data() as Record<string, unknown>;
            list.push({
              id: docSnap.id,
              actorEmail: String(d.actorEmail || ''),
              actorRole: (d.actorRole as AuditLogRecord['actorRole']) || 'system',
              action: String(d.action || ''),
              entityType: (d.entityType as AuditLogRecord['entityType']) || 'settings',
              entityId: String(d.entityId || ''),
              reference: d.reference ? String(d.reference) : undefined,
              newSummary: d.newSummary ? String(d.newSummary) : undefined,
              source: String(d.source || 'admin_console'),
              createdAt: toIsoDate(d.createdAt),
            });
          });
          setRecentAudits(list);
        },
        () => {}
      );
    } else {
      setRecentAudits([]);
    }

    return () => {
      unsubBookings();
      unsubEnq();
      unsubAudit();
    };
  }, [isCloudAuthed, permissions.canManageBookings, permissions.canViewAuditLogs]);

  const metrics = useMemo(() => {
    const parts = getKolkataDateParts(kolkataTickMs);
    const today = parts.isoDate;
    const pageViews = telemetry.filter((t) => t.eventType === 'page_view').length;
    const whatsappClicks = telemetry.filter((t) => t.eventType === 'whatsapp_click').length;
    const callClicks = telemetry.filter((t) => t.eventType === 'call_click').length;

    const financials = computeFinancialAnalytics(
      bookings,
      rooms,
      undefined,
      undefined,
      kolkataTickMs
    );

    const totalRoomsCount = rooms.length || 40;
    const occupiedRooms = financials.occupiedRoomsCount;
    const reservedRooms = financials.reservedRoomsCount;
    const availableRooms = financials.availableRoomsCount;
    const dirtyRooms = rooms.filter((r) => {
      const snap = getRoomOperationalSnapshot({
        room: r,
        bookings,
        todayIso: today,
        nowMinutesOfDay: parts.minutesOfDay,
        checkOutTime: settings.checkOutTime,
        nowMs: kolkataTickMs,
      });
      return snap.displayStatus === 'Housekeeping' || r.housekeeping === 'Needs Cleaning';
    });
    const maintenanceRooms = financials.maintenanceRoomsCount;

    const todayCheckIns = bookings.filter(
      (b) =>
        b.checkInDate === today &&
        (b.status === 'Confirmed' || b.status === 'Reserved' || b.status === 'Pending')
    );
    const todayCheckOuts = bookings.filter(
      (b) => b.checkOutDate === today && b.status === 'Checked In'
    );
    const expiringHolds = bookings.filter((b) => {
      if (b.status !== 'Reserved' && b.status !== 'Pending') return false;
      const state = getHoldExpiryState(b.holdUntilDate, b.holdUntilTime, kolkataTickMs);
      return state === 'expired' || state === 'expiring_soon';
    });

    const openEnquiries = enquiries.filter((e) => !isEnquiryClosed(e));
    const handoffInitiatedCount = enquiries.filter(
      (e) => e.whatsappHandoffStatus === 'initiated'
    ).length;
    const convertedCount = enquiries.filter((e) => isEnquiryConverted(e)).length;
    const conversionRate =
      enquiries.length > 0 ? Math.round((convertedCount / enquiries.length) * 100) : 0;

    const deviceCounts = { mobile: 0, tablet: 0, desktop: 0 };
    const routeMap: Record<string, number> = {};
    for (const evt of telemetry) {
      deviceCounts[evt.viewportClass] = (deviceCounts[evt.viewportClass] || 0) + 1;
      if (evt.eventType === 'page_view') {
        routeMap[evt.path] = (routeMap[evt.path] || 0) + 1;
      }
    }
    const topRoutes = Object.entries(routeMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return {
      today,
      pageViews,
      whatsappClicks,
      callClicks,
      totalRoomsCount,
      occupiedRooms,
      reservedRooms,
      availableRooms,
      dirtyRooms,
      maintenanceRooms,
      todayCheckIns,
      todayCheckOuts,
      expiringHolds,
      openEnquiries,
      handoffInitiatedCount,
      convertedCount,
      conversionRate,
      deviceCounts,
      topRoutes,
      financials,
    };
  }, [bookings, enquiries, kolkataTickMs, rooms, settings.checkOutTime, telemetry]);

  const publishedEventsCount = siteEvents.filter((e) => e.status === 'published').length;

  return (
    <div className="space-y-6">
      {!isCloudAuthed && (
        <div className="p-4 bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <p className="font-semibold">Cloud Read Access Not Linked</p>
            <p className="mt-0.5 text-amber-900">
              Sign in with Google Admin above to view live Firestore bookings, enquiries, and
              room occupancy metrics.
            </p>
          </div>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {permissions.canViewRooms ? (
          <button
            type="button"
            onClick={() => permissions.allowedTabs.includes('pms') && onNavigateTab('pms')}
            className="text-left bg-white border border-[#202D29]/12 p-4 hover:border-[#A88A5C] transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-[#6F7D70]">
              <span>Checked-In Occupancy ({metrics.totalRoomsCount})</span>
              <BedDouble className="w-4 h-4 text-[#8C7046]" />
            </div>
            <p className="mt-2 font-display text-2xl text-[#202D29] tabular-nums">
              {metrics.occupiedRooms} Occupied ({metrics.financials.sellableOccupancyRatePct}%)
            </p>
            <p className="mt-1 text-xs text-[#525852] tabular-nums">
              {metrics.reservedRooms} Today Hold · {metrics.availableRooms} Ready ·{' '}
              {metrics.financials.upcomingReservationsCount} Future
            </p>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => permissions.allowedTabs.includes('cms') && onNavigateTab('cms')}
            className="text-left bg-white border border-[#202D29]/12 p-4 hover:border-[#A88A5C] transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-[#6F7D70]">
              <span>Website CMS Workspace</span>
              <Sparkles className="w-4 h-4 text-[#8C7046]" />
            </div>
            <p className="mt-2 font-display text-2xl text-[#202D29]">Content &amp; Media</p>
            <p className="mt-1 text-xs text-[#525852]">
              Manage page copy, banners, gallery, and events
            </p>
          </button>
        )}

        {permissions.canManageEnquiries ? (
          <button
            type="button"
            onClick={() => onNavigateTab('enquiries')}
            className="text-left bg-white border border-[#202D29]/12 p-4 hover:border-[#A88A5C] transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-[#6F7D70]">
              <span>Enquiries &amp; WhatsApp Funnel</span>
              <Inbox className="w-4 h-4 text-[#8C7046]" />
            </div>
            <p className="mt-2 font-display text-2xl text-[#202D29] tabular-nums">
              {metrics.openEnquiries.length} Active / {enquiries.length} Total
            </p>
            <p className="mt-1 text-xs text-[#525852] tabular-nums">
              {metrics.convertedCount} Converted ({metrics.conversionRate}%) ·{' '}
              {metrics.handoffInitiatedCount} WA Handoffs
            </p>
          </button>
        ) : permissions.canViewRooms ? (
          <div className="bg-white border border-[#202D29]/12 p-4">
            <div className="flex items-center justify-between text-xs text-[#6F7D70]">
              <span>Housekeeping Queue</span>
              <Sparkles className="w-4 h-4 text-[#8C7046]" />
            </div>
            <p className="mt-2 font-display text-2xl text-[#202D29] tabular-nums">
              {metrics.dirtyRooms.length} Rooms Pending
            </p>
            <p className="mt-1 text-xs text-[#525852]">
              Updated live across all 3 property floors
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => permissions.allowedTabs.includes('media') && onNavigateTab('media')}
            className="text-left bg-white border border-[#202D29]/12 p-4 hover:border-[#A88A5C] transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-[#6F7D70]">
              <span>Media &amp; Banners</span>
              <Sparkles className="w-4 h-4 text-[#8C7046]" />
            </div>
            <p className="mt-2 font-display text-2xl text-[#202D29]">Media Library</p>
            <p className="mt-1 text-xs text-[#525852]">
              Upload and curate hotel photos &amp; videos
            </p>
          </button>
        )}

        {permissions.canViewFinancials ? (
          <button
            type="button"
            onClick={() => onNavigateTab('pms')}
            className="text-left bg-white border border-[#202D29]/12 p-4 hover:border-[#A88A5C] transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-[#6F7D70]">
              <span>Collected vs Outstanding</span>
              <CreditCard className="w-4 h-4 text-[#8C7046]" />
            </div>
            <p className="mt-2 font-display text-2xl text-[#202D29] tabular-nums">
              ₹{metrics.financials.totalCollected.toLocaleString('en-IN')}
            </p>
            <p className="mt-1 text-xs text-[#525852] tabular-nums">
              Pending: ₹{metrics.financials.outstandingReceivables.toLocaleString('en-IN')} ·
              Realized: ₹{metrics.financials.realizedRevenue.toLocaleString('en-IN')}
            </p>
          </button>
        ) : (
          <div className="bg-white border border-[#202D29]/12 p-4">
            <div className="flex items-center justify-between text-xs text-[#6F7D70]">
              <span>Published Events</span>
              <CalendarClock className="w-4 h-4 text-[#8C7046]" />
            </div>
            <p className="mt-2 font-display text-2xl text-[#202D29] tabular-nums">
              {publishedEventsCount} Live Events
            </p>
            <p className="mt-1 text-xs text-[#525852]">
              Managed directly in the Events Manager
            </p>
          </div>
        )}

        <div className="bg-white border border-[#202D29]/12 p-4">
          <div className="flex items-center justify-between text-xs text-[#6F7D70]">
            <span>Website Traffic &amp; Leads</span>
            <Eye className="w-4 h-4 text-[#8C7046]" />
          </div>
          <p className="mt-2 font-display text-2xl text-[#202D29] tabular-nums">
            {metrics.pageViews} Page Views
          </p>
          <p className="mt-1 text-xs text-[#525852] tabular-nums">
            {metrics.whatsappClicks} WA Taps · {metrics.callClicks} Phone Taps
          </p>
        </div>
      </div>

      {/* Operational Alerts & Today's Front Desk Movement */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {permissions.canViewRooms ? (
          <div className="lg:col-span-2 bg-white border border-[#202D29]/12 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#202D29]/10 pb-3">
              <div>
                <h2 className="font-display text-lg text-[#202D29]">
                  Today&apos;s Operations &amp; Alerts
                </h2>
                <p className="text-xs text-[#6F7D70] tabular-nums">Date: {metrics.today}</p>
              </div>
              {permissions.allowedTabs.includes('pms') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('pms')}
                  className="px-3 py-1.5 border border-[#202D29]/20 text-xs font-medium text-[#202D29] hover:border-[#A88A5C] cursor-pointer"
                >
                  Open PMS Board
                </button>
              )}
            </div>

            {permissions.canManageBookings && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 bg-[#FCFAF6] border border-[#202D29]/10">
                  <p className="text-xs text-[#6F7D70]">Scheduled Arrivals Today</p>
                  <p className="mt-1 font-display text-xl text-[#202D29] tabular-nums">
                    {metrics.todayCheckIns.length}
                  </p>
                  <p className="text-[11px] text-[#525852] mt-1">
                    {metrics.todayCheckIns.length > 0
                      ? metrics.todayCheckIns
                          .slice(0, 2)
                          .map((b) => b.guestName)
                          .join(', ')
                      : 'No pending arrivals due today'}
                  </p>
                </div>

                <div className="p-3.5 bg-[#FCFAF6] border border-[#202D29]/10">
                  <p className="text-xs text-[#6F7D70]">Departures / Check-Outs Due</p>
                  <p className="mt-1 font-display text-xl text-[#202D29] tabular-nums">
                    {metrics.todayCheckOuts.length}
                  </p>
                  <p className="text-[11px] text-[#525852] mt-1">
                    {metrics.todayCheckOuts.length > 0
                      ? metrics.todayCheckOuts
                          .slice(0, 2)
                          .map((b) => `Rm ${b.roomNumbers.join('/')}`)
                          .join(', ')
                      : 'No check-outs scheduled today'}
                  </p>
                </div>

                <div
                  className={`p-3.5 border ${
                    metrics.financials.overdueConflictsCount > 0 ||
                    metrics.expiringHolds.length > 0
                      ? 'bg-amber-50 border-amber-300'
                      : 'bg-[#FCFAF6] border-[#202D29]/10'
                  }`}
                >
                  <p className="text-xs text-[#6F7D70]">Holds, Overdue &amp; Future</p>
                  <p className="mt-1 font-display text-xl text-[#202D29] tabular-nums">
                    {metrics.expiringHolds.length} Holds ·{' '}
                    {metrics.financials.overdueCheckoutsCount} Overdue
                  </p>
                  <p className="text-[11px] text-[#525852] mt-1">
                    {metrics.financials.upcomingReservationsCount} upcoming ·{' '}
                    {metrics.financials.next7DaysRoomNights} N next 7d
                    {metrics.financials.overdueConflictsCount > 0
                      ? ` · ${metrics.financials.overdueConflictsCount} conflict(s)`
                      : ''}
                  </p>
                </div>
              </div>
            )}

            {/* Dirty Rooms Quick Strip */}
            <div>
              <p className="text-xs font-medium text-[#202D29] mb-2">
                Rooms Awaiting Housekeeping ({metrics.dirtyRooms.length})
              </p>
              {metrics.dirtyRooms.length === 0 ? (
                <p className="text-xs text-[#6F7D70] flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span>All non-occupied rooms are Clean or Inspected.</span>
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {metrics.dirtyRooms.slice(0, 14).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onNavigateTab('pms')}
                      className="px-2.5 py-1 bg-amber-50 border border-amber-300 text-xs font-mono text-amber-900 hover:bg-amber-100 cursor-pointer"
                    >
                      Room {r.roomNumber} · {r.housekeeping}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="lg:col-span-2 bg-white border border-[#202D29]/12 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#202D29]/10 pb-3">
              <div>
                <h2 className="font-display text-lg text-[#202D29]">
                  Content &amp; Events Publishing Overview
                </h2>
                <p className="text-xs text-[#6F7D70] tabular-nums">Date: {metrics.today}</p>
              </div>
              {permissions.allowedTabs.includes('cms') && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('cms')}
                  className="px-3 py-1.5 border border-[#202D29]/20 text-xs font-medium text-[#202D29] hover:border-[#A88A5C] cursor-pointer"
                >
                  Open Website CMS
                </button>
              )}
            </div>
            <p className="text-xs text-[#525852] leading-relaxed">
              Your Content Editor role focuses strictly on website copy, SEO metadata, banners,
              gallery assets, and event publishing. Guest PMS room records and financial folios
              remain restricted to Front Desk, Management, and Owner roles.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('events')}
                className="px-3.5 py-2 bg-[#202D29] text-[#FCFAF6] text-xs font-medium cursor-pointer"
              >
                Manage Events ({publishedEventsCount} Live)
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('media')}
                className="px-3.5 py-2 border border-[#202D29]/20 text-[#202D29] text-xs font-medium cursor-pointer"
              >
                Open Media Library
              </button>
            </div>
          </div>
        )}

        {/* Device Mix & Top Routes */}
        <div className="bg-white border border-[#202D29]/12 p-5 space-y-5">
          <div>
            <h2 className="font-display text-lg text-[#202D29] pb-2 border-b border-[#202D29]/10">
              Visitor Devices &amp; Pages
            </h2>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 bg-[#FCFAF6] border border-[#202D29]/10">
                <Smartphone className="w-4 h-4 mx-auto text-[#8C7046]" />
                <p className="text-xs text-[#6F7D70] mt-1">Mobile</p>
                <p className="font-mono text-sm font-semibold text-[#202D29] tabular-nums">
                  {metrics.deviceCounts.mobile}
                </p>
              </div>
              <div className="p-2.5 bg-[#FCFAF6] border border-[#202D29]/10">
                <Tablet className="w-4 h-4 mx-auto text-[#8C7046]" />
                <p className="text-xs text-[#6F7D70] mt-1">Tablet</p>
                <p className="font-mono text-sm font-semibold text-[#202D29] tabular-nums">
                  {metrics.deviceCounts.tablet}
                </p>
              </div>
              <div className="p-2.5 bg-[#FCFAF6] border border-[#202D29]/10">
                <Monitor className="w-4 h-4 mx-auto text-[#8C7046]" />
                <p className="text-xs text-[#6F7D70] mt-1">Desktop</p>
                <p className="font-mono text-sm font-semibold text-[#202D29] tabular-nums">
                  {metrics.deviceCounts.desktop}
                </p>
              </div>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[#202D29] mb-2">Most Visited Pages</p>
            {metrics.topRoutes.length === 0 ? (
              <p className="text-xs text-[#6F7D70]">
                Page-view telemetry will populate as guests browse the site.
              </p>
            ) : (
              <div className="space-y-1.5">
                {metrics.topRoutes.map(([routePath, count]) => (
                  <div
                    key={routePath}
                    className="flex items-center justify-between text-xs py-1 border-b border-[#202D29]/8 last:border-b-0"
                  >
                    <span className="font-mono text-[#242724] truncate">{routePath}</span>
                    <span className="font-mono text-[#6F7D70] tabular-nums">{count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* System & Cloud Runtime Diagnostics */}
      <div className="bg-white border border-[#202D29]/12 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#202D29]/10">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-[#8C7046]" />
            <h2 className="font-display text-lg text-[#202D29]">
              Runtime &amp; Cloud Sync Diagnostics
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void loadHealth()}
            disabled={healthLoading}
            className="px-3 py-1.5 border border-[#202D29]/20 text-xs text-[#202D29] hover:border-[#A88A5C] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Check</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10">
            <p className="text-[#6F7D70]">Network &amp; Firestore Stream</p>
            <p className="mt-1 font-medium text-[#202D29]">
              {isOnline ? 'Online' : 'Offline'} · {isCloudAuthed ? 'Cloud Authed' : 'Read-Only'}
            </p>
            <p className="text-[11px] text-[#6F7D70] mt-0.5 truncate tabular-nums">
              {lastSyncAt ? `Last sync: ${new Date(lastSyncAt).toLocaleTimeString()}` : 'Waiting'}
            </p>
          </div>

          <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10">
            <p className="text-[#6F7D70]">Server Runtime</p>
            <p className="mt-1 font-medium text-[#202D29]">
              {health ? `${health.runtime} (${health.nodeVersion || 'node'})` : 'Checking...'}
            </p>
            <p className="text-[11px] text-[#6F7D70] mt-0.5">
              {health?.ephemeralFilesystem
                ? 'Serverless FS (Media uses Firebase Storage)'
                : 'Persistent Node server FS'}
            </p>
          </div>

          <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10">
            <p className="text-[#6F7D70]">Email Notifications</p>
            <p className="mt-1 font-medium text-[#202D29]">
              {health?.smtpConfigured || health?.emailConfigured
                ? 'Resend / SMTP Active'
                : 'WhatsApp + Cloud Inbox Primary'}
            </p>
            <p className="text-[11px] text-[#6F7D70] mt-0.5">
              Reception alerts route to Cloud Enquiries Inbox
            </p>
          </div>

          <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10">
            <p className="text-[#6F7D70]">Direct Reception Channel</p>
            <p className="mt-1 font-medium text-[#202D29] flex items-center gap-1.5 tabular-nums">
              <PhoneCall className="w-3.5 h-3.5 text-[#8C7046]" />
              <span>{settings.mobileDisplay}</span>
            </p>
            <p className="text-[11px] text-[#6F7D70] mt-0.5">
              WhatsApp digits: +{settings.whatsappDigits}
            </p>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-[#202D29]/10 flex flex-wrap gap-2 text-[11px]">
          <span className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-900">
            Public Website: Serving Live
          </span>
          <span
            className={`px-2.5 py-1 border ${
              health?.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            API Server: {health?.ok ? 'Healthy' : 'Pending Check'}
          </span>
          <span
            className={`px-2.5 py-1 border ${
              isCloudAuthed && isOnline
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            Firestore Database: {isCloudAuthed && isOnline ? 'Live Listeners Active' : 'Restricted / Offline'}
          </span>
          <span className="px-2.5 py-1 bg-[#FCFAF6] border border-[#202D29]/15 text-[#202D29]">
            Media Storage: Firebase Storage + Authenticated /api/admin/upload
          </span>
        </div>
      </div>

      {/* Role-Gated Live Activity Feeds */}
      {(permissions.canManageBookings || permissions.canViewAuditLogs) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {permissions.canManageBookings && (
            <div className="bg-white border border-[#202D29]/12 p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#202D29]/10">
                <h2 className="font-display text-lg text-[#202D29]">Recent Bookings</h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('pms')}
                  className="text-[11px] font-medium text-[#8C7046] hover:text-[#202D29] cursor-pointer"
                >
                  Open PMS
                </button>
              </div>
              {bookings.length === 0 ? (
                <p className="text-xs text-[#6F7D70]">No bookings recorded in Firestore yet.</p>
              ) : (
                <div className="divide-y divide-[#202D29]/8 text-xs">
                  {bookings.slice(0, 5).map((b) => (
                    <div key={b.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-[#202D29] truncate">{b.guestName}</p>
                        <p className="text-[11px] text-[#6F7D70] font-mono truncate">
                          {b.reference} · Rm {b.roomNumbers.join('/') || 'TBD'}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 border border-[#202D29]/15 bg-[#FCFAF6] text-[10px] shrink-0">
                        {b.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {permissions.canManageEnquiries && (
            <div className="bg-white border border-[#202D29]/12 p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#202D29]/10">
                <h2 className="font-display text-lg text-[#202D29]">Recent Enquiries</h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('enquiries')}
                  className="text-[11px] font-medium text-[#8C7046] hover:text-[#202D29] cursor-pointer"
                >
                  Open Inbox
                </button>
              </div>
              {enquiries.length === 0 ? (
                <p className="text-xs text-[#6F7D70]">No guest enquiries logged yet.</p>
              ) : (
                <div className="divide-y divide-[#202D29]/8 text-xs">
                  {enquiries.slice(0, 5).map((e) => {
                    const badge = getEnquiryDisplayBadge(e);
                    return (
                      <div key={e.id} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-[#202D29] truncate">{e.fullName}</p>
                          <p className="text-[11px] text-[#6F7D70] truncate">
                            {e.reference} · {e.enquiryType || 'Unclassified Enquiry'}
                          </p>
                        </div>
                        <span className={`px-2 py-0.5 border text-[10px] shrink-0 ${badge.tone}`}>
                          {badge.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {permissions.canViewAuditLogs && (
            <div className="bg-white border border-[#202D29]/12 p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#202D29]/10">
                <h2 className="font-display text-lg text-[#202D29]">Recent Staff Activity</h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('audit')}
                  className="text-[11px] font-medium text-[#8C7046] hover:text-[#202D29] cursor-pointer"
                >
                  All Logs
                </button>
              </div>
              {recentAudits.length === 0 ? (
                <p className="text-xs text-[#6F7D70]">No audit activity logged yet.</p>
              ) : (
                <div className="divide-y divide-[#202D29]/8 text-xs">
                  {recentAudits.slice(0, 5).map((log) => (
                    <div key={log.id} className="py-2 space-y-0.5">
                      <p className="font-mono text-[11px] text-[#202D29] truncate">
                        {log.action} · {log.entityType}
                      </p>
                      <p className="text-[11px] text-[#6F7D70] truncate">
                        {log.actorEmail} — {log.newSummary || log.reference || log.entityId}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
